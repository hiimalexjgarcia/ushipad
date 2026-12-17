// App orchestration: owns state, persistence, grid management and control wiring.

import {
  APP_NAME, ROWS, COLS, FOCUS_KEY, STORAGE_KEYS
} from './config.js';
import { defaultState, newId, oneLine, focusNameFromText } from './utils.js';
import { createStorage, createPersistence } from './storage.js';
import { createGridView } from './grid-view.js';
import {
  createToast, initHelpPopover, createNewGridNameInput,
  createDeleteController, showStorageWarning
} from './ui.js';

function snapshot(state) {
  return { colFr: state.colFr, rowFr: state.rowFr, cellText: state.cellText };
}

export function startApp() {
  const state = {
    gridList: [],       // [{ id, name }]
    currentGridId: null,
    colFr: Array(COLS).fill(1),
    rowFr: Array(ROWS).fill(1),
    cellText: {}        // "row-col" -> text content
  };

  const el = {
    grid: document.getElementById('grid'),
    select: document.getElementById('grid-select'),
    nameInput: document.getElementById('name-input'),
    newBtn: document.getElementById('new-grid'),
    deleteBtn: document.getElementById('delete-grid'),
    resetBtn: document.getElementById('reset'),
    exportBtn: document.getElementById('export-grid'),
    importBtn: document.getElementById('import-grid'),
    importInput: document.getElementById('import-file-input'),
    helpBtn: document.getElementById('help-btn')
  };

  const storage = createStorage();
  const { readJSON, writeJSON } = createPersistence(storage);
  const showStatus = createToast();

  let saveTimer = null;

  function scheduleSaveCurrentState() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      if (state.currentGridId) {
        writeJSON(STORAGE_KEYS.stateKey(state.currentGridId), snapshot(state));
      }
    }, 300);
  }

  function flushCurrentState() {
    clearTimeout(saveTimer);
    if (state.currentGridId) {
      writeJSON(STORAGE_KEYS.stateKey(state.currentGridId), snapshot(state));
    }
  }

  function refreshSelect() {
    el.select.innerHTML = '';
    for (const grid of state.gridList) {
      const option = document.createElement('option');
      option.value = grid.id;
      option.textContent = grid.name;
      el.select.appendChild(option);
    }
    el.select.value = state.currentGridId;
  }

  // The FOCUS cell names both the window title and the current grid.
  function syncGridNameFromFocus() {
    if (!state.currentGridId) return;
    const entry = state.gridList.find(g => g.id === state.currentGridId);
    if (!entry) return;

    const name = focusNameFromText(state.cellText[FOCUS_KEY]) || 'Untitled grid';
    if (entry.name === name) return;
    entry.name = name;
    refreshSelect();
    writeJSON(STORAGE_KEYS.LIST, state.gridList);
  }

  function updateWindowTitle(text) {
    const focus = text === undefined ? state.cellText[FOCUS_KEY] : text;
    const line = oneLine(focus);
    document.title = line ? `${line} | ${APP_NAME}` : APP_NAME;
    syncGridNameFromFocus();
  }

  const gridView = createGridView({
    gridEl: el.grid,
    state,
    onFocusInput: (text) => updateWindowTitle(text),
    onCellEditEnd: () => {
      updateWindowTitle();
      scheduleSaveCurrentState();
    },
    onSizesChanged: () => scheduleSaveCurrentState()
  });

  createNewGridNameInput({
    nameInput: el.nameInput,
    newBtn: el.newBtn,
    selectEl: el.select,
    getPrefill: () => `Grid ${state.gridList.length + 1}`,
    onCreate: (name) => addGrid(name, defaultState())
  });

  const deleteController = createDeleteController(el.deleteBtn, deleteCurrentGrid);

  // Applies a grid's state synchronously — switching/creating never waits on storage.
  function renderGrid(id, gridState) {
    state.currentGridId = id;
    state.colFr = gridState.colFr;
    state.rowFr = gridState.rowFr;
    state.cellText = gridState.cellText || {};
    refreshSelect();
    deleteController.setDisabled(state.gridList.length <= 1);
    gridView.buildGrid();
    gridView.applyTemplate();
    updateWindowTitle();
  }

  function addGrid(name, gridState) {
    flushCurrentState();
    const id = newId();
    state.gridList.push({ id, name });
    renderGrid(id, gridState);
    writeJSON(STORAGE_KEYS.LIST, state.gridList);
    writeJSON(STORAGE_KEYS.stateKey(id), gridState);
    writeJSON(STORAGE_KEYS.CURRENT, id);
  }

  async function deleteCurrentGrid() {
    if (state.gridList.length <= 1) return;

    const deletingId = state.currentGridId;
    clearTimeout(saveTimer); // don't write stale state for a deleted grid
    state.gridList = state.gridList.filter(g => g.id !== deletingId);
    writeJSON(STORAGE_KEYS.LIST, state.gridList);
    storage.delete(STORAGE_KEYS.stateKey(deletingId)).catch(err => {
      console.error('Failed to delete grid state:', err);
    });

    const nextId = state.gridList[0].id;
    const nextState = await readJSON(STORAGE_KEYS.stateKey(nextId), defaultState());
    renderGrid(nextId, nextState);
    writeJSON(STORAGE_KEYS.CURRENT, nextId);
  }

  function exportCurrentGrid() {
    const entry = state.gridList.find(g => g.id === state.currentGridId);
    const name = entry ? entry.name : 'grid';
    const payload = {
      type: 'resizable-grid-export',
      version: 1,
      name,
      rows: ROWS,
      cols: COLS,
      ...snapshot(state)
    };

    const url = URL.createObjectURL(new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' }));
    const link = document.createElement('a');
    const safeName = name.replace(/[^a-z0-9\-_ ]/gi, '').trim().replace(/\s+/g, '-') || 'grid';
    link.href = url;
    link.download = `${safeName}.json`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    showStatus(`Exported "${name}".`, false);
  }

  function parseImportedState(data, fileName) {
    const colFrIn = (Array.isArray(data.colFr) && data.colFr.length === COLS)
      ? data.colFr.map(Number)
      : Array(COLS).fill(1);
    const rowFrIn = (Array.isArray(data.rowFr) && data.rowFr.length === ROWS)
      ? data.rowFr.map(Number)
      : Array(ROWS).fill(1);

    const rawCellText = (data.cellText && typeof data.cellText === 'object') ? data.cellText : {};
    const cellText = {};
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        const key = `${r}-${c}`;
        if (typeof rawCellText[key] === 'string') cellText[key] = rawCellText[key];
      }
    }

    let name = (typeof data.name === 'string' && data.name.trim())
      ? data.name.trim()
      : fileName.replace(/\.json$/i, '');
    if (state.gridList.some(g => g.name === name)) name = `${name} (imported)`;

    return { name, gridState: { colFr: colFrIn, rowFr: rowFrIn, cellText } };
  }

  async function importGridFile(file) {
    try {
      const data = JSON.parse(await file.text());
      const { name, gridState } = parseImportedState(data, file.name);
      addGrid(name, gridState);
      showStatus(`Imported "${name}".`, false);
    } catch (err) {
      console.error('Failed to import grid:', err);
      showStatus('Could not import that file — it doesn’t look like a valid grid export.', true);
    }
  }

  // ---------- control wiring ----------

  el.resetBtn.addEventListener('click', () => {
    gridView.resetSizes();
    scheduleSaveCurrentState();
  });

  el.select.addEventListener('change', async (e) => {
    const id = e.target.value;
    if (id === state.currentGridId) return;
    flushCurrentState();
    const nextState = await readJSON(STORAGE_KEYS.stateKey(id), defaultState());
    renderGrid(id, nextState);
    writeJSON(STORAGE_KEYS.CURRENT, id);
  });

  initHelpPopover(el.helpBtn);

  el.exportBtn.addEventListener('click', exportCurrentGrid);
  el.importBtn.addEventListener('click', () => {
    el.importInput.value = ''; // allow re-importing the same file
    el.importInput.click();
  });
  el.importInput.addEventListener('change', () => {
    const file = el.importInput.files && el.importInput.files[0];
    if (file) importGridFile(file);
  });

  // ---------- init ----------

  async function init() {
    // Give an artifact host a brief window to attach window.storage before reading.
    await storage.waitForStorage();

    state.gridList = await readJSON(STORAGE_KEYS.LIST, []);

    let resolvedId;
    let resolvedState;

    if (state.gridList.length === 0) {
      // Migrate state from the earlier single-grid version, if present.
      const legacy = await readJSON(STORAGE_KEYS.LEGACY_STATE, null);
      resolvedId = newId();
      resolvedState = legacy || defaultState();
      state.gridList.push({ id: resolvedId, name: 'Grid 1' });
      writeJSON(STORAGE_KEYS.LIST, state.gridList);
      writeJSON(STORAGE_KEYS.stateKey(resolvedId), resolvedState);
    } else {
      const lastId = await readJSON(STORAGE_KEYS.CURRENT, null);
      resolvedId = (lastId && state.gridList.some(g => g.id === lastId))
        ? lastId
        : state.gridList[0].id;
      resolvedState = await readJSON(STORAGE_KEYS.stateKey(resolvedId), defaultState());
    }

    renderGrid(resolvedId, resolvedState);
    if (!storage.isPersistent()) showStorageWarning();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
}
