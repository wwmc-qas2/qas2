// ═════════ DAILY REPORT UPGRADE ═════════
const DRA_STATUS=['Completed','In progress','On hold','Planned'];
let draRows=[],drHasItems=null,drDraftTimer=null,drSysList=null;
function drUserKey(){return 'qas2_dr_draft_'+(currentUser?.username||'anon');}
function drToday(){const d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');}
function drAddDays(s,n){const d=new Date(s+'T00:00:00');d.setDate(d.getDate()+n);return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');}
// ── activity rows ──
function draRender(){
  const box=document.getElementById('dra-rows');if(!box)return;
  if(!draRows.length)draRows.push({sys:'',act:'',st:'Completed',kks:''});
  box.innerHTML=`<div class="dra-head" aria-hidden="true"><span>System</span><span>Activity</span><span>Status</span><span>KKS (optional)</span><span></span></div>`+draRows.map((r,i)=>`
    <div class="dra-row" data-i="${i}">
      <input class="dra-sys" list="dra-systems" value="${escapeHtml(r.sys)}" placeholder="e.g. Fuel Gas System" aria-label="System for activity ${i+1}">
      <textarea class="dra-act" rows="1" placeholder="What was done? e.g. Loop check on PT-101 to PT-108, all OK" aria-label="Activity ${i+1}">${escapeHtml(r.act)}</textarea>
      <select class="dra-st dra-st-${DRA_STATUS.indexOf(r.st)}" aria-label="Status of activity ${i+1}">${DRA_STATUS.map(s=>`<option ${s===r.st?'selected':''}>${s}</option>`).join('')}</select>
      <input class="dra-kks" value="${escapeHtml(r.kks)}" placeholder="10EKH10AP001" aria-label="KKS for activity ${i+1}">
      <button class="dra-del" type="button" onclick="draRemove(${i})" aria-label="Remove activity ${i+1}" title="Remove">✕</button>
    </div>`).join('');
  box.querySelectorAll('.dra-act').forEach(draAutoGrow);
}
function draAutoGrow(t){t.style.height='auto';t.style.height=Math.min(160,t.scrollHeight+2)+'px';}
function draSync(){
  document.querySelectorAll('#dra-rows .dra-row').forEach(el=>{const i=+el.dataset.i;if(!draRows[i])return;
    draRows[i]={sys:el.querySelector('.dra-sys').value,act:el.querySelector('.dra-act').value,st:el.querySelector('.dra-st').value,kks:el.querySelector('.dra-kks').value};
    el.querySelector('.dra-st').className='dra-st dra-st-'+DRA_STATUS.indexOf(draRows[i].st);});
}
function draAddRow(r){draSync();draRows.push(r||{sys:draRows.length?draRows[draRows.length-1].sys:'',act:'',st:'Completed',kks:''});draRender();const a=[...document.querySelectorAll('#dra-rows .dra-act')].pop();if(a&&!r)a.focus();drSaveDraft();}
function draRemove(i){draSync();draRows.splice(i,1);draRender();drSaveDraft();}
function draItems(){draSync();return draRows.map(r=>({sys:r.sys.trim(),act:r.act.trim(),st:r.st,kks:r.kks.trim()})).filter(r=>r.act||r.sys);}
function draText(items){return items.map(r=>'• '+(r.sys?r.sys+' — ':'')+r.act+' ['+r.st+']'+(r.kks?' ('+r.kks+')':'')).join('\n');}
async function draFillSystems(){
  const dl=document.getElementById('dra-systems');if(!dl)return;
  if(!drSysList){
    const set=new Set();
    try{(omNodes&&omNodes.length?omNodes:(await sbFetch('qas2_om_nodes?select=name,node_type&node_type=neq.area&limit=2000')||[])).forEach(n=>{if(n.node_type!=='area')set.add(n.name);});}catch(e){}
    try{(ticketsCache||[]).forEach(t=>t.system_name&&set.add(String(t.system_name).trim()));}catch(e){}
    drSysList=[...set].filter(Boolean).sort((a,b)=>a.localeCompare(b));
  }
  dl.innerHTML=drSysList.map(s=>`<option value="${escapeHtml(s)}"></option>`).join('');
}
// ── draft ──
function drCollect(){return {date:document.getElementById('dr-date')?.value,system:document.getElementById('dr-system')?.value,rows:(draSync(),draRows),notes:document.getElementById('dr-activities')?.value,ach:document.getElementById('dr-achievements')?.value,issues:document.getElementById('dr-issues')?.value,plans:document.getElementById('dr-plans')?.value,savedAt:Date.now()};}
function drIsEmpty(d){return !d||(!d.system&&!d.notes&&!d.ach&&!d.issues&&!d.plans&&!(d.rows||[]).some(r=>r.act||r.sys));}
function drSaveDraft(){clearTimeout(drDraftTimer);drDraftTimer=setTimeout(()=>{const d=drCollect();try{if(drIsEmpty(d))localStorage.removeItem(drUserKey());else localStorage.setItem(drUserKey(),JSON.stringify(d));}catch(e){}
  const s=document.getElementById('dr-draft-state');if(s)s.textContent=drIsEmpty(d)?'':'Draft saved '+new Date().toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'});},400);}
function drClearDraft(){try{localStorage.removeItem(drUserKey());}catch(e){}const s=document.getElementById('dr-draft-state');if(s)s.textContent='';}
function drInitForm(){
  const di=document.getElementById('dr-date');
  if(di){di.readOnly=false;di.max=drToday();if(!isAdmin())di.min=drAddDays(drToday(),-7);di.onchange=drDateChanged;}
  let d=null;try{d=JSON.parse(localStorage.getItem(drUserKey())||'null');}catch(e){}
  const formEmpty=!draRows.some(r=>r.act||r.sys)&&!document.getElementById('dr-activities').value&&!document.getElementById('dr-achievements').value;
  if(d&&!drIsEmpty(d)&&formEmpty){
    if(d.date&&d.date<=drToday())di.value=d.date;
    const set=(id,v)=>{const e=document.getElementById(id);if(e&&v!=null)e.value=v;};
    set('dr-system',d.system);set('dr-activities',d.notes);set('dr-achievements',d.ach);set('dr-issues',d.issues);set('dr-plans',d.plans);
    draRows=(d.rows||[]).map(r=>({sys:r.sys||'',act:r.act||'',st:DRA_STATUS.includes(r.st)?r.st:'Completed',kks:r.kks||''}));
    const s=document.getElementById('dr-draft-state');if(s)s.textContent='Draft restored from '+new Date(d.savedAt).toLocaleString([], {day:'2-digit',month:'short',hour:'2-digit',minute:'2-digit'});
    drDateChanged();
  }
  draRender();draFillSystems();drpPreview();
}
async function drDateChanged(){
  const di=document.getElementById('dr-date');if(!di||!di.value)return;
  if(di.value>drToday())di.value=drToday();
  const d=new Date(di.value+'T00:00:00');
  const disp=document.getElementById('dr-date-display');if(disp)disp.textContent=d.toLocaleDateString('en-GB',{day:'2-digit',month:'long',year:'numeric'})+(di.value!==drToday()?' (late report)':'');
  peekNextCounter('DAR_GLOBAL','qas2_daily_reports','report_no',true).then(next=>{document.getElementById('dr-rep-no').value=formatDailyReportRef(next,d);}).catch(()=>{});
  drpPreview();
  drSaveDraft();
}
// plain report English for one activity: no diary words, standard unit names and units, one clean sentence style
function drPolish(t){let x=String(t||'').replace(/\s+/g,' ').trim();if(!x)return x;
  for(let i=0;i<4;i++)x=x.replace(/^(today|yesterday|tonight|this (morning|afternoon|evening))('s)?\s*,?\s*/i,'').replace(/^(we|i|the team|team|our team)\s+(have\s+|has\s+)?/i,'').replace(/^(was|were|is|are|been)\s+/i,'').replace(/^(involved|engaged)\s+(in\s+)?/i,'')
    .replace(/^(attend(ed|ing|s)?|witness(ed|ing)?|participat(ed|ing)\s+in|carr(ied|ying)\s+out|perform(ed|ing|s)?|conduct(ed|ing)?|follow(ed|ing)\s+up(\s+on)?|did|done)\s+(on\s+|with\s+|in\s+)?(the\s+)?/i,'');
  x=x.replace(/\.{2,}|…/g,'.').replace(/\s+([,.;:])/g,'$1').replace(/([,;:])(?=\S)/g,'$1 ').replace(/\(\s+/g,'(').replace(/\s+\)/g,')');
  x=x.replace(/\b(gtg?|stg?|hrsg|bsdg|edg)\s*[-#]?\s*(\d{1,2})\b/gi,(m,a,b)=>a.toUpperCase()+b).replace(/\bgas\s*turbine\s*(?:no\.?\s*|#\s*)?(\d{1,2})\b/gi,'GT$1').replace(/\bsteam\s*turbine\s*(?:no\.?\s*|#\s*)?(\d{1,2})\b/gi,'ST$1')
    .replace(/\b(\d+(?:\.\d+)?)\s*(kv|mw|mva|mvar|bar|barg|mbar|mm|rpm|hz)\b/gi,(m,n,u)=>n+' '+({kv:'kV',mw:'MW',mva:'MVA',mvar:'Mvar',bar:'bar',barg:'barg',mbar:'mbar',mm:'mm',rpm:'rpm',hz:'Hz'}[u.toLowerCase()]))
    .replace(/\b(spv|epc|dcs|lv|mv|hv|ups|vfd|hpu|loto|ptw|sat|fat|hsbt|gsut|uat|n2|h2)\b/gi,m=>m.toUpperCase().replace('N2','N₂').replace('H2','H₂'))
    .replace(/\bswitch\s+gear\b/gi,'switchgear').replace(/\bnumber\s+(one|two|three|four|five)\b/gi,(m,n)=>'No. '+{one:1,two:2,three:3,four:4,five:5}[n.toLowerCase()]).replace(/\bi\b/g,'I');
  x=x.charAt(0).toUpperCase()+x.slice(1);if(!/[.!?)]$/.test(x))x+='.';return x;}
let drPolishUndo=null;
function drPolishAll(){draSync();const before=JSON.parse(JSON.stringify(draRows));let n=0;draRows.forEach(r=>{const p=drPolish(r.act);if(p&&p!==r.act){r.act=p;n++;}});
  if(!n){showToast('The wording already looks clean ✓');return;}drPolishUndo=before;draRender();drSaveDraft();
  showToast(`${n} activit${n>1?'ies':'y'} tidied — press Undo to go back`,'success');const b=document.getElementById('dr-polish');if(b)b.textContent='↶ Undo polish';}
function drPolishRevert(){if(!drPolishUndo)return;draRows=drPolishUndo;drPolishUndo=null;draRender();drSaveDraft();showToast('Wording restored');const b=document.getElementById('dr-polish');if(b)b.textContent='✎ Polish wording';}
async function drFromYesterday(){
  const date=document.getElementById('dr-date')?.value||drToday();
  try{
    const u=encodeURIComponent(currentUser?.username||'');
    let rows;
    const q=f=>sbFetch(`qas2_daily_reports?submitted_by_username=eq.${u}&report_date=lt.${date}&select=report_date,next_plan,content,system_worked${f}&order=report_date.desc,created_at.desc&limit=1`);
    try{rows=await q(drHasItems===false?'':',items');}catch(e){rows=await q('');}
    const r=(rows||[])[0];if(!r){showToast('No earlier report of yours was found.','error');return;}
    const add=[];
    (drShowItems(r)||[]).filter(x=>x.act&&!/complet|done/i.test(x.st||'')).forEach(x=>add.push({sys:x.sys||'',act:x.act||'',st:DRA_STATUS.includes(x.st)?x.st:'In progress',kks:x.kks||''}));
    const plan=String(r.next_plan||'');
    if(plan&&!/^continue commissioning activities$/i.test(plan.trim()))plan.split(/\n|;|•|(?:^|\s)\d+[.)]\s/).map(s=>s.replace(/^[-*\s]+/,'').trim()).filter(s=>s.length>2).forEach(s=>add.push({sys:(r.system_worked&&!/,/.test(r.system_worked)&&r.system_worked!=='General')?r.system_worked:'',act:s,st:'In progress',kks:''}));
    {const seen=new Set();for(let i=add.length-1;i>=0;i--){const k=(add[i].sys+'|'+add[i].act).toLowerCase().replace(/\W+/g,'');if(seen.has(k)||draRows.some(x=>(x.sys+'|'+x.act).toLowerCase().replace(/\W+/g,'')===k))add.splice(i,1);else seen.add(k);}}
    if(!add.length){showToast('Nothing to carry over from your last report ('+r.report_date+') — everything was completed.','error');return;}
    draSync();draRows=draRows.filter(x=>x.act||x.sys).concat(add);draRender();drSaveDraft();
    showToast(add.length+' unfinished item(s) carried over from '+r.report_date+' — update their status.','success');
  }catch(e){showToast('Could not load your last report: '+e.message,'error');}
}
async function drPost(drData){
  try{return await sbFetch('qas2_daily_reports','POST',drData);}
  catch(e){
    if(drData.items&&/items/i.test(e.message)){const d={...drData};delete d.items;drHasItems=false;const r=await sbFetch('qas2_daily_reports','POST',d);showToast('Saved. To keep the activity list as a table, run qas2_daily_report_upgrade.sql in Supabase.','error');return r;}
    throw e;
  }
}
document.addEventListener('input',e=>{if(e.target.closest&&e.target.closest('#dr-entry-pane')){if(e.target.classList.contains('dra-act'))draAutoGrow(e.target);drSaveDraft();}});
document.addEventListener('change',e=>{if(e.target.closest&&e.target.closest('#dra-rows')){draSync();drSaveDraft();}});
document.addEventListener('keydown',e=>{if(e.key==='Enter'&&(e.ctrlKey||e.metaKey)&&e.target.classList&&e.target.classList.contains('dra-act')){e.preventDefault();draAddRow();}});

// ── register: filters, summary, tracker ──
function drSplitSystems(r){const s=new Set();(Array.isArray(r.items)?r.items:[]).forEach(x=>x.sys&&s.add(x.sys.trim()));if(!s.size)String(r.system_worked||'').split(/[,;/]+/).map(x=>x.trim()).filter(x=>x&&x!=='General').forEach(x=>s.add(x));return [...s];}
function drFillRegFilters(reports){
  const ps=document.getElementById('dr-person'),ss=document.getElementById('dr-sysf');if(!ps||!ss)return;
  const pc=ps.value,sc=ss.value;
  const people=[...new Set(reports.map(r=>r.prepared_by||r.submitted_by_username).filter(Boolean))].sort();
  ps.innerHTML='<option value="">Everyone</option>'+people.map(p=>`<option ${p===pc?'selected':''}>${escapeHtml(p)}</option>`).join('');
  const sys=[...new Set(reports.flatMap(drSplitSystems))].sort((a,b)=>a.localeCompare(b));
  ss.innerHTML='<option value="">All systems</option>'+sys.map(s=>`<option ${s===sc?'selected':''}>${escapeHtml(s)}</option>`).join('');
}
function drApplyExtraFilters(reports){
  const p=document.getElementById('dr-person')?.value||'',s=document.getElementById('dr-sysf')?.value||'',f=document.getElementById('dr-from')?.value||'',t=document.getElementById('dr-to')?.value||'';
  return reports.filter(r=>(!p||(r.prepared_by||r.submitted_by_username)===p)&&(!s||drSplitSystems(r).includes(s))&&(!f||(r.report_date||'')>=f)&&(!t||(r.report_date||'')<=t));
}
function drRangeChanged(){const d=document.getElementById('dr-date-filter');if(d&&(document.getElementById('dr-from').value||document.getElementById('dr-to').value))d.value='';loadTodayReports();}
function drClearFilters(){['dr-person','dr-sysf','dr-from','dr-to','dr-date-filter','dr-report-search'].forEach(i=>{const e=document.getElementById(i);if(e)e.value='';});loadTodayReports();}
function drNoIssue(s){return !s||/^(no issues?|none|nil|n\/?a|-|–)\.?$/i.test(String(s).trim());}
function drRenderSummary(reports){
  const box=document.getElementById('dr-summary');if(!box)return;
  const items=reports.flatMap(r=>drParseItems(r)||[]);
  const people=new Set(reports.map(r=>r.prepared_by||r.submitted_by_username)).size;
  const systems=new Set(reports.flatMap(drSplitSystems)).size;
  const issues=reports.filter(r=>!drNoIssue(r.issues)).length;
  const c=st=>items.filter(x=>x.st===st).length;
  const tile=(v,l,s,cls='')=>`<div class="drs-tile ${cls}"><span class="drs-v">${v}</span><span class="drs-l">${l}</span>${s?`<span class="drs-s">${s}</span>`:''}</div>`;
  box.innerHTML=tile(reports.length,'Reports',people+' people')+tile(systems,'Systems covered','')+
    (items.length?tile(c('Completed'),'Activities completed',`${c('In progress')} in progress · ${c('On hold')} on hold`,'good'):tile('–','Activities completed','shown for reports with an activity list'))+
    tile(issues,'Reports with issues',issues?'click a report to read':'none reported',issues?'bad':'')+
    `<div class="drs-tile pl" id="drs-pl"></div>`;
  drpRegisterTile(reports);
}
let drCompCache=null,drCompAt=0;
async function drRenderTracker(){
  const box=document.getElementById('dr-comp-body');if(!box)return;
  const days=[];for(let i=13;i>=0;i--)days.push(drAddDays(drToday(),-i));
  try{
    if(!drCompCache||Date.now()-drCompAt>60000){
      const [reps,users]=await Promise.all([
        sbFetch('qas2_daily_reports?report_date=gte.'+days[0]+'&select=report_date,submitted_by_username,prepared_by&limit=5000'),
        sbFetch('qas2_users?select=name,username,role').catch(()=>[])]);
      drCompCache={reps:reps||[],users:(users||[]).filter(u=>u.role!=='viewer')};drCompAt=Date.now();
    }
    const {reps,users}=drCompCache;
    const people=new Map();users.forEach(u=>people.set(u.username,u.name||u.username));
    reps.forEach(r=>{const k=r.submitted_by_username||r.prepared_by;if(k&&!people.has(k))people.set(k,r.prepared_by||k);});
    const cnt={};reps.forEach(r=>{const k=(r.submitted_by_username||r.prepared_by)+'|'+r.report_date;cnt[k]=(cnt[k]||0)+1;});
    const wk=d=>{const x=new Date(d+'T00:00:00').getDay();return x===5||x===6;};
    const rows=[...people.entries()].sort((a,b)=>a[1].localeCompare(b[1]));
    if(!rows.length){box.innerHTML='<div class="db-empty">No users yet.</div>';return;}
    const workdays=days.filter(d=>!wk(d)&&d<=drToday());
    box.innerHTML=`<div class="drc-wrap"><table class="drc"><thead><tr><th>Person</th>${days.map(d=>{const x=new Date(d+'T00:00:00');return `<th class="${wk(d)?'we':''}" title="${d}">${x.toLocaleDateString('en-GB',{weekday:'narrow'})}<br>${x.getDate()}</th>`;}).join('')}<th>Work days</th></tr></thead><tbody>${rows.map(([u,name])=>{
      const done=workdays.filter(d=>cnt[u+'|'+d]).length;
      return `<tr><th scope="row">${escapeHtml(name)}</th>${days.map(d=>{const n=cnt[u+'|'+d]||0;const cls=n?'ok':(wk(d)?'we':(d===drToday()?'today':'miss'));
        return `<td class="${cls}"><button type="button" onclick="drTrackerGo('${escapeHtml(name).replace(/'/g,'&#39;')}','${d}')" title="${escapeHtml(name)} · ${d}: ${n?n+' report(s)':'no report'}" aria-label="${escapeHtml(name)} ${d} ${n?n+' reports':'no report'}">${n?'✓':(cls==='miss'?'•':'')}</button></td>`;}).join('')}<td class="drc-pct ${done/Math.max(1,workdays.length)>=0.8?'good':'bad'}">${done}/${workdays.length}</td></tr>`;}).join('')}</tbody></table></div>
      <div class="drc-legend"><span class="ok">✓ submitted</span><span class="miss">• missing</span><span class="we">weekend (Fri–Sat)</span></div>`;
  }catch(e){box.innerHTML='<div class="db-empty">Could not load the submission tracker.</div>';}
}
function drTrackerGo(name,date){
  const d=document.getElementById('dr-date-filter');if(d)d.value=date;['dr-from','dr-to'].forEach(i=>{const e=document.getElementById(i);if(e)e.value='';});
  const p=document.getElementById('dr-person');if(p){if(![...p.options].some(o=>o.value===name))p.insertAdjacentHTML('beforeend',`<option>${escapeHtml(name)}</option>`);p.value=name;}
  loadTodayReports();document.getElementById('dr-reports-list')?.scrollIntoView({behavior:'smooth',block:'start'});
}
// "• System — activity [Status] (KKS)" text → rows. An activity may run over several lines (it continues until the
// next "•"), and an old edit could leave the status twice ("[Completed] [Completed]") — the last one counts.
function drParseText(txt){
  txt=String(txt||'').trim();if(!txt||txt==='–')return null;
  const lines=txt.split(/\n+/).map(s=>s.trim()).filter(Boolean);const blocks=[];
  const ends=/\[(Completed|In progress|On hold|Planned)\]\s*(\([^()]*\))?\s*$/;
  lines.forEach(l=>{if(/^[•\-*]\s+/.test(l)||!blocks.length||ends.test(blocks[blocks.length-1]))blocks.push(l);else blocks[blocks.length-1]+='\n'+l;});
  const ST='(Completed|In progress|On hold|Planned)';
  const out=blocks.map(bk=>{let t=bk.replace(/^[•\-*]\s*/,'');let kks='';const km=t.match(/\(([^()]*)\)\s*$/);
    let st=null;const tail=new RegExp('\\s*\\['+ST+'\\]\\s*$');
    if(km&&new RegExp('\\['+ST+'\\]\\s*\\([^()]*\\)\\s*$').test(t)){kks=km[1].trim();t=t.slice(0,km.index).trim();}
    let m;while((m=t.match(tail))){st=st||m[1];t=t.slice(0,m.index);}
    if(!st)return null;t=t.replace(new RegExp('\\s*\\['+ST+'\\]','g'),'').trim();
    const sm=t.match(/^(.{1,80}?)\s+—\s+([\s\S]+)$/);return {sys:sm?sm[1].trim():'',act:(sm?sm[2]:t).trim(),st,kks};});
  if(!out.length||!out.every(Boolean))return null;
  // the same activity saved twice (old edit) — keep the first
  const seen=new Set();return out.filter(x=>{const k=x.act.toLowerCase().replace(/\s+/g,' ');if(seen.has(k))return false;seen.add(k);return true;});
}
// rows to SHOW (cards and print): every report as the same table. Plain text without statuses becomes one row per line,
// and an activity without a system takes the system written on the report.
function drShowItems(r){let it=drParseItems(r);
  if(!it){const txt=String(r.content||'').trim();if(!txt||txt==='–')return null;it=txt.split(/\n+/).map(l=>l.replace(/^[•\-*]\s*/,'').trim()).filter(Boolean).map(act=>({sys:'',act,st:'',kks:''}));}
  const rs=String(r.system_worked||'').trim();const fb=rs&&!/^general$/i.test(rs)?rs:'';
  return it.map(x=>({...x,sys:x.sys||fb}));}
function drParseItems(r){
  if(Array.isArray(r.items)&&r.items.length)return r.items;
  return drParseText(r.content);
}
const DRI_ICON={'Completed':'✓','In progress':'↻','On hold':'‖','Planned':'◷'};
function drItemsTable(items){
  if(!Array.isArray(items)||!items.length)return '';
  return `<table class="dri"><colgroup><col style="width:17%"><col><col style="width:13%"><col style="width:12%"></colgroup><thead><tr><th>System</th><th>Activity</th><th>Status</th><th>KKS</th></tr></thead><tbody>${items.map(x=>`<tr><td>${x.sys?`<span class="dri-sys" title="System">${escapeHtml(x.sys)}</span>`:''}</td><td class="dri-act">${escapeHtml(x.act||'')}</td><td>${x.st?`<span class="dri-st dri-st-${Math.max(0,DRA_STATUS.indexOf(x.st))}"><i aria-hidden="true">${DRI_ICON[x.st]||'•'}</i>${escapeHtml(x.st)}</span>`:'<span class="dri-none">—</span>'}</td><td class="dri-kks">${x.kks?`<code>${escapeHtml(x.kks)}</code>`:''}</td></tr>`).join('')}</tbody></table>`;
}


// ═════════ DAILY REPORT × PLANT MAP TEMPLATE ═════════
// Each block stands for one or more O&M Library systems (k) and is matched by keywords (rx).
// u = unit-specific block: only lit when the unit is named (GT11, HRSG 12, ST-21…), otherwise the whole group lights up.
const PM_BLOCKS=[
 {id:'fgbc',l:'FGBC',s:'Gas booster compressors',k:['Fuel Gas Booster Compressor Station (FGBC)'],rx:/fgbc|booster comp/},
 {id:'fgcs',l:'FGCS',s:'Gas conditioning / regulating',k:['Fuel Gas Conditioning / Regulating System (FGCS)'],rx:/fgcs|fuel gas|gas condition|gas regulat|\bfg\b|water bath heater|\bwbh\b/},
 {id:'ado',l:'Fuel Oil (ADO)',s:'Backup fuel',k:['Fuel Oil System (ADO backup fuel)'],rx:/\bado\b|fuel oil/},
 {id:'gt11',g:'gt',u:'11',l:'GT11',s:'SGT6-9000HL + Gen',big:1},{id:'gt12',g:'gt',u:'12',l:'GT12',s:'SGT6-9000HL + Gen',big:1},{id:'gt13',g:'gt',u:'13',l:'GT13',s:'SGT6-9000HL + Gen',big:1},
 {id:'hr11',g:'hrsg',u:'11',l:'HRSG 11',s:'Nooter/Eriksen',big:1},{id:'hr12',g:'hrsg',u:'12',l:'HRSG 12',s:'Nooter/Eriksen',big:1},{id:'hr13',g:'hrsg',u:'13',l:'HRSG 13',s:'Nooter/Eriksen',big:1},
 {id:'st21',g:'st',u:'21',l:'ST-21',s:'SST-5000 + Gen',big:1},{id:'st22',g:'st',u:'22',l:'ST-22',s:'SST-5000 + Gen',big:1},
 {id:'prs',l:'Desuperheat / PRS',s:'',k:['Desuperheating & Pressure Reducing Stations'],rx:/desuperheat|pressure reduc|\bprs\b/},
 {id:'acc',l:'ACC',s:'Air Cooled Condenser',k:['Air Cooled Condenser (ACC)'],rx:/\bacc\b|air cooled condens/,big:1},
 {id:'gsu',l:'GSU Transformers',s:'Generator step-up',k:['Generator Step-up Transformers'],rx:/step.?up|\bgsu\b|generator transformer/},
 {id:'uat',l:'Unit Aux Transformers',s:'',k:['Unit Auxiliary Transformers'],rx:/unit aux|\buat\b/},
 {id:'grid',l:'380 kV Grid',s:'Cables · SAS · metering',k:['380 kV HV Cables','380 kV Cable Accessories','Grid Protection & SAS','Grid Telecommunication','Grid DC System','Tariff Metering / Settlement System'],rx:/380 ?kv|\bgis\b|\bgrid\b|\bsas\b|tariff|metering/},
 {id:'ehouse',l:'E-House',s:'MV / LV switchgear · VFDs',k:['E-House','MV Switchgear','MV/LV Dry-type Transformers','LV Switchgear (outside E-House)','LV Miscellaneous Panels','MV Variable Frequency Drives'],rx:/e.?house|switchgear|\bmcc\b|\bvfd\b|variable frequency|dry.type/},
 {id:'edg',l:'Emergency Diesel',s:'Generators',k:['Emergency Diesel Generators'],rx:/emergency diesel|\bedg\b|diesel gen/},
 {id:'samp',l:'Sampling',s:'Water & steam',k:['Water & Steam Sampling'],rx:/sampling/},
 {id:'chem',l:'Chemical Dosing',s:'',k:['Chemical Dosing System'],rx:/dosing/},
 {id:'bfp',l:'Feedwater Pumps',s:'BFP → HRSGs',k:['Boiler Feedwater Pumps'],rx:/feed ?water|\bbfp\b/},
 {id:'cpp',l:'Cond. Polishing',s:'',k:['Condensate Polishing Plant'],rx:/polish/},
 {id:'cep',l:'Condensate Pumps',s:'',k:['Condensate Pumps'],rx:/condensate (extraction )?pump|\bcep\b/},
 {id:'wtp',l:'Water Treatment',s:'Pre-treatment / Demin',k:['Water Treatment Plant (Pre-treatment / Demin)'],rx:/water treatment|demin|pre.?treat|reverse osmosis|raw water/},
 {id:'wpump',l:'Water Pumps',s:'Common',k:['Common Water Pumps'],rx:/common water|potable|service water/},
 {id:'ww',l:'Wastewater',s:'Sanitary & oily',k:['Sanitary & Oily Wastewater Treatment'],rx:/waste ?water|sanitary|oily water/},
 {id:'tank',l:'Tanks',s:'Shop / field-erected',k:['Shop-fabricated Metal Tanks','Field-erected Tanks'],rx:/\btanks?\b/,weak:1},
 {id:'cccw',l:'CCCW / ACW',s:'Closed cooling water',k:['Closed Cycle Cooling Water (CCCW) Pumps'],rx:/\bacw\b|cccw|closed cycle cooling|cooling water|pg[abc]\d\d/},
 {id:'ffc',l:'Fin-fan Coolers',s:'Auxiliary',k:['Auxiliary Fin-fan Coolers'],rx:/fin.?fan|\bhffc\b|\blffc\b/},
 {id:'air',l:'Compressed Air',s:'',k:['Compressed Air System'],rx:/compressed air|instrument air|service air|air compressor|\bcas\b/},
 {id:'h2',l:'Hydrogen',s:'Generation & storage',k:['Hydrogen Generation & Gas Storage'],rx:/hydrogen|\bh2\b/},
 {id:'n2',l:'Nitrogen / NH₃',s:'N₂ generator · ammonia',k:['Nitrogen Generator – Ammonia Storage Tanks'],rx:/nitrogen|\bn2\b|ammonia/},
 {id:'fire',l:'Fire Protection',s:'Alarm & fighting',k:['Fire Alarm & Fire Fighting System'],rx:/fire/},
 {id:'bld',l:'Buildings & HVAC',s:'',k:['HVAC System','Steel Structure'],rx:/hvac|building|workshop|admin|steel structure|warehouse/},
 {id:'lab',l:'Laboratories',s:'Chemical · E&I',k:['Chemical Laboratory','Electrical & I&C Laboratory'],rx:/laborator|\blab\b/},
 {id:'sec',l:'Security',s:'HCIS · CCTV · cyber',k:['HCIS Security System','CCTV & Plant Communication','Cyber Security'],rx:/security|cctv|hcis|cyber|telephone|paging/},
 {id:'lift',l:'Lifting',s:'Cranes & hoists',k:['Plant Lifting Equipment'],rx:/crane|hoist|lifting/},
 {id:'ccr',l:'CCR',s:'SPPA-T3000 · BOP DCS · O&M system',k:['Power Island Control – SPPA-T3000','BOP DCS','Plant O&M Management System','Weather Station'],rx:/\bccr\b|\bdcs\b|t3000|sppa|control room|weather station/,big:1},
 {id:'vms',l:'VMS',s:'Vibration monitoring',k:['Vibration Monitoring System (VMS)'],rx:/vibration monitoring|\bvms\b/},
 {id:'ic',l:'I&C',s:'Cabinets · field instruments',k:['I&C Cabinets','Field Instruments'],rx:/instrument|transmitter|calibrat|i&c|cabinet/,weak:1},
 {id:'dc',l:'DC / UPS',s:'Batteries · protection',k:['DC System & Batteries','UPS System & Batteries','Protection & Measuring Equipment'],rx:/\bups\b|batter|\bdc system|protection relay/},
 {id:'cab',l:'Cables',s:'Power · control',k:['MV & LV Power Cables','Control & Communication Cables'],rx:/cable/,weak:1},
 {id:'valve',l:'Valves',s:'HP/HT · safety · general',k:['HP/HT Valves','Safety Valves (BOP)','Gate & Globe Valves','Butterfly Valves','Ball Valves'],rx:/valve/,weak:1}];
const PM_GROUPS={gt:{k:['Gas Turbines GT11 / GT12 / GT13 (SGT6-9000HL)','Generators (Hydrogen-cooled)'],rx:/gas turbine|\bgt\b|\bgt\s*-?\s*1[123]\b|sgt6|\bgts\b/,urx:u=>new RegExp('\\bgt\\s*-?\\s*'+u+'\\b')},
  hrsg:{k:['HRSG ×3 (Nooter/Eriksen)'],rx:/hrsg|heat recovery/,urx:u=>new RegExp('hrsg\\s*-?\\s*#?'+u+'\\b|stack\\s*-?\\s*'+u+'\\b')},
  st:{k:['Steam Turbines ST21 / ST22 (SST-5000)'],rx:/steam turbine|\bsst\b|\bst\s*-?\s*2[12]\b/,urx:u=>new RegExp('\\bst\\s*-?\\s*'+u+'\\b')}};
const PM_KEY2BLOCK=(()=>{const m=new Map();PM_BLOCKS.forEach(b=>(b.k||[]).forEach(k=>m.set(k.toLowerCase(),[b.id])));Object.entries(PM_GROUPS).forEach(([g,G])=>G.k.forEach(k=>m.set(k.toLowerCase(),PM_BLOCKS.filter(b=>b.g===g).map(b=>b.id))));return m;})();
let pmLib=null;
async function pmLoadLib(){
  if(pmLib)return pmLib;
  let nodes=(typeof omNodes!=='undefined'&&omNodes.length)?omNodes:null;
  if(!nodes){try{nodes=await sbFetch('qas2_om_nodes?select=id,parent_id,node_type,name&limit=10000')||[];}catch(e){nodes=[];}}
  const by=new Map(nodes.map(n=>[String(n.id),n]));const nameTo=new Map();const systems=[];
  nodes.forEach(n=>{let x=n,guard=0;while(x&&x.node_type!=='system'&&x.parent_id&&guard++<20)x=by.get(String(x.parent_id));
    const sys=x&&x.node_type==='system'?x.name:null;if(sys&&n.name)nameTo.set(String(n.name).trim().toLowerCase(),sys);if(n.node_type==='system')systems.push(n.name);});
  pmLib={nameTo,systems};return pmLib;
}
// Which blocks does a piece of work belong to? sys = system field, txt = activity / KKS / notes
function pmMatch(sys,txt){
  const S=String(sys||'').toLowerCase().trim(),T=(S+' '+String(txt||'')).toLowerCase();
  const out=new Set();
  const groupHit=(g,src)=>{const G=PM_GROUPS[g];const units=PM_BLOCKS.filter(b=>b.g===g&&G.urx(b.u).test(T));(units.length?units:PM_BLOCKS.filter(b=>b.g===g)).forEach(b=>out.add(b.id));};
  // 1) the system name as kept in the O&M Library
  const libSys=pmLib&&S?(pmLib.nameTo.get(S)||null):null;
  const viaLib=libSys?PM_KEY2BLOCK.get(libSys.toLowerCase()):PM_KEY2BLOCK.get(S);
  if(viaLib){const g=PM_BLOCKS.find(b=>b.id===viaLib[0])?.g;if(g)groupHit(g);else viaLib.forEach(id=>out.add(id));return [...out];}
  // 2) keywords — system field first, then the whole text
  for(const src of [S,T]){if(!src)continue;
    Object.keys(PM_GROUPS).forEach(g=>{if(PM_GROUPS[g].rx.test(src))groupHit(g);});
    PM_BLOCKS.forEach(b=>{if(b.rx&&!b.weak&&b.rx.test(src))out.add(b.id);});
    if(out.size)return [...out];}
  PM_BLOCKS.forEach(b=>{if(b.weak&&b.rx.test(T))out.add(b.id);});
  return [...out];
}
const PM_ST={'Completed':'done','In progress':'prog','On hold':'hold','Planned':'walk'};
function pmWork(reps){
  // one entry per activity (or per report system when the report has no activity rows)
  const w=[];
  reps.forEach(r=>{const it=Array.isArray(r.items)&&r.items.length?r.items:null;
    if(it)it.forEach(x=>w.push({sys:x.sys,txt:[x.act,x.kks].join(' '),st:PM_ST[x.st]||'walk',r}));
    else{const ss=drSplitSystems(r);(ss.length?ss:['']).forEach(s=>w.push({sys:s,txt:r.content,st:/walk.?down/i.test(r.content||'')?'walk':'prog',r}));}});
  return w;
}
function pmBlockState(work,reps,tickets,to){
  const RANK={hold:4,prog:3,walk:2,done:1};const B={};const other=new Set();
  const get=id=>B[id]=B[id]||{st:'none',n:0,done:0,iss:0,pl:0};
  work.forEach(x=>{const ids=pmMatch(x.sys,x.txt);if(!ids.length){if(x.sys)other.add(x.sys);return;}
    ids.forEach(id=>{const b=get(id);b.n++;if(x.st==='done')b.done++;if((RANK[x.st]||0)>(RANK[b.st]||0))b.st=x.st;});});
  // an issue goes to the block its text names; otherwise to the blocks the same report worked on
  const weak=new Set(PM_BLOCKS.filter(b=>b.weak).map(b=>b.id));
  reps.forEach(r=>{if(drNoIssue(r.issues))return;let ids=pmMatch('',r.issues).filter(id=>!weak.has(id));
    const mine=work.filter(x=>x.r===r);
    if(!ids.length){const tags=(String(r.issues).match(/[A-Za-z0-9]+[-_]?\d[\w-]*/g)||[]).filter(t=>t.length>=4).map(t=>t.toLowerCase());
      const hit=mine.filter(x=>tags.some(t=>String(x.txt||'').toLowerCase().includes(t)));
      ids=[...new Set((hit.length?hit:mine).flatMap(x=>pmMatch(x.sys,x.txt)))];}
    ids.forEach(id=>{get(id).iss++;});});
  (tickets||[]).forEach(t=>{const r=drpRaised(t);if(!r||r>to)return;const c=drpClosed(t);if(!(t.status!=='CLOSED'||(c&&c>to)))return;
    pmMatch(t.system_name,'').forEach(id=>{if(B[id])B[id].pl++;});});
  return {B,other:[...other]};
}
function pmSVG(B){
  const C={none:['#F5F7FA','#D5DCE5','#64748B','#94A3B8'],done:['#DCFCE7','#22A55A','#14532D','#15803D'],prog:['#DBEAFE','#3B82F6','#1E3A8A','#1D4ED8'],hold:['#FEF3C7','#F59E0B','#78350F','#B45309'],walk:['#E0E7FF','#6366F1','#312E81','#4338CA']};
  const P=Object.fromEntries(PM_BLOCKS.map(b=>[b.id,b]));
  const box=(id,x,y,w,h)=>{const b=P[id],s=B[id]||{st:'none'},c=C[s.st]||C.none,on=s.st!=='none';
    return `<g><title>${escapeHtml(b.l)}</title><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="7" fill="${c[0]}" stroke="${c[1]}" stroke-width="${on?2:1}"/>
    <text x="${x+w/2}" y="${y+h/2+(b.s?-2:4)}" text-anchor="middle" font-size="${b.big?15:11.5}" font-weight="${on||b.big?700:600}" fill="${c[2]}">${escapeHtml(b.l)}</text>
    ${b.s?`<text x="${x+w/2}" y="${y+h/2+12}" text-anchor="middle" font-size="9" fill="${c[3]}">${escapeHtml(b.s)}</text>`:''}
    ${s.n?`<circle cx="${x+w-3}" cy="${y+3}" r="10" fill="${c[1]}"/><text x="${x+w-3}" y="${y+7}" text-anchor="middle" font-size="10.5" font-weight="800" fill="#fff">${s.n}</text>`:''}
    ${s.iss?`<circle cx="${x+3}" cy="${y+3}" r="9" fill="#DC2626"/><text x="${x+3}" y="${y+7.5}" text-anchor="middle" font-size="12" font-weight="800" fill="#fff">!</text>`:''}</g>`;};
  const mk=c=>`<marker id="pa${c.slice(1)}" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto"><path d="M0 0L10 5L0 10z" fill="${c}"/></marker>`;
  const ln=(d,col,dash)=>`<path d="${d}" fill="none" stroke="${col}" stroke-width="2.2"${dash?' stroke-dasharray="5 4"':''} marker-end="url(#pa${col.slice(1)})"/>`;
  const pl=(d,col,dash)=>`<path d="${d}" fill="none" stroke="${col}" stroke-width="2.2"${dash?' stroke-dasharray="5 4"':''}/>`;
  const lab=(x,y,t)=>`<text x="${x}" y="${y}" font-size="9.5" font-weight="700" fill="#94A3B8" letter-spacing="1.4">${t}</text>`;
  const GAS='#F59E0B',EXH='#94A3B8',STM='#EF4444',WTR='#3B82F6',PWR='#334155',Y=[40,140,240];
  let s=`<svg viewBox="0 0 1000 612" role="img" aria-label="Plant schematic showing where work happened"><defs>${[GAS,EXH,STM,WTR,PWR].map(mk).join('')}</defs>`;
  s+=lab(20,24,'FUEL')+lab(180,24,'GAS TURBINES')+lab(330,24,'HRSGs')+lab(545,24,'STEAM TURBINES')+lab(700,24,'CONDENSER')+lab(840,24,'ELECTRICAL &amp; GRID');
  s+=ln('M85 90 V108',GAS)+ln('M150 135 H165 V70 H178',GAS)+pl('M165 135 V270',GAS)+ln('M165 170 H178',GAS)+ln('M165 270 H178',GAS)+pl('M150 205 H165',GAS,1);
  Y.forEach(y=>{s+=ln(`M300 ${y+30} H328`,EXH)+pl(`M470 ${y+44} H520`,STM);});
  s+=pl('M520 84 V284',STM)+ln('M520 95 H543',STM)+ln('M520 235 H543',STM)+ln('M665 95 H698',STM)+ln('M665 235 H698',STM);
  s+=ln('M755 290 V328',WTR)+ln('M700 355 H667',WTR)+ln('M545 355 H472',WTR)+ln('M400 330 V302',WTR)+ln('M300 355 H328',WTR,1)+ln('M910 86 V98',PWR)+ln('M910 146 V158',PWR);
  s+=box('fgbc',20,40,130,50)+box('fgcs',20,110,130,50)+box('ado',20,180,130,50);
  ['11','12','13'].forEach((u,i)=>{const y=Y[i];s+=box('gt'+u,180,y,120,60)+box('hr'+u,330,y,140,60)+`<rect x="478" y="${y-6}" width="16" height="72" rx="3" fill="#EEF1F5" stroke="#CBD5E1"/><text x="486" y="${y+76}" text-anchor="middle" font-size="8.5" fill="#94A3B8">Stack</text>`;});
  s+=box('st21',545,60,120,70)+box('prs',545,145,120,40)+box('st22',545,200,120,70)+box('acc',700,40,110,250);
  s+=box('gsu',840,40,140,46)+box('uat',840,100,140,46)+box('grid',840,160,140,46)+box('ehouse',840,220,140,46)+box('edg',840,280,140,46);
  s+=lab(20,322,'WATER–STEAM CYCLE')+box('samp',20,330,130,50)+box('chem',180,330,120,50)+box('bfp',330,330,140,50)+box('cpp',545,330,120,50)+box('cep',700,330,110,50);
  const X=[20,158,296,434,572,710,848];
  s+=lab(20,412,'WATER · COOLING · UTILITIES');['wtp','wpump','ww','tank','cccw','ffc','air'].forEach((id,i)=>s+=box(id,X[i],420,132,46));['h2','n2','fire','bld','lab','sec','lift'].forEach((id,i)=>s+=box(id,X[i],476,132,46));
  s+=lab(20,544,'CONTROL · I&amp;C · ELECTRICAL SUPPORT')+box('ccr',20,552,270,50);['vms','ic','dc','cab','valve'].forEach((id,i)=>s+=box(id,X[i+2],552,132,50));
  return s+'</svg>';
}
// numbers for a set of days, from all reports (not only the ones printed)
function pmDayNums(rows,tickets,from,to){
  const R=rows.filter(r=>r.report_date>=from&&r.report_date<=to);
  const it=R.flatMap(r=>Array.isArray(r.items)?r.items:[]);
  const s=drpStats(tickets,from,to);
  return {reports:R.length,done:it.filter(x=>x.st==='Completed').length,issues:R.filter(r=>!drNoIssue(r.issues)).length,plR:s.raised.length,plC:s.closed.length,plO:s.openAt.length};
}
async function pmCompare(dates,tickets){
  const first=dates[0],last=dates[dates.length-1];
  const span=Math.round((new Date(last+'T00:00:00')-new Date(first+'T00:00:00'))/864e5)+1;
  const pFrom=drAddDays(first,-span),pTo=drAddDays(first,-1);
  const tFrom=span===1?drAddDays(last,-6):(span>31?drAddDays(last,-30):first);
  const from=pFrom<tFrom?pFrom:tFrom;
  let rows=[];
  try{rows=await sbFetch(`qas2_daily_reports?report_date=gte.${from}&report_date=lte.${last}&select=report_date,issues${drHasItems===false?'':',items'}&limit=5000`)||[];}
  catch(e){try{rows=await sbFetch(`qas2_daily_reports?report_date=gte.${from}&report_date=lte.${last}&select=report_date,issues&limit=5000`)||[];}catch(_){return null;}}
  rows.forEach(r=>r.report_date=String(r.report_date||'').slice(0,10));
  const now=pmDayNums(rows,tickets,first,last),prev=pmDayNums(rows,tickets,pFrom,pTo);
  const days=[];for(let d=tFrom;d<=last;d=drAddDays(d,1))days.push(d);
  const trend=days.map(d=>pmDayNums(rows,tickets,d,d));
  return {now,prev,trend,span,label:span===1?'yesterday':'previous '+span+' days'};
}
function pmSpark(a,c){if(!a||a.length<2)return '';const mx=Math.max(...a),mn=Math.min(...a),r=mx-mn||1;
  const pts=a.map((v,i)=>`${(i*100/(a.length-1)).toFixed(1)},${(20-(v-mn)*18/r).toFixed(1)}`);const [lx,ly]=pts[pts.length-1].split(',');
  return `<svg class="sp" viewBox="-2 -2 104 24" preserveAspectRatio="none" aria-hidden="true"><polyline points="${pts.join(' ')}" fill="none" stroke="${c}" stroke-width="2" vector-effect="non-scaling-stroke" stroke-linejoin="round" stroke-linecap="round"/><circle cx="${lx}" cy="${ly}" r="2.6" fill="${c}"/></svg>`;}
function pmDelta(now,prev,goodUp,label){const d=now-prev;if(!d)return `<span class="dl n">= same as ${label}</span>`;const good=goodUp?d>0:d<0;return `<span class="dl ${good?'g':'b'}">${d>0?'▲':'▼'} ${Math.abs(d)} vs ${label}</span>`;}
async function pmSection(reps,items,pl,dates,showHeat=true){
  try{
    await pmLoadLib();
    const tickets=await fetchAllTickets(false)||[];
    const last=dates[dates.length-1]||drToday();
    const work=pmWork(reps);const {B,other}=pmBlockState(work,reps,tickets,last);
    const cmp=dates.length?await pmCompare(dates,tickets):null;
    // day score: 40% activities completed + 25% reports without issues + 25% punch closed vs raised + 10% nothing overdue
    const nIt=items.length,nDone=items.filter(x=>x.st==='Completed').length;
    const issuesN=reps.filter(r=>!drNoIssue(r.issues)).length;
    const pS=pl||drpStats(tickets,dates[0]||last,last);
    const comp=nIt?nDone/nIt:null,noIss=reps.length?1-issuesN/reps.length:1,close=pS.raised.length?Math.min(1,pS.closed.length/pS.raised.length):1,od=pS.overdueAt.length?0:1;
    const score=Math.round(100*((comp===null?0.5:comp)*0.4+noIss*0.25+close*0.25+od*0.1));
    const verdict=score>=80?'Very good':score>=60?'Good':score>=40?'Fair':'Needs attention';
    const gauge=`<svg viewBox="0 0 200 118" aria-label="Day score ${score} of 100"><defs><linearGradient id="pmgg" x1="0" x2="1"><stop offset="0" stop-color="#EF4444"/><stop offset=".5" stop-color="#F59E0B"/><stop offset="1" stop-color="#22A55A"/></linearGradient></defs>
      <path d="M20 100 A80 80 0 0 1 180 100" fill="none" stroke="#EEF1F6" stroke-width="16" stroke-linecap="round"/>
      <path d="M20 100 A80 80 0 0 1 180 100" fill="none" stroke="url(#pmgg)" stroke-width="16" stroke-linecap="round" pathLength="100" stroke-dasharray="${Math.max(0.5,score)} 100"/>
      <text x="100" y="92" text-anchor="middle" font-size="38" font-weight="800" fill="#0F2747">${score}</text><text x="100" y="112" text-anchor="middle" font-size="11" fill="#6B7280">out of 100 · ${verdict}</text></svg>`;
    const scoreRows=`<li><span>Activities completed</span><b>${comp===null?'—':Math.round(comp*100)+'%'}</b></li><li><span>Reports with issues</span><b class="${issuesN?'neg':''}">${issuesN} of ${reps.length}</b></li><li><span>Punch closed vs raised</span><b>${pS.closed.length} / ${pS.raised.length}</b></li><li><span>Overdue punch</span><b class="${pS.overdueAt.length?'neg':''}">${pS.overdueAt.length}</b></li>`;
    let cmpHtml='';
    if(cmp){const N=cmp.now,P=cmp.prev,T=k=>cmp.trend.map(x=>x[k]);const L=cmp.label;
      const tile=(v,l,d,sp)=>`<div><b>${v}</b><span>${l}</span>${d}${sp||''}</div>`;
      cmpHtml=`<div class="pm-panel"><h3>${cmp.span===1?'Today vs yesterday':'This period vs '+escapeHtml(L)} <small>all reports</small></h3><div class="pm-kk">
        ${tile(N.reports,'Reports',pmDelta(N.reports,P.reports,true,L),pmSpark(T('reports'),'#3B82F6'))}
        ${tile(N.done,'Completed',pmDelta(N.done,P.done,true,L),pmSpark(T('done'),'#22A55A'))}
        ${tile(N.issues,'Issues',pmDelta(N.issues,P.issues,false,L),pmSpark(T('issues'),'#DC2626'))}
        ${tile(N.plR,'Punch raised',pmDelta(N.plR,P.plR,false,L),pmSpark(T('plR'),'#EF4444'))}
        ${tile(N.plC,'Punch closed',pmDelta(N.plC,P.plC,true,L),pmSpark(T('plC'),'#16A34A'))}
        ${tile(N.plO,'Punch open',pmDelta(N.plO,P.plO,false,L),pmSpark(T('plO'),'#F59E0B'))}</div></div>`;}
    const active=PM_BLOCKS.filter(b=>B[b.id]);
    const heat=showHeat&&active.length?`<div class="pm-panel"><h3>System heat map</h3><table class="pm-hm"><thead><tr><th>System</th><th>Activities</th><th>Completed</th><th>Punch open</th><th>Issues</th></tr></thead><tbody>${active.map(b=>{const x=B[b.id];
        return `<tr><td>${escapeHtml(b.l)}</td>${[[x.n,'59,130,246'],[x.done,'34,165,90'],[x.pl,'245,158,11'],[x.iss,'220,38,38']].map(([v,c])=>`<td style="background:rgba(${c},${v?Math.min(0.75,0.15+v*0.12):0.04});color:${v?'#0F172A':'#94A3B8'}">${v}</td>`).join('')}</tr>`;}).join('')}</tbody></table></div>`:'';
    const legend=`<div class="pm-leg"><span><i style="background:#22A55A"></i>Completed</span><span><i style="background:#3B82F6"></i>In progress</span><span><i style="background:#F59E0B"></i>On hold</span><span><i style="background:#6366F1"></i>Walkdown / other</span><span><i style="background:#DC2626;border-radius:50%"></i>Issue</span><span>Number = activities</span><span class="pm-lines"><i style="background:#F59E0B"></i>Gas <i style="background:#94A3B8"></i>Exhaust <i style="background:#EF4444"></i>Steam <i style="background:#3B82F6"></i>Water</span></div>`;
    const mapHtml=`<div class="pm-panel pm-map"><h3>Where we worked${dates.length>1?'':' today'}</h3>${pmSVG(B)}${legend}${other.length?`<div class="pm-other"><b>Also worked on:</b> ${other.map(escapeHtml).join(' · ')}</div>`:''}</div>`;
    return {map:mapHtml,top:`<section class="pmsec"><div class="pm-top"><div class="pm-panel pm-gauge"><h3>Day score</h3>${gauge}<ul>${scoreRows}</ul></div>${cmpHtml}</div>
      ${heat}</section>`};
  }catch(e){console.warn('plant map',e);return {top:'',map:''};}
}
const PM_TPL_CSS=`.paper{counter-reset:secn}.sec{counter-increment:secn}.sec h2 .n::before{content:counter(secn)}.pmonly{display:none}.tpl-plantmap .pmonly{display:block}.pmonly .pm-map h3{display:none}.pmonly .pm-map{margin-top:4px}.lhdr{display:none}.tpl-plantmap .hdr{display:none!important}.tpl-plantmap .lhdr{display:block;background:#fff;border-radius:12px;padding:18px 20px 16px;box-shadow:0 1px 3px rgba(15,39,71,.06);break-inside:avoid}.lh-row{display:flex;align-items:flex-end;justify-content:space-between;gap:16px;padding-bottom:12px}.lh-row img{height:50px}.lh-co{text-align:right;font-size:11px;color:#6B7280}.lh-co b{display:block;color:#244F8B;font-size:13.5px}.lh-rule{height:3px;background:linear-gradient(90deg,#244F8B,#3B82F6 50%,#22A55A);border-radius:2px;-webkit-print-color-adjust:exact;print-color-adjust:exact}.lh-tt{display:flex;align-items:baseline;justify-content:space-between;gap:12px;margin:14px 0 10px;flex-wrap:wrap}.lh-tt h1{margin:0;font-size:30px;color:#0F2747;font-weight:800;letter-spacing:-.01em}.lh-dn{font-size:12.5px;font-weight:700;color:#244F8B}.lh-cells{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));border:1px solid #E3E8EF;border-radius:10px;overflow:hidden}.lh-cells>div{padding:8px 14px;border-right:1px solid #E3E8EF}.lh-cells>div:last-child{border:0}.lh-cells span{display:block;font-size:8.5px;font-weight:700;letter-spacing:.1em;text-transform:uppercase;color:#8A94A6}.lh-cells b{display:block;font-size:11.5px;color:#0F2747;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}@media (max-width:640px){.lh-cells{grid-template-columns:1fr 1fr}.lh-cells>div:nth-child(2){border-right:0}.lh-cells>div:nth-child(-n+2){border-bottom:1px solid #E3E8EF}}.pmsec{display:none}.tpl-plantmap .pmsec{display:block;margin-top:16px}
.tpl-plantmap .paper{background:#FBFCFE}

.tpl-plantmap .hdr{background:#fff;border:1px solid #E3E8EF!important;border-top:4px solid #0F2747!important;border-radius:14px;border-collapse:separate;border-spacing:0;overflow:hidden}.tpl-plantmap .hdr>tbody>tr>td{border:0!important;padding:16px 18px;vertical-align:middle;background:none}.tpl-plantmap .hdr .dc{width:310px;padding:12px 14px 12px 0}.tpl-plantmap .dc table{display:block;background:#F7F9FC;border:0;border-radius:10px;padding:10px 12px}.tpl-plantmap .dc tbody{display:grid;grid-template-columns:1.25fr 1fr;gap:8px 14px}.tpl-plantmap .dc tr{display:flex;flex-direction:column;gap:1px}.tpl-plantmap .dc tr:first-child{grid-column:1/-1;padding-bottom:7px;border-bottom:1px solid #E3E8EF}.tpl-plantmap .dc th,.tpl-plantmap .dc td{display:block;border:0!important;padding:0;background:none!important;text-align:left;white-space:nowrap}.tpl-plantmap .dc th{font-size:8.5px;font-weight:700;letter-spacing:.1em;text-transform:uppercase;color:#8A94A6}.tpl-plantmap .dc td{font-size:11.5px;font-weight:700;color:#0F2747}.tpl-plantmap .dc tr:first-child td{font-size:13px}.tpl-plantmap .hdr .lg{width:auto;text-align:left;padding-right:16px}.tpl-plantmap .hdr .lg img{max-height:46px}
.tpl-plantmap .hdr .co{font-size:11.5px;font-weight:600;color:#6B7280;letter-spacing:0}.tpl-plantmap .hdr h1{font-size:26px;color:#0F2747;margin:2px 0 0}.tpl-plantmap .hdr .pl{font-size:11.5px}

.tpl-plantmap .sec h2{border:0;text-transform:none;letter-spacing:0;font-size:16px;color:#0F2747}.tpl-plantmap .sec h2 .n{background:#0F2747;border-radius:7px}
.tpl-plantmap .sumsec .kpis,.tpl-plantmap .sumsec>.chips{display:none}
.tpl-plantmap .lead{background:#fff;border:1px solid #E3E8EF;border-left:4px solid #3B82F6;border-radius:10px}
.tpl-plantmap .rep{background:#fff;border-color:#E3E8EF;border-radius:14px}.tpl-plantmap .av{background:#E8EFFB;color:#0F2747;border-radius:10px}
.tpl-plantmap .t th{background:#F1F5FB;color:#0F2747}.tpl-plantmap .t td{border-color:#EEF1F5}.tpl-plantmap .t tbody tr:nth-child(even) td{background:none}
.tpl-plantmap .call{border:0;border-radius:10px}.tpl-plantmap .kpi,.tpl-plantmap .plsec .kpis div{border:1px solid #E3E8EF!important;border-radius:10px;background:#fff}
.pm-top{display:grid;grid-template-columns:230px 1fr;gap:12px;margin-bottom:12px}.pmsec>.pm-map{margin-bottom:12px}
.pm-panel{background:#fff;border:1px solid #E3E8EF;border-radius:14px;padding:12px 14px;margin-bottom:12px;break-inside:avoid}.pm-top .pm-panel{margin-bottom:0}
.pm-panel h3{margin:0 0 8px;font-size:10.5px;letter-spacing:.12em;text-transform:uppercase;color:#6B7280;display:flex;gap:8px;align-items:baseline}.pm-panel h3 small{letter-spacing:0;text-transform:none;font-weight:500;margin-left:auto}
.pm-gauge{text-align:center}.pm-gauge svg{width:100%;max-width:190px;display:block;margin:0 auto}
.pm-gauge ul{list-style:none;padding:0;margin:8px 0 0;text-align:left;font-size:11px;display:grid;gap:3px}.pm-gauge li{display:flex;justify-content:space-between;gap:8px}.pm-gauge .neg{color:var(--neg)}
.pm-note{font-size:8.5px;color:#9CA3AF;margin:8px 0 0;text-align:left;line-height:1.35}
.pm-kk{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}.pm-kk div{border-radius:10px;padding:8px 10px;background:#F6F8FB}.pm-kk b{display:block;font-size:22px;color:#0F2747;line-height:1.1}.pm-kk span{font-size:10.5px;color:#6B7280;display:block}
.dl{font-size:10px;font-weight:700;white-space:nowrap}.dl.g{color:#15803D}.dl.b{color:#B91C1C}.dl.n{color:#6B7280}
svg.sp{display:block;width:100%;height:22px;margin-top:3px}
.pm-map svg{width:100%;height:auto;display:block}
.pm-leg{display:flex;flex-wrap:wrap;gap:10px;font-size:10px;color:#6B7280;margin-top:8px}.pm-leg i{display:inline-block;width:9px;height:9px;border-radius:3px;margin-right:4px;vertical-align:-1px}
.pm-lines{margin-left:auto}.pm-lines i{width:12px!important;height:3px!important;border-radius:2px;margin-left:6px;vertical-align:2px!important}
.pm-other{font-size:11px;color:#374151;margin-top:6px}
.pm-hm{width:100%;border-collapse:separate;border-spacing:2px;font-size:11.5px}.pm-hm th{font-size:10px;color:#6B7280;font-weight:600;padding:4px 6px;text-align:center}.pm-hm th:first-child{text-align:left}
.pm-hm td{padding:6px;text-align:center;font-weight:700;border-radius:5px}.pm-hm td:first-child{text-align:left;font-weight:600;background:none}
@media (max-width:640px){.pm-top{grid-template-columns:1fr}.pm-kk{grid-template-columns:repeat(2,minmax(0,1fr))}}
@media print{.pm-panel{break-inside:avoid}.tpl-plantmap .paper{background:#fff}.pm-map svg{width:88%;margin:0 auto}.tpl-plantmap .lhdr{padding:12px 16px 12px}.lh-row img{height:42px}.lh-row{padding-bottom:9px}.lh-tt{margin:10px 0 8px}.lh-tt h1{font-size:26px}.pm-gauge svg{max-width:160px}.pm-kk b{font-size:19px}}`;
