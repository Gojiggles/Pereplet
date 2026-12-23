"""Run the 1.1 acceptance cases against both the embedded game and the standalone HTML."""

import json, os, sys
from pathlib import Path
from playwright.sync_api import sync_playwright

root = Path(sys.argv[1]).resolve()
src = Path(__file__).parent


def game(f):
    f.locator("article").wait_for()

    def state():
        return f.evaluate("SugarCube.State.variables.rpg")

    def button(name):
        return f.get_by_role("button", name=name, exact=True)

    def click(name):
        button(name).click()

    def record(name):
        click(name)
        snapshots.append(state())
        assert f.evaluate("SugarCube.State.activeIndex") == len(snapshots) - 1
        assert button("Вперёд").is_disabled()
        return snapshots[-1]

    snapshots = [state()]
    assert button("Назад").is_disabled() and button("Вперёд").is_disabled()
    assert f.evaluate(
        "Array.from(document.querySelectorAll('article > p,article > img'),n=>n.tagName)"
    ) == ["P", "IMG", "P"]
    click("Свернуть панель")
    assert not f.locator(".side").is_visible()
    click("Развернуть панель")
    assert f.locator(".side").is_visible()
    record("Прочесть письмо")
    a = record("По тропе")
    assert a["p"]["enemy"] == 32
    hit = record("Ударить мечом")
    assert 19 <= hit["p"]["enemy"] <= 25
    before = f.locator("article img").get_attribute("src")
    record("Путевой журнал")
    assert record("Сделать запись")["p"]["notes"] == 1
    healed = record("Выпить")
    returned = record("Вернуться к сюжету")
    assert returned["scene"] == "trail" and "origin" not in returned
    assert (
        returned["p"]
        == dict(
            healed["p"], sys_current="Каменный страж", sys_previous="Путевой журнал"
        )
        and returned["i"] == healed["i"]
    )
    assert returned["p"]["enemy"] == hit["p"]["enemy"] and returned["i"]["flask"] == 1
    assert returned["p"]["hp"] > hit["p"]["hp"]
    while not state()["p"]["wins"]:
        record("Ударить мечом")
    assert state()["i"]["key"] == 1
    assert before != f.locator("article img").get_attribute("src")
    record("К воротам")
    assert state()["i"]["key"] == 0
    record("Подняться наверх")
    # Full state, including log, hidden fields, page origin and inventory.
    for expected in reversed(snapshots[:-1]):
        click("Назад")
        assert state() == expected, (expected, state())
    assert button("Назад").is_disabled()
    for expected in snapshots[1:]:
        click("Вперёд")
        assert state() == expected
    assert button("Вперёд").is_disabled()
    click("Назад")
    click("Путевой журнал")
    assert button("Вперёд").is_disabled()
    click("Сохранения")
    click("Сохранить")
    saved = state()
    click("Сделать запись")
    click("Вернуться к сюжету")
    click("Сохранения")
    click("Загрузить")
    f.wait_for_function("SugarCube.State.variables.rpg.scene==='journal'")
    assert state() == saved
    click("Назад")
    assert state() == snapshots[-2]
    click("Вперёд")
    assert state() == saved
    click("Вернуться к сюжету")
    assert state()["scene"] == "gate"
    click("Заново")
    assert (
        state() == snapshots[0]
        and button("Назад").is_disabled()
        and button("Вперёд").is_disabled()
    )
    record_count = len(snapshots)
    click("К костру")
    click("Тренировка · −10 маны")
    after = state()
    click("Назад")
    assert state()["p"]["skill"] == 1
    click("Вперёд")
    assert state() == after
    print("Full history replay OK", record_count, "states", flush=True)


def suite(b):
    print(b.version, flush=True)
    page = b.new_page(viewport={"width": 1280, "height": 800}, offline=True)
    page.set_default_timeout(5500)
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("dialog", lambda d: d.accept())
    page.on(
        "request",
        lambda r: (
            errors.append(r.url) if r.url.startswith(("http:", "https:")) else None
        ),
    )
    L = page.locator
    ev = page.evaluate

    def click(t):
        page.get_by_role("button", name=t, exact=True).first.click()

    try:
        page.goto((root / "Pereplet.html").as_uri())
        # Verify ordinary history for the original inline inventory option.
        ev(
            "P.sidebar.find(b=>b.kind==='inventory').display='inline';P.items.find(i=>i.id==='note').links=[]"
        )
        with page.expect_download() as legacy:
            ev("run('html')")
        click("Тест")
        game(L("iframe").element_handle().content_frame())
        click("Закрыть")
        import tempfile

        with tempfile.TemporaryDirectory() as d:
            path = Path(d) / "legacy.html"
            legacy.value.save_as(path)
            page.goto(path.as_uri())
        game(page.main_frame)
        page.goto((root / "Pereplet.html").as_uri())
        old = json.loads((src / "legacy.json").read_text())
        L("#import").set_input_files(src / "legacy.json")
        page.wait_for_function("P.scenes.length===5")
        new = ev("P")
        resources = ev(
            "async()=>Object.fromEntries(await Promise.all(P.assets.map(async a=>[a.id,await dataURL(vault.get(a.key).blob)])))"
        )
        assert new["version"] == 7 and len(new["sidebar"]) == 2
        for x in old["params"]:
            x.pop("view")
            x.pop("color")
        for x in old["actions"]:
            x["cat"] = ""
            x["inputs"] = []
        for x in old["scenes"]:
            for c in x["choices"]:
                c.update(group="", style="")
        assert new["params"][:-3] == old["params"]
        for k in ["items", "actions", "start", "title", "ifid"]:
            assert new[k] == old[k]
        for a, c in zip(new["scenes"], old["scenes"]):
            for k in ["id", "x", "y", "name", "choices", "enter"]:
                assert a[k] == c[k]
            assert [
                resources[i["src"]] for i in a["blocks"] if i["kind"] == "image"
            ] == c["images"]
            assert a["blocks"][len(c["images"]) :] == [
                dict(o, kind="text") for o in c["blocks"]
            ]
        assert ev("!check(P).length")
        print("1.0 project migration OK", flush=True)
        w = L(".narrow").bounding_box()["width"]
        box = L("#grip").bounding_box()
        x = box["x"] + 3
        page.mouse.move(x, 380)
        page.mouse.down()
        page.mouse.move(x - 175, 380, steps=6)
        page.mouse.up()
        wide = L(".narrow").bounding_box()["width"]
        assert wide > w + 150, (wide, w)
        L(".prose").first.fill("Проверка текста.")
        click("Развернуть на всю область")
        assert (
            not L("#canvas").is_visible()
            and L(".narrow").bounding_box()["width"] > 1100
        )
        assert L(".prose").first.input_value() == "Проверка текста."
        click("Восстановить обычный режим")
        page.wait_for_function(
            "localStorage.getItem('pereplet.inspector.width')!==null"
        )
        page.reload()
        assert abs(wide - L(".narrow").bounding_box()["width"]) < 2
        assert L(".prose").first.input_value() == "Проверка текста."
        pic = L(".sceneCard[data-kind=image]").first
        pic.locator("select").nth(1).select_option("50")
        pic.locator("select").nth(2).select_option("right")
        pic.locator("summary [title=Копировать]").first.click()
        pic.locator('summary [title="Переместить ниже"]').first.click()
        assert ev("current().blocks[1].align==='right'")
        pic.locator('summary [title="Удалить из списка"]').first.click()
        pic.locator('summary [title="Переместить ниже"]').first.click()
        assert ev("current().blocks[1].kind==='image'")
        print("Resize, persistence and block operations OK", flush=True)
        click("Настройки")
        L(".settings input[type=number]:visible").nth(1).fill("340")
        L(".settings input[type=number]:visible").nth(2).fill("710")

        def add(n):
            click("Добавить блок")
            L("#popup").get_by_text(n, exact=True).click()
            return L(".sideCard").last

        add("Заголовок").locator("input").first.fill("Сводка")
        add("Параметр").locator("select").first.select_option("skill")
        add("Группа параметров").locator("select").first.select_option(label="Герой")
        add("Инвентарь").locator("select").first.select_option(label="Припасы")
        add("Разделитель")
        add("Изображение").locator("input[type=file]").first.set_input_files(
            {"name": "image.png", "mimeType": "image/png", "buffer": page.screenshot()}
        )
        page.wait_for_function("P.sidebar.at(-1).src.length>0")
        t = add("Текст")
        t.locator("textarea").fill("Сейчас ")
        t.get_by_text("Вставить параметр", exact=True).click()
        L("#popup button").first.click()
        a = add("Выполнение действия")
        a.locator("input").first.fill("Упражнение")
        a.locator("select").nth(1).select_option("practice")
        a.locator("summary").filter(has_text="Видимость").last.click()
        a.locator("details[open] details[open] button.add").first.click()
        a.locator(".nested input").first.fill("68")
        n = add("Переход к сцене")
        n.locator("input").first.fill("На привал")
        n.locator("select").nth(1).select_option("camp")
        n.locator("select").nth(2).select_option("story")
        assert ev("P.sidebar.at(-1).mode==='story'")
        assert not ev("check(P).some(x=>!x.warn)"), ev("check(P)")
        click("Тест")
        f = L("iframe").element_handle().content_frame()
        f.locator("article").wait_for()
        assert f.locator(".side").evaluate("e=>e.offsetWidth") == 340
        assert f.locator("article").evaluate("e=>e.offsetWidth") == 710
        assert f.locator("article img").evaluate(
            "n=>n.classList.contains('right')&&n.style.width==='50%'"
        )
        assert f.locator(".side img").count() == 1
        assert f.locator(".side .sideContent").evaluate(
            "n=>n.scrollHeight>n.clientHeight"
        )
        f.get_by_text("Сейчас 68", exact=True).wait_for()
        f.get_by_text("Упражнение", exact=True).click()
        assert f.evaluate("SugarCube.State.variables.rpg.p.skill") == 2
        f.get_by_text("Выпить", exact=True).first.click()
        assert f.locator(".side .sideAction").count() == 1
        f.get_by_text("На привал", exact=True).click()
        assert f.evaluate(
            "SugarCube.State.variables.rpg.scene==='camp'&&!SugarCube.State.variables.rpg.origin"
        )
        assert not errors, errors
        print(
            "Sidebar builder, regular navigation, conditions and widths OK", flush=True
        )
    except Exception:
        print("errors", errors)
        page.screenshot(path="history-" + b.browser_type.name + ".png")
        raise
    finally:
        b.close()


with sync_playwright() as pw:
    for name in sys.argv[2:] or ["chromium", "firefox"]:
        suite(
            getattr(pw, name).launch(
                **(
                    {"executable_path": os.getenv("CHROME")}
                    if name == "chromium"
                    else {}
                )
            )
        )
