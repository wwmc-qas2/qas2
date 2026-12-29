// ═════════ FILE STORAGE (Supabase Storage) ═════════
// Photos and documents are kept in the private bucket below. The database keeps only a short
// reference "sbs:<bucket>/<path>". Old rows that still hold the file itself (data:…) keep working.
const FILES_BUCKET='qas2-files';
const SB_REF='sbs:';
const isSbRef=v=>typeof v==='string'&&v.startsWith(SB_REF);
const isDataUrl=v=>typeof v==='string'&&v.startsWith('data:');
function sbRefSplit(ref){const s=ref.slice(SB_REF.length);const i=s.indexOf('/');return {bucket:s.slice(0,i),path:s.slice(i+1)};}
function sbEncPath(p){return String(p).split('/').map(encodeURIComponent).join('/');}
function sbNewName(ext){return Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,8)+(ext?'.'+ext:'');}
function sbSafeName(n){return String(n||'file').replace(/[^\w.\-]+/g,'_').replace(/_+/g,'_').slice(-90)||'file';}
async function dataUrlToBlob(u){const r=await fetch(u);return await r.blob();}
function sbExtFor(type,fallback){const m={'image/jpeg':'jpg','image/png':'png','image/webp':'webp','image/gif':'gif','application/pdf':'pdf'};return m[type]||fallback||'bin';}
let sbStorageBroken=false;   // set when the bucket is not there yet (setup SQL not run)
function sbUploadBlob(bucket,path,blob,onProgress){
  return new Promise((res,rej)=>{
    const x=new XMLHttpRequest();
    x.open('POST',SB_URL+'/storage/v1/object/'+bucket+'/'+sbEncPath(path));
    x.setRequestHeader('apikey',SB_KEY);x.setRequestHeader('Authorization','Bearer '+SB_KEY);
    x.setRequestHeader('Content-Type',blob.type||'application/octet-stream');x.setRequestHeader('x-upsert','false');x.setRequestHeader('cache-control','max-age=31536000');
    if(onProgress&&x.upload)x.upload.onprogress=e=>{if(e.lengthComputable)onProgress(e.loaded/e.total);};
    x.onload=()=>x.status>=200&&x.status<300?res(SB_REF+bucket+'/'+path):rej(new Error('Storage upload failed ('+x.status+'): '+(x.responseText||'').slice(0,160)));
    x.onerror=()=>rej(new Error('Network error while uploading'));
    x.send(blob);
  });
}
// Store one data URL (photo / file). Returns the reference; if Storage is not ready it returns the
// data URL unchanged so nothing is lost (it is saved in the database like before).
async function sbStoreDataUrl(v,folder,fileName){
  if(!isDataUrl(v))return v;
  if(sbStorageBroken)return v;
  try{
    const blob=await dataUrlToBlob(v);
    const name=fileName?sbNewName('')+'/'+sbSafeName(fileName):sbNewName(sbExtFor(blob.type,'jpg'));
    return await sbUploadBlob(FILES_BUCKET,folder+'/'+name,blob);
  }catch(e){
    if(/\((400|404)\)|bucket/i.test(e.message)){sbStorageBroken=true;console.warn('Storage not ready — keeping files in the database for now',e);}
    else console.warn('Storage upload failed — keeping file in the database',e);
    return v;
  }
}
async function sbStoreList(list,folder){const out=[];for(const v of (list||[]))out.push(await sbStoreDataUrl(v,folder));return out;}
// signed links (private bucket) — cached, asked for in batches
const sbUrlCache=new Map();const SB_URL_TTL=6*3600;
async function sbSignRefs(refs){
  const now=Date.now();const need=[...new Set(refs.filter(r=>isSbRef(r)&&!(sbUrlCache.get(r)?.exp>now+600000)))];
  const byB={};need.forEach(r=>{const {bucket,path}=sbRefSplit(r);(byB[bucket]=byB[bucket]||[]).push(path);});
  await Promise.all(Object.entries(byB).map(async([bucket,paths])=>{
    for(let i=0;i<paths.length;i+=100){const part=paths.slice(i,i+100);
      try{const r=await fetch(SB_URL+'/storage/v1/object/sign/'+bucket,{method:'POST',headers:{apikey:SB_KEY,Authorization:'Bearer '+SB_KEY,'Content-Type':'application/json'},body:JSON.stringify({expiresIn:SB_URL_TTL,paths:part})});
        const j=await r.json();(Array.isArray(j)?j:[]).forEach(o=>{if(!o||!o.signedURL)return;const s=o.signedURL;const url=/^https?:/.test(s)?s:SB_URL+'/storage/v1'+(s.startsWith('/')?s:'/'+s);
          sbUrlCache.set(SB_REF+bucket+'/'+o.path,{url,exp:Date.now()+SB_URL_TTL*1000});});}catch(e){console.warn('sign failed',e);}}
  }));
  return refs.map(r=>isSbRef(r)?(sbUrlCache.get(r)?.url||''):r);
}
async function sbFileUrl(v){if(!isSbRef(v))return v;return (await sbSignRefs([v]))[0];}
// replace every reference inside a piece of HTML (used before writing print / PDF windows)
async function sbResolveHtml(html){
  const refs=[...new Set((String(html).match(/sbs:[^"'\s)<>]+/g)||[]))];if(!refs.length)return html;
  const urls=await sbSignRefs(refs);const map=new Map(refs.map((r,i)=>[r,urls[i]]));
  return String(html).replace(/sbs:[^"'\s)<>]+/g,m=>map.get(m)||m);
}
// any <img src="sbs:…"> that appears in the page gets its real link automatically
(function(){
  const pending=new Set();let timer=null;
  const flush=async()=>{timer=null;const imgs=[...pending];pending.clear();
    const refs=imgs.map(i=>i.getAttribute('src'));const urls=await sbSignRefs(refs);
    imgs.forEach((im,k)=>{if(urls[k]&&im.getAttribute('src')===refs[k]){im.dataset.ref=refs[k];im.src=urls[k];}});};
  const take=el=>{if(el.tagName==='IMG'&&isSbRef(el.getAttribute('src'))){pending.add(el);}
    else if(el.querySelectorAll)el.querySelectorAll('img[src^="sbs:"]').forEach(i=>pending.add(i));};
  const mo=new MutationObserver(ms=>{ms.forEach(m=>{if(m.type==='attributes')take(m.target);else m.addedNodes.forEach(n=>n.nodeType===1&&take(n));});
    if(pending.size&&!timer)timer=setTimeout(flush,15);});
  const start=()=>{mo.observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:['src']});take(document.body);if(pending.size)flush();};
  if(document.body)start();else document.addEventListener('DOMContentLoaded',start);
})();

// ── State ──

function showToast(msg,type){
  const t=document.getElementById('toast');
  if(!t)return;
  t.textContent=msg;
  t.className='toast show';
  if(type==='error')t.style.background='#DC2626';
  else if(type==='success')t.style.background='#166534';
  else t.style.background='#1F3864';
  clearTimeout(t._timer);
  t._timer=setTimeout(()=>{t.className='toast';t.style.background='';},3200);
}

window.addEventListener('error',e=>{
  const msg=e?.error?.message||e?.message||'Unexpected error';
  showToast(msg,'error');
});
window.addEventListener('unhandledrejection',e=>{
  const msg=e?.reason?.message||String(e?.reason||'Unexpected error');
  showToast(msg,'error');
});

let currentUser=null, pendingPhotos=[], editingUserId=null, allTickets=[];
let allReportsCache=[];
let ticketsCache=[];
let ticketsLoadedAt=0;
let ticketsLoadingPromise=null;
let reportsLoadingPromise=null;
let reportsLoadedAt=0;
let reportsCacheDate='';
let dashboardCacheTickets=null;
let dashboardLoadedAt=0;
const ticketDetailCache=new Map();
const ticketPhotosCache=new Map();
const reportDetailCache=new Map();
