/* Flat board. Same interface as Board3D, and the fallback when 3D is unavailable. */
import { ALL_SQUARES, parseFen, reducedMotion, sideEffects, toSquare, toXY } from './squares.js';

const IMG = '/games/chess-ai/img/chesspieces/wikipedia/';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

export class Board2D {
  constructor(host, { onPick, onDrop, canDrag }) {
    this.on = { onPick, onDrop, canDrag };
    this.orientation = 'w';
    this.pieces = new Map();
    this.el = document.createElement('div');
    this.el.className = 'board2d';
    this.squares = new Map(ALL_SQUARES.map((sq) => {
      const [x, y] = toXY(sq);
      const d = document.createElement('div');
      d.className = `sq ${(x + y) % 2 ? 'sq-light' : 'sq-dark'}`;
      this.el.append(d);
      return [sq, d];
    }));
    host.append(this.el);
    this.el.addEventListener('pointerdown', (e) => this.#down(e));
    this.#layout();
  }

  #place(el, sq) {
    const [x, y] = toXY(sq);
    const col = this.orientation === 'w' ? x : 7 - x;
    const row = this.orientation === 'w' ? 7 - y : y;
    el.style.transform = `translate(${col * 100}%, ${row * 100}%)`;
    return [col, row];
  }

  #layout() {
    this.el.style.setProperty('--slide', '0ms');
    this.squares.forEach((d, sq) => {
      const [col, row] = this.#place(d, sq);
      d.dataset.rank = col === 0 ? sq[1] : '';
      d.dataset.file = row === 7 ? sq[0] : '';
    });
    this.pieces.forEach((img, sq) => this.#place(img, sq));
  }

  #squareAt(e) {
    const r = this.el.getBoundingClientRect();
    const col = Math.floor(((e.clientX - r.left) / r.width) * 8);
    const row = Math.floor(((e.clientY - r.top) / r.height) * 8);
    return this.orientation === 'w' ? toSquare(col, 7 - row) : toSquare(7 - col, row);
  }

  #down(e) {
    if (e.button) return;
    const from = this.#squareAt(e);
    if (!from) return;
    const img = this.pieces.get(from);
    const draggable = this.on.canDrag(from);
    this.on.onPick(from);
    if (!img || !draggable) return;

    e.preventDefault();
    const box = this.el.getBoundingClientRect();
    const start = [e.clientX, e.clientY];
    let moved = false;
    const move = (ev) => {
      if (!moved && Math.hypot(ev.clientX - start[0], ev.clientY - start[1]) < 6) return;
      moved = true;
      img.classList.add('is-dragging');
      const size = box.width / 8;
      img.style.transform = `translate(${ev.clientX - box.left - size / 2}px, ${ev.clientY - box.top - size / 2}px)`;
    };
    const end = (ev) => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', end);
      window.removeEventListener('pointercancel', end);
      if (!moved) return;
      const to = ev.type === 'pointerup' ? this.#squareAt(ev) : null;
      this.#place(img, from);
      if (to && to !== from) this.on.onDrop(from, to);
      requestAnimationFrame(() => img.classList.remove('is-dragging'));
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', end);
    window.addEventListener('pointercancel', end);
  }

  #add(sq, { type, color }) {
    const img = document.createElement('img');
    img.src = `${IMG}${color}${type.toUpperCase()}.png`;
    img.alt = '';
    img.draggable = false;
    img.className = 'pc';
    this.#place(img, sq);
    this.el.append(img);
    this.pieces.set(sq, img);
  }

  setPosition(fen) {
    this.pieces.forEach((img) => img.remove());
    this.pieces.clear();
    parseFen(fen).forEach((p, sq) => this.#add(sq, p));
  }

  async animateMove(move, { slow = false, onImpact } = {}) {
    const ms = reducedMotion() ? 0 : slow ? 700 : 200;
    this.el.style.setProperty('--slide', `${ms}ms`);
    const { rook, taken } = sideEffects(move);
    const victim = taken && this.pieces.get(taken);
    if (taken) this.pieces.delete(taken);
    const shift = (from, to) => {
      const img = this.pieces.get(from);
      if (!img) return;
      this.pieces.delete(from);
      this.pieces.set(to, img);
      img.getBoundingClientRect();
      this.#place(img, to);
    };
    shift(move.from, move.to);
    if (rook) shift(...rook);
    await wait(ms);
    victim?.remove();
    onImpact?.();
    if (move.promotion) {
      this.pieces.get(move.to)?.remove();
      this.#add(move.to, { type: move.promotion, color: move.color });
    }
  }

  setOrientation(color) {
    this.orientation = color;
    this.#layout();
  }

  highlight({ selected, targets = [], last = [], hint = [], check, cursor } = {}) {
    this.squares.forEach((d, sq) => {
      d.classList.toggle('is-last', last.includes(sq));
      d.classList.toggle('is-selected', selected === sq);
      d.classList.toggle('is-hint', hint.includes(sq));
      d.classList.toggle('is-check', check === sq);
      d.classList.toggle('is-target', targets.includes(sq));
      d.classList.toggle('is-taking', targets.includes(sq) && this.pieces.has(sq));
      d.classList.toggle('is-cursor', cursor === sq);
    });
  }

  /* Camera work only exists in 3D. */
  async focusOn() {}
  async resetCamera() {}
  async fallKing(sq) { this.pieces.get(sq)?.classList.add('is-fallen'); }
  destroy() { this.el.remove(); }
}
