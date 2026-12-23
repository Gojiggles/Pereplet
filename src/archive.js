// Classic ZIP without compression. Each media Blob stays intact in the output.
// Read checksums incrementally. No 4 GiB temporary ArrayBuffer or base64 copy.
const utf8 = new TextEncoder();
const zipLimit = 0xffffffff;
const crcTable = Uint32Array.from({ length: 256 }, (_, i) => {
  let c = i;
  for (let j = 0; j < 8; j++) c = (c >>> 1) ^ (c & 1 ? 0xedb88320 : 0);
  return c >>> 0;
});
async function checksum(blob) {
  let crc = -1;
  for (let off = 0; off < blob.size; off += 2 ** 20) {
    const part = new Uint8Array(await blob.slice(off, off + 2 ** 20).arrayBuffer());
    for (let j = 0; j < part.length; j++) crc = (crc >>> 8) ^ crcTable[(crc ^ part[j]) & 255];
  }
  return (crc ^ -1) >>> 0;
}
function bytesFor(fields) {
  const data = new DataView(new ArrayBuffer(fields.reduce((t, [n]) => n + t, 0)));
  let offset = 0;
  for (const [n, v] of fields) {
    if (n === 4) data.setUint32(offset, v, true);
    else data.setUint16(offset, v, true);
    offset += n;
  }
  return data.buffer;
}
async function makeZip(entries) {
  const prefix = [],
    index = [];
  let pos = 0,
    total = 0;
  const fail = () => {
    throw Error(
      tr('Достигнут предел ZIP32. Архив должен быть меньше 4 ГиБ и содержать менее 65 535 файлов.')
    );
  };
  if (entries.length >= 65535) fail();
  for (const { name, blob, crc } of entries) {
    if (blob.size + pos >= zipLimit) fail();
    const file = utf8.encode(name);
    const fields = [
      [2, 20],
      [2, 2048],
      [2, 0],
      [2, 0],
      [2, 33],
      [4, crc ?? (await checksum(blob))],
      [4, blob.size],
      [4, blob.size],
      [2, file.length],
      [2, 0],
    ];
    const head = bytesFor([[4, 0x04034b50], ...fields]);
    const central = bytesFor([
      [4, 0x02014b50],
      [2, 20],
      ...fields,
      [2, 0],
      [2, 0],
      [2, 0],
      [4, 0],
      [4, pos],
    ]);
    prefix.push(head, file, blob);
    index.push(central, file);
    pos += head.byteLength + file.length + blob.size;
    total += central.byteLength + file.length;
  }
  if (pos + total + 22 >= zipLimit) fail();
  return new Blob(
    [
      ...prefix,
      ...index,
      bytesFor([
        [4, 0x06054b50],
        [2, 0],
        [2, 0],
        [2, entries.length],
        [2, entries.length],
        [4, total],
        [4, pos],
        [2, 0],
      ]),
    ],
    { type: 'application/zip' }
  );
}
// Read only the named manifest and referenced files. Never extract arbitrary paths.
async function openZip(file) {
  const read = async (p, n) => new DataView(await file.slice(p, p + n).arrayBuffer());
  const size = Math.min(file.size, 65557),
    tail = await read(file.size - size, size);
  let end = size - 22;
  while (end >= 0 && tail.getUint32(end, true) !== 0x06054b50) end--;
  if (end < 0) throw Error(tr('Повреждённый архив'));
  const count = tail.getUint16(end + 10, true),
    offset = tail.getUint32(end + 16, true),
    length = tail.getUint32(end + 12, true);
  if (length > 32 * 1024 ** 2 || offset + length > file.size) throw Error(tr('Неверный каталог ZIP32'));
  const cd = await read(offset, length),
    entries = new Map();
  const decode = new TextDecoder();
  let p = 0;
  for (let j = 0; j < count; j++) {
    if (cd.getUint32(p, true) !== 0x02014b50) throw Error(tr('Ошибка каталога ZIP'));
    const n = cd.getUint16(p + 28, true),
      name = decode.decode(new Uint8Array(cd.buffer, p + 46, n));
    if (entries.has(name)) throw Error(tr('Повтор имени в архиве'));
    entries.set(name, {
      at: cd.getUint32(p + 42, true),
      method: cd.getUint16(p + 10, true),
      size: cd.getUint32(p + 24, true),
      packed: cd.getUint32(p + 20, true),
      crc: cd.getUint32(p + 16, true),
    });
    p += 46 + n + cd.getUint16(p + 30, true) + cd.getUint16(p + 32, true);
  }
  let total = 0;
  return async function get(name, mime) {
    const a = entries.get(name);
    if (!a)
      throw Error(
        name === 'Project.json'
          ? tr('Нужен ZIP проекта с Project.json. Архив готовой игры не подходит.')
          : tr('Файл отсутствует в архиве — ') + name
      );
    const head = await read(a.at, 30);
    if (head.getUint32(0, true) !== 0x04034b50 || head.getUint16(6, true) & 1)
      throw Error(tr('Нечитаемый файл ZIP'));
    const start = a.at + 30 + head.getUint16(26, true) + head.getUint16(28, true);
    total += a.size;
    if (
      start + a.packed > offset ||
      total >= zipLimit ||
      a.size > zipLimit ||
      (name === 'Project.json' && a.size > 128 * 1024 ** 2)
    )
      throw Error(tr('Недопустимый размер файла в ZIP'));
    let data = file.slice(start, start + a.packed, mime);
    if (a.method === 8) {
      const reader = data.stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();
      const parts = [];
      let size = 0;
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if ((size += value.length) > a.size) {
          await reader.cancel();
          throw Error(tr('Неверный размер в ZIP'));
        }
        parts.push(value);
      }
      data = new Blob(parts, { type: mime });
    } else if (a.method !== 0) throw Error(tr('Неизвестное сжатие ZIP'));
    if (data.size !== a.size || (await checksum(data)) !== a.crc)
      throw Error(tr('Повреждён файл ') + name);
    return { blob: data, crc: a.crc };
  };
}
