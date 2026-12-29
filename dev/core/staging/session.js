const stageFetch=window.fetch.bind(window)
let stageProfile=null,stageSets=null,testAccess='',stageSerial=0
const profileHeaders=token=>({apikey:STAGE_KEY,Authorization:'Bearer '+token,'Content-Type':'application/json'})
async function getSets(token){
 const response=await stageFetch(STAGE_ORIGIN+'/rest/v1/stage_sets?select=dataset,revision,payload',{headers:profileHeaders(token),cache:'no-store'})
 if(!response.ok)throw Error('Staging data unavailable')
 const sets=await response.json()
 if(!Array.isArray(sets)||!sets.length)throw Error('No staging access')
 return sets
}
async function sendChanges(changes,token){
 if(!token||!navigator.onLine)throw Error('Offline. Keep this page open, reconnect and retry.')
 const r=await stageFetch(STAGE_ORIGIN+'/rest/v1/rpc/stage_commit',{method:'POST',headers:profileHeaders(token),body:JSON.stringify({changes})})
 if(!r.ok){
   const reason=r.status===401?'Session ended. Sign in again.':'Save not confirmed. Check your access or reload to compare newer records.'
   showToast(reason,'error');throw Error(reason)
 }
 return r.json()
}
window.fetch=async function(input,opt={}){
 const url=new URL(String(input),location.href)
 if(url.protocol==='data:'||url.protocol==='blob:')return stageFetch(input,opt)
 if(url.origin!==STAGE_ORIGIN)return new Response('Not a staging request',{status:403})
 if(url.pathname==='/auth/v1/token'){
   const r=await stageFetch(input,opt)
   if(r.ok){testAccess=(await r.clone().json()).access_token;if(url.searchParams.get('grant_type')==='password'){stageProfile=stageSets=null;stageSerial++}}
   return r
 }
 if(url.pathname==='/auth/v1/logout'){
   stageProfile=stageSets=null;testAccess='';stageSerial++
   return stageFetch(input,opt)
 }
 if(url.pathname==='/rest/v1/rpc/core_current_profile'){
   const token=testAccess,serial=stageSerial
   const r=await stageFetch(input,opt)
   if(!r.ok)return r
   const p=(await r.clone().json())[0]
   if(!p?.active||!/^stage0[1-4]$/.test(p.username))return new Response('Unknown staging account',{status:403})
   if(!stageSets||stageProfile?.auth_user_id!==p.auth_user_id||JSON.parse(opt.body||'{}').grant_type==='password'){
     const fresh=await getSets(token)
     if(serial!==stageSerial||testAccess!==token)return new Response('Session changed',{status:409})
     stageSets=fresh;stageSerial++
   }
   stageProfile=p;Object.assign(previewUser,p)
   return r
 }
 if(url.pathname.startsWith('/storage/v1/')||url.pathname.startsWith('/functions/v1/'))return stageFetch(input,opt)
 return new Response('Only synthetic data is available',{status:403})
}
