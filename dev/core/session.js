// Development uses Supabase Auth's password and token endpoints with synthetic users.
// The host supplies the profile for the verified identity. No browser-authored role is trusted.
const SESSION_KEY='qas2_session';
let coreAccess='',coreRefresh='',coreUntil=0,coreTimer=0,coreEpoch=0,corePending=false;
function clearSession(){
  ++coreEpoch; clearTimeout(coreTimer);
  coreAccess='';coreRefresh='';coreUntil=0;
  try{localStorage.removeItem(SESSION_KEY)}catch{}
  try{sessionStorage.removeItem(SESSION_KEY)}catch{}
}
function coreBearer(){
  if(!coreAccess||Date.now()>=coreUntil)throw Error('Session expired. Sign in again.');
  return 'Bearer '+coreAccess;
}
function cleanProfile(u){
  const {id,name,username,role,active,must_change_password}=u;
  return {id,name,username,role,active,must_change_password};
}
async function coreProfiles(filter){
  const path='qas2_users?select=id,name,username,role,active,created_at';
  try{return await sbFetch(path+',must_change_password&'+filter)||[];}
  catch(e){if(!/must_change_password/.test(e.message))throw e;return await sbFetch(path+'&'+filter)||[];}
}
async function coreIdentity(grant,fields,epoch){
  const request={method:'POST',cache:'no-store',redirect:'error',referrerPolicy:'no-referrer',
    headers:{apikey:SB_KEY,'Content-Type':'application/json'},body:JSON.stringify(fields)};
  const r=await fetch(SB_URL+'/auth/v1/token?grant_type='+grant,request);
  if(!r.ok)throw Error('Sign-in failed');
  const token=await r.json();
  if(!token.access_token||!token.refresh_token||!token.user?.id||!(token.expires_in>0))throw Error('Incomplete session');
  const res=await fetch(SB_URL+'/rest/v1/rpc/core_current_profile',{
    ...request,headers:{...request.headers,Authorization:'Bearer '+token.access_token},body:'{}'});
  if(!res.ok)throw Error('Profile unavailable');
  const profiles=await res.json();
  const u=Array.isArray(profiles)&&profiles.length===1?profiles[0]:null;
  if(!u?.id||u.active!==true||u.auth_user_id!==token.user.id||!roleRank(u.role))throw Error('Inactive or unlinked account');
  if(epoch!==coreEpoch)throw Error('Session changed');
  if(grant==='refresh_token'&&(!currentUser||u.id!==currentUser.id||u.role!==currentUser.role))throw Error('Profile changed');
  const seconds=Number(token.expires_in);
  if(!Number.isFinite(seconds)||seconds<10)throw Error('Invalid lifetime');
  coreAccess=token.access_token;coreRefresh=token.refresh_token;coreUntil=Date.now()+seconds*1000;
  clearTimeout(coreTimer);
  coreTimer=setTimeout(async()=>{
    if(epoch!==coreEpoch)return;
    try{
      const next=await coreIdentity('refresh_token',{refresh_token:coreRefresh},epoch);
      if(epoch===coreEpoch)currentUser=next;
    }catch{if(epoch===coreEpoch)await coreEnd('Session ended. Sign in again.');}
  },Math.max(5000,Math.floor(seconds*800)));
  return cleanProfile(u);
}
async function coreEnd(message=''){
  const token=coreAccess;
  clearSession();currentUser=null;pwOldKnown='';pwForced=false;
  plantSummary.clear();sbUrlCache.clear();ticketsCache=[];allReportsCache=[];
  document.getElementById('main-app').style.display='none';
  document.getElementById('login-screen').style.display='flex';
  document.getElementById('login-error').textContent=message;
  for(const id of ['login-user','login-pass','pw-cur','pw-new','pw-new2'])document.getElementById(id).value='';
  try{await DC.clear();}catch{}
  if(token)try{await fetch(SB_URL+'/auth/v1/logout?scope=local',{method:'POST',headers:{apikey:SB_KEY,Authorization:'Bearer '+token},signal:AbortSignal.timeout(3500)});}catch{}
  location.reload();
}
async function doLogin(){
  if(corePending||currentUser)return;
  const input=document.getElementById('login-pass'),button=document.getElementById('login-submit-btn');
  const uname=document.getElementById('login-user').value.trim(),password=input.value;
  const status=document.getElementById('login-error');
  if(!uname||!password){status.textContent='Enter your sign-in details.';return;}
  corePending=true;button.disabled=true;status.textContent='';input.value='';
  clearSession();const epoch=coreEpoch;
  try{
    const email=uname.includes('@')?uname:uname.toLowerCase()+'@demo.invalid';
    const profile=await coreIdentity('password',{email,password},epoch);
    if(epoch!==coreEpoch)return;
    currentUser=profile;
    showApp();auditWrite({area:'Account',action:'Signed in'});
    if(profile.must_change_password)pwOpen(true,password);
  }catch{
    if(epoch===coreEpoch){
      currentUser=null;clearSession();status.textContent='Sign-in failed. Check your details or contact your administrator.';
      document.getElementById('main-app').style.display='none';
      document.getElementById('login-screen').style.display='flex';
    }
  }finally{button.disabled=false;corePending=false;}
}
function doLogout(){if(confirm('Logout?'))coreEnd();}
function escapeHtml(v){return String(v??'').replace(/[&<>"']/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m]));}
