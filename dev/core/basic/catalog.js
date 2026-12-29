// Search index and quality checks for the local demo only.
const CoreCatalog=(()=>{
 const R=CoreRules
 const columns=['Date','Section','Equipment / KKS','Reference','Details','Status']
 const clean=a=>a.flat(2).filter(x=>x!=null&&x!=='').join(' · ')
 const sampleLimits={'DOT-1':{low:9,high:12,unit:'m',source:'Synthetic exercise only'}}
 function build(t,limits=sampleLimits){
   const index=[],checks=[],alerts=[],seen=new Set()
   const meters=new Map((t.qas2_op_meters||[]).map(m=>[m.code,m]))
   function add(date,section,equipment,ref,details,status='',problem=''){
     const row=[R.dateOf(date)||'',section,clean([equipment]),String(ref??''),clean([details]),status||'']
     const key=R.norm([section,ref].join(' '))
     if(!row[4])problem=clean([problem,'Missing description'])
     if(ref&&seen.has(key))problem=clean([problem,'Duplicate reference'])
     if(ref)seen.add(key)
     if(problem)checks.push([...row.slice(0,5),problem])
     index.push({row,text:R.norm(row.join(' ')),equipment:R.norm(row[2])})
   }
   const each=(table,fn)=>(t['qas2_'+table]||[]).filter(x=>!x.deleted_at).forEach(fn)
   each('tickets',x=>add(x.date||x.date_raised,'Punch',[x.system_name,x.unit,x.kks],x.no,x.description,x.status,clean([!x.system_name?'Missing system':'',!x.deadline&&!/^closed$/i.test(x.status)?'Missing target':'',x.deadline&&x.deadline<(x.date||x.date_raised)?'Target before raised date':''])))
   each('issues',x=>add(x.created_at,'Issue',x.equipment,x.no,[x.title,x.description],x.status))
   each('op_events',x=>add(x.event_at,'Event',x.equipment,x.id,[x.kind,x.cause,x.event_at],x.back_at?'Returned':'',!R.dateOf(x.event_at)||x.back_at&&(!R.dateOf(x.back_at)||Date.parse(x.back_at)<Date.parse(x.event_at))?'Check event times':!x.equipment?'Missing equipment':''))
   each('op_changeovers',x=>add(x.done_date,'Changeover',[...new Set([x.new_duty,x.started,x.stopped].flat().filter(Boolean))],x.id,[x.grp,x.notes||x.remarks]))
   each('documents',x=>add(x.upload_date||x.date,'Document',[x.system_name,x.kks],clean([x.doc_no,x.revision]),[x.title,x.file_name],x.category,!x.revision?'Missing revision':''))
   each('daily_reports',x=>add(x.report_date,'Daily report',[x.system_worked,...(Array.isArray(x.items)?x.items.map(i=>[i.sys,i.kks]).flat():[])],x.report_no,[x.title,x.content,...(Array.isArray(x.items)?x.items.map(i=>i.act):[])],x.status,!x.report_date?'Missing date':''))
   each('mr_monthly',x=>add(x.month_date||x.date,'Monthly report',x.system_name,x.id,[x.title,x.month,x.year,x.report_month],x.status))
   each('om_nodes',x=>add(x.date,'O&M',x.system_name,x.id,x.title||x.name,x.status))
   each('op_settings',x=>{if(x.key==='crm_index'&&Array.isArray(x.value))x.value.filter(c=>!c.del).forEach(c=>add(c.due,'CR due',[c.system,c.kks],c.no,c.subject,c.status,!c.due?'Missing due date':''))})
   const last=new Map()
   for(const x of [...(t.qas2_op_hours||[])].sort((a,b)=>String(a.reading_date).localeCompare(String(b.reading_date)))){
     const p=last.get(x.equip_code),delta=+x.hours-(+p?.hours)
     const bad=x.hours==null||x.hours===''||!Number.isFinite(+x.hours)||+x.hours<0||p&&(delta<0||delta>24*R.days(p.reading_date,x.reading_date))
     add(x.reading_date,'Hours',x.equip_code,clean([x.equip_code,x.reading_date]),[x.hours,'h'],'',bad?'Review counter sequence':'')
     last.set(x.equip_code,x)
   }
   each('op_meter_readings',x=>{
     const m=meters.get(x.meter_code),limit=limits[x.meter_code],v=Number(x.value)
     const bad=x.value==null||String(x.value).trim()===''||!Number.isFinite(v)
     const ref=clean([x.meter_code,x.reading_date])
     add(x.reading_date,'Reading',x.meter_code,ref,[x.value,m?.unit],'',bad?'Missing or invalid value':!m?'Unknown meter':!R.dateOf(x.reading_date)?'Missing date':'')
     if(!bad&&limit&&limit.unit===m?.unit&&(v<limit.low||v>limit.high))alerts.push([x.reading_date,x.meter_code,v,m.unit,limit.low,limit.high,v<limit.low?'Below':'Above'])
   })
   index.sort((a,b)=>b.row[0].localeCompare(a.row[0]))
   return {index,checks,alerts}
 }
 function search(index,q,history=false){
   const words=q.trim().split(/\s+/).map(R.norm).filter(Boolean)
   if(history&&!words.length)return []
   return index.filter(x=>words.every(w=>(history?x.equipment:x.text).includes(w))).map(x=>x.row)
 }
 function project(rows,cols){
   if(!cols.length)throw Error('Select at least one column.')
   return rows.map(r=>cols.map(i=>r[i]))
 }
 return {build,search,project,columns}
})()
