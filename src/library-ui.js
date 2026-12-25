let assetFilter = '';
const kindIcons = {
  portrait: 'characters',
  image: 'image',
  animation: 'animation',
  video: 'video',
  audio: 'audio',
  game: 'game',
};
function filePicker(label, kind, multiple, onSelect, replace) {
  const accept = Object.keys(extensions)
    .filter((x) => !kind || mediaTypes[kind].includes(extensions[x]))
    .map((x) => '.' + x)
    .join(',');
  return (
    '<label class="upload">' +
    ico('file') +
    h(label) +
    '<input type="file" hidden accept="' +
    accept +
    '" ' +
    (multiple ? 'multiple' : '') +
    bind((input) => {
      const files = [...input.files];
      input.value = '';
      if (files.length) task(tr('Читаю файлы…'), () => addFiles(files, kind, onSelect, replace));
    }, 'change') +
    '></label>'
  );
}
function revealSelection() {
  $('.entry.selected')?.scrollIntoView({ block: 'nearest' });
}
function recommendedAsset(kind) {
  return P.assets.find((x) => x.kind === kind) || P.assets.find((x) => compatible(kind, x));
}
function selectMedia(o, k, kind) {
  const choices = P.assets
    .filter((a) => compatible(kind, a))
    .sort((a, b) => Number(b.kind === kind) - Number(a.kind === kind));
  return (
    '<div class="assetPicker">' +
    select(
      o[k],
      [
        ['', tr('Выберите из библиотеки')],
        ...named(choices).map(([id, name], i) => [
          id,
          choices[i].cat ? choices[i].cat + ' / ' + name : name,
        ]),
      ],
      (id) => (o[k] = id),
    ) +
    filePicker(tr('Загрузить файл'), kind, false, (arr) => (o[k] = arr[0].id)) +
    '</div>'
  );
}
function makeMedia(kind, id = '') {
  const b = { ...imageBlock(id), kind };
  if (kind === 'video' || kind === 'audio')
    Object.assign(b, { loop: false, autoplay: false, muted: false, controls: true });
  if (kind === 'game')
    Object.assign(b, {
      label: tr('Запустить мини-игру'),
      height: 350,
      score: '',
      win: [],
      lose: [],
      winTo: '',
      loseTo: '',
    });
  return b;
}
function snippet(a, full = false) {
  if (!a) return '';
  const url = objectURL(a);
  if (a.mime.startsWith('image/')) return '<img loading="lazy" src="' + url + '" alt="">';
  if (full && ['video', 'audio'].includes(a.kind))
    return '<' + a.kind + ' controls preload="metadata" src="' + url + '"></' + a.kind + '>';
  return ico(kindIcons[a.kind], full ? 46 : 22);
}
function assetList() {
  return (
    tr('<div class="list library"><div class="line"><h2>Ресурсы <small>') +
    P.assets.length +
    '</small></h2>' +
    filePicker(tr('Добавить'), null, true) +
    '</div>' +
    '<div class="search">' +
    ico('search') +
    tr('<input id="filter" placeholder="Имя, категория или формат" value="') +
    h(query) +
    '"></div>' +
    row(
      tr('<select aria-label="Тип ресурса"') +
        bind((e) => {
          assetFilter = e.value;
          filter();
        }, 'change') +
        '>' +
        opts(Object.entries({ '': tr('Все типы'), ...kinds }), assetFilter) +
        '</select>',
      '<small>' + fmtBytes(totalBytes(P.assets)) + '</small>',
    ) +
    '<div class="folderActions">' +
    folderButtons() +
    '</div><div id="entries">' +
    entries() +
    '</div></div>'
  );
}
function assetLeaf(list) {
  return list
    .map(
      (a) =>
        '<button class="entry ' +
        (current() === a ? 'selected' : '') +
        '" data-id="' +
        a.id +
        '"' +
        bind(() => selectObj(a.id)) +
        '><span class="entryIcon">' +
        snippet(a) +
        '</span><span><b>' +
        h(a.name) +
        '</b><small>' +
        kinds[a.kind] +
        ' · ' +
        fmtBytes(a.bytes) +
        (a.cat ? ' · ' + h(a.cat) : '') +
        '</small></span></button>',
    )
    .join('');
}
function resourceUI(a) {
  if (!a)
    return (
      '<div class="pad">' +
      hint(
        tr(
          'Перетащите файлы в этот раздел или нажмите «Добавить». Один файл можно использовать в любом числе сцен.',
        ),
      ) +
      '</div>'
    );
  const refs = usage(a.id);
  return (
    '<div class="pad"><div class="assetView">' +
    snippet(a, true) +
    '</div><div class="line"><small>' +
    h(a.mime) +
    ' · ' +
    fmtBytes(a.bytes) +
    '</small>' +
    button(
      tr('Скачать оригинал'),
      'download',
      () =>
        download(
          a.name.toLowerCase().endsWith('.' + extFor(a.mime)) ? a.name : a.name + '.' + extFor(a.mime),
          vault.get(a.key).blob,
          a.mime,
        ),
      'link',
    ) +
    '</div>' +
    field(a, 'name', tr('Название')) +
    row(
      categoryUI(a),
      pick(
        a,
        'kind',
        Object.entries(kinds).filter(([k]) => compatible(k, a)),
        tr('Тип'),
      ),
    ) +
    filePicker(tr('Заменить во всех местах'), a.kind, false, null, a) +
    (a.kind === 'game'
      ? hint(
          tr(
            'Запускается по кнопке внутри сцены. Используйте только знакомые автономные JS или HTML. Скачать пример можно из встроенного проекта.',
          ),
        )
      : '') +
    section(
      tr('Где используется · ') + refs.length,
      refs.map((u) => button(u.title, u.area, () => go(u.area, u.o.id), 'refLink')).join('') ||
        hint(tr('Этот файл хранится в проекте. В готовую игру попадут только используемые ресурсы.')),
    ) +
    section(
      tr('Хранение'),
      hint(
        tr('В проекте ') +
          fmtBytes(totalBytes(P.assets)) +
          tr('. В игре ') +
          fmtBytes(totalBytes(usedAssets(P))) +
          tr(' до упаковки. Для больших проектов выбирайте ZIP.'),
      ),
    ) +
    '</div>'
  );
}
function removeAsset() {
  const a = current();
  if (!a) return;
  if (usage(a.id).length)
    return toast(
      tr(
        'Сначала замените или уберите ссылки на этот ресурс. Они указаны в разделе «Где используется».',
      ),
    );
  if (confirm(tr('Удалить «') + a.name + tr('» из проекта?')))
    edit(() => {
      P.assets.splice(P.assets.indexOf(a), 1);
      selected.assets = P.assets[0]?.id;
    });
}
function miniEditor(b) {
  return (
    selectMedia(b, 'src', 'game') +
    (catalog.some((x) => x.file === 'Ogni.json')
      ? button(
          'Взять пример «Замок смотрителя»',
          'game',
          () =>
            task('Добавляю мини-игру…', async () => {
              const p = await demoRead(catalog.find((x) => x.file === 'Ogni.json')),
                d = p.assets.find((x) => x.id === 'rrunes');
              await addFiles(
                [new File([dataBlob(d.data)], d.name, { type: d.mime })],
                'game',
                (arr) => (b.src = arr[0].id),
              );
            }),
          'link',
        )
      : '') +
    hint(
      tr(
        'Автономный HTML или JS с вызовом Pereplet.finish("win", очки) или Pereplet.finish("lose", очки). Скрипт запускается только по кнопке. Подключайте проверенные файлы.',
      ),
    ) +
    field(b, 'label', tr('Текст кнопки')) +
    field(b, 'height', tr('Высота окна · 160–1000 px'), 'number') +
    pick(b, 'score', [['', tr('Не записывать')], ...ps('number')], tr('Записать очки в параметр')) +
    fold(b, 'award', tr('Победа'), callsUI(b.win) + routeEditor(b, 'winTo', 'winMode')) +
    fold(b, 'loss', tr('Поражение'), callsUI(b.lose) + routeEditor(b, 'loseTo', 'loseMode'))
  );
}
function playback(b) {
  const toggle = (k, name) =>
    select(b[k], { true: tr('Да'), false: tr('Нет') }, (v) => (b[k] = v === 'true'), name);
  return (
    row(toggle('loop', tr('Повтор')), toggle('controls', tr('Управление'))) +
    row(toggle('muted', tr('Без звука')), toggle('autoplay', tr('Автозапуск'))) +
    (b.autoplay && !b.muted
      ? hint(tr('Браузер может заблокировать автоматический запуск со звуком.'))
      : '')
  );
}
