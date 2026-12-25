const activeList = () =>
  P.characters
    .filter((c) => c.role !== 'template')
    .map((c) => ['!' + c.id, tr('Активное · ') + c.name]);
function targets(t, scope = true) {
  return [
    ...(scope ? localList(t).map(([id, n]) => ['@' + id, tr('Аргумент · ') + n]) : []),
    ...(t === 'store' ? activeList() : []),
    ...named(P[entities[t]]),
  ];
}
function storeUI(o, key = 'store', title = tr('Хранилище')) {
  return select(o[key] || P.main, targets('store'), (v) => (o[key] = v), title);
}

// Direct targets expose only their own stats. Character inputs are resolved by name and type.
function statsList(target, t) {
  const choices = new Map();
  function add(name, type, label = name) {
    if (!name || (t && type !== t)) return;
    choices.set(type + '|' + name, [type + '|' + name, label + (t ? '' : ' · ' + types[type])]);
  }
  add(':level', 'number', tr('Уровень'));
  add(':points', 'number', tr('Свободные очки'));
  const params = new Map(P.params.map((p) => [p.id, p]));
  for (const c of P.characters) {
    if (!target?.startsWith('@') && target !== c.id) continue;
    if (c.portraitParam) add(':portrait', 'number', tr('Номер портрета'));
    for (const r of c.stats) {
      const p = params.get(r.id);
      if (p) add(p.name, p.type);
    }
  }
  return [...choices.values()];
}
function statUI(o, t) {
  const opts = statsList(o.target, t);
  const selected = (o.statType || 'number') + '|' + o.stat;
  function choose(key) {
    if (!key) return;
    const at = key.indexOf('|'),
      type = key.slice(0, at);
    if (!t && type !== (o.statType || 'number')) {
      o.mode = 'set';
      o.value = val(blank(type));
    }
    o.statType = type;
    o.stat = key.slice(at + 1);
  }
  return (
    row(
      select(
        o.target,
        targets('character'),
        (v) => {
          o.target = v;
          const next = statsList(v, t);
          if (!next.some(([k]) => k === selected)) {
            const first = next.find(([k]) => k.startsWith((o.statType || 'number') + '|')) || next[0];
            if (first) choose(first[0]);
            else o.stat = '';
          }
        },
        tr('Персонаж'),
      ),
      select(selected, opts, choose, tr('Характеристика по имени')),
    ) + (!opts.length ? hint(tr('У выбранного персонажа нет характеристик нужного типа.')) : '')
  );
}
function statSource(t) {
  const c =
    P.characters.find((c) => t === 'number' || c.stats.some((r) => by(P.params, r.id)?.type === t)) ||
    P.characters[0];
  const name =
    t === 'number'
      ? ':level'
      : c?.stats.map((r) => by(P.params, r.id)).find((p) => p?.type === t)?.name || '';
  return { kind: 'stat', target: c?.id || '', stat: name, statType: t };
}
const fieldType = (b) => (b.save === false ? b.type : by(P.params, b.id)?.type);
const inputOptions = (t) =>
  P.scenes.flatMap((s) =>
    flatBlocks(s)
      .filter((b) => b.kind === 'input' && fieldType(b) === t)
      .map((b) => [b.key, s.name + ' · ' + (b.label || by(P.params, b.id)?.name || b.key)]),
  );
function valueType(e) {
  if (e.kind === 'isActive') return 'boolean';
  if (e.kind === 'stat') return e.statType || 'number';
  if (e.kind === 'arg') return by(localInputs(), e.id)?.type;
  if (e.kind === 'val') return typeof e.v;
  if (e.kind === 'fn') return by(P.actions, e.id)?.returns;
  if (e.kind === 'field') {
    const b = fieldList(P).find((x) => x.key === e.id);
    return b && fieldType(b);
  }
  if (e.kind === 'ref') return by(P.params, e.id)?.type;
  if (['hash', 'date', 'scene'].includes(e.kind)) return 'string';
  return 'number';
}
function exprUI(o, k, t = 'number', limit = false, written = null) {
  const e = o[k],
    kind = e?.kind || 'none',
    entity = entities[t];
  const fns = named(P.actions.filter((a) => a.returns === t && a !== current()));
  const choices = {
    ...(limit ? { none: tr('Без ограничения') } : {}),
    val: entity ? tr('Выбрать объект') : tr('Значение'),
  };
  if (!entity)
    Object.assign(choices, {
      ref: tr('Параметр'),
      field: tr('Поле ввода'),
      fn: tr('Результат функции'),
      stat: tr('Характеристика'),
    });
  if (t === 'boolean') choices.isActive = tr('Активное хранилище персонажа');
  if (localList(t).length) choices.arg = tr('Аргумент / локальная');
  if (t === 'string')
    Object.assign(choices, {
      scene: tr('Название сцены'),
      date: tr('Формат календаря'),
      hash: 'SHA-256',
    });
  if (t === 'number')
    Object.assign(choices, {
      qty: tr('Кол-во предмета'),
      calc: tr('Выражение'),
      ...(!limit ? { random: tr('Случайное') } : {}),
      metric: tr('Вместимость'),
    });
  const source = select(kind, choices, (v) => {
    o[k] = {
      none: null,
      isActive: { kind: v, target: targets('character')[0]?.[0] || '', store: P.main },
      arg: { kind: v, id: localList(t)[0]?.[0] || '' },
      scene: { kind: v, id: P.start },
      val: val(entity ? named(P[entity])[0]?.[0] || '' : blank(t)),
      ref: ref(ps(t)[0]?.[0] || ''),
      field: { kind: v, id: inputOptions(t)[0]?.[0] || '' },
      fn: { kind: v, id: fns[0]?.[0] || '' },
      qty: { kind: v, id: P.items[0]?.id || '', store: P.main },
      stat: v === 'stat' ? statSource(t) : null,
      metric: { kind: v, store: P.main, metric: 'weight' },
      date: { kind: v, format: 'full' },
      hash: { kind: v, value: val('') },
      calc: { kind: v, op: 'add', a: val(), b: val(1) },
      random: { kind: v, a: val(), b: val(1) },
    }[v];
    written?.();
  });
  if (kind === 'none') return source;
  if (kind === 'val')
    return row(
      source,
      entity
        ? select(e.v, targets(t, false), (v) => {
            e.v = v;
            written?.();
          })
        : lit(e, 'v', t, '', written),
    );
  if (kind === 'fn')
    return (
      '<div class="nested">' +
      row(
        source,
        select(e.id, fns, (v) => {
          e.id = v;
          delete e.args;
        }),
      ) +
      bindingsUI(e) +
      (!fns.length ? hint(tr('Создайте функцию с этим типом результата')) : '') +
      '</div>'
    );
  if (kind === 'field')
    return (
      row(source, pick(e, 'id', inputOptions(t))) +
      (!inputOptions(t).length ? hint(tr('Добавьте поле нужного типа в сцену')) : '')
    );
  if (kind === 'isActive') return source + activeTestUI(e);
  if (kind === 'stat') return source + statUI(e, t);
  if (kind === 'hash') return source + exprUI(e, 'value', 'string');
  if (kind === 'date') return row(source, pick(e, 'format', timeFormats));
  if (kind === 'metric') return row(source, pick(e, 'metric', metrics)) + storeUI(e);
  if (kind === 'qty') return row(source, pick(e, 'id', targets('item'))) + storeUI(e);
  if (['ref', 'arg', 'scene'].includes(kind))
    return row(
      source,
      pick(e, 'id', kind === 'arg' ? localList(t) : kind === 'scene' ? named(P.scenes) : ps(t)),
    );
  return (
    '<div class="nested">' +
    row(source, kind === 'calc' ? pick(e, 'op', math) : tr('Случайное целое')) +
    hint(kind === 'calc' ? tr('Слева') : tr('От')) +
    exprUI(e, 'a') +
    hint(kind === 'calc' ? tr('Справа') : tr('До включительно')) +
    exprUI(e, 'b') +
    '</div>'
  );
}
function activeTestUI(e) {
  return row(pick(e, 'target', targets('character'), tr('Персонаж')), storeUI(e));
}
function ruleUI(r, g, i) {
  const active =
    r.left.kind === 'isActive' &&
    r.right?.kind === 'val' &&
    r.right.v === true &&
    ['eq', 'ne'].includes(r.op);

  const t = valueType(r.left) || 'number';
  const ops =
    t === 'number'
      ? { ...(r.left.kind === 'qty' ? { has: tr('Есть в хранилище') } : {}), ...compare }
      : {
          eq: compare.eq,
          ne: compare.ne,
          ...(t === 'string'
            ? {
                contains: tr('Содержит'),
                excludes: tr('Не содержит'),
                hash: tr('Хеш совпадает'),
                notHash: tr('Хеш не совпадает'),
              }
            : {}),
        };
  const hash = ['hash', 'notHash'].includes(r.op);
  return (
    '<div class="nested">' +
    row(
      select(
        active ? 'active' : t,
        { ...types, active: tr('Активное хранилище персонажа') },
        (v) => {
          if (v === 'active') {
            r.left = { kind: 'isActive', target: targets('character')[0]?.[0] || '', store: P.main };
            r.right = val(true);
            r.op = 'eq';
            return;
          }
          r.left = val(blank(v));
          r.right = val(blank(v));
          r.op = 'eq';
        },
        tr('Тип сравнения'),
      ),
      tools(g.children, i),
    ) +
    (active
      ? pick(r.left, 'target', targets('character'), tr('Персонаж')) +
        pick(r, 'op', { eq: tr('Использует'), ne: tr('Не использует') }) +
        storeUI(r.left)
      : exprUI(r, 'left', t, false, () => {
          if (r.op === 'has' && r.left.kind !== 'qty') r.op = 'eq';
        }) +
        pick(r, 'op', ops) +
        (r.op === 'has' ? '' : exprUI(r, 'right', t)) +
        (t === 'string'
          ? row(
              boolChoice(r.sensitive !== false, tr('Учитывать регистр'), (v) => (r.sensitive = v)),
              boolChoice(!!r.trim, tr('Убрать пробелы по краям'), (v) => (r.trim = v)),
            )
          : '') +
        (hash
          ? button(tr('Получить и подставить SHA-256'), 'settings', () => hashDialog(r), 'link')
          : '')) +
    '</div>'
  );
}
function functionUI(a) {
  return (
    section(
      tr('Действия'),
      select(
        a.trigger ? 'trigger' : a.returns || '',
        {
          '': tr('Действие без результата'),
          trigger: tr('Триггер'),
          ...Object.fromEntries(Object.entries(types).map(([k, v]) => [k, tr('Функция') + ' · ' + v])),
        },
        (v) => {
          a.trigger = v === 'trigger';
          a.returns = a.trigger ? '' : v;
          if (a.trigger) a.priority ??= 0;
        },
        tr('Тип действия'),
      ) +
        (a.trigger
          ? field(a, 'priority', tr('Приоритет'), 'number') +
            hint(
              tr(
                'Проверяется после каждого хода. Сначала выполняются триггеры с большим приоритетом. Переход завершает проверку. Аргументы берутся по умолчанию.',
              ),
            )
          : '') +
        (a.returns
          ? hint(
              tr(
                'Завершите все ветви операцией «Вернуть значение». Функция может менять только локальные переменные.',
              ),
            )
          : ''),
    ) +
    inputsUI(a) +
    section(
      tr('Локальные переменные'),
      (a.locals || [])
        .map((x, i) =>
          row(
            field(x, 'name', tr('Имя')),
            select(
              x.type,
              types,
              (v) => {
                x.type = v;
                x.initial = blank(v);
              },
              tr('Тип'),
            ),
            lit(x, 'initial', x.type, tr('В начале')),
            tools(a.locals, i, false),
          ),
        )
        .join('') +
        addBtn(tr('Локальная переменная'), () =>
          (a.locals ??= []).push({ id: uid('local'), name: tr('Итог'), type: 'number', initial: 0 }),
        ),
    )
  );
}
const clockUnits = {
  get minute() {
    return tr('Пропустить минуты');
  },
  get hour() {
    return tr('Пропустить часы');
  },
  get day() {
    return tr('Пропустить дни');
  },
  get next() {
    return tr('Перейти ко времени суток');
  },
  get set() {
    return tr('Установить дату и время');
  },
};
function extraOp(k) {
  const x = current()?.locals?.[0],
    store = P.main,
    id = P.items[0]?.id || '',
    target = P.characters[0]?.id || '';
  return {
    return: { kind: k, value: val(blank(current()?.returns)) },
    local: { kind: k, id: x?.id || '', mode: 'set', value: val(blank(x?.type || 'number')) },
    move: { kind: k, store, id, dest: P.stores[1]?.id || store, value: val(1) },
    active: { kind: k, target, store },
    navigate: { kind: k, to: P.start, mode: 'story' },
    portrait: { kind: k, target, image: recommendedAsset('image')?.id || '' },
    stat: { kind: k, target, stat: ':level', mode: 'sub', value: val(1) },
    clock: { kind: k, unit: 'minute', values: { amount: val(1) } },
  }[k];
}
function extraOpUI(o) {
  const numbers = {
    set: tr('Установить'),
    add: tr('Прибавить'),
    sub: tr('Вычесть'),
    mul: tr('Умножить'),
    div: tr('Разделить'),
  };
  switch (o.kind) {
    case 'return':
      return exprUI(o, 'value', current().returns || 'number');
    case 'local': {
      const a = current().locals || [],
        t = by(a, o.id)?.type || 'number';
      return (
        row(
          select(o.id, named(a), (v) => {
            o.id = v;
            o.mode = 'set';
            o.value = val(blank(by(a, v).type));
          }),
          pick(o, 'mode', t === 'number' ? numbers : { set: tr('Установить') }),
        ) + exprUI(o, 'value', t)
      );
    }
    case 'stat': {
      const t = o.statType || 'number';
      const modes =
        t === 'number'
          ? numbers
          : t === 'string'
            ? {
                set: numbers.set,
                append: tr('Добавить в конец'),
                prepend: tr('Добавить в начало'),
                clear: tr('Очистить текст'),
              }
            : { set: numbers.set };
      return (
        statUI(o) +
        select(
          o.mode,
          modes,
          (v) => {
            o.mode = v;
            if (v === 'clear') o.value = val('');
          },
          tr('Операция'),
        ) +
        (o.mode === 'clear' ? '' : exprUI(o, 'value', t))
      );
    }
    case 'move':
      return (
        pick(o, 'id', targets('item'), tr('Предмет')) +
        row(storeUI(o, 'store', tr('Откуда')), storeUI(o, 'dest', tr('Куда'))) +
        exprUI(o, 'value')
      );
    case 'navigate':
      return (
        pick(o, 'mode', { story: routeNames.story, modal: routeNames.modal }, tr('Режим')) +
        pick(o, 'to', named(P.scenes), tr('Целевая сцена')) +
        hint(
          tr(
            'Переход произойдёт после действий. Первый вызов сцены имеет приоритет над переходом кнопки.',
          ),
        )
      );
    case 'portrait':
      return (
        pick(o, 'target', targets('character'), tr('Персонаж')) +
        portraitThumb(o.image) +
        selectMedia(o, 'image', 'image') +
        (o.image
          ? button(tr('Вернуть портрет из карточки'), 'undo', () => edit(() => (o.image = '')), 'link')
          : hint(tr('Восстановится портрет из карточки с учётом номера портрета.')))
      );
    case 'active':
      return pick(o, 'target', targets('character'), tr('Персонаж')) + storeUI(o);
    case 'clock':
      return (
        select(o.unit, clockUnits, (v) => {
          o.unit = v;
          o.values = Object.fromEntries(
            (v === 'set'
              ? ['year', 'month', 'day', 'hour', 'minute']
              : v === 'next'
                ? ['hour', 'minute']
                : ['amount']
            ).map((k) => [k, val(P.calendar.start[k] ?? 1)]),
          );
        }) +
        Object.keys(o.values)
          .map((k) => hint(timeNames[k] || tr('Количество')) + exprUI(o.values, k))
          .join('')
      );
    default:
      return '';
  }
}

const chosenTemplates = new WeakMap();
function templateEditor(c) {
  const templates = P.characters.filter((x) => x !== c && x.role === 'template');
  if (!templates.length) return '';
  const t = by(templates, chosenTemplates.get(c)) || templates[0];
  const plan = planStats(c, t);
  const canAdd = plan.missing.length > 0 && !plan.conflicts.length;
  const details = plan.conflicts.length
    ? tr('Проверьте названия и типы') + ' · ' + plan.conflicts.join(', ')
    : canAdd
      ? tr('Будут добавлены') + ' · ' + plan.missing.map((r) => by(P.params, r.id).name).join(', ')
      : tr('Все характеристики уже есть');
  return (
    '<div class="nested templateImport">' +
    wrap(
      tr('Шаблон характеристик'),
      '<select' +
        bind((e) => {
          chosenTemplates.set(c, e.value);
          render();
        }, 'change') +
        '>' +
        opts(named(templates), t.id) +
        '</select>',
    ) +
    hint(details) +
    button(
      tr('Добавить недостающие характеристики'),
      'plus',
      () => {
        edit(() => setupCharacter(c, t, true));
        toast(tr('Добавлено характеристик') + ' · ' + plan.missing.length);
      },
      'outline',
      '',
      !canAdd,
    ) +
    '</div>'
  );
}
function portraitThumb(id) {
  const src = previewURL(id);
  return src ? '<img class="portraitThumb" src="' + h(src) + '" alt="">' : '';
}
function portraitEditor(c, nums) {
  const extras = c.portraits || [],
    param = by(P.params, c.portraitParam);
  const choices = () => [
    [1, tr('1 · Основной портрет')],
    ...extras.map((v) => [
      v.number,
      v.number + ' · ' + (assetBy(v.image)?.name || tr('Выберите изображение')),
    ]),
  ];
  const slot = (obj, idx) =>
    '<div class="portraitSlot">' +
    portraitThumb(obj.image) +
    '<div>' +
    (idx < 0
      ? hint(tr('1 · Основной портрет'))
      : row(
          field(obj, 'number', tr('Номер портрета'), 'number', '', () => {
            const start = $('.portraitSelector select');
            if (!start) return;
            const items = choices();
            if (!items.some(([n]) => n === param.initial)) items.unshift(['', tr('— Выберите —')]);
            start.innerHTML = opts(items, param.initial);
          }),
          tool('trash', tr('Удалить вариант'), () =>
            edit(() => {
              if (param && param.id === c.ownPortraitParam && param.initial === obj.number)
                param.initial = 1;
              extras.splice(idx, 1);
            }),
          ),
        )) +
    selectMedia(obj, 'image', 'image') +
    (idx < 0 && obj.image
      ? button(tr('Убрать портрет'), 'trash', () => edit(() => (obj.image = '')), 'link')
      : '') +
    '</div></div>';
  const selector =
    param || c.portraitParam || extras.length
      ? pick(c, 'portraitParam', nums, tr('Параметр выбора портрета')) +
        (param?.type === 'number' && !param.system && param.id === c.ownPortraitParam
          ? row(
              '<div class="portraitSelector">' +
                select(
                  param.initial,
                  choices(),
                  (v) => {
                    if (v) param.initial = Number(v);
                  },
                  tr('В начале'),
                ) +
                '</div>',
              button(tr('Открыть параметр'), 'params', () => go('params', param.id), 'link'),
            )
          : param
            ? button(tr('Открыть параметр'), 'params', () => go('params', param.id), 'link')
            : '') +
        hint(tr('Установите номер через действие. Если номера нет, показывается основной портрет.'))
      : '';
  return section(
    tr('Портреты'),
    slot(c, -1) +
      extras.map(slot).join('') +
      addBtn(tr('Добавить портрет'), () => {
        ensurePortraitParam(c);
        let number = 2;
        const used = new Set(extras.map((v) => v.number));
        while (used.has(number)) number++;
        (c.portraits ??= []).push({ number, image: '' });
      }) +
      selector,
  );
}
function portraitBlockEditor(b) {
  const c = by(P.characters, b.id);
  const n = by(P.params, c?.portraitParam)?.initial;
  const src = c?.portraits?.find((v) => v.number === n)?.image || c?.image;
  return (
    pick(b, 'id', named(P.characters), tr('Персонаж')) +
    (src ? portraitThumb(src) : hint(tr('Выберите портрет в карточке персонажа'))) +
    mediaPlacement(b) +
    (c ? button(tr('Открыть персонажа'), 'characters', () => go('characters', c.id), 'link') : '')
  );
}
function characterUI(c) {
  const nums = named(P.params.filter((p) => p.type === 'number' && !p.system));
  const statOptions = named(P.params.filter((p) => !p.system));

  const owners = P.stores.filter((b) => b.owner === c.id);
  return (
    categoryUI(c) +
    pick(c, 'role', { hero: tr('Игрок'), npc: tr('НПС'), template: tr('Шаблон') }, tr('Роль')) +
    (c.role === 'template'
      ? button(tr('Создать НПС по шаблону'), 'copy', () => create(true), 'outline') +
        hint(tr('Копия получит независимые параметры. Назначьте ей своё хранилище.'))
      : '') +
    portraitEditor(c, nums) +
    section(
      tr('Статус'),
      row(pick(c, 'level', nums, tr('Уровень')), pick(c, 'points', nums, tr('Свободные очки'))) +
        row(
          ...Object.entries({
            showDesc: tr('Описание'),
            showImage: tr('Портрет'),
            showLevel: tr('Уровень'),
            showPoints: tr('Очки'),
          }).map(([k, n]) => boolChoice(c[k], n, (v) => (c[k] = v))),
        ),
    ) +
    section(
      tr('Характеристики'),
      templateEditor(c) +
        c.stats
          .map((r, i) => {
            const p = by(P.params, r.id);
            return fold(
              r,
              'stat',
              p ? (p.name || tr('Без названия')) + ' · ' + types[p.type] : tr('Выберите параметр'),
              select(
                r.id,
                statOptions,
                (v) => {
                  r.id = v;
                  if (by(P.params, v)?.type !== 'number') {
                    r.up = false;
                    r.cost = val(1);
                  }
                },
                tr('Привязанный параметр'),
              ) +
                (p
                  ? row(
                      field(p, 'name', tr('Название'), 'text', '', (input) => {
                        const picker = $('.templateImport');
                        if (picker) picker.outerHTML = templateEditor(c);
                        const card = input.closest('details');
                        card.querySelector('summary > span').textContent =
                          (p.name || tr('Без названия')) + ' · ' + types[p.type];
                        const selected = card.querySelector('select option:checked');
                        if (selected)
                          selected.textContent = new Map(named(P.params.filter((x) => !x.system))).get(
                            p.id,
                          );
                      }),
                      select(p.type, types, (t) => changeParamType(p, t), tr('Тип')),
                    ) +
                    (p.type === 'string'
                      ? field(p, 'initial', tr('В начале'), 'area')
                      : lit(p, 'initial', p.type, tr('В начале')))
                  : '') +
                boolChoice(r.visible, tr('Виден игроку'), (v) => (r.visible = v)) +
                (p?.type === 'number'
                  ? fold(
                      r,
                      'limits',
                      tr('Минимум и максимум'),
                      hint(tr('Минимум')) +
                        exprUI(p, 'min', 'number', true) +
                        hint(tr('Максимум')) +
                        exprUI(p, 'max', 'number', true),
                    ) +
                    boolChoice(r.up, tr('Повышать за очки'), (v) => (r.up = v)) +
                    (r.up ? hint(tr('Стоимость шага +1')) + exprUI(r, 'cost') : '')
                  : '') +
                (p ? button(tr('Открыть параметр'), 'params', () => go('params', p.id), 'link') : ''),
              true,
              tools(c.stats, i, false),
            );
          })
          .join('') +
        row(
          addBtn(tr('Числовая характеристика'), () =>
            c.stats.push({
              id: statParam(c, tr('Характеристика ') + (c.stats.length + 1), 0),
              up: true,
              visible: true,
              cost: val(1),
            }),
          ),
          addBtn(tr('Текстовая характеристика'), () =>
            c.stats.push({
              id: statParam(c, tr('Характеристика ') + (c.stats.length + 1), ''),
              up: false,
              visible: true,
              cost: val(1),
            }),
          ),
          addBtn(tr('Связать параметр'), () =>
            c.stats.push({ id: '', visible: true, up: false, cost: val(1) }),
          ),
        ),
    ) +
    section(
      tr('Хранилища'),
      pick(
        c,
        'active',
        [['', tr('Основное по умолчанию')], ...named(P.stores)],
        tr('Активное в начале'),
      ) +
        owners.map((b) => button(b.name, 'stores', () => go('stores', b.id), 'link')).join('') +
        addBtn(tr('Создать для персонажа'), () => {
          let b = make.stores();
          b.name = tr('Рюкзак · ') + c.name;
          b.owner = c.id;
          P.stores.push(b);
          c.active = b.id;
        }),
    )
  );
}
function stockUI(o) {
  return (
    Object.keys(o.stock)
      .map((id) =>
        row(
          '<b>' + h(by(P.items, id)?.name || id) + '</b>',
          field(o.stock, id, tr('Количество'), 'number'),
          tool('trash', tr('Убрать'), () => edit(() => delete o.stock[id])),
        ),
      )
      .join('') +
    select(
      '',
      [['', tr('Добавить предмет…')], ...named(P.items.filter((i) => !Object.hasOwn(o.stock, i.id)))],
      (id) => {
        if (id) o.stock[id] = 1;
      },
    )
  );
}
function storageUI(o) {
  return (
    categoryUI(o) +
    pick(o, 'owner', [['', tr('Нет владельца')], ...named(P.characters)], tr('Владелец')) +
    section(
      tr('Ограничения'),
      Object.entries(limits)
        .map(([k, n]) => hint(n) + exprUI(o, k, 'number', true))
        .join(''),
    ) +
    section(tr('В начале игры'), stockUI(o))
  );
}
function itemExtras(o) {
  return (
    categoryUI(o) +
    row(
      field(o, 'weight', tr('Вес единицы'), 'number'),
      field(o, 'volume', tr('Объём единицы'), 'number'),
      boolChoice(o.currency, tr('Валюта'), (v) => (o.currency = v)),
    ) +
    section(
      tr('Цены'),
      o.prices
        .map((p, i) =>
          row(
            field(p, 'amount', tr('Цена'), 'number'),
            pick(p, 'id', named(P.items.filter((i) => i.currency)), tr('Валюта')),
            tools(o.prices, i, false),
          ),
        )
        .join('') +
        addBtn(tr('Цена'), () =>
          o.prices.push({
            id: P.items.find((i) => i.currency && !o.prices.some((x) => x.id === i.id))?.id || '',
            amount: 1,
          }),
        ),
    ) +
    fold(
      o,
      'stock',
      tr('Количество по хранилищам'),
      P.stores.map((b) => fieldProxy(b.stock, o.id, b.name)).join(''),
    )
  );
}
function fieldProxy(obj, key, name, def = 0) {
  const x = { v: obj[key] ?? def };
  return field(x, 'v', name, 'number', '', () => (obj[key] = x.v));
}
function calendarUI() {
  const c = P.calendar;
  return fold(
    c,
    'calendar',
    tr('Игровое время и календарь'),
    hint(
      tr(
        'Действия и функции находятся в категории «Время». Длина недели и года задаётся списками ниже.',
      ),
    ) +
      row(
        field(c, 'minutes', tr('Минут в часе'), 'number'),
        field(c, 'hours', tr('Часов в сутках'), 'number'),
      ) +
      section(
        tr('Начало игры'),
        row(...Object.keys(c.start).map((k) => field(c.start, k, timeNames[k], 'number'))),
      ) +
      section(
        tr('Дни недели'),
        c.week.map((n, i) => row(field(c.week, i, String(i + 1)), tools(c.week, i, false))).join('') +
          addBtn(tr('День недели'), () => c.week.push(tr('Новый день'))),
      ) +
      section(
        tr('Месяцы'),
        boolChoice(
          c.leap,
          tr('Добавлять день ко второму месяцу в високосный год'),
          (v) => (c.leap = v),
        ) +
          c.months
            .map((m, i) =>
              row(
                field(m, 'name', String(i + 1)),
                field(m, 'days', tr('Дней'), 'number'),
                tools(c.months, i),
              ),
            )
            .join('') +
          addBtn(tr('Месяц'), () => c.months.push({ name: tr('Новый месяц'), days: 30 })),
      ),
  );
}
function tradeUI(b) {
  const ordered = (list, options) =>
    list.map((v, i) => row(pick(list, i, options, String(i + 1)), tools(list, i, false))).join('') +
    addBtn(tr('Добавить'), () => list.push(options.find(([id]) => !list.includes(id))?.[0] || ''));
  return (
    boolChoice(b.free, tr('Перемещение без оплаты'), (v) => (b.free = v)) +
    row(storeUI(b, 'player', tr('У игрока')), storeUI(b, 'vendor', tr('У второй стороны'))) +
    row(
      boolChoice(b.buy, b.free ? tr('Брать') : tr('Покупать'), (v) => (b.buy = v)),
      boolChoice(b.sell, b.free ? tr('Отдавать') : tr('Продавать'), (v) => (b.sell = v)),
    ) +
    (b.free
      ? ''
      : row(
          field(b, 'buyRate', tr('Коэффициент покупки'), 'number'),
          field(b, 'sellRate', tr('Коэффициент продажи'), 'number'),
        ) +
        section(
          tr('Валюты'),
          hint(tr('Пустой список разрешает все валюты.')) +
            ordered(b.currencies, named(P.items.filter((i) => i.currency))),
        ) +
        ['player', 'vendor']
          .map((k) =>
            section(
              k === 'player' ? tr('Игрок') : tr('Торговец'),
              hint(tr('Списывать сверху вниз')) +
                ordered(b[k + 'Pay'], targets('store')) +
                storeUI(b, k + 'Till', tr('Выручка поступает сюда')),
            ),
          )
          .join(''))
  );
}
const blockNames = {
  get portrait() {
    return tr('Портрет персонажа');
  },
  get button() {
    return tr('Кнопка');
  },
  get grid() {
    return tr('Группа кнопок');
  },
  get bundle() {
    return tr('Группа контента');
  },
  get sample() {
    return tr('Случайная выборка');
  },
  get computed() {
    return tr('Вычисляемое значение');
  },
  get status() {
    return tr('Статус персонажа');
  },
  get trade() {
    return tr('Торговля / обмен');
  },
  get input() {
    return tr('Поле ввода');
  },
  get text() {
    return tr('Текст');
  },
};
function createBlock(kind) {
  const base = { kind, when: group() },
    vendor = P.stores[1]?.id || P.main;
  if (kind === 'button') {
    const c = choice(tr('Новая кнопка'));
    delete c.visible;
    delete c.group;
    return { ...base, ...c };
  }
  if (kind === 'grid' || kind === 'bundle')
    return { ...base, blocks: [], name: '', columns: 2, style: '' };
  if (kind === 'sample')
    return { ...base, blocks: [], key: uid('roll'), count: 1, ordered: false, reroll: true };
  if (kind === 'computed') return { ...base, type: 'number', value: val(), name: '' };
  if (kind === 'portrait')
    return {
      ...base,
      id: P.characters.find((c) => c.image)?.id || P.characters[0]?.id || '',
      size: '50',
      align: 'center',
    };
  if (kind === 'status') return { ...base, id: P.characters[0]?.id || '', allow: true };
  if (kind === 'trade')
    return {
      ...base,
      player: P.main,
      vendor,
      playerPay: [P.main],
      vendorPay: [vendor],
      playerTill: P.main,
      vendorTill: vendor,
      buyRate: 1,
      sellRate: 0.5,
      buy: true,
      sell: true,
      currencies: [],
      free: false,
    };
  if (kind === 'input')
    return {
      ...base,
      id: P.params.find((p) => !p.system)?.id || '',
      key: uid('field'),
      save: P.params.some((p) => !p.system),
      type: 'number',
      initial: 0,
      label: '',
      placeholder: '',
      maxLength: 120,
      required: false,
      multiline: false,
      confirm: [],
    };
  if (kind === 'text') return block();
  return makeMedia(kind, recommendedAsset(kind)?.id || '');
}
function blockBody(b) {
  switch (b.kind) {
    case 'button':
      return (
        field(b, 'name', tr('Подпись')) +
        stylePick(b) +
        routeEditor(b) +
        boolChoice(b.submit !== false, tr('Принять поля перед нажатием'), (v) => (b.submit = v)) +
        condUI(b.enabled, tr('Доступность')) +
        section(tr('Действия'), callsUI(b.calls, true))
      );
    case 'sample':
      return (
        field(b, 'count', tr('Сколько показать'), 'number') +
        row(
          boolChoice(b.ordered, tr('Исходный порядок'), (v) => (b.ordered = v)),
          boolChoice(b.reroll, tr('Заново при входе'), (v) => (b.reroll = v)),
        ) +
        contentUI(b)
      );
    case 'grid':
      return field(b, 'name', tr('Заголовок')) + row(columns(b), stylePick(b)) + contentUI(b);
    case 'bundle':
      return field(b, 'name', tr('Заголовок')) + contentUI(b);
    case 'computed':
      return (
        row(
          field(b, 'name', tr('Подпись')),
          select(
            b.type,
            types,
            (v) => {
              b.type = v;
              b.value = val(blank(v));
            },
            tr('Тип'),
          ),
        ) + exprUI(b, 'value', b.type)
      );
    case 'portrait':
      return portraitBlockEditor(b);
    case 'status':
      return (
        pick(b, 'id', named(P.characters), tr('Персонаж')) +
        boolChoice(b.allow, tr('Разрешить повышение'), (v) => (b.allow = v))
      );
    case 'trade':
      return tradeUI(b);
    case 'input':
      return inputUI(b);
    case 'text':
      return rich(b);
    default:
      return mediaEditor(b);
  }
}
function contentUI(s) {
  const names = { ...blockNames, ...kinds };
  const add = (k) => {
    const b = createBlock(k);
    edit(() => s.blocks.push(b));
  };
  const cards = s.blocks
    .map(
      (b, i) =>
        '<div class="sceneCard" data-kind="' +
        h(b.kind) +
        '">' +
        fold(
          b,
          'content',
          i +
            1 +
            '. ' +
            names[b.kind] +
            (['portrait', 'status'].includes(b.kind)
              ? ' · ' + (by(P.characters, b.id)?.name || tr('Персонаж'))
              : b.name || b.label
                ? ' · ' + (b.name || b.label)
                : b.text
                  ? ' · ' + b.text.slice(0, 42)
                  : ''),
          (s.kind === 'sample' ? fieldProxy(b, 'weight', tr('Вес выборки'), 1) : '') +
            blockBody(b) +
            condUI(b.when, tr('Видимость')),
          s.blocks.length < 5 || i === s.blocks.length - 1,
          tools(s.blocks, i),
        ) +
        '</div>',
    )
    .join('');
  return section(
    s.kind ? tr('Внутри группы') : tr('Содержимое сцены'),
    cards +
      '<div class="flat blockAdd">' +
      (s.kind !== 'grid' ? addBtn(tr('Текст'), () => s.blocks.push(block())) : '') +
      addBtn(tr('Кнопка'), () => s.blocks.push(createBlock('button'))) +
      (s.kind !== 'grid'
        ? button(
            tr('Добавить блок'),
            'plus',
            (el) =>
              menu(
                el,
                Object.entries(names).map(([k, n]) => [n, kindIcons[k] || 'edit', () => add(k)]),
              ),
            'accent',
          )
        : '') +
      '</div>',
  );
}
