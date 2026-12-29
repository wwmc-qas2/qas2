// ═════════ HANDOVER REPORT — builder (choose scope, details and sections) ═════════
const HO_SECS=[['verdict','Handover verdict (ready / with conditions / not ready)',true],['kpi','Key figures',true],['charts','Charts',true],['systems','Summary by system',true],['open','Open items — full list',true],['overdue','Overdue items',true],['closed','Closed items',false],['sheets','Annex: one ticket sheet per open item (with photos)',false],['sign','Sign-off',true]];
const HO_TYPES=['Construction → Commissioning','Commissioning → Operations (WWMC)','Mechanical Completion','Ready for Start-up','Custom'];
let hoAll=[],hoGroups=[];
async function generateHandoverReport(){
  const bg=document.getElementById('ho-bg');bg.classList.add('show');document.getElementById('ho-sys').innerHTML='<p class="mr-note">Loading tickets…</p>';
  try{hoAll=await sbFetch('qas2_tickets?select=*&order=no.asc')||[];}catch(e){showToast('Could not load tickets: '+e.message,'error');return;}
  hoGroups=snGroups(hoAll).sort((a,b)=>a.names[0].n.localeCompare(b.names[0].n));
  let sv={};try{sv=JSON.parse(localStorage.getItem('qas2_ho')||'{}');}catch(e){}
  document.getElementById('ho-title').value=sv.title||'Punch List Handover Report';
  document.getElementById('ho-type').innerHTML=HO_TYPES.map(t=>`<option${t===(sv.type||HO_TYPES[0])?' selected':''}>${t}</option>`).join('');
  document.getElementById('ho-from').value=sv.from||'EPC Contractor (CEEC)';document.getElementById('ho-to').value=sv.to||'WWMC Operations';
  document.getElementById('ho-ref').value='';document.getElementById('ho-rem').value='';
  document.getElementById('ho-secs').innerHTML=HO_SECS.map(([k,l,d])=>`<label class="drb-opt"><input type="checkbox" value="${k}" ${(sv.s?sv.s.includes(k):d)?'checked':''}> ${l}</label>`).join('');
  document.querySelectorAll('#ho-pri input').forEach(i=>i.checked=true);document.querySelector('input[name="ho-st"][value="all"]').checked=true;
  document.getElementById('ho-q').value='';hoSysRender();
}
function hoClose(){document.getElementById('ho-bg').classList.remove('show');}
function hoSysRender(){
  const q=(document.getElementById('ho-q').value||'').toLowerCase();const box=document.getElementById('ho-sys');
  const prev=new Set([...box.querySelectorAll('input:checked')].map(i=>i.value));const first=!box.querySelector('input');
  box.innerHTML=hoGroups.map((g,i)=>{const open=g.names.reduce((a,x)=>a+hoAll.filter(t=>t.system_name===x.n&&t.status!=='CLOSED').length,0);const hide=q&&!g.names.some(x=>x.n.toLowerCase().includes(q));
    return `<label class="ho-si"${hide?' style="display:none"':''}><input type="checkbox" value="${i}" ${first||prev.has(String(i))?'checked':''} onchange="hoCount()"><span>${escapeHtml(g.names[0].n)}${g.names.length>1?` <small>+${g.names.length-1} spelling${g.names.length>2?'s':''}</small>`:''}</span><em>${g.total}${open?` · <b>${open} open</b>`:''}</em></label>`;}).join('')||'<p class="mr-note">No tickets yet.</p>';
  hoCount();
}
function hoSysAll(v){document.querySelectorAll('#ho-sys label:not([style*="none"]) input').forEach(i=>i.checked=v);hoCount();}
function hoPick(){
  const gs=[...document.querySelectorAll('#ho-sys input:checked')].map(i=>hoGroups[+i.value]);const names=new Set(gs.flatMap(g=>g.names.map(x=>x.n)));
  const pr=[...document.querySelectorAll('#ho-pri input:checked')].map(i=>i.value);const st=document.querySelector('input[name="ho-st"]:checked')?.value||'all';
  const f=document.getElementById('ho-df').value,t=document.getElementById('ho-dt').value;
  const label=g=>g.names[0].n;const sysOf=new Map();gs.forEach(g=>g.names.forEach(x=>sysOf.set(x.n,label(g))));
  const list=hoAll.filter(x=>names.has(x.system_name)&&pr.includes(x.priority||'C')&&(st==='all'||(st==='open'?x.status!=='CLOSED':x.status==='CLOSED'))&&(!f||String(x.date||'')>=f)&&(!t||String(x.date||'')<=t)).map(x=>({...x,_sys:sysOf.get(x.system_name)||x.system_name}));
  return {list,gs,allSys:gs.length===hoGroups.length};
}
function hoCount(){const {list,gs}=hoPick();const o=list.filter(x=>x.status!=='CLOSED').length;document.getElementById('ho-n').innerHTML=`<b>${list.length}</b> tickets · <b>${o}</b> open · ${gs.length} of ${hoGroups.length} systems`;}
async function hoGenerate(){
  const {list,gs,allSys}=hoPick();if(!list.length){showToast('No tickets match these choices.','error');return;}
  const s=[...document.querySelectorAll('#ho-secs input:checked')].map(i=>i.value);const has=k=>s.includes(k);
  const o={title:document.getElementById('ho-title').value.trim()||'Punch List Handover Report',type:document.getElementById('ho-type').value,from:document.getElementById('ho-from').value.trim(),to:document.getElementById('ho-to').value.trim(),ref:document.getElementById('ho-ref').value.trim(),rem:document.getElementById('ho-rem').value.trim()};
  try{localStorage.setItem('qas2_ho',JSON.stringify({title:o.title,type:o.type,from:o.from,to:o.to,s}));}catch(e){}
  const w=window.open('','_blank');if(!w){showToast('Allow pop-ups for this site to open the report.','error');return;}
  w.document.write('<p style="font-family:Segoe UI,Arial;padding:40px;color:#1F3864;font-size:15px">Building the handover report…</p>');
  try{
    const E=s=>escapeHtml(s==null?'':String(s));const iso=new Date().toISOString().slice(0,10);
    const D=s=>{if(!s)return '–';const d=new Date(String(s).slice(0,10)+'T00:00:00');return isNaN(d)?String(s):d.toLocaleDateString('en-GB',{day:'2-digit',month:'short',year:'numeric'});};
    const age=x=>x.date?Math.max(0,Math.round((new Date(iso)-new Date(String(x.date).slice(0,10)))/864e5)):null;
    const open=list.filter(x=>x.status!=='CLOSED'),closed=list.filter(x=>x.status==='CLOSED'),over=open.filter(isOverdue);
    const oA=open.filter(x=>x.priority==='A'),oB=open.filter(x=>x.priority==='B'),oC=open.filter(x=>(x.priority||'C')==='C');
    const verdict=oA.length?['no','NOT READY FOR HANDOVER',`${oA.length} Priority A (safety critical) item${oA.length===1?' is':'s are'} still open and must be closed first.`]:open.length?['cond','READY WITH CONDITIONS',`No Priority A items open. ${oB.length} B and ${oC.length} C item${oB.length+oC.length===1?' remains':'s remain'} open — to be closed as per the agreed plan.`]:['ok','READY FOR HANDOVER','All punch items in scope are closed.'];
    const pct=list.length?Math.round(closed.length*100/list.length):0;
    const scope=allSys?'All systems':gs.length<=4?gs.map(g=>g.names[0].n).join(', '):gs.length+' systems';
    const docNo='QAS2-HOR-'+iso.replace(/-/g,'');
    const secs=[];
    if(has('verdict'))secs.push(`<div class="vd ${verdict[0]}"><div class="vi">${verdict[0]==='ok'?'✓':verdict[0]==='cond'?'!':'✕'}</div><div><b>${verdict[1]}</b><span>${E(verdict[2])}</span></div><div class="vp"><b>${pct}%</b><span>items closed</span></div></div>`);
    if(has('kpi'))secs.push(`<div class="kpis">${[[list.length,'Items in scope',''],[open.length,'Open','neg'],[closed.length,'Closed','ok'],[over.length,'Overdue',over.length?'neg':''],[oA.length,'Open · A','neg'],[oB.length,'Open · B','warn'],[oC.length,'Open · C','info']].map(([v,l,c])=>`<div class="kpi ${c}"><b>${v}</b><span>${l}</span></div>`).join('')}</div>`);
    // per system
    const bySys=new Map();list.forEach(x=>{const k=x._sys;if(!bySys.has(k))bySys.set(k,[]);bySys.get(k).push(x);});
    const sysRows=[...bySys.entries()].map(([k,L])=>{const op=L.filter(x=>x.status!=='CLOSED');return {k,L,op,a:op.filter(x=>x.priority==='A').length,b:op.filter(x=>x.priority==='B').length,c:op.filter(x=>(x.priority||'C')==='C').length,cl:L.length-op.length,ov:op.filter(isOverdue).length};}).sort((x,y)=>y.op.length-x.op.length||x.k.localeCompare(y.k));
    if(has('charts')){
      const W=520,rh=22,pl=150,iw=W-pl-40,mx=Math.max(1,...sysRows.map(r=>r.L.length));const top=sysRows.slice(0,14);
      const bars=`<svg viewBox="0 0 ${W} ${top.length*rh+8}" width="100%" font-family="Segoe UI,Arial" font-size="10">${top.map((r,i)=>{const y=4+i*rh;let x=pl;const seg=(n,c)=>{if(!n)return '';const w=iw*n/mx;const s=`<rect x="${x.toFixed(1)}" y="${y+3}" width="${w.toFixed(1)}" height="14" fill="${c}"/>`;x+=w;return s;};
        return `<text x="${pl-6}" y="${y+14}" text-anchor="end" fill="#334155">${E(r.k.length>26?r.k.slice(0,25)+'…':r.k)}</text>`+seg(r.a,'#B91C1C')+seg(r.b,'#D97706')+seg(r.c,'#2563EB')+seg(r.cl,'#86EFAC')+`<text x="${(x+5).toFixed(1)}" y="${y+14}" fill="#0F2747" font-weight="700">${r.op.length}/${r.L.length}</text>`;}).join('')}</svg>`;
      const pie=(()=>{const parts=[[oA.length,'#B91C1C','A'],[oB.length,'#D97706','B'],[oC.length,'#2563EB','C']].filter(p=>p[0]);const tot=open.length;if(!tot)return '<div class="none">No open items</div>';let a=-Math.PI/2;const R=52,r=32,cx=70,cy=64;
        const arcs=parts.map(([n,c])=>{const b=a+2*Math.PI*n/tot;const lg=b-a>Math.PI?1:0;const P=(ang,rad)=>[cx+rad*Math.cos(ang),cy+rad*Math.sin(ang)];const [x1,y1]=P(a,R),[x2,y2]=P(b-1e-4,R),[x3,y3]=P(b-1e-4,r),[x4,y4]=P(a,r);a=b;return `<path d="M${x1},${y1}A${R},${R} 0 ${lg} 1 ${x2},${y2}L${x3},${y3}A${r},${r} 0 ${lg} 0 ${x4},${y4}Z" fill="${c}"/>`;}).join('');
        return `<svg viewBox="0 0 250 130" width="100%">${arcs}<text x="70" y="62" text-anchor="middle" font-size="18" font-weight="800" fill="#0F2747" font-family="Segoe UI,Arial">${tot}</text><text x="70" y="76" text-anchor="middle" font-size="9" fill="#6B7280" font-family="Segoe UI,Arial">open</text>${parts.map(([n,c,l],i)=>`<rect x="145" y="${34+i*22}" width="11" height="11" rx="2" fill="${c}"/><text x="162" y="${43+i*22}" font-size="11" fill="#334155" font-family="Segoe UI,Arial">Priority ${l} · <tspan font-weight="700">${n}</tspan></text>`).join('')}</svg>`;})();
      const bk=[['0–7 d',0,7],['8–14 d',8,14],['15–30 d',15,30],['> 30 d',31,1e9]].map(([l,a,b])=>[l,open.filter(x=>{const g=age(x);return g!=null&&g>=a&&g<=b;}).length]);const bm=Math.max(1,...bk.map(x=>x[1]));
      const aging=`<svg viewBox="0 0 250 130" width="100%" font-family="Segoe UI,Arial" font-size="10">${bk.map(([l,n],i)=>{const h=90*n/bm;const x=18+i*58;return `<rect x="${x}" y="${105-h}" width="40" height="${h}" rx="3" fill="${i===3?'#B91C1C':i===2?'#D97706':'#1F3864'}"/><text x="${x+20}" y="${100-h}" text-anchor="middle" font-weight="700" fill="#0F2747">${n}</text><text x="${x+20}" y="121" text-anchor="middle" fill="#6B7280">${l}</text>`;}).join('')}</svg>`;
      secs.push(`<h2>Overview</h2><div class="charts">${sysRows.length>1?`<div class="ch wide"><div class="ct">Items by system — open / total</div>${bars}<div class="lg"><span><i style="background:#B91C1C"></i>Open A</span><span><i style="background:#D97706"></i>Open B</span><span><i style="background:#2563EB"></i>Open C</span><span><i style="background:#86EFAC"></i>Closed</span></div></div>`:''}
        <div class="ch"><div class="ct">Open items by priority</div>${pie}</div><div class="ch"><div class="ct">Age of open items</div>${aging}</div></div>`);}
    if(has('systems'))secs.push(`<h2>Summary by system</h2><table class="t"><thead><tr><th>System</th><th class="c">Total</th><th class="c">Open A</th><th class="c">Open B</th><th class="c">Open C</th><th class="c">Closed</th><th class="c">Overdue</th><th style="width:20%">Progress</th><th>Status</th></tr></thead><tbody>${sysRows.map(r=>{const p=Math.round(r.cl*100/r.L.length);const v=r.a?['no','Not ready']:r.op.length?['cond','With conditions']:['ok','Ready'];
      return `<tr><td><b>${E(r.k)}</b></td><td class="c">${r.L.length}</td><td class="c">${r.a?`<b class="neg">${r.a}</b>`:'0'}</td><td class="c">${r.b}</td><td class="c">${r.c}</td><td class="c">${r.cl}</td><td class="c">${r.ov?`<b class="neg">${r.ov}</b>`:'0'}</td><td><div class="pb"><i style="width:${p}%"></i></div><small>${p}%</small></td><td><span class="vt ${v[0]}">${v[1]}</span></td></tr>`;}).join('')}</tbody></table>`);
    const row=(x,cl)=>`<tr><td class="mono nw" style="font-size:9.5px">${E(x.no)}</td><td><span class="pr p${x.priority||'C'}">${E(x.priority||'C')}</span></td><td>${E(x.description||'')}${x.kks?` <small class="mono">${E(x.kks)}</small>`:''}${x.responsible?`<small>Responsible: ${E(x.responsible)}</small>`:''}</td><td class="nw">${E(D(x.date))}</td><td class="nw">${cl?E(D(x.date_closed)):isOverdue(x)?`<b class="neg">${E(D(x.deadline))}</b>`:E(D(x.deadline))}</td><td class="c">${cl?'':age(x)??''}</td></tr>`;
    const listBy=(L,cl)=>{const m=new Map();L.slice().sort((a,b)=>String(a.priority||'C').localeCompare(String(b.priority||'C'))||String(a.no).localeCompare(String(b.no))).forEach(x=>{if(!m.has(x._sys))m.set(x._sys,[]);m.get(x._sys).push(x);});
      return [...m.entries()].map(([k,L2])=>`<div class="grp"><div class="gh">${E(k)}<span>${L2.length} item${L2.length===1?'':'s'}</span></div><table class="t"><thead><tr><th style="width:19%">Ticket</th><th style="width:5%">Pri</th><th>Description</th><th style="width:11%">Raised</th><th style="width:11%">${cl?'Closed':'Target'}</th><th style="width:7%" class="c">${cl?'':'Age d'}</th></tr></thead><tbody>${L2.map(x=>row(x,cl)).join('')}</tbody></table></div>`).join('');};
    if(has('open'))secs.push(`<h2>Open items <small>${open.length}</small></h2>`+(open.length?listBy(open,false):'<div class="none">✓ No open items in scope.</div>'));
    if(has('overdue')&&over.length)secs.push(`<h2>Overdue items <small>${over.length}</small></h2>`+listBy(over,false));
    if(has('closed'))secs.push(`<h2>Closed items <small>${closed.length}</small></h2>`+(closed.length?listBy(closed,true):'<div class="none">No closed items in scope.</div>'));
    if(o.rem)secs.push(`<h2>Remarks</h2><div class="rem">${E(o.rem).replace(/\n/g,'<br>')}</div>`);
    if(has('sign'))secs.push(`<div class="sign"><h2>Sign-off</h2><table class="sg"><thead><tr><th></th><th>Handed over by<small>${E(o.from)}</small></th><th>Received by<small>${E(o.to)}</small></th><th>Witnessed by<small>Owner / QA-QC</small></th></tr></thead><tbody><tr><th>Name</th><td></td><td></td><td></td></tr><tr class="s"><th>Signature</th><td></td><td></td><td></td></tr><tr><th>Date</th><td></td><td></td><td></td></tr></tbody></table></div>`);
    let annex='';
    if(has('sheets')&&open.length){const L=open.slice(0,80);for(let i=0;i<L.length;i++){let ph=[];try{ph=(await fetchTicketPhotosById(L[i].id,false)||[]).map(p=>p.photo_data||p).filter(x=>typeof x==='string');}catch(e){}let lg=[];try{lg=await sbFetch('qas2_ticket_updates?ticket_id=eq.'+encodeURIComponent(String(L[i].id))+'&select=*&order=created_at.asc')||[];}catch(e){}annex+=tkSheet(L[i],ph,lg).html;}}
    const html=`<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${E(o.title)} — ${E(scope)}</title><style>${TK_CSS}${HO_CSS}</style></head><body>
      <div class="bar"><b>${E(o.title)}</b><span style="flex:1"></span><button class="p" onclick="window.print()">🖨 Print / Save as PDF</button><button onclick="window.close()">Close</button></div>
      <section class="page ho"><table class="hdr"><tr><td class="lg"><img src="${getWWMCLogoSrc()}" alt=""></td>
        <td class="tt"><div class="co">Wahat Al Wusta Maintenance Company</div><div class="pl">Al-Qassim 2 CCGT IPP · 1,980 MW</div><h1>${E(o.title)}</h1><div class="sy">${E(o.type)}${o.from||o.to?' · '+E(o.from)+' → '+E(o.to):''}</div></td>
        <td class="dc"><table><tr><th>Doc. No.</th><td class="no">${docNo}</td></tr><tr><th>Scope</th><td style="white-space:normal">${E(scope)}</td></tr>${o.ref?`<tr><th>Reference</th><td style="white-space:normal">${E(o.ref)}</td></tr>`:''}<tr><th>Prepared by</th><td>${E(currentUser?.name||'')}</td></tr><tr><th>Date</th><td>${E(D(iso))}</td></tr></table></td></tr></table>
        ${secs.join('')}
        <div class="foot"><span>QAS2 CORE · Wahat Al Wusta Maintenance Co.</span><span>${docNo}</span></div></section>${annex}</body></html>`;
    w.document.open();w.document.write(has('sheets')?await sbResolveHtml(html):html);w.document.close();hoClose();
  }catch(e){try{w.document.body.innerHTML='<p style="font:14px Arial;padding:30px;color:#B91C1C">Could not build the report: '+escapeHtml(e.message)+'</p>';}catch(_){}}
}
const HO_CSS=`.ho{min-height:0}.ho h2{font-size:12px;letter-spacing:.07em;text-transform:uppercase;color:var(--brand);border-bottom:2px solid var(--brand);padding-bottom:4px;margin:16px 0 8px;display:flex;align-items:baseline;gap:8px;break-after:avoid}.ho h2 small{font-size:11px;color:var(--mute);letter-spacing:0}
.vd{display:flex;align-items:center;gap:14px;border-radius:10px;padding:12px 16px;margin-top:12px;border:2px solid}.vd .vi{width:40px;height:40px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:22px;font-weight:900;color:#fff;flex:none}.vd b{display:block;font-size:16px;letter-spacing:.04em}.vd span{font-size:12px}.vd>div:nth-child(2){flex:1}.vd .vp{text-align:right}.vd .vp b{font-size:24px}.vd .vp span{font-size:10px;color:var(--mute)}
.vd.ok{background:var(--okb);border-color:#86EFAC;color:var(--ok)}.vd.ok .vi{background:var(--ok)}.vd.cond{background:var(--warnb);border-color:#FCD34D;color:var(--warn)}.vd.cond .vi{background:#D97706}.vd.no{background:var(--negb);border-color:#FCA5A5;color:var(--neg)}.vd.no .vi{background:var(--neg)}
.kpis{display:grid;grid-template-columns:repeat(7,1fr);gap:6px;margin-top:10px}.kpi{border:1px solid var(--line);border-top:3px solid var(--brand);border-radius:6px;padding:7px 8px}.kpi b{display:block;font-size:20px;line-height:1.1;color:var(--brand)}.kpi span{font-size:9.5px;color:var(--mute)}.kpi.neg{border-top-color:var(--neg)}.kpi.neg b{color:var(--neg)}.kpi.ok{border-top-color:var(--ok)}.kpi.ok b{color:var(--ok)}.kpi.warn{border-top-color:#D97706}.kpi.warn b{color:var(--warn)}.kpi.info{border-top-color:var(--info)}.kpi.info b{color:var(--info)}
.charts{display:grid;grid-template-columns:1fr 1fr;gap:8px}.ch{border:1px solid var(--line);border-radius:8px;padding:8px 10px;break-inside:avoid}.ch.wide{grid-column:1/-1}.ct{font-size:9.5px;font-weight:800;letter-spacing:.06em;text-transform:uppercase;color:var(--brand);margin-bottom:4px}.lg{display:flex;gap:12px;font-size:9.5px;color:var(--mute);margin-top:4px}.lg i{display:inline-block;width:9px;height:9px;border-radius:2px;margin-right:4px;vertical-align:-1px}
.t .c{text-align:center}.t tbody tr:nth-child(even) td{background:#F8FAFC}.t td small{display:block;color:var(--mute);font-size:9.5px}.mono{font-family:Consolas,monospace;font-size:10.5px}.nw{white-space:nowrap}.neg{color:var(--neg)}
.pb{height:6px;background:#EEF1F5;border-radius:4px;overflow:hidden;margin-top:4px}.pb i{display:block;height:100%;background:var(--ok)}.vt{display:inline-block;font-size:9.5px;font-weight:800;border-radius:9px;padding:1px 8px;white-space:nowrap}.vt.ok{background:var(--okb);color:var(--ok)}.vt.cond{background:var(--warnb);color:var(--warn)}.vt.no{background:var(--negb);color:var(--neg)}
.pr{display:inline-block;width:20px;text-align:center;border-radius:4px;font-weight:900;font-size:10px;color:#fff}.pA{background:#B91C1C}.pB{background:#D97706}.pC{background:#2563EB}
.grp{margin-bottom:10px}.gh{display:flex;justify-content:space-between;background:var(--soft);border-left:4px solid var(--brand);padding:5px 10px;font-weight:700;color:var(--brand);font-size:12px;break-after:avoid}.gh span{font-weight:600;color:var(--mute);font-size:10.5px}.grp .t tr{break-inside:avoid}
.none{padding:10px 12px;border-radius:8px;background:var(--okb);color:var(--ok);font-weight:700}.rem{border:1px solid var(--line);border-radius:8px;padding:10px 12px;font-size:12.5px}
.sign{break-inside:avoid;margin-top:14px}.sg thead th small{display:block;text-transform:none;letter-spacing:0;color:var(--mute);font-weight:600}
@media print{.page.ho{min-height:0;page-break-after:always}}`;

// ── PRINT TICKET ──
// ═════════ PUNCH TICKET — printable sheet (one ticket per A4 page) ═════════
async function printTicket(id){return printTickets([id]);}
async function printTickets(ids){
  ids=(ids||[]).filter(Boolean);if(!ids.length){showToast('Tick the tickets to print first.','error');return;}
  const w=window.open('','_blank');if(!w){showToast('Allow pop-ups for this site to open the ticket.','error');return;}
  w.document.write('<p id="prog" style="font-family:Segoe UI,Arial;padding:40px;color:#1F3864;font-size:15px">Preparing…</p>');
  const prog=m=>{try{const e=w.document.getElementById('prog');if(e)e.textContent=m;}catch(_){}};
  try{
    const pages=[];
    for(let i=0;i<ids.length;i++){prog('Loading ticket '+(i+1)+' of '+ids.length+'…');
      const [t,ph]=await Promise.all([fetchTicketById(ids[i],false),fetchTicketPhotosById(ids[i],false).catch(()=>[])]);if(!t)continue;
      let log=[];try{log=await sbFetch('qas2_ticket_updates?ticket_id=eq.'+encodeURIComponent(String(t.id))+'&select=*&order=created_at.asc')||[];}catch(e){}
      pages.push(tkSheet(t,(ph||[]).map(p=>p.photo_data||p).filter(x=>typeof x==='string'&&x),log));}
    if(!pages.length)throw new Error('Ticket not found.');
    const title=ids.length===1?pages[0].no:'Punch tickets ('+pages.length+')';
    const html=`<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeHtml(title)}</title><style>${TK_CSS}</style></head><body>
      <div class="bar"><b>${escapeHtml(title)}</b><label><input type="checkbox" checked onchange="document.body.classList.toggle('nophoto',!this.checked)"> Photos</label><label><input type="checkbox" checked onchange="document.body.classList.toggle('nolog',!this.checked)"> Follow-up log</label><span style="flex:1"></span><button class="p" onclick="window.print()">🖨 Print / Save as PDF</button><button onclick="window.close()">Close</button></div>
      ${pages.map(p=>p.html).join('')}</body></html>`;
    w.document.open();w.document.write(await sbResolveHtml(html));w.document.close();
  }catch(e){try{w.document.body.innerHTML='<p style="font:14px Arial;padding:30px;color:#B91C1C">Could not build the ticket: '+escapeHtml(e.message)+'</p>';}catch(_){}}
}
function tkSheet(t,photos,log){
  const E=s=>escapeHtml(s==null?'':String(s));const today=new Date();today.setHours(0,0,0,0);
  const D=s=>{if(!s)return '';const d=new Date(String(s).slice(0,10)+'T00:00:00');return isNaN(d)?String(s):d.toLocaleDateString('en-GB',{day:'2-digit',month:'short',year:'numeric'});};
  const days=(a,b)=>Math.round((new Date(String(b).slice(0,10)+'T00:00:00')-new Date(String(a).slice(0,10)+'T00:00:00'))/864e5);
  const od=isOverdue(t);const closed=t.status==='CLOSED';const st=od?'OVERDUE':(t.status||'OPEN');
  const stCls=closed?'ok':od?'neg':t.status==='OPEN'?'warn':'info';
  const PR={A:['A','Safety critical','neg'],B:['B','Operational','warn'],C:['C','Minor','ok']}[t.priority]||[t.priority||'–','','info'];
  const iso=today.toISOString().slice(0,10);
  const age=t.date?days(t.date,closed&&t.date_closed?t.date_closed:iso):null;
  const dl=t.deadline&&!closed?days(iso,t.deadline):null;
  // walk-down reference written by the Excel import: "RFI … · item n — Discipline: … · Close action by: … · Subcontractor: …"
  let action=String(t.action||'').trim();const ref={};
  const m=action.match(/^(RFI\s+[^·—]+?)?\s*(?:·\s*item\s+(\S+))?\s*(?:—\s*)?((?:Discipline|Close action by|Subcontractor):.*)?$/i);
  if(m&&(m[1]||m[3])){if(m[1])ref.rfi=m[1].replace(/^RFI\s+/i,'').trim();if(m[2])ref.item=m[2];(m[3]||'').split('·').forEach(x=>{const [k,...v]=x.split(':');const val=v.join(':').trim();if(/discipline/i.test(k))ref.disc=val;else if(/close action/i.test(k))ref.by=val;else if(/subcontractor/i.test(k))ref.sub=val;});action='';}
  const fact=(k,v,cls='')=>`<div class="f ${cls}"><span>${k}</span><b>${v||'–'}</b></div>`;
  const resp=t.responsible||ref.by||'';
  const steps=[['Raised',t.date,true],...(log.length?[['Last follow-up',(log[log.length-1].created_at||'').slice(0,10),true]]:[]),['Target close',t.deadline,!!t.deadline&&(closed||t.deadline<=iso)],['Closed',t.date_closed,closed]];
  const html=`<section class="page">
    <table class="hdr"><tr><td class="lg"><img src="${getWWMCLogoSrc()}" alt=""></td>
      <td class="tt"><div class="co">Wahat Al Wusta Maintenance Company</div><div class="pl">Al-Qassim 2 CCGT IPP · 1,980 MW</div><h1>Punch List Ticket</h1><div class="sy">${E(t.system_name||'')}</div></td>
      <td class="dc"><table><tr><th>Ticket No.</th><td class="no">${E(t.no)}</td></tr><tr><th>Date raised</th><td>${E(D(t.date))}</td></tr><tr><th>Status</th><td><span class="pill ${stCls}">${E(st)}</span></td></tr><tr><th>Printed</th><td>${E(new Date().toLocaleDateString('en-GB',{day:'2-digit',month:'short',year:'numeric'}))}</td></tr></table></td></tr></table>
    <div class="band"><div class="pri ${PR[2]}"><b>${E(PR[0])}</b><span>Priority<br>${E(PR[1])}</span></div>
      <div class="kp"><b>${age==null?'–':age}</b><span>${closed?'days to close':'days open'}</span></div>
      <div class="kp ${dl!=null&&dl<0?'neg':''}"><b>${dl==null?(closed?'✓':'–'):Math.abs(dl)}</b><span>${dl==null?(closed?'closed '+E(D(t.date_closed)):'no target date'):dl<0?'days overdue':dl===0?'due today':'days to target'}</span></div>
      <div class="kp"><b>${log.length}</b><span>follow-up${log.length===1?'':'s'}</span></div>
      <div class="kp"><b>${photos.length}</b><span>photo${photos.length===1?'':'s'}</span></div></div>
    <div class="grid">${fact('System',E(t.system_name))}${fact('Category',E(t.category))}${fact('KKS',E(t.kks),'mono')}${fact('P&amp;ID / drawing',E(t.pid),'mono')}
      ${fact('Raised by',E(t.raised_by))}${fact('Responsible',E(resp))}${fact('Target close',E(D(t.deadline)))}${fact('Date closed',E(D(t.date_closed)))}</div>
    ${ref.rfi||ref.disc?`<div class="ref"><span class="rt">Walk-down reference</span>${ref.rfi?`<span><i>RFI</i>${E(ref.rfi)}</span>`:''}${ref.item?`<span><i>Item</i>${E(ref.item)}</span>`:''}${ref.disc?`<span><i>Discipline</i>${E(ref.disc)}</span>`:''}${ref.by?`<span><i>Close action by</i>${E(ref.by)}</span>`:''}${ref.sub?`<span><i>Subcontractor</i>${E(ref.sub)}</span>`:''}</div>`:''}
    <div class="blk neg"><div class="bh"><i>!</i>Description of deficiency</div><div class="bb">${E(t.description||'–').replace(/\n/g,'<br>')}</div></div>
    <div class="blk info"><div class="bh"><i>➜</i>Required corrective action</div><div class="bb">${action?E(action).replace(/\n/g,'<br>'):'<span class="mute">As described above.</span>'}</div></div>
    <div class="tl">${steps.map(([l,d,on])=>`<div class="st ${on?'on':''}"><i></i><b>${l}</b><span>${d?E(D(d)):'—'}</span></div>`).join('')}</div>
    ${log.length?`<div class="sec log"><h3>Follow-up log</h3><table class="t"><thead><tr><th style="width:19%">Date</th><th style="width:18%">By</th><th>Update</th><th style="width:17%">Responsible</th></tr></thead><tbody>${log.map(r=>`<tr><td>${E(new Date(r.created_at).toLocaleString('en-GB',{day:'2-digit',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit'}))}</td><td>${E(r.username)}</td><td>${E(r.note)}</td><td>${E(r.responsible||'')}</td></tr>`).join('')}</tbody></table></div>`:''}
    ${photos.length?`<div class="sec ph"><h3>Photographic evidence</h3><div class="photos ${photos.length===1?'one':photos.length>4?'many':''}">${photos.map((p,i)=>`<figure><div class="im"><img src="${p}" alt=""></div><figcaption>Photo ${i+1} · ${E(t.no)}</figcaption></figure>`).join('')}</div></div>`:''}
    <div class="sec sig"><h3>Sign-off</h3><table class="sg"><thead><tr><th></th><th>Raised by</th><th>Corrective action by</th><th>Verified by</th><th>Accepted by (Owner / WWMC)</th></tr></thead>
      <tbody><tr><th>Name</th><td>${E(t.raised_by||'')}</td><td>${E(resp)}</td><td></td><td></td></tr><tr class="s"><th>Signature</th><td></td><td></td><td></td><td></td></tr><tr><th>Date</th><td>${E(D(t.date))}</td><td></td><td></td><td>${closed?E(D(t.date_closed)):''}</td></tr></tbody></table>
    <div class="foot"><span>QAS2 CORE · Wahat Al Wusta Maintenance Co.</span><span>${E(t.no)}</span></div></div>
  </section>`;
  return {no:t.no,html};
}
const TK_CSS=`:root{--brand:#1F3864;--ink:#1F2937;--mute:#6B7280;--line:#DCE3EC;--soft:#F3F6FA;--ok:#15803D;--okb:#ECFDF3;--neg:#B91C1C;--negb:#FEF2F2;--warn:#B45309;--warnb:#FFFBEB;--info:#1D4ED8;--infob:#EFF6FF}
*{box-sizing:border-box}html{-webkit-print-color-adjust:exact;print-color-adjust:exact}body{margin:0;background:#E9EDF2;color:var(--ink);font:12.5px/1.5 "Segoe UI",Roboto,Arial,sans-serif}
.bar{position:sticky;top:0;z-index:5;background:var(--brand);color:#fff;padding:10px 16px;display:flex;gap:14px;align-items:center;flex-wrap:wrap;box-shadow:0 2px 8px rgba(0,0,0,.15)}.bar label{display:flex;gap:6px;align-items:center;font-size:13px;cursor:pointer}
.bar button{font:inherit;font-weight:700;border-radius:6px;padding:8px 16px;cursor:pointer;border:1px solid rgba(255,255,255,.5);background:transparent;color:#fff}.bar .p{background:#fff;color:var(--brand)}
.page{width:210mm;min-height:297mm;margin:20px auto;background:#fff;padding:12mm 13mm 10mm;box-shadow:0 6px 28px rgba(15,35,70,.12);display:flex;flex-direction:column}
.hdr{width:100%;border-collapse:collapse;border:1.5px solid var(--brand)}.hdr>tbody>tr>td{border:1.5px solid var(--brand);vertical-align:middle;padding:8px 10px}
.hdr .lg{width:130px;text-align:center}.hdr .lg img{max-width:112px;max-height:56px}.co{color:var(--brand);font-weight:800;font-size:13.5px}.pl{font-size:10px;color:var(--mute)}.hdr h1{margin:4px 0 0;font-size:20px;line-height:1.2}.sy{font-size:12px;font-weight:700;color:var(--brand);margin-top:2px}
.hdr .dc{width:250px;padding:0}.dc table{width:100%;border-collapse:collapse;font-size:10.5px}.dc th,.dc td{padding:5px 8px;border-bottom:1px solid var(--line);text-align:left;white-space:nowrap}.dc tr:last-child th,.dc tr:last-child td{border-bottom:0}.dc th{color:var(--mute);font-weight:600;background:var(--soft);width:40%}.dc td{font-weight:700;color:var(--brand)}.dc .no{font-family:Consolas,monospace;font-size:11.5px}
.pill{display:inline-block;border-radius:10px;padding:1px 9px;font-size:10px;font-weight:800;letter-spacing:.04em}.pill.ok{background:var(--okb);color:var(--ok)}.pill.neg{background:var(--negb);color:var(--neg)}.pill.warn{background:var(--warnb);color:var(--warn)}.pill.info{background:var(--infob);color:var(--info)}
.band{display:grid;grid-template-columns:1.5fr repeat(4,1fr);gap:8px;margin:10px 0 8px}.band>div{border:1px solid var(--line);border-radius:8px;padding:8px 10px}
.pri{display:flex;align-items:center;gap:10px;color:#fff;border:0!important}.pri b{font-size:30px;line-height:1;font-weight:900}.pri span{font-size:10.5px;font-weight:700;line-height:1.25;text-transform:uppercase;letter-spacing:.05em}.pri.neg{background:#B91C1C}.pri.warn{background:#C2780A}.pri.ok{background:#15803D}.pri.info{background:var(--info)}
.kp b{display:block;font-size:21px;line-height:1.1;color:var(--brand);font-variant-numeric:tabular-nums}.kp span{font-size:10px;color:var(--mute)}.kp.neg{border-color:#FECACA;background:var(--negb)}.kp.neg b{color:var(--neg)}
.grid{display:grid;grid-template-columns:repeat(4,1fr);border:1px solid var(--line);border-radius:8px;overflow:hidden}.f{padding:5px 10px;border-right:1px solid var(--line);border-bottom:1px solid var(--line)}.f:nth-child(4n){border-right:0}.f:nth-last-child(-n+4){border-bottom:0}
.f span{display:block;font-size:9px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:#8A94A6}.f b{font-size:12px;font-weight:600;word-break:break-word}.f.mono b{font-family:Consolas,monospace;font-size:11.5px}
.ref{display:flex;flex-wrap:wrap;gap:6px 16px;align-items:baseline;margin-top:8px;padding:7px 10px;border:1px dashed #B6C3D6;border-radius:8px;background:#F8FAFD;font-size:11.5px}.ref .rt{font-size:9px;font-weight:800;letter-spacing:.08em;text-transform:uppercase;color:var(--brand)}.ref i{font-style:normal;color:var(--mute);margin-right:5px;font-size:10.5px}
.blk{margin-top:8px;border:1px solid;border-radius:8px;overflow:hidden}.bh{display:flex;align-items:center;gap:8px;padding:6px 10px;font-size:10.5px;font-weight:800;letter-spacing:.06em;text-transform:uppercase}.bh i{font-style:normal;width:18px;height:18px;border-radius:50%;display:inline-flex;align-items:center;justify-content:center;color:#fff;font-size:11px}
.bb{padding:9px 12px 11px;font-size:13px;background:#fff}.blk.neg{border-color:#FECACA}.blk.neg .bh{background:var(--negb);color:var(--neg)}.blk.neg .bh i{background:var(--neg)}.blk.info{border-color:#BFDBFE}.blk.info .bh{background:var(--infob);color:var(--info)}.blk.info .bh i{background:var(--info)}.mute{color:var(--mute)}
.tl{display:flex;margin:12px 0 2px;position:relative}.tl::before{content:'';position:absolute;left:8%;right:8%;top:7px;height:2px;background:var(--line)}.st{flex:1;text-align:center;position:relative}.st i{display:block;width:14px;height:14px;border-radius:50%;margin:0 auto 4px;background:#fff;border:2px solid #CBD5E1}.st.on i{background:var(--brand);border-color:var(--brand)}.st b{display:block;font-size:10px;text-transform:uppercase;letter-spacing:.05em;color:var(--brand)}.st span{font-size:10.5px;color:var(--mute)}
.sec{margin-top:10px;break-inside:avoid}.sec h3{margin:0 0 6px;font-size:11px;letter-spacing:.07em;text-transform:uppercase;color:var(--brand);border-bottom:2px solid var(--brand);padding-bottom:4px}
.t{width:100%;border-collapse:collapse;font-size:11px}.t th{background:var(--brand);color:#fff;text-align:left;padding:5px 8px;font-size:10px}.t td{padding:5px 8px;border-bottom:1px solid var(--line);vertical-align:top}
.photos{display:grid;grid-template-columns:repeat(2,1fr);gap:8px}.photos.one{grid-template-columns:1fr}.photos figure{margin:0;break-inside:avoid}.photos .im{border:1px solid var(--line);border-radius:6px;overflow:hidden;background:#F8FAFC;display:flex;align-items:center;justify-content:center;height:34mm}.photos.one .im{height:56mm}.photos.many{grid-template-columns:repeat(3,1fr)}.photos.many .im{height:40mm}.photos img{max-width:100%;max-height:100%;object-fit:contain}.photos figcaption{font-size:9.5px;color:var(--mute);margin-top:3px}
.sig{margin-top:auto;padding-top:12px}.sg{width:100%;border-collapse:collapse;font-size:10.5px;table-layout:fixed}.sg th,.sg td{border:1px solid #9FB0C8;padding:4px 8px;text-align:left}.sg thead th{background:var(--soft);color:var(--brand);font-size:9.5px;text-transform:uppercase;letter-spacing:.05em}.sg tbody th{width:13%;background:var(--soft);color:var(--mute);font-weight:600}.sg tr.s td{height:10mm}
.foot{display:flex;justify-content:space-between;margin-top:6px;padding-top:4px;border-top:1px solid var(--line);font-size:9px;color:var(--mute)}
body.nophoto .ph,body.nolog .log{display:none}
@media screen and (max-width:820px){.page{width:auto;margin:10px;padding:14px}.band{grid-template-columns:1fr 1fr}.grid{grid-template-columns:1fr 1fr}.f:nth-child(4n){border-right:1px solid var(--line)}.f:nth-child(2n){border-right:0}.hdr .dc{width:auto}}
@page{size:A4;margin:0}@media print{body{background:#fff}.bar{display:none}.page{margin:0;box-shadow:none;width:210mm;min-height:294mm;padding:10mm 12mm 8mm;page-break-after:always}.page:last-child{page-break-after:auto}}`;
// ── EXPORT EXCEL (REGISTER) ──
function excelSafe(v=''){return v==null?'':String(v);}
function getWWMCLogoSrc(){
  return WWMC_LOGO;
}
async function imageSrcToBase64(src){
  if(!src) return null;
  if(src.startsWith('data:')) return src;
  if(logoBase64Promise) return logoBase64Promise;
  logoBase64Promise = (async()=>{
    const res = await fetch(src,{cache:'force-cache'});
    const blob = await res.blob();
    return await new Promise((resolve,reject)=>{
      const reader = new FileReader();
      reader.onload = ()=>resolve(reader.result);
      reader.onerror = reject;
      reader.readAsDataURL(blob);
    });
  })().catch(err=>{logoBase64Promise=null; throw err;});
  return logoBase64Promise;
}
function setCell(cell, value, style={}){
  cell.value = value;
  Object.assign(cell, {style: {...cell.style, ...style}});
}
async function exportCSV(){
  const selectedIds=getSelectedRegisterTicketIds();
  let tickets=[];
  if(selectedIds.length){
    tickets=(allTickets||[]).filter(t=>selectedIds.includes(String(t.id)));
  }else{
    tickets=[...(allTickets||[])];
  }
  if(!tickets.length){alert('No tickets to export.');return;}
  try{await loadLib('excel');}catch(e){alert(e.message);return;}

  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'CORE Platform';
  workbook.company = 'Wahat Al Wusta Maintenance Co.';
  workbook.subject = 'QAS2 Punch List Register';
  workbook.created = new Date();
  workbook.modified = new Date();

  const ws = workbook.addWorksheet('QAS2 Punch List', {
    views:[{state:'frozen', xSplit:0, ySplit:7, activeCell:'A8', showGridLines:true}]
  });

  ws.properties.defaultRowHeight = 24;
  ws.pageSetup = {
    orientation:'landscape', fitToPage:true, fitToWidth:1, fitToHeight:0, paperSize:9,
    margins:{left:0.25,right:0.25,top:0.35,bottom:0.35,header:0.15,footer:0.15}
  };

  ws.columns = [
    {header:'#', key:'idx', width:6},
    {header:'Ticket No.', key:'no', width:24},
    {header:'System', key:'system_name', width:28},
    {header:'Category', key:'category', width:18},
    {header:'P&ID', key:'pid', width:18},
    {header:'KKS', key:'kks', width:34},
    {header:'Description', key:'description', width:44},
    {header:'Date Raised', key:'date', width:14},
    {header:'Status', key:'status', width:16},
    {header:'Date Closed', key:'date_closed', width:14},
  ];

  const navy='FF1F3864';
  const navyDark='FF162D55';
  const light='FFEEF2F8';
  const border='FFD6DEE8';
  const white='FFFFFFFF';

  ws.mergeCells('A1:C4');
  ws.mergeCells('D1:J2');
  ws.mergeCells('D3:J3');
  ws.mergeCells('D4:J4');
  ws.mergeCells('A6:B6');
  ws.mergeCells('C6:E6');
  ws.mergeCells('F6:G6');
  ws.mergeCells('H6:J6');

  ws.getRow(1).height = 26;
  ws.getRow(2).height = 26;
  ws.getRow(3).height = 22;
  ws.getRow(4).height = 22;
  ws.getRow(5).height = 10;
  ws.getRow(6).height = 24;
  ws.getRow(7).height = 24;

  for(let r=1;r<=4;r++){
    for(let c=1;c<=3;c++){
      const cell=ws.getRow(r).getCell(c);
      cell.fill={type:'pattern',pattern:'solid',fgColor:{argb:white}};
      cell.border={top:{style:'thin',color:{argb:border}},left:{style:'thin',color:{argb:border}},bottom:{style:'thin',color:{argb:border}},right:{style:'thin',color:{argb:border}}};
    }
    for(let c=4;c<=10;c++){
      const cell=ws.getRow(r).getCell(c);
      cell.fill={type:'pattern',pattern:'solid',fgColor:{argb:navy}};
      cell.border={top:{style:'thin',color:{argb:navyDark}},left:{style:'thin',color:{argb:navyDark}},bottom:{style:'thin',color:{argb:navyDark}},right:{style:'thin',color:{argb:navyDark}}};
    }
  }

  setCell(ws.getCell('D1'),'QAS2 Punch List Register',{
    font:{name:'Segoe UI',size:18,bold:true,color:{argb:white}},
    alignment:{vertical:'middle',horizontal:'left'}
  });
  setCell(ws.getCell('D3'),'Wahat Al Wusta Maintenance Co. | CORE Platform',{
    font:{name:'Segoe UI',size:11,color:{argb:'FFDCE6F2'}},
    alignment:{vertical:'middle',horizontal:'left'}
  });
  setCell(ws.getCell('D4'),'Al-Qassim 2 CCGT',{
    font:{name:'Segoe UI',size:11,color:{argb:'FFDCE6F2'}},
    alignment:{vertical:'middle',horizontal:'left'}
  });

  const metaStyle={
    font:{name:'Segoe UI',size:11,bold:true,color:{argb:'FF1F3864'}},
    alignment:{vertical:'middle',horizontal:'left'},
    fill:{type:'pattern',pattern:'solid',fgColor:{argb:light}},
    border:{top:{style:'thin',color:{argb:border}},left:{style:'thin',color:{argb:border}},bottom:{style:'thin',color:{argb:border}},right:{style:'thin',color:{argb:border}}}
  };
  const metaValStyle={
    font:{name:'Segoe UI',size:11,color:{argb:'FF111827'}},
    alignment:{vertical:'middle',horizontal:'left'},
    border:{top:{style:'thin',color:{argb:border}},left:{style:'thin',color:{argb:border}},bottom:{style:'thin',color:{argb:border}},right:{style:'thin',color:{argb:border}}}
  };
  setCell(ws.getCell('A6'),'Plant',metaStyle);
  setCell(ws.getCell('C6'),'Al-Qassim 2 CCGT',metaValStyle);
  setCell(ws.getCell('F6'),'Document',metaStyle);
  setCell(ws.getCell('H6'),'Punch List Register',metaValStyle);
  ['B6','D6','E6','G6','I6','J6'].forEach(ref=>{
    const cell=ws.getCell(ref);
    cell.border={top:{style:'thin',color:{argb:border}},left:{style:'thin',color:{argb:border}},bottom:{style:'thin',color:{argb:border}},right:{style:'thin',color:{argb:border}}};
    if(['B6','D6','E6','G6'].includes(ref)) cell.fill={type:'pattern',pattern:'solid',fgColor:{argb:light}};
  });

  const headerRow = ws.getRow(7);
  headerRow.values = ['#','Ticket No.','System','Category','P&ID','KKS','Description','Date Raised','Status','Date Closed'];
  headerRow.eachCell((cell)=>{
    cell.font={name:'Segoe UI',size:10.5,bold:true,color:{argb:white}};
    cell.alignment={vertical:'middle',horizontal:'center'};
    cell.fill={type:'pattern',pattern:'solid',fgColor:{argb:navy}};
    cell.border={top:{style:'thin',color:{argb:navyDark}},left:{style:'thin',color:{argb:navyDark}},bottom:{style:'thin',color:{argb:navyDark}},right:{style:'thin',color:{argb:navyDark}}};
  });

  const fmtStatus = (ticket)=>{
    if(isOverdue(ticket)) return 'Overdue';
    const s=String(ticket.status||'').trim().toUpperCase();
    if(s==='CLOSED') return 'Closed';
    if(s==='PRE-COMMISSIONING' || s==='PRE COMMISSIONING') return 'Pre-Commissioning';
    return 'Open';
  };

  tickets=sortTicketsForRegister(tickets,'ref_desc');

  tickets.forEach((t, i)=>{
    const statusText = fmtStatus(t);
    const row = ws.addRow([
      i+1,
      excelSafe(t.no),
      excelSafe(t.system_name),
      excelSafe(t.category),
      excelSafe(t.pid),
      excelSafe(t.kks),
      excelSafe(t.description),
      excelSafe(t.date),
      statusText,
      excelSafe(t.date_closed)
    ]);
    row.height = 34;
    row.eachCell((cell, col)=>{
      cell.font={name:'Segoe UI',size:10.5,color:{argb:'FF1F2937'},bold:col===2||col===3};
      cell.alignment={vertical:'top',horizontal: [1,4,8,9,10].includes(col) ? 'center' : 'left', wrapText:true};
      cell.border={top:{style:'thin',color:{argb:border}},left:{style:'thin',color:{argb:border}},bottom:{style:'thin',color:{argb:border}},right:{style:'thin',color:{argb:border}}};
      if(i % 2 === 1) cell.fill={type:'pattern',pattern:'solid',fgColor:{argb:'FFF9FBFD'}};
    });

    const statusCell=row.getCell(9);
    statusCell.font={name:'Segoe UI',size:10.5,bold:true,color:{argb: statusText==='Closed' ? 'FF166534' : statusText==='Overdue' ? 'FF92400E' : statusText==='Pre-Commissioning' ? 'FF1D4ED8' : 'FFB91C1C'}};
    statusCell.fill={type:'pattern',pattern:'solid',fgColor:{argb: statusText==='Closed' ? 'FFF0FDF4' : statusText==='Overdue' ? 'FFFFFBEB' : statusText==='Pre-Commissioning' ? 'FFEFF6FF' : 'FFFEF2F2'}};
    statusCell.alignment={vertical:'middle',horizontal:'center'};
  });

  ws.autoFilter = {from:'A7', to:'J7'};

  try{
    const logoBase64 = await imageSrcToBase64(getWWMCLogoSrc());
    if(logoBase64){
      const imgId = workbook.addImage({base64: logoBase64, extension:'png'});
      ws.addImage(imgId,{tl:{col:0.45,row:0.55}, ext:{width:170,height:68}, editAs:'absolute'});
    }
  }catch(e){ console.warn('Logo embed skipped', e); }

  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], {type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `QAS2_PunchList_Register_${new Date().toISOString().split('T')[0]}.xlsx`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
  showToast(selectedIds.length ? `${tickets.length} selected ticket(s) exported to Excel.` : `${tickets.length} visible ticket(s) exported to Excel.`,'success');
}
