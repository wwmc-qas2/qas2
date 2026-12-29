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
        import shift_test
        from staging import browser as staging_browser
        staging_browser.run(browser,fixture)
        shift_test.run(browser,fixture)
        ctx=browser.new_context(service_workers='block')
        page=ctx.new_page()
        def local(route):
            path={'http://localhost/':root/'dev/core/tests/mobile.html',
                  'http://localhost/fixture.html':fixture}.get(route.request.url)
            if route.request.url==fixture.as_uri():return route.continue_()
            if not path:return route.abort()
            route.fulfill(content_type='text/html',body=path.read_text())
        ctx.route('**/*',local)
        def check_cards(role):
            page.wait_for_selector('#qn .hs-nav button')
            assert page.locator('#qn details').count()==0
            sections=page.locator('#qn .hs-nav button').all_text_contents()
            assert sections==[s for s in ['Home','Operations','Punch List','Equipment','Clarifications','Reports','Library','Settings'] if s!='Punch List' or role!='viewer'],sections
            keys=[]
            for b in page.locator('#qn .hs-nav button').all():
                b.click()
                assert page.locator('#section-hub .hs-group').count()
                keys.extend(page.locator('#section-hub .hs-list button').evaluate_all('els=>els.map(x=>x.dataset.q)'))
            assert len(set(keys))==len(keys)
            assert set(page.evaluate('Object.keys(CoreNav.routes())'))<=set(keys)
            assert ('users' in keys)==(role=='admin') and ('x.5' in keys)==(role=='admin')
            assert ('approvals' in keys)==(role in ('admin','supervisor'))
            assert ('new' in keys)==(role!='viewer')
            print('PASS: section cards',role,len(sections),len(keys))
        for username,role in [('demo02','supervisor'),('demo03','user'),('demo04','viewer')]:
            page.goto(fixture.as_uri())
            page.fill('#login-user',username)
            page.fill('#login-pass','demo-only')
            page.press('#login-pass','Enter')
            page.wait_for_selector('#main-app')
            check_cards(role)
            page.click('#qh [data-q=search]')
            assert (page.locator('#fast-type option[value=tickets]').count()>0)==(role!='viewer')
            page.click('#fast-core [data-fast=close]')
            assert page.text_content('#topbar-username')=='Training · '+role
            assert page.locator('#login-pass').input_value()==''
            page.reload()
            page.wait_for_selector('#login-user')
            assert page.locator('#main-app').is_hidden()
        # Development includes only the original navigation and synthetic records.
        page.goto('http://localhost/fixture.html')
        page.fill('#login-user','demo01')
        page.fill('#login-pass','demo-only')
        page.click('#login-submit-btn')
        page.set_default_timeout(9000)
        def wait_state(expression):
            # Poll from Playwright without requiring unsafe-eval in the page.
            for _ in range(90):
                if page.evaluate(expression):return
                page.wait_for_timeout(100)
            raise AssertionError('Timed out waiting for '+expression)
        page.wait_for_selector('#main-app')
        assert not page.locator('#wc-open,#work-center').count()
        check_cards('admin')
        for width in [360,390,430,768,1366]:
            page.set_viewport_size({"width":width,"height":844})
            for section in ['ops','lib','reports','gear','punch','cr','sys','home']:
                if width<=980:page.click('#qb [data-q=menu]')
                page.click('#qn [data-q="section:'+section+'"]')
                assert page.locator('#section-hub').is_visible()
                assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+1'),(width,section)
                assert page.locator('#section-hub .hs-list button').evaluate_all('a=>a.every(b=>b.offsetHeight>=44&&b.scrollWidth<=b.clientWidth+2)'),(width,section)
        print('PASS: all eight section menus and target sizing at five widths')
        page.click('#qn [data-q="section:ops"]')
        assert page.locator('#section-hub .hs-group').count()==4
        page.click('#section-hub [data-q="o.hours"]')
        page.wait_for_selector('#op-body .op-in')
        page.click('#qp [data-q="section:ops"]')
        page.click('#section-hub [data-q=resume]')
        assert page.locator('#op-body').is_visible()
        page.click('#qn [data-q="section:home"]')
        page.click('#section-hub [data-q=dashboard]')
        page.wait_for_selector('#core-bars')
        page.click('#qp [data-q=pin]')
        page.click('#qh [data-q=more]')
        page.click('#extra-tools [data-q=favorites]')
        page.wait_for_selector('#qm [data-q=dashboard]')
        page.click('#qm [data-q=close]')
        page.set_viewport_size({"width":390,"height":844})
        page.click('#qb [data-q=menu]')
        page.click('#qn [data-q="section:punch"]')
        page.click('#section-hub [data-q=register]')
        page.wait_for_selector('#q-punch [data-ticket]')
        page.locator('#q-punch [data-ticket]').first.check()
        page.select_option('#qrbulk select[aria-label="Bulk priority"]','C')
        page.once('dialog',lambda d:d.accept())
        page.click('[data-rg=apply]')
        page.wait_for_selector('[data-rg=undo]')
        page.once('dialog',lambda d:d.accept())
        page.click('[data-rg=undo]')
        wait_state("CoreLocal.rows.qas2_tickets[0].priority==='B'")
        page.click('#qb [data-q="section:home"]')
        page.click('#section-hub [data-q=dashboard]')
        page.set_viewport_size({"width":1280,"height":850})
        page.wait_for_selector('#core-bars')
        page.click('#qh [data-q=more]')
        page.click('[data-core=theme]')
        assert page.locator('html.core-night').count()
        page.click('[data-core=theme]')
        page.click('[data-core=restore]')
        wait_state("document.querySelector('#core-state output').textContent.includes('Restore verified')")
        page.click('#qh [data-q=more]')
        with page.expect_download() as download:
            page.click('.view.active [data-core=excel]')
        import zipfile
        with zipfile.ZipFile(download.value.path()) as book:
            assert book.testzip() is None and b'Daily reports' in book.read('xl/worksheets/sheet1.xml')
        def visit(tab):
            page.evaluate('(tab)=>switchTab(tab)',tab)
            page.wait_for_selector('.view.active .core-panel',state='attached')
        visit('docs')
        page.locator('[data-page="star:1"]').click()
        page.locator('[data-page="cat:Starred"]').click()
        page.locator('[data-page="file:1"]').click()
        page.wait_for_selector('#qm pre')
        page.click('#qm [data-q=close]')
        page.locator('[data-page="equipment:GT11"]').first.click()
        page.fill('#cd-tag','00-PGC01 AP001')
        page.click('#cd [data-d=lookup]')
        assert 'TEST-001' in page.inner_text('#cd main')
        assert 'QA-01' in page.inner_text('#cd main')
        page.click('#cd [data-d=close]')
        page.click('#view-docs .p-switch button:nth-child(3)')
        page.click('[data-core=history]')
        assert page.locator('#view-docs .core-panel tbody tr').count()==2
        visit('register')
        page.wait_for_selector('#p-find')
        assert not page.locator('#view-register .pl-card').is_visible()
        page.fill('#p-find','TEST-002')
        assert page.locator('#qrgrid tbody tr').count()==1
        page.fill('#p-find','')
        page.click('#qrgrid .p-expand')
        page.fill('#p-reader input','TEST-001')
        assert page.locator('#p-reader tbody tr').count()==1
        page.click('#p-reader [data-reset]')
        page.click('#p-reader [data-close]')
        page.click('#view-register .p-switch button:nth-child(2)')
        assert page.locator('#view-register .pl-card').is_visible()
        assert not page.locator('#q-punch').is_visible()
        page.click('#view-register .p-switch button:nth-child(3)')
        assert 'overdue' in page.locator('#view-register .core-panel').inner_text()
        visit('monthly')
        assert 'GT11' in page.locator('#view-monthly .core-panel').inner_text()
        visit('cr')
        assert 'overdue' in page.locator('#view-cr .core-panel').inner_text()
        visit('ops')
        page.evaluate("opGo('events')")
        page.select_option('#q-unit','GT13')
        assert 'GT13' in page.inner_text('#view-ops .qextra .qscroll')
        assert 'GT11' not in page.inner_text('#view-ops .qextra .qscroll')
        page.evaluate("opGo('co')")
        page.click('[data-page="month:1"]')
        assert page.locator('.p-month div').count()>=28
        page.click('[data-page="month:0"]')
        page.click('#p-week summary')
        page.click('[data-page="week:1"]')
        page.click('[data-page="week:0"]')
        page.evaluate("opGo('pid')")
        page.fill('#core-kks','00-PGC01 AP001')
        page.click('[data-core=pid]')
        page.wait_for_selector('#core-results svg')
        page.click('#core-results svg')
        assert 'TEST-001' in page.inner_text('#cd main')
        page.click('#cd [data-d=close]')
        page.evaluate("opGo('hours')")
        page.wait_for_selector('#op-body .op-in')
        page.evaluate("opSetDate(CoreRules.add(CoreRules.day(),-1))")
        wait_state("document.querySelector('#view-ops .core-panel').textContent.includes('Consistent')")
        visit('dailyreport-new')
        page.click('[data-core=insert]')
        page.click('[data-core=insert]')
        assert page.evaluate("draItems().filter(x=>x.act.includes('Trip')).length")==1
        page.once('dialog',lambda d:d.dismiss())
        page.evaluate("switchTab('docs')")
        assert page.locator('#view-dailyreport.active').count()
        page.click('[data-page=review]')
        assert 'Trip' in page.inner_text('#qm')
        page.click('#qm [data-q=close]')
        page.click('#dr-submit-btn')
        wait_state("CoreLocal.rows.qas2_daily_reports.length===2")
        wait_state("document.getElementById('dr-submit-btn').disabled===false")
        visit('monthly')
        wait_state("document.querySelector('#view-monthly .core-panel').textContent.includes('2 reports')")
        print('PASS: base workflow, backup verification, reports, print data, drawing tag, night mode and navigation guard')
        page.click('#qh [data-q=more]')
        page.click('#core-explore')
        def tool(n):
            page.click(f'#core-explorer [data-x=go][data-n="{n}"]')
        tool(1)
        assert 'GT11' in page.inner_text('#cx-table')
        tool(2)
        assert 'DOT-1' in page.inner_text('#cx-table')
        tool(3)
        assert page.locator('#cx-table').is_visible()
        tool(4)
        page.select_option('#cx-sec','Reading')
        page.locator('#core-explorer input[type=checkbox]').last.uncheck()
        assert page.locator('#cx-table th').count()==5
        with page.expect_download() as custom:
            page.click('[data-x=xlsx]')
        with zipfile.ZipFile(custom.value.path()) as book:
            data=book.read('xl/worksheets/sheet1.xml')
            assert b'DOT-1' in data and b'Status' not in data
        tool(7)
        page.click('[data-x=pause]')
        page.evaluate("sbFetch('qas2_op_events?id=eq.1','PATCH',{cause:'Demo replay'})")
        assert '1 pending writes' in page.inner_text('#cx-table')
        page.click('[data-x=pause]')
        assert '0 pending writes' in page.inner_text('#cx-table')
        page.once('dialog',lambda d:d.accept())
        page.evaluate("sbFetch('qas2_op_events?id=eq.1','DELETE')")
        tool(6)
        page.once('dialog',lambda d:d.accept())
        page.click('[data-x=recover]')
        wait_state("CoreLocal.bin.length===0")
        tool(5)
        assert 'Restore' in page.inner_text('#cx-table')
        tool(0)
        page.fill('#cx-q','Demo replay')
        page.locator('#cx-table tbody tr').first.wait_for()
        wait_state("document.querySelector('#cx-count').textContent.endsWith('of 1')")
        assert 'Demo replay' in page.inner_text('#cx-table')
        page.click('[data-x=close]')
        print('PASS: search, history, sample alert, review, report builder, offline replica, recovery and audit')
        # Exercises use only synthetic fixtures. Do not call station or external services.
        page.keyboard.press('Alt+k')
        page.fill('#cd-command','Filter & compare')
        page.press('#cd-command','Enter')
        page.click('#cd [data-d=split]')
        assert page.locator('#cd .cd-side').count()==2
        page.fill('#cd-0-q','TEST-001')
        page.locator('#cdr0 strong').filter(has_text='1 records').wait_for()
        page.once('dialog',lambda d:d.accept('My test'))
        page.click('#cd [data-d="savefilter:0"]')
        page.click('#cd [data-d="clear:0"]')
        page.click('#cd [data-d="filter:0"]')
        assert page.input_value('#cd-0-q')=='TEST-001'
        page.click('#cd [data-d="edit:tickets:101"]')
        page.fill('#cd-field-responsible','First draft')
        page.evaluate("CoreDesk.edit('tickets',102)")
        page.fill('#cd-field-responsible','Second draft')
        page.click('#cd [data-d="tab:tickets:101"]')
        assert page.input_value('#cd-field-responsible')=='First draft'
        page.once('dialog',lambda d:d.accept())
        page.click('#cd [data-d=save]')
        wait_state("CoreLocal.rows.qas2_tickets[0].responsible==='First draft'")
        page.evaluate("CoreDesk.edit('tickets',101)")
        page.locator('#cd main details summary').first.click()
        page.once('dialog',lambda d:d.accept())
        page.click('#cd [data-d="version:0"]')
        assert page.input_value('#cd-field-responsible')=='Demo team'
        page.once('dialog',lambda d:d.accept())
        page.click('#cd [data-d=save]')
        wait_state("CoreLocal.rows.qas2_tickets[0].responsible==='Demo team'")
        page.click('#cd [data-d="show:notifications"]')
        page.click('#cd [data-d=allread]')
        assert page.evaluate('CoreDesk.unread()')==0
        page.click('#cd [data-d="show:quality"]')
        assert 'Missing target' in page.inner_text('#cd main')
        page.click('#cd [data-d="show:home"]')
        page.click('#cd [data-d="span:14"]')
        assert page.locator('#cd .cd-chart button').count()==14
        page.click('#cd [data-d=close]')
        page.reload()
        page.fill('#login-user','demo01')
        page.fill('#login-pass','demo-only')
        page.click('#login-submit-btn')
        page.click('#qh [data-q=more]')
        page.click('#cdbar [data-d="show:drafts"]')
        assert page.input_value('#cd-field-responsible')=='Second draft'
        page.click('#cd [data-d=close]')
        assert page.evaluate("""async()=>{const zip=new JSZip();zip.file('word/document.xml','<document><p><t>Word sample</t></p></document>')
          const word=await CoreOffice.parse('sample.docx','data:test;base64,'+await zip.generateAsync({type:'base64'}))
          const excel=await CoreOffice.parse('sample.xlsx','data:test;base64,'+btoa(String.fromCharCode(...await CoreExports.excel([['Sample cell'],[42]]))))
          return word.includes('Word sample')&&excel.includes('Sample cell')&&excel.includes('42')}""")
        print('PASS: commands, filters, dual panes, separate drafts after reload, restore from versions, notifications, quality and Office previews')
        for width in [360,390,430,768,1366]:
            page.set_viewport_size({"width":width,"height":850})
            for name in ['commands','home','find','drafts','notifications','preferences','help','quality']:
                page.evaluate('(k)=>CoreDesk.show(k)',name)
                assert page.locator('#cd').evaluate('x=>x.offsetWidth<=innerWidth&&x.scrollWidth<=x.clientWidth+2'),(width,name)
            page.click('#cd [data-d=close]')
        print('PASS: 8 tool dialogs at five viewport widths')
        # Local-only phase four checks, all records and attachments are synthetic.
        failures=[]
        page.on('pageerror',lambda e:failures.append(str(e)))
        page.evaluate("CoreNav.go('register')")
        page.wait_for_selector('#fast-actions [data-fast=pin]')
        page.click('#fast-actions [data-fast=pin]')
        assert 'Unpin' in page.inner_text('#fast-actions')
        page.click('#qh [data-q=search]')
        page.fill('#fast-query','00-PGC01 AP001')
        wait_state("document.querySelector('#fast-core main').innerText.includes('QA-01') && document.querySelector('#fast-core main').innerText.includes('TEST-001')")
        page.locator('#fast-core article>button').first.click()
        page.wait_for_selector('#cd dl')
        page.click('#cd [data-d=close]')
        page.click('#fast-actions [data-fast=quality]')
        assert 'Missing target' in page.inner_text('#fast-core main')
        for width in [360,390,430,768,1366]:
            page.set_viewport_size({'width':width,'height':800})
            assert page.locator('#fast-core').evaluate('x=>x.offsetWidth<=innerWidth&&x.scrollWidth<=x.clientWidth+2'),width
        page.click('#fast-core [data-fast=close]')
        page.evaluate("CoreNav.go('o.events')")
        page.wait_for_selector('#q-unit')
        page.evaluate('evEdit()')
        page.fill('#ev-c','Draft trip reason')
        assert page.locator('#ev-body [capture=environment]').count()==1
        page.evaluate('evClose();evEdit()')
        page.once('dialog',lambda d:d.accept())
        page.click('#ev-body [data-fast=recover]')
        assert page.input_value('#ev-c')=='Draft trip reason'
        page.evaluate("""()=>{const x=CoreLocal.rows.qas2_op_events[0];document.querySelector('#ev-q').value=x.equipment;document.querySelector('#ev-k').value=x.kind;document.querySelector('#ev-a').value=evLocal(x.event_at)}""")
        prompts=[]
        page.once('dialog',lambda d:(prompts.append(d.message),d.dismiss()))
        page.evaluate("evSave(null,document.createElement('button'))")
        assert prompts and 'Possible duplicate' in prompts[0],prompts
        page.evaluate("evClose();isEdit()")
        page.fill('#ie-t','Sample issue')
        page.evaluate('isClose();isEdit()')
        page.once('dialog',lambda d:d.accept())
        page.click('#is-body [data-fast=recover]')
        assert page.input_value('#ie-t')=='Sample issue'
        page.evaluate("isClose();CoreNav.go('docs')")
        page.click('#doc-upload-btn')
        page.fill('#doc-title','Test file')
        page.evaluate('cancelDocForm();showUploadDoc()')
        page.once('dialog',lambda d:d.accept())
        page.click('#doc-upload-form [data-fast=recover]')
        assert page.input_value('#doc-title')=='Test file'
        page.evaluate('cancelDocForm()')
        # In-memory metadata only. No storage reads, uploads or remote connections.
        page.evaluate("""()=>{
            const a=CoreLocal.rows.qas2_documents
            for(let i=0;i<399;i++)a.push({id:1000+i,doc_no:'SYN-'+i,title:'Synthetic '+i,file_name:i+'.txt',revision:'Rev.1',file_data:'data:text/plain;base64,VEVTVA=='})
            CorePages.library('All')
        }""")
        assert page.locator('#view-docs .qextra [data-page^="file:"]').count()==24
        page.click('[data-page="files:1"]')
        assert 'Page 2' in page.inner_text('#view-docs .qextra')
        page.fill('#q-dsearch','SYN-398')
        page.wait_for_selector('[data-page="file:1398"]')
        page.click('[data-page="file:1398"]')
        page.wait_for_selector('#qm pre')
        assert page.inner_text('#qm pre')=='TEST'
        page.click('#qm [data-q=close]')
        page.evaluate('CoreLocal.rows.qas2_documents.splice(-399)')
        print('PASS: 399 synthetic attachments, 24-card pages, final attachment preview')
        page.evaluate("CoreNav.go('o.hours')")
        page.wait_for_selector('#op-body input.op-in')
        page.locator('#op-body input.op-in').first.fill('133')
        page.evaluate('opRenderHours()')
        page.once('dialog',lambda d:d.accept())
        page.click('#op-body [data-fast=recover]')
        assert page.locator('#op-body input.op-in').first.input_value()=='133'
        page.once('dialog',lambda d:d.accept())
        page.reload()
        page.fill('#login-user','demo01')
        page.fill('#login-pass','demo-only')
        page.click('#login-submit-btn')
        page.wait_for_selector('#qn .hs-nav button')
        page.evaluate('''()=>{
            const a=CoreLocal.rows.qas2_op_events
            for(let i=0;i<10000;i++)a.push({id:20000+i,equipment:'SyntheticUnit'+i,kind:'Test',event_at:'2026-12-01T00:00:00Z'})
        }''')
        page.keyboard.press('Control+k')
        page.fill('#fast-query','SyntheticUnit9999')
        wait_state("document.querySelector('#fast-core main').innerText.includes('SyntheticUnit9999')")
        assert page.locator('#fast-core article').count()==1
        page.fill('#fast-query','SyntheticUnit')
        wait_state("document.querySelector('#fast-core output').textContent.endsWith('of 10000')")
        assert page.locator('#fast-core article').count()==20
        page.click('#fast-core [data-fast=close]')
        page.evaluate("CoreLocal.rows.qas2_op_events.splice(-10000)")
        print('PASS: 10000 synthetic events searched with 20 rendered at once')
        assert not failures,failures[:2]
        print('PASS: cross-section search, review, responsive dialog, shortcut, event/issue/document/counter drafts and duplicate warning')
        page.evaluate("CoreNav.go('new')")
        page.fill('#f-desc','Draft recovery exercise')
        page.wait_for_selector('#cd-recover button')
        page.fill('#f-desc','')
        page.fill('#f-desc','Draft recovery exercise')
        page.once('dialog',lambda d:d.accept())
        page.reload()
        page.fill('#login-user','demo01')
        page.fill('#login-pass','demo-only')
        page.click('#login-submit-btn')
        page.wait_for_selector('#qh [data-q=more]')
        page.evaluate("CoreNav.go('new')")
        page.once('dialog',lambda d:d.accept())
        page.locator('#cd-recover button').first.click()
        assert page.input_value('#f-desc')=='Draft recovery exercise'
        page.once('dialog',lambda d:d.accept())
        page.click('#qn [data-q="section:punch"]')
        page.click('#section-hub [data-q=register]')
        page.wait_for_timeout(400)
        state=page.evaluate('''()=>[getActiveTabState(),currentUser?.role,CoreLocal.rows.qas2_tickets.length,document.querySelectorAll('#q-punch [data-ticket]').length,document.querySelector('#q-punch')?.innerText.slice(0,120)]''')
        assert state[0]=='register' and state[3]>0,state
        page.wait_for_selector('#q-punch [data-ticket]')
        page.locator('#q-punch [data-ticket]').first.check()
        page.fill('#qr-owner','Demo team B')
        page.fill('#qr-date',page.evaluate('CoreRules.add(CoreRules.day(),3)'))
        page.select_option('#qr-cat','Construction')
        page.once('dialog',lambda d:d.accept())
        page.click('[data-rg=apply]')
        wait_state("CoreLocal.rows.qas2_tickets.some(x=>x.responsible==='Demo team B'&&x.category==='Construction'&&x.deadline===CoreRules.add(CoreRules.day(),3))")
        page.once('dialog',lambda d:d.accept())
        page.click('[data-rg=undo]')
        wait_state("!CoreLocal.rows.qas2_tickets.some(x=>x.responsible==='Demo team B')")
        print('PASS: recover new punch text and undo owner, date and category batch')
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
    if not live:
        try:
            layout(browser)
        except Exception as error:
            import traceback
            line=next((frame.lineno for frame in reversed(traceback.extract_tb(error.__traceback__)) if frame.name=='layout'),0)
            detail=' '.join(str(error).split())[:450].replace('%','%25')
            print(f'::error file=dev/core/browser_test.py,line={line}::layout L{line} {type(error).__name__} {detail}')
            raise
    browser.close()
