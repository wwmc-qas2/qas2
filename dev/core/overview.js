// Read-only management summary. No changes to Operations' editable state.
const plantSummary = (() => {
  let epoch = 0, stamp = 0, owner;
  const box = () => document.getElementById('plant-summary');
  const E = x => escapeHtml(String(x));
  const riyadh = () => new Date(Date.now()+10800000).toISOString().slice(0,10);
  const metric = (title,value,note,target,flag=false) =>
    `<button type="button" data-go="${target}" class="ps-item ${flag?'ps-flag':''}">
      <span>${E(title)} ↗</span><strong>${E(value)}</strong><small>${E(note)}</small></button>`;
  async function read(query) {
    const rows = await sbFetch(query+'&limit=1000');
    if (!Array.isArray(rows) || rows.length>=1000) throw Error('Incomplete result');
    return rows;
  }
  function energy(meters,rows,day) {
    const active=opShown(meters);
    const value=m=>{
      const c=m && opMDay(rows,m,day);
      return c && c.days===1 && Number.isFinite(c.v) ? c.v : null;
    };
    const fmt=v=>v==null?'—':v.toLocaleString('en-US',{maximumFractionDigits:2});
    const gen=active.filter(dpcIsGross), values=gen.map(value);
    const count=values.filter(x=>x!=null).length;
    const gross=count && count===gen.length?values.reduce((a,b)=>a+b,0):null;
    const net=value(active.find(m=>m.code===DPC_NET));
    const gas=active.find(m=>m.code==='FG-CONS');
    const tanks=active.filter(m=>m.kind==='diesel' && m.mode==='level');
    return metric('Gross generation',fmt(gross),'MWh · '+count+'/'+gen.length+' readings','meters')+
      metric('Net export',fmt(net),'MWh','meters')+
      metric('Auxiliary use',fmt(gross!=null && net!=null?gross-net:null),'MWh · gross less net','meters')+
      metric('Fuel gas',fmt(value(gas)),gas?.unit||'Consumption','meters')+
      tanks.map(m=>metric(m.code,fmt(dpcVal(rows,m.code,day)),(m.unit||'')+' · tank level','meters')).join('');
  }
  function clear(){
    epoch++; stamp=0; owner=null;
    const b=box(); if(b){b.hidden=true;b.replaceChildren();}
  }
  async function show(force=false,day=riyadh()){
    const b=box();
    if(!b || !isAdmin()){clear();return;}
    if(!force && owner===currentUser && Date.now()-stamp<60000)return;
    if(!day || day>riyadh())day=riyadh();
    const token=++epoch;
    owner=currentUser; stamp=Date.now(); b.hidden=false;
    b.innerHTML=`<div class="ps-top"><div><small>QAS2 / COMMISSIONING</small><h2>Plant overview</h2></div>
      <label>Daily readings <input aria-label="Daily readings" type="date" max="${riyadh()}" value="${E(day)}"></label>
      <button type="button" data-go="refresh">Refresh</button></div>
      <div role="status" class="ps-status">Loading records…</div><div class="ps-grid"></div>
      <h3>Current follow-up</h3><div class="ps-grid"></div>`;
    const picker=b.querySelector('input');
    picker.onchange=()=>show(true,picker.value);
    b.onclick=e=>{
      const dest=e.target.closest('button')?.dataset.go;
      if(!dest||!isAdmin())return;
      if(dest==='refresh')return show(true,picker.value);
      if(['om','cr','dailyreport-register'].includes(dest))return switchTab(dest);
      if(opDirty)return switchTab('ops');
      opPage=dest;
      if(dest==='meters')opDate=day;
      switchTab('ops');
    };
    const tasks=[
      ['Daily readings','meters',Promise.all([
        read('qas2_op_meters?select=code,kind,mode,unit,active&order=code.asc'),
        read('qas2_op_meter_readings?select=meter_code,reading_date,value&reading_date=gte.'+opAdd(day,-1)+'&reading_date=lte.'+day)
      ]).then(([m,r])=>energy(m,r,day))],
      ['Daily reports','dailyreport-register',read('qas2_daily_reports?select=id&report_date=eq.'+day)
        .then(r=>metric('Reports submitted',r.length,day,'dailyreport-register'))],
      ['Events','events',read('qas2_op_events?select=equipment,kind&deleted_at=is.null&back_at=is.null')
        .then(r=>{const out=r.filter(x=>['Trip','Forced shutdown','Planned shutdown'].includes(x.kind));
          return metric('Return time missing',out.length,[...new Set(out.map(x=>x.equipment).filter(Boolean))].join(', ')||'Trips and shutdowns','events',out.length>0);})],
      ['Major issues','issues',read('qas2_issues?select=status&status=neq.Resolved')
        .then(r=>metric('Unresolved issues',r.length,'All disciplines','issues',r.length>0))],
      ['CR register','cr',read('qas2_mr_cr_cases?select=status&status=not.in.(Closed,Removed)')
        .then(r=>metric('Open CR cases',r.length,'Monthly register','cr'))],
      ['Overdue CRs','cr',read('qas2_op_settings?select=value&key=eq.crm_index')
        .then(r=>{
          const cases=r[0]?.value;
          if(!Array.isArray(cases))throw Error('Index unavailable');
          const late=cases.filter(c=>!c.del && c.due && c.due<riyadh() && ['With EPC','Submitted','Awaiting Response'].includes(c.status));
          return metric('Overdue CRs',late.length,'With EPC · dated cases','cr',late.length>0);
        })],
      ['O&M library','om',read('qas2_om_nodes?select=status&status=in.(A,N,M)')
        .then(r=>metric('Manual gaps',r.length,'Missing or awaiting receipt / download','om',r.length>0))]
    ];
    const results=await Promise.allSettled(tasks.map(t=>t[2]));
    if(epoch!==token||owner!==currentUser||!isAdmin())return;
    const grids=b.querySelectorAll('.ps-grid');
    results.forEach((result,i)=>{
      grids[i<2?0:1].insertAdjacentHTML('beforeend',result.status==='fulfilled'?result.value:
        metric(tasks[i][0],'—','Unavailable or incomplete',tasks[i][1],true));
    });
    b.querySelector('.ps-status').textContent='Updated '+new Date().toLocaleTimeString('en-GB',{timeZone:'Asia/Riyadh'})+' Riyadh · Recorded data only · — means no confirmed value';
  }
  return {show,clear};
})();
