// Pulls data from Sportmonks into the Volta Intelligence database, a chunk at a time.
// Steps: leagues -> teams (per league's current season) -> squads (per team, with each player's season stats).
// Protected by middleware.js (partner password). Needs SPORTMONKS_API_TOKEN set on Vercel.
import { sql, json } from './_db.js';
import { ensureIntel } from './_intel_db.js';
import * as A from './_intel_auth.js';

const BASE = 'https://api.sportmonks.com/v3/football';
const POS = { 24: 'Goalkeeper', 25: 'Defender', 26: 'Midfielder', 27: 'Attacker' };
const DPOS = { 24: 'Goalkeeper', 148: 'Centre Back', 149: 'Defensive Midfield', 150: 'Attacking Midfield', 151: 'Centre Forward', 152: 'Left Wing',
  153: 'Central Midfield', 154: 'Right Back', 155: 'Left Back', 156: 'Right Wing', 157: 'Left Midfield', 158: 'Right Midfield', 163: 'Secondary Striker' };
const T = { apps: 321, starts: 322, minutes: 119, goals: 52, assists: 79, rating: 118, xg: 5304, key_passes: 117,
  pass_pct: 1584, tackles: 78, interceptions: 100, duels_won: 106, dribbles: 109, yellow: 84, red: 83, clean_sheets: 194, saves: 57 };

class RateLimited extends Error {}
let lastSub = null;

async function sm(path, params = {}) {
  const token = process.env.SPORTMONKS_API_TOKEN;
  if (!token) throw new Error('NO_TOKEN');
  const u = new URL(BASE + path);
  for (const [k, v] of Object.entries(params)) u.searchParams.set(k, v);
  const r = await fetch(u, { headers: { Authorization: token, Accept: 'application/json' } });
  if (r.status === 429) throw new RateLimited('Sportmonks hourly limit reached');
  if (r.status === 404) return { data: [] };
  if (!r.ok) throw new Error('Sportmonks ' + r.status + ' on ' + path);
  const j = await r.json();
  if (j && j.subscription) lastSub = j.subscription;
  return j;
}

async function all(path, params = {}) {
  let page = 1, out = [];
  for (;;) {
    const j = await sm(path, { ...params, per_page: 50, page });
    out = out.concat(j.data || []);
    if (!j.pagination || !j.pagination.has_more || page >= 80) return out;
    page++;
  }
}

function val(d) {
  const v = d && d.value;
  if (v == null) return null;
  if (typeof v === 'number') return v;
  if (d.type_id === T.rating) return v.average ?? v.total ?? null;
  return v.total ?? v.average ?? v.count ?? v.all?.count ?? null;
}

const log = (step, detail) => sql`insert into intel_sync_log (step, detail) values (${step}, ${String(detail).slice(0, 500)})`.catch(() => {});

async function stepLeagues() {
  const rows = await all('/leagues', { include: 'currentSeason;country' });
  const data = rows.map((l) => ({
    id: l.id, name: l.name, country: l.country?.name || null, image: l.image_path || null, sub_type: l.sub_type || null,
    current_season_id: l.currentseason?.id || l.current_season?.id || l.currentSeason?.id || null,
    season_name: l.currentseason?.name || l.current_season?.name || l.currentSeason?.name || null,
  }));
  if (data.length) {
    await sql`insert into intel_leagues (id, name, country, image, sub_type, current_season_id, season_name, tracked)
      select *, false from json_to_recordset(${JSON.stringify(data)}::json)
        as x(id int, name text, country text, image text, sub_type text, current_season_id int, season_name text)
      on conflict (id) do update set name = excluded.name, country = excluded.country, image = excluded.image,
        sub_type = excluded.sub_type, current_season_id = excluded.current_season_id, season_name = excluded.season_name, updated_at = now()`;
  }
  const plans = (lastSub || []).flatMap((x) => (x.plans || []).map((p) => p.plan || p.name)).filter(Boolean);
  await log('leagues', data.length + ' leagues' + (plans.length ? ' (Sportmonks plan: ' + plans.join(', ') + ')' : ''));
  return { done: true, leagues: data.length, plans, subscription: lastSub };
}

async function stepTeams() {
  const todo = await sql`select id, current_season_id, season_name from intel_leagues
    where tracked and current_season_id is not null and (data_season_id is null or teams_synced_at is null or teams_synced_at < now() - interval '7 days')
    order by teams_synced_at nulls first limit 8`;
  for (const l of todo) {
    // Use the current season; if it has no clubs yet (season not started), fall back to the latest earlier season.
    let seasonId = l.current_season_id, seasonName = l.season_name;
    let teams = await all('/teams/seasons/' + seasonId);
    if (!teams.length) {
      const lj = await sm('/leagues/' + l.id, { include: 'seasons' });
      const prev = ((lj.data && lj.data.seasons) || []).filter((x) => x.id !== l.current_season_id && x.starting_at)
        .sort((a, b) => String(b.starting_at).localeCompare(String(a.starting_at))).slice(0, 2);
      for (const ps of prev) {
        teams = await all('/teams/seasons/' + ps.id);
        if (teams.length) { seasonId = ps.id; seasonName = ps.name; break; }
      }
    }
    const t = teams.map((x) => ({ id: x.id, name: x.name, short_code: x.short_code || null, image: x.image_path || null }));
    if (t.length) {
      await sql`insert into intel_teams (id, name, short_code, image)
        select * from json_to_recordset(${JSON.stringify(t)}::json) as x(id int, name text, short_code text, image text)
        on conflict (id) do update set name = excluded.name, short_code = excluded.short_code, image = excluded.image, updated_at = now()`;
      const ts = t.map((x) => ({ team_id: x.id, season_id: seasonId, league_id: l.id }));
      await sql`insert into intel_team_seasons (team_id, season_id, league_id)
        select * from json_to_recordset(${JSON.stringify(ts)}::json) as x(team_id int, season_id int, league_id int)
        on conflict (team_id, season_id) do update set league_id = excluded.league_id`;
    }
    await sql`update intel_leagues set teams_synced_at = now(), data_season_id = ${t.length ? seasonId : l.current_season_id},
      data_season_name = ${t.length ? seasonName : l.season_name} where id = ${l.id}`;
  }
  const [{ n }] = await sql`select count(*)::int n from intel_leagues
    where tracked and current_season_id is not null and (data_season_id is null or teams_synced_at is null or teams_synced_at < now() - interval '7 days')`;
  await log('teams', todo.length + ' leagues, ' + n + ' left');
  return { done: n === 0, processed: todo.length, remaining: n };
}

async function squad(ts) {
  const j = await sm(`/squads/seasons/${ts.season_id}/teams/${ts.team_id}`, { include: 'player.nationality;player.metadata;player.detailedPosition;details;position' });
  const players = [], seasons = [];
  for (const s of j.data || []) {
    const p = s.player;
    if (!p) continue;
    players.push({ id: p.id, name: p.name || p.display_name || ('Player ' + p.id), display_name: p.display_name || null,
      dob: p.date_of_birth || null, nationality: p.nationality?.name || null, nationality_image: p.nationality?.image_path || null,
      image: p.image_path || null, height: p.height || null, weight: p.weight || null, position_id: p.position_id || s.position_id || null,
      detailed_position_id: p.detailed_position_id || null,
      detailed_position: p.detailedposition?.name || p.detailedPosition?.name || DPOS[p.detailed_position_id] || null,
      foot: ((p.metadata || []).find((m) => m.type_id === 229) || {}).values || null });
    const by = {};
    for (const d of s.details || []) by[d.type_id] = d;
    const g = (k) => { const v = val(by[T[k]]); return v == null ? null : v; };
    const n = (k) => { const v = g(k); return v == null ? null : Math.round(v); };
    seasons.push({ player_id: p.id, team_id: ts.team_id, season_id: ts.season_id, league_id: ts.league_id,
      position: s.position?.name || POS[s.position_id] || POS[p.position_id] || null, jersey: s.jersey_number || null,
      apps: n('apps'), starts: n('starts'), minutes: n('minutes'), goals: n('goals'), assists: n('assists'), rating: g('rating'), xg: g('xg'),
      key_passes: n('key_passes'), pass_pct: g('pass_pct'), tackles: n('tackles'), interceptions: n('interceptions'),
      duels_won: n('duels_won'), dribbles: n('dribbles'), yellow: n('yellow'), red: n('red'), clean_sheets: n('clean_sheets'), saves: n('saves'),
      stats: (s.details || []).map((d) => ({ t: d.type_id, v: d.value })) });
  }
  if (players.length) {
    await sql`insert into intel_players (id, name, display_name, dob, nationality, nationality_image, image, height, weight, position_id,
        detailed_position_id, detailed_position, foot)
      select * from json_to_recordset(${JSON.stringify(players)}::json) as x(id int, name text, display_name text, dob date,
        nationality text, nationality_image text, image text, height int, weight int, position_id int,
        detailed_position_id int, detailed_position text, foot text)
      on conflict (id) do update set name = excluded.name, display_name = excluded.display_name, dob = excluded.dob,
        detailed_position_id = excluded.detailed_position_id, detailed_position = excluded.detailed_position, foot = excluded.foot,
        nationality = excluded.nationality, nationality_image = excluded.nationality_image, image = excluded.image,
        height = excluded.height, weight = excluded.weight, position_id = excluded.position_id, updated_at = now()`;
    await sql`insert into intel_player_seasons (player_id, team_id, season_id, league_id, position, jersey, apps, starts, minutes, goals,
        assists, rating, xg, key_passes, pass_pct, tackles, interceptions, duels_won, dribbles, yellow, red, clean_sheets, saves, stats)
      select * from json_to_recordset(${JSON.stringify(seasons)}::json) as x(player_id int, team_id int, season_id int, league_id int,
        position text, jersey int, apps int, starts int, minutes int, goals int, assists int, rating numeric, xg numeric, key_passes int,
        pass_pct numeric, tackles int, interceptions int, duels_won int, dribbles int, yellow int, red int, clean_sheets int, saves int, stats jsonb)
      on conflict (player_id, team_id, season_id) do update set league_id = excluded.league_id, position = excluded.position,
        jersey = excluded.jersey, apps = excluded.apps, starts = excluded.starts, minutes = excluded.minutes, goals = excluded.goals,
        assists = excluded.assists, rating = excluded.rating, xg = excluded.xg, key_passes = excluded.key_passes, pass_pct = excluded.pass_pct,
        tackles = excluded.tackles, interceptions = excluded.interceptions, duels_won = excluded.duels_won, dribbles = excluded.dribbles,
        yellow = excluded.yellow, red = excluded.red, clean_sheets = excluded.clean_sheets, saves = excluded.saves, stats = excluded.stats, updated_at = now()`;
  }
  await sql`update intel_team_seasons set synced_at = now() where team_id = ${ts.team_id} and season_id = ${ts.season_id}`;
  return players.length;
}

async function stepSquads() {
  const todo = await sql`select ts.team_id, ts.season_id, ts.league_id from intel_team_seasons ts
    join intel_leagues l on l.id = ts.league_id and l.tracked and coalesce(l.data_season_id, l.current_season_id) = ts.season_id
    where ts.synced_at is null or ts.synced_at < now() - interval '20 hours'
    order by ts.synced_at nulls first limit 12`;
  let players = 0;
  for (let i = 0; i < todo.length; i += 4) {
    const res = await Promise.all(todo.slice(i, i + 4).map(squad));
    players += res.reduce((a, b) => a + b, 0);
  }
  const [{ n }] = await sql`select count(*)::int n from intel_team_seasons ts
    join intel_leagues l on l.id = ts.league_id and l.tracked and coalesce(l.data_season_id, l.current_season_id) = ts.season_id
    where ts.synced_at is null or ts.synced_at < now() - interval '20 hours'`;
  await log('squads', todo.length + ' teams, ' + players + ' players, ' + n + ' left');
  return { done: n === 0, processed: todo.length, players, remaining: n };
}

async function stepTransfers() {
  const todo = await sql`select distinct t.id from intel_teams t join intel_team_seasons ts on ts.team_id = t.id
    join intel_leagues l on l.id = ts.league_id and l.tracked and coalesce(l.data_season_id, l.current_season_id) = ts.season_id
    where t.transfers_synced_at is null or t.transfers_synced_at < now() - interval '7 days' limit 16`;
  let rows = 0;
  const one = async (team) => {
    const j = await sm('/transfers/teams/' + team.id, { include: 'player;fromTeam;toTeam;type', per_page: 50, order: 'desc' });
    const since = new Date(Date.now() - 3 * 365 * 864e5).toISOString().slice(0, 10);
    const data = (j.data || []).filter((x) => x.date && x.date >= since).map((x) => ({
      id: x.id, player_id: x.player_id || null, player_name: x.player?.display_name || x.player?.name || null,
      from_team_id: x.from_team_id || null, from_name: x.fromteam?.name || x.fromTeam?.name || null,
      to_team_id: x.to_team_id || null, to_name: x.toteam?.name || x.toTeam?.name || null,
      date: x.date, amount: x.amount ? Math.round(x.amount) : null, type: x.type?.name || null }));
    if (data.length) {
      await sql`insert into intel_transfers (id, player_id, player_name, from_team_id, from_name, to_team_id, to_name, date, amount, type)
        select * from json_to_recordset(${JSON.stringify(data)}::json) as x(id int, player_id int, player_name text, from_team_id int,
          from_name text, to_team_id int, to_name text, date date, amount bigint, type text)
        on conflict (id) do update set player_name = excluded.player_name, from_name = excluded.from_name, to_name = excluded.to_name,
          date = excluded.date, amount = excluded.amount, type = excluded.type`;
    }
    await sql`update intel_teams set transfers_synced_at = now() where id = ${team.id}`;
    rows += data.length;
  };
  for (let i = 0; i < todo.length; i += 4) await Promise.all(todo.slice(i, i + 4).map(one));
  const [{ n }] = await sql`select count(distinct t.id)::int n from intel_teams t join intel_team_seasons ts on ts.team_id = t.id
    join intel_leagues l on l.id = ts.league_id and l.tracked and coalesce(l.data_season_id, l.current_season_id) = ts.season_id
    where t.transfers_synced_at is null or t.transfers_synced_at < now() - interval '7 days'`;
  await log('transfers', todo.length + ' clubs, ' + rows + ' transfers, ' + n + ' left');
  return { done: n === 0, processed: todo.length, transfers: rows, remaining: n };
}

export async function POST(request) {
  let b = {};
  try { b = await request.json(); } catch (e) {}
  try {
    await ensureIntel();
    const me = await A.getStaff(request);
    if (!me) return json({ error: 'Sign in with your personal access code.', login: true }, 401);
    if (me.role !== 'admin' && me.role !== 'staff') return json({ error: 'Only admin and staff can update data.' }, 403);
    if (b.step === 'leagues') return json(await stepLeagues());
    if (b.step === 'teams') return json(await stepTeams());
    if (b.step === 'squads') return json(await stepSquads());
    if (b.step === 'transfers') return json(await stepTransfers());
    if (b.step === 'refresh_squads') { await sql`update intel_team_seasons set synced_at = null`; return json({ ok: true }); }
    if (b.step === 'probe' && typeof b.path === 'string' && /^\/(players|squads|types|teams)\/[\w\/]*$/.test(b.path)) {
      const params = {};
      if (typeof b.include === 'string' && /^[\w.;]{0,200}$/.test(b.include)) params.include = b.include;
      return json(await sm(b.path, params));
    }
    if (b.step === 'track_many' && Array.isArray(b.ids)) {
      const ids = b.ids.filter(Number.isInteger).slice(0, 500);
      await sql`update intel_leagues set tracked = (id = any(${ids}))`;
      return json({ ok: true, tracked: ids.length });
    }
    if (b.step === 'track' && Number.isInteger(b.league_id)) {
      await sql`update intel_leagues set tracked = ${!!b.tracked} where id = ${b.league_id}`;
      return json({ ok: true });
    }
    return json({ error: 'Unknown step' }, 400);
  } catch (e) {
    if (e.message === 'NO_TOKEN') return json({ error: 'The Sportmonks API token has not been added on Vercel yet (SPORTMONKS_API_TOKEN).' }, 503);
    if (e instanceof RateLimited) return json({ error: 'Sportmonks hourly limit reached. Carry on in an hour; nothing is lost.', rate_limited: true }, 429);
    await log('error', e.message);
    return json({ error: 'Sync failed: ' + e.message }, 502);
  }
}

// ---- Nightly automatic update (Vercel cron) ----
// Each run works for ~48s, then hands over to the next run with a one-time token, until everything is fresh.
// A run can only start a new chain if none has started in the last 50 minutes, so the address cannot be used to burn the Sportmonks allowance.
async function cronState() {
  await sql`create table if not exists intel_sync_state (k text primary key, v text, at timestamptz not null default now())`;
}
async function nightly(budgetMs) {
  const t0 = Date.now(), left = () => budgetMs - (Date.now() - t0);
  const done = [];
  const [lg] = await sql`select max(at) at from intel_sync_log where step = 'leagues'`;
  if (!lg.at || Date.now() - new Date(lg.at).getTime() > 7 * 864e5) { await stepLeagues(); done.push('leagues'); }
  for (const [name, fn] of [['teams', stepTeams], ['squads', stepSquads], ['transfers', stepTransfers]]) {
    while (left() > 15000) {
      const r = await fn();
      done.push(name + ':' + (r.processed ?? '') );
      if (r.done) break;
    }
    if (left() <= 15000) return { finished: false, done };
  }
  return { finished: true, done };
}
export async function GET(request) {
  const u = new URL(request.url);
  try {
    await ensureIntel(); await cronState();
    if (u.searchParams.get('status') !== null) {
      const rows = await sql`select at, step, detail from intel_sync_log where at > now() - interval '36 hours' order by at desc limit 40`;
      return json({ log: rows });
    }
    const token = u.searchParams.get('chain');
    const hop = Math.min(parseInt(u.searchParams.get('hop') || '0', 10) || 0, 400);
    if (token) {
      const [s] = await sql`delete from intel_sync_state where k = 'chain' and v = ${token} returning v`;
      if (!s) return json({ error: 'Invalid or used chain token' }, 403);
    } else {
      const [s] = await sql`select at from intel_sync_state where k = 'last_start'`;
      if (s && Date.now() - new Date(s.at).getTime() < 50 * 60e3) return json({ skipped: 'A nightly update started less than 50 minutes ago.' });
      const [c] = await sql`select at from intel_sync_state where k = 'chain' and at > now() - interval '3 minutes'`;
      if (c) return json({ skipped: 'A nightly update is running.' });
      const [f] = await sql`select at from intel_sync_log where step = 'nightly' and detail like 'finished%' and at > now() - interval '12 hours'`;
      if (f) return json({ skipped: 'Already finished tonight.' });
      await sql`insert into intel_sync_state (k, v, at) values ('last_start', '', now()) on conflict (k) do update set at = now()`;
      await log('nightly', 'started');
    }
    const r = await nightly(48000);
    if (!r.finished && hop < 400) {
      const next = Array.from(crypto.getRandomValues(new Uint8Array(18)), (b) => b.toString(16).padStart(2, '0')).join('');
      await sql`insert into intel_sync_state (k, v, at) values ('chain', ${next}, now()) on conflict (k) do update set v = excluded.v, at = now()`;
      const url = 'https://voltasports.co.uk/api/intel-nightly?chain=' + next + '&hop=' + (hop + 1);
      // Start the next run, then return; the next run carries on by itself.
      await Promise.race([fetch(url, { headers: { 'user-agent': 'volta-nightly' } }).catch(() => {}), new Promise((res) => setTimeout(res, 2500))]);
    } else {
      await log('nightly', r.finished ? 'finished after ' + (hop + 1) + ' runs' : 'stopped at run limit');
    }
    return json({ ok: true, hop, ...r });
  } catch (e) {
    await log('nightly', 'error: ' + e.message);
    return json({ error: e.message }, 500);
  }
}
