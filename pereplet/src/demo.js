function demo() {
  let p = fresh();
  p.params = [];
  p.sidebar = defaultPanel();
  p.version = 2;
  delete p.assets;
  p.title = 'Огни перевала';
  p.ifid = 'B5C1FC4D-28A1-4E7A-9CB4-6521A657F234';
  p.scenes = [];
  const stat = (id, name, v, cat, view = 'value', max = null, color = '#72b7ff') =>
    p.params.push({
      ...make.params(),
      id,
      name,
      initial: v,
      cat,
      view,
      type: typeof v,
      min: typeof v === 'number' ? val() : null,
      max,
      color,
      order: p.params.length,
    });
  stat('hp', 'Здоровье', 68, 'Состояние', 'bar', ref('cap'), '#ee717c');
  stat('mp', 'Мана', 30, 'Состояние', 'bar', val(30), '#7a9dff');
  stat('cap', 'Предел здоровья', 100, '', 'hidden');
  stat('power', 'Сила', 4, 'Герой');
  stat('skill', 'Владение мечом', 1, 'Герой');
  stat('role', 'Ремесло', 'Следопыт', 'Герой');
  stat('wins', 'Страж побеждён', false, '', 'hidden');
  stat('enemy', 'Здоровье стража', 0, '', 'hidden');
  stat('damage', 'Урон', 0, '', 'hidden');
  const rule = (id, op, b = 0, item = false) => ({
    kind: 'rule',
    left: item ? { kind: 'qty', id } : ref(id),
    op,
    right: val(b),
  });
  const all = (...children) => ({ ...group(), children });
  const set = (id, v, mode = 'set') => ({
    kind: 'param',
    id,
    mode,
    value: typeof v === 'object' ? v : val(v),
  });
  const add = (id, v) => set(id, v, 'add'),
    sub = (id, v) => set(id, v, 'sub'),
    say = (text) => ({ kind: 'say', text });
  const item = (id, mode = 'add') => ({ kind: 'item', mode, id, value: val(1) });
  const action = (id, name, ops, when = group(), desc = '') =>
    p.actions.push({ id, name, ops, when, desc });
  const branch = (when, yes, no = []) => ({ kind: 'if', when, yes, no });
  const rand = (lo, hi) => ({ kind: 'random', a: val(lo), b: val(hi) });
  const hurt = all({ ...rule('hp', 'lt'), right: ref('cap') }),
    won = all(rule('wins', 'eq', true)),
    alive = all(rule('wins', 'eq', false)),
    ready = all(rule('mp', 'ge', 10));
  action(
    'heal',
    'Восстановить здоровье',
    [add('hp', 35), item('flask', 'sub'), say('Зелье затянуло раны. Здоровье — ⟦hp⟧.')],
    all(rule('flask', 'has', 0, true), hurt),
    'Восстанавливает до 35 здоровья и расходует одну склянку.'
  );
  action('rest', 'Отдохнуть', [
    set('hp', ref('cap')),
    set('mp', 30),
    say('Угли ещё тлеют, когда вы просыпаетесь. Силы вернулись.'),
  ]);
  action(
    'practice',
    'Тренировка мечом',
    [
      sub('mp', 10),
      add('skill', 1),
      say('Клинок больше не тянет кисть вниз. Владение мечом — ⟦skill⟧.'),
    ],
    ready
  );
  action('meet', 'Появление стража', [set('enemy', 32)], alive);
  action('victory', 'Награда за победу', [
    set('wins', true),
    item('key'),
    say('Доспехи рассыпались. Среди осколков блеснул ключ.'),
  ]);
  action(
    'attack',
    'Удар мечом',
    [
      set('damage', {
        kind: 'calc',
        op: 'add',
        a: rand(3, 9),
        b: { kind: 'calc', op: 'mul', a: ref('power'), b: ref('skill') },
      }),
      sub('enemy', ref('damage')),
      say('Вы нанесли ⟦damage⟧ урона.'),
      branch(
        all(rule('enemy', 'le', 0)),
        [{ kind: 'call', id: 'victory' }],
        [set('damage', rand(5, 14)), sub('hp', ref('damage')), say('Страж ответил ударом на ⟦damage⟧.')]
      ),
    ],
    all(alive, rule('hp', 'gt', 0))
  );
  action('unlock', 'Открыть замок', [
    item('key', 'sub'),
    say('Ключ остался в замке. Дверь распахнулась.'),
  ]);
  p.items.push(
    {
      ...make.items(),
      id: 'flask',
      name: 'Алое зелье',
      desc: 'Возвращает до 35 здоровья.',
      cat: 'Припасы',
      qty: 2,
      links: [{ id: 'heal', name: 'Выпить', when: hurt }],
    },
    {
      ...make.items(),
      id: 'key',
      name: 'Ключ стража',
      desc: 'В бородке вырезана семиконечная звезда.',
      cat: 'Находки',
    },
    {
      ...make.items(),
      id: 'note',
      name: 'Письмо смотрителя',
      desc: '«Подними огонь до первых снегов».',
      cat: 'Находки',
      qty: 1,
    }
  );
  const scene = (id, name, x, y, text, choices, enter = []) => {
    let s = {
      id,
      name,
      x,
      y,
      blocks: [imageBlock(vista(p.scenes.length)), block(text)],
      choices,
      enter,
    };
    p.scenes.push(s);
    return s;
  };
  const option = (name, to, calls = [], enabled = group(), visible = group()) => ({
    ...choice(name, to, calls),
    enabled,
    visible,
  });
  p.start = 'road';
  scene(
    'road',
    'Старый тракт',
    0,
    0,
    'На перевале гаснет последний луч солнца. За лесом чернеет башня. Третий вечер подряд на ней не зажигают огонь.\n\nУ развилки пахнет дымом. Слева мерцает костёр, справа в сумерки уходит мощёная тропа.',
    [option('К костру', 'camp'), option('По тропе', 'trail')]
  );
  scene(
    'camp',
    'Лесной лагерь',
    310,
    0,
    'У костра лежат два тренировочных клинка. На сосне кто-то вырезал схему подъёма к башне.\n\nВладение мечом — ⟦skill⟧. Чтобы пройти по узкому карнизу и перерубить цепь, нужно 3.',
    [
      option('Тренировка · −10 маны', '', ['practice'], ready),
      option('Отдохнуть', '', ['rest']),
      option('По карнизу', 'gate', [], all(rule('skill', 'ge', 3))),
      option('К стражу', 'trail'),
    ]
  );
  const trail = scene(
    'trail',
    'Каменный страж',
    310,
    294,
    'Две колонны отмечают начало старой дороги к башне.',
    [
      option('Ударить мечом', '', ['attack'], all(rule('hp', 'gt', 0)), alive),
      option('К воротам', 'gate', ['unlock'], all(rule('key', 'has', 0, true))),
      option('Отступить в лагерь', 'camp'),
    ],
    ['meet']
  );
  trail.blocks.push(
    { text: 'Между ними оживает рыцарь из синего камня. Здоровье стража — ⟦enemy⟧.', when: alive },
    { text: 'На дороге осталась лишь груда камней.', when: won },
    { text: 'Силы кончились. Выпейте зелье или отдохните в лагере.', when: all(rule('hp', 'eq', 0)) }
  );
  scene(
    'gate',
    'Врата башни',
    620,
    0,
    'Сквозняк листает журнал смотрителя. Последняя запись сделана три дня назад. «Ухожу за караваном. Кто бы ты ни был, наверху есть масло».',
    [option('Подняться наверх', 'fire')]
  );
  scene(
    'fire',
    'Сигнальный огонь',
    620,
    294,
    'Вы подносите спичку к фитилю. Внизу, на дороге, один за другим вспыхивают ответные огоньки. Караван нашёл путь.\n\nКонец.',
    []
  );
  // All example mechanics are regular data, with no hooks into the player.
  const road = p.scenes[0];
  const [intro, crossroads] = road.blocks[1].text.split('\n\n');
  road.blocks = [block(intro), road.blocks[0], block(crossroads)];
  trail.blocks[0].when = alive;
  for (const b of trail.blocks) if (b.text) b.kind = 'text';
  const gate = p.scenes[3].blocks[0];
  trail.blocks.splice(4, 0, { ...gate, when: won, size: '75' });
  stat('notes', 'Записи', 0, '', 'hidden');
  action('mark', 'Сделать запись', [add('notes', 1), say('Вы зарисовали тропу на полях журнала.')]);
  action('read', 'Прочесть письмо', [
    say('«Ветер задул огонь на башне. Если не одолеешь стража, у костра найдёшь карту обходного пути».'),
  ]);
  p.scenes.push({
    id: 'journal',
    name: 'Путевой журнал',
    x: 0,
    y: 294,
    enter: [],
    blocks: [
      block('Зажечь сигнальный огонь до первых снегов.'),
      {
        ...block('У ворот дежурит каменный рыцарь. Можно обойти его по карнизу, если освоить меч до 3.'),
        when: alive,
      },
      { ...block('Страж повержен. Путь к воротам открыт.'), when: won },
      block('Владение мечом — ⟦skill⟧. Здоровье — ⟦hp⟧ из ⟦cap⟧.'),
      block('Зарисовок в журнале — ⟦notes⟧.'),
    ],
    choices: [option('Сделать запись', '', ['mark'])],
  });
  p.sidebar.splice(
    1,
    0,
    { kind: 'separator', when: group() },
    {
      kind: 'scene',
      id: 'journal',
      name: 'Путевой журнал',
      mode: 'page',
      when: group(),
      enabled: group(),
    },
    {
      kind: 'action',
      id: 'read',
      name: 'Прочесть письмо',
      when: all(rule('note', 'has', 0, true)),
      enabled: group(),
    },
    { ...block('Записей в журнале — ⟦notes⟧.'), when: all(rule('notes', 'gt', 0)) }
  );
  return p;
}
