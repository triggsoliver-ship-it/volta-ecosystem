// Volta Intelligence read API: search players, player profile, shortlists, imported data, data status.
// Protected by middleware.js (partner password).
import { sql, json } from './_db.js';
import { ensureIntel, POSITIONS, resolvePosition } from './_intel_db.js';
import * as Q from './_intel_q.js';
import * as A from './_intel_auth.js';
import * as C from './_intel_crm.js';
import { ensurePro } from './_intel_pro.js';
import { SERVICES } from './_intel_db.js';

const SORTS = {
  rating: 'ps.rating desc nulls last', minutes: 'ps.minutes desc nulls last', goals: 'ps.goals desc nulls last',
  assists: 'ps.assists desc nulls last', ga90: 'ga90 desc nulls last', age: 'p.dob desc nulls last', name: 'p.name asc',
};

const int = (v, d = null) => { const n = parseInt(v, 10); return Number.isFinite(n) ? n : d; };

export async function GET(request) {
  const q = new URL(request.url).searchParams;
  try {
    await ensureIntel(); await ensurePro();
    const view = q.get('view') || 'search';
    const me = await A.getStaff(request);
    if (!me) return json({ error: 'Sign in with your personal access code.', login: true }, 401);
    const out = (d, st) => json(A.redact(me.role, d), st);
    if (view === 'me') return out({ name: me.name, role: me.role, setup: !!me.setup, roles: A.ROLES });
    if (view === 'staff') {
      if (me.role !== 'admin') return out({ error: 'Admins only' }, 403);
      return out(await sql`select id, name, email, role, active, created_by, created_at, last_seen from intel_staff order by active desc, name`);
    }
    if (view === 'agencies') return out(await C.listAgencies(q.get('q')));
    if (view === 'agency') {
      if (!/^[0-9a-f-]{36}$/i.test(q.get('id') || '')) return out({ error: 'Bad request' }, 400);
      return out(await C.getAgency(q.get('id')));
    }
    if (view === 'services') return out(await sql`select * from intel_services order by sort`);
    if (view === 'opportunities') return out(await C.listOpportunities({ open: q.get('open') === '1', team_id: q.get('team_id'), agency_id: q.get('agency_id'), player_id: q.get('player_id') }));
    if (view === 'campaigns') return out(await C.listCampaigns());
    if (view === 'campaign') {
      if (!/^[0-9a-f-]{36}$/i.test(q.get('id') || '')) return out({ error: 'Bad request' }, 400);
      return out(await C.getCampaign(q.get('id')));
    }
    if (view === 'previous') return out(await C.previousApproaches({ team_id: q.get('team_id'), player_id: q.get('player_id'), service: q.get('service') }));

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
      return out({ counts, leagues, log, nationalities: nats, token: !!process.env.SPORTMONKS_API_TOKEN });
    }

    if (view === 'player') {
      const id = int(q.get('id'));
      if (!id) return out({ error: 'Bad request' }, 400);
      const [p] = await sql`select * from intel_players where id = ${id}`;
      if (!p) return out({ error: 'Not found' }, 404);
      const seasons = await sql`select ps.*, t.name team, t.image team_image, l.name league, l.season_name
        from intel_player_seasons ps left join intel_teams t on t.id = ps.team_id left join intel_leagues l on l.id = ps.league_id
        where ps.player_id = ${id} order by ps.season_id desc`;
      const shortlist = await sql`select * from intel_shortlist where player_id = ${id} order by created_at desc`;
      const imports = await sql`select source, file_name, created_at, data from intel_imports
        where lower(player_name) in (${p.name.toLowerCase()}, ${(p.display_name || p.name).toLowerCase()}) order by created_at desc limit 20`;
      const [meta] = await sql`select * from intel_player_meta where player_id = ${id}`;
      const cur = seasons.find((x) => x.position) || seasons[0] || {};
      const targets = meta && meta.target_club_ids && meta.target_club_ids.length
        ? await sql`select t.id, t.name, (select count(*)::int from intel_contacts c where c.team_id = t.id) contacts from intel_teams t where t.id = any(${meta.target_club_ids})`
        : [];
      let suggested = [];
      if (cur.position) {
        const [lg] = cur.league_id ? await sql`select country from intel_leagues where id = ${cur.league_id}` : [{}];
        suggested = await sql`select t.id, t.name, l.name league, l.country, s.n players, cm.needs, cm.relationship,
            (select count(*)::int from intel_contacts c where c.team_id = t.id) contacts
          from (select ps.team_id, ps.league_id, count(*)::int n from intel_player_seasons ps
                join intel_leagues l on l.id = ps.league_id and l.tracked and ps.season_id = coalesce(l.data_season_id, l.current_season_id)
                where ps.position = ${cur.position} and coalesce(ps.minutes, 0) > 0 group by 1, 2) s
          join intel_teams t on t.id = s.team_id join intel_leagues l on l.id = s.league_id
          left join intel_club_meta cm on cm.team_id = t.id
          where t.id <> ${cur.team_id || 0}
          order by (cm.needs ilike ${'%' + cur.position + '%'}) desc nulls last,
            (coalesce(cm.relationship, 'none') <> 'none') desc, (l.id = ${cur.league_id || 0}) desc,
            (l.country = ${(lg && lg.country) || ''}) desc, s.n asc limit 12`;
      }
      const log = await sql`select i.*, c.name contact_name, t.name team_name from intel_interactions i
        left join intel_contacts c on c.id = i.contact_id left join intel_teams t on t.id = i.team_id
        where i.player_id = ${id} order by i.at desc limit 30`;
      const [valuations, snapshots, reports, clubs] = await Promise.all([Q.valuationsFor(id), Q.snapshotsFor(id), Q.reportsFor({ player_id: id }),
        Q.findClubsForPlayer(id).catch(() => ({ open_briefs: [] }))]);
      const [representation, opportunities] = await Promise.all([C.representationFor(id), C.listOpportunities({ player_id: id })]);
      return out({ player: p, seasons, shortlist, imports, meta: meta || null, targets, suggested, log, valuations, snapshots, reports,
        open_briefs: clubs.open_briefs, representation, opportunities });
    }

    if (view === 'shortlist') {
      const rows = await sql`select s.*, p.image, p.nationality, p.dob,
        (select t.name from intel_player_seasons ps join intel_teams t on t.id = ps.team_id where ps.player_id = s.player_id order by ps.season_id desc limit 1) team
        from intel_shortlist s left join intel_players p on p.id = s.player_id order by s.list, s.created_at desc`;
      return out(rows);
    }

    if (view === 'imports') {
      const term = (q.get('q') || '').trim().toLowerCase();
      const rows = term
        ? await sql`select id, source, file_name, row_no, player_name, team_name, data, created_at from intel_imports
            where lower(player_name) like ${'%' + term + '%'} or lower(coalesce(team_name, '')) like ${'%' + term + '%'} order by created_at desc limit 300`
        : await sql`select id, source, file_name, row_no, player_name, team_name, data, created_at from intel_imports order by created_at desc limit 300`;
      const files = await sql`select source, file_name, count(*)::int rows, max(created_at) at from intel_imports group by 1, 2 order by 4 desc`;
      return out({ rows, files });
    }

    if (view === 'briefs') return out(await Q.listBriefs({ status: q.get('status') || 'open', position: q.get('position') }));
    if (view === 'brief') {
      const id = q.get('id') || '';
      if (!/^[0-9a-f-]{36}$/i.test(id)) return out({ error: 'Bad request' }, 400);
      return out(await Q.findPlayersForBrief(id));
    }
    if (view === 'stale') return out(await Q.staleSnapshots(int(q.get('days'), 30)));
    if (view === 'reports') return out(await Q.reportsFor({}));
    if (view === 'lists') {
      const [metrics, coverage, fx, searches] = await Promise.all([sql`select * from intel_metrics order by provider, name`,
        sql`select * from intel_coverage order by league, provider, data_type`, sql`select * from intel_fx order by currency`,
        sql`select * from intel_saved_searches order by created_at desc limit 50`]);
      return out({ metrics, coverage, fx, searches, positions: POSITIONS.map((p) => ({ name: p.name, group: p.group, aliases: p.aliases })) });
    }

    if (view === 'clubs') {
      const term = (q.get('q') || '').trim().toLowerCase();
      const league = int(q.get('league'));
      const rel = q.get('rel') || '';
      const where = ['l.tracked'];
      const params = [];
      if (term) { params.push('%' + term + '%'); where.push(`lower(t.name) like $${params.length}`); }
      if (league) { params.push(league); where.push(`l.id = $${params.length}`); }
      if (rel) { params.push(rel); where.push(`coalesce(cm.relationship, 'none') = $${params.length}`); }
      const rows = await sql.query(`select * from (select distinct on (t.id) t.id, t.name, t.image, l.id league_id, l.name league, l.country, cm.relationship, cm.needs, cm.level,
          (l.sub_type = 'domestic') domestic,
          (select count(*)::int from intel_contacts c where c.team_id = t.id) contacts,
          (select max(i.at) from intel_interactions i where i.team_id = t.id) last_contact
        from intel_teams t join intel_team_seasons ts on ts.team_id = t.id
        join intel_leagues l on l.id = ts.league_id and ts.season_id = coalesce(l.data_season_id, l.current_season_id)
        left join intel_club_meta cm on cm.team_id = t.id
        where ${where.join(' and ')} order by t.id, (l.sub_type = 'domestic') desc) x
        order by (relationship is not null and relationship <> 'none') desc, country, league, name limit 400`, params);
      return out(rows);
    }

    if (view === 'club') {
      const id = int(q.get('id'));
      if (!id) return out({ error: 'Bad request' }, 400);
      const [team] = await sql`select t.*, l.id league_id, l.name league, l.country, coalesce(l.data_season_name, l.season_name) season
        from intel_teams t left join intel_team_seasons ts on ts.team_id = t.id
        left join intel_leagues l on l.id = ts.league_id and ts.season_id = coalesce(l.data_season_id, l.current_season_id)
        where t.id = ${id} order by (l.sub_type = 'domestic') desc nulls last, l.id nulls last limit 1`;
      if (!team) return out({ error: 'Not found' }, 404);
      const [meta] = await sql`select * from intel_club_meta where team_id = ${id}`;
      const squad = await sql`select * from (select distinct on (p.id) p.id, p.name, p.display_name, p.image, extract(year from age(p.dob))::int age, p.nationality,
          coalesce(pm.primary_position, p.detailed_position) detailed_position, coalesce(pm.foot_verified, p.foot) foot,
          (select v.amount_eur from intel_valuations v where v.player_id = p.id order by v.effective_on desc limit 1) value_eur,
          ps.position, ps.apps, ps.minutes, ps.goals, ps.assists, round(ps.rating, 2) rating, pm.contract_until
        from intel_player_seasons ps join intel_players p on p.id = ps.player_id
        join intel_leagues l on l.id = ps.league_id and ps.season_id = coalesce(l.data_season_id, l.current_season_id)
        left join intel_player_meta pm on pm.player_id = p.id
        where ps.team_id = ${id} order by p.id, (l.sub_type = 'domestic') desc, ps.minutes desc nulls last) x order by position, minutes desc nulls last`;
      const transfers = await sql`select * from intel_transfers where to_team_id = ${id} or from_team_id = ${id} order by date desc limit 60`;
      const contacts = await sql`select * from intel_contacts where team_id = ${id} order by name`;
      const log = await sql`select i.*, c.name contact_name, p.name player_name from intel_interactions i
        left join intel_contacts c on c.id = i.contact_id left join intel_players p on p.id = i.player_id
        where i.team_id = ${id} order by i.at desc, i.created_at desc limit 50`;
      const pushing = await sql`select p.id, p.name, p.display_name, pm.availability from intel_player_meta pm join intel_players p on p.id = pm.player_id
        where ${id} = any(pm.target_club_ids)`;
      const briefs = await Q.listBriefs({ team_id: id, status: 'all' });
      const reports = await Q.reportsFor({ team_id: id });
      const opportunities = await C.listOpportunities({ team_id: id });
      return out({ team, meta: meta || null, squad, transfers, contacts, log, pushing, briefs, reports, opportunities });
    }

    if (view === 'contacts') {
      const term = (q.get('q') || '').trim().toLowerCase();
      const rows = term
        ? await sql`select c.*, t.name team, ag.name agency from intel_contacts c left join intel_teams t on t.id = c.team_id left join intel_agencies ag on ag.id = c.agency_id
            where lower(c.name) like ${'%' + term + '%'} or lower(coalesce(c.role, '')) like ${'%' + term + '%'}
              or lower(coalesce(t.name, c.club_name, '')) like ${'%' + term + '%'} order by c.name limit 300`
        : await sql`select c.*, t.name team, ag.name agency from intel_contacts c left join intel_teams t on t.id = c.team_id left join intel_agencies ag on ag.id = c.agency_id order by c.updated_at desc limit 300`;
      return out(rows);
    }

    if (view === 'contact') {
      const id = q.get('id') || '';
      if (!/^[0-9a-f-]{36}$/i.test(id)) return out({ error: 'Bad request' }, 400);
      const [c] = await sql`select c.*, t.name team, ag.name agency from intel_contacts c left join intel_teams t on t.id = c.team_id left join intel_agencies ag on ag.id = c.agency_id where c.id = ${id}`;
      if (!c) return out({ error: 'Not found' }, 404);
      const log = await sql`select i.*, p.name player_name from intel_interactions i left join intel_players p on p.id = i.player_id
        where i.contact_id = ${id} order by i.at desc, i.created_at desc`;
      return out({ contact: c, log });
    }

    if (view === 'teams_lookup') {
      const term = (q.get('q') || '').trim().toLowerCase();
      if (term.length < 2) return out([]);
      const rows = await sql`select t.id, t.name, l.name league, l.country from intel_teams t
        left join intel_team_seasons ts on ts.team_id = t.id left join intel_leagues l on l.id = ts.league_id and ts.season_id = coalesce(l.data_season_id, l.current_season_id)
        where lower(t.name) like ${'%' + term + '%'} and l.id is not null order by t.name limit 15`;
      return out(rows);
    }

    // Player search: position (primary or including Volta-checked secondary positions), value range, league, age, foot, minutes.
    return out(await Q.searchPlayers(Object.fromEntries(q)));
  } catch (e) {
    console.error('intel GET', e.message);
    return json({ error: 'Intelligence database unavailable' }, 502);
  }
}

export async function POST(request) {
  let b;
  try { b = await request.json(); } catch (e) { return json({ error: 'Bad request' }, 400); }
  const s = (v, n) => (typeof v === 'string' ? v.trim().slice(0, n) : '') || null;
  const d = (v) => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null);
  const statuses = ['watching', 'contacted', 'trial', 'signed', 'dropped'];
  try {
    await ensureIntel(); await ensurePro();
    if (b.action === 'login') {
      const st = await A.staffByCode(b.code);
      if (!st) return json({ error: 'That code is not recognised.' }, 401);
      return new Response(JSON.stringify({ ok: true, name: st.name, role: st.role }), { status: 200,
        headers: { 'Content-Type': 'application/json', 'Set-Cookie': A.loginCookie(String(b.code).trim().toUpperCase()), 'Cache-Control': 'no-store' } });
    }
    if (b.action === 'logout') return new Response('{"ok":true}', { status: 200, headers: { 'Content-Type': 'application/json', 'Set-Cookie': A.logoutCookie } });
    const me = await A.getStaff(request);
    if (!me) return json({ error: 'Sign in with your personal access code.', login: true }, 401);
    if (!A.can(me.role, b.action)) return json({ error: 'Your access level does not allow this.' }, 403);
    if (me.name) { b.by = me.name; b.added_by = me.name; b.owner = b.owner || me.name; }
    if (b.action === 'staff_add' || b.action === 'staff_reset') {
      const code = A.newCode();
      if (b.action === 'staff_add') {
        if (!s(b.name, 80)) return json({ error: 'Name is required' }, 400);
        const role = Object.keys(A.ROLES).includes(b.role) ? b.role : 'staff';
        await sql`insert into intel_staff (name, email, role, code_hash, created_by) values (${s(b.name, 80)}, ${s(b.email, 160)}, ${role}, ${A.hash(code)}, ${me.name || 'set-up'})`;
      } else {
        if (!/^[0-9a-f-]{36}$/i.test(b.id || '')) return json({ error: 'Bad request' }, 400);
        await sql`update intel_staff set code_hash = ${A.hash(code)} where id = ${b.id}`;
      }
      return json({ ok: true, code, note: 'Shown once. Give this code to the person; it signs them in and sets what they can see.' });
    }
    if (b.action === 'staff_update' && /^[0-9a-f-]{36}$/i.test(b.id || '')) {
      const role = Object.keys(A.ROLES).includes(b.role) ? b.role : 'staff';
      await sql`update intel_staff set role = ${role}, active = ${b.active !== false && b.active !== 'false'}, name = coalesce(${s(b.name, 80)}, name) where id = ${b.id}`;
      return json({ ok: true });
    }
    if (b.action === 'agency_save') return json({ ok: true, id: await C.saveAgency(b) });
    if (b.action === 'representation_save') return json({ ok: true, id: await C.saveRepresentation(b) });
    if (b.action === 'opportunity_save') return json({ ok: true, id: await C.saveOpportunity(b) });
    if (b.action === 'outreach_build') return json(A.redact(me.role, await C.buildOutreach(b)));
    if (b.action === 'campaign_save') return json({ ok: true, id: await C.saveCampaign(b) });
    if (b.action === 'recipient_update') { await C.updateRecipient(b); return json({ ok: true }); }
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
    if (b.action === 'valuation_add') return json({ ok: true, id: await Q.saveValuation(b) });
    if (b.action === 'snapshot_save') return json({ ok: true, ...(await Q.saveSnapshot({ ...b, method: b.method || 'Entered by hand', confirmed_by: b.by, captured_by: b.by })) });
    if (b.action === 'report_save') return json({ ok: true, ...(await Q.saveReport({ ...b, confirmed_by: b.by, prepared_by: b.prepared_by || b.by })) });
    if (b.action === 'brief_save') return json({ ok: true, id: await Q.saveBrief(b) });
    if (b.action === 'match_save' && /^[0-9a-f-]{36}$/i.test(b.brief_id || '') && int(b.player_id)) {
      const stages = ['review', 'shortlisted', 'submitted', 'feedback', 'talks', 'placed', 'declined'];
      await sql`insert into intel_matches (brief_id, player_id, stage, asking_amount, asking_currency, asking_on, asking_source, submitted_on, feedback, notes, by)
        values (${b.brief_id}, ${int(b.player_id)}, ${stages.includes(b.stage) ? b.stage : 'review'}, ${Q.numv(b.asking_amount)},
          ${s(b.asking_currency, 3)}, ${d(b.asking_on)}, ${s(b.asking_source, 160)}, ${d(b.submitted_on)}, ${s(b.feedback, 2000)}, ${s(b.notes, 2000)}, ${s(b.by, 60)})
        on conflict (brief_id, player_id) do update set stage = excluded.stage, asking_amount = excluded.asking_amount,
          asking_currency = excluded.asking_currency, asking_on = excluded.asking_on, asking_source = excluded.asking_source,
          submitted_on = excluded.submitted_on, feedback = excluded.feedback, notes = excluded.notes, by = excluded.by, updated_at = now()`;
      return json({ ok: true });
    }
    if (b.action === 'coverage_save' && s(b.league, 120) && s(b.provider, 60) && s(b.data_type, 60)) {
      await sql`insert into intel_coverage (league, season, provider, data_type, available, checked_on, notes)
        values (${s(b.league, 120)}, ${s(b.season, 20)}, ${s(b.provider, 60)}, ${s(b.data_type, 60)}, ${b.available === true || b.available === 'true'},
          ${d(b.checked_on) || new Date().toISOString().slice(0, 10)}, ${s(b.notes, 1000)})`;
      return json({ ok: true });
    }
    if (b.action === 'fx_save' && /^[A-Z]{3}$/.test(b.currency || '') && Q.numv(b.eur_per_unit) > 0) {
      await sql`insert into intel_fx (currency, eur_per_unit, rate_date, source) values (${b.currency}, ${Q.numv(b.eur_per_unit)},
        ${d(b.rate_date) || new Date().toISOString().slice(0, 10)}, ${s(b.source, 120)})
        on conflict (currency) do update set eur_per_unit = excluded.eur_per_unit, rate_date = excluded.rate_date, source = excluded.source`;
      return json({ ok: true });
    }
    if (b.action === 'search_save' && s(b.name, 80) && b.params && typeof b.params === 'object') {
      const [r] = await sql`insert into intel_saved_searches (name, params, by) values (${s(b.name, 80)}, ${JSON.stringify(b.params)}::jsonb, ${s(b.by, 60)}) returning id`;
      return json({ ok: true, id: r.id });
    }
    if (b.action === 'search_delete' && /^[0-9a-f-]{36}$/i.test(b.id || '')) {
      await sql`delete from intel_saved_searches where id = ${b.id}`;
      return json({ ok: true });
    }
    if (b.action === 'player_meta_save' && int(b.player_id)) {
      const tc = Array.isArray(b.target_club_ids) ? b.target_club_ids.map((x) => int(x)).filter(Boolean).slice(0, 40) : [];
      const op = (Array.isArray(b.other_positions) ? b.other_positions : []).map((x) => resolvePosition(x)).filter(Boolean).map((x) => x.name);
      const pp = resolvePosition(b.primary_position);
      await sql`insert into intel_player_meta (player_id, contract_until, availability, agent_name, agent_email, agent_phone,
          suitability, target_club_ids, notes, updated_by, other_positions, primary_position, foot_verified, comparisonator_id, parent_club_id, move_types)
        values (${int(b.player_id)}, ${d(b.contract_until)}, ${s(b.availability, 40)}, ${s(b.agent_name, 120)},
          ${s(b.agent_email, 160)}, ${s(b.agent_phone, 60)}, ${s(b.suitability, 2000)}, ${tc}, ${s(b.notes, 4000)}, ${s(b.by, 60)},
          ${op}, ${pp ? pp.name : null}, ${['Left', 'Right', 'Both'].includes(b.foot_verified) ? b.foot_verified : null},
          ${s(b.comparisonator_id, 60)}, ${int(b.parent_club_id)}, ${s(b.move_types, 120)})
        on conflict (player_id) do update set contract_until = excluded.contract_until,
          availability = excluded.availability, agent_name = excluded.agent_name, agent_email = excluded.agent_email,
          agent_phone = excluded.agent_phone, suitability = excluded.suitability, target_club_ids = excluded.target_club_ids,
          notes = excluded.notes, updated_by = excluded.updated_by, other_positions = excluded.other_positions,
          primary_position = excluded.primary_position, foot_verified = excluded.foot_verified, comparisonator_id = excluded.comparisonator_id,
          parent_club_id = excluded.parent_club_id, move_types = excluded.move_types, updated_at = now()`;
      return json({ ok: true });
    }
    if (b.action === 'club_meta_save' && int(b.team_id)) {
      const rels = ['none', 'contacted', 'talking', 'working', 'partner'];
      await sql`insert into intel_club_meta (team_id, level, budget_band, needs, typical_profile, relationship, notes, updated_by)
        values (${int(b.team_id)}, ${s(b.level, 60)}, ${s(b.budget_band, 120)}, ${s(b.needs, 1000)}, ${s(b.typical_profile, 2000)},
          ${rels.includes(b.relationship) ? b.relationship : 'none'}, ${s(b.notes, 4000)}, ${s(b.by, 60)})
        on conflict (team_id) do update set level = excluded.level, budget_band = excluded.budget_band, needs = excluded.needs,
          typical_profile = excluded.typical_profile, relationship = excluded.relationship, notes = excluded.notes,
          updated_by = excluded.updated_by, updated_at = now()`;
      return json({ ok: true });
    }
    if (b.action === 'contact_save') {
      if (!s(b.name, 120)) return json({ error: 'Name is required' }, 400);
      const lv = d(b.last_verified);
      const kind = ['club', 'agent', 'other'].includes(b.kind) ? b.kind : 'club';
      const ag = /^[0-9a-f-]{36}$/i.test(b.agency_id || '') ? b.agency_id : null;
      const roles = (Array.isArray(b.decision_roles) ? b.decision_roles : []).map((x) => s(String(x), 40)).filter(Boolean).slice(0, 10);
      const v = [s(b.name, 120), s(b.role, 120), int(b.team_id), s(b.club_name, 160), s(b.email, 160), s(b.phone, 60), s(b.linkedin, 300), s(b.notes, 4000), lv,
        kind, ag, s(b.preferred_channel, 30), b.opt_out === true || b.opt_out === 'true', s(b.opt_out_note, 500), roles];
      if (/^[0-9a-f-]{36}$/i.test(b.id || '')) {
        await sql`update intel_contacts set name = ${v[0]}, role = ${v[1]}, team_id = ${v[2]}, club_name = ${v[3]}, email = ${v[4]}, phone = ${v[5]},
          linkedin = ${v[6]}, notes = ${v[7]}, last_verified = ${v[8]}, kind = ${v[9]}, agency_id = ${v[10]}, preferred_channel = ${v[11]},
          opt_out = ${v[12]}, opt_out_note = ${v[13]}, decision_roles = ${v[14]}, updated_at = now() where id = ${b.id}`;
        return json({ ok: true, id: b.id });
      }
      const [r] = await sql`insert into intel_contacts (name, role, team_id, club_name, email, phone, linkedin, notes, last_verified, kind, agency_id,
          preferred_channel, opt_out, opt_out_note, decision_roles)
        values (${v[0]}, ${v[1]}, ${v[2]}, ${v[3]}, ${v[4]}, ${v[5]}, ${v[6]}, ${v[7]}, ${v[8]}, ${v[9]}, ${v[10]}, ${v[11]}, ${v[12]}, ${v[13]}, ${v[14]}) returning id`;
      return json({ ok: true, id: r.id });
    }
    if (b.action === 'contact_delete' && /^[0-9a-f-]{36}$/i.test(b.id || '')) {
      await sql`delete from intel_interactions where contact_id = ${b.id}`;
      await sql`delete from intel_contacts where id = ${b.id}`;
      return json({ ok: true });
    }
    if (b.action === 'interaction_add') {
      if (!s(b.summary, 4000)) return json({ error: 'Add a short summary' }, 400);
      const cid = /^[0-9a-f-]{36}$/i.test(b.contact_id || '') ? b.contact_id : null;
      let team = int(b.team_id);
      if (!team && cid) { const [c] = await sql`select team_id from intel_contacts where id = ${cid}`; team = c ? c.team_id : null; }
      const at = typeof b.at === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(b.at) ? b.at : new Date().toISOString().slice(0, 10);
      await sql`insert into intel_interactions (at, contact_id, team_id, player_id, type, summary, by, agency_id, service, next_action, due_on, owner)
        values (${at}, ${cid}, ${team}, ${int(b.player_id)}, ${s(b.type, 40)}, ${s(b.summary, 4000)}, ${s(b.by, 60)},
          ${/^[0-9a-f-]{36}$/i.test(b.agency_id || '') ? b.agency_id : null}, ${s(b.service, 80)}, ${s(b.next_action, 300)}, ${d(b.due_on)}, ${s(b.owner, 60)})`;
      if (cid) await sql`update intel_contacts set updated_at = now() where id = ${cid}`;
      return json({ ok: true });
    }
    if (b.action === 'contacts_import') {
      const rows = Array.isArray(b.rows) ? b.rows.slice(0, 1000) : [];
      const data = rows.map((r) => ({ name: s(r.name, 120), role: s(r.role, 120), club_name: s(r.club, 160), email: s(r.email, 160),
        phone: s(r.phone, 60), linkedin: s(r.linkedin, 300) })).filter((r) => r.name);
      if (!data.length) return json({ error: 'No rows with a name' }, 400);
      await sql`insert into intel_contacts (name, role, club_name, email, phone, linkedin, team_id)
        select x.name, x.role, x.club_name, x.email, x.phone, x.linkedin,
          (select t.id from intel_teams t where lower(t.name) = lower(x.club_name) limit 1)
        from json_to_recordset(${JSON.stringify(data)}::json) as x(name text, role text, club_name text, email text, phone text, linkedin text)`;
      return json({ ok: true, rows: data.length });
    }
    return json({ error: 'Unknown action' }, 400);
  } catch (e) {
    console.error('intel POST', b && b.action, e.message);
    return json({ error: /required|recognised|rate|not found|choose|link|name the/i.test(e.message) ? e.message : 'Save failed' }, /required|recognised|rate|not found|choose|link|name the/i.test(e.message) ? 400 : 502);
  }
}
