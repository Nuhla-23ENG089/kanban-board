/* ==========================================================
   TaskFlow UI layer
   Optional polish on top of script.js: more menu, command menu,
   gliding cards, gauge, cursor spotlight and confetti.
   If this file fails to load, the app still works.
   ========================================================== */

(function () {
  'use strict';

  const root = document.documentElement;
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const finePointer = window.matchMedia('(pointer: fine)');

  function $(selector) {
    return document.querySelector(selector);
  }

  /* ----------------------------------------------------------
     0. Workspace overview: live KPI cards (read-only enhancement)
     ---------------------------------------------------------- */

  const dateLabel = $('#intro-date');
  if (dateLabel) {
    dateLabel.textContent = new Intl.DateTimeFormat(undefined, {
      weekday: 'short', month: 'short', day: 'numeric'
    }).format(new Date()).toUpperCase();
  }

  function updateOverview() {
    const todo = readCount('legend-todo');
    const doing = readCount('legend-doing');
    const done = readCount('legend-done');
    const total = todo + doing + done;
    const overdueChip = document.querySelector('.chip[data-quick="overdue"] .chip-count');
    const overdue = overdueChip ? Number(overdueChip.textContent) || 0 : 0;
    const set = function (id, value) {
      const node = document.getElementById(id);
      if (node) node.textContent = String(value);
    };
    set('stat-total', total);
    set('stat-active', doing);
    set('stat-complete', done);
    set('stat-overdue', overdue);
    set('stat-complete-note', total ? Math.round(done / total * 100) + '% of all tasks completed' : 'Wins worth celebrating');
  }

  // The core app owns task data. Observe its rendered counters so this layer
  // never duplicates or replaces the existing task logic.
  const overviewObserver = new MutationObserver(updateOverview);
  ['legend-todo', 'legend-doing', 'legend-done'].forEach(function (id) {
    const node = document.getElementById(id);
    if (node) overviewObserver.observe(node, { childList: true, characterData: true, subtree: true });
  });
  const boardNode = $('#board');
  if (boardNode) overviewObserver.observe(boardNode, { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'data-overdue'] });
  updateOverview();

  /* ----------------------------------------------------------
     1. Elements (script.js owns the logic; this file only clicks and styles)
     ---------------------------------------------------------- */

  const titleInput = $('.task-input');
  const searchInput = $('.search-input');
  const sortSelect = $('.sort-select');
  const filterSelect = $('.filter-priority');
  const importButton = $('.import-button');
  const exportButton = $('.export-button');
  const restoreButton = $('.restore-button');
  const clearDoneButton = $('.clear-done-button');
  const clearButton = $('.clear-button');
  const undoButton = $('.undo-button');
  const redoButton = $('.redo-button');
  const themeToggle = $('.theme-toggle');
  const moreButton = $('.more-button');
  const moreMenu = $('#more-menu');
  const paletteButton = $('.palette-button');
  const fab = $('.fab');
  const wipInput = $('.wip-input');
  const dial = $('#dial');
  const dialValue = $('#dial-value');

  /* ----------------------------------------------------------
     2. More menu
     ---------------------------------------------------------- */

  function setMenu(open) {
    moreMenu.hidden = !open;
    moreButton.setAttribute('aria-expanded', String(open));
  }

  moreButton.addEventListener('click', function () {
    setMenu(moreMenu.hidden);
  });

  moreMenu.addEventListener('click', function (event) {
    if (event.target.closest('.menu-item')) setMenu(false);
  });

  document.addEventListener('click', function (event) {
    if (!moreMenu.hidden && !event.target.closest('.menu-wrap')) setMenu(false);
  });

  document.addEventListener('keydown', function (event) {
    if (event.key === 'Escape' && !moreMenu.hidden) {
      setMenu(false);
      moreButton.focus();
    }
  });

  /* ----------------------------------------------------------
     3. Welcome buttons and the floating add button
     ---------------------------------------------------------- */

  document.addEventListener('click', function (event) {
    const proxy = event.target.closest('[data-proxy]');
    if (!proxy) return;

    const target = $(proxy.dataset.proxy);
    if (!target) return;

    if (target.tagName === 'INPUT') {
      target.focus();
    } else {
      target.click();
    }
  });

  fab.addEventListener('click', function () {
    titleInput.scrollIntoView({ block: 'center', behavior: reduceMotion.matches ? 'auto' : 'smooth' });
    titleInput.focus({ preventScroll: true });
  });

  /* ----------------------------------------------------------
     4. Cursor spotlight: the graph paper lights up under the mouse
     ---------------------------------------------------------- */

  let pointerX = -500;
  let pointerY = -500;
  let spotlightQueued = false;

  function paintSpotlight() {
    spotlightQueued = false;
    root.style.setProperty('--mx', pointerX + 'px');
    root.style.setProperty('--my', (pointerY + window.scrollY) + 'px');   // the overlay scrolls with the page
  }

  function queueSpotlight() {
    if (spotlightQueued) return;
    spotlightQueued = true;
    requestAnimationFrame(paintSpotlight);
  }

  if (finePointer.matches && !reduceMotion.matches) {
    window.addEventListener('pointermove', function (event) {
      if (event.pointerType !== 'mouse') return;
      pointerX = event.clientX;
      pointerY = event.clientY;
      queueSpotlight();
    });

    window.addEventListener('scroll', queueSpotlight, { passive: true });
  }

  /* ----------------------------------------------------------
     5. Gauge: how full is "In progress"?
     ---------------------------------------------------------- */

  function readCount(id) {
    return Number(document.getElementById(id).textContent) || 0;
  }

  function updateGauge() {
    const doing = readCount('legend-doing');
    const limit = Number(wipInput.value) || 3;
    const position = Math.min(1, doing / (limit * 1.5));   // the limit sits at two thirds of the dial

    dial.style.setProperty('--needle', (-90 + 180 * position) + 'deg');
    dialValue.textContent = doing + ' of ' + limit;
    dial.setAttribute('aria-label', doing + ' of ' + limit + ' allowed tasks are in progress');
  }

  /* ----------------------------------------------------------
     6. Gliding cards (FLIP) and celebration
     Wraps the render() from script.js. FLIP = First, Last, Invert, Play:
     measure the old spot, let the page redraw, then animate from old to new.
     ---------------------------------------------------------- */

  function canAnimate() {
    return !reduceMotion.matches && typeof Element.prototype.animate === 'function';
  }

  function isAllDone() {
    return readCount('legend-todo') === 0 && readCount('legend-doing') === 0 && readCount('legend-done') > 0;
  }

  function playMoves(before) {
    document.querySelectorAll('.task-card').forEach(function (card) {
      const old = before.get(card.dataset.id);
      const now = card.getBoundingClientRect();

      if (old) {
        const dx = old.left - now.left;
        const dy = old.top - now.top;
        if (Math.abs(dx) < 2 && Math.abs(dy) < 2) return;

        card.animate(
          [{ transform: 'translate(' + dx + 'px, ' + dy + 'px)' }, { transform: 'translate(0, 0)' }],
          { duration: 340, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)' }
        );
      } else {
        card.animate(
          [{ opacity: 0, transform: 'translateY(10px) scale(0.96)' }, { opacity: 1, transform: 'none' }],
          { duration: 280, easing: 'ease-out' }
        );
      }
    });
  }

  const baseRender = window.render;

  if (typeof baseRender === 'function') {
    let wasAllDone = isAllDone();

    window.render = function () {
      const before = new Map();
      const animate = canAnimate();

      if (animate) {
        document.querySelectorAll('.task-card').forEach(function (card) {
          before.set(card.dataset.id, card.getBoundingClientRect());
        });
      }

      baseRender.apply(this, arguments);

      updateGauge();
      updateOverview();
      if (animate) playMoves(before);

      const allDone = isAllDone();
      if (allDone && !wasAllDone) celebrate();
      wasAllDone = allDone;
    };
  }

  /* ----------------------------------------------------------
     7. Confetti
     ---------------------------------------------------------- */

  function celebrate() {
    if (reduceMotion.matches) return;

    const canvas = document.createElement('canvas');
    canvas.className = 'confetti';
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
    canvas.setAttribute('aria-hidden', 'true');
    document.body.appendChild(canvas);

    const context = canvas.getContext('2d');
    const style = getComputedStyle(root);
    const colors = ['--accent', '--warn', '--ok', '--danger'].map(function (name) {
      return style.getPropertyValue(name).trim();
    });

    const pieces = [];
    for (let i = 0; i < 150; i++) {
      pieces.push({
        x: canvas.width / 2 + (Math.random() - 0.5) * canvas.width * 0.3,
        y: canvas.height * 0.35,
        vx: (Math.random() - 0.5) * 15,
        vy: -Math.random() * 14 - 4,
        size: 6 + Math.random() * 7,
        rotation: Math.random() * Math.PI * 2,
        spin: (Math.random() - 0.5) * 0.4,
        color: colors[i % colors.length]
      });
    }

    let frame = 0;

    function tick() {
      frame += 1;
      context.clearRect(0, 0, canvas.width, canvas.height);

      pieces.forEach(function (piece) {
        piece.vy += 0.35;      // gravity
        piece.vx *= 0.99;      // air drag
        piece.x += piece.vx;
        piece.y += piece.vy;
        piece.rotation += piece.spin;

        context.save();
        context.translate(piece.x, piece.y);
        context.rotate(piece.rotation);
        context.globalAlpha = Math.max(0, 1 - frame / 150);
        context.fillStyle = piece.color;
        context.fillRect(-piece.size / 2, -piece.size / 4, piece.size, piece.size / 2);
        context.restore();
      });

      if (frame < 150) {
        requestAnimationFrame(tick);
      } else {
        canvas.remove();
      }
    }

    requestAnimationFrame(tick);
  }

  /* ----------------------------------------------------------
     8. Command menu (Ctrl + K)
     ---------------------------------------------------------- */

  function setSelect(select, value) {
    select.value = value;
    select.dispatchEvent(new Event('change', { bubbles: true }));   // script.js listens for this
  }

  function clickChip(name) {
    const chip = $('.chip[data-quick="' + name + '"]');
    if (chip) chip.click();
  }

  const commands = [
    { label: 'Add a task',                hint: 'N',      run: function () { titleInput.focus(); } },
    { label: 'Search tasks',              hint: '/',      run: function () { searchInput.focus(); } },
    { label: 'Import sample tasks',       hint: 'Data',   run: function () { importButton.click(); } },
    { label: 'Export backup',             hint: 'Data',   run: function () { exportButton.click(); } },
    { label: 'Restore backup',            hint: 'Data',   run: function () { restoreButton.click(); } },
    { label: 'Undo last change',          hint: 'Ctrl Z', run: function () { if (!undoButton.disabled) undoButton.click(); } },
    { label: 'Redo',                      hint: 'Ctrl Y', run: function () { if (!redoButton.disabled) redoButton.click(); } },
    { label: 'Show all tasks',            hint: 'Filter', run: function () { clickChip('all'); } },
    { label: 'Show tasks due soon',       hint: 'Filter', run: function () { clickChip('soon'); } },
    { label: 'Show overdue tasks',        hint: 'Filter', run: function () { clickChip('overdue'); } },
    { label: 'Show only high priority',   hint: 'Filter', run: function () { setSelect(filterSelect, 'high'); } },
    { label: 'Show all priorities',       hint: 'Filter', run: function () { setSelect(filterSelect, 'all'); } },
    { label: 'Sort by priority',          hint: 'Sort',   run: function () { setSelect(sortSelect, 'priority'); } },
    { label: 'Sort by due date',          hint: 'Sort',   run: function () { setSelect(sortSelect, 'due'); } },
    { label: 'Use manual order',          hint: 'Sort',   run: function () { setSelect(sortSelect, 'manual'); } },
    { label: 'Clear done tasks',          hint: 'Board',  run: function () { clearDoneButton.click(); } },
    { label: 'Clear board',               hint: 'Board',  run: function () { clearButton.click(); } },
    { label: 'Switch theme',              hint: 'Theme',  run: function () { themeToggle.click(); } }
  ];

  const palette = document.createElement('div');
  palette.className = 'palette';
  palette.hidden = true;

  const backdrop = document.createElement('div');
  backdrop.className = 'palette-backdrop';

  const panel = document.createElement('div');
  panel.className = 'palette-panel';
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-modal', 'true');
  panel.setAttribute('aria-label', 'Command menu');

  const paletteInput = document.createElement('input');
  paletteInput.type = 'text';
  paletteInput.className = 'palette-input';
  paletteInput.placeholder = 'Type a command...';
  paletteInput.autocomplete = 'off';
  paletteInput.setAttribute('role', 'combobox');
  paletteInput.setAttribute('aria-label', 'Search commands');
  paletteInput.setAttribute('aria-expanded', 'true');
  paletteInput.setAttribute('aria-controls', 'palette-list');

  const paletteList = document.createElement('ul');
  paletteList.className = 'palette-list';
  paletteList.id = 'palette-list';
  paletteList.setAttribute('role', 'listbox');

  const paletteHint = document.createElement('p');
  paletteHint.className = 'palette-hint';
  paletteHint.textContent = 'Use the arrow keys, press Enter to run a command, Esc to close.';

  panel.append(paletteInput, paletteList, paletteHint);
  palette.append(backdrop, panel);
  document.body.appendChild(palette);

  let visible = commands;
  let activeIndex = 0;
  let returnFocusTo = null;

  function renderPalette() {
    const query = paletteInput.value.trim().toLowerCase();

    visible = commands.filter(function (command) {
      return command.label.toLowerCase().includes(query);
    });

    // commands that start with the typed text come first
    visible.sort(function (a, b) {
      const first = a.label.toLowerCase().startsWith(query) ? 0 : 1;
      const second = b.label.toLowerCase().startsWith(query) ? 0 : 1;
      return first - second;
    });

    activeIndex = 0;
    paletteList.innerHTML = '';

    if (visible.length === 0) {
      const empty = document.createElement('li');
      empty.className = 'palette-empty';
      empty.textContent = 'No matching commands.';
      paletteList.appendChild(empty);
      paletteInput.removeAttribute('aria-activedescendant');
      return;
    }

    visible.forEach(function (command, index) {
      const item = document.createElement('li');
      item.className = 'palette-item';
      item.id = 'palette-option-' + index;
      item.setAttribute('role', 'option');
      item.dataset.index = index;

      const label = document.createElement('span');
      label.textContent = command.label;

      const hint = document.createElement('small');
      hint.textContent = command.hint;

      item.append(label, hint);
      paletteList.appendChild(item);
    });

    markActive();
  }

  function markActive() {
    const items = paletteList.querySelectorAll('.palette-item');

    items.forEach(function (item, index) {
      item.setAttribute('aria-selected', String(index === activeIndex));
    });

    if (items[activeIndex]) {
      paletteInput.setAttribute('aria-activedescendant', items[activeIndex].id);
      items[activeIndex].scrollIntoView({ block: 'nearest' });
    }
  }

  function openPalette() {
    returnFocusTo = document.activeElement;
    paletteInput.value = '';
    palette.hidden = false;
    renderPalette();
    paletteInput.focus();
  }

  function closePalette() {
    palette.hidden = true;
    if (returnFocusTo && document.contains(returnFocusTo)) returnFocusTo.focus();
  }

  function runCommand(index) {
    const command = visible[index];
    if (!command) return;

    closePalette();
    setTimeout(command.run, 0);   // after focus returns, so the command can move focus itself
  }

  paletteInput.addEventListener('input', renderPalette);

  paletteInput.addEventListener('keydown', function (event) {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      if (visible.length) activeIndex = (activeIndex + 1) % visible.length;
      markActive();
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      if (visible.length) activeIndex = (activeIndex - 1 + visible.length) % visible.length;
      markActive();
    } else if (event.key === 'Enter') {
      event.preventDefault();
      runCommand(activeIndex);
    } else if (event.key === 'Escape') {
      event.preventDefault();
      closePalette();
    } else if (event.key === 'Tab') {
      event.preventDefault();   // keep focus inside the dialog
    }
  });

  paletteList.addEventListener('click', function (event) {
    const item = event.target.closest('.palette-item');
    if (item) runCommand(Number(item.dataset.index));
  });

  paletteList.addEventListener('mousemove', function (event) {
    const item = event.target.closest('.palette-item');
    if (!item) return;

    const index = Number(item.dataset.index);
    if (index !== activeIndex) {
      activeIndex = index;
      markActive();
    }
  });

  backdrop.addEventListener('click', closePalette);
  paletteButton.addEventListener('click', openPalette);

  document.addEventListener('keydown', function (event) {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
      event.preventDefault();
      if (palette.hidden) {
        openPalette();
      } else {
        closePalette();
      }
    }
  });

  /* ----------------------------------------------------------
     9. Start: let the needle sweep in after the first paint
     ---------------------------------------------------------- */

  requestAnimationFrame(function () {
    requestAnimationFrame(updateGauge);
  });
})();