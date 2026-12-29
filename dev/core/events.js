// ══ EVENTS — trips, shutdowns and start-ups with time, cause and back-in-service (feeds Starts & trips, 3.1.6)
const EV_TYPES=[['Trip','trip'],['Forced shutdown','fsd'],['Planned shutdown','psd'],['Start-up','start'],['Runback','rb'],['Load rejection','lr'],['Milestone','ms'],['Other','oth']];
// commissioning / project milestones (achievements) — logged with date and time, shown in the Daily Report
const EV_MILESTONES=['Back-energization','First fire','First synchronization','Base load reached','Steam blow completed','Steam admission to ST','Reliability run started','Reliability run completed','Performance test','Commercial operation (COD)'];
const EV_STATUS=['Under investigation','Root cause found','Closed'];
let opEv=[],evErr='',evMonth='',evFq='',evFt='',evMonthList=null,evPending=[],evOpenId=null;
function evCls(t){return (EV_TYPES.find(x=>x[0]===t)||['', 'oth'])[1];}
function evLocal(ts){if(!ts)return '';const d=new Date(ts);return isNaN(d)?'':new Date(d.getTime()-d.getTimezoneOffset()*6e4).toISOString().slice(0,16);}
function evDate(ts){return evLocal(ts).slice(0,10);}
function evTime(ts){const d=new Date(ts);return isNaN(d)?'':d.toLocaleTimeString('en-GB',{hour:'2-digit',minute:'2-digit'});}
function evWhen(ts){return ts?opDL(evDate(ts))+' '+evTime(ts):'—';}
function evDown(e){if(!e.back_at||!e.event_at)return null;const h=(new Date(e.back_at)-new Date(e.event_at))/36e5;return h>=0?h:null;}
function evDur(h){if(h==null)return '—';const m=Math.round(h*60);return m<60?m+' min':Math.floor(m/60)+' h'+(m%60?' '+(m%60)+' min':'');}
function evEqName(c){const e=opEqAll.find(x=>x.code===c);return e?(e.code+(e.name?' · '+e.name:'')):c||'Plant';}
// starts and trips on one day, from the events: a trip counts on its day; a start counts on the start-up time (also a restart after a trip / shutdown)
function evCount(list,d,code){let s=0,t=0;list.forEach(e=>{if(e.deleted_at||(code&&e.equipment!==code))return;if(e.kind==='Trip'&&evDate(e.event_at)===d)t++;
  if(e.kind==='Start-up'&&evDate(e.event_at)===d)s++;else if(e.kind!=='Start-up'&&e.back_at&&evDate(e.back_at)===d)s++;});return {s,t};}
async function evLoadRecent(){try{opEv=await sbFetch('qas2_op_events?select=*&deleted_at=is.null&event_at=gte.'+opAdd(opToday(),-62)+'&order=event_at.desc')||[];evErr='';}catch(e){opEv=[];evErr=/qas2_op_events|PGRST|404|deleted_at/i.test(e.message)?'setup':e.message;}}
// write the day counters (monthly report 3.1.6 and the Daily Report) for the days and units an event touches
async function evSyncCounters(pairs){const byDay={};pairs.forEach(([d,c])=>{if(d&&c)(byDay[d]=byDay[d]||new Set()).add(c);});
  for(const [d,codes] of Object.entries(byDay)){try{
    const L=await sbFetch(`qas2_op_events?select=*&deleted_at=is.null&or=(and(event_at.gte.${opAdd(d,-1)},event_at.lte.${opAdd(d,2)}),and(back_at.gte.${opAdd(d,-1)},back_at.lte.${opAdd(d,2)}))`)||[];
    const cur=(await sbFetch('qas2_mr_ops_daily?report_date=eq.'+d+'&select=*')||[])[0];const counters=JSON.parse(JSON.stringify((cur&&cur.counters)||{}));
    codes.forEach(c=>{const x=evCount(L,d,c);const o=Object.assign({},counters[c]||{});if(x.s)o.s=x.s;else delete o.s;if(x.t)o.t=x.t;else delete o.t;if(Object.keys(o).length)counters[c]=o;else delete counters[c];});
    const row={report_date:d,counters,updated_by:currentUser?.name||'',updated_at:new Date().toISOString()};if(!cur)row.power={};
    await sbUpsert('qas2_mr_ops_daily',[row],'report_date');const o=opOpsOn(d);if(o)o.counters=counters;else opOps.push({report_date:d,counters,power:{}});
  }catch(e){console.warn('event counters',d,e.message);}}}
// ── page
// small line icons (no emoji) for the events page and reports
const EV_IC={ms:'<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="M8 1.5 14.5 8 8 14.5 1.5 8Z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><path d="M8 5 11 8 8 11 5 8Z" fill="currentColor"/></svg>',
  plus:'<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="M8 3v10M3 8h10" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
  print:'<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"><path d="M4.5 6V2.5h7V6"/><rect x="2" y="6" width="12" height="5.5" rx="1.3"/><path d="M4.5 9.5h7v4h-7z" fill="#fff"/></svg>',
  msg:'<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"><path d="M2.5 3.5h11v7.5h-6.5l-3 2.5v-2.5h-1.5z"/><path d="M5 6.3h6M5 8.5h4" stroke-linecap="round"/></svg>',
  clock:'<svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true"><circle cx="8" cy="8" r="6.2" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M8 4.6V8l2.3 1.5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>'};
async function opRenderEvents(){
  const b=opEl('op-body');if(!evMonth)evMonth=opToday().slice(0,7);
  b.innerHTML='<div class="mr-note" style="padding:20px">Loading events…</div>';
  let L=[];try{const r=mrRange(evMonth);L=await sbFetch(`qas2_op_events?select=*&deleted_at=is.null&event_at=gte.${r.from}&event_at=lt.${opAdd(r.to,1)}&order=event_at.desc`)||[];evErr='';}
  catch(e){evErr=/qas2_op_events|PGRST|404|deleted_at/i.test(e.message)?'setup':e.message;}
  if(opPage!=='events')return;
  if(evErr==='setup'){b.innerHTML='<div class="mr-warn">The events log is not set up yet — run <b>qas2_events_setup.sql</b> in Supabase → SQL Editor, then refresh.</div>';return;}
  if(evErr){b.innerHTML='<div class="mr-warn">Could not load events: '+escapeHtml(evErr)+'</div>';return;}
  evMonthList=L;const ce=opCanEnter();const E=escapeHtml;
  const MS=L.filter(e=>e.kind==='Milestone'),EV=L.filter(e=>e.kind!=='Milestone');
  const F=EV.filter(e=>(!evFq||e.equipment===evFq)&&(!evFt||e.kind===evFt));const FM=MS.filter(e=>!evFq||e.equipment===evFq);
  const trips=EV.filter(e=>e.kind==='Trip').length;const starts=EV.reduce((n,e)=>n+(e.kind==='Start-up'||e.back_at?1:0),0);
  const down=EV.filter(e=>!['Start-up','Planned shutdown'].includes(e.kind)).reduce((s,e)=>s+(evDown(e)||0),0);const open=EV.filter(e=>e.kind!=='Start-up'&&e.status!=='Closed').length;
  const stillOut=EV.filter(e=>['Trip','Forced shutdown','Planned shutdown'].includes(e.kind)&&!e.back_at);
  const eqs=[...new Set(L.map(e=>e.equipment).filter(Boolean))];
  const stc=s=>/closed/i.test(s||'')?'ok':/root cause/i.test(s||'')?'on':'pend';
  const dayName=d=>new Date(d+'T12:00:00').toLocaleDateString('en-GB',{weekday:'long',day:'numeric',month:'long'});
  // group the events by day
  F.sort((a,b)=>new Date(b.event_at)-new Date(a.event_at));const days=[];F.forEach(e=>{const d=evDate(e.event_at);let g=days.find(x=>x.d===d);if(!g){g={d,L:[]};days.push(g);}g.L.push(e);});
  const card=e=>{const st=e.kind==='Start-up';const out=!st&&!e.back_at&&['Trip','Forced shutdown','Planned shutdown'].includes(e.kind);const dn=evDown(e);
    const back=e.back_at?(evDate(e.back_at)===evDate(e.event_at)?evTime(e.back_at):opDL(evDate(e.back_at))+' '+evTime(e.back_at)):'';
    const meta=[e.load_mw!=null?opFmt(e.load_mw,1)+' MW before':'',e.first_out?'First-out: '+e.first_out:''].filter(Boolean);
    return `<button type="button" class="evx ${evCls(e.kind)}" onclick="evEdit(${e.id})">
      <span class="evx-t"><b>${E(evTime(e.event_at))}</b>${st?'':out?'<small class="out">still out</small>':`<small>back ${E(back)}</small>`}</span>
      <span class="evx-m"><span class="evx-top"><span class="evx-k">${E(e.kind)}</span><b class="evx-u">${E(e.equipment||'Plant')}</b>${meta.length?`<span class="evx-meta">${E(meta.join(' · '))}</span>`:''}</span>
        <span class="evx-c">${E(e.cause||'—')}</span>${e.notes?`<span class="evx-n">${E(e.notes)}</span>`:''}</span>
      <span class="evx-s">${st?'<span class="evx-st ok">In service</span>':`<span class="evx-d${out?' out':''}">${EV_IC.clock} ${out?'Out of service':dn!=null?E(evDur(dn)):'—'}</span><span class="evx-st ${stc(e.status)}">${E(e.status||'Under investigation')}</span>`}</span></button>`;};
  const msItem=e=>`<button type="button" class="evm-i" onclick="evEdit(${e.id})"><span class="evm-dot">${EV_IC.ms}</span><span class="evm-b"><b>${E(e.cause||'Milestone')}</b><span>${E(e.equipment||'Plant')} · ${E(opDL(evDate(e.event_at)))} ${E(evTime(e.event_at))}</span>${e.notes?`<small>${E(e.notes)}</small>`:''}</span></button>`;
  const typeOpts=EV_TYPES.filter(([t])=>t!=='Milestone');
  b.innerHTML=`<div class="dl-bar co-bar"><h1>Events</h1><span class="dl-sub">Trips, shutdowns, start-ups and milestones</span>
      ${ce?`<div class="evx-act"><button class="dl-btn" type="button" onclick="wkOpen()">${EV_IC.msg} Weekly update</button><button class="dl-btn" type="button" onclick="evrOpen()">${EV_IC.print} Report</button><button class="dl-btn evx-msb" type="button" onclick="evEdit(null,{kind:'Milestone'})">${EV_IC.ms} Add milestone</button><button class="btn primary" type="button" onclick="evEdit(null)">${EV_IC.plus} Log trip / event</button></div>`:''}</div>
    <div class="dl-flt"><input type="month" value="${evMonth}" max="${opToday().slice(0,7)}" onchange="evMonth=this.value;opRenderEvents()" aria-label="Month">
      <select onchange="evFq=this.value;opRenderEvents()" aria-label="Equipment"><option value="">All equipment</option>${opLogEquip().map(e=>`<option value="${E(e.code)}"${evFq===e.code?' selected':''}>${E(e.code)}</option>`).join('')}${eqs.filter(c=>!opLogEquip().some(e=>e.code===c)).map(c=>`<option${evFq===c?' selected':''}>${E(c)}</option>`).join('')}</select>
      <select onchange="evFt=this.value;opRenderEvents()" aria-label="Type"><option value="">All types</option>${typeOpts.map(([t])=>`<option${evFt===t?' selected':''}>${t}</option>`).join('')}</select>${evFq||evFt?`<button type="button" class="dl-same" style="float:none" onclick="evFq='';evFt='';opRenderEvents()">Clear filters</button>`:''}</div>
    <div class="evx-kpi"><div class="${trips?'bad':''}"><span>Trips</span><b>${trips}</b></div><div><span>Starts</span><b>${starts}</b></div><div><span>Unplanned downtime</span><b>${down?evDur(down):'0'}</b></div><div class="${open?'warn':''}"><span>Open investigations</span><b>${open}</b></div><div class="ms"><span>Milestones</span><b>${MS.length}</b></div></div>
    ${opEv.some(evIsOpen)?`<div class="rts-wrap"><div class="rts-h">Out of service — confirm the return to service<small>the time you save here goes to the Daily, Weekly and Monthly reports</small></div><div data-rts><div class="mr-note">Looking for the start-up time…</div></div></div>`:''}
    <div class="evx-grid"><section><div class="evx-h"><h3>Trips &amp; events</h3><span>${F.length} in ${E(mrMonthLabel(evMonth,true))}</span></div>
      ${days.length?days.map(g=>`<div class="evx-day"><div class="evx-dh">${E(dayName(g.d))}<span>${g.L.length} event${g.L.length>1?'s':''}</span></div>${g.L.map(card).join('')}</div>`).join('')
        :`<div class="evx-empty">No ${evFt?E(evFt.toLowerCase())+' ':''}events logged for ${E(mrMonthLabel(evMonth,true))}${evFq?' on '+E(evFq):''}.</div>`}</section>
      <aside><div class="evx-h"><h3>Milestones</h3><span>${FM.length}</span></div>${FM.length?`<div class="evm">${FM.slice().sort((a,b)=>new Date(a.event_at)-new Date(b.event_at)).map(msItem).join('')}</div>`:`<div class="evx-empty">No milestones in ${E(mrMonthLabel(evMonth,true))}.${ce?`<br><button type="button" class="btn sm evx-msb" style="margin-top:8px" onclick="evEdit(null,{kind:'Milestone'})">${EV_IC.ms} Add milestone</button>`:''}</div>`}</aside></div>`;
  if(opEv.some(evIsOpen))evRtsFill();
  if(evOpenId){const i=evOpenId;evOpenId=null;evEdit(i);}}
// ── form
function evClose(){opEl('ev-bg').classList.remove('show');evPending=[];}
function evEdit(id,preset){
  const e=id?((evMonthList||[]).find(x=>x.id===id)||opEv.find(x=>x.id===id)):null;const ce=opCanEnter();if(!e&&!ce)return;
  const p=preset||{};const now=evLocal(new Date().toISOString());const kind=e?e.kind:(p.kind||'Trip');evPending=[];
  const eqOpts=opLogEquip().concat(opEq.filter(x=>!opLogEquip().includes(x)));
  opEl('ev-title').textContent=e?`${e.kind} — ${e.equipment||'Plant'}`:kind==='Milestone'?'Add a milestone':'Log an event';
  opEl('ev-body').innerHTML=`<div class="ev-f">
    <label>Equipment / area<input id="ev-q" list="ev-ql" value="${escapeHtml((e?e.equipment:p.equipment)||'')}" placeholder="e.g. GT11 — empty = whole plant" autocomplete="off"><datalist id="ev-ql">${eqOpts.map(x=>`<option value="${escapeHtml(x.code)}">${escapeHtml(x.name||'')}</option>`).join('')}<option value="380 kV switchyard"></option><option value="GSUT11"></option><option value="GSUT12"></option><option value="GSUT13"></option><option value="HRSG11"></option><option value="HRSG12"></option><option value="HRSG13"></option></datalist></label>
    <label>Type<select id="ev-k" onchange="evKind()">${EV_TYPES.map(([t])=>`<option${t===kind?' selected':''}>${t}</option>`).join('')}</select></label>
    <label><span id="ev-al">Time of trip</span><input type="datetime-local" id="ev-a" value="${e?evLocal(e.event_at):p.at||now}" max="${now}"></label>
    <label class="ev-nst">Load before (MW)<input id="ev-l" inputmode="decimal" value="${e&&e.load_mw!=null?e.load_mw:''}" placeholder="optional"></label>
    <div class="ev-w ev-msc" id="ev-msc">${EV_MILESTONES.map(m=>`<button type="button" onclick="opEl('ev-c').value='${m}';opEl('ev-c').focus()">${m}</button>`).join('')}</div>
    <label class="ev-w"><span id="ev-cl">Cause / reason</span><textarea id="ev-c" rows="2" placeholder="e.g. High exhaust temperature spread — protection trip">${escapeHtml(e?e.cause||'':'')}</textarea></label>
    <label class="ev-w ev-nst">First-out alarm / protection<input id="ev-fo" value="${escapeHtml(e?e.first_out||'':'')}" placeholder="optional — as shown on the DCS"></label>
    <label class="ev-nst">Start-up / back in service<input type="datetime-local" id="ev-b" value="${e?evLocal(e.back_at):''}" max="${now}"><small>leave empty while the unit is still out</small></label>
    <label class="ev-nst">Status<select id="ev-s">${EV_STATUS.map(s=>`<option${(e?e.status:'Under investigation')===s?' selected':''}>${s}</option>`).join('')}</select></label>
    <label class="ev-w">Actions taken / notes<textarea id="ev-n" rows="3" placeholder="Checks done, findings, who was informed, permit / work order…">${escapeHtml(e?e.notes||'':'')}</textarea></label>
    <div class="ev-w"><div class="ev-ph" id="ev-ph"></div>${ce?'<label class="btn sm" style="cursor:pointer">📷 Add photos<input type="file" accept="image/*" multiple hidden onchange="evPhotos(this)"></label>':''}</div>
    <div class="ev-w ev-down" id="ev-dn"></div>
    ${e?`<div class="ev-w mr-note">Logged by ${escapeHtml(e.created_by||'—')} · ${escapeHtml(evWhen(e.created_at))}${e.updated_by&&e.updated_at&&e.updated_at!==e.created_at?' · edited by '+escapeHtml(e.updated_by)+' '+escapeHtml(evWhen(e.updated_at)):''}</div>`:''}</div>`;
  opEl('ev-foot').innerHTML=`${e&&isSupervisor()?`<button class="btn is-delb" type="button" onclick="evDelete(${e.id},this)">🗑 Delete</button>`:''}${e?`<button class="btn" type="button" onclick="evPrintOne(${e.id})" style="display:inline-flex;align-items:center;gap:6px">${EV_IC.print} Print</button>`:''}<span style="flex:1"></span><button class="btn" type="button" onclick="evClose()">Cancel</button>${ce?`<button class="btn primary" type="button" onclick="evSave(${e?e.id:'null'},this)">${e?'Save changes':'Save event'}</button>`:''}`;
  opEl('ev-bg').dataset.ph=JSON.stringify(e&&e.photos||[]);evShowPh();evKind();
  ['ev-a','ev-b'].forEach(i=>opEl(i).addEventListener('change',evKind));opEl('ev-bg').classList.add('show');setTimeout(()=>opEl(e?'ev-n':'ev-c').focus(),60);}
function evKind(){const k=opEl('ev-k').value;const ms=k==='Milestone';const st=k==='Start-up'||ms;opEl('ev-body').querySelectorAll('.ev-nst').forEach(x=>x.style.display=st?'none':'');opEl('ev-msc').style.display=ms?'':'none';
  opEl('ev-al').textContent=ms?'Date and time achieved':k==='Start-up'?'Start-up time (synchronised)':k==='Trip'?'Time of trip':'Time of '+k.toLowerCase();opEl('ev-cl').textContent=ms?'Milestone (pick one above or type)':k==='Start-up'?'Reason / remarks':'Cause / reason';
  opEl('ev-c').placeholder=ms?'e.g. First synchronization of GT11 to the grid':'e.g. High exhaust temperature spread — protection trip';
  const a=opEl('ev-a').value,b=opEl('ev-b').value;const dn=opEl('ev-dn');if(st||!a){dn.innerHTML='';return;}
  if(!b){dn.innerHTML='<span class="op-bad">Still out of service</span> — add the start-up time when the unit is back.';return;}
  const h=(new Date(b)-new Date(a))/36e5;dn.innerHTML=h<0?'<span class="op-bad">The start-up time is before the event time.</span>':`Downtime: <b>${evDur(h)}</b>`;}
function evShowPh(){const L=JSON.parse(opEl('ev-bg').dataset.ph||'[]');const all=L.concat(evPending);const b=opEl('ev-ph');if(!b)return;
  b.innerHTML=all.map((u,i)=>`<span class="ev-pt"><img src="${/^sbs:/.test(u)?'':escapeHtml(u)}" data-ref="${escapeHtml(u)}" alt="photo ${i+1}">${opCanEnter()?`<button type="button" onclick="evRmPh(${i})" aria-label="Remove">×</button>`:''}</span>`).join('');
  b.querySelectorAll('img[data-ref^="sbs:"]').forEach(async im=>{try{im.src=await sbFileUrl(im.dataset.ref);}catch(e){}});}
async function evPhotos(inp){const fs=[...inp.files].slice(0,8);inp.value='';for(const f of fs){try{evPending.push(await compressImage(f));}catch(e){}}evShowPh();}
function evRmPh(i){const L=JSON.parse(opEl('ev-bg').dataset.ph||'[]');if(i<L.length){L.splice(i,1);opEl('ev-bg').dataset.ph=JSON.stringify(L);}else evPending.splice(i-L.length,1);evShowPh();}
async function evSave(id,btn){const v=i=>opEl(i).value.trim();const kind=v('ev-k');const ms=kind==='Milestone';const st=kind==='Start-up'||ms;
  const at=v('ev-a'),back=st?'':v('ev-b');if(!at){showToast('Enter the date and time of the event.','error');return;}
  if((!st||ms)&&!v('ev-c')){showToast(ms?'Write the milestone (e.g. First synchronization).':'Write the cause (or "under investigation").','error');opEl('ev-c').focus();return;}
  if(back&&new Date(back)<new Date(at)){showToast('The start-up time is before the event time.','error');return;}
  const iso=x=>x?new Date(x).toISOString():null;const old=id?((evMonthList||[]).find(x=>x.id===id)||opEv.find(x=>x.id===id)):null;
  const o={equipment:v('ev-q')||null,kind,event_at:iso(at),back_at:iso(back),load_mw:st?null:opNum(v('ev-l')),cause:v('ev-c')||null,first_out:st?null:v('ev-fo')||null,status:st?'Closed':v('ev-s'),notes:v('ev-n')||null,updated_by:currentUser?.name||'',updated_at:new Date().toISOString()};
  btn.disabled=true;btn.textContent='Saving…';
  try{let ph=JSON.parse(opEl('ev-bg').dataset.ph||'[]');if(evPending.length)ph=ph.concat(await sbStoreList(evPending,'events'));o.photos=ph;
    if(id)await sbFetch('qas2_op_events?id=eq.'+id,'PATCH',o);else{o.created_by=currentUser?.name||'';await sbFetch('qas2_op_events','POST',o);}
    const pairs=[[evDate(o.event_at),o.equipment],[evDate(o.back_at),o.equipment]];if(old)pairs.push([evDate(old.event_at),old.equipment],[evDate(old.back_at),old.equipment]);
    await evSyncCounters(pairs.filter(x=>x[0]&&x[1]));evPending=[];evClose();showToast(id?'Event updated ✓':'Event logged ✓ — starts & trips updated');
    await evLoadRecent();if(getActiveTabState()==='dailyreport')drMsRender();else if(opPage==='events')opRenderEvents();else opDraw();}
  catch(e){btn.disabled=false;btn.textContent=id?'Save changes':'Save event';showToast(/qas2_op_events|404/i.test(e.message)?'Run qas2_events_setup.sql in Supabase first.':'Could not save: '+e.message,'error');}}
async function evDelete(id,btn){const e=(evMonthList||[]).find(x=>x.id===id)||opEv.find(x=>x.id===id);if(!e||!confirm(`Delete this ${e.kind.toLowerCase()} of ${e.equipment||'the plant'} (${evWhen(e.event_at)})?\n\nIt is hidden from the site and the reports, but kept in the database.`))return;
  btn.disabled=true;try{await sbFetch('qas2_op_events?id=eq.'+id,'PATCH',{deleted_at:new Date().toISOString(),deleted_by:currentUser?.name||''});await evSyncCounters([[evDate(e.event_at),e.equipment],[evDate(e.back_at),e.equipment]].filter(x=>x[0]&&x[1]));
    evClose();showToast('Event deleted');await evLoadRecent();if(getActiveTabState()==='dailyreport')drMsRender();else if(opPage==='events')opRenderEvents();else opDraw();}catch(er){btn.disabled=false;showToast('Could not delete: '+er.message,'error');}}
// Daily Report: trips & events as coloured cards with a 24-hour out-of-service bar
const EV_PCOL={Trip:['#B91C1C','#FEF2F2','#FECACA'],'Forced shutdown':['#C2410C','#FFF7ED','#FED7AA'],'Planned shutdown':['#3730A3','#EEF2FF','#C7D2FE'],'Start-up':['#15803D','#F0FDF4','#BBF7D0'],Runback:['#B45309','#FFFBEB','#FDE68A'],'Load rejection':['#B45309','#FFFBEB','#FDE68A'],Other:['#475569','#F8FAFC','#E2E8F0']};
function evPrintCards(EL,one,E){const col=k=>EV_PCOL[k]||EV_PCOL.Other;const wd=x=>new Date(evDate(x)+'T12:00:00').toLocaleDateString('en-GB',{weekday:'short',day:'2-digit',month:'short'});
  const hr=x=>{const d=new Date(x);return d.getHours()+d.getMinutes()/60;};
  const stc=s=>/closed/i.test(s||'')?['#166534','#DCFCE7']:/root cause/i.test(s||'')?['#1E40AF','#DBEAFE']:['#92400E','#FEF3C7'];
  const css=`<style>.evc{display:flex;flex-direction:column;gap:9px;margin-top:4px}.evc-i{border:1px solid var(--line,#DCE3EC);border-left:5px solid var(--c);border-radius:8px;background:#fff;break-inside:avoid;overflow:hidden;-webkit-print-color-adjust:exact;print-color-adjust:exact}
.evc-h{display:flex;align-items:center;gap:8px;flex-wrap:wrap;padding:8px 12px;background:var(--bg);border-bottom:1px solid var(--bd)}.evc-t{background:var(--c);color:#fff;font-size:9.5px;font-weight:800;letter-spacing:.06em;text-transform:uppercase;border-radius:4px;padding:3px 8px}.evc-u{font-size:13px;font-weight:800;color:#0F172A}.evc-w{font-size:11px;color:#334155;font-variant-numeric:tabular-nums}.evc-w b{color:#0F172A}.evc-ar{color:#94A3B8}
.evc-d{margin-left:auto;font-size:10.5px;font-weight:800;border-radius:999px;padding:3px 10px;background:#fff;color:var(--c);border:1px solid var(--bd);white-space:nowrap}.evc-d.out{background:#B91C1C;color:#fff;border-color:#B91C1C}
.evc-b{padding:8px 12px 10px;display:grid;grid-template-columns:1fr auto;gap:6px 16px}.evc-cause{font-size:12px;color:#0F172A;line-height:1.45}.evc-cause b{display:block;font-size:9px;letter-spacing:.07em;text-transform:uppercase;color:var(--mute,#6B7280);margin-bottom:1px}
.evc-m{display:flex;flex-direction:column;gap:4px;align-items:flex-end;min-width:120px}.evc-chip{font-size:9.5px;border-radius:4px;padding:2px 7px;white-space:nowrap;font-weight:700}.evc-fo{background:#0F172A;color:#fff;font-family:Consolas,monospace;font-weight:600;letter-spacing:.02em}.evc-ld{background:#F1F5F9;color:#334155}
.evc-n{grid-column:1/-1;background:#F8FAFC;border:1px solid #EEF2F7;border-radius:6px;padding:6px 9px;font-size:11px;color:#334155;line-height:1.45}.evc-n b{font-size:9px;letter-spacing:.07em;text-transform:uppercase;color:var(--mute,#6B7280);margin-right:6px}
.evc-bar{grid-column:1/-1;position:relative;height:16px;margin-top:2px}.evc-bar .ax{position:absolute;left:0;right:0;top:7px;height:3px;background:#E2E8F0;border-radius:2px}.evc-bar .sp{position:absolute;top:4px;height:9px;border-radius:5px;background:var(--c);opacity:.85}.evc-bar .tk{position:absolute;top:-1px;font-size:7.5px;color:#94A3B8;transform:translateX(-50%)}.evc-bar .pt{position:absolute;top:2px;width:13px;height:13px;border-radius:50%;background:var(--c);border:2px solid #fff;box-shadow:0 0 0 1px var(--c);transform:translateX(-50%)}</style>`;
  const card=e=>{const [c,bg,bd]=col(e.kind);const st=e.kind==='Start-up',out=!st&&!e.back_at&&['Trip','Forced shutdown','Planned shutdown'].includes(e.kind);const dn=evDown(e);
    const t0=(one?'':wd(e.event_at)+' ')+evTime(e.event_at);const t1=e.back_at?((one&&evDate(e.back_at)===evDate(e.event_at))?'':wd(e.back_at)+' ')+evTime(e.back_at):'';
    // 24 h bar for the day of the event
    let bar='';if(!st&&evDate(e.event_at)){const a=hr(e.event_at);const sameDay=e.back_at&&evDate(e.back_at)===evDate(e.event_at);const b=sameDay?hr(e.back_at):24;const L=a/24*100,W=Math.max(1.2,(b-a)/24*100);
      bar=`<div class="evc-bar"><div class="ax"></div>${[0,6,12,18,24].map(h=>`<span class="tk" style="left:${h/24*100}%;top:${h===0||h===24?'-1px':'-1px'}">${String(h).padStart(2,'0')}</span>`).join('')}<div class="sp" style="left:${L}%;width:${W}%"></div></div>`;}
    else if(st){bar=`<div class="evc-bar"><div class="ax"></div>${[0,6,12,18,24].map(h=>`<span class="tk" style="left:${h/24*100}%">${String(h).padStart(2,'0')}</span>`).join('')}<div class="pt" style="left:${hr(e.event_at)/24*100}%"></div></div>`;}
    const [sc,sb]=stc(e.status);
    return `<div class="evc-i" style="--c:${c};--bg:${bg};--bd:${bd}"><div class="evc-h"><span class="evc-t">${E(e.kind)}</span><span class="evc-u">${E(e.equipment||'Plant')}</span>
        <span class="evc-w"><b>${E(t0)}</b>${st?'':` <span class="evc-ar">→</span> ${e.back_at?'back <b>'+E(t1)+'</b>':'<b style="color:#B91C1C">still out of service</b>'}`}</span>
        ${st?'':`<span class="evc-d${out?' out':''}">${out?'OUT':dn!=null?'⏱ '+E(evDur(dn)):'—'}</span>`}</div>
      <div class="evc-b"><div class="evc-cause"><b>${st?'Remarks':'Cause'}</b>${E(e.cause||'—')}</div>
        <div class="evc-m">${e.first_out?`<span class="evc-chip evc-fo">⚑ ${E(e.first_out)}</span>`:''}${e.load_mw!=null?`<span class="evc-chip evc-ld">${E(opFmt(e.load_mw,1))} MW before</span>`:''}${!st&&e.status?`<span class="evc-chip" style="background:${sb};color:${sc}">${E(e.status)}</span>`:''}</div>
        ${e.notes?`<div class="evc-n"><b>Actions / notes</b>${E(e.notes)}</div>`:''}${bar}</div></div>`;};
  return css+`<div class="evc">${EL.map(card).join('')}</div>`;}
// ══ WEEKLY UPDATE — short WhatsApp message: titles + status, sent Sunday morning
const WK_SECS=[['su','Start-up / Shutdown',1],['tr','Trips',1],['cc','Chemical Cleaning',0],['pr','Preservation',0],['te','Testing',0],['ms','Milestones',1],['ot','Other Major Activities',0]];
const WK_ST=[['Completed','✅'],['Ongoing','🔄'],['Pending','⏳'],['On hold','⛔']];
const WK_COL={Completed:'#15803D',Ongoing:'#1D4ED8',Pending:'#B45309','On hold':'#B91C1C'};
const WK_KW={cc:/chem(ical)?\.?\s*clea?n+(ing)?|acid\s*(clean|circulat|wash|stage|inject|dosing)|pickling|passivat|alkaline\s*(clean|boil|stage)|degreas|citric|\bedta\b|neutrali[sz]|boil-?\s*out/i,pr:/preserv|lay-?up|n2\s*capping|nitrogen\s*(capping|blanket)|vci\b|dehumidif/i,te:/\btest(s|ing)?\b|loop\s*check|commissioning\s*check|\bfat\b|\bsat\b|function\s*check|interlock\s*check/i};
// wkRows: {sec,title,st,note,auto,key,hidden}. Manual rows are kept week to week (weekly_items); changes to automatic rows are kept by event (weekly_auto).
let wkDrInfo='',wkRows=[],wkSug=[],wkEv=[],wkAutoOv={},wkLead='',wkLeadEdited=false,wkSaveT=null,wkShowNA=true;
function wkStMap(s){s=String(s||'');return /complet/i.test(s)?'Completed':/progress|ongoing/i.test(s)?'Ongoing':/hold/i.test(s)?'On hold':'Pending';}
function wkShort(e){const c=String(e.cause||'').replace(/\s+/g,' ').trim();const m=c.match(/due to (?:the )?(?:operation of (?:the )?)?([^.;,]+)/i);let t=m?m[1]:(e.first_out||c);
  t=t.trim().replace(/\.$/,'').replace(/^(the\s+)?(unit\s+)?(trip(ped)?|shut\s*down)\s+(by|due to|on|from)\s+(the\s+)?/i,'');t=t.length>70?t.slice(0,68).replace(/\s\S*$/,''):t;return t.charAt(0).toUpperCase()+t.slice(1);}
// daily-report wording → short, plain report wording (no "Today, attended …", no cut-off "…")
function wkClean(t,max){max=max||95;let x=String(t||'').replace(/\s+/g,' ').trim().replace(/^[•\-*▪●]\s*/,'');const pf=x.match(/^([^–:]{2,45}?)\s+[–-]\s+(.{15,})$/);if(pf)x=pf[2];
  for(let i=0;i<4;i++)x=x.replace(/^(today|yesterday|tonight)('s)?\s*,?\s*/i,'').replace(/^(we|i|the team|team|engineers?)\s+(have\s+|has\s+)?/i,'').replace(/^(was|were|is|are|been)\s+/i,'').replace(/^(involved|engaged)\s+(in\s+)?/i,'')
    .replace(/^(attend(ed|ing|s)?|witness(ed|ing)?|participat(ed|ing)\s+in|carr(ied|ying)\s+out|perform(ed|ing|s)?|conduct(ed|ing)?|support(ed|ing)?|follow(ed|ing)\s+up(\s+on)?|joined|did|done)\s+(on\s+|with\s+|in\s+)?(the\s+)?/i,'');
  x=x.replace(/\.{2,}|…/g,'').trim();x=x.split(/(?<=[a-z0-9)\]])\.\s+(?=[A-Z])/)[0].replace(/[.;,:\s]+$/,'');
  if(x.length>max){const c=x.slice(0,max);const k=Math.max(c.lastIndexOf(','),c.lastIndexOf(';'),c.lastIndexOf(' – '),c.lastIndexOf(' - '),c.lastIndexOf(' ('));x=k>max*0.5?c.slice(0,k):c.replace(/\s+\S*$/,'');}
  for(let i=0;i<3;i++)x=x.replace(/\s+(for|with|and|of|to|the|in|on|at|by|following|after|a|an|from)$/i,'').replace(/[,;:\s–-]+$/,'');
  x=x.replace(/\bnumber\s+(one|two|three|four|five|\d+)\b/gi,(m,n)=>'No. '+({one:1,two:2,three:3,four:4,five:5}[n.toLowerCase()]||n)).replace(/\bswitch\s+gear\b/gi,'switchgear');
  return x.charAt(0).toUpperCase()+x.slice(1);}
function wkDD(ts){const d=new Date(evDate(ts)+'T12:00:00');return d.getDate()+' '+d.toLocaleString('en-GB',{month:'short'});}
// unit key: GTG11 / GT 11 / GT-11 → GT11, STG21 → ST21
function wkNorm(t){return String(t||'').replace(/\bgas\s*turbine\s*(?:no\.?\s*|#\s*)?(\d{1,2})\b/gi,'GT$1').replace(/\bsteam\s*turbine\s*(?:no\.?\s*|#\s*)?(\d{1,2})\b/gi,'ST$1').replace(/\b(GTG?|STG?|HRSG|BSDG|EDG|DG)\s*(?:no\.?\s*|#\s*|-\s*|_\s*)(\d{1,2})\b/gi,'$1$2');}
function wkUnit(t){const m=wkNorm(t).match(/\b(GTG?|STG?|HRSG|BSDG|EDG|DG)\s*-?\s*(\d{1,2})\b/i);if(!m)return '';const p=m[1].toUpperCase().replace(/^GTG$/,'GT').replace(/^STG$/,'ST');return p+m[2];}
// start / synchronization times for a unit, read from free text (event notes, daily reports)
function wkSyncFrom(text,unit,loose){if(!text||!unit)return null;const ure=new RegExp('\\b'+unit.replace(/(\d+)$/,'G?\\s*$1')+'\\b','i');let out=null;
  wkNorm(text).split(/(?<=[.;])\s+|\n|•|▪|●/).forEach(sn=>{if(out||(!loose&&!ure.test(sn))||!/synchroni[sz]|\bsync|start|fired|roll|back in service|re-?energi[sz]|\bon\s*grid|load(ed)?\b/i.test(sn))return;
    const re=/\b(?:([01]?\d|2[0-3])[:.]([0-5]\d)|([01]\d|2[0-3])([0-5]\d)\s*(?:hrs?|h)\b)/gi;let m,r={};while((m=re.exec(sn))){const hm=(m[1]||m[3]).padStart(2,'0')+':'+(m[2]||m[4]);const pre=sn.slice(Math.max(0,m.index-45),m.index).toLowerCase();
      if(/synchroni[sz]|sync|grid|breaker/.test(pre.slice(-30)))r.sync=r.sync||hm;else if(/start|fired|roll|ignit|light/.test(pre))r.start=r.start||hm;else if(/back in service|load/.test(pre))r.sync=r.sync||hm;else if(!r.start)r.start=hm;}
    if(r.sync||r.start)out=r;});return out;}
// "Back in service" remark for a trip / shutdown: events log first (back_at, a later Start-up event, notes), then the daily reports
function wkBack(e,evs,dr){const u=wkUnit(e.equipment)||wkUnit(e.cause);const d0=evDate(e.event_at),t0=evTime(e.event_at);const fmt=(d,r,src)=>{const p=[];if(r.start)p.push('started '+r.start);if(r.sync)p.push('synchronized '+r.sync);return {txt:'Back in service – '+p.join(', ')+' ('+wkDD(d+'T12:00:00')+')',d,r,src:src||''};};
  if(e.back_at){const r={sync:evTime(e.back_at)};if(e.start_at)r.start=evTime(e.start_at);else{const n=wkSyncFrom(e.notes,u,true);if(n&&n.start&&n.start<=r.sync)r.start=n.start;}return fmt(evDate(e.back_at),r,'events log');}
  if(u){const su=evs.filter(x=>x.kind==='Start-up'&&x.id!==e.id&&wkUnit(x.equipment)===u&&x.event_at>e.event_at).sort((a,b)=>a.event_at<b.event_at?-1:1)[0];if(su)return fmt(evDate(su.event_at),{sync:evTime(su.event_at)},'start-up logged in Events');
    for(const x of evs.filter(x=>x.id!==e.id&&x.event_at>e.event_at&&wkUnit(x.equipment)===u)){const f=wkSyncFrom([x.cause,x.notes].filter(Boolean).join('. '),u,true);if(f)return fmt(evDate(x.event_at),f,'events log');}}
  const n=wkSyncFrom(e.notes,u);if(n&&(!n.start||n.start>t0||n.sync))return fmt(d0,n,'event notes');
  const ok=(d,f)=>f&&!(d===d0&&(f.sync||f.start)<=t0);
  for(const r of (dr||[]).filter(r=>r.report_date>=d0)){const its=Array.isArray(r.items)?r.items:[];
    for(const x of its){const f=wkSyncFrom(x.act,u,wkUnit(x.sys)===u)||wkSyncFrom((x.sys||'')+': '+(x.act||''),u);if(ok(r.report_date,f))return fmt(r.report_date,f,'daily report of '+wkDD(r.report_date+'T12:00:00'));}
    const f=wkSyncFrom([r.content,r.achievements,r.issues].filter(Boolean).join('\n'),u,!its.length&&wkUnit(r.system_worked)===u);if(ok(r.report_date,f))return fmt(r.report_date,f,'daily report of '+wkDD(r.report_date+'T12:00:00'));}
  return null;}
// daily reports for a period — with the activity table where the database has it, otherwise from the report text
async function wkDrFetch(q){const base='report_date,content,system_worked,achievements,issues';
  if(drHasItems!==false){try{return (await sbFetch(`qas2_daily_reports?select=${base},items&${q}&order=report_date.asc&limit=5000`))||[];}catch(e){if(!/items/i.test(e.message))throw e;drHasItems=false;}}
  return (await sbFetch(`qas2_daily_reports?select=${base}&${q}&order=report_date.asc&limit=5000`))||[];}
function wkRef(b){const d=new Date(b+'T12:00:00');const j=new Date(d.getFullYear(),0,1);const wk=Math.ceil(((d-j)/864e5+j.getDay()+1)/7);return {wk,ref:`WK-${b.slice(0,4)}-${String(wk).padStart(2,'0')}`};}
async function wkOpen(){const t=opToday();opEl('wk-a').value=opAdd(t,-6);opEl('wk-b').value=t;try{wkShowNA=localStorage.getItem('qas2_wk_na')!=='0';}catch(e){}const c=opEl('wk-na');if(c)c.checked=wkShowNA;opEl('wk-bg').classList.add('show');await wkLoad();}
function wkWeek(n){const t=opToday();const b=opAdd(t,-7*n);opEl('wk-a').value=opAdd(b,-6);opEl('wk-b').value=b;wkLoad();}
async function wkLoad(){const a=opEl('wk-a').value,b=opEl('wk-b').value;const box=opEl('wk-rows');box.innerHTML='<div class="mr-note">Collecting the week…</div>';
  let ev=[],dr=[];try{ev=(await sbFetch(`qas2_op_events?select=*&deleted_at=is.null&or=(and(event_at.gte.${a},event_at.lt.${opAdd(b,1)}),and(back_at.gte.${a},back_at.lt.${opAdd(b,1)}))&order=event_at.asc`))||[];}catch(e){}
  wkEv=ev;
  let drErr='';dr=await wkDrFetch(`report_date=gte.${a}&report_date=lte.${b}`).catch(e=>{drErr=e.message;return [];});
  let saved=[];wkAutoOv={};try{const st=(await sbFetch('qas2_op_settings?select=key,value&key=in.(weekly_items,weekly_auto)'))||[];st.forEach(x=>{if(x.key==='weekly_items'&&Array.isArray(x.value))saved=x.value;if(x.key==='weekly_auto'&&x.value&&typeof x.value==='object')wkAutoOv=x.value;});}catch(e){}
  const inR=x=>x&&evDate(x)>=a&&evDate(x)<=b;const auto=[];
  const ovr=r=>{r.auto=1;r.base={title:r.title,st:r.st,note:r.note};const o=wkAutoOv[r.key];if(o&&o.v===2){['title','st','note'].forEach(f=>{if(o[f]!=null)r[f]=o[f];});r.hidden=!!o.hidden;}auto.push(r);};const backs=[];
  ev.forEach(e=>{const u=e.equipment||'Plant';let r=null,bk=null;
    const at=x=>wkDD(x)+', '+evTime(x);
    if(e.kind==='Start-up'&&inR(e.event_at))r={sec:'su',title:`${u} start-up – synchronized ${at(e.event_at)}`,st:'Completed',note:''};
    else if(/shutdown/i.test(e.kind)&&inR(e.event_at)){bk=wkBack(e,ev,dr);r={sec:'su',title:`${u} ${e.kind.toLowerCase()}${e.cause?' – '+wkShort(e):''} – ${at(e.event_at)}`,st:bk?'Completed':'Ongoing',note:bk?'':'Out of service'};}
    else if(['Trip','Runback','Load rejection'].includes(e.kind)&&inR(e.event_at)){bk=e.kind==='Trip'?wkBack(e,ev,dr):null;r={sec:'tr',title:`${u} ${e.kind.toLowerCase()} – ${wkShort(e)||'Cause under investigation'} – ${at(e.event_at)}`,st:bk||e.kind!=='Trip'?'Completed':'Ongoing',note:e.kind==='Trip'?(bk&&bk.r.sync?`Back in service ${wkDD(bk.d+'T12:00:00')}, ${bk.r.sync}`:bk?'Back in service':'Out of service'):''};}
    else if(e.kind==='Milestone'&&inR(e.event_at))r={sec:'ms',title:`${u} – ${e.cause||'milestone'} (${wkDD(e.event_at)})`,st:'Completed',note:''};
    if(r){r.key='ev'+e.id;r.t=e.event_at;ovr(r);}
    if(bk&&bk.d>=a&&bk.d<=b){backs.push({u:wkUnit(e.equipment),d:bk.d});
      ovr({sec:'su',title:`${u} start-up after ${e.kind==='Trip'?'trip':e.kind.toLowerCase()} – synchronized ${wkDD(bk.d+'T12:00:00')}${bk.r.sync?', '+bk.r.sync:''}`,st:'Completed',note:'',key:'su'+e.id,t:bk.r.sync?new Date(bk.d+'T'+bk.r.sync).toISOString():bk.d});}});
  {const su=auto.filter(r=>r.sec==='su').sort((x,y)=>new Date(x.t)-new Date(y.t));const rest=auto.filter(r=>r.sec!=='su');auto.length=0;auto.push(...su,...rest);}
  // a start-up logged on its own for the same unit and day is the same start-up — keep one line
  for(let i=auto.length-1;i>=0;i--){const r=auto[i];if(r.sec==='su'&&/^ev/.test(r.key)){const e=ev.find(x=>'ev'+x.id===r.key);if(e&&e.kind==='Start-up'&&backs.some(k=>k.u&&k.u===wkUnit(e.equipment)&&k.d===evDate(e.event_at)))auto.splice(i,1);}}
  // chemical cleaning / preservation / testing from the daily reports of the chosen period: one line per unit, latest wording and status
  const SECN={cc:'chemical cleaning',pr:'preservation',te:'testing'};const grp=new Map();
  dr.forEach(r=>{const its=drShowItems(r)||[];const ach=String(r.achievements||'').split(/\n+|•/).map(t=>t.trim()).filter(t=>t&&!/^(none|nil|n\/?a|no\b|-|–)/i.test(t)).map(act=>({sys:r.system_worked||'',act,st:'Completed'}));
    const got=new Set();its.map(x=>({...x,it:1})).concat(ach).forEach(x=>{const act=String(x.act||'').replace(/\s+/g,' ').trim();if(!act)return;const sys=String(x.sys||'').trim();const sec=['cc','pr','te'].find(k=>WK_KW[k].test(sys+' '+act));if(!sec)return;if(!x.it&&got.has(sec))return;got.add(sec);
      const u=wkUnit(act)||wkUnit(sys);const k=sec+'|'+(u||act.toLowerCase().slice(0,40));const g=grp.get(k)||{sec,u,n:0,st:''};g.n++;g.last=r.report_date;g.act=act;g.st=x.st?wkStMap(x.st):/\b(complet\w*|done|finished|accomplished)\b/i.test(act)?'Completed':/\bon\s*hold|suspend|stopp?ed\b/i.test(act)?'On hold':/\b(pending|awaiting|waiting)\b/i.test(act)?'Pending':'Ongoing';grp.set(k,g);});});
  const cut=(t,n)=>t.length>n?t.slice(0,n-2).replace(/\s\S*$/,'')+'…':t;
  grp.forEach((g,k)=>{if(saved.some(v=>v.sec===g.sec&&((g.u&&wkUnit(v.title)===g.u)||v.title.toLowerCase()===g.act.toLowerCase())))return;
    const title=g.u?`${g.u} ${SECN[g.sec]}`:wkClean(g.act,100);const note=g.u?wkClean(g.act,90):'';
    const r={sec:g.sec,title,st:g.st||'Ongoing',note,auto:1,key:'dr:'+k};r.base={title:r.title,st:r.st,note:r.note};const o=wkAutoOv[r.key];if(o&&o.v===2){['title','st','note'].forEach(f=>{if(o[f]!=null)r[f]=o[f];});r.hidden=!!o.hidden;}auto.push(r);});
  wkSug=[];wkDrInfo=`${dr.length} daily report${dr.length===1?'':'s'} read (${a} → ${b})`+(drErr?' — could not read: '+drErr:'');
  wkRows=auto.concat(saved.map(x=>({sec:x.sec,title:x.title,st:x.st||'Ongoing',note:x.note||''})));
  wkLeadEdited=false;try{const L=JSON.parse(localStorage.getItem('qas2_wk_lead')||'null');if(L&&L.a===a&&L.b===b&&L.t){wkLead=L.t;wkLeadEdited=true;}}catch(e){}
  wkDraw();wkSaved('');}
// automatic opening paragraph: the numbers, then the key points
function wkAutoLead(){const R=wkRows.filter(r=>!r.hidden&&r.title.trim());const N=R.length;const cnt=s=>R.filter(r=>r.st===s).length;const parts=[];
  [['Completed','were completed','was completed'],['Ongoing','are ongoing','is ongoing'],['Pending','are pending','is pending'],['On hold','are on hold','is on hold']].forEach(([s,p1,p0])=>{const c=cnt(s);if(c)parts.push(`${c} ${c===1?p0:p1}`);});
  const lst=x=>x.length>1?x.slice(0,-1).join(', ')+' and '+x[x.length-1]:x[0]||'';
  const ms=R.filter(r=>r.sec==='ms').map(r=>r.title.trim()),tr=R.filter(r=>r.sec==='tr').length,oos=R.filter(r=>/out of service/i.test(r.note||'')).map(r=>r.title.split(/\s+/)[0]);
  const kp=[];if(ms.length)kp.push((ms.length===1?'Milestone achieved: ':'Milestones achieved: ')+ms.join('; '));kp.push(tr?`${tr} trip${tr>1?'s':''} recorded`:'No trips recorded');if(oos.length)kp.push([...new Set(oos)].join(', ')+' out of service');
  return (N?`Of ${N} activit${N===1?'y':'ies'} this week, ${lst(parts)}. `:'No activities were recorded this week. ')+kp.join('. ')+'.';}
function wkDraw(){const E=escapeHtml;const box=opEl('wk-rows');const st=(r,i)=>`<select class="wk-st" style="--c:${WK_COL[r.st]||'#1D4ED8'}" onchange="wkSet(${i},'st',this.value);this.style.setProperty('--c',WK_COL[this.value])">${WK_ST.map(([s,ic])=>`<option value="${s}"${r.st===s?' selected':''}>${ic} ${s}</option>`).join('')}</select>`;
  box.innerHTML=(wkDrInfo?`<div class="wk-dri">${E(wkDrInfo)}</div>`:'')+WK_SECS.map(([k,l,au],n)=>{const all=wkRows.map((r,i)=>({r,i})).filter(x=>x.r.sec===k);const R=all.filter(x=>!x.r.hidden),H=all.filter(x=>x.r.hidden);const S=wkSug.map((s,i)=>({s,i})).filter(x=>x.s.sec===k);
    return `<div class="wk-s"><div class="wk-h"><span class="wk-n">${n+1}</span><b>${E(l)}</b><em>${R.length||'N/A'}</em>${au?'<small>automatic</small>':''}<button type="button" class="btn sm" onclick="wkAdd('${k}')">＋ Add</button></div>
      ${R.length?R.map(({r,i},j)=>`<div class="wk-r${r.auto?' au':''}"><div class="wk-mv"><button type="button" title="Move up" ${j?'':'disabled'} onclick="wkMove(${i},-1)">▲</button><button type="button" title="Move down" ${j<R.length-1?'':'disabled'} onclick="wkMove(${i},1)">▼</button></div>
        <div class="wk-tx"><input class="wk-ti" data-i="${i}" value="${E(r.title)}" placeholder="Activity" oninput="wkSet(${i},'title',this.value)" onkeydown="if(event.key==='Enter'){event.preventDefault();wkAdd('${k}',${i})}" aria-label="Activity"><input class="wk-nt" value="${E(r.note||'')}" placeholder="Remarks (optional)" oninput="wkSet(${i},'note',this.value)" aria-label="Remarks"></div>
        ${st(r,i)}<button type="button" class="wk-x" title="${r.auto?'Hide from this report':'Delete'}" onclick="wkDel(${i})" aria-label="Remove">×</button></div>`).join(''):`<div class="wk-none">No activity this week — prints as <b>N/A</b></div>`}
      ${H.length?`<div class="wk-hid">${H.length} hidden · <a href="#" onclick="wkUnhide('${k}');return false">show again</a></div>`:''}
      ${S.length?`<div class="wk-sug"><span>From the daily reports:</span>${S.map(({s,i})=>`<button type="button" onclick="wkTake(${i})">＋ ${E(s.title)} <i>${E(s.st)}</i></button>`).join('')}</div>`:''}</div>`;}).join('');
  if(!wkLeadEdited)wkLead=wkAutoLead();const ld=opEl('wk-lead');if(ld&&document.activeElement!==ld)ld.value=wkLead;wkText();}
function wkChanged(){wkText();if(!wkLeadEdited){wkLead=wkAutoLead();const ld=opEl('wk-lead');if(ld)ld.value=wkLead;}clearTimeout(wkSaveT);wkSaved('…');wkSaveT=setTimeout(()=>wkSave(true),1200);}
function wkSet(i,f,v){const r=wkRows[i];if(!r)return;r[f]=v;wkChanged();}
function wkMove(i,d){const k=wkRows[i].sec;let j=i+d;while(j>=0&&j<wkRows.length&&(wkRows[j].sec!==k||wkRows[j].hidden))j+=d;if(j<0||j>=wkRows.length)return;[wkRows[i],wkRows[j]]=[wkRows[j],wkRows[i]];wkDraw();wkChanged();}
function wkDel(i){const r=wkRows[i];if(!r)return;if(r.auto)r.hidden=true;else wkRows.splice(i,1);wkDraw();wkChanged();}
function wkUnhide(k){wkRows.forEach(r=>{if(r.sec===k&&r.auto)r.hidden=false;});wkDraw();wkChanged();}
function wkAdd(k,after){const r={sec:k,title:'',st:'Ongoing',note:''};if(after!=null)wkRows.splice(after+1,0,r);else wkRows.push(r);wkDraw();const i=wkRows.indexOf(r);const row=opEl('wk-rows').querySelector(`.wk-ti[data-i="${i}"]`);if(row){row.focus();row.scrollIntoView({block:'nearest'});}}
function wkTake(i){const s=wkSug.splice(i,1)[0];if(s)wkRows.push({sec:s.sec,title:s.title,st:s.st,note:''});wkDraw();wkChanged();}
function wkClearDone(){const n=wkRows.filter(r=>!r.auto&&r.st==='Completed').length;if(!n){showToast('No completed items to remove.');return;}if(!confirm(`Remove ${n} completed item${n>1?'s':''} from the list? (events-log items stay)`))return;wkRows=wkRows.filter(r=>r.auto||r.st!=='Completed');wkDraw();wkChanged();}
function wkLeadIn(v){wkLead=v;wkLeadEdited=true;try{localStorage.setItem('qas2_wk_lead',JSON.stringify({a:opEl('wk-a').value,b:opEl('wk-b').value,t:v}));}catch(e){}wkText();}
function wkLeadAuto(){wkLeadEdited=false;try{localStorage.removeItem('qas2_wk_lead');}catch(e){}wkLead=wkAutoLead();opEl('wk-lead').value=wkLead;wkText();}
function wkNA(on){wkShowNA=on;try{localStorage.setItem('qas2_wk_na',on?'1':'0');}catch(e){}wkText();}
function wkSaved(t){const s=opEl('wk-saved');if(s)s.textContent=t==='…'?'Saving…':t==='ok'?'Saved ✓':t==='err'?'Not saved — check connection':'';}
function wkText(){const a=opEl('wk-a').value,b=opEl('wk-b').value;const D=x=>new Date(x+'T12:00:00').toLocaleDateString('en-GB',{weekday:'short',day:'2-digit',month:'short'});
  const ic=s=>(WK_ST.find(x=>x[0]===s)||['','•'])[1];
  const out=[`*QAS2 – Weekly Operations Update*`,`Week: ${D(a)} – ${D(b)} ${b.slice(0,4)}`,''];if(wkLead.trim())out.push(wkLead.trim(),'');
  WK_SECS.forEach(([k,l],n)=>{const R=wkRows.filter(r=>r.sec===k&&!r.hidden&&r.title.trim());if(!R.length&&!wkShowNA)return;out.push(`*${n+1}. ${l}*`);if(!R.length)out.push('• N/A');R.forEach(r=>out.push(`• ${r.title.trim()} – ${ic(r.st)} ${r.st}${r.note?' ('+r.note.trim()+')':''}`));out.push('');});
  out.push('Status: ✅ Completed · 🔄 Ongoing · ⏳ Pending · ⛔ On hold');opEl('wk-out').value=out.join('\n');}
async function wkSave(silent){clearTimeout(wkSaveT);const keep=wkRows.filter(r=>!r.auto&&r.title.trim()).map(r=>({sec:r.sec,title:r.title.trim(),st:r.st,note:(r.note||'').trim()}));
  const ov={...wkAutoOv};wkRows.filter(r=>r.auto).forEach(r=>{const o={v:2};['title','st','note'].forEach(f=>{if((r[f]||'')!==(r.base[f]||''))o[f]=r[f];});if(r.hidden)o.hidden=true;if(Object.keys(o).length>1)ov[r.key]=o;else delete ov[r.key];});wkAutoOv=ov;
  try{await sbUpsert('qas2_op_settings',[{key:'weekly_items',value:keep},{key:'weekly_auto',value:ov}],'key');wkSaved('ok');if(!silent)showToast('Saved — your activities will be there next week too ✓');}catch(e){wkSaved('err');if(!silent)showToast('Could not save: '+e.message,'error');}}
async function wkCopy(){const t=opEl('wk-out').value;try{await navigator.clipboard.writeText(t);showToast('Copied — paste it in the WhatsApp group ✓');}catch(e){opEl('wk-out').select();document.execCommand('copy');showToast('Copied ✓');}wkSave(true);}
function wkWhatsApp(){wkSave(true);window.open('https://wa.me/?text='+encodeURIComponent(opEl('wk-out').value),'_blank');}
// weekly update as an A4 PDF for e-mail (same sections, statuses and summary as the WhatsApp message)
const WK_PCSS=`.wkm{font-family:Inter,"Segoe UI",Roboto,Arial,sans-serif;color:#0F1E36;padding:13mm 15mm 10mm!important;font-feature-settings:"tnum"}
.wkm .hd{display:flex;align-items:center;justify-content:space-between;gap:18px;padding-bottom:12px;border-bottom:3px solid #0F2747}
.wkm .hd img{height:54px}.wkm .hd .tt{text-align:right}.wkm .hd .tt small{display:block;font-size:9px;font-weight:700;letter-spacing:.16em;text-transform:uppercase;color:#2563EB}
.wkm .hd h1{margin:2px 0 1px;font-size:21px;font-weight:800;letter-spacing:-.01em;color:#0F2747}.wkm .hd .tt span{font-size:10.5px;color:#475569}
.wkm .meta{display:grid;grid-template-columns:1fr 1.7fr 1.3fr 1fr;border:1px solid #D5DEE9;border-top:0;background:#F6F8FB}
.wkm .meta div{padding:6px 10px;border-left:1px solid #D5DEE9}.wkm .meta div:first-child{border-left:0}.wkm .meta b{display:block;font-size:8px;font-weight:700;letter-spacing:.12em;text-transform:uppercase;color:#64748B}.wkm .meta span{font-size:10.5px;font-weight:600}
.wkm .sum{margin:14px 0 12px;display:grid;grid-template-columns:auto 1fr;gap:16px;align-items:stretch;border:1px solid #D5DEE9;border-left:4px solid #0F2747;border-radius:0 8px 8px 0;padding:10px 14px}
.wkm .kp{display:grid;grid-template-columns:repeat(3,62px);gap:6px 4px;align-content:center;padding-right:14px;border-right:1px solid #E2E8F0}
.wkm .kp div{text-align:center}.wkm .kp b{display:block;font-size:18px;font-weight:800;line-height:1.1}.wkm .kp span{font-size:7.5px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:#64748B}
.wkm .sum h3{margin:0 0 4px;font-size:8.5px;font-weight:800;letter-spacing:.14em;text-transform:uppercase;color:#2563EB}.wkm .sum p{margin:0;font-size:11px;line-height:1.6;color:#1E293B;white-space:pre-line}
.wkm h2{margin:6px 0 6px;font-size:9px;font-weight:800;letter-spacing:.16em;text-transform:uppercase;color:#0F2747}
.wkm table{width:100%;border-collapse:collapse;font-size:10.5px}.wkm thead th{background:#0F2747;color:#fff;font-size:8.5px;font-weight:700;letter-spacing:.1em;text-transform:uppercase;text-align:left;padding:6px 9px}
.wkm tr.g td{background:#EEF3F9;padding:5px 9px;font-weight:800;font-size:10px;color:#0F2747;letter-spacing:.02em;border-top:1px solid #C9D6E6}.wkm tr.g td small{font-weight:500;color:#64748B;font-size:8.5px;letter-spacing:0;margin-left:6px}
.wkm tr.g .n{display:inline-block;min-width:16px;color:#2563EB}
.wkm tr.i td{padding:6px 9px;border-bottom:1px solid #E5EAF1;vertical-align:top;line-height:1.4}.wkm tr.i td.no{color:#94A3B8;width:28px;font-size:9.5px}.wkm tr.i td.rm{color:#475569;font-size:9.8px;width:26%}
.wkm tr.i td.s{width:92px;text-align:right}.wkm .st{display:inline-block;min-width:74px;text-align:center;padding:2px 7px;border-radius:3px;font-size:8.5px;font-weight:800;letter-spacing:.06em;text-transform:uppercase}
.wkm tr.na td{color:#94A3B8;font-style:italic}.wkm tr.na .st{background:#F1F5F9;color:#94A3B8;font-style:normal}
.wkm table{break-inside:auto}.wkm tr{break-inside:avoid}.wkm tr.g{break-after:avoid}
.wkm .ft{margin-top:auto;padding-top:12px}`;
async function wkPdf(){const a=opEl('wk-a').value,b=opEl('wk-b').value;const E=s=>escapeHtml(s==null?'':String(s));
  const w=window.open('','_blank');if(!w){showToast('Allow pop-ups for this site to open the report.','error');return;}w.document.write('<p style="font:15px Segoe UI,Arial;padding:40px;color:#1F3864">Building the weekly report…</p>');
  try{wkSave(true);const D=x=>new Date(x+'T12:00:00').toLocaleDateString('en-GB',{weekday:'short',day:'2-digit',month:'short',year:'numeric'});const per=D(a)+' – '+D(b);
    const R=wkRows.filter(r=>!r.hidden&&r.title.trim());const cnt=s=>R.filter(r=>r.st===s).length;const {wk,ref}=wkRef(b);
    const pill=s=>`<span class="st" style="color:${WK_COL[s]||'#1D4ED8'};background:${(WK_COL[s]||'#1D4ED8')}14">${E(s)}</span>`;
    let rows='';WK_SECS.forEach(([k,l,au],n)=>{const L=R.filter(r=>r.sec===k);if(!L.length&&!wkShowNA)return;
      rows+=`<tr class="g"><td colspan="4"><span class="n">${n+1}</span> ${E(l)}</td></tr>`;
      rows+=L.length?L.map((r,j)=>`<tr class="i"><td class="no">${n+1}.${j+1}</td><td>${E(r.title.trim())}</td><td class="rm">${E((r.note||'').trim())||'—'}</td><td class="s">${pill(r.st)}</td></tr>`).join('')
        :`<tr class="i na"><td class="no">—</td><td>No activity this week</td><td class="rm"></td><td class="s"><span class="st">N/A</span></td></tr>`;});
    const tr=R.filter(r=>r.sec==='tr').length,ms=R.filter(r=>r.sec==='ms').length;
    const k=(v,l,c)=>`<div><b style="color:${c}">${v}</b><span>${l}</span></div>`;
    const page=`<section class="page wkm"><div class="hd"><img src="${WWMC_LOGO}" alt="WWMC"><div class="tt"><small>Al-Qassim 2 CCGT IPP · 1,980 MW · Operations</small><h1>Weekly Operations Update</h1><span>Week ${wk} · ${E(per)}</span></div></div>
      <div class="meta"><div><b>Ref.</b><span>${E(ref)}</span></div><div><b>Period</b><span>${E(per)}</span></div><div><b>Prepared by</b><span>${E(currentUser?.name||'')}</span></div><div><b>Issued</b><span>${E(D(opToday()))}</span></div></div>
      <div class="sum"><div class="kp">${k(cnt('Completed'),'Completed',WK_COL.Completed)}${k(cnt('Ongoing'),'Ongoing',WK_COL.Ongoing)}${k(cnt('Pending'),'Pending',WK_COL.Pending)}${k(cnt('On hold'),'On hold',WK_COL['On hold'])}${k(tr,'Trips',tr?'#B91C1C':'#64748B')}${k(ms,'Milestones','#15803D')}</div>
        <div><h3>Summary</h3><p>${E(wkLead.trim())}</p></div></div>
      <h2>Activity status</h2><table><thead><tr><th>#</th><th>Activity</th><th>Remarks</th><th style="text-align:right">Status</th></tr></thead><tbody>${rows}</tbody></table>
      <div class="ft">${evrFoot(ref).replace('Operations ▸ Events','Operations')}</div></section>`;
    let html=evrDoc('Weekly Operations Update — '+per,[page]).replace('</style>',WK_PCSS+'</style>').replace('<style>','<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&display=swap" rel="stylesheet"><style>');
    w.document.open();w.document.write(await sbResolveHtml(html));w.document.close();}
  catch(er){try{w.document.body.innerHTML='<p style="font:14px Arial;padding:30px;color:#B91C1C">Could not build the report: '+escapeHtml(er.message)+'</p>';}catch(_){}}}
