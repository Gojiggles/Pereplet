"""2.1.4. Check real editor controls, exported SugarCube state and copied references."""
from probe import *
p.set_default_timeout(4300)
def hit(page,label):
 page.get_by_role("button",name=label,exact=True).first.click()
p.evaluate("()=>{go('characters');create()}")
hit(p,'Текстовая характеристика')
box=p.locator('.inspector details').filter(has_text='Привязанный параметр').last
assert box.get_by_role('combobox',name='Тип',exact=True).input_value()=='string'
box.get_by_label('Название',exact=True).fill('Титул')
box.get_by_role('textbox',name='В начале',exact=True).fill('Рыцарь')
assert not box.get_by_text('Повышать за очки').count()
p.evaluate("()=>{go('actions');create()}")
hit(p,'Операция')
hit(p,'Изменить характеристику')
p.get_by_role('combobox',name='Характеристика по имени',exact=True).select_option(label='Титул · Текст')
p.get_by_role('combobox',name='Операция',exact=True).select_option('append')
op=p.locator('.inspector details').filter(has_text='Характеристика по имени').last
op.locator('input[type=text]').last.fill(' Севера')
assert p.evaluate("current().ops[0].statType==='string' && current().ops[0].value.v===' Севера'")
assert p.evaluate("""()=>{const r=rules(P);return r.turn(r.initial(),[current().id]).p[P.characters[0].stats[0].id]}""")=='Рыцарь Севера'
p.get_by_role('combobox',name='Операция',exact=True).select_option('prepend')
assert p.evaluate("""()=>{const r=rules(P);return r.turn(r.initial(),[current().id]).p[P.characters[0].stats[0].id]}""")==' СевераРыцарь'
p.get_by_role('combobox',name='Операция',exact=True).select_option('clear')
assert p.evaluate("""()=>{const r=rules(P);return r.turn(r.initial(),[current().id]).p[P.characters[0].stats[0].id]}""")==''
p.get_by_role('combobox',name='Операция',exact=True).select_option('set')
op.locator('select').last.select_option('stat')
assert p.evaluate("current().ops[0].value.statType==='string' && current().ops[0].value.stat==='Титул'")
assert not p.evaluate('check(P).filter(x=>!x.warn)')
p.evaluate("go('characters',P.characters[0].id)")
hit(p,'Числовая характеристика')
box.get_by_role('combobox',name='Тип',exact=True).select_option('string')
assert p.evaluate("!current().stats[1].up && by(P.params,current().stats[1].id).min===null")
box.get_by_label('Название',exact=True).fill('Девиз')
assert 'Девиз · Текст' in box.locator('summary').first.inner_text()
box.get_by_role('textbox',name='В начале',exact=True).fill('За честь!\nЗа короля!')
with p.expect_download() as download:p.evaluate("exportProject('json')")
loaded=json.loads(download.value.path().read_text())
p.evaluate('d=>loadProject(d,false)',loaded)
assert p.evaluate("by(P.params,P.characters[0].stats[1].id).initial")=='За честь!\nЗа короля!'
assert not p.evaluate('check(P).filter(x=>!x.warn)')
print('PASS creating and editing text stat and choosing action modes in UI')
export('Watchbook')
p.evaluate("go('characters',P.characters[0].id)")
old=p.evaluate("JSON.stringify(P.characters[0])")
hit(p,'Создать НПС по шаблону')
assert p.evaluate("JSON.stringify(P.characters[0])")==old
assert p.evaluate("""()=>{
 const c=current(), t=P.characters[0], p=by(P.params,c.stats[1].id);
 return c.role==='npc' && c.id!==t.id && c.stats[0].id!==t.stats[0].id &&
 p.min.id===c.level && p.max.a.target===c.id && c.stats[1].cost.args.who.v===c.id;
}""")
print('PASS NPC template button')

print(p.evaluate("""()=>{
 const original=P,pass=[]; P=clone(P);
 const test=(condition,label)=>{if(!condition)throw Error(label);pass.push(label)};
 const t=P.characters[0],other=P.characters[1],copy=make.characters();
 const a=by(P.actions,t.stats[1].cost.id), attr=by(P.params,t.stats[1].id);
 const f=clone(a);f.id=uid('fn');f.inputs.push({id:'literal',name:'Литерал',type:'string',initial:''});
 P.actions.push(f);
 const call={kind:'fn',id:f.id,args:{literal:val(t.id)}};
 const global=statParam(other,'Общее',9);
 const metric={kind:'metric',metric:'weight',store:'!'+t.id};
 attr.max={kind:'calc',op:'add',a:attr.max,b:{kind:'calc',op:'add',a:metric,b:call}};
 attr.min={kind:'calc',op:'add',a:ref(t.level),b:{kind:'calc',op:'sub',a:ref(global),b:ref(global)}};
 t.stats[1].cost={kind:'calc',op:'add',a:t.stats[1].cost,b:{kind:'stat',target:other.id,stat:':level'}};
 const before=JSON.stringify([t,attr,a]);
 setupCharacter(copy,t);P.characters.push(copy);
 const p=by(P.params,copy.stats[1].id);
 test(p.max.b.b.args.who.v===copy.id && p.max.b.b.args.literal.v===t.id,'default target, literal preserved');
 test(p.max.b.a.store==='!'+copy.id && p.max.a.a.target===copy.id,'nested stat and active storage');
 test(p.min.a.id===copy.level && p.min.b.a.id===global,'internal and external parameters');
 test(copy.stats[1].cost.b.target===other.id && copy.stats[1].cost.a.args.who.v===copy.id,'external character and nested cost');
 test(before===JSON.stringify([t,attr,a]),'source unchanged');
 const r=rules(P);const s=r.initial();const c=by(P.params,copy.stats[0].id);
 c.type='number';
 let failed=false;
 try{r.turn(s,[{id:P.actions.find(a=>a.name==='Назначить позывной').id,args:{who:val(copy.id)}}])}catch(e){failed=e.message.includes('тип характеристики')}
 test(failed,'wrong type rejected at runtime');
 P=original; return pass;
}"""))
export('Watchbook')
g=br.new_page(offline=True,viewport={'width':1280,'height':800})
g.set_default_timeout(3000)
g.on('pageerror',err)
g.goto(Path('testgames/Watchbook.html').resolve().as_uri())
rows=g.locator('.profile')
def checknames(m,l):
 assert rows.nth(0).locator('.textStat b').inner_text()==m
 assert rows.nth(1).locator('.textStat b').inner_text()==l
checknames('Сойка','Ясень')
assert '1 / 3' in rows.nth(0).inner_text() and '2 / 4' in rows.nth(1).inner_text()
g.locator('[data-key=aliasInput]').fill('Снег <север> & юг')
hit(g,'Записать')
checknames('Снег <север> & юг','Ясень')
hit(g,'Назначить Миру старшей')
checknames('Снег <север> & юг · старшая','Ясень')
assert 'Мира ведёт' in g.locator('article').inner_text()
hit(g,'Передать позывной Льву')
name='Снег <север> & юг · старшая'
checknames(name,name)
hit(g,'Назад')
checknames(name,'Ясень')
hit(g,'Вперёд')
checknames(name,name)
hit(g,'Сохранения')
hit(g,'Сохранить')
g.locator('[data-key=aliasInput]').fill('Сова')
hit(g,'Записать')
assert 'Мира ведёт' not in g.locator('article').inner_text()
checknames('Сова',name)
hit(g,'Сохранения')
hit(g,'Загрузить')
g.wait_for_timeout(200)
checknames(name,name)
plus=g.locator('.profile .raise')
assert plus.count()==2
plus.nth(1).click()
assert '3 / 4' in rows.nth(1).inner_text()
assert '1 / 3' in rows.nth(0).inner_text()
ids=p.evaluate("P.characters.map(c=>c.points)")
def points():return g.evaluate("ids=>ids.map(k=>SugarCube.State.variables.rpg.p[k])",ids)
assert points()==[6,6,4]
plus.nth(1).click()
assert plus.nth(1).is_disabled()
plus.nth(0).click()
assert points()==[6,5,2]
assert not errs,errs
print('PASS live game, input, character argument, function, conditions, history, save, separate limits and costs')
br.close()
pw.stop()
