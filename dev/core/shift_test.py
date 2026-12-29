"""Isolated shift exercises. Only the generated local file is reachable."""
import tempfile, traceback
from pathlib import Path

def run(browser,fixture):
    results=[]
    def exercise(fn):
        ctx=browser.new_context(service_workers='block',timezone_id='Asia/Riyadh',viewport={'width':1366,'height':850})
        ctx.route('**/*',lambda r:r.continue_() if r.request.url==fixture.as_uri() else r.abort())
        errors=[]
        def login(user='demo01'):
            page=ctx.new_page()
            page.set_default_timeout(5000)
            page.on('pageerror',lambda e:errors.append(str(e)))
            page.on('dialog',lambda d:d.accept())
            page.goto(fixture.as_uri())
            page.fill('#login-user',user)
            page.fill('#login-pass','demo-only')
            page.click('#login-submit-btn')
            page.wait_for_selector('#qn .hs-nav button')
            page.wait_for_timeout(260)
            return page
        try:
            fn(ctx,login)
            assert not errors,errors[:3]
            print('SHIFT PASS',fn.__name__,flush=True)
        except Exception as e:
            line=[f.lineno for f in traceback.extract_tb(e.__traceback__) if f.filename==__file__][-1]
            print('SHIFT FAIL',fn.__name__,line,str(e)[:320],errors[:2],flush=True)
            results.append(fn.__name__)
        finally:
            ctx.close()
    @exercise
    def operations(ctx,login):
        p=login('demo03')
        p.evaluate("CoreNav.go('o.hours')")
        p.wait_for_selector('#op-body input.op-in')
        p.click('.qa-guide summary')
        assert 'Riyadh' in p.inner_text('.qa-guide')
        p.click('.qa-guide summary')
        assert p.evaluate("opHoursOnDay('GT11',CoreRules.add(CoreRules.day(),-1)).h")==22
        p.locator('#op-body input[data-code=GT11]').first.fill('137')
        p.evaluate("opSaveHours(document.createElement('button'))")
        assert p.evaluate("CoreLocal.rows.qas2_op_hours.some(x=>x.equip_code==='GT11'&&x.reading_date===CoreRules.day()&&x.hours===137)"),p.inner_text('#toast')
        p.evaluate("CoreNav.go('o.meters')")
        p.wait_for_selector('#op-body input[data-m="DOT-1"]',state='attached')
        assert p.evaluate("opMReading('DOT-1',CoreRules.day())===CoreLocal.rows.qas2_op_meter_readings.find(r=>r.meter_code==='DOT-1'&&r.reading_date===CoreRules.day()).value")
        p.evaluate("CoreNav.go('o.co')")
        p.wait_for_selector('.p-month')
        assert p.evaluate("opDue(opGroups.find(g=>g.grp==='QA'),CoreRules.day()).late")==1
        p.evaluate("CoreNav.go('o.events')")
        p.wait_for_selector('#q-unit')
        p.evaluate("evEdit()")
        p.fill('#ev-q','GT12')
        p.fill('#ev-c','Synthetic shift event')
        p.evaluate("evSave(null,document.createElement('button'))")
        assert p.evaluate("CoreLocal.rows.qas2_op_events.some(r=>r.cause==='Synthetic shift event')"),p.inner_text('#toast')
        p.evaluate("CoreNav.go('o.issues')")
        p.wait_for_timeout(300)
        p.evaluate("isEdit()")
        p.fill('#ie-t','Synthetic feedback check')
        p.fill('#ie-e','GT12')
        p.evaluate("isSave(null,document.createElement('button'))")
        assert p.evaluate("CoreLocal.rows.qas2_issues.some(r=>r.title==='Synthetic feedback check')"),p.inner_text('#toast')
        assert p.evaluate("CoreRecords.related('GT12').some(r=>r.t==='issues')")
    @exercise
    def punch_lifecycle(ctx,login):
        p=login('demo02')
        p.evaluate("CoreNav.go('new')")
        p.wait_for_selector('#f-desc')
        p.fill('#f-system','GT11')
        p.fill('#f-kks','00PGC01AP001')
        p.fill('#f-desc','Shift test leak')
        p.select_option('#f-priority','B')
        p.evaluate("document.querySelector('#f-raised').value='Training supervisor'")
        p.click('#submit-btn')
        p.wait_for_timeout(550)
        ref=p.evaluate("CoreLocal.rows.qas2_tickets.find(t=>t.description==='Shift test leak')?.id")
        assert ref,p.inner_text('#toast')
        for action,expected in [('closeTicket','CLOSED'),('reopenTicket','OPEN')]:
            p.evaluate('id=>window["'+action+'"](id)',ref)
            status=p.evaluate("id=>CoreLocal.rows.qas2_tickets.find(t=>t.id===id).status",ref)
            assert status==expected,status
            assert p.evaluate("CoreSections.counts().register[0]===CoreLocal.rows.qas2_tickets.filter(t=>!t.deleted_at&&t.status!=='CLOSED').length")
        assert p.evaluate("CoreRecords.related('00-PGC01 AP001').some(v=>v.x.description==='Shift test leak')")
    @exercise
    def clarification(ctx,login):
        p=login()
        p.evaluate("CoreNav.go('cr')")
        p.wait_for_timeout(350)
        # Test-only routing and signature placeholders. No employee records or live signatures.
        p.evaluate("""async()=>{
          crmCfg.lead={id:currentUser.id,name:'Demo reviewer'}
          await pidPutSet('crm_sig:'+currentUser.id,{ref:'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII='})
          crmNew('Q2');crmDoc.no='QA-SHIFT-05';crmDoc.f.subject='Synthetic control check'
          crmDoc.sec[CRM_SEC[0][0]]='Synthetic review only'
        }""")
        assert p.evaluate("crmSave(true)")
        for target in ('O&M Lead Review','SPV Review','With EPC','EPC Response Received','Closed'):
            assert p.evaluate('to=>crmNextActs(crmDoc).some(a=>a.to===to)',target),target
            p.evaluate("""async to=>{
               if(to==='With EPC')window._crmSpv={name:'Demo control',date:crmToday()}
               if(to==='EPC Response Received')crmDoc.resp.epc='Test reply'
               if(to==='Closed')crmDoc.resp.dec='Accepted'
               await crmGo(to)
            }""",target)
            assert p.evaluate("CoreLocal.rows.qas2_op_settings.find(x=>x.key==='crm:'+crmDoc.k)?.value.status")==target,(target,p.inner_text('#toast'))
        assert p.evaluate("CoreLocal.rows.qas2_mr_cr_cases.some(x=>x.cr_no==='QA-SHIFT-05'&&x.status==='Closed')")
    @exercise
    def library_and_restore(ctx,login):
        p=login()
        p.evaluate("CoreNav.go('docs')")
        for rev in ('Rev.1','Rev.2'):
            p.click('#doc-upload-btn')
            p.fill('#doc-title','Synthetic file')
            p.fill('#doc-no','QA-SHIFT')
            p.fill('#doc-rev',rev)
            p.set_input_files('#doc-file',{'name':'sample.txt','mimeType':'text/plain','buffer':rev.encode()})
            p.wait_for_timeout(180)
            p.click('#doc-upload-form .btn.primary')
            p.wait_for_timeout(260)
            assert p.evaluate("v=>CoreLocal.rows.qas2_documents.some(x=>x.doc_no==='QA-SHIFT'&&x.revision===v)",rev),p.inner_text('#toast')
        p.evaluate("CorePages.library('History')")
        assert p.locator('#view-docs .qextra').inner_text().count('QA-SHIFT')==2
        p.evaluate("CoreLocal.backup(true).then(()=>true)")
        p.click('#qh [data-q=more]')
        p.click('[data-core=restore]')
        p.wait_for_timeout(400)
        assert 'temporary copy removed' in p.inner_text('#core-state output'),p.inner_text('#core-state output')
        assert p.evaluate("""async()=>{const b=await CoreLocal.backup(false);b.data+='x';try{await CoreLocal.unpack(b);return false}catch{return true}}""")
        p.evaluate("""async()=>{const d=new DataTransfer();d.items.add(new File([new Uint8Array(10485761)],'oversize.pdf'));const f=document.querySelector('#doc-file');f.files=d.files;await handleDocFile(f)}""")
        assert 'too large' in p.inner_text('#toast')
    @exercise
    def contention(ctx,login):
        a=login();b=login()
        a.evaluate("sbFetch('qas2_op_events?id=eq.1','PATCH',{cause:'First shift'})")
        assert b.evaluate("""async()=>{try{await sbFetch('qas2_op_events?id=eq.1','PATCH',{cause:'Old tab'});return false}catch{return true}}""")
        assert login().evaluate("CoreLocal.rows.qas2_op_events.find(x=>x.id===1).cause")== 'First shift'
        assert login('demo03').evaluate("CoreLocal.rows.qas2_op_events.find(x=>x.id===1).cause")!='First shift'
    @exercise
    def offline_session(ctx,login):
        p=login()
        ctx.set_offline(True)
        p.wait_for_timeout(200)
        p.evaluate("sbFetch('qas2_op_events?id=eq.1','PATCH',{cause:'Offline edit'})")
        assert p.evaluate('CoreLocal.health.pending')>0
        ctx.set_offline(False);p.wait_for_timeout(350)
        assert p.evaluate('CoreLocal.health.pending')==0
        assert p.evaluate("""()=>{coreUntil=Date.now()-1;try{coreBearer();return false}catch(e){return /expired/.test(e.message)}}""")
        p.evaluate("coreEnd('Session ended. Sign in again.')")
        p.wait_for_selector('#login-user')
        assert p.is_hidden('#main-app') and not p.input_value('#login-pass')
        p.fill('#login-user','demo01');p.fill('#login-pass','demo-only');p.click('#login-submit-btn')
        p.wait_for_selector('#qn .hs-nav button')
        p.click('#qh [data-q=profile]');p.click('#qm [data-q=logout]')
        p.wait_for_selector('#login-user')
    @exercise
    def two_writers(ctx,login):
        a,b=login(),login()
        for page in [a,b]:
            page.evaluate("""()=>{const c=new BroadcastChannel('demo-race')
             window.finished=null
             window.race=c
             c.onmessage=async e=>{
               try{await sbFetch('qas2_op_events?id=eq.1','PATCH',{cause:'edit '+e.data});window.finished='saved'}
               catch(err){window.finished='conflict'}
             }}""")
        a.evaluate("()=>{const trigger=new BroadcastChannel('demo-race');trigger.postMessage('same revision');trigger.close()}")
        for page in [a,b]:page.wait_for_timeout(350)
        assert sorted([page.evaluate('window.finished') for page in [a,b]])==['conflict','saved']
    @exercise
    def scale(ctx,login):
        p=login()
        p.evaluate("""()=>{const a=CoreLocal.rows.qas2_op_events
          for(let i=0;i<100000;i++)a.push({id:20000+i,equipment:'UnitData'+i,kind:'Synthetic',event_at:'2026-12-01T00:00:00Z'})}""")
        p.keyboard.press('Control+k')
        p.fill('#fast-query','UnitData99999')
        p.locator('#fast-core article').filter(has_text='UnitData99999').wait_for()
        assert p.locator('#fast-core article').count()==1
        p.fill('#fast-query','UnitData')
        p.locator('#fast-core output').filter(has_text='of 100000').wait_for()
        assert p.locator('#fast-core article').count()==20
    @exercise
    def section_walkthrough(ctx,login):
        p=login()
        routes=p.evaluate(r"""async()=>{
          const q=s=>document.querySelector(s),all=s=>[...document.querySelectorAll(s)]
          const result=[],skip=new Set(['users','activity','backups'])
          const delay=ms=>new Promise(r=>setTimeout(r,ms))
          for(const section of all('#qn .hs-nav button').map(b=>b.dataset.q)){
            await CoreNav.go(section)
            const keys=all('#section-hub .hs-list button').map(b=>b.dataset.q)
            for(const k of keys){
              if(skip.has(k))continue
              try{
                await CoreNav.go(section)
                const b=all('#section-hub .hs-list button').find(x=>x.dataset.q===k)
                if(!b||b.disabled||!b.offsetHeight)throw Error('card unavailable')
                b.click()
                await delay(260)
                const modal=q('dialog[open],#sn-bg.show,#pli-bg.show'),target=modal||q('.view.active')
                if(!target?.offsetHeight||!target.innerText.trim())throw Error('empty destination')
                if(!modal&&!q('#section-hub').hidden)throw Error('card did not open')
                if(k.startsWith('o.')&&opPage!==k.slice(2))throw Error('unexpected operation')
                if(k.startsWith('m.')&&CoreNav.key()!==k)throw Error('monthly: '+CoreNav.key())
                if(k.startsWith('l.')&&CorePages.category!==k.slice(2))throw Error('library: '+CorePages.category)
                const controls=[...target.querySelectorAll('button,summary,input,select,textarea,a[href]')].filter(x=>!x.closest('[id*=handover],#ho-bg,#view-users')&&x.getClientRects().length)
                const last=controls.filter(x=>!x.disabled).at(-1)
                if(last)last.scrollIntoView({block:'center'})
                const missing=[]
                for(const x of controls)for(const a of ['oninput','onchange','onclick']){
                  const fn=(x.getAttribute(a)||'').trim().match(/^(?:return )?([\w$]+)\(/)?.[1]
                  if(fn&&!['if','for','switch'].includes(fn)&&typeof window[fn]!=='function')missing.push(fn)
                }
                const inactive=controls.filter(x=>x.disabled).map(x=>x.id||x.title||x.getAttribute('aria-label')||x.textContent.trim().slice(0,42)||x.tagName)
                result.push([k,controls.length,inactive.length,missing,inactive])
              }catch(err){result.push([k,0,0,[err.message]])}
              finally{for(const d of all('dialog[open]'))d.close();snClose();pliClose()}
            }
          }
          return result
        }""")
        print('SHIFT sweep',len(routes),'cards',sum(a[1] for a in routes),'visible controls',sum(a[2] for a in routes),'disabled instances',flush=True)
        for row in routes:
            if row[2]:print('INACTIVE',row[0],row[4],flush=True)
        bad=[r for r in routes if r[3]]
        assert not bad,bad
        assert len(routes)==len(set(x[0] for x in routes))>=60
    @exercise
    def twelve_hour_session(ctx,login):
        ctx.clock.install()
        p=login('demo03')
        start=p.evaluate('Date.now()')
        for i in range(15):
            old=p.evaluate('coreUntil')
            ctx.clock.fast_forward(48*60*1000+50)
            p.wait_for_timeout(65)
            assert p.evaluate('old=>coreUntil>old&&currentUser?.username==="demo03"',old),i
        assert p.evaluate('Date.now()')-start>=43200000
        p.evaluate("testAccess=''")
        ctx.clock.fast_forward(49*60*1000)
        p.wait_for_selector('#login-user')
        assert p.is_hidden('#main-app')
    @exercise
    def attachment_limits(ctx,login):
        p=login()
        p.evaluate("CoreNav.go('docs')")
        p.click('#doc-upload-btn')
        result=p.evaluate("""async()=>{
           const data=new Uint8Array(8*1024*1024)
           for(let i=0;i<data.length;i+=16381)data[i]=(i%255)+1
           const f=document.querySelector('#doc-file'),d=new DataTransfer()
           d.items.add(new File([data],'test.bin',{type:'application/octet-stream'}))
           f.files=d.files;await handleDocFile(f)
           const raw=atob(pendingDocFileData.split(',')[1])
           return pendingDocFileReady&&raw.length===data.length&&data.every((v,i)=>raw.charCodeAt(i)===v)
        }""")
        assert result
        p.evaluate('cancelDocForm()')
    @exercise
    def changeover(ctx,login):
        p=login('demo02')
        p.evaluate("CoreNav.go('o.co')")
        p.wait_for_selector('.p-month')
        p.evaluate("opCOOpen('QA')")
        p.wait_for_selector('#op-co-rem')
        p.fill('#op-co-rem','Training changeover')
        p.evaluate("opCOSave(document.createElement('button'))")
        assert p.evaluate("CoreLocal.rows.qas2_op_changeovers.some(x=>x.remarks==='Training changeover')"),p.inner_text('#toast')
        assert p.evaluate("CoreRecords.related('GT12').some(r=>r.t==='op_changeovers'&&r.x.new_duty.includes('GT12'))")
        assert p.evaluate("CoreRecords.related('GT11').some(r=>r.t==='op_changeovers'&&r.x.remarks==='Training changeover')")
        assert p.evaluate("opDue(opGroups.find(g=>g.grp==='QA'),CoreRules.day()).due>CoreRules.day()")
    if results:raise AssertionError(results)
