;(()=>{
 const R=CoreRules,L=CoreLocal,X=CoreExports,E=v=>escapeHtml(String(v??'')),$=id=>document.getElementById(id)
 const button=(name,act)=>`<button type="button" data-core="${act}">${E(name)}</button>`
 const active=()=>document.querySelector('.view.active')?.id.slice(5)
 const bar=document.createElement('div')
 bar.id='core-state';bar.className='no-print'
 bar.innerHTML='<output role="status"></output>'+button('Night mode','theme')+button('Backup','backup')+button('Test restore','restore')
 document.querySelector('#main-app .topbar').after(bar)
 const theme=enabled=>{document.documentElement.classList.toggle('core-night',enabled);bar.querySelector('[data-core=theme]').textContent=enabled?'Day mode':'Night mode'}
 theme(localStorage.getItem('core-skin')==='night')
 const time=s=>s?new Date(s).toLocaleString('en-GB',{timeZone:'Asia/Riyadh'}):'—'
 function status(){
   const o=bar.querySelector('output')
   o.classList.toggle('off',!navigator.onLine)
   o.textContent=(navigator.onLine?'Online':'Offline')+' · Local training only · '+(L.saved?'Saved ':'Loaded ')+time(L.last)+' · No server sync'
   for(const key of ['backup','restore'])bar.querySelector('[data-core='+key+']').hidden=!isAdmin()
 }
 let report,selected='',pending,query='',fileCategory='',onlyLatest=true
 const openTickets=()=>L.rows.qas2_tickets.filter(x=>!/^closed$/i.test(x.status))
 const events=()=>L.rows.qas2_op_events.filter(x=>!x.deleted_at)
 const reports=()=>L.rows.qas2_daily_reports.filter(x=>!x.deleted_at)
 const drDate=()=>$('dr-date').value||R.day()
 const metric=(title,n)=>'<div>'+E(title)+'<b>'+E(n)+'</b></div>'
 const openCases=()=>L.rows.qas2_op_settings.find(x=>x.key==='crm_index')?.value?.filter(x=>!x.del&&!['Closed','Removed'].includes(x.status))||[]
 function content(title,rows,actions='',notes='',collapsed=false){
   report={title,rows}
   const table=rows?.length>1?'<div class="core-scroll">'+X.table(rows)+'</div>':'<p>No matching records.</p>'
   return '<div class="core-tools"><strong>'+E(title)+'</strong>'+actions+(rows?.length>1?button('Excel','excel')+button('Print / PDF','print'):'')+'</div>'+notes+(collapsed?'<details><summary>Show records ('+(rows.length-1)+')</summary>'+table+'</details>':table)
 }
 function dashboard(){
   const d=selected||R.day(),start=R.add(d,-6)
   const list=Array.from({length:7},(_,i)=>{
     const k=R.add(start,i)
     return [k,reports().filter(x=>x.report_date===k).length,R.eventsFor(events(),k).length,L.rows.qas2_tickets.filter(x=>(x.date||x.date_raised)===k).length]
   })
   const total=i=>list.reduce((n,r)=>n+r[i],0),max=Math.max(1,...list.map(r=>r[1]))
   return content('Seven-day activity', [['Date','Daily reports','Events','Punches raised'],...list],
     '<label>Through <input id="core-through" type="date" value="'+E(d)+'" max="'+R.day()+'"></label>',
     '<div class="core-grid">'+metric('Reports',total(1))+metric('Events',total(2))+metric('Punches raised',total(3))+'</div><small>Daily reports submitted · Riyadh dates</small><div id="core-bars">'+list.map(([k,n])=>'<span>'+n+'<i style="height:'+Math.max(2,44*n/max)+'px"></i>'+k.slice(5)+'</span>').join('')+'</div>',true)
 }
 function daily(){
   const d=getDRViewModeState()==='new'?drDate():$('dr-date-filter').value||R.day(),rows=R.eventsFor(events(),d),all=reports().filter(r=>r.report_date===d)
   const dataset=[['Date','Source','System','Details'],...rows.map(e=>[d,'Event',e.equipment,R.eventText(e)]),...all.map(r=>[d,r.report_no,r.system_worked,r.content])]
   return content('Daily brief · '+d,dataset,rows.length&&opCanEnter()&&getDRViewModeState()==='new'?button('Add events to draft','insert'):'',
     '<p>'+rows.length+' events · '+all.length+' submitted reports. Only submitted records and logged events are exported.</p>',true)
 }
 function monthly(){
   const m=$('mr-month').value||mrMonth||R.day().slice(0,7)
   const roll=R.month(reports(),m)
   return content('Daily report totals · '+m,[['System','Completed','In progress','On hold','Planned','Other'],...roll.rows],'',
    '<p>'+roll.selected.length+' reports · '+roll.dateCount+' days covered · '+events().filter(e=>R.dateOf(e.event_at).startsWith(m)).length+' events. Days without reports are not counted.</p>')
 }
 function operations(){
   const d=opDate||R.day()
   if(opPage==='meters'){
     const a=opMeters.filter(x=>x.active!==false).map(m=>{
       const p=opMLastBefore(m.code,d),v=opMReading(m.code,d)
       return [m.code,m.unit,p?.reading_date,p?.value,v,R.compare(v,p?.value,p?R.days(p.reading_date,d):1,false).label]
     })
     return content('Daily log comparison · '+d,[['Meter','Unit','Previous date','Previous','Saved','Change'],...a],'','<p>Input comparisons update as you type. The export shows saved values only.</p>',true)
   }
   if(['hours','events'].includes(opPage)){
     const codes=new Set([...opEq.map(x=>x.code),...events().map(x=>x.equipment).filter(Boolean)])
     const rows=[...codes].map(code=>{
       const v=R.running(events(),code,d),meter=opHoursOnDay(code,d)
       const reading=meter?.days===1&&meter.h>=0&&meter.h<=24?meter.h:null
       const note=!v?'Unknown initial state or conflicting times':v.partial?'Day in progress':reading==null?'No daily counter':Math.abs(v.run-reading)>.05?'Review difference':'Consistent'
       return [code,reading??'—',v?+v.run.toFixed(2):'—',v?+v.down.toFixed(2):'—',note]
     })
     return content('Running hours · '+d,[['Unit','Counter h','Event estimate h','Stopped h','Review'],...rows],'','<p>Calculated from recorded starts, trips and shutdowns in Riyadh time. Estimates never replace counters.</p>',opPage==='events')
   }
   if(opPage==='issues'){
     const rows=L.rows.qas2_issues.filter(i=>!i.deleted_at&&i.status!=='Resolved').map(i=>{
       const last=i.last_update_at||i.created_at,age=last?R.days(R.dateOf(last),R.day()):null
       return [i.no,i.title,i.created_at?R.days(R.dateOf(i.created_at),R.day()):'—',age??'—',age>=IS_STALE?'Escalation review':'Monitor']
     })
     return content('Issue follow-up',[['Ref','Issue','Days open','Days since update','Action'],...rows],'','<p>Review after '+IS_STALE+' days without an update. No messages sent.</p>',true)
   }
   if(opPage==='pid')return '<div class="core-tools"><strong>Equipment cross-reference</strong><input id="core-kks" aria-label="Equipment tag" placeholder="KKS or equipment">'+button('Find matches','pid')+'</div><div id="core-results"></div>'
   if(!['today','co','dash'].includes(opPage))return ''
   const due=opGroups.map(g=>[g,opDue(g,R.day())]).filter(([,d])=>['late','today'].includes(d.state))
   return content('Changeover reminders',[['Group','Due','Days overdue'],...due.map(([g,d])=>[g.name,d.due,d.late])],opPage==='co'?'':button('View changeovers','co'),'<p>'+due.length+' due today or overdue · '+R.eventsFor(events(),R.day()).length+' events today</p>',true)
 }
 function docs(){
   const docs=L.rows.qas2_documents,groups=new Map()
   for(const d of docs){
     const key=R.norm(d.doc_no||d.title)
     if(!groups.has(key)||R.revision(groups.get(key).revision)<R.revision(d.revision))groups.set(key,d)
   }
   const list=docs.filter(x=>(!fileCategory||x.category===fileCategory)&&(!onlyLatest||groups.get(R.norm(x.doc_no||x.title))===x)&&[x.doc_no,x.title,x.system_name,x.revision,x.file_name,x.category].some(v=>R.norm(v).includes(R.norm(query))))
   return content('Document revision index',[['Number','Title','System','Category','Revision','File'],...list.map(x=>[x.doc_no,x.title,x.system_name,x.category,x.revision,x.file_name])],
    '<input type="search" id="core-doc" placeholder="Number, system, file or revision" value="'+E(query)+'"><select aria-label="Document category" id="core-cat"><option value="">All categories</option>'+[...new Set(docs.map(d=>d.category).filter(Boolean))].map(v=>'<option '+(fileCategory===v?'selected':'')+'>'+E(v)+'</option>').join('')+'</select>'+button(onlyLatest?'Show history':'Latest only','history'),'<small>'+list.length+' indexed · '+(onlyLatest?'Highest registered revision per document':'All matching revisions')+'</small>',false)
 }
 function cr(){
   if(crmPage==='ed'&&crmDoc)return content('Correspondence and activity',[['Riyadh time','By','Action'],...(crmDoc.log||[]).map(l=>[time(l.at),l.by,l.what])],'','',true)
   const rows=openCases().filter(x=>x.due).sort((a,b)=>a.due.localeCompare(b.due)).map(x=>[x.no,x.subject,x.status,x.due,['With EPC','Awaiting Response','Submitted'].includes(x.status)?Math.max(0,R.days(x.due,R.day())):'—'])
   return content('Clarification deadlines',[['CR','Subject','Status','Due','Days overdue'],...rows],button('Test approval alert','test-push'),'<p>'+rows.filter(x=>x[4]>0).length+' overdue · Training mode. External AI and device push are off.</p>',true)
 }
 function punch(){
   const rows=openTickets().map(x=>[x.no,x.system_name,x.priority,x.deadline||'No target',x.deadline?Math.max(0,R.days(x.deadline,R.day())):'—',x.responsible||'Unassigned'])
   return content('Closure follow-up',[['Ticket','System','Priority','Target','Days late','Owner'],...rows],'','<p>'+rows.length+' open · '+rows.filter(x=>x[4]>0).length+' overdue · '+rows.filter(x=>x[3]==='No target').length+' without a deadline</p>',true)
 }
 function render(){
   if(!currentUser||L.session!==currentUser.username)return
   const id=active(),host=$('view-'+id)
   if(!host)return
   let block=host.querySelector('.core-panel')
   let html=''
   if(id==='ops')html=operations()
   if(id==='dashboard'&&isAdmin())html=dashboard()
   if(id==='dailyreport'&&!isViewer())html=daily()
   if(id==='monthly'&&isSupervisor())html=monthly()
   if(id==='docs')html=docs()
   if(id==='register'&&!isViewer())html=punch()
   if(id==='cr'&&$('crm-body'))html=cr()
   if(id==='new'&&!isViewer())html='<div class="core-tools"><strong>Duplicate check</strong><output id="core-match">Enter system, KKS and description.</output></div>'
   if(!html){block?.remove();return}
   if(!block){block=document.createElement('section');block.className='core-panel no-print';host.prepend(block)}
   const opened=block.querySelector('details')?.open
   block.innerHTML=html
   if(opened&&block.querySelector('details'))block.querySelector('details').open=true
   if(id==='ops')document.querySelectorAll('#op-body .op-in,#op-body .op-hc').forEach(compare)
 }
 function compare(i){
   const code=i.dataset.code||i.dataset.m
   if(!code)return
   const counter=!!i.dataset.code,p=counter?opLastBefore(code,opDate,false):opMLastBefore(code,opDate)
   const r=R.compare(i.value,counter?p?.hours:p?.value,p?R.days(p.reading_date,opDate):1,counter)
   let tag=i.nextElementSibling
   if(!tag?.classList.contains('core-delta')){tag=document.createElement('small');i.after(tag)}
   const totalizer=!counter&&opMeters.find(m=>m.code===code)?.mode==='totalizer'&&p&&i.value!==''&&+i.value<+p.value
   tag.textContent=r.label+(totalizer?' · Check reset':'')
   tag.className='core-delta'+(r.invalid||r.warn||totalizer?' warn':'')
   i.setCustomValidity(r.invalid?'Enter a valid reading.':'')
 }
 function draw(){clearTimeout(pending);pending=setTimeout(render,60)}
 const observer=new MutationObserver(draw)
 const oldSwitch=window.switchTab
 window.switchTab=function(){const out=oldSwitch.apply(this,arguments);draw();return out}
 const oldCrDraw=crmDraw,oldCrDash=crmDash
 crmDraw=function(){const out=oldCrDraw.apply(this,arguments);draw();return out}
 crmDash=function(){const out=oldCrDash.apply(this,arguments);draw();return out}
 document.querySelectorAll('.view').forEach(v=>observer.observe(v,{attributes:true,attributeFilter:['class']}))
 for(const id of ['op-body','mr-body','view-cr','dr-entry-pane'])observer.observe($(id),{childList:true})
 const userObserver=new MutationObserver(async()=>{
   if(!currentUser)return
   try{await L.init();status();draw()}catch{bar.querySelector('output').textContent='Local storage unavailable. Check browser settings.'}
 })
 userObserver.observe($('topbar-username'),{childList:true})
 window.addEventListener('core-saved',()=>{status();draw()})
 for(const ev of ['online','offline'])window.addEventListener(ev,status)
 window.addEventListener('storage',e=>{if(e.key?.endsWith('.'+L.session))bar.querySelector('output').textContent='Another tab changed records. Keep your draft and reload.'})
 setInterval(()=>{if(currentUser)L.backup(false).catch(()=>showToast('Backup unavailable. Check local storage.','error'))},60000)
 document.addEventListener('input',e=>{
   const i=e.target
   if(i.matches('#op-body .op-in,#op-body .op-hc'))compare(i)
   if(i.closest('#view-new')&&$('core-match')){
     const match=openTickets().find(t=>R.duplicate({system_name:$('f-system').value,kks:$('f-kks').value,description:$('f-desc').value},t))
     $('core-match').textContent=match?'Possible duplicate · '+match.no:'No exact match in open tickets'
   }
   if(i.id==='core-doc'){
     const pos=i.selectionStart;query=i.value;render();$('core-doc').focus();$('core-doc').setSelectionRange(pos,pos)
   }
 })
 document.addEventListener('change',e=>{
   const i=e.target
   if(i.id==='core-through'&&i.value&&i.value<=R.day()){selected=i.value;render()}
   if(i.id==='core-cat'){fileCategory=i.value;render()}
   if(['dr-date','dr-date-filter','mr-month'].includes(i.id))draw()
 })
 document.addEventListener('click',async e=>{
   const b=e.target.closest('[data-core]')
   if(!b||!currentUser)return
   const action=b.dataset.core
   try{
     if(action==='theme'){const v=!document.documentElement.classList.contains('core-night');theme(v);localStorage.setItem('core-skin',v?'night':'day')}
     if(action==='backup'&&isAdmin()){
       const snap=await L.backup(true)
       X.download(new Blob([JSON.stringify(snap)],{type:'application/json'}),'CORE-Training-'+R.day()+'.json')
       showToast('Local snapshot saved and exported.')
     }
     if(action==='restore'&&isAdmin()){
       const v=await L.verify()
       bar.querySelector('output').textContent='Restore verified · '+v.tables+' tables · '+v.rows+' records · '+v.files+' files · '+time(v.at)
     }
     if(action==='history'){onlyLatest=!onlyLatest;render()}
     if(action==='co')opGo('co')
     if(action==='insert'&&!isViewer()){
       let added=0
       for(const ev of R.eventsFor(events(),drDate())){
         const act=R.eventText(ev)
         if(!draItems().some(a=>a.act===act)){draAddRow({sys:ev.equipment||'Plant',act,kks:'',st:ev.back_at||ev.kind==='Start-up'?'Completed':'In progress'});added++}
       }
       showToast(added+' events added to the draft. Review before submitting.')
     }
     if(action==='pid'){
       const key=R.norm($('core-kks').value)
       if(key.length<3){$('core-results').textContent='Enter at least three characters.';return}
       const hits=await pidFind(key)
       if(!$('core-results'))return
       const box=$('core-results');box.replaceChildren()
       for(const h of hits.sort((a,b)=>Number(b.id===key)-Number(a.id===key)).slice(0,40)){
         const btn=document.createElement('button')
         btn.textContent=h.id+' · '+(h.d.name||h.d.id)+' · p. '+h.a[2]
         btn.onclick=()=>pidView(h.d.id,h.id,h.a[2]);box.append(btn)
         const link=document.createElement('button')
         link.textContent='Equipment · '+h.id;link.onclick=()=>CoreDesk.profile(h.id);box.append(link)
       }
       if('00PGC01AP001'.includes(key)){
         const details=document.createElement('details')
         details.open=true
         details.innerHTML='<summary>QA-PID-01 · 00PGC01AP001 · Training diagram</summary><svg viewBox="0 0 480 125" width="100%" style="max-width:500px" role="img" aria-label="Illustrative pump location, training only"><path d="M35 52H199 M279 52H440" stroke="#32637d" stroke-width="3"/><circle cx="239" cy="52" r="40" fill="#c8f5eb" stroke="#0a7969" stroke-width="3"/><path d="M221 30L268 52L221 74Z" fill="#0a7969"/><text x="239" y="117" text-anchor="middle" fill="currentColor">00PGC01AP001 · Sample only</text></svg>'
         const drawing=details.querySelector('svg')
         drawing.tabIndex=0;drawing.setAttribute('role','button');drawing.style.cursor='pointer'
         drawing.onclick=()=>CoreDesk.profile('00PGC01AP001')
         drawing.onkeydown=e=>{if(e.key==='Enter'||e.key===' ')drawing.onclick()}
         box.append(details)
       }else if(!hits.length)box.textContent='No matching indexed drawing. '
       if(!isViewer())for(const t of openTickets().filter(x=>R.norm(x.kks).includes(key))){
         const btn=document.createElement('button');btn.textContent=t.no+' · '+t.kks
         btn.onclick=()=>gsGo('tk',t.id);box.append(btn)
       }
     }
     if(action==='test-push')showToast('Training alert · A clarification request needs review. No device notification sent.')
     if(action==='excel'){
       const {title,rows}=report
       X.download(new Blob([await X.excel(rows)],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}),'CORE-'+title.replace(/[^a-z0-9-]+/gi,'-')+'.xlsx')
     }
     if(action==='print')X.printReport(report.title,report.rows)
   }catch(err){showToast('Could not complete this action. '+err.message,'error')}
 })
})()
