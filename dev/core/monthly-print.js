// ══ CHECK BEFORE ISSUING — what is missing or looks wrong for the month, each with a link to fix it
async function mrCheckFill(){const box=mrEl('mr-check');if(!box)return;const month=mrMonth;
  try{if(!opLoaded)await opLoad();}catch(e){}
  let ev=[];try{const r=mrRange(month);ev=(await sbFetch(`qas2_op_events?select=*&deleted_at=is.null&event_at=gte.${r.from}&event_at=lt.${opAdd(r.to,1)}`))||[];}catch(e){}
  if(month!==mrMonth||!mrEl('mr-check'))return;const E=escapeHtml;const items=[];const add=(lvl,txt,act,lab)=>items.push({lvl,txt,act,lab});
  const last=(()=>{const e=opAdd(month+'-01',32).slice(0,7)+'-01';const l=opAdd(e,-1);return l<opToday()?l:opAdd(opToday(),-1);})();
  const days=[];for(let x=month+'-01';x<=last&&x.slice(0,7)===month;x=opAdd(x,1))days.push(x);
  const act=opShown(opMeters);const G=act.filter(dpcIsGross),net=act.find(m=>m.code===DPC_NET);const go=d=>`opDate='${d}';switchTab('ops');opGo('meters')`;
  if(days.length&&G.length){const noP=days.filter(d=>!G.some(m=>dpcVal(opRd,m.code,d)!=null));
    if(noP.length)add('bad',`Power not entered for ${noP.length} day${noP.length>1?'s':''}: ${noP.slice(0,6).map(d=>+d.slice(8)).join(', ')}${noP.length>6?' …':''}`,go(noP[0]),'Open Daily Log');
    if(net){const noN=days.filter(d=>G.some(m=>(dpcVal(opRd,m.code,d)||0)>0)&&!(dpcVal(opRd,net.code,d)>0));if(noN.length)add('bad',`Net export missing on ${noN.length} day${noN.length>1?'s':''} although the units generated: ${noN.slice(0,6).map(d=>+d.slice(8)).join(', ')}${noN.length>6?' …':''}`,go(noN[0]),'Fix');}}
  const lv=act.filter(m=>m.kind==='diesel'||m.kind==='level');if(days.length&&lv.length){const miss=days.filter(d=>lv.some(m=>dpcVal(opRd,m.code,d)==null));if(miss.length>2)add('warn',`Tank / diesel levels missing on ${miss.length} days`,go(miss[0]),'Open Daily Log');}
  const eqs=opEq.filter(e=>e.track!==false&&e.in_report!==false&&!opIsNR(e.code));const noH=eqs.filter(e=>!opHrs.some(h=>h.equip_code===e.code&&h.reading_date.slice(0,7)===month));
  if(noH.length)add('warn',`No running-hour counter this month for ${noH.map(e=>e.code).join(', ')}`,`switchTab('ops');opGo('hours')`,'Open Running hours');
  else if(eqs.length){const stale=eqs.filter(e=>{const l=opLastBefore(e.code,opAdd(last,1),true);return !l||opDays(l.reading_date,last)>3;});if(stale.length)add('warn',`Running hours not updated in the last days of the month: ${stale.map(e=>e.code).join(', ')}`,`switchTab('ops');opGo('hours')`,'Open Running hours');}
  const out=ev.filter(e=>['Trip','Forced shutdown','Planned shutdown'].includes(e.kind)&&!e.back_at);if(out.length)add('bad',`${out.length} trip / shutdown without a return-to-service time (${[...new Set(out.map(e=>e.equipment||'Plant'))].join(', ')}) — downtime and 3.1.6 will be incomplete`,`switchTab('ops');opGo('events')`,'Confirm');
  const inv=ev.filter(e=>e.kind==='Trip'&&(!e.status||/investigation/i.test(e.status)));if(inv.length)add('info',`${inv.length} trip${inv.length>1?'s':''} still under investigation — check the cause text before issuing`,`evMonth='${month}';switchTab('ops');opGo('events')`,'Open Events');
  const d=mrRow&&mrRow.data||{};if(!d.exec||!String(d.exec).trim())add('bad','Executive summary is empty',`mrOpenGrp='report';mrGo('sections')`,'Write');
  if(!(d.cover||[]).filter(Boolean).length)add('info','No cover photo chosen — the theme default is used',null,'');
  const crOpen=(mrCR||[]).filter(c=>c.status&&!/closed|removed/i.test(c.status));if(crOpen.length)add('info',`${crOpen.length} CR case${crOpen.length>1?'s':''} still open — make sure their status is current`,`mrGo('cr')`,'Open CR cases');
  const empty=MR_SECTIONS.map(s=>[s,mrStatus(s)]).filter(x=>x[1]&&x[1][0]==='empty');if(empty.length)add('warn',`${empty.length} section${empty.length>1?'s':''} not written yet — they will print as “NA”: ${empty.slice(0,5).map(x=>x[0].no||x[0].t).join(', ')}${empty.length>5?' …':''}`,`mrGo('sections')`,'Write sections');
  const nb=items.filter(x=>x.lvl==='bad').length;
  box.innerHTML=`<div class="mr-sh"><b>Check before issuing</b><span class="mr-note">${items.length?`${nb?nb+' to fix · ':''}${items.length-nb} to review`:'everything looks complete'}</span></div>
    ${items.length?items.sort((a,b)=>({bad:0,warn:1,info:2}[a.lvl])-({bad:0,warn:1,info:2}[b.lvl])).map(x=>`<div class="mrc mrc-${x.lvl}"><i></i><span>${E(x.txt)}</span>${x.act?`<button type="button" class="dl-btn" onclick="${x.act}">${E(x.lab)} ›</button>`:''}</div>`).join(''):'<div class="op-ok">✓ Nothing missing — the report is ready to generate.</div>'}`;}
async function mrCoverSet(i,input){
  try{
    let v=null;
    if(input&&input.files&&input.files[0]){const [small]=await compressFiles([input.files[0]]);v=await sbStoreDataUrl(small,'monthly/'+mrMonth);}
    const cur=((await sbFetch('qas2_mr_monthly?month=eq.'+mrMonth+'&select=*'))||[])[0];const data={...(cur&&cur.data||{})};const cv=[...(data.cover||[])];cv[i]=v;data.cover=cv.filter((x,k)=>k<2);
    await sbUpsert('qas2_mr_monthly',[{month:mrMonth,data,updated_by:currentUser?.name||'',updated_at:new Date().toISOString()}],'month');mrRender();
  }catch(e){showToast('Could not save the photo: '+e.message,'error');}
}
async function mrCopyAllPrev(btn){
  if(!mrPrev){return;}
  if(mrDirty){showToast('Save your changes first, then copy.','error');return;}
  if(!confirm('Copy from '+mrMonthLabel(mrPrevMonth(mrMonth),true)+' every section that is still empty this month?\n\nSections you already filled are not touched.'))return;
  btn.disabled=true;
  try{const cur=((await sbFetch('qas2_mr_monthly?month=eq.'+mrMonth+'&select=*'))||[])[0];const data={...(cur&&cur.data||{})};let n=0;
    MR_SECTIONS.forEach(s=>{if(!s.carry)return;[s.k,mrIntroKey(s.k)].forEach(k=>{if(data[k]==null&&mrPrev.data[k]!=null){data[k]=mrPrev.data[k];n++;}});});
    await sbUpsert('qas2_mr_monthly',[{month:mrMonth,data,updated_by:currentUser?.name||'',updated_at:new Date().toISOString()}],'month');showToast(n+' section(s) copied ✓');mrRender();}
  catch(e){showToast('Failed: '+e.message,'error');btn.disabled=false;}
}

// ───────── PDF ─────────

// ═════════ MONTHLY REPORT — PDF DESIGNS ═════════
const MR_THEMES=[['signature','Signature','Full-photo cover, dashboard cards'],['blueprint','Blueprint','Engineering drawing style'],['editorial','Editorial','Magazine style, large type'],['classic','Classic','Simple letterhead']];
let mrTheme='signature',mrGlance=true;
try{const t=localStorage.getItem('qas2_mr_theme');if(t&&MR_THEMES.some(x=>x[0]===t))mrTheme=t;mrGlance=localStorage.getItem('qas2_mr_glance')!=='0';}catch(e){}
function mrSetTheme(t){mrTheme=t;try{localStorage.setItem('qas2_mr_theme',t);}catch(e){}document.querySelectorAll('.mr-th').forEach(b=>b.classList.toggle('on',b.dataset.t===t));}
function mrSetGlance(v){mrGlance=!!v;try{localStorage.setItem('qas2_mr_glance',v?'1':'0');}catch(e){}}
function mrThemePicker(){
  return `<div class="mr-thp"><span class="mr-thl">PDF design</span>${MR_THEMES.map(t=>`<button type="button" class="mr-th mr-th-${t[0]}${mrTheme===t[0]?' on':''}" data-t="${t[0]}" onclick="mrSetTheme('${t[0]}')" title="${escapeHtml(t[2])}"><i></i><b>${t[1]}</b><small>${escapeHtml(t[2])}</small></button>`).join('')}
    <label class="mr-glc"><input type="checkbox" ${mrGlance?'checked':''} onchange="mrSetGlance(this.checked)"> Include “Month at a Glance” page</label></div>`;
}
// ── small SVG charts (scale to their box)
function mrNiceTop(mx){if(!(mx>0))return 100;for(const st of [1,2,2.5,5,10,20,25,50,100,200,250,500,1000,2000,2500,5000,10000,20000,25000,50000,1e5,2e5,2.5e5,5e5,1e6]){const t=Math.ceil(mx/st)*st;if(t/st<=5)return t;}return mrNice(mx,4);}
function mrNice(mx,n){if(!(mx>0))return 100;const raw=mx/n,mag=Math.pow(10,Math.floor(Math.log10(raw))),f=raw/mag;return (f<=1?1:f<=2?2:f<=2.5?2.5:f<=5?5:10)*mag*n;}
function mrFmtBig(n){if(n==null||isNaN(n))return '—';if(Math.abs(n)>=1e4&&Math.abs(n)<1e6&&n%1000===0)return (n/1000)+'k';if(Math.abs(n)>=1e6)return (Math.round(n/1e4)/100).toLocaleString('en-US')+'M';return Math.round(n).toLocaleString('en-US');}
function mrSvgBars(days,series,cols,o={}){
  const W=o.w||640,H=o.h||200,pl=34,pb=18,pt=8,pr=6,iw=W-pl-pr,ih=H-pt-pb,N=days.length||1,F=o.mono?'JetBrains Mono,DejaVu Sans Mono,Consolas,monospace':'Inter,Segoe UI,Arial';
  const tot=days.map((_,i)=>series.reduce((a,s)=>a+(s.v[i]||0),0));const mx=mrNiceTop(Math.max(0,...tot)*1.05);
  const bw=iw/N;let s=`<svg viewBox="0 0 ${W} ${H}" width="100%" font-family="${F}" font-size="8.5" preserveAspectRatio="xMidYMid meet">`;
  for(let g=0;g<=4;g++){const y=pt+ih-ih*g/4;s+=`<line x1="${pl}" x2="${W-pr}" y1="${y}" y2="${y}" stroke="${o.grid||'#EEF2F7'}" ${o.dash?'stroke-dasharray="2 3"':''}/><text x="${pl-5}" y="${y+3}" text-anchor="end" fill="#94A3B8">${mrFmtBig(mx*g/4)}</text>`;}
  days.forEach((d,i)=>{let y=pt+ih;series.forEach((sr,k)=>{const v=sr.v[i]||0;if(!v)return;const hh=ih*v/mx;y-=hh;s+=`<rect x="${(pl+i*bw+bw*.17).toFixed(1)}" y="${y.toFixed(1)}" width="${(bw*.66).toFixed(1)}" height="${hh.toFixed(1)}" fill="${cols[k%cols.length]}"${o.round?' rx="1.4"':''}/>`;});
    if(i===0||(i+1)%5===0)s+=`<text x="${(pl+i*bw+bw/2).toFixed(1)}" y="${H-5}" text-anchor="middle" fill="#94A3B8">${i+1}</text>`;});
  if(!tot.some(x=>x))s+=`<text x="${pl+iw/2}" y="${pt+ih/2}" text-anchor="middle" fill="#94A3B8" font-size="11">No readings recorded this month</text>`;
  return s+'</svg>';
}
function mrSvgLine(vals,col,o={}){
  const W=o.w||640,H=o.h||170,pl=40,pb=18,pt=8,pr=o.pr2?30:8,iw=W-pl-pr,ih=H-pt-pb,N=vals.length||1,F=o.mono?'JetBrains Mono,DejaVu Sans Mono,Consolas,monospace':'Inter,Segoe UI,Arial';
  const pv=vals.filter(v=>v!=null);let lo=0,mx=mrNice(Math.max(0,...vals.map(v=>v||0)),4);
  if(o.range&&pv.length){const a=Math.min(...pv),b=Math.max(...pv);const pad=Math.max(1,(b-a)*.15);const st=mrNiceTop((b-a+2*pad)/4)/1||1;lo=Math.max(0,Math.floor((a-pad)/st)*st);mx=lo+Math.ceil((b+pad-lo)/(4*st))*4*st;}
  const X=i=>pl+(N>1?iw*i/(N-1):iw/2),Y=v=>pt+ih-ih*(v-lo)/(mx-lo||1);const id='g'+Math.random().toString(36).slice(2,8);
  let s=`<svg viewBox="0 0 ${W} ${H}" width="100%" font-family="${F}" font-size="8.5"><defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${col}" stop-opacity=".26"/><stop offset="1" stop-color="${col}" stop-opacity="0"/></linearGradient></defs>`;
  for(let g=0;g<=4;g++){const y=pt+ih-ih*g/4;const v=lo+(mx-lo)*g/4;s+=`<line x1="${pl}" x2="${W-pr}" y1="${y}" y2="${y}" stroke="${o.grid||'#EEF2F7'}" ${o.dash?'stroke-dasharray="2 3"':''}/><text x="${pl-5}" y="${y+3}" text-anchor="end" fill="#94A3B8">${o.range&&mx-lo<20?(Math.round(v*10)/10):mrFmtBig(v)}</text>`;}
  const pts=vals.map((v,i)=>v==null?null:[X(i),Y(v)]);const segs=[];let cur=[];pts.forEach(p=>{if(p)cur.push(p);else if(cur.length){segs.push(cur);cur=[];}});if(cur.length)segs.push(cur);
  segs.forEach(sg=>{const d=sg.map(p=>p[0].toFixed(1)+','+p[1].toFixed(1)).join('L');if(sg.length>1&&!o.range)s+=`<path d="M${d}L${sg[sg.length-1][0].toFixed(1)},${pt+ih}L${sg[0][0].toFixed(1)},${pt+ih}Z" fill="url(#${id})"/>`;s+=`<path d="M${d}" fill="none" stroke="${col}" stroke-width="2" stroke-linejoin="round"/>`;if(o.dots&&sg.length>1)sg.forEach(p=>s+=`<circle cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="1.6" fill="#fff" stroke="${col}" stroke-width="1.2"/>`);if(sg.length===1)s+=`<circle cx="${sg[0][0]}" cy="${sg[0][1]}" r="2.5" fill="${col}"/>`;});
  if(o.pr2){const pv=o.pr2.filter(v=>v!=null);if(pv.length){let a=Math.floor(Math.min(...pv)-1),b=Math.ceil(Math.max(...pv)+1);const Y2=v=>pt+ih-ih*(v-a)/(b-a||1);const q=o.pr2.map((v,i)=>v==null?null:[X(i),Y2(v)]).filter(Boolean);
    if(q.length>1)s+=`<path d="M${q.map(p=>p[0].toFixed(1)+','+p[1].toFixed(1)).join('L')}" fill="none" stroke="#F5A524" stroke-width="1.4" stroke-dasharray="3 2"/>`;s+=`<text x="${W-pr+4}" y="${pt+6}" fill="#D97706">${b}</text><text x="${W-pr+4}" y="${pt+ih}" fill="#D97706">${a}</text>`;}}
  [0,9,19,N-1].filter((x,i,a)=>x<N&&a.indexOf(x)===i).forEach(i=>s+=`<text x="${X(i).toFixed(1)}" y="${H-5}" text-anchor="middle" fill="#94A3B8">${i+1}</text>`);
  if(!pts.some(Boolean))s+=`<text x="${pl+iw/2}" y="${pt+ih/2}" text-anchor="middle" fill="#94A3B8" font-size="11">No readings recorded this month</text>`;
  return s+'</svg>';
}
function mrSvgDonut(items,o={}){
  const T=items.reduce((a,x)=>a+x[1],0);const W=260,H=150,cx=72,cy=75,R=60,r=40,F=o.mono?'JetBrains Mono,DejaVu Sans Mono,monospace':'Inter,Segoe UI,Arial';
  let s=`<svg viewBox="0 0 ${W} ${H}" width="100%" font-family="${F}">`,a=-Math.PI/2;
  if(!T)s+=`<circle cx="${cx}" cy="${cy}" r="${(R+r)/2}" fill="none" stroke="#E2E8F0" stroke-width="${R-r}"/>`;
  items.forEach(([n,v,c])=>{if(!v)return;if(v===T){s+=`<circle cx="${cx}" cy="${cy}" r="${(R+r)/2}" fill="none" stroke="${c}" stroke-width="${R-r}"/>`;return;}const b=a+2*Math.PI*v/T,L=b-a>Math.PI?1:0,p=(rr,t)=>[(cx+rr*Math.cos(t)).toFixed(2),(cy+rr*Math.sin(t)).toFixed(2)];const[x1,y1]=p(R,a),[x2,y2]=p(R,b),[x3,y3]=p(r,b),[x4,y4]=p(r,a);s+=`<path d="M${x1},${y1}A${R},${R} 0 ${L} 1 ${x2},${y2}L${x3},${y3}A${r},${r} 0 ${L} 0 ${x4},${y4}Z" fill="${c}"/>`;a=b;});
  s+=`<text x="${cx}" y="${cy+3}" text-anchor="middle" font-size="22" font-weight="800" fill="${o.ink||'#0B1830'}">${T}</text><text x="${cx}" y="${cy+17}" text-anchor="middle" font-size="8" letter-spacing="1" fill="#64748B">POINTS</text>`;
  items.forEach(([n,v,c],i)=>s+=`<rect x="152" y="${30+i*24}" width="9" height="9" rx="2" fill="${c}"/><text x="166" y="${38+i*24}" font-size="10" fill="#334155">${n}</text><text x="256" y="${38+i*24}" font-size="10.5" font-weight="800" text-anchor="end" fill="${o.ink||'#0B1830'}">${v}</text>`);
  return s+'</svg>';
}
function mrSpark(vals,col){const v=vals.map(x=>x||0);const mx=Math.max(...v,0)||1,W=140,H=26;if(v.length<2)return '';const p=v.map((x,i)=>[(W*i/(v.length-1)).toFixed(1),(H-2-(H-4)*x/mx).toFixed(1)]);return `<svg viewBox="0 0 ${W} ${H}" width="100%" height="24" preserveAspectRatio="none"><path d="M${p.map(x=>x.join(',')).join('L')}" fill="none" stroke="${col}" stroke-width="1.6" vector-effect="non-scaling-stroke"/></svg>`;}
function mrPlantSchematic(c){
  let s=`<svg viewBox="0 0 714 300" width="100%"><g fill="none" stroke="${c}" stroke-width="1.3" font-family="JetBrains Mono,DejaVu Sans Mono,monospace" font-size="9">`;
  [0,1,2].forEach(i=>{const x=30+i*150;s+=`<rect x="${x}" y="150" width="80" height="34" rx="3"/><text x="${x+40}" y="171" text-anchor="middle" fill="${c}" stroke="none">GT1${i+1}</text><circle cx="${x}" cy="167" r="11"/><text x="${x}" y="170" text-anchor="middle" fill="${c}" stroke="none" font-size="7">G</text><path d="M${x+80},167 h20"/><rect x="${x+100}" y="80" width="40" height="104"/><text x="${x+120}" y="135" text-anchor="middle" fill="${c}" stroke="none" font-size="8" transform="rotate(-90 ${x+120} 135)">HRSG ${i+1}</text><path d="M${x+110},80 v-60 h20 v60"/><path d="M${x+120},20 v-6" stroke-dasharray="2 2"/><path d="M${x+140},100 h${480-x-140}" stroke-dasharray="4 3"/>`;});
  [0,1].forEach(j=>{const x=510+j*100,y=120;s+=`<path d="M${x},${y+30} l56,-14 v58 l-56,-14 z"/><text x="${x+28}" y="${y+48}" text-anchor="middle" fill="${c}" stroke="none">ST2${j+1}</text><circle cx="${x+76}" cy="${y+45}" r="11"/><text x="${x+76}" y="${y+48}" text-anchor="middle" fill="${c}" stroke="none" font-size="7">G</text>`;});
  s+=`<path d="M480,100 v20 M480,100 h130 v20"/><rect x="505" y="215" width="180" height="40" rx="3"/><text x="595" y="239" text-anchor="middle" fill="${c}" stroke="none">ACC · AIR COOLED CONDENSER</text><path d="M538,175 v40 M638,175 v40" stroke-dasharray="3 2"/><path d="M20,272 h670" stroke-dasharray="1 4"/><text x="20" y="292" fill="${c}" stroke="none" font-size="8.5">SCHEMATIC · NOT TO SCALE · 3 × GT + 3 × HRSG + 2 × ST · 1980 MW</text></g></svg>`;
  return s;
}
// highlights from the "Operation Event Summary" text (or the executive summary bullets)
// highlights for the glance page: milestones and trips / shutdowns from Operations ▸ Events first, then the 3.1.1 text
function mrEvHighlights(L,d,max){const r=mrRange(mrMonth);const inM=x=>x&&evDate(x)>=r.from&&evDate(x)<=r.to;
  const dd=ts=>{const x=new Date(evDate(ts)+'T12:00:00');return {day:String(x.getDate()).padStart(2,'0'),mon:x.toLocaleString('en-GB',{month:'short'}).toUpperCase(),wd:x.toLocaleString('en-GB',{weekday:'short'})};};
  const out=[];(L||[]).filter(e=>inM(e.event_at)&&e.kind!=='Start-up').forEach(e=>{const u=e.equipment||'Plant';const x=dd(e.event_at);
    if(e.kind==='Milestone'){out.push({...x,unit:u,title:e.cause||'Milestone',sub:`Achieved ${x.wd} ${evTime(e.event_at)}${e.notes?' · '+String(e.notes).replace(/\s+/g,' '):''}`,tag:'Milestone',k:'ms',rank:0,ts:e.event_at});return;}
    const dn=evDown(e);const cause=String(e.cause||'Cause under investigation').replace(/\s+/g,' ').replace(/\.$/,'');
    const k=e.kind==='Trip'?'tr':e.kind==='Planned shutdown'?'pl':'sd';
    out.push({...x,unit:u,title:(e.kind==='Trip'?'Unit trip':e.kind)+(e.first_out?' · '+e.first_out:''),sub:cause,dur:e.back_at?evDur(dn):'Out of service',back:e.back_at?'Back '+(evDate(e.back_at)===evDate(e.event_at)?evTime(e.back_at):dd(e.back_at).day+' '+dd(e.back_at).mon+' '+evTime(e.back_at)):'',out:!e.back_at,tag:e.kind==='Trip'?'Trip':e.kind==='Planned shutdown'?'Planned':e.kind==='Forced shutdown'?'Forced shutdown':e.kind,k,rank:1,ts:e.event_at,at:evTime(e.event_at)});});
  out.sort((a,b)=>a.rank-b.rank||new Date(a.ts)-new Date(b.ts));
  // only the events log — the 3.1.1 text is not repeated here
  return out.slice(0,max||6);}
function mrHighlights(d,max){
  const out=[];const src=String(d.ops_events||'')+'\n'+String(d.exec||'');let per='';
  src.split('\n').forEach(l=>{const t=l.trim();if(!t)return;
    const pm=t.match(/^(\d{1,2})(?:\s*[~–-]\s*(\d{1,2}))?\s+([A-Za-z]{3})/);if(pm&&!/^[•\-\*]/.test(t)){per=pm[1].padStart(2,'0')+(pm[2]?'–'+pm[2].padStart(2,'0'):'')+' '+pm[3].toUpperCase();return;}
    if(!/^[•\-\*]/.test(t))return;let x=t.replace(/^[•\-\*]\s*/,'');let tag='',cls='';
    const m=x.match(/^(Achievement|Completed|Ongoing|In progress|On hold)\s*:\s*/i);if(m){const k=m[1].toLowerCase();x=x.slice(m[0].length);tag=k==='achievement'?'Achieved':k==='completed'?'Done':k==='on hold'?'On hold':'Ongoing';cls=k==='achievement'||k==='completed'?'ok':k==='on hold'?'hd':'on';}
    if(out.some(o=>o.t===x))return;out.push({d:per,t:x,tag,cls,rank:cls==='ok'&&tag==='Achieved'?0:cls==='ok'?1:cls==='on'?2:cls==='hd'?3:1});});
  return out.sort((a,b)=>a.rank-b.rank).slice(0,max||6);
}
function mrThemeBuild(theme,c){
  // a fuel gas pressure of 0 means it was not read (the line stops there instead of dropping to zero)
  c={...c,pr:(c.pr||[]).map(v=>v!=null&&v>0?v:null)};
  const E=c.E,L=c.logo?`<img src="${c.logo}" alt="WWMC">`:'',EN=`<img src="${c.energy}" alt="Wahat Al Wusta Energy">`;
  const k=c.k,ph=c.cover||[];const monNum=String(+c.month.slice(5,7)),yr=c.month.slice(0,4),monName=c.monthName,monShort=c.monthShort.toUpperCase();
  const unitCols={signature:['#1F3864','#4472C4','#7FC8F8','#3BAA35','#9BD18B'],blueprint:['#0A2342','#2E7DC4','#7FC8F8','#9FB3D1','#C7D7EA'],editorial:['#12264A','#4472C4','#B08D57','#3BAA35','#9DB4D6'],classic:['#1F3864','#4472C4','#7FC8F8','#3BAA35','#9BD18B']}[theme];
  const mono=theme==='blueprint';const series=c.units.map((u,i)=>({n:u,v:c.power[u]}));
  const legend=(c.units.some(u=>(c.power[u]||[]).some(Boolean))?c.units.filter(u=>(c.power[u]||[]).some(Boolean)):c.units).map(u=>`<span><i style="background:${unitCols[c.units.indexOf(u)]}"></i>${u}</span>`).join('');
  const bars=(w,h,extra)=>mrSvgBars(c.days,series,unitCols,{w,h,mono,round:!mono,dash:mono,grid:mono?'#CBD5E1':theme==='editorial'?'#E7E3DA':'#EEF2F7',...(extra||{})});
  const fgLine=(w,h)=>mrSvgLine(c.pr,mono?'#2E7DC4':'#D97706',{w,h,mono,dash:mono,range:1,dots:1,grid:mono?'#CBD5E1':theme==='editorial'?'#E7E3DA':'#EEF2F7'});
  const prv=c.pr.filter(v=>v!=null);const prStat=prv.length?`avg ${mrFmt(prv.reduce((a,b)=>a+b,0)/prv.length,1)} · min ${mrFmt(Math.min(...prv),1)} · max ${mrFmt(Math.max(...prv),1)} barg · ${prv.length} day${prv.length===1?'':'s'} read`:'no pressure readings this month';
  const pTot=c.units.reduce((a,u)=>a+(c.power[u]||[]).reduce((x,v)=>x+(v||0),0),0);
  const donut=mrSvgDonut([['Closed',c.punch.closed,'#16A34A'],['Open — A',c.punch.A,'#DC2626'],['Open — B',c.punch.B,'#F5A524'],['Open — C',c.punch.C,'#7FC8F8']],{mono});
  const hl=c.highlights;const hlList=hl.length?`<ul class="g-ev">${hl.map(h=>`<li class="k-${h.k||'tx'}"><div class="dt"><b>${E(h.day||'·')}</b><span>${E(h.mon||monShort)}</span></div><div class="mk"><i></i></div><div class="bd">
      <div class="tt">${h.unit?`<b>${E(h.unit)}</b>`:''}<span>${E(h.title)}</span>${h.tag?`<em>${E(h.tag)}</em>`:''}</div>
      ${h.sub?`<div class="sb">${E(h.sub)}</div>`:''}${h.dur?`<div class="mt">${h.at?`<span>${E(h.at)}</span>`:''}${h.back?`<span>${E(h.back)}</span>`:''}<span class="du${h.out?' out':''}">${E(h.dur)}</span></div>`:''}</div></li>`).join('')}</ul>`:'<p class="g-none">No trips, shutdowns or milestones were logged in Operations ▸ Events this month.</p>';
  const meta=[['Document No.',c.docNo],['Period',c.period],['O&M Operator','Wahat Al Wusta Maintenance Company'],['Owner','Wahat Al Wusta Energy Company']];
  const kp4=[[mrFmtBig(k.power),'MWh generated'],[mrFmtBig(k.fuel),'MMBTU fuel gas'],[String(k.open),'Open punch points'],[String(k.crOpen),'Open CR cases']];
  const prA=c.pr.filter(v=>v!=null);const prLi=c.pr.map((v,i)=>v==null?-1:i).filter(i=>i>=0).pop();const fuelV=k.fuel>0?[mrFmtBig(k.fuel),'MMBTU','Fuel gas consumption']:[prLi!=null?mrFmt(c.pr[prLi],1):'—','barg','Fuel gas pressure'];
  const spk=[[mrFmtBig(k.power),'MWh','Power generated',k.powerNote,c.dayTotals,'#1F3864'],[fuelV[0],fuelV[1],fuelV[2],k.fuel>0?k.fuelNote:'',k.fuel>0?c.fg:prA,'#D97706'],[mrFmtBig(k.rhr),'h','Running hours',k.rhrNote,c.dayHours,'#3BAA35'],[String(k.open),'pts','Open punch',k.punchNote,c.openTrend,'#F5A524']];
  const T={};
  // ───────── SIGNATURE
  T.signature={
    cover:`<div class="cover cv-sig">${ph[0]?`<div class="ph" style="background-image:url('${E(ph[0])}')"></div>`:'<div class="ph ph-none"></div>'}
      <div class="top">${L||'<span></span>'}<div class="mid">Qassim-2 IPP · Operations &amp; Maintenance</div>${EN}</div>
      <div class="mo">${monNum}</div>
      <div class="ttl"><div class="kick">Monthly Plant Report</div><h1>Qassim-2<br>1980 MW CCGT</h1><div class="sub">Operations &amp; Maintenance readiness · Commissioning support</div><div class="mlabel"><i></i>${E(monName)}</div></div>
      <div class="kp">${kp4.map(x=>`<div><b>${E(x[0])}</b><span>${E(x[1])}</span></div>`).join('')}</div>
      <div class="meta">${meta.map(m=>`<div><i>${E(m[0])}</i>${E(m[1])}</div>`).join('')}</div></div>`,
    header:`<div class="rh">${L||'<span></span>'}<div class="c"><b>Monthly Plant Report</b><span>Qassim-2 · ${E(monName)}</span></div>${EN}</div>`,
    glance:`<div class="sh"><div class="n">◆</div><div><h2 class="gh">Month at a Glance</h2><p>Key figures, trends and highlights for ${E(monName)}</p></div></div>
      <div class="kpis">${spk.map(x=>`<div class="k"><i>${E(x[2])}</i><b>${E(x[0])} <u>${E(x[1])}</u></b><small>${E(x[3]||'')}</small>${mrSpark(x[4],x[5])}</div>`).join('')}</div>
      <div class="g2"><div class="card"><h3>Daily Power Production</h3><div class="cs">MWh per day, by unit · month total ${E(mrFmtBig(pTot))} MWh</div>${bars(420,190)}<div class="lg">${legend}</div></div>
        <div class="card"><h3>Punch List Status</h3><div class="cs">All points at month end</div>${donut}</div></div>
      <div class="g2"><div class="card"><h3>Fuel Gas Pressure</h3><div class="cs">barg, daily reading · ${E(prStat)}</div>${fgLine(420,170)}</div>
        <div class="card"><h3>Highlights</h3>${hlList}</div></div>`,
    css:`
      .cv-sig{background:#0B1830}.cv-sig .ph{position:absolute;inset:0 0 auto 0;height:720px;background:center/cover no-repeat}.cv-sig .ph-none{background:radial-gradient(120% 90% at 80% 10%,#2E5597 0%,#16294A 55%,#0B1830 100%)}
      .cv-sig .ph-none::before{content:"";position:absolute;inset:0;background:repeating-linear-gradient(135deg,rgba(255,255,255,.04) 0 2px,transparent 2px 16px)}
      .cv-sig .ph::after{content:"";position:absolute;inset:0;background:linear-gradient(180deg,rgba(11,24,48,.35) 0%,rgba(11,24,48,0) 30%,rgba(11,24,48,.55) 62%,#0B1830 100%)}
      .cv-sig .top{position:absolute;top:0;left:0;right:0;height:96px;background:rgba(255,255,255,.95);display:flex;align-items:center;justify-content:space-between;padding:0 44px}.cv-sig .top img{height:54px;max-width:200px;object-fit:contain}
      .cv-sig .top .mid{font:600 10px Inter,Segoe UI,Arial;letter-spacing:.32em;color:#1F3864;text-transform:uppercase}
      .cv-sig .ttl{position:absolute;left:44px;right:44px;top:470px;color:#fff}.cv-sig .kick{font:700 12px Inter,Segoe UI;letter-spacing:.38em;text-transform:uppercase;color:#7FC8F8;display:flex;align-items:center;gap:12px}.cv-sig .kick::before{content:"";width:34px;height:3px;background:#3BAA35}
      .cv-sig h1{font:800 64px/.98 Inter,Segoe UI,Arial;letter-spacing:-.025em;margin:16px 0 14px;color:#fff}.cv-sig .sub{font:500 16px Inter,Segoe UI;color:#C9D8EE}
      .cv-sig .mo{position:absolute;right:40px;top:440px;font:900 230px/1 Inter,Segoe UI,Arial;color:transparent;-webkit-text-stroke:2px rgba(255,255,255,.35);letter-spacing:-.05em}
      .cv-sig .mlabel{display:inline-flex;gap:10px;align-items:center;margin-top:22px;background:#fff;color:#0B1830;font:800 18px Inter,Segoe UI;padding:10px 18px;border-radius:6px}.cv-sig .mlabel i{width:10px;height:10px;border-radius:50%;background:#3BAA35}
      .cv-sig .kp{position:absolute;left:44px;right:44px;top:780px;display:grid;grid-template-columns:repeat(4,1fr);gap:12px}.cv-sig .kp div{border:1px solid rgba(255,255,255,.16);background:rgba(255,255,255,.05);border-radius:12px;padding:16px;color:#fff}
      .cv-sig .kp b{display:block;font:800 30px Inter,Segoe UI;letter-spacing:-.01em}.cv-sig .kp span{display:block;font:600 10.5px Inter,Segoe UI;color:#9FB3D1;margin-top:4px;text-transform:uppercase;letter-spacing:.08em}
      .cv-sig .kp div:nth-child(1){border-top:3px solid #3BAA35}.cv-sig .kp div:nth-child(2){border-top:3px solid #7FC8F8}.cv-sig .kp div:nth-child(3){border-top:3px solid #F5A524}.cv-sig .kp div:nth-child(4){border-top:3px solid #E8EEF7}
      .cv-sig .meta{position:absolute;left:44px;right:44px;bottom:40px;display:grid;grid-template-columns:repeat(4,1fr);gap:12px;border-top:1px solid rgba(255,255,255,.14);padding-top:18px}.cv-sig .meta div{font:500 11px Inter,Segoe UI;color:#E8EEF7}.cv-sig .meta i{display:block;font:700 8.5px Inter,Segoe UI;letter-spacing:.14em;color:#7A8CA8;text-transform:uppercase;font-style:normal;margin-bottom:4px}
      .rh{display:flex;align-items:center;justify-content:space-between;padding-bottom:10px;border-bottom:1px solid #E2E8F0;position:relative}.rh::after{content:"";position:absolute;left:0;bottom:-1px;width:90px;height:3px;background:linear-gradient(90deg,#1F3864,#3BAA35)}.rh img{height:38px;max-width:150px;object-fit:contain}.rh .c{text-align:center}.rh .c b{display:block;font:800 13px Inter,Segoe UI;color:#0B1830}.rh .c span{font:700 9px Inter,Segoe UI;color:#4472C4;letter-spacing:.24em;text-transform:uppercase}
      h2{display:flex;align-items:flex-end;gap:14px;margin:30px 0 14px;font:800 22px Inter,Segoe UI;color:#0B1830;letter-spacing:-.01em;break-after:avoid;page-break-after:avoid}h2 .no{font:900 46px/.8 Inter,Segoe UI;color:#E3EAF5;letter-spacing:-.04em}
      h3{font:800 14px Inter,Segoe UI;color:#0B1830;margin:20px 0 8px;padding-left:10px;border-left:3px solid #4472C4;break-after:avoid;page-break-after:avoid}h3 .no{color:#4472C4;margin-right:8px}
      h4{font:700 12px Inter,Segoe UI;color:#1F3864;margin:16px 0 6px;break-after:avoid;page-break-after:avoid}h4 .no{color:#4472C4;margin-right:8px}
      table.t{border:1px solid #E2E8F0;border-radius:8px;border-collapse:separate;border-spacing:0}table.t th{background:#1F3864;color:#fff;font:700 8.4pt Inter,Segoe UI;border-right:1px solid #2F4A78}table.t thead tr:first-child th:first-child{border-top-left-radius:7px}table.t thead tr:first-child th:last-child{border-top-right-radius:7px}
      table.t td{border-top:1px solid #EEF2F7;border-right:1px solid #EEF2F7}table.t tbody tr:nth-child(even) td{background:#F7F9FC}table.t caption{color:#1F3864}table.t tfoot th{background:#EEF3FB;color:#1F3864}
      .toc h2{margin-top:0}.toc a .tn{color:#4472C4}.toc-2 a{background:#F2F6FB;border-left:4px solid #1F3864}
      .glance .sh{display:flex;align-items:flex-end;gap:16px;margin-bottom:20px}.glance .sh .n{font:900 40px/1 Inter,Segoe UI;color:#3BAA35}.glance .gh{margin:0;font:800 28px Inter,Segoe UI;display:block}.glance .sh p{font:500 12px Inter,Segoe UI;color:#64748B;margin-top:4px}
      .glance .kpis{display:grid;grid-template-columns:repeat(4,1fr);gap:10px}.glance .k{border:1px solid #E6EBF2;border-radius:12px;padding:12px 13px 8px}.glance .k i{font:700 8.5pt Inter,Segoe UI;letter-spacing:.1em;color:#64748B;text-transform:uppercase;font-style:normal}.glance .k b{display:block;font:800 22px Inter,Segoe UI;color:#0B1830;margin:5px 0 1px}.glance .k b u{text-decoration:none;font-size:11px;color:#94A3B8;font-weight:600}.glance .k small{display:block;font:600 9.5px Inter,Segoe UI;color:#16A34A;min-height:13px}
      .glance .g2{display:grid;grid-template-columns:1.55fr 1fr;gap:12px;margin-top:12px}.glance .card{border:1px solid #E6EBF2;border-radius:12px;padding:14px;break-inside:avoid}.glance .card h3{border:0;padding:0;margin:0;font:800 12.5px Inter,Segoe UI}.glance .cs{font:500 10px Inter,Segoe UI;color:#64748B;margin:2px 0 8px}`
  };
  // ───────── BLUEPRINT
  T.blueprint={
    cover:`<div class="cover cv-bp"><div class="bgrid"></div><div class="frame"></div>
      <div class="logos"><div class="lb">${L}</div><div class="lb">${EN}</div></div>
      <div class="ttl"><div class="k">// MONTHLY PLANT REPORT</div><h1>Qassim-2<br>1980 MW CCGT</h1><div class="s">3 × SGT6-9000HL · 3 × HRSG · 2 × SST-5000</div><div class="mo">${E(monShort)} · ${E(yr)}</div></div>
      <div class="plant">${mrPlantSchematic('#7FC8F8')}</div>
      <div class="kp">${[['POWER',mrFmtBig(k.power)+' MWh'],['FUEL GAS',mrFmtBig(k.fuel)+' MMBTU'],['OPEN PUNCH',String(k.open)],['OPEN CR',String(k.crOpen)]].map(x=>`<div><span>${x[0]}</span><b>${E(x[1])}</b></div>`).join('')}</div>
      <div class="tb"><div class="w3"><i>Title</i>Monthly O&amp;M Report — ${E(monName)}</div><div><i>Doc No.</i>${E(c.docNo)}</div><div><i>Rev</i>00</div><div><i>Date</i>${E(c.issue)}</div><div><i>Prepared</i>${E(c.prepared)}</div><div><i>Checked</i>—</div><div><i>Approved</i>—</div></div></div>`,
    header:`<div class="rh"><div class="l">${L}</div><div class="c"><b>MONTHLY PLANT REPORT</b><span>QASSIM-2 · ${E(monShort)} ${E(yr)}</span></div><div class="r">${EN}</div></div>`,
    glance:`<div class="st"><span class="n">◆</span><span class="gh">Month at a Glance</span><span class="ln"></span></div>
      <div class="kpis">${[['Power',mrFmtBig(k.power),'MWh · Σ month'],[k.fuel>0?'Fuel gas':'Fuel gas pressure',fuelV[0],fuelV[1]+(k.fuel>0?' · Σ month':'')],['Open punch',String(k.open).padStart(3,'0'),`A:${c.punch.A} B:${c.punch.B} C:${c.punch.C}`],['Running hours',mrFmtBig(k.rhr),'h · Σ month']].map(x=>`<div><i>${E(x[0])}</i><b>${E(x[1])}</b><small>${E(x[2])}</small></div>`).join('')}</div>
      <div class="box"><div class="bh"><span>FIG. 1 — DAILY POWER PRODUCTION [MWh] · TOTAL ${E(mrFmtBig(pTot))}</span><span>${(c.units.filter(u=>(c.power[u]||[]).some(Boolean)).join(' · '))||c.units.join(' · ')}</span></div><div class="bb">${bars(690,190)}</div></div>
      <div class="two"><div class="box"><div class="bh"><span>FIG. 2 — FUEL GAS PRESSURE [barg]</span></div><div class="bb">${fgLine(340,170)}<div class="lg">${E(prStat)}</div></div></div>
        <div class="box"><div class="bh"><span>FIG. 3 — PUNCH LIST</span></div><div class="bb">${donut}</div></div></div>
      <div class="box"><div class="bh"><span>TAB. 1 — HIGHLIGHTS</span></div><div class="bb">${hlList}</div></div>`,
    css:`
      .cv-bp{background:#0A2342;color:#CFE6FF}.cv-bp .bgrid{position:absolute;inset:0;background-image:linear-gradient(rgba(127,200,248,.09) 1px,transparent 1px),linear-gradient(90deg,rgba(127,200,248,.09) 1px,transparent 1px),linear-gradient(rgba(127,200,248,.04) 1px,transparent 1px),linear-gradient(90deg,rgba(127,200,248,.04) 1px,transparent 1px);background-size:80px 80px,80px 80px,16px 16px,16px 16px}
      .cv-bp .frame{position:absolute;inset:22px;border:1.5px solid rgba(127,200,248,.55)}.cv-bp .frame::after{content:"";position:absolute;inset:6px;border:.6px solid rgba(127,200,248,.3)}
      .cv-bp .logos{position:absolute;top:48px;left:52px;right:52px;display:flex;justify-content:space-between}.cv-bp .lb{background:#fff;border-radius:6px;padding:8px 12px}.cv-bp .lb img{height:44px;max-width:170px;object-fit:contain;display:block}
      .cv-bp .ttl{position:absolute;left:52px;top:170px}.cv-bp .k{font:600 12px "JetBrains Mono","DejaVu Sans Mono",Consolas,monospace;letter-spacing:.3em;color:#7FC8F8}.cv-bp h1{font:800 58px/1 Inter,Segoe UI,Arial;color:#fff;margin:14px 0 10px;letter-spacing:-.015em}.cv-bp .s{font:500 15px Inter,Segoe UI;color:#9DC4EA}
      .cv-bp .mo{display:inline-block;margin-top:20px;border:1.5px solid #7FC8F8;color:#fff;font:700 20px "JetBrains Mono","DejaVu Sans Mono",Consolas,monospace;padding:8px 16px;letter-spacing:.1em}
      .cv-bp .plant{position:absolute;left:40px;right:40px;top:440px}
      .cv-bp .kp{position:absolute;left:52px;bottom:56px;width:250px}.cv-bp .kp div{display:flex;justify-content:space-between;border-bottom:.6px dashed rgba(127,200,248,.35);padding:7px 0;font:600 11px "JetBrains Mono","DejaVu Sans Mono",monospace;color:#9DC4EA}.cv-bp .kp b{color:#fff}
      .cv-bp .tb{position:absolute;right:22px;bottom:22px;width:440px;border-left:1.5px solid rgba(127,200,248,.55);border-top:1.5px solid rgba(127,200,248,.55);background:rgba(10,35,66,.92);display:grid;grid-template-columns:1fr 1fr 1fr}
      .cv-bp .tb div{border-right:.6px solid rgba(127,200,248,.3);border-bottom:.6px solid rgba(127,200,248,.3);padding:7px 10px;font:600 11px "JetBrains Mono","DejaVu Sans Mono",monospace;color:#fff}.cv-bp .tb i{display:block;font:600 7.5px Inter,Segoe UI;letter-spacing:.16em;color:#7FC8F8;font-style:normal;text-transform:uppercase;margin-bottom:3px}.cv-bp .tb .w3{grid-column:span 3;font:800 14px Inter,Segoe UI}
      body{font-size:10pt}.rh{display:grid;grid-template-columns:150px 1fr 150px;border:1.2px solid #1F3864;height:58px}.rh>div{display:flex;align-items:center;justify-content:center;border-right:1.2px solid #1F3864}.rh>div:last-child{border:0}.rh img{max-height:38px;max-width:130px;object-fit:contain}.rh .c{flex-direction:column}.rh b{font:800 13px Inter,Segoe UI;color:#1F3864;letter-spacing:.04em}.rh span{font:600 9px "JetBrains Mono","DejaVu Sans Mono",monospace;letter-spacing:.2em;color:#2E7DC4}
      h2{display:flex;align-items:center;gap:10px;font:800 17px Inter,Segoe UI;color:#1F3864;margin:24px 0 12px;break-after:avoid;page-break-after:avoid}h2 .no{font:700 12px "JetBrains Mono","DejaVu Sans Mono",monospace;color:#fff;background:#1F3864;padding:5px 9px}h2::after{content:"";flex:1;height:1.2px;background:#1F3864}
      h3,h4{font:700 12.5px Inter,Segoe UI;color:#0A2342;margin:16px 0 6px;break-after:avoid;page-break-after:avoid}h4{font-size:11.5px}h3 .no,h4 .no{font:700 10.5px "JetBrains Mono","DejaVu Sans Mono",monospace;color:#2E7DC4;margin-right:8px;border:1px solid #2E7DC4;padding:1px 5px}
      p.na{font-family:"JetBrains Mono","DejaVu Sans Mono",monospace;font-style:normal;color:#94A3B8}
      table.t{border:1.2px solid #1F3864;border-collapse:collapse}table.t th{background:#1F3864;color:#fff;font:700 7.8pt "JetBrains Mono","DejaVu Sans Mono",monospace;letter-spacing:.06em;text-transform:uppercase;border:1px solid #1F3864}table.t td{border:.6px solid #9FB3D1;font-variant-numeric:tabular-nums}table.t caption{font:700 8.4pt "JetBrains Mono","DejaVu Sans Mono",monospace;letter-spacing:.08em;color:#1F3864;text-transform:uppercase}table.t tfoot th{background:#DCE7F5;color:#0A2342}
      .toc h2::after{display:none}.toc a .tn{font-family:"JetBrains Mono","DejaVu Sans Mono",monospace;color:#2E7DC4}.toc-2 a{background:none;border:1.2px solid #1F3864;border-left:6px solid #1F3864}
      .glance .st{display:flex;gap:12px;align-items:center;margin-bottom:14px}.glance .st .n{font:700 13px "JetBrains Mono","DejaVu Sans Mono",monospace;color:#fff;background:#1F3864;padding:6px 10px}.glance .gh{font:800 21px Inter,Segoe UI;color:#1F3864}.glance .st .ln{flex:1;height:1.2px;background:#1F3864}
      .glance .kpis{display:grid;grid-template-columns:repeat(4,1fr);border:1.2px solid #1F3864}.glance .kpis div{padding:10px 12px;border-right:.6px solid #9FB3D1}.glance .kpis div:last-child{border:0}.glance .kpis i{font:700 8px Inter,Segoe UI;letter-spacing:.16em;color:#2E7DC4;font-style:normal;text-transform:uppercase}.glance .kpis b{display:block;font:700 21px "JetBrains Mono","DejaVu Sans Mono",monospace;color:#0A2342;margin-top:3px;letter-spacing:-.03em}.glance .kpis small{font:500 9px "JetBrains Mono","DejaVu Sans Mono",monospace;color:#64748B}
      .glance .box{border:1.2px solid #1F3864;margin-top:12px;break-inside:avoid}.glance .bh{background:#1F3864;color:#fff;font:700 9px "JetBrains Mono","DejaVu Sans Mono",monospace;letter-spacing:.12em;padding:5px 10px;display:flex;justify-content:space-between}.glance .bb{padding:10px}.glance .two{display:grid;grid-template-columns:1.25fr 1fr;gap:12px}
      .glance .g-hl li b{font-family:"JetBrains Mono","DejaVu Sans Mono",monospace;color:#2E7DC4}`
  };
  // ───────── EDITORIAL
  const hero0=hl.find(h=>h.k==='ms'||h.tag==='Achieved')||hl[0];const hero=hero0?{t:(hero0.unit?hero0.unit+' — ':'')+(hero0.title||hero0.t||''),d:hero0.day?hero0.day+' '+(hero0.mon||''):hero0.d}:null;
  T.editorial={
    cover:`<div class="cover cv-ed"><div class="strip"><div class="num">${monNum}</div><div class="yr">${E(yr)}</div><div class="gb"></div><div class="v">Wahat Al Wusta · Qassim-2 IPP</div></div>
      <div class="logos">${L||'<span></span>'}${EN}</div>
      <div class="ttl"><div class="k">Monthly Plant Report</div><h1>The <b>Qassim-2</b><br>1980 MW CCGT<br><b>${E(c.monthOnly)}</b> review</h1><p>Operations &amp; maintenance readiness, plant performance and commissioning support for the month.</p></div>
      ${ph[0]?`<div class="photo" style="background-image:url('${E(ph[0])}')"></div>`:'<div class="photo ph-none"></div>'}${ph[1]?`<div class="photo2" style="background-image:url('${E(ph[1])}')"></div>`:''}
      <div class="kp">${kp4.map(x=>`<div><b>${E(x[0])}</b><span>${E(x[1])}</span></div>`).join('')}</div></div>`,
    header:`<div class="rh">${L||'<span></span>'}<div class="c">Monthly Plant Report · ${E(monName)}</div>${EN}</div>`,
    glance:`<div class="k">At a glance</div><h2 class="gh">${E(c.monthOnly)}, <b>in numbers</b>.</h2>
      <div class="big"><div><b>${E(mrFmtBig(k.power))}<small>MWh</small></b><span>Power generated</span></div><div><b>${E(fuelV[0])}<small>${E(fuelV[1])}</small></b><span>${E(fuelV[2])}</span></div><div><b>${k.open}</b><span>Open punch points</span></div></div>
      ${hero?`<div class="q">${E(hero.t)}<small>Highlight of the month${hero.d?' · '+E(hero.d):''}</small></div>`:''}
      <div class="cols"><div><h3>Power generation by day <small class="hu">MWh · total ${E(mrFmtBig(pTot))}</small></h3>${bars(400,150)}<div class="lg">${legend}</div><h3 style="margin-top:14px">Fuel gas pressure by day <small class="hu">barg</small></h3>${fgLine(400,115)}<div class="lg">${E(prStat)}</div><h3 style="margin-top:14px">Punch list</h3><div style="max-width:300px">${donut}</div></div><div><h3>Events</h3>${hlList}</div></div>`,
    css:`
      .cv-ed{background:#fff}.cv-ed .strip{position:absolute;left:0;top:0;bottom:0;width:250px;background:#12264A}.cv-ed .num{position:absolute;left:28px;top:120px;font:900 200px/.8 Inter,Segoe UI,Arial;color:#fff;letter-spacing:-.07em}.cv-ed .yr{position:absolute;left:36px;top:300px;font:300 54px Inter,Segoe UI;color:#7FC8F8}
      .cv-ed .v{position:absolute;left:36px;bottom:60px;font:700 10px Inter,Segoe UI;letter-spacing:.36em;color:#7A8CA8;writing-mode:vertical-rl;transform:rotate(180deg);text-transform:uppercase}.cv-ed .gb{position:absolute;left:36px;top:390px;width:60px;height:5px;background:#3BAA35}
      .cv-ed .logos{position:absolute;top:44px;left:290px;right:44px;display:flex;justify-content:space-between;align-items:center}.cv-ed .logos img{height:50px;max-width:200px;object-fit:contain}
      .cv-ed .ttl{position:absolute;left:290px;right:44px;top:150px}.cv-ed .k{font:700 11px Inter,Segoe UI;letter-spacing:.4em;color:#B08D57;text-transform:uppercase}.cv-ed h1{font:300 56px/1.03 Inter,Segoe UI,Arial;color:#12264A;letter-spacing:-.03em;margin-top:18px}.cv-ed h1 b{font-weight:800}.cv-ed .ttl p{font:400 15px/1.6 Inter,Segoe UI;color:#4B5563;margin-top:18px;max-width:420px}
      .cv-ed .photo{position:absolute;left:290px;right:0;top:480px;height:370px;background:center/cover no-repeat;border-radius:185px 0 0 185px}.cv-ed .ph-none{background:linear-gradient(120deg,#12264A,#2E5597 60%,#7FC8F8)}
      .cv-ed .photo2{position:absolute;left:250px;top:780px;width:200px;height:140px;background:center/cover no-repeat;border:6px solid #fff;border-radius:14px;box-shadow:0 10px 30px rgba(0,0,0,.18)}
      .cv-ed .kp{position:absolute;left:480px;right:44px;bottom:56px;display:grid;grid-template-columns:1fr 1fr;gap:18px 26px}.cv-ed .kp b{display:block;font:300 34px Inter,Segoe UI;color:#12264A;letter-spacing:-.02em}.cv-ed .kp span{font:600 9.5px Inter,Segoe UI;letter-spacing:.14em;color:#8A8F98;text-transform:uppercase}
      .rh{display:flex;justify-content:space-between;align-items:center;padding-bottom:12px;border-bottom:1px solid #12264A}.rh img{height:32px;max-width:140px;object-fit:contain}.rh .c{font:600 9.5px Inter,Segoe UI;letter-spacing:.3em;color:#12264A;text-transform:uppercase}
      h2{font:300 30px/1.1 Inter,Segoe UI;color:#12264A;letter-spacing:-.02em;margin:34px 0 14px;break-after:avoid;page-break-after:avoid}h2 .no{display:block;font:700 10px Inter,Segoe UI;letter-spacing:.4em;color:#B08D57;margin-bottom:8px}h2 .no::after{content:" — Section"}
      h3{font:700 10.5px Inter,Segoe UI;letter-spacing:.2em;text-transform:uppercase;color:#12264A;margin:20px 0 8px;padding-bottom:5px;border-bottom:1px solid #D6D3CB;break-after:avoid;page-break-after:avoid}h3 .no,h4 .no{color:#B08D57;margin-right:8px}
      h4{font:600 12px Inter,Segoe UI;color:#12264A;margin:14px 0 6px;break-after:avoid;page-break-after:avoid}
      section>p,section>ul{font-size:10.3pt;line-height:1.65;color:#374151}
      table.t{border:0;border-collapse:collapse;border-top:2px solid #12264A;border-bottom:1px solid #12264A}table.t th{background:none;color:#12264A;font:700 7.8pt Inter,Segoe UI;letter-spacing:.12em;text-transform:uppercase;border-bottom:1px solid #12264A}table.t td{border-bottom:1px solid #E7E3DA}table.t caption{font:700 8pt Inter,Segoe UI;letter-spacing:.16em;text-transform:uppercase;color:#B08D57}table.t tfoot th{background:#F4F1EA}
      .toc h2 .no{display:none}.toc a .tn{color:#B08D57}.toc-2 a{background:none;border-left:0;border-bottom:1px solid #12264A;font-weight:800}
      .glance .k{font:700 11px Inter,Segoe UI;letter-spacing:.4em;color:#B08D57;text-transform:uppercase}.glance .gh{display:block;font:300 40px/1.05 Inter,Segoe UI;color:#12264A;letter-spacing:-.025em;margin:10px 0 22px}.glance .gh b{font-weight:800}
      .glance .big{display:grid;grid-template-columns:1.2fr 1fr 1fr;border-top:1px solid #D6D3CB;border-bottom:1px solid #D6D3CB}.glance .big div{padding:16px 16px 14px 0}.glance .big div+div{padding-left:16px;border-left:1px solid #D6D3CB}.glance .big b{display:block;font:200 44px/1 Inter,Segoe UI;color:#12264A;letter-spacing:-.03em}.glance .big small{font-size:14px;font-weight:500;color:#8A8F98;margin-left:4px}.glance .big span{font:600 9.5px Inter,Segoe UI;letter-spacing:.14em;color:#8A8F98;text-transform:uppercase}
      .glance .q{margin:22px 0;padding:4px 0 4px 22px;border-left:5px solid #3BAA35;font:300 22px/1.35 Inter,Segoe UI;color:#12264A}.glance .q small{display:block;font:600 9.5px Inter,Segoe UI;letter-spacing:.2em;color:#8A8F98;margin-top:8px;text-transform:uppercase}
      .glance .cols{display:grid;grid-template-columns:1.3fr 1fr;gap:26px}.glance .cols h3{margin-top:0}`
  };
  // ───────── CLASSIC
  T.classic={
    cover:`<div class="cover cv-cl"><div class="logos">${L||'<span></span>'}${EN}</div><div class="band"><div class="kk">Monthly O&amp;M Report</div><div class="tt">Qassim-2<br>1980 MW CCGT</div><div class="mm">${E(monName)}</div><div class="rule"><i></i><i></i></div><div class="ss">Independent Power Plant · Qassim Region, Kingdom of Saudi Arabia</div></div>
      ${ph.length?`<div class="photos n${ph.length}">${ph.map(u=>`<img src="${E(u)}" alt="">`).join('')}</div>`:''}
      <div class="kp">${kp4.map(x=>`<div><b>${E(x[0])}</b><span>${E(x[1])}</span></div>`).join('')}</div>
      <table class="cmeta"><tr><th>Document No.</th><td>${E(c.docNo)}</td><th>Reporting period</th><td>${E(c.period)}</td></tr><tr><th>O&amp;M Operator</th><td>Wahat Al Wusta Maintenance Company</td><th>Owner</th><td>Wahat Al Wusta Energy Company</td></tr><tr><th>Prepared by</th><td>${E(c.prepared)}</td><th>Issue date</th><td>${E(c.issue)}</td></tr></table></div>`,
    header:`<div class="rh"><div class="rh-l">${L}</div><div class="rh-m"><div class="rh-t">Monthly Plant Report</div><div class="rh-s">Qassim-2 CCGT &nbsp;·&nbsp; ${E(monName)}</div></div><div class="rh-r">${EN}</div></div>`,
    glance:T.signature.glance,
    css:`
      .cv-cl{padding:60px 60px 52px;display:flex;flex-direction:column;background:#fff}.cv-cl .logos{display:flex;justify-content:space-between;align-items:center}.cv-cl .logos img{height:74px;max-width:260px;object-fit:contain}
      .cv-cl .band{margin:60px -60px 0;padding:52px 60px 44px;background:linear-gradient(120deg,#16294A 0%,#1F3864 55%,#2E5597 100%);color:#fff}.cv-cl .kk{font:700 11pt Inter,Segoe UI;letter-spacing:.32em;text-transform:uppercase;color:#9CC3F0}.cv-cl .tt{font:700 34pt/1.05 Inter,Segoe UI;margin:18px 0 14px}.cv-cl .mm{display:inline-block;font:700 15pt Inter,Segoe UI;background:#fff;color:#1F3864;padding:8px 22px;border-radius:7px}
      .cv-cl .rule{display:flex;gap:8px;margin:26px 0 10px}.cv-cl .rule i{height:4px;width:84px;background:#3BAA35;border-radius:4px}.cv-cl .rule i+i{width:38px;background:#7FC8F8}.cv-cl .ss{font-size:10pt;color:#C9D8EE}
      .cv-cl .photos{display:grid;gap:14px;margin-top:32px}.cv-cl .photos.n2{grid-template-columns:1fr 1fr}.cv-cl .photos img{width:100%;height:230px;object-fit:cover;border-radius:9px;display:block}
      .cv-cl .kp{display:grid;grid-template-columns:repeat(4,1fr);gap:11px;margin-top:auto;padding-top:30px}.cv-cl .kp div{border:1px solid #B8C4D6;border-top:4px solid #4472C4;border-radius:7px;padding:11px 13px}.cv-cl .kp div:first-child{border-top-color:#3BAA35}.cv-cl .kp b{display:block;font:700 17pt Inter,Segoe UI;color:#1F3864}.cv-cl .kp span{font:700 8.6pt Inter,Segoe UI;color:#334155}
      .cv-cl .cmeta{width:100%;border-collapse:collapse;margin-top:22px;font-size:8.8pt}.cv-cl .cmeta th{text-align:left;color:#7A8699;font-weight:700;text-transform:uppercase;font-size:7.4pt;letter-spacing:.06em;padding:7px 7px 7px 0;width:17%;border-top:1px solid #E2E8F0}.cv-cl .cmeta td{padding:7px 14px 7px 0;border-top:1px solid #E2E8F0;font-weight:600}
      .rh{display:flex;align-items:center;gap:4mm;padding-bottom:2.5mm;border-bottom:.6mm solid #1F3864;position:relative}.rh::after{content:"";position:absolute;left:0;bottom:-1.6mm;width:28mm;height:.6mm;background:#3BAA35}.rh-l,.rh-r{width:42mm}.rh-r{text-align:right}.rh img{max-height:12mm;max-width:42mm;object-fit:contain}.rh-m{flex:1;text-align:center}.rh-t{font-size:13.5pt;font-weight:700;color:#1F3864}.rh-s{font-size:8.6pt;color:#4472C4;font-weight:700;letter-spacing:.08em;text-transform:uppercase}
      h2{display:flex;align-items:center;gap:3mm;font-size:15pt;color:#1F3864;margin:9mm 0 4mm;padding-bottom:2mm;border-bottom:.5mm solid #B8C4D6;break-after:avoid;page-break-after:avoid}h2 .no{display:inline-flex;align-items:center;justify-content:center;min-width:9mm;height:9mm;padding:0 2mm;background:#1F3864;color:#fff;border-radius:1.5mm;font-size:12pt}
      h3{font-size:12pt;color:#1F3864;margin:6mm 0 2.5mm;padding-left:3mm;border-left:1mm solid #4472C4;break-after:avoid;page-break-after:avoid}h3 .no{color:#4472C4;margin-right:2mm}h4{font-size:10.8pt;color:#2B3A55;margin:5mm 0 2mm;break-after:avoid;page-break-after:avoid}h4 .no{color:#4472C4;margin-right:2mm}
      table.t{border:1px solid #B8C4D6;border-radius:1.5mm;border-collapse:separate;border-spacing:0}table.t th{background:#1F3864;color:#fff;border-right:1px solid #2F4A78}table.t td{border-top:1px solid #E1E7EF;border-right:1px solid #E1E7EF}table.t tbody tr:nth-child(even) td{background:#F7F9FC}table.t tfoot th{background:#DEEAF6;color:#1F3864}
      .toc-2 a{background:#F2F6FB;border-left:1.2mm solid #1F3864}.toc a .tn{color:#4472C4}
      ${T.signature.css.split('\n').filter(l=>/^\s*\.glance/.test(l)).join('\n')}`
  };
  const t=T[theme]||T.signature;
  const foot={signature:['#94A3B8','#1F3864','Inter,Segoe UI,Arial'],blueprint:['#2E7DC4','#0A2342','JetBrains Mono,DejaVu Sans Mono,Consolas,monospace'],editorial:['#8A8F98','#12264A','Inter,Segoe UI,Arial'],classic:['#6B7A90','#1F3864','Calibri,Inter,Arial']}[theme]||['#94A3B8','#1F3864','Inter'];
  t.page=`@page{size:A4;margin:11mm 13mm 15mm;@bottom-left{content:"${E(c.docNo)}";font:8pt ${foot[2]};color:${foot[0]}}@bottom-right{content:"Page " counter(page) " of " counter(pages);font:8pt ${foot[2]};color:${foot[1]}}}@page:first{margin:0;@bottom-left{content:none}@bottom-right{content:none}}`;
  return t;
}
// common CSS for every design (layout, lists, tables base, glance basics)
const MR_PDF_BASE=`
  *{box-sizing:border-box}html{background:#E9EDF3}body{margin:0;font:10.5pt/1.5 Inter,"Segoe UI",Calibri,Arial,sans-serif;color:#1A2333;-webkit-print-color-adjust:exact;print-color-adjust:exact}
  .bar{position:sticky;top:0;background:#0F2747;color:#fff;padding:9px 18px;display:flex;gap:12px;align-items:center;font:13px "Segoe UI",Inter,Arial;z-index:5;box-shadow:0 2px 10px rgba(0,0,0,.2);flex-wrap:wrap}.bar button{background:#7FC8F8;color:#0F2747;border:0;border-radius:7px;padding:7px 16px;font-weight:700;cursor:pointer}
  .bar select{border-radius:7px;border:0;padding:6px 10px;font:600 13px "Segoe UI",Inter,Arial}
  .sheet{width:210mm;margin:18px auto;background:#fff;box-shadow:0 6px 24px rgba(15,39,71,.14);padding:11mm 13mm 15mm}
  .cover{position:relative;width:210mm;height:297mm;margin:18px auto;overflow:hidden;box-shadow:0 6px 24px rgba(15,39,71,.14);page-break-after:always;break-after:page}
  @media print{html{background:#fff}.bar{display:none}.sheet{width:auto;margin:0;box-shadow:none;padding:0}.cover{margin:0;box-shadow:none;height:296.5mm}}
  table.wrap{width:100%;border-collapse:collapse}table.wrap>thead>tr>td{padding:0 0 6mm}table.wrap>tbody>tr>td{padding:0}
  .toc{page-break-after:always;break-after:page}.toc h2{margin:0 0 5mm}.toc h2 .no{display:none}
  .toc a{display:flex;align-items:baseline;gap:3mm;color:#1A2333;text-decoration:none;padding:1.15mm 0}.toc a .tn{min-width:13mm;font-weight:700}.toc a .tt{flex:1;border-bottom:1px dotted #C3CCD9}
  .toc-2 a{margin-top:2.5mm;padding:1.8mm 3mm;font-weight:700;font-size:11pt}.toc-2 a .tt{border:0}.toc-3 a{padding-left:5mm;font-size:10pt}.toc-4 a{padding-left:12mm;font-size:9.2pt;color:#475569}
  .glance{page-break-after:always;break-after:page}
  section>p,section>ul{margin:1.5mm 0 3mm 4mm;text-align:justify}ul{padding-left:6mm}li{margin:1mm 0}
  p.na{display:inline-block;margin:0 0 2mm 4mm;font-size:9pt;color:#94A3B8;font-style:italic;letter-spacing:.04em}
  p.per{font-weight:700;margin:4mm 0 1mm 4mm;padding:1mm 3mm;background:#F2F6FB;border-radius:1mm;display:inline-block}
  table.t{width:calc(100% - 4mm);margin:2mm 0 5mm 4mm;font-size:9.2pt;page-break-inside:auto}table.t tr{page-break-inside:avoid}section.keep{break-inside:avoid;page-break-inside:avoid}
  table.t caption{caption-side:top;text-align:left;font-weight:700;font-size:9.4pt;padding:0 0 1.5mm 1mm}table.t th{padding:2mm;text-align:center;font-weight:700}table.t td{padding:1.5mm 2.2mm;vertical-align:top}table.t td.c{text-align:center}
  table.t th:last-child,table.t td:last-child{border-right:0}
  table.t.dense{font-size:8.6pt}table.t.dense td{padding:.75mm 2mm}table.t.dense th{padding:1.3mm 2mm}
  .lg{display:flex;gap:12px;flex-wrap:wrap;font:600 9.5px Inter,Segoe UI,Arial;color:#475569;margin-top:6px}.lg span{display:flex;align-items:center;gap:5px}.lg i{width:9px;height:9px;border-radius:2px;display:inline-block}
  .g-hl{list-style:none;padding:0;margin:0}.g-hl li{display:grid;grid-template-columns:62px 1fr;gap:10px;padding:7px 0;border-top:1px solid #F0F3F8;font:500 10.5px/1.4 Inter,Segoe UI,Arial;color:#1E293B;margin:0}.g-hl li:first-child{border:0}.g-hl li b{font:800 9.5px Inter,Segoe UI;color:#4472C4;letter-spacing:.04em}
  .tg{display:inline-block;font:700 8.5px Inter,Segoe UI;font-style:normal;padding:1px 7px;border-radius:20px;margin-left:4px;white-space:nowrap}.tg-ok{background:#DCFCE7;color:#15803D}.tg-tr{background:#FEE2E2;color:#B91C1C}.tg-on{background:#DBEAFE;color:#1D4ED8}.tg-hd{background:#FEF3C7;color:#B45309}
  .g-none{font:italic 10px Inter,Segoe UI;color:#94A3B8}
  h3 small.hu{font:600 9px Inter,Segoe UI,Arial;letter-spacing:.04em;text-transform:none;color:#94A3B8;margin-left:6px}
  .g-ev{list-style:none;margin:0;padding:0;position:relative}.g-ev li{--c:#64748B;--b:#F1F5F9;display:grid;grid-template-columns:34px 14px 1fr;gap:8px;margin:0;padding:0 0 9px;position:relative;break-inside:avoid}
  .g-ev li::before{content:'';position:absolute;left:48px;top:14px;bottom:-2px;width:1.5px;background:#E2E8F0}.g-ev li:last-child::before{display:none}
  .g-ev .dt{text-align:center;line-height:1}.g-ev .dt b{display:block;font:800 15px Inter,Segoe UI,Arial;color:#0F172A}.g-ev .dt span{font:700 7.5px Inter,Segoe UI;letter-spacing:.12em;color:#64748B}
  .g-ev .mk{display:flex;justify-content:center;padding-top:3px}.g-ev .mk i{width:11px;height:11px;border-radius:50%;background:#fff;border:2.5px solid var(--c);box-sizing:border-box;position:relative;z-index:1}.g-ev li.k-ms .mk i{border-radius:2px;transform:rotate(45deg);width:10px;height:10px;background:var(--c)}
  .g-ev .bd{border:1px solid #E8EDF4;border-left:3px solid var(--c);border-radius:6px;padding:5px 8px 6px;background:#fff}
  .g-ev .tt{display:flex;flex-wrap:wrap;align-items:baseline;gap:3px 6px;font:600 10.5px/1.35 Inter,Segoe UI,Arial;color:#0F172A}.g-ev .tt b{font-weight:800;color:var(--c)}.g-ev .tt em{margin-left:auto;font:800 7px Inter,Segoe UI;letter-spacing:.1em;text-transform:uppercase;font-style:normal;color:var(--c);background:var(--b);border-radius:3px;padding:2px 5px;white-space:nowrap}
  .g-ev .sb{font:400 9.5px/1.45 Inter,Segoe UI,Arial;color:#475569;margin-top:2px;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
  .g-ev .mt{display:flex;flex-wrap:wrap;gap:4px 10px;margin-top:3px;font:600 8.5px Inter,Segoe UI;color:#64748B;font-variant-numeric:tabular-nums}.g-ev .mt .du{margin-left:auto;color:var(--c);font-weight:800}.g-ev .mt .du.out{color:#fff;background:#B91C1C;border-radius:3px;padding:0 5px}
  .g-ev li.k-ms{--c:#15803D;--b:#DCFCE7}.g-ev li.k-tr{--c:#B91C1C;--b:#FEE2E2}.g-ev li.k-sd{--c:#C2410C;--b:#FFEDD5}.g-ev li.k-pl{--c:#4338CA;--b:#E0E7FF}.g-ev li.k-ok{--c:#15803D;--b:#DCFCE7}.g-ev li.k-hd{--c:#B45309;--b:#FEF3C7}.g-ev li.k-tx{--c:#4472C4;--b:#EFF4FB}
`;

async function mrPrint(theme,win,glance){
  if(theme)mrSetTheme(theme);if(glance!=null)mrSetGlance(glance);
  const w=win&&!win.closed?win:window.open('','_blank');
  if(!w){showToast('Allow pop-ups to generate the PDF.','error');return;}
  w.document.open();w.document.write('<p style="font:14px Segoe UI,Arial;padding:30px">Preparing the monthly report…</p>');
  try{
    await mrLoad();
    const d=mrRow.data,M=mrMonthLabel(mrMonth),ML=mrMonthLabel(mrMonth,true),{from,to,days}=mrRange(mrMonth);
    const E=x=>escapeHtml(x==null?'':String(x));
    // bullets typed or pasted in any form (•, -, *, ▪, ●, ◦, Word/Wingdings symbols that the PDF font cannot draw) become a real list
    const BUL=/^\s*(?:[•●▪■◦‣⁃∙·\-\*–—►▶✓✔➢➤→]|[-]|�)+\s*/;const isB=l=>BUL.test(l)&&l.replace(BUL,'').trim().length>0;
    const para=v=>{const t=(v==null?'':String(v)).replace(/\r/g,'').trim();if(!t)return '<p class="na">NA</p>';
      const out=[];let ul=[],pp=[];const flushP=()=>{if(pp.length){const head=pp.length>1&&/^\d{1,2}(\s*[~–-]\s*\d{1,2})?\s+\w+/.test(pp[0])&&pp[0].length<40;out.push((head?'<p class="per">'+E(pp[0])+'</p>':'')+'<p>'+(head?pp.slice(1):pp).map(E).join('<br>')+'</p>');pp=[];}};
      const flushU=()=>{if(ul.length){out.push('<ul>'+ul.map(l=>'<li>'+E(l)+'</li>').join('')+'</ul>');ul=[];}};
      const ls=t.split('\n');ls.forEach((l,i)=>{if(!l.trim()){flushP();const nx=ls.slice(i+1).find(x=>x.trim());if(!(ul.length&&nx&&isB(nx)))flushU();return;}
        if(isB(l)){flushP();ul.push(l.replace(BUL,'').trim());}
        else if(ul.length&&/^\s{2,}\S/.test(l)){ul[ul.length-1]+=' '+l.trim();}
        else{flushU();if(/^\d{1,2}(\s*[~–-]\s*\d{1,2})?\s+[A-Za-z]{3}\w*\s*$/.test(l.trim())){flushP();out.push('<p class="per">'+E(l.trim())+'</p>');}else pp.push(l.trim());}});
      flushP();flushU();return out.join('');};
    const tbl=(cols,rows,opts={})=>{if(!rows.length)return '<p class="na">NA</p>';return `<table class="t${opts.dense?' dense':''}">${opts.cap?`<caption>${E(opts.cap)}</caption>`:''}<thead><tr>${opts.num?'<th style="width:6%">Sr. No.</th>':''}${cols.map(c=>`<th style="width:${c[2]}%">${E(c[1])}</th>`).join('')}</tr></thead><tbody>${rows.map((r,i)=>`<tr>${opts.num?`<td class="c">${i+1}.</td>`:''}${cols.map(c=>`<td class="${c[3]||''}">${E(r[c[0]]??(opts.dash?'-':''))}</td>`).join('')}</tr>`).join('')}</tbody>${opts.foot||''}</table>`;};
    const H=(no,t,lvl)=>`<h${lvl} id="s${E(no).replace(/\./g,'_')}">${no?'<span class="no">'+E(lvl===2&&/^\d$/.test(no)?'0'+no:no)+'</span>':''}<span class="tx">${E(t)}</span></h${lvl}>`;
    const lvl=s=>!s.no||!s.no.includes('.')?2:s.no.split('.').length===2?3:4;
    // auto data
    const staffRows=mrStaff.filter(s=>s.status!=='Removed'&&!(s.status==='Left'&&s.leave_date&&String(s.leave_date).slice(0,10)<from)&&!(s.join_date&&String(s.join_date).slice(0,10)>to&&s.status==='Joined'))
      .map(s=>({pos:s.position||'',emp:s.name,status:s.status==='Left'?'Left'+(s.leave_date?' ('+String(s.leave_date).slice(0,10)+')':''):s.status,exp:['Planned','Expected'].includes(s.status)&&s.join_date?String(s.join_date).slice(0,10):''}));
    const joinedBy=dep=>mrStaff.filter(s=>s.status==='Joined'&&(s.department||'')===dep.replace(/\s*\(ICOD\)/,'')&&!(s.join_date&&String(s.join_date).slice(0,10)>to)).length;
    const onboard=(Array.isArray(d.hr_onboard)?d.hr_onboard:MR_BY.hr_onboard.rows).map(r=>{const o={...r};if(o.joined==null||o.joined===''){o.joined=String(joinedBy(o.dept||''));}const pl=mrNum(o.planned),jn=mrNum(o.joined);if((o.remaining==null||o.remaining==='')&&pl!=null&&jn!=null)o.remaining=String(Math.max(0,pl-jn));return o;});
    const opsBy=Object.fromEntries(mrOps.map(r=>[String(r.report_date).slice(0,10),r]));
    const dates=[...Array(days)].map((_,i)=>mrMonth+'-'+String(i+1).padStart(2,'0'));
    const dl=dd=>{const x=new Date(dd+'T12:00:00');return x.getDate()+'.'+x.toLocaleString('en-GB',{month:'short'})+'.'+x.getFullYear();};
    const pTot={};const powerRows=dates.map(dd=>{const p=(opsBy[dd]||{}).power||{};const o={date:dl(dd)};MR_UNITS.forEach(u=>{const n=mrNum(p[u]);o[u]=n==null?'-':mrFmt(n);if(n!=null)pTot[u]=(pTot[u]||0)+n;});return o;});
    const pAll=Object.values(pTot).reduce((a,b)=>a+b,0);
    const counters=await mrCounterSummary(mrMonth);const mEv=(await mrMonthEvents()).filter(e=>!['Milestone','Start-up'].includes(e.kind));
    const fgRows=dates.map(dd=>{const r=opsBy[dd]||{};return {date:dl(dd),p:r.fg_pressure!=null?mrFmt(mrNum(r.fg_pressure),2):'-',f:r.fg_flow!=null?mrFmt(mrNum(r.fg_flow),3):'-',c:r.fg_consumption!=null?mrFmt(mrNum(r.fg_consumption),0):'-'};});
    const fgP=mrOps.map(r=>mrNum(r.fg_pressure)).filter(x=>x!=null),fgC=mrOps.map(r=>mrNum(r.fg_consumption)).filter(x=>x!=null),fgF=mrOps.map(r=>mrNum(r.fg_flow)).filter(x=>x!=null);
    const T=await fetchAllTickets(false)||[];const ps=drpStats(T,'0000-01-01',to);const pm=drpStats(T,from,to);
    const crRows=mrCR.filter(c=>{const i=String(c.issue_date||'').slice(0,10);const cl=c.closed_date?String(c.closed_date).slice(0,10):'';return (!i||i<=to)&&!(cl&&cl<from);})
      .map(c=>({no:c.cr_no,date:c.issue_date?new Date(String(c.issue_date).slice(0,10)+'T12:00:00').toLocaleDateString('en-GB',{day:'2-digit',month:'short',year:'numeric'}).replace(/ /g,'-'):'',sub:c.subject||'',st:c.status+(c.closed_date&&c.status==='Closed'?' ('+String(c.closed_date).slice(0,10)+')':''),act:c.action||''}));
    const fo=(Array.isArray(d.ops_fo)?d.ops_fo:[]).map(r=>{const o={...r};delete o.cons;return o;});
    const withTotal=(rows,keys)=>rows.map(r=>{const o={...r};if(!o.total){const n=keys.map(k=>mrNum(o[k])).filter(x=>x!=null);if(n.length)o.total=String(n.reduce((a,b)=>a+b,0));}return o;});
    // body
    const body=MR_SECTIONS.map(s=>{
      const intro=d[mrIntroKey(s.k)]!=null&&String(d[mrIntroKey(s.k)]).trim()?para(d[mrIntroKey(s.k)]):'';
      if(s.type==='head')return (s.no==='1'?'':'')+`<section class="sec">${H(s.no,s.t,2)}${intro}</section>`;
      if(s.type==='head2')return `<section>${H(s.no,s.t,3)}${intro}</section>`;
      let inner='';
      switch(s.k){
        case 'hse_stats':inner=tbl(s.cols,Array.isArray(d[s.k])?d[s.k]:s.rows,{cap:'HSE Statistics for the Month of '+mrMonthLabel(mrMonth,true).replace(' ','-')});return `<section>${inner}</section>`;
        case 'hr_recruit':inner=intro+tbl([['pos','Position',30],['emp','Employee',28],['status','Status',18],['exp','Expected Joining',24]],staffRows);break;
        case 'hr_onboard':inner=intro+tbl(s.cols,onboard);break;
        case 'ops_power':inner=tbl([['date','Dates',20],...MR_UNITS.map(u=>[u,u,16,'c'])],powerRows,{dense:true,cap:ML+' - GTGs Power Production (MWh)',foot:`<tfoot><tr><th colspan="3">GTGs Total Power Generated:</th><th colspan="3" class="c">${pAll?mrFmt(pAll)+' MWh':'-'}</th></tr></tfoot>`});break;
        case 'ops_counters':inner=tbl([['code','Unit/Equipment',26,'c'],['s','No. Start',14,'c'],['t','No. Trip',14,'c'],['h','Monthly RHR',18,'c'],['tot','Total RHR on '+new Date(to+'T12:00:00').getDate()+' '+M,28,'c']],counters.map(c=>({code:c.code,s:c.s||'-',t:c.t||'-',h:c.nr?'Not in operation':c.h?mrFmt(c.h):'-',tot:c.nr?(c.tot?mrFmt(c.tot):'-'):c.tot?mrFmt(c.tot):'-'})),{cap:ML+' - Monthly Equipment Counters'});inner+=mEv.length?tbl([['w','Date / time',16],['u','Unit',11,'c'],['k','Event',13],['c','Cause',36],['b','Back in service',14],['d','Downtime',10,'c']],mEv.map(e=>({w:dl(evDate(e.event_at))+' '+evTime(e.event_at),u:e.equipment||'Plant',k:e.kind,c:(e.cause||'—')+(e.first_out?' (first-out: '+e.first_out+')':''),b:e.back_at?dl(evDate(e.back_at))+' '+evTime(e.back_at):'Still out',d:e.back_at?evDur(evDown(e)):'—'})),{cap:ML+' - Trips & Shutdowns'}):'';break;
        case 'ops_fg':inner=tbl([['date','DATE',22,'c'],['p','Fuel Gas Pressure (barg)',24,'c'],['f','Fuel Gas Flow (MMSCFD)',27,'c'],['c','Fuel Gas Consumption (MMBTU)',27,'c']],fgRows,{dense:true,cap:ML+' - Fuel Gas Consumption',foot:`<tfoot><tr><th>Total / Average</th><th class="c">${fgP.length?'avg '+mrFmt(fgP.reduce((a,b)=>a+b,0)/fgP.length,2):'-'}</th><th class="c">${fgF.length?'avg '+mrFmt(fgF.reduce((a,b)=>a+b,0)/fgF.length,3):'-'}</th><th class="c">${fgC.length?mrFmt(fgC.reduce((a,b)=>a+b,0),0):'-'}</th></tr></tfoot>`});break;
        case 'ops_fo':inner=tbl(s.cols,fo,{dash:true});break;
        case 'doc_sop':inner=intro+tbl(s.cols,withTotal(Array.isArray(d[s.k])?d[s.k]:[],['prog','prep']),{dash:true,cap:'Standard Operating Procedures (SOPs)'});break;
        case 'doc_wi':inner=intro+tbl(s.cols,withTotal(Array.isArray(d[s.k])?d[s.k]:[],['prog','prep']),{dash:true,cap:'Work Instructions (WIs)'});break;
        case 'mt_punch':inner=tbl([['k','Section',50],['v','Total',50,'c']],[{k:'Total Punch Points',v:ps.raised.length},{k:'Closed Points',v:ps.closed.length},{k:'Open Points',v:ps.openAt.length},{k:'Raised this month',v:pm.raised.length},{k:'Closed this month',v:pm.closed.length}]);break;
        case 'mt_cr':inner=tbl([['no','CR No',14],['date','Issue Date',13],['sub','Related System/Document',35],['st','Status',12],['act','Action',26]],crRows,{num:true});break;
        default:
          if(s.type==='table')inner=intro+tbl(s.cols,Array.isArray(d[s.k])?d[s.k]:[],{num:s.num});
          else inner=intro+para(d[s.k]);
      }
      const keep=/<table/.test(inner)&&(inner.match(/<tr/g)||[]).length<=36;
      return `<section${keep?' class="keep"':''}>${H(s.no,s.t,lvl(s))}${inner}</section>`;
    }).join('');
    const toc=MR_SECTIONS.filter(s=>s.no&&s.k!=='hse_stats').map(s=>`<div class="toc-${lvl(s)}"><a href="#s${E(s.no).replace(/\./g,'_')}"><span class="tn">${E(s.no)}</span><span class="tt">${E(s.t)}</span></a></div>`).join('');
    const cover=await sbSignRefs((d.cover||[]).filter(Boolean));
    const logo=getWWMCLogoSrc();
    const crOpen=crRows.filter(c=>!/^Closed/.test(c.st)).length;
    const fgTot=fgC.reduce((a,b)=>a+b,0);
    const fmtLong=x=>new Date(x+'T12:00:00').toLocaleDateString('en-GB',{day:'numeric',month:'long',year:'numeric'});
    const docNo='WWMC Monthly Plant Report '+mrMonth.slice(5,7)+mrMonth.slice(2,4);
    const num=v=>{const n=mrNum(v);return n==null?null:n;};
    const powerBy={};MR_UNITS.forEach(u=>powerBy[u]=dates.map(dd=>num(((opsBy[dd]||{}).power||{})[u])||0));
    const dayTotals=dates.map((_,i)=>MR_UNITS.reduce((a,u)=>a+powerBy[u][i],0));
    const fgArr=dates.map(dd=>num((opsBy[dd]||{}).fg_consumption));const prArr=dates.map(dd=>num((opsBy[dd]||{}).fg_pressure));
    const dayHours=dates.map(dd=>Object.values((opsBy[dd]||{}).counters||{}).reduce((a,v)=>a+(mrNum(v&&v.h)||0),0));
    const rhr=counters.reduce((a,c)=>a+(mrNum(c.h)||0),0);const topU=counters.filter(c=>mrNum(c.h)).sort((a,b)=>mrNum(b.h)-mrNum(a.h))[0];
    const today=new Date().toISOString().slice(0,10);
    const openTrend=dates.filter(dd=>dd<=today).map(dd=>drpStats(T,'0000-01-01',dd).openAt.length);
    const pri=x=>String(x.priority||'').trim().charAt(0).toUpperCase();
    const unitsOn=MR_UNITS.filter(u=>powerBy[u].some(Boolean));
    const used=MR_UNITS.filter((u,i)=>i<3||powerBy[u].some(Boolean));
    const ctx={E,logo,energy:MR_ENERGY_LOGO,month:mrMonth,monthName:ML,monthOnly:ML.split(' ')[0],monthShort:M.split(' ')[0],docNo,
      period:fmtLong(from)+' – '+fmtLong(to),issue:fmtLong(today),prepared:currentUser?.name||'WWMC O&M Team',cover:cover.filter(Boolean),
      days:dates,units:used,power:powerBy,dayTotals,fg:fgArr,pr:prArr,dayHours,openTrend:openTrend.length>1?openTrend:[ps.openAt.length,ps.openAt.length],
      punch:{A:ps.openAt.filter(x=>pri(x)==='A').length,B:ps.openAt.filter(x=>pri(x)==='B').length,C:ps.openAt.filter(x=>!['A','B'].includes(pri(x))).length,closed:ps.closed.length},
      highlights:mrEvHighlights(await mrMonthEvents(),d,7),
      k:{power:pAll,fuel:fgTot,rhr,open:ps.openAt.length,crOpen,
        powerNote:unitsOn.length?unitsOn.join(' · ')+' online':'No production recorded',fuelNote:prArr.some(v=>v!=null)?'avg '+mrFmt(fgP.reduce((a,b)=>a+b,0)/fgP.length,1)+' barg':'',
        rhrNote:topU?topU.code+' · '+mrFmt(mrNum(topU.h))+' h':'',punchNote:pm.closed.length+' closed · '+pm.raised.length+' raised'}};
    const th=mrThemeBuild(mrTheme,ctx);
    const toc2=(mrGlance?`<div class="toc-2"><a href="#glance"><span class="tn">◆</span><span class="tt">Month at a Glance</span></a></div>`:'')+toc;
    const opts=MR_THEMES.map(t=>`<option value="${t[0]}"${t[0]===mrTheme?' selected':''}>${t[1]}</option>`).join('');
    const html=`<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>Q2- Monthly Plant Report (${E(M)})</title>
      <link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link href="https://fonts.googleapis.com/css2?family=Inter:wght@200;300;400;500;600;700;800;900&family=JetBrains+Mono:wght@500;600;700&display=swap" rel="stylesheet">
      <style>${th.page}${MR_PDF_BASE}${th.css}</style></head><body class="th-${mrTheme}">
    <div class="bar"><b>Monthly Plant Report — ${E(ML)}</b><label>Design <select onchange="opener&&opener.mrPrint(this.value,window)">${opts}</select></label><label><input type="checkbox" ${mrGlance?'checked':''} onchange="opener&&opener.mrPrint(null,window,this.checked)"> Month at a Glance</label><span style="flex:1"></span><span style="opacity:.75">Print → “Save as PDF”</span><button onclick="window.print()">Print / Save PDF</button></div>
    ${th.cover}
    <div class="sheet"><table class="wrap"><thead><tr><td>${th.header}</td></tr></thead><tbody><tr><td>
      <div class="toc"><h2><span class="tx">Table of Contents</span></h2>${toc2}</div>
      ${mrGlance?`<div class="glance" id="glance">${th.glance}</div>`:''}
      ${body}
    </td></tr></tbody></table></div></body></html>`;
    w.document.open();w.document.write(await sbResolveHtml(html));w.document.close();
  }catch(e){w.document.body.innerHTML='<p style="font:14px Arial;padding:30px;color:#B91C1C">'+(mrSetupMissing?'Run qas2_monthly_setup.sql first.':'Could not build the report: '+escapeHtml(e.message))+'</p>';}
}
