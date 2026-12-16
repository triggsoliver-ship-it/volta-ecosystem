// ---- Values, Comparisonator snapshots, reports, briefs (Yela's blueprint v2) ----
var DPOS=['Goalkeeper','Centre Back','Left Back','Right Back','Defensive Midfield','Central Midfield','Attacking Midfield','Left Midfield','Right Midfield','Left Wing','Right Wing','Centre Forward','Secondary Striker'];
function eur(v){return v==null?'Unknown':'€'+Number(v).toLocaleString('en-GB',{maximumFractionDigits:0});}
function amt(a,c){return a==null?'Unknown':(c&&c!=='EUR'?c+' ':'€')+Number(a).toLocaleString('en-GB');}
function cmpLink(m,p,season){var id=(m&&m.comparisonator_id)||'';
 if(/^https?:\/\//.test(id))return '<a class="btn ghost" href="'+esc(id)+'" target="_blank" rel="noopener">Review in Comparisonator</a>';
 return '<span class="mute" style="font-size:13px">Review in Comparisonator: no saved link'+(id?' (ID '+esc(id)+')':'')+'. Search manually for <b>'+esc(p.name)+'</b>'+(p.dob?', born '+esc(String(p.dob).slice(0,10)):'')+(season&&season.team?', '+esc(season.team):'')+'.</span>';}

function playerExtras(j){var p=j.player,m=j.meta||{},s0=j.seasons[0]||{},h='';
 // Find clubs: confirmed open briefs first
 h+='<h3 style="margin-top:22px">Find clubs: open briefs that fit</h3>'+((j.open_briefs||[]).length?j.open_briefs.map(function(b){return '<div class="ix-entry" style="border-color:'+(b.status==='outside'?'#a33':b.status==='check'?'#B8860B':'#1a7f37')+'"><a href="#" data-club="'+b.team_id+'"><b>'+esc(b.team)+'</b></a> · '+esc(b.position)+(b.fee_cap!=null?' · cap '+amt(b.fee_cap,b.fee_currency):'')+(b.deadline?' · deadline '+esc(d(b.deadline)):'')+' · <span class="ix-tag">'+esc(b.source)+'</span>'
  +'<small>'+esc(b.action)+(b.contact_name?' · send to '+esc(b.contact_name)+(b.contact_role?' ('+esc(b.contact_role)+')':''):'')+'</small> <a href="#" data-brief="'+b.id+'">Open brief</a></div>';}).join(''):'<p class="mute" style="font-size:14px">No open briefs for his positions yet.</p>');
 // Values
 h+='<h3 style="margin-top:22px">Value</h3><p class="mute" style="font-size:13px">Estimated values only. Asking prices are recorded against a club brief; past fees are in transfer history.</p>';
 h+=(j.valuations||[]).length?'<div class="ix-scroll"><table class="ix" style="min-width:0"><thead><tr><th>Source</th><th class="n">Value</th><th>Date</th><th>By</th><th>Note</th></tr></thead><tbody>'+j.valuations.map(function(v){
  return '<tr><td>'+esc(v.source)+'</td><td class="n">'+amt(v.amount,v.currency)+(v.currency!=='EUR'?'<small style="display:block" class="mute">'+eur(v.amount_eur)+' at '+esc(v.fx_rate)+'</small>':'')+'</td><td>'+esc(d(v.effective_on))+((Date.now()-new Date(v.effective_on))>180*864e5?' <span class="ix-stale">old</span>':'')+'</td><td>'+esc(v.by||'')+'</td><td>'+esc(v.rationale||'')+'</td></tr>';}).join('')+'</tbody></table></div>':'<p class="mute" style="font-size:14px">Value unknown.</p>';
 h+='<details style="margin-top:8px"><summary style="cursor:pointer;font-weight:600">Add a value</summary><form class="ix-form" id="ix-val" style="margin-top:8px"><label>Source<select name="source"><option>Volta estimate</option><option>TM Value</option><option>COMPA Value</option></select></label>'
  +'<label>Date<input type="date" name="effective_on" value="'+today()+'"></label><label>Amount<input type="number" name="amount" min="0" step="1000" required></label><label>Currency<select name="currency"><option>EUR</option><option>GBP</option><option>USD</option></select></label>'
  +'<label class="w">Reason (required for a Volta estimate)<input name="rationale" maxlength="2000"></label><div class="w"><button class="btn" type="submit">Save value</button></div></form></details>';
 // Snapshots
 var snaps=j.snapshots||[],groups={},order=[];snaps.forEach(function(s){if(!groups[s.settings_key]){groups[s.settings_key]=[];order.push(s.settings_key);}groups[s.settings_key].push(s);});
 h+='<h3 style="margin-top:22px">Comparisonator snapshots</h3><div style="margin:6px 0 10px">'+cmpLink(m,p,s0)+'</div>';
 h+=order.length?order.map(function(k){var g=groups[k],s=g[0],metrics={};g.slice().reverse().forEach(function(x){x.metrics.forEach(function(mm){var key=mm.metric+' ('+mm.unit+')';(metrics[key]=metrics[key]||{})[x.id]=mm;});});
  var head='<b>'+esc(s.target_league||'League not set')+(s.comparison_club?' · '+esc(s.comparison_club)+' squad':'')+'</b> · '+esc((s.positions||[]).join(' + ')||'positions not set')+' · '+esc(s.basis)+' · '+(s.age_min==null&&s.age_max==null?'all ages':'ages '+(s.age_min||0)+'–'+(s.age_max||''))+(s.pool_size?' · pool '+s.pool_size:'')+(s.coverage_flags&&s.coverage_flags.length?' · <span class="ix-stale">'+esc(s.coverage_flags.join(', '))+'</span>':'');
  var cols=g.slice(0,5).reverse();
  return '<div class="ix-cmp" style="margin:10px 0;padding:12px"><div style="font-size:14px">'+head+'</div><div class="ix-scroll" style="margin-top:8px"><table class="ix" style="min-width:0"><thead><tr><th>Metric</th>'+cols.map(function(c){return '<th class="n">'+esc(d(c.captured_on))+(c.stale?' <span class="ix-stale">stale</span>':'')+'<small style="display:block;font-weight:400">'+(c.matches!=null?c.matches+' m, ':'')+(c.minutes!=null?c.minutes+' min':'')+'</small></th>';}).join('')+'</tr></thead><tbody>'
   +Object.keys(metrics).map(function(mk){return '<tr><td>'+esc(mk)+'</td>'+cols.map(function(c){var x=metrics[mk][c.id];return '<td class="n">'+(x?esc(x.value)+(x.rank?'<small style="display:block" class="mute">'+x.rank+(x.pool?' of '+x.pool:'')+'</small>':''):'–')+'</td>';}).join('')+'</tr>';}).join('')
   +(cols.some(function(c){return c.tm_value_eur!=null;})?'<tr><td>TM Value</td>'+cols.map(function(c){return '<td class="n">'+eur(c.tm_value_eur)+'</td>';}).join('')+'</tr>':'')+'</tbody></table></div>'
   +'<small class="mute">'+g.length+' capture'+(g.length>1?'s':'')+' with identical settings. Latest by '+esc(s.captured_by||'?')+' ('+esc(s.method||'')+').</small></div>';}).join(''):'<p class="mute" style="font-size:14px">No snapshots saved yet.</p>';
 h+='<details style="margin-top:8px"><summary style="cursor:pointer;font-weight:600">Add a snapshot by hand</summary><form class="ix-form" id="ix-snap" style="margin-top:8px">'
  +'<label>Capture date<input type="date" name="captured_on" value="'+today()+'"></label><label>Target league<input name="target_league" maxlength="120" required></label>'
  +'<label>Season<input name="season" maxlength="20" placeholder="2026/2027"></label><label>Comparison club (if a squad)<input name="comparison_club" maxlength="120"></label>'
  +'<label>Positions ticked<input name="positions" placeholder="CF + LW + RW" required></label><label>Calculation basis<select name="basis"><option>AVG/90</option><option>Per match</option><option>Total</option></select></label>'
  +'<label>Age from<input type="number" name="age_min" min="0" max="45"></label><label>Age to<input type="number" name="age_max" min="0" max="45"></label>'
  +'<label>Player matches<input type="number" name="matches" min="0"></label><label>Player minutes<input type="number" name="minutes" min="0"></label>'
  +'<label>Pool size<input type="number" name="pool_size" min="0"></label><label>TM Value (€)<input type="number" name="tm_value_eur" min="0" step="1000"></label>'
  +'<label class="w">Missing data in this league<input name="coverage_flags" placeholder="e.g. no physical data"></label>'
  +'<label class="w">Metrics, one per line: Metric | unit | value | rank | pool<textarea name="metrics" rows="5" placeholder="Ground duels won | % | 55 | 6 | 43&#10;Expected goals (xG) | per 90 | 0.59 | 12 | 43"></textarea></label>'
  +'<label class="w">Notes<input name="notes" maxlength="4000"></label><div class="w"><button class="btn" type="submit">Save snapshot</button> <span class="mute" style="font-size:13px">Snapshots are never overwritten.</span></div></form></details>';
 // Reports
 h+='<h3 style="margin-top:22px">Reports</h3>'+((j.reports||[]).length?j.reports.map(function(r){return '<div class="ix-entry"><b>'+esc(r.title)+'</b> · v'+r.version+' · '+esc(d(r.created_at))+(r.type?' · '+esc(r.type):'')+(r.out_of_date?' · <span class="ix-stale">out of date: newer snapshots exist</span>':'')
  +'<small>'+(r.file_url?'<a href="'+esc(r.file_url)+'" target="_blank" rel="noopener">Open file</a> · ':'')+'prepared by '+esc(r.prepared_by||'?')+(r.reviewed_by?', reviewed by '+esc(r.reviewed_by):'')+((r.snapshot_ids||[]).length?' · '+r.snapshot_ids.length+' snapshot'+(r.snapshot_ids.length>1?'s':''):'')+'</small></div>';}).join(''):'<p class="mute" style="font-size:14px">No reports saved yet.</p>')
  +'<details style="margin-top:8px"><summary style="cursor:pointer;font-weight:600">Save a report</summary><form class="ix-form" id="ix-rep" style="margin-top:8px"><label class="w">Title<input name="title" maxlength="200" required></label>'
  +'<label>Type<select name="type"><option>League comparison</option><option>Club fit</option><option>MCO pathway</option><option>Player dossier</option><option>Other</option></select></label><label>Link to the file<input name="file_url" type="url" maxlength="500"></label>'
  +'<label>Reviewed by<input name="reviewed_by" maxlength="60"></label><label>May be shared with<input name="share_with" maxlength="500"></label>'
  +(snaps.length?'<div class="w"><b style="font-size:13px">Snapshots it relies on</b>'+snaps.slice(0,20).map(function(s){return '<label style="font-weight:400;display:flex;gap:6px;align-items:center"><input type="checkbox" name="snap" value="'+s.id+'" style="width:auto;margin:0">'+esc(d(s.captured_on))+' · '+esc(s.target_league||'')+' · '+esc((s.positions||[]).join('+'))+'</label>';}).join('')+'</div>':'')
  +'<div class="w"><button class="btn" type="submit">Save report</button></div></form></details>';
 return h;}

function wirePlayerExtras(j){var p=j.player;
 var vf=$('#ix-val');if(vf)vf.onsubmit=function(e){e.preventDefault();var b=vf.querySelector('button');if(vf.source.value==='Volta estimate'&&!vf.rationale.value){b.textContent='Add a reason first';return;}
  b.textContent='Saving…';api('/api/intel',{action:'valuation_add',player_id:p.id,source:vf.source.value,amount:vf.amount.value,currency:vf.currency.value,effective_on:vf.effective_on.value,rationale:vf.rationale.value,by:me})
  .then(function(){openPlayer(p.id);}).catch(function(err){b.textContent=(err&&err.error)||'Not saved, retry';});};
 var sf=$('#ix-snap');if(sf)sf.onsubmit=function(e){e.preventDefault();var b=sf.querySelector('button');
  var metrics=sf.metrics.value.split('\n').map(function(l){var x=l.split('|').map(function(y){return y.trim();});return x[0]?{metric:x[0],unit:x[1]||'',value:x[2],rank:x[3],pool:x[4]}:null;}).filter(Boolean);
  if(!metrics.length){b.textContent='Add at least one metric';return;}
  var body={action:'snapshot_save',player_id:p.id,by:me,metrics:metrics,positions:sf.positions.value.split(/[+,]/),coverage_flags:sf.coverage_flags.value.split(',')};
  ['captured_on','target_league','season','comparison_club','basis','age_min','age_max','matches','minutes','pool_size','tm_value_eur','notes'].forEach(function(k){body[k]=sf[k].value;});
  b.textContent='Saving…';api('/api/intel',body).then(function(){openPlayer(p.id);}).catch(function(err){b.textContent=(err&&err.error)||'Not saved, retry';});};
 var rf=$('#ix-rep');if(rf)rf.onsubmit=function(e){e.preventDefault();var b=rf.querySelector('button');
  b.textContent='Saving…';api('/api/intel',{action:'report_save',player_ids:[p.id],title:rf.title.value,type:rf.type.value,file_url:rf.file_url.value,reviewed_by:rf.reviewed_by.value,share_with:rf.share_with.value,
   snapshot_ids:$$('#ix-rep input[name=snap]:checked').map(function(c){return c.value;}),by:me}).then(function(){openPlayer(p.id);}).catch(function(err){b.textContent=(err&&err.error)||'Not saved, retry';});};}

// ---- Club briefs ----
function clubBriefs(j){var t=j.team,h='<h3 style="margin-top:18px">Recruitment briefs</h3>';
 h+=(j.briefs||[]).length?j.briefs.map(function(b){return '<div class="ix-entry" style="border-color:'+(b.status==='open'?'#1a7f37':'#999')+'"><a href="#" data-brief="'+b.id+'"><b>'+esc(b.title||b.position)+'</b></a> · '+esc(b.position)+(b.foot?' · '+esc(b.foot)+' foot':'')+(b.fee_cap!=null?' · cap '+amt(b.fee_cap,b.fee_currency):'')+(b.min_minutes?' · '+b.min_minutes+'+ min':'')
  +' · <span class="ix-tag">'+esc(b.status)+'</span> <span class="ix-tag">'+esc(b.source)+'</span><small>'+(b.window_name?esc(b.window_name)+' · ':'')+(b.deadline?'deadline '+esc(d(b.deadline))+' · ':'')+(b.contact_name?'send to '+esc(b.contact_name):'no named recipient yet')+' · '+b.candidates+' linked player'+(b.candidates===1?'':'s')+'</small></div>';}).join(''):'<p class="mute" style="font-size:14px">No briefs recorded.</p>';
 h+='<details><summary style="cursor:pointer;font-weight:600">Record a brief</summary>'+briefForm({team_id:t.id},j.contacts)+'</details>';
 return h;}
function briefForm(b,contacts){
 return '<form class="ix-form ix-bf" style="margin-top:8px"><input type="hidden" name="id" value="'+esc(b.id||'')+'"><input type="hidden" name="team_id" value="'+(b.team_id||'')+'">'
 +'<label class="w">Title<input name="title" maxlength="160" placeholder="e.g. January first-team left-footed CB" value="'+esc(b.title||'')+'"></label>'
 +'<label>Position<select name="position" required>'+opt(DPOS,b.position)+'</select></label><label>Status<select name="status">'+opt(['open','draft','paused','filled','expired','closed'],b.status||'open')+'</select></label>'
 +'<label>Foot<select name="foot">'+opt(['','Left','Right','Either'],b.foot)+'</select></label><label>Foot is<select name="foot_essential"><option value="true"'+(b.foot_essential!==false?' selected':'')+'>Essential</option><option value="false"'+(b.foot_essential===false?' selected':'')+'>Preferred</option></select></label>'
 +'<label>Fee ceiling<input type="number" name="fee_cap" min="0" step="0.05" value="'+(b.fee_cap!=null?b.fee_cap:'')+'" placeholder="in millions, e.g. 4"></label><label>Currency<select name="fee_currency">'+opt(['EUR','GBP','USD'],b.fee_currency||'EUR')+'</select></label>'
 +'<label>Minimum league minutes<input type="number" name="min_minutes" min="0" step="90" value="'+(b.min_minutes||'')+'"></label><label>Minutes are<select name="minutes_essential"><option value="false"'+(!b.minutes_essential?' selected':'')+'>Preferred</option><option value="true"'+(b.minutes_essential?' selected':'')+'>Essential</option></select></label>'
 +'<label>Maximum age<input type="number" name="age_max" min="14" max="45" value="'+(b.age_max||'')+'"></label><label>Deal types<input name="deal_types" maxlength="120" placeholder="Permanent, loan" value="'+esc(b.deal_types||'')+'"></label>'
 +'<label>Window<input name="window_name" maxlength="60" placeholder="January 2027" value="'+esc(b.window_name||'')+'"></label><label>Submission deadline<input type="date" name="deadline" value="'+d(b.deadline)+'"></label>'
 +'<label>Source<select name="source">'+opt(['confirmed','reported','inferred'],b.source||'confirmed')+'</select></label>'
 +'<label>Send submissions to<select name="contact_id"><option value="">Not named yet</option>'+(contacts||[]).map(function(c){return '<option value="'+c.id+'"'+(c.id===b.contact_id?' selected':'')+'>'+esc(c.name)+(c.role?' ('+esc(c.role)+')':'')+'</option>';}).join('')+'</select></label>'
 +'<label class="w">Recruiter comments (original wording)<textarea name="comments" rows="2" maxlength="4000">'+esc(b.comments||'')+'</textarea></label>'
 +'<div class="w"><button class="btn" type="submit">'+(b.id?'Save brief':'Record brief')+'</button></div></form>';}
function bindBriefForm(form,after){if(!form)return;form.onsubmit=function(e){e.preventDefault();var b=form.querySelector('button'),body={action:'brief_save',owner:me};
 ['id','team_id','title','position','status','foot','foot_essential','fee_cap','fee_currency','min_minutes','minutes_essential','age_max','deal_types','window_name','deadline','source','contact_id','comments'].forEach(function(k){body[k]=form[k].value;});
 if(body.fee_cap!=='')body.fee_cap=String(Number(body.fee_cap)*1e6);
 b.textContent='Saving…';api('/api/intel',body).then(function(r){after(r.id);}).catch(function(err){b.textContent=(err&&err.error)||'Not saved, retry';});};}
function wireClubBriefs(j){bindBriefForm($('#ix-dbody .ix-bf'),function(){openClub(j.team.id);});}

// Brief view: Find players with checks
var ST={review:['Review','#1a7f37'],check:['Needs checks','#B8860B'],outside:['Outside brief','#a33']};
function openBrief(id){$('#ix-dbody').innerHTML='<p class="mute">Finding players…</p>';$('#ix-dr').classList.add('open');
 api('/api/intel?view=brief&id='+id).then(function(j){var b=j.brief,c=j.candidates,h='';
  h+='<p class="mute" style="margin:0"><a href="#" data-club="'+b.team_id+'">'+esc(b.team)+'</a></p><h3 style="margin:4px 0">'+esc(b.title||b.position)+'</h3>'
   +'<p style="font-size:14px">'+esc(b.position)+(b.foot?' · '+esc(b.foot)+' foot ('+(b.foot_essential?'essential':'preferred')+')':'')+(b.fee_cap!=null?' · fee cap '+amt(b.fee_cap,b.fee_currency)+' ('+(b.fee_essential?'essential':'preferred')+')':'')+(b.min_minutes?' · '+b.min_minutes+'+ league minutes ('+(b.minutes_essential?'essential':'preferred')+')':'')+' · <span class="ix-tag">'+esc(b.status)+'</span> <span class="ix-tag">'+esc(b.source)+'</span></p>'
   +'<p class="mute" style="font-size:13px">Fee checks use the asking price recorded here, never an estimated value. Unknowns are kept visible for checking.</p>';
  ['review','check','outside'].forEach(function(k){var l=c.filter(function(x){return x.status===k;});if(!l.length)return;
   h+='<h4 style="margin-top:16px;color:'+ST[k][1]+'">'+ST[k][0]+' ('+l.length+')</h4>'+l.slice(0,k==='outside'?20:60).map(function(x){return '<div class="ix-entry" style="border-color:'+ST[k][1]+'"><a href="#" data-player="'+x.id+'"><b>'+esc(x.display_name||x.name)+'</b></a> · '+esc(x.team||'')+' · '+esc(x.detailed_position||'')+' · '+esc(x.foot||'foot unknown')+' · '+(x.minutes!=null?x.minutes+' min':'minutes unknown')+(x.value_eur!=null?' · est. '+eur(x.value_eur)+' ('+esc(x.value_source)+')':'')
    +'<small>'+esc(x.action)+'</small><form class="ix-row ix-mf" data-p="'+x.id+'" style="margin-top:4px"><label>Asking<input name="asking_amount" type="number" step="0.05" min="0" style="width:90px" value="'+(x.asking_amount!=null?x.asking_amount/1e6:'')+'" placeholder="m"></label>'
    +'<label>Currency<select name="asking_currency">'+opt(['EUR','GBP','USD'],x.asking_currency||b.fee_currency)+'</select></label><label>Quoted by<input name="asking_source" maxlength="160" style="width:140px" value="'+esc(x.asking_source||'')+'"></label>'
    +'<label>Stage<select name="stage">'+opt(['review','shortlisted','submitted','feedback','talks','placed','declined'],x.stage||'review')+'</select></label><button class="btn ghost" type="submit">Save</button></form></div>';}).join('');});
  if(!c.length)h+='<p>No players in the database match this position yet.</p>';
  h+='<details style="margin-top:16px"><summary style="cursor:pointer;font-weight:600">Edit brief</summary>'+briefForm(b,[])+'</details>';
  $('#ix-dbody').innerHTML=h;
  $$('#ix-dbody .ix-mf').forEach(function(f){f.onsubmit=function(e){e.preventDefault();var btn=f.querySelector('button');btn.textContent='Saving…';
   api('/api/intel',{action:'match_save',brief_id:b.id,player_id:+f.dataset.p,asking_amount:f.asking_amount.value===''?'':String(Number(f.asking_amount.value)*1e6),asking_currency:f.asking_currency.value,asking_source:f.asking_source.value,asking_on:today(),stage:f.stage.value,by:me})
   .then(function(){openBrief(b.id);}).catch(function(){btn.textContent='Not saved, retry';});};});
  var ef=$('#ix-dbody .ix-bf');if(ef){ef.team_id.value=b.team_id;ef.id.value=b.id;if(ef.fee_cap.value!=='')ef.fee_cap.value=b.fee_cap/1e6;bindBriefForm(ef,function(){openBrief(b.id);});}
 }).catch(function(){$('#ix-dbody').innerHTML='<p>This brief could not load.</p>';});}
document.addEventListener('click',function(e){var a=e.target.closest('[data-brief]');if(!a)return;e.preventDefault();openBrief(a.dataset.brief);});

// Briefs tab
function loadBriefs(){api('/api/intel?view=briefs&status='+($('#ix-bstatus').value||'open')).then(function(r){
 $('#ix-brows').innerHTML=r.length?r.map(function(b){return '<tr data-brief="'+b.id+'"><td><b>'+esc(b.title||b.position)+'</b></td><td>'+esc(b.team)+'</td><td>'+esc(b.position)+'</td><td>'+esc(b.foot||'')+'</td><td class="n">'+(b.fee_cap!=null?amt(b.fee_cap,b.fee_currency):'–')+'</td><td>'+esc(d(b.deadline))+'</td><td>'+esc(b.source)+'</td><td>'+esc(b.contact_name||'')+'</td><td class="n">'+b.candidates+'</td></tr>';}).join('')
  :'<tr><td colspan="9">No briefs. Record one from a club profile.</td></tr>';});}
