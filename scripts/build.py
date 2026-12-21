#!/usr/bin/env python3
"""Build Harborline frontend and example without reading private data."""
import base64, hashlib, json, pathlib, shutil, re
from collections import Counter
ROOT=pathlib.Path(__file__).resolve().parents[1]
def files(root):return sorted(f for f in root.rglob('*') if f.is_file())
def data(p):return json.loads(p.read_text())
def write(p,o):p.parent.mkdir(parents=True,exist_ok=True);p.write_text(json.dumps(o,indent=2,ensure_ascii=False)+'\n')
def example(prefix='/hacsfiles/lovelace-harborline/assets'):
    c=data(ROOT/'dashboards/harborline.example.json')
    seen=Counter()
    def resolve(o):
        if isinstance(o,list):return [resolve(x) for x in o]
        if isinstance(o,str):return o.replace('__HARBORLINE_ASSETS__',prefix)
        if not isinstance(o,dict):return o
        if '$binding' in o:
            assert set(o)<= {'$binding','visibility','grid_options'},o
            k=o['$binding'];seen[k]+=1
            return resolve(c['bindings'][k])|{n:resolve(v) for n,v in o.items() if n!='$binding'}
        return {k:resolve(v) for k,v in o.items()}
    dashboard=resolve(c['dashboard'])
    assert set(seen)==set(c['bindings']) and all(n==2 for n in seen.values()),seen
    return dashboard
def main():
    src=ROOT/'src';dest=ROOT/'dist'
    if dest.exists():shutil.rmtree(dest)
    dest.mkdir()
    h=hashlib.sha256()
    for f in files(src)+files(ROOT/'dashboards')+files(ROOT/'themes')+[pathlib.Path(__file__)]:
        h.update(str(f.relative_to(ROOT)).encode()+b'\0'+f.read_bytes()+b'\0')
    version='r-'+h.hexdigest()[:12]
    for f in files(src):
        rel=f.relative_to(src)
        if list(rel.parts[:2])==['styles','extracted']:continue
        target=dest/('harborline.js' if rel.as_posix()=='index.mjs' else rel)
        target.parent.mkdir(exist_ok=True,parents=True)
        if f.suffix=='.mjs':
            target.write_text(re.sub(r'__HARBORLINE_CSS__([\w.-]+\.css)__',
                lambda m:'data:text/css;base64,'+base64.b64encode((src/'styles/extracted'/m[1]).read_bytes()).decode(),f.read_text()))
        else:shutil.copyfile(f,target)
    docs=ROOT/'release';docs.mkdir(exist_ok=True)
    write(docs/'harborline.example.yaml',example())
    shutil.copyfile(ROOT/'themes/harborline.yaml',docs/'harborline.yaml')
    write(docs/'build-manifest.json',{'version':version,'entry':'harborline.js',
        'sha256':{str(p.relative_to(dest)):hashlib.sha256(p.read_bytes()).hexdigest() for p in files(dest)}})
    print(version)
if __name__=='__main__':main()
