;(()=>{
 const L=CoreLocal,R=CoreRules,N=CoreNav,E=v=>escapeHtml(String(v??'')),$=id=>document.getElementById(id)
 const B=(a,n)=>'<button type="button" data-page="'+E(a)+'">'+E(n)+'</button>'
 const row=s=>'<div class="qrow">'+s+'</div>',grid=s=>'<div class="qgrid">'+s+'</div>'
 const cards=(list,f)=>grid(list.map(v=>'<div>'+f(v)+'</div>').join('')||'No matching records.')
 const line=(label,text)=>'<div class="qline"><b>'+E(label)+'</b>'+E(text)+'</div>'
 const select=(id,items,sel,all)=>'<select id="'+id+'" aria-label="'+E(all)+'"><option value="">'+E(all)+'</option>'+[...new Set(items.filter(Boolean))].sort().map(x=>'<option '+(x===sel?'selected':'')+'>'+E(x)+'</option>').join('')+'</select>'
 const prefs=k=>'qa.doc.'+currentUser.username+'.'+k
 const get=k=>JSON.parse(localStorage.getItem(prefs(k))||'[]')
 const put=(k,list)=>localStorage.setItem(prefs(k),JSON.stringify(list))
 let weekly=false,offset=0,equip='',category='All',system='',unit='',week=0,month='',mode='grid',query='',session='',timer
 const docs=()=>L.rows.qas2_documents.filter(x=>!x.deleted_at)
 const daily=()=>L.rows.qas2_daily_reports.filter(x=>!x.deleted_at)
 let filePage=0,viewKey=''
 function library(k){filePage=0;category=k;equip=system=query='';render();N.sync()}
 function files(){
   const all=docs(),fav=get('Starred'),recent=get('Recent'),latest=new Map()
   for(const d of all){
     const key=d.doc_no||d.title
     if(!latest.has(key)||R.revision(d.revision)>R.revision(latest.get(key).revision))latest.set(key,d)
   }
   const categories=['All','SOP','WI','Drawings','History','Starred','Recent',...new Set(all.map(x=>x.category).filter(Boolean))]
   const list=all.filter(x=>{
     if(equip&&x.kks!==equip||system&&x.system_name!==system||!R.norm([x.title,x.doc_no,x.file_name,x.kks,x.system_name].join(' ')).includes(R.norm(query)))return false
     if(category==='Starred'||category==='Recent')return (category==='Starred'?fav:recent).includes(x.id)
     if(category==='History')return true
     if(latest.get(x.doc_no||x.title)!==x)return false
     if(category==='All'||category===x.category)return true
     const name=[x.category,x.title,x.file_name].join(' ')
     return category==='Drawings'?/drawing|p&?id\b|\.dwg/i.test(name):category==='SOP'?/\bSOP\b|standard operating procedure/i.test(name):category==='WI'?/\bWI\b|work instruction/i.test(name):false
   })
   if(category==='Recent')list.sort((a,b)=>recent.indexOf(a.id)-recent.indexOf(b.id))
   const key=JSON.stringify([session,query,system,equip,category,mode])
   if(key!==viewKey){filePage=0;viewKey=key}
   const size=24,pages=Math.ceil(list.length/size)
   filePage=Math.max(0,Math.min(filePage,pages-1))
   const visible=list.slice(filePage*size,(filePage+1)*size)
   const controls=mode==='grid'&&pages>1?row((filePage?B('files:-1','Previous files'):'')+'Page '+(filePage+1)+' of '+pages+(filePage+1<pages?B('files:1','Next files'):'')):''
   const info=x=>'<b>'+E(x.title)+'</b><small>'+E([x.doc_no,x.system_name,x.revision].filter(Boolean).join(' · '))+'</small>'
   const actions=x=>B('file:'+x.id,'Preview')+(canEditDocs()?B('docedit:'+x.id,'Edit metadata'):'')+(x.system_name?B('equipment:'+x.system_name,'Related records'):'')+B('star:'+x.id,fav.includes(x.id)?'★ Saved':'☆ Save')
   return '<h3>Library / '+E(category)+'</h3>'+row([...new Set(categories)].map(k=>B('cat:'+k,k)).join(''))+
   row('<input aria-label="Find file" id="q-dsearch" placeholder="Title, number or KKS" value="'+E(query)+'">'+select('q-system',all.map(x=>x.system_name),system,'All systems')+select('q-equip',all.map(x=>x.kks),equip,'All equipment')+B('layout',mode==='grid'?'Table':'Cards')+list.length+' files')+
   controls+(mode==='grid'?cards(visible,x=>info(x)+row(actions(x))):'<div class="qscroll"><table><thead><tr><th>File</th><th>Actions</th></tr></thead><tbody>'+list.map(x=>'<tr><td>'+info(x)+'</td><td>'+actions(x)+'</td></tr>').join('')+'</tbody></table></div>')
 }
 function ops(){
   const d=R.day(),groups=opGroups.map(g=>({...g,...opDue(g,d)})).filter(g=>g.due)
   if(opPage==='today')return CorePolish.units()
   if(opPage==='dash'){
     const readings=L.rows.qas2_op_meter_readings||[],hours=L.rows.qas2_op_hours||[]
     const check=(list,records,code)=>list.filter(x=>records.some(v=>v.reading_date===d&&v[code]===x.code&&(v.hours??v.value)!=null)).length
     const m=opShown(opMeters),h=opEq.filter(e=>e.track!==false&&!opIsNR(e.code)&&e.in_report!==false)
     const done=check(m,readings,'meter_code')+check(h,hours,'equip_code'),count=m.length+h.length
     return CorePolish.units()+'<h3>Today · '+d+' · '+(count?Math.round(done/count*100)+'% of readings entered':'No meters assigned')+'</h3><progress style="accent-color:#00766a;width:100%" value="'+done+'" max="'+(count||1)+'"></progress>'+
       row(B('go:o.meters','Daily log · '+check(m,readings,'meter_code')+'/'+m.length)+B('go:o.hours','Running hours · '+check(h,hours,'equip_code')+'/'+h.length)+B('go:o.co','Changeovers due · '+groups.filter(g=>g.due<=d).length)+B('go:o.events','Events'))
   }
   if(opPage==='co'){
     const first=R.add(d,-opWdOf(d)+7*week)
     return CorePolish.calendar(groups,offset)+'<details id="p-week" '+(weekly?'open':'')+'><summary>Weekly schedule</summary>'+row(B('week:-1','Previous week')+B('week:0','Today')+B('week:1','Next week'))+cards(Array.from({length:7},(_,i)=>R.add(first,i)),day=>'<b>'+day+'</b>'+E(groups.filter(g=>g.due===day).map(g=>g.name).join(', ')||'—'))+groups.filter(g=>g.due<d).map(g=>line(g.name,g.late+' days overdue')).join('')+'</details>'
   }
   if(opPage==='events'){
     const all=L.rows.qas2_op_events.filter(x=>!x.deleted_at)
     return '<h3>Event timeline · Riyadh</h3>'+row(select('q-unit',all.map(x=>x.equipment),unit,'All equipment')+(opCanEnter()?B('log','Log event'):''))+'<div class="qscroll">'+(all.filter(x=>!unit||x.equipment===unit).sort((a,b)=>Date.parse(b.event_at)-Date.parse(a.event_at)).map(x=>line(new Date(x.event_at).toLocaleString('en-GB',{timeZone:'Asia/Riyadh'})+' · '+(x.equipment||'Plant'),[x.kind,x.cause,x.status,CorePolish.duration(x),x.action||x.actions||x.remarks].filter(Boolean).join(' · '))).join('')||'No events.')+'</div>'
   }
   if(opPage==='issues')return '<h3>Open issues</h3>'+cards(L.rows.qas2_issues.filter(x=>!x.deleted_at&&x.status!=='Resolved'),x=>'<b>'+E(x.title)+'</b>'+E([x.status||'Open',x.priority||'No priority',x.responsible||x.owner||'Unassigned',x.created_at?R.days(R.dateOf(x.created_at),d)+' days open':''].join(' · '))+row(B('issue:'+x.id,'Details')))
   if(['meters','hours'].includes(opPage))return (opPage==='hours'?CorePolish.hours():'')+'<span id="p-empty"></span> <strong>Reading entry</strong> · Enter moves down, Shift + Enter moves up. '+B('missing','Next empty reading')
   if(opPage==='setup'&&opCanSetup())return '<strong>Setup</strong> · '+E(opEq.length)+' active equipment · '+E(opMeters.length)+' meters · '+E(opGroups.length)+' groups'
   return ''
 }
 function monthly(){
   const m=mrMonth.slice(0,7),prior=R.add(m+'-01',-1).slice(0,7)
   return '<h3>Monthly comparison</h3>'+cards([m,prior],v=>{
     const a=R.month(daily(),v)
     return '<b>'+v+'</b>'+a.selected.length+' submitted reports · '+a.dateCount+' days covered<br>'+L.rows.qas2_op_events.filter(x=>!x.deleted_at&&R.dateOf(x.event_at).startsWith(v)).length+' events'
   })+($('mr-steps')?.querySelector('button')?'':row(MR_STEPS.map(([k,n])=>B('step:'+k,n)).join('')))
 }
 function clarification(){
   if(crmPage!=='ed'||!crmDoc)return ''
   const d=crmDoc
   return CorePolish.flow(d.status)+'<h3>'+E(d.no||'Draft')+' · '+E(d.status)+'</h3>'+row(B('jump:subject','Request')+B('jump:images','Attachments · '+crmLiveImgs(d).length)+B('jump:reply','Response')+(d.f?.kks||d.f?.equipment?B('equipment:'+(d.f.kks||d.f.equipment),'Equipment records'):''))+
      '<details><summary>Response & evaluation</summary>'+line('EPC response',d.resp?.epc||'No response recorded')+line('O&M evaluation',d.resp?.evalTxt||'No evaluation recorded')+'</details>'
 }
 function reports(){
   if(getDRViewModeState()==='new')return '<h3>Prepare daily report</h3>'+row(['1 · Details','2 · Activities','3 · Achievements','4 · Issues','5 · Plans','6 · Decisions','7 · Photos'].map((n,i)=>B('section:'+i,n)).join('')+B('review','Review draft'))
   const dates=daily().map(x=>x.report_date?.slice(0,7))
   return '<details><summary>Quick preview & notes by month</summary>'+row('<b>Report archive</b>'+select('q-month',dates,month,'All months'))+cards(daily().filter(x=>!month||x.report_date?.startsWith(month)),x=>'<b>'+E(x.report_no)+'</b>'+E([x.report_date,x.system_worked,x.prepared_by].join(' · '))+row(B('report:'+x.id,'Preview')+(isSupervisor()?B('reportedit:'+x.id,'Edit notes'):'')))+'</details>'
 }
 function render(){
   if(!currentUser||L.session!==currentUser.username)return
   if(session!==L.session){category='All';system=query=unit=month='';equip='';weekly=false;offset=week=0;session=L.session}
   const id=getActiveTabState(),host=$('view-'+id)
   if(!host)return
   const html=id==='cr'?clarification():id==='ops'?ops():id==='monthly'&&isSupervisor()?monthly():id==='dailyreport'&&!isViewer()?reports():id==='docs'?files():''
   let box=host.querySelector('.qextra')
   if(!html){box?.remove();return}
   const expanded=box?.dataset.context===id+opPage+getDRViewModeState()?[...box.querySelectorAll('details')].map(x=>x.open):[]
   if(!box){box=document.createElement('section');box.className='qbox qextra no-print';host.prepend(box)}
   if(box.dataset.context!==id+opPage+getDRViewModeState()||!box.contains(document.activeElement)||document.activeElement.tagName!=='INPUT')box.innerHTML=html
   box.querySelectorAll('details').forEach((x,i)=>{if(expanded[i])x.open=true})
   box.dataset.context=id+opPage+getDRViewModeState()
 }
 const inputs=()=>[...document.querySelectorAll('#op-body input.op-in,#op-body input.op-hc')].filter(x=>!x.disabled&&!x.readOnly&&x.getClientRects().length)
 document.addEventListener('keydown',e=>{
   if(e.key!=='Enter'||!e.target.matches('#op-body input.op-in,#op-body input.op-hc'))return
   e.preventDefault();const list=inputs(),next=list[list.indexOf(e.target)+(e.shiftKey?-1:1)]
   if(next){next.focus();next.select()}
 })
 document.addEventListener('change',e=>{
   const x=e.target
   if(x.id==='q-equip')equip=x.value
   else if(x.id==='q-unit')unit=x.value
   else if(x.id==='q-system')system=x.value
   else if(x.id==='q-month')month=x.value
   else return
   render()
 })
 document.addEventListener('input',e=>{
   if(e.target.id!=='q-dsearch')return
   query=e.target.value;const pos=e.target.selectionStart;e.target.blur();render();$('q-dsearch').focus();$('q-dsearch').setSelectionRange(pos,pos)
 })
 document.addEventListener('click',e=>{
   const b=e.target.closest('[data-page]');if(!b||!currentUser)return
   const [a,k]=b.dataset.page.split(/:(.*)/)
   if(a==='jump'){
     const sel={subject:'#crm-subject',images:'.crq-imgs, .crq-btns',reply:'.crq-resp, .crm-resp, [id^=crm-resp]'}[k]
     const node=sel&&document.querySelector('#crm-body '+sel)
     if(node)node.scrollIntoView({behavior:'smooth',block:'center'})
     else if(k==='reply'){const info=$('view-cr').querySelector('.qextra details');if(info)info.open=true}
     else showToast('No attachments for this request.')
     return
   }
   if(a==='equipment')return CoreDesk.profile(k)
   if(a==='ticket'&&!isViewer()){$('qm').close();return showDetail(+k)}
   if(a==='related'){$('qm').close();return isLoad().then(()=>isOpen(+k))}
   if(a==='go')return N.go(k)
   if(a==='month'){weekly=false;offset=k==='0'?0:offset+Number(k);return render()}
   if(a==='week')weekly=true
   if(a==='week')week=+k?week+Number(k):0
   if(a==='log'&&opCanEnter())return evEdit()
   if(a==='issue')return isLoad().then(()=>isOpen(+k))
   if(a==='missing'){const x=inputs().find(i=>!i.value.trim());if(x)x.focus();else showToast('No empty editable readings.');return}
   if(a==='section')return $('dr-entry-pane').querySelectorAll('.dr-form-section')[+k]?.scrollIntoView({behavior:'smooth'})
   if(a==='step'&&isSupervisor()){
     if((mrDirty||anxDirty.size)&&!confirm('Leave unsaved monthly changes?'))return
     return mrGo(k)
   }
   if(a==='review'||a==='report'){
     if(isViewer())return
     const draft=a==='review',x=draft?drCollect():daily().find(r=>String(r.id)===k)
     if(!x)return
     const valid=draft&&validateDailyReportForm()
     return N.dialog(draft?'Review draft':x.report_no,(draft?line(valid.ok?'Ready for review':'Missing information',valid.message||'Check the entries before submitting.'):'')+line(x.date||x.report_date,x.system||x.system_worked||'')+(x.rows||x.items||[]).map(r=>line(r.sys,[r.act,r.st,r.kks].filter(Boolean).join(' · '))).join('')+[['Notes',x.notes||x.content],['Achievements',x.ach||x.achievements],['Issues',x.issues],['Plans',x.plans||x.next_plan]].filter(y=>y[1]).map(y=>line(...y)).join('')+(draft?line('Photos',drPendingPhotos.length+' selected'):''))
   }
   if(a==='docedit'&&canEditDocs())return CoreDesk.edit('documents',k)
   if(a==='reportedit'&&isSupervisor())return CoreDesk.edit('daily_reports',k)
   if(a==='files'){filePage+=Number(k);return render()}
   if(a==='layout')mode=mode==='grid'?'table':'grid'
   if(a==='cat')return library(k)
   if(['file','star'].includes(a)){
     const x=docs().find(r=>String(r.id)===k);if(!x)return
     if(a==='star'){const f=get('Starred');put('Starred',f.includes(x.id)?f.filter(id=>id!==x.id):[...f,x.id])}
     else{
       put('Recent',[x.id,...get('Recent').filter(id=>id!==x.id)].slice(0,20))
       if(/\.(docx|xlsx)$/i.test(x.file_name||''))return CoreOffice.preview(x)
       if(/^data:text\/plain;base64,/.test(x.file_data))return N.dialog(x.title,line(x.doc_no,x.revision)+'<pre>'+E(new TextDecoder().decode(Uint8Array.from(atob(x.file_data.split(',')[1]),s=>s.charCodeAt(0))))+'</pre>')
       if(/^data:application\/pdf;base64,/.test(x.file_data)){
         const raw=atob(x.file_data.split(',')[1])
         if(!raw.startsWith('%PDF-'))return showToast('Unreadable PDF.','error')
         const blob=URL.createObjectURL(new Blob([Uint8Array.from(raw,v=>v.charCodeAt(0))],{type:'application/pdf'}))
         N.dialog(x.title,'<iframe title="Local PDF preview" style="width:100%;height:68vh;border:none"></iframe><a download="document.pdf">Save PDF</a>')
         $('qm').querySelector('iframe').src=blob
         $('qm').querySelector('a').href=blob
         $('qm').addEventListener('close',()=>URL.revokeObjectURL(blob),{once:true})
         return
       }
       if($('qm').open)$('qm').close()
       return viewDoc(x.id)
     }
   }
   render()
 })
 const renderCr=crmDraw,renderList=crmDash
 crmDraw=function(){const r=renderCr.apply(this,arguments);schedule();return r}
 crmDash=function(){const r=renderList.apply(this,arguments);schedule();return r}
 const schedule=()=>{clearTimeout(timer);timer=setTimeout(render,100)}
 const watch=new MutationObserver(schedule)
 document.querySelectorAll('.view').forEach(x=>watch.observe(x,{attributes:true,attributeFilter:['class']}))
 for(const id of ['op-body','mr-body','dr-entry-pane'])watch.observe($(id),{childList:true,attributes:true,attributeFilter:['style']})
 window.addEventListener('core-sync',schedule)
 const mobile=new MutationObserver(changes=>{
   for(const c of changes)for(const n of c.addedNodes){
     if(n.nodeType!==1)continue
     for(const table of [...(n.matches('table')?[n]:[]),...n.querySelectorAll('table')]){
       if(!table.closest('.core-panel,.qbox,#register-body,#view-docs,#crm-body,.pl-card')||!table.tHead||table.tHead.rows.length!==1)continue
       const labels=Array.from(table.tHead.rows[0].cells,x=>x.innerText||x.textContent)
       if(labels.length<2||table.querySelector('td[colspan],td[rowspan]'))continue
       table.classList.add('qcards')
       table.querySelectorAll('tbody tr').forEach(tr=>Array.from(tr.cells).forEach((v,i)=>v.dataset.label=labels[i]||''))
     }
   }
 })
 mobile.observe($('main-app'),{subtree:true,childList:true})
 for(const id of ['photo-input','dr-photo-input']){
   const ref=$(id),camera=ref.cloneNode(false)
   camera.removeAttribute('id');camera.removeAttribute('multiple');camera.setAttribute('capture','environment');camera.hidden=true
   const btn=document.createElement('button');btn.type='button';btn.className='btn sm';btn.textContent='Use camera';btn.onclick=()=>camera.click()
   ref.closest('.photo-area')?.after(btn,camera)
 }
 function equipment(code=''){
   N.dialog('Equipment records','<input type="search" id="q-find" placeholder="Equipment, system or KKS" aria-label="Equipment, system or KKS"><div id="q-matches"></div>')
   const x=$('q-find'),area=$('q-matches');x.value=code
   const show=()=>{
     const q=R.norm(x.value),match=(...v)=>v.some(t=>R.norm(t).includes(q))
     const group=(name,items)=>items.length?'<h4>'+E(name)+' · '+items.length+'</h4>'+items.slice(0,20).join(''):''
     const list=(k)=>L.rows['qas2_'+k]?.filter(v=>!v.deleted_at)||[]
     area.innerHTML=group('Equipment',list('mr_equipment').filter(t=>match(t.code,t.name,t.kks)).map(t=>B('equipment:'+t.code,t.code+' · '+(t.name||t.system||''))))+
       group('Documents',docs().filter(t=>match(t.system_name,t.kks)).map(t=>B('file:'+t.id,t.doc_no+' · '+t.title+' · '+t.revision)))+
       (isViewer()?'':group('Punches',list('tickets').filter(t=>match(t.system_name,t.unit,t.kks)).map(t=>B('ticket:'+t.id,t.no+' · '+t.description))))+
       group('Major issues',list('issues').filter(t=>match(t.equipment,t.kks)).map(t=>B('related:'+t.id,t.title)))+
       group('Events',list('op_events').filter(t=>match(t.equipment)).map(t=>line(t.equipment+' · '+t.kind,R.dateOf(t.event_at))))+
       group('Running hours',list('op_hours').filter(t=>match(t.equip_code)).map(t=>line(t.equip_code+' · '+t.reading_date,t.hours+' h')))||
       'No matching records.'
   }
   x.oninput=show;show();x.focus()
 }
 window.CorePages={library,equipment,get category(){return category}}
})()
