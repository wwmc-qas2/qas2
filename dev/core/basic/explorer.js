;(()=>{
 const L=CoreLocal,C=CoreCatalog,X=CoreExports
 const tools=['Global search','Equipment history','Smart alerts','Data validation','Report builder','Audit trail','Recycle bin','System health']
 const btn=document.createElement('button'),box=document.createElement('dialog')
 btn.id='core-explore';btn.textContent='Search & tools';btn.hidden=true
 document.getElementById('core-state').querySelector('output').after(btn)
 box.id='core-explorer';box.setAttribute('aria-label','Search and tools')
 document.body.append(box)
 const eligible=()=>isAdmin()&&currentUser?.username===L.session
 let limits={'DOT-1':{low:9,high:12,unit:'m'}}
 let cache,mode=0,page=0,shown=[],heads=[],keys=[],timer,errors=0
 const $=id=>box.querySelector('#cx-'+id)
 const clock=t=>new Date(t).toLocaleString('en-GB',{timeZone:'Asia/Riyadh',hour12:false})
 const close=()=>{clearTimeout(timer);if(box.open)box.close();box.replaceChildren();cache=null;shown=[];keys=[]}
 const refresh=()=>{
   btn.hidden=!eligible()
   if(!eligible())return close()
   if(box.open&&mode===7)draw()
 }
 new MutationObserver(refresh).observe(document.getElementById('topbar-username'),{childList:true})
 window.addEventListener('core-sync',refresh)
 window.addEventListener('core-saved',()=>{cache=null;if(box.open&&eligible())draw()})
 for(const type of ['error','unhandledrejection','core-failure'])window.addEventListener(type,()=>{errors++;refresh()})
 box.addEventListener('close',()=>{if(!box.open)close()})
 function open(n){
   if(!eligible())return
   clearTimeout(timer);mode=n;page=0
   const data=n<=4, health=n===7
   box.innerHTML='<header><b>CORE <small> / LOCAL DEVELOPMENT</small></b><button data-x="close" aria-label="Close">✕</button></header>'+
     '<nav>'+tools.map((v,i)=>'<button data-x="go" data-n="'+i+'" aria-pressed="'+(n===i)+'">'+v+'</button>').join('')+'</nav>'+
     '<section><h2>'+tools[n]+'</h2><p id="cx-hint"></p>'+
     (health?'<div class="cx-row"><button data-x="pause">Simulate offline</button><button data-x="retry">Retry local sync</button></div>':
     '<div class="cx-row"><input id="cx-q" type="search" aria-label="Search records" placeholder="'+(n===1?'Equipment code or KKS':'Search records')+'">'+
     (data&&n!==2?'<select id="cx-sec" aria-label="Section"><option value="">All sections</option></select>':'')+
     (data?'<label>From <input type="date" id="cx-from"></label><label>To <input type="date" id="cx-to"></label>':'')+'</div>')+
     (n===2?'<div class="cx-row"><label>Demo low (m) <input type="number" step="any" id="cx-low" value="'+limits['DOT-1'].low+'"></label><label>Demo high (m) <input type="number" step="any" id="cx-high" value="'+limits['DOT-1'].high+'"></label><button data-x="limits">Apply demo limits</button></div>':'')+
     (n===4?'<div class="cx-row"><input id="cx-title" aria-label="Report title" maxlength="100" value="Activity report">'+C.columns.map((v,i)=>'<label><input type="checkbox" value="'+i+'" checked> '+v+'</label>').join('')+'</div>':'')+
     '<div class="cx-row"><strong id="cx-count" role="status"></strong><button data-x="prev">Previous</button><button data-x="next">Next</button><button data-x="xlsx">Excel</button><button data-x="pdf">Print / PDF</button></div>'+
     '<div id="cx-table" tabindex="0"></div></section>'
   if(!box.open)box.showModal()
   if(n===1)$('q').value='GT11'
   if(data){
     cache??=C.build(L.rows,limits)
     if($('sec'))for(const s of [...new Set(cache.index.map(x=>x.row[1]))].sort())$('sec').add(new Option(s,s))
   }
   draw();$('q')?.focus()
 }
 function draw(){
   if(!eligible()||!box.open)return
   const h=L.health,q=$('q')?.value||'',a=$('from')?.value,b=$('to')?.value,sec=$('sec')?.value
   const notes=['Search by tag, description, reference or section. Dates use Riyadh time.','Newest first. Matches recorded equipment, meter codes and KKS.','DOT-1 exercise only · Demo limits reset on reload. No approved plant limits loaded.','Review these records before using them in a report.','Choose dates, a section and columns. Export includes all matching rows.','Local account activity · Riyadh time. Attachments and nested values are summarized.','Restore one item at a time. Reopen its original page after restoring.','Device-only replica. No plant connection or upstream sync.']
   $('hint').textContent=notes[mode]
   let rows=[],cols=C.columns,issue=''
   if(mode<=4){
     cache??=C.build(L.rows,limits)
     if(mode===2){cols=['Date','Meter','Reading','Unit','Low','High','Review'];rows=cache.alerts}
     else if(mode===3)rows=cache.checks
     else rows=C.search(cache.index,q,mode===1)
     if(a&&b&&a>b)issue='Start date must precede or equal end date.'
     rows=rows.filter(r=>(!sec||sec===r[1])&&(!a||r[0]>=a)&&(!b||r[0]&&r[0]<=b))
     if(mode===4){
       const list=Array.from(box.querySelectorAll('input[type=checkbox]:checked'),e=>+e.value)
       if(!list.length)issue='Select a column.'
       else {cols=list.map(i=>cols[i]);rows=C.project(rows,list)}
     }
   }else if(mode===7){
     cols=['Check','Current state']
     rows=[['Device',navigator.onLine?'Online':'Offline'],['Local replica',h.failure||((h.paused?'Paused':navigator.onLine?'Active':'Offline')+' · '+h.pending+' pending writes')],['Last read or write',clock(L.last)],['Local version',h.version],['Saved primary data',h.bytes+' bytes'],['Sample tables',Object.keys(L.rows).length],['Errors this session',errors],['Server connection','Disabled']]
     box.querySelector('[data-x=pause]').textContent=h.paused?'Resume local sync':'Simulate offline'
   }else{
     cols=['Riyadh time','Account','Action','Table','Record','Change']
     rows=[...(mode===5?L.audit:L.bin)].reverse().map(x=>[clock(x.at),x.actor,x.action,x.table.replace(/^qas2_/,''),x.id,mode===6?(x.row.title||x.row.no||x.row.kind||x.row.description||x.id):x.changes,x.key])
   }
   if([2,3,5,6].includes(mode)&&q)rows=rows.filter(r=>CoreRules.norm(r.slice(0,cols.length).join(' ')).includes(CoreRules.norm(q)))
   if(page*25>=rows.length)page=0
   keys=mode===6?rows.map(r=>r[6]):[]
   shown=issue?[]:rows.map(r=>r.slice(0,cols.length));heads=cols
   const size=25,start=page*size,part=shown.slice(start,start+size)
   $('count').textContent=issue||(shown.length?(start+1)+'–'+(start+part.length)+' of '+shown.length:'No matching records')
   for(const [name,off] of Object.entries({prev:!page,next:start+size>=shown.length,xlsx:!shown.length,pdf:!shown.length}))box.querySelector('[data-x='+name+']').disabled=off
   $('table').innerHTML=X.table([cols,...part])
   if(mode===6){
     $('table').querySelector('thead tr').insertAdjacentHTML('beforeend','<th>Recovery</th>')
     $('table').querySelectorAll('tbody tr').forEach((tr,i)=>tr.insertAdjacentHTML('beforeend','<td><button data-x="recover" data-n="'+(start+i)+'">Restore</button></td>'))
   }
   $('table').scrollTop=0
 }
 btn.onclick=()=>open(0)
 window.CoreExplore=open
 box.oninput=e=>{
   if(e.target.id==='cx-title')return
   clearTimeout(timer);page=0
   if(e.target.id==='cx-q')timer=setTimeout(draw,120)
   else draw()
 }
 box.onclick=async e=>{
   const el=e.target.closest('[data-x]')
   if(!el||!eligible())return
   const x=el.dataset.x,n=+el.dataset.n
   if(x==='go')return open(n)
   if(x==='close')return close()
   clearTimeout(timer);draw()
   try{
     if(x==='limits'){
       const low=$('low').valueAsNumber,high=$('high').valueAsNumber
       if(!Number.isFinite(low)||!Number.isFinite(high)||low>=high)throw Error('Enter a low value below the high value.')
       limits={'DOT-1':{low,high,unit:'m'}};cache=null;page=0
     }
     if(x==='recover'&&keys[n]&&confirm('Restore this local record?')){await L.restore(keys[n]);page=0;cache=null}
     if(x==='prev')page=Math.max(0,page-1)
     if(x==='next'&&(page+1)*25<shown.length)page++
     if(x==='pause')L.pause(!L.health.paused)
     if(x==='retry')L.sync()
     const title=$('title')?.value.trim()||tools[mode]
     if(x==='xlsx'&&shown.length)X.download(new Blob([await X.excel([heads,...shown])]),'CORE-'+title.replace(/[^a-z0-9_-]+/gi,'-')+'.xlsx')
     if(x==='pdf'&&shown.length){
       box.close()
       X.printReport(title,[heads,...shown])
       return
     }
     draw()
   }catch(err){errors++;$('count').textContent=err.message}
 }
})()
