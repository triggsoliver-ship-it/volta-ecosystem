// Branded Volta report page: https://voltasports.co.uk/r/<token>. Same look for every report; "Download PDF" prints to A4.
// Anyone with the link can open it (the token is long and random); pages are never indexed.
import { ensurePro, getDocument } from './_intel_pro.js';

const esc = (v) => String(v == null ? '' : v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const txt = (v) => esc(v).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>').replace(/\n/g, '<br>');
const url = (u) => (/^https:\/\/[^\s"'<>]+$/.test(String(u || '')) ? esc(u) : '');
const pad = (n) => String(n).padStart(2, '0');
const ord = (n) => { n = Number(n); if (!Number.isFinite(n)) return esc(n); const s = ['th', 'st', 'nd', 'rd'], v = n % 100; return n + (s[(v - 20) % 10] || s[v] || s[0]); };
const fmtDate = (d) => { const x = new Date(String(d || '') + (String(d).length === 10 ? 'T12:00:00Z' : '')); return isNaN(x) ? esc(d || '') : x.toLocaleDateString('en-GB', { day: '2-digit', month: 'long', year: 'numeric', timeZone: 'Europe/London' }).toUpperCase(); };

const THEMES = {
  intelligence: { brand: 'VOLTA', sub: 'INTELLIGENCE', ink: '#101F35', accent: '#C9A24B', accent2: '#94702B', paper: '#F3F4F2', good: '#087E75', bad: '#A34243', line: '#DCE2E6' },
  management: { brand: 'VOLTA', sub: 'MANAGEMENT', ink: '#062D27', accent: '#12825F', accent2: '#0B5E45', paper: '#F5F6F2', good: '#12825F', bad: '#A34243', line: '#DDE5DE', hi: '#4EE2AC' },
};
const LABEL = { pre_match: 'Match intelligence', club_review: 'Club intelligence', player_profile: 'Player profile', league_comparison: 'League comparison', custom: 'Volta intelligence' };

function logo(t) {
  return `<div class="logo"><svg viewBox="0 0 64 64" aria-hidden="true"><path d="M10 10h14l8 30 8-30h14L40 56H24z" fill="${t.accent}"/></svg><span><b>${t.brand}</b><i>${t.sub}</i></span></div>`;
}

function rankCell(rank, pool) { return rank == null || rank === '' ? '' : `<span class="rk">${ord(rank)}${pool ? ' / ' + esc(pool) : ''}</span>`; }

function block(b, ctx) {
  if (!b || typeof b !== 'object') return '';
  const h = b.title ? `<h3>${txt(b.title)}</h3>` : '';
  const note = b.note ? `<p class="note">${txt(b.note)}</p>` : '';
  switch (b.type) {
    case 'text': return `<div class="blk">${h}<p>${txt(b.text)}</p>${note}</div>`;
    case 'kpis': return `<div class="blk">${h}<div class="kpis n${Math.min((b.items || []).length, 4)}">${(b.items || []).slice(0, 4).map((k) =>
      `<div class="kpi ${k.tone === 'bad' ? 'bad' : k.tone === 'good' ? 'good' : ''}"><small>${txt(k.label)}</small><strong>${txt(k.value)}</strong><span>${txt(k.note)}</span></div>`).join('')}</div>${note}</div>`;
    case 'ranks': {
      const of = Number(b.of) || 0;
      return `<div class="blk card">${h}<div class="ranks">${(b.items || []).map((r) => {
        const pos = of > 1 ? Math.max(0, Math.min(100, ((Number(r.rank) - 1) / (of - 1)) * 100)) : 0;
        const tone = of && Number(r.rank) <= of / 3 ? 'good' : of && Number(r.rank) > (of * 2) / 3 ? 'bad' : 'mid';
        return `<div class="rrow"><span>${txt(r.label)}</span><div class="track"><i class="${tone}" style="left:${pos.toFixed(1)}%"></i></div><b class="${tone}">${ord(r.rank)}${of ? ' / ' + of : ''}</b></div>`;
      }).join('')}</div><p class="note">${b.note ? txt(b.note) : '1st = strongest. Not a league-table position.'}</p></div>`;
    }
    case 'cards': return `<div class="blk">${h}<div class="cards n${Math.min((b.items || []).length, 3)}">${(b.items || []).map((c, i) =>
      `<div class="crd">${b.numbered ? `<em>${pad(i + 1)}</em>` : ''}<h4>${txt(c.title)}</h4><p>${txt(c.text)}</p></div>`).join('')}</div>${note}</div>`;
    case 'list': return `<div class="blk">${h}<ul class="lst">${(b.items || []).map((x) => `<li>${txt(x)}</li>`).join('')}</ul>${note}</div>`;
    case 'callout': return `<div class="blk callout ${b.tone === 'light' ? 'light' : ''}">${b.title ? `<h4>${txt(b.title)}</h4>` : ''}<p>${txt(b.text)}</p></div>`;
    case 'compare': return `<div class="blk">${h}<table class="tbl cmp"><thead><tr><th></th><th>${txt(b.left_label)}</th><th>${txt(b.right_label)}</th></tr></thead><tbody>${(b.rows || []).map((r) =>
      `<tr><td>${txt(r.label)}</td><td><b>${txt(r.left)}</b> ${rankCell(r.left_rank, b.of)}</td><td><b>${txt(r.right)}</b> ${rankCell(r.right_rank, b.of)}</td></tr>`).join('')}</tbody></table>${note}</div>`;
    case 'table': return `<div class="blk">${h}<table class="tbl"><thead><tr>${(b.columns || []).map((c) => `<th>${txt(c)}</th>`).join('')}</tr></thead><tbody>${(b.rows || []).map((r) =>
      `<tr>${(Array.isArray(r) ? r : []).map((c, i) => {
        const o = c && typeof c === 'object' ? c : { v: c };
        return `<td class="${o.top ? 'top' : ''}${i === 0 ? ' first' : ''}">${txt(o.v)}${o.sub ? `<small>${txt(o.sub)}</small>` : ''}</td>`;
      }).join('')}</tr>`).join('')}</tbody></table>${note}</div>`;
    case 'columns': return `<div class="cols">${(b.blocks || []).slice(0, 2).map((x) => `<div>${block(x, ctx)}</div>`).join('')}</div>`;
    case 'image': return url(b.url) ? `<figure class="blk"><img src="${url(b.url)}" alt="${esc(b.caption || '')}">${b.caption ? `<figcaption>${txt(b.caption)}</figcaption>` : ''}</figure>` : '';
    case 'priorities': return `<div class="blk dark">${b.title ? `<small>${txt(b.title)}</small>` : ''}<div class="cards n${Math.min((b.items || []).length, 3)}">${(b.items || []).map((c, i) =>
      `<div><h4>${pad(i + 1)} ${txt(c.title)}</h4><p>${txt(c.text)}</p></div>`).join('')}</div></div>`;
    default: return '';
  }
}

function render(doc) {
  const c = doc.content || {};
  const t = THEMES[doc.type === 'player_profile' ? 'management' : 'intelligence'];
  const label = c.label || LABEL[doc.type] || LABEL.custom;
  const pages = (c.pages || []).slice(0, 12);
  const total = pages.length;
  const head = (i) => `<header class="phead">${logo(t)}<div class="tr"><b>${txt(label)}</b><span>${c.prepared_for ? 'PREPARED FOR ' + txt(String(c.prepared_for).toUpperCase()) : ''}${c.prepared_for && c.date ? ' | ' : ''}${c.date ? fmtDate(c.date) : ''}</span></div></header>`;
  const foot = (p, i) => `<footer><span>${t.brand} ${t.sub} / ${txt(c.title)}</span><span>${txt(p.kicker || '')}</span><span>${pad(i + 1)} / ${pad(total)}</span></footer>`;
  const body = pages.map((p, i) => {
    const hero = i === 0
      ? `<section class="hero"><div><small>${txt(c.kicker || label)}</small><h1>${txt(c.title)}</h1>${c.meta_line ? `<p class="meta">${txt(c.meta_line)}</p>` : ''}${c.headline ? `<h2>${txt(c.headline)}</h2>` : ''}${c.intro ? `<p>${txt(c.intro)}</p>` : ''}</div>${url(c.image_url) ? `<img src="${url(c.image_url)}" alt="">` : ''}</section>`
      : `<section class="band"><small>${pad(i + 1)} | ${txt(p.kicker || '')}</small><h2>${txt(p.title || '')}</h2>${p.intro ? `<p>${txt(p.intro)}</p>` : ''}</section>`;
    const first = i === 0 && (p.title || p.intro) ? `<div class="lead">${p.title ? `<h2>${txt(p.title)}</h2>` : ''}${p.intro ? `<p>${txt(p.intro)}</p>` : ''}</div>` : '';
    const src = i === total - 1 && c.sources ? `<div class="sources"><h4>Sources &amp; interpretation</h4><p>${txt(c.sources)}</p></div>` : '';
    return `<article class="page">${head(i)}${hero}<div class="inner">${first}${(p.blocks || []).map((b) => block(b, { t })).join('')}${src}</div>${foot(p, i)}</article>`;
  }).join('');
  return `<!doctype html><html lang="en-GB"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow">
<title>${esc(c.title)} | ${t.brand} ${t.sub[0] + t.sub.slice(1).toLowerCase()}</title><link rel="icon" href="/favicon.svg">
<style>
@font-face{font-family:Montserrat;src:url(/fonts/montserrat.woff2) format('woff2');font-weight:100 900;font-display:swap}
@font-face{font-family:'Public Sans';src:url(/fonts/public-sans.woff2) format('woff2');font-weight:100 900;font-display:swap}
:root{--ink:${t.ink};--ac:${t.accent};--ac2:${t.accent2};--paper:${t.paper};--good:${t.good};--bad:${t.bad};--line:${t.line};--hi:${t.hi || t.accent}}
*{box-sizing:border-box;margin:0;padding:0}
body{background:#cfd3d6;font:9.6pt/1.45 'Public Sans',system-ui,sans-serif;color:var(--ink);-webkit-print-color-adjust:exact;print-color-adjust:exact}
.bar{position:sticky;top:0;z-index:5;display:flex;gap:12px;justify-content:center;align-items:center;padding:10px;background:var(--ink);color:#fff;font:600 13px 'Public Sans',sans-serif}
.bar button{font:inherit;background:var(--ac);color:var(--ink);border:0;border-radius:6px;padding:8px 16px;cursor:pointer}
.bar button:focus-visible{outline:3px solid #fff;outline-offset:2px}
.page{width:210mm;min-height:297mm;margin:18px auto;background:var(--paper);position:relative;display:flex;flex-direction:column;box-shadow:0 6px 30px rgba(16,31,53,.18);break-after:page}
.phead{display:flex;justify-content:space-between;align-items:center;padding:9mm 12mm 5mm;background:#fff}
.logo{display:flex;align-items:center;gap:8px}.logo svg{width:30px;height:30px}.logo span{display:flex;flex-direction:column;line-height:1}
.logo b{font:800 15pt Montserrat,sans-serif;letter-spacing:.04em}.logo i{font:600 6.5pt Montserrat,sans-serif;letter-spacing:.32em;color:var(--ac2);font-style:normal;margin-top:3px}
.tr{text-align:right;display:flex;flex-direction:column;gap:3px}.tr b{font:700 7.5pt Montserrat,sans-serif;letter-spacing:.16em;text-transform:uppercase}.tr span{font-size:7pt;color:#5b6577;letter-spacing:.06em}
.hero{background:var(--ink);color:#fff;padding:9mm 12mm 10mm;display:flex;gap:8mm;align-items:center;border-left:6px solid var(--ac)}
.hero>div{flex:1}.hero img{width:42mm;max-height:48mm;object-fit:contain}
.hero small,.band small{font:700 7pt Montserrat,sans-serif;letter-spacing:.14em;color:var(--ac);text-transform:uppercase}
.hero h1{font:800 30pt/1.02 Montserrat,sans-serif;margin:3mm 0 2mm;text-transform:uppercase;letter-spacing:-.01em}
.hero .meta{font:600 8pt 'Public Sans',sans-serif;letter-spacing:.06em;color:#c9d1dc;margin-bottom:3mm;text-transform:uppercase}
.hero h2{font:700 14pt Montserrat,sans-serif;color:${t.hi ? 'var(--hi)' : '#fff'};margin-bottom:2mm}.hero p{color:#dfe5ec;max-width:120mm}
.band{background:var(--ink);color:#fff;padding:7mm 12mm;border-left:6px solid var(--ac)}.band h2{font:800 19pt/1.1 Montserrat,sans-serif;margin:2mm 0}.band p{color:#dfe5ec;max-width:150mm}
.inner{padding:7mm 12mm 4mm;flex:1;display:flex;flex-direction:column;gap:5mm}
.lead h2{font:800 15pt Montserrat,sans-serif;margin-bottom:1.5mm}.lead p{max-width:170mm}
h3{font:800 11.5pt Montserrat,sans-serif;margin-bottom:2.5mm}h4{font:700 9.5pt Montserrat,sans-serif;margin-bottom:1mm}
.note{font-size:7pt;color:#5b6577;margin-top:2mm}
.card{background:#fff;padding:5mm;border-radius:3px}
.kpis{display:grid;gap:4mm}.kpis.n2{grid-template-columns:1fr 1fr}.kpis.n3{grid-template-columns:repeat(3,1fr)}.kpis.n4{grid-template-columns:repeat(4,1fr)}
.kpi{background:#fff;border-left:4px solid var(--ac);padding:4mm}.kpi.good{border-color:var(--good)}.kpi.bad{border-color:var(--bad)}
.kpi small{display:block;font:700 6.5pt Montserrat,sans-serif;letter-spacing:.1em;text-transform:uppercase;color:#5b6577}.kpi strong{display:block;font:800 22pt/1.15 Montserrat,sans-serif;margin:1.5mm 0}.kpi span{font-size:7pt;color:#5b6577}
.ranks{display:flex;flex-direction:column;gap:3mm}.rrow{display:grid;grid-template-columns:28mm 1fr 20mm;align-items:center;gap:4mm;font-size:8.5pt}
.track{height:4px;background:var(--line);border-radius:2px;position:relative}.track i{position:absolute;top:50%;width:11px;height:11px;border-radius:50%;transform:translate(-50%,-50%);background:var(--ac2)}
.track i.good,.rrow b.good{background:var(--good)}.track i.bad{background:var(--bad)}.rrow b{text-align:right;font:700 8pt Montserrat,sans-serif;background:none!important}.rrow b.good{color:var(--good)}.rrow b.bad{color:var(--bad)}.rrow b.mid{color:var(--ac2)}
.cards{display:grid;gap:4mm}.cards.n1{grid-template-columns:1fr}.cards.n2{grid-template-columns:1fr 1fr}.cards.n3{grid-template-columns:repeat(3,1fr)}
.crd{background:#fff;padding:4mm;border-top:3px solid var(--ac)}.crd em{font:800 9pt Montserrat,sans-serif;color:var(--ac2);font-style:normal;display:block;margin-bottom:1mm}.crd p{font-size:8.5pt;color:#334}
.lst{padding-left:4mm}.lst li{margin:1mm 0}
.callout{background:#fff;border-left:4px solid var(--ac);padding:4mm 5mm}.callout:not(.light){background:var(--ink);color:#fff}.callout:not(.light) h4{color:var(--ac)}
.dark{background:var(--ink);color:#fff;padding:5mm;border-radius:3px}.dark small{font:700 7pt Montserrat,sans-serif;letter-spacing:.14em;color:var(--ac);text-transform:uppercase;display:block;margin-bottom:3mm}.dark p{color:#dfe5ec;font-size:8.5pt}
.tbl{width:100%;border-collapse:collapse;background:#fff;font-size:8.3pt}.tbl th{background:var(--ink);color:#fff;font:700 7pt Montserrat,sans-serif;letter-spacing:.05em;text-align:left;padding:2.2mm 2.5mm;vertical-align:bottom}
.tbl td{padding:2mm 2.5mm;border-bottom:1px solid var(--line);vertical-align:top}.tbl td.first{font-weight:700}.tbl td small{display:block;font-weight:400;font-size:6.8pt;color:#5b6577}
.tbl td.top{background:var(--good);color:#fff;font-weight:700;text-align:center}.tbl td:not(.first){text-align:center}.cmp td:not(:first-child){text-align:left}
.rk{font-size:7pt;color:#5b6577;margin-left:1.5mm}
.cols{display:grid;grid-template-columns:1fr 1fr;gap:6mm}.cols .cards{grid-template-columns:1fr!important;gap:2.5mm}.cols>div{display:flex;flex-direction:column;gap:5mm}
figure img{width:100%;border-radius:3px}figcaption{font-size:7pt;color:#5b6577;margin-top:1.5mm}
.sources{border-top:1px solid var(--line);padding-top:3mm;font-size:6.8pt;color:#5b6577}.sources h4{font-size:7pt}
footer{display:flex;justify-content:space-between;padding:4mm 12mm 7mm;font:700 6.5pt Montserrat,sans-serif;letter-spacing:.1em;text-transform:uppercase;border-top:1px solid var(--line);margin:0 12mm;padding-left:0;padding-right:0}
@page{size:A4;margin:0}
@media print{body{background:none}.bar{display:none}.page{margin:0;box-shadow:none;min-height:297mm}}
@media screen and (max-width:820px){.page{width:100%;min-height:auto}.kpis,.cards,.cols{grid-template-columns:1fr!important}.hero{flex-direction:column}}
</style></head><body>
<div class="bar"><span>${esc(c.title)}${doc.version > 1 ? ' (version ' + doc.version + ')' : ''}</span><button onclick="window.print()">Download PDF</button></div>
${body}
</body></html>`;
}

export async function GET(request) {
  const token = new URL(request.url).searchParams.get('t');
  await ensurePro();
  const doc = await getDocument(token);
  if (!doc) return new Response('This report link is not valid.', { status: 404, headers: { 'content-type': 'text/plain; charset=utf-8', 'x-robots-tag': 'noindex' } });
  return new Response(render(doc), { headers: { 'content-type': 'text/html; charset=utf-8', 'x-robots-tag': 'noindex, nofollow', 'cache-control': 'private, no-store' } });
}
export { render };
