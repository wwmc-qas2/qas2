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
