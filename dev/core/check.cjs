// Run with Node 22+ and JSZip 3 installed locally. No external requests.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),JSZip=require('jszip')
const app=fs.readFileSync(__dirname+'/../../wwmc.html','utf8')
const scripts=Array.from(app.matchAll(/^<script>\n([\s\S]*?)^<\/script>/gm),m=>m[1]).join('\n')
new vm.Script(scripts)
const src=name=>fs.readFileSync(__dirname+'/'+name,'utf8')
const noop=()=>{}
const rows=[0,1].map(()=>({html:'',insertAdjacentHTML(_,s){this.html+=s}}))
const elem={insertAdjacentHTML:noop,replaceChildren:noop,querySelector:()=>({}),querySelectorAll:()=>rows}
let fail=false,missing=false,archive,mark=false
const ctx=vm.createContext({
  document:{getElementById:()=>elem,body:{appendChild:noop},createElement:()=>({click:noop,remove:noop})},
  isAdmin:()=>ctx.currentUser.role==='admin',currentUser:{role:'admin'},
  sbFetch:async q=>{
    if(q.startsWith('qas2_op_meters?'))return ['A','B','PG-NET'].map(code=>({code,kind:'power',mode:'daily'}))
    if(q.startsWith('qas2_op_meter_readings?'))return [['A',150],['B',0],['PG-NET',140]].filter(([k])=>!(missing&&k==='B')).map(([meter_code,value])=>({meter_code,value,reading_date:'2026-01-01'}))
    if(q.startsWith('qas2_issues?'))throw Error()
    if(q.startsWith('qas2_op_events?'))return [{equipment:'<img>',kind:'Trip'}]
    return []
  },
  JSZip,window:{JSZip},crypto,TextEncoder,APP_BUILD:'test',SB_KEY:'mock',SB_URL:'https://example.invalid',
  SB_REF:'sbs:',OM_BUCKET:'qas2-om-manuals',isSbRef:v=>typeof v==='string'&&v.startsWith('sbs:'),
  sbFileUrl:async r=>'mock://'+r.slice(4),sbSafeName:n=>n,drToday:()=> '2026-01-01',
  setTimeout:noop,showToast:noop,localStorage:{setItem(){mark=true}},
  URL:{createObjectURL:b=>{archive=b}},fetch:async url=>{
    if(url.startsWith('mock:'))return new Response('TEST')
    const u=new URL(url), name=u.pathname.split('/').pop()
    if(!name)return Response.json({definitions:{qas2_om_files:{properties:{id:{}}},qas2_tickets:{properties:{id:{}}}}})
    if(fail && name==='qas2_tickets')return new Response('',{status:500})
    const data=({qas2_users:[{id:1,password:'fixture'}],qas2_tickets:Array.from({length:51},(_,id)=>({id})),qas2_om_files:[{kind:'file',storage_path:'manual.pdf'}],
      qas2_op_settings:[{value:{photo:'sbs:photos/test.jpg'}}]})[name]||[]
    const off=Number(u.searchParams.get('offset'))
    return Response.json(data.slice(off,off+50),{headers:{'Content-Range':'*/'+data.length}})
  }
})
const helpers=scripts.split('\n').filter(x=>/^(function (escapeHtml|opAdd|opISO|opNum|opShown|dpcIsGross|dpcVal|dpcPrev|opDays)\(|const (DPC_NET|OP_LEGACY)=)/.test(x)&&!x.endsWith('{'))
vm.runInContext(helpers.join('\n')+'\n'+scripts.slice(scripts.indexOf('function opMDay('),scripts.indexOf('// diesel used ='))+'\n'+src('overview.js')+'\n'+src('storage.js'),ctx)
;(async()=>{
  for(missing of [false,true]){
    for(const r of rows)r.html=''
    await vm.runInContext("plantSummary.show(true,'2026-01-01')",ctx)
    const values=Array.from(rows[0].html.matchAll(/<strong>(.*?)<\/strong>/g),m=>m[1])
    assert.deepEqual(values.slice(0,3),missing?['—','140','—']:['150','140','10'])
    assert.match(rows[1].html,/Unavailable or incomplete/);assert.doesNotMatch(rows[1].html,/<img>/)
  }
  for(const role of ['user','viewer','supervisor']){
    ctx.currentUser={role};await vm.runInContext('plantSummary.show(true)',ctx);assert(elem.hidden)
  }
  ctx.currentUser={role:'admin'}
  for(fail of [false,true]){
    mark=false;archive=null
    await vm.runInContext('smDownload()',ctx)
    assert(archive,elem.textContent)
    const zip=await JSZip.loadAsync(await archive.arrayBuffer(),{checkCRC32:true})
    const runRestore=async bytes=>require('node:child_process').spawnSync('python3',['-c','import io,sys,restore_check;restore_check.check(io.BytesIO(sys.stdin.buffer.read()))'],{cwd:__dirname,input:Buffer.from(bytes)})
    const trial=await runRestore(await archive.arrayBuffer())
    if(fail)assert.notEqual(trial.status,0)
    else {
      assert.equal(trial.status,0,trial.stderr.toString())
      console.log(trial.stdout.toString().trim())
      const damaged=await JSZip.loadAsync(await archive.arrayBuffer())
      damaged.file('data/qas2_tickets.json','[]')
      assert.notEqual((await runRestore(await damaged.generateAsync({type:'nodebuffer'}))).status,0)
    }
    const m=JSON.parse(await zip.file('manifest.json').async('string'))
    assert.equal(m.status,fail?'partial':'exported');assert.equal(mark,!fail);assert.equal(m.objects.length,2)
    assert(!JSON.parse(await zip.file('data/qas2_users.json').async('string'))[0].password)
    if(!fail)assert.equal(m.tables.qas2_tickets.rows,51)
    for(const [key,entry] of [...Object.entries(m.tables),...m.objects.map(f=>[f.name,f])]){
      const bytes=await zip.file(entry.name||'data/'+key+'.json').async('nodebuffer')
      assert.equal(require('node:crypto').createHash('sha256').update(bytes).digest('hex'),entry.sha256)
    }
  }
  console.log('PASS: bundle, readings, partial metrics, role isolation, text escaping, pagination, ZIP readback, file hashes, failure flags')
})().catch(e=>{console.error(e);process.exitCode=1})

;(async()=>{
  const memory=new Map()
  const db={setItem:(k,v)=>memory.set(k,v),getItem:k=>memory.get(k)}
  const test=vm.createContext({localStorage:db,sessionStorage:db,SB_URL:'https://example.invalid',SB_KEY:'mock',
    fetch:async(url,opts)=>{
      assert.equal(url,'https://example.invalid/rest/v1/rpc/core_verify_v1')
      assert.equal(opts.method,'POST')
      assert.equal(opts.cache,'no-store')
      assert.equal(JSON.parse(opts.body).account_secret,'dummy-only')
      return Response.json([{id:'1',role:'user',password:'dummy-only'}])
    }})
  vm.runInContext(src('session.js'),test)
  const [profile]=await test.coreVerify('demo','dummy-only')
  assert(!('password' in profile))
  memory.set('qas2_session',JSON.stringify({id:'123',role:'user',password:'dummy-only'}))
  assert.equal(test.loadSession().role,'user')
  assert(!memory.get('qas2_session').includes('dummy-only'))
  assert(!app.includes('password=eq.'))
  console.log('PASS: credentials excluded from URLs and persisted profiles')
})().catch(e=>{console.error(e);process.exitCode=1})
