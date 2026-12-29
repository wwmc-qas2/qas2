// ═════════ EXCEL ANNEXURES (upload → site → download in the same design) ═════════
// Reading and writing works directly on the .xlsx (a ZIP of XML files): only the cells that changed are
// rewritten, so dashboards, charts, formulas, colours and print settings in the original file stay as they are.
const XL_ENT={amp:'&',lt:'<',gt:'>',quot:'"',apos:"'"};
function xlUnesc(s){return String(s).replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi,(m,e)=>e[0]==='#'?String.fromCodePoint(e[1].toLowerCase()==='x'?parseInt(e.slice(2),16):+e.slice(1)):(XL_ENT[e]??m));}
function xlEsc(s){return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g,'');}
function xlColNum(c){let n=0;for(const ch of c)n=n*26+ch.charCodeAt(0)-64;return n;}
function xlColName(n){let s='';while(n>0){const m=(n-1)%26;s=String.fromCharCode(65+m)+s;n=(n-m-1)/26;}return s;}
function xlSerialToIso(v){const n=+v;if(v===''||v==null||!isFinite(n)||n<20000||n>80000)return '';return new Date(Date.UTC(1899,11,30)+Math.round(n)*86400000).toISOString().slice(0,10);}
function xlIsoToSerial(s){const m=/^(\d{4})-(\d\d)-(\d\d)$/.exec(s||'');return m?(Date.UTC(+m[1],+m[2]-1,+m[3])-Date.UTC(1899,11,30))/86400000:null;}
async function xlOpen(buf){
  const JSZip=await smLoadZip();const z=await JSZip.loadAsync(buf);
  const ssf=z.file('xl/sharedStrings.xml');const ssx=ssf?await ssf.async('string'):'';
  const ss=[...ssx.matchAll(/<si>([\s\S]*?)<\/si>/g)].map(m=>xlUnesc([...m[1].replace(/<rPh[\s\S]*?<\/rPh>/g,'').matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)].map(x=>x[1]).join('')));
  const wbx=await z.file('xl/workbook.xml').async('string');const relx=await z.file('xl/_rels/workbook.xml.rels').async('string');
  const rels={};for(const m of relx.matchAll(/<Relationship\b([^>]*?)\/?>/g)){const a={};for(const x of m[1].matchAll(/([\w:]+)="([^"]*)"/g))a[x[1]]=x[2];rels[a.Id]=a.Target;}
  const sheets=[];for(const m of wbx.matchAll(/<sheet\b([^>]*?)\/?>/g)){const a={};for(const x of m[1].matchAll(/([\w:]+)="([^"]*)"/g))a[x[1]]=x[2];let t=(rels[a['r:id']]||'').replace(/^\//,'');if(!t.startsWith('xl/'))t='xl/'+t;sheets.push({name:xlUnesc(a.name||''),path:t});}
  return {z,ss,sheets,wbx,xml:{},dirty:new Set()};
}
async function xlSheet(bk,name){const s=bk.sheets.find(x=>x.name===name);if(!s)return null;if(bk.xml[s.path]==null){const f=bk.z.file(s.path);bk.xml[s.path]=f?await f.async('string'):'';}return s;}
function xlCells(bk,xml){
  const out=new Map();
  for(const m of xml.matchAll(/<c r="([A-Z]+)(\d+)"([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)){
    const [,col,row,attr,inner]=m;const t=(/\bt="(\w+)"/.exec(attr)||[])[1];const s=(/\bs="(\d+)"/.exec(attr)||[])[1];let v=null,f=null;
    if(inner){const vv=/<v>([\s\S]*?)<\/v>/.exec(inner);if(vv)v=xlUnesc(vv[1]);if(/<f[\s>\/]/.test(inner))f=1;
      if(t==='s'&&v!=null)v=bk.ss[+v]??'';else if(t==='inlineStr')v=xlUnesc([...inner.matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)].map(x=>x[1]).join(''));}
    out.set(col+row,{col,row:+row,v,f,s,t});}
  return out;
}
// write one cell (never over a formula). val: string | number | null.  opt.s = style id to use
function xlSetCell(xml,ref,val,opt){
  opt=opt||{};const [,col,row]=/^([A-Z]+)(\d+)$/.exec(ref);
  const mk=a=>{a=(a||'').replace(/\s*\bt="\w+"/,'');if(opt.s!=null)a=/\bs="/.test(a)?a.replace(/\bs="\d+"/,'s="'+opt.s+'"'):a+' s="'+opt.s+'"';
    if(val==null||val==='')return `<c r="${ref}"${a}/>`;if(typeof val==='number')return `<c r="${ref}"${a}><v>${val}</v></c>`;
    return `<c r="${ref}"${a} t="inlineStr"><is><t xml:space="preserve">${xlEsc(val)}</t></is></c>`;};
  const m=new RegExp('<c r="'+ref+'"([^>]*?)(?:\\/>|>([\\s\\S]*?)<\\/c>)').exec(xml);
  if(m){if(m[2]&&/<f[\s>\/]/.test(m[2]))return xml;return xml.slice(0,m.index)+mk(m[1])+xml.slice(m.index+m[0].length);}
  const rm=new RegExp('<row r="'+row+'"([^>]*?)(\\/>|>([\\s\\S]*?)<\\/row>)').exec(xml);const cell=mk(opt.s0!=null?' s="'+opt.s0+'"':'');
  if(!rm){const re=/<row r="(\d+)"/g;let at=-1,mm;while((mm=re.exec(xml))){if(+mm[1]>+row){at=mm.index;break;}}
    const nr=`<row r="${row}">${cell}</row>`;if(at<0){const e=xml.indexOf('</sheetData>');return e<0?xml:xml.slice(0,e)+nr+xml.slice(e);}return xml.slice(0,at)+nr+xml.slice(at);}
  if(rm[2]==='/>')return xml.slice(0,rm.index)+`<row r="${row}"${rm[1]}>${cell}</row>`+xml.slice(rm.index+rm[0].length);
  const inner=rm[3];const cn=xlColNum(col);let pos=inner.length;for(const cm of inner.matchAll(/<c r="([A-Z]+)\d+"/g)){if(xlColNum(cm[1])>cn){pos=cm.index;break;}}
  return xml.slice(0,rm.index)+`<row r="${row}"${rm[1]}>${inner.slice(0,pos)+cell+inner.slice(pos)}</row>`+xml.slice(rm.index+rm[0].length);
}
// keep a formula, store its value so the file shows correct numbers even before Excel recalculates
function xlSetCached(xml,ref,val){
  const m=new RegExp('<c r="'+ref+'"([^>]*?)>([\\s\\S]*?)<\\/c>').exec(xml);if(!m||!/<f[\s>\/]/.test(m[2]))return xml;
  let a=m[1].replace(/\s*\bt="\w+"/,'');const f=(/<f[\s\S]*?(?:<\/f>|\/>)/.exec(m[2])||[''])[0];
  const v=typeof val==='number'?`<v>${val}</v>`:val==null||val===''?'':`<v>${xlEsc(val)}</v>`;if(typeof val==='string'&&val!=='')a+=' t="str"';
  return xml.slice(0,m.index)+`<c r="${ref}"${a}>${f}${v}</c>`+xml.slice(m.index+m[0].length);
}
async function xlSave(bk){
  for(const p of bk.dirty)bk.z.file(p,bk.xml[p]);
  let w=bk.wbx;if(/<calcPr\b/.test(w))w=w.replace(/<calcPr\b([^>]*?)(\/?)>/,(m,a,c)=>'<calcPr'+a.replace(/\s*fullCalcOnLoad="\w+"/,'')+' fullCalcOnLoad="1"'+c+'>');
  else w=w.replace(/(<extLst>|<\/workbook>)/,'<calcPr fullCalcOnLoad="1"/>$1');
  bk.z.file('xl/workbook.xml',w);
  return await bk.z.generateAsync({type:'blob',compression:'DEFLATE',mimeType:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
}
function xlDownload(blob,name){const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;document.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove();},4000);}
function anxD(d){if(!d)return '';const x=new Date(String(d).slice(0,10)+'T00:00:00');return isNaN(x)?String(d):x.toLocaleDateString('en-GB',{day:'2-digit',month:'short',year:'numeric'});}
function anxNorm(s){return String(s||'').toLowerCase().replace(/&amp;/g,'&').replace(/[^a-z0-9%&]+/g,' ').trim();}

// ── the four annexures that come from Excel
const ANX={
  training:{n:1,title:'PPA ICOD Training Status',short:'Training',sec:'hr_training',
    sheetRe:/^Q2 Appendix/i,key:'topic',
    fields:[['no',/^(sr )?no$/,'Sr.'],['disc',/^discipline$/,'Discipline'],['phase',/^phase$/,'Phase'],['type',/^training type$/,'Type'],['topic',/^training topic$/,'Training topic'],['days',/^day/,'Days'],['part',/^participants?$/,'Participants'],
      ['start',/^start/,'Start','date'],['finish',/^finish/,'Finish','date'],['status',/^status$/,'Status','choice'],['prog',/^progress/,'Progress','pct'],['done',/^completion date$/,'Completed on','date'],['notes',/^notes?$/,'Notes','text'],['owner',/^owner$/,'Owner','text'],['flag',/^schedule flag$/,'Flag']],
    edit:['start','finish','status','prog','done','notes','owner'],choices:['Pending','In Progress','Completed','TBD','Cancelled'],
    show:['no','disc','phase','topic','days','start','finish','status','prog','done','notes'],
    stat:r=>/^complet/i.test(r.v.status)?'ok':/progress/i.test(r.v.status)?'on':/cancel/i.test(r.v.status)?'x':'pend'},
  sop:{n:2,title:'Operations SOPs Status',short:'SOPs',sec:'doc_sop',
    sheetRe:/(SOP|HSSE) Register/i,key:'title',
    fields:[['no',/^no$/,'No.'],['pkg',/^package$/,'Package'],['cat',/^category$/,'Category'],['title',/(sop title|procedure)$/,'Title'],['status',/^status$/,'Status','choice'],['ver',/^verification$/,'Verification','text'],['phase',/phase$/,'Phase'],['rem',/^remarks?$/,'Remarks','text']],
    edit:['status','ver','rem'],choices:['COMPLETE','ONGOING'],show:['no','pkg','cat','title','status','ver','rem'],
    stat:r=>/^complete/i.test(r.v.status)?'ok':'on'},
  wi:{n:3,title:'Maintenance WIs Status',short:'WIs',sec:'doc_wi',
    sheetRe:/^(I&C|Mechanical|Electrical)$/i,key:'title',
    fields:[['id',/^id$/,'ID'],['type',/^document type$/,'Type'],['title',/^procedure/,'Procedure / Work instruction'],['status',/^status$/,'Status','choice'],['phase',/^phase$/,'Phase','choice'],['due',/^due date$/,'Due','date'],['ver',/^verification$/,'Verification','text'],['rev',/^revision$/,'Rev.','text'],['rem',/^remarks?$/,'Remarks','text']],
    edit:['status','phase','due','ver','rev','rem'],choices:['Pending','Done','Approved'],phaseChoices:['ICOD','PCOD'],show:['id','type','title','status','phase','due','ver','rev','rem'],
    stat:r=>/^approved/i.test(r.v.status)?'ok':/^done/i.test(r.v.status)?'ok':'pend'},
  pm:{n:5,title:'PM Plans Running Systems',short:'PM plans',sec:'mt_pm',
    sheetRe:/^\d+\s+\S/,key:'task',
    fields:[['pm',/^pm no/,'PM No.'],['equip',/^(equipment type|sub system)$/,'Equipment'],['task',/^task description$/,'Task'],['disc',/^discipline$/,'Discipline'],['meter',/^meter interval/,'Meter (h)'],['time',/^time interval$/,'Interval'],['ql',/^qual/,'Qual.'],['applies',/^(applies to|applicability)/,'Applies to'],['units',/^no of units$/,'Units']],
    edit:[],show:['pm','equip','task','disc','meter','time'],stat:()=>'',titleRow:true},
};
const ANX_GEN={punch:{n:4,title:'Punch List Register',short:'Punch List'},cr:{n:6,title:'Clarification Cases',short:'CR Cases'}};
let anxData={},anxView=null,anxFilter={sh:'',st:'',q:''},anxDirty=new Set(),anxBusy=false;
function anxDetect(bk){const names=bk.sheets.map(s=>s.name);for(const [k,d] of Object.entries(ANX)){const hit=names.filter(n=>d.sheetRe.test(n));if(k==='pm'?hit.length>=2:hit.length)return k;}return null;}
async function anxParse(bk,kind){
  const d=ANX[kind];const rows=[],sheets=[];
  for(const sh of bk.sheets.filter(s=>d.sheetRe.test(s.name))){
    await xlSheet(bk,sh.name);const cells=xlCells(bk,bk.xml[sh.path]);
    let hdr=0,map={};
    for(let r=1;r<=12&&!hdr;r++){const m={};for(const [ref,c] of cells){if(c.row!==r||c.v==null)continue;const lab=anxNorm(c.v);const fd=d.fields.find(f=>f[1].test(lab)&&!Object.values(m).includes(f[0]));if(fd&&!m[c.col])m[c.col]=fd[0];}
      if(Object.values(m).includes(d.key)&&Object.keys(m).length>=4){hdr=r;map=m;}}
    if(!hdr)continue;
    const title=d.titleRow?String((cells.get('A1')||{}).v||sh.name).replace(/\s*[–-]\s*Preventive Maintenance Plan\s*$/i,''):sh.name;
    sheets.push({name:sh.name,title,cols:map});
    const keyCol=Object.keys(map).find(c=>map[c]===d.key);const maxR=Math.max(0,...[...cells.values()].map(c=>c.row));
    for(let r=hdr+1;r<=maxR;r++){const kc=cells.get(keyCol+r);if(!kc||kc.v==null||String(kc.v).trim()==='')continue;
      const v={};for(const [col,f] of Object.entries(map)){const c=cells.get(col+r);let x=c?c.v:null;const ft=(d.fields.find(z=>z[0]===f)||[])[3];
        if(ft==='date')x=xlSerialToIso(x)||(x==null?'':String(x));else if(ft==='pct')x=x==null||x===''?'':Math.round(+x*100);else x=x==null?'':String(x).trim();v[f]=x;}
      rows.push({sh:sh.name,r,v});}
  }
  return {rows,sheets};
}
function anxCounts(kind,rows){
  const d=ANX[kind];const c={total:rows.length,ok:0,on:0,pend:0,x:0};rows.forEach(r=>{const s=d.stat(r);if(s)c[s]=(c[s]||0)+1;});return c;
}
async function anxLoad(){
  try{const rows=await sbFetch('qas2_mr_annex?select=*')||[];anxData={};rows.forEach(r=>anxData[r.kind]=r);return true;}
  catch(e){anxData={};anxData._err=/qas2_mr_annex|404|PGRST/.test(e.message)?'setup':e.message;return false;}
}
// ── report summaries built from the annexures (merged into the month's report data)
function anxSummaries(kind,rows,cur){
  const d=ANX[kind];const old=Array.isArray(cur)?cur:null;const n=x=>String(x);
  if(kind==='wi'){
    const base=old&&old.length?old.map(x=>({...x})):[{item:'Mechanical'},{item:'Electrical'},{item:'I&C'}];
    base.forEach(row=>{const rs=rows.filter(r=>anxNorm(r.sh)===anxNorm(row.item));if(!rs.length)return;
      const ap=rs.filter(r=>/^approved/i.test(r.v.status)).length,dn=rs.filter(r=>/^done/i.test(r.v.status)).length;row.prog=n(rs.length-ap-dn);row.prep=n(dn+ap);row.appr=n(ap);row.total=n(rs.length);});
    return base;}
  if(kind==='sop'){
    const base=old&&old.length?old.map(x=>({...x})):['Operations','HSEQ','Security Procedure','Chemical / Laboratory'].map(x=>({item:x}));
    const put=(item,rs)=>{const row=base.find(b=>anxNorm(b.item)===anxNorm(item));if(!row||!rs.length)return;const ok=rs.filter(r=>/^complete/i.test(r.v.status)).length;row.prog=n(rs.length-ok);row.prep=n(ok);row.total=n(rs.length);if(!row.appr)row.appr='0';};
    put('Operations',rows.filter(r=>/SOP Register/i.test(r.sh)));put('HSEQ',rows.filter(r=>/HSSE/i.test(r.sh)));
    return base;}
  if(kind==='training'){
    const fmt=s=>{const m=/^(\d{4})-(\d\d)-(\d\d)$/.exec(s||'');return m?(+m[3])+'/'+(+m[2])+'/'+m[1]:(s||'');};
    const rs=rows.filter(r=>!r.v.phase||/icod/i.test(r.v.phase));
    return rs.map(r=>({name:r.v.topic+(r.v.disc&&!/^(gt&st)$/i.test(r.v.disc)?' ('+r.v.disc+')':''),start:fmt(r.v.start),finish:fmt(r.v.finish),dur:r.v.days?r.v.days+(+r.v.days===1?' Day':' Days'):'',
      status:/^complet/i.test(r.v.status)?'Complete':/cancel/i.test(r.v.status)?('Cancelled'+(r.v.notes?' – '+r.v.notes:'')):(r.v.status||'')}));}
  if(kind==='pm'){
    const meta=(anxData.pm&&anxData.pm.meta&&anxData.pm.meta.sheets)||[];
    return meta.map(sh=>{const rs=rows.filter(r=>r.sh===sh.name);const eq=[...new Set(rs.map(r=>r.v.equip).filter(Boolean))];
      const prev=(old||[]).find(o=>anxNorm(o.sys)===anxNorm(sh.title)||anxNorm(sh.title).includes(anxNorm(o.sys))||anxNorm(o.sys).includes(anxNorm(sh.title).split(' (')[0]));
      return {sys:sh.title,scope:(eq.slice(0,6).join(', ')+(eq.length>6?' …':''))+' — '+rs.length+' tasks',done:prev&&prev.done||'-',pend:prev&&prev.pend||''};});}
  return cur;
}
async function anxApplyToReport(kinds,month){
  month=month||mrMonth;const changed=[];
  try{const cur=(await sbFetch('qas2_mr_monthly?month=eq.'+month+'&select=*')||[])[0];const data=Object.assign({},cur&&cur.data||{});
    kinds.forEach(k=>{const a=anxData[k];if(!a||!ANX[k])return;const sec=ANX[k].sec;const v=anxSummaries(k,a.rows||[],data[sec]);if(v&&JSON.stringify(v)!==JSON.stringify(data[sec])){data[sec]=v;changed.push(MR_BY[sec].no);}});
    if(changed.length){await sbUpsert('qas2_mr_monthly',[{month,data,updated_by:currentUser?.name||'',updated_at:new Date().toISOString()}],'month');if(month===mrMonth&&mrRow)mrRow.data=data;}
  }catch(e){showToast('Could not update the report tables: '+e.message,'error');}
  return changed;
}
// ── upload
function anxPick(kind){const i=document.createElement('input');i.type='file';i.accept='.xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';i.onchange=()=>{if(i.files[0])anxUpload(i.files[0],kind);};i.click();}
async function anxUpload(file,expect){
  if(!mrCanEdit()){showToast('Only supervisors and admins can upload annexures.','error');return;}
  if(anxBusy)return;anxBusy=true;showToast('Reading '+file.name+' …');
  try{
    if(!/\.xlsx$/i.test(file.name))throw new Error('Please choose an Excel file (.xlsx).');
    const buf=await file.arrayBuffer();const bk=await xlOpen(buf);const kind=anxDetect(bk);
    if(!kind&&await crxRead(buf).then(r=>r&&r.rows.length).catch(()=>0)){anxBusy=false;return anxImportCR(file);}
    if(!kind)throw new Error('This file does not look like one of the annexures (Training, SOPs, WIs or PM plans).');
    if(expect&&expect!==kind&&!confirm(`This file looks like Annexure-${ANX[kind].n} (${ANX[kind].title}), not Annexure-${ANX[expect].n}. Upload it as Annexure-${ANX[kind].n}?`)){anxBusy=false;return;}
    const {rows,sheets}=await anxParse(bk,kind);if(!rows.length)throw new Error('No rows were found in this file.');
    const prev=anxData[kind];
    if(prev&&prev.rows&&prev.rows.length&&!confirm(`Replace Annexure-${ANX[kind].n} with “${file.name}”?\n\n${rows.length} items will be loaded from the file. The previous file stays in the history.`)){anxBusy=false;return;}
    let ref;try{ref=await sbUploadBlob(FILES_BUCKET,'annex/'+kind+'/'+sbNewName('')+'/'+sbSafeName(file.name),new Blob([buf],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}));}
    catch(e){if(buf.byteLength>4e6)throw e;ref=await new Promise(res=>{const fr=new FileReader();fr.onload=()=>res(fr.result);fr.readAsDataURL(file);});}
    const now=new Date().toISOString(),who=currentUser?.name||'';
    const row={kind,file_name:file.name,file_ref:ref,rows,meta:{sheets,counts:anxCounts(kind,rows)},uploaded_by:who,uploaded_at:now,updated_by:who,updated_at:now};
    await sbUpsert('qas2_mr_annex',[row],'kind');anxData[kind]=row;
    try{await sbFetch('qas2_mr_annex_files','POST',{kind,file_name:file.name,file_ref:ref,rows_count:rows.length,uploaded_by:who});}catch(e){}
    const ch=await anxApplyToReport([kind]);
    showToast(`Annexure-${ANX[kind].n} loaded: ${rows.length} items`+(ch.length?' · report table '+ch.join(', ')+' updated':''));
    anxView=null;mrRenderAnnex();
  }catch(e){showToast(e.message,'error');}
  anxBusy=false;
}
// ── download (the uploaded file with the site's changes written into it)
function anxFileName(base,ext){const lab=mrMonthLabel(mrMonth);return String(base).replace(/\.xlsx$/i,'').replace(/^[0-9a-f]{6,}-/i,'').replace(/(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*[ _-]+\d{4}/i,lab).replace(/_/g,' ')+(ext||'.xlsx');}
async function anxDownload(kind){
  const a=anxData[kind];if(!a||!a.file_ref){showToast('Upload the Excel file first.','error');return;}
  showToast('Preparing the Excel file …');
  try{
    const url=isSbRef(a.file_ref)?await sbFileUrl(a.file_ref):a.file_ref;const r=await fetch(url);if(!r.ok)throw new Error('Could not open the stored file ('+r.status+')');
    const bk=await xlOpen(await r.arrayBuffer());const d=ANX[kind];let n=0;
    for(const sh of (a.meta&&a.meta.sheets)||[]){
      const s=await xlSheet(bk,sh.name);if(!s)continue;let xml=bk.xml[s.path];const cells=xlCells(bk,xml);
      const colOf={};Object.entries(sh.cols).forEach(([c,f])=>colOf[f]=c);
      const styleBy={};d.edit.forEach(f=>{const col=colOf[f];if(!col)return;styleBy[f]={};for(const c of cells.values())if(c.col===col&&c.v!=null&&c.s!=null&&styleBy[f][String(c.v).toUpperCase()]==null)styleBy[f][String(c.v).toUpperCase()]=c.s;});
      for(const row of (a.rows||[]).filter(x=>x.sh===sh.name)){
        for(const f of d.edit){const col=colOf[f];if(!col)continue;const ref=col+row.r;const c=cells.get(ref);if(c&&c.f)continue;
          const ft=(d.fields.find(z=>z[0]===f)||[])[3];let nv=row.v[f]??'';let ov=c?c.v:null;
          if(ft==='date'){const ser=xlIsoToSerial(nv);if(ser!=null){if(ov!=null&&+ov===ser)continue;xml=xlSetCell(xml,ref,ser);n++;continue;}if(xlSerialToIso(ov)===nv||String(ov??'')===String(nv))continue;}
          else if(ft==='pct'){const p=nv===''?null:Math.round(+nv)/100;if((ov==null||ov==='')&&p==null)continue;if(ov!=null&&ov!==''&&p!=null&&Math.abs(+ov-p)<1e-9)continue;xml=xlSetCell(xml,ref,p);n++;continue;}
          else if(String(ov??'').trim()===String(nv).trim())continue;
          const sty=styleBy[f]&&styleBy[f][String(nv).toUpperCase()];xml=xlSetCell(xml,ref,nv===''?null:nv,sty!=null&&ft==='choice'?{s:sty}:{});n++;}
      }
      bk.xml[s.path]=xml;bk.dirty.add(s.path);
    }
    if(kind==='sop')await anxSopTexts(bk,a.rows||[]);
    xlDownload(await xlSave(bk),anxFileName(a.file_name));showToast(n?`Excel ready — ${n} change(s) from the site written into the file`:'Excel ready');
  }catch(e){showToast('Could not build the Excel file: '+e.message,'error');}
}
// the SOP workbook keeps a few totals as plain text — refresh them
async function anxSopTexts(bk,rows){
  const cnt=re=>{const rs=rows.filter(r=>re.test(r.sh));const c=rs.filter(r=>/^complete/i.test(r.v.status)).length;return {t:rs.length,c,o:rs.length-c,v:rs.filter(r=>/visible/i.test(r.v.ver)).length};};
  const I=cnt(/^ICOD/i),P=cnt(/^PCOD/i),H=cnt(/HSSE/i);
  for(const [name,k] of [['ICOD SOP Register',I],['PCOD SOP Register',P],['Safety HSSE Register',H]]){const s=await xlSheet(bk,name);if(!s)continue;let x=bk.xml[s.path];const c=xlCells(bk,x).get('A4');
    if(c&&!c.f&&/^Total:/i.test(String(c.v||''))){x=xlSetCell(x,'A4',`Total: ${k.t}     Complete: ${k.c}     Ongoing: ${k.o}      Completion: ${(k.t?k.c*100/k.t:0).toFixed(1)}%`);bk.xml[s.path]=x;bk.dirty.add(s.path);}}
  const s=await xlSheet(bk,'Dashboard');if(!s)return;let x=bk.xml[s.path];const c=xlCells(bk,x);
  const put=(ref,re,val)=>{const cc=c.get(ref);if(cc&&!cc.f&&re.test(String(cc.v||'')))x=xlSetCell(x,ref,val);};
  put('B9',/SOPs? complete/i,`${I.c} of ${I.t} SOPs complete & visible in SharePoint`);put('E9',/complete/i,`${P.c} complete · ${P.o} Ongoing`);put('G9',/visible/i,`${H.v} visible in SharePoint`);
  const p6=c.get('P6');if(p6&&!p6.f&&/^\d+$/.test(String(p6.v||'')))x=xlSetCell(x,'P6',P.o);
  bk.xml[s.path]=x;bk.dirty.add(s.path);
}
// ── Annexure-4 (Punch List) and Annexure-6 (CR cases) generated from the site
function anxB64(b){const s=atob(b);const u=new Uint8Array(s.length);for(let i=0;i<s.length;i++)u[i]=s.charCodeAt(i);return u.buffer;}
async function anxFillRegister(bk,sheet,rows,opts){
  const s=await xlSheet(bk,sheet);let xml=bk.xml[s.path];const cells=xlCells(bk,xml);
  const ncol=Math.max(...[...cells.values()].filter(c=>c.row===5).map(c=>xlColNum(c.col)));const last=xlColName(ncol);
  const sty=r=>Object.fromEntries([...cells.values()].filter(c=>c.row===r).map(c=>[c.col,c.s]));const st6=sty(6),st7=sty(7);
  const bySt={};(opts.styleCols||[]).forEach(col=>{bySt[col]={};[6,7,8].forEach(r=>{const c=cells.get(col+r);if(c&&c.v!=null)bySt[col][String(c.v).toUpperCase()]=c.s;});});
  const rowRe=/<row r="(\d+)"[^>]*?(?:\/>|>[\s\S]*?<\/row>)/g;xml=xml.replace(rowRe,(m,r)=>+r>=6?'':m);
  const out=rows.map((vals,i)=>{const r=6+i,base=i%2===0?st6:st7;return `<row r="${r}" ht="21" customHeight="1">`+vals.map((v,j)=>{const col=xlColName(j+1);let s=base[col];if(bySt[col]&&v!=null&&bySt[col][String(v).toUpperCase()]!=null)s=bySt[col][String(v).toUpperCase()];
      const a=s!=null?` s="${s}"`:'';if(v==null||v==='')return `<c r="${col}${r}"${a}/>`;if(typeof v==='number')return `<c r="${col}${r}"${a}><v>${v}</v></c>`;return `<c r="${col}${r}"${a} t="inlineStr"><is><t xml:space="preserve">${xlEsc(v)}</t></is></c>`;}).join('')+'</row>';}).join('');
  xml=xml.replace('</sheetData>',out+'</sheetData>');const end=5+Math.max(1,rows.length);
  xml=xml.replace(/<dimension ref="[^"]*"\/>/,`<dimension ref="A1:${last}${end}"/>`).replace(/<autoFilter ref="[^"]*"/,`<autoFilter ref="A5:${last}${end}"`);
  if(opts.summary)xml=xlSetCell(xml,'A4',opts.summary);if(opts.sub)xml=xlSetCell(xml,'A2',opts.sub);
  bk.xml[s.path]=xml;bk.dirty.add(s.path);
}
function anxDays(a,b){const x=xlIsoToSerial(String(a||'').slice(0,10)),y=xlIsoToSerial(String(b||'').slice(0,10));return x!=null&&y!=null?Math.max(0,Math.round(y-x)):null;}
async function anxGenPunch(){
  showToast('Preparing the Punch List Excel …');
  try{
    const T=(typeof allTickets!=='undefined'&&allTickets&&allTickets.length?allTickets:null)||await sbFetch('qas2_tickets?select=id,no,date,priority,system_name,category,kks,description,status,date_closed&order=no.asc')||[];
    const today=new Date().toISOString().slice(0,10);const list=[...T].sort((a,b)=>String(a.no||'').localeCompare(String(b.no||'')));
    const P=x=>String(x.priority||'').trim().charAt(0).toUpperCase();const ST=x=>String(x.status||'').toUpperCase()==='CLOSED'?'CLOSED':'OPEN';
    const rows=list.map((t,i)=>[i+1,t.no||'',xlIsoToSerial(String(t.date||'').slice(0,10)),P(t)||'',t.system_name||'',t.category||'',t.kks||'',t.description||'',ST(t),ST(t)==='CLOSED'?xlIsoToSerial(String(t.date_closed||'').slice(0,10)):null,anxDays(t.date,ST(t)==='CLOSED'?(t.date_closed||today):today)]);
    const bk=await xlOpen(anxB64(ANX_TPL_PUNCH));const open=rows.filter(r=>r[8]==='OPEN').length,closed=rows.length-open;
    await anxFillRegister(bk,'Punch Register',rows,{styleCols:['D','I'],summary:`Total: ${rows.length}     Open: ${open}     Closed: ${closed}     Closure: ${(rows.length?closed*100/rows.length:0).toFixed(1)}%`,sub:`Qassim 2 CCGT IPP · WWMC Operations · ${mrMonthLabel(mrMonth,true)} · generated ${anxD(today)}`});
    const s=await xlSheet(bk,'Dashboard');let x=bk.xml[s.path];
    x=xlSetCached(x,'B6',rows.length);x=xlSetCached(x,'C6',open);x=xlSetCached(x,'D6',closed);x=xlSetCached(x,'E6',rows.length?closed/rows.length:0);x=xlSetCached(x,'C17',open);x=xlSetCached(x,'C18',closed);
    ['A','B','C'].forEach((p,i)=>{const r=11+i;const o=rows.filter(z=>z[3]===p&&z[8]==='OPEN').length,c=rows.filter(z=>z[3]===p&&z[8]==='CLOSED').length;x=xlSetCached(x,'C'+r,o);x=xlSetCached(x,'D'+r,c);x=xlSetCached(x,'E'+r,o+c);});
    const sys={};rows.forEach(z=>{const k=z[4]||'(no system)';sys[k]=sys[k]||{o:0,c:0};z[8]==='OPEN'?sys[k].o++:sys[k].c++;});
    const top=Object.entries(sys).sort((a,b)=>b[1].o-a[1].o||b[1].c-a[1].c).slice(0,15);
    for(let i=0;i<15;i++){const r=11+i,t=top[i];x=xlSetCell(x,'G'+r,t?t[0]:null);x=xlSetCached(x,'H'+r,t?t[1].o:'');x=xlSetCached(x,'I'+r,t?t[1].c:'');x=xlSetCached(x,'J'+r,t?t[1].o+t[1].c:'');}
    bk.xml[s.path]=x;bk.dirty.add(s.path);
    xlDownload(await xlSave(bk),`Annexure-4 Q2 - Punch List Register ${mrMonthLabel(mrMonth)}.xlsx`);showToast('Punch List Excel ready — '+rows.length+' points');
  }catch(e){showToast('Could not build the Excel file: '+e.message,'error');}
}
async function anxGenCR(){
  showToast('Preparing the CR cases Excel …');
  try{
    const C=(mrCR&&mrCR.length?mrCR:await sbFetch('qas2_mr_cr_cases?select=*&order=cr_no.asc'))||[];const today=new Date().toISOString().slice(0,10);
    const list=C.filter(c=>c.status!=='Removed').sort((a,b)=>String(a.issue_date||'').localeCompare(String(b.issue_date||''))||String(a.cr_no).localeCompare(String(b.cr_no)));
    const ST=c=>String(c.status||'Issued').toUpperCase();
    const rows=list.map((c,i)=>[i+1,c.cr_no||'',xlIsoToSerial(String(c.issue_date||'').slice(0,10)),c.subject||'',ST(c),c.action||'',ST(c)==='CLOSED'?xlIsoToSerial(String(c.closed_date||'').slice(0,10)):null,c.issue_date?anxDays(c.issue_date,ST(c)==='CLOSED'?(c.closed_date||today):today):null,c.notes||'']);
    const bk=await xlOpen(anxB64(ANX_TPL_CR));const closed=rows.filter(r=>r[4]==='CLOSED').length,rev=rows.filter(r=>r[4]==='UNDER REVIEW').length,iss=rows.filter(r=>r[4]==='ISSUED').length;
    await anxFillRegister(bk,'CR Register',rows,{styleCols:['E'],summary:`Total: ${rows.length}     Open: ${rows.length-closed}     Under review: ${rev}     Closed: ${closed}`,sub:`Qassim 2 CCGT IPP · WWMC Operations · ${mrMonthLabel(mrMonth,true)} · generated ${anxD(today)}`});
    const s=await xlSheet(bk,'Dashboard');let x=bk.xml[s.path];
    x=xlSetCached(x,'B6',rows.length);x=xlSetCached(x,'C6',rows.length-closed);x=xlSetCached(x,'D6',rev);x=xlSetCached(x,'E6',closed);x=xlSetCached(x,'H7',iss);x=xlSetCached(x,'H8',rev);x=xlSetCached(x,'H9',closed);
    bk.xml[s.path]=x;bk.dirty.add(s.path);
    xlDownload(await xlSave(bk),`Annexure-6 Q2 - Clarification Cases ${mrMonthLabel(mrMonth)}.xlsx`);showToast('CR cases Excel ready — '+rows.length+' cases');
  }catch(e){showToast('Could not build the Excel file: '+e.message,'error');}
}
// ── Annexure-6: update the CR cases from an Excel file (matched by CR No.)
const CRX_F=[['cr_no',/^(cr|clarifications?|requests?|rfc|rfi)(\s*requests?)?\s*(no|number|ref|reference|id)\b|^cr$|^ref(erence)?\s*no/],['issue_date',/^(issue|issued|raised|raising|submission|submitted)\s*(date|data|on)?$|^date\s*(of\s*)?(issue|issued|raised)|^date$/],
  ['subject',/related system|subject|desc|discr|discription|title|^system|document/],['status',/^(cr\s*)?status\b/],['closed_date',/clos(ed|ure|ing)\s*(date|on)?|date\s*(of\s*)?clos/],['action',/^action|response|reply|^next step/],['notes',/^(notes?|remarks?|comments?)$/]];
let crxPlan=null,crxFile=null;
function crxDate(v){if(v==null||v==='')return null;const s=String(v).trim();if(/^\d{4,5}(\.\d+)?$/.test(s))return xlSerialToIso(s)||null;let m;
  if((m=s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/)))return m[1]+'-'+m[2].padStart(2,'0')+'-'+m[3].padStart(2,'0');
  if((m=s.match(/^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{4})/)))return m[3]+'-'+m[2].padStart(2,'0')+'-'+m[1].padStart(2,'0');
  const d=new Date(s);return isNaN(d)?null:new Date(d.getTime()-d.getTimezoneOffset()*6e4).toISOString().slice(0,10);}
function crxStatus(v){const s=String(v||'').toLowerCase();if(!s.trim())return null;if(/clos|done|complete|resolved|answered/.test(s))return 'Closed';if(/review|discussion|progress|pending|ongoing|evaluat/.test(s))return 'Under review';if(/remov|cancel|withdraw|void/.test(s))return 'Removed';return 'Issued';}
const crxKey=s=>String(s||'').toUpperCase().replace(/\s+/g,'');
async function crxRead(buf,want){
  const bk=await xlOpen(buf);const pri=n=>/^(qs2|q2)\b|qassim/i.test(n)?3:/cr|register|case/i.test(n)?2:/both|boht|all/i.test(n)?1:0;const found=[];
  for(const sh of [...bk.sheets].sort((a,b)=>pri(b.name)-pri(a.name))){
    await xlSheet(bk,sh.name);const cells=xlCells(bk,bk.xml[sh.path]);let hdr=0,map={};
    for(let r=1;r<=20&&!hdr;r++){const m={};for(const c of cells.values()){if(c.row!==r||c.v==null)continue;const lab=anxNorm(c.v);const f=CRX_F.find(z=>z[1].test(lab)&&!Object.values(m).includes(z[0]));if(f&&!m[c.col])m[c.col]=f[0];}
      if(Object.values(m).includes('cr_no')&&Object.keys(m).length>=3){hdr=r;map=m;}}
    if(!hdr)continue;const maxR=Math.max(0,...[...cells.values()].map(c=>c.row));const rows=[];const keyCol=Object.keys(map).find(c=>map[c]==='cr_no');
    for(let r=hdr+1;r<=maxR;r++){const k=cells.get(keyCol+r);const no=k&&k.v!=null?String(k.v).trim():'';if(!no||!/[a-z]/i.test(no)&&!/\d{3}/.test(no))continue;
      const o={cr_no:no};for(const [col,f] of Object.entries(map)){if(f==='cr_no')continue;const c=cells.get(col+r);let v=c&&c.v!=null?String(c.v).trim():'';
        if(f==='issue_date'||f==='closed_date')v=crxDate(v);
        else if(f==='status'&&v.length>24){if(!Object.values(map).includes('action'))o.action=v;v=/\b(clos(ed|ure)|resolved|answered|done|completed)\b/i.test(v)?'Closed':null;}
        else if(f==='status')v=crxStatus(v);if(v!=null&&v!=='')o[f]=v;}
      rows.push(o);}
    if(rows.length)found.push({sheet:sh.name,cols:Object.values(map),rows});}
  if(!found.length)return null;
  // which sheets to take: the user's choice, else the last choice, else this plant + "both plants" (not the other plant)
  let sel=Array.isArray(want)?want:null;if(!sel){try{const m=JSON.parse(localStorage.getItem('qas2_crx_sheets')||'null');if(m)sel=found.map(f=>f.sheet).filter(n=>m.includes(n));}catch(e){}}
  if(!sel||!sel.length)sel=found.filter(f=>!/ta2|taiba|t2\b/i.test(f.sheet)).map(f=>f.sheet);if(!sel.length)sel=[found[0].sheet];
  const rows=[],seen=new Set();found.filter(f=>sel.includes(f.sheet)).forEach(f=>f.rows.forEach(o=>{const k=crxKey(o.cr_no);if(!seen.has(k)){seen.add(k);rows.push({...o});}}));
  return {sheet:sel.join(' + '),sel,all:found.map(f=>({n:f.sheet,c:f.rows.length})),cols:[...new Set(found.flatMap(f=>f.cols))],rows};}
async function anxImportCR(file,want){if(Array.isArray(want)){try{localStorage.setItem('qas2_crx_sheets',JSON.stringify(want));}catch(e){}}
  if(!mrCanEdit()){showToast('Only supervisors and admins can update the CR cases.','error');return;}
  if(!/\.xlsx$/i.test(file.name)){showToast('Please choose an Excel file (.xlsx).','error');return;}
  showToast('Reading '+file.name+' …');
  try{const buf=await file.arrayBuffer();const R=await crxRead(buf,want);crxFile=file;
    if(!R||!R.rows.length){const k=anxDetect(await xlOpen(buf));
      if(k){if(confirm(`This file is not a CR list — it looks like Annexure-${ANX[k].n} (${ANX[k].title}).\n\nUpload it as Annexure-${ANX[k].n}?`))return anxUpload(file,k);return;}
      throw new Error('No CR list was found in this file — it needs a "CR No" column.');}
    const db=await sbFetch('qas2_mr_cr_cases?select=*&order=cr_no.asc')||[];
    if(db.length){const has=new Set(Object.keys(db[0]));R.rows.forEach(o=>Object.keys(o).forEach(f=>{if(!has.has(f))delete o[f];}));}const byNo=new Map(db.map(c=>[crxKey(c.cr_no),c]));
    const add=[],upd=[],same=[],seen=new Set();
    for(const o of R.rows){const k=crxKey(o.cr_no);if(seen.has(k))continue;seen.add(k);const ex=byNo.get(k);
      if(o.status==='Closed'&&!o.closed_date&&!(ex&&ex.closed_date))o.closed_date=new Date().toISOString().slice(0,10);
      if(!ex){add.push({status:'Issued',...o});continue;}
      const ch={};for(const f of ['issue_date','subject','status','closed_date','action','notes']){if(!(f in o))continue;const a=String(ex[f]==null?'':ex[f]).slice(0,f.endsWith('date')?10:9999).trim(),b=String(o[f]).trim();if(a!==b)ch[f]=o[f];}
      if(ch.status&&ch.status!=='Closed'&&ex.closed_date&&!('closed_date' in o))ch.closed_date=null;
      Object.keys(ch).length?upd.push({ex,ch}):same.push(ex);}
    const notIn=db.filter(c=>c.status!=='Removed'&&!seen.has(crxKey(c.cr_no)));
    crxPlan={add,upd,file:file.name};
    const L={issue_date:'Issue date',subject:'Subject',status:'Status',closed_date:'Closed on',action:'Action',notes:'Notes'};const e=escapeHtml;const sh=v=>e(String(v==null||v===''?'—':v).slice(0,60));
    mrEl('mr-staff-title').textContent='Update CR cases from Excel';
    mrEl('mr-staff-form').innerHTML=`<div class="mr-note" style="margin-bottom:8px">📄 <b>${e(file.name)}</b> · ${R.rows.length} CR cases read.</div>${R.all.length>1?`<div class="crx-sh"><span>Take the cases from:</span>${R.all.map(x=>`<label><input type="checkbox" value="${e(x.n)}"${R.sel.includes(x.n)?' checked':''} onchange="const v=[...this.closest('.crx-sh').querySelectorAll('input:checked')].map(i=>i.value);if(!v.length){this.checked=true;return;}anxImportCR(crxFile,v)"> ${e(x.n)} <small>(${x.c})</small></label>`).join('')}</div>`:''}<div class="mr-note" style="margin-bottom:8px"> Cases are matched by <b>CR No</b>; empty cells in the file do not erase anything.</div>
      <div class="crx-k"><div><b>${add.length}</b><span>new</span></div><div><b>${upd.length}</b><span>updated</span></div><div><b>${same.length}</b><span>no change</span></div><div><b>${notIn.length}</b><span>not in the file (kept)</span></div></div>
      ${upd.length?`<div class="crx-h">Changes</div><div class="crx-l">${upd.map(({ex,ch})=>`<div><code>${e(ex.cr_no)}</code> ${Object.entries(ch).map(([f,v])=>`<span>${L[f]}: <s>${sh(ex[f]&&f.endsWith('date')?String(ex[f]).slice(0,10):ex[f])}</s> → <b>${sh(v)}</b></span>`).join('')}</div>`).join('')}</div>`:''}
      ${add.length?`<div class="crx-h">New cases</div><div class="crx-l">${add.map(o=>`<div><code>${e(o.cr_no)}</code> <span>${sh(o.subject)}</span> <span>· ${e(o.status)}</span></div>`).join('')}</div>`:''}
      ${!add.length&&!upd.length?'<div class="op-ok" style="margin-top:10px">✓ The site already matches this file — nothing to update.</div>':''}`;
    const btn=mrEl('mr-staff-save');btn.textContent=add.length||upd.length?`Apply ${add.length+upd.length} change${add.length+upd.length===1?'':'s'}`:'Close';
    btn.onclick=()=>add.length||upd.length?crxApply(btn):mrEl('mr-staff-bg').classList.remove('show');mrEl('mr-staff-bg').classList.add('show');
  }catch(e){showToast(e.message,'error');}}
async function crxApply(btn){const P=crxPlan;if(!P)return;btn.disabled=true;let n=0,bad=0;const tot=P.add.length+P.upd.length;
  for(const o of P.add){btn.textContent=`Saving ${++n} of ${tot}…`;try{await sbFetch('qas2_mr_cr_cases','POST',o);}catch(e){bad++;}}
  for(const {ex,ch} of P.upd){btn.textContent=`Saving ${++n} of ${tot}…`;try{await sbFetch('qas2_mr_cr_cases?id=eq.'+ex.id,'PATCH',ch);}catch(e){bad++;}}
  crxPlan=null;btn.disabled=false;btn.textContent='Save';mrEl('mr-staff-bg').classList.remove('show');
  showToast(bad?`${tot-bad} saved, ${bad} could not be saved`:`CR cases updated ✓ (${P.add.length} new, ${P.upd.length} updated)`,bad?'error':'success');
  try{mrCR=((await sbFetch('qas2_mr_cr_cases?select=*&order=cr_no.asc'))||[]).filter(c=>c.status!=='Removed');}catch(e){}mrRenderAnnex();}
// ── page: Monthly Report → ③ Registers → Annexures
async function mrRenderAnnex(){
  const body=mrEl('mr-anx');if(!body)return;
  if(!anxData||!Object.keys(anxData).length||anxData._stale){body.innerHTML='<div class="mr-note">Loading annexures…</div>';await anxLoad();}
  if(anxData._err==='setup'){body.innerHTML='<div class="mr-warn">The annexure tables are not set up yet — run <b>qas2_annex_setup.sql</b> in Supabase → SQL Editor, then refresh.</div>';return;}
  if(anxView){anxRenderRegister();return;}
  const ed=mrCanEdit();const nT=(typeof allTickets!=='undefined'&&allTickets)?allTickets.length:null;
  const card=(k,d)=>{const a=anxData[k];const c=a&&a.meta&&a.meta.counts;const st=a?`<div class="anx-file" title="${escapeHtml(a.file_name||'')}">📄 ${escapeHtml(a.file_name||'')}</div><div class="anx-when">Uploaded ${escapeHtml(formatDateTime(a.uploaded_at))} by ${escapeHtml(a.uploaded_by||'—')}${a.updated_at&&a.updated_at!==a.uploaded_at?` · edited ${escapeHtml(formatDateTime(a.updated_at))} by ${escapeHtml(a.updated_by||'')}`:''}</div>`:'<div class="anx-when">No file uploaded yet.</div>';
    const kp=c?(k==='pm'?`<div class="anx-k"><b>${(a.meta.sheets||[]).length}</b> systems · <b>${c.total}</b> PM tasks</div>`:`<div class="anx-k"><b>${c.total}</b> items · <span class="ok">${c.ok} done</span>${c.on?` · <span class="on">${c.on} in progress</span>`:''}${c.pend?` · <span class="pe">${c.pend} pending</span>`:''}${c.x?` · ${c.x} cancelled`:''}</div>`):'';
    return `<div class="anx-card"><div class="anx-h"><span class="anx-n">${d.n}</span><div><b>Annexure-${d.n}</b><small>${escapeHtml(d.title)}</small></div></div>${st}${kp}
      <div class="anx-b">${a?`<button class="btn sm" type="button" onclick="anxOpen('${k}')">${ed&&ANX[k].edit.length?'✎ View / edit':'View'}</button><button class="btn sm" type="button" onclick="anxDownload('${k}')">⬇ Excel</button>`:''}${ed?`<button class="btn sm ${a?'':'primary'}" type="button" onclick="anxPick('${k}')">⬆ ${a?'Replace':'Upload Excel'}</button>`:''}</div></div>`;};
  const gen=(k,d,info,fn)=>`<div class="anx-card anx-gen"><div class="anx-h"><span class="anx-n">${d.n}</span><div><b>Annexure-${d.n}</b><small>${escapeHtml(d.title)}</small></div></div><div class="anx-when">Built from the site's data — always up to date.</div><div class="anx-k">${info}</div><div class="anx-b"><button class="btn sm primary" type="button" onclick="${fn}()">⬇ Generate Excel</button>${k==='cr'&&ed?'<label class="btn sm" style="cursor:pointer" title="Upload an Excel list of CR cases — new cases are added and changed ones updated (matched by CR No)">⬆ Upload Excel<input type="file" accept=".xlsx" hidden onchange="const f=this.files[0];this.value=\'\';if(f)anxImportCR(f)"></label>':''}</div></div>`;
  body.innerHTML=`<div class="mr-help">Upload each annexure's Excel file once. The site reads it, fills the matching report tables (2.4, 3.2, 3.3.2, 3.3.4) and keeps the file. Update statuses here or upload a newer file — <b>⬇ Excel</b> gives you the same file with the site's changes written in (dashboards and charts recalculate when opened).</div>
    ${ed?`<div class="anx-drop" id="anx-drop" onclick="anxPick()"><b>⬆ Upload an annexure Excel</b><span>Drop the .xlsx here or click — the site recognises which annexure it is.</span></div>`:''}
    <div class="anx-grid">${Object.entries(ANX).filter(([k])=>k!=='pm').map(([k,d])=>card(k,d)).join('')}${gen('punch',ANX_GEN.punch,nT!=null?`<b>${nT}</b> punch points`:'Punch List register','anxGenPunch')}${card('pm',ANX.pm)}${gen('cr',ANX_GEN.cr,`<b>${(mrCR||[]).length}</b> CR cases · ${(mrCR||[]).filter(c=>c.status!=='Closed').length} open`,'anxGenCR')}</div>`;
  const dz=mrEl('anx-drop');if(dz){['dragenter','dragover'].forEach(ev=>dz.addEventListener(ev,e=>{e.preventDefault();dz.classList.add('on');}));['dragleave','drop'].forEach(ev=>dz.addEventListener(ev,e=>{e.preventDefault();dz.classList.remove('on');}));dz.addEventListener('drop',e=>{const f=e.dataTransfer.files[0];if(f)anxUpload(f);});}
}
function anxOpen(k){anxView=k;anxFilter={sh:'',st:'',q:''};anxDirty=new Set();mrRenderAnnex();window.scrollTo({top:0});}
function anxBack(){if(anxDirty.size&&!confirm('You have unsaved changes. Leave without saving?'))return;anxView=null;anxDirty=new Set();mrRenderAnnex();}
function anxRenderRegister(){
  const k=anxView,d=ANX[k],a=anxData[k];const body=mrEl('mr-anx');if(!a){anxView=null;return mrRenderAnnex();}
  const ed=mrCanEdit()&&d.edit.length>0;const sheets=(a.meta&&a.meta.sheets)||[];const lab=f=>(d.fields.find(z=>z[0]===f)||[])[2]||f;
  const q=anxFilter.q.toLowerCase();
  const rows=(a.rows||[]).map((r,i)=>({r,i})).filter(({r})=>(!anxFilter.sh||r.sh===anxFilter.sh)&&(!anxFilter.st||d.stat(r)===anxFilter.st)&&(!q||Object.values(r.v).join(' ').toLowerCase().includes(q)));
  const choices=f=>{const base=f==='phase'?(d.phaseChoices||[]):d.choices;return [...new Set([...base,...(a.rows||[]).map(r=>r.v[f]).filter(Boolean)])];};
  const cell=(x,f)=>{const v=x.r.v[f]??'';const ft=(d.fields.find(z=>z[0]===f)||[])[3];
    if(!ed||!d.edit.includes(f)){if(f==='status')return `<span class="anx-st anx-st-${d.stat(x.r)}">${escapeHtml(v)}</span>`;if(ft==='date')return escapeHtml(v?anxD(v):'');if(ft==='pct')return v===''?'':escapeHtml(v+'%');return escapeHtml(v);}
    const at=`data-i="${x.i}" data-f="${f}"`;
    if(ft==='choice')return `<select class="anx-in anx-st-${f==='status'?d.stat(x.r):''}" ${at}>${(choices(f).includes(v)?[]:[v]).concat(choices(f)).map(o=>`<option${o===v?' selected':''}>${escapeHtml(o)}</option>`).join('')}</select>`;
    if(ft==='date')return `<input type="date" class="anx-in" ${at} value="${/^\d{4}-\d\d-\d\d$/.test(v)?v:''}" title="${escapeHtml(v)}">`;
    if(ft==='pct')return `<input type="number" min="0" max="100" class="anx-in anx-pct" ${at} value="${escapeHtml(v)}">`;
    return `<textarea class="anx-in" rows="1" ${at}>${escapeHtml(v)}</textarea>`;};
  const c=anxCounts(k,a.rows||[]);
  body.innerHTML=`<div class="anx-top"><button class="btn sm" type="button" onclick="anxBack()">← Annexures</button><div><b>Annexure-${d.n} · ${escapeHtml(d.title)}</b><small>${escapeHtml(a.file_name||'')}</small></div><span style="flex:1"></span><button class="btn sm" type="button" onclick="anxDownload('${k}')">⬇ Excel</button></div>
    <div class="anx-filters">${sheets.length>1?`<div class="mr-pills">${[['','All']].concat(sheets.map(s=>[s.name,s.title])).map(([v,t])=>`<button type="button" class="mr-pill${anxFilter.sh===v?' on':''}" onclick="anxFilter.sh=${escapeHtml(JSON.stringify(v))};anxRenderRegister()">${escapeHtml(t)} <i>${v?(a.rows||[]).filter(r=>r.sh===v).length:(a.rows||[]).length}</i></button>`).join('')}</div>`:''}
      <div class="anx-fr">${k!=='pm'?`<select onchange="anxFilter.st=this.value;anxRenderRegister()"><option value="">All statuses (${c.total})</option><option value="ok"${anxFilter.st==='ok'?' selected':''}>Done (${c.ok})</option>${c.on?`<option value="on"${anxFilter.st==='on'?' selected':''}>In progress (${c.on})</option>`:''}${c.pend?`<option value="pend"${anxFilter.st==='pend'?' selected':''}>Pending (${c.pend})</option>`:''}</select>`:''}<input type="search" placeholder="Search…" value="${escapeHtml(anxFilter.q)}" oninput="anxFilter.q=this.value;clearTimeout(window._anxq);window._anxq=setTimeout(()=>{anxRenderRegister();const s=document.querySelector('.anx-fr input[type=search]');if(s){s.focus();s.setSelectionRange(s.value.length,s.value.length);}},250)"><span class="mr-note">${rows.length} shown</span></div></div>
    <div class="mr-tw"><table class="anx-t"><thead><tr>${sheets.length>1&&!anxFilter.sh?'<th>Sheet</th>':''}${d.show.map(f=>`<th class="anx-c-${f}">${escapeHtml(lab(f))}</th>`).join('')}</tr></thead><tbody>${rows.slice(0,600).map(x=>`<tr>${sheets.length>1&&!anxFilter.sh?`<td class="anx-sh">${escapeHtml((sheets.find(s=>s.name===x.r.sh)||{}).title||x.r.sh)}</td>`:''}${d.show.map(f=>`<td class="anx-c-${f}">${cell(x,f)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>
    ${rows.length>600?'<div class="mr-note">Showing the first 600 — use the filters to narrow down.</div>':''}
    ${ed?`<div class="mr-savebar${anxDirty.size?' dirty':''}" id="anx-savebar"><span class="st">${anxDirty.size?anxDirty.size+' unsaved change(s)':'All changes saved'}</span><button class="btn primary" type="button" onclick="anxSave(this)">Save</button></div>`:''}`;
  body.querySelectorAll('.anx-in').forEach(el=>{el.addEventListener(el.tagName==='SELECT'||el.type==='date'?'change':'input',()=>{const r=a.rows[+el.dataset.i];const f=el.dataset.f;let v=el.value;if(el.type==='number')v=v===''?'':Math.max(0,Math.min(100,Math.round(+v)));r.v[f]=v;anxDirty.add(el.dataset.i+':'+f);
    if(f==='status'&&el.tagName==='SELECT'){el.className='anx-in anx-st-'+d.stat(r);if(k==='training'&&/^complet/i.test(v)){if(r.v.prog!==100){r.v.prog=100;anxDirty.add(el.dataset.i+':prog');const p=body.querySelector(`[data-i="${el.dataset.i}"][data-f="prog"]`);if(p)p.value=100;}}}
    const sb=mrEl('anx-savebar');if(sb){sb.classList.add('dirty');sb.querySelector('.st').textContent=anxDirty.size+' unsaved change(s)';}});});
  body.querySelectorAll('textarea.anx-in').forEach(t=>{t.style.height='auto';t.style.height=Math.min(120,t.scrollHeight+2)+'px';});
}
async function anxSave(btn){
  const k=anxView,a=anxData[k];if(!a||!anxDirty.size){showToast('Nothing to save');return;}
  if(btn){btn.disabled=true;btn.textContent='Saving…';}
  try{const now=new Date().toISOString();
    const cur=(await sbFetch('qas2_mr_annex?kind=eq.'+k+'&select=uploaded_at,file_ref')||[])[0];
    if(cur&&cur.file_ref!==a.file_ref){showToast('A newer file was uploaded meanwhile — reloading. Please re-apply your changes.','error');anxData._stale=true;anxView=null;await mrRenderAnnex();return;}
    a.meta=Object.assign({},a.meta,{counts:anxCounts(k,a.rows)});a.updated_by=currentUser?.name||'';a.updated_at=now;
    await sbFetch('qas2_mr_annex?kind=eq.'+k,'PATCH',{rows:a.rows,meta:a.meta,updated_by:a.updated_by,updated_at:now});
    const n=anxDirty.size;anxDirty=new Set();const ch=await anxApplyToReport([k]);
    showToast(`Saved ${n} change(s)`+(ch.length?' · report table '+ch.join(', ')+' updated':''));anxRenderRegister();
  }catch(e){showToast('Save failed: '+e.message,'error');if(btn){btn.disabled=false;btn.textContent='Save';}}
}

async function mrAnxRefresh(k){
  if(mrDirty){showToast('Save your changes first.','error');return;}
  await anxLoad();if(anxData._err==='setup'){showToast('Run qas2_annex_setup.sql first.','error');return;}
  if(!anxData[k]){if(confirm(`Annexure-${ANX[k].n} (${ANX[k].title}) has not been uploaded yet. Go to Registers → Annexures to upload it?`)){mrReg='annex';mrGo('registers');}return;}
  const ch=await anxApplyToReport([k]);showToast(ch.length?'Updated from Annexure-'+ANX[k].n:'Already up to date with Annexure-'+ANX[k].n);const y=window.scrollY;await mrRender();requestAnimationFrame(()=>window.scrollTo(0,y));
}
function mrRenderRegisters(){
  if(mrReg==='annex'){mrEl('mr-body').innerHTML='<div id="mr-anx"></div>';if(!anxView)anxData._stale=true;mrRenderAnnex();}
  else ({staff:mrRenderStaff,cr:mrRenderCR}[mrReg]||mrRenderStaff)();
  mrEl('mr-body').insertAdjacentHTML('afterbegin',`<div class="mr-pills">${[['staff','👥 Staff — joined / left'],['cr','❓ CR Cases'],['annex','📎 Annexures (Excel)']].map(x=>`<button type="button" class="mr-pill${mrReg===x[0]?' on':''}" onclick="if(anxDirty.size&&!confirm('You have unsaved changes. Leave without saving?'))return;anxDirty=new Set();anxView=null;mrReg='${x[0]}';mrGoSafe('registers')">${x[1]}</button>`).join('')}</div>`);
  mrEl('mr-body').insertAdjacentHTML('beforeend',`<div class="mr-next"><button class="btn" type="button" onclick="mrGoSafe('sections')">← Write sections</button><button class="btn primary" type="button" onclick="mrGoSafe('report')">Next: Generate PDF →</button></div>`);
}
function mrRenderGroup(){
  const list=MR_SECTIONS.filter(s=>s.g===mrPage);
  const ro=!mrCanEdit();
  mrEl('mr-body').innerHTML=`<div class="mr-bar">${ro?'<span class="mr-note">View only — supervisors and admins can edit.</span>':`<button class="btn primary" onclick="mrSaveSections(this)">Save</button><span class="mr-note">Saved for <b>${escapeHtml(mrMonthLabel(mrMonth,true))}</b>. Empty text prints as “NA”.</span>`}</div>`+list.map(mrSectionCard).join('')+(ro?'':`<div class="mr-bar"><button class="btn primary" onclick="mrSaveSections(this)">Save</button></div>`);
  mrGrowAll(document.querySelectorAll('#mr-body textarea'));
  if(ro)document.querySelectorAll('#mr-body textarea,#mr-body button.mr-x,#mr-body .mr-tbtns button').forEach(x=>x.disabled=true);
}

// ───────── Daily Operations Log ─────────
function mrOpsRow(d){return mrOps.find(r=>String(r.report_date).slice(0,10)===d)||{report_date:d,power:{},counters:{}};}
function mrRenderOps(){
  const {days}=mrRange(mrMonth);const today=drToday();
  const dates=[...Array(days)].map((_,i)=>mrMonth+'-'+String(i+1).padStart(2,'0'));
  const eq=mrEquip.filter(e=>e.active!==false&&e.in_report!==false).map(e=>e.code);
  const tot={p:{},g:0,s:0,t:0,h:0};let missing=0;
  const rows=dates.map(d=>{const r=mrOpsRow(d);const p=r.power||{};const c=r.counters||{};const future=d>today;
    const g=MR_UNITS.reduce((a,u)=>a+(mrNum(p[u])||0),0);const has=MR_UNITS.some(u=>mrNum(p[u])!=null);
    let st=0,tr=0,hr=0;const isTb=k=>/^(GTG?|STG?)\s?-?\d{1,2}$/i.test(k);const d1=d.slice(8)==='01';Object.entries(c).forEach(([k,v])=>{st+=v.s||0;tr+=v.t||0;if(isTb(k)&&!d1)hr+=v.h||0;});const hb=Object.entries(c).filter(([k,v])=>v.h&&isTb(k)).sort((a,b)=>b[1].h-a[1].h);const hmax=hb.reduce((m,[,v])=>Math.max(m,v.dd||1),1);const hTip=hb.map(([k,v])=>`${k}: ${mrFmt(v.h,1)} h${v.dd>1?' (covers '+v.dd+' days)':''}`).join('\n');
    MR_UNITS.forEach(u=>{if(mrNum(p[u])!=null)tot.p[u]=(tot.p[u]||0)+mrNum(p[u]);});tot.g+=g;tot.s+=st;tot.t+=tr;tot.h+=hr;
    const miss=!future&&!has&&r.fg_pressure==null&&!Object.keys(c).length;if(miss)missing++;
    return `<tr class="${future?'mr-future':''}${miss?' mr-miss':''}"><th>${d.slice(8)} ${new Date(d+'T00:00:00').toLocaleString('en-GB',{weekday:'short'})}</th>
      ${MR_UNITS.map(u=>`<td class="r">${mrNum(p[u])!=null?mrFmt(mrNum(p[u]),0):'·'}</td>`).join('')}<td class="r"><b>${has?mrFmt(g,0):'·'}</b></td>
      <td class="r">${r.fg_pressure!=null?mrFmt(mrNum(r.fg_pressure),2):'·'}</td><td class="r">${st||tr?st+' / '+tr:'·'}</td><td class="r">${d1&&!future&&Object.keys(c).some(isTb)?'0':hr?`<span class="mr-hb${hmax>1||hr>24*hb.length?' warn':''}" title="${escapeHtml('EBH — turbines (GT + ST) since the previous counter reading:\n'+hTip+(hmax>1?'\n\n⚠ Some counters were last read more than a day before, so several days of hours fall on this date.':''))}">${mrFmt(hr,1)}${hmax>1?' ⚠':''}</span>`:'·'}</td>
      <td>${future?'':`<button type="button" class="mr-link" onclick="mrOpenLog('${d}')">${miss?'Enter':'Open'}</button>`}</td></tr>`;}).join('');
  mrEl('mr-body').innerHTML=`<div class="mr-help">Nothing is typed here. Daily figures are entered once in <b>Operations ▸ Daily Log</b> (power, fuel gas, diesel, water, tanks, hydrogen, starts &amp; trips) and <b>Operations ▸ Running Hours</b>; this page shows what reached the report. Press <b>Open</b> on a day to correct it.</div>
   <div class="mr-bar"><button class="btn primary" type="button" onclick="mrOpenLog()">Open Daily Log</button>${missing?`<span class="mr-note"><b class="op-bad">${missing}</b> past day${missing===1?'':'s'} with nothing logged (highlighted)</span>`:'<span class="mr-note">✓ Every past day has data</span>'}</div>
   <div class="mr-tw"><table class="mr-ops mr-opsv"><thead><tr><th rowspan="2">Date</th><th colspan="${MR_UNITS.length+1}">Power production (MWh) · 3.1.5</th><th rowspan="2">Fuel gas<br>barg · 3.1.7</th><th rowspan="2">Starts / trips<br>3.1.6</th><th rowspan="2" title="EBH — gas and steam turbines only (GT11–13, ST21–22) added together. The 1st of the month is the starting point (0). Hover a number for the hours of each turbine.">EBH<br><small style="font-weight:500">turbines GT + ST</small></th><th rowspan="2"></th></tr>
   <tr>${MR_UNITS.map(u=>`<th>${u}</th>`).join('')}<th>Gross</th></tr></thead><tbody>${rows}</tbody>
   <tfoot><tr><th>Total</th>${MR_UNITS.map(u=>`<td class="r"><b>${tot.p[u]!=null?mrFmt(tot.p[u],0):'-'}</b></td>`).join('')}<td class="r"><b>${mrFmt(tot.g,0)}</b></td><td></td><td class="r"><b>${tot.s} / ${tot.t}</b></td><td class="r"><b>${mrFmt(tot.h,1)}</b></td><td></td></tr></tfoot></table></div>`;
}
function mrOpenLog(d){if(mrDirty&&!confirm('You have unsaved changes on this page. Leave without saving?'))return;mrDirty=false;opPage='meters';if(d)opDate=d;try{localStorage.setItem('qas2_op_page','meters');}catch(e){}switchTab('ops');window.scrollTo({top:0});}
// counters summary for a month: per equipment starts, trips, monthly hours, total hours at month end
async function mrCounterSummary(month){
  const {from,to}=mrRange(month);
  const all=await sbFetch('qas2_mr_ops_daily?select=report_date,counters&report_date=lte.'+to+'&order=report_date.asc&limit=5000')||[];
  let NR=[];try{const st=(await sbFetch('qas2_op_settings?select=value&key=eq.not_running'))||[];NR=Array.isArray(st[0]&&st[0].value)?st[0].value:[];}catch(e){}
  return mrEquip.filter(e=>e.active!==false&&e.in_report!==false).map(e=>{let s=0,t=0,h=0,tot=Number(e.baseline_rhr||0);const base=String(e.baseline_date||'2026-10-31').slice(0,10);
    all.forEach(r=>{const d=String(r.report_date).slice(0,10);const v=(r.counters||{})[e.code];if(!v)return;
      if(d>base)tot+=Number(v.h||0);if(d>=from&&d<=to){s+=Number(v.s||0);t+=Number(v.t||0);h+=Number(v.h||0);}});
    const atEnd=to>=String(e.baseline_date||'2026-10-31').slice(0,10);
    if(NR.includes(e.code))return {code:e.code,grp:e.grp,s,t,h:0,tot:Number(e.baseline_rhr||0)||null,nr:true};
    return {code:e.code,grp:e.grp,s,t,h,tot:atEnd?tot:null};});
}

// ───────── Staff Register ─────────
let mrStaffFilter='current';
function mrRenderStaff(){
  const ed=mrCanEdit();const st=mrStaff;
  const isCur=s=>s.status==='Joined';
  const list=st.filter(s=>mrStaffFilter==='all'||(mrStaffFilter==='current'?isCur(s):mrStaffFilter==='left'?s.status==='Left':['Planned','Expected'].includes(s.status)));
  const byDept=MR_STAFF_DEPTS.map(d=>[d,st.filter(s=>s.department===d&&isCur(s)).length]);
  const chip=(k,l,n)=>`<button type="button" class="um-chip ${mrStaffFilter===k?'on':''}" onclick="mrStaffFilter='${k}';mrRenderStaff()">${l} <b>${n}</b></button>`;
  mrEl('mr-body').innerHTML=`<div class="mr-bar">${ed?'<button class="btn primary" onclick="mrStaffEdit(null)">+ Add person</button>':''}
     ${chip('current','On site',st.filter(isCur).length)}${chip('expected','Expected',st.filter(s=>['Planned','Expected'].includes(s.status)).length)}${chip('left','Left',st.filter(s=>s.status==='Left').length)}${chip('all','All',st.length)}</div>
   <div class="mr-depts">${byDept.map(([d,n])=>`<span><b>${n}</b>${escapeHtml(d)}</span>`).join('')}</div>
   ${list.length?`<div class="um-table-wrap"><table class="um-table"><thead><tr><th>Name</th><th>Position</th><th>Department</th><th>Status</th><th>Joined</th><th>Left</th><th>Notes</th><th></th></tr></thead><tbody>${list.map(s=>`<tr class="${s.status==='Left'?'um-off':''}">
     <td data-l="Name"><b>${escapeHtml(s.name)}</b></td><td data-l="Position">${escapeHtml(s.position||'')}</td><td data-l="Department">${escapeHtml(s.department||'')}</td>
     <td data-l="Status"><span class="mr-st mr-st-${escapeHtml((s.status||'').toLowerCase())}">${escapeHtml(s.status||'')}</span></td>
     <td data-l="Joined">${s.join_date?escapeHtml(String(s.join_date).slice(0,10)):'—'}</td><td data-l="Left">${s.leave_date?escapeHtml(String(s.leave_date).slice(0,10)):'—'}</td><td data-l="Notes">${escapeHtml(s.notes||'')}</td>
     <td class="um-act">${ed?`<button class="btn sm" type="button" onclick="mrStaffEdit('${escapeHtml(String(s.id))}')">Edit</button>`:''}</td></tr>`).join('')}</tbody></table></div>`:'<div class="empty">Nobody here.</div>'}`;
}
function mrStaffEdit(id){
  const s=id?mrStaff.find(x=>String(x.id)===String(id)):{status:'Joined',department:'Operation'};if(!s)return;
  mrEl('mr-staff-title').textContent=id?'Edit — '+s.name:'Add person';
  mrEl('mr-staff-form').innerHTML=`<div class="field"><label>Name</label><input id="st-name" value="${escapeHtml(s.name||'')}"></div>
    <div class="field"><label>Position</label><input id="st-pos" value="${escapeHtml(s.position||'')}" list="st-pos-list"><datalist id="st-pos-list">${[...new Set(mrStaff.map(x=>x.position).filter(Boolean))].map(p=>`<option value="${escapeHtml(p)}">`).join('')}</datalist></div>
    <div class="field"><label>Department</label><select id="st-dept">${MR_STAFF_DEPTS.map(d=>`<option ${d===s.department?'selected':''}>${d}</option>`).join('')}</select></div>
    <div class="field"><label>Status</label><select id="st-status">${['Planned','Expected','Joined','Left'].map(d=>`<option ${d===s.status?'selected':''}>${d}</option>`).join('')}${id?'<option value="Removed">Removed (entered by mistake)</option>':''}</select></div>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px"><div class="field"><label>Joined / expected on</label><input type="date" id="st-join" value="${s.join_date?String(s.join_date).slice(0,10):''}"></div><div class="field"><label>Left on</label><input type="date" id="st-leave" value="${s.leave_date?String(s.leave_date).slice(0,10):''}"></div></div>
    <div class="field"><label>Notes</label><input id="st-notes" value="${escapeHtml(s.notes||'')}"></div>`;
  mrEl('mr-staff-save').textContent='Save';mrEl('mr-staff-save').onclick=()=>mrStaffSave(id);mrEl('mr-staff-bg').classList.add('show');
}
async function mrStaffSave(id){
  const o={name:mrEl('st-name').value.trim(),position:mrEl('st-pos').value.trim()||null,department:mrEl('st-dept').value,status:mrEl('st-status').value,join_date:mrEl('st-join').value||null,leave_date:mrEl('st-leave').value||null,notes:mrEl('st-notes').value.trim()||null};
  if(!o.name){showToast('Name is required.','error');return;}
  if(o.status==='Left'&&!o.leave_date)o.leave_date=drToday();
  if(o.status==='Removed'&&!confirm('Hide '+o.name+' from the register? (Use this only for entries made by mistake.)'))return;
  try{if(id)await sbFetch('qas2_mr_staff?id=eq.'+id,'PATCH',o);else await sbFetch('qas2_mr_staff','POST',o);mrEl('mr-staff-bg').classList.remove('show');showToast('Saved ✓');mrRender();}
  catch(e){showToast('Save failed: '+e.message,'error');}
}

// ───────── CR cases ─────────
let mrCrFilter='open';
function mrRenderCR(){
  const ed=mrCanEdit();const open=c=>c.status!=='Closed';
  const list=mrCR.filter(c=>mrCrFilter==='all'||(mrCrFilter==='open'?open(c):!open(c)));
  const chip=(k,l,n)=>`<button type="button" class="um-chip ${mrCrFilter===k?'on':''}" onclick="mrCrFilter='${k}';mrRenderCR()">${l} <b>${n}</b></button>`;
  mrEl('mr-body').innerHTML=`<div class="mr-bar">${ed?'<button class="btn primary" onclick="mrCrEdit(null)">+ New CR</button>':''}${chip('open','Open',mrCR.filter(open).length)}${chip('closed','Closed',mrCR.filter(c=>!open(c)).length)}${chip('all','All',mrCR.length)}</div>
   ${list.length?`<div class="um-table-wrap"><table class="um-table"><thead><tr><th>CR No</th><th>Issue Date</th><th>Related System / Document</th><th>Status</th><th>Action</th><th></th></tr></thead><tbody>${list.map(c=>`<tr>
     <td data-l="CR No"><code>${escapeHtml(c.cr_no)}</code></td><td data-l="Issue Date">${escapeHtml(String(c.issue_date||'').slice(0,10))}</td><td data-l="Subject">${escapeHtml(c.subject||'')}</td>
     <td data-l="Status"><span class="mr-st mr-st-${open(c)?'issued':'closed'}">${escapeHtml(c.status||'')}${c.closed_date?' · '+escapeHtml(String(c.closed_date).slice(0,10)):''}</span></td><td data-l="Action">${escapeHtml(c.action||'')}</td>
     <td class="um-act">${ed?`<button class="btn sm" type="button" onclick="mrCrEdit('${escapeHtml(String(c.id))}')">Edit</button>`:''}</td></tr>`).join('')}</tbody></table></div>`:'<div class="empty">No cases.</div>'}`;
}
function mrCrEdit(id){
  const c=id?mrCR.find(x=>String(x.id)===String(id)):{status:'Issued',issue_date:drToday(),action:'Under discussion with the Engineering and EPC teams'};if(!c)return;
  mrEl('mr-staff-title').textContent=id?'Edit — '+c.cr_no:'New clarification request';
  mrEl('mr-staff-form').innerHTML=`<div style="display:grid;grid-template-columns:1fr 1fr;gap:10px"><div class="field"><label>CR No</label><input id="cr-no" value="${escapeHtml(c.cr_no||'')}" placeholder="WQGTA2-CR-1017"></div><div class="field"><label>Issue date</label><input type="date" id="cr-date" value="${String(c.issue_date||'').slice(0,10)}"></div></div>
    <div class="field"><label>Related system / document</label><textarea id="cr-subj" rows="2">${escapeHtml(c.subject||'')}</textarea></div>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px"><div class="field"><label>Status</label><select id="cr-status">${['Issued','Under review','Closed'].map(d=>`<option ${d===c.status?'selected':''}>${d}</option>`).join('')}${id?'<option value="Removed">Removed (entered by mistake)</option>':''}</select></div><div class="field"><label>Closed on</label><input type="date" id="cr-closed" value="${c.closed_date?String(c.closed_date).slice(0,10):''}"></div></div>
    <div class="field"><label>Action</label><input id="cr-action" value="${escapeHtml(c.action||'')}"></div>`;
  mrEl('mr-staff-save').textContent='Save';mrEl('mr-staff-save').onclick=()=>mrCrSave(id);mrEl('mr-staff-bg').classList.add('show');
}
async function mrCrSave(id){
  const o={cr_no:mrEl('cr-no').value.trim(),issue_date:mrEl('cr-date').value||null,subject:mrEl('cr-subj').value.trim()||null,status:mrEl('cr-status').value,closed_date:mrEl('cr-closed').value||null,action:mrEl('cr-action').value.trim()||null};
  if(!o.cr_no){showToast('CR No is required.','error');return;}
  if(o.status==='Closed'&&!o.closed_date)o.closed_date=drToday();
  if(mrCR.some(x=>x.cr_no===o.cr_no&&String(x.id)!==String(id))){showToast('That CR No already exists.','error');return;}
  try{if(id)await sbFetch('qas2_mr_cr_cases?id=eq.'+id,'PATCH',o);else await sbFetch('qas2_mr_cr_cases','POST',o);mrEl('mr-staff-bg').classList.remove('show');showToast('Saved ✓');mrRender();}
  catch(e){showToast('Save failed: '+e.message,'error');}
}

// ───────── automatic drafts from the daily reports ─────────
async function mrMonthReports(){const {from,to}=mrRange(mrMonth);return (await fetchReportsByDate('',false)||[]).filter(r=>{const d=String(r.report_date||'').slice(0,10);return d>=from&&d<=to;});}
function mrWeeks(month){
  // one block per week (Sunday → Saturday); the label uses the first and last day that has reports
  const {from,to}=mrRange(month);const out=[];let cur=null;
  for(let d=from;d<=to;d=drAddDays(d,1)){const wd=new Date(d+'T12:00:00').getDay();if(!cur||wd===0){if(cur)out.push(cur);cur=[d,d];}else cur[1]=d;}
  if(cur)out.push(cur);return out;
}
// ── Monthly report ⟷ Operations ▸ Events (trips, shutdowns, start-ups, milestones)
let mrEvC={};
async function mrMonthEvents(m){m=m||mrMonth;if(mrEvC[m]&&Date.now()-mrEvC[m].t<60000)return mrEvC[m].L;const r=mrRange(m);
  let L=[];try{L=(await sbFetch(`qas2_op_events?select=*&deleted_at=is.null&or=(and(event_at.gte.${r.from},event_at.lt.${opAdd(r.to,1)}),and(back_at.gte.${r.from},back_at.lt.${opAdd(r.to,1)}))&order=event_at.asc`))||[];}catch(e){L=[];}
  mrEvC[m]={t:Date.now(),L};return L;}
function mrEvLine(e){const t=new Date(evDate(e.event_at)+'T12:00:00');const dd=t.getDate()+' '+t.toLocaleString('en-GB',{month:'short'});
  if(e.kind==='Milestone')return `Milestone: ${e.cause||''} — ${e.equipment||'Plant'} (${dd}, ${evTime(e.event_at)})`;
  if(e.kind==='Start-up')return `Start-up: ${e.equipment||'Plant'} synchronised on ${dd} at ${evTime(e.event_at)}${e.cause?' — '+e.cause:''}`;
  const dn=evDown(e);return `${e.kind}: ${e.equipment||'Plant'} on ${dd} at ${evTime(e.event_at)} — ${String(e.cause||'cause under investigation').replace(/\s+/g,' ').replace(/\.$/,'')}${e.back_at?`; back in service ${evDate(e.back_at)===evDate(e.event_at)?'at '+evTime(e.back_at):'on '+new Date(evDate(e.back_at)+'T12:00:00').getDate()+' '+new Date(evDate(e.back_at)+'T12:00:00').toLocaleString('en-GB',{month:'short'})+' '+evTime(e.back_at)} (${evDur(dn)})`:'; still out of service at the time of reporting'}.`;}
// 3.1.4 — availability loss per unit from the events
async function mrDraftAvail(){const L=(await mrMonthEvents()).filter(e=>!['Milestone','Start-up'].includes(e.kind));const r=mrRange(mrMonth);
  const ta=document.querySelector('.mr-ta[data-k="ops_avail"]');if(!ta)return;
  if(!L.length){if(!confirm('No trips or shutdowns are logged in Operations ▸ Events for '+mrMonthLabel(mrMonth,true)+'. Write "No availability loss" ?'))return;if(ta.value.trim()&&!confirm('Replace the current text?'))return;ta.value='No unit availability loss was recorded during '+mrMonthLabel(mrMonth,true)+'.';mrGrow(ta);mrDirty=true;return;}
  const clip=(a,b)=>{const s=Math.max(new Date(a),new Date(r.from+'T00:00:00')),e=Math.min(b?new Date(b):new Date(),new Date(opAdd(r.to,1)+'T00:00:00'));return Math.max(0,(e-s)/36e5);};
  const by={};L.forEach(e=>{const u=e.equipment||'Plant';(by[u]=by[u]||[]).push(e);});
  const out=Object.keys(by).sort().map(u=>{const A=by[u];const fo=A.filter(e=>e.kind!=='Planned shutdown'),pl=A.filter(e=>e.kind==='Planned shutdown');
    const hF=fo.reduce((s,e)=>s+clip(e.event_at,e.back_at),0),hP=pl.reduce((s,e)=>s+clip(e.event_at,e.back_at),0);const tr=A.filter(e=>e.kind==='Trip').length;
    return `${u} — ${tr?tr+' trip'+(tr>1?'s':'')+', ':''}unplanned outage ${evDur(hF)}${hP?', planned outage '+evDur(hP):''}:\n`+A.map(e=>'• '+mrEvLine(e)).join('\n');});
  if(ta.value.trim()&&!confirm('Replace the current text with a draft from Operations ▸ Events?'))return;
  ta.value=out.join('\n\n');mrGrow(ta);mrDirty=true;showToast('Draft ready — review it, then Save.');}
async function mrDraftEvents(){
  const reps=await mrMonthReports();const EVM=await mrMonthEvents();
  if(!reps.length&&!EVM.length){showToast('No daily reports or events in '+mrMonthLabel(mrMonth)+'.','error');return;}
  const lab=d=>{const x=new Date(d+'T12:00:00');return x.getDate()+' '+x.toLocaleString('en-GB',{month:'long',year:'numeric'});};
  const parts=[];
  mrWeeks(mrMonth).forEach(([a,b])=>{a=String(a);b=String(b);
    const rs=reps.filter(r=>{const d=String(r.report_date).slice(0,10);return d>=a&&d<=b;});const evw=EVM.filter(e=>{const d=evDate(e.event_at);return d>=a&&d<=b;});if(!rs.length&&!evw.length)return;
    const ds=rs.map(r=>String(r.report_date).slice(0,10)).concat(evw.map(e=>evDate(e.event_at))).sort();a=ds[0];b=ds[ds.length-1];
    const seen=new Set();const lines=evw.filter(e=>e.kind==='Milestone').map(e=>({tag:'Milestone',txt:mrEvLine(e).replace(/^Milestone: /,'')})).concat(evw.filter(e=>e.kind!=='Milestone').map(e=>({tag:'Event',txt:mrEvLine(e)})));
    rs.forEach(r=>{(drParseItems(r)||[]).forEach(x=>{const key=(x.sys+'|'+x.act).toLowerCase();if(seen.has(key))return;seen.add(key);
      const tag={'Completed':'Completed','In progress':'Ongoing','On hold':'On hold','Planned':'Planned'}[x.st]||'Completed';lines.push({tag,txt:(x.sys?x.sys+' — ':'')+x.act});});
      if(!(drParseItems(r)||[]).length&&r.content&&r.content!=='–'){const t=String(r.content).replace(/\s+/g,' ').trim();const key=t.toLowerCase().slice(0,80);if(!seen.has(key)){seen.add(key);lines.push({tag:'Completed',txt:t.slice(0,300)});}}
      if(r.achievements&&r.achievements!=='None reported'){const t=String(r.achievements).trim();if(!seen.has(t.toLowerCase())){seen.add(t.toLowerCase());lines.push({tag:'Achievement',txt:t});}}});
    const order={'Milestone':-2,'Event':-1,'Achievement':0,'Completed':1,'Ongoing':2,'On hold':3,'Planned':4};lines.sort((x,y)=>order[x.tag]-order[y.tag]);
    parts.push((a===b?lab(a):(new Date(a+'T12:00:00').getDate()+' ~ '+lab(b)))+'\n'+lines.slice(0,18).map(l=>'• '+(l.tag==='Event'?'':l.tag+': ')+l.txt).join('\n'));
  });
  const ta=document.querySelector('.mr-ta[data-k="ops_events"]');
  if(ta.value.trim()&&!confirm('Replace the current text with a new draft from the daily reports?'))return;
  ta.value=parts.join('\n\n');mrGrow(ta);mrDirty=true;showToast('Draft ready — review it, then Save.');
}
async function mrDraftExec(){
  const reps=await mrMonthReports();const T=await fetchAllTickets(false)||[];const {from,to}=mrRange(mrMonth);const s=drpStats(T,from,to);
  const items=reps.flatMap(r=>drParseItems(r)||[]);const done=items.filter(x=>x.st==='Completed');
  const sys=[...new Set(items.map(x=>x.sys).filter(Boolean))].slice(0,8);
  const EVM=await mrMonthEvents();const msL=EVM.filter(e=>e.kind==='Milestone').map(e=>mrEvLine(e).replace(/^Milestone: /,''));
  const ach=[...new Set(msL.concat(reps.map(r=>r.achievements).filter(a=>a&&a!=='None reported')))].slice(0,8);
  const txt=`During ${mrMonthLabel(mrMonth,true)}, Qassim-2 O&M readiness activities continued in support of commissioning and the Initial Commercial Operation Date (ICOD).${sys.length?' The O&M team focused on '+sys.join(', ')+'.':''}\n\nHSE performance remained satisfactory, with no Lost Time Injuries (LTIs) reported during the month.\n\nKey achievements during the month included:\n${(ach.length?ach:done.slice(0,6).map(x=>(x.sys?x.sys+': ':'')+x.act)).map(a=>'• '+a).join('\n')}\n\n${reps.length} daily reports recorded ${items.length} activities (${done.length} completed). On the Punch List, ${s.raised.length} points were raised and ${s.closed.length} closed during the month, with ${s.openAt.length} open at month end.`;
  const ta=document.querySelector('.mr-ta[data-k="exec"]');
  if(ta.value.trim()&&!confirm('Replace the current text with a new draft?'))return;
  ta.value=txt;mrGrow(ta);mrDirty=true;showToast('Draft ready — review it, then Save.');
}

// ───────── Monthly Report page (overview + PDF) ─────────
function mrStatus(s){
  const d=mrRow.data;
  if(MR_DLOG.has(s.k))return Array.isArray(d[s.k])&&d[s.k].length?['auto','Auto · from Daily Log']:['empty','Nothing logged yet'];
  if(s.type==='head'||s.type==='head2')return null;
  if(s.type==='auto'){
    const n={staff:mrStaff.length,power:mrOps.filter(r=>Object.keys(r.power||{}).length).length,counters:mrOps.filter(r=>Object.keys(r.counters||{}).length).length,fg:mrOps.filter(r=>r.fg_pressure!=null||r.fg_consumption!=null).length,punch:1,cr:mrCR.length}[s.src];
    return n?['auto','Auto · '+({power:n+' days',counters:n+' days',fg:n+' days',staff:n+' people',cr:n+' cases'}[s.src]||'from site data')]:['empty','No data yet'];
  }
  const v=d[s.k];
  if(s.type==='table')return Array.isArray(v)&&v.length?['ok',v.length+' row(s)']:(v!==undefined?['na','Empty → NA']:['empty','Not filled']);
  return v&&String(v).trim()?['ok','Filled']:(v!==undefined?['na','Empty → NA']:['empty','Not filled']);
}
function mrRenderReport(){
  const ed=mrCanEdit();const d=mrRow.data;
  const sts=MR_SECTIONS.map(s=>[s,mrStatus(s)]).filter(x=>x[1]&&x[1][0]!=='auto');
  const ready=sts.filter(x=>['ok','na'].includes(x[1][0])).length;const pct=Math.round(ready*100/sts.length);
  const pageOf=g=>(MR_PAGES.find(p=>p[0]===g)||['report',''])[1];
  const cover=d.cover||[];
  mrEl('mr-body').innerHTML=`
   <div class="mr-hero"><div><div class="mr-hl">${escapeHtml(mrMonthLabel(mrMonth,true))}</div><div class="mr-pct"><b>${pct}%</b> ready · ${ready} of ${sts.length} sections written · tables from site data fill automatically</div><div class="mr-bar2"><i style="width:${pct}%"></i></div>
     <div class="mr-meta">${mrRow.updated_at?'Last saved '+escapeHtml(formatDateTime(mrRow.updated_at))+(mrRow.updated_by?' by '+escapeHtml(mrRow.updated_by):''):'Nothing saved for this month yet.'}</div></div>
     <div class="mr-actions"><button class="btn primary" onclick="mrPrint()">🖨 Generate PDF</button></div></div>
   <div class="mr-card" id="mr-check"><div class="mr-sh"><b>Check before issuing</b><span class="mr-note">checking…</span></div></div>
   <div class="mr-card">${mrThemePicker()}</div>
   <div class="mr-card"><div class="mr-sh"><b>Cover photos</b><span class="mr-note">Two photos for the first page (e.g. control room and plant).</span></div>
     <div class="mr-cover">${[0,1].map(i=>`<div class="mr-cv">${cover[i]?`<img src="${escapeHtml(cover[i])}" alt="Cover photo ${i+1}">`:'<span>No photo</span>'}${ed?`<label class="btn sm">Choose…<input type="file" accept="image/*" hidden onchange="mrCoverSet(${i},this)"></label>${cover[i]?`<button class="btn sm" type="button" onclick="mrCoverSet(${i},null)">Remove</button>`:''}`:''}</div>`).join('')}</div></div>
   ${ed?'':'<div class="mr-note" style="margin:8px 0">View only — supervisors and admins can edit.</div>'}
   <div class="mr-card"><div class="mr-sh"><b>What will be in the report</b><span class="mr-note">Empty sections print as “NA”, like the October report.</span></div>
     <div class="mr-tw"><table class="mr-list"><tbody>${MR_SECTIONS.map(s=>{const st=mrStatus(s);if(!st)return `<tr class="mr-lh"><td colspan="3">${escapeHtml(s.no)} ${escapeHtml(s.t)}</td></tr>`;
       return `<tr><td class="mr-no">${escapeHtml(s.no)}</td><td>${escapeHtml(s.t)}</td><td><span class="mr-s mr-s-${st[0]}">${escapeHtml(st[1])}</span></td><td>${s.type==='auto'?'':`<a href="#" onclick="mrOpenGrp='${s.g}';mrGo('sections');return false">${st[0]==='empty'?'Write':'Edit'} →</a>`}</td></tr>`;}).join('')}</tbody></table></div></div>`;
  mrGrowAll(document.querySelectorAll('#mr-body textarea'));
  if(!ed)document.querySelectorAll('#mr-body textarea').forEach(x=>x.disabled=true);
  mrCheckFill();
}
