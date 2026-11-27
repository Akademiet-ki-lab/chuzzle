// Level editor rules. Pure logic, no DOM. A "draft" is a level being edited.
import { PIECE_TYPES } from './engine.js';

export const MIN_SIZE = 3;
export const MAX_SIZE = 10;
export const MIN_MOVES = 1;
export const MAX_MOVES = 30;
export const MAX_PER_HELPER = 99;

export function newDraft() {
  return {
    width: 5,
    height: 5,
    moveLimit: 3,
    player: { type: 'knight', x: 0, y: 4 },
    enemies: [{ type: 'king', x: 4, y: 0 }],
    tray: ['rook'],
  };
}

const clamp = (value, min, max) => Math.min(max, Math.max(min, Math.round(Number(value)) || min));

export function resizeDraft(draft, width, height) {
  draft.width = clamp(width, MIN_SIZE, MAX_SIZE);
  draft.height = clamp(height, MIN_SIZE, MAX_SIZE);
  const inside = (p) => p.x < draft.width && p.y < draft.height;
  draft.enemies = draft.enemies.filter(inside);
  if (draft.player && !inside(draft.player)) draft.player = null;
}

export function setMoveLimit(draft, value) {
  draft.moveLimit = clamp(value, MIN_MOVES, MAX_MOVES);
}

function inBounds(draft, x, y) {
  return Number.isInteger(x) && Number.isInteger(y) && x >= 0 && y >= 0 && x < draft.width && y < draft.height;
}

const enemyIndexAt = (draft, x, y) => draft.enemies.findIndex((e) => e.x === x && e.y === y);
const isStartAt = (draft, x, y) => !!draft.player && draft.player.x === x && draft.player.y === y;

export function placeStart(draft, type, x, y) {
  if (!inBounds(draft, x, y)) return { ok: false, message: 'That cell is off the board.' };
  if (enemyIndexAt(draft, x, y) !== -1) return { ok: false, message: 'An enemy is there. Erase it first.' };
  draft.player = { type, x, y };
  return { ok: true };
}

export function placeEnemy(draft, type, x, y) {
  if (!inBounds(draft, x, y)) return { ok: false, message: 'That cell is off the board.' };
  if (isStartAt(draft, x, y)) return { ok: false, message: 'That is the start cell. Erase it first.' };
  const existing = enemyIndexAt(draft, x, y);
  if (existing !== -1) draft.enemies.splice(existing, 1);
  if (type === 'king') draft.enemies = draft.enemies.filter((e) => e.type !== 'king');
  draft.enemies.push({ type, x, y });
  return { ok: true };
}

export function eraseAt(draft, x, y) {
  if (isStartAt(draft, x, y)) {
    draft.player = null;
    return { ok: true };
  }
  const index = enemyIndexAt(draft, x, y);
  if (index !== -1) {
    draft.enemies.splice(index, 1);
    return { ok: true };
  }
  return { ok: false, message: '' };
}

export function helperCounts(draft) {
  const counts = Object.fromEntries(PIECE_TYPES.map((t) => [t, 0]));
  for (const type of draft.tray) counts[type] += 1;
  return counts;
}

export function setHelperCount(draft, type, count) {
  const counts = helperCounts(draft);
  counts[type] = Math.max(0, Math.min(MAX_PER_HELPER, Math.round(Number(count)) || 0));
  draft.tray = PIECE_TYPES.flatMap((t) => Array(counts[t]).fill(t));
}

export function validateDraft(draft) {
  const problems = [];
  if (!draft.player) problems.push('Place a start piece for yourself.');
  const kings = draft.enemies.filter((e) => e.type === 'king').length;
  if (kings !== 1) problems.push('Place exactly one enemy king.');
  if (draft.moveLimit < MIN_MOVES || draft.moveLimit > MAX_MOVES) problems.push(`Moves must be ${MIN_MOVES} to ${MAX_MOVES}.`);
  if (draft.width < MIN_SIZE || draft.width > MAX_SIZE || draft.height < MIN_SIZE || draft.height > MAX_SIZE) {
    problems.push(`The board must be ${MIN_SIZE}x${MIN_SIZE} to ${MAX_SIZE}x${MAX_SIZE}.`);
  }
  return problems;
}

export function draftToLevel(draft, name = 'Your level') {
  return {
    name,
    width: draft.width,
    height: draft.height,
    moveLimit: draft.moveLimit,
    player: { ...draft.player },
    enemies: draft.enemies.map((e) => ({ ...e })),
    tray: [...draft.tray],
  };
}

// A stable fingerprint of a level's content. Equal keys mean the same puzzle.
export function levelKey(level) {
  const byPosition = (a, b) => a.y - b.y || a.x - b.x || a.type.localeCompare(b.type);
  return JSON.stringify({
    w: level.width,
    h: level.height,
    m: level.moveLimit,
    p: [level.player.type, level.player.x, level.player.y],
    e: [...level.enemies].sort(byPosition).map((e) => [e.type, e.x, e.y]),
    t: [...level.tray].sort(),
  });
}
