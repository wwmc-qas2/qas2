"""Refresh the inline modules in wwmc.html. Run before release, after any CR build."""
from pathlib import Path
import sys
root=Path(__file__).resolve().parent
html=root.parents[1]/'wwmc.html'
data=html.read_bytes().decode()
for name in ['overview.css']+sorted(p.name for p in root.glob('*.js')):
    css=name.endswith('.css')
    start,end=[('<!-- '+k+' -->' if css else '// '+k) for k in ('CORE '+name,'END CORE '+name)]
    if data.count(start)!=1 or data.count(end)!=1: raise SystemExit('Check markers for '+name)
    module=(root/name).read_text().strip()
    if css: module='<style>\n'+module+'\n</style>'
    a=data.index(start)+len(start)
    data=data[:a]+'\n'+module+'\n'+data[data.index(end,a):]
if '--check' in sys.argv:
    if data.encode()!=html.read_bytes(): raise SystemExit('Stale bundle')
else: html.write_bytes(data.encode())
