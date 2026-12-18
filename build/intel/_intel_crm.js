// Agencies, representation, services and opportunities, and outreach lists with duplicate checks.
import { sql } from './_db.js';
import { ROLE_PRIORITY } from './_intel_db.js';

const int = (v, d = null) => { const n = parseInt(v, 10); return Number.isFinite(n) ? n : d; };
const numv = (v) => { if (v === '' || v == null) return null; const n = Number(v); return Number.isFinite(n) ? n : null; };
const str = (v, n) => (typeof v === 'string' ? v.trim().slice(0, n) : '') || null;
const date = (v) => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null);
const uuid = (v) => (/^[0-9a-f-]{36}$/i.test(v || '') ? v : null);

// ---- Agencies and representation ----
export async function listAgencies(q) {
  const t = '%' + String(q || '').toLowerCase() + '%';
  return sql`select a.*, (select count(*)::int from intel_contacts c where c.agency_id = a.id) agents,
      (select count(distinct r.player_id)::int from intel_representation r where r.agency_id = a.id and (r.end_on is null or r.end_on >= current_date)) players
    from intel_agencies a where lower(a.name) like ${t} or lower(coalesce(a.country, '')) like ${t} order by a.name limit 300`;
}
export async function saveAgency(b) {
  if (!str(b.name, 160)) throw new Error('Agency name is required');
  if (uuid(b.id)) {
    await sql`update intel_agencies set name = ${str(b.name, 160)}, country = ${str(b.country, 80)}, website = ${str(b.website, 300)},
      notes = ${str(b.notes, 4000)}, updated_at = now() where id = ${b.id}`;
    return b.id;
  }
  const [r] = await sql`insert into intel_agencies (name, country, website, notes) values (${str(b.name, 160)}, ${str(b.country, 80)},
    ${str(b.website, 300)}, ${str(b.notes, 4000)}) returning id`;
  return r.id;
}
export async function getAgency(id) {
  const [a] = await sql`select * from intel_agencies where id = ${id}`;
  if (!a) throw new Error('Agency not found');
  const agents = await sql`select c.*, (select max(i.at) from intel_interactions i where i.contact_id = c.id) last_contact
    from intel_contacts c where c.agency_id = ${id} order by c.name`;
  const players = await sql`select p.id, p.name, p.display_name, extract(year from age(p.dob))::int age, p.nationality,
      coalesce(pm.primary_position, p.detailed_position) detailed_position, ps.position, ps.minutes, t.name team, t.id team_id, l.name league, l.country,
      r.id rep_id, r.scope, r.start_on, r.end_on, r.verified_on, c.name agent, c.id agent_id
    from intel_representation r join intel_players p on p.id = r.player_id left join intel_contacts c on c.id = r.agent_id
    left join intel_player_meta pm on pm.player_id = p.id
    left join lateral (select ps.* from intel_player_seasons ps join intel_leagues l2 on l2.id = ps.league_id and l2.tracked
      and ps.season_id = coalesce(l2.data_season_id, l2.current_season_id) where ps.player_id = p.id
      order by (l2.sub_type = 'domestic') desc, ps.minutes desc nulls last limit 1) ps on true
    left join intel_leagues l on l.id = ps.league_id left join intel_teams t on t.id = ps.team_id
    where r.agency_id = ${id} and (r.end_on is null or r.end_on >= current_date) order by p.name`;
  const opportunities = await listOpportunities({ agency_id: id });
  const log = await sql`select i.*, c.name contact_name, p.name player_name, t.name team_name from intel_interactions i
    left join intel_contacts c on c.id = i.contact_id left join intel_players p on p.id = i.player_id left join intel_teams t on t.id = i.team_id
    where i.agency_id = ${id} or i.contact_id in (select id from intel_contacts where agency_id = ${id}) order by i.at desc limit 50`;
  return { agency: a, agents, players, opportunities, log };
}
export async function representationFor(pid) {
  return sql`select r.*, c.name agent, c.email, c.phone, a.name agency from intel_representation r
    left join intel_contacts c on c.id = r.agent_id left join intel_agencies a on a.id = r.agency_id
    where r.player_id = ${pid} order by (r.end_on is null) desc, r.start_on desc nulls last`;
}
export async function saveRepresentation(b) {
  const pid = int(b.player_id);
  if (!pid) throw new Error('player_id is required');
  let agency = uuid(b.agency_id);
  const agent = uuid(b.agent_id);
  if (agent && !agency) { const [c] = await sql`select agency_id from intel_contacts where id = ${agent}`; agency = c && c.agency_id; }
  if (!agent && !agency) throw new Error('Choose an agent or an agency');
  if (uuid(b.id)) {
    await sql`update intel_representation set agent_id = ${agent}, agency_id = ${agency}, scope = ${str(b.scope, 200)}, start_on = ${date(b.start_on)},
      end_on = ${date(b.end_on)}, verified_on = ${date(b.verified_on)}, notes = ${str(b.notes, 2000)} where id = ${b.id}`;
    return b.id;
  }
  const [r] = await sql`insert into intel_representation (player_id, agent_id, agency_id, scope, start_on, end_on, verified_on, notes)
    values (${pid}, ${agent}, ${agency}, ${str(b.scope, 200)}, ${date(b.start_on)}, ${date(b.end_on)}, ${date(b.verified_on)}, ${str(b.notes, 2000)}) returning id`;
  return r.id;
}

// ---- Services and opportunities ----
export const STAGES = ['enquiry', 'qualified', 'proposal', 'negotiation', 'won', 'lost'];
export async function listOpportunities(o = {}) {
  return sql`select o.*, t.name team, a.name agency, p.name player, b.name buyer, b.role buyer_role, u.name user_name, u.role user_role
    from intel_opportunities o left join intel_teams t on t.id = o.team_id left join intel_agencies a on a.id = o.agency_id
    left join intel_players p on p.id = o.player_id left join intel_contacts b on b.id = o.buyer_contact_id left join intel_contacts u on u.id = o.user_contact_id
    where (${int(o.team_id)}::int is null or o.team_id = ${int(o.team_id)}) and (${uuid(o.agency_id)}::uuid is null or o.agency_id = ${uuid(o.agency_id)})
      and (${int(o.player_id)}::int is null or o.player_id = ${int(o.player_id)})
      and (${o.open ? 1 : 0} = 0 or o.stage not in ('won', 'lost'))
    order by o.due_on nulls last, o.updated_at desc limit 300`;
}
export async function saveOpportunity(b) {
  if (!str(b.service, 80)) throw new Error('Choose a service');
  if (!int(b.team_id) && !uuid(b.agency_id) && !int(b.player_id)) throw new Error('Link a club, agency or player');
  const v = [str(b.service, 80), str(b.title, 160), int(b.team_id), uuid(b.agency_id), int(b.player_id), uuid(b.buyer_contact_id), uuid(b.user_contact_id),
    str(b.need, 2000), STAGES.includes(b.stage) ? b.stage : 'enquiry', numv(b.quoted_price), (str(b.currency, 3) || 'GBP').toUpperCase(),
    ['one-off', 'monthly', 'quarterly', 'annual'].includes(b.frequency) ? b.frequency : null, str(b.owner, 60), str(b.next_action, 300),
    date(b.due_on), date(b.renewal_on), str(b.notes, 4000)];
  if (uuid(b.id)) {
    await sql`update intel_opportunities set service = ${v[0]}, title = ${v[1]}, team_id = ${v[2]}, agency_id = ${v[3]}, player_id = ${v[4]},
      buyer_contact_id = ${v[5]}, user_contact_id = ${v[6]}, need = ${v[7]}, stage = ${v[8]}, quoted_price = ${v[9]}, currency = ${v[10]},
      frequency = ${v[11]}, owner = ${v[12]}, next_action = ${v[13]}, due_on = ${v[14]}, renewal_on = ${v[15]}, notes = ${v[16]}, updated_at = now() where id = ${b.id}`;
    return b.id;
  }
  const [r] = await sql`insert into intel_opportunities (service, title, team_id, agency_id, player_id, buyer_contact_id, user_contact_id, need, stage,
      quoted_price, currency, frequency, owner, next_action, due_on, renewal_on, notes)
    values (${v[0]}, ${v[1]}, ${v[2]}, ${v[3]}, ${v[4]}, ${v[5]}, ${v[6]}, ${v[7]}, ${v[8]}, ${v[9]}, ${v[10]}, ${v[11]}, ${v[12]}, ${v[13]},
      ${v[14]}, ${v[15]}, ${v[16]}) returning id`;
  return r.id;
}

// ---- Previous approaches (duplicate warning) ----
export async function previousApproaches({ team_id, player_id, service, days = 180 }) {
  return sql`select i.at, i.type, i.summary, i.by, i.service, c.name contact, p.name player from intel_interactions i
    left join intel_contacts c on c.id = i.contact_id left join intel_players p on p.id = i.player_id
    where i.team_id = ${int(team_id)} and i.at >= current_date - ${int(days, 180)}::int
      and ((${int(player_id)}::int is not null and i.player_id = ${int(player_id)}) or (${str(service, 80)}::text is not null and i.service = ${str(service, 80)}))
    order by i.at desc limit 10`;
}

// ---- Outreach ----
function rank(role, service) {
  const list = ROLE_PRIORITY[service] || ROLE_PRIORITY.default;
  const r = String(role || '').toLowerCase();
  const i = list.findIndex((x) => r.includes(x));
  return i === -1 ? 99 : i;
}
export async function buildOutreach(o) {
  const countries = (Array.isArray(o.countries) ? o.countries : []).map((x) => String(x).toLowerCase()).filter(Boolean);
  const leagues = (Array.isArray(o.league_ids) ? o.league_ids : []).map((x) => int(x)).filter(Boolean);
  const service = str(o.service, 80) || 'Player placement';
  const target = Math.min(int(o.target, 30), 300);
  const pid = int(o.player_id);
  const clubs = await sql`select distinct on (t.id) t.id, t.name, l.name league, l.country, cm.relationship, cm.needs
    from intel_teams t join intel_team_seasons ts on ts.team_id = t.id
    join intel_leagues l on l.id = ts.league_id and l.tracked and ts.season_id = coalesce(l.data_season_id, l.current_season_id)
    left join intel_club_meta cm on cm.team_id = t.id
    where (${countries.length}::int = 0 or lower(l.country) = any(${countries})) and (${leagues.length}::int = 0 or l.id = any(${leagues}))
    order by t.id, (l.sub_type = 'domestic') desc`;
  const ids = clubs.map((c) => c.id);
  const contacts = ids.length ? await sql`select c.id, c.name, c.role, c.team_id, c.email, c.phone, c.preferred_channel, c.last_verified, c.opt_out, c.email_quality,
      exists (select 1 from intel_club_leads l where l.contact_id = c.id and (${o.side || null}::text is null or l.side = ${o.side || null})) is_lead
    from intel_contacts c where c.team_id = any(${ids}) and coalesce(c.kind, 'club') = 'club'` : [];
  const sent = ids.length ? await sql`select team_id, max(sent_on) at, (array_agg(sent_by order by sent_on desc))[1] by from intel_outreach
    where team_id = any(${ids}) and sent_on >= current_date - 180 and (${o.side || null}::text is null or side = ${o.side || null}) group by team_id` : [];
  const sentBy = Object.fromEntries(sent.map((r) => [r.team_id, r]));
  const recent = ids.length ? await sql`select i.team_id, max(i.at) at, (array_agg(i.by order by i.at desc))[1] by, (array_agg(i.type order by i.at desc))[1] type
    from intel_interactions i where i.team_id = any(${ids}) and i.at >= current_date - 180
      and ((${pid}::int is not null and i.player_id = ${pid}) or i.service = ${service}) group by i.team_id` : [];
  const inCampaign = ids.length ? await sql`select r.team_id, cp.name, r.status from intel_campaign_recipients r join intel_campaigns cp on cp.id = r.campaign_id
    where r.team_id = any(${ids}) and r.status in ('approved', 'sent') and ((${pid}::int is not null and cp.player_id = ${pid}) or cp.service = ${service})` : [];
  const byTeam = {}; contacts.forEach((c) => { (byTeam[c.team_id] = byTeam[c.team_id] || []).push(c); });
  const rec = Object.fromEntries(recent.map((r) => [r.team_id, r]));
  const camp = Object.fromEntries(inCampaign.map((r) => [r.team_id, r]));
  const yearAgo = new Date(Date.now() - 365 * 864e5).toISOString().slice(0, 10);
  const rows = clubs.map((club) => {
    const q = { Verified: 0, Guessed: 1, 'General inbox': 3 };
    const list = (byTeam[club.id] || []).slice().sort((a, b) => (b.is_lead - a.is_lead) || ((q[a.email_quality] ?? 2) - (q[b.email_quality] ?? 2)) || (rank(a.role, service) - rank(b.role, service)));
    const usable = list.filter((c) => !c.opt_out);
    const pick = usable[0] || null;
    let status = 'proposed', reason = '';
    if (!list.length) { status = 'no contact'; reason = 'No contact recorded: assign someone to find one.'; }
    else if (!pick) { status = 'held'; reason = 'Every contact at this club has opted out.'; }
    else if (!pick.email && !pick.phone) { status = 'held'; reason = 'No work email or phone recorded.'; }
    else if (pick.email_quality === 'Guessed') { reason = 'Guessed email (unverified): expect some bounces.'; }
    else if (pick.email_quality === 'Old' || pick.email_quality === 'Unchecked') { status = 'held'; reason = 'Email is old or unchecked: verify before sending.'; }
    else if (pick.email_quality === 'General inbox') { reason = 'General club inbox only: no named contact yet.'; }
    else if (!pick.email_quality && (!pick.last_verified || new Date(pick.last_verified).toISOString().slice(0, 10) < yearAgo)) { status = 'held'; reason = 'Contact not verified in the last 12 months.'; }
    if (sentBy[club.id]) { status = 'duplicate'; reason = `Outreach already sent on ${String(sentBy[club.id].at).slice(0, 10)} by ${sentBy[club.id].by || 'someone'}.`; }
    if (rec[club.id]) { status = 'duplicate'; reason = `Already approached on ${String(rec[club.id].at).slice(0, 10)} by ${rec[club.id].by || 'someone'} (${rec[club.id].type || 'contact'}).`; }
    if (camp[club.id]) { status = 'duplicate'; reason = `Already in outreach "${camp[club.id].name}" (${camp[club.id].status}).`; }
    return { team_id: club.id, club: club.name, league: club.league, country: club.country, relationship: club.relationship, needs: club.needs,
      contact_id: pick && pick.id, contact: pick && pick.name, role: pick && pick.role, channel: pick && (pick.preferred_channel || (pick.email ? 'Email' : pick.phone ? 'Phone' : null)),
      email: pick && pick.email, email_quality: pick && pick.email_quality, lead: !!(pick && pick.is_lead), phone: pick && pick.phone, last_verified: pick && pick.last_verified, status, reason };
  });
  const order = { proposed: 0, held: 1, 'no contact': 2, duplicate: 3 };
  rows.sort((a, b) => (order[a.status] - order[b.status]) || ((b.relationship && b.relationship !== 'none') - (a.relationship && a.relationship !== 'none')) || a.club.localeCompare(b.club));
  const proposed = rows.filter((r) => r.status === 'proposed').slice(0, target);
  return { service, target, clubs_considered: rows.length, proposed, held: rows.filter((r) => r.status === 'held'),
    no_contact: rows.filter((r) => r.status === 'no contact').slice(0, 100), duplicates: rows.filter((r) => r.status === 'duplicate') };
}
export async function saveCampaign(b) {
  if (!str(b.name, 160)) throw new Error('Name the outreach list');
  const [c] = await sql`insert into intel_campaigns (name, service, player_id, countries, league_ids, target, draft_subject, draft_body, created_by)
    values (${str(b.name, 160)}, ${str(b.service, 80)}, ${int(b.player_id)}, ${(b.countries || []).map(String).slice(0, 40)},
      ${(b.league_ids || []).map((x) => int(x)).filter(Boolean).slice(0, 200)}, ${int(b.target)}, ${str(b.draft_subject, 300)}, ${str(b.draft_body, 8000)},
      ${str(b.by, 60)}) returning id`;
  const recips = (Array.isArray(b.recipients) ? b.recipients : []).slice(0, 500).map((r) => ({ campaign_id: c.id, team_id: int(r.team_id),
    contact_id: uuid(r.contact_id), status: ['proposed', 'held', 'no contact', 'duplicate'].includes(r.status) ? r.status : 'proposed', reason: str(r.reason, 300) }))
    .filter((r) => r.team_id);
  if (recips.length) {
    await sql`insert into intel_campaign_recipients (campaign_id, team_id, contact_id, status, reason)
      select * from json_to_recordset(${JSON.stringify(recips)}::json) as x(campaign_id uuid, team_id int, contact_id uuid, status text, reason text)
      on conflict do nothing`;
  }
  return c.id;
}
export async function listCampaigns() {
  return sql`select c.*, p.name player, (select count(*)::int from intel_campaign_recipients r where r.campaign_id = c.id) recipients,
      (select count(*)::int from intel_campaign_recipients r where r.campaign_id = c.id and r.status = 'sent') sent,
      (select count(*)::int from intel_campaign_recipients r where r.campaign_id = c.id and r.outcome is not null) replies
    from intel_campaigns c left join intel_players p on p.id = c.player_id order by c.created_at desc limit 100`;
}
export async function getCampaign(id) {
  const [c] = await sql`select c.*, p.name player from intel_campaigns c left join intel_players p on p.id = c.player_id where c.id = ${id}`;
  if (!c) throw new Error('Outreach list not found');
  const recipients = await sql`select r.*, t.name club, k.name contact, k.role, k.email, k.phone, k.preferred_channel
    from intel_campaign_recipients r join intel_teams t on t.id = r.team_id left join intel_contacts k on k.id = r.contact_id
    where r.campaign_id = ${id} order by r.status, t.name`;
  return { campaign: c, recipients };
}
export async function updateRecipient(b) {
  const cid = uuid(b.campaign_id), tid = int(b.team_id);
  if (!cid || !tid) throw new Error('campaign_id and team_id are required');
  const st = ['proposed', 'approved', 'held', 'sent', 'replied', 'declined', 'removed', 'no contact', 'duplicate'].includes(b.status) ? b.status : 'proposed';
  const [before] = await sql`select r.status, r.contact_id, c.name, c.service, c.player_id from intel_campaign_recipients r join intel_campaigns c on c.id = r.campaign_id
    where r.campaign_id = ${cid} and r.team_id = ${tid}`;
  if (!before) throw new Error('Recipient not found');
  await sql`update intel_campaign_recipients set status = ${st}, outcome = ${str(b.outcome, 2000)}, follow_up_by = ${str(b.follow_up_by, 60)},
    follow_up_on = ${date(b.follow_up_on)}, updated_at = now() where campaign_id = ${cid} and team_id = ${tid}`;
  if ((st === 'sent' && before.status !== 'sent') || (st === 'replied' && str(b.outcome, 2000))) {
    await sql`insert into intel_interactions (contact_id, team_id, player_id, type, summary, by, service, next_action, due_on, owner)
      values (${before.contact_id}, ${tid}, ${before.player_id}, ${st === 'sent' ? str(b.channel, 40) || 'Email' : 'Reply'},
        ${st === 'sent' ? 'Outreach sent: ' + before.name : 'Reply to outreach "' + before.name + '": ' + str(b.outcome, 2000)},
        ${str(b.by, 60)}, ${before.service}, ${str(b.next_action, 300)}, ${date(b.follow_up_on)}, ${str(b.follow_up_by, 60)})`;
  }
  return true;
}
