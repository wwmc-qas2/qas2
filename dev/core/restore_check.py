"""Rehearse an export offline. No network, no extraction, no persistent tables."""
import hashlib,json,re,sqlite3,sys,zipfile

def require(ok,message):
    if not ok: raise ValueError(message)

def check(stream):
    db=sqlite3.connect(':memory:')
    db.execute('create table records(source text, position integer, payload text, primary key(source,position))')
    db.execute('create table attachments(ref text primary key, data blob)')
    with zipfile.ZipFile(stream) as z, db:
        require(len(z.namelist())==len(set(z.namelist())),'duplicate ZIP entries')
        m=json.loads(z.read('manifest.json'))
        require(m['status']=='exported' and not m['problems'],'incomplete export')
        require(m['tables'] and set(m['requested'])==set(m['tables']),'missing tables')
        require(len(m['requested'])==len(m['tables']),'duplicate table request')
        files=[o['name'] for o in m['objects']]
        require(all(re.fullmatch(r'files/[0-9]{6,}_[^/\\]+',n) for n in files),'invalid attachment path')
        require(len(files)==len(set(files)),'attachment reused')
        allowed={'manifest.json','README.txt',*files,*('data/'+t+'.json' for t in m['tables'])}
        require(all(n in allowed or n in ('data/','files/') for n in z.namelist()),'unexpected entry')
        def read(name,meta):
            raw=z.read(name)
            require(hashlib.sha256(raw).hexdigest()==meta['sha256'],'checksum mismatch')
            return raw
        refs=set()
        def walk(x):
            if isinstance(x,str) and x.startswith('sbs:'): refs.add(x)
            elif isinstance(x,dict):
                for v in x.values():walk(v)
            elif isinstance(x,list):
                for v in x:walk(v)
        for name,meta in m['tables'].items():
            require(re.fullmatch('qas2_[a-z0-9_]+',name),'unexpected table')
            rows=json.loads(read('data/'+name+'.json',meta))
            require(isinstance(rows,list) and len(rows)==meta['rows'],'incorrect count')
            for i,row in enumerate(rows):
                require(isinstance(row,dict),'invalid record')
                if name=='qas2_users':
                    require(set(row)<=set(('id','name','username','role','active','created_at')),'unexpected user fields')
                walk(row)
                if name=='qas2_om_files' and row.get('kind')=='file':
                    refs.add('sbs:qas2-om-manuals/'+row['storage_path'])
                db.execute('insert into records values (?,?,?)',(name,i,json.dumps(row)))
            restored=[json.loads(v[0]) for v in db.execute('select payload from records where source=? order by position',(name,))]
            require(restored==rows,'record restore mismatch')
        for item in m['objects']:
            data=read(item['name'],item)
            require(len(data)==item['bytes'],'size mismatch')
            db.execute('insert into attachments values (?,?)',(item['ref'],data))
            require(db.execute('select data from attachments where ref=?',(item['ref'],)).fetchone()[0]==data,'file restore mismatch')
        require(refs=={r[0] for r in db.execute('select ref from attachments')},'reference mismatch')
        require(db.execute('pragma integrity_check').fetchone()[0]=='ok','integrity check failed')
        print('Offline restore OK',len(m['tables']),'tables',db.execute('select count(*) from records').fetchone()[0],'rows',len(refs),'files')
    db.close()
if __name__=='__main__':
    check(sys.argv[1])
