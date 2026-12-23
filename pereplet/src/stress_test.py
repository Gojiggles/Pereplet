"""Local media, backup and undo regression with 120 distinct PNG files."""

from pathlib import Path
import os, sys, tempfile, zipfile
from playwright.sync_api import sync_playwright

folder = Path(sys.argv[1]).resolve()
with tempfile.TemporaryDirectory() as tmp, sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.environ.get("CHROME"))
    page = browser.new_page(offline=True)
    page.on("dialog", lambda d: d.accept())
    page.on("pageerror", lambda e: print(e))
    page.goto((folder / "Pereplet.html").as_uri())
    page.wait_for_function("P?.assets?.length>0")
    res = page.evaluate("""async () => {
        loadProject(fresh(),false)
        const c=document.createElement('canvas'), files=[]
        c.width=256; c.height=160
        const ctx=c.getContext('2d'), px=ctx.createImageData(c.width,c.height)
        for(let i=0;i<120;i++) {
            for(let j=0;j<px.data.length;j+=65536)
                crypto.getRandomValues(px.data.subarray(j,j+65536))
            ctx.putImageData(px,0,0)
            files.push(new File([await new Promise(r=>c.toBlob(r))],i+'.png',{type:'image/png'}))
        }
        await addFiles(files)
        edit(()=>{P.assets.forEach((a,i)=>{const s=make.scenes();s.name='Сцена '+i;s.blocks=[makeMedia('image',a.id)];s.x=i*260;P.scenes.push(s)})},false)
        for(let i=0;i<60;i++) edit(()=>{P.title='Проект '+i},false)
        backup();await saving
        const history=JSON.stringify(past)
        return [totalBytes(P.assets),past.length,history.length,history.includes('base64,'),localStorage.getItem(BACKUP).length,vault.size]
    }""")
    print("PNG bytes, undo count, undo chars, embedded, backup chars, files", res)
    assert (
        res[0] > 18_000_000
        and res[1] == 60
        and not res[3]
        and res[4] < 100000
        and res[5] == 120
    )
    page.reload()
    page.wait_for_function("P?.assets?.length===120 && vault.size===120")
    with page.expect_download() as d:
        page.evaluate("run('project')")
    f = Path(tmp) / "stress.zip"
    d.value.save_as(f)
    with zipfile.ZipFile(f) as z:
        assert len(z.namelist()) == 121 and z.testzip() is None
    page.evaluate("loadProject(fresh(),false)")
    page.locator("#import").set_input_files(f)
    page.wait_for_function("P?.assets?.length===120 && vault.size===120")
    assert page.evaluate("totalBytes(P.assets)") == res[0]
    print("IndexedDB reload and ZIP roundtrip OK")
    browser.close()
