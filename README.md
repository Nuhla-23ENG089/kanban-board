# Kanban Board

An interactive Kanban board built with HTML, CSS and vanilla JavaScript. Add tasks, move them between **To Do**, **In Progress** and **Done**, and delete them. The page is redrawn from a single `tasks` array.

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
- Column counts always match the data
- Dark theme, responsive layout (columns stack under 700px)

## How It Works

- **Single source of truth:** all tasks live in a `tasks` array in `script.js`.
- **`render()`** rebuilds every column from that array. The page is never edited directly.
- **Event delegation:** one click listener on the board handles every move and delete button, including buttons on cards created later.
- **CSS variables** control the colours, so the theme can be changed in one place.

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

## Known Limitations

- Tasks are kept in memory, so they reset when the page is refreshed.

## Built With

HTML5 · CSS3 (Grid, Flexbox, variables) · JavaScript (ES6)

## Author

Nuhla