"""Generate an offline overview with synthetic data. Never package the project configuration."""
from pathlib import Path
import sys
root=Path(__file__).resolve().parent
app=(root.parents[1]/'wwmc.html').read_text()
helpers='\n'.join(x for x in app.splitlines() if x.startswith(('function escapeHtml(v){return','function opAdd(','function opISO(','function opNum(','function opShown(','function dpcIsGross(','function dpcVal(','function dpcPrev(','function opDays(','const DPC_NET=','const OP_LEGACY=')))
helpers+='\n'+app[app.index('function opMDay('):app.index('// diesel used =')]
preview="""<!doctype html><html lang="en"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'">
<title>CORE | Offline preview</title>
<style>body{font:15px Arial,sans-serif;background:white;color:#183960;margin:0}header{background:#16365c;color:white;padding:18px 4%;display:flex;align-items:center;justify-content:space-between;gap:10px}main{max-width:1160px;margin:24px auto;padding:0 3%}#note{padding:14px;background:#fff5da;border-left:4px solid #cf8a14;margin:12px 0}button{cursor:pointer}#mode{font:inherit;padding:8px;border-radius:6px;border:1px solid #bccddd}
"""+(root/'overview.css').read_text()+"""</style>
<header><b>CORE &nbsp; / &nbsp; QAS2</b><span>OFFLINE PREVIEW</span></header>
<main><p dir="rtl" lang="ar">معاينة ببيانات وهمية فقط. اختر حالة مختلفة لتجربة المؤشرات. فتح الأقسام متاح داخل النظام.</p>
<select id="mode" aria-label="Sample scenario"><option value="all">Sample day</option><option value="missing">Incomplete readings</option><option value="zero">No generation</option></select>
<div id="note" role="status">Sample data only · No connection to the plant</div>
<section id="plant-summary"></section></main><script>
"""+helpers+'\n'+(root/'overview.js').read_text()+"""
const currentUser={},isAdmin=()=>true,opDirty=false;
let opPage='',opDate='';
function switchTab(t){
  document.getElementById('note').textContent='In CORE this opens '+(t==='ops'?opPage:t)+'. This preview stays offline.';
}
async function sbFetch(q){
 const mode=document.getElementById('mode').value;
 const sample={'PG-GT11':1860,'PG-GT12':1250,'PG-GT13':0,'PG-ST21':0,'PG-ST22':0,'PG-NET':2970,'FG-CONS':685000,'DOT-1':8.41,'DOT-2':7.68};
 const codes=Object.keys(sample);
 const day=q.split('lte.').pop().split('&')[0];
 const n={'qas2_daily_reports':8,'qas2_issues':3,'qas2_op_events':1,'qas2_mr_cr_cases':7,'qas2_om_nodes':5};
 const name=q.split('?')[0];
 if(name==='qas2_op_meters')return codes.map(code=>({code,kind:code.startsWith('PG')?'power':code.startsWith('DOT')?'diesel':'fuel',unit:code.startsWith('DOT')?'m':'Nm³',mode:code.startsWith('DOT')?'level':'daily'}));
 if(name==='qas2_op_meter_readings')return codes.filter(k=>!(k==='PG-GT12'&&mode==='missing')).map(k=>({meter_code:k,reading_date:day,value:mode==='zero'&&!k.startsWith('DOT')?0:sample[k]}));
 return Array.from({length:n[name]},()=>({kind:'Trip',equipment:'GT13'}));
}
document.getElementById('mode').onchange=()=>plantSummary.show(true);
plantSummary.show(true);
</script></html>"""
assert 'supabase.co' not in preview and 'SB_KEY' not in preview and 'fetch(' not in preview
Path(sys.argv[1]).write_text(preview)
