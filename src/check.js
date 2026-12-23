// Fatal format errors reject imports. Broken references remain editable.
function check(P) {
  const out = [],
    ids = new Set(),
    edges = new Map(),
    links = new Map(),
    uses = new Map();
  const must = (v, m = tr('Повреждена структура проекта')) => {
    if (!v) throw Error(m);
  };
  const str = (...a) => must(a.every((x) => typeof x === 'string'));
  const color = (x) => must(/^#[a-f0-9]{6}$/i.test(x));
  const num = (x) => must(Number.isFinite(x));
  const one = (x, a) => must(a.includes(x));
  must(P.version === 7, tr('Нужен проект «Переплёт» 1.0–1.6'));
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
  for (let k of ['params', 'actions', 'items', 'scenes']) {
    must(Array.isArray(P[k]));
    maps[k] = new Map();
    for (let o of P[k]) {
      str(o.name, o.id);
      must(
        /^[A-Za-z][A-Za-z0-9_-]{0,79}$/.test(o.id) && !(o.id in Object.prototype) && !ids.has(o.id),
        tr('Некорректный или повторный ID')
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
          { params: tr('Параметр'), actions: tr('Действие'), items: tr('Предмет'), scenes: tr('Сцена') }[
            k
          ] +
          '» ' +
          id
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
      tr('Неверные системные параметры')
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
    if (!Number.isInteger(v) || v < min || v > max) issue(title + tr(' · от ') + min + tr(' до ') + max);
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
  function argument(id) {
    str(id);
    const input = area === 'actions' && obj.inputs?.find((x) => x.id === id);
    if (!input) issue(tr('Не найден аргумент действия') + ' · ' + id);
    return input;
  }
  function invocation(call) {
    const a = find('actions', typeof call === 'string' ? call : call.id);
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
    for (const x of a.inputs || []) {
      unique(seen, x.id);
      must(!(x.id in Object.prototype));
      str(x.name);
      one(x.type, Object.keys(types));
      must(typeof x.initial === x.type);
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
      case 'scene':
        find('scenes', e.id);
        actual = 'string';
        break;
      case 'val':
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
        find('items', e.id);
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
      one(g.left.kind, ['ref', 'qty', 'arg']);
      let t = value(g.left);
      one(g.op, [...Object.keys(compare), 'has']);
      if (g.op === 'has') must(g.left.kind === 'qty');
      else {
        if (t && t !== 'number' && !['eq', 'ne'].includes(g.op))
          issue(tr('Для текста и флага используйте равенство'));
        value(g.right, t);
      }
    }
  }
  function ops(a, d = 0) {
    must(Array.isArray(a) && d < 80);
    for (let o of a) {
      switch (o.kind) {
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
          let t = o.kind === 'param' ? find('params', o.id)?.type : (find('items', o.id), 'number');
          if (o.kind === 'param' && maps.params.get(o.id)?.system)
            issue(tr('Нельзя менять системные параметры'));
          one(o.mode, o.kind === 'item' ? ['set', 'add', 'sub'] : ['set', ...Object.keys(math)]);
          if (t && t !== 'number' && o.mode !== 'set') issue(tr('Арифметика применима только к числам'));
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
      tr('Некорректный ресурс')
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
    one(b.kind, side ? Object.keys(sideKinds) : ['text', 'input', ...Object.keys(kinds)]);
    switch (b.kind) {
      case 'input': {
        str(b.label, b.placeholder, b.id);
        if (b.integer !== undefined) must(typeof b.integer === 'boolean');
        const param = find('params', b.id);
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
          tr(' пикселей')
      );
  }
  must(Array.isArray(P.sidebar));
  if (P.theme.background) resource('image', P.theme.background);
  [...P.sidebar, ...P.rightbar].forEach((b) => content(b, true));
  find('scenes', P.start);
  for (area of Object.keys(maps)) {
    const names = new Set();
    for (obj of P[area]) {
      if (!obj.name.trim()) issue(tr('Пустое название'));
      if (names.has(obj.name)) issue(tr('Название повторяется'), true);
      names.add(obj.name);
      if (area !== 'scenes') str(obj.desc);
      if (area === 'params') {
        str(obj.cat);
        num(obj.order);
        if (obj.system) one(obj.system, ['current', 'previous', 'subscene']);
        one(obj.type, Object.keys(types));

        value(val(obj.initial), obj.type);
        for (let e of [obj.min, obj.max])
          if (e !== null) {
            one(e.kind, ['val', 'ref']);
            value(e, 'number');
          }
      } else if (area === 'items') {
        str(obj.cat, obj.image);
        if (obj.image) resource('image', obj.image);
        num(obj.qty);
        if (!Number.isSafeInteger(obj.qty) || obj.qty < 0)
          issue(tr('Количество должно быть целым и неотрицательным'));
        must(Array.isArray(obj.links));
        for (let l of obj.links) {
          str(l.name);
          invocation(l);
          cond(l.when);
        }
      } else if (area === 'actions') {
        str(obj.cat);
        const inputs = new Set();
        for (const input of obj.inputs || []) {
          const name = input.name.trim();
          if (!name || inputs.has(name)) issue(tr('Нужны разные непустые имена аргументов'));
          inputs.add(name);
        }
        edges.set(obj.id, []);
        cond(obj.when);
        ops(obj.ops);
      } else {
        num(obj.x);
        num(obj.y);
        must(Array.isArray(obj.blocks) && Array.isArray(obj.choices));
        calls(obj.enter);
        calls(obj.exit);
        if (obj.background) resource('image', obj.background);
        must(Array.isArray(obj.groups));
        const groupIds = new Set();
        range(obj.columns, 1, 9, tr('Кнопок в ряду'));
        for (const g of obj.groups) {
          unique(groupIds, g.id);
          str(g.name);
          range(g.columns, 0, 9, tr('Кнопок в ряду блока'));
          style(g.style);
          cond(g.when);
        }
        links.set(obj.id, []);
        for (let b of obj.blocks) content(b);
        for (let c of obj.choices) {
          str(c.name, c.to, c.group);
          style(c.style);
          if (c.group && !groupIds.has(c.group)) issue(tr('Не найден блок выбора'));
          if (!c.name.trim()) issue(tr('Пустая подпись выбора'));
          cond(c.visible);
          cond(c.enabled);
          if (c.submit !== undefined) must(typeof c.submit === 'boolean');
          calls(c.calls);
          destination(c, 'to', 'mode');
        }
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
  walk(P.start, links);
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
