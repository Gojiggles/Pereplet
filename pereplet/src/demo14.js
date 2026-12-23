// Authoring helper only. The game receives regular actions, choices, and scenes.
function addSubscenes(p) {
  upgrade(p);
  const option = (name, mode, to = '', calls = []) => ({ ...choice(name, to, calls), mode });
  const flag = (id) => ({
    ...group(),
    children: [{ kind: 'rule', left: ref('giftTaken'), op: 'eq', right: val(id) }],
  });
  const add = (id, name, ops, when = group()) =>
    p.actions.push({ ...make.actions(), id, name, cat: 'Мир / Проводница', ops, when });
  const note = (text) => ({ kind: 'say', text });
  p.params.splice(
    p.params.findIndex((x) => x.system),
    0,
    {
      ...make.params(),
      id: 'giftTaken',
      name: 'Зелье проводницы получено',
      cat: 'Путешествие',
      type: 'boolean',
      initial: false,
    },
    { ...make.params(), id: 'talks', name: 'Встречи с Ивой', cat: 'Путешествие' }
  );
  add('meetGuide', 'Поприветствовать Иву', [{ kind: 'param', mode: 'add', id: 'talks', value: val(1) }]);
  add('leaveGuide', 'Попрощаться с Ивой', [note('Ива кивает на прощание.')]);
  add(
    'takeFlask',
    'Получить зелье',
    [
      { kind: 'item', mode: 'add', id: 'flask', value: val(1) },
      { kind: 'param', mode: 'set', id: 'giftTaken', value: val(true) },
      note('В рюкзаке стало на одно зелье больше.'),
    ],
    flag(false)
  );
  add('shutBag', 'Закрыть сумку', [note('Латунная пряжка защёлкнулась.')]);
  const guide = {
    ...make.scenes(),
    name: 'Проводница Ива',
    id: 'guide',
    x: 310,
    y: 588,
    enter: ['meetGuide'],
    exit: ['leaveGuide'],
    blocks: [
      { ...imageBlock('rcamp'), kind: 'animation' },
      block('— В лагере ещё горит огонь. Хочешь, провожу? До темноты как раз успеем.'),
      {
        ...block('Ива снимает с плеча тяжёлую сумку.\n— А если пойдёшь один, возьми кое-что в дорогу.'),
        when: flag(false),
      },
      { ...block('— Зелье береги до встречи со стражем.'), when: flag(true) },
    ],
    choices: [
      option('Заглянуть в сумку', 'modal', 'bag'),
      option('Пойти с Ивой в лагерь', 'story', 'camp'),
      option('Попрощаться', 'close'),
    ],
  };
  const bag = {
    ...make.scenes(),
    name: 'Дорожная сумка',
    id: 'bag',
    x: 620,
    y: 588,
    exit: ['shutBag'],
    blocks: [
      {
        ...block('В кармашке лежит флакон из алого стекла. На пробке выжжена маленькая звезда.'),
        when: flag(false),
      },
      { ...block('Кармашек пуст. Зелье уже у тебя.'), when: flag(true) },
    ],
    choices: [
      { ...option('Взять зелье', 'stay', '', ['takeFlask']), style: 'pine', visible: flag(false) },
      option('Вернуться к Иве', 'close'),
      option('Закончить разговор', 'closeAll'),
      option('Отправиться в лагерь', 'story', 'camp'),
    ],
  };
  p.scenes.push(guide, bag);
  by(p.scenes, 'road').choices.push({
    ...option('Окликнуть проводницу', 'modal', 'guide'),
    style: 'sky',
  });
  const from = {
    ...group(),
    mode: 'any',
    children: ['guide', 'bag'].map((id) => ({
      kind: 'rule',
      left: ref('sys_subscene'),
      op: 'eq',
      right: { kind: 'scene', id },
    })),
  };
  by(p.scenes, 'camp').blocks.push({
    ...block('Ива довела тебя до костра. В журнале осталась отметка «⟦sys_subscene⟧».'),
    when: from,
  });
  return p;
}
