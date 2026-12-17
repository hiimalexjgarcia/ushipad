import './style.css';

(function () {
  const ROWS = 3;
  const COLS = 3;
  const MIN_PX = 40;
  // ushin shape for each region, drawn in a 16x16 viewBox. FOCUS has no shape, so its
  // header renders with no icon.
  const SHAPES = {
    FACTS:    '<path d="M 2,2 14,2 14,14 2,14 Z"/>',
    THOUGHTS: '<circle cx="8" cy="8" r="6.25"/>',
    FEELINGS: '<path d="M 8,4 A 2 2 0 0 1 14 8 L 8,14 L 2,8 A 2 2 0 0 1 8 4"/>',
    NEEDS:    '<path d="M 8,2 L 14,14 L 2,14 Z"/>',
    TOPICS:   '<path d="M 2,2.5 L 14,2.5 L 11,14 L 5,14 Z"/>',
    ACTIONS:  '<path d="M 2,3 H 8 V 1 L 14,8 L 8,15 V 13 H 2 Z"/>',
    PEOPLE:   '<path d="M 2,3 Q 5,1 8,3 T 14,3 L 14,13 Q 11,15 8,13 T 2,13 Z"/>',
    // MERITS was supplied in a 100-280 x 20-200 coordinate space; the transform scales that
    // 180x180 box down to fit the 16x16 viewBox with a 1px margin (scale 14/180).
    MERITS:   '<path transform="translate(-6.778 -0.556) scale(0.07778)" d="M 190,20 L 215,65 L 260,40 L 235,85 L 280,110 L 235,135 L 260,180 L 215,155 L 190,200 L 165,155 L 120,180 L 145,135 L 100,110 L 145,85 L 120,40 L 165,65 Z"/>'
  };

  // region headers, in reading order: top-left to bottom-right
  const CELL_HEADERS = [
    'FACTS',    'MERITS',   'PEOPLE',
    'THOUGHTS', 'FOCUS',    'ACTIONS',
    'FEELINGS', 'NEEDS',    'TOPICS'
  ];

  // The FOCUS region (centre cell) names the window: "<focus text> | ushipad", or just "ushipad".
  const APP_NAME = 'ushipad';
  const FOCUS_INDEX = CELL_HEADERS.indexOf('FOCUS');
  const FOCUS_KEY = `${Math.floor(FOCUS_INDEX / COLS)}-${FOCUS_INDEX % COLS}`; // "row-col" cellText key
  function focusNameFromText(text) {
    const oneLine = (text || '').replace(/\s+/g, ' ').trim();
    if (!oneLine) return '';
    const maxLen = 40;
    return oneLine.length > maxLen ? oneLine.slice(0, maxLen - 1).trimEnd() + '…' : oneLine;
  }
  function syncGridNameFromFocus() {
    if (!currentGridId) return;
    const entry = gridList.find(g => g.id === currentGridId);
    if (!entry) return;
    const nextName = focusNameFromText(cellText[FOCUS_KEY] || '');
    const newName = nextName || 'Untitled grid';
    if (entry.name === newName) return;
    entry.name = newName;
    refreshSelect();
    writeJSON(LIST_KEY, gridList);
  }
  function updateWindowTitle(text) {
    const focus = (text === undefined ? cellText[FOCUS_KEY] : text) || '';
    const oneLine = focus.replace(/\s+/g, ' ').trim();
    document.title = oneLine ? `${oneLine} | ${APP_NAME}` : APP_NAME;
    syncGridNameFromFocus();
  }

  // wider drag targets on touch devices, where a finger is far less precise than a mouse
  const GAP_PX = (window.matchMedia && window.matchMedia('(pointer: coarse)').matches) ? 16 : 10;

  const LIST_KEY = 'grid-list';
  const CURRENT_KEY = 'grid-current';
  const LEGACY_STATE_KEY = 'grid-state'; // used by the earlier single-grid version
  const stateKey = (id) => `grid-state:${id}`;

  const grid = document.getElementById('grid');
  const selectEl = document.getElementById('grid-select');

  // window.storage is injected by the artifact host and only exists inside claude.ai's
  // artifact viewer. It may also not be attached yet at the exact moment this script
  // starts running, so we check freshly on every call rather than deciding once.
  // Fallback: localStorage, which works when this file is opened standalone outside
  // claude.ai (a plain browser tab, a local file, your own site). If even that throws
  // (e.g. storage disabled), we fall back further to an in-memory Map so nothing crashes.
  const LS_PREFIX = 'resizable-grid:';
  const memoryStore = new Map();

  function isRealStorageAvailable() {
    return (
      typeof window.storage !== 'undefined' &&
      window.storage &&
      typeof window.storage.get === 'function' &&
      typeof window.storage.set === 'function'
    );
  }

  function isLocalStorageAvailable() {
    try {
      const testKey = LS_PREFIX + '__test__';
      window.localStorage.setItem(testKey, '1');
      window.localStorage.removeItem(testKey);
      return true;
    } catch (err) {
      return false;
    }
  }

  let warnedAboutFallback = false;
  function warnFallbackOnce(mechanism) {
    if (!warnedAboutFallback) {
      warnedAboutFallback = true;
      console.warn(`window.storage is unavailable — falling back to ${mechanism} for persistence.`);
    }
  }

  const storage = {
    async get(key) {
      if (isRealStorageAvailable()) return window.storage.get(key, false);
      if (isLocalStorageAvailable()) {
        warnFallbackOnce('localStorage');
        const value = window.localStorage.getItem(LS_PREFIX + key);
        if (value !== null) return { key, value, shared: false };
        throw new Error(`Key "${key}" not found (localStorage fallback)`);
      }
      warnFallbackOnce('in-memory storage (this session only)');
      if (memoryStore.has(key)) return { key, value: memoryStore.get(key), shared: false };
      throw new Error(`Key "${key}" not found (in-memory fallback storage)`);
    },
    async set(key, value) {
      if (isRealStorageAvailable()) return window.storage.set(key, value, false);
      if (isLocalStorageAvailable()) {
        warnFallbackOnce('localStorage');
        window.localStorage.setItem(LS_PREFIX + key, value);
        return { key, value, shared: false };
      }
      warnFallbackOnce('in-memory storage (this session only)');
      memoryStore.set(key, value);
      return { key, value, shared: false };
    },
    async delete(key) {
      if (isRealStorageAvailable()) return window.storage.delete(key, false);
      if (isLocalStorageAvailable()) {
        warnFallbackOnce('localStorage');
        const existed = window.localStorage.getItem(LS_PREFIX + key) !== null;
        window.localStorage.removeItem(LS_PREFIX + key);
        return { key, deleted: existed, shared: false };
      }
      warnFallbackOnce('in-memory storage (this session only)');
      const existed = memoryStore.delete(key);
      return { key, deleted: existed, shared: false };
    },
    async list(prefix) {
      if (isRealStorageAvailable()) return window.storage.list(prefix, false);
      if (isLocalStorageAvailable()) {
        warnFallbackOnce('localStorage');
        const keys = [];
        for (let i = 0; i < window.localStorage.length; i++) {
          const fullKey = window.localStorage.key(i);
          if (fullKey && fullKey.startsWith(LS_PREFIX)) {
            const key = fullKey.slice(LS_PREFIX.length);
            if (!prefix || key.startsWith(prefix)) keys.push(key);
          }
        }
        return { keys, prefix, shared: false };
      }
      warnFallbackOnce('in-memory storage (this session only)');
      const keys = [...memoryStore.keys()].filter(k => !prefix || k.startsWith(prefix));
      return { keys, prefix, shared: false };
    }
  };

  let gridList = [];       // [{id, name}]
  let currentGridId = null;
  let colFr = Array(COLS).fill(1);
  let rowFr = Array(ROWS).fill(1);
  let cellText = {};       // "r-c" -> text content

  function defaultState() {
    return { colFr: Array(COLS).fill(1), rowFr: Array(ROWS).fill(1), cellText: {} };
  }

  function newId() {
    if (window.crypto && window.crypto.randomUUID) return window.crypto.randomUUID();
    return 'g-' + Date.now() + '-' + Math.random().toString(36).slice(2, 8);
  }

  function applyTemplate() {
    grid.style.gridTemplateColumns = colFr.map(f => f + 'fr').join(` ${GAP_PX}px `);
    grid.style.gridTemplateRows = rowFr.map(f => f + 'fr').join(` ${GAP_PX}px `);
  }

  // ---------- persistence ----------

  async function readJSON(key, fallback) {
    try {
      const result = await storage.get(key, false);
      if (result && result.value) return JSON.parse(result.value);
    } catch (err) {
      // key doesn't exist yet, or a read error — use fallback
    }
    return fallback;
  }

  // Writes are serialized through a single queue so we never have two storage.set
  // calls in flight at once — several places in this app fire multiple writes back
  // to back (e.g. saving the grid list, a grid's state, and the "current grid"
  // pointer all around the same time), and concurrent calls to the storage backend
  // are a likely cause of "Internal server error" responses.
  let writeQueue = Promise.resolve();

  function writeJSON(key, value) {
    const task = writeQueue.then(() => writeJSONNow(key, value));
    // keep the queue alive even if this particular write ultimately fails
    writeQueue = task.catch(() => {});
    return task;
  }

  async function writeJSONNow(key, value, attempt = 0) {
    try {
      await storage.set(key, JSON.stringify(value), false);
    } catch (err) {
      if (attempt < 3) {
        await new Promise(resolve => setTimeout(resolve, 400 * Math.pow(2, attempt)));
        return writeJSONNow(key, value, attempt + 1);
      }
      console.error(`Failed to save "${key}" after retries:`, err);
    }
  }

  let saveTimer = null;
  function scheduleSaveCurrentState() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      if (currentGridId) writeJSON(stateKey(currentGridId), { colFr, rowFr, cellText });
    }, 300);
  }

  // ---------- grid list management ----------

  function refreshSelect() {
    selectEl.innerHTML = '';
    for (const g of gridList) {
      const opt = document.createElement('option');
      opt.value = g.id;
      opt.textContent = g.name;
      selectEl.appendChild(opt);
    }
    selectEl.value = currentGridId;
  }

  // Applies a grid's state to the page. Purely synchronous — no storage calls — so
  // switching/creating grids never has to wait on a round trip it doesn't need.
  function renderGrid(id, state) {
    currentGridId = id;
    colFr = state.colFr;
    rowFr = state.rowFr;
    cellText = state.cellText || {};
    refreshSelect();
    updateDeleteButtonState();
    buildGrid();
    applyTemplate();
    updateWindowTitle();
  }

  // ---------- cell/handle construction ----------

  function buildGrid() {
    grid.innerHTML = '';
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        const cell = document.createElement('div');
        cell.className = 'cell';
        cell.dataset.row = r;
        cell.dataset.col = c;
        cell.style.gridColumn = String(2 * c + 1);
        cell.style.gridRow = String(2 * r + 1);

        const header = document.createElement('div');
        header.className = 'cell-header';
        const label = CELL_HEADERS[r * COLS + c];
        if (SHAPES[label]) {
          const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
          svg.setAttribute('class', 'shape-icon');
          svg.setAttribute('viewBox', '0 0 16 16');
          svg.setAttribute('aria-hidden', 'true');
          svg.innerHTML = SHAPES[label];
          header.appendChild(svg);
        }
        const labelEl = document.createElement('span');
        labelEl.className = 'header-label';
        labelEl.textContent = label;
        header.appendChild(labelEl);
        cell.appendChild(header);

        const body = document.createElement('div');
        body.className = 'cell-body';
        body.contentEditable = 'false';
        body.spellcheck = false;
        body.textContent = cellText[`${r}-${c}`] || '';
        cell.appendChild(body);

        function enterEditMode() {
          if (body.contentEditable === 'true') return;
          body.contentEditable = 'true';
          body.focus();
          document.execCommand('selectAll', false, null);
        }

        cell.addEventListener('dblclick', enterEditMode);

        // fallback double-tap detection: some mobile browsers don't reliably
        // synthesize 'dblclick' from two quick taps on a contentEditable element
        let lastTapTime = 0;
        cell.addEventListener('touchend', () => {
          const now = Date.now();
          if (now - lastTapTime < 350) enterEditMode();
          lastTapTime = now;
        });

        body.addEventListener('input', () => {
          if (`${r}-${c}` === FOCUS_KEY) updateWindowTitle(body.innerText);
        });

        body.addEventListener('blur', () => {
          body.contentEditable = 'false';
          window.getSelection().removeAllRanges();
          cellText[`${r}-${c}`] = body.innerText;
          updateWindowTitle();
          scheduleSaveCurrentState();
        });

        grid.appendChild(cell);
      }
    }

    for (let c = 0; c < COLS - 1; c++) {
      const colHandle = document.createElement('div');
      colHandle.className = 'col-handle';
      colHandle.style.gridColumn = String(2 * c + 2);
      colHandle.style.gridRow = '1 / -1';
      colHandle.addEventListener('pointerdown', (e) => {
        document.body.style.cursor = 'col-resize';
        startColResize(e, c);
      });
      addHoverCursor(colHandle, 'col-resize');
      grid.appendChild(colHandle);
    }

    for (let r = 0; r < ROWS - 1; r++) {
      const rowHandle = document.createElement('div');
      rowHandle.className = 'row-handle';
      rowHandle.style.gridRow = String(2 * r + 2);
      rowHandle.style.gridColumn = '1 / -1';
      rowHandle.addEventListener('pointerdown', (e) => {
        document.body.style.cursor = 'row-resize';
        startRowResize(e, r);
      });
      addHoverCursor(rowHandle, 'row-resize');
      grid.appendChild(rowHandle);
    }

    for (let r = 0; r < ROWS - 1; r++) {
      for (let c = 0; c < COLS - 1; c++) {
        const cornerHandle = document.createElement('div');
        cornerHandle.className = 'corner-handle';
        cornerHandle.style.gridColumn = String(2 * c + 2);
        cornerHandle.style.gridRow = String(2 * r + 2);
        cornerHandle.addEventListener('pointerdown', (e) => {
          document.body.style.cursor = 'nwse-resize';
          startColResize(e, c);
          startRowResize(e, r);
        });
        addHoverCursor(cornerHandle, 'nwse-resize');
        grid.appendChild(cornerHandle);
      }
    }
  }

  // Forces the resize cursor via document.body rather than relying solely on the
  // handle's own CSS `cursor` — some Chrome/Firefox versions fail to repaint a
  // custom cursor over very thin CSS Grid items, especially ones with
  // touch-action:none, and this sidesteps that rendering bug entirely.
  let dragging = false;
  function addHoverCursor(el, cursorValue) {
    el.addEventListener('pointerenter', () => {
      document.body.style.cursor = cursorValue;
    });
    el.addEventListener('pointerleave', () => {
      if (!dragging) document.body.style.cursor = '';
    });
  }

  // ---------- resizing ----------
  // Uses Pointer Events so the same code path drives mouse, touch, and pen input.

  function startColResize(e, colIndex) {
    e.preventDefault();
    const handle = e.currentTarget;
    handle.classList.add('active');
    dragging = true;
    if (handle.setPointerCapture) {
      try { handle.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
    }

    const containerWidthPx = grid.clientWidth - GAP_PX * (COLS - 1);
    const sumFr = colFr.reduce((a, b) => a + b, 0);
    const pxPerFr = containerWidthPx / sumFr;

    const startX = e.clientX;
    const startFrA = colFr[colIndex];
    const startFrB = colFr[colIndex + 1];
    const startWidthAPx = startFrA * pxPerFr;
    const startWidthBPx = startFrB * pxPerFr;

    function onMove(ev) {
      let delta = ev.clientX - startX;
      delta = Math.max(delta, MIN_PX - startWidthAPx);
      delta = Math.min(delta, startWidthBPx - MIN_PX);
      const dFr = delta / pxPerFr;
      colFr[colIndex] = startFrA + dFr;
      colFr[colIndex + 1] = startFrB - dFr;
      applyTemplate();
    }
    function onUp() {
      handle.classList.remove('active');
      handle.removeEventListener('pointermove', onMove);
      handle.removeEventListener('pointerup', onUp);
      handle.removeEventListener('pointercancel', onUp);
      dragging = false;
      document.body.style.cursor = '';
      scheduleSaveCurrentState();
    }
    handle.addEventListener('pointermove', onMove);
    handle.addEventListener('pointerup', onUp);
    handle.addEventListener('pointercancel', onUp);
  }

  function startRowResize(e, rowIndex) {
    e.preventDefault();
    const handle = e.currentTarget;
    handle.classList.add('active');
    dragging = true;
    if (handle.setPointerCapture) {
      try { handle.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
    }

    const containerHeightPx = grid.clientHeight - GAP_PX * (ROWS - 1);
    const sumFr = rowFr.reduce((a, b) => a + b, 0);
    const pxPerFr = containerHeightPx / sumFr;

    const startY = e.clientY;
    const startFrA = rowFr[rowIndex];
    const startFrB = rowFr[rowIndex + 1];
    const startHeightAPx = startFrA * pxPerFr;
    const startHeightBPx = startFrB * pxPerFr;

    function onMove(ev) {
      let delta = ev.clientY - startY;
      delta = Math.max(delta, MIN_PX - startHeightAPx);
      delta = Math.min(delta, startHeightBPx - MIN_PX);
      const dFr = delta / pxPerFr;
      rowFr[rowIndex] = startFrA + dFr;
      rowFr[rowIndex + 1] = startFrB - dFr;
      applyTemplate();
    }
    function onUp() {
      handle.classList.remove('active');
      handle.removeEventListener('pointermove', onMove);
      handle.removeEventListener('pointerup', onUp);
      handle.removeEventListener('pointercancel', onUp);
      dragging = false;
      document.body.style.cursor = '';
      scheduleSaveCurrentState();
    }
    handle.addEventListener('pointermove', onMove);
    handle.addEventListener('pointerup', onUp);
    handle.addEventListener('pointercancel', onUp);
  }

  // ---------- controls ----------

  document.getElementById('reset').addEventListener('click', () => {
    colFr = Array(COLS).fill(1);
    rowFr = Array(ROWS).fill(1);
    applyTemplate();
    scheduleSaveCurrentState();
  });

  selectEl.addEventListener('change', async (e) => {
    const id = e.target.value;
    if (id === currentGridId) return;
    const outgoingId = currentGridId;
    clearTimeout(saveTimer);
    if (outgoingId) writeJSON(stateKey(outgoingId), { colFr, rowFr, cellText }); // background
    const state = await readJSON(stateKey(id), defaultState()); // the only truly necessary wait
    renderGrid(id, state);
    writeJSON(CURRENT_KEY, id); // background
  });

  // ---- inline name input (used for both "new" and "rename", avoids blocked prompt()) ----
  const nameInput = document.getElementById('name-input');
  const newBtn = document.getElementById('new-grid');
  const renameBtn = document.getElementById('rename-grid');
  const deleteBtn = document.getElementById('delete-grid');
  let nameMode = null; // 'new' | 'rename'

  function showNameInput(mode, prefill) {
    nameMode = mode;
    nameInput.value = prefill;
    nameInput.style.display = '';
    selectEl.style.display = 'none';
    newBtn.style.display = 'none';
    renameBtn.style.display = 'none';
    nameInput.focus();
    nameInput.select();
  }

  function hideNameInput() {
    nameMode = null;
    nameInput.style.display = 'none';
    selectEl.style.display = '';
    newBtn.style.display = '';
    renameBtn.style.display = '';
  }

  async function commitNameInput() {
    const mode = nameMode;
    const value = nameInput.value.trim();
    hideNameInput();
    if (!mode || !value) return;

    if (mode === 'new') {
      const outgoingId = currentGridId;
      clearTimeout(saveTimer);
      if (outgoingId) writeJSON(stateKey(outgoingId), { colFr, rowFr, cellText }); // background

      const id = newId();
      const state = defaultState();
      gridList.push({ id, name: value });
      renderGrid(id, state); // instant — no read needed, we already know the fresh state

      writeJSON(LIST_KEY, gridList); // background
      writeJSON(stateKey(id), state); // background
      writeJSON(CURRENT_KEY, id); // background
    } else if (mode === 'rename') {
      const entry = gridList.find(g => g.id === currentGridId);
      if (entry) {
        entry.name = value;
        refreshSelect(); // instant
        writeJSON(LIST_KEY, gridList); // background
      }
    }
  }

  nameInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      commitNameInput();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      hideNameInput();
    }
  });
  nameInput.addEventListener('blur', () => {
    if (nameMode) hideNameInput();
  });

  const helpBtn = document.getElementById('help-btn');
  if (helpBtn) {
    const helpPopover = document.createElement('div');
    helpPopover.className = 'help-popover';
    helpPopover.id = 'help-popover';
    helpPopover.hidden = true;
    helpPopover.innerHTML = '<p><strong>Edit:</strong> double-click (or double-tap) a cell.</p><p><strong>Resize:</strong> drag a border between cells, or a corner to resize both.</p><p><strong>Tips:</strong> use Reset sizes to restore layout. Export/import JSON to back up grids.</p>';
    helpBtn.parentElement.style.position = 'relative';
    helpBtn.parentElement.appendChild(helpPopover);
    helpBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      const isOpen = !helpPopover.hidden;
      helpPopover.hidden = isOpen;
    });
    document.addEventListener('click', () => {
      helpPopover.hidden = true;
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') helpPopover.hidden = true;
    });
  }

  newBtn.addEventListener('click', () => {
    showNameInput('new', `Grid ${gridList.length + 1}`);
  });

  renameBtn.addEventListener('click', () => {
    const entry = gridList.find(g => g.id === currentGridId);
    if (entry) showNameInput('rename', entry.name);
  });

  // ---- delete (click once to arm, click again within 3s to confirm) ----
  let deleteArmed = false;
  let deleteArmTimer = null;

  function updateDeleteButtonState() {
    deleteBtn.disabled = gridList.length <= 1;
    if (deleteBtn.disabled) {
      deleteBtn.style.background = '';
      deleteBtn.style.borderColor = '';
      deleteBtn.style.color = '';
    }
  }

  function disarmDelete() {
    deleteArmed = false;
    clearTimeout(deleteArmTimer);
    deleteBtn.textContent = 'Delete';
    deleteBtn.style.background = '';
    deleteBtn.style.borderColor = '';
    deleteBtn.style.color = '';
  }

  deleteBtn.addEventListener('click', async () => {
    if (gridList.length <= 1) return;

    if (!deleteArmed) {
      deleteArmed = true;
      deleteBtn.textContent = 'Confirm delete?';
      deleteBtn.style.background = '#dc2626';
      deleteBtn.style.borderColor = '#dc2626';
      deleteBtn.style.color = '#fff';
      clearTimeout(deleteArmTimer);
      deleteArmTimer = setTimeout(disarmDelete, 3000);
      return;
    }

    disarmDelete();
    const deletingId = currentGridId;
    gridList = gridList.filter(g => g.id !== deletingId);
    writeJSON(LIST_KEY, gridList); // background
    storage.delete(stateKey(deletingId), false).catch(err => {
      console.error('Failed to delete grid state:', err);
    }); // background

    const nextId = gridList[0].id;
    const state = await readJSON(stateKey(nextId), defaultState()); // the only necessary wait
    renderGrid(nextId, state);
    writeJSON(CURRENT_KEY, nextId); // background
  });

  // ---- transient status message (toast) ----
  let statusTimer = null;
  function ensureToast() {
    let toast = document.getElementById('app-toast');
    if (!toast) {
      toast = document.createElement('div');
      toast.id = 'app-toast';
      toast.className = 'toast';
      toast.setAttribute('role', 'status');
      toast.setAttribute('aria-live', 'polite');
      document.body.appendChild(toast);
    }
    return toast;
  }
  function showStatus(message, isError) {
    const toast = ensureToast();
    toast.textContent = message;
    toast.classList.remove('is-success', 'is-error', 'is-visible');
    toast.classList.add(isError ? 'is-error' : 'is-success');
    // force reflow so transition can restart
    void toast.offsetWidth;
    toast.classList.add('is-visible');
    clearTimeout(statusTimer);
    statusTimer = setTimeout(() => {
      toast.classList.remove('is-visible');
    }, 2800);
  }

  // ---- export current grid to a downloadable .json file ----
  document.getElementById('export-grid').addEventListener('click', () => {
    const entry = gridList.find(g => g.id === currentGridId);
    const name = entry ? entry.name : 'grid';
    const payload = {
      type: 'resizable-grid-export',
      version: 1,
      name,
      rows: ROWS,
      cols: COLS,
      colFr,
      rowFr,
      cellText
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const safeName = name.replace(/[^a-z0-9\-_ ]/gi, '').trim().replace(/\s+/g, '-') || 'grid';
    const a = document.createElement('a');
    a.href = url;
    a.download = `${safeName}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    showStatus(`Exported "${name}".`, false);
  });

  // ---- import a grid from a previously exported .json file, as a new grid ----
  const importInput = document.getElementById('import-file-input');

  document.getElementById('import-grid').addEventListener('click', () => {
    importInput.value = ''; // reset so re-importing the same file still fires change
    importInput.click();
  });

  importInput.addEventListener('change', async () => {
    const file = importInput.files && importInput.files[0];
    if (!file) return;

    try {
      const text = await file.text();
      const data = JSON.parse(text);

      const colFrIn = (Array.isArray(data.colFr) && data.colFr.length === COLS)
        ? data.colFr.map(Number)
        : Array(COLS).fill(1);
      const rowFrIn = (Array.isArray(data.rowFr) && data.rowFr.length === ROWS)
        ? data.rowFr.map(Number)
        : Array(ROWS).fill(1);

      const rawCellText = (data.cellText && typeof data.cellText === 'object') ? data.cellText : {};
      const cleanCellText = {};
      for (let r = 0; r < ROWS; r++) {
        for (let c = 0; c < COLS; c++) {
          const key = `${r}-${c}`;
          if (typeof rawCellText[key] === 'string') cleanCellText[key] = rawCellText[key];
        }
      }

      let importedName = (typeof data.name === 'string' && data.name.trim())
        ? data.name.trim()
        : file.name.replace(/\.json$/i, '');
      if (gridList.some(g => g.name === importedName)) importedName = `${importedName} (imported)`;

      const outgoingId = currentGridId;
      clearTimeout(saveTimer);
      if (outgoingId) writeJSON(stateKey(outgoingId), { colFr, rowFr, cellText }); // background

      const id = newId();
      const state = { colFr: colFrIn, rowFr: rowFrIn, cellText: cleanCellText };
      gridList.push({ id, name: importedName });
      renderGrid(id, state); // instant — no read needed, we already know the imported state

      writeJSON(LIST_KEY, gridList); // background
      writeJSON(stateKey(id), state); // background
      writeJSON(CURRENT_KEY, id); // background

      showStatus(`Imported "${importedName}".`, false);
    } catch (err) {
      console.error('Failed to import grid:', err);
      showStatus('Could not import that file — it doesn\u2019t look like a valid grid export.', true);
    }
  });

  // ---------- init ----------

  async function waitForStorage(timeoutMs = 1000, intervalMs = 50) {
    const start = Date.now();
    while (!isRealStorageAvailable() && Date.now() - start < timeoutMs) {
      await new Promise(resolve => setTimeout(resolve, intervalMs));
    }
    return isRealStorageAvailable();
  }

  async function main() {
    // give the artifact host a brief window to attach window.storage before we
    // commit to reading/writing (falls back gracefully either way).
    await waitForStorage();

    gridList = await readJSON(LIST_KEY, []);

    let resolvedId, resolvedState;

    if (gridList.length === 0) {
      // migrate state from the earlier single-grid version, if present
      const legacy = await readJSON(LEGACY_STATE_KEY, null);
      resolvedId = newId();
      resolvedState = legacy || defaultState();
      gridList.push({ id: resolvedId, name: 'Grid 1' });
      writeJSON(LIST_KEY, gridList); // background
      writeJSON(stateKey(resolvedId), resolvedState); // background
    } else {
      const lastId = await readJSON(CURRENT_KEY, null);
      resolvedId = (lastId && gridList.some(g => g.id === lastId)) ? lastId : gridList[0].id;
      resolvedState = await readJSON(stateKey(resolvedId), defaultState());
    }

    renderGrid(resolvedId, resolvedState);

    if (!isRealStorageAvailable() && !isLocalStorageAvailable()) {
      const note = document.createElement('p');
      note.className = 'hint';
      note.style.color = '#b45309';
      note.textContent = 'Persistent storage isn\u2019t available here — changes won\u2019t be saved after this page closes.';
      document.querySelector('header .titles').appendChild(note);
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', main);
  } else {
    main();
  }
})();
