// Staff access for Volta Intelligence: personal access codes with roles, and what each role may see and do.
// Until the first staff member is added, everyone behind the partner password is treated as admin (set-up mode).
import { createHash, randomBytes } from 'node:crypto';
import { sql } from './_db.js';

export const ROLES = {
  admin: 'Admin: everything, including staff access',
  staff: 'Staff: everything except staff access',
  analyst: 'Analyst: players, clubs, snapshots and reports. No contact details, fees or deal terms',
  viewer: 'Viewer: read only. No contact details, fees, deal terms or communication logs',
};
const CONTACT_KEYS = ['email', 'phone', 'linkedin', 'agent_email', 'agent_phone', 'contact_email', 'opt_out_note'];
const MONEY_KEYS = ['asking_amount', 'asking_currency', 'asking_source', 'asking_on', 'quoted_price', 'fee_cap', 'fee_cap_eur', 'budget_band', 'fee_min', 'fee_max', 'wage_min', 'wage_max', 'retainer', 'success_fee', 'fee_terms', 'price'];
const COMMS_KEYS = ['log', 'communication', 'entries', 'outreach'];
const ANALYST_ACTIONS = ['snapshot_save', 'report_save', 'valuation_add', 'interaction_add', 'shortlist_add', 'shortlist_update', 'shortlist_remove',
  'search_save', 'search_delete', 'import', 'logout'];

export const hash = (code) => createHash('sha256').update('volta-intel:' + String(code).trim().toUpperCase()).digest('hex');
export function newCode() {
  const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const b = randomBytes(15);
  let s = '';
  for (let i = 0; i < 15; i++) s += A[b[i] % A.length];
  return s.match(/.{5}/g).join('-');
}
function cookie(request, name) {
  const m = (request.headers.get('cookie') || '').match(new RegExp('(?:^|;\\s*)' + name + '=([^;]+)'));
  return m ? decodeURIComponent(m[1]) : null;
}
export async function staffByCode(code) {
  if (!code) return null;
  const [s] = await sql`select id, name, role from intel_staff where code_hash = ${hash(code)} and active`;
  if (s) sql`update intel_staff set last_seen = now() where id = ${s.id}`.catch(() => {});
  return s || null;
}
export async function getStaff(request) {
  const [{ n }] = await sql`select count(*)::int n from intel_staff where active`;
  if (n === 0) return { id: null, name: null, role: 'admin', setup: true };
  return staffByCode(cookie(request, 'vi_code') || request.headers.get('x-volta-code'));
}
export function can(role, action) {
  if (role === 'admin') return true;
  if (role === 'staff') return !String(action).startsWith('staff_');
  if (role === 'analyst') return ANALYST_ACTIONS.includes(action);
  return action === 'logout';
}
export function redact(role, data) {
  if (role === 'admin' || role === 'staff') return data;
  const drop = new Set([...CONTACT_KEYS, ...MONEY_KEYS, ...(role === 'viewer' ? COMMS_KEYS : []), 'opportunities']);
  const walk = (v) => {
    if (Array.isArray(v)) return v.map(walk);
    if (v && typeof v === 'object' && !(v instanceof Date)) {
      const o = {};
      for (const k of Object.keys(v)) if (!drop.has(k)) o[k] = walk(v[k]);
      return o;
    }
    return v;
  };
  return walk(data);
}
export const loginCookie = (code) => `vi_code=${encodeURIComponent(code)}; Path=/; Max-Age=${90 * 86400}; HttpOnly; Secure; SameSite=Lax`;
export const logoutCookie = 'vi_code=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Lax';
