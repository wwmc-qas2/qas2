// Local development store. Committed records and pending operations are separate.
// One IndexedDB transaction serializes changes across tabs on the same origin.
const CenterStore=(()=>{
 const day=(time=Date.now())=>new Date(time+10800000).toISOString().slice(0,10)
 const add=(d,n)=>new Date(Date.parse(d+'T12:00Z')+86400000*n).toISOString().slice(0,10)
 const types=['Maintenance','Handover','Document']
 const accounts=['demo01','demo02','demo03','demo04']
 const initial=()=>({
   rows:[
    {id:'PM-101',type:'Maintenance',title:'Review pump inspection record',equipment:'ACW-P01',kind:'PM',due:add(day(),-1),owner:'demo02',status:'Open',interval:30,notes:'Check the sample inspection sheet.',version:1,date:day()},
    {id:'CM-102',type:'Maintenance',title:'Follow up meter indication',equipment:'GT11',kind:'CM',due:day(),owner:'demo03',status:'In progress',interval:0,notes:'Linked observation TEST-001',version:1,date:day()},
    {id:'DOC-101',type:'Document',title:'Shift checklist',code:'Q2-CHK-01',status:'Draft',owner:'demo01',date:day(),version:1,notes:'Training copy',revisions:[{rev:1,by:'demo01',date:day(),name:'checklist.txt',text:'Confirm outstanding punch items and record open defects.',note:'First issue'}]},
    {id:'SH-101',type:'Handover',title:'Day shift handover',shift:'Day',owner:'demo01',recipient:'demo02',status:'Submitted',date:day(),version:1,notes:'Review GT13 event and open work orders.',carry:['PM-101','CM-102']}
   ],log:[],read:{},queues:{},serial:102,archive:{}
 })
 function span(d,period){
   if(period==='Weekly'){const a=add(d,-new Date(d+'T12:00Z').getUTCDay());return [a,add(a,6)]}
   if(period==='Monthly'){const a=d.slice(0,7)+'-01';return [a,add(add(a,32).slice(0,7)+'-01',-1)]}
   return [d,d]
 }
 const summary=r=>Object.fromEntries(Object.entries(r||{}).filter(([k])=>k!=='revisions').concat(r?.revisions?[['revision',r.revisions.length],['filename',r.revisions.at(-1).name]]:[]))
 const writable=(r,u)=>r.type==='Document'?u.docs:r.type==='Handover'?u.enter&&r.owner===u.id&&r.status==='Draft':u.enter
 function apply(db,op,u){
   const {action,id,base,data={}}=op
   const r=db.rows.find(x=>x.id===id)
   if(!u.enter||!accounts.includes(u.id))throw Error('Read only')
   if(id&&(!r||r.version!==base))throw Error('Record changed. Review the latest version before saving again.')
   const before=summary(r)
   let x=r
   const stamp=new Date().toISOString()
   const change=(a,b)=>{if(!r||r.type!==a||!b.includes(r.status))throw Error('Invalid change')}
   if(action==='Create'){
     if(id||!types.includes(data.type)||!data.title?.trim())throw Error('Provide a title')
     const type=data.type
     if(type==='Document'&&!u.docs)throw Error('Document access required')
     const prefix=type==='Maintenance'?data.kind:type==='Document'?'DOC':'SH'
     x={type,id:prefix+'-'+(++db.serial),version:0,owner:u.id,status:'Draft',date:day()}
     db.rows.unshift(x)
   }
   if(action==='Create'||action==='Edit'){
     if(!x||!writable(x,u)||!data.title?.trim())throw Error('Editing unavailable')
     if(x.type==='Maintenance'){
       if(x.status==='Closed'||!['PM','CM'].includes(data.kind)||!data.equipment?.trim()||!accounts.slice(0,3).includes(data.owner)||!/^\d{4}-\d\d-\d\d$/.test(data.due))throw Error('Check work order details')
       if(r&&r.kind!==data.kind)throw Error('Work type is fixed')
       const interval=data.kind==='PM'?Number(data.interval||0):0
       if(!Number.isInteger(interval)||interval<0||interval>3650)throw Error('Invalid interval')
       Object.assign(x,{equipment:data.equipment,owner:data.owner,due:data.due,kind:data.kind,interval,status:r?r.status:'Open'})
     }else if(x.type==='Handover'){
       if(!accounts.slice(0,3).includes(data.recipient)||data.recipient===u.id||!data.notes?.trim())throw Error('Select another recipient and add shift notes')
       Object.assign(x,{recipient:data.recipient,shift:data.shift,date:data.date,carry:db.rows.filter(t=>t.type==='Maintenance'&&t.status!=='Closed').map(t=>t.id)})
     }else{
       const code=data.code?.trim().toUpperCase()
       if(!code||db.rows.some(t=>t!==x&&t.code===code))throw Error('Use a unique document number')
       if(!data.file?.name||!data.notes?.trim())throw Error('Attach a file and describe the revision')
       x.code=code;x.status='Draft';x.owner=u.id
       x.revisions??=[]
       x.revisions.push({...data.file,rev:x.revisions.length+1,by:u.id,date:day(),note:data.notes})
     }
     x.title=data.title.trim();x.notes=data.notes||''
   }else if(action==='Start'){change('Maintenance',['Open']);x.status='In progress'}
   else if(action==='Close'){
     change('Maintenance',['In progress'])
     if(!data.note?.trim())throw Error('Enter completion details')
     x.status='Closed';x.closed=day();x.result=data.note
     if(x.interval){
       const next={...x,id:'PM-'+(++db.serial),version:1,date:day(),due:add(day(),x.interval),status:'Open',previous:x.id}
       delete next.closed;delete next.result
       x.next=next.id;db.rows.unshift(next)
     }
   }else if(action==='Submit'){
     change('Handover',['Draft'])
     if(!writable(r,u))throw Error('Only the outgoing account can submit')
     x.status='Submitted';x.submitted=stamp
   }else if(action==='Accept'){
     change('Handover',['Submitted'])
     if(r.recipient!==u.id)throw Error('Only the incoming account can accept')
     Object.assign(x,{status:'Accepted',accepted:stamp,acceptedBy:u.id})
   }else if(action==='Review'||action==='Approve'||action==='Return'){
     change('Document',action==='Review'?['Draft']:['In review'])
     if(!u.docs||action!=='Review'&&r.owner===u.id)throw Error('A different document reviewer is required')
     if(action==='Return'&&!data.note?.trim())throw Error('Provide review feedback')
     x.status=action==='Review'?'In review':action==='Approve'?'Approved':'Draft'
     Object.assign(x.revisions.at(-1),{state:x.status,reviewer:u.id,feedback:data.note||''})
   }else throw Error('Unknown change')
   x.version++;x.changed=stamp
   db.log.unshift({id:x.id,by:u.id,at:stamp,action,before,after:summary(x),note:data.note||''})
 }
 function sync(db,user){
   const q=db.queues[user.id]||[]
   db.queues[user.id]=[]
   for(const item of q){
     const tmp={...db,rows:structuredClone(db.rows),log:db.log.slice()}
     try{apply(tmp,item,user);Object.assign(db,tmp)}
     catch(e){db.queues[user.id].push({...item,error:e.message})}
   }
 }
 let connection
 async function update(fn){
   connection??=new Promise((resolve,reject)=>{
     const req=indexedDB.open('qas2-training-work-center-v1',1)
     req.onupgradeneeded=()=>req.result.createObjectStore('local')
     req.onsuccess=()=>resolve(req.result)
     req.onerror=()=>reject(req.error)
   })
   const db=await connection
   return new Promise((resolve,reject)=>{
     const tx=db.transaction('local','readwrite'),store=tx.objectStore('local'),req=store.get('team')
     let result
     req.onsuccess=()=>{try{result=req.result||initial();fn(result);store.put(result,'team')}catch(e){reject(e);tx.abort()}}
     tx.oncomplete=()=>resolve(result)
     tx.onabort=()=>reject(tx.error||Error('Could not save in this browser'))
   })
 }
 return {day,add,accounts,types,initial,span,apply,sync,update,writable}
})()
