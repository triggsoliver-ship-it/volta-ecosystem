# Shared design system and components for the Volta ecosystem sites.
# v2 (23 Oct 2026): partner feedback applied — selective cross-linking, live enquiry forms
# into the central Volta CRM (Supabase), preview noindex, partner-only areas.

# While PREVIEW is True every site is marked noindex so Google does not index the
# vercel.app copies. Flip to False when the sites move onto their real domains.
PREVIEW = False

SUPABASE_URL = "https://fjbgdzwmsyawegpqfntb.supabase.co"
SUPABASE_PUBLISHABLE = "sb_publishable_CMG-DTPV9FknngASrsua4g_jSL43veV"

# Every enquiry form posts to this endpoint on the Volta Sports site, which saves it to the Neon database.
ENQUIRY_URL = "https://voltasports.co.uk/api/enquiry"

SHOWCASE_URL = "https://www.showcasetrials.football"
SHOWCASE_APPLY = "https://www.showcasetrials.football/apply"

SITES = {
    "volta-group": {
        "name": "Volta Sports", "short": "Volta", "sub": "Sports",
        "tag": "Development, representation, consultancy and intelligence in football",
        "url": "https://voltasports.co.uk", "accent": "#C9A24B", "hot": "#C9A24B", "onhot": "#000", "ink": "#121212",
        "symbol": "mark",
    },
    "team-volta": {
        "name": "Team Volta", "short": "Volta", "sub": "Training",
        "tag": "Player development, identification and pathways",
        "url": "https://voltasports.com", "accent": "#A51C24", "hot": "#D21F2A", "onhot": "#fff", "ink": "#121212",
        "symbol": "player",
    },
    "volta-management": {
        "name": "Volta Management", "short": "Volta", "sub": "Management",
        "tag": "Athlete management, representation and career advisory",
        "url": "https://voltamanagement.co.uk", "accent": "#000000", "hot": "#C9A24B", "onhot": "#000", "ink": "#121212",
        "symbol": "star",
    },
    "volta-consultancy": {
        "name": "Volta Consultancy", "short": "Volta", "sub": "Consultancy",
        "tag": "Football expertise, global connections and practical delivery for clubs and investors",
        "url": "https://voltaconsultancy.co.uk", "accent": "#0F5F3C", "hot": "#1F8A5B", "onhot": "#fff", "ink": "#121212",
        "symbol": "circle",
    },
    "volta-intelligence": {
        "name": "Volta Intelligence", "short": "Volta", "sub": "Intelligence",
        "tag": "Football intelligence and analysis for players, clubs, agents and agencies",
        "url": "https://voltaintelligence.co.uk", "accent": "#14355E", "hot": "#2F6FC2", "onhot": "#fff", "ink": "#121212",
        "symbol": "node",
    },
    "volta-africa": {
        "name": "Volta Africa", "short": "Volta", "sub": "Africa",
        "tag": "African football scouting, development and recruitment intelligence",
        "url": "https://volta-africa.vercel.app", "accent": "#C8541A", "hot": "#E06A2A", "onhot": "#000", "ink": "#121212",
        "symbol": "sun",
    },
}

ORDER = ["volta-group", "team-volta", "volta-management", "volta-consultancy", "volta-intelligence", "volta-africa"]

# Division code used by the central enquiries inbox, and the branded reply address.
DIVISION = {
    "volta-group": ("group", "athletemanagement@voltasports.com"),
    "team-volta": ("team", "athletemanagement@voltasports.com"),
    "volta-management": ("management", "athletemanagement@voltasports.com"),
    "volta-consultancy": ("consultancy", "athletemanagement@voltasports.com"),
    "volta-intelligence": ("intelligence", "athletemanagement@voltasports.com"),
    "volta-africa": ("africa", "athletemanagement@voltasports.com"),
}

# Selective cross-linking: each audience sees only the parts of Volta relevant to it.
# Training and representation are kept apart; Intelligence and Africa are partner-facing.
LINKS = {
    "volta-group": ["team-volta", "showcase", "volta-management", "volta-consultancy"],
    "team-volta": ["volta-group", "showcase"],
    "volta-management": ["volta-group", "volta-consultancy"],
    "volta-consultancy": ["volta-group", "volta-management"],
    "volta-intelligence": ["volta-group"],
    "volta-africa": ["partners", "volta-intelligence"],
    "partners": ORDER,
}
EXTRA = {
    "showcase": {"name": "Showcase Trials", "url": SHOWCASE_URL, "accent": "#A51C24", "symbol": "player",
                 "role": "Assessment camps, showcases and registration"},
    "partners": {"name": "Volta partner hub", "url": "https://voltasports.co.uk/partners", "accent": "#C9A24B",
                 "symbol": "mark", "role": "Strategy, ecosystem and roadmap (partners only)"},
}

ROLES = {
    "volta-group": "Volta Sports: the divisions in one place",
    "team-volta": "Player development and identification",
    "volta-management": "Representation and athlete management",
    "volta-consultancy": "Club advisory, investment and training camps",
    "volta-intelligence": "Football intelligence and analysis",
    "volta-africa": "African talent intelligence, Ghana first",
}

NOINDEX_SITES = {"volta-africa"}

# Free-to-use stock photography (Unsplash licence), served from the Unsplash image CDN.
IMG = "https://images.unsplash.com/"
HERO_IMG = {'volta-group': 'photo-1652190434729-0403b6047aba', 'team-volta': 'photo-1652190364244-96ad73c21c4c', 'volta-management': 'photo-1706675780107-7c43cc487928', 'volta-consultancy': 'photo-1789476332262-3f9826198129', 'volta-intelligence': 'photo-1792004850988-e3577587ce0b', 'volta-africa': ''}


def photo(pid, w=1800):
    return f"{IMG}{pid}?auto=format&fit=crop&w={w}&q=70"


def band(pid, alt):
    src = pid if pid.startswith("/") else photo(pid, 2000)
    return f'<figure class="band"><img loading="lazy" decoding="async" src="{src}" alt="{alt}"></figure>'


GOLD = "#C9A24B"
PAPER = "#F6F2EA"


def v_mark(accent, symbol="mark", size=120, cls=""):
    """The shared Volta V: heavy solid arms, tight opening, gold outline, secondary symbol below."""
    sym = ""
    if symbol == "star":
        sym = f'<path d="M60 128 l4.4 9.6 10.5 1.2-7.8 7.2 2.1 10.4-9.2-5.3-9.2 5.3 2.1-10.4-7.8-7.2 10.5-1.2z" fill="{GOLD}"/>'
    elif symbol == "circle":
        sym = f'<circle cx="60" cy="140" r="8" fill="{GOLD}"/>'
    elif symbol == "player":
        sym = (f'<g fill="{GOLD}"><circle cx="60" cy="124" r="4.5"/>'
               f'<path d="M57 130h6l3 14-4 1-2-7-1 12h-5l-1-12-2 7-4-1z"/>'
               f'<circle cx="69" cy="149" r="4"/></g>')
    elif symbol == "node":
        sym = (f'<g fill="none" stroke="{GOLD}" stroke-width="2.5"><circle cx="60" cy="140" r="5"/>'
               f'<circle cx="46" cy="150" r="3"/><circle cx="74" cy="150" r="3"/>'
               f'<path d="M56 143l-8 5M64 143l8 5"/></g>')
    elif symbol == "sun":
        sym = (f'<g fill="{GOLD}"><circle cx="60" cy="140" r="6"/>'
               f'<path d="M60 128v5M60 147v5M48 140h5M67 140h5M51 131l3.5 3.5M65.5 145.5l3.5 3.5M69 131l-3.5 3.5M54.5 145.5 51 149" stroke="{GOLD}" stroke-width="2.4" stroke-linecap="round"/></g>')
    else:
        sym = f'<rect x="52" y="132" width="16" height="16" fill="{GOLD}" transform="rotate(45 60 140)"/>'
    return (f'<svg class="vmark {cls}" width="{size}" height="{int(size*1.35)}" viewBox="0 0 120 162" '
            f'aria-hidden="true" focusable="false">'
            f'<path d="M8 6h34l18 70 18-70h34L78 116H42z" fill="{accent}" stroke="{GOLD}" stroke-width="6" stroke-linejoin="round"/>'
            f'{sym}</svg>')


def favicon_svg(accent):
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">'
            f'<rect width="64" height="64" rx="12" fill="{PAPER}"/>'
            f'<path d="M10 10h14l8 30 8-30h14L40 56H24z" fill="{accent}" stroke="{GOLD}" stroke-width="3" stroke-linejoin="round"/></svg>')


def favicon(accent):
    svg = (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">'
           f'<rect width="64" height="64" rx="12" fill="{PAPER}"/>'
           f'<path d="M10 10h14l8 30 8-30h14L40 56H24z" fill="{accent}" stroke="{GOLD}" stroke-width="3" stroke-linejoin="round"/></svg>')
    import urllib.parse
    return "data:image/svg+xml," + urllib.parse.quote(svg)


CSS = """
@font-face{font-family:"Montserrat";src:url(/fonts/montserrat.woff2) format("woff2");font-weight:100 900;font-display:swap}
@font-face{font-family:"Public Sans";src:url(/fonts/public-sans.woff2) format("woff2");font-weight:100 900;font-display:swap}
:root{--black:#000;--coal:#141414;--white:#fff;--chalk:#F3F3F1;--ink:#000;--ink-2:#3B3B3B;--mute:#6A6A6A;--line:#DCDCD7;--gold:#C9A24B;--accent:ACCENT;--hot:ACCENTD;--on-hot:ONHOT;--paper:#fff;--paper-2:#F3F3F1;--maxw:1200px;--gutter:clamp(20px,4vw,56px);--display:"Montserrat",system-ui,sans-serif}
*{box-sizing:border-box}html{scroll-behavior:smooth;scroll-padding-top:84px}
@media (prefers-reduced-motion:reduce){html{scroll-behavior:auto}*{animation:none!important;transition:none!important}}
body{margin:0;background:#fff;color:var(--ink);font-family:"Public Sans",system-ui,sans-serif;font-size:17px;line-height:1.6;-webkit-font-smoothing:antialiased}
img,svg{display:block;max-width:100%}
a{color:inherit;text-underline-offset:3px}
h1,h2,h3,h4{margin:0;font-family:var(--display);font-weight:800;line-height:1.05;letter-spacing:-.025em;text-wrap:balance}
h1{font-size:clamp(40px,6.4vw,92px);line-height:.98;letter-spacing:-.035em}
h2{font-size:clamp(30px,3.9vw,54px)}
h3{font-size:clamp(19px,1.7vw,23px);letter-spacing:-.015em;line-height:1.2}
p{margin:0 0 1em}
.lede{font-size:clamp(18px,1.5vw,21px);line-height:1.5;color:var(--ink-2);max-width:60ch}
.kicker{display:none}
.wrap{max-width:var(--maxw);margin:0 auto;padding:0 var(--gutter)}
.btn{display:inline-block;background:#000;color:#fff;text-decoration:none;font-family:var(--display);font-weight:700;font-size:15px;padding:17px 26px;border:2px solid #000;border-radius:2px;line-height:1;cursor:pointer}
.btn:hover{background:#fff;color:#000}
.btn.ghost{background:transparent;color:#000}
.btn.ghost:hover{background:#000;color:#fff}
.btn:focus-visible,a:focus-visible,button:focus-visible,input:focus-visible,select:focus-visible,textarea:focus-visible{outline:3px solid var(--gold);outline-offset:3px}
/* dark contexts */
.top,.hero,.sec.dark,footer{--btn:var(--hot)}
.top .btn,.hero .btn,.sec.dark .btn{background:var(--hot);border-color:var(--hot);color:var(--on-hot)}
.top .btn:hover,.hero .btn:hover,.sec.dark .btn:hover{background:#fff;border-color:#fff;color:#000}
.hero .btn.ghost,.sec.dark .btn.ghost{background:transparent;border-color:#fff;color:#fff}
.hero .btn.ghost:hover,.sec.dark .btn.ghost:hover{background:#fff;color:#000}
/* header */
.top{position:sticky;top:0;z-index:50;background:#000;color:#fff;border-bottom:1px solid #262626}
.top .wrap{display:flex;align-items:center;justify-content:space-between;gap:20px;height:72px}
.brand{display:flex;align-items:center;gap:12px;text-decoration:none;font-family:var(--display);font-weight:800;text-transform:uppercase;letter-spacing:.02em;font-size:20px;line-height:1;color:inherit}
.brand .vmark{height:38px;width:auto}
.brand small{font-weight:700;letter-spacing:.22em;font-size:9.5px;color:var(--gold);display:block;line-height:1;margin-top:4px}
.nav{display:flex;gap:28px;align-items:center}
.nav a{text-decoration:none;font-weight:500;font-size:15px;color:#D6D6D6}
.nav a:hover{color:#fff}
.nav .btn{padding:12px 18px;font-size:14px}
.menu{display:none;background:none;border:1px solid #fff;color:#fff;border-radius:2px;padding:9px 12px;font:inherit;font-weight:600;cursor:pointer}
@media (max-width:900px){.nav{display:none;position:absolute;left:0;right:0;top:72px;background:#000;border-bottom:1px solid #262626;flex-direction:column;align-items:flex-start;gap:18px;padding:20px var(--gutter) 26px}.nav.open{display:flex}.menu{display:block}}
/* hero */
.hero{position:relative;overflow:hidden;background:#000 var(--img,none) center/cover no-repeat;}
@media (max-width:760px){.hero{background-image:var(--img-s,var(--img,none))}}
.hero{color:#fff;padding:clamp(56px,9vw,128px) 0 clamp(48px,7vw,96px)}
.hero::before{content:"";position:absolute;inset:0;background:linear-gradient(90deg,rgba(0,0,0,.92) 0%,rgba(0,0,0,.72) 48%,rgba(0,0,0,.38) 100%),linear-gradient(0deg,rgba(0,0,0,.55),rgba(0,0,0,0) 45%);pointer-events:none}
.hero::after{content:"";position:absolute;left:0;right:0;bottom:0;height:5px;background:var(--hot)}
.hero .wrap{position:relative;z-index:1;display:grid;grid-template-columns:minmax(0,1.3fr) minmax(0,.7fr);gap:clamp(28px,5vw,72px);align-items:end}
.hero h1{max-width:15ch}
.hero .lede{color:#D9D9D9;margin-top:28px!important}
.hero .big{display:none}
.band{margin:0;background:#000}.band img{width:100%;height:clamp(240px,38vw,520px);object-fit:cover}
.hero .cta{display:flex;flex-wrap:wrap;gap:12px;margin-top:34px}
@media (max-width:900px){.hero .wrap{grid-template-columns:1fr}.hero .big{display:none}}
.board{background:rgba(0,0,0,.7);border:1px solid rgba(255,255,255,.22);backdrop-filter:blur(6px);padding:22px 24px 20px}
.board h2{font-size:15px;letter-spacing:0;font-weight:700;color:var(--gold);margin-bottom:6px}
.board ol{list-style:none;margin:0;padding:0}
.board li{display:flex;justify-content:space-between;gap:16px;align-items:baseline;padding:13px 0;border-bottom:1px solid rgba(255,255,255,.16);font-size:15px;color:#CFCFCF}
.board li b{font-family:var(--display);font-weight:800;font-size:18px;color:#fff;letter-spacing:-.01em;display:block}
.board li time{white-space:nowrap;font-variant-numeric:tabular-nums;color:#CFCFCF;font-size:14px}
.board a{display:inline-block;margin-top:16px;font-weight:600;font-size:15px;color:#fff}
.ribbon{display:none}
/* sections */
.sec{padding:clamp(60px,8vw,120px) 0;background:#fff}
.sec.alt{background:var(--chalk)}
.sec.dark{background:#000;color:#fff}
.sec.dark .lede,.sec.dark .mute{color:#C9C9C9}
.sec.brandband{background:var(--accent);color:#fff}
.sec.brandband .lede{color:#fff}
.head{max-width:820px;margin-bottom:clamp(32px,4vw,60px)}
h2+.lede,h2+p{margin-top:18px}
.eco:has(a:nth-child(2):last-child){grid-template-columns:repeat(2,1fr);max-width:820px}
.grid{display:grid;gap:clamp(22px,2.6vw,36px)}
.g2{grid-template-columns:repeat(2,1fr)}.g3{grid-template-columns:repeat(3,1fr)}.g4{grid-template-columns:repeat(4,1fr)}
@media (max-width:960px){.g3,.g4{grid-template-columns:repeat(2,1fr)}}
@media (max-width:600px){.g2,.g3,.g4{grid-template-columns:1fr}}
.cell{border-top:2px solid #000;padding-top:20px}
.cell h3{margin-bottom:10px}.cell p{color:var(--ink-2);margin:0}
.cell a{font-weight:600}
.sec.dark .cell{border-color:rgba(255,255,255,.35)}.sec.dark .cell p{color:#C9C9C9}
.cell ul{margin:10px 0 0;padding-left:18px;color:var(--ink-2)}.sec.dark .cell ul{color:#C9C9C9}
.cell li{margin:5px 0}
.mute{color:var(--mute);font-size:15px}
.sec.dark .mute a,.hero a{color:#fff}
.pitch{border-left:3px solid var(--gold);padding-left:22px}
.pitch h3{margin-bottom:4px}.pitch p{margin:0}
.steps{counter-reset:s;display:grid;gap:0;border-top:1px solid #000}
.step{display:grid;grid-template-columns:56px 1fr;gap:18px;padding:24px 0;border-bottom:1px solid #000;align-items:baseline}
.step::before{counter-increment:s;content:counter(s);font-family:var(--display);font-weight:800;font-size:30px;line-height:1;color:var(--accent)}
.step h3{margin-bottom:6px}.step p{margin:0;color:var(--ink-2)}
.sec.dark .steps,.sec.dark .step{border-color:rgba(255,255,255,.35)}.sec.dark .step::before{color:var(--gold)}.sec.dark .step p{color:#C9C9C9}
.stat{border-left:1px solid rgba(0,0,0,.25);padding:4px 0 4px 22px}
.stat b{display:block;font-family:var(--display);font-size:clamp(48px,6.4vw,92px);font-weight:800;line-height:.95;letter-spacing:-.04em}
.stat span{display:block;color:var(--ink-2);margin-top:12px;max-width:22ch}.stat small{display:block;color:var(--mute);font-size:13px;margin-top:4px}
.sec.dark .stat{border-color:rgba(255,255,255,.3)}.sec.dark .stat b{color:var(--gold)}.sec.dark .stat span{color:#D9D9D9}
.split{display:grid;grid-template-columns:1.05fr .95fr;gap:clamp(32px,5vw,72px);align-items:start}
@media (max-width:900px){.split{grid-template-columns:1fr}}
.quote{font-family:var(--display);font-size:clamp(26px,3.4vw,44px);font-weight:800;line-height:1.1;letter-spacing:-.02em}
.flow{display:flex;flex-wrap:wrap;gap:0;border:1px solid #000}
.flow div{flex:1 1 150px;padding:18px 16px;border-right:1px solid #000;font-family:var(--display);font-weight:700;font-size:15px;position:relative}
.flow div:last-child{border-right:0}
.flow div small{display:block;font-family:"Public Sans",sans-serif;font-weight:400;color:var(--mute);margin-top:6px;font-size:13px}
.flow div.on{background:#000;color:#fff}.flow div.on small{color:#D9D9D9}
.pills{display:flex;flex-wrap:wrap;gap:10px}
.pills span{border:1px solid #000;border-radius:999px;padding:8px 14px;font-weight:600;font-size:14px}
.sec.dark .pills span{border-color:#fff}
.alloc{display:flex;height:34px;overflow:hidden;border:1px solid #000}
.alloc div{display:flex;align-items:center;justify-content:center;color:#fff;font-weight:700;font-size:13px}
.legend{display:grid;grid-template-columns:repeat(4,1fr);gap:14px;margin-top:16px;font-size:14px}
@media (max-width:760px){.legend{grid-template-columns:1fr 1fr!important}}
.legend i{display:inline-block;width:12px;height:12px;margin-right:8px;vertical-align:-1px}
table{width:100%;border-collapse:collapse;font-size:15px}
th,td{text-align:left;padding:13px 14px 13px 0;border-bottom:1px solid var(--line);vertical-align:top}
th{font-family:var(--display);font-weight:700;border-bottom:2px solid #000}
.sec.dark th,.sec.dark td{border-color:#3a3a3a}.sec.dark th{border-color:#fff}
/* ecosystem */
.eco{display:grid;grid-template-columns:repeat(3,1fr);gap:0;border-top:1px solid #000;border-left:1px solid #000}
@media (max-width:900px){.eco{grid-template-columns:repeat(2,1fr)}}
@media (max-width:560px){.eco{grid-template-columns:1fr}}
.eco a{display:block;text-decoration:none;border-right:1px solid #000;border-bottom:1px solid #000;padding:26px;background:#fff}
.eco a:hover{background:#000;color:#fff}
.eco a:hover p{color:#D9D9D9}
.eco .vmark{height:54px;width:auto;margin-bottom:18px}
.eco h3{margin-bottom:6px}.eco p{color:var(--ink-2);margin:0 0 12px;font-size:15px}
.eco b{font-size:14px;font-weight:600;text-decoration:underline;text-underline-offset:3px}
.eco a.here{background:var(--chalk)}.eco a.here b{text-decoration:none;color:var(--mute)}
/* forms */
form{display:grid;gap:16px;max-width:580px}
label{font-weight:600;font-size:14px}
input,select,textarea{width:100%;font:inherit;padding:14px 14px;border:1px solid #000;border-radius:2px;background:#fff;margin-top:6px;color:#000}
textarea{min-height:130px}
.note{font-size:13px;color:var(--mute)}
.ok{display:none;padding:20px;border:2px solid #000;font-weight:600}
/* footer */
footer{background:#000;color:#BDBDBD;padding:64px 0 32px;font-size:14.5px}
footer .cols{display:grid;grid-template-columns:1.2fr 1fr 1.4fr;gap:40px}
@media (max-width:860px){footer .cols{grid-template-columns:1fr}}
footer h4{color:#fff;margin-bottom:14px;font-size:15px;letter-spacing:0}
footer a{color:#fff;text-decoration:none}footer a:hover{text-decoration:underline}
footer ul{list-style:none;margin:0;padding:0}footer li{margin:8px 0}
footer li small{display:block;color:#8E8E8E}
footer .fine{border-top:1px solid #2b2b2b;margin-top:44px;padding-top:22px;color:#8E8E8E;font-size:13px;max-width:none}
footer .brand{color:#fff}
footer .disc{border:1px solid #2b2b2b;padding:16px 18px;margin-top:30px;color:#BDBDBD;font-size:13px;line-height:1.55}
.previewbar{background:var(--gold);color:#000;font-size:13px;font-weight:600;text-align:center;padding:7px 16px}
.err{display:none;padding:14px;border:2px solid #B3151B;color:#B3151B;font-weight:600}
.hp{position:absolute;left:-9999px;width:1px;height:1px;overflow:hidden}
.row2{display:grid;grid-template-columns:1fr 1fr;gap:16px}@media (max-width:560px){.row2{grid-template-columns:1fr}}
.notice{border:1px solid #000;padding:22px 24px;background:#fff;color:#000}
.notice p{margin:0;color:var(--ink-2)}
.notice b{display:block;margin-bottom:6px;font-family:var(--display)}
.draft{display:none}
.years{display:grid;gap:0;border-top:1px solid #000}
.yr{display:grid;grid-template-columns:120px 1fr;gap:18px;padding:20px 0;border-bottom:1px solid var(--line);align-items:baseline}
.yr>b{font-family:var(--display);font-size:34px;font-weight:800;line-height:1;letter-spacing:-.03em}
.fx{display:flex;flex-wrap:wrap;gap:8px 10px;align-items:flex-start}
.fx span,.fx a{border:1px solid #000;padding:7px 12px;font-size:14px;font-weight:600;text-decoration:none;background:#fff;color:#000}
.fx small{font-weight:400;color:var(--mute);margin-left:8px}
.fx a{border-color:var(--accent)}.fx a:hover{background:#000;color:#fff;border-color:#000}.fx a:hover small{color:#fff}
@media (max-width:560px){.yr{grid-template-columns:1fr;gap:10px}.yr>b{font-size:28px}}
.journey{border:1px solid #000;padding:22px;background:#fff;color:#000}
.journey .path{font-family:var(--display);font-weight:700;font-size:17px;line-height:1.35;margin-bottom:10px;letter-spacing:-.01em}
.journey .who{font-size:13.5px;color:var(--mute)}
.journey .who a{color:#000;font-weight:600}
.creds{display:grid;grid-template-columns:repeat(3,1fr);gap:0;border-top:2px solid #000;border-bottom:1px solid #000;margin-top:34px}
.creds div{padding:22px 22px 20px 0}
.creds div+div{border-left:1px solid #000;padding-left:22px}
.creds b{display:block;font-family:var(--display);font-weight:800;font-size:19px;letter-spacing:-.01em;line-height:1.25}
@media (max-width:700px){.creds{grid-template-columns:1fr}.creds div+div{border-left:0;border-top:1px solid #000;padding-left:0}}
.pj{border-top:2px solid #000;padding-top:18px;display:flex;flex-direction:column;gap:10px}
.pj .stage{font-size:13.5px;color:var(--mute);font-weight:600}
.pj h3{margin:0;font-size:22px;line-height:1.2}
.route{display:flex;flex-wrap:wrap;align-items:center;gap:6px;font-size:14px;font-weight:600}
.route span{border:1px solid #000;padding:4px 10px;border-radius:999px;background:#fff}
.route i{font-style:normal;color:var(--gold);font-weight:800}
.pjs .route{flex-wrap:nowrap;align-items:flex-start;gap:4px;margin:6px 0 4px}
.pjs .route .badge{border:0;padding:0;border-radius:0;background:none;display:flex;flex-direction:column;align-items:center;gap:8px;width:72px;flex:0 0 72px}
.pjs .route .badge img{width:64px;height:64px;border-radius:50%;display:block}
.pjs .route .badge small{font-size:12px;font-weight:500;line-height:1.25;text-align:center;color:var(--ink-2)}
.pjs .route .arr{font-size:20px;line-height:64px;flex:0 0 auto}
.g4.pjs{grid-template-columns:repeat(4,minmax(0,1fr))}
@media (max-width:960px){.g4.pjs{grid-template-columns:repeat(2,minmax(0,1fr))}}
@media (max-width:600px){.g4.pjs{grid-template-columns:1fr}}
.pjs h3{font-size:20px;min-height:2.5em}
@media (max-width:700px){.pjs h3{min-height:0}}
.pj p{margin:0;color:var(--ink-2)}
.dev{background:#000;color:#fff;padding:clamp(28px,4vw,48px)}
.dev h2{color:#fff;max-width:28ch}
.dev .lane{display:grid;grid-template-columns:repeat(3,1fr);margin-top:34px;border-top:1px solid rgba(255,255,255,.35)}
.dev .lane div{padding:18px 18px 18px 0;font-family:var(--display);font-weight:800;font-size:clamp(20px,2.4vw,30px)}
.dev .lane div+div{border-left:1px solid rgba(255,255,255,.35);padding-left:18px}
.dev .bar{margin-top:6px;background:var(--gold);color:#000;font-weight:700;padding:12px 18px;font-size:15px}
.dev .bar+.bar{background:#fff}
.dev small{display:block;margin-top:18px;color:#BDBDBD;font-size:13.5px}
@media (max-width:600px){.dev .lane{grid-template-columns:1fr}.dev .lane div+div{border-left:0;padding-left:0;border-top:1px solid rgba(255,255,255,.35)}}
.qs{list-style:none;margin:0;padding:0;border-top:1px solid #000}
.qs li{padding:20px 0;border-bottom:1px solid #000;font-family:var(--display);font-weight:700;font-size:clamp(18px,2vw,24px);letter-spacing:-.01em;line-height:1.3}
.sec.dark .qs,.sec.dark .qs li{border-color:rgba(255,255,255,.35)}
.crumbs{font-size:14px;color:#BDBDBD;margin-bottom:22px}.crumbs a{color:#fff;font-weight:600}
.faq{border-top:1px solid #000;padding:18px 0}.faq:last-child{border-bottom:1px solid #000}
.faq summary{cursor:pointer;font-family:var(--display);font-weight:700;font-size:18px;letter-spacing:-.01em;list-style:none;display:flex;justify-content:space-between;gap:16px}
.faq summary::-webkit-details-marker{display:none}.faq summary::after{content:"+";color:var(--gold);font-size:24px;line-height:1}
.faq[open] summary::after{content:"–"}.faq p{margin:12px 0 0;color:var(--ink-2)}
a.rel{display:block;text-decoration:none;color:inherit}a.rel:hover h3{text-decoration:underline;text-underline-offset:4px}
"""


INDEXNOW_KEY = "1d944c00744b1849cb52c6222cdf7a11"
TODAY = __import__("datetime").date.today().isoformat()
ADDRESS = {"@type": "PostalAddress", "streetAddress": "46 Cranbury Road", "addressLocality": "Reading",
           "addressRegion": "Berkshire", "postalCode": "RG30 2XD", "addressCountry": "GB"}
# Services as worded on each site (approved copy only).
SERVICES = {
    "volta-group": ["Player development and assessment camps", "Player representation and athlete management", "Football club advisory and training camps"],
    "team-volta": ["Two-day football assessment camps", "Weekly football training", "Showcase fixtures against professional academies"],
    "volta-management": ["Player intermediary", "Club intermediary and recruitment mandates", "Contract negotiation",
                         "Performance management and career development", "Athlete care"],
    "volta-consultancy": ["Club acquisitions", "Multi-club development", "Stakeholder management", "Academy and football business",
                          "Global training camps and team logistics"],
    "volta-intelligence": ["Player performance and development analysis", "Club and squad intelligence", "Scouting and player-to-club matching",
                           "League and market intelligence", "Bespoke football intelligence"],
}
KNOWS = {
    "volta-group": ["Football player development", "Football agent services", "Football club investment"],
    "team-volta": ["Football trials", "Football assessment camps", "Youth football development", "Football academy pathways"],
    "volta-management": ["Football agent", "Player representation", "Football player performance management", "Athlete care"],
    "volta-consultancy": ["Football club acquisition", "Multi-club ownership", "Football academy development", "Football training camps abroad"],
    "volta-intelligence": ["Football data analysis", "Football scouting reports", "Player performance analysis", "Football recruitment analysis"],
}
AREA = {"team-volta": [{"@type": "City", "name": "Reading"}, {"@type": "City", "name": "Woodley"}, {"@type": "City", "name": "Southampton"}, {"@type": "City", "name": "Romsey"}, {"@type": "Country", "name": "United Kingdom"}]}


def schema_graph(site_key, desc, canon, title):
    s = SITES[site_key]
    url = s["url"]
    oid = url + "/#organization"
    org = {
        "@type": "SportsOrganization" if site_key == "team-volta" else "Organization",
        "@id": oid, "name": s["name"], "alternateName": "Volta", "url": url + "/",
        "logo": {"@type": "ImageObject", "url": url + "/logo.png", "width": 512, "height": 512},
        "image": url + "/og.png", "description": desc,
        "email": "athletemanagement@voltasports.com", "address": ADDRESS,
        "contactPoint": {"@type": "ContactPoint", "contactType": "enquiries", "email": "athletemanagement@voltasports.com",
                         "availableLanguage": ["English"], "areaServed": "Worldwide"},
        "areaServed": AREA.get(site_key, "Worldwide"),
        "knowsAbout": KNOWS.get(site_key, []),
        "sameAs": [SITES[k]["url"] + "/" for k in ORDER if k != site_key and k not in NOINDEX_SITES],
    }
    if site_key == "team-volta":
        org["sport"] = "Football"
        org["location"] = [
            {"@type": "SportsActivityLocation", "name": "Woodford Park Leisure Centre", "address": {"@type": "PostalAddress", "streetAddress": "Haddon Drive", "addressLocality": "Woodley, Reading", "postalCode": "RG5 4LY", "addressCountry": "GB"}},
            {"@type": "SportsActivityLocation", "name": "Ganger Farm Sports Park", "address": {"@type": "PostalAddress", "streetAddress": "Ganger Farm Way", "addressLocality": "Romsey", "postalCode": "SO51 0EE", "addressCountry": "GB"}}]
    if site_key != "volta-group":
        org["parentOrganization"] = {"@id": SITES["volta-group"]["url"] + "/#organization", "name": "Volta Sports", "url": SITES["volta-group"]["url"] + "/"}
    else:
        org["subOrganization"] = [{"@type": "Organization", "name": SITES[k]["name"], "url": SITES[k]["url"] + "/"} for k in ORDER if k not in NOINDEX_SITES and k != site_key]
    if SERVICES.get(site_key):
        org["hasOfferCatalog"] = {"@type": "OfferCatalog", "name": s["name"] + " services", "itemListElement": [
            {"@type": "Offer", "itemOffered": {"@type": "Service", "name": n, "provider": {"@id": oid}, "areaServed": AREA.get(site_key, "Worldwide")}}
            for n in SERVICES[site_key]]}
    graph = [org,
             {"@type": "WebSite", "@id": url + "/#website", "url": url + "/", "name": s["name"], "alternateName": ["Volta", s["name"].replace(" ", "")],
              "publisher": {"@id": oid}, "inLanguage": "en-GB"},
             {"@type": "WebPage", "@id": canon + "#webpage", "url": canon, "name": title, "description": desc,
              "isPartOf": {"@id": url + "/#website"}, "about": {"@id": oid}, "inLanguage": "en-GB", "dateModified": TODAY,
              "primaryImageOfPage": {"@type": "ImageObject", "url": url + "/og.png"}}]
    import json
    return json.dumps({"@context": "https://schema.org", "@graph": graph}, ensure_ascii=False)


def head(site_key, title, desc, extra_jsonld="", path="/", noindex=False):
    s = SITES[site_key]
    canon = s["url"] + ("" if path == "/" else path)
    org = {
        "@context": "https://schema.org",
        "@type": "Organization",
        "name": s["name"],
        "url": s["url"],
        "description": desc,
        "parentOrganization": {"@type": "Organization", "name": "Volta Sports", "url": SITES["volta-group"]["url"]} if site_key != "volta-group" else None,
        "sameAs": [SITES[k]["url"] for k in LINKS.get(site_key, []) if k in SITES],
    }
    jsonld = schema_graph(site_key, desc, canon if path != "/" else s["url"] + "/", title)
    kws = ", ".join(["Volta", s["name"], "football", s["tag"]])
    return f"""<!doctype html>
<html lang="en-GB">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>{title}</title>
<meta name="description" content="{desc}">
<meta name="keywords" content="{kws}">
<meta name="robots" content="{'noindex,nofollow' if (PREVIEW or noindex or site_key in NOINDEX_SITES) else 'index,follow,max-image-preview:large'}">
<link rel="canonical" href="{canon if path != '/' else s['url'] + '/'}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="{s['name']}">
<meta property="og:title" content="{title}">
<meta property="og:description" content="{desc}">
<meta property="og:url" content="{canon if path != '/' else s['url'] + '/'}">
<meta property="og:image" content="{s['url']}/og.png">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="{s['name']}">
<meta property="og:locale" content="en_GB">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="{title}">
<meta name="twitter:description" content="{desc}">
<meta name="twitter:image" content="{s['url']}/og.png">
<meta name="theme-color" content="{s['accent']}">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="icon" href="/favicon-48.png" sizes="48x48" type="image/png">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
<link rel="preload" href="/fonts/montserrat.woff2" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="/fonts/public-sans.woff2" as="font" type="font/woff2" crossorigin>
<style>{CSS.replace('ACCENTD', s['hot']).replace('ONHOT', s['onhot']).replace('ACCENT', s['accent'])}</style>
<script type="application/ld+json">{jsonld}</script>
{extra_jsonld}
</head>
<body>
"""


PREVIEW_NOTE = "Partner preview. Wording, credentials and player stories are awaiting Volta approval before public launch."


def header(site_key, links, home="/"):
    s = SITES[site_key]
    nav = "".join(f'<a href="{h}">{t}</a>' for h, t in links)
    bar = f'<div class="previewbar" role="note">{PREVIEW_NOTE}</div>' if PREVIEW else ""
    return f"""{bar}<header class="top"><div class="wrap">
<a class="brand" href="{home}" aria-label="{s['name']} home">{v_mark(s['accent'], s['symbol'], 32)}<span>{s['short']}<small>{s['sub']}</small></span></a>
<button class="menu" aria-expanded="false" aria-controls="nav" onclick="var n=document.getElementById('nav');n.classList.toggle('open');this.setAttribute('aria-expanded',n.classList.contains('open'))">Menu</button>
<nav class="nav" id="nav" aria-label="Main">{nav}<a class="btn" href="#contact">Get in touch</a></nav>
</div></header>
"""


def _entry(k):
    if k in SITES:
        o = SITES[k]
        return o["name"], o["url"] + "/", o["accent"], o["symbol"], ROLES[k]
    o = EXTRA[k]
    return o["name"], o["url"], o["accent"], o["symbol"], o["role"]


def ecosystem_section(site_key, kicker="Part of Volta Sports", title=None, intro=None, keys=None):
    keys = keys if keys is not None else LINKS[site_key]
    title = title or "Where to go next."
    intro = intro or "Volta Sports brings together player development, representation and football advisory. Each part has its own site and its own team."
    cards = ""
    for k in keys:
        name, url, accent, symbol, role = _entry(k)
        here = k == site_key
        target = "" if here else ' target="_blank" rel="noopener"'
        cls = ' class="here"' if here else ""
        label = "You are here" if here else "Visit site"
        cards += (f'<a href="{url}"{cls}{target}>{v_mark(accent, symbol, 42)}'
                  f'<h3>{name}</h3><p>{role}</p><b>{label}</b></a>')
    return f"""<section class="sec" id="ecosystem"><div class="wrap">
<div class="head"><p class="kicker">{kicker}</p><h2>{title}</h2><p class="lede">{intro}</p></div>
<div class="eco">{cards}</div>
</div></section>
"""


def contact_section(site_key, title, body, enquiry_types, button="Send enquiry", player_fields=False, service_options=None, message_label="Message"):
    code, reply = DIVISION[site_key]
    opts = "".join(f"<option>{o}</option>" for o in enquiry_types)
    extra = ""
    service = ""
    if service_options:
        sopts = "".join(f"<option>{o}</option>" for o in service_options)
        service = f'<label>Service required<select name="service">{sopts}</select></label>'
    if player_fields:
        extra = """<div class="row2"><label>Player age group<select name="age_group"><option value="">Choose</option><option>Under 12</option><option>U12 to U14</option><option>U15 to U16</option><option>U17 to U18</option><option>U19 to U23</option><option>Senior (23+)</option></select></label>
<label>Town or postcode area<input name="location" maxlength="80" placeholder="e.g. Reading or RG30" autocomplete="postal-code"></label></div>"""
    return f"""<section class="sec alt" id="contact"><div class="wrap"><div class="split">
<div><p class="kicker">Contact</p><h2>{title}</h2><p class="lede">{body}</p>
<p class="mute">Prefer email? <a href="mailto:{reply}">{reply}</a>. Enquiries go to the Volta team and are never shared outside Volta.</p></div>
<div>
<form id="enq" novalidate>
<input type="hidden" name="division" value="{code}">
<div class="hp" aria-hidden="true"><label>Leave this empty<input name="website" tabindex="-1" autocomplete="off"></label></div>
<div class="row2"><label>Your name<input name="name" required maxlength="120" autocomplete="name"></label>
<label>Email<input type="email" name="email" required maxlength="200" autocomplete="email"></label></div>
<div class="row2"><label>Phone (optional)<input name="phone" maxlength="40" autocomplete="tel"></label>
<label>Organisation (if any)<input name="organisation" maxlength="160" autocomplete="organization"></label></div>
{extra}
<label>Enquiry type<select name="enquiry_type">{opts}</select></label>
{service}
<label>{message_label}<textarea name="message" required maxlength="4000"></textarea></label>
<button class="btn" type="submit">{button}</button>
</form>
<div class="ok" id="ok" role="status">Thank you. Your enquiry has been received and the Volta team will come back to you directly from {reply}.</div>
<div class="err" id="err" role="alert">Your enquiry did not send. Check your connection and try again, or email <a href="mailto:{reply}">{reply}</a>.</div>
</div>
</div></div></section>
<script>
(function(){{
var f=document.getElementById('enq');if(!f)return;
f.addEventListener('submit',function(e){{
e.preventDefault();
if(!f.reportValidity())return;
var d=Object.fromEntries(new FormData(f).entries());
if(d.website){{f.style.display='none';document.getElementById('ok').style.display='block';return;}}
delete d.website;
if(d.service){{d.message='Service required: '+d.service+'\\n\\n'+(d.message||'');}}delete d.service;
Object.keys(d).forEach(function(k){{if(d[k]==='')d[k]=null;}});
d.source_url=location.href.slice(0,400);
var b=f.querySelector('button');b.disabled=true;b.textContent='Sending…';
fetch('{ENQUIRY_URL}',{{method:'POST',headers:{{'Content-Type':'application/json'}},body:JSON.stringify(d)}})
.then(function(r){{if(!r.ok)throw new Error(r.status);f.style.display='none';document.getElementById('err').style.display='none';document.getElementById('ok').style.display='block';}})
.catch(function(){{b.disabled=false;b.textContent='Try again';document.getElementById('err').style.display='block';}});
}});
}})();
</script>
"""


def footer(site_key, links, blurb, disclaimer="", eco_keys=None, home="/"):
    s = SITES[site_key]
    eco = ""
    for k in (eco_keys if eco_keys is not None else LINKS[site_key]):
        name, url, _, _, role = _entry(k)
        if k == site_key:
            eco += f'<li><a href="{home}">{name} (this site)</a><small>{role}</small></li>'
        else:
            eco += f'<li><a href="{url}" target="_blank" rel="noopener">{name}</a><small>{role}</small></li>'
    nav = "".join(f'<li><a href="{h}">{t}</a></li>' for h, t in links)
    disc = f'<div class="disc">{disclaimer}</div>' if disclaimer else ""
    return f"""<footer><div class="wrap">
<div class="cols">
<div><a class="brand" href="{home}">{v_mark(s['accent'], s['symbol'], 34)}<span>{s['short']}<small>{s['sub']}</small></span></a><p style="margin-top:16px;max-width:36ch">{blurb}</p></div>
<div><h4>Explore</h4><ul>{nav}<li><a href="#contact">Contact</a></li></ul></div>
<div><h4>Volta Sports</h4><ul>{eco}</ul></div>
</div>
{disc}
<div class="fine">© 2026 Volta Sports. Team Volta Ltd, 46 Cranbury Road, Reading, Berkshire RG30 2XD. The Volta names describe a public brand family, not a corporate structure. Nothing on this site is an offer of securities, a guarantee of any football outcome, or legal or financial advice.</div>
</div></footer>
</body></html>
"""


def sitemap(site_key, paths=("/",)):
    s = SITES[site_key]
    img = f"<image:image><image:loc>{s['url']}/og.png</image:loc></image:image>"
    urls = "".join(f"<url><loc>{s['url']}{p if p != '/' else '/'}</loc><lastmod>{TODAY}</lastmod>{img if p == '/' else ''}</url>" for p in paths)
    return f'<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">{urls}</urlset>'


def robots(site_key):
    if PREVIEW or site_key in NOINDEX_SITES:
        return "# Not for search indexing yet\nUser-agent: *\nDisallow: /\n"
    return f"User-agent: *\nAllow: /\nDisallow: /partners\nSitemap: {SITES[site_key]['url']}/sitemap.xml\n"


def vercel_json():
    hdrs = [
        {"key": "X-Content-Type-Options", "value": "nosniff"},
        {"key": "X-Frame-Options", "value": "SAMEORIGIN"},
        {"key": "Referrer-Policy", "value": "strict-origin-when-cross-origin"},
        {"key": "Cache-Control", "value": "public, max-age=0, must-revalidate"},
    ]
    if PREVIEW:
        hdrs.append({"key": "X-Robots-Tag", "value": "noindex, nofollow"})
    import json
    return json.dumps({"cleanUrls": True, "trailingSlash": False,
                       "headers": [{"source": "/(.*)", "headers": hdrs}]}, indent=2) + "\n"


VERCEL_JSON = vercel_json()

# Basic-auth gate for partner-only areas (Vercel Routing Middleware).
# The password lives in the PARTNER_PASSWORD environment variable on Vercel, never in the repo.
def middleware_js(matcher):
    import json
    return """import { next } from '@vercel/functions';
import { neon } from '@neondatabase/serverless';

export const config = { matcher: %s };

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
    const m = (request.headers.get('cookie') || '').match(/(?:^|;\\s*)vi_code=([^;]+)/);
    const fromCookie = m ? decodeURIComponent(m[1]) : '';
    if (fromCookie && await staffCode(fromCookie)) return pass();
    if (password && await staffCode(password)) {
      return pass({ 'Set-Cookie': 'vi_code=' + encodeURIComponent(password.trim().toUpperCase()) + '; Path=/; Max-Age=' + 90 * 86400 + '; HttpOnly; Secure; SameSite=Lax' });
    }
  }
  return unauthorised();
}
""" % json.dumps(matcher)


PACKAGE_JSON = """{
  "name": "volta-site",
  "private": true,
  "type": "module",
  "dependencies": { "@vercel/functions": "^3.10.0", "@neondatabase/serverless": "^1.0.0" }
}
"""
