// Also embedded verbatim into the SugarCube story by the compiler.
// Preferences stay outside the project, saved games and undo stack.
function panelSizer(scope) {
  const prefix = 'pereplet.layout.' + scope + '.';
  const cache = new Map();
  function read(key) {
    if (!cache.has(key)) {
      let n = 0;
      try {
        n = Number(localStorage.getItem(prefix + key));
      } catch {}
      cache.set(key, Number.isFinite(n) && n > 0 ? n : 0);
    }
    return cache.get(key);
  }
  function save(key, n) {
    cache.set(key, n);
    try {
      if (n) localStorage.setItem(prefix + key, String(n));
      else localStorage.removeItem(prefix + key);
    } catch {}
  }
  function grip(key, label, options, existing) {
    const bar = existing || document.createElement('div');
    bar.classList.add('ppGrip');
    bar.dataset.panel = key;
    bar.tabIndex = 0;
    bar.setAttribute('role', 'separator');
    bar.setAttribute('aria-label', label);
    bar.title = label + ' · ' + tr('Потяните границу. Двойной щелчок сбрасывает размер.');
    const vertical = !!options.y,
      multiplier = options.factor || 1;
    bar.setAttribute('aria-orientation', vertical ? 'horizontal' : 'vertical');
    const axis = vertical ? 'clientY' : 'clientX';
    let now = 0,
      min = 0,
      max = 0,
      initial = 0,
      drag = null;
    function sync() {
      const [low, high, def] = options.bounds();
      min = Math.ceil(low);
      max = Math.max(min, Math.floor(high));
      initial = Math.round(def);
      apply(read(key) || initial);
    }
    function apply(v) {
      now = Math.max(min, Math.min(max, Math.round(v)));
      options.paint(now);
      for (const [k, x] of Object.entries({ now, min, max })) bar.setAttribute('aria-value' + k, x);
      bar.setAttribute('aria-valuetext', now + ' px');
    }
    function commit(reset = false) {
      save(key, reset ? 0 : now);
      options.done?.();
    }
    bar.onpointerdown = (e) => {
      if (e.button !== 0 || drag || !e.isPrimary) return;
      e.preventDefault();
      e.stopPropagation();
      sync();
      bar.focus({ preventScroll: true });
      bar.setPointerCapture(e.pointerId);
      drag = { id: e.pointerId, origin: e[axis], start: now };
      bar.classList.add('dragging');
      document.documentElement.dataset.ppDrag = vertical ? 'y' : 'x';
    };
    bar.onpointermove = (e) => {
      if (drag && drag.id === e.pointerId) apply(drag.start + (e[axis] - drag.origin) * multiplier);
    };
    function stop(e) {
      if (!drag || drag.id !== e.pointerId) return;
      const start = drag.start;
      drag = null;
      bar.classList.remove('dragging');
      delete document.documentElement.dataset.ppDrag;
      if (e.type === 'pointercancel') apply(start);
      else if (start !== now) commit();
    }
    bar.onpointercancel = bar.onpointerup = bar.onlostpointercapture = stop;
    bar.ondblclick = (e) => {
      e.preventDefault();
      sync();
      apply(initial);
      commit(true);
    };
    bar.onkeydown = (e) => {
      const delta = vertical ? { ArrowUp: -1, ArrowDown: 1 } : { ArrowLeft: -1, ArrowRight: 1 };
      if (!delta[e.key] && !['Home', 'End', 'Enter'].includes(e.key)) return;
      e.preventDefault();
      e.stopPropagation();
      sync();
      const reset = e.key === 'Enter';
      apply(
        reset
          ? initial
          : e.key === 'Home'
            ? min
            : e.key === 'End'
              ? max
              : now + delta[e.key] * Math.sign(multiplier) * (e.shiftKey ? 40 : 12),
      );
      commit(reset);
    };
    bar.syncSize = sync;
    return bar;
  }
  function dialog(box, key, refresh = () => {}) {
    const controls = [];
    for (const y of [false, true]) {
      const dim = y ? 'height' : 'width',
        prop = y ? 'offsetHeight' : 'offsetWidth';
      box.style[dim] = '';
      const bar = grip(key + '.' + dim, y ? tr('Высота окна') : tr('Ширина окна'), {
        y,
        factor: 2,
        bounds() {
          const old = box.style[dim];
          box.style[dim] = '';
          const natural = box[prop];
          box.style[dim] = old;
          const max = (y ? innerHeight : document.documentElement.clientWidth) * 0.96;
          return [Math.min(max, y ? 180 : 320), max, natural || max];
        },
        paint(n) {
          box.style[dim] = n + 'px';
          refresh();
        },
      });
      bar.classList.add('ppEdge', y ? 'ppBottom' : 'ppRight');
      box.append(bar);
      controls.push(bar);
    }
    return () => {
      if (box.open) for (const g of controls) g.syncSize();
    };
  }
  return { grip, dialog, read };
}
