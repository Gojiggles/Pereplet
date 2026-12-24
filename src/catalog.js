let catalog = [],
  localDemos = null;
function demoIndex(data) {
  const entries = Array.isArray(data) ? data : data.demos;
  if (!Array.isArray(entries)) throw Error(tr('Проверьте индекс демонстраций'));
  return entries
    .map((x) => ({ ...x, file: x.file || x.path }))
    .filter((x) => typeof x.name === 'string' && /^[\wА-Яа-яёЁ .-]+\.json$/i.test(x.file));
}
async function discoverDemos() {
  if (!/^https?:$/.test(location.protocol)) return;
  try {
    const r = await fetch('./demos/index.json', { cache: 'no-store' });
    if (r.ok) {
      const list = demoIndex(await r.json());
      if (!localDemos) catalog = list;
    }
  } catch {}
}
async function demoRead(entry) {
  if (localDemos) {
    const f = localDemos.get(entry.file);
    if (!f) throw Error(tr('Не найден файл ') + entry.file);
    return JSON.parse(await f.text());
  }
  const r = await fetch('./demos/' + encodeURIComponent(entry.file));
  if (!r.ok) throw Error(tr('Не удалось открыть ') + entry.file);
  return r.json();
}
function chooseFolder() {
  const input = document.createElement('input');
  input.type = 'file';
  input.webkitdirectory = true;
  input.multiple = true;
  input.onchange = async () => {
    try {
      const files = new Map(
        [...input.files]
          .filter((f) => f.name.endsWith('.json') && f.webkitRelativePath.split('/').length === 2)
          .map((f) => [f.name, f]),
      );
      const index = files.get('index.json');
      const list = index
        ? demoIndex(JSON.parse(await index.text()))
        : [...files.keys()].map((file) => ({ name: file, file }));
      if (!list.length) throw Error(tr('В папке нет демонстраций'));
      localDemos = files;
      catalog = list;
      demoMenu();
    } catch (e) {
      toast(e.message);
    }
  };
  input.click();
}
function demoMenu() {
  modal(
    tr('Демонстрации'),
    '<div class="report catalog">' +
      (catalog.length
        ? catalog
            .map(
              (d) =>
                '<div>' +
                button(
                  d.name,
                  'book',
                  async () => {
                    $('#modal').close();
                    await task(tr('Открываю…'), async () => loadProject(await demoRead(d)));
                  },
                  'link',
                ) +
                hint(d.description || d.file) +
                '</div>',
            )
            .join('')
        : hint(
            tr(
              'Подключите папку demos или откройте отдельный проект JSON. Редактор работает и без примеров.',
            ),
          )) +
      row(
        button(
          tr('Папка demos…'),
          'folder',
          () => {
            $('#modal').close();
            chooseFolder();
          },
          'outline',
        ),
        button(
          tr('Открыть JSON…'),
          'file',
          () => {
            $('#modal').close();
            $('#import').click();
          },
          'outline',
        ),
      ) +
      '</div>',
  );
}
function hashDialog(rule) {
  modal(
    'SHA-256',
    '<div class="report">' +
      hint(tr('Исходный текст остаётся только в этом окне. В условие попадёт хеш.')) +
      '<input id="plainHash" type="password" autocomplete="new-password" placeholder="' +
      (uiLang === 'en' ? 'Original text' : 'Исходный текст') +
      '"><textarea id="hexHash" rows="3" readonly></textarea>' +
      row(
        button(
          tr('Скопировать'),
          'copy',
          async () => {
            const el = $('#hexHash');
            el.select();
            try {
              await navigator.clipboard.writeText(el.value);
            } catch {
              document.execCommand('copy');
            }
          },
          'outline',
        ),
        rule
          ? button(
              tr('Подставить'),
              'check',
              () => {
                const v = $('#hexHash').value;
                $('#modal').close();
                edit(() => (rule.right = val(v)));
              },
              'accent',
            )
          : '',
      ) +
      '</div>',
  );
  const input = $('#plainHash');
  input.oninput = () => {
    let v = input.value;
    if (rule?.trim) v = v.trim();
    if (rule?.sensitive === false) v = v.toLowerCase();
    $('#hexHash').value = sha256(v);
  };
  input.oninput();
  input.focus();
}
