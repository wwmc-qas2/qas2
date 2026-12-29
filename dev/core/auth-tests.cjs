const assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs')
const app=fs.readFileSync(__dirname+'/../../wwmc.html','utf8')
assert(!/password=eq\.|\.supabase\.co|eyJhbG/.test(app))
const code=fs.readFileSync(__dirname+'/session.js','utf8')
const ranks=app.match(/^function roleRank.*$/m)[0]
let failures=0
async function trial(role,mode='good'){
  const nodes={},noop=()=>{}
  let calls=0,shown=0,timer=null,expired=false,logout=false,reload=false,now=0
  const get=id=>nodes[id]??={style:{},value:''}
  const store={removeItem:noop,setItem:()=>{throw Error('Unexpected persisted credential')}}
  const test=vm.createContext({currentUser:null,document:{getElementById:get},plantSummary:{clear:noop},
    SB_URL:'https://offline.invalid',SB_KEY:'fixture',sessionStorage:store,localStorage:store,
    AbortSignal,Date:{now:()=>now},setTimeout:fn=>{timer=fn},clearTimeout:noop,
    showApp:()=>shown++,auditWrite:noop,location:{reload:()=>reload=true},DC:{clear:noop},sbUrlCache:new Map(),
    fetch:async(url,opts)=>{
      ++calls;assert(!url.includes('fixture-secret'));assert.equal(opts.method,'POST')
      if(url.includes('/logout')){logout=true;return new Response(null,{status:204})}
      assert.equal(opts.cache,'no-store')
      if(url.includes('/token?')){
        if(mode==='denied'||expired)return new Response(null,{status:401})
        if(mode==='broken')return Response.json({})
        const body=JSON.parse(opts.body)
        if(body.email)assert.equal(body.password,'fixture-secret')
        else assert.equal(body.refresh_token,'r')
        return Response.json({access_token:'token-'+calls,refresh_token:'r',expires_in:3600,user:{id:'uid'}})
      }
      assert(url.endsWith('/rpc/core_current_profile'))
      assert.match(opts.headers.Authorization,/^Bearer token-/)
      const profile={id:'demo',auth_user_id:mode==='mismatch'?'other':'uid',name:'Demo',role,active:mode!=='inactive',password:'excluded'}
      return Response.json(mode==='duplicates'?[profile,profile]:[profile])
    }})
  vm.runInContext(ranks+'\n'+code,test)
  get('login-user').value='demo';get('login-pass').value='fixture-secret'
  await Promise.all([test.doLogin(),test.doLogin()])
  assert.equal(get('login-pass').value,'')
  if(mode!=='good'||role==='unknown'){
    assert.equal(shown,0);assert.equal(test.currentUser,null);assert.throws(()=>test.coreBearer())
    failures++;return
  }
  assert.equal(shown,1);assert.equal(test.currentUser.role,role);assert.equal(test.currentUser.password,undefined)
  assert.equal(test.coreBearer(),'Bearer token-1');await timer();assert.equal(test.coreBearer(),'Bearer token-3')
  now=4000000;assert.throws(()=>test.coreBearer())
  expired=true;await timer()
  assert(reload&&logout);assert.equal(test.currentUser,null);assert.throws(()=>test.coreBearer())
}
;(async()=>{
 for(const r of ['viewer','user','supervisor','admin','unknown'])await trial(r)
 for(const m of ['denied','broken','mismatch','inactive','duplicates'])await trial('user',m)
 console.log('PASS: 4 profiles, '+failures+' blocked sign-ins, double submit, renewal, expiry, logout and redaction')
})().catch(e=>{console.error(e);process.exitCode=1})
