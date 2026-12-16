// ---- Clubs, contacts and Volta details (players <-> clubs <-> decision-makers) ----
var REL={none:'None yet',contacted:'Contacted',talking:'In talks',working:'Working together',partner:'Partner club'};
var AVAIL=['','Available now','Available in summer','Open to offers','Under contract, not for sale','Loan possible','Free agent'];
var TYPES=['Call','WhatsApp','Email','Meeting','Visit','Trial','Other'];
function today(){return new Date().toISOString().slice(0,10);}
function opt(list,v,labels){return list.map(function(x){return '<option value="'+esc(x)+'"'+(x===(v||'')?' selected':'')+'>'+esc(labels?labels[x]:(x||'–'))+'</option>';}).join('');}
function money(v){return v==null?'–':'€'+Number(v).toLocaleString('en-GB');}
function d(v){return v?String(v).slice(0,10):'';}
function entries(log){return log.length?log.map(function(i){return '<div class="ix-entry"><b>'+esc(i.type||'Note')+'</b> · '+esc(d(i.at))+(i.by?' · '+esc(i.by):'')
 +(i.contact_name?' · with <a href="#" data-contact="'+i.contact_id+'">'+esc(i.contact_name)+'</a>':'')+(i.team_name?' · <a href="#" data-club="'+i.team_id+'">'+esc(i.team_name)+'</a>':'')
 +(i.player_name?' · about <a href="#" data-player="'+i.player_id+'">'+esc(i.player_name)+'</a>':'')+'<br>'+esc(i.summary)+(i.next_action?'<br><b>Next:</b> '+esc(i.next_action)+(i.due_on?' by '+esc(d(i.due_on)):'')+(i.owner?' ('+esc(i.owner)+')':''):'')+'</div>';}).join(''):'<p class="mute" style="font-size:14px">Nothing logged yet.</p>';}
function logForm(extra){return '<form class="ix-form ix-logf" style="margin-top:10px">'+(extra||'')+'<label>Date<input type="date" name="at" value="'+today()+'"></label><label>Type<select name="type">'+opt(TYPES,'Call')+'</select></label>'
 +'<label class="w">What was said or agreed<textarea name="summary" rows="2" maxlength="4000" required></textarea></label>'
 +'<label>Next action (optional)<input name="next_action" maxlength="300"></label><label>Due<input type="date" name="due_on"></label>'
 +'<label>Your name<input name="by" value="'+esc(me)+'" maxlength="60"></label><div style="align-self:end"><button class="btn" type="submit">Add to log</button></div></form>';}
function bindLog(form,base,after){if(!form)return;form.onsubmit=function(e){e.preventDefault();var f=e.target,b=f.querySelector('button');me=f.by.value;try{localStorage.setItem('ix-me',me);}catch(_){}
 var body=Object.assign({action:'interaction_add',at:f.at.value,type:f.type.value,summary:f.summary.value,by:me,next_action:f.next_action.value,due_on:f.due_on.value},base);if(f.contact_id)body.contact_id=f.contact_id.value;if(f.service)body.service=f.service.value;
 b.textContent='Saving…';api('/api/intel',body).then(after).catch(function(){b.textContent='Not saved, retry';});};}
// Team picker: type a club name, choose from the database.
function teamPicker(input,onPick){var box=document.createElement('ul');box.hidden=true;input.parentNode.classList.add('ix-pick');input.parentNode.appendChild(box);var t;
 input.addEventListener('input',function(){clearTimeout(t);var v=input.value;if(v.length<2){box.hidden=true;return;}t=setTimeout(function(){api('/api/intel?view=teams_lookup&q='+encodeURIComponent(v)).then(function(r){
  box.innerHTML=r.map(function(x){return '<li data-id="'+x.id+'" data-name="'+esc(x.name)+'">'+esc(x.name)+' <span class="mute">'+esc([x.league,x.country].filter(Boolean).join(', '))+'</span></li>';}).join('');box.hidden=!r.length;});},250);});
 box.addEventListener('mousedown',function(e){var li=e.target.closest('li');if(!li)return;e.preventDefault();box.hidden=true;onPick({id:+li.dataset.id,name:li.dataset.name});});
 input.addEventListener('blur',function(){setTimeout(function(){box.hidden=true;},150);});}

// Player: Volta details, target clubs, suggested clubs, log
function voltaPlayer(j){var m=j.meta||{},cur=(j.seasons.find(function(x){return x.position;})||{});
 var h='<h3 style="margin-top:22px">Volta details</h3><form class="ix-form" id="ix-pm">'
 +'<label>Contract until<input type="date" name="contract_until" value="'+d(m.contract_until)+'"></label>'
 +'<label>Availability<select name="availability">'+opt(AVAIL,m.availability)+'</select></label>'
 +'<label>Primary position (Volta-checked)<select name="primary_position">'+opt(['','Goalkeeper','Centre Back','Left Back','Right Back','Defensive Midfield','Central Midfield','Attacking Midfield','Left Midfield','Right Midfield','Left Wing','Right Wing','Centre Forward','Secondary Striker'],m.primary_position)+'</select><small class="mute">Sportmonks: '+esc(j.player.detailed_position||'not given')+'</small></label>'
 +'<label>Preferred foot (Volta-checked)<select name="foot_verified">'+opt(['','Left','Right','Both'],m.foot_verified)+'</select><small class="mute">Sportmonks: '+esc(j.player.foot||'not given')+'</small></label>'
 +'<div class="w"><b style="font-size:13px">Other positions he can play (Volta-checked)</b><div style="display:flex;flex-wrap:wrap;gap:4px 14px;margin-top:4px">'+['Centre Back','Left Back','Right Back','Defensive Midfield','Central Midfield','Attacking Midfield','Left Midfield','Right Midfield','Left Wing','Right Wing','Centre Forward','Secondary Striker'].map(function(x){return '<label style="font-weight:400;display:flex;gap:5px;align-items:center"><input type="checkbox" name="op" value="'+x+'" style="width:auto;margin:0"'+((m.other_positions||[]).indexOf(x)>-1?' checked':'')+'>'+x+'</label>';}).join('')+'</div></div>'
 +'<label class="w">Comparisonator link or player ID<input name="comparisonator_id" maxlength="300" placeholder="Paste the player\'s Comparisonator page address" value="'+esc(m.comparisonator_id||'')+'"></label>'
 +'<label>Agent or representative<input name="agent_name" maxlength="120" value="'+esc(m.agent_name||'')+'"></label>'
 +'<label>Agent email<input type="email" name="agent_email" maxlength="160" value="'+esc(m.agent_email||'')+'"></label>'
 +'<label>Agent phone / WhatsApp<input name="agent_phone" maxlength="60" value="'+esc(m.agent_phone||'')+'"></label>'
 +'<label class="w">Recruitment suitability (level, style, what kind of club fits)<textarea name="suitability" rows="2" maxlength="2000">'+esc(m.suitability||'')+'</textarea></label>'
 +'<label class="w">Notes<textarea name="notes" rows="2" maxlength="4000">'+esc(m.notes||'')+'</textarea></label>'
 +'<div class="w"><b style="font-size:13px">Target clubs</b><div id="ix-tc">'+(j.targets||[]).map(function(t){return chip(t);}).join('')+'</div>'
 +'<label style="display:block;margin-top:6px">Add a target club<input id="ix-tcadd" placeholder="Type a club name" autocomplete="off"></label></div>'
 +'<div class="w"><button class="btn" type="submit">Save Volta details</button>'+(m.updated_at?' <span class="mute" style="font-size:13px">Last saved '+esc(d(m.updated_at))+(m.updated_by?' by '+esc(m.updated_by):'')+'</span>':'')+'</div></form>';
 h+=playerExtras(j);
 h+=repSection(j);
 h+=oppSection(j.opportunities,{player_id:j.player.id});
 h+='<h4 style="margin-top:18px">Possible squad gaps (inferred, verify before approaching)</h4><p class="mute" style="font-size:13px">These are not confirmed needs. Clubs that told us they need this position come first, then clubs we already work with, then clubs in the same league and country with the fewest '+esc(cur.position?cur.position.toLowerCase()+'s':'players')+' used.</p>'
 +((j.suggested||[]).length?'<div class="ix-scroll"><table class="ix" style="min-width:0"><thead><tr><th>Club</th><th>League</th><th class="n">'+esc(cur.position||'')+'s used</th><th>Needs</th><th class="n">Contacts</th></tr></thead><tbody>'
 +j.suggested.map(function(c){return '<tr data-club="'+c.id+'"><td><a href="#" data-club="'+c.id+'">'+esc(c.name)+'</a>'+(c.relationship&&c.relationship!=='none'?' <span class="ix-star">★</span>':'')+'</td><td>'+esc(c.league)+'<small style="display:block;color:var(--ink-2)">'+esc(c.country||'')+'</small></td><td class="n">'+c.players+'</td><td>'+esc(c.needs||'')+'</td><td class="n">'+c.contacts+'</td></tr>';}).join('')+'</tbody></table></div>':'<p class="mute">No suggestions yet.</p>');
 h+='<h4 style="margin-top:18px">Communication about this player</h4>'+entries(j.log||[])+logForm('<input type="hidden" name="player_ref">');
 return h;}
function chip(t){return '<span class="ix-chip" data-id="'+t.id+'"><a href="#" data-club="'+t.id+'">'+esc(t.name)+'</a>'+(t.contacts?' <span class="mute">'+t.contacts+' contact'+(t.contacts>1?'s':'')+'</span>':'')+'<button type="button" aria-label="Remove" data-rmchip="1">×</button></span>';}
function wirePlayer(j){var p=j.player,f=$('#ix-pm');if(!f)return;
 teamPicker($('#ix-tcadd'),function(t){if(!$('#ix-tc [data-id="'+t.id+'"]'))$('#ix-tc').insertAdjacentHTML('beforeend',chip(t));$('#ix-tcadd').value='';});
 $('#ix-tc').addEventListener('click',function(e){if(e.target.dataset.rmchip)e.target.closest('.ix-chip').remove();});
 f.onsubmit=function(e){e.preventDefault();var b=f.querySelector('button[type=submit]');b.textContent='Saving…';
  var body={action:'player_meta_save',player_id:p.id,by:me,target_club_ids:$$('#ix-tc .ix-chip').map(function(c){return +c.dataset.id;}),
   other_positions:$$('#ix-pm input[name=op]:checked').map(function(c){return c.value;})};
  ['contract_until','availability','agent_name','agent_email','agent_phone','suitability','notes','primary_position','foot_verified','comparisonator_id'].forEach(function(k){body[k]=f[k].value;});
  api('/api/intel',body).then(function(){b.textContent='Saved';setTimeout(function(){b.textContent='Save Volta details';},1500);}).catch(function(){b.textContent='Not saved, retry';});};
 bindLog($('#ix-dbody .ix-logf'),{player_id:p.id},function(){openPlayer(p.id);});
 wirePlayerExtras(j);
 wireRep(j);
 wireOpp({player_id:p.id},function(){openPlayer(p.id);});}

// Clubs list
var ct;function loadClubs(){clearTimeout(ct);ct=setTimeout(function(){var f=new FormData($('#ix-cf')),q=new URLSearchParams({view:'clubs'});f.forEach(function(v,k){if(v!=='')q.set(k,v);});
 $('#ix-ccount').textContent='Loading…';
 api('/api/intel?'+q).then(function(r){$('#ix-ccount').textContent=r.length+(r.length>=400?'+':'')+' clubs. Click a club for its squad, transfers, decision-makers and history with Volta.';
  $('#ix-crows').innerHTML=r.map(function(c){return '<tr data-club="'+c.id+'"><td><div class="ix-p">'+(c.image?'<img src="'+esc(c.image)+'" alt="" style="border-radius:0;object-fit:contain">':'')+'<b>'+esc(c.name)+'</b></div></td><td>'+esc(c.league)+'<small style="display:block;color:var(--ink-2)">'+esc(c.country||'')+'</small></td><td>'+esc(REL[c.relationship||'none'])+'</td><td>'+esc(c.needs||'')+'</td><td class="n">'+c.contacts+'</td><td>'+esc(d(c.last_contact))+'</td></tr>';}).join('');
 }).catch(function(){$('#ix-ccount').textContent='Clubs could not load.';});},200);}
$('#ix-cf').addEventListener('input',loadClubs);
$('#ix-crows').addEventListener('click',function(e){var tr=e.target.closest('tr');if(tr)openClub(+tr.dataset.club);});

// Club profile
var MIN={Goalkeeper:3,Defender:7,Midfielder:7,Attacker:5};
function openClub(id){$('#ix-dbody').innerHTML='<p class="mute">Loading…</p>';$('#ix-dr').classList.add('open');
 api('/api/intel?view=club&id='+id).then(function(j){var t=j.team,m=j.meta||{};
  var h='<div class="ix-head">'+(t.image?'<img src="'+esc(t.image)+'" alt="" style="border-radius:0;object-fit:contain;background:none">':'')+'<div><h3 style="margin:0">'+esc(t.name)+'</h3><p class="mute" style="margin:4px 0 0">'+esc([t.league,t.country,t.season].filter(Boolean).join(' · '))+'</p></div></div>';
  var by={};j.squad.forEach(function(p){var k=p.position||'Unknown';(by[k]=by[k]||[]).push(p);});
  h+='<h4>Squad by position</h4><div class="ix-pos">'+['Goalkeeper','Defender','Midfielder','Attacker'].map(function(k){var l=(by[k]||[]).filter(function(p){return p.minutes>0;}),ages=l.filter(function(p){return p.age;}).map(function(p){return p.age;});
   var avg=ages.length?Math.round(ages.reduce(function(a,b){return a+b;},0)/ages.length*10)/10:'–',exp=l.filter(function(p){return p.contract_until&&p.contract_until<=new Date(Date.now()+200*864e5).toISOString();}).length;
   return '<div class="'+(l.length<MIN[k]?'thin':'')+'"><b>'+l.length+'</b><span>'+k+'s used · avg age '+avg+(exp?' · '+exp+' contract'+(exp>1?'s':'')+' ending':'')+(l.length<MIN[k]?' · light':'')+'</span></div>';}).join('')+'</div>';
  h+='<h3 style="margin-top:18px">Volta details</h3><form class="ix-form" id="ix-cm">'
   +'<label>Relationship with Volta<select name="relationship">'+opt(Object.keys(REL),m.relationship||'none',REL)+'</select></label>'
   +'<label>Competitive level<input name="level" maxlength="60" placeholder="e.g. Top tier, Tier 2" value="'+esc(m.level||'')+'"></label>'
   +'<label>Typical recruitment budget<input name="budget_band" maxlength="120" placeholder="e.g. €100k to €500k per signing" value="'+esc(m.budget_band||'')+'"></label>'
   +'<label>Current and expected needs (positions)<input name="needs" maxlength="1000" placeholder="e.g. Attacker, left-back, summer 2027" value="'+esc(m.needs||'')+'"></label>'
   +'<label class="w">Typical player profile they sign<textarea name="typical_profile" rows="2" maxlength="2000">'+esc(m.typical_profile||'')+'</textarea></label>'
   +'<label class="w">Notes<textarea name="notes" rows="2" maxlength="4000">'+esc(m.notes||'')+'</textarea></label>'
   +'<div class="w"><button class="btn" type="submit">Save club details</button>'+(m.updated_at?' <span class="mute" style="font-size:13px">Last saved '+esc(d(m.updated_at))+(m.updated_by?' by '+esc(m.updated_by):'')+'</span>':'')+'</div></form>';
  h+=clubBriefs(j);
  h+='<h4 style="margin-top:18px">Decision-makers</h4>'+(j.contacts.length?j.contacts.map(function(c){return '<div class="ix-entry" style="border-color:#B8860B"><a href="#" data-contact="'+c.id+'"><b>'+esc(c.name)+'</b></a> · '+esc(c.role||'')
   +'<small>'+[c.email?'<a href="mailto:'+esc(c.email)+'">'+esc(c.email)+'</a>':'',c.phone?esc(c.phone):'',c.linkedin?'<a href="'+esc(c.linkedin)+'" target="_blank" rel="noopener">LinkedIn</a>':'',c.last_verified?'verified '+esc(d(c.last_verified)):'not verified'].filter(Boolean).join(' · ')+'</small></div>';}).join(''):'<p class="mute" style="font-size:14px">No decision-makers recorded yet.</p>')
   +'<button class="btn ghost" type="button" id="ix-cadd">Add a decision-maker</button>';
  h+='<h4 style="margin-top:18px">Players Volta is putting forward</h4>'+(j.pushing.length?j.pushing.map(function(p){return '<span class="ix-chip"><a href="#" data-player="'+p.id+'">'+esc(p.display_name||p.name)+'</a>'+(p.availability?' <span class="mute">'+esc(p.availability)+'</span>':'')+'</span>';}).join(''):'<p class="mute" style="font-size:14px">None yet. Add this club as a target on a player\'s profile.</p>');
  h+=oppSection(j.opportunities,{team_id:t.id});
  h+='<h4 style="margin-top:18px">Communication history</h4>'+entries(j.log)+logForm(j.contacts.length?'<label class="w">With<select name="contact_id"><option value="">Club in general</option>'+j.contacts.map(function(c){return '<option value="'+c.id+'">'+esc(c.name)+(c.role?' ('+esc(c.role)+')':'')+'</option>';}).join('')+'</select></label>':'');
  h+='<h4 style="margin-top:18px">Squad</h4><div class="ix-scroll"><table class="ix" style="min-width:0"><thead><tr><th>Player</th><th>Position</th><th class="n">Age</th><th class="n">Mins</th><th class="n">G</th><th class="n">A</th><th>Contract</th></tr></thead><tbody>'
   +j.squad.map(function(p){return '<tr><td><a href="#" data-player="'+p.id+'">'+esc(p.display_name||p.name)+'</a></td><td>'+esc(p.detailed_position||p.position||'')+'</td><td class="n">'+num(p.age)+'</td><td class="n">'+num(p.minutes)+'</td><td class="n">'+num(p.goals)+'</td><td class="n">'+num(p.assists)+'</td><td>'+esc(d(p.contract_until))+'</td></tr>';}).join('')+'</tbody></table></div>';
  h+='<h4 style="margin-top:18px">Transfers (last 3 years)</h4>'+(j.transfers.length?'<div class="ix-scroll"><table class="ix" style="min-width:0"><thead><tr><th>Date</th><th>Player</th><th>Direction</th><th>Other club</th><th>Type</th><th class="n">Fee</th></tr></thead><tbody>'
   +j.transfers.map(function(x){var inn=x.to_team_id===t.id;return '<tr><td>'+esc(d(x.date))+'</td><td>'+(x.player_id?'<a href="#" data-player="'+x.player_id+'">'+esc(x.player_name||'')+'</a>':esc(x.player_name||''))+'</td><td>'+(inn?'In':'Out')+'</td><td>'+esc(inn?x.from_name:x.to_name)+'</td><td>'+esc(x.type||'')+'</td><td class="n">'+money(x.amount)+'</td></tr>';}).join('')+'</tbody></table></div>':'<p class="mute" style="font-size:14px">No transfers loaded yet. Press "Update data" on the Data and updates tab to load them.</p>');
  $('#ix-dbody').innerHTML=h;
  var f=$('#ix-cm');f.onsubmit=function(e){e.preventDefault();var b=f.querySelector('button');b.textContent='Saving…';
   var body={action:'club_meta_save',team_id:t.id,by:me};['relationship','level','budget_band','needs','typical_profile','notes'].forEach(function(k){body[k]=f[k].value;});
   api('/api/intel',body).then(function(){b.textContent='Saved';setTimeout(function(){b.textContent='Save club details';},1500);}).catch(function(){b.textContent='Not saved, retry';});};
  $('#ix-cadd').onclick=function(){contactForm({team_id:t.id,team:t.name});};
  wireClubBriefs(j);
  wireOpp({team_id:t.id},function(){openClub(t.id);});
  bindLog($('#ix-dbody .ix-logf'),{team_id:t.id},function(){openClub(t.id);});
 }).catch(function(){$('#ix-dbody').innerHTML='<p>This club could not load.</p>';});}

// Contacts list and profile
var kt;function loadContacts(){clearTimeout(kt);kt=setTimeout(function(){var q=$('#ix-kq').value;
 api('/api/intel?view=contacts'+(q?'&q='+encodeURIComponent(q):'')).then(function(r){
  $('#ix-krows').innerHTML=r.length?r.map(function(c){return '<tr data-contact="'+c.id+'"><td><b>'+esc(c.name)+'</b></td><td>'+esc(c.role||'')+'</td><td>'+esc(c.team||c.club_name||'')+'</td><td>'+esc(c.email||'')+'</td><td>'+esc(c.phone||'')+'</td><td>'+esc(d(c.last_verified))+'</td></tr>';}).join('')
   :'<tr><td colspan="6">No contacts yet. Add one, or import a list.</td></tr>';});},200);}
$('#ix-kq').addEventListener('input',loadContacts);
$('#ix-krows').addEventListener('click',function(e){var tr=e.target.closest('tr');if(tr&&tr.dataset.contact)openContact(tr.dataset.contact);});
$('#ix-knew').onclick=function(){contactForm({});};
function openContact(id){$('#ix-dbody').innerHTML='<p class="mute">Loading…</p>';$('#ix-dr').classList.add('open');
 api('/api/intel?view=contact&id='+id).then(function(j){contactForm(j.contact,j.log);}).catch(function(){$('#ix-dbody').innerHTML='<p>This contact could not load.</p>';});}
function contactForm(c,log){if(!window.__agencies){api('/api/intel?view=agencies').then(function(r){window.__agencies=r;contactForm(c,log);});return;}$('#ix-dr').classList.add('open');var isNew=!c.id;
 var h='<h3 style="margin-top:0">'+(isNew?'New decision-maker':esc(c.name))+'</h3>'+(c.team_id&&!isNew?'<p class="mute" style="margin-top:0"><a href="#" data-club="'+c.team_id+'">'+esc(c.team||'')+'</a></p>':'')+(c.agency_id&&!isNew?'<p class="mute" style="margin-top:0"><a href="#" data-agency="'+c.agency_id+'">'+esc(c.agency||'Agency')+'</a></p>':'')+(c.opt_out?'<p class="ix-stale">Opted out of contact'+(c.opt_out_note?': '+esc(c.opt_out_note):'')+'</p>':'')
 +'<form class="ix-form" id="ix-kf"><label>Full name<input name="name" maxlength="120" required value="'+esc(c.name||'')+'"></label>'
 +'<label>Job title<input name="role" maxlength="120" list="ix-roles" value="'+esc(c.role||'')+'"></label>'
 +'<label class="w">Club<input id="ix-kteam" autocomplete="off" placeholder="Type a club name" value="'+esc(c.team||c.club_name||'')+'"><input type="hidden" name="team_id" value="'+(c.team_id||'')+'"></label>'
 +'<label>Email<input type="email" name="email" maxlength="160" value="'+esc(c.email||'')+'"></label><label>Phone / WhatsApp<input name="phone" maxlength="60" value="'+esc(c.phone||'')+'"></label>'
 +'<label>LinkedIn profile<input type="url" name="linkedin" maxlength="300" placeholder="https://www.linkedin.com/in/…" value="'+esc(c.linkedin||'')+'"></label>'
 +'<label>Last verified<input type="date" name="last_verified" value="'+d(c.last_verified)+'"></label>'
 +'<label>Type<select name="kind">'+opt(['club','agent','other'],c.kind||'club',{club:'Club staff',agent:'Agent',other:'Other'})+'</select></label>'
 +'<label>Agency (agents)<select name="agency_id"><option value="">–</option>'+(window.__agencies||[]).map(function(a){return '<option value="'+a.id+'"'+(a.id===c.agency_id?' selected':'')+'>'+esc(a.name)+'</option>';}).join('')+'</select></label>'
 +'<label>Preferred channel<select name="preferred_channel">'+opt(['','Email','Call','WhatsApp','Introduction'],c.preferred_channel)+'</select></label>'
 +'<label>Opted out of contact<select name="opt_out"><option value="false">No</option><option value="true"'+(c.opt_out?' selected':'')+'>Yes</option></select></label>'
 +'<label class="w">Opt-out details<input name="opt_out_note" maxlength="500" value="'+esc(c.opt_out_note||'')+'"></label>'
 +'<div class="w"><b style="font-size:13px">Decision role</b><div style="display:flex;flex-wrap:wrap;gap:4px 14px;margin-top:4px">'+['Receives profiles','Evaluates','Recommends','Buys','Approves spend','Uses reports'].map(function(x){return '<label style="font-weight:400;display:flex;gap:5px;align-items:center"><input type="checkbox" name="dr" value="'+x+'" style="width:auto;margin:0"'+((c.decision_roles||[]).indexOf(x)>-1?' checked':'')+'>'+x+'</label>';}).join('')+'</div></div>'
 +'<label class="w">Notes<textarea name="notes" rows="2" maxlength="4000">'+esc(c.notes||'')+'</textarea></label>'
 +'<div class="w"><button class="btn" type="submit">'+(isNew?'Add contact':'Save contact')+'</button>'+(isNew?'':' <button class="btn ghost" type="button" id="ix-kdel">Delete</button>')+'</div></form>'
 +'<datalist id="ix-roles"><option>Sporting Director<option>Technical Director<option>Director of Football<option>Head of Recruitment<option>Chief Scout<option>Scout<option>First-team Manager<option>Head Coach<option>Academy Manager<option>Chief Executive<option>Owner<option>Chairman</datalist>';
 if(!isNew)h+='<h4 style="margin-top:18px">Communication history</h4>'+entries(log||[])+logForm();
 $('#ix-dbody').innerHTML=h;
 var f=$('#ix-kf');teamPicker($('#ix-kteam'),function(t){$('#ix-kteam').value=t.name;f.team_id.value=t.id;});
 $('#ix-kteam').addEventListener('input',function(){f.team_id.value='';});
 f.onsubmit=function(e){e.preventDefault();var b=f.querySelector('button[type=submit]');b.textContent='Saving…';
  var body={action:'contact_save',id:c.id,club_name:$('#ix-kteam').value,decision_roles:$$('#ix-kf input[name=dr]:checked').map(function(x){return x.value;})};['name','role','team_id','email','phone','linkedin','notes','last_verified','kind','agency_id','preferred_channel','opt_out','opt_out_note'].forEach(function(k){body[k]=f[k].value;});
  api('/api/intel',body).then(function(r){loadContacts();openContact(r.id);}).catch(function(err){b.textContent=(err&&err.error)||'Not saved, retry';});};
 if(!isNew){$('#ix-kdel').onclick=function(){if(!confirm('Delete '+c.name+' and their communication history?'))return;api('/api/intel',{action:'contact_delete',id:c.id}).then(function(){loadContacts();$('#ix-dr').classList.remove('open');});};
  bindLog($('#ix-dbody .ix-logf'),{contact_id:c.id,team_id:c.team_id},function(){openContact(c.id);});}}
$('#ix-kup').onclick=function(){var file=$('#ix-kfile').files[0],msg=$('#ix-kmsg');if(!file){msg.textContent='Choose a file first.';return;}if(!window.XLSX){msg.textContent='The file reader is still loading, try again in a second.';return;}
 file.arrayBuffer().then(function(buf){var wb=XLSX.read(buf,{type:'array'}),data=XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]],{defval:''});
  var rows=data.map(function(o){return {name:pick(o,['name','full name','contact']),role:pick(o,['role','job title','title','position']),club:pick(o,['club','team','organisation','organization']),email:pick(o,['email','e-mail','email address']),phone:pick(o,['phone','telephone','mobile','whatsapp','phone / whatsapp']),linkedin:pick(o,['linkedin','linkedin profile','linkedin url'])};}).filter(function(r){return r.name;});
  if(!rows.length){msg.textContent='No rows with a Name column were found.';return;}
  api('/api/intel',{action:'contacts_import',rows:rows}).then(function(r){msg.textContent='Imported '+r.rows+' contacts.';loadContacts();}).catch(function(){msg.textContent='Import failed. Check the file and try again.';});
 }).catch(function(){msg.textContent='That file could not be read.';});};

// Links between the three: any element with data-club / data-contact / data-player opens that record.
document.addEventListener('click',function(e){var a=e.target.closest('[data-club],[data-contact],[data-player]');if(!a||a.closest('#ix-crows,#ix-krows'))return;
 if(a.tagName==='TR'&&!e.target.closest('a'))return;e.preventDefault();
 if(a.dataset.club)openClub(+a.dataset.club);else if(a.dataset.contact)openContact(a.dataset.contact);else if(a.dataset.player)openPlayer(+a.dataset.player);});
// Fill the club-tab league filter from the data status
var _fill=fill;fill=function(j){_fill(j);var cl=$('#ix-cleague'),v=cl.value;cl.innerHTML='<option value="">Any</option>'+j.leagues.filter(function(l){return l.tracked;}).map(function(l){return '<option value="'+l.id+'">'+esc(l.name)+(l.country?' ('+esc(l.country)+')':'')+'</option>';}).join('');cl.value=v;};
