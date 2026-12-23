// Render fields against live objects. All changes pass through edit() for undo and backup.
const h = escapeHTML;
let handlers = [];
function bind(fn, event = 'click') {
  return ' data-' + event + '="' + (handlers.push(fn) - 1) + '"';
}
const button = (label, icon, fn, cls = '', hint = '', disabled = false) =>
  '<button class="' +
  cls +
  '" ' +
  (hint ? 'title="' + h(hint) + '" aria-label="' + h(hint) + '"' : '') +
  (disabled ? ' disabled' : '') +
  bind(fn) +
  '>' +
  ico(icon) +
  h(label) +
  '</button>';
const tool = (k, title, fn, disabled = false) =>
  button('', k, fn, 'tool ' + (k === 'trash' ? 'danger' : ''), title, disabled);
const addBtn = (label, fn) => button(label, 'plus', () => edit(fn), 'add');
const row = (...s) => '<div class="row">' + s.join('') + '</div>';
const section = (name, content, right = '') =>
  '<section><div class="line"><h3>' + h(name) + '</h3>' + right + '</div>' + content + '</section>';
const hint = (t) => '<div class="hint">' + h(t) + '</div>';
const wrap = (label, s) => (label ? '<label><span>' + h(label) + '</span>' + s + '</label>' : s);
const blank = (t) => (t === 'number' ? 0 : t === 'boolean' ? false : '');
function field(obj, key, title = '', type = 'text', ph = '', written = null) {
  let v = h(obj[key]),
    area = type === 'area';
  const attr = bind(
    (e) =>
      edit(
        () => {
          obj[key] = type === 'number' ? Number(e.value) || 0 : e.value;
          written?.();
        },
        false,
        e
      ),
    'input'
  );
  return wrap(
    title,
    area
      ? '<textarea rows="3" placeholder="' + h(ph) + '"' + attr + '>' + v + '</textarea>'
      : '<input type="' +
          type +
          '" ' +
          (type === 'number' ? 'step="any" ' : '') +
          'placeholder="' +
          h(ph) +
          '" value="' +
          v +
          '"' +
          attr +
          '>'
  );
}
const opts = (list, cur) =>
  list
    .map(
      ([v, t]) =>
        '<option value="' +
        h(v) +
        '" ' +
        (String(v) === String(cur) ? 'selected' : '') +
        '>' +
        h(t) +
        '</option>'
    )
    .join('');
function select(cur, list, fn, title = '') {
  if (!Array.isArray(list)) list = Object.entries(list);
  if (!list.some(([v]) => String(v) === String(cur))) list = [['', tr('— Выберите —')], ...list];
  return wrap(
    title,
    '<select' + bind((e) => edit(() => fn(e.value)), 'change') + '>' + opts(list, cur) + '</select>'
  );
}
const pick = (o, k, list, title = '') => select(o[k], list, (v) => (o[k] = v), title);
function named(a) {
  const seen = new Set();
  return a.map((o) => {
    let name = objectName(o) || tr('Без названия');
    let duplicate = seen.has(name);
    seen.add(name);
    return [o.id, duplicate ? name + ' · ' + o.id.slice(-5) : name];
  });
}
const ps = (t) => named(P.params.filter((p) => !t || p.type === t));
const lit = (o, k, t, title, written) =>
  t === 'boolean'
    ? select(
        o[k],
        { true: tr('Да'), false: tr('Нет') },
        (x) => {
          o[k] = x === 'true';
          written?.();
        },
        title
      )
    : field(o, k, title, t === 'number' ? 'number' : 'text', '', written);
function tools(a, i, copy = true) {
  const swap = (j) => () => edit(() => ([a[i], a[j]] = [a[j], a[i]]));
  return (
    '<div class="tools">' +
    tool('up', tr('Переместить выше'), swap(i - 1), i === 0) +
    tool('down', tr('Переместить ниже'), swap(i + 1), i === a.length - 1) +
    (copy ? tool('copy', tr('Копировать'), () => edit(() => a.splice(i + 1, 0, clone(a[i])))) : '') +
    tool('trash', tr('Удалить из списка'), () => edit(() => a.splice(i, 1))) +
    '</div>'
  );
}
const folds = new WeakMap();
function fold(o, key, label, content, initial = false, right = '') {
  if (!folds.has(o)) folds.set(o, {});
  let f = folds.get(o);
  return (
    '<details ' +
    ((f[key] ?? initial) ? 'open' : '') +
    bind((e) => (f[key] = e.open), 'toggle') +
    '><summary><span>' +
    h(label) +
    '</span>' +
    right +
    '</summary><div class="inner">' +
    content +
    '</div></details>'
  );
}
function exprUI(o, k, t = 'number', limit = false, written = null) {
  let e = o[k],
    kind = e?.kind || 'none',
    choices = { val: tr('Значение'), ref: tr('Параметр') };
  if (!limit && localList(t).length) choices.arg = tr('Аргумент');
  if (t === 'string') choices.scene = tr('Название сцены');
  if (limit) choices = { none: tr('Без границы'), ...choices };
  else if (t === 'number')
    Object.assign(choices, {
      qty: tr('Кол-во предмета'),
      calc: tr('Выражение'),
      random: tr('Случайное'),
    });
  let source = select(kind, choices, (v) => {
    o[k] =
      v === 'arg'
        ? { kind: 'arg', id: localList(t)[0]?.[0] || '' }
        : v === 'none'
          ? null
          : v === 'scene'
            ? { kind: v, id: P.start }
            : v === 'val'
              ? val(blank(t))
              : v === 'ref'
                ? ref(ps(t)[0]?.[0] || '')
                : v === 'qty'
                  ? { kind: v, id: P.items[0]?.id || '' }
                  : { kind: v, op: 'add', a: val(), b: val(1) };
    written?.();
  });
  if (kind === 'arg') return row(source, pick(e, 'id', localList(t)));
  if (kind === 'scene') return row(source, pick(e, 'id', named(P.scenes)));
  if (kind === 'none') return source;
  if (kind === 'val') return row(source, lit(e, 'v', t, '', written));
  if (kind === 'ref' || kind === 'qty')
    return row(source, pick(e, 'id', kind === 'ref' ? ps(t) : named(P.items)));
  return (
    '<div class="nested">' +
    row(source, kind === 'calc' ? pick(e, 'op', math) : tr('<small>Случайное целое</small>')) +
    hint(kind === 'calc' ? tr('Левое значение') : tr('От')) +
    exprUI(e, 'a') +
    hint(kind === 'calc' ? tr('Правое значение') : tr('До включительно')) +
    exprUI(e, 'b') +
    '</div>'
  );
}
const typeOf = (e) =>
  e.kind === 'qty' ? 'number' : by(e.kind === 'arg' ? localInputs() : P.params, e.id)?.type || 'number';
function newRule() {
  let x = P.params.find((x) => !x.system) || (!P.items.length && P.params[0]);
  return {
    kind: 'rule',
    left: x ? ref(x.id) : { kind: 'qty', id: P.items[0]?.id || '' },
    op: x ? 'eq' : 'has',
    right: x?.system ? { kind: 'scene', id: P.start } : val(blank(x?.type || 'number')),
  };
}
function conditions(g) {
  let content = g.children
    .map((r, i) => {
      if (r.kind === 'group')
        return (
          '<div class="nested">' +
          row(tr('<b>Группа</b>'), tools(g.children, i)) +
          conditions(r) +
          '</div>'
        );
      let t = typeOf(r.left),
        obj = r.left.kind === 'qty',
        choices = obj
          ? { has: tr('Есть в сумке'), ...compare }
          : t === 'number'
            ? compare
            : { eq: compare.eq, ne: compare.ne };
      let left = select(
        r.left.kind === 'arg' ? '@' + r.left.id : r.left.id,
        [
          ...localList().map(([id, n]) => ['@' + id, tr('Аргумент') + ' · ' + n]),
          ...ps().map(([id, n]) => [id, '◆ ' + n]),
          ...named(P.items).map(([id, n]) => [id, '▣ ' + n]),
        ],
        (id) => {
          let item = by(P.items, id);
          r.left = id.startsWith('@')
            ? { kind: 'arg', id: id.slice(1) }
            : item
              ? { kind: 'qty', id }
              : ref(id);
          r.op = item ? 'has' : 'eq';
          r.right = by(P.params, id)?.system
            ? { kind: 'scene', id: P.start }
            : val(blank(typeOf(r.left)));
        }
      );
      return (
        '<div class="nested">' +
        row(left, tools(g.children, i)) +
        pick(r, 'op', choices) +
        (r.op === 'has' ? '' : exprUI(r, 'right', t)) +
        '</div>'
      );
    })
    .join('');
  return (
    (g.children.length || g.not
      ? row(
          pick(g, 'mode', { all: tr('И · все'), any: tr('ИЛИ · любое') }),
          select(
            g.not,
            { false: tr('Как есть'), true: tr('НЕ · инверсия') },
            (v) => (g.not = v === 'true')
          )
        )
      : '') +
    content +
    '<div class="flat">' +
    addBtn(tr('Условие'), () => g.children.push(newRule())) +
    addBtn(tr('Группа'), () => g.children.push(group())) +
    '</div>'
  );
}
const condUI = (g, name = tr('Условия')) =>
  fold(
    g,
    'condition',
    name + (g.children.length ? ' · ' + g.children.length : g.not ? tr(' · НЕ') : tr(' · всегда')),
    conditions(g)
  );
const opNames = {
  get repeat() {
    return tr('Повторить');
  },
  get param() {
    return tr('Изменить параметр');
  },
  get item() {
    return tr('Изменить инвентарь');
  },
  get call() {
    return tr('Вызвать действие');
  },
  get say() {
    return tr('Показать сообщение');
  },
  get if() {
    return tr('Если / иначе');
  },
};
function opNew(k) {
  let p = P.params.find((x) => !x.system);
  return {
    repeat: { kind: k, count: val(2), ops: [] },
    param: { kind: k, id: p?.id || '', mode: 'set', value: val(blank(p?.type || 'number')) },
    item: { kind: k, id: P.items[0]?.id || '', mode: 'add', value: val(1) },
    call: { kind: k, id: P.actions.find((a) => a !== current())?.id || '' },
    say: { kind: k, text: '' },
    if: { kind: k, when: group(), yes: [], no: [] },
  }[k];
}
function opsUI(a) {
  return (
    a
      .map((o, i) => {
        let body = '';
        if (o.kind === 'call') body = actionPicker(o) + bindingsUI(o);
        if (o.kind === 'repeat')
          body =
            hint(tr('Число повторений · от 0 до 1000')) +
            exprUI(o, 'count') +
            section(tr('Тело цикла'), opsUI(o.ops));
        if (o.kind === 'say') body = rich(o);
        if (o.kind === 'if')
          body =
            conditions(o.when) + section(tr('Тогда'), opsUI(o.yes)) + section(tr('Иначе'), opsUI(o.no));
        if (o.kind === 'param' || o.kind === 'item') {
          let item = o.kind === 'item',
            t = item ? 'number' : by(P.params, o.id)?.type || 'number';
          let modes = { set: tr('Установить') };
          if (t === 'number')
            Object.assign(
              modes,
              { add: tr('Прибавить'), sub: tr('Вычесть') },
              item ? {} : { mul: tr('Умножить'), div: tr('Разделить') }
            );
          body =
            row(
              select(o.id, item ? named(P.items) : named(P.params.filter((x) => !x.system)), (v) => {
                o.id = v;
                if (!item && by(P.params, v)?.type !== t) {
                  o.value = val(blank(by(P.params, v)?.type));
                  o.mode = 'set';
                }
              }),
              pick(o, 'mode', modes)
            ) + exprUI(o, 'value', t);
        }
        return fold(o, 'op', i + 1 + '. ' + opNames[o.kind], body, true, tools(a, i));
      })
      .join('') +
    button(
      tr('Операция'),
      'plus',
      (el) =>
        menu(
          el,
          Object.entries(opNames).map(([k, label]) => [
            label,
            'plus',
            () => edit(() => a.push(opNew(k))),
          ])
        ),
      'add'
    )
  );
}
// Stored text uses immutable IDs. Names are only projected into the input.
function rich(o) {
  const map = new Map(P.params.map((p) => [p.id, objectName(p).replace(/[⟦⟧\n]/g, ' ')]));
  for (const x of localInputs())
    map.set('@' + x.id, tr('Аргумент') + ' · ' + x.name.replace(/[⟦⟧\n]/g, ' '));
  const names = new Map();
  for (let [id, name] of map) {
    if (names.has(name)) {
      map.set(id, name + ' · ' + id);
    }
    names.set(map.get(id), id);
  }
  const show = (t) => t.replace(token, (_, id) => '⟦' + (map.get(id) || id) + '⟧');
  const store = (t) => t.replace(token, (_, n) => '⟦' + (names.get(n) || n) + '⟧');
  let insert = (el) => {
    let ta = el.parentElement.previousElementSibling;
    menu(
      el,
      map.size
        ? [...map].map(([id, name]) => [
            name,
            'params',
            () => {
              ta.setRangeText('⟦' + name + '⟧', ta.selectionStart, ta.selectionEnd, 'end');
              ta.dispatchEvent(new Event('input', { bubbles: true }));
              ta.focus();
            },
          ])
        : [[tr('Сначала создайте параметр'), 'params', () => go('params')]]
    );
  };
  return (
    tr('<textarea class="prose" placeholder="Введите текст…"') +
    bind((e) => edit(() => (o.text = store(e.value)), false, e), 'input') +
    '>' +
    h(show(o.text)) +
    '</textarea><div class="flat">' +
    button(
      localInputs().length ? tr('Вставить параметр или аргумент') : tr('Вставить параметр'),
      'plus',
      insert,
      'link'
    ) +
    '</div>'
  );
}
function paramUI(p) {
  let num = p.type === 'number';
  return (
    row(
      select(
        p.type,
        types,
        (v) => {
          p.type = v;
          p.initial = blank(v);
          p.min = p.max = null;
          if (v !== 'number')
            for (const b of [...P.sidebar, ...P.rightbar]) {
              for (const r of b.kind === 'group' ? b.rows : b.kind === 'param' ? [b] : [])
                if (r.id === p.id) r.view = 'value';
            }
        },
        tr('Тип')
      ),
      lit(p, 'initial', p.type, tr('Сначала'))
    ) +
    (num
      ? section(tr('Минимум'), exprUI(p, 'min', 'number', true)) +
        section(tr('Максимум'), exprUI(p, 'max', 'number', true))
      : '') +
    row(categoryUI(p), field(p, 'order', tr('Порядок в категории'), 'number')) +
    hint(
      tr('Подкатегории разделяйте знаком /. Вид значения задаётся в настройках левой и правой панелей.')
    )
  );
}
function itemUI(i) {
  return (
    row(categoryUI(i), field(i, 'qty', tr('Количество'), 'number')) +
    (i.image
      ? row(
          '<img class="preview" src="' + previewURL(i.image) + '">',
          tool('trash', tr('Убрать изображение'), () => edit(() => (i.image = '')))
        )
      : '') +
    selectMedia(i, 'image', 'image') +
    section(
      tr('Действия предмета'),
      i.links
        .map((l, j) =>
          fold(
            l,
            'link',
            l.name || tr('Действие'),
            actionPicker(l, tr('Действие')) +
              bindingsUI(l) +
              field(l, 'name', tr('Подпись кнопки'), 'text', tr('Как у действия')) +
              condUI(l.when, tr('Доступность')),
            true,
            tools(i.links, j)
          )
        )
        .join('') +
        addBtn(tr('Привязать действие'), () =>
          i.links.push({ id: P.actions[0]?.id || '', name: '', when: group() })
        )
    )
  );
}
// Scenes and the project sidebar share text, images, visibility and ordering.
function mediaEditor(b) {
  if (b.kind === 'game') return miniEditor(b);
  return (
    (b.src ? '<div class="cover">' + snippet(assetBy(b.src), true) + '</div>' : '') +
    selectMedia(b, 'src', b.kind) +
    (['audio', 'video'].includes(b.kind) ? playback(b) : '') +
    row(
      pick(
        b,
        'size',
        [
          ['100', '100 %'],
          ['75', '75 %'],
          ['50', '50 %'],
          ['25', '25 %'],
          ['auto', tr('Исходный')],
        ],
        tr('Ширина')
      ),
      pick(
        b,
        'align',
        { left: tr('Слева'), center: tr('По центру'), right: tr('Справа') },
        tr('Положение')
      )
    )
  );
}
function newSide(kind) {
  const first = (list) => list[0]?.id || '';
  const base = { kind, when: group() };
  switch (kind) {
    case 'text':
      return block();
    case 'animation':
    case 'audio':
    case 'video':
    case 'image':
      return makeMedia(kind, recommendedAsset(kind)?.id || '');
    case 'param':
      return { ...base, ...appearance(first(P.params)) };
    case 'inventory':
    case 'group':
      return {
        ...base,
        ...(kind === 'group' ? { manual: true, rows: [] } : { display: 'window' }),
        cat: null,
        name: kind === 'group' ? tr('Параметры') : '',
      };
    case 'scene':
      return { ...base, name: tr('Открыть страницу'), mode: 'page', id: P.start, enabled: group() };
    case 'action':
      return {
        ...base,
        name: P.actions[0]?.name || tr('Действие'),
        id: first(P.actions),
        enabled: group(),
      };
    case 'heading':
      return { ...base, name: tr('Заголовок') };
    default:
      return base;
  }
}
function categoryPicker(b) {
  const list = P.items;
  const cats = [...new Set(list.map((x) => x.cat))];
  if (b.cat !== null && !cats.includes(b.cat)) cats.push(b.cat);
  const options = [
    ['all', tr('Все категории')],
    ...cats.map((c, i) => [String(i), c || tr('Без категории')]),
  ];
  return select(
    b.cat === null ? 'all' : String(cats.indexOf(b.cat)),
    options,
    (v) => (b.cat = v === 'all' ? null : cats[Number(v)]),
    tr('Категория')
  );
}
function sideBody(b) {
  switch (b.kind) {
    case 'text':
      return rich(b);
    case 'animation':
    case 'audio':
    case 'video':
    case 'image':
      return mediaEditor(b);
    case 'heading':
      return field(b, 'name', tr('Текст заголовка'));
    case 'separator':
      return '';
    case 'param':
      return showParam(b);
    case 'group':
      return paramGroup(b);
    case 'inventory':
      return (
        row(
          field(
            b,
            'name',
            b.display === 'window' ? tr('Подпись кнопки') : tr('Заголовок'),
            'text',
            b.display === 'window' ? tr('Инвентарь') : tr('Без заголовка')
          ),
          categoryPicker(b)
        ) +
        row(
          select(
            b.display || 'inline',
            { window: tr('Кнопка с окном'), inline: tr('Список на панели') },
            (v) => (b.display = v),
            tr('Отображение')
          ),
          b.display === 'window' ? stylePick(b) : ''
        ) +
        (b.display === 'window'
          ? hint(
              tr(
                'Поиск, фильтры и действия предметов откроются в отдельном окне. Пустая подпись использует язык игры.'
              )
            )
          : '')
      );
    case 'scene':
    case 'action': {
      const scene = b.kind === 'scene';
      return (
        field(b, 'name', tr('Подпись кнопки')) +
        stylePick(b) +
        (scene
          ? pick(b, 'id', named(P.scenes), tr('Целевая сцена'))
          : actionPicker(b, tr('Действие')) + bindingsUI(b)) +
        (scene
          ? pick(
              b,
              'mode',
              {
                page: tr('Вспомогательная страница'),
                story: tr('Сюжетный переход'),
                modal: tr('Открыть подсцену'),
              },
              tr('Режим')
            ) +
            hint(
              b.mode === 'modal'
                ? tr('Окно поверх сюжета. В историю попадёт только сам сюжет.')
                : b.mode === 'page'
                  ? tr('Игрок вернётся к сюжету с изменениями, без повторного входа.')
                  : tr('Продолжить сюжет в выбранной сцене без кнопки возврата.')
            )
          : '') +
        condUI(b.enabled, tr('Доступность'))
      );
    }
  }
}
function sidebarUI(t) {
  const blocks = editRight ? P.rightbar : P.sidebar;
  const cards = blocks
    .map((b, i) => {
      const caption = b.name || (b.kind === 'param' ? objectName(by(P.params, b.id)) : '');
      const title = i + 1 + '. ' + sideKinds[b.kind] + (caption ? ' · ' + caption : '');
      return (
        '<div class="sideCard" data-kind="' +
        b.kind +
        '">' +
        fold(b, 'side', title, sideBody(b) + condUI(b.when, tr('Видимость')), false, tools(blocks, i)) +
        '</div>'
      );
    })
    .join('');
  const add = button(
    tr('Добавить блок'),
    'plus',
    (el) =>
      menu(
        el,
        Object.entries(sideKinds).map(([kind, label]) => [
          label,
          {
            image: 'image',
            inventory: 'items',
            scene: 'scenes',
            action: 'actions',
            param: 'params',
            group: 'params',
            separator: 'minus',
          }[kind] || 'edit',
          () => {
            const b = newSide(kind);
            folds.set(b, { side: true });
            edit(() => blocks.push(b));
            $('.sideCard:last-child')?.scrollIntoView({ block: 'nearest' });
          },
        ])
      ),
    'add'
  );
  return section(
    tr('Боковые панели'),
    '<div class="panelSwitch">' +
      [tr('Левая панель'), tr('Правая панель')]
        .map((n, i) =>
          button(
            n,
            '',
            () => {
              editRight = !!i;
              render();
            },
            editRight === !!i ? 'accent' : 'outline'
          )
        )
        .join('') +
      '</div>' +
      (editRight
        ? row(
            field(t, 'rightWidth', tr('Ширина · 240–560 px'), 'number'),
            select(
              t.rightOpen,
              { false: tr('Свёрнута'), true: tr('Открыта') },
              (v) => (t.rightOpen = v === 'true'),
              tr('При запуске')
            )
          ) + hint(tr('Стрелка справа появится в игре после добавления первого блока.'))
        : row(
            field(t, 'sidebarWidth', tr('Ширина панели · 240–560 px'), 'number'),
            field(t, 'storyWidth', tr('Максимум для сюжета · 360–1800 px'), 'number')
          ) +
          hint(
            tr(
              'Вверху всегда видны история и название игры, внизу — сохранения и перезапуск. Между ними расположены ваши блоки.'
            )
          ) +
          '') +
      '<div class="sideList">' +
      cards +
      '</div>' +
      add
  );
}
function contentUI(s) {
  const cards = s.blocks
    .map((b, i) => {
      const picture = b.kind !== 'text';
      return (
        '<div class="sceneCard" data-kind="' +
        b.kind +
        '">' +
        fold(
          b,
          'content',
          i + 1 + '. ' + (b.kind === 'input' ? tr('Поле ввода') : picture ? kinds[b.kind] : tr('Текст')),
          (b.kind === 'input' ? inputUI(b) : picture ? mediaEditor(b) : rich(b)) +
            condUI(b.when, tr('Видимость')),
          true,
          tools(s.blocks, i)
        ) +
        '</div>'
      );
    })
    .join('');
  return section(tr('Содержимое сцены'), cards + blockButtons(s));
}

function sceneUI(s) {
  const tabs = [
    tr('Сцена'),
    tr('Выборы · ') + s.choices.length,
    tr('При входе') + (s.enter.length ? ' · ' + s.enter.length : ''),
    tr('При выходе') + (s.exit.length ? ' · ' + s.exit.length : ''),
  ];
  let body = '';
  if (tab === 0) {
    body =
      field(s, 'name', tr('Название сцены')) +
      '<div class="startline">' +
      button(
        P.start === s.id ? tr('Стартовая сцена') : tr('Сделать стартовой'),
        'flag',
        () => edit(() => (P.start = s.id)),
        P.start === s.id ? 'link success' : 'link'
      ) +
      '</div>' +
      backgroundUI(s) +
      contentUI(s);
  } else if (tab === 1) {
    body =
      groupsUI(s) +
      s.choices
        .map((c, i) =>
          fold(
            c,
            'choice',
            i + 1 + '. ' + (c.name || tr('Выбор')),
            field(c, 'name', tr('Подпись')) +
              row(
                pick(
                  c,
                  'group',
                  [
                    ['', tr('Без блока')],
                    ...s.groups.map((g, j) => [g.id, g.name || tr('Блок ') + (j + 1)]),
                  ],
                  tr('Блок кнопок')
                ),
                stylePick(c, 'style', tr('Стиль кнопки'), tr('Наследовать'))
              ) +
              routeEditor(c) +
              (s.blocks.some((b) => b.kind === 'input')
                ? boolChoice(c.submit !== false, tr('Принять ввод перед выбором'), (v) => (c.submit = v))
                : '') +
              condUI(c.visible, tr('Видимость')) +
              condUI(c.enabled, tr('Доступность')) +
              section(tr('Действия'), callsUI(c.calls, true)),
            true,
            tools(s.choices, i)
          )
        )
        .join('') +
      addBtn(tr('Новый выбор'), () => s.choices.push(choice()));
  } else if (tab === 3)
    body =
      hint(tr('Выполняются перед уходом из сцены. Выбор «Остаться» и кнопки истории их пропускают.')) +
      callsUI(s.exit);
  else
    body =
      hint(tr('Выполняются по порядку при входе. Выбор «Остаться» их пропускает.')) + callsUI(s.enter);
  return (
    '<div class="tabs">' +
    tabs
      .map((t, i) =>
        button(
          t,
          '',
          () => {
            tab = i;
            render(true);
          },
          tab === i ? 'active' : ''
        )
      )
      .join('') +
    '</div><div class="pad">' +
    body +
    '</div>'
  );
}
function form(k, o) {
  if (!o) return hint(tr('Выберите объект из списка или создайте новый.'));
  if (k === 'scenes') return sceneUI(o);
  if (o.system)
    return (
      '<div class="pad"><h2>' +
      h(objectName(o)) +
      '</h2>' +
      hint(tr(o.desc)) +
      hint(tr('Системный параметр · только чтение. Доступен в текстах, условиях и на обеих панелях.')) +
      '</div>'
    );
  return (
    '<div class="pad">' +
    field(o, 'name', tr('Название')) +
    field(o, 'desc', tr('Описание'), 'area') +
    (k === 'params'
      ? paramUI(o)
      : k === 'items'
        ? itemUI(o)
        : categoryUI(o) +
          inputsUI(o) +
          condUI(o.when, tr('Условия выполнения')) +
          section(tr('Операции'), opsUI(o.ops))) +
    fold(o, 'id', tr('Идентификатор'), '<code>' + h(o.id) + '</code>') +
    '</div>'
  );
}
function settingsUI() {
  let t = P.theme;
  return (
    tr('<div class="settings"><h2>Настройки проекта</h2>') +
    languageSettings() +
    field(P, 'title', tr('Название игры')) +
    pick(P, 'start', named(P.scenes), tr('Стартовая сцена')) +
    section(
      tr('Оформление игры'),
      row(
        ...[tr('Тёмная'), tr('Светлая'), tr('Закат')].map((n, i) =>
          button(n, '', () => edit(() => Object.assign(t, Object.values(themes)[i])), 'outline')
        )
      ) +
        row(
          field(t, 'bg', tr('Фон'), 'color'),
          field(t, 'fg', tr('Текст'), 'color'),
          field(t, 'btn', tr('Кнопки'), 'color')
        ) +
        field(t, 'size', tr('Размер текста в пикселях · 12–44'), 'number') +
        backgroundUI(t, true)
    ) +
    sidebarUI(t) +
    stylesUI() +
    section(
      tr('Формат'),
      hint(tr('Переплёт 1.6 · JSON 7 · SugarCube ') + FORMAT.version) + '<code>' + h(P.ifid) + '</code>'
    ) +
    '</div>'
  );
}

function routeEditor(o, key = 'to', modeKey = 'mode') {
  const mode = o[modeKey] ?? (o[key] ? 'story' : 'stay');
  const target = mode === 'story' || mode === 'modal';
  return (
    '<div class="routeEditor">' +
    select(
      mode,
      routeNames,
      (v) => {
        o[modeKey] = v;
        if (!['story', 'modal'].includes(v)) o[key] = '';
      },
      tr('Режим перехода')
    ) +
    (target
      ? pick(
          o,
          key,
          [['', tr('Выберите сцену')], ...named(P.scenes)],
          mode === 'modal' ? tr('Подсцена') : tr('Целевая сцена')
        )
      : '') +
    (mode === 'inventory'
      ? hint(tr('Откроется стандартное окно инвентаря. Сцена для него не нужна.'))
      : mode === 'modal'
        ? hint(
            tr('Откроется поверх текущей сцены без нового хода. Внутри можно открыть следующее окно.')
          )
        : mode === 'close' || mode === 'closeAll'
          ? hint(tr('Выбор виден только внутри подсцены. Действия выхода выполняются при закрытии.'))
          : mode === 'story'
            ? hint(tr('Закрывает все окна и продолжает сюжет.'))
            : '') +
    '</div>'
  );
}
