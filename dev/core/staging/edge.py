from pathlib import Path
import sys
root=Path(__file__).resolve().parents[3]/'supabase/functions'
name=sys.argv[1]
assert name in ('cr-ai','cr-push')
src=(root/name/'index.ts').read_text().replace('import { coreMember } from "../_shared/core.ts";',(root/'_shared/core.ts').read_text().replace('!rows[0].id)',"!rows[0].id || rows[0].role==='viewer')"))
src=src.replace('https://offline.invalid','http://localhost:8765,http://127.0.0.1:8765')
if name=='cr-push':
    a=src.index('const getSet=')
    b=src.index('// Only the caller',a)
    src=src[:a]+'''async function getSet(key:string){
      const r=await fetch(SB+'/rest/v1/stage_sets?dataset=eq.qas2_op_settings&select=payload',{headers:{apikey:SR,Authorization:'Bearer '+SR}})
      if(!r.ok)return null
      return (await r.json())[0]?.payload?.find((row:any)=>row.key===key)?.value
    }
    '''+src[b:]
    src=src.replace('if(dead)await putSet("push:"+to,subs);','')
    src=src.replace('/qas2/wwmc.html#cr=', '/CORE_Staging.html#cr=')
    src=src.replace('if(!V.pub||!V.priv)', 'if(!V.pub||!V.priv)')
print(src)
