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
      await sql`alter table intel_contacts add column if not exists email_quality text`;
      await sql`alter table intel_contacts add column if not exists side text`;
      await sql`alter table intel_interactions add column if not exists side text`;
      await sql`create table if not exists intel_club_leads (club_key text not null, side text not null, contact_id uuid not null, set_by text, set_on date not null default current_date, primary key (club_key, side))`;
      await sql`create table if not exists intel_mandates (
        id uuid primary key default gen_random_uuid(), team_id int, club_name text not null, role text not null, position text,
        authoriser_contact_id uuid, authoriser_name text, status text not null default 'Prospect', scope text, exclusive boolean,
        fee_terms text, retainer numeric, success_fee text, currency text not null default 'GBP', brief_id uuid,
        opened_on date not null default current_date, requested_on date, signed_on date, expires_on date, closed_on date, outcome text,
        owner text, next_action text, due_on date, notes text, created_by text, created_at timestamptz not null default now(), updated_at timestamptz not null default now())`;
      await sql`create table if not exists intel_outreach (
        id uuid primary key default gen_random_uuid(), side text not null default 'Management', team_id int, club_name text, contact_id uuid,
        contact_name text, email text, sent_on date not null default current_date, subject text, angle text, step int not null default 1,
        follow_up_due date, reply_status text not null default 'No reply', replied_on date, opt_out boolean not null default false,
        mandate_id uuid, notes text, sent_by text, created_at timestamptz not null default now(), updated_at timestamptz not null default now())`;
      await sql`create index if not exists intel_outreach_due on intel_outreach (follow_up_due) where reply_status = 'No reply'`;
      await sql`alter table intel_briefs alter column team_id drop not null`;
      for (const c of ['club_name text', 'priorities text', 'fee_min numeric', 'wage_min numeric', 'wage_max numeric', 'wage_currency text', 'wage_period text', 'mandate_id uuid']) {
        await sql.query('alter table intel_briefs add column if not exists ' + c);
      }
      await sql`create table if not exists intel_sync_state (k text primary key, v text, at timestamptz not null default now())`;
      const [m1] = await sql`select k from intel_sync_state where k = 'mig_email_quality_1'`;
      if (!m1) {
        await sql`update intel_contacts set email_quality = case
            when email is null or email = '' then 'No email'
            when email_status ilike 'general inbox%' then 'General inbox'
            when email_status ilike 'guess%' or email_status ilike '%could not verify%' then 'Guessed'
            when email_status ilike '%old file%' or email_status ilike 'possible match%' then 'Old'
            when email_status ilike 'verified%' or email_status ilike 'confirmed at club%' then 'Verified'
            when email_status is null and source is null and last_verified is not null then 'Verified'
            else 'Unchecked' end`;
        await sql`update intel_contacts set last_verified = null where email_quality not in ('Verified', 'General inbox') and source is not null`;
        await sql`insert into intel_sync_state (k, v) values ('mig_email_quality_1', 'done')`;
      }
      // 29 Dec 2026: Sportmonks Pro plan does not include the Africa Cup of Nations (needs a separate package), so stop tracking it.
      const [m3] = await sql`select k from intel_sync_state where k = 'mig_untrack_afcon'`;
      if (!m3) {
        await sql`update intel_leagues set tracked = false where id = 1117`;
        await sql`insert into intel_sync_state (k, v) values ('mig_untrack_afcon', 'done')`;
      }
      const [m2] = await sql`select k from intel_sync_state where k = 'mig_email_quality_2'`;
      if (!m2) {
        await sql`update intel_contacts set email_status = trim(substring(notes from 'Email status: ([^;|\n]+)')) where email_status is null and notes ~* 'email status:'`;
        await sql`update intel_contacts set email_quality = case
            when email is null or email = '' then 'No email'
            when email_status ilike 'general inbox%' or name ilike 'general inbox%' then 'General inbox'
            when email_status ilike '%guess%' or email_status ilike '%unverified%' or email_status ilike '%could not verify%' then 'Guessed'
            when email_status ilike '%old%' or email_status ilike 'possible match%' then 'Old'
            when email_status ilike 'verified%' or email_status ilike 'confirmed%' or email_status ilike 'valid%' then 'Verified'
            else email_quality end
          where email_quality = 'Unchecked' or email_quality is null`;
        await sql`update intel_contacts set last_verified = coalesce(last_verified, created_at::date) where email_quality in ('Verified', 'General inbox')`;
        await sql`insert into intel_sync_state (k, v) values ('mig_email_quality_2', 'done')`;
        await linkClubs();
      }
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
export const quality = (status, email) => {
  const t = String(status || '').toLowerCase();
  if (!email) return 'No email';
  if (t.startsWith('general inbox')) return 'General inbox';
  if (t.includes('guess') || t.includes('could not verify') || t.includes('unverified')) return 'Guessed';
  if (t.includes('old') || t.startsWith('possible match')) return 'Old';
  if (t.startsWith('verified') || t.startsWith('confirmed') || t === 'valid') return 'Verified';
  return 'Unchecked';
};
const clubKey = (n) => String(n || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\b(fc|afc|sc|cf|club|saudi club|football club)\b/g, ' ').replace(/^al[\s-]+/, 'al ').replace(/[^a-z0-9]+/g, '');
export async function linkClubs() {
  const teams = await sql`select id, name from intel_teams`;
  const map = new Map();
  for (const t of teams) { const k = clubKey(t.name); if (k && !map.has(k)) map.set(k, t.id); }
  const loose = await sql`select distinct club_name from intel_contacts where team_id is null and club_name is not null`;
  let linked = 0; const still = [];
  for (const c of loose) {
    const id = map.get(clubKey(c.club_name)) || map.get(clubKey(c.club_name).replace(/^al/, ''));
    if (id) { const r = await sql`update intel_contacts set team_id = ${id} where team_id is null and club_name = ${c.club_name} returning id`; linked += r.length; } else still.push(c.club_name);
  }
  return { linked, clubs_not_in_volta: still };
}
export async function importContacts(rows, { source = 'Apollo', by = null, side = null } = {}) {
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
    for (const r of fresh) {
      if (!r.email_status && r.notes) { const m = String(r.notes).match(/email status:\s*([^;|\n]+)/i); if (m) r.email_status = m[1].trim(); }
      if (!r.email_status && /^general inbox/i.test(r.name)) r.email_status = 'General inbox';
      r.quality = quality(r.email_status, r.email);
    }
    await sql`insert into intel_contacts (name, role, club_name, email, phone, linkedin, country, email_status, email_quality, notes, last_verified, source, added_by, side, team_id)
      select x.name, x.role, x.club, x.email, x.phone, x.linkedin, x.country, x.email_status, x.quality, x.notes,
        case when x.quality in ('Verified', 'General inbox') then coalesce(x.verified, current_date) else x.verified end, ${source}, ${by}, ${side},
        (select t.id from intel_teams t where lower(t.name) = lower(x.club) or lower(regexp_replace(t.name, '^(fc|afc|sc|cf) | (fc|afc|sc|cf)$', '', 'gi')) = lower(regexp_replace(x.club, '^(fc|afc|sc|cf) | (fc|afc|sc|cf)$', '', 'gi')) limit 1)
      from json_to_recordset(${JSON.stringify(fresh)}::json) as x(name text, role text, club text, email text, phone text, linkedin text, country text, email_status text, quality text, notes text, verified date)`;
  }
  const link = fresh.length ? await linkClubs() : { clubs_not_in_volta: [] };
  const counts = {}; for (const r of fresh) counts[r.quality] = (counts[r.quality] || 0) + 1;
  return { added: fresh.length, by_email_quality: counts, skipped_duplicates: dupes.length, duplicates: dupes.slice(0, 30), clubs_not_linked: link.clubs_not_in_volta.slice(0, 60),
    note: 'Contacts whose club is not in Volta are kept with the club name and can be linked later.' };
}

// ---- Management side: lead contacts, mandates, briefs, outreach ----
export const SIDES = ['Intelligence', 'Management'];
export const side = (v) => { const t = String(v || '').toLowerCase(); return t.startsWith('int') ? 'Intelligence' : t.startsWith('man') ? 'Management' : null; };
async function clubRef(name) {
  const n = str(name, 160); if (!n) throw new Error('club is required');
  const [t] = await sql`select id, name from intel_teams where lower(name) = ${n.toLowerCase()} limit 1`;
  if (t) return { team_id: t.id, club_name: t.name, key: 't' + t.id };
  const teams = await sql`select id, name from intel_teams`;
  const k = clubKey(n); let m = teams.find((x) => clubKey(x.name) === k);
  if (!m && k.length >= 4) { const pre = teams.filter((x) => clubKey(x.name).startsWith(k)); if (pre.length === 1) m = pre[0]; }
  return m ? { team_id: m.id, club_name: m.name, key: 't' + m.id } : { team_id: null, club_name: n, key: 'n' + k };
}
async function contactRef(nameOrId, club) {
  if (!nameOrId) return null;
  if (/^[0-9a-f-]{36}$/i.test(nameOrId)) { const [c] = await sql`select id, name, email from intel_contacts where id = ${nameOrId}`; return c || null; }
  const rows = await sql`select c.id, c.name, c.email, coalesce(t.name, c.club_name) club from intel_contacts c left join intel_teams t on t.id = c.team_id
    where lower(c.name) = ${String(nameOrId).toLowerCase()} or lower(c.email) = ${String(nameOrId).toLowerCase()}`;
  const f = club ? rows.filter((r) => clubKey(r.club) === clubKey(club)) : rows;
  return (f.length ? f : rows)[0] || null;
}
export async function setLead(b) {
  const sd = side(b.side); if (!sd) throw new Error('side must be Intelligence or Management');
  const c = await clubRef(b.club); const ct = await contactRef(b.contact, b.club);
  if (!ct) throw new Error('Contact not found: ' + b.contact);
  await sql`insert into intel_club_leads (club_key, side, contact_id, set_by) values (${c.key}, ${sd}, ${ct.id}, ${str(b.by, 60)})
    on conflict (club_key, side) do update set contact_id = excluded.contact_id, set_by = excluded.set_by, set_on = current_date`;
  await sql`update intel_contacts set side = case when side is null or side = ${sd} then ${sd} else 'Both' end where id = ${ct.id}`;
  return { saved: true, club: c.club_name, side: sd, lead: ct.name };
}
export async function leadsFor(clubName) {
  const c = await clubRef(clubName);
  return sql`select l.side, c.id, c.name, c.role, c.email, c.email_quality from intel_club_leads l join intel_contacts c on c.id = l.contact_id where l.club_key = ${c.key}`;
}
export const MANDATE_STATUS = ['Prospect', 'In conversation', 'Brief qualified', 'Mandate requested', 'Mandate signed', 'Filled', 'Closed'];
export async function saveMandate(b) {
  const st = b.status ? MANDATE_STATUS.find((x) => x.toLowerCase() === String(b.status).toLowerCase()) : null;
  if (b.status && !st) throw new Error('status must be one of: ' + MANDATE_STATUS.join(', '));
  const auth = b.authoriser ? await contactRef(b.authoriser, b.club) : null;
  const f = { role: str(b.role, 160), position: str(b.position, 40), authoriser_contact_id: auth ? auth.id : null, authoriser_name: auth ? auth.name : str(b.authoriser, 120),
    scope: str(b.scope, 400), exclusive: typeof b.exclusive === 'boolean' ? b.exclusive : null, fee_terms: str(b.fee_terms, 600), retainer: numv(b.retainer),
    success_fee: str(b.success_fee, 120), currency: str(b.currency, 3) ? String(b.currency).toUpperCase() : null, requested_on: date(b.requested_on), signed_on: date(b.signed_on),
    expires_on: date(b.expires_on), closed_on: date(b.closed_on), outcome: str(b.outcome, 400), owner: str(b.owner, 60), next_action: str(b.next_action, 300), due_on: date(b.due_on), notes: str(b.notes, 4000) };
  if (/^[0-9a-f-]{36}$/i.test(b.id || '')) {
    const today_ = today();
    await sql`update intel_mandates set role = coalesce(${f.role}, role), position = coalesce(${f.position}, position), authoriser_contact_id = coalesce(${f.authoriser_contact_id}::uuid, authoriser_contact_id),
      authoriser_name = coalesce(${f.authoriser_name}, authoriser_name), status = coalesce(${st}, status), scope = coalesce(${f.scope}, scope), exclusive = coalesce(${f.exclusive}, exclusive),
      fee_terms = coalesce(${f.fee_terms}, fee_terms), retainer = coalesce(${f.retainer}, retainer), success_fee = coalesce(${f.success_fee}, success_fee), currency = coalesce(${f.currency}, currency),
      requested_on = coalesce(${f.requested_on}::date, requested_on, case when ${st} = 'Mandate requested' then ${today_}::date end),
      signed_on = coalesce(${f.signed_on}::date, signed_on, case when ${st} = 'Mandate signed' then ${today_}::date end),
      expires_on = coalesce(${f.expires_on}::date, expires_on), closed_on = coalesce(${f.closed_on}::date, closed_on, case when ${st} in ('Filled', 'Closed') then ${today_}::date end),
      outcome = coalesce(${f.outcome}, outcome), owner = coalesce(${f.owner}, owner), next_action = coalesce(${f.next_action}, next_action), due_on = coalesce(${f.due_on}::date, due_on),
      notes = case when ${f.notes}::text is null then notes when notes is null then ${f.notes} else notes || E'\n' || ${f.notes} end, updated_at = now() where id = ${b.id}`;
    return { saved: true, id: b.id, updated: true };
  }
  const c = await clubRef(b.club);
  if (!f.role) throw new Error('role is required (e.g. "Left-footed centre back")');
  const [row] = await sql`insert into intel_mandates (team_id, club_name, role, position, authoriser_contact_id, authoriser_name, status, scope, exclusive, fee_terms, retainer, success_fee,
      currency, requested_on, signed_on, expires_on, owner, next_action, due_on, notes, created_by)
    values (${c.team_id}, ${c.club_name}, ${f.role}, ${f.position}, ${f.authoriser_contact_id}, ${f.authoriser_name}, ${st || 'Prospect'}, ${f.scope}, ${f.exclusive}, ${f.fee_terms},
      ${f.retainer}, ${f.success_fee}, ${f.currency || 'GBP'}, ${f.requested_on}, ${f.signed_on}, ${f.expires_on}, ${f.owner}, ${f.next_action}, ${f.due_on}, ${f.notes}, ${str(b.by, 60)}) returning id`;
  return { saved: true, id: row.id, club: c.club_name, linked_to_volta_club: !!c.team_id };
}
export async function listMandates(o = {}) {
  return sql`select m.*, b.id brief_id_, b.priorities, b.deal_types, b.fee_min, b.fee_cap fee_max, b.fee_currency, b.wage_min, b.wage_max, b.wage_currency, b.wage_period, b.deadline,
      (select count(*)::int from intel_outreach o where (o.mandate_id = m.id or lower(o.club_name) = lower(m.club_name)) and o.side = 'Management') outreach_count
    from intel_mandates m left join intel_briefs b on b.id = m.brief_id or b.mandate_id = m.id
    where (${o.club || null}::text is null or lower(m.club_name) like ${'%' + String(o.club || '').toLowerCase() + '%'})
      and (${o.status || null}::text is null or lower(m.status) = ${String(o.status || '').toLowerCase()})
      and (${o.all ? true : false} or m.status not in ('Filled', 'Closed'))
    order by array_position(${MANDATE_STATUS}::text[], m.status) desc, m.updated_at desc limit 100`;
}
export async function saveBriefMgmt(b) {
  const pos = b.position ? resolvePosition(b.position) : null;
  const c = b.club ? await clubRef(b.club) : null;
  const deal = b.deal_type ? (/loan/i.test(b.deal_type) && /perm/i.test(b.deal_type) ? 'Loan or permanent' : /loan/i.test(b.deal_type) ? 'Loan' : /perm/i.test(b.deal_type) ? 'Permanent' : str(b.deal_type, 60)) : null;
  const period = b.wage_period ? (/week/i.test(b.wage_period) ? 'week' : /month/i.test(b.wage_period) ? 'month' : /year|annum|annual/i.test(b.wage_period) ? 'year' : null) : null;
  const v = { title: str(b.title, 160), roles: str(b.role_profile, 300), priorities: str(b.priorities, 1000), deal: deal, fee_min: numv(b.fee_min), fee_max: numv(b.fee_max),
    fee_cur: str(b.fee_currency, 3) ? String(b.fee_currency).toUpperCase() : null, wage_min: numv(b.wage_min), wage_max: numv(b.wage_max),
    wage_cur: str(b.wage_currency, 3) ? String(b.wage_currency).toUpperCase() : null, period, deadline: date(b.deadline), age_max: int(b.age_max), foot: str(b.foot, 10),
    window: str(b.window, 60), comments: str(b.notes, 4000), mandate: /^[0-9a-f-]{36}$/i.test(b.mandate_id || '') ? b.mandate_id : null,
    status: ['draft', 'open', 'paused', 'filled', 'expired', 'closed'].includes(b.status) ? b.status : null, source: ['confirmed', 'reported', 'inferred'].includes(b.source) ? b.source : null };
  if (/^[0-9a-f-]{36}$/i.test(b.id || '')) {
    await sql`update intel_briefs set title = coalesce(${v.title}, title), position = coalesce(${pos ? pos.name : null}, position), roles = coalesce(${v.roles}, roles),
      priorities = coalesce(${v.priorities}, priorities), deal_types = coalesce(${v.deal}, deal_types), fee_min = coalesce(${v.fee_min}, fee_min), fee_cap = coalesce(${v.fee_max}, fee_cap),
      fee_currency = coalesce(${v.fee_cur}, fee_currency), wage_min = coalesce(${v.wage_min}, wage_min), wage_max = coalesce(${v.wage_max}, wage_max),
      wage_currency = coalesce(${v.wage_cur}, wage_currency), wage_period = coalesce(${v.period}, wage_period), deadline = coalesce(${v.deadline}::date, deadline),
      age_max = coalesce(${v.age_max}, age_max), foot = coalesce(${v.foot}, foot), window_name = coalesce(${v.window}, window_name), mandate_id = coalesce(${v.mandate}::uuid, mandate_id),
      status = coalesce(${v.status}, status), source = coalesce(${v.source}, source),
      comments = case when ${v.comments}::text is null then comments when comments is null then ${v.comments} else comments || E'\n' || ${v.comments} end, updated_at = now() where id = ${b.id}`;
    if (v.mandate) await sql`update intel_mandates set brief_id = ${b.id}, updated_at = now() where id = ${v.mandate}`;
    return { saved: true, id: b.id, updated: true };
  }
  if (!c || !pos) throw new Error('club and a recognised position are required for a new brief');
  const [row] = await sql`insert into intel_briefs (team_id, club_name, title, position, roles, priorities, foot, fee_min, fee_cap, fee_currency, fee_essential, wage_min, wage_max, wage_currency, wage_period,
      age_max, deal_types, window_name, deadline, source, status, comments, owner, mandate_id)
    values (${c.team_id}, ${c.club_name}, ${v.title}, ${pos.name}, ${v.roles}, ${v.priorities}, ${v.foot}, ${v.fee_min}, ${v.fee_max}, ${v.fee_cur || 'EUR'}, ${v.fee_max != null},
      ${v.wage_min}, ${v.wage_max}, ${v.wage_cur}, ${v.period}, ${v.age_max}, ${v.deal}, ${v.window}, ${v.deadline}, ${v.source || 'confirmed'}, ${v.status || 'open'}, ${v.comments}, ${str(b.by, 60)}, ${v.mandate}) returning id`;
  if (v.mandate) await sql`update intel_mandates set brief_id = ${row.id}, status = case when status in ('Prospect', 'In conversation') then 'Brief qualified' else status end, updated_at = now() where id = ${v.mandate}`;
  return { saved: true, id: row.id, club: c.club_name };
}
export const addWorkingDays = (d, n) => { const x = new Date(d + 'T12:00:00Z'); let k = 0; while (k < n) { x.setUTCDate(x.getUTCDate() + 1); const w = x.getUTCDay(); if (w !== 0 && w !== 6) k++; } return x.toISOString().slice(0, 10); };
export async function logOutreach(b) {
  const sd = side(b.side) || 'Management';
  const c = await clubRef(b.club);
  const ct = await contactRef(b.contact, b.club);
  if (ct) { const [o] = await sql`select opt_out from intel_contacts where id = ${ct.id}`; if (o && o.opt_out) return { saved: false, note: ct.name + ' has opted out. Do not contact.' }; }
  const sent = date(b.sent_on) || today();
  const step = int(b.step, 1);
  const [prev] = await sql`select max(sent_on) last, count(*)::int n from intel_outreach where side = ${sd} and (contact_id = ${ct ? ct.id : null}::uuid or (lower(club_name) = ${c.club_name.toLowerCase()}))`;
  const due = b.follow_up_due === null ? null : (date(b.follow_up_due) || (step < 3 ? addWorkingDays(sent, 4) : null));
  const [row] = await sql`insert into intel_outreach (side, team_id, club_name, contact_id, contact_name, email, sent_on, subject, angle, step, follow_up_due, mandate_id, notes, sent_by)
    values (${sd}, ${c.team_id}, ${c.club_name}, ${ct ? ct.id : null}, ${ct ? ct.name : str(b.contact, 120)}, ${str(b.email, 160) || (ct && ct.email) || null}, ${sent}, ${str(b.subject, 300)},
      ${str(b.angle, 400)}, ${step}, ${due}, ${/^[0-9a-f-]{36}$/i.test(b.mandate_id || '') ? b.mandate_id : null}, ${str(b.notes, 2000)}, ${str(b.by, 60)}) returning id`;
  if (step > 1) await sql`update intel_outreach set follow_up_due = null, updated_at = now() where side = ${sd} and id <> ${row.id} and reply_status = 'No reply' and follow_up_due is not null
    and (contact_id = ${ct ? ct.id : null}::uuid or lower(club_name) = ${c.club_name.toLowerCase()})`;
  await sql`insert into intel_interactions (at, contact_id, team_id, type, summary, by, side) values (${sent}, ${ct ? ct.id : null}, ${c.team_id}, 'Email',
    ${(step > 1 ? 'Follow-up ' + (step - 1) + ': ' : 'Outreach: ') + (str(b.subject, 300) || '') + (b.angle ? ' | Angle: ' + str(b.angle, 300) : '')}, ${str(b.by, 60)}, ${sd})`;
  return { saved: true, id: row.id, club: c.club_name, contact: ct ? ct.name : b.contact, follow_up_due: due, previously_contacted: prev && prev.n ? { times: prev.n, last: prev.last } : null };
}
export async function updateOutreach(b) {
  const st = ['No reply', 'Replied', 'Interested', 'Not interested', 'Bounced', 'Call booked'].find((x) => x.toLowerCase() === String(b.reply_status || '').toLowerCase()) || null;
  let id = /^[0-9a-f-]{36}$/i.test(b.id || '') ? b.id : null;
  if (!id && b.club) {
    const [r] = await sql`select id from intel_outreach where lower(club_name) like ${'%' + String(b.club).toLowerCase() + '%'} and (${b.contact || null}::text is null or lower(contact_name) like ${'%' + String(b.contact || '').toLowerCase() + '%'}) order by sent_on desc, created_at desc limit 1`;
    id = r && r.id;
  }
  if (!id) throw new Error('Outreach not found; give the id or the club (and contact).');
  const [o] = await sql`update intel_outreach set reply_status = coalesce(${st}, reply_status), replied_on = case when ${st}::text is not null and ${st} <> 'No reply' then coalesce(${date(b.replied_on)}::date, current_date) else replied_on end,
      follow_up_due = case when ${st}::text is not null and ${st} <> 'No reply' then null else coalesce(${date(b.follow_up_due)}::date, follow_up_due) end,
      opt_out = opt_out or ${b.opt_out === true}, notes = case when ${str(b.notes, 2000)}::text is null then notes when notes is null then ${str(b.notes, 2000)} else notes || E'\n' || ${str(b.notes, 2000)} end, updated_at = now()
    where id = ${id} returning contact_id, club_name, side`;
  if (b.opt_out === true && o.contact_id) await sql`update intel_contacts set opt_out = true, opt_out_note = coalesce(${str(b.notes, 300)}, 'Asked not to be contacted (' || current_date || ')') where id = ${o.contact_id}`;
  if (st && st !== 'No reply') await sql`insert into intel_interactions (contact_id, type, summary, by, side) values (${o.contact_id}, 'Reply', ${'Reply status: ' + st + (b.notes ? ' | ' + str(b.notes, 300) : '')}, ${str(b.by, 60)}, ${o.side})`;
  return { saved: true, id, club: o.club_name, reply_status: st, opt_out: b.opt_out === true };
}
export async function outreachList(o = {}) {
  const sd = side(o.side);
  if (o.due) return sql`select id, club_name club, contact_name contact, email, sent_on, subject, angle, step, follow_up_due, (follow_up_due < current_date) overdue
    from intel_outreach where reply_status = 'No reply' and follow_up_due is not null and follow_up_due <= ${addDays(today(), int(o.days, 0))}
      and (${sd}::text is null or side = ${sd}) order by follow_up_due, sent_on`;
  return sql`select id, side, club_name club, contact_name contact, email, sent_on, subject, angle, step, follow_up_due, reply_status, replied_on, opt_out, sent_by
    from intel_outreach where (${sd}::text is null or side = ${sd}) and (${o.club || null}::text is null or lower(club_name) like ${'%' + String(o.club || '').toLowerCase() + '%'})
      and (${o.status || null}::text is null or lower(reply_status) = ${String(o.status || '').toLowerCase()}) and sent_on >= ${addDays(today(), -int(o.days, 90))}
    order by sent_on desc, created_at desc limit 200`;
}
