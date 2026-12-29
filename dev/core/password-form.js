// ═════════ PASSWORDS ═════════
let pwHasCol=true,pwForced=false,pwOldKnown='';
function pwRules(){const a=document.getElementById('pw-new')?.value||'',b=document.getElementById('pw-new2')?.value||'';
  return [[a.length>=8,'At least 8 characters'],[/[A-Za-z]/.test(a)&&/\d/.test(a),'Letters and numbers'],[!!a&&a===b,'Both new passwords match'],[!!a&&a!==(pwOldKnown||document.getElementById('pw-cur')?.value||''),'Different from the current password']];}
function pwCheck(){const ul=document.getElementById('pw-rules');if(!ul)return;const r=pwRules();ul.innerHTML=r.map(([ok,l])=>`<li class="${ok?'ok':''}">${ok?'✓':'•'} ${l}</li>`).join('');document.getElementById('pw-save').disabled=!r.every(x=>x[0]);}
function pwOpen(forced,oldPass){
  if(!currentUser)return;
  pwForced=!!forced;pwOldKnown=forced?(oldPass||''):'';
  ['pw-cur','pw-new','pw-new2'].forEach(i=>{const el=document.getElementById(i);el.value='';el.type='password';});
  document.querySelector('#pw-modal-bg .pw-show input').checked=false;
  document.getElementById('pw-title').textContent=forced?'Choose your own password':'Change password';
  document.getElementById('pw-msg').textContent=forced?'Welcome '+(currentUser.name||'')+'. Your password was set by the admin — please choose your own password to continue.':'';
  document.getElementById('pw-cur-wrap').style.display=forced?'none':'';
  document.getElementById('pw-x').style.display=forced?'none':'';document.getElementById('pw-cancel').style.display=forced?'none':'';
  pwCheck();document.getElementById('pw-modal-bg').classList.add('show');
  setTimeout(()=>document.getElementById(forced?'pw-new':'pw-cur').focus(),50);
}
function pwClose(){if(pwForced)return;document.getElementById('pw-modal-bg').classList.remove('show');}
async function pwSave(){
  if(!currentUser)return;if(!pwRules().every(x=>x[0])){pwCheck();return;}
  const btn=document.getElementById('pw-save');btn.disabled=true;btn.textContent='Saving…';
  try{
    const cur=pwForced?pwOldKnown:document.getElementById('pw-cur').value;
    const next=document.getElementById('pw-new').value;
    const r=await fetch(SB_URL+'/auth/v1/user',{method:'PUT',cache:'no-store',redirect:'error',
      headers:{apikey:SB_KEY,Authorization:coreBearer(),'Content-Type':'application/json'},
      body:JSON.stringify({current_password:cur,password:next})});
    if(!r.ok)throw Error('Password update unavailable. Confirm the current password and try again.');
    await coreEnd('Password changed. Sign in again.');
  }catch(e){showToast('Error: '+e.message,'error');}
  finally{btn.textContent='Save new password';pwCheck();}
}
