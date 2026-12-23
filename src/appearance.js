// Author-facing presentation controls. No CSS or scripting in the project format.
let editRight = false;
const views = {
  get value() {
    return tr('Значение');
  },
  get bar() {
    return tr('Полоса');
  },
  get points() {
    return tr('Пункты');
  },
};
function showParam(b) {
  const numeric = by(P.params, b.id)?.type === 'number';
  return (
    '<div class="displayRow">' +
    row(
      select(
        b.id,
        ps(),
        (id) => {
          b.id = id;
          if (by(P.params, id)?.type !== 'number') b.view = 'value';
        },
        tr('Параметр')
      ),
      pick(b, 'view', numeric ? views : { value: tr('Значение') }, tr('Отображение'))
    ) +
    (b.view === 'bar'
      ? field(b, 'color', tr('Цвет полосы'), 'color') +
        hint(tr('Границы берутся из параметра. По умолчанию от 0 до 100.'))
      : b.view === 'points'
        ? row(
            field(b, 'symbol', tr('Символ')),
            field(b, 'step', tr('Единиц за пункт'), 'number'),
            field(b, 'color', tr('Цвет'), 'color')
          ) +
          hint(tr('При шаге 2 значение 6 даёт три символа. После 100 символов выводится количество.'))
        : '') +
    '</div>'
  );
}
function paramGroup(b) {
  const categories = [...new Set(P.params.filter((p) => !p.system).map((p) => p.cat))];
  if (b.cat !== null && !categories.includes(b.cat)) categories.push(b.cat);
  const mode = select(
    b.manual ? 'manual' : b.cat === null ? 'all' : String(categories.indexOf(b.cat)),
    [
      ['manual', tr('Выбрать вручную')],
      ['all', tr('Все пользовательские')],
      ...categories.map((c, i) => [String(i), c || tr('Без категории')]),
    ],
    (v) => {
      b.manual = v === 'manual';
      b.cat = v === 'all' || b.manual ? null : categories[Number(v)];
    },
    tr('Состав группы')
  );
  const eligible = P.params
    .filter((x) => !x.system && (b.cat === null || b.cat === x.cat))
    .sort((a, b) => a.order - b.order);
  return (
    row(field(b, 'name', tr('Заголовок')), mode) +
    (b.manual
      ? b.rows
          .map((r, i) =>
            fold(
              r,
              'param',
              objectName(by(P.params, r.id)) || tr('Выберите параметр'),
              showParam(r),
              false,
              tools(b.rows, i)
            )
          )
          .join('') +
        addBtn(tr('Параметр в группу'), () => {
          const r = appearance(
            (P.params.find((p) => !b.rows.some((x) => x.id === p.id)) || P.params[0]).id
          );
          b.rows.push(r);
          folds.set(r, { param: true });
        })
      : hint(
          tr(
            'Все значения выбранной категории обновляются автоматически. Для отдельных полос и пунктов выберите ручной состав.'
          )
        ) +
        button(
          tr('Настроить по отдельности'),
          'edit',
          () =>
            edit(() => {
              b.rows = eligible.map((x) => appearance(x.id));
              b.manual = true;
            }),
          'link'
        ))
  );
}
function backgroundUI(o, global = false) {
  return fold(
    o,
    'bg',
    global ? tr('Общий фон') : o.background ? tr('Фон сцены · свой') : tr('Фон сцены · общий'),
    (o.background
      ? '<img class="backdropPreview" src="' +
        previewURL(o.background) +
        '">' +
        button(
          global ? tr('Оставить цвет') : tr('Вернуть общий фон'),
          'trash',
          () => edit(() => (o.background = '')),
          'link'
        )
      : '') +
      selectMedia(o, 'background', 'image') +
      (global
        ? field(o, 'shade', tr('Затемнение цветом фона · 0–100 %'), 'number')
        : hint(tr('Без изображения применяется общий фон проекта.')))
  );
}
function stylePick(o, k = 'style', title = tr('Стиль кнопки'), fallback = tr('По умолчанию')) {
  return select(o[k] || '', [['', fallback], ...named(P.styles)], (v) => (o[k] = v), title);
}
function styleUses(id) {
  return [...P.sidebar, ...P.rightbar, ...P.scenes.flatMap((s) => [...s.groups, ...s.choices])].filter(
    (x) => x.style === id
  );
}
function previewStyles() {
  for (const b of document.querySelectorAll('.stylePreview')) {
    const a = by(P.styles, b.dataset.preset);
    if (!a) continue;
    Object.assign(b.style, {
      background: a.bg,
      color: a.fg,
      border: a.border + 'px solid ' + a.outline,
      borderRadius: { square: '0px', round: '8px', soft: '16px', pill: '999px' }[a.shape],
      boxShadow: a.shadow ? '0 3px ' + a.shadow + 'px ' + a.shade : 'none',
    });
    b.textContent = a.name || tr('Пример кнопки');
  }
}
function stylesUI() {
  const add = (a) => {
    edit(() => {
      P.styles.push(a);
      folds.set(a, { style: true });
    });
    document.querySelector('[data-preset="' + a.id + '"]')?.scrollIntoView({ block: 'center' });
  };
  return section(
    tr('Стили кнопок'),
    stylePick(P, 'defaultStyle', tr('Общий стиль'), tr('Цвет из оформления')) +
      P.styles
        .map((a) =>
          fold(
            a,
            'style',
            a.name,
            '<div class="styleExample"><span class="stylePreview" data-preset="' +
              a.id +
              '"></span></div>' +
              field(a, 'name', tr('Название стиля')) +
              row(
                field(a, 'bg', tr('Заливка'), 'color'),
                field(a, 'fg', tr('Текст'), 'color'),
                pick(
                  a,
                  'shape',
                  {
                    square: tr('Прямая'),
                    round: tr('Скруглённая'),
                    soft: tr('Мягкие углы'),
                    pill: tr('Овальная'),
                  },
                  tr('Форма')
                )
              ) +
              row(
                field(a, 'outline', tr('Контур'), 'color'),
                field(a, 'border', tr('Ширина · 0–10 px'), 'number')
              ) +
              row(
                field(a, 'shade', tr('Тень'), 'color'),
                field(a, 'shadow', tr('Размытие · 0–40 px'), 'number')
              ) +
              row(
                button(
                  tr('Копировать'),
                  'copy',
                  () => add({ ...a, id: uid('b'), name: a.name + tr(' · копия') }),
                  'link'
                ),
                button(
                  tr('Удалить стиль'),
                  'trash',
                  () => {
                    const used = styleUses(a.id);
                    if (
                      confirm(
                        tr('Удалить стиль «') +
                          a.name +
                          tr('»? Кнопки с этим стилем вернутся к общему оформлению.')
                      )
                    )
                      edit(() => {
                        for (const x of used) x.style = '';
                        if (P.defaultStyle === a.id) P.defaultStyle = '';
                        P.styles.splice(P.styles.indexOf(a), 1);
                      });
                  },
                  'link danger'
                )
              )
          )
        )
        .join('') +
      button(
        tr('Новый стиль'),
        'plus',
        () => add(stylePreset(tr('Стиль ') + (P.styles.length + 1), P.theme.btn)),
        'add'
      )
  );
}
const columns = (o, inherit = false) =>
  select(
    String(o.columns),
    [
      ...(inherit ? [['0', tr('Как в сцене')]] : []),
      ...Array.from({ length: 9 }, (_, i) => [String(i + 1), String(i + 1)]),
    ],
    (v) => (o.columns = Number(v)),
    tr('Кнопок в ряду')
  );
function groupsUI(s) {
  return section(
    tr('Раскладка кнопок'),
    columns(s) +
      hint(
        tr(
          'Сначала идут выборы без блока. Остальные расположены по блокам в порядке списка. Пустое название скрывает заголовок.'
        )
      ) +
      s.groups
        .map((g, i) => {
          const count = s.choices.filter((c) => c.group === g.id).length;
          const swap = (j) => () =>
            edit(() => ([s.groups[i], s.groups[j]] = [s.groups[j], s.groups[i]]));
          return fold(
            g,
            'group',
            (g.name || tr('Без заголовка')) + ' · ' + count,
            field(g, 'name', tr('Заголовок блока')) +
              row(columns(g, true), stylePick(g)) +
              condUI(g.when, tr('Видимость блока')) +
              addBtn(tr('Выбор в этот блок'), () => s.choices.push({ ...choice(), group: g.id })),
            false,
            '<div class="tools">' +
              tool('up', tr('Переместить выше'), swap(i - 1), !i) +
              tool('down', tr('Переместить ниже'), swap(i + 1), i === s.groups.length - 1) +
              tool('trash', tr('Удалить блок'), () => {
                if (count && !confirm(tr('Убрать блок и сохранить его выборы без группы?'))) return;
                edit(() => {
                  for (const c of s.choices) if (c.group === g.id) c.group = '';
                  s.groups.splice(i, 1);
                });
              }) +
              '</div>'
          );
        })
        .join('') +
      addBtn(tr('Блок кнопок'), () => {
        const g = choiceGroup(tr('Блок ') + (s.groups.length + 1));
        folds.set(g, { group: true });
        s.groups.push(g);
      })
  );
}
function categoryUI(o) {
  const names = [...new Set(P[area].filter((x) => !x.system && x.cat).map((x) => x.cat))];
  return wrap(
    tr('Категория'),
    tr(
      '<input type="text" list="knownCats" class="catField" placeholder="Например, Герой / Магия" value="'
    ) +
      h(o.cat) +
      '"' +
      bind((e) => {
        edit(() => (o.cat = e.value), false, e);
      }, 'input') +
      bind(() => {
        revealFolder(o);
        $('#entries').innerHTML = entries();
        filter();
        revealSelection();
      }, 'change') +
      '><datalist id="knownCats">' +
      opts(names.map((c) => [c, c])) +
      '</datalist>'
  );
}
