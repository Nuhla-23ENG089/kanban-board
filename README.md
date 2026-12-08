# TaskFlow: Kanban Board

A Kanban board that keeps your work balanced. Drag tasks between lanes, set due dates, limit work in progress and see at a glance whether your workload is healthy. Built with HTML, CSS and vanilla JavaScript, with no libraries.

**🔗 Live demo:** https://nuhla-23eng089.github.io/kanban-board/

## Screenshots

<p align="center">
  <img src="screenshots/desktop.png" alt="TaskFlow on desktop, showing the balance gauge, ruler and three lanes" width="560">
  &nbsp;&nbsp;
  <img src="screenshots/mobile.jpeg" alt="TaskFlow on a phone with the lanes stacked" width="200">
</p>

## Features

**Core**
- Add tasks with a title, priority and optional due date
- Move tasks by **drag and drop**, with arrow buttons, or with the keyboard
- Edit titles, change priority, delete with confirmation
- Tasks are saved with `localStorage`

**Balance check**
- A gauge that shows how full "In progress" is against your limit
- A plain-language verdict on your workload and a ruler showing To do, In progress and Done
- Overdue cards get a warning edge

**Productivity**
- **Command menu** (Ctrl + K) to run any action by typing
- Undo and redo (Ctrl + Z, Ctrl + Y) with 30 steps of history
- Live search with highlighting, priority filter, quick filters and sorting
- Import sample tasks from a public API, with loading, timeout and retry
- Export and restore a JSON backup, and sync between browser tabs

**Design and accessibility**
- Drafting-table design with a blueprint dark theme and a light theme
- Cards glide to their new position, with a gauge needle and confetti when everything is done
- Fully usable by keyboard, with visible focus, a skip link and screen reader announcements
- Responsive: lanes stack on phones (checked at 375px), and reduced-motion settings are respected

## How it works

- **One source of truth:** every task lives in a `tasks` array. Each action changes the array, saves it, then calls `render()`.
- **Progressive enhancement:** `script.js` holds all the logic. `ui.js` is an optional polish layer (menu, command menu, animations) that wraps `render()`. If it fails to load, the app still works.
- **Gliding cards:** the FLIP technique measures each card before and after a redraw, then animates the difference.
- **Drag and drop:** the HTML Drag and Drop API, with buttons and shortcuts calling the same `placeTask()` function.

## How to run

```
git clone https://github.com/nuhla-23eng089/kanban-board.git
```

Open `index.html` in any browser. Nothing to install.

## Project structure

```
kanban-board/
├── index.html
├── style.css
├── script.js
├── ui.js
├── screenshots/
└── README.md
```

## Known limitations

- Native drag and drop does not work on most phones, so touch users move tasks with the arrow buttons.
- Data is stored per browser. There is no account or server.

## Built with

HTML5, CSS3 (Grid, Flexbox, custom properties), JavaScript (ES6, Fetch API, Web Storage, Drag and Drop API, Web Animations API)

## Author

Nuhla