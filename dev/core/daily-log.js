// ══ DAILY LOG — one page for the day: power, plant readings and running hours, one Save
let dlHrOpen=false;
const DL_IC={issues:'<path d="M5 21V4M5 4h11l-2 4 2 4H5"/>',power:'<path d="M13 2 3 14h9l-1 8 10-12h-9z"/>',read:'<path d="M4 19V5M4 19h16M8 15l3-4 3 2 5-6"/>',hours:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',month:'<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M3 10h18M9 4v18"/>',cal:'<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>',exp:'<path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7"/>',same:'<path d="M21 12a9 9 0 1 1-3-6.7L21 8"/><path d="M21 3v5h-5"/>'};
function dlSvg(k,s){return `<svg width="${s||16}" height="${s||16}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${DL_IC[k]}</svg>`;}
function dlLabel(l){return String(l||'').replace(/^[^A-Za-z0-9(]+\s*/,'');}
function dlHead(ic,title,sub,right){return `<div class="dl-ch"><span class="dl-ic">${dlSvg(ic)}</span><div class="dl-tt"><h2>${title}</h2>${sub?`<div class="dl-sub">${sub}</div>`:''}</div><div class="dl-r">${right||''}</div></div>`;}
function opRenderMeters(){
  if(opLogEdit&&opCanSetup()){opEl('op-body').innerHTML=`<div class="op-bar"><b style="font-size:15px;color:#1F3864">Customize the Daily Log</b><span class="op-prog"></span><button class="btn primary" type="button" onclick="opLogEdit=false;opDraw()">✓ Done</button></div>
    <div class="mr-help">Switch lines on or off, reorder with ▲▼, rename with <b>Edit</b>, or <b>+ Add line</b>. Everything saves straight away — hidden lines keep their readings.</div>${opLinesEditor()}`;return;}
  const d=opDate,ro=!opCanEnter();const month=d.slice(0,7);const act=opShown(opMeters);const y=opAdd(d,-1);const E=escapeHtml;const dg=opDg;
  const days=[];for(let x=month+'-01';x.slice(0,7)===month&&x<=opToday();x=opAdd(x,1))days.push(x);
  // ── power
  const pw=act.filter(m=>opKindOf(m)==='power');const G=pw.filter(dpcIsGross),net=pw.find(m=>m.code===DPC_NET),pOth=pw.filter(m=>!dpcIsGross(m)&&m!==net);
  const H=opHrMeters(pw);const hourly=opHourly&&H.length>0;
  const yv=c=>dpcVal(opRd,c,y);const yG=G.reduce((s,m)=>{const v=yv(m.code);return v==null?s:(s||0)+v;},null);const yN=net?yv(net.code):null;
  const pIn=m=>{const cur=opMReading(m.code,d);return ro?`<span class="dl-val">${cur!=null?opFmt(cur,1):'—'}</span>`:`<input class="op-in dl-n" inputmode="decimal" data-m="${E(m.code)}" value="${cur!=null?cur:''}" placeholder="—" aria-label="${E(m.name)}">`;};
  const pHead=`<tr><th></th>${G.map(m=>`<th>${E(opHrShort(m))}</th>`).join('')}<th>Gross</th>${net?'<th>Auxiliary</th><th>Net export</th>':''}</tr>`;
  const pToday=hourly?`<tr class="dl-pt"><td class="dl-lab">Today</td>${G.map(m=>`<td class="dl-pv" id="dl-p-${E(m.code)}">—</td>`).join('')}<td class="dl-tot" id="dl-pg">—</td>${net?'<td class="dl-pv" id="dl-pa">—</td><td class="dl-net" id="dl-pn">—</td>':''}</tr>`
    :`<tr class="dl-pt"><td class="dl-lab">Today</td>${G.map(m=>`<td>${pIn(m)}</td>`).join('')}<td class="dl-tot" id="dl-pg">—</td>${net?`<td class="dl-pv" id="dl-pa">—</td><td>${pIn(net)}</td>`:''}</tr>`;
  const pY=`<tr class="dl-py"><td>Yesterday</td>${G.map(m=>`<td>${opFmt(yv(m.code),1)}</td>`).join('')}<td>${opFmt(yG,1)}</td>${net?`<td>${yG!=null&&yN!=null?opFmt(yG-yN,1):'—'}</td><td>${opFmt(yN,1)}</td>`:''}</tr>`;
  const pRight=(H.length?`<span class="dl-sw"><button type="button" class="${hourly?'on':''}" onclick="${hourly?'':'opHourlySet(true)'}">Hourly</button><button type="button" class="${hourly?'':'on'}" onclick="${hourly?'opHourlySet(false)':''}">Day total</button></span>`:'')
    +(hourly?`<span class="dl-chip g" id="dl-hrs">—</span>${ro?'':`<button type="button" class="dl-btn" onclick="dlHourly()">${dlSvg('exp',14)}<span id="dl-hrb">${dlHrOpen?'Close hourly entry':'Hourly entry'}</span></button>`}`:'');
  const powerCard=G.length||net?`<section class="dl-card" id="op-c-power" data-g="power">${dlHead('power','Power generation',hourly?'MWh for the day from the 24 hourly values · net export = gross − auxiliary':'MWh for the day · auxiliary = gross − net export',pRight)}
    <div class="dl-tw"><table class="dl-t dl-pw"><thead>${pHead}</thead><tbody>${pToday}${pY}</tbody></table></div>
    ${hourly?`<div class="dl-hr" id="dl-hr"${dlHrOpen?'':' hidden'}>${opHrGrid(H,d,ro)}</div>`:''}</section>`:'';
  // ── plant readings (one table, grouped)
  const prevCell=m=>{if(m.mode==='daily'){const v=dpcVal(opRd,m.code,y);return v!=null?opFmt(v,dg(m)):'—';}
    const p=dpcPrev(opRd,m.code,d);return p?opFmt(opNum(p.value),dg(m))+(p.reading_date!==y?`<small>${E(opDL(p.reading_date))}</small>`:''):'—';};
  const hint=m=>m.mode==='totalizer'?'meter reading':m.mode==='level'?'':'';
  const warnOf=h=>/dpc-f|op-bad/.test(h)||/refill/.test(h);
  const row=m=>{const cur=opMReading(m.code,d);const cell=opLogCell(m,cur,d);
    return `<tr><td class="dl-nm"><b>${E(m.name)}</b>${hint(m)?`<small>${hint(m)}</small>`:''}</td><td class="dl-y">${prevCell(m)}</td>
      <td class="dl-in">${ro?`<span class="dl-val">${cur!=null?opFmt(cur,dg(m)):'—'}</span>`:`<input class="op-in dl-n${cur!=null&&warnOf(cell)?' w':''}" inputmode="decimal" data-m="${E(m.code)}" value="${cur!=null?cur:''}" placeholder="—" aria-label="${E(m.name)}">`}</td>
      <td class="dl-c op-mc dpc-v">${cur==null?'':cell}</td><td class="dl-u">${E(m.unit||'')}</td></tr>`;};
  const groups=OP_LOG_GROUPS.filter(g=>g[0]!=='power').map(([k,l])=>[k,dlLabel(l),act.filter(m=>opKindOf(m)===k)]);if(pOth.length)groups.unshift(['power','Power — other',pOth]);
  const rdN=groups.reduce((s,g)=>s+g[2].length,0);
  const readCard=rdN?`<section class="dl-card" id="op-c-read" data-g="read">${dlHead('read','Plant readings','Enter moves down · the last reading is shown for comparison',`<span class="dl-chip g" id="dl-rdc">—</span>`)}
    <div class="dl-tw"><table class="dl-t dl-rd"><thead><tr><th>Item</th><th>Last</th><th>Today</th><th>Change</th><th></th></tr></thead><tbody>
    ${groups.filter(g=>g[2].length).map(([k,l,ms])=>`<tr class="dl-g" id="op-c-${k}"><td colspan="5">${E(l)}${!ro&&(k==='level'||k==='h2')&&ms.some(m=>m.mode==='level')?`<button type="button" class="dl-same" onclick="dlSame('${k}')">${dlSvg('same',13)} Same as last reading</button>`:''}</td></tr>${ms.map(row).join('')}`).join('')}
    </tbody></table></div></section>`:'';
  // ── running hours (the units in the report; all equipment stays on the Running hours page)
  const hq=opEq.filter(e=>e.track!==false);const he=hq.filter(e=>e.in_report!==false);const more=hq.length-he.length;
  const hRow=e=>{const prev=opLastBefore(e.code,d,false);const cur=opReadingOn(e.code,d);const mh=opMonthHours(e.code,month);const nr=opIsNR(e.code);
    if(nr)return `<tr class="dl-nr"><td class="dl-nm"><b>${E(e.code)}</b> <span class="dl-chip g">Not in operation</span></td><td colspan="4" class="dl-y">no counter needed</td></tr>`;
    return `<tr><td class="dl-nm"><b>${E(e.code)}</b>${e.name&&e.name!==e.code?`<small>${E(e.name)}</small>`:''}</td><td class="dl-y">${prev?opFmt(opNum(prev.hours))+(prev.reading_date!==y?`<small>${E(opDL(prev.reading_date))}</small>`:''):'—'}</td>
      <td class="dl-in">${ro?`<span class="dl-val">${cur!=null?opFmt(cur):'—'}</span>`:`<input class="dl-n op-hc" inputmode="decimal" data-code="${E(e.code)}" value="${cur!=null?cur:''}" placeholder="—" aria-label="${E(e.code)} counter">`}</td>
      <td class="dl-c op-dh">${opHrsCell(e.code,cur,prev,d)}</td><td class="dl-mh">${mh!=null?opFmt(mh):'—'}</td></tr>`;};
  const hoursCard=he.length?`<section class="dl-card" id="op-c-hours" data-g="hours">${dlHead('hours','Running hours','Counter from the DCS · hours = today − previous counter',`<span class="dl-chip g" id="dl-hc">—</span>${more>0?`<button type="button" class="dl-btn" onclick="opGo('hours')">All equipment (${hq.length}) ›</button>`:''}`)}
    <div class="dl-tw"><table class="dl-t dl-hrs"><thead><tr><th>Equipment</th><th>Previous counter</th><th>Counter today</th><th>Hours</th><th>${E(mrMonthLabel(month))}</th></tr></thead><tbody>${he.map(hRow).join('')}</tbody></table></div></section>`:'';
  // starts & trips are kept in Operations ▸ Events; the old counters only where that log is not set up
  const ce=opLogEquip();const cn=(opOpsOn(d)||{}).counters||{};
  const stCard=evErr==='setup'&&ce.length?`<section class="dl-card" id="op-c-starts" data-g="starts">${dlHead('power','Starts & trips','')}<div class="dl-tw"><table class="dl-t"><thead><tr><th>Equipment</th><th>Starts</th><th>Trips</th></tr></thead><tbody>${ce.map(e=>{const v=cn[e.code]||{};const f=x=>ro?(v[x]!=null?v[x]:'—'):`<input class="op-in op-ct dl-n" inputmode="numeric" data-e="${E(e.code)}" data-x="${x}" value="${v[x]!=null&&v[x]!==0?v[x]:''}" placeholder="0">`;return `<tr><td class="dl-nm"><b>${E(e.code)}</b></td><td class="dl-in">${f('s')}</td><td class="dl-in">${f('t')}</td></tr>`;}).join('')}</tbody></table></div></section>`:'';
  // ── month view (unchanged content)
  const val=(m,x)=>{const c=opMDay(opRd,m,x);if(!c)return null;if(m.mode==='level')return c.lvl;return c.v;};
  const grid=(ms,title)=>{if(!ms.length)return '';const isLvl=m=>m.mode==='level';
    const tot=m=>{let s=0,n=0;days.forEach(x=>{const v=val(m,x);if(v!=null&&v>=0){s+=v;n++;}});return {s,n};};
    return `<div class="mr-gh">${E(mrMonthLabel(month,true))} — ${title}</div><div class="mr-tw"><table class="op-t op-grid-t"><thead><tr><th>Date</th>${ms.map(m=>`<th class="r">${E(m.name.replace(/ (generation|consumption|production|level)$/i,'').replace(/ water/i,'').replace(/^Diesel tank/i,'Diesel T'))}<small>${E(m.mode==='level'?m.unit+' level':m.unit)}</small></th>`).join('')}</tr></thead>
    <tbody>${days.slice().reverse().map(x=>`<tr${x===d?' class="on"':''}><td>${E(opDL(x))}</td>${ms.map(m=>{const v=val(m,x);
      if(m.code===DPC_NET){const g=ms.filter(dpcIsGross).reduce((a,u)=>a+(val(u,x)||0),0);if(g>0&&!(v>0))return `<td class="r"><a href="#" class="op-fixnet" onclick="opSetDate('${x}');window.scrollTo({top:0,behavior:'smooth'});return false" title="The units generated ${opFmt(g,0)} MWh but net export is ${v==null?'empty':'0'} — open this day and type the auxiliary consumption (or the net export)">${v==null?'·':'0'} ⚠ fix</a></td>`;}
      return `<td class="r">${v==null?'·':v<0?'<span class="op-bad">'+opFmt(v,0)+'</span>':opFmt(v,isLvl(m)?opDg(m):0)}</td>`;}).join('')}</tr>`).join('')}</tbody>
    <tfoot><tr><th>${ms.every(isLvl)?'Latest':'Total'}</th>${ms.map(m=>{if(isLvl(m)){const l=dpcPrev(opRd,m.code,opAdd(days[days.length-1]||d,1));return `<th class="r">${l&&l.reading_date>=month+'-01'?opFmt(opNum(l.value),opDg(m)):'—'}</th>`;}return `<th class="r">${opFmt(tot(m).s,0)}</th>`;}).join('')}</tr></tfoot></table></div>`;};
  const by=k=>act.filter(m=>opKindOf(m)===k);
  const today=opToday();
  opEl('op-body').innerHTML=`<div class="dl-bar" id="op-savebar"><h1>Daily Log</h1>
      <div class="dl-dn"><button type="button" onclick="opSetDate(opAdd(opDate,-1))" aria-label="Previous day">‹</button><label class="dl-d">${dlSvg('cal',15)}<input type="date" value="${d}" max="${today}" onchange="opSetDate(this.value)" aria-label="Date"></label><button type="button" onclick="opSetDate(opAdd(opDate,1))" aria-label="Next day"${d>=today?' disabled':''}>›</button>${d!==today?`<button type="button" class="dl-today" onclick="opSetDate(opToday())">Today</button>`:''}</div>
      <div class="dl-pr"><div class="dl-pt2"><i id="dl-pbar"></i></div><span id="op-prog"></span></div>
      ${ro?'':`<span class="st" id="dl-st">All saved</span>`}${opCanSetup()?`<button type="button" class="dl-btn dl-cz" onclick="if(opDirty&&!confirm('You have unsaved changes. Leave without saving?'))return;opDirty=false;opLogEdit=true;opDraw()" title="Choose the lines of the Daily Log">Customize</button>`:''}
      <button type="button" class="dl-btn dl-cz" onclick="dsOpen(opDate)" title="A ready WhatsApp message for this day">Daily summary</button>${ro?'':'<button class="btn primary dl-save" type="button" onclick="opSaveMeters(this)">Save day</button>'}</div>
    <div class="dl-wrap">${powerCard}${readCard}${hoursCard}${stCard}</div>
    <details class="op-mv dl-card dl-mv"><summary>${dlHead('month',E(mrMonthLabel(month,true))+' — month view','every day and the totals',`<button type="button" class="dl-btn dl-xl" onclick="event.preventDefault();event.stopPropagation();dlExport(opDate.slice(0,7),this)" title="Daily summary, hourly power and every reading of the month">Export to Excel</button><span class="dl-btn">Open ›</span>`)}</summary><div class="dl-mvb">${grid(by('power'),'power (MWh)')}${grid(by('diesel').concat(by('fuel')),'diesel tank levels')}${grid(by('water'),'water')}${grid(by('h2'),'hydrogen')}${grid(by('level'),'tank levels (m)')}</div></details>`;
  const B=opEl('op-body');const dirty=()=>{opDirty=true;const sb=opEl('op-savebar');if(sb){sb.classList.add('dirty');const st=sb.querySelector('.st');if(st)st.textContent='Unsaved changes';}};
  B.querySelectorAll('input.op-in').forEach(i=>i.addEventListener('input',()=>{dirty();i.classList.add('chg');if(i.dataset.m){const m=opMeters.find(x=>x.code===i.dataset.m);const c=i.closest('tr').querySelector('.op-mc');if(c&&m){const h=opNum(i.value)==null?'':opLogCell(m,opNum(i.value),opDate);c.innerHTML=h;i.classList.toggle('w',warnOf(h));}}opLogCalc();opLogNav();}));
  B.querySelectorAll('input.op-hc').forEach(i=>i.addEventListener('input',()=>{dirty();i.classList.add('chg');const v=opNum(i.value);const tr=i.closest('tr');const h=opHrsCell(i.dataset.code,v,opLastBefore(i.dataset.code,opDate,false),opDate);tr.querySelector('.op-dh').innerHTML=h;i.classList.toggle('w',/op-bad/.test(h));opLogNav();}));
  B.querySelectorAll('.dl-wrap input.dl-n').forEach(i=>i.setAttribute('enterkeyhint','next'));
  B.querySelectorAll('input.op-hsum').forEach(t=>{if(!opMHours(t.dataset.m,d)&&opMReading(t.dataset.m,d)!=null)t.dataset.old='1';});
  B.querySelectorAll('input.op-hin').forEach(i=>{i.setAttribute('enterkeyhint','next');i.addEventListener('input',()=>{i.classList.add('chg');opHrChanged();});});
  if(!B._hp){B.addEventListener('paste',opHrPaste);B._hp=1;}
  opHrCalc();
  if(!B._ek){B.addEventListener('keydown',opLogEnter);B._ek=1;}
  opLogCalc();opLogNav();
}
function dlHourly(){const g=opEl('dl-hr');if(!g)return;dlHrOpen=g.hidden;g.hidden=!dlHrOpen;const b=opEl('dl-hrb');if(b)b.textContent=dlHrOpen?'Close hourly entry':'Hourly entry';if(dlHrOpen){g.scrollIntoView({behavior:'smooth',block:'start'});const f=g.querySelector('input.op-hin');if(f)setTimeout(()=>f.focus({preventScroll:true}),350);}}
// fill empty level boxes of a group with their last reading (tanks and pressures that did not change)
function dlSame(k){let n=0;opShown(opMeters).filter(m=>opKindOf(m)===k&&m.mode==='level').forEach(m=>{const i=document.querySelector(`#op-body input.op-in[data-m="${CSS.escape(m.code)}"]`);if(!i||i.value.trim()!=='')return;const p=dpcPrev(opRd,m.code,opDate);if(!p)return;i.value=opNum(p.value);i.dispatchEvent(new Event('input'));n++;});showToast(n?`${n} filled with the last reading — change any that moved`:'Nothing to fill — the boxes already have values');}
// power row of the Daily Log: unit totals, gross, auxiliary and net export (from the hours, or the day boxes)
function dlPowerCalc(){if(!opEl('dl-pg'))return;const act=opShown(opMeters);const G=act.filter(dpcIsGross),net=act.find(m=>m.code===DPC_NET);const set=(id,v)=>{const e=opEl(id);if(e)e.innerHTML=v;};
  const valOf=code=>{const s=document.querySelector(`#op-body input.op-hsum[data-m="${CSS.escape(code)}"]`)||document.querySelector(`#op-body .dl-pw input.op-in[data-m="${CSS.escape(code)}"]`);return s?opNum(s.value):opMReading(code,opDate);};
  let g=null;G.forEach(m=>{const v=valOf(m.code);set('dl-p-'+m.code,opFmt(v,1));if(v!=null)g=(g||0)+v;});set('dl-pg',opFmt(g,1));
  const n=net?valOf(net.code):null;const a=g!=null&&n!=null?g-n:null;set('dl-pn',opFmt(n,1));
  set('dl-pa',a==null?'—':(a<0||(g>0&&a*100/g>15)?`<span class="op-bad">${opFmt(a,1)}</span><small class="dpc-f bad">check</small>`:`${opFmt(a,1)}${g>0?`<small>${opFmt(a*100/g,2)}%</small>`:''}`));
  const hc=opEl('dl-hrs');if(hc){const by=opHrRead();const ks=Object.keys(by);let k=0;for(let h=0;h<24;h++)if(ks.some(c=>by[c][h]))k++;hc.textContent=`${k} of 24 hours`;hc.classList.toggle('g',k<24);}}
// Enter jumps to the next box, so a whole day can be typed without the mouse
function opLogEnter(e){if(e.key==='Enter'&&e.target.matches('input.op-hin')){e.preventDefault();const t=e.target;const nx=document.querySelector(`#op-body input.op-hin[data-hm="${CSS.escape(t.dataset.hm)}"][data-h="${+t.dataset.h+1}"]`);
    if(nx){nx.focus();nx.select();}else{const codes=[...new Set([...document.querySelectorAll('#op-body input.op-hin')].map(i=>i.dataset.hm))];const c=codes[codes.indexOf(t.dataset.hm)+1];const f=c&&document.querySelector(`#op-body input.op-hin[data-hm="${CSS.escape(c)}"][data-h="0"]`);if(f){f.focus();f.select();}else t.blur();}return;}
  if(e.key!=='Enter'||!e.target.matches('.dl-wrap input.dl-n'))return;e.preventDefault();const L=[...document.querySelectorAll('#op-body .dl-wrap input.dl-n:not([readonly])')].filter(x=>!x.closest('[hidden]'));const i=L.indexOf(e.target);if(L[i+1]){L[i+1].focus();L[i+1].select();}else e.target.blur();}
// progress per group: shows what is still missing for the day
function opLogNav(){const pr=opEl('op-prog');const B=opEl('op-body');if(!pr||!B)return;
  const cnt=sel=>{const L=[...B.querySelectorAll(sel)].filter(i=>!i.readOnly);return [L.filter(i=>i.value.trim()!=='').length,L.length];};
  let [done,tot]=cnt('.dl-wrap input.dl-n:not(.op-ct)');
  if(B.querySelector('#dl-hr')){tot++;const by=opHrRead();if(Object.values(by).some(a=>a.some(v=>v))||[...B.querySelectorAll('input.op-hsum')].some(i=>i.value!==''))done++;}
  pr.innerHTML=`<b>${done}</b> of ${tot} filled`;const bar=opEl('dl-pbar');if(bar){bar.style.width=(tot?Math.round(done*100/tot):0)+'%';bar.classList.toggle('ok',tot>0&&done===tot);}
  const chip=(id,sel)=>{const e=opEl(id);if(!e)return;const [f,n]=cnt(sel);e.textContent=`${f} of ${n}`;e.classList.toggle('g',f<n);};chip('dl-rdc','#op-c-read input.dl-n');chip('dl-hc','#op-c-hours input.dl-n');}
function opLogCur(code){const i=document.querySelector(`#op-body input.op-in[data-m="${CSS.escape(code)}"]`);return i?opNum(i.value):opMReading(code,opDate);}
function opLogCalc(){
  const d=opDate;const set=(id,h)=>{const e=opEl(id);if(e)e.innerHTML=h;};const act=opShown(opMeters);
  const day=m=>{const v=opLogCur(m.code);return v==null?null:opMDay(opRd,m,d,v);};
  const gross=dpcGross(opRd,act,d,day),gy=dpcGross(opRd,act,opAdd(d,-1));
  set('op-gt',gross!=null?opFmt(gross,1):'—');set('op-gy',gy!=null?opFmt(gy,1)+'<small>yesterday</small>':'');
  const nm=act.find(m=>m.code===DPC_NET);const nc=nm&&day(nm);const net=nc&&nc.v!=null&&nc.days===1?nc.v:null;const aux=gross>0&&net!=null?(gross-net)*100/gross:null;
  const auxM=gross!=null&&net!=null?gross-net:null;
  set('op-aux',aux==null?'—':(aux<0||aux>15?`<span class="op-bad">${opFmt(auxM,1)} MWh · ${opFmt(aux,2)}%</span><small class="dpc-f bad">check gross / net</small>`:`${opFmt(auxM,1)} MWh · ${opFmt(aux,2)}%`));
  const dsl=act.filter(m=>m.kind==='diesel');let used=null;dsl.forEach(m=>{const u=opUsed(day(m));if(u!=null)used=(used||0)+u;});
  const dm=act.find(m=>m.code==='DM');const dmc=dm&&day(dm);const dmv=dmc&&dmc.v!=null&&dmc.v>=0&&dmc.days===1?dmc.v:null;
  const h2=act.filter(m=>m.kind==='h2'&&m.mode!=='level');let hp=null;h2.forEach(m=>{const c=day(m);if(c&&c.v!=null&&c.v>=0)hp=(hp||0)+c.v;});
  const k=(v,l,g)=>`<div class="${v==null?'na':''}"><b>${v==null?'—':opFmt(v,g==null?0:g)}</b><span>${l}</span></div>`;
  dlPowerCalc();
  set('op-k',k(gross,'Gross generation · MWh')+(nm?k(net,'Net export · MWh')+k(aux,'Auxiliary · %',2):'')+(dsl.length?k(used,'Diesel consumption · '+(dsl[0].unit||'mm')):'')+(dm?k(dmv!=null&&gross>0?dmv/gross:null,'Demin per MWh · m³',3):'')+(h2.length?k(hp,'H₂ produced · m³'):''));
}
async function opSaveMeters(btn){
  const d=opDate;const rows=[];let bad=0;const now=new Date().toISOString(),who=currentUser?.name||'';
  const hrOf=code=>opHrHours(code);
  document.querySelectorAll('#op-body input.op-in[data-m]').forEach(i=>{const code=i.dataset.m;const hrs=hrOf(code);
    if(hrs!==undefined){const old=opMHours(code,d);if(old&&JSON.stringify(hrs)===JSON.stringify(old.map(v=>v==null?0:+v)))return;
      if(!old&&opMReading(code,d)!=null&&(code===DPC_NET?Object.values(opHrRead()).every(a=>a.every(v=>!v)):hrs.every(v=>!v)))return;
      const v=Math.round(hrs.reduce((x,y)=>x+(y||0),0)*1000)/1000;
      rows.push({meter_code:code,reading_date:d,value:v,hours:hrs,updated_by:who,updated_at:now});return;}
    const v=opNum(i.value);if(v==null||v===opMReading(code,d))return;const m=opMeters.find(x=>x.code===code);const p=opMLastBefore(code,d);if(m&&m.mode==='totalizer'&&p&&v<opNum(p.value))bad++;
    rows.push({meter_code:code,reading_date:d,value:v,updated_by:who,updated_at:now});});
  const cur=opOpsOn(d);const counters=JSON.parse(JSON.stringify((cur&&cur.counters)||{}));let cch=false;
  document.querySelectorAll('#op-body input.op-ct').forEach(i=>{const e=i.dataset.e,x=i.dataset.x;const v=opNum(i.value)||0;const o=counters[e]||{};if((o[x]||0)!==v){if(v)o[x]=v;else delete o[x];counters[e]=o;cch=true;}});
  Object.keys(counters).forEach(k=>{if(!Object.keys(counters[k]||{}).length)delete counters[k];});
  const hrows=[];let hw=0;document.querySelectorAll('#op-body input.op-hc').forEach(i=>{const v=opNum(i.value);const code=i.dataset.code;if(v==null||v===opReadingOn(code,d))return;
    const p=opLastBefore(code,d,false);if(p&&(v<opNum(p.hours)||v-opNum(p.hours)>24*Math.max(1,opDays(p.reading_date,d))+0.05))hw++;hrows.push({equip_code:code,reading_date:d,hours:v,source:'daily',updated_by:who,updated_at:now});});
  if(!rows.length&&!cch&&!hrows.length){showToast('Nothing new to save');return;}
  if(bad&&!confirm(bad+' meter reading(s) are lower than the previous reading. Save anyway?'))return;
  if(hw&&!confirm(`${hw} running-hour counter(s) look wrong (lower than before, or more than 24 h a day). Save anyway?`))return;
  if(btn){btn.disabled=true;btn.textContent='Saving…';}
  try{
    if(rows.length){try{await sbUpsert('qas2_op_meter_readings',rows,'meter_code,reading_date');}
      catch(e){if(!/hours/i.test(e.message)||!rows.some(r=>'hours' in r))throw e;rows.forEach(r=>delete r.hours);await sbUpsert('qas2_op_meter_readings',rows,'meter_code,reading_date');showToast('Day totals saved. To keep the hourly values too, run qas2_hourly_power_setup.sql in Supabase once.','error');}rows.forEach(r=>{const i=opRd.findIndex(x=>x.meter_code===r.meter_code&&x.reading_date===r.reading_date);if(i>=0)opRd[i]=r;else opRd.push(r);});opRd.sort((a,b)=>a.reading_date.localeCompare(b.reading_date));}
    if(hrows.length){await sbUpsert('qas2_op_hours',hrows,'equip_code,reading_date');hrows.forEach(r=>{const i=opHrs.findIndex(h=>h.equip_code===r.equip_code&&h.reading_date===r.reading_date);if(i>=0)opHrs[i]=r;else opHrs.push(r);});opHrs.sort((a,b)=>a.reading_date.localeCompare(b.reading_date));}
    if(cch){const row={report_date:d,counters,updated_by:who,updated_at:now};if(!cur)row.power={};await sbUpsert('qas2_mr_ops_daily',[row],'report_date');if(cur)cur.counters=counters;else opOps.push({report_date:d,counters,power:{}});}
    await opFeedMonthly(d);const nx=opAdd(d,1);if(nx<=opToday()&&opRd.some(x=>x.reading_date===nx))await opFeedMonthly(nx);
    const ch=await opApplyMonthly(d.slice(0,7));
    opDirty=false;showToast('Saved ✓'+(ch.length?' · monthly report '+ch.join(', ')+' updated':''));opDraw();}
  catch(e){showToast('Save failed: '+e.message,'error');if(btn){btn.disabled=false;btn.textContent='Save day';}}
}
// monthly report tables that come from the daily log: 3.1.8 diesel, 3.1.9 inventory, 3.1.10 hydrogen
const OP_INV_MAP={'RWT-A':'Raw Water A Tank level','RWT-B':'Raw Water B Tank level','FSWT':'Service /Fire Water A Tanks level','FSWT-A':'Service /Fire Water A Tanks level','FSWT-B':'Service /Fire Water B Tanks level','DMT-A':'Demin Water A Tank level','DMT-B':'Demin Water B Tank level','DOT-1':'Diesel Oil Tank A level','DOT-2':'Diesel Oil Tank B level'};
const OP_FO_MAP={'DOT-1':'Tank 1','DOT-2':'Tank 2'};
const OP_H2_MAP={'H2-P1':'Hydrogen Generation Plant#1 Production','H2-P2':'Hydrogen Generation Plant#2 Production','H2-T1':'Hydrogen Storage Tank#1 Pressure','H2-T2':'Hydrogen Storage Tank#2 Pressure'};
async function opApplyMonthly(month){
  const changed=[];
  try{
    const r=mrRange(month);const ms=opMeters.filter(m=>m.active!==false);const R=opRd;
    if(!ms.length)return changed;
    const inMonth=code=>R.filter(x=>x.meter_code===code&&x.reading_date>=r.from&&x.reading_date<=r.to);
    const lastIn=code=>{const L=inMonth(code);return L.length?L[L.length-1]:null;};
    const cur=(await sbFetch('qas2_mr_monthly?month=eq.'+month+'&select=*')||[])[0];const data=Object.assign({},cur&&cur.data||{});
    const merge=(sec,key,map,fill)=>{const base=Array.isArray(data[sec])&&data[sec].length?data[sec].map(x=>({...x})):(MR_BY[sec].rows||[]).map(x=>({...x}));let any=false;
      Object.entries(map).forEach(([code,label])=>{const m=ms.find(x=>x.code===code);if(!m)return;const v=fill(m);if(!v)return;let row=base.find(x=>String(x[key]).trim().toLowerCase()===label.toLowerCase());if(!row){row={[key]:label};base.push(row);}Object.assign(row,v);any=true;});
      if(any&&JSON.stringify(base)!==JSON.stringify(data[sec])){data[sec]=base;changed.push(MR_BY[sec].no);}};
    const f=(n,d)=>n==null?'':String(Math.round(n*Math.pow(10,d))/Math.pow(10,d));
    merge('ops_fo','item',OP_FO_MAP,m=>{const L=inMonth(m.code);if(!L.length)return null;const before=dpcPrev(R,m.code,r.from);const start=before||L[0];let used=0;
      L.forEach(x=>{const c=opMDay(R,m,x.reading_date);const u=opUsed(c);if(u)used+=u;});const dq=m.unit==='mm'?0:3;return {last:f(opNum(start.value),dq),new:f(opNum(L[L.length-1].value),dq)};});
    merge('ops_inv','tank',OP_INV_MAP,m=>{const l=lastIn(m.code);if(!l)return null;const v=opNum(l.value);return {unit:'M',vol:f(m.unit==='mm'?v/1000:v,2)};});
    merge('ops_h2','item',OP_H2_MAP,m=>{const L=inMonth(m.code);if(!L.length)return null;if(m.mode==='level')return {meas:f(opNum(L[L.length-1].value),1),unit:m.unit||'Barg'};let s=0;L.forEach(x=>{const c=opMDay(R,m,x.reading_date);if(c&&c.v!=null&&c.v>=0)s+=c.v;});return {meas:f(s,0),unit:m.unit||'m³'};});
    if(changed.length){await sbUpsert('qas2_mr_monthly',[{month,data,updated_by:currentUser?.name||'',updated_at:new Date().toISOString()}],'month');if(typeof mrRow!=='undefined'&&month===mrMonth&&mrRow)mrRow.data=data;}
  }catch(e){console.warn('monthly apply',e.message);}
  return changed;
}
// ── LINES OF THE DAILY LOG — plain-language editor, used in Settings and in Daily Log ▸ Customize
const OP_HOW=[['daily','I write the day’s value','e.g. MWh generated today, H₂ produced today'],['totalizer','I read a meter counter','The meter keeps adding up — the site subtracts the previous reading'],['level','I read a level or pressure','A snapshot (tank level, pressure). For diesel tanks the drop in level is the diesel used']];
const OP_UNITS=['MWh','barg','mm','m','m³','Sm³','SCFM','L','kg','%'];
let opLogEdit=false;
function opHowL(m){return (OP_HOW.find(h=>h[0]===(m.mode||'totalizer'))||OP_HOW[1])[1];}
function opGroupLines(k){return opMeters.filter(m=>opKindOf(m)===k).sort((a,b)=>(a.sort_order||0)-(b.sort_order||0)||String(a.code).localeCompare(b.code));}
function opLinesEditor(){
  return `<div class="op-lgrid">${OP_LOG_GROUPS.map(([k,l])=>{const list=opGroupLines(k);if(!list.length&&k==='fuel')return '';const on=list.filter(m=>m.active!==false).length;
    return `<div class="mr-card op-lc"><div class="op-lh"><b>${dlLabel(l)}</b><span>${on} of ${list.length} shown</span></div><div class="op-ll">
      ${list.map((m,i)=>`<div class="op-li${m.active===false?' off':''}"><div class="op-mv2"><button type="button" aria-label="Move up" ${i?'':'disabled'} onclick="opMeterMove('${escapeHtml(m.code)}',-1)">▲</button><button type="button" aria-label="Move down" ${i<list.length-1?'':'disabled'} onclick="opMeterMove('${escapeHtml(m.code)}',1)">▼</button></div>
        <div class="op-lt"><b>${escapeHtml(m.name)}</b><small>${escapeHtml(opHowL(m))} · ${escapeHtml(m.unit||'')}</small></div>
        <label class="op-sw" title="${m.active===false?'Hidden — switch on to show in the Daily Log':'Shown in the Daily Log'}"><input type="checkbox" ${m.active!==false?'checked':''} onchange="opMeterToggle('${escapeHtml(m.code)}',this.checked,this)"><span></span></label>
        <button type="button" class="op-ed" onclick="opMeterEdit('${escapeHtml(m.code)}')">Edit</button></div>`).join('')||'<div class="mr-note" style="padding:8px 0">No lines yet.</div>'}
      </div><button type="button" class="op-add" onclick="opMeterEdit(null,'${k}')">+ Add line</button></div>`;}).join('')}</div>`;
}
async function opMeterToggle(code,v,el){
  if(el)el.disabled=true;
  try{await sbFetch('qas2_op_meters?code=eq.'+encodeURIComponent(code),'PATCH',{active:v});const m=opMeters.find(x=>x.code===code);if(m)m.active=v;showToast(v?'Shown in the Daily Log':'Hidden from the Daily Log (nothing deleted)');opDraw();}
  catch(e){showToast('Could not save: '+e.message,'error');if(el){el.checked=!v;el.disabled=false;}}
}
async function opMeterMove(code,dir){
  const m=opMeters.find(x=>x.code===code);if(!m)return;const k=opKindOf(m);const list=opGroupLines(k);const i=list.indexOf(m),j=i+dir;if(j<0||j>=list.length)return;
  [list[i],list[j]]=[list[j],list[i]];const base=OP_LOG_GROUPS.findIndex(g=>g[0]===k)*100;
  const rows=list.map((x,n)=>({x,so:base+n+1})).filter(o=>o.x.sort_order!==o.so);
  try{for(const o of rows){await sbFetch('qas2_op_meters?code=eq.'+encodeURIComponent(o.x.code),'PATCH',{sort_order:o.so});o.x.sort_order=o.so;}opDraw();}
  catch(e){showToast('Could not reorder: '+e.message,'error');}
}
function opMeterEdit(code,kind){
  const m=code?opMeters.find(x=>x.code===code):{code:'',name:'',kind:kind||'water',unit:kind==='power'?'MWh':kind==='diesel'?'mm':kind==='level'?'m':kind==='gas'?'barg':'m³',mode:kind==='power'||kind==='h2'?'daily':kind==='diesel'||kind==='level'||kind==='gas'?'level':'totalizer',active:true};
  if(!m)return;
  opEl('op-co-title').textContent=code?'Edit line':'New line';
  opEl('op-co-body').innerHTML=`<div class="op-form">
    <label class="op-fl">Name<input id="op-m-name" value="${escapeHtml(m.name||'')}" placeholder="e.g. Demin water tank C" maxlength="60"></label>
    <div class="op-row2"><label class="op-fl">Section<select id="op-m-kind">${OP_KINDS.map(([v,l])=>`<option value="${v}"${opKindOf(m)===v?' selected':''}>${l}</option>`).join('')}</select></label>
      <label class="op-fl">Unit<input id="op-m-unit" list="op-units" value="${escapeHtml(m.unit||'')}" maxlength="12"><datalist id="op-units">${OP_UNITS.map(u=>`<option value="${u}">`).join('')}</datalist></label></div>
    <div class="op-fl">How do you read it?</div>
    <div class="op-how">${OP_HOW.map(([v,l,d])=>`<label class="op-hc"><input type="radio" name="op-m-mode" value="${v}" ${(m.mode||'totalizer')===v?'checked':''}><b>${l}</b><small>${d}</small></label>`).join('')}</div>
    <label class="op-chk"><input type="checkbox" id="op-m-act" ${m.active!==false?'checked':''}> Show in the Daily Log</label>
    ${code?`<div class="mr-note" style="margin-top:6px">Reference: ${escapeHtml(code)} — past readings stay linked to this line.</div>`:''}</div>`;
  const b=opEl('op-co-save');b.textContent=code?'Save line':'Add line';b.onclick=()=>opMeterSave(code,b);
  opEl('op-co-bg').classList.add('show');setTimeout(()=>opEl('op-m-name')?.focus(),50);
}
function opNewCode(name,kind){const pre={power:'PG',gas:'FG',diesel:'DOT',fuel:'FU',water:'W',level:'TK',h2:'H2'}[kind]||'X';
  let base=pre+'-'+String(name).toUpperCase().replace(/[^A-Z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,16);let c=base,n=2;while(opMeters.some(m=>m.code===c))c=base+'-'+n++;return c;}
async function opMeterSave(code,btn){
  const name=opEl('op-m-name').value.trim();if(!name){showToast('Give the line a name.','error');opEl('op-m-name').focus();return;}
  const kind=opEl('op-m-kind').value,unit=opEl('op-m-unit').value.trim()||'m³',mode=document.querySelector('input[name="op-m-mode"]:checked')?.value||'totalizer',active=opEl('op-m-act').checked;
  const old=code?opMeters.find(x=>x.code===code):null;
  if(old&&old.mode!==mode&&opRd.some(r=>r.meter_code===code)&&!confirm('This line already has readings. Changing how it is read changes how the past values are worked out. Continue?'))return;
  if(opMeters.some(m=>m.code!==code&&m.name.trim().toLowerCase()===name.toLowerCase()&&opKindOf(m)===kind)&&!confirm('A line called “'+name+'” already exists in this section. Add it anyway?'))return;
  const grpBase=OP_LOG_GROUPS.findIndex(g=>g[0]===kind)*100;
  const row={code:code||opNewCode(name,kind),name,kind,unit,mode,active,sort_order:old&&opKindOf(old)===kind?old.sort_order:grpBase+opGroupLines(kind).length+1};
  btn.disabled=true;
  try{await sbUpsert('qas2_op_meters',[row],'code');const i=opMeters.findIndex(x=>x.code===row.code);if(i>=0)opMeters[i]={...opMeters[i],...row};else opMeters.push(row);
    opModalClose();showToast(code?'Line saved ✓':'Line added ✓');opDraw();}
  catch(e){showToast('Could not save: '+e.message,'error');}
  btn.disabled=false;
}
