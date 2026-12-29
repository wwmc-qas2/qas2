;(()=>{
 const $=id=>document.getElementById(id)
 const locks=new Set()
 const pending=()=>{
   if(!currentUser)return false
   const view=getActiveTabState()
   return view==='ops'&&opDirty||view==='monthly'&&(mrDirty||anxDirty.size)||view==='cr'&&crmDirty||
     view==='new'&&!!($('f-desc').value.trim()||$('f-action').value.trim()||pendingPhotos.length)||
     view==='dailyreport'&&getDRViewModeState()==='new'&&(!drIsEmpty(drCollect())||drPendingPhotos.length)||
     view==='docs'&&$('doc-upload-form').offsetHeight>0&&!!($('doc-title').value.trim()||pendingDocFileData)
 }
 const saveDraft=()=>{
   if(currentUser&&getActiveTabState()==='dailyreport'&&getDRViewModeState()==='new'){
     const d=drCollect()
     if(!drIsEmpty(d))try{localStorage.setItem(drUserKey(),JSON.stringify(d))}catch{showToast('Cannot store the draft. Copy your notes before leaving.','error')}
   }
 }
 window.addEventListener('beforeunload',e=>{if(pending()||locks.size){saveDraft();e.preventDefault();e.returnValue=''}})
 const switchView=window.switchTab
 window.switchTab=function(tab){
   if(pending()&&tab!==getActiveTabState()){
     saveDraft()
     if(!confirm('You have unsaved changes. Leave this page? Files must be selected again.'))return
   }
   return switchView.apply(this,arguments)
 }
 for(const name of ['opSaveHours','opSaveMeters','registerTicket','submitDailyReport','submitDoc','saveEditReport','evSave','isSave','opCOSave']){
   const original=window[name]
   if(typeof original!=='function')continue
   window[name]=async function(...args){
     if(locks.has(name))return
     if(name==='opSaveHours'||name==='opSaveMeters'){
       const bad=document.querySelector('#op-body input:invalid')
       if(bad){bad.reportValidity();return}
     }
     if((name==='saveEditReport'||name==='submitDoc'&&window.editingDocId)&&!confirm('Apply changes to this saved record?'))return
     locks.add(name)
     try{return await original.apply(this,args)}finally{locks.delete(name)}
   }
 }
 const accept=crmAiAccept
 crmAiAccept=function(){
   if(crmAiPend?.pairs.some(([k,src],i)=>$('crm-ai-c'+i)?.checked&&CoreRules.review(src,$('crm-ai-t'+i).value))&&!confirm('Numbers or engineering units changed, or the reply is empty. Have you checked the edited values against the source?'))return
   return accept()
 }
})()
