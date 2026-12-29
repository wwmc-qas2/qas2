;(()=>{
'use strict'
if(SB_URL!=='https://offline.invalid')return
const S=CenterStore,E=x=>escapeHtml(String(x??'')),today=S.day
const panel=document.createElement('dialog')
panel.id='work-center'
panel.setAttribute('aria-label','Work Center')
document.body.append(panel)
const launcher=document.createElement('button')
launcher.className='tab nf-top';launcher.id='wc-open';launcher.dataset.sec='center'
launcher.textContent='Work Center'
document.querySelector('#tab-dash').after(launcher)
const $=selector=>panel.querySelector(selector)
const button=(text,act,value='',cls='')=>`<button type="button" class="${cls}" data-act="${act}" data-val="${E(value)}">${E(text)}</button>`
const opts=(arr,sel)=>arr.map(a=>`<option ${a===sel?'selected':''}>${E(a)}</option>`).join('')
const head=(name,controls='')=>`<div class="tools"><h2>${E(name)}</h2>${controls}</div>`
const flag=s=>`<span class="flag">${E(s)}</span>`
const blank=text=>`<div class="row">${E(text)}</div>`
let db,u,screen,detail,paused=false,source=[],period='Daily',date=today(),q='',filter='All',edited,editing=false
const signed=()=>u&&currentUser&&currentUser.id===u.id&&S.accounts.includes(currentUser.id)
const visible=r=>r.type==='Document'||u.enter
const rows=()=>db.rows.filter(visible)
const queue=()=>db.queues[u.id]||[]
const offline=()=>paused||navigator.onLine===false
const pages=()=>[...(u.admin?['Dashboard']:[]),'Alerts','Search',...(u.enter?['Maintenance','Handover']:[]),'Document',...(u.super?['Reports']:[]),...(u.admin?['Audit']:[]),'Sync']
const names={Document:'Documents',Alerts:'Notifications',Dashboard:'Executive dashboard',Audit:'Audit trail',Handover:'Shift handover',Sync:'Offline & sync'}
const label=p=>names[p]||p
const when=iso=>new Date(iso).toLocaleString('en-GB',{timeZone:'Asia/Riyadh'})
const overdue=r=>r.due&&r.due<today()&&!['Accepted','Closed','Approved'].includes(r.status)
const alertKey=r=>r.id+'@'+r.version+'-'+r.status+'-'+!!overdue(r)
const read=r=>db.read[u.id]?.includes(alertKey(r))
const alerts=()=>[...rows().filter(r=>r.type==='Maintenance'?r.status!=='Closed':r.type==='Handover'?r.status==='Submitted':r.status==='In review'),...source.filter(r=>['Issues','Punch','CR','Events'].includes(r.type)&&!['Closed','Resolved','CLOSED'].includes(r.status))]
const metric=(text,n,act,key)=>`<button class="tile" data-act="${act}" data-val="${E(key)}">${E(text)} ↗<b>${n}</b></button>`
const error=e=>{const b=$('[role=status]');if(b)b.textContent=e.message||String(e)}
const list=(items,alert=false)=>items.map(r=>`<div class="row"><div class="stretch"><span class="tag">${E(r.id)} · ${E(r.status)} ${alert&&!read(r)?' · NEW':''}</span><br><strong>${E(r.title)}</strong><p>${E([r.equipment,r.code,r.owner,r.recipient&&'to '+r.recipient,r.due?'Due '+r.due:r.date].filter(Boolean).join(' · '))}</p></div>${overdue(r)?flag('Overdue'):''}${alert?button(read(r)?'Mark unread':'Mark read','read',alertKey(r)):''}${r.tab==='ops'?button('Open','jump','ops').replace('<button','<button data-kind="'+E(r.type)+'"'):button('Open',r.tab?'jump':'open',r.tab||r.id)}</div>`).join('')||blank('No matching records.')
function sources(){
 if(typeof previewData==='undefined')return []
 const p=previewData
 const map=(items,type,tab)=> (items||[]).map((a,i)=>({
   type,tab,id:type+' '+(a.no||a.cr_no||a.id||i+1),title:a.subject||a.title||a.description||a.kind||a.name||type,
   equipment:a.equipment||a.system_name,status:a.status||'Recorded',due:a.due,version:1,
   date:(a.event_at||a.report_date||a.date_raised||a.date||'').slice(0,10),notes:[a.cause,a.notes,a.location,a.kks,a.file_name,a.filename,a.action,a.description].join(' ')
 }))
 return [...map(p.qas2_op_events,'Events','ops'),...map(p.qas2_issues,'Issues','ops'),...map(p.qas2_documents,'Library','docs'),...map(p.qas2_om_nodes,'Manuals','om'),...map(p.qas2_op_settings.find(x=>x.key==='crm_index')?.value,'CR','cr'),
 ...u.enter?[...map(p.qas2_tickets,'Punch','register'),...map(p.qas2_daily_reports,'Daily','dailyreport-register')]:[],
 ...u.super?map(p.qas2_mr_cr_cases,'Monthly','monthly'):[]]
}
function reports(state){
 if(!u.super)return
 const now=today()
 for(const p of ['Daily','Weekly','Monthly']){
   const [start]=S.span(now,p)
   for(const d of [S.add(start,-1),now]){
     const [a,b]=S.span(d,p),key=p+' '+a
     if(b<now&&state.archive[key])continue
     const within=v=>v>=a&&v<=b
     const activity=state.log.filter(l=>within(S.day(Date.parse(l.at))))
     const relevant=new Set(activity.map(l=>l.id))
     const data=[...state.rows,...source].filter(r=>within(r.date)||relevant.has(r.id))
     state.archive[key]={period:p,start:a,end:b,at:new Date().toISOString(),changes:activity.length,items:data.map(r=>[r.id,r.type,r.title,r.status,r.owner||'',r.due||'',r.result||r.notes||''])}
   }
 }
}
async function update(fn=()=>{}){
 if(!signed())throw Error('Training session ended')
 const who=u
 const result=await S.update(state=>{if(who!==u||!signed())throw Error('Session changed');fn(state);reports(state)})
 if(who!==u||!signed())return
 db=result
 launcher.textContent='Work Center · '+alerts().filter(r=>!read(r)).length
}
async function launch(target='',query=''){
 if(!currentUser||!S.accounts.includes(currentUser.id))return
 u=identity()
 source=sources();date=today();q=query;filter='All'
 panel.innerHTML='<div role="status">Loading training records…</div>'
 panel.showModal()
 try{await update(s=>{if(!offline()&&u.enter)S.sync(s,u)});go(pages().includes(target)?target:pages()[0])}catch(e){error(e);panel.append(Object.assign(document.createElement('button'),{textContent:'Close',onclick:()=>panel.close()}))}
}
launcher.onclick=()=>launch()
const shortcut=document.createElement('button')
shortcut.type='button'
shortcut.className='btn'
shortcut.textContent='Search all records and attachments ↗'
shortcut.onclick=()=>{const query=document.querySelector('#gs-q').value;gsClose();launch('Search',query)}
document.querySelector('#gs-bg .gs-m')?.prepend(shortcut)
function identity(){
 return {id:currentUser.id,admin:isAdmin(),super:isSupervisor(),enter:opCanEnter(),docs:canEditDocs()&&canUploadDocs()}
}
async function background(){
 if(!currentUser||!S.accounts.includes(currentUser.id))return
 if(panel.open)return
 u=identity();source=sources()
 try{await update(s=>{if(!offline()&&u.enter)S.sync(s,u)})}
 catch{if(!panel.open)launcher.textContent='Work Center'}
}
new MutationObserver(()=>{if(!currentUser&&panel.open)panel.close();else background().catch(()=>{})}).observe(document.querySelector('#topbar-username'),{childList:true})
setInterval(()=>background().catch(()=>{}),60000)

function go(p,id){
 if(!signed()||!pages().includes(p))return
 screen=p;detail=id;editing=false;edited=null
 render()
}
function render(){
 if(!signed()||!pages().includes(screen))return panel.close()
 const unread=alerts().filter(r=>!read(r)).length
 panel.innerHTML=`<header><div style="flex:1"><strong>CORE / Work Center</strong><br><small>Training · ${E(u.id)} · Local data only</small></div>${button((offline()?'Offline':'Local')+' · '+queue().length,'page','Sync')}${button('Close ×','exit')}</header>
 <nav aria-label="Work Center sections">${pages().map(p=>`<button aria-current="${p===screen}" data-act="page" data-val="${p}">${E(label(p))}${p==='Alerts'?' ('+unread+')':''}</button>`).join('')}</nav><div role="status"></div><article></article>`
 const body=$('article')
 if(detail){const r=rows().find(x=>x.id===detail);if(r){body.innerHTML=record(r);return}}
 const items=rows().filter(r=>r.type===screen)
 if(S.types.includes(screen)){
   const add=screen==='Document'?u.docs:u.enter
   body.innerHTML=head(label(screen),add?button('＋ New '+screen.toLowerCase(),'new','','primary'):'')+list(items)
 }else if(screen==='Dashboard'){
   const open=rows().filter(r=>r.type==='Maintenance'&&r.status!=='Closed')
   body.innerHTML=head('Executive dashboard',button('Plant overview ↗','jump','dashboard')+button('Refresh','refresh'))+
   `<p>Qassim 2 · ${today()} · Riyadh time · Training records</p><div class="grid">`+
   ['PM','CM'].map(k=>metric('Open '+k,open.filter(r=>r.kind===k).length,'find',k)).join('')+
   metric('Past due',alerts().filter(overdue).length,'late','')+
   metric('Awaiting handover',itemsFor('Handover','Submitted'),'page','Handover')+
   metric('Document reviews',itemsFor('Document','In review'),'page','Document')+
   [...new Set(source.map(r=>r.type))].map(k=>metric(k+' records',source.filter(r=>r.type===k).length,'category',k)).join('')+
   '</div>'+head('Needs attention',button('All notifications','page','Alerts'))+list(alerts().sort((a,b)=>Number(!!overdue(b))-Number(!!overdue(a))).slice(0,6))
 }else if(screen==='Alerts')body.innerHTML=head('Notifications',button('Mark all read','all'))+list(alerts(),true)
 else if(screen==='Search'){
   body.innerHTML=head('Search all accessible records')+`<div class="tools"><input class="stretch" type="search" placeholder="KKS, title, filename or text" aria-label="Search records" id="wc-query" value="${E(q)}"><select aria-label="Category" id="wc-type">${opts(['All','Overdue',...(u.enter?['Open PM','Open CM']:[]),...new Set([...rows(),...source].map(r=>r.type))],filter)}</select></div><p>Includes file names, revision notes and text from TXT, CSV, JSON and Markdown attachments.</p><section></section>`
   $('#wc-query').oninput=e=>{q=e.target.value;search()}
   $('#wc-type').onchange=e=>{filter=e.target.value;search()}
   search()
 }else if(screen==='Audit'){
   body.innerHTML=head('Audit trail',button('CORE activity log ↗','jump','users'))+
   '<p>Local work history · Riyadh time</p><input id="wc-log" type="search" placeholder="Account, action or record"><section></section>'
   $('#wc-log').oninput=log;log()
 }else if(screen==='Reports')report()
 else if(screen==='Sync'){
   body.innerHTML=head('Offline & sync',button(paused?'Resume':'Pause sync','pause'),)+
   `<p>${offline()?'Offline. New work stays in your queue.':'Connected to the local training store.'} Data stays in this browser. No station connection.</p><p>Pending changes · ${queue().length}</p>`+
   button('Sync now','flush')+queue().map(o=>`<div class="row"><div class="stretch"><b>${E(o.action+' '+(o.id||o.data.title))}</b><p>${E(o.error||'Pending')}</p><details><summary>Pending values</summary>${E(JSON.stringify({...o.data,file:o.data.file?.name}))}</details></div>${o.id?button('View current','open',o.id):''}${o.error&&o.id?button('Compare','compare',o.key):''}${button('Discard','discard',o.key)}</div>`).join('')
 }
 function itemsFor(type,status){return rows().filter(r=>r.type===type&&r.status===status).length}
}
function search(){
 const tokens=q.toLowerCase().trim().split(/\s+/)
 const hits=[...rows(),...source].filter(r=>{
   if(filter==='Open PM'||filter==='Open CM')return r.kind===filter.slice(5)&&r.status!=='Closed'
   if(filter==='Overdue'?!overdue(r):filter!=='All'&&filter!==r.type)return false
   const text=[...Object.values(r),...(r.revisions||[]).flatMap(v=>[v.name,v.text,v.note,v.feedback])].join(' ').toLowerCase()
   return tokens.every(t=>text.includes(t))
 })
 $('article section').innerHTML='<p>'+hits.length+' results</p>'+list(hits)
}
function log(){
 const keyword=$('#wc-log').value.toLowerCase()
 $('article section').innerHTML=db.log.filter(l=>JSON.stringify(l).toLowerCase().includes(keyword)).map(l=>{
   const changes=Object.keys(l.after).filter(k=>JSON.stringify(l.after[k])!==JSON.stringify(l.before[k]))
   return `<details><summary>${E(l.id+' · '+l.action+' · '+l.by)} <small>${when(l.at)}</small></summary>${changes.map(k=>'<p>'+E(k)+': '+E(l.before[k]??'—')+' → '+E(l.after[k])+'</p>').join('')}${E(l.note)}</details>`
 }).join('')||blank('No changes recorded.')
}
function record(r){
 let actions=''
 const act=a=>button(a,'action',a,'primary')
 if(S.writable(r,u)&&r.status!=='Closed')actions+=button(r.type==='Document'?'New revision':'Edit','edit')
 if(r.type==='Maintenance'&&u.enter){
   if(r.status==='Open')actions+=act('Start')
   if(r.status==='In progress')actions+=act('Close')
 }
 if(r.type==='Handover'){
   if(r.owner===u.id&&r.status==='Draft')actions+=act('Submit')
   if(r.recipient===u.id&&r.status==='Submitted')actions+=act('Accept')
 }
 if(r.type==='Document'&&u.docs){
   if(r.status==='Draft')actions+=act('Review')
   if(r.status==='In review'&&r.owner!==u.id)actions+=act('Approve')+act('Return')
 }
 return head(r.id,button('Back','page',screen)+actions)+list([r]).replace(button('Open','open',r.id),'')+
 `<div class="row"><div class="stretch"><span class="tag">Notes · v${r.version}</span><p class="note">${E(r.notes)}</p>
 ${['shift','submitted','acceptedBy','accepted','interval','closed','result','previous','next'].filter(k=>r[k]).map(k=>'<p>'+E(k)+' · '+E(['submitted','accepted'].includes(k)?when(r[k]):r[k])+(k==='interval'?' days':'')+'</p>').join('')}</div></div>`+
 (r.carry?head('Carried work orders')+list(rows().filter(x=>r.carry.includes(x.id))):'')+
 (r.revisions||[]).slice().reverse().map(v=>`<div class="row"><div class="stretch"><b>Rev ${v.rev} · ${E(v.name)}</b><p>${E(v.by+' · '+v.date+' · '+(v.state||'Draft'))}</p><p>${E(v.note)}</p><p>${E([v.reviewer,v.feedback].filter(Boolean).join(' · '))}</p></div>${button('Download','file',v.rev)}</div>`).join('')
}
function form(r={}){
 editing=true;edited=r
 const input=(key,title,type='text',value=r[key]||'',extra='')=>`<label>${title}<input required name="${key}" type="${type}" maxlength="140" value="${E(value)}" ${extra}></label>`
 const select=(key,title,values)=>`<label>${title}<select name="${key}">${opts(values,r[key]||u.id)}</select></label>`
 let fields=''
 if(screen==='Maintenance'){
   fields=select('kind','Type',r.id?[r.kind]:['PM','CM'])+input('equipment','Equipment / KKS')+input('due','Due date','date',r.due||today())+
   select('owner','Assigned to',S.accounts.slice(0,3))+input('interval','Repeat PM every (days, 0 = once)','number',r.interval||0,'min="0" max="3650"')
 }else if(screen==='Handover')fields=input('date','Shift date','date',r.date||today())+select('shift','Shift',['Day','Night'])+select('recipient','Incoming account',S.accounts.slice(0,3).filter(x=>x!==u.id))
 else fields=input('code','Document number','text',r.code||'',r.id?'readonly':'')+'<label>Training file · up to 5 MB<input type="file" name="attachment" required></label>'
 $('article').innerHTML=head((r.id?'Update ':'New ')+screen.toLowerCase(),button('Cancel','page',screen))+
 `<form><div class="grid">${input('title','Title')}${fields}</div><label>${screen==='Document'?'Revision description':screen==='Handover'?'Plant status, outstanding items and follow-up':'Scope and observations'}<textarea maxlength="4000" name="notes" required>${screen==='Document'?'':E(r.notes)}</textarea></label>
 <p>${screen==='Handover'?'Open work orders will be included. Save the draft before submitting.':'Use synthetic data only.'}</p><button class="primary" type="submit">${offline()?'Queue locally':'Save'}</button></form>`
 if(screen==='Maintenance'){
   const kind=$('[name=kind]'),n=$('[name=interval]')
   kind.onchange=()=>{n.disabled=kind.value==='CM';n.parentElement.hidden=n.disabled}
   kind.onchange()
 }
 $('form').onsubmit=async e=>{
   e.preventDefault()
   const f=e.currentTarget,submit=f.querySelector('[type=submit]')
   submit.disabled=true
   try{
     const data=Object.fromEntries(new FormData(f));data.type=screen
     const file=data.attachment;delete data.attachment
     if(file){
       if(!file.size||file.size>5*1024*1024)throw Error('Select a nonempty file up to 5 MB')
       data.file={name:file.name,blob:file,text:/\.(txt|csv|json|md)$/i.test(file.name)?await file.text():''}
     }
     if(!f.isConnected)return
     await save(r.id?'Edit':'Create',edited,data)
   }catch(err){error(err)}finally{submit.disabled=false}
 }
}
async function save(action,r,data){
 const op={key:crypto.randomUUID(),action,id:r.id,base:r.version,data}
 const pending=offline()
 await update(state=>{
   if(!pending)return S.apply(state,op,u)
   const queue=state.queues[u.id]??=[]
   if(op.id&&queue.some(x=>x.id===op.id))throw Error('This record already has a pending change.')
   S.apply({...state,rows:structuredClone(state.rows),log:[]},op,u)
   queue.push(op)
 })
 if(pending)go('Sync')
 else go(screen,r.id||db.log[0].id)
}
function download(blob,name){
 const a=document.createElement('a')
 a.href=URL.createObjectURL(blob);a.download=name;a.click()
 setTimeout(()=>URL.revokeObjectURL(a.href),30000)
}
function report(){
 const [a,b]=S.span(date,period)
 const item=db.archive[period+' '+a]
 const keys=Object.keys(db.archive).filter(k=>k.startsWith(period+' ')).sort().reverse()
 $('article').innerHTML=head('Automatic reports',button('Refresh','refresh')+(item?button('Download CSV','csv','','primary'):''))+
 `<div class="tools"><select aria-label="Period" id="wc-period">${opts(['Daily','Weekly','Monthly'],period)}</select><select aria-label="Report date" id="wc-date">${opts(keys.map(k=>k.split(' ')[1]),a)}</select></div>
 <p>Riyadh · ${a} to ${b} · Sunday week start. Generated on use and after changes. Includes records dated or updated in this period.</p>`+
 (item?`<p>Generated ${when(item.at)} · ${item.changes} changes · ${item.items.length} records</p>`+item.items.map(t=>`<div class="row"><div class="stretch"><span class="tag">${E(t[0])} · ${E(t[3])}</span><br><b>${E(t[2])}</b><p>${E(t.slice(4).filter(Boolean).join(' · '))}</p></div></div>`).join(''):blank('No archived report.'))
 $('#wc-period').onchange=e=>{period=e.target.value;date=today();report()}
 $('#wc-date').onchange=e=>{date=e.target.value;report()}
}
function exportReport(){
 const r=db.archive[period+' '+S.span(date,period)[0]]
 const cell=v=>'"'+String(v).replace(/^([\s]*[=+@-])/,"'$1").replaceAll('"','""')+'"'
 const text=[['CORE Training',r.period,r.start,r.end],['ID','Type','Title','Status','Owner','Due','Notes'],...r.items].map(line=>line.map(cell).join(',')).join('\r\n')
 download(new Blob(['\ufeff'+text],{type:'text/csv;charset=utf-8'}),'CORE-'+period+'-'+r.start+'.csv')
}
async function flush(){
 if(offline())throw Error('Resume sync and reconnect first.')
 await update(s=>S.sync(s,u))
 if(!editing)render()
}
panel.onclick=async e=>{
 const btn=e.target.closest('[data-act]')
 if(!btn||!signed())return
 const {act,val}=btn.dataset
 const r=rows().find(x=>x.id===detail)
 btn.disabled=true
 try{
   if(act==='exit')return panel.close()
   if(act==='page'){q='';filter='All';return go(val)}
   if(act==='open'){const x=rows().find(t=>t.id===val);if(x)return go(x.type,val)}
   if(act==='jump'){
     panel.close()
     if(val==='ops'&&btn.dataset.kind){switchTab('ops');opGo(btn.dataset.kind==='Issues'?'issues':'events');return}
     return switchTab(val)
   }
   if(act==='find'||act==='late'||act==='category'){
     filter=act==='late'?'Overdue':act==='category'?val:'Open '+val;q=''
     return go('Search')
   }
   if(act==='new')return form()
   if(act==='edit'&&r)return form(r)
   if(act==='action'&&r){
     const note=['Close','Return'].includes(val)?prompt(val==='Close'?'Completion details':'Reason for return'):''
     if(note===null)return
     return await save(val,r,{note})
   }
   if(act==='file'){
     const v=r.revisions[Number(val)-1]
     return download(v.blob||new Blob([v.text],{type:'text/plain'}),v.name)
   }
   if(act==='csv'&&u.super)return exportReport()
   if(act==='read'||act==='all'){
     const keys=alerts().map(alertKey)
     await update(s=>{
       const seen=new Set(s.read[u.id]||[])
       if(act==='all')keys.forEach(k=>seen.add(k))
       else if(seen.has(val))seen.delete(val);else seen.add(val)
       s.read[u.id]=[...seen]
     })
   }
   if(act==='pause'){paused=!paused;if(!offline())return await flush()}
   if(act==='flush')return await flush()
   if(act==='compare'){
     const item=queue().find(o=>o.key===val),latest=rows().find(x=>x.id===item.id)
     if(!latest)throw Error('Original record unavailable')
     const fields=Object.keys(item.data).filter(k=>k!=='file')
     $('article').innerHTML=head('Review conflict',button('Back','page','Sync'))+
       '<p>Current version '+latest.version+' · Your change was based on version '+item.base+'.</p>'+
       fields.map(k=>'<div class="row"><div><b>'+E(k)+'</b><p>Current · '+E(latest[k])+'</p><p>Pending · '+E(item.data[k])+'</p></div></div>').join('')+
       (item.data.file?button('Download pending file','recover',val):'')+button('View current','open',latest.id)
     return
   }
   if(act==='recover'){
     const f=queue().find(o=>o.key===val)?.data.file
     if(f)download(f.blob,f.name)
     return
   }
   if(act==='discard'&&confirm('Discard this pending change?'))await update(s=>s.queues[u.id]=(s.queues[u.id]||[]).filter(item=>item.key!==val))
   if(act==='refresh'){source=sources();await update()}
   render()
 }catch(err){error(err)}finally{btn.disabled=false}
}
window.addEventListener('online',()=>{if(!panel.open)background().catch(()=>{});else if(signed()&&!paused)flush().catch(error)})
window.addEventListener('offline',()=>{if(panel.open&&!editing)render()})
panel.onclose=()=>{panel.replaceChildren();editing=false;db=null;u=null;source=[]}
})()
