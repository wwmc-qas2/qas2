// Offline differential test. Never writes the supplied source or starts an application.
'use strict'
const assert=require('node:assert/strict'), fs=require('node:fs'), crypto=require('node:crypto'), vm=require('node:vm')
const hash=b=>crypto.createHash('sha256').update(b).digest('hex')
const src=fs.readFileSync(process.argv[2])
assert.equal(hash(src),'2bbc548f18e0d57c549f7f5ae2d8e1b1e28473b043213a9485df4930d7b444dc')
const lines=src.toString().split('\n'), range=(a,b=a)=>lines.slice(a-1,b).join('\n')
const old=range(7493,7495), route=range(7514)
const replacement=`async function oprLoadIdx(){
  const x=await pidGetSet('opr_index')
  if(!Array.isArray(x)||x.some(row=>!row||typeof row!=='object'||!row.id)){
    oprIdx=null
    return null
  }
  oprIdx=x.filter(row=>!row.del)
  return oprIdx
}`
const routeReplacement=route+`
  if(!oprIdx){B.innerHTML='<div class="mr-warn" role="alert">Report index unavailable. No changes made. Check the connection before reopening reports.</div>';return;}`
const original=src.toString()
const proposal=original.replace(old,replacement).replace(route,routeReplacement)
assert.notEqual(proposal,original)
assert.equal(proposal.replace(routeReplacement,route).replace(replacement,old),original)
// Only send these two test fragments to the local in-memory browser harness.
if(process.argv[3]==='--fragments'){
  console.log(JSON.stringify({replacement,routeReplacement,digest:hash(proposal)}))
  process.exit(0)
}
const tests=['timeout','missing','empty','invalid','existing','deleted','malformedRow']
async function run(fn,entry,mode,role){
  const ctx=vm.createContext(Object.create(null),{codeGeneration:{strings:false,wasm:false}})
  const code=`
    const currentUser={role:${JSON.stringify(role)}}, log=[], mode=${JSON.stringify(mode)}
    const sbFetch=async (path,method='GET')=>{
      if(method!=='GET'||path!=='qas2_op_settings?select=value&key=eq.opr_index')throw Error('unplanned read')
      if(mode==='timeout')throw Error('simulated timeout')
      if(mode==='missing')return []
      const value=({existing:[{id:'A'},{id:'B',del:true}],empty:[],invalid:{},deleted:[{id:'B',del:true}],malformedRow:[{}]})[mode]
      return [{value}]
    }
    const sbUpsert=async (table,rows)=>{log.push(rows[0].key==='opr_index'?'index':'record');return []}
    const oprSeed=()=>({id:'S',no:'1',title:'Fixture'})
    let oprIdx=null, opPage='rep', B={innerHTML:''}
    ${range(2405)}
    ${range(6830)}
    ${range(8428,8429)}
    ${fn}
    async function open(){${entry}
       B.innerHTML='normal'
    }
    open().then(()=>JSON.stringify({writes:log,blocked:B.innerHTML!=='normal',rows:oprIdx?.length??null}))
  `
  return JSON.parse(await vm.runInContext(code,ctx,{timeout:900}))
}
;(async()=>{
 const rows=[]
 for(const role of ['viewer','user','supervisor','admin']){
   for(const t of tests){
     const a=await run(old,route,t,role), b=await run(replacement,routeReplacement,t,role)
     assert.deepEqual(a.writes,role!=='viewer'&&['timeout','missing','empty','invalid'].includes(t)?['record','index']:[])
     assert.deepEqual(b.writes,[])
     assert.equal(b.blocked,['timeout','missing','invalid','malformedRow'].includes(t))
     assert.equal(b.rows,b.blocked?null:t==='existing'?1:0)
     rows.push({role,scenario:t,current:a,proposed:b})
   }
 }
 console.log(JSON.stringify({scope:'Simulated report index reads only. Separate proposal. No release.',baseline:hash(src),proposal:hash(proposal),cases:rows.length,results:rows},null,2))
})().catch(e=>{console.error(e);process.exitCode=1})
