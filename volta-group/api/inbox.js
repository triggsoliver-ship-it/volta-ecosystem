// Private inbox API for the Volta partner hub. Protected by middleware.js (partner password).
import { sql, ensure, json, DIVISIONS, REPLY_FROM } from './_db.js';

export async function GET() {
  try {
    await ensure();
    const rows = await sql`select * from enquiries order by created_at desc limit 500`;
    return json(rows.map((r) => ({ ...r, division_name: DIVISIONS[r.division] || r.division, reply_from: REPLY_FROM,
      owner: r.owner || '', notes: r.notes || '' })));
  } catch (e) { return json({ error: 'Inbox unavailable' }, 502); }
}

export async function POST(request) {
  let b;
  try { b = await request.json(); } catch (e) { return json({ error: 'Bad request' }, 400); }
  const statuses = ['new', 'contacted', 'qualified', 'won', 'closed'];
  if (!b || typeof b.id !== 'string' || !/^[0-9a-f-]{36}$/i.test(b.id) || !statuses.includes(b.status)) return json({ error: 'Bad request' }, 400);
  try {
    await ensure();
    await sql`update enquiries set status = ${b.status}, owner = ${(b.owner || '').slice(0, 60) || null},
      notes = ${(b.notes || '').slice(0, 1000) || null} where id = ${b.id}`;
    return json({ ok: true });
  } catch (e) { return json({ error: 'Update failed' }, 502); }
}
