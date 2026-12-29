;const CorePolish=(()=>{
 const R=CoreRules,L=CoreLocal,E=x=>escapeHtml(String(x??'')),q=s=>document.querySelector(s)
 const rows=k=>(L.rows['qas2_'+k]||[]).filter(x=>!x.deleted_at)
 const band=items=>'<div class="p-kpi">'+items.join('')+'</div>'
 function overview(id,counts,routes){
   if(id!=='home')return ''
   return band([['register','Open punches'],['o.issues','Major issues open'],['c.Overdue','Overdue CRs'],['o.events','Events today']].filter(([k])=>routes[k]&&counts[k]).map(([k,t])=>'<button type="button" data-target="'+k+'"><span>'+t+'</span><b>'+counts[k][0]+'</b></button>'))
 }
 function units(){
   const list=rows('op_events').filter(x=>Number.isFinite(Date.parse(x.event_at))).sort((a,b)=>Date.parse(b.event_at)-Date.parse(a.event_at))
   return '<h3>Last recorded event · not live status</h3>'+band(['GT11','GT12','GT13','ST21','ST22'].map(k=>{
     const x=list.find(v=>v.equipment===k)
     return '<button type="button" data-unit="'+k+'"><b>'+k+'</b>'+E(x?.kind||'No event')+'<small>'+E(x?R.dateOf(x.event_at):'—')+'</small></button>'
   }))
 }
 function hours(){
   const items=rows('op_hours').filter(x=>x.hours!=null&&Number.isFinite(+x.hours)).sort((a,b)=>b.reading_date.localeCompare(a.reading_date))
   const pairs=[...new Set(items.map(x=>x.equip_code))].map(k=>{
     const a=items.find(x=>x.equip_code===k),b=items.find(x=>x.equip_code===k&&x.reading_date<a.reading_date)
     return {k,a,b,d:b?a.hours-b.hours:null}
   })
   const max=Math.max(1,...pairs.map(x=>x.d))
   return '<h3>Counter change · last two saved readings</h3>'+ (pairs.map(({k,a,b,d})=>'<div class="p-bar"><b>'+E(k)+'</b><progress max="'+max+'" value="'+Math.max(0,d)+'"></progress><span>'+(!b?'One reading':d<0?'Check counter':E(+d.toFixed(2))+' h')+'</span><small>'+E([b?.reading_date,a.reading_date].filter(Boolean).join(' → '))+'</small></div>').join('')||'No counter history')+'<hr>'
 }
 function calendar(groups,offset){
   const t=R.day(),date=new Date(t+'T12:00:00Z')
   date.setUTCMonth(date.getUTCMonth()+offset,1)
   const m=date.toISOString().slice(0,7),first=date.getUTCDay(),log=rows('op_changeovers').sort((a,b)=>String(b.done_date).localeCompare(String(a.done_date)))
   date.setUTCMonth(date.getUTCMonth()+1,0)
   const days=Array.from({length:date.getUTCDate()},(_,i)=>{
     const d=m+'-'+String(i+1).padStart(2,'0'),due=groups.filter(g=>g.due===d),done=log.filter(x=>x.done_date===d)
     return '<div style="'+(i?'':'grid-column:'+(first+1))+'" class="'+(t===d?'p-now':'')+'">'+(i+1)+due.map(g=>'<b>'+E(g.name)+'</b>').join('')+done.map(x=>'<small>✓ '+E(x.grp)+'</small>').join('')+'</div>'
   })
   return '<div class="qrow"><h3>'+m+' · Next due & completed</h3><button data-page="month:-1">Previous month</button><button data-page="month:0">Today</button><button data-page="month:1">Next month</button></div><div class="p-month">'+['Su','Mo','Tu','We','Th','Fr','Sa'].map(k=>'<strong>'+k+'</strong>').join('')+days.join('')+'</div><details><summary>Changeover history · '+log.length+'</summary>'+log.map(x=>'<p>'+E([x.done_date,x.grp,x.new_duty].join(' · '))+'</p>').join('')+'</details>'
 }
 function duration(x){
   const n=(Date.parse(x.back_at)-Date.parse(x.event_at))/60000
   return Number.isFinite(n)&&n>=0?'Time to return · '+Math.round(n)+' min':''
 }
 function flow(status){
   const steps=['Draft','O&M Lead Review','SPV Review','With EPC','EPC Response Received','Closed']
   if(!steps.includes(status))steps.push(status||'Unknown')
   return '<ol class="p-flow">'+steps.map(x=>'<li '+(status===x?'aria-current="step"':'')+'>'+E(x)+'</li>').join('')+'</ol>'
 }
 function history(items){
   const list=items.filter(x=>x.date).sort((a,b)=>String(b.date).localeCompare(String(a.date)))
   return list.length?'<details><summary>Equipment timeline · '+list.length+'</summary>'+list.map(x=>'<p>'+E(x.date)+' · '+E(x.label)+' · '+E(x.x.status||x.detail.slice(0,100))+'</p>').join('')+'</details>':''
 }
 function choose(id,labels,anchor){
   const v=q('#view-'+id),nav=document.createElement('div')
   nav.className='p-switch no-print'
   nav.innerHTML=labels.map((t,i)=>'<button type="button" aria-pressed="'+(!i)+'">'+t+'</button>').join('')
   v.querySelector(anchor).before(nav)
   v.dataset.mode='0'
   Array.from(nav.children).forEach((b,i)=>b.onclick=()=>{
     v.dataset.mode=String(i)
     for(const x of nav.children)x.setAttribute('aria-pressed',String(x===b))
   })
   new MutationObserver(()=>{if(!v.classList.contains('active'))nav.firstChild.click()}).observe(v,{attributes:true,attributeFilter:['class']})
 }
 choose('register',['Register','Detailed view & print selection','Closure follow-up'],'#q-punch')
 choose('docs',['Browse','Document management','Revision report'],'#doc-upload-form')
 const print=q('#view-register button[onclick^="printTickets"]')
 print?.addEventListener('click',e=>{
   if(q('#view-register').dataset.mode!=='0')return
   e.stopImmediatePropagation()
   const ids=[...document.querySelectorAll('#qrgrid [data-ticket]:checked')].map(c=>c.parentElement.querySelector('[data-rg^="open."]').dataset.rg.slice(5))
   if(ids.length)printTickets(ids)
   else {q('#view-register .p-switch button:nth-child(2)').click();showToast('Select tickets in the detailed view, then print.')}
 },true)
 const notes=q('#dr-activities')?.closest('.field')
 if(notes){
   const extra=document.createElement('details')
   extra.innerHTML='<summary>Other notes · optional</summary>'
   notes.before(extra);extra.append(notes)
   notes.querySelector('textarea').addEventListener('invalid',()=>extra.open=true)
 }
 function readings(){
   const counter=q('#p-empty')
   if(!counter)return
   const cells=[...document.querySelectorAll('#op-body input.op-in,#op-body input.op-hc')].filter(x=>!x.disabled&&!x.readOnly&&x.getClientRects().length)
   let n=0
   for(const c of cells){const empty=!c.value.trim();c.classList.toggle('p-missing',empty);if(empty)n++}
   const msg=cells.length?n+' of '+cells.length+' empty · ':''
   if(counter.textContent!==msg)counter.textContent=msg
 }
 document.addEventListener('input',e=>{if(e.target.closest('#op-body'))readings()})
 document.addEventListener('click',e=>{
   const b=e.target.closest('#section-hub [data-target],#view-ops [data-unit]')
   if(b?.dataset.target)CoreNav.go(b.dataset.target)
   if(b?.dataset.unit)CoreDesk.profile(b.dataset.unit)
 })
 // Work on a read-only copy so sorting cannot reorder editable forms or approval actions.
 const reader=document.createElement('dialog')
 reader.id='p-reader'
 reader.innerHTML='<div class="p-switch"><strong></strong><button type="button" data-close>Close</button></div><div class="p-switch"><input type="search" aria-label="Filter table" placeholder="Filter rows"><select aria-label="Rows per page"><option>10</option><option>20</option><option>50</option><option>100</option></select><button data-reset>Reset</button><button data-export>Excel</button><button data-print>Print / PDF</button></div><div class="p-scroll"><table></table></div><div class="p-switch"><button data-prev>Previous</button><output></output><button data-next>Next</button></div>'
 document.body.append(reader)
 const find=s=>reader.querySelector(s)
 find('[data-close]').onclick=()=>reader.close()
 reader.onclose=()=>{find('table').replaceChildren();find('input').value='';for(const b of reader.querySelectorAll('button:not([data-close]),input,select'))b.onclick=b.oninput=b.onchange=null}
 const load=k=>{try{return JSON.parse(localStorage.getItem(k))||{}}catch{return {}}}
 const save=(k,obj)=>{try{localStorage.setItem(k,JSON.stringify(obj))}catch{showToast('Preferences could not be saved on this device.','error')}}
 function resize(table,key){
   const widths=load(key+'.widths')
   Array.from(table.tHead.rows[0].cells).forEach((cell,i)=>{
     if(widths[i])cell.style.minWidth=widths[i]+'px'
     if(cell.querySelector('.p-grip'))return
     const grip=document.createElement('span')
     grip.className='p-grip';grip.title='Drag to resize · Double-click to reset'
     grip.onclick=e=>e.stopPropagation()
     grip.ondblclick=()=>{delete widths[i];cell.style.minWidth='';save(key+'.widths',widths)}
     grip.onpointerdown=e=>{
       e.stopPropagation();grip.setPointerCapture(e.pointerId)
       const start=cell.offsetWidth
       grip.onpointermove=v=>{widths[i]=Math.min(960,Math.max(60,start+v.clientX-e.clientX));cell.style.minWidth=widths[i]+'px'}
       grip.onlostpointercapture=()=>{grip.onpointermove=null;save(key+'.widths',widths)}
     }
     cell.append(grip)
   })
 }
 function focusTable(table,key,headers){
   const clean=cell=>{
     const copy=cell.cloneNode(true)
     copy.querySelectorAll('button,input,textarea,select,svg,.p-grip').forEach(x=>x.remove())
     return copy.textContent.trim()||cell.querySelector('button')?.textContent.trim()||''
   }
   const data=Array.from(table.tBodies[0].rows,tr=>Array.from(tr.cells,clean))
   const title=CoreNav.routes()[CoreNav.key()]?.n||'CORE'
   const input=find('input'),size=find('select'),pref=load(key)
   let col=pref.col??-1,dir=pref.dir||1,page=0,filtered=[]
   input.value=pref.term||'';size.value=pref.size||'20'
   find('strong').textContent=title+' · Loaded rows'
   function draw(){
     const n=Number(size.value)
     filtered=data.filter(r=>R.norm(r.join(' ')).includes(R.norm(input.value)))
     if(col>=0)filtered.sort((a,b)=>dir*a[col].localeCompare(b[col],'en',{numeric:true}))
     find('table').innerHTML='<thead><tr>'+headers.map((h,i)=>'<th aria-sort="'+(col===i?dir===1?'ascending':'descending':'none')+'"><button>'+E(h)+(col===i?dir===1?' ↑':' ↓':'')+'</button></th>').join('')+'</tr></thead><tbody>'+filtered.slice(page*n,page*n+n).map(r=>'<tr>'+r.map(x=>'<td>'+E(x)+'</td>').join('')+'</tr>').join('')+'</tbody>'
     find('output').textContent=filtered.length+' rows · '+(page+1)+' / '+Math.max(1,Math.ceil(filtered.length/n))
     find('[data-prev]').disabled=!page;find('[data-next]').disabled=(page+1)*n>=filtered.length
     reader.querySelectorAll('th button').forEach((b,i)=>b.onclick=()=>{dir=i===col?-dir:1;col=i;page=0;draw()})
     resize(find('table'),key)
     save(key,{col,dir,size:size.value,term:input.value})
   }
   input.oninput=size.onchange=()=>{page=0;draw()}
   find('[data-prev]').onclick=()=>{page--;draw()}
   find('[data-next]').onclick=()=>{page++;draw()}
   find('[data-reset]').onclick=()=>{input.value='';size.value='20';col=-1;page=0;draw()}
   find('[data-print]').onclick=()=>{const report=[headers,...filtered];reader.close();CoreExports.printReport(title,report)}
   find('[data-export]').onclick=async()=>{
     try{CoreExports.download(new Blob([await CoreExports.excel([headers,...filtered])]),'WWMC-CORE.xlsx')}
     catch{showToast('Export failed. Try fewer rows.','error')}
   }
   draw();reader.showModal();input.focus()
 }
 function enhance(){
   if(!currentUser||L.session!==currentUser.username){if(reader.open)reader.close();return}
   const view=q('.content .view.active')
   if(view?.id==='view-dailyreport'&&q('#dr-activities').value.trim())notes.parentNode.open=true
   if(!view||['view-users','view-handover'].includes(view.id))return
   readings()
   for(const table of view.querySelectorAll('table')){
     if(table.closest('[id*="handover"],[id*="users"],.print-only')||table.tHead?.rows.length!==1||table.tBodies.length!==1)continue
     const cells=table.tHead.rows[0].cells
     if(cells.length<2||table.querySelector('td[colspan],th[colspan],td[rowspan],th[rowspan]'))continue
     const headers=Array.from(cells,x=>x.textContent.trim().replace(/ [↑↓]$/,''))
     const key='core.grid.'+L.session+'.'+CoreNav.key()+'.'+headers.join('|')
     if(table.dataset.pKey===key&&table.tHead.querySelector('.p-grip'))continue
     table.dataset.pKey=key
     table.classList.add('p-table')
     resize(table,key)
     if(table.querySelector('tbody input:not([type=checkbox]),textarea,select')||!table.tBodies[0].rows.length)continue
     const btn=document.createElement('button')
     btn.className='p-expand no-print';btn.type='button';btn.textContent='⛶  Table view'
     btn.title='Sort, filter, print or export loaded rows'
     btn.onclick=()=>focusTable(table,key,headers)
     if(table.previousElementSibling?.matches('.p-expand'))table.previousElementSibling.remove()
     table.before(btn)
   }
 }
 let timer
 const schedule=()=>{clearTimeout(timer);timer=setTimeout(enhance,70)}
 new MutationObserver(schedule).observe(q('#main-app .content'),{childList:true,subtree:true,attributes:true,attributeFilter:['class']})
 window.addEventListener('core-sync',schedule)
 window.addEventListener('resize',schedule)
 return {overview,units,hours,calendar,duration,flow,history}
})()
