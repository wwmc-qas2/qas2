// Node 24. All network calls are replaced inside isolated contexts.
const vm=require('node:vm'),assert=require('node:assert/strict'),fs=require('node:fs')
const read=path=>fs.readFileSync(__dirname+'/../../../supabase/functions/'+path+'.ts','utf8')
const compile=s=>require('node:module').stripTypeScriptTypes(s)
const pair=()=>{
  const k=require('node:crypto').createECDH('prime256v1')
  return [k.generateKeys('base64url'),k.getPrivateKey('base64url')]
}
const [pub,priv]=pair()
const origin='https://offline.invalid'
const env={SUPABASE_URL:origin,SUPABASE_ANON_KEY:'sample',SUPABASE_SERVICE_ROLE_KEY:'fixture',
 VAPID_PUBLIC_KEY:pub,VAPID_PRIVATE_KEY:priv,ANTHROPIC_API_KEY:'mock',CR_AI_MODEL:'mock'}
const cr={status:'O&M Lead Review',k:'demo',no:'sample',lead:{id:2},sign:{orig:{uid:1}}}
const endpoint='https://fcm.googleapis.com/mock'
const keys={p256dh:pair()[0],auth:require('node:crypto').randomBytes(16).toString('base64url')}
let sender=1,active=true,sent=0,ai=0,response='{"sections":{"bg":"sample"}}'
async function mock(url,options){
 if(url.endsWith('/rpc/core_current_profile')){
   assert.equal(options.headers.Authorization,'Bearer sample')
   return Response.json([{id:sender,active,auth_user_id:'fixture'}])
 }
 if(url.startsWith(origin+'/rest/v1/qas2_op_settings?')){
   const name=new URL(url).searchParams.get('key')
   if(name==='eq.crm:demo')return Response.json([{value:cr}])
   assert.equal(name,'eq.push:'+(sender===1?2:1))
   return Response.json([{value:[{endpoint,keys},{endpoint:origin+'/ignored',keys}]}])
 }
 if(url===endpoint){
   assert.equal(options.redirect,'error')
   assert(options.body.length>100 && options.headers.Authorization.startsWith('vapid '))
   sent++
   return new Response(null,{status:201})
 }
 assert.equal(url,'https://api.anthropic.com/v1/messages')
 ai++
 return Response.json({content:[{type:'text',text:response}]})
}
function create(name){
 let handler
 const source=read('_shared/core').replace('export ','')+'\n'+read(name+'/index').replace(/^import .*core.ts";/m,'')
 vm.runInNewContext(compile(source),{Deno:{env:{get:k=>env[k]},serve:f=>handler=f},Response,URL,fetch:mock,crypto,TextEncoder,atob,btoa,AbortSignal})
 return (body,token='Bearer sample',host=origin)=>handler(new Request(origin,{method:'POST',headers:{origin:host,authorization:token},body:JSON.stringify(body)}))
}
;(async()=>{
 const draft=create('cr-ai'),push=create('cr-push')
 for(const call of [draft,push]){
   assert.equal((await call({},'')).status,401)
   assert.equal((await call({},undefined,'https://other.invalid')).status,403)
   active=false
   assert.equal((await call({})).status,401)
   active=true
 }
 const body={action:'Generate CR Draft',text:'sample'}
 assert.equal((await (await draft(body)).json()).sections.bg,'sample')
 response='malformed'
 assert.equal((await draft(body)).status,502)
 assert.equal((await draft({...body,action:'Shorten'})).status,200)
 assert.equal(ai,3)
 const notify=kind=>push({kind,cr:'demo'})
 assert.equal((await notify('approved')).status,403)
 assert.equal((await (await notify('approval')).json()).sent,1)
 sender=2
 assert.equal((await notify('approval')).status,403)
 cr.status='SPV Review'
 assert.equal((await (await notify('approved')).json()).sent,1)
 cr.status='Not Accepted'
 assert.equal((await (await notify('notaccepted')).json()).sent,1)
 assert.equal(sent,3)
 console.log('PASS: mock AI draft, malformed reply, edit, identity, origin and 3 Web Push events')
})().catch(e=>{console.error(e);process.exitCode=1})
