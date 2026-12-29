const CoreRecords=(()=>{
 const R=CoreRules,L=CoreLocal
 const names={tickets:'Punches',op_events:'Events',issues:'Major issues',op_hours:'Running hours',op_meter_readings:'Daily log',documents:'Documents',daily_reports:'Daily reports',cr:'Clarifications',om_nodes:'O&M',op_changeovers:'Changeover'}
 function types(){return Object.keys(names).filter(k=>!isViewer()||!['tickets','daily_reports'].includes(k))}
 let source,cache=new Map()
 const list=t=>{
   if(!types().includes(t)||currentUser.username!==L.session)return []
   if(source!==L.rows){cache.clear();source=L.rows}
   if(cache.has(t))return cache.get(t)
   const raw=t==='cr'?L.rows.qas2_op_settings?.find(r=>r.key==='crm_index')?.value:L.rows['qas2_'+t]
   const items=(raw||[]).filter(x=>!x.deleted_at&&!x.del).map((x,i)=>{
     const id=x.id??x.k??i
     const equipment=[...new Set([x.unit,x.system_name,x.equipment,x.kks,x.equip_code,x.meter_code,x.system_worked,x.system,x.new_duty,x.started,x.stopped].flat().filter(Boolean))]
     const label=x.no||x.report_no||x.doc_no||x.kind||x.meter_code||x.equip_code||x.grp||x.title||id
     const detail=[x.title,x.description,x.subject,x.cause,x.revision,x.remarks,Array.isArray(x.started)&&x.started.length?'Started '+x.started.join(', '):'',Array.isArray(x.stopped)&&x.stopped.length?'Stopped '+x.stopped.join(', '):'',x.content,x.hours!=null?x.hours+' h':x.value].filter(v=>v!=null&&v!=='').join(' · ')
     const date=R.dateOf(x.date||x.reading_date||x.report_date||x.event_at||x.done_date||x.upload_date||x.created_at||x.due)
     const text=R.norm([label,...equipment,detail,x.responsible,x.category,x.status,x.priority,x.pid,x.area].join(' '))
     return {t,id,label,detail,date,equipment,text,x}
   }).sort((a,b)=>b.date.localeCompare(a.date))
   cache.set(t,items);return items
 }
 function related(tag){
   const norm=R.norm(tag)
   if(!norm)return []
   const links=new Set([norm])
   const machines=[...L.rows.qas2_mr_equipment||[]]
   for(const m of machines)if([m.code,m.kks].some(v=>R.norm(v)===norm))for(const k of [m.code,m.kks])if(k)links.add(R.norm(k))
   const all=types().flatMap(list)
   const hits=all.filter(v=>v.equipment.some(s=>[s,...String(s).split(/[,;|]/)].some(k=>links.has(R.norm(k)))))
   const refs=new Set(hits.flatMap(v=>[v.x.no,v.x.doc_no,v.x.pid]).filter(Boolean).map(R.norm))
   const match=new Set(hits);return all.filter(v=>match.has(v)||[v.x.pid,v.x.doc_no,v.x.no].some(r=>r&&refs.has(R.norm(r))))
 }
 function quality(){
   const result=[],seen=new Map()
   for(const item of types().flatMap(list)){
     const {x,t}=item
     const mark=why=>result.push({item,why})
     const ref=x.report_no||x.no||(x.doc_no&&x.doc_no+' '+x.revision)||(x.reading_date&&(x.equip_code||x.meter_code)+' '+x.reading_date)
     if(ref){
       const k=t+R.norm(ref)
       if(seen.has(k))mark('Repeated reference or reading')
       seen.set(k,1)
     }
     if(t==='tickets'){
       if(!x.deadline&&!/^closed$/i.test(x.status))mark('Missing target')
       if(!x.responsible)mark('No owner')
       if(x.deadline&&x.deadline<item.date)mark('Target precedes creation')
       if(/^closed$/i.test(x.status)&&!x.date_closed)mark('Closure date missing')
       const key='P:'+R.norm([x.kks,x.system_name,x.description].join(' '))
       if(seen.has(key))mark('Possible duplicate punch')
       seen.set(key,1)
     }
     if(t==='documents'&&(!x.revision||!x.doc_no))mark('Missing revision or document number')
     if(t==='op_events'&&(!item.date||x.back_at&&Date.parse(x.back_at)<Date.parse(x.event_at)))mark('Review event times')
     if(t==='cr'&&!x.due&&x.status!=='Closed')mark('Missing due date')
     if(['op_hours','op_meter_readings'].includes(t)&&(!item.date||!Number.isFinite(parseFloat(x.hours??x.value))))mark('Check date and reading')
   }
   return result
 }
 function filter(items,f){
   const words=(f.q||'').split(/\s+/).map(R.norm)
   return items.filter(v=>words.every(w=>v.text.includes(w))&&(!f.from||v.date>=f.from)&&(!f.until||v.date&&v.date<=f.until)&&(!f.status||v.x.status===f.status)&&(!f.owner||v.x.responsible===f.owner)&&(!f.priority||v.x.priority===f.priority))
 }
 return {names,types,list,related,quality,filter}
})()
