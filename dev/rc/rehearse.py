"""Build the opt-in layout in memory. No deployment target or network transport."""
from pathlib import Path
from hashlib import sha256
from urllib.parse import urlsplit
import re
import base64, subprocess, json

ROOT = Path(__file__).resolve().parent
PIN = '2bbc548f18e0d57c549f7f5ae2d8e1b1e28473b043213a9485df4930d7b444dc'
WIDTHS = [390, 768, 1366]
COUNTS = {'viewer':(7,38,0), 'user':(8,43,0), 'supervisor':(8,59,0), 'admin':(8,69,0)}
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

def with_guard(src,layout):
    patch=json.loads(subprocess.check_output(['node',str(ROOT/'index_guard.cjs'),str(src),'--fragments']))
    raw=src.read_bytes()
    assert sha256(raw).hexdigest()==PIN
    lines=raw.split(b'\n')
    a,b=b'\n'.join(lines[7492:7495]),lines[7513]
    x,y=patch['replacement'].encode(),patch['routeReplacement'].encode()
    assert a and b and raw.count(a)==raw.count(b)==1
    assert sha256(raw.replace(a,x,1).replace(b,y,1)).hexdigest()==patch['digest']
    combined=layout.replace(a,x,1).replace(b,y,1)
    assert combined.replace(x,a,1).replace(y,b,1)==layout
    print('Guarded layout in memory',sha256(combined).hexdigest(),flush=True)
    return combined

def run(browser):
    raw=(ROOT/'../../wwmc.html').read_bytes()
    data=isolated(with_guard(ROOT/'../../wwmc.html',build(raw)))
    original=isolated(raw)
    for role,(section_count,card_count,held_count) in COUNTS.items():
        print('Running layout checks for',role,flush=True)
        page=browser.new_page(service_workers='block',viewport={'width':1366,'height':850})
        page.set_default_timeout(4500)
        errors,posts,files,unhandled=[],[],[],[]
        page.on('pageerror',lambda e:errors.append(e.name))
        failure={'index':False}
        replay=[]
        def fake(r):
            req=r.request
            u=urlsplit(req.url)
            if u.path.startswith(('/rest/v1/','/storage/v1/')):replay.append((u.path,req.method))
            if u.hostname!=HOST:
                return r.abort()
            if u.path=='/wwmc.html' and u.query=='app=1':
                return r.fulfill(body=original,content_type='text/html',headers={
                    'Content-Security-Policy':"default-src 'self' data: blob: 'unsafe-inline' 'unsafe-eval'; connect-src 'self' data: blob:; worker-src 'none'; form-action 'none'; object-src 'none'"})
            if u.path=='/':
                return r.fulfill(body=data,content_type='text/html',headers={
                    'Content-Security-Policy':"default-src 'self' data: blob: 'unsafe-inline' 'unsafe-eval'; connect-src 'self' data: blob:; worker-src 'none'; form-action 'none'; object-src 'none'"})
            if u.path.startswith('/storage/v1/object/') and req.method=='POST':
                files.append(u.path)
                return r.fulfill(json={})
            if u.path.startswith('/rest/v1/'):
                if u.path.endswith('/qas2_op_settings') and 'key=eq.opr_index' in u.query and req.method=='GET':
                    if failure['index']:return r.fulfill(status=522,body='Synthetic index outage')
                    return r.fulfill(json=[{'value':[{'id':i,'no':i,'title':'Synthetic','status':'Issued'} for i in ('A','B')]}])
                if u.path.endswith('/qas2_documents') and req.method=='GET':
                    return r.fulfill(json=[{'id':'test_doc','title':'Fixture memo','category':'SOP','revision':'R1','file_name':'test.txt'}])
                if u.path.endswith('/qas2_users') and 'password=eq.demo' in u.query:
                    return r.fulfill(json=[dict(id=1,username='dummy',name='Test Account',role=role,active=True)])
                if u.path.endswith('/qas2_daily_reports') and req.method=='GET' and posts and role!='supervisor':
                    return r.fulfill(json=[{'id':10,**posts[0],'created_at':posts[0]['report_date']+'T12:00:00Z'}])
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
            for n in range(2,8):
                page.evaluate('''n=>{const b=document.createElement('button');b.dataset.q='x.'+n;document.querySelector('#section-hub').append(b);b.click();b.remove()}''',n)
                assert page.locator('#rc-admin').count()==0 and page.evaluate('getActiveTabState()')==before
        for k in ('o.today','o.events','o.issues','o.meters','o.hours','o.co','o.dash'):
            card('ops',k)
            page.wait_for_function("k=>getActiveTabState()==='ops' && opPage===k",arg=k[2:])
        page.evaluate('''()=>{
            opEq=opEqAll=[{code:'DEMO1',name:'Demo A'},{code:'DEMO2',name:'Demo B'}]
            opHrs=[{equip_code:'DEMO1',reading_date:opToday(),hours:125}]
            opEv=[{equipment:'DEMO1',event_at:new Date().toISOString(),kind:'Start-up'},
                  {equipment:'DEMO2',event_at:new Date().toISOString(),kind:'Trip'},
                  {equipment:'DEMO1',event_at:new Date().toISOString(),kind:'Hidden',deleted_at:'deleted'}]
        }''')
        card('gear','@asset')
        page.select_option('#rc-asset','0')
        summary=page.inner_text('#rc-results')
        assert '125 h' in summary and 'Start-up' in summary and 'Trip' not in summary and 'Hidden' not in summary
        card('ops','@trend')
        assert page.locator('#rc-results strong').first.inner_text()=='2'
        page.select_option('#rc-asset','1')
        assert page.locator('#rc-results strong').first.inner_text()=='1'
        if role=='admin':
            card('gear','x.1')
            page.select_option('#rc-asset','0')
            assert '125 h' in page.inner_text('#rc-results')
        if role=='admin':
            # The normal session is already loaded. Review tools must never poll the service.
            page.evaluate('''()=>{
                opMeters=[{code:'M1',name:'Demo meter',unit:'units',active:true}]
                opRd=[{meter_code:'M1',reading_date:opToday(),value:12},{meter_code:'M1',reading_date:opToday(),value:0}]
                ticketsCache=[{id:1,no:'DUP1',date:opToday(),system_name:'=Example',status:'Open'},
                    {id:2,no:'DUP1',date:opToday(),system_name:'B',status:'Open'}]
                alRows=[{at:new Date().toISOString(),area:'Example',action:'Reviewed',user_name:'Test',entity_label:'Training record'}]
                isAll=[{no:'D01',title:'Removed issue',deleted_at:new Date().toISOString()},{no:'D02',title:'Active issue'}]
                crmIdx=[{no:'D03',subject:'Removed request',del:true}]
            }''')
            total_before=len(replay)
            card('sys','x.2')
            page.select_option('#ra-meter','0')
            page.fill('#ra-low','0')
            page.fill('#ra-high','9')
            assert 'Above' in page.inner_text('#ra-results') and 'Within' in page.inner_text('#ra-results')
            page.fill('#ra-low','11')
            assert 'valid range' in page.inner_text('#ra-count')
            card('sys','x.3')
            assert 'Repeated' in page.inner_text('#ra-results')
            card('reports','x.4')
            page.select_option('#ra-area','Punch List')
            assert page.locator('#ra-results tbody tr').count()==2
            page.uncheck('[data-col="2"]')
            assert page.locator('#ra-results thead th').count()==4
            with page.expect_download() as action:
                page.click('#ra-export')
            data_csv=action.value.path().read_text(encoding='utf-8-sig')
            assert "'=Example" in data_csv and 'DUP1' not in data_csv and 'Reference' not in data_csv
            card('sys','x.5')
            assert 'Training record' in page.inner_text('#ra-results')
            card('sys','x.6')
            assert 'Removed issue' in page.inner_text('#ra-results') and 'Active issue' not in page.inner_text('#ra-results')
            assert page.locator('#rc-admin button').filter(has_text='Restore').count()==0
            card('sys','x.7')
            assert 'Browser network' in page.inner_text('#ra-results')
            assert not [entry for entry in replay[total_before:] if entry[1] not in ('GET','HEAD')], 'Unexpected background write in admin review'
            page.evaluate('''()=>{opMeters=[];opRd=[];ticketsCache=[];alRows=[];isAll=[];crmIdx=[]}''')
            print('Six session-only admin tools checked with synthetic records and local export',flush=True)
        failure['index']=True
        page.evaluate('oprIdx=null')
        card('reports','o.rep')
        page.wait_for_selector('#op-body .mr-warn[role=alert]')
        assert 'index unavailable' in page.inner_text('#op-body') and not unhandled
        failure['index']=False
        card('ops','o.events')
        card('reports','o.rep')
        page.wait_for_function('oprIdx && oprIdx.length===2')
        print(role,'index timeout prevented automatic writes, populated register recovered',flush=True)
        page.wait_for_function("getActiveTabState()==='ops' && opPage==='rep'")
        card('lib','docs')
        page.wait_for_function("getActiveTabState()==='docs'")
        page.wait_for_function('allDocs.length===1')
        card('lib','l.History')
        button('section-hub','star-doc:0').click()
        card('lib','l.Starred')
        assert 'Fixture memo' in page.inner_text('#section-hub')
        button('section-hub','read-doc:0').click()
        page.wait_for_selector('#doc-view-modal-bg.show')
        page.evaluate('closeDocViewModal()')
        card('lib','l.Recent')
        assert 'Fixture memo' in page.inner_text('#section-hub')
        button('section-hub','star-doc:0').click()
        card('lib','l.Starred')
        assert 'Fixture memo' not in page.inner_text('#section-hub')
        print(role,'loaded equipment, event filters and session document checks passed',flush=True)
        card('lib','om')
        page.wait_for_function("getActiveTabState()==='om'")
        card('cr','cr')
        page.wait_for_function("getActiveTabState()==='cr'")
        page.wait_for_selector('#crm-body .crm-cnt')
        for key in ['Draft','With EPC','EPC Response','Overdue','Closed']:
            card('cr','c.'+key)
            page.wait_for_function('val=>crmFlt.cnt===val',arg=key)
        card('cr','c.review')
        button('section-hub','queue-spv').click()
        page.wait_for_function("crmFlt.cnt==='SPV'")
        if role in ('supervisor','admin'):
            card('reports','m.report')
            page.wait_for_function("getActiveTabState()==='monthly' && mrPage==='report'")
        print(role,'native tabs reached',flush=True)
        if role!='viewer':
            card('punch','register')
            page.wait_for_function("getActiveTabState()==='register'")
            card('punch','new')
            page.wait_for_selector('#f-desc')
            page.wait_for_function("!!document.getElementById('f-no').value")
            page.fill('#f-desc','Draft punch')
            card('ops','o.issues')
            assert page.evaluate("getActiveTabState()==='new'") and page.input_value('#f-desc')=='Draft punch'
            page.fill('#f-desc','')
            if role=='user':
                page.set_viewport_size({'width':390,'height':844})
            card('reports','dailyreport-register')
            page.wait_for_selector('#dr-register-pane')
            card('reports','dailyreport-new')
            page.wait_for_selector('#dr-activities')
            page.fill('#dr-activities','Synthetic draft')
            page.set_input_files('#dr-photo-input',[{'name':n+'.png','mimeType':'image/png','buffer':PIXEL} for n in ['one','two']])
            page.wait_for_function('drPendingPhotos.length===2')
            page.evaluate("window.testForm=document.getElementById('dr-entry-pane')")
            card('ops','o.events')
            page.wait_for_selector('#dr-activities')
            button('qh','classic').click()
            assert page.locator('.nav-f').is_visible() and not page.locator('#qn').is_visible()
            page.click('#try-layout')
            button('section-hub','resume').click()
            assert page.evaluate("testForm===document.getElementById('dr-entry-pane') && drPendingPhotos.length===2")
            assert page.input_value('#dr-activities')=='Synthetic draft'
            assert not posts and not files
            page.click('#dr-submit-btn')
            page.wait_for_function("!document.getElementById('dr-submit-btn').disabled")
            assert len(posts)==1 and len(files)==len(set(files))==2
            assert len(posts[0]['photos'])==2 and all(ref.startswith('sbs:') for ref in posts[0]['photos'])
            assert 'Synthetic draft' in posts[0]['content']
            failed=(role=='supervisor')
            assert page.evaluate('drPendingPhotos.length')==2*int(failed)
            assert page.input_value('#dr-activities')==('Synthetic draft' if failed else '')
            print(role,'draft and two photos checked; one simulated report POST',522 if failed else 200,flush=True)
            if not failed:
                card('reports','dailyreport-register')
                page.wait_for_function("allReportsCache.some(r=>r.id===10)")
                page.wait_for_function("document.querySelector('#dr-reports-list').innerText.includes('Synthetic draft')")
                # Return only the untouched source at the installed application's entry path.
                # Fresh browser context. Preserve the simulated backend across the handoff.
                page.close()
                page=browser.new_page(service_workers='block',viewport={'width':390 if role=='user' else 1366,'height':850})
                page.set_default_timeout(5000)
                page.on('pageerror',lambda e:errors.append(e.name))
                page.route('**/*',fake)
                page.goto('https://'+HOST+'/wwmc.html?app=1',wait_until='domcontentloaded')
                assert page.locator('#try-layout').count()==0
                page.fill('#login-user','dummy')
                page.fill('#login-pass','demo')
                page.click('#login-submit-btn')
                page.wait_for_selector('#main-app')
                page.evaluate("switchTab('dailyreport-register')")
                page.wait_for_function("document.querySelector('#dr-reports-list').innerText.includes('Synthetic draft')")
                restored=page.evaluate('allReportsCache.find(r=>r.id===10)')
                assert restored['report_no']==posts[0]['report_no'] and restored['photos']==posts[0]['photos']
                assert len(posts)==1 and len(files)==2
                print(role,'UI rollback at installed entry path kept one report and its two file references',flush=True)
        else:
            assert not files and not posts
        if role=='viewer':
            page.once('dialog',lambda d:d.accept())
            button('qh','profile').click()
            button('section-hub','logout').click()
            page.wait_for_selector('#login-screen')
            assert not page.locator('#qn').is_visible() and not page.inner_text('#section-hub')
        assert not errors and not unhandled,(role,errors,unhandled)
        page.close()
    print('Synthetic preview checks complete. Release remains blocked.',flush=True)
