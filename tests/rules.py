from probe import *
import tempfile,shutil
with tempfile.TemporaryDirectory() as temp:
 standalone=Path(temp)/'editor.html';shutil.copy(base_dir/'Pereplet-2.1.4.html',standalone)
 g=br.new_page(offline=True);g.on('pageerror',err)
 g.goto(standalone.as_uri())
 assert g.evaluate('catalog.length===0 && P.version===8 && check(P).length===0')
 g.close()
print('PASS editor without demos, offline')
proj=json.load(open(base_dir/'demos/Crossing.json'))
p.evaluate('x=>loadProject(x,false)',proj)
result=p.evaluate("""()=>{
 const pass=[];
 const ok=(v,msg)=>{if(!v)throw Error(msg);pass.push(msg)}
 const fail=(fn,msg)=>{let e;try{fn()}catch(x){e=x}ok(!!e,msg)}
 const trade=by(P.scenes,'Trading').blocks.find(b=>b.kind==='trade');
 let r=rules(P),s=r.initial(),before=JSON.stringify(s);
 const buy=(id,n=1)=>r.deal(s,trade,true,id,n,'coin');
 by(P.stores,'till').count=val(205);
 fail(()=>buy('lamp'),'till cap');
 ok(JSON.stringify(s)===before,'rollback all stores after payment');
 by(P.stores,'till').count=null;
 const bag=by(P.stores,P.main);
 bag.count=val(84);buy('lamp');
 ok(s.i.coin===80&&s.i.lamp===1&&r.totals(s,P.main).count===84,'final net capacity');
 ok(r.expr({kind:'metric',store:P.main,metric:'freeCount'},s)===0,'remaining capacity');
 bag.count=val(200);
 const a={...make.actions(),id:'transfer',name:'Переложить',inputs:[{id:'i',type:'item',initial:'lamp',name:'Предмет'},{id:'b',type:'store',initial:'box',name:'Место'}],
 ops:[{kind:'move',store:P.main,dest:'@b',id:'@i',value:val(1)},{kind:'active',target:'alex',store:'@b'}]};
 P.actions.push(a);r=rules(P);const moved=r.turn(s,['transfer']);
 ok(r.bag(moved,'!alex').lamp===1&&moved.i.lamp===0,'typed item and store, active storage');
 fail(()=>r.turn(moved,['transfer']),'insufficient stock');
 const f={...make.actions(),id:'rec',returns:'number',ops:[{kind:'return',value:{kind:'fn',id:'rec'}}]};P.actions.push(f);r=rules(P);
 fail(()=>r.expr({kind:'fn',id:'rec'},s),'recursion');
 f.ops=[{kind:'param',id:'power',mode:'add',value:val(3)}];
 fail(()=>r.expr({kind:'fn',id:'rec'},s),'pure evaluation');
 f.ops=[{kind:'repeat',count:val(1000),ops:[{kind:'repeat',count:val(1000),ops:[]}]}];
 fail(()=>r.expr({kind:'fn',id:'rec'},s),'loop budget');
 f.ops=[{kind:'repeat',count:val(3),ops:[{kind:'return',value:val(7)}]},{kind:'return',value:val(12)}];
 ok(r.expr({kind:'fn',id:'rec'},s)===7,'early return from loop');
 function t(op,x,y,settings={}){return r.test({kind:'rule',op,left:val(x),right:val(y),...settings},s)}
 ok(t('excludes','Зима','зи')&&!t('excludes','Зима','зи',{sensitive:false})&&t('eq','  А ','а',{trim:true,sensitive:false})&&t('notHash','a',sha256('b')),'text operators');
 Object.assign(P.calendar,{leap:false,minutes:10,hours:4,months:[{name:'A',days:3},{name:'B',days:2}],week:['a','b','c'],start:{day:2,month:2,year:3,weekday:3,hour:3,minute:9}});
 r=rules(P);s=r.turn(r.initial(),['std_minute']);
 ok(s.p.clock_year===4&&s.p.clock_minute===0&&s.p.clock_month===1&&s.p.clock_day===1&&s.p.clock_weekday===1,'custom calendar');
 const z=by(P.scenes,'RandomContent').blocks.find(x=>x.kind==='sample');z.reroll=false;z.ordered=true;z.blocks[0].weight=0;
 s=r.turn(s,[],'RandomContent');const roll=s.rolls.watch;
 ok(!roll.includes(0)&&roll[0]<roll[1]&&r.turn(s,[],'RandomContent').rolls.watch.join()===roll.join(),'ordered, zero weight, no reroll');
 return pass
}""")
print(result)
p.evaluate('x=>loadProject(x,false)',proj)
p.evaluate("""()=>{P.start='Training';const b=by(P.scenes,'Training').blocks.find(b=>b.key==='sets');b.noApply=false;b.confirmName='Серия';b.confirm=[{id:'train',args:{count:{kind:'field',id:'sets'},difficulty:{kind:'field',id:'level'}}}];}""")
with p.expect_download() as dl:p.evaluate('exportProject("html")')
dl.value.save_as('testgames/direct.html')
q=br.new_page(offline=True);q.on('pageerror',err);q.set_default_timeout(8000)
q.goto(Path('testgames/direct.html').resolve().as_uri())
q.locator('[data-key=sets]').fill('5')
q.locator('[data-key=sets]').press('Enter')
q.wait_for_function('SugarCube.State.variables.rpg.p.hits===5')
assert q.evaluate('SugarCube.State.variables.rpg.p.power===10')
print('PASS field confirmation with two arguments')
q.get_by_role('button',name='Сохранения').click()
with q.expect_download() as save:q.get_by_role('button',name='В файл').click()
save.value.save_as('testgames/slot.save')
q.reload()
q.get_by_role('button',name='Сохранения').click()
q.locator('.saveMenu input').set_input_files('testgames/slot.save')
q.wait_for_function('SugarCube.State.variables.rpg.p.hits===5')
print('PASS save to file, reload')
assert not errs
br.close()
