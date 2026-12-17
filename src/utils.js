import { ROWS, COLS, FOCUS_NAME_MAX } from './config.js';

export function defaultState() {
  return { colFr: Array(COLS).fill(1), rowFr: Array(ROWS).fill(1), cellText: {} };
}

export function newId() {
  if (window.crypto && window.crypto.randomUUID) return window.crypto.randomUUID();
  return 'g-' + Date.now() + '-' + Math.random().toString(36).slice(2, 8);
}

export function cellKey(row, col) {
  return `${row}-${col}`;
}

export function oneLine(text) {
  return (text || '').replace(/\s+/g, ' ').trim();
}

// Excerpt used for the grid name when FOCUS content is long.
export function focusNameFromText(text) {
  const line = oneLine(text);
  if (!line) return '';
  return line.length > FOCUS_NAME_MAX
    ? line.slice(0, FOCUS_NAME_MAX - 1).trimEnd() + '…'
    : line;
}
