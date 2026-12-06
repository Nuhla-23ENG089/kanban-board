/* ==========================================================
   1. CONSTANTS AND STATE
   ========================================================== */

const STATUSES = ['todo', 'doing', 'done'];
const PRIORITIES = ['low', 'medium', 'high'];
const PRIORITY_LABELS = { low: 'Low', medium: 'Medium', high: 'High' };
const PRIORITY_RANK = { high: 0, medium: 1, low: 2 };
const SORT_MODES = ['manual', 'priority', 'due'];

const STORAGE_KEY = 'kanban-tasks';
const SETTINGS_KEY = 'taskflow-settings';
const THEME_KEY = 'taskflow-theme';

const IMPORT_URL = 'https://jsonplaceholder.typicode.com/todos?_limit=5';
const IMPORT_TIMEOUT_MS = 8000;
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

// The API has no priority or due date, so samples get varied ones
const SAMPLE_PRIORITIES = ['high', 'medium', 'low', 'medium', 'high'];
const SAMPLE_DUE_OFFSETS = [1, 2, 4, 6, 9];   // days from today

let tasks = loadTasks();

let editingId = null;         // task whose title is being edited (null = none)
let searchTerm = '';          // lowercase search text
let priorityFilter = 'all';   // 'all' | 'low' | 'medium' | 'high'
let sortMode = 'manual';      // 'manual' | 'priority' | 'due'
let statusTimer = null;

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
const importButton = document.querySelector('.import-button');
const exportButton = document.querySelector('.export-button');
const restoreButton = document.querySelector('.restore-button');
const restoreInput = document.querySelector('.restore-input');
const clearButton = document.querySelector('.clear-button');
const statusEl = document.querySelector('.status-message');
const themeToggle = document.querySelector('.theme-toggle');
const board = document.querySelector('.board');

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

function formatDue(due) {
  if (!due) return '';
  if (!ISO_DATE.test(due)) return due;   // older tasks may hold plain text like "5 Dec"
  return parseISODate(due).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

function dueSortValue(task) {
  return ISO_DATE.test(task.due || '') ? parseISODate(task.due).getTime() : Infinity;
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
    clean.source = task.source.slice(0, 40);   // remembers which API item a task came from
  }
  return clean;
}

// Used for localStorage AND for restored backup files. Skips bad or duplicate items.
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
    const saved = localStorage.getItem(STORAGE_KEY);   // string or null
    if (saved === null) return [];                     // first visit
    return normalizeList(JSON.parse(saved));           // JSON.parse throws on broken text
  } catch (error) {
    console.error('Could not load saved tasks:', error);
    return [];
  }
}

// Call this after EVERY change to the data
function saveTasks() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(tasks));
  } catch (error) {
    console.error('Could not save tasks:', error);
    showStatus('Your changes could not be saved in this browser.', 'error');
  }
}

// Remember the search, filter and sort between visits
function saveSettings() {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify({
      search: searchTerm,
      priority: priorityFilter,
      sort: sortMode
    }));
  } catch (error) {
    /* not important: settings just won't be remembered */
  }
}

function loadSettings() {
  try {
    const saved = JSON.parse(localStorage.getItem(SETTINGS_KEY));
    if (!saved || typeof saved !== 'object') return;

    if (typeof saved.search === 'string') searchTerm = saved.search.toLowerCase();
    if (saved.priority === 'all' || PRIORITIES.includes(saved.priority)) priorityFilter = saved.priority;
    if (SORT_MODES.includes(saved.sort)) sortMode = saved.sort;
  } catch (error) {
    /* ignore broken settings and use the defaults */
  }

  searchInput.value = searchTerm;
  filterSelect.value = priorityFilter;
  sortSelect.value = sortMode;
}

/* ==========================================================
   5. STATUS MESSAGES (loading, success, error, retry)
   ========================================================== */

function showStatus(message, type, options) {
  options = options || {};
  clearTimeout(statusTimer);

  statusEl.textContent = '';
  statusEl.className = 'status-message ' + type;

  const text = document.createElement('span');
  text.textContent = message;
  statusEl.appendChild(text);

  if (options.retry) {
    const retryButton = document.createElement('button');
    retryButton.type = 'button';
    retryButton.className = 'retry-button';
    retryButton.textContent = 'Try again';
    retryButton.addEventListener('click', options.retry);
    statusEl.appendChild(retryButton);
  }

  if (type === 'success') {
    statusTimer = setTimeout(clearStatus, 4000);   // success fades away, errors stay
  }
}

function clearStatus() {
  clearTimeout(statusTimer);
  statusEl.textContent = '';
  statusEl.className = 'status-message';
}

/* ==========================================================
   6. THEME (dark / light)
   ========================================================== */

function applyTheme(theme) {
  document.documentElement.setAttribute('data-theme', theme);
  themeToggle.querySelector('.theme-icon').textContent = theme === 'dark' ? '☀️' : '🌙';
  themeToggle.setAttribute('aria-label', theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme');

  try {
    localStorage.setItem(THEME_KEY, theme);
  } catch (error) {
    /* the theme just won't be remembered */
  }
}

/* ==========================================================
   7. FILTERS AND SORT (these change what is DRAWN, never the data)
   ========================================================== */

function matchesFilters(task) {
  const matchesSearch = task.title.toLowerCase().includes(searchTerm);
  const matchesPriority = priorityFilter === 'all' || task.priority === priorityFilter;
  return matchesSearch && matchesPriority;
}

function isFiltering() {
  return searchTerm !== '' || priorityFilter !== 'all';
}

function resetFilters() {
  searchTerm = '';
  priorityFilter = 'all';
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

// Builds a title with the matching part wrapped in <mark>.
// Uses text nodes, never innerHTML, so a title can't inject HTML.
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
   8. RENDER: rebuild the board from the data
   ========================================================== */

function createButton(text, action, task, label, extraClass) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'icon-button' + (extraClass ? ' ' + extraClass : '');
  button.textContent = text;
  button.dataset.action = action;
  button.dataset.id = task.id;
  button.title = label;
  button.setAttribute('aria-label', label + ': ' + task.title);
  return button;
}

function createCard(task) {
  const index = STATUSES.indexOf(task.status);

  const card = document.createElement('article');
  card.className = 'task-card card--' + task.priority;
  card.dataset.id = task.id;

  if (task.id === editingId) {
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

  const meta = document.createElement('div');
  meta.className = 'task-meta';

  const priority = document.createElement('span');
  priority.className = 'priority priority-' + task.priority;
  priority.textContent = PRIORITY_LABELS[task.priority];
  meta.appendChild(priority);

  if (task.due) {
    const due = document.createElement('span');
    due.className = 'due-chip';
    due.textContent = formatDue(task.due);
    meta.appendChild(due);
  }
  card.appendChild(meta);

  const actions = document.createElement('div');
  actions.className = 'task-actions';

  const moveButtons = document.createElement('div');
  moveButtons.className = 'move-buttons';

  if (index > 0) {
    moveButtons.appendChild(createButton('←', 'left', task, 'Move left'));
  }
  if (index < STATUSES.length - 1) {
    moveButtons.appendChild(createButton('→', 'right', task, 'Move right'));
  }

  actions.appendChild(moveButtons);
  actions.appendChild(createButton('🗑', 'delete', task, 'Delete task', 'delete'));
  card.appendChild(actions);

  return card;
}

function createEmptyMessage(column) {
  const message = document.createElement('p');
  message.className = 'empty-message';
  message.textContent = isFiltering() ? 'No matching tasks' : column.dataset.empty;
  return message;
}

function render() {
  STATUSES.forEach(function (status) {
    const column = document.querySelector('.column[data-status="' + status + '"]');
    const list = column.querySelector('.task-list');
    const count = column.querySelector('.task-count');

    const visibleTasks = sortTasks(tasks.filter(function (task) {
      return task.status === status && matchesFilters(task);
    }));

    list.innerHTML = '';

    if (visibleTasks.length === 0) {
      list.appendChild(createEmptyMessage(column));
    }

    visibleTasks.forEach(function (task) {
      list.appendChild(createCard(task));
    });

    count.textContent = '(' + visibleTasks.length + ')';   // always matches the visible cards
  });
}

/* ==========================================================
   9. ACTIONS: change the data, save it, then render
   ========================================================== */

function addTask(title, priority, due) {
  const task = {
    id: Date.now(),
    title: title,
    priority: priority,
    status: 'todo'
  };
  if (due) task.due = due;

  tasks.push(task);
  resetFilters();   // so an active search can't hide the card you just added
  saveTasks();
  render();
}

function moveTask(id, direction) {
  const task = tasks.find(function (t) { return t.id === id; });
  if (!task) return;

  const newIndex = STATUSES.indexOf(task.status) + direction;
  if (newIndex < 0 || newIndex >= STATUSES.length) return;

  task.status = STATUSES[newIndex];
  saveTasks();
  render();
}

function deleteTask(id) {
  const task = tasks.find(function (t) { return t.id === id; });
  if (!task) return;

  if (!confirm('Delete "' + task.title + '"?')) return;

  tasks = tasks.filter(function (t) { return t.id !== id; });
  saveTasks();
  render();
}

function clearBoard() {
  if (tasks.length === 0) {
    showStatus('The board is already empty.', 'info');
    return;
  }

  if (!confirm('Delete all ' + tasks.length + ' tasks? This cannot be undone.')) return;

  tasks = [];
  saveTasks();
  render();
  showStatus('Board cleared.', 'success');
}

function saveEdit(id, newTitle) {
  if (editingId !== id) return;

  const title = newTitle.trim();
  const task = tasks.find(function (t) { return t.id === id; });

  if (task && title !== '' && title !== task.title) {
    task.title = title;
    saveTasks();
  }

  editingId = null;
  render();
}

/* ==========================================================
   10. DATA TOOLS: API import, backup export, backup restore
   ========================================================== */

function formatTitle(rawTitle) {
  const text = String(rawTitle || 'Untitled task').trim();
  return (text.charAt(0).toUpperCase() + text.slice(1)).slice(0, 80);
}

async function importSampleTasks() {
  // Loading state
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
    const now = Date.now();
    const fresh = [];

    items.forEach(function (item, index) {
      const source = 'api-' + item.id;
      if (importedBefore.has(source)) return;

      const due = new Date();
      due.setDate(due.getDate() + SAMPLE_DUE_OFFSETS[index % SAMPLE_DUE_OFFSETS.length]);

      fresh.push({
        id: now + index,                                  // +index keeps every id unique
        title: formatTitle(item.title),
        priority: SAMPLE_PRIORITIES[index % SAMPLE_PRIORITIES.length],
        status: item.completed ? 'done' : 'todo',         // completed -> Done, otherwise To Do
        due: toISODate(due),
        source: source
      });
    });

    if (fresh.length === 0) {
      showStatus('Those sample tasks are already on your board.', 'info');
      return;
    }

    tasks = tasks.concat(fresh);
    resetFilters();
    saveTasks();
    render();
    showStatus('Imported ' + fresh.length + ' sample tasks.', 'success');
  } catch (error) {
    console.error('Import failed:', error);

    const timedOut = error.name === 'AbortError';
    showStatus(
      timedOut
        ? 'The request took too long. Please try again.'
        : "Couldn't import sample tasks. Check your internet connection and try again.",
      'error',
      { retry: importSampleTasks }
    );
  } finally {
    // finally runs on success AND on error, so the button never stays stuck
    clearTimeout(timeout);
    importButton.disabled = false;
    importButton.textContent = '✨ Import sample tasks';
  }
}

function exportBackup() {
  if (tasks.length === 0) {
    showStatus('Nothing to export yet. Add a task first.', 'info');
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

  showStatus('Backup downloaded (' + tasks.length + ' tasks).', 'success');
}

async function restoreBackup(file) {
  try {
    const parsed = JSON.parse(await file.text());
    const list = Array.isArray(parsed) ? parsed : parsed.tasks;
    const restored = normalizeList(list);

    if (restored.length === 0) throw new Error('No valid tasks in this file');

    if (!confirm('Replace the current board with ' + restored.length + ' tasks from this file?')) return;

    tasks = restored;
    resetFilters();
    saveTasks();
    render();
    showStatus('Restored ' + restored.length + ' tasks from backup.', 'success');
  } catch (error) {
    console.error('Restore failed:', error);
    showStatus("That file isn't a valid TaskFlow backup.", 'error');
  } finally {
    restoreInput.value = '';   // lets you pick the same file again
  }
}

/* ==========================================================
   11. EVENTS
   ========================================================== */

// --- Add a task ---
form.addEventListener('submit', function (event) {
  event.preventDefault();

  const title = titleInput.value.trim();

  if (title === '') {
    titleInput.classList.add('input-error');
    titleInput.focus();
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

// --- Search: runs on every keystroke ---
searchInput.addEventListener('input', function () {
  searchTerm = searchInput.value.trim().toLowerCase();
  saveSettings();
  render();
});

searchInput.addEventListener('keydown', function (event) {
  if (event.key === 'Escape') {
    searchInput.value = '';
    searchTerm = '';
    saveSettings();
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

// --- Data tools and theme ---
importButton.addEventListener('click', importSampleTasks);
exportButton.addEventListener('click', exportBackup);
clearButton.addEventListener('click', clearBoard);
restoreButton.addEventListener('click', function () { restoreInput.click(); });

restoreInput.addEventListener('change', function () {
  if (restoreInput.files.length > 0) restoreBackup(restoreInput.files[0]);
});

themeToggle.addEventListener('click', function () {
  const current = document.documentElement.getAttribute('data-theme');
  applyTheme(current === 'dark' ? 'light' : 'dark');
});

// --- Event delegation: ONE click listener for every card button ---
board.addEventListener('click', function (event) {
  const button = event.target.closest('button');
  if (!button) return;

  const id = Number(button.dataset.id);   // dataset values are strings, so convert
  const action = button.dataset.action;

  if (action === 'left') {
    moveTask(id, -1);
  } else if (action === 'right') {
    moveTask(id, 1);
  } else if (action === 'delete') {
    deleteTask(id);
  }
});

// --- Double-click a title to edit it ---
board.addEventListener('dblclick', function (event) {
  if (!(event.target instanceof Element)) return;

  const title = event.target.closest('.task-title');
  if (!title) return;

  editingId = Number(title.dataset.id);
  render();

  const editInput = board.querySelector('.task-edit-input');
  if (editInput) {
    editInput.focus();
    editInput.select();
  }
});

board.addEventListener('keydown', function (event) {
  if (!event.target.matches('.task-edit-input')) return;

  if (event.key === 'Enter') {
    saveEdit(Number(event.target.dataset.id), event.target.value);
  } else if (event.key === 'Escape') {
    editingId = null;
    render();
  }
});

board.addEventListener('focusout', function (event) {
  if (!event.target.matches('.task-edit-input')) return;
  saveEdit(Number(event.target.dataset.id), event.target.value);
});

// --- Shortcuts: "/" focuses search, "N" focuses the new-task box ---
document.addEventListener('keydown', function (event) {
  if (event.ctrlKey || event.metaKey || event.altKey) return;

  const active = document.activeElement;
  const typing = active && (
    active.tagName === 'INPUT' ||
    active.tagName === 'TEXTAREA' ||
    active.tagName === 'SELECT' ||
    active.isContentEditable
  );
  if (typing) return;

  if (event.key === '/') {
    event.preventDefault();
    searchInput.focus();
  } else if (event.key === 'n' || event.key === 'N') {
    event.preventDefault();
    titleInput.focus();
  }
});

// --- If another browser tab changes the board, update this tab too ---
window.addEventListener('storage', function (event) {
  if (event.key === STORAGE_KEY) {
    tasks = loadTasks();
    render();
  }
});

/* ==========================================================
   12. START
   ========================================================== */

loadSettings();
applyTheme(document.documentElement.getAttribute('data-theme') || 'dark');
render();