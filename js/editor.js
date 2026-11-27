import { PIECE_TYPES } from './engine.js';
import {
  newDraft, resizeDraft, setMoveLimit, placeStart, placeEnemy, eraseAt,
  helperCounts, setHelperCount, validateDraft, draftToLevel, levelKey,
  MIN_SIZE, MAX_SIZE, MIN_MOVES, MAX_MOVES,
} from './editorLogic.js';
import { GLYPH, COLORS, cellSizeFor, drawSquares, drawPieceAt } from './draw.js';

const STORAGE_KEY = 'chuzzle.draft';

function load() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    const d = saved && saved.draft;
    const sane =
      d &&
      Number.isInteger(d.width) && Number.isInteger(d.height) && typeof d.moveLimit === 'number' &&
      Array.isArray(d.enemies) && Array.isArray(d.tray) &&
      d.tray.every((t) => PIECE_TYPES.includes(t)) &&
      d.enemies.every((e) => PIECE_TYPES.includes(e.type)) &&
      (d.player === null || (d.player && PIECE_TYPES.includes(d.player.type)));
    if (sane) return { draft: d, provenKey: saved.provenKey || null };
  } catch {
    // Fall through to a fresh draft.
  }
  return { draft: newDraft(), provenKey: null };
}

// Sets up the editor inside `root`. onTest(level) starts a test play of the draft.
export function createEditor({ root, onTest, onExit }) {
  const canvas = root.querySelector('#ed-board');
  const ctx = canvas.getContext('2d');
  const el = {
    width: root.querySelector('#ed-width'),
    height: root.querySelector('#ed-height'),
    moves: root.querySelector('#ed-moves'),
    palette: root.querySelector('#ed-palette'),
    tray: root.querySelector('#ed-tray'),
    status: root.querySelector('#ed-status'),
    test: root.querySelector('#ed-test'),
    fresh: root.querySelector('#ed-new'),
    back: root.querySelector('#ed-back'),
  };

  let { draft, provenKey } = load();
  let tool = { kind: 'enemy', type: 'pawn' };
  let note = '';
  let cell = cellSizeFor(draft.width, draft.height);

  function save() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ draft, provenKey }));
    } catch {
      // Storage can be unavailable; the draft just won't persist.
    }
  }

  const isProven = () => validateDraft(draft).length === 0 && provenKey === levelKey(draftToLevel(draft));

  function changed(message = '') {
    note = message;
    save();
    render();
  }

  function buildPalette() {
    el.palette.replaceChildren();
    const groups = [
      ['Your start piece', 'start', COLORS.player],
      ['Enemy pieces', 'enemy', COLORS.enemy],
    ];
    for (const [label, kind, color] of groups) {
      const row = document.createElement('div');
      row.className = 'ed-row';
      const text = document.createElement('span');
      text.textContent = label;
      row.appendChild(text);
      for (const type of PIECE_TYPES) {
        const button = document.createElement('button');
        button.className = 'tool';
        button.dataset.kind = kind;
        button.dataset.type = type;
        button.title = `${label}: ${type}`;
        button.textContent = GLYPH[type];
        button.style.color = color;
        button.addEventListener('click', () => {
          tool = { kind, type };
          note = '';
          render();
        });
        row.appendChild(button);
      }
      el.palette.appendChild(row);
    }
    const eraser = document.createElement('div');
    eraser.className = 'ed-row';
    const button = document.createElement('button');
    button.className = 'tool eraser';
    button.dataset.kind = 'erase';
    button.textContent = 'Eraser';
    button.addEventListener('click', () => {
      tool = { kind: 'erase', type: null };
      note = '';
      render();
    });
    eraser.appendChild(button);
    el.palette.appendChild(eraser);
  }

  function buildTray() {
    el.tray.replaceChildren();
    const title = document.createElement('div');
    title.textContent = 'Helpers in the tray (how many of each):';
    el.tray.appendChild(title);
    const row = document.createElement('div');
    row.className = 'ed-row';
    for (const type of PIECE_TYPES) {
      const box = document.createElement('div');
      box.className = 'counter';
      const glyph = document.createElement('span');
      glyph.textContent = GLYPH[type];
      glyph.style.color = COLORS.helper;
      glyph.className = 'counter-glyph';
      const minus = document.createElement('button');
      minus.textContent = '−';
      minus.title = `Fewer ${type}s`;
      const count = document.createElement('span');
      count.className = 'counter-count';
      count.dataset.type = type;
      const plus = document.createElement('button');
      plus.textContent = '+';
      plus.title = `More ${type}s`;
      minus.addEventListener('click', () => {
        setHelperCount(draft, type, helperCounts(draft)[type] - 1);
        changed();
      });
      plus.addEventListener('click', () => {
        setHelperCount(draft, type, helperCounts(draft)[type] + 1);
        changed();
      });
      box.append(glyph, minus, count, plus);
      row.appendChild(box);
    }
    el.tray.appendChild(row);
  }

  function render() {
    cell = cellSizeFor(draft.width, draft.height);
    canvas.width = draft.width * cell;
    canvas.height = draft.height * cell;
    drawSquares(ctx, draft.width, draft.height, cell);
    for (const enemy of draft.enemies) drawPieceAt(ctx, cell, enemy.type, enemy.x, enemy.y, COLORS.enemy);
    if (draft.player) drawPieceAt(ctx, cell, draft.player.type, draft.player.x, draft.player.y, COLORS.player);

    el.width.value = draft.width;
    el.height.value = draft.height;
    el.moves.value = draft.moveLimit;

    for (const button of el.palette.querySelectorAll('.tool')) {
      const active = button.dataset.kind === tool.kind && (button.dataset.type || null) === tool.type;
      button.classList.toggle('active', active);
    }
    const counts = helperCounts(draft);
    for (const count of el.tray.querySelectorAll('.counter-count')) count.textContent = String(counts[count.dataset.type]);

    const problems = validateDraft(draft);
    el.test.disabled = problems.length > 0;
    if (note) {
      el.status.textContent = note;
      el.status.className = 'bad';
    } else if (problems.length) {
      el.status.textContent = problems.join(' ');
      el.status.className = 'bad';
    } else if (isProven()) {
      el.status.textContent = '✓ Proven: you beat this level in test play. Changing anything removes the proof.';
      el.status.className = 'good';
    } else {
      el.status.textContent = 'Not proven yet. Press Test play and beat your own level to prove it can be won.';
      el.status.className = '';
    }
  }

  canvas.addEventListener('pointerdown', (event) => {
    const rect = canvas.getBoundingClientRect();
    const x = Math.floor(((event.clientX - rect.left) / rect.width) * draft.width);
    const y = Math.floor(((event.clientY - rect.top) / rect.height) * draft.height);
    if (x < 0 || y < 0 || x >= draft.width || y >= draft.height) return;
    event.preventDefault();
    let result;
    if (tool.kind === 'start') result = placeStart(draft, tool.type, x, y);
    else if (tool.kind === 'enemy') result = placeEnemy(draft, tool.type, x, y);
    else result = eraseAt(draft, x, y);
    changed(result.ok ? '' : result.message);
  });

  function readNumber(input, fallback) {
    const value = Number(input.value);
    return Number.isFinite(value) ? value : fallback;
  }

  function onSizeInput() {
    resizeDraft(draft, readNumber(el.width, draft.width), readNumber(el.height, draft.height));
    changed();
  }
  el.width.addEventListener('change', onSizeInput);
  el.height.addEventListener('change', onSizeInput);
  el.moves.addEventListener('change', () => {
    setMoveLimit(draft, readNumber(el.moves, draft.moveLimit));
    changed();
  });

  el.test.addEventListener('click', () => {
    if (validateDraft(draft).length) return;
    onTest(draftToLevel(draft));
  });
  el.fresh.addEventListener('click', () => {
    if (!window.confirm('Start a new level? Your current draft will be replaced.')) return;
    draft = newDraft();
    provenKey = null;
    changed();
  });
  el.back.addEventListener('click', () => onExit());

  el.width.min = el.height.min = String(MIN_SIZE);
  el.width.max = el.height.max = String(MAX_SIZE);
  el.moves.min = String(MIN_MOVES);
  el.moves.max = String(MAX_MOVES);

  buildPalette();
  buildTray();
  render();

  return {
    show() {
      note = '';
      render();
    },
    // Called when the author beats the draft in test play.
    markProven(level) {
      if (levelKey(level) === levelKey(draftToLevel(draft))) {
        provenKey = levelKey(level);
        save();
      }
    },
    isProven,
  };
}
