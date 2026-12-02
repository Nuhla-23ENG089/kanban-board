# Kanban Board (Static Layout)

A static Kanban board layout built with plain HTML and CSS. It has three columns (To Do, In Progress, Done) with sample task cards. JavaScript will be added in week 2.

## Features

- Semantic HTML structure (`header`, `main`, `section`, `article`)
- Three equal columns using CSS Grid
- One reusable `.task-card` style for every card
- Priority labels (Low, Medium, High) coloured with CSS variables
- Responsive: columns stack vertically on screens narrower than 700px
- "Add task" form (not functional yet)

## Project Structure

```
kanban-board/
├── index.html   # page structure
├── style.css    # layout and styling
├── script.js    # empty for now, used next week
└── README.md
```

## How to Run

1. Clone or download this repository.
2. Open `index.html` in any web browser. No build step or install needed.

## What I Learned

- Structuring a page with semantic HTML and predictable class names
- Building side-by-side columns with CSS Grid
- Reusing one set of CSS rules for many components
- Using CSS variables for consistent colours

## Next Steps

- Make the "Add task" form create new cards
- Move cards between columns
- Update the task counts automatically

## Author

Nuhla Nihara