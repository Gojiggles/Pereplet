// Fatal format errors reject imports. Broken references remain editable.
function check(P) {
  const out = [],
    ids = new Set(),
    edges = new Map(),
    links = new Map(),
    roots = new Set([P.start]),
    uses = new Map();
  const must = (v, m = tr('Повреждена структура проекта')) => {
    if (!v) throw Error(m);
  };
  const str = (...a) => must(a.every((x) => typeof x === 'string'));
  const color = (x) => must(/^#[a-f0-9]{6}$/i.test(x));
  const num = (x) => must(Number.isFinite(x));
  const one = (x, a) => must(a.includes(x));
  must(P.version === 8, tr('Нужен проект «Переплёт» 1.0–2.1.4'));
  one(P.language, ['ru', 'en']);
  str(P.title, P.ifid, P.start);
  must(/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(P.ifid));
  let { bg, fg, btn, size } = P.theme;
  [bg, fg, btn].forEach(color);
  num(size);
  let area = 'settings',
    obj = P;
  const issue = (msg, warn = false) =>
    out.push({ area, id: obj.id, msg, name: obj.name || P.title, warn });
  if (!P.title.trim() || /[\r\n]/.test(P.title)) issue(tr('Укажите название игры в одну строку'));
  if (size < 12 || size > 44) issue(tr('Размер текста от 12 до 44'));
  const maps = {};
  for (let k of ['params', 'actions', 'items', 'scenes', 'characters', 'stores']) {
    must(Array.isArray(P[k]));
    maps[k] = new Map();
    for (let o of P[k]) {
      str(o.name, o.id);
      must(
        /^[A-Za-z][A-Za-z0-9_-]{0,79}$/.test(o.id) && !(o.id in Object.prototype) && !ids.has(o.id),
        tr('Некорректный или повторный ID'),
      );
      ids.add(o.id);
      maps[k].set(o.id, o);
    }
  }
  function find(k, id) {
    str(id);
    if (!maps[k].has(id))
      issue(
        tr('Не выбран или удалён объект «') +
          {
            characters: tr('Персонаж'),
            stores: tr('Хранилище'),
            params: tr('Параметр'),
            actions: tr('Действие'),
            items: tr('Предмет'),
            scenes: tr('Сцена'),
          }[k] +
          '» ' +
          id,
      );
    else {
      if (!uses.has(id)) uses.set(id, new Set());
      uses.get(id).add(obj);
    }
    return maps[k].get(id);
  }
  for (const tag of ['current', 'previous', 'subscene']) {
    const list = P.params.filter((x) => x.system === tag);
    must(
      list.length === 1 && list[0].type === 'string' && list[0].initial === '',
      tr('Неверные системные параметры'),
    );
  }
  must(Array.isArray(P.styles) && Array.isArray(P.rightbar) && typeof P.theme.rightOpen === 'boolean');
  const styleIds = new Set();
  function unique(set, id) {
    str(id);
    must(/^[A-Za-z][A-Za-z0-9_-]{0,79}$/.test(id) && !set.has(id));
    set.add(id);
  }
  function range(v, min, max, title) {
    num(v);
    if (!Number.isInteger(v) || v < min || v > max)
      issue(title + tr(' · от ') + min + tr(' до ') + max);
  }
  for (const a of P.styles) {
    unique(styleIds, a.id);
    str(a.name);
    if (!a.name.trim()) issue(tr('Укажите название стиля'));
    [a.bg, a.fg, a.outline, a.shade].forEach(color);
    one(a.shape, ['square', 'round', 'pill', 'soft']);
    range(a.border, 0, 10, tr('Толщина контура'));
    range(a.shadow, 0, 40, tr('Размер тени'));
  }
  function style(id = '') {
    str(id);
    if (id && !styleIds.has(id)) issue(tr('Не найден стиль кнопки'));
  }
  style(P.defaultStyle);
  range(P.theme.shade, 0, 100, tr('Затемнение фона'));
  function appearanceCheck(b) {
    const param = find('params', b.id);
    one(b.view, ['value', 'bar', 'points']);
    color(b.color);
    str(b.symbol);
    num(b.step);
    if (b.view !== 'value' && param && param.type !== 'number')
      issue(tr('Для «') + param.name + tr('» выберите показ значения'));
    if (b.view === 'points' && (!b.symbol.trim() || b.symbol.length > 32 || b.step <= 0))
      issue(tr('Для пунктов задайте символ до 32 знаков и шаг больше нуля'));
  }
  const rollKeys = new Set();
  for (const scene of P.scenes)
    for (const b of flatBlocks(scene)) if (b.kind === 'sample') unique(rollKeys, b.key);
  const fieldKeys = new Set(),
    fields = new Map();
  for (const b of fieldList(P)) {
    unique(fieldKeys, b.key);
    fields.set(b.key, b);
  }
  function target(type, key) {
    if (!key && type === 'store') key = P.main;
    if (key?.startsWith('@')) {
      if (argument(key.slice(1))?.type !== type) issue(tr('Проверьте тип аргумента'));
      return;
    }
    if (type === 'store' && key?.startsWith('!')) return find('characters', key.slice(1));
    return find(entities[type], key || '');
  }
  function checkStat(e) {
    const t = e.statType ?? 'number';
    one(t, Object.keys(types));
    if (!e.stat) issue(tr('Выберите характеристику'));
    else if (t === 'number' && [':level', ':points'].includes(e.stat)) return t;
    else if (
      t === 'number' &&
      e.stat === ':portrait' &&
      P.characters.some((c) => (c.id === e.target || e.target?.startsWith('@')) && c.portraitParam)
    )
      return t;
    else {
      const matches = P.characters
        .filter((c) => e.target?.startsWith('@') || c.id === e.target)
        .flatMap((c) => c.stats.map((r) => maps.params.get(r.id)))
        .filter((p) => p?.name === e.stat);
      if (!matches.length) issue(tr('Не найдена характеристика «') + e.stat + '»');
      else if (!matches.some((p) => p.type === t))
        issue(tr('Неверный тип характеристики') + ' · ' + e.stat);
    }
    return t;
  }
  function argument(id) {
    str(id);
    const input = area === 'actions' && [...obj.inputs, ...(obj.locals || [])].find((x) => x.id === id);
    if (!input) issue(tr('Не найден аргумент действия') + ' · ' + id);
    return input;
  }
  function invocation(call) {
    const a = find('actions', typeof call === 'string' ? call : call.id);
    if (a) {
      if (area === 'scenes' || area === 'actions') links.get(obj.id).push(a.id);
      else if (area === 'items' || area === 'settings') roots.add(a.id);
    }
    for (const input of a?.inputs || [])
      if (entities[input.type] && !input.initial && !call.args?.[input.id])
        issue(tr('Выберите объект для аргумента «') + input.name + '»');
    if (typeof call === 'string') return;
    if (call.required != null) must(typeof call.required === 'boolean');
    if (call.args === undefined) return;
    must(call.args && typeof call.args === 'object' && !Array.isArray(call.args));
    for (const [id, e] of Object.entries(call.args)) {
      const def = a?.inputs?.find((x) => x.id === id);
      if (a && !def) issue(tr('Лишний аргумент вызова') + ' · ' + a.name);
      value(e, def?.type);
    }
  }
  for (const a of P.actions) {
    const seen = new Set();
    must(Array.isArray(a.inputs ?? []));
    for (const x of [...a.inputs, ...(a.locals || [])]) {
      unique(seen, x.id);
      must(!(x.id in Object.prototype));
      str(x.name);
      one(x.type, [...Object.keys(types), ...Object.keys(entities)]);
      must(typeof x.initial === (entities[x.type] ? 'string' : x.type));
      if (x.type === 'number') num(x.initial);
    }
  }
  function text(t) {
    str(t);
    for (let [, id] of t.matchAll(token))
      if (id.startsWith('@')) argument(id.slice(1));
      else find('params', id);
  }
  function value(e, type, depth = 0) {
    must(depth < 80, tr('Слишком глубокое выражение'));
    let actual = 'number';
    switch (e.kind) {
      case 'field': {
        const b = fields.get(e.id);
        if (!b) issue(tr('Не найдено поле ввода'));
        else actual = b.save === false ? b.type : maps.params.get(b.id)?.type;
        break;
      }
      case 'stat':
        target('character', e.target);
        actual = checkStat(e);
        break;
      case 'isActive':
        actual = 'boolean';
        target('character', e.target);
        target('store', e.store);
        break;
      case 'metric':
        target('store', e.store);
        one(e.metric, Object.keys(metrics));
        break;
      case 'date':
        one(e.format, Object.keys(timeFormats));
        actual = 'string';
        break;
      case 'hash':
        value(e.value, 'string');
        actual = 'string';
        break;
      case 'fn': {
        invocation(e);
        actual = maps.actions.get(e.id)?.returns;
        if (!actual) issue(tr('Выберите функцию с результатом'));
        if (area === 'actions') edges.get(obj.id)?.push(e.id);
        break;
      }
      case 'scene':
        find('scenes', e.id);
        actual = 'string';
        break;
      case 'val':
        if (entities[type]) {
          target(type, e.v);
          actual = type;
          break;
        }
        actual = typeof e.v;
        one(actual, Object.keys(types));
        if (actual === 'number') num(e.v);
        break;
      case 'arg':
        actual = argument(e.id)?.type;
        break;
      case 'ref':
        actual = find('params', e.id)?.type;
        break;
      case 'qty':
        target('item', e.id);
        target('store', e.store);
        break;
      case 'calc':
      case 'random':
        if (e.kind === 'calc') {
          one(e.op, Object.keys(math));
          if (e.op === 'div' && e.b.kind === 'val' && e.b.v === 0) issue(tr('Деление на ноль'));
        }
        value(e.a, 'number', depth + 1);
        value(e.b, 'number', depth + 1);
        break;
      default:
        must(false);
    }
    if (type && actual && type !== actual) issue(tr('Несовместимые типы значений'));
    return actual;
  }
  function cond(g, d = 0) {
    must(d < 80);
    if (g.kind === 'group') {
      one(g.mode, ['all', 'any']);
      must(typeof g.not === 'boolean' && Array.isArray(g.children));
      g.children.forEach((x) => cond(x, d + 1));
    } else {
      must(d > 0 && g.kind === 'rule');

      let t = value(g.left);
      one(g.op, [...Object.keys(compare), 'has', 'hash', 'notHash', 'contains', 'excludes']);
      if (g.op === 'has') must(g.left.kind === 'qty');
      else {
        if (
          ['hash', 'notHash'].includes(g.op) &&
          g.right.kind === 'val' &&
          !/^[a-f0-9]{64}$/i.test(g.right.v)
        )
          issue(tr('Укажите хеш SHA-256 из 64 символов'));
        if (
          t &&
          t !== 'number' &&
          !['eq', 'ne'].includes(g.op) &&
          !(t === 'string' && ['hash', 'notHash', 'contains', 'excludes'].includes(g.op))
        )
          issue(tr('Для текста и флага используйте равенство'));
        value(g.right, t);
      }
    }
  }
  function ops(a, d = 0) {
    must(Array.isArray(a) && d < 80);
    for (let o of a) {
      if (
        obj.returns &&
        !['return', 'repeat', 'if', 'local'].includes(o.kind) &&
        !(o.kind === 'call' && maps.actions.get(o.id)?.returns)
      )
        issue(tr('Функция может менять только локальные переменные'));
      switch (o.kind) {
        case 'return':
          if (!obj.returns) issue(tr('Укажите тип результата'));
          value(o.value, obj.returns);
          break;
        case 'clock':
          Object.values(o.values).forEach((e) => value(e, 'number'));
          break;
        case 'local': {
          const x = obj.locals?.find((x) => x.id === o.id);
          if (!x) issue(tr('Выберите локальную переменную'));
          value(o.value, x?.type);
          break;
        }
        case 'navigate':
          one(o.mode, ['story', 'modal']);
          destination(o, 'to', 'mode');
          break;
        case 'portrait':
          target('character', o.target);
          str(o.image);
          if (o.image) resource('image', o.image);
          break;
        case 'active':
          target('character', o.target);
          target('store', o.store);
          break;
        case 'move':
          target('item', o.id);
          target('store', o.store);
          target('store', o.dest);
          value(o.value, 'number');
          break;
        case 'stat': {
          target('character', o.target);
          const t = checkStat(o);
          const allowed =
            t === 'number'
              ? ['set', ...Object.keys(math)]
              : t === 'string'
                ? ['set', 'append', 'prepend', 'clear']
                : ['set'];
          if (!allowed.includes(o.mode)) issue(tr('Проверьте операцию с характеристикой'));
          if (o.mode !== 'clear') value(o.value, t);
          break;
        }
        case 'say':
          text(o.text);
          break;
        case 'if':
          cond(o.when);
          ops(o.yes, d + 1);
          ops(o.no, d + 1);
          break;
        case 'repeat':
          value(o.count, 'number');
          if (
            o.count.kind === 'val' &&
            (!Number.isInteger(o.count.v) || o.count.v < 0 || o.count.v > 1000)
          )
            issue(tr('Повторения · целое число от 0 до 1000'));
          ops(o.ops, d + 1);
          break;
        case 'call':
          invocation(o);
          edges.get(obj.id).push(o.id);
          break;
        case 'param':
        case 'item': {
          let t =
            o.kind === 'param'
              ? find('params', o.id)?.type
              : (target('item', o.id), target('store', o.store), 'number');
          if (o.kind === 'param' && maps.params.get(o.id)?.system)
            issue(tr('Нельзя менять системные параметры'));
          one(o.mode, o.kind === 'item' ? ['set', 'add', 'sub'] : ['set', ...Object.keys(math)]);
          if (t && t !== 'number' && o.mode !== 'set')
            issue(tr('Арифметика применима только к числам'));
          if (o.mode === 'div' && o.value.kind === 'val' && o.value.v === 0)
            issue(tr('Деление на ноль'));
          value(o.value, t);
          break;
        }
        default:
          must(false);
      }
    }
  }
  function calls(a) {
    must(Array.isArray(a));
    a.forEach(invocation);
  }
  const media = new Map();
  must(Array.isArray(P.assets));
  for (const a of P.assets) {
    str(a.id, a.name, a.cat, a.kind, a.mime);
    must(/^r[a-zA-Z0-9_-]{1,80}$/.test(a.id) && !media.has(a.id), tr('Повтор или ошибка ID ресурса'));
    one(a.kind, Object.keys(kinds));
    must(
      compatible(a.kind, a) && Number.isSafeInteger(a.bytes) && a.bytes > 0,
      tr('Некорректный ресурс'),
    );
    media.set(a.id, a);
  }
  function resource(kind, id) {
    str(id);
    if (!compatible(kind, media.get(id))) issue(tr('Выберите ресурс для блока «') + kinds[kind] + '»');
  }
  function destination(o, key, modeKey) {
    const to = o[key],
      mode = o[modeKey] ?? (to ? 'story' : 'stay');
    one(mode, Object.keys(routeNames));
    if (mode === 'modal' || mode === 'story') {
      if (!to) issue(tr('Укажите сцену для перехода'));
      else {
        find('scenes', to);
        links.get(obj.id).push(to);
      }
    } else if (to) issue(tr('Для этого режима не нужна целевая сцена'));
  }
  function content(b, side = false) {
    cond(b.when);
    one(
      b.kind,
      side
        ? Object.keys(sideKinds)
        : [
            'text',
            'input',
            'button',
            'grid',
            'sample',
            'bundle',
            'trade',
            'computed',
            'status',
            'portrait',
            ...Object.keys(kinds),
          ],
    );
    switch (b.kind) {
      case 'button':
        str(b.name, b.to);
        style(b.style);
        if (!b.name.trim()) issue(tr('Нет подписи кнопки'));
        cond(b.enabled);
        calls(b.calls);
        destination(b, 'to', 'mode');
        break;
      case 'bundle':
      case 'grid':
      case 'sample':
        if (b.kind === 'grid') {
          range(b.columns, 1, 9, tr('Колонок'));
          style(b.style);
        }
        if (b.kind === 'sample') {
          range(b.count, 1, 10000, tr('Размер выборки'));
          if (b.blocks.some((x) => !Number.isFinite(x.weight ?? 1) || (x.weight ?? 1) < 0))
            issue(tr('Недопустимый вес выборки'));
          if (b.count > b.blocks.filter((x) => (x.weight ?? 1) > 0).length)
            issue(tr('Недостаточно элементов с положительным весом'));
        }
        b.blocks.forEach((x) => content(x));
        break;
      case 'computed':
        value(b.value, b.type);
        break;
      case 'portrait': {
        const c = find('characters', b.id);
        if (c && !c.image && !c.portraits?.some((v) => v.image))
          issue(tr('Не выбран портрет') + ' · ' + c.name, true);
        one(b.size, ['25', '50', '75', '100', 'auto']);
        one(b.align, ['left', 'center', 'right']);
        break;
      }
      case 'status':
        find('characters', b.id);
        break;
      case 'trade':
        if (side) {
          style(b.style);
          str(b.name);
          if (!b.name.trim()) issue(tr('Укажите подпись кнопки на панели'));
          cond(b.enabled);
          calls(b.enter);
          calls(b.exit);
        }
        target('store', b.player);
        target('store', b.vendor);
        if (b.player === b.vendor) issue(tr('Выберите два разных хранилища'));
        if (!b.free) {
          for (const k of [...b.playerPay, ...b.vendorPay, b.playerTill, b.vendorTill])
            target('store', k);
          if ((b.buy && !b.playerPay.length) || (b.sell && !b.vendorPay.length))
            issue(tr('Не выбран источник оплаты'));
          if ([b.buyRate, b.sellRate].some((x) => !Number.isFinite(x) || x < 0))
            issue(tr('Проверьте коэффициенты торговли'));
          for (const id of b.currencies) if (!find('items', id)?.currency) issue(tr('Укажите валюту'));
        }
        break;
      case 'input': {
        calls(b.confirm || []);
        str(b.label, b.placeholder, b.id);
        if (b.integer !== undefined) must(typeof b.integer === 'boolean');
        const param = b.save === false ? null : find('params', b.id);
        if (param?.system) issue(tr('Нельзя менять системные параметры'));
        must(typeof b.required === 'boolean' && typeof b.multiline === 'boolean');
        range(b.maxLength, 1, 10000, tr('Длина текста'));
        break;
      }
      case 'text':
        text(b.text);
        break;
      case 'game':
        resource(b.kind, b.src);
        str(b.label, b.score, b.winTo, b.loseTo);
        num(b.height);
        if (!b.label.trim() || b.height < 160 || b.height > 1000)
          issue(tr('Мини-игре нужна подпись и высота от 160 до 1000 px'));
        if (b.score && find('params', b.score)?.type !== 'number')
          issue(tr('Для счёта выберите числовой параметр'));
        calls(b.win);
        calls(b.lose);
        destination(b, 'winTo', 'winMode');
        destination(b, 'loseTo', 'loseMode');
        break;
      case 'image':
      case 'animation':
      case 'video':
      case 'audio':
        resource(b.kind, b.src);
        if (b.kind === 'video' || b.kind === 'audio') {
          for (const k of ['loop', 'controls', 'muted', 'autoplay']) must(typeof b[k] === 'boolean');
          if (!b.controls && !(b.autoplay && b.muted && b.kind === 'video'))
            issue(tr('Включите управление или автозапуск видео без звука'));
        }
        one(b.size, ['25', '50', '75', '100', 'auto']);
        one(b.align, ['left', 'center', 'right']);
        break;
      case 'param':
        appearanceCheck(b);
        break;
      case 'inventory':
      case 'group': {
        str(b.name);
        if (b.kind === 'inventory') {
          target('store', b.store);
          one(b.display ?? 'inline', ['inline', 'window']);
          style(b.style);
        }
        if (b.kind === 'group') {
          must(typeof b.manual === 'boolean' && Array.isArray(b.rows));
          if (b.manual) {
            b.rows.forEach(appearanceCheck);
            break;
          }
        }
        if (b.cat !== null) {
          str(b.cat);
          if (!(b.kind === 'group' ? P.params : P.items).some((x) => x.cat === b.cat))
            issue(tr('Нет категории «') + b.cat + tr('» на боковой панели'), true);
        }
        break;
      }
      case 'scene':
      case 'action':
        style(b.style);
        str(b.name);
        if (!b.name.trim()) issue(tr('Укажите подпись кнопки на панели'));
        cond(b.enabled);
        if (b.kind === 'scene') one(b.mode, ['page', 'story', 'modal']);
        if (b.kind === 'action') invocation(b);
        else find('scenes', b.id);
        break;
      case 'heading':
        str(b.name);
        break;
    }
  }
  for (const [key, min, max] of [
    ['sidebarWidth', 240, 560],
    ['rightWidth', 240, 560],
    ['storyWidth', 360, 1800],
  ]) {
    const v = P.theme[key];
    num(v);
    if (!Number.isInteger(v) || v < min || v > max)
      issue(
        (key !== 'storyWidth' ? tr('Ширина панели') : tr('Ширина сюжета')) +
          tr(' от ') +
          min +
          tr(' до ') +
          max +
          tr(' пикселей'),
      );
  }
  must(Array.isArray(P.sidebar));
  if (P.theme.background) resource('image', P.theme.background);
  [...P.sidebar, ...P.rightbar].forEach((b) => content(b, true));
  find('scenes', P.start);
  find('stores', P.main);
  for (const id of Object.values(P.calendar.ids))
    if (find('params', id)?.system !== 'clock') issue(tr('Проверьте параметры времени'));
  for (area of Object.keys(maps)) {
    const names = new Set();
    for (obj of P[area]) {
      if (!obj.name.trim()) issue(tr('Пустое название'));
      const displayKey = area === 'params' ? obj.cat + ' / ' + obj.name : obj.name;
      if (names.has(displayKey)) issue(tr('Название повторяется'), true);
      names.add(displayKey);
      if (area !== 'scenes') str(obj.desc);
      if (area === 'params') {
        str(obj.cat);
        num(obj.order);
        if (obj.system) one(obj.system, ['current', 'previous', 'subscene', 'clock']);
        one(obj.type, Object.keys(types));

        value(val(obj.initial), obj.type);
        for (let e of [obj.min, obj.max])
          if (e !== null) {
            value(e, 'number');
          }
      } else if (area === 'items') {
        str(obj.cat, obj.image);
        if (obj.discardable !== undefined) must(typeof obj.discardable === 'boolean');
        if (obj.image) resource('image', obj.image);
        if ([obj.weight, obj.volume].some((v) => !Number.isFinite(v) || v < 0))
          issue(tr('Вес и объём должны быть неотрицательными'));
        const priceIds = new Set();
        for (const x of obj.prices) {
          if (!find('items', x.id)?.currency || priceIds.has(x.id)) issue(tr('Выберите разные валюты'));
          priceIds.add(x.id);
          if (!Number.isFinite(x.amount) || x.amount < 0) issue(tr('Проверьте цену'));
        }
        must(Array.isArray(obj.links));
        for (let l of obj.links) {
          str(l.name);
          invocation(l);
          cond(l.when);
        }
      } else if (area === 'actions') {
        str(obj.cat);
        const inputs = new Set();
        for (const input of [...(obj.inputs || []), ...(obj.locals || [])]) {
          const name = input.name.trim();
          if (!name || inputs.has(name)) issue(tr('Нужны разные непустые имена аргументов'));
          inputs.add(name);
        }
        edges.set(obj.id, []);
        links.set(obj.id, []);
        if (obj.trigger !== undefined) must(typeof obj.trigger === 'boolean');
        if (obj.trigger) {
          must(!obj.returns);
          num(obj.priority ?? 0);
          roots.add(obj.id);
          for (const x of obj.inputs)
            if (entities[x.type] && !x.initial)
              issue(tr('Выберите объект для аргумента «') + x.name + '»');
        }
        for (const x of obj.inputs || []) if (entities[x.type] && x.initial) target(x.type, x.initial);
        function returns(list) {
          return list.some(
            (o) => o.kind === 'return' || (o.kind === 'if' && returns(o.yes) && returns(o.no)),
          );
        }
        if (obj.returns && !returns(obj.ops))
          issue(tr('Добавьте возврат результата на каждом пути функции'), true);

        cond(obj.when);
        ops(obj.ops);
      } else if (area === 'stores') {
        if (obj.owner) find('characters', obj.owner);
        for (const k in limits) if (obj[k]) value(obj[k], 'number');
        for (const [id, n] of Object.entries(obj.stock)) {
          find('items', id);
          if (!Number.isSafeInteger(n) || n < 0) issue(tr('Проверьте количество предметов'));
        }
      } else if (area === 'characters') {
        if (obj.image) resource('image', obj.image);
        if (obj.active) find('stores', obj.active);
        must(Array.isArray(obj.portraits ?? []));
        if (obj.portraitParam || obj.portraits?.length) {
          const param = find('params', obj.portraitParam || '');
          if (!param || param.type !== 'number' || param.system)
            issue(tr('Номер портрета должен быть числом'));
          const values = new Set([1]);
          for (const v of obj.portraits || []) {
            if (!Number.isSafeInteger(v.number) || v.number < 2 || values.has(v.number))
              issue(tr('Задайте разные целые номера портретов от 2'));
            values.add(v.number);
            resource('image', v.image);
          }
          if (obj.portraits?.length && !obj.image) issue(tr('Выберите основной портрет'));
        }
        if (obj.level === obj.points) issue(tr('Для уровня и очков нужны разные параметры'));
        for (const id of [obj.level, obj.points])
          if (find('params', id)?.type !== 'number' || maps.params.get(id)?.system)
            issue(tr('Уровень и очки должны быть обычными числами'));
        const keys = new Set([obj.level, obj.points]),
          statNames = new Set();
        for (const r of obj.stats) {
          const p = find('params', r.id);
          if (keys.has(r.id) || p?.system) issue(tr('Проверьте привязку характеристики'));
          keys.add(r.id);
          if (p && statNames.has(p.name)) issue(tr('Названия характеристик должны различаться'));
          if (p) statNames.add(p.name);
          if (r.up) {
            if (p?.type !== 'number') issue(tr('Повышать можно только числа'));
            value(r.cost, 'number');
          }
        }
      } else {
        num(obj.x);
        num(obj.y);
        must(Array.isArray(obj.blocks));
        links.set(obj.id, []);
        calls(obj.enter);
        calls(obj.exit);
        if (obj.background) resource('image', obj.background);
        for (const b of obj.blocks) content(b);
      }
    }
  }
  const seen = new Set(),
    path = new Set();
  function walk(k, m) {
    if (path.has(k) && m === edges) {
      area = 'actions';
      obj = maps.actions.get(k);
      issue(tr('Циклический вызов действий'));
      return;
    }
    if (seen.has(k)) return;
    seen.add(k);
    path.add(k);
    for (let x of m.get(k) || []) walk(x, m);
    path.delete(k);
  }
  for (let k of edges.keys()) walk(k, edges);
  seen.clear();
  for (const root of roots) walk(root, links);
  for (const b of [...P.sidebar, ...P.rightbar]) if (b.kind === 'scene') walk(b.id, links);
  area = 'scenes';
  for (obj of P.scenes) if (!seen.has(obj.id)) issue(tr('Нет пути от старта'), true);
  area = 'settings';
  obj = P;
  if (!out.some((o) => !o.warn))
    try {
      rules(P, () => 0.5).initial();
    } catch (e) {
      issue(e.message);
    }
  out.uses = uses;
  return out;
}
