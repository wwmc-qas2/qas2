const CoreSections=(()=>{
 const model=[
 ['home','Home','Plant overview',[
   ['Overview','dashboard','alerts'],['Personal','@home','favorites','recent']]],
 ['ops','Operations','Daily operations',[
   ['Daily work','o.today','o.meters'],['Equipment operation','o.hours','o.co'],['Events & issues','o.events','o.issues'],['Monitoring','o.dash','@trend']]],
 ['punch','Punch List','Punch tracking',[
   ['Field work','new','register'],['Review','approvals'],['Register tools','import','names']]],
 ['gear','Equipment','Equipment records',[
   ['Find equipment','lookup','@asset'],['History & readings','x.1','@meters'],['Related records','@faults','@related']]],
 ['cr','Clarifications','Clarification requests',[
   ['Requests','createcr','cr','c.Draft'],['Approvals','c.pending','c.review'],['EPC correspondence','c.With EPC','c.EPC Response'],['Follow-up','c.Overdue','c.Closed']]],
 ['reports','Reports','Reports',[
   ['Daily & operational','dailyreport-new','dailyreport-register','o.rep'],['Monthly report','m.report','m.ops','m.annex'],['Monthly sections','m.hse','m.hr','m.opsdata','m.docs','m.maint','m.finance'],['Registers','m.staff','m.cr','m.equip'],['Custom reports','x.4']]],
 ['lib','Library','Document library',[
   ['Documents','docs','om','l.History'],['Procedures','l.SOP','l.WI'],['Engineering drawings','o.pid','l.Drawings'],['My files','l.Starred','l.Recent']]],
 ['sys','Settings','Settings',[
   ['Personal','profile','@preferences'],['Operations','o.setup','x.2'],['Records & storage','backups','x.6','x.3'],['System','x.7','activity','x.5','users']]]
 ]
 const aliases={
   '@home':['My dashboard','Choose indicators and reporting periods'],
   '@trend':['Activity trends','Explore logged events by date'],
   '@asset':['Equipment profile','Open linked history by tag or code'],
   '@meters':['Counter history','Compare recorded operating hours'],
   '@faults':['Issue register','Find issues by equipment'],
   '@related':['Event history','Filter start-ups, trips and returns'],
   '@preferences':['Preferences','Start page, text size and spacing'],
   favorites:['Favorites','Pinned pages'],recent:['Recent pages','Return to recent work']}
 const notes={
   dashboard:'Plant KPIs and progress',alerts:'Items that need attention',
   'o.today':'Reading progress and tasks','o.meters':'Enter production and utility readings','o.hours':'Check counters against events','o.co':'Plan duty and standby changes','o.events':'Log trips, starts and shutdowns','o.issues':'Track outstanding equipment issues','o.dash':'Performance and operating trends',
   new:'Record a deficiency with evidence',register:'Filter, update and follow up',approvals:'Review requests for closure',import:'Review a file before import',names:'Check system naming',
   lookup:'Search equipment and KKS','x.1':'Review the equipment timeline',cr:'Search all requests',createcr:'Select a project and start a draft',
   'c.pending':'Waiting for your approval','c.review':'O&M and SPV review queues','c.With EPC':'Awaiting a response','c.EPC Response':'Evaluate received replies','c.Closed':'Completed correspondence',
   'o.rep':'Operational reporting workspace','dailyreport-new':'Prepare and review activities','dailyreport-register':'Browse previous submissions','m.report':'Review and generate the report','x.4':'Choose fields, filters and export',
   docs:'Browse files and revisions',om:'Operating and maintenance manuals','o.pid':'Locate equipment by KKS','l.Drawings':'Browse registered drawings','l.History':'Compare document revisions',
   'o.setup':'Meters, equipment and work hours',profile:'Appearance and sign out',backups:'Storage and local recovery',users:'Existing account management'}
 const rename={'o.setup':'Operations setup','o.rep':'Operations reports','o.pid':'P&ID search','o.dash':'Operations dashboard','o.today':'Today','o.hours':'Running hours','c.pending':'My approvals','l.Drawings':'Drawing files','l.History':'Revision history','l.SOP':'SOPs','l.WI':'Work instructions'}
 function sections(routes){
   const seen=new Set()
   const pages=model.map(([id,title,heading,groups])=>({id,title,heading,groups:groups.map(([name,...keys])=>({name,items:keys.flatMap(k=>{
     if(!routes[k]&&!aliases[k])return []
     if(seen.has(k))throw Error('Duplicate navigation target '+k)
     seen.add(k)
     if(routes[k]){routes[k].title=title;routes[k].section=id}
     return [{k,label:rename[k]||routes[k]?.n||aliases[k]?.[0],note:notes[k]||aliases[k]?.[1]||''}]
   })})).filter(g=>g.items.length)})).filter(p=>p.groups.length)
   for(const k of Object.keys(routes))if(!seen.has(k))throw Error('Unmapped navigation target '+k)
   return pages
 }
 function counts(){
   const r=CoreLocal.rows,d=CoreRules.day(),out={}
   const events=(r.qas2_op_events||[]).filter(x=>!x.deleted_at)
   const open=(r.qas2_tickets||[]).filter(x=>!x.deleted_at&&!/^closed$/i.test(x.status))
   const cr=(r.qas2_op_settings?.find(x=>x.key==='crm_index')?.value||[]).filter(x=>!x.del)
   const n=(k,v,t)=>{out[k]=[v,t]}
   n('o.events',events.filter(x=>CoreRules.dateOf(x.event_at)===d).length,'today')
   n('o.issues',(r.qas2_issues||[]).filter(x=>!x.deleted_at&&!/resolved|closed/i.test(x.status)).length,'open')
   if(opLoaded&&!opErr)n('o.co',opGroups.filter(x=>['late','today'].includes(opDue(x,d).state)).length,'due')
   const meters=opLoaded&&!opErr?opShown(opMeters):null
   if(meters?.length)n('o.meters',meters.filter(m=>!r.qas2_op_meter_readings?.some(v=>v.meter_code===m.code&&v.reading_date===d&&v.value!=null)).length,'remaining')
   n('register',open.length,'open');n('cr',cr.length,'indexed')
   n('c.Overdue',cr.filter(crmOverdue).length,'overdue')
   n('docs',(r.qas2_documents||[]).filter(x=>!x.deleted_at).length,'records')
   n('dailyreport-register',(r.qas2_daily_reports||[]).filter(x=>!x.deleted_at).length,'reports')
   n('alerts',CoreDesk.unread(),'unread')
   return out
 }
 return {sections,counts}
})()
