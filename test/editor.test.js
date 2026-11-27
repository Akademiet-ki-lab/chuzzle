import test from 'node:test';
import assert from 'node:assert/strict';
import {
  newDraft, resizeDraft, setMoveLimit, placeStart, placeEnemy, eraseAt,
  helperCounts, setHelperCount, validateDraft, draftToLevel, levelKey,
  MIN_SIZE, MAX_SIZE, MAX_MOVES, MAX_PER_HELPER,
} from '../js/editorLogic.js';
import { buildState, legalMoves, simulateRoute } from '../js/engine.js';

test('a new draft is valid and playable', () => {
  const draft = newDraft();
  assert.deepEqual(validateDraft(draft), []);
  const state = buildState(draftToLevel(draft));
  assert.ok(legalMoves(state).length > 0);
});

test('resize is clamped to 3..10 and drops pieces that fall off the board', () => {
  const draft = newDraft();
  resizeDraft(draft, 1, 99);
  assert.equal(draft.width, MIN_SIZE);
  assert.equal(draft.height, MAX_SIZE);
  assert.deepEqual(draft.player, { type: 'knight', x: 0, y: 4 }, 'start at x=0,y=4 is still inside 3x10');
  assert.equal(draft.enemies.length, 0, 'the king at x=4 is outside a 3-wide board');
});

test('resizing smaller removes enemies and the start piece outside the board', () => {
  const draft = newDraft();
  resizeDraft(draft, 4, 4);
  assert.equal(draft.player, null);
  assert.equal(draft.enemies.length, 0);
  assert.deepEqual(validateDraft(draft), ['Place a start piece for yourself.', 'Place exactly one enemy king.']);
});

test('resizing larger keeps everything', () => {
  const draft = newDraft();
  resizeDraft(draft, 8, 8);
  assert.deepEqual(draft.player, { type: 'knight', x: 0, y: 4 });
  assert.equal(draft.enemies.length, 1);
});

test('move limit is clamped', () => {
  const draft = newDraft();
  setMoveLimit(draft, 0);
  assert.equal(draft.moveLimit, 1);
  setMoveLimit(draft, 500);
  assert.equal(draft.moveLimit, MAX_MOVES);
  setMoveLimit(draft, 'abc');
  assert.equal(draft.moveLimit, 1);
  setMoveLimit(draft, 4.6);
  assert.equal(draft.moveLimit, 5);
});

test('placing the start piece moves it and can change its type', () => {
  const draft = newDraft();
  assert.ok(placeStart(draft, 'rook', 2, 2).ok);
  assert.deepEqual(draft.player, { type: 'rook', x: 2, y: 2 });
  assert.ok(placeStart(draft, 'bishop', 2, 2).ok);
  assert.equal(draft.player.type, 'bishop');
});

test('the start piece cannot be placed on an enemy, or off the board', () => {
  const draft = newDraft();
  const onKing = placeStart(draft, 'rook', 4, 0);
  assert.equal(onKing.ok, false);
  assert.deepEqual(draft.player, { type: 'knight', x: 0, y: 4 });
  assert.equal(placeStart(draft, 'rook', 5, 5).ok, false);
  assert.equal(placeStart(draft, 'rook', -1, 0).ok, false);
});

test('there is only ever one enemy king: placing another moves it', () => {
  const draft = newDraft();
  assert.ok(placeEnemy(draft, 'king', 2, 2).ok);
  assert.deepEqual(draft.enemies.filter((e) => e.type === 'king'), [{ type: 'king', x: 2, y: 2 }]);
});

test('enemies can be replaced by clicking them with another type, but not on the start cell', () => {
  const draft = newDraft();
  placeEnemy(draft, 'pawn', 1, 1);
  placeEnemy(draft, 'rook', 1, 1);
  assert.deepEqual(draft.enemies.filter((e) => e.x === 1 && e.y === 1), [{ type: 'rook', x: 1, y: 1 }]);
  const onStart = placeEnemy(draft, 'pawn', 0, 4);
  assert.equal(onStart.ok, false);
  assert.deepEqual(draft.player, { type: 'knight', x: 0, y: 4 });
});

test('replacing the king with another enemy leaves the level invalid', () => {
  const draft = newDraft();
  placeEnemy(draft, 'pawn', 4, 0);
  assert.deepEqual(validateDraft(draft), ['Place exactly one enemy king.']);
});

test('erase removes enemies and the start piece', () => {
  const draft = newDraft();
  assert.ok(eraseAt(draft, 4, 0).ok);
  assert.equal(draft.enemies.length, 0);
  assert.ok(eraseAt(draft, 0, 4).ok);
  assert.equal(draft.player, null);
  assert.equal(eraseAt(draft, 2, 2).ok, false);
});

test('helper counts: unlimited up to the cap, never negative, tray stays in a fixed order', () => {
  const draft = newDraft();
  setHelperCount(draft, 'knight', 3);
  setHelperCount(draft, 'bishop', 2);
  assert.deepEqual(helperCounts(draft), { king: 0, queen: 0, rook: 1, bishop: 2, knight: 3, pawn: 0 });
  assert.deepEqual(draft.tray, ['rook', 'bishop', 'bishop', 'knight', 'knight', 'knight']);
  setHelperCount(draft, 'rook', -4);
  assert.equal(helperCounts(draft).rook, 0);
  setHelperCount(draft, 'queen', 100000);
  assert.equal(helperCounts(draft).queen, MAX_PER_HELPER);
  setHelperCount(draft, 'queen', 'x');
  assert.equal(helperCounts(draft).queen, 0);
});

test('an empty tray is allowed', () => {
  const draft = newDraft();
  setHelperCount(draft, 'rook', 0);
  assert.deepEqual(draft.tray, []);
  assert.deepEqual(validateDraft(draft), []);
});

test('draftToLevel copies the draft so later edits do not leak into the level', () => {
  const draft = newDraft();
  const level = draftToLevel(draft, 'Mine');
  assert.equal(level.name, 'Mine');
  placeEnemy(draft, 'pawn', 1, 1);
  setHelperCount(draft, 'rook', 5);
  assert.equal(level.enemies.length, 1);
  assert.deepEqual(level.tray, ['rook']);
  assert.notEqual(level.player, draft.player);
});

test('levelKey ignores the order of enemies and tray, but notices any real change', () => {
  const a = newDraft();
  placeEnemy(a, 'pawn', 1, 1);
  placeEnemy(a, 'rook', 2, 2);
  setHelperCount(a, 'bishop', 1);
  const b = newDraft();
  placeEnemy(b, 'rook', 2, 2);
  placeEnemy(b, 'pawn', 1, 1);
  setHelperCount(b, 'bishop', 1);
  assert.equal(levelKey(draftToLevel(a)), levelKey(draftToLevel(b)));

  const changed = [
    (d) => setMoveLimit(d, 4),
    (d) => placeStart(d, 'bishop', 0, 4),
    (d) => placeEnemy(d, 'pawn', 3, 3),
    (d) => setHelperCount(d, 'rook', 2),
    (d) => resizeDraft(d, 6, 5),
  ];
  for (const change of changed) {
    const c = newDraft();
    placeEnemy(c, 'pawn', 1, 1);
    placeEnemy(c, 'rook', 2, 2);
    setHelperCount(c, 'bishop', 1);
    change(c);
    assert.notEqual(levelKey(draftToLevel(c)), levelKey(draftToLevel(a)));
  }
});

test('a draft built in the editor plays correctly in the engine', () => {
  const draft = newDraft();
  resizeDraft(draft, 5, 5);
  placeStart(draft, 'rook', 0, 4);
  eraseAt(draft, 4, 0);
  placeEnemy(draft, 'king', 0, 0);
  const level = draftToLevel(draft);
  const sim = simulateRoute(level, [], [{ x: 0, y: 0 }]);
  assert.equal(sim.finalState.status, 'won');
});
