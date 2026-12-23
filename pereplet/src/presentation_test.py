"""1.3 offline acceptance tests. Optional LEGACY12 directory contains the 1.2 examples."""

import os, sys, zipfile, tempfile, json
from pathlib import Path
from playwright.sync_api import sync_playwright

out = Path(sys.argv[1]).resolve()


def button(f, label):
    return f.get_by_role("button", name=label, exact=True).first


def play(f):
    state = lambda: f.evaluate("SugarCube.State.variables.rpg")
    click = lambda name: button(f, name).click()
    f.locator("article").wait_for()
    assert (
        state()["p"]["sys_current"] == "Старый тракт"
        and state()["p"]["sys_previous"] == ""
    )
    assert not f.locator(".rightPanel").is_visible()
    click("Развернуть правую панель")
    assert f.locator(".rightPanel .points").inner_text() == "★"
    bg = lambda: f.locator(".adventure").evaluate(
        "e=>getComputedStyle(e).backgroundImage"
    )
    initial = bg()
    assert "url(" in initial
    click("Полевой атлас")
    assert bg() != initial and state()["p"]["sys_previous"] == "Старый тракт"
    assert state()["p"]["sys_current"] == "Полевой атлас"
    assert (
        f.locator(".choiceGrid").evaluate_all(
            "els=>els.map(e=>[e.children.length,new Set([...e.children].map(x=>x.offsetTop)).size])"
        )
        == [[3, 1]] * 3
    )
    assert (
        len(
            set(
                f.locator(".choiceGrid").evaluate_all(
                    "xs=>xs.map(e=>getComputedStyle(e.firstChild).backgroundColor)"
                )
            )
        )
        == 3
    )
    click("Меч")
    prev = state()
    assert prev["p"]["visits"] == 0 and prev["p"]["sys_previous"] == "Старый тракт"
    click("Вернуться к сюжету")
    after = state()
    assert after["p"]["visits"] == 1 and after["p"]["sys_previous"] == "Полевой атлас"
    assert after["p"]["sys_current"] == "Старый тракт"
    click("Назад")
    assert state() == prev
    click("Вперёд")
    assert state() == after
    click("К костру")
    click("Тренировка · −10 маны")
    assert f.locator(".rightPanel .points").inner_text() == "★★"
    assert state()["p"]["sys_previous"] == "Старый тракт"
    click("Свернуть правую панель")
    assert not f.locator(".rightPanel").is_visible()
    print("Atlas, history, layout, stars and backgrounds OK", f.url[:42], flush=True)


def suite(browser):
    p = browser.new_page(offline=True, viewport=dict(width=1280, height=800))
    errors = []
    p.on("pageerror", lambda e: errors.append(str(e)))
    p.on("dialog", lambda d: d.accept())
    p.set_default_timeout(9000)
    with tempfile.TemporaryDirectory() as tmp:
        with zipfile.ZipFile(out / "Ogni-game.zip") as z:
            z.extractall(tmp)
        for path in (out / "Ogni.html", Path(tmp) / "Game.html"):
            p.goto(path.as_uri())
            play(p.main_frame)
    p.goto((out / "Pereplet.html").as_uri())
    L = p.locator
    ev = p.evaluate
    click = lambda n: button(p, n).click()
    click("Тест")
    play(L("#modal iframe").element_handle().content_frame())
    click("Закрыть")
    assert ev("""()=>{
      const project=fresh(),a=project.scenes[0],b=make.scenes();
      b.name='Гора';project.scenes.push(b);
      ['enter','exit','choice'].forEach(id=>project.actions.push({...make.actions(),id,ops:[{kind:'say',text:id+' ⟦sys_current⟧'}]}));
      a.enter=['enter'];a.exit=['exit'];b.enter=['enter'];b.exit=['exit'];
      const r=rules(project),s=r.initial(),t=r.turn(s,['choice'],b.id);
      const c={kind:'rule',left:ref('sys_current'),op:'eq',right:{kind:'scene',id:b.id}};
      const self=r.turn(t,[],b.id);
      const back=r.turn(t,[],a.id,null,true);
      return r.test(c,t)&&!r.test(c,s)&&t.log.join('|')==='choice Начало|exit Начало|enter Гора'&&self.log.length===2&&back.log.join()==='exit Гора'&&r.turn(t,[],'').log.length===0;
    }""")
    print("Rule order and ID comparison OK", flush=True)
    if os.getenv("LEGACY12"):
        for file in ["Ogni.json", "Ogni-project.zip"]:
            ev("P.title='Loading'")
            L("#import").set_input_files(Path(os.environ["LEGACY12"]) / file)
            p.wait_for_function("P.title!=='Loading' && !document.body.inert")
            assert ev(
                "P.version===6 && P.sidebar[0].rows.length===5 && P.sidebar[0].rows[0].view==='bar'&&!P.params.some(x=>'view' in x)&&!P.rightbar.length && !check(P).length"
            )
        print("Migration 1.2 JSON and ZIP OK", flush=True)
        ev("loadProject(clone(DEMO),false)")
    for module, word in [
        ("Параметры", "Сила"),
        ("Инвентарь", "Алое зелье"),
        ("Действия", "Тренировка мечом"),
    ]:
        click(module)
        click("Свернуть все")
        assert L(".entry:visible").count() == 0
        L("#filter").fill(word)
        assert L(".entry:visible").count() >= 1
        L("#filter").fill("")
        assert L(".entry:visible").count() == 0
        click("Раскрыть все")
        L(".catField").fill("Раздел / Папка")
        L(".catField").press("Tab")
        L(".folderTitle").filter(has_text="Папка").first.wait_for()
    click("Параметры")
    L(".entry[data-id=sys_current]").click()
    assert not L(".pad input").count() and not L(".insTitle button").count()
    click("Настройки")
    click("Правая панель")
    click("Добавить блок")
    L("#popup").get_by_text("Параметр", exact=True).click()
    card = L(".sideCard").last
    card.locator("select").first.select_option("skill")
    card.locator("select").nth(1).select_option("points")
    card.locator("input[type=text]").first.fill("♦")
    assert ev("P.rightbar.at(-1).symbol==='♦'")
    click("Новый стиль")
    L(".settings .stylePreview").last.wait_for()
    L(".settings details[open]").last.locator("input[type=text]").first.fill(
        "Новый облик"
    )
    assert L(".stylePreview").last.inner_text() == "Новый облик"
    click("История")
    L(".tabs button").nth(3).click()
    click("Добавить действие")
    L(".pad select").first.select_option("mark")
    assert ev("current().exit[0]==='mark'")
    L(".tabs button").nth(1).click()
    click("Блок кнопок")
    click("Выбор в этот блок")
    assert ev("current().groups[0].id===current().choices.at(-1).group")
    assert ev("check(P).filter(x=>!x.warn)") == []
    click("Тест")
    f = L("#modal iframe").element_handle().content_frame()
    button(f, "Развернуть правую панель").click()
    assert f.locator(".rightPanel .points").last.inner_text() == "♦"
    button(f, "К костру").click()
    assert f.evaluate("SugarCube.State.variables.rpg.p.notes===1")
    assert not errors, errors
    print("Tree, parameter display, styles, exit and groups OK", flush=True)
    p.close()


with sync_playwright() as pw:
    for browser in sys.argv[2:] or ["chromium", "firefox"]:
        b = getattr(pw, browser).launch(
            executable_path=os.getenv("CHROME") if browser == "chromium" else None
        )
        print(browser, b.version, flush=True)
        suite(b)
        b.close()
