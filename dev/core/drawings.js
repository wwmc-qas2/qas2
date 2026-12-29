// ══ P&ID — upload a drawing, read every KKS with its place on the sheet, open a KKS on the drawing, isolation review
// Stored without new tables: the PDF in Storage (qas2-files/pid/…), the index in qas2_op_settings (pid_index, pid:<id>, pidrev:<id>).
const PID_TY={pump:'Pump',hx:'Heat exchanger / cooler',strainer:'Strainer / filter',tank:'Tank / vessel',press:'Pressure instrument',temp:'Temperature instrument',flow:'Flow element',drain:'Drain valve',relief:'Safety / relief valve',root:'Instrument / vent root valve'};
const PID_VK={iso:'Manual isolation valve',bypass:'Bypass valve',control:'Control valve',motor:'Motor-operated valve',drain:'Drain valve',root:'Instrument / vent root valve',iso_lo:'Isolation valve (locked open)',relief:'Safety / relief valve',valve:'Valve'};
const PID_CHK=['Confirmed','Not correct','Needs site check'];
let pidList=null,pidTags={},pidRevs={},pidDocs={},pidOpen=null,pidFil={st:'',ty:'',q:''},pidAllLoaded=false,pidSaveT=null;
function pidKind(c){const p=c.slice(0,2),n=+c.slice(2);
  if(p==='AA')return n<100?'iso':n<200?'bypass':n<300?'control':n<400?'motor':n>=500&&n<600?'drain':n>=700&&n<800?'root':n>=800&&n<900?'iso_lo':n>=900?'relief':'valve';
  return {CP:'press',CT:'temp',AP:'pump',AC:'hx',AT:'strainer',BB:'tank',CF:'flow'}[p]||'other';}
function pidNorm(k){return String(k||'').toUpperCase().replace(/[\s\-_.]+/g,'');}
async function pidGetSet(key){try{const r=await sbFetch('qas2_op_settings?select=value&key=eq.'+encodeURIComponent(key));return r&&r[0]?r[0].value:null;}catch(e){return null;}}
async function pidPutSet(key,value){await sbUpsert('qas2_op_settings',[{key,value}],'key');}
async function pidLoadList(force){if(pidList&&!force)return pidList;const v=await pidGetSet('pid_index');pidList=(Array.isArray(v)?v:[]).filter(d=>!d.deleted_at);return pidList;}
async function pidLoadTags(id){if(pidTags[id])return pidTags[id];const v=await pidGetSet('pid:'+id);if(v)pidTags[id]=v;return v;}
async function pidLoadAll(){if(pidAllLoaded)return;await pidLoadList();try{const r=await sbFetch('qas2_op_settings?select=key,value&key=like.pid:*');(r||[]).forEach(x=>{pidTags[x.key.slice(4)]=x.value;});pidAllLoaded=true;}catch(e){for(const d of pidList)await pidLoadTags(d.id);pidAllLoaded=true;}pidApplyNames();}
async function pidLoadRev(id){if(pidRevs[id])return pidRevs[id];const v=await pidGetSet('pidrev:'+id);pidRevs[id]=v&&typeof v==='object'?v:{};return pidRevs[id];}
// ── reading the drawing: words with positions → KKS tags (system code + component, also when written on two lines or in two pieces)
async function pidAnalyse(pdf,onProg){const L=await isPdfLib();const pages=[],tags=[];let txt1='';const dn={};const refs={},see=[],tps=[],nm=[],tbl=[];
  const SYS=/^\d{2}[A-Z]{3}\d{2}$/,COMP=/^[A-Z]{2}\d{3}$/,FULL=/^(\d{2}[A-Z]{3}\d{2})([A-Z]{2}\d{3})$/;
  for(let pn=1;pn<=pdf.numPages;pn++){if(onProg)onProg(pn,pdf.numPages);const pg=await pdf.getPage(pn);const vp=pg.getViewport({scale:1});const W=vp.width,H=vp.height;pages.push([Math.round(W),Math.round(H)]);
    const tc=await pg.getTextContent();const ws=[];const rot=[];const rotTags=[];
    tc.items.forEach(it=>{const s=it.str;if(!s||!s.trim())return;const tx=L.Util.transform(vp.transform,it.transform);if(Math.abs(tx[1])>0.01||Math.abs(tx[2])>0.01){rot.push({s:s.trim(),x:tx[4],y:tx[5],fh:Math.hypot(tx[0],tx[1]),w:it.width||0,up:tx[1]<0});return;}
      const fh=Math.hypot(tx[2],tx[3])||Math.abs(tx[3]);const x=tx[4],y=tx[5];const w=it.width||fh*0.6*s.length;const cw=w/s.length;
      txt1+=s+' ';
      let i=0;s.split(/(\s+)/).forEach(tok=>{if(tok.trim())ws.push({t:tok,x0:x+i*cw,x1:x+(i+tok.length)*cw,y0:y-fh*0.82,y1:y+fh*0.18});i+=tok.length;});});
    // tie-in points written vertically: "TP" and its label are two rotated pieces on the same x
    rot.forEach(r=>{let lab=null;const m=r.s.match(/^TP[\s-]?([A-Z]{2,5}[-_][\w\-\/]+)$/);if(m)lab=m[1];else if(r.s==='TP'){const n=rot.find(v=>v!==r&&Math.abs(v.x-r.x)<2&&r.y-v.y>0&&r.y-v.y<45&&/[A-Z]/.test(v.s)&&/\d/.test(v.s));if(n)lab=n.s;}
      if(lab)tps.push([pidTpKey(lab),lab,pn,+(r.x/W).toFixed(4),+(r.y/H).toFixed(4)]);});
    {// KKS written vertically: "00PGA05" and "AA003" in two columns side by side, or the full tag in one piece
      const rbox=r=>{const L=r.w||r.fh*0.6*r.s.length;return r.up?[r.x-r.fh*0.82,r.y-L,r.x+r.fh*0.18,r.y]:[r.x-r.fh*0.18,r.y,r.x+r.fh*0.82,r.y+L];};
      const rs=[],rc=[];rot.forEach(r=>{if(Math.abs(Math.abs(r.fh)-0)<0.1)return;const ps=r.s.split(/\s+/);
        if(ps.length===1){const m=r.s.match(FULL);if(m){rotTags.push([m[1],m[2],rbox(r)]);return;}if(SYS.test(r.s))rs.push(r);else if(COMP.test(r.s))rc.push(r);}
        else if(ps.length===2&&SYS.test(ps[0])&&COMP.test(ps[1]))rotTags.push([ps[0],ps[1],rbox(r)]);});
      rc.forEach(c=>{let best=null;rs.forEach(q=>{if(q.up!==c.up)return;const dx=(c.x-q.x)*(c.up?1:-1),dy=Math.abs((c.up?c.y-q.y:c.y-q.y));if(dx<3||dx>20||dy>16)return;const d=dx+dy;if(!best||d<best.d)best={d,q};});
        if(best){const a=rbox(best.q),b=rbox(c);rotTags.push([best.q.s,c.s,[Math.min(a[0],b[0]),Math.min(a[1],b[1]),Math.max(a[2],b[2]),Math.max(a[3],b[3])]]);}});}
    {// equipment / material list tables: tags written there are not drawing items
      ws.filter(w=>/^EQUIPMENT$/i.test(w.t)&&ws.some(v=>/^SPECIFICATION$|^LIST$/i.test(v.t)&&Math.abs(v.y0-w.y0)<3&&v.x0>w.x1-1&&v.x0-w.x1<20)).forEach(h=>{
        const hd=ws.filter(v=>/^(REMARK|MATERIAL|CODE|NAME)$/i.test(v.t)&&h.y0-v.y0>2&&h.y0-v.y0<45);if(!hd.length)return;
        const x0=Math.min(h.x0-60,...hd.map(v=>v.x0))-200,x1=Math.max(...hd.map(v=>v.x1))+120,yb=h.y1+4;let yt=Math.min(...hd.map(v=>v.y0));
        const col=ws.filter(v=>v.x0>x0&&v.x1<x1&&v.y1<yt).sort((a,b)=>b.y1-a.y1);for(const v of col){if(yt-v.y1>70)break;yt=Math.min(yt,v.y0);}
        tbl.push([pn,x0/W,(yt-4)/H,x1/W,yb/H]);});}
    {// drawing name from the title block: "DOCUMENT NAME:" with the name under it
      const h=ws.filter(w=>/^NAME:?$/.test(w.t)&&w.x0>W*0.7&&w.y0>H*0.75&&ws.some(v=>/^DOCUMENT$/.test(v.t)&&Math.abs(v.y0-w.y0)<3&&w.x0-v.x1>-1&&w.x0-v.x1<15)).pop();
      if(h){const n=ws.filter(w=>w.y0>h.y1+1&&w.y0<h.y1+40&&w.x0>h.x0-130&&w.x0<h.x0+205&&(w.t.length>1||/[-&]/.test(w.t))).sort((a,b)=>(a.y0-b.y0>4?1:b.y0-a.y0>4?-1:a.x0-b.x0)).map(w=>w.t).join(' ').replace(/\s+/g,' ').trim();if(n&&/P&?ID|DIAGRAM/i.test(n))nm.push(n);}}
    {// reference drawings list: "17.- P&ID FFC -- WQA2-00-PAE-MDD-SPX_-00830" (the number may be far to the right, or on the next line)
      const DOC=/^[A-Z0-9]{3,5}-\d{2}-[A-Z_]{2,3}-[A-Z]{3}-[A-Z_]{3,5}-\d{4,6}$/;const docs=ws.filter(w=>DOC.test(w.t));
      ws.filter(w=>/^\d{1,2}\.-$/.test(w.t)).forEach(h=>{const n=h.t.replace('.-','');if(refs[n])return;const yb=h.y1;
        const cand=docs.filter(d=>d.x0>h.x1&&d.x0-h.x1<900&&d.y1-yb>-4&&d.y1-yb<30).sort((a,b)=>(Math.abs(a.y1-yb)*20+a.x0)-(Math.abs(b.y1-yb)*20+b.x0))[0];if(!cand)return;
        const hasNote=ws.some(w=>w!==h&&Math.abs(w.y1-yb)<3&&w.x0>h.x1&&w.x0<h.x1+40&&/^(N\/A|DELETED)\.?$/.test(w.t));if(hasNote)return;
        const nextH=Math.min(...ws.filter(w=>/^\d{1,2}\.-$/.test(w.t)&&Math.abs(w.x0-h.x0)<12&&w.y1>yb+2).map(w=>w.y1),1e9);
        const title=ws.filter(w=>w!==h&&!DOC.test(w.t)&&w.x0>h.x1-2&&w.x1<=cand.x0+2&&w.y1<nextH-2&&((Math.abs(w.y1-yb)<4)||(w.y1-yb>4&&w.y1-yb<26&&w.x0<h.x1+400))&&w.t!=='--'&&!(/^[A-Z]{2,4}$/.test(w.t)&&cand.x0-w.x1<140)).sort((a,b)=>a.y1-b.y1||a.x0-b.x0).map(w=>w.t).join(' ');
        refs[n]={doc:cand.t,title:title.replace(/\s+/g,' ').trim()};});}
    ws.forEach(w=>{if(/^REF\.?$/.test(w.t)&&ws.some(v=>/^DOC\.?$/.test(v.t)&&Math.abs(v.y0-w.y0)<2.5&&w.x0-v.x1>-1&&w.x0-v.x1<12)){const n=ws.find(v=>/^\d{1,2}\.?$/.test(v.t)&&Math.abs(v.y0-w.y0)<2.5&&v.x0-w.x1>-1&&v.x0-w.x1<10);if(n&&!see.some(a=>a[1]===pn&&Math.abs(a[2]-w.x0/W)<0.002&&Math.abs(a[3]-w.y0/H)<0.002))see.push([parseInt(n.t),pn,+(w.x0/W).toFixed(4),+(w.y0/H).toFixed(4)]);}
      let lab=null;if(w.t==='TP'){const n=ws.find(v=>v!==w&&Math.abs(v.y0-w.y0)<2.5&&v.x0-w.x1>-1&&v.x0-w.x1<10);if(n)lab=n.t;}else if(/^TP[-_][A-Z]/.test(w.t))lab=w.t.slice(3);
      if(lab&&/[A-Z]/.test(lab)&&/\d/.test(lab))tps.push([pidTpKey(lab),lab,pn,+(w.x0/W).toFixed(4),+(w.y0/H).toFixed(4)]);});
    const comps=[];ws.forEach(w=>{if(COMP.test(w.t)){comps.push(w);return;}
      if(/^[A-Z]{2}$/.test(w.t)){const v=ws.find(v=>/^\d{3}$/.test(v.t)&&Math.abs(v.y0-w.y0)<2.5&&v.x0-w.x1>-1.5&&v.x0-w.x1<3.5);if(v)comps.push({t:w.t+v.t,x0:w.x0,x1:v.x1,y0:Math.min(w.y0,v.y0),y1:Math.max(w.y1,v.y1)});}});
    const syss=ws.filter(w=>SYS.test(w.t));const seen=new Set();
    const add=(s,c,b)=>{const k=s+c+'@'+Math.round(b[0])+','+Math.round(b[1]);if(seen.has(k))return;seen.add(k);tags.push([s,c,pn,+(b[0]/W).toFixed(4),+(b[1]/H).toFixed(4),+(b[2]/W).toFixed(4),+(b[3]/H).toFixed(4)]);};
    ws.forEach(w=>{const m=w.t.match(FULL);if(m)add(m[1],m[2],[w.x0,w.y0,w.x1,w.y1]);});rotTags.forEach(a=>add(a[0],a[1],a[2]));
    comps.forEach(c=>{let best=null;const cx=(c.x0+c.x1)/2;
      syss.forEach(s=>{const sx=(s.x0+s.x1)/2;let d;if(Math.abs(s.y0-c.y0)<2.5&&c.x0-s.x1>0&&c.x0-s.x1<14)d=0;else{const dy=Math.min(Math.abs(s.y0-c.y1),Math.abs(c.y0-s.y1));if(dy>6||Math.abs(cx-sx)>28)return;d=dy+Math.abs(cx-sx)/5;}
        if(!best||d<best.d)best={d,s};});
      if(best){const s=best.s;add(s.t,c.t,[Math.min(c.x0,s.x0),Math.min(c.y0,s.y0),Math.max(c.x1,s.x1),Math.max(c.y1,s.y1)]);}});
    (txt1.match(/\b[A-Z0-9]{3,5}-\d{2}-[A-Z_]{2,3}-[A-Z]{3}-[A-Z_]{3,5}-\d{4,6}\b/g)||[]).forEach(m=>dn[m]=(dn[m]||0)+1);txt1='';
    pg.cleanup&&pg.cleanup();}
  const doc=(Object.entries(dn).sort((a,b)=>b[1]-a[1])[0]||[''])[0];
  return {pages,t:tags,doc,refs,see,tp:tps,nm:[...new Set(nm)],tbl,v:5};}
function pidTpKey(l){return String(l||'').toUpperCase().replace(/^TP[\s\-_]*/,'').replace(/[^A-Z0-9]/g,'');}
function pidDocKey(d){return String(d||'').toUpperCase().replace(/[^A-Z0-9]/g,'');}
const PID_DOCRX=/[A-Z0-9]{3,5}-\d{2}-[A-Z_]{2,3}-[A-Z]{3}-[A-Z_]{2,5}[\s_]*-\d{4,6}/i;
function pidFnDoc(d){const m=String(d&&d.file||'').match(PID_DOCRX)||String(d&&d.title||'').match(PID_DOCRX);return m?m[0]:'';}
function pidDocOf(d){return d?(pidFnDoc(d)||(pidTags[d.id]||{}).doc||d.doc||''):'';}
function pidDocKeys(d){const s=new Set();[pidFnDoc(d),(pidTags[d.id]||{}).doc,d.doc].forEach(x=>{const k=pidDocKey(x);if(k.length>8)s.add(k);});return [...s];}
function pidHasDoc(d,doc){const r=pidDocKey(doc);if(r.length<9)return false;return pidDocKeys(d).some(k=>k===r||k.startsWith(r)||r.startsWith(k));}
function pidNice(x){return String(x||'').replace(/\bPID\b/g,'P&ID').replace(/[A-Z]{5,}/g,w=>w[0]+w.slice(1).toLowerCase()).replace(/\b(AND|FOR|THE)\b/g,w=>w.toLowerCase()).replace(/\s+/g,' ').trim();}
function pidNameOf(d){const D=pidTags[d.id]||{};let ns=(D.nm||[]).map(pidNice).filter(Boolean);ns=ns.filter(n=>!ns.some(m=>m!==n&&m.startsWith(n)));
  let blk='';if(ns.length){const m=ns.map(n=>n.match(/^(.*?)\s+-\s+(.+)$/));if(ns.length>1&&m.every(x=>x&&x[1]===m[0][1]))blk=m[0][1]+' - '+m.map(x=>x[2]).join(' / ');else{const ws0=ns[0].split(' ');let k=0;while(k<ws0.length&&ns.every(n=>n.split(' ')[k]===ws0[k]))k++;const lcp=ws0.slice(0,k).join(' ');blk=ns.length>1&&lcp.length>=10?lcp:ns.slice(0,2).join(' / ');}}
  let rt='';(pidList||[]).forEach(x=>{if(x.id===d.id||rt)return;const T=pidTags[x.id];if(T&&T.refs)Object.values(T.refs).forEach(r=>{if(!rt&&r.title&&pidHasDoc(d,r.doc))rt=pidNice(r.title.replace(/^[A-Z]{2,3}_?\s+(?=P&ID)/,''));});});
  rt=rt.replace(/\bFFC\b(?! \()/,'FFC (Fin Fan Cooler)');const mb=blk.match(/^P&ID\s*-\s*(.+)$/);if(mb&&rt)return rt+' — '+mb[1];if(blk&&blk!=='P&ID')return blk;return rt||'';}
function pidApplyNames(){(pidList||[]).forEach(d=>{if(d.ftitle===undefined)d.ftitle=d.title;const n=d.name||pidNameOf(d);d.title=n||d.ftitle;});}
function pidSelf(D){return (pidList||[]).find(d=>pidTags[d.id]===D);}
// ── isolation review from the tags (rules checked on the Auxiliary Cooling P&ID)
function pidOthers(D){return (pidList||[]).filter(d=>pidTags[d.id]&&pidTags[d.id]!==D).map(d=>({d,D:pidTags[d.id]}));}
function pidPkg(D,t,P,dist){const pw=D.pages[t.p-1];const W=pw[0],H=pw[1];const pt=(x,y)=>({x:x*W,y:y*H});
  const sr=(D.see||[]).filter(a=>a[1]===t.p).map(a=>({n:a[0],...pt(a[2],a[3])})).filter(a=>dist(a,t)<300).sort((a,b)=>dist(a,t)-dist(b,t))[0];
  const keys=[...new Set((D.tp||[]).filter(a=>a[2]===t.p).map(a=>({k:a[0],l:a[1],...pt(a[3],a[4])})).filter(a=>dist(a,t)<750).map(a=>a.k+'|'+a.l))].map(x=>({k:x.split('|')[0],l:x.split('|')[1]}));
  const ref=sr&&D.refs?D.refs[sr.n]:null;if(!ref&&!keys.length)return null;const O=pidOthers(D);
  let o=ref?O.find(x=>pidHasDoc(x.d,ref.doc)):null;if(!o&&keys.length)o=O.find(x=>(x.D.tp||[]).some(a=>keys.some(k=>k.k===a[0])));
  const out={ref,n:sr&&sr.n,keys,o:null,hits:[]};if(!o)return out;out.o=o;const D2=o.D;
  const near=(DD,pg,qx,qy,R)=>{const w=DD.pages[pg-1];const q={x:qx*w[0],y:qy*w[1]};return DD.t.filter(v=>v[2]===pg&&v[1].startsWith('AA')&&['iso','iso_lo','motor','bypass','valve'].includes(pidKind(v[1]))).map(v=>({id:v[0]+v[1],d:Math.hypot((v[3]+v[5])/2*w[0]-q.x,(v[4]+v[6])/2*w[1]-q.y)})).filter(v=>v.d<R).sort((a,b)=>a.d-b.d).map(v=>v.id);};
  keys.forEach(k=>{const own=(D.tp||[]).filter(a=>a[0]===k.k&&a[2]===t.p);const v1=[...new Set(own.flatMap(a=>near(D,a[2],a[3],a[4],120)))];
    const there=(D2.tp||[]).filter(a=>a[0]===k.k);if(!there.length&&v1.length)out.hits.push({k:k.l,p:0,v:v1.slice(0,2)});
    there.forEach(a=>{const v2=near(D2,a[2],a[3],a[4],320);out.hits.push({k:k.l,p:a[2],x:a[3],y:a[4],v:[...new Set([...v2.slice(0,2),...v1.slice(0,1)])]});});});
  const seen=new Set();out.hits=out.hits.filter(h=>{const z=h.k+'|'+h.v.join();if(seen.has(z))return false;seen.add(z);return true;});
  // the package's own isolation valves (same system code as the item) on the pages where its tie-ins are, grouped by the nearest tie-in
  const tpp=(D2.tp||[]).filter(a=>keys.some(k=>k.k===a[0]));const pgs=[...new Set(tpp.map(a=>a[2]))];const grp={};
  pgs.forEach(pg=>{const w=D2.pages[pg-1];const vs=D2.t.filter(v=>v[2]===pg&&v[0]===t.s&&['iso','iso_lo','motor'].includes(pidKind(v[1]))).map(v=>({c:v[1],x:(v[3]+v[5])/2*w[0],y:(v[4]+v[6])/2*w[1]})).sort((a,b)=>a.y-b.y);
    const cl=[];vs.forEach(v=>{const c=cl[cl.length-1];if(c&&v.y-c[c.length-1].y<60)c.push(v);else cl.push([v]);});// valves on the same header line
    cl.forEach(c=>{const cx=c.reduce((s,v)=>s+v.x,0)/c.length,cy=c.reduce((s,v)=>s+v.y,0)/c.length;
      const n=tpp.filter(a=>a[2]===pg).map(a=>({l:a[1].replace(/^.*\//,''),d:Math.hypot((a[3]*w[0]-cx)*0.3,a[4]*w[1]-cy)})).sort((a,b)=>a.d-b.d)[0];if(n)c.forEach(v=>(grp[n.l]=grp[n.l]||new Set()).add(v.c));});});
  out.own=Object.entries(grp).map(([l,v])=>({l,v:[...v].sort()})).sort((a,b)=>b.v.length-a.v.length);
  return out;}
function pidRange(sys,cs){const n=cs.map(c=>[c.slice(0,2),+c.slice(2)]).sort((a,b)=>a[0].localeCompare(b[0])||a[1]-b[1]);const out=[];let st=null,pv=null;
  const f=(p,x)=>p+String(x).padStart(3,'0');n.forEach(([p,x],i)=>{if(st&&p===st[0]&&x===pv+1){pv=x;return;}if(st)out.push(st[1]===pv?sys+f(st[0],pv):`${sys}${f(st[0],st[1])}–${f(st[0],pv)}`);st=[p,x];pv=x;});
  if(st)out.push(st[1]===pv?sys+f(st[0],pv):`${sys}${f(st[0],st[1])}–${f(st[0],pv)}`);return out.join(', ');}
function pidReview(D){const T=D.t.map(a=>({s:a[0],c:a[1],id:a[0]+a[1],p:a[2],k:pidKind(a[1]),x:(a[3]+a[5])/2*D.pages[a[2]-1][0],y:(a[4]+a[6])/2*D.pages[a[2]-1][1]}));
  const ids=new Set(T.map(t=>t.id));(()=>{const me=pidSelf(D);const dk=pidDocKey(me?pidDocOf(me):D.doc);return pidOthers(D).filter(o=>dk&&pidDocKey(pidDocOf(o.d))===dk);})().forEach(o=>o.D.t.forEach(a=>ids.add(a[0]+a[1])));const byP={};T.forEach(t=>(byP[t.p]=byP[t.p]||[]).push(t));const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);const rows=[];const done=new Set();
  const rootOf=new Map();Object.values(byP).forEach(P=>{const ins=P.filter(t=>t.k==='press'),rts=P.filter(t=>t.k==='root');const pr=[];
    ins.forEach(i=>rts.forEach(v=>{const dx=Math.abs(v.x-i.x),dy=Math.abs(v.y-i.y);if(v.s!==i.s){if(dx<45&&dy<160)pr.push({i,v,sc:dx*3+dy+400});return;}if((dx<40&&dy<450)||Math.hypot(dx,dy)<340)pr.push({i,v,sc:dx*3+dy});}));
    pr.sort((a,b)=>a.sc-b.sc);const ui=new Set(),uv=new Set();pr.forEach(x=>{if(ui.has(x.i)||uv.has(x.v))return;ui.add(x.i);uv.add(x.v);rootOf.set(x.i,x.v);});});
  const inTbl=t=>(D.tbl||[]).some(b=>{if(b[0]!==t.p)return false;const w=D.pages[t.p-1];return t.x>b[1]*w[0]&&t.x<b[3]*w[0]&&t.y>b[2]*w[1]&&t.y<b[4]*w[1];});
  T.forEach(t=>{const k=t.k;if(!PID_TY[k]||done.has(t.id+'@'+t.p)||inTbl(t))return;done.add(t.id+'@'+t.p);const P=byP[t.p];const r={p:t.p,kks:t.id,k,res:'',found:'',st:'OK'};
    if(k==='press'){const rv=rootOf.has(t)?[rootOf.get(t)]:[];
      if(rv.length){r.res='Root valve on its impulse line — single isolation for instrument work'+(rv[0].s!==t.s?` (note: the root valve is labelled with system ${rv[0].s}, the instrument with ${t.s} — check the labels on the drawing)`:'');r.found=rv.map(v=>v.id).join(', ');}else{r.res='No root valve next to it on this drawing — check (it may be in a vendor package)';r.st='Check';}}
    else if(k==='temp')r.res='In a thermowell — no process isolation needed to replace it (confirm the thermowell on site)';
    else if(k==='flow')r.res='Flow element in the line — isolated with its line section';
    else if(k==='root')r.res='Root / vent valve';
    else if(k==='drain'){const near=P.filter(v=>v.id!==t.id&&['drain','iso','iso_lo','root'].includes(v.k)&&dist(v,t)<55);r.found=near.map(v=>v.id).join(', ');
      if(near.some(v=>v.k==='drain'))r.res='Two valves in series on the drain';else{r.res='One valve on the drain — check the open end has a cap / plug';r.st='Single isolation';}}
    else if(k==='relief'){const near=P.filter(v=>['iso','iso_lo'].includes(v.k)&&dist(v,t)<70);r.found=near.map(v=>v.id).join(', ');
      const pmp=P.find(v=>v.k==='pump'&&v.s===t.s&&dist(v,t)<320);
      if(near.length&&pmp){r.res=`Relief valve on the discharge of pump ${pmp.id} — protects it against a closed discharge valve; it is isolated together with the pump`;}
      else if(near.length){r.res='Isolation valve next to the relief valve — make sure it is locked open';r.st='Check';}else r.res='No isolation under it (correct for safety) — removing it needs the line section isolated and drained';}
    else if(k==='hx'&&(r.pk=pidPkg(D,t,P,dist))){const g=r.pk;const rn=g.ref?`Doc. Ref. ${g.n} (${g.ref.title?g.ref.title+' — ':''}${g.ref.doc})`:'the package P&ID';
      if(!g.o){r.res=`Package drawn on ${rn} — upload that P&ID to check its isolation`;r.found=g.keys.length?'Tie-in points: '+g.keys.map(k=>k.l).join(', '):'';r.st='Check';}
      else{const withV=g.hits.filter(h=>h.v.length);const hp=g.hits.filter(h=>h.p);r.link={id:g.o.d.id,p:(hp.find(h=>h.v.length)||hp[0]||{p:1}).p,tp:(hp.find(h=>h.v.length)||hp[0]||{}).k};const noV=[...new Set(g.hits.filter(h=>!h.v.length).map(h=>h.k.replace(/^.*\//,'')))];
        r.found=g.hits.length?withV.map(h=>`${h.k.replace(/^.*\//,'')}: ${h.v.join(', ')}`).join(' | ')+(noV.length?`${withV.length?' | ':''}No valve at ${noV.join(', ')} (vents / drains / instrument connections — check on the drawing)`:''):'No matching tie-in point found on '+g.o.d.title;
        const own=(g.own||[]).filter(x=>x.v.length);
        if(own.length>=2&&own.every(x=>x.v.length>=2)){r.res=`No single isolation valve at the package tie-in points — each section (bay) has its own inlet and outlet valves on ${g.o.d.title}. One section can be isolated on its own; to isolate the whole unit close all of them, or isolate on the plant side`;
          r.found=own.map(x=>`${x.l}: ${pidRange(t.s,x.v)} (${x.v.length})`).join(' | ');}
        else if(new Set(withV.flatMap(h=>h.v)).size>=2&&withV.length>=2){r.res=`Isolation valves at the package tie-in points — on ${g.o.d.title}`;}else{r.res=`Checked on ${g.o.d.title}: ${withV.length?'only one tie-in point has a valve next to it':'no isolation valve next to the tie-in points'} — confirm on that drawing`;r.st='Check';}}}
    else{let su=[],di=[];if(k==='pump'&&/^\d{2}[A-Z]{2}C\d{2}$/.test(t.s)){const pre=t.s.slice(0,4),n=t.s.slice(5,7);su=[...ids].filter(i=>i.startsWith(pre+'B'+n+'AA0')).sort();di=[...ids].filter(i=>i.startsWith(pre+'A'+n+'AA0')).sort();}
      if(su.length&&di.length){r.found=`Suction: ${su.join(', ')} | Discharge: ${di.join(', ')}`;r.res='Can be isolated — manual valves on the suction and the discharge';}
      else{const R={hx:650,tank:360,pump:470}[k]||260;const vv=P.filter(v=>['iso','iso_lo','motor','bypass'].includes(v.k)&&dist(v,t)<R);const sd={};
        vv.forEach(v=>{const dx=v.x-t.x,dy=v.y-t.y;const s=Math.abs(dx)>=Math.abs(dy)*0.6?(dx<0?'Left':'Right'):(dy<0?'Above':'Below');(sd[s]=sd[s]||new Set()).add(v.id);});
        if(Object.keys(sd).length===1){const s0=Object.keys(sd)[0];const opp={Left:'Right',Right:'Left',Above:'Below',Below:'Above'}[s0];
          P.filter(v=>['iso','iso_lo','motor'].includes(v.k)&&v.s===t.s&&dist(v,t)>=R&&dist(v,t)<900).forEach(v=>{const dx=v.x-t.x,dy=v.y-t.y;const s=(Math.abs(dy)<45)?(dx<0?'Left':'Right'):(Math.abs(dx)<45?(dy<0?'Above':'Below'):'');if(s===opp)(sd[s]=sd[s]||new Set()).add(v.id);});}
        r.found=Object.entries(sd).map(([s,v])=>s+': '+[...v].sort().join(', ')).join(' | ');const n=Object.keys(sd).length;
        const same=[...new Set(vv.filter(v=>v.s===t.s).map(v=>v.id))];
        if(n>=2)r.res='Isolation valves on both sides';else if(same.length>=2&&k!=='pump')r.res='Isolation valves around it on its own lines ('+same.length+') — the label sits to one side of the equipment; confirm the inlet and the outlet on the drawing';else{r.res=n?'Isolation valve found on one side only — check on the drawing (it may be a vendor package)':'No isolation valve near it on this drawing — check (it may be on a vendor P&ID)';r.st='Check';}}}
    rows.push(r);});
  const ord=Object.keys(PID_TY);rows.sort((a,b)=>ord.indexOf(a.k)-ord.indexOf(b.k)||a.p-b.p||a.kks.localeCompare(b.kks));return rows;}
// ── page
async function opRenderPid(){const B=opEl('op-body');const E=escapeHtml;const ce=opCanEnter();
  if(pidOpen)return pidRenderReview();
  B.innerHTML='<div class="mr-note" style="padding:20px">Loading the drawings…</div>';await pidLoadList(true);pidAllLoaded=false;await pidLoadAll();if(opPage!=='pid')return;
  if(ce&&pidList.some(d=>pidTags[d.id]&&(pidTags[d.id].v||1)<5)){B.innerHTML='<div class="mr-note" style="padding:20px">Updating the drawings — reading vertical KKS labels and linking drawings (one time)…</div>';for(const d of pidList){if(pidTags[d.id]&&(pidTags[d.id].v||1)<5){try{const D=await pidAnalyse(await pidDoc(d.id));await pidPutSet('pid:'+d.id,D);pidTags[d.id]=D;}catch(e){console.warn('re-read',e);}}}pidApplyNames();if(opPage!=='pid')return;}
  const cards=await Promise.all(pidList.map(async d=>{const T=await pidLoadTags(d.id);const rv=T?pidReview(T):[];const n={OK:0,'Single isolation':0,Check:0};rv.forEach(r=>n[r.st]++);
    return `<div class="pid-c"><div class="pid-ct"><b>${E(d.title||d.file||'P&ID')}</b><small>${E(d.doc||'')}${d.doc?' · ':''}${d.pages||'?'} sheet${d.pages>1?'s':''} · ${T?T.t.length:0} KKS tags</small></div>
      <div class="pid-cn"><span class="ok">${n.OK} OK</span><span class="sg">${n['Single isolation']} single isolation</span><span class="ck">${n.Check} to check</span></div>
      <div class="pid-cb"><button type="button" class="dl-btn" onclick="pidView('${d.id}')">Open drawing</button><button type="button" class="btn primary sm" onclick="pidOpen='${d.id}';pidFil={st:'',ty:'',q:''};opRenderPid()">Isolation review</button>
      <button type="button" class="dl-btn" onclick="pidExport('${d.id}',this)">Excel</button>${ce?`<button type="button" class="dl-btn" onclick="pidReread('${d.id}',this)" title="Read the drawing again">Re-read</button><button type="button" class="dl-btn" onclick="pidRename('${d.id}')" title="Give the drawing your own name">Rename</button><button type="button" class="dl-btn pid-del" onclick="pidRemove('${d.id}')" title="Remove from the list — the file is kept">Remove</button>`:''}</div>
      ${(()=>{const P=[];(pidList||[]).forEach(x=>{const X=pidTags[x.id];if(x.id===d.id||!X||!X.refs)return;Object.entries(X.refs).forEach(([n,r])=>{if(pidHasDoc(d,r.doc))P.push(`${E(x.title)} (Doc. Ref. ${n})`);});});return P.length?`<div class="pid-meta">Linked from: ${P.join(', ')}</div>`:'';})()}
      ${T&&T.refs&&Object.keys(T.refs).length?(()=>{const R=Object.entries(T.refs);const up=R.filter(([n,r])=>pidList.some(x=>x.id!==d.id&&pidHasDoc(x,r.doc)));return `<div class="pid-meta">References: ${R.length} drawings listed · <b>${up.length} uploaded</b>${up.length?' ('+up.map(([n,r])=>'Ref. '+n+' '+E(pidNice((r.title||'').replace(/^[A-Z]{2,3}_?\s+(?=P&ID)/,''))||r.doc)).join(', ')+')':''}</div>`;})():''}
      ${T&&pidDocOf(d)&&pidList.some(x=>x.id!==d.id&&pidDocKey(pidDocOf(x))===pidDocKey(pidDocOf(d)))?`<div class="pid-meta"><b>Combined</b> with ${pidList.filter(x=>x.id!==d.id&&pidDocKey(pidDocOf(x))===pidDocKey(pidDocOf(d))).map(x=>E(x.title)).join(', ')} — same drawing number</div>`:''}
      <div class="pid-meta">Uploaded ${E(d.at?new Date(d.at).toLocaleDateString('en-GB',{day:'2-digit',month:'short',year:'numeric'}):'')} by ${E(d.by||'')}</div></div>`;}));
  B.innerHTML=`<div class="dl-bar co-bar"><h1>P&amp;ID</h1><span class="dl-sub">Upload a drawing — every KKS is read with its place, and each item gets an isolation check</span>
      ${ce?`<div class="evx-act"><span class="mr-note" id="pid-up-st"></span><label class="btn primary" style="cursor:pointer">＋ Upload P&amp;ID (PDF)<input type="file" accept="application/pdf,.pdf" multiple hidden onchange="pidUpload(this)"></label></div>`:''}</div>
    <div class="dl-flt"><input type="search" id="pid-q" placeholder="Find a KKS on all drawings… e.g. 00PGC01AP001 or PGB01 AA001" style="min-width:340px" onkeydown="if(event.key==='Enter')pidFindAsk(this.value)"><button type="button" class="dl-btn" onclick="pidFindAsk(document.getElementById('pid-q').value)">Find</button><span class="dl-sub" id="pid-fr"></span></div>
    ${pidList.length?`<div class="pid-grid">${cards.join('')}</div>`:`<section class="dl-card"><div class="td-pad"><b>No P&amp;ID uploaded yet.</b><div class="mr-note" style="margin-top:6px">Upload the PDF exactly as issued (text inside, not a scan). The site reads the KKS tags, the valves around each item and builds the isolation review. Nothing is sent outside — the reading happens in your browser.</div></div></section>`}`;}
async function pidUpload(inp){const files=[...inp.files];inp.value='';if(!files.length)return;const st=opEl('pid-up-st');const L=await isPdfLib();
  for(const [i,f] of files.entries()){try{st.textContent=`Reading ${f.name}…`;const buf=await f.arrayBuffer();const pdf=await L.getDocument({data:new Uint8Array(buf.slice(0))}).promise;
      const D=await pidAnalyse(pdf,(p,n)=>{st.textContent=`${i+1}/${files.length} · reading sheet ${p} of ${n}…`;});
      if(!D.t.length&&!confirm(`No KKS tags were found in “${f.name}” — it may be a scanned drawing. Upload it anyway (it can still be opened)?`))continue;
      st.textContent='Uploading the file…';const id=Date.now().toString(36)+Math.random().toString(36).slice(2,5);
      const ref=await sbUploadBlob(FILES_BUCKET,'pid/'+id+'/'+sbSafeName(f.name),new Blob([buf],{type:'application/pdf'}),p=>{st.textContent=`Uploading ${Math.round(p*100)}%…`;});
      const nice=pidTitle(f.name);
      await pidPutSet('pid:'+id,D);pidTags[id]=D;await pidLoadList(true);
      const list=(await pidGetSet('pid_index'))||[];list.push({id,title:nice,file:f.name,doc:D.doc,pages:D.pages.length,ref,by:currentUser?.name||'',at:new Date().toISOString()});await pidPutSet('pid_index',list);
      showToast(`${nice}: ${D.t.length} KKS tags read ✓`,'success');}
    catch(e){showToast('Could not add '+f.name+': '+e.message,'error');}}
  st.textContent='';pidAllLoaded=false;opRenderPid();}
function pidTitle(fn){const t0=pidTitle0(fn);if(/^P&ID(\s+\d+)?$/.test(t0)){const m=String(fn||'').match(PID_DOCRX);if(m)return m[0].replace(/_-/,'-')+(String(fn).match(PID_DOCRX.source?new RegExp(PID_DOCRX.source+'-(\\d{1,3})','i'):/$^/)||[])[1]?.replace(/^/,' Rev ').concat(' P&ID')||m[0]+' P&ID';}return t0;}
function pidTitle0(fn){let n=String(fn||'').replace(/\.pdf$/i,'');const m=n.match(/(P&?ID[_\s-].*)$/i);if(m)n=m[1];n=n.replace(/[_]+/g,' ').replace(/\s+/g,' ').trim().replace(/^P&?ID\b/i,'P&ID');
  return n.split(' ').map(w=>/^P&ID$/.test(w)||/\d/.test(w)&&w.length>3?w:w.charAt(0).toUpperCase()+w.slice(1).toLowerCase()).join(' ')||fn;}
async function pidReread(id,btn){const d=pidList.find(x=>x.id===id);if(!d)return;const t=btn.textContent;btn.disabled=true;btn.textContent='Reading…';
  try{const pdf=await pidDoc(id);const D=await pidAnalyse(pdf,(p,n)=>{btn.textContent=`${p}/${n}…`;});await pidPutSet('pid:'+id,D);pidTags[id]=D;showToast(`${D.t.length} KKS tags read ✓`,'success');opRenderPid();}
  catch(e){showToast('Could not read it: '+e.message,'error');btn.disabled=false;btn.textContent=t;}}
async function pidRename(id){const d=(pidList||[]).find(x=>x.id===id);if(!d)return;const v=prompt('Name for this drawing (leave empty to use the name read from the drawing):',d.name||d.title||'');if(v===null)return;
  const list=(await pidGetSet('pid_index'))||[];const x=list.find(y=>y.id===id);if(!x)return;x.name=v.trim()||undefined;if(!x.name)delete x.name;await pidPutSet('pid_index',list);showToast('Name saved ✓','success');opRenderPid();}
async function pidRemove(id){if(!confirm('Remove this drawing from the list? The file and its index are kept and can be restored.'))return;const list=(await pidGetSet('pid_index'))||[];const d=list.find(x=>x.id===id);if(d){d.deleted_at=new Date().toISOString();d.deleted_by=currentUser?.name||'';}await pidPutSet('pid_index',list);opRenderPid();}
async function pidDoc(id){if(pidDocs[id])return pidDocs[id];const d=(pidList||await pidLoadList()).find(x=>x.id===id);if(!d)throw new Error('Drawing not found');const L=await isPdfLib();const url=await sbFileUrl(d.ref);pidDocs[id]=await L.getDocument({url}).promise;return pidDocs[id];}
// ── isolation review table
async function pidRenderReview(){const B=opEl('op-body');const E=escapeHtml;const id=pidOpen;await pidLoadAll();const d=(pidList||[]).find(x=>x.id===id);const T=await pidLoadTags(id);const rv=await pidLoadRev(id);
  if(!d||!T){pidOpen=null;return opRenderPid();}const rows=pidReview(T);const ce=opCanEnter();
  const n={};rows.forEach(r=>{n[r.k]=n[r.k]||{a:0,OK:0,'Single isolation':0,Check:0};n[r.k].a++;n[r.k][r.st]++;});
  const f=pidFil;const q=f.q.toLowerCase();const L=rows.filter(r=>(!f.st||r.st===f.st)&&(!f.ty||r.k===f.ty)&&(!q||(r.kks+' '+r.found+' '+r.res).toLowerCase().includes(q)));
  const tot=s=>rows.filter(r=>r.st===s).length;
  B.innerHTML=`<div class="dl-bar co-bar"><button type="button" class="dl-btn" onclick="pidOpen=null;opRenderPid()">‹ Drawings</button><h1>Isolation review</h1><span class="dl-sub">${E(d.title)}${d.doc?' · '+E(d.doc):''}</span>
      <div class="evx-act"><button type="button" class="dl-btn" onclick="pidView('${id}')">Open drawing</button><button type="button" class="btn primary sm" onclick="pidExport('${id}',this)">Export to Excel</button></div></div>
    <div class="pid-sum">${Object.keys(PID_TY).filter(k=>n[k]).map(k=>`<button type="button" class="pid-s${f.ty===k?' on':''}" onclick="pidFil.ty=pidFil.ty==='${k}'?'':'${k}';pidRenderReview()"><b>${n[k].a}</b><span>${PID_TY[k]}</span><i>${n[k].Check?`<em class="ck">${n[k].Check} check</em>`:''}${n[k]['Single isolation']?`<em class="sg">${n[k]['Single isolation']} single</em>`:''}${!n[k].Check&&!n[k]['Single isolation']?'<em class="ok">all OK</em>':''}</i></button>`).join('')}</div>
    <div class="dl-flt"><div class="dl-sw">${[['','All · '+rows.length],['Check','Check · '+tot('Check')],['Single isolation','Single isolation · '+tot('Single isolation')],['OK','OK · '+tot('OK')]].map(([k,l])=>`<button type="button" class="${f.st===k?'on':''}" onclick="pidFil.st='${k}';pidRenderReview()">${l}</button>`).join('')}</div>
      <input type="search" placeholder="Filter by KKS or text…" value="${E(f.q)}" oninput="pidFil.q=this.value;clearTimeout(window._pq);window._pq=setTimeout(()=>{pidRenderReview().then(()=>{const s=document.querySelector('.pid-rq');if(s){s.focus();s.setSelectionRange(s.value.length,s.value.length);}})},300)" class="pid-rq">
      <span class="dl-sub">${L.length} shown${f.ty?' · '+PID_TY[f.ty]:''}</span></div>
    <div class="dl-sub co-tip">Automatic first check from the drawing — confirm each line in the last column. It does not replace the isolation procedure or the Isolation Authority. Valve codes on this type of drawing: AA0xx manual isolation · AA1xx bypass · AA2xx control · AA3xx motor-operated · AA5xx drain · AA7xx instrument root · AA8xx isolation (locked open) · AA9xx relief.</div>
    <section class="dl-card"><div class="dl-tw"><table class="dl-t pid-t"><thead><tr><th>Sheet</th><th>KKS</th><th>Item</th><th>Result from the drawing</th><th>Valves found</th><th>Status</th><th>Engineer check</th></tr></thead><tbody>
    ${L.slice(0,400).map(r=>{const c=rv[r.kks+'@'+r.p]||{};return `<tr><td>${r.p-1}</td><td><a href="#" onclick="pidView('${id}','${r.kks}',${r.p});return false" class="pid-k">${E(r.kks)}</a></td><td>${PID_TY[r.k]}</td><td>${E(r.res)}</td><td class="pid-f">${E(r.found||'—')}</td><td><span class="pid-st ${r.st==='OK'?'ok':r.st==='Check'?'ck':'sg'}">${r.st}</span></td>
      <td>${ce?`<select onchange="pidSetChk('${id}','${r.kks}@${r.p}','c',this.value)"><option value="">—</option>${PID_CHK.map(o=>`<option${c.c===o?' selected':''}>${o}</option>`).join('')}</select><input placeholder="remark" value="${E(c.r||'')}" oninput="pidSetChk('${id}','${r.kks}@${r.p}','r',this.value)">`:E((c.c||'')+(c.r?' · '+c.r:''))}</td></tr>`;}).join('')}
    </tbody></table></div>${L.length>400?`<div class="td-pad mr-note">Showing 400 of ${L.length} — use the filters, or Export to Excel for all.</div>`:''}</section>`;}
function pidSetChk(id,key,f,v){const rv=pidRevs[id]||(pidRevs[id]={});const c=rv[key]||(rv[key]={});c[f]=v;c.by=currentUser?.name||'';c.at=new Date().toISOString();if(!c.c&&!c.r)delete rv[key];
  clearTimeout(pidSaveT);pidSaveT=setTimeout(()=>pidPutSet('pidrev:'+id,rv).catch(e=>showToast('Could not save the check: '+e.message,'error')),900);}
// ── drawing viewer (open a KKS: right sheet, zoomed, highlighted)
let pidV={id:null,p:1,z:0,hl:null};
async function pidView(id,kks,page,tp){const d=(pidList||await pidLoadList()).find(x=>x.id===id);if(!d)return;await pidLoadAll();const T=await pidLoadTags(id);
  let hl=null;if(kks){const k=pidNorm(kks);const m=(T?.t||[]).filter(a=>a[0]+a[1]===k);hl=m.find(a=>!page||a[2]===page)||m[0]||null;}
  if(!hl&&tp&&T&&T.tp){const k=pidTpKey(tp);const a=T.tp.find(x=>x[0]===k&&(!page||x[2]===page))||T.tp.find(x=>x[0]===k);if(a)hl=['TP '+a[1],'',a[2],a[3]-0.004,a[4]-0.012,a[3]+0.06,a[4]+0.004];}
  pidV={id,p:hl?hl[2]:(page||(T&&T.pages.length>1?2:1)),z:hl?1.1:0,hl};
  const E=escapeHtml;const bg=dsModal('pid-bg',`<span class="pid-vt">${E(d.title)}</span>`,`<div class="pid-vb"><div class="pid-tool"><button type="button" class="dl-btn" onclick="pidGoP(-1)">‹</button><select id="pid-pg" onchange="pidV.p=+this.value;pidV.hl=null;pidDraw()">${(T?T.pages:[[0,0]]).map((_,i)=>`<option value="${i+1}">Sheet ${i} ${i?'':'(cover)'}</option>`).join('')}</select><button type="button" class="dl-btn" onclick="pidGoP(1)">›</button>
      <span class="pid-sp"></span><button type="button" class="dl-btn" onclick="pidZoom(-1)">−</button><button type="button" class="dl-btn" onclick="pidV.z=0;pidDraw()">Fit</button><button type="button" class="dl-btn" onclick="pidZoom(1)">+</button>
      <input type="search" id="pid-vq" placeholder="KKS on this drawing…" onkeydown="if(event.key==='Enter')pidViewFind(this.value)"></div>
      <div class="pid-sc" id="pid-sc"><div class="pid-pg" id="pid-pw"><canvas id="pid-cv"></canvas><div id="pid-hl" class="pid-hl" hidden></div></div></div><div class="pid-info" id="pid-info">${hl?'':'Tap a KKS on the drawing to see what it is.'}</div></div>`,'',1600);
  bg.querySelector('.modal').classList.add('pid-modal');opEl('pid-cv').onclick=pidClick;await pidDraw();}
function pidGoP(d){const T=pidTags[pidV.id];const n=T?T.pages.length:1;pidV.p=Math.min(n,Math.max(1,pidV.p+d));pidV.hl=null;pidDraw();}
function pidZoom(d){const sc=opEl('pid-sc');const base=pidV.zb||0.4;const cur=pidV.z||base;pidV.z=Math.min(1.6,Math.max(base,cur*(d>0?1.4:1/1.4)));pidDraw(true);}
async function pidDraw(keepCenter){const id=pidV.id;const sel=opEl('pid-pg');if(sel)sel.value=pidV.p;const info=opEl('pid-info');const sc=opEl('pid-sc'),cv=opEl('pid-cv'),hl=opEl('pid-hl');if(!cv)return;
  try{const pdf=await pidDoc(id);const pg=await pdf.getPage(pidV.p);const vp0=pg.getViewport({scale:1});const fit=Math.max(0.15,(sc.clientWidth-8)/vp0.width);pidV.zb=fit;const z=pidV.z||fit;
    const cx=keepCenter?(sc.scrollLeft+sc.clientWidth/2)/(cv.clientWidth||1):0.5,cy=keepCenter?(sc.scrollTop+sc.clientHeight/2)/(cv.clientHeight||1):0.5;
    const dpr=Math.min(window.devicePixelRatio||1,z>0.9?1:2);const vp=pg.getViewport({scale:z*dpr});cv.width=vp.width;cv.height=vp.height;cv.style.width=vp.width/dpr+'px';cv.style.height=vp.height/dpr+'px';
    if(pidV.task){try{pidV.task.cancel();}catch(e){}}pidV.task=pg.render({canvasContext:cv.getContext('2d'),viewport:vp});await pidV.task.promise.catch(()=>{});
    const W=vp.width/dpr,H=vp.height/dpr;
    if(pidV.hl&&pidV.hl[2]===pidV.p){const a=pidV.hl;Object.assign(hl.style,{left:a[3]*W-8+'px',top:a[4]*H-8+'px',width:(a[5]-a[3])*W+16+'px',height:(a[6]-a[4])*H+16+'px'});hl.hidden=false;
      sc.scrollTo({left:(a[3]+a[5])/2*W-sc.clientWidth/2,top:(a[4]+a[6])/2*H-sc.clientHeight/2});pidInfo(a);}
    else{hl.hidden=true;if(keepCenter)sc.scrollTo({left:cx*W-sc.clientWidth/2,top:cy*H-sc.clientHeight/2});}}
  catch(e){if(info)info.textContent='Could not open the drawing: '+e.message;}}
function pidInfo(a){const info=opEl('pid-info');if(!info)return;if(!a[1]){info.innerHTML=`<b>${escapeHtml(a[0])}</b> · tie-in point with the main P&amp;ID`;return;}const id=a[0]+a[1];const k=pidKind(a[1]);const T=pidTags[pidV.id];let res='';
  try{const r=pidReview(T).find(r=>r.kks===id&&r.p===a[2]);if(r)res=` — <span class="pid-st ${r.st==='OK'?'ok':r.st==='Check'?'ck':'sg'}">${r.st}</span> ${escapeHtml(r.res)}${r.found?' · '+escapeHtml(r.found):''}`;}catch(e){}
  let lk='';try{const r=pidReview(T).find(r=>r.kks===id&&r.p===a[2]);if(r&&r.link&&r.link.p)lk=` <button type="button" class="pid-lnk" onclick="pidView('${r.link.id}',null,${r.link.p},'${escapeHtml(r.link.tp||'')}')">Open the package P&amp;ID at ${escapeHtml(r.link.tp||'the tie-in')} ↗</button>`;else if(r&&r.pk&&r.pk.ref&&!r.pk.o)lk=` <span class="pid-st ck">Upload ${escapeHtml(r.pk.ref.doc)}</span>`;}catch(e){}
  info.innerHTML=`<b>${escapeHtml(id)}</b> · ${escapeHtml(PID_TY[k]||PID_VK[k]||'Item')} · sheet ${a[2]-1}${res}${lk}`;}
function pidClick(ev){const cv=ev.currentTarget;const r=cv.getBoundingClientRect();const x=(ev.clientX-r.left)/r.width,y=(ev.clientY-r.top)/r.height;const T=pidTags[pidV.id];if(!T)return;
  let best=null;T.t.forEach(a=>{if(a[2]!==pidV.p)return;const dx=Math.max(a[3]-x,0,x-a[5])*r.width,dy=Math.max(a[4]-y,0,y-a[6])*r.height;const d=Math.hypot(dx,dy);if(d<22&&(!best||d<best.d))best={d,a};});
  if(best){pidV.hl=best.a;const hl=opEl('pid-hl');const W=r.width,H=r.height,a=best.a;Object.assign(hl.style,{left:a[3]*W-8+'px',top:a[4]*H-8+'px',width:(a[5]-a[3])*W+16+'px',height:(a[6]-a[4])*H+16+'px'});hl.hidden=false;pidInfo(a);}}
function pidViewFind(q){const k=pidNorm(q);const T=pidTags[pidV.id];if(!k||!T)return;const m=T.t.filter(a=>(a[0]+a[1]).includes(k));if(!m.length){opEl('pid-info').textContent=`“${q}” is not on this drawing.`;return;}
  pidV.hl=m.find(a=>a[2]===pidV.p)||m[0];pidV.p=pidV.hl[2];pidV.z=Math.max(pidV.z||0,1.1);pidDraw();if(m.length>1)setTimeout(()=>{const i=opEl('pid-info');if(i)i.innerHTML+=` · <i>${m.length} matches</i>`;},400);}
// find a KKS on every drawing (from the P&ID page, global search, tickets, running hours)
async function pidFind(kks){const k=pidNorm(kks);if(!k)return [];await pidLoadAll();const out=[];(pidList||[]).forEach(d=>{const T=pidTags[d.id];if(!T)return;T.t.forEach(a=>{const id=a[0]+a[1];if(id.includes(k))out.push({d,a,id});});});return out;}
async function pidFindAsk(q){const fr=opEl('pid-fr');if(fr)fr.textContent='Searching…';const m=await pidFind(q);
  if(!m.length){if(fr)fr.textContent=`“${q}” was not found on the uploaded drawings.`;else showToast(`${q} is not on the uploaded P&IDs`,'error');return;}
  const ex=m.filter(x=>x.id===pidNorm(q));const pick=(ex.length?ex:m)[0];if(fr)fr.textContent=m.length>1?`${m.length} matches — showing ${pick.id}`:'';pidView(pick.d.id,pick.id,pick.a[2]);}
async function pidKksLinks(text){const out=[];const ks=String(text||'').toUpperCase().match(/\b\d{2}\s?[A-Z]{3}\s?\d{2}\s?[A-Z]{2}\s?\d{3}\b/g)||[];for(const k of ks){const m=await pidFind(k);if(m.length)out.push(pidNorm(k));}return [...new Set(out)];}
// ── Excel
async function pidExport(id,btn){const t=btn&&btn.textContent;if(btn){btn.disabled=true;btn.textContent='Preparing…';}
  try{const ExcelJS=await loadLib('excel');const d=pidList.find(x=>x.id===id);const T=await pidLoadTags(id);const rv=await pidLoadRev(id);const rows=pidReview(T);const wb=new ExcelJS.Workbook();const NAVY='FF1F3864';
    const s=wb.addWorksheet('Summary');s.getCell('A1').value=`Isolation review — ${d.title}${d.doc?' ('+d.doc+')':''}`;s.getCell('A1').font={name:'Arial',size:14,bold:true,color:{argb:NAVY}};
    s.getCell('A2').value=`Automatic first check from the drawing, ${new Date().toLocaleDateString('en-GB')} — every line needs the engineer's confirmation. It does not replace the isolation procedure.`;s.getCell('A2').font={name:'Arial',size:9,italic:true,color:{argb:'FF64748B'}};
    const hd=['Item type','Items','OK','Single isolation','Check'];hd.forEach((h,i)=>{const c=s.getCell(4,i+1);c.value=h;c.font={name:'Arial',bold:true,color:{argb:'FFFFFFFF'}};c.fill={type:'pattern',pattern:'solid',fgColor:{argb:NAVY}};});
    let r=5;Object.keys(PID_TY).forEach(k=>{const L=rows.filter(x=>x.k===k);if(!L.length)return;s.getRow(r).values=[PID_TY[k],L.length,L.filter(x=>x.st==='OK').length,L.filter(x=>x.st==='Single isolation').length,L.filter(x=>x.st==='Check').length];s.getRow(r).font={name:'Arial',size:10};r++;});
    s.getRow(r).values=['Total',{formula:`SUM(B5:B${r-1})`},{formula:`SUM(C5:C${r-1})`},{formula:`SUM(D5:D${r-1})`},{formula:`SUM(E5:E${r-1})`}];s.getRow(r).font={name:'Arial',bold:true};
    s.getColumn(1).width=32;[2,3,4,5].forEach(i=>s.getColumn(i).width=16);
    const w=wb.addWorksheet('Items');const H=['Sheet','KKS','Item type','Result from the drawing','Valves found','Status','Engineer check','Remarks','Checked by'];
    w.getRow(1).values=H;w.getRow(1).eachCell(c=>{c.font={name:'Arial',bold:true,color:{argb:'FFFFFFFF'}};c.fill={type:'pattern',pattern:'solid',fgColor:{argb:NAVY}};c.alignment={wrapText:true,vertical:'middle'};});
    rows.forEach((x,i)=>{const c=rv[x.kks+'@'+x.p]||{};const row=w.getRow(i+2);row.values=[x.p-1,x.kks,PID_TY[x.k],x.res,x.found||'',x.st,c.c||'',c.r||'',c.by||''];row.font={name:'Arial',size:10};row.alignment={vertical:'top',wrapText:true};
      row.getCell(6).font={name:'Arial',size:10,bold:true,color:{argb:x.st==='OK'?'FF15803D':x.st==='Check'?'FFB91C1C':'FFB45309'}};row.getCell(7).fill={type:'pattern',pattern:'solid',fgColor:{argb:'FFFFF2CC'}};
      row.getCell(7).dataValidation={type:'list',allowBlank:true,formulae:['"'+PID_CHK.join(',')+'"']};});
    [8,17,24,56,46,15,18,30,18].forEach((wd,i)=>w.getColumn(i+1).width=wd);w.views=[{state:'frozen',xSplit:2,ySplit:1}];w.autoFilter={from:'A1',to:'I1'};
    const buf=await wb.xlsx.writeBuffer();const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([buf],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}));a.download=`Isolation_Review_${(d.doc||d.title).replace(/[^\w-]+/g,'_')}.xlsx`;document.body.appendChild(a);a.click();a.remove();showToast('Excel file ready ✓','success');}
  catch(e){showToast('Could not export: '+e.message,'error');}finally{if(btn){btn.disabled=false;btn.textContent=t;}}}
