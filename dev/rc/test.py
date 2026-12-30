from playwright.sync_api import sync_playwright
from pathlib import Path
import json
from rehearse import isolated, run
import subprocess
guard=json.loads(subprocess.check_output(['node','index_guard.cjs','../../wwmc.html']))
assert guard["cases"]==28
print("Simulated index reads with separate guard proposal",guard['cases'],flush=True)
from urllib.parse import urlsplit
with sync_playwright() as pw:
 b=pw.chromium.launch(args=['--no-sandbox'])
 results=[]; issues=[]
 for role in ['user','viewer','supervisor','admin']:
  sets=[]
  for src in ['../../wwmc.html','candidate.html']:
   p=b.new_page(service_workers='block',offline=False)
   errors=[]
   p.on('pageerror',lambda e:errors.append(str(e)[:80]))
   def intercept(r):
    u=urlsplit(r.request.url)
    if u.hostname=='isolated.invalid' and u.path=='/':return r.fulfill(body=isolated(Path(src).read_bytes()),content_type='text/html')
    if u.path.startswith('/rest/v1/'):
     users=[dict(id=1,username='dummy',name='Test Account',role=role,active=True)] if u.path.endswith('/qas2_users') and 'password=eq.demo' in u.query else []
     return r.fulfill(json=users,headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*','Access-Control-Allow-Methods':'*'})
    r.abort()
   p.route('**/*',intercept)
   p.goto('https://isolated.invalid/',wait_until='domcontentloaded')
   p.fill('#login-user','dummy')
   for password in ['wrong','demo']:
    p.fill('#login-pass',password)
    p.click('#login-submit-btn')
    p.wait_for_selector('#main-app' if password=='demo' else '#login-error:not(:empty)',timeout=3500)
   state={}
   for w in [390,768,1366]:
    p.set_viewport_size({'width':w,'height':850})
    for s in p.locator('.nav-f>.tab:visible').evaluate_all('(els)=>els.map(e=>e.dataset.sec)'):
     p.locator('.nav-f>[data-sec="'+s+'"]').click(timeout=2500)
     p.wait_for_timeout(120)
     state[str(w)+s]=p.locator('.nav-f>.tab:visible,#subnav button:visible,#op-pages button:visible').evaluate_all('(els)=>els.map(e=>[e.id,e.dataset.sec,e.getAttribute("onclick")])')
     if src=='candidate.html':
      overflow=p.evaluate("Array.from(document.querySelectorAll('.nav-f .tab,#subnav button,#op-pages button')).filter(b=>b.offsetWidth&&(b.getBoundingClientRect().right>innerWidth+1 || b.getBoundingClientRect().left< -1)).length")
      if overflow:issues.append((role,w,s));print('overflow',role,w,s,overflow,flush=True)
      if role=='admin' and w!=768 and s in ['op','pl']:p.screenshot(path=str(w)+s+'.png')
   p.emulate_media(media='print')
   state['print']=p.evaluate("getComputedStyle(document.querySelector('.nav-f')).display")
   sets.append(state)
   print(role,src,len(state),errors[:2],flush=True)
   assert state['print']=='none'
   p.close()
  print('differences', [k for k in sets[0].keys()|sets[1].keys() if sets[0].get(k)!=sets[1].get(k)],flush=True)
  assert sets[0]==sets[1] and len(sets[0])>=10 and not issues,issues
  results.append(sets)
 Path('results.json').write_text(json.dumps(results))
 run(b)
 b.close()
