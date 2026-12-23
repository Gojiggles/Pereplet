"""Offline checks for nesting, navigation, slots, migration, and authoring."""

from pathlib import Path
import sys, os, zipfile, tempfile
from playwright.sync_api import sync_playwright

folder = Path(sys.argv[1]).resolve()


def click(f, label):
    f.get_by_role("button", name=label, exact=True).first.click()


def play(f, save=False):
    def state():
        return f.evaluate("SugarCube.State.variables.rpg")

    def timeline():
        return f.evaluate("[SugarCube.State.activeIndex,SugarCube.State.size]")

    def hit(name):
        click(f, name)

    def check(depth, qty=2):
        assert f.locator("dialog.subscene[open]").count() == depth
        assert timeline() == [0, 1]
        s = state()
        assert s["scene"] == "road" and s["p"]["sys_current"] == "Старый тракт"
        assert s["p"]["sys_previous"] == s["p"]["sys_subscene"] == ""
        assert s["i"]["flask"] == qty
        assert f.evaluate("SugarCube.State.current.variables.rpg.i.flask") == qty

    f.locator("article").wait_for()
    hit("Окликнуть проводницу")
    check(1)
    hit("Заглянуть в сумку")
    check(2)
    hit("Взять зелье")
    check(2, 3)
    hit("Вернуться к Иве")
    check(1, 3)
    assert state()["p"]["talks"] == 1 and len(state()["log"]) == 1
    f.get_by_text("— Зелье береги до встречи со стражем.", exact=True).wait_for()
    hit("Заглянуть в сумку")
    hit("Закончить разговор")
    check(0, 3)
    assert state()["log"] == [
        "Латунная пряжка защёлкнулась.",
        "Ива кивает на прощание.",
    ]
    f.locator(".bagButton").click()
    assert "× 3" in f.locator(".bagEntry").first.inner_text()
    hit("Закрыть подсцену")
    if save:
        hit("Сохранения")
        hit("Сохранить")
        f.locator(".bagButton").click()
        hit("Выпить")
        hit("Закрыть подсцену")
        assert state()["i"]["flask"] == 2
        hit("Сохранения")
        hit("Загрузить")
        f.wait_for_function("SugarCube.State.variables.rpg.i.flask===3")
        check(0, 3)
    hit("Окликнуть проводницу")
    hit("Заглянуть в сумку")
    hit("Отправиться в лагерь")
    assert not f.locator(".subscene").count() and timeline() == [1, 2]
    s = state()
    assert (
        s["p"]["sys_previous"] == "Старый тракт"
        and s["p"]["sys_current"] == "Лесной лагерь"
    )
    assert s["p"]["sys_subscene"] == "Дорожная сумка" and s["previousSubscene"] == "bag"
    assert s["p"]["talks"] == 2 and s["i"]["flask"] == 3
    assert s["log"][:2] == ["Латунная пряжка защёлкнулась.", "Ива кивает на прощание."]
    f.locator("article").get_by_text("Дорожная сумка", exact=False).wait_for()
    hit("Назад")
    assert state()["p"]["talks"] == 2 and not f.locator(".subscene").count()
    hit("Вперёд")
    assert state() == s
    hit("Тренировка · −10 маны")
    assert state()["p"]["sys_subscene"] == "Дорожная сумка"
    hit("К стражу")
    assert state()["p"]["sys_subscene"] == "" and state()["previousSubscene"] == ""
    if save:
        for i in range(3):
            hit("Назад")
        assert timeline() == [0, 4]
        hit("Окликнуть проводницу")
        hit("Закрыть подсцену")
        check(0, 3)
        assert f.locator(".forward").is_disabled()
    print("Nested actions, history and exits OK", f.url[:50], flush=True)


def suite(b):
    p = b.new_page(offline=True, viewport={"width": 1280, "height": 800})
    p.set_default_timeout(9000)
    errors = []
    p.on("pageerror", lambda e: errors.append(str(e)))
    p.on("dialog", lambda d: d.accept())
    L = p.locator
    ev = p.evaluate
    with tempfile.TemporaryDirectory() as tmp:
        with zipfile.ZipFile(folder / "Ogni-game.zip") as z:
            z.extractall(tmp)
        for path in [folder / "Ogni.html", Path(tmp) / "Game.html"]:
            p.goto(path.as_uri())
            play(p.main_frame, True)
        p.set_viewport_size(dict(width=360, height=490))
        p.goto((folder / "Ogni.html").as_uri())
        click(p, "Окликнуть проводницу")
        click(p, "Заглянуть в сумку")
        assert ev(
            "Array.from(document.querySelectorAll('.subscene')).every(n=>n.clientHeight<=innerHeight&&n.offsetWidth<=innerWidth&&n.querySelector('article').scrollWidth<=n.clientWidth+2)"
        )
        p.keyboard.press("Escape")
        p.wait_for_function("document.querySelectorAll('.subscene').length===1")
        click(p, "Закрыть подсцену")
        assert ev("SugarCube.State.size===1")
        print("Small viewport and Escape OK", flush=True)
    p.set_viewport_size(dict(width=1280, height=800))
    p.goto((folder / "Pereplet.html").as_uri())
    click(p, "Тест")
    play(L("#modal iframe").element_handle().content_frame())
    click(p, "Закрыть")
    assert L("#links path[stroke-dasharray]").count() >= 2
    if os.getenv("LEGACY13"):
        for name in ["Ogni.json", "Ogni-project.zip"]:
            ev("P.title='Loading'")
            L("#import").set_input_files(Path(os.environ["LEGACY13"]) / name)
            p.wait_for_function("P.title!=='Loading'&&!document.body.inert")
            assert ev(
                "P.version===6&&P.params.at(-1).system==='subscene'&&P.scenes.length===7&&!check(P).length"
            )
        print("Migration from 1.3 OK", flush=True)
    ev("loadProject(clone(DEMO),false);go('scenes','road')")
    L(".tabs button").nth(1).click()
    click(p, "Новый выбор")
    r = L(".routeEditor").last
    for mode in ["modal", "close", "closeAll", "story", "stay"]:
        r.locator("select").first.select_option(mode)
        if mode in ["modal", "story"]:
            assert ev("check(P).some(e=>!e.warn)")
            r.locator("select").nth(1).select_option("camp")
        else:
            assert r.locator("select").count() == 1
        assert ev("current().choices.at(-1).mode") == mode and ev("!check(P).length")
    print("Editor modes OK", flush=True)
    ev("""()=>{
      loadProject(clone(DEMO),false);
      const road=by(P.scenes,'road');
      road.enter=['mark'];
      road.exit=['mark'];
      P.sidebar.push({kind:'scene',mode:'modal',id:'journal',name:'Окно журнала',enabled:group(),when:group()});
      road.choices.push({...choice('Без изменений','bag'),mode:'modal'});
      const bag=by(P.scenes,'bag');bag.exit=[];
      const mini=road.blocks.find(b=>b.kind==='game');
      mini.loseMode='modal';mini.loseTo='guide';
      by(P.scenes,'guide').blocks.push(clone(mini));
      run('preview')
    }""")
    f = L("#modal iframe").element_handle().content_frame()
    hit = lambda name: click(f, name)
    hit("К костру")
    hit("Назад")
    hit("Без изменений")
    hit("Закрыть подсцену")
    assert f.evaluate("SugarCube.State.size===2 && SugarCube.State.activeIndex===0")
    hit("Окно журнала")
    assert (
        f.locator(".subBody video").count() == f.locator(".subBody audio").count() == 1
    )
    hit("Сделать запись")
    hit("Закрыть подсцену")
    assert f.evaluate(
        "SugarCube.State.size===1 && SugarCube.State.variables.rpg.p.notes===2"
    )
    hit("Окликнуть проводницу")
    f.locator(".subBody .launch").click()
    mini = f.locator(".subBody .miniFrame").element_handle().content_frame()
    mini.locator("#check").click()
    f.wait_for_function("document.querySelectorAll('.subscene').length===2")
    assert f.evaluate(
        "SugarCube.State.size===1 && SugarCube.State.variables.rpg.p.talks===2"
    )
    click(f.locator("dialog.subscene").last, "Пойти с Ивой в лагерь")
    assert f.evaluate(
        "SugarCube.State.size===2 && SugarCube.State.variables.rpg.p.notes===3 && SugarCube.State.variables.rpg.p.sys_subscene==='Проводница Ива'"
    )
    assert not errors, errors
    print(
        "Pages, no repeated enter, forward branch, media and mini-game OK", flush=True
    )
    p.close()


with sync_playwright() as pw:
    for name in sys.argv[2:] or ["chromium", "firefox"]:
        b = getattr(pw, name).launch(
            executable_path=os.getenv("CHROME") if name == "chromium" else None
        )
        print(name, b.version, flush=True)
        suite(b)
        b.close()
