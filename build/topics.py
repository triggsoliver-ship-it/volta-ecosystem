# Topic pages (10 Dec 2026): one page per thing people search for.
# Copy uses only facts already published on the Volta sites. Change wording here.
import json
from shared import *
from data import FIXTURES

FAQ_NOTE = ""


def _opponents():
    seen = []
    for y in sorted(FIXTURES, reverse=True):
        for opp, _ in FIXTURES[y]:
            if opp not in seen:
                seen.append(opp)
    return seen


def _faq(faqs):
    items = "".join(f'<details class="faq"><summary>{q}</summary><p>{a}</p></details>' for q, a in faqs)
    return f'<section class="sec alt" id="questions"><div class="wrap"><div class="split"><div><h2>Common questions.</h2></div><div>{items}</div></div></div></section>'


def _related(site_key, slug):
    others = [t for t in TOPICS[site_key] if t["slug"] != slug]
    if not others:
        return ""
    cards = "".join(f'<a class="cell rel" href="/{t["slug"]}"><h3>{t["h1"]}</h3><p>{t["card"]}</p></a>' for t in others)
    return f'<section class="sec" id="more"><div class="wrap"><div class="head"><h2>More from {SITES[site_key]["name"]}.</h2></div><div class="grid g3">{cards}<a class="cell rel" href="/"><h3>{SITES[site_key]["name"]} home</h3><p>Everything we do, in one place.</p></a></div></div></section>'


def topics_block(site_key):
    ts = TOPICS.get(site_key, [])
    if not ts:
        return ""
    cards = "".join(f'<a class="cell rel" href="/{t["slug"]}"><h3>{t["h1"]}</h3><p>{t["card"]}</p></a>' for t in ts)
    return f'<section class="sec" id="guides"><div class="wrap"><div class="head"><h2>Find out more.</h2></div><div class="grid g3">{cards}</div></div></section>\n'


def topic_page(site_key, t, write, home_links, contact_args, footer_blurb, disclaimer=""):
    s = SITES[site_key]
    url = f'{s["url"]}/{t["slug"]}'
    crumbs = {"@context": "https://schema.org", "@type": "BreadcrumbList", "itemListElement": [
        {"@type": "ListItem", "position": 1, "name": s["name"], "item": s["url"] + "/"},
        {"@type": "ListItem", "position": 2, "name": t["h1"], "item": url}]}
    faq = {"@context": "https://schema.org", "@type": "FAQPage", "mainEntity": [
        {"@type": "Question", "name": q, "acceptedAnswer": {"@type": "Answer", "text": re.sub("<[^>]+>", "", a)}} for q, a in t["faqs"]]}
    svc = {"@context": "https://schema.org", "@type": "Service", "name": t["h1"], "description": t["desc"], "url": url,
           "serviceType": t["service"], "provider": {"@id": s["url"] + "/#organization"},
           "areaServed": t.get("area", "Worldwide")}
    extra = "".join(f'<script type="application/ld+json">{json.dumps(x, ensure_ascii=False)}</script>\n' for x in (crumbs, faq, svc))
    h = head(site_key, t["title"], t["desc"], extra_jsonld=extra, path="/" + t["slug"])
    h += header(site_key, [("/" + a if a.startswith("#") else a, b) for a, b in home_links])
    cta2 = t.get("cta2")
    h += f"""<section class="hero"><div class="wrap"><div>
<nav class="crumbs" aria-label="Breadcrumb"><a href="/">{s["name"]}</a> <span aria-hidden="true">/</span> {t["h1"]}</nav>
<h1 style="font-size:clamp(38px,5.2vw,72px);max-width:18ch">{t["h1"]}</h1>
<p class="lede" style="margin-top:26px">{t["lede"]}</p>
<div class="cta"><a class="btn" href="{t["cta"][1]}">{t["cta"][0]}</a>{f'<a class="btn ghost" href="{cta2[1]}">{cta2[0]}</a>' if cta2 else ''}</div></div>
</div></section>
{t["body"]}
{_faq(t["faqs"])}
{_related(site_key, t["slug"])}
"""
    h += contact_section(site_key, *contact_args[0], **contact_args[1])
    h += footer(site_key, [("/" + a if a.startswith("#") else a, b) for a, b in home_links], footer_blurb, disclaimer=disclaimer)
    write(site_key, h, path=f'{t["slug"]}/index.html')


import re
OPP = _opponents()
OPP_TXT = ", ".join(OPP[:10])

TOPICS = {
"team-volta": [
 {"slug": "football-trials", "service": "Football trials and assessment camps",
  "title": "Football Trials in Reading and Southampton | Team Volta",
  "desc": "Two-day football assessment camps in Reading and Southampton, run by UEFA-qualified coaches. Strong performers are selected for showcase fixtures against professional academies.",
  "h1": "Football trials in Reading and Southampton",
  "card": "Two-day assessment camps, and how players are selected for showcase fixtures.",
  "area": [{"@type": "City", "name": "Reading"}, {"@type": "City", "name": "Woodley"}, {"@type": "City", "name": "Southampton"}, {"@type": "City", "name": "Romsey"}],
  "lede": "Team Volta runs two-day assessment camps in Reading and Southampton. They are run by UEFA-qualified coaches, every player gets structured feedback, and strong performers are selected for a showcase fixture against a professional academy.",
  "cta": ("See dates and apply", SHOWCASE_APPLY), "cta2": ("Ask a question", "#contact"),
  "body": f"""<section class="sec" id="camps"><div class="wrap"><div class="split">
<div><h2>How the camps work.</h2>
<p class="lede">Each camp runs over two days. Coaches watch players in training and games and record fair, structured feedback for every player, whether or not they are selected.</p>
<p class="mute">Registration is handled at showcasetrials.football. New locations follow demand: tell us your town or postcode and, where interest clusters, we add camps.</p></div>
<div class="grid g2" style="gap:18px">
<div class="cell"><h3>Reading</h3><p>Two-day camp at <a href="https://www.google.com/maps/search/?api=1&query=Woodford+Park+Leisure+Centre+Woodley+RG5+4LY" rel="noopener">Woodford Park Leisure Centre, Haddon Drive, Woodley, Reading RG5 4LY</a>.</p><p style="margin-top:10px"><a href="{SHOWCASE_APPLY}?showcase-location=reading">Apply for Reading</a></p></div>
<div class="cell"><h3>Southampton</h3><p>Two-day camp at <a href="https://www.google.com/maps/search/?api=1&query=Ganger+Farm+Sports+Park+Romsey+SO51+0EE" rel="noopener">Ganger Farm Sports Park, Ganger Farm Way, Romsey SO51 0EE</a>.</p><p style="margin-top:10px"><a href="{SHOWCASE_APPLY}?showcase-location=southampton">Apply for Southampton</a></p></div>
</div></div></div></section>
<section class="sec dark" id="after"><div class="wrap">
<div class="head"><h2>What happens after a camp.</h2></div>
<div class="steps">
<div class="step"><div><h3>Feedback</h3><p>Every assessed player receives respectful feedback and a realistic next step.</p></div></div>
<div class="step"><div><h3>Showcase selection</h3><p>Strong performers are selected for a showcase fixture against a professional academy, supported by match analysis, video and a development plan.</p></div></div>
<div class="step"><div><h3>Training</h3><p>Players can join weekly training groups, individual technical sessions, strength and conditioning, and recovery support.</p></div></div>
<div class="step"><div><h3>Progression</h3><p>As players develop, Team Volta supports their progression towards suitable opportunities in the professional game.</p></div></div>
</div></div></section>
<section class="sec" id="record"><div class="wrap">
<div class="head"><h2>Showcase fixtures since 2020.</h2>
<p class="lede">Team Volta has played 40+ showcase fixtures against professional academies, and players have secured 100+ trials, 25+ scholarship placements and 10+ professional contracts. Recent opposition includes {OPP_TXT}.</p></div>
</div></section>""",
  "faqs": [
   ("Where are Team Volta's football trials held?", "Two-day assessment camps run at Woodford Park Leisure Centre, Haddon Drive, Woodley, Reading RG5 4LY, and for Southampton at Ganger Farm Sports Park, Ganger Farm Way, Romsey SO51 0EE. New locations are added where interest clusters, so tell us your town or postcode."),
   ("Who runs the assessment camps?", "UEFA-qualified coaches, who record structured feedback for every player."),
   ("What happens if my child is selected?", "Selected players play in a showcase fixture against a professional academy, supported by match analysis, video and a development plan."),
   ("Does a camp guarantee a trial or contract?", "No. We do not promise contracts or trials. Every player gets honest feedback and realistic options."),
   ("How do I apply?", f'Registration is handled at showcasetrials.football. <a href="{SHOWCASE_APPLY}">See dates and apply</a>.'),
  ]},
 {"slug": "released-players", "service": "Football trials and development for released players",
  "title": "Football Trials for Released Academy Players | Team Volta",
  "desc": "Released from an academy? Team Volta assessment camps, weekly training and showcase fixtures against professional academies help released players find their next step.",
  "h1": "Football trials for released players",
  "card": "A route back into the game for players released by an academy.",
  "area": [{"@type": "Country", "name": "United Kingdom"}],
  "lede": "Being released by an academy is not the end of the road. Team Volta works with grassroots, academy and released players through assessment camps, weekly training and showcase fixtures against professional academies.",
  "cta": ("Apply for an assessment camp", SHOWCASE_APPLY), "cta2": ("Talk to us", "#contact"),
  "body": """<section class="sec"><div class="wrap"><div class="split">
<div><h2>A structured way back.</h2>
<p class="lede">Released players often need two things: to keep developing, and to be seen again by the right clubs. Team Volta does both, with honest feedback at every stage.</p></div>
<div class="grid g2" style="gap:18px">
<div class="cell"><h3>Assessment</h3><p>Two-day assessment camps and referral assessments with structured development feedback.</p></div>
<div class="cell"><h3>Training</h3><p>Weekly training groups, individual technical sessions, strength and conditioning, osteopathy and recovery.</p></div>
<div class="cell"><h3>Showcase fixtures</h3><p>Selection for showcase fixtures against professional academies, with match analysis and video.</p></div>
<div class="cell"><h3>Mentoring</h3><p>Career and development guidance, mindset and confidence, and support through trials and club transitions.</p></div>
</div></div></div></section>
<section class="sec dark"><div class="wrap">
<div class="head"><h2>Where Volta players have gone.</h2>
<p class="lede">Players coached by Volta staff have gone on to scholarships and professional contracts at home and abroad, including Southampton to Blackburn Rovers, Coventry City to SV Ried in Austria, and a Reading scholar signing for Brighton and Hove Albion.</p></div>
</div></section>""",
  "faqs": [
   ("I've been released by an academy. Can Team Volta help?", "Yes. Team Volta works with grassroots, academy and released players through assessment camps, weekly training and showcase fixtures against professional academies."),
   ("Will I be seen by professional clubs?", "Strong performers at assessment camps are selected for showcase fixtures against professional academies. Full-match recordings are available to clubs and partners on request."),
   ("Is there a guarantee of a new club?", "No. We do not promise contracts or trials. You get honest feedback and realistic options."),
   ("Do I need an agent to join Team Volta?", "No. Training with Team Volta never requires or implies representation."),
  ]},
 {"slug": "football-training", "service": "Football training and player development",
  "title": "Football Training in Reading | Team Volta",
  "desc": "Weekly football training groups, individual technical sessions, strength and conditioning, video analysis and mentoring from Team Volta's UEFA-qualified coaches.",
  "h1": "Football training and player development",
  "card": "Weekly training, technical sessions, analysis and mentoring.",
  "area": [{"@type": "City", "name": "Reading"}, {"@type": "Country", "name": "United Kingdom"}],
  "lede": "Team Volta's weekly training groups and individual sessions are led by UEFA-qualified coaches, with analysis, strength and conditioning, recovery and mentoring brought together around each player.",
  "cta": ("Ask about training", "#contact"), "cta2": ("Assessment camps", "/football-trials"),
  "body": """<section class="sec"><div class="wrap">
<div class="head"><h2>What players get.</h2></div>
<div class="grid g4">
<div class="cell"><h3>Training</h3><ul><li>Weekly training groups</li><li>Individual technical sessions</li><li>Position-specific guidance</li><li>Training camps</li></ul></div>
<div class="cell"><h3>Physical support</h3><ul><li>Strength and conditioning</li><li>Osteopathy and recovery</li></ul></div>
<div class="cell"><h3>Analysis</h3><ul><li>Match and training analysis</li><li>Video clips and feedback</li><li>Development plans</li></ul></div>
<div class="cell"><h3>Mentoring</h3><ul><li>Career and development guidance</li><li>Mindset and confidence</li><li>Player and family support</li></ul></div>
</div></div></section>
<section class="sec dark"><div class="wrap"><div class="split">
<div><h2>Safeguarding and honesty first.</h2></div>
<p class="lede">Consent, guardian involvement and limits on how young players' information and footage are used. Clear information before you register, and no promises of contracts or trials.</p>
</div></div></section>""",
  "faqs": [
   ("Who coaches Team Volta training?", "UEFA-qualified coaches, working with vetted specialists in strength and conditioning, osteopathy and recovery."),
   ("Is training only for academy players?", "No. Team Volta works with grassroots, academy and released players."),
   ("Do players get video and feedback?", "Yes. Match and training analysis, video clips, feedback and development plans are part of the programme."),
   ("How do I find out about places?", "Send an enquiry with the player's age group and where you are, and we will explain the options."),
  ]},
],
"volta-management": [
 {"slug": "football-agent", "service": "Football agent and player representation",
  "title": "FIFA-Licensed Football Agent | Volta Management",
  "desc": "Volta Management: a FIFA-licensed football agent with a dedicated agent for every player. Player and club intermediary work, contract negotiation and relationships on five continents.",
  "h1": "Football agent and player representation",
  "card": "A dedicated, FIFA-licensed agent, and how representation works.",
  "lede": "Each Volta Management player has a dedicated agent, with the right specialists brought together around their needs. A FIFA-licensed agent works alongside UEFA-qualified coaches and specialists in analysis, performance development and athlete care.",
  "cta": ("Start a conversation", "#contact"), "cta2": ("Explore player journeys", "/#journeys"),
  "body": """<section class="sec"><div class="wrap">
<div class="head"><h2>What our agency work covers.</h2></div>
<div class="grid g3">
<div class="cell"><h3>Player intermediary</h3><p>Representing the player in transfers, contracts and career moves.</p></div>
<div class="cell"><h3>Club intermediary and recruitment mandates</h3><p>Working for clubs to find the right player for a specific role.</p></div>
<div class="cell"><h3>Contract negotiation</h3><p>Prepared, well-informed negotiation: structures, options, bonuses, sell-ons and the decisions behind them.</p></div>
</div></div></section>
<section class="sec dark"><div class="wrap">
<div class="head"><h2>Relationships on five continents.</h2>
<p class="lede">Volta Management works with clubs, agencies and decision-makers across Europe, Africa, Asia (including the Middle East), North America and South America, with knowledge of clubs, pathways and transfer windows.</p></div>
</div></section>
<section class="sec"><div class="wrap"><div class="split">
<div><h2>How representation works.</h2>
<p class="lede">Representation is only ever offered where it is appropriate, lawful and agreed in writing with the player and, for younger players, their family.</p></div>
<div class="grid" style="gap:18px">
<div class="pitch"><h3>Written agreements</h3><p class="mute">Scope, fees and conflicts set out before we act.</p></div>
<div class="pitch"><h3>Regulation first</h3><p class="mute">Licence, mandate, conflict and minors checks before any approach.</p></div>
<div class="pitch"><h3>Our commitment</h3><p class="mute">Clear plans, honest advice and consistent support, demonstrated through the work we do.</p></div>
</div></div></div></section>""",
  "faqs": [
   ("Is Volta Management a licensed football agency?", "Our team includes a FIFA-licensed football agent, working alongside UEFA-qualified coaches and specialists in analysis, performance development and athlete care."),
   ("Will I have my own agent?", "Yes. Each player has a dedicated agent, with the right specialists brought together around their needs."),
   ("Do you represent younger players?", "Representation is only offered where it is appropriate, lawful and agreed in writing with the player and, for younger players, their family. Licence, mandate, conflict and minors checks come before any approach."),
   ("Do you work for clubs as well as players?", "Yes. We act as club intermediary and take recruitment mandates."),
   ("Where can you place players?", "We work with clubs, agencies and decision-makers across Europe, Africa, Asia (including the Middle East), North America and South America."),
  ]},
 {"slug": "performance-management", "service": "Player performance management and athlete care",
  "title": "Performance Management and Athlete Care | Volta Management",
  "desc": "Performance management, career development and athlete care for footballers: individual development plans, coaching, analysis, mentoring and family support under one coordinated plan.",
  "h1": "Performance management and athlete care",
  "card": "One coordinated plan for the player and the person.",
  "lede": "Accelerated development through performance management and athlete care. One coordinated plan, supporting the player and the person at every stage: grassroots, academy and professional.",
  "cta": ("Start a conversation", "#contact"), "cta2": ("Explore player journeys", "/#journeys"),
  "body": """<section class="sec"><div class="wrap">
<div class="head"><h2>Develop the Person. Build the Player. Maximise the Performer.</h2>
<p class="lede">We bring together coaching, analysis, mentoring and personal support around each player. Clear development priorities help players improve their performance, while consistent athlete care supports their confidence, stability and adjustment to the demands of professional football.</p></div>
<div class="grid g2">
<div class="cell"><h3>Performance management and career development</h3><ul><li>Long-term player support</li><li>Individual performance development plans</li><li>Coaching, analysis and development reviews</li><li>Career planning and club suitability analysis</li><li>Player, family and club liaison</li></ul></div>
<div class="cell"><h3>Athlete care</h3><ul><li>Personal development plans</li><li>Education and mentoring</li><li>Player and family support</li><li>Relocation and life administration</li><li>Commercial and image rights</li></ul></div>
</div></div></section>
<section class="sec dark"><div class="wrap">
<div class="head"><h2>In practice.</h2>
<p class="lede">Performance development support at Reading helped Caylan Vickers progress towards his next opportunity, with Volta supporting his move to Brighton &amp; Hove Albion. Michael Olise worked with Volta staff on performance development during his time at Reading, helping build the foundations for his continued progression.</p>
<p class="mute">Pathways are illustrative. Individual outcomes vary.</p></div>
</div></section>""",
  "faqs": [
   ("What is performance management for footballers?", "A coordinated plan of coaching, analysis and development reviews built around one player, with clear development priorities that are reviewed and adapted as their career develops."),
   ("What does athlete care include?", "Personal development plans, education and mentoring, player and family support, relocation and life administration, and commercial and image rights."),
   ("Is this only for professionals?", "No. Support covers grassroots, academy and professional stages."),
   ("How do you start?", "We start by understanding the player: their ambitions, circumstances and next stage of development. Together we agree a performance development and athlete care plan."),
  ]},
],
"volta-consultancy": [
 {"slug": "football-club-acquisition", "service": "Football club acquisition and multi-club ownership advisory",
  "title": "Football Club Acquisition Advice | Volta Consultancy",
  "desc": "Independent advice for buying a football club: target identification, club evaluation, ownership structures, due diligence coordination, multi-club structures and stakeholder management.",
  "h1": "Football club acquisition and multi-club ownership",
  "card": "Buying a club, building a multi-club structure, and what comes after.",
  "lede": "Independent football expertise for qualified investors, ownership groups and football organisations, from identifying and evaluating a club through to the transaction, the ownership structure and what happens after the deal.",
  "cta": ("Request a private conversation", "#contact"),
  "body": """<section class="sec"><div class="wrap">
<div class="head"><h2>What we cover.</h2></div>
<div class="grid g2">
<div class="cell"><h3>Club acquisitions</h3><p>Target identification, club evaluation, transaction stages, ownership structures and due diligence coordination.</p></div>
<div class="cell"><h3>Multi-club development</h3><p>Designing and operating multi-club structures with coherent sporting and commercial logic.</p></div>
<div class="cell"><h3>Stakeholder management</h3><p>Governing bodies, leagues, local authorities, supporters and existing owners, handled with discretion.</p></div>
<div class="cell"><h3>Academy and football business</h3><p>Academy strategy, recruitment operations and football business improvement after the deal.</p></div>
</div></div></section>
<section class="sec dark"><div class="wrap">
<div class="head"><h2>How we find opportunities.</h2>
<p class="lede">A research engine tracks public signals of club ownership change and football investment interest, such as published ownership changes, club sale processes and multi-club moves, and turns them into short, evidence-backed briefings our advisers act on personally. We use only public or directly shared information.</p></div>
</div></section>
<section class="sec"><div class="wrap">
<div class="head"><h2>How we work.</h2></div>
<div class="grid g4">
<div class="cell"><h3>Understand</h3><p>We discuss your objectives, requirements and the outcome you want to achieve.</p></div>
<div class="cell"><h3>Assess</h3><p>We assess suitability, feasibility, budget and timing, drawing on our research and global relationships.</p></div>
<div class="cell"><h3>Agree</h3><p>We agree the scope, responsibilities, fees and terms before work begins.</p></div>
<div class="cell"><h3>Deliver</h3><p>We coordinate the agreed services and specialist partners, keeping you informed throughout.</p></div>
</div></div></section>""",
  "faqs": [
   ("Who do you advise on club acquisitions?", "Individuals and family offices with confirmed football investment ambitions, existing ownership groups, strategic investors, and the lawyers, accountants and corporate finance advisers who work with them."),
   ("Do you help after the deal?", "Yes. Academy strategy, recruitment operations, stakeholder management and football business improvement after the deal."),
   ("Can you help set up a multi-club structure?", "Yes. We design and operate multi-club structures with coherent sporting and commercial logic."),
   ("Is the conversation confidential?", "Yes. Investor relationships and mandates are held in a separate, access-controlled record, and we reply directly and in confidence."),
   ("Do you give legal or financial advice?", "No. We provide football expertise and coordinate the legal, financial and due diligence specialists a transaction needs."),
  ]},
 {"slug": "football-training-camps-abroad", "service": "Football training camps and team logistics",
  "title": "Football Training Camps Abroad | Volta Consultancy",
  "desc": "Football training camps worldwide for clubs and academies: accommodation, training facilities, transport, friendly fixtures and supporting services, coordinated around each club's needs.",
  "h1": "Football training camps abroad",
  "card": "Training camps worldwide, organised around your squad.",
  "lede": "We facilitate training camps worldwide, coordinating accommodation, training facilities, transport, friendly fixtures and supporting services around each club’s requirements.",
  "cta": ("Plan a training camp", "#contact"),
  "body": """<section class="sec"><div class="wrap">
<div class="head"><h2>What we organise.</h2></div>
<div class="grid g3">
<div class="cell"><h3>Accommodation</h3><p>Squad and staff accommodation matched to your budget and schedule.</p></div>
<div class="cell"><h3>Training facilities</h3><p>Pitches and facilities booked around your training plan.</p></div>
<div class="cell"><h3>Transport</h3><p>Travel and transfers for players, staff and kit.</p></div>
<div class="cell"><h3>Friendly fixtures</h3><p>Matches arranged through our relationships with clubs and academies.</p></div>
<div class="cell"><h3>Supporting services</h3><p>The specialist partners your camp needs, coordinated in one place.</p></div>
</div></div></section>
<section class="sec dark"><div class="wrap">
<div class="head"><h2>Global connections, practical delivery.</h2>
<p class="lede">Drawing on the breadth and depth of our global relationships across the football ecosystem, we connect clients with clubs, academies and specialist partners. Our team includes a FIFA-licensed football agent, a UEFA-licensed coach and a Premier League coach developer.</p></div>
</div></section>
<section class="sec"><div class="wrap">
<div class="head"><h2>How we work.</h2></div>
<div class="grid g4">
<div class="cell"><h3>Understand</h3><p>We discuss your objectives, requirements and the outcome you want to achieve.</p></div>
<div class="cell"><h3>Assess</h3><p>We assess suitability, feasibility, budget and timing, drawing on our research and global relationships.</p></div>
<div class="cell"><h3>Agree</h3><p>We agree the scope, responsibilities, fees and terms before work begins.</p></div>
<div class="cell"><h3>Deliver</h3><p>We coordinate the agreed services and specialist partners, keeping you informed throughout.</p></div>
</div></div></section>""",
  "faqs": [
   ("Who are your training camps for?", "Clubs, academies and football organisations planning a camp abroad."),
   ("What is included?", "Accommodation, training facilities, transport, friendly fixtures and supporting services, coordinated around your requirements."),
   ("Can you arrange friendly matches?", "Yes. Friendly fixtures are arranged through our relationships with clubs and academies."),
   ("How do we start?", "Tell us your squad, dates, budget and what you want from the camp. We assess what fits, agree scope and fees, then coordinate everything and keep you informed."),
  ]},
],
"volta-intelligence": [
 {"slug": "football-scouting-reports", "service": "Football scouting reports and recruitment analysis",
  "title": "Football Scouting Reports | Volta Intelligence",
  "desc": "Football scouting reports, player shortlists and player-to-club matching for clubs, scouting teams, agents and agencies, built on performance data and football expertise.",
  "h1": "Football scouting reports and recruitment analysis",
  "card": "Shortlists and comparisons built around the role a club needs.",
  "lede": "Compare player profiles and build shortlists assessed against the role, level and playing approach a club needs, with squad, league and market context to support recruitment decisions.",
  "cta": ("Request an analysis package", "#contact"),
  "body": """<section class="sec"><div class="wrap">
<div class="head"><h2>What a report can cover.</h2></div>
<div class="grid g3">
<div class="cell"><h3>Scouting and player-to-club matching</h3><p>Compare player profiles and build shortlists assessed against the role, level and playing approach a club needs.</p></div>
<div class="cell"><h3>Club and squad intelligence</h3><p>Understand squad balance, playing style, positional needs and team performance to support planning.</p></div>
<div class="cell"><h3>League and market intelligence</h3><p>Compare competitions, player profiles and recruitment markets to understand context, suitability and potential pathways.</p></div>
</div></div></section>
<section class="sec dark"><div class="wrap">
<div class="head"><h2>Reports and packages.</h2></div>
<div class="grid g2">
<div class="cell"><h3>Individual reports and projects</h3><ul><li>Player reports and comparisons</li><li>Scouting and recruitment studies</li><li>Bespoke football research</li></ul></div>
<div class="cell"><h3>Ongoing intelligence support</h3><ul><li>Regular scouting and club reports</li><li>Player performance monitoring</li><li>Agency analysis packages</li></ul></div>
</div></div></section>
<section class="sec"><div class="wrap"><div class="split">
<div><h2>How we work.</h2></div>
<div class="steps">
<div class="step"><div><h3>Understand your question</h3><p>Tell us what you need to assess and the decision you are trying to make.</p></div></div>
<div class="step"><div><h3>Agree the brief</h3><p>Confirm the scope, available data, deliverables, timing and fees.</p></div></div>
<div class="step"><div><h3>Prepare the analysis</h3><p>Bring together relevant data, comparisons and football insight in a clear report.</p></div></div>
<div class="step"><div><h3>Explain the findings</h3><p>Discuss what the analysis shows and identify useful next steps or ongoing support.</p></div></div>
</div></div></div></section>""",
  "faqs": [
   ("Who are scouting reports for?", "Clubs and scouting teams, and agents and agencies supporting their players."),
   ("Can you find players for a specific role?", "Yes. We compare player profiles and build shortlists assessed against the role, level and playing approach the club needs."),
   ("Is it a one-off report or ongoing?", "Either. Choose an individual report or study, or ongoing support such as regular scouting and club reports."),
   ("What data do you use?", "Relevant performance, physical and contextual data, interpreted through football expertise. We explain how comparisons have been made."),
  ]},
 {"slug": "player-performance-analysis", "service": "Football player performance analysis",
  "title": "Player Performance Analysis | Volta Intelligence",
  "desc": "Player performance analysis for footballers and agents: strengths, playing characteristics and development priorities, compared with players in the same role using positional benchmarks.",
  "h1": "Player performance analysis",
  "card": "How a player compares in their role, and where to focus.",
  "lede": "Understand your strengths, how you compare in your role and where to focus your development. We assess playing characteristics and development priorities using relevant performance data and positional benchmarks.",
  "cta": ("Request an analysis package", "#contact"),
  "body": """<section class="sec"><div class="wrap">
<div class="head"><h2>Questions we answer.</h2></div>
<ul class="qs">
<li>How does my performance compare with players in the same role?</li>
<li>How do these leagues compare for a particular type of player?</li>
<li>Where should I focus my development next?</li>
</ul></div></section>
<section class="sec dark"><div class="wrap">
<div class="head"><h2>Who it is for.</h2></div>
<div class="grid g2">
<div class="cell"><h3>Players</h3><p>Understand your strengths, how you compare in your role and where to focus your development.</p></div>
<div class="cell"><h3>Agents and agencies</h3><p>Use player analysis, club comparisons and market context to support your players and career discussions.</p></div>
</div></div></section>
<section class="sec"><div class="wrap"><div class="split">
<div><h2>Clear evidence. Relevant context. Practical interpretation.</h2></div>
<p class="lede">We bring relevant performance, physical and contextual data together with football expertise. We explain what the analysis shows, how comparisons have been made and what the findings mean for you, with the opportunity to discuss the findings.</p>
</div></div></section>""",
  "faqs": [
   ("What does a player performance report include?", "Strengths, playing characteristics and development priorities, compared against positional benchmarks, with a discussion of what the findings mean."),
   ("Can I get ongoing analysis?", "Yes. Player performance monitoring is available as ongoing support."),
   ("Can agents commission reports for their players?", "Yes. Agency analysis packages combine player analysis, club comparisons and market context."),
   ("How long does it take?", "Timing is agreed with you in the brief, alongside the scope, deliverables and fees."),
  ]},
],
}
