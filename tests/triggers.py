"""2.1.4 end-to-end tests. Run against a freshly built editor, with networking disabled."""
from probe import *

def press(page, label):
    page.get_by_role('button',name=label,exact=True).first.click()

def generate(name):
    issues=p.evaluate("check(P).filter(e=>!e.warn)")
    assert not issues,issues
    with p.expect_download() as f:
        p.evaluate("exportProject('html')")
    f.value.save_as('testgames/'+name+'.html')

export('Messenger')
assert p.evaluate('check(P).length===0 && usedAssets(P).length===3')
assert p.evaluate("""()=>{
 const d=clone(P); d.actions.find(a=>a.trigger).trigger=false;
 return check(d).some(x=>x.warn&&x.id==='message') &&
  !check(P).some(x=>x.id==='message') && usage('rmask3').some(u=>u.area==='actions')
}""")
p.evaluate("go('assets','rmask2')")
assert p.locator('.folder').count()==4
press(p,'Свернуть все')
assert not p.locator('.entry:visible').count()
p.locator('#filter').fill('Пропуск')
assert p.locator('.entry:visible').count()==1
p.get_by_role('combobox',name='Тип ресурса',exact=True).select_option('video')
assert not p.locator('.folder:visible').count()
p.get_by_role('combobox',name='Тип ресурса',exact=True).select_option('image')
p.locator('#filter').fill('')
p.locator('.catField').fill('Знаки / Ворота')
p.locator('.catField').press('Tab')
assert p.locator('[data-key="assets/Знаки/Ворота"] .entry.selected').count()==1
print('PASS nested assets, search, type filters, move, references, unreachable scenes')
p.evaluate("()=>{go('actions');create()}")
p.get_by_role('combobox',name='Тип действия',exact=True).select_option('trigger')
p.get_by_label('Приоритет').fill('12')
p.locator('summary').filter(has_text='Условия срабатывания').first.click()
press(p,'Условие')
p.get_by_role('combobox',name='Тип сравнения',exact=True).select_option('active')
p.get_by_role('combobox',name='Хранилище',exact=True).select_option('pockets')
press(p,'Операция')
press(p,'Вызвать сцену или подсцену')
p.get_by_role('combobox',name='Режим',exact=True).select_option('modal')
p.get_by_role('combobox',name='Целевая сцена',exact=True).select_option('message')
press(p,'Операция')
press(p,'Заменить портрет')
p.locator('.assetPicker select').last.select_option('rmask2')
assert p.evaluate("""()=>current().trigger && current().priority===12 && current().when.children[0].left.store==='pockets' &&
 current().ops[0].mode==='modal' && current().ops[1].image==='rmask2' && check(P).length===0""")
press(p,'Вернуть портрет из карточки')
assert p.evaluate("current().ops[1].image===''")
p.evaluate("go('settings')")
press(p,'Правая панель')
press(p,'Добавить блок')
press(p,'Торговля и обмен')
p.get_by_role('combobox',name='Перемещение без оплаты',exact=True).select_option('true')
assert p.evaluate("P.rightbar[0].free && !check(P).length")
p.evaluate("go('items','stone')")
p.get_by_role('combobox',name='Можно выбрасывать из инвентаря',exact=True).select_option('false')
assert p.evaluate('current().discardable===false')
print('PASS editor controls, action type, rules, portrait, trade and discard settings')

g=br.new_page(offline=True,viewport={'width':1280,'height':800})
g.set_default_timeout(4000)
g.on('pageerror',err)
def visit(name):
    g.goto(Path('testgames/'+name+'.html').resolve().as_uri())
    g.locator('.adventure').wait_for()
def hit(label):press(g,label)
def state():return g.evaluate('SugarCube.State.variables.rpg')
def close():hit('Закрыть подсцену')
def photo():return g.locator('.profile img').first.get_attribute('src')
def save():hit('Сохранения');hit('Сохранить')
def load():hit('Сохранения');hit('Загрузить');g.wait_for_timeout(150)

visit('Messenger')
base_image=photo()
hit('Сейчас сумка · выбрать карманы')
hit('Инвентарь')
assert g.locator('.bagCapacity').inner_text()=='Карманы · Штук 1 / 3'
close()
hit('Сейчас карманы · выбрать сумку')
hit('Сумка и карманы')
g.locator('.deal').first.click()
assert state()['i']['stone']==5 and not state()['bags']['pockets']['stone']
g.locator('.deal').first.click()
assert state()['i']['stone']==4
close()
hit('Инвентарь')
assert 'Вес 2 / 3' in g.locator('.bagCapacity').inner_text()
qty=g.get_by_label('Выбросить · количество')
qty.fill('7')
assert g.locator('.discard').is_disabled()
qty.fill('2')
g.once('dialog',lambda d:d.dismiss())
hit('Выбросить')
assert state()['i']['stone']==4
g.once('dialog',lambda d:d.accept())
hit('Выбросить')
assert state()['i']['stone']==2 and 'Вес 1 / 3' in g.locator('.bagCapacity').inner_text()
close()
print('PASS active inventory limits, transfer both ways, discard range and cancellation')
hit('Позвонить в колокол')
assert photo()!=base_image and state()['portraits']['run']=='rmask3'
for _ in range(2):
    hit('Сделать вид, что никого нет')
    assert g.locator('dialog[open]').count()==1
hit('Взять письмо')
assert state()['i']['letter']==1 and state()['portraits']['run']=='rmask2'
assert not g.locator('dialog[open]').count()
hit('Инвентарь')
g.locator('.bagEntry').filter(has_text='Письмо').click()
assert not g.locator('.discard').count()
close()
hit('Назад')
assert state()['p']['arrived']==0 and photo()==base_image
hit('Вперёд')
assert state()['p']['accepted']==1 and not g.locator('dialog[open]').count()
hit('Сломать печать')
assert state()['scene']=='finish'
save()
hit('Вернуть дежурный портрет')
assert photo()==base_image
hit('Назад')
assert state()['portraits']['run']=='rmask2'
hit('Вперёд')
assert photo()==base_image
load()
assert state()['scene']=='finish' and state()['i']['stone']==2 and state()['portraits']['run']=='rmask2'
print('PASS repeated trigger with two parameters, modal, quest item, action navigation, saves, history')

export('Messenger')
p.evaluate("by(P.params,'arrived').initial=1")
generate('instant')
visit('instant')
hit('Взять письмо')
assert state()['p']['accepted']==1
p.evaluate("""()=>{
 const a=by(P.actions,'courier');a.ops=[{kind:'navigate',mode:'story',to:'finish'}];
 a.when=group();a.priority=100;
 P.actions.push({...a,id:'low',name:'Другой',priority:1,ops:[{kind:'navigate',mode:'story',to:'message'}]});
}""")
generate('priority')
visit('priority')
assert state()['scene']=='finish'
assert p.evaluate("""()=>{
 const d=clone(P);
 d.actions=d.actions.filter(a=>!a.trigger);
 by(d.scenes,'gate').enter=['open'];
 by(d.scenes,'finish').enter=['open'];
 return check(d).some(x=>x.msg.includes('переходов за ход'))
}""")
print('PASS start modal, priority, bounded navigation')
export('Crossing')
p.evaluate("""()=>{
 const b=clone(by(P.scenes,'Trading').blocks.find(b=>b.kind==='trade'));
 Object.assign(b,{name:'Заклинание',enter:['std_hour'],exit:['std_day'],enabled:group()});
 P.rightbar.push(b); P.theme.rightOpen=true;
 const a={...make.actions(),name:'Проверить',id:'eqStore',returns:'boolean',
 inputs:[{id:'who',name:'Кто',type:'character',initial:'alex'},{id:'where',name:'Где',type:'store',initial:P.main}],
 ops:[{kind:'return',value:{kind:'isActive',target:'@who',store:'@where'}}]};
 P.actions.push(a);
 const r=rules(P),s=r.initial();
 if(!r.expr({kind:'fn',id:a.id},s)||r.expr({kind:'fn',id:a.id,args:{where:val('pocket')}},s))throw Error('active');
}""")
generate('spell')
visit('spell')
hit('Заклинание')
hour=state()['p']['clock_hour']
assert hour==0
g.locator('.marketRow').filter(has_text='Фонарь').first.locator('.deal').click()
assert state()['i']['lamp']==1 and state()['i']['coin']==80 and state()['p']['clock_hour']==hour
g.keyboard.press('Escape')
g.locator('.exchange').wait_for(state='detached')
assert state()['p']['clock_day']==1 and state()['p']['clock_month']==3
print('PASS active storage typed inputs, right sidebar, paid trade, open/close hooks')
assert not errs,errs
br.close()
