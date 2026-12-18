// Plain-English help and report recipes returned by the Volta connector.

export const HELP = `VOLTA IN CLAUDE: WHAT TO ASK

Find players
- "Find left wingers under 23 in Scandinavia with 900+ minutes"
- "Rank centre backs in the Championship by tackles per 90"
- "Show me everything on Evan Aisowieren"

Clubs and contacts
- "Who are the decision-makers at Bolton?"
- "What has Volta sent to Hearts of Oak?"

Comparisonator (run the search yourself, then tell Claude)
- "Save this Comparisonator search for Evan" (player)
- "Save this team search for AFC Totton" (team)
- "How has Totton's shot conversion changed?" (history)

Club reports (always branded, same look every time)
- "Make a pre-match report for AFC Totton's next game"
- "Make the monthly review for AFC Totton"
- "Make a player profile for Evan for clubs in the Championship"
Claude gives you a link. Open it, check it, press Download PDF.

Subscriptions
- "Add AFC Totton: weekly pre-match reports, £300 each, contact John Smith"
- "What reports are due this week?"
- "Mark the Totton v Billericay report as sent"

Values, contracts and contacts
- "Evan's agent says he's worth €600k, save it" (saved with source, date and who added it)
- "Evan's contract runs to June 2028, per the club, save it"
- Share an Apollo export or contacts sheet: "Load these contacts into Volta"

Volta Management (recruitment mandates)
- "Make David Wright the Management lead at AFC Totton"
- "I've sent the Barnsley email to their head of recruitment, subject '...', angle aerial duels, log it"
- "Which follow-ups are due today?"
- "Barnsley replied, they're interested" / "Wigan asked not to be contacted"
- "Add a mandate: Wigan, left-footed centre back, authorised by the sporting director, status In conversation"
- "Save the Wigan brief: pace then aerial, loan or permanent, fee up to £300k, wages up to £4k a week, deadline 20 January"
- "Show open mandates"

Logging
- "Log that I called the Bolton head of recruitment about Evan"

Rules Claude follows
- Nothing is saved until you say "save it" (or similar).
- Nothing is ever sent to a club or agent by Claude; you send it.
- Every figure shows its source, date and comparison group.`;

const SCHEMA = `CONTENT FORMAT for build_report (JSON)
{
  "title": "Billericay Town v AFC Totton",          // big title on page 1
  "kicker": "Pre-match opposition & strategy brief", // small gold line above the title
  "prepared_for": "AFC Totton", "date": "2026-12-17",
  "meta_line": "Saturday 19 December 2026 | 15:00 | New Lodge | National League South | Away",
  "headline": "A route to win. A structure to protect the point.",  // one short line
  "intro": "2-3 sentences.",
  "image_url": "https://... (optional crest or photo, https only)",
  "sources": "Source, dates, sample, how to read ranks. Shown at the end.",
  "pages": [ { "kicker": "Out of possession", "title": "Close the centre. Press on a cue.", "intro": "...", "blocks": [ ...blocks... ] } ]
}
Page 1 uses the title/headline/intro as its banner; its own title/intro (optional) appear under it. Pages 2+ show kicker/title/intro in a navy band.

BLOCKS (use 2-5 per page; each page must fit one A4 sheet)
{ "type": "kpis", "items": [ {"label": "Overall performance", "value": "35th / 48", "note": "Provider benchmark", "tone": "good|bad"} ] }   // 2-4 items
{ "type": "ranks", "title": "Performance rankings", "of": 48, "items": [ {"label": "Passing", "rank": 26} ] }   // dot on a 1st..last bar
{ "type": "compare", "title": "Season benchmark", "left_label": "Billericay", "right_label": "Totton", "of": 48,
  "rows": [ {"label": "Goals / match", "left": "2.32", "left_rank": 1, "right": "0.94", "right_rank": 47} ] }
{ "type": "table", "title": "...", "columns": ["League", "Physical", "Sprints"], "rows": [ [ {"v": "2. Bundesliga", "sub": "Germany | 7 U21 LWs"}, {"v": "1st", "top": true}, "2nd" ] ] }  // top:true = green highlight
{ "type": "cards", "title": "What the profile suggests", "numbered": false, "items": [ {"title": "...", "text": "..."} ] }   // 1-3 per row; numbered only for a real sequence
{ "type": "priorities", "title": "Priorities to take into the next review", "items": [ {"title": "Finishing", "text": "..."} ] }   // dark panel, numbered
{ "type": "callout", "title": "...", "text": "...", "tone": "dark|light" }
{ "type": "text", "title": "...", "text": "Use **bold** sparingly." }
{ "type": "list", "title": "Half-time questions", "items": ["...", "..."] }
{ "type": "columns", "blocks": [ {block}, {block} ] }   // two blocks side by side
{ "type": "image", "url": "https://...", "caption": "..." }`;

const RULES = `WRITING RULES (Volta house style)
- Plain English, short sentences, British spelling. Headlines are two short sentences ("Aerial strength. Attacking upside.").
- Every figure carries its rank and comparison group (e.g. "35th / 48, National League North & South combined").
- Say "1st = strongest supplied rank; not a league-table position" wherever ranks appear.
- Never claim causes the data cannot show. Coaching and recruitment ideas are hypotheses for video review.
- State small samples ("3 matches, 244 min: early indicator"). Flag Comparisonator low-minutes warnings.
- Dates: say when each figure was captured. Stale (30+ days) Comparisonator data must be re-run first.
- Use only data you have from Volta, Sportmonks or a Comparisonator search done in this chat. If a figure is missing, leave it out; never invent one.
- Credit sources at the end: "Source: Comparisonator team metrics (captured <date>); Sportmonks via Volta (refreshed <date>)".`;

export const RECIPES = {
  pre_match: `PRE-MATCH OPPOSITION & STRATEGY BRIEF (theme: Volta Intelligence, navy and gold; 4-5 pages)
Steps:
1. next_fixtures for the client club to confirm opponent, date, kick-off, venue, home/away.
2. Comparisonator team data for BOTH clubs, fresh this week:
   - If you can use the user's Chrome (Claude in Chrome) and they are signed in to Comparisonator, open football.comparisonator.com, search the opponent, open its team page and read the season team metrics with ranks and the comparison group; then do the same for the client. One team at a time, reading only what is on screen: no bulk downloads, no scripted scraping, and only once Comparisonator has confirmed in writing that Volta may store its figures.
   - Otherwise ask the user to run the team searches and paste or screenshot the results.
   - Show the figures, then save_team_snapshot for each club after the user confirms. Doing this every week builds the trend automatically; team_history compares like with like.
3. get_club for the opponent (squad, top scorers/assisters from Sportmonks) and the client.
4. Draft, show the user, then build_report (after they confirm) with type "pre_match" and the deliverable_id if one exists.
Pages:
1. Cover: compare block (season benchmark, both clubs, ranks /pool) + cards (3 match keys).
2. The opposition: cards (threats and openings) + table "Players to prepare for" (player/role, G/A, response).
3. Out of possession: text/cards for the plan (+ optional image of a pitch diagram if the user supplies one).
4. In possession & set pieces: cards + callout.
5. Game management: cards for Level/Leading/Trailing/Late + list "Half-time questions" + callout with the 4-line team message.`,
  club_review: `TEAM PERFORMANCE & DEVELOPMENT REVIEW / MONTHLY REVIEW (theme: Volta Intelligence; 4 pages)
Steps:
1. team_history for the club (and earlier snapshots with the same settings to show change since last month).
2. If none is fresh, ask the user to run the Comparisonator team search, then save_team_snapshot after they confirm.
3. get_club for squad and context.
4. Draft, show the user, then build_report (type "club_review").
Pages:
1. Executive assessment: kpis (3) + columns[ranks (overall, passing, duels, defensive, offensive), cards (what the profile suggests)] + priorities (3).
2. Attacking performance: kpis + compare or two tables (effective routes / where output is constrained) + callout.
3. Defensive performance & control: kpis + tables + callout.
4. Development & recruitment: cards with coaching and recruitment for each priority + table "Monitor the response" (measure, baseline, rank, watch for).
For a monthly review add "Change since last review" using only snapshots with identical settings.`,
  player_profile: `PLAYER PROFILE / LEAGUE COMPARISON (theme: Volta Management, deep green; 1-2 pages, one per position)
Steps:
1. get_player (profile, contract, values, snapshots). Contract and value must show source and date.
2. snapshot_history for the comparisons; if missing or stale, ask the user to run the Comparisonator search (e.g. Virtual Transfer / U21 by league) then save_snapshot after they confirm.
3. Draft, show the user, then build_report (type "player_profile").
Page per position: hero (name as title, kicker "LW / Left wing", headline, intro, meta_line "21 YEARS | 182 CM | SV RIED | CONTRACT: JUN 2028") + kpis (3 headline ranks) + table (league / comparison group rows, ranks per metric, top:true for 1st-3rd) + cards (2 extra findings). Sources: projections are projections, not results in the target leagues.`,
  league_comparison: `LEAGUE COMPARISON (theme: Volta Intelligence). Use table blocks with one row per league or club and ranks highlighted with top:true. Same steps as player_profile.`,
  custom: `CUSTOM REPORT (theme: Volta Intelligence). Use the blocks below; keep to the house style.`,
};

export function guide(type) {
  const t = RECIPES[type] ? type : 'custom';
  return { type: t, recipe: RECIPES[t], format: SCHEMA, rules: RULES,
    after: 'build_report returns a private link (voltasports.co.uk/r/...). Tell the user to open it, check it and press "Download PDF". Then offer to mark the deliverable as sent once they have sent it.' };
}
