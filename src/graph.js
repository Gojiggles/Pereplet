const W = 232,
  H = 166;
let camera = null,
  drag = null;
function graphHTML() {
  return (
    '<div id="canvas"><div class="graphbar">' +
    '<div class="search">' +
    ico('search') +
    tr('<input id="search" placeholder="Поиск сцен" autocomplete="off"></div>') +
    tool('list', tr('Все сцены'), (e) => showScenes(e, '')) +
    button(tr('Сцена'), 'plus', create, 'accent') +
    '</div>' +
    '<div id="world"><svg id="links" width="1" height="1"></svg>' +
    P.scenes
      .map((s) => {
        let start = P.start === s.id,
          cover =
            flatBlocks(s).find((b) => (b.kind === 'image' || b.kind === 'animation') && b.src)?.src ||
            s.background;
        const page = [...P.sidebar, ...P.rightbar].some(
          (b) => b.kind === 'scene' && b.mode === 'page' && b.id === s.id,
        );
        return (
          '<button class="node ' +
          (s.id === selected.scenes ? 'selected' : '') +
          '" data-node="' +
          s.id +
          '">' +
          '<div class="land">' +
          (cover ? '<img draggable="false" src="' + previewURL(cover) + '">' : ico('book', 35)) +
          (start ? '<span class="badge">' + ico('flag', 13) + tr('Старт</span>') : '') +
          '</div>' +
          '<div class="nodeTitle">' +
          h(s.name || tr('Без названия')) +
          '</div><div class="nodeInfo">' +
          (page
            ? ico('book', 14) + tr('Страница')
            : buttonsOf(s).length
              ? ico('scenes', 15) + tr('Кнопки · ') + buttonsOf(s).length
              : ico('flag', 14) + tr('Финал')) +
          (s.enter.length + s.exit.length
            ? '<span>' + ico('actions', 14) + (s.enter.length + s.exit.length) + '</span>'
            : '') +
          '</div></button>'
        );
      })
      .join('') +
    '</div><div class="zoom">' +
    tool('minus', tr('Уменьшить'), () => zoom(0.83)) +
    '<span id="scale"></span>' +
    tool('plus', tr('Увеличить'), () => zoom(1.2)) +
    tool('fit', tr('Показать все сцены'), fit) +
    '</div>' +
    tr('<div class="how">Перетащите поле · Пунктир — подсцена</div></div>')
  );
}
function showScenes(el, q) {
  let arr = P.scenes
    .filter((o) => match(o, q))
    .map((o) => [
      o.name,
      o.id === P.start ? 'flag' : 'scenes',
      () => {
        selectObj(o.id);
        focusNode(o);
      },
    ]);
  menu(el, arr.length ? arr : [[tr('Ничего не найдено'), 'search', () => {}]]);
}
function applyCamera() {
  const { x, y, z } = camera,
    c = $('#canvas');
  if (!c) return;
  $('#world').style.transform = 'translate(' + x + 'px,' + y + 'px) scale(' + z + ')';
  $('#scale').textContent = Math.round(z * 100) + '%';
  c.style.backgroundPosition = x + 'px ' + y + 'px';
  c.style.backgroundSize = 24 * z + 'px ' + 24 * z + 'px';
}
function fit() {
  const c = $('#canvas');
  if (!c) return;
  let a = P.scenes;
  if (!a.length) {
    camera = { x: 0, y: 0, z: 1 };
    applyCamera();
    return;
  }
  const xs = a.map((s) => s.x),
    ys = a.map((s) => s.y);
  const x = Math.min(...xs),
    y = Math.min(...ys),
    w = Math.max(...xs) - x + W,
    b = Math.max(...ys) - y + H;
  const z = Math.max(0.08, Math.min(1.22, (c.clientWidth - 90) / w, (c.clientHeight - 160) / b));
  camera = { x: (c.clientWidth - z * w) / 2 - z * x, y: (c.clientHeight - z * b) / 2 - z * y + 10, z };
  applyCamera();
}
function focusNode(o) {
  const c = $('#canvas');
  if (!c) return;
  camera.z = Math.max(0.8, camera.z);
  camera.x = c.clientWidth / 2 - (o.x + W / 2) * camera.z;
  camera.y = c.clientHeight / 2 - (o.y + H / 2) * camera.z;
  applyCamera();
}
function zoom(f, x = $('#canvas').clientWidth / 2, y = $('#canvas').clientHeight / 2) {
  let z = Math.max(0.08, Math.min(2.4, camera.z * f)),
    k = z / camera.z;
  camera = { x: x - (x - camera.x) * k, y: y - (y - camera.y) * k, z };
  applyCamera();
}
function sceneRoutes(scene) {
  const routes = buttonsOf(scene).map((c) => [c.to, c.mode]);
  for (const b of flatBlocks(scene))
    if (b.kind === 'game') routes.push([b.winTo, b.winMode], [b.loseTo, b.loseMode]);
  return routes.filter(([to]) => !!to);
}
function connections() {
  const svg = $('#links');
  if (!svg) return;
  let html =
    '<defs>' +
    ['#878fae', '#b19bff']
      .map(
        (col, i) =>
          '<marker id="arr' +
          i +
          '" markerWidth="9" markerHeight="9" refX="7" refY="4" orient="auto" markerUnits="userSpaceOnUse"><path d="M0,0 L8,4 L0,8Z" fill="' +
          col +
          '"/></marker>',
      )
      .join('') +
    '</defs>';
  let map = new Map(P.scenes.map((o) => [o.id, o]));
  for (let a of P.scenes) {
    const routes = sceneRoutes(a);
    for (let id of new Set(routes.map(([target]) => target))) {
      const modal = routes.some(([target, mode]) => target === id && mode === 'modal');
      const both = modal && routes.some(([target, mode]) => target === id && mode !== 'modal');
      let b = map.get(id);
      if (!b) continue;
      let active = +(a.id === selected.scenes || b.id === selected.scenes),
        color = modal ? (active ? '#72e5cc' : '#529893') : active ? '#b19bff' : '#878fae';
      let dx = b.x - a.x,
        dy = b.y - a.y,
        side = Math.abs(dx) > Math.abs(dy) * 1.15,
        sign = Math.sign(side ? dx : dy);
      let off = a !== b && sceneRoutes(b).some(([id]) => id === a.id) ? sign * 17 : 0;
      let x = a.x + W / 2 + (side ? (sign * W) / 2 : off),
        y = a.y + H / 2 + (side ? off : (sign * H) / 2);
      let u = b.x + W / 2 - (side ? sign * (W / 2 + 3) : -off),
        v = b.y + H / 2 - (side ? -off : sign * (H / 2 + 3));
      let m = sign * Math.max(36, Math.abs(side ? x - u : y - v) * 0.6);
      let d =
        'M' +
        x +
        ' ' +
        y +
        ' C' +
        (side ? [x + m, y, u - m, v] : [x, y + m, u, v - m]) +
        ',' +
        u +
        ',' +
        v;
      if (a === b) {
        x = a.x + W;
        y = a.y + 46;
        d = 'M' + x + ' ' + y + 'c58 -45 58 98 3 55';
      }
      html +=
        '<path d="' +
        d +
        (modal ? '" stroke-dasharray="' + (both ? '14 3 3 3' : '6 5') : '') +
        '" stroke-width="2.3" fill="none" stroke="' +
        color +
        '" marker-end="url(#arr' +
        active +
        ')"/><circle cx="' +
        x +
        '" cy="' +
        y +
        '" r="5" stroke="' +
        color +
        '" stroke-width="2" fill="#25283a"/>';
    }
  }
  svg.innerHTML = html;
}
function initGraph() {
  let c = $('#canvas');
  if (!c) return;
  for (let n of c.querySelectorAll('.node')) {
    let s = by(P.scenes, n.dataset.node);
    n.style.left = s.x + 'px';
    n.style.top = s.y + 'px';
    n.onclick = (e) => {
      if (e.detail === 0) selectObj(s.id);
    };
    n.oncontextmenu = (e) => {
      e.preventDefault();
      selected.scenes = s.id;
      tab = 0;
      render(true);
      objectMenu($('[data-node="' + s.id + '"]'));
    };
  }
  connections();
  camera ? applyCamera() : fit();
  let input = $('#search');
  input.oninput = () => showScenes(input, input.value);
  input.onfocus = () => showScenes(input, input.value);
  input.onkeydown = (e) => {
    if (e.key === 'Enter') $('#popup button')?.click();
  };
  c.onwheel = (e) => {
    e.preventDefault();
    let r = c.getBoundingClientRect();
    zoom(Math.exp(-0.0015 * e.deltaY), e.clientX - r.left, e.clientY - r.top);
  };
  c.onpointerdown = (e) => {
    if (e.target.closest('.graphbar,.zoom') || e.button > 1) return;
    let node = e.target.closest('.node'),
      o = node ? by(P.scenes, node.dataset.node) : camera;
    drag = { o, node, x: o.x, y: o.y, mx: e.clientX, my: e.clientY, moved: false };
    c.setPointerCapture(e.pointerId);
  };
  c.onpointermove = (e) => {
    if (!drag) return;
    let { o, node, x, y, mx, my } = drag,
      dx = e.clientX - mx,
      dy = e.clientY - my;
    if (!drag.moved && Math.hypot(dx, dy) < 4) return;
    if (!drag.moved && node) remember();
    drag.moved = true;
    o.x = x + dx / (node ? camera.z : 1);
    o.y = y + dy / (node ? camera.z : 1);
    if (node) {
      node.style.left = o.x + 'px';
      node.style.top = o.y + 'px';
      connections();
    } else applyCamera();
  };
  c.onpointerup = c.onpointercancel = () => {
    if (!drag) return;
    let { node, o, moved } = drag;
    drag = null;
    if (node) {
      if (moved) changed();
      selectObj(o.id);
    }
  };
}
