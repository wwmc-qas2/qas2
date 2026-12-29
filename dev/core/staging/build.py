"""Create a staging-only site from the isolated Phase 5 bundle."""
import json,sys,re
from pathlib import Path
base=Path(__file__).resolve().parent
s=Path(sys.argv[1]).read_text()
cfg=json.loads((base/'stage.json').read_text())
url=cfg['url']
assert url=='https://yhanszpyxlcvjwxqntbn.supabase.co' and cfg['key'].startswith('sb_publishable_')
def sub(old,new):
 global s
 assert old in s,old[:70]
 s=s.replace(old,new)
def between(start,end,replacement):
 global s
 i=s.index(start);j=s.index(end,i)
 s=s[:i]+replacement+s[j:]
assert "connect-src 'none'" in s and "const CorePolish=" in s
sub("connect-src 'none'","connect-src "+url+" blob: data:")
sub('img-src data: blob:', 'img-src data: blob: '+url)
sub('frame-src blob:', 'frame-src blob: '+url)
between('const samples=new Map','</script>',"const STAGE_ORIGIN="+json.dumps(url)+",STAGE_KEY="+json.dumps(cfg['key'])+";\n"+(base/'session.js').read_text())
between('<aside dir="rtl" lang="ar"','</aside>',"""<aside dir="rtl" lang="ar" style="color:white;padding:14px;background:#143448;border-radius:12px">بيئة اختبار مشتركة · بيانات تجريبية فقط<br>استخدم حساب Staging المخصص لك. لا ترفع ملفات المحطة.</aside>"""[:-8])
sub("const SB_URL='https://offline.invalid';","const SB_URL=STAGE_ORIGIN;")
sub("const SB_KEY='development-only';","const SB_KEY=STAGE_KEY;")
sub("+'@demo.invalid'","+'@qas2-staging.example.org'")
sub("const FILES_BUCKET='qas2-files';","const FILES_BUCKET='qas2-stage-files';")
sub("function sbUploadBlob(bucket,path,blob,onProgress){","""function sbUploadBlob(bucket,path,blob,onProgress){
  if(!currentUser||bucket!==FILES_BUCKET)throw Error('Staging files only')
  path=currentUser.auth_user_id+'/'+path""")
sub("if(SB_URL==='https://offline.invalid'||sbStorageBroken)return v;","if(!currentUser)throw Error('Sign in to staging');")
between("    if(/\\((400|404)","\n  }\n}","    throw Error('File not uploaded. Keep the original and retry in staging.')")
sub("if(SB_URL!=='https://offline.invalid'||typeof previewData==='undefined')","if(SB_URL!==STAGE_ORIGIN||typeof previewData==='undefined')")
sub("url.hostname!=='offline.invalid'","url.origin!==STAGE_ORIGIN")
sub("const storeKey='core.basic.qa.v2'","const storeKey='core.staging.v1'")
sub("'core.basic.qa.v2.'","'core.staging.v1.'")
sub("let state,session=''","let revisions={},loadedSerial=-1,state,session=''")
between('   if(ready&&session===previewUser.username)return','   ready=true;lastRead=stamp();sync()',"""   if(ready&&session===previewUser.username&&stageSerial===loadedSerial)return
   if(!stageSets||!stageProfile||stageProfile.username!==previewUser.username)throw Error('Sign in to staging')
   paused=false;session=previewUser.username
   const old=JSON.parse(localStorage.getItem(key())||'null')
   revisions=Object.fromEntries(stageSets.map(s=>[s.dataset,s.revision]))
   state={tables:{...Object.fromEntries(Object.keys(seeds).map(k=>[k,[]])),...Object.fromEntries(stageSets.map(s=>[s.dataset,s.payload]))},version:(old?.version||0)+1,audit:old?.audit||[],bin:old?.bin||[],versions:old?.versions||[]}
   localStorage.setItem(key(),JSON.stringify(state));loadedSerial=stageSerial
""")
sub("function commit(draft){","""async function commit(draft){
   const serial=stageSerial,delta={}
   if(serial!==loadedSerial||!stageSets)throw Error('Session ended')
   for(const [k,v] of Object.entries(draft.tables)){
     if(JSON.stringify(v)!==JSON.stringify(state.tables[k])){
       if(!Object.hasOwn(revisions,k))throw Error('Dataset unavailable in staging: '+k)
       delta[k]={rev:revisions[k],rows:v}
     }
   }
   if(Object.keys(delta).length){
     const next=await sendChanges(delta,coreAccess)
     if(serial!==stageSerial)throw Error('Session changed. Check the saved record before retrying.')
     Object.assign(revisions,next)
   }""")
sub('const run=()=>{\n     if(!isAdmin()', 'const run=async()=>{\n     if(!isAdmin()')
sub('const apply=()=>{\n     if(!currentUser','const apply=async()=>{\n     if(!currentUser')
sub(' function modify(table,method,q,body){',' async function modify(table,method,q,body){')
sub('   commit(draft)','   await commit(draft)')
sub('await navigator.locks.request(key(),save):save()', 'await navigator.locks.request(key(),save):await save()')
sub("if(!table)return Response.json", "if(!table)return Response.json")
sub('LOCAL DEVELOPMENT','STAGING')
sub('LOCAL DEV','STAGING')
sub('Local training only','Shared staging')
sub('No server sync','Reload and sign in for updates')
sub('Local preview','Shared staging')
sub('Last local save','Last staging save')
sub('Offline training · Sample data only','Staging · Synthetic data only')
sub('CORE · Qassim 2 | Development','CORE | Qassim 2 · STAGING')
sub('This preview does not send notifications or synchronise to the station.','Separate staging project. No connection to the station.')
assert all(t not in s for t in ['fbuvnbehzqheqhfqzocy','demo-only','work-center','wc-open','service_role','sb_secret_'])
Path(sys.argv[2]).write_text(s)
