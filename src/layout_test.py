"""Exercise the real SugarCube DOM with a long story, overflow and 100+ moves."""

from pathlib import Path
import os, sys
from playwright.sync_api import sync_playwright

root = Path(sys.argv[1]).resolve()
with sync_playwright() as pw:
    b = pw.chromium.launch(executable_path=os.environ.get("CHROME"))
    p = b.new_page(viewport={"width": 1280, "height": 800}, offline=True)
    p.set_default_timeout(9000)
    p.goto((root / "Pereplet.html").as_uri())
    p.evaluate("""()=>{
      P.theme.storyWidth=1250;
      P.scenes[0].blocks.push(block('Длинное описание. '.repeat(800)));
      P.sidebar.push(block('История похода. '.repeat(300)));
      P.scenes[0].enter=['mark'];
      P.scenes[0].choices.push(choice('Листать','',['mark']));
      P.sidebar.push({kind:'scene',id:'camp',name:'Страница лагеря',when:group(),enabled:group(),mode:'page'});
      run('preview')
    }""")
    f = p.locator("iframe").element_handle().content_frame()
    f.locator(".side").wait_for()
    result = f.evaluate("""()=>{
        const side=document.querySelector('.side'),panel=document.querySelector('.sideContent'),article=document.querySelector('article');
        const width=article.offsetWidth;
        window.scrollTo(0,1250);
        panel.scrollTop=450;
        const y=side.getBoundingClientRect().top;
        const pos=[window.scrollY,panel.scrollTop,y,side.offsetHeight===innerHeight];
        document.querySelector('.collapse').click();
        pos.push(article.offsetWidth>width);
        document.querySelector('.collapse').click();
        return pos
    }""")
    assert result == [1250, 450, 0, True, True], result
    print("Independent scrolling and collapse OK", flush=True)

    def click(text):
        f.get_by_role("button", name=text, exact=True).click()

    click("Путевой журнал")
    click("Страница лагеря")
    click("Тренировка · −10 маны")
    click("Вернуться к сюжету")
    assert f.evaluate(
        "SugarCube.State.variables.rpg.scene==='road' && SugarCube.State.variables.rpg.p.notes===1 && SugarCube.State.variables.rpg.p.skill===2"
    )
    print(
        "Auxiliary pages preserve the original position and skip entry OK", flush=True
    )
    f.evaluate("""()=>{
       for(let i=0;i<104;i++)[...document.querySelectorAll('article button')].find(b=>b.textContent.includes('Листать')).click()
    }""")
    assert f.evaluate(
        "SugarCube.State.size===100 && SugarCube.State.variables.rpg.p.notes===105"
    )
    click("Назад")
    assert f.evaluate("SugarCube.State.variables.rpg.p.notes===104")
    click("Вперёд")
    assert f.evaluate("SugarCube.State.variables.rpg.p.notes===105")
    print("History capacity OK", flush=True)
    b.close()
