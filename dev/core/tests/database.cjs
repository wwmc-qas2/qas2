// In-memory Postgres only. No connection string, Supabase keys or live data.
const {PGlite}=require('@electric-sql/pglite')
const {randomBytes,randomUUID,scryptSync,timingSafeEqual}=require('node:crypto')
const fs=require('node:fs'), vm=require('node:vm'), assert=require('node:assert/strict')
const read=path=>fs.readFileSync(__dirname+'/../'+path,'utf8')
const db=new PGlite()
const sql=read('review-login.sql')
const roles=['admin','supervisor','user','viewer']
async function run(){
 await db.exec(`
   create role anon nologin;
   create role authenticated nologin;
   create schema auth;
   create function auth.uid() returns uuid language sql stable as $$
    select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid
   $$;
   grant usage on schema auth to authenticated;
 `)
 await db.exec(sql)
 assert.equal((await db.query("select to_regclass('public.qas2_users') as t")).rows[0].t,null)
 console.log('PASS: SQL fixture, anonymous grants, 4 active, disabled and unlinked IDs, rollback')
 await db.exec(sql.slice(0,sql.indexOf('do $test$')))
 await db.exec('create table auth.local_credentials(email text primary key, uid uuid unique, salt bytea, digest bytea)')
 const passwords=[]
 for(let i=1;i<=6;i++){
   const pass=randomBytes(20).toString('hex'),salt=randomBytes(16)
   passwords.push(pass)
   await db.query('insert into auth.local_credentials values($1,$2,$3,$4)',
     ['fixture'+i+'@demo.invalid','00000000-0000-0000-0000-'+String(i).padStart(12,'0'),salt,scryptSync(pass,salt,32)])
 }
 // Local password service for this test only. Pass the verified subject to RLS.
 async function login(i,password){
   let token,uid
   const ctx=vm.createContext({SB_URL:'https://offline.invalid',SB_KEY:'fixture',clearTimeout(){},setTimeout(){},
     fetch:async(url,opt)=>{
       if(url.endsWith('/token?grant_type=password')){
         const body=JSON.parse(opt.body)
         const user=(await db.query('select * from auth.local_credentials where email=$1',[body.email])).rows[0]
         if(!user||!timingSafeEqual(user.digest,scryptSync(body.password,user.salt,32)))return new Response(null,{status:401})
         uid=user.uid
         token=randomUUID()
         return Response.json({user:{id:uid},access_token:token,refresh_token:randomUUID(),expires_in:3600})
       }
       assert.equal(url,'https://offline.invalid/rest/v1/rpc/core_current_profile')
       assert.equal(opt.headers.Authorization,'Bearer '+token)
       await db.exec('set local role authenticated')
       await db.query("select set_config('request.jwt.claim.sub',$1,true)",[uid])
       const profiles=(await db.query('select * from public.core_current_profile()')).rows
       await db.exec('reset role')
       return Response.json(profiles)
     }})
   vm.runInContext(read('../../wwmc.html').match(/^function roleRank.*$/m)[0]+'\n'+read('session.js'),ctx)
   return ctx.coreIdentity('password',{email:'fixture'+i+'@demo.invalid',password},0)
 }
 for(let i=1;i<=4;i++){
   const profile=await login(i,passwords[i-1])
   assert.equal(profile.role,roles[i-1])
   assert.equal(profile.username,'fixture'+i)
 }
 for(let i of [5,6])await assert.rejects(login(i,passwords[i-1]),/Inactive or unlinked/)
 await assert.rejects(login(1,'incorrect'),/Sign-in failed/)
 await db.exec('rollback')
 console.log('PASS: 6 temporary local password accounts, 4 mapped roles, disabled/unlinked and wrong password refused')
}
run().catch(e=>{console.error(e.message);process.exitCode=1}).finally(()=>db.close())
