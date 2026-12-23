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
  function expr(e, s, args) {
    if (e.kind === 'arg') {
      if (!args?.has(e.id)) fail(tr('Не найден аргумент действия'));
      return args.get(e.id);
    }
    if (e.kind === 'scene') return scenes.get(e.id)?.name ?? fail(tr('Нет сцены'));
    if (e.kind === 'val') return e.v;
    if (e.kind === 'ref') return params.has(e.id) ? s.p[e.id] : fail(tr('Нет параметра'));
    if (e.kind === 'qty') return items.has(e.id) ? s.i[e.id] : fail(tr('Нет предмета'));
    let a = finite(expr(e.a, s, args)),
      b = finite(expr(e.b, s, args));
    if (e.kind === 'random') {
      let l = Math.ceil(Math.min(a, b)),
        h = Math.floor(Math.max(a, b));
      if (l > h || !Number.isSafeInteger(h - l)) fail(tr('Проверьте диапазон случайных целых чисел'));
      return finite(l + Math.floor(random() * (h - l + 1)));
    }
    if (e.op === 'div' && b === 0) fail(tr('Деление на ноль'));
    return finite({ add: () => a + b, sub: () => a - b, mul: () => a * b, div: () => a / b }[e.op]());
  }
  function test(g, s, args) {
    if (g.kind === 'group') {
      let ok =
        !g.children.length || g.children[g.mode === 'all' ? 'every' : 'some']((x) => test(x, s, args));
      return g.not ? !ok : ok;
    }
    const key = g.left.kind === 'ref' && params.get(g.left.id)?.system;
    if (key && g.right?.kind === 'scene') {
      const id = key === 'current' ? s.scene : key === 'subscene' ? s.previousSubscene : s.previous;
      return g.op === 'eq' ? id === g.right.id : id !== g.right.id;
    }
    const a = expr(g.left, s, args);
    if (g.op === 'has') return a > 0;
    const b = expr(g.right, s, args);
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
  const fmt = (t, s, args) =>
    t.replace(/⟦([^⟧]*)⟧/g, (_, id) => {
      let v = id.startsWith('@') ? args?.get(id.slice(1)) : s.p[id];
      return typeof v === 'boolean' ? (v ? tr('Да') : tr('Нет')) : String(v ?? '—');
    });
  // Bind by value once, in the caller's scope. Each invocation owns its own frame.
  function bindCall(call, s, parent) {
    const id = typeof call === 'string' ? call : call.id,
      a = actions.get(id);
    if (!a) fail(tr('Действие не найдено'));
    const args = new Map();
    for (const input of a.inputs || []) {
      const e = call.args?.[input.id];
      const v = e === undefined ? input.initial : expr(e, s, parent);
      if (typeof v !== input.type) fail(tr('Несовместимые типы'));
      if (input.type === 'number') finite(v);
      args.set(input.id, v);
    }
    return { a, args };
  }
  // Freeze rolled argument values for buttons that check the action before use.
  function prepare(call, s) {
    const { a, args } = bindCall(call, s);
    return {
      ok: test(a.when, s, args),
      call: { id: a.id, args: Object.fromEntries([...args].map(([id, v]) => [id, { kind: 'val', v }])) },
    };
  }
  function applyFields(s, fields) {
    const seen = new Set();
    for (const { id, value, required, maxLength } of fields) {
      const p = params.get(id);
      if (!p || p.system || typeof value !== p.type) fail(tr('Недопустимое поле ввода'));
      if (seen.has(id)) fail(tr('Несколько полей меняют один параметр') + ' · ' + p.name);
      seen.add(id);
      if (p.type === 'number') finite(value);
      if (p.type === 'string' && ((required && !value.trim()) || value.length > maxLength))
        fail(tr('Проверьте поле') + ' · ' + p.name);
      s.p[id] = value;
    }
    if (fields.length) {
      clamp(s);
      for (const { id, value } of fields)
        if (value !== s.p[id]) {
          const p = params.get(id);
          const lo = p.min ? expr(p.min, s) : '−∞',
            hi = p.max ? expr(p.max, s) : '∞';
          fail(p.name + ' · ' + tr('Допустимый диапазон') + ' ' + lo + ' … ' + hi);
        }
    }
  }
  function turn(prev, calls, to, score = null, resume = false, sourceWindow = '', fields = []) {
    const s = JSON.parse(JSON.stringify(prev));
    s.log = [];
    applyFields(s, fields);
    if (score) {
      if (params.get(score.id)?.type !== 'number') fail(tr('Нужен числовой параметр'));
      s.p[score.id] = finite(score.value);
      clamp(s);
    }
    let budget = 10000;
    const stack = new Set();
    function run(call, parent) {
      const { a, args } = bindCall(call, s, parent),
        id = a.id;
      if (--budget < 0 || stack.size >= 64 || stack.has(id))
        fail(tr('Прерван повторный вызов действия'));
      if (!test(a.when, s, args)) {
        if (call.required) fail(tr('Условия действия не выполнены') + ' · ' + a.name);
        return;
      }
      stack.add(id);
      ops(a.ops, args);
      stack.delete(id);
    }
    function ops(list, args) {
      for (let op of list) {
        if (--budget < 0) fail(tr('Слишком много операций за ход'));
        switch (op.kind) {
          case 'if':
            ops(test(op.when, s, args) ? op.yes : op.no, args);
            break;
          case 'repeat': {
            const n = expr(op.count, s, args);
            if (!Number.isInteger(n) || n < 0 || n > 1000)
              fail(tr('Повторения · целое число от 0 до 1000'));
            for (let i = 0; i < n; i++) {
              if (--budget < 0) fail(tr('Слишком много операций за ход'));
              ops(op.ops, args);
            }
            break;
          }
          case 'call':
            run(op, args);
            break;

          case 'say':
            s.log.push(fmt(op.text, s, args));
            break;
          case 'item': {
            let n = Math.trunc(finite(expr(op.value, s, args)));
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
              s,
              args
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
    calls.forEach((c) => run(c));
    if (to) {
      s.previousSubscene = sourceWindow;
      if (subscene) s.p[subscene.id] = sourceWindow ? scenes.get(sourceWindow).name : '';
      if (s.scene) {
        const old = scenes.get(s.scene);
        s.previous = s.scene;
        if (previous) s.p[previous.id] = old.name;
        (old.exit || []).forEach((c) => run(c));
      }
      s.scene = to;
      if (current) s.p[current.id] = scenes.get(to).name;
      if (!resume) scenes.get(to).enter.forEach((c) => run(c));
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
  function route(prev, windows, calls, to = '', mode = 'story', score = null, fields = []) {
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
    const next = turn(
      prev,
      actions,
      target,
      score,
      false,
      target && top && top !== '@inventory' ? top : '',
      fields
    );
    if (target) {
      if (mode === 'page') next.origin = prev.origin || prev.scene;
      else delete next.origin;
    }
    return { next, ids, local: !target && !!(windows.length || ids.length) };
  }
  return { initial, turn, route, fmt, test, expr, prepare };
}
