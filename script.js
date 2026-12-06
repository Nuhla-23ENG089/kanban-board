/* ==========================================================
   1. CONSTANTS AND STATE
   ========================================================== */

const STATUSES = ['todo', 'doing', 'done'];
const PRIORITIES = ['low', 'medium', 'high'];

const PRIORITY_LABELS = {
  low: 'Low',
  medium: 'Medium',
  high: 'High'
};

const STORAGE_KEY = 'kanban-tasks';
const IMPORT_URL = 'https://jsonplaceholder.typicode.com/todos?_limit=5';

// Function declarations are "hoisted", so loadTasks() can be called here
// even though it is written further down the file.
let tasks = loadTasks();

let editingId = null;        // which task title is being edited (null = none)
let searchTerm = '';         // current search text, lowercase
let priorityFilter = 'all';  // 'all', 'low', 'medium' or 'high'
let statusTimer = null;      // timer that hides success messages

/* ==========================================================
   2. DOM ELEMENTS
   ========================================================== */

const form = document.querySelector('.task-form');
const titleInput = document.querySelector('.task-input');
const prioritySelect = document.querySelector('.task-priority');
const searchInput = document.querySelector('.search-input');
const filterSelect = document.querySelector('.filter-priority');
const importButton = document.querySelector('.import-button');
const clearButton = document.querySelector('.clear-button');
const statusEl = document.querySelector('.status-message');
const board = document.querySelector('.board');

/* ==========================================================
   3. STORAGE: save and load with localStorage
   ========================================================== */

// A task is only accepted if it has the shape the app expects
function isValidTask(task) {
  return (
    task !== null &&
    typeof task === 'object' &&
    typeof task.id === 'number' &&
    typeof task.title === 'string' &&
    STATUSES.includes(task.status)
  );
}

// Reads saved tasks. Never throws: any problem returns an empty board.
function loadTasks() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);   // string or null
    if (saved === null) return [];                     // first visit

    const parsed = JSON.parse(saved);                  // throws if the text is broken
    if (!Array.isArray(parsed)) return [];

    return parsed.filter(isValidTask).map(function (task) {
      if (!PRIORITIES.includes(task.priority)) {
        task.priority = 'medium';                      // repair a bad priority
      }
      return task;
    });
  } catch (error) {
    console.error('Could not load saved tasks:', error);
    return [];
  }
}

// Writes the whole tasks array. Call it after EVERY change to the data.
function saveTasks() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(tasks));
  } catch (error) {
    console.error('Could not save tasks:', error);
    showStatus('Your changes could not be saved in this browser.', 'error');
  }
}

/* ==========================================================
   4. STATUS MESSAGES (loading, success, error)
   ========================================================== */

function showStatus(message, type) {
  clearTimeout(statusTimer);
  statusEl.textContent = message;
  statusEl.className = 'status-message ' + type;

  if (type === 'success') {
    statusTimer = setTimeout(clearStatus, 4000);   // success fades away; errors stay
  }
}

function clearStatus() {
  statusEl.textContent = '';
  statusEl.className = 'status-message';
}

/* ==========================================================
   5. FILTERS: decide which tasks are visible (data is untouched)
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
}

/* ==========================================================
   6. RENDER: rebuild the board from the data
   ========================================================== */

function createButton(text, action, id, label, extraClass) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'icon-button' + (extraClass ? ' ' + extraClass : '');
  button.textContent = text;
  button.dataset.action = action;
  button.dataset.id = id;
  button.title = label;
  button.setAttribute('aria-label', label);
  return button;
}

function createCard(task) {
  const index = STATUSES.indexOf(task.status);

  const card = document.createElement('article');
  card.className = 'task-card';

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
    title.textContent = task.title;
    title.dataset.id = task.id;
    card.appendChild(title);
  }

  const priority = document.createElement('span');
  priority.className = 'priority priority-' + task.priority;
  priority.textContent = PRIORITY_LABELS[task.priority];
  card.appendChild(priority);

  if (task.due) {
    const due = document.createElement('p');
    due.className = 'task-due';
    due.textContent = 'Due: ' + task.due;
    card.appendChild(due);
  }

  const actions = document.createElement('div');
  actions.className = 'task-actions';

  const moveButtons = document.createElement('div');
  moveButtons.className = 'move-buttons';

  if (index > 0) {
    moveButtons.appendChild(createButton('←', 'left', task.id, 'Move left'));
  }
  if (index < STATUSES.length - 1) {
    moveButtons.appendChild(createButton('→', 'right', task.id, 'Move right'));
  }

  actions.appendChild(moveButtons);
  actions.appendChild(createButton('🗑', 'delete', task.id, 'Delete task', 'delete'));
  card.appendChild(actions);

  return card;
}

function createEmptyMessage() {
  const message = document.createElement('p');
  message.className = 'empty-message';
  message.textContent = isFiltering() ? 'No matching tasks' : 'No tasks here';
  return message;
}

function render() {
  STATUSES.forEach(function (status) {
    const column = document.querySelector('.column[data-status="' + status + '"]');
    const list = column.querySelector('.task-list');
    const count = column.querySelector('.task-count');

    // Only tasks in THIS column that also pass the search and priority filter
    const visibleTasks = tasks.filter(function (task) {
      return task.status === status && matchesFilters(task);
    });

    list.innerHTML = '';

    if (visibleTasks.length === 0) {
      list.appendChild(createEmptyMessage());
    }

    visibleTasks.forEach(function (task) {
      list.appendChild(createCard(task));
    });

    count.textContent = '(' + visibleTasks.length + ')';   // matches the visible cards
  });
}

/* ==========================================================
   7. ACTIONS: change the data, save it, then render
   ========================================================== */

function addTask(title, priority) {
  tasks.push({
    id: Date.now(),
    title: title,
    priority: priority,
    status: 'todo'
  });

  resetFilters();   // so a search can't hide the card you just added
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

// Makes an API title look like a normal task title
function formatTitle(rawTitle) {
  const text = String(rawTitle || 'Untitled task').trim();
  return (text.charAt(0).toUpperCase() + text.slice(1)).slice(0, 80);
}

async function importSampleTasks() {
  // Loading state
  importButton.disabled = true;
  importButton.textContent = 'Importing...';
  showStatus('Importing sample tasks...', 'info');

  try {
    const response = await fetch(IMPORT_URL);

    // fetch only fails by itself when the network is down.
    // A 404 or 500 reply still "succeeds", so we check it ourselves.
    if (!response.ok) {
      throw new Error('Server replied with status ' + response.status);
    }

    const items = await response.json();
    if (!Array.isArray(items)) {
      throw new Error('Unexpected data from the server');
    }

    const now = Date.now();
    const imported = items.map(function (item, index) {
      return {
        id: now + index,                                  // +index keeps every id unique
        title: formatTitle(item.title),
        priority: 'medium',                               // the API has no priority
        status: item.completed ? 'done' : 'todo'
      };
    });

    tasks = tasks.concat(imported);
    saveTasks();
    render();
    showStatus('Imported ' + imported.length + ' sample tasks.', 'success');
  } catch (error) {
    console.error('Import failed:', error);
    showStatus("Couldn't import sample tasks. Check your internet connection and try again.", 'error');
  } finally {
    // finally runs on success AND on error, so the button never stays stuck
    importButton.disabled = false;
    importButton.textContent = 'Import sample tasks';
  }
}

/* ==========================================================
   8. EVENTS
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

  addTask(title, prioritySelect.value);

  titleInput.value = '';
  titleInput.classList.remove('input-error');
  titleInput.focus();
});

titleInput.addEventListener('input', function () {
  titleInput.classList.remove('input-error');
});

// --- Search: runs on every keystroke ---
searchInput.addEventListener('input', function () {
  searchTerm = searchInput.value.trim().toLowerCase();
  render();
});

// --- Priority filter ---
filterSelect.addEventListener('change', function () {
  priorityFilter = filterSelect.value;
  render();
});

// --- Import and clear ---
importButton.addEventListener('click', importSampleTasks);
clearButton.addEventListener('click', clearBoard);

// --- Event delegation: ONE click listener for every card button ---
board.addEventListener('click', function (event) {
  const button = event.target.closest('button');
  if (!button) return;

  const id = Number(button.dataset.id);
  const action = button.dataset.action;

  if (action === 'left') {
    moveTask(id, -1);
  } else if (action === 'right') {
    moveTask(id, 1);
  } else if (action === 'delete') {
    deleteTask(id);
  }
});

/* ==========================================================
   9. DOUBLE-CLICK TO EDIT A TITLE
   ========================================================== */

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

board.addEventListener('dblclick', function (event) {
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

/* ==========================================================
   10. START: draw the board for the first time
   ========================================================== */

render();