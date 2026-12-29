// ══ DAILY REPORT ══
let drPendingPhotos=[];
let editTicketExistingPhotos=[];
let editTicketNewPhotos=[];
let logoBase64Promise=null;
let cachedStyleText='';
let editReportPhotos=[];
let editReportOriginalPhotos=[];
let allDocs=[];
let pendingDocFileData='';
let uiTimers={};
// daily report view mode state is managed through window.__QAS2_APP_STATE
function debounceByKey(key,fn,wait=180){
  clearTimeout(uiTimers[key]);
  uiTimers[key]=setTimeout(fn,wait);
}
function debouncedLoadTickets(force=false){debounceByKey('tickets',()=>loadTickets(force),180);}
function debouncedLoadTodayReports(force=false){debounceByKey('reports',()=>loadTodayReports(force),180);}
function debouncedFilterDocs(){debounceByKey('docs',()=>filterDocs(),160);}
// draws the next batch when a sentinel element scrolls into view (falls back to idle time)
function lazyMore(sentinel,next){
  if(!sentinel)return;
  if('IntersectionObserver' in window){const io=new IntersectionObserver(es=>{if(es.some(e=>e.isIntersecting)){io.disconnect();next();}},{rootMargin:'900px 0px'});io.observe(sentinel);}
  else requestIdleTask(next,200);
}
function scheduleRender(fn){
  if(window.requestAnimationFrame){requestAnimationFrame(fn);}else{setTimeout(fn,0);}
}
let pendingDocFileName='';
let pendingDocFileType='';
let pendingDocFileReady=false;
let docsLoadedAt=0;
let docsLoadingPromise=null;
const DOCS_CACHE_MS=120000;
const DATA_URL_WARNING_MB=6;

function validateDailyReportForm(){
  const reportDate=document.getElementById('dr-date')?.value||'';
  const activities=document.getElementById('dr-activities')?.value.trim()||'';
  const system=document.getElementById('dr-system')?.value.trim()||'';
  const achievements=document.getElementById('dr-achievements')?.value.trim()||'';
  const issues=document.getElementById('dr-issues')?.value.trim()||'';
  if(!reportDate) return {ok:false,message:'Please select the report date.',focus:'dr-date'};
  if(!system && !activities && !achievements && !issues && !draItems().length) return {ok:false,message:'Add at least one activity or fill in a report field.',focus:'dr-system'};
  if(reportDate>drToday()) return {ok:false,message:'The report date cannot be in the future.',focus:'dr-date'};
  return {ok:true};
}

async function initDailyReport(mode){
  if(mode)setDRViewModeState(mode);
  const d=new Date();
  document.getElementById('dr-date').value=drToday();
  document.getElementById('dr-date-display').textContent=
    d.toLocaleDateString('en-GB',{day:'2-digit',month:'long',year:'numeric'});
  if(currentUser){
    document.getElementById('dr-name').value=currentUser.name;
    document.getElementById('dr-role').value=
      currentUser.role==='admin'?'SCE – Senior Commissioning Engineer':
      currentUser.role==='supervisor'?'Commissioning Engineer':'Field Operator';
  }
  const isRegister=getDRViewModeState()==='register';
  // report number preview loads in the background so the page shows at once
  if(!isRegister)peekNextCounter('DAR_GLOBAL','qas2_daily_reports','report_no',true)
    .then(next=>{document.getElementById('dr-rep-no').value=formatDailyReportRef(next,d);})
    .catch(()=>{document.getElementById('dr-rep-no').value=formatDailyReportRef(1,d);});
  const entryPane=document.getElementById('dr-entry-pane');
  const registerPane=document.getElementById('dr-register-pane');
  const headerNew=document.getElementById('dr-header-new');
  const headerRegister=document.getElementById('dr-header-register');
  const title=document.getElementById('dr-page-title');
  if(entryPane)entryPane.style.display=isRegister?'none':'block';
  if(registerPane)registerPane.style.display=isRegister?'block':'none';
  if(headerNew)headerNew.style.display=isRegister?'none':'flex';
  if(headerRegister)headerRegister.style.display=isRegister?'flex':'none';
  if(title)title.textContent=isRegister?'Daily Report Register':'New Daily Report';
  if(!isRegister){
    drPendingPhotos=[];
    renderDRPhotoPreview();
    drInitForm();
  }
  const drAllReports=document.getElementById('dr-all-reports'); if(drAllReports)drAllReports.style.display=isRegister?'block':'none';
  if(isRegister)loadTodayReports();
  if(document.getElementById('dr-submit-btns'))document.getElementById('dr-submit-btns').style.display=isRegister?'none':'flex';
  if(currentUser&&currentUser.role==='admin'){
    document.getElementById('dr-compile-btn').style.display=isRegister?'inline-block':'none';
  } else if(document.getElementById('dr-compile-btn')) {
    document.getElementById('dr-compile-btn').style.display='none';
  }
}


async function handleDRPhotos(e){
  const files=Array.from(e.target.files||[]);
  if(!files.length)return;
  const input=e.target;
  const originalTitle=input.title||'';
  input.disabled=true;
  input.title='Optimizing images...';
  try{
    const compressed=await compressFiles(files);
    drPendingPhotos.push(...compressed);
    renderDRPhotoPreview();
  }finally{
    input.disabled=false;
    input.title=originalTitle;
    input.value='';
  }
}

function renderDRPhotoPreview(){
  document.getElementById('dr-photo-preview').innerHTML=drPendingPhotos.map((s,i)=>
    `<div class="photo-thumb"><img src="${s}" onclick="openLightbox('${s}')"><button class="del" onclick="removeDRPhoto(${i})">&#x2715;</button></div>`
  ).join('');
}

function removeDRPhoto(i){drPendingPhotos.splice(i,1);renderDRPhotoPreview();}

async function handleEditReportPhotos(e){
  const files=Array.from(e.target.files||[]);
  if(!files.length)return;
  const input=e.target;
  input.disabled=true;
  try{
    const compressed=await compressFiles(files);
    editReportPhotos.push(...compressed);
    renderEditReportPhotoPreview();
  }finally{
    input.disabled=false;
    input.value='';
  }
}
function renderEditReportPhotoPreview(){
  const el=document.getElementById('edit-report-photo-preview');
  if(!el)return;
  el.innerHTML=editReportPhotos.map((s,i)=>
    `<div class="photo-thumb"><img src="${s}" onclick="openLightbox('${s}')"><button class="del" onclick="removeEditReportPhoto(${i})">&#x2715;</button></div>`
  ).join('') || '<div style="font-size:11px;color:#888;padding:8px 2px">No photos attached.</div>';
}
function removeEditReportPhoto(i){editReportPhotos.splice(i,1);renderEditReportPhotoPreview();}

async function submitDailyReport(){
  const validation=validateDailyReportForm();
  if(!validation.ok){
    showToast(validation.message,'error');
    const focusEl=document.getElementById(validation.focus);
    if(focusEl)focusEl.focus();
    return;
  }
  const drItemsList=draItems();
  const drNotesTxt=document.getElementById('dr-activities').value.trim();
  const activities=[draText(drItemsList),drNotesTxt].filter(Boolean).join('\n');
  const system=document.getElementById('dr-system').value.trim()||[...new Set(drItemsList.map(x=>x.sys).filter(Boolean))].join(', ');

  const btn=document.getElementById('dr-submit-btn');
  if(btn){btn.disabled=true;btn.textContent='Submitting...';}

  try{
    // Generate sequential report number
    const selectedDate=document.getElementById('dr-date').value||new Date().toISOString().split('T')[0];
    let repNo=formatDailyReportRef(1,new Date(selectedDate));
    try{
      const refDate=new Date(selectedDate);
      const next=await reserveNextCounter('DAR_GLOBAL','qas2_daily_reports','report_no');
      repNo=formatDailyReportRef(next,refDate);
    }catch(e){
      repNo=formatDailyReportRef(await getExistingMaxSequence('qas2_daily_reports','report_no')+1,new Date(selectedDate));
    }
    const drData={
      report_no:repNo,
      report_date:document.getElementById('dr-date').value,
      prepared_by:currentUser.name,
      submitted_by_username:currentUser.username,
      role:document.getElementById('dr-role').value||'Field Operator',
      system_worked:system||'General',
      systems:system||'General',
      content:activities||'General activities',
      achievements:document.getElementById('dr-achievements').value.trim()||'None reported',
      issues:document.getElementById('dr-issues').value.trim()||'No issues',
      next_plan:document.getElementById('dr-plans').value.trim()||'Continue commissioning activities',
    };
    if(drPendingPhotos.length)drData.photos=await sbStoreList(drPendingPhotos,'reports/'+String(drData.report_date||drToday()).slice(0,7));
    if(drItemsList.length&&drHasItems!==false)drData.items=drItemsList;

    await drPost(drData);
    showToast('Report '+repNo+' submitted ✓','success');
    clearDRForm();
    invalidateReportsCache();
    loadTodayReports(true);
  }catch(e){showToast('Error: '+e.message);}
  if(btn){btn.disabled=false;btn.textContent='✓ Submit Report';}
}

function clearDRForm(){
  ['dr-system','dr-activities','dr-achievements','dr-issues','dr-plans']
    .forEach(id=>document.getElementById(id).value='');
  draRows=[];draRender();drClearDraft();
  drPendingPhotos=[];
  renderDRPhotoPreview();
}


function formatDateTime(v){
  if(!v) return '–';
  const d=new Date(v);
  if(Number.isNaN(d.getTime())) return v;
  formatDateTime._f=formatDateTime._f||new Intl.DateTimeFormat('en-GB',{day:'2-digit',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit',hour12:false});
  return formatDateTime._f.format(d);
}

function getReportFilterDate(){
  const inp=document.getElementById('dr-date-filter');
  return (inp&&inp.value)||'';
}

function clearTodayReportsDate(){
  const inp=document.getElementById('dr-date-filter');
  if(inp)inp.value='';
  loadTodayReports(true);
}

function buildReportsToolbar(reports){
  return `<div style="display:flex;align-items:center;gap:10px;padding:8px 12px;background:#EEF2F8;border-radius:6px;margin-bottom:10px;font-size:11px;font-weight:600;color:#1F3864">
      <input type="checkbox" id="chk-all" onchange="toggleAllReports(this.checked)" checked style="width:15px;height:15px;cursor:pointer">
      <label for="chk-all" style="cursor:pointer">Select All (${reports.length} reports)</label>
    </div>`;
}
function renderReportsList(reports, selectedDate){
  const list=document.getElementById('dr-reports-list');
  if(!list)return;
  const countEl=document.getElementById('dr-submitted-count');
  const captionEl=document.getElementById('dr-reports-caption');
  if(countEl)countEl.textContent=reports.length;
  if(captionEl) captionEl.textContent=selectedDate?`Showing reports uploaded on ${selectedDate}`:'Showing all submitted reports ordered by upload date';
  if(!reports.length){list.innerHTML=`<div class="empty">${selectedDate?`No reports found for ${selectedDate}`:'No reports found'}</div>`;return;}
  const top=buildReportsToolbar(reports);
  const firstChunk=reports.slice(0,12);
  const rest=reports.slice(12);
  const cardHtml=(r)=>`
      <div class="dr-report-card" id="rcard-${r.id}">
        <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px">
          <div style="display:flex;align-items:center;gap:10px">
            <input type="checkbox" class="report-chk" data-id="${r.id}" checked style="width:15px;height:15px;cursor:pointer;flex-shrink:0">
            <div>
              <div class="dr-report-user">${escapeHtml(r.report_no||'–')} &nbsp;—&nbsp; ${escapeHtml(r.prepared_by||r.submitted_by_username||'–')}</div>
              <div class="dr-report-meta">${escapeHtml(r.role||'–')} &nbsp;•&nbsp; Report Date: ${escapeHtml(r.report_date||'–')} &nbsp;•&nbsp; Uploaded: ${formatDateTime(r.created_at)||'–'} &nbsp;•&nbsp; ${escapeHtml(r.system_worked||'No system entered')}</div>
            </div>
          </div>
          <div style="display:flex;gap:6px;align-items:center">
            <button class="btn sm" onclick="drOpenBuilder(['${r.id}'])" style="font-size:10px;padding:3px 8px">🖨 Print / PDF</button>
            ${canEditReport(r)?`<button class="btn sm" onclick="editReport('${r.id}')" style="font-size:10px;padding:3px 8px;background:#FFF3CD">✏️</button>`:''}
            ${canDeleteReport(r)?`<button class="btn sm danger" onclick="deleteReport('${r.id}','${r.report_no||r.id}')" style="font-size:10px;padding:3px 8px">🗑</button>`:''}
            <span style="background:#E2EFDA;color:#375623;font-size:10px;font-weight:700;padding:3px 10px;border-radius:10px">✓ Submitted</span>
          </div>
        </div>
        <div class="dr-report-body" id="rbody-${r.id}">
          ${(()=>{const its=drShowItems(r);return its?`<div class="drc-lbl">Activities</div>`+drItemsTable(its):`<div class="drc-lbl">Activities</div><div class="drc-txt">${escapeHtml(r.content||'–')}</div>`;})()}
          ${Array.isArray(r.items)&&r.items.length&&drNotes(r)?`<div class="drc-txt" style="margin-bottom:8px"><b>Notes: </b>${escapeHtml(drNotes(r))}</div>`:''}
          ${r.achievements&&r.achievements!=='None reported'?`<div class="drc-call ok"><span class="ic" aria-hidden="true">✓</span><div><b>Achievements</b>${escapeHtml(r.achievements)}</div></div>`:''}
          ${!drNoIssue(r.issues)?`<div class="drc-call neg"><span class="ic" aria-hidden="true">!</span><div><b>Issues &amp; challenges</b>${escapeHtml(r.issues)}</div></div>`:''}
          <div class="drc-call info"><span class="ic" aria-hidden="true">➜</span><div><b>Plan for next working day</b>${escapeHtml(r.next_plan||'–')}</div></div>
        </div>
      </div>`;
  list.innerHTML=top + firstChunk.map(cardHtml).join('') + (rest.length?'<div id="dr-report-rest"></div><div id="dr-report-more" class="lazy-more">Loading more reports…</div>':'');
  if(!drSelAll)list.querySelectorAll('.report-chk').forEach(c=>c.checked=false);
  const chkAll=document.getElementById('chk-all');if(chkAll)chkAll.checked=drSelAll;
  if(rest.length){
    const tok=(renderReportsList._tok=(renderReportsList._tok||0)+1);let i=0;
    const next=()=>{if(tok!==renderReportsList._tok)return;const holder=document.getElementById('dr-report-rest');if(!holder)return;
      holder.insertAdjacentHTML('beforeend',rest.slice(i,i+25).map(cardHtml).join(''));
      if(!drSelAll)holder.querySelectorAll('.report-chk').forEach(c=>c.checked=false);
      i+=25;const s=document.getElementById('dr-report-more');
      if(i<rest.length){s.textContent='Loading more reports… ('+(12+i)+' of '+reports.length+')';lazyMore(s,next);}else if(s)s.remove();};
    lazyMore(document.getElementById('dr-report-more'),next);
  }
}
function applyReportFiltersAndRender(sourceReports, selectedDate){
  const fkey=(selectedDate||'')+'|'+viewKey('#dr-date-filter,#dr-report-search,#dr-report-sort,#dr-from,#dr-to,#dr-person,#dr-sysf');
  if(sameAsDrawn('dr',sourceReports,fkey,document.querySelector('#dr-reports-list > *')))return;
  markDrawn('dr',sourceReports,fkey);
  let reports=[...(sourceReports||[])];
  const search=(document.getElementById('dr-report-search')?.value||'').trim().toLowerCase();
  const sortMode=(document.getElementById('dr-report-sort')?.value||'ref_desc');
  if(search){
    reports=reports.filter(r=>
      (r.report_no||'').toLowerCase().includes(search)||
      (r.prepared_by||r.submitted_by_username||'').toLowerCase().includes(search)||
      (r.role||'').toLowerCase().includes(search)||
      (r.system_worked||'').toLowerCase().includes(search)||
      (r.content||'').toLowerCase().includes(search)||
      (r.issues||'').toLowerCase().includes(search)||
      (r.achievements||'').toLowerCase().includes(search)
    );
  }
  drFillRegFilters(sourceReports||[]);
  reports=drApplyExtraFilters(reports);
  drCurrentList=reports;
  drRenderSummary(reports);
  drRenderTracker();
  if(sortMode==='uploaded_asc') reports.sort((a,b)=>new Date(a.created_at||a.report_date||0)-new Date(b.created_at||b.report_date||0));
  else if(sortMode==='ref_desc') reports.sort((a,b)=>extractRefSequence(b.report_no)-extractRefSequence(a.report_no));
  else if(sortMode==='ref_asc') reports.sort((a,b)=>extractRefSequence(a.report_no)-extractRefSequence(b.report_no));
  else if(sortMode==='name') reports.sort((a,b)=>String(a.prepared_by||a.submitted_by_username||'').localeCompare(String(b.prepared_by||b.submitted_by_username||'')) || new Date(b.created_at||b.report_date||0)-new Date(a.created_at||a.report_date||0));
  else reports.sort((a,b)=>new Date(b.created_at||b.report_date||0)-new Date(a.created_at||a.report_date||0));
  renderReportsList(reports, selectedDate);
}
async function loadTodayReports(force=false){
  const selectedDate=getReportFilterDate();
  const list=document.getElementById('dr-reports-list');
  if(!list)return;
  const cacheKey=selectedDate||'ALL';
  const hasCache=Array.isArray(allReportsCache) && reportsCacheDate===cacheKey && allReportsCache.length;
  if(hasCache && !force){
    const before=dataSig(allReportsCache);
    applyReportFiltersAndRender(allReportsCache, selectedDate);
    if((Date.now()-reportsLoadedAt)>=REPORTS_CACHE_MS)
      requestIdleTask(()=>fetchReportsByDate(selectedDate,true).then(rows=>{
        // don't redraw while someone is editing a report, or when nothing changed
        if(edraId||dataSig(rows)===before)return;applyReportFiltersAndRender(rows, selectedDate);}).catch(()=>{}),80);
    return;
  }
  list.innerHTML='<div class="loading"><div class="loading-spinner"></div><br>Loading recent reports...</div>';
  try{
    const reports=[...(await fetchReportsByDate(selectedDate,force)||[])];
    applyReportFiltersAndRender(reports, selectedDate);
  }catch(e){
    list.innerHTML='<div class="empty">Unable to load reports</div>';
    showToast('Unable to load reports','error');
  }
}

let drSelAll=true;
function toggleAllReports(checked){
  drSelAll=!!checked;
  document.querySelectorAll('.report-chk').forEach(cb=>cb.checked=checked);
}

// ── edit a submitted report: same structured form as a new report ──
let edraRows=[],edraId=null;
function edraParse(report){
  // structured rows if saved; otherwise rebuild them from the text ("• System — activity [Status] (KKS)")
  const pi=drParseItems(report);if(pi)return pi.map(r=>({sys:r.sys||'',act:r.act||'',st:DRA_STATUS.includes(r.st)?r.st:'Completed',kks:r.kks||''}));
  const txt=String(report.content||'').trim();if(!txt||txt==='–')return [];
  const sys=String(report.system_worked||'').split(/[,;]+/)[0].trim();
  return [{sys:sys==='General'?'':sys,act:txt,st:'Completed',kks:''}];
}
function edraRender(){
  const box=document.getElementById('edra-rows');if(!box)return;
  if(!edraRows.length)edraRows.push({sys:'',act:'',st:'Completed',kks:''});
  box.innerHTML=`<div class="dra-head" aria-hidden="true"><span>System</span><span>Activity</span><span>Status</span><span>KKS (optional)</span><span></span></div>`+edraRows.map((r,i)=>`
    <div class="dra-row" data-i="${i}">
      <input class="dra-sys" list="dra-systems" value="${escapeHtml(r.sys)}" placeholder="e.g. Fuel Gas System" aria-label="System for activity ${i+1}">
      <textarea class="dra-act" rows="1" placeholder="What was done?" aria-label="Activity ${i+1}">${escapeHtml(r.act)}</textarea>
      <select class="dra-st dra-st-${DRA_STATUS.indexOf(r.st)}" aria-label="Status of activity ${i+1}" onchange="this.className='dra-st dra-st-'+DRA_STATUS.indexOf(this.value)">${DRA_STATUS.map(s=>`<option ${s===r.st?'selected':''}>${s}</option>`).join('')}</select>
      <input class="dra-kks" value="${escapeHtml(r.kks)}" placeholder="10EKH10AP001" aria-label="KKS for activity ${i+1}">
      <button class="dra-del" type="button" onclick="edraRemove(${i})" aria-label="Remove activity ${i+1}" title="Remove">✕</button>
    </div>`).join('');
  box.querySelectorAll('.dra-act').forEach(a=>{draAutoGrow(a);a.addEventListener('input',()=>draAutoGrow(a));});
}
function edraSync(){document.querySelectorAll('#edra-rows .dra-row').forEach(el=>{const i=+el.dataset.i;if(!edraRows[i])return;
  edraRows[i]={sys:el.querySelector('.dra-sys').value,act:el.querySelector('.dra-act').value,st:el.querySelector('.dra-st').value,kks:el.querySelector('.dra-kks').value};});}
function edraAdd(){edraSync();edraRows.push({sys:edraRows.length?edraRows[edraRows.length-1].sys:'',act:'',st:'Completed',kks:''});edraRender();const a=[...document.querySelectorAll('#edra-rows .dra-act')].pop();if(a)a.focus();}
function edraRemove(i){edraSync();edraRows.splice(i,1);edraRender();}
function edraItems(){edraSync();return edraRows.map(r=>({sys:r.sys.trim(),act:r.act.trim(),st:r.st,kks:r.kks.trim()})).filter(r=>r.act||r.sys);}
const edClean=(v,def)=>{v=String(v||'').trim();return v===def||v==='–'?'':v;};

async function editReport(id){
  const report=await fetchReportById(id,false);
  if(!canEditReport(report)){showToast('You do not have permission to edit this report.','error');return;}
  // only one report can be in edit mode at a time
  if(edraId&&edraId!==String(id)&&document.getElementById('edra-rows')&&Array.isArray(allReportsCache)){try{applyReportFiltersAndRender(allReportsCache,getReportFilterDate());}catch(e){}}
  const body=document.getElementById('rbody-'+id);if(!body)return;
  edraId=String(id);edraRows=edraParse(report||{});
  editReportOriginalPhotos=Array.isArray(report?.photos)?[...report.photos]:[];
  editReportPhotos=[...editReportOriginalPhotos];
  const d=String(report.report_date||'').slice(0,10);
  const isAdm=typeof isAdmin==='function'&&isAdmin();
  const minD=isAdm?'':drAddDays(drToday(),-7);
  body.innerHTML=`
    <div class="ed-form">
      <div class="ed-grid">
        <div class="field"><label for="edit-date-${id}">Report date</label><input id="edit-date-${id}" type="date" value="${escapeHtml(d)}" max="${drToday()}" ${minD?`min="${minD}"`:''} onchange="edpPreview('${id}')"></div>
        <div class="field"><label for="edit-sys-${id}">System(s) worked on</label><input id="edit-sys-${id}" value="${escapeHtml(edClean(report.system_worked,'General'))}" placeholder="Filled from the activities if left empty"></div>
      </div>
      <div class="field"><label>Activities</label>
        <div class="dra-tools"><button class="btn sm" type="button" id="edra-polish" onclick="edraPolishUndo?edraPolishRevert():edraPolishAll()" title="Tidies the wording of every activity into plain report English — you can undo">✎ Polish wording</button><span class="dra-hint">One line per activity</span></div>
        <div id="edp-box-${id}" class="drp-box" aria-live="polite"></div>
        <div id="edra-rows" class="dra-rows"></div>
        <button class="btn" type="button" onclick="edraAdd()" style="font-size:11px;margin-top:6px;align-self:flex-start">+ Add activity</button></div>
      <div class="field"><label for="edit-ach-${id}">Achievements</label><textarea id="edit-ach-${id}" rows="2" placeholder="Anything finished or signed off today">${escapeHtml(edClean(report.achievements,'None reported'))}</textarea></div>
      <div class="field"><label for="edit-issues-${id}">Issues &amp; challenges</label><textarea id="edit-issues-${id}" rows="2" placeholder="Leave empty if there were no issues">${escapeHtml(edClean(report.issues,'No issues'))}</textarea></div>
      <div class="field"><label for="edit-plan-${id}">Plan for next working day</label><textarea id="edit-plan-${id}" rows="2">${escapeHtml(edClean(report.next_plan,''))}</textarea></div>
      <div class="field">
        <label>Report photos</label>
        <div class="photo-area" onclick="document.getElementById('edit-report-photo-input').click()" style="padding:14px">
          <input type="file" id="edit-report-photo-input" accept="image/*" multiple onchange="handleEditReportPhotos(event)" style="display:none">
          <div class="ico">&#128247;</div>
          <p>Click to add or remove report photos</p>
          <small>Changes apply when you save the report</small>
        </div>
        <div class="photo-grid" id="edit-report-photo-preview"></div>
      </div>
      <div style="display:flex;gap:8px;justify-content:flex-end">
        <button class="btn" onclick="edraId=null;loadTodayReports()" style="font-size:11px">Cancel</button>
        <button class="btn primary" id="edit-save-${id}" onclick="saveEditReport('${id}')" style="font-size:11px">✓ Save changes</button>
      </div>
    </div>`;
  draFillSystems();
  edraPolishUndo=null;
  edraRender();
  renderEditReportPhotoPreview();
  edpPreview(id);
}
let edraPolishUndo=null;
function edraPolishAll(){edraSync();const before=JSON.parse(JSON.stringify(edraRows));let n=0;edraRows.forEach(r=>{const p=drPolish(r.act);if(p&&p!==r.act){r.act=p;n++;}});
  if(!n){showToast('The wording already looks clean ✓');return;}edraPolishUndo=before;edraRender();
  showToast(`${n} activit${n>1?'ies':'y'} tidied — press Undo to go back`,'success');const b=document.getElementById('edra-polish');if(b)b.textContent='↶ Undo polish';}
function edraPolishRevert(){if(!edraPolishUndo)return;edraRows=edraPolishUndo;edraPolishUndo=null;edraRender();showToast('Wording restored');const b=document.getElementById('edra-polish');if(b)b.textContent='✎ Polish wording';}
async function edpPreview(id){const box=document.getElementById('edp-box-'+id);if(!box)return;const d=document.getElementById('edit-date-'+id)?.value||drToday();
  try{const all=await fetchAllTickets(false)||[];const s=drpStats(all,d,d);const me=currentUser?drpStats(all,d,d,[currentUser.name,currentUser.username]):null;
    box.innerHTML=`<span class="drp-t">Punch List on ${escapeHtml(d)}</span><span><b>${s.raised.length}</b> raised${me?` (${me.raised.length} by you)`:''}</span><span><b>${s.closed.length}</b> closed</span><span><b>${s.openAt.length}</b> open in total</span><span class="${s.overdueAt.length?'bad':''}"><b>${s.overdueAt.length}</b> overdue</span><span class="drp-note">These numbers are added automatically when you print the report — you choose what to show.</span>`;}catch(e){box.innerHTML='';}}

async function saveEditReport(id){
  const report=allReportsCache.find(r=>String(r.id)===String(id))||await fetchReportById(id,false);
  if(!canEditReport(report)){showToast('You do not have permission to update this report.','error');return;}
  const items=edraItems();
  if(!items.length){showToast('Add at least one activity.','error');return;}
  if(items.some(x=>!x.act)){showToast('Each activity needs a description.','error');return;}
  const date=document.getElementById('edit-date-'+id).value;
  const isAdm=typeof isAdmin==='function'&&isAdmin();
  if(!date||date>drToday()){showToast('Pick a valid report date (not in the future).','error');return;}
  if(!isAdm&&date<drAddDays(drToday(),-7)&&date!==String(report.report_date||'').slice(0,10)){showToast('Only admins can move a report more than 7 days back.','error');return;}
  const sysIn=document.getElementById('edit-sys-'+id).value.trim();
  const sys=sysIn||[...new Set(items.map(x=>x.sys).filter(Boolean))].join(', ')||'General';
  const data={report_date:date,system_worked:sys,content:draText(items),
    achievements:document.getElementById('edit-ach-'+id).value.trim()||'None reported',
    issues:document.getElementById('edit-issues-'+id).value.trim()||'No issues',
    next_plan:document.getElementById('edit-plan-'+id).value.trim()||'Continue commissioning activities',
    photos:await sbStoreList(editReportPhotos,'reports/'+String(date).slice(0,7)),items};
  // created_at is not sent, so the upload time stays as it was
  const btn=document.getElementById('edit-save-'+id);if(btn){btn.disabled=true;btn.textContent='Saving…';}
  try{
    if(drHasItems===false){delete data.items;}
    try{await sbFetch('qas2_daily_reports?id=eq.'+id,'PATCH',data);}
    catch(e){if(data.items&&/items/i.test(e.message)){delete data.items;drHasItems=false;await sbFetch('qas2_daily_reports?id=eq.'+id,'PATCH',data);}else throw e;}
    showToast('Report updated ✓');
    edraId=null;
    invalidateReportsCache();
    if(typeof invalidateReportDetailCache==='function')invalidateReportDetailCache(id);
    loadTodayReports(true);
  }catch(e){showToast('Error: '+e.message,'error');if(btn){btn.disabled=false;btn.textContent='✓ Save changes';}}
}


async function deleteReport(id, no){
  const report=allReportsCache.find(r=>String(r.id)===String(id));
  if(!canDeleteReport(report)){showToast('Only admins can delete reports.','error');return;}
  if(!confirm('Delete report '+no+'? This cannot be undone.'))return;
  try{
    await sbFetch('qas2_daily_reports?id=eq.'+id,'DELETE');
    showToast('Report '+no+' deleted');
    invalidateReportsCache();
    invalidateReportDetailCache(id);
    loadTodayReports(true);
  }catch(e){showToast('Error: '+e.message);}
}

async function compileMasterReport(){
  try{requireRole('supervisor','Only supervisors or admins can compile the master report.');}catch(e){return;}
  const selectedDate=getReportFilterDate();
  const allReports=await fetchReportsByDate(selectedDate,false)||[];
  if(!allReports.length){alert('No reports found for the selected date.');return;}
  // Get selected report IDs from checkboxes
  const selectedIds=drTickedIds();
  const reports=selectedIds.length?allReports.filter(r=>selectedIds.includes(String(r.id))):allReports;
  if(!reports.length){alert('Please select at least one report.');return;}
  const allPunches=(await fetchAllTickets(false)||[]).filter(t=>t.status==='OPEN').map(({no,id,system_name,priority,description})=>({no,id,system_name,priority,description}));
  const selectedTicketIds=document.querySelector('.ticket-chk')?getSelectedRegisterTicketIds():[];
  const punches=selectedTicketIds.length?allPunches.filter(p=>selectedTicketIds.includes(String(p.id))):allPunches;
  const priA=punches.filter(p=>p.priority==='A').length;
  const priB=punches.filter(p=>p.priority==='B').length;
  const priC=punches.filter(p=>p.priority==='C').length;
  const dateFormatted=new Date(selectedDate).toLocaleDateString('en-GB',{day:'2-digit',month:'long',year:'numeric'});
  const docNo=formatMasterReportRef(await reserveNextCounter('MDAR_GLOBAL','qas2_daily_reports','report_no'),selectedDate);
  const allSystems=[...new Set(reports.flatMap(r=>(r.system_worked||'').split(/,|;/).map(s=>s.trim())))].filter(Boolean);
  const allAchievements=reports.filter(r=>r.achievements&&r.achievements!=='None reported').map(r=>({name:r.prepared_by,text:r.achievements}));
  const allIssues=reports.filter(r=>r.issues&&r.issues!=='No issues').map(r=>({name:r.prepared_by,text:r.issues}));
  const genTime=new Date().toLocaleTimeString('en-GB',{hour:'2-digit',minute:'2-digit'});

  // ── Color palette ──
  const NAVY='#1F3864', GOLD='#C9A84C', RED='#C00000', GREEN='#375623',
        AMBER='#7D5A00', LIGHT='#F8FAFC';

  // ── CSS ──
  const LOGO=WWMC_LOGO;
  const css=`
    *{box-sizing:border-box;margin:0;padding:0}
    body{font-family:'Segoe UI',Arial,sans-serif;color:#1a1a1a;background:#F4F6F9;font-size:11px;line-height:1.5}
    @page{size:A4;margin:8mm 10mm}
    @media print{body{-webkit-print-color-adjust:exact;print-color-adjust:exact;background:#F4F6F9}}

    /* ── HEADER ── */
    .hdr{background:#fff;padding:16px 20px;display:flex;align-items:center;justify-content:space-between;border-bottom:3px solid #1F3864}
    .hdr-brand{display:flex;align-items:center;gap:16px}
    .hdr-logo{width:110px;height:70px;border-radius:12px;overflow:hidden;border:2px solid #e0e6f0;background:#fff;padding:6px 10px;display:flex;align-items:center;justify-content:center;box-shadow:0 2px 10px rgba(0,0,0,0.10)}
    .hdr-logo img{width:94px;height:58px;object-fit:contain}
    .hdr-eyebrow{font-size:8px;font-weight:700;letter-spacing:.18em;text-transform:uppercase;color:#3BB273;margin-bottom:4px}
    .hdr-title{font-size:20px;font-weight:900;color:#1F3864;letter-spacing:.02em;line-height:1.1}
    .hdr-sub{font-size:9px;color:#888;margin-top:3px}
    .hdr-right{text-align:right}
    .hdr-docno{font-family:'Courier New',monospace;font-size:12px;font-weight:700;color:#1F3864;background:#EEF2F8;padding:4px 10px;border-radius:5px;display:inline-block}
    .hdr-date{font-size:9px;color:#888;margin-top:6px}

    /* ── ACCENT BAR ── */
    .accent-line{height:4px;background:linear-gradient(90deg,#3BB273,#6B4FBB 50%,#1F3864);margin-bottom:14px}

    /* ── STAT CARDS ── */
    .stats{display:grid;grid-template-columns:repeat(7,1fr);gap:6px;margin-bottom:14px}
    .stat{background:#fff;border-radius:8px;padding:10px 5px;text-align:center;border:0.5px solid #e0e6f0}
    .stat-num{font-size:22px;font-weight:900;line-height:1;margin-bottom:3px}
    .stat-lbl{font-size:7.5px;font-weight:700;text-transform:uppercase;letter-spacing:.08em;color:#999}

    /* ── SECTION ── */
    .sec{background:#fff;border-radius:8px;border:0.5px solid #e0e6f0;margin-bottom:12px;overflow:hidden}
    .sec-head{padding:10px 14px;display:flex;align-items:center;gap:9px;background:#1F3864;border-radius:6px 6px 0 0}
    .sec-dot{width:7px;height:7px;border-radius:50%;background:#3BB273;flex-shrink:0}
    .sec-head-txt{font-size:11px;font-weight:800;text-transform:uppercase;letter-spacing:.1em;color:#fff}
    .sec-lbl{font-size:10px;font-weight:800;text-transform:uppercase;letter-spacing:.12em;color:#fff}
    .sec-body{padding:10px 12px;background:#fff}

    /* ── SYSTEM TAGS ── */
    .sys-tag{display:inline-block;background:#EEF5FF;color:#1F3864;font-size:9.5px;font-weight:700;padding:4px 12px;border-radius:20px;border:1px solid #C8D8F0;margin:2px}

    /* ── REPORT CARDS ── */
    .rcard{border-left:4px solid #3B82F6;border-radius:0 8px 8px 0;margin-bottom:8px;overflow:hidden;background:#fff;border:0.5px solid #e0e6f0;border-left:4px solid #3B82F6}
    .rcard-head{background:linear-gradient(135deg,#F0F5FF,#EBF5F0);padding:9px 12px;display:flex;justify-content:space-between;align-items:center;border-bottom:0.5px solid #DDE8F5}
    .rcard-no{font-family:'Courier New',monospace;font-size:8.5px;font-weight:700;background:#1F3864;color:#F0C040;padding:3px 8px;border-radius:4px}
    .rcard-name{font-weight:900;font-size:13px;color:#1F3864;margin-left:8px}
    .rcard-role{font-size:9.5px;color:#666;margin-left:6px;font-style:italic}

    .rcard-body{padding:9px 12px;background:#fff}
    .rcard-row{display:grid;grid-template-columns:90px 1fr;gap:3px 8px;margin-bottom:5px;font-size:10px;align-items:start}
    .rcard-key{font-weight:700;color:#555}
    .rcard-val{color:#333;line-height:1.5}
    .rcard-val.green{color:#166534;font-weight:600}
    .rcard-val.red{color:#991B1B;font-weight:600}
    .photo-grid{display:flex;flex-wrap:wrap;gap:6px;margin-top:8px}
    .photo-grid img{width:115px;height:86px;object-fit:cover;border-radius:5px;border:0.5px solid #e0e0e0}

    /* ── SUMMARY ── */
    .sum-item{display:flex;gap:8px;padding:5px 0;font-size:10px;border-bottom:0.5px solid #f0f0f0}
    .sum-item:last-child{border-bottom:none}
    .sum-name{font-weight:700;min-width:100px}
    .sum-text{flex:1;line-height:1.5}

    /* ── PUNCH TABLE ── */
    .ptbl{width:100%;border-collapse:collapse;font-size:9.5px}
    .ptbl thead tr{background:#1F3864}
    .ptbl th{padding:7px 8px;text-align:left;font-weight:700;font-size:8.5px;letter-spacing:.07em;color:#fff}
    .ptbl td{padding:5px 8px;border-bottom:0.5px solid #F0F0F0;vertical-align:top;color:#333}
    .ptbl tr:nth-child(even) td{background:#FAFBFF}
    .pri{display:inline-block;padding:2px 9px;border-radius:4px;font-weight:800;font-size:8.5px}
    .pri-A{background:#FEE2E2;color:#991B1B}
    .pri-B{background:#FEF3C7;color:#92400E}
    .pri-C{background:#DCFCE7;color:#166534}

    /* ── FOOTER ── */
    .page-shell{min-height:calc(297mm - 24mm);display:flex;flex-direction:column}
    .doc-footer{margin-top:auto;padding:10px 12px;display:flex;justify-content:space-between;align-items:center;font-size:8.5px;color:#6B7280;background:#fff;border-top:1px solid #E5E7EB}
    .doc-footer-left{display:flex;align-items:center;gap:10px}
    .doc-footer-logo{height:22px;width:auto;object-fit:contain;opacity:.96}
    .doc-footer-name{font-weight:700;color:#1F3864;letter-spacing:.02em}
    .doc-footer-sub{font-size:7.5px;color:#94A3B8;margin-top:1px}
    .no-tickets{padding:10px 14px;font-size:10px;font-weight:700;color:#166534;background:#F0FDF4;border-left:4px solid #3BB273}
  `;
  let html='';

  // Header
  // Header
  html+=`<div class="hdr">
    <div class="hdr-brand">
      <div class="hdr-logo"><img src="${LOGO}"></div>
      <div>

        <div class="hdr-title">Daily Activity Report</div>
        <div class="hdr-sub">Al-Qassim 2 CCGT Power Plant &nbsp;·&nbsp; Wahat Al Wusta Maintenance Co.</div>
      </div>
    </div>
    <div class="hdr-right">
      <div class="hdr-docno">${docNo}</div>
      <div class="hdr-date">${dateFormatted} &nbsp;|&nbsp; SCE: Mohammed Alharish</div>
    </div>
  </div>
  <div class="accent-line"></div>`;
  // Stats
  html+=`<div class="stats">
    <div class="stat"><div class="stat-num" style="color:#1F3864">${reports.length}</div><div class="stat-lbl">Reports</div></div>
    <div class="stat"><div class="stat-num" style="color:#3BB273">${allSystems.length}</div><div class="stat-lbl">Systems</div></div>
    <div class="stat"><div class="stat-num" style="color:#EF4444">${punches.length}</div><div class="stat-lbl">Open</div></div>
    <div class="stat"><div class="stat-num" style="color:#DC2626">${priA}</div><div class="stat-lbl">Pri-A</div></div>
    <div class="stat"><div class="stat-num" style="color:#D97706">${priB}</div><div class="stat-lbl">Pri-B</div></div>
    <div class="stat"><div class="stat-num" style="color:#3BB273">${priC}</div><div class="stat-lbl">Pri-C</div></div>
    <div class="stat"><div class="stat-num" style="color:#6B4FBB">${allIssues.length}</div><div class="stat-lbl">Issues</div></div>
  </div>`;

  // Systems
  if(allSystems.length){
    html+=`<div class="sec"><div class="sec-head"><span class="sec-dot" style="background:#3BB273"></span><span class="sec-lbl">Systems Worked On Today</span></div>
    <div class="sec-body">${allSystems.map(s=>`<span class="sys-tag">${s}</span>`).join('')}</div></div>`;
  }

  // Individual reports
  html+=`<div class="sec-head" style="background:linear-gradient(135deg,#1F3864,#2A4A7F)"><span class="sec-head-dot"></span><span class="sec-head-txt">Individual Activity Reports (${reports.length})</span></div>
  <div class="sec-body" style="padding:8px">`;
  reports.forEach(r=>{
    const hasPhotos=r.photos&&r.photos.length>0;
    html+=`<div class="rcard">
      <div class="rcard-head">
        <div>
          <span class="rcard-no">${r.report_no||'–'}</span>
          <span class="rcard-name">${r.prepared_by||r.submitted_by_username||'–'}</span>
          <span class="rcard-role">${r.role||''}</span>
        </div>

      </div>
      <div class="rcard-body">
        <div class="rcard-row"><span class="rcard-key">Systems:</span><span class="rcard-val">${r.system_worked||'–'}</span></div>
        <div class="rcard-row"><span class="rcard-key">Activities:</span><span class="rcard-val">${r.content||r.activities||'–'}</span></div>
        ${r.achievements&&r.achievements!=='None reported'?`<div class="rcard-row"><span class="rcard-key">Achievements:</span><span class="rcard-val green">${r.achievements}</span></div>`:''}
        ${r.issues&&r.issues!=='No issues'?`<div class="rcard-row"><span class="rcard-key">Issues:</span><span class="rcard-val red">${r.issues}</span></div>`:''}
        ${r.next_plan?`<div class="rcard-row"><span class="rcard-key">Tomorrow:</span><span class="rcard-val">${r.next_plan}</span></div>`:''}
        ${hasPhotos?`<div class="photo-grid">${r.photos.map(p=>`<img src="${p}">`).join('')}</div>`:''}
      </div>
    </div>`;
  });
  html+='</div>';

  // Achievements summary
  if(allAchievements.length){
    html+=`<div class="sec-head" style="background:#166534"><span class="sec-head-dot"></span><span class="sec-head-txt">Achievements & Milestones (${allAchievements.length})</span></div>
    <div class="sec-body" style="background:#F0FDF4;padding:10px 12px">
      ${allAchievements.map(a=>`<div class="sum-item"><span class="sum-icon" style="color:#3BB273">✓</span><span class="sum-name" style="color:#166534">${a.name}</span><span class="sum-text" style="color:#166534">${a.text}</span></div>`).join('')}
    </div>`;
  }

  // Issues summary
  if(allIssues.length){
    html+=`<div class="sec-head" style="background:#991B1B"><span class="sec-head-dot"></span><span class="sec-head-txt">Issues & Challenges (${allIssues.length})</span></div>
    <div class="sec-body" style="background:#FFF5F5;padding:10px 12px">
      ${allIssues.map(i=>`<div class="sum-item"><span class="sum-icon" style="color:#DC2626">!</span><span class="sum-name" style="color:#991B1B">${i.name}</span><span class="sum-text" style="color:#7F1D1D">${i.text}</span></div>`).join('')}
    </div>`;
  }

  // Open punch tickets
  html+=`<div class="sec-head" style="background:${punches.length?'#991B1B':'#166534'}"><span class="sec-head-dot"></span><span class="sec-head-txt">Open Punch Tickets (${punches.length})</span></div>
  <div class="sec-body">`;
  if(punches.length){
    html+=`<table class="ptbl"><thead><tr>
      <th>Ticket No.</th><th>System</th><th>Priority</th><th>Description</th>
    </tr></thead><tbody>`;
    punches.forEach((p,i)=>{
      html+=`<tr>
        <td style="font-family:'Courier New',monospace;font-weight:700;color:#1F3864;white-space:nowrap">${p.no}</td>
        <td>${p.system_name||'–'}</td>
        <td><span class="pri pri-${p.priority||'C'}">${p.priority||'–'}</span></td>
        <td style="color:#555">${(p.description||'').substring(0,80)}${(p.description||'').length>80?'…':''}</td>
      </tr>`;
    });
    html+='</tbody></table>';
  }else{
    html+='<div class="no-tickets">✓ All punch tickets closed — system ready for handover</div>';
  }
  html+='</div>';

  // Footer
  html+=`<div class="doc-footer">
    <div class="doc-footer-left">
      <img class="doc-footer-logo" src="${LOGO}" alt="WWMC logo">
      <div>
        <div class="doc-footer-name">Wahat Al Wusta Maintenance Co.</div>
        <div class="doc-footer-sub">QAS2 Commissioning Management System</div>
      </div>
    </div>
    <div class="doc-footer-name" style="font-size:8px;font-weight:600;color:#64748B">CORE Platform</div>
  </div>`;

  // ── High-quality PDF via print dialog (vector, no canvas) ──
  const btn=document.getElementById('dr-compile-btn');
  if(btn){btn.disabled=true;btn.textContent='Generating PDF...';}
  try{
    const printHtml=[
      '<!DOCTYPE html>',
      '<html>',
      '<head>',
      '<meta charset="UTF-8">',
      '<title>'+docNo+'<\/title>',
      '<style>',
      css,
      '@page{size:A4;margin:12mm 14mm}',
      '@media print{body{-webkit-print-color-adjust:exact;print-color-adjust:exact}}',
      '<\/style>',
      '<\/head>',
      '<body><div class="page"><div class="page-shell">',
      html,
      '<\/div><\/div><\/body>',
      '<\/html>'
    ].join('');
    const win=window.open('','_blank','width=900,height=700');
    if(!win){showToast('Allow popups to generate PDF');if(btn){btn.disabled=false;btn.textContent='Compile Master Report';}return;}
    win.document.open();
    win.document.write(await sbResolveHtml(printHtml));
    win.document.close();
    win.focus();
    setTimeout(function(){
      try{win.print();}catch(e){}
      if(btn){btn.disabled=false;btn.textContent='Compile Master Report';}
    },800);
  }catch(err){
    showToast('Error: '+err.message);
    if(btn){btn.disabled=false;btn.textContent='Compile Master Report';}
  }
}

function getAllStyleText(){
  return [...document.querySelectorAll('style')].map(s=>s.textContent||'').join('\n');
}
function escapeHtml(v){
  return String(v==null?'':v)
    .replace(/&/g,'&amp;')
    .replace(/</g,'&lt;')
    .replace(/>/g,'&gt;')
    .replace(/"/g,'&quot;')
    .replace(/'/g,'&#39;');
}
async function exportDailyReportsCSV(){
  try{
    const selectedDate=getReportFilterDate();
    const reports=await sbFetch('qas2_daily_reports?report_date=eq.'+selectedDate+'&select=report_no,report_date,prepared_by,submitted_by_username,role,system_worked,content,achievements,issues,next_plan&order=report_no.asc')||[];
    if(!reports.length){showToast('No reports found for the selected date.');return;}
    const header=['Report No.','Date','Prepared By','Submitted Username','Role','Systems Worked','Activities','Achievements','Issues','Plan For Tomorrow'];
    const rows=reports.map(r=>[
      r.report_no,r.report_date,r.prepared_by,r.submitted_by_username,r.role,r.system_worked,r.content,r.achievements,r.issues,r.next_plan
    ].map(v=>'"'+String(v||'').replace(/"/g,'""')+'"').join(','));
    const csv=[header.join(','),...rows].join('\n');
    const a=document.createElement('a');
    a.href='data:text/csv;charset=utf-8,﻿'+encodeURIComponent(csv);
    a.download='QAS2-DailyReports-'+selectedDate+'.csv';
    a.click();
    showToast('Daily reports CSV exported.');
  }catch(err){showToast('Error: '+err.message);}
}

function savePDF(){
  const pa=document.getElementById('print-area');
  if(!pa)return;
  const html=pa.innerHTML;
  const win=window.open('','_blank');
  if(!win){showToast('Allow popups to print');return;}
  win.document.write('<!DOCTYPE html><html><head><meta charset="UTF-8"><title>QAS2 Ticket</title><style>'+
    getAllStyleText()+
    '@page{size:A4;margin:0}body{background:#fff;-webkit-print-color-adjust:exact;print-color-adjust:exact}'+
    '.pt-no-print{display:none!important}'+
    '<\/style><\/head><body>'+html+'<\/body><\/html>');
  win.document.close();
  win.focus();
  setTimeout(()=>{try{win.print();}catch(e){}},600);
}

function closeEditModal(){document.getElementById('edit-modal-bg').classList.remove('show'); editTicketExistingPhotos=[]; editTicketNewPhotos=[]; const el=document.getElementById('edit-photo-preview'); if(el)el.innerHTML=''; const inp=document.getElementById('edit-photo-input'); if(inp)inp.value='';}

async function sendWhatsApp(t){
  const msg=[
    '*QAS2 Punch Ticket: '+(t.no||'')+'*',
    'System: '+(t.system_name||'–'),
    'Priority: '+(t.priority||'–'),
    'Status: '+(t.status||'–'),
    'Description: '+String(t.description||'').substring(0,100)
  ].join('\n');
  window.open('https://wa.me/?text='+encodeURIComponent(msg),'_blank');
}

async function printSingleReport(id){
  const r=await fetchReportById(id,false);
  if(!r)return;
  const win=window.open('','_blank');
  if(!win){showToast('Allow popups to print');return;}
  const extraCss='body{font-family:Arial,sans-serif;padding:20px;color:#333}h2{color:#1F3864}table{width:100%;border-collapse:collapse}td{padding:8px;border-bottom:1px solid #eee;vertical-align:top}th{padding:8px;background:#EEF2F8;text-align:left;width:180px}.footer{margin-top:30px;font-size:10px;color:#aaa;border-top:1px solid #eee;padding-top:8px}@media print{.no-print{display:none}}';
  let html='<!DOCTYPE html><html><head><meta charset="UTF-8"><title>'+escapeHtml(r.report_no||'Daily Report')+'</title><style>'+getAllStyleText()+extraCss+'</style></head><body>';
  html+='<h2>'+escapeHtml(r.report_no||'–')+'</h2>';
  html+='<p><strong>Date:</strong> '+escapeHtml(r.report_date||'–')+' | <strong>By:</strong> '+escapeHtml(r.prepared_by||r.submitted_by_username||'')+'</p>';
  html+='<table>';
  html+='<tr><th>Systems</th><td>'+escapeHtml(r.system_worked||'-')+'</td></tr>';
  html+='<tr><th>Activities</th><td>'+escapeHtml(r.content||r.activities||'-')+'</td></tr>';
  if(r.achievements&&r.achievements!=='None reported') html+='<tr><th>Achievements</th><td>'+escapeHtml(r.achievements)+'</td></tr>';
  if(r.issues&&r.issues!=='No issues') html+='<tr><th>Issues</th><td>'+escapeHtml(r.issues)+'</td></tr>';
  if(r.next_plan) html+='<tr><th>Tomorrow</th><td>'+escapeHtml(r.next_plan)+'</td></tr>';
  html+='</table>';
  html+='<div class="footer">QAS2 CORE | Wahat Al Wusta Maintenance Co.</div>';
  html+='</body></html>';
  win.document.write(await sbResolveHtml(html));
  win.document.close();
  setTimeout(()=>{try{win.print();}catch(e){}},500);
}
