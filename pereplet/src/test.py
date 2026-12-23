"""Offline desktop integration tests. Run python test.py DIST [chromium|firefox] with Playwright."""

import sys, os, json, tempfile
from pathlib import Path
from playwright.sync_api import sync_playwright

out = Path(sys.argv[1]).resolve()
tmp = tempfile.TemporaryDirectory()
td = Path(tmp.name)


def suite(b):
    print("Browser", b.version, flush=True)
    context = b.new_context(
        viewport={"width": 1280, "height": 800}, offline=True, accept_downloads=True
    )
    page = context.new_page()
    page.set_default_timeout(7000)
    errors = []
    page.on("pageerror", lambda e: (print("ERROR", e, e.stack), errors.append(e)))
    page.on("dialog", lambda d: (print("dialog:", d.message[:90]), d.accept()))
    page.on(
        "request",
        lambda req: (
            errors.append(req.url) if req.url.startswith(("http:", "https:")) else None
        ),
    )
    ev = page.evaluate
    L = page.locator

    def click(t):
        page.get_by_text(t, exact=True).first.click()

    def btn(t):
        page.get_by_role("button", name=t, exact=True).first.click()

    def dl(t, name):
        with page.expect_download() as d:
            click(t)
        d.value.save_as(td / name)

    def nav(t):
        L("nav").get_by_text(t, exact=True).click()

    def go(name):
        page.goto((out / name).as_uri())

    def play(s):
        return ev("SugarCube.State.variables.rpg." + s)

    def wait(s):
        page.wait_for_function("window.SugarCube?.State.variables.rpg?." + s)

    def game():
        wait("scene==='road'")
        print("game", ev("SugarCube.version.toString()"), flush=True)
        assert play("p.hp") == 68
        L(".bagButton").click()
        click("Выпить")
        btn("Закрыть подсцену")
        wait("p.hp===100")
        assert play("i.flask") == 1
        click("По тропе")
        wait("scene==='trail'")
        assert play("p.enemy") == 32
        click("Ударить мечом")
        wait("p.enemy<32")
        damage = play("p.enemy")
        print("enemy", damage, flush=True)
        click("Сохранения")
        click("Сохранить")
        assert "сохранена" in L(".notice").inner_text()
        click("Сохранения")
        dl("В файл", "game.save")
        click("Закрыть")
        click("Ударить мечом")
        wait("p.enemy<" + str(damage))
        click("Сохранения")
        click("Загрузить")
        wait("p.enemy===" + str(damage))
        for i in range(6):
            if play("p.wins"):
                break
            old = play("p.enemy")
            click("Ударить мечом")
            wait("p.enemy<" + str(old))
        assert play("i.key") == 1
        click("К воротам")
        wait("scene==='gate'")
        assert play("i.key") == 0
        click("Подняться наверх")
        wait("scene==='fire'")
        click("Заново")
        wait("scene==='road'")
        L("input[type=file]").first.set_input_files(td / "game.save")
        wait("scene==='trail'")
        assert play("p.enemy") == damage
        click("Отступить в лагерь")
        wait("scene==='camp'")
        assert L("article button").nth(2).is_disabled()
        click("Тренировка · −10 маны")
        wait("p.skill===2")
        click("Тренировка · −10 маны")
        wait("p.skill===3")
        assert play("p.mp") == 10
        click("Отдохнуть")
        wait("p.mp===30")
        click("По карнизу")
        wait("scene==='gate'")
        print("BOTH ROUTES, SAVES PASSED", flush=True)

    try:
        go("Pereplet.html")
        assert ev("check(P).length") == 0
        print(ev(Path(__file__).with_name("rule-tests.js").read_text()), flush=True)
        btn("Развернуть на всю область")
        btn("Восстановить обычный режим")
        btn("Все сцены")
        L("#popup button").first.click()
        L("[data-node=camp]").click(button="right")
        L("#popup button").nth(1).click()
        assert ev("P.scenes.length") == 10
        btn("Удалить")
        L("[data-node=road]").click()
        png = page.screenshot()
        L(".blockAdd").get_by_text("Изображение", exact=True).click()
        L(".sceneCard[data-kind=image] .upload input").last.set_input_files(
            {"name": "land.png", "mimeType": "image/png", "buffer": png}
        )
        page.wait_for_function(
            "current().blocks.filter(x=>x.kind==='image').length===2&&P.assets.length===8"
        )
        L(".sceneCard[data-kind=image]").last.locator("summary button").last.click()
        assert ev("current().blocks.filter(x=>x.kind==='image').length") == 1
        L("[data-node=road]").click()
        with page.expect_download() as d:
            page.keyboard.press("Control+s")
        assert d.value.suggested_filename.endswith(".json")
        click("Тест")
        f = page.frame_locator("iframe")
        f.get_by_text("К костру", exact=True).click()
        f.get_by_text("Отдохнуть", exact=True).wait_for()
        btn("Закрыть")
        click("Проверка")
        btn("Закрыть")
        nav("Справка")
        btn("Закрыть")
        L("#search").fill("камен")
        L("#search").press("Enter")
        assert ev("current().id") == "trail"
        btn("Показать все сцены")
        btn("Увеличить")
        btn("Уменьшить")
        box = L("[data-node=road]").bounding_box()
        page.mouse.move(box["x"] + 20, box["y"] + 50)
        page.mouse.down()
        page.mouse.move(box["x"] + 55, box["y"] + 85, steps=4)
        page.mouse.up()
        assert ev("current().x") != 0
        page.keyboard.press("Control+z")
        assert ev("P.scenes[0].x") == 0
        page.keyboard.press("Control+y")
        assert ev("P.scenes[0].x") != 0
        page.keyboard.press("Control+z")
        L(".graphbar .accent").click()
        assert ev("P.scenes.length") == 10
        click("Сделать стартовой")
        assert ev("current().id===P.start")
        click("Текстовый блок")
        L(".prose").last.fill("Проверка ")
        L(".sceneCard .link").last.click()
        L("#popup button").first.click()
        assert "⟦hp⟧" in ev("current().blocks[1].text")
        click("Выборы · 0")
        click("Новый выбор")
        L(".routeEditor select").first.select_option("story")
        L(".routeEditor select").nth(1).select_option("road")
        click("Видимость · всегда")
        L("details[open] details[open] .add").first.click()
        L("details[open] details[open] .add").last.click()
        assert ev("current().choices[0].visible.children.length") == 2
        click("При входе")
        click("Добавить действие")
        btn("Удалить")
        nav("Параметры")
        L(".pad input").first.fill("Жизнь")
        assert ev("P.actions[0].ops[0].id") == "hp"
        for i, name in enumerate(["Параметры", "Инвентарь", "Действия"]):
            nav(name)
            L("#filter").fill("xyz")
            assert L(".entry:visible").count() == 0
            L("#filter").fill("")
            L(".list .accent").click()
            btn("Дублировать")
            btn("Удалить")
            if i == 0:
                L(".pad select").first.select_option("boolean")
                L(".pad select").nth(1).select_option("true")
                assert ev("current().initial") == True
            if i == 1:
                L(".upload input").first.set_input_files(
                    {"name": "test.png", "mimeType": "image/png", "buffer": png}
                )
                page.wait_for_function("current().image.length>0")
                btn("Убрать изображение")
                click("Привязать действие")
                assert ev("current().links.length") == 1
            if i == 2:
                for text in [
                    "Изменить параметр",
                    "Изменить инвентарь",
                    "Вызвать действие",
                    "Показать сообщение",
                    "Если / иначе",
                ]:
                    L(".pad > section > button").last.click()
                    click(text)
                assert ev("current().ops.length") == 5
                L('summary [title="Переместить выше"]').nth(1).click()
                assert ev("current().ops[0].kind") == "item"
                L('summary [title="Копировать"]').first.click()
                assert ev("current().ops.length") == 6
            btn("Удалить")
        nav("Настройки")
        click("Светлая")
        click("Тёмная")
        nav("История")
        assert not ev("check(P).some(x=>!x.warn)")
        before = ev("JSON.stringify(P,(k,v)=>k==='key'?undefined:v)")
        page.reload()
        L("#canvas").wait_for()
        assert before == ev("JSON.stringify(P,(k,v)=>k==='key'?undefined:v)")
        click("Экспорт")
        dl("Проект · JSON", "project.json")
        click("Огни перевала")
        click("Новый проект")
        assert ev("P.scenes.length") == 1
        L("#import").set_input_files(td / "project.json")
        page.wait_for_function("P.scenes.length===9")
        assert before == ev("JSON.stringify(P,(k,v)=>k==='key'?undefined:v)")
        click("Экспорт")
        dl("Исходник · Twee", "game.twee")
        assert ":: Scene_road" in (td / "game.twee").read_text()
        click("Экспорт")
        dl("Игра · HTML", "game.html")
        print("EDITOR + ROUND TRIP PASSED", flush=True)
        page.goto((td / "game.html").as_uri())
        game()
        go("Ogni.html")
        game()
        assert not errors, errors
    except Exception:
        print("URL", page.url, "errors", errors)
        print(L("body").inner_text()[:1000])
        page.screenshot(path="failure-" + b.browser_type.name + ".png")
        raise
    finally:
        context.close()


with sync_playwright() as pw:
    for name in sys.argv[2:] or ["chromium", "firefox"]:
        args = {}
        if name == "chromium" and os.getenv("CHROME"):
            args["executable_path"] = os.environ["CHROME"]
        browser = getattr(pw, name).launch(**args)
        suite(browser)
        browser.close()
