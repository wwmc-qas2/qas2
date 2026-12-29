;(()=>{
 'use strict'
 const L=CoreLocal,D=CoreRecords,N=CoreNav,R=CoreRules
 const $=s=>document.querySelector(s),by=id=>document.getElementById(id)
 const esc=v=>escapeHtml(String(v??'')),norm=R.norm
 const ready=()=>currentUser&&currentUser.username===L.session
 const el=(tag,cls)=>Object.assign(document.createElement(tag),{className:cls})
 const button=(key,label)=>'<button type="button" data-fast="'+esc(key)+'">'+esc(label)+'</button>'
 const read=(k,fallback=null)=>{try{return JSON.parse(localStorage.getItem(k))??fallback}catch{return fallback}}
 const write=(k,x)=>{try{localStorage.setItem(k,JSON.stringify(x));return true}catch{return false}}
 const prefix=()=> 'qa.four.'+encodeURIComponent(L.session)+'.'
 const excluded=()=>!ready()||getActiveTabState()==='users'||!!$('#ho-bg.show,#handover-report.show')
 // Use exactly the same visible record families as the existing comparison tool.
 let source,owner,index,flags,active=[],offset=0,timer
 function records(){
   if(source!==L.rows||owner!==L.session){
     source=L.rows;owner=L.session;flags=null
     index=D.types().flatMap(t=>D.list(t).map(v=>{
       const x=v.x,lines=Array.isArray(x.items)?x.items:[]
       const tags=[...v.equipment,...lines.flatMap(r=>[r?.kks,r?.sys])].filter(Boolean)
       return {v,tags,text:v.text+norm([v.date,x.file_name,x.first_out,x.notes,x.location,...lines.map(r=>[r?.act,r?.kks,r?.sys].join(' '))].join(' '))}
     }))
   }
   return index
 }
 function quality(){
   records()
   if(flags)return flags
   flags=new Map()
   const mark=(v,t)=>{if(!flags.has(v))flags.set(v,new Set());flags.get(v).add(t)}
   for(const {item,why} of D.quality())mark(item,why)
   const unique=new Map()
   for(const {v} of index){
     const x=v.x
     if(v.t==='op_events'&&(!Number.isFinite(Date.parse(x.event_at))||x.back_at&&!Number.isFinite(Date.parse(x.back_at))))mark(v,'Invalid event time')
     if(v.t==='issues'&&!x.responsible&&!/closed|resolved/i.test(x.status))mark(v,'Owner missing')
     if(v.t==='documents'&&!x.file_name&&!x.file_data&&!x.file_url&&!x.file_path)mark(v,'Check file reference')
     if(v.t==='tickets'&&x.date_closed&&x.date_closed<v.date)mark(v,'Closure before creation')
     const key=v.t==='issues'&&x.title?[x.title,x.equipment,x.date_found]:v.t==='op_events'&&x.event_at?[x.event_at,x.equipment,x.kind]:v.t==='daily_reports'&&x.prepared_by?[x.prepared_by,x.report_date,x.system_worked]:null
     if(key){
       const k=v.t+key.map(norm).join('|')
       if(unique.has(k)){mark(v,'Possible repeat');mark(unique.get(k),'Possible repeat')}
       unique.set(k,v)
     }
   }
   return flags
 }
 const box=el('dialog','no-print')
 box.id='fast-core';box.setAttribute('aria-label','Find in CORE')
 document.body.append(box)
 function open(mode='find'){
   if(excluded())return
   const routes=N.routes(),pins=read(prefix()+'pins',[]).filter(k=>routes[k])
   const quick=[...new Set([...pins,'o.meters','o.events','register','dailyreport-new','docs'])].filter(k=>routes[k]).slice(0,8)
   box.innerHTML='<header><strong>Find in CORE</strong>'+button('close','Close ×')+'</header><nav>'+quick.map(k=>button('go:'+k,routes[k].n)).join('')+'</nav><div class="fast-tools"><input id="fast-query" type="search" placeholder="KKS, equipment, reference or text" aria-label="Search records"><select id="fast-type" aria-label="Section"><option value="">All sections</option>'+D.types().map(t=>'<option value="'+t+'">'+esc(D.names[t])+'</option>').join('')+'</select><label><input type="checkbox" id="fast-flag"> Review only</label>'+button('old','Advanced search')+'</div><div class="fast-tools" id="fast-jump"></div><main></main><footer>'+button('prev','Previous')+'<output role="status"></output>'+button('next','Next')+'</footer>'
   by('fast-flag').checked=mode==='quality'
   if(!box.open)box.showModal()
   render(true);by('fast-query').focus()
 }
 function render(reset){
   if(!box.open||!ready())return
   if(reset)offset=0
   const s=by('fast-query').value.trim(),words=s.split(/\s+/).map(norm).filter(Boolean)
   const t=by('fast-type').value,review=by('fast-flag').checked,checks=review?quality():null
   const list=records().filter(({v,text})=>(!t||v.t===t)&&(!checks||checks.has(v))&&words.every(w=>text.includes(w)))
   if(offset>=list.length)offset=0
   active=list.slice(offset,offset+20)
   const routes=N.routes()
   by('fast-jump').innerHTML=s?Object.keys(routes).filter(k=>!['users','activity','backups'].includes(k)&&norm(routes[k].n).includes(norm(s))).slice(0,4).map(k=>button('go:'+k,'Open '+routes[k].n)).join(''):''
   const main=box.querySelector('main')
   main.innerHTML=active.map(({v,tags},i)=>'<article><button type="button" data-fast="item:'+i+'"><small>'+esc(D.names[v.t])+' · '+esc(v.date||'Undated')+'</small><b>'+esc(v.label)+'</b><span>'+esc(v.detail.slice(0,145))+'</span>'+(checks?'<em>'+esc([...checks.get(v)].join(' · '))+'</em>':'')+'</button><div>'+[...new Set(tags)].slice(0,4).map(tag=>button('link:'+tag,tag)).join('')+'</div></article>').join('')||'<p>No matches. Clear the search or choose another section.</p>'
   main.scrollTop=0
   box.querySelector('output').textContent=(list.length?offset+1:0)+'–'+(offset+active.length)+' of '+list.length
   box.querySelector('[data-fast=prev]').disabled=offset===0
   box.querySelector('[data-fast=next]').disabled=offset+20>=list.length
 }
 box.oninput=()=>{clearTimeout(timer);timer=setTimeout(()=>render(true),110)}
 box.onclose=()=>{clearTimeout(timer);active=[];box.replaceChildren()}
 box.onclick=e=>{
   const b=e.target.closest('[data-fast]');if(!b||!ready())return
   const [a,k]=b.dataset.fast.split(/:(.*)/)
   if(a==='prev'||a==='next'){offset+=a==='next'?20:-20;return render(false)}
   const v=active[k]?.v
   box.close()
   if(a==='old')return N.go('search')
   if(a==='go')return N.go(k)
   if(a==='link')return CoreDesk.profile(k)
   if(a==='item'&&v&&D.types().includes(v.t)){
     CoreDesk.inspect(v.t,v.id)
   }
 }
 window.addEventListener('click',e=>{
   if(!excluded()&&e.target.closest('#qh [data-q=search],#qb [data-q=search]')){
     e.stopPropagation();open()
   }
 },true)
 window.addEventListener('keydown',e=>{
   if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'&&!excluded()&&!$('dialog[open],.modal-bg.show')){
     e.preventDefault();e.stopPropagation();open()
   }
 },true)
 const quick=el('div','fast-tools no-print')
 quick.id='fast-actions'
 by('qp').after(quick)
 let context=''
 function shortcuts(){
   if(!ready()){for(const d of drafts.values()){d.controller.abort();d.area.remove()}drafts.clear();if(box.open)box.close();index=source=owner=flags=null;context='';quick.replaceChildren();return}
   const k=N.key(),routes=N.routes()
   quick.hidden=excluded()||!routes[k]
   if(quick.hidden||context===prefix()+k)return
   context=prefix()+k
   const pins=read(prefix()+'pins',[])
   quick.innerHTML=button('find','Find records')+button('quality','Data checks')+button('pin',pins.includes(k)?'Unpin shortcut':'Pin shortcut')+pins.filter(x=>routes[x]&&x!==k).slice(0,4).map(x=>button('go:'+x,routes[x].n)).join('')
 }
 quick.onclick=e=>{
   const cmd=e.target.dataset.fast
   if(!cmd||excluded())return
   const k=N.key(),p=prefix()+'pins',pins=read(p,[])
   if(cmd==='pin'){
     if(!write(p,pins.includes(k)?pins.filter(x=>x!==k):[k,...pins].slice(0,5)))showToast('Shortcut could not be stored.','error')
     context='';return shortcuts()
   }
   if(cmd.startsWith('go:'))return N.go(cmd.slice(3))
   open(cmd)
 }
 new MutationObserver(shortcuts).observe(by('qp'),{childList:true})
 window.addEventListener('core-sync',()=>{shortcuts();if(box.open)render(true)})
 new MutationObserver(shortcuts).observe(by('main-app'),{attributes:true,attributeFilter:['style']})
 // Only keep text and readings. Attachments, credentials and decisions are never copied.
 const specs={
   ev:{host:'ev-body',open:'evEdit',save:'evSave',table:'op_events',fields:'ev-q ev-k ev-a ev-l ev-c ev-fo ev-b ev-s ev-n'},
   issue:{host:'is-body',open:'isEdit',save:'isSave',table:'issues',fields:'ie-t ie-d ie-s ie-e ie-c ie-v ie-l ie-r ie-x'},
   doc:{host:'doc-upload-form',open:'showUploadDoc',save:'submitDoc',table:'documents',fields:'doc-title doc-no doc-system doc-category doc-rev'},
   readings:{host:'op-body'}
 }
 const drafts=new Map()
 const fieldKey=x=>x.id||JSON.stringify([x.dataset.m,x.dataset.code,x.dataset.e,x.dataset.x,x.dataset.hm,x.dataset.h,x.type==='checkbox'?x.value:''])
 const fields=(s,host)=>s.fields?[...s.fields.split(' ').map(by).filter(x=>x&&host.contains(x)),...host.querySelectorAll('.is-imps input[type=checkbox]')]:[...host.querySelectorAll('input.op-in,input.op-hc,input.op-ct,input.op-hin')].filter(x=>!x.disabled&&!x.readOnly)
 const storedValue=x=>x.type==='checkbox'?x.checked:x.value
 const note='Draft stored on this device. Reattach files before saving.'
 function mount(type,id){
   if(!ready())return
   const s=specs[type],host=by(s.host)
   if(!host)return
   host.querySelector('.fast-draft')?.remove()
   const nodes=fields(s,host)
   if(!nodes.length)return
   const key=prefix()+'draft.'+type+'.'+(id||'new')
   const area=el('aside','fast-draft no-print')
   drafts.get(type)?.controller.abort()
   const controller=new AbortController()
   const state={key,host,area,nodes,controller,dirty:false,failed:false}
   drafts.set(type,state)
   const previous=read(key)
   area.innerHTML='<output role="status"></output>'+button('recover','Recover draft')+button('discard','Discard saved copy')
   const msg=area.querySelector('output'),restore=area.querySelector('[data-fast=recover]'),discard=area.querySelector('[data-fast=discard]')
   area.hidden=!previous
   if(previous)msg.textContent='Local draft · '+new Date(previous.at).toLocaleString('en-GB')+' · Attachments excluded'
   host.prepend(area)
   const capture=event=>{
     if(!ready()||!key.startsWith(prefix())||!area.isConnected||state.restoring)return
     const data=type==='readings'?read(key)?.data||{}:{}
     for(const x of (type==='readings'&&event?[event.target]:nodes))if(x.isConnected)data[fieldKey(x)]=storedValue(x)
     state.dirty=true
     state.failed=!write(key,{at:Date.now(),data})
     area.hidden=false;restore.hidden=true;discard.hidden=state.failed
     msg.textContent=state.failed?'Draft not stored. Copy your changes before leaving.':note
   }
   area.onclick=e=>{
     if(!ready()||!key.startsWith(prefix()))return
     if(e.target===discard&&confirm('Remove the local draft only? Your current fields will stay unchanged.')){
       localStorage.removeItem(key);area.hidden=true;state.failed=state.dirty
     }
     if(e.target!==restore||!previous||!confirm('Restore local fields? Check the values before saving. Files must be selected again.'))return
     state.restoring=true
     try{
       for(const x of nodes){
         const k=fieldKey(x)
         if(!Object.hasOwn(previous.data,k)||!x.isConnected||x.disabled||x.readOnly)continue
         if(x.type==='checkbox')x.checked=previous.data[k]
         else x.value=previous.data[k]
         x.dispatchEvent(new Event('input',{bubbles:true}))
       }
       if(type==='ev')evKind()
     }finally{state.restoring=false}
     capture()
   }
   for(const x of nodes){
     x.addEventListener('input',capture,{signal:controller.signal})
     if(x.tagName==='SELECT'||x.type==='checkbox')x.addEventListener('change',capture,{signal:controller.signal})
   }
 }
 for(const [type,s] of Object.entries(specs)){
   if(!s.open)continue
   const openForm=window[s.open]
   window[s.open]=function(...args){
     const result=openForm.apply(this,args)
     if(type!=='doc'||by(s.host).style.display!=='none')mount(type,type==='doc'?window.editingDocId:args[0])
     return result
   }
 }
 const editDocument=window.editDoc
 window.editDoc=async function(id){
   const r=await editDocument.apply(this,arguments)
   if(window.editingDocId===id)mount('doc',id)
   return r
 }
 new MutationObserver(changes=>{
   if(changes.some(c=>Array.from(c.addedNodes).some(x=>x.nodeType===1&&!x.matches('.fast-draft')))&&['meters','hours'].includes(opPage))mount('readings',opPage+'.'+opDate)
 }).observe(by('op-body'),{childList:true})
 const value=id=>by(id)?.value.trim()||''
 const same=(a,b)=>norm(a)&&norm(a)===norm(b)
 function similar(t,id){
   if(!D.types().includes(t))return []
   return D.list(t).filter(({x})=>{
     if(id!=null&&String(x.id)===String(id))return false
     if(t==='tickets')return same(x.description,value('f-desc'))&&(same(x.kks,value('f-kks'))||same(x.system_name,value('f-system')))
     if(t==='op_events')return x.kind===value('ev-k')&&norm(x.equipment)===norm(value('ev-q'))&&evLocal(x.event_at)===value('ev-a')
     if(t==='issues')return same(x.title,value('ie-t'))&&(!x.date_found||x.date_found===value('ie-d'))
     if(t==='documents')return same(x.doc_no,value('doc-no'))&&norm(x.revision)===norm(value('doc-rev'))
     if(t==='daily_reports')return x.report_date===value('dr-date')&&same(x.system_worked,value('dr-system'))&&same(x.prepared_by,value('dr-name'))
   })
 }
 const jobs={registerTicket:['tickets'],submitDailyReport:['daily_reports'],opSaveHours:['op_hours','readings'],opSaveMeters:['op_meter_readings','readings']}
 for(const [t,s] of Object.entries(specs))if(s.save)jobs[s.save]=[s.table,t]
 for(const [name,[table,type]] of Object.entries(jobs)){
   const save=window[name]
   if(typeof save!=='function')continue
   window[name]=async function(...args){
     if(excluded())return save.apply(this,args)
     const id=type==='doc'?window.editingDocId:type&&type!=='readings'?args[0]:null
     const matches=type==='readings'?[]:similar(table,id)
     if(matches.length&&type==='doc'&&!id){showToast('This document number and revision are already registered. Check Revision report before uploading.','error');return}
     if(matches.length&&!confirm('Possible duplicate · '+matches.slice(0,3).map(v=>v.label).join(', ')+'\nContinue with this save?'))return
     const old=L.rows['qas2_'+table],state=drafts.get(type),snapshot=state&&localStorage.getItem(state.key)
     const result=await save.apply(this,args)
     const complete=type==='readings'?!opDirty:type==='doc'?by('doc-upload-form').style.display==='none':type==='ev'?!by('ev-bg').classList.contains('show'):type==='issue'?!by('is-bg').classList.contains('show')||!by('ie-t'):false
     if(state&&complete&&old!==L.rows['qas2_'+table]&&snapshot===localStorage.getItem(state.key)){
       localStorage.removeItem(state.key);state.area.hidden=true;state.dirty=state.failed=false
       const fresh=drafts.get(type)
       if(fresh?.key===state.key)fresh.area.hidden=true
     }
     return result
   }
 }
 window.addEventListener('beforeunload',e=>{
   if(!ready())return
   for(const [type,d] of drafts){
     if(d.key.startsWith(prefix())&&(d.failed||d.dirty&&d.area.offsetHeight)){
       e.preventDefault();e.returnValue='';return
     }
   }
 })
 // Similar requests are suggestions only. Do not interrupt CR autosave or decisions.
 document.addEventListener('change',e=>{
   if(excluded()||e.target.id!=='crm-subject'||!crmDoc)return
   by('fast-related-cr')?.remove()
   const hits=D.list('cr').filter(v=>v.x.k!==crmDoc.k&&same(v.x.subject,e.target.value))
   if(!hits.length)return
   const hint=el('aside','fast-draft no-print')
   hint.id='fast-related-cr';hint.setAttribute('role','status')
   hint.textContent='Similar subject · '+hits.slice(0,4).map(v=>v.label).join(', ')+'. Check these references before submitting.'
   e.target.after(hint)
 })
 // Keep the original file input, its validation, compression and upload handlers.
 function media(root){
   for(const img of root.querySelectorAll('img:not([loading])')){
     if(!img.closest('#ev-body,#is-body,#doc-list,#dr-photo-preview,#photo-preview,#crm-body,#register-body'))continue
     img.loading='lazy';img.decoding='async'
   }
   for(const input of root.querySelectorAll('#ev-body input[type=file],#is-body input[type=file]')){
     if(input.dataset.camera||!input.accept.includes('image'))continue
     input.dataset.camera='yes'
     const label=input.closest('label')
     if(!label)continue
     const camera=el('input','');camera.type='file';camera.accept='image/*';camera.setAttribute('capture','environment');camera.hidden=true
     const take=el('button','btn sm no-print');take.type='button';take.textContent='Use camera'
     take.onclick=()=>camera.click()
     camera.onchange=()=>{if(camera.files.length){input.files=camera.files;input.dispatchEvent(new Event('change',{bubbles:true}));camera.value=''}}
     label.after(take,camera)
   }
 }
 const watch=new MutationObserver(changes=>{
   for(const c of changes)if(c.addedNodes.length)media(c.target)
 })
 for(const id of ['ev-body','is-body','doc-list','dr-photo-preview','photo-preview','crm-body','register-body']){
   const root=by(id);if(root)watch.observe(root,{childList:true,subtree:true})
 }
 const toast=by('toast')
 const notify=window.showToast
 window.showToast=function(message,type){
   if(!toast||excluded())return notify.apply(this,arguments)
   toast.setAttribute('role',type==='error'?'alert':'status')
   toast.dataset.kind=type||'info'
   if(type==='error'&&/quota|storage full/i.test(message))message='Device storage is full. Keep this page open and back up existing records before retrying.'
   if(type==='error'&&/failed to fetch|networkerror/i.test(message))message='Could not finish the request. Keep your draft and retry after checking the connection.'
   return notify.call(this,message,type)
 }
})()
