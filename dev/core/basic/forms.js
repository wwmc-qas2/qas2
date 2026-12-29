;(()=>{
 const $=s=>document.getElementById(s)
 // Derive names from section headings and cell coordinates when the old form has no label.
 function label(x){
   const fn=(x.getAttribute('onchange')||'')+(x.getAttribute('oninput')||'')
   const meter=fn.match(/opMeterToggle\('([^']+)'/)
   if(meter)x.setAttribute('aria-label','Show meter '+meter[1]+' in daily log')
   if(fn.includes("crmSet('resp.epcName'"))x.setAttribute('aria-label','EPC response author')
   if(fn.includes("crmSet('resp.epcDate'"))x.setAttribute('aria-label','EPC response date')
   if(x.closest('#view-users,#handover-report,[id*=handover]')||x.hasAttribute('aria-label')||x.hasAttribute('aria-labelledby')||x.type==='hidden'||x.closest('label'))return
   const cell=x.closest('td'),tr=cell?.parentElement,card=x.closest('.mr-card'),code=x.dataset.m||x.dataset.code||x.dataset.f
   const head=cell?.closest('table')?.tHead?.rows[0]?.cells[cell.cellIndex]?.textContent.trim()
   const section=card?.querySelector('.mr-sh b')?.textContent.trim()
   const item=tr?.cells?.[0]?.textContent.trim().slice(0,46)
   const field=x.closest('.field')?.querySelector('label')?.textContent.trim()
   const caption=x.tagName==='SELECT'?x.options[0]?.textContent:x.type==='file'?x.hasAttribute('capture')?'Take a photo':'Choose attachment':x.type==='checkbox'?'Select row':null
   const name=[section,item||tr?.dataset.code,head,field,code||caption||x.placeholder||x.title||x.id||x.dataset.k].filter(Boolean).join(' · ')
   if(name)x.setAttribute('aria-label',name)
 }
 const css='input,select,textarea'
 function apply(node){
   if(node.nodeType!==1)return
   if(node.matches(css))label(node)
   node.querySelectorAll(css).forEach(label)
   if(node.matches('table')||node.querySelector('table')){
     for(const table of node.querySelectorAll('table')){
       if(!table.closest('.view.active')||table.closest('#view-users,#handover-report'))continue
       const scroll=table.parentElement
       if(scroll?.children.length===1&&scroll.tagName==='DIV'&&!scroll.classList.contains('qscroll'))scroll.classList.add('cd-overflow')
     }
   }
 }
 apply($('main-app'))
 new MutationObserver(changes=>{for(const c of changes)c.addedNodes.forEach(apply)}).observe($('main-app'),{subtree:true,childList:true})
 const ids=['date','deadline','system','category','priority','pid','kks','desc','action','raised']
 const key=()=> 'qa.new-punch.'+currentUser.username
 const area=document.createElement('div')
 area.className='cd-band no-print';area.id='cd-recover'
 $('view-new').prepend(area)
 function refresh(){
   area.replaceChildren()
   if(!currentUser||isViewer())return
   let saved
   try{saved=JSON.parse(localStorage.getItem(key())||'null')}catch{return}
   if(!saved)return
   const resume=document.createElement('button'),discard=document.createElement('button')
   resume.className=discard.className='btn sm';resume.textContent='Recover saved text';discard.textContent='Discard draft'
   resume.onclick=()=>{
     if(!confirm('Load saved fields into this form? Select attachments again.'))return
     ids.forEach(k=>$('f-'+k).value=saved[k]||'')
     $('f-desc').dispatchEvent(new Event('input',{bubbles:true}))
   }
   discard.onclick=()=>{if(confirm('Remove the saved text draft on this device?')){localStorage.removeItem(key());refresh()}}
   area.append('Local text draft · '+new Date(saved.at).toLocaleTimeString(),resume,discard)
 }
 $('view-new').addEventListener('input',e=>{
   if(!currentUser||isViewer()||!ids.includes(e.target.id.slice(2)))return
   const fields=Object.fromEntries(ids.map(k=>[k,$('f-'+k).value]))
   try{localStorage.setItem(key(),JSON.stringify({...fields,at:Date.now()}));refresh()}catch{area.textContent='Not saved. Local storage full.'}
 })
 window.addEventListener('core-sync',refresh)
 window.addEventListener('core-saved',()=>{
   if(!currentUser||getActiveTabState()!=='new'||!$('submit-btn').disabled)return
   if(CoreLocal.rows.qas2_tickets.some(r=>r.no===$('f-no').value&&r.description===$('f-desc').value.trim())){localStorage.removeItem(key());refresh()}
 })
})()
