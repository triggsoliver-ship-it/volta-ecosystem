// Volta connector for Claude (MCP over streamable HTTP, stateless JSON responses).
// Read tools over the Volta database plus three save tools (snapshot, report, note) that only run when the user has confirmed.
// Access: https://voltasports.co.uk/mcp/<personal access code> (same code and access level as the app), or the admin key in VOLTA_MCP_KEY.
import { sql } from './_db.js';
import { ensureIntel, POSITIONS, resolvePosition } from './_intel_db.js';
import * as Q from './_intel_q.js';
import * as A from './_intel_auth.js';
import * as C from './_intel_crm.js';
import * as V from './_intel_pro.js';
import { HELP, guide } from './_intel_guide.js';
import { AsyncLocalStorage } from 'node:async_hooks';
const ctx = new AsyncLocalStorage();
const cur = () => ctx.getStore() || { role: 'viewer', name: null, id: null };

const SERVER = { name: 'volta-intelligence', version: '1.3.0' };
const INSTRUCTIONS = `Volta Intelligence: Volta's own football database (players, clubs, decision-makers, briefs, Comparisonator snapshots, reports).
Start from this database. Every answer must name its source, the refresh or snapshot date and the comparison group (positions, basis, age band, pool size).
If data is missing, say so; never fill gaps. Estimated values are not asking prices. Treat snapshots with different settings as different searches, not a trend.
Snapshots older than 30 days are stale: say so and suggest re-running the Comparisonator search before figures go to a client.
Only call save_snapshot, save_report, save_note or add_or_update_player after the user has explicitly confirmed in the chat (for example "save it"), and pass who confirmed.
Never send anything outside Volta: messages to clubs or agents stay as drafts for a person to send.
Reports: always call report_guide first and build the report with build_report so every report has the same Volta branding; never design your own layout. Show the draft text to the user and build only after they confirm.
If the user seems unsure what to ask, call volta_help and show them the list.`;

const int0 = (v) => { const n = parseInt(v, 10); return Number.isFinite(n) ? n : null; };
async function smGet(path, params = {}) {
  const token = process.env.SPORTMONKS_API_TOKEN;
  if (!token) throw new Error('Sportmonks token not set');
  const u = new URL('https://api.sportmonks.com/v3/football' + path);
  for (const [k, v] of Object.entries(params)) u.searchParams.set(k, v);
  const r = await fetch(u, { headers: { Authorization: token, Accept: 'application/json' } });
  if (r.status === 404) return { data: [] };
  if (!r.ok) throw new Error('Sportmonks ' + r.status);
  return r.json();
}
const S = (props, req = []) => ({ type: 'object', properties: props, required: req, additionalProperties: false });
const str = (d) => ({ type: 'string', description: d });
const num = (d) => ({ type: 'number', description: d });
const bool = (d) => ({ type: 'boolean', description: d });
const arr = (d, items = { type: 'string' }) => ({ type: 'array', items, description: d });
const POS_HELP = 'Position in football terms, e.g. striker, ST, CF, left winger, LW, CM, CB, LB, RB, DM, AM, GK, or a group (Attacker, Midfielder, Defender, Goalkeeper).';
const CONFIRM = { user_confirmed: bool('True only if the user explicitly confirmed saving in the chat.'), confirmed_by: str('Name of the person who confirmed.') };

const TOOLS = [
  { name: 'search_players', description: 'Search players across the leagues Volta tracks by position (primary, or including Volta-checked secondary positions), estimated value range, league, country, age, foot, minutes and contract. Returns value source and date for each player and the total match count.',
    inputSchema: S({ position: str(POS_HELP), include_secondary: bool('Include players whose secondary positions match.'), value_max: num('Maximum estimated value in the given currency.'),
      value_min: num('Minimum estimated value.'), currency: str('EUR (default), GBP or USD.'), include_unknown: bool('Also return players with no known value, flagged as value unknown.'),
      value_source: str('One valuation source to use: "TM Value", "COMPA Value", "Volta estimate" or "any" (latest from any source, default).'),
      league: str('League name (optional).'), country: str('Competition country (optional).'), age_min: num('Minimum age.'), age_max: num('Maximum age.'),
      foot: str('Left, Right or Both.'), min_minutes: num('Minimum league minutes this season.'), contract_months: num('Contract ends within this many months (Volta-verified contracts only).'),
      name: str('Player or club name search.'), sort: str('rating (players with 450+ league minutes ranked first), minutes, goals, assists, ga90, age, value, value_desc'), limit: num('Max rows (default 25, max 100).') }) },
  { name: 'get_player', description: 'Full player dossier: profile, positions, foot, current season stats, Volta details (contract, availability, agent, suitability, target clubs), valuations by source and date, Comparisonator snapshots with metrics, reports, open briefs that fit, and communication history.',
    inputSchema: S({ player: str('Player name or Volta/Sportmonks player id.') }, ['player']) },
  { name: 'snapshot_history', description: 'Dated Comparisonator snapshots for a player, grouped by identical settings (target league, season, comparison club, positions, basis, age band) so trends compare like with like. Optionally one metric.',
    inputSchema: S({ player: str('Player name or id.'), metric: str('Metric name, e.g. "Ground duels won" or "High accelerations".'), target_league: str('Filter to one target league.') }, ['player']) },
  { name: 'stale_snapshots', description: 'Players whose latest Comparisonator snapshot is older than N days (default 30), with owner.', inputSchema: S({ days: num('Age in days (default 30).') }) },
  { name: 'get_club', description: 'Club profile: league and country, squad by position with ages and minutes, Volta relationship, needs and budget notes, recruitment briefs, decision-makers, communication history and recent transfers.',
    inputSchema: S({ club: str('Club name or id.') }, ['club']) },
  { name: 'find_contacts', description: 'Find decision-makers (sporting director, head of recruitment, chief scout and so on) by club, role or name, with contact details, last verified date and last communication.',
    inputSchema: S({ club: str('Club name.'), role: str('Role or job title text.'), name: str('Person name.'), side: str('Intelligence or Management, to show that side\'s contacts first.'),
      email_quality: str('Verified, Guessed, Old, General inbox or No email.') }) },
  { name: 'communication_history', description: 'Logged calls, messages, emails and notes filtered by player, club and/or contact. Use to check whether something was already sent or discussed.',
    inputSchema: S({ player: str('Player name or id.'), club: str('Club name or id.'), contact: str('Contact name.') }) },
  { name: 'list_briefs', description: 'Club recruitment briefs (open by default) filtered by position, foot and fee ceiling, with source (confirmed, reported or inferred), deadline and named recipient.',
    inputSchema: S({ position: str(POS_HELP), foot: str('Left or Right.'), fee_max: num('Only briefs with a fee cap at or under this amount.'), currency: str('Currency of fee_max (default EUR).'), status: str('open (default), all, filled, closed...') }) },
  { name: 'find_players_for_brief', description: 'Candidates for a brief, each with essential checks met, failed or unknown and the next action (review, ask for the fee, outside brief and why).',
    inputSchema: S({ brief_id: str('Brief id from list_briefs or get_club.') }, ['brief_id']) },
  { name: 'find_clubs_for_player', description: 'Open briefs that fit a player (confirmed needs first), with the check results for each.', inputSchema: S({ player: str('Player name or id.') }, ['player']) },
  { name: 'league_coverage', description: 'Which leagues lack a data type (e.g. physical tracking, xG) by provider and date checked, plus the leagues and seasons loaded from Sportmonks.',
    inputSchema: S({ data_type: str('e.g. physical, xG, events'), league: str('League name filter.') }) },
  { name: 'metric_dictionary', description: 'The agreed list of metric names, units, providers and definitions, and the position names with their football aliases.', inputSchema: S({}) },
  { name: 'get_agency', description: 'Agency profile: agents, represented players (club, league, position), markets, opportunities and communication.',
    inputSchema: S({ agency: str('Agency name.') }, ['agency']) },
  { name: 'list_opportunities', description: 'Service opportunities (sales pipeline) with buyer and day-to-day user, stage, quoted price, next action and renewal date.',
    inputSchema: S({ open_only: bool('Only open opportunities (default true).'), club: str('Club name filter.'), agency: str('Agency name filter.') }) },
  { name: 'build_outreach_list', description: 'Propose an outreach list for a service across territories and leagues: one contact per club chosen by purpose, with duplicates, earlier approaches, opt-outs and unverified contacts held back. Read-only: nothing is sent.',
    inputSchema: S({ service: str('Service, e.g. Player placement, Recruitment analysis, Squad planning.'), countries: arr('Competition countries.'), leagues: arr('League names.'),
      target: num('Number of clubs wanted.'), player: str('Player being offered, if any (used for the duplicate check).'), side: str('Intelligence (reports, subscriptions) or Management (recruitment mandates).') }, ['service']) },
  { name: 'save_snapshot', description: 'Save a Comparisonator search result as a new dated snapshot (never overwrites). Only after the user confirms. Include settings and every metric with unit, rank and pool size.',
    inputSchema: S({ ...CONFIRM, player: str('Player name or id.'), comparisonator_player_id: str('Id from the Comparisonator profile URL.'), captured_on: str('YYYY-MM-DD (default today).'),
      matches: num('Player matches at capture.'), minutes: num('Player minutes at capture.'), target_league: str('League used for the comparison.'), season: str('Season, e.g. 2026/2027.'),
      comparison_club: str('Club whose squad was the comparison group, if any.'), positions: arr('Positions ticked, e.g. ["CF","LW","RW"].'), basis: str('AVG/90, per match or total.'),
      age_min: num('Minimum age in the search.'), age_max: num('Maximum age in the search.'), pool_size: num('Players in the comparison group.'), tm_value_eur: num('TM Value shown beside the player, in euros.'),
      coverage_flags: arr('Missing data types in the target league, e.g. ["no physical data"].'), method: str('Claude draft, Entered by hand, Card export or Downloaded report.'),
      file_url: str('Link to a downloaded report, if any.'), notes: str('Caveats.'),
      metrics: arr('Metrics', { type: 'object', properties: { metric: { type: 'string' }, unit: { type: 'string' }, value: { type: 'number' }, rank: { type: 'number' }, pool: { type: 'number' } }, required: ['metric', 'value'] }) },
      ['user_confirmed', 'confirmed_by', 'player', 'positions', 'basis', 'metrics']) },
  { name: 'save_report', description: 'Save a report Claude produced (league comparison, club fit, MCO pathway...) as a report record linked to its players, clubs, leagues and snapshots. A new version keeps the old one. Only after the user confirms.',
    inputSchema: S({ ...CONFIRM, title: str('Report title.'), type: str('e.g. League comparison, Club fit, MCO pathway, Player dossier.'), players: arr('Player names or ids.'),
      clubs: arr('Club names or ids.'), leagues: arr('League names.'), snapshot_ids: arr('Snapshot ids the report relies on.'), file_url: str('Link to the Word/PDF/Claude doc.'),
      summary: str('Short summary or the report text.'), reviewed_by: str('Who checked it.'), share_with: str('Who may receive it.'), previous_report_id: str('Id of the version this replaces.') },
      ['user_confirmed', 'confirmed_by', 'title']) },
  { name: 'add_or_update_player', description: 'Add a player Volta follows who is not in the database yet (looked up on Sportmonks by id, or entered by hand when Sportmonks has no record), or update Volta details (contract, agent, availability, Comparisonator id) for a player already there, and optionally put him on a Volta list. Only after the user confirms. Without sportmonks_id or manual=true it only returns Sportmonks matches to choose from.',
    inputSchema: S({ ...CONFIRM, name: str('Player name.'), sportmonks_id: num('Sportmonks player id, when known.'), manual: bool('True to add by hand when Sportmonks has no record.'),
      dob: str('Date of birth YYYY-MM-DD (or YYYY when only the year is known).'), nationality: str('Nationality.'), height: num('Height in cm.'), position: str('Main position in football terms.'),
      foot: str('Left, Right or Both.'), club_name: str('Current club as shown in the source, or "Without Club".'), comparisonator_player_id: str('Id from the Comparisonator profile URL.'),
      contract_until: str('Contract end, YYYY-MM-DD or YYYY-MM.'), contract_source: str('Where the contract date came from: Agent, Club, Comparisonator, Transfermarkt...'), agent_name: str('Agent or agency.'), availability: str('e.g. Free agent, Loan, Transfer.'),
      list: str('Volta list to add him to, e.g. "Our Players".'), note: str('Short note, e.g. where the details came from.') }, ['user_confirmed', 'confirmed_by', 'name']) },
  { name: 'volta_help', description: 'Plain-English list of what Yela, Ekow and Oli can ask Volta in Claude. Use when someone asks what Volta can do or how to use it.', inputSchema: S({}) },
  { name: 'report_guide', description: 'The Volta report recipe for a report type: which tools to call, the page plan, the branded content format and the house writing rules. Always call before build_report.',
    inputSchema: S({ type: str('pre_match, club_review (also monthly review), player_profile, league_comparison or custom.') }, ['type']) },
  { name: 'build_report', description: 'Create a branded Volta report (same look every time) from structured content and return its private link (voltasports.co.uk/r/...) with a Download PDF button. Also files it in Volta reports and links it to a deliverable. Only after the user confirms the draft.',
    inputSchema: S({ ...CONFIRM, type: str('pre_match, club_review, player_profile, league_comparison or custom.'), content: { type: 'object', description: 'Report content in the format given by report_guide.' },
      team: str('Main club the report is about or for.'), player: str('Main player, for player reports.'), deliverable_id: str('Deliverable id from reports_due, if this fulfils one.'),
      previous_id: str('Document id of the version this replaces.'), summary: str('One-paragraph summary for the Volta reports list.') }, ['user_confirmed', 'confirmed_by', 'type', 'content']) },
  { name: 'save_team_snapshot', description: 'Save a Comparisonator team search (team-level metrics with ranks) as a dated snapshot, so club trends can be shown over time. Only after the user confirms.',
    inputSchema: S({ ...CONFIRM, team: str('Club name.'), comparisonator_team_id: str('Id from the Comparisonator team URL, if known.'), captured_on: str('YYYY-MM-DD (default today).'),
      season: str('e.g. 2026/2027.'), competition: str('e.g. National League South.'), benchmark: str('Comparison group, e.g. "National League North & South, 48 teams".'),
      pool_size: num('Teams in the comparison group.'), basis: str('e.g. AVG per match.'), matches: num('Matches in the sample, if shown.'), notes: str('Caveats.'),
      metrics: arr('Metrics', { type: 'object', properties: { metric: { type: 'string' }, category: { type: 'string' }, unit: { type: 'string' }, value: { type: 'number' }, rank: { type: 'number' }, pool: { type: 'number' } }, required: ['metric', 'value'] }) },
      ['user_confirmed', 'confirmed_by', 'team', 'metrics']) },
  { name: 'team_history', description: 'Saved Comparisonator team snapshots for a club, grouped by identical settings so trends compare like with like. Optionally one metric.',
    inputSchema: S({ team: str('Club name.'), metric: str('Metric name filter, e.g. "shot conversion".') }, ['team']) },
  { name: 'next_fixtures', description: "A club's upcoming fixtures from Sportmonks (opponent, date and time in UTC, venue, competition, home or away). Works for clubs outside Volta's tracked leagues too.",
    inputSchema: S({ club: str('Club name.'), sm_team_id: num('Sportmonks club id if the name matched more than one club.'), days: num('Days ahead (default 21, max 90).') }, ['club']) },
  { name: 'save_subscription', description: 'Add or update a club subscription: weekly pre-match reports, monthly reviews, one-off or free sample, with price and contact. Only after the user confirms.',
    inputSchema: S({ ...CONFIRM, club: str('Club name.'), sm_team_id: num('Sportmonks club id if the name matched more than one club.'), frequency: str('weekly_prematch, monthly_review, one_off or sample.'),
      service: str('Service name (optional).'), price: num('Price per report.'), currency: str('GBP (default), EUR or USD.'), status: str('active, sample, trial, paused or ended.'),
      start_on: str('YYYY-MM-DD.'), end_on: str('YYYY-MM-DD.'), contact_name: str('Club contact.'), contact_email: str('Club contact email.'), notes: str('Notes.'), id: str('Subscription id, to update one.') },
      ['user_confirmed', 'confirmed_by']) },
  { name: 'list_subscriptions', description: 'Club subscriptions with price, status, reports sent and next due date.', inputSchema: S({ club: str('Club filter.'), all: bool('Include paused and ended.') }) },
  { name: 'reports_due', description: 'Reports due in the next N days for subscribed clubs (refreshes the schedule from fixtures first): club, report type, opponent, match time, due date, status, link if drafted.',
    inputSchema: S({ days: num('Days ahead (default 14).'), club: str('Club filter.'), include_sent: bool('Include sent reports.') }) },
  { name: 'update_report_status', description: 'Mark a due report as in progress, sent or skipped, or attach a built report to it. Only after the user confirms.',
    inputSchema: S({ ...CONFIRM, id: str('Deliverable id from reports_due.'), status: str('in_progress, sent or skipped.'), sent_on: str('YYYY-MM-DD.'), document_id: str('Document id from build_report.'), notes: str('Notes.') }, ['user_confirmed', 'confirmed_by', 'id']) },
  { name: 'rank_players', description: 'Rank players per 90 minutes (or season average for rating and pass %) on a Sportmonks stat, within a position, league or country, with a minimum-minutes filter. Metrics: goals, assists, goals_assists, key_passes, tackles, interceptions, duels_won, dribbles, xg, shots, shots_on_target, rating, pass_pct.',
    inputSchema: S({ metric: str('Metric to rank on.'), position: str(POS_HELP), league: str('League name.'), country: str('Country.'), age_min: num('Minimum age.'), age_max: num('Maximum age.'),
      min_minutes: num('Minimum league minutes (default 450).'), limit: num('Rows (default 25, max 100).') }, ['metric']) },
  { name: 'save_value', description: 'Save a player value Volta has been told or has estimated, with its source (e.g. Agent, Club, Volta estimate, Transfermarkt, Comparisonator TM Value, Last fee paid), date and who added it. Values are never overwritten; each one is kept with its date. Only after the user confirms.',
    inputSchema: S({ ...CONFIRM, player: str('Player name or id.'), amount: num('Value.'), currency: str('EUR (default), GBP or USD.'), source: str('Where the value came from: Agent, Club, Volta estimate, Transfermarkt, Comparisonator TM Value, Last fee paid...'),
      low: num('Low end of a range, optional.'), high: num('High end of a range, optional.'), effective_on: str('Date the value applies (YYYY-MM-DD, default today).'), rationale: str('Who said it / why, in a sentence.') },
      ['user_confirmed', 'confirmed_by', 'player', 'amount', 'source']) },
  { name: 'import_contacts', description: 'Load club contacts (decision-makers) from an Apollo export or a hand-made spreadsheet the user has shared in the chat. Accepts Apollo column names as they are (First Name, Last Name, Title, Company, Email, Phone, Person Linkedin Url, Country). Skips duplicates by email or name+club and links each contact to its Volta club where the name matches. Only after the user confirms.',
    inputSchema: S({ ...CONFIRM, rows: arr('Rows as objects keyed by the sheet column names.', { type: 'object' }), source: str('Where the list came from: Apollo, Hand-made, Club website...'), side: str('Intelligence (reports, subscriptions) or Management (recruitment mandates).') }, ['user_confirmed', 'confirmed_by', 'rows']) },
  { name: 'save_note', description: 'Save a note or conversation log entry against a player, club and/or contact. Only after the user confirms.',
    inputSchema: S({ ...CONFIRM, summary: str('What was said or agreed.'), type: str('Note, Call, WhatsApp, Email, Meeting, Report sent...'), player: str('Player name or id.'),
      club: str('Club name or id.'), contact: str('Contact name.'), date: str('YYYY-MM-DD (default today).'), side: str('Intelligence (reports, subscriptions) or Management (recruitment mandates).') }, ['user_confirmed', 'confirmed_by', 'summary']) },
  { name: 'set_lead_contact', description: 'Make a contact the lead for a club on one side (Intelligence or Management). One lead per club per side. Only after the user confirms.',
    inputSchema: S({ ...CONFIRM, club: str('Club name.'), contact: str('Contact name, email or id.'), side: str('Intelligence (reports, subscriptions) or Management (recruitment mandates).') }, ['user_confirmed', 'confirmed_by', 'club', 'contact', 'side']) },
  { name: 'save_mandate', description: 'Create or update a recruitment mandate (Volta Management): club, role, who can authorise it, status (Prospect, In conversation, Brief qualified, Mandate requested, Mandate signed, Filled, Closed), scope, fee terms and dates. Dates for requested, signed and closed fill in automatically when the status moves. Only after the user confirms.',
    inputSchema: S({ ...CONFIRM, id: str('Mandate id, to update one.'), club: str('Club name (new mandate).'), role: str('Role profile, e.g. "Left-footed centre back, aerial and quick".'), position: str('Position.'),
      authoriser: str('Person who can authorise the mandate (contact name or email).'), status: str('Prospect, In conversation, Brief qualified, Mandate requested, Mandate signed, Filled or Closed.'),
      scope: str('Scope, e.g. "Exclusive, UK and Europe, summer window".'), exclusive: bool('Exclusive mandate?'), fee_terms: str('Fee terms in words.'), retainer: num('Retainer amount, if any.'),
      success_fee: str('Success fee, e.g. "10% of transfer fee" or "£25k".'), currency: str('GBP, EUR, USD, AED, SAR.'), requested_on: str('YYYY-MM-DD.'), signed_on: str('YYYY-MM-DD.'),
      expires_on: str('YYYY-MM-DD.'), closed_on: str('YYYY-MM-DD.'), outcome: str('Outcome when filled or closed.'), owner: str('Volta owner.'), next_action: str('Next action.'), due_on: str('Next action due, YYYY-MM-DD.'), notes: str('Notes (added, not replaced).') },
      ['user_confirmed', 'confirmed_by']) },
  { name: 'list_mandates', description: 'Recruitment mandates with status, authoriser, fee terms, dates, linked brief (priorities, deal type, fee and wage ranges, deadline) and outreach count. Open ones by default.',
    inputSchema: S({ club: str('Club filter.'), status: str('Status filter.'), all: bool('Include Filled and Closed.') }) },
  { name: 'save_brief', description: 'Create or update a club brief (what the club needs): position, role profile, priorities, loan or permanent, fee range, wage range with currency and period (week, month, year), deadline, and link it to a mandate. Works for any club, including ones outside Volta\'s tracked leagues. Only after the user confirms.',
    inputSchema: S({ ...CONFIRM, id: str('Brief id, to update one.'), club: str('Club name.'), position: str(POS_HELP), title: str('Short title.'), role_profile: str('Role profile in words.'),
      priorities: str('Priorities in order, e.g. "1 pace, 2 aerial, 3 left foot".'), deal_type: str('Loan, Permanent, or Loan or permanent.'), fee_min: num('Fee from.'), fee_max: num('Fee up to.'),
      fee_currency: str('Fee currency.'), wage_min: num('Wage from.'), wage_max: num('Wage up to.'), wage_currency: str('Wage currency.'), wage_period: str('week, month or year.'),
      deadline: str('YYYY-MM-DD.'), age_max: num('Maximum age.'), foot: str('Left, Right or Both.'), window: str('e.g. January 2027.'), mandate_id: str('Mandate id to link.'),
      status: str('draft, open, paused, filled, expired or closed.'), source: str('confirmed, reported or inferred.'), notes: str('Notes (added, not replaced).') }, ['user_confirmed', 'confirmed_by']) },
  { name: 'log_outreach', description: 'Record an email that a person has sent (Volta never sends): club, contact, date sent, subject line, opening angle, step (1 = first email, 2 = follow-up...). Sets the follow-up due date 4 working days later, logs it in communication history, and warns if the contact opted out or was approached before. Only after the user confirms.',
    inputSchema: S({ ...CONFIRM, club: str('Club name.'), contact: str('Contact name or email.'), email: str('Email address used, if different.'), sent_on: str('YYYY-MM-DD (default today).'),
      subject: str('Subject line.'), angle: str('Opening angle, e.g. "Weak aerial duels vs high crossing volume".'), step: num('1 first email, 2 first follow-up, 3 second follow-up.'),
      follow_up_due: str('Override follow-up date, YYYY-MM-DD.'), mandate_id: str('Mandate id, if linked.'), notes: str('Notes.'), side: str('Intelligence (reports, subscriptions) or Management (recruitment mandates).') }, ['user_confirmed', 'confirmed_by', 'club', 'subject']) },
  { name: 'update_outreach', description: 'Record a reply or opt-out on sent outreach: reply status (No reply, Replied, Interested, Not interested, Bounced, Call booked) and opt-out (marks the contact as do-not-contact). Find it by id or by club and contact. Only after the user confirms.',
    inputSchema: S({ ...CONFIRM, id: str('Outreach id.'), club: str('Club name.'), contact: str('Contact name.'), reply_status: str('No reply, Replied, Interested, Not interested, Bounced or Call booked.'),
      replied_on: str('YYYY-MM-DD.'), opt_out: bool('True if they asked not to be contacted.'), follow_up_due: str('New follow-up date.'), notes: str('Notes.') }, ['user_confirmed', 'confirmed_by']) },
  { name: 'outreach_log', description: 'Sent outreach with subject, angle, follow-up due and reply status. With due=true, lists follow-ups due today (or within N days), overdue first.',
    inputSchema: S({ due: bool('Only follow-ups due.'), days: num('With due: days ahead (default 0 = today). Otherwise: days back (default 90).'), club: str('Club filter.'), status: str('Reply status filter.'), side: str('Intelligence (reports, subscriptions) or Management (recruitment mandates).') }) },
  { name: 'link_contact_clubs', description: 'Link contacts that only have a club name to the matching Volta club (handles "Al-Ittihad" vs "Al Ittihad", FC/AFC and accents). Lists clubs still not in Volta.', inputSchema: S({}) },
];

async function lastRefresh() {
  const [r] = await sql`select max(synced_at) squads, (select max(at) from intel_sync_log where step = 'transfers') transfers from intel_team_seasons`;
  return r;
}
async function one(kind, ref) {
  const list = kind === 'player' ? await Q.findPlayer(ref) : await Q.findTeam(ref);
  if (!list.length) throw new Error(`No ${kind} found for "${ref}".`);
  const exact = list.filter((x) => String(x.name).toLowerCase() === String(ref).toLowerCase() || String(x.display_name || '').toLowerCase() === String(ref).toLowerCase());
  if (list.length > 1 && exact.length !== 1) return { ambiguous: list };
  return { id: (exact[0] || list[0]).id };
}
async function contactId(name) {
  if (!name) return null;
  const rows = await sql`select id from intel_contacts where lower(name) like ${'%' + String(name).toLowerCase() + '%'} limit 2`;
  if (rows.length !== 1) throw new Error(rows.length ? `More than one contact matches "${name}".` : `No contact found for "${name}".`);
  return rows[0].id;
}
const needConfirm = (a, action) => {
  if (action && !A.can(cur().role, action)) throw new Error('Not saved: your access level does not allow this.');
  if (cur().name && !a.confirmed_by) a.confirmed_by = cur().name;
  if (a.user_confirmed !== true || !a.confirmed_by) throw new Error('Not saved: ask the user to confirm in the chat first, then pass user_confirmed=true and confirmed_by.'); };

async function run(name, a) {
  const refreshed = await lastRefresh();
  const ev = (extra) => ({ source: 'Volta database (Sportmonks feed plus Volta records)', sportmonks_refreshed: refreshed.squads, ...extra });
  switch (name) {
    case 'search_players': {
      const o = { pos: a.position, scope: a.include_secondary ? 'all' : 'primary', value_max: a.value_max, value_min: a.value_min, currency: a.currency,
        include_unknown: a.include_unknown, value_source: a.value_source, country: a.country, age_min: a.age_min, age_max: a.age_max, foot: a.foot,
        min_minutes: a.min_minutes, contract_months: a.contract_months, q: a.name, sort: a.sort, limit: Math.min(a.limit || 25, 100) };
      if (a.league) { const [l] = await sql`select id from intel_leagues where tracked and lower(name) = ${String(a.league).toLowerCase()} order by id limit 1`; o.league = l ? l.id : -1; }
      const r = await Q.searchPlayers(o);
      const known = r.rows.filter((x) => x.value_eur != null), unknown = r.rows.filter((x) => x.value_eur == null);
      return { total_matches: r.total, returned: r.rows.length, position: r.position, scope: r.scope, value_filter: r.value_filter,
        players: known.map(slim), value_unknown: unknown.map(slim),
        evidence: ev({ valuations: 'Each player shows value_source and value_date. Estimated value is not an asking price.' }) };
    }
    case 'get_player': {
      const f = await one('player', a.player); if (f.ambiguous) return { ambiguous: f.ambiguous, note: 'Ask which player is meant.' };
      const id = f.id;
      const [p] = await sql`select p.*, extract(year from age(p.dob))::int age from intel_players p where id = ${id}`;
      const seasons = await sql`select ps.season_id, coalesce(l.data_season_name, l.season_name) season, l.name league, l.country, t.name team, ps.position, ps.apps, ps.starts,
          ps.minutes, ps.goals, ps.assists, round(ps.rating, 2) rating, ps.key_passes, ps.pass_pct, ps.tackles, ps.interceptions, ps.duels_won, ps.dribbles
        from intel_player_seasons ps left join intel_leagues l on l.id = ps.league_id left join intel_teams t on t.id = ps.team_id where ps.player_id = ${id} order by ps.season_id desc`;
      const [meta] = await sql`select * from intel_player_meta where player_id = ${id}`;
      const targets = meta && meta.target_club_ids && meta.target_club_ids.length ? await sql`select id, name from intel_teams where id = any(${meta.target_club_ids})` : [];
      const [vals, snaps, reps, clubs, log] = await Promise.all([Q.valuationsFor(id), Q.snapshotsFor(id, { limit: 20 }), Q.reportsFor({ player_id: id }), Q.findClubsForPlayer(id),
        sql`select i.at, i.type, i.summary, i.by, c.name contact, t.name club from intel_interactions i left join intel_contacts c on c.id = i.contact_id left join intel_teams t on t.id = i.team_id where i.player_id = ${id} order by i.at desc limit 15`]);
      return { player: { id: p.id, name: p.name, age: p.age, date_of_birth: p.dob, nationality: p.nationality, height_cm: p.height,
          primary_position: (meta && meta.primary_position) || p.detailed_position || null, broad_position: seasons[0] && seasons[0].position,
          other_positions: (meta && meta.other_positions) || [], foot: (meta && meta.foot_verified) || p.foot || 'unknown',
          foot_source: meta && meta.foot_verified ? 'Volta-verified' : p.foot ? 'Sportmonks' : null, comparisonator_id: meta && meta.comparisonator_id },
        seasons, volta: meta ? { contract_until: meta.contract_until, contract_source: meta.contract_source, contract_added_by: meta.contract_by, contract_added_on: meta.contract_on, availability: meta.availability, agent: meta.agent_name, agent_email: meta.agent_email,
          agent_phone: meta.agent_phone, suitability: meta.suitability, notes: meta.notes, target_clubs: targets, updated: meta.updated_at, updated_by: meta.updated_by } : null,
        valuations: vals.map((v) => ({ source: v.source, amount: Number(v.amount), currency: v.currency, amount_eur: Math.round(v.amount_eur), date: v.effective_on, by: v.by, rationale: v.rationale })),
        snapshots: snaps.map(slimSnap), reports: reps.map((r) => ({ id: r.id, title: r.title, type: r.type, version: r.version, date: r.created_at, file_url: r.file_url, out_of_date: r.out_of_date })),
        open_briefs_that_fit: clubs.open_briefs.map((b) => ({ id: b.id, club: b.team, position: b.position, fee_cap: b.fee_cap, currency: b.fee_currency, deadline: b.deadline, source: b.source, status: b.status, action: b.action })),
        communication: log, evidence: ev({ snapshots: 'Comparisonator snapshots as saved by Volta analysts; stale = older than 30 days.' }) };
    }
    case 'snapshot_history': {
      const f = await one('player', a.player); if (f.ambiguous) return { ambiguous: f.ambiguous };
      let snaps = await Q.snapshotsFor(f.id, { limit: 200 });
      if (a.target_league) snaps = snaps.filter((s) => String(s.target_league || '').toLowerCase().includes(String(a.target_league).toLowerCase()));
      const groups = {};
      for (const s of snaps.slice().reverse()) {
        const g = groups[s.settings_key] || (groups[s.settings_key] = { settings: settings(s), captures: [] });
        const metrics = a.metric ? s.metrics.filter((m) => m.metric.toLowerCase().includes(String(a.metric).toLowerCase())) : s.metrics;
        g.captures.push({ snapshot_id: s.id, captured_on: s.captured_on, stale: s.stale, matches: s.matches, minutes: s.minutes, tm_value_eur: s.tm_value_eur, metrics });
      }
      return { player_id: f.id, comparison_groups: Object.values(groups), note: 'Each group has identical settings. Do not treat different groups as a trend.', evidence: ev({}) };
    }
    case 'stale_snapshots': return { players: await Q.staleSnapshots(a.days || 30), evidence: ev({}) };
    case 'get_club': {
      const f = await one('club', a.club); if (f.ambiguous) return { ambiguous: f.ambiguous, note: 'Ask which club is meant.' };
      const id = f.id;
      const [team] = await sql`select t.id, t.name, l.name league, l.country, coalesce(l.data_season_name, l.season_name) season from intel_teams t
        left join intel_team_seasons ts on ts.team_id = t.id left join intel_leagues l on l.id = ts.league_id and ts.season_id = coalesce(l.data_season_id, l.current_season_id)
        where t.id = ${id} order by (l.sub_type = 'domestic') desc nulls last, l.id nulls last limit 1`;
      const [meta] = await sql`select relationship, level, budget_band, needs, typical_profile, notes, updated_at from intel_club_meta where team_id = ${id}`;
      const squad = await sql`select * from (select distinct on (p.id) p.name, extract(year from age(p.dob))::int age, coalesce(pm.primary_position, p.detailed_position) detailed_position, ps.position,
          ps.minutes, ps.goals, ps.assists, coalesce(pm.foot_verified, p.foot) foot, pm.contract_until,
          (select v.amount_eur from intel_valuations v where v.player_id = p.id order by v.effective_on desc limit 1) value_eur
        from intel_player_seasons ps join intel_players p on p.id = ps.player_id join intel_leagues l on l.id = ps.league_id and ps.season_id = coalesce(l.data_season_id, l.current_season_id)
        left join intel_player_meta pm on pm.player_id = p.id where ps.team_id = ${id} order by p.id, (l.sub_type = 'domestic') desc, ps.minutes desc nulls last) x
        order by position, minutes desc nulls last`;
      const contacts = await sql`select c.name, c.role, c.email, c.phone, c.last_verified, (select max(i.at) from intel_interactions i where i.contact_id = c.id) last_contact from intel_contacts c where c.team_id = ${id}`;
      const log = await sql`select i.at, i.type, i.summary, i.by, c.name contact, p.name player from intel_interactions i left join intel_contacts c on c.id = i.contact_id
        left join intel_players p on p.id = i.player_id where i.team_id = ${id} order by i.at desc limit 15`;
      const transfers = await sql`select date, player_name, from_name, to_name, type, amount from intel_transfers where to_team_id = ${id} or from_team_id = ${id} order by date desc limit 20`;
      const byPos = {};
      squad.forEach((p) => { const k = p.position || 'Unknown'; byPos[k] = (byPos[k] || 0) + (p.minutes > 0 ? 1 : 0); });
      return { club: team, volta: meta || null, squad_by_position_players_used: byPos, squad, briefs: await Q.listBriefs({ team_id: id, status: 'all' }), contacts, communication: log,
        transfers, evidence: ev({ transfers: 'Sportmonks transfers; undisclosed fees are null (unknown), not zero.' }) };
    }
    case 'find_contacts': {
      const sd = V.side(a.side);
      const rows = await sql`select c.id, c.name, c.role, coalesce(t.name, c.club_name) club, c.email, coalesce(c.email_quality, case when c.last_verified is not null then 'Verified' else 'Unchecked' end) email_quality,
          c.phone, c.linkedin, c.last_verified, c.notes, c.side, c.opt_out, c.source,
          coalesce((select array_agg(l.side) from intel_club_leads l where l.contact_id = c.id), '{}') lead_for,
          (select max(i.at) from intel_interactions i where i.contact_id = c.id) last_contact,
          (select max(o.sent_on) from intel_outreach o where o.contact_id = c.id) last_outreach
        from intel_contacts c left join intel_teams t on t.id = c.team_id
        where (${a.club || null}::text is null or lower(coalesce(t.name, c.club_name, '')) like ${'%' + String(a.club || '').toLowerCase() + '%'})
          and (${a.role || null}::text is null or lower(coalesce(c.role, '')) like ${'%' + String(a.role || '').toLowerCase() + '%'})
          and (${a.name || null}::text is null or lower(c.name) like ${'%' + String(a.name || '').toLowerCase() + '%'})
          and (${a.email_quality || null}::text is null or lower(c.email_quality) = ${String(a.email_quality || '').toLowerCase()})
        order by (${sd}::text is not null and ${sd} = any(coalesce((select array_agg(l.side) from intel_club_leads l where l.contact_id = c.id), '{}'))) desc,
          (c.side = ${sd}) desc nulls last, case c.email_quality when 'Verified' then 0 when 'Guessed' then 1 when 'General inbox' then 3 else 2 end, c.name limit 60`;
      return { contacts: rows.map((c) => ({ ...c, verified: c.email_quality === 'Verified' })),
        evidence: ev({ note: 'Email quality: Verified (checked), Guessed (built from the club email format, unverified), Old (from old files), General inbox, No email. lead_for shows if this person is the club lead for Intelligence and/or Management.' }) };
    }
    case 'communication_history': {
      const pid = a.player ? (await one('player', a.player)).id : null, tid = a.club ? (await one('club', a.club)).id : null;
      const cid = a.contact ? await contactId(a.contact) : null;
      const rows = await sql`select i.at, i.type, i.side, i.summary, i.by, c.name contact, t.name club, p.name player from intel_interactions i
        left join intel_contacts c on c.id = i.contact_id left join intel_teams t on t.id = i.team_id left join intel_players p on p.id = i.player_id
        where (${pid}::int is null or i.player_id = ${pid}) and (${tid}::int is null or i.team_id = ${tid}) and (${cid}::uuid is null or i.contact_id = ${cid})
        order by i.at desc limit 50`;
      return { entries: rows, found: rows.length > 0, evidence: ev({}) };
    }
    case 'list_briefs': return { briefs: await Q.listBriefs({ status: a.status || 'open', position: a.position, foot: a.foot, fee_max: a.fee_max, currency: a.currency }), evidence: ev({}) };
    case 'find_players_for_brief': {
      const r = await Q.findPlayersForBrief(a.brief_id, { limit: 150 });
      return { brief: r.brief, candidates: r.candidates.slice(0, 60).map((c) => ({ id: c.id, name: c.name, club: c.team, league: c.league, age: c.age, position: c.detailed_position,
        foot: c.foot, minutes: c.minutes, asking: c.asking_amount, asking_currency: c.asking_currency, value_eur: c.value_eur, value_source: c.value_source, status: c.status, action: c.action,
        checks: c.checks })), evidence: ev({ fee: 'Fee checks use asking prices recorded on the brief, not estimated values.' }) };
    }
    case 'find_clubs_for_player': {
      const f = await one('player', a.player); if (f.ambiguous) return { ambiguous: f.ambiguous };
      const r = await Q.findClubsForPlayer(f.id);
      return { player: r.player, open_briefs: r.open_briefs.map((b) => ({ id: b.id, club: b.team, position: b.position, source: b.source, deadline: b.deadline, contact: b.contact_name, status: b.status, action: b.action, checks: b.checks })),
        note: 'Open briefs only. For possible squad gaps, use get_club on candidate clubs and label them as inferred.', evidence: ev({}) };
    }
    case 'league_coverage': {
      const cov = await sql`select league, season, provider, data_type, available, checked_on, notes from intel_coverage
        where (${a.data_type || null}::text is null or lower(data_type) like ${'%' + String(a.data_type || '').toLowerCase() + '%'})
          and (${a.league || null}::text is null or lower(league) like ${'%' + String(a.league || '').toLowerCase() + '%'}) order by league`;
      const leagues = await sql`select id sportmonks_league_id, name, country, coalesce(data_season_name, season_name) season from intel_leagues where tracked order by country, name`;
      return { coverage_records: cov, sportmonks_leagues_loaded: leagues, note: cov.length ? null : 'No coverage checks recorded yet for this filter.', evidence: ev({}) };
    }
    case 'metric_dictionary': return { metrics: await sql`select name, unit, provider, per90, definition, aliases from intel_metrics order by provider, name`,
      positions: POSITIONS.map((p) => ({ name: p.name, group: p.group, aliases: p.aliases })) };
    case 'get_agency': {
      const rows = await sql`select id, name from intel_agencies where lower(name) like ${'%' + String(a.agency).toLowerCase() + '%'} limit 5`;
      if (!rows.length) throw new Error(`No agency found for "${a.agency}".`);
      if (rows.length > 1 && !rows.find((r) => r.name.toLowerCase() === String(a.agency).toLowerCase())) return { ambiguous: rows };
      const r = await C.getAgency((rows.find((x) => x.name.toLowerCase() === String(a.agency).toLowerCase()) || rows[0]).id);
      const markets = {}; r.players.forEach((p) => { const k = (p.league || 'Unknown') + (p.country ? ' (' + p.country + ')' : ''); markets[k] = (markets[k] || 0) + 1; });
      return { ...r, markets, evidence: ev({}) };
    }
    case 'list_opportunities': {
      let rows = await C.listOpportunities({ open: a.open_only !== false });
      if (a.club) rows = rows.filter((o) => String(o.team || '').toLowerCase().includes(String(a.club).toLowerCase()));
      if (a.agency) rows = rows.filter((o) => String(o.agency || '').toLowerCase().includes(String(a.agency).toLowerCase()));
      return { opportunities: rows, evidence: ev({}) };
    }
    case 'build_outreach_list': {
      const leagueIds = [];
      for (const n of a.leagues || []) { const ls = await sql`select id from intel_leagues where tracked and lower(name) = ${String(n).toLowerCase()}`; ls.forEach((l) => leagueIds.push(l.id)); }
      const pid = a.player ? (await one('player', a.player)).id : null;
      const r = await C.buildOutreach({ service: a.service, countries: a.countries || [], league_ids: leagueIds, target: a.target || 30, player_id: pid, side: V.side(a.side) });
      return { ...r, note: 'Proposal only. Review recipients and the draft with the user; nothing is sent from here.', evidence: ev({}) };
    }
    case 'save_snapshot': {
      needConfirm(a, 'snapshot_save');
      const f = await one('player', a.player); if (f.ambiguous) return { ambiguous: f.ambiguous, note: 'Not saved: ask which player is meant.' };
      const r = await Q.saveSnapshot({ ...a, player_id: f.id, captured_by: a.confirmed_by, method: a.method || 'Claude draft, approved by analyst' });
      return { saved: true, snapshot_id: r.id, metrics_saved: r.metrics, settings_key: r.settings_key, confirmed_by: a.confirmed_by };
    }
    case 'save_report': {
      needConfirm(a, 'report_save');
      const pids = [], tids = [];
      for (const x of a.players || []) { const f = await one('player', x); if (f.id) pids.push(f.id); }
      for (const x of a.clubs || []) { const f = await one('club', x); if (f.id) tids.push(f.id); }
      const r = await Q.saveReport({ ...a, player_ids: pids, team_ids: tids, previous_id: a.previous_report_id, prepared_by: a.confirmed_by + ' with Claude' });
      return { saved: true, report_id: r.id, version: r.version, players: pids.length, clubs: tids.length, snapshots_linked: (a.snapshot_ids || []).length, confirmed_by: a.confirmed_by };
    }
    case 'add_or_update_player': {
      const t = (x, n) => (x == null || String(x).trim() === '' ? null : String(x).trim().slice(0, n));
      let pid = null, created = null;
      if (Number.isInteger(a.sportmonks_id)) {
        const [have] = await sql`select id from intel_players where id = ${a.sportmonks_id}`;
        if (have) pid = have.id;
      } else if (!a.manual) {
        const found = await Q.findPlayer(a.name);
        const exact = found.filter((x) => String(x.name).toLowerCase() === String(a.name).toLowerCase());
        if (exact.length === 1) pid = exact[0].id;
        else {
          const sm = await smGet('/players/search/' + encodeURIComponent(a.name), { include: 'nationality;detailedPosition;teams.team' }).catch((e) => ({ error: e.message }));
          return { saved: false, in_volta: found.slice(0, 5), sportmonks_matches: (sm.data || []).slice(0, 8).map((p) => ({ sportmonks_id: p.id, name: p.name, dob: p.date_of_birth,
              nationality: p.nationality && p.nationality.name, position: p.detailedposition && p.detailedposition.name,
              clubs: (p.teams || []).map((x) => x.team && x.team.name).filter(Boolean).slice(0, 3) })), sportmonks_error: sm.error,
            note: 'Not saved yet. Call again with sportmonks_id for the right match, or manual=true if none is right.' };
        }
      }
      needConfirm(a, 'player_meta_save');
      const dob = /^\d{4}-\d{2}-\d{2}$/.test(a.dob || '') ? a.dob : /^\d{4}$/.test(a.dob || '') ? a.dob + '-07-01' : null;
      const pos = a.position ? resolvePosition(a.position) : null;
      if (!pid && Number.isInteger(a.sportmonks_id)) {
        const j = await smGet('/players/' + a.sportmonks_id, { include: 'nationality;metadata;detailedPosition' });
        const p = j.data;
        if (!p || !p.id) throw new Error('Sportmonks has no player ' + a.sportmonks_id + '.');
        await sql`insert into intel_players (id, name, display_name, dob, nationality, nationality_image, image, height, weight, position_id, detailed_position_id, detailed_position, foot)
          values (${p.id}, ${p.name || a.name}, ${p.display_name || null}, ${p.date_of_birth || dob}, ${(p.nationality && p.nationality.name) || t(a.nationality, 60)},
            ${(p.nationality && p.nationality.image_path) || null}, ${p.image_path || null}, ${p.height || int0(a.height)}, ${p.weight || null}, ${p.position_id || null},
            ${p.detailed_position_id || null}, ${(p.detailedposition && p.detailedposition.name) || (pos && pos.name) || null},
            ${((p.metadata || []).find((m) => m.type_id === 229) || {}).values || null}) on conflict (id) do nothing`;
        pid = p.id; created = 'Sportmonks';
      } else if (!pid) {
        const [{ id }] = await sql`select least(coalesce(min(id), 0), 0) - 1 id from intel_players`;
        await sql`insert into intel_players (id, name, dob, nationality, height, detailed_position, foot)
          values (${id}, ${t(a.name, 120)}, ${dob}, ${t(a.nationality, 60)}, ${int0(a.height)}, ${pos ? pos.name : null}, ${t(a.foot, 10)})`;
        pid = id; created = 'Entered by hand (no Sportmonks record)';
      }
      const cu = /^\d{4}-\d{2}$/.test(a.contract_until || '') ? a.contract_until + '-30' : /^\d{4}-\d{2}-\d{2}$/.test(a.contract_until || '') ? a.contract_until : null;
      const cuFix = cu && cu.endsWith('-02-30') ? cu.replace('-30', '-28') : cu;
      const note = [a.club_name ? 'Club per source: ' + t(a.club_name, 80) : null, t(a.note, 400)].filter(Boolean).join('. ') || null;
      await sql`insert into intel_player_meta (player_id, contract_until, agent_name, availability, comparisonator_id, notes, updated_by)
        values (${pid}, ${cuFix}, ${t(a.agent_name, 120)}, ${t(a.availability, 60)}, ${t(a.comparisonator_player_id, 60)}, ${note}, ${a.confirmed_by})
        on conflict (player_id) do update set contract_until = coalesce(excluded.contract_until, intel_player_meta.contract_until),
          agent_name = coalesce(excluded.agent_name, intel_player_meta.agent_name), availability = coalesce(excluded.availability, intel_player_meta.availability),
          comparisonator_id = coalesce(excluded.comparisonator_id, intel_player_meta.comparisonator_id),
          notes = case when excluded.notes is null then intel_player_meta.notes when intel_player_meta.notes is null then excluded.notes
            when position(excluded.notes in intel_player_meta.notes) > 0 then intel_player_meta.notes else intel_player_meta.notes || E'\n' || excluded.notes end,
          updated_by = excluded.updated_by, updated_at = now()`;
      if (cuFix) await sql`update intel_player_meta set contract_source = ${t(a.contract_source, 80) || 'Not stated'}, contract_by = ${a.confirmed_by}, contract_on = current_date where player_id = ${pid}`;
      let listed = false;
      if (t(a.list, 60)) {
        const [on] = await sql`select id from intel_shortlist where player_id = ${pid} and list = ${t(a.list, 60)}`;
        if (!on) { await sql`insert into intel_shortlist (player_id, player_name, list, note, added_by) values (${pid}, ${t(a.name, 120)}, ${t(a.list, 60)}, ${note}, ${a.confirmed_by})`; }
        listed = true;
      }
      return { saved: true, player_id: pid, created, listed, confirmed_by: a.confirmed_by };
    }
    case 'volta_help': return { help: HELP };
    case 'report_guide': return guide(a.type);
    case 'build_report': {
      needConfirm(a, 'report_save');
      const d = await V.saveDocument({ ...a, created_by: a.confirmed_by });
      const pids = [], tids = [];
      if (a.player) { const f = await Q.findPlayer(a.player); if (f.length === 1) pids.push(f[0].id); }
      if (a.team) { const f = await Q.findTeam(a.team); if (f.length === 1) tids.push(f[0].id); }
      const r = await Q.saveReport({ title: (a.content && a.content.title) || 'Volta report', type: a.type, player_ids: pids, team_ids: tids, file_url: d.link,
        summary: a.summary || (a.content && a.content.intro) || null, prepared_by: a.confirmed_by + ' with Claude', confirmed_by: a.confirmed_by });
      await sql`update intel_documents set report_id = ${r.id} where id = ${d.id}`;
      return { saved: true, link: d.link, document_id: d.id, version: d.version, report_id: r.id,
        tell_user: 'Open the link, check every page, then press Download PDF. Ask me to mark the report as sent once you have sent it.' };
    }
    case 'save_team_snapshot': { needConfirm(a, 'snapshot_save'); return { saved: true, ...(await V.saveTeamSnapshot({ ...a, method: 'Claude draft, approved by ' + a.confirmed_by })) }; }
    case 'team_history': return { ...(await V.teamSnapshotHistory(a.team, a.metric)), evidence: { source: 'Comparisonator team searches saved by Volta' } };
    case 'next_fixtures': return await V.nextFixtures(a.club, { days: a.days, sm_team_id: a.sm_team_id });
    case 'save_subscription': { needConfirm(a, 'opportunity_save'); const r = await V.saveSubscription({ ...a, created_by: a.confirmed_by }); if (r.saved && !a.id) await V.planDeliverables({ subscription_id: r.id }).catch(() => {}); return r; }
    case 'list_subscriptions': return { subscriptions: await V.listSubscriptions(a) };
    case 'reports_due': { const planned = await V.planDeliverables({}).catch((e) => [{ error: e.message }]); return { due: await V.deliverablesDue(a), schedule_refresh: planned }; }
    case 'update_report_status': { needConfirm(a, 'opportunity_save'); return V.updateDeliverable(a); }
    case 'rank_players': return { ...(await V.rankPlayers(a)), evidence: ev({}) };
    case 'save_value': {
      needConfirm(a, 'valuation_add');
      const p = await one('player', a.player);
      if (p.ambiguous) return { saved: false, choose_one: p.ambiguous.slice(0, 8), note: 'More than one player matches; call again with the player id.' };
      const id = await Q.saveValuation({ player_id: p.id, amount: a.amount, currency: a.currency, source: a.source, low: a.low, high: a.high, effective_on: a.effective_on,
        rationale: a.rationale, by: a.confirmed_by });
      return { saved: true, valuation_id: id, player_id: p.id, source: a.source, by: a.confirmed_by };
    }
    case 'import_contacts': { needConfirm(a, 'contact_save'); return V.importContacts(a.rows, { source: a.source || 'Apollo', by: a.confirmed_by, side: V.side(a.side) }); }
    case 'set_lead_contact': { needConfirm(a, 'contact_save'); return V.setLead({ ...a, by: a.confirmed_by }); }
    case 'save_mandate': { needConfirm(a, 'opportunity_save'); return V.saveMandate({ ...a, by: a.confirmed_by }); }
    case 'list_mandates': return { mandates: await V.listMandates(a), statuses: V.MANDATE_STATUS };
    case 'save_brief': { needConfirm(a, 'brief_save'); return V.saveBriefMgmt({ ...a, by: a.confirmed_by }); }
    case 'log_outreach': { needConfirm(a, 'interaction_add'); return V.logOutreach({ ...a, by: a.confirmed_by }); }
    case 'update_outreach': { needConfirm(a, 'interaction_add'); return V.updateOutreach({ ...a, by: a.confirmed_by }); }
    case 'outreach_log': return { outreach: await V.outreachList(a), rule: 'Follow-ups fall due 4 working days after each email. Never re-contact anyone marked opt_out.' };
    case 'link_contact_clubs': return V.linkClubs();
    case 'save_note': {
      needConfirm(a, 'interaction_add');
      const pid = a.player ? (await one('player', a.player)).id : null;
      let tid = a.club ? (await one('club', a.club)).id : null;
      const cid = a.contact ? await contactId(a.contact) : null;
      if (!tid && cid) { const [c] = await sql`select team_id from intel_contacts where id = ${cid}`; tid = c && c.team_id; }
      const d = /^\d{4}-\d{2}-\d{2}$/.test(a.date || '') ? a.date : new Date().toISOString().slice(0, 10);
      await sql`insert into intel_interactions (at, contact_id, team_id, player_id, type, summary, by, side)
        values (${d}, ${cid}, ${tid || null}, ${pid || null}, ${String(a.type || 'Note').slice(0, 40)}, ${String(a.summary).slice(0, 4000)}, ${String(a.confirmed_by).slice(0, 60) + ' (via Claude)'}, ${V.side(a.side)})`;
      return { saved: true, linked: { player: !!pid, club: !!tid, contact: !!cid }, confirmed_by: a.confirmed_by };
    }
  }
  throw new Error('Unknown tool');
}
function slim(r) {
  return { id: r.id, name: r.display_name || r.name, club: r.team, league: r.league, country: r.country, age: r.age, position: r.detailed_position || r.position,
    position_match: r.position_match, other_positions: r.other_positions, foot: r.foot || 'unknown', minutes: r.minutes, goals: r.goals, assists: r.assists,
    value_eur: r.value_eur == null ? null : Math.round(r.value_eur), value_source: r.value_source, value_date: r.value_date, contract_until: r.contract_until };
}
function settings(s) {
  return { target_league: s.target_league, season: s.season, comparison_club: s.comparison_club, positions: s.positions, basis: s.basis,
    age_band: s.age_min == null && s.age_max == null ? 'All ages' : `${s.age_min ?? 0}-${s.age_max ?? ''}`, pool_size: s.pool_size };
}
function slimSnap(s) {
  return { snapshot_id: s.id, captured_on: s.captured_on, stale: s.stale, settings: settings(s), matches: s.matches, minutes: s.minutes,
    tm_value_eur: s.tm_value_eur, coverage_flags: s.coverage_flags, method: s.method, captured_by: s.captured_by, metrics: s.metrics };
}

const rpc = (id, result) => ({ jsonrpc: '2.0', id, result });
const rpcErr = (id, code, message) => ({ jsonrpc: '2.0', id, error: { code, message } });
const reply = (obj, status = 200) => new Response(obj == null ? null : JSON.stringify(obj), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });

async function authorised(request) {
  const u = new URL(request.url);
  const got = u.searchParams.get('key') || (request.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
  if (!got) return null;
  const want = process.env.VOLTA_MCP_KEY || '';
  if (want.length >= 16 && got.length === want.length) {
    let diff = 0; for (let i = 0; i < want.length; i++) diff |= want.charCodeAt(i) ^ got.charCodeAt(i);
    if (diff === 0) return { role: 'admin', name: null, id: null };
  }
  if (/^[A-Z0-9]{5}-[A-Z0-9]{5}-[A-Z0-9]{5}$/i.test(got)) { await ensureIntel(); const st = await A.staffByCode(got); if (st) return st; }
  return null;
}

async function handle(msg) {
  const { id, method, params } = msg || {};
  if (method === 'initialize') return rpc(id, { protocolVersion: (params && params.protocolVersion) || '2025-06-18', capabilities: { tools: { listChanged: false } }, serverInfo: SERVER, instructions: INSTRUCTIONS });
  if (method === 'ping') return rpc(id, {});
  if (method && method.startsWith('notifications/')) return null;
  if (method === 'tools/list') return rpc(id, { tools: TOOLS });
  if (method === 'tools/call') {
    const name = params && params.name, args = (params && params.arguments) || {};
    const t0 = Date.now();
    try {
      await ensureIntel(); await V.ensurePro();
      const out = A.redact(cur().role, await run(name, args));
      sql`insert into intel_query_log (who, staff_id, tool, args, result_count, ms) values (${cur().name || args.confirmed_by || 'connector'}, ${cur().id || null}, ${name}, ${JSON.stringify(args)}::jsonb,
        ${Array.isArray(out.players) ? out.players.length : null}, ${Date.now() - t0})`.catch(() => {});
      return rpc(id, { content: [{ type: 'text', text: JSON.stringify(out, null, 1) }] });
    } catch (e) {
      sql`insert into intel_query_log (who, staff_id, tool, args, ms) values (${cur().name || args.confirmed_by || 'connector'}, ${cur().id || null}, ${name}, ${JSON.stringify({ ...args, error: e.message })}::jsonb, ${Date.now() - t0})`.catch(() => {});
      return rpc(id, { content: [{ type: 'text', text: 'Error: ' + e.message }], isError: true });
    }
  }
  return id === undefined ? null : rpcErr(id, -32601, 'Method not found');
}

export async function POST(request) {
  const who = await authorised(request);
  if (!who) return reply({ error: 'Unauthorised' }, 401);

  return ctx.run(who, async () => {
  let body;
  try { body = await request.json(); } catch (e) { return reply(rpcErr(null, -32700, 'Parse error'), 400); }
  if (Array.isArray(body)) {
    const out = (await Promise.all(body.map(handle))).filter(Boolean);
    return out.length ? reply(out) : reply(null, 202);
  }
  const out = await handle(body);
  return out ? reply(out) : reply(null, 202);
  });
}
export async function GET(request) {
  if (!(await authorised(request))) return reply({ error: 'Unauthorised' }, 401);
  return new Response('Method Not Allowed', { status: 405, headers: { Allow: 'POST' } });
}
export async function DELETE() { return new Response(null, { status: 405 }); }
