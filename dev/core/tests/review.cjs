const {JSDOM}=require('jsdom')
const {indexedDB}=require('fake-indexeddb')
const fs=require('fs')
const html=fs.readFileSync(process.argv[2],'utf8')
const dom=new JSDOM(html,{runScripts:'dangerously',url:'https://offline.invalid/demo',pretendToBeVisual:true,beforeParse(w){
Object.defineProperty(w,'crypto',{value:crypto})
Object.assign(w,{setImmediate,clearImmediate,CSS:{escape:s=>s},indexedDB,structuredClone,Response,TextEncoder,TextDecoder,AbortSignal,matchMedia:()=>({matches:false}),scrollTo(){}})
w.HTMLDialogElement.prototype.showModal=function(){this.open=true}
w.HTMLDialogElement.prototype.close=function(){this.open=false;this.onclose?.()}
w.HTMLElement.prototype.scrollIntoView=()=>{}
w.HTMLCanvasElement.prototype.getContext=()=>null
}})
const w=dom.window,d=w.document,$=q=>d.querySelector(q),delay=ms=>new Promise(r=>setTimeout(r,ms))
;(async()=>{
const checks=[],errors=[]
w.addEventListener('error',e=>errors.push(e.message))
w.addEventListener('unhandledrejection',e=>errors.push(String(e.reason)))
const compact=s=>String(s||'').replace(/\s+/g,' ').trim().slice(0,85)
function scan(page,root){
 if(!root)throw Error('Page not rendered '+page)
 const controls=[]
 for(const el of root.querySelectorAll('button,select,input,textarea,summary,a[href],[role=button]')){
   if(el.closest('#handover-report,[id*=handover],#view-users')||el.type==='hidden')continue
   const name=compact(el.getAttribute('aria-label')||el.title||el.closest('label')?.textContent||el.placeholder||(el.tagName==='SELECT'?'':el.textContent)||el.id||el.getAttribute('data-q')||el.name)
   const fn=['onclick','onchange','oninput','onkeydown'].map(a=>el.getAttribute(a)).filter(Boolean).join(' ')
   const missing=[]
   for(const m of fn.replace(/'[^']*'|"[^"]*"/g,'').matchAll(/(?:^|[; ])(\w+)\s*\(/g)){
     if(!['if','for','while','switch','function','return','catch','typeof','async','await','new'].includes(m[1])&&typeof w[m[1]]!=='function'&&m[1]!=='opEl'&&!/^(const|let|var) /.test(fn))missing.push(m[1])
   }
   controls.push({type:el.tagName.toLowerCase(),name,id:el.id,missing,disabled:el.disabled===true,hidden:!!el.closest('[hidden],[style*="display:none"],[style*="display: none"]'),options:el.options?[...el.options].map(o=>compact(o.textContent)):[]})
 }
 console.log(page,controls.length);checks.push({page,controls})
}
await delay(170)
scan('Login',$('#login-screen'))
$('#login-user').value='demo01';$('#login-pass').value='demo-only';$('#login-submit-btn').click()
await delay(650)
w.confirm=()=>false
scan('Navigation',$('#qn'));scan('Toolbar',$('#qh'));scan('Mobile',$('#qb'))
for(const k of Object.keys(w.CoreNav.routes())){
 if(['users','activity','backups'].includes(k))continue
 try{
 await w.CoreNav.go(k)
 await delay(260)
 const dialog=$('dialog[open]')
 const modal=$('.modal-bg.show')
 const view=dialog||modal||$('.view.active')
 if(k.startsWith('o.')&&w.eval('opPage')!==k.slice(2))throw Error('Wrong Operations page')
 if(k.startsWith('m.')&&$('.view.active').id!=='view-monthly')throw Error('Wrong monthly page')
 scan(k,view)
 if(dialog)dialog.close()
 if(modal)modal.querySelector('button')?.click()
 }catch(e){errors.push(k+' '+e.message)}
}
for(const k of ['commands','home','quality','help','find','notifications','preferences','drafts']){
 w.eval('CoreDesk').show(k);scan('Tools / '+k,$('#cd'));$('#cd').close()
}
for(const k of ['tickets','documents','daily_reports']){
 const v=w.eval('CoreRecords').list(k)[0]
 w.eval('CoreDesk').edit(k,v.id);scan('Editor / '+k,$('#cd'));$('#cd').close()
}
await w.CoreNav.go('register')
await w.showDetail(101);scan('Punch detail',$('#modal-bg'));w.closeModal()
await w.editTicket(101);await delay(50);scan('Punch edit',$('#edit-modal-bg'));w.closeEditModal()
await w.CoreNav.go('o.events');await delay(250);w.evEdit();await delay(50);scan('Log event',$('#ev-bg'));w.evClose()
await w.CoreNav.go('cr');await w.crmOpen('demo');await delay(250);scan('Clarification editor',$('#view-cr'))
const counts=checks.reduce((a,p)=>a+p.controls.length,0)
const missing=[...new Set(checks.flatMap(p=>p.controls.flatMap(x=>x.missing)))]
fs.writeFileSync(process.argv[3],JSON.stringify({checks,errors,missing}))
console.log({pages:checks.length,counts,errors,missing})
w.close()
})().catch(e=>{console.error(e);process.exit(1)})
