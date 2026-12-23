// This factory only assembles ordinary editable project records. Exported games
// use exactly the same interpreter as every other project.
function trainingProject() {
  const p = fresh();
  p.title = tr('Тренировочный двор');
  p.ifid =
    uiLang === 'en' ? '60D8A3CD-E831-45D4-B4B8-41A8646A54C7' : '5BBFE2D8-61EA-44D7-AB25-01C89F8FC6CB';
  const arg = (id) => ({ kind: 'arg', id });
  const def = (id, name, initial) => ({ id, name, initial, type: typeof initial });
  const param = (id, name, initial, min = null, max = null) => ({
    ...make.params(),
    ...def(id, name, initial),
    min,
    max,
  });
  const stamina = param('stamina', tr('Выносливость'), 30, val(0), val(30));
  p.params.unshift(
    stamina,
    param('hero', tr('Имя'), tr('Следопыт')),
    param('hits', tr('Удары'), 0),
    param('count', tr('Ударов в серии'), 3, val(1), val(6)),
    param('verbose', tr('Подробный отчёт'), true)
  );
  const when = (left, op, right) => ({ ...group(), children: [{ kind: 'rule', left, op, right }] });
  const update = (id, mode, value) => ({ kind: 'param', id, mode, value });
  const cost = def('cost', tr('Стоимость'), 5);
  const spend = {
    ...make.actions(),
    id: 'spend',
    name: tr('Потратить выносливость'),
    desc: tr('Один удар. Кнопка передаёт стоимость, название приёма и признак вывода сообщения.'),
    inputs: [cost, def('move', tr('Приём'), tr('Удар')), def('show', tr('Показать расход'), true)],
    when: when(ref('stamina'), 'ge', arg('cost')),
    ops: [
      update('stamina', 'sub', arg('cost')),
      update('hits', 'add', val(1)),
      {
        kind: 'if',
        when: when(arg('show'), 'eq', val(true)),
        yes: [{ kind: 'say', text: tr('⟦hero⟧ · ⟦@move⟧. Расход — ⟦@cost⟧. Осталось — ⟦stamina⟧.') }],
        no: [],
      },
    ],
  };
  const combo = {
    ...make.actions(),
    id: 'combo',
    name: tr('Серия ударов'),
    desc: tr(
      'Сначала проверяем стоимость всей серии. На каждом повторе вызываем действие одного удара.'
    ),
    inputs: [def('times', tr('Повторения'), 3), def('unit', tr('Расход за удар'), 5)],
    when: when(ref('stamina'), 'ge', { kind: 'calc', op: 'mul', a: arg('times'), b: arg('unit') }),
    ops: [
      {
        kind: 'repeat',
        count: arg('times'),
        ops: [
          {
            kind: 'call',
            id: 'spend',
            args: { cost: arg('unit'), move: val(tr('Удар в серии')), show: ref('verbose') },
          },
        ],
      },
    ],
  };
  const rest = {
    ...make.actions(),
    id: 'rest',
    name: tr('Перевести дух'),
    ops: [update('stamina', 'set', val(30))],
  };
  p.actions = [spend, combo, rest];
  p.sidebar = [
    { kind: 'param', ...appearance('stamina', 'bar'), when: group() },
    ...['hits', 'count'].map((id) => ({ kind: 'param', ...appearance(id), when: group() })),
    { kind: 'action', id: 'rest', name: rest.name, when: group(), enabled: group() },
  ];
  const strike = (name, v) =>
    choice(name + ' · −' + v, '', [
      { id: 'spend', required: true, args: { cost: val(v), move: val(name), show: ref('verbose') } },
    ]);
  const yard = {
    ...make.scenes(),
    id: 'yard',
    x: 0,
    name: tr('У манекена'),
    blocks: [
      block(
        tr(
          '⟦hero⟧, перед тобой тренировочный манекен. Лёгкий и сильный удары вызывают одно действие с разной стоимостью.'
        )
      ),
      block(
        tr(
          'В серии ⟦count⟧ уд. по 5 единиц выносливости. Можешь изменить имя и длину серии в настройках тренировки.'
        )
      ),
    ],
    choices: [
      strike(tr('Лёгкий удар'), 5),
      strike(tr('Сильный удар'), 12),
      choice(tr('Выполнить серию'), '', [
        { id: 'combo', required: true, args: { times: ref('count'), unit: val(5) } },
      ]),
      { ...choice(tr('Настроить тренировку'), 'setup'), mode: 'modal' },
    ],
  };
  const field = (id, label = '') => ({
    kind: 'input',
    id,
    label,
    placeholder: '',
    maxLength: 32,
    integer: id === 'count',
    multiline: false,
    required: id === 'hero',
    when: group(),
  });
  const setup = {
    ...make.scenes(),
    id: 'setup',
    x: 340,
    name: tr('Настройка тренировки'),
    blocks: [field('hero', tr('Как тебя зовут?')), field('count'), field('verbose')],
    choices: [
      { ...choice(tr('Принять и вернуться')), mode: 'close' },
      { ...choice(tr('Отменить ввод')), mode: 'close', submit: false },
    ],
  };
  p.scenes = [yard, setup];
  p.start = yard.id;
  return p;
}
