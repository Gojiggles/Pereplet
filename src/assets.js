// Only small library records are part of P. Binary objects are immutable and keyed
// independently, so replacement, undo and redo can share the same stored bytes.
const kinds = {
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
  get game() {
    return tr('Мини-игра');
  },
};
const extensions = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
  gif: 'image/gif',
  apng: 'image/apng',
  avif: 'image/avif',
  mp4: 'video/mp4',
  webm: 'video/webm',
  ogv: 'video/ogg',
  mp3: 'audio/mpeg',
  wav: 'audio/wav',
  ogg: 'audio/ogg',
  m4a: 'audio/mp4',
  oga: 'audio/ogg',
  html: 'text/html',
  htm: 'text/html',
  js: 'text/javascript',
};
const mediaTypes = {
  image: ['image/png', 'image/jpeg', 'image/webp', 'image/gif', 'image/avif', 'image/apng'],
  animation: ['image/gif', 'image/webp', 'image/apng', 'image/png', 'image/avif'],
  video: ['video/mp4', 'video/webm', 'video/ogg'],
  audio: ['audio/mpeg', 'audio/wav', 'audio/ogg', 'audio/mp4'],
  game: ['text/javascript', 'text/html'],
};
const extFor = (mime) => Object.keys(extensions).find((k) => extensions[k] === mime);
const guessKind = (mime) =>
  mime === 'image/gif' || mime === 'image/apng'
    ? 'animation'
    : mime.startsWith('text/')
      ? 'game'
      : mime.split('/')[0];
const compatible = (k, a) => !!a && mediaTypes[k]?.includes(a.mime);
const binPath = (a) =>
  'assets/' +
  { image: 'images', animation: 'animations', video: 'video', audio: 'audio', game: 'games' }[a.kind] +
  '/' +
  a.id +
  '.' +
  extFor(a.mime);
const fmtBytes = (n) =>
  n < 1024
    ? n + tr(' Б')
    : n < 1048576
      ? (n / 1024).toFixed(1) + tr(' КБ')
      : (n / 1048576).toFixed(2) + tr(' МБ');
const totalBytes = (a) => a.reduce((n, x) => n + x.bytes, 0);
let vault = new Map();
const assetBy = (id) => by(P.assets, id);
function objectURL(a) {
  const r = a && vault.get(a.key);
  return r ? (r.url ??= URL.createObjectURL(r.blob)) : '';
}
function previewURL(id) {
  return objectURL(assetBy(id));
}
function release(old, keep = new Set()) {
  for (const [k, entry] of old)
    if (!keep.has(k)) {
      if (entry.url) URL.revokeObjectURL(entry.url);
      old.delete(k);
    }
}
function collect() {
  const keep = new Set(P.assets.map((a) => a.key));
  for (const s of [...past, ...future]) for (const a of s.P.assets) keep.add(a.key);
  release(vault, keep);
}
function dataBlob(data) {
  if (typeof data !== 'string' || !data.startsWith('data:'))
    throw Error(tr('Ресурс не содержит данных'));
  const n = data.indexOf(';base64,');
  const mime = data.slice(5, n);
  if (n < 0 || !extFor(mime)) throw Error(tr('Неподдерживаемый тип ресурса'));
  const parts = [];
  for (let i = n + 8; i < data.length; i += 262144) {
    const part = atob(data.slice(i, i + 262144)),
      bytes = new Uint8Array(part.length);
    for (let j = 0; j < part.length; j++) bytes[j] = part.charCodeAt(j);
    parts.push(bytes);
  }
  return new Blob(parts, { type: mime });
}
function dataURL(blob) {
  return new Promise((ok, fail) => {
    const r = new FileReader();
    r.onload = () => ok(r.result);
    r.onerror = () => fail(Error(tr('Не удалось прочитать файл')));
    r.readAsDataURL(blob);
  });
}
// v1 / v2 projects stored copies of every image in the blocks themselves.
function unpack(project, existing = null) {
  let p = migrate(project),
    cache = existing || new Map();
  if (p.version === 2) {
    p.assets = [];
    const unique = new Map();
    function convert(src) {
      if (!src) return '';
      if (unique.has(src)) return unique.get(src);
      if (!assetOK(src)) throw Error(tr('Неверное изображение старого проекта'));
      const blob = dataBlob(src),
        id = uid('r'),
        key = uid('b'),
        kind = guessKind(blob.type);
      p.assets.push({
        id,
        key,
        name: tr('Иллюстрация ') + (p.assets.length + 1) + '.' + extFor(blob.type),
        kind,
        mime: blob.type,
        bytes: blob.size,
        cat: '',
      });
      cache.set(key, { blob });
      unique.set(src, id);
      return id;
    }
    for (const scene of p.scenes)
      for (const b of scene.blocks) if (b.kind === 'image') b.src = convert(b.src);
    for (const b of p.sidebar) if (b.kind === 'image') b.src = convert(b.src);
    for (const i of p.items) i.image = convert(i.image);
    p.version = 3;
  } else if ([3, 4, 5, 6, 7, 8].includes(p.version) && !existing) {
    for (const a of p.assets) {
      const blob = dataBlob(a.data);
      if (blob.type !== a.mime || blob.size !== a.bytes)
        throw Error(tr('Неверные данные ресурса ') + a.name);
      delete a.data;
      delete a.url;
      delete a.source;
      a.key = uid('b');
      cache.set(a.key, { blob });
    }
  }
  upgrade(p);
  check(p);
  for (const a of p.assets) if (!cache.has(a.key)) throw Error(tr('Не удалось восстановить ') + a.name);
  return { p, cache };
}
async function identical(a, b) {
  if (a.size !== b.size) return false;
  for (let off = 0; off < a.size; off += 1048576) {
    const read = (x) => x.slice(off, off + 1048576).arrayBuffer();
    const [x, y] = await Promise.all([read(a), read(b)]);
    const u = new Uint8Array(x),
      v = new Uint8Array(y);
    for (let i = 0; i < u.length; i++) if (u[i] !== v[i]) return false;
  }
  return true;
}
const recordCRC = async (r) => (r.crc ??= await checksum(r.blob));
async function addFiles(files, kind, onSelect, replace) {
  const project = P,
    cache = vault;
  const added = [],
    records = [],
    picked = [];
  for (const file of files) {
    const mime = extensions[file.name.split('.').pop().toLowerCase()];
    if (!mime || !file.size || (kind && !mediaTypes[kind].includes(mime)))
      throw Error(tr('Не подходит файл ') + file.name);
    const type = kind || guessKind(mime);
    const blob = file.slice(0, file.size, mime);
    const crc = await checksum(blob);
    let same;
    for (const a of [...project.assets, ...added]) {
      const r = cache.get(a.key) || records.find((x) => x.key === a.key);
      if (
        a.bytes === blob.size &&
        a.mime === mime &&
        r &&
        (await recordCRC(r)) === crc &&
        (await identical(r.blob, blob))
      ) {
        same = a;
        break;
      }
    }
    if (same) {
      if (replace && same !== replace)
        throw Error(tr('Этот файл уже есть в библиотеке — ') + same.name);
      picked.push(same);
      continue;
    }
    const key = uid('b'),
      a = {
        id: replace?.id || uid('r'),
        name: file.name,
        cat: replace?.cat || '',
        key,
        mime,
        kind: type,
        bytes: blob.size,
      };
    if (replace && !usage(replace.id).every((u) => compatible(u.kind, a)))
      throw Error(tr('Формат не подходит для одного из связанных блоков.'));
    records.push({ key, blob, crc });
    added.push(a);
    picked.push(a);
  }
  if (project !== P || !picked.length) return;
  for (const r of records) cache.set(r.key, r);
  const commit = () => {
    if (replace && added.length) Object.assign(replace, added[0]);
    else if (!replace) P.assets.push(...added);
    if (onSelect) onSelect(picked);
    else {
      selected.assets = picked[0].id;
      revealFolder(picked[0]);
      query = '';
      assetFilter = '';
    }
  };
  if (added.length || onSelect) edit(commit);
  else {
    commit();
    render();
  }
  if (!onSelect) revealSelection();
  if (added.length < picked.length)
    toast(tr('Повторные файлы найдены в библиотеке и использованы без копирования.'));
}
function* portraitImages(ops) {
  for (const op of ops) {
    if (op.kind === 'portrait' && op.image) yield op.image;
    if (op.kind === 'repeat') yield* portraitImages(op.ops);
    if (op.kind === 'if') {
      yield* portraitImages(op.yes);
      yield* portraitImages(op.no);
    }
  }
}
function usage(id, project = P) {
  const list = [];
  function scan(blocks, area, o) {
    blocks.forEach((b, j) => {
      if (b.src === id)
        list.push({
          area,
          o,
          kind: b.kind,
          title: (o.name || tr('Боковая панель')) + tr(' · блок ') + (j + 1),
        });
    });
  }
  for (const o of project.actions)
    if ([...portraitImages(o.ops)].includes(id))
      list.push({ area: 'actions', o, kind: 'image', title: o.name });
  for (const o of project.scenes) scan(flatBlocks(o), 'scenes', o);
  scan(project.sidebar, 'settings', { name: tr('Левая панель') });
  scan(project.rightbar, 'settings', { name: tr('Правая панель') });
  if (project.theme.background === id)
    list.push({ area: 'settings', o: {}, kind: 'image', title: tr('Общий фон') });
  for (const o of project.scenes)
    if (o.background === id)
      list.push({ area: 'scenes', o, kind: 'image', title: o.name + tr(' · фон') });
  for (const i of [...project.items, ...project.characters])
    if (i.image === id || i.portraits?.some((v) => v.image === id))
      list.push({
        area: project.items.includes(i) ? 'items' : 'characters',
        o: i,
        kind: 'image',
        title: i.name,
      });
  return list;
}
function usedAssets(p) {
  const keys = new Set([...p.items, ...p.characters].map((i) => i.image));
  for (const c of p.characters) for (const v of c.portraits || []) keys.add(v.image);
  for (const a of p.actions) for (const image of portraitImages(a.ops)) keys.add(image);
  keys.add(p.theme.background);
  for (const s of p.scenes) keys.add(s.background);
  for (const list of [p.sidebar, p.rightbar, ...p.scenes.map(flatBlocks)])
    for (const b of list) if (b.src) keys.add(b.src);
  return p.assets.filter((a) => keys.has(a.id));
}
// IndexedDB only gets new or replaced blobs. The tiny synchronous metadata
// snapshot is published after the corresponding transaction succeeds.
const dbReady = new Promise((resolve) => {
  try {
    const r = indexedDB.open('pereplet-assets', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('media');
    r.onsuccess = () => resolve(r.result);
    r.onerror = r.onblocked = () => resolve(null);
  } catch {
    resolve(null);
  }
});
const requestDB = (r) =>
  new Promise((ok, fail) => {
    r.onsuccess = () => ok(r.result);
    r.onerror = () => fail(r.error);
  });
function commitDB(tx) {
  return new Promise((ok, fail) => {
    tx.oncomplete = ok;
    tx.onabort = tx.onerror = () => fail(tx.error);
  });
}
let persisted = new Set(),
  saving = Promise.resolve(),
  revision = 0;
function publish(p) {
  localStorage.setItem(BACKUP, JSON.stringify(p));
  auto = 'Копия в браузере';
}
function backup() {
  clearTimeout(saveTimer);
  const rev = ++revision;
  const p = P,
    store = vault;
  const fail = () => {
    if (rev === revision) {
      auto = 'Нет автокопии · сохраните ZIP';
      status();
    }
  };
  try {
    const active = new Set(p.assets.map((a) => a.key));
    if (active.size === persisted.size && [...active].every((k) => persisted.has(k))) {
      publish(p);
      status();
      return;
    }
    const snapshot = clone(p);
    saving = saving
      .then(async () => {
        if (rev !== revision) return;
        const db = await dbReady;
        if (!db && active.size) throw Error(tr('Хранилище недоступно'));
        let prior = [];
        try {
          prior = (JSON.parse(localStorage.getItem('pereplet.project.v7'))?.assets || []).map(
            (x) => x.key,
          );
        } catch {}
        const removed = [...persisted].filter((k) => !active.has(k) && !prior.includes(k));
        if (db) {
          const tx = db.transaction('media', 'readwrite'),
            storeDB = tx.objectStore('media');
          for (const key of active) if (!persisted.has(key)) storeDB.put(store.get(key).blob, key);
          await commitDB(tx);
        }
        if (rev !== revision) return;
        publish(snapshot);
        persisted = active;
        status();
        if (db && removed.length) {
          const tx = db.transaction('media', 'readwrite');
          for (const key of removed) tx.objectStore('media').delete(key);
          await commitDB(tx);
        }
      })
      .catch(fail);
  } catch {
    fail();
  }
}
async function boot() {
  let saved,
    cache = null;
  try {
    saved = JSON.parse(
      localStorage.getItem(BACKUP) ??
        localStorage.getItem('pereplet.project.v7') ??
        localStorage.getItem('pereplet.project.v6') ??
        localStorage.getItem('pereplet.project.v5') ??
        localStorage.getItem('pereplet.project.v4') ??
        localStorage.getItem('pereplet.project.v3') ??
        localStorage.getItem('pereplet.project.v2') ??
        localStorage.getItem('pereplet.project.v1'),
    );
    if (saved?.version >= 3 && saved.assets.length) {
      const db = await dbReady;
      if (!db) throw Error(tr('Нет доступа к медиатеке'));
      const tx = db.transaction('media', 'readonly');
      const rows = await Promise.all(
        saved.assets.map(async (a) => {
          const blob = await requestDB(tx.objectStore('media').get(a.key));
          if (!blob || blob.size !== a.bytes) throw Error(tr('Файл недоступен — ') + a.name);
          return [a.key, { blob }];
        }),
      );
      cache = new Map(rows);
      persisted = new Set(cache.keys());
    }
    if (saved) loadProject(saved, false, cache || (saved.version >= 3 ? new Map() : null));
    else loadProject(fresh(), false);
  } catch (e) {
    loadProject(fresh(), false, null, false);
    toast(tr('Автокопия недоступна. Откройте файл проекта.'));
  }
}

async function task(message, action) {
  if (document.body.hasAttribute('inert')) return;
  document.body.setAttribute('inert', '');
  $('#toast').textContent = message;
  clearTimeout(toastTime);
  $('#toast').hidden = false;
  try {
    await action();
    if ($('#toast').textContent === message) $('#toast').hidden = true;
  } catch (e) {
    console.error(e);
    toast(e.message || tr('Не удалось завершить операцию'));
  } finally {
    document.body.removeAttribute('inert');
  }
}
async function exportProject(mode) {
  const p = clone(P),
    base = filename(),
    game = mode !== 'json' && mode !== 'project';
  if (game) p.assets = usedAssets(p);
  const zipped = ['folder', 'project'].includes(mode),
    files = [];
  for (const a of p.assets) {
    const r = vault.get(a.key);
    delete a.key;
    if (!r) throw Error(tr('Нет файла «') + a.name + '»');
    if (a.kind === 'game' && game) {
      a.source = await r.blob.text();
    } else if (zipped) {
      files.push({ name: binPath(a), blob: r.blob, crc: await recordCRC(r) });
      if (game) a.url = binPath(a);
    } else if (mode === 'preview') {
      a.url = objectURL(assetBy(a.id));
    } else a[game ? 'url' : 'data'] = await dataURL(r.blob);
  }
  if (mode === 'preview') {
    p.previewLayout = P.ifid;
    p.ifid = crypto.randomUUID().toUpperCase();
    const html = compile(p, 'preview');
    modal(tr('Тест · ') + P.title, tr('<iframe title="Игра"></iframe>'), true);
    $('#modal iframe').srcdoc = html;
    return;
  }
  const text = game ? compile(p, mode) : JSON.stringify(p, null, 2);
  if (zipped) {
    const name = game ? 'Game.html' : 'Project.json';
    files.unshift({ name, blob: new Blob([text]) });
    download(base + (game ? '-game.zip' : '-project.zip'), await makeZip(files), 'application/zip');
  } else
    download(
      base + '.' + mode,
      text,
      game ? (mode === 'html' ? 'text/html' : 'text/plain') : 'application/json',
    );
}
async function importProject(file) {
  if (!/\.zip$/i.test(file.name))
    return loadProject(JSON.parse((await file.text()).replace(/^\uFEFF/, '')));
  const read = await openZip(file),
    manifest = await read('Project.json', 'application/json');
  const p = JSON.parse(await manifest.blob.text()),
    cache = new Map();
  if (![3, 4, 5, 6, 7, 8].includes(p.version))
    throw Error(tr('Нужен ZIP проекта «Переплёт» 1.2–2.1.4'));
  upgrade(p);
  check(p);
  for (const a of p.assets) {
    const r = await read(binPath(a), a.mime);
    delete a.url;
    delete a.data;
    delete a.source;
    a.key = uid('b');
    a.bytes = r.blob.size;
    cache.set(a.key, r);
  }
  loadProject(p, true, cache);
}
