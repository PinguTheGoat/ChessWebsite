/* Turns engine scores into something a person can read. */

/* White's winning chance, 0 to 100. Same curve Lichess publishes. */
export function winPercent(score) {
  if (!score) return 50;
  if (score.type === 'mate') return score.value > 0 ? 100 : 0;
  return 100 / (1 + Math.exp(-0.00368208 * score.value));
}

export function resultScore(result) {
  if (!result?.winner) return { type: 'cp', value: 0 };
  return { type: 'mate', value: result.winner === 'w' ? 1 : -1 };
}

/* scores has one more entry than moves: the position before each move, then the last. */
export function gradeMoves(moves, scores, bestMoves) {
  const win = scores.map(winPercent);
  return moves.map((move, ply) => {
    const sign = move.color === 'w' ? 1 : -1;
    const loss = Math.max(0, (win[ply] - win[ply + 1]) * sign);
    const isBest = bestMoves[ply] === move.from + move.to + (move.promotion ?? '');
    let grade = 'good';
    if (isBest) grade = 'best';
    else if (loss >= 15) grade = 'blunder';
    else if (loss >= 10) grade = 'mistake';
    else if (loss >= 5) grade = 'inaccuracy';
    return { ply, move, color: move.color, san: move.san, best: bestMoves[ply], loss: isBest ? 0 : loss, grade, before: win[ply], after: win[ply + 1] };
  });
}

export function accuracy(graded, color) {
  const own = graded.filter((g) => g.color === color);
  if (!own.length) return null;
  const each = own.map((g) => Math.min(100, Math.max(0, 103.1668 * Math.exp(-0.04354 * g.loss) - 3.1669)));
  return each.reduce((a, b) => a + b, 0) / each.length;
}

/* Up to three moments, in game order. side is 'w', 'b', or null for both players. */
export function pickHighlights(graded, side) {
  const own = graded.filter((g) => !side || g.color === side);
  const used = new Set();
  const top = (list, value, min) => {
    const pick = list.filter((g) => !used.has(g.ply)).sort((a, b) => value(b) - value(a))[0];
    if (!pick || value(pick) < min) return null;
    used.add(pick.ply);
    return pick;
  };

  const worst = top(own, (g) => g.loss, 5);
  /* A strong move is the engine's choice that punishes an error or forces matters. */
  const best = top(own.filter((g) => g.grade === 'best'), (g) => {
    const san = g.san;
    return (graded[g.ply - 1]?.loss ?? 0) + (san.includes('#') ? 40 : 0) + (san.includes('+') ? 4 : 0) + (g.move.captured ? 3 : 0) + (g.ply >= 8 ? 1 : 0);
  }, 1);
  const turning = top(graded, (g) => Math.abs(g.after - g.before), 8);

  return [
    best && { kind: 'best', ...best },
    worst && { kind: 'worst', ...worst },
    turning && { kind: 'turning', ...turning },
  ].filter(Boolean).sort((a, b) => a.ply - b.ply);
}
