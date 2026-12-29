// ═════════ O&M LIBRARY (Manuals Tree) ═════════
const OM_SN={R:'Received',A:'In Aconex – Not Downloaded',N:'Not Received',M:'Missing',C:'In Main Manual (verify)',T:'Not in Tracker',P:'Per Sub-system Manuals'};
const OM_ORDER=['R','A','N','M','C','T','P'];
const OM_GAP=new Set(['A','N','M']);
const OM_TYPE_LABEL={area:'Area',system:'Main system',subsystem:'Sub-system'};
const OM_COLS='id,parent_id,node_type,name,vendor,doc_no,rev,title,idn,status,notes,sort_order,extra,updated_by,updated_at';
const OM_EDITABLE=['name','parent_id','node_type','vendor','doc_no','rev','title','idn','status','notes','sort_order','extra'];
let omNodes=[],omFields=[],omById=new Map(),omKids=new Map(),omLoadedAt=0,omLoading=null,omEditing=null,omNewParent=null,omDragId=null,omTimer=null;
const omState={lvl:'',s:'',collapsed:new Set(),collapsedAreas:new Set()};
try{const c=JSON.parse(localStorage.getItem('qas2_om_collapsed')||'{}');(c.s||[]).forEach(i=>omState.collapsed.add(i));(c.a||[]).forEach(i=>omState.collapsedAreas.add(i));}catch(e){}
function omSaveCollapsed(){try{localStorage.setItem('qas2_om_collapsed',JSON.stringify({s:[...omState.collapsed],a:[...omState.collapsedAreas]}));}catch(e){}}
function omCanEdit(){return !!currentUser&&roleRank(currentUser.role)>=3;}
function omCanDelete(){return !!currentUser&&isAdmin();}
function omUser(){return currentUser?.name||currentUser?.username||'unknown';}
function omNow(){return new Date().toISOString();}
function omIndex(){
  omById=new Map(omNodes.map(n=>[n.id,n]));omKids=new Map();
  omNodes.forEach(n=>{if(n.parent_id&&!omById.has(n.parent_id))n.parent_id=null;const k=n.parent_id||0;if(!omKids.has(k))omKids.set(k,[]);omKids.get(k).push(n);});
  omKids.forEach(a=>a.sort((x,y)=>(x.sort_order-y.sort_order)||(x.id-y.id)));
}
const omChildren=id=>omKids.get(id||0)||[];
function omDesc(id){const out=[];const walk=p=>omChildren(p).forEach(c=>{out.push(c);walk(c.id);});walk(id);return out;}
function omPath(n){const p=[];let x=n;while(x){p.unshift(x.name);x=omById.get(x.parent_id);}return p.join(' › ');}
function omTypeFor(parentId){if(!parentId)return 'area';const p=omById.get(+parentId);return p&&p.node_type==='area'?'system':'subsystem';}
function omAreaOf(n){let x=n;while(x&&x.parent_id)x=omById.get(x.parent_id);return x;}
function omSystemOf(n){let x=n;while(x&&x.node_type!=='system'&&x.parent_id)x=omById.get(x.parent_id);return x&&x.node_type==='system'?x:null;}

async function loadOM(force){
  if(omLoading)return omLoading;
  if(!force&&omNodes.length&&Date.now()-omLoadedAt<60000){omSetView(omView);return;}
  if(!force&&omNodes.length&&!omLoading){
    // show the library we already have, refresh it quietly (skip the redraw while a form is open)
    omSetView(omView);const before=dataSig(omNodes);
    omLoading=(async()=>{try{const [nodes,fields]=await Promise.all([sbFetch('qas2_om_nodes?select='+OM_COLS+'&order=sort_order.asc,id.asc&limit=10000'),sbFetch('qas2_om_fields?select=*&order=sort_order.asc,id.asc'),omLoadFiles()]);
      const nn=(nodes||[]).map(n=>({...n,extra:n.extra||{}}));omLoadedAt=Date.now();
      if(dataSig(nn)!==before){omNodes=nn;omFields=fields||[];omIndex();omFillAreas();if(!document.querySelector('.modal-bg.show'))omSetView(omView);}
    }catch(e){}finally{omLoading=null;}})();
    return;
  }
  omLoading=(async()=>{
    try{
      const [nodes,fields]=await Promise.all([
        sbFetch('qas2_om_nodes?select='+OM_COLS+'&order=sort_order.asc,id.asc&limit=10000'),
        sbFetch('qas2_om_fields?select=*&order=sort_order.asc,id.asc'),
        omLoadFiles()]);
      omNodes=(nodes||[]).map(n=>({...n,extra:n.extra||{}}));omFields=fields||[];omLoadedAt=Date.now();
      omIndex();omFillAreas();omSetView(omView);
    }catch(e){
      const m=String(e&&e.message||'');
      document.getElementById('om-tree').innerHTML='<div class="om-empty">'+(/qas2_om_|42P01|does not exist|schema cache/i.test(m)
        ?'The O&amp;M library tables are not set up yet. Run <b>qas2_om_library_setup.sql</b> once in Supabase → SQL Editor, then reload.'
        :'Could not load the O&amp;M library. Check your connection and try again.')+'</div>';
    }finally{omLoading=null;}
  })();
  return omLoading;
}
function omFillAreas(){
  const sel=document.getElementById('om-area');if(!sel)return;const cur=sel.value;
  sel.innerHTML='<option value="">All areas</option>'+omChildren(0).map(a=>`<option value="${a.id}" ${String(a.id)===cur?'selected':''}>${escapeHtml(a.name)}</option>`).join('');
}
function omDebouncedRender(){clearTimeout(omTimer);omTimer=setTimeout(omRender,160);}
function omClearFilters(){omState.lvl='';omState.s='';['om-q','om-area'].forEach(id=>{const el=document.getElementById(id);if(el)el.value='';});const g=document.getElementById('om-gaps');if(g)g.checked=false;omRender();}
function omExpandAll(open){
  if(open){omState.collapsed.clear();omState.collapsedAreas.clear();}
  else{omNodes.forEach(n=>{if(n.node_type==='system'&&omChildren(n.id).length)omState.collapsed.add(n.id);});}
  omSaveCollapsed();omRender();
}
function omToggle(id){omState.collapsed.has(id)?omState.collapsed.delete(id):omState.collapsed.add(id);omSaveCollapsed();omRender();}
function omToggleArea(id){omState.collapsedAreas.has(id)?omState.collapsedAreas.delete(id):omState.collapsedAreas.add(id);omSaveCollapsed();omRender();}
function omSetStatusFilter(lvl,s){if(omState.lvl===lvl&&omState.s===s){omState.lvl='';omState.s='';}else{omState.lvl=lvl;omState.s=s;}omRender();}

function omRenderTally(){
  const cm={},cs={};let tm=0,ts=0;
  omNodes.forEach(n=>{if(n.node_type==='system'){cm[n.status]=(cm[n.status]||0)+1;tm++;}else if(n.node_type==='subsystem'){cs[n.status]=(cs[n.status]||0)+1;ts++;}});
  const box=(lvl,label,c,tot)=>`<div class="om-tbox"><h4>${label}<b>${tot}</b></h4><div class="om-chips">${OM_ORDER.filter(k=>c[k]).map(k=>`<button type="button" class="om-chip om-s${k}" aria-pressed="${omState.lvl===lvl&&omState.s===k}" onclick="omSetStatusFilter('${lvl}','${k}')">${OM_SN[k]} ${c[k]}</button>`).join('')}</div></div>`;
  document.getElementById('om-tally').innerHTML=box('main','Main system manuals',cm,tm)+box('sub','Sub-system manuals',cs,ts);
}
function omHl(s,q){s=escapeHtml(s||'');if(!q)return s;const i=s.toLowerCase().indexOf(escapeHtml(q).toLowerCase());if(i<0)return s;const L=escapeHtml(q).length;return s.slice(0,i)+'<mark class="om-hl">'+s.slice(i,i+L)+'</mark>'+s.slice(i+L);}
function omText(n){return [n.name,n.vendor,n.doc_no,n.title,n.idn,n.notes,...Object.values(n.extra||{})].join(' ').toLowerCase();}
function omExtraLine(n){
  const parts=omFields.filter(f=>n.extra&&n.extra[f.key]).map(f=>`<b>${escapeHtml(f.label)}:</b> ${escapeHtml(n.extra[f.key])}`);
  return parts.length?`<div class="om-ext">${parts.join(' · ')}</div>`:'';
}
function omActs(n){
  if(!omCanEdit())return '';
  const sib=omChildren(n.parent_id),i=sib.indexOf(n);
  return `<span class="om-acts">
    <button class="om-ib" type="button" title="Edit" aria-label="Edit ${escapeHtml(n.name)}" onclick="omOpenEdit(${n.id})">✎</button>
    <button class="om-ib" type="button" title="Add item under this" aria-label="Add under ${escapeHtml(n.name)}" onclick="omOpenEdit(null,${n.id})">＋</button>
    ${n.node_type!=='area'?`<button class="om-ib" type="button" title="Attach manual (PDF or link)" aria-label="Attach manual to ${escapeHtml(n.name)}" onclick="omOpenFiles(${n.id})">📎</button>`:''}
    <button class="om-ib" type="button" title="Move up" aria-label="Move up" onclick="omMove(${n.id},-1)" ${i<=0?'disabled':''}>↑</button>
    <button class="om-ib" type="button" title="Move down" aria-label="Move down" onclick="omMove(${n.id},1)" ${i>=sib.length-1?'disabled':''}>↓</button></span>`;
}
function omRender(){
  const tree=document.getElementById('om-tree');if(!tree)return;
  const okey=JSON.stringify([omState.lvl,omState.s,[...omState.collapsed],[...omState.collapsedAreas],omCanEdit(),omFilesReady,[...omFilesByNode.values()].reduce((n,a)=>n+(a?a.length||a.size||0:0),0),(typeof omFields!=='undefined'&&omFields?JSON.stringify(omFields).length:0)])+viewKey('#om-q,#om-area,#om-gaps');
  if(sameAsDrawn('om',omNodes,okey,tree.firstElementChild))return;
  markDrawn('om',omNodes,okey);
  const canEdit=omCanEdit();
  document.querySelectorAll('#view-om .om-edit').forEach(el=>el.style.display=canEdit?'':'none');
  document.querySelectorAll('#view-om .om-admin').forEach(el=>el.style.display=isAdmin()?'':'none');
  omRenderTally();
  if(!omNodes.length){tree.innerHTML='<div class="om-empty">The library is empty.'+(canEdit?' Click <b>+ Add Area</b> to start.':'')+'</div>';document.getElementById('om-count').textContent='';return;}
  const q=(document.getElementById('om-q')?.value||'').trim().toLowerCase();
  const areaSel=document.getElementById('om-area')?.value||'';
  const gaps=!!document.getElementById('om-gaps')?.checked;
  const filtering=!!(q||omState.lvl||gaps);
  const match=n=>{
    if(n.node_type==='area')return !q||omText(n).includes(q)?!(omState.lvl||gaps):false;
    if(q&&!omText(n).includes(q))return false;
    if(omState.lvl==='main'&&!(n.node_type==='system'&&n.status===omState.s))return false;
    if(omState.lvl==='sub'&&!(n.node_type==='subsystem'&&n.status===omState.s))return false;
    if(gaps&&!OM_GAP.has(n.status))return false;
    return true;
  };
  const vis=new Map();
  const calc=n=>{let v=!filtering||match(n);omChildren(n.id).forEach(c=>{if(calc(c))v=true;});vis.set(n.id,v);return v;};
  omChildren(0).forEach(calc);
  const show=n=>vis.get(n.id);
  const subList=(pid)=>{
    const kids=omChildren(pid).filter(show);if(!kids.length)return '';
    return `<ul class="om-subs">${kids.map(s=>{
      const has=omChildren(s.id).length,col=omState.collapsed.has(s.id)&&!filtering;
      return `<li><div class="om-row" data-drop="${s.id}" ${canEdit?`draggable="true" data-drag="${s.id}"`:''}>
        ${has?`<button class="om-tog" type="button" aria-label="${col?'Expand':'Collapse'}" onclick="omToggle(${s.id})">${col?'▸':'▾'}</button>`:''}
        <div class="om-rmain"><span class="om-subname">${omHl(s.name,q)}</span>
          <div class="om-subdet">${s.doc_no?`<span class="om-no">${omHl(s.doc_no,q)}</span>${s.rev?` · Rev ${escapeHtml(s.rev)}`:''} · `:''}${omHl(s.vendor||'',q)}${s.idn?` · IDN ${omHl(s.idn,q)}`:''}${s.notes?` · ${omHl(s.notes,q)}`:''}</div>${omExtraLine(s)}</div>
        ${omClip(s)}<span class="om-pill om-s${escapeHtml(s.status)}">${OM_SN[s.status]||escapeHtml(s.status)}</span>${omActs(s)}</div>
        ${has&&!col?subList(s.id):''}</li>`;}).join('')}</ul>`;
  };
  let html='',nSys=0,nTot=0;
  omChildren(0).forEach(a=>{
    if(areaSel&&String(a.id)!==areaSel)return;
    if(!show(a))return;
    const systems=omChildren(a.id).filter(show);
    const acol=omState.collapsedAreas.has(a.id)&&!filtering;
    nTot+=omChildren(a.id).length;
    const cards=systems.map(t=>{
      nSys++;
      const col=omState.collapsed.has(t.id)&&!filtering,has=omChildren(t.id).length;
      return `<article class="om-card">
        <div class="om-card-top" data-drop="${t.id}" ${canEdit?`draggable="true" data-drag="${t.id}"`:''}>
          ${has?`<button class="om-tog" type="button" aria-label="${col?'Expand':'Collapse'}" onclick="omToggle(${t.id})">${col?'▸':'▾'}</button>`:''}
          <div style="min-width:0"><div class="om-sysname">${omHl(t.name,q)}</div><div class="om-vendor">Main vendor: ${omHl(t.vendor||'—',q)}${has?` · ${has} sub-system${has>1?'s':''}`:''}</div></div>${omActs(t)}</div>
        <div class="om-man"><div style="min-width:0"><div class="om-tag">Main O&amp;M manual</div>
          ${t.doc_no?`<div class="om-no">${omHl(t.doc_no,q)}${t.rev?` · Rev ${escapeHtml(t.rev)}`:''}</div><div class="om-ttl">${omHl(t.title||'',q)}</div>`:''}
          ${t.notes?`<div class="om-ttl" style="color:${t.doc_no?'var(--omM)':'#374151'}">${omHl(t.notes,q)}</div>`:(t.doc_no?'':'<div class="om-ttl">—</div>')}</div>
          <span class="om-manr">${omClip(t)}<span class="om-pill om-s${escapeHtml(t.status)}">${OM_SN[t.status]||escapeHtml(t.status)}</span></span></div>
        ${omExtraLine(t)}${t.idn?`<div class="om-ext"><b>IDN:</b> ${omHl(t.idn,q)}</div>`:''}
        ${!col?subList(t.id):''}</article>`;
    }).join('');
    html+=`<section class="om-area"><div class="om-area-h" data-drop="${a.id}">
      <span class="om-area-name" role="button" tabindex="0" onclick="omToggleArea(${a.id})" onkeydown="if(event.key==='Enter')omToggleArea(${a.id})">${acol?'▸':'▾'} ${omHl(a.name,q)}</span><small>${systems.length} system${systems.length!==1?'s':''}</small>${omActs(a)}</div>
      ${acol?'':(cards?`<div class="om-grid">${cards}</div>`:'<div class="om-empty" style="padding:14px">No systems in this area yet.</div>')}</section>`;
  });
  tree.innerHTML=html||'<div class="om-empty">Nothing matches. Clear the filters to see the full tree.</div>';
  document.getElementById('om-count').textContent=filtering||areaSel?`${nSys} of ${omNodes.filter(n=>n.node_type==='system').length} systems`:`${omNodes.filter(n=>n.node_type==='system').length} systems · ${omNodes.filter(n=>n.node_type==='subsystem').length} sub-systems`;
}

// ── history ──
async function omLog(action,node,before,after){
  try{await sbFetch('qas2_om_history','POST',{node_id:node?.id??null,node_name:node?.name??null,action,before:before??null,after:after??null,username:omUser()});}catch(e){console.warn('history',e);}
}
function omPick(n,keys){const o={};keys.forEach(k=>o[k]=n[k]);return o;}

// ── type recompute after a parent change ──
async function omFixTypes(rootId){
  const patches=[];
  const walk=(id)=>{const n=omById.get(id);const t=omTypeFor(n.parent_id);if(n.node_type!==t){n.node_type=t;patches.push(n);}omChildren(id).forEach(c=>walk(c.id));};
  walk(rootId);
  for(const n of patches) await sbFetch('qas2_om_nodes?id=eq.'+n.id,'PATCH',{node_type:n.node_type,updated_by:omUser(),updated_at:omNow()});
}
function omNextSort(parentId){const s=omChildren(parentId);return (s.length?Math.max(...s.map(x=>x.sort_order||0)):0)+10;}

// ── move up/down ──
async function omMove(id,dir){
  try{requireRole('supervisor');}catch(e){return;}
  const n=omById.get(id);const sib=omChildren(n.parent_id).slice();const i=sib.indexOf(n),j=i+dir;
  if(j<0||j>=sib.length)return;
  [sib[i],sib[j]]=[sib[j],sib[i]];
  const changes=[];sib.forEach((x,k)=>{const so=(k+1)*10;if(x.sort_order!==so){x.sort_order=so;changes.push(x);}});
  omIndex();omRender();
  try{for(const x of changes)await sbFetch('qas2_om_nodes?id=eq.'+x.id,'PATCH',{sort_order:x.sort_order});}
  catch(e){showToast('Could not save the new order: '+e.message,'error');loadOM(true);}
}

// ── drag & drop (re-parent) ──
function omIsInside(id,targetId){let x=omById.get(targetId);while(x){if(x.id===id)return true;x=omById.get(x.parent_id);}return false;}
async function omReparent(id,newParentId,silent){
  const n=omById.get(id);if(!n)return;
  if(newParentId&&omIsInside(id,newParentId)){showToast('You cannot move an item inside itself.','error');return;}
  if((n.parent_id||null)===(newParentId||null))return;
  const before=omPick(n,['parent_id','sort_order','node_type']);
  n.parent_id=newParentId||null;n.sort_order=omNextSort(newParentId);omIndex();
  n.node_type=omTypeFor(n.parent_id);
  try{
    await sbFetch('qas2_om_nodes?id=eq.'+id,'PATCH',{parent_id:n.parent_id,sort_order:n.sort_order,node_type:n.node_type,updated_by:omUser(),updated_at:omNow()});
    await omFixTypes(id);
    await omLog('move',n,before,omPick(n,['parent_id','sort_order','node_type']));
    if(!silent)showToast(`Moved “${n.name}” under ${newParentId?omById.get(newParentId).name:'top level'}`,'success');
  }catch(e){showToast('Move failed: '+e.message,'error');}
  await loadOM(true);
}
(function omBindDnD(){
  const tree=()=>document.getElementById('om-tree');
  document.addEventListener('dragstart',e=>{const el=e.target.closest&&e.target.closest('#om-tree [data-drag]');if(!el)return;omDragId=+el.dataset.drag;e.dataTransfer.effectAllowed='move';try{e.dataTransfer.setData('text/plain',String(omDragId));}catch(_){}} );
  document.addEventListener('dragover',e=>{if(!omDragId)return;const t=e.target.closest&&e.target.closest('#om-tree [data-drop]');if(!t)return;e.preventDefault();tree().querySelectorAll('.om-drop').forEach(x=>x!==t&&x.classList.remove('om-drop'));t.classList.add('om-drop');});
  document.addEventListener('dragleave',e=>{const t=e.target.closest&&e.target.closest('#om-tree [data-drop]');if(t&&!t.contains(e.relatedTarget))t.classList.remove('om-drop');});
  document.addEventListener('drop',e=>{const t=e.target.closest&&e.target.closest('#om-tree [data-drop]');if(!t||!omDragId)return;e.preventDefault();t.classList.remove('om-drop');const id=omDragId;omDragId=null;const target=+t.dataset.drop;if(target!==id)omReparent(id,target);});
  document.addEventListener('dragend',()=>{omDragId=null;const tr=tree();if(tr)tr.querySelectorAll('.om-drop').forEach(x=>x.classList.remove('om-drop'));});
})();

// ── edit modal ──
function omOpenModal(id){document.getElementById(id).classList.add('show');}
function omCloseModal(id){document.getElementById(id).classList.remove('show');}
function omParentOptions(excludeId){
  const ex=new Set();if(excludeId){ex.add(excludeId);omDesc(excludeId).forEach(d=>ex.add(d.id));}
  let out='<option value="">— Top level (this item becomes an Area) —</option>';
  const walk=(pid,depth)=>omChildren(pid).forEach(n=>{if(ex.has(n.id))return;out+=`<option value="${n.id}">${'   '.repeat(depth)}${depth?'└ ':''}${escapeHtml(n.name)} (${OM_TYPE_LABEL[n.node_type]||n.node_type})</option>`;walk(n.id,depth+1);});
  walk(0,0);return out;
}
function omUpdateTypeHint(){
  const p=document.getElementById('om-f-parent').value;const t=omTypeFor(p?+p:null);
  document.getElementById('om-f-typehint').textContent='This item will be: '+OM_TYPE_LABEL[t]+(p?' under '+omPath(omById.get(+p)):'');
}
function omOpenEdit(id,parentId){
  try{requireRole('supervisor');}catch(e){return;}
  const n=id?omById.get(id):null;omEditing=n;omNewParent=n?null:(parentId||null);
  const pid=n?n.parent_id:omNewParent;
  document.getElementById('om-modal-title').textContent=n?'Edit — '+n.name:(pid?'Add item under '+omById.get(pid).name:'Add new Area');
  const g=(k,v)=>{document.getElementById('om-f-'+k).value=v??'';};
  g('name',n?.name);g('vendor',n?n.vendor:(pid?omSystemOf(omById.get(pid))?.vendor||'':''));g('doc',n?.doc_no);g('rev',n?.rev);g('title',n?.title);g('idn',n?.idn);g('notes',n?.notes);
  document.getElementById('om-f-status').innerHTML=OM_ORDER.map(k=>`<option value="${k}">${OM_SN[k]}</option>`).join('');
  document.getElementById('om-f-status').value=n?n.status:(pid?'M':'P');
  const ps=document.getElementById('om-f-parent');ps.innerHTML=omParentOptions(n?.id);ps.value=pid?String(pid):'';ps.onchange=omUpdateTypeHint;omUpdateTypeHint();
  document.getElementById('om-f-extra').innerHTML=omFields.map(f=>`<div class="field"><label for="om-x-${escapeHtml(f.key)}">${escapeHtml(f.label)}</label><input id="om-x-${escapeHtml(f.key)}" data-key="${escapeHtml(f.key)}" type="text" value="${escapeHtml(n?.extra?.[f.key]||'')}"></div>`).join('');
  document.getElementById('om-f-meta').textContent=n&&n.updated_by?`Last updated by ${n.updated_by} · ${new Date(n.updated_at).toLocaleString()}`:'';
  document.getElementById('om-f-delete').style.display=n&&omCanDelete()?'':'none';
  document.getElementById('om-f-files').style.display=n?'':'none';
  if(n)document.getElementById('om-f-files').textContent='📎 Attachments ('+omFilesOf(n.id).length+')';
  const cf=document.getElementById('om-del-confirm');cf.hidden=true;cf.innerHTML='';
  omOpenModal('om-modal-bg');setTimeout(()=>document.getElementById('om-f-name').focus(),60);
}
async function omSaveModal(){
  try{requireRole('supervisor');}catch(e){return;}
  const v=k=>document.getElementById('om-f-'+k).value.trim();
  const name=v('name');if(!name){showToast('Enter a name.','error');document.getElementById('om-f-name').focus();return;}
  const parent=document.getElementById('om-f-parent').value;const parent_id=parent?+parent:null;
  const extra={...(omEditing?.extra||{})};document.querySelectorAll('#om-f-extra input[data-key]').forEach(i=>{const val=i.value.trim();if(val)extra[i.dataset.key]=val;else delete extra[i.dataset.key];});
  const data={name,parent_id,node_type:omTypeFor(parent_id),vendor:v('vendor')||null,doc_no:v('doc')||null,rev:v('rev')||null,title:v('title')||null,idn:v('idn')||null,status:document.getElementById('om-f-status').value,notes:v('notes')||null,extra};
  const btn=document.getElementById('om-f-save');btn.disabled=true;
  try{
    if(!omEditing){
      data.sort_order=omNextSort(parent_id);
      const r=await sbFetch('qas2_om_nodes','POST',{...data,updated_by:omUser(),updated_at:omNow()});
      const row=Array.isArray(r)?r[0]:r;await omLog('create',row,null,omPick(row,OM_EDITABLE));
      if(parent_id){omState.collapsed.delete(parent_id);omSaveCollapsed();}
      showToast('Added “'+name+'”','success');
    }else{
      const n=omEditing,before={},after={};
      Object.keys(data).forEach(k=>{if(JSON.stringify(n[k]??null)!==JSON.stringify(data[k]??null)){before[k]=n[k]??null;after[k]=data[k];}});
      if(!Object.keys(after).length){omCloseModal('om-modal-bg');btn.disabled=false;return;}
      const moved='parent_id' in after;
      if(moved){if(parent_id&&omIsInside(n.id,parent_id)){showToast('You cannot move an item inside itself.','error');btn.disabled=false;return;}after.sort_order=omNextSort(parent_id);before.sort_order=n.sort_order;}
      await sbFetch('qas2_om_nodes?id=eq.'+n.id,'PATCH',{...after,updated_by:omUser(),updated_at:omNow()});
      if(moved){Object.assign(n,after);omIndex();await omFixTypes(n.id);}
      await omLog(moved?'move':'update',{id:n.id,name},before,after);
      showToast('Saved','success');
    }
    omCloseModal('om-modal-bg');await loadOM(true);
  }catch(e){showToast('Save failed: '+e.message,'error');}
  finally{btn.disabled=false;}
}
function omAskDelete(){
  const n=omEditing;if(!n)return;const kids=omChildren(n.id),all=omDesc(n.id);
  const cf=document.getElementById('om-del-confirm');cf.hidden=false;
  const parentName=n.parent_id?omById.get(n.parent_id).name:'top level';
  cf.innerHTML=kids.length
    ?`<b>“${escapeHtml(n.name)}” has ${all.length} item${all.length>1?'s':''} under it.</b> What should happen to them?
      <div class="om-modal-actions"><button class="btn" type="button" onclick="omDoDelete(false)">Move them up to ${escapeHtml(parentName)}, then delete</button>
      <button class="btn danger" type="button" onclick="omDoDelete(true)">Delete everything</button>
      <button class="btn" type="button" onclick="document.getElementById('om-del-confirm').hidden=true">Cancel</button></div>`
    :`<b>Delete “${escapeHtml(n.name)}”?</b> You can restore it later from History.
      <div class="om-modal-actions"><button class="btn danger" type="button" onclick="omDoDelete(true)">Delete</button>
      <button class="btn" type="button" onclick="document.getElementById('om-del-confirm').hidden=true">Cancel</button></div>`;
}
async function omDoDelete(withChildren){
  try{requireRole('admin','Only an admin can delete items.');}catch(e){return;}
  const n=omEditing;if(!n)return;
  try{
    if(!withChildren){
      for(const c of omChildren(n.id).slice()){c.parent_id=n.parent_id;c.sort_order=omNextSort(n.parent_id)+1;await sbFetch('qas2_om_nodes?id=eq.'+c.id,'PATCH',{parent_id:c.parent_id,sort_order:c.sort_order,updated_by:omUser(),updated_at:omNow()});omIndex();await omFixTypes(c.id);}
    }
    const snap=[n,...(withChildren?omDesc(n.id):[])].map(x=>omPick(x,['id',...OM_EDITABLE,'updated_by','updated_at']));
    await sbFetch('qas2_om_nodes?id=eq.'+n.id,'DELETE');
    await omLog('delete',n,snap,null);
    omCloseModal('om-modal-bg');showToast('Deleted “'+n.name+'”','success');await loadOM(true);
  }catch(e){showToast('Delete failed: '+e.message,'error');}
}

// ── custom fields ──
function omOpenFields(){try{requireRole('admin','Only an admin can manage fields.');}catch(e){return;}omRenderFields();omOpenModal('om-fields-bg');}
function omRenderFields(){
  document.getElementById('om-fields-list').innerHTML=omFields.length?omFields.map(f=>`<div class="om-fieldrow"><span style="flex:1"><b>${escapeHtml(f.label)}</b> <code>${escapeHtml(f.key)}</code></span><button class="btn sm" type="button" onclick="omDeleteField(${f.id})">Remove</button></div>`).join(''):'<div class="om-sub">No custom fields yet.</div>';
}
async function omAddField(){
  try{requireRole('admin');}catch(e){return;}
  const inp=document.getElementById('om-newfield');const label=inp.value.trim();if(!label){inp.focus();return;}
  let key=label.toLowerCase().replace(/[^a-z0-9]+/g,'_').replace(/^_|_$/g,'')||'field';let k=key,i=2;while(omFields.some(f=>f.key===k))k=key+'_'+(i++);
  try{const r=await sbFetch('qas2_om_fields','POST',{key:k,label,sort_order:(omFields.length+1)*10});omFields.push(Array.isArray(r)?r[0]:r);inp.value='';omRenderFields();omRender();showToast('Field “'+label+'” added','success');}
  catch(e){showToast('Could not add field: '+e.message,'error');}
}
async function omDeleteField(id){
  try{requireRole('admin');}catch(e){return;}
  try{await sbFetch('qas2_om_fields?id=eq.'+id,'DELETE');omFields=omFields.filter(f=>f.id!==id);omRenderFields();omRender();showToast('Field removed (saved values are kept)','success');}
  catch(e){showToast('Could not remove field: '+e.message,'error');}
}

// ── history & restore ──
let omHistRows=[];
async function omOpenHistory(){
  omOpenModal('om-hist-bg');const box=document.getElementById('om-hist-list');box.textContent='Loading…';
  try{
    omHistRows=await sbFetch('qas2_om_history?select=*&order=at.desc&limit=300')||[];
    if(!omHistRows.length){box.innerHTML='<div class="om-sub">No changes recorded yet.</div>';return;}
    const fmt=(o)=>o?Object.entries(Array.isArray(o)?{items:o.length+' item(s)'}:o).filter(([k,v])=>!['sort_order','extra'].includes(k)&&v!==null&&v!=='').map(([k,v])=>`${k}: ${escapeHtml(k==='status'?(OM_SN[v]||v):k==='parent_id'?(omById.get(v)?.name||v||'top level'):v??'—')}`).join('<br>'):'';
    box.innerHTML=`<div class="om-histwrap"><table class="om-hist"><thead><tr><th>When</th><th>By</th><th>Action</th><th>Item</th><th>Before</th><th>After</th><th></th></tr></thead><tbody>${omHistRows.map((h,i)=>`<tr>
      <td>${escapeHtml(new Date(h.at).toLocaleString())}</td><td>${escapeHtml(h.username||'')}</td><td>${escapeHtml(h.action)}</td><td>${escapeHtml(h.node_name||'')}</td>
      <td>${fmt(h.before)}</td><td>${fmt(h.after)}</td>
      <td>${omCanEdit()&&h.action!=='restore'?`<button class="btn sm" type="button" onclick="omRestore(${i})">Restore</button>`:''}</td></tr>`).join('')}</tbody></table></div>`;
  }catch(e){box.innerHTML='<div class="om-sub">Could not load history: '+escapeHtml(e.message)+'</div>';}
}
async function omRestore(i){
  try{requireRole('supervisor');}catch(e){return;}
  const h=omHistRows[i];if(!h)return;
  try{
    if(h.action==='delete'){
      const rows=(h.before||[]).map(r=>({...r}));if(!rows.length)return;
      if(rows[0].parent_id&&!omById.has(rows[0].parent_id))rows[0].parent_id=null;
      for(const r of rows){if(omById.has(r.id)){showToast('“'+r.name+'” already exists – skipped','error');continue;}await sbFetch('qas2_om_nodes','POST',{...r,updated_by:omUser(),updated_at:omNow()});omById.set(r.id,r);}
      await omLog('restore',{id:rows[0].id,name:rows[0].name},null,{restored:rows.length+' item(s)'});
    }else if(h.action==='create'){
      const n=omById.get(h.node_id);if(!n){showToast('That item no longer exists.','error');return;}
      if(omChildren(n.id).length){showToast('Cannot undo: items were added under it since.','error');return;}
      await sbFetch('qas2_om_nodes?id=eq.'+n.id,'DELETE');await omLog('delete',n,[omPick(n,['id',...OM_EDITABLE,'updated_by','updated_at'])],null);
    }else{
      const n=omById.get(h.node_id);if(!n){showToast('That item no longer exists. Restore its deletion first.','error');return;}
      const b={...(h.before||{})};if(b.parent_id&&omIsInside(n.id,b.parent_id)){showToast('Cannot restore: that would place the item inside itself.','error');return;}
      if('parent_id' in b&&b.parent_id&&!omById.has(b.parent_id))b.parent_id=null;
      const cur=omPick(n,Object.keys(b));
      await sbFetch('qas2_om_nodes?id=eq.'+n.id,'PATCH',{...b,updated_by:omUser(),updated_at:omNow()});
      if('parent_id' in b){Object.assign(n,b);omIndex();await omFixTypes(n.id);}
      await omLog('restore',n,cur,b);
    }
    showToast('Restored','success');await loadOM(true);omOpenHistory();
  }catch(e){showToast('Restore failed: '+e.message,'error');}
}

// ── Excel export ──
async function omExportExcel(){
  if(!omNodes.length){showToast('Nothing to export yet.','error');return;}
  const rows=[];const walk=(pid,depth)=>omChildren(pid).forEach(n=>{rows.push({n,depth});walk(n.id,depth+1);});walk(0,0);
  const fill={R:'C6EFCE',A:'FFEB9C',N:'FCD5B4',M:'F4B6B6',C:'DDEBF7',T:'E7E6E6',P:'EDEDED'};
  const date=new Date().toISOString().slice(0,10);
  try{await loadLib('excel');}catch(e){}
  if(typeof ExcelJS==='undefined'){
    const q=v=>'"'+String(v??'').replace(/"/g,'""')+'"';
    const lines=[['Area','Main System','Level','Item','Vendor','Doc No.','Rev','Title','Status','IDN','Remarks',...omFields.map(f=>f.label)].map(q).join(',')];
    rows.forEach(({n})=>{if(n.node_type==='area')return;lines.push([omAreaOf(n)?.name,omSystemOf(n)?.name,OM_TYPE_LABEL[n.node_type],n.name,n.vendor,n.doc_no,n.rev,n.title,OM_SN[n.status],n.idn,n.notes,...omFields.map(f=>n.extra?.[f.key]||'')].map(q).join(','));});
    const blob=new Blob(['﻿'+lines.join('\r\n')],{type:'text/csv'});const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=`QAS2_OM_Library_${date}.csv`;a.click();return;
  }
  const wb=new ExcelJS.Workbook();wb.creator='QAS2 CORE';
  const ws=wb.addWorksheet('Manuals Tree',{views:[{state:'frozen',ySplit:1}]});
  const cols=[['Level',12],['Item (tree)',48],['Area',20],['Main System',34],['Vendor',28],['Manual Doc No. (CDN)',32],['Rev',6],['Manual Title',52],['Status',24],['IDN',20],['Remarks',40],...omFields.map(f=>[f.label,18]),['Updated By',16],['Updated At',18]];
  ws.columns=cols.map(([h,w])=>({header:h,width:w}));
  const hr=ws.getRow(1);hr.font={bold:true,color:{argb:'FFFFFFFF'}};hr.fill={type:'pattern',pattern:'solid',fgColor:{argb:'FF1F3864'}};hr.alignment={vertical:'middle',wrapText:true};hr.height=28;
  rows.forEach(({n,depth})=>{
    const r=ws.addRow([OM_TYPE_LABEL[n.node_type]||n.node_type,n.name,omAreaOf(n)?.name||'',omSystemOf(n)?.name||'',n.vendor||'',n.doc_no||'',n.rev||'',n.title||'',n.node_type==='area'?'':(OM_SN[n.status]||n.status),n.idn||'',n.notes||'',...omFields.map(f=>n.extra?.[f.key]||''),n.updated_by||'',n.updated_at?new Date(n.updated_at).toLocaleString():'']);
    r.getCell(2).alignment={indent:Math.min(depth*2,15)};
    if(n.node_type==='area'){r.font={bold:true,color:{argb:'FFFFFFFF'}};r.eachCell({includeEmpty:true},c=>c.fill={type:'pattern',pattern:'solid',fgColor:{argb:'FF2E4A7D'}});}
    else if(n.node_type==='system'){r.font={bold:true};r.eachCell({includeEmpty:true},c=>c.fill={type:'pattern',pattern:'solid',fgColor:{argb:'FFD9E1F2'}});}
    if(n.node_type!=='area'&&fill[n.status])r.getCell(9).fill={type:'pattern',pattern:'solid',fgColor:{argb:'FF'+fill[n.status]}};
    if(depth>0)r.outlineLevel=Math.min(depth,7);
  });
  ws.autoFilter={from:'A1',to:{row:1,column:cols.length}};
  const s=wb.addWorksheet('Summary');
  s.columns=[{header:'Area',width:28},{header:'Main systems',width:13},...OM_ORDER.map(k=>({header:'Main: '+OM_SN[k],width:15})),{header:'Sub-systems',width:13},...OM_ORDER.map(k=>({header:'Sub: '+OM_SN[k],width:15}))];
  const sh=s.getRow(1);sh.font={bold:true,color:{argb:'FFFFFFFF'}};sh.fill={type:'pattern',pattern:'solid',fgColor:{argb:'FF1F3864'}};sh.alignment={wrapText:true,vertical:'middle'};sh.height=42;
  omChildren(0).forEach(a=>{const d=omDesc(a.id),m=d.filter(x=>x.node_type==='system'),sub=d.filter(x=>x.node_type==='subsystem');
    s.addRow([a.name,m.length,...OM_ORDER.map(k=>m.filter(x=>x.status===k).length),sub.length,...OM_ORDER.map(k=>sub.filter(x=>x.status===k).length)]);});
  const buf=await wb.xlsx.writeBuffer();
  const blob=new Blob([buf],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
  const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=`QAS2_OM_Library_${date}.xlsx`;document.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove();},1500);
  showToast('Excel exported','success');
}
document.addEventListener('keydown',e=>{if(e.key==='Escape'){['om-modal-bg','om-fields-bg','om-hist-bg','om-files-bg'].forEach(id=>{const m=document.getElementById(id);if(m&&m.classList.contains('show'))omCloseModal(id);});}});

// ── Attachments (manual PDFs and links) ──
const OM_BUCKET='qas2-om-manuals';
const OM_MAX_MB=50;
let omFilesByNode=new Map(),omFilesNode=null,omFilesReady=false;
async function omLoadFiles(){
  try{
    const rows=await sbFetch('qas2_om_files?select=*&order=created_at.asc,id.asc&limit=10000')||[];
    omFilesByNode=new Map();rows.forEach(f=>{if(!omFilesByNode.has(f.node_id))omFilesByNode.set(f.node_id,[]);omFilesByNode.get(f.node_id).push(f);});
    omFilesReady=true;
  }catch(e){omFilesByNode=new Map();omFilesReady=false;}
}
const omFilesOf=id=>omFilesByNode.get(id)||[];
function omClip(n){
  const c=omFilesOf(n.id).length;
  if(!c)return '';
  return `<button class="om-clip" type="button" title="Open attached manuals" aria-label="${c} attachment${c>1?'s':''} for ${escapeHtml(n.name)}" onclick="omOpenFiles(${n.id})">📎 ${c}</button>`;
}
function omEncPath(p){return p.split('/').map(encodeURIComponent).join('/');}
function omStorageUpload(path,file,onProgress){
  return new Promise((resolve,reject)=>{
    const x=new XMLHttpRequest();
    x.open('POST',SB_URL+'/storage/v1/object/'+OM_BUCKET+'/'+omEncPath(path));
    x.setRequestHeader('apikey',SB_KEY);x.setRequestHeader('Authorization','Bearer '+SB_KEY);
    x.setRequestHeader('Content-Type',file.type||'application/octet-stream');x.setRequestHeader('x-upsert','false');
    x.upload.onprogress=e=>{if(e.lengthComputable&&onProgress)onProgress(e.loaded/e.total);};
    x.onload=()=>x.status>=200&&x.status<300?resolve():reject(new Error(omStorageError(x.status,x.responseText)));
    x.onerror=()=>reject(new Error('Network error – check your connection and try again.'));
    x.send(file);
  });
}
function omStorageError(status,text){
  let m=text||'';try{const j=JSON.parse(text);m=j.message||j.error||text;}catch(_){}
  if(/bucket not found/i.test(m))return 'The file storage is not set up yet. Run qas2_site_upgrade.sql in Supabase.';
  if(status===413||/maximum allowed size|too large/i.test(m))return 'The file is larger than your Supabase plan allows. Add it as a link instead.';
  if(/row-level security|unauthorized|403/i.test(m))return 'Supabase refused the upload (storage permissions). Run qas2_site_upgrade.sql in Supabase.';
  return m||('HTTP '+status);
}
async function omSignedUrl(path){
  const r=await fetch(SB_URL+'/storage/v1/object/sign/'+OM_BUCKET+'/'+omEncPath(path),{method:'POST',headers:{apikey:SB_KEY,Authorization:'Bearer '+SB_KEY,'Content-Type':'application/json'},body:JSON.stringify({expiresIn:3600})});
  const t=await r.text();if(!r.ok)throw new Error(omStorageError(r.status,t));
  const j=JSON.parse(t);const s=j.signedURL||j.signedUrl;if(!s)throw new Error('No link returned');
  return /^https?:/.test(s)?s:SB_URL+'/storage/v1'+(s.startsWith('/')?s:'/'+s);
}
function omFmtSize(b){if(!b)return '';return b>=1048576?(b/1048576).toFixed(1)+' MB':Math.max(1,Math.round(b/1024))+' KB';}
function omOpenFiles(id){
  const n=omById.get(id);if(!n)return;omFilesNode=n;
  document.getElementById('om-files-title').textContent='Manuals & attachments — '+n.name;
  document.getElementById('om-files-path').textContent=omPath(n);
  const ed=omCanEdit();
  document.getElementById('om-files-add').style.display=ed?'':'none';
  document.getElementById('om-up-mark').checked=n.status!=='R';
  document.getElementById('om-up-mark-wrap').style.display=n.node_type==='area'?'none':'';
  document.getElementById('om-up-progress').hidden=true;
  ['om-link-title','om-link-url'].forEach(i=>document.getElementById(i).value='');
  omRenderFilesList();omOpenModal('om-files-bg');
}
function omRenderFilesList(){
  const n=omFilesNode;if(!n)return;const list=omFilesOf(n.id);const box=document.getElementById('om-files-list');
  if(!omFilesReady){box.innerHTML='<div class="om-empty" style="padding:14px">Attachments are not set up yet. Run <b>qas2_site_upgrade.sql</b> in Supabase, then reload.</div>';return;}
  box.innerHTML=list.length?list.map(f=>`<div class="om-file">
      <span class="om-file-ico" aria-hidden="true">${f.kind==='link'?'🔗':(/\.pdf$/i.test(f.file_name||'')?'📕':'📄')}</span>
      <div class="om-file-main"><div class="om-file-name">${escapeHtml(f.title||f.file_name||f.url)}</div>
        <div class="om-file-meta">${f.kind==='link'?escapeHtml((f.url||'').replace(/^https?:\/\//,'').slice(0,70)):escapeHtml(f.file_name||'')+(f.file_size?' · '+omFmtSize(f.file_size):'')} · ${escapeHtml(f.uploaded_by||'')} · ${escapeHtml(new Date(f.created_at).toLocaleDateString())}</div></div>
      <button class="btn sm primary" type="button" onclick="omOpenFile(${f.id})">Open</button>
      ${omCanDelete()?`<button class="btn sm" type="button" onclick="omDeleteFile(${f.id},this)">Remove</button>`:''}
    </div>`).join(''):'<div class="om-sub" style="padding:8px 0">No manuals attached yet.'+(omCanEdit()?' Upload the PDF or add a link below.':'')+'</div>';
}
async function omMarkReceivedIfAsked(n){
  if(!document.getElementById('om-up-mark').checked||n.node_type==='area'||n.status==='R')return;
  const before={status:n.status};
  await sbFetch('qas2_om_nodes?id=eq.'+n.id,'PATCH',{status:'R',updated_by:omUser(),updated_at:omNow()});
  n.status='R';await omLog('update',n,before,{status:'R'});
}
async function omUploadFile(input){
  try{requireRole('supervisor');}catch(e){input.value='';return;}
  const n=omFilesNode;const files=Array.from(input.files||[]);input.value='';if(!n||!files.length)return;
  const prog=document.getElementById('om-up-progress'),bar=prog.querySelector('span'),lbl=document.getElementById('om-up-label');
  let ok=0;
  for(const file of files){
    if(file.size>OM_MAX_MB*1048576){showToast(`“${file.name}” is ${omFmtSize(file.size)}. The limit is ${OM_MAX_MB} MB per file — add it as a link (Aconex / OneDrive / SharePoint) instead.`,'error');continue;}
    const safe=file.name.replace(/[^\w.\-]+/g,'_').slice(-120);
    const path=`node_${n.id}/${Date.now()}_${safe}`;
    prog.hidden=false;bar.style.width='0%';lbl.textContent='Uploading '+file.name+'…';
    try{
      await omStorageUpload(path,file,p=>{bar.style.width=Math.round(p*100)+'%';lbl.textContent='Uploading '+file.name+' – '+Math.round(p*100)+'%';});
      const r=await sbFetch('qas2_om_files','POST',{node_id:n.id,kind:'file',title:file.name.replace(/\.[^.]+$/,''),file_name:file.name,file_size:file.size,mime_type:file.type||null,storage_path:path,uploaded_by:omUser()});
      const row=Array.isArray(r)?r[0]:r;if(!omFilesByNode.has(n.id))omFilesByNode.set(n.id,[]);omFilesByNode.get(n.id).push(row);ok++;
    }catch(e){showToast('Upload failed: '+e.message,'error');}
  }
  prog.hidden=true;
  if(ok){try{await omMarkReceivedIfAsked(n);}catch(e){}await omLog('update',n,null,{attachment:ok+' file(s) added'});showToast(ok+' file(s) attached to '+n.name,'success');}
  omRenderFilesList();omRender();
}
async function omAddLink(){
  try{requireRole('supervisor');}catch(e){return;}
  const n=omFilesNode;if(!n)return;
  const title=document.getElementById('om-link-title').value.trim();let url=document.getElementById('om-link-url').value.trim();
  if(!url){showToast('Paste the link to the manual.','error');document.getElementById('om-link-url').focus();return;}
  if(!/^https?:\/\//i.test(url))url='https://'+url;
  try{
    const r=await sbFetch('qas2_om_files','POST',{node_id:n.id,kind:'link',title:title||url,url,uploaded_by:omUser()});
    const row=Array.isArray(r)?r[0]:r;if(!omFilesByNode.has(n.id))omFilesByNode.set(n.id,[]);omFilesByNode.get(n.id).push(row);
    try{await omMarkReceivedIfAsked(n);}catch(e){}
    await omLog('update',n,null,{attachment:'link added: '+(title||url)});
    ['om-link-title','om-link-url'].forEach(i=>document.getElementById(i).value='');
    showToast('Link added','success');omRenderFilesList();omRender();
  }catch(e){showToast('Could not add the link: '+(/qas2_om_files|42P01|schema cache/i.test(e.message)?'run qas2_site_upgrade.sql in Supabase first.':e.message),'error');}
}
async function omOpenFile(fid){
  const f=[...omFilesByNode.values()].flat().find(x=>x.id===fid);if(!f)return;
  if(f.kind==='link'){window.open(f.url,'_blank','noopener');return;}
  const w=window.open('','_blank');
  try{const url=await omSignedUrl(f.storage_path);if(w){w.location.href=url;}else{location.href=url;}}
  catch(e){if(w)w.close();showToast('Could not open the file: '+e.message,'error');}
}
async function omDeleteFile(fid,btn){
  try{requireRole('admin','Only an admin can remove attachments.');}catch(e){return;}
  if(btn&&btn.dataset.sure!=='1'){btn.dataset.sure='1';btn.textContent='Confirm remove';btn.classList.add('danger');setTimeout(()=>{if(btn.isConnected){btn.dataset.sure='';btn.textContent='Remove';btn.classList.remove('danger');}},4000);return;}
  const n=omFilesNode;const f=omFilesOf(n.id).find(x=>x.id===fid);if(!f)return;
  try{
    await sbFetch('qas2_om_files?id=eq.'+fid,'DELETE');
    if(f.kind==='file'&&f.storage_path){fetch(SB_URL+'/storage/v1/object/'+OM_BUCKET+'/'+omEncPath(f.storage_path),{method:'DELETE',headers:{apikey:SB_KEY,Authorization:'Bearer '+SB_KEY}}).catch(()=>{});}
    omFilesByNode.set(n.id,omFilesOf(n.id).filter(x=>x.id!==fid));
    await omLog('update',n,{attachment:f.title||f.file_name||f.url},{attachment:'removed'});
    showToast('Attachment removed','success');omRenderFilesList();omRender();
  }catch(e){showToast('Could not remove: '+e.message,'error');}
}

// ── Library dashboard ──
let omView='tree';
function omSetView(v){
  omView=v;try{localStorage.setItem('qas2_om_view',v);}catch(e){}
  document.getElementById('om-tree-wrap').hidden=v!=='tree';document.getElementById('om-dash').hidden=v!=='dash';
  document.querySelectorAll('#view-om .om-viewbtn').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.v===v)));
  if(v==='dash')omRenderDash();else omRender();
}
try{const v=localStorage.getItem('qas2_om_view');if(v==='dash'||v==='tree')omView=v;}catch(e){}
function omJump(id){
  const n=omById.get(id);if(!n)return;omClearFilters();
  const q=document.getElementById('om-q');q.value=n.name;
  let x=n;while(x){omState.collapsed.delete(x.id);omState.collapsedAreas.delete(x.id);x=omById.get(x.parent_id);}
  omSetView('tree');
  setTimeout(()=>{const el=[...document.querySelectorAll('#om-tree .om-sysname,#om-tree .om-subname')].find(e=>e.textContent===n.name);if(el)el.scrollIntoView({block:'center',behavior:'smooth'});},80);
}
async function omRenderDash(){
  const box=document.getElementById('om-dash');if(!box)return;
  const mains=omNodes.filter(n=>n.node_type==='system'),subs=omNodes.filter(n=>n.node_type==='subsystem');
  if(!omNodes.length){box.innerHTML='<div class="om-empty">No data yet.</div>';return;}
  const all=[...mains,...subs];
  const cnt=(arr,s)=>arr.filter(n=>n.status===s).length;
  const pct=(a,b)=>b?Math.round(a*100/b):0;
  const tracked=arr=>arr.filter(n=>n.status!=='T'&&n.status!=='P'&&n.status!=='C');
  const rec=cnt(all,'R'),trk=tracked(all).length;
  const filesN=[...omFilesByNode.values()].reduce((a,b)=>a+b.length,0);
  const withFile=all.filter(n=>omFilesOf(n.id).length).length;
  const tile=(label,val,sub,cls='')=>`<div class="om-kpi ${cls}"><div class="om-kpi-v">${val}</div><div class="om-kpi-l">${label}</div>${sub?`<div class="om-kpi-s">${sub}</div>`:''}</div>`;
  const bar=arr=>{const t=arr.length||1;return `<div class="om-sbar">${OM_ORDER.map(k=>{const c=cnt(arr,k);return c?`<span class="om-b${k}" style="width:${c*100/t}%" title="${OM_SN[k]}: ${c}"></span>`:'';}).join('')}</div>`;};
  const areas=omChildren(0).map(a=>{const d=omDesc(a.id).filter(n=>n.node_type!=='area');const tr=tracked(d);return {a,d,r:cnt(d,'R'),tr:tr.length,miss:cnt(d,'M')+cnt(d,'N')};});
  const gaps=mains.filter(n=>n.status==='M'||n.status==='N').sort((x,y)=>(x.status===y.status?0:x.status==='M'?-1:1));
  const ready=mains.filter(n=>n.status==='A'||omChildren(n.id).some(c=>c.status==='A'));
  box.innerHTML=`
    <div class="om-kpis">
      ${tile('Manuals received',pct(rec,trk)+'%',`${rec} of ${trk} tracked manuals`,'good')}
      ${tile('Main systems with manual',`${cnt(mains,'R')}/${mains.length}`,`${cnt(mains,'A')} more waiting in Aconex`)}
      ${tile('Missing or not received',cnt(all,'M')+cnt(all,'N'),`${cnt(mains,'M')+cnt(mains,'N')} main · ${cnt(subs,'M')+cnt(subs,'N')} sub-system`,'bad')}
      ${tile('Files & links attached',filesN,`${withFile} items have a manual attached`)}
    </div>
    <div class="om-dgrid">
      <section class="om-panel"><h4>Progress by area</h4>
        <div class="om-legend">${OM_ORDER.map(k=>`<span><i class="om-b${k}"></i>${OM_SN[k]}</span>`).join('')}</div>
        ${areas.map(x=>`<button class="om-arow" type="button" onclick="document.getElementById('om-area').value='${x.a.id}';omSetView('tree')">
          <span class="om-aname">${escapeHtml(x.a.name)}</span><span class="om-apct">${x.tr?pct(x.r,x.tr)+'%':'—'}</span>${bar(x.d)}
          <span class="om-asub">${x.r} received · ${x.miss} missing / not received · ${x.d.length} items</span></button>`).join('')}
      </section>
      <section class="om-panel"><h4>Main systems still missing a manual <small>${gaps.length}</small></h4>
        <div class="om-gaplist">${gaps.length?gaps.map(n=>`<button class="om-gap" type="button" onclick="omJump(${n.id})"><span>${escapeHtml(n.name)}<small>${escapeHtml(omAreaOf(n)?.name||'')} · ${escapeHtml(n.vendor||'—')}</small></span><span class="om-pill om-s${n.status}">${OM_SN[n.status]}</span></button>`).join(''):'<div class="om-sub">None – every main system has its manual.</div>'}</div>
        <h4 style="margin-top:14px">Ready to download from Aconex <small>${ready.length}</small></h4>
        <div class="om-gaplist">${ready.length?ready.map(n=>`<button class="om-gap" type="button" onclick="omJump(${n.id})"><span>${escapeHtml(n.name)}<small>${[n,...omChildren(n.id)].filter(c=>c.status==='A').length} manual(s) in Aconex</small></span><span class="om-pill om-sA">In Aconex</span></button>`).join(''):'<div class="om-sub">Nothing waiting in Aconex.</div>'}</div>
      </section>
      <section class="om-panel om-span-all"><h4>Recent changes</h4><div id="om-dash-recent" class="om-sub">Loading…</div></section>
    </div>`;
  try{
    const h=await sbFetch('qas2_om_history?select=*&order=at.desc&limit=8')||[];
    const el=document.getElementById('om-dash-recent');if(!el)return;
    el.innerHTML=h.length?`<ul class="om-recent">${h.map(r=>`<li><b>${escapeHtml(r.username||'')}</b> ${escapeHtml(r.action)} <span>${escapeHtml(r.node_name||'')}</span><time>${escapeHtml(new Date(r.at).toLocaleString())}</time></li>`).join('')}</ul>`:'No changes yet.';
  }catch(e){const el=document.getElementById('om-dash-recent');if(el)el.textContent='Could not load recent changes.';}
}
