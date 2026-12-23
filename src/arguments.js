// Local definitions are scoped to one action. Only explicit overrides live on a call.
const localInputs = () => (area === 'actions' ? current()?.inputs || [] : []);
const localList = (t) => named(localInputs().filter((x) => !t || x.type === t));
const boolChoice = (value, title, fn) =>
  select(value, { true: tr('Да'), false: tr('Нет') }, (v) => fn(v === 'true'), title);
function editDefinition(a, input, type) {
  const remove = !type;
  const bound = [];
  function scan(o) {
    if (!o || typeof o !== 'object') return;
    if (o.id === a.id && o.args && Object.hasOwn(o.args, input.id)) bound.push(o);
    Object.values(o).forEach(scan);
  }
  // Only traverse model records. Asset bytes never enter this walk.
  for (const list of [P.items, P.actions, P.scenes, P.sidebar, P.rightbar]) scan(list);
  const promptText = remove ? tr('Удалить аргумент') : tr('Изменить тип аргумента');
  if (
    (remove || bound.length) &&
    !confirm(
      promptText +
        ' «' +
        input.name +
        '»? ' +
        tr('Будут сброшены значения в вызовах') +
        ' · ' +
        bound.length +
        '. ' +
        tr('Проверьте операции и условия действия.')
    )
  )
    return render();
  edit(() => {
    for (const call of bound) delete call.args[input.id];
    if (remove) a.inputs.splice(a.inputs.indexOf(input), 1);
    else {
      input.type = type;
      input.initial = blank(type);
    }
  });
}
function inputsUI(a) {
  const defs = a.inputs || [];
  return section(
    tr('Входные аргументы'),
    hint(tr('Задайте имя, тип и значение по умолчанию. В каждом вызове можно указать своё значение.')) +
      defs
        .map(
          (x, i) =>
            '<div class="argDef">' +
            row(
              field(x, 'name', tr('Имя аргумента')),
              tool('trash', tr('Удалить аргумент'), () => editDefinition(a, x))
            ) +
            row(
              wrap(
                tr('Тип'),
                '<select' +
                  bind((el) => editDefinition(a, x, el.value), 'change') +
                  '>' +
                  opts(Object.entries(types), x.type) +
                  '</select>'
              ),
              lit(x, 'initial', x.type, tr('По умолчанию'))
            ) +
            '</div>'
        )
        .join('') +
      addBtn(tr('Добавить аргумент'), () => {
        (a.inputs ??= []).push({
          id: uid('arg'),
          name: tr('Аргумент') + ' ' + (defs.length + 1),
          type: 'number',
          initial: 0,
        });
      })
  );
}
function actionPicker(call, title = '') {
  return select(
    call.id,
    named(P.actions),
    (id) => {
      call.id = id;
      delete call.args;
    },
    title
  );
}
function bindingsUI(call, attach = () => {}) {
  const a = by(P.actions, call.id);
  if (!a) return '';
  const data = call.args || {};
  const result = (a.inputs || [])
    .map((x) => {
      const inherited = !Object.hasOwn(data, x.id);
      const target = inherited ? { [x.id]: val(x.initial) } : data;
      function persist() {
        data[x.id] = target[x.id];
        call.args = data;
        attach();
      }
      return (
        '<div class="argValue" data-arg="' +
        h(x.id) +
        '"><div class="argTitle"><b>' +
        h(x.name) +
        '</b>' +
        button(
          tr('По умолчанию') +
            ' · ' +
            String(x.type === 'boolean' ? (x.initial ? tr('Да') : tr('Нет')) : x.initial).slice(0, 32),
          'undo',
          () =>
            edit(() => {
              delete data[x.id];
            }),
          'link',
          tr('Вернуть значение по умолчанию')
        ) +
        '</div>' +
        exprUI(target, x.id, x.type, false, persist) +
        '</div>'
      );
    })
    .join('');
  const stale = Object.keys(data).filter((k) => !a.inputs?.some((x) => x.id === k));
  return (
    result +
    (stale.length
      ? button(
          tr('Удалить лишние аргументы'),
          'trash',
          () => edit(() => stale.forEach((k) => delete data[k])),
          'link danger'
        )
      : '')
  );
}
function callsUI(list, choice = false) {
  return (
    list
      .map((value, i) => {
        const call = typeof value === 'string' ? { id: value } : value;
        const attach = () => {
          list[i] = call;
        };
        const pick = select(call.id, named(P.actions), (id) => {
          list[i] = call.required ? { id, required: true } : id;
        });
        const bindings = bindingsUI(call, attach);
        const guard = choice
          ? '<label class="guard"><input type="checkbox" ' +
            (call.required ? 'checked' : '') +
            bind(
              (e) =>
                edit(() => {
                  call.required = e.checked;
                  attach();
                }),
              'change'
            ) +
            '>' +
            h(tr('Отменить выбор, если действие недоступно')) +
            '</label>'
          : '';
        const body = row(pick, tools(list, i, false)) + bindings + guard;
        return bindings || guard ? '<div class="callEntry">' + body + '</div>' : body;
      })
      .join('') + addBtn(tr('Добавить действие'), () => list.push(P.actions[0]?.id || ''))
  );
}
function inputUI(b) {
  const p = by(P.params, b.id);
  const targets = named(P.params.filter((p) => !p.system));
  return (
    pick(b, 'id', targets, tr('Записать в параметр')) +
    (!targets.length ? hint(tr('Создайте обычный параметр в разделе «Параметры».')) : '') +
    field(b, 'label', tr('Подпись поля'), 'text', p?.name || '') +
    (p?.type === 'number'
      ? boolChoice(!!b.integer, tr('Только целые числа'), (v) => (b.integer = v))
      : p?.type === 'string'
        ? field(b, 'placeholder', tr('Подсказка внутри поля')) +
          row(
            boolChoice(b.multiline, tr('Несколько строк'), (v) => (b.multiline = v)),
            field(b, 'maxLength', tr('Длина текста'), 'number')
          ) +
          boolChoice(b.required, tr('Обязательное поле'), (v) => (b.required = v))
        : '') +
    hint(
      tr(
        'Тип и начальное значение берутся из параметра. «Применить» обновляет сцену. Выборы могут принимать ввод до выполнения действий.'
      )
    )
  );
}
