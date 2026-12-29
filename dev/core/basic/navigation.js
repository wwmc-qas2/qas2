;(()=>{
 const $=id=>document.getElementById(id),L=CoreLocal,E=v=>escapeHtml(String(v??'')),A=$('main-app'),el=(tag,id)=>Object.assign(document.createElement(tag),{id})
 const nav=el('aside','qn'),head=el('header','qh'),bottom=el('nav','qb'),path=el('div','qp'),pop=el('dialog','qm'),shade=el('button','qs')
 for(const x of [nav,head,bottom,path,pop,shade])x.className='no-print'
 A.prepend(nav,head,bottom,shade,pop);A.querySelector('.content').before(path)
 shade.setAttribute('aria-label','Close navigation')
 const icons={
 menu:'M3 6h18M3 12h18M3 18h18',home:'M3 10l9-7 9 7v11h-7v-7h-4v7H3Z',ops:'M2 12h5l3-8 4 16 3-8h5',punch:'M8 3h8v4H8ZM8 5H4v16h16V5h-4M8 14l3 3 5-6',reports:'M4 21V3h11l5 5v13ZM8 16v-4m4 4V8m4 8v-6',cr:'M3 4h18v13H9l-6 4ZM7 9h10M7 13h6',lib:'M3 5h7l3 3h8v12H3Z',gear:'M4 4h6v6H4ZM14 4h6v6h-6ZM4 14h6v6H4ZM14 14h6v6h-6Z',sys:'M3 6h18M3 12h18M3 18h18M8 3v6m8 0v6m-6 0v6',search:'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0Zm-2 5 6 6',plus:'M12 4v16M4 12h16',star:'M12 2l3 7 7 1-5 5 1 7-6-4-6 4 1-7-5-5 7-1Z',clock:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM12 6v6l4 2',bell:'M5 10a7 7 0 0 1 14 0v4l2 3H3l2-3ZM10 20h4',profile:'M16 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0ZM4 21a8 7 0 0 1 16 0'}
 const icon=k=>icons[k]?'<svg aria-hidden="true" viewBox="0 0 24 24"><path d="'+icons[k]+'"/></svg>':''
 const B=(k,t,i='',label=t)=>'<button type="button" data-q="'+E(k)+'" title="'+E(label)+'" aria-label="'+E(label)+'">'+icon(i)+'<span>'+E(t)+'</span></button>'
 const storage=k=>'qa.shell.'+currentUser.username+'.'+k
 const read=(k,d=[])=>{try{return JSON.parse(localStorage.getItem(storage(k)))??d}catch{return d}}
 const write=(k,v)=>{try{localStorage.setItem(storage(k),JSON.stringify(v))}catch{showToast('Preference could not be stored.','error')}}
 let routes={},user='',last='',tabs=[],positions={},locked=false
 const hub=el('section','section-hub'),tools=el('section','extra-tools')
 hub.className=tools.className='no-print';hub.hidden=tools.hidden=true
 hub.setAttribute('aria-label','Section overview');tools.setAttribute('aria-label','More options')
 head.after(tools);path.after(hub)
 let sections=[],section='',overview=false,previousY=0
 function mark(id){
   for(const b of nav.querySelectorAll('[data-q]')){
     if(b.dataset.q==='section:'+id)b.setAttribute('aria-current','page')
     else b.removeAttribute('aria-current')
   }
 }
 function more(open){
   tools.hidden=!open
   head.querySelector('[data-q=more]')?.setAttribute('aria-expanded',String(open))
 }
 function reveal(){
   if(!overview)return
   overview=false;hub.hidden=true;A.classList.remove('section-open')
   mark(routes[key()]?.section)
 }
 function displaySection(id,focus=true){
   const s=sections.find(p=>p.id===id)
   if(!s)return
   if(!overview)previousY=window.scrollY
   overview=true;section=id;hub.hidden=false;A.classList.add('section-open')
   more(false);mark(id)
   const counts=CoreSections.counts()
   const groups=s.groups.map((g,i)=>'<section class="hs-group"><h2><span>'+String(i+1).padStart(2,'0')+'</span>'+E(g.name)+'</h2><div class="hs-list">'+g.items.map(({k,label,note})=>{
     const stat=counts[k]
     return '<button type="button" data-q="'+E(k)+'"><span><strong>'+E(label)+'</strong>'+(note?'<small>'+E(note)+'</small>':'')+'</span>'+(stat?'<em class="'+(stat[0]&&['due','overdue','remaining'].includes(stat[1])?'attention':'')+'">'+stat[0]+' '+E(stat[1])+'</em>':'')+'<svg viewBox="0 0 20 20" aria-hidden="true"><path d="m7 4 6 6-6 6"/></svg></button>'
   }).join('')+'</div></section>').join('')
   const within=hub.contains(document.activeElement)?document.activeElement.dataset?.q:null
   const html='<div class="hs-title"><div><small>QASSIM 2 &nbsp; / &nbsp; '+E(s.title.toUpperCase())+'</small><h1 tabindex="-1">'+E(s.heading)+'</h1></div>'+B('resume','Resume · '+(routes[key()]?.n||'Last page'))+'</div>'+CorePolish.overview(id,counts,routes)+'<div class="hs-groups">'+groups+'</div>'
   if(hub._html!==html){hub.innerHTML=html;hub._html=html}
   if(focus){hub.querySelector('h1').focus({preventScroll:true});window.scrollTo(0,0)}
   else if(within)Array.from(hub.querySelectorAll('button')).find(b=>b.dataset.q===within)?.focus({preventScroll:true})
 }
 const originalSwitch=window.switchTab
 window.switchTab=function(tab){
   const result=originalSwitch.apply(this,arguments)
   if(getActiveTabState()===tab.split('-')[0])reveal()
   return result
 }
 function launch(id){
   if(!sections.some(s=>s.id===id))return
   if(!overview||section!==id)history.pushState({...history.state,coreSection:id},'')
   displaySection(id)
 }
 window.addEventListener('popstate',e=>{
   if(!currentUser)return
   if(e.state?.coreSection||overview){
     e.stopImmediatePropagation();close()
     if(e.state?.coreSection)displaySection(e.state.coreSection)
     else {reveal();sync();window.scrollTo(0,previousY)}
   }
 },true)
 function build(){
   const s=isSupervisor(),admin=isAdmin(),edit=opCanEnter()
   const groups=[
     ['home','Overview',[['dashboard','Plant dashboard'],['alerts','Pending actions']]],
     ['ops','Operations',OP_PAGES.filter(([k])=>k!=='setup'||opCanSetup()).map(([k,n])=>['o.'+k,n])],
     ['punch','Punch List',isViewer()?[]:[['register','Register & KPIs'],['new','New punch'],s&&['approvals','Approvals'],s&&['import','Import Excel'],s&&['names','System names']]],
     ['reports','Reports',[edit&&['dailyreport-new','New daily report'],edit&&['dailyreport-register','Daily archive'],s&&['m.report','Monthly report'],...(s?[...MR_GROUPS.slice(1),['ops','Operations log'],['staff','Staff register'],['cr','CR cases'],['equip','Equipment hours'],['annex','Annexures']].map(([k,n])=>['m.'+k,n]):[]),admin&&['x.4','Report builder']]],
     ['cr','Clarifications',[['cr','CR register'],edit&&['createcr','New CR'],['c.pending','My approvals'],['c.review','Pending review'],...['Draft','With EPC','EPC Response','Overdue','Closed'].map(k=>['c.'+k,k])]],
     ['lib','Library',[['docs','Documents'],['om','O&M library'],...['SOP','WI','Drawings','History','Starred','Recent'].map(k=>['l.'+k,k])]],
     ['gear','Equipment',[['lookup','Equipment search'],admin&&['x.1','Equipment history'],['o.hours','Running hours'],['o.issues','Related issues'],['o.pid','P&ID search']]],
     ['sys','System',[admin&&['users','Manage users'],admin&&['activity','Activity log'],admin&&['backups','Storage & backups'],...(admin?[['x.2','Smart alerts'],['x.3','Data validation'],['x.5','Audit trail'],['x.6','Recycle bin'],['x.7','System health']]:[]),['profile','My profile']]]
   ]
   routes={}
   for(const [,title,items] of groups)for(const [k,n] of items.filter(Boolean))routes[k]??={title,n}
   sections=CoreSections.sections(routes)
   nav.innerHTML='<div class="qbrand"><b>CORE</b><small>QASSIM 2 &nbsp; / &nbsp; DEV</small></div><div class="hs-nav">'+sections.map(s=>B('section:'+s.id,s.title,s.id)).join('')+'</div>'
   nav.setAttribute('aria-label','Main sections')
   tools.append($('cdbar'),$('core-state'))
   head.innerHTML=B('menu','','menu','Toggle navigation')+B('search','Search CORE','search')+B('quick','Create','plus')+B('more','More options')+B('alerts','','bell','Notifications')+B('profile',currentUser.username,'profile')
   bottom.innerHTML=B('section:home','Home','home')+B('section:ops','Operations','ops')+(edit?B('quick','Create','plus'):B('search','Search','search'))+B('alerts','Alerts','bell')+B('menu','More','menu')
   head.querySelector('[data-q=more]').setAttribute('aria-controls','extra-tools')
   head.insertAdjacentHTML('afterbegin','<small class="hs-mode">LOCAL DEV</small>')
   more(false)
   if(!edit)head.querySelector('[data-q=quick]').remove()
   A.classList.toggle('qcompact',!!read('compact',false))
 }
 const key=()=>{let t=getActiveTabState();if(t==='cr'&&crmPage!=='ed'&&routes['c.'+crmFlt.cnt])return 'c.'+crmFlt.cnt;if(t==='docs'&&routes['l.'+window.CorePages?.category])return 'l.'+CorePages.category;return t==='ops'?'o.'+opPage:t==='monthly'?'m.'+(mrPage==='sections'?mrOpenGrp:mrPage==='registers'?mrReg:mrPage):t==='dailyreport'?'dailyreport-'+getDRViewModeState():t}
 function alerts(){
   const d=CoreRules.day(),list=[]
   const add=(k,n,v)=>{if(n)list.push([k,n+' · '+v])}
   if(!isViewer())add('register',(L.rows.qas2_tickets||[]).filter(x=>x.deadline&&x.deadline<d&&!/^closed$/i.test(x.status)).length,'Overdue punches')
   add('c.Overdue',(L.rows.qas2_op_settings?.find(x=>x.key==='crm_index')?.value||[]).filter(x=>!x.del&&crmOverdue(x)).length,'Overdue clarifications')
   add('o.co',opGroups.filter(g=>['late','today'].includes(opDue(g,d).state)).length,'Changeovers due')
   add('o.issues',(L.rows.qas2_issues||[]).filter(x=>!x.deleted_at&&!/resolved|closed/i.test(x.status)).length,'Open major issues')
   add('c.pending',crmMine().length,'Waiting for your approval')
   if(isSupervisor())add('approvals',Number($('pl-approval-count').textContent),'Punch approvals')
   return list
 }
 function sync(){
   if(!currentUser||L.session!==currentUser.username){user='';if(pop.open)pop.close();return}
   if(user!==L.session){
     user=L.session;last='';tabs=[];positions={};build()
     if(!JSON.parse(localStorage.getItem('desk.'+user+'.prefs')||'{}').start)displaySection('home',false)
   }
   const k=key(),r=routes[k]||{title:'CORE',n:getActiveTabState()}
   if(k!==last){
     last=k
     if(routes[k]){
       write('recent',[k,...read('recent').filter(a=>a!==k)].slice(0,12))
       if(!tabs.includes(k))tabs=[...tabs,k].slice(-6)
     }
   }
   if(overview)displaySection(section,false)
   else mark(r.section)
   const fav=read('favorites').includes(k)
   path.innerHTML='<div>'+B('section:'+(r.section||'home'),'‹ '+r.title)+' / <strong>'+E(r.n)+'</strong>'+B('pin',fav?'★':'☆','',fav?'Remove favorite':'Save favorite')+'</div>'
   if(k!=='users'){
     const action=({register:'new','dailyreport-register':'dailyreport-new',dashboard:'register','o.dash':'o.meters',cr:crmPage==='ed'?'':'createcr'})[k]
     const health=L.health
     const state=health.failure?'Check local storage':health.pending?health.pending+' pending':L.saved?'Last local save · '+new Date(L.saved).toLocaleTimeString('en-GB',{timeZone:'Asia/Riyadh'}):'Local preview'
     path.firstChild.insertAdjacentHTML('beforeend','<small role="status" class="p-state">'+E(state)+'</small>'+(routes[action]?B(action,routes[action].n):''))
   }
   let shortcuts=$('hs-shortcuts')
   if(!shortcuts){shortcuts=el('div','hs-shortcuts');shortcuts.className='qtabs';tools.prepend(shortcuts)}
   shortcuts.innerHTML=B('favorites','Favorites')+B('recent','Recent pages')+tabs.map(x=>'<div class="'+(x===k?'qon':'')+'">'+B(x,routes[x].n)+B('drop.'+x,'×','','Close shortcut')+'</div>').join('')
   const total=window.CoreDesk?CoreDesk.unread():0
   for(const b of [head,bottom])b.querySelector('[data-q=alerts]').dataset.count=total||''
 }
 function dialog(title,body){
   pop.innerHTML='<header><strong>'+E(title)+'</strong>'+B('close','×','','Close')+'</header><section>'+body+'</section>'
   if(!pop.open)pop.showModal()
 }
 function close(){A.classList.remove('qopen');if(pop.open)pop.close()}
 const event=()=>{if(opCanEnter()&&getActiveTabState()==='ops'&&opPage==='events')evEdit()}
 async function go(k){
   if(!currentUser||locked)return
   if(k==='menu'){
     more(false)
     if(matchMedia('(max-width: 980px)').matches)A.classList.toggle('qopen')
     else write('compact',A.classList.toggle('qcompact'))
     return
   }
   if(k==='more'){more(tools.hidden);A.classList.remove('qopen');return}
   close();more(false)
   if(k.startsWith('section:'))return launch(k.slice(8))
   if(k==='resume'){reveal();sync();window.scrollTo(0,previousY);return}
   if(k[0]==='@'){
     if(k==='@asset')return CoreDesk.profile(CoreLocal.rows.qas2_mr_equipment?.[0]?.code||'')
     if(k==='@home'||k==='@preferences')return CoreDesk.show(k.slice(1))
     const type={'@meters':'op_hours','@faults':'issues','@related':'op_events','@trend':'op_events'}[k]
     if(type)return CoreDesk.openList(type,k==='@trend')
     return
   }
   if(k==='close')return
   if(k==='pin'){const list=read('favorites');write('favorites',list.includes(last)?list.filter(x=>x!==last):[...list,last]);return sync()}
   if(k.startsWith('drop.')){tabs=tabs.filter(x=>x!==k.slice(5));return sync()}
   if(['recent','favorites'].includes(k))return dialog(k==='favorites'?'Favorites':'Recent pages',read(k).filter(x=>routes[x]).map(x=>B(x,routes[x].title+' / '+routes[x].n)).join('')||'Use the star beside a page title to save it.')
   if(k==='quick'&&opCanEnter())return dialog('Quick create',B('new','New punch')+B('addevent','Log event')+B('dailyreport-new','Daily report')+B('createcr','New clarification'))
   if(k==='profile')return dialog(currentUser.name,E(currentUser.username+' · '+currentUser.role)+B('theme','Switch day / night')+B('larger','Larger text')+B('smaller','Smaller text')+B('password','Change my password')+B('logout','Sign out'))
   if(k==='password')return pwOpen(false)
   if(k==='logout')return doLogout()
   if(k==='theme')return document.querySelector('[data-core=theme]').click()
   if(k==='larger'||k==='smaller')return uxSetZoom(k==='larger'?1:-1)
   if(k==='alerts')return CoreDesk.show('notifications')
   if(k==='lookup')return CorePages.equipment()
   if(k==='search')return isAdmin()?CoreExplore(0):gsOpen()
   if(k.startsWith('x.')&&routes[k]&&isAdmin())return CoreExplore(+k.slice(2))
   if(k==='import'&&isSupervisor())return pliOpen()
   if(k==='names'&&isSupervisor())return snOpen()
   if(k==='addevent'&&opCanEnter()){await go('o.events');return event()}
   if(k.startsWith('project.')&&opCanEnter()&&getActiveTabState()==='cr')return crmNew(k.slice(8))
   if(k.startsWith('case.')&&getActiveTabState()==='cr')return crmOpen(k.slice(5))
   if(!routes[k])return
   const old=key(),p=k.slice(2),target=k.startsWith('o.')?'ops':k.startsWith('m.')?'monthly':k.startsWith('c.')||k==='createcr'?'cr':k.startsWith('l.')?'docs':['backups','activity'].includes(k)?'users':k
   positions[old]=overview?previousY:scrollY
   if(target==='monthly'&&old.startsWith('m.')&&(mrDirty||anxDirty.size)&&old!==k&&!confirm('Leave unsaved monthly changes?'))return
   if(old!==k&&!(target==='ops'&&old.startsWith('o.'))&&!(target==='monthly'&&old.startsWith('m.')))switchTab(target)
   if(getActiveTabState()!==target.split('-')[0]||target.startsWith('dailyreport-')&&key()!==target)return
   if(target==='ops'){if(opPage!==p)opGo(p);if(opPage!==p)return}
   if(target==='monthly'&&old!==k)mrGo(p)
   reveal()
   if(target==='cr'){
     if(crmPage==='ed'){crmBack();if(crmPage==='ed')return}
     locked=true
     try{
       await crmRender()
       if(getActiveTabState()!=='cr')return
       if(k==='createcr')return dialog('Select project',Object.entries(crmCfg.projects).map(([x,v])=>B('project.'+x,v.name||v.short||x)).join(''))
       if(p==='review')return dialog('Pending review',crmRows().filter(x=>['O&M Lead Review','SPV Review'].includes(x.status)).map(x=>B('case.'+x.k,x.no+' · '+x.status+' · '+x.subject)).join('')||'No requests under review.')
       if(p==='pending')return dialog('My approvals',crmMine().map(x=>B('case.'+x.k,x.no+' · '+x.subject)).join('')||'No requests waiting for you.')
       crmFlt={cnt:k==='cr'?'':p};crmDash()
     }finally{locked=false;sync()}
   }
   if(target==='docs'){$('view-docs').querySelector('.p-switch button')?.click();CorePages.library(k==='docs'?'All':p)}
   sync()
   const anchor=k==='activity'?'al-body':k==='backups'?'sm-panel':''
   const next=key()
   setTimeout(()=>{if(key()===next){if(anchor)$(anchor)?.scrollIntoView({block:'center'});else window.scrollTo(0,positions[next]||0)}},220)
 }
 for(const area of [head,nav,bottom,pop,path,hub,tools])area.onclick=e=>{const b=e.target.closest('[data-q]');if(b)go(b.dataset.q).catch(err=>showToast(err.message,'error'))}
 tools.addEventListener('click',e=>{if(e.target.closest('[data-d],#core-explore'))more(false)})
 document.addEventListener('click',e=>{if(!tools.hidden&&!tools.contains(e.target)&&!e.target.closest('#qh [data-q=more]'))more(false)})
 shade.onclick=close
 document.addEventListener('keydown',e=>{if(e.key==='Escape'){close();more(false)}if((e.ctrlKey||e.metaKey)&&e.key==='k'&&currentUser){e.preventDefault();go('search')}})
 let task
 const draw=()=>{clearTimeout(task);task=setTimeout(sync,70)}
 const observer=new MutationObserver(draw)
 for(const view of document.querySelectorAll('.view'))observer.observe(view,{attributes:true,attributeFilter:['class']})
 for(const id of ['op-pages','mr-body','topbar-username','dr-entry-pane','pl-approval-count','crm-body'])if($(id))observer.observe($(id),{childList:true,attributes:true,attributeFilter:['style']})
 for(const type of ['core-sync','core-saved'])window.addEventListener(type,draw)
 window.CoreNav={go,sync,dialog,key,alerts,routes:()=>routes}
})()
