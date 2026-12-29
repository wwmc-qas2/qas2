// Local demo journal. A separate replica is used only to exercise offline replay.
const CoreJournal=(()=>{
 const safe=v=>v===undefined?'—':(typeof v==='object'&&v!==null?'[structured data]':String(v).slice(0,160))
 const skip=/file_data|password|token|secret|base64|photo|attachment|signature/i
 const identity=r=>r.id??r.key??[r.equip_code||r.meter_code,r.reading_date].join('/')
 function record(d,table,before,after,actor){
   const row=after||before,id=identity(row)
   const fields=[...new Set([...Object.keys(before||{}),...Object.keys(after||{})])]
   const changes=fields.filter(k=>JSON.stringify(before?.[k])!==JSON.stringify(after?.[k])).map(k=>
     skip.test(k)?k+' changed':k+': '+safe(before?.[k])+' → '+safe(after?.[k]))
   if(!changes.length)return
   const action=!after||after.deleted_at&&!before?.deleted_at?'Delete':!before?'Create':before.deleted_at&&!after.deleted_at?'Restore':'Edit'
   const entry={at:new Date().toISOString(),actor,table,id,action,changes:changes.join(' · '),key:crypto.randomUUID()}
   ;(d.audit??=[]).push(entry)
   if(action==='Edit'&&['qas2_tickets','qas2_daily_reports','qas2_documents'].includes(table)){
     const values=Object.fromEntries(Object.entries(before).filter(([k,v])=>!skip.test(k)&&typeof v==='string'&&!v.startsWith('data:')))
     d.versions=[...(d.versions||[]),{at:entry.at,actor,table,id,values}].slice(-120)
   }
   if(action==='Delete'&&before)(d.bin??=[]).push({...entry,row:before,soft:!!after,marker:after?.deleted_at})
   if(action==='Restore')d.bin=(d.bin||[]).filter(x=>x.table!==table||x.id!==id)
 }
 function restore(d,key,actor){
   const item=d.bin?.find(x=>x.key===key)
   if(!item)throw Error('Refresh the bin and select a record.')
   const {table,row,soft,marker,id}=item,rows=d.tables[table]
   const existing=rows.find(x=>identity(x)===id)
   if(soft?(!existing||existing.deleted_at!==marker):!!existing)throw Error('This ID changed or is already in use. Restore stopped.')
   if(rows.some(x=>x!==existing&&((row.no&&row.no===x.no)||(row.report_no&&x.report_no===row.report_no)||(row.doc_no&&CoreRules.norm(row.doc_no)===CoreRules.norm(x.doc_no)&&CoreRules.revision(row.revision)===CoreRules.revision(x.revision)))))throw Error('Conflicting record number. Restore stopped.')
   const restored=soft?{...existing,deleted_at:null,deleted_by:null}:structuredClone(row)
   if(soft)rows[rows.indexOf(existing)]=restored
   else rows.push(restored)
   record(d,table,existing||{...row,deleted_at:item.at},restored,actor)
   d.bin=d.bin.filter(x=>x.key!==key)
 }
 function sync(storage,key,state,online){
   const k=key+'.replica',prior=JSON.parse(storage.getItem(k)||'null')
   const pending=state.version-(prior?.version||0)
   if(pending<0||state.version!==(JSON.parse(storage.getItem(key)||'null')?.version||0))throw Error('Version conflict. Reload before syncing.')
   if(!online)return pending
   if(!prior||pending){
     const copy=JSON.stringify({version:state.version,tables:state.tables,at:new Date().toISOString()})
     storage.setItem(k,copy)
     if(storage.getItem(k)!==copy)throw Error('Replica verification failed.')
   }
   return 0
 }
 return {record,restore,sync}
})()
