// ═════════ SYSTEM NAMES — find look-alikes and merge them into one name ═════════
const SN_FIX=[[/\bcompressor air\b/g,'compressed air'],[/\bcomp(?:\.|ressed)? ?air\b/g,'compressed air'],[/\bfire[\s-]*fight(?:ing)?\b/g,'firefighting'],[/\bfire[\s-]*water\b/g,'firewater'],[/\bwaste[\s-]*water\b/g,'wastewater'],[/\bde[\s-]*min(?:eralised|eralized|eralization)?\b/g,'demin']];
const SN_STOP=new Set(['the','system','systems','sys','of','and']);
function snParse(name){
  let s=String(name||'').toLowerCase().replace(/&/g,' and ');const paren=((s.match(/\(([^)]*)\)/)||[])[1]||'').replace(/[^a-z0-9]/g,'');
  s=s.replace(/\([^)]*\)/g,' ');const raw=s.replace(/[^a-z0-9]+/g,' ').split(' ').filter(w=>w&&!SN_STOP.has(w));SN_FIX.forEach(([re,to])=>{s=s.replace(re,to);});
  const words=s.replace(/[^a-z0-9]+/g,' ').split(' ').filter(w=>w&&!SN_STOP.has(w)).map(w=>w.length>4&&/[^s]s$/.test(w)?w.slice(0,-1):w);
  const acr=raw.length>=3?raw.map(w=>w[0]).join(''):'';
  return {key:words.join(' ')||'unspecified',words,acr,paren:paren.length>=2?paren:''};
}
function snSame(a,b){
  if(a.key===b.key)return true;
  if(a.acr&&a.acr===b.key||b.acr&&b.acr===a.key)return true;
  if(a.paren&&(a.paren===b.key||a.paren===b.acr||a.paren===b.paren)||b.paren&&(b.paren===a.key||b.paren===a.acr))return true;
  if(a.words.length>=2&&b.words.length>=2){const A=new Set(a.words),B=new Set(b.words);let n=0;A.forEach(w=>{if(B.has(w))n++;});if(n/(A.size+B.size-n)>=0.8)return true;}
  return false;
}
function snNice(n){const s=String(n||'').trim().replace(/\s+/g,' ').replace(/\s*([\/–-])\s*/g,' $1 ').replace(/\s+/g,' ');const allCaps=s===s.toUpperCase();
  return s.split(' ').map((w,i)=>{if(/^[(\/–-]/.test(w)&&w.length<=1)return w;const core=w.replace(/[^A-Za-z0-9]/g,'');
    if(core&&core===core.toUpperCase()&&(/\d/.test(core)||core.length<=4&&(!allCaps||!/[AEIOU]/.test(core.slice(1)))))return w;
    if(i&&/^(and|of|the|for|to|in)$/i.test(core))return w.toLowerCase();return w.charAt(0).toUpperCase()+w.slice(1).toLowerCase();}).join(' ');}
// groups of look-alike names over all tickets: [{names:[{n,c}], total, best}]
function snGroups(tickets){
  const cnt=new Map();(tickets||[]).forEach(t=>{const n=String(t.system_name||'');if(!n.trim())return;cnt.set(n,(cnt.get(n)||0)+1);});
  const names=[...cnt.keys()];const P=names.map(snParse);const par=names.map((_,i)=>i);const f=i=>par[i]===i?i:(par[i]=f(par[i]));
  for(let i=0;i<names.length;i++)for(let j=i+1;j<names.length;j++)if(snSame(P[i],P[j]))par[f(i)]=f(j);
  const g=new Map();names.forEach((n,i)=>{const r=f(i);if(!g.has(r))g.set(r,[]);g.get(r).push({n,c:cnt.get(n)});});
  return [...g.values()].map(list=>{list.sort((a,b)=>b.c-a.c);const score=x=>x.c*10+(/\([A-Z0-9]{2,}\)/.test(x.n)?6:0)+(x.n!==x.n.toUpperCase()&&x.n!==x.n.toLowerCase()?4:0)-(/[.,;:\-\s]$/.test(x.n)?3:0);
    let best=snNice(list.slice().sort((a,b)=>score(b)-score(a))[0].n);const ac=list.map(x=>(x.n.match(/\(([A-Z0-9]{2,6})\)/)||[])[1]).find(Boolean);if(ac&&!best.includes('('+ac+')')&&list.length>1)best+=' ('+ac+')';return {names:list,total:list.reduce((a,x)=>a+x.c,0),best};}).sort((a,b)=>(b.names.length>1)-(a.names.length>1)||b.total-a.total);
}
// the name already used on the site for a look-alike (for new tickets and imports)
let snCache=null;
function snExisting(name,tickets){const p=snParse(name);if(!snCache||snCache.t!==tickets||snCache.n!==tickets.length)snCache={t:tickets,n:tickets.length,g:snGroups(tickets)};const gs=snCache.g;for(const g of gs){if(g.names.some(x=>snSame(p,snParse(x.n))))return g.names[0].n;}return null;}
let snState=null;
async function snOpen(){
  if(!(typeof isSupervisor==='function'&&isSupervisor())){showToast('Only supervisors and admins can rename systems.','error');return;}
  document.getElementById('sn-bg').classList.add('show');document.getElementById('sn-body').innerHTML='<p class="mr-note">Loading tickets…</p>';
  await fetchAllTickets(true);snState={groups:snGroups(allTickets),q:''};snRender();
}
function snClose(){document.getElementById('sn-bg').classList.remove('show');}
function snRender(){
  const box=document.getElementById('sn-body');if(!box||!snState)return;const G=snState.groups;const multi=G.filter(g=>g.names.length>1);
  const card=(g,gi)=>`<div class="sn-card" data-g="${gi}"><div class="sn-h"><b>${g.total} ticket${g.total===1?'':'s'}</b><span>${g.names.length} spellings</span></div>
    <div class="sn-v">${g.names.map((x,i)=>`<label class="sn-n"><input type="checkbox" data-i="${i}" checked> <span>${escapeHtml(x.n)}</span><em>${x.c}</em></label>`).join('')}</div>
    <div class="sn-t"><label>Keep one name for all of them</label><input class="sn-to" list="sn-list-${gi}" value="${escapeHtml(g.best)}"><datalist id="sn-list-${gi}">${[...new Set([g.best,...g.names.map(x=>x.n)])].map(n=>`<option value="${escapeHtml(n)}">`).join('')}</datalist>
      <button class="btn sm primary" type="button" onclick="snMerge(${gi},this)">Merge</button></div></div>`;
  const q=snState.q.toLowerCase();const all=G.flatMap(g=>g.names).filter(x=>!q||x.n.toLowerCase().includes(q)).sort((a,b)=>a.n.localeCompare(b.n));
  box.innerHTML=`<div class="mr-help" style="margin-top:0">The same system was written in different ways, so it shows up several times in the register, the dashboard and the reports. Pick the name to keep and press <b>Merge</b> — the tickets keep everything else; only the System name changes. Untick a spelling that is really a different system.</div>
    ${multi.length?`<div class="sn-sum"><b>${multi.length}</b> group${multi.length===1?'':'s'} of look-alike names · <b>${multi.reduce((a,g)=>a+g.total,0)}</b> tickets <button class="btn sm" type="button" onclick="snMergeAll(this)">Merge all groups</button></div><div class="sn-grid">${multi.map(g=>card(g,G.indexOf(g))).join('')}</div>`:'<div class="op-ok">✓ No look-alike system names found.</div>'}
    <details class="sn-all"><summary>All system names (${G.reduce((a,g)=>a+g.names.length,0)}) — rename one by hand</summary>
      <input type="search" placeholder="Search…" value="${escapeHtml(snState.q)}" oninput="snState.q=this.value;clearTimeout(window._snq);window._snq=setTimeout(()=>{snRender();const s=document.querySelector('.sn-all input[type=search]');if(s){s.focus();s.setSelectionRange(s.value.length,s.value.length);}},200)">
      <datalist id="sn-all-l">${[...new Set(G.map(g=>g.best))].sort().map(n=>`<option value="${escapeHtml(n)}">`).join('')}</datalist>
      <div class="sn-rows">${all.map(x=>`<div class="sn-r"><span>${escapeHtml(x.n)}</span><em>${x.c}</em><input list="sn-all-l" placeholder="Rename to…" data-from="${escapeHtml(x.n)}"><button class="btn sm" type="button" onclick="snRenameOne(this)">Rename</button></div>`).join('')}</div></details>`;
  const d=box.querySelector('.sn-all');if(d&&snState.q)d.open=true;
}
async function snApply(pairs){ // [[from,to]] → renames every ticket with that exact system name
  let n=0;for(const [from,to] of pairs){if(!to||from===to)continue;const c=(allTickets||[]).filter(t=>t.system_name===from).length;
    await sbFetch('qas2_tickets?system_name=eq.'+encodeURIComponent(from),'PATCH',{system_name:to});(allTickets||[]).forEach(t=>{if(t.system_name===from)t.system_name=to;});n+=c;}
  return n;}
function snPairs(gi){const g=snState.groups[gi];const el=document.querySelector(`.sn-card[data-g="${gi}"]`);const to=(el.querySelector('.sn-to').value||'').trim();
  return to?[...el.querySelectorAll('.sn-v input:checked')].map(i=>[g.names[+i.dataset.i].n,to]):[];}
async function snMerge(gi,btn){const pairs=snPairs(gi);if(!pairs.length){showToast('Write the name to keep.','error');return;}
  const n=pairs.reduce((a,[f])=>a+(allTickets||[]).filter(t=>t.system_name===f&&f!==pairs[0][1]).length,0);if(!n){showToast('Nothing to change.');return;}
  if(!confirm(`Rename ${n} ticket${n===1?'':'s'} to “${pairs[0][1]}”?`))return;btn.disabled=true;
  try{const done=await snApply(pairs);showToast(done+' ticket'+(done===1?'':'s')+' now use “'+pairs[0][1]+'”','success');snAfter();}catch(e){showToast('Could not rename: '+e.message,'error');btn.disabled=false;}}
async function snMergeAll(btn){const G=snState.groups;const pairs=G.map((g,gi)=>g.names.length>1?snPairs(gi):[]).flat();const n=pairs.reduce((a,[f,t])=>a+(f===t?0:(allTickets||[]).filter(x=>x.system_name===f).length),0);
  if(!n){showToast('Nothing to change.');return;}if(!confirm(`Rename ${n} tickets so every group uses one name?`))return;btn.disabled=true;
  try{const done=await snApply(pairs);showToast(done+' tickets renamed','success');snAfter();}catch(e){showToast('Stopped: '+e.message,'error');btn.disabled=false;}}
async function snRenameOne(btn){const i=btn.previousElementSibling;const from=i.dataset.from,to=i.value.trim();if(!to||to===from){i.focus();return;}
  const n=(allTickets||[]).filter(t=>t.system_name===from).length;if(!confirm(`Rename ${n} ticket${n===1?'':'s'} from “${from}” to “${to}”?`))return;
  try{await snApply([[from,to]]);showToast('Renamed','success');snAfter();}catch(e){showToast('Could not rename: '+e.message,'error');}}
function snAfter(){invalidateTicketsCache();invalidateDashboardCache();snState.groups=snGroups(allTickets);snRender();try{loadTickets(true);}catch(e){}snFillList();}
// new ticket: suggest the name already in use
function snFillList(){const dl=document.getElementById('f-system-l');if(!dl)return;const G=snGroups(allTickets||[]);dl.innerHTML=G.map(g=>`<option value="${escapeHtml(g.names[0].n)}">`).join('');}
function snHint(el){const h=document.getElementById('f-system-hint');if(!h)return;const v=el.value.trim();if(!v){h.innerHTML='';return;}
  const ex=snExisting(v,allTickets||[]);h.innerHTML=ex&&ex!==v?`Already used on the site as <a href="#" onclick="document.getElementById('f-system').value=this.textContent;document.getElementById('f-system-hint').innerHTML='';return false">${escapeHtml(ex)}</a> — tap to use the same name.`:'';}
// ═════════ PUNCH LIST — IMPORT FROM EXCEL ═════════
// Template → fill → upload → check every row → import. Nothing is saved until "Import" is pressed.
const PLI_CATS=['Design Deficiency','Construction','Pre-Commissioning','Commissioning','HSE','Documentation'];
const PLI_COLS=[['date','Date Raised',['date raised','date','raised date','date opened','opened']],['system_name','System',['system','system name','area']],['description','Description',['description','punch description','punch item','punch point','issue','finding','details']],
  ['priority','Priority (A/B/C)',['priority','priority (a/b/c)','prio']],['category','Category',['category','type','punch category']],['kks','KKS',['kks','kks code','tag','tag no','tag number']],['pid','P&ID',['p&id','pid','p&id no','drawing','drawing no']],
  ['action','Action Required',['action required','action','corrective action','recommendation','remarks']],['deadline','Deadline',['deadline','target date','due date','due']],['raised_by','Raised By',['raised by','originator','raised']],['status','Status',['status']],['no','Ticket No.',['ticket no.','ticket no','ticket','ref','reference']]];
let pliRows=[];
function pliCan(){return typeof isSupervisor==='function'&&isSupervisor();}
function pliOpen(){
  if(!pliCan()){showToast('Only supervisors and admins can import punch items.','error');return;}
  pliRows=[];pliRender();document.getElementById('pli-bg').classList.add('show');
}
function pliClose(){document.getElementById('pli-bg').classList.remove('show');}
function pliDate(v){
  if(v==null||v==='')return '';
  if(v instanceof Date)return isNaN(v)?null:new Date(v.getTime()+12*36e5).toISOString().slice(0,10);
  if(typeof v==='number'&&v>20000&&v<80000)return new Date(Date.UTC(1899,11,30)+Math.round(v)*864e5).toISOString().slice(0,10);
  const s=String(v).trim();let m;
  if((m=/^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(s)))return m[1]+'-'+m[2].padStart(2,'0')+'-'+m[3].padStart(2,'0');
  if((m=/^(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{2,4})$/.exec(s))){const y=m[3].length===2?'20'+m[3]:m[3];return y+'-'+m[2].padStart(2,'0')+'-'+m[1].padStart(2,'0');}
  const d=new Date(s);if(!isNaN(d))return new Date(d.getTime()-d.getTimezoneOffset()*6e4).toISOString().slice(0,10);
  return null;}
async function pliTemplate(){
  // the plant's own Walk Down Punch List form (EPC format), blank
  try{const r=await fetch('templates/QAS2_Walkdown_PunchList_Template.xlsx',{cache:'no-cache'});if(!r.ok)throw new Error('template not found ('+r.status+')');
    const a=document.createElement('a');a.href=URL.createObjectURL(await r.blob());a.download='QAS2_Walkdown_PunchList_Template.xlsx';document.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove();},1500);}
  catch(e){showToast('Could not download the template: '+e.message,'error');}
}
function pliNorm(s){return String(s??'').toLowerCase().replace(/[\s_]+/g,' ').replace(/[^\w&/ ().#]/g,'').replace(/:$/,'').trim();}
function pliCellText(v){if(v==null)return '';if(v instanceof Date)return v;
  if(typeof v==='object'){if(v.error)return '';if(v.richText)return v.richText.map(x=>x.text).join('');if('formula' in v||'sharedFormula' in v){const r=v.result;if(r==null||(typeof r==='object'&&!(r instanceof Date)))return '';return r;}if(v.text!=null)return String(v.text);if(v.hyperlink)return String(v.hyperlink);return '';}
  if(typeof v==='number')return v;const s=String(v).trim();return /^#(REF|N\/A|VALUE|NAME|DIV\/0)!?/i.test(s)?'':s;}
const PLI_EPC={sr:['master log sr.#','master log sr#','sr.#','sr #','item no','s.no','sr. no'],description:['description'],priority:['category','priority'],discipline:['discipline'],raised_by:['issued by','raised by'],pid:['drawing no.','drawing no','drawing'],date:['issued date','date raised','date'],close_by:['close action by'],sub:['subcontractor responsible','subcontractor']};
async function pliPick(input){
  const files=[...(input.files||[])];input.value='';if(!files.length)return;
  const bad=files.filter(f=>!/\.xlsx$/i.test(f.name));if(bad.length){showToast('Only Excel files (.xlsx): '+bad.map(f=>f.name).join(', '),'error');return;}
  const st=document.getElementById('pli-st');const rows=[];const used=[];const failed=[];
  try{const ExcelJS=await loadLib('excel');
  for(const f of files){st.textContent='Reading '+f.name+' …';
  try{
    const wb=new ExcelJS.Workbook();await wb.xlsx.load(await f.arrayBuffer());const before=rows.length;
    const sheets=[];wb.eachSheet(ws=>{if(ws.state&&ws.state!=='visible')return;sheets.push(ws);});
    for(const ws of sheets){
      const T=(r,c)=>pliCellText(ws.getRow(r).getCell(c).value);
      let hdr=null;
      for(let r=1;r<=Math.min(30,ws.rowCount);r++){const vals=[];ws.getRow(r).eachCell({includeEmpty:false},(c,ci)=>vals.push([ci,pliNorm(pliCellText(c.value))]));
        const has=a=>vals.find(([,v])=>a.includes(v));
        if(has(['description'])&&(has(['master log sr.#','master log sr#','issued by','close action by','discipline']))){ // plant Walk Down Punch List form
          const map={};Object.entries(PLI_EPC).forEach(([k,al])=>{const h=has(al);if(h)map[k]=h[0];});
          const sub=[];ws.getRow(r+1).eachCell({includeEmpty:false},(c,ci)=>sub.push([ci,pliNorm(pliCellText(c.value))]));const own=sub.find(([,v])=>v==='owner');if(own){const cd=sub.find(([ci,v])=>ci>own[0]&&/closed date/.test(v));if(cd)map.owner_closed=cd[0];}
          hdr={r,map,epc:1,first:r+(sub.length?2:1)};break;}
        const map={};PLI_COLS.forEach(([k,,al])=>{const h=has(al);if(h&&!Object.values(map).includes(h[0]))map[k]=h[0];});
        if(map.description&&map.system_name){hdr={r,map,first:r+1};break;}}
      if(!hdr)continue;
      // form header: System / RFI / Transferred to (label cell, value in the next filled cell on the right)
      const meta={};if(hdr.epc){for(let r=1;r<hdr.r;r++){const cells=[];ws.getRow(r).eachCell({includeEmpty:false},(c,ci)=>cells.push([ci,pliCellText(c.value)]));
        cells.forEach(([ci,v],i)=>{const k=pliNorm(v);const nx=cells.slice(i+1).find(x=>x[1]!==''&&!/:\s*$/.test(String(x[1])));const val=nx?nx[1]:'';
          if(k==='system'&&!meta.system)meta.system=String(val||'').trim();if(/^rfi no/.test(k)&&!meta.rfi)meta.rfi=String(val||'').trim();if(k==='transferred to'&&!meta.to)meta.to=String(val||'').trim();if(/^top no/.test(k)&&!meta.top)meta.top=String(val||'').trim();});}}
      const {map}=hdr;let n=0;
      for(let i=hdr.first;i<=ws.rowCount;i++){const g=k=>map[k]?T(i,map[k]):'';const desc=String(g('description')||'').trim();
        if(hdr.epc){if(!desc)continue;
          const kk=(desc.match(/\b\d{0,2}[A-Z]{3}\d{2}[A-Z]{2}\d{3}[A-Z]?\b/)||[])[0]||'';const pid=String(g('pid')||'').trim();
          const ref=[meta.rfi?'RFI '+meta.rfi:'',g('sr')!==''?'item '+g('sr'):''].filter(Boolean).join(' · ');
          const extra=[g('discipline')?'Discipline: '+g('discipline'):'',g('close_by')?'Close action by: '+g('close_by'):'',g('sub')?'Subcontractor: '+g('sub'):''].filter(Boolean).join(' · ');
          rows.push({line:i,sheet:ws.name,date:g('date'),system_name:meta.system||'',description:desc,priority:String(g('priority')||'').trim(),category:meta.to||'',kks:kk,pid:/^n\/?a$/i.test(pid)?'':pid,
            action:[ref,extra].filter(Boolean).join(' — '),deadline:'',raised_by:String(g('raised_by')||'').trim(),status:map.owner_closed&&g('owner_closed')!==''?'Closed':'',no:'',ref,disc:String(g('discipline')||'').trim()});n++;}
        else{const o={line:i,sheet:ws.name,date:g('date'),system_name:String(g('system_name')||'').trim(),description:desc,priority:String(g('priority')||'').trim(),category:String(g('category')||'').trim(),kks:String(g('kks')||'').trim(),pid:String(g('pid')||'').trim(),action:String(g('action')||'').trim(),deadline:g('deadline'),raised_by:String(g('raised_by')||'').trim(),status:String(g('status')||'').trim(),no:String(g('no')||'').trim()};
          if(!o.system_name&&!o.description&&!o.kks)continue;if(/^example\b/i.test(o.description))continue;rows.push(o);n++;}}
      if(n)used.push((files.length>1?f.name.replace(/\.xlsx$/i,'')+' › ':'')+(hdr.epc&&meta.system?meta.system:ws.name)+' ('+n+')');
    }
    if(rows.length===before)failed.push(f.name);
    rows.slice(before).forEach(r=>r.file=f.name);
  }catch(e){failed.push(f.name+' ('+e.message+')');}}
    if(!rows.length)throw new Error('No punch items were found'+(failed.length?' in '+failed.join(', '):'')+'. Use the Walk Down Punch List form (Description, Category, Discipline …) or any sheet with System and Description columns.');
    await fetchAllTickets();
    // the same item twice in the files: keep the first
    const seen=new Set();pliRows=rows.map(pliCheck).map(x=>{const k=(x.t.system_name+'|'+x.t.description).toLowerCase().replace(/\s+/g,' ');if(x.state==='ok'&&seen.has(k)){x.state='dup';x.on=false;x.errs=[];x.notes.push('repeated in the file(s)');}seen.add(k);return x;});
    st.textContent=files.length+' file'+(files.length===1?'':'s')+' · '+used.join(' · ')+(failed.length?' · not read: '+failed.join(', '):'');pliRender();
  }catch(e){st.textContent='';showToast(e.message,'error');}
}
function pliCheck(o){
  const errs=[],notes=[];const t=new Date().toISOString().slice(0,10);
  const d=o.date===''?t:pliDate(o.date);if(d===null)errs.push('Date Raised is not a date');
  const dl=o.deadline===''?'':pliDate(o.deadline);if(dl===null)errs.push('Deadline is not a date');
  if(!o.system_name)errs.push('System is empty');if(!o.description)errs.push('Description is empty');
  let p=String(o.priority||'').toUpperCase();p=/^A|SAFETY/.test(p)?'A':/^C|MINOR/.test(p)?'C':/^B|OPER/.test(p)?'B':/^D/.test(p)?'D':'';if(p==='D'){p='C';notes.push('Category D → C (minor)');}if(!p){p='B';if(o.priority)notes.push('priority “'+o.priority+'” → B');}
  let c=PLI_CATS.find(x=>x.toLowerCase()===String(o.category).toLowerCase())||(o.category?o.category:'Commissioning');
  if(d&&dl&&dl<d)errs.push('Deadline is before Date Raised');
  const closed=/clos/i.test(o.status);
  const key=s=>String(s||'').toLowerCase().replace(/\s+/g,' ').trim();
  const dup=(allTickets||[]).find(x=>(o.no&&x.no===o.no)||(key(x.description)===key(o.description)&&(key(x.system_name)===key(o.system_name)||snSame(snParse(x.system_name),snParse(o.system_name)))));
  let sysName=o.system_name;if(sysName){const ex=snExisting(sysName,allTickets||[]);if(ex&&ex!==sysName){notes.push('System → “'+ex+'” (name already used on the site)');sysName=ex;}}
  const t2={date:d||t,deadline:dl||null,priority:p,system_name:sysName,category:c,pid:o.pid,kks:o.kks,description:o.description,action:o.action,raised_by:o.raised_by||currentUser?.name||'',raised_by_username:currentUser?.username||'',status:'OPEN'};
  const state=errs.length?'bad':dup?'dup':closed?'closed':'ok';
  return {o,t:t2,errs,notes,dup,state,on:state==='ok'};
}
function pliRender(){
  const box=document.getElementById('pli-body');if(!box)return;
  if(!pliRows.length){box.innerHTML=`<div class="pli-steps"><div class="pli-s"><span>1</span><div><b>Get the template</b><small>The plant’s <b>Walk Down Punch List</b> form (EPC format), blank.</small><button class="btn sm" type="button" onclick="pliTemplate()">⬇ Download template</button></div></div>
      <div class="pli-s"><span>2</span><div><b>Fill it in Excel</b><small>Write the <b>System</b> and <b>RFI No.</b> at the top, then one item per row: Description, Category (A/B/C/D), Discipline, Issued by, Issued date. Filled walk-down lists from QA/QC can be uploaded as they are.</small></div></div>
      <div class="pli-s"><span>3</span><div><b>Upload and check</b><small>Every row is checked first — nothing is saved until you press Import.</small><label class="btn sm primary" style="cursor:pointer">⬆ Choose Excel file(s)<input type="file" accept=".xlsx" multiple hidden onchange="pliPick(this)"></label></div></div></div>`;
    document.getElementById('pli-go').style.display='none';return;}
  const n=k=>pliRows.filter(x=>x.state===k).length;const on=pliRows.filter(x=>x.on).length;
  const tag={done:'<span class="pli-t done">✓ Created</span>',ok:'<span class="pli-t ok">Ready</span>',bad:'<span class="pli-t bad">Fix in Excel</span>',dup:'<span class="pli-t dup">Already on site</span>',closed:'<span class="pli-t cl">Closed in file</span>'};
  box.innerHTML=`<div class="pli-sum">${n('done')?`<div class="done"><b>${n('done')}</b><span>created</span></div>`:`<div><b>${pliRows.length}</b><span>rows read</span></div>`}<div class="ok"><b>${n('ok')}</b><span>ready</span></div><div class="dup"><b>${n('dup')}</b><span>already on site</span></div><div class="cl"><b>${n('closed')}</b><span>closed in file</span></div><div class="bad"><b>${n('bad')}</b><span>need fixing</span></div></div>
    <div class="mr-note" style="margin:4px 0 8px">Each ticked row becomes <b>its own OPEN ticket</b> with its own number, created one after another. Rows that need fixing can’t be ticked — correct them in Excel and upload again.</div>
    <div class="pli-tw"><table class="pli-t2"><thead><tr><th><input type="checkbox" aria-label="Tick all" ${on&&on===pliRows.filter(x=>x.state!=='bad'&&x.state!=='done').length?'checked':''} onchange="pliRows.forEach(x=>{if(x.state!=='bad'&&x.state!=='done')x.on=this.checked});pliRender()"></th><th>Row</th><th>Check</th><th>Pri</th><th>System</th><th>Description</th><th>KKS</th><th>Date</th></tr></thead>
    <tbody>${pliRows.map((x,i)=>`<tr class="${x.state}"><td><input type="checkbox" ${x.on?'checked':''} ${x.state==='bad'||x.state==='done'?'disabled':''} onchange="pliRows[${i}].on=this.checked;pliRender()"></td><td>${x.o.line}</td>
      <td>${tag[x.state]}${x.errs.length?`<small>${escapeHtml(x.errs.join(' · '))}</small>`:''}${x.newNo?`<small><b>${escapeHtml(x.newNo)}</b></small>`:''}${x.dup?`<small>${escapeHtml(x.dup.no||'')}</small>`:''}${x.notes.length?`<small>${escapeHtml(x.notes.join(' · '))}</small>`:''}</td>
      <td><b class="pri-${x.t.priority}">${x.t.priority}</b></td><td>${escapeHtml(x.t.system_name)}</td><td>${escapeHtml(x.t.description)}${x.o.ref||x.o.disc?`<small>${escapeHtml([x.o.ref,x.o.disc].filter(Boolean).join(' · '))}</small>`:''}</td><td class="mono">${escapeHtml(x.t.kks||'')}</td><td>${escapeHtml(x.t.date||'')}</td></tr>`).join('')}</tbody></table></div>
    <div style="margin-top:8px"><label class="btn sm" style="cursor:pointer">↺ Choose other file(s)<input type="file" accept=".xlsx" multiple hidden onchange="pliPick(this)"></label></div>`;
  const go=document.getElementById('pli-go');go.style.display='';go.disabled=!on&&!n('done');go.textContent=on?`Create ${on} ticket${on===1?'':'s'}`:n('done')?'Open the Register →':'Nothing ticked';
}
async function pliImport(btn){
  const list=pliRows.filter(x=>x.on&&x.state!=='bad');if(!list.length){if(pliRows.some(x=>x.state==='done')){pliClose();switchTab('register');}return;}
  if(!confirm(`Create ${list.length} separate Punch List ticket${list.length===1?'':'s'} — one for each ticked row?`))return;
  btn.disabled=true;const old=btn.textContent;let ok=0,fail=0;const nos=[];
  try{
    let next=await peekNextCounter('PL_GLOBAL','qas2_tickets','no');
    for(const x of list){btn.textContent=`Creating ${ok+fail+1} of ${list.length}…`;
      const row={...x.t,no:formatTicketRef(next,new Date(x.t.date+'T12:00:00'))};
      try{const res=await sbFetch('qas2_tickets','POST',row);x.state='done';x.on=false;x.newNo=row.no;x.errs=[];ok++;nos.push(row.no);next++;
        try{const c=await sbFetch('qas2_counters?month_key=eq.PL_GLOBAL&select=counter')||[];if(c.length)await sbFetch('qas2_counters?month_key=eq.PL_GLOBAL','PATCH',{counter:next-1});else await sbFetch('qas2_counters','POST',{month_key:'PL_GLOBAL',counter:next-1});}catch(e){}
        if(Array.isArray(res)&&res[0])(allTickets||[]).push(res[0]);}
      catch(e){x.state='bad';x.on=false;x.errs=['Not saved: '+String(e.message).slice(0,120)];fail++;if(/duplicate|unique/i.test(e.message))next++;}
      pliRender();const tr=document.querySelectorAll('#pli-body .pli-t2 tbody tr')[pliRows.indexOf(x)];if(tr)tr.scrollIntoView({block:'nearest'});}
  }catch(e){showToast('Import stopped: '+e.message,'error');}
  showToast(`${ok} ticket${ok===1?'':'s'} created${nos.length?': '+nos[0]+(nos.length>1?' → '+nos[nos.length-1]:''):''}${fail?' · '+fail+' failed (shown in red)':''}`,fail?'error':'success');
  btn.disabled=false;btn.textContent=old;pliRender();
  invalidateTicketsCache();invalidateDashboardCache();loadTickets(true);refreshDashboard(true);
}
// ── FORM ──
async function initForm(){
  window._formInit=1;
  const formDate=document.getElementById('f-date')?.value?new Date(document.getElementById('f-date').value):new Date();
  const no=await getNextNo(formDate);
  document.getElementById('f-no').value=no;
  document.getElementById('f-date').value=new Date().toISOString().split('T')[0];
  document.getElementById('f-deadline').value='';
  ['f-system','f-pid','f-kks','f-desc','f-action'].forEach(id=>document.getElementById(id).value='');
  document.getElementById('f-raised').value=currentUser?currentUser.name:'';
  document.getElementById('f-priority').value='A';
  document.getElementById('f-category').value='Design Deficiency';
  pendingPhotos=[];renderPhotoPreview();
  document.getElementById('photo-input').value='';
}
function clearForm(){initForm();}

async function registerTicket(){
  const validation=validateTicketForm();
  if(!validation.ok){
    showToast(validation.message,'error');
    const focusEl=document.getElementById(validation.focus);
    if(focusEl)focusEl.focus();
    return;
  }
  const sys=document.getElementById('f-system').value.trim();
  const desc=document.getElementById('f-desc').value.trim();
  const btn=document.getElementById('submit-btn');
  btn.disabled=true;btn.textContent='Saving...';
  try{
    const refDate=new Date(document.getElementById('f-date').value||new Date().toISOString().split('T')[0]);
    const next=await reserveNextCounter('PL_GLOBAL','qas2_tickets','no');
    const finalNo=formatTicketRef(next,refDate);
    document.getElementById('f-no').value=finalNo;
    const ticket={
      no:finalNo,
      date:document.getElementById('f-date').value||null,
      deadline:document.getElementById('f-deadline').value||null,
      priority:document.getElementById('f-priority').value,
      system_name:sys,
      category:document.getElementById('f-category').value,
      pid:document.getElementById('f-pid').value.trim(),
      kks:document.getElementById('f-kks').value.trim(),
      description:desc,
      action:document.getElementById('f-action').value.trim(),
      raised_by:document.getElementById('f-raised').value.trim(),
      raised_by_username:currentUser.username,
      status:'OPEN'
    };
    const [saved]=await sbFetch('qas2_tickets','POST',ticket);
    // Save photos (the ticket is kept even if photos fail)
    const ph=await saveTicketPhotos(saved.id,pendingPhotos);
    if(ph.failed) showToast('Ticket '+ticket.no+' saved, but '+ph.failed+' photo(s) failed to upload: '+String(ph.error&&ph.error.message||'').slice(0,120)+'. Open the ticket › Edit to add them again.','error');
    else showToast('Ticket '+ticket.no+' registered'+(ph.saved?' with '+ph.saved+' photo(s)':''),'success');
    if(ticket.priority==='A') offerWhatsApp(ticket);
    invalidateTicketsCache();
    invalidateDashboardCache();
    await initForm();
    switchTab('register');
    await loadTickets(true);
    refreshDashboard(true);
  }catch(e){showToast('Error: '+e.message,'error');}
  btn.disabled=false;btn.innerHTML='&#10003;&nbsp; Submit &amp; Register';
}

// ── LOAD TICKETS ──
function dataSig(rows){try{return (rows||[]).length+':'+JSON.stringify(rows);}catch(e){return String(Math.random());}}
let regRenderedSig='';
// skip a redraw when the same data with the same filters is already on screen
const _drawn={};
function sameAsDrawn(key,rows,extra,el){const d=_drawn[key];if(!el||!d||d.rows!==rows||d.k!==(extra||'')||d.len!==(rows?rows.length:0)||d.sig==null)return false;return dataSig(rows)===d.sig;}
function markDrawn(key,rows,extra){const d=_drawn[key]={rows,k:extra||'',len:rows?rows.length:0,sig:null};requestIdleTask(()=>{if(_drawn[key]===d)d.sig=dataSig(rows);},1500);}
function viewKey(sel){return [...document.querySelectorAll(sel)].map(e=>e.type==='checkbox'?e.checked:e.value).join('\u0001');}
async function loadTickets(force=false){
  const bodyEl=document.getElementById('register-body');
  if(!bodyEl)return;
  const hasCache=Array.isArray(ticketsCache) && ticketsCache.length;
  const hasFreshCache=hasCache && (Date.now()-ticketsLoadedAt)<TICKETS_CACHE_MS;
  if(!force && hasCache && !hasFreshCache){
    // stale: show what we have now, then refresh in the background
    const before=dataSig(ticketsCache);
    loadTicketsFrom(ticketsCache);
    fetchAllTickets(true).then(rows=>{if(dataSig(rows)!==before&&document.getElementById('view-register')?.classList.contains('active'))loadTicketsFrom(rows);}).catch(()=>{});
    return;
  }
  if(!hasCache || force){
    bodyEl.innerHTML='<div class="loading"><div class="loading-spinner"></div><br>Loading...</div>';
  }
  try{loadTicketsFrom(await fetchAllTickets(force)||[]);}
  catch(e){bodyEl.innerHTML='<div class="empty">Error loading tickets: '+e.message+'</div>';}
}
function loadTicketsFrom(rows){
  const bodyEl=document.getElementById('register-body');
  const fkey=viewKey('#filter-status,#filter-priority,#ticket-search,#filter-ticket-sort')+'|'+JSON.stringify(regQuick||null);
  if(sameAsDrawn('reg',rows,fkey,document.getElementById('register-tbody')))return;
  markDrawn('reg',rows,fkey);
  const fs=document.getElementById('filter-status')?.value||'';
  const fp=document.getElementById('filter-priority')?.value||'';
  try{
    const baseTickets=[...(rows||[])];
    let tickets=baseTickets;
    if(fp) tickets=tickets.filter(t=>String(t.priority||'')===fp);
    if(fs==='OPEN') tickets=tickets.filter(t=>t.status==='OPEN');
    else if(fs==='CLOSED') tickets=tickets.filter(t=>t.status==='CLOSED');
    else if(fs==='OVERDUE') tickets=tickets.filter(t=>isOverdue(t));
    const search=(document.getElementById('ticket-search')?.value||'').trim().toLowerCase();
    if(search) tickets=tickets.filter(t=>
      (t.no||'').toLowerCase().includes(search)||
      (t.system_name||'').toLowerCase().includes(search)||
      (t.kks||'').toLowerCase().includes(search)||
      (t.description||'').toLowerCase().includes(search)||
      (t.raised_by||'').toLowerCase().includes(search)||
      (t.pid||'').toLowerCase().includes(search)
    );
    tickets=applyRegQuick(tickets);
    renderRegQuick(baseTickets);
    const sortMode=(document.getElementById('filter-ticket-sort')?.value||'ref_desc');
    tickets=sortTicketsForRegister(tickets,sortMode);
    allTickets=tickets;
    updateMetrics(tickets);
    requestAnimationFrame(()=>renderRegister(tickets));
  }catch(e){bodyEl.innerHTML='<div class="empty">Error loading tickets: '+e.message+'</div>';}
}

function isOverdue(t){return t.status==='OPEN'&&t.deadline&&new Date(t.deadline)<new Date();}

function extractRefSequence(ref){
  const m=String(ref||'').match(/-(\d+)$/);
  return m?parseInt(m[1],10):0;
}

function comparePriority(a,b){
  const order={A:0,B:1,C:2};
  return (order[a.priority]??9)-(order[b.priority]??9);
}

function sortTicketsForRegister(tickets,sortMode){
  const items=[...tickets];
  if(sortMode==='ref_asc') return items.sort((a,b)=>extractRefSequence(a.no)-extractRefSequence(b.no));
  if(sortMode==='priority') return items.sort((a,b)=>comparePriority(a,b)||extractRefSequence(b.no)-extractRefSequence(a.no));
  if(sortMode==='deadline') return items.sort((a,b)=>{
    const ad=a.deadline?new Date(a.deadline).getTime():Number.MAX_SAFE_INTEGER;
    const bd=b.deadline?new Date(b.deadline).getTime():Number.MAX_SAFE_INTEGER;
    return ad-bd || comparePriority(a,b) || extractRefSequence(b.no)-extractRefSequence(a.no);
  });
  return items.sort((a,b)=>extractRefSequence(b.no)-extractRefSequence(a.no));
}

function updateMetrics(tickets){
  const open=tickets.filter(x=>x.status==='OPEN').length;
  const closed=tickets.filter(x=>x.status==='CLOSED').length;
  const overdue=tickets.filter(x=>isOverdue(x)).length;
  document.getElementById('m-total').textContent=tickets.length;
  document.getElementById('m-open').textContent=open;
  document.getElementById('m-closed').textContent=closed;
  document.getElementById('m-overdue').textContent=overdue;
  document.getElementById('cnt').textContent=tickets.length;
}

function renderRegister(tickets){
  const adminUser=isAdmin();
  const canModify=canManageTickets();
  const body=document.getElementById('register-body');
  if(!tickets.length){body.innerHTML='<div class="empty">No tickets found.</div>';return;}
  const pl={A:'A – Critical',B:'B – Operational',C:'C – Minor'};
  const sorted=[...tickets];
  const visibleCount=sorted.length;
  const openCount=sorted.filter(t=>t.status==='OPEN').length;
  const selectBar=visibleCount?`<div style="display:flex;align-items:center;justify-content:space-between;gap:10px;padding:8px 12px;background:#EEF2F8;border-radius:6px;margin-bottom:8px;font-size:11px;font-weight:600;color:#1F3864;flex-wrap:wrap">
    <div style="display:flex;align-items:center;gap:10px">
      <input type="checkbox" id="chk-tickets-all" onchange="toggleAllTickets(this.checked)" style="width:15px;height:15px;cursor:pointer">
      <label for="chk-tickets-all" style="cursor:pointer">Select tickets for Excel / Master Report (${visibleCount} visible, ${openCount} open)</label>
    </div>
    <div style="font-size:10px;color:#6B7280">Tip: selected tickets export to Excel; Master Report includes open selected tickets only.</div>
  </div>`:'';
  const rowHtml=t=>{
      const od=isOverdue(t);
      const statusTxt=t.status==='PRE-COMMISSIONING'?'PRE-COMMISSIONING':t.status; const statusCls=t.status==='OPEN'?'open':(t.status==='CLOSED'?'closed':'overdue');
      const sb=od?'<span class="badge overdue">OVERDUE</span>':`<span class="badge ${statusCls}">${statusTxt}</span>`;
      const cb=canModify?(t.status==='OPEN'?`<button class="btn sm success" onclick="closeTicket('${t.id}')">Close</button>`:`<button class="btn sm" onclick="reopenTicket('${t.id}')">Reopen</button>`):'';
      const eb=canModify?`<button class="btn sm" onclick="editTicket('${t.id}')" style="color:#1F3864;border-color:#d0dde8">Edit</button>`:'';
      const db=adminUser?`<button class="btn sm" onclick="deleteTicket('${t.id}','${t.no}')">&#x2715;</button>`:'';
      const ph=t._photoCount?'&#128247; '+t._photoCount:'–';
      const chk=`<input type="checkbox" class="ticket-chk" data-id="${t.id}" style="width:14px;height:14px;cursor:pointer">`;
      return `<tr${od?' class="overdue-row"':''}><td style="text-align:center">${chk}</td><td style="font-weight:700;color:#1F3864;font-size:11px;white-space:nowrap">${t.no||'–'}</td>
        <td><div style="font-weight:600;font-size:13px">${t.system_name||''}</div><div style="font-size:11px;color:#888;margin-top:2px">${t.description||''}</div>${tkMetaLine(t)}</td>
        <td><span class="badge pri-${(t.priority||'').toLowerCase()}">${pl[t.priority]||t.priority}</span></td>
        <td style="font-size:12px;color:#666;white-space:nowrap">${t.date||'–'}</td>
        <td style="font-size:12px;color:${od?'#FF6600':'#666'};font-weight:${od?'700':'400'};white-space:nowrap">${t.deadline||'–'}</td>
        <td>${sb}</td><td style="font-size:12px;color:#888">${ph}</td>
        <td><div style="display:flex;gap:4px;flex-wrap:wrap"><button class="btn sm" onclick="showDetail('${t.id}')">View</button>
          <button class="btn sm" onclick="printTicket('${t.id}')">PDF</button>
          <button class="btn sm whatsapp" onclick="sendWhatsApp(${JSON.stringify(t).replace(/"/g,'&quot;')})">WA</button>
          ${typeof crmRaiseFromTicket==='function'&&opCanEnter()?`<button class="btn sm" onclick="crmRaiseFromTicket('${t.id}')" title="Raise a Clarification Request from this item" style="color:#1E5A7A;border-color:#BFD5E3">CR</button>`:''}
          ${eb}${cb}${db}</div></td></tr>`;
    };
  const FIRST=innerWidth<700?30:60,CHUNK=120;
  const token=(renderRegister._tok=(renderRegister._tok||0)+1);
  body.innerHTML=selectBar+`<table><thead><tr><th style="width:32px"></th><th>Ticket No.</th><th>System / Description</th><th>Priority</th><th>Date Raised</th><th>Deadline</th><th>Status</th><th>Photos</th><th>Actions</th></tr></thead><tbody id="register-tbody">`+
    sorted.slice(0,FIRST).map(rowHtml).join('')+'</tbody></table>';
  let i=FIRST;
  if(i<sorted.length)body.insertAdjacentHTML('beforeend','<div id="register-more" class="lazy-more">Loading more tickets…</div>');
  const more=()=>{if(token!==renderRegister._tok||i>=sorted.length)return;const tb=document.getElementById('register-tbody');if(!tb)return;
    const allChk=document.getElementById('chk-tickets-all')?.checked;
    tb.insertAdjacentHTML('beforeend',sorted.slice(i,i+CHUNK).map(rowHtml).join(''));
    if(allChk)tb.querySelectorAll('.ticket-chk').forEach(c=>c.checked=true);
    i+=CHUNK;const s=document.getElementById('register-more');
    if(i<sorted.length){s.textContent='Loading more tickets… ('+i+' of '+sorted.length+')';lazyMore(s,more);}else if(s)s.remove();};
  if(i<sorted.length)lazyMore(document.getElementById('register-more'),more);
}

function toggleAllTickets(checked){
  document.querySelectorAll('.ticket-chk').forEach(cb=>cb.checked=checked);
}

function getSelectedRegisterTicketIds(){
  // rows further down may not be drawn yet: they follow the "select all" box
  const seen=new Map([...document.querySelectorAll('.ticket-chk')].map(c=>[c.dataset.id,c.checked]));
  const all=document.getElementById('chk-tickets-all')?.checked;
  return (allTickets||[]).map(t=>String(t.id)).filter(id=>seen.has(id)?seen.get(id):!!all);
}

async function closeTicket(id){
  try{
    requireRole('supervisor','Only supervisors or admins can close tickets.');
    await sbFetch('qas2_tickets?id=eq.'+id,'PATCH',{status:'CLOSED',date_closed:new Date().toISOString().split('T')[0]});
    showToast('Ticket closed','success');
    invalidateTicketsCache();
    invalidateDashboardCache();
    invalidateTicketDetailCache(id);
    await loadTickets(true);
    refreshDashboard(true);
  }catch(e){}
}
async function reopenTicket(id){
  try{
    requireRole('supervisor','Only supervisors or admins can reopen tickets.');
    await sbFetch('qas2_tickets?id=eq.'+id,'PATCH',{status:'OPEN',date_closed:null});
    showToast('Ticket reopened','success');
    invalidateTicketsCache();
    invalidateDashboardCache();
    invalidateTicketDetailCache(id);
    await loadTickets(true);
    refreshDashboard(true);
  }catch(e){}
}
async function deleteTicket(id,no){
  try{
    requireRole('admin','Only admins can delete tickets.');
    if(!confirm('Delete ticket '+no+'?'))return;
    await sbFetch('qas2_tickets?id=eq.'+id,'DELETE');
    showToast('Ticket deleted','success');
    invalidateTicketsCache();
    invalidateDashboardCache();
    invalidateTicketDetailCache(id);
    await loadTickets(true);
    refreshDashboard(true);
  }catch(e){}
}

async function showDetail(id){
  const [ticket, photoRows]=await Promise.all([fetchTicketById(id,false), fetchTicketPhotosById(id,false)]);
  if(!ticket)return;
  const photos=(photoRows||[]).map(p=>p.photo_data?{photo_data:p.photo_data}:p).filter(Boolean);
  const adminUser=isAdmin();
  const canModify=canManageTickets();
  const pl={A:'A – Safety Critical',B:'B – Operational',C:'C – Minor'};
  const od=isOverdue(ticket);
  const imgs=photos&&photos.length?`<div style="margin-bottom:12px"><div class="detail-label" style="margin-bottom:5px">Photos (${photos.length})</div><div class="modal-photos">${photos.map(p=>`<img src="${p.photo_data}" onclick="openLightbox('${p.photo_data}')">` ).join('')}</div></div>`:'';
  document.getElementById('modal-title').textContent=ticket.no+(od?' 🔴 OVERDUE':'');
  document.getElementById('modal-body').innerHTML=`
    <div class="detail-grid">
      <div class="detail-label">System</div><div>${ticket.system_name||'–'}</div>
      <div class="detail-label">Category</div><div>${ticket.category||'–'}</div>
      <div class="detail-label">Priority</div><div><span class="badge pri-${(ticket.priority||'').toLowerCase()}">${pl[ticket.priority]||ticket.priority}</span></div>
      <div class="detail-label">Status</div><div><span class="badge ${od?'overdue':ticket.status==='OPEN'?'open':ticket.status==='CLOSED'?'closed':'overdue'}">${od?'OVERDUE':(ticket.status==='PRE-COMMISSIONING'?'PRE-COMMISSIONING':ticket.status)}</span></div>
      <div class="detail-label">P&amp;ID Ref</div><div>${ticket.pid||'–'}</div>
      <div class="detail-label">KKS Tags</div><div>${ticket.kks||'–'} <span id="tk-pid"></span></div>
      <div class="detail-label">Raised By</div><div>${ticket.raised_by||'–'}</div>
      <div class="detail-label">Date Raised</div><div>${ticket.date||'–'}</div>
      <div class="detail-label">Target Close</div><div>${ticket.deadline||'–'}</div>
      <div class="detail-label">Date Closed</div><div>${ticket.date_closed||'–'}</div>
    </div>
    <div style="margin-bottom:12px"><div class="detail-label" style="margin-bottom:5px">Description</div>
      <div style="font-size:13px;line-height:1.6;background:#F9F9F9;padding:11px;border-radius:6px;border:1px solid #eee">${ticket.description||'–'}</div></div>
    <div style="margin-bottom:14px"><div class="detail-label" style="margin-bottom:5px">Required Corrective Action</div>
      <div style="font-size:13px;line-height:1.6;background:#F9F9F9;padding:11px;border-radius:6px;border:1px solid #eee">${ticket.action||'–'}</div></div>
    ${imgs}
    <div id="tk-cr" class="tk-cr"><span>Clarification:</span> …</div>
    <div id="tk-log" class="tk-log"><div class="tk-empty">Loading follow-up log…</div></div>
    <div style="display:flex;gap:8px;justify-content:flex-end;flex-wrap:wrap">
      <button class="btn whatsapp" onclick="sendWhatsApp(${JSON.stringify(ticket).replace(/'/g,'\\&apos;')})">WA</button>
      ${canModify&&ticket.status==='OPEN'?`<button class="btn success" onclick="closeTicket('${ticket.id}');closeModal()">Mark as Closed</button>`:''}
      ${canModify&&ticket.status==='CLOSED'?`<button class="btn" onclick="reopenTicket('${ticket.id}');closeModal()">Reopen</button>`:''}
      <button class="btn no-print" onclick="printTicket('${ticket.id}')">&#128438; Print / PDF</button>
      <button class="btn" onclick="closeModal()">Close</button>
    </div>`;
  document.getElementById('modal-bg').classList.add('show');
   if(ticket.kks)pidKksLinks(ticket.kks).then(ks=>{const el=document.getElementById('tk-pid');if(el&&ks.length)el.innerHTML=ks.map(k=>`<button type="button" class="pid-lnk" onclick="pidFindAsk('${k}')" title="Open ${k} on the P&ID">P&amp;ID ↗ ${k}</button>`).join(' ');}).catch(()=>{});
  tkLoadLog(ticket);
  if(typeof crmTicketBox==='function')crmTicketBox(ticket);
}

function closeModal(){document.getElementById('modal-bg').classList.remove('show');}

async function editTicket(id){
  try{requireRole('supervisor','Only supervisors or admins can edit tickets.');}catch(e){return;}
  const [ticket, photos]=await Promise.all([fetchTicketById(id,false), fetchTicketPhotosById(id,false)]);
  if(!ticket)return;
  document.getElementById('edit-no').textContent=ticket.no;
  document.getElementById('edit-id').value=ticket.id;
  document.getElementById('e-date').value=ticket.date||'';
  document.getElementById('e-deadline').value=ticket.deadline||'';
  document.getElementById('e-priority').value=ticket.priority||'A';
  document.getElementById('e-system').value=ticket.system_name||'';
  document.getElementById('e-category').value=ticket.category||'Design Deficiency';
  document.getElementById('e-pid').value=ticket.pid||'';
  document.getElementById('e-kks').value=ticket.kks||'';
  document.getElementById('e-desc').value=ticket.description||'';
  document.getElementById('e-action').value=ticket.action||'';
  document.getElementById('e-raised').value=ticket.raised_by||'';
  document.getElementById('e-status').value=ticket.status||'OPEN';
  editTicketExistingPhotos=(photos||[]).map(p=>({id:p.id,photo_data:p.photo_data}));
  editTicketNewPhotos=[];
  renderEditTicketPhotoPreview();
  document.getElementById('edit-photo-input').value='';
  document.getElementById('edit-modal-bg').classList.add('show');
}

async function saveEditTicket(){
  const id=document.getElementById('edit-id').value;
  const status=document.getElementById('e-status').value;
  const update={
    date:document.getElementById('e-date').value||null,
    deadline:document.getElementById('e-deadline').value||null,
    priority:document.getElementById('e-priority').value,
    system_name:document.getElementById('e-system').value.trim(),
    category:document.getElementById('e-category').value,
    pid:document.getElementById('e-pid').value.trim(),
    kks:document.getElementById('e-kks').value.trim(),
    description:document.getElementById('e-desc').value.trim(),
    action:document.getElementById('e-action').value.trim(),
    raised_by:document.getElementById('e-raised').value.trim(),
    status,
    date_closed:status==='CLOSED'?new Date().toISOString().split('T')[0]:null
  };
  await sbFetch('qas2_tickets?id=eq.'+id,'PATCH',update);
  const currentPhotos=await sbFetch('qas2_photos?ticket_id=eq.'+id+'&select=id');
  const keepIds=new Set(editTicketExistingPhotos.map(p=>String(p.id)));
  for(const p of (currentPhotos||[])){
    if(!keepIds.has(String(p.id))){
      await sbFetch('qas2_photos?id=eq.'+p.id,'DELETE');
    }
  }
  const ph=await saveTicketPhotos(id,editTicketNewPhotos);
  closeEditModal();
  if(ph.failed) showToast('Ticket updated, but '+ph.failed+' photo(s) failed to upload: '+String(ph.error&&ph.error.message||'').slice(0,120),'error');
  else showToast('Ticket updated','success');invalidateTicketsCache();invalidateDashboardCache();invalidateTicketDetailCache(id);await loadTickets(true);refreshDashboard(true);
}
// ── DASHBOARD ──
let _charts={};
function destroyCharts(){Object.values(_charts).forEach(c=>{try{c.destroy();}catch(e){}}); _charts={};}

async function renderDashboard(force=false){
  if(!document.getElementById('view-dashboard')?.classList.contains('active'))return;
  plantSummary.show(force);
  try{
    const hasFreshCache=Array.isArray(dashboardCacheTickets) && dashboardCacheTickets.length && (Date.now()-dashboardLoadedAt)<DASHBOARD_CACHE_MS;
    const cached=!force&&Array.isArray(ticketsCache)&&ticketsCache.length?ticketsCache:null;
    if(!hasFreshCache&&!force&&cached&&!renderDashboard._bg){
      // draw now from the tickets we already have, then refresh in the background
      const before=dataSig(cached);renderDashboard._bg=true;
      fetchAllTickets(true).then(rows=>{renderDashboard._bg=false;if(dataSig(rows)!==before){dashboardCacheTickets=null;renderDashboard();}}).catch(()=>{renderDashboard._bg=false;});
    }
    const all=hasFreshCache && !force ? dashboardCacheTickets : (cached&&!force?[...cached]:[...(await fetchAllTickets(force)||[])]);
    dashboardCacheTickets=all;dashboardLoadedAt=Date.now();
    dbFillFilters(all);
    const t=dbApplyFilters(all);
    const open=t.filter(x=>x.status==='OPEN'),closed=t.filter(x=>x.status==='CLOSED');
    const overdue=open.filter(isOverdue),noTarget=open.filter(x=>!x.deadline),stale=open.filter(x=>tkDaysSinceUpdate(x)>=TK_STALE_DAYS);
    const ages=open.map(tkAge).filter(a=>a!=null);const avgAge=ages.length?Math.round(ages.reduce((a,b)=>a+b,0)/ages.length):0;
    const wk=Date.now()-7*864e5;
    const openedWk=t.filter(x=>tkTime(x.date||x.created_at)>=wk).length,closedWk=t.filter(x=>x.date_closed&&tkTime(x.date_closed)>=wk).length;
    const rate=t.length?Math.round(closed.length*100/t.length):0;
    const tile=(val,lbl,sub,go,cls='')=>`<button type="button" class="db-kpi ${cls}" onclick='dbGo(${JSON.stringify(go)})'><span class="db-kpi-v">${val}</span><span class="db-kpi-l">${lbl}</span>${sub?`<span class="db-kpi-s">${sub}</span>`:''}</button>`;
    document.getElementById('db-kpis').innerHTML=
      tile(open.length,'Open',`of ${t.length} tickets`,{status:'OPEN',label:'Open tickets'},'red')+
      tile(closed.length,'Closed',`${closedWk} closed this week`,{status:'CLOSED',label:'Closed tickets'},'green')+
      tile(rate+'%','Closure rate',`${openedWk} opened this week`,{label:'All tickets'},rate>=50?'green':'amber')+
      tile(avgAge+' d','Average age of open tickets',ages.length?`oldest ${Math.max(...ages)} days`:'',{quick:'old90',label:'Open more than 90 days'})+
      tile(overdue.length,'Overdue','past target close date',{status:'OVERDUE',label:'Overdue tickets'},overdue.length?'red':'')+
      tile(noTarget.length,'No target close date','overdue cannot be tracked',{quick:'notarget',label:'Open with no target close date'},noTarget.length?'amber':'')+
      tile(stale.length,`No update in ${TK_STALE_DAYS}+ days`,'open tickets needing follow-up',{quick:'stale',label:'Open with no update in '+TK_STALE_DAYS+'+ days'},stale.length?'amber':'')+
      tile(open.filter(x=>x.priority==='A').length,'Open Priority A','safety critical',{quick:'pa',label:'Open Priority A'},'red');
    // Priority A list (oldest first, compact)
    const pa=open.filter(x=>x.priority==='A').sort((a,b)=>(tkAge(b)||0)-(tkAge(a)||0));
    document.getElementById('db-pa-n').textContent=pa.length;
    const paBox=document.getElementById('db-pa');
    const paRow=x=>`<button type="button" class="db-tk" onclick="showDetail('${x.id}')"><span class="db-tk-no">${escapeHtml(x.no||'')}</span><span class="db-tk-sys">${escapeHtml(x.system_name||'')}<small>${escapeHtml(String(x.description||'').slice(0,90))}</small></span><span class="db-tk-age ${isOverdue(x)?'od':''}">${tkAge(x)??'–'} d</span></button>`;
    paBox.innerHTML=pa.length?pa.slice(0,6).map(paRow).join('')+(pa.length>6?`<button type="button" class="btn sm" style="margin-top:8px" onclick='dbGo({quick:"pa"})'>Show all ${pa.length} in Register →</button>`:''):'<div class="db-empty">No open Priority A tickets 🎉</div>';
    if(!window.Chart){try{await loadLib('chart');}catch(e){console.warn(e.message);return;}if(!document.getElementById('view-dashboard')?.classList.contains('active'))return;}
    destroyCharts();
    const fontC='#374151',grid='#EEF0F3';
    Chart.defaults.font.family='Inter,Segoe UI,Arial,sans-serif';Chart.defaults.color=fontC;
    // Aging
    const buckets=[['0–30 days',0,30],['31–60 days',31,60],['61–90 days',61,90],['91–180 days',91,180],['180+ days',181,1e9]];
    const bc=buckets.map(b=>open.filter(x=>{const a=tkAge(x);return a!=null&&a>=b[1]&&a<=b[2];}).length);
    _charts.aging=new Chart(document.getElementById('chart-aging'),{type:'bar',data:{labels:buckets.map(b=>b[0]),datasets:[{label:'Open tickets',data:bc,backgroundColor:['#7FB3E0','#4A8FCC','#F2B33D','#EA7A3B','#C00000'],borderRadius:5}]},
      options:{responsive:true,maintainAspectRatio:false,plugins:{legend:{display:false}},scales:{y:{beginAtZero:true,ticks:{precision:0},grid:{color:grid}},x:{grid:{display:false}}},
      onClick:(e,els)=>{if(els.length){const b=buckets[els[0].index];dbGo({status:'OPEN',ageMin:b[1],ageMax:b[2],label:'Open '+b[0]});}},onHover:dbCursor}});
    // Weekly opened vs closed
    const weeks=[];const now=new Date();const day=(now.getDay()+6)%7;const monday=new Date(now.getFullYear(),now.getMonth(),now.getDate()-day);
    for(let i=11;i>=0;i--){const s=new Date(monday.getTime()-i*7*864e5);weeks.push([s.getTime(),s.getTime()+7*864e5,s]);}
    const inW=(d,w)=>{const x=tkTime(d);return x>=w[0]&&x<w[1];};
    _charts.weekly=new Chart(document.getElementById('chart-weekly'),{type:'bar',data:{labels:weeks.map(w=>w[2].toLocaleDateString('en-GB',{day:'2-digit',month:'short'})),
      datasets:[{label:'Opened',data:weeks.map(w=>t.filter(x=>inW(x.date||x.created_at,w)).length),backgroundColor:'#C00000',borderRadius:4},{label:'Closed',data:weeks.map(w=>t.filter(x=>x.date_closed&&inW(x.date_closed,w)).length),backgroundColor:'#3BB273',borderRadius:4}]},
      options:{responsive:true,maintainAspectRatio:false,plugins:{legend:{position:'bottom',labels:{boxWidth:10}}},scales:{y:{beginAtZero:true,ticks:{precision:0},grid:{color:grid}},x:{grid:{display:false}}}}});
    // Status (open on time / overdue / closed — no double counting)
    const onTime=open.length-overdue.length;
    _charts.status=new Chart(document.getElementById('chart-status'),{type:'doughnut',data:{labels:['Open – on time / no date','Open – overdue','Closed'],datasets:[{data:[onTime,overdue.length,closed.length],backgroundColor:['#4A8FCC','#C00000','#3BB273'],borderWidth:0}]},
      options:{responsive:true,maintainAspectRatio:false,cutout:'62%',plugins:{legend:{position:'bottom',labels:{boxWidth:10}}},onClick:(e,els)=>{if(els.length)dbGo([{status:'OPEN',quick:'ontime'},{status:'OVERDUE'},{status:'CLOSED'}][els[0].index]);},onHover:dbCursor}});
    // By system (normalized)
    const groups=dbSystemGroups(open);const top=groups.slice(0,10);
    _charts.sys=new Chart(document.getElementById('chart-system'),{type:'bar',data:{labels:top.map(g=>g.label.length>34?g.label.slice(0,33)+'…':g.label),datasets:[
      {label:'Overdue',data:top.map(g=>g.items.filter(isOverdue).length),backgroundColor:'#C00000',borderRadius:3},
      {label:'Open',data:top.map(g=>g.items.filter(x=>!isOverdue(x)).length),backgroundColor:'#4A8FCC',borderRadius:3}]},
      options:{indexAxis:'y',responsive:true,maintainAspectRatio:false,plugins:{legend:{position:'bottom',labels:{boxWidth:10}}},scales:{x:{stacked:true,beginAtZero:true,ticks:{precision:0},grid:{color:grid}},y:{stacked:true,grid:{display:false}}},
      onClick:(e,els)=>{if(els.length){const g=top[els[0].index];dbGo({status:'OPEN',sysKey:g.key,label:'Open – '+g.label});}},onHover:dbCursor}});
    // Responsible (or raised-by when no responsible yet)
    const hasResp=open.some(x=>x.responsible);
    document.getElementById('db-side-title').textContent=hasResp?'Open by responsible party':'Open by raised by';
    const rk={};open.forEach(x=>{const k=(hasResp?x.responsible:x.raised_by)||'Not assigned';rk[k]=(rk[k]||0)+1;});
    const rks=Object.keys(rk).sort((a,b)=>rk[b]-rk[a]).slice(0,10);
    _charts.resp=new Chart(document.getElementById('chart-resp'),{type:'bar',data:{labels:rks,datasets:[{label:'Open tickets',data:rks.map(k=>rk[k]),backgroundColor:'#1F3864',borderRadius:3}]},
      options:{indexAxis:'y',responsive:true,maintainAspectRatio:false,plugins:{legend:{display:false}},scales:{x:{beginAtZero:true,ticks:{precision:0},grid:{color:grid}},y:{grid:{display:false}}},
      onClick:(e,els)=>{if(els.length){const k=rks[els[0].index];dbGo(hasResp?{status:'OPEN',resp:k==='Not assigned'?'__none':k,label:'Open – '+k}:{status:'OPEN',search:k==='Not assigned'?'':k});}},onHover:dbCursor}});
    // Priority & category (open)
    const pr=['A','B','C'];
    _charts.priority=new Chart(document.getElementById('chart-priority'),{type:'doughnut',data:{labels:['A – Safety critical','B – Operational','C – Minor'],datasets:[{data:pr.map(p=>open.filter(x=>x.priority===p).length),backgroundColor:['#C00000','#F2B33D','#3BB273'],borderWidth:0}]},
      options:{responsive:true,maintainAspectRatio:false,cutout:'62%',plugins:{legend:{position:'bottom',labels:{boxWidth:10}}},onClick:(e,els)=>{if(els.length)dbGo({status:'OPEN',priority:pr[els[0].index]});},onHover:dbCursor}});
    const cat={};open.forEach(x=>{const k=x.category||'Other';cat[k]=(cat[k]||0)+1;});const ck=Object.keys(cat).sort((a,b)=>cat[b]-cat[a]);
    _charts.category=new Chart(document.getElementById('chart-category'),{type:'doughnut',data:{labels:ck,datasets:[{data:ck.map(k=>cat[k]),backgroundColor:['#1F3864','#4A8FCC','#7FB3E0','#F2B33D','#EA7A3B','#6B4FBB','#9CA3AF'],borderWidth:0}]},
      options:{responsive:true,maintainAspectRatio:false,cutout:'62%',plugins:{legend:{position:'bottom',labels:{boxWidth:10}}}}});
    const f=[document.getElementById('db-period').selectedOptions[0]?.text,document.getElementById('db-priority').value&&'Priority '+document.getElementById('db-priority').value,document.getElementById('db-system').selectedOptions[0]?.value&&document.getElementById('db-system').selectedOptions[0].text,document.getElementById('db-resp').value].filter(x=>x&&x!=='All time');
    document.getElementById('db-sub').textContent=(f.length?'Filtered: '+f.join(' · ')+' — ':'')+'Click any number, bar or ticket to open the matching tickets in the Register.';
  }catch(e){console.error('Dashboard error:',e);}
}

function refreshDashboard(force=false){
  if(canViewDashboard()&&document.getElementById('view-dashboard')?.classList.contains('active'))renderDashboard(force);
}

// ── USERS ──
const UM_ROLES=[['admin','Admin','#C00000','Full access to everything'],['supervisor','Supervisor','#375623','Everything except managing users & deleting'],['user','User','#6B7280','Raise tickets & submit daily reports'],['viewer','Viewer','#555','View dashboard, documents & O&M only']];
// what each role can do (admin = everything) — kept in one place so the table always matches the site
const UM_PERMS=[
  ['Dashboard','View dashboard & charts',['admin','supervisor','user','viewer']],
  ['Punch List','Raise new tickets',['admin','supervisor','user']],
  ['Punch List','See the register',['admin','supervisor','user']],
  ['Punch List','Edit, close & reopen tickets',['admin','supervisor']],
  ['Punch List','Approve / reject tickets (Approvals)',['admin','supervisor']],
  ['Punch List','Delete tickets',['admin']],
  ['Daily Report','Submit daily reports',['admin','supervisor','user']],
  ['Daily Report','Edit / update any report',['admin','supervisor']],
  ['Daily Report','Compile master report',['admin','supervisor']],
  ['Daily Report','Delete reports',['admin']],
  ['Daily Report','Print / PDF / Excel',['admin','supervisor','user']],
  ['Documents','View & download',['admin','supervisor','user','viewer']],
  ['Documents','Upload & edit',['admin','supervisor']],
  ['Documents','Delete',['admin']],
  ['O&M Library','View',['admin','supervisor','user','viewer']],
  ['O&M Library','Add, edit, move & attach files',['admin','supervisor']],
  ['O&M Library','Delete',['admin']],
  ['Admin','Manage users & roles (add, disable, delete)',['admin']],
  ['Admin','Activity log',['admin']],
  ['Admin','File storage & backups',['admin']]];
let umUsers=[],umRole='';
async function loadUsers(){
  try{smInit();}catch(e){}
  try{requireRole('admin','Only admins can access user management.');}catch(e){return;}
  const box=document.getElementById('users-list');
  if(!umUsers.length)box.innerHTML='<div class="loading"><div class="loading-spinner"></div><br>Loading...</div>';
  try{umUsers=await coreProfiles('order=created_at.asc');}
  catch(e){box.innerHTML='<div class="empty">Error loading users: '+escapeHtml(e.message)+'</div>';return;}
  umRender();
  try{alInit();}catch(e){}
}
function umSetRole(r){umRole=umRole===r?'':r;umRender();}
async function umToggleActive(id){
  try{requireRole('admin','Only admins can change accounts.');}catch(e){return;}
  const u=umUsers.find(x=>String(x.id)===String(id));if(!u)return;
  const off=u.active===false;
  if(!off&&(u.username==='admin'||(currentUser&&String(currentUser.id)===String(u.id))||(u.role==='admin'&&umUsers.filter(x=>x.role==='admin'&&x.active!==false).length<=1))){showToast('This account is protected.','error');return;}
  if(!off&&!confirm('Disable '+(u.name||u.username)+'?\n\nThey will not be able to sign in. Their tickets and reports stay. You can enable the account again at any time.'))return;
  try{await sbFetch('qas2_users?id=eq.'+id,'PATCH',{active:off});showToast(off?'Account enabled':'Account disabled');loadUsers();}
  catch(e){showToast(/active/.test(e.message)?'Run qas2_audit_users_setup.sql in Supabase first (adds the "active" column).':'Error: '+e.message,'error');}
}
function umRender(){
  const box=document.getElementById('users-list');if(!box)return;
  const q=(document.getElementById('um-q')?.value||'').trim().toLowerCase();
  const count=r=>umUsers.filter(u=>u.role===r).length;
  const chips=document.getElementById('um-chips');
  if(chips)chips.innerHTML=`<button type="button" class="um-chip ${umRole?'':'on'}" onclick="umSetRole('')">All <b>${umUsers.length}</b></button>`+
    UM_ROLES.map(([k,l,c])=>`<button type="button" class="um-chip ${umRole===k?'on':''}" style="--c:${c}" onclick="umSetRole('${k}')"><i></i>${l} <b>${count(k)}</b></button>`).join('');
  const list=umUsers.filter(u=>(!umRole||u.role===umRole)&&(!q||String(u.name||'').toLowerCase().includes(q)||String(u.username||'').toLowerCase().includes(q)));
  const admins=umUsers.filter(u=>u.role==='admin'&&u.active!==false).length;
  const R=Object.fromEntries(UM_ROLES.map(x=>[x[0],x]));
  box.innerHTML=(list.length?`<div class="um-table-wrap"><table class="um-table"><thead><tr><th>Name</th><th>Username</th><th>Role</th><th>Can do</th><th>Added</th><th></th></tr></thead><tbody>${list.map(u=>{
      const r=R[u.role]||[u.role,u.role,'#888',''];const me=currentUser&&String(currentUser.id)===String(u.id);
      const lastAdmin=u.role==='admin'&&u.active!==false&&admins<=1;
      const noDel=u.username==='admin'||me||lastAdmin;const off=u.active===false;
      const why=u.username==='admin'?'Main admin account':me?'You are signed in as this user':lastAdmin?'At least one admin must remain':'';
      return `<tr class="${off?'um-off':''}">
        <td data-l="Name"><div class="um-name"><span class="um-av" style="background:${r[2]}">${escapeHtml(String(u.name||'?').split(/\s+/).slice(0,2).map(x=>x[0]||'').join('').toUpperCase())}</span><b>${escapeHtml(u.name||'')}</b>${me?'<span class="um-me">You</span>':''}</div></td>
        <td data-l="Username"><code>@${escapeHtml(u.username||'')}</code></td>
        <td data-l="Role"><span class="role-badge" style="background:${r[2]};display:inline-block">${escapeHtml(String(r[1]).toUpperCase())}</span>${off?'<span class="um-dis">DISABLED</span>':''}</td>
        <td data-l="Can do" class="um-can">${escapeHtml(r[3])}</td>
        <td data-l="Added">${u.created_at?escapeHtml(formatDateTime(u.created_at).split(',')[0]):'—'}</td>
        <td class="um-act"><button class="btn sm" type="button" onclick="editUser('${escapeHtml(String(u.id))}')">Edit</button>${noDel?'':`<button class="btn sm" type="button" onclick="umToggleActive('${escapeHtml(String(u.id))}')">${off?'Enable':'Disable'}</button>`}${noDel?`<span class="um-prot" title="${escapeHtml(why)}">🔒 Protected</span>`:`<button class="btn sm danger" type="button" onclick="deleteUser('${escapeHtml(String(u.id))}')">Delete</button>`}</td></tr>`;}).join('')}</tbody></table></div>`
    :'<div class="empty">No users match.</div>')+umPermTable();
}
function umPermTable(){
  const roles=UM_ROLES;let last='';
  return `<details class="um-perms"><summary>What each role can do (click to show)</summary><div class="um-table-wrap"><table class="um-ptable"><thead><tr><th>Area</th><th>Permission</th>${roles.map(([k,l,c])=>`<th style="color:${c}">${l}</th>`).join('')}</tr></thead><tbody>${UM_PERMS.map(([a,p,who,note])=>{const first=a!==last;last=a;
      return `<tr class="${first?'um-first':''}"><td>${first?escapeHtml(a):''}</td><td>${escapeHtml(p)}${note?`<small>${escapeHtml(note)}</small>`:''}</td>${roles.map(([k])=>`<td class="um-y">${who.includes(k)?'<span class="um-ok" aria-label="yes">✓</span>':'<span class="um-no" aria-label="no">–</span>'}</td>`).join('')}</tr>`;}).join('')}</tbody></table></div>
    <p class="um-note">Admins always have every permission and can open every tab. Supervisors see every tab except Manage Users.</p></details>`;
}

function showAddUser(){
  try{requireRole('admin','Only admins can add users.');}catch(e){return;}editingUserId=null;document.getElementById('user-modal-title').textContent='Add New User';['u-name','u-user','u-pass'].forEach(id=>document.getElementById(id).value='');document.getElementById('u-role').value='user';const hint=document.getElementById('u-pass-hint');if(hint)hint.textContent='';const mc=document.getElementById('u-mustchange');if(mc)mc.checked=true;document.getElementById('user-modal-bg').classList.add('show');}
function editUser(id){
  try{requireRole('admin','Only admins can edit users.');}catch(e){return;}
  const u=umUsers.find(x=>String(x.id)===String(id));if(!u)return;
  editingUserId=id;document.getElementById('user-modal-title').textContent='Edit User — '+(u.name||'');
  document.getElementById('u-name').value=u.name||'';document.getElementById('u-user').value=u.username||'';document.getElementById('u-pass').value='';document.getElementById('u-role').value=u.role||'user';
  const hint=document.getElementById('u-pass-hint');if(hint)hint.textContent='Leave empty to keep the current password.';const mc=document.getElementById('u-mustchange');if(mc)mc.checked=true;
  document.getElementById('user-modal-bg').classList.add('show');}
async function saveUser(){
  try{requireRole('admin','Only admins can save user changes.');}catch(e){return;}
  const name=document.getElementById('u-name').value.trim(),username=document.getElementById('u-user').value.trim(),pass=document.getElementById('u-pass').value,role=document.getElementById('u-role').value;
  if(!name||!username){showToast('Name and username are required.','error');return;}
  if(!editingUserId&&!pass){showToast('Password is required for a new user.','error');return;}
  if(umUsers.some(u=>String(u.username).toLowerCase()===username.toLowerCase()&&String(u.id)!==String(editingUserId))){showToast('That username is already used.','error');return;}
  const before=umUsers.find(u=>String(u.id)===String(editingUserId));
  if(before&&before.role==='admin'&&role!=='admin'&&umUsers.filter(u=>u.role==='admin').length<=1){showToast('At least one admin must remain.','error');return;}
  if(before&&currentUser&&String(before.id)===String(currentUser.id)&&role!=='admin'&&!confirm('You are removing your own admin rights. You will lose access to this page. Continue?'))return;
  try{
    const must=!!document.getElementById('u-mustchange')?.checked;
    const withMust=o=>pwHasCol?{...o,must_change_password:must}:o;
    const send=async(path,method,o)=>{try{return await sbFetch(path,method,o);}catch(e){if(/must_change_password/.test(e.message)){pwHasCol=false;const c={...o};delete c.must_change_password;return await sbFetch(path,method,c);}throw e;}};
    if(editingUserId){const update={name,username,role};if(pass)Object.assign(update,withMust({password:pass}));await send('qas2_users?id=eq.'+editingUserId,'PATCH',update);showToast('User updated');}
    else{await send('qas2_users','POST',withMust({name,username,password:pass,role}));showToast('User added: '+name);}
    closeUserModal();loadUsers();
  }catch(e){alert('Error: '+e.message);}
}
async function deleteUser(id){
  try{requireRole('admin','Only admins can delete users.');}catch(e){return;}
  const u=umUsers.find(x=>String(x.id)===String(id));if(!u)return;
  if(u.username==='admin'||(currentUser&&String(currentUser.id)===String(u.id))||(u.role==='admin'&&umUsers.filter(x=>x.role==='admin').length<=1)){showToast('This account is protected.','error');return;}
  if(!confirm('Delete user '+(u.name||u.username)+'?\n\nThey will not be able to sign in. Their tickets and reports stay.'))return;
  try{await sbFetch('qas2_users?id=eq.'+id,'DELETE');showToast('User deleted');loadUsers();}catch(e){showToast('Error: '+e.message,'error');}}
function closeUserModal(){document.getElementById('user-modal-bg').classList.remove('show');}

// ── APPROVALS ──
async function loadPLApprovalCount(){
  try{
    const pending=await sbFetch('qas2_approvals?status=eq.Pending&select=id');
    const count=pending?pending.length:0;
    const bell=document.getElementById('pl-approval-bell');
    const cnt=document.getElementById('pl-approval-count');
    const tabCnt=document.getElementById('pl-tab-cnt');
    if(bell)bell.style.display=count>0&&isSupervisor()?'flex':'none';
    if(cnt){cnt.textContent=count;cnt.style.display=count>0?'inline-block':'none';}
    if(tabCnt){tabCnt.textContent=count;tabCnt.style.display=count>0?'inline-block':'none';}
  }catch(e){}
}

async function loadPLApprovals(){
  try{requireRole('supervisor','Only supervisors or admins can access approvals.');}catch(e){return;}
  const filter=document.getElementById('pl-approval-filter')?.value||'Pending';
  const body=document.getElementById('pl-approvals-body');
  if(!body)return;
  body.innerHTML='<div class="loading"><div class="loading-spinner"></div><br>Loading...</div>';
  let q='qas2_approvals?select=*&order=created_at.desc';
  if(filter)q+='&status=eq.'+filter;
  const approvals=await sbFetch(q);
  loadPLApprovalCount();
  if(!approvals||!approvals.length){body.innerHTML='<div class="empty">No '+filter.toLowerCase()+' approvals</div>';return;}
  const typeLabels={ticket_close:'Close Ticket',ticket_edit:'Edit Ticket',equipment_add:'Add Equipment',equipment_edit:'Edit Equipment',checklist_update:'Checklist Update'};
  body.innerHTML=approvals.map(a=>{
    const old_v=a.old_value||{},new_v=a.new_value||{};
    const changed=Object.keys(new_v).filter(k=>old_v[k]!==undefined&&String(old_v[k])!==String(new_v[k]));
    const diffHtml=changed.length?'<div class="approval-diff">'+changed.map(k=>`<div class="diff-row"><span class="diff-label">${k}:</span><span class="diff-old">${old_v[k]||'–'}</span><span style="margin:0 6px;color:#888">→</span><span class="diff-new">${new_v[k]||'–'}</span></div>`).join('')+'</div>':'';
    return `<div class="approval-card ${a.status.toLowerCase()}">
      <div style="display:flex;justify-content:space-between;align-items:flex-start;margin-bottom:10px">
        <div><div style="font-size:13px;font-weight:700">${typeLabels[a.request_type]||a.request_type}</div>
        <div style="font-size:12px;color:#555;margin-top:3px">${a.ref_label||a.description||''}</div>
        <div class="approval-meta">Requested by <strong>${a.requested_by}</strong> | ${new Date(a.created_at).toLocaleDateString('en-GB',{day:'2-digit',month:'short',year:'numeric'})}</div></div>
        <span class="badge ${a.status==='Pending'?'open':a.status==='Approved'?'closed':'open'}">${a.status}</span>
      </div>
      ${diffHtml}
      ${a.status==='Rejected'&&a.rejection_reason?`<div style="background:#FFF5F5;padding:8px;border-radius:6px;font-size:12px;color:#C00000;margin-top:8px"><strong>Rejection reason:</strong> ${a.rejection_reason}</div>`:''}
      ${a.status==='Pending'?`<div style="margin-top:12px;display:flex;gap:8px;flex-wrap:wrap">
        <button class="btn success sm" onclick="approvePLRequest('${a.id}')">✓ Approve</button>
        <input type="text" placeholder="Rejection reason..." id="pl-reject-${a.id}" style="flex:1;min-width:180px;padding:6px 10px;border:1px solid #ccc;border-radius:6px;font-family:Arial;font-size:12px">
        <button class="btn danger sm" onclick="rejectPLRequest('${a.id}')">✗ Reject</button>
      </div>`:''}
    </div>`;
  }).join('');
}

async function approvePLRequest(id){
  try{requireRole('supervisor','Only supervisors or admins can approve changes.');}catch(e){return;}
  const a=await sbFetch('qas2_approvals?id=eq.'+id+'&select=*');
  if(!a||!a.length)return;
  const req=a[0];
  try{
    if(req.request_type==='ticket_close'||req.request_type==='ticket_edit'){await sbFetch('qas2_tickets?id=eq.'+req.ref_id,'PATCH',req.new_value);invalidateTicketsCache();invalidateDashboardCache();}
    await sbFetch('qas2_approvals?id=eq.'+id,'PATCH',{status:'Approved',reviewed_by:currentUser.name,reviewed_at:new Date().toISOString()});
    showToast('Approved ✓');loadPLApprovals();loadPLApprovalCount();loadTickets();
  }catch(e){alert('Error: '+e.message);}
}

async function rejectPLRequest(id){
  try{requireRole('supervisor','Only supervisors or admins can reject changes.');}catch(e){return;}
  const reason=document.getElementById('pl-reject-'+id)?.value.trim();
  if(!reason){alert('Please enter a rejection reason.');return;}
  await sbFetch('qas2_approvals?id=eq.'+id,'PATCH',{status:'Rejected',reviewed_by:currentUser.name,reviewed_at:new Date().toISOString(),rejection_reason:reason});
  showToast('Rejected');loadPLApprovals();loadPLApprovalCount();
}

// ── HANDOVER REPORT ──
