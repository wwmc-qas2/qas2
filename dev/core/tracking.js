// ═════════ TRACKING: dashboard helpers, Register quick filters, follow-up log ═════════
const TK_STALE_DAYS=14;
const TK_RESP=['EPC Contractor','Vendor / OEM','Siemens','WWMC Operations','WWMC Maintenance','Owner','Other'];
function tkTime(d){if(!d)return NaN;const s=String(d);const t=/^\d{4}-\d{2}-\d{2}$/.test(s)?new Date(s+'T00:00:00').getTime():Date.parse(s);return isNaN(t)?NaN:t;}
function tkDaysSince(d){const t=tkTime(d);return isNaN(t)?null:Math.max(0,Math.floor((Date.now()-t)/864e5));}
function tkAge(x){return tkDaysSince(x.date||x.created_at);}
function tkDaysSinceUpdate(x){return tkDaysSince(x.last_update_at||x.date||x.created_at)??0;}
function dbNormKey(s){return String(s||'Unspecified').toLowerCase().replace(/&/g,' and ').replace(/[^a-z0-9]+/g,' ').replace(/\b(the|system|systems)\b/g,' ').replace(/\s+/g,' ').trim()||'unspecified';}
function dbNameScore(n){return (n!==n.toUpperCase()?2:0)+(/[.,;:\-\s]$/.test(n)?0:1);}
function dbSystemGroups(list){
  const m=new Map();list.forEach(x=>{const k=dbNormKey(x.system_name);if(!m.has(k))m.set(k,{key:k,items:[],names:{}});const g=m.get(k);g.items.push(x);const n=(x.system_name||'Unspecified').trim();g.names[n]=(g.names[n]||0)+1;});
  return [...m.values()].map(g=>({...g,label:Object.keys(g.names).sort((a,b)=>(g.names[b]-g.names[a])||(dbNameScore(b)-dbNameScore(a)))[0]})).sort((a,b)=>b.items.length-a.items.length);
}
function dbFillFilters(all){
  const sel=document.getElementById('db-system'),cur=sel.value;
  sel.innerHTML='<option value="">All systems</option>'+dbSystemGroups(all).map(g=>`<option value="${escapeHtml(g.key)}" ${g.key===cur?'selected':''}>${escapeHtml(g.label)} (${g.items.length})</option>`).join('');
  const rs=document.getElementById('db-resp'),rc=rs.value;const rv=[...new Set(all.map(x=>x.responsible).filter(Boolean))].sort();
  rs.innerHTML='<option value="">All responsible</option>'+rv.map(r=>`<option ${r===rc?'selected':''}>${escapeHtml(r)}</option>`).join('');
  rs.style.display=rv.length?'':'none';
}
function dbApplyFilters(all){
  const per=+document.getElementById('db-period').value||0,pr=document.getElementById('db-priority').value,sk=document.getElementById('db-system').value,rs=document.getElementById('db-resp').value;
  return all.filter(x=>(!per||((tkAge(x)??1e9)<=per))&&(!pr||x.priority===pr)&&(!sk||dbNormKey(x.system_name)===sk)&&(!rs||x.responsible===rs));
}
function dbReset(){['db-period','db-priority','db-system','db-resp'].forEach(i=>{const e=document.getElementById(i);if(e)e.value='';});renderDashboard();}
function dbCursor(e,els){const c=e?.native?.target;if(c)c.style.cursor=els&&els.length?'pointer':'default';}

// Register state set from the dashboard or quick-filter chips
let regQuick='',regPreset=null;
const REG_QUICK=[
  ['','All'],['pa','Open Priority A'],['overdue','Overdue'],['notarget','No target date'],['old90','Open > 90 days'],
  ['stale','No update '+TK_STALE_DAYS+'+ days'],['mine','Raised by me'],['week','Raised this week']];
function regQuickTest(x,q){
  const open=x.status==='OPEN';
  switch(q){
    case 'pa':return open&&x.priority==='A';
    case 'overdue':return isOverdue(x);
    case 'notarget':return open&&!x.deadline;
    case 'old90':return open&&(tkAge(x)||0)>90;
    case 'stale':return open&&tkDaysSinceUpdate(x)>=TK_STALE_DAYS;
    case 'mine':return !!currentUser&&(x.raised_by_username===currentUser.username||x.raised_by===currentUser.name);
    case 'week':return (tkAge(x)??1e9)<=7;
    case 'ontime':return open&&!isOverdue(x);
    default:return true;
  }
}
function applyRegQuick(list){
  let out=list;
  if(regQuick)out=out.filter(x=>regQuickTest(x,regQuick));
  const rs=regRespPending!=null?regRespPending:(document.getElementById('reg-resp')?.value||'');
  if(rs)out=out.filter(x=>rs==='__none'?!x.responsible:x.responsible===rs);
  const p=regPreset;
  if(p){
    if(p.ageMin!=null)out=out.filter(x=>{const a=tkAge(x);return a!=null&&a>=p.ageMin&&a<=p.ageMax;});
    if(p.sysKey)out=out.filter(x=>dbNormKey(x.system_name)===p.sysKey);
  }
  return out;
}
function renderRegQuick(all){
  const box=document.getElementById('reg-quick');if(!box)return;
  const base=(all||ticketsCache||[]);
  const chips=REG_QUICK.map(([k,l])=>{const n=k?base.filter(x=>regQuickTest(x,k)).length:base.length;return `<button type="button" class="rq-chip${regQuick===k?' on':''}" aria-pressed="${regQuick===k}" onclick="setRegQuick('${k}')">${l}<b>${n}</b></button>`;}).join('');
  const resp=[...new Set(base.map(x=>x.responsible).filter(Boolean))].sort();
  const rs=regRespPending!=null?regRespPending:(document.getElementById('reg-resp')?.value||'');regRespPending=null;
  const respSel=`<select id="reg-resp" class="rq-sel" onchange="loadTickets(false)" aria-label="Responsible"><option value="">Any responsible</option>${resp.map(r=>`<option ${r===rs?'selected':''}>${escapeHtml(r)}</option>`).join('')}<option value="__none" ${rs==='__none'?'selected':''}>Not assigned</option></select>`;
  const banner=regPreset&&regPreset.label?`<span class="rq-banner">Showing: ${escapeHtml(regPreset.label)} <button type="button" onclick="regPreset=null;loadTickets(false)" aria-label="Clear">✕</button></span>`:'';
  box.innerHTML=`<div class="rq-row">${chips}${respSel}</div>${banner}`;
}
function setRegQuick(k){
  regQuick=k;regPreset=null;
  if(k){const fs=document.getElementById('filter-status');if(fs)fs.value='';}
  loadTickets(false);
}
let regRespPending=null;
function dbMatch(x,p){
  if(p.status==='OPEN'&&x.status!=='OPEN')return false;
  if(p.status==='CLOSED'&&x.status!=='CLOSED')return false;
  if(p.status==='OVERDUE'&&!isOverdue(x))return false;
  if(p.priority&&x.priority!==p.priority)return false;
  if(p.quick&&!regQuickTest(x,p.quick))return false;
  if(p.ageMin!=null){const a=tkAge(x);if(a==null||a<p.ageMin||a>p.ageMax)return false;}
  if(p.sysKey&&dbNormKey(x.system_name)!==p.sysKey)return false;
  if(p.resp){if(p.resp==='__none'?!!x.responsible:x.responsible!==p.resp)return false;}
  if(p.search&&![x.raised_by,x.system_name,x.description,x.no].join(' ').toLowerCase().includes(String(p.search).toLowerCase()))return false;
  return true;
}
function dbGo(p){
  p=p||{};
  if(isViewer()){dbShowList(p);return;}
  regQuick=p.quick||'';regPreset=(p.ageMin!=null||p.sysKey||p.label)?p:null;
  const set=(id,v)=>{const e=document.getElementById(id);if(e)e.value=v;};
  set('filter-status',(p.status==='OVERDUE'||p.status==='CLOSED')?p.status:(p.status==='OPEN'&&!p.quick?'OPEN':''));
  set('filter-priority',p.priority||'');set('ticket-search',p.search||'');
  regRespPending=p.resp||'';
  switchTab('register');loadTickets(false);
  window.scrollTo({top:0,behavior:'smooth'});
}
function dbShowList(p){
  const list=dbApplyFilters(dashboardCacheTickets||[]).filter(x=>dbMatch(x,p)).sort((a,b)=>(tkAge(b)||0)-(tkAge(a)||0));
  document.getElementById('modal-title').textContent=(p.label||'Tickets')+' ('+list.length+')';
  document.getElementById('modal-body').innerHTML=list.length?'<div class="db-list">'+list.map(x=>`<button type="button" class="db-tk" onclick="showDetail('${x.id}')"><span class="db-tk-no">${escapeHtml(x.no||'')}</span><span class="db-tk-sys">${escapeHtml(x.system_name||'')}<small>${escapeHtml(String(x.description||'').slice(0,90))}</small></span><span class="db-tk-age ${isOverdue(x)?'od':''}">${x.status==='OPEN'?(tkAge(x)??'–')+' d':'closed'}</span></button>`).join('')+'</div>':'<div class="db-empty">No tickets.</div>';
  document.getElementById('modal-bg').classList.add('show');
}
function tkMetaLine(t){
  const bits=[];
  if(t.responsible)bits.push(`<span class="tk-resp">${escapeHtml(t.responsible)}</span>`);
  if(t.status==='OPEN'){const a=tkAge(t);if(a!=null)bits.push(`open ${a} d`);}
  if(t.last_update_at){const d=tkDaysSince(t.last_update_at);bits.push(`updated ${d===0?'today':d+' d ago'}${t.last_update_note?': '+escapeHtml(String(t.last_update_note).slice(0,70)):''}`);}
  else if(t.status==='OPEN'&&tkDaysSinceUpdate(t)>=TK_STALE_DAYS)bits.push('<span class="tk-stale">no follow-up yet</span>');
  return bits.length?`<div class="tk-meta">${bits.join(' · ')}</div>`:'';
}

// Follow-up log inside the ticket window
async function tkLoadLog(ticket){
  const box=document.getElementById('tk-log');if(!box)return;
  let rows=[];let ready=true;
  try{rows=await sbFetch('qas2_ticket_updates?ticket_id=eq.'+encodeURIComponent(String(ticket.id))+'&select=*&order=created_at.desc')||[];}catch(e){ready=false;}
  const canAdd=!!currentUser&&!isViewer()&&ready;
  const cur=ticket.responsible||'';
  box.innerHTML=`<div class="detail-label" style="margin-bottom:6px">Follow-up log${rows.length?' ('+rows.length+')':''}${cur?` · Responsible: <b style="color:var(--navy)">${escapeHtml(cur)}</b>`:''}</div>
    ${!ready?'<div class="tk-empty">The follow-up log is not set up yet. Run <b>qas2_tracking_upgrade.sql</b> in Supabase.</div>':''}
    ${rows.length?`<ol class="tk-tl">${rows.map(r=>`<li><div class="tk-tl-h"><b>${escapeHtml(r.username||'')}</b>${r.responsible?` <span class="tk-resp">${escapeHtml(r.responsible)}</span>`:''}<time>${escapeHtml(new Date(r.created_at).toLocaleString('en-GB',{day:'2-digit',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit'}))}</time></div><div class="tk-tl-n">${escapeHtml(r.note||'')}</div></li>`).join('')}</ol>`:(ready?'<div class="tk-empty">No follow-up yet.</div>':'')}
    ${canAdd?`<div class="tk-add">
      <textarea id="tk-note" rows="2" placeholder="What happened? e.g. Vendor confirmed spare gasket arrives Sunday; EPC to replace on 12 Nov." aria-label="Follow-up note"></textarea>
      <div class="tk-add-row"><select id="tk-resp" aria-label="Responsible party"><option value="">Responsible party…</option>${TK_RESP.map(r=>`<option ${r===cur?'selected':''}>${r}</option>`).join('')}${cur&&!TK_RESP.includes(cur)?`<option selected>${escapeHtml(cur)}</option>`:''}</select>
      <button class="btn primary sm" type="button" onclick="tkAddUpdate('${String(ticket.id).replace(/'/g,'')}')">Save update</button></div></div>`:''}`;
}
async function tkAddUpdate(id){
  const note=(document.getElementById('tk-note')?.value||'').trim();const resp=document.getElementById('tk-resp')?.value||'';
  if(!note&&!resp){showToast('Write a short update or choose the responsible party.','error');return;}
  try{
    await sbFetch('qas2_ticket_updates','POST',{ticket_id:String(id),note:note||('Responsible set to '+resp),responsible:resp||null,username:currentUser?.name||currentUser?.username||''});
    const patch={last_update_at:new Date().toISOString(),last_update_note:(note||('Responsible set to '+resp)).slice(0,300)};if(resp)patch.responsible=resp;
    await sbFetch('qas2_tickets?id=eq.'+id,'PATCH',patch);
    const c=(ticketsCache||[]).find(x=>String(x.id)===String(id));if(c)Object.assign(c,patch);
    invalidateTicketDetailCache(id);invalidateDashboardCache();
    showToast('Update saved','success');
    const tk=await fetchTicketById(id,true);if(tk)tkLoadLog(tk);
    if(document.getElementById('view-register')?.classList.contains('active'))loadTickets(false);
  }catch(e){showToast('Could not save the update: '+(/qas2_ticket_updates|responsible|last_update|42P01|42703|schema cache/i.test(e.message)?'run qas2_tracking_upgrade.sql in Supabase first.':e.message),'error');}
}
