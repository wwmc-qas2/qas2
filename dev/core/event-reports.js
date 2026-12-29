// ══ EVENTS REPORT — one event (A4 sheet) or a period report built from chosen options (like the Daily Report)
const EVR_CSS=`.evr h2{margin:14px 0 6px;font-size:11px;letter-spacing:.07em;text-transform:uppercase;color:var(--brand);border-bottom:2px solid var(--brand);padding-bottom:4px;display:flex;justify-content:space-between;align-items:baseline}.evr h2 small{font-size:10px;color:var(--mute);letter-spacing:0;text-transform:none;font-weight:600}
.evr .kb{display:grid;grid-template-columns:repeat(5,1fr);gap:8px;margin:10px 0}.evr .kb>div{border:1px solid var(--line);border-top:3px solid var(--brand);border-radius:8px;padding:7px 10px}.evr .kb b{display:block;font-size:20px;line-height:1.15;color:var(--brand);font-variant-numeric:tabular-nums}.evr .kb span{font-size:10px;color:var(--mute)}
.evr .kb .neg{border-top-color:#B91C1C}.evr .kb .neg b{color:#B91C1C}.evr .kb .wn{border-top-color:#C2410C}.evr .kb .wn b{color:#C2410C}.evr .kb .ok{border-top-color:#15803D}.evr .kb .ok b{color:#15803D}
.evr .chs{display:grid;grid-template-columns:1fr 1fr;gap:10px}.evr .ch{border:1px solid var(--line);border-radius:8px;padding:8px 10px;break-inside:avoid}.evr .ct{font-size:10px;font-weight:800;letter-spacing:.06em;text-transform:uppercase;color:var(--brand);margin-bottom:6px}
.evr .hb{display:grid;grid-template-columns:78px 1fr 64px;gap:6px;align-items:center;font-size:10.5px;margin:3px 0}.evr .hb .tr{height:11px;background:#EEF2F7;border-radius:6px;overflow:hidden}.evr .hb .tr i{display:block;height:100%;border-radius:6px}.evr .hb em{font-style:normal;text-align:right;font-weight:700;font-variant-numeric:tabular-nums}
.evr .mst{border:1px solid #BBF7D0;border-radius:8px;overflow:hidden}.evr .mst div{display:grid;grid-template-columns:22px 150px 110px 1fr;gap:8px;align-items:center;padding:6px 10px;border-bottom:1px solid #DCFCE7;font-size:11px}.evr .mst div:last-child{border-bottom:0}.evr .mst .dm{width:11px;height:11px;transform:rotate(45deg);border:2px solid #15803D;background:#fff;box-shadow:inset 0 0 0 2px #fff,inset 0 0 0 5px #15803D}.evr .mst b{color:#14532D}
.evr .none{border:1px dashed var(--line);border-radius:8px;padding:12px;text-align:center;color:var(--mute);font-size:11.5px}
.evr .ty{display:inline-flex;align-items:center;gap:8px;color:#fff;border-radius:8px;padding:8px 12px;font-weight:800;letter-spacing:.05em;text-transform:uppercase;font-size:12px}
@media screen and (max-width:820px){.evr .kb{grid-template-columns:1fr 1fr}.evr .chs{grid-template-columns:1fr}.evr .mst div{grid-template-columns:18px 1fr}}`;
function evrHead(title,sub,rows){const E=s=>escapeHtml(s==null?'':String(s));
  return `<table class="hdr"><tr><td class="lg"><img src="${getWWMCLogoSrc()}" alt=""></td><td class="tt"><div class="co">Wahat Al Wusta Maintenance Company</div><div class="pl">Al-Qassim 2 CCGT IPP · 1,980 MW</div><h1>${E(title)}</h1><div class="sy">${E(sub)}</div></td>
    <td class="dc"><table>${rows.map(([k,v])=>`<tr><th>${E(k)}</th><td>${v}</td></tr>`).join('')}</table></td></tr></table>`;}
function evrFoot(ref){return `<div class="foot"><span>QAS2 CORE · Wahat Al Wusta Maintenance Co. · Operations ▸ Events</span><span>${escapeHtml(ref)}</span></div>`;}
function evrFmt(ts){if(!ts)return '—';const d=new Date(ts);return d.toLocaleDateString('en-GB',{weekday:'short',day:'2-digit',month:'short',year:'numeric'})+' · '+evTime(ts);}
// one event on one A4 page
function evrSheet(e,photos){const E=s=>escapeHtml(s==null?'':String(s));const [c]=EV_PCOL[e.kind]||EV_PCOL.Other;const ms=e.kind==='Milestone',st=e.kind==='Start-up';
  const out=!st&&!ms&&!e.back_at&&['Trip','Forced shutdown','Planned shutdown'].includes(e.kind);const dn=evDown(e);const ref='EV-'+String(e.id).padStart(4,'0');
  const fact=(k,v,cls)=>`<div class="f ${cls||''}"><span>${k}</span><b>${v||'—'}</b></div>`;
  const stC=/closed/i.test(e.status||'')?'ok':/root/i.test(e.status||'')?'info':'warn';
  const card=(!ms)?evPrintCards([e],false,E).replace(/<div class="evc-n">[\s\S]*?<\/div>/,'').replace(/<div class="evc-cause">[\s\S]*?<\/div>/,'').replace(/<div class="evc-m">[\s\S]*?<\/div>/,''):'';
  return `<section class="page evr">${evrHead(ms?'Milestone Record':'Event Report',(e.kind)+' — '+(e.equipment||'Plant'),[['Ref.',`<b>${E(ref)}</b>`],['Date',E(evrFmt(e.event_at).split(' · ')[0])],['Status',ms?'<span class="pill ok">ACHIEVED</span>':`<span class="pill ${stC}">${E((e.status||'Under investigation').toUpperCase())}</span>`],['Printed',E(new Date().toLocaleDateString('en-GB',{day:'2-digit',month:'short',year:'numeric'}))]])}
    <div class="band"><div class="pri" style="background:${ms?'#15803D':c}"><b style="font-size:20px">${E(ms?'◆':e.kind==='Trip'?'TRIP':e.kind.split(' ')[0].toUpperCase())}</b><span>${E(e.kind)}<br>${E(e.equipment||'Plant')}</span></div>
      <div class="kp"><b>${E(evTime(e.event_at))}</b><span>${ms?'achieved at':st?'synchronised at':'event time'}</span></div>
      <div class="kp ${out?'neg':''}"><b>${ms||st?'—':e.back_at?E(evTime(e.back_at)):'OUT'}</b><span>${ms||st?'':'back in service'}</span></div>
      <div class="kp ${out?'neg':''}"><b>${ms||st?'—':out?'—':E(evDur(dn))}</b><span>${ms||st?'':'downtime'}</span></div>
      <div class="kp"><b>${e.load_mw!=null?E(opFmt(e.load_mw,1)):'—'}</b><span>${e.load_mw!=null?'MW before':'load before'}</span></div></div>
    <div class="grid">${fact('Unit / area',E(e.equipment||'Plant'))}${fact('Event type',E(e.kind))}${fact(ms?'Achieved':'Event time',E(evrFmt(e.event_at)))}${fact('Back in service',ms||st?'—':e.back_at?E(evrFmt(e.back_at)):'<span style="color:#B91C1C">Still out of service</span>')}
      ${fact('Downtime',ms||st?'—':out?'Ongoing':E(evDur(dn)))}${fact('First-out alarm',E(e.first_out),'mono')}${fact('Logged by',E(e.created_by))}${fact('Last edited',e.updated_by?E(e.updated_by)+' · '+E(new Date(e.updated_at||e.created_at).toLocaleDateString('en-GB',{day:'2-digit',month:'short'})):'—')}</div>
    <div class="blk ${ms?'info':'neg'}"><div class="bh"><i>${ms?'◆':'!'}</i>${ms?'Milestone':st?'Remarks':'Cause / description'}</div><div class="bb">${E(e.cause||'—').replace(/\n/g,'<br>')}</div></div>
    <div class="blk info"><div class="bh"><i>➜</i>Actions taken / notes</div><div class="bb">${e.notes?E(e.notes).replace(/\n/g,'<br>'):'<span class="mute">None recorded.</span>'}</div></div>
    ${card?`<div class="sec"><h3>Timeline</h3>${card}</div>`:''}
    ${photos.length?`<div class="sec ph"><h3>Photographs</h3><div class="photos ${photos.length===1?'one':photos.length>4?'many':''}">${photos.map((p,i)=>`<figure><div class="im"><img src="${p}" alt=""></div><figcaption>Photo ${i+1} · ${E(ref)}</figcaption></figure>`).join('')}</div></div>`:''}
    <div class="sec sig"><h3>Sign-off</h3><table class="sg"><thead><tr><th></th><th>Prepared by (Shift Charge Engineer)</th><th>Reviewed by (Operations)</th><th>Approved by</th></tr></thead>
      <tbody><tr><th>Name</th><td>${E(e.created_by||'')}</td><td></td><td></td></tr><tr class="s"><th>Signature</th><td></td><td></td><td></td></tr><tr><th>Date</th><td>${E(new Date(e.created_at||e.event_at).toLocaleDateString('en-GB',{day:'2-digit',month:'short',year:'numeric'}))}</td><td></td><td></td></tr></tbody></table>
    ${evrFoot(ref)}</div></section>`;}
function evrDoc(title,pages){return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeHtml(title)}</title><style>${TK_CSS}${EVR_CSS}</style></head><body>
  <div class="bar"><b>${escapeHtml(title)}</b><span style="flex:1"></span><label><input type="checkbox" checked onchange="document.body.classList.toggle('nophoto',!this.checked)"> Photos</label><button class="p" onclick="print()">Print / Save PDF</button><button onclick="close()">Close</button></div>${pages.join('')}</body></html>`;}
async function evPrintOne(id){const e=(evMonthList||[]).find(x=>x.id===id)||opEv.find(x=>x.id===id);if(!e)return;
  const w=window.open('','_blank');if(!w){showToast('Allow pop-ups for this site to open the report.','error');return;}w.document.write('<p style="font:15px Segoe UI,Arial;padding:40px;color:#1F3864">Preparing the event report…</p>');
  try{const ph=e.photos||[];const html=evrDoc((e.kind==='Milestone'?'Milestone':'Event report')+' — '+(e.equipment||'Plant')+' — '+evDate(e.event_at),[evrSheet(e,ph)]);w.document.open();w.document.write(await sbResolveHtml(html));w.document.close();}
  catch(er){try{w.document.body.innerHTML='<p style="font:14px Arial;padding:30px;color:#B91C1C">Could not build the report: '+escapeHtml(er.message)+'</p>';}catch(_){}}}
// ── period report builder
function evrOpen(){const t=opToday();let o={};try{o=JSON.parse(localStorage.getItem('qas2_evr')||'{}');}catch(e){}
  const types=EV_TYPES.map(x=>x[0]);const selT=o.types||types;const secs=[['sum','Summary — KPIs and charts',1],['ms','Milestones',1],['list','Trips & events (cards)',1],['sheets','A full page for each event (with photos)',0],['ph','Photos',1]];const selS=o.secs||secs.filter(x=>x[2]).map(x=>x[0]);
  const eqs=[...new Set(opLogEquip().map(e=>e.code).concat((evMonthList||[]).map(e=>e.equipment).filter(Boolean)))];
  opEl('evr-body').innerHTML=`<div class="evr-f">
    <fieldset><legend>Period</legend><div class="evr-pre">${[['today','Today'],['yday','Yesterday'],['week','Last 7 days'],['month','This month'],['lmonth','Last month'],['ev','Month on screen']].map(([k,l])=>`<button type="button" onclick="evrPreset('${k}')">${l}</button>`).join('')}</div>
      <div class="evr-dt"><label>From<input type="date" id="evr-a" value="${o.from||t.slice(0,8)+'01'}" max="${t}"></label><label>To<input type="date" id="evr-b" value="${o.to||t}" max="${t}"></label></div></fieldset>
    <fieldset><legend>Event types</legend><div class="evr-ck">${types.map(x=>`<label><input type="checkbox" name="evr-t" value="${x}"${selT.includes(x)?' checked':''}> <span class="ev-ty ${evCls(x)}">${x}</span></label>`).join('')}</div></fieldset>
    <fieldset><legend>Units / areas <small><a href="#" onclick="document.querySelectorAll('[name=evr-q]').forEach(i=>i.checked=true);return false">all</a> · <a href="#" onclick="document.querySelectorAll('[name=evr-q]').forEach(i=>i.checked=false);return false">none</a></small></legend><div class="evr-ck">${eqs.map(c=>`<label><input type="checkbox" name="evr-q" value="${escapeHtml(c)}"${!o.units||o.units.includes(c)?' checked':''}> ${escapeHtml(c)}</label>`).join('')}<label><input type="checkbox" name="evr-q" value=""${!o.units||o.units.includes('')?' checked':''}> Plant / other areas</label></div></fieldset>
    <fieldset><legend>What to include</legend><div class="evr-ck col">${secs.map(([k,l])=>`<label><input type="checkbox" name="evr-s" value="${k}"${selS.includes(k)?' checked':''}> ${l}</label>`).join('')}</div></fieldset>
    <fieldset><legend>Report title</legend><input id="evr-ti" value="${escapeHtml(o.title||'Trips & Events Report')}" style="width:100%"></fieldset></div>`;
  opEl('evr-bg').classList.add('show');}
function evrPreset(k){const t=opToday();let a=t,b=t;if(k==='yday'){a=b=opAdd(t,-1);}else if(k==='week'){a=opAdd(t,-6);}else if(k==='month'){a=t.slice(0,8)+'01';}else if(k==='lmonth'){const r=mrRange(mrPrevMonth(t.slice(0,7)));a=r.from;b=r.to;}else if(k==='ev'){const r=mrRange(evMonth||t.slice(0,7));a=r.from;b=r.to>t?t:r.to;}
  opEl('evr-a').value=a;opEl('evr-b').value=b;}
async function evrGenerate(btn){const a=opEl('evr-a').value,b=opEl('evr-b').value;if(!a||!b||a>b){showToast('Choose a valid period.','error');return;}
  const ck=n=>[...document.querySelectorAll(`[name=${n}]:checked`)].map(i=>i.value);const types=ck('evr-t'),units=ck('evr-q'),secs=ck('evr-s');const has=k=>secs.includes(k);const title=opEl('evr-ti').value.trim()||'Trips & Events Report';
  if(!types.length){showToast('Tick at least one event type.','error');return;}
  try{localStorage.setItem('qas2_evr',JSON.stringify({from:a,to:b,types,units,secs,title}));}catch(e){}
  const w=window.open('','_blank');if(!w){showToast('Allow pop-ups for this site to open the report.','error');return;}w.document.write('<p style="font:15px Segoe UI,Arial;padding:40px;color:#1F3864">Building the events report…</p>');
  try{const E=s=>escapeHtml(s==null?'':String(s));
    const A=(await sbFetch(`qas2_op_events?select=*&deleted_at=is.null&or=(and(event_at.gte.${a},event_at.lt.${opAdd(b,1)}),and(back_at.gte.${a},back_at.lt.${opAdd(b,1)}))&order=event_at.asc`))||[];
    const inR=x=>{if(!x)return false;const y=evDate(x);return y>=a&&y<=b;};const allU=document.querySelectorAll('[name=evr-q]').length===units.length;
    const L=A.filter(e=>(inR(e.event_at)||inR(e.back_at))&&types.includes(e.kind)&&(allU||units.includes(e.equipment||'')||(units.includes('')&&!document.querySelector(`[name=evr-q][value="${CSS.escape(e.equipment||'')}"]`)))).sort((x,y)=>new Date(x.event_at)-new Date(y.event_at));
    const MS=L.filter(e=>e.kind==='Milestone'),EV=L.filter(e=>e.kind!=='Milestone');
    const D=s=>new Date(s+'T12:00:00').toLocaleDateString('en-GB',{day:'2-digit',month:'short',year:'numeric'});const per=a===b?D(a):D(a)+' – '+D(b);
    const clip=e=>{const s=Math.max(new Date(e.event_at),new Date(a+'T00:00:00')),t=Math.min(e.back_at?new Date(e.back_at):new Date(),new Date(opAdd(b,1)+'T00:00:00'));return Math.max(0,(t-s)/36e5);};
    const trips=EV.filter(e=>e.kind==='Trip').length,fsd=EV.filter(e=>e.kind==='Forced shutdown').length,starts=EV.filter(e=>e.kind==='Start-up'||(e.back_at&&inR(e.back_at))).length;
    const unpl=EV.filter(e=>!['Start-up','Planned shutdown'].includes(e.kind)).reduce((s,e)=>s+clip(e),0);const out=EV.filter(e=>['Trip','Forced shutdown','Planned shutdown'].includes(e.kind)&&!e.back_at);
    const parts=[];
    if(has('sum')){const byU={};EV.filter(e=>!['Start-up'].includes(e.kind)).forEach(e=>{const u=e.equipment||'Plant';const o=byU[u]=byU[u]||{u:0,p:0,n:0};o.n++;if(e.kind==='Planned shutdown')o.p+=clip(e);else o.u+=clip(e);});
      const U=Object.entries(byU).sort((x,y)=>(y[1].u+y[1].p)-(x[1].u+x[1].p));const mx=Math.max(1,...U.map(([,o])=>o.u+o.p));
      const byT={};EV.forEach(e=>byT[e.kind]=(byT[e.kind]||0)+1);const T=Object.entries(byT).sort((x,y)=>y[1]-x[1]);const mt=Math.max(1,...T.map(x=>x[1]));
      parts.push(`<div class="kb"><div class="${trips?'neg':''}"><b>${trips}</b><span>Trips</span></div><div class="${fsd?'wn':''}"><b>${fsd}</b><span>Forced shutdowns</span></div><div><b>${starts}</b><span>Starts</span></div><div class="${unpl?'neg':''}"><b>${unpl?E(evDur(unpl)):'0'}</b><span>Unplanned downtime</span></div><div class="ok"><b>${MS.length}</b><span>Milestones</span></div></div>
        ${out.length?`<div class="ref" style="border-color:#FECACA;background:#FEF2F2"><span class="rt" style="color:#B91C1C">Still out of service</span>${out.map(e=>`<span><b>${E(e.equipment||'Plant')}</b> since ${E(evrFmt(e.event_at))}</span>`).join('')}</div>`:''}
        ${U.length||T.length?`<div class="chs">${U.length?`<div class="ch"><div class="ct">Downtime by unit</div>${U.map(([u,o])=>`<div class="hb"><b>${E(u)}</b><div class="tr" style="display:flex">${o.u?`<i style="width:${o.u/mx*100}%;background:#DC2626;border-radius:0"></i>`:''}${o.p?`<i style="width:${o.p/mx*100}%;background:#6366F1;border-radius:0"></i>`:''}</div><em>${E(evDur(o.u+o.p))}</em></div>`).join('')}<div class="lg" style="font-size:9.5px;color:var(--mute);margin-top:4px"><span style="margin-right:10px"><i style="display:inline-block;width:9px;height:9px;background:#DC2626;border-radius:2px"></i> unplanned</span><span><i style="display:inline-block;width:9px;height:9px;background:#6366F1;border-radius:2px"></i> planned</span></div></div>`:''}
          ${T.length?`<div class="ch"><div class="ct">Events by type</div>${T.map(([k,n])=>`<div class="hb"><b>${E(k)}</b><div class="tr"><i style="width:${n/mt*100}%;background:${(EV_PCOL[k]||EV_PCOL.Other)[0]}"></i></div><em>${n}</em></div>`).join('')}</div>`:''}</div>`:''}`);}
    if(has('ms'))parts.push(`<h2>Milestones achieved <small>${MS.length}</small></h2>`+(MS.length?`<div class="mst">${MS.map(e=>`<div><span class="dm"></span><span>${E(evrFmt(e.event_at))}</span><b>${E(e.equipment||'Plant')}</b><span><b>${E(e.cause||'')}</b>${e.notes?' — '+E(e.notes):''}</span></div>`).join('')}</div>`:'<div class="none">No milestones in this period.</div>'));
    if(has('list'))parts.push(`<h2>Trips &amp; events <small>${EV.length}</small></h2>`+(EV.length?evPrintCards(EV,a===b,E):'<div class="none">No trips or events in this period.</div>'));
    const ref='EVR-'+a.replace(/-/g,'')+(a===b?'':'-'+b.replace(/-/g,''));
    const pages=[`<section class="page evr">${evrHead(title,per,[['Ref.',`<b>${E(ref)}</b>`],['Period',E(per)],['Events',String(L.length)],['Prepared by',E(currentUser?.name||'')],['Printed',E(new Date().toLocaleDateString('en-GB',{day:'2-digit',month:'short',year:'numeric'}))]])}${parts.join('')}
      <div class="sec sig"><h3>Sign-off</h3><table class="sg"><thead><tr><th></th><th>Prepared by</th><th>Reviewed by</th><th>Approved by</th></tr></thead><tbody><tr><th>Name</th><td>${E(currentUser?.name||'')}</td><td></td><td></td></tr><tr class="s"><th>Signature</th><td></td><td></td><td></td></tr><tr><th>Date</th><td>${E(D(opToday()))}</td><td></td><td></td></tr></tbody></table>${evrFoot(ref)}</div></section>`];
    if(has('sheets'))L.forEach(e=>pages.push(evrSheet(e,has('ph')?(e.photos||[]):[])));
    let html=evrDoc(title+' — '+per,pages);if(!has('ph'))html=html.replace('<body>','<body class="nophoto">');
    w.document.open();w.document.write(await sbResolveHtml(html));w.document.close();opEl('evr-bg').classList.remove('show');}
  catch(er){try{w.document.body.innerHTML='<p style="font:14px Arial;padding:30px;color:#B91C1C">Could not build the report: '+escapeHtml(er.message)+'</p>';}catch(_){}}}
// Daily Report form: milestones and trips of the report date (shared log with Operations ▸ Events)
async function drMsRender(){const box=document.getElementById('dr-ms');if(!box)return;const di=document.getElementById('dr-date');
  if(di&&!di._ms){di._ms=1;di.addEventListener('change',()=>drMsRender());}const d=(di&&di.value)||opToday();
  let L=[];try{L=await sbFetch(`qas2_op_events?select=*&deleted_at=is.null&event_at=gte.${d}&event_at=lt.${opAdd(d,1)}&order=event_at.asc`)||[];}catch(e){if(/qas2_op_events|404/i.test(e.message)){box.innerHTML='';return;}}
  const ce=opCanEnter();const ms=L.filter(e=>e.kind==='Milestone'),oth=L.filter(e=>e.kind!=='Milestone');
  const row=e=>`<div class="dr-msi ${e.kind==='Milestone'?'ms':''}" onclick="drMsEdit(${e.id})"><span class="ev-ty ${evCls(e.kind)}">${escapeHtml(e.kind)}</span><b>${escapeHtml(e.cause||'')}</b><em>${escapeHtml(e.equipment||'Plant')} · ${escapeHtml(evTime(e.event_at))}</em></div>`;
  box.innerHTML=`<div class="dr-msh"><b>Milestones &amp; events on ${escapeHtml(opDL(d))}</b><small>saved with date and time · shown in the Daily Report</small></div>
    ${L.length?ms.map(row).join('')+oth.map(row).join(''):'<div class="mr-note" style="padding:4px 2px 8px">Nothing logged for this day yet.</div>'}
    ${ce?`<div class="dr-msb"><button type="button" class="btn sm primary" onclick="drMsAdd('Milestone')">＋ Add milestone</button><button type="button" class="btn sm" onclick="drMsAdd('Trip')">＋ Log a trip</button><button type="button" class="btn sm" onclick="drMsAdd('Start-up')">＋ Log a start-up</button></div>`:''}`;
  window._drMsList=L;}
function drMsAdd(kind){if(!opEqAll.length&&!opLoaded){opLoad().then(()=>drMsAdd(kind));return;}const d=document.getElementById('dr-date')?.value||opToday();const now=new Date();const tm=d===opToday()?now.toTimeString().slice(0,5):'12:00';evEdit(null,{kind,at:d+'T'+tm});}
function drMsEdit(id){const e=(window._drMsList||[]).find(x=>x.id===id);if(!e)return;evMonthList=[e].concat((evMonthList||[]).filter(x=>x.id!==id));evEdit(id);}
// Daily Log card: starts & trips come from the events
function evDayCard(d,ro){const ce=opLogEquip();const L=opEv.filter(e=>evDate(e.event_at)===d||evDate(e.back_at)===d);const cn=(opOpsOn(d)||{}).counters||{};
  const rows=ce.map(e=>{const x=evCount(opEv,d,e.code);const c=cn[e.code]||{};const s=Math.max(x.s,c.s||0),t=Math.max(x.t,c.t||0);return {e,s,t};});
  return `<div class="mr-card op-lc" id="op-c-starts" data-g="starts"><div class="op-lh"><b>▶ Starts &amp; trips</b><span>Section 3.1.6 · from the <a href="#" onclick="opGo('events');return false">Events log</a></span></div>
    ${L.length?`<div class="ev-dl">${L.map(e=>`<div onclick="evEdit(${e.id})"><span class="ev-ty ${evCls(e.kind)}">${escapeHtml(e.kind)}</span><b>${escapeHtml(e.equipment||'Plant')}</b> ${escapeHtml(evTime(e.event_at))}${e.back_at&&e.kind!=='Start-up'?' → back '+escapeHtml(evDate(e.back_at)===d?evTime(e.back_at):evWhen(e.back_at)):''}<small>${escapeHtml(e.cause||'')}</small></div>`).join('')}</div>`:'<div class="mr-note" style="margin:8px 2px">No trips or starts logged for this day.</div>'}
    <table class="dpc-t op-st"><thead><tr><th>Equipment</th><th class="r">Starts</th><th class="r">Trips</th></tr></thead><tbody>${rows.map(({e,s,t})=>`<tr><td><b>${escapeHtml(e.code)}</b><small>${escapeHtml(e.name||'')}</small></td><td class="r">${s||'<span class="mr-note">0</span>'}</td><td class="r">${t?`<b class="op-bad">${t}</b>`:'<span class="mr-note">0</span>'}</td></tr>`).join('')}</tbody></table>
    ${ro?'':`<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px"><button class="btn sm primary" type="button" onclick="evEdit(null,{kind:'Trip',at:'${d}T'+new Date().toTimeString().slice(0,5)})">＋ Log a trip</button><button class="btn sm" type="button" onclick="evEdit(null,{kind:'Start-up',at:'${d}T'+new Date().toTimeString().slice(0,5)})">＋ Log a start-up</button></div>`}</div>`;}
// Today page card
// ══ RETURN TO SERVICE — the start-up / synchronization time of a trip or shutdown is recorded once, on the event, and every report reads it from there.
// The site looks for the time in the start-up events, the event notes and the daily reports and offers it; the engineer confirms.
function evIsOpen(e){return ['Trip','Forced shutdown','Planned shutdown'].includes(e.kind)&&!e.back_at;}
let evRtsSug={};
async function evRtsFind(){const open=opEv.filter(evIsOpen);evRtsSug={};if(!open.length)return evRtsSug;const d0=open.map(e=>evDate(e.event_at)).sort()[0];let dr=[];
  try{dr=await wkDrFetch(`report_date=gte.${d0}`);}catch(e){}
  open.forEach(e=>{const s=wkBack(e,opEv,dr);if(s)evRtsSug[e.id]=s;});return evRtsSug;}
async function evRtsFill(){const els=[...document.querySelectorAll('[data-rts]')];if(!els.length)return;const open=opEv.filter(evIsOpen).sort((a,b)=>new Date(a.event_at)-new Date(b.event_at));
  if(!open.length){els.forEach(el=>{const w=el.closest('.rts-wrap');if(w)w.remove();});return;}
  await evRtsFind();const E=escapeHtml;const ce=opCanEnter();
  const h=open.map(e=>{const s=evRtsSug[e.id];const tm=s?[s.r.start?'started <b>'+E(s.r.start)+'</b>':'',s.r.sync?'synchronized <b>'+E(s.r.sync)+'</b>':''].filter(Boolean).join(', ')+' · '+E(wkDD(s.d+'T12:00:00')):'';
    return `<div class="rts"><div class="rts-m"><span class="rts-u">${E(e.equipment||'Plant')}</span><span class="rts-k ${evCls(e.kind)}">${E(e.kind)}</span><span class="rts-w">since ${E(evWhen(e.event_at))}</span>${e.cause?`<span class="rts-c">${E(e.cause)}</span>`:''}</div>
      ${s?`<div class="rts-s"><span class="rts-sg">Found in the ${E(s.src)}</span>${tm}</div>`:`<div class="rts-s none">No start-up time found yet in the events log or the daily reports.</div>`}
      ${ce?`<div class="rts-b">${s&&s.r.sync?`<button type="button" class="btn sm primary" onclick="evRtsApply(${e.id},this)">✓ Confirm</button>`:''}<button type="button" class="btn sm" onclick="evRts(${e.id})">${s?'Edit…':'Return to service…'}</button></div>`:''}</div>`;}).join('');
  els.forEach(el=>{el.innerHTML=h;});}
function evRtsIso(d,hm){return d&&hm?new Date(d+'T'+hm).toISOString():null;}
function evRts(id){const e=opEv.find(x=>x.id===id)||(evMonthList||[]).find(x=>x.id===id);if(!e)return;const s=evRtsSug[id];const E=escapeHtml;
  let bg=document.getElementById('rts-bg');if(!bg){bg=document.createElement('div');bg.className='modal-bg';bg.id='rts-bg';document.body.appendChild(bg);}
  const v=(d,hm)=>d&&hm?d+'T'+hm:'';const now=evLocal(new Date().toISOString());
  bg.innerHTML=`<div class="modal" style="max-width:520px;width:95vw"><div class="modal-head"><h3>Return to service — ${E(e.equipment||'Plant')}</h3><button onclick="document.getElementById('rts-bg').classList.remove('show')" aria-label="Close">&times;</button></div>
    <div class="modal-body"><div class="rts-f"><div class="rts-ev"><span class="rts-k ${evCls(e.kind)}">${E(e.kind)}</span> ${E(evWhen(e.event_at))}${e.cause?' · '+E(e.cause):''}</div>
      ${s?`<div class="rts-hint">Filled from the ${E(s.src)} — check and save.</div>`:''}
      <label>Start-up (unit started)<input type="datetime-local" id="rts-a" value="${s?v(s.d,s.r.start):''}" min="${evLocal(e.event_at)}" max="${now}"><small>optional</small></label>
      <label>Synchronized / back in service<input type="datetime-local" id="rts-b" value="${s?v(s.d,s.r.sync):''}" min="${evLocal(e.event_at)}" max="${now}"></label>
      <label>Remarks<input id="rts-n" placeholder="optional — e.g. load raised gradually to base load"></label></div>
      <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:14px"><button class="btn" type="button" onclick="document.getElementById('rts-bg').classList.remove('show')">Cancel</button><button class="btn primary" type="button" onclick="evRtsSave(${id},this)">Save — back in service</button></div></div></div>`;
  bg.classList.add('show');setTimeout(()=>opEl(s&&s.r.sync?'rts-n':'rts-b')?.focus(),50);}
async function evRtsApply(id,btn){const s=evRtsSug[id];const e=opEv.find(x=>x.id===id);if(!s||!e||!s.r.sync)return;
  await evRtsWrite(e,evRtsIso(s.d,s.r.start),evRtsIso(s.d,s.r.sync),'',btn);}
async function evRtsSave(id,btn){const e=opEv.find(x=>x.id===id)||(evMonthList||[]).find(x=>x.id===id);const a=opEl('rts-a').value,b=opEl('rts-b').value;
  if(!b){showToast('Enter the synchronization / back-in-service time.','error');opEl('rts-b').focus();return;}
  if(new Date(b)<=new Date(e.event_at)){showToast('The back-in-service time is before the event.','error');return;}
  if(a&&(new Date(a)<new Date(e.event_at)||new Date(a)>new Date(b))){showToast('The start-up time must be between the event and the synchronization.','error');return;}
  if(await evRtsWrite(e,a?new Date(a).toISOString():null,new Date(b).toISOString(),opEl('rts-n').value.trim(),btn))document.getElementById('rts-bg').classList.remove('show');}
async function evRtsWrite(e,startIso,backIso,rem,btn){const t=btn&&btn.textContent;if(btn){btn.disabled=true;btn.textContent='Saving…';}
  const o={back_at:backIso,updated_by:currentUser?.name||'',updated_at:new Date().toISOString()};if(startIso)o.start_at=startIso;if(rem)o.notes=(e.notes?e.notes.trim()+'\n':'')+rem;
  try{try{await sbFetch('qas2_op_events?id=eq.'+e.id,'PATCH',o);}
    catch(er){if(!/start_at/i.test(er.message))throw er;delete o.start_at;const st='Started '+evTime(startIso)+'.';o.notes=[(o.notes||e.notes||'').trim(),st].filter(Boolean).join('\n');await sbFetch('qas2_op_events?id=eq.'+e.id,'PATCH',o);}
    await evSyncCounters([[evDate(backIso),e.equipment]].filter(x=>x[0]&&x[1]));
    showToast(`${e.equipment||'Unit'} back in service ${evWhen(backIso)} ✓ — reports updated`);await evLoadRecent();if(opPage==='events')opRenderEvents();else opDraw();return true;}
  catch(er){if(btn){btn.disabled=false;btn.textContent=t;}showToast('Could not save: '+er.message,'error');return false;}}
function evTodayCard(){const out=opEv.filter(evIsOpen);if(out.length)setTimeout(evRtsFill,0);const rec=opEv.filter(e=>evDate(e.event_at)>=opAdd(opToday(),-2)).slice(0,5);
  if(evErr||(!out.length&&!rec.length))return '';
  return `<section class="dl-card">${dlHead('power','Trips & events','last 3 days',`<button type="button" class="dl-btn" onclick="opGo('events')">Events log ›</button>`)}<div class="td-pad">
    ${out.length?`<div class="rts-wrap"><div class="rts-h">Out of service — confirm the return to service</div><div data-rts><div class="mr-note">Looking for the start-up time…</div></div></div>`:''}
    ${rec.filter(e=>!out.includes(e)).map(e=>`<div class="op-todo ok" onclick="evEdit(${e.id})"><b><span class="ev-ty ${evCls(e.kind)}">${escapeHtml(e.kind)}</span> ${escapeHtml(e.equipment||'Plant')}</b><span>${escapeHtml(evWhen(e.event_at))}${e.cause?' · '+escapeHtml(e.cause):''}</span><i>→</i></div>`).join('')}</div></section>`;}
// ── CHANGEOVER
function opRenderCO(){
  const t=opToday();const ce=opCanEnter();const E=escapeHtml;
  const card=g=>{const d=opDue(g,t);const r=opRecommend(g);const last=d.last;const duty=r.duty;
    const mem=(g.members||[]).map(c=>`<div class="op-m ${duty.includes(c)?'duty':''}"><span>${duty.includes(c)?'● Duty':'○ Standby'}</span><b>${E(opShort(c))}</b><small>${r.hrs[c]!=null?opFmt(r.hrs[c],0)+' h':'—'}</small></div>`).join('');
    const hist=opCO.filter(c=>c.grp===g.grp).slice(0,5);
    return `<div class="op-cg ${d.state}"><div class="op-co-h"><div><b>${E(g.name)}</b><small>${E(g.system||'')}${g.system?' · ':''}${g.weekday!=null?'every '+OP_WD[g.weekday]+(+g.interval_days>7?' (every '+g.interval_days+' days)':''):'no day set'} · ${g.duty_n||1} on duty</small></div>
        <span class="op-tag ${d.state}">${d.state==='late'?'Overdue '+d.late+'d':d.state==='today'?'Due today':d.state==='later'?'Next '+E(opDL(d.due)):'Off'}</span></div>
      <div class="op-ms">${mem}</div>
      ${r.stop.length?`<div class="op-co-a"><span class="mr-note">Suggested:</span><span class="op-stop">■ ${r.stop.map(opShort).map(E).join(', ')}</span><span class="op-arr">→</span><span class="op-start">▶ ${r.start.map(opShort).map(E).join(', ')}</span></div>`:`<div class="op-co-a"><span class="op-nc">✓ ${E(r.why||'No change needed')}</span></div>`}
      <div class="op-last">${last?`Last: <b>${E(opDL(last.done_date))}</b> by ${E(last.done_by||'—')}${last.outside_hours?' · <span class="op-warn-t">outside working hours</span>':''}`:'No changeover recorded yet.'}</div>
      <div class="op-gb">${ce?`<button class="btn sm${d.state==='today'||d.state==='late'?' primary':''}" type="button" onclick="opCOOpen('${g.grp}')">Record changeover</button>`:''}
        ${hist.length?`<details class="op-hist"><summary>History (${opCO.filter(c=>c.grp===g.grp).length})</summary>${hist.map(c=>`<div>${E(opDL(c.done_date))} · ${E(new Date(c.done_at).toLocaleTimeString('en-GB',{hour:'2-digit',minute:'2-digit'}))} — ${(c.stopped||[]).length?E((c.stopped||[]).map(opShort).join(', '))+' → '+E((c.started||[]).map(opShort).join(', ')):'checked — no change'} <small>${E(c.done_by||'')}${c.remarks?' · '+E(c.remarks):''}</small></div>`).join('')}</details>`:''}</div></div>`;};
  const act=opGroups.filter(g=>g.active!==false);const st=act.map(g=>opDue(g,t).state);const nDue=st.filter(x=>x==='today').length,nLate=st.filter(x=>x==='late').length;
  const nxt=act.map(g=>opDue(g,t)).filter(x=>x.state==='later').sort((a,b)=>a.due.localeCompare(b.due))[0];const wc=opWorkCheck();const w=wc.w;
  const byDay={};act.forEach(g=>{const k=g.weekday==null?7:+g.weekday;(byDay[k]=byDay[k]||[]).push(g);});
  const order=[...Array(7).keys()].map(i=>(opWdOf(t)+i)%7).concat(7);
  opEl('op-body').innerHTML=`<div class="dl-bar co-bar"><h1>Changeover</h1>
      <span class="dl-chip${nLate?' bad':nDue?' due':' g'}">${nLate?nLate+' overdue':nDue?nDue+' due today':'Nothing due today'}</span>${nLate&&nDue?`<span class="dl-chip due">${nDue} due today</span>`:''}
      ${nxt?`<span class="dl-sub">Next: <b>${E(opDL(nxt.due))}</b></span>`:''}<span class="dl-sub co-wh">${wc.ok?'● Working hours now':'○ Outside working hours'} · ${E((w.days||[]).map(d=>OP_WD[d].slice(0,3)).join(' '))} ${E(w.from||'')}–${E(w.to||'')}</span></div>
    <div class="dl-sub co-tip">The suggestion puts the units with the <b>fewest running hours</b> on duty. Changeovers are done in the morning during working hours — anything recorded outside them is flagged.</div>
    ${order.filter(k=>byDay[k]).map(k=>`<section class="dl-card">${dlHead('cal',(k===7?'No day set':OP_WD[k])+(k===opWdOf(t)?' <span class="dl-chip due">Today</span>':''),byDay[k].length+' group'+(byDay[k].length>1?'s':''))}<div class="op-cgs">${byDay[k].map(card).join('')}</div></section>`).join('')||`<section class="dl-card"><div class="td-pad mr-note">No changeover groups yet${opCanSetup()?' — add them in <a href="#" onclick="opGo(\'setup\');return false">Setup</a>.':'.'}</div></section>`}`;
}
let opCOg=null;
function opCOOpen(grp){
  const sb=opEl('op-co-save');sb.onclick=()=>opCOSave(sb);sb.textContent='Save changeover';
  const g=opGroups.find(x=>x.grp===grp);if(!g)return;opCOg=g;const r=opRecommend(g);const now=new Date();const wc=opWorkCheck(now);
  const local=new Date(now.getTime()-now.getTimezoneOffset()*6e4).toISOString().slice(0,16);
  opEl('op-co-title').textContent=g.name;
  opEl('op-co-body').innerHTML=`<div class="op-row2"><label>Date & time<input type="datetime-local" id="op-co-at" value="${local}" max="${local}" onchange="opCOCheckTime()"></label><div id="op-co-wh" class="op-wh ${wc.ok?'ok':''}"></div></div>
    <div class="op-sub">After the changeover — tap to set Duty / Standby, and enter each unit's hour counter</div>
    <table class="op-t op-cot"><thead><tr><th>Unit</th><th>Now</th><th>After</th><th>Hour counter</th></tr></thead><tbody>${(g.members||[]).map(c=>{const l=opLatest(c);return `<tr data-c="${escapeHtml(c)}"><td><b>${escapeHtml(opEqName(c))}</b></td><td>${r.duty.includes(c)?'<span class="op-dt">Duty</span>':'<span class="op-sb">Standby</span>'}</td>
      <td><button type="button" class="op-sw ${r.next.includes(c)?'duty':''}" onclick="this.classList.toggle('duty');this.textContent=this.classList.contains('duty')?'Duty':'Standby';opCOSum()">${r.next.includes(c)?'Duty':'Standby'}</button></td>
      <td><input class="op-in" inputmode="decimal" data-c="${escapeHtml(c)}" value="${l?l.h:''}" placeholder="counter"><small>${l?'last '+escapeHtml(opDL(l.d)):''}</small></td></tr>`;}).join('')}</tbody></table>
    <div id="op-co-sum" class="op-co-sum"></div>
    <label class="op-lab">Remarks<textarea id="op-co-rem" rows="2" placeholder="Optional"></textarea></label>`;
  opCOCheckTime();opCOSum();opEl('op-co-bg').classList.add('show');
}
function opCOCheckTime(){const v=opEl('op-co-at').value;const d=v?new Date(v):new Date();const wc=opWorkCheck(d);const el=opEl('op-co-wh');const w=wc.w;
  el.className='op-wh '+(wc.ok?'ok':'bad');el.innerHTML=wc.ok?'✓ Within working hours':`⚠ Outside working hours (${escapeHtml((w.days||[]).map(x=>OP_WD[x].slice(0,3)).join(' '))} ${escapeHtml(w.from)}–${escapeHtml(w.to)}) — it will be flagged`;}
function opCOSum(){const g=opCOg;const duty=opDuty(g);const after=[...document.querySelectorAll('#op-co-body tr[data-c]')].filter(tr=>tr.querySelector('.op-sw').classList.contains('duty')).map(tr=>tr.dataset.c);
  const stop=duty.filter(x=>!after.includes(x)),start=after.filter(x=>!duty.includes(x));const n=g.duty_n||1;
  opEl('op-co-sum').innerHTML=(after.length!==n?`<span class="op-bad">${after.length} on duty — this group normally runs ${n}.</span> `:'')+(stop.length||start.length?`■ Stop <b>${escapeHtml(stop.map(opShort).join(', ')||'—')}</b> → ▶ Start <b>${escapeHtml(start.map(opShort).join(', ')||'—')}</b>`:'✓ <b>No change</b> — will be recorded as checked (hour counters saved).');}
async function opCOSave(btn){
  const g=opCOg;if(!g)return;const duty=opDuty(g);
  const after=[...document.querySelectorAll('#op-co-body tr[data-c]')].filter(tr=>tr.querySelector('.op-sw').classList.contains('duty')).map(tr=>tr.dataset.c);
  const stop=duty.filter(x=>!after.includes(x)),start=after.filter(x=>!duty.includes(x));
  if(!stop.length&&!start.length&&!confirm('No unit changes. Record this as “checked — no change” with the hour counters?'))return;
  const v=opEl('op-co-at').value;const at=v?new Date(v):new Date();if(at>new Date(Date.now()+6e4)){showToast('The time cannot be in the future.','error');return;}
  const wc=opWorkCheck(at);if(!wc.ok&&!confirm('This changeover is outside the official working hours. Record it anyway? It will be flagged.'))return;
  const readings={};let bad=0;document.querySelectorAll('#op-co-body input.op-in').forEach(i=>{const n=opNum(i.value);if(n!=null){readings[i.dataset.c]=n;const l=opLatest(i.dataset.c);if(l&&n<l.h)bad++;}});
  if(bad&&!confirm(bad+' hour counter(s) are lower than the last reading. Save anyway?'))return;
  const day=opISO(at);if(btn){btn.disabled=true;btn.textContent='Saving…';}
  try{
    const rec={grp:g.grp,done_at:at.toISOString(),done_date:day,stopped:stop,started:start,readings,outside_hours:!wc.ok,done_by:currentUser?.name||'',remarks:opEl('op-co-rem').value.trim()||null};
    const res=await sbFetch('qas2_op_changeovers','POST',rec);opCO.unshift(Array.isArray(res)&&res[0]?res[0]:rec);
    const hrs=Object.entries(readings).filter(([c,h])=>opReadingOn(c,day)!==h).map(([c,h])=>({equip_code:c,reading_date:day,hours:h,source:'changeover',updated_by:currentUser?.name||'',updated_at:new Date().toISOString()}));
    if(hrs.length){await sbUpsert('qas2_op_hours',hrs,'equip_code,reading_date');hrs.forEach(r=>{const i=opHrs.findIndex(h=>h.equip_code===r.equip_code&&h.reading_date===r.reading_date);if(i>=0)opHrs[i]=r;else opHrs.push(r);});opHrs.sort((a,b)=>a.reading_date.localeCompare(b.reading_date));}
    opEl('op-co-bg').classList.remove('show');showToast((stop.length?`Changeover recorded: ${stop.map(opShort).join(', ')} → ${start.map(opShort).join(', ')}`:'Recorded: checked — no change')+(wc.ok?'':' (flagged: outside working hours)'));opDraw();
  }catch(e){showToast('Save failed: '+e.message,'error');}
  if(btn){btn.disabled=false;btn.textContent='Save changeover';}
}
// ── DAILY LOG (one entry per day, 24 h) — every daily figure the monthly report needs
// kind = group, mode: daily (value for the day) · totalizer (running total → increase) · level (snapshot → change)
const OP_LOG_GROUPS=[['power','⚡ Power generation','Section 3.1.5'],['gas','🔥 Fuel gas','Section 3.1.7'],['diesel','🛢 Diesel (fuel oil) tanks','Sections 3.1.8 & 3.1.9'],['fuel','⛽ Other fuel','' ],['water','💧 Water consumption',''],['level','📏 Tank levels','Section 3.1.9'],['h2','🧪 Hydrogen plant','Section 3.1.10']];
const OP_KINDS=[['power','Power'],['gas','Fuel gas'],['diesel','Diesel tank'],['fuel','Other fuel'],['water','Water consumption'],['level','Tank level'],['h2','Hydrogen']];
let opOps=[];   // qas2_mr_ops_daily rows (starts / trips, and older values)
function opKindOf(m){return OP_LOG_GROUPS.some(g=>g[0]===m.kind)?m.kind:'water';}
// result for one day. daily → v · totalizer → v = increase · level → lvl and ch (change since the previous reading)
function opMDay(rd,m,d,cur){const v=cur!==undefined?cur:dpcVal(rd,m.code,d);if(v==null)return null;
  if(m.mode==='daily')return {v,days:1};const p=dpcPrev(rd,m.code,d);
  if(m.mode==='level')return {lvl:v,ch:p?v-opNum(p.value):null,days:p?opDays(p.reading_date,d):null};
  if(!p)return {v:null,first:1};return {v:v-opNum(p.value),days:opDays(p.reading_date,d)};}
// diesel used = the drops in tank level (a rise is a refill and is not counted)
function opUsed(c){return c&&c.ch!=null&&c.ch<0?-c.ch:c&&c.ch!=null?0:null;}
function opLogAvg7(rd,m,d){const a=[];for(let i=1;i<=7;i++){const c=opMDay(rd,m,opAdd(d,-i));const v=m.mode==='level'?(m.kind==='diesel'?opUsed(c):null):c&&c.days===1?c.v:null;if(v!=null&&v>=0&&(m.mode!=='level'||c.days===1))a.push(v);}return a.length>=3?a.reduce((s,x)=>s+x,0)/a.length:null;}
function opLogCell(m,cur,d){
  if(cur==null)return '—';const c=opMDay(opRd,m,d,cur);const dg=opDg(m);
  const flag=v=>{const a=opLogAvg7(opRd,m,d);if(!(a>0)||v==null)return '';const dv=(v-a)*100/a;return Math.abs(dv)>=40?`<small class="dpc-f" title="7-day average ${opFmt(a,1)}">${dv>0?'▲':'▼'} ${opFmt(Math.abs(dv),0)}% vs 7-day avg</small>`:'';};
  if(m.mode==='level'){if(c.ch==null)return '<span class="mr-note">first reading</span>';
    if(m.kind==='diesel')return c.ch>0?`<span class="op-ok2">▲ ${opFmt(c.ch,dg)} refill</span>`:`<span title="Consumed since the previous reading">▼ ${opFmt(-c.ch,dg)}</span>`+(c.days>1?`<small>${c.days} days</small>`:'')+(c.days===1?flag(-c.ch):'');
    return `<span class="mr-note">${c.ch>0?'▲ +':c.ch<0?'▼ ':''}${opFmt(c.ch,dg)}</span>`;}
  if(c.first)return '<span class="mr-note">first reading</span>';
  if(c.v<0)return `<span class="op-bad">${opFmt(c.v,1)}</span><small class="dpc-f bad">below previous reading</small>`;
  return opFmt(c.v,1)+(c.days>1?`<small>${c.days} days</small>`:'')+(c.days===1?flag(c.v):'');}
function opOpsOn(d){return opOps.find(r=>r.report_date===d)||null;}
function opLogEquip(){return opEq.filter(e=>e.in_report!==false);}
// ══ DAILY SUMMARY — a ready WhatsApp message for the day (power, trips & events, milestones, activities)
function dsModal(id,title,body,foot,wide){let bg=document.getElementById(id);if(!bg){bg=document.createElement('div');bg.className='modal-bg';bg.id=id;document.body.appendChild(bg);bg.addEventListener('click',e=>{if(e.target===bg)bg.classList.remove('show');});}
  bg.innerHTML=`<div class="modal" style="max-width:${wide||760}px;width:96vw"><div class="modal-head"><h3>${title}</h3><button onclick="document.getElementById('${id}').classList.remove('show')" aria-label="Close">&times;</button></div><div class="modal-body">${body}${foot?`<div class="ds-foot">${foot}</div>`:''}</div></div>`;bg.classList.add('show');return bg;}
function dsOpen(d){d=d||opToday();dsModal('ds-bg','Daily summary — WhatsApp',`<div class="ds-top"><label class="dl-d">${dlSvg('cal',15)}<input type="date" id="ds-d" value="${d}" max="${opToday()}" onchange="dsBuild()"></label>
  <label class="wk-ck"><input type="checkbox" id="ds-act" checked onchange="dsBuild()"> Activities from the daily reports</label><span class="dl-sub" id="ds-st"></span></div>
  <textarea id="ds-out" class="ds-out" spellcheck="false"></textarea><div class="dl-sub">You can edit the message before sending.</div>`,
  `<span style="flex:1"></span><button class="btn" type="button" onclick="dsWa()">Open WhatsApp</button><button class="btn primary" type="button" onclick="dsCopy()">Copy message</button>`);dsBuild();}
async function dsBuild(){const d=opEl('ds-d').value;const out=opEl('ds-out');const st=opEl('ds-st');st.textContent='Building…';
  const act=opShown(opMeters);const D=new Date(d+'T12:00:00').toLocaleDateString('en-GB',{weekday:'short',day:'2-digit',month:'short',year:'numeric'});
  const L=[`*QAS2 – Daily Operations Summary*`,D,''];
  // power
  const G=act.filter(dpcIsGross);const g=dpcGross(opRd,act,d);const nm=act.find(m=>m.code===DPC_NET);const nc=nm&&opMDay(opRd,nm,d);const n=nc&&nc.v!=null?nc.v:null;
  if(G.length){L.push('*Power generation*');if(g!=null){L.push(`• Gross: ${opFmt(g,0)} MWh`+(n!=null?` · Net export: ${opFmt(n,0)} MWh`:'')+(g>0&&n!=null?` · Aux: ${opFmt((g-n)*100/g,2)}%`:''));
      const us=G.map(m=>{const v=dpcVal(opRd,m.code,d);return v!=null?`${opHrShort(m)} ${opFmt(v,0)}`:null;}).filter(Boolean);if(us.length)L.push('• '+us.join(' · '));}else L.push('• Not entered yet');
    const fp=act.find(m=>m.code==='FG-PRESS');const fv=fp&&dpcVal(opRd,fp.code,d);if(fv)L.push(`• Fuel gas pressure: ${opFmt(fv,1)} barg`);L.push('');}
  // trips & events of the day, units still out
  const evs=opEv.filter(e=>evDate(e.event_at)===d&&e.kind!=='Milestone').sort((a,b)=>new Date(a.event_at)-new Date(b.event_at));
  const backs=opEv.filter(e=>e.back_at&&evDate(e.back_at)===d&&evDate(e.event_at)!==d);
  L.push('*Trips & events*');if(!evs.length&&!backs.length)L.push('• No trips or events');
  evs.forEach(e=>L.push(`• ${e.equipment||'Plant'} ${e.kind.toLowerCase()}${e.cause?' – '+wkShort(e):''} – ${evTime(e.event_at)}${e.back_at?` · synchronized ${evDate(e.back_at)===d?evTime(e.back_at):wkDD(e.back_at)+', '+evTime(e.back_at)}`:/Trip|shutdown/i.test(e.kind)?' · out of service':''}`));
  backs.forEach(e=>L.push(`• ${e.equipment||'Plant'} back in service after the ${e.kind.toLowerCase()} of ${wkDD(e.event_at)} – synchronized ${evTime(e.back_at)}`));
  const outN=opEv.filter(e=>evIsOpen(e)&&evDate(e.event_at)<=d).map(e=>e.equipment||'Plant');if(outN.length)L.push(`• Out of service: ${[...new Set(outN)].join(', ')}`);L.push('');
  const ms=opEv.filter(e=>e.kind==='Milestone'&&evDate(e.event_at)===d);if(ms.length){L.push('*Milestones*');ms.forEach(e=>L.push(`• ${e.equipment||'Plant'} – ${e.cause||'milestone'} – ${evTime(e.event_at)}`));L.push('');}
  // activities (clean wording, one line each, grouped by system)
  if(opEl('ds-act').checked){let rs=[];try{rs=(await fetchReportsByDate(d))||[];}catch(e){}
    const seen=new Set(),by=new Map();rs.forEach(r=>(drShowItems(r)||[]).forEach(x=>{const t=wkClean(x.act,110);if(!t||t.length<6)return;const k=t.toLowerCase().slice(0,50);if(seen.has(k))return;seen.add(k);const sys=String(x.sys||'').trim()||'General';const st=x.st?wkStMap(x.st):'';(by.get(sys)||by.set(sys,[]).get(sys)).push(t+(st&&st!=='Ongoing'?` (${st})`:''));}));
    if(by.size){L.push('*Main activities*');let n=0;for(const [sys,ts] of by){for(const t of ts){if(n>=12)break;L.push(`• ${/^general$/i.test(sys)||t.toLowerCase().includes(sys.toLowerCase())?'':sys+': '}${t}`);n++;}}if(seen.size>12)L.push(`• … and ${seen.size-12} more in the daily reports`);L.push('');}
    st.textContent=rs.length?`${rs.length} daily report${rs.length>1?'s':''} read`:'No daily reports for this day yet';}else st.textContent='';
  L.push('_Prepared by '+(currentUser?.name||'')+'_');out.value=L.join('\n').replace(/\n{3,}/g,'\n\n');}
async function dsCopy(){const t=opEl('ds-out').value;try{await navigator.clipboard.writeText(t);showToast('Copied — paste it in the WhatsApp group ✓');}catch(e){opEl('ds-out').select();document.execCommand('copy');showToast('Copied ✓');}}
function dsWa(){window.open('https://wa.me/?text='+encodeURIComponent(opEl('ds-out').value),'_blank');}
// ══ DAILY LOG — export a month to Excel (daily summary, hourly power, every reading)
async function dlExport(month,btn){month=month||opDate.slice(0,7);const t=btn&&btn.textContent;if(btn){btn.disabled=true;btn.textContent='Preparing…';}
  try{const ExcelJS=await loadLib('excel');const wb=new ExcelJS.Workbook();wb.creator='QAS2 CORE';wb.company='Wahat Al Wusta Maintenance Co.';wb.created=new Date();
    const act=opShown(opMeters);const G=act.filter(dpcIsGross),net=act.find(m=>m.code===DPC_NET);const oth=act.filter(m=>!dpcIsGross(m)&&m!==net);
    const days=[];for(let x=month+'-01';x.slice(0,7)===month&&x<=opToday();x=opAdd(x,1))days.push(x);
    const eqs=opEq.filter(e=>e.track!==false&&e.in_report!==false);const title=mrMonthLabel(month,true);
    const NAVY='FF1F3864',font={name:'Arial',size:10};
    const head=(ws,cols,ttl)=>{ws.mergeCells(1,1,1,Math.max(cols.length,4));const c=ws.getCell(1,1);c.value=`QAS2 — ${ttl} — ${title}`;c.font={name:'Arial',size:13,bold:true,color:{argb:NAVY}};
      ws.getCell(2,1).value=`Wahat Al Wusta Maintenance Co. · exported ${new Date().toLocaleString('en-GB')} by ${currentUser?.name||''}`;ws.getCell(2,1).font={name:'Arial',size:9,color:{argb:'FF64748B'}};
      const r=ws.getRow(4);cols.forEach((h,i)=>{const x=r.getCell(i+1);x.value=h;x.font={name:'Arial',size:10,bold:true,color:{argb:'FFFFFFFF'}};x.fill={type:'pattern',pattern:'solid',fgColor:{argb:NAVY}};x.alignment={vertical:'middle',horizontal:i?'center':'left',wrapText:true};x.border={bottom:{style:'thin',color:{argb:'FFCBD5E1'}}};});r.height=32;
      ws.views=[{state:'frozen',xSplit:1,ySplit:4}];};
    const body=(ws,rows,fmts)=>{rows.forEach((v,i)=>{const r=ws.getRow(5+i);v.forEach((x,j)=>{const c=r.getCell(j+1);c.value=x;c.font=font;if(j&&fmts&&fmts[j])c.numFmt=fmts[j];c.border={bottom:{style:'hair',color:{argb:'FFE2E8F0'}}};});if(i%2)r.eachCell(c=>c.fill={type:'pattern',pattern:'solid',fgColor:{argb:'FFF8FAFC'}});});};
    const total=(ws,nRows,cols,sumCols,label)=>{const r=ws.getRow(5+nRows);r.getCell(1).value=label||'Total';cols.forEach((_,j)=>{if(!j)return;const c=r.getCell(j+1);if(sumCols.includes(j)){const L=ws.getColumn(j+1).letter;c.value={formula:`SUM(${L}5:${L}${4+nRows})`};}});r.eachCell({includeEmpty:true},c=>{c.font={name:'Arial',size:10,bold:true};c.fill={type:'pattern',pattern:'solid',fgColor:{argb:'FFEEF3F9'}};c.border={top:{style:'thin',color:{argb:NAVY}}};});};
    // 1. daily summary
    const valOf=(m,d)=>{const c=opMDay(opRd,m,d);if(!c)return null;if(m.mode==='level')return c.lvl;return c.v!=null&&c.v>=0?c.v:null;};
    const cols=['Date',...G.map(m=>opHrShort(m)+'\n(MWh)'),'Gross\n(MWh)',...(net?['Net export\n(MWh)','Auxiliary\n(MWh)','Auxiliary\n(%)']:[]),...oth.map(m=>m.name+'\n('+(m.mode==='level'?(m.unit||'')+' level':m.mode==='totalizer'?(m.unit||'')+' used':(m.unit||''))+')'),...eqs.map(e=>e.code+'\nrun hours')];
    const fm=['dd-mmm-yyyy',...G.map(()=>'#,##0.0'),'#,##0.0',...(net?['#,##0.0','#,##0.0','0.00%']:[]),...oth.map(m=>m.mode==='level'?(opDg(m)?'0.'+'0'.repeat(opDg(m)):'#,##0'):'#,##0.0'),...eqs.map(()=>'0.0')];
    const rows=days.map(d=>{const u=G.map(m=>dpcVal(opRd,m.code,d));const g=u.some(v=>v!=null)?u.reduce((s,v)=>s+(v||0),0):null;const n=net?dpcVal(opRd,net.code,d):null;const a=g!=null&&n!=null?g-n:null;
      return [new Date(d+'T00:00:00Z'),...u,g,...(net?[n,a,g>0&&a!=null?a/g:null]:[]),...oth.map(m=>valOf(m,d)),...eqs.map(e=>{const h=opHoursOnDay(e.code,d);return h&&h.h!=null?h.h:null;})];});
    const ws=wb.addWorksheet('Daily summary');head(ws,cols,'Daily Log');body(ws,rows,fm);
    const sumCols=[];cols.forEach((c,j)=>{if(!j)return;if(/MWh|used|run hours/.test(c)||(j>G.length+(net?4:1)&&!/level|%|barg/.test(c)))sumCols.push(j);});
    total(ws,rows.length,cols,sumCols,'Month total');ws.getColumn(1).width=14;cols.forEach((c,j)=>{if(j)ws.getColumn(j+1).width=Math.min(22,Math.max(11,String(c).split('\n')[0].length+3));});
    // 2. hourly power
    const H=opHrMeters(act);if(H.length&&days.some(d=>H.some(m=>opMHours(m.code,d)))){const HG=H.filter(dpcIsGross),hn=H.find(m=>m.code===DPC_NET);
      const hc=['Date','Hour',...HG.map(m=>opHrShort(m)+'\n(MWh)'),'Gross\n(MWh)',...(hn?['Auxiliary\n(MWh)','Net export\n(MWh)']:[])];const hr=[];
      days.forEach(d=>{if(!H.some(m=>opMHours(m.code,d)))return;const gh=HG.map(m=>opMHours(m.code,d)||[]),nh=hn?opMHours(hn.code,d)||[]:[];
        for(let h=0;h<24;h++){const v=gh.map(a=>a[h]==null?null:+a[h]);const g=v.reduce((s,x)=>s+(x||0),0);const n=hn&&nh[h]!=null?+nh[h]:null;hr.push([new Date(d+'T00:00:00Z'),String(h).padStart(2,'0')+':00–'+String(h+1).padStart(2,'0')+':00',...v,g,...(hn?[n!=null?g-n:null,n]:[])]);}});
      const w2=wb.addWorksheet('Hourly power');head(w2,hc,'Hourly power');body(w2,hr,['dd-mmm-yyyy','@',...hc.slice(2).map(()=>'#,##0.0')]);w2.getColumn(1).width=14;w2.getColumn(2).width=14;hc.forEach((c,j)=>{if(j>1)w2.getColumn(j+1).width=12;});}
    // 3. every reading as typed
    const rc=['Date','Code','Line','Unit','How it is read','Value','Entered by'];const rr=opRd.filter(r=>r.reading_date.slice(0,7)===month).sort((a,b)=>a.reading_date.localeCompare(b.reading_date)||a.meter_code.localeCompare(b.meter_code)).map(r=>{const m=opMeters.find(x=>x.code===r.meter_code)||{};return [new Date(r.reading_date+'T00:00:00Z'),r.meter_code,m.name||'',m.unit||'',m.mode==='level'?'level':m.mode==='totalizer'?'meter reading':'value for the day',opNum(r.value),r.updated_by||''];});
    const w3=wb.addWorksheet('Readings as entered');head(w3,rc,'Readings as entered');body(w3,rr,['dd-mmm-yyyy','@','@','@','@','#,##0.###','@']);[14,12,34,10,18,14,22].forEach((w,i)=>w3.getColumn(i+1).width=w);
    const buf=await wb.xlsx.writeBuffer();const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([buf],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}));a.download=`QAS2_Daily_Log_${month}.xlsx`;document.body.appendChild(a);a.click();a.remove();
    showToast('Excel file ready ✓','success');}
  catch(e){showToast('Could not export: '+e.message,'error');}finally{if(btn){btn.disabled=false;btn.textContent=t;}}}
// ══ PLANT DASHBOARD — the month at a glance for the manager (read only)
let dbMonth='',dbCharts=[];
async function opRenderDash(){const B=opEl('op-body');if(!dbMonth)dbMonth=opToday().slice(0,7);const month=dbMonth;const E=escapeHtml;
  dbCharts.forEach(c=>{try{c.destroy();}catch(e){}});dbCharts=[];
  const act=opShown(opMeters);const G=act.filter(dpcIsGross),net=act.find(m=>m.code===DPC_NET);
  const days=[];for(let x=month+'-01';x.slice(0,7)===month&&x<=opToday();x=opAdd(x,1))days.push(x);
  const uv=(c,d)=>dpcVal(opRd,c,d);
  const gD=days.map(d=>{const v=G.map(m=>uv(m.code,d));return v.some(x=>x!=null)?v.reduce((s,x)=>s+(x||0),0):null;});const nD=days.map(d=>net?uv(net.code,d):null);
  const aD=days.map((d,i)=>gD[i]>0&&nD[i]!=null?(gD[i]-nD[i])*100/gD[i]:null);
  const sum=a=>a.reduce((s,x)=>s+(x||0),0);const gT=sum(gD),nT=sum(nD);const aAvg=gT>0&&nD.some(x=>x!=null)?(gT-nT)*100/gT:null;
  let ev=[];try{const r=mrRange(month);ev=(await sbFetch(`qas2_op_events?select=*&deleted_at=is.null&event_at=gte.${r.from}&event_at=lt.${opAdd(r.to,1)}&order=event_at.asc`))||[];}catch(e){}
  if(opPage!=='dash')return;
  const EV=ev.filter(e=>e.kind!=='Milestone'),MS=ev.filter(e=>e.kind==='Milestone');const trips=EV.filter(e=>e.kind==='Trip');const starts=EV.reduce((n,e)=>n+(e.kind==='Start-up'||e.back_at?1:0),0);
  const down=EV.filter(e=>!['Start-up','Planned shutdown'].includes(e.kind)).reduce((s,e)=>s+(evDown(e)||0),0);
  const dsl=act.filter(m=>m.kind==='diesel');let dUsed=null;dsl.forEach(m=>days.forEach(d=>{const u=opUsed(opMDay(opRd,m,d));if(u!=null)dUsed=(dUsed||0)+u;}));
  const cons=code=>{const m=act.find(x=>x.code===code);if(!m)return null;let s=null;days.forEach(d=>{const c=opMDay(opRd,m,d);if(c&&c.v!=null&&c.v>=0&&c.days===1)s=(s||0)+c.v;});return s;};
  const h2=act.filter(m=>m.kind==='h2'&&m.mode!=='level');let h2T=null;h2.forEach(m=>days.forEach(d=>{const c=opMDay(opRd,m,d);if(c&&c.v!=null&&c.v>=0)h2T=(h2T||0)+c.v;}));
  const eqs=opEq.filter(e=>e.track!==false&&e.in_report!==false);const rh=eqs.map(e=>({c:e.code,h:opMonthHours(e.code,month)}));
  const k=(v,l,u,cls,dg)=>`<div class="db-k ${cls||''}"><span>${l}</span><b>${v==null?'—':opFmt(v,dg==null?0:dg)}${u&&v!=null?`<small>${u}</small>`:''}</b></div>`;
  const byUnit={};trips.forEach(e=>{const u=e.equipment||'Plant';byUnit[u]=(byUnit[u]||0)+1;});
  B.innerHTML=`<div class="dl-bar co-bar"><h1>Plant dashboard</h1><span class="dl-sub">${E(mrMonthLabel(month,true))} · read only</span>
      <div class="evx-act"><input type="month" class="db-m" value="${month}" max="${opToday().slice(0,7)}" onchange="dbMonth=this.value;opRenderDash()" aria-label="Month"><button type="button" class="dl-btn" onclick="dlExport(dbMonth,this)">Export to Excel</button></div></div>
    <div class="db-ks">${k(gT||null,'Gross generation','MWh')}${net?k(nT||null,'Net export','MWh')+k(aAvg,'Auxiliary','%','',2):''}${k(trips.length,'Trips','',trips.length?'bad':'')}${k(starts,'Starts')}${k(down?down:0,'Unplanned downtime','h',down?'warn':'',1)}${dsl.length?k(dUsed,'Diesel used',dsl[0].unit||''):''}${act.some(m=>m.code==='DM')?k(cons('DM'),'Demin water','m³'):''}${h2.length?k(h2T,'H₂ produced','m³'):''}</div>
    <div class="db-grid">
      <section class="dl-card db-wide">${dlHead('power','Daily generation','gross and net export, MWh')}<div class="db-c"><canvas id="db-c1"></canvas></div></section>
      <section class="dl-card">${dlHead('power','Generation by unit','MWh per day')}<div class="db-c"><canvas id="db-c2"></canvas></div></section>
      <section class="dl-card">${dlHead('read','Auxiliary consumption','% of gross, per day')}<div class="db-c"><canvas id="db-c3"></canvas></div></section>
      <section class="dl-card">${dlHead('hours','Running hours this month','hours per unit')}<div class="db-c"><canvas id="db-c4"></canvas></div></section>
      <section class="dl-card">${dlHead('read','Diesel tank levels',(dsl[0]&&dsl[0].unit)||'')}<div class="db-c"><canvas id="db-c5"></canvas></div></section>
      <section class="dl-card db-wide">${dlHead('power','Trips, shutdowns and milestones',`${EV.length} event${EV.length===1?'':'s'} · ${MS.length} milestone${MS.length===1?'':'s'}`,`<button type="button" class="dl-btn" onclick="evMonth='${month}';opGo('events')">Events log ›</button>`)}<div class="td-pad">
        ${Object.keys(byUnit).length?`<div class="db-tu">${Object.entries(byUnit).sort((a,b)=>b[1]-a[1]).map(([u,n])=>`<span><b>${E(u)}</b> ${n} trip${n>1?'s':''}</span>`).join('')}</div>`:''}
        ${ev.length?`<table class="dl-t db-t"><thead><tr><th>Date</th><th>Unit</th><th>Event</th><th>Cause / milestone</th><th>Back in service</th></tr></thead><tbody>${ev.map(e=>`<tr><td>${E(opDL(evDate(e.event_at)))} ${E(evTime(e.event_at))}</td><td style="text-align:left"><b>${E(e.equipment||'Plant')}</b></td><td style="text-align:left"><span class="ev-ty ${evCls(e.kind)}">${E(e.kind)}</span></td><td style="text-align:left">${E(e.cause||'—')}</td><td>${e.kind==='Milestone'||e.kind==='Start-up'?'':e.back_at?E(opDL(evDate(e.back_at))+' '+evTime(e.back_at)):'<span class="op-bad">out of service</span>'}</td></tr>`).join('')}</tbody></table>`:'<div class="mr-note">No events this month.</div>'}</div></section>
    </div>`;
  try{if(!window.Chart)await loadLib('chart');}catch(e){B.querySelectorAll('.db-c').forEach(c=>c.innerHTML='<div class="mr-note" style="padding:20px">Charts could not load — check the connection.</div>');return;}
  if(opPage!=='dash'||dbMonth!==month)return;
  const lab=days.map(d=>+d.slice(8));const NAVY='#1F3864',GRN='#16A34A',PAL=['#1F3864','#2563EB','#0EA5E9','#16A34A','#F59E0B','#9333EA','#DC2626'];
  const base={responsive:true,maintainAspectRatio:false,animation:false,plugins:{legend:{position:'bottom',labels:{boxWidth:10,font:{size:11}}},tooltip:{mode:'index',intersect:false}},scales:{x:{grid:{display:false},ticks:{font:{size:10}}},y:{beginAtZero:true,grid:{color:'#EEF2F7'},ticks:{font:{size:10}}}}};
  const mk=(id,cfg)=>{const c=opEl(id);if(c)dbCharts.push(new Chart(c,cfg));};
  mk('db-c1',{type:'bar',data:{labels:lab,datasets:[{type:'bar',label:'Gross',data:gD,backgroundColor:NAVY,borderRadius:3},...(net?[{type:'line',label:'Net export',data:nD,borderColor:GRN,backgroundColor:GRN,pointRadius:2,tension:.25,spanGaps:true}]:[])]},options:base});
  mk('db-c2',{type:'bar',data:{labels:lab,datasets:G.map((m,i)=>({label:opHrShort(m),data:days.map(d=>uv(m.code,d)),backgroundColor:PAL[i%PAL.length],borderRadius:2}))},options:{...base,scales:{...base.scales,x:{...base.scales.x,stacked:true},y:{...base.scales.y,stacked:true}}}});
  mk('db-c3',{type:'line',data:{labels:lab,datasets:[{label:'Auxiliary %',data:aD,borderColor:'#F59E0B',backgroundColor:'#F59E0B',pointRadius:2,tension:.25,spanGaps:true}]},options:{...base,plugins:{...base.plugins,legend:{display:false}}}});
  mk('db-c4',{type:'bar',data:{labels:rh.map(x=>x.c),datasets:[{label:'Hours',data:rh.map(x=>x.h),backgroundColor:PAL.slice(0,rh.length),borderRadius:3}]},options:{...base,indexAxis:'y',plugins:{...base.plugins,legend:{display:false}},scales:{x:{beginAtZero:true,grid:{color:'#EEF2F7'}},y:{grid:{display:false}}}}});
  mk('db-c5',{type:'line',data:{labels:lab,datasets:dsl.map((m,i)=>({label:m.name.replace(/ level$/i,''),data:days.map(d=>uv(m.code,d)),borderColor:PAL[(i+1)%PAL.length],backgroundColor:PAL[(i+1)%PAL.length],pointRadius:2,tension:.2,spanGaps:true}))},options:{...base,scales:{...base.scales,y:{...base.scales.y,beginAtZero:false}}}});
}
