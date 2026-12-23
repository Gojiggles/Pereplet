// Data authoring helper. Only the resulting project JSON is included in the editor and the game.
function extendExample(p) {
  upgrade(p);
  const img = (n) => p.assets.find((x) => x.name === n + '.png').id;
  p.theme.shade = 87;
  p.theme.background = img('Тракт');
  by(p.scenes, 'gate').background = img('Ворота');
  p.params.splice(p.params.length - 2, 0, {
    ...make.params(),
    id: 'visits',
    name: 'Просмотры атласа',
    cat: 'Путешествие',
  });
  for (const a of p.actions)
    a.cat = ['heal', 'rest', 'practice'].includes(a.id)
      ? 'Герой / Подготовка'
      : ['meet', 'victory', 'attack'].includes(a.id)
        ? 'Герой / Бой'
        : ['locked', 'prize'].includes(a.id)
          ? 'Мир / Ларец'
          : 'Мир / Путешествие';
  p.actions.push({
    ...make.actions(),
    id: 'countAtlas',
    cat: 'Мир / Атлас',
    name: 'Закрыть атлас',
    ops: [{ kind: 'param', id: 'visits', mode: 'add', value: val(1) }],
  });
  p.styles = [
    ['pine', 'Хвоя', '#205451', '#5bb6a9', 'round'],
    ['amber', 'Янтарь', '#744122', '#e6ae6a', 'pill'],
    ['sky', 'Сумерки', '#3c3873', '#9990e0', 'soft'],
  ].map(([id, name, bg, outline, shape]) => ({
    ...stylePreset(name, bg),
    id,
    outline,
    shape,
    border: 1,
    shadow: 8,
  }));
  p.rightbar = [
    { kind: 'heading', name: 'Путь через перевал', when: group() },
    block('Сейчас — ⟦sys_current⟧'),
    {
      ...block('До этого — ⟦sys_previous⟧'),
      when: {
        ...group(),
        children: [{ kind: 'rule', left: ref('sys_previous'), op: 'ne', right: val('') }],
      },
    },
    { kind: 'separator', when: group() },
    { kind: 'param', ...appearance('skill', 'points', '#fcc777'), when: group() },
    { kind: 'param', ...appearance('points'), when: group() },
    { kind: 'param', ...appearance('visits'), when: group() },
    {
      kind: 'scene',
      name: 'Полевой атлас',
      id: 'atlas',
      mode: 'page',
      style: 'pine',
      enabled: group(),
      when: group(),
    },
  ];
  const atlas = {
    ...make.scenes(),
    name: 'Полевой атлас',
    id: 'atlas',
    x: 0,
    y: 588,
    columns: 3,
    background: img('Ворота'),
    exit: ['countAtlas'],
    blocks: [
      block(
        'На полях потрёпанного атласа кто-то оставил заметки. Выбери тему, чтобы прочесть одну из них.'
      ),
    ],
  };
  const tips = [
    [
      'Места',
      ['Тракт', 'На развилке спрятан ларец. Сначала осмотри его замок.'],
      ['Лагерь', 'У костра можно отдохнуть и потренироваться.'],
      ['Карниз', 'Чтобы пройти по карнизу, доведи владение мечом до трёх.'],
    ],
    [
      'Находки',
      ['Зелье', 'Нажми «Выпить» в инвентаре, чтобы восстановить здоровье.'],
      ['Ключ', 'Ключ стража открывает ворота башни.'],
      ['Письмо', 'Письмо смотрителя можно прочитать из инвентаря.'],
    ],
    [
      'Умения',
      ['Меч', 'Сейчас ты владеешь мечом на ⟦skill⟧. Тренировка стоит 10 маны.'],
      ['Отдых', 'Отдых у костра восполняет силы.'],
      ['Ларец', 'Порядок небесных знаков — солнце, луна, звезда.'],
    ],
  ];
  tips.forEach(([name, ...items], i) => {
    const g = { ...choiceGroup(name), id: 'set' + i, style: p.styles[i].id };
    atlas.groups.push(g);
    items.forEach(([title, text], j) => {
      const id = 'tip' + i + j;
      p.actions.push({
        ...make.actions(),
        id,
        name: 'Атлас · ' + title,
        cat: 'Мир / Атлас / ' + name,
        ops: [{ kind: 'say', text }],
      });
      atlas.choices.push({ ...choice(title, '', [id]), group: g.id });
    });
  });
  p.scenes.push(atlas);
  by(p.scenes, 'road').columns = 2;
  by(p.scenes, 'road').choices[0].style = 'pine';
  return p;
}
