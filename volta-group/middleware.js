import { next } from '@vercel/functions';
import { neon } from '@neondatabase/serverless';

export const config = { matcher: ["/partners", "/partners/:path*", "/api/inbox", "/api/partner", "/api/intel", "/api/intel-sync"] };

function unauthorised() {
  return new Response('Volta partner area. Sign in with the partner password, or for Volta Intelligence with your own access code (any username).', {
    status: 401,
    headers: { 'WWW-Authenticate': 'Basic realm="Volta partners", charset="UTF-8"', 'Cache-Control': 'no-store' },
  });
}
const same = (a, b) => { if (a.length !== b.length) return false; let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i); return d === 0; };
const CODE = /^[A-Za-z0-9]{5}-[A-Za-z0-9]{5}-[A-Za-z0-9]{5}$/;
// Volta Intelligence staff can use their own access code instead of the shared partner password.
async function staffCode(code) {
  if (!CODE.test(code || '') || !process.env.DATABASE_URL) return false;
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('volta-intel:' + code.trim().toUpperCase()));
  const h = Array.from(new Uint8Array(buf), (x) => x.toString(16).padStart(2, '0')).join('');
  try { const r = await neon(process.env.DATABASE_URL)`select 1 from intel_staff where code_hash = ${h} and active limit 1`; return r.length > 0; } catch (e) { return false; }
}
const intelPath = (p) => p.startsWith('/partners/intelligence') || p === '/api/intel' || p === '/api/intel-sync';
const pass = (extra = {}) => next({ headers: { 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow', ...extra } });

export default async function middleware(request) {
  const expected = process.env.PARTNER_PASSWORD || '';
  const path = new URL(request.url).pathname;
  const header = request.headers.get('authorization') || '';
  let password = '';
  if (header.startsWith('Basic ')) { try { const d = atob(header.slice(6)); password = d.slice(d.indexOf(':') + 1); } catch (e) {} }
  if (expected && password && same(password, expected)) return pass();
  if (intelPath(path)) {
    const m = (request.headers.get('cookie') || '').match(/(?:^|;\s*)vi_code=([^;]+)/);
    const fromCookie = m ? decodeURIComponent(m[1]) : '';
    if (fromCookie && await staffCode(fromCookie)) return pass();
    if (password && await staffCode(password)) {
      return pass({ 'Set-Cookie': 'vi_code=' + encodeURIComponent(password.trim().toUpperCase()) + '; Path=/; Max-Age=' + 90 * 86400 + '; HttpOnly; Secure; SameSite=Lax' });
    }
  }
  return unauthorised();
}
