// Service worker lifecycle, in-memory cache and notification delivery doubles.
const vm=require('node:vm'),fs=require('node:fs'),assert=require('node:assert/strict')
const scope='https://offline.invalid/qas2/',url=scope+'wwmc.html'
const handlers={},opened=[],messages=[],store=new Map()
let windows=[],notice,online=true,focused=false
const self={registration:{scope,showNotification:async(title,options)=>notice=options},
  addEventListener:(name,handler)=>handlers[name]=handler,
  clients:{matchAll:async()=>windows,openWindow:async u=>opened.push(u)}}
const caches={open:async()=>({put:async(k,v)=>store.set(k,v),match:async k=>store.get(k)?.clone()})}
vm.runInNewContext(fs.readFileSync(__dirname+'/../../../sw.js','utf8'),{
  self,caches,URL,Response,fetch:async()=>{
    if(!online)throw Error('offline')
    return new Response('shell',{headers:{'Content-Type':'text/html'}})
  }
})
async function dispatch(name,params){
  let response
  const jobs=[]
  handlers[name]({...params,waitUntil:p=>jobs.push(p),respondWith:p=>response=p})
  await Promise.all(jobs)
  return response
}
async function notify(link){
  await dispatch('push',{data:{json:()=>({title:'private',body:'private',url:link})}})
  assert(!JSON.stringify(notice).includes('private'))
  await dispatch('notificationclick',{notification:{...notice,close(){}}})
}
;(async()=>{
  const nav=(url,mode='navigate')=>dispatch('fetch',{request:{url,method:'GET',mode}})
  online=false
  assert.equal((await nav(url)).status,503)
  online=true
  assert.equal(await nav(scope+'documents'),undefined)
  assert.equal(await nav(url,'cors'),undefined)
  assert.equal(await (await nav(url+'?version=1')).text(),'shell')
  online=false
  assert.equal(await (await nav(url)).text(),'shell')
  assert.deepEqual([...store.keys()],[url])
  await notify(url+'#cr=Q2-120')
  await notify('https://elsewhere.invalid/wwmc.html#cr=3')
  await notify(url+'#other')
  assert.deepEqual(opened,[url+'#cr=Q2-120',url,url])
  windows=[{url,focus:()=>focused=true,postMessage:m=>messages.push(m.open)}]
  await notify('wwmc.html#cr=Q2-121')
  assert(focused)
  assert.deepEqual(messages,[url+'#cr=Q2-121'])
  console.log('PASS: app-only offline fallback, notification privacy, existing and new CR windows')
})().catch(e=>{console.error(e);process.exitCode=1})
