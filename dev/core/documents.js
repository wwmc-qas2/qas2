// ── DOCUMENTS ──





function resetPendingDocFile(){
  pendingDocFileData='';
  pendingDocFileName='';
  pendingDocFileType='';
  pendingDocFileReady=false;
}

function invalidateDocsCache(){
  docsLoadedAt=0;
  docsLoadingPromise=null;
}

function syncDocsUI(){
  const uploadBtn=document.getElementById('doc-upload-btn');
  if(uploadBtn) uploadBtn.style.display=canUploadDocs()?'inline-flex':'none';
}

function cancelDocForm(){
  document.getElementById('doc-upload-form').style.display='none';
  document.getElementById('doc-file-info').style.display='none';
  window.editingDocId=null;
  window.editingDocExistingData=null;
  resetPendingDocFile();
  const btn=document.querySelector('#doc-upload-form .btn.primary');
  const titleBar=document.querySelector('#doc-upload-form > div');
  if(btn) btn.textContent='Upload Document';
  if(titleBar) titleBar.textContent='Upload New Document';
}

function showUploadDoc(){
  if(!canUploadDocs()){showToast('You do not have permission to upload documents.','error');return;}
  document.getElementById('doc-upload-form').style.display='block';
  document.getElementById('doc-title').value='';
  document.getElementById('doc-no').value='';
    document.querySelectorAll('#doc-system [data-legacy]').forEach(el=>el.remove());
  document.getElementById('doc-system').value='';
  document.getElementById('doc-category').value='';
  document.getElementById('doc-rev').value='';
  document.getElementById('doc-file').value='';
  document.getElementById('doc-file-info').style.display='none';
  window.editingDocId=null;
  window.editingDocExistingData=null;
  resetPendingDocFile();
  const btn=document.querySelector('#doc-upload-form .btn.primary');
  const titleBar=document.querySelector('#doc-upload-form > div');
  if(btn) btn.textContent='Upload Document';
  if(titleBar) titleBar.textContent='Upload New Document';
}

async function handleDocFile(input){
  const file=input.files[0];
  resetPendingDocFile();
  if(!file)return;
  const maxMB=10;
  if(file.size>maxMB*1024*1024){showToast('File too large. Max '+maxMB+'MB');input.value='';return;}

  const info=document.getElementById('doc-file-info');
  const sizeLabel=file.size>=1024*1024 ? (file.size/1024/1024).toFixed(2)+'MB' : Math.round(file.size/1024)+'KB';
  info.style.display='block';
  info.textContent='Preparing file: '+file.name+' ('+sizeLabel+')';

  try{
    pendingDocFileData=await new Promise((resolve,reject)=>{
      const reader=new FileReader();
      reader.onload=()=>resolve(reader.result);
      reader.onerror=()=>reject(new Error('Unable to read selected file'));
      reader.readAsDataURL(file);
    });
    pendingDocFileName=file.name;
    pendingDocFileType=file.type||'application/octet-stream';
    pendingDocFileReady=true;
    info.textContent='Ready: '+file.name+' ('+sizeLabel+')';
    if(file.size>=DATA_URL_WARNING_MB*1024*1024){
      showToast('Large file prepared successfully. Upload may take a little longer.');
    }
  }catch(err){
    input.value='';
    resetPendingDocFile();
    info.style.display='none';
    showToast(err.message,'error');
  }
}

async function submitDoc(){
  if(!canUploadDocs()){showToast('You do not have permission to save documents.','error');return;}
  const title=document.getElementById('doc-title').value.trim();
  if(!title){showToast('Please enter document title');return;}
  const isEdit=!!window.editingDocId;
  const hasPreparedFile=!!pendingDocFileData && !!pendingDocFileReady;
  if(!isEdit && !hasPreparedFile){showToast('Please choose a file and wait until it is ready');return;}
  if(isEdit && !hasPreparedFile && !(window.editingDocExistingData&&window.editingDocExistingData.file_data)){showToast('Please choose a file and wait until it is ready');return;}

  const btn=document.querySelector('#doc-upload-form .btn.primary');
  if(btn){btn.disabled=true;btn.textContent=isEdit?'Saving...':'Uploading...';}
  try{
    const doc={
      title,
      doc_no:document.getElementById('doc-no').value.trim()||null,
      system_name:document.getElementById('doc-system').value||null,
      category:document.getElementById('doc-category').value||null,
      revision:document.getElementById('doc-rev').value.trim()||'Rev.0',
      file_name:hasPreparedFile ? (pendingDocFileName||'document') : ((window.editingDocExistingData&&window.editingDocExistingData.file_name)||'document'),
      file_type:hasPreparedFile ? (pendingDocFileType||'application/octet-stream') : ((window.editingDocExistingData&&window.editingDocExistingData.file_type)||'application/octet-stream'),
      file_data:hasPreparedFile ? await sbStoreDataUrl(pendingDocFileData,'docs',pendingDocFileName||'document') : ((window.editingDocExistingData&&window.editingDocExistingData.file_data)||''),
      uploaded_by:(currentUser&&currentUser.name)||'System User',
      upload_date:new Date().toISOString().split('T')[0]
    };

    let savedDoc;
    if(isEdit){
      const rows=await sbFetch('qas2_documents?id=eq.'+window.editingDocId,'PATCH',doc);
      savedDoc=Array.isArray(rows)?rows[0]:rows;
      showToast('Document updated successfully ✓','success');
    }else{
      const rows=await sbFetch('qas2_documents','POST',doc);
      savedDoc=Array.isArray(rows)?rows[0]:rows;
      showToast('Document uploaded successfully ✓','success');
    }

    cancelDocForm();
    invalidateDocsCache();
    if(savedDoc){
      const docs=Array.isArray(allDocs)?allDocs:[];
      const idx=docs.findIndex(x=>x.id===savedDoc.id);
      if(idx>=0) docs[idx]=savedDoc; else docs.unshift(savedDoc);
      allDocs=docs;
      docsLoadedAt=Date.now();
      renderDocStats(allDocs);
      renderDocs(allDocs);
    }else{
      await loadDocs(true);
    }
  }catch(e){showToast('Error: '+e.message,'error');}
  if(btn){btn.disabled=false;btn.textContent='Upload Document';}
}

async function loadDocs(force=false){
  syncDocsUI();
  const list=document.getElementById('doc-list');
  const stats=document.getElementById('doc-stats');
  const hasCache=Array.isArray(allDocs) && allDocs.length;
  const hasFreshCache=hasCache && (Date.now()-docsLoadedAt)<DOCS_CACHE_MS;
  if(!force && hasCache){
    renderDocStats(allDocs);
    scheduleRender(()=>renderDocs(allDocs));
    if(!hasFreshCache){const before=dataSig(allDocs);prefetchDocsCache(true).then(rows=>{if(dataSig(rows)!==before&&document.getElementById('view-docs')?.classList.contains('active')){renderDocStats(rows);renderDocs(rows);}}).catch(()=>{});}
    return allDocs;
  }
  if(docsLoadingPromise && !force)return docsLoadingPromise;
  if(list)list.innerHTML='<div class="loading"><div class="loading-spinner"></div><br>Loading documents...</div>';
  if(stats)stats.innerHTML='';
  docsLoadingPromise=(async()=>{
    try{
      allDocs=await sbFetch('qas2_documents?select='+DOC_LIST_FIELDS+'&order=upload_date.desc,created_at.desc')||[];
      docsLoadedAt=Date.now();
    }catch(e){
      allDocs=[];
      if(list)list.innerHTML='<div class="empty">Unable to load documents</div>';
      return [];
    }finally{
      docsLoadingPromise=null;
    }
    renderDocStats(allDocs);
    scheduleRender(()=>renderDocs(allDocs));
    return allDocs;
  })();
  return docsLoadingPromise;
}

function renderDocStats(docs){
  const stats=document.getElementById('doc-stats');
  if(!stats)return;
  const cats=[...new Set(docs.map(d=>d.category).filter(Boolean))];
  const total=docs.length;
  stats.innerHTML=`
    <div style="background:#fff;border:1px solid var(--border);border-radius:8px;padding:10px 16px;display:flex;align-items:center;gap:10px">
      <span style="font-size:22px;font-weight:800;color:var(--navy)">${total}</span>
      <span style="font-size:11px;color:var(--gray);text-transform:uppercase;letter-spacing:.06em">Total Documents</span>
    </div>
    ${cats.slice(0,5).map(c=>`
    <div style="background:#fff;border:1px solid var(--border);border-radius:8px;padding:10px 16px;display:flex;align-items:center;gap:10px">
      <span style="font-size:18px;font-weight:800;color:var(--purple)">${docs.filter(d=>d.category===c).length}</span>
      <span style="font-size:11px;color:var(--gray)">${c}</span>
    </div>`).join('')}`;
}

function filterDocs(){
  const q=(document.getElementById('doc-search').value||'').toLowerCase();
  const sys=document.getElementById('doc-filter-system').value;
  const cat=document.getElementById('doc-filter-cat').value;
  const filtered=((Array.isArray(allDocs)?allDocs:[])).filter(d=>
    (!q||(d.title||'').toLowerCase().includes(q)||(d.doc_no||'').toLowerCase().includes(q)||(d.system_name||'').toLowerCase().includes(q))&&
    (!sys||d.system_name===sys)&&
    (!cat||d.category===cat)
  );
  scheduleRender(()=>renderDocs(filtered));
}

function formatDocDate(v){
  if(!v) return '–';
  const d=new Date(v);
  if(Number.isNaN(d.getTime())) return v;
  return (formatDocDate._f||(formatDocDate._f=new Intl.DateTimeFormat('en-GB',{day:'2-digit',month:'short',year:'numeric'}))).format(d);
}

function renderDocs(docs){
  syncDocsUI();
  const list=document.getElementById('doc-list');
  if(!list)return;
  const dkey=viewKey('#view-docs .filters input, #view-docs .filters select, #view-docs select, #view-docs input[type=search]')+'|'+(isAdmin()?1:0);
  if(sameAsDrawn('docs',docs,dkey,list.firstElementChild))return;
  markDrawn('docs',docs,dkey);
  if(!docs.length){list.innerHTML='<div class="empty">No documents found</div>';return;}
  const icons={'application/pdf':'📄','application/vnd.ms-excel':'📊','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet':'📊','application/msword':'📝','application/vnd.openxmlformats-officedocument.wordprocessingml.document':'📝','image/jpeg':'🖼️','image/png':'🖼️'};
  list.innerHTML=`<div style="background:#fff;border:1px solid var(--border);border-radius:var(--radius-md);overflow:hidden">
    <table style="width:100%;border-collapse:collapse;font-size:12.5px">
      <thead><tr>
        <th style="padding:10px 12px;background:var(--navy);color:#fff;font-size:10px;font-weight:700;text-transform:uppercase;letter-spacing:.07em;text-align:left">Document</th>
        <th style="padding:10px 12px;background:var(--navy);color:#fff;font-size:10px;font-weight:700;text-transform:uppercase;letter-spacing:.07em">System</th>
        <th style="padding:10px 12px;background:var(--navy);color:#fff;font-size:10px;font-weight:700;text-transform:uppercase;letter-spacing:.07em">Category</th>
        <th style="padding:10px 12px;background:var(--navy);color:#fff;font-size:10px;font-weight:700;text-transform:uppercase;letter-spacing:.07em">Rev.</th>
        <th style="padding:10px 12px;background:var(--navy);color:#fff;font-size:10px;font-weight:700;text-transform:uppercase;letter-spacing:.07em">Uploaded By</th>
        <th style="padding:10px 12px;background:var(--navy);color:#fff;font-size:10px;font-weight:700;text-transform:uppercase;letter-spacing:.07em">Date</th>
        <th style="padding:10px 12px;background:var(--navy);color:#fff;font-size:10px;font-weight:700;text-transform:uppercase;letter-spacing:.07em">Actions</th>
      </tr></thead>
      <tbody>${docs.map((d,i)=>{
        const icon=icons[d.file_type]||'📎';
        const catColor={'SOP':'#1F3864','EOP':'#991B1B','Checklist':'#166534','Training Material':'#6B4FBB','P&ID':'#92400E','Datasheet':'#0369A1','Vendor Manual':'#374151','Commissioning Report':'#065F46'}[d.category]||'#374151';
        const safeName=(d.file_name||'document').replace(/'/g,'');
        return `<tr style="background:${i%2===0?'#fff':'#FAFBFF'}">
          <td style="padding:10px 12px;vertical-align:middle">
            <div style="display:flex;align-items:center;gap:8px">
              <span style="font-size:20px">${icon}</span>
              <div>
                <div style="font-weight:700;color:var(--navy);font-size:13px">${escapeHtml(d.title)}</div>
                ${d.doc_no?`<div style="font-size:10px;color:var(--gray);font-family:monospace;margin-top:1px">${escapeHtml(d.doc_no)}</div>`:''}
              </div>
            </div>
          </td>
          <td style="padding:10px 12px;font-size:11px;color:#555">${escapeHtml(d.system_name||'–')}</td>
          <td style="padding:10px 12px">
            ${d.category?`<span style="background:${catColor}22;color:${catColor};font-size:10px;font-weight:700;padding:2px 9px;border-radius:20px;border:1px solid ${catColor}44">${escapeHtml(d.category)}</span>`:'–'}
          </td>
          <td style="padding:10px 12px;font-size:11px;color:var(--gray);font-family:monospace">${escapeHtml(d.revision||'Rev.0')}</td>
          <td style="padding:10px 12px;font-size:11px;color:#555">${escapeHtml(d.uploaded_by||'–')}</td>
          <td style="padding:10px 12px;font-size:11px;color:var(--gray);white-space:nowrap">${formatDocDate(d.upload_date||d.created_at)}</td>
          <td style="padding:10px 12px">
            <div style="display:flex;gap:5px;flex-wrap:wrap">
              <button class="btn sm" onclick="viewDoc('${d.id}')">👁 View</button>
              <button class="btn sm primary" onclick="downloadDoc('${d.id}','${safeName}')">⬇ Download</button>
              ${canEditDocs()?`<button class="btn sm" onclick="editDoc('${d.id}')">✏ Edit</button>`:''}
              ${canDeleteDocs()?`<button class="btn sm danger" onclick="deleteDoc('${d.id}')">🗑 Delete</button>`:''}
            </div>
          </td>
        </tr>`;
      }).join('')}</tbody>
    </table>
  </div>`;
}

async function downloadDoc(id,fileName){
  showToast('Preparing download...');
  try{
    const rows=await sbFetch('qas2_documents?id=eq.'+id+'&select=*');
    if(!rows||!rows.length){showToast('Document not found','error');return;}
    const d=rows[0];
    let href=d.file_data,tmp=null;
    if(isSbRef(href)){const blob=await (await fetch(await sbFileUrl(href))).blob();href=tmp=URL.createObjectURL(blob);}
    const a=document.createElement('a');
    a.href=href;
    a.download=d.file_name||fileName;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    if(tmp)setTimeout(()=>URL.revokeObjectURL(tmp),60000);
    showToast('Download started ✓','success');
  }catch(e){showToast('Error: '+e.message,'error');}
}

function closeDocViewModal(){
  document.getElementById('doc-view-modal-bg').classList.remove('show');
}

async function viewDoc(id){
  try{
    const rows=await sbFetch('qas2_documents?id=eq.'+id+'&select=*');
    if(!rows||!rows.length){showToast('Document not found','error');return;}
    const d=rows[0];
    if(isSbRef(d.file_data))d.file_data=await sbFileUrl(d.file_data);
    document.getElementById('doc-view-title').textContent=d.title||'Document';
    let preview='';
    if((d.file_type||'').includes('pdf')){
      preview=`<iframe src="${d.file_data}" style="width:100%;height:68vh;border:1px solid var(--border);border-radius:8px"></iframe>`;
    }else if((d.file_type||'').startsWith('image/')){
      preview=`<div style="text-align:center"><img src="${d.file_data}" style="max-width:100%;max-height:68vh;border-radius:8px;border:1px solid var(--border)"></div>`;
    }else{
      preview=`<div style="padding:18px;border:1px dashed var(--border);border-radius:8px;background:#fafbff;color:#555">Preview is not available for this file type. Please use Download.</div>`;
    }
    document.getElementById('doc-view-body').innerHTML=`
      <div class="detail-grid">
        <div class="detail-label">Document No.</div><div>${escapeHtml(d.doc_no||'–')}</div>
        <div class="detail-label">System</div><div>${escapeHtml(d.system_name||'–')}</div>
        <div class="detail-label">Category</div><div>${escapeHtml(d.category||'–')}</div>
        <div class="detail-label">Revision</div><div>${escapeHtml(d.revision||'Rev.0')}</div>
        <div class="detail-label">Uploaded By</div><div>${escapeHtml(d.uploaded_by||'–')}</div>
        <div class="detail-label">Date</div><div>${formatDocDate(d.upload_date||d.created_at)}</div>
      </div>
      <div style="display:flex;gap:8px;margin-bottom:14px"><button class="btn primary" onclick="downloadDoc('${d.id}','${(d.file_name||'document').replace(/'/g,'')}')">⬇ Download</button></div>
      ${preview}`;
    document.getElementById('doc-view-modal-bg').classList.add('show');
  }catch(e){showToast('Error: '+e.message,'error');}
}

async function editDoc(id){
  if(!canEditDocs()){showToast('You do not have permission to edit documents.','error');return;}
  try{
    const rows=await sbFetch('qas2_documents?id=eq.'+id+'&select=*');
    if(!rows||!rows.length){showToast('Document not found','error');return;}
    const d=rows[0];
    window.editingDocId=d.id;
    window.editingDocExistingData=d;
    document.getElementById('doc-upload-form').style.display='block';
    document.getElementById('doc-title').value=d.title||'';
    document.getElementById('doc-no').value=d.doc_no||'';
    const systemPicker=document.getElementById('doc-system');
    systemPicker.querySelectorAll('[data-legacy]').forEach(el=>el.remove());
    if(['ST-11','ST-12'].includes(d.system_name)){
      const legacy=new Option(d.system_name+' (legacy)',d.system_name);
      legacy.dataset.legacy='true';systemPicker.add(legacy);
    }
    systemPicker.value=d.system_name||'';
    document.getElementById('doc-category').value=d.category||'';
    document.getElementById('doc-rev').value=d.revision||'';
    document.getElementById('doc-file').value='';
    resetPendingDocFile();
    const info=document.getElementById('doc-file-info');
    info.style.display='block';
    info.textContent='Current file: '+(d.file_name||'document')+' (choose another file only if you want to replace it)';
    const btn=document.querySelector('#doc-upload-form .btn.primary');
    const titleBar=document.querySelector('#doc-upload-form > div');
    if(btn) btn.textContent='Save Changes';
    if(titleBar) titleBar.textContent='Edit Document';
    document.getElementById('doc-upload-form').scrollIntoView({behavior:'smooth',block:'start'});
  }catch(e){showToast('Error: '+e.message,'error');}
}

async function deleteDoc(id){
  if(!canDeleteDocs()){showToast('You do not have permission to delete documents.','error');return;}
  if(!confirm('Delete this document?')) return;
  try{
    await sbFetch('qas2_documents?id=eq.'+id,'DELETE');
    allDocs=(Array.isArray(allDocs)?allDocs:[]).filter(d=>d.id!==id);
    renderDocStats(allDocs);
    renderDocs(allDocs);
    showToast('Document deleted successfully ✓','success');
  }catch(e){showToast('Error: '+e.message,'error');}
}

function closePrintArea(){
  const pa=document.getElementById('print-area');
  pa.style.display='none';
  const pab=pa.querySelector('.pt-no-print');
  if(pab)pab.style.display='none';
  if(currentUser){
    document.getElementById('login-screen').style.display='none';
    document.getElementById('main-app').style.display='block';
  }
}

function closeHandoverReport(){
  document.getElementById('handover-report').style.display='none';
  const hrBtns=document.getElementById('handover-btns');
  if(hrBtns)hrBtns.style.display='none';
  if(currentUser){
    document.getElementById('login-screen').style.display='none';
    document.getElementById('main-app').style.display='block';
  }
}
