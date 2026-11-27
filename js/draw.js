// Drawing helpers shared by the game and the level editor.
export const GLYPH = { king: '♚', queen: '♛', rook: '♜', bishop: '♝', knight: '♞', pawn: '♟\uFE0E' };
export const COLORS = { player: '#6fb7ff', enemy: '#ff7b7b', helper: '#7bd88f' };

// Boards up to 7x7 use 80px cells; bigger boards shrink so they stay about 560px wide.
export function cellSizeFor(width, height) {
  return Math.max(40, Math.min(80, Math.floor(560 / Math.max(width, height))));
}

export function drawSquares(ctx, width, height, cell) {
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      ctx.fillStyle = (x + y) % 2 === 0 ? '#e8d9b5' : '#a67c52';
      ctx.fillRect(x * cell, y * cell, cell, cell);
    }
  }
}

export function drawPieceAt(ctx, cell, type, x, y, color, alpha = 1) {
  const cx = x * cell + cell / 2;
  const cy = y * cell + cell / 2;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.font = `${cell * 0.75}px serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 4;
  ctx.strokeStyle = '#111';
  ctx.strokeText(GLYPH[type], cx, cy + 4);
  ctx.fillStyle = color;
  ctx.fillText(GLYPH[type], cx, cy + 4);
  ctx.restore();
}
