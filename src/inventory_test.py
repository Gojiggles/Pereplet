"""Pereplet 1.5: offline localization, portable projects and built-in inventory."""

from pathlib import Path
import os, sys, tempfile, json
from playwright.sync_api import sync_playwright

root = Path(sys.argv[1]).resolve()


def click(f, label):
    f.get_by_role("button", name=label, exact=True).first.click()


def game(f):
    f.locator(".bagButton").wait_for()
    ev = f.evaluate
    state = lambda: ev("SugarCube.State.variables.rpg")
    timeline = lambda: ev("[SugarCube.State.activeIndex,SugarCube.State.size]")
    hit = lambda label: click(f, label)
    loc = f.locator
    first = state()
    hit("Inventory")
    assert timeline() == [0, 1] and loc(".bagEntry").count() == 2
    search = loc(".bagFilter input")
    search.fill("ZZZ")
    assert loc(".bagEmpty").inner_text() == "No matches"
    search.fill("keeper")
    assert loc(".bagEntry").count() == 1
    search.fill("")
    f.get_by_label("Category", exact=True).select_option(label="Supplies")
    assert loc(".bagEntry").count() == 1
    f.get_by_label("Sort by", exact=True).select_option("qty")
    hit("Close subscene")
    assert state() == first
    hit("Call out to the guide")
    hit("Open inventory")
    assert loc("dialog.subscene[open]").count() == 2
    search.fill("crimson")
    hit("Drink")
    assert search.input_value() == "crimson"
    assert loc(".useItem").is_disabled()
    assert state()["p"]["hp"] == 100 and state()["i"]["flask"] == 1
    assert "100" in loc(".bagDetail .log").inner_text()
    assert ev("SugarCube.State.current.variables.rpg.i.flask") == 1
    loc(".inventoryWindow .subClose").click()
    assert loc("dialog.subscene[open]").count() == 1
    assert state()["p"]["talks"] == 1
    hit("Say goodbye")
    assert timeline() == [0, 1]
    s = state()
    assert (
        s["p"]["sys_current"] == "Old Road"
        and s["p"]["sys_previous"] == s["p"]["sys_subscene"] == ""
    )
    hit("Take the path")
    hit("Strike with your sword")
    random = state()
    hit("Back")
    hit("Back")
    assert state() == s
    hit("Inventory")
    hit("Close subscene")
    hit("Forward")
    hit("Forward")
    assert state() == random
    hit("Saves")
    hit("Save")
    hit("Inventory")
    hit("Drink")
    assert loc(".bagEntry").count() == 1 and state()["i"]["flask"] == 0
    hit("Close subscene")
    hit("Saves")
    hit("Load")
    f.wait_for_function("SugarCube.State.variables.rpg.i.flask===1")
    assert state() == random
    print(
        "Preview/export, filters, nested use, empty stack, saves and history OK",
        f.url[:30],
    )


def suite(b, d):
    p = b.new_page(offline=True, viewport=dict(width=1280, height=800))
    p.set_default_timeout(11000)
    p.on("dialog", lambda d: d.accept())
    errors = []
    p.on("pageerror", lambda e: (errors.append(str(e)), print("Error", e, e.stack)))
    p.on(
        "request",
        lambda r: (
            errors.append(r.url) if r.url.startswith(("http:", "https:")) else None
        ),
    )
    L = p.locator
    E = p.evaluate
    hit = lambda s: click(p, s)

    def editor():
        p.goto((root / "Pereplet.html").as_uri())
        L("#canvas").wait_for()

    def preview():
        hit("Test")
        return L("#modal iframe").element_handle().content_frame()

    editor()
    L(".inspector input[type=text]").first.fill("Инвентарь")
    original = E("JSON.stringify(P)")
    hit("English")
    assert E("JSON.stringify(P)") == original and E("P.language") == "ru"
    hit("Settings")
    L("#editorLanguage").select_option("ru")
    assert E("uiLang") == "ru"
    L("#editorLanguage").select_option("en")
    assert E("JSON.stringify(P)") == original
    L("#gameLanguage").select_option("en")
    assert E("P.language") == "en"
    L("#undo").click()
    assert E("JSON.stringify(P)") == original
    p.reload()
    p.wait_for_function('uiLang==="en" && !!document.querySelector("#canvas")')
    L("button.project").click()
    hit("New project")
    assert E(
        "P.language==='en'&&P.sidebar[0].display==='window'&&!check(P).some(e=>!e.warn)"
    )
    f = preview()
    click(f, "Inventory")
    f.get_by_text("Your inventory is empty").wait_for()
    click(f, "Close subscene")
    hit("Close")
    L("button.project").click()
    hit("Open example")
    assert E("P.language==='en'&&check(P).length===0")
    for a in ["params", "items", "actions", "assets", "settings", "scenes"]:
        E("a=>go(a)", a)
        assert not E(
            r"/[а-яё]/i.test(document.body.innerText.replaceAll('Русский',''))"
        ), a
    print("Both language controls, project integrity, example and empty game OK")
    game(preview())
    hit("Close")
    with p.expect_download() as download:
        hit("Export")
        hit("Game · HTML")
    downloaded = d / "Lights.html"
    download.value.save_as(downloaded)
    p.goto(downloaded.as_uri())
    game(p.main_frame)
    editor()
    if os.getenv("LEGACY14"):
        for filename in ("Ogni.json", "Ogni-project.zip"):
            E("P.title='Loading'")
            L("#import").set_input_files(Path(os.environ["LEGACY14"]) / filename)
            p.wait_for_function("P.title==='Огни перевала' && !document.body.inert")
            assert E(
                "P.language==='ru'&&P.version===7&&P.sidebar.at(-1).display==='inline'&&!check(P).length"
            )
        print("Original 1.4 JSON and project ZIP OK")
    old = json.loads((root / "Ogni.json").read_text())
    old["version"] = 5
    old["items"][-1]["links"] = []
    old.pop("language")
    old["sidebar"][-1].pop("display")
    old["sidebar"][-1]["name"] = "Инвентарь"
    old["scenes"][-2]["choices"] = [
        c for c in old["scenes"][-2]["choices"] if c.get("mode") != "inventory"
    ]
    fixture = d / "legacy14.json"
    fixture.write_text(json.dumps(old, ensure_ascii=False))
    L("#import").set_input_files(fixture)
    p.wait_for_function("P.sidebar.at(-1).display==='inline' && P.version===7")
    assert E("P.language==='ru'&&check(P).length===0")
    f = preview()
    f.locator(".side").get_by_text("Алое зелье × 2").wait_for()
    hit("Close")
    hit("Settings")
    card = L(".sideCard[data-kind=inventory]")
    card.locator("summary").first.click()
    card.locator("select").filter(has=L("option[value=window]")).select_option("window")
    assert E("P.sidebar.at(-1).display==='window'")
    E("""()=>{
    const b=P.sidebar.at(-1);
    P.sidebar.push({...b,name:'Tools',cat:'Tools'});
    for(let n=1;n<=240;n++)P.items.push({...make.items(),name:'Gadget '+n,cat:n%2?'Tools':'Misc',qty:n,image:n===240?P.assets[0].id:''});
    }""")
    assert not E("check(P).filter(e=>!e.warn)")
    f = preview()
    click(f, "Tools")
    assert (
        f.locator(".bagEntry").count() == 120
        and f.locator(".bagFilter select").count() == 1
    )
    click(f, "Закрыть подсцену")
    click(f, "Инвентарь")
    assert f.locator(".bagEntry").count() == 242
    f.locator(".bagFilter select").last.select_option("qty")
    assert "Gadget 240" in f.locator(".bagEntry").first.inner_text()
    f.locator(".bagFilter input").fill("gadget 240")
    f.wait_for_function("document.querySelector('.bagDetail img')?.naturalWidth>0")
    p.set_viewport_size(dict(width=390, height=760))
    assert f.evaluate(
        "Array.from(document.querySelectorAll('.inventoryWindow,.bagGrid,.bagFilter,.bagDetail')).every(n=>n.scrollWidth<=n.clientWidth+1)"
    )
    f.locator(".bagFilter input").focus()
    p.keyboard.press("Escape")
    f.locator(".inventoryWindow").wait_for(state="detached")
    assert not errors, errors
    print(
        "1.4 inline migration, settings, 242 stacks, image, scoped category, small viewport and Esc OK"
    )


with sync_playwright() as pw:
    for engine in sys.argv[2:] or ["chromium", "firefox"]:
        with tempfile.TemporaryDirectory() as directory:
            b = getattr(pw, engine).launch(
                **(
                    {"executable_path": os.getenv("CHROME")}
                    if engine == "chromium"
                    else {}
                )
            )
            print(engine, b.version)
            suite(b, Path(directory))
            b.close()
