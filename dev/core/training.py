"""Build the private training site. No credentials, server requests or live records."""
from pathlib import Path
import re,sys,subprocess
root=Path(__file__).resolve().parents[2]
from modules import bundle
s=bundle((root/'wwmc.html').read_text())
s=s.replace("if('serviceWorker' in navigator&&","if(false&&")
s=re.sub('<link [^>]+>', '',s)
s=s.replace('<head>',"""<head><meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data: blob:; style-src 'unsafe-inline'; script-src 'unsafe-inline'; connect-src 'none'; frame-src blob:; form-action 'none'; base-uri 'none'">
<script>
const previewUser={id:'demo',name:'Training account',username:'demo',role:'admin',active:true};
const trainingDay=new Date(Date.now()+10800000).toISOString().slice(0,10);
const previewData={qas2_users:[previewUser],
qas2_documents:[{id:1,title:'Auxiliary system checklist',system_name:'GT11',file_name:'GT11-checklist.txt',date:trainingDay}],
qas2_daily_reports:[{id:1,report_date:trainingDay,title:'Training shift summary',description:'GT11 daily activities',status:'Submitted'}],
qas2_om_nodes:[{id:1,name:'Compressed air',title:'Compressed air O&M',status:'A',date:trainingDay}],
qas2_op_settings:[{key:"crm_index",value:[{k:"demo",no:"DEMO-001",project:"Q2",due:"2026-12-01",status:"With EPC",subject:"Training example"}]}],
qas2_op_meters:['PG-GT11','PG-GT12','PG-GT13','PG-ST21','PG-ST22','PG-NET','FG-CONS','DOT-1','DOT-2'].map((code,i)=>({code,name:code,kind:i<6?'power':i===6?'fuel':'diesel',unit:i<6?'MWh':i===6?'Nm³':'m',mode:i<7?'daily':'level',active:true})),
qas2_op_events:[{id:1,equipment:'GT13',kind:'Trip',cause:'Training example',event_at:new Date().toISOString()}],
qas2_tickets:[{id:'sample',no:'TEST-001',priority:'B',status:'OPEN',system_name:'Cooling water',description:'Training example',date_raised:new Date().toISOString().slice(0,10)}],
qas2_issues:[{id:1,no:1,title:'Training example',status:'Open'}],qas2_mr_cr_cases:[{id:1,cr_no:'DEMO-001',status:'Issued',subject:'Training example'}]};
previewData.qas2_op_meter_readings=previewData.qas2_op_meters.map(({code},i)=>({meter_code:code,reading_date:new Date(Date.now()+10800000).toISOString().slice(0,10),value:[1820,1320,0,0,0,2960,742000,8.7,8.5][i]}));
const samples=new Map([['demo01','admin'],['demo02','supervisor'],['demo03','user'],['demo04','viewer']]);
let testAccess='';
window.fetch=async(input,opt={})=>{
 const url=new URL(String(input),location.href),name=url.pathname.split('/').pop();
 if(url.hostname!=='offline.invalid')return new Response('',{status:404});
 const denied=()=>new Response('Training mode only',{status:403});
 if(url.pathname==='/auth/v1/token'){
   const body=JSON.parse(opt.body),username=body.email?.split('@')[0],role=samples.get(username);
   if(body.refresh_token!=='sample-refresh'){
     if(!role||body.email!==username+'@demo.invalid'||body.password!=='demo-only')return denied();
     Object.assign(previewUser,{role,username,id:username,name:'Training · '+role,auth_user_id:'sample-'+username});
   }else if(!testAccess)return denied();
   testAccess='sample-'+previewUser.role;
   return Response.json({access_token:testAccess,refresh_token:'sample-refresh',expires_in:3600,user:{id:previewUser.auth_user_id}});
 }
 if(!testAccess||opt.headers?.Authorization!=='Bearer '+testAccess)return denied();
 if(name==='logout'){testAccess='';return new Response(null,{status:204});}
 if(name==='core_current_profile')return Response.json([previewUser]);
 if(name==='qas2_op_settings' && url.searchParams.has('key') && url.searchParams.get('key')!=='eq.crm_index')return Response.json([]);
 if(opt.method && opt.method!=='GET')return denied();
 if(name==='qas2_op_meter_readings' && url.searchParams.getAll('reading_date').some(x=>x.startsWith('lte.')&&x.slice(4)!==previewData.qas2_op_meter_readings[0].reading_date))return Response.json([]);
 return Response.json(previewData[name]||[]);
};
</script>""",1)
s=s.replace('<body>',"""<body><div style="position:fixed;bottom:6px;left:6px;z-index:2147483647;font:600 12px Arial;color:#332b02;background:#ffe094;padding:7px 11px;border-radius:6px;pointer-events:none">TEST • Sample data • No live connection</div>""",1)
s=s.replace('<title>QAS2 — CORE</title>','<title>CORE · Testing</title>')
s=s.replace('Welcome back','CORE Testing').replace('Sign in to QAS2 CORE Platform','Offline training · Sample data only')
s=s.replace('autocomplete="username"','autocomplete="off"').replace('autocomplete="current-password"','autocomplete="off"')
s=s.replace('id="login-error"','id="login-error" role="alert"')
s=s.replace('<div class="login-hint">Authorised personnel only &nbsp;·&nbsp; QAS2 Plant</div>',"""
<aside dir="rtl" lang="ar" style="line-height:1.65;font:14px/1.7 Arial,sans-serif;background:#142b42;color:#f4f8ff;padding:12px 15px;border-radius:10px">
<strong>تجربة محلية فقط</strong> · لا تدخل بيانات عملك.<br>
اسم المستخدم <bdi>demo01</bdi> وكلمة المرور <bdi>demo-only</bdi>
<details><summary style="cursor:pointer;color:#91e9ca">حسابات التدريب الأخرى</summary>
<div dir="ltr">demo02 · Supervisor<br>demo03 · User<br>demo04 · Viewer</div>
كلمة المرور التجريبية نفسها لكل الحسابات. الحفظ على النظام الرسمي معطّل.</details></aside>""")
assert 'trainingStart' not in s and 'demo01' in s and 'حسابات التدريب الأخرى' in s
assert 'supabase.co' not in s and 'eyJhbG' not in s and 'fbuvnbehzqheqhfqzocy' not in s
# The default development build includes the original sections only.
base=root/'dev/core/basic'
styles=(base/'style.css').read_text()+'\n'+(base/'explorer.css').read_text()+(base/'shell.css').read_text()+(base/'desk.css').read_text()+(base/'sections.css').read_text()+(base/'phase3.css').read_text()+(base/'phase4.css').read_text()+(base/'phase5.css').read_text()
scripts='\n'.join((base/n).read_text() for n in ('rules.js','journal.js','store.js','catalog.js','exports.js','ui.js','guards.js','explorer.js','sections.js','navigation.js','register.js','pages.js','office.js','records.js','desk.js','forms.js','phase3.js','phase4.js','phase5.js'))
assert '</script' not in scripts and 'offline.invalid' in scripts
s=s.replace('CORE · Testing','CORE · Qassim 2 | Development').replace('position:fixed;bottom:6px;left:6px;z-index:2147483647','display:none')
s=s.replace('<option>SOP</option>','<option>SOP</option><option>WI</option><option>Drawings</option>',1)
s=s.replace("'O&M Lead Review':'#3F8F1F','SPV Review':'#1E5A7A','With EPC':'#1E5A7A','EPC Response Received':'#3F8F1F'", "'O&M Lead Review':'#955600','SPV Review':'#955600','With EPC':'#155FAD','EPC Response Received':'#7440A7'")
s=s.replace('CORE Testing','CORE · Development').replace('TEST • Sample data • No live connection','TEST · Local records only')
s=s.replace('</head>','<style>'+styles+'</style></head>',1)
s=s.replace("if(sbStorageBroken)return v;","if(SB_URL==='https://offline.invalid'||sbStorageBroken)return v;")
s=s.replace("function opToday(){return opISO(new Date());}","function opToday(){return new Date(Date.now()+10800000).toISOString().slice(0,10);}")
s=re.sub(r'function drToday\(\)\{[^\n]+', "function drToday(){return new Date(Date.now()+10800000).toISOString().slice(0,10);}",s,count=1)
# Bundle the same licensed JSZip used by the offline recovery tests.
lib=Path(subprocess.check_output(['node','-p',"require.resolve('jszip/dist/jszip.min.js')"],text=True).strip())
js=lib.read_text()
assert 'JSZip' in js and '</script' not in js
end=s.rindex('</body>')
s=s[:end]+'<script>\n'+js+'\n</script><script>\n'+scripts+'\n</script>'+s[end:]
assert 'wc-open' not in s and 'work-center' not in s
Path(sys.argv[1]).write_text(s)
