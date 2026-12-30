"""Build the opt-in layout in memory. No deployment target or network transport."""
from pathlib import Path
from hashlib import sha256
from urllib.parse import urlsplit
import re
import base64

ROOT = Path(__file__).resolve().parent
PIN = '2bbc548f18e0d57c549f7f5ae2d8e1b1e28473b043213a9485df4930d7b444dc'
WIDTHS = [390, 768, 1366]
COUNTS = {'viewer':(7,38,5), 'user':(8,43,5), 'supervisor':(8,59,5), 'admin':(8,69,12)}
HOST = 'isolated.invalid'
PIXEL = base64.b64decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=')

def build(src):
    assert sha256(src).hexdigest() == PIN
    css = (ROOT/'layout.css').read_bytes()
    js = (ROOT/'layout.js').read_bytes()
    for token in (b'fetch(',b'XMLHttpRequest',b'SB_',b'localStorage',b'indexedDB',b'sessionStorage',
                  b'CoreLocal',b'CoreDesk',b'sbFetch',b'submitDailyReport(',b'</script',b'http:',b'https:'):
        assert token not in js+css, token
    block = b'<style media="screen" id="rc-layout">'+css+b'</style>\n<script id="rc-shell">'+js+b'</script>\n'
    left, tag, right = src.rpartition(b'</body>')
    assert tag and len(right)<60 and block not in src
    candidate = left+block+tag+right
    assert candidate.replace(block,b'',1)==src
    print('In-memory layout candidate',sha256(candidate).hexdigest(),'reversed exactly',flush=True)
    return candidate

def isolated(src):
    src,n=re.subn(rb"(?m)^const SB_URL='[^']+';",b"const SB_URL='https://isolated.invalid';",src)
    src,m=re.subn(rb"(?m)^const SB_KEY='[^']+';",b"const SB_KEY='synthetic';",src)
    assert n==m==1 and b'supabase.co' not in src
    return src

def run(browser):
    data=isolated(build((ROOT/'../../wwmc.html').read_bytes()))
    for role,(section_count,card_count,held_count) in COUNTS.items():
        print('Running layout checks for',role,flush=True)
        page=browser.new_page(service_workers='block',viewport={'width':1366,'height':850})
        page.set_default_timeout(4500)
        errors,posts,files,unhandled=[],[],[],[]
        page.on('pageerror',lambda e:errors.append(e.name))
        def fake(r):
            req=r.request
            u=urlsplit(req.url)
            if u.hostname!=HOST:
                return r.abort()
            if u.path=='/':
                return r.fulfill(body=data,content_type='text/html',headers={
                    'Content-Security-Policy':"default-src 'self' data: blob: 'unsafe-inline' 'unsafe-eval'; connect-src 'self' data: blob:; worker-src 'none'; form-action 'none'; object-src 'none'"})
            if u.path.startswith('/storage/v1/object/') and req.method=='POST':
                files.append(u.path)
                return r.fulfill(json={})
            if u.path.startswith('/rest/v1/'):
                if u.path.endswith('/qas2_op_settings') and 'key=eq.opr_index' in u.query and req.method=='GET':
                    return r.fulfill(json=[{'value':[{'id':i,'no':i,'title':'Synthetic','status':'Issued'} for i in ('A','B')]}])
                if u.path.endswith('/qas2_users') and 'password=eq.demo' in u.query:
                    return r.fulfill(json=[dict(id=1,username='dummy',name='Test Account',role=role,active=True)])
                if u.path.endswith('/qas2_daily_reports') and req.method=='POST':
                    posts.append(req.post_data_json)
                    if role=='supervisor':
                        return r.fulfill(status=522,body='Simulated write failure')
                    return r.fulfill(json=[{'id':10,**posts[-1]}])
                if req.method!='GET' and u.path.rsplit('/',1)[-1] not in {'qas2_audit_log','qas2_counters'}:
                    unhandled.append((req.method,u.path.rsplit('/',1)[-1]))
                return r.fulfill(json=[])
            return r.abort()
        page.route('**/*',fake)
        page.goto('https://'+HOST+'/',wait_until='domcontentloaded')
        page.fill('#login-user','dummy')
        page.fill('#login-pass','demo')
        page.click('#login-submit-btn')
        page.wait_for_selector('#main-app')
        page.wait_for_timeout(400)
        assert page.locator('.nav-f').is_visible()
        page.click('#try-layout')
        page.wait_for_selector('#section-hub')
        def button(root,key):
            return page.locator('#'+root+' [data-q="'+key+'"]')
        def visit(section):
            if page.viewport_size['width']<=980:
                button('qh','menu').click()
            button('qn','section:'+section).click()
        def card(section,key):
            visit(section)
            button('section-hub',key).click()
        for w in WIDTHS:
            page.set_viewport_size({'width':w,'height':850})
            sections=page.locator('#qn .hs-nav button').evaluate_all("els=>els.map(e=>e.dataset.q.slice(8))")
            assert len(sections)==section_count,sections
            keys=[]
            locked=[]
            for sec in sections:
                visit(sec)
                keys+=page.locator('#section-hub .hs-list button').evaluate_all('els=>els.map(e=>e.dataset.q)')
                locked+=page.locator('#section-hub .hs-list button:disabled').evaluate_all('els=>els.map(e=>e.dataset.q)')
                bad=page.evaluate("""()=>[...document.querySelectorAll('#section-hub button,#qh button,#qb button')].filter(
                   e=>e.offsetWidth && (e.getBoundingClientRect().left< -1 || e.getBoundingClientRect().right>innerWidth+1)).map(e=>e.dataset.q)""")
                assert not bad,(role,sec,w,bad)
            assert len(set(keys))==len(keys)==card_count and len(locked)==held_count,(w,len(keys),len(locked))
            assert ('users' in keys)==(role=='admin') and ('o.setup' in keys)==(role in ('supervisor','admin'))
            assert ('dailyreport-new' in keys)==(role!='viewer')
            assert not posts and not files and not unhandled,unhandled
            print(role,w,len(sections),len(keys),'listed',len(locked),'on hold',flush=True)
        page.emulate_media(media='print')
        assert not page.locator('#section-hub').is_visible() and not page.locator('#qh').is_visible()
        page.emulate_media(media='screen')
        if role!='admin':
            before=page.evaluate('getActiveTabState()')
            page.evaluate("""()=>{const b=document.createElement('button');b.dataset.q='users';document.querySelector('#section-hub').append(b);b.click();b.remove()}""")
            assert page.evaluate('getActiveTabState()')==before
        for k in ('o.today','o.events','o.issues','o.meters','o.hours','o.co','o.dash'):
            card('ops',k)
            page.wait_for_function("k=>getActiveTabState()==='ops' && opPage===k",arg=k[2:])
        card('reports','o.rep')
        page.wait_for_function("getActiveTabState()==='ops' && opPage==='rep'")
        card('lib','docs')
        page.wait_for_function("getActiveTabState()==='docs'")
        card('lib','om')
        page.wait_for_function("getActiveTabState()==='om'")
        card('cr','cr')
        page.wait_for_function("getActiveTabState()==='cr'")
        if role in ('supervisor','admin'):
            card('reports','m.report')
            page.wait_for_function("getActiveTabState()==='monthly' && mrPage==='report'")
        print(role,'native tabs reached',flush=True)
        if role!='viewer':
            card('reports','dailyreport-register')
            page.wait_for_selector('#dr-register-pane')
            card('reports','dailyreport-new')
            page.wait_for_selector('#dr-activities')
            page.fill('#dr-activities','Synthetic draft')
            page.set_input_files('#dr-photo-input',{'name':'fixture.png','mimeType':'image/png','buffer':PIXEL})
            page.wait_for_function('drPendingPhotos.length===1')
            page.evaluate("window.testForm=document.getElementById('dr-entry-pane')")
            card('ops','o.events')
            page.wait_for_selector('#dr-activities')
            button('qh','classic').click()
            assert page.locator('.nav-f').is_visible() and not page.locator('#qn').is_visible()
            page.click('#try-layout')
            button('section-hub','resume').click()
            assert page.evaluate("testForm===document.getElementById('dr-entry-pane') && drPendingPhotos.length===1")
            assert page.input_value('#dr-activities')=='Synthetic draft'
            assert not posts and not files
            page.click('#dr-submit-btn')
            page.wait_for_function("!document.getElementById('dr-submit-btn').disabled")
            assert len(posts)==len(files)==1 and posts[0]['photos'][0].startswith('sbs:')
            assert 'Synthetic draft' in posts[0]['content']
            failed=(role=='supervisor')
            assert page.evaluate('drPendingPhotos.length')==int(failed)
            assert page.input_value('#dr-activities')==('Synthetic draft' if failed else '')
            print(role,'draft preserved; single simulated submission',522 if failed else 200,flush=True)
        else:
            assert not files and not posts
        assert not errors and not unhandled,(role,errors,unhandled)
        page.close()
    print('Synthetic preview checks complete. Release remains blocked.',flush=True)
