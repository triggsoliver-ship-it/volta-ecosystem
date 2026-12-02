// Shared database helper. Enquiries live in the Neon Postgres database "volta-enquiries-db"
// (connected to this Vercel project; the connection string is the DATABASE_URL environment variable).
import { neon } from '@neondatabase/serverless';

export const sql = neon(process.env.DATABASE_URL);

export const DIVISIONS = {
  group: 'Volta Sports', team: 'Team Volta', management: 'Volta Management',
  consultancy: 'Volta Consultancy', intelligence: 'Volta Intelligence', africa: 'Volta Africa',
};
export const REPLY_FROM = 'athletemanagement@voltasports.com';

let ready;
export function ensure() {
  if (!ready) {
    ready = sql`create table if not exists enquiries (
      id uuid primary key default gen_random_uuid(),
      created_at timestamptz not null default now(),
      division text not null,
      name text not null,
      email text not null,
      phone text, organisation text, age_group text, location text,
      enquiry_type text, message text not null, source_url text,
      status text not null default 'new', owner text, notes text
    )`.catch((e) => { ready = undefined; throw e; });
  }
  return ready;
}

export const json = (data, status = 200, extra = {}) => new Response(JSON.stringify(data), {
  status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...extra },
});
