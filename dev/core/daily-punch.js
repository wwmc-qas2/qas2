// ═════════ DAILY REPORT × PUNCH LIST ═════════
const DRP_OPTS=[['pl_counts','Numbers: raised, closed, still open, overdue, open Priority A',true],['pl_trend','Day-by-day raised vs closed (for periods longer than 1 day)',true],['pl_system','Breakdown by system',true],['pl_priority','Breakdown by priority',false],['pl_raised','List of tickets raised in the period',true],['pl_closed','List of tickets closed in the period',true],['pl_opena','List of all open Priority A tickets',false],['pl_overdue','List of overdue tickets',false]];
function drpRaised(t){return String(t.date||t.created_at||'').slice(0,10);}
function drpClosed(t){return t.date_closed?String(t.date_closed).slice(0,10):'';}
function drpStats(tickets,from,to,people){
  let T=tickets;
  if(people&&people.length){const set=new Set(people.map(p=>String(p).toLowerCase()));T=T.filter(t=>set.has(String(t.raised_by||'').toLowerCase())||set.has(String(t.raised_by_username||'').toLowerCase()));}
  const raised=T.filter(t=>{const d=drpRaised(t);return d>=from&&d<=to;});
  const closed=T.filter(t=>{const d=drpClosed(t);return d&&d>=from&&d<=to;});
  raised.sort((a,b)=>drpRaised(a).localeCompare(drpRaised(b))||String(a.no).localeCompare(String(b.no)));closed.sort((a,b)=>drpClosed(a).localeCompare(drpClosed(b)));
  const openAt=T.filter(t=>{const r=drpRaised(t);if(!r||r>to)return false;const c=drpClosed(t);return t.status!=='CLOSED'||(c&&c>to);});
  const overdueAt=openAt.filter(t=>t.deadline&&String(t.deadline).slice(0,10)<to);
  const openA=openAt.filter(t=>t.priority==='A');
  return {T,raised,closed,openAt,overdueAt,openA,from,to};
}
async function drpPreview(){
  const box=document.getElementById('drp-box');if(!box)return;
  const d=document.getElementById('dr-date')?.value||drToday();
  try{
    const all=await fetchAllTickets(false)||[];
    const s=drpStats(all,d,d);const me=currentUser?drpStats(all,d,d,[currentUser.name,currentUser.username]):null;
    box.innerHTML=`<span class="drp-t">Punch List on ${escapeHtml(d)}</span>
      <span><b>${s.raised.length}</b> raised${me?` (${me.raised.length} by you)`:''}</span><span><b>${s.closed.length}</b> closed</span>
      <span><b>${s.openAt.length}</b> open in total</span><span class="${s.overdueAt.length?'bad':''}"><b>${s.overdueAt.length}</b> overdue</span>
      <span class="drp-note">These numbers are added automatically when you print the report — you choose what to show.</span>`;
  }catch(e){box.innerHTML='';}
}
function drpTable(list,cols){
  if(!list.length)return '<div class="txt" style="color:#6B7280">None.</div>';
  const pr={A:'A',B:'B',C:'C'};
  return `<table class="t"><thead><tr><th style="width:17%">Ticket</th><th style="width:20%">System</th><th style="width:6%">Pri.</th><th>Description</th>${cols.map(c=>`<th style="width:11%">${c[0]}</th>`).join('')}</tr></thead><tbody>${list.map(t=>`<tr><td>${drbEsc(t.no)}</td><td>${drbEsc(t.system_name)}</td><td class="pri${t.priority}">${pr[t.priority]||drbEsc(t.priority)}</td><td>${drbEsc(String(t.description||'').slice(0,160))}</td>${cols.map(c=>`<td>${drbEsc(c[1](t))}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
}
function drpHtml(s,opts,scopeLabel){
  const has=k=>opts.includes(k);let h=`<h2>Punch List ${s.from===s.to?'— '+drbEsc(s.from):'— '+drbEsc(s.from)+' to '+drbEsc(s.to)}${scopeLabel?` <small style="font-weight:400;opacity:.8">(${drbEsc(scopeLabel)})</small>`:''}</h2>`;
  if(has('pl_counts')){
    const net=s.raised.length-s.closed.length;
    h+=`<div class="kpis pl"><div><b>${s.raised.length}</b>Raised</div><div><b>${s.closed.length}</b>Closed</div><div><b>${net>0?'+':''}${net}</b>Net change</div><div><b>${s.openAt.length}</b>Still open</div><div class="${s.overdueAt.length?'bad':''}"><b>${s.overdueAt.length}</b>Overdue</div><div class="${s.openA.length?'bad':''}"><b>${s.openA.length}</b>Open Priority A</div></div>`;
  }
  if(has('pl_trend')&&s.from<s.to){
    const days=[];for(let d=s.from;d<=s.to&&days.length<62;d=drAddDays(d,1))days.push(d);
    const r=days.map(d=>s.raised.filter(t=>drpRaised(t)===d).length),c=days.map(d=>s.closed.filter(t=>drpClosed(t)===d).length);const mx=Math.max(1,...r,...c);
    h+=`<h3>Raised vs closed per day</h3><div class="trend">${days.map((d,i)=>`<div class="tc" title="${d}: ${r[i]} raised, ${c[i]} closed"><div class="bars"><i class="r" style="height:${r[i]*100/mx}%"></i><i class="c" style="height:${c[i]*100/mx}%"></i></div><span>${d.slice(8)}</span></div>`).join('')}</div><div class="tlg"><span class="r">Raised</span><span class="c">Closed</span></div>`;
  }
  if(has('pl_system')){
    const by={};const add=(t,k)=>{const key=(t.system_name||'Unspecified').trim();by[key]=by[key]||{r:0,c:0,o:0};by[key][k]++;};
    s.raised.forEach(t=>add(t,'r'));s.closed.forEach(t=>add(t,'c'));s.openAt.forEach(t=>add(t,'o'));
    const keys=Object.keys(by).sort((a,b)=>(by[b].o-by[a].o)||(by[b].r-by[a].r)).slice(0,25);
    h+=`<h3>By system</h3><table class="t"><thead><tr><th>System</th><th style="width:12%">Raised</th><th style="width:12%">Closed</th><th style="width:12%">Still open</th></tr></thead><tbody>${keys.map(k=>`<tr><td>${drbEsc(k)}</td><td>${by[k].r}</td><td>${by[k].c}</td><td><b>${by[k].o}</b></td></tr>`).join('')||'<tr><td colspan="4">No tickets.</td></tr>'}</tbody></table>`;
  }
  if(has('pl_priority')){
    const row=p=>`<tr><td class="pri${p}">${{A:'A – Safety critical',B:'B – Operational',C:'C – Minor'}[p]}</td><td>${s.raised.filter(t=>t.priority===p).length}</td><td>${s.closed.filter(t=>t.priority===p).length}</td><td><b>${s.openAt.filter(t=>t.priority===p).length}</b></td></tr>`;
    h+=`<h3>By priority</h3><table class="t"><thead><tr><th>Priority</th><th style="width:12%">Raised</th><th style="width:12%">Closed</th><th style="width:12%">Still open</th></tr></thead><tbody>${row('A')+row('B')+row('C')}</tbody></table>`;
  }
  if(has('pl_raised'))h+=`<h3>Tickets raised (${s.raised.length})</h3>`+drpTable(s.raised,[['Raised',drpRaised],['Raised by',t=>t.raised_by||''],['Status',t=>t.status||'']]);
  if(has('pl_closed'))h+=`<h3>Tickets closed (${s.closed.length})</h3>`+drpTable(s.closed,[['Raised',drpRaised],['Closed',drpClosed]]);
  if(has('pl_opena'))h+=`<h3>Open Priority A (${s.openA.length})</h3>`+drpTable([...s.openA].sort((a,b)=>drpRaised(a).localeCompare(drpRaised(b))),[['Raised',drpRaised],['Target',t=>t.deadline||'—']]);
  if(has('pl_overdue'))h+=`<h3>Overdue (${s.overdueAt.length})</h3>`+drpTable([...s.overdueAt].sort((a,b)=>String(a.deadline).localeCompare(String(b.deadline))),[['Target',t=>t.deadline||''],['Raised by',t=>t.raised_by||'']]);
  return h;
}
function drpChoice(){
  const opts=[...document.querySelectorAll('#drb-pl input[type=checkbox]:checked')].map(i=>i.value);
  const on=document.getElementById('drb-pl-on')?.checked;
  const scope=document.getElementById('drb-pl-scope')?.value||'all';
  try{localStorage.setItem('qas2_drb_pl',JSON.stringify({on,opts,scope}));}catch(e){}
  return {on,opts,scope};
}
function drpRenderOptions(){
  const box=document.getElementById('drb-pl');if(!box)return;
  let sv={};try{sv=JSON.parse(localStorage.getItem('qas2_drb_pl')||'{}');}catch(e){}
  document.getElementById('drb-pl-on').checked=sv.on!==false;
  document.getElementById('drb-pl-scope').value=sv.scope||'all';
  box.innerHTML=DRP_OPTS.map(([k,l,def])=>`<label class="drb-opt"><input type="checkbox" value="${k}" ${(sv.opts?sv.opts.includes(k):def)?'checked':''}> ${l}</label>`).join('');
  drpToggle();
}
function drpToggle(){const on=document.getElementById('drb-pl-on').checked;document.getElementById('drb-pl-wrap').style.opacity=on?'1':'.45';document.querySelectorAll('#drb-pl-wrap input,#drb-pl-wrap select').forEach(i=>i.disabled=!on);}
async function drpForReports(reps){
  const p=drpChoice();if(!p.on||!p.opts.length)return {html:'',stats:null,p};
  const dates=reps.map(r=>r.report_date).filter(Boolean).sort();if(!dates.length)return {html:'',stats:null,p};
  const all=await fetchAllTickets(true)||[];
  const people=p.scope==='authors'?[...new Set(reps.flatMap(r=>[r.prepared_by,r.submitted_by_username]).filter(Boolean))]:null;
  const s=drpStats(all,dates[0],dates[dates.length-1],people);
  return {html:drpHtml(s,p.opts,p.scope==='authors'?'tickets raised by the report authors':'all tickets'),stats:s,p};
}
async function drpRegisterTile(reports){
  const el=document.getElementById('drs-pl');if(!el)return;
  const dates=reports.map(r=>r.report_date).filter(Boolean).sort();
  if(!dates.length){el.innerHTML='';return;}
  try{const s=drpStats(await fetchAllTickets(false)||[],dates[0],dates[dates.length-1]);
    el.innerHTML=`<span class="drs-v">${s.raised.length} / ${s.closed.length}</span><span class="drs-l">Punch raised / closed</span><span class="drs-s">${dates[0]===dates[dates.length-1]?dates[0]:dates[0]+' → '+dates[dates.length-1]} · ${s.openAt.length} still open</span>`;}
  catch(e){el.innerHTML='';}
}
