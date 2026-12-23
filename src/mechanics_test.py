"""Offline 1.6 regression. Run after build.py and export_example.py."""

from pathlib import Path
import json, os, sys, tempfile
from playwright.sync_api import sync_playwright

root = Path(sys.argv[1]).resolve()


def click(f, label):
    f.get_by_role("button", name=label, exact=True).first.click()


def play(f, en=False):
    L = f.locator
    E = f.evaluate
    L(".choiceButton").first.wait_for()

    def hit(ru, eng):
        click(f, eng if en else ru)

    def params():
        return E("SugarCube.State.variables.rpg.p")

    def history():
        return E("[SugarCube.State.activeIndex,SugarCube.State.size]")

    def setup():
        hit("Настроить тренировку", "Training settings")

    def energy(n, h):
        s = params()
        assert (s["stamina"], s["hits"]) == (n, h), s

    energy(30, 0)
    setup()
    name = L("[data-param=hero]")
    count = L("[data-param=count]")
    verbose = L("[data-param=verbose]")
    name.fill("   ")
    L(".applyFields").click()
    assert L(".subBody .notice").inner_text()
    assert params()["hero"].strip()
    name.fill("Ника")
    count.fill("2.5")
    L(".applyFields").click()
    assert params()["count"] == 3
    count.fill("9")
    L(".applyFields").click()
    assert "6" in L(".subBody .notice").inner_text()
    assert params()["hero"] != "Ника" and params()["count"] == 3
    count.fill("4")
    verbose.select_option("false")
    hit("Принять и вернуться", "Accept and return")
    assert history() == [0, 1] and params()["hero"] == "Ника" and params()["count"] == 4
    assert params()["verbose"] == False
    setup()
    name.fill("Forget me")
    hit("Отменить ввод", "Discard input")
    assert params()["hero"] == "Ника"
    hit("Лёгкий удар · −5", "Light strike · −5")
    energy(25, 1)
    assert not E("SugarCube.State.variables.rpg.log.length")
    hit("Сильный удар · −12", "Heavy strike · −12")
    energy(13, 2)
    hit("Выполнить серию", "Perform combo")
    assert history() == [2, 3] and L("article .notice").inner_text()
    energy(13, 2)
    hit("Перевести дух", "Catch your breath")
    setup()
    verbose.select_option("true")
    L(".applyFields").click()
    assert params()["verbose"]
    L(".subClose").click()
    hit("Выполнить серию", "Perform combo")
    energy(10, 6)
    logs = E("SugarCube.State.variables.rpg.log")
    assert (
        len(logs) == 4 and "Ника" in logs[0] and "25" in logs[0] and "10" in logs[3]
    ), logs
    hit("Назад", "Back")
    energy(30, 2)
    hit("Вперёд", "Forward")
    energy(10, 6)
    assert E("SugarCube.State.variables.rpg.log") == logs
    hit("Сохранения", "Saves")
    hit("Сохранить", "Save")
    hit("Перевести дух", "Catch your breath")
    hit("Сохранения", "Saves")
    hit("Загрузить", "Load")
    f.wait_for_function("SugarCube.State.variables.rpg.p.stamina===10")
    assert params()["count"] == 4 and params()["hero"] == "Ника"
    print("OK game", f.url[:54], flush=True)


def suite(b, tmp):
    p = b.new_page(offline=True, viewport=dict(width=1280, height=800))
    p.set_default_timeout(10000)
    failures = []
    p.on(
        "pageerror",
        lambda e: (print("ERROR", e, e.stack, flush=True), failures.append(str(e))),
    )
    p.on("dialog", lambda d: d.accept())
    p.on(
        "request",
        lambda r: (
            failures.append(r.url) if r.url.startswith(("http:", "https:")) else None
        ),
    )
    L = p.locator
    E = p.evaluate
    hit = lambda s: click(p, s)
    p.goto((root / "Pereplet.html").as_uri())
    L("#canvas").wait_for()
    if os.getenv("LEGACY15"):
        for name in ("Ogni.json", "Ogni-project.zip"):
            E("P.title='Loading'")
            L("#import").set_input_files(Path(os.environ["LEGACY15"]) / name)
            p.wait_for_function("P.title==='Огни перевала'&&!document.body.inert")
            assert E(
                "P.version===7 && !check(P).length && P.actions.every(a=>a.inputs.length===0)"
            )
        print("1.5 JSON + ZIP OK")
    L(".project").click()
    hit("Пример · Тренировочный двор")
    assert E("check(P).length===0")
    print(E(Path(__file__).with_name("mechanics-tests.js").read_text()))
    hit("Тест")
    play(L("#modal iframe").element_handle().content_frame())
    hit("Закрыть")
    hit("Действия")
    L(".argDef input[type=text]").first.fill("Цена")
    hit("История")
    L(".tabs button").nth(1).click()
    cost = L("[data-arg=cost]").first
    assert "Цена" in cost.inner_text()
    cost.locator("input").fill("7")
    assert E("P.scenes[0].choices[0].calls[0].args.cost.v") == 7
    cost.locator("button").click()
    assert E("P.scenes[0].choices[0].calls[0].args.cost===undefined")
    L("#undo").click()
    assert E("P.scenes[0].choices[0].calls[0].args.cost.v") == 7
    L(".tabs button").nth(0).click()
    hit("Поле ввода")
    field = L(".sceneCard[data-kind=input]")
    field.locator("select").first.select_option("hero")
    field.locator("input[type=text]").first.fill("Имя игрока")
    assert E("check(P).length===0")
    hit("Тест")
    f = L("#modal iframe").element_handle().content_frame()
    f.locator("[data-param=hero]").fill("<em>Имя</em>")
    f.locator(".choiceButton").first.click()
    assert f.evaluate("SugarCube.State.variables.rpg.p.stamina===23")
    assert f.evaluate("SugarCube.State.variables.rpg.log[0].includes('<em>Имя</em>')")
    assert f.locator("article em").count() == 0
    click(f, "Назад")
    assert f.evaluate("SugarCube.State.variables.rpg.p.hero==='Следопыт'")
    hit("Закрыть")
    hit("Действия")
    hit("Добавить аргумент")
    L(".argDef").last.locator("input[type=text]").fill("Число")
    L(".argDef").last.locator("input[type=number]").fill("2")
    L(".pad > section > button").last.click()
    L("#popup").get_by_text("Повторить", exact=True).click()
    repeat = L(".pad > section > details").last
    repeat.locator("select").first.select_option("arg")
    repeat.locator("select").nth(1).select_option(label="Число")
    repeat.get_by_text("Операция", exact=True).click()
    L("#popup").get_by_text("Изменить параметр", exact=True).click()
    assert E(
        "current().ops.at(-1).count.id===current().inputs.at(-1).id&&current().ops.at(-1).ops.length===1&&!check(P).length"
    )
    print("UI rename, override, reset, undo, fields, argument and loop OK")
    before = E("P")
    for mode, suffix in [("json", "json"), ("project", "zip")]:
        with p.expect_download() as dl:
            E("m=>run(m)", mode)
        path = tmp / ("project." + suffix)
        dl.value.save_as(path)
        E("P.title='Loading'")
        L("#import").set_input_files(path)
        p.wait_for_function("P.title==='Тренировочный двор' && !document.body.inert")
        assert E("P") == before
    print("Project round trip OK")
    E("""()=>{
        const t=trainingProject();
        t.items.push({...make.items(),id:'ring',name:'Ring',qty:1,links:[{id:'spend',name:'Spin',when:group(),args:{cost:val(13)}}]});
        t.sidebar.push(newSide('inventory'),{kind:'action',name:'March',id:'spend',when:group(),enabled:group(),args:{cost:val(9)}})
        t.scenes[0].enter=[{id:'spend',args:{cost:val(2)}}];
        loadProject(t,false);
    }""")
    hit("Тест")
    f = L("#modal iframe").element_handle().content_frame()
    click(f, "March")
    assert f.evaluate("SugarCube.State.variables.rpg.p.stamina===19")
    f.locator(".bagButton").click()
    click(f, "Spin")
    assert f.evaluate("SugarCube.State.variables.rpg.p.stamina===6")
    assert f.locator(".useItem").is_disabled()
    f.locator(".subClose").click()
    assert f.get_by_role("button", name="March").is_disabled()
    assert f.evaluate("SugarCube.State.size===2")
    print("Entry, sidebar and inventory arguments OK")
    hit("Закрыть")
    for filename in ["Training.html", "Training-en.html"]:
        p.goto((root / filename).as_uri())
        play(p.main_frame, "-en" in filename)
    assert not failures, failures
    b.close()


with sync_playwright() as pw:
    for browser in sys.argv[2:] or ["chromium", "firefox"]:
        with tempfile.TemporaryDirectory() as folder:
            b = getattr(pw, browser).launch(
                **(
                    {"executable_path": os.getenv("CHROME")}
                    if browser == "chromium"
                    else {}
                )
            )
            print(browser, b.version, flush=True)
            suite(b, Path(folder))
