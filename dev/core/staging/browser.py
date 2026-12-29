"""No external requests or real credentials. Two browsers share an in-memory model of the staging API."""
import json,sys,subprocess,uuid
from pathlib import Path
def run(browser,base):
    app=base.with_name('CORE_Staging.html')
    subprocess.run([sys.executable,str(Path(__file__).with_name('build.py')),str(base),str(app)],check=True)
    context=browser.new_context(service_workers='block')
    context.route('**/*',lambda r:r.continue_() if r.request.url==base.as_uri() else r.abort())
    p=context.new_page();p.goto(base.as_uri())
    data=p.evaluate('CoreLocal.rows')
    context.close()
    for key in 'counters photos op_changeovers ticket_updates mr_monthly mr_ops_daily issue_updates'.split():
        data.setdefault('qas2_'+key,[])
    rev={k:0 for k in data}
    from urllib.parse import urlparse
    url=json.loads(Path(__file__).with_name('stage.json').read_text())['url']
    profiles={}
    errors=[]
    def respond(r):
        request=r.request
        if request.url==app.as_uri():return r.continue_()
        if not request.url.startswith(url+'/'):return r.abort()
        def reply(obj,status=200):
            r.fulfill(json=obj,status=status,headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'authorization,content-type,apikey','Access-Control-Allow-Methods':'GET,POST,OPTIONS'})
        if request.method=='OPTIONS':return reply({})
        path=urlparse(request.url).path
        body=request.post_data_json if request.method=='POST' else {}
        if path=='/auth/v1/token':
            name=body['email'].split('@')[0]
            role={'stage01':'admin','stage02':'supervisor','stage03':'user','stage04':'viewer'}.get(name)
            if not role or body['password']!='browser-test':return reply({},401)
            token=str(uuid.uuid4())
            profiles[token]=dict(id=name,username=name,name=name,role=role,auth_user_id=name,active=True)
            return reply(dict(access_token=token,refresh_token='test-refresh',user={'id':name},expires_in=3600))
        profile=profiles.get(request.headers.get('authorization','').split(' ')[-1])
        if not profile:return reply({},401)
        if path.endswith('core_current_profile'):return reply([profile])
        if path.endswith('stage_sets'):
            return reply([dict(dataset=k,payload=v,revision=rev[k]) for k,v in data.items() if profile['role']!='viewer' or k not in ['qas2_tickets','qas2_daily_reports','qas2_ticket_updates','qas2_photos']])
        if path.endswith('stage_commit'):
            changes=body['changes']
            if profile['role']=='viewer' or any(rev[k]!=v['rev'] for k,v in changes.items()):return reply({},409)
            for k,v in changes.items():
                data[k]=v['rows'];rev[k]+=1
            return reply({k:rev[k] for k in changes})
        return reply({},403)
    contexts=[]
    def login(n):
        c=browser.new_context(service_workers='block')
        contexts.append(c);c.route('**/*',respond)
        p=c.new_page();p.set_default_timeout(6000)
        p.on('pageerror',lambda e:errors.append(str(e)))
        p.goto(app.as_uri());p.fill('#login-user','stage0'+str(n));p.fill('#login-pass','browser-test')
        p.click('#login-submit-btn');p.wait_for_timeout(800)
        if p.is_hidden('#main-app'):raise AssertionError((p.inner_text('#login-error'),errors))
        assert p.evaluate('CoreLocal.session')=='stage0'+str(n)
        return p
    a=login(1);b=login(2)
    a.evaluate("sbFetch('qas2_op_events?id=eq.1','PATCH',{cause:'Shared QA'})")
    assert data['qas2_op_events'][0]['cause']=='Shared QA'
    assert b.evaluate("""async()=>{try{await sbFetch('qas2_op_events?id=eq.1','PATCH',{cause:'Stale'});return false}catch{return true}}""")
    assert login(3).evaluate('CoreLocal.rows.qas2_op_events[0].cause')=='Shared QA'
    assert login(4).evaluate('CoreLocal.rows.qas2_tickets.length')==0
    assert not errors,errors[:3]
    for c in contexts:c.close()
    print('STAGING PASS four browsers, shared synthetic record, stale edit rejected, viewer filtering',flush=True)
