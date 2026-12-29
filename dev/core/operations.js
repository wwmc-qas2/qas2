// ═════════════════════════ OPERATIONS ═════════════════════════
// Running hours (daily cumulative counters) · Changeover (duty/standby by actual hours, weekly by system)
// · Fuel & water (one meter reading a day) · Setup
const OP_PAGES=[['today','Today'],['dash','Dashboard'],['meters','Daily Log'],['hours','Running hours'],['co','Changeover'],['events','Events'],['issues','Major issues'],['pid','P&ID'],['rep','Reports'],['setup','Setup']];
// four clear places: Today · Daily Log (readings, running hours, changeover) · Events (trips, major issues) · Setup
const OP_GROUPS=[['today','Today','Your checklist for the day',['today']],['log','Daily Log','Readings, running hours and changeovers',['meters','hours','co']],['ev','Events','Trips, shutdowns and major issues',['events','issues']],['setup','Setup','Lines, equipment and groups',['setup']]];
function opGroupOf(p){return OP_GROUPS.find(g=>g[3].includes(p))||OP_GROUPS[0];}
const OP_WD=['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
let opPage='today',opDate='',opEq=[],opEqAll=[],opGroups=[],opCO=[],opMeters=[],opRd=[],opHrs=[],opSet={work_hours:{days:[0,1,2,3,4],from:'07:00',to:'15:00'}},opLoaded=0,opErr='',opDirty=false,opSetupTab='meters';
try{const p=localStorage.getItem('qas2_op_page');if(p&&OP_PAGES.some(x=>x[0]===p))opPage=p;}catch(e){}
const opEl=id=>document.getElementById(id);
function opISO(d){d=d||new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');}
function opToday(){return opISO(new Date());}
function opAdd(iso,n){const d=new Date(iso+'T12:00:00');d.setDate(d.getDate()+n);return opISO(d);}
function opDays(a,b){return Math.round((new Date(b+'T12:00:00')-new Date(a+'T12:00:00'))/864e5);}
function opWdOf(iso){return new Date(iso+'T12:00:00').getDay();}
function opNum(v){if(v===''||v==null)return null;const n=Number(String(v).replace(/,/g,''));return isFinite(n)?n:null;}
function opFmt(n,d){if(n==null||isNaN(n))return '—';return Number(n).toLocaleString('en-US',{maximumFractionDigits:d==null?1:d,minimumFractionDigits:0});}
function opDL(iso){if(!iso)return '—';const d=new Date(iso+'T12:00:00');return d.toLocaleDateString('en-GB',{weekday:'short',day:'2-digit',month:'short'});}
function opCanEnter(){return !!currentUser&&!isViewer();}
function opCanSetup(){return isSupervisor();}
function opEqName(c){const e=opEq.find(x=>x.code===c);return e?(e.name||e.code):c;}
function opShort(c){const e=opEq.find(x=>x.code===c);const n=e&&e.name||c;const m=/(Pump|Fan|Compressor|Unit)\s*\S+$/i.exec(n);return m?m[0]:n;}
// ── data
async function opLoad(){
  const from=opAdd(opToday(),-120);
  try{
    const [eq,gr,co,me,rd,hr,st,od]=await Promise.all([
      sbFetch('qas2_mr_equipment?select=*&order=sort_order.asc,code.asc'),
      sbFetch('qas2_op_cogroups?select=*&order=sort_order.asc,grp.asc'),
      sbFetch('qas2_op_changeovers?select=*&order=done_at.desc&limit=400'),
      sbFetch('qas2_op_meters?select=*&order=sort_order.asc,code.asc'),
      sbFetch('qas2_op_meter_readings?select=*&reading_date=gte.'+opAdd(from,-31)+'&order=reading_date.asc'),
      sbFetch('qas2_op_hours?select=*&reading_date=gte.'+opAdd(from,-31)+'&order=reading_date.asc'),
      sbFetch('qas2_op_settings?select=*'),
      sbFetch('qas2_mr_ops_daily?select=report_date,counters,power,fg_pressure,fg_flow,fg_consumption&report_date=gte.'+opAdd(from,-31)+'&order=report_date.asc').catch(()=>[])]);
    opEqAll=eq||[];opEq=opEqAll.filter(e=>e.active!==false);opGroups=gr||[];opCO=co||[];opMeters=me||[];opRd=rd||[];opHrs=hr||[];opOps=od||[];
    (st||[]).forEach(s=>opSet[s.key]=s.value);opLoaded=Date.now();opErr='';DC.set('ops',{eq,gr,co,me,rd,hr,st,od});
    await evLoadRecent();
  }catch(e){opErr=/qas2_op_|PGRST|404|column/i.test(e.message)?'setup':e.message;}
}
// equipment that has not run yet (e.g. FGBC1–4): no hours are counted, the report shows it as not in operation
function opNotRunning(){const v=opSet.not_running;return Array.isArray(v)?v:[];}
function opIsNR(code){return opNotRunning().includes(code);}
async function opSetNR(code,on,btn){if(!opCanSetup())return;const e=opEqAll.find(x=>x.code===code)||{code};
  try{if(btn)btn.disabled=true;
    if(on){const R=(await sbFetch(`qas2_op_hours?select=*&equip_code=eq.${encodeURIComponent(code)}&order=reading_date.asc`))||[];const v0=R.length?opNum(R[0].hours):null;const fix=R.filter(r=>opNum(r.hours)!==v0);
      const D=((await sbFetch('qas2_mr_ops_daily?select=report_date,counters&order=report_date.asc&limit=5000'))||[]).filter(r=>r.counters&&r.counters[code]&&opNum(r.counters[code].h));
      const sum=D.reduce((a,r)=>a+(opNum(r.counters[code].h)||0),0);
      if(!confirm(`Mark ${code}${e.name?' ('+e.name+')':''} as NOT in operation yet?\n\n`+(sum?`• ${D.length} day(s) show running hours (${opFmt(sum)} h in total) — they will be set to 0.\n`:'• No running hours are recorded for it.\n')+(fix.length?`• ${fix.length} counter reading(s) will be set to ${opFmt(v0)} h (its first reading), so no hours are counted.\n`:'')+`• Starts and trips are not touched.\n• Until you switch it back to "In operation", no hours are counted for it.\n\nNothing is deleted — every change is kept in the activity log.`)){if(btn)btn.disabled=false;return;}
      const who=currentUser?.name||'',now=new Date().toISOString();
      for(const r of fix)await sbFetch(`qas2_op_hours?equip_code=eq.${encodeURIComponent(code)}&reading_date=eq.${r.reading_date}`,'PATCH',{hours:v0,updated_by:who,updated_at:now});
      if(D.length){const rows=D.map(r=>{const c=JSON.parse(JSON.stringify(r.counters));delete c[code].h;if(!Object.keys(c[code]).length)delete c[code];return {report_date:String(r.report_date).slice(0,10),counters:c,updated_by:who,updated_at:now};});await sbUpsert('qas2_mr_ops_daily',rows,'report_date');}
      await sbUpsert('qas2_op_settings',[{key:'not_running',value:[...new Set(opNotRunning().concat(code))]}],'key');showToast(`${code} set as not in operation — ${opFmt(sum)} h removed ✓`);}
    else{if(!confirm(`Mark ${code} as IN operation?\n\nFrom now on its running-hour counter is entered every day and the hours are counted. Enter today's counter exactly as shown in the DCS.`)){if(btn)btn.disabled=false;return;}
      await sbUpsert('qas2_op_settings',[{key:'not_running',value:opNotRunning().filter(c=>c!==code)}],'key');showToast(code+' is in operation ✓');}
    await opLoad();opDraw();}
  catch(er){if(btn)btn.disabled=false;showToast('Could not change: '+er.message,'error');}}
// ── running-hour helpers (cumulative counters)
function opHrsOf(code){return opHrs.filter(h=>h.equip_code===code);}
function opReadingOn(code,date){const h=opHrs.find(x=>x.equip_code===code&&x.reading_date===date);return h?opNum(h.hours):null;}
function opLastBefore(code,date,incl){let r=null;for(const h of opHrs){if(h.equip_code!==code)continue;if(incl?h.reading_date<=date:h.reading_date<date)r=h;}return r;}
function opLatest(code){const r=opLastBefore(code,'9999-12-31',true);return r?{h:opNum(r.hours),d:r.reading_date}:null;}
function opHoursOnDay(code,date){const t=opReadingOn(code,date);const p=opLastBefore(code,date,false);if(t==null||!p)return null;return {h:t-opNum(p.hours),days:opDays(p.reading_date,date)};}
function opMonthHours(code,month){const end=opAdd(month+'-01',32).slice(0,7)+'-01';const last=opLastBefore(code,opAdd(end,-1),true);const before=opLastBefore(code,month+'-01',false);
  if(!last||last.reading_date<month+'-01')return null;const e=opEq.find(x=>x.code===code);
  // start of the month = last counter before the month; else the starting value entered in Setup (if any); else the first counter this month
  let base=before?opNum(before.hours):(e&&opNum(e.baseline_rhr)>0&&e.baseline_date&&e.baseline_date<month+'-01'?opNum(e.baseline_rhr):null);
  if(base==null){const first=opHrs.find(h=>h.equip_code===code&&h.reading_date>=month+'-01');base=first?opNum(first.hours):null;}
  return base==null?null:opNum(last.hours)-base;}
// ── changeover logic
function opDuty(g){
  const mem=g.members||[];let duty=mem.slice(0,Math.max(1,g.duty_n||1));
  opCO.filter(c=>c.grp===g.grp).slice().reverse().forEach(c=>{duty=duty.filter(x=>!(c.stopped||[]).includes(x));(c.started||[]).forEach(x=>{if(mem.includes(x)&&!duty.includes(x))duty.push(x);});});
  return duty.filter(x=>mem.includes(x));
}
function opMemberHours(code){const l=opLatest(code);return l?l.h:null;}
function opRecommend(g){
  // hours-based: swap only when a standby unit has FEWER hours than the running unit with the most hours
  const mem=g.members||[];const duty=opDuty(g);const sb=mem.filter(x=>!duty.includes(x));
  const hrs=Object.fromEntries(mem.map(c=>[c,opMemberHours(c)]));const known=mem.every(c=>hrs[c]!=null);
  if(!sb.length||!duty.length)return {duty,next:duty,stop:[],start:[],hrs,known,why:'No standby unit in this group.'};
  if(known){
    const runMax=duty.slice().sort((a,b)=>hrs[b]-hrs[a])[0],sbMin=sb.slice().sort((a,b)=>hrs[a]-hrs[b])[0];
    if(hrs[sbMin]<hrs[runMax])return {duty,next:duty.filter(x=>x!==runMax).concat(sbMin),stop:[runMax],start:[sbMin],hrs,known,gap:hrs[runMax]-hrs[sbMin]};
    return {duty,next:duty,stop:[],start:[],hrs,known,why:`No change needed — the running unit${duty.length>1?'s have':' has'} fewer hours than the standby (${opShort(sbMin)} ${opFmt(hrs[sbMin],0)} h).`};
  }
  // hours not known yet: follow the rotation order
  const out=duty[0],inn=sb.slice().sort((a,b)=>mem.indexOf(a)-mem.indexOf(b)).find(x=>mem.indexOf(x)>mem.indexOf(out))||sb[0];
  return {duty,next:duty.filter(x=>x!==out).concat(inn),stop:[out],start:[inn],hrs,known};
}
function opLastCO(g){return opCO.find(c=>c.grp===g.grp)||null;}
function opDue(g,today){
  today=today||opToday();if(g.active===false||g.weekday==null)return {state:'off'};
  const last=opLastCO(g);const wd=+g.weekday;const iv=Math.max(1,+g.interval_days||7);
  const nextOnWd=from=>{let d=from;for(let i=0;i<7;i++){if(opWdOf(d)===wd)return d;d=opAdd(d,1);}return from;};
  let due;
  if(last)due=nextOnWd(opAdd(last.done_date,Math.max(1,iv-6)));   // next time this weekday comes round after the last changeover
  else due=nextOnWd(today);                                        // never done: from today on
  const late=opDays(due,today);
  return {due,last,state:late>0?'late':late===0?'today':'later',late};
}
function opWorkCheck(dt){const w=opSet.work_hours||{};const d=dt||new Date();const hm=String(d.getHours()).padStart(2,'0')+':'+String(d.getMinutes()).padStart(2,'0');
  const dayOk=(w.days||[0,1,2,3,4]).includes(d.getDay());const tOk=hm>=(w.from||'07:00')&&hm<=(w.to||'15:00');return {ok:dayOk&&tOk,dayOk,tOk,w};}
// ── meters
function opMReading(code,date){const r=opRd.find(x=>x.meter_code===code&&x.reading_date===date);return r?opNum(r.value):null;}
function opMHours(code,date){const r=opRd.find(x=>x.meter_code===code&&x.reading_date===date);return r&&Array.isArray(r.hours)?r.hours:null;}
// power generation can be typed hour by hour (24 values per unit); the day value is their sum
let opHourly=(()=>{try{return localStorage.getItem('qas2_op_hourly')!=='0';}catch(e){return true;}})();
async function opHourlySet(on){if(opDirty){if(!confirm('Save your changes first? (OK = save and switch)'))return;await opSaveMeters(null);if(opDirty)return;}opHourly=on;try{localStorage.setItem('qas2_op_hourly',on?'1':'0');}catch(e){}opDraw();}
function opHrMeters(list){return list.filter(m=>m.mode==='daily'&&(dpcIsGross(m)||m.code===DPC_NET));}
function opHrShort(m){return m.name.replace(/\s*(generation|gross|export)$/i,'').replace(/^net\s*/i,'Net ').trim()||m.code;}
function opHrGrid(H,d,ro){const p2=n=>String(n).padStart(2,'0');const G=H.filter(dpcIsGross),net=H.find(m=>m.code===DPC_NET);
  const hv=m=>(opMHours(m.code,d)||[]).map(v=>v==null?null:+v);const gH=G.map(hv),nH=net?hv(net):[];
  // auxiliary per hour = gross − net (net is what is saved)
  const auxH=Array.from({length:24},(_,h)=>{if(!net||nH[h]==null)return null;const g=gH.reduce((x,a)=>x+(a[h]||0),0);return Math.round((g-nH[h])*1000)/1000;});
  const inp=(code,h,v,lab)=>ro?`<td class="r">${v?opFmt(v,1):'0'}</td>`:`<td><input class="op-hin${code==='AUX'?' aux':''}" inputmode="decimal" data-hm="${code}" data-h="${h}" value="${v!=null&&v!==0?v:''}" placeholder="0" aria-label="${escapeHtml(lab)} hour ${h+1}"></td>`;
  const sum=(m,lab)=>{const c=opMReading(m.code,d);return ro?`<th class="r">${c!=null?opFmt(c,1):'—'}</th>`:`<th class="r"><input class="op-in op-hsum" readonly tabindex="-1" data-m="${escapeHtml(m.code)}" value="${c!=null?c:''}" aria-label="${escapeHtml(lab)} day total"></th>`;};
  const old=H.filter(m=>opMReading(m.code,d)!=null&&!opMHours(m.code,d));
  return `<div class="op-hrw"><table class="op-hr-t"><thead><tr><th>Hour</th>${G.map(m=>`<th>${escapeHtml(opHrShort(m))}<small>MWh</small></th>`).join('')}<th class="g">Gross<small>MWh</small></th>${net?'<th class="ax">Auxiliary<small>MWh · type</small></th><th class="net">Net export<small>gross − aux</small></th>':''}</tr>
    <tr class="dt"><th>Day total</th>${G.map(m=>sum(m,opHrShort(m))).join('')}<th class="r g" id="op-hgt">—</th>${net?`<th class="r ax" id="op-hat">—</th>${sum(net,'Net export')}`:''}</tr></thead>
    <tbody>${Array.from({length:24},(_,h)=>`<tr><td class="hr">${p2(h)}–${p2(h+1)}</td>${G.map((m,j)=>inp(m.code,h,gH[j][h],opHrShort(m))).join('')}<td class="r g op-hg" data-h="${h}"></td>${net?inp('AUX',h,auxH[h],'Auxiliary')+`<td class="r net op-hn" data-h="${h}"></td>`:''}</tr>`).join('')}</tbody></table></div>
    ${old.length&&!ro?`<div class="mr-note" style="margin:6px 2px 0">ℹ ${old.map(m=>escapeHtml(opHrShort(m))).join(', ')}: a day total was saved without hours. Typing hours replaces it with their sum.</div>`:''}
    ${ro?'':'<div class="mr-note" style="margin:4px 2px 0">Type each unit\'s MWh and the <b>auxiliary consumption</b> per hour — empty means 0. Gross and net export are calculated. Enter moves down; you can paste a block copied from Excel or the DCS report.</div>'}`;}
function opHrRead(){const b=opEl('op-body');const by={};if(!b)return by;b.querySelectorAll('input.op-hin').forEach(i=>{(by[i.dataset.hm]=by[i.dataset.hm]||Array(24).fill(0))[+i.dataset.h]=opNum(i.value)||0;});return by;}
function opHrCalc(){const b=opEl('op-body');if(!b||!b.querySelector('input.op-hin'))return;const by=opHrRead();const r3=x=>String(Math.round(x*1000)/1000);
  const setSum=(code,a)=>{const t=b.querySelector(`input.op-hsum[data-m="${CSS.escape(code)}"]`);if(!t)return;if(t.dataset.old==='1'&&!a.some(v=>v))return;t.value=r3(a.reduce((x,v)=>x+v,0));};
  const gm=opMeters.filter(m=>dpcIsGross(m)&&by[m.code]);gm.forEach(m=>setSum(m.code,by[m.code]));
  const gH=Array.from({length:24},(_,h)=>gm.reduce((x,m)=>x+by[m.code][h],0));const aH=by.AUX||Array(24).fill(0);const nH=gH.map((g,h)=>Math.round((g-aH[h])*1000)/1000);
  gH.forEach((g,h)=>{const c=b.querySelector(`.op-hg[data-h="${h}"]`);if(c)c.textContent=opFmt(g,1);const n=b.querySelector(`.op-hn[data-h="${h}"]`);if(n)n.innerHTML=nH[h]<0?`<span class="op-bad">${opFmt(nH[h],1)}</span>`:opFmt(nH[h],1);});
  const gt=gH.reduce((x,v)=>x+v,0),at=aH.reduce((x,v)=>x+v,0);const e=opEl('op-hgt');if(e)e.textContent=opFmt(gt,1);const ea=opEl('op-hat');if(ea)ea.textContent=opFmt(at,1);
  if(by.AUX){const t=b.querySelector(`input.op-hsum[data-m="${CSS.escape(DPC_NET)}"]`);if(t&&!(t.dataset.old==='1'&&!aH.some(v=>v)&&!gH.some(v=>v)))t.value=r3(gt-at);}}
// hours to save for one meter (empty = 0); net export = gross − auxiliary, hour by hour
function opHrHours(code){const by=opHrRead();if(code===DPC_NET){if(!by.AUX)return undefined;const gm=opMeters.filter(m=>dpcIsGross(m)&&by[m.code]);return Array.from({length:24},(_,h)=>Math.round((gm.reduce((x,m)=>x+by[m.code][h],0)-by.AUX[h])*1000)/1000);}return by[code];}
function opHrPaste(ev){const t=ev.target;if(!t.matches('input.op-hin'))return;const txt=(ev.clipboardData||window.clipboardData).getData('text');if(!/[\t\n]/.test(txt.trim()))return;ev.preventDefault();
  const rows=txt.replace(/\r/g,'').replace(/\n$/,'').split('\n').map(r=>r.split('\t'));const codes=[...new Set([...document.querySelectorAll('#op-body input.op-hin')].map(i=>i.dataset.hm))];
  const c0=codes.indexOf(t.dataset.hm),h0=+t.dataset.h;let n=0;
  rows.forEach((r,ri)=>r.forEach((v,ci)=>{const code=codes[c0+ci],h=h0+ri;if(code==null||h>23)return;const i=document.querySelector(`#op-body input.op-hin[data-hm="${CSS.escape(code)}"][data-h="${h}"]`);if(!i)return;const x=String(v).replace(/,/g,'').trim();i.value=x===''||isNaN(+x)?'':x;i.classList.add('chg');n++;}));
  opHrChanged();showToast(n+' values pasted');}
function opHrChanged(){opDirty=true;opHrCalc();opLogCalc();opLogNav();const sb=opEl('op-savebar');if(sb){sb.classList.add('dirty');sb.querySelector('.st').textContent='Unsaved changes';}}
function opMLastBefore(code,date){let r=null;for(const x of opRd){if(x.meter_code===code&&x.reading_date<date)r=x;}return r;}
function opMCons(m,date){const v=opMReading(m.code,date);if(v==null)return null;if(m.mode==='daily')return {v,days:1};const p=opMLastBefore(m.code,date);if(!p)return null;return {v:v-opNum(p.value),days:opDays(p.reading_date,date)};}
// ── render shell
async function opRender(force){
  const box=opEl('op-body');if(!box)return;
  if(!opDate)opDate=opToday();
  {const sv=d=>`<svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
    const ic={rep:'<path d="M7 3.5h7l4 4v13H7z"/><path d="M14 3.5v4h4M10 12h5M10 15.5h5M10 8.5h2"/>',pid:'<path d="M3 7h5v10H3zM16 7h5v10h-5zM8 12h8"/><circle cx="12" cy="12" r="2"/>',dash:'<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',today:'<rect x="3.5" y="4.5" width="17" height="16" rx="2.5"/><path d="M3.5 9.5h17M8 2.8v3.4M16 2.8v3.4M8.5 14.5l2.3 2.2 4.7-4.7"/>',meters:'<path d="M6 3.5h9l3.5 3.5v13.5H6z"/><path d="M14.5 3.5V7.5h4M9 12h6.5M9 15.5h6.5M9 8.5h3"/>',hours:'<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',co:'<path d="M4 8h13l-3-3M20 16H7l3 3"/>',events:'<path d="M13 2.8 5.5 13.5h6l-1 7.7 8-11h-6.2z"/>',issues:'<path d="M5 21V4M5 4h11l-2 4 2 4H5"/>',setup:'<circle cx="12" cy="12" r="3"/><path d="M12 2.8v2.6M12 18.6v2.6M21.2 12h-2.6M5.4 12H2.8M18.5 5.5l-1.8 1.8M7.3 16.7l-1.8 1.8M18.5 18.5l-1.8-1.8M7.3 7.3 5.5 5.5"/>'};
    opEl('op-pages').innerHTML=`<nav class="opn" aria-label="Operations">${OP_PAGES.filter(p=>p[0]!=='setup'||opCanSetup()).map(([k,l])=>`<button type="button" class="${opPage===k?'on':''}" aria-current="${opPage===k?'page':'false'}" onclick="opGo('${k}')">${sv(ic[k]||'')}<span>${escapeHtml(l)}</span></button>`).join('')}</nav>`;
    const nv=opEl('op-pages').querySelector('.opn button.on');if(nv&&nv.scrollIntoView&&window.innerWidth<760)nv.scrollIntoView({block:'nearest',inline:'center'});}
  if(!opLoaded||force){
    if(!opLoaded){const c=await DC.get('ops');if(c&&c.v&&!opLoaded){const v=c.v;opEqAll=v.eq||[];opEq=opEqAll.filter(e=>e.active!==false);opGroups=v.gr||[];opCO=v.co||[];opMeters=v.me||[];opRd=v.rd||[];opHrs=v.hr||[];opOps=v.od||[];(v.st||[]).forEach(s=>opSet[s.key]=s.value);opDraw();
        opLoad().then(()=>{if(!opDirty&&getActiveTabState()==='ops')opDraw();});return;}}
    if(!opEq.length)box.innerHTML='<div class="loading"><div class="loading-spinner"></div><br>Loading…</div>';
    await opLoad();
  }
  opDraw();
}
function opDraw(){
  const box=opEl('op-body');if(!box)return;opDirty=false;
  if(opErr==='setup'&&window._opAutoLanding&&canViewDashboard()){window._opAutoLanding=false;switchTab('dashboard');return;}
  window._opAutoLanding=false;
  if(opErr==='setup'){box.innerHTML='<div class="mr-warn">The operations tables are not set up yet — run <b>qas2_operations_setup.sql</b> in Supabase → SQL Editor, then refresh.</div>';return;}
  if(opErr){box.innerHTML='<div class="mr-warn">Could not load: '+escapeHtml(opErr)+'</div>';return;}
  if(opPage==='setup'&&!opCanSetup())opPage='today';
  ({today:()=>{opRenderToday();oprTodayAlert();},dash:opRenderDash,pid:opRenderPid,rep:opRenderRep,hours:opRenderHours,co:opRenderCO,meters:opRenderMeters,events:opRenderEvents,issues:opRenderIssues,setup:opRenderSetup}[opPage]||opRenderToday)();
}
function opGoGroup(g){const G=OP_GROUPS.find(x=>x[0]===g);if(!G)return;let last=null;try{last=localStorage.getItem('qas2_op_last_'+g);}catch(e){}opGo(G[3].includes(last)?last:G[3][0]);}
function opGo(p){try{localStorage.setItem('qas2_op_last_'+opGroupOf(p)[0],p);}catch(e){}if(opDirty&&!confirm('You have unsaved readings on this page. Leave without saving?'))return;opPage=p;opLogEdit=false;try{localStorage.setItem('qas2_op_page',p);}catch(e){}opRender();window.scrollTo({top:0});}
// ── TODAY
function opRenderToday(){
  const t=opToday();const wc=opWorkCheck();const w=wc.w;const E=escapeHtml;
  const due=opGroups.filter(g=>g.active!==false).map(g=>({g,d:opDue(g,t)})).filter(x=>x.d.state==='today'||x.d.state==='late');
  const doneToday=opGroups.map(g=>({g,c:opCO.find(c=>c.grp===g.grp&&c.done_date===t)})).filter(x=>x.c);
  const upcoming=opGroups.filter(g=>g.active!==false).map(g=>({g,d:opDue(g,t)})).filter(x=>x.d.state==='later').sort((a,b)=>a.d.due.localeCompare(b.d.due)).slice(0,5);
  const hrsEq=opEq.filter(e=>e.track!==false&&!opIsNR(e.code)&&e.in_report!==false);const hrsIn=hrsEq.filter(e=>opReadingOn(e.code,t)!=null).length;
  const mAct=opShown(opMeters);const mIn=mAct.filter(m=>opMReading(m.code,t)!=null).length;const y=opAdd(t,-1);
  const coRow=({g,d})=>{const r=opRecommend(g);const fmtL=c=>`${E(opShort(c))} <small>${r.hrs[c]!=null?opFmt(r.hrs[c],0)+' h':'no hours'}</small>`;
    return `<div class="op-co ${d.state}"><div class="op-co-h"><b>${E(g.name)}</b><span class="op-tag ${d.state}">${d.state==='late'?'Overdue · '+d.late+' day'+(d.late>1?'s':''):'Due today'}</span></div>
      <div class="op-co-a">${r.stop.length?`<span class="op-stop">■ Stop ${r.stop.map(fmtL).join(', ')}</span><span class="op-arr">→</span><span class="op-start">▶ Start ${r.start.map(fmtL).join(', ')}</span>`:`<span class="op-nc">✓ ${E(r.why||'No change needed')}</span>`}</div>
      ${!r.known?'<div class="op-hint">Hours missing for some units — the suggestion follows the rotation order. Enter the hour counters when recording.</div>':''}
      ${opCanEnter()?`<button class="btn sm primary" type="button" onclick="opCOOpen('${g.grp}')">${r.stop.length?'Record changeover':'Record check'}</button>`:''}</div>`;};
  const step=(n,title,sub,done,total,go,btn)=>{const pct=total?Math.round(done*100/total):100;const ok=total?done>=total:true;
    return `<div class="op-step ${ok?'ok':done?'part':''}" onclick="${go}"><div class="op-sn">${ok?'✓':n}</div><div class="op-sb2"><b>${title}</b><small>${sub}</small><div class="op-pb"><i style="width:${pct}%"></i></div></div><button class="btn sm ${ok?'':'primary'}" type="button">${btn}</button></div>`;};
  const out=opEv.filter(evIsOpen).length,tdy=opEv.filter(e=>evDate(e.event_at)===t).length;
  const logN=mAct.length+hrsEq.length,logIn=mIn+hrsIn;
  opEl('op-body').innerHTML=`
    <div class="td-head"><div><div class="td-date">${E(new Date().toLocaleDateString('en-GB',{weekday:'long',day:'numeric',month:'long',year:'numeric'}))}</div>
      <div class="td-wh ${wc.ok?'on':''}"><i></i>${wc.ok?'Working hours now':'Outside working hours'} · changeovers ${E((w.days||[]).map(d=>OP_WD[d].slice(0,3)).join(' '))} ${E(w.from||'')}–${E(w.to||'')}</div></div>
      <div class="td-qk"><button type="button" class="dl-btn" onclick="dsOpen()">Daily summary</button>${opCanEnter()?`<button type="button" class="dl-btn" onclick="evEdit(null,{kind:'Trip'})">+ Log a trip</button><button type="button" class="btn primary sm" onclick="opGo('meters')">Open Daily Log</button>`:''}</div></div>
    <div class="td-grid"><div class="td-main">
      <section class="dl-card">${dlHead('cal',"Today's checklist",E(opDL(t)))}<div class="td-steps">
        ${step(1,'Daily Log',`${logIn} of ${logN} — power, fuel, water, tanks, H₂ and running hours`,logIn,logN,"opGo('meters')",logIn>=logN&&logN?'View':'Fill in')}
        ${step(2,'Changeovers',due.length?`${due.length} due${doneToday.length?' · '+doneToday.length+' done':''}`:doneToday.length?doneToday.length+' done today':'Nothing due today',due.length?0:1,1,"opGo('co')",due.length?'Open':'View')}
        ${step(3,'Trips & events',out?`${out} unit${out>1?'s':''} out of service — confirm the return to service`:tdy?tdy+' logged today':'Nothing logged today',out?0:1,1,"opGo('events')",out?'Update':'Open')}
        <div class="op-step" id="op-st-dr" onclick="switchTab('dailyreport-new')"><div class="op-sn">4</div><div class="op-sb2"><b>Daily Report</b><small>checking…</small><div class="op-pb"><i style="width:0%"></i></div></div><button class="btn sm primary" type="button">Write</button></div>
      </div></section>
      ${evTodayCard()}
      <div id="op-today-att"></div>
    </div><aside class="td-side">
      <section class="dl-card">${dlHead('read','Yesterday at a glance',E(opDL(y)))}<div class="td-pad"><div class="op-ks">${opYTiles(y)}</div></div></section>
      <section class="dl-card">${dlHead('hours','Changeovers',due.length?due.length+' due today':'nothing due today',`<button type="button" class="dl-btn" onclick="opGo('co')">Open ›</button>`)}<div class="td-pad">
        ${due.length?due.sort((a,b)=>b.d.late-a.d.late).map(coRow).join(''):'<div class="op-ok">✓ No changeover due today.</div>'}
        ${doneToday.length?`<div class="op-sub">Done today</div>${doneToday.map(({g,c})=>`<div class="op-done">✓ <b>${E(g.name)}</b> — ${(c.stopped||[]).length?E((c.stopped||[]).map(opShort).join(', '))+' → '+E((c.started||[]).map(opShort).join(', ')):'checked — no change'} <small>${E(new Date(c.done_at).toLocaleTimeString('en-GB',{hour:'2-digit',minute:'2-digit'}))} · ${E(c.done_by||'')}${c.outside_hours?' · <span class="op-warn-t">outside working hours</span>':''}</small></div>`).join('')}`:''}
        ${upcoming.length?`<div class="op-sub">Coming up</div>${upcoming.map(({g,d})=>`<div class="op-up"><span>${E(opDL(d.due))}</span>${E(g.name)}</div>`).join('')}`:''}</div></section>
      <div id="op-today-is" style="display:none"></div>
    </aside></div>`;
  opTodayIssues();opTodayMore(t);
}
// Today: is my daily report in, and what needs attention elsewhere (punch list, CR cases)
async function opTodayMore(t){
  try{const rs=await fetchReportsByDate(t);const me=currentUser?.username;const mine=(rs||[]).filter(r=>r.submitted_by_username===me);const el=opEl('op-st-dr');
    if(el){const ok=mine.length>0;el.className='op-step'+(ok?' ok':'');el.querySelector('.op-sn').textContent=ok?'✓':'4';el.querySelector('small').textContent=ok?`Submitted${mine[0].report_no?' · '+mine[0].report_no:''} — ${(rs||[]).length} report${(rs||[]).length===1?'':'s'} today from the team`:`Not submitted yet · ${(rs||[]).length} report${(rs||[]).length===1?'':'s'} from the team today`;el.querySelector('.op-pb i').style.width=ok?'100%':'0%';const b=el.querySelector('button');b.textContent=ok?'View':'Write';b.className='btn sm'+(ok?'':' primary');if(ok)el.onclick=()=>switchTab('dailyreport-register');}}catch(e){}
  const box=opEl('op-today-att');if(!box||isViewer())return;const rows=[];
  if(isAdmin()){let lb='';try{lb=localStorage.getItem('qas2_last_full_backup')||'';}catch(e){}const age=lb?opDays(lb,t):null;
    if(age==null||age>=7)rows.push(`<div class="op-todo" onclick="navPick('users','sm-panel')"><b>Data export — ${age==null?'none from this computer yet':'last one '+age+' days ago'}</b><span>Download a copy of all data, photos and files every week — nothing is changed</span><i>→</i></div>`);}
  try{const tk=await fetchAllTickets();const op=(tk||[]).filter(x=>x.status==='OPEN');const a=op.filter(x=>x.priority==='A');
    if(op.length)rows.push(`<div class="op-todo ${a.length?'':'ok'}" onclick="switchTab('register')"><b>Punch list — ${op.length} open</b><span>${a.length?`<b class="pri-A">${a.length} category A</b> · `:''}tap to open the register</span><i>→</i></div>`);}catch(e){}
  if(isSupervisor()){try{const cr=(await sbFetch('qas2_mr_cr_cases?select=cr_no,status&status=neq.Closed'))||[];const n=cr.filter(c=>c.status!=='Removed').length;
    if(n)rows.push(`<div class="op-todo ok" onclick="switchTab('monthly');setTimeout(()=>{try{mrGo('cr')}catch(e){}},300)"><b>CR cases — ${n} open</b><span>waiting for a reply from the owner / EPC</span><i>→</i></div>`);}catch(e){}}
  if(!rows.length)return;box.className='dl-card';box.innerHTML=dlHead('issues','Also needs attention','')+`<div class="td-pad">${rows.join('')}</div>`;}
async function opTodayIssues(){await isLoad();const b=opEl('op-today-is');if(!b||isErr)return;const L=isList.filter(i=>i.status!=='Resolved');if(!L.length){b.style.display='none';return;}
  b.style.display='';b.className='dl-card';b.innerHTML=dlHead('issues','Major issues',L.length+' open',`<button type="button" class="dl-btn" onclick="opGo('issues')">All ›</button>`)+`<div class="td-pad">${L.slice(0,5).map(i=>{const ld=isDays(i.last_update_at);const st=ld!=null&&ld>=IS_STALE;return `<div class="op-todo ${st?'':'ok'}" onclick="isOpen(${i.id})"><b>${escapeHtml(i.title)}</b><span>${escapeHtml(i.status)}${st?' · no update for '+ld+' days':''}</span><i>→</i></div>`;}).join('')}</div>`;}
// older lines that the Daily Log replaced: left out once the replacement line exists (their readings stay saved)
function opDg(m){return m.kind==='diesel'&&m.unit==='m'?3:m.unit==='barg'||m.unit==='m'?2:m.unit==='mm'?0:1;}
const OP_LEGACY={'FG-PLANT':'FG-PRESS','FG-GT11':'FG-PRESS','FG-GT12':'FG-PRESS','FG-GT13':'FG-PRESS','PW':'FSW','DO-PLANT':'DOT-1','FSWT':'FSWT-A'};
function opShown(list){const has=new Set((list||[]).filter(m=>m.active!==false).map(m=>m.code));return (list||[]).filter(m=>m.active!==false&&!(OP_LEGACY[m.code]&&has.has(OP_LEGACY[m.code])));}
function opYTiles(y){const act=opShown(opMeters);const t=(v,u,l)=>v==null?`<div class="op-k na"><b>—</b><small>${escapeHtml(l)}</small></div>`:`<div class="op-k"><b>${opFmt(v,u==='%'?2:0)}</b><span>${escapeHtml(u)}</span><small>${escapeHtml(l)}</small></div>`;
  const g=dpcGross(opRd,act,y);const nm=act.find(m=>m.code===DPC_NET);const nc=nm&&opMDay(opRd,nm,y);const n=nc&&nc.v!=null?nc.v:null;
  let used=null;act.filter(m=>m.kind==='diesel').forEach(m=>{const u=opUsed(opMDay(opRd,m,y));if(u!=null)used=(used||0)+u;});
  const L=[t(g,'MWh','Gross generation')];if(nm)L.push(t(n,'MWh','Net export'),t(g>0&&n!=null?(g-n)*100/g:null,'%','Auxiliary'));
  if(act.some(m=>m.kind==='diesel'))L.push(t(used,act.find(m=>m.kind==='diesel').unit||'mm','Diesel consumption'));
  act.filter(m=>m.kind==='water'||(m.kind==='h2'&&m.mode!=='level')).forEach(m=>{const c=opMDay(opRd,m,y);L.push(t(c&&c.v!=null&&c.v>=0?c.v:null,m.unit||'',m.name));});
  return L.join('');}
// ── RUNNING HOURS
let opHFilter={q:'',sys:''};
function opRenderHours(){
  const d=opDate,ro=!opCanEnter();const month=d.slice(0,7);const E=escapeHtml;const today=opToday();const y=opAdd(d,-1);
  const sysList=[...new Set(opEq.map(e=>e.system||e.grp||'Other'))];
  const q=opHFilter.q.toLowerCase();
  const list=opEq.filter(e=>e.track!==false&&(!opHFilter.sys||(e.system||e.grp||'Other')===opHFilter.sys)&&(!q||[e.code,e.name,e.kks,e.system].join(' ').toLowerCase().includes(q)));
  const groups={};list.forEach(e=>{const k=e.system||e.grp||'Other';(groups[k]=groups[k]||[]).push(e);});
  const sup=opCanSetup();
  const row=e=>{const prev=opLastBefore(e.code,d,false);const cur=opReadingOn(e.code,d);const mh=opMonthHours(e.code,month);const nr=opIsNR(e.code);
    const chip=sup?`<button type="button" class="op-nrc ${nr?'off':'on'}" onclick="opSetNR('${E(e.code)}',${!nr},this)" title="${nr?'Not in operation yet — no hours counted. Click when it starts running.':'In operation — click if it has not run yet'}">${nr?'Not in operation':'In operation'}</button>`:(nr?'<span class="op-nrc off">Not in operation</span>':'');
    const nm=`<td class="dl-nm"><b>${E(e.name||e.code)}</b>${chip}<small>${E(e.code)}${e.kks?' · '+E(e.kks):''}</small></td>`;
    if(nr)return `<tr data-code="${E(e.code)}" class="dl-nr">${nm}<td colspan="4" class="dl-y" style="text-align:left">Not in operation yet — no counter needed, no hours counted.</td></tr>`;
    return `<tr data-code="${E(e.code)}">${nm}<td class="dl-y">${prev?opFmt(opNum(prev.hours))+(prev.reading_date!==y?`<small>${E(opDL(prev.reading_date))}</small>`:''):'—'}</td>
      <td class="dl-in">${ro?`<span class="dl-val">${cur!=null?opFmt(cur):'—'}</span>`:`<input class="op-in dl-n" inputmode="decimal" enterkeyhint="next" data-code="${E(e.code)}" value="${cur!=null?cur:''}" placeholder="—" aria-label="${E(e.code)} counter">`}</td>
      <td class="dl-c op-dh">${opHrsCell(e.code,cur,prev,d)}</td><td class="dl-mh">${mh!=null?opFmt(mh):'—'}</td></tr>`;};
  const tot=list.filter(e=>!opIsNR(e.code)).length,done=list.filter(e=>!opIsNR(e.code)&&opReadingOn(e.code,d)!=null).length;
  opEl('op-body').innerHTML=`<div class="dl-bar" id="op-savebar"><h1>Running hours</h1>
      <div class="dl-dn"><button type="button" onclick="opSetDate(opAdd(opDate,-1))" aria-label="Previous day">‹</button><label class="dl-d">${dlSvg('cal',15)}<input type="date" value="${d}" max="${today}" onchange="opSetDate(this.value)" aria-label="Date"></label><button type="button" onclick="opSetDate(opAdd(opDate,1))" aria-label="Next day"${d>=today?' disabled':''}>›</button>${d!==today?`<button type="button" class="dl-today" onclick="opSetDate(opToday())">Today</button>`:''}</div>
      <div class="dl-pr"><div class="dl-pt2"><i id="dl-pbar" style="width:${tot?Math.round(done*100/tot):0}%"${tot&&done===tot?' class="ok"':''}></i></div><span id="op-prog"><b>${done}</b> of ${tot} counters</span></div>
      ${ro?'':'<span class="st">All saved</span><button class="btn primary dl-save" type="button" onclick="opSaveHours(this)">Save counters</button>'}</div>
    <div class="dl-flt"><select onchange="opHFilter.sys=this.value;opRenderHours()" aria-label="System"><option value="">All systems</option>${sysList.map(s=>`<option${opHFilter.sys===s?' selected':''}>${E(s)}</option>`).join('')}</select>
      <input type="search" id="dl-q" placeholder="Search equipment / KKS…" value="${E(opHFilter.q)}" oninput="opHFilter.q=this.value;clearTimeout(window._opq);window._opq=setTimeout(()=>{opRenderHours();const s=document.getElementById('dl-q');if(s){s.focus();s.setSelectionRange(s.value.length,s.value.length);}},250)">
      <span class="dl-sub">Type the counter exactly as shown in the DCS — the hours for the day and the month are worked out for you.</span></div>
    ${Object.entries(groups).map(([k,es])=>`<section class="dl-card">${dlHead('hours',E(k),es.length+' item'+(es.length>1?'s':''))}<div class="dl-tw"><table class="dl-t dl-hrs"><thead><tr><th>Equipment</th><th>Previous counter</th><th>Counter on ${E(opDL(d))}</th><th>Hours</th><th>${E(mrMonthLabel(month))}</th></tr></thead><tbody>${es.map(row).join('')}</tbody></table></div></section>`).join('')||'<section class="dl-card"><div class="td-pad mr-note">No equipment matches.</div></section>'}`;
  const B=opEl('op-body');
  B.querySelectorAll('input.op-in').forEach(i=>i.addEventListener('input',()=>{opDirty=true;i.classList.add('chg');const code=i.dataset.code;const tr=i.closest('tr');const v=opNum(i.value);
    const h=opHrsCell(code,v,opLastBefore(code,opDate,false),opDate);tr.querySelector('.op-dh').innerHTML=h;i.classList.toggle('w',/op-bad/.test(h));const sb=opEl('op-savebar');if(sb){sb.classList.add('dirty');sb.querySelector('.st').textContent='Unsaved counters';}}));
  B.querySelectorAll('input.op-in').forEach(i=>i.addEventListener('keydown',ev=>{if(ev.key!=='Enter')return;ev.preventDefault();const L=[...B.querySelectorAll('input.op-in')];const n=L[L.indexOf(i)+1];if(n){n.focus();n.select();}else i.blur();}));
}
function opHrsCell(code,cur,prev,d){if(cur==null||!prev)return '—';const dh=cur-opNum(prev.hours);const days=Math.max(1,opDays(prev.reading_date,d));
  if(dh<0)return `<span class="op-bad" title="Lower than the previous counter">${opFmt(dh)} ⚠</span>`;
  if(dh>24*days+0.05)return `<span class="op-bad" title="More than 24 h per day — check the counter">${opFmt(dh)} ⚠</span>`;
  return opFmt(dh)+(days>1?`<small>${days} days</small>`:'');}
function opSetDate(v){if(!v)return;if(opDirty&&!confirm('You have unsaved readings. Change the date anyway?')){return opDraw();}opDate=v;opDraw();}
async function opSaveHours(btn){
  const d=opDate;const rows=[];let warn=0;
  document.querySelectorAll('#op-body input.op-in').forEach(i=>{const v=opNum(i.value);const code=i.dataset.code;const old=opReadingOn(code,d);if(v==null||v===old)return;
    const p=opLastBefore(code,d,false);if(p&&(v<opNum(p.hours)||v-opNum(p.hours)>24*Math.max(1,opDays(p.reading_date,d))+0.05))warn++;
    rows.push({equip_code:code,reading_date:d,hours:v,source:'daily',updated_by:currentUser?.name||'',updated_at:new Date().toISOString()});});
  if(!rows.length){showToast('Nothing new to save');return;}
  if(warn&&!confirm(`${warn} counter(s) look wrong (lower than before, or more than 24 h a day). Save anyway?`))return;
  if(btn){btn.disabled=true;btn.textContent='Saving…';}
  try{await sbUpsert('qas2_op_hours',rows,'equip_code,reading_date');rows.forEach(r=>{const i=opHrs.findIndex(h=>h.equip_code===r.equip_code&&h.reading_date===r.reading_date);if(i>=0)opHrs[i]=r;else opHrs.push(r);});
    opHrs.sort((a,b)=>a.reading_date.localeCompare(b.reading_date));await opFeedMonthly(d);opDirty=false;showToast(rows.length+' counter(s) saved ✓');opDraw();}
  catch(e){showToast('Save failed: '+e.message,'error');if(btn){btn.disabled=false;btn.textContent='Save counters';}}
}
// keep the monthly report in step: hours per day for equipment shown in the report, and the plant fuel-gas consumption
async function opFeedMonthly(d){
  try{const cur=(await sbFetch('qas2_mr_ops_daily?report_date=eq.'+d+'&select=*')||[])[0]||{report_date:d,power:{},counters:{}};
    const counters=Object.assign({},cur.counters||{});let ch=false;
    opEq.filter(e=>e.in_report!==false&&!opIsNR(e.code)).forEach(e=>{const x=opHoursOnDay(e.code,d);if(x&&x.h>=0&&x.h<=24*x.days+0.05){const o=Object.assign({},counters[e.code]||{});if(o.h!==Math.round(x.h*10)/10||(o.dd||1)!==x.days){o.h=Math.round(x.h*10)/10;if(x.days>1)o.dd=x.days;else delete o.dd;counters[e.code]=o;ch=true;}}});
    let fgc=cur.fg_consumption;const fgm=opMeters.find(m=>m.code==='FG-CONS'&&m.active!==false)||opMeters.find(m=>m.code==='FG-PLANT');if(fgm){const c=opMCons(fgm,d);if(c&&c.v>=0&&c.days===1&&opNum(fgc)!==c.v){fgc=c.v;ch=true;}}
    const fgx={};[['FG-PRESS','fg_pressure'],['FG-FLOW','fg_flow']].forEach(([code,col])=>{const v=opMReading(code,d);if(v!=null&&opNum(cur[col])!==v){fgx[col]=v;ch=true;}});
    const power=Object.assign({},cur.power||{});opMeters.filter(m=>DPC_PKEY[m.code]&&m.active!==false).forEach(m=>{const c=opMCons(m,d);if(c&&c.v>=0&&c.days===1){const v=Math.round(c.v*100)/100;if(power[DPC_PKEY[m.code]]!==v){power[DPC_PKEY[m.code]]=v;ch=true;}}});
    if(ch)await sbUpsert('qas2_mr_ops_daily',[{report_date:d,counters,fg_consumption:fgc,...fgx,power,updated_by:currentUser?.name||'',updated_at:new Date().toISOString()}],'report_date');
  }catch(e){console.warn('monthly feed',e.message);}
}
