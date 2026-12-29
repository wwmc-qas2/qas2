// ══ UX: help boxes fold away · global search
// help boxes (blue "how this works" panels) are folded by default behind a small ⓘ button; the choice is remembered per box
function uxHelpKey(el){const t=(el.textContent||'').trim().slice(0,60);let h=0;for(let i=0;i<t.length;i++)h=(h*31+t.charCodeAt(i))|0;return 'h'+(h>>>0).toString(36);}
function uxHelpOpen(k){try{return (JSON.parse(localStorage.getItem('qas2_help_open')||'[]')).includes(k);}catch(e){return false;}}
function uxHelpSet(k,on){try{let a=JSON.parse(localStorage.getItem('qas2_help_open')||'[]');a=a.filter(x=>x!==k);if(on)a.push(k);localStorage.setItem('qas2_help_open',JSON.stringify(a.slice(-80)));}catch(e){}}
function uxHelpWrap(root){(root||document).querySelectorAll('.mr-help:not([data-hx])').forEach(el=>{el.dataset.hx='1';const k=uxHelpKey(el);
  const b=document.createElement('button');b.type='button';b.className='hx-btn';const sync=()=>{const on=!el.classList.contains('hx-off');b.innerHTML=on?'ⓘ Hide tips':'ⓘ How this works';b.setAttribute('aria-expanded',on);};
  if(!uxHelpOpen(k))el.classList.add('hx-off');sync();b.onclick=()=>{el.classList.toggle('hx-off');uxHelpSet(k,!el.classList.contains('hx-off'));sync();};el.parentNode.insertBefore(b,el);});}
(function(){const go=()=>{uxHelpWrap(document);new MutationObserver(ms=>{for(const m of ms)for(const n of m.addedNodes){if(n.nodeType!==1)continue;if(n.matches&&n.matches('.mr-help'))uxHelpWrap(n.parentNode);else if(n.querySelector&&n.querySelector('.mr-help:not([data-hx])'))uxHelpWrap(n);}}).observe(document.body,{childList:true,subtree:true});};
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',go);else go();})();
// global search — punch tickets, major issues, trips & events, CR cases, daily reports
let gsT=null,gsCR=null,gsSeq=0;
function gsOpen(){if(!currentUser)return;const bg=document.getElementById('gs-bg');bg.classList.add('show');const i=document.getElementById('gs-q');i.value='';document.getElementById('gs-r').innerHTML=gsHint();setTimeout(()=>i.focus(),30);}
function gsClose(){document.getElementById('gs-bg').classList.remove('show');}
function gsHint(){return '<div class="gs-hint">Type a punch number, issue number (ISS-…), CR number, system, equipment (GT11) or any word.<br><small>Tip: press <kbd>/</kbd> anywhere to search.</small></div>';}
document.addEventListener('keydown',e=>{if(e.key==='/'&&currentUser&&!/input|textarea|select/i.test((document.activeElement||{}).tagName||'')&&!document.querySelector('.modal-bg.show')){e.preventDefault();gsOpen();}if(e.key==='Escape'&&document.getElementById('gs-bg')?.classList.contains('show'))gsClose();});
function gsInput(){clearTimeout(gsT);gsT=setTimeout(gsRun,180);}
async function gsRun(){const q=document.getElementById('gs-q').value.trim();const box=document.getElementById('gs-r');if(q.length<2){box.innerHTML=gsHint();return;}const my=++gsSeq;
  const words=q.toLowerCase().split(/\s+/).filter(Boolean);const hit=(...f)=>{const s=f.filter(x=>x!=null).join(' ').toLowerCase();return words.every(w=>s.includes(w));};const E=escapeHtml;const out=[];
  const sec=(t,rows)=>{if(rows.length)out.push(`<div class="gs-h">${t} <span>${rows.length}</span></div>`+rows.slice(0,8).join('')+(rows.length>8?`<div class="gs-more">+ ${rows.length-8} more — refine the search</div>`:''));};
  box.innerHTML='<div class="gs-hint">Searching…</div>';
  const [tk,_,cr,ev]=await Promise.all([isViewer()?[]:fetchAllTickets().catch(()=>[]),isLoad().catch(()=>{}),gsCR?Promise.resolve(gsCR):sbFetch('qas2_mr_cr_cases?select=*&order=cr_no.asc').then(r=>gsCR=(r||[]).filter(c=>c.status!=='Removed')).catch(()=>[]),
    sbFetch('qas2_op_events?select=*&deleted_at=is.null&order=event_at.desc&limit=400').catch(()=>[])]);
  if(my!==gsSeq)return;
  sec('🔧 Punch list',(tk||[]).filter(t=>hit(t.no,t.system_name,t.description,t.location,t.kks,t.priority&&'cat '+t.priority,t.raised_by,t.responsible)).map(t=>`<button type="button" class="gs-i" onclick="gsGo('tk','${E(String(t.id))}')"><b>${E(t.no||'')}</b><span class="gs-p pri-${E(t.priority||'')}">${E(t.priority||'')}</span><span class="gs-s ${t.status==='CLOSED'?'ok':''}">${E(t.status||'')}</span><em>${E(t.system_name||'')}</em><small>${E(String(t.description||'').slice(0,140))}</small></button>`));
  sec('🚩 Major issues',(isAll||[]).filter(i=>hit(i.no,i.title,i.description,(i.equipment||[]).join(' '),i.category,i.status,i.location)).map(i=>`<button type="button" class="gs-i" onclick="gsGo('is',${i.id})"><b>${E(i.no||'')}</b><span class="gs-s ${i.status==='Resolved'?'ok':''}">${E(i.deleted_at?'Deleted':i.status||'')}</span><em>${E((i.equipment||[]).join(', '))}</em><small>${E(i.title||'')}</small></button>`));
  sec('⚡ Trips & events',(ev||[]).filter(e=>hit(e.equipment,e.kind,e.cause,e.first_out,e.notes,evDate(e.event_at))).map(e=>`<button type="button" class="gs-i" onclick="gsGo('ev',${e.id},'${E(evDate(e.event_at).slice(0,7))}')"><b>${E(e.equipment||'Plant')}</b><span class="ev-ty ${evCls(e.kind)}">${E(e.kind)}</span><em>${E(evWhen(e.event_at))}</em><small>${E(e.cause||'')}</small></button>`));
  if(/\d/.test(q)&&/[a-z]/i.test(q)&&q.replace(/\s/g,'').length>=5){try{const pm=await pidFind(q);if(my!==gsSeq)return;const seen=new Set();
    sec('P&ID',pm.filter(x=>{const k=x.id+'@'+x.d.id;if(seen.has(k))return false;seen.add(k);return true;}).map(x=>`<button type="button" class="gs-i" onclick="gsGo('pid','${E(x.d.id)}','${E(x.id)}',${x.a[2]})"><b>${E(x.id)}</b><span>${E(PID_TY[pidKind(x.a[1])]||PID_VK[pidKind(x.a[1])]||'')} · ${E(x.d.title)} · sheet ${x.a[2]-1}</span></button>`));}catch(e){}}
  if(isSupervisor())sec('📄 CR cases',(cr||[]).filter(c=>hit(c.cr_no,c.subject,c.action,c.status,c.notes)).map(c=>`<button type="button" class="gs-i" onclick="gsGo('cr')"><b>${E(c.cr_no)}</b><span class="gs-s ${c.status==='Closed'?'ok':''}">${E(c.status||'')}</span><em>${E(c.issue_date?String(c.issue_date).slice(0,10):'')}</em><small>${E(c.subject||'')}${c.action?' — '+E(c.action):''}</small></button>`));
  box.innerHTML=out.length?out.join(''):`<div class="gs-hint">Nothing found for “${E(q)}”.</div>`;}
async function gsGo(k,id,extra,pg){gsClose();
  if(k==='pid'){pidView(id,extra,pg);return;}
  if(k==='tk'){switchTab('register');setTimeout(()=>showDetail(id),150);return;}
  if(k==='is'){switchTab('ops');opPage='issues';try{localStorage.setItem('qas2_op_page','issues');}catch(e){}await opRender();isOpen(id);return;}
  if(k==='ev'){switchTab('ops');opPage='events';evMonth=extra||evMonth;try{localStorage.setItem('qas2_op_page','events');}catch(e){}evOpenId=id;await opRender();return;}
  if(k==='cr'){switchTab('monthly');setTimeout(()=>{try{mrGo('cr');}catch(e){}},300);}}
