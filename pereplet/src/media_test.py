"""Exercise portable HTML, both ZIPs, media, iframe boundary, results and dedup."""

import os, sys, tempfile, json, zipfile
from pathlib import Path
from playwright.sync_api import sync_playwright
from contextlib import contextmanager

folder = Path(sys.argv[1]).resolve()
src = Path(__file__).resolve().parent
tmp = tempfile.TemporaryDirectory()
test = Path(tmp.name)
with zipfile.ZipFile(folder / "Ogni-game.zip") as z:
    assert z.testzip() is None
    assert len([n for n in z.namelist() if n.endswith(".webm")]) == 1
    z.extractall(test)
with zipfile.ZipFile(folder / "Ogni-project.zip") as z:
    assert z.testzip() is None and "Project.json" in z.namelist()
    assert len(z.namelist()) == 8
    assert b"base64," not in z.read("Project.json")


def play(f):
    f.locator("article").wait_for()

    def click(text):
        f.get_by_role("button", name=text, exact=True).click()

    def state():
        return f.evaluate("SugarCube.State.variables.rpg")

    f.wait_for_function('document.querySelector("article img")?.naturalWidth===420')
    assert f.locator("article iframe").count() == 0

    def launch():
        click("Осмотреть ларец у развилки")
        game = f.locator(".miniFrame").element_handle().content_frame()
        game.locator("#check").wait_for()
        assert game.evaluate(
            """()=>{try{parent.document.title;return false}catch(e){return true}}"""
        )
        return game

    game = launch()
    game.locator("#check").click()
    f.get_by_text("Диски вернулись на место.", exact=False).wait_for()
    assert state()["p"]["points"] == 0 and state()["i"]["flask"] == 2
    game = launch()
    for i in range(3):
        for j in range(2):
            game.locator("#wheels button").nth(i).click()
    game.locator("#check").click()
    f.wait_for_function("SugarCube.State.variables.rpg.p.opened===true")
    win = state()
    assert win["p"]["points"] == 100 and win["i"]["flask"] == 3
    click("Назад")
    assert not state()["p"]["opened"] and state()["i"]["flask"] == 2
    click("Вперёд")
    assert win == state()
    click("К костру")
    f.wait_for_function("document.querySelector('article img')?.naturalWidth===420")
    assert f.locator("article img").evaluate(
        "e=>e.src.startsWith('blob:')||e.src.includes('webp')"
    )
    click("Путевой журнал")
    for typ in ["video", "audio"]:
        m = f.locator("article " + typ)
        m.evaluate("async e=>{e.muted=true;await e.play()}")
        f.wait_for_function(
            'document.querySelector("article ' + typ + '").currentTime>0.08'
        )
        m.evaluate("e=>e.pause()")
    click("Вернуться к сюжету")
    assert state()["scene"] == "camp"
    print("Game, media, score and history OK", f.url[:60], flush=True)


def suite(b):
    print("Browser", b.version, flush=True)
    page = b.new_page(
        offline=True, viewport={"width": 1280, "height": 800}, accept_downloads=True
    )
    page.set_default_timeout(8000)
    errors = []
    page.on(
        "request",
        lambda r: (
            errors.append(r.url) if r.url.startswith(("http:", "https:")) else None
        ),
    )
    page.on("pageerror", lambda e: (print(e), errors.append(str(e))))
    page.on("dialog", lambda d: d.accept())
    ev = page.evaluate
    L = page.locator

    def click(name):
        page.get_by_role("button", name=name, exact=True).first.click()

    try:
        for name in [folder / "Ogni.html", test / "Game.html"]:
            page.goto(name.as_uri())
            play(page.main_frame)
        page.goto((folder / "Pereplet.html").as_uri())
        L("#canvas").wait_for()
        assert ev("P.assets.length") == 7
        assert ev("JSON.stringify(P).length") < 36000
        click("Тест")
        play(L("#modal iframe").element_handle().content_frame())
        click("Закрыть")

        def read(path):
            stamp = ev("P.ifid")
            ev("P.ifid='temporary'")
            L("#import").set_input_files(path)
            page.wait_for_function(
                "P.ifid!=='temporary'&&!document.body.hasAttribute('inert')"
            )
            assert ev("check(P).length") == 0

        read(folder / "Ogni-project.zip")
        assert ev("P.assets.length") == 7
        click("Тест")
        play(L("#modal iframe").element_handle().content_frame())
        click("Закрыть")
        read(folder / "Ogni.json")
        click("Ресурсы")
        first = next((test / "assets/images").glob("*.png"))
        L(".library input[type=file]").set_input_files([first, first])
        page.wait_for_function("!document.body.hasAttribute('inert')")
        assert ev("P.assets.length") == 7
        current = ev("current().id")
        orig = ev("current().key")
        L(".inspector input[type=file]").set_input_files(
            {"name": "change.png", "mimeType": "image/png", "buffer": page.screenshot()}
        )
        page.wait_for_function("current().key!==" + json.dumps(orig))
        assert ev("current().id") == current and ev("P.assets.length") == 7
        page.keyboard.press("Control+z")
        assert ev("current().key") == orig
        L("#filter").fill("webm")
        assert L(".entry:visible").count() == 1
        L("#filter").fill("")
        L(".library select").select_option("audio")
        assert L(".entry:visible").count() == 1
        L(".library select").select_option("")
        L(".library input[type=file]").set_input_files(
            {
                "name": "sample.html",
                "mimeType": "text/html",
                "buffer": b"<button onclick=\"Pereplet.finish('win',57)\">Finish</button>",
            }
        )
        page.wait_for_function("P.assets.length===8")
        id = ev("current().id")
        assert ev("current().kind") == "game"
        assert ev("usedAssets(P).length") == 7
        click("История")
        card = L(".sceneCard[data-kind=game]")
        card.locator("select").first.select_option(id)
        page.wait_for_function(
            'P.scenes[0].blocks.some(b=>b.kind==="game"&&b.src==='
            + json.dumps(id)
            + ")"
        )
        click("Тест")
        f = L("#modal iframe").element_handle().content_frame()
        f.locator(".launch").click()
        f.locator(".miniFrame").element_handle().content_frame().get_by_text(
            "Finish"
        ).click()
        f.wait_for_function("SugarCube.State.variables.rpg.p.points===57")
        click("Закрыть")
        print("HTML integration and immutable resources OK", flush=True)
        page.wait_for_function("auto==='Копия в браузере'")
        page.reload()
        L("#canvas").wait_for()
        assert ev("P.assets.length") == 8
        assert ev('!localStorage.getItem(BACKUP).includes("base64,")')
        assert ev("vault.size") == 8
        print("IndexedDB and metadata autosave OK", flush=True)
        assert not errors, errors
    except Exception:
        print("errors", errors)
        print(L("body").inner_text()[:260])
        page.screenshot(path="media-" + b.browser_type.name + ".png")
        raise
    finally:
        b.close()


with sync_playwright() as pw:
    for name in sys.argv[2:] or ["chromium", "firefox"]:
        suite(
            getattr(pw, name).launch(
                **(
                    {"executable_path": os.environ.get("CHROME")}
                    if name == "chromium"
                    else {}
                )
            )
        )
