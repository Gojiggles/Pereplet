const entities = { character: 'characters', item: 'items', store: 'stores' };
const extraTypes = {
  get character() {
    return tr('Персонаж');
  },
  get item() {
    return tr('Предмет');
  },
  get store() {
    return tr('Хранилище');
  },
};
const flatBlocks = (s) => (s.blocks || []).flatMap((b) => [b, ...(b.blocks ? flatBlocks(b) : [])]);
const buttonsOf = (s) => flatBlocks(s).filter((b) => b.kind === 'button');
const fieldList = (p) => p.scenes.flatMap((s) => flatBlocks(s).filter((b) => b.kind === 'input'));
const timeNames = {
  get year() {
    return tr('Год');
  },
  get month() {
    return tr('Месяц');
  },
  get day() {
    return tr('День');
  },
  get hour() {
    return tr('Час');
  },
  get minute() {
    return tr('Минута');
  },
  get weekday() {
    return tr('День недели');
  },
  get elapsed() {
    return tr('Прошло минут');
  },
};
const timeFormats = {
  get date() {
    return tr('Дата');
  },
  get time() {
    return tr('Время');
  },
  get week() {
    return tr('Название дня недели');
  },
  get period() {
    return tr('Время суток');
  },
  get full() {
    return tr('Дата и время');
  },
  get monthName() {
    return tr('Название месяца');
  },
};
const metrics = {
  get count() {
    return tr('Единиц');
  },
  get weight() {
    return tr('Вес');
  },
  get volume() {
    return tr('Объём');
  },
  get maxCount() {
    return tr('Лимит единиц');
  },
  get maxWeight() {
    return tr('Лимит веса');
  },
  get maxVolume() {
    return tr('Лимит объёма');
  },
  get freeCount() {
    return tr('Свободно единиц');
  },
  get freeWeight() {
    return tr('Свободный вес');
  },
  get freeVolume() {
    return tr('Свободный объём');
  },
};
const limits = {
  get count() {
    return tr('Единицы');
  },
  get weight() {
    return tr('Вес');
  },
  get volume() {
    return tr('Объём');
  },
};
Object.assign(make, {
  stores: () => ({
    id: uid('bag'),
    cat: '',
    name: tr('Новое хранилище'),
    desc: '',
    owner: '',
    stock: {},
    count: null,
    weight: null,
    volume: null,
  }),
  characters: () => ({
    id: uid('hero'),
    cat: '',
    name: tr('Новый персонаж'),
    desc: '',
    image: '',
    role: 'npc',
    active: '',
    stats: [],
    showDesc: true,
    showImage: true,
    showLevel: true,
    showPoints: true,
  }),
});
function installClock(p) {
  const occupied = new Set(
    [...p.params, ...p.items, ...p.scenes, ...p.actions, ...p.stores].map((o) => o.id),
  );
  const free = (k) => (occupied.has(k) ? uid('sys') : k);
  p.calendar = {
    minutes: 60,
    hours: 24,
    leap: true,
    week: tr('Понедельник Вторник Среда Четверг Пятница Суббота Воскресенье').split(' '),
    months: tr('Январь Февраль Март Апрель Май Июнь Июль Август Сентябрь Октябрь Ноябрь Декабрь')
      .split(' ')
      .map((name, i) => ({ name, days: [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][i] })),
    start: { year: 1, month: 1, day: 1, hour: 8, minute: 0, weekday: 1 },
    ids: {},
  };
  for (const [key, name] of Object.entries(timeNames)) {
    const id = (p.calendar.ids[key] = free('clock_' + key));
    p.params.push({
      ...make.params(),
      id,
      name,
      cat: tr('Время'),
      system: 'clock',
      desc: tr('Вычисляется из прошедших минут и календаря проекта.'),
    });
  }
  function add(id, name, inputs, op, returns = '') {
    p.actions.push({
      ...make.actions(),
      id: free('std_' + id),
      name,
      cat: tr('Время'),
      returns,
      inputs: inputs.map((k) => ({
        id: k,
        name: timeNames[k] || tr('Количество'),
        type: 'number',
        initial: k === 'amount' ? 1 : p.calendar.start[k],
      })),
      ops: [op],
    });
  }
  for (const [unit, name] of Object.entries({
    minute: tr('Пропустить минуты'),
    hour: tr('Пропустить часы'),
    day: tr('Пропустить дни'),
    next: tr('Перейти ко времени суток'),
    set: tr('Установить дату и время'),
  })) {
    const keys =
      unit === 'set'
        ? ['year', 'month', 'day', 'hour', 'minute']
        : unit === 'next'
          ? ['hour', 'minute']
          : ['amount'];
    add(unit, name, keys, {
      kind: 'clock',
      unit,
      values: Object.fromEntries(keys.map((k) => [k, { kind: 'arg', id: k }])),
    });
  }
  for (const [format, name] of Object.entries(timeFormats))
    add(
      format,
      tr('Получить · ') + name,
      [],
      { kind: 'return', value: { kind: 'date', format } },
      'string',
    );
  add(
    'elapsed',
    tr('Получить · Прошло минут'),
    [],
    { kind: 'return', value: ref(p.calendar.ids.elapsed) },
    'number',
  );
  p.actions.push({
    ...make.actions(),
    id: free('std_sha256'),
    name: 'SHA-256',
    cat: tr('Текст'),
    returns: 'string',
    inputs: [{ id: 'text', type: 'string', name: tr('Текст'), initial: '' }],
    ops: [{ kind: 'return', value: { kind: 'hash', value: { kind: 'arg', id: 'text' } } }],
  });
}
function migrate20(p) {
  if (p.version !== 7) return p;
  p.characters = [];
  const main = make.stores();
  main.name = tr('Основное');
  if (![...p.scenes, ...p.actions, ...p.params, ...p.items].some((x) => x.id === 'mainStore'))
    main.id = 'mainStore';
  p.main = main.id;
  p.stores = [main];
  for (const i of p.items) {
    main.stock[i.id] = i.qty;
    delete i.qty;
    Object.assign(i, { weight: 0, volume: 0, currency: false, prices: [] });
  }
  let serial = 0;
  for (const s of p.scenes) {
    for (const b of s.blocks)
      if (b.kind === 'input') {
        b.key = 'field_' + ++serial;
        b.save = true;
        b.confirm = [];
      }
    for (const g of [{ id: '' }, ...s.groups]) {
      const blocks = s.choices
        .filter((c) => c.group === g.id)
        .map((c) => ({ ...c, kind: 'button', when: c.visible }));
      for (const b of blocks) {
        delete b.visible;
        delete b.group;
      }
      if (!g.id && s.columns === 1) s.blocks.push(...blocks);
      else if (blocks.length || g.id)
        s.blocks.push({
          kind: 'grid',
          name: g.name || '',
          columns: g.columns || s.columns,
          style: g.style || '',
          when: g.when || group(),
          blocks,
        });
    }
    delete s.choices;
    delete s.groups;
    delete s.columns;
  }
  installClock(p);
  p.version = 8;
  return p;
}
function duplicateBlocks(o) {
  const map = new Map();
  for (const b of [o, ...flatBlocks(o)])
    if (b.key) {
      const key = uid('k');
      map.set(b.key, key);
      b.key = key;
    }
  function scan(v) {
    if (!v || typeof v !== 'object') return;
    if (v.kind === 'field' && map.has(v.id)) v.id = map.get(v.id);
    Object.values(v).forEach(scan);
  }
  scan(o);
  return o;
}
function statParam(c, name, initial) {
  const p = {
    ...make.params(),
    name,
    cat: 'Персонажи/' + c.name,
    type: typeof initial,
    initial,
    min: typeof initial === 'number' ? val(0) : null,
  };
  P.params.unshift(p);
  return p.id;
}
function setupCharacter(c, template) {
  if (!template) {
    c.level = statParam(c, tr('Уровень'), 1);
    c.points = statParam(c, tr('Свободные очки'), 0);
    return;
  }
  const map = new Map();
  for (const id of [template.level, template.points, ...template.stats.map((r) => r.id)]) {
    const old = by(P.params, id);
    if (!old || map.has(id)) continue;
    const p = { ...clone(old), id: uid('p'), cat: 'Персонажи/' + c.name };
    map.set(id, p.id);
    P.params.unshift(p);
  }

  // Walk expressions, not arbitrary strings. Literal text can legally equal an object ID.
  function remap(e) {
    if (!e || typeof e !== 'object') return;
    if (e.kind === 'ref' && map.has(e.id)) e.id = map.get(e.id);
    if (e.kind === 'stat' && e.target === template.id) e.target = c.id;
    if (['qty', 'metric'].includes(e.kind) && e.store === '!' + template.id) e.store = '!' + c.id;
    if (e.kind === 'fn') {
      const fn = by(P.actions, e.id);
      for (const input of fn?.inputs || []) {
        if (!['character', 'store'].includes(input.type)) continue;
        const given = e.args?.[input.id];
        const prefix = input.type === 'store' ? '!' : '';
        const prev = given === undefined ? input.initial : given.kind === 'val' ? given.v : null;
        // Materialise inherited defaults on this call only, leaving the shared function intact.
        if (prev === prefix + template.id) (e.args ??= {})[input.id] = val(prefix + c.id);
      }
      for (const arg of Object.values(e.args || {})) remap(arg);
      return;
    }
    for (const key of ['a', 'b', 'value']) remap(e[key]);
  }
  for (const id of map.values()) {
    const p = by(P.params, id);
    remap(p.min);
    remap(p.max);
  }
  Object.assign(c, {
    role: 'npc',
    level: map.get(template.level),
    points: map.get(template.points),
    stats: clone(template.stats),
    image: template.image,
    desc: template.desc,
    showDesc: template.showDesc,
    showImage: template.showImage,
    showLevel: template.showLevel,
    showPoints: template.showPoints,
  });
  for (const r of c.stats) {
    r.id = map.get(r.id) ?? r.id;
    remap(r.cost);
  }
}
