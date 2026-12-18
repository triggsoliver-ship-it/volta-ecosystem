import os, sys, json, shutil, re
sys.path.insert(0, os.path.dirname(__file__))
from shared import *
from data import FIXTURES, TRACK, TEAM_JOURNEYS, MANAGEMENT_JOURNEYS, MEDIA_MIX
import topics as TP

OUT = os.path.join(os.path.dirname(__file__), "..", "sites")
G, T, M, C, I, A = [SITES[k] for k in ORDER]
GROUP_URL = G["url"]
PARTNERS_URL = GROUP_URL + "/partners"

TEAM_DISCLAIMER = ("Team Volta operates as an independent player development and training organisation. "
                   "Participation does not guarantee professional opportunities or representation. Any introductions to "
                   "professional advisory or representation services are entirely optional, arranged separately and subject "
                   "to applicable regulations and necessary consents.")


def write(site_key, html, path="index.html", extra=None, protect=None):
    d = os.path.join(OUT, site_key)
    p = os.path.join(d, path)
    os.makedirs(os.path.dirname(p), exist_ok=True)
    html = re.sub(r'<p class="kicker">.*?</p>', '', html)
    html = re.sub(r'<span class="draft">.*?</span>', '', html)
    html = html.replace(" ↗", "").replace("↗", "")
    if HERO_IMG.get(site_key):
        big, small = photo(HERO_IMG[site_key], 2200), photo(HERO_IMG[site_key], 900)
        html = html.replace('<section class="hero">', f'<section class="hero" style="--img:url({big});--img-s:url({small})">', 1)
        html = html.replace('<link rel="preload" href="/fonts/montserrat.woff2"', f'<link rel="preconnect" href="https://images.unsplash.com">\n<link rel="preload" as="image" href="{big}" media="(min-width:761px)" fetchpriority="high">\n<link rel="preload" as="image" href="{small}" media="(max-width:760px)" fetchpriority="high">\n<link rel="preload" href="/fonts/montserrat.woff2"', 1)
    if path == "index.html" and site_key == "volta-group":
        cards = ""
        for kk in ("team-volta", "volta-management", "volta-consultancy", "volta-intelligence"):
            for t in TP.TOPICS[kk]:
                cards += f'<a class="cell rel" href="{SITES[kk]["url"]}/{t["slug"]}"><h3>{t["h1"]}</h3><p>{SITES[kk]["name"]}: {t["card"]}</p></a>'
        html = html.replace('<section class="sec" id="ecosystem">', f'<section class="sec alt" id="popular"><div class="wrap"><div class="head"><h2>Popular pages.</h2></div><div class="grid g3">{cards}</div></div></section>\n<section class="sec" id="ecosystem">', 1)
    if path == "index.html" and site_key not in NOINDEX_SITES:
        s_ = SITES[site_key]
        lines = [f"# {s_['name']}", "", f"> {s_['tag']}. Part of Volta Sports.", "",
                 f"Contact: athletemanagement@voltasports.com", f"Address: Team Volta Ltd, 46 Cranbury Road, Reading, Berkshire RG30 2XD, United Kingdom", "",
                 "## Pages", f"- [{s_['name']} home]({s_['url']}/)"]
        lines += [f"- [{t['h1']}]({s_['url']}/{t['slug']}): {t['desc']}" for t in TP.TOPICS.get(site_key, [])]
        lines += ["", "## Other Volta sites"] + [f"- [{SITES[o]['name']}]({SITES[o]['url']}/): {SITES[o]['tag']}" for o in ORDER if o != site_key and o not in NOINDEX_SITES]
        open(os.path.join(d, "llms.txt"), "w").write("\n".join(lines) + "\n")
    if path == "index.html" and TP.TOPICS.get(site_key):
        html = html.replace('<section class="sec" id="ecosystem">', TP.topics_block(site_key) + '<section class="sec" id="ecosystem">', 1)
    open(p, "w").write(html)
    if path == "index.html":
        open(os.path.join(d, "sitemap.xml"), "w").write(sitemap(site_key, ["/"] + ["/" + t["slug"] for t in TP.TOPICS.get(site_key, [])]))
        open(os.path.join(d, "robots.txt"), "w").write(robots(site_key))
        open(os.path.join(d, "vercel.json"), "w").write(VERCEL_JSON)
        shutil.copytree(os.path.join(os.path.dirname(__file__), "fonts"), os.path.join(d, "fonts"), dirs_exist_ok=True)
        # Google Search Console ownership file (same file for every site on Oli's Google account). Do not remove.
        open(os.path.join(d, "googlea33b0815e7fc268d.html"), "w").write("google-site-verification: googlea33b0815e7fc268d.html")
        open(os.path.join(d, f"{INDEXNOW_KEY}.txt"), "w").write(INDEXNOW_KEY)
        open(os.path.join(d, "favicon.svg"), "w").write(favicon_svg(SITES[site_key]["accent"]))
    if protect is not None:
        open(os.path.join(d, "middleware.js"), "w").write(middleware_js(protect))
        open(os.path.join(d, "package.json"), "w").write(PACKAGE_JSON)
    for name, content in (extra or {}).items():
        q = os.path.join(d, name)
        os.makedirs(os.path.dirname(q), exist_ok=True)
        open(q, "w").write(content)


def ribbon(items, sep="◆"):
    return ""


def stats(track, dark=False):
    cells = "".join(f'<div class="stat"><b>{n}</b><span>{l}</span></div>' for n, l in track)
    return f'<div class="grid g4">{cells}</div>'


def alloc_bar():
    cols = [T["accent"], "#121212", GOLD, "#6E6A62", "#14355E"]
    bar = "".join(f'<div style="width:{p}%;background:{c}">{p}%</div>' for (p, _), c in zip(MEDIA_MIX, cols))
    leg = "".join(f'<div><i style="background:{c}"></i>{l}</div>' for (_, l), c in zip(MEDIA_MIX, cols))
    return f'<div class="alloc">{bar}</div><div class="legend" style="grid-template-columns:repeat(5,1fr)">{leg}</div>'


def fixtures_archive():
    rows = ""
    for year in sorted(FIXTURES):
        chips = "".join(f'<span>{opp}<small>{when}</small></span>' for opp, when in FIXTURES[year])
        rows += f'<div class="yr"><b>{year}</b><div class="fx">{chips}</div></div>'
    return rows, sum(len(v) for v in FIXTURES.values())


def fixture_board(n_show=6):
    flat = []
    for year in sorted(FIXTURES, reverse=True):
        for opp, when in reversed(FIXTURES[year]):
            day, _, grp = when.partition(" · ")
            flat.append((opp, f"{day} {year}" if day[:1].isdigit() else f"{day} {year}".replace(f"{year} {year}", str(year)), grp))
    total = len(flat)
    rows = "".join(f'<li><span>Team Volta v<b>{o}{" " + g if g else ""}</b></span><time>{d}</time></li>' for o, d, g in flat[:n_show])
    return f'<div class="board"><h2>Latest showcase fixtures</h2><ol>{rows}</ol><a href="#archive">See all {total} fixtures since 2020</a></div>'


def journeys(items, label):
    out = ""
    for it in items:
        steps = " → ".join(x for x in it[:3] if x)
        who = it[3] if len(it) > 3 else ""
        out += f'<div class="journey"><div class="path">{steps}</div><div class="who">{label}{" · " + who if who else ""}</div></div>'
    return f'<div class="grid g3">{out}</div>'


# =================================================================== VOLTA SPORTS (public front door)
def hub_public():
    k = "volta-group"
    links = [("#divisions", "Divisions"), ("#record", "Track record"), ("#values", "Values")]
    h = head(k, "Volta Sports | Football Development and Advisory",
             "Volta Sports brings together Team Volta player development and assessments, Volta Management athlete representation, and Volta Consultancy football investment advisory.")
    h += header(k, links)
    h += f"""<section class="hero"><div class="wrap">
<div><p class="kicker">Volta Sports</p>
<h1>Developed, not just discovered.</h1>
<p class="lede" style="margin-top:26px">Volta trains young footballers, represents professionals and advises people buying into clubs. Three teams, each with its own job.</p>
<div class="cta"><a class="btn" href="#divisions">Find the right team</a><a class="btn ghost" href="{SHOWCASE_APPLY}">Apply for an assessment</a></div></div>
{v_mark(G['accent'], 'mark', 300, 'big')}
</div></section>
{ribbon(["Development before exposure", "Resilience and character", "Personal responsibility", "The support system", "The right pathway", "Long-term relationships"])}
<section class="sec" id="divisions"><div class="wrap">
<div class="head"><p class="kicker">Divisions</p><h2>Three teams. Pick the one you need.</h2></div>
<div class="grid g3">
<div class="cell" style="border-color:{T['accent']}"><h3>Team Volta</h3><p>Assessment camps, weekly training groups, showcase fixtures against professional academies, analysis and mentoring. For grassroots, academy and released players.</p><p style="margin-top:12px"><a href="{T['url']}/">Visit Team Volta ↗</a> · <a href="{SHOWCASE_APPLY}">Apply for a camp ↗</a></p></div>
<div class="cell" style="border-color:{M['accent']}"><h3>Volta Management</h3><p>Representation and long-term career management for professional and emerging players, with global reach and a full support team around each athlete.</p><p style="margin-top:12px"><a href="{M['url']}/">Visit Volta Management ↗</a></p></div>
<div class="cell" style="border-color:{C['accent']}"><h3>Volta Consultancy</h3><p>Club acquisitions, multi-club ownership, stakeholder management and academy solutions for qualified investors and ownership groups.</p><p style="margin-top:12px"><a href="{C['url']}/">Visit Volta Consultancy ↗</a></p></div>
</div>
<p class="mute" style="margin-top:26px">Each division operates separately. Training with Team Volta never requires or implies representation by Volta Management.</p>
</div></section>
<section class="sec dark" id="record"><div class="wrap">
<div class="head"><p class="kicker">Track record</p><h2>Real opportunities. Proven progression.</h2>
<p class="lede">Since 2020, Team Volta players have tested themselves against academy and club opposition across England.</p></div>
{stats(TRACK)}
</div></section>
{band("photo-1543351611-58f69d7c1781", "A football on a grass pitch at dusk, with a goal in the distance")}
<section class="sec" id="values"><div class="wrap"><div class="split">
<div><p class="kicker">Values</p><h2>What Volta stands for.</h2>
<p class="lede">Volta grew out of community football and education, including the Street to School charity in Ghana. That is still how we work.</p></div>
<div class="grid" style="gap:18px">
<div class="pitch"><h3>Development before exposure</h3><p class="mute">Make players better before presenting them.</p></div>
<div class="pitch"><h3>The support system</h3><p class="mute">Coaches, mentors, family and specialists each have a role.</p></div>
<div class="pitch"><h3>Long-term relationships</h3><p class="mute">We stay with players long after a deal is done.</p></div>
</div></div></div></section>
"""
    h += ecosystem_section(k, title="The Volta sites.")
    h += contact_section(k, "Get in touch.", "For clubs, academies, partners and general enquiries. For assessments, use the Team Volta form or apply directly at showcasetrials.football.",
                         ["General enquiry", "Club or academy", "Partnership or sponsorship", "Media", "Other"])
    h += footer(k, links, "Volta Sports brings together player development, athlete management and football advisory under one set of values.")
    write(k, h, protect=["/partners", "/partners/:path*", "/api/inbox", "/api/partner", "/api/intel", "/api/intel-sync"])


# =================================================================== PARTNER HUB (private)
def hub_partners():
    k = "volta-group"
    links = [("#ecosystem", "Ecosystem"), ("#model", "How it connects"), ("#archive", "Showcase archive"), ("#players", "Player review"), ("#tools", "Tools")]
    h = head(k, "Volta partner hub | Strategy, ecosystem and roadmap", "Private partner hub for the Volta ecosystem.", path="/partners", noindex=True)
    h += header(k, links, home="/partners")
    _, n = fixtures_archive()
    h += f"""<section class="hero"><div class="wrap">
<div><p class="kicker">Partner hub · private</p>
<h1>The whole of Volta, for partners.</h1>
<p class="lede" style="margin-top:26px">The strategy, the full ecosystem, the showcase archive with footage, the player review and the enquiries inbox. Not linked from any public site and not indexed by search engines.</p>
<div class="cta"><a class="btn" href="/partners/intelligence">Open the player database</a><a class="btn ghost" href="/partners/inbox">Open the enquiries inbox</a><a class="btn ghost" href="#ecosystem">See all six sites</a></div></div>
{v_mark(G['accent'], 'mark', 300, 'big')}
</div></section>
"""
    h += ecosystem_section("partners", kicker="The Volta ecosystem", title="Six parts. Who sees what.",
                           intro="Public sites link only to what their audience needs. Team Volta stays separate from representation. Volta Intelligence is a partner preview and Volta Africa is password-protected until the Ghana pilot is agreed.",
                           keys=ORDER)
    h += f"""<section class="sec alt"><div class="wrap">
<div class="head"><p class="kicker">Access</p><h2>Public, preview and private.</h2></div>
<table><thead><tr><th>Site</th><th>Audience</th><th>Access now</th><th>Planned domain</th></tr></thead><tbody>
<tr><td>Volta Sports</td><td>Everyone: the front door</td><td>Public preview</td><td>voltasports.com (voltasports.co.uk redirects)</td></tr>
<tr><td>Partner hub</td><td>Volta partners only</td><td>Password</td><td>voltasports.com/partners</td></tr>
<tr><td>Team Volta</td><td>Players, parents, coaches</td><td>Public preview</td><td>showcasetrials.football (keeps every poster and QR code working)</td></tr>
<tr><td>Volta Management</td><td>Players, clubs, agents</td><td>Public preview</td><td>voltamanagement.co.uk</td></tr>
<tr><td>Volta Consultancy</td><td>Investors and advisers</td><td>Public preview</td><td>voltaconsultancy.co.uk (available to register)</td></tr>
<tr><td>Volta Intelligence</td><td>Partners, then clubs and agencies</td><td>Unlisted preview</td><td>voltaintelligence.ai or .co.uk (.com is taken)</td></tr>
<tr><td>Volta Africa</td><td>Partners only</td><td>Password</td><td>Decided when the pilot is agreed</td></tr>
</tbody></table></div></section>
<section class="sec dark" id="model"><div class="wrap">
<div class="head"><p class="kicker">How it connects</p><h2>Media finds the audience. Intelligence finds the opportunity.</h2>
<p class="lede">Two engines feed each other: Volta Media builds trust and demand; Volta Sports Tech turns validated football needs into software and mandate revenue.</p></div>
<div class="flow" style="border-color:#fff"><div class="on">Insight<small>Data and football stories</small></div><div style="border-color:#fff">Content<small>Trusted football media</small></div><div style="border-color:#fff">Audience<small>Players, agents, clubs, investors</small></div><div style="border-color:#fff">Demand<small>Qualified relationships</small></div><div class="on">Revenue<small>Mandates, subscriptions, services</small></div></div>
<div style="margin-top:44px"><h3 style="margin-bottom:14px">Revised media mix</h3>{alloc_bar()}</div>
</div></section>
<section class="sec" id="archive"><div class="wrap">
<div class="head"><p class="kicker">Showcase archive · footage</p><h2>{n} fixtures against academy and club opposition, 2020 to 2026.</h2>
<p class="lede">Fixtures with a ▶ open the full-match recording. Numbered links open separate recording parts. The public Team Volta site lists these fixtures without footage, because many recordings feature under-18 players.</p></div>
<div class="years" id="pfx"><p class="mute">Loading the footage archive…</p></div></div></section>
<section class="sec alt" id="players"><div class="wrap">
<div class="head"><p class="kicker">Player coaching and analysis · review copy 21 Oct 2026</p><h2>Seventeen player journeys, awaiting each player's consent.</h2>
<p class="lede">Public sites show club milestones only, with no names, until wording and consent are confirmed for each story.</p></div>
<div style="overflow-x:auto"><table><thead><tr><th>Player</th><th>Relationship to Volta</th><th>Club milestones</th><th>Coaching hours</th><th>Analysis hours</th></tr></thead><tbody id="pplayers"><tr><td colspan="5" class="mute">Loading…</td></tr></tbody></table></div>
<p class="mute" style="margin-top:14px">* Two coaching-hour figures differ between the source PDF and its workbook and are pending reconciliation.</p>
</div></section>
<section class="sec" id="tools"><div class="wrap">
<div class="head"><p class="kicker">Tools</p><h2>What partners can use today.</h2></div>
<div class="grid g3">
<div class="cell"><h3>Player database</h3><p>Volta Intelligence: search players across the leagues we track, compare them, and keep shortlists with notes.</p><p style="margin-top:12px"><a href="/partners/intelligence">Open the player database</a></p></div>
<div class="cell"><h3>Enquiries inbox</h3><p>Every enquiry from every Volta site, in one list, organised by division, with status, owner and notes.</p><p style="margin-top:12px"><a href="/partners/inbox">Open the inbox</a></p></div>
<div class="cell"><h3>Launch roadmap</h3><p>Roadmap v2 answers the October partner feedback and sets out the January mandate pilot. It is circulated to partners directly rather than hosted here.</p></div>
<div class="cell"><h3>Partner previews</h3><p><a href="{I['url']}/">Volta Intelligence ↗</a> (unlisted) and <a href="{A['url']}/">Volta Africa ↗</a> (same partner password).</p></div>
</div></div></section>
"""
    h += PARTNER_SCRIPT
    h += footer(k, links, "Private partner hub. Please don't forward the password outside the Volta partnership.", eco_keys=ORDER, home="/partners")
    h = h.replace('<a class="btn" href="#contact">Get in touch</a>', '<a class="btn" href="/partners/inbox">Inbox</a>').replace('<li><a href="#contact">Contact</a></li>', "")
    write(k, h, path="partners/index.html")


PARTNER_SCRIPT = """<script>
(function(){
function esc(s){return (s==null?'':String(s)).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
function safe(u){return /^https:\\/\\/www\\.dropbox\\.com\\//.test(u)?u:'#';}
fetch('/api/partner',{credentials:'same-origin'}).then(function(r){if(!r.ok)throw 0;return r.json();}).then(function(d){
 var fx=d.fixtures||{},html='';
 Object.keys(fx).sort().forEach(function(y){
  html+='<div class="yr"><b>'+esc(y)+'</b><div class="fx">'+fx[y].map(function(f){
   if(!f.links||!f.links.length)return '<span>'+esc(f.opp)+'<small>'+esc(f.when)+'</small></span>';
   if(f.links.length===1)return '<a href="'+safe(f.links[0])+'" target="_blank" rel="noopener">'+esc(f.opp)+'<small>'+esc(f.when)+' ▶</small></a>';
   return '<span>'+esc(f.opp)+'<small>'+esc(f.when)+' · parts</small> '+f.links.map(function(u,i){return '<a href="'+safe(u)+'" target="_blank" rel="noopener" style="padding:2px 6px">'+(i+1)+'</a>';}).join(' ')+'</span>';
  }).join('')+'</div></div>';
 });
 document.getElementById('pfx').innerHTML=html||'<p class="mute">No fixtures stored yet.</p>';
 document.getElementById('pplayers').innerHTML=(d.players||[]).map(function(p){return '<tr><td><b>'+esc(p.name)+'</b></td><td>'+esc(p.rel)+'</td><td>'+esc(p.milestones)+'</td><td>'+esc(p.hours)+'</td><td>To be confirmed</td></tr>';}).join('');
}).catch(function(){
 document.getElementById('pfx').innerHTML='<div class="notice"><b>The archive could not load.</b><p>Refresh the page. Footage and player details are held privately and load after sign-in.</p></div>';
 document.getElementById('pplayers').innerHTML='<tr><td colspan="5">Could not load. Refresh the page.</td></tr>';
});
})();
</script>
"""


def inbox_page():
    k = "volta-group"
    h = head(k, "Volta enquiries inbox", "Private inbox for Volta enquiries.", path="/partners/inbox", noindex=True)
    h += header(k, [("/partners", "Partner hub")], home="/partners").replace('<a class="btn" href="#contact">Get in touch</a>', "")
    divs = [("", "All divisions"), ("group", "Volta Sports"), ("team", "Team Volta"), ("showcase", "Showcases"), ("management", "Volta Management"),
            ("consultancy", "Volta Consultancy"), ("intelligence", "Volta Intelligence"), ("africa", "Volta Africa")]
    opts = "".join(f'<option value="{c}">{n}</option>' for c, n in divs)
    h += """<style>
.inbox{display:grid;gap:14px}.card{border:2px solid var(--ink);border-radius:6px;background:#fff;padding:18px}
.card header{display:flex;flex-wrap:wrap;gap:8px 16px;justify-content:space-between;align-items:baseline;margin-bottom:10px}
.tag{display:inline-block;border-radius:3px;padding:2px 8px;font-size:12px;font-weight:700;color:#fff;background:var(--ink)}
.st-new{background:#A51C24}.st-contacted{background:#14355E}.st-qualified{background:#C8541A}.st-won{background:#0F5F3C}.st-closed{background:#6E6A62}
.meta{font-size:14px;color:var(--ink-2)}.msg{white-space:pre-wrap;margin:10px 0 14px}
.tools{display:flex;flex-wrap:wrap;gap:10px;align-items:end;margin-bottom:22px}.tools label{font-size:13px}
.tools select{margin-top:4px;padding:9px 10px}.edit{display:grid;grid-template-columns:150px 160px 1fr auto;gap:10px;align-items:end}
@media (max-width:760px){.edit{grid-template-columns:1fr 1fr}}.edit input,.edit select{padding:9px 10px;margin-top:4px}
.edit .btn{padding:11px 14px}.counts{display:flex;flex-wrap:wrap;gap:8px;margin-bottom:18px}.counts span{border:1.5px solid var(--ink);border-radius:999px;padding:4px 12px;font-size:13px;font-weight:600}
</style>
<section class="sec"><div class="wrap">
<div class="head"><p class="kicker">Enquiries inbox · private</p><h2>Every Volta enquiry, by division.</h2>
<p class="lede">New enquiries arrive here from every Volta site. Reply from the branded address shown on each card, then update the status so the team knows where it stands.</p></div>
<div class="tools"><label>Division<select id="fdiv">""" + opts + """</select></label>
<label>Status<select id="fst"><option value="">Any status</option><option>new</option><option>contacted</option><option>qualified</option><option>won</option><option>closed</option></select></label>
<button class="btn ghost" id="refresh" type="button">Refresh</button></div>
<div class="counts" id="counts"></div>
<div class="inbox" id="list"><p class="mute">Loading enquiries…</p></div>
</div></section>
<script>
var all=[];
function esc(s){return (s==null?'':String(s)).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
function render(){
 var d=document.getElementById('fdiv').value,s=document.getElementById('fst').value;
 var rows=all.filter(function(r){return (!d||r.division===d)&&(!s||r.status===s);});
 var c={};all.forEach(function(r){c[r.division_name]=(c[r.division_name]||0)+1;});
 document.getElementById('counts').innerHTML=Object.keys(c).map(function(k){return '<span>'+esc(k)+': '+c[k]+'</span>';}).join('')||'';
 var L=document.getElementById('list');
 if(!rows.length){L.innerHTML='<div class="notice"><b>No enquiries match.</b><p>New enquiries from any Volta site will appear here.</p></div>';return;}
 L.innerHTML=rows.map(function(r){
  var subj=encodeURIComponent('Re: your enquiry to '+r.division_name);
  return '<article class="card"><header><div><span class="tag st-'+esc(r.status)+'">'+esc(r.status)+'</span> <b>'+esc(r.name)+'</b> · '+esc(r.division_name)+'</div><span class="meta">'+new Date(r.created_at).toLocaleString('en-GB')+'</span></header>'
  +'<div class="meta">'+esc(r.enquiry_type||'')+(r.organisation?' · '+esc(r.organisation):'')+(r.age_group?' · '+esc(r.age_group):'')+(r.location?' · '+esc(r.location):'')+'</div>'
  +'<div class="msg">'+esc(r.message)+'</div>'
  +'<div class="meta">Email <a href="mailto:'+esc(r.email)+'?subject='+subj+'">'+esc(r.email)+'</a>'+(r.phone?' · Phone '+esc(r.phone):'')+' · Reply from <b>'+esc(r.reply_from)+'</b></div>'
  +'<form class="edit" data-id="'+r.id+'" style="margin-top:14px"><label>Status<select name="status">'+['new','contacted','qualified','won','closed'].map(function(x){return '<option'+(x===r.status?' selected':'')+'>'+x+'</option>';}).join('')+'</select></label>'
  +'<label>Owner<input name="owner" value="'+esc(r.owner)+'" maxlength="60"></label><label>Notes<input name="notes" value="'+esc(r.notes)+'" maxlength="1000"></label><button class="btn" type="submit">Save</button></form></article>';
 }).join('');
}
function load(){
 fetch('/api/inbox',{credentials:'same-origin'}).then(function(r){if(!r.ok)throw new Error(r.status);return r.json();})
 .then(function(j){all=j;render();})
 .catch(function(e){document.getElementById('list').innerHTML='<div class="notice"><b>The inbox could not load.</b><p>Refresh the page. If it keeps happening, the inbox key on Vercel may need resetting.</p></div>';});
}
document.getElementById('fdiv').onchange=render;document.getElementById('fst').onchange=render;document.getElementById('refresh').onclick=load;
document.addEventListener('submit',function(e){
 var f=e.target;if(!f.classList.contains('edit'))return;e.preventDefault();
 var b=f.querySelector('button');b.textContent='Saving…';
 fetch('/api/inbox',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:f.dataset.id,status:f.status.value,owner:f.owner.value,notes:f.notes.value})})
 .then(function(r){if(!r.ok)throw new Error();b.textContent='Saved';var row=all.find(function(x){return x.id===f.dataset.id;});row.status=f.status.value;row.owner=f.owner.value;row.notes=f.notes.value;setTimeout(render,700);})
 .catch(function(){b.textContent='Not saved, retry';});
});
load();
</script>
</body></html>"""
    write(k, h, path="partners/inbox/index.html")


def intel_page():
    k = "volta-group"
    d = os.path.join(os.path.dirname(__file__), "intel")
    h = head(k, "Volta player database", "Private Volta Intelligence player database.", path="/partners/intelligence", noindex=True)
    h += header(k, [("/partners", "Partner hub"), ("/partners/inbox", "Inbox")], home="/partners").replace('<a class="btn" href="#contact">Get in touch</a>', "")
    page = open(os.path.join(d, "page.html")).read()
    page = page.replace("/*@CRM@*/", open(os.path.join(d, "crm.js")).read()).replace("/*@UI2@*/", open(os.path.join(d, "ui2.js")).read()).replace("/*@UI3@*/", open(os.path.join(d, "ui3.js")).read())
    h += page
    write(k, h, path="partners/intelligence/index.html")
    for f in ("intel.js", "intel-sync.js", "_intel_db.js", "_intel_q.js", "mcp.js", "_intel_auth.js", "_intel_crm.js", "_intel_pro.js", "_intel_guide.js", "report-view.js", "intel-nightly.js"):
        shutil.copy(os.path.join(d, f), os.path.join(OUT, k, "api", f))
    vj = os.path.join(OUT, k, "vercel.json")
    import json as _j
    cfg = _j.load(open(vj))
    cfg["functions"] = {"api/intel-sync.js": {"maxDuration": 60}, "api/mcp.js": {"maxDuration": 60}, "api/intel-nightly.js": {"maxDuration": 60}}
    cfg["crons"] = [{"path": "/api/intel-nightly", "schedule": "%d %d * * *" % (m, h)} for h in range(0, 6) for m in (0, 15, 30, 45)]
    cfg["rewrites"] = cfg.get("rewrites", []) + [{"source": "/mcp/:key", "destination": "/api/mcp?key=:key"}, {"source": "/r/:t", "destination": "/api/report-view?t=:t"}]
    open(vj, "w").write(_j.dumps(cfg, indent=2))


API_DB = r"""// Shared database helper. Enquiries live in the Neon Postgres database "volta-enquiries-db"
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
"""


API_ENQUIRY = r"""// Public endpoint: every Volta site posts its enquiry form here. It can only add an enquiry, never read one.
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
"""


API_INBOX = r"""// Private inbox API for the Volta partner hub. Protected by middleware.js (partner password).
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
"""


API_PARTNER = r"""// Partner-only content (player review, showcase footage links), held privately in the database.
// Protected by middleware.js; the database also checks the partner password fingerprint.
export async function GET() {
  try {
    const r = await fetch(`${process.env.SUPABASE_URL}/rest/v1/rpc/partner_content_v1`, {
      method: 'POST',
      headers: { apikey: process.env.SUPABASE_PUBLISHABLE_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify({ p_key: process.env.PARTNER_PASSWORD }),
    });
    if (!r.ok) throw new Error(String(r.status));
    return new Response(await r.text(), { headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
  } catch (e) {
    return new Response(JSON.stringify({ error: 'Unavailable' }), { status: 502, headers: { 'Content-Type': 'application/json' } });
  }
}
"""


# =================================================================== TEAM VOLTA
def team():
    k = "team-volta"
    links = [("#camps", "Assessment camps"), ("#pathway", "Pathway"), ("#record", "Track record"), ("#archive", "Showcases"), ("#parents", "Parents")]
    h = head(k, "Team Volta | Football Assessment Camps and Showcase Fixtures",
             "Football trials for grassroots, academy and released players: two-day assessment camps in Reading and Southampton run by UEFA-qualified coaches, weekly training and showcase fixtures against professional academies. 40+ showcase fixtures, 100+ trials secured.")
    h += header(k, links)
    rows, n = fixtures_archive()
    h += f"""<section class="hero"><div class="wrap">
<div><p class="kicker">Team Volta · Developing excellence</p>
<h1>Developed, not just discovered.</h1>
<p class="lede" style="margin-top:26px">Assessment camps, weekly training and showcase matches against professional academies. For grassroots, academy and released players.</p>
<div class="cta"><a class="btn" href="{SHOWCASE_APPLY}">Apply for an assessment camp</a><a class="btn ghost" href="#pathway">See the pathway</a></div></div>
{fixture_board()}
</div></section>
<section class="sec" id="camps"><div class="wrap"><div class="split">
<div><p class="kicker">Assessment camps</p><h2>Where preparation meets opportunity.</h2>
<p class="lede">Two-day assessment camps run by UEFA-qualified coaches. Strong performers earn selection for a showcase fixture against a professional academy.</p>
<div class="cta"><a class="btn" href="{SHOWCASE_APPLY}">See dates and apply</a></div>
<p class="mute" style="margin-top:14px">Registration is handled at showcasetrials.football.</p></div>
<div class="grid g2" style="gap:18px">
<div class="journey"><div class="path">Southampton</div><div class="who"><a href="https://www.google.com/maps/search/?api=1&query=Ganger+Farm+Sports+Park+Romsey+SO51+0EE" rel="noopener">Ganger Farm Sports Park, Ganger Farm Way, Romsey SO51 0EE</a></div><div class="who">Two-day camp · <a href="{SHOWCASE_APPLY}?showcase-location=southampton">Apply ↗</a></div></div>
<div class="journey"><div class="path">Reading</div><div class="who"><a href="https://www.google.com/maps/search/?api=1&query=Woodford+Park+Leisure+Centre+Woodley+RG5+4LY" rel="noopener">Woodford Park Leisure Centre, Haddon Drive, Woodley, Reading RG5 4LY</a></div><div class="who">Two-day camp · <a href="{SHOWCASE_APPLY}?showcase-location=reading">Apply ↗</a></div></div>
<div class="notice" style="grid-column:1/-1"><b>New locations follow demand.</b><p>Tell us your town or postcode in the form below. Where interest clusters, we add camps.</p></div>
</div></div></div></section>
<section class="sec alt" id="pathway"><div class="wrap">
<div class="head"><p class="kicker">The pathway</p><h2>How the pathway works.</h2>
<p class="lede">Every player gets structured feedback and a realistic next step, whether or not they are selected.</p></div>
<div class="steps">
<div class="step"><div><h3>Assessment</h3><p>Regional assessment camps, identification events and referral assessments. Coaches record fair, structured development feedback for every player.</p></div></div>
<div class="step"><div><h3>Training</h3><p>Weekly training groups, individual technical sessions, strength and conditioning, osteopathy and recovery, training camps and position-specific guidance.</p></div></div>
<div class="step"><div><h3>Showcase</h3><p>Selection for showcase fixtures against professional academies, supported by match analysis, video and development plans.</p></div></div>
<div class="step"><div><h3>Progression</h3><p>As players continue to develop, Team Volta supports their progression towards suitable opportunities within the professional game. Where appropriate, players may also benefit from introductions to additional career development, advisory and professional support through our wider football network.</p></div></div>
</div>
<div class="notice" style="margin-top:28px"><b>Independent player development</b><p>{TEAM_DISCLAIMER}</p></div>
</div></section>
<section class="sec dark" id="record"><div class="wrap">
<div class="head"><p class="kicker">Track record</p><h2>Real opportunities. Proven progression.</h2></div>
{stats(TRACK)}
</div></section>
{band("photo-1711447395363-5595964fd7ab", "A floodlit training pitch at dusk")}
<section class="sec brandband" id="services"><div class="wrap">
<div class="head"><p class="kicker">What we do</p><h2>What players get.</h2></div>
<div class="grid g4">
<div class="cell" style="border-color:#fff"><h3>Training and identification</h3><ul style="color:#fff"><li>Assessment camps and ID events</li><li>Weekly training groups</li><li>Referral assessments</li><li>Showcase selection and fixtures</li></ul></div>
<div class="cell" style="border-color:#fff"><h3>Extra support</h3><ul style="color:#fff"><li>Strength and conditioning</li><li>Osteopathy and recovery</li><li>Individual technical sessions</li><li>Training camps</li></ul></div>
<div class="cell" style="border-color:#fff"><h3>Player analysis</h3><ul style="color:#fff"><li>Match and training analysis</li><li>Video clips and feedback</li><li>Position-specific guidance</li><li>Development plans</li></ul></div>
<div class="cell" style="border-color:#fff"><h3>Mentoring</h3><ul style="color:#fff"><li>Career and development guidance</li><li>Mindset and confidence</li><li>Trial and club transitions</li><li>Player and family support</li></ul></div>
</div></div></section>
<section class="sec" id="stories"><div class="wrap">
<div class="head"><span class="draft">Draft: names added once each player approves</span><p class="kicker">Player journeys</p><h2>Where Volta players have gone.</h2>
<p class="lede">Players coached by Volta staff have gone on to scholarships and professional contracts at home and abroad.</p></div>
{journeys(TEAM_JOURNEYS, "Coached by Volta staff")}

</div></section>
<section class="sec alt" id="archive"><div class="wrap">
<div class="head"><p class="kicker">Showcase archive</p><h2>{n} showcase fixtures against academy and club opposition since 2020.</h2>
<p class="lede">Full-match recordings are available to clubs and partners on request.</p></div>
<div class="years">{rows}</div></div></section>
{band("photo-1543351611-58f69d7c1781", "A football on a grass pitch at dusk, with a goal in the distance")}
<section class="sec" id="parents"><div class="wrap"><div class="split">
<div><p class="kicker">For parents and guardians</p><h2>What parents should know.</h2>
<p class="lede">We do not promise contracts or trials. You get clear information before you register, and safeguarding comes first.</p></div>
<div class="grid g2" style="gap:18px">
<div class="cell"><h3>Safeguarding first</h3><p>Consent, guardian involvement and limits on how young players' information and footage are used.</p></div>
<div class="cell"><h3>Structured feedback</h3><p>Every assessed player receives respectful feedback and realistic options.</p></div>
<div class="cell"><h3>Qualified people</h3><p>UEFA-qualified coaching and vetted specialists.</p></div>
<div class="cell"><h3>More than football</h3><p>Education, mentoring and community, including the Street to School charity in Ghana.</p></div>
</div></div></div></section>
"""
    h += ecosystem_section(k, title="Part of Volta Sports.", intro="Team Volta is the player development and training team within Volta Sports.")
    h += contact_section(k, "Ask about a camp.", "Tell us about the player, their age group and where you are. We will explain the camps and what happens next.",
                         ["Assessment camp enquiry", "Weekly training group", "Coach or specialist wanting to join", "Club or academy", "Parent or guardian question", "Other"],
                         "Send enquiry", player_fields=True)
    h += footer(k, links, "Team Volta develops grassroots, academy and released players through fair assessment, structured training and honest pathways.", disclaimer=TEAM_DISCLAIMER)
    write(k, h)


# =================================================================== MANAGEMENT
# Player journeys supplied by Volta for publication (8 Dec 2026); order and club badges per Volta (18 Dec 2026).
# Each route step is (label, badge file in /img/badges/).
PLAYER_JOURNEYS = [
    ("Academy to professional", "Michael Olise", [("Reading", "reading"), ("Crystal Palace", "crystal-palace"), ("Bayern Munich", "bayern-munich")],
     "Worked with Volta staff on performance development during his time at Reading, helping build the foundations for his continued progression."),
    ("Professional progression", "Evan Eghosa Aisowieren", [("Coventry City", "coventry-city"), ("FAC Wien", "fac-wien"), ("SV Ried", "sv-ried")],
     "From Coventry City to FAC Wien, then SV Ried in Austria."),
    ("Grassroots to professional", "Samuel Gidi", [("Ghana", "ghana"), ("MŠK Žilina", "msk-zilina"), ("FC Cincinnati", "fc-cincinnati")],
     "From grassroots football in Ghana through MŠK Žilina to FC Cincinnati. Volta supported his pathway through talent identification and club introductions."),
    ("Academy to professional", "Caylan Vickers", [("Reading", "reading"), ("Brighton &amp; Hove Albion", "brighton")],
     "Performance development support at Reading helped Caylan progress towards his next opportunity, with Volta supporting his move to Brighton &amp; Hove Albion."),
    ("Grassroots to professional", "Philip Darko, Theophilus Osekere and Robert Ntiamoah", [("Ghana", "ghana"), ("UAE", "uae")],
     "From grassroots football in Ghana to professional contracts in the United Arab Emirates."),
    ("Grassroots to professional", "Gatlin O’Donkor", [("Oxford United", "oxford-united")],
     "A journey from grassroots football through an academy pathway to Oxford United."),
    ("Grassroots to professional", "Luke Rae", [("KR Reykjavík", "kr-reykjavik")],
     "From grassroots football to a professional contract with KR Reykjavík in Iceland."),
    ("Grassroots to academy to professional", "Tino Goremusandu", [("Southampton", "southampton"), ("Blackburn Rovers", "blackburn-rovers")],
     "From grassroots football through a Southampton scholarship to a professional contract with Blackburn Rovers."),
]


def player_journeys():
    out = ""
    for stage, name, route, line in PLAYER_JOURNEYS:
        steps = '<i class="arr" aria-hidden="true">→</i>'.join(
            f'<span class="badge"><img src="/img/badges/{badge}.webp" alt="" width="64" height="64" loading="lazy" decoding="async"><small>{label}</small></span>'
            for label, badge in route)
        out += (f'<article class="pj"><div class="stage">{stage}</div><h3>{name}</h3>'
                f'<div class="route" role="img" aria-label="Route: {" to ".join(l for l, _ in route)}">{steps}</div><p>{line}</p></article>')
    return f'<div class="grid g4 pjs">{out}</div>'


def management():
    k = "volta-management"
    links = [("#team", "More than an agent"), ("#journeys", "Player journeys"), ("#services", "What we do"), ("#reach", "Global reach"), ("#how", "How we work")]
    h = head(k, "Football Agent and Player Representation | Volta Management",
             "Volta Management represents professional and emerging footballers. A dedicated agent for every player, with performance management and athlete care brought together under one coordinated plan.")
    h += header(k, links)
    h += f"""<section class="hero"><div class="wrap">
<div>
<h1>One player, one team.</h1>
<p class="lede" style="margin-top:26px">Player representation built around performance management and athlete care.</p>
<p class="lede">Volta Management represents professional and emerging footballers. Each player has a dedicated agent, with the right specialists brought together around their needs. Our wider network of agents and agencies connects representation, performance development and personal support under one coordinated plan.</p>
<div class="cta"><a class="btn" href="#contact">Start a conversation</a><a class="btn ghost" href="#journeys">Explore player journeys</a></div></div>
{v_mark(M['accent'], 'star', 300, 'big')}
</div></section>
<section class="sec" id="team"><div class="wrap"><div class="split">
<div><h2>More than an agent.</h2>
<p class="lede">We bring together coaching, analysis, mentoring and personal support around each player. Clear development priorities help players improve their performance, while consistent athlete care supports their confidence, stability and adjustment to the demands of professional football.</p>
<p class="lede" style="font-family:var(--display);font-weight:800;color:#000">Develop the Person. Build the Player. Maximise the Performer.</p></div>
<div class="grid g2">
<div class="cell"><h3>The journey</h3><p>A contract decision, a loan, a move abroad or a loss of form. We support players through the moments that shape their careers, helping them prepare, adapt and move forward.</p></div>
<div class="cell"><h3>The team</h3><p>Coaching, analysis, performance management and athlete care, coordinated around the player, with mentoring and family involvement where appropriate.</p></div>
<div class="cell"><h3>The decisions</h3><p>Careful assessment of the club, coaching environment, playing opportunities and development pathway, helping each player choose the right move for their career.</p></div>
<div class="cell"><h3>The future</h3><p>Realistic next steps and a long-term responsibility to the athlete.</p></div>
</div></div></div></section>
<section class="sec" style="padding-top:0"><div class="wrap"><div class="dev" role="img" aria-label="Volta Management: accelerated development through performance management and athlete care, with support across grassroots, academy and professional stages.">
<h2>Accelerated development through performance management and athlete care.</h2>
<p class="lede" style="color:#DADADA">One coordinated plan. Supporting the player and the person at every stage.</p>
<div class="lane"><div>Grassroots</div><div>Academy</div><div>Professional</div></div>
<div class="bar">Performance management</div>
<div class="bar">Athlete care</div>
<small>Pathways are illustrative. Individual outcomes vary.</small>
</div></div></section>
<section class="sec alt" id="journeys"><div class="wrap">
<div class="head"><h2>Selected player journeys</h2>
<p class="lede">A selection of player journeys supported through coaching, performance management, athlete care, talent identification, club introductions or representation by Volta and its staff.</p></div>
{player_journeys()}
</div></section>
{band("/img/tunnel-walkout.webp", "A player walks out of a stadium tunnel under a gold star, watched by his family, into an empty floodlit stadium")}
<section class="sec dark" id="services"><div class="wrap">
<div class="head"><h2>What we do.</h2></div>
<div class="grid g3">
<div class="cell"><h3>Agency</h3><ul><li>Player intermediary</li><li>Club intermediary and recruitment mandates</li><li>Contract negotiation</li></ul></div>
<div class="cell"><h3>Performance management and career development</h3><ul><li>Long-term player support</li><li>Individual performance development plans</li><li>Coaching, analysis and development reviews</li><li>Career planning and club suitability analysis</li><li>Player, family and club liaison</li></ul></div>
<div class="cell"><h3>Athlete care</h3><ul><li>Personal development plans</li><li>Education and mentoring</li><li>Player and family support</li><li>Relocation and life administration</li><li>Commercial and image rights</li></ul></div>
</div></div></section>
<section class="sec" id="reach"><div class="wrap">
<div class="head"><h2>Relationships on five continents.</h2>
<p class="lede">Volta Management works with clubs, agencies and decision-makers across Europe, Africa, Asia (including the Middle East), North America and South America.</p></div>
<div class="grid g4">
<div class="cell"><h3>Contracts</h3><p>Prepared, well-informed negotiation: structures, options, bonuses, sell-ons and the decisions behind them.</p></div>
<div class="cell"><h3>Market access</h3><p>Knowledge of clubs, pathways and transfer windows across five continents.</p></div>
<div class="cell"><h3>Performance development</h3><p>Technical, analytical, physical and recovery support brought together around the player.</p></div>
<div class="cell"><h3>Credentials</h3><p>A FIFA-licensed agent working alongside UEFA-qualified coaches and specialists in analysis, performance development and athlete care.</p></div>
</div></div></section>
<section class="sec alt" id="how"><div class="wrap"><div class="split">
<div><h2>How we work.</h2>
<p class="lede">We start by understanding the player: their ambitions, circumstances and next stage of development. Together, we agree a performance development and athlete care plan, review progress and adapt the support as their career develops.</p>
<p class="mute">Volta Management is a separate representation service. Representation is only ever offered where it is appropriate, lawful and agreed in writing with the player and, for younger players, their family. Training with any Volta programme never requires or implies representation.</p></div>
<div class="grid" style="gap:18px">
<div class="pitch"><h3>Our commitment</h3><p class="mute">Clear plans, honest advice and consistent support, demonstrated through the work we do.</p></div>
<div class="pitch"><h3>Written agreements</h3><p class="mute">Scope, fees and conflicts set out before we act.</p></div>
<div class="pitch"><h3>Regulation first</h3><p class="mute">Licence, mandate, conflict and minors checks before any approach.</p></div>
<div class="pitch"><h3>Measurable support</h3><p class="mute">Before, during and after a contract or transfer.</p></div>
</div></div></div></section>
"""
    h += ecosystem_section(k, title="Part of Volta Sports.", intro="Volta Management is the representation and athlete-management team within Volta Sports.")
    h += contact_section(k, "Let's talk about your career.", "For players, families and clubs. Tell us where you are and what you are trying to achieve.",
                         ["Player enquiry", "Family or guardian", "Club: recruitment mandate", "Club: other", "Agent partnership", "Other"], "Start a conversation")
    h += footer(k, links, "Volta Management is the representation and athlete-management team within Volta Sports.")
    write(k, h)


# =================================================================== CONSULTANCY
def consultancy():
    k = "volta-consultancy"
    links = [("#services", "Services"), ("#how", "How we work"), ("#engine", "How we find opportunities"), ("#who", "Who we work with")]
    h = head(k, "Club Advisory and Training Camps | Volta Consultancy",
             "Independent football expertise for clubs, qualified investors, ownership groups and football organisations: club evaluation and acquisitions, multi-club structures, academy development and training camps worldwide.")
    h += header(k, links)
    h += f"""<section class="hero"><div class="wrap">
<div>
<h1 style="font-size:clamp(40px,5.4vw,74px);max-width:16ch">Football expertise. Global connections. Practical delivery.</h1>
<p class="lede" style="margin-top:26px">Independent football expertise for clubs, qualified investors, ownership groups and football organisations.</p>
<div class="cta"><a class="btn" href="#contact">Request a private conversation</a><a class="btn ghost" href="#services">Our services</a></div></div>
{v_mark(C['accent'], 'circle', 300, 'big')}
</div></section>
<section class="sec" id="about"><div class="wrap">
<div class="split">
<p class="lede">From club evaluation and acquisitions to multi-club structures, academy development and training camps worldwide, we provide advice, connections and practical support.</p>
<p class="lede">Drawing on the breadth and depth of our global relationships across the football ecosystem, we connect clients with clubs, academies and specialist partners. We bring together the people and expertise needed to support projects from initial opportunity through to delivery and ongoing development.</p>
</div>
<p style="margin-top:34px;font-weight:600">Our team includes a FIFA-licensed football agent, a UEFA-licensed coach and a Premier League coach developer.</p>
<div class="creds" role="list">
<div role="listitem"><b>FIFA-licensed football agent</b></div>
<div role="listitem"><b>UEFA-licensed coach</b></div>
<div role="listitem"><b>Premier League Coach Developer</b></div>
</div>
</div></section>
<section class="sec alt" id="services"><div class="wrap">
<div class="head"><h2>Expertise, relationships and delivery across football.</h2>
<p class="lede">We bring together football knowledge, established relationships and practical coordination to support investment, club development, international partnerships and training camps worldwide.</p></div>
<div class="grid g3">
<div class="cell"><h3>Club acquisitions</h3><p>Target identification, club evaluation, transaction stages, ownership structures and due diligence coordination.</p></div>
<div class="cell"><h3>Multi-club development</h3><p>Designing and operating multi-club structures with coherent sporting and commercial logic.</p></div>
<div class="cell"><h3>Stakeholder management</h3><p>Governing bodies, leagues, local authorities, supporters and existing owners, handled with discretion.</p></div>
<div class="cell"><h3>Academy and football business</h3><p>Academy strategy, recruitment operations and football business improvement after the deal.</p></div>
<div class="cell"><h3>Global training camps and team logistics</h3><p>Facilitating training camps worldwide, coordinating accommodation, training facilities, transport, friendly fixtures and supporting services around each club’s requirements.</p></div>
</div></div></section>
<section class="sec" id="how"><div class="wrap">
<div class="head"><h2>How we work.</h2></div>
<div class="grid g4">
<div class="cell"><h3>Understand</h3><p>We discuss your objectives, requirements and the outcome you want to achieve.</p></div>
<div class="cell"><h3>Assess</h3><p>We assess suitability, feasibility, budget and timing, drawing on our research and global relationships.</p></div>
<div class="cell"><h3>Agree</h3><p>We agree the scope, responsibilities, fees and terms before work begins.</p></div>
<div class="cell"><h3>Deliver</h3><p>We coordinate the agreed services and specialist partners, keeping you informed throughout.</p></div>
</div></div></section>
{band("photo-1772707715064-63ff704dfcf8", "A white touchline on a grass pitch")}
<section class="sec dark" id="engine"><div class="wrap">
<div class="head"><h2>How we find opportunities.</h2>
<p class="lede">Volta Consultancy is supported by a research engine that tracks public signals of football investment interest and club ownership change, then turns them into short, evidence-backed briefings our advisers act on personally.</p></div>
<div class="grid g4">
<div class="cell"><h3>Signals</h3><p>Published ownership changes, club sale processes, investment announcements, minority stake activity and multi-club moves.</p></div>
<div class="cell"><h3>Profiles</h3><p>Investor and ownership-group profiles built from public sources: past football deals, stated interests and preferred markets.</p></div>
<div class="cell"><h3>Prioritisation</h3><p>Each opportunity scored for fit, timing and route of approach, with its sources shown.</p></div>
<div class="cell"><h3>Personal outreach</h3><p>Drafted introductions reviewed and sent by a Volta adviser. Never automated mass email.</p></div>
</div>
<p class="mute" style="margin-top:28px">We use only public or directly shared information and never infer private wealth. Investor relationships and mandates are held in a separate, access-controlled consultancy record.</p>
</div></section>
<section class="sec alt" id="who"><div class="wrap">
<div class="head"><h2>Who we work with.</h2></div>
<div class="grid g4">
<div class="cell"><h3>Clubs and football organisations</h3><p>Looking at development, partnerships, academies or training camps abroad.</p></div>
<div class="cell"><h3>Individuals and family offices</h3><p>With publicly expressed or directly confirmed football investment ambitions.</p></div>
<div class="cell"><h3>Existing ownership groups</h3><p>Evaluating another club, an academy investment or a multi-club structure.</p></div>
<div class="cell"><h3>Professional advisers</h3><p>Lawyers, corporate finance, accountants and trusted intermediaries.</p></div>
</div></div></section>
"""
    h += ecosystem_section(k, title="Part of Volta Sports.", intro="Volta Consultancy is the football advisory team within Volta Sports.")
    h += contact_section(k, "Talk to us in confidence.", "Tell us about your club, project or investment, the markets you have in mind and your timing. We reply directly and in confidence.",
                         ["Club or football organisation", "Training camp enquiry", "Investor or family office", "Ownership group", "Professional adviser referral", "Other"], "Request a conversation")
    h += footer(k, links, "Volta Consultancy provides independent football expertise, global connections and practical delivery for clubs, investors and football organisations.")
    write(k, h)


# =================================================================== INTELLIGENCE
def intelligence():
    k = "volta-intelligence"
    links = [("#services", "Services"), ("#who", "Who we help"), ("#packages", "Reports and packages"), ("#how", "How we work"), ("#contact", "Contact")]
    h = head(k, "Volta Intelligence – Football Intelligence and Analysis",
             "Tailored football reports, player comparisons and ongoing analysis for players, clubs, agents and agencies. Clear insight to support better decisions.")
    h += header(k, links[:-1])
    h += f"""<section class="hero"><div class="wrap">
<div>
<h1 style="font-size:clamp(40px,5.4vw,74px);max-width:16ch">Football intelligence. Clear insight. Better decisions.</h1>
<p class="lede" style="margin-top:26px">Volta Intelligence turns football data into practical insight for players, clubs, agents and agencies. Our tailored reports, comparisons and ongoing analysis help clients understand performance, identify suitable opportunities and make informed decisions across football.</p>
<p class="lede">Intelligent technology, interpreted through football expertise and tailored to your needs.</p>
<div class="cta"><a class="btn" href="#contact">Request an analysis package</a><a class="btn ghost" href="#contact">Discuss your requirements</a></div></div>
{v_mark(I['accent'], 'node', 300, 'big')}
</div></section>
<section class="sec" id="services"><div class="wrap">
<div class="head"><h2>Intelligence built around your football decisions.</h2></div>
<div class="grid g3">
<div class="cell"><h3>Player performance and development</h3><p>Assess strengths, playing characteristics and development priorities using relevant performance data and positional benchmarks.</p></div>
<div class="cell"><h3>Club and squad intelligence</h3><p>Understand squad balance, playing style, positional needs and team performance to support planning and development.</p></div>
<div class="cell"><h3>Scouting and player-to-club matching</h3><p>Compare player profiles and build shortlists assessed against the role, level and playing approach a club needs.</p></div>
<div class="cell"><h3>League and market intelligence</h3><p>Compare competitions, player profiles and recruitment markets to understand context, suitability and potential pathways.</p></div>
<div class="cell"><h3>Bespoke football intelligence</h3><p>Commission research and analysis shaped around a specific football question, trend, project or decision.</p></div>
</div></div></section>
<section class="sec alt" id="who"><div class="wrap">
<div class="head"><h2>Who we help.</h2></div>
<div class="grid g3">
<div class="cell"><h3>Players</h3><p>Understand your strengths, how you compare in your role and where to focus your development.</p></div>
<div class="cell"><h3>Clubs and scouting teams</h3><p>Assess squad needs, compare player profiles and support recruitment and football planning.</p></div>
<div class="cell"><h3>Agents and agencies</h3><p>Use player analysis, club comparisons and market context to support your players and career discussions.</p></div>
</div></div></section>
<section class="sec dark" id="packages"><div class="wrap">
<div class="head"><h2>Reports and packages.</h2>
<p class="lede">Choose a focused piece of analysis or ongoing support built around your needs.</p></div>
<div class="grid g2">
<div class="cell"><h3>Individual reports and projects</h3><ul><li>Player reports and comparisons</li><li>Scouting and recruitment studies</li><li>Bespoke football research</li></ul></div>
<div class="cell"><h3>Ongoing intelligence support</h3><ul><li>Player performance monitoring</li><li>Regular scouting and club reports</li><li>Agency analysis packages</li></ul></div>
</div>
<p class="lede" style="margin-top:34px;color:#fff"><b>What you receive:</b> clear reports, relevant comparisons and practical interpretation, with the opportunity to discuss what the findings mean for you.</p>
<p class="mute">Discuss your requirements and we will agree the scope, deliverables and timing with you.</p>
</div></section>
<section class="sec" id="how"><div class="wrap"><div class="split">
<div><h2>How we work.</h2></div>
<div class="steps">
<div class="step"><div><h3>Understand your question</h3><p>Tell us what you need to assess and the decision you are trying to make.</p></div></div>
<div class="step"><div><h3>Agree the brief</h3><p>Confirm the scope, available data, deliverables, timing and fees.</p></div></div>
<div class="step"><div><h3>Prepare the analysis</h3><p>Bring together relevant data, comparisons and football insight in a clear report.</p></div></div>
<div class="step"><div><h3>Explain the findings</h3><p>Discuss what the analysis shows and identify useful next steps or ongoing support.</p></div></div>
</div></div></div></section>
{band(HERO_IMG[k], "A football pitch seen from the stands")}
<section class="sec alt" id="questions"><div class="wrap"><div class="split">
<div><h2>What would you like to understand?</h2></div>
<ul class="qs">
<li>How does my performance compare with players in the same role?</li>
<li>Which player profiles suit our playing style and squad needs?</li>
<li>How do these leagues compare for a particular type of player?</li>
</ul></div></div></section>
<section class="sec" id="evidence"><div class="wrap"><div class="split">
<div><h2>Clear evidence. Relevant context. Practical interpretation.</h2></div>
<p class="lede">We bring relevant performance, physical and contextual data together with football expertise. We explain what the analysis shows, how comparisons have been made and what the findings mean for your question.</p>
</div></div></section>
"""
    h += ecosystem_section(k, title="Part of Volta Sports.", intro="Volta Intelligence is the football intelligence and analysis service within Volta Sports.")
    h += contact_section(k, "Tell us what you want to understand.", "Tell us who you are, what you would like to assess and when you need it. We will discuss the right analysis package and agree the scope with you.",
                         ["Player", "Club or scouting team", "Agent or agency", "Other football organisation"], "Request an analysis package",
                         service_options=["Report or comparison", "Ongoing analysis support", "Bespoke research project"],
                         message_label="What would you like to understand, and when do you need it?")
    h += footer(k, links[:-1], "Volta Intelligence provides football intelligence and analysis services for players, clubs, agents and agencies.")
    write(k, h)


# =================================================================== AFRICA (password-protected)
def africa_body():
    # Frozen v1 Volta Africa content (hero to community). Edit build/africa_body.html directly.
    return open(os.path.join(os.path.dirname(__file__), "africa_body.html")).read()


def africa():
    k = "volta-africa"
    links = [("#why", "Why Volta"), ("#products", "Products"), ("#ghana", "Ghana pilot"), ("#connect", "Connection to Intelligence"), ("#community", "Community")]
    h = head(k, "Volta Africa | Partner preview", "Private partner preview: African football scouting, development and recruitment intelligence, beginning in Ghana.", noindex=True)
    h += header(k, links)
    h += africa_body()
    h += f"""<section class="sec dark" id="connect"><div class="wrap">
<div class="head"><p class="kicker">Connection to Volta Intelligence</p><h2>African youth data becomes a lasting advantage.</h2>
<p class="lede">Once established, the Ghana data flows into Volta Intelligence. It gives Volta Africa the insight needed for a sustained edge in the African youth market and identifies future candidates for Volta Management.</p></div>
<div class="grid g3">
<div class="cell"><h3>Pilot first</h3><p>Collect and analyse meaningful footage and development data before any proposition goes to international clubs.</p></div>
<div class="cell"><h3>Then connect</h3><p>Longitudinal player records sit alongside professional player and club data in Volta Intelligence.</p></div>
<div class="cell"><h3>Then products</h3><p>Sports-tech products that connect the African youth network with the wider football industry.</p></div>
</div>
<p class="mute" style="margin-top:28px">Data protection, safeguarding, guardian consent and FIFA minor-player rules apply from day one.</p>
</div></section>
"""
    h += ecosystem_section(k, kicker="Partner preview", title="Where to go next.", intro="Volta Africa is private until the strategy and Ghana pilot are agreed.")
    h += contact_section(k, "Talk to us about the pilot.", "For partners discussing the Ghana pilot.",
                         ["Partner", "Club or recruitment team", "Academy or school partner", "Federation or public sector", "Other"], "Send")
    h += footer(k, links, "Volta Africa is the next phase of Volta: African football scouting, development and recruitment intelligence, beginning in Ghana.")
    write(k, h, protect=["/:path*"])


TOPIC_SETUP = {
    "team-volta": ([("#camps", "Assessment camps"), ("#pathway", "Pathway"), ("#record", "Track record"), ("#parents", "Parents")],
                   (("Ask about a camp.", "Tell us about the player, their age group and where you are. We will explain the camps and what happens next.",
                     ["Assessment camp enquiry", "Weekly training group", "Club or academy", "Parent or guardian question", "Other"], "Send enquiry"), {"player_fields": True}),
                   "Team Volta develops grassroots, academy and released players through fair assessment, structured training and honest pathways.", TEAM_DISCLAIMER),
    "volta-management": ([("#team", "More than an agent"), ("#journeys", "Player journeys"), ("#services", "What we do"), ("#how", "How we work")],
                         (("Let's talk about your career.", "For players, families and clubs. Tell us where you are and what you are trying to achieve.",
                           ["Player enquiry", "Family or guardian", "Club: recruitment mandate", "Club: other", "Agent partnership", "Other"], "Start a conversation"), {}),
                         "Volta Management is the representation and athlete-management team within Volta Sports.", ""),
    "volta-consultancy": ([("#services", "Services"), ("#how", "How we work"), ("#who", "Who we work with")],
                          (("Talk to us in confidence.", "Tell us about your club, project or investment, the markets you have in mind and your timing. We reply directly and in confidence.",
                            ["Club or football organisation", "Training camp enquiry", "Investor or family office", "Ownership group", "Professional adviser referral", "Other"], "Request a conversation"), {}),
                          "Volta Consultancy provides independent football expertise, global connections and practical delivery for clubs, investors and football organisations.", ""),
    "volta-intelligence": ([("#services", "Services"), ("#who", "Who we help"), ("#packages", "Reports and packages"), ("#how", "How we work")],
                           (("Tell us what you want to understand.", "Tell us who you are, what you would like to assess and when you need it. We will discuss the right analysis package and agree the scope with you.",
                             ["Player", "Club or scouting team", "Agent or agency", "Other football organisation"], "Request an analysis package"),
                            {"service_options": ["Report or comparison", "Ongoing analysis support", "Bespoke research project"],
                             "message_label": "What would you like to understand, and when do you need it?"}),
                           "Volta Intelligence provides football intelligence and analysis services for players, clubs, agents and agencies.", ""),
}


def topic_pages():
    for k, (links, cargs, blurb, disc) in TOPIC_SETUP.items():
        for t in TP.TOPICS[k]:
            TP.topic_page(k, t, write, links, cargs, blurb, disc)


def og_images():
    """Share images (1200x630) for WhatsApp, LinkedIn and search."""
    from playwright.sync_api import sync_playwright
    here = os.path.dirname(os.path.abspath(__file__))
    lines = {"volta-group": "Developed, not just discovered.", "team-volta": "Assessment camps, training and showcase fixtures.",
             "volta-management": "One player, one team.", "volta-consultancy": "Football expertise. Global connections. Practical delivery.",
             "volta-intelligence": "Football intelligence. Clear insight. Better decisions.", "volta-africa": "African football talent, beginning in Ghana."}
    with sync_playwright() as p:
        br = p.chromium.launch(); pg = br.new_page(viewport={"width": 1200, "height": 630})
        for k in ORDER:
            s = SITES[k]
            html = f"""<html><head><style>@font-face{{font-family:M;src:url(file://{here}/fonts/montserrat.woff2);font-weight:100 900}}
body{{margin:0;width:1200px;height:630px;background:#000;color:#fff;font-family:M;position:relative;overflow:hidden}}
body::before{{content:"";position:absolute;inset:0;background:radial-gradient(70% 90% at 90% 110%,{s['hot']} 0%,transparent 62%);opacity:.75}}
.c{{position:absolute;left:80px;top:70px;right:80px;bottom:70px;display:flex;flex-direction:column;justify-content:space-between}}
.b{{display:flex;align-items:center;gap:22px;font-weight:800;font-size:40px;text-transform:uppercase}}
.b small{{display:block;font-size:17px;letter-spacing:.24em;color:#C9A24B;margin-top:6px}}
h1{{font-size:78px;line-height:1;letter-spacing:-.035em;font-weight:800;margin:0;max-width:900px}}
.u{{font-size:24px;font-weight:700;color:#C9A24B}}</style></head><body><div class="c">
<div class="b">{v_mark(s['accent'], s['symbol'], 70)}<span>Volta<small>{s['sub']}</small></span></div>
<h1>{lines[k]}</h1><div class="u">{s['url'].replace('https://', '')}</div></div></body></html>"""
            tmp = os.path.join(OUT, "_og.html"); open(tmp, "w").write(html); pg.goto("file://" + os.path.abspath(tmp)); pg.wait_for_timeout(300); os.remove(tmp)
            pg.screenshot(path=os.path.join(OUT, k, "og.png"))
            for name, size in (("logo.png", 512), ("apple-touch-icon.png", 180), ("favicon-48.png", 48)):
                pad = "background:#F6F2EA" if name != "logo.png" else "background:#fff"
                ih = f'<html><body style="margin:0;width:{size}px;height:{size}px;{pad};display:flex;align-items:center;justify-content:center">{v_mark(s["accent"], s["symbol"] if size > 48 else "none", int(size*0.62))}</body></html>'
                if size == 48:
                    ih = f'<html><body style="margin:0">{favicon_svg(s["accent"]).replace("<svg ", "<svg width=48 height=48 ")}</body></html>'
                pg.set_viewport_size({"width": size, "height": size}); pg.set_content(ih); pg.wait_for_timeout(100)
                pg.screenshot(path=os.path.join(OUT, k, name), omit_background=False)
            pg.set_viewport_size({"width": 1200, "height": 630})
        br.close()


if __name__ == "__main__":
    shutil.rmtree(OUT, ignore_errors=True)
    hub_public(); hub_partners(); inbox_page()
    write("volta-group", "", path="api/.keep")
    open(os.path.join(OUT, "volta-group", "api", "inbox.js"), "w").write(API_INBOX)
    open(os.path.join(OUT, "volta-group", "api", "enquiry.js"), "w").write(API_ENQUIRY)
    open(os.path.join(OUT, "volta-group", "api", "_db.js"), "w").write(API_DB)
    open(os.path.join(OUT, "volta-group", "api", "partner.js"), "w").write(API_PARTNER)
    intel_page()
    os.remove(os.path.join(OUT, "volta-group", "api", ".keep"))
    team(); management(); consultancy(); intelligence(); africa()
    topic_pages()
    og_images()
    print("built")
