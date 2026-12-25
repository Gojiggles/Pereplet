// Executed inside SugarCube as Story JavaScript.
function player(P, rules) {
  const R = rules(P);
  let pending = [];
  const sizes = panelSizer(P.previewLayout ? 'preview.' + P.previewLayout : 'game.' + P.ifid);
  document.documentElement.lang = P.language;
  // Start a new run on opening the HTML. Explicit slot and disk saves stay intact.
  SugarCube.session.delete('state');
  Config.history.maxStates = 100;
  let collapsed = window.innerWidth < 700,
    panelScroll = 0,
    rightScroll = 0,
    rightClosed = !P.theme.rightOpen || innerWidth < 880;
  const styles = new Map(P.styles.map((x) => [x.id, x]));
  Config.saves.id = 'pereplet-2-' + P.ifid;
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
        const first = R.startGame();
        State.variables.rpg = first.next;
        pending = first.ids;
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
              : tr('Сцена отсутствует в этой версии игры.'),
          ),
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
      function move(next, ids = []) {
        pending = ids;
        State.variables.rpg = next;
        Engine.play('Scene_' + next.scene);
      }
      const values = (state) =>
        JSON.stringify([
          state.p,
          state.i,
          state.bags,
          state.active,
          state.portraits,
          state.fields,
          state.rolls,
        ]);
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
        layer.observer?.disconnect();
        layer.window.close();
        layer.window.remove();
        root.classList.toggle('hasSubscene', !!layers.length);
      }
      function show(id, parentLog, source) {
        const bag = id === '@inventory',
          trade = id === '@trade';
        const child = trade ? source : bag ? { name: source?.name || tr('Инвентарь') } : scenes.get(id);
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
        if (!bag && !trade && (child.background || P.theme.background)) paint(wnd, child);
        wnd.oncancel = (e) => {
          e.preventDefault();
          if (wnd === layers.at(-1)?.window) close.click();
        };
        root.append(wnd);
        root.classList.add('hasSubscene');
        if (layers.length) layers.at(-1).window.inert = true;
        layers.push({ id, window: wnd, body, stamp: values(s), parentLog });
        if (trade) {
          const layer = layers.at(-1);
          layer.trade = source;
          layer.refresh = () => {
            const y = body.scrollTop;
            const log = el('div', 'log', s.log.join('\n'));
            log.hidden = !s.log.length;
            body.replaceChildren(el('div', 'notice'), tradeBlock(source), log);
            body.scrollTop = y;
          };
          layer.refresh();
        } else if (bag) {
          wnd.classList.add('inventoryWindow');
          // A search input normally consumes Escape to clear the query.
          // Always close just this layer, even inside the editor's preview dialog.
          wnd.addEventListener('keydown', (e) => {
            if (e.key !== 'Escape' || e.isComposing || wnd !== layers.at(-1)?.window) return;
            e.preventDefault();
            e.stopPropagation();
            if (!e.repeat) close.click();
          });
          layers.at(-1).refresh = inventoryUI(body, source?.cat ?? null, source?.store);
        } else draw(child, body, true);
        wnd.showModal();
        const l = layers.at(-1);
        l.sizeDialog = sizes.dialog(wnd, bag ? 'inventory' : 'subscene', () => l.resizeBag?.());
        l.sizeDialog();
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
      function act(
        calls,
        to = '',
        mode = 'story',
        score = null,
        source = null,
        fields = [],
        update = null,
      ) {
        if (!root.isConnected) return;
        const { next, ids, local, retained } = R.route(
          s,
          layers.map((x) => x.id),
          calls,
          to,
          mode,
          score,
          fields,
          update,
          layers.find((l) => l.trade)?.trade || (mode === 'trade' ? source : null),
        );
        if (!local) return move(next, ids);
        const parentLog = s.log;
        if (retained < layers.length && !next.log.length) next.log = layers[retained].parentLog;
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
        while (layers.length > retained) drop();
        if (changed || ids.length === retained) updateBody();
        for (const id of ids.slice(retained)) show(id, parentLog, source);
      }
      function resume() {
        act([], s.origin, 'resume');
      }
      const back = button(tr('Назад'), () => Engine.backward(), State.activeIndex > 0, 'back');
      const forward = button(
        tr('Вперёд'),
        () => Engine.forward(),
        State.activeIndex + 1 < State.size,
        'forward',
      );
      const collapse = button(
        '',
        () => {
          collapsed = !collapsed;
          if (!collapsed && innerWidth < 880) rightClosed = true;
          layout();
        },
        true,
        'collapse',
      );
      const toggleRight = button(
        '',
        () => {
          rightClosed = !rightClosed;
          if (!rightClosed && innerWidth < 880) collapsed = true;
          layout();
        },
        true,
        'collapseRight',
      );
      if (P.rightbar.length) root.append(toggleRight);
      let leftWidth = 0,
        rightWidth = 0;
      const screenWidth = () => document.documentElement.clientWidth || innerWidth;
      function limits() {
        const w = screenWidth(),
          two = w >= 880 && !collapsed && !rightClosed && P.rightbar.length;
        const budget = Math.max(0, w - 352),
          min = Math.min(230, w - 68);
        const desiredL = Math.max(min, sizes.read('left') || P.theme.sidebarWidth),
          desiredR = Math.max(min, sizes.read('right') || P.theme.rightWidth);
        // Even when the browser window shrinks, leave the passage readable.
        const left = two
          ? Math.min(
              budget - min,
              Math.max(min, Math.floor((budget * desiredL) / (desiredL + desiredR))),
            )
          : 0;
        const full = w - 68;
        return {
          l: [
            min,
            two ? (desiredL + desiredR > budget ? left : budget - desiredR) : w < 700 ? full : budget,
            P.theme.sidebarWidth,
          ],
          r: [
            min,
            two
              ? desiredL + desiredR > budget
                ? budget - left
                : budget - desiredL
              : w < 880
                ? full
                : budget,
            P.theme.rightWidth,
          ],
        };
      }
      const storySpace = () =>
        screenWidth() -
        (!collapsed && innerWidth >= 700 ? leftWidth : 0) -
        (!rightClosed && P.rightbar.length && innerWidth >= 880 ? rightWidth : 0);
      const storyGrip = sizes.grip('story', tr('Ширина текста'), {
        factor: 2,
        bounds: () => [Math.min(352, storySpace()), storySpace(), P.theme.storyWidth],
        paint: (n) => {
          root.style.setProperty('--story', n + 'px');
          storyGrip.style.right =
            Math.max(
              0,
              Math.round((storySpace() - n) / 2) +
                (!rightClosed && P.rightbar.length && innerWidth >= 880 ? rightWidth : 0) +
                (innerWidth < 700 ? 4 : 17),
            ) + 'px';
        },
      });
      storyGrip.classList.add('storyGrip');
      const leftGrip = sizes.grip('left', tr('Левая панель'), {
        bounds: () => limits().l,
        paint: (n) => {
          leftWidth = n;
          root.style.setProperty('--side', n + 'px');
          root.style.setProperty('--w', n + 'px');
          storyGrip.syncSize();
        },
      });
      const rightGrip = sizes.grip('right', tr('Правая панель'), {
        factor: -1,
        bounds: () => limits().r,
        paint: (n) => {
          rightWidth = n;
          root.style.setProperty('--right', n + 'px');
          root.style.setProperty('--rw', n + 'px');
          storyGrip.syncSize();
        },
      });
      aside.append(leftGrip);
      if (P.rightbar.length) right.append(rightGrip);
      root.append(storyGrip);
      function updateWidths() {
        leftGrip.syncSize();
        if (P.rightbar.length) rightGrip.syncSize();
        storyGrip.syncSize();
        storyGrip.hidden =
          storySpace() <= 352 ||
          (!collapsed && innerWidth < 700) ||
          (!rightClosed && P.rightbar.length && innerWidth < 880);
      }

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
        updateWidths();
      }
      root.append(collapse);
      layout();
      function resize() {
        updateWidths();
        sizeSaves();
        for (const l of layers) l.sizeDialog?.();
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
        local,
      );
      dialog.append(
        el('h2', '', tr('Сохранения')),
        status,
        saveBtn,
        loadBtn,
        button(tr('В файл'), () => Save.disk.save('Progress')),
        button(tr('Из файла'), () => file.click()),
        file,
        button(tr('Закрыть'), () => dialog.close(), true, 'closeSave'),
      );
      root.append(dialog);
      const sizeSaves = sizes.dialog(dialog, 'saves');
      foot.append(
        button(tr('Сохранения'), () => {
          slot();
          dialog.showModal();
          sizeSaves();
        }),
        button(tr('Заново'), () => {
          if (!confirm(tr('Начать игру заново?'))) return;
          const initial = R.initial();
          State.reset();
          panelScroll = rightScroll = 0;
          move(initial);
        }),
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
                b.score ? { id: b.score, value: x.score } : null,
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
              tr('Не удалось открыть «') + a.name + tr('». Проверьте файл и формат.'),
            ),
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
      function inventoryUI(body, category, store) {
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
          new Option(tr('По количеству'), 'qty'),
        );
        filter.append(search);
        if (category === null) filter.append(cats);
        filter.append(sort);
        const split = sizes.grip('bag.columns', tr('Ширина списка предметов'), {
          bounds: () => [154, grid.clientWidth - 210, (grid.clientWidth - 14) * 0.43],
          paint: (n) => grid.style.setProperty('--bag-list', n + 'px'),
        });
        const stacked = sizes.grip('bag.rows', tr('Высота списка предметов'), {
          y: true,
          bounds: () => [62, Math.max(80, grid.clientHeight - 110), grid.clientHeight * 0.42],
          paint: (n) => grid.style.setProperty('--bag-top', n + 'px'),
        });
        grid.append(list, split, stacked, detail);
        const capacity = el('div', 'bagCapacity');
        body.append(notice, capacity, filter, grid);
        const layer = layers.at(-1);
        layer.resizeBag = () => {
          if (!layer.window.open) return;
          const narrow = grid.clientWidth < 508;
          grid.classList.toggle('stacked', narrow);
          split.hidden = narrow;
          stacked.hidden = !narrow;
          (narrow ? stacked : split).syncSize();
        };
        layer.observer = new ResizeObserver(layer.resizeBag);
        layer.observer.observe(grid);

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
              el('b', 'bagCount', '× ' + R.bag(s, store)[item.id]),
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
            if (item.discardable !== false) {
              const qty = el('input', 'units'),
                controls = el('div', 'discardRow');
              qty.type = 'number';
              qty.min = qty.step = qty.value = '1';
              qty.max = String(R.bag(s, store)[item.id]);
              qty.setAttribute('aria-label', tr('Выбросить · количество'));
              const dropButton = button(
                tr('Выбросить'),
                () => {
                  const amount = qty.valueAsNumber;
                  if (!confirm(tr('Выбросить') + ' «' + item.name + '» × ' + amount + '?')) return;
                  commitWidget((n) => R.discard(n, store, item.id, amount));
                },
                true,
                'discard',
              );
              qty.required = true;
              qty.oninput = () => (dropButton.disabled = !qty.validity.valid);
              controls.append(qty, dropButton);
              links.append(controls);
            }
            if (links.childElementCount) detail.append(links);
            else detail.append(el('small', '', tr('Нет действий')));
          } else
            detail.append(
              el('p', 'bagEmpty', owned.length ? tr('Ничего не найдено') : tr('Инвентарь пуст')),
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
              (!query || [i.name, i.desc, i.cat].join(' ').toLowerCase().includes(query)),
          );
          if (sort.value === 'name') filtered.sort((a, b) => a.name.localeCompare(b.name, P.language));
          if (sort.value === 'qty')
            filtered.sort((a, b) => R.bag(s, store)[b.id] - R.bag(s, store)[a.id]);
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
                'bagEntry',
              );
              entry.replaceChildren(icon(i), el('span', '', i.name), el('b', 'bagAmount'));
              entries.set(i.id, entry);
            }
            entry.setAttribute('aria-pressed', String(i.id === selected));
            entry.lastElementChild.textContent = '× ' + R.bag(s, store)[i.id];
            batch.append(entry);
          }
          list.append(batch);
          list.scrollTop = scroll;
          describe();
        }
        function refresh() {
          const storeId = R.bagId(s, store);
          const labels = Object.entries({ count: tr('Штук'), weight: tr('Вес'), volume: tr('Объём') });
          const total = R.totals(s, storeId);
          const fmt = (n) =>
            Number(n.toPrecision(12)).toLocaleString(P.language, { maximumSignificantDigits: 12 });
          const limits = labels.flatMap(([key, label]) => {
            const max = R.cap(s, storeId, key);
            return Number.isFinite(max) ? [label + ' ' + fmt(total[key]) + ' / ' + fmt(max)] : [];
          });
          capacity.hidden = !limits.length;
          capacity.textContent = [P.stores.find((b) => b.id === storeId).name, ...limits].join(' · ');
          owned = P.items.filter(
            (i) => R.bag(s, store)[i.id] > 0 && (category === null || category === i.cat),
          );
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
            el('b', '', R.fmt('⟦' + p.id + '⟧', s) + (b.view === 'bar' && p.max ? ' / ' + max : '')),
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
        function item(i, store) {
          const box = el('section');
          if (i.image) box.append(image(i.image));
          box.append(el('b', '', i.name + ' × ' + R.bag(s, store)[i.id]), el('small', '', i.desc));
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
            ? P.items.filter((i) => R.bag(s, b.store)[i.id] > 0)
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
            entries.forEach(inventory ? (i) => item(i, b.store) : (p) => parameter(p));
          }
        }
        for (const b of blocks) {
          if (!matches(b.when)) continue;
          switch (b.kind) {
            case 'computed':
              panel.append(computed(b));
              break;
            case 'portrait':
              addPortrait(panel, b);
              break;
            case 'status':
              panel.append(statusBlock(b));
              break;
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
                  (i) => R.bag(s, b.store)[i.id] > 0 && (b.cat === null || b.cat === i.cat),
                ).length;
                const open = button(
                  b.name || tr('Инвентарь'),
                  () => act([], '', 'inventory', null, b),
                  true,
                  'bagButton',
                  b.style,
                );
                const label = el('span', '', open.textContent);
                open.replaceChildren(bagIcon(), label, el('b', 'bagCount', String(count)));
                panel.append(open);
              } else collection(b);
              break;
            case 'trade':
              panel.append(
                button(
                  b.name,
                  () => act(b.enter, '', 'trade', null, b),
                  matches(b.enabled),
                  'sideAction tradeButton',
                  b.style,
                ),
              );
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
                  b.style,
                ),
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
      const opening = pending;
      pending = [];
      if (opening.length)
        $(document).one(':passagedisplay', () => {
          if (root.isConnected) for (const id of opening) show(id, s.log);
        });
      function playerField(b, inputs) {
        const p = b.save === false ? b : params.get(b.id),
          number = p.type === 'number',
          flag = p.type === 'boolean';
        const field = el('label', 'playerField');
        const title = b.label || p.name || 'Значение';
        field.append(el('span', '', title + (b.required && p.type === 'string' ? ' *' : '')));
        const control = el(flag ? 'select' : !number && b.multiline ? 'textarea' : 'input');
        control.dataset.param = b.id;
        control.dataset.key = b.key;
        if (b.password && !b.multiline && !flag && !number) {
          control.type = 'password';
          control.autocomplete = 'off';
        }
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
        control.value = String(b.save === false ? (s.fields[b.key] ?? b.initial) : s.p[b.id]);
        field.append(control);
        inputs.push(() => {
          const value = flag
            ? control.value === 'true'
            : number
              ? control.valueAsNumber
              : control.value;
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
          return {
            key: b.key,
            save: b.save,
            id: p.id,
            value,
            required: b.required,
            maxLength: b.maxLength,
          };
        });
        return field;
      }
      function commitWidget(update) {
        act([], '', 'stay', null, null, [], update);
      }
      function computed(b, state = s) {
        const box = el('div', 'computed');
        try {
          const v = R.expr(b.value, state);
          box.textContent =
            (b.name ? b.name + ' · ' : '') +
            (typeof v === 'boolean' ? (v ? tr('Да') : tr('Нет')) : String(v));
        } catch (e) {
          box.textContent = e.message;
        }
        return box;
      }
      function portraitId(c) {
        if (s.portraits?.[c.id]) return s.portraits[c.id];
        const n = s.p[c.portraitParam];
        return c.portraits?.find((v) => v.number === n)?.image || c.image;
      }
      function addPortrait(parent, b) {
        const c = P.characters.find((x) => x.id === b.id),
          src = portraitId(c);
        if (!src) return;
        const node = media({ ...b, src });
        node.classList.add('characterPortrait');
        parent.append(node);
      }
      function statusBlock(b) {
        const c = P.characters.find((x) => x.id === b.id),
          box = el('section', 'profile');
        const src = portraitId(c);
        if (src && c.showImage) box.append(image(src));
        if (c.showDesc && c.desc) box.append(el('small', '', c.desc));
        const line = (label, v) => {
          const row = el('div', 'profileLine');
          row.append(el('span', '', label), el('b', '', String(v)));
          box.append(row);
          return row;
        };
        if (c.showLevel) line(tr('Уровень'), s.p[c.level]);

        for (const r of c.stats) {
          if (!r.visible) continue;
          const p = params.get(r.id),
            v = s.p[r.id],
            hi = p.type === 'number' && p.max ? R.expr(p.max, s) : null;
          const row = line(
            p.name,
            (p.type === 'boolean' ? (v ? tr('Да') : tr('Нет')) : v) + (hi != null ? ' / ' + hi : ''),
          );
          if (p.type === 'string') row.classList.add('textStat');
          if (b.allow && r.up && p.type === 'number') {
            const cost = R.expr(r.cost, s),
              ok =
                s.p[c.points] >= cost &&
                (hi == null || v + 1 <= hi) &&
                Number.isSafeInteger(cost) &&
                cost >= 0;
            const plus = button('+', () => commitWidget((n) => R.raise(n, c, r)), ok, 'raise');
            plus.setAttribute('aria-label', tr('Повысить · ') + p.name);
            plus.title = tr('Стоимость · ') + cost;
            row.append(el('small', 'cost', '−' + cost), plus);
          }
        }
        if (c.showPoints) line(tr('Свободные очки'), s.p[c.points]);
        return box;
      }
      function tradeBlock(b) {
        const box = el('section', 'exchange');
        const fmt = (n) => (Number.isFinite(n) ? String(Math.round(n * 10000) / 10000) : '∞');
        for (const buy of [true, false]) {
          const id = R.bagId(s, buy ? b.vendor : b.player),
            store = P.stores.find((x) => x.id === id),
            stock = R.bag(s, id),
            t = R.totals(s, id);
          const side = el('div', 'market');
          side.append(
            el('strong', '', store.name),
            el(
              'small',
              'capacity',
              Object.entries({ count: tr('Штук'), weight: tr('Вес'), volume: tr('Объём') })
                .map(([k, n]) => n + ' ' + fmt(t[k]) + ' / ' + fmt(R.cap(s, id, k)))
                .join('   ·   '),
            ),
          );
          const balances = () => {
            const sources = R.paySources(s, b, !buy);
            return P.items
              .filter((i) => i.currency && (!b.currencies.length || b.currencies.includes(i.id)))
              .map((i) => i.name + ' × ' + sources.reduce((n, k) => n + (R.bag(s, k)[i.id] || 0), 0))
              .join('   ·   ');
          };
          if (!b.free) side.append(el('small', 'balance', tr('Для оплаты · ') + (balances() || '—')));
          const list = P.items.filter((i) => stock[i.id] > 0);
          if (!list.length) side.append(el('small', '', tr('Пусто')));
          for (const item of list) {
            const row = el('div', 'marketRow'),
              name = el('div', 'goods', item.name + ' × ' + stock[item.id]);
            if (item.image) name.prepend(image(item.image));
            name.title = item.desc;
            row.append(name);
            side.append(row);
            const prices = b.free
              ? []
              : item.prices.filter((x) => !b.currencies.length || b.currencies.includes(x.id));
            if (!(buy ? b.buy : b.sell) || (!b.free && !prices.length)) {
              row.append(
                el('small', '', !(buy ? b.buy : b.sell) ? tr('Направление закрыто') : tr('Нет цены')),
              );
              continue;
            }
            const qty = el('input', 'units');
            qty.type = 'number';
            qty.min = '1';
            qty.step = '1';
            qty.value = '1';
            qty.setAttribute('aria-label', tr('Количество · ') + item.name);
            const currency = el('select', 'payWith');
            currency.setAttribute('aria-label', tr('Валюта · ') + item.name);
            for (const x of prices)
              currency.append(new Option(P.items.find((i) => i.id === x.id).name, x.id));
            const offer = el('small', 'quote'),
              unit = el('small', 'unitPrice'),
              priceLine = el('div', 'priceLine');
            if (!b.free) priceLine.append(unit);
            priceLine.append(offer);
            const attempt = (n) => R.deal(n, b, buy, item.id, qty.valueAsNumber, currency.value);
            const submit = button(
              b.free ? (buy ? tr('Взять') : tr('Отдать')) : buy ? tr('Купить') : tr('Продать'),
              () => commitWidget(attempt),
              true,
              'deal',
            );
            function refresh() {
              let label = '';
              if (!b.free) {
                const price = prices.find((p) => p.id === currency.value);
                const name = currency.selectedOptions[0].text;
                const rate = buy ? b.buyRate : b.sellRate;
                const one = Number((price.amount * rate).toPrecision(14));
                unit.textContent =
                  tr('Цена за штуку') +
                  ' · ' +
                  one.toLocaleString(P.language, { maximumSignificantDigits: 14 }) +
                  ' · ' +
                  name;
                label =
                  tr('Итого ') +
                  Math.max(0, R.priceTotal(price.amount, qty.valueAsNumber || 0, rate)) +
                  ' · ' +
                  name;
              }
              try {
                attempt({ ...s });
                submit.disabled = false;
                offer.textContent = label;
              } catch (e) {
                submit.disabled = true;
                offer.textContent = [label, e.message].filter(Boolean).join(' · ');
              }
              offer.classList.toggle('refused', submit.disabled);
            }
            qty.oninput = currency.onchange = refresh;
            row.append(qty);
            if (!b.free) row.append(currency);
            row.append(submit);
            if (!b.free) row.append(priceLine);
            else row.append(offer);
            refresh();
          }
          box.append(side);
        }
        return box;
      }
      function draw(scene, story, modal) {
        const inputs = [],
          readFields = () => inputs.map((f) => f()),
          live = [];
        story.append(modal ? el('div', 'notice') : notice);
        if (!modal && s.origin) story.append(button(tr('Вернуться к сюжету'), resume, true, 'resume'));
        let heading = modal,
          index = 0;
        const title = () => {
          if (!heading) {
            story.append(el('h1', '', scene.name));
            heading = true;
          }
        };
        function renderBlocks(list, parent, style = '') {
          for (const b of list) {
            if (!matches(b.when)) continue;
            if (!['image', 'animation'].includes(b.kind)) title();
            switch (b.kind) {
              case 'button': {
                if (!modal && ['close', 'closeAll'].includes(b.mode)) break;
                const ok = matches(b.enabled);
                const btn = button(
                  (ok ? '' : '🔒 ') + b.name,
                  () => act(b.calls, b.to, b.mode, null, null, b.submit === false ? [] : readFields()),
                  ok,
                  'choiceButton',
                  b.style || style,
                );
                btn.dataset.choice = String(index++);
                parent.append(btn);
                if (b.enabled.children.length)
                  live.push((state) => {
                    const enabled = R.test(b.enabled, state);
                    btn.disabled = !enabled;
                    btn.textContent = (enabled ? '' : '🔒 ') + b.name;
                  });
                break;
              }
              case 'sample':
                renderBlocks(
                  (s.rolls[b.key] || []).map((i) => b.blocks[i]).filter(Boolean),
                  parent,
                  style,
                );
                break;
              case 'bundle':
              case 'grid': {
                const grid = b.kind === 'grid',
                  box = el('div', grid ? 'choiceGrid' : 'contentGroup');
                if (grid) {
                  box.style.setProperty('--columns', b.columns);
                  box.dataset.columns = b.columns;
                }
                renderBlocks(b.blocks, box, b.style || style);
                if (box.childElementCount) {
                  if (b.name) parent.append(el('h2', 'choiceHeading', b.name));
                  parent.append(box);
                }
                break;
              }
              case 'input': {
                const control = playerField(b, inputs);
                const line = el('div', 'fieldRow');
                line.append(control);
                parent.append(line);
                const submit = () => {
                  const fields = readFields();
                  if (
                    !b.confirm?.length &&
                    !b.confirmName &&
                    fields.every((f) =>
                      f.save !== false ? s.p[f.id] === f.value : s.fields[f.key] === f.value,
                    )
                  )
                    return alertMsg(tr('Значения не изменились'));
                  act(b.confirm || [], '', 'stay', null, null, fields);
                };
                if (!b.noApply)
                  line.append(button(b.confirmName || tr('Применить'), submit, true, 'applyFields'));
                if (!b.noApply && !b.multiline)
                  control.onkeydown = (e) => {
                    if (e.key === 'Enter' && !e.isComposing) {
                      e.preventDefault();
                      try {
                        submit();
                      } catch (error) {
                        alertMsg(error.message);
                      }
                    }
                  };
                break;
              }
              case 'computed': {
                const box = computed(b);
                parent.append(box);
                live.push((state) => (box.textContent = computed(b, state).textContent));
                break;
              }
              case 'portrait':
                addPortrait(parent, b);
                break;
              case 'status':
                parent.append(statusBlock(b));
                break;
              case 'trade':
                parent.append(tradeBlock(b));
                break;
              case 'text':
                parent.append(el('p', '', R.fmt(b.text, s)));
                break;
              default:
                parent.append(media(b));
            }
          }
        }
        renderBlocks(scene.blocks, story);
        title();
        story.oninput = (ev) => {
          if (!ev.target.dataset.key) return;
          try {
            const state = { ...s, fields: { ...s.fields } };
            for (const f of readFields()) state.fields[f.key] = f.value;
            for (const update of live) update(state);
          } catch {}
        };
        const log = el('div', 'log', s.log.join('\n'));
        log.hidden = !s.log.length;
        log.setAttribute('role', 'status');
        story.append(log);
      }
    },
  });
}
