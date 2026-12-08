/* ==========================================================
   1. CONSTANTS AND STATE
   ========================================================== */

const STATUSES = ['todo', 'doing', 'done'];
const PRIORITIES = ['low', 'medium', 'high'];
const STATUS_LABELS = { todo: 'To do', doing: 'In progress', done: 'Done' };
const PRIORITY_LABELS = { low: 'Low', medium: 'Medium', high: 'High' };
const PRIORITY_RANK = { high: 0, medium: 1, low: 2 };
const SORT_MODES = ['manual', 'priority', 'due'];
const QUICK_FILTERS = ['all', 'soon', 'overdue'];
const TONE_LABELS = { idle: 'No data yet', good: 'On track', watch: 'Watch this', alert: 'Needs action' };

const STORAGE_KEY = 'kanban-tasks';
const SETTINGS_KEY = 'taskflow-settings';
const THEME_KEY = 'taskflow-theme';

const IMPORT_URL = 'https://jsonplaceholder.typicode.com/todos?_limit=5';
const IMPORT_TIMEOUT_MS = 8000;
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

const DEFAULT_WIP_LIMIT = 3;   // how many tasks may be in progress at once
const HISTORY_LIMIT = 30;      // how many undo steps to keep
const SOON_DAYS = 3;           // "due soon" means within this many days

// The API has no priority or due date, so samples get varied ones
const SAMPLE_PRIORITIES = ['high', 'medium', 'low', 'medium', 'high'];
const SAMPLE_DUE_OFFSETS = [-2, 0, 2, 4, 7];   // days from today

// Small icons for card buttons (fixed strings, never user text)
const ICON_PATHS = {
  left: '<path d="M15 5l-7 7 7 7"/>',
  right: '<path d="M9 5l7 7-7 7"/>',
  edit: '<path d="M4 20h4L19.5 8.5a2.1 2.1 0 00-3-3L5 17v3z"/><path d="M14.5 7.5l3 3"/>',
  trash: '<path d="M4 7h16"/><path d="M9 7V4h6v3"/><path d="M6 7l1 13h10l1-13"/><path d="M10 11v6M14 11v6"/>'
};

let tasks = loadTasks();
let history = [];             // snapshots for undo
let future = [];              // snapshots for redo

let editingId = null;         // task whose title is being edited
let draggedId = null;         // task currently being dragged
let searchTerm = '';          // lowercase search text
let priorityFilter = 'all';   // 'all' | 'low' | 'medium' | 'high'
let quickFilter = 'all';      // 'all' | 'soon' | 'overdue'
let sortMode = 'manual';      // 'manual' | 'priority' | 'due'
let wipLimit = DEFAULT_WIP_LIMIT;
let statusTimer = null;
let firstBalanceRender = true;

/* ==========================================================
   2. DOM ELEMENTS
   ========================================================== */

const form = document.querySelector('.task-form');
const titleInput = document.querySelector('.task-input');
const prioritySelect = document.querySelector('.task-priority');
const dueInput = document.querySelector('.task-due-input');
const searchInput = document.querySelector('.search-input');
const filterSelect = document.querySelector('.filter-priority');
const sortSelect = document.querySelector('.sort-select');
const chipsBox = document.querySelector('.chips');
const importButton = document.querySelector('.import-button');
const exportButton = document.querySelector('.export-button');
const restoreButton = document.querySelector('.restore-button');
const restoreInput = document.querySelector('.restore-input');
const clearDoneButton = document.querySelector('.clear-done-button');
const clearButton = document.querySelector('.clear-button');
const statusEl = document.querySelector('.status-message');
const announcer = document.getElementById('announcer');
const themeToggle = document.querySelector('.theme-toggle');
const undoButton = document.querySelector('.undo-button');
const redoButton = document.querySelector('.redo-button');
const board = document.querySelector('.board');

const doingLane = document.querySelector('.lane[data-status="doing"]');
const laneWarning = doingLane.querySelector('.lane-warning');
const wipInput = document.querySelector('.wip-input');

const balanceEl = document.getElementById('balance');
const balancePill = document.getElementById('balance-pill');
const balanceHeadline = document.getElementById('balance-headline');
const balanceDetail = document.getElementById('balance-detail');
const ruler = document.getElementById('ruler');
const legendPercent = document.getElementById('legend-percent');

/* ==========================================================
   3. DATE HELPERS (dates are stored as "YYYY-MM-DD" text)
   ========================================================== */

function pad(number) {
  return String(number).padStart(2, '0');
}

function toISODate(date) {
  return date.getFullYear() + '-' + pad(date.getMonth() + 1) + '-' + pad(date.getDate());
}

// new Date("2026-12-05") is read as UTC and can show the day before,
// so build the date from its parts in local time instead
function parseISODate(iso) {
  const parts = iso.split('-').map(Number);
  return new Date(parts[0], parts[1] - 1, parts[2]);
}

function startOfToday() {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), now.getDate());
}

function daysUntil(iso) {
  return Math.round((parseISODate(iso) - startOfToday()) / 86400000);
}

function formatDate(iso) {
  return parseISODate(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

function hasDate(task) {
  return ISO_DATE.test(task.due || '');
}

function isOverdue(task) {
  return hasDate(task) && task.status !== 'done' && daysUntil(task.due) < 0;
}

function isDueSoon(task) {
  if (!hasDate(task) || task.status === 'done') return false;
  const days = daysUntil(task.due);
  return days >= 0 && days <= SOON_DAYS;
}

function dueSortValue(task) {
  return hasDate(task) ? parseISODate(task.due).getTime() : Infinity;
}

// Turns a due date into chip text and a state used for colour
function getDueInfo(task) {
  if (!task.due) return null;
  if (!hasDate(task)) return { text: task.due, state: 'normal' };   // older text like "5 Dec"

  const label = formatDate(task.due);
  const days = daysUntil(task.due);

  if (task.status === 'done') return { text: 'Due ' + label, state: 'done' };

  if (days < 0) {
    const late = Math.abs(days);
    return { text: late + (late === 1 ? ' day' : ' days') + ' overdue', state: 'overdue' };
  }
  if (days === 0) return { text: 'Due today', state: 'soon' };
  if (days === 1) return { text: 'Due tomorrow', state: 'soon' };
  if (days <= SOON_DAYS) return { text: 'Due in ' + days + ' days', state: 'soon' };

  return { text: 'Due ' + label, state: 'normal' };
}

/* ==========================================================
   4. STORAGE: save and load with localStorage
   ========================================================== */

function isValidTask(task) {
  return (
    task !== null &&
    typeof task === 'object' &&
    Number.isFinite(task.id) &&
    typeof task.title === 'string' &&
    task.title.trim() !== '' &&
    STATUSES.includes(task.status)
  );
}

// Rebuilds a task with only the fields we expect, repairing bad values
function sanitizeTask(task) {
  const clean = {
    id: task.id,
    title: task.title.trim().slice(0, 80),
    priority: PRIORITIES.includes(task.priority) ? task.priority : 'medium',
    status: task.status
  };

  if (typeof task.due === 'string' && task.due.trim() !== '') {
    clean.due = task.due.trim().slice(0, 30);
  }
  if (typeof task.source === 'string') {
    clean.source = task.source.slice(0, 40);
  }
  return clean;
}

// Used for localStorage, undo history AND restored backup files
function normalizeList(list) {
  if (!Array.isArray(list)) return [];

  const seen = new Set();
  const result = [];

  list.forEach(function (item) {
    if (!isValidTask(item) || seen.has(item.id)) return;
    seen.add(item.id);
    result.push(sanitizeTask(item));
  });

  return result;
}

// Never throws: any problem returns an empty board
function loadTasks() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved === null) return [];
    return normalizeList(JSON.parse(saved));
  } catch (error) {
    console.error('Could not load saved tasks:', error);
    return [];
  }
}

function saveTasks() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(tasks));
  } catch (error) {
    console.error('Could not save tasks:', error);
    showStatus('Your changes could not be saved. Your browser storage may be full or blocked.', 'error');
  }
}

function saveSettings() {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify({
      priority: priorityFilter,
      quick: quickFilter,
      sort: sortMode,
      wip: wipLimit
    }));
  } catch (error) {
    /* settings just won't be remembered */
  }
}

function loadSettings() {
  try {
    const saved = JSON.parse(localStorage.getItem(SETTINGS_KEY));
    if (saved && typeof saved === 'object') {
      if (saved.priority === 'all' || PRIORITIES.includes(saved.priority)) priorityFilter = saved.priority;
      if (QUICK_FILTERS.includes(saved.quick)) quickFilter = saved.quick;
      if (SORT_MODES.includes(saved.sort)) sortMode = saved.sort;
      if (Number.isInteger(saved.wip) && saved.wip >= 1 && saved.wip <= 20) wipLimit = saved.wip;
    }
  } catch (error) {
    /* ignore broken settings and use the defaults */
  }

  filterSelect.value = priorityFilter;
  sortSelect.value = sortMode;
  wipInput.value = wipLimit;
}

function nextId() {
  const highest = tasks.reduce(function (max, task) { return Math.max(max, task.id); }, 0);
  return Math.max(Date.now(), highest + 1);
}

/* ==========================================================
   5. UNDO AND REDO
   ========================================================== */

// Call checkpoint() right BEFORE changing the data
function checkpoint() {
  recordHistory(JSON.stringify(tasks));
}

function recordHistory(snapshot) {
  history.push(snapshot);
  if (history.length > HISTORY_LIMIT) history.shift();
  future = [];
}

function undo() {
  if (history.length === 0) return;

  future.push(JSON.stringify(tasks));
  tasks = normalizeList(JSON.parse(history.pop()));
  editingId = null;

  saveTasks();
  render();
  announce('Undid the last change.');
}

function redo() {
  if (future.length === 0) return;

  history.push(JSON.stringify(tasks));
  tasks = normalizeList(JSON.parse(future.pop()));
  editingId = null;

  saveTasks();
  render();
  announce('Redid the change.');
}

/* ==========================================================
   6. MESSAGES: visible status line + screen reader announcer
   ========================================================== */

function showStatus(message, type, options) {
  options = options || {};
  clearTimeout(statusTimer);

  statusEl.textContent = '';
  statusEl.className = 'status-message ' + type;

  const text = document.createElement('span');
  text.textContent = message;
  statusEl.appendChild(text);

  if (options.action) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'status-action';
    button.textContent = options.action.label;
    button.addEventListener('click', function () {
      clearStatus();
      options.action.handler();
    });
    statusEl.appendChild(button);
  }

  const duration = options.duration !== undefined ? options.duration : (type === 'success' ? 4000 : 0);
  if (duration > 0) {
    statusTimer = setTimeout(clearStatus, duration);
  }
}

function clearStatus() {
  clearTimeout(statusTimer);
  statusEl.textContent = '';
  statusEl.className = 'status-message';
}

function announce(message) {
  announcer.textContent = '';
  setTimeout(function () { announcer.textContent = message; }, 30);   // re-announces repeated text
}

/* ==========================================================
   7. THEME (light / dark)
   ========================================================== */

function syncThemeButton() {
  const dark = document.documentElement.getAttribute('data-theme') === 'dark';
  themeToggle.setAttribute('aria-label', dark ? 'Switch to light theme' : 'Switch to dark theme');
}

function toggleTheme() {
  const dark = document.documentElement.getAttribute('data-theme') === 'dark';
  const next = dark ? 'light' : 'dark';

  document.documentElement.setAttribute('data-theme', next);
  syncThemeButton();

  try {
    localStorage.setItem(THEME_KEY, next);
  } catch (error) {
    /* the theme just won't be remembered */
  }
}

/* ==========================================================
   8. FILTERS AND SORT (these change what is DRAWN, never the data)
   ========================================================== */

function matchesFilters(task) {
  const matchesSearch = task.title.toLowerCase().includes(searchTerm);
  const matchesPriority = priorityFilter === 'all' || task.priority === priorityFilter;

  let matchesQuick = true;
  if (quickFilter === 'soon') matchesQuick = isDueSoon(task);
  if (quickFilter === 'overdue') matchesQuick = isOverdue(task);

  return matchesSearch && matchesPriority && matchesQuick;
}

function isFiltering() {
  return searchTerm !== '' || priorityFilter !== 'all' || quickFilter !== 'all';
}

function resetFilters() {
  searchTerm = '';
  priorityFilter = 'all';
  quickFilter = 'all';
  searchInput.value = '';
  filterSelect.value = 'all';
  saveSettings();
}

function sortTasks(list) {
  if (sortMode === 'priority') {
    return list.slice().sort(function (a, b) {
      return PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority];
    });
  }

  if (sortMode === 'due') {
    return list.slice().sort(function (a, b) {
      const first = dueSortValue(a);
      const second = dueSortValue(b);
      return first === second ? 0 : (first < second ? -1 : 1);   // safe with Infinity
    });
  }

  return list;   // manual: keep the order of the tasks array
}

// Wraps the matching part of a title in <mark>, using text nodes (never innerHTML)
function highlightText(element, text) {
  const start = searchTerm === '' ? -1 : text.toLowerCase().indexOf(searchTerm);

  if (start === -1) {
    element.textContent = text;
    return;
  }

  const end = start + searchTerm.length;
  const mark = document.createElement('mark');
  mark.textContent = text.slice(start, end);

  element.append(text.slice(0, start), mark, text.slice(end));
}

/* ==========================================================
   9. BALANCE CHECK: how evenly is the work spread?
   ========================================================== */

function getCounts() {
  const counts = { total: tasks.length, todo: 0, doing: 0, done: 0, open: 0, overdue: 0, soon: 0, highOpen: 0 };

  tasks.forEach(function (task) {
    counts[task.status] += 1;

    if (task.status !== 'done') {
      counts.open += 1;
      if (task.priority === 'high') counts.highOpen += 1;
      if (isOverdue(task)) counts.overdue += 1;
      else if (isDueSoon(task)) counts.soon += 1;
    }
  });

  return counts;
}

// Rules run from most urgent to least urgent; the first match wins
function getBalance(c) {
  if (c.total === 0) {
    return { tone: 'idle', headline: 'Nothing to balance yet.', detail: 'Add a task or import samples to see how your work is spread out.' };
  }
  if (c.done === c.total) {
    return { tone: 'good', headline: 'Everything is done.', detail: 'Clear the finished tasks or add what comes next.' };
  }
  if (c.overdue > 0) {
    return {
      tone: 'alert',
      headline: c.overdue === 1 ? '1 task is overdue.' : c.overdue + ' tasks are overdue.',
      detail: 'Finish these before you start anything new.'
    };
  }
  if (c.doing > wipLimit) {
    return {
      tone: 'alert',
      headline: 'Too much is in progress.',
      detail: c.doing + ' tasks are in progress and your limit is ' + wipLimit + '. Finish one before you start another.'
    };
  }
  if (c.doing === 0) {
    return { tone: 'watch', headline: 'Nothing is in progress.', detail: 'Pick one task from To do and start it.' };
  }
  if (c.open >= 3 && c.highOpen / c.open >= 0.6) {
    return {
      tone: 'watch',
      headline: 'Most open tasks are high priority.',
      detail: 'When everything is urgent, nothing is. Lower the priority of what can wait.'
    };
  }
  return {
    tone: 'good',
    headline: 'Your work is balanced.',
    detail: c.doing + ' in progress (limit ' + wipLimit + '), ' + c.todo + ' waiting, ' + c.done + ' done.'
  };
}

function renderBalance(counts) {
  const balance = getBalance(counts);
  const percent = counts.total === 0 ? 0 : Math.round((counts.done / counts.total) * 100);

  balanceEl.dataset.tone = balance.tone;
  balancePill.textContent = TONE_LABELS[balance.tone];
  balanceHeadline.textContent = balance.headline;
  balanceDetail.textContent = balance.detail;

  // The ruler: each segment grows in proportion to its tasks
  ruler.classList.toggle('is-empty', counts.total === 0);
  ruler.querySelectorAll('.ruler-seg').forEach(function (segment) {
    const count = counts[segment.dataset.status];
    segment.style.flexGrow = String(count);
    segment.textContent = count > 0 ? count : '';
    segment.hidden = count === 0;
  });

  document.getElementById('legend-todo').textContent = counts.todo;
  document.getElementById('legend-doing').textContent = counts.doing;
  document.getElementById('legend-done').textContent = counts.done;
  legendPercent.textContent = percent + '%';

  ruler.setAttribute('aria-label', counts.total === 0
    ? 'No tasks yet'
    : counts.todo + ' to do, ' + counts.doing + ' in progress, ' + counts.done + ' done. ' + percent + ' percent complete.');

  // One-time reveal when the page first loads
  if (firstBalanceRender) {
    firstBalanceRender = false;
    ruler.classList.add('reveal');
    setTimeout(function () { ruler.classList.remove('reveal'); }, 1000);
  }
}

/* ==========================================================
   10. RENDER: rebuild the board from the data
   ========================================================== */

function iconMarkup(name) {
  return '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">' + ICON_PATHS[name] + '</svg>';
}

function createIconButton(icon, action, task, label, extraClass) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'icon-button' + (extraClass ? ' ' + extraClass : '');
  button.innerHTML = iconMarkup(icon);   // fixed icon markup, no user text
  button.dataset.action = action;
  button.dataset.id = task.id;
  button.title = label;
  button.setAttribute('aria-label', label + ': ' + task.title);
  return button;
}

function createCard(task) {
  const index = STATUSES.indexOf(task.status);
  const due = getDueInfo(task);
  const isEditing = task.id === editingId;

  const card = document.createElement('article');
  card.className = 'task-card card--' + task.priority;
  card.dataset.id = task.id;
  card.tabIndex = 0;                 // lets keyboard users focus the card itself
  card.draggable = !isEditing;       // makes the card draggable
  if (due && due.state === 'overdue') card.classList.add('is-overdue');

  // Title, or an edit box
  if (isEditing) {
    const editInput = document.createElement('input');
    editInput.type = 'text';
    editInput.className = 'task-edit-input';
    editInput.value = task.title;
    editInput.maxLength = 80;
    editInput.dataset.id = task.id;
    editInput.setAttribute('aria-label', 'Edit task title');
    card.appendChild(editInput);
  } else {
    const title = document.createElement('h3');
    title.className = 'task-title';
    title.dataset.id = task.id;
    highlightText(title, task.title);
    card.appendChild(title);
  }

  // Priority chip (select it to change) and due chip
  const meta = document.createElement('div');
  meta.className = 'task-meta';

  const priority = document.createElement('button');
  priority.type = 'button';
  priority.className = 'priority-chip priority-' + task.priority;
  priority.textContent = PRIORITY_LABELS[task.priority];
  priority.dataset.action = 'priority';
  priority.dataset.id = task.id;
  priority.title = 'Change priority';
  priority.setAttribute('aria-label', 'Priority ' + PRIORITY_LABELS[task.priority] + '. Select to change: ' + task.title);
  meta.appendChild(priority);

  if (due) {
    const dueChip = document.createElement('span');
    dueChip.className = 'due-chip due-' + due.state;
    dueChip.textContent = due.text;
    meta.appendChild(dueChip);
  }
  card.appendChild(meta);

  // Buttons: the keyboard and touch alternative to dragging
  const actions = document.createElement('div');
  actions.className = 'task-actions';

  const moveButtons = document.createElement('div');
  moveButtons.className = 'button-group';
  if (index > 0) moveButtons.appendChild(createIconButton('left', 'left', task, 'Move left'));
  if (index < STATUSES.length - 1) moveButtons.appendChild(createIconButton('right', 'right', task, 'Move right'));

  const editButtons = document.createElement('div');
  editButtons.className = 'button-group';
  editButtons.appendChild(createIconButton('edit', 'edit', task, 'Edit task'));
  editButtons.appendChild(createIconButton('trash', 'delete', task, 'Delete task', 'delete'));

  actions.appendChild(moveButtons);
  actions.appendChild(editButtons);
  card.appendChild(actions);

  return card;
}

function createEmptyMessage(lane) {
  const message = document.createElement('p');
  message.className = 'empty-message';
  message.textContent = isFiltering() ? 'No matching tasks.' : lane.dataset.empty;
  return message;
}

function renderLanes(counts) {
  STATUSES.forEach(function (status) {
    const lane = document.querySelector('.lane[data-status="' + status + '"]');
    const list = lane.querySelector('.task-list');
    const badge = lane.querySelector('.task-count');

    const visibleTasks = sortTasks(tasks.filter(function (task) {
      return task.status === status && matchesFilters(task);
    }));

    list.innerHTML = '';

    if (visibleTasks.length === 0) {
      list.appendChild(createEmptyMessage(lane));
    }

    visibleTasks.forEach(function (task) {
      list.appendChild(createCard(task));
    });

    badge.textContent = visibleTasks.length;
    badge.setAttribute('aria-label', visibleTasks.length + (visibleTasks.length === 1 ? ' task' : ' tasks'));
  });

  // Work limit warning on the In progress lane
  const over = counts.doing - wipLimit;
  doingLane.classList.toggle('is-over-limit', over > 0);
  laneWarning.hidden = over <= 0;
  if (over > 0) {
    laneWarning.textContent = 'Over the limit by ' + over + '. Finish a task before you start another.';
  }
}

function renderChips(counts) {
  const values = { all: counts.total, soon: counts.soon, overdue: counts.overdue };

  chipsBox.querySelectorAll('[data-quick]').forEach(function (chip) {
    const key = chip.dataset.quick;
    const active = key === quickFilter;

    chip.classList.toggle('is-active', active);
    chip.setAttribute('aria-pressed', String(active));
    chip.querySelector('.chip-count').textContent = values[key];
  });
}

function render() {
  const counts = getCounts();

  renderLanes(counts);
  renderBalance(counts);
  renderChips(counts);

  document.title = (counts.open > 0 ? '(' + counts.open + ') ' : '') + 'TaskFlow';
  undoButton.disabled = history.length === 0;
  redoButton.disabled = future.length === 0;
}

function focusCard(id) {
  const card = board.querySelector('.task-card[data-id="' + id + '"]');
  if (card) card.focus();
}

// render() rebuilds the buttons, so give keyboard focus back to the right place
function restoreFocus(id, action) {
  const card = board.querySelector('.task-card[data-id="' + id + '"]');
  if (!card) return;

  const button = card.querySelector('[data-action="' + action + '"]');
  (button || card).focus();
}

/* ==========================================================
   11. ACTIONS: change the data, save it, then render
   ========================================================== */

function countByStatus(status) {
  return tasks.filter(function (task) { return task.status === status; }).length;
}

function addTask(title, priority, due) {
  checkpoint();

  const task = {
    id: nextId(),
    title: title,
    priority: priority,
    status: 'todo'
  };
  if (due) task.due = due;

  tasks.push(task);
  resetFilters();   // so an active filter can't hide the card you just added
  saveTasks();
  render();
  announce('Added "' + title + '" to To do.');
}

// One function for buttons, keyboard AND drag and drop.
// beforeId = put the task above this task (null = end of the lane)
function placeTask(id, newStatus, beforeId) {
  const index = tasks.findIndex(function (t) { return t.id === id; });
  if (index === -1 || !STATUSES.includes(newStatus)) return;

  const snapshot = JSON.stringify(tasks);
  const task = tasks[index];
  const oldStatus = task.status;

  if (sortMode === 'manual') {
    tasks.splice(index, 1);
    task.status = newStatus;

    const beforeIndex = beforeId === null
      ? -1
      : tasks.findIndex(function (t) { return t.id === beforeId; });

    if (beforeIndex === -1) {
      tasks.push(task);
    } else {
      tasks.splice(beforeIndex, 0, task);
    }
  } else {
    task.status = newStatus;   // sorted views decide the order themselves
  }

  if (JSON.stringify(tasks) === snapshot) return;   // nothing changed, so no history entry

  recordHistory(snapshot);
  saveTasks();
  render();

  if (oldStatus !== newStatus) {
    announce('Moved "' + task.title + '" to ' + STATUS_LABELS[newStatus] + '.');

    if (newStatus === 'doing' && countByStatus('doing') > wipLimit) {
      showStatus('In progress is over its limit of ' + wipLimit + '. Finish a task before you start another.', 'warn', { duration: 6000 });
    }
  } else {
    announce('Reordered "' + task.title + '".');
  }
}

function moveTask(id, direction) {
  const task = tasks.find(function (t) { return t.id === id; });
  if (!task) return;

  const newIndex = STATUSES.indexOf(task.status) + direction;
  if (newIndex < 0 || newIndex >= STATUSES.length) return;

  placeTask(id, STATUSES[newIndex], null);
}

function cyclePriority(id) {
  const task = tasks.find(function (t) { return t.id === id; });
  if (!task) return;

  checkpoint();
  task.priority = PRIORITIES[(PRIORITIES.indexOf(task.priority) + 1) % PRIORITIES.length];
  saveTasks();
  render();
  announce('Priority set to ' + PRIORITY_LABELS[task.priority] + '.');
}

function deleteTask(id) {
  const task = tasks.find(function (t) { return t.id === id; });
  if (!task) return;

  if (!confirm('Delete "' + task.title + '"?')) return;

  checkpoint();
  tasks = tasks.filter(function (t) { return t.id !== id; });
  saveTasks();
  render();
  board.focus({ preventScroll: true });
  announce('Deleted "' + task.title + '".');
}

function clearDone() {
  const finished = countByStatus('done');

  if (finished === 0) {
    showStatus('There are no finished tasks to clear.', 'info', { duration: 4000 });
    return;
  }

  checkpoint();
  tasks = tasks.filter(function (t) { return t.status !== 'done'; });
  saveTasks();
  render();
  showStatus('Cleared ' + finished + ' finished ' + (finished === 1 ? 'task.' : 'tasks.'), 'success', {
    duration: 8000,
    action: { label: 'Undo', handler: undo }
  });
}

function clearBoard() {
  if (tasks.length === 0) {
    showStatus('The board is already empty.', 'info', { duration: 4000 });
    return;
  }

  if (!confirm('Delete all ' + tasks.length + ' tasks?')) return;

  checkpoint();
  tasks = [];
  saveTasks();
  render();
  showStatus('Board cleared.', 'success', {
    duration: 8000,
    action: { label: 'Undo', handler: undo }
  });
}

function startEdit(id) {
  editingId = id;
  render();

  const editInput = board.querySelector('.task-edit-input');
  if (editInput) {
    editInput.focus();
    editInput.select();
  }
}

function saveEdit(id, newTitle, refocus) {
  if (editingId !== id) return;   // guard: already saved or cancelled

  const title = newTitle.trim().slice(0, 80);
  const task = tasks.find(function (t) { return t.id === id; });
  editingId = null;

  if (task && title !== '' && title !== task.title) {
    checkpoint();
    task.title = title;
    saveTasks();
    announce('Renamed the task to "' + title + '".');
  }

  render();
  if (refocus) focusCard(id);
}

/* ==========================================================
   12. DATA TOOLS: API import, backup export, backup restore
   ========================================================== */

function formatTitle(rawTitle) {
  const text = String(rawTitle || 'Untitled task').trim();
  return (text.charAt(0).toUpperCase() + text.slice(1)).slice(0, 80);
}

async function importSampleTasks() {
  importButton.disabled = true;
  importButton.textContent = 'Importing...';
  showStatus('Importing sample tasks...', 'info');

  // Give up after 8 seconds instead of waiting forever
  const controller = new AbortController();
  const timeout = setTimeout(function () { controller.abort(); }, IMPORT_TIMEOUT_MS);

  try {
    const response = await fetch(IMPORT_URL, { signal: controller.signal });

    // fetch only rejects when the network fails; a 404 or 500 still "succeeds"
    if (!response.ok) {
      throw new Error('Server replied with status ' + response.status);
    }

    const items = await response.json();
    if (!Array.isArray(items)) {
      throw new Error('Unexpected data from the server');
    }

    // Skip anything already imported, so clicking twice doesn't duplicate
    const importedBefore = new Set(tasks.map(function (t) { return t.source; }));
    const baseId = nextId();
    const fresh = [];

    items.forEach(function (item, index) {
      const source = 'api-' + item.id;
      if (importedBefore.has(source)) return;

      const due = new Date();
      due.setDate(due.getDate() + SAMPLE_DUE_OFFSETS[index % SAMPLE_DUE_OFFSETS.length]);

      fresh.push({
        id: baseId + index,
        title: formatTitle(item.title),
        priority: SAMPLE_PRIORITIES[index % SAMPLE_PRIORITIES.length],
        status: item.completed ? 'done' : 'todo',   // completed -> Done, otherwise To do
        due: toISODate(due),
        source: source
      });
    });

    if (fresh.length === 0) {
      showStatus('Those sample tasks are already on your board.', 'info', { duration: 5000 });
      return;
    }

    checkpoint();
    tasks = tasks.concat(fresh);
    resetFilters();
    saveTasks();
    render();
    showStatus('Imported ' + fresh.length + ' sample tasks.', 'success', {
      duration: 8000,
      action: { label: 'Undo', handler: undo }
    });
  } catch (error) {
    console.error('Import failed:', error);

    showStatus(
      error.name === 'AbortError'
        ? 'The request took too long. Check your connection and try again.'
        : "Couldn't import sample tasks. Check your internet connection and try again.",
      'error',
      { action: { label: 'Try again', handler: importSampleTasks } }
    );
  } finally {
    // finally runs on success AND on error, so the button never stays stuck
    clearTimeout(timeout);
    importButton.disabled = false;
    importButton.textContent = 'Import samples';
  }
}

function exportBackup() {
  if (tasks.length === 0) {
    showStatus('There is nothing to export yet. Add a task first.', 'info', { duration: 4000 });
    return;
  }

  const data = JSON.stringify({
    app: 'TaskFlow',
    version: 1,
    exportedAt: new Date().toISOString(),
    tasks: tasks
  }, null, 2);

  const url = URL.createObjectURL(new Blob([data], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = 'taskflow-backup-' + toISODate(new Date()) + '.json';
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(function () { URL.revokeObjectURL(url); }, 1000);

  showStatus('Backup downloaded with ' + tasks.length + ' tasks.', 'success');
}

async function restoreBackup(file) {
  try {
    const parsed = JSON.parse(await file.text());
    const list = Array.isArray(parsed) ? parsed : parsed.tasks;
    const restored = normalizeList(list);

    if (restored.length === 0) throw new Error('No valid tasks in this file');

    if (!confirm('Replace the current board with ' + restored.length + ' tasks from this file?')) return;

    checkpoint();
    tasks = restored;
    resetFilters();
    saveTasks();
    render();
    showStatus('Restored ' + restored.length + ' tasks from your backup.', 'success', {
      duration: 8000,
      action: { label: 'Undo', handler: undo }
    });
  } catch (error) {
    console.error('Restore failed:', error);
    showStatus("That file isn't a TaskFlow backup. Choose a .json file you exported from TaskFlow.", 'error');
  } finally {
    restoreInput.value = '';   // lets you pick the same file again
  }
}

/* ==========================================================
   13. EVENTS
   ========================================================== */

// --- Add a task ---
form.addEventListener('submit', function (event) {
  event.preventDefault();

  const title = titleInput.value.trim();

  if (title === '') {
    titleInput.classList.add('input-error');
    titleInput.focus();
    showStatus('Type a task title before you add it.', 'error', { duration: 4000 });
    return;
  }

  addTask(title, prioritySelect.value, dueInput.value);

  titleInput.value = '';
  dueInput.value = '';
  titleInput.classList.remove('input-error');
  titleInput.focus();
});

titleInput.addEventListener('input', function () {
  titleInput.classList.remove('input-error');
});

// --- Search, filters, sort, work limit ---
searchInput.addEventListener('input', function () {
  searchTerm = searchInput.value.trim().toLowerCase();
  render();
});

searchInput.addEventListener('keydown', function (event) {
  if (event.key === 'Escape') {
    searchInput.value = '';
    searchTerm = '';
    render();
  }
});

filterSelect.addEventListener('change', function () {
  priorityFilter = filterSelect.value;
  saveSettings();
  render();
});

sortSelect.addEventListener('change', function () {
  sortMode = sortSelect.value;
  saveSettings();
  render();
});

chipsBox.addEventListener('click', function (event) {
  const chip = event.target.closest('[data-quick]');
  if (!chip) return;

  quickFilter = chip.dataset.quick;
  saveSettings();
  render();
});

wipInput.addEventListener('change', function () {
  const value = Math.round(Number(wipInput.value));
  wipLimit = Number.isFinite(value) ? Math.min(20, Math.max(1, value)) : DEFAULT_WIP_LIMIT;
  wipInput.value = wipLimit;
  saveSettings();
  render();
});

// --- Data tools, undo, redo, theme ---
importButton.addEventListener('click', importSampleTasks);
exportButton.addEventListener('click', exportBackup);
clearDoneButton.addEventListener('click', clearDone);
clearButton.addEventListener('click', clearBoard);
restoreButton.addEventListener('click', function () { restoreInput.click(); });
undoButton.addEventListener('click', undo);
redoButton.addEventListener('click', redo);
themeToggle.addEventListener('click', toggleTheme);

restoreInput.addEventListener('change', function () {
  if (restoreInput.files.length > 0) restoreBackup(restoreInput.files[0]);
});

// --- Event delegation: ONE click listener for every card button ---
board.addEventListener('click', function (event) {
  const button = event.target.closest('button');
  if (!button || !button.dataset.action) return;

  const id = Number(button.dataset.id);   // dataset values are strings, so convert
  const action = button.dataset.action;

  if (action === 'left' || action === 'right') {
    moveTask(id, action === 'left' ? -1 : 1);
    restoreFocus(id, action);
  } else if (action === 'priority') {
    cyclePriority(id);
    restoreFocus(id, 'priority');
  } else if (action === 'edit') {
    startEdit(id);
  } else if (action === 'delete') {
    deleteTask(id);
  }
});

// --- Double-click a title to edit it ---
board.addEventListener('dblclick', function (event) {
  if (!(event.target instanceof Element)) return;

  const title = event.target.closest('.task-title');
  if (title) startEdit(Number(title.dataset.id));
});

// --- Keyboard: edit box, plus shortcuts when a card itself has focus ---
board.addEventListener('keydown', function (event) {
  const target = event.target;

  if (target.matches('.task-edit-input')) {
    if (event.key === 'Enter') {
      saveEdit(Number(target.dataset.id), target.value, true);
    } else if (event.key === 'Escape') {
      const id = Number(target.dataset.id);
      editingId = null;
      render();
      focusCard(id);
    }
    return;
  }

  if (!target.classList.contains('task-card')) return;   // only when the card itself is focused

  const id = Number(target.dataset.id);

  if (event.shiftKey && (event.key === 'ArrowLeft' || event.key === 'ArrowRight')) {
    event.preventDefault();
    moveTask(id, event.key === 'ArrowLeft' ? -1 : 1);
    focusCard(id);
  } else if (event.key === 'Enter' || event.key === 'F2') {
    event.preventDefault();
    startEdit(id);
  } else if (event.key === 'Delete') {
    event.preventDefault();
    deleteTask(id);
  }
});

board.addEventListener('focusout', function (event) {
  if (!event.target.matches('.task-edit-input')) return;
  saveEdit(Number(event.target.dataset.id), event.target.value, false);
});

/* ---------- Drag and drop ---------- */

function getLane(target) {
  return target instanceof Element ? target.closest('.lane') : null;
}

// Finds the card the dragged card should be placed ABOVE (null = end of the list)
function getCardAfter(list, y) {
  const cards = Array.from(list.querySelectorAll('.task-card:not(.dragging)'));

  return cards.find(function (card) {
    const box = card.getBoundingClientRect();
    return y < box.top + box.height / 2;
  }) || null;
}

function clearDropMarkers() {
  board.querySelectorAll('.drag-over, .would-exceed, .drop-above, .drop-end').forEach(function (element) {
    element.classList.remove('drag-over', 'would-exceed', 'drop-above', 'drop-end');
  });
}

function clearDragState() {
  draggedId = null;
  clearDropMarkers();
  board.querySelectorAll('.dragging').forEach(function (card) {
    card.classList.remove('dragging');
  });
}

board.addEventListener('dragstart', function (event) {
  if (!(event.target instanceof Element)) return;

  const card = event.target.closest('.task-card');
  if (!card) return;

  draggedId = Number(card.dataset.id);
  event.dataTransfer.effectAllowed = 'move';
  event.dataTransfer.setData('text/plain', String(draggedId));   // Firefox needs this

  // Wait one tick so the browser takes its drag picture before the card fades
  setTimeout(function () { card.classList.add('dragging'); }, 0);
});

board.addEventListener('dragover', function (event) {
  if (draggedId === null) return;   // ignore files or text dragged in from elsewhere

  const lane = getLane(event.target);
  if (!lane) return;

  event.preventDefault();           // REQUIRED, otherwise drop never fires
  event.dataTransfer.dropEffect = 'move';

  clearDropMarkers();
  lane.classList.add('drag-over');

  // Warn when this drop would push In progress over its limit
  const dragged = tasks.find(function (t) { return t.id === draggedId; });
  if (lane.dataset.status === 'doing' && dragged && dragged.status !== 'doing' && countByStatus('doing') >= wipLimit) {
    lane.classList.add('would-exceed');
  }

  if (sortMode === 'manual') {
    const list = lane.querySelector('.task-list');
    const after = getCardAfter(list, event.clientY);

    if (after) {
      after.classList.add('drop-above');
    } else {
      list.classList.add('drop-end');
    }
  }
});

board.addEventListener('dragleave', function (event) {
  const lane = getLane(event.target);
  if (!lane) return;
  if (lane.contains(event.relatedTarget)) return;   // still inside the lane

  lane.classList.remove('drag-over', 'would-exceed');
  lane.querySelectorAll('.drop-above, .drop-end').forEach(function (element) {
    element.classList.remove('drop-above', 'drop-end');
  });
});

board.addEventListener('drop', function (event) {
  const lane = getLane(event.target);
  if (!lane) return;

  event.preventDefault();

  const id = draggedId !== null ? draggedId : Number(event.dataTransfer.getData('text/plain'));

  // Work out the position BEFORE clearing the markers
  const list = lane.querySelector('.task-list');
  const after = sortMode === 'manual' ? getCardAfter(list, event.clientY) : null;
  const beforeId = after ? Number(after.dataset.id) : null;

  clearDragState();   // remove highlights on drop so they never get stuck

  if (Number.isFinite(id)) {
    placeTask(id, lane.dataset.status, beforeId);
  }
});

board.addEventListener('dragend', clearDragState);   // also covers drops outside any lane

/* ---------- Shortcuts and multi-tab sync ---------- */

document.addEventListener('keydown', function (event) {
  const active = document.activeElement;
  const typing = active && (
    active.tagName === 'INPUT' ||
    active.tagName === 'TEXTAREA' ||
    active.tagName === 'SELECT' ||
    active.isContentEditable
  );
  if (typing) return;

  // Ctrl+Z undo, Ctrl+Y or Ctrl+Shift+Z redo
  if ((event.ctrlKey || event.metaKey) && !event.altKey) {
    const key = event.key.toLowerCase();

    if (key === 'z' && !event.shiftKey) {
      event.preventDefault();
      undo();
    } else if (key === 'y' || (key === 'z' && event.shiftKey)) {
      event.preventDefault();
      redo();
    }
    return;
  }

  if (event.altKey || event.metaKey || event.ctrlKey) return;

  if (event.key === '/') {
    event.preventDefault();
    searchInput.focus();
  } else if (event.key === 'n' || event.key === 'N') {
    event.preventDefault();
    titleInput.focus();
  }
});

// If another browser tab changes the board, update this tab too
window.addEventListener('storage', function (event) {
  if (event.key === STORAGE_KEY) {
    tasks = loadTasks();
    render();
  }
});

/* ==========================================================
   14. START
   ========================================================== */

loadSettings();
syncThemeButton();
render();