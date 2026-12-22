// ---- Staff sign-in, agencies, representation, opportunities and outreach ----
var ME={role:'admin',name:null,setup:true};
function showLogin(msg){var o=$('#ix-login');if(!o.hidden&&!msg)return;o.hidden=false;$('#ix-lmsg').textContent=msg||'';setTimeout(function(){$('#ix-lcode').focus();},50);}
$('#ix-lform').onsubmit=function(e){e.preventDefault();var b=e.target.querySelector('button');b.textContent='Checking…';
 fetch('/api/intel',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'login',code:$('#ix-lcode').value})})
 .then(function(r){return r.json().then(function(j){if(!r.ok)throw j;return j;});}).then(function(){location.reload();}).catch(function(j){b.textContent='Sign in';$('#ix-lmsg').textContent=(j&&j.error)||'That code did not work.';});};
function loadMe(){return fetch('/api/intel?view=me',{credentials:'same-origin'}).then(function(r){if(r.status===401){showLogin();throw new Error('login');}return r.json();}).then(function(j){ME=j;
 var bar=$('#ix-me');bar.innerHTML=(j.setup?'<b>Set-up mode:</b> anyone with the partner password has full access until you add staff in Data and updates.':'Signed in as <b>'+esc(j.name)+'</b> ('+esc(j.role)+') · <a href="#" id="ix-out">Sign out</a>');
 var o=$('#ix-out');if(o)o.onclick=function(e){e.preventDefault();api('/api/intel',{action:'logout'}).then(function(){location.reload();});};
 document.body.dataset.role=j.role;if(j.role==='admin'){$('#ix-staffbox').hidden=false;$('#ix-stafftab').hidden=false;}if(j.role==='analyst'||j.role==='viewer')$('#ix-sync').hidden=true;
 if(j.name&&!me){me=j.name;}return j;});}

// Staff admin
function loadStaff(){if(ME.role!=='admin')return;api('/api/intel?view=staff').then(function(r){
 $('#ix-staff').innerHTML=r.length?'<table class="ix" style="min-width:0"><thead><tr><th>Name</th><th>Role</th><th>Active</th><th>Last seen</th><th></th></tr></thead><tbody>'+r.map(function(s){
  return '<tr data-sid="'+s.id+'"><td><input class="ix-sname" value="'+esc(s.name)+'" maxlength="80" style="width:180px">'+(s.email?'<small class="mute" style="display:block">'+esc(s.email)+'</small>':'')+'</td><td><select class="ix-srole">'+opt(Object.keys(ME.roles||{}),s.role)+'</select></td><td><input type="checkbox" class="ix-sact" style="width:auto"'+(s.active?' checked':'')+'></td><td>'+esc(s.last_seen?String(s.last_seen).slice(0,16).replace('T',' '):'never')+'</td><td><button class="btn ghost ix-sreset" type="button">New code</button></td></tr>';}).join('')+'</tbody></table>':'<p class="mute" style="font-size:14px">No staff yet. Add yourself first as Admin.</p>';}).catch(function(){});}
$('#ix-sform').onsubmit=function(e){e.preventDefault();var f=e.target;api('/api/intel',{action:'staff_add',name:f.name.value,email:f.email.value,role:f.role.value}).then(function(r){
 $('#ix-scode').innerHTML='Access code for <b>'+esc(f.name.value)+'</b>: <code style="font-size:18px">'+esc(r.code)+'</code><br><span class="mute">Shown once. They enter it on the sign-in screen. It also works as their Claude connector address: https://voltasports.co.uk/mcp/'+esc(r.code)+'</span>';if(ME.setup){showLogin('Staff access is now switched on. Copy your code: '+r.code+' and sign in with it.');$('#ix-lcode').value=r.code;}f.reset();loadStaff();})
 .catch(function(j){$('#ix-scode').textContent=(j&&j.error)||'Not saved';});};
$('#ix-staff').addEventListener('change',function(e){var tr=e.target.closest('tr');if(!tr)return;api('/api/intel',{action:'staff_update',id:tr.dataset.sid,name:tr.querySelector('.ix-sname').value,role:tr.querySelector('.ix-srole').value,active:tr.querySelector('.ix-sact').checked}).then(loadStaff);});
$('#ix-staff').addEventListener('click',function(e){if(!e.target.classList.contains('ix-sreset'))return;var tr=e.target.closest('tr');api('/api/intel',{action:'staff_reset',id:tr.dataset.sid}).then(function(r){$('#ix-scode').innerHTML='New code: <code style="font-size:18px">'+esc(r.code)+'</code> <span class="mute">(the old one no longer works)</span>';});});

// Agencies
function loadAgencies(){api('/api/intel?view=agencies&q='+encodeURIComponent($('#ix-aq').value||'')).then(function(r){
 $('#ix-arows').innerHTML=r.length?r.map(function(a){return '<tr data-agency="'+a.id+'"><td><b>'+esc(a.name)+'</b></td><td>'+esc(a.country||'')+'</td><td class="n">'+a.agents+'</td><td class="n">'+a.players+'</td></tr>';}).join(''):'<tr><td colspan="4">No agencies yet.</td></tr>';});}
$('#ix-aq').addEventListener('input',function(){clearTimeout(window.__at);window.__at=setTimeout(loadAgencies,250);});
$('#ix-anew').onclick=function(){agencyForm({});};
function agencyForm(a){$('#ix-dr').classList.add('open');$('#ix-dbody').innerHTML='<h3 style="margin-top:0">'+(a.id?'Edit agency':'New agency')+'</h3><form class="ix-form" id="ix-af"><label>Name<input name="name" required maxlength="160" value="'+esc(a.name||'')+'"></label><label>Country<input name="country" maxlength="80" value="'+esc(a.country||'')+'"></label><label class="w">Website<input name="website" type="url" maxlength="300" value="'+esc(a.website||'')+'"></label><label class="w">Notes<textarea name="notes" rows="2">'+esc(a.notes||'')+'</textarea></label><div class="w"><button class="btn" type="submit">Save agency</button></div></form>';
 $('#ix-af').onsubmit=function(e){e.preventDefault();var f=e.target;api('/api/intel',{action:'agency_save',id:a.id,name:f.name.value,country:f.country.value,website:f.website.value,notes:f.notes.value}).then(function(r){loadAgencies();openAgency(r.id);});};}
function openAgency(id){$('#ix-dbody').innerHTML='<p class="mute">Loading…</p>';$('#ix-dr').classList.add('open');
 api('/api/intel?view=agency&id='+id).then(function(j){var a=j.agency,h='<h3 style="margin:0">'+esc(a.name)+'</h3><p class="mute">'+esc([a.country,a.website].filter(Boolean).join(' · '))+'</p>'+(a.notes?'<p style="font-size:14px">'+esc(a.notes)+'</p>':'')+'<a href="#" id="ix-aedit">Edit agency</a>';
  h+='<h4 style="margin-top:16px">Agents</h4>'+(j.agents.length?j.agents.map(function(c){return '<div class="ix-entry"><a href="#" data-contact="'+c.id+'"><b>'+esc(c.name)+'</b></a> · '+esc(c.role||'Agent')+'<small>'+[c.email,c.phone,c.last_contact?'last contact '+d(c.last_contact):''].filter(Boolean).map(esc).join(' · ')+'</small></div>';}).join(''):'<p class="mute" style="font-size:14px">No agents linked. Add a contact, set type Agent and choose this agency.</p>')+'<button class="btn ghost" type="button" id="ix-aagent">Add an agent</button>';
  var mk={};j.players.forEach(function(p){var k=(p.league||'Unknown')+(p.country?' ('+p.country+')':'');mk[k]=(mk[k]||0)+1;});
  h+='<h4 style="margin-top:16px">Players represented ('+j.players.length+')</h4>'+(Object.keys(mk).length?'<p style="font-size:13px" class="mute">Markets: '+Object.keys(mk).map(function(k){return esc(k)+' '+mk[k];}).join(' · ')+'</p>':'')
   +(j.players.length?'<div class="ix-scroll"><table class="ix" style="min-width:0"><thead><tr><th>Player</th><th>Club</th><th>Position</th><th class="n">Age</th><th class="n">Mins</th><th>Agent</th><th>Verified</th></tr></thead><tbody>'+j.players.map(function(p){return '<tr><td><a href="#" data-player="'+p.id+'">'+esc(p.display_name||p.name)+'</a></td><td>'+(p.team_id?'<a href="#" data-club="'+p.team_id+'">'+esc(p.team)+'</a>':'')+'</td><td>'+esc(p.detailed_position||p.position||'')+'</td><td class="n">'+num(p.age)+'</td><td class="n">'+num(p.minutes)+'</td><td>'+esc(p.agent||'')+'</td><td>'+esc(d(p.verified_on))+'</td></tr>';}).join('')+'</tbody></table></div>':'<p class="mute" style="font-size:14px">None recorded. Add representation on a player\'s profile.</p>');
  h+=oppSection(j.opportunities,{agency_id:a.id});
  h+='<h4 style="margin-top:16px">Communication</h4>'+entries(j.log||[])+logForm('<label class="w">Service (optional)<select name="service"><option value="">–</option>'+opt((window.__services||[]).map(function(s){return s.name;}),'')+'</select></label>');
  $('#ix-dbody').innerHTML=h;$('#ix-aedit').onclick=function(e){e.preventDefault();agencyForm(a);};$('#ix-aagent').onclick=function(){contactForm({kind:'agent',agency_id:a.id,agency:a.name});};
  wireOpp({agency_id:a.id},function(){openAgency(a.id);});bindLog($('#ix-dbody .ix-logf'),{agency_id:a.id},function(){openAgency(a.id);});
 }).catch(function(){$('#ix-dbody').innerHTML='<p>This agency could not load.</p>';});}
document.addEventListener('click',function(e){var a=e.target.closest('[data-agency]');if(!a)return;e.preventDefault();openAgency(a.dataset.agency);});

// Representation on a player
function repSection(j){var r=j.representation||[];
 return '<h3 style="margin-top:22px">Representation</h3>'+(r.length?r.map(function(x){return '<div class="ix-entry" style="border-color:'+(x.end_on&&x.end_on<today()?'#999':'#1a7f37')+'">'+(x.agent?'<a href="#" data-contact="'+x.agent_id+'"><b>'+esc(x.agent)+'</b></a>':'')+(x.agency?' · <a href="#" data-agency="'+x.agency_id+'">'+esc(x.agency)+'</a>':'')
  +'<small>'+[x.scope,x.start_on?'from '+d(x.start_on):'',x.end_on?'to '+d(x.end_on):'current',x.verified_on?'verified '+d(x.verified_on):'not verified'].filter(Boolean).map(esc).join(' · ')+'</small></div>';}).join(''):'<p class="mute" style="font-size:14px">Representation unknown.</p>')
 +'<details><summary style="cursor:pointer;font-weight:600">Record representation</summary><form class="ix-form" id="ix-repf" style="margin-top:8px"><label class="w">Agent<input id="ix-repag" placeholder="Type an agent\'s name" autocomplete="off"><input type="hidden" name="agent_id"></label>'
 +'<label>Scope<input name="scope" maxlength="200" placeholder="e.g. Worldwide, exclusive"></label><label>Verified on<input type="date" name="verified_on"></label><label>From<input type="date" name="start_on"></label><label>To<input type="date" name="end_on"></label>'
 +'<div class="w"><button class="btn" type="submit">Save representation</button></div></form></details>';}
function agentPicker(input,hidden){var box=document.createElement('ul');box.hidden=true;input.parentNode.classList.add('ix-pick');input.parentNode.appendChild(box);var t;
 input.addEventListener('input',function(){hidden.value='';clearTimeout(t);var v=input.value;if(v.length<2){box.hidden=true;return;}t=setTimeout(function(){api('/api/intel?view=contacts&q='+encodeURIComponent(v)).then(function(r){
  r=r.filter(function(c){return c.kind==='agent';});box.innerHTML=r.map(function(c){return '<li data-id="'+c.id+'" data-name="'+esc(c.name)+'">'+esc(c.name)+' <span class="mute">'+esc(c.agency||'')+'</span></li>';}).join('')||'<li class="mute">No agent found. Add them in Contacts with type Agent.</li>';box.hidden=false;});},250);});
 box.addEventListener('mousedown',function(e){var li=e.target.closest('li[data-id]');if(!li)return;e.preventDefault();box.hidden=true;input.value=li.dataset.name;hidden.value=li.dataset.id;});
 input.addEventListener('blur',function(){setTimeout(function(){box.hidden=true;},150);});}
function wireRep(j){var f=$('#ix-repf');if(!f)return;agentPicker($('#ix-repag'),f.agent_id);
 f.onsubmit=function(e){e.preventDefault();var b=f.querySelector('button');b.textContent='Saving…';api('/api/intel',{action:'representation_save',player_id:j.player.id,agent_id:f.agent_id.value,scope:f.scope.value,verified_on:f.verified_on.value,start_on:f.start_on.value,end_on:f.end_on.value})
  .then(function(){openPlayer(j.player.id);}).catch(function(err){b.textContent=(err&&err.error)||'Not saved, retry';});};}

// Opportunities
var STG=['enquiry','qualified','proposal','negotiation','won','lost'];
function oppSection(list,link){list=list||[];
 return '<h4 style="margin-top:16px">Service opportunities</h4>'+(list.length?list.map(function(o){return '<div class="ix-entry" style="border-color:'+(o.stage==='won'?'#1a7f37':o.stage==='lost'?'#999':'#B8860B')+'"><b>'+esc(o.service)+'</b>'+(o.title?' · '+esc(o.title):'')+' · <span class="ix-tag">'+esc(o.stage)+'</span>'+(o.quoted_price!=null?' · '+esc(o.currency)+' '+Number(o.quoted_price).toLocaleString('en-GB')+(o.frequency?' '+esc(o.frequency):''):'')
  +'<small>'+[o.buyer?'buyer '+o.buyer:'',o.user_name?'user '+o.user_name:'',o.next_action?'next: '+o.next_action+(o.due_on?' by '+d(o.due_on):''):'',o.renewal_on?'renewal '+d(o.renewal_on):'',o.owner?'owner '+o.owner:''].filter(Boolean).map(esc).join(' · ')+'</small> <a href="#" data-opp="'+o.id+'">Edit</a></div>';}).join(''):'<p class="mute" style="font-size:14px">None yet.</p>')
 +'<details class="ix-oppd"><summary style="cursor:pointer;font-weight:600">Add an opportunity</summary>'+oppForm({},link)+'</details>';}
function oppForm(o,link){var svc=(window.__services||[]).map(function(s){return s.name;});
 return '<form class="ix-form ix-of" style="margin-top:8px"><input type="hidden" name="id" value="'+esc(o.id||'')+'"><label>Service<select name="service">'+opt(svc,o.service)+'</select></label><label>Stage<select name="stage">'+opt(STG,o.stage||'enquiry')+'</select></label>'
 +'<label class="w">Title<input name="title" maxlength="160" value="'+esc(o.title||'')+'"></label><label class="w">What prompted it<textarea name="need" rows="2">'+esc(o.need||'')+'</textarea></label>'
 +'<label>Buyer (budget holder)<input class="ix-ocp" data-for="buyer_contact_id" placeholder="Type a contact" value="'+esc(o.buyer||'')+'"><input type="hidden" name="buyer_contact_id" value="'+esc(o.buyer_contact_id||'')+'"></label>'
 +'<label>Day-to-day user<input class="ix-ocp" data-for="user_contact_id" placeholder="Type a contact" value="'+esc(o.user_name||'')+'"><input type="hidden" name="user_contact_id" value="'+esc(o.user_contact_id||'')+'"></label>'
 +'<label>Quoted price<input type="number" name="quoted_price" min="0" step="50" value="'+(o.quoted_price!=null?o.quoted_price:'')+'"></label><label>Currency<select name="currency">'+opt(['GBP','EUR','USD'],o.currency||'GBP')+'</select></label>'
 +'<label>Frequency<select name="frequency">'+opt(['','one-off','monthly','quarterly','annual'],o.frequency)+'</select></label><label>Owner<input name="owner" maxlength="60" value="'+esc(o.owner||me||'')+'"></label>'
 +'<label>Next action<input name="next_action" maxlength="300" value="'+esc(o.next_action||'')+'"></label><label>Due<input type="date" name="due_on" value="'+d(o.due_on)+'"></label><label>Renewal date<input type="date" name="renewal_on" value="'+d(o.renewal_on)+'"></label>'
 +'<input type="hidden" name="team_id" value="'+(link.team_id||o.team_id||'')+'"><input type="hidden" name="agency_id" value="'+esc(link.agency_id||o.agency_id||'')+'"><input type="hidden" name="player_id" value="'+(link.player_id||o.player_id||'')+'">'
 +'<label class="w">Notes<textarea name="notes" rows="2">'+esc(o.notes||'')+'</textarea></label><div class="w"><button class="btn" type="submit">Save opportunity</button></div></form>';}
function contactPicker(input,hidden){var box=document.createElement('ul');box.hidden=true;input.parentNode.classList.add('ix-pick');input.parentNode.appendChild(box);var t;
 input.addEventListener('input',function(){hidden.value='';clearTimeout(t);var v=input.value;if(v.length<2){box.hidden=true;return;}t=setTimeout(function(){api('/api/intel?view=contacts&q='+encodeURIComponent(v)).then(function(r){
  box.innerHTML=r.slice(0,12).map(function(c){return '<li data-id="'+c.id+'" data-name="'+esc(c.name)+'">'+esc(c.name)+' <span class="mute">'+esc([c.role,c.team||c.agency].filter(Boolean).join(', '))+'</span></li>';}).join('');box.hidden=!r.length;});},250);});
 box.addEventListener('mousedown',function(e){var li=e.target.closest('li[data-id]');if(!li)return;e.preventDefault();box.hidden=true;input.value=li.dataset.name;hidden.value=li.dataset.id;});
 input.addEventListener('blur',function(){setTimeout(function(){box.hidden=true;},150);});}
function wireOppForm(f,after){$$('.ix-ocp',f).forEach(function(i){contactPicker(i,f[i.dataset.for]);});
 f.onsubmit=function(e){e.preventDefault();var b=f.querySelector('button'),body={action:'opportunity_save'};['id','service','stage','title','need','buyer_contact_id','user_contact_id','quoted_price','currency','frequency','owner','next_action','due_on','renewal_on','team_id','agency_id','player_id','notes'].forEach(function(k){body[k]=f[k].value;});
  b.textContent='Saving…';api('/api/intel',body).then(after).catch(function(err){b.textContent=(err&&err.error)||'Not saved, retry';});};}
function wireOpp(link,after){$$('#ix-dbody .ix-of').forEach(function(f){wireOppForm(f,after);});}
document.addEventListener('click',function(e){var a=e.target.closest('[data-opp]');if(!a)return;e.preventDefault();
 api('/api/intel?view=opportunities').then(function(r){var o=r.find(function(x){return x.id===a.dataset.opp;});if(!o)return;$('#ix-dr').classList.add('open');
  $('#ix-dbody').innerHTML='<h3 style="margin-top:0">Opportunity</h3><p class="mute">'+esc([o.team,o.agency,o.player].filter(Boolean).join(' · '))+'</p>'+oppForm(o,{});wireOppForm($('#ix-dbody .ix-of'),function(){$('#ix-dr').classList.remove('open');loadOpps();});});});
function loadOpps(){api('/api/intel?view=opportunities&open='+($('#ix-oopen').checked?'1':'0')).then(function(r){
 $('#ix-orows').innerHTML=r.length?r.map(function(o){return '<tr data-opp="'+o.id+'"><td><b>'+esc(o.service)+'</b>'+(o.title?'<small style="display:block" class="mute">'+esc(o.title)+'</small>':'')+'</td><td>'+esc(o.team||o.agency||o.player||'')+'</td><td>'+esc(o.stage)+'</td><td>'+esc(o.buyer||'')+'</td><td class="n">'+(o.quoted_price!=null?esc(o.currency)+' '+Number(o.quoted_price).toLocaleString('en-GB'):'')+'</td><td>'+esc(o.next_action||'')+'</td><td>'+esc(d(o.due_on))+'</td><td>'+esc(o.owner||'')+'</td></tr>';}).join(''):'<tr><td colspan="8">No opportunities. Add one from a club, agency or player profile.</td></tr>';});}
$('#ix-oopen').onchange=loadOpps;

// Outreach
function loadOutreachForm(){var L=(window.__meta&&window.__meta.leagues||[]).filter(function(l){return l.tracked;});var C={};L.forEach(function(l){if(l.country)C[l.country]=1;});
 $('#ix-ocountries').innerHTML=Object.keys(C).sort().map(function(c){return '<option>'+esc(c)+'</option>';}).join('');
 $('#ix-oleagues').innerHTML=L.map(function(l){return '<option value="'+l.id+'">'+esc(l.name)+' ('+esc(l.country||'')+')</option>';}).join('');
 $('#ix-oservice').innerHTML=(window.__services||[]).map(function(s){return '<option>'+esc(s.name)+'</option>';}).join('');
 teamPlayerPicker();loadCampaigns();}
function teamPlayerPicker(){var i=$('#ix-oplayer'),h=$('#ix-oplayerid');if(i.dataset.w)return;i.dataset.w=1;var box=document.createElement('ul');box.hidden=true;i.parentNode.classList.add('ix-pick');i.parentNode.appendChild(box);var t;
 i.addEventListener('input',function(){h.value='';clearTimeout(t);if(i.value.length<2){box.hidden=true;return;}t=setTimeout(function(){api('/api/intel?q='+encodeURIComponent(i.value)+'&limit=10').then(function(r){box.innerHTML=r.rows.map(function(p){return '<li data-id="'+p.id+'" data-name="'+esc(p.name)+'">'+esc(p.name)+' <span class="mute">'+esc(p.team||'')+'</span></li>';}).join('');box.hidden=!r.rows.length;});},250);});
 box.addEventListener('mousedown',function(e){var li=e.target.closest('li[data-id]');if(!li)return;e.preventDefault();box.hidden=true;i.value=li.dataset.name;h.value=li.dataset.id;});}
var OUT=null;
$('#ix-obuild').onsubmit=function(e){e.preventDefault();var f=e.target,b=f.querySelector('button');b.textContent='Building…';
 var body={action:'outreach_build',service:f.service.value,target:f.target.value,player_id:$('#ix-oplayerid').value,countries:$$('#ix-ocountries option:checked').map(function(o){return o.value;}),league_ids:$$('#ix-oleagues option:checked').map(function(o){return +o.value;})};
 api('/api/intel',body).then(function(r){OUT=r;b.textContent='Build list';drawOutreach();}).catch(function(err){b.textContent=(err&&err.error)||'Try again';});};
function drawOutreach(){var r=OUT,h='<p class="ix-status">'+r.clubs_considered+' clubs considered · '+r.proposed.length+' proposed · '+r.held.length+' held · '+r.no_contact.length+' without a contact · '+r.duplicates.length+' already approached</p>';
 var row=function(x,chk){return '<tr><td>'+(chk?'<input type="checkbox" class="ix-ochk" data-t="'+x.team_id+'" checked style="width:auto">':'')+'</td><td><a href="#" data-club="'+x.team_id+'">'+esc(x.club)+'</a><small class="mute" style="display:block">'+esc(x.league+' · '+(x.country||''))+'</small></td><td>'+(x.contact_id?'<a href="#" data-contact="'+x.contact_id+'">'+esc(x.contact)+'</a><small class="mute" style="display:block">'+esc(x.role||'')+'</small>':'–')+'</td><td>'+esc(x.channel||'')+'</td><td>'+esc(x.last_verified?d(x.last_verified):'')+'</td><td style="white-space:normal">'+esc(x.reason||'')+'</td></tr>';};
 var tbl=function(t,l,chk){return l.length?'<h4 style="margin-top:14px">'+t+' ('+l.length+')</h4><div class="ix-scroll"><table class="ix" style="min-width:0"><thead><tr><th></th><th>Club</th><th>Contact</th><th>Channel</th><th>Verified</th><th>Note</th></tr></thead><tbody>'+l.map(function(x){return row(x,chk);}).join('')+'</tbody></table></div>':'';};
 h+=tbl('Proposed',r.proposed,true)+tbl('Held: check before including',r.held,false)+tbl('Already approached (duplicates)',r.duplicates,false)+tbl('No contact yet: assign someone to find one',r.no_contact,false);
 h+='<form class="ix-form" id="ix-osave" style="margin-top:14px"><label class="w">Name this list<input name="name" required maxlength="160" placeholder="e.g. Placement: left wingers, Scandinavia, January"></label>'
  +'<label class="w">Draft subject<input name="draft_subject" maxlength="300"></label><label class="w">Draft message (use {first_name}, {club}, {player}). Nothing is sent from here.<textarea name="draft_body" rows="6"></textarea></label>'
  +'<div class="w"><button class="btn" type="submit">Save outreach list</button></div></form>';
 $('#ix-oresult').innerHTML=h;
 $('#ix-osave').onsubmit=function(e){e.preventDefault();var f=e.target,keep={};$$('.ix-ochk:checked').forEach(function(c){keep[c.dataset.t]=1;});
  var rec=r.proposed.filter(function(x){return keep[x.team_id];}).concat(r.held,r.no_contact.slice(0,0));
  api('/api/intel',{action:'campaign_save',name:f.name.value,service:r.service,player_id:$('#ix-oplayerid').value,target:r.target,draft_subject:f.draft_subject.value,draft_body:f.draft_body.value,
   countries:$$('#ix-ocountries option:checked').map(function(o){return o.value;}),league_ids:$$('#ix-oleagues option:checked').map(function(o){return +o.value;}),recipients:rec})
  .then(function(x){$('#ix-oresult').innerHTML='';loadCampaigns();openCampaign(x.id);}).catch(function(err){f.querySelector('button').textContent=(err&&err.error)||'Not saved';});};}
function loadCampaigns(){api('/api/intel?view=campaigns').then(function(r){$('#ix-ocamps').innerHTML=r.length?r.map(function(c){return '<div class="ix-entry"><a href="#" data-camp="'+c.id+'"><b>'+esc(c.name)+'</b></a> · '+esc(c.service||'')+(c.player?' · '+esc(c.player):'')+'<small>'+c.recipients+' clubs · '+c.sent+' sent · '+c.replies+' outcomes · '+esc(d(c.created_at))+' by '+esc(c.created_by||'')+'</small></div>';}).join(''):'<p class="mute" style="font-size:14px">No outreach lists yet.</p>';});}
function fillDraft(t,x,c){var first=(x.contact||'').split(' ')[0]||'';return String(t||'').replace(/\{first_name\}/g,first).replace(/\{club\}/g,x.club||'').replace(/\{player\}/g,c.player||'');}
function openCampaign(id){$('#ix-dbody').innerHTML='<p class="mute">Loading…</p>';$('#ix-dr').classList.add('open');
 api('/api/intel?view=campaign&id='+id).then(function(j){var c=j.campaign,h='<h3 style="margin:0">'+esc(c.name)+'</h3><p class="mute">'+esc([c.service,c.player].filter(Boolean).join(' · '))+'</p><p class="mute" style="font-size:13px">Drafts open in your own email or WhatsApp. Mark each one Sent when you have sent it; that logs it against the club and contact.</p>';
  h+=j.recipients.map(function(x){var subj=fillDraft(c.draft_subject,x,c),body=fillDraft(c.draft_body,x,c);
   var link=x.email?'mailto:'+encodeURIComponent(x.email)+'?subject='+encodeURIComponent(subj)+'&body='+encodeURIComponent(body):(x.phone?'https://wa.me/'+String(x.phone).replace(/[^0-9]/g,'')+'?text='+encodeURIComponent(body):'');
   return '<div class="ix-entry" style="border-color:'+(x.status==='sent'||x.status==='replied'?'#1a7f37':x.status==='held'?'#a33':'#B8860B')+'"><a href="#" data-club="'+x.team_id+'"><b>'+esc(x.club)+'</b></a> · '+(x.contact?'<a href="#" data-contact="'+x.contact_id+'">'+esc(x.contact)+'</a> ('+esc(x.role||'')+')':'no contact')+(x.reason?'<small>'+esc(x.reason)+'</small>':'')
    +'<form class="ix-row ix-rf" data-t="'+x.team_id+'" style="margin-top:4px">'+(link?'<a class="btn ghost" href="'+esc(link)+'" target="_blank" rel="noopener">Open draft</a>':'')
    +'<label>Status<select name="status">'+opt(['proposed','approved','held','sent','replied','declined','removed'],x.status)+'</select></label><label>Outcome<input name="outcome" maxlength="2000" value="'+esc(x.outcome||'')+'" style="width:200px"></label>'
    +'<label>Follow up by<input name="follow_up_by" maxlength="60" style="width:110px" value="'+esc(x.follow_up_by||'')+'"></label><label>On<input type="date" name="follow_up_on" value="'+d(x.follow_up_on)+'"></label><button class="btn ghost" type="submit">Save</button></form></div>';}).join('');
  $('#ix-dbody').innerHTML=h;
  $$('#ix-dbody .ix-rf').forEach(function(f){f.onsubmit=function(e){e.preventDefault();var b=f.querySelector('button');b.textContent='Saving…';
   api('/api/intel',{action:'recipient_update',campaign_id:c.id,team_id:+f.dataset.t,status:f.status.value,outcome:f.outcome.value,follow_up_by:f.follow_up_by.value,follow_up_on:f.follow_up_on.value}).then(function(){b.textContent='Saved';loadCampaigns();}).catch(function(err){b.textContent=(err&&err.error)||'Not saved';});};});
 });}
document.addEventListener('click',function(e){var a=e.target.closest('[data-camp]');if(!a)return;e.preventDefault();openCampaign(a.dataset.camp);});
api('/api/intel?view=services').then(function(r){window.__services=r;}).catch(function(){});
