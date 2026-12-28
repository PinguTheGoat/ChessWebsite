/* Square names to board coordinates. File and rank both run 0 to 7 from a1. */
export const FILES = 'abcdefgh';
export const toXY = (sq) => [FILES.indexOf(sq[0]), Number(sq[1]) - 1];
export const toSquare = (x, y) => (x < 0 || x > 7 || y < 0 || y > 7 ? null : FILES[x] + (y + 1));
export const ALL_SQUARES = Array.from({ length: 64 }, (_, i) => toSquare(i % 8, Math.floor(i / 8)));

export function parseFen(fen) {
  const out = new Map();
  fen.split(' ')[0].split('/').forEach((row, r) => {
    let x = 0;
    for (const ch of row) {
      if (/\d/.test(ch)) { x += Number(ch); continue; }
      out.set(toSquare(x, 7 - r), { type: ch.toLowerCase(), color: ch === ch.toLowerCase() ? 'b' : 'w' });
      x += 1;
    }
  });
  return out;
}

/* Extra piece changes a move causes, beyond from -> to. */
export function sideEffects(move) {
  const rank = move.from[1];
  if (move.flags.includes('k')) return { rook: [`h${rank}`, `f${rank}`] };
  if (move.flags.includes('q')) return { rook: [`a${rank}`, `d${rank}`] };
  if (move.flags.includes('e')) return { taken: move.to[0] + rank };
  return { taken: move.captured ? move.to : null };
}

export const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
