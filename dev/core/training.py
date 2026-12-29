"""Build the private training site. No credentials, server requests or live records."""
from pathlib import Path
import re,sys
root=Path(__file__).resolve().parents[2]
s=(root/'wwmc.html').read_text()
s=s.replace("if('serviceWorker' in navigator&&","if(false&&")
s=re.sub('<link [^>]+>', '',s)
s=s.replace('<head>',"""<head><meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data: blob:; style-src 'unsafe-inline'; script-src 'unsafe-inline'; connect-src 'none'; form-action 'none'; base-uri 'none'">
<script>
const previewUser={id:'demo',name:'Training account',username:'demo',role:'admin',active:true};
const previewData={qas2_users:[previewUser],
qas2_op_settings:[{key:"crm_index",value:[{k:"demo",no:"DEMO-001",project:"Q2",due:"2026-12-01",status:"With EPC",subject:"Training example"}]}],
qas2_op_meters:['PG-GT11','PG-GT12','PG-GT13','PG-ST21','PG-ST22','PG-NET','FG-CONS','DOT-1','DOT-2'].map((code,i)=>({code,name:code,kind:i<6?'power':i===6?'fuel':'diesel',unit:i<6?'MWh':i===6?'Nm³':'m',mode:i<7?'daily':'level',active:true})),
qas2_op_events:[{id:1,equipment:'GT13',kind:'Trip',cause:'Training example',event_at:new Date().toISOString()}],
qas2_tickets:[{id:'sample',no:'TEST-001',priority:'B',status:'OPEN',system_name:'Cooling water',description:'Training example',date_raised:new Date().toISOString().slice(0,10)}],
qas2_issues:[{id:1,no:1,title:'Training example',status:'Open'}],qas2_mr_cr_cases:[{id:1,cr_no:'DEMO-001',status:'Issued',subject:'Training example'}]};
previewData.qas2_op_meter_readings=previewData.qas2_op_meters.map(({code},i)=>({meter_code:code,reading_date:new Date(Date.now()+10800000).toISOString().slice(0,10),value:[1820,1320,0,0,0,2960,742000,8.7,8.5][i]}));
const sampleRoles=['admin','supervisor','user','viewer'];
let testAccess='';
window.fetch=async(input,opt={})=>{
 const url=new URL(String(input),location.href),name=url.pathname.split('/').pop();
 if(url.hostname!=='offline.invalid')return new Response('',{status:404});
 const denied=()=>new Response('Training mode only',{status:403});
 if(url.pathname==='/auth/v1/token'){
   const body=JSON.parse(opt.body),role=body.email?.split('@')[0];
   if(body.refresh_token!=='sample-refresh'){
     if(!sampleRoles.includes(role)||body.password!=='demo-only')return denied();
     Object.assign(previewUser,{role,username:role,name:'Training · '+role,auth_user_id:'sample-id'});
   }else if(!testAccess)return denied();
   testAccess='sample-'+previewUser.role;
   return Response.json({access_token:testAccess,refresh_token:'sample-refresh',expires_in:3600,user:{id:'sample-id'}});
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
a=s.index('<div class="lf">',s.index('id="login-screen"'))
b=s.index('<div class="login-error"',a)
s=s[:a]+"""<button hidden id="login-submit-btn"></button><input hidden disabled id="login-user"><input hidden disabled id="login-pass">
<div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">
"""+''.join(f'<button type="button" class="login-btn" style="margin:0;font-size:14px" onclick="trainingStart(this.textContent)">{role}</button>' for role in ('Admin','Supervisor','User','Viewer'))+"""</div>
<p dir="rtl" lang="ar" style="text-align:center;line-height:1.6;color:#52647a;font-size:14px">اختر دوراً لتجربة النظام ببيانات وهمية. لتبديل الدور، سجّل الخروج. الحفظ على النظام الرسمي معطّل.</p>
"""+s[b:]
s=s.replace('Welcome back','CORE Testing').replace('Sign in to QAS2 CORE Platform','Choose a sample account').replace('Enter your credentials','Training roles').replace('Authorised personnel only','Private preview')
s=s.replace("\n</body>\n</html>","""<script>
async function trainingStart(label){
  document.getElementById('login-user').value=label.toLowerCase();
  document.getElementById('login-pass').value='demo-only';
  await doLogin();
  if(currentUser)switchTab(isAdmin()?'dashboard':'ops');
}
</script></body></html>""")
assert 'supabase.co' not in s and 'eyJhbG' not in s and 'fbuvnbehzqheqhfqzocy' not in s
Path(sys.argv[1]).write_text(s)
