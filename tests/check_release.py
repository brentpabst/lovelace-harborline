import base64, json, pathlib, re, subprocess, sys
from urllib.parse import urlsplit
ROOT=pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/'scripts'))
from build import example
expected={'home','security','weather','appliances'}
d=example()
assert {v['path'] for v in d['views']}==expected and len(d['views'])==4
assert 'Harborline' in (ROOT/'themes/harborline.yaml').read_text()
assert len(list((ROOT/'src/styles/extracted').glob('*.css')))==14
for path in ['src','dashboards','themes','examples']:
 for f in (ROOT/path).rglob('*'):
  if not f.is_file():continue
  s=f.read_text()
  hosts={urlsplit(x).hostname for x in re.findall(r'https?://[A-Za-z0-9./:-]+',s)}
  assert hosts <= ({'www.espn.com','a.espncdn.com','fonts.googleapis.com'} if path=='src' else set()),(f,hosts)
  if path=='src':
   assert 'navy-' not in s,(f,'old namespace')
  assert not re.search(r'(-----BEGIN [A-Z ]*PRIVATE KEY-----|ghp_[A-Za-z0-9]{30,}|eyJ[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{15,}\.)',s),f
  assert not re.search(r'(?i)https?://(?:localhost|127\.0\.0\.1|192\.168\.|10\.)',s),f
  ids=re.findall(r"""['"]((?:sensor|binary_sensor|camera|calendar|weather|alarm_control_panel|lock|cover|climate|person|device_tracker|button|select|switch|event|sun|zone)\.[a-z0-9_]+)['"]""",s)
  assert all('.harborline_example' in i or i=='sun.sun' for i in ids),(f,ids)
def build():
 subprocess.run([sys.executable,str(ROOT/'scripts/build.py')],check=True,capture_output=True)
 return json.loads((ROOT/'release/build-manifest.json').read_text())
a=build(); assert a==build()
for f in list((ROOT/'dist').rglob('*.mjs'))+list((ROOT/'dist').rglob('*.js')):
 assert '__HARBORLINE_CSS__' not in f.read_text(),f
 subprocess.run(['node','--check',str(f)],check=True)
subprocess.run(['node',str(ROOT/'tests/appliance-controls.mjs')],check=True)
subprocess.run(['node',str(ROOT/'tests/lock-confirmation.mjs')],check=True)
subprocess.run(["node",str(ROOT/"tests/drawer-portability.mjs")],check=True)
subprocess.run([sys.executable,str(ROOT/'scripts/make_demo.py')],check=True)
assert example()==d, 'Fictional demo generator is not reproducible'
print('PASS: four fictional views, responsive bindings, 14 stylesheet sources, deterministic release, standalone example')
