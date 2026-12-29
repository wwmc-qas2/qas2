from pathlib import Path
import hashlib,sys
src=Path(sys.argv[1]).read_bytes()
assert hashlib.sha1(b'blob '+str(len(src)).encode()+b'\0'+src).hexdigest()=='757e8b35056ae405232ffac8b5ec5b890e01cab3','Unexpected production revision. Rebase and retest'
css=Path(__file__).with_name('navigation.css').read_bytes()
patch=b'<style id="core-rc" media="screen">'+css+b'</style>\n'
out=src.replace(b'</head>',patch+b'</head>',1)
assert out!=src and out.replace(patch,b'',1)==src
p=Path(sys.argv[2])
assert p.resolve()!=Path(sys.argv[1]).resolve()
p.write_bytes(out)
