// Volta Intelligence player database (Neon, same database as enquiries). Tables are created on first use.
import { sql } from './_db.js';

let ready;
export function ensureIntel() {
  if (!ready) {
    ready = (async () => {
      await sql`create table if not exists intel_leagues (
        id int primary key, name text not null, country text, image text, sub_type text,
        current_season_id int, season_name text, tracked boolean not null default true,
        teams_synced_at timestamptz, updated_at timestamptz not null default now())`;
      await sql`alter table intel_leagues add column if not exists data_season_id int`;
      await sql`alter table intel_leagues add column if not exists data_season_name text`;
      await sql`create table if not exists intel_teams (
        id int primary key, name text not null, short_code text, image text, updated_at timestamptz not null default now())`;
      await sql`create table if not exists intel_team_seasons (
        team_id int not null, season_id int not null, league_id int not null, synced_at timestamptz,
        primary key (team_id, season_id))`;
      await sql`create table if not exists intel_players (
        id int primary key, name text not null, display_name text, dob date, nationality text, nationality_image text,
        image text, height int, weight int, position_id int, updated_at timestamptz not null default now())`;
      await sql`create table if not exists intel_player_seasons (
        player_id int not null, team_id int not null, season_id int not null, league_id int,
        position text, jersey int, apps int, starts int, minutes int, goals int, assists int, rating numeric,
        xg numeric, key_passes int, pass_pct numeric, tackles int, interceptions int, duels_won int, dribbles int,
        yellow int, red int, clean_sheets int, saves int, stats jsonb, updated_at timestamptz not null default now(),
        primary key (player_id, team_id, season_id))`;
      await sql`create index if not exists intel_ps_season on intel_player_seasons (season_id)`;
      await sql`create index if not exists intel_players_name on intel_players (lower(name))`;
      await sql`create table if not exists intel_shortlist (
        id uuid primary key default gen_random_uuid(), created_at timestamptz not null default now(),
        player_id int, player_name text not null, list text not null default 'Main', status text not null default 'watching',
        note text, added_by text)`;
      await sql`create table if not exists intel_imports (
        id uuid primary key default gen_random_uuid(), created_at timestamptz not null default now(),
        source text not null, file_name text, row_no int, player_name text, team_name text, data jsonb not null)`;
      await sql`create index if not exists intel_imports_name on intel_imports (lower(player_name))`;
      await sql`create table if not exists intel_player_meta (
        player_id int primary key, contract_until date, market_value_eur int, availability text, agent_name text,
        agent_email text, agent_phone text, suitability text, target_club_ids int[] not null default '{}', notes text,
        updated_by text, updated_at timestamptz not null default now())`;
      await sql`create table if not exists intel_club_meta (
        team_id int primary key, level text, budget_band text, needs text, typical_profile text,
        relationship text not null default 'none', notes text, updated_by text, updated_at timestamptz not null default now())`;
      await sql`create table if not exists intel_contacts (
        id uuid primary key default gen_random_uuid(), name text not null, role text, team_id int, club_name text,
        email text, phone text, linkedin text, notes text, last_verified date,
        created_at timestamptz not null default now(), updated_at timestamptz not null default now())`;
      await sql`create index if not exists intel_contacts_team on intel_contacts (team_id)`;
      await sql`create table if not exists intel_interactions (
        id uuid primary key default gen_random_uuid(), at date not null default current_date, contact_id uuid, team_id int,
        player_id int, type text, summary text not null, by text, created_at timestamptz not null default now())`;
      await sql`create index if not exists intel_inter_team on intel_interactions (team_id)`;
      await sql`create index if not exists intel_inter_contact on intel_interactions (contact_id)`;
      await sql`create table if not exists intel_transfers (
        id int primary key, player_id int, player_name text, from_team_id int, from_name text, to_team_id int, to_name text,
        date date, amount bigint, type text)`;
      await sql`create index if not exists intel_tr_to on intel_transfers (to_team_id)`;
      await sql`create index if not exists intel_tr_from on intel_transfers (from_team_id)`;
      await sql`alter table intel_teams add column if not exists transfers_synced_at timestamptz`;
      await sql`alter table intel_players add column if not exists detailed_position_id int`;
      await sql`alter table intel_players add column if not exists detailed_position text`;
      await sql`alter table intel_players add column if not exists foot text`;
      await sql`alter table intel_player_meta add column if not exists other_positions text[] not null default '{}'`;
      await sql`alter table intel_player_meta add column if not exists foot_verified text`;
      await sql`alter table intel_player_meta add column if not exists primary_position text`;
      await sql`alter table intel_player_meta add column if not exists comparisonator_id text`;
      await sql`alter table intel_player_meta add column if not exists parent_club_id int`;
      await sql`alter table intel_player_meta add column if not exists move_types text`;
      await sql`create table if not exists intel_valuations (
        id uuid primary key default gen_random_uuid(), player_id int not null, source text not null, amount numeric not null,
        currency text not null default 'EUR', amount_eur numeric not null, fx_rate numeric, fx_date date, low_eur numeric, high_eur numeric,
        effective_on date not null default current_date, rationale text, by text, snapshot_id uuid, created_at timestamptz not null default now())`;
      await sql`create index if not exists intel_val_player on intel_valuations (player_id, source, effective_on desc)`;
      await sql`create table if not exists intel_snapshots (
        id uuid primary key default gen_random_uuid(), player_id int not null, comparisonator_player_id text, captured_on date not null,
        matches int, minutes int, target_league text, season text, comparison_club text, comparison_team_id int,
        positions text[] not null default '{}', basis text not null default 'AVG/90', age_min int, age_max int, pool_size int,
        tm_value_eur numeric, ai_scores jsonb, coverage_flags text[] not null default '{}', captured_by text, method text,
        confirmed_by text, file_url text, notes text, settings_key text not null, created_at timestamptz not null default now())`;
      await sql`create index if not exists intel_snap_player on intel_snapshots (player_id, captured_on desc)`;
      await sql`create table if not exists intel_snapshot_metrics (
        snapshot_id uuid not null, metric text not null, unit text, value numeric, rank int, pool int, primary key (snapshot_id, metric, unit))`;
      await sql`create table if not exists intel_metrics (
        name text not null, unit text not null, provider text, per90 boolean not null default false, definition text,
        aliases text[] not null default '{}', primary key (name, unit))`;
      await sql`insert into intel_metrics (name, unit, provider, per90, definition, aliases)
        select x.name, x.unit, x.provider, x.per90, x.definition, x.aliases from json_to_recordset(${JSON.stringify(METRICS.map((m) => ({
          name: m[0], unit: m[1], provider: m[2], per90: m[3], definition: m[4], aliases: m[5] })))}::json)
          as x(name text, unit text, provider text, per90 boolean, definition text, aliases text[])
        on conflict (name, unit) do nothing`;
      await sql`create table if not exists intel_briefs (
        id uuid primary key default gen_random_uuid(), team_id int not null, title text, position text not null, roles text,
        foot text, foot_essential boolean not null default true, fee_cap numeric, fee_currency text not null default 'EUR',
        fee_essential boolean not null default true, min_minutes int, minutes_essential boolean not null default false,
        age_max int, deal_types text, window_name text, deadline date, source text not null default 'confirmed',
        contact_id uuid, status text not null default 'open', priority text, comments text, owner text,
        created_at timestamptz not null default now(), updated_at timestamptz not null default now())`;
      await sql`create table if not exists intel_matches (
        brief_id uuid not null, player_id int not null, stage text not null default 'review', asking_amount numeric,
        asking_currency text, asking_on date, asking_source text, submitted_on date, feedback text, notes text, by text,
        updated_at timestamptz not null default now(), primary key (brief_id, player_id))`;
      await sql`create table if not exists intel_reports (
        id uuid primary key default gen_random_uuid(), title text not null, type text, player_ids int[] not null default '{}',
        team_ids int[] not null default '{}', leagues text[] not null default '{}', snapshot_ids uuid[] not null default '{}',
        version int not null default 1, previous_id uuid, file_url text, summary text, prepared_by text, reviewed_by text,
        share_with text, confirmed_by text, created_at timestamptz not null default now())`;
      await sql`create table if not exists intel_coverage (
        id uuid primary key default gen_random_uuid(), league text not null, season text, provider text not null,
        data_type text not null, available boolean not null, checked_on date not null default current_date, notes text)`;
      await sql`create table if not exists intel_fx (currency text primary key, eur_per_unit numeric not null, rate_date date not null, source text)`;
      await sql`create table if not exists intel_saved_searches (
        id uuid primary key default gen_random_uuid(), name text not null, params jsonb not null, by text, created_at timestamptz not null default now())`;
      await sql`create table if not exists intel_query_log (
        id bigserial primary key, at timestamptz not null default now(), who text, tool text, args jsonb, result_count int, ms int)`;
      await sql`create table if not exists intel_sync_log (
        id serial primary key, at timestamptz not null default now(), step text not null, detail text)`;
    })().catch((e) => { ready = undefined; throw e; });
  }
  return ready;
}

// Detailed positions (Sportmonks detailed_position_id) and the football terms staff use for them.
export const POSITIONS = [
  { id: 24, name: 'Goalkeeper', group: 'Goalkeeper', aliases: ['gk', 'goalkeeper', 'keeper'] },
  { id: 148, name: 'Centre Back', group: 'Defender', aliases: ['cb', 'centre back', 'center back', 'central defender', 'centre-back'] },
  { id: 155, name: 'Left Back', group: 'Defender', aliases: ['lb', 'left back', 'left-back', 'lwb', 'left wing back'] },
  { id: 154, name: 'Right Back', group: 'Defender', aliases: ['rb', 'right back', 'right-back', 'rwb', 'right wing back'] },
  { id: 149, name: 'Defensive Midfield', group: 'Midfielder', aliases: ['dm', 'cdm', 'defensive midfield', 'defensive midfielder', 'holding midfielder'] },
  { id: 153, name: 'Central Midfield', group: 'Midfielder', aliases: ['cm', 'central midfield', 'central midfielder', 'midfielder'] },
  { id: 150, name: 'Attacking Midfield', group: 'Midfielder', aliases: ['am', 'cam', 'attacking midfield', 'attacking midfielder', 'number 10', 'no. 10'] },
  { id: 157, name: 'Left Midfield', group: 'Midfielder', aliases: ['lm', 'left midfield', 'left midfielder'] },
  { id: 158, name: 'Right Midfield', group: 'Midfielder', aliases: ['rm', 'right midfield', 'right midfielder'] },
  { id: 152, name: 'Left Wing', group: 'Attacker', aliases: ['lw', 'left wing', 'left winger'] },
  { id: 156, name: 'Right Wing', group: 'Attacker', aliases: ['rw', 'right wing', 'right winger'] },
  { id: 151, name: 'Centre Forward', group: 'Attacker', aliases: ['cf', 'st', 'striker', 'centre forward', 'center forward', 'centre-forward', 'number 9', 'no. 9'] },
  { id: 163, name: 'Secondary Striker', group: 'Attacker', aliases: ['ss', 'secondary striker', 'second striker', 'shadow striker'] },
];
export function resolvePosition(term) {
  const t = String(term || '').trim().toLowerCase();
  if (!t) return null;
  return POSITIONS.find((p) => p.name.toLowerCase() === t || p.aliases.includes(t)) || null;
}

// Metric dictionary seed: one list used by the app and by Claude.
export const METRICS = [
  ['Minutes', 'minutes', 'Sportmonks', false, 'League minutes played this season.', ['mins', 'minutes played']],
  ['Appearances', 'count', 'Sportmonks', false, 'League appearances this season.', ['apps']],
  ['Goals', 'count', 'Sportmonks', false, 'League goals this season (total).', []],
  ['Assists', 'count', 'Sportmonks', false, 'League assists this season (total).', []],
  ['Average rating', 'rating', 'Sportmonks', false, 'Sportmonks average match rating.', ['rating']],
  ['Ground duels won', '%', 'Comparisonator', false, 'Share of ground duels won.', ['ground duels', 'ground duels won %']],
  ['Offensive ground duels won', '%', 'Comparisonator', false, 'Share of offensive ground duels won.', []],
  ['All duels won', '%', 'Comparisonator', false, 'Share of all duels won.', ['duels won']],
  ['Aerial duels won', '%', 'Comparisonator', false, 'Share of aerial duels won.', ['aerials won']],
  ['Pressing duels', 'per 90', 'Comparisonator', true, 'Pressing duels per 90 minutes.', []],
  ['Expected goals (xG)', 'per 90', 'Comparisonator', true, 'Expected goals per 90 minutes.', ['xg', 'xg per 90']],
  ['Shots', 'per 90', 'Comparisonator', true, 'Shots per 90 minutes.', []],
  ['Shots on target', 'per 90', 'Comparisonator', true, 'Shots on target per 90 minutes.', []],
  ['Shots on target', '%', 'Comparisonator', false, 'Share of shots on target.', ['shot accuracy']],
  ['Shot conversion', '%', 'Comparisonator', false, 'Goals divided by shots.', ['conversion']],
  ['Shots on target converted', '%', 'Comparisonator', false, 'Goals divided by shots on target.', []],
  ['Goals', 'per 90', 'Comparisonator', true, 'Goals per 90 minutes.', ['goals per 90']],
  ['Progressive runs', 'per 90', 'Comparisonator', true, 'Progressive runs per 90 minutes.', []],
  ['High accelerations', 'per 90', 'Comparisonator', true, 'High accelerations per 90 minutes (physical tracking).', ['accelerations', 'high accelerations per 90']],
  ['High-speed running', 'per 90', 'Comparisonator', true, 'High-speed running distance per 90 minutes (physical tracking).', ['hsr', 'high speed running']],
  ['Sprints', 'per 90', 'Comparisonator', true, 'Sprint count per 90 minutes (physical tracking).', ['sprint count']],
  ['TM Value', 'EUR', 'Comparisonator', false, 'Transfermarkt value shown beside the player in Comparisonator, captured with each snapshot.', ['tm value', 'transfermarkt value']],
  ['COMPA Value', 'EUR', 'Comparisonator', false, 'Comparisonator modelled value (Recruitment Shop).', ['compa value']],
];
export function settingsKey(s) {
  return [String(s.target_league || '').toLowerCase(), String(s.season || '').toLowerCase(), String(s.comparison_club || '').toLowerCase(),
    (s.positions || []).map((x) => String(x).toUpperCase()).sort().join('+'), String(s.basis || '').toUpperCase(), s.age_min ?? '', s.age_max ?? ''].join('|');
}
