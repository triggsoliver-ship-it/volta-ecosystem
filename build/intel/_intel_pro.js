// Club services for Volta Intelligence: team snapshots, fixtures, subscriptions and deliverables, per-90 rankings, branded documents.
import { sql } from './_db.js';
import { resolvePosition } from './_intel_db.js';
import { randomBytes } from 'node:crypto';

const int = (v, d = null) => { const n = parseInt(v, 10); return Number.isFinite(n) ? n : d; };
const numv = (v) => { if (v === '' || v == null) return null; const n = Number(v); return Number.isFinite(n) ? n : null; };
const str = (v, n) => (v == null ? null : String(v).trim().slice(0, n) || null);
const date = (v) => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null);
const today = () => new Date().toISOString().slice(0, 10);
const addDays = (d, n) => { const x = new Date(d + 'T12:00:00Z'); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
export const SITE = 'https://voltasports.co.uk';

let ready = null;
export function ensurePro() {
  if (!ready) {
    ready = (async () => {
      await sql`create table if not exists intel_team_snapshots (
        id uuid primary key default gen_random_uuid(), team_id int, team_name text not null, comparisonator_team_id text,
        captured_on date not null default current_date, season text, competition text, benchmark text, pool_size int, basis text,
        matches int, method text, confirmed_by text, notes text, settings_key text, created_at timestamptz not null default now())`;
      await sql`create index if not exists intel_team_snap_team on intel_team_snapshots (lower(team_name), captured_on desc)`;
      await sql`create table if not exists intel_team_snapshot_metrics (
        snapshot_id uuid not null, metric text not null, category text, unit text not null default '', value numeric, rank int, pool int,
        primary key (snapshot_id, metric, unit))`;
      await sql`create table if not exists intel_fixtures (
        id bigint primary key, league_id int, league text, season_id int, starting_at timestamptz, home_id int, home text,
        away_id int, away text, venue text, state text, updated_at timestamptz not null default now())`;
      await sql`create table if not exists intel_subscriptions (
        id uuid primary key default gen_random_uuid(), team_id int, sm_team_id int, team_name text not null, service text not null,
        frequency text not null, price numeric, currency text not null default 'GBP', status text not null default 'active',
        start_on date, end_on date, contact_name text, contact_email text, notes text, created_by text,
        created_at timestamptz not null default now(), updated_at timestamptz not null default now())`;
      await sql`create table if not exists intel_deliverables (
        id uuid primary key default gen_random_uuid(), subscription_id uuid, team_name text not null, kind text not null,
        fixture_id bigint, opponent text, match_at timestamptz, home_away text, due_on date not null, status text not null default 'due',
        document_id uuid, sent_on date, notes text, created_at timestamptz not null default now(), updated_at timestamptz not null default now())`;
      await sql`create unique index if not exists intel_deliv_fixture on intel_deliverables (subscription_id, fixture_id) where fixture_id is not null`;
      await sql`create unique index if not exists intel_deliv_period on intel_deliverables (subscription_id, kind, due_on) where fixture_id is null`;
      await sql`create table if not exists intel_documents (
        id uuid primary key default gen_random_uuid(), token text not null unique, type text not null, title text not null,
        content jsonb not null, team_name text, player_name text, report_id uuid, deliverable_id uuid, version int not null default 1,
        previous_id uuid, created_by text, created_at timestamptz not null default now())`;
      await sql`alter table intel_player_meta add column if not exists contract_source text`;
      await sql`alter table intel_player_meta add column if not exists contract_by text`;
      await sql`alter table intel_player_meta add column if not exists contract_on date`;
      await sql`alter table intel_contacts add column if not exists source text`;
      await sql`alter table intel_contacts add column if not exists added_by text`;
      await sql`alter table intel_contacts add column if not exists country text`;
      await sql`alter table intel_contacts add column if not exists email_status text`;
    })().catch((e) => { ready = null; throw e; });
  }
  return ready;
}

// ---- Sportmonks (live lookups) ----
export async function sm(path, params = {}) {
  const token = process.env.SPORTMONKS_API_TOKEN;
  if (!token) throw new Error('Sportmonks token not set');
  const u = new URL('https://api.sportmonks.com/v3/football' + path);
  for (const [k, v] of Object.entries(params)) u.searchParams.set(k, v);
  const r = await fetch(u, { headers: { Authorization: token, Accept: 'application/json' } });
  if (r.status === 404) return { data: [] };
  if (r.status === 429) throw new Error('Sportmonks hourly limit reached; try again in an hour.');
  if (!r.ok) throw new Error('Sportmonks ' + r.status);
  return r.json();
}

// Find a club: Volta first, then Sportmonks. Returns { id (Sportmonks team id), name, candidates? }
export async function resolveClub(name, smId) {
  if (Number.isInteger(smId)) {
    const [t] = await sql`select id, name from intel_teams where id = ${smId}`;
    if (t) return t;
    const j = await sm('/teams/' + smId);
    if (j.data && j.data.id) return { id: j.data.id, name: j.data.name };
    throw new Error('No Sportmonks club ' + smId);
  }
  const n = String(name || '').trim();
  if (!n) throw new Error('Club name is required');
  const vol = await sql`select id, name from intel_teams where lower(name) = ${n.toLowerCase()} limit 2`;
  if (vol.length === 1) return vol[0];
  const j = await sm('/teams/search/' + encodeURIComponent(n), { include: 'country' });
  const list = (j.data || []).filter((t) => t.type !== 'national').map((t) => ({ id: t.id, name: t.name, country: t.country && t.country.name, founded: t.founded }));
  const exact = list.filter((t) => t.name.toLowerCase() === n.toLowerCase());
  if (exact.length === 1) return exact[0];
  if (list.length === 1) return list[0];
  return { id: null, name: n, candidates: list.slice(0, 8) };
}

// ---- Fixtures ----
export async function nextFixtures(club, { days = 21, sm_team_id } = {}) {
  const c = Number.isInteger(sm_team_id) && club ? { id: sm_team_id, name: club } : await resolveClub(club, sm_team_id);
  if (!c.id) return { club: c.name, fixtures: [], candidates: c.candidates, note: c.candidates && c.candidates.length ? 'More than one club matches; call again with sm_team_id.' : 'Club not found on Sportmonks.' };
  const from = today(), to = addDays(from, Math.min(Math.max(int(days, 21), 1), 90));
  const j = await sm(`/fixtures/between/${from}/${to}/${c.id}`, { include: 'participants;venue;league;state', per_page: 50 });
  const rows = (j.data || []).map((f) => {
    const ps = f.participants || [];
    const home = ps.find((p) => p.meta && p.meta.location === 'home') || ps[0] || {};
    const away = ps.find((p) => p.meta && p.meta.location === 'away') || ps[1] || {};
    return { id: f.id, league_id: f.league_id, league: f.league && f.league.name, season_id: f.season_id,
      starting_at: f.starting_at ? f.starting_at.replace(' ', 'T') + 'Z' : null, home_id: home.id, home: home.name, away_id: away.id, away: away.name,
      venue: f.venue && f.venue.name, state: f.state && (f.state.short_name || f.state.state) };
  }).sort((a, b) => String(a.starting_at).localeCompare(String(b.starting_at)));
  if (rows.length) {
    await sql`insert into intel_fixtures (id, league_id, league, season_id, starting_at, home_id, home, away_id, away, venue, state)
      select * from json_to_recordset(${JSON.stringify(rows)}::json) as x(id bigint, league_id int, league text, season_id int, starting_at timestamptz,
        home_id int, home text, away_id int, away text, venue text, state text)
      on conflict (id) do update set starting_at = excluded.starting_at, venue = excluded.venue, state = excluded.state, league = excluded.league, updated_at = now()`;
  }
  return { club: c.name, sm_team_id: c.id, from, to, fixtures: rows.map((f) => ({ ...f, opponent: f.home_id === c.id ? f.away : f.home, home_away: f.home_id === c.id ? 'Home' : 'Away' })),
    source: 'Sportmonks fixtures (live), times in UTC' };
}

// ---- Team snapshots ----
const teamKey = (s) => [s.competition, s.season, s.benchmark, s.basis].map((x) => String(x || '').toLowerCase().trim()).join('|');
export async function saveTeamSnapshot(b) {
  const name = str(b.team, 120);
  if (!name) throw new Error('team is required');
  let teamId = null;
  const [t] = await sql`select id, name from intel_teams where lower(name) = ${name.toLowerCase()} limit 1`;
  if (t) teamId = t.id;
  const s = { competition: str(b.competition, 120), season: str(b.season, 20), benchmark: str(b.benchmark, 160), basis: str(b.basis, 30) || 'AVG per match' };
  const [row] = await sql`insert into intel_team_snapshots (team_id, team_name, comparisonator_team_id, captured_on, season, competition, benchmark, pool_size, basis,
      matches, method, confirmed_by, notes, settings_key)
    values (${teamId}, ${t ? t.name : name}, ${str(b.comparisonator_team_id, 60)}, ${date(b.captured_on) || today()}, ${s.season}, ${s.competition}, ${s.benchmark},
      ${int(b.pool_size)}, ${s.basis}, ${int(b.matches)}, ${str(b.method, 40) || 'Claude draft'}, ${str(b.confirmed_by, 60)}, ${str(b.notes, 4000)}, ${teamKey(s)}) returning id`;
  const metrics = (Array.isArray(b.metrics) ? b.metrics : []).slice(0, 300).map((m) => ({ snapshot_id: row.id, metric: str(m.metric, 120), category: str(m.category, 40),
    unit: str(m.unit, 20) || '', value: numv(m.value), rank: int(m.rank), pool: int(m.pool) || int(b.pool_size) })).filter((m) => m.metric);
  if (metrics.length) {
    await sql`insert into intel_team_snapshot_metrics (snapshot_id, metric, category, unit, value, rank, pool)
      select * from json_to_recordset(${JSON.stringify(metrics)}::json) as x(snapshot_id uuid, metric text, category text, unit text, value numeric, rank int, pool int)
      on conflict do nothing`;
  }
  return { id: row.id, team: t ? t.name : name, linked_to_volta_club: !!teamId, metrics: metrics.length, settings_key: teamKey(s) };
}
export async function teamSnapshotHistory(team, metric) {
  const snaps = await sql`select s.*, (current_date - s.captured_on) > 30 stale,
      coalesce((select json_agg(json_build_object('metric', m.metric, 'category', m.category, 'unit', m.unit, 'value', m.value, 'rank', m.rank, 'pool', m.pool) order by m.category, m.metric)
        from intel_team_snapshot_metrics m where m.snapshot_id = s.id and (${metric || null}::text is null or lower(m.metric) like ${'%' + String(metric || '').toLowerCase() + '%'})), '[]') metrics
    from intel_team_snapshots s where lower(s.team_name) like ${'%' + String(team).toLowerCase() + '%'} order by s.captured_on desc, s.created_at desc limit 40`;
  const groups = {};
  for (const s of snaps) (groups[s.settings_key] = groups[s.settings_key] || []).push({ snapshot_id: s.id, captured_on: s.captured_on, stale: s.stale, team: s.team_name,
    competition: s.competition, season: s.season, benchmark: s.benchmark, pool_size: s.pool_size, basis: s.basis, matches: s.matches, notes: s.notes, metrics: s.metrics });
  return { groups: Object.entries(groups).map(([k, v]) => ({ settings: k, snapshots: v })),
    rule: 'Compare only snapshots inside the same group (same competition, season, benchmark and basis). Snapshots older than 30 days are stale.' };
}

// ---- Subscriptions and deliverables ----
export const FREQ = { weekly_prematch: 'Weekly pre-match report', monthly_review: 'Monthly performance review', one_off: 'One-off report', sample: 'Free sample report' };
export async function saveSubscription(b) {
  const freq = FREQ[b.frequency] ? b.frequency : null;
  if (!freq) throw new Error('frequency must be one of ' + Object.keys(FREQ).join(', '));
  const c = await resolveClub(b.club, Number.isInteger(b.sm_team_id) ? b.sm_team_id : undefined);
  if (!c.id && c.candidates && c.candidates.length) return { saved: false, candidates: c.candidates, note: 'More than one club matches; call again with sm_team_id.' };
  const [vt] = c.id ? await sql`select id from intel_teams where id = ${c.id}` : [];
  const vals = [vt ? vt.id : null, c.id || null, c.name, str(b.service, 80) || FREQ[freq], freq, numv(b.price), (str(b.currency, 3) || 'GBP').toUpperCase(),
    str(b.status, 20) || (freq === 'sample' ? 'sample' : 'active'), date(b.start_on) || today(), date(b.end_on), str(b.contact_name, 120), str(b.contact_email, 160), str(b.notes, 2000), str(b.created_by, 60)];
  if (/^[0-9a-f-]{36}$/i.test(b.id || '')) {
    await sql`update intel_subscriptions set price = coalesce(${vals[5]}, price), status = ${vals[7]}, end_on = coalesce(${vals[9]}, end_on),
      contact_name = coalesce(${vals[10]}, contact_name), contact_email = coalesce(${vals[11]}, contact_email), notes = coalesce(${vals[12]}, notes), updated_at = now() where id = ${b.id}`;
    return { saved: true, id: b.id, updated: true };
  }
  const [row] = await sql`insert into intel_subscriptions (team_id, sm_team_id, team_name, service, frequency, price, currency, status, start_on, end_on, contact_name, contact_email, notes, created_by)
    values (${vals[0]}, ${vals[1]}, ${vals[2]}, ${vals[3]}, ${vals[4]}, ${vals[5]}, ${vals[6]}, ${vals[7]}, ${vals[8]}, ${vals[9]}, ${vals[10]}, ${vals[11]}, ${vals[12]}, ${vals[13]}) returning id`;
  return { saved: true, id: row.id, club: c.name, sm_team_id: c.id, fixtures_available: !!c.id };
}
export async function listSubscriptions(o = {}) {
  return sql`select s.*, (select count(*)::int from intel_deliverables d where d.subscription_id = s.id and d.status = 'sent') sent,
      (select min(d.due_on) from intel_deliverables d where d.subscription_id = s.id and d.status in ('due', 'in_progress')) next_due
    from intel_subscriptions s where (${o.all ? true : false} or s.status in ('active', 'sample', 'trial'))
      and (${o.club || null}::text is null or lower(s.team_name) like ${'%' + String(o.club || '').toLowerCase() + '%'}) order by s.team_name`;
}
// Create the upcoming deliverables: one pre-match report per fixture (due 2 days before), one monthly review per month end.
export async function planDeliverables(o = {}) {
  const subs = await sql`select * from intel_subscriptions where status in ('active', 'sample', 'trial') and frequency in ('weekly_prematch', 'monthly_review')
    and (${o.subscription_id || null}::uuid is null or id = ${o.subscription_id || null}::uuid)`;
  const out = [];
  for (const s of subs) {
    if (s.frequency === 'weekly_prematch') {
      if (!s.sm_team_id) { out.push({ club: s.team_name, note: 'No Sportmonks club id, so fixtures cannot be read. Re-save the subscription with sm_team_id.' }); continue; }
      const f = await nextFixtures(s.team_name, { sm_team_id: s.sm_team_id, days: int(o.days, 21) });
      let made = 0;
      for (const x of f.fixtures) {
        const due = addDays(x.starting_at.slice(0, 10), -2);
        const r = await sql`insert into intel_deliverables (subscription_id, team_name, kind, fixture_id, opponent, match_at, home_away, due_on)
          values (${s.id}, ${s.team_name}, 'Pre-match report', ${x.id}, ${x.opponent}, ${x.starting_at}, ${x.home_away}, ${due})
          on conflict (subscription_id, fixture_id) where fixture_id is not null do update set match_at = excluded.match_at, due_on = case when intel_deliverables.status = 'due' then excluded.due_on else intel_deliverables.due_on end, updated_at = now()
          returning (xmax = 0) inserted`;
        if (r[0] && r[0].inserted) made++;
      }
      out.push({ club: s.team_name, fixtures: f.fixtures.length, new_deliverables: made });
    } else {
      const now = new Date(); let made = 0;
      for (const k of [0, 1]) {
        const end = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1 + k, 0)).toISOString().slice(0, 10);
        const r = await sql`insert into intel_deliverables (subscription_id, team_name, kind, due_on) values (${s.id}, ${s.team_name}, 'Monthly performance review', ${end})
          on conflict (subscription_id, kind, due_on) where fixture_id is null do nothing returning id`;
        made += r.length;
      }
      out.push({ club: s.team_name, new_deliverables: made });
    }
  }
  return out;
}
export async function deliverablesDue(o = {}) {
  const until = addDays(today(), int(o.days, 14));
  return sql`select d.id, d.team_name club, d.kind, d.opponent, d.match_at, d.home_away, d.due_on, d.status, d.sent_on, d.notes,
      s.price, s.currency, s.contact_name, doc.token, case when doc.token is not null then ${SITE + '/r/'} || doc.token end link
    from intel_deliverables d left join intel_subscriptions s on s.id = d.subscription_id left join intel_documents doc on doc.id = d.document_id
    where (${o.include_sent ? true : false} or d.status in ('due', 'in_progress')) and d.due_on <= ${until}
      and (${o.club || null}::text is null or lower(d.team_name) like ${'%' + String(o.club || '').toLowerCase() + '%'})
    order by d.due_on, d.match_at`;
}
export async function updateDeliverable(b) {
  if (!/^[0-9a-f-]{36}$/i.test(b.id || '')) throw new Error('deliverable id is required');
  const st = ['due', 'in_progress', 'sent', 'skipped'].includes(b.status) ? b.status : null;
  await sql`update intel_deliverables set status = coalesce(${st}, status), sent_on = case when ${st} = 'sent' then coalesce(${date(b.sent_on)}::date, current_date) else sent_on end,
    notes = coalesce(${str(b.notes, 2000)}, notes), document_id = coalesce(${/^[0-9a-f-]{36}$/i.test(b.document_id || '') ? b.document_id : null}::uuid, document_id), updated_at = now() where id = ${b.id}`;
  return { saved: true };
}

// ---- Per-90 rankings from the Sportmonks season record ----
const STAT = { shots: 42, shots_on_target: 86 };
const COLS = { goals: 'ps.goals', assists: 'ps.assists', key_passes: 'ps.key_passes', tackles: 'ps.tackles', interceptions: 'ps.interceptions',
  duels_won: 'ps.duels_won', dribbles: 'ps.dribbles', xg: 'ps.xg', goals_assists: '(coalesce(ps.goals,0)+coalesce(ps.assists,0))' };
export const RANK_METRICS = [...Object.keys(COLS), ...Object.keys(STAT), 'rating', 'pass_pct'];
export async function rankPlayers(o = {}) {
  const metric = RANK_METRICS.includes(o.metric) ? o.metric : 'goals_assists';
  const per90 = !['rating', 'pass_pct'].includes(metric);
  const expr = COLS[metric] || (STAT[metric] ? `(select case when jsonb_typeof(x->'v') = 'object' then (x->'v'->>'total')::numeric when jsonb_typeof(x->'v') = 'number' then (x->>'v')::numeric end
      from jsonb_array_elements(coalesce(ps.stats, '[]'::jsonb)) x where (x->>'t')::int = ${STAT[metric]} limit 1)` : `ps.${metric}`);
  const params = []; const P = (v) => { params.push(v); return '$' + params.length; };
  const where = ['l.tracked', 'ps.season_id = coalesce(l.data_season_id, l.current_season_id)', `coalesce(ps.minutes, 0) >= ${P(int(o.min_minutes, 450))}`];
  if (o.position) { const pos = resolvePosition(o.position); if (pos) where.push(`coalesce(pm.primary_position, p.detailed_position) = ${P(pos.name)}`); }
  if (o.league) where.push(`lower(l.name) = ${P(String(o.league).toLowerCase())}`);
  if (o.country) where.push(`lower(l.country) = ${P(String(o.country).toLowerCase())}`);
  if (int(o.age_max) != null) where.push(`extract(year from age(p.dob)) <= ${P(int(o.age_max))}`);
  if (int(o.age_min) != null) where.push(`extract(year from age(p.dob)) >= ${P(int(o.age_min))}`);
  const text = `with base as (select distinct on (p.id) p.id, p.name, extract(year from age(p.dob))::int age, coalesce(pm.primary_position, p.detailed_position) position,
        t.name club, l.name league, l.country, ps.minutes, ${expr} raw
      from intel_player_seasons ps join intel_players p on p.id = ps.player_id join intel_leagues l on l.id = ps.league_id
      left join intel_teams t on t.id = ps.team_id left join intel_player_meta pm on pm.player_id = p.id
      where ${where.join(' and ')} order by p.id, (l.sub_type = 'domestic') desc, ps.minutes desc nulls last),
    scored as (select *, ${per90 ? 'round(raw * 90.0 / nullif(minutes, 0), 3)' : 'round(raw, 2)'} score from base where raw is not null)
    select *, rank() over (order by score desc) rnk, count(*) over () pool from scored order by score desc limit ${Math.min(int(o.limit, 25), 100)}`;
  const rows = await sql.query(text, params);
  return { metric, basis: per90 ? 'per 90 minutes' : 'season average', min_minutes: int(o.min_minutes, 450), pool: rows[0] ? Number(rows[0].pool) : 0,
    players: rows.map((r) => ({ rank: Number(r.rnk), name: r.name, club: r.club, league: r.league, age: r.age, position: r.position, minutes: r.minutes, total: r.raw == null ? null : Number(r.raw), value: Number(r.score) })),
    note: 'Sportmonks season data for the current season in leagues Volta tracks. Coverage of some stats varies by league; players without the stat are left out.' };
}

// ---- Branded documents ----
export const newToken = () => { const A = 'abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789'; const b = randomBytes(22); let s = ''; for (let i = 0; i < 22; i++) s += A[b[i] % A.length]; return s; };
export async function saveDocument(b) {
  const types = ['pre_match', 'club_review', 'player_profile', 'league_comparison', 'custom'];
  const type = types.includes(b.type) ? b.type : 'custom';
  const c = b.content || {};
  if (!str(c.title, 160)) throw new Error('content.title is required');
  if (!Array.isArray(c.pages) || !c.pages.length) throw new Error('content.pages must have at least one page');
  let version = 1, prev = null;
  if (/^[0-9a-f-]{36}$/i.test(b.previous_id || '')) { const [p] = await sql`select id, version from intel_documents where id = ${b.previous_id}`; if (p) { version = p.version + 1; prev = p.id; } }
  const token = newToken();
  const [row] = await sql`insert into intel_documents (token, type, title, content, team_name, player_name, deliverable_id, version, previous_id, created_by)
    values (${token}, ${type}, ${str(c.title, 160)}, ${JSON.stringify(c)}::jsonb, ${str(b.team, 120)}, ${str(b.player, 120)},
      ${/^[0-9a-f-]{36}$/i.test(b.deliverable_id || '') ? b.deliverable_id : null}, ${version}, ${prev}, ${str(b.created_by, 60)}) returning id`;
  if (/^[0-9a-f-]{36}$/i.test(b.deliverable_id || '')) await sql`update intel_deliverables set document_id = ${row.id}, status = case when status = 'due' then 'in_progress' else status end, updated_at = now() where id = ${b.deliverable_id}`;
  return { id: row.id, token, version, link: SITE + '/r/' + token };
}
export async function getDocument(token) {
  if (!/^[A-Za-z0-9]{16,40}$/.test(token || '')) return null;
  const [d] = await sql`select * from intel_documents where token = ${token}`;
  return d || null;
}

// ---- Contacts import (Apollo export or hand-made sheet) ----
const pick = (r, keys) => { for (const k of keys) { const v = r[k]; if (v != null && String(v).trim() !== '') return String(v).trim(); } return null; };
const norm = (r) => { const o = {}; for (const [k, v] of Object.entries(r || {})) o[String(k).toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '')] = v; return o; };
export async function importContacts(rows, { source = 'Apollo', by = null } = {}) {
  const data = (Array.isArray(rows) ? rows : []).slice(0, 2000).map(norm).map((r) => {
    const first = pick(r, ['first_name', 'firstname']), last = pick(r, ['last_name', 'lastname', 'surname']);
    return { name: str(pick(r, ['name', 'full_name']) || [first, last].filter(Boolean).join(' '), 120),
      role: str(pick(r, ['title', 'job_title', 'role', 'position']), 120), club: str(pick(r, ['company', 'company_name', 'club', 'organisation', 'organization', 'account_name']), 160),
      email: str(pick(r, ['email', 'work_email', 'email_address']) || pick(r, ['guessed_email_unverified', 'guessed_email']), 160), phone: str(pick(r, ['phone', 'mobile_phone', 'corporate_phone', 'work_direct_phone', 'other_phone', 'company_phone']), 60),
      linkedin: str(pick(r, ['person_linkedin_url', 'linkedin_url', 'linkedin', 'linkedin_profile']), 300), country: str(pick(r, ['country', 'person_country', 'company_country']), 80),
      email_status: str(!pick(r, ['email', 'work_email', 'email_address']) && pick(r, ['guessed_email_unverified', 'guessed_email']) ? 'Guessed: unverified' : pick(r, ['email_status']), 80), notes: str([pick(r, ['role_group']), pick(r, ['league', 'league_tab', 'league_2026_27']), pick(r, ['notes', 'note'])].filter(Boolean).join('; ') || null, 1000), verified: date(String(pick(r, ['last_verified', 'verified_on', 'date_checked']) || '').slice(0, 10)) };
  }).filter((r) => r.name);
  if (!data.length) return { added: 0, note: 'No rows with a name. Expected columns like First Name, Last Name, Title, Company, Email.' };
  const existing = await sql`select lower(coalesce(email, '')) email, lower(name) || '|' || lower(coalesce(club_name, '')) k from intel_contacts`;
  const seenE = new Set(existing.map((x) => x.email).filter(Boolean)), seenK = new Set(existing.map((x) => x.k));
  const fresh = [], dupes = [];
  for (const r of data) {
    const k = r.name.toLowerCase() + '|' + String(r.club || '').toLowerCase();
    if ((r.email && seenE.has(r.email.toLowerCase())) || (!r.email && seenK.has(k)) || (r.email && !/^general inbox/i.test(r.name) && seenK.has(k))) { dupes.push(r.name + (r.club ? ' (' + r.club + ')' : '')); continue; }
    if (r.email) seenE.add(r.email.toLowerCase()); seenK.add(k); fresh.push(r);
  }
  if (fresh.length) {
    await sql`insert into intel_contacts (name, role, club_name, email, phone, linkedin, country, email_status, notes, last_verified, source, added_by, team_id)
      select x.name, x.role, x.club, x.email, x.phone, x.linkedin, x.country, x.email_status, x.notes, coalesce(x.verified, current_date), ${source}, ${by},
        (select t.id from intel_teams t where lower(t.name) = lower(x.club) or lower(regexp_replace(t.name, '^(fc|afc|sc|cf) | (fc|afc|sc|cf)$', '', 'gi')) = lower(regexp_replace(x.club, '^(fc|afc|sc|cf) | (fc|afc|sc|cf)$', '', 'gi')) limit 1)
      from json_to_recordset(${JSON.stringify(fresh)}::json) as x(name text, role text, club text, email text, phone text, linkedin text, country text, email_status text, notes text, verified date)`;
  }
  const unmatched = fresh.length ? await sql`select distinct club_name from intel_contacts where team_id is null and club_name is not null and source = ${source} and created_at > now() - interval '2 minutes' limit 40` : [];
  return { added: fresh.length, skipped_duplicates: dupes.length, duplicates: dupes.slice(0, 30), clubs_not_linked: unmatched.map((x) => x.club_name),
    note: 'Contacts whose club is not in Volta are kept with the club name and can be linked later.' };
}
