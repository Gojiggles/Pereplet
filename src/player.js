// Executed inside SugarCube as Story JavaScript.
function player(P, rules) {
  const R = rules(P);
  document.documentElement.lang = P.language;
  // Start a new run on opening the HTML. Explicit slot and disk saves stay intact.
  SugarCube.session.delete('state');
  Config.history.maxStates = 100;
  let collapsed = window.innerWidth < 700,
    panelScroll = 0,
    rightScroll = 0,
    rightClosed = !P.theme.rightOpen || innerWidth < 880;
  const styles = new Map(P.styles.map((x) => [x.id, x]));
  Config.saves.id = 'pereplet-' + P.ifid;
  Config.saves.maxSlotSaves = 1;
  Config.saves.maxAutoSaves = 0;
  Config.passages.nobr = true;
  const index = (a) => new Map(a.map((o) => [o.id, o])),
    scenes = index(P.scenes),
    actions = index(P.actions),
    params = index(P.params);

  const el = (tag, cls = '', text = '') => {
    let e = document.createElement(tag);
    e.className = cls;
    e.textContent = text;
    return e;
  };
  const resources = index(P.assets);
  const image = (src) => {
    let i = el('img');
    i.src = resources.get(src).url;
    i.alt = '';
    return i;
  };
  // SugarCube takes a snapshot after :passageinit. Initialise before that snapshot.
  $(document).on(':passageinit', () => {
    if (!State.variables.rpg) {
      try {
        State.variables.rpg = R.initial();
      } catch (e) {
        State.variables.rpg = { startError: e.message };
      }
    }
  });
  Macro.add('rpgscene', {
    handler() {
      let s = State.variables.rpg,
        scene = scenes.get(s.scene);
      if (!scene) {
        this.output.append(
          el(
            'p',
            'notice',
            s.startError
              ? tr('Ошибка при входе. ') + s.startError
              : tr('Сцена отсутствует в этой версии игры.')
          )
        );
        let again = el('button', '', tr('Начать заново'));
        again.onclick = () => location.reload();
        this.output.append(again);
        return;
      }
      const root = el('div', 'adventure'),
        aside = el('aside', 'side'),
        head = el('div', 'sideHead'),
        panel = el('div', 'sideContent'),
        right = el('aside', 'rightPanel'),
        rightPanel = el('div', 'sideContent'),
        foot = el('div', 'sideFoot'),
        story = el('article'),
        notice = el('div', 'notice');
      this.output.append(root);
      root.style.setProperty('--side', P.theme.sidebarWidth + 'px');
      root.style.setProperty('--story', P.theme.storyWidth + 'px');
      root.append(aside, story);
      function paint(root, scene) {
        const backdrop = scene.background || P.theme.background;
        if (backdrop) {
          const tint = 'color-mix(in srgb, var(--bg) ' + P.theme.shade + '%,transparent)';
          root.style.backgroundImage =
            'linear-gradient(' + tint + ',' + tint + '), url("' + resources.get(backdrop).url + '")';
          root.classList.add('withBackdrop');
        }
      }
      paint(root, scene);
      root.style.setProperty('--right', P.theme.rightWidth + 'px');
      right.setAttribute('aria-label', tr('Правая панель'));
      aside.setAttribute('aria-label', tr('Левая панель'));
      if (P.rightbar.length) {
        right.append(rightPanel);
        root.append(right);
      }
      aside.append(head, panel, foot);
      notice.setAttribute('role', 'status');

      const alertMsg = (x) => {
        const target = (layers.at(-1)?.body || story).querySelector('.notice') || notice;
        target.textContent = String(x);
        if (target.isConnected) target.scrollIntoView({ block: 'nearest' });
      };
      function matches(g) {
        try {
          return R.test(g, s);
        } catch (e) {
          alertMsg(tr('Ошибка условия. ') + e.message);
          return false;
        }
      }
      function linkedButton(link, name, available, cls = '', style = '') {
        let prepared;
        try {
          if (available) prepared = R.prepare(link, s);
        } catch (e) {
          alertMsg(e.message);
        }
        return button(name, () => act([prepared.call]), !!prepared?.ok, cls, style);
      }
      function button(name, fn, enabled = true, cls = '', style = '') {
        const b = el('button', cls, name);
        if (name) b.setAttribute('aria-label', name);
        b.type = 'button';
        b.disabled = !enabled;
        const preset = styles.get(style || P.defaultStyle);
        if (preset && !cls.includes('collapse') && cls !== 'subClose' && cls !== 'bagEntry') {
          Object.assign(b.style, {
            background: preset.bg,
            color: preset.fg,
            border: preset.border + 'px solid ' + preset.outline,
            borderRadius: { square: '0px', round: '8px', soft: '16px', pill: '999px' }[preset.shape],
            boxShadow: preset.shadow ? '0 3px ' + preset.shadow + 'px ' + preset.shade : 'none',
          });
        }
        b.onclick = async () => {
          if (!b.isConnected || (layers.length && !layers.at(-1).window.contains(b))) return;
          try {
            await fn();
          } catch (e) {
            alertMsg(e.message || e);
          }
        };
        return b;
      }
      // Windows live only in this passage's DOM. SugarCube snapshots contain
      // the effects of their actions but never a stack of open dialogs.
      const layers = [];
      function move(next) {
        State.variables.rpg = next;
        Engine.play('Scene_' + next.scene);
      }
      const values = (state) => JSON.stringify([state.p, state.i]);
      function commitLocal(next, changed) {
        // Keep history independent of later in-place edits to active variables.
        const snapshot = JSON.parse(JSON.stringify(next));
        // The active moment and the current history snapshot are distinct.
        // Discard a future branch only when the player changed game data.
        if (changed && State.activeIndex + 1 < State.size) {
          const data = State.marshalForSave();
          data.history.length = data.index + 1;
          data.history[data.index].variables.rpg = snapshot;
          State.unmarshalForSave(data);
          forward.disabled = true;
        } else {
          State.current.variables.rpg = snapshot;
          State.variables.rpg = next;
        }
        s = State.variables.rpg;
      }
      function releaseContent(container) {
        for (const child of container.querySelectorAll('audio,video,.mini')) child.cleanup?.();
      }
      function drop() {
        const layer = layers.pop();
        if (layers.length) layers.at(-1).window.inert = false;
        releaseContent(layer.body);
        layer.window.close();
        layer.window.remove();
        root.classList.toggle('hasSubscene', !!layers.length);
      }
      function show(id, parentLog, source) {
        const bag = id === '@inventory';
        const child = bag ? { name: source?.name || tr('Инвентарь') } : scenes.get(id);
        const wnd = el('dialog', 'subscene'),
          titlebar = el('div', 'subHead'),
          body = el('article', 'subBody');
        const title = el('h2', '', child.name);
        const close = button('×', () => act([], '', 'close'), true, 'subClose');
        close.setAttribute('aria-label', tr('Закрыть подсцену'));
        close.title = tr('Закрыть подсцену · Esc');
        close.autofocus = true;
        titlebar.append(title, close);
        wnd.setAttribute('aria-label', child.name);
        wnd.dataset.scene = id;
        wnd.append(titlebar, body);
        if (!bag && (child.background || P.theme.background)) paint(wnd, child);
        wnd.oncancel = (e) => {
          e.preventDefault();
          if (wnd === layers.at(-1)?.window) close.click();
        };
        root.append(wnd);
        root.classList.add('hasSubscene');
        if (layers.length) layers.at(-1).window.inert = true;
        layers.push({ id, window: wnd, body, stamp: values(s), parentLog });
        if (bag) {
          wnd.classList.add('inventoryWindow');
          // A search input normally consumes Escape to clear the query.
          // Always close just this layer, even inside the editor's preview dialog.
          wnd.addEventListener('keydown', (e) => {
            if (e.key !== 'Escape' || e.isComposing || wnd !== layers.at(-1)?.window) return;
            e.preventDefault();
            e.stopPropagation();
            if (!e.repeat) close.click();
          });
          layers.at(-1).refresh = inventoryUI(body, source?.cat ?? null);
        } else draw(child, body, true);
        wnd.showModal();
      }
      $(document).one(':passageinit', () => {
        while (layers.length) drop();
        releaseContent(root);
      });
      let storyStamp = values(s);
      function updateBody() {
        const top = layers.at(-1),
          body = top?.body || story,
          stamp = values(s);
        if (top?.refresh) {
          top.refresh();
          return;
        }
        const same = stamp === (top ? top.stamp : storyStamp);
        const offset = body.scrollTop;
        if (same) {
          body.querySelector(':scope > .notice').textContent = '';
          const log = body.querySelector(':scope > .log');
          log.textContent = s.log.join('\n');
          log.hidden = !s.log.length;
        } else {
          const focus = document.activeElement;
          const selected = focus?.classList.contains('choiceButton') ? focus.dataset.choice : null;
          releaseContent(body);
          body.replaceChildren();
          draw(top ? scenes.get(top.id) : scene, body, !!top);
          if (top) top.stamp = stamp;
          else storyStamp = stamp;
          if (selected)
            body.querySelector('[data-choice="' + selected + '"]')?.focus({ preventScroll: true });
          body.scrollTop = offset;
        }
      }
      function act(calls, to = '', mode = 'story', score = null, source = null, fields = []) {
        if (!root.isConnected) return;
        const { next, ids, local } = R.route(
          s,
          layers.map((x) => x.id),
          calls,
          to,
          mode,
          score,
          fields
        );
        if (!local) return move(next);
        const parentLog = s.log;
        if (ids.length < layers.length && !next.log.length) next.log = layers[ids.length].parentLog;
        const changed = values(s) !== values(next);
        commitLocal(next, changed);
        if (changed) {
          for (const [target, list] of [
            [panel, P.sidebar],
            [rightPanel, P.rightbar],
          ]) {
            const pos = target.scrollTop;
            releaseContent(target);
            target.replaceChildren();
            sidebar(target, list);
            target.scrollTop = pos;
          }
        }
        if (ids.length > layers.length) show(ids.at(-1), parentLog, source);
        else {
          while (layers.length > ids.length) drop();
          updateBody();
        }
      }
      function resume() {
        // Preserve everything earned on the page, but skip the origin's enter list.
        const next = R.turn(s, [], s.origin, null, true);
        delete next.origin;
        move(next);
      }
      const back = button(tr('Назад'), () => Engine.backward(), State.activeIndex > 0, 'back');
      const forward = button(
        tr('Вперёд'),
        () => Engine.forward(),
        State.activeIndex + 1 < State.size,
        'forward'
      );
      const collapse = button(
        '',
        () => {
          collapsed = !collapsed;
          if (!collapsed && innerWidth < 880) rightClosed = true;
          layout();
        },
        true,
        'collapse'
      );
      const toggleRight = button(
        '',
        () => {
          rightClosed = !rightClosed;
          if (!rightClosed && innerWidth < 880) collapsed = true;
          layout();
        },
        true,
        'collapseRight'
      );
      if (P.rightbar.length) root.append(toggleRight);
      function layout() {
        const closed = rightClosed || !P.rightbar.length;
        root.classList.toggle('rightClosed', closed);
        right.inert = closed;
        toggleRight.textContent = closed ? '‹' : '›';
        toggleRight.title = closed ? tr('Развернуть правую панель') : tr('Свернуть правую панель');
        toggleRight.setAttribute('aria-label', toggleRight.title);
        toggleRight.setAttribute('aria-expanded', String(!closed));
        root.classList.toggle('collapsed', collapsed);
        collapse.textContent = collapsed ? '›' : '‹';
        collapse.setAttribute('aria-expanded', String(!collapsed));
        collapse.title = collapsed ? tr('Развернуть панель') : tr('Свернуть панель');
        collapse.setAttribute('aria-label', collapse.title);
        aside.inert = collapsed;
      }
      root.append(collapse);
      layout();
      function resize() {
        if (innerWidth < 880 && !collapsed && !rightClosed && P.rightbar.length) {
          rightClosed = true;
          layout();
        }
      }
      window.addEventListener('resize', resize);
      $(document).one(':passageinit', () => window.removeEventListener('resize', resize));
      const historyButtons = el('div', 'history');
      historyButtons.append(back, forward);
      head.append(historyButtons, el('strong', 'gameTitle', P.title));
      const dialog = el('dialog', 'saveMenu');
      const status = el('div', 'saveStatus');
      const file = el('input');
      file.type = 'file';
      file.hidden = true;
      file.accept = '.save';
      file.onchange = async (e) => {
        try {
          if (file.files.length) {
            await Save.disk.load(e);
            dialog.close();
            Engine.show();
          }
        } catch (err) {
          status.textContent = tr('Не удалось открыть сохранение. ') + err.message;
        } finally {
          file.value = '';
        }
      };
      const local = Save.browser.slot.isEnabled();
      const loadBtn = button(tr('Загрузить'), async () => {
        try {
          await Save.browser.slot.load(0);
          dialog.close();
          Engine.show();
        } catch (e) {
          status.textContent = tr('Не удалось загрузить игру. ') + e.message;
        }
      });
      function slot() {
        const saved = local ? Save.browser.slot.get(0) : null;
        loadBtn.disabled = !saved;
        status.textContent = !local
          ? tr('Для сохранения используйте файл.')
          : saved
            ? saved.desc +
              ' · ' +
              new Date(saved.date).toLocaleString(P.language === 'en' ? 'en-GB' : 'ru-RU')
            : tr('Пока нет сохранения в браузере.');
      }
      const saveBtn = button(
        tr('Сохранить'),
        () => {
          try {
            Save.browser.slot.save(0, scene.name);
            slot();
            dialog.close();
            alertMsg(tr('Игра сохранена в браузере.'));
          } catch (e) {
            status.textContent = tr('Ошибка сохранения. ') + e.message;
          }
        },
        local
      );
      dialog.append(
        el('h2', '', tr('Сохранения')),
        status,
        saveBtn,
        loadBtn,
        button(tr('В файл'), () => Save.disk.save('Progress')),
        button(tr('Из файла'), () => file.click()),
        file,
        button(tr('Закрыть'), () => dialog.close(), true, 'closeSave')
      );
      root.append(dialog);
      foot.append(
        button(tr('Сохранения'), () => {
          slot();
          dialog.showModal();
        }),
        button(tr('Заново'), () => {
          if (!confirm(tr('Начать игру заново?'))) return;
          const initial = R.initial();
          State.reset();
          panelScroll = rightScroll = 0;
          move(initial);
        })
      );
      function minigame(b, a) {
        const box = el('div', 'mini');
        let disposed = true;
        function start() {
          if (!root.isConnected || !box.isConnected) return;
          const frame = el('iframe', 'miniFrame');
          frame.title = b.label;
          frame.height = b.height;
          frame.setAttribute('sandbox', 'allow-scripts');
          frame.setAttribute('referrerpolicy', 'no-referrer');
          const prefix =
            "<meta charset=\"utf-8\"><meta http-equiv=\"Content-Security-Policy\" content=\"default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; media-src data: blob:; font-src data:; base-uri 'none'; form-action 'none'\">" +
            '<script>window.Pereplet=Object.freeze({finish:function(result,score=0){parent.postMessage({type:"pereplet-result",result,score},"*")}});<\/script>';
          frame.srcdoc =
            prefix + (a.mime === 'text/html' ? a.source : '<body><script>' + a.source + '<\/script>');
          disposed = false;
          function stop() {
            disposed = true;
            window.removeEventListener('message', receive);
            box.cleanup = null;
            frame.remove();
            box.replaceChildren(launch);
          }
          function receive(e) {
            if (
              disposed ||
              !box.isConnected ||
              e.source !== frame.contentWindow ||
              (layers.length && !layers.at(-1).body.contains(box))
            )
              return;
            const x = e.data;
            if (
              x?.type !== 'pereplet-result' ||
              !['win', 'lose'].includes(x.result) ||
              !Number.isFinite(x.score)
            )
              return;
            stop();
            try {
              act(
                b[x.result],
                b[x.result + 'To'],
                b[x.result + 'Mode'] || 'story',
                b.score ? { id: b.score, value: x.score } : null
              );
            } catch (err) {
              alertMsg(err.message);
            }
          }
          window.addEventListener('message', receive);
          box.cleanup = stop;
          box.replaceChildren(frame, button(tr('Закрыть без результата'), stop, true, 'resume'));
        }
        const launch = button(b.label, start, true, 'launch');
        box.append(launch);
        return box;
      }
      function media(b) {
        const a = resources.get(b.src);
        if (b.kind === 'game') return minigame(b, a);
        const av = ['audio', 'video'].includes(b.kind);
        const node = av ? el(b.kind) : image(b.src);
        node.className = 'illustration ' + b.align;
        node.style.width = b.size === 'auto' ? 'auto' : b.size + '%';
        node.setAttribute('aria-label', a.name);
        node.onerror = () => {
          node.replaceWith(
            el(
              'small',
              'notice',
              tr('Не удалось открыть «') + a.name + tr('». Проверьте файл и формат.')
            )
          );
        };
        if (av) {
          node.controls = b.controls;
          node.autoplay = b.autoplay;
          node.muted = b.muted;
          node.defaultMuted = b.muted;
          node.loop = b.loop;
          node.playsInline = true;
          node.preload = 'metadata';
          node.src = a.url;
          node.cleanup = () => node.pause();
        }
        return node;
      }
      function bagIcon() {
        const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        svg.setAttribute('viewBox', '0 0 24 24');
        svg.setAttribute('aria-hidden', 'true');
        svg.innerHTML =
          '<path d="M9 5V4a2 2 0 012-2h2a2 2 0 012 2v1M8 5h8a4 4 0 014 4v10a2 2 0 01-2 2H6a2 2 0 01-2-2V9a4 4 0 014-4ZM8 21v-6a2 2 0 012-2h4a2 2 0 012 2v6M9 9h6M12 13v2" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/>';
        return svg;
      }
      function inventoryUI(body, category) {
        const filter = el('div', 'bagFilter'),
          search = el('input'),
          cats = el('select'),
          sort = el('select'),
          grid = el('div', 'bagGrid'),
          list = el('div', 'bagList'),
          detail = el('div', 'bagDetail'),
          notice = el('div', 'notice'),
          log = el('div', 'log');
        let selected = '',
          owned = [],
          filtered = [];
        const entries = new Map();
        search.type = 'search';
        search.placeholder = tr('Найти предмет…');
        search.setAttribute('aria-label', tr('Поиск по инвентарю'));
        cats.setAttribute('aria-label', tr('Категория'));
        sort.setAttribute('aria-label', tr('Сортировка'));
        sort.append(
          new Option(tr('По порядку'), 'order'),
          new Option(tr('По названию'), 'name'),
          new Option(tr('По количеству'), 'qty')
        );
        filter.append(search);
        if (category === null) filter.append(cats);
        filter.append(sort);
        grid.append(list, detail);
        body.append(notice, filter, grid);
        log.setAttribute('role', 'status');
        notice.setAttribute('role', 'alert');
        const icon = (i) => {
          const box = el('span', 'bagThumb');
          if (i.image) {
            const pic = image(i.image);
            pic.loading = 'lazy';
            box.append(pic);
          } else box.append(bagIcon());
          return box;
        };
        function describe() {
          const item = filtered.find((i) => i.id === selected);
          detail.replaceChildren();
          if (item) {
            const title = el('div', 'bagName');
            title.append(
              icon(item),
              el('strong', '', item.name),
              el('b', 'bagCount', '× ' + s.i[item.id])
            );
            detail.append(title);
            if (item.cat) detail.append(el('small', 'bagPath', item.cat));
            detail.append(el('p', 'bagDesc', item.desc));
            const links = el('div', 'bagActions');
            for (const link of item.links) {
              const a = actions.get(link.id);
              const use = linkedButton(link, link.name || a.name, matches(link.when), 'useItem');
              links.append(use);
            }
            if (links.childElementCount) detail.append(links);
            else detail.append(el('small', '', tr('Нет действий')));
          } else
            detail.append(
              el('p', 'bagEmpty', owned.length ? tr('Ничего не найдено') : tr('Инвентарь пуст'))
            );
          detail.append(log);
          detail.scrollTop = 0;
        }
        function filterItems(reset = false) {
          const scroll = reset ? 0 : list.scrollTop,
            query = search.value.trim().toLowerCase();
          filtered = owned.filter(
            (i) =>
              (category !== null || !cats.value || cats.value === ':' + i.cat) &&
              (!query || [i.name, i.desc, i.cat].join(' ').toLowerCase().includes(query))
          );
          if (sort.value === 'name') filtered.sort((a, b) => a.name.localeCompare(b.name, P.language));
          if (sort.value === 'qty') filtered.sort((a, b) => s.i[b.id] - s.i[a.id]);
          if (!filtered.some((i) => i.id === selected)) selected = filtered[0]?.id || '';
          if (reset) selected = filtered[0]?.id || '';
          list.replaceChildren();
          const batch = document.createDocumentFragment();
          for (const i of filtered) {
            let entry = entries.get(i.id);
            if (!entry) {
              entry = button(
                i.name,
                () => {
                  selected = i.id;
                  list.querySelector('[aria-pressed=true]')?.setAttribute('aria-pressed', 'false');
                  entry.setAttribute('aria-pressed', 'true');
                  describe();
                },
                true,
                'bagEntry'
              );
              entry.replaceChildren(icon(i), el('span', '', i.name), el('b', 'bagAmount'));
              entries.set(i.id, entry);
            }
            entry.setAttribute('aria-pressed', String(i.id === selected));
            entry.lastElementChild.textContent = '× ' + s.i[i.id];
            batch.append(entry);
          }
          list.append(batch);
          list.scrollTop = scroll;
          describe();
        }
        function refresh() {
          owned = P.items.filter((i) => s.i[i.id] > 0 && (category === null || category === i.cat));
          const prev = cats.value;
          cats.replaceChildren(new Option(tr('Все категории'), ''));
          for (const cat of new Set(owned.map((i) => i.cat)))
            cats.append(new Option(cat || tr('Без категории'), ':' + cat));
          if ([...cats.options].some((o) => o.value === prev)) cats.value = prev;
          log.textContent = s.log.join('\n');
          log.hidden = !s.log.length;
          notice.textContent = '';
          filterItems();
        }
        search.oninput = cats.onchange = sort.onchange = () => filterItems(true);
        refresh();
        return refresh;
      }

      function sidebar(panel, blocks) {
        function parameter(p, b = {}) {
          const row = el('div', 'stat'),
            v = s.p[p.id],
            max = p.max ? R.expr(p.max, s) : 100,
            min = p.min ? R.expr(p.min, s) : 0;
          row.title = p.desc;
          row.append(
            el('span', '', p.system ? tr(p.name) : p.name),
            el('b', '', R.fmt('⟦' + p.id + '⟧', s) + (b.view === 'bar' && p.max ? ' / ' + max : ''))
          );
          if (b.view === 'points') {
            const count = Math.max(0, Math.floor(v / b.step)),
              label = row.querySelector('b');
            label.textContent =
              count > 0
                ? b.symbol.repeat(Math.min(count, 100)) + (count > 100 ? '… × ' + count : '')
                : '0';
            label.className = 'points';
            label.style.color = b.color;
            label.title = String(v);
            label.setAttribute('aria-label', String(v));
          }
          panel.append(row);
          if (b.view === 'bar') {
            const bar = el('div', 'bar'),
              fill = el('div');
            fill.style.background = b.color;
            fill.style.width =
              (max > min ? Math.max(0, Math.min(100, (100 * (v - min)) / (max - min))) : 0) + '%';
            bar.append(fill);
            panel.append(bar);
          }
        }
        function item(i) {
          const box = el('section');
          if (i.image) box.append(image(i.image));
          box.append(el('b', '', i.name + ' × ' + s.i[i.id]), el('small', '', i.desc));
          for (const link of i.links) {
            const a = actions.get(link.id);
            box.append(linkedButton(link, link.name || a.name, matches(link.when)));
          }
          panel.append(box);
        }
        function collection(b) {
          const inventory = b.kind === 'inventory';
          if (!inventory && b.manual) {
            if (!b.rows.length) return;
            if (b.name) panel.append(el('h2', '', b.name));
            let last;
            for (const r of b.rows) {
              const x = params.get(r.id);
              if (x.cat && x.cat !== last && b.cat === null) panel.append(el('h4', '', x.cat));
              last = x.cat;
              parameter(x, r);
            }
            return;
          }
          let list = inventory
            ? P.items.filter((i) => s.i[i.id] > 0)
            : P.params.filter((p) => !p.system).sort((a, b) => a.order - b.order);
          const cats = new Map();
          for (const x of list) {
            if (b.cat !== null && b.cat !== x.cat) continue;
            if (!cats.has(x.cat)) cats.set(x.cat, []);
            cats.get(x.cat).push(x);
          }
          if (!inventory && !cats.size) return;
          if (b.name) panel.append(el('h2', '', b.name));
          if (inventory && !cats.size) panel.append(el('small', '', tr('Пусто')));
          for (const [cat, entries] of cats) {
            if (cat && b.cat === null) panel.append(el('h4', '', cat));
            entries.forEach(inventory ? item : (p) => parameter(p));
          }
        }
        for (const b of blocks) {
          if (!matches(b.when)) continue;
          switch (b.kind) {
            case 'text':
              panel.append(el('p', '', R.fmt(b.text, s)));
              break;
            case 'image':
            case 'animation':
            case 'video':
            case 'audio':
              panel.append(media(b));
              break;
            case 'heading':
              panel.append(el('h2', '', b.name));
              break;
            case 'separator':
              panel.append(el('hr'));
              break;
            case 'param':
              parameter(params.get(b.id), b);
              break;
            case 'group':
            case 'inventory':
              if (b.kind === 'inventory' && b.display === 'window') {
                const count = P.items.filter(
                  (i) => s.i[i.id] > 0 && (b.cat === null || b.cat === i.cat)
                ).length;
                const open = button(
                  b.name || tr('Инвентарь'),
                  () => act([], '', 'inventory', null, b),
                  true,
                  'bagButton',
                  b.style
                );
                const label = el('span', '', open.textContent);
                open.replaceChildren(bagIcon(), label, el('b', 'bagCount', String(count)));
                panel.append(open);
              } else collection(b);
              break;
            case 'action':
              panel.append(linkedButton(b, b.name, matches(b.enabled), 'sideAction', b.style));
              break;
            case 'scene':
              panel.append(
                button(
                  b.name,
                  () => act([], b.id, b.mode),
                  matches(b.enabled) && !(b.mode === 'page' && s.scene === b.id),
                  'sideAction',
                  b.style
                )
              );
              break;
          }
        }
      }
      sidebar(panel, P.sidebar);
      sidebar(rightPanel, P.rightbar);
      rightPanel.onscroll = () => {
        if (rightPanel.isConnected && !rightClosed) rightScroll = rightPanel.scrollTop;
      };
      panel.onscroll = () => {
        if (panel.isConnected && !collapsed) panelScroll = panel.scrollTop;
      };
      $(document).one(':passagedisplay', () => {
        panel.scrollTop = panelScroll;
        rightPanel.scrollTop = rightScroll;
      });
      draw(scene, story, false);
      function playerField(b, inputs) {
        const p = params.get(b.id),
          number = p.type === 'number',
          flag = p.type === 'boolean';
        const field = el('label', 'playerField');
        const title = b.label || p.name;
        field.append(el('span', '', title + (b.required && p.type === 'string' ? ' *' : '')));
        const control = el(flag ? 'select' : !number && b.multiline ? 'textarea' : 'input');
        control.dataset.param = b.id;
        if (flag) {
          control.append(new Option(tr('Да'), 'true'), new Option(tr('Нет'), 'false'));
        } else if (number) {
          control.type = 'number';
          control.step = b.integer ? '1' : 'any';
          control.required = true;
          const bounds = [p.min, p.max].map((e, j) => (e ? R.expr(e, s) : j ? '∞' : '−∞'));
          if (p.min || p.max) field.append(el('small', '', bounds.join(' … ')));
        } else {
          control.placeholder = b.placeholder;
          control.maxLength = b.maxLength;
          control.required = b.required;
          if (b.multiline) control.rows = 3;
        }
        control.value = String(s.p[b.id]);
        field.append(control);
        inputs.push(() => {
          const value = flag ? control.value === 'true' : number ? control.valueAsNumber : control.value;
          if (number && b.integer && !Number.isInteger(value)) {
            control.focus();
            throw Error(tr('Введите целое число') + ' · ' + title);
          }
          if (
            !control.checkValidity() ||
            (p.type === 'string' && ((b.required && !value.trim()) || value.length > b.maxLength))
          ) {
            control.focus();
            throw Error(tr('Проверьте поле') + ' · ' + title);
          }
          return { id: p.id, value, required: b.required, maxLength: b.maxLength };
        });
        return field;
      }
      function draw(scene, story, modal) {
        const inputs = [];
        const readFields = () => inputs.map((read) => read());
        story.append(modal ? el('div', 'notice') : notice);
        if (!modal && s.origin) story.append(button(tr('Вернуться к сюжету'), resume, true, 'resume'));
        // Retain the leading illustration(s) above the heading in migrated stories.
        let heading = modal;
        for (const b of scene.blocks) {
          if (!matches(b.when)) continue;
          if (!heading && !['image', 'animation'].includes(b.kind)) {
            story.append(el('h1', '', scene.name));
            heading = true;
          }
          story.append(
            b.kind === 'input'
              ? playerField(b, inputs)
              : b.kind !== 'text'
                ? media(b)
                : el('p', '', R.fmt(b.text, s))
          );
        }
        if (!heading) story.append(el('h1', '', scene.name));
        if (inputs.length) {
          const apply = button(
            tr('Применить'),
            () => {
              const fields = readFields();
              if (fields.every((f) => s.p[f.id] === f.value))
                return alertMsg(tr('Значения не изменились'));
              act([], '', 'stay', null, null, fields);
            },
            true,
            'applyFields'
          );
          story.append(apply);
        }
        const log = el('div', 'log', s.log.join('\n'));
        log.hidden = !s.log.length;
        log.setAttribute('role', 'status');
        story.append(log);
        for (const group of [{ id: '' }, ...scene.groups]) {
          if (group.when && !matches(group.when)) continue;
          const grid = el('div', 'choiceGrid');
          const columns = group.columns || scene.columns;
          grid.style.setProperty('--columns', columns);
          grid.dataset.columns = columns;
          for (const [idx, c] of scene.choices.entries()) {
            if (!modal && ['close', 'closeAll'].includes(c.mode)) continue;
            if (c.group !== group.id || !matches(c.visible)) continue;
            const ok = matches(c.enabled);
            grid.append(
              button(
                (ok ? '' : '🔒 ') + c.name,
                () => act(c.calls, c.to, c.mode, null, null, c.submit === false ? [] : readFields()),
                ok,
                'choiceButton',
                c.style || group.style
              )
            );
            grid.lastElementChild.dataset.choice = String(idx);
          }
          if (!grid.childElementCount) continue;
          if (group.name) story.append(el('h2', 'choiceHeading', group.name));
          story.append(grid);
        }
      }
    },
  });
}
