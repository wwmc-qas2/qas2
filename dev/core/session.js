const SESSION_KEY='qas2_session';
async function coreProfiles(filter){
  const path='qas2_users?select=id,name,username,role,active,created_at';
  try{return await sbFetch(path+',must_change_password&'+filter)||[];}
  catch(e){if(!/must_change_password/.test(e.message))throw e;return await sbFetch(path+'&'+filter)||[];}
}
function cleanProfile(u){
  const {id,name,username,role,active,must_change_password}=u;
  return {id,name,username,role,active,must_change_password};
}
async function coreVerify(username,secret){
  const response=await fetch(SB_URL+'/rest/v1/rpc/core_verify_v1',{
    method:'POST',cache:'no-store',referrerPolicy:'no-referrer',redirect:'error',
    headers:{apikey:SB_KEY,Authorization:'Bearer '+SB_KEY,'Content-Type':'application/json'},
    body:JSON.stringify({account_name:username,account_secret:secret})});
  if(!response.ok)throw Error('Sign-in service unavailable');
  const rows=await response.json();
  return Array.isArray(rows)&&rows.length===1?[cleanProfile(rows[0])]:[];
}
function saveSession(user){
  user=cleanProfile(user);
  try{ localStorage.setItem(SESSION_KEY, JSON.stringify(user)); }catch(e){}
  try{ sessionStorage.setItem(SESSION_KEY, JSON.stringify(user)); }catch(e){}
}
function clearSession(){
  try{ localStorage.removeItem(SESSION_KEY); }catch(e){}
  try{ sessionStorage.removeItem(SESSION_KEY); }catch(e){}
}
function loadSession(){
  let raw=null;
  try{ raw=localStorage.getItem(SESSION_KEY)||sessionStorage.getItem(SESSION_KEY); }catch(e){}
  if(!raw) return null;
  try{ const u=cleanProfile(JSON.parse(raw)); saveSession(u); return u; }catch(e){ clearSession(); return null; }
}
function escapeHtml(v){return String(v??'').replace(/[&<>"']/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m]));}
