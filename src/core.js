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
  const C = P.calendar,
    start = C.start,
    perDay = C.hours * C.minutes;
  const validInt = (x, min = 0, max = Number.MAX_SAFE_INTEGER) =>
    Number.isSafeInteger(x) && x >= min && x <= max;
  if (
    !validInt(C.minutes, 1, 10000) ||
    !validInt(C.hours, 1, 10000) ||
    !C.months.length ||
    !C.week.length ||
    !validInt(start.weekday, 1, C.week.length) ||
    C.months.some((m) => !validInt(m.days, 1, 100000))
  )
    fail(tr('Проверьте календарь'));
  const yearDays = C.months.reduce((n, m) => n + m.days, 0);
  const leap = C.leap && C.months.length >= 2;
  const before = (y) => {
    let n = y - 1;
    return n * yearDays + (leap ? Math.floor(n / 4) - Math.floor(n / 100) + Math.floor(n / 400) : 0);
  };
  const daysIn = (y, m) =>
    C.months[m - 1].days + (m === 2 && before(y + 1) - before(y) > yearDays ? 1 : 0);
  function absolute({ year, month, day, hour, minute }) {
    if (
      !validInt(year, 1, 100000000) ||
      !validInt(month, 1, C.months.length) ||
      !validInt(day, 1, daysIn(year, month)) ||
      !validInt(hour, 0, C.hours - 1) ||
      !validInt(minute, 0, C.minutes - 1)
    )
      fail(tr('Недопустимая дата или время'));
    let n = before(year) + day - 1;
    for (let i = 1; i < month; i++) n += daysIn(year, i);
    const t = n * perDay + hour * C.minutes + minute;
    if (!validInt(t)) fail(tr('Дата вне диапазона'));
    return t;
  }
  const startMin = absolute(start);
  function syncTime(s, elapsed = s.p[C.ids.elapsed]) {
    const t = startMin + elapsed;
    if (!validInt(t) || t >= before(100000001) * perDay) fail(tr('Дата вне диапазона календаря'));
    const days = Math.floor(t / perDay);
    let year = 1,
      hi = 100000001;
    while (hi > year + 1) {
      let m = Math.floor((year + hi) / 2);
      if (before(m) <= days) year = m;
      else hi = m;
    }
    let day = days - before(year) + 1,
      month = 1;
    while (day > daysIn(year, month)) {
      day -= daysIn(year, month);
      month++;
    }
    const hour = Math.floor(t / C.minutes) % C.hours,
      minute = t % C.minutes,
      weekday =
        ((((days - Math.floor(startMin / perDay) + start.weekday - 1) % C.week.length) +
          C.week.length) %
          C.week.length) +
        1;
    const d = { year, month, day, hour, minute, weekday, elapsed };
    for (let k in C.ids) s.p[C.ids[k]] = d[k];
    return d;
  }
  function dateString(s, format) {
    const { hour, minute, day, month, year, weekday } = Object.fromEntries(
      Object.entries(C.ids).map(([k, id]) => [k, s.p[id]]),
    );
    const pad = (n) => String(n).padStart(2, '0'),
      time = pad(hour) + ':' + pad(minute),
      date = pad(day) + '.' + pad(month) + '.' + year;
    return {
      time,
      date,
      full: date + ' · ' + time,
      week: C.week[weekday - 1],
      monthName: C.months[month - 1].name,
      period: [tr('Ночь'), tr('Утро'), tr('День'), tr('Вечер')][Math.floor((hour * 4) / C.hours)],
    }[format];
  }
  function clockOp(op, s, args) {
    const v = Object.fromEntries(Object.entries(op.values).map(([k, e]) => [k, expr(e, s, args)]));
    let t = s.p[C.ids.elapsed];
    if (op.unit === 'set') t = absolute(v) - startMin;
    else if (op.unit === 'next') {
      const target = absolute({ ...start, ...v }) % perDay;
      t += (target - ((startMin + t) % perDay) + perDay) % perDay || perDay;
    } else {
      if (!validInt(v.amount)) fail(tr('Укажите целое неотрицательное время'));
      t += v.amount * { day: perDay, hour: C.minutes, minute: 1 }[op.unit];
    }
    syncTime(s, t);
  }
  const stores = index(P.stores),
    characters = index(P.characters);
  const resolve = (id, args, s) => {
    if (id?.startsWith('@')) id = args?.get(id.slice(1));
    if (id?.startsWith('!')) id = s.active[id.slice(1)];
    return id;
  };
  const bagId = (s, k, args) => {
    const id = resolve(k || P.main, args, s);
    return stores.has(id) ? id : fail(tr('Не выбрано хранилище'));
  };
  function bag(s, k, args) {
    const id = bagId(s, k, args);
    return id === P.main ? s.i : s.bags[id];
  }
  function totals(s, k, args) {
    const b = bag(s, k, args);
    let count = 0,
      weight = 0,
      volume = 0;
    for (const [id, n] of Object.entries(b)) {
      if (!n) continue;
      let i = items.get(id);
      if (!i || !validInt(n)) fail(tr('Недопустимое количество предметов'));
      count += n;
      weight += i.weight * n;
      volume += i.volume * n;
    }
    return { count, weight: finite(weight), volume: finite(volume) };
  }
  const checking = new Set();
  function cap(s, id, key) {
    const e = stores.get(id)[key];
    if (!e) return Infinity;
    const flag = id + key;
    if (checking.has(flag)) fail(tr('Цикл вычисления вместимости'));
    checking.add(flag);
    try {
      return Math.max(0, finite(expr(e, s)));
    } finally {
      checking.delete(flag);
    }
  }
  function metric(s, id, key, args) {
    id = bagId(s, id, args);
    if (['count', 'weight', 'volume'].includes(key)) return totals(s, id)[key];
    const base = key.replace(/^(max|free)/, '').toLowerCase(),
      limit = cap(s, id, base);
    if (!Number.isFinite(limit)) return Number.MAX_SAFE_INTEGER;
    return key.startsWith('max') ? limit : Math.max(0, limit - totals(s, id)[base]);
  }
  function validateBags(s, touched) {
    for (const id of touched) {
      const t = totals(s, id);
      for (const [key, msg] of Object.entries({
        count: tr('Превышена вместимость'),
        weight: tr('Недостаточно свободного веса'),
        volume: tr('Недостаточно свободного объёма'),
      })) {
        if (t[key] > cap(s, id, key) + 1e-9) fail(stores.get(id).name + ' · ' + msg);
      }
    }
  }
  function shift(s, src, dst, id, n, touched) {
    if (!validInt(n) || !items.has(id)) fail(tr('Недопустимое количество'));
    const a = bag(s, src),
      b = bag(s, dst);
    if ((a[id] || 0) < n) fail(tr('Недостаточно товара'));
    a[id] -= n;
    b[id] = (b[id] || 0) + n;
    if (!validInt(b[id])) fail(tr('Слишком много предметов'));
    touched.add(src);
    touched.add(dst);
  }
  const paySources = (s, b, buy) => [
    ...new Set((buy ? b.playerPay : b.vendorPay).map((k) => bagId(s, k))),
  ];
  function priceTotal(amount, qty, rate) {
    return Math.ceil(amount * qty * rate - 1e-9);
  }
  function deal(state, b, buy, id, qty, money) {
    const s = JSON.parse(JSON.stringify(state));
    if (!(buy ? b.buy : b.sell)) fail(tr('Операция запрещена'));
    const a = bagId(s, b.player),
      v = bagId(s, b.vendor),
      item = items.get(id);
    if (a === v) fail(tr('Выберите разные хранилища'));
    if (!validInt(qty, 1)) fail(tr('Количество должно быть целым и положительным'));
    if ((bag(s, buy ? v : a)[id] || 0) < qty) fail(tr('Недостаточно товара'));
    const touched = new Set();
    let total = 0;
    if (!b.free) {
      const price = item.prices.find((p) => p.id === money);
      if (
        !price ||
        !items.get(money)?.currency ||
        (b.currencies.length && !b.currencies.includes(money))
      )
        fail(tr('Нет цены в доступной валюте'));
      total = priceTotal(price.amount, qty, buy ? b.buyRate : b.sellRate);
      if (!validInt(total)) fail(tr('Проверьте цену'));
      let left = total;
      const dest = bagId(s, buy ? b.vendorTill : b.playerTill);
      for (const from of paySources(s, b, buy)) {
        if (!left) break;
        if (from === dest) fail(tr('Касса получателя совпадает с источником оплаты'));
        const n = Math.min(left, bag(s, from)[money] || 0);
        if (n) shift(s, from, dest, money, n, touched);
        left -= n;
      }
      if (left) fail(tr('Недостаточно валюты · не хватает ') + left);
    }
    shift(s, buy ? v : a, buy ? a : v, id, qty, touched);
    clamp(s);
    validateBags(s, touched);
    Object.assign(state, s);
    return total;
  }
  function statId(s, k, name, args, type = 'number') {
    const c = characters.get(resolve(k, args, s));
    if (!c) fail(tr('Не найден персонаж'));
    const id =
      type === 'number' && name === ':level'
        ? c.level
        : type === 'number' && name === ':points'
          ? c.points
          : type === 'number' && name === ':portrait' && c.portraitParam
            ? c.portraitParam
            : c.stats.find((r) => params.get(r.id)?.name === name)?.id;
    if (!params.has(id)) fail(c.name + tr(' · нет характеристики ') + name);
    if (params.get(id).type !== type)
      fail(c.name + ' · ' + tr('Неверный тип характеристики') + ' · ' + name);
    return id;
  }
  function raise(s, c, r) {
    if (!r.up || !r.visible || !c.stats.includes(r)) fail(tr('Повышение недоступно'));
    const price = expr(r.cost, s),
      p = params.get(r.id);
    if (!validInt(price, 0)) fail(tr('Стоимость должна быть целой и неотрицательной'));
    if (s.p[c.points] < price) fail(tr('Недостаточно очков'));
    const next = s.p[r.id] + 1;
    if (p.max && next > expr(p.max, s)) fail(tr('Достигнут максимум'));
    const left = s.p[c.points] - price;
    s.p[c.points] = left;
    s.p[r.id] = next;
    clamp(s);
    if (s.p[c.points] !== left) fail(tr('Граница очков не позволяет списать стоимость'));
    if (s.p[r.id] !== next) fail(tr('Достигнут максимум'));
  }
  function roll(scene, s) {
    function walk(blocks) {
      for (const b of blocks) {
        if (b.kind === 'sample' && (b.reroll || !s.rolls[b.key])) {
          let pool = b.blocks.map((x, i) => ({ i, w: x.weight ?? 1 })).filter((x) => x.w > 0);
          let chosen = [];
          while (pool.length && chosen.length < b.count) {
            let roll = random() * pool.reduce((n, x) => n + x.w, 0);
            let j = pool.findIndex((x) => (roll -= x.w) < 0);
            chosen.push(pool.splice(j, 1)[0].i);
          }
          s.rolls[b.key] = b.ordered ? chosen.sort((a, b) => a - b) : chosen;
        }
        if (b.blocks) walk(b.blocks);
      }
    }
    walk(scene.blocks);
  }
  // Expression calls share the enclosing operation budget. Only locals can be written by a function.
  let frame = null;
  function bounded(fn) {
    if (frame) return fn();
    frame = { remaining: 10000, stack: new Set() };
    try {
      return fn();
    } finally {
      frame = null;
    }
  }
  function tick() {
    if (--frame.remaining < 0) fail(tr('Слишком много операций за ход'));
  }
  function execute(call, s, parent, pure = false) {
    tick();
    const { a, args } = bindCall(call, s, parent);
    if (pure && !a.returns) fail(tr('Ожидалась функция с результатом'));
    if (frame.stack.has(a.id) || frame.stack.size >= 64) fail(tr('Прерван повторный вызов действия'));
    frame.stack.add(a.id);
    try {
      if (!test(a.when, s, args)) {
        if (call.required || pure) fail(tr('Условия действия не выполнены') + ' · ' + a.name);
        return;
      }
      function ops(list) {
        for (const op of list) {
          tick();
          switch (op.kind) {
            case 'if': {
              const ret = ops(test(op.when, s, args) ? op.yes : op.no);
              if (ret) return ret;
              break;
            }
            case 'repeat': {
              const n = expr(op.count, s, args);
              if (!validInt(n, 0, 1000)) fail(tr('Повторения · целое число от 0 до 1000'));
              for (let i = 0; i < n; i++) {
                tick();
                const ret = ops(op.ops);
                if (ret) return ret;
              }
              break;
            }
            case 'return':
              return { value: expr(op.value, s, args) };
            case 'local': {
              const x = a.locals.find((x) => x.id === op.id);
              const v = expr(
                op.mode === 'set'
                  ? op.value
                  : { kind: 'calc', op: op.mode, a: { kind: 'arg', id: op.id }, b: op.value },
                s,
                args,
              );
              if (typeof v !== x.type) fail(tr('Несовместимые типы'));
              args.set(x.id, v);
              break;
            }
            case 'call':
              execute(op, s, args, !!a.returns);
              break;
            default: {
              if (a.returns) fail(tr('Функция не может менять состояние игры'));
              switch (op.kind) {
                case 'say':
                  s.log.push(fmt(op.text, s, args));
                  break;
                case 'clock':
                  clockOp(op, s, args);
                  clamp(s);
                  break;
                case 'navigate':
                  frame.destination ??= op;
                  break;
                case 'portrait': {
                  const id = resolve(op.target, args, s);
                  if (!characters.has(id)) fail(tr('Выберите персонажа'));
                  s.portraits ??= {};
                  if (op.image) s.portraits[id] = op.image;
                  else delete s.portraits[id];
                  break;
                }
                case 'active':
                  s.active[resolve(op.target, args, s)] = bagId(s, op.store, args);
                  break;
                case 'move': {
                  const touched = new Set(),
                    n = expr(op.value, s, args);
                  if (!validInt(n, 1)) fail(tr('Нужно целое положительное количество'));
                  shift(
                    s,
                    bagId(s, op.store, args),
                    bagId(s, op.dest, args),
                    resolve(op.id, args, s),
                    n,
                    touched,
                  );
                  clamp(s);
                  validateBags(s, touched);
                  break;
                }
                case 'item': {
                  const id = resolve(op.id, args, s),
                    store = bagId(s, op.store, args),
                    b = bag(s, store);
                  const n = Math.trunc(finite(expr(op.value, s, args)));
                  let x = op.mode === 'set' ? n : (b[id] || 0) + (op.mode === 'add' ? n : -n);
                  if (!items.has(id) || !Number.isSafeInteger(x)) fail(tr('Недопустимое количество'));
                  b[id] = Math.max(x, 0);
                  clamp(s);
                  validateBags(s, [store]);
                  break;
                }
                case 'stat':
                case 'param': {
                  const id =
                      op.kind === 'stat' ? statId(s, op.target, op.stat, args, op.statType) : op.id,
                    p = params.get(id);
                  if (p.system) fail(tr('Системный параметр доступен только для чтения'));
                  if (op.kind === 'stat' && p.type === 'string') {
                    const part = op.mode === 'clear' ? '' : expr(op.value, s, args);
                    if (typeof part !== 'string') fail(tr('Несовместимые типы'));
                    const before = s.p[id];
                    if (
                      ['append', 'prepend'].includes(op.mode) &&
                      before.length + part.length > 1000000
                    )
                      fail(tr('Слишком длинная текстовая характеристика'));
                    s.p[id] =
                      op.mode === 'append'
                        ? before + part
                        : op.mode === 'prepend'
                          ? part + before
                          : part;
                    clamp(s);
                    break;
                  }
                  const v = expr(
                    op.mode === 'set'
                      ? op.value
                      : { kind: 'calc', op: op.mode, a: { kind: 'ref', id }, b: op.value },
                    s,
                    args,
                  );
                  if (typeof v !== p.type) fail(tr('Несовместимые типы'));
                  s.p[id] = v;
                  clamp(s);
                  break;
                }
                default:
                  fail(tr('Неизвестная операция'));
              }
            }
          }
        }
      }
      const ret = ops(a.ops);
      if (a.returns && typeof ret?.value !== a.returns)
        fail(a.name + tr(' · нет результата нужного типа'));
      return ret?.value;
    } finally {
      frame.stack.delete(a.id);
    }
  }

  const fieldsByKey = new Map();
  function register(list) {
    for (const b of list) {
      if (b.kind === 'input') fieldsByKey.set(b.key, b);
      if (b.blocks) register(b.blocks);
    }
  }
  for (const scene of P.scenes) register(scene.blocks);
  function expr(e, s, args) {
    if (e.kind === 'arg') {
      if (!args?.has(e.id)) fail(tr('Не найден аргумент действия'));
      return args.get(e.id);
    }
    if (e.kind === 'scene') return scenes.get(e.id)?.name ?? fail(tr('Нет сцены'));
    if (e.kind === 'val') return e.v;
    if (e.kind === 'ref') return params.has(e.id) ? s.p[e.id] : fail(tr('Нет параметра'));

    if (e.kind === 'field') {
      const b = fieldsByKey.get(e.id);
      if (!b) fail(tr('Поле не найдено'));
      return s.fields[e.id] ?? (b.save === false ? b.initial : s.p[b.id]);
    }
    if (e.kind === 'fn') return bounded(() => execute(e, s, args, true));
    if (e.kind === 'hash') return sha256(expr(e.value, s, args));
    if (e.kind === 'date') return dateString(s, e.format);
    if (e.kind === 'stat') return s.p[statId(s, e.target, e.stat, args, e.statType)];
    if (e.kind === 'isActive') return s.active[resolve(e.target, args, s)] === bagId(s, e.store, args);
    if (e.kind === 'metric') return metric(s, e.store, e.metric, args);
    if (e.kind === 'qty') return bag(s, e.store, args)[resolve(e.id, args, s)] || 0;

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
    if (
      key &&
      key !== 'clock' &&
      ['eq', 'ne'].includes(g.op) &&
      !g.trim &&
      g.sensitive !== false &&
      g.right?.kind === 'scene'
    ) {
      const id = key === 'current' ? s.scene : key === 'subscene' ? s.previousSubscene : s.previous;
      return g.op === 'eq' ? id === g.right.id : id !== g.right.id;
    }
    let a = expr(g.left, s, args);
    if (g.op === 'has') return a > 0;
    let b = expr(g.right, s, args);
    if (typeof a === 'string' && typeof b === 'string') {
      if (g.trim) {
        a = a.trim();
        b = b.trim();
      }
      if (g.sensitive === false) {
        a = a.toLowerCase();
        b = b.toLowerCase();
      }
      if (g.op === 'hash' || g.op === 'notHash')
        return (sha256(a) === b.toLowerCase()) === (g.op === 'hash');
      if (g.op === 'contains' || g.op === 'excludes') return a.includes(b) === (g.op === 'contains');
    }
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
    function deps(e) {
      if (!e || typeof e !== 'object') return;
      if (e.kind === 'ref') {
        const linked = params.get(e.id);
        if (!linked || linked.type === 'number') visit(linked);
      } else if (
        e.kind === 'stat' &&
        (e.statType ?? 'number') === 'number' &&
        characters.has(e.target)
      ) {
        visit(params.get(statId(null, e.target, e.stat)));
      } else Object.values(e).forEach(deps);
    }
    deps(p.min);
    deps(p.max);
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
      const list = { character: characters, item: items, store: stores }[input.type];
      if (list ? !list.has(resolve(v, parent, s)) : typeof v !== input.type)
        fail(tr('Несовместимые типы'));
      if (input.type === 'number') finite(v);
      args.set(input.id, list ? resolve(v, parent, s) : v);
    }
    for (const l of a.locals || []) args.set(l.id, l.initial);
    return { a, args };
  }
  // Freeze rolled argument values for buttons that check the action before use.
  function prepare(call, s) {
    const { a, args } = bindCall(call, s);
    return {
      ok: test(a.when, s, args),
      call: {
        id: a.id,
        args: Object.fromEntries([...args].map(([id, v]) => [id, { kind: 'val', v }])),
      },
    };
  }
  function applyFields(s, fields) {
    const seen = new Set();
    for (const f of fields) if (f.key) s.fields[f.key] = f.value;
    fields = fields.filter((f) => f.save !== false);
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
  const triggers = P.actions
    .filter((a) => a.trigger)
    .sort((a, b) => (b.priority || 0) - (a.priority || 0));
  function discard(s, store, id, amount) {
    const item = items.get(id),
      stock = bag(s, store);
    if (!item || item.discardable === false) fail(tr('Операция запрещена'));
    if (!validInt(amount, 1) || amount > (stock[id] || 0)) fail(tr('Проверьте количество'));
    stock[id] -= amount;
    clamp(s);
  }
  function turn(prev, calls, to = '', score = null, resume = false, sourceWindow = '', fields = []) {
    return route(
      prev,
      [],
      calls,
      to,
      resume ? 'resume' : 'story',
      score,
      fields,
      null,
      null,
      sourceWindow,
    ).next;
  }
  function startGame() {
    let s = {
      p: Object.fromEntries(P.params.map((p) => [p.id, p.initial])),
      i: { ...stores.get(P.main).stock },
      bags: Object.fromEntries(
        P.stores.filter((b) => b.id !== P.main).map((b) => [b.id, { ...b.stock }]),
      ),
      active: Object.fromEntries(P.characters.map((c) => [c.id, c.active || P.main])),
      portraits: {},
      fields: {},
      rolls: {},
      log: [],
    };
    syncTime(s, 0);
    clamp(s);
    validateBags(s, stores.keys());
    return route(s, [], [], P.start);
  }
  function initial() {
    return startGame().next;
  }
  // One player gesture, including widget changes, hooks and triggers, commits as a unit.
  // Modal windows are view state. Replaying a SugarCube moment never dispatches triggers.
  function route(
    prev,
    windows,
    calls,
    to = '',
    mode = 'story',
    score = null,
    fields = [],
    update = null,
    trade = null,
    sourceWindow = '',
  ) {
    const next = JSON.parse(JSON.stringify(prev)),
      ids = windows.slice();
    let moved = false,
      local = false,
      retained = ids.length,
      hops = 0;
    next.log = [];
    const run = (list) => list.forEach((c) => execute(c, next));
    function pop() {
      const id = ids.pop();
      retained = Math.min(retained, ids.length);
      if (id === '@trade') run(trade?.exit || []);
      else if (id && id !== '@inventory') run(scenes.get(id).exit);
    }
    function transition(target, kind, automatic) {
      if (++hops > 64) fail(tr('Слишком много переходов за ход'));
      if (kind === 'inventory' || kind === 'trade') {
        ids.push('@' + kind);
        return;
      }
      if (kind === 'close') return pop();
      if (kind === 'closeAll') {
        while (ids.length) pop();
        return;
      }
      if (!target) return;
      const dest = scenes.get(target);
      if (!dest) fail(tr('Нет сцены'));
      if (automatic && (next.scene === target || ids.includes(target))) return;
      if (kind === 'modal') {
        ids.push(target);
        run(dest.enter);
        roll(dest, next);
        return;
      }
      const top = ids.at(-1) || sourceWindow;
      while (ids.length) pop();
      next.previousSubscene = scenes.has(top) ? top : '';
      if (subscene) next.p[subscene.id] = scenes.get(next.previousSubscene)?.name || '';
      if (next.scene) {
        const old = scenes.get(next.scene);
        next.previous = next.scene;
        if (previous) next.p[previous.id] = old.name;
        run(old.exit || []);
      }
      if (kind === 'page') next.origin = next.origin || next.scene;
      else delete next.origin;
      moved = true;
      next.scene = target;
      if (current) next.p[current.id] = dest.name;
      if (kind !== 'resume') {
        run(dest.enter);
        roll(dest, next);
      }
    }
    // The first requested destination wins over a button's fallback. Hooks can redirect.
    function dispatch(target, kind, automatic = false) {
      do {
        if (frame.destination) ({ to: target, mode: kind } = frame.destination);
        frame.destination = null;
        transition(target, kind, automatic);
      } while (frame.destination);
    }
    bounded(() => {
      applyFields(next, fields);
      if (score) {
        if (params.get(score.id)?.type !== 'number') fail(tr('Нужен числовой параметр'));
        next.p[score.id] = finite(score.value);
        clamp(next);
      }
      update?.(next);
      run(calls);
      dispatch(to, mode);
      if (fields.length) clamp(next);
      const uiOnly =
        !moved &&
        !update &&
        !calls.length &&
        !fields.length &&
        !score &&
        (['inventory', 'trade'].includes(mode) ||
          (mode === 'close' && windows.at(-1)?.startsWith('@') && !trade?.exit?.length));
      // A trigger opening a dialog must not erase the underlying story turn.
      local = !!(windows.length || ids.length);
      if (uiOnly) return;
      // Level-triggered, once per turn in stable priority order. A redirect ends this pass.
      for (const a of triggers) {
        execute(a.id, next);
        if (frame.destination) {
          const target = frame.destination.to;
          if (target === next.scene || ids.includes(target)) {
            frame.destination = null;
            continue;
          }
          dispatch('', 'stay', true);
          break;
        }
      }
    });
    return { next, ids, retained, local: !moved && local };
  }
  return {
    startGame,
    discard,
    initial,
    turn,
    route,
    fmt,
    test,
    expr,
    prepare,
    bag,
    bagId,
    cap,
    totals,
    priceTotal,
    deal,
    paySources,
    raise,
  };
}
