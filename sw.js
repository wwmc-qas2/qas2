// QAS2 CORE — minimal service worker: lets the site be installed as an app.
// Always goes to the network first so every update shows at once; keeps a copy
// of the page only to open something when there is no connection.
const C='qas2-shell-v1';
self.addEventListener('install',e=>self.skipWaiting());
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));
self.addEventListener('fetch',e=>{const r=e.request;if(r.method!=='GET')return;const u=new URL(r.url);
  if(u.origin!==location.origin||r.mode!=='navigate')return;   // data (Supabase), scripts and files are never touched
  e.respondWith(fetch(r).then(res=>{if(res.ok){const cp=res.clone();caches.open(C).then(c=>c.put('shell',cp));}return res;})
    .catch(()=>caches.open(C).then(c=>c.match('shell')).then(x=>x||new Response('<h3 style="font-family:Arial;padding:30px">No connection — reconnect and try again.</h3>',{headers:{'Content-Type':'text/html'}}))));});

// notifications (CR approvals) — shown even when CORE is closed
self.addEventListener('push',e=>{let d={};try{d=e.data?e.data.json():{};}catch(x){d={title:'QAS2 CORE',body:e.data&&e.data.text()};}
  e.waitUntil(self.registration.showNotification(d.title||'QAS2 CORE',{body:d.body||'',tag:d.tag||'core',icon:'icons/qas2-192.png',badge:'icons/qas2-192.png',data:{url:d.url||'wwmc.html'},requireInteraction:true}));});
self.addEventListener('notificationclick',e=>{e.notification.close();const url=(e.notification.data&&e.notification.data.url)||'wwmc.html';
  e.waitUntil(self.clients.matchAll({type:'window',includeUncontrolled:true}).then(L=>{for(const c of L){if(c.url.includes('wwmc.html')&&'focus' in c){c.postMessage({open:url});return c.focus();}}return self.clients.openWindow(url);}));});
