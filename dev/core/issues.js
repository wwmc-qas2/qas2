// ═════════ MAJOR ISSUES & DECISIONS LOG ═════════
const IS_STATUS=['Open','Under investigation','Decision taken','In progress','Resolved'];
const IS_CATS=['Electrical','Mechanical','I&C','Civil','HSE','Process / Chemistry','Other'];
const IS_IMPACT=['Safety','Availability','Schedule','Cost','Environment'];
const IS_STALE=7;
let isList=[],isAll=[],isUpd=[],isErr='',isLoaded=0,isFilter='open',isPending=[];
function isCanManage(){return typeof isSupervisor==='function'&&isSupervisor();}
function isCanAdd(){return !!currentUser&&!isViewer();}
async function isLoad(force){
  if(isLoaded&&!force&&Date.now()-isLoaded<60000)return;
  try{const [a,b]=await Promise.all([sbFetch('qas2_issues?select=*&order=no.asc'),sbFetch('qas2_issue_updates?select=*&order=id.asc')]);isAll=a||[];isList=isAll.filter(i=>!i.deleted_at);isUpd=b||[];isErr='';isLoaded=Date.now();}
  catch(e){isErr=/qas2_issue|PGRST|42P01|404/.test(e.message)?'setup':e.message;}
}
function isD(s){if(!s)return '';const d=new Date(String(s).slice(0,10)+'T00:00:00');return isNaN(d)?String(s):d.toLocaleDateString('en-GB',{day:'2-digit',month:'short',year:'numeric'});}
function isDays(s){if(!s)return null;return Math.max(0,Math.round((Date.now()-new Date(s).getTime())/864e5));}
function isEntries(id){return isUpd.filter(u=>String(u.issue_id)===String(id)&&!u.superseded).sort((a,b)=>String(a.event_date||a.created_at||'').slice(0,10).localeCompare(String(b.event_date||b.created_at||'').slice(0,10))||a.id-b.id);}
// ── documents attached to an issue (reports, method statements, letters)
function isDocsHtml(i){const D=Array.isArray(i.docs)?i.docs:[];
  return `<div class="is-tlh">Documents <small>${D.length}</small></div><div class="is-docs">${D.map((d,k)=>`<button type="button" class="is-doc" onclick="isDocOpen(${i.id},${k})"><span class="is-dx">${escapeHtml((String(d.name).split('.').pop()||'file').toUpperCase().slice(0,4))}</span><span><b>${escapeHtml(d.name)}</b><small>${escapeHtml([d.size?Math.round(d.size/1024)+' KB':'',d.by||'',d.at?isD(d.at):''].filter(Boolean).join(' · '))}</small></span></button>`).join('')||'<span class="mr-note">No documents yet.</span>'}
    ${isCanAdd()?`<label class="btn sm" style="cursor:pointer;align-self:center">📎 Add document<input type="file" multiple hidden accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.jpg,.jpeg,.png,.msg,.txt" onchange="isDocAdd(${i.id},this)"></label>`:''}</div>`;}
async function isDocOpen(id,k){const i=isList.find(x=>String(x.id)===String(id));const d=i&&(i.docs||[])[k];if(!d)return;const w=window.open('','_blank');
  try{const u=await sbFileUrl(d.ref);if(w)w.location=u;else location.href=u;}catch(e){if(w)w.close();showToast('Could not open: '+e.message,'error');}}
async function isUploadDoc(id,name,blob){const ref=await sbUploadBlob(FILES_BUCKET,'issues/'+id+'/docs/'+sbNewName('')+'/'+sbSafeName(name),blob);return {name,ref,size:blob.size,type:blob.type||'',by:currentUser?.name||'',at:new Date().toISOString()};}
async function isDocAdd(id,inp){const files=[...inp.files];inp.value='';if(!files.length)return;const i=isList.find(x=>String(x.id)===String(id));
  showToast('Uploading '+files.length+' document(s)…');
  try{const add=[];for(const f of files){if(f.size>25*1024*1024){showToast(f.name+' is larger than 25 MB','error');continue;}add.push(await isUploadDoc(id,f.name,f));}
    if(!add.length)return;const docs=[...(i.docs||[]),...add];await sbFetch('qas2_issues?id=eq.'+id,'PATCH',{docs,updated_at:new Date().toISOString()});i.docs=docs;showToast('Document saved ✓');isOpen(id);}
  catch(e){showToast('Could not upload: '+(/docs/.test(e.message)?'run qas2_issues_docs_setup.sql first.':e.message),'error');}}
// ── import a prepared issue package (.qas2issue.json): text, dated timeline, photos and documents in one go
// ── NEW ISSUE FROM A DOCUMENT: the site reads the PDF (text, dates, units, KKS, photos) and fills the issue form
let isDocDraft=null;   // {files:[File]} — attached as documents when the new issue is saved
async function isPdfLib(){if(window.pdfjsLib)return window.pdfjsLib;
  try{const base=new URL('vendor/pdfjs/',location.href).href;const m=await import(base+'pdf.min.mjs');m.GlobalWorkerOptions.workerSrc=base+'pdf.worker.min.mjs';window.pdfjsLib=m;return m;}catch(e){console.warn('local pdf.js failed, trying CDN',e);}
  await new Promise((res,rej)=>{const s=document.createElement('script');s.src='https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js';s.onload=res;s.onerror=()=>rej(new Error('The PDF reader could not be loaded (check the internet connection).'));document.head.appendChild(s);});
  window.pdfjsLib.GlobalWorkerOptions.workerSrc='https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';return window.pdfjsLib;}
async function isReadPdf(file){
  const lib=await isPdfLib();const pdf=await lib.getDocument({data:new Uint8Array(await file.arrayBuffer())}).promise;
  let meta={};try{meta=(await pdf.getMetadata()).info||{};}catch(e){}
  const pages=[],imgs=[],labels=[];
  const CAP=/^(fig(?:ure)?|photo|picture|image|pic)\.?\s*[“”"'(]?\s*([A-Z0-9]{1,3}(?:\s*[\/,&-]\s*[A-Z0-9]{1,3})*)\s*[“”"')]?\s*[:.\-–—]?\s*(.*)$/i;
  for(let p=1;p<=Math.min(pdf.numPages,30);p++){const pg=await pdf.getPage(p);const tc=await pg.getTextContent();
    let line='',lines=[],lastY=null;tc.items.forEach(it=>{const y=Math.round(it.transform[5]);if(lastY!==null&&Math.abs(y-lastY)>2){if(line.trim())lines.push(line.trim());line='';}line+=(line&&!/\s$/.test(line)&&!/^\s/.test(it.str)?' ':'')+it.str;lastY=y;});if(line.trim())lines.push(line.trim());pages.push(lines);
    // figure captions on this page, with their position (several can sit on one line)
    const caps=[];const T=tc.items.filter(it=>it.str&&it.str.trim());
    for(let k=0;k<T.length;k++){if(!/^(fig(ure)?|photo|picture|image|pic)(?![a-z])\.?/i.test(T[k].str.trim()))continue;const y=T[k].transform[5],x=T[k].transform[4];let s=T[k].str;
      for(let j=k+1;j<T.length&&Math.abs(T[j].transform[5]-y)<=3&&!/^(fig(ure)?|photo|picture|image|pic)(?![a-z])\.?/i.test(T[j].str.trim());j++)s+=(/\s$/.test(s)||/^\s/.test(T[j].str)?'':' ')+T[j].str;
      const m=s.replace(/\s+/g,' ').trim().match(CAP);if(!m)continue;const kind=/^ph/i.test(m[1])?'Photo':'Figure';const rest=m[3].replace(/^[.:\-–—\s]+/,'').trim();
      caps.push({x,y,t:(kind+' '+m[2].replace(/\s+/g,'')+(rest?' – '+rest:'')).slice(0,90)});}
    if(imgs.length<12){try{const ops=await pg.getOperatorList();const O=lib.OPS;
      // follow the drawing matrix so each picture's place on the page is known
      const mul=(m,n)=>[m[0]*n[0]+m[2]*n[1],m[1]*n[0]+m[3]*n[1],m[0]*n[2]+m[2]*n[3],m[1]*n[2]+m[3]*n[3],m[0]*n[4]+m[2]*n[5]+m[4],m[1]*n[4]+m[3]*n[5]+m[5]];
      let ctm=[1,0,0,1,0,0];const stack=[];
      for(let k=0;k<ops.fnArray.length&&imgs.length<12;k++){const fn=ops.fnArray[k],a=ops.argsArray[k];
        if(fn===O.save){stack.push(ctm);continue;}if(fn===O.restore){ctm=stack.pop()||[1,0,0,1,0,0];continue;}
        if(fn===O.transform){ctm=mul(ctm,a);continue;}
        if(fn===O.paintFormXObjectBegin){stack.push(ctm);if(Array.isArray(a[0])&&a[0].length===6)ctm=mul(ctm,a[0]);continue;}if(fn===O.paintFormXObjectEnd){ctm=stack.pop()||[1,0,0,1,0,0];continue;}
        if(fn!==O.paintImageXObject)continue;const name=a[0];
        const im=await new Promise(r=>{try{(name.startsWith('g_')?pg.commonObjs:pg.objs).get(name,r);}catch(e){r(null);}setTimeout(()=>r(null),3000);});
        if(!im||im.width<220||im.height<160)continue;const c=document.createElement('canvas');c.width=im.width;c.height=im.height;const x=c.getContext('2d');
        if(im.bitmap)x.drawImage(im.bitmap,0,0);else if(im.data){const id=x.createImageData(im.width,im.height);const d=im.data;
          if(d.length===im.width*im.height*4)id.data.set(d);else if(d.length===im.width*im.height*3){for(let a2=0,b=0;a2<d.length;a2+=3,b+=4){id.data[b]=d[a2];id.data[b+1]=d[a2+1];id.data[b+2]=d[a2+2];id.data[b+3]=255;}}else continue;x.putImageData(id,0,0);}else continue;
        // the caption that belongs to this picture: the nearest one below it, otherwise the nearest above
        const xs=[ctm[4],ctm[4]+ctm[0]+ctm[2]],ys=[ctm[5],ctm[5]+ctm[1]+ctm[3]];const x0=Math.min(...xs),x1=Math.max(...xs),y0=Math.min(...ys),y1=Math.max(...ys),cx=(x0+x1)/2;
        let best=null,bd=1e9;caps.forEach(cp=>{const below=cp.y<=y0+4,dy=below?y0-cp.y:cp.y-y1;if(dy<-4)return;const inX=cp.x>=x0-40&&cp.x<=x1+20;const d=(below?0:60)+Math.max(0,dy)+(inX?0:Math.min(200,Math.abs(cp.x-cx))*0.6);if(d<bd&&Math.max(0,dy)<180){bd=d;best=cp;}});
        if(!best&&caps.length===1)best=caps[0];const label=best?best.t:'';
        const mx=1400,sc=Math.min(1,mx/Math.max(c.width,c.height));const W=Math.round(c.width*sc),H=Math.round(c.height*sc);const band=label?Math.max(30,Math.round(Math.max(W,H)*0.045)):0;
        const o=document.createElement('canvas');o.width=W;o.height=H+band;const g=o.getContext('2d');g.drawImage(c,0,0,W,H);
        if(label){g.fillStyle='#12264A';g.fillRect(0,H,W,band);g.fillStyle='#fff';const fs=Math.round(band*0.52);g.font='600 '+fs+'px "Segoe UI",Arial,sans-serif';g.textBaseline='middle';let t=label;while(t.length>8&&g.measureText(t).width>W-band*0.8)t=t.slice(0,-2);if(t!==label)t=t.replace(/\s\S*$/,'')+'…';g.fillText(t,Math.round(band*0.4),H+band/2);}
        imgs.push(o.toDataURL('image/jpeg',0.8));labels.push(label);}}catch(e){}}}
  return {meta,pages,imgs,labels,n:pdf.numPages};
}
function isDraftFromText(r,fname){
  // 1. clean: drop running headers/footers (lines repeated on most pages) and document-control lines
  const np=r.pages.length,cnt={};r.pages.forEach(p=>new Set(p).forEach(l=>cnt[l]=(cnt[l]||0)+1));
  const rep=l=>np>=2&&cnt[l]>=Math.max(2,Math.ceil(np*0.5))&&l.length<160&&!/^(figures?|photos?|appendix|annex|attachments?)\b/i.test(l);
  const ctl=/^.{0,40}\brev(ision)?\.?\s*\d+\b.{0,40}$|www\.|https?:|\S+@\S+\.\w|general use|^page \d+|\bpage \d+ of \d+|^\d+\s*(of|\/)\s*\d+$|^fig(ure|\.)[\s"“”'(]+[a-z0-9]{1,3}\s*["“”')]?\s*$/i;
  const first=(r.pages[0]||[]).filter(l=>!ctl.test(l));
  const all=r.pages.flat().filter(l=>l&&!rep(l)&&!ctl.test(l));const text=all.join('\n');const raw=r.pages.flat().join('\n');
  const junk=/^(page \d+|\d+ of \d+|confidential|wahat|al[- ]wusta|wwmc|ceec|china energy|doc(ument)? no|rev(ision)?\b|date\s*:|prepared by|approved by|checked by|qassim|signature)/i;
  const lbl=/^[A-Z#][A-Za-z.\/ #]{1,30}:\s/;
  const okLine=l=>l.length>=12&&l.length<=140&&!junk.test(l)&&/[a-z]/i.test(l)&&!/^[\d\W]+$/.test(l);
  const cut=(s,n)=>s.length>n?s.slice(0,n).replace(/\s\S*$/,'')+' …':s;
  const tidy=s=>s.replace(/\s+/g,' ').replace(/(\d)\s+(st|nd|rd|th)\b/g,'$1$2').replace(/\s+([.,;:)])/g,'$1').trim();
  // 2. "Label: value" fields (report forms put several on one line)
  const kv={};all.slice(0,80).forEach(l=>{const re=/([A-Z][A-Za-z\/ ]{1,30}?(?: No\.)?)\s*:\s*(.+?)(?=\s+[A-Z][A-Za-z\/ ]{1,30}?(?: No\.)?\s*:\s|$)/g;let m;while((m=re.exec(l))){const k=m[1].trim().toLowerCase(),v=m[2].trim().replace(/\.$/,'');if(v&&!(k in kv))kv[k]=v;}});
  const kvGet=(...rxs)=>{for(const rx of rxs){const k=Object.keys(kv).find(x=>rx.test(x));if(k)return kv[k];}return '';};
  // 3. sections
  const isHead=l=>/^(\d+[\d.]*\s*)?[A-Z][A-Za-z &/()'-]{3,60}:?$/.test(l)&&!/[.]$/.test(l)&&l.replace(/^[\d.\s]+/,'').split(/\s+/).length<=8;
  const capHead=l=>l.length<=60&&l===l.toUpperCase()&&/[A-Z]{3}/.test(l)&&!/[.]$/.test(l)&&!/^[•\-–]/.test(l)&&!/^\d+\s+\S+\s+\d/.test(l);
  const numHead=l=>/^\d+[\d.]*\s/.test(l)&&isHead(l);
  const sect=(rx,from=0)=>{const i=all.findIndex((l,k)=>k>=from&&rx.test(l)&&(isHead(l)||capHead(l)));if(i<0)return null;const h=all[i],num=/^\d/.test(h),cap=capHead(h)&&!num,out=[];
    for(let k=i+1;k<all.length;k++){const l=all[k];if(capHead(l)&&!/^\d/.test(l)&&out.length)break;if(out.length>2&&(num?numHead(l):!cap&&isHead(l)))break;if(/^(signature|date)\s*:/i.test(l))continue;out.push(l);}return {i,h,lines:out};};
  const items=(ls,max)=>{const out=[];let cur='';const push=()=>{if(cur.trim())out.push(cur);cur='';};
    for(const l of ls){if(/^(fig(ure)?|photo)\s*[\d“"'(]/i.test(l))continue;if(numHead(l)){push();continue;}if(/^([•\-–▪●*]|\d+[.)])\s/.test(l)){push();cur=l.replace(/^([•\-–▪●*]|\d+[.)])\s*/,'');}else if(/^o\s/.test(l)){push();}else if(cur)cur+=' '+l;}
    push();return out.slice(0,max).map(x=>cut(tidy(x),230));};
  const sumRx=/^(\d+[\d.]*\s*)?(executive summary|summary|incident description|description of (the )?(incident|event|problem|damage)|background|incident overview|overview|event description|what happened|problem description|customer complaint|complaint|enquiry|subject|scope of (the )?(inspection|work)|introduction|purpose)\b/i;
  const S=sect(sumRx);let summary=S?tidy(S.lines.filter(l=>!/^(figure|fig\.|photo)\s*\d/i.test(l)).join(' ')):'';
  // 4. title
  let title=String(r.meta.Title||'').trim();if(!title||/^(microsoft|untitled|document|\d)/i.test(title)||title.length<8)title='';
  const head=first.slice(0,40);const KW=/(report|incident|briefing|failure|damage|issue|problem|investigation|method statement|trip|leak|ncr|notification|statement|notice|memo)/i;
  const generic=t=>!t||(t.split(/\s+/).length<=3&&/(report|statement|briefing|notice|memo|inspection|record|form)/i.test(t));
  const unitKV=kvGet(/^unit( name| no\.?| tag)?$/,/^(equipment( tag| no\.?| id)?|tag( no\.?)?|asset( no\.?)?|position)$/),eqType=kvGet(/^equipment (type|description)$/,/^system$/);
  let subj=kvGet(/^(subject|title|report title)$/);
  if(!subj&&summary){const s1=summary.split(/(?<=[.!?])\s/)[0];const m=s1.match(/\b(following|due to|resulting from|caused by|after)\s+(.+)/i);subj=(m?m[2]:s1).replace(/[.\s]+$/,'');subj=subj.charAt(0).toUpperCase()+subj.slice(1);}
  if(!title&&subj&&(unitKV||eqType))title=[unitKV,eqType].filter(Boolean).join(' ')+' – '+cut(subj,100).replace(/ …$/,'');
  if(!title){let k=head.findIndex(l=>okLine(l)&&!lbl.test(l)&&KW.test(l));if(k<0)k=head.findIndex(l=>okLine(l)&&!lbl.test(l));
    if(k>=0){title=head[k];
      if(generic(title)){const nx=head.slice(k+1,k+4).find(l=>okLine(l)&&!lbl.test(l)&&!sumRx.test(l)&&!/^(incident )?date\b|^location\b|^project\b/i.test(l));if(nx){const t0=title===title.toUpperCase()?title.toLowerCase().replace(/\b\w/g,c=>c.toUpperCase()):title;title=t0+' – '+nx;k=head.indexOf(nx);}}
      const nx2=head[k+1];if(nx2&&title.length>=40&&nx2.length<=40&&!/\d/.test(nx2)&&!sumRx.test(nx2)&&!/[.:]$/.test(nx2)&&/^[A-Z]/.test(nx2))title+=' '+nx2;}
    else title=fname.replace(/\.[^.]+$/,'').replace(/^[0-9a-f]{8}-/,'').replace(/[_-]+/g,' ');}
  title=title.replace(/\s+/g,' ').replace(/^[\d.\s]+/,'').replace(/\s*[–-]\s*(and|or|of|the)?\s*$/i,'').slice(0,140);
  if(!summary){const from=Math.max(0,all.indexOf(title)+1);const b=[];for(let k=from;k<all.length&&b.join(' ').length<900;k++){const l=all[k];if(junk.test(l)||l.length<3||lbl.test(l))continue;b.push(l);}summary=tidy(b.join(' '));}
  summary=cut(summary,900);
  // 5. cause, findings and actions
  const C=sect(/^(\d+[\d.]*\s*)?((immediate|preliminary|probable|direct)?\s*(root )?cause|causes)\b/i);
  const F=sect(/^(\d+[\d.]*\s*)?(findings|observations|inspection (findings|results)|job performed|work performed|results)\b/i);
  const A=sect(/^(\d+[\d.]*\s*)?(immediate (response|actions?)|corrective actions?|mitigation( plan)?|actions? taken|decisions?|proposed (preliminary )?solution|conclusions?|recommendations?|way forward|next steps)\b/i,S?S.i:0);
  const finds=F?items(F.lines,8):[];const acts=A?items(A.lines,6):[];
  // 6. date: a labelled date first, then the first date in the text
  const MON='jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec';const mi=m=>['jan','feb','mar','apr','may','jun','jul','aug','sep','oct','nov','dec'].indexOf(m.slice(0,3).toLowerCase());const p2=n=>String(n).padStart(2,'0');
  const pd=x=>{let m;x=String(x||'');
    if((m=x.match(new RegExp('\\b(\\d{1,2})\\s*(?:st|nd|rd|th)?[\\s-]+('+MON+')[a-z]*[\\s,.-]+(20\\d{2})\\b','i'))))return m[3]+'-'+p2(mi(m[2])+1)+'-'+p2(m[1]);
    if((m=x.match(new RegExp('\\b('+MON+')[a-z]*\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?,?\\s+(20\\d{2})\\b','i'))))return m[3]+'-'+p2(mi(m[1])+1)+'-'+p2(m[2]);
    if((m=x.match(/\b(20\d{2})[-/.](\d{1,2})[-/.](\d{1,2})\b/)))return m[1]+'-'+p2(m[2])+'-'+p2(m[3]);
    if((m=x.match(/\b(\d{1,2})[-/.](\d{1,2})[-/.](20\d{2})\b/)))return m[3]+'-'+p2(m[2])+'-'+p2(m[1]);return null;};
  const okD=d=>d&&!isNaN(new Date(d))&&d<=new Date().toISOString().slice(0,10)?d:null;
  const lineD=(all.find(l=>/^(incident|event|failure) date\b/i.test(l))||'');
  const date=okD(pd(kvGet(/^(incident|event|failure) date$/,/^date of (the )?(incident|event|failure)$/,/^date found$/)))||okD(pd(lineD))||okD(pd(kvGet(/^(inspection|report|visit) date$/,/^date$/)))||okD(pd(text));
  // 7. units, KKS, location, category, severity, impact
  const um=(raw.match(/\b(GT|ST|HRSG|GSUT|STG)\s?-?(1[1-3]|2[12])\b|\b(E?DG|UAT|BFP|CEP|CWP|AUX)\s?-?\d{1,2}\b/gi)||[]).map(u=>u.toUpperCase().replace(/\s/g,'').replace(/^STG/,'ST').replace(/^(GT|ST|HRSG|GSUT)-/,'$1').replace(/^(E?DG|UAT|BFP|CEP|CWP|AUX)-?(\d)/,'$1-$2'));
  if(unitKV&&unitKV.length<=12)um.unshift(unitKV.toUpperCase());const units=[...new Set(um)].slice(0,6);
  const kks=[...new Set(raw.match(/\b\d{2}[A-Z]{3}\d{2}[A-Z]{2}\d{3}\b/g)||[])].slice(0,8);
  let loc=(all.find(l=>/^location\s*:?\s+\S/i.test(l))||'').replace(/^location\s*:?\s*/i,'')||kvGet(/^(site )?location$/,/^area$/);if(/power plant|qassim|project|^site$/i.test(loc))loc='';loc=loc.slice(0,80)||null;
  const t=text.toLowerCase();const has=w=>w.some(x=>t.includes(x));const score=ws=>ws.reduce((n,w)=>n+(t.split(w).length-1),0);
  const CAT={Electrical:['kv','cable','transformer','breaker','switchgear','busbar','relay','alternator','megger','insulation','earthing'],'I&C':['dcs','transmitter','instrument','signal','sensor','plc','control loop','ecu','logic'],Mechanical:['pump','valve','pipe','bearing','vacuum','seal','compressor','fan','leak','engine','turbocharger','rust','corrosion','cylinder','liner','crankshaft','cooler','lube oil','vibration'],Civil:['concrete','foundation','civil','road','fence','building'],HSE:['injury','first aid','hse','near miss'],'Process / Chemistry':['chemical','dosing','conductivity','ph ','water quality']};
  let category='Other',best=0;for(const k in CAT){const s=score(CAT[k]);if(s>best){best=s;category=k;}}
  const severity=has(['damage','incident','trip','fire','injury','failure','burn','explosion','severe','heavy rust','strip down','not approved'])?'High':'Medium';
  const impact=[has(['injury','safety','hazard','incident'])&&'Safety',has(['trip','outage','unavailable','availability','shutdown','damage','strip down','out of service'])&&'Availability',has(['delay','schedule','lead time'])&&'Schedule',has(['cost','replace','order','purchase','spare parts'])&&'Cost',has(['spill','environment','emission'])&&'Environment'].filter(Boolean);
  // 8. description
  const det=['report date','unit name','equipment type','job status','contractor','customer name'].filter(k=>kv[k]).map(k=>k.replace(/\b\w/g,c=>c.toUpperCase())+': '+kv[k]);
  let description=summary;
  if(C&&C.lines.length)description+='\n\nCause: '+cut(tidy(C.lines.join(' ')),400);
  if(finds.length)description+='\n\nFindings:\n'+finds.map(x=>'• '+x).join('\n');
  if(acts.length)description+='\n\nActions / recommendations:\n'+acts.map(x=>'• '+x).join('\n');
  if(kks.length)description+='\n\nKKS mentioned: '+kks.join(', ');
  if(det.length)description+='\n\n'+det.join(' · ');
  return {title,description:description.trim(),date_found:date,location:loc,equipment:units,category,severity,impact,status:'Open',photos:r.imgs};
}
async function isNewFromDoc(btn){
  const files=isAttachFiles;const pdf=files.find(f=>/pdf$/i.test(f.type)||/\.pdf$/i.test(f.name));if(!pdf){showToast('Choose a PDF to read.','error');return;}
  btn.disabled=true;btn.innerHTML='<b>Reading '+escapeHtml(pdf.name)+'…</b>';
  try{const r=await isReadPdf(pdf);const d=isDraftFromText(r,pdf.name);isAttachFiles=[];isDocDraft={files};
    isEdit(null,d);const bn=document.getElementById('is-body');bn.insertAdjacentHTML('afterbegin',`<div class="mr-help" style="margin-top:0">📄 Filled from <b>${escapeHtml(pdf.name)}</b> (${r.n} page${r.n===1?'':'s'}, ${d.photos.length} photo${d.photos.length===1?'':'s'} found). Check the title and the summary, change what is needed, then press <b>Create issue</b>. The file${files.length>1?'s are':' is'} saved under the issue's Documents.</div>`);
    const tx=document.getElementById('ie-x');if(tx){tx.style.minHeight='300px';}const c=document.getElementById('is-pc');if(c)c.textContent=d.photos.length?d.photos.length+' photo(s) from the document will be added':'';}
  catch(e){btn.disabled=false;btn.innerHTML='<b>＋ New issue from this document</b>';showToast('Could not read the PDF: '+e.message,'error');}
}
// a document or photo chosen with the upload button: ask which issue it belongs to
let isAttachFiles=[];
async function isAttachAsk(files){await isLoad(true);if(!isList.length&&!files.some(f=>/\.pdf$/i.test(f.name))){showToast('Create the issue first, then add documents to it.','error');return;}isAttachFiles=files;
  document.getElementById('is-title').textContent='Add '+(files.length===1?'“'+files[0].name+'”':files.length+' files')+' to which issue?';
  document.getElementById('is-body').innerHTML=`${files.some(f=>/\.pdf$/i.test(f.name))&&isCanManage()?`<div class="is-pick" style="margin-bottom:12px"><button type="button" class="is-new" onclick="isNewFromDoc(this)"><b>＋ New issue from this document</b><span class="mr-note">The site reads the PDF and fills in the title, summary, date, units and photos</span></button></div><div class="is-tlh" style="margin-top:0">…or add to an existing issue</div>`:''}<p class="mr-note" style="margin-top:0">Documents (PDF, Word, Excel…) go to the issue's <b>Documents</b>; photos are added to its timeline as a new entry.</p><div class="is-pick">${isList.slice().sort((a,b)=>(a.status==='Resolved')-(b.status==='Resolved')||String(b.no).localeCompare(String(a.no))).map(i=>`<button type="button" onclick="isAttachTo(${i.id},this)"><span class="is-no">${escapeHtml(i.no||'')}</span><b>${escapeHtml(i.title)}</b><span class="is-st ${isStCls(i.status)}">${escapeHtml(i.status)}</span></button>`).join('')}</div>`;
  document.getElementById('is-foot').innerHTML='<span style="flex:1"></span><button class="btn" type="button" onclick="isClose()">Cancel</button>';document.getElementById('is-bg').classList.add('show');}
async function isAttachTo(id,btn){const files=isAttachFiles;isAttachFiles=[];if(!files.length)return;btn.disabled=true;const i=isList.find(x=>String(x.id)===String(id));
  const imgs=files.filter(f=>/^image\//.test(f.type)),docs=files.filter(f=>!/^image\//.test(f.type));
  try{if(docs.length){showToast('Uploading '+docs.length+' document(s)…');const add=[];for(const f of docs){if(f.size>25*1024*1024){showToast(f.name+' is larger than 25 MB','error');continue;}add.push(await isUploadDoc(id,f.name,f));}
      if(add.length){const d2=[...(i.docs||[]),...add];await sbFetch('qas2_issues?id=eq.'+id,'PATCH',{docs:d2,updated_at:new Date().toISOString()});i.docs=d2;}}
    if(imgs.length){showToast('Uploading '+imgs.length+' photo(s)…');const du=[];for(const f of imgs.slice(0,12)){try{du.push(await compressImage(f));}catch(e){}}
      const photos=await sbStoreList(du,'issues/'+id);const note='Photos added: '+imgs.map(f=>f.name).join(', ');
      await sbFetch('qas2_issue_updates','POST',{issue_id:id,kind:'update',note,status:i.status,event_date:new Date().toISOString().slice(0,10),photos,username:currentUser?.name||''});
      await sbFetch('qas2_issues?id=eq.'+id,'PATCH',{last_update_at:new Date().toISOString(),last_update_note:note.slice(0,280),updated_at:new Date().toISOString()});}
    await isLoad(true);showToast('Added to '+(i.no||'the issue')+' ✓');isOpen(id);if(opPage==='issues')opRenderIssues();}
  catch(e){showToast('Could not upload: '+(/docs/.test(e.message)?'run qas2_issues_docs_setup.sql first.':e.message),'error');btn.disabled=false;}}
async function isImportPick(inp){const fl=[...(inp.files||[])];inp.value='';if(!fl.length)return;
  if(fl.some(f=>!/\.json$/i.test(f.name))){isAttachAsk(fl.filter(f=>!/\.json$/i.test(f.name)));return;}
  const f=fl[0];
  let P;try{P=JSON.parse(await f.text());}catch(e){P=null;}
  if(!P||P.type!=='qas2-issue-package'||!P.issue){showToast('This .json file is not an issue file prepared for the site.','error');return;}
  await isLoad(true);const ex=isAll.find(x=>x.no&&x.no===P.issue.no);const nPh=(P.entries||[]).reduce((a,x)=>a+(x.photos||[]).length,0)+(P.issue.photos||[]).length;
  if(!confirm(`${ex?'Update':'Create'} ${P.issue.no||'issue'} — ${P.issue.title}\n\n${(P.entries||[]).length} timeline entries · ${nPh} photos · ${(P.docs||[]).length} documents${ex&&P.replace_timeline?'\n\nThe current timeline entries are kept in the database but hidden (superseded) and replaced by the dated ones in the package.':''}\n\nContinue?`))return;
  const bar=document.getElementById('is-imp-st');const st=t=>{if(bar)bar.textContent=t;};
  try{
    const now=new Date().toISOString();const f2={...P.issue};delete f2.photos;f2.updated_at=now;
    let id;if(ex){id=ex.id;delete f2.no;if(ex.deleted_at)f2.deleted_at=null;await sbFetch('qas2_issues?id=eq.'+id,'PATCH',f2);}
    else{f2.created_by=currentUser?.name||'';const r=await sbFetch('qas2_issues','POST',f2);id=Array.isArray(r)&&r[0]?r[0].id:null;if(!id){await isLoad(true);id=(isList.find(x=>x.no===P.issue.no)||{}).id;}}
    if(!id)throw new Error('the issue could not be saved');
    if(ex&&P.replace_timeline&&isEntries(id).length){st('Hiding the old timeline…');await sbFetch('qas2_issue_updates?issue_id=eq.'+id+'&superseded=eq.false','PATCH',{superseded:true});}
    if((P.issue.photos||[]).length){st('Uploading issue photos…');await sbFetch('qas2_issues?id=eq.'+id,'PATCH',{photos:[...((ex&&ex.photos)||[]),...await sbStoreList(P.issue.photos,'issues/'+id)]});}
    const E=P.entries||[];for(let k=0;k<E.length;k++){const x=E[k];st(`Timeline entry ${k+1} of ${E.length}${(x.photos||[]).length?' (with '+x.photos.length+' photo'+(x.photos.length===1?'':'s')+')':''}…`);
      const photos=(x.photos||[]).length?await sbStoreList(x.photos,'issues/'+id):[];
      await sbFetch('qas2_issue_updates','POST',{issue_id:id,kind:x.kind||'update',note:x.note||'',status:x.status||null,event_date:x.event_date||null,decided_by:x.decided_by||null,approved_by:x.approved_by||null,impact:x.impact||null,photos,username:currentUser?.name||''});}
    const docs=[...((ex&&ex.docs)||[])];for(let k=0;k<(P.docs||[]).length;k++){const d=P.docs[k];st(`Document ${k+1} of ${P.docs.length}…`);if(docs.some(o=>o.name===d.name))continue;
      const bin=atob(d.data);const u=new Uint8Array(bin.length);for(let j=0;j<bin.length;j++)u[j]=bin.charCodeAt(j);docs.push(await isUploadDoc(id,d.name,new Blob([u],{type:d.type||'application/pdf'})));}
    const last=E[E.length-1];await sbFetch('qas2_issues?id=eq.'+id,'PATCH',{docs,last_update_at:now,last_update_note:last?((last.kind==='decision'?'Decision: ':'')+String(last.note).slice(0,280)):null});
    st('');await isLoad(true);showToast((P.issue.no||'Issue')+' saved with its photos and documents ✓');opRenderIssues();isOpen(id);
  }catch(e){st('');showToast('Import stopped: '+(/superseded|docs/.test(e.message)?'run qas2_issues_docs_setup.sql first, then import again.':e.message),'error');}
}

function isStCls(s){return s==='Resolved'?'ok':s==='Decision taken'||s==='In progress'?'info':s==='Under investigation'?'warn':'neg';}
function isSevCls(s){return s==='High'?'neg':s==='Low'?'ok':'warn';}
function isChips(i){return (i.equipment||[]).map(e=>`<span class="is-eq">${escapeHtml(e)}</span>`).join('');}
// ── list (Operations ▸ Major Issues)
async function opRenderIssues(){
  const body=opEl('op-body');if(!isLoaded)body.innerHTML='<p class="mr-note">Loading…</p>';
  await isLoad();if(opPage!=='issues')return;
  if(isErr){body.innerHTML=`<div class="mr-warn">${isErr==='setup'?'The Major Issues log is not set up yet — run <b>qas2_issues_setup.sql</b> in Supabase → SQL Editor, then refresh.':'Could not load: '+escapeHtml(isErr)}</div>`;return;}
  const del=isAll.filter(i=>i.deleted_at);if(isFilter==='deleted'&&!del.length)isFilter='open';
  const L=isFilter==='deleted'?del:isList.filter(i=>isFilter==='all'||(isFilter==='open'?i.status!=='Resolved':i.status==='Resolved'));
  const nOpen=isList.filter(i=>i.status!=='Resolved').length;
  body.innerHTML=`<div class="dl-bar co-bar"><h1>Major issues</h1><span class="dl-sub">Long-running problems, updates and decisions</span>
      <div class="evx-act"><span id="is-imp-st" class="mr-note"></span>${isCanManage()?'<label class="dl-btn" style="cursor:pointer" title="Add documents or photos to an issue, or import a prepared issue file (.qas2issue.json)">⇪ Upload files<input type="file" multiple accept=".json,.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.msg,.txt,image/*" hidden onchange="isImportPick(this)"></label><button class="btn primary" type="button" onclick="isEdit(null)">＋ New issue</button>':''}</div></div>
    <div class="dl-flt"><div class="dl-sw is-sw">${[['open','Open · '+nOpen],['resolved','Resolved'],['all','All'],...(del.length&&isCanManage()?[['deleted','Deleted · '+del.length]]:[])].map(([k,l])=>`<button type="button" class="${isFilter===k?'on':''}" onclick="isFilter='${k}';opRenderIssues()">${l}</button>`).join('')}</div></div>
    ${isFilter==='deleted'?'<div class="mr-note" style="margin:8px 0">Deleted issues are hidden from the site and the Daily Report, but kept in the database. Open one to restore it.</div>':''}<div class="is-grid">${L.map(isCard).join('')||'<div class="op-ok">✓ No issues here.</div>'}</div>`;
}
function isCard(i){const E=isEntries(i.id);const dec=E.filter(x=>x.kind==='decision').length;const last=i.last_update_at||(E.length?E[E.length-1].created_at:i.created_at);const ld=isDays(last);const stale=i.status!=='Resolved'&&ld!=null&&ld>=IS_STALE;
  return `<div class="is-card ${isSevCls(i.severity)}" onclick="isOpen(${i.id})"><div class="is-top"><span class="is-no">${escapeHtml(i.no||'')}</span><span class="is-st ${isStCls(i.status)}">${escapeHtml(i.status)}</span></div>
    <b class="is-t">${escapeHtml(i.title)}</b><div class="is-eqs">${isChips(i)}${i.category?`<span class="is-cat">${escapeHtml(i.category)}</span>`:''}<span class="is-sev ${isSevCls(i.severity)}">${escapeHtml(i.severity||'Medium')}</span></div>
    ${i.last_update_note?`<div class="is-last">${escapeHtml(String(i.last_update_note).slice(0,140))}</div>`:''}
    <div class="is-meta"><span>${i.date_found?'Found '+escapeHtml(isD(i.date_found)):'Date not set'}</span><span>${dec} decision${dec===1?'':'s'} · ${E.length} entr${E.length===1?'y':'ies'}${(i.docs||[]).length?' · 📎 '+i.docs.length:''}</span><span class="${stale?'is-stale':''}">${ld==null?'':ld===0?'updated today':'updated '+ld+' d ago'}${stale?' ⚠':''}</span></div></div>`;}
// ── one issue
async function isOpen(id){
  await isLoad();const i=isAll.find(x=>String(x.id)===String(id));if(!i)return;isPending=[];
  const E=isEntries(id);const bg=document.getElementById('is-bg');
  const refs=[...(i.photos||[]),...E.flatMap(x=>x.photos||[])];let urls={};try{const u=await sbSignRefs(refs.filter(isSbRef));refs.filter(isSbRef).forEach((r,k)=>urls[r]=u[k]);}catch(e){}
  const img=r=>urls[r]||r;
  document.getElementById('is-title').textContent=(i.no?i.no+' · ':'')+i.title;
  document.getElementById('is-body').innerHTML=`<div class="is-hd"><span class="is-st ${isStCls(i.status)}">${escapeHtml(i.status)}</span><span class="is-sev ${isSevCls(i.severity)}">${escapeHtml(i.severity||'Medium')} severity</span>${isChips(i)}${(i.impact||[]).map(x=>`<span class="is-imp">${escapeHtml(x)}</span>`).join('')}</div>
    <div class="is-facts"><div><span>Found</span><b>${escapeHtml(isD(i.date_found)||'—')}</b></div><div><span>Category</span><b>${escapeHtml(i.category||'—')}</b></div><div><span>Responsible</span><b>${escapeHtml(i.responsible||'—')}</b></div><div><span>Location</span><b>${escapeHtml(i.location||'—')}</b></div></div>
    <div class="is-desc">${escapeHtml(i.description||'').replace(/\n/g,'<br>')||'<span class="mr-note">No description.</span>'}</div>
    ${(i.photos||[]).length?`<div class="is-ph">${i.photos.map(p=>`<img src="${escapeHtml(img(p))}" onclick="openLightbox(this.src)" alt="">`).join('')}</div>`:''}
    ${isDocsHtml(i)}
    <div class="is-tlh">Timeline <small>${E.length} entr${E.length===1?'y':'ies'}</small></div>
    <ol class="is-tl">${E.map(x=>`<li class="${x.kind==='decision'?'dec':''}" data-e="${x.id}"><div class="is-tlm"><b>${x.kind==='decision'?'DECISION':'Update'}</b><time>${escapeHtml(isD(x.event_date||x.created_at))}</time><span>${escapeHtml(x.username||'')}</span>${x.status?`<span class="is-st ${isStCls(x.status)}">${escapeHtml(x.status)}</span>`:''}${isCanManage()&&!i.deleted_at?`<button type="button" class="is-ed" title="Edit this entry (date, text, status)" onclick="isEntryEdit(${i.id},${x.id},this)">✎ Edit</button>`:''}</div>
      <div class="is-tln">${escapeHtml(x.note||'').replace(/\n/g,'<br>')}</div>
      ${x.kind==='decision'&&(x.decided_by||x.approved_by||x.impact)?`<div class="is-dec">${x.decided_by?`<span><i>Decided by</i>${escapeHtml(x.decided_by)}</span>`:''}${x.approved_by?`<span><i>Approved by</i>${escapeHtml(x.approved_by)}</span>`:''}${x.impact?`<span><i>Impact</i>${escapeHtml(x.impact)}</span>`:''}</div>`:''}
      ${(x.photos||[]).length?`<div class="is-ph sm">${x.photos.map(p=>`<img src="${escapeHtml(img(p))}" onclick="openLightbox(this.src)" alt="">`).join('')}</div>`:''}</li>`).join('')||'<li class="mr-note">No entries yet.</li>'}</ol>
    ${i.deleted_at?`<div class="mr-warn">🗑 This issue was deleted${i.deleted_by?' by '+escapeHtml(i.deleted_by):''} on ${escapeHtml(isD(i.deleted_at))}. It is hidden from the site and the Daily Report.</div>`:''}
    ${isCanAdd()&&!i.deleted_at?`<div class="is-add"><div class="is-kind"><label><input type="radio" name="is-k" value="update" checked onchange="isKind()"> Update</label>${isCanManage()?'<label><input type="radio" name="is-k" value="decision" onchange="isKind()"> Decision</label>':''}</div>
      <textarea id="is-note" rows="3" placeholder="What happened / what was decided?"></textarea>
      <div class="is-decf" id="is-decf" style="display:none"><input id="is-by" placeholder="Decided by (e.g. EPC / Siemens / Owner)"><input id="is-ap" placeholder="Approved by"><input id="is-im" placeholder="Impact (e.g. ST21 energisation delayed)"></div>
      <div class="is-row"><label>Date <input type="date" id="is-dt" value="${new Date().toISOString().slice(0,10)}" max="${new Date().toISOString().slice(0,10)}"></label><label>Status <select id="is-st">${IS_STATUS.map(s=>`<option${s===i.status?' selected':''}>${s}</option>`).join('')}</select></label>
        <label class="btn sm" style="cursor:pointer">📷 Photos<input type="file" accept="image/*" multiple hidden onchange="isPick(this)"></label><span id="is-pc" class="mr-note"></span><span style="flex:1"></span><button class="btn primary" type="button" onclick="isAddEntry(${i.id},this)">Save entry</button></div></div>`:''}`;
  document.getElementById('is-foot').innerHTML=i.deleted_at?`${isCanManage()?`<button class="btn primary" type="button" onclick="isRestore(${i.id},this)">↺ Restore issue</button>`:''}<span style="flex:1"></span><button class="btn" type="button" onclick="isClose()">Close</button>`:`${isCanManage()?`<button class="btn" type="button" onclick="isEdit(${i.id})">✎ Edit issue</button><button class="btn is-delb" type="button" onclick="isDelete(${i.id},this)">🗑 Delete</button>`:''}<button class="btn" type="button" onclick="isReport(${i.id})">📄 Issue report (PDF)</button><span style="flex:1"></span><button class="btn" type="button" onclick="isClose()">Close</button>`;
  bg.classList.add('show');
}
function isClose(){document.getElementById('is-bg').classList.remove('show');}
// ── delete / restore an issue (hidden, never removed from the database)
async function isDelete(id,btn){const i=isAll.find(x=>String(x.id)===String(id));if(!i)return;
  if(!confirm(`Delete ${i.no||'this issue'} — ${i.title}?\n\nIt will be hidden from Major Issues, Today and the Daily Report. It stays in the database (with its timeline, photos and documents) and can be restored from the "Deleted" filter.`))return;
  btn.disabled=true;try{const now=new Date().toISOString();await sbFetch('qas2_issues?id=eq.'+id,'PATCH',{deleted_at:now,deleted_by:currentUser?.name||'',updated_at:now});
    await isLoad(true);isClose();showToast((i.no||'Issue')+' deleted');if(opPage==='issues')opRenderIssues();isDrRender();}
  catch(e){btn.disabled=false;showToast(/deleted_/.test(e.message)?'Run qas2_issues_delete_setup.sql in Supabase first, then try again.':'Could not delete: '+e.message,'error');}}
async function isRestore(id,btn){btn.disabled=true;try{await sbFetch('qas2_issues?id=eq.'+id,'PATCH',{deleted_at:null,deleted_by:null,updated_at:new Date().toISOString()});await isLoad(true);showToast('Issue restored ✓');isFilter='all';isOpen(id);if(opPage==='issues')opRenderIssues();isDrRender();}catch(e){btn.disabled=false;showToast('Could not restore: '+e.message,'error');}}
// ── edit one timeline entry: the corrected entry is saved as a new row and the old one is marked superseded (kept, not shown)
async function isEntryReplace(x,ch){const row={issue_id:x.issue_id,kind:x.kind||'update',note:x.note||'',status:x.status||null,event_date:x.event_date||null,decided_by:x.decided_by||null,approved_by:x.approved_by||null,impact:x.impact||null,photos:x.photos||[],username:x.username||currentUser?.name||'',...ch};
  await sbFetch('qas2_issue_updates','POST',row);await sbFetch('qas2_issue_updates?id=eq.'+x.id,'PATCH',{superseded:true});}
function isEntryEdit(iid,eid,btn){const x=isUpd.find(u=>String(u.id)===String(eid));const li=btn.closest('li');if(!x||!li)return;const today=new Date().toISOString().slice(0,10);
  li.innerHTML=`<div class="is-eform"><div class="is-row"><label>Date <input type="date" class="ee-d" value="${escapeHtml(String(x.event_date||x.created_at||'').slice(0,10))}" max="${today}"></label>
    <label>Type <select class="ee-k"><option value="update"${x.kind!=='decision'?' selected':''}>Update</option><option value="decision"${x.kind==='decision'?' selected':''}>Decision</option></select></label>
    <label>Status <select class="ee-s"><option value="">—</option>${IS_STATUS.map(s=>`<option${s===x.status?' selected':''}>${s}</option>`).join('')}</select></label></div>
    <textarea class="ee-n" rows="4">${escapeHtml(x.note||'')}</textarea>
    <div class="is-decf"><input class="ee-by" placeholder="Decided by" value="${escapeHtml(x.decided_by||'')}"><input class="ee-ap" placeholder="Approved by" value="${escapeHtml(x.approved_by||'')}"><input class="ee-im" placeholder="Impact" value="${escapeHtml(x.impact||'')}"></div>
    <div class="is-row"><button type="button" class="btn sm is-delb" onclick="isEntryRemove(${iid},${eid},this)">Remove entry</button><span style="flex:1"></span><button type="button" class="btn sm" onclick="isOpen(${iid})">Cancel</button><button type="button" class="btn sm primary" onclick="isEntrySave(${iid},${eid},this)">Save entry</button></div></div>`;
  li.querySelector('.ee-d').focus();}
async function isEntrySave(iid,eid,btn){const x=isUpd.find(u=>String(u.id)===String(eid));const li=btn.closest('li');if(!x||!li)return;const v=c=>li.querySelector(c).value.trim();
  const note=v('.ee-n');if(!note){showToast('The entry text cannot be empty.','error');return;}
  const kind=v('.ee-k');const ch={event_date:v('.ee-d')||null,kind,note,status:v('.ee-s')||null,decided_by:kind==='decision'?v('.ee-by')||null:null,approved_by:kind==='decision'?v('.ee-ap')||null:null,impact:kind==='decision'?v('.ee-im')||null:null};
  btn.disabled=true;try{await isEntryReplace(x,ch);await isLoad(true);showToast('Entry updated ✓');isOpen(iid);if(opPage==='issues')opRenderIssues();isDrRender();}
  catch(e){btn.disabled=false;showToast('Could not save: '+(/superseded/.test(e.message)?'run qas2_issues_docs_setup.sql first.':e.message),'error');}}
async function isEntryRemove(iid,eid,btn){if(!confirm('Remove this entry from the timeline?\n\nIt is hidden from the site and the reports, but kept in the database.'))return;btn.disabled=true;
  try{await sbFetch('qas2_issue_updates?id=eq.'+eid,'PATCH',{superseded:true});await isLoad(true);showToast('Entry removed');isOpen(iid);if(opPage==='issues')opRenderIssues();isDrRender();}catch(e){btn.disabled=false;showToast('Could not remove: '+e.message,'error');}}
function isKind(){const d=document.querySelector('input[name="is-k"]:checked')?.value==='decision';document.getElementById('is-decf').style.display=d?'':'none';const st=document.getElementById('is-st');if(d&&st&&['Open','Under investigation'].includes(st.value))st.value='Decision taken';}
async function isPick(inp){for(const f of [...inp.files].slice(0,6)){try{isPending.push(await compressImage(f));}catch(e){}}inp.value='';const c=document.getElementById('is-pc');if(c)c.textContent=isPending.length?isPending.length+' photo(s) attached':'';}
async function isAddEntry(id,btn){
  const note=(document.getElementById('is-note').value||'').trim();const kind=document.querySelector('input[name="is-k"]:checked')?.value||'update';
  if(!note){showToast('Write the update first.','error');document.getElementById('is-note').focus();return;}
  const i=isList.find(x=>String(x.id)===String(id));const st=document.getElementById('is-st').value;const dt=document.getElementById('is-dt').value||null;
  btn.disabled=true;btn.textContent='Saving…';
  try{const photos=isPending.length?await sbStoreList(isPending,'issues/'+id):[];
    const row={issue_id:id,kind,note,status:st,event_date:dt,photos,username:currentUser?.name||''};
    if(kind==='decision'){row.decided_by=document.getElementById('is-by').value.trim()||null;row.approved_by=document.getElementById('is-ap').value.trim()||null;row.impact=document.getElementById('is-im').value.trim()||null;}
    await sbFetch('qas2_issue_updates','POST',row);
    const patch={status:st,last_update_at:new Date().toISOString(),last_update_note:(kind==='decision'?'Decision: ':'')+note.slice(0,280),updated_at:new Date().toISOString()};if(st==='Resolved'&&i.status!=='Resolved')patch.resolved_at=dt||new Date().toISOString().slice(0,10);
    await sbFetch('qas2_issues?id=eq.'+id,'PATCH',patch);
    isPending=[];await isLoad(true);showToast(kind==='decision'?'Decision recorded ✓':'Update saved ✓');isOpen(id);if(opPage==='issues')opRenderIssues();isDrRender();
  }catch(e){showToast('Could not save: '+e.message,'error');btn.disabled=false;btn.textContent='Save entry';}
}
function isEdit(id,draft){
  const i=id?isList.find(x=>String(x.id)===String(id)):(draft||{title:'',equipment:[],category:'Electrical',severity:'Medium',impact:[],status:'Open',date_found:new Date().toISOString().slice(0,10)});isPending=draft&&draft.photos?draft.photos.slice():[];if(!draft)isDocDraft=null;
  const eqs=[...new Set(['GT11','GT12','GT13','ST21','ST22','HRSG11','HRSG12','HRSG13','GSUT 11','GSUT 12','GSUT 13','GSUT 21','GSUT 22',...(opEqAll||[]).map(e=>e.code)])];
  document.getElementById('is-title').textContent=id?'Edit '+(i.no||'issue'):'New major issue';
  document.getElementById('is-body').innerHTML=`<div class="op-form">
    <label class="op-fl">Title<input id="ie-t" value="${escapeHtml(i.title)}" placeholder="e.g. 380 kV cable damage — GT11" maxlength="120"></label>
    <div class="op-row2"><label class="op-fl">Date found<input type="date" id="ie-d" value="${escapeHtml(i.date_found||'')}"></label><label class="op-fl">Status<select id="ie-s">${IS_STATUS.map(s=>`<option${s===i.status?' selected':''}>${s}</option>`).join('')}</select></label></div>
    <label class="op-fl">Equipment / units affected <small style="font-weight:400;color:#6B7280">— separate with commas</small><input id="ie-e" list="ie-el" value="${escapeHtml((i.equipment||[]).join(', '))}" placeholder="GT11, ST21"><datalist id="ie-el">${eqs.map(e=>`<option value="${escapeHtml(e)}">`).join('')}</datalist></label>
    <div class="op-row2"><label class="op-fl">Category<select id="ie-c">${IS_CATS.map(s=>`<option${s===i.category?' selected':''}>${s}</option>`).join('')}</select></label><label class="op-fl">Severity<select id="ie-v">${['High','Medium','Low'].map(s=>`<option${s===(i.severity||'Medium')?' selected':''}>${s}</option>`).join('')}</select></label></div>
    <div class="op-fl">Impact</div><div class="is-imps">${IS_IMPACT.map(x=>`<label><input type="checkbox" value="${x}" ${(i.impact||[]).includes(x)?'checked':''}> ${x}</label>`).join('')}</div>
    <div class="op-row2"><label class="op-fl">Location<input id="ie-l" value="${escapeHtml(i.location||'')}" placeholder="e.g. GSUT 11 cable route"></label><label class="op-fl">Responsible<input id="ie-r" list="ie-rl" value="${escapeHtml(i.responsible||'')}"><datalist id="ie-rl">${TK_RESP.map(r=>`<option value="${r}">`).join('')}</datalist></label></div>
    <label class="op-fl">Description<textarea id="ie-x" rows="4" placeholder="What happened, where, how it was found">${escapeHtml(i.description||'')}</textarea></label>
    <div class="is-row"><label class="btn sm" style="cursor:pointer">📷 Add photos<input type="file" accept="image/*" multiple hidden onchange="isPick(this)"></label><span id="is-pc" class="mr-note">${(i.photos||[]).length?(i.photos.length+' photo(s) saved'):''}</span></div></div>`;
  document.getElementById('is-foot').innerHTML=`<span style="flex:1"></span><button class="btn" type="button" onclick="${id?`isOpen(${id})`:'isClose()'}">Cancel</button><button class="btn primary" type="button" onclick="isSave(${id||'null'},this)">${id?'Save changes':'Create issue'}</button>`;
  document.getElementById('is-bg').classList.add('show');setTimeout(()=>document.getElementById('ie-t')?.focus(),50);
}
async function isSave(id,btn){
  const t=document.getElementById('ie-t').value.trim();if(!t){showToast('Give the issue a title.','error');return;}
  const o={title:t,date_found:document.getElementById('ie-d').value||null,status:document.getElementById('ie-s').value,equipment:document.getElementById('ie-e').value.split(',').map(x=>x.trim()).filter(Boolean),category:document.getElementById('ie-c').value,severity:document.getElementById('ie-v').value,
    impact:[...document.querySelectorAll('.is-imps input:checked')].map(x=>x.value),location:document.getElementById('ie-l').value.trim()||null,responsible:document.getElementById('ie-r').value.trim()||null,description:document.getElementById('ie-x').value.trim()||null,updated_at:new Date().toISOString()};
  btn.disabled=true;
  try{const old=id?isList.find(x=>String(x.id)===String(id)):null;
    let firstPh=[];if(isPending.length){const st=await sbStoreList(isPending,'issues/'+(id||'new'));if(!id&&isDocDraft)firstPh=st;else o.photos=[...((old&&old.photos)||[]),...st];}
    if(id){await sbFetch('qas2_issues?id=eq.'+id,'PATCH',o);
      const first=isUpd.filter(u=>String(u.issue_id)===String(id)&&!u.superseded).sort((a,b)=>a.id-b.id)[0];
      if(old&&o.date_found&&o.date_found!==old.date_found&&first&&(!old.date_found||first.event_date===old.date_found)){try{await isEntryReplace(first,{event_date:o.date_found});}catch(e){}}}
    else{const mx=Math.max(0,...isAll.map(x=>+(String(x.no||'').match(/(\d+)$/)||[0,0])[1]));o.no='QAS2-ISS-'+String(mx+1).padStart(3,'0');o.created_by=currentUser?.name||'';o.last_update_at=new Date().toISOString();o.last_update_note='Issue opened.';
      const r=await sbFetch('qas2_issues','POST',o);id=Array.isArray(r)&&r[0]?r[0].id:null;
      if(id)await sbFetch('qas2_issue_updates','POST',{issue_id:id,kind:'update',note:o.description||'Issue opened.',status:o.status,event_date:o.date_found,photos:firstPh,username:currentUser?.name||''});
      if(id&&isDocDraft&&isDocDraft.files.length){try{const add=[];for(const f of isDocDraft.files)add.push(await isUploadDoc(id,f.name,f));await sbFetch('qas2_issues?id=eq.'+id,'PATCH',{docs:add});}catch(e){showToast('Issue saved, but the document was not: '+e.message,'error');}}
      isDocDraft=null;}
    isPending=[];await isLoad(true);showToast('Saved ✓');if(id)isOpen(id);else isClose();if(opPage==='issues')opRenderIssues();isDrRender();
  }catch(e){showToast('Could not save: '+(/qas2_issue|42P01|PGRST/.test(e.message)?'run qas2_issues_setup.sql first.':e.message),'error');btn.disabled=false;}
}
// ── PDF: the whole story of one issue
async function isReport(id){
  const i=isList.find(x=>String(x.id)===String(id));if(!i)return;const E=isEntries(id);const w=window.open('','_blank');if(!w){showToast('Allow pop-ups for this site.','error');return;}
  const e=s=>escapeHtml(s==null?'':String(s));const dec=E.filter(x=>x.kind==='decision');
  const html=`<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>${e(i.no)} ${e(i.title)}</title><style>${TK_CSS}${HO_CSS}${IS_PCSS}</style></head><body>
    <div class="bar"><b>${e(i.no)} · ${e(i.title)}</b><span style="flex:1"></span><button class="p" onclick="window.print()">🖨 Print / Save as PDF</button><button onclick="window.close()">Close</button></div>
    <section class="page ho"><table class="hdr"><tr><td class="lg"><img src="${getWWMCLogoSrc()}" alt=""></td><td class="tt"><div class="co">Wahat Al Wusta Maintenance Company</div><div class="pl">Al-Qassim 2 CCGT IPP · 1,980 MW</div><h1>Major Issue Report</h1><div class="sy">${e(i.title)}</div></td>
      <td class="dc"><table><tr><th>Issue No.</th><td class="no">${e(i.no)}</td></tr><tr><th>Status</th><td><span class="pill ${isStCls(i.status)}">${e(i.status)}</span></td></tr><tr><th>Found</th><td>${e(isD(i.date_found)||'—')}</td></tr><tr><th>Printed</th><td>${e(isD(new Date().toISOString()))}</td></tr></table></td></tr></table>
    <div class="grid" style="margin-top:12px">${[['Equipment',(i.equipment||[]).join(', ')],['Category',i.category],['Severity',i.severity],['Impact',(i.impact||[]).join(', ')],['Location',i.location],['Responsible',i.responsible],['Decisions',String(dec.length)],['Resolved',isD(i.resolved_at)]].map(([k,v])=>`<div class="f"><span>${k}</span><b>${e(v||'–')}</b></div>`).join('')}</div>
    <div class="blk neg"><div class="bh"><i>!</i>What happened</div><div class="bb">${e(i.description||'–').replace(/\n/g,'<br>')}</div></div>
    ${dec.length?`<h2>Decisions</h2><table class="t"><thead><tr><th style="width:14%">Date</th><th>Decision</th><th style="width:16%">Decided by</th><th style="width:16%">Approved by</th><th style="width:22%">Impact</th></tr></thead><tbody>${dec.map(x=>`<tr><td class="nw">${e(isD(x.event_date||x.created_at))}</td><td><b>${e(x.note)}</b></td><td>${e(x.decided_by||'')}</td><td>${e(x.approved_by||'')}</td><td>${e(x.impact||'')}</td></tr>`).join('')}</tbody></table>`:''}
    <h2>Full timeline</h2><div class="itl">${E.map(x=>`<div class="ie ${x.kind==='decision'?'dec':''}"><div class="id">${e(isD(x.event_date||x.created_at))}</div><div class="ib"><b>${x.kind==='decision'?'DECISION':'Update'}${x.status?` · <span class="pill ${isStCls(x.status)}">${e(x.status)}</span>`:''}</b><div>${e(x.note||'').replace(/\n/g,'<br>')}</div>${x.kind==='decision'&&(x.decided_by||x.approved_by||x.impact)?`<small>${[x.decided_by?'Decided by '+e(x.decided_by):'',x.approved_by?'Approved by '+e(x.approved_by):'',x.impact?'Impact: '+e(x.impact):''].filter(Boolean).join(' · ')}</small>`:''}<small>${e(x.username||'')}</small>${(x.photos||[]).length?`<div class="photos">${x.photos.map(p=>`<figure><div class="im"><img src="${e(p)}"></div></figure>`).join('')}</div>`:''}</div></div>`).join('')}</div>
    ${(i.docs||[]).length?`<h2>Documents</h2><table class="t"><tbody>${i.docs.map((d,k)=>`<tr><td style="width:5%">${k+1}</td><td><b>${e(d.name)}</b></td><td style="width:22%">${e(d.by||'')}</td><td style="width:16%" class="nw">${e(isD(d.at))}</td></tr>`).join('')}</tbody></table>`:''}
    ${(i.photos||[]).length?`<h2>Photos</h2><div class="photos">${i.photos.map((p,k)=>`<figure><div class="im"><img src="${e(p)}"></div><figcaption>Photo ${k+1}</figcaption></figure>`).join('')}</div>`:''}
    <div class="foot"><span>QAS2 CORE · Wahat Al Wusta Maintenance Co.</span><span>${e(i.no)}</span></div></section></body></html>`;
  w.document.open();w.document.write(await sbResolveHtml(html));w.document.close();
}
const IS_PCSS=`.itl{border-left:2px solid var(--line);margin-left:6px}.ie{display:flex;gap:12px;padding:6px 0 8px 12px;position:relative;break-inside:avoid}.ie::before{content:'';position:absolute;left:-7px;top:10px;width:12px;height:12px;border-radius:50%;background:#fff;border:2px solid var(--brand)}.ie.dec::before{background:#C9A84C;border-color:#C9A84C}
.id{width:84px;flex:none;font-size:11px;color:var(--mute);padding-top:2px}.ib{flex:1}.ib b{font-size:11px;letter-spacing:.04em;color:var(--brand)}.ie.dec .ib b{color:#8A6D1F}.ib small{display:block;color:var(--mute);font-size:10.5px}.ie.dec .ib>div{font-weight:600}`;
// ── Daily Report: form card + printed section
async function isDrRender(){
  const box=document.getElementById('is-dr');if(!box)return;await isLoad();
  if(isErr){box.innerHTML=`<p class="mr-note">${isErr==='setup'?'Major Issues is not set up yet (run qas2_issues_setup.sql).':escapeHtml(isErr)}</p>`;return;}
  const L=isList.filter(i=>i.status!=='Resolved');
  box.innerHTML=(L.length?L.map(i=>{const ld=isDays(i.last_update_at);return `<div class="is-dri"><div><b>${escapeHtml(i.title)}</b><small>${escapeHtml(i.no||'')} · <span class="is-st ${isStCls(i.status)}">${escapeHtml(i.status)}</span> · ${ld==null?'':ld===0?'updated today':'updated '+ld+' d ago'}</small>${i.last_update_note?`<small class="is-ln">${escapeHtml(String(i.last_update_note).slice(0,120))}</small>`:''}</div>${isCanAdd()?`<button class="btn sm" type="button" onclick="isOpen(${i.id}).then(()=>document.getElementById('is-note')?.focus())">＋ Today's update</button>`:''}</div>`;}).join(''):'<p class="mr-note">No open major issues.</p>')
    +`<div class="is-drf">${isCanManage()?'<button class="btn sm" type="button" onclick="isEdit(null)">＋ New major issue</button>':''}<span class="mr-note">Open issues and their latest entries are added to the printed report (Print / Save ▸ Major issues).</span></div>`;
}
async function isPrintSection(dates,E,ids,mode,photos){
  // styled with the report's own classes (.sysblk, .t, .chips, .photos) so it matches every template
  try{await isLoad(true);if(isErr||!isList.length)return null;const f=dates[0],l=dates[dates.length-1];
    const inR=x=>{const d=String(x.event_date||x.created_at||'').slice(0,10);return d>=f&&d<=l;};
    const L=ids?isList.filter(i=>ids.map(String).includes(String(i.id))):isList.filter(i=>i.status!=='Resolved'||(i.resolved_at&&String(i.resolved_at)>=f&&String(i.resolved_at)<=l)||isEntries(i.id).some(inR));if(!L.length)return null;
    const stc=s=>s==='Resolved'?'s0':s==='Under investigation'||s==='Open'?'s2':'s1';
    const blk=i=>{const all=isEntries(i.id);const rec=mode==='all'?all:all.filter(inR);const show=rec.length?rec:all.slice(-1);
      const rows=show.map(x=>`<tr><td class="nw" style="width:13%">${E(isD(x.event_date||x.created_at))}</td><td>${x.kind==='decision'?'<b style="color:var(--brand)">Decision — </b>':''}${E(x.note||'').replace(/\n/g,'<br>')}${x.kind==='decision'&&(x.decided_by||x.approved_by||x.impact)?`<div class="kk" style="font-size:10.5px;margin-top:3px">${[x.decided_by?'Decided by: '+E(x.decided_by):'',x.approved_by?'Approved by: '+E(x.approved_by):'',x.impact?'Impact: '+E(x.impact):''].filter(Boolean).join(' · ')}</div>`:''}</td><td style="width:15%">${x.status?`<span class="st ${stc(x.status)}">${E(x.status)}</span>`:''}</td></tr>`).join('');
      let ph=photos===false?[]:show.flatMap(x=>(x.photos||[]).map(p=>({p,d:x.event_date||x.created_at,dec:x.kind==='decision'})));
      if(photos!==false&&!ph.length&&mode!=='all')ph=all.flatMap(x=>(x.photos||[]).map(p=>({p,d:x.event_date||x.created_at,dec:x.kind==='decision'}))).slice(-8);
      return `<div class="sysblk"><div class="sysh"><span>${E(i.title)}</span><span class="st ${stc(i.status)}">${E(i.status)}</span><small>${E(i.no||'')}${i.date_found?' · found '+E(isD(i.date_found)):''}</small></div>
        <div class="chips sm">${(i.equipment||[]).map(x=>`<span>${E(x)}</span>`).join('')}${i.severity?`<span>${E(i.severity)} severity</span>`:''}${(i.impact||[]).map(x=>`<span>${E(x)}</span>`).join('')}${i.responsible?`<span>Responsible: ${E(i.responsible)}</span>`:''}</div>
        <table class="t" style="margin-top:6px"><thead><tr><th>Date</th><th>${mode==='all'?'Timeline':'Latest update'}</th><th>Status</th></tr></thead><tbody>${rows||'<tr><td colspan="3" class="kk">No entries yet.</td></tr>'}</tbody></table>
        ${!rec.length&&all.length&&mode!=='all'?'<p class="note kk">No new entry in the report dates — latest entry shown.</p>':''}
        ${ph.length?`<h4>Photos</h4><div class="photos">${ph.map((x,k)=>`<figure><div class="ph"><img src="${E(x.p)}" alt=""></div><figcaption><b>${E(isD(x.d))}</b> · Photo ${k+1}${x.dec?' · decision':''}</figcaption></figure>`).join('')}</div>`:''}
        ${(i.docs||[]).length?`<p class="note"><b style="color:var(--brand)">Documents:</b> ${i.docs.map(d=>E(d.name)).join(' · ')}</p>`:''}</div>`;};
    return {t:'Major issues &amp; decisions <small>'+L.filter(i=>i.status!=='Resolved').length+' open</small>',cls:'isssec',h:'<style>.isssec .photos{grid-template-columns:repeat(4,1fr);gap:8px}.isssec .sysblk{break-inside:auto}.isssec .sysh{align-items:center}.isssec .sysh .st{font-weight:700}.isssec .sysh .st.s0{color:var(--ok)}.isssec .sysh .st.s1{color:var(--info)}.isssec .sysh .st.s2{color:var(--warn)}</style>'+L.map(blk).join('')};
  }catch(e){console.warn('issues section',e.message);return null;}
}
// ── SETUP (supervisors & admins)
function opRenderSetup(){
  const tabs=[['meters','Daily Log lines'],['equip','Equipment'],['groups','Changeover groups'],['hours','Working hours']];
  let h=`<div class="dl-bar co-bar"><h1>Setup</h1><span class="dl-sub">What the Daily Log, Running hours and Changeover pages show</span></div>
    <div class="dl-flt"><div class="dl-sw st-sw">${tabs.map(t=>`<button type="button" class="${opSetupTab===t[0]?'on':''}" onclick="opSetupTab='${t[0]}';opDraw()">${t[1]}</button>`).join('')}</div></div>`;
  if(opSetupTab==='equip'){
    h+=`<section class="dl-card st-card"><div class="st-help">Everything that has a running-hour counter. Tick <b>Monthly report</b> for equipment that should appear in the report's counter table. <b>Hours / starts before tracking</b> = the counter values on the baseline date (used for totals since commissioning). This is the only place equipment is edited.</div>
      <div class="mr-tw"><table class="op-t op-set"><thead><tr><th>Code</th><th>Name</th><th>System</th><th>KKS</th><th>Category</th><th>Hours before tracking</th><th>Starts before tracking</th><th>Baseline date</th><th>Monthly report</th><th>Active</th></tr></thead><tbody>
      ${opEqAll.concat([{code:'',_new:1}]).map(e=>`<tr data-code="${escapeHtml(e.code||'')}"><td>${e._new?'<input data-f="code" placeholder="+ new code">':'<b>'+escapeHtml(e.code)+'</b>'}</td>
        <td><input data-f="name" value="${escapeHtml(e.name||'')}"></td><td><input data-f="system" value="${escapeHtml(e.system||'')}" list="op-sys-l"></td><td><input data-f="kks" value="${escapeHtml(e.kks||'')}"></td><td><input data-f="grp" value="${escapeHtml(e.grp||'')}"></td>
        <td><input data-f="baseline_rhr" inputmode="decimal" style="width:90px" value="${e.baseline_rhr!=null&&!e._new?escapeHtml(String(e.baseline_rhr)):''}"></td><td><input data-f="baseline_starts" inputmode="numeric" style="width:80px" value="${e.baseline_starts!=null&&!e._new?escapeHtml(String(e.baseline_starts)):''}"></td><td><input type="date" data-f="baseline_date" value="${escapeHtml(e.baseline_date||'')}"></td>
        <td class="c"><input type="checkbox" data-f="in_report" ${e._new?'':e.in_report!==false?'checked':''}></td><td class="c"><input type="checkbox" data-f="active" ${e.active!==false?'checked':''}></td></tr>`).join('')}</tbody></table></div>
      <datalist id="op-sys-l">${[...new Set(opEq.map(e=>e.system).filter(Boolean))].map(s=>`<option value="${escapeHtml(s)}">`).join('')}</datalist>
      <div class="mr-savebar"><span class="st">Edit any cell, then save</span><button class="btn primary" type="button" onclick="opSaveEquip(this)">Save equipment</button></div></section>`;
  }else if(opSetupTab==='groups'){
    h+=`<div class="dl-sub co-tip">A group is a set of duty / standby units that swap. Set the weekday, and how many run at the same time.</div>
      <div class="op-gcs">${opGroups.map(g=>`<div class="mr-card"><div class="op-co-h"><div><b>${escapeHtml(g.name)}</b><small>${escapeHtml(g.grp)} · ${g.weekday!=null?OP_WD[g.weekday]:'no day'} · ${g.duty_n||1} on duty${g.active===false?' · inactive':''}</small></div><button class="btn sm" type="button" onclick="opGrpEdit('${escapeHtml(g.grp)}')">Edit</button></div><div class="mr-note">${(g.members||[]).map(opEqName).map(escapeHtml).join(' · ')}</div></div>`).join('')}</div>
      <button class="btn primary" type="button" onclick="opGrpEdit(null)">+ New changeover group</button>`;
  }else if(opSetupTab==='meters'){
    h+=`<div class="dl-sub co-tip">These are the lines of the <b>Daily Log</b>. Switch a line off to hide it (its readings are kept), use ▲▼ to change the order, <b>Edit</b> to rename or change the unit, and <b>+ Add line</b> for a new meter, tank or reading. Changes save straight away.</div>`+opLinesEditor();
  }else{
    const w=opSet.work_hours||{};
    h+=`<div class="dl-sub co-tip">Changeovers must be done in these hours. Anything recorded outside is still saved but flagged.</div>
      <div class="mr-card st-wh"><div class="op-wd">${OP_WD.map((n,i)=>`<label><input type="checkbox" class="op-wdc" value="${i}" ${(w.days||[]).includes(i)?'checked':''}> ${n}</label>`).join('')}</div>
      <div class="op-row2"><label>From<input type="time" id="op-wh-from" value="${escapeHtml(w.from||'07:00')}"></label><label>To<input type="time" id="op-wh-to" value="${escapeHtml(w.to||'15:00')}"></label></div>
      <button class="btn primary" type="button" onclick="opSaveWH(this)">Save working hours</button></div>`;
  }
  opEl('op-body').innerHTML=h;
}
function opCollectRows(){return [...document.querySelectorAll('#op-body table.op-set tbody tr')].map(tr=>{const o={code:tr.dataset.code};tr.querySelectorAll('[data-f]').forEach(i=>{o[i.dataset.f]=i.type==='checkbox'?i.checked:i.value.trim();});return o;});}
async function opSaveEquip(btn){
  const rows=opCollectRows().map(r=>{if(!r.code)return null;const old=opEqAll.find(e=>e.code===r.code);const o={code:r.code.toUpperCase().replace(/\s+/g,'-'),name:r.name||null,system:r.system||null,kks:r.kks||null,grp:r.grp||null,baseline_rhr:opNum(r.baseline_rhr)??0,baseline_starts:opNum(r.baseline_starts)??0,baseline_date:r.baseline_date||null,in_report:!!r.in_report,active:!!r.active};
    if(old&&['baseline_rhr','baseline_starts'].every(k=>(opNum(old[k])??0)===o[k])&&(old.baseline_date||null)===o.baseline_date&&['name','system','kks','grp','in_report','active'].every(k=>(old[k]??null)===(o[k]??null)||(k==='in_report'&&(old.in_report!==false)===o.in_report)||(k==='active'&&(old.active!==false)===o.active)))return null;
    if(!old){o.sort_order=200+opEqAll.length;}return o;}).filter(Boolean);
  if(!rows.length){showToast('Nothing changed');return;}
  btn.disabled=true;try{await sbUpsert('qas2_mr_equipment',rows,'code');showToast(rows.length+' saved ✓');await opLoad();opDraw();}catch(e){showToast('Save failed: '+e.message,'error');btn.disabled=false;}
}
async function opSaveMetersSetup(btn){
  const rows=opCollectRows().map(r=>{if(!r.code||!r.name)return null;return {code:r.code.toUpperCase().replace(/\s+/g,'-'),name:r.name,kind:r.kind,unit:r.unit||'m³',mode:r.mode,sort_order:opNum(r.sort_order)||0,active:!!r.active};}).filter(r=>{if(!r)return false;const o=opMeters.find(m=>m.code===r.code);return !o||['name','kind','unit','mode','sort_order','active'].some(k=>k==='active'?(o.active!==false)!==r.active:String(o[k]??'')!==String(r[k]??''));});
  if(!rows.length){showToast('Nothing changed');return;}
  btn.disabled=true;try{await sbUpsert('qas2_op_meters',rows,'code');showToast(rows.length+' saved ✓');await opLoad();opDraw();}catch(e){showToast('Save failed: '+e.message,'error');btn.disabled=false;}
}
async function opSaveWH(btn){
  const days=[...document.querySelectorAll('.op-wdc')].filter(c=>c.checked).map(c=>+c.value);const v={days,from:opEl('op-wh-from').value||'07:00',to:opEl('op-wh-to').value||'15:00'};
  if(v.from>=v.to){showToast('“From” must be before “To”.','error');return;}
  btn.disabled=true;try{await sbUpsert('qas2_op_settings',[{key:'work_hours',value:v}],'key');opSet.work_hours=v;showToast('Working hours saved ✓');opDraw();}catch(e){showToast('Save failed: '+e.message,'error');btn.disabled=false;}
}
let opGrpEditing=null;
function opGrpEdit(grp){
  const g=grp?opGroups.find(x=>x.grp===grp):{grp:'',name:'',system:'',members:[],duty_n:1,weekday:0,interval_days:7,active:true};opGrpEditing=grp;
  opEl('op-co-title').textContent=grp?'Edit changeover group':'New changeover group';
  const bySys={};opEq.forEach(e=>{const k=e.system||e.grp||'Other';(bySys[k]=bySys[k]||[]).push(e);});
  opEl('op-co-body').innerHTML=`<div class="op-row2"><label>Name<input id="og-name" value="${escapeHtml(g.name)}" placeholder="e.g. HRSG 11 Feed Water Pumps"></label><label>Code<input id="og-grp" value="${escapeHtml(g.grp)}" ${grp?'disabled':''} placeholder="e.g. HRSG11-FWP"></label></div>
    <div class="op-row2"><label>System<input id="og-sys" value="${escapeHtml(g.system||'')}"></label><label>Day<select id="og-wd"><option value="">— none —</option>${OP_WD.map((n,i)=>`<option value="${i}"${+g.weekday===i&&g.weekday!=null?' selected':''}>${n}</option>`).join('')}</select></label></div>
    <div class="op-row2"><label>On duty at the same time<input id="og-n" type="number" min="1" value="${g.duty_n||1}"></label><label>Repeat every (days)<input id="og-iv" type="number" min="1" value="${g.interval_days||7}"></label></div>
    <label class="op-lab"><input type="checkbox" id="og-act" ${g.active!==false?'checked':''}> Active</label>
    <div class="op-sub">Units in this group</div><div class="op-pick">${Object.entries(bySys).map(([k,es])=>`<div><b>${escapeHtml(k)}</b>${es.map(e=>`<label><input type="checkbox" class="og-m" value="${escapeHtml(e.code)}" ${(g.members||[]).includes(e.code)?'checked':''}> ${escapeHtml(e.name||e.code)}</label>`).join('')}</div>`).join('')}</div>
    <div class="mr-note">Missing a pump? Add it under Setup → Equipment first.</div>`;
  opEl('op-co-save').onclick=()=>opGrpSave();opEl('op-co-save').textContent='Save group';opEl('op-co-bg').classList.add('show');
}
async function opGrpSave(){
  const name=opEl('og-name').value.trim();const grp=(opGrpEditing||opEl('og-grp').value.trim()).toUpperCase().replace(/\s+/g,'-');const members=[...document.querySelectorAll('.og-m')].filter(c=>c.checked).map(c=>c.value);
  const n=Math.max(1,parseInt(opEl('og-n').value)||1);
  if(!name||!grp){showToast('Enter a name and a code.','error');return;}if(members.length<2){showToast('Pick at least two units.','error');return;}if(n>=members.length){showToast('At least one unit must stay on standby.','error');return;}
  if(!opGrpEditing&&opGroups.some(g=>g.grp===grp)){showToast('That code is already used.','error');return;}
  const wd=opEl('og-wd').value;const row={grp,name,system:opEl('og-sys').value.trim()||null,members,duty_n:n,weekday:wd===''?null:+wd,interval_days:Math.max(1,parseInt(opEl('og-iv').value)||7),active:opEl('og-act').checked};
  if(!opGrpEditing)row.sort_order=100+opGroups.length;
  try{await sbUpsert('qas2_op_cogroups',[row],'grp');opEl('op-co-bg').classList.remove('show');showToast('Group saved ✓');await opLoad();opDraw();}catch(e){showToast('Save failed: '+e.message,'error');}
}
function opModalClose(){opEl('op-co-bg').classList.remove('show');const b=opEl('op-co-save');b.onclick=()=>opCOSave(b);b.textContent='Save changeover';}
