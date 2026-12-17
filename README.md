# ushipad

A small, single-page 3×3 resizable grid (Vite). Each cell has a USHIN-style header; the center **FOCUS** cell drives the window/document title (`"<focus> | ushipad"` or just `ushipad`).

## Features

- 3×3 grid with resizable columns/rows (drag edges and corners), touch/pointer support
- Double-click (or double-tap) a cell to edit; edits auto-save (debounced)
- Multiple grids: create, switch, delete (keeps ≥1 grid)
- Export/import grids as JSON (`resizable-grid-export`, v1)
- USHIN region headers + icons (FACTS, MERITS, PEOPLE, THOUGHTS, FOCUS, ACTIONS, FEELINGS, NEEDS, TOPICS)
- Persists data via `window.storage` when available (e.g. Claude.ai artifact host), otherwise `localStorage`, otherwise in-memory only (no persistence)

## Requirements

- Node.js (recommended: current LTS)
- npm

## Getting started

```bash
npm install
npm run dev
```

Vite serves the app locally (default port **5173** as configured in `vite.config.js`).

## Scripts

| Script | Description |
|--------|-------------|
| `npm run dev` | Start Vite dev server |
| `npm run build` | Production build to `dist/` |
| `npm run preview` | Preview the production build locally |

## Build output

Run `npm run build`; static files are written to `dist/`.

## Data & storage notes

- Storage keys are prefixed (e.g. grids and state under a namespaced key) and serialized as JSON.
- If neither `window.storage` nor `localStorage` is usable, the app still runs but shows a warning and changes are not saved across reloads.
- Export produces a downloadable `.json` file; import creates a new grid from that file.

## Project structure (relevant files)

```
index.html          # Vite entry
vite.config.js
src/
  main.js           # Entry: imports styles and starts the app
  app.js            # Orchestration: state, persistence, grid management, controls
  config.js         # Constants (grid size, region labels/shapes, storage keys)
  utils.js          # Pure helpers (state defaults, ids, text formatting)
  storage.js        # Storage backends + serialized JSON read/write
  grid-view.js      # Grid DOM, cell editing, pointer-based resizing
  ui.js             # Toast, help popover, new-grid input, delete confirm
  style.css         # Styles
```

## Notes

This project was converted from a single-file HTML prototype into a Vite app. UI copy and behavior aim to match the original prototype.
