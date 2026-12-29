// Cache only the app shell. A cached page still requires a live session.
const cacheName='qas2-shell-v2'
const app=new URL('wwmc.html',self.registration.scope)
const isApp=u=>u.origin===app.origin && u.pathname===app.pathname && !u.username && !u.password
function target(input){
  try{
    const u=new URL(input,app)
    if(isApp(u)&&/^#cr=[\w-]{1,128}$/.test(u.hash))return app.href+u.hash
  }catch{}
  return app.href
}
self.addEventListener('install',event=>event.waitUntil(self.skipWaiting()))
self.addEventListener('activate',event=>event.waitUntil(self.clients.claim()))
self.addEventListener('fetch',event=>{
  const request=event.request
  if(request.method!=='GET'||request.mode!=='navigate'||!isApp(new URL(request.url)))return
  const response=fetch(request)
  event.waitUntil(response.then(res=>{
    if(!res.ok||res.redirected||!res.headers.get('content-type')?.includes('text/html')||
      /no-store|private/i.test(res.headers.get('cache-control')||''))return
    const copy=res.clone()
    return caches.open(cacheName).then(cache=>cache.put(app.href,copy))
  }).catch(()=>{}))
  event.respondWith(response.catch(async()=>{
    try{
      const cached=await (await caches.open(cacheName)).match(app.href)
      if(cached)return cached
    }catch{}
    return new Response('CORE is offline. Reconnect to sign in.',{status:503,headers:{'Content-Type':'text/plain'}})
  }))
})
self.addEventListener('push',event=>{
  let data
  try{data=event.data?.json()}catch{}
  const url=target(data?.url)
  event.waitUntil(self.registration.showNotification('QAS2 CORE',{
    body:'Open CORE to review a clarification update.',tag:new URL(url).hash||'core',
    icon:'icons/qas2-192.png',badge:'icons/qas2-192.png',data:{url},requireInteraction:true
  }))
})
self.addEventListener('notificationclick',event=>{
  event.notification.close()
  const url=target(event.notification.data?.url)
  event.waitUntil((async()=>{
    const windows=await self.clients.matchAll({type:'window',includeUncontrolled:true})
    for(const client of windows){
      if(!isApp(new URL(client.url))||!client.focus)continue
      if(url!==app.href)client.postMessage({open:url})
      return client.focus()
    }
    return self.clients.openWindow(url)
  })())
})
