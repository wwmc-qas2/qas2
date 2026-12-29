;(()=>{
 const L=CoreLocal,N=CoreNav,R=CoreRules
 const q=s=>document.querySelector(s)
 const ready=()=>currentUser&&currentUser.username===L.session
 const tools=q('#fast-actions')
 const notes={
 home:['Check the date and open the source register for each count.','Use Find records to look up an equipment tag.'],
 ops:['Check the unit and Riyadh date before entering readings. Empty readings are not zero.','Compare counters with the event history. Review warnings before saving. Check the saved row after a refresh.'],
 punch:['Search the KKS first. Add the location, defect and required action.','Check owner, target and evidence. Verify the reference and final status in the register.'],
 reports:['Confirm the period, unit and source entries. Review missing dates and draft text.','Preview the original form before printing. Verify totals against submitted records.'],
 cr:['Check the reference, subject, attachments and technical question.','Follow the available review actions. Verify the EPC reply and O&M decision in history.'],
 gear:['Search the exact equipment code or KKS. Confirm the unit before opening related records.','Compare the dated events, readings and documents. A missing event does not confirm current status.'],
 lib:['Find the document number and check its current revision.','After upload, verify the preview and revision history. Recovering text does not reattach a file.'],
 sys:['Check local save status and unresolved items before leaving.','Use only synthetic records. This preview does not send notifications or synchronise to the station.']
 }
 const panel=document.createElement('details')
 panel.className='qa-guide no-print';panel.innerHTML='<summary>Page guide</summary><div></div>'
 tools.after(panel)
 const status=document.createElement('output')
 status.className='qa-state no-print';status.setAttribute('role','status');panel.before(status)
 let last='',stale=false
 function refresh(){
   const k=ready()?N.key():'',r=N.routes()[k]
   panel.hidden=!r||['users','backups','activity'].includes(k)
   status.hidden=panel.hidden
   if(!ready()){stale=false;last='';return}
   if(panel.hidden)return
   if(last!==k){
     panel.open=false;last=k
     panel.querySelector('div').innerHTML='<b>'+escapeHtml(r.n)+'</b><ol>'+(notes[r.section]||notes.home).map(s=>'<li>'+s+'</li>').join('')+'</ol><small>Ctrl K · Search &nbsp; / &nbsp; Alt K · Commands &nbsp; / &nbsp; Esc · Close dialog</small>'
   }
   const h=L.health
   status.textContent=stale?'Another tab saved changes. Keep your draft and reload before editing.':h.failure?'Local save needs attention. Keep this page open and check device storage.':!navigator.onLine||h.paused?'Offline rehearsal · '+(h.pending||0)+' local changes waiting. Keep this tab open.':h.pending?h.pending+' local changes pending.':''
   status.hidden=!status.textContent
 }
 new MutationObserver(refresh).observe(q('#qp'),{childList:true})
 new MutationObserver(refresh).observe(q('#main-app'),{attributes:true,attributeFilter:['style']})
 window.addEventListener('storage',e=>{if(ready()&&e.key==='core.basic.qa.v2.'+L.session){stale=true;refresh()}})
 for(const ev of ['core-sync','core-failure','offline','online'])window.addEventListener(ev,refresh)
 // Never overwrite the working set. Restore a full snapshot into a separate temporary IndexedDB database.
 async function rehearsal(){
   if(!ready()||!isAdmin())throw Error('Unavailable')
   const user=L.session,snap=await L.backup(false),result=await L.verify()
   const rows=await L.unpack(snap),name='core-rehearsal-'+crypto.randomUUID()
   const db=await new Promise((ok,fail)=>{
     const req=indexedDB.open(name,1)
     req.onupgradeneeded=()=>req.result.createObjectStore('tables')
     req.onsuccess=()=>ok(req.result);req.onerror=()=>fail(req.error)
   })
   try{
     await new Promise((ok,fail)=>{
       const tx=db.transaction('tables','readwrite')
       tx.oncomplete=ok;tx.onabort=()=>fail(tx.error)
       for(const [k,v] of Object.entries(rows))tx.objectStore('tables').put(v,k)
     })
     const actual={}
     for(const k of Object.keys(rows)){
       actual[k]=await new Promise((ok,fail)=>{
         const r=db.transaction('tables').objectStore('tables').get(k)
         r.onsuccess=()=>ok(r.result);r.onerror=()=>fail(r.error)
       })
     }
     if(!ready()||user!==L.session||JSON.stringify(actual)!==snap.data)throw Error('Records changed or the restored copy differs. Repeat the check.')
     return result
   }finally{
     db.close()
     await new Promise((ok,fail)=>{const req=indexedDB.deleteDatabase(name);req.onsuccess=ok;req.onerror=()=>fail(req.error)})
   }
 }
 const restore=q('#core-state [data-core=restore]')
 restore.addEventListener('click',async e=>{
   if(!ready()||!isAdmin())return
   e.stopImmediatePropagation()
   const out=q('#core-state output');restore.disabled=true
   try{
     const r=await rehearsal()
     out.textContent='Restore verified · '+r.tables+' tables · '+r.rows+' records · '+r.files+' files · '+new Date(r.at).toLocaleString('en-GB')+' · temporary copy removed'
   }catch(err){out.textContent='Restore check failed. '+err.message}
   finally{restore.disabled=false}
 },true)
})()
