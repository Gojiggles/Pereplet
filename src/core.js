// Pure rule interpreter. No editor or SugarCube globals.
function rules(P, random = Math.random) {
  const index = (a) => new Map(a.map((x) => [x.id, x]));
  const params = index(P.params),
    actions = index(P.actions),
    scenes = index(P.scenes),
    items = index(P.items);
  const current = P.params.find((x) => x.system === 'current'),
    previous = P.params.find((x) => x.system === 'previous'),
    subscene = P.params.find((x) => x.system === 'subscene');
  const fail = (m) => {
    throw Error(m);
  };
  const finite = (x) => (Number.isFinite(x) ? x : fail(tr('Ожидалось конечное число')));
  function expr(e, s) {
    if (e.kind === 'scene') return scenes.get(e.id)?.name ?? fail(tr('Нет сцены'));
    if (e.kind === 'val') return e.v;
    if (e.kind === 'ref') return params.has(e.id) ? s.p[e.id] : fail(tr('Нет параметра'));
    if (e.kind === 'qty') return items.has(e.id) ? s.i[e.id] : fail(tr('Нет предмета'));
    let a = finite(expr(e.a, s)),
      b = finite(expr(e.b, s));
    if (e.kind === 'random') {
      let l = Math.ceil(Math.min(a, b)),
        h = Math.floor(Math.max(a, b));
      if (l > h || !Number.isSafeInteger(h - l)) fail(tr('Проверьте диапазон случайных целых чисел'));
      return finite(l + Math.floor(random() * (h - l + 1)));
    }
    if (e.op === 'div' && b === 0) fail(tr('Деление на ноль'));
    return finite({ add: () => a + b, sub: () => a - b, mul: () => a * b, div: () => a / b }[e.op]());
  }
  function test(g, s) {
    if (g.kind === 'group') {
      let ok = !g.children.length || g.children[g.mode === 'all' ? 'every' : 'some']((x) => test(x, s));
      return g.not ? !ok : ok;
    }
    const key = params.get(g.left.id)?.system;
    if (key && g.right?.kind === 'scene') {
      const id = key === 'current' ? s.scene : key === 'subscene' ? s.previousSubscene : s.previous;
      return g.op === 'eq' ? id === g.right.id : id !== g.right.id;
    }
    const a = expr(g.left, s);
    if (g.op === 'has') return a > 0;
    const b = expr(g.right, s);
    return { eq: a === b, ne: a !== b, gt: a > b, lt: a < b, ge: a >= b, le: a <= b }[g.op];
  }
  // Sort bounds so changing a resource cap propagates to every dependent.
  const order = [],
    seen = new Set(),
    active = new Set();
  function visit(p) {
    if (!p) fail(tr('Не найдена граница параметра'));
    if (active.has(p)) fail(tr('Цикл границ у «') + p.name + '»');
    if (seen.has(p)) return;
    active.add(p);
    for (let e of [p.min, p.max]) if (e?.kind === 'ref') visit(params.get(e.id));
    active.delete(p);
    seen.add(p);
    order.push(p);
  }
  P.params.filter((p) => p.type === 'number').forEach(visit);
  function clamp(s) {
    for (let p of order) {
      let lo = p.min ? finite(expr(p.min, s)) : -Infinity,
        hi = p.max ? finite(expr(p.max, s)) : Infinity;
      if (lo > hi) fail(tr('Минимум выше максимума у «') + p.name + '»');
      s.p[p.id] = Math.min(hi, Math.max(lo, finite(s.p[p.id])));
    }
  }
  const fmt = (t, s) =>
    t.replace(/⟦([^⟧]*)⟧/g, (_, id) => {
      let v = s.p[id];
      return typeof v === 'boolean' ? (v ? tr('Да') : tr('Нет')) : String(v ?? '—');
    });
  function turn(prev, calls, to, score = null, resume = false, sourceWindow = '') {
    const s = JSON.parse(JSON.stringify(prev));
    s.log = [];
    if (score) {
      if (params.get(score.id)?.type !== 'number') fail(tr('Нужен числовой параметр'));
      s.p[score.id] = finite(score.value);
      clamp(s);
    }
    let budget = 10000;
    const stack = new Set();
    function run(id) {
      if (--budget < 0 || stack.size >= 64 || stack.has(id))
        fail(tr('Прерван повторный вызов действия'));
      let a = actions.get(id);
      if (!a) fail(tr('Действие не найдено'));
      if (!test(a.when, s)) return;
      stack.add(id);
      ops(a.ops);
      stack.delete(id);
    }
    function ops(list) {
      for (let op of list) {
        if (--budget < 0) fail(tr('Слишком много операций за ход'));
        switch (op.kind) {
          case 'if':
            ops(test(op.when, s) ? op.yes : op.no);
            break;
          case 'call':
            run(op.id);
            break;
          case 'say':
            s.log.push(fmt(op.text, s));
            break;
          case 'item': {
            let n = Math.trunc(finite(expr(op.value, s)));
            let x = op.mode === 'set' ? n : s.i[op.id] + (op.mode === 'add' ? n : -n);
            if (!Number.isSafeInteger(x)) fail(tr('Недопустимое количество'));
            s.i[op.id] = Math.max(0, x);
            break;
          }
          case 'param': {
            let p = params.get(op.id);
            if (p.system) fail(tr('Системный параметр доступен только для чтения'));
            let v = expr(
              op.mode === 'set'
                ? op.value
                : { kind: 'calc', op: op.mode, a: { kind: 'ref', id: op.id }, b: op.value },
              s
            );
            if (typeof v !== p.type) fail(tr('Несовместимые типы'));
            s.p[op.id] = v;
            clamp(s);
            break;
          }
          default:
            fail(tr('Неизвестная операция'));
        }
      }
    }
    calls.forEach(run);
    if (to) {
      s.previousSubscene = sourceWindow;
      if (subscene) s.p[subscene.id] = sourceWindow ? scenes.get(sourceWindow).name : '';
      if (s.scene) {
        const old = scenes.get(s.scene);
        s.previous = s.scene;
        if (previous) s.p[previous.id] = old.name;
        (old.exit || []).forEach(run);
      }
      s.scene = to;
      if (current) s.p[current.id] = scenes.get(to).name;
      if (!resume) scenes.get(to).enter.forEach(run);
    }
    return s;
  }
  function initial() {
    let s = {
      p: Object.fromEntries(P.params.map((p) => [p.id, p.initial])),
      i: Object.fromEntries(P.items.map((i) => [i.id, i.qty])),
      log: [],
    };
    clamp(s);
    return turn(s, [], P.start);
  }
  // Compose the complete transition before committing anything to SugarCube.
  // The window stack belongs to the view. Only game data enters the timeline.
  function route(prev, windows, calls, to = '', mode = 'story', score = null) {
    const top = windows.at(-1),
      ids = windows.slice(),
      actions = [...calls];
    const pop = () => {
      const id = ids.pop();
      if (id !== '@inventory') actions.push(...scenes.get(id).exit);
    };
    let target = '';
    if (mode === 'inventory') ids.push('@inventory');
    else if (mode === 'modal') {
      if (!scenes.has(to)) fail(tr('Не найдена подсцена'));
      ids.push(to);
      actions.push(...scenes.get(to).enter);
    } else if (mode === 'close') {
      if (top) pop();
    } else if (mode === 'closeAll') {
      while (ids.length) pop();
    } else if (to) {
      while (ids.length) pop();
      target = to;
    }
    const next = turn(prev, actions, target, score, false, target && top ? top : '');
    if (target) {
      if (mode === 'page') next.origin = prev.origin || prev.scene;
      else delete next.origin;
    }
    return { next, ids, local: !target && !!(windows.length || ids.length) };
  }
  return { initial, turn, route, fmt, test, expr };
}
