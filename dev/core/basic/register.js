;(()=>{
 const L=CoreLocal,R=CoreRules,E=v=>escapeHtml(String(v??'')),host=document.createElement('section')
 host.id='q-punch';host.className='qbox no-print'
 document.querySelector('#view-register .pl-kpi').after(host)
 const fields={system_name:'System',unit:'Unit',area:'Area',priority:'Priority',responsible:'Owner',status:'Status',category:'Category',kks:'KKS',deadline:'Target',late:'Days late',description:'Description'}
 const defaults=['system_name','description','priority','responsible','deadline','late']
 const value=(x,k)=>k==='late'?(x.deadline?Math.max(0,R.days(x.deadline,x.date_closed||R.day())):'—'):x[k]||'—'
 const button=(a,t)=>'<button type="button" data-rg="'+E(a)+'">'+E(t)+'</button>'
 const $=q=>host.querySelector(q),storage=()=> 'qa.register.'+currentUser.username
 let filteredRows=[],size=20,sort="",dir=1,term="",cols,filters,open=[],account,undo,selected,page=0,loaded,activeId
 const rows=()=>L.rows.qas2_tickets.filter(x=>!x.deleted_at)
 function load(){
   if(isViewer()||!currentUser||currentUser.username!==L.session)return
   if(account!==L.session){
     account=L.session;undo=null;open=[];selected=new Set();page=0
     const pref=JSON.parse(localStorage.getItem(storage())||'{}')
     size=pref.size||20;sort=pref.sort||"";dir=pref.dir||1;term=pref.term||"";filters=pref.filters||{};cols=pref.cols||defaults.slice()
   }
   host.innerHTML='<div class="qrow"><input type="search" id="p-find" aria-label="Search punches" placeholder="Reference, KKS or text" value="'+E(term)+'">'+Object.keys(fields).slice(0,7).map(k=>'<select data-f="'+k+'" aria-label="'+fields[k]+'"><option value="">All · '+fields[k]+'</option>'+[...new Set(rows().map(x=>value(x,k)))].sort().map(v=>'<option '+(filters[k]===v?'selected':'')+'>'+E(v)+'</option>').join('')+'</select>').join('')+button('export','Excel · filtered')+button('save','Save view')+button('reset','Reset')+'</div><details><summary>Choose & arrange columns</summary><div id="qcols" class="qrow"></div></details><div id="qrtabs" class="qrow"></div><div id="qrgrid"></div><div id="qrbulk" class="qrow"></div>'
   columns();draw()
 }
 function columns(){
   $('#qcols').innerHTML=[...cols,...Object.keys(fields).filter(k=>!cols.includes(k))].map(k=>'<label><input type="checkbox" data-col="'+k+'" '+(cols.includes(k)?'checked':'')+'> '+fields[k]+'</label>'+(cols.includes(k)?button('left.'+k,'← Move left'):'')).join('')
 }
 function draw(){
   if(!$('#qrgrid')||!currentUser||isViewer())return
   const list=rows().filter(x=>R.norm([x.no,...Object.keys(fields).map(k=>value(x,k))].join(" ")).includes(R.norm(term))&&Object.keys(filters).every(k=>!filters[k]||value(x,k)===filters[k]))
   if(sort)list.sort((a,b)=>dir*String(value(a,sort)).localeCompare(String(value(b,sort)),"en",{numeric:true}))
   filteredRows=list
   const th=k=>'<th aria-sort="'+(sort===k?(dir>0?'ascending':'descending'):'none')+'">'+button('sort.'+k,(fields[k]||'Reference')+(sort===k?(dir>0?' ↑':' ↓'):''))+'</th>'
   if(page*size>=list.length)page=0
   loaded=list.slice(page*size,page*size+size)
   for(const id of selected)if(!loaded.some(x=>x.id===id))selected.delete(id)
   $('#qrtabs').innerHTML=open.map(id=>{const r=rows().find(x=>x.id===id);return r?button('open.'+id,r.no)+button('remove.'+id,'×'):''}).join('')
   $('#qrgrid').innerHTML='<div class="qscroll"><table class="qcards"><thead><tr>'+th('no')+cols.map(th).join('')+'</tr></thead><tbody>'+loaded.map((x,i)=>'<tr><td data-label="Reference">'+(canManageTickets()?'<input type="checkbox" data-ticket="'+i+'" aria-label="Select '+E(x.no)+'" '+(selected.has(x.id)?'checked':'')+'>':'')+button('open.'+x.id,x.no)+(canManageTickets()?button('edit.'+x.id,'Edit'):'')+'</td>'+cols.map(k=>'<td data-label="'+fields[k]+'" class="'+(k==='late'&&value(x,k)>0?'qwarn':'')+'">'+E(value(x,k))+'</td>').join('')+'</tr>').join('')+'</tbody></table></div><div class="qrow"><select id="p-size" aria-label="Rows per page">'+[10,20,50,100].map(n=>'<option '+(size===n?'selected':'')+'>'+n+'</option>').join('')+'</select>'+list.length+' results · Page '+(page+1)+(page?button('prev','Previous'):'')+(list.length>(page+1)*size?button('next','Next'):'')+'</div>'
   $('#qrbulk').innerHTML=canManageTickets()?'<select aria-label="Bulk priority"><option value="">Choose priority</option><option>A</option><option>B</option><option>C</option></select><input aria-label="Bulk owner" placeholder="Owner" maxlength="90" id="qr-owner"><input id="qr-date" aria-label="Bulk target date" type="date"><select id="qr-cat" aria-label="Bulk category"><option value="">Category</option>'+document.getElementById('f-category').innerHTML+'</select>'+button('apply','Apply to selection')+(undo?button('undo','Undo update'):''):''
 }
 host.oninput=e=>{if(e.target.id==='p-find'){term=e.target.value;page=0;draw()}}
 host.onchange=e=>{
   if(e.target.id==='p-size'){size=Number(e.target.value);page=0;draw()}
   const d=e.target.dataset
   if(d.f){filters[d.f]=e.target.value;page=0;draw()}
   if(d.col){cols=cols.filter(k=>k!==d.col);if(e.target.checked)cols.push(d.col);columns();draw()}
   if(d.ticket!=null){const id=loaded[d.ticket].id;selected[e.target.checked?'add':'delete'](id)}
 }
 host.onclick=async e=>{
   const b=e.target.closest('[data-rg]');if(!b||!currentUser||isViewer())return
   const [a,n]=b.dataset.rg.split('.')
   if(a==='export'){
     const data=[['Reference',...cols.map(k=>fields[k])],...filteredRows.map(x=>[x.no,...cols.map(k=>value(x,k))])]
     try{CoreExports.download(new Blob([await CoreExports.excel(data)]),'WWMC-Punch-Filtered.xlsx')}
     catch{showToast('Could not export the filtered punches. Try a smaller selection.','error')}
     return
   }
   if(a==='edit'&&canManageTickets())return CoreDesk.edit('tickets',n)
   if(a==='open'){
     const t=rows().find(x=>String(x.id)===n);if(!t)return
     open=[t.id,...open.filter(id=>id!==t.id)].slice(0,6);draw();return showDetail(t.id)
   }
   if(a==='remove')open=open.filter(id=>String(id)!==n)
   if(a==='left'){const i=cols.indexOf(n);if(i>0)cols.splice(i-1,0,...cols.splice(i,1));columns()}
   if(a==='sort'){dir=sort===n?-dir:1;sort=n;page=0}
   if(a==='prev')page--
   if(a==='next')page++
   if(a==='save'){localStorage.setItem(storage(),JSON.stringify({cols,filters,sort,dir,term,size}));showToast('View saved on this device.')}
   if(a==='reset'){localStorage.removeItem(storage());sort=term="";size=20;page=0;filters={};cols=defaults.slice();selected.clear();return load()}
   if(['apply','undo'].includes(a)&&canManageTickets()){
     const patch=Object.fromEntries(Object.entries({priority:$('#qrbulk select').value,responsible:$('#qr-owner').value.trim(),deadline:$('#qr-date').value,category:$('#qr-cat').value}).filter(([,v])=>v))
     const changes=a==='undo'?undo:loaded.filter(t=>selected.has(t.id)&&Object.entries(patch).some(([k,v])=>v!==t[k])).map(t=>{const from=L.project('tickets',t);return {type:'tickets',id:t.id,from,to:{...from,...patch}}})
     if(!changes?.length)return showToast('Select records and fill at least one changed field.','error')
     if(!confirm((a==='undo'?'Undo update':Object.keys(patch).join(', '))+' for '+changes.length+' ticket(s)?'))return
     try{
       await L.updateRecords(changes)
       undo=a==='undo'?null:changes.map(x=>({type:x.type,id:x.id,from:x.to,to:x.from}));selected.clear()
       invalidateTicketsCache();invalidateDashboardCache();changes.forEach(x=>invalidateTicketDetailCache(x.id));await loadTickets(true)
       showToast('Changes saved locally.')
     }catch(err){showToast(err.message,'error')}
   }
   draw()
 }
 const detail=window.showDetail
 window.showDetail=async function(id){
   activeId=id;await detail(id)
   if(!currentUser||activeId!==id||isViewer())return
   const body=document.getElementById('modal-body')
   if(!body||!body.querySelector('#tk-log'))return
   const photos=(L.rows.qas2_photos||[]).filter(p=>String(p.ticket_id)===String(id))
   const groups=['Before','After','Unclassified']
   const panel=document.createElement('section');panel.className='qbox'
   panel.innerHTML='<h3>Evidence</h3>'+groups.map(k=>'<div><b>'+k+'</b> '+photos.filter(p=>(p.stage||'Unclassified')===k).map(p=>/^data:image\/(jpeg|png|webp);base64,/.test(p.photo_data)?'<img alt="'+k+'" width="95" src="'+E(p.photo_data)+'">':'').join('')+'</div>').join('')+(canManageTickets()?'<div class="qrow"><select aria-label="Photo stage"><option>Before</option><option>After</option></select><input type="file" accept="image/*" aria-label="Add staged photo"></div>':'')
   body.append(panel)
   const file=panel.querySelector('input')
   if(file)file.onchange=async()=>{
     if(!file.files[0]||!canManageTickets())return
     try{
       const data=await compressImage(file.files[0])
       if(!canManageTickets()||activeId!==id)return
       await sbFetch('qas2_photos','POST',{ticket_id:id,stage:panel.querySelector('select').value,photo_data:data})
       invalidateTicketDetailCache(id);await showDetail(id)
     }catch(err){showToast(err.message,'error')}
   }
 }
 new MutationObserver(()=>{if(host.parentNode.classList.contains('active'))load()}).observe(host.parentNode,{attributes:true,attributeFilter:['class']})
 window.addEventListener('core-sync',()=>{if(getActiveTabState()==='register'&&currentUser)load()})
})()
