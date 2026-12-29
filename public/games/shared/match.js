/* One chess game: rules, history and result. Shared by both modes. */
const VALUES = { p: 1, n: 3, b: 3, r: 5, q: 9 };
const ORDER = ['q', 'r', 'b', 'n', 'p'];

export class Match {
  constructor(Chess, fen) {
    this.game = fen ? new Chess(fen) : new Chess();
    this.moves = [];
    this.fens = [this.game.fen()];
  }

  get turn() { return this.game.turn(); }
  get fen() { return this.game.fen(); }
  get(square) { return this.game.get(square); }

  legal(square) {
    return this.game.moves(square ? { square, verbose: true } : { verbose: true });
  }

  targets(square) {
    return [...new Set(this.legal(square).map((m) => m.to))];
  }

  needsPromotion(from, to) {
    return this.legal(from).some((m) => m.to === to && m.promotion);
  }

  move(from, to, promotion = 'q') {
    return this.#record(this.game.move({ from, to, promotion }));
  }

  playSan(san) {
    return this.#record(this.game.move(san));
  }

  #record(move) {
    if (!move) return null;
    this.moves.push(move);
    this.fens.push(this.game.fen());
    return move;
  }

  undo(count = 1) {
    for (let i = 0; i < count && this.moves.length; i++) {
      this.game.undo();
      this.moves.pop();
      this.fens.pop();
    }
  }

  inCheck() { return this.game.in_check(); }

  kingSquare(color = this.turn) {
    const rows = this.game.board();
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const p = rows[r][c];
        if (p && p.type === 'k' && p.color === color) return 'abcdefgh'[c] + (8 - r);
      }
    }
    return null;
  }

  /* null while the game is still going */
  result() {
    const g = this.game;
    if (g.in_checkmate()) return { winner: g.turn() === 'w' ? 'b' : 'w', reason: 'checkmate' };
    if (g.in_stalemate()) return { winner: null, reason: 'stalemate' };
    if (g.insufficient_material()) return { winner: null, reason: 'material' };
    if (g.in_threefold_repetition()) return { winner: null, reason: 'repetition' };
    if (g.in_draw()) return { winner: null, reason: 'fifty' };
    return null;
  }

  /* A lone king cannot win on time. */
  timeout(color) {
    const other = color === 'w' ? 'b' : 'w';
    const canWin = this.game.board().flat().some((p) => p && p.color === other && p.type !== 'k');
    return { winner: canWin ? other : null, reason: 'timeout' };
  }

  /* Pieces each side has taken, strongest first. */
  captured() {
    const out = { w: [], b: [] };
    this.moves.forEach((m) => { if (m.captured) out[m.color].push(m.captured); });
    const sort = (list) => list.sort((a, b) => ORDER.indexOf(a) - ORDER.indexOf(b));
    return { w: sort(out.w), b: sort(out.b) };
  }

  /* Positive when White has more on the board. */
  material() {
    return this.game.board().flat().reduce((sum, p) => {
      if (!p || p.type === 'k') return sum;
      return sum + (p.color === 'w' ? VALUES[p.type] : -VALUES[p.type]);
    }, 0);
  }
}
