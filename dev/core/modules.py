"""Round-trip the existing marked modules for isolated builds; never edit the source HTML."""
from pathlib import Path
import re, hashlib, json, sys
pattern=re.compile(r'^// CORE ([a-z0-9-]+\.js)\n(.*?)^// END CORE \1(?=\n|$)',re.M|re.S)
def parts(source):
    files={}
    def take(m):
        name=m[1]
        if name in files:raise ValueError('Duplicate module '+name)
        files[name]=m[2]
        return '// CORE '+name+'\n/* @include '+name+' */\n// END CORE '+name
    shell=pattern.sub(take,source)
    return shell,files

def assemble(shell,files):
    return re.sub(r'^/\* @include ([a-z0-9-]+\.js) \*/\n',lambda m:files[m[1]],shell,flags=re.M)

def bundle(source,folder=None):
    shell,files=parts(source)
    if len(files)<20 or assemble(shell,files)!=source:raise ValueError('Module round trip failed')
    if folder:
        folder=Path(folder)
        folder.mkdir(exist_ok=False,parents=True)
        for name,data in {**files,'shell.html':shell}.items():
            (folder/name).write_text(data)
        (folder/'manifest.json').write_text(json.dumps({k:hashlib.sha256(v.encode()).hexdigest() for k,v in files.items()},indent=2))
    return assemble(shell,files)
if __name__=='__main__':
    src=(Path(__file__).resolve().parents[2]/'wwmc.html').read_text()
    bundle(src,sys.argv[1] if len(sys.argv)>1 else None)
    print(len(parts(src)[1]),'modules verified')
