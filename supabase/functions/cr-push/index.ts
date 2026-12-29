// @ts-nocheck
// Supabase Edge Function "cr-push" — phone / desktop notifications for CR approvals (QAS2 CORE).
// The message text is built here from the CR itself, so the site cannot be used to send arbitrary notifications.
// Secrets: VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY (made in CORE ▸ CR ▸ Settings ▸ Phone notifications), optional VAPID_SUBJECT, CR_PUSH_ORIGINS.
// SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are provided by Supabase automatically.
// Web Push (RFC 8291 aes128gcm + RFC 8292 VAPID) with WebCrypto only — same code runs in Deno (Supabase Edge) and Node.
const te=new TextEncoder();
const b64u={enc:(u8)=>{let s='';u8=new Uint8Array(u8);for(let i=0;i<u8.length;i++)s+=String.fromCharCode(u8[i]);return btoa(s).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');},
  dec:(s)=>{s=s.replace(/-/g,'+').replace(/_/g,'/');while(s.length%4)s+='=';const b=atob(s);return Uint8Array.from(b,c=>c.charCodeAt(0));}};
const cat=(...a)=>{const n=a.reduce((x,y)=>x+y.length,0);const o=new Uint8Array(n);let p=0;for(const x of a){o.set(x,p);p+=x.length;}return o;};
async function hkdf(salt,ikm,info,len){const k=await crypto.subtle.importKey('raw',ikm,'HKDF',false,['deriveBits']);return new Uint8Array(await crypto.subtle.deriveBits({name:'HKDF',hash:'SHA-256',salt,info},k,len*8));}
async function encrypt(payload,p256dh,auth){const ua=b64u.dec(p256dh),sec=b64u.dec(auth);
  const eph=await crypto.subtle.generateKey({name:'ECDH',namedCurve:'P-256'},true,['deriveBits']);const asPub=new Uint8Array(await crypto.subtle.exportKey('raw',eph.publicKey));
  const uaKey=await crypto.subtle.importKey('raw',ua,{name:'ECDH',namedCurve:'P-256'},false,[]);const shared=new Uint8Array(await crypto.subtle.deriveBits({name:'ECDH',public:uaKey},eph.privateKey,256));
  const ikm=await hkdf(sec,shared,cat(te.encode('WebPush: info\0'),ua,asPub),32);const salt=crypto.getRandomValues(new Uint8Array(16));
  const cek=await hkdf(salt,ikm,te.encode('Content-Encoding: aes128gcm\0'),16),nonce=await hkdf(salt,ikm,te.encode('Content-Encoding: nonce\0'),12);
  const key=await crypto.subtle.importKey('raw',cek,'AES-GCM',false,['encrypt']);const ct=new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM',iv:nonce},key,cat(te.encode(payload),new Uint8Array([2]))));
  const rs=new Uint8Array([0,0,16,0]);return cat(salt,rs,new Uint8Array([asPub.length]),asPub,ct);}
async function vapidAuth(endpoint,pubB64,privB64,subject){const pub=b64u.dec(pubB64);const jwk={kty:'EC',crv:'P-256',x:b64u.enc(pub.slice(1,33)),y:b64u.enc(pub.slice(33,65)),d:privB64,ext:true};
  const key=await crypto.subtle.importKey('jwk',jwk,{name:'ECDSA',namedCurve:'P-256'},false,['sign']);const aud=new URL(endpoint).origin;
  const h=b64u.enc(te.encode(JSON.stringify({typ:'JWT',alg:'ES256'}))),p=b64u.enc(te.encode(JSON.stringify({aud,exp:Math.floor(Date.now()/1000)+12*3600,sub:subject})));
  const sig=new Uint8Array(await crypto.subtle.sign({name:'ECDSA',hash:'SHA-256'},key,te.encode(h+'.'+p)));return `vapid t=${h}.${p}.${b64u.enc(sig)}, k=${pubB64}`;}
async function sendPush(sub,payload,V,fetchFn=fetch){const body=await encrypt(payload,sub.keys.p256dh,sub.keys.auth);
  return fetchFn(sub.endpoint,{method:'POST',redirect:'error',signal:AbortSignal.timeout(10000),headers:{Authorization:await vapidAuth(sub.endpoint,V.pub,V.priv,V.subject),'Content-Encoding':'aes128gcm','Content-Type':'application/octet-stream',TTL:'86400',Urgency:'high'},body});}

const SB=Deno.env.get("SUPABASE_URL")!,SR=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const V={pub:Deno.env.get("VAPID_PUBLIC_KEY")||"",priv:Deno.env.get("VAPID_PRIVATE_KEY")||"",subject:Deno.env.get("VAPID_SUBJECT")||"mailto:core@wwmc-qas2.local"};
const ORIGINS=(Deno.env.get("CR_PUSH_ORIGINS")||"https://offline.invalid").split(",").map(s=>s.trim());
let day="",used=0;
const getSet=async(key:string)=>{const r=await fetch(`${SB}/rest/v1/qas2_op_settings?select=value&key=eq.${encodeURIComponent(key)}`,{headers:{apikey:SR,Authorization:"Bearer "+SR}});const j=await r.json();return j&&j[0]?j[0].value:null;};
const putSet=(key:string,value:unknown)=>fetch(`${SB}/rest/v1/qas2_op_settings?on_conflict=key`,{method:"POST",headers:{apikey:SR,Authorization:"Bearer "+SR,"Content-Type":"application/json",Prefer:"resolution=merge-duplicates"},body:JSON.stringify([{key,value}])});
import { coreMember } from "../_shared/core.ts";
Deno.serve(async(req)=>{const origin=req.headers.get("origin");const h={"Access-Control-Allow-Origin":origin&&ORIGINS.includes(origin)?origin:ORIGINS[0],"Access-Control-Allow-Headers":"authorization, apikey, content-type","Access-Control-Allow-Methods":"POST, OPTIONS","Vary":"Origin"};
  const out=(o:unknown,s=200)=>new Response(JSON.stringify(o),{status:s,headers:{...h,"Content-Type":"application/json"}});
  if(req.method==="OPTIONS")return new Response("ok",{headers:h});if(!origin||!ORIGINS.includes(origin))return out({error:"Origin not allowed"},403);
  if(req.method!=="POST")return out({error:"POST only"},405);
  const member=await coreMember(req);
  if(!member)return out({error:"Sign in required"},401);
  if(!V.pub||!V.priv)return out({error:"VAPID keys are not set for cr-push"},500);
  const today=new Date().toISOString().slice(0,10);if(today!==day){day=today;used=0;}if(++used>500)return out({error:"Daily limit reached"},429);
  let b:any;try{b=await req.json();}catch{return out({error:"Bad request"},400);}
  if(!b || !b.cr || !["approval","approved","notaccepted"].includes(b.kind))return out({error:"Invalid request"},400);
  const d=await getSet("crm:"+String(b.cr||""));if(!d)return out({error:"CR not found"},404);
  const sender=b.kind==="approval"?d.sign?.orig?.uid:d.lead?.id;
  const expected={approval:"O&M Lead Review",approved:"SPV Review",notaccepted:"Not Accepted"};
  if(!sender||String(sender)!==member||expected[b.kind]!==d.status)return out({error:"Approval state mismatch"},403);
  let to="",title="",body="";const subj=String(d.f?.subject||"").slice(0,120);
  if(b.kind==="approval"){if(d.status!=="O&M Lead Review"||!d.lead)return out({sent:0,skip:"not waiting"});to=String(d.lead.id);title=`CR ${d.no} — waiting for your approval`;body=`${subj}\nFrom: ${d.sign?.orig?.name||""}`;}
  else if(b.kind==="approved"||b.kind==="notaccepted"){to=String(d.sign?.orig?.uid||"");if(!to)return out({sent:0});title=b.kind==="approved"?`CR ${d.no} approved`:`CR ${d.no} not accepted`;body=`${subj}\nBy: ${d.lead?.name||""}`;}
  else return out({error:"Unknown kind"},400);
  const subs:any[]=(await getSet("push:"+to))||[];let sent=0,dead=0;const url=(origin+"/qas2/wwmc.html#cr="+encodeURIComponent(d.k));
  for(const s of subs){if(s.dead)continue;try{
    const target=new URL(s.endpoint);
    if(target.protocol!=="https:"||target.username||target.password||target.port||
       !["fcm.googleapis.com","updates.push.services.mozilla.com","web.push.apple.com"].includes(target.hostname))continue;
    const r=await sendPush(s,JSON.stringify({title,body,url,tag:"cr-"+d.k}),V);if(r.status===404||r.status===410){s.dead=new Date().toISOString();dead++;}else if(r.ok)sent++;}catch(e){console.warn("Notification unavailable");}}
  if(dead)await putSet("push:"+to,subs);return out({sent,dead,subs:subs.length});});
