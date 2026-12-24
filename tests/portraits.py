"""Character cleanup, template updates, portrait blocks, media inclusion and SugarCube."""
from probe import *
from zipfile import ZipFile
def hit(page,label):
 page.get_by_role('button',name=label,exact=True).first.click()
def checks():
 problems=p.evaluate("check(P).filter(x=>!x.warn)")
 assert not problems,problems
def download(mode):
 with p.expect_download() as ev:p.evaluate('m=>exportProject(m)',mode)
 return ev.value.path()
export("Portraits")
p.evaluate("go('characters',P.characters[1].id)")
title='Добавить недостающие характеристики'
def count():return p.evaluate("current().stats.length")
assert count()==3
before=p.evaluate('JSON.stringify(current())')
hit(p,title)
assert count()==4 and p.get_by_role('button',name=title,exact=True).is_disabled()
assert p.evaluate("""old=>{
 const c=current(),last=c.stats.at(-1),param=by(P.params,last.id),t=P.characters[0];
 return JSON.stringify({...c,stats:c.stats.slice(0,3)})===old && last.id!==t.stats.at(-1).id &&
 param.max.id===c.stats[0].id && last.cost.id===c.level
}""",before)
p.keyboard.press('Control+z')
assert count()==3
p.keyboard.press('Control+y')
assert count()==4
checks()
print('PASS template, existing values, formula targets, repeat and undo')
p.evaluate("""()=>{
 const [t,c]=P.characters;
 const other={...make.characters(),name:'Мастер',role:'template'};setupCharacter(other);
 other.stats.push({id:statParam(other,'Режим',42),visible:true,up:false,cost:val(1)});
 P.characters.push(other);render()
}""")
p.get_by_role('combobox',name='Шаблон характеристик',exact=True).select_option(label='Мастер')
assert 'Режим' in p.locator('.templateImport').inner_text()
assert p.get_by_role('button',name=title,exact=True).is_disabled()
p.evaluate("create(true)")
assert p.evaluate("""()=>{const c=current(),old=P.characters[1];return old.portraitParam!==c.portraitParam&&
 JSON.stringify(old.portraits)===JSON.stringify(c.portraits)&&old.portraits!==c.portraits}""")
p.evaluate("""()=>{
 const c=current(), other=P.characters[1];
 const shared={id:statParam(other,'Связь',2),up:false,visible:true,cost:val(1)};other.stats.push(shared);c.stats.push({...shared});
 P.stores[0].owner=c.id;render()
}""")
checks()
removed=p.evaluate('Array.from(removableParams(current()))')
assert len(removed)==7,removed
snapshot=p.evaluate('JSON.stringify(P)')
p.locator('.insTitle button[title="Удалить"]').click()
assert p.evaluate("ids=>!P.params.some(x=>ids.includes(x.id))&&!P.stores[0].owner&&!!by(P.params,P.characters[1].stats.at(-1).id)",removed)
checks()
p.keyboard.press('Control+z')
assert p.evaluate('JSON.stringify(P)')==snapshot
p.keyboard.press('Control+y')
checks()
print('PASS duplicate, conflict, cascade, shared parameter, owner, undo and redo')
p.evaluate("()=>{go('characters');create()}")
p.locator('.portraitSlot select').first.select_option('rmask1')
hit(p,'Добавить портрет')
p.locator('.portraitSlot select').nth(1).select_option('rmask2')
p.locator('.portraitSlot input[type=number]').fill('7')
p.get_by_role('combobox',name='В начале',exact=True).first.select_option('7')
assert p.evaluate('by(P.params,current().portraitParam).initial')==7
assert p.evaluate('usage("rmask2").length')==2
hit(p,'Добавить портрет')
p.locator('.portraitSlot select').nth(2).select_option('rmask3')
p.locator('.portraitSlot input[type=number]').nth(1).fill('7')
assert p.evaluate('check(P).some(x=>x.msg.includes("разные целые"))')
p.locator('.portraitSlot input[type=number]').nth(1).fill('9')
checks()
p.evaluate("go('scenes')")
hit(p,'Добавить блок')
hit(p,'Портрет персонажа')
card=p.locator('.sceneCard[data-kind=portrait]').last
card.get_by_role('combobox',name='Персонаж',exact=True).select_option(label='Рун')
assert card.locator('img').count()==1
checks()
print('PASS gallery editor, block picker, uniqueness, initial number, resource usage')
export('Portraits')
def play(file):
 g=br.new_page(offline=True,viewport={'width':1280,'height':800})
 g.set_default_timeout(3600)
 g.on('pageerror',err)
 g.goto(file.resolve().as_uri())
 g.locator('article .characterPortrait').first.wait_for()
 return g
def src(g,k='article .characterPortrait'):
 el=g.locator(k).first
 assert el.evaluate('async img=>{await img.decode();return img.naturalWidth>0}')
 return el.get_attribute('src')
g=play(Path('testgames/Portraits.html'))
def paired():
 v=src(g)
 assert v==src(g,'.profile img')
 return v
assert 'Рун' not in g.locator('.profile').inner_text()
assert 'Свободные очки' in g.locator('.profileLine').last.inner_text()
one=paired()
hit(g,'Показать печать')
two=paired()
hit(g,'Сохранения');hit(g,'Сохранить')
hit(g,'Поднять тревогу')
three=paired()
assert len({one,two,three})==3
hit(g,'Назад');assert paired()==two
hit(g,'Вперёд');assert paired()==three
hit(g,'Сохранения');hit(g,'Загрузить');g.wait_for_timeout(200)
assert paired()==two
hit(g,'Повысить · Чуткость')
assert paired()==two
g.close()
print('PASS automatic status, portrait changes, history, saves, stat upgrade')
p.evaluate("""()=>{
 const c=P.characters[1];c.showImage=false;P.theme.rightOpen=true;
 P.rightbar=[{...newSide('portrait'),id:c.id}];
 P.scenes[0].blocks[2].blocks[2].calls[0].args.picture=val(99);
}""")
checks()
z=download('project')
with ZipFile(z) as a:
 assert len(a.namelist())==4 and not a.testzip()
p.evaluate('loadProject(fresh(),false)')
p.locator('#import').set_input_files({'name':'Check.zip','mimeType':'application/zip','buffer':z.read_bytes()})
p.wait_for_function("P.characters[1]?.showImage===false && P.rightbar.length===1 && !document.body.inert")
with ZipFile(download('folder')) as a:
 assert len(a.namelist())==4 and not a.testzip()
 a.extractall("folder")
g=play(Path('folder/Game.html'))
assert not g.locator('.profile img').count()
primary=src(g)
assert primary==src(g,'.rightPanel .characterPortrait')
hit(g,'Показать печать')
assert primary!=src(g)==src(g,'.rightPanel .characterPortrait')
hit(g,'Поднять тревогу')
assert primary==src(g)==src(g,'.rightPanel .characterPortrait')
g.close()
print('PASS ZIP, separate panel and scene portraits, hidden inline portrait, fallback')
assert not errs,errs
br.close()
pw.stop()
