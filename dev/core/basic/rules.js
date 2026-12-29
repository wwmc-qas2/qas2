const CoreRules=(()=>{
 const local=t=>new Date(t+10800000).toISOString().slice(0,10)
 const day=()=>local(Date.now())
 const dateOf=t=>Number.isFinite(Date.parse(t))?local(Date.parse(t)):''
 const days=(a,b)=>Math.round((Date.parse(b)-Date.parse(a))/86400000)
 const add=(a,n)=>new Date(Date.parse(a)+n*86400000).toISOString().slice(0,10)
 const norm=v=>String(v??'').normalize('NFKC').toUpperCase().replace(/[^\p{L}\p{N}]/gu,'')
 const text=v=>String(v??'').trim().replace(/\s+/g,' ').toLowerCase()
 function duplicate(x,y){
   if(x.report_no)return x.report_date===y.report_date&&x.submitted_by_username===y.submitted_by_username&&['content','systems','achievements','issues','next_plan'].every(k=>text(x[k])===text(y[k]))
   return norm(x.system_name)===norm(y.system_name)&&norm(x.kks)===norm(y.kks)&&text(x.description)===text(y.description)&&!/^closed$/i.test(y.status||'')
 }
 function running(events,code,d,now=Date.now()){
   const a=Date.parse(d+'T00:00:00+03:00'),b=Math.min(now,a+86400000)
   if(!(b>a))return null
   const points=[]
   for(const e of events){
     if(e.deleted_at||e.equipment!==code||!['Trip','Forced shutdown','Planned shutdown','Start-up'].includes(e.kind))continue
     const t=Date.parse(e.event_at),back=Date.parse(e.back_at)
     if(!Number.isFinite(t)||e.back_at&&(!Number.isFinite(back)||back<t))return null
     if(t>=b)continue
     points.push([t,e.kind==='Start-up'])
     if(e.kind!=='Start-up'&&e.back_at&&back<b)points.push([back,true])
   }
   points.sort((x,y)=>x[0]-y[0])
   let state=null,start=a,run=0,down=0
   for(let i=0;i<points.length;i++){
     const [t,next]=points[i]
     if(i&&t===points[i-1][0]&&points[i-1][1]!==next)return null
     if(t>a){if(state===null)return null;if(state)run+=t-start;else down+=t-start;start=t}
     state=next
   }
   if(state===null)return null
   if(state)run+=b-start;else down+=b-start
   return {run:run/36e5,down:down/36e5,partial:b<a+86400000}
 }
 function compare(raw,prev,span,counter){
   if(raw===''||raw==null)return {label:'No entry'}
   const v=Number(raw)
   if(!Number.isFinite(v)||counter&&v<0)return {invalid:true,label:'Invalid value'}
   if(prev==null||!Number.isFinite(+prev))return {label:'No baseline'}
   const diff=v-Number(prev)
   const warn=counter&&(diff<0||diff>24*span+0.05)
   return {warn,label:'Previous '+prev+' · Δ '+(diff>0?'+':'')+Number(diff.toFixed(3))+(prev!=0?' ('+(100*diff/Math.abs(prev)).toFixed(1)+'%)':'')+(span>1?' · '+span+' days':'')+(warn?' · Check hours':'')}
 }
 function month(reports,m){
   const selected=reports.filter(r=>r.report_date?.slice(0,7)===m&&!r.deleted_at)
   const dateCount=new Set(selected.map(r=>r.report_date)).size
   const bySystem=new Map()
   for(const r of selected){
     const items=r.items?.length?r.items:[{sys:r.system_worked||r.systems,act:r.content,st:'Unclassified'}]
     for(const it of items){
       const key=String(it.sys||'General').trim()||'General'
       const v=bySystem.get(key)||[0,0,0,0,0]
       const i=['completed','in progress','on hold','planned'].indexOf(text(it.st))
       v[i<0?4:i]++;bySystem.set(key,v)
     }
   }
   return {dateCount,selected,rows:[...bySystem].map(([k,v])=>[k,...v])}
 }
 const eventText=e=>[e.equipment,e.kind,e.event_at&&new Date(e.event_at).toLocaleTimeString('en-GB',{timeZone:'Asia/Riyadh',hour:'2-digit',minute:'2-digit'}),e.cause].filter(Boolean).join(' · ')
 const eventsFor=(events,d)=>events.filter(e=>!e.deleted_at&&dateOf(e.event_at)===d).sort((x,y)=>Date.parse(x.event_at)-Date.parse(y.event_at))
 const revision=v=>String(v||'').replace(/^rev[ ._-]*/i,'').split(/(\d+)/).map(t=>/^\d+$/.test(t)?t.padStart(12,'0'):t.toUpperCase()).join('')
 const numeric=s=>[...String(s).matchAll(/[-+]?\d+(?:[.,]\d+)?(?:\s*%|\s*(?:bar|mbar|kPa|MW|kW|°C|rpm|mm|kV|Hz)\b)?/gi)].map(m=>m[0].replace(/\s/g,'')).sort()
 const review=(src,out)=>!String(out||'').trim()||JSON.stringify(numeric(src))!==JSON.stringify(numeric(out))
 return {day,dateOf,days,add,norm,duplicate,running,compare,month,eventText,eventsFor,revision,review}
})()
