// ═════════ ADMIN: STORAGE MOVE + BACKUPS ═════════
const QAS2_TABLES=['qas2_tickets','qas2_photos','qas2_ticket_updates','qas2_daily_reports','qas2_documents','qas2_users','qas2_counters','qas2_approvals','qas2_om_nodes','qas2_om_fields','qas2_om_history'];
let smStop=false,smRunning=false;
const smEl=id=>document.getElementById(id);
function smLog(msg,kind){const el=smEl('sm-log');if(!el)return;el.insertAdjacentHTML('afterbegin',`<div class="sm-line ${kind||''}">${escapeHtml(new Date().toLocaleTimeString('en-GB'))} · ${escapeHtml(msg)}</div>`);}
async function smCounts(){
  // counted inside the database by the setup SQL (scanning here would be too slow with big files)
  const r=await sbFetch('rpc/qas2_files_in_db','POST',{});
  if(r&&typeof r==='object'&&!Array.isArray(r))return r;
  throw new Error('unexpected answer');
}
async function smStatus(){
  const box=smEl('sm-status');if(!box)return;
  box.innerHTML='<span class="sm-muted">Checking…</span>';
  try{
    const c=await smCounts();const total=(+c.docs||0)+(+c.photos||0)+(+c.reports||0);
    box.innerHTML=total?`<b>${total}</b> item(s) still stored inside the database: <b>${c.docs||0}</b> documents · <b>${c.photos||0}</b> ticket photos · <b>${c.reports||0}</b> daily reports with photos${c.mb?` · about <b>${c.mb} MB</b>`:''}`
      :'<span class="sm-ok">✓ All documents and photos are in Storage.</span>';
    smEl('sm-run').disabled=!total;
  }catch(e){
    const m=String(e.message||'');
    box.innerHTML=/PGRST202|qas2_files_in_db|404|Could not find the function/i.test(m)
      ?'<span class="sm-bad">⚠ Storage is not set up yet — run <b>qas2_storage_backup_setup.sql</b> in Supabase → SQL Editor, then press “Check again”.</span>'
      :/57014|timeout/i.test(m)?'<span class="sm-muted">The database took too long to count the files — run the latest setup SQL, then press “Check again”. You can still press “Move files to Storage”.</span>'
      :'<span class="sm-bad">Could not check: '+escapeHtml(m)+'</span>';
    smEl('sm-run').disabled=false;
  }
}
// strict upload: throws if anything goes wrong, and checks the stored size
async function smUpload(dataUrl,folder,fileName){
  const blob=await dataUrlToBlob(dataUrl);
  const name=fileName?sbNewName('')+'/'+sbSafeName(fileName):sbNewName(sbExtFor(blob.type,'jpg'));
  const ref=await sbUploadBlob(FILES_BUCKET,folder+'/'+name,blob);
  const url=await sbFileUrl(ref);if(!url)throw new Error('Uploaded but no link returned');
  const back=await (await fetch(url)).blob();
  if(back.size!==blob.size)throw new Error('Size check failed ('+back.size+' vs '+blob.size+')');
  return ref;
}
async function smRun(){
  if(smRunning)return;
  let last='';try{last=localStorage.getItem('qas2_last_full_backup')||'';}catch(e){}
  if(last!==drToday()&&!confirm('Recommended first: download a data export (button below) and check its manifest.\n\nContinue without a backup from today?'))return;
  if(!confirm('Move all documents and photos from the database to Storage?\n\nNothing is deleted: each file is copied to Storage and checked first; only then the database keeps a link to it. You can stop at any time and continue later.'))return;
  smRunning=true;smStop=false;sbStorageBroken=false;
  smEl('sm-run').disabled=true;smEl('sm-stop').disabled=false;
  const prog=smEl('sm-prog');let done=0,failed=0;const bad={docs:[],photos:[]};
  const tick=()=>{prog.textContent=`Moved ${done} · failed ${failed}`;};
  try{
    smLog('Started.');
    // 1) documents
    for(;;){if(smStop)break;
      const skip=bad.docs.length?`&id=not.in.(${bad.docs.map(x=>'"'+x+'"').join(',')})`:'';
      const rows=await sbFetch(`qas2_documents?file_data=like.data:*${skip}&select=id,title,file_name,file_data&limit=1`)||[];if(!rows.length)break;
      const d=rows[0];
      try{const ref=await smUpload(d.file_data,'docs',d.file_name||'document');
        await sbFetch(`qas2_documents?id=eq.${d.id}&file_data=like.data:*`,'PATCH',{file_data:ref});done++;smLog('Document: '+(d.title||d.file_name||d.id),'ok');}
      catch(e){failed++;bad.docs.push(d.id);smLog('Document '+(d.title||d.id)+' — '+e.message,'bad');if(/\((400|404)\)/.test(e.message))throw new Error('Storage bucket not ready — run the setup SQL first.');}
      tick();
    }
    // 2) ticket photos
    for(;;){if(smStop)break;
      const skip=bad.photos.length?`&id=not.in.(${bad.photos.map(x=>'"'+x+'"').join(',')})`:'';
      const rows=await sbFetch(`qas2_photos?photo_data=like.data:*${skip}&select=id,ticket_id,photo_data&limit=5`)||[];if(!rows.length)break;
      for(const ph of rows){if(smStop)break;
        try{const ref=await smUpload(ph.photo_data,'tickets/'+ph.ticket_id);
          await sbFetch(`qas2_photos?id=eq.${ph.id}&photo_data=like.data:*`,'PATCH',{photo_data:ref});done++;}
        catch(e){failed++;bad.photos.push(ph.id);smLog('Ticket photo '+ph.id+' — '+e.message,'bad');}
        tick();}
    }
    if(!smStop&&done)smLog('Ticket photos done.','ok');
    // 3) daily report photos
    for(let off=0;;off+=2){if(smStop)break;
      const rows=await sbFetch(`qas2_daily_reports?photos=not.is.null&select=id,report_no,report_date,photos&order=id.asc&limit=2&offset=${off}`)||[];if(!rows.length)break;
      for(const r of rows){if(smStop)break;const list=r.photos||[];if(!list.some(isDataUrl))continue;
        try{const out=[];for(const p of list)out.push(isDataUrl(p)?await smUpload(p,'reports/'+String(r.report_date||'').slice(0,7)):p);
          await sbFetch(`qas2_daily_reports?id=eq.${r.id}`,'PATCH',{photos:out});done+=list.filter(isDataUrl).length;smLog('Report '+(r.report_no||r.id)+': '+list.length+' photo(s)','ok');}
        catch(e){failed++;smLog('Report '+(r.report_no||r.id)+' — '+e.message,'bad');}
        tick();}
    }
    smLog(smStop?'Stopped — press the button again to continue.':'Finished.',smStop?'':'ok');
    invalidateReportsCache&&invalidateReportsCache();ticketPhotosCache&&ticketPhotosCache.clear();allDocs=[];docsLoadedAt=0;
  }catch(e){smLog(e.message,'bad');showToast(e.message,'error');}
  finally{smRunning=false;smEl('sm-stop').disabled=true;tick();smStatus();}
}
// ── backups
async function smBackups(){
  const box=smEl('sm-bk');if(!box)return;
  try{const rows=await sbFetch('qas2_backup_log?select=*&order=created_at.desc&limit=20')||[];
    box.innerHTML=rows.length?`<table class="sm-t"><thead><tr><th>Backup</th><th>Taken</th><th>Tables</th><th>Rows</th><th>By</th></tr></thead><tbody>${rows.map(r=>`<tr><td><code>${escapeHtml(r.schema_name)}</code></td><td>${escapeHtml(formatDateTime(r.created_at))}</td><td>${r.tables??''}</td><td>${r.total_rows??''}</td><td>${escapeHtml(r.made_by||'')}</td></tr>`).join('')}</tbody></table>`
      :'<span class="sm-muted">No copies are listed. Check the schedule in Supabase.</span>';}
  catch(e){box.innerHTML='<span class="sm-bad">Backup history unavailable. Check the database job history.</span>';}
}
async function smBackupNow(){
  const b=smEl('sm-bk-now');b.disabled=true;b.textContent='Backing up…';
  try{const r=await sbFetch('rpc/qas2_backup_now','POST',{made_by:currentUser?.name||'admin'});showToast('Backup done ✓ '+(typeof r==='string'?r:''));smBackups();}
  catch(e){showToast('Backup failed: '+e.message,'error');}
  finally{b.disabled=false;b.textContent='Copy data now';}
}
async function smLoadZip(){
  if(window.JSZip)return window.JSZip;
  await new Promise((res,rej)=>{const s=document.createElement('script');s.src='https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js';s.onload=res;s.onerror=()=>rej(new Error('Could not load the ZIP tool — check the internet connection'));document.head.appendChild(s);});
  return window.JSZip;
}
// Database export plus the objects referenced by those rows. Never write to the database.
async function smDownload(){
  const button=smEl('sm-dl');
  if(button.disabled || !isAdmin())return;
  button.disabled=true;
  const problems=[], tables={}, objects=[], seen=new Set();
  const state=smEl('sm-export-state');
  const say=text=>{button.textContent=text;state.textContent=text;};
  try{
    const ZIP=await smLoadZip(), zip=new ZIP();
    const names=new Set([...QAS2_TABLES,...[
      'activity_log','backup_log','checklist_items','checklist_templates','equipment','system_checklist','systems','team_updates','audit_log','op_settings','op_meters','op_meter_readings','op_events','op_hours',
      'op_changeovers','op_cogroups','issues','issue_updates','mr_equipment','mr_ops_daily',
      'mr_staff','mr_monthly','mr_annex','mr_annex_files','mr_cr_cases'
    ].map(n=>'qas2_'+n)]);
    const schema={};
    const headers={apikey:SB_KEY,Authorization:'Bearer '+SB_KEY};
    try{
      const response=await fetch(SB_URL+'/rest/v1/',{headers:{...headers,Accept:'application/openapi+json'}});
      if(!response.ok)throw Error();
      const spec=await response.json();
      Object.assign(schema,spec.definitions||{});
      const extra=[...Object.keys(schema),...Object.keys(spec.paths||{}).map(p=>p.replace(/^\//,''))]
        .filter(n=>/^qas2_[a-z0-9_]+$/.test(n));
      if(!extra.length)throw Error();
      extra.forEach(n=>names.add(n));
    }catch{problems.push('Table discovery unavailable. Only known tables requested.');}
    const checksum=async bytes=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),x=>x.toString(16).padStart(2,'0')).join('');
    async function save(ref,source){
      if(seen.has(ref))return;
      seen.add(ref);
      try{
        const url=await sbFileUrl(ref);
        if(!url)throw Error();
        const response=await fetch(url);
        if(!response.ok)throw Error();
        const bytes=await response.arrayBuffer();
        const name='files/'+String(objects.length+1).padStart(6,'0')+'_'+sbSafeName(ref.split('/').pop());
        const sha256=await checksum(bytes);
        zip.file(name,bytes);
        objects.push({ref,name,source,bytes:bytes.byteLength,sha256});
      }catch{problems.push('Attachment unavailable at '+source);}
    }
    async function visit(value,source){
      if(isSbRef(value))return save(value,source);
      if(value && typeof value==='object'){
        for(const [k,v] of Object.entries(value))await visit(v,source+'.'+k);
      }
    }
    for(const table of names){
      const rows=[];
      let total=null;
      try{
        const props=schema[table]?.properties||{};
        const keys=Object.keys(props).filter(k=>/primary key/i.test(props[k].description||''));
        const order=keys.length?keys.join(','):props.id?'id':'';
        do{
          say(table+' · '+rows.length+' rows');
          const fields=table==='qas2_users'?'id,name,username,role,active,created_at':'*';
          const path=table+'?select='+fields+'&limit=50&offset='+rows.length+(order?'&order='+encodeURIComponent(order):'');
          const r=await fetch(SB_URL+'/rest/v1/'+path,{headers:{...headers,Prefer:'count=exact'}});
          if(!r.ok)throw Error('HTTP '+r.status);
          const part=await r.json(), count=r.headers.get('content-range')?.split('/').pop();
          if(!Array.isArray(part)||!/^\d+$/.test(count))throw Error('Row count unavailable');
          if(total!==null && +count!==total)throw Error('Row count changed');
          total=+count;
          if(!part.length && rows.length<total)throw Error('Short read');
          if(table==='qas2_users')part.forEach(row=>{delete row.password;});
          rows.push(...part);
        }while(rows.length<total);
        if(rows.length!==total)throw Error('Row count mismatch');
        if(!order && total>50)problems.push(table+': verify ordering across pages');
        const bytes=new TextEncoder().encode(JSON.stringify(rows));
        tables[table]={rows:total,sha256:await checksum(bytes)};
        zip.file('data/'+table+'.json',bytes,{compression:'DEFLATE'});
        for(const [i,row] of rows.entries()){
          const source=table+'['+i+']';
          await visit(row,source);
          if(table==='qas2_om_files' && row.kind==='file'){
            if(row.storage_path)await save(SB_REF+OM_BUCKET+'/'+row.storage_path,source);
            else problems.push(source+': no storage path');
          }
          if((table==='qas2_documents'&&!row.file_data)||(table==='qas2_photos'&&!row.photo_data))
            problems.push(source+': no file data');
        }
      }catch(e){problems.push(table+': '+String(e.message).slice(0,100));}
    }
    if(!Object.keys(tables).length)throw Error('No tables could be exported');
    const partial=problems.length>0, date=drToday();
    const manifest={created:new Date().toISOString(),build:APP_BUILD,status:partial?'partial':'exported',
      requested:[...names],tables,objects,problems};
    zip.file('manifest.json',JSON.stringify(manifest,null,2));
    zip.file('README.txt',[
      'Sensitive CORE export. Keep private. Check manifest.json before use.',
      'Raw JSON includes embedded data URLs. Match storage refs to files via manifest.objects.',
      'User passwords are excluded. Only visible rows and referenced files are included. External links, unreferenced objects,',
      'database schema, policies, secrets and server configuration are outside this export.',
      'This is a live export, not a transactional snapshot. Restore only in an isolated test database.',
      ...problems].join('\n'));
    say('Preparing ZIP…');
    const blob=await zip.generateAsync({type:'blob'});
    const a=document.createElement('a');
    a.href=URL.createObjectURL(blob);
    a.download='QAS2_'+(partial?'PARTIAL':'Export')+'_'+date+'.zip';
    document.body.appendChild(a);a.click();a.remove();
    setTimeout(()=>URL.revokeObjectURL(a.href),120000);
    if(!partial){
      try{localStorage.setItem('qas2_last_full_backup',date);}catch{}
      smEl('sm-last').textContent='Last export without reported errors: '+date;
    }
    const msg=(partial?'Partial export · '+problems.length+' warnings. Check manifest.json. ':'ZIP prepared. ')+
      Object.keys(tables).length+'/'+names.size+' tables · '+objects.length+' storage files';
    state.textContent=msg;smLog(msg,partial?'bad':'ok');showToast(msg,partial?'error':'success');
  }catch(e){
    state.textContent='Export failed: '+e.message;smLog(state.textContent,'bad');showToast(state.textContent,'error');
  }finally{button.disabled=false;button.textContent='Download data and files';}
}
function smInit(){if(!smEl('sm-panel'))return;smStatus();smBackups();let l='';try{l=localStorage.getItem('qas2_last_full_backup')||'';}catch(e){}const el=smEl('sm-last');if(el)el.textContent=l?'Last recorded export on this computer: '+l:'No export recorded from this computer yet';}
