'use strict';
const uid = (p = 'id') => p + crypto.randomUUID().replaceAll('-', '').slice(0, 16);
const clone = structuredClone;
const val = (v = 0) => ({ kind: 'val', v }),
  ref = (id) => ({ kind: 'ref', id }),
  group = () => ({ kind: 'group', mode: 'all', not: false, children: [] });
const block = (text = '') => ({ kind: 'text', text, when: group() });
const choice = (name = tr('Новый выбор'), to = '', calls = []) => ({
  name,
  to,
  calls,
  group: '',
  style: '',
  visible: group(),
  enabled: group(),
});
const make = {
  params: () => ({
    id: uid('p'),
    name: tr('Новый параметр'),
    desc: '',
    cat: '',
    type: 'number',
    initial: 0,
    min: null,
    max: null,

    order: 0,
  }),
  items: () => ({
    id: uid('i'),
    name: tr('Новый предмет'),
    desc: '',
    cat: '',
    image: '',
    weight: 0,
    volume: 0,
    prices: [],
    currency: false,
    links: [],
  }),
  actions: () => ({
    id: uid('a'),
    cat: '',
    name: tr('Новое действие'),
    desc: '',
    when: group(),
    inputs: [],
    locals: [],
    returns: '',
    ops: [],
  }),
  scenes: () => ({
    id: uid('s'),
    name: tr('Новая сцена'),
    x: 0,
    y: 0,
    blocks: [block()],
    enter: [],
    exit: [],
    background: '',
  }),
};
const themes = {
  dark: { bg: '#121520', fg: '#eeeefa', btn: '#6752b4' },
  light: { bg: '#faf7f0', fg: '#292733', btn: '#276558' },
  dusk: { bg: '#191628', fg: '#ffedd6', btn: '#99494e' },
};
function fresh() {
  let s = { ...make.scenes(), choices: [] };
  s.name = tr('Начало');
  return upgrade({
    version: 3,
    assets: [],
    language: uiLang,
    sidebar: [{ kind: 'inventory', name: '', display: 'window', cat: null, when: group() }],
    ifid: crypto.randomUUID().toUpperCase(),
    title: tr('Новая история'),
    theme: { ...themes.dark, size: 18, sidebarWidth: 310, storyWidth: 840 },
    start: s.id,
    params: [],
    items: [],
    actions: [],
    scenes: [s],
  });
}
const types = {
  get number() {
    return tr('Число');
  },
  get string() {
    return tr('Текст');
  },
  get boolean() {
    return tr('Да / нет');
  },
};
const compare = {
  get eq() {
    return tr('=  Равно');
  },
  get ne() {
    return tr('≠  Не равно');
  },
  get gt() {
    return tr('>  Больше');
  },
  get lt() {
    return tr('<  Меньше');
  },
  get ge() {
    return tr('≥  Не меньше');
  },
  get le() {
    return tr('≤  Не больше');
  },
};
const math = { add: '+', sub: '−', mul: '×', div: '÷' };
const token = /⟦([^⟧]*)⟧/g;
const assetOK = (s) =>
  typeof s === 'string' && /^data:image\/(?:png|jpeg|webp|gif|avif);base64,[a-z0-9+/]+=*$/i.test(s);
const by = (a, id) => a.find((o) => o.id === id);

// Project schema 2, introduced in Pereplet 1.1.
const imageBlock = (src = '') => ({ kind: 'image', src, size: '100', align: 'center', when: group() });
const sideKinds = {
  get trade() {
    return tr('Торговля и обмен');
  },
  get portrait() {
    return tr('Портрет персонажа');
  },
  get status() {
    return tr('Статус персонажа');
  },
  get computed() {
    return tr('Вычисляемое значение');
  },
  get text() {
    return tr('Текст');
  },
  get image() {
    return tr('Изображение');
  },
  get animation() {
    return tr('Анимация');
  },
  get video() {
    return tr('Видео');
  },
  get audio() {
    return tr('Аудио');
  },
  get param() {
    return tr('Параметр');
  },
  get group() {
    return tr('Группа параметров');
  },
  get inventory() {
    return tr('Инвентарь');
  },
  get scene() {
    return tr('Переход к сцене');
  },
  get action() {
    return tr('Выполнение действия');
  },
  get separator() {
    return tr('Разделитель');
  },
  get heading() {
    return tr('Заголовок');
  },
};
const defaultPanel = () => [
  { kind: 'group', cat: null, name: tr('Параметры'), when: group() },
  { kind: 'inventory', cat: null, name: tr('Инвентарь'), when: group() },
];
function migrate(project) {
  if (project.version !== 1) return project;
  const p = clone(project);
  for (const s of p.scenes) {
    if (!Array.isArray(s.images) || !s.images.every(assetOK) || !Array.isArray(s.blocks))
      throw Error(tr('Повреждены блоки старой сцены'));
    s.blocks = [
      ...s.images.map((src) => imageBlock(src)),
      ...s.blocks.map((b) => ({ ...b, kind: 'text' })),
    ];
    delete s.images;
  }
  p.sidebar = defaultPanel();
  Object.assign(p.theme, { sidebarWidth: 310, storyWidth: 840 });
  p.version = 2;
  return p;
}

// Schema 4. A panel owns its presentation. System rows keep stable IDs across renames.
const appearance = (id = '', view = 'value', color = '#51c7a6') => ({
  id,
  view,
  color,
  symbol: '★',
  step: 1,
});
const stylePreset = (name = tr('Новый стиль'), bg = '#6752b4') => ({
  id: uid('b'),
  name,
  bg,
  fg: '#ffffff',
  outline: '#9886ef',
  border: 0,
  shadow: 0,
  shade: '#070617',
  shape: 'round',
});
const choiceGroup = (name = tr('Блок кнопок')) => ({
  id: uid('g'),
  name,
  columns: 0,
  style: '',
  when: group(),
});
function migratePanels(p) {
  if (p.version !== 3) return p;
  const occupied = new Set([...p.params, ...p.items, ...p.actions, ...p.scenes].map((x) => x.id));
  const oldStyle = (x) =>
    appearance(x.id, x.type === 'number' && x.view === 'bar' ? 'bar' : 'value', x.color);
  for (const b of p.sidebar) {
    if (b.kind === 'param') Object.assign(b, oldStyle(by(p.params, b.id) || { id: b.id }));
    if (b.kind === 'group') {
      b.rows = p.params
        .filter((x) => x.view !== 'hidden' && (b.cat === null || b.cat === x.cat))
        .sort((a, b) => a.order - b.order)
        .map(oldStyle);
      b.manual = true;
    }
  }
  for (const x of p.params) {
    delete x.view;
    delete x.color;
    delete x.system;
  }
  for (const [system, name, desc] of [
    ['current', 'Сцена', 'Название открытой сцены. Обновляется до действий входа.'],
    ['previous', 'Предыдущая сцена', 'Название покинутой сцены. В начале игры строка пустая.'],
  ]) {
    let id = 'sys_' + system;
    while (occupied.has(id)) id = uid('sys');
    p.params.push({
      ...make.params(),
      id,
      system,
      name,
      desc,
      type: 'string',
      initial: '',
      cat: 'Системные',
    });
  }
  for (const a of p.actions) a.cat ??= '';
  for (const s of p.scenes) {
    Object.assign(s, { exit: [], background: '', columns: 1, groups: [] });
    for (const c of s.choices) Object.assign(c, { group: '', style: '' });
  }
  p.rightbar = [];
  Object.assign(p.theme, { rightWidth: 280, rightOpen: false, background: '', shade: 55 });
  p.styles = [];
  p.defaultStyle = '';
  p.version = 4;
  return p;
}

// Missing modes retain the pre-1.4 behaviour of the target field.
const routeNames = {
  get stay() {
    return tr('Остаться без повторного входа');
  },
  get story() {
    return tr('Обычный переход в сцену');
  },
  get modal() {
    return tr('Открыть подсцену');
  },
  get inventory() {
    return tr('Открыть инвентарь');
  },
  get close() {
    return tr('Закрыть текущую подсцену');
  },
  get closeAll() {
    return tr('Закрыть все подсцены');
  },
};
function migrateWindows(p) {
  migratePanels(p);
  if (p.version !== 4) return p;
  let id = 'sys_subscene';
  const occupied = new Set([...p.params, ...p.items, ...p.actions, ...p.scenes].map((x) => x.id));
  while (occupied.has(id)) id = uid('sys');
  p.params.push({
    ...make.params(),
    id,
    name: 'Предыдущая подсцена',
    desc: 'Окно, из которого выполнен переход в текущую сюжетную сцену. При переходе без подсцены значение пустое.',
    type: 'string',
    system: 'subscene',
    initial: '',
    cat: 'Системные',
  });
  p.version = 5;
  return p;
}

// Older projects keep their authored sidebar lists. Newly added blocks open the bag.
function upgrade(p) {
  migrateWindows(p);
  if (p.version === 5) {
    p.language ??= 'ru';
    for (const b of [...p.sidebar, ...p.rightbar]) if (b.kind === 'inventory') b.display ??= 'inline';
    p.version = 6;
  }
  // String calls remain valid. Only edited argument overrides need a call record.
  if (p.version === 6) {
    for (const a of p.actions) a.inputs ??= [];
    p.version = 7;
  }
  if (p.version >= 7) for (const a of p.actions) a.inputs ??= [];
  return migrate20(p);
}
