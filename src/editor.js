const $ = (s) => document.querySelector(s),
  labels = {
    get scenes() {
      return tr('История');
    },
    get params() {
      return tr('Параметры');
    },
    get items() {
      return tr('Инвентарь');
    },
    get actions() {
      return tr('Действия');
    },
    get characters() {
      return tr('Персонажи');
    },
    get stores() {
      return tr('Хранилища');
    },
    get assets() {
      return tr('Ресурсы');
    },
    get settings() {
      return tr('Настройки');
    },
  };
const singular = {
  get characters() {
    return tr('Персонаж');
  },
  get stores() {
    return tr('Хранилище');
  },
  get scenes() {
    return tr('Сцена');
  },
  get params() {
    return tr('Параметр');
  },
  get items() {
    return tr('Предмет');
  },
  get actions() {
    return tr('Действие');
  },
};
const BACKUP = 'pereplet.project.v8';
let P,
  area = 'scenes',
  selected = {},
  tab = 0,
  query = '',
  past = [],
  future = [],
  lastField = null,
  lastTime = 0,
  auto = 'Локальный проект',
  saveTimer,
  toastTime;
let expanded = false;
const current = () => (area === 'settings' ? P : by(P[area], selected[area]));
const match = (o, s) =>
  [objectName(o), o.system ? tr(o.cat) : o.cat, o.system ? tr(o.desc) : o.desc, o.id, o.mime]
    .join(' ')
    .toLowerCase()
    .includes(s.toLowerCase().trim());
function toast(t) {
  clearTimeout(toastTime);
  $('#toast').hidden = false;
  $('#toast').textContent = t;
  toastTime = setTimeout(() => ($('#toast').hidden = true), 3800);
}
function snap() {
  return { P: clone(P), area, selected: { ...selected }, tab };
}
function remember(field) {
  if (!field || field !== lastField || Date.now() - lastTime > 1000) {
    past.push(snap());
    if (past.length > 60) past.shift();
  }
  lastField = field;
  lastTime = Date.now();
  future = [];
}
function restore(from, to) {
  if (!from.length) return;
  to.push(snap());
  let s = from.pop();
  P = s.P;
  area = s.area;
  selected = s.selected;
  tab = s.tab;
  query = '';
  lastField = null;
  changed();
  render();
}
function changed() {
  collect();
  clearTimeout(saveTimer);
  auto = 'Сохраняю…';
  saveTimer = setTimeout(backup, 350);
  status();
  $('#undo').disabled = !past.length;
  $('#redo').disabled = !future.length;
}
function edit(fn, refresh = true, field = null) {
  remember(field);
  const character = area === 'characters' ? current() : null;
  const oldName = character?.name;
  fn();
  if (oldName && current() === character && character.name !== oldName) {
    const c = current();
    for (const id of [c.level, c.points, c.ownPortraitParam, ...c.stats.map((r) => r.id)]) {
      const p = by(P.params, id);
      if (p && p.cat === 'Персонажи/' + oldName) p.cat = 'Персонажи/' + c.name;
    }
  }
  changed();
  if (refresh) render();
  else {
    const o = current();
    if (o && area !== 'settings') {
      let n = $('.node.selected .nodeTitle') || $('.entry.selected b');
      if (n) n.textContent = o.name || tr('Без названия');
    }
    if (area === 'settings') previewStyles();
    $('#title').textContent = P.title;
  }
}
function loadProject(obj, ask = true, stored = null, autoSave = true) {
  const old = obj.version < 8;
  const { p, cache } = unpack(obj, stored);
  if (
    ask &&
    !confirm(
      tr(
        'Заменить текущий проект и его автокопию? Сохраните важные правки в JSON или ZIP перед заменой.',
      ),
    )
  )
    return;
  clearTimeout(saveTimer);
  release(vault);
  vault = cache;
  P = p;
  assetFilter = '';
  past = [];
  future = [];
  query = '';
  closedFolders.clear();
  editRight = false;
  selected = { scenes: P.start };
  camera = null;
  expanded = false;
  area = 'scenes';
  tab = 0;
  lastField = null;
  render(true);
  if (autoSave) backup();
  if (old) toast(tr('Проект обновлён до версии 2.1.4. Сохраните новую копию.'));
}
function go(k, id) {
  area = k;
  tab = 0;
  query = '';
  assetFilter = '';
  if (id) {
    selected[k] = id;
    revealFolder(current());
  }
  if (k === 'scenes') expanded = false;
  render(true);
  if (k === 'scenes' && id && current()) focusNode(current());
}
function selectObj(id) {
  let diff = selected[area] !== id;
  selected[area] = id;
  if (diff) tab = 0;
  render(diff);
}
function create(copy = false) {
  if (typeof copy !== 'boolean') copy = false;
  let o = make[area]();
  if (copy && current()?.system) return;
  if (copy) {
    o = { ...clone(current()), id: o.id, name: current().name + tr(' · копия') };
  }
  if (area === 'scenes') {
    let c = $('#canvas');
    if (copy) {
      o.x += 48;
      o.y += 65;
    } else {
      o.x = Math.round((c.clientWidth / 2 - camera.x) / camera.z - W / 2);
      o.y = Math.round((c.clientHeight / 2 - camera.y) / camera.z - H / 2);
    }
    while (P.scenes.some((a) => Math.abs(a.x - o.x) < W + 20 && Math.abs(a.y - o.y) < H + 20))
      o.y += H + 44;
  }
  edit(() => {
    if (area === 'characters') setupCharacter(o, copy ? current() : null);
    if (area === 'scenes' && copy) duplicateBlocks(o);
    if (area === 'params')
      P.params.splice(
        P.params.findIndex((x) => x.system),
        0,
        o,
      );
    else P[area].push(o);
    selected[area] = o.id;
    revealFolder(o);
    query = '';
    tab = 0;
    if (!P.start && area === 'scenes') P.start = o.id;
  });
  if (area === 'scenes' && !expanded) focusNode(o);
  else $('.entry.selected')?.scrollIntoView({ block: 'nearest' });
  $('.inspector').scrollTop = 0;
  const input = $('.inspector input[type=text]');
  if (input) {
    input.focus();
    input.select();
  }
}
function remove() {
  if (area === 'assets') return removeAsset();
  let o = current();
  if (!o || o.system) return;
  if (o.id === P.main) return toast(tr('Основное хранилище нужно для совместимости'));
  if (area === 'scenes' && P.scenes.length === 1) return toast(tr('Нужна хотя бы одна сцена.'));
  const ids = area === 'characters' ? removableParams(o) : new Set();
  const refs = check(P).uses;
  const used = [...new Set([o.id, ...ids].flatMap((id) => [...(refs.get(id) || [])]))].filter(
    (x) =>
      x !== o &&
      !ids.has(x.id) &&
      !(
        area === 'characters' &&
        P.stores.includes(x) &&
        x.owner === o.id &&
        ![...ids].some((id) => refs.get(id)?.has(x))
      ),
  );
  const related = area === 'characters' ? P.params.filter((p) => ids.has(p.id)).map((p) => p.name) : [];
  const linked = new Set(area === 'characters' ? characterParams(o) : []);
  const shared = P.params.filter((p) => linked.has(p.id) && !ids.has(p.id));

  if (
    !confirm(
      tr('Удалить «') +
        o.name +
        '»?' +
        (related.length
          ? '\n' +
            tr('Будут удалены параметры') +
            ' (' +
            related.length +
            ') · ' +
            related.slice(0, 10).join(', ') +
            (related.length > 10 ? '…' : '')
          : '') +
        (shared.length
          ? '\n' + tr('Общие параметры сохранятся') + ' · ' + shared.map((p) => p.name).join(', ')
          : '') +
        (used.length
          ? tr('\nСсылки останутся в объектах «') +
            used
              .slice(0, 6)
              .map((o) => (o === P ? tr('Настройки проекта') : o.name))
              .join('», «') +
            tr('». Исправьте их перед экспортом.')
          : ''),
    )
  )
    return;
  edit(() => {
    let index = P[area].indexOf(o);
    if (area === 'items') for (const b of P.stores) delete b.stock[o.id];
    if (area === 'characters') {
      for (const b of P.stores) if (b.owner === o.id) b.owner = '';
      P.params = P.params.filter((p) => !ids.has(p.id));
      if (ids.has(selected.params)) delete selected.params;
    }
    P[area].splice(index, 1);
    selected[area] = P[area][Math.max(0, index - 1)]?.id;
    if (P.start === o.id) P.start = P.scenes[0].id;
    tab = 0;
  });
  if (area === 'scenes') fit();
}
function menu(el, entries) {
  let pop = $('#popup'),
    r = el.getBoundingClientRect();
  pop.innerHTML = entries
    .map(([label, k, fn]) =>
      button(label, k, () => {
        pop.hidden = true;
        fn();
      }),
    )
    .join('');
  pop.hidden = false;
  pop.scrollTop = 0;
  pop.style.left = Math.max(4, Math.min(r.left, innerWidth - pop.offsetWidth - 8)) + 'px';
  pop.style.top = Math.max(6, Math.min(r.bottom + 5, innerHeight - pop.offsetHeight - 6)) + 'px';
}
function objectMenu(el) {
  let a = [
    [tr('Дублировать'), 'copy', () => create(true)],
    [tr('Удалить'), 'trash', remove],
  ];
  if (area === 'scenes')
    a.unshift([tr('Сделать стартовой'), 'flag', () => edit(() => (P.start = selected.scenes))]);
  menu(el, a);
}
function download(filename, content, type) {
  let a = document.createElement('a');
  a.download = filename;
  a.href = URL.createObjectURL(new Blob([content], { type: type + ';charset=utf-8' }));
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}
const filename = () =>
  P.title
    .trim()
    .replace(/[^\p{L}\p{N}_-]+/gu, '_')
    .slice(0, 95) || tr('Проект');
function saveProject() {
  run('json');
}
function fileMenu(el) {
  menu(el, [
    [tr('Новый проект'), 'plus', () => loadProject(fresh())],
    [tr('Открыть JSON или ZIP…'), 'file', () => $('#import').click()],
    [tr('Сохранить JSON'), 'save', saveProject],
    [tr('Сохранить проект ZIP'), 'save', () => run('project')],
    [tr('Демонстрации · ') + catalog.length, 'book', demoMenu],
    [tr('Настройки проекта'), 'settings', () => go('settings')],
    [tr('Подключить папку demos…'), 'folder', chooseFolder],
    [tr('Генератор SHA-256'), 'settings', () => hashDialog()],
  ]);
}
function modal(title, body, wide = false) {
  let d = $('#modal');
  d.className = wide ? 'wide' : '';
  d.innerHTML =
    '<div class="modalHead"><h2>' +
    h(title) +
    '</h2>' +
    tool('close', tr('Закрыть'), () => d.close()) +
    '</div>' +
    body;
  d.showModal();
  sizeDialog = editorSizes.dialog(d, wide ? 'preview' : 'dialog');
  sizeDialog();
  d.onclose = () => {
    if (d.open) return;
    sizeDialog = () => {};
    d.style.width = d.style.height = '';
    d.innerHTML = '';
  };
}
function report() {
  let a = check(P);
  modal(
    tr('Проверка проекта'),
    '<div class="report">' +
      (a.length
        ? a
            .map((x) =>
              button(
                (x.warn ? tr('Подсказка') : tr('Ошибка')) + ' · ' + x.name + ' — ' + x.msg,
                x.warn ? 'flag' : 'alert',
                () => {
                  $('#modal').close();
                  go(x.area, x.id);
                },
                x.warn ? '' : 'danger',
              ),
            )
            .join('')
        : '<p class="success">' + ico('check') + tr(' Ошибок и битых ссылок нет.</p>')) +
      '</div>',
  );
}
function help() {
  modal(
    tr('Как начать'),
    uiLang === 'en'
      ? '<div class="report help"><p><b>Project</b> · Click the title to import JSON or ZIP. The book button opens the demo catalog. Ctrl+S saves JSON. Ctrl+Z and Ctrl+Y undo and redo changes.</p><p><b>Panels</b> · Drag a divider or focus it with Tab and use the arrow keys. Double-click to reset.</p><p><b>Story</b> · Place buttons among text, fields and media. An input field can pass its value directly to an action. Use a button group for a row of choices.</p><p><b>Actions</b> · Choose the return type and add Return value. Functions modify only local variables. Display a function result with a Computed value block.</p><p><b>Characters and storage</b> · Link stats to parameters and place a status block. Create currency items, add prices and select payment sources in a trade block.</p><p><b>Settings</b> · Edit the calendar, sidebars and styles. Use Test to play. Export a standalone HTML game, a ZIP or Twee. Only open mini-games you trust.</p></div>'
      : '<div class="report help"><p><b>Проект</b> · Нажмите название сверху для импорта JSON, ZIP и демонстраций. Ctrl+S скачивает JSON. Ctrl+Z и Ctrl+Y отменяют и возвращают правки.</p><p><b>Панели</b> · Потяните за разделитель. Двойной щелчок вернёт исходный размер. Можно выбрать разделитель клавишей Tab и менять размер стрелками.</p><p><b>История</b> · Добавьте кнопку между блоками или внутри группы. Настройте переход и действия. У поля ввода можно отключить запись в параметр и передать значение прямо в действие.</p><p><b>Действия</b> · Выберите тип результата и добавьте операцию «Вернуть значение». Такая функция меняет только локальные переменные. Для показа результата добавьте блок «Вычисляемое значение».</p><p><b>Персонажи</b> · Добавьте характеристики и блок статуса. Для торговли отметьте предмет как валюту, задайте цены и наполните хранилища.</p><p><b>Настройки</b> · Здесь находятся календарь, обе панели и стили. Время движется только по команде автора.</p><p><b>Проверка</b> ищет ошибки. «Тест» запускает игру. «Экспорт» собирает HTML, ZIP или Twee. Подключайте мини-игры из доверенных источников.</p></div>',
  );
}
function run(mode) {
  if (!['json', 'project'].includes(mode) && check(P).some((x) => !x.warn)) return report();
  if (
    ['json', 'html', 'twee'].includes(mode) &&
    totalBytes(mode === 'json' ? P.assets : usedAssets(P)) > 64 * 1024 ** 2 &&
    !confirm(
      tr(
        'Большой файл с Base64 потребует много памяти. Для крупных проектов есть экспорт ZIP. Продолжить сборку одним файлом?',
      ),
    )
  )
    return;
  return task(mode === 'preview' ? tr('Запускаю игру…') : tr('Собираю файлы…'), () =>
    exportProject(mode),
  );
}
function status() {
  let a = check(P),
    errors = a.filter((x) => !x.warn);
  $('#status').innerHTML =
    '<span class="' +
    (errors.length ? 'danger' : a.length ? 'warn' : 'success') +
    '">' +
    ico(a.length ? 'alert' : 'check', 15) +
    (errors.length
      ? tr('Ошибок · ') + errors.length
      : a.length
        ? tr('Подсказок · ') + a.length
        : tr('Нет ошибок')) +
    tr('</span><span>Сцены · ') +
    P.scenes.length +
    tr('</span><span>Действия · ') +
    P.actions.length +
    '</span><span class="spacer"></span><span>' +
    ico('save', 14) +
    h(tr(auto)) +
    '</span><span>SugarCube ' +
    FORMAT.version +
    '</span>';
}
function header() {
  $('#top').innerHTML =
    '<div class="brand"><span>' +
    ico('book', 23) +
    tr('</span>Переплёт</div><button class="project" title="Меню проекта"') +
    bind(fileMenu) +
    '>' +
    ico('file') +
    '<b id="title">' +
    h(P.title) +
    '</b>' +
    ico('down', 14) +
    '</button>' +
    tool('book', tr('Демонстрации'), demoMenu) +
    tool('save', tr('Сохранить JSON · Ctrl+S'), saveProject) +
    '<div class="sep"></div>' +
    tr('<button id="undo" class="tool" title="Отменить · Ctrl+Z" ') +
    (!past.length ? 'disabled' : '') +
    bind(() => restore(past, future)) +
    '>' +
    ico('undo', 19) +
    '</button>' +
    tr('<button id="redo" class="tool" title="Повторить · Ctrl+Y" ') +
    (!future.length ? 'disabled' : '') +
    bind(() => restore(future, past)) +
    '>' +
    ico('redo', 19) +
    '</button><div class="spacer"></div>' +
    button(tr('Проверка'), 'check', report, 'check') +
    languageButtons() +
    button(tr('Тест'), 'play', () => run('preview'), 'outline') +
    button(
      tr('Экспорт'),
      'download',
      (el) =>
        menu(el, [
          [tr('Игра · HTML'), 'download', () => run('html')],
          [tr('Игра · ZIP с ресурсами'), 'file', () => run('folder')],
          [tr('Исходник · Twee'), 'code', () => run('twee')],
          [tr('Проект · JSON'), 'save', saveProject],
          [tr('Проект · ZIP с ресурсами'), 'file', () => run('project')],
        ]),
      'accent',
    );
  $('#nav').innerHTML =
    Object.entries(labels)
      .map(
        ([k, v]) =>
          '<button class="' +
          (area === k ? 'active' : '') +
          '"' +
          bind(() => go(k)) +
          '>' +
          ico(k, 23) +
          v +
          '</button>',
      )
      .join('') +
    '<div class="spacer"></div>' +
    button(tr('Справка'), 'help', help);
}
const closedFolders = new Set();
function folderPath(o) {
  const parts = (o.system ? tr(o.cat) : o.cat)
    .split('/')
    .map((x) => x.trim())
    .filter(Boolean);
  return parts.length ? parts.slice(0, 12) : [tr('Без категории')];
}
function revealFolder(o) {
  if (!o || !['params', 'items', 'actions', 'characters', 'stores', 'assets'].includes(area)) return;
  let k = area;
  for (const p of folderPath(o)) {
    k += '/' + p;
    closedFolders.delete(k);
  }
}
function entries() {
  const root = { key: area, folders: new Map(), list: [] };
  for (const o of P[area]) {
    let t = root;
    for (const label of folderPath(o)) {
      if (!t.folders.has(label))
        t.folders.set(label, {
          label,
          key: t.key + '/' + label,
          folders: new Map(),
          list: [],
          count: 0,
        });
      t = t.folders.get(label);
      t.count++;
    }
    t.list.push(o);
  }
  function tree(t) {
    return (
      [...t.folders.values()]
        .map((f) => {
          const open = !closedFolders.has(f.key);
          return (
            '<div class="folder" data-key="' +
            h(f.key) +
            '"><button class="folderTitle" aria-expanded="' +
            open +
            '"' +
            bind((e) => {
              if (e.getAttribute('aria-expanded') === 'false') closedFolders.delete(f.key);
              else closedFolders.add(f.key);
              e.setAttribute('aria-expanded', String(!closedFolders.has(f.key)));
            }) +
            '>' +
            ico('folder', 16) +
            '<b>' +
            h(f.label) +
            '</b><small>' +
            f.count +
            '</small></button><div class="branch">' +
            tree(f) +
            '</div></div>'
          );
        })
        .join('') + leaf(t.list)
    );
  }
  return tree(root) || hint(tr('Здесь пока пусто.'));
}
function leaf(list) {
  if (area === 'assets') return assetLeaf(list);
  return list
    .map(
      (o) =>
        '<button class="entry ' +
        (o === current() ? 'selected' : '') +
        '" data-id="' +
        o.id +
        '"' +
        bind(() => selectObj(o.id)) +
        '><span class="entryIcon">' +
        (o.image ? '<img src="' + previewURL(o.image) + '">' : ico(area, 20)) +
        '</span><span><b>' +
        h(objectName(o) || tr('Без названия')) +
        '</b><small>' +
        h(
          area === 'params'
            ? types[o.type] + ' · ' + (o.system ? tr('Автоматически') : o.cat || tr('Без категории'))
            : area === 'items'
              ? (o.cat || tr('Без категории')) + ' · ' + (by(P.stores, P.main).stock[o.id] || 0)
              : area === 'characters'
                ? { npc: tr('НПС'), hero: tr('Игрок'), template: tr('Шаблон') }[o.role]
                : area === 'stores'
                  ? o.id === P.main
                    ? tr('Основное')
                    : Object.values(o.stock).filter(Boolean).length + tr(' позиций')
                  : (o.trigger
                      ? tr('Триггер') + ' · ' + (o.priority || 0) + ' · '
                      : o.returns
                        ? 'ƒ ' + types[o.returns] + ' · '
                        : '') +
                    tr('Операции · ') +
                    o.ops.length,
        ) +
        '</small></span></button>',
    )
    .join('');
}
function folderButtons() {
  return [tr('Раскрыть все'), tr('Свернуть все')]
    .map((label, i) =>
      button(
        label,
        '',
        () => {
          for (const f of document.querySelectorAll('#entries .folder')) {
            if (i) closedFolders.add(f.dataset.key);
            else closedFolders.delete(f.dataset.key);
            f.firstElementChild.setAttribute('aria-expanded', String(!i));
          }
        },
        'link',
      ),
    )
    .join('');
}
function listUI() {
  return (
    '<div class="list"><div class="line"><h2>' +
    labels[area] +
    ' <small>' +
    P[area].length +
    '</small></h2>' +
    button(singular[area], 'plus', create, 'accent') +
    '</div><div class="search">' +
    ico('search') +
    tr('<input id="filter" placeholder="Поиск" value="') +
    h(query) +
    '"></div><div class="folderActions">' +
    folderButtons() +
    '</div><div id="entries">' +
    entries() +
    '</div></div>'
  );
}
function filter() {
  let n = 0;
  for (let e of document.querySelectorAll('.entry')) {
    const item = by(P[area], e.dataset.id);
    e.hidden = !match(item, query) || (area === 'assets' && !!assetFilter && item.kind !== assetFilter);
    if (!e.hidden) n++;
  }
  for (const f of document.querySelectorAll('#entries .folder')) {
    const searching = !!query.trim() || (area === 'assets' && !!assetFilter);
    f.querySelector('.folderTitle small').textContent =
      f.querySelectorAll('.entry:not([hidden])').length;
    f.hidden = searching && !f.querySelector('.entry:not([hidden])');
    f.firstElementChild.setAttribute(
      'aria-expanded',
      String(searching || !closedFolders.has(f.dataset.key)),
    );
  }
  $('#filter').placeholder = n ? tr('Поиск') : tr('Нет совпадений');
}
function references(o) {
  if (!o) return '';
  const refs = [...(check(P).uses.get(o.id) || [])];
  const entries = refs
    .map((x) => {
      if (x === P) return button(tr('Настройки проекта'), 'settings', () => go('settings'), 'link');
      const k = Object.keys(singular).find((k) => P[k].includes(x));
      return button(x.name, k, () => go(k, x.id), 'link');
    })
    .join('');
  return (
    '<div class="refs">' +
    fold(
      o,
      'refs',
      tr('Где используется · ') + refs.length,
      entries || hint(tr('Прямых ссылок нет.')),
    ) +
    '</div>'
  );
}
const editorSizes = panelSizer('editor');
let sizeDialog = () => {},
  sizeArea = () => {};
function fitMap() {
  if ($('#canvas') && !expanded) fit();
}
function wireNavigation() {
  const nav = $('#nav');
  const grip = editorSizes.grip(
    'nav',
    tr('Ширина меню'),
    {
      bounds: () => [
        58,
        Math.min(250, $('#workspace').clientWidth - 605),
        innerWidth <= 1080 ? 84 : 101,
      ],
      paint: (n) => {
        nav.style.width = n + 'px';
        nav.classList.toggle('compact', n < 84);
        nav.classList.toggle('roomy', n >= 158);
        sizeArea();
      },
      done: fitMap,
    },
    $('#navGrip'),
  );
  nav.after(grip);
  grip.id = 'navGrip';
  for (const b of nav.querySelectorAll('button')) {
    b.title = b.textContent;
    b.setAttribute('aria-label', b.title);
  }
  grip.syncSize();
}
function wireArea() {
  const main = $('#main'),
    box = $('.inspector'),
    list = $('.list');
  const split = editorSizes.grip('list.' + area, tr('Ширина списка'), {
    bounds: () => [
      215,
      main.clientWidth - 342,
      innerWidth <= 720
        ? 256
        : innerWidth <= 900
          ? 290
          : Math.max(320, Math.min(520, innerWidth * 0.33)),
    ],
    paint: (n) => {
      list.style.width = n + 'px';
      list.classList.toggle('tight', n < 325);
    },
  });
  if (list) list.after(split);
  const width = editorSizes.grip('content.' + area, tr('Ширина содержимого'), {
    factor: 2,
    bounds: () => [Math.min(342, box.clientWidth), box.clientWidth, area === 'settings' ? 780 : 1250],
    paint: (n) => {
      box.style.setProperty('--reading', n + 'px');
      width.style.left = Math.round((main.clientWidth + n) / 2 - 18) + 'px';
    },
  });
  width.classList.add('readingGrip');
  if (!list) main.append(width);
  const scene = area === 'scenes';
  const divider = scene
    ? editorSizes.grip(
        'scene',
        tr('Ширина редактора сцены'),
        {
          factor: -1,
          bounds: () => {
            const total = main.clientWidth;
            return [Math.min(315, total - 12), total - 286, Math.min(475, Math.max(355, total * 0.33))];
          },
          paint: (n) => (box.style.width = n + 'px'),
          done: fitMap,
        },
        $('#grip'),
      )
    : null;
  sizeArea = () => {
    if (list) {
      split.syncSize();
      return;
    }
    if (scene) {
      divider.hidden = expanded;
      $('#canvas').hidden = expanded;
      box.classList.toggle('expanded', expanded);
      if (expanded) box.style.width = '100%';
      else divider.syncSize();
      const btn = $('#expand');
      btn.title = expanded ? tr('Восстановить обычный режим') : tr('Развернуть на всю область');
      btn.setAttribute('aria-label', btn.title);
      btn.setAttribute('aria-pressed', String(expanded));
      btn.innerHTML = ico(expanded ? 'panel' : 'fit');
    }
    width.hidden = scene && !expanded;
    if (!width.hidden) width.syncSize();
  };
  sizeArea();
}

function render(reset = false) {
  let pos = reset ? 0 : $('.inspector')?.scrollTop || 0,
    scroll = $('#entries')?.scrollTop || 0;
  $('#popup').hidden = true;
  handlers = [];
  header();
  sizeArea = () => {};
  wireNavigation();
  if (area === 'assets') {
    if (!current()) selected.assets = P.assets[0]?.id;
    $('#main').innerHTML =
      assetList() +
      '<div class="inspector"><div class="insTitle">' +
      ico('assets') +
      tr('<h2>Ресурс</h2><div class="spacer"></div>') +
      (current() ? tool('trash', tr('Удалить'), removeAsset) : '') +
      '</div>' +
      resourceUI(current()) +
      '</div>';
    $('#filter').oninput = (e) => {
      query = e.target.value;
      filter();
    };
    filter();
    $('#entries').scrollTop = scroll;
  } else if (area === 'settings')
    $('#main').innerHTML = '<div class="inspector full">' + settingsUI() + '</div>';
  else {
    if (!current()) selected[area] = P[area][0]?.id;
    let o = current();
    $('#main').innerHTML =
      (area === 'scenes'
        ? graphHTML() +
          tr(
            '<div id="grip" title="Потяните для изменения ширины" role="separator" tabindex="0" aria-label="Ширина редактора сцены" aria-valuemin="315" aria-orientation="vertical"></div>',
          )
        : listUI()) +
      '<div class="inspector ' +
      (area === 'scenes' ? (expanded ? 'narrow expanded' : 'narrow') : '') +
      '"><div class="insTitle">' +
      ico(area, 19) +
      '<h2>' +
      singular[area] +
      '</h2><div class="spacer"></div>' +
      (area === 'scenes'
        ? '<button id="expand" class="tool"' +
          bind(() => {
            expanded = !expanded;
            sizeArea();
            if (!expanded) fit();
          }) +
          '></button>'
        : '') +
      (o && !o.system
        ? tool('copy', tr('Дублировать'), () => create(true)) + tool('trash', tr('Удалить'), remove)
        : '') +
      '</div>' +
      form(area, o) +
      references(o) +
      '</div>';
    if (area === 'scenes') {
      wireArea();
      initGraph();
    } else {
      $('#filter').oninput = (e) => {
        query = e.target.value;
        filter();
      };
      filter();
      $('#entries').scrollTop = scroll;
    }
  }
  if (area !== 'scenes') wireArea();
  if (area === 'settings') previewStyles();
  $('.inspector').scrollTop = pos;
  status();
}
for (let type of ['click', 'input', 'change', 'toggle']) {
  document.addEventListener(
    type,
    (e) => {
      let target = e.target.closest('[data-' + type + ']');
      if (!target || !target.isConnected || (type === 'toggle' && target !== e.target)) return;
      if (type === 'click' && target.tagName === 'BUTTON') e.preventDefault();
      handlers[target.dataset[type]]?.(target, e);
    },
    type === 'toggle',
  );
}
document.addEventListener('pointerdown', (e) => {
  if (!e.target.closest('#popup,#search')) $('#popup').hidden = true;
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') $('#popup').hidden = true;
  if ($('#modal').open || !(e.ctrlKey || e.metaKey)) return;
  if (['KeyS', 'KeyZ', 'KeyY'].includes(e.code)) {
    e.preventDefault();
    if (e.code === 'KeyS') saveProject();
    else if (e.code === 'KeyY' || e.shiftKey) restore(future, past);
    else restore(past, future);
  }
});
$('#import').onchange = async (e) => {
  let file = e.target.files[0];
  e.target.value = '';
  if (!file) return;
  await task(tr('Открываю проект…'), () => importProject(file));
};
$('#status').onclick = report;
window.addEventListener('pagehide', () => {
  if (P) backup();
});
window.addEventListener('resize', () => {
  $('#navGrip')?.syncSize();
  fitMap();
  sizeDialog();
});
document.addEventListener('dragover', (e) => {
  if (e.dataTransfer.types.includes('Files')) e.preventDefault();
});
document.addEventListener('drop', (e) => {
  if (!e.dataTransfer.files.length) return;
  e.preventDefault();
  if (area !== 'assets' || $('#modal').open) return;
  const files = Array.from(e.dataTransfer.files);
  task(tr('Добавляю ресурсы…'), () => addFiles(files));
});
boot();
discoverDemos();
