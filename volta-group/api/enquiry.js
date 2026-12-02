// Public endpoint: every Volta site posts its enquiry form here. It can only add an enquiry, never read one.
import { sql, ensure, json, DIVISIONS } from './_db.js';

const ALLOWED = [
  'https://voltasports.co.uk', 'https://www.voltasports.co.uk', 'https://voltasports.com', 'https://www.voltasports.com',
  'https://voltamanagement.co.uk', 'https://www.voltamanagement.co.uk', 'https://voltaconsultancy.co.uk', 'https://www.voltaconsultancy.co.uk',
  'https://voltaintelligence.co.uk', 'https://www.voltaintelligence.co.uk', 'https://teamvolta.uk',
  'https://volta-group.vercel.app', 'https://team-volta.vercel.app', 'https://volta-management.vercel.app',
  'https://volta-consultancy.vercel.app', 'https://volta-intelligence.vercel.app', 'https://volta-africa.vercel.app',
];

function cors(request) {
  const origin = request.headers.get('origin') || '';
  return {
    'Access-Control-Allow-Origin': ALLOWED.includes(origin) ? origin : ALLOWED[0],
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Vary': 'Origin',
  };
}

const clip = (v, n) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, n) : null);

export function OPTIONS(request) {
  return new Response(null, { status: 204, headers: cors(request) });
}

export async function POST(request) {
  const h = cors(request);
  let b;
  try { b = await request.json(); } catch (e) { return json({ error: 'Bad request' }, 400, h); }
  const division = clip(b && b.division, 20);
  const name = clip(b && b.name, 120);
  const email = clip(b && b.email, 200);
  const message = clip(b && b.message, 4000);
  if (!DIVISIONS[division] || !name || !message || !email || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
    return json({ error: 'Please check the form and try again.' }, 400, h);
  }
  try {
    await ensure();
    await sql`insert into enquiries (division, name, email, phone, organisation, age_group, location, enquiry_type, message, source_url)
      values (${division}, ${name}, ${email}, ${clip(b.phone, 40)}, ${clip(b.organisation, 160)}, ${clip(b.age_group, 40)},
              ${clip(b.location, 80)}, ${clip(b.enquiry_type, 80)}, ${message}, ${clip(b.source_url, 400)})`;
    return json({ ok: true }, 201, h);
  } catch (e) {
    return json({ error: 'Not saved' }, 502, h);
  }
}
