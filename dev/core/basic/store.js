// Synthetic records only. No live adapter or credentials are accepted.
const CoreLocal=(()=>{
 if(SB_URL!=='https://offline.invalid'||typeof previewData==='undefined')throw Error('Use an isolated training build')
 const R=CoreRules,t=R.day(),y=R.add(t,-1),stamp=()=>new Date().toISOString()
 const storeKey='core.basic.qa.v2',rawFetch=window.fetch
 const writable=new Set('tickets photos ticket_updates daily_reports documents counters op_hours op_meter_readings op_events op_changeovers op_settings mr_ops_daily mr_monthly issues issue_updates'.split(' ').map(k=>'qas2_'+k))
 const seeds=structuredClone(previewData)
 delete seeds.qas2_users
 Object.assign(seeds.qas2_documents[0],{doc_no:'QA-01',kks:'00PGC01AP001',revision:'Rev.1',category:'Checklist',upload_date:t,file_data:'data:text/plain;base64,UUFTMg=='})
 seeds.qas2_documents.push({...seeds.qas2_documents[0],revision:'Rev.0',id:2,upload_date:y})
 Object.assign(seeds.qas2_daily_reports[0],{report_no:'DAR-QA-01',prepared_by:'Training',system_worked:'GT11',content:'Inspection recorded',items:[{sys:'GT11',act:'Inspection recorded',st:'Completed'}]})
 Object.assign(seeds.qas2_tickets[0],{id:101,unit:'GT11',area:'Cooling',responsible:'Demo team',date:y,deadline:y,kks:'00PGC01AP001',created_at:y+'T08:00:00+03:00'})
 Object.assign(seeds.qas2_issues[0],{created_at:R.add(t,-9)+'T08:00:00+03:00',equipment:['GT13'],title:'Training issue · feedback pending'})
 seeds.qas2_mr_equipment=['GT11','GT12','GT13'].map((code,i)=>({code,name:code,active:true,in_report:true,sort_order:i}))
 seeds.qas2_op_events.push({id:2,equipment:'GT11',kind:'Start-up',event_at:y+'T00:00:00+03:00'},{id:3,equipment:'GT11',kind:'Trip',event_at:y+'T06:00:00+03:00',back_at:y+'T08:00:00+03:00',cause:'Training only'})
 seeds.qas2_op_hours=[{equip_code:'GT11',reading_date:R.add(y,-1),hours:100},{equip_code:'GT11',reading_date:y,hours:122}]
 seeds.qas2_op_meter_readings.push(...seeds.qas2_op_meter_readings.map(r=>({...r,reading_date:y,value:Math.round(r.value*.94*100)/100})))
 seeds.qas2_op_cogroups=[{grp:'QA',name:'Training pair',members:['GT11','GT12'],active:true,weekday:new Date(y+'T12:00:00Z').getUTCDay(),interval_days:7}]
 seeds.qas2_op_changeovers=[{id:1,grp:'QA',done_date:R.add(y,-7),done_at:R.add(y,-7)+'T08:00:00+03:00',new_duty:['GT11']}]
 seeds.qas2_tickets.push({...seeds.qas2_tickets[0],id:102,unit:'GT12',area:'Turbine hall',no:'TEST-002',system_name:'GT12',description:'Training example · target date pending',kks:'GT12',deadline:null})
 const issue=seeds.qas2_op_settings[0].value[0]
 issue.due=y;issue.system='GT11';issue.kks='00PGC01AP001'
 seeds.qas2_op_settings.push({key:'crm:demo',value:{...crmNewDoc('Q2'),...issue,f:{...crmNewDoc('Q2').f,subject:issue.subject,due:y,kks:issue.kks,system:issue.system},log:[{at:y+'T09:00:00+03:00',what:'Submitted to EPC',by:'Training'}]}})
 const select=(rows,q)=>{
   let a=rows.slice()
   for(const [k,f] of q){
     if(['select','order','offset','limit','on_conflict'].includes(k))continue
     const i=f.indexOf('.'),op=f.slice(0,i),v=f.slice(i+1)
     a=a.filter(x=>{
       const s=String(x[k]??'')
       switch(op){
         case 'eq':return s===v
         case 'neq':return s!==v
         case 'gte':return s>=v
         case 'lte':return s<=v
         case 'lt':return s<v
         case 'gt':return s>v
         case 'is':return v==='null'?x[k]==null:s===v
         case 'like':return s.startsWith(v.replace(/\*$/,''))
         case 'in':return v.slice(1,-1).split(',').includes(s)
         case 'not':return v.startsWith('in.')&&!v.slice(4,-1).split(',').includes(s)
         default:return false
       }
     })
   }
   for(const sort of (q.get('order')||'').split(',').reverse()){
     const [k,dir]=sort.split('.')
     if(k)a.sort((x,y)=>String(x[k]??'').localeCompare(String(y[k]??''),'en',{numeric:true})*(dir==='desc'?-1:1))
   }
   return a
 }
 let state,session='',reads=new Map(),writes=new Map(),lastRead='',ready=false
 const key=()=>storeKey+'.'+session
 const hash=async text=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text))),n=>n.toString(16).padStart(2,'0')).join('')
 const pack=async rows=>{const data=JSON.stringify(rows);return {at:stamp(),data,digest:await hash(data)}}
 const unpack=async p=>{if(!p||await hash(p.data)!==p.digest)throw Error('Backup integrity check failed.');return JSON.parse(p.data)}
 async function init(){
   if(ready&&session===previewUser.username)return
   paused=false;session=previewUser.username
   state=JSON.parse(localStorage.getItem(key())||'null')||{tables:structuredClone(seeds),version:0}
   ready=true;lastRead=stamp();sync()
   await backup(false).catch(()=>{ready=false;throw Error("Backup not available. Check browser storage.")})
 }
 async function backup(force){
   const k=key()+'.backup',atVersion=state.version,atSession=session
   const p=JSON.parse(localStorage.getItem(k)||'null')
   if(!force&&p&&R.dateOf(p.at)===R.day())return p
   const snap=await pack(state.tables)
   const liveVersion=JSON.parse(localStorage.getItem(key())||'null')?.version||0
   if(atSession!==session||atVersion!==state.version||liveVersion!==atVersion)throw Error('Reload to back up the latest records.')
   localStorage.setItem(k,JSON.stringify(snap))
   return snap
 }
 async function verify(){
   const p=JSON.parse(localStorage.getItem(key()+'.backup')||'null')
   const restored=await unpack(p)
   let files=0
   function walk(v){
     if(typeof v==='string'&&v.startsWith('data:')){
       const [a,b]=v.split(',',2)
       if(!a.endsWith(';base64')||!b||!atob(b).length)throw Error('Unreadable attachment')
       files++
     }else if(v&&typeof v==='object')Object.values(v).forEach(walk)
   }
   walk(restored)
   if(JSON.stringify(restored)!==p.data)throw Error('Restore mismatch')
   return {at:p.at,files,tables:Object.keys(restored).length,rows:Object.values(restored).reduce((n,v)=>n+v.length,0)}
 }

 let failure='',pending=0,paused=false
 function sync(){
   if(!state||!currentUser||currentUser.username!==session)return
   try{pending=CoreJournal.sync(localStorage,key(),state,navigator.onLine&&!paused);failure=''}
   catch(e){failure=e.message;pending=null}
   window.dispatchEvent(new Event('core-sync'))
 }
 window.addEventListener('online',sync)
 window.addEventListener('offline',sync)
 function commit(draft){
   draft.version++;draft.saved=stamp()
   localStorage.setItem(key(),JSON.stringify(draft))
   state=draft;reads.clear();sync()
   window.dispatchEvent(new Event('core-saved'))
 }
 async function restore(keyId){
   const account=session
   const run=()=>{
     if(!isAdmin()||session!==account||currentUser.username!==session)throw Error('Unavailable.')
     if(JSON.parse(localStorage.getItem(key())||'null')?.version!==state.version)throw Error('Reload before restoring.')
     const draft=structuredClone(state)
     CoreJournal.restore(draft,keyId,session)
     commit(draft)
   }
   return navigator.locks?navigator.locks.request(key(),run):run()
 }
 const editable={
   tickets:['description','action','priority','category','deadline','responsible','kks','system_name'],
   daily_reports:['achievements','issues','next_plan'],
   documents:['title','system_name','category']
 }
 function allow(t){return !!currentUser&&session===currentUser.username&&Object.hasOwn(editable,t)&&(t==='documents'?canEditDocs():t==='tickets'?canManageTickets():isSupervisor())}
 const project=(t,row)=>Object.fromEntries(editable[t].map(k=>[k,row[k]??null]))
 async function updateRecords(changes){
   const expected=session
   const apply=()=>{
     if(!currentUser||currentUser.username!==session||expected!==session||!changes?.length)throw Error('Unavailable.')
     if((JSON.parse(localStorage.getItem(key())||'null')?.version||0)!==state.version)throw Error('Another tab saved first. Reload to compare changes.')
     const draft=structuredClone(state)
     for(const {type,id,from,to} of changes){
       if(!allow(type))throw Error('Read only.')
       const table='qas2_'+type,row=draft.tables[table]?.find(r=>r.id===id&&!r.deleted_at)
       if(!row||JSON.stringify(project(type,row))!==JSON.stringify(from))throw Error('The record changed. No changes saved. Compare your draft with the latest version.')
       const before={...row}
       for(const [k,v] of Object.entries(to)){
         if(!editable[type].includes(k)||v!=null&&typeof v!=='string')throw Error('Invalid field.')
         if(v===from[k])continue
         if(k==='priority'&&!['A','B','C'].includes(v))throw Error('Select a priority.')
         if(k==='deadline'&&v&&(!/^\d{4}-\d\d-\d\d$/.test(v)||!Number.isFinite(Date.parse(v))||R.dateOf(v)!==v||v<(row.date||row.date_raised||'').slice(0,10)))throw Error('Check the target date against the raised date.')
         if(['title','description'].includes(k)&&!v?.trim())throw Error('Title or description cannot be blank.')
         if(typeof v==='string'&&/[<>]/.test(v))throw Error('Use plain text without angle brackets in the training editor.')
         row[k]=v
       }
       if(type==='tickets'&&draft.tables[table].some(x=>x!==row&&R.duplicate(row,x)))throw Error('Duplicate open punch. Review the register.')
       CoreJournal.record(draft,table,before,row,session)
     }
     commit(draft)
   }
   return navigator.locks?navigator.locks.request(key(),apply):apply()
 }
 function modify(table,method,q,body){
   const setup=['qas2_mr_equipment','qas2_op_cogroups','qas2_op_meters'].includes(table)
   // Only mirror a saved training CR. No free-standing register writes.
   const mirror=table==='qas2_mr_cr_cases'&&['POST','PATCH'].includes(method)&&body?.cr_no&&
     state.tables.qas2_op_settings.some(r=>r.key?.startsWith('crm:')&&r.value?.no===body.cr_no&&
       ({'With EPC':'Issued','EPC Response Received':'Under review','Closed':'Closed'})[r.value.status]===body.status)&&
     (method==='POST'||state.tables.qas2_mr_cr_cases.some(r=>String(r.id)===q.get('id')?.slice(3)&&r.cr_no===body.cr_no))
   if(!(setup?opCanSetup():writable.has(table)||mirror)||!opCanEnter())throw Error('Read-only in training.')
   if(table==='qas2_documents'&&!canEditDocs()||table==='qas2_mr_monthly'&&!isSupervisor())throw Error('Not available for this account.')
   if(method==='DELETE'&&!isAdmin())throw Error('Deletion disabled in this training account.')
   if((JSON.parse(localStorage.getItem(key())||'null')?.version||0)!==state.version)throw Error('A different tab saved changes. Reload before editing.')
   const draft={...state,tables:{...state.tables},audit:[...(state.audit||[])],bin:[...(state.bin||[])]}
   const rows=draft.tables[table]=structuredClone(state.tables[table]||[])
   let result=[]
   if(method==='POST'){
     const fields=q.get('on_conflict')?.split(',')
     for(const row of Array.isArray(body)?body:[body]){
       let existing=fields&&rows.find(x=>fields.every(k=>x[k]===row[k]&&row[k]!=null))
       if(['qas2_tickets','qas2_daily_reports'].includes(table)&&rows.some(x=>R.duplicate(row,x)||(row.no&&row.no===x.no)||(row.report_no&&row.report_no===x.report_no)))throw Error('An identical entry already exists. Check the register.')
       if(table==='qas2_documents'&&row.doc_no&&rows.some(x=>R.norm(x.doc_no)===R.norm(row.doc_no)&&R.revision(x.revision)===R.revision(row.revision)))throw Error('Document revision already registered.')
       const before=existing&&structuredClone(existing)
       if(!existing){
         existing={id:rows.concat(draft.bin.filter(x=>x.table===table)).reduce((n,x)=>Math.max(n,+x.id||0),0)+1,created_at:stamp()}
         rows.push(existing)
       }
       if(table==='qas2_op_changeovers'&&!row.new_duty){
         const group=opGroups.find(g=>g.grp===row.grp)
         if(group)row.new_duty=[...new Set([...opDuty(group).filter(k=>!row.stopped?.includes(k)),...row.started||[]])]
       }
       Object.assign(existing,row);result.push(existing);CoreJournal.record(draft,table,before,existing,session)
     }
   }else if(method==='PATCH'||method==='DELETE'){
     result=select(rows,q)
     if(result.length!==1||![...q].some(([k,v])=>k!=='select'&&v.startsWith('eq.')))throw Error('Select one record to change.')
     const before=structuredClone(result[0])
     if(method==='PATCH')Object.assign(result[0],body)
     else rows.splice(rows.indexOf(result[0]),1)
     CoreJournal.record(draft,table,before,method==='DELETE'?null:result[0],session)
   }else throw Error('Unsupported operation')
   commit(draft)
   return result
 }
 window.fetch=async(input,opt={})=>{
   const url=new URL(String(input),location.href),table=url.pathname.split('/').pop(),method=opt.method||'GET'
   if(url.hostname!=='offline.invalid'||!url.pathname.startsWith('/rest/v1/')||!testAccess||opt.headers?.Authorization!=='Bearer '+testAccess||['qas2_users','core_current_profile'].includes(table))return rawFetch(input,opt)
   try{
     await init()
     if(!table)return Response.json({definitions:Object.fromEntries(Object.keys(state.tables).map(k=>[k,{properties:{id:{}}}]))})
     if(method==='GET'){
       const all=select(state.tables[table]||[],url.searchParams),off=+(url.searchParams.get('offset')||0),limit=+(url.searchParams.get('limit')||all.length)
       lastRead=stamp()
       return Response.json(all.slice(off,off+limit),{headers:{'Content-Range':'*/'+all.length}})
     }
     if(table==='qas2_audit_log')return Response.json([])
     const save=()=>modify(table,method,url.searchParams,JSON.parse(opt.body||'null'))
     return Response.json(navigator.locks?await navigator.locks.request(key(),save):save())
   }catch(e){window.dispatchEvent(new Event('core-failure'));return new Response(e.name==='QuotaExceededError'?'Local storage is full. Keep your draft and export a backup.':e.message,{status:409})}
 }
 const api=sbFetch
 sbFetch=async function(path,method='GET',body=null){
   if(method==='DELETE'&&!confirm('Move this training record to the recycle bin?'))throw Error('Deletion cancelled.')
   const map=method==='GET'?reads:writes
   const id=JSON.stringify([currentUser?.id,path,method,body])
   if(map.has(id))return structuredClone(await map.get(id))
   const task=api(path,method,body)
   map.set(id,task)
   try{return await task}finally{if(map.get(id)===task)map.delete(id)}
 }
 return {updateRecords,allow,project,editable,versions(type,id){return allow(type)?(state.versions||[]).filter(v=>v.table==="qas2_"+type&&v.id===id):[]},restore,sync,pause(v){paused=v;sync()},get health(){return {failure,pending,paused,version:state.version,bytes:new Blob([localStorage.getItem(key())||'']).size}},get audit(){return isAdmin()?state.audit||[]:[]},get bin(){return isAdmin()?state.bin||[]:[]},init,backup,verify,pack,unpack,select,get rows(){return state?.tables||seeds},get last(){return state?.saved||lastRead},get saved(){return state?.saved},get session(){return session}}
})()
