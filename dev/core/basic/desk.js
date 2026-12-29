const CoreDesk=(()=>{
 const L=CoreLocal,N=CoreNav,D=CoreRecords,R=CoreRules,E=s=>escapeHtml(String(s??'')),$=s=>document.getElementById(s)
 const menus={home:'My dashboard',find:'Filter & compare',drafts:'Open editors',quality:'Data quality',notifications:'Notifications',preferences:'Preferences',help:'Page guide',commands:'Commands'}
 const box=document.createElement('dialog'),bar=document.createElement('div')
 box.id='cd';box.className='no-print';box.setAttribute('aria-label','CORE tools')
 bar.id='cdbar';bar.className='no-print'
 $('main-app').append(box);$('qp').after(bar)
 const B=(k,label,c='')=>'<button type="button" class="'+c+'" data-d="'+E(k)+'">'+E(label)+'</button>'
 const grid=s=>'<div class="cd-grid">'+s+'</div>',band=s=>'<div class="cd-band">'+s+'</div>'
 const text=(id,v,placeholder,type='text')=>'<input type="'+type+'" id="cd-'+id+'" aria-label="'+E(placeholder)+'" value="'+E(v)+'" placeholder="'+E(placeholder)+'">'
 const opts=(key,v,options,label)=>'<select aria-label="'+E(label)+'" id="cd-'+key+'">'+Object.entries(options).map(([k,t])=>'<option value="'+E(k)+'" '+(String(v)===k?'selected':'')+'>'+E(t)+'</option>').join('')+'</select>'
 const get=(k,f)=>{try{return JSON.parse(localStorage.getItem('desk.'+L.session+'.'+k))??f}catch{return f}}
 const put=(k,v)=>{try{localStorage.setItem('desk.'+L.session+'.'+k,JSON.stringify(v));return true}catch{return false}}
 const ready=()=>currentUser&&currentUser.username===L.session
 const safeType=t=>D.types().includes(t)?t:D.types()[0]
 const choices=()=>Object.fromEntries(D.types().map(k=>[k,D.names[k]]))
 const nav=()=>Object.entries(menus).map(([k,v])=>B('show:'+k,v,k===mode?'active':'')).join('')
 const idOf=(t,id)=>t+':'+id
 const item=(t,id)=>D.list(t).find(r=>String(r.id)===String(id))
 let mode='',user='',drafts={},active='',split=false,panels=[],tag='',span=7,metric='op_events',offset=0
 const fresh=t=>({type:safeType(t),q:'',status:'',owner:'',priority:'',from:'',until:'',page:0})
 function reset(){
   user=L.session;mode='';drafts=get('drafts',{});active=Object.keys(drafts)[0]||'';split=false;tag=''
   panels=[fresh('tickets'),fresh('op_events')];metric='op_events';span=7
   const p=get('prefs',{})
   $('main-app').classList.toggle('dense',!!p.dense)
   if(p.zoom!=null)uxApplyZoom(+p.zoom)
   bar.innerHTML=B('show:commands','⌘ Commands · Alt K')+B('show:home','My dashboard')+B('show:find','Filter & compare')+B('show:drafts','Editors')+B('show:quality','Data quality')+B('show:help','Help')+B('show:preferences','Preferences')
   if(active)bar.querySelector('[data-d="show:drafts"]').textContent='Resume drafts ('+Object.keys(drafts).length+')'
 }
 function notices(){
   if(!ready())return []
   const list=[],day=R.day()
   for(const t of ['tickets','cr','issues']){
     for(const v of D.list(t)){
       const x=v.x
       if(t==='tickets'&&(!x.deadline||x.deadline>=day||/^closed$/i.test(x.status)))continue
       if(t==='cr'&&!crmOverdue(x)&&!crmMine().some(r=>r.k===x.k))continue
       if(t==='issues'&&/resolved|closed/i.test(x.status))continue
       const label=t==='tickets'?'Overdue punch':t==='cr'?crmOverdue(x)?'Overdue CR':'Review requested':'Open issue'
       list.push({key:JSON.stringify([t,v.id,x.status,x.deadline,x.due,x.updated_at,x.last_update_at]),label:label+' · '+v.label,action:'record:'+idOf(t,v.id)})
     }
   }
   for(const [k,label] of N.alerts().filter(([k])=>['o.co','approvals'].includes(k)))list.push({key:day+k+label,label,action:'go:'+k})
   return list
 }
 const unread=()=>{const seen=new Set(get('read',[]));return notices().filter(n=>!seen.has(n.key)).length}
 function notificationPage(){
   const read=get('read',[]),notes=notices()
   return band('<b>'+unread()+' unread</b>'+B('allread','Mark all read'))+notes.map((n,i)=>band(B(n.action,n.label,read.includes(n.key)?'':'hot')+B('read:'+i,read.includes(n.key)?'Mark unread':'Mark read'))).join('')||'No notices'
 }
 function dashboard(){
   const prefs=get('prefs',{}),types=D.types().filter(k=>!(prefs.hide||[]).includes(k))
   const day=R.day(),start=R.add(day,1-span)
   const counts=new Map()
   for(const v of D.list(metric))if(v.date>=start&&v.date<=day)counts.set(v.date,(counts.get(v.date)||0)+1)
   const high=Math.max(1,...counts.values())
   return grid(types.map(t=>B('metric:'+t,D.names[t]+' · '+D.list(t).length,t===metric?'active':'')).join(''))+
     band('<b>'+E(D.names[metric])+' · records by date</b>'+[7,14,30].map(n=>B('span:'+n,n+' days',span===n?'active':'')).join(''))+
     '<div class="cd-chart">'+Array.from({length:span},(_,i)=>{
       const d=R.add(start,i),n=counts.get(d)||0
       return '<button type="button" title="'+d+' · '+n+'" data-d="date:'+d+'">'+n+'<i style="height:'+Math.max(3,n/high*110)+'px"></i><small>'+d.slice(5)+'</small></button>'
     }).join('')+'</div><p>Choose a bar to open its records. Undated entries are excluded from the chart.</p>'+B('browse:'+metric,'View all '+D.names[metric])
 }
 function row(v){
   const k=idOf(v.t,v.id),label=v.equipment[0]
   return '<article><b>'+E(v.label)+'</b> <small>'+E(v.date)+' · '+E(v.x.status)+'</small><p>'+E(v.detail.slice(0,240))+'</p>'+band(B('record:'+k,'Details')+(L.allow(v.t)?B('edit:'+k,'Edit'):'')+(label?B('profile:'+label,label):''))+'</article>'
 }
 function results(i){
   const f=panels[i]
   if(f.from&&f.until&&f.from>f.until)return '<p>Check the date range.</p>'
   const list=D.filter(D.list(f.type),f),n=f.page*15
   return band('<strong>'+list.length+' records</strong>'+(n?B('prev:'+i,'Previous'):'')+(n+15<list.length?B('next:'+i,'Next'):'')+B('print:'+i,'Print / PDF'))+list.slice(n,n+15).map(row).join('')
 }
 function panel(f,i){
   const set=k=>Object.fromEntries([['','All '+k],...[...new Set(D.list(f.type).map(v=>v.x[k]).filter(Boolean))].map(v=>[v,v])])
   return '<section class="cd-side" data-side="'+i+'">'+band(opts(i+'-type',f.type,choices(),'Section')+text(i+'-q',f.q,'Search this list','search'))+
   band(['status','priority','responsible'].map(k=>{const values=set(k),name=k==='responsible'?'owner':k;return Object.keys(values).length>1?opts(i+'-'+name,f[name],values,k):''}).join('')+
   '<label>From '+text(i+'-from',f.from,'From','date')+'</label><label>To '+text(i+'-until',f.until,'Until','date')+'</label>')+
   band(B('savefilter:'+i,'Save filters')+B('clear:'+i,'Reset'))+'<div class="cd-results" id="cdr'+i+'">'+results(i)+'</div></section>'
 }
 function find(){
   const saved=get('filters',[])
   return band(B('split',split?'Single view':'Split view')+saved.map((s,n)=>B('filter:'+n,s.name)+B('removefilter:'+n,'×')).join(''))+'<div class="cd-pair">'+panels.slice(0,split?2:1).map(panel).join('')+'</div>'
 }
 function record(v){
   if(!v)return 'Record unavailable.'
   return band(B('show:find','Back to lists')+(L.allow(v.t)?B('edit:'+idOf(v.t,v.id),'Edit & versions'):'')+v.equipment.map(k=>B('profile:'+k,k)).join(''))+
    '<dl>'+Object.entries(v.x).filter(([k,x])=>!/(file_data|token|secret|password|signature|photo)/i.test(k)&&x!=null&&typeof x!=='object'&&!String(x).startsWith('data:')).map(([k,x])=>'<dt>'+E(k.replaceAll('_',' '))+'</dt><dd>'+E(x)+'</dd>').join('')+'</dl>'
 }
 function equipment(){
   const matches=D.related(tag)
   const meta=(L.rows.qas2_mr_equipment||[]).find(x=>[x.code,x.kks].some(k=>R.norm(k)===R.norm(tag)))
   const items=[...new Set([...L.rows.qas2_mr_equipment||[]].map(x=>x.code).concat(matches.flatMap(x=>x.equipment)))].filter(Boolean)
   return band(text('tag',tag,'Equipment or KKS')+B('lookup','Find')+B('drawing','P&ID')+B('printtag','Print / PDF'))+
   band(items.slice(0,15).map(k=>B('profile:'+k,k)).join(''))+'<h3>'+E(tag)+' · '+E(meta?.name||'Related records')+'</h3><p>'+E([meta?.system,meta?.kks,meta?.category].filter(Boolean).join(' · '))+'</p>'+
   CorePolish.history(matches)+(D.types().map(t=>{const a=matches.filter(v=>v.t===t);return a.length?'<details open><summary>'+D.names[t]+' · '+a.length+'</summary>'+a.map(row).join('')+'</details>':''}).join('')||'No matching sample records.')
 }
 function prefs(){
   const p=get('prefs',{})
   return '<h3>My dashboard tiles</h3>'+grid(D.types().map(t=>'<label><input type="checkbox" value="'+t+'" '+((p.hide||[]).includes(t)?'':'checked')+'> '+D.names[t]+'</label>').join(''))+
     band(opts('start',p.start||'',{'':'Last page',mine:'My dashboard',...Object.fromEntries(Object.entries(N.routes()).filter(([k])=>['dashboard','register','docs','om','o.today','o.meters','dailyreport-register','cr'].includes(k)).map(([k,v])=>[k,v.n]))},'Start page')+opts('zoom',p.zoom??1,Object.fromEntries(UX_ZOOMS.map((x,i)=>[i,Math.round(x*100)+'%'])),'Text size')+opts('density',p.dense?'1':'0',{0:'Comfortable',1:'Compact'},'Spacing')+B('prefs','Save preferences','hot'))
 }
 function guide(){
   const k=N.key(),r=N.routes()[k]
   const groups={Operations:'Choose the Riyadh date and unit. Enter moves down the reading grid. Review counter differences before saving. Open P&ID and select a tag to find related records.',Reports:'Check the reporting period. Review imported activities and totals. Drafts are local. Use Review draft before submitting.',Library:'Select a system and revision. Preview supported files or open related equipment. Star documents to find them later.',Clarifications:'Review the project, due date, references and response history. Check approval status before sending anything.',Overview:'Select a metric in My dashboard and click a date bar to see its records.',System:'Use local backups and Test restore to validate a sample snapshot. This build has no connection to the station.', 'Punch List':'Filter the register and select records. Changes apply to checked items on the current page. Open Edit for separate drafts and version comparison.'}
   const view=document.querySelector('.view.active')
   const controls=[...new Set([...view.querySelectorAll('button,summary,input,select,textarea')].filter(x=>x.getClientRects().length).map(x=>x.title||x.getAttribute('aria-label')||x.placeholder||x.textContent.trim().slice(0,70)).filter(Boolean))]
   return '<h3>'+E(r?.n||k)+'</h3><p>'+E(groups[r?.title]||'Check the selected record and date before saving.')+'</p><p>Alt K opens the command list. Ctrl K searches. Escape closes a dialog. Use synthetic data only.</p><details><summary>Visible controls on this page · '+controls.length+'</summary><ul>'+controls.map(v=>'<li>'+E(v)+'</li>').join('')+'</ul></details>'
 }
 function commands(q=''){
   return [...Object.entries(menus).filter(([k])=>k!=='commands').map(([k,v])=>['show:'+k,v]),...Object.entries(N.routes()).map(([k,v])=>['go:'+k,v.title+' / '+v.n]),...(opCanEnter()?[['go:addevent','Log event']]:[])].filter(x=>R.norm(x[1]).includes(R.norm(q))).map(([k,v])=>B(k,v)).join('')
 }
 function edit(type,id){
   const v=item(type,id);if(!v||!L.allow(type))return
   active=idOf(type,id)
   const from=L.project(type,v.x)
   drafts[active]??={type,id:v.id,from,to:{...from}}
   show('drafts')
 }
 function persist(){
   const ok=put('drafts',drafts)
   if($('cd-state'))$('cd-state').textContent=ok?'Draft saved locally':'Storage full. Copy your edits before leaving.'
   const b=bar.querySelector('[data-d="show:drafts"]');if(b)b.textContent='Editors · '+Object.keys(drafts).length
 }
 function editor(){
   const available=Object.entries(drafts).filter(([,v])=>L.allow(v.type))
   if(!available.length)return '<p>Use Edit in a punch, daily report or document to keep separate local drafts.</p>'+B('show:find','Find records')
   if(!drafts[active])active=available[0][0]
   const {type,id,to,from}=drafts[active],v=item(type,id)
   const tabs=band(available.map(([k,r])=>B('tab:'+k,item(r.type,r.id)?.label||k,k===active?'active':'')).join('')+B('discard','Discard this draft'))
   if(!v)return tabs+'The record is no longer available.'
   const live=L.project(type,v.x),versions=L.versions(type,id).slice().reverse()
   const conflict=JSON.stringify(live)!==JSON.stringify(from)
   const fields=L.editable[type].map(k=>{
     const value=to[k]??''
     const field=k==='priority'?opts('field-'+k,value,{A:'A',B:'B',C:'C'},'Priority'):k==='category'&&type==='tickets'?opts('field-'+k,value,{'':'Choose category',...Object.fromEntries(Array.from($('f-category').options,x=>[x.value,x.text]))},'Category'):['description','action','issues','achievements','next_plan'].includes(k)?'<textarea rows="3" id="cd-field-'+k+'">'+E(value)+'</textarea>':text('field-'+k,value,k,k==='deadline'?'date':'text')
     return '<label>'+E(k.replaceAll('_',' '))+field+(live[k]!==from[k]?'<small>Current record · '+E(live[k])+'</small>':'')+'</label>'
   }).join('')
   return tabs+'<h3>'+E(v.label)+' · '+D.names[type]+'</h3>'+ (conflict?'<p>The saved record changed. Check its current values before rebasing your draft.</p>'+B('rebase','Keep my changed fields on latest version'):'')+
    '<div class="cd-fields">'+fields+'</div>'+band(B('save','Save record','hot')+'<output id="cd-state">Browser-local editor</output>')+
    '<h3>Version history · editable fields</h3>'+(versions.map((ver,i)=>'<details><summary>'+E(ver.at)+' · '+E(ver.actor)+'</summary>'+L.editable[type].filter(k=>(ver.values[k]??null)!==live[k]).map(k=>'<p><strong>'+E(k)+'</strong> · '+E(ver.values[k]||'—')+' → '+E(live[k]||'—')+'</p>').join('')+B('version:'+i,'Load previous values into draft')+'</details>').join('')||'No earlier edits on this device.')
 }
 function show(k){
   if(!ready())return
   if(user!==L.session)reset()
   if($('qm').open)$('qm').close()
   mode=k
   const pages={home:dashboard,preferences:prefs,help:guide,find,notifications:notificationPage,drafts:editor,equipment,commands:()=>text('command','','Find a page or action','search')+'<div id="cd-actions">'+commands()+'</div>',record:()=>record(item(...activeRecord)),quality:()=>{
     const issues=D.quality()
     return '<p>'+issues.length+' checks to review. No automatic corrections.</p>'+issues.slice(offset,offset+40).map(({item:v,why})=>'<h4>'+E(why)+'</h4>'+row(v)).join('')+band((offset?B('qprev','Previous'):'')+(issues.length>offset+40?B('qnext','Next'):''))
   }}
   box.innerHTML='<header><b>CORE &nbsp; / &nbsp; '+E(menus[k]||k)+'</b>'+B('close','Close ×')+'</header><nav>'+nav()+'</nav><main>'+pages[k]()+'</main><output id="cd-note" role="status"></output>'
   if(!box.open)box.showModal()
   $('cd-command')?.focus()
 }
 let activeRecord=[],timer
 function profile(k){tag=k;show('equipment')}
 function close(){box.close();box.replaceChildren()}
 function report(rows,title){
   const data=[['Date','Section','Reference','Equipment','Details','Status'],...rows.map(r=>[r.date,D.names[r.t],r.label,r.equipment.join(' · '),r.detail,r.x.status||''])]
   close();CoreExports.printReport(title,data)
 }
 async function act(key){
   if(!ready())return
   const [a,...args]=key.split(':'),v=args.join(':'),i=Number(v)
   if(a==='show'){offset=0;return show(v)}
   if(a==='close')return close()
   if(a==='go'){close();return N.go(v)}
   if(a==='edit')return edit(...args)
   if(a==='record'){activeRecord=args;return show('record')}
   if(a==='profile')return profile(v)
   if(a==='lookup')return profile($('cd-tag').value.trim())
   if(a==='drawing'){
     close();await N.go('o.pid')
     for(let j=0;j<20&&!$('core-kks');j++)await new Promise(resolve=>setTimeout(resolve,80))
     if(getActiveTabState()==='ops'&&opPage==='pid'&&$('core-kks')){$('core-kks').value=tag;document.querySelector('[data-core=pid]').click()}
     return
   }
   if(a==='metric')metric=v
   if(a==='span')span=i
   if(a==='qprev')offset=Math.max(0,offset-40)
   if(a==='qnext')offset+=40
   if(a==='date'||a==='browse'){
     panels[0]=fresh(metric);split=false
     if(a==='date')panels[0].from=panels[0].until=v
     return show('find')
   }
   if(a==='prefs'){
     const p={start:$('cd-start').value,zoom:$('cd-zoom').value,dense:$('cd-density').value==='1',hide:[...box.querySelectorAll('input[type=checkbox]:not(:checked)')].map(x=>x.value)}
     if(!put('prefs',p))throw Error('Storage full.')
     uxApplyZoom(+p.zoom);$('main-app').classList.toggle('dense',p.dense)
     $('cd-note').textContent='Saved for this demo account.';return
   }
   if(a==='read'||a==='allread'){
     const ids=notices().map(n=>n.key),seen=new Set(get('read',[]))
     if(a==='read')seen[seen.has(ids[i])?'delete':'add'](ids[i])
     else ids.forEach(x=>seen.add(x))
     put('read',[...seen].slice(-500));N.sync()
   }
   if(a==='split')split=!split
   if(a==='next')panels[i].page++
   if(a==='prev')panels[i].page=Math.max(0,panels[i].page-1)
   if(a==='clear')panels[i]=fresh(panels[i].type)
   if(a==='print')return report(D.filter(D.list(panels[i].type),panels[i]),D.names[panels[i].type]+' · Selected records')
   if(a==='printtag')return report(D.related(tag),'Equipment · '+tag)
   if(a==='savefilter'){
     const name=prompt('Name this filter');if(!name?.trim())return
     put('filters',[{name:name.trim(),f:panels[i]},...get('filters',[]).filter(x=>x.name!==name.trim())].slice(0,15))
   }
   if(a==='removefilter')put('filters',get('filters',[]).filter((_,n)=>n!==i))
   if(a==='filter')panels[0]={...get('filters',[])[i].f,page:0}
   if(a==='tab')active=v
   if(a==='discard'&&confirm('Discard just this draft?')){delete drafts[active];active='';persist()}
   if(a==='version'||a==='rebase'){
     const r=drafts[active],live=L.project(r.type,item(r.type,r.id).x)
     if(a==='version'){
       const old=L.versions(r.type,r.id).slice().reverse()[i]
       if(!old||!confirm('Replace draft values with this snapshot? The saved record remains unchanged until you save.'))return
       r.to=L.project(r.type,old.values)
     }else r.to={...live,...Object.fromEntries(Object.entries(r.to).filter(([k,x])=>r.from[k]!==x))}
     r.from=live;persist()
   }
   if(a==='save'){
     const key=active,r=structuredClone(drafts[key])
     if(!confirm('Save these fields to this local record?'))return
     await L.updateRecords([r])
     if(r.type==='tickets'){invalidateTicketsCache();invalidateDashboardCache();invalidateTicketDetailCache(r.id);if(getActiveTabState()==='register')await loadTickets(true)}
     if(r.type==='documents'&&getActiveTabState()==='docs')await loadDocs(true)
     if(r.type==='daily_reports'&&getActiveTabState()==='dailyreport')await loadTodayReports(true)
     if(JSON.stringify(drafts[key])===JSON.stringify(r))delete drafts[key]
     persist();showToast('Record saved locally.')
     if(!box.open)return
   }
   show(mode)
 }
 function click(e){const b=e.target.closest('[data-d]');if(b)act(b.dataset.d).catch(err=>{if($('cd-note'))$('cd-note').textContent=err.message;else showToast(err.message,'error')})}
 box.onclick=bar.onclick=click
 box.oninput=e=>{
   const x=e.target
   if(x.id==='cd-command')$('cd-actions').innerHTML=commands(x.value)
   if(x.id.startsWith('cd-field-')){const k=x.id.slice(9);drafts[active].to[k]=x.value||null;persist()}
   const m=x.id.match(/^cd-([01])-(\w+)$/)
   if(m){
     const i=+m[1],key=m[2]
     if(key==='type'){panels[i]=fresh(x.value);return show('find')}
     panels[i][key]=x.value;panels[i].page=0
     clearTimeout(timer);timer=setTimeout(()=>{if($('cdr'+i))$('cdr'+i).innerHTML=results(i)},100)
   }
 }
 document.addEventListener('keydown',e=>{
   if(!ready())return
   if(e.altKey&&e.key.toLowerCase()==='k'){e.preventDefault();show('commands')}
   if(e.key==='Enter'&&e.target.id==='cd-command')$('cd-actions').querySelector('button')?.click()
 })
 const start=()=>{
   if(!ready()){if(box.open)close();user='';return}
   if(user!==L.session){
     reset()
     const dest=get('prefs',{}).start
     if(dest)setTimeout(()=>{if(!ready())return;if(dest==='mine')show('home');else if(N.routes()[dest])N.go(dest)},300)
   }
 }
 window.addEventListener('core-sync',start)
 new MutationObserver(start).observe($('main-app'),{attributes:true,attributeFilter:['style']})
 function openList(t,chart=false){
   if(!D.types().includes(t))return
   if(chart){metric=t;show('home')}
   else{panels[0]=fresh(t);split=false;show('find')}
 }
 function inspect(t,id){
   if(!ready()||!D.types().includes(t)||!item(t,id))return
   activeRecord=[t,id];show('record')
 }
 return {show,edit,profile,unread,openList,inspect}
})()
