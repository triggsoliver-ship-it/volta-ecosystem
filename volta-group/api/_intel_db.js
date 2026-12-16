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
      await sql`create table if not exists intel_sync_log (
        id serial primary key, at timestamptz not null default now(), step text not null, detail text)`;
    })().catch((e) => { ready = undefined; throw e; });
  }
  return ready;
}
