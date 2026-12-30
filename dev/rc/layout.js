// Presentation only. The classic shell stays mounted. No new service or persistence layer.
;(() => {
 'use strict'
 const $=id=>document.getElementById(id), A=$('main-app'), E=escapeHtml
 if(!A || !A.querySelector('.topbar-right') || $('section-hub') || $('qn'))return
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
 const notes={
   dashboard:'Plant KPIs and progress',alerts:'Items that need attention',
   'o.today':'Reading progress and tasks','o.meters':'Enter production and utility readings','o.hours':'Check counters against events','o.co':'Plan duty and standby changes','o.events':'Log trips, starts and shutdowns','o.issues':'Track outstanding equipment issues','o.dash':'Performance and operating trends',
   new:'Record a deficiency with evidence',register:'Filter, update and follow up',approvals:'Review requests for closure',import:'Review a file before import',names:'Check system naming',
   lookup:'Search equipment and KKS','x.1':'Review the equipment timeline',cr:'Search all requests',createcr:'Select a project and start a draft',
   'c.pending':'Waiting for your approval','c.review':'O&M and SPV review queues','c.With EPC':'Awaiting a response','c.EPC Response':'Evaluate received replies','c.Closed':'Completed correspondence',
   'o.rep':'Operational reporting workspace','dailyreport-new':'Prepare and review activities','dailyreport-register':'Browse previous submissions','m.report':'Review and generate the report','x.4':'Choose fields, filters and export',
   docs:'Browse files and revisions',om:'Operating and maintenance manuals','o.pid':'Locate equipment by KKS','l.Drawings':'Browse registered drawings','l.History':'Compare document revisions',
   'o.setup':'Meters, equipment and work hours',profile:'Appearance and sign out',backups:'Storage and local recovery',users:'Existing account management'}
 const icons={
 menu:'M3 6h18M3 12h18M3 18h18',home:'M3 10l9-7 9 7v11h-7v-7h-4v7H3Z',ops:'M2 12h5l3-8 4 16 3-8h5',punch:'M8 3h8v4H8ZM8 5H4v16h16V5h-4M8 14l3 3 5-6',reports:'M4 21V3h11l5 5v13ZM8 16v-4m4 4V8m4 8v-6',cr:'M3 4h18v13H9l-6 4ZM7 9h10M7 13h6',lib:'M3 5h7l3 3h8v12H3Z',gear:'M4 4h6v6H4ZM14 4h6v6h-6ZM4 14h6v6H4ZM14 14h6v6h-6Z',sys:'M3 6h18M3 12h18M3 18h18M8 3v6m8 0v6m-6 0v6',search:'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0Zm-2 5 6 6',plus:'M12 4v16M4 12h16',star:'M12 2l3 7 7 1-5 5 1 7-6-4-6 4 1-7-5-5 7-1Z',clock:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM12 6v6l4 2',bell:'M5 10a7 7 0 0 1 14 0v4l2 3H3l2-3ZM10 20h4',profile:'M16 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0ZM4 21a8 7 0 0 1 16 0'}
 const icon=k=>icons[k]?'<svg aria-hidden="true" viewBox="0 0 24 24"><path d="'+icons[k]+'"/></svg>':''
 const B=(k,t,i='',label=t)=>'<button type="button" data-q="'+E(k)+'" title="'+E(label)+'" aria-label="'+E(label)+'">'+icon(i)+'<span>'+E(t)+'</span></button>'
 const catalog={
   "dashboard": ["Plant dashboard", 1],
   "alerts": ["Pending actions", 1],
   "@home": ["My dashboard", 1],
   "favorites": ["Favorites", 1],
   "recent": ["Recent pages", 1],
   "o.today": ["Today", 1],
   "o.meters": ["Daily Log", 1],
   "o.hours": ["Running hours", 1],
   "o.co": ["Changeover", 1],
   "o.events": ["Events", 1],
   "o.issues": ["Major issues", 1],
   "o.dash": ["Operations dashboard", 1],
   "@trend": ["Activity trends", 1],
   "new": ["New punch", 2],
   "register": ["Register & KPIs", 2],
   "approvals": ["Approvals", 3],
   "import": ["Import Excel", 3],
   "names": ["System names", 3],
   "lookup": ["Equipment search", 1],
   "@asset": ["Equipment profile", 1],
   "x.1": ["Equipment history", 4],
   "@meters": ["Counter history", 1],
   "@faults": ["Issue register", 1],
   "@related": ["Event history", 1],
   "createcr": ["New CR", 2],
   "cr": ["CR register", 1],
   "c.Draft": ["Draft", 1],
   "c.pending": ["My approvals", 1],
   "c.review": ["Pending review", 1],
   "c.With EPC": ["With EPC", 1],
   "c.EPC Response": ["EPC Response", 1],
   "c.Overdue": ["Overdue", 1],
   "c.Closed": ["Closed", 1],
   "dailyreport-new": ["New daily report", 2],
   "dailyreport-register": ["Daily archive", 2],
   "o.rep": ["Operations reports", 1],
   "m.report": ["Monthly report", 3],
   "m.ops": ["Operations log", 3],
   "m.annex": ["Annexures", 3],
   "m.hse": ["HSE", 3],
   "m.hr": ["HR & Training", 3],
   "m.opsdata": ["Operations data", 3],
   "m.docs": ["SOPs, WIs & Manuals", 3],
   "m.maint": ["Maintenance", 3],
   "m.finance": ["Finance & Other", 3],
   "m.staff": ["Staff register", 3],
   "m.cr": ["CR cases", 3],
   "m.equip": ["Equipment hours", 3],
   "x.4": ["Report builder", 4],
   "docs": ["Documents", 1],
   "om": ["O&M library", 1],
   "l.History": ["Revision history", 1],
   "l.SOP": ["SOPs", 1],
   "l.WI": ["Work instructions", 1],
   "o.pid": ["P&ID search", 1],
   "l.Drawings": ["Drawing files", 1],
   "l.Starred": ["Starred", 1],
   "l.Recent": ["Recent", 1],
   "profile": ["My profile", 1],
   "@preferences": ["Preferences", 1],
   "o.setup": ["Operations setup", 3],
   "x.2": ["Smart alerts", 4],
   "backups": ["Storage & backups", 4],
   "x.6": ["Recycle bin", 4],
   "x.3": ["Data validation", 4],
   "x.7": ["System health", 4],
   "activity": ["Activity log", 4],
   "x.5": ["Audit trail", 4],
   "users": ["Manage users", 4]
 }
 const held=new Set()
 const shortcuts={'@meters':'o.hours','@faults':'o.issues','@related':'o.events'}
 const nativeTab={dashboard:'tab-dash',new:'tab-new',register:'tab-register',approvals:'tab-pl-approvals',
   import:'tab-pl-import',names:'tab-pl-names','dailyreport-new':'tab-dailyreport-new',
   'dailyreport-register':'tab-dailyreport-register',cr:'tab-cr',docs:'tab-docs',om:'tab-om',users:'tab-users'}
 const docFilters={'l.SOP':['SOP',''],'l.WI':['','WI'],'l.Drawings':['P&ID','']}
 const live=()=>A.classList.contains('rc-live')
 const title=k=>catalog[k]?.[0]||''
 function allowed(k){
   if(!currentUser || !Object.hasOwn(catalog,k))return false
   const rank=catalog[k][1]
   if(roleRank(currentUser.role)<rank || (rank===4&&!isAdmin()) || (rank===3&&!isSupervisor()) ||
     (rank===2&&!opCanEnter()) || (k==='o.setup'&&!opCanSetup()) || (k==='dashboard'&&!canViewDashboard()))return false
   if(nativeTab[k]){
     const el=$(nativeTab[k])
     return !!el && el.style.display!=='none' && !el.disabled
   }
   return true
 }
 function node(name,id){
   const item=Object.assign(document.createElement(name),{id,className:'no-print'})
   item.dataset.rcNode=''
   return item
 }
 const nav=node('aside','qn'),head=node('header','qh'),bottom=node('nav','qb'),shade=node('button','qs'),
   path=node('div','qp'),hub=node('section','section-hub'),invite=node('button','try-layout')
 nav.setAttribute('aria-label','Main sections')
 bottom.setAttribute('aria-label','Quick access')
 shade.type='button'
 shade.dataset.q='close'
 shade.setAttribute('aria-label','Close navigation')
 invite.type='button'
 invite.classList.add('rc-invite')
 invite.textContent='Try new layout'
 delete invite.dataset.rcNode
 A.prepend(nav,head,bottom,shade,path,hub)
 A.querySelector('.topbar-right').prepend(invite)
 const mobile=matchMedia('(max-width:980px)')
 const recent=[],stars=new Set()
 const starredDocs=new Set(), viewedDocs=[]
 let previousSession=false
 let who=null, seq=0,pageY=0
 const pageFor=k=>model.find(s=>s[3].some(g=>g.slice(1).includes(k)))
 const visible=s=>s[3].some(g=>g.slice(1).some(allowed))
 const list=keys=>keys.filter(allowed).map(k=>B(k,title(k))).join('')||'<p class="rc-note">No pages yet in this session.</p>'
 function paint(){
   nav.innerHTML='<div class="qbrand"><b>CORE</b><small>QASSIM 2 &nbsp; / &nbsp; PREVIEW</small></div><div class="hs-nav">'+model.filter(visible).map(([id,t])=>B('section:'+id,t,id)).join('')+'</div>'
   const create=opCanEnter()?B('quick','Create','plus'):''
   head.innerHTML=B('menu','','menu','Toggle navigation')+B('search','Search CORE','search')+create+
     B('alerts','','bell','Pending actions')+B('profile',currentUser.name,'profile','My profile')+B('classic','Classic')
   bottom.innerHTML=B('section:home','Home','home')+B('section:ops','Operations','ops')+(create||B('search','Search','search'))+
     B('alerts','Alerts','bell')+B('menu','More','menu')
 }
 function mark(id){
   nav.querySelectorAll('[data-q]').forEach(b=>{
     if(b.dataset.q==='section:'+id)b.setAttribute('aria-current','page')
     else b.removeAttribute('aria-current')
   })
 }
 function nativeKey(){
   const t=getActiveTabState()
   return t==='dailyreport'?'dailyreport-'+getDRViewModeState():t==='ops'?'o.'+opPage:
     t==='monthly'?'m.'+(mrPage==='registers'?mrReg:mrPage==='sections'?mrOpenGrp:mrPage):t
 }
 function trail(){
   const k=nativeKey(),s=pageFor(k)
   const key=allowed(k)?k:''
   path.innerHTML=B('section:'+(s?.[0]||'home'),s?.[1]||'Home')+' / '+E(title(key)||'Current page')+
     (key?B('pin',stars.has(key)?'Unpin':'Pin','star'):'')
   mark(s?.[0])
 }
 function dismiss(){
   A.classList.remove('qopen')
   head.querySelector('[data-q=menu]')?.setAttribute('aria-expanded','false')
 }
 function show(heading,label,html){
   if(!A.classList.contains('rc-hub'))pageY=scrollY
   hub.innerHTML='<div class="hs-title"><div><small>QASSIM 2 &nbsp; / &nbsp; '+E(label.toUpperCase())+
     '</small><h1 tabindex="-1">'+E(heading)+'</h1></div>'+B('resume','Resume · '+(title(nativeKey())||'Current page'))+'</div>'+html
   hub.hidden=false
   A.classList.add('rc-hub')
   window.scrollTo(0,0)
   hub.querySelector('h1').focus({preventScroll:true})
 }
 const box=(label,html)=>'<section class="hs-group"><h2>'+E(label)+'</h2><div class="hs-list">'+html+'</div></section>'
 function groupPage(k,label,html){
   mark(pageFor(k)?.[0])
   show(title(k)||label,'Preview','<div class="hs-groups">'+box(label,html)+'</div>')
 }
 function section(id){
   const s=model.find(row=>row[0]===id)
   if(!s||!visible(s))return
   let i=0
   const html=s[3].map(([t,...keys])=>{
     const cards=keys.filter(allowed).map(k=>{
       const lock=held.has(k)
       const note=lock?'Pending integration':shortcuts[k]?'Opens '+title(shortcuts[k]):notes[k]
       return '<button type="button" data-q="'+E(k)+'"'+(lock?' disabled':'')+'><span><strong>'+E(title(k))+
         '</strong>'+(note?'<small>'+E(note)+'</small>':'')+'</span>'+(lock?'<em class="attention">On hold</em>':
         '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="m7 4 6 6-6 6"/></svg>')+'</button>'
     }).join('')
     return cards?'<section class="hs-group"><h2><span>'+String(++i).padStart(2,'0')+'</span>'+E(t)+'</h2><div class="hs-list">'+cards+'</div></section>':''
   }).join('')
   mark(id)
   show(s[2],s[1],'<div class="hs-groups">'+html+'</div>')
 }
 function resume(){
   const restore=A.classList.contains('rc-hub')
   A.classList.remove('rc-hub')
   hub.hidden=true
   if(live())trail()
   if(restore)window.scrollTo(0,pageY)
 }
 function classic(){
   ++seq
   A.classList.remove('rc-live','qcompact','qopen')
   resume()
 }
 function account(){
   if(who!==currentUser || !currentUser || A.style.display==='none'){
     classic()
     if(who&&who!==currentUser)previousSession=true
     starredDocs.clear()
     viewedDocs.length=0
     who=currentUser
     stars.clear()
     recent.length=0
     for(const el of [nav,head,bottom,hub,path])el.replaceChildren()
   }
   invite.hidden=previousSession||!currentUser||!roleRank(currentUser.role)
 }
 const watch=new MutationObserver(account)
 watch.observe(A,{attributes:true,attributeFilter:['style']})
 watch.observe($('topbar-username'),{childList:true})
 account()
 function guard(){
   if(typeof opDirty!=='undefined'&&opDirty || typeof mrDirty!=='undefined'&&mrDirty ||
     typeof crmDirty!=='undefined'&&crmDirty || $('dr-submit-btn')?.disabled || $('submit-btn')?.disabled)return true
   if(getActiveTabState()==='dailyreport'&&getDRViewModeState()!=='register'){
     return !!(drPendingPhotos.length || $('dr-photo-input')?.disabled ||
       Array.from(A.querySelectorAll('#dra-rows .dra-act,#dra-rows .dra-sys,#dra-rows .dra-kks')).some(el=>el.value) || $('dr-photo-input')?.files?.length ||
       ['system','activities','achievements','issues','plans'].some(id=>$('dr-'+id)?.value) ||
       draRows.some(r=>r.act||r.sys||r.kks) || $('dr-date')?.value!==drToday() ||
       $('dr-name')?.value!==currentUser.name)
   }
   if(getActiveTabState()==='new')return !!(pendingPhotos.length || $('photo-input')?.files?.length ||
      ['system','pid','kks','desc','action','deadline'].some(id=>$('f-'+id)?.value))
   return false
 }
 function stay(){
   resume()
   showToast('Finish the current entry and check that it was saved before changing pages.','error')
 }
 function later(valid,done){
   const n=seq
   let attempts=0
   function tick(){
     if(n!==seq || !live() || !currentUser || who!==currentUser)return
     if(valid())return done()
     if(++attempts<60)setTimeout(tick,100)
     else showToast('The page is still loading. Check the active page before continuing.','error')
   }
   setTimeout(tick,70)
 }
 function openCR(k){
   if(crmPage==='ed')return stay()
   if(getActiveTabState()!=='cr')$('tab-cr').click()
   later(()=>getActiveTabState()==='cr'&&$('crm-body')?.querySelector('.crm-cnt'),()=>{
     if(!allowed(k)||crmPage==='ed'||crmDirty)return
     if(k==='createcr'){
       const menu=$('crm-body').querySelector('.opr-menu')
       if(menu)menu.open=true
       return
     }
     if(k==='c.pending'){
       const records=crmMine()
       groupPage(k,'For my review',records.map((r,i)=>B('pending:'+i,r.no||'Request '+(i+1))).join('')||
         '<p class="rc-note">No requests in this queue.</p>')
       hub.querySelectorAll('[data-q^="pending:"]').forEach((el,i)=>el.addEventListener('click',()=>{
         if(live()&&allowed(k)&&!guard()&&crmMine().some(r=>r.k===records[i].k)){
           resume()
           crmOpen(records[i].k)
         }
       }))
       return
     }
     if(k==='c.review')return groupPage(k,'Review queues',B('queue-lead','O&M Lead')+B('queue-spv','SPV'))
     const cnt=k.slice(2)
     if(Object.hasOwn(CRM_CNT_F,cnt)){crmFlt={cnt};crmDash()}
   })
 }
 // All lists use the active session's already loaded records. No background loads.
 function docShelf(k){
   const docs=Array.isArray(allDocs)?allDocs.filter(d=>d&&d.id!=null&&!d.deleted_at):[]
   const list=k==='l.Recent'?viewedDocs.map(id=>docs.find(d=>d.id===id)).filter(Boolean):
     docs.filter(d=>k!=='l.Starred'||starredDocs.has(d.id))
   if(k==='l.History')list.sort((a,b)=>String(a.doc_no||a.title).localeCompare(String(b.doc_no||b.title))||
     String(b.upload_date||b.created_at||'').localeCompare(String(a.upload_date||a.created_at||'')))
   const html=list.map((d,i)=>'<div class="rc-doc">'+B('read-doc:'+i,[d.doc_no,d.title,d.revision,d.upload_date].filter(Boolean).join(' · ')||'Document')+
      B('star-doc:'+i,starredDocs.has(d.id)?'Unstar':'Star')+'</div>').join('')
   const note=k==='l.History'?'Revisions in the loaded document register. Open Documents to load the register.':'This session only. Open Revision history to pick a document.'
   groupPage(k,'Documents', '<p class="rc-note">'+note+'</p>'+html+(k==='l.History'?B('docs','Documents'):B('l.History','Revision history')))
   hub.querySelectorAll('.rc-doc').forEach((item,i)=>{
     const d=list[i]
     const valid=()=>live()&&who===currentUser&&allowed(k)&&Array.isArray(allDocs)&&allDocs.includes(d)&&!d.deleted_at
     item.children[0].onclick=async()=>{
       if(!valid()||guard())return stay()
       if(!/^[a-zA-Z0-9_-]+$/.test(String(d.id)))return
       const modal=$('doc-view-modal-bg')
       if(!modal||modal.classList.contains('show'))return
       await viewDoc(d.id)
       if(!valid()||!modal.classList.contains('show'))return
       const idx=viewedDocs.indexOf(d.id)
       if(idx!==-1)viewedDocs.splice(idx,1)
       viewedDocs.unshift(d.id)
       viewedDocs.length=Math.min(12,viewedDocs.length)
     }
     item.children[1].onclick=()=>{
       if(!valid())return
       if(starredDocs.has(d.id))starredDocs.delete(d.id)
       else starredDocs.add(d.id)
       docShelf(k)
     }
   })
 }
 function equipment(k){
   const trend=k==='@trend'
   const eq=(opEq||[]).filter(row=>row.code && row.active!==false)
   const showError=opErr||evErr||!opLoaded
   if(showError)return groupPage(k,'Records not ready','<p class="rc-note">Open Operations and check that readings and events have loaded.</p>'+B('o.events','Events'))
   const select='<label>Equipment <select id="rc-asset"><option value="">'+(trend?'All equipment':'Choose equipment')+'</option>'+
     eq.map((row,i)=>'<option value="'+i+'">'+E(evEqName(row.code))+'</option>').join('')+'</select></label>'
   const start=opAdd(opToday(),-62)
   const options=select+'<label>From <input id="rc-from" type="date" min="'+start+'" max="'+opToday()+'" value="'+start+'"></label>'+
     '<label>To <input id="rc-to" type="date" min="'+start+'" max="'+opToday()+'" value="'+opToday()+'"></label>'
   groupPage(k,'Loaded operations records','<div class="rc-fields">'+options+'</div><p class="rc-note">Recent records already loaded in Operations. The current day may be incomplete.</p><div id="rc-results" aria-live="polite"></div>'+B('o.events','Events')+B('o.hours','Running hours'))
   const out=$('rc-results')
   function draw(){
     if(!live()||who!==currentUser||!allowed(k))return
     const code=eq[$('rc-asset').value]?.code,from=$('rc-from').value,to=$('rc-to').value
     if(!trend&&!code){out.textContent='Choose an equipment code.';return}
     if(!from||!to||from>to||to>opToday()||from<start){out.textContent='Choose a range within the loaded period.';return}
     const events=opEv.filter(e=>!e.deleted_at&&(!code||e.equipment===code)&&evDate(e.event_at)>=from&&evDate(e.event_at)<=to)
     const line=(a,b)=>'<div class="rc-line"><span>'+E(a)+'</span><strong>'+E(b)+'</strong></div>'
     if(trend){
       const days=new Map()
       events.forEach(e=>{const day=evDate(e.event_at);days.set(day,(days.get(day)||0)+1)})
       out.innerHTML=line('Event records in range',events.length)+[...days.keys()].sort().reverse().map(d=>line(d,days.get(d))).join('')
     }else{
       const readings=opHrsOf(code).filter(r=>r.reading_date>=from&&r.reading_date<=to&&r.hours!=null).slice().sort((a,b)=>b.reading_date.localeCompare(a.reading_date))
       const latest=readings[0]
       out.innerHTML=line('Equipment',evEqName(code))+line('Last counter in range',latest?latest.hours+' h · '+latest.reading_date:'No reading')+
         line('Recent events in range',events.length)+events.map(e=>line(evWhen(e.event_at),e.kind||'Event')).join('')+
         (k==='x.1'?readings.map(r=>line(r.reading_date,r.hours+' h')).join(''):'')
     }
   }
   for(const field of hub.querySelectorAll('.rc-fields input,.rc-fields select'))field.addEventListener('change',draw)
   draw()
 }
 // Admin review tools are scoped to records already in the active session.
 // No reads from other accounts, background requests, restores or updates.
 function adminReview(k){
   const permitted=()=>live()&&currentUser===who&&isAdmin()&&allowed(k)
   if(!permitted())return
   const mode=Number(k.slice(2))
   const fmt=v=>String(v??'')
   const day=v=>{
     const value=fmt(v)
     if(/^\d{4}-\d{2}-\d{2}$/.test(value))return value
     const d=new Date(value)
     return Number.isFinite(+d)?new Date(+d+10800000).toISOString().slice(0,10):''
   }
   const reportRows=(allReportsCache||[]).filter(x=>x&&!x.deleted_at)
   const ticketRows=(ticketsCache||[]).filter(x=>x&&!x.deleted_at)
   const eventRows=(opEv||[]).filter(x=>x&&!x.deleted_at)
   const readings=(opRd||[]).filter(x=>x&&!x.deleted_at)
   const meters=(opMeters||[]).filter(x=>x&&x.code&&x.active!==false)
   const row=(date,area,id,info,state)=>[day(date),area,fmt(id),fmt(info),fmt(state)]
   const items=()=>[
     ...reportRows.map(r=>row(r.report_date,'Daily reports',r.report_no,r.system_worked||r.systems,'Recorded')),
     ...ticketRows.map(r=>row(r.date||r.created_at,'Punch List',r.no,r.system_name,r.status)),
     ...eventRows.map(r=>row(r.event_at,'Events',r.id,r.equipment,r.kind))]
   const notes={
     2:'Compare recorded readings with a range for this review only. No alarms or plant settings are changed.',
     3:'Review blank references, repeated numbers, missing dates and invalid readings in loaded lists. Open the relevant register to refresh.',
     4:'Choose fields to build a local report from loaded registers. The preview and download cover the filtered rows only.',
     5:'Records from the current Activity Log selection. Use Activity Log for more records and account filters.',
     6:'Deleted issues and clarifications from the loaded lists. Review only. The original modules keep their existing recovery controls.',
     7:'Device and local session information only. Service availability and backups need independent verification.'
   }
   const links={2:['o.meters'],3:['dailyreport-register','register','o.events'],4:['dailyreport-register','register','o.events'],5:['activity'],6:['o.issues','cr'],7:[]}
   let cols=['Day','Section','Reference','Description','Status'], rows=[], page=0
   const names=()=>[...new Set(rows.map(r=>r[1]))].filter(Boolean)
   if(mode===2)cols=['Day','Meter','Reading','Unit','Range check']
   if(mode===3){
     cols=['Day','Section','Reference','Field','Review']
     const seen=new Map()
     for(const [d,a,r] of items()){
       const id=r.trim().toUpperCase()
       if(!id)rows.push([d,a,'','Reference','Missing'])
       if(!d)rows.push([d,a,r,'Date','Missing'])
       const key=a+'|'+id
       if(id&&seen.has(key))rows.push([d,a,r,'Reference','Repeated'])
       if(id)seen.set(key,1)
     }
     for(const x of readings){
       if(x.value==null||!fmt(x.value).trim()||!Number.isFinite(Number(x.value)))
         rows.push(row(x.reading_date,'Daily Log',x.meter_code,'Reading','Missing or invalid'))
     }
   }
   if(mode===4)rows=items()
   if(mode===5){
     cols=['Day','Section','Account','Item','Action']
     rows=(alRows||[]).map(x=>row(x.at,x.area,x.user_name||x.username,x.entity_label,x.action))
   }
   if(mode===6)rows=[
     ...(isAll||[]).filter(x=>x.deleted_at).map(x=>row(x.deleted_at,'Major issues',x.no,x.title,'Deleted')),
     ...(crmIdx||[]).filter(x=>x.del).map(x=>row(x.deleted_at||x.delAt,'Clarifications',x.no,x.subject,'Deleted'))]
   if(mode===7){
     const state=(err,time)=>err?'Last load failed':time?'Loaded '+new Date(time).toLocaleString('en-GB',{timeZone:'Asia/Riyadh'}):'Not loaded'
     cols=['Check','Session status']
     rows=[['Browser network',navigator.onLine?'Online signal':'Offline signal'],
       ['Operations',state(opErr,opLoaded)],['Events',evErr?'Last load failed':eventRows.length+' loaded'],
       ['Daily reports',state(false,reportsLoadedAt)],['Punch List',state(false,ticketsLoadedAt)],
       ['Document register',state(false,docsLoadedAt)],['Issues',state(isErr,isLoaded)],
       ['Daily report submission',$('dr-submit-btn')?.disabled?'In progress':'No active submission in this form']]
   }
   const option=(v,t)=>'<option value="'+E(v)+'">'+E(t)+'</option>'
   const search=mode===7?'':'<label>Search<input id="ra-search" type="search" autocomplete="off" maxlength="90"></label>'
   const fields=mode===2?'<label>Meter<select id="ra-meter">'+option('','Select meter')+meters.map((m,i)=>option(String(i),[m.code,m.name,m.unit].filter(Boolean).join(' · '))).join('')+'</select></label>'+
     '<label>Low<input id="ra-low" type="number" step="any"></label><label>High<input id="ra-high" type="number" step="any"></label>':
     mode===7?'':'<label>Section<select id="ra-area">'+option('','All sections')+names().map(a=>option(a,a)).join('')+'</select></label>'
   const dates=mode===7?'':'<label>From<input type="date" id="ra-from"></label><label>To<input type="date" id="ra-to"></label>'
   const pick=mode!==4?'':'<div class="ra-fields"><label>Report title<input id="ra-title" maxlength="70" value="Activity report"></label>'+
     cols.map((c,i)=>'<label><input type="checkbox" checked data-col="'+i+'"> '+E(c)+'</label>').join('')+'<button type="button" id="ra-export">Download CSV</button></div>'
   mark(pageFor(k)[0])
   show(title(k),'Admin · Session review','<section id="rc-admin" class="hs-group"><div class="ra-body"><p>'+E(notes[mode])+'</p>'+
     '<div class="ra-fields">'+search+fields+dates+'</div>'+pick+'<p id="ra-count" role="status"></p>'+
     '<div id="ra-scroll" tabindex="0" role="region" aria-label="Results"><table id="ra-results"></table></div>'+
     '<div class="ra-actions"><button type="button" id="ra-prev">Previous</button><button type="button" id="ra-next">Next</button>'+
     links[mode].map(id=>B(id,title(id))).join('')+'</div></div></section>')
   const root=$('rc-admin'), get=id=>root.querySelector('#ra-'+id)
   let displayed=[],headers=[]
   function render(){
     if(!permitted()||!root.isConnected)return
     const start=get('from')?.value,end=get('to')?.value,area=get('area')?.value,q=get('search')?.value.trim().toLowerCase()
     let issue=start&&end&&start>end?'Check the date range.':''
     if(mode===2){
       const m=meters[get('meter').value],lo=get('low').valueAsNumber,hi=get('high').valueAsNumber
       if(!m||!Number.isFinite(lo)||!Number.isFinite(hi)||hi<=lo)issue='Select a meter and enter a valid range.'
       rows=issue?[]:readings.filter(x=>x.meter_code===m.code).map(x=>{
         const v=Number(x.value)
         const status=x.value==null||!fmt(x.value).trim()||!Number.isFinite(v)?'Missing':v<lo?'Below':v>hi?'Above':'Within'
         return row(x.reading_date,m.code,x.value,m.unit,status)
       })
     }
     const selected=mode===4?Array.from(root.querySelectorAll('[data-col]:checked'),e=>Number(e.dataset.col)):cols.map((_,i)=>i)
     if(!selected.length)issue='Select at least one field.'
     headers=selected.map(i=>cols[i])
     displayed=issue?[]:rows.filter(r=>(!q||r.join(' ').toLowerCase().includes(q))&&(!area||r[1]===area)&&
       (!start||r[0]>=start)&&(!end||r[0]&&r[0]<=end)).map(r=>selected.map(i=>r[i]))
     const at=page*20
     get('count').textContent=issue||(displayed.length?(at+1)+'–'+Math.min(at+20,displayed.length)+' of '+displayed.length+' loaded results':'No matching records in the current lists.')
     const line=(r,tag)=>'<tr>'+r.map(c=>'<'+tag+'>'+E(fmt(c))+'</'+tag+'>').join('')+'</tr>'
     get('results').innerHTML=issue?'':'<thead>'+line(headers,'th')+'</thead><tbody>'+displayed.slice(at,at+20).map(r=>line(r,'td')).join('')+'</tbody>'
     get('prev').disabled=page===0
     get('next').disabled=at+20>=displayed.length
     if(get('export'))get('export').disabled=!displayed.length
   }
   root.addEventListener('input',()=>{page=0;render()})
   root.addEventListener('change',()=>{page=0;render()})
   get('prev').onclick=()=>{if(page>0)page--;render()}
   get('next').onclick=()=>{if((page+1)*20<displayed.length)page++;render()}
   if(mode===4)get('export').onclick=()=>{
     if(!permitted()||!root.isConnected||!displayed.length)return
     const protect=value=>{
       const s=fmt(value).replace(/[\r\n\t]+/g,' ')
       return '"'+(/^\s*[=+@-]/.test(s)?"'":'')+s.replace(/"/g,'""')+'"'
     }
     const csv=[headers,...displayed].map(r=>r.map(protect).join(',')).join('\r\n')
     const url=URL.createObjectURL(new Blob(['\ufeff',csv],{type:'text/csv;charset=utf-8'}))
     const a=document.createElement('a')
     a.href=url
     a.download=(get('title').value.trim().replace(/[^a-zA-Z0-9 _-]/g,'_')||'Activity')+'.csv'
     a.click()
     setTimeout(()=>URL.revokeObjectURL(url),3000)
   }
   render()
 }
 function route(id){
   if(!allowed(id)||held.has(id))return
   const k=shortcuts[id]||id
   if(!allowed(k))return
   if(/^x\.[2-7]$/.test(k))return adminReview(k)
   if(k==='profile')return groupPage(k,currentUser.name,B('password','Change password')+B('@preferences','Preferences')+B('logout','Log out'))
   if(k==='@preferences')return groupPage(k,'Text and layout',B('smaller','Smaller text')+B('larger','Larger text')+B('classic','Classic layout'))
   if(k==='favorites')return groupPage(k,'Pinned this session',list([...stars]))
   if(k==='recent')return groupPage(k,'Opened this session',list(recent))
   if(k==='@home')return show(title(k),'Personal','<div class="hs-groups">'+box('Pinned this session',list([...stars]))+box('Recent',list(recent))+'</div>')
   if(k==='alerts')return groupPage(k,'Review queues',list(['approvals','c.pending','c.Overdue','o.issues']))
   if(['l.History','l.Starred','l.Recent'].includes(k))return docShelf(k)
   if(['@trend','@asset','x.1'].includes(k))return equipment(k)
   if(k==='lookup')return guard()?stay():gsOpen()
   if(nativeKey()===k && k!=='cr' && k!=='docs')return resume()
   if(guard())return stay()
   resume()
   if(k.startsWith('o.')){
     const p=k.slice(2)
     if(!OP_PAGES.some(x=>x[0]===p))return
     if(getActiveTabState()==='ops')opGo(p)
     else{opPage=p;opLogEdit=false;switchTab('ops')}
   }else if(k.startsWith('m.'))mrGoSafe(k.slice(2))
   else if(k==='backups'||k==='activity')navPick('users',k==='backups'?'sm-panel':'al-body')
   else if(k==='createcr'||k.startsWith('c.'))openCR(k)
   else if(k==='docs'||Object.hasOwn(docFilters,k)){
     const [cat,q]=docFilters[k]||['','']
     $('doc-filter-system').value=''
     $('doc-filter-cat').value=cat
     $('doc-search').value=q
     if(getActiveTabState()!=='docs')$('tab-docs').click()
     later(()=>getActiveTabState()==='docs'&&!docsLoadingPromise,()=>{if($('doc-filter-cat').value===cat&&$('doc-search').value===q)filterDocs()})
   }else if(nativeTab[k])$(nativeTab[k]).click()
   else return
   const i=recent.indexOf(k)
   if(i>=0)recent.splice(i,1)
   recent.unshift(k)
   recent.length=Math.min(recent.length,10)
   trail()
 }
 function action(k){
   if(!currentUser||currentUser!==who||!live())return
   if(k==='menu'){
     if(!mobile.matches)A.classList.toggle('qcompact')
     else head.querySelector('[data-q=menu]').setAttribute('aria-expanded',String(A.classList.toggle('qopen')))
     return
   }
   dismiss()
   ++seq
   if(k==='close')return
   if(k==='classic')return classic()
   if(k==='resume')return resume()
   if(k.startsWith('section:'))return section(k.slice(8))
   if(k==='search')return guard()?stay():gsOpen()
   if(k==='quick'&&opCanEnter())return groupPage('','Create',list(['dailyreport-new','new','createcr']))
   if(k==='pin'){
     const n=nativeKey()
     if(allowed(n))stars.has(n)?stars.delete(n):stars.add(n)
     return trail()
   }
   if(k==='logout')return guard()?stay():doLogout()
   if(k==='password')return pwOpen(false)
   if(k==='smaller'||k==='larger')return uxSetZoom(k==='larger'?1:-1)
   if((k==='queue-lead'||k==='queue-spv')&&getActiveTabState()==='cr'&&crmPage==='dash'&&allowed('c.review')){
     if(guard())return stay()
     crmFlt={cnt:k==='queue-lead'?'O&M Lead':'SPV'}
     resume()
     return crmDash()
   }
   route(k)
 }
 function safe(fn){
   try{fn()}catch{classic();showToast('Preview paused. The classic page is still open.','error')}
 }
 invite.addEventListener('click',()=>safe(()=>{
   account()
   if(invite.hidden)return
   paint()
   A.classList.add('rc-live')
   trail()
   section('home')
 }))
 for(const el of [nav,head,bottom,path,hub,shade])el.addEventListener('click',e=>{
   const b=e.target.closest('[data-q]')
   if(b&&!b.disabled)safe(()=>action(b.dataset.q))
 })
 document.addEventListener('keydown',e=>{
   if(!live()||e.key!=='Escape')return
   if(A.classList.contains('qopen'))dismiss()
   else if(A.classList.contains('rc-hub'))resume()
 })
 mobile.addEventListener('change',dismiss)
})()
