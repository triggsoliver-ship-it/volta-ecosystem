// Shared queries for the Volta Intelligence app and the Claude connector (MCP).
import { sql } from './_db.js';
import { POSITIONS, resolvePosition, settingsKey } from './_intel_db.js';

export const CUR = 'coalesce(l.data_season_id, l.current_season_id)';
const int = (v, d = null) => { const n = parseInt(v, 10); return Number.isFinite(n) ? n : d; };
const numv = (v) => { if (v === '' || v == null) return null; const n = Number(v); return Number.isFinite(n) ? n : null; };
const str = (v, n) => (typeof v === 'string' ? v.trim().slice(0, n) : '') || null;
const date = (v) => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null);
export { int, numv, str, date };

// ---- Money ----
export async function fxTable() {
  const rows = await sql`select currency, eur_per_unit, rate_date, source from intel_fx`;
  const t = { EUR: { eur_per_unit: 1, rate_date: null, source: 'base' } };
  rows.forEach((r) => { t[r.currency] = { eur_per_unit: Number(r.eur_per_unit), rate_date: r.rate_date, source: r.source }; });
  return t;
}
export function toEur(amount, currency, fx) {
  if (amount == null) return null;
  const c = String(currency || 'EUR').toUpperCase();
  const r = fx[c];
  return r ? Number(amount) * r.eur_per_unit : null;
}

// ---- Player search: position (primary or including secondary), value range, unknown values, league, age, foot, minutes ----
const SORTS = {
  // Rating: players with at least 450 league minutes (five full games) first, so a single good match doesn't top the list.
  rating: '(coalesce(ps.minutes, 0) >= 450) desc, ps.rating desc nulls last', minutes: 'ps.minutes desc nulls last', goals: 'ps.goals desc nulls last',
  assists: 'ps.assists desc nulls last', ga90: 'ga90 desc nulls last', age: 'p.dob desc nulls last', name: 'p.name asc',
  value: 'val.amount_eur asc nulls last', value_desc: 'val.amount_eur desc nulls last',
};
export async function searchPlayers(o = {}) {
  const fx = await fxTable();
  const params = [];
  const P = (v) => { params.push(v); return '$' + params.length; };
  const where = ['l.tracked', `ps.season_id = ${CUR}`];
  const term = (o.q || o.name || '').toString().trim().toLowerCase();
  if (term) { const k = P('%' + term + '%'); where.push(`(lower(p.name) like ${k} or lower(coalesce(p.display_name, '')) like ${k} or lower(t.name) like ${k})`); }
  // Position: a detailed position (with football aliases) or a broad group.
  let pos = null, group = null;
  if (o.pos || o.position) {
    pos = resolvePosition(o.pos || o.position);
    if (!pos) { const g = String(o.pos || o.position).toLowerCase(); group = ['goalkeeper', 'defender', 'midfielder', 'attacker'].find((x) => g.startsWith(x.slice(0, 5))) || null; }
  }
  const scopeAll = o.scope === 'all' || o.include_secondary === true || o.include_secondary === 'true';
  let posMatch = `null::text`;
  if (pos) {
    const k = P(pos.name);
    // Primary = Volta-verified primary or Sportmonks detailed position. Players with only a broad position stay in that group.
    const prim = `coalesce(pm.primary_position, p.detailed_position) = ${k}`;
    const sec = `${k} = any(coalesce(pm.other_positions, '{}'))`;
    where.push(scopeAll ? `(${prim} or ${sec})` : prim);
    posMatch = `case when ${prim} then 'primary' when ${sec} then 'secondary' end`;
  } else if (group) {
    where.push(`ps.position = ${P(group.charAt(0).toUpperCase() + group.slice(1))}`);
  }
  if (int(o.league)) where.push(`l.id = ${P(int(o.league))}`);
  if (o.country) where.push(`lower(l.country) = ${P(String(o.country).toLowerCase())}`);
  if (o.nat) where.push(`p.nationality = ${P(o.nat)}`);
  if (int(o.age_min) != null) where.push(`extract(year from age(p.dob)) >= ${P(int(o.age_min))}`);
  if (int(o.age_max) != null) where.push(`extract(year from age(p.dob)) <= ${P(int(o.age_max))}`);
  if (int(o.min_minutes)) where.push(`coalesce(ps.minutes, 0) >= ${P(int(o.min_minutes))}`);
  if (o.foot) where.push(`lower(coalesce(pm.foot_verified, p.foot, '')) = ${P(String(o.foot).toLowerCase())}`);
  if (int(o.contract_months)) where.push(`pm.contract_until is not null and pm.contract_until <= current_date + (${P(int(o.contract_months))} || ' months')::interval`);
  // Value: one source per search (or the latest from any source), in the chosen currency.
  const src = o.value_source && o.value_source !== 'any' ? String(o.value_source) : null;
  const srcCond = src ? `and v.source = ${P(src)}` : '';
  const cur = String(o.currency || 'EUR').toUpperCase();
  const vmin = toEur(numv(o.value_min), cur, fx), vmax = toEur(numv(o.value_max), cur, fx);
  const unknownOk = o.include_unknown === true || o.include_unknown === 'true' || o.include_unknown === '1';
  if (vmin != null || vmax != null) {
    const parts = [];
    if (vmin != null) parts.push(`val.amount_eur >= ${P(vmin)}`);
    if (vmax != null) parts.push(`val.amount_eur <= ${P(vmax)}`);
    where.push(unknownOk ? `((${parts.join(' and ')}) or val.amount_eur is null)` : `(${parts.join(' and ')})`);
  }
  const sort = SORTS[o.sort] || (vmax != null ? SORTS.value_desc : SORTS.rating);
  const limit = Math.min(int(o.limit, 100), 300);
  const text = `select * from (select distinct on (p.id) p.id, p.name, p.display_name, p.image, p.dob, extract(year from age(p.dob))::int age, p.nationality, p.nationality_image,
      ps.position, coalesce(pm.primary_position, p.detailed_position) detailed_position, coalesce(pm.other_positions, '{}') other_positions,
      coalesce(pm.foot_verified, p.foot) foot, ${posMatch} position_match,
      ps.apps, ps.starts, ps.minutes, ps.goals, ps.assists, round(ps.rating, 2) rating, ps.xg,
      case when ps.minutes >= 90 then round((coalesce(ps.goals, 0) + coalesce(ps.assists, 0)) * 90.0 / ps.minutes, 2) end ga90,
      t.id team_id, t.name team, t.image team_image, l.name league, l.id league_id, l.country, coalesce(l.data_season_name, l.season_name) season,
      pm.contract_until, pm.availability,
      val.amount_eur value_eur, val.amount value_amount, val.currency value_currency, val.source value_source, val.effective_on value_date,
      exists (select 1 from intel_shortlist s where s.player_id = p.id) shortlisted,
      (l.sub_type = 'domestic') domestic
    from intel_player_seasons ps join intel_players p on p.id = ps.player_id
    join intel_leagues l on l.id = ps.league_id left join intel_teams t on t.id = ps.team_id
    left join intel_player_meta pm on pm.player_id = p.id
    left join lateral (select v.amount_eur, v.amount, v.currency, v.source, v.effective_on from intel_valuations v
      where v.player_id = p.id ${srcCond} order by v.effective_on desc, v.created_at desc limit 1) val on true
    where ${where.join(' and ')} order by p.id, (l.sub_type = 'domestic') desc, ps.minutes desc nulls last) ps
    order by ${sort.replace(/\bps\.|\bp\.|\bval\./g, '').replace('dob desc', 'dob desc').replace('amount_eur', 'value_eur')}, id limit ${limit}`;
  const countText = `select count(distinct p.id)::int n from intel_player_seasons ps join intel_players p on p.id = ps.player_id
    join intel_leagues l on l.id = ps.league_id left join intel_teams t on t.id = ps.team_id left join intel_player_meta pm on pm.player_id = p.id
    left join lateral (select v.amount_eur from intel_valuations v where v.player_id = p.id ${srcCond} order by v.effective_on desc, v.created_at desc limit 1) val on true
    where ${where.join(' and ')}`;

  const [rows, cnt] = await Promise.all([sql.query(text, params), sql.query(countText, params)]);
  const total = cnt[0] ? Number(cnt[0].n) : 0;
  return { rows: rows.map((r) => { delete r.domestic; return r; }), total, position: pos ? pos.name : group, scope: scopeAll ? 'all' : 'primary',
    value_filter: vmin != null || vmax != null ? { min_eur: vmin, max_eur: vmax, currency: cur, source: src || 'latest from any source', include_unknown: unknownOk } : null };
}

// ---- Valuations ----
export async function saveValuation(b, fx) {
  fx = fx || await fxTable();
  const pid = int(b.player_id), amount = numv(b.amount);
  if (!pid || amount == null || !str(b.source, 60)) throw new Error('player_id, source and amount are required');
  const cur = String(b.currency || 'EUR').toUpperCase().slice(0, 3);
  const eur = toEur(amount, cur, fx);
  if (eur == null) throw new Error('No exchange rate stored for ' + cur);
  const r = fx[cur];
  const [row] = await sql`insert into intel_valuations (player_id, source, amount, currency, amount_eur, fx_rate, fx_date, low_eur, high_eur, effective_on, rationale, by, snapshot_id)
    values (${pid}, ${str(b.source, 60)}, ${amount}, ${cur}, ${eur}, ${cur === 'EUR' ? null : r.eur_per_unit}, ${cur === 'EUR' ? null : r.rate_date},
      ${toEur(numv(b.low), cur, fx)}, ${toEur(numv(b.high), cur, fx)}, ${date(b.effective_on) || new Date().toISOString().slice(0, 10)},
      ${str(b.rationale, 2000)}, ${str(b.by, 60)}, ${b.snapshot_id || null}) returning id`;
  return row.id;
}
export async function valuationsFor(pid) {
  return sql`select * from intel_valuations where player_id = ${pid} order by effective_on desc, created_at desc`;
}

// ---- Snapshots (append-only) ----
export async function saveSnapshot(b) {
  const pid = int(b.player_id);
  if (!pid) throw new Error('player_id is required');
  const captured = date(b.captured_on) || new Date().toISOString().slice(0, 10);
  const positions = (Array.isArray(b.positions) ? b.positions : String(b.positions || '').split(/[+,]/)).map((x) => String(x).trim().toUpperCase()).filter(Boolean);
  const s = { target_league: str(b.target_league, 120), season: str(b.season, 20), comparison_club: str(b.comparison_club, 120),
    positions, basis: str(b.basis, 20) || 'AVG/90', age_min: int(b.age_min), age_max: int(b.age_max) };
  const flags = (Array.isArray(b.coverage_flags) ? b.coverage_flags : String(b.coverage_flags || '').split(',')).map((x) => String(x).trim()).filter(Boolean);
  const [row] = await sql`insert into intel_snapshots (player_id, comparisonator_player_id, captured_on, matches, minutes, target_league, season,
      comparison_club, comparison_team_id, positions, basis, age_min, age_max, pool_size, tm_value_eur, ai_scores, coverage_flags,
      captured_by, method, confirmed_by, file_url, notes, settings_key)
    values (${pid}, ${str(b.comparisonator_player_id, 60)}, ${captured}, ${int(b.matches)}, ${int(b.minutes)}, ${s.target_league}, ${s.season},
      ${s.comparison_club}, ${int(b.comparison_team_id)}, ${positions}, ${s.basis}, ${s.age_min}, ${s.age_max}, ${int(b.pool_size)},
      ${numv(b.tm_value_eur)}, ${b.ai_scores ? JSON.stringify(b.ai_scores) : null}::jsonb, ${flags}, ${str(b.captured_by, 60)},
      ${str(b.method, 40)}, ${str(b.confirmed_by, 60)}, ${str(b.file_url, 500)}, ${str(b.notes, 4000)}, ${settingsKey(s)}) returning id`;
  const metrics = (Array.isArray(b.metrics) ? b.metrics : []).slice(0, 200).map((m) => ({ snapshot_id: row.id, metric: str(m.metric, 120),
    unit: str(m.unit, 20) || '', value: numv(m.value), rank: int(m.rank), pool: int(m.pool) })).filter((m) => m.metric);
  if (metrics.length) {
    await sql`insert into intel_snapshot_metrics (snapshot_id, metric, unit, value, rank, pool)
      select * from json_to_recordset(${JSON.stringify(metrics)}::json) as x(snapshot_id uuid, metric text, unit text, value numeric, rank int, pool int)
      on conflict do nothing`;
  }
  if (numv(b.tm_value_eur) != null) {
    await saveValuation({ player_id: pid, source: 'TM Value', amount: numv(b.tm_value_eur), currency: 'EUR', effective_on: captured,
      by: b.captured_by, rationale: 'Shown in Comparisonator at capture', snapshot_id: row.id });
  }
  if (str(b.comparisonator_player_id, 60)) {
    await sql`insert into intel_player_meta (player_id, comparisonator_id) values (${pid}, ${str(b.comparisonator_player_id, 60)})
      on conflict (player_id) do update set comparisonator_id = excluded.comparisonator_id`;
  }
  return { id: row.id, settings_key: settingsKey(s), metrics: metrics.length };
}
export async function snapshotsFor(pid, o = {}) {
  const snaps = await sql`select s.*, (current_date - s.captured_on) > 30 stale,
      coalesce((select json_agg(json_build_object('metric', m.metric, 'unit', m.unit, 'value', m.value, 'rank', m.rank, 'pool', m.pool) order by m.metric)
        from intel_snapshot_metrics m where m.snapshot_id = s.id), '[]') metrics
    from intel_snapshots s where s.player_id = ${pid} order by s.captured_on desc, s.created_at desc limit ${Math.min(int(o.limit, 60), 200)}`;
  return snaps;
}
export async function staleSnapshots(days = 30) {
  return sql`select p.id player_id, p.name, s.captured_on latest, (current_date - s.captured_on) age_days, pm.updated_by owner
    from (select distinct on (player_id) player_id, captured_on from intel_snapshots order by player_id, captured_on desc) s
    join intel_players p on p.id = s.player_id left join intel_player_meta pm on pm.player_id = p.id
    where s.captured_on < current_date - ${int(days, 30)}::int order by s.captured_on`;
}

// ---- Reports ----
export async function saveReport(b) {
  if (!str(b.title, 200)) throw new Error('title is required');
  const ids = (a, f) => (Array.isArray(a) ? a.map(f).filter((x) => x != null) : []);
  let version = 1, prev = null;
  if (/^[0-9a-f-]{36}$/i.test(b.previous_id || '')) {
    const [p] = await sql`select id, version from intel_reports where id = ${b.previous_id}`;
    if (p) { version = p.version + 1; prev = p.id; }
  }
  const [row] = await sql`insert into intel_reports (title, type, player_ids, team_ids, leagues, snapshot_ids, version, previous_id, file_url, summary,
      prepared_by, reviewed_by, share_with, confirmed_by)
    values (${str(b.title, 200)}, ${str(b.type, 60)}, ${ids(b.player_ids, int)}, ${ids(b.team_ids, int)}, ${ids(b.leagues, (x) => str(String(x), 120))},
      ${ids(b.snapshot_ids, (x) => (/^[0-9a-f-]{36}$/i.test(x) ? x : null))}, ${version}, ${prev}, ${str(b.file_url, 500)}, ${str(b.summary, 8000)},
      ${str(b.prepared_by, 60)}, ${str(b.reviewed_by, 60)}, ${str(b.share_with, 500)}, ${str(b.confirmed_by, 60)}) returning id, version`;
  return row;
}
export async function reportsFor({ player_id, team_id } = {}) {
  const rows = player_id
    ? await sql`select r.* from intel_reports r where ${int(player_id)} = any(r.player_ids) order by r.created_at desc`
    : team_id ? await sql`select r.* from intel_reports r where ${int(team_id)} = any(r.team_ids) order by r.created_at desc`
      : await sql`select r.* from intel_reports r order by r.created_at desc limit 100`;
  // A report is out of date when a newer snapshot with the same settings exists for one of its snapshots.
  for (const r of rows) {
    if (!r.snapshot_ids || !r.snapshot_ids.length) { r.out_of_date = false; continue; }
    const [x] = await sql`select exists (select 1 from intel_snapshots s1 join intel_snapshots s2 on s2.player_id = s1.player_id
      and s2.settings_key = s1.settings_key and s2.captured_on > s1.captured_on where s1.id = any(${r.snapshot_ids})) o`;
    r.out_of_date = x.o;
  }
  return rows;
}

// ---- Briefs and matching ----
export async function saveBrief(b) {
  const pos = resolvePosition(b.position);
  if (!int(b.team_id) || !pos) throw new Error('team_id and a recognised position are required');
  const v = [int(b.team_id), str(b.title, 160), pos.name, str(b.roles, 300), str(b.foot, 10), b.foot_essential !== false && b.foot_essential !== 'false',
    numv(b.fee_cap), (str(b.fee_currency, 3) || 'EUR').toUpperCase(), b.fee_essential !== false && b.fee_essential !== 'false',
    int(b.min_minutes), b.minutes_essential === true || b.minutes_essential === 'true', int(b.age_max), str(b.deal_types, 120),
    str(b.window_name, 60), date(b.deadline), ['confirmed', 'reported', 'inferred'].includes(b.source) ? b.source : 'confirmed',
    /^[0-9a-f-]{36}$/i.test(b.contact_id || '') ? b.contact_id : null,
    ['draft', 'open', 'paused', 'filled', 'expired', 'closed'].includes(b.status) ? b.status : 'open', str(b.priority, 20), str(b.comments, 4000), str(b.owner, 60)];
  if (/^[0-9a-f-]{36}$/i.test(b.id || '')) {
    await sql`update intel_briefs set team_id = ${v[0]}, title = ${v[1]}, position = ${v[2]}, roles = ${v[3]}, foot = ${v[4]}, foot_essential = ${v[5]},
      fee_cap = ${v[6]}, fee_currency = ${v[7]}, fee_essential = ${v[8]}, min_minutes = ${v[9]}, minutes_essential = ${v[10]}, age_max = ${v[11]},
      deal_types = ${v[12]}, window_name = ${v[13]}, deadline = ${v[14]}, source = ${v[15]}, contact_id = ${v[16]}, status = ${v[17]},
      priority = ${v[18]}, comments = ${v[19]}, owner = ${v[20]}, updated_at = now() where id = ${b.id}`;
    return b.id;
  }
  const [row] = await sql`insert into intel_briefs (team_id, title, position, roles, foot, foot_essential, fee_cap, fee_currency, fee_essential,
      min_minutes, minutes_essential, age_max, deal_types, window_name, deadline, source, contact_id, status, priority, comments, owner)
    values (${v[0]}, ${v[1]}, ${v[2]}, ${v[3]}, ${v[4]}, ${v[5]}, ${v[6]}, ${v[7]}, ${v[8]}, ${v[9]}, ${v[10]}, ${v[11]}, ${v[12]}, ${v[13]},
      ${v[14]}, ${v[15]}, ${v[16]}, ${v[17]}, ${v[18]}, ${v[19]}, ${v[20]}) returning id`;
  return row.id;
}
export async function listBriefs(o = {}) {
  const rows = await sql`select b.*, t.name team, c.name contact_name, c.role contact_role, c.email contact_email,
      (select count(*)::int from intel_matches m where m.brief_id = b.id) candidates
    from intel_briefs b join intel_teams t on t.id = b.team_id left join intel_contacts c on c.id = b.contact_id
    where (${o.status || 'open'} = 'all' or b.status = ${o.status || 'open'}) and (${int(o.team_id)}::int is null or b.team_id = ${int(o.team_id)})
    order by b.deadline nulls last, b.created_at desc limit 200`;
  const pos = o.position ? resolvePosition(o.position) : null;
  const fx = await fxTable();
  return rows.filter((b) => (!pos || b.position === pos.name) && (!o.foot || !b.foot || b.foot.toLowerCase() === String(o.foot).toLowerCase() || b.foot === 'Either')
    && (o.fee_max == null || b.fee_cap == null || toEur(b.fee_cap, b.fee_currency, fx) <= toEur(numv(o.fee_max), o.currency || 'EUR', fx)))
    .map((b) => ({ ...b, fee_cap_eur: toEur(b.fee_cap, b.fee_currency, fx) }));
}
// Check one player against one brief: essentials met, failed or unknown; preferences met or not.
export function evaluate(b, p, fx) {
  const checks = [];
  const add = (k, essential, state, note) => checks.push({ criterion: k, essential, state, note });
  const prim = p.detailed_position === b.position, sec = (p.other_positions || []).includes(b.position);
  add('Position', true, prim || sec ? 'met' : 'failed', prim ? 'Primary position' : sec ? 'Secondary position (Volta-checked)' : 'Position mismatch');
  if (b.foot && b.foot !== 'Either') {
    const f = (p.foot || '').toLowerCase();
    add('Foot', b.foot_essential, !f ? 'unknown' : f === b.foot.toLowerCase() || f === 'both' ? 'met' : 'failed', !f ? 'Foot not recorded' : f === b.foot.toLowerCase() || f === 'both' ? b.foot + ' foot' : 'Foot mismatch (' + p.foot + ')');
  }
  if (b.fee_cap != null) {
    const capE = toEur(b.fee_cap, b.fee_currency, fx);
    const askE = p.asking_amount != null ? toEur(p.asking_amount, p.asking_currency || b.fee_currency, fx) : null;
    if (p.asking_amount == null) add('Fee', b.fee_essential, 'unknown', 'Asking price not known: ask for the fee' + (p.value_eur != null ? ' (estimated value €' + Math.round(p.value_eur).toLocaleString('en-GB') + ', ' + p.value_source + ', cannot confirm the fee)' : ''));
    else if (askE == null || capE == null) add('Fee', b.fee_essential, 'unknown', 'Currency rate missing');
    else add('Fee', b.fee_essential, askE <= capE * (1 + 1e-9) ? 'met' : 'failed', askE <= capE * (1 + 1e-9) ? 'Asking ' + p.asking_amount + ' ' + (p.asking_currency || b.fee_currency) + ' within cap' : 'Over budget: asking ' + p.asking_amount + ' ' + (p.asking_currency || b.fee_currency) + ' vs cap ' + b.fee_cap + ' ' + b.fee_currency);
  }
  if (b.min_minutes != null) {
    add('Minutes', b.minutes_essential, p.minutes == null ? 'unknown' : p.minutes >= b.min_minutes ? 'met' : 'failed',
      p.minutes == null ? 'Minutes unknown: check minutes' : p.minutes + ' league minutes' + (p.minutes >= b.min_minutes ? '' : ' (below ' + b.min_minutes + ')'));
  }
  if (b.age_max != null) add('Age', true, p.age == null ? 'unknown' : p.age <= b.age_max ? 'met' : 'failed', p.age == null ? 'Age unknown' : p.age + ' years old');
  const failE = checks.find((c) => c.essential && c.state === 'failed');
  const unkE = checks.find((c) => c.essential && c.state === 'unknown');
  const failP = checks.find((c) => !c.essential && c.state === 'failed');
  const unkP = checks.find((c) => !c.essential && c.state === 'unknown');
  let status, action;
  if (failE) { status = 'outside'; action = 'Outside brief: ' + failE.note; }
  else if (unkE) { status = 'check'; action = unkE.criterion === 'Fee' ? 'Ask for the fee. Keep visible while the team verifies it.' : 'Verify missing details: ' + unkE.note; }
  else if (failP) { status = 'review'; action = 'Keep for review: ' + failP.note + ' is a preference.'; }
  else if (unkP) { status = 'check'; action = 'Check: ' + unkP.note; }
  else { status = 'review'; action = 'Review for the shortlist. All stated criteria are met.'; }
  return { status, action, checks };
}
export async function findPlayersForBrief(briefId, o = {}) {
  const [b] = await sql`select b.*, t.name team from intel_briefs b join intel_teams t on t.id = b.team_id where b.id = ${briefId}`;
  if (!b) throw new Error('Brief not found');
  const fx = await fxTable();
  const rows = await sql`select p.id, p.name, p.display_name, extract(year from age(p.dob))::int age, coalesce(pm.primary_position, p.detailed_position) detailed_position,
      coalesce(pm.other_positions, '{}') other_positions, coalesce(pm.foot_verified, p.foot) foot, ps.minutes, t.name team, l.name league, l.country,
      m.stage, m.asking_amount, m.asking_currency, m.asking_on, m.asking_source, (m.player_id is not null) linked,
      val.amount_eur value_eur, val.source value_source, val.effective_on value_date
    from intel_players p
    left join intel_player_meta pm on pm.player_id = p.id
    left join intel_matches m on m.brief_id = ${briefId} and m.player_id = p.id
    left join lateral (select ps.* from intel_player_seasons ps join intel_leagues l2 on l2.id = ps.league_id and l2.tracked
      and ps.season_id = coalesce(l2.data_season_id, l2.current_season_id) where ps.player_id = p.id order by ps.minutes desc nulls last limit 1) ps on true
    left join intel_teams t on t.id = ps.team_id left join intel_leagues l on l.id = ps.league_id
    left join lateral (select v.amount_eur, v.source, v.effective_on from intel_valuations v where v.player_id = p.id order by v.effective_on desc limit 1) val on true
    where (m.player_id is not null or coalesce(pm.primary_position, p.detailed_position) = ${b.position} or ${b.position} = any(coalesce(pm.other_positions, '{}')))
      and ps.player_id is not null and (${b.team_id}::int <> coalesce(ps.team_id, 0))
    order by (m.player_id is not null) desc, (pm.player_id is not null) desc, ps.minutes desc nulls last limit ${Math.min(int(o.limit, 150), 400)}`;
  const out = rows.map((p) => ({ ...p, ...evaluate(b, p, fx) }));
  const order = { review: 0, check: 1, outside: 2 };
  out.sort((a, c) => (c.linked - a.linked) || (order[a.status] - order[c.status]));
  return { brief: b, candidates: out };
}
export async function findClubsForPlayer(pid) {
  const [p] = await sql`select p.id, p.name, coalesce(pm.primary_position, p.detailed_position) detailed_position, coalesce(pm.other_positions, '{}') other_positions,
      coalesce(pm.foot_verified, p.foot) foot, extract(year from age(p.dob))::int age,
      (select ps.minutes from intel_player_seasons ps join intel_leagues l on l.id = ps.league_id and ps.season_id = coalesce(l.data_season_id, l.current_season_id)
        where ps.player_id = p.id order by ps.minutes desc nulls last limit 1) minutes,
      (select v.amount_eur from intel_valuations v where v.player_id = p.id order by v.effective_on desc limit 1) value_eur,
      (select v.source from intel_valuations v where v.player_id = p.id order by v.effective_on desc limit 1) value_source
    from intel_players p left join intel_player_meta pm on pm.player_id = p.id where p.id = ${pid}`;
  if (!p) throw new Error('Player not found');
  const fx = await fxTable();
  const positions = [p.detailed_position, ...(p.other_positions || [])].filter(Boolean);
  const briefs = positions.length ? await sql`select b.*, t.name team, c.name contact_name, c.role contact_role,
      m.asking_amount, m.asking_currency, m.stage
    from intel_briefs b join intel_teams t on t.id = b.team_id left join intel_contacts c on c.id = b.contact_id
    left join intel_matches m on m.brief_id = b.id and m.player_id = ${pid}
    where b.status = 'open' and b.position = any(${positions}) order by b.deadline nulls last` : [];
  return { player: p, open_briefs: briefs.map((b) => ({ ...b, ...evaluate(b, { ...p, asking_amount: b.asking_amount, asking_currency: b.asking_currency }, fx) })) };
}

// ---- Lookups for Claude ----
export async function findPlayer(ref) {
  if (int(ref) && String(int(ref)) === String(ref).trim()) { const [p] = await sql`select id, name from intel_players where id = ${int(ref)}`; return p ? [p] : []; }
  const t = String(ref || '').trim().toLowerCase();
  return sql`select p.id, p.name, p.display_name, t.name team, l.name league from intel_players p
    left join lateral (select ps.team_id, ps.league_id from intel_player_seasons ps where ps.player_id = p.id order by ps.season_id desc limit 1) x on true
    left join intel_teams t on t.id = x.team_id left join intel_leagues l on l.id = x.league_id
    where lower(p.name) like ${'%' + t + '%'} or lower(coalesce(p.display_name, '')) like ${'%' + t + '%'} order by length(p.name) limit 10`;
}
export async function findTeam(ref) {
  if (int(ref) && String(int(ref)) === String(ref).trim()) { const [t] = await sql`select id, name from intel_teams where id = ${int(ref)}`; return t ? [t] : []; }
  const t = String(ref || '').trim().toLowerCase();
  return sql`select distinct on (t.id) t.id, t.name, l.name league, l.country from intel_teams t
    left join intel_team_seasons ts on ts.team_id = t.id
    left join intel_leagues l on l.id = ts.league_id and ts.season_id = coalesce(l.data_season_id, l.current_season_id)
    where lower(t.name) like ${'%' + t + '%'} order by t.id, l.id nulls last limit 10`;
}
export { POSITIONS };
