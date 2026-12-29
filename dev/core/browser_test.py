"""Local browser preview and smoke test. All requests are intercepted. No live accounts."""
from pathlib import Path
import shutil,sys,subprocess,tempfile
from playwright.sync_api import sync_playwright
from urllib.parse import urlparse,parse_qs
root=Path(__file__).resolve().parents[2]
html=(root/'wwmc.html').read_text()
def session(browser,role,interactive=False):
    ctx=browser.new_context(service_workers='block',viewport={'width':1366,'height':900})
    page=ctx.new_page()
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    def route(r):
        url=urlparse(r.request.url)
        name=url.path.split('/')[-1]
        q=parse_qs(url.query)
        if url.hostname=='localhost' and name=='wwmc.html':
            return r.fulfill(content_type='text/html',body=html.replace('<body>','<body><aside style="position:fixed;right:0;bottom:0;z-index:999999;background:#ffe6b4;color:#493101;padding:5px">TEST DATA · LOCAL ONLY</aside>',1))
        if not url.path.startswith(('/rest/v1/','/auth/v1/')):return r.abort()
        headers={'access-control-allow-origin':'*','access-control-allow-headers':'authorization,apikey,content-type,prefer,range,range-unit,accept-profile,content-profile','access-control-allow-methods':'*'}
        if r.request.method=='OPTIONS':return r.fulfill(headers=headers,status=204)
        if name=='token':return r.fulfill(headers=headers,json={'access_token':'sample','refresh_token':'rotate','expires_in':3600,'user':{'id':'fixture'}})
        if r.request.headers.get('authorization')!='Bearer sample':return r.fulfill(headers=headers,status=401,json=[])
        if r.request.method!='GET' and name!='core_current_profile':return r.fulfill(headers=headers,status=403,json=[])
        day=q.get('reading_date',['lte.2026-12-29'])[-1].split('.')[-1]
        data={'qas2_users':[dict(id=1,auth_user_id='fixture',username='demo',name='Local preview',role=role,active=True)],
            'qas2_op_meters':[dict(code=k,kind='power',mode='daily',unit='MWh',active=True) for k in ['PG-GT11','PG-GT12','PG-NET']],
            'qas2_op_meter_readings':[dict(meter_code=k,value=v,reading_date=day) for k,v in [('PG-GT11',100),('PG-GT12',0),('PG-NET',93)] if not(day=='2025-01-01' and k=='PG-GT12')],
            'qas2_op_events':[dict(kind='Trip',equipment='GT11')],
            'qas2_documents':[dict(id=1,system_name='ST-11',title='Mock document')],
            'qas2_issues':[dict(status='Open')]}
        if name=='core_current_profile':return r.fulfill(headers=headers,json=data['qas2_users'])
        if name=='qas2_mr_cr_cases':return r.fulfill(headers=headers,status=503,json=[])
        return r.fulfill(headers=headers,json=data.get(name,[]))
    ctx.route('**/*',route)
    page.goto('http://localhost/wwmc.html')
    page.set_default_timeout(10000)
    page.fill('#login-user','demo')
    page.fill('#login-pass','demo')
    page.click('#login-submit-btn')
    page.wait_for_selector('#main-app')
    page.click('#tab-dash')
    if role=='admin':
        page.wait_for_selector('.ps-item')
        def values():return page.locator('.ps-item strong').all_text_contents()
        assert values()[:3]==['100','93','7'],values()
        assert 'Unavailable or incomplete' in page.inner_text('#plant-summary')
        for width in (390,1366):
            page.set_viewport_size({'width':width,'height':850})
            assert page.locator('#plant-summary').evaluate('b=>b.scrollWidth<=b.clientWidth+1')
        page.locator('.ps-top input').fill('2025-01-01')
        page.wait_for_function("document.querySelector('.ps-item strong')?.textContent==='—'")
        assert values()[2]=='—'
        page.click('[data-go=refresh]')
        page.wait_for_selector('.ps-item')
        assert page.locator('#doc-system option').all_text_contents().count('ST-21')==1
        assert page.locator('#doc-filter-system option[value=ST-11]').count()==1
        page.evaluate("editDoc(1)")
        assert page.input_value('#doc-system')=='ST-11'
        page.evaluate('showUploadDoc()')
        assert not page.locator('#doc-system option[value=ST-11]').count()
        page.evaluate('plantSummary.show(true)')
        page.wait_for_selector('.ps-item')
        for tab in ('ops','cr','register','dailyreport-register','monthly','docs','om','dashboard'):
            page.evaluate('(tab)=>switchTab(tab)',tab)
            page.wait_for_timeout(400)
            assert page.locator('#view-'+tab.split('-')[0]).evaluate("el=>el.classList.contains('active')"),tab
        if interactive:input('Preview is running. Press Enter to close. ')
    else:
        page.wait_for_timeout(180)
        assert page.locator('#plant-summary').is_hidden()
    assert not errors,errors[:2]
    print(role,'OK')
    ctx.close()
def layout(browser):
    with tempfile.TemporaryDirectory() as directory:
        fixture=Path(directory)/'fixture.html'
        subprocess.run([sys.executable,str(root/'dev/core/training.py'),str(fixture)],check=True)
        ctx=browser.new_context(service_workers='block')
        page=ctx.new_page()
        def local(route):
            path={'http://localhost/':root/'dev/core/tests/mobile.html',
                  'http://localhost/fixture.html':fixture}.get(route.request.url)
            if route.request.url==fixture.as_uri():return route.continue_()
            if not path:return route.abort()
            route.fulfill(content_type='text/html',body=path.read_text())
        ctx.route('**/*',local)
        for username,role in [('demo02','supervisor'),('demo03','user'),('demo04','viewer')]:
            page.goto(fixture.as_uri())
            page.fill('#login-user',username)
            page.fill('#login-pass','demo-only')
            page.press('#login-pass','Enter')
            page.wait_for_selector('#main-app')
            assert page.text_content('#topbar-username')=='Training · '+role
            assert page.locator('#login-pass').input_value()==''
            page.reload()
            page.wait_for_selector('#login-user')
            assert page.locator('#main-app').is_hidden()
        def training_login(username):
            page.goto('http://localhost/fixture.html')
            page.fill('#login-user',username)
            page.fill('#login-pass','demo-only')
            page.click('#login-submit-btn')
            page.click('#wc-open')
            page.wait_for_selector('#work-center article')
        def visit(name):
            page.click('#work-center nav [data-val="'+name+'"]')
        def action(name,value=None):
            page.click('#work-center [data-act="'+name+'"]'+('' if value is None else '[data-val="'+value+'"]'))
        def expect(text):
            page.locator('#work-center article').get_by_text(text,exact=False).first.wait_for(timeout=8000)
        training_login('demo01')
        assert page.locator('#work-center nav button').count()==9
        for width in (360,390,430,768,1366):
            page.set_viewport_size({'width':width,'height':844})
            for name in ('Dashboard','Alerts','Search','Maintenance','Handover','Document','Reports','Audit','Sync'):
                visit(name)
                assert page.locator('#work-center article').evaluate('x=>x.clientWidth>0 && x.scrollWidth<=x.clientWidth+1'),(width,name)
        page.set_viewport_size({'width':1366,'height':900})
        action('pause')
        visit('Maintenance')
        action('new')
        page.fill('#work-center [name=title]','Offline inspection')
        page.fill('#work-center [name=equipment]','QA-01')
        page.fill('#work-center [name=notes]','Training only')
        page.click('#work-center [type=submit]')
        expect('Pending changes · 1')
        action('pause')
        expect('Pending changes · 0')
        visit('Maintenance')
        expect('Offline inspection')
        visit('Search')
        page.fill('#wc-query','outstanding punch')
        expect('Shift checklist')
        visit('Alerts')
        action('all')
        page.wait_for_selector('#work-center nav [data-val=Alerts]:has-text("(0)")')
        visit('Document')
        action('open','DOC-101')
        action('edit')
        page.set_input_files('#work-center input[type=file]',{'name':'sample.txt','mimeType':'text/plain','buffer':b'QA marker XR-19'})
        page.fill('#work-center textarea','QA revision')
        page.click('#work-center [type=submit]')
        expect('Rev 2')
        action('action','Review')
        expect('In review')
        visit('Search')
        page.fill('#wc-query','XR-19')
        expect('Shift checklist')
        visit('Reports')
        for period in ('Weekly','Monthly','Daily'):
            page.select_option('#wc-period',label=period)
            with page.expect_download() as download:
                action('csv')
            assert 'Offline inspection' in download.value.path().read_text()
        visit('Audit')
        expect('DOC-101')
        training_login('demo02')
        visit('Document')
        action('open','DOC-101')
        action('action','Approve')
        expect('Approved')
        visit('Handover')
        action('open','SH-101')
        action('action','Accept')
        expect('Accepted')
        training_login('demo04')
        assert not page.locator('#work-center nav [data-val=Audit],#work-center nav [data-val=Maintenance],#work-center nav [data-val=Dashboard]').count()
        visit('Document')
        assert not page.locator('#work-center [data-act=new]').count()
        print('PASS: Work Center, 45 layouts, file review, offline queue, search, handover and 3 CSV periods')
        page.goto('http://localhost/')
        page.wait_for_function("document.querySelector('#results').textContent.startsWith('Running')===false",timeout=90000)
        report=page.inner_text('#results')
        print(report)
        assert report.startswith('PASS') and report.count('22 passed')==5,report
        ctx.close()

with sync_playwright() as p:
    live='--show' in sys.argv
    browser=p.chromium.launch(executable_path=shutil.which("google-chrome") or None,headless=not live)
    for role in (['admin'] if live else ['admin','viewer','supervisor','user']):session(browser,role,live)
    if not live:layout(browser)
    browser.close()
