// Volta Intelligence read API: search players, player profile, shortlists, imported data, data status.
// Protected by middleware.js (partner password).
import { sql, json } from './_db.js';
import { ensureIntel } from './_intel_db.js';

const SORTS = {
  rating: 'ps.rating desc nulls last', minutes: 'ps.minutes desc nulls last', goals: 'ps.goals desc nulls last',
  assists: 'ps.assists desc nulls last', ga90: 'ga90 desc nulls last', age: 'p.dob desc nulls last', name: 'p.name asc',
};

const int = (v, d = null) => { const n = parseInt(v, 10); return Number.isFinite(n) ? n : d; };

export async function GET(request) {
  const q = new URL(request.url).searchParams;
  try {
    await ensureIntel();
    const view = q.get('view') || 'search';

    if (view === 'meta') {
      const [counts] = await sql`select (select count(*)::int from intel_players) players,
        (select count(*)::int from intel_teams) teams, (select count(*)::int from intel_leagues where tracked) leagues,
        (select count(*)::int from intel_shortlist) shortlisted, (select count(*)::int from intel_imports) imported,
        (select max(synced_at) from intel_team_seasons) last_sync`;
      const leagues = await sql`select l.id, l.name, l.country, l.image, coalesce(l.data_season_name, l.season_name) season_name, l.tracked,
        (select count(*)::int from intel_team_seasons ts where ts.league_id = l.id and ts.season_id = coalesce(l.data_season_id, l.current_season_id)) teams,
        (select count(*)::int from intel_team_seasons ts where ts.league_id = l.id and ts.season_id = coalesce(l.data_season_id, l.current_season_id) and ts.synced_at is not null) synced
        from intel_leagues l order by l.country nulls last, l.name`;
      const log = await sql`select at, step, detail from intel_sync_log order by id desc limit 12`;
      const nats = await sql`select nationality n, count(*)::int c from intel_players where nationality is not null group by 1 order by 1`;
      return json({ counts, leagues, log, nationalities: nats, token: !!process.env.SPORTMONKS_API_TOKEN });
    }

    if (view === 'player') {
      const id = int(q.get('id'));
      if (!id) return json({ error: 'Bad request' }, 400);
      const [p] = await sql`select * from intel_players where id = ${id}`;
      if (!p) return json({ error: 'Not found' }, 404);
      const seasons = await sql`select ps.*, t.name team, t.image team_image, l.name league, l.season_name
        from intel_player_seasons ps left join intel_teams t on t.id = ps.team_id left join intel_leagues l on l.id = ps.league_id
        where ps.player_id = ${id} order by ps.season_id desc`;
      const shortlist = await sql`select * from intel_shortlist where player_id = ${id} order by created_at desc`;
      const imports = await sql`select source, file_name, created_at, data from intel_imports
        where lower(player_name) in (${p.name.toLowerCase()}, ${(p.display_name || p.name).toLowerCase()}) order by created_at desc limit 20`;
      return json({ player: p, seasons, shortlist, imports });
    }

    if (view === 'shortlist') {
      const rows = await sql`select s.*, p.image, p.nationality, p.dob,
        (select t.name from intel_player_seasons ps join intel_teams t on t.id = ps.team_id where ps.player_id = s.player_id order by ps.season_id desc limit 1) team
        from intel_shortlist s left join intel_players p on p.id = s.player_id order by s.list, s.created_at desc`;
      return json(rows);
    }

    if (view === 'imports') {
      const term = (q.get('q') || '').trim().toLowerCase();
      const rows = term
        ? await sql`select id, source, file_name, row_no, player_name, team_name, data, created_at from intel_imports
            where lower(player_name) like ${'%' + term + '%'} or lower(coalesce(team_name, '')) like ${'%' + term + '%'} order by created_at desc limit 300`
        : await sql`select id, source, file_name, row_no, player_name, team_name, data, created_at from intel_imports order by created_at desc limit 300`;
      const files = await sql`select source, file_name, count(*)::int rows, max(created_at) at from intel_imports group by 1, 2 order by 4 desc`;
      return json({ rows, files });
    }

    // Player search: latest season row per player in tracked leagues, with filters.
    const term = (q.get('q') || '').trim().toLowerCase();
    const pos = q.get('pos') || '';
    const league = int(q.get('league'));
    const nat = q.get('nat') || '';
    const ageMin = int(q.get('age_min'), 0), ageMax = int(q.get('age_max'), 99);
    const minMins = int(q.get('min_minutes'), 0);
    const sort = SORTS[q.get('sort')] || SORTS.rating;
    const limit = Math.min(int(q.get('limit'), 100), 300);
    const where = ['l.tracked', 'ps.season_id = coalesce(l.data_season_id, l.current_season_id)', `coalesce(ps.minutes, 0) >= $1`,
      `(p.dob is null or extract(year from age(p.dob)) between $2 and $3)`];
    const params = [minMins, ageMin, ageMax];
    if (term) { params.push('%' + term + '%'); where.push(`(lower(p.name) like $${params.length} or lower(coalesce(p.display_name, '')) like $${params.length} or lower(t.name) like $${params.length})`); }
    if (pos) { params.push(pos); where.push(`ps.position = $${params.length}`); }
    if (league) { params.push(league); where.push(`ps.league_id = $${params.length}`); }
    if (nat) { params.push(nat); where.push(`p.nationality = $${params.length}`); }
    const text = `select p.id, p.name, p.display_name, p.image, p.dob, extract(year from age(p.dob))::int age, p.nationality, p.nationality_image,
        ps.position, ps.apps, ps.starts, ps.minutes, ps.goals, ps.assists, round(ps.rating, 2) rating, ps.xg,
        case when ps.minutes >= 90 then round((coalesce(ps.goals, 0) + coalesce(ps.assists, 0)) * 90.0 / ps.minutes, 2) end ga90,
        t.name team, t.image team_image, l.name league, l.id league_id, coalesce(l.data_season_name, l.season_name) season,
        exists (select 1 from intel_shortlist s where s.player_id = p.id) shortlisted
      from intel_player_seasons ps join intel_players p on p.id = ps.player_id
      join intel_leagues l on l.id = ps.league_id left join intel_teams t on t.id = ps.team_id
      where ${where.join(' and ')} order by ${sort} limit ${limit}`;
    const rows = await sql.query(text, params);
    return json(rows);
  } catch (e) {
    return json({ error: 'Intelligence database unavailable' }, 502);
  }
}

export async function POST(request) {
  let b;
  try { b = await request.json(); } catch (e) { return json({ error: 'Bad request' }, 400); }
  const s = (v, n) => (typeof v === 'string' ? v.trim().slice(0, n) : '') || null;
  const statuses = ['watching', 'contacted', 'trial', 'signed', 'dropped'];
  try {
    await ensureIntel();
    if (b.action === 'shortlist_add') {
      if (!s(b.player_name, 120)) return json({ error: 'Bad request' }, 400);
      const [r] = await sql`insert into intel_shortlist (player_id, player_name, list, note, added_by)
        values (${int(b.player_id)}, ${s(b.player_name, 120)}, ${s(b.list, 60) || 'Main'}, ${s(b.note, 2000)}, ${s(b.added_by, 60)}) returning id`;
      return json({ ok: true, id: r.id });
    }
    if (b.action === 'shortlist_update' && /^[0-9a-f-]{36}$/i.test(b.id || '')) {
      const st = statuses.includes(b.status) ? b.status : 'watching';
      await sql`update intel_shortlist set status = ${st}, note = ${s(b.note, 2000)}, list = ${s(b.list, 60) || 'Main'} where id = ${b.id}`;
      return json({ ok: true });
    }
    if (b.action === 'shortlist_remove' && /^[0-9a-f-]{36}$/i.test(b.id || '')) {
      await sql`delete from intel_shortlist where id = ${b.id}`;
      return json({ ok: true });
    }
    if (b.action === 'import') {
      const rows = Array.isArray(b.rows) ? b.rows.slice(0, 1000) : [];
      if (!rows.length || !s(b.source, 60)) return json({ error: 'Bad request' }, 400);
      const data = rows.map((r, i) => ({ source: s(b.source, 60), file_name: s(b.file_name, 160), row_no: int(b.offset, 0) + i + 1,
        player_name: s(r.__player, 160), team_name: s(r.__team, 160), data: r.data || {} }));
      await sql`insert into intel_imports (source, file_name, row_no, player_name, team_name, data)
        select * from json_to_recordset(${JSON.stringify(data)}::json) as x(source text, file_name text, row_no int, player_name text, team_name text, data jsonb)`;
      return json({ ok: true, rows: data.length });
    }
    if (b.action === 'import_delete' && s(b.source, 60)) {
      await sql`delete from intel_imports where source = ${s(b.source, 60)} and coalesce(file_name, '') = ${s(b.file_name, 160) || ''}`;
      return json({ ok: true });
    }
    return json({ error: 'Unknown action' }, 400);
  } catch (e) {
    return json({ error: 'Save failed' }, 502);
  }
}
