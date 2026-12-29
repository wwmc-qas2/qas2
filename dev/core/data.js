// ── Supabase API helper ──
async function sbFetch(path, method='GET', body=null){
  const accountWrite=method!=='GET' && path.split('?')[0]==='qas2_users';
  if(accountWrite)throw Error('Account changes are disabled in this isolated development environment.');
  const prefer=accountWrite?'return=minimal':(method==='POST'||method==='PATCH')?'return=representation':'';
  const opts={method,headers:{'apikey':SB_KEY,'Authorization':coreBearer(),'Content-Type':'application/json',...(prefer&&{'Prefer':prefer})}};
  if(body) opts.body=JSON.stringify(body);
  const r=await fetch(SB_URL+'/rest/v1/'+path,opts);
  if(!r.ok){const e=await r.text();if(accountWrite)throw Error(e.includes('must_change_password')?'must_change_password unsupported':'Account update failed');throw new Error(e);}
  const t=accountWrite||r.status===204?null:await r.json();
  if(method!=='GET')auditFromFetch(path,method,body,t);
  return t;
}


// ═════════ ACTIVITY LOG (who did what, when) ═════════
// Every change saved through sbFetch is written to qas2_audit_log automatically.
let auditOff=false;
const AUDIT_AREAS={qas2_tickets:'Punch List',qas2_ticket_updates:'Punch List',qas2_photos:'Punch List',qas2_daily_reports:'Daily Report',qas2_documents:'Documents',qas2_users:'Users',qas2_approvals:'Approvals',qas2_om_nodes:'O&M Library',qas2_om_fields:'O&M Library',qas2_om_files:'O&M Library'};
const AUDIT_SKIP_KEYS=new Set(['photos','photo_data','file_data','password','extra']);
function auditClean(body){
  if(!body||typeof body!=='object')return null;
  const one=Array.isArray(body)?body[0]:body;if(!one||typeof one!=='object')return null;
  const out={};
  Object.entries(one).forEach(([k,v])=>{
    if(k==='password'){out.password_changed=true;return;}
    if(AUDIT_SKIP_KEYS.has(k)){if(Array.isArray(v))out[k+'_count']=v.length;return;}
    if(k==='items'&&Array.isArray(v)){out.activities=v.length;return;}
    if(v===null||['string','number','boolean'].includes(typeof v))out[k]=typeof v==='string'&&v.length>160?v.slice(0,157)+'…':v;
  });
  if(Array.isArray(body)&&body.length>1)out.count=body.length;
  return out;
}
function auditLabelFrom(table,row){
  if(!row)return '';
  return row.no||row.report_no||row.title||row.name||row.username||row.ticket_no||row.file_name||'';
}
function auditLabelCached(table,id){
  const f=(list)=>(list||[]).find(x=>String(x.id)===String(id));
  try{
    if(table==='qas2_tickets')return auditLabelFrom(table,f(typeof allTickets!=='undefined'?allTickets:[])||f(ticketsCache));
    if(table==='qas2_daily_reports')return auditLabelFrom(table,f(allReportsCache));
    if(table==='qas2_documents')return auditLabelFrom(table,f(allDocs));
    if(table==='qas2_users')return auditLabelFrom(table,f(umUsers));
    if(table==='qas2_om_nodes')return auditLabelFrom(table,f(omNodes));
  }catch(e){}
  return '';
}
function auditAction(table,method,body){
  const b=Array.isArray(body)?body[0]||{}:body||{};
  if(method==='DELETE')return table==='qas2_users'?'User deleted':table==='qas2_photos'?'Photo removed':'Deleted';
  if(method==='POST'){
    return {qas2_tickets:'Created',qas2_ticket_updates:'Follow-up added',qas2_photos:'Photos added',qas2_daily_reports:'Submitted',qas2_documents:'Uploaded',qas2_users:'User added',qas2_om_files:'File attached'}[table]||'Added';
  }
  if(table==='qas2_tickets'){if(b.status==='CLOSED')return 'Closed';if(b.status==='OPEN'&&'date_closed' in b)return 'Reopened';}
  if(table==='qas2_approvals'){if(b.status==='Approved')return 'Approved';if(b.status==='Rejected')return 'Rejected';}
  if(table==='qas2_users'){if(b.active===false)return 'User disabled';if(b.active===true&&Object.keys(b).length===1)return 'User enabled';return b.password?'User edited (password changed)':'User edited';}
  if(table==='qas2_documents'&&Object.keys(b).length===1&&'file_data' in b)return 'File moved to Storage';
  if(table==='qas2_daily_reports'&&Object.keys(b).length===1&&'photos' in b)return 'Photos moved to Storage';
  return 'Edited';
}
function auditWrite(entry){
  if(auditOff||!currentUser)return;
  const row={username:currentUser.username||'',user_name:currentUser.name||'',role:currentUser.role||'',...entry};
  fetch(SB_URL+'/rest/v1/qas2_audit_log',{method:'POST',headers:{apikey:SB_KEY,Authorization:coreBearer(),'Content-Type':'application/json',Prefer:'return=minimal'},body:JSON.stringify(row)})
    .then(r=>{if(r.status===404||r.status===400){auditOff=true;console.warn('Activity log table not set up yet');}}).catch(()=>{});
}
function auditFromFetch(path,method,body,result){
  try{
    if(method==='GET')return;
    const table=String(path).split('?')[0];const area=AUDIT_AREAS[table];if(!area)return;
    const q=new URLSearchParams(String(path).split('?')[1]||'');
    const idf=q.get('id');const id=idf&&idf.startsWith('eq.')?idf.slice(3):(Array.isArray(result)&&result[0]?.id!=null?String(result[0].id):'');
    let label=Array.isArray(result)&&result[0]?auditLabelFrom(table,result[0]):'';
    if(!label&&id)label=auditLabelCached(table,id);
    if(!label&&(table==='qas2_ticket_updates'||table==='qas2_photos')){const b=Array.isArray(body)?body[0]:body;if(b&&b.ticket_id)label=auditLabelCached('qas2_tickets',b.ticket_id)||('ticket '+b.ticket_id);}
    if(table==='qas2_approvals'&&Array.isArray(result)&&result[0])label=result[0].ticket_no||result[0].title||label;
    let action=auditAction(table,method,body);
    if(table==='qas2_users'&&method==='PATCH'&&currentUser&&String(id)===String(currentUser.id)&&body&&body.password)action='Changed own password';if(/moved to Storage/.test(action))return;   // the file move itself is not a user change
    auditWrite({area,action,entity_id:id||null,entity_label:label||null,details:auditClean(body)});
  }catch(e){}
}

// ── activity log viewer (Manage Users page)
let alRows=[],alOff=0;const AL_PAGE=60;
async function alLoad(more){
  const box=document.getElementById('al-body');if(!box)return;
  if(!more){alOff=0;alRows=[];box.innerHTML='<div class="sm-muted">Loading…</div>';}
  const who=document.getElementById('al-user')?.value||'',area=document.getElementById('al-area')?.value||'',from=document.getElementById('al-from')?.value||'',to=document.getElementById('al-to')?.value||'';
  let q=`qas2_audit_log?select=*&order=at.desc&limit=${AL_PAGE}&offset=${alOff}`;
  if(who)q+='&username=eq.'+encodeURIComponent(who);
  if(area)q+='&area=eq.'+encodeURIComponent(area);
  if(from)q+='&at=gte.'+from+'T00:00:00';
  if(to)q+='&at=lte.'+to+'T23:59:59';
  try{const rows=await sbFetch(q)||[];alRows.push(...rows);alOff+=rows.length;alRender(rows.length===AL_PAGE);}
  catch(e){box.innerHTML=/qas2_audit_log|404|PGRST/.test(e.message)?'<span class="sm-bad">The activity log is not set up yet — run <b>qas2_audit_users_setup.sql</b> in Supabase → SQL Editor.</span>':'<span class="sm-bad">Could not load: '+escapeHtml(e.message)+'</span>';}
}
function alDetails(d){
  if(!d||typeof d!=='object')return '';
  const nice={status:'Status',priority:'Priority',system_name:'System',description:'Description',deadline:'Target date',responsible:'Responsible',role:'Role',name:'Name',username:'Username',title:'Title',report_date:'Date',activities:'Activities',photos_count:'Photos',count:'Items',active:'Active',password_changed:'Password changed',note:'Note',last_update_note:'Note'};
  return Object.entries(d).filter(([k])=>!/^(id|created_at|updated_at|last_update_at|reviewed_at|ticket_id|submitted_by_username|raised_by_username)$/.test(k)).slice(0,6)
    .map(([k,v])=>`<span class="al-kv"><i>${escapeHtml(nice[k]||k.replace(/_/g,' '))}</i> ${escapeHtml(v===true?'yes':v===false?'no':v==null?'—':String(v))}</span>`).join('');
}
function alRender(hasMore){
  const box=document.getElementById('al-body');if(!box)return;
  if(!alRows.length){box.innerHTML='<div class="sm-muted">No activity for this filter yet.</div>';return;}
  const cls=a=>/Deleted|removed|disabled|Rejected/i.test(a)?'bad':/Created|Submitted|Uploaded|added|Approved|enabled|Closed/i.test(a)?'ok':'';
  box.innerHTML=`<div class="um-table-wrap"><table class="um-table al-table"><thead><tr><th>When</th><th>Who</th><th>Area</th><th>Action</th><th>Item</th><th>Details</th></tr></thead><tbody>${alRows.map(r=>`<tr>
    <td data-l="When" style="white-space:nowrap">${escapeHtml(formatDateTime(r.at))}</td>
    <td data-l="Who"><b>${escapeHtml(r.user_name||r.username||'')}</b><small class="al-role">${escapeHtml(r.role||'')}</small></td>
    <td data-l="Area">${escapeHtml(r.area||'')}</td>
    <td data-l="Action"><span class="al-act ${cls(r.action||'')}">${escapeHtml(r.action||'')}</span></td>
    <td data-l="Item">${escapeHtml(r.entity_label||'')}</td>
    <td data-l="Details" class="al-det">${alDetails(r.details)}</td></tr>`).join('')}</tbody></table></div>
    ${hasMore?'<div style="text-align:center;margin-top:8px"><button class="btn sm" type="button" onclick="alLoad(true)">Show more</button></div>':''}`;
}
function alInit(){
  const sel=document.getElementById('al-user');
  if(sel&&umUsers.length){const v=sel.value;sel.innerHTML='<option value="">Everyone</option>'+umUsers.map(u=>`<option value="${escapeHtml(u.username)}">${escapeHtml(u.name||u.username)}</option>`).join('');sel.value=v;}
  alLoad(false);
}
