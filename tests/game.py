from probe import *
for name in ['Crossing','Time','Functions']:export(name)
g=br.new_page(offline=True,viewport={'width':1280,'height':800})
g.on('pageerror',err)
g.set_default_timeout(8000)
def visit(file='Crossing'):
 g.goto(Path('testgames/'+file+'.html').resolve().as_uri());g.locator('.adventure').wait_for()
def btn(name):return g.get_by_role('button',name=name,exact=True)
def hit(name):btn(name).click()
def snap():return g.evaluate('SugarCube.State.variables.rpg')
def param(k):return snap()['p'][k]
def save():hit('Сохранения');hit('Сохранить')
def load():hit('Сохранения');hit('Загрузить');g.wait_for_timeout(200)
def lab(name):return g.get_by_label(name,exact=True)
def home():hit('К переправе')
visit()
hit('Тренировочный двор')
g.locator('[data-key=sets]').fill('4');g.locator('[data-key=level]').fill('3')
assert '24' in g.locator('article .computed').inner_text()
hit('Тренироваться')
assert param('power')==6 and param('hits')==4 and param('clock_minute')==15 and param('clock_day')==29
before=snap();hit('Тренироваться');assert snap()==before
hit('Назад');assert param('power')==30
hit('Вперёд');assert snap()==before
home();hit('Перекличка')
assert 'Доверие' not in g.locator('article').inner_text()
for i in range(2):hit('Повысить · Сила')
assert param('strength')==14 and param('points')==1 and btn('Повысить · Сила').is_disabled()
hit('Ударить щит Иры');assert param('health')==85 and '80 / 100' in g.locator('article .profile').last.inner_text()
hit('Принять удар');assert param('health')==80
home();hit('Лавка')
print('PASS inputs, functions, history, calendar, stats and typed targets')

def deal(item):
 return g.locator('.marketRow').filter(has_text=item).first.locator('.deal')
assert 'объёма' in g.locator('.marketRow').filter(has_text='Ящик').inner_text()
before=snap();lab('Количество · Фонарь').fill('4');assert deal('Фонарь').is_disabled()
lab('Количество · Фонарь').fill('2');assert deal('Фонарь').is_disabled() and 'валюты' in g.locator('.marketRow').filter(has_text='Фонарь').inner_text()
assert snap()==before
lab('Количество · Фонарь').fill('1');deal('Фонарь').click()
x=snap()
assert x['i']['coin']==80 and x['i']['lamp']==1 and x['bags']['pocket']['coin']==0 and x['bags']['till']['coin']==300 and x['bags']['goods']['lamp']==2,x
assert deal('Трос').is_disabled() and 'веса' in g.locator('.marketRow').filter(has_text='Трос').inner_text()
lab('Валюта · Фонарь').first.select_option('gem');deal('Фонарь').click()
assert snap()['i']['lamp']==2 and snap()['i']['gem']==1 and snap()['bags']['till']['gem']==6
g.locator('.marketRow').filter(has_text='Фонарь').last.locator('.deal').click()
assert snap()['bags']['pocket']['coin']==50 and snap()['i']['lamp']==1
hit('Открыть сундук')
assert deal('Трос').is_disabled()
deal('Фонарь').click();deal('Трос').click();assert snap()['i']['rope']==1
deal('Трос').click();deal('Фонарь').click()
hit('Вернуться в лавку');home()
print('PASS multi-source payment, alternate price, limits, sale, transfer')
hit('Дозорная башня');a=snap();assert len(set(a['rolls']['watch']))==2
hit('Подождать на месте');assert a['rolls']==snap()['rolls']
save();a=snap();hit('Новый дозор');b=snap();hit('Назад');assert a==snap();hit('Вперёд');assert b==snap();load();assert a==snap()
home();hit('Пост смотрителя')
def password(v):
 g.locator('[data-param=pass]').fill(v);hit('Проверить')
password('Як');assert btn('Зажечь маяк').count()==0 and 'В слове есть' in g.locator('article').inner_text()
password('маяк');assert btn('Зажечь маяк').is_enabled()
password('х');assert btn('Зажечь маяк').count()==0
password('маяк');hit('Зажечь маяк');assert snap()['scene']=='Beacon'
print('PASS rolls, save/load, comparison, hash revocation, ending')
visit('Time')
hit('Патруль · 30 мин');assert (param('clock_day'),param('clock_hour'),param('clock_weekday'))==(29,0,4)
hit('Пропустить сутки');assert param('clock_day')==1 and param('clock_month')==3
hit('До рассвета');assert param('clock_hour')==6
hit('Сон · 8 часов');assert param('clock_hour')==14
hit('Новый год');assert param('clock_year')==2025
visit('Functions');g.locator('[data-key=loops]').fill('0');hit('Применить')
assert '· 0' in g.locator('article').inner_text() and 'Нет' in g.locator('article').inner_text()
for msg in ['', 'abc', 'ёлка🎆','а'*1234,'b'*56]:
 assert p.evaluate('v=>sha256(v)',msg)==hashlib.sha256(msg.encode()).hexdigest()
print('PASS date commands, boolean results and SHA-256')
assert not errs,errs
br.close()
