/* ==========================================================
   1. DATA: the single source of truth
   ========================================================== */

// The order of columns. Moving a task = changing its index in this array.
const STATUSES = ['todo', 'doing', 'done'];

const PRIORITY_LABELS = {
  low: 'Low',
  medium: 'Medium',
  high: 'High'
};

let tasks = [
  { id: 1, title: 'Design the logo',          priority: 'high',   status: 'todo',  due: '5 Dec' },
  { id: 2, title: 'Write the project report', priority: 'medium', status: 'todo',  due: '12 Dec' },
  { id: 3, title: 'Tidy the desk',            priority: 'low',    status: 'todo',  due: '20 Dec' },
  { id: 4, title: 'Build the circuit',        priority: 'high',   status: 'doing', due: '8 Dec' },
  { id: 5, title: 'Study for networks exam',  priority: 'medium', status: 'doing', due: '15 Dec' },
  { id: 6, title: 'Set up Git repository',    priority: 'low',    status: 'done',  due: '1 Dec' }
];

// Which task is being edited right now (stretch goal). null = none.
let editingId = null;

/* ==========================================================
   2. DOM ELEMENTS: find them once, reuse them
   ========================================================== */

const form = document.querySelector('.task-form');
const titleInput = document.querySelector('.task-input');
const prioritySelect = document.querySelector('.task-priority');
const board = document.querySelector('.board');

/* ==========================================================
   3. RENDER: rebuild the whole board from the data
   ========================================================== */

// Small helper that builds one button
function createButton(text, action, id, label, extraClass) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'icon-button' + (extraClass ? ' ' + extraClass : '');
  button.textContent = text;
  button.dataset.action = action;   // becomes data-action="..." in the HTML
  button.dataset.id = id;           // becomes data-id="..." in the HTML
  button.title = label;
  button.setAttribute('aria-label', label);
  return button;
}

// Builds ONE card element for ONE task
function createCard(task) {
  const index = STATUSES.indexOf(task.status);

  const card = document.createElement('article');
  card.className = 'task-card';

  // Title (or an input box if this task is being edited)
  if (task.id === editingId) {
    const editInput = document.createElement('input');
    editInput.type = 'text';
    editInput.className = 'task-edit-input';
    editInput.value = task.title;
    editInput.maxLength = 80;
    editInput.dataset.id = task.id;
    card.appendChild(editInput);
  } else {
    const title = document.createElement('h3');
    title.className = 'task-title';
    title.textContent = task.title;   // textContent is safe: it never runs HTML
    title.dataset.id = task.id;
    card.appendChild(title);
  }

  // Priority label
  const priority = document.createElement('span');
  priority.className = 'priority priority-' + task.priority;
  priority.textContent = PRIORITY_LABELS[task.priority];
  card.appendChild(priority);

  // Due date (only the sample tasks have one)
  if (task.due) {
    const due = document.createElement('p');
    due.className = 'task-due';
    due.textContent = 'Due: ' + task.due;
    card.appendChild(due);
  }

  // Buttons row: move left / move right on the left, delete on the right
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

// Clears every column and redraws it from the tasks array
function render() {
  STATUSES.forEach(function (status) {
    const column = document.querySelector('.column[data-status="' + status + '"]');
    const list = column.querySelector('.task-list');
    const count = column.querySelector('.task-count');

    const columnTasks = tasks.filter(function (task) {
      return task.status === status;
    });

    list.innerHTML = '';   // clear the column
    columnTasks.forEach(function (task) {
      list.appendChild(createCard(task));
    });

    count.textContent = '(' + columnTasks.length + ')';   // count always matches the data
  });
}

/* ==========================================================
   4. ACTIONS: each one changes the DATA, then calls render()
   ========================================================== */

function addTask(title, priority) {
  tasks.push({
    id: Date.now(),      // quick unique id
    title: title,
    priority: priority,
    status: 'todo'
  });
  render();
}

function moveTask(id, direction) {
  const task = tasks.find(function (t) { return t.id === id; });
  if (!task) return;

  const newIndex = STATUSES.indexOf(task.status) + direction;
  if (newIndex < 0 || newIndex >= STATUSES.length) return;   // can't go past the edges

  task.status = STATUSES[newIndex];
  render();
}

function deleteTask(id) {
  const task = tasks.find(function (t) { return t.id === id; });
  if (!task) return;

  if (!confirm('Delete "' + task.title + '"?')) return;   // Cancel = do nothing

  tasks = tasks.filter(function (t) { return t.id !== id; });
  render();
}

/* ==========================================================
   5. EVENTS
   ========================================================== */

// --- Form submit: add a task ---
form.addEventListener('submit', function (event) {
  event.preventDefault();   // stop the page from reloading

  const title = titleInput.value.trim();

  if (title === '') {       // ignore empty titles
    titleInput.classList.add('input-error');
    titleInput.focus();
    return;
  }

  addTask(title, prioritySelect.value);

  titleInput.value = '';
  titleInput.classList.remove('input-error');
  titleInput.focus();
});

// Remove the red error outline as soon as the user starts typing
titleInput.addEventListener('input', function () {
  titleInput.classList.remove('input-error');
});

// --- Event delegation: ONE click listener on the board ---
board.addEventListener('click', function (event) {
  const button = event.target.closest('button');   // which button (if any) was clicked?
  if (!button) return;

  const id = Number(button.dataset.id);   // dataset values are STRINGS, so convert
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
   6. STRETCH GOAL: double-click a title to edit it
      (delete this whole block if you don't want it)
   ========================================================== */

function saveEdit(id, newTitle) {
  if (editingId !== id) return;   // guard: already saved or cancelled

  const title = newTitle.trim();
  const task = tasks.find(function (t) { return t.id === id; });

  if (task && title !== '') {
    task.title = title;           // empty title = keep the old one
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
   7. START: draw the board for the first time
   ========================================================== */

render();