// App-wide constants. No DOM or side effects here.

export const APP_NAME = 'ushipad';
export const ROWS = 3;
export const COLS = 3;
export const MIN_PX = 40;
export const FOCUS_NAME_MAX = 40;

// Region headers, in reading order: top-left to bottom-right.
export const CELL_HEADERS = [
  'FACTS',    'MERITS',   'PEOPLE',
  'THOUGHTS', 'FOCUS',    'ACTIONS',
  'FEELINGS', 'NEEDS',    'TOPICS'
];

// USHIN shapes for each region, drawn in a 16x16 viewBox. FOCUS has no shape.
// MERITS was provided in a ~180x180 space; the transform scales it into the icon box.
export const SHAPES = {
  FACTS:    '<path d="M 2,2 14,2 14,14 2,14 Z"/>',
  THOUGHTS: '<circle cx="8" cy="8" r="6.25"/>',
  FEELINGS: '<path d="M 8,4 A 2 2 0 0 1 14 8 L 8,14 L 2,8 A 2 2 0 0 1 8 4"/>',
  NEEDS:    '<path d="M 8,2 L 14,14 L 2,14 Z"/>',
  TOPICS:   '<path d="M 2,2.5 L 14,2.5 L 11,14 L 5,14 Z"/>',
  ACTIONS:  '<path d="M 2,3 H 8 V 1 L 14,8 L 8,15 V 13 H 2 Z"/>',
  PEOPLE:   '<path d="M 2,3 Q 5,1 8,3 T 14,3 L 14,13 Q 11,15 8,13 T 2,13 Z"/>',
  MERITS:   '<path transform="translate(-6.778 -0.556) scale(0.07778)" d="M 190,20 L 215,65 L 260,40 L 235,85 L 280,110 L 235,135 L 260,180 L 215,155 L 190,200 L 165,155 L 120,180 L 145,135 L 100,110 L 145,85 L 120,40 L 165,65 Z"/>'
};

// The centre cell names both the window title and the grid.
export const FOCUS_INDEX = CELL_HEADERS.indexOf('FOCUS');
export const FOCUS_KEY = `${Math.floor(FOCUS_INDEX / COLS)}-${FOCUS_INDEX % COLS}`;

// Wider drag targets on touch devices, where a finger is less precise than a mouse.
export const GAP_PX = (window.matchMedia && window.matchMedia('(pointer: coarse)').matches) ? 16 : 10;

export const STORAGE_KEYS = {
  LIST: 'grid-list',
  CURRENT: 'grid-current',
  LEGACY_STATE: 'grid-state', // used by the earlier single-grid version
  stateKey: (id) => `grid-state:${id}`
};
