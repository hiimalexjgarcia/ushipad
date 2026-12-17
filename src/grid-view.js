// Builds and updates the grid DOM. Reads app state by reference; reports
// user edits back through callbacks so persistence stays in the app layer.

import { ROWS, COLS, MIN_PX, GAP_PX, CELL_HEADERS, SHAPES, FOCUS_KEY } from './config.js';
import { cellKey } from './utils.js';

export function createGridView({ gridEl, state, onFocusInput, onCellEditEnd, onSizesChanged }) {
  let dragging = false;

  function applyTemplate() {
    gridEl.style.gridTemplateColumns = state.colFr.map(f => f + 'fr').join(` ${GAP_PX}px `);
    gridEl.style.gridTemplateRows = state.rowFr.map(f => f + 'fr').join(` ${GAP_PX}px `);
  }

  function addHoverCursor(el, cursorValue) {
    el.addEventListener('pointerenter', () => { document.body.style.cursor = cursorValue; });
    el.addEventListener('pointerleave', () => {
      if (!dragging) document.body.style.cursor = '';
    });
  }

  function createCell(row, col) {
    const cell = document.createElement('div');
    cell.className = 'cell';
    cell.dataset.row = row;
    cell.dataset.col = col;
    cell.style.gridColumn = String(2 * col + 1);
    cell.style.gridRow = String(2 * row + 1);

    const header = document.createElement('div');
    header.className = 'cell-header';
    const label = CELL_HEADERS[row * COLS + col];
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
    const key = cellKey(row, col);
    body.textContent = state.cellText[key] || '';
    cell.appendChild(body);

    function enterEditMode() {
      if (body.contentEditable === 'true') return;
      body.contentEditable = 'true';
      body.focus();
      document.execCommand('selectAll', false, null);
    }

    cell.addEventListener('dblclick', enterEditMode);

    // Some mobile browsers don't reliably synthesize dblclick on contentEditable.
    let lastTapTime = 0;
    cell.addEventListener('touchend', () => {
      const now = Date.now();
      if (now - lastTapTime < 350) enterEditMode();
      lastTapTime = now;
    });

    body.addEventListener('input', () => {
      if (key === FOCUS_KEY) onFocusInput(body.innerText);
    });

    body.addEventListener('blur', () => {
      body.contentEditable = 'false';
      window.getSelection().removeAllRanges();
      state.cellText[key] = body.innerText;
      onCellEditEnd();
    });

    return cell;
  }

  function createColHandle(col) {
    const handle = document.createElement('div');
    handle.className = 'col-handle';
    handle.style.gridColumn = String(2 * col + 2);
    handle.style.gridRow = '1 / -1';
    handle.addEventListener('pointerdown', (e) => {
      document.body.style.cursor = 'col-resize';
      startColResize(e, col, handle);
    });
    addHoverCursor(handle, 'col-resize');
    return handle;
  }

  function createRowHandle(row) {
    const handle = document.createElement('div');
    handle.className = 'row-handle';
    handle.style.gridRow = String(2 * row + 2);
    handle.style.gridColumn = '1 / -1';
    handle.addEventListener('pointerdown', (e) => {
      document.body.style.cursor = 'row-resize';
      startRowResize(e, row, handle);
    });
    addHoverCursor(handle, 'row-resize');
    return handle;
  }

  function createCornerHandle(row, col) {
    const handle = document.createElement('div');
    handle.className = 'corner-handle';
    handle.style.gridColumn = String(2 * col + 2);
    handle.style.gridRow = String(2 * row + 2);
    handle.addEventListener('pointerdown', (e) => {
      document.body.style.cursor = 'nwse-resize';
      startColResize(e, col, handle);
      startRowResize(e, row, handle);
    });
    addHoverCursor(handle, 'nwse-resize');
    return handle;
  }

  function buildGrid() {
    gridEl.innerHTML = '';
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) gridEl.appendChild(createCell(r, c));
    }
    for (let c = 0; c < COLS - 1; c++) gridEl.appendChild(createColHandle(c));
    for (let r = 0; r < ROWS - 1; r++) gridEl.appendChild(createRowHandle(r));
    for (let r = 0; r < ROWS - 1; r++) {
      for (let c = 0; c < COLS - 1; c++) gridEl.appendChild(createCornerHandle(r, c));
    }
  }

  // Pointer Events drive mouse, touch and pen through one code path.
  function capturePointer(handle, e) {
    if (handle.setPointerCapture) {
      try { handle.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
    }
  }

  function bindDragListeners(handle, onMove, onEnd) {
    handle.addEventListener('pointermove', onMove);
    handle.addEventListener('pointerup', onEnd);
    handle.addEventListener('pointercancel', onEnd);
  }

  function unbindDragListeners(handle, onMove, onEnd) {
    handle.removeEventListener('pointermove', onMove);
    handle.removeEventListener('pointerup', onEnd);
    handle.removeEventListener('pointercancel', onEnd);
  }

  function startColResize(e, colIndex, handle) {
    e.preventDefault();
    handle.classList.add('active');
    dragging = true;
    capturePointer(handle, e);

    const containerWidthPx = gridEl.clientWidth - GAP_PX * (COLS - 1);
    const sumFr = state.colFr.reduce((a, b) => a + b, 0);
    const pxPerFr = containerWidthPx / sumFr;

    const startX = e.clientX;
    const startFrA = state.colFr[colIndex];
    const startFrB = state.colFr[colIndex + 1];
    const startWidthAPx = startFrA * pxPerFr;
    const startWidthBPx = startFrB * pxPerFr;

    function onMove(ev) {
      let delta = ev.clientX - startX;
      delta = Math.max(delta, MIN_PX - startWidthAPx);
      delta = Math.min(delta, startWidthBPx - MIN_PX);
      const dFr = delta / pxPerFr;
      state.colFr[colIndex] = startFrA + dFr;
      state.colFr[colIndex + 1] = startFrB - dFr;
      applyTemplate();
    }

    function onEnd() {
      handle.classList.remove('active');
      unbindDragListeners(handle, onMove, onEnd);
      dragging = false;
      document.body.style.cursor = '';
      onSizesChanged();
    }

    bindDragListeners(handle, onMove, onEnd);
  }

  function startRowResize(e, rowIndex, handle) {
    e.preventDefault();
    handle.classList.add('active');
    dragging = true;
    capturePointer(handle, e);

    const containerHeightPx = gridEl.clientHeight - GAP_PX * (ROWS - 1);
    const sumFr = state.rowFr.reduce((a, b) => a + b, 0);
    const pxPerFr = containerHeightPx / sumFr;

    const startY = e.clientY;
    const startFrA = state.rowFr[rowIndex];
    const startFrB = state.rowFr[rowIndex + 1];
    const startHeightAPx = startFrA * pxPerFr;
    const startHeightBPx = startFrB * pxPerFr;

    function onMove(ev) {
      let delta = ev.clientY - startY;
      delta = Math.max(delta, MIN_PX - startHeightAPx);
      delta = Math.min(delta, startHeightBPx - MIN_PX);
      const dFr = delta / pxPerFr;
      state.rowFr[rowIndex] = startFrA + dFr;
      state.rowFr[rowIndex + 1] = startFrB - dFr;
      applyTemplate();
    }

    function onEnd() {
      handle.classList.remove('active');
      unbindDragListeners(handle, onMove, onEnd);
      dragging = false;
      document.body.style.cursor = '';
      onSizesChanged();
    }

    bindDragListeners(handle, onMove, onEnd);
  }

  function resetSizes() {
    state.colFr = Array(COLS).fill(1);
    state.rowFr = Array(ROWS).fill(1);
    applyTemplate();
  }

  return { buildGrid, applyTemplate, resetSizes };
}
