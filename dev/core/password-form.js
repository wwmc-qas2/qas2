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
    const ok=await coreVerify(currentUser.username,cur);
    if(!ok.length||!ok[0].active||String(ok[0].id)!==String(currentUser.id)){showToast('Current password is not correct.','error');return;}
    const upd={password:document.getElementById('pw-new').value};if(pwHasCol)upd.must_change_password=false;
    try{await sbFetch('qas2_users?id=eq.'+encodeURIComponent(currentUser.id),'PATCH',upd);}
    catch(e){if(/must_change_password/.test(e.message)){pwHasCol=false;delete upd.must_change_password;await sbFetch('qas2_users?id=eq.'+encodeURIComponent(currentUser.id),'PATCH',upd);}else throw e;}
    currentUser.must_change_password=false;saveSession(currentUser);
    pwForced=false;pwOldKnown='';['pw-cur','pw-new','pw-new2'].forEach(id=>document.getElementById(id).value='');document.getElementById('pw-modal-bg').classList.remove('show');showToast('Password changed ✓');
  }catch(e){showToast('Error: '+e.message,'error');}
  finally{btn.textContent='Save new password';pwCheck();}
}
