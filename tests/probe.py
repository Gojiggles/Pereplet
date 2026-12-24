from pathlib import Path
import hashlib, json, os, tempfile
from playwright.sync_api import sync_playwright
base_dir=Path(__file__).resolve().parents[1]/"docs"
base=(base_dir/"Pereplet-2.1.1.html").as_uri()
tmp=tempfile.TemporaryDirectory()
os.chdir(tmp.name)
Path("testgames").mkdir()
pw=sync_playwright().start()
br=pw.chromium.launch(executable_path=os.getenv("CHROMIUM"))
p=br.new_page(offline=True, viewport={"width":1280,"height":800})
errs=[]
def err(e):
 print(e.stack);errs.append(str(e))
p.on('pageerror',err)
p.goto(base)
p.on('dialog',lambda d:d.accept())
p.set_default_timeout(8000)
def export(name):
 data=json.loads((base_dir/("demos/"+name+".json")).read_text(encoding="utf8"))
 p.evaluate("data=>loadProject(data,false)",data)
 assert not p.evaluate("check(P).filter(x=>!x.warn)")
 with p.expect_download() as d:p.evaluate("exportProject('html')")
 d.value.save_as("testgames/"+name+".html")
