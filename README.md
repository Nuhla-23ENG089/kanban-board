# Kanban Board

An interactive Kanban board built with HTML, CSS and vanilla JavaScript. Add tasks, move them between **To Do**, **In Progress** and **Done**, search them, and import sample tasks from a public API. Tasks are saved in your browser.

**🔗 Live demo:** https://nuhla-23eng089.github.io/kanban-board/

## Screenshots

<p align="center">
  <img src="screenshots/desktop.png" alt="Desktop view of the Kanban board" width="560">
  &nbsp;&nbsp;
  <img src="screenshots/mobile.jpeg" alt="Mobile view of the Kanban board" width="200">
</p>

## Features

- Add tasks with a title and a priority (Low, Medium, High)
- Empty or whitespace-only titles are rejected
- Move tasks left and right across three columns
- Delete tasks with a confirmation prompt
- Double-click a task title to edit it
- **Tasks are saved with `localStorage`** and survive a page refresh
- **Import sample tasks** from the JSONPlaceholder API, with loading and error messages
- **Live search** by title and a **priority filter**
- **Clear board** button
- Dark theme, responsive layout (columns stack under 700px)

## How It Works

- **Single source of truth:** all tasks live in a `tasks` array in `script.js`.
- **Change, save, render:** every action updates the array, calls `saveTasks()`, then `render()` redraws the board.
- **Persistence:** `JSON.stringify` saves the array and `JSON.parse` loads it, with a safe fallback to an empty board.
- **API import:** `fetch` with `async`/`await` and `try`/`catch`/`finally`, including a check for failed HTTP responses.
- **Search and filter** change only what is drawn, never the saved data.
- **Event delegation:** one click listener on the board handles every card button.

## How to Run

1. Clone the repository:
   ```
   git clone https://github.com/nuhla-23eng089/kanban-board.git
   ```
2. Open `index.html` in any browser. There is nothing to install.

## Project Structure

```
kanban-board/
├── index.html
├── style.css
├── script.js
├── screenshots/
└── README.md
```

## Built With

HTML5 · CSS3 (Grid, Flexbox, variables) · JavaScript (ES6, Fetch API, Web Storage API)

## Author

Nuhla