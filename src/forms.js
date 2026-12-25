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
  let v = h(obj[key] ?? ''),
    area = type === 'area';
  const attr = bind(
    (e) =>
      edit(
        () => {
          obj[key] = type === 'number' ? Number(e.value) || 0 : e.value;
          written?.(e);
        },
        false,
        e,
      ),
    'input',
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
          '>',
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
        '</option>',
    )
    .join('');
function select(cur, list, fn, title = '') {
  if (!Array.isArray(list)) list = Object.entries(list);
  if (!list.some(([v]) => String(v) === String(cur))) list = [['', tr('— Выберите —')], ...list];
  return wrap(
    title,
    '<select' + bind((e) => edit(() => fn(e.value)), 'change') + '>' + opts(list, cur) + '</select>',
  );
}
const pick = (o, k, list, title = '') => select(o[k], list, (v) => (o[k] = v), title);
function named(a) {
  const seen = new Set();
  return a.map((o) => {
    let name = objectName(o) || tr('Без названия');
    if (o.cat?.startsWith('Персонажи/')) name = o.cat.slice(10) + ' · ' + name;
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
        title,
      )
    : field(o, k, title, t === 'number' ? 'number' : 'text', '', written);
function tools(a, i, copy = true) {
  const swap = (j) => () => edit(() => ([a[i], a[j]] = [a[j], a[i]]));
  return (
    '<div class="tools">' +
    tool('up', tr('Переместить выше'), swap(i - 1), i === 0) +
    tool('down', tr('Переместить ниже'), swap(i + 1), i === a.length - 1) +
    (copy
      ? tool('copy', tr('Копировать'), () =>
          edit(() => a.splice(i + 1, 0, duplicateBlocks(clone(a[i])))),
        )
      : '') +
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
function newRule() {
  let x = P.params.find((x) => !x.system) || (!P.items.length && P.params[0]);
  return {
    kind: 'rule',
    left: x ? ref(x.id) : { kind: 'qty', id: P.items[0]?.id || '' },
    op: x ? 'eq' : 'has',
    right:
      x?.system && x.type === 'string'
        ? { kind: 'scene', id: P.start }
        : val(blank(x?.type || 'number')),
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
      return ruleUI(r, g, i);
    })
    .join('');
  return (
    (g.children.length || g.not
      ? row(
          pick(g, 'mode', { all: tr('И · все'), any: tr('ИЛИ · любое') }),
          select(
            g.not,
            { false: tr('Как есть'), true: tr('НЕ · инверсия') },
            (v) => (g.not = v === 'true'),
          ),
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
    conditions(g),
  );
const opNames = {
  get navigate() {
    return tr('Вызвать сцену или подсцену');
  },
  get portrait() {
    return tr('Заменить портрет');
  },
  get return() {
    return tr('Вернуть значение');
  },
  get local() {
    return tr('Изменить локальную переменную');
  },
  get stat() {
    return tr('Изменить характеристику');
  },
  get move() {
    return tr('Переместить предмет');
  },
  get active() {
    return tr('Сменить активное хранилище');
  },
  get clock() {
    return tr('Изменить время');
  },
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
  const extra = extraOp(k);
  if (extra) return extra;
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
        let body = extraOpUI(o);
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
              item ? {} : { mul: tr('Умножить'), div: tr('Разделить') },
            );
          body =
            row(
              select(o.id, item ? targets('item') : named(P.params.filter((x) => !x.system)), (v) => {
                o.id = v;
                if (!item && by(P.params, v)?.type !== t) {
                  o.value = val(blank(by(P.params, v)?.type));
                  o.mode = 'set';
                }
              }),
              pick(o, 'mode', modes),
            ) +
            (item ? storeUI(o) : '') +
            exprUI(o, 'value', t);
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
          Object.entries(opNames)
            .filter(([k]) =>
              k === 'local' && !current().locals?.length
                ? false
                : current().returns
                  ? ['local', 'return', 'repeat', 'if'].includes(k)
                  : k !== 'return',
            )
            .map(([k, label]) => [label, 'plus', () => edit(() => a.push(opNew(k)))]),
        ),
      'add',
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
        : [[tr('Сначала создайте параметр'), 'params', () => go('params')]],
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
      'link',
    ) +
    '</div>'
  );
}
function changeParamType(p, t) {
  if (p.type === t) return;
  const linked = P.characters.some((c) => c.stats.some((r) => r.id === p.id));
  if (
    linked &&
    !confirm(
      tr(
        'Сменить тип связанного параметра? Границы и повышение сбросятся. Проверьте действия и условия.',
      ),
    )
  ) {
    render();
    return;
  }
  p.initial = linked && t === 'string' ? String(p.initial) : blank(t);
  p.type = t;
  p.min = p.max = null;
  for (const c of P.characters)
    for (const r of c.stats)
      if (r.id === p.id) {
        r.up = false;
        r.cost = val(1);
      }
  if (t !== 'number')
    for (const b of [...P.sidebar, ...P.rightbar]) {
      for (const r of b.kind === 'group' ? b.rows : b.kind === 'param' ? [b] : [])
        if (r.id === p.id) r.view = 'value';
    }
}
function paramUI(p) {
  let num = p.type === 'number';
  return (
    row(
      select(p.type, types, (v) => changeParamType(p, v), tr('Тип')),
      lit(p, 'initial', p.type, tr('Сначала')),
    ) +
    (num
      ? section(tr('Минимум'), exprUI(p, 'min', 'number', true)) +
        section(tr('Максимум'), exprUI(p, 'max', 'number', true))
      : '') +
    row(categoryUI(p), field(p, 'order', tr('Порядок в категории'), 'number')) +
    hint(
      tr(
        'Подкатегории разделяйте знаком /. Вид значения задаётся в настройках левой и правой панелей.',
      ),
    )
  );
}
function itemUI(i) {
  return (
    itemExtras(i) +
    boolChoice(
      i.discardable !== false,
      tr('Можно выбрасывать из инвентаря'),
      (v) => (i.discardable = v),
    ) +
    (i.image
      ? row(
          '<img class="preview" src="' + previewURL(i.image) + '">',
          tool('trash', tr('Убрать изображение'), () => edit(() => (i.image = ''))),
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
            tools(i.links, j),
          ),
        )
        .join('') +
        addBtn(tr('Привязать действие'), () =>
          i.links.push({ id: P.actions[0]?.id || '', name: '', when: group() }),
        ),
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
    mediaPlacement(b)
  );
}
function mediaPlacement(b) {
  return row(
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
      tr('Ширина'),
    ),
    pick(
      b,
      'align',
      { left: tr('Слева'), center: tr('По центру'), right: tr('Справа') },
      tr('Положение'),
    ),
  );
}
function newSide(kind) {
  if (kind === 'trade')
    return {
      ...createBlock(kind),
      name: tr('Торговля и обмен'),
      enabled: group(),
      enter: [],
      exit: [],
    };
  if (['computed', 'status', 'portrait'].includes(kind)) return createBlock(kind);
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
    tr('Категория'),
  );
}
function sideBody(b) {
  if (b.kind === 'trade')
    return (
      field(b, 'name', tr('Подпись кнопки')) +
      stylePick(b) +
      condUI(b.enabled, tr('Доступность')) +
      tradeUI(b) +
      fold(b, 'opening', tr('При открытии'), callsUI(b.enter, true)) +
      fold(b, 'closing', tr('При закрытии'), callsUI(b.exit))
    );
  if (['computed', 'status', 'portrait'].includes(b.kind)) return blockBody(b);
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
            b.display === 'window' ? tr('Инвентарь') : tr('Без заголовка'),
          ),
          categoryPicker(b),
          storeUI(b),
        ) +
        row(
          select(
            b.display || 'inline',
            { window: tr('Кнопка с окном'), inline: tr('Список на панели') },
            (v) => (b.display = v),
            tr('Отображение'),
          ),
          b.display === 'window' ? stylePick(b) : '',
        ) +
        (b.display === 'window'
          ? hint(
              tr(
                'Поиск, фильтры и действия предметов откроются в отдельном окне. Пустая подпись использует язык игры.',
              ),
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
              tr('Режим'),
            ) +
            hint(
              b.mode === 'modal'
                ? tr('Окно поверх сюжета. В историю попадёт только сам сюжет.')
                : b.mode === 'page'
                  ? tr('Игрок вернётся к сюжету с изменениями, без повторного входа.')
                  : tr('Продолжить сюжет в выбранной сцене без кнопки возврата.'),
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
      const caption =
        b.name ||
        (['portrait', 'status'].includes(b.kind)
          ? by(P.characters, b.id)?.name
          : b.kind === 'param'
            ? objectName(by(P.params, b.id))
            : '');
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
            portrait: 'characters',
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
        ]),
      ),
    'add',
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
            editRight === !!i ? 'accent' : 'outline',
          ),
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
              tr('При запуске'),
            ),
          ) + hint(tr('Стрелка справа появится в игре после добавления первого блока.'))
        : row(
            field(t, 'sidebarWidth', tr('Ширина панели · 240–560 px'), 'number'),
            field(t, 'storyWidth', tr('Максимум для сюжета · 360–1800 px'), 'number'),
          ) +
          hint(
            tr(
              'Вверху всегда видны история и название игры, внизу — сохранения и перезапуск. Между ними расположены ваши блоки.',
            ),
          ) +
          '') +
      '<div class="sideList">' +
      cards +
      '</div>' +
      add,
  );
}
function sceneUI(s) {
  const tabs = [
    tr('Сцена'),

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
        P.start === s.id ? 'link success' : 'link',
      ) +
      '</div>' +
      backgroundUI(s) +
      contentUI(s);
  } else if (tab === 2)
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
          tab === i ? 'active' : '',
        ),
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
    (k === 'characters'
      ? characterUI(o)
      : k === 'stores'
        ? storageUI(o)
        : k === 'params'
          ? paramUI(o)
          : k === 'items'
            ? itemUI(o)
            : categoryUI(o) +
              functionUI(o) +
              condUI(o.when, o.trigger ? tr('Условия срабатывания') : tr('Условия выполнения')) +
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
          button(n, '', () => edit(() => Object.assign(t, Object.values(themes)[i])), 'outline'),
        ),
      ) +
        row(
          field(t, 'bg', tr('Фон'), 'color'),
          field(t, 'fg', tr('Текст'), 'color'),
          field(t, 'btn', tr('Кнопки'), 'color'),
        ) +
        field(t, 'size', tr('Размер текста в пикселях · 12–44'), 'number') +
        backgroundUI(t, true),
    ) +
    calendarUI() +
    sidebarUI(t) +
    stylesUI() +
    section(
      tr('Формат'),
      hint(tr('Переплёт 2.1.4 · JSON 8 · SugarCube ') + FORMAT.version) +
        '<code>' +
        h(P.ifid) +
        '</code>',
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
      tr('Режим перехода'),
    ) +
    (target
      ? pick(
          o,
          key,
          [['', tr('Выберите сцену')], ...named(P.scenes)],
          mode === 'modal' ? tr('Подсцена') : tr('Целевая сцена'),
        )
      : '') +
    (mode === 'inventory'
      ? hint(tr('Откроется стандартное окно инвентаря. Сцена для него не нужна.'))
      : mode === 'modal'
        ? hint(
            tr('Откроется поверх текущей сцены без нового хода. Внутри можно открыть следующее окно.'),
          )
        : mode === 'close' || mode === 'closeAll'
          ? hint(tr('Выбор виден только внутри подсцены. Действия выхода выполняются при закрытии.'))
          : mode === 'story'
            ? hint(tr('Закрывает все окна и продолжает сюжет.'))
            : '') +
    '</div>'
  );
}
