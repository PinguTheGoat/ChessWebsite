/* Runs a game on the page: setup, play, result, review. Used by both modes. */
import { Match } from './match.js';
import { Clock, formatClock } from './clock.js';
import { Engine } from './engine.js';
import { accuracy, gradeMoves, pickHighlights, resultScore, winPercent } from './review.js';
import { OPPONENTS, bookMove } from './opponents.js';
import { Board2D } from './board2d.js';
import { reducedMotion, toSquare, toXY } from './squares.js';
import { play as sfx, sound } from './sound.js';
import { Chart } from './chart.js';

const vsComputer = document.body.dataset.mode === 'computer';
const asked = new URLSearchParams(location.search).get('opponent');
const Chess = window.Chess;
const $ = (id) => document.getElementById(id);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const other = (c) => (c === 'w' ? 'b' : 'w');
const sideName = (c) => (c === 'w' ? 'White' : 'Black');
const PIECE = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' };
const img = (color, type) => `/games/chess-ai/img/chesspieces/wikipedia/${color}${type.toUpperCase()}.png`;
const rating = (o) => `${o.rating}${o.id === 'stockfish' ? '+' : ''}`;
const CLOCKS = [['0', 'No clock'], ['3+2', '3 min + 2 sec'], ['5+0', '5 min'], ['10+0', '10 min'], ['15+10', '15 min + 10 sec']];
const GRADES = {
  best: ['fa-star', 'Best move'], good: ['', 'Good move'], inaccuracy: ['fa-minus', 'Inaccuracy'],
  mistake: ['fa-question', 'Mistake'], blunder: ['fa-xmark', 'Blunder'],
};

const prefs = {
  get(key, fallback) { try { return localStorage.getItem(`chess.${key}`) ?? fallback; } catch { return fallback; } },
  set(key, value) { try { localStorage.setItem(`chess.${key}`, value); } catch { /* private mode */ } },
};

const state = {
  phase: 'setup', match: new Match(Chess), token: 0,
  side: 'w', view: 'w', opponent: OPPONENTS.find((o) => o.id === (asked ?? prefs.get('opponent', 'juno'))) ?? OPPONENTS[1],
  selected: null, hint: [], cursor: null, moving: false, thinking: false,
  clock: null, result: null, review: null, ply: 0, showing: false,
};
let board = null;
let engine = null;
const getEngine = () => (engine ??= new Engine());

/* ---------- page ---------- */

const icon = (name) => `<i class="fa-solid ${name}" aria-hidden="true"></i>`;
const strip = (id) => `
  <div class="player" id="${id}">
    <img class="player-face" alt="">
    <div class="player-text"><strong class="player-name"></strong><span class="player-says" aria-live="polite"></span></div>
    <div class="player-taken"></div>
    <span class="player-clock" hidden></span>
  </div>`;

$('arena').innerHTML = `
  <h1 class="visually-hidden">${vsComputer ? 'Play the computer' : 'Pass and play'}</h1>
  <div class="stage">
    ${strip('player-top')}
    <div class="stage-row">
      ${vsComputer ? '<div class="advantage" id="advantage" role="img" aria-label="Even position"><span></span></div>' : ''}
      <div class="stage-board" id="board" tabindex="0" role="application"
        aria-label="Chessboard. Arrow keys move between squares, Enter picks up and puts down a piece.">
        <div class="caption" id="caption" hidden>
          <div aria-live="polite"><strong id="caption-title"></strong><p id="caption-text"></p></div>
          <button type="button" class="btn btn-secondary" id="caption-skip">Stop replay</button>
        </div>
      </div>
    </div>
    ${strip('player-bottom')}
    <div class="tools" role="toolbar" aria-label="Board tools">
      <div class="switch" role="group" aria-label="Board view">
        <button type="button" data-view="3d">3D</button><button type="button" data-view="2d">2D</button>
      </div>
      <button type="button" class="tool" id="tool-flip">${icon('fa-arrows-rotate')}<span>Flip</span></button>
      <button type="button" class="tool" id="tool-undo">${icon('fa-rotate-left')}<span>Undo</span></button>
      ${vsComputer ? `<button type="button" class="tool" id="tool-hint">${icon('fa-lightbulb')}<span>Hint</span></button>` : ''}
      <button type="button" class="tool" id="tool-sound"></button>
    </div>
  </div>
  <aside class="panel" id="panel" aria-label="Game panel"></aside>
  <p class="visually-hidden" id="announce" aria-live="assertive"></p>
  <dialog class="promote" id="promote" aria-label="Choose a piece for your pawn">
    <p>Promote your pawn to</p><form method="dialog"></form>
  </dialog>`;

const announce = (text) => { $('announce').textContent = text; };

/* ---------- board ---------- */

const handlers = {
  onPick: (sq) => pick(sq),
  onDrop: (from, to) => tryMove(from, to),
  canDrag: (sq) => canMove() && state.match.get(sq)?.color === state.match.turn,
};

let viewRequest = 0;
async function useBoard(kind, remember = true) {
  const request = ++viewRequest;
  let next = null;
  const host = $('board');
  if (kind === '3d') {
    host.classList.add('is-loading');
    try {
      const { Board3D } = await import('./board3d.js');
      if (request !== viewRequest) return;
      board?.destroy();
      board = null;
      next = new Board3D(host, handlers);
    } catch (err) {
      console.warn('3D board unavailable, using 2D.', err);
      host.querySelector('canvas')?.remove();
      if (request !== viewRequest) return;
      kind = '2d';
      remember = false;
      toast('3D is not available in this browser, so here is the 2D board.');
    }
    host.classList.remove('is-loading');
  }
  if (!next) {
    host.classList.remove('is-loading');
    board?.destroy();
    next = new Board2D(host, handlers);
  }
  board = next;
  host.dataset.view = kind;
  board.setOrientation(state.view);
  board.setPosition(shownFen());
  paint();
  if (remember) prefs.set('view', kind);
  document.querySelectorAll('.switch [data-view]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.view === kind)));
}

const shownFen = () => (state.phase === 'review' ? state.match.fens[state.ply] : state.match.fen);
const canMove = () => state.phase === 'play' && !state.moving && !state.thinking && (!vsComputer || state.match.turn === state.side);

function paint() {
  if (!board) return;
  const m = state.match;
  if (state.phase === 'review') {
    const mv = m.moves[state.ply - 1];
    board.highlight({ last: mv ? [mv.from, mv.to] : [], cursor: state.cursor });
    return;
  }
  const mv = m.moves.at(-1);
  board.highlight({
    last: mv ? [mv.from, mv.to] : [],
    selected: state.selected,
    targets: state.selected ? m.targets(state.selected) : [],
    hint: state.hint,
    check: m.inCheck() ? m.kingSquare() : null,
    cursor: state.cursor,
  });
}

function pick(sq) {
  if (!canMove()) return;
  const m = state.match;
  if (state.selected && state.selected !== sq && m.targets(state.selected).includes(sq)) {
    tryMove(state.selected, sq);
    return;
  }
  state.selected = m.get(sq)?.color === m.turn && state.selected !== sq ? sq : null;
  paint();
}

const describe = (sq) => {
  const p = state.match.get(sq);
  return p ? `${sq}, ${sideName(p.color)} ${PIECE[p.type]}` : `${sq}, empty`;
};

$('board').addEventListener('keydown', (e) => {
  if (e.target !== $('board') || state.phase !== 'play') return;
  const step = { ArrowUp: [0, 1], ArrowDown: [0, -1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[e.key];
  if (step) {
    e.preventDefault();
    const sign = state.view === 'w' ? 1 : -1;
    const [x, y] = toXY(state.cursor ?? (state.view === 'w' ? 'e2' : 'e7'));
    state.cursor = state.cursor ? toSquare(x + step[0] * sign, y + step[1] * sign) ?? state.cursor : toSquare(x, y);
    paint();
    announce(describe(state.cursor));
  } else if ((e.key === 'Enter' || e.key === ' ') && state.cursor) {
    e.preventDefault();
    pick(state.cursor);
    if (state.selected) announce(`${describe(state.selected)} picked up. ${state.match.targets(state.selected).length} moves.`);
  } else if (e.key === 'Escape') {
    state.selected = null;
    paint();
  }
});
$('board').addEventListener('blur', () => { state.cursor = null; paint(); });

/* ---------- moves ---------- */

function askPromotion(color) {
  const dialog = $('promote');
  dialog.querySelector('form').innerHTML = ['q', 'r', 'b', 'n']
    .map((t) => `<button value="${t}" aria-label="${PIECE[t]}"><img src="${img(color, t)}" alt=""><span>${PIECE[t]}</span></button>`).join('');
  dialog.returnValue = '';
  dialog.showModal();
  return new Promise((r) => dialog.addEventListener('close', () => r(dialog.returnValue || null), { once: true }));
}
$('promote').addEventListener('click', (e) => { if (e.target === $('promote')) $('promote').close(''); });

async function tryMove(from, to) {
  if (!canMove()) return;
  const m = state.match;
  const token = state.token;
  if (!m.targets(from).includes(to)) {
    state.selected = null;
    paint();
    return;
  }
  let promotion;
  if (m.needsPromotion(from, to)) {
    promotion = await askPromotion(m.turn);
    if (!promotion || token !== state.token || !canMove()) return;
  }
  engine?.cancel();
  commit(m.move(from, to, promotion));
}

async function commit(move) {
  const token = state.token;
  Object.assign(state, { selected: null, hint: [], moving: true });
  state.clock?.press(performance.now());
  const result = state.match.result();
  if (result) state.clock?.pause(performance.now());
  board.highlight({ last: [move.from, move.to] });
  announce(`${sideName(move.color)} played ${move.san}`);
  renderMoves();
  await animate(move);
  if (token !== state.token) return;
  state.moving = false;
  paint();
  renderPlayers();
  if (state.phase !== 'play') return;
  if (result) return finish(result);
  if (state.match.inCheck()) sfx.check();

  if (vsComputer) {
    if (move.color !== state.side) {
      if (state.match.inCheck()) say('check');
      else if (move.captured && Math.random() < 0.4) say('capture');
    }
    if (state.match.turn !== state.side) computerMove();
    else measure();
  } else if (prefs.get('autoturn', '1') === '1') {
    turnView(state.match.turn);
  }
  renderStatus();
}

/* If the board is swapped mid-move, the new one already has the final position. */
async function animate(move, slow = false) {
  const b = board;
  await b.animateMove(move, { slow, onImpact: move.captured ? sfx.capture : sfx.move });
}

async function computerMove() {
  const { match, opponent, token } = state;
  const started = performance.now();
  state.thinking = true;
  renderStatus();

  let choice = null;
  const san = bookMove(opponent, match.turn, match.moves.map((m) => m.san));
  if (san) {
    choice = match.legal().find((m) => m.san === san);
  } else if (Math.random() < opponent.slip) {
    const all = match.legal();
    choice = all[Math.floor(Math.random() * all.length)];
  }
  if (!choice) {
    const res = await getEngine().search(match.fen, { go: opponent.go, options: opponent.options });
    if (token !== state.token || res.cancelled) return;
    if (!res.move) {
      state.thinking = false;
      renderStatus('The computer opponent could not load. Reload the page to try again.');
      return;
    }
    choice = { from: res.move.slice(0, 2), to: res.move.slice(2, 4), promotion: res.move[4] };
  }
  await wait(Math.max(0, 550 - (performance.now() - started)));
  if (token !== state.token || state.phase !== 'play') return;
  state.thinking = false;
  commit(match.move(choice.from, choice.to, choice.promotion));
}

/* A quick full-strength look at the position for the advantage bar. */
async function measure() {
  const token = state.token;
  const res = await getEngine().search(state.match.fen, {
    go: 'go depth 14 movetime 400',
    onInfo: ({ depth, pv, score }) => {
      if (token !== state.token || state.phase !== 'play') return;
      const line = $('engine-line');
      if (line) line.textContent = `Depth ${depth}, ${scoreText(score)}: ${toSan(state.match.fen, pv.slice(0, 5)).join(' ')}`;
    },
  });
  if (token === state.token && res.score) setAdvantage(winPercent(res.score), scoreText(res.score));
}

const scoreText = (s) => (s.type === 'mate' ? `mate in ${Math.abs(s.value)}` : `${s.value > 0 ? '+' : ''}${(s.value / 100).toFixed(1)}`);

function toSan(fen, ucis) {
  const g = new Chess(fen);
  const out = [];
  for (const u of ucis) {
    const m = g.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] });
    if (!m) break;
    out.push(m.san);
  }
  return out;
}

function setAdvantage(win, text = '') {
  const bar = $('advantage');
  if (!bar) return;
  bar.style.setProperty('--white', `${Math.min(97, Math.max(3, win))}%`);
  const who = Math.abs(win - 50) < 4 ? 'Even position' : `${win > 50 ? 'White' : 'Black'} is better`;
  bar.setAttribute('aria-label', who);
  bar.title = text ? `${who} (${text})` : who;
}

/* ---------- players, moves and status ---------- */

let sayTimer;
function say(kind) {
  if (!vsComputer) return;
  const lines = state.opponent.says[kind];
  const el = document.querySelector('.player.is-opponent .player-says');
  if (!el) return;
  el.textContent = lines[Math.floor(Math.random() * lines.length)];
  clearTimeout(sayTimer);
  if (state.phase === 'play') sayTimer = setTimeout(() => { el.textContent = ''; }, 5000);
}

function renderPlayers() {
  const taken = state.match.captured();
  const material = state.match.material();
  [['player-top', other(state.view)], ['player-bottom', state.view]].forEach(([id, color]) => {
    const el = $(id);
    const isBot = vsComputer && color !== state.side;
    const says = el.querySelector('.player-says');
    if (el.classList.contains('is-opponent') !== isBot) says.textContent = '';
    el.classList.toggle('is-opponent', isBot);
    el.classList.toggle('is-turn', state.phase === 'play' && state.match.turn === color);
    el.querySelector('.player-face').src = img(color, isBot ? state.opponent.piece : 'k');
    el.querySelector('.player-name').textContent = isBot ? `${state.opponent.name} (${rating(state.opponent)})` : vsComputer ? 'You' : sideName(color);
    const lead = color === 'w' ? material : -material;
    el.querySelector('.player-taken').innerHTML = taken[color].map((t) => `<img src="${img(other(color), t)}" alt="">`).join('')
      + (lead > 0 ? `<b aria-label="ahead by ${lead}">+${lead}</b>` : '');
    el.querySelector('.player-clock').hidden = !state.clock;
  });
  renderClocks();
  $('tool-undo').disabled = !canUndo();
  if ($('tool-hint')) $('tool-hint').disabled = !canMove();
}

function renderClocks() {
  if (!state.clock) return;
  const now = performance.now();
  [['player-top', other(state.view)], ['player-bottom', state.view]].forEach(([id, color]) => {
    const el = document.querySelector(`#${id} .player-clock`);
    const left = state.clock.remaining(color, now);
    el.textContent = formatClock(left);
    el.classList.toggle('is-low', left < 20000);
  });
}

setInterval(() => {
  if (!state.clock || state.phase !== 'play') return;
  renderClocks();
  const out = state.clock.flagged(performance.now());
  if (out) {
    state.clock.pause(performance.now());
    if ($('promote').open) $('promote').close('');
    finish(state.match.timeout(out), out);
  }
}, 100);

function renderStatus(text) {
  renderPlayers();
  const el = $('status');
  if (!el) return;
  const m = state.match;
  el.textContent = text ?? (state.thinking
    ? `${state.opponent.name} is thinking`
    : `${vsComputer ? 'Your move' : `${sideName(m.turn)} to move`}${m.inCheck() ? ', you are in check' : ''}`);
}

function renderMoves() {
  const el = $('moves');
  if (!el) return;
  const { moves } = state.match;
  const graded = state.review?.graded;
  if (!moves.length) {
    el.innerHTML = '<li class="moves-empty">Moves will appear here.</li>';
    return;
  }
  const cell = (i) => {
    if (!moves[i]) return '<span></span>';
    if (!graded) return `<span>${moves[i].san}</span>`;
    const [name, label] = GRADES[graded[i].grade];
    const tip = `${label}. White's winning chance: ${Math.round(graded[i].after)}%`;
    return `<button type="button" data-ply="${i + 1}" class="grade-${graded[i].grade}" title="${tip}" aria-label="${moves[i].san}. ${tip}"
      ${state.ply === i + 1 ? 'aria-current="true"' : ''}>${moves[i].san}${name ? icon(name) : ''}</button>`;
  };
  el.innerHTML = Array.from({ length: Math.ceil(moves.length / 2) }, (_, r) => `<li><span class="n">${r + 1}</span>${cell(r * 2)}${cell(r * 2 + 1)}</li>`).join('');
  const current = el.querySelector('[aria-current]');
  if (current) el.scrollTop = current.offsetTop - el.clientHeight / 2;
  else if (!graded) el.scrollTop = el.scrollHeight;
}

let toastTimer;
function toast(text) {
  let el = $('toast');
  if (!el) {
    el = document.createElement('p');
    el.id = 'toast';
    el.className = 'toast';
    el.setAttribute('role', 'status');
    document.body.append(el);
  }
  el.textContent = text;
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.hidden = true; }, 4500);
}

/* ---------- panels ---------- */

function setPhase(phase) {
  state.phase = phase;
  document.body.dataset.phase = phase;
}

function setupPanel() {
  setPhase('setup');
  const side = prefs.get('side', 'w');
  const time = prefs.get('clock', '0');
  $('panel').innerHTML = vsComputer ? `
    <form class="panel-body" id="setup">
      <h2>Choose your opponent</h2>
      <div class="opponents">${OPPONENTS.map((o) => `
        <label class="opponent">
          <input type="radio" name="opponent" value="${o.id}" ${o === state.opponent ? 'checked' : ''}>
          <img src="${img('w', o.piece)}" alt="">
          <span><strong>${o.name}</strong><small>${o.style}</small></span>
          <b aria-label="rated about ${o.rating}">${rating(o)}</b>
        </label>`).join('')}
      </div>
      <div class="start-row">
        <fieldset class="sides"><legend>You play</legend>${[['w', 'White'], ['b', 'Black'], ['r', 'Random']].map(([v, l]) => `
          <label><input type="radio" name="side" value="${v}" ${v === side ? 'checked' : ''}><span>${l}</span></label>`).join('')}
        </fieldset>
        <button class="btn btn-primary btn-wide">Start game</button>
      </div>
    </form>` : `
    <form class="panel-body" id="setup">
      <h2>Two players, one board</h2>
      <p class="panel-lead">Take turns on this device. The board can turn to face whoever is moving.</p>
      <fieldset class="sides sides-list"><legend>Clock</legend>${CLOCKS.map(([v, l]) => `
        <label><input type="radio" name="clock" value="${v}" ${v === time ? 'checked' : ''}><span>${l}</span></label>`).join('')}
      </fieldset>
      <label class="check"><input type="checkbox" name="autoturn" ${prefs.get('autoturn', '1') === '1' ? 'checked' : ''}> Turn the board after each move</label>
      <button class="btn btn-primary btn-wide">Start game</button>
    </form>`;
  $('setup').addEventListener('submit', (e) => {
    e.preventDefault();
    const data = new FormData(e.target);
    if (vsComputer) {
      state.opponent = OPPONENTS.find((o) => o.id === data.get('opponent'));
      prefs.set('opponent', state.opponent.id);
      prefs.set('side', data.get('side'));
    } else {
      prefs.set('clock', data.get('clock'));
      prefs.set('autoturn', data.get('autoturn') ? '1' : '0');
    }
    start();
  });
  $('setup').addEventListener('change', (e) => {
    if (e.target.name !== 'opponent') return;
    state.opponent = OPPONENTS.find((o) => o.id === e.target.value);
    renderPlayers();
  });
  renderPlayers();
}

function newGame() {
  state.token += 1;
  engine?.cancel();
  Object.assign(state, {
    match: new Match(Chess), selected: null, cursor: null, hint: [], moving: false, thinking: false,
    clock: null, result: null, review: null, ply: 0,
  });
  stopReplay();
  board?.setPosition(state.match.fen);
  board?.resetCamera();
  setAdvantage(50);
  document.querySelectorAll('.player-says').forEach((el) => { el.textContent = ''; });
}

function start() {
  newGame();
  setPhase('play');
  if (vsComputer) {
    const choice = prefs.get('side', 'w');
    state.side = choice === 'r' ? (Math.random() < 0.5 ? 'w' : 'b') : choice;
    turnView(state.side);
  } else {
    turnView('w');
    const [min, inc] = prefs.get('clock', '0').split('+').map(Number);
    if (min) {
      state.clock = new Clock(min * 60000, (inc || 0) * 1000);
      state.clock.start('w', performance.now());
    }
  }
  $('panel').innerHTML = `
    <div class="panel-body">
      <h2 id="status" aria-live="polite"></h2>
      <ol class="moves" id="moves" aria-label="Moves" tabindex="0"></ol>
      ${vsComputer ? '<details class="engine-details"><summary>Show what the engine sees</summary><p id="engine-line">Its best line appears here on your turn.</p></details>' : ''}
      <div class="panel-actions">
        <button type="button" class="btn btn-secondary" id="resign">Resign</button>
        <button type="button" class="btn btn-secondary" id="restart">New game</button>
      </div>
    </div>`;
  confirmTwice($('resign'), 'Yes, resign', () => {
    const loser = vsComputer ? state.side : state.match.turn;
    finish({ winner: other(loser), reason: 'resign' });
  });
  confirmTwice($('restart'), 'Yes, end this game', () => { newGame(); setupPanel(); paint(); }, () => state.match.moves.length > 1);
  renderMoves();
  paint();
  say('start');
  renderStatus();
  if (vsComputer && state.side === 'b') computerMove();
  $('arena').scrollIntoView({ block: 'start' });
  $('board').focus({ preventScroll: true });
}

function confirmTwice(btn, label, action, needed = () => true) {
  const original = btn.textContent;
  let armed = false;
  btn.addEventListener('click', () => {
    if (armed || !needed()) return action();
    armed = true;
    btn.textContent = label;
    setTimeout(() => { armed = false; btn.textContent = original; }, 3500);
  });
}

const REASON = {
  checkmate: 'by checkmate', resign: 'by resignation', timeout: 'on time', stalemate: 'Stalemate: no legal moves, but no check.',
  material: 'Neither side has enough pieces left to checkmate.', repetition: 'The same position came up three times.',
  fifty: 'Fifty moves passed without a capture or pawn move.',
};

async function finish(result, flagged) {
  if (state.phase !== 'play') return;
  const token = ++state.token;
  engine?.cancel();
  state.clock?.pause(performance.now());
  Object.assign(state, { result, thinking: false, moving: false, selected: null, cursor: null, hint: [] });
  setPhase('over');
  paint();
  renderPlayers();
  const { winner, reason } = result;
  const won = !vsComputer || winner === state.side;
  if (winner) (won ? sfx.win : sfx.lose)();
  say(!winner ? 'draw' : won ? 'loss' : 'win');
  setAdvantage(winPercent(resultScore(result)));

  state.flagged = flagged;
  resultPanel();

  if (reason === 'checkmate') {
    const king = state.match.kingSquare(other(winner));
    const last = state.match.moves.at(-1);
    await board.focusOn([king, last.to]);
    if (token !== state.token || state.phase !== 'over') return;
    await board.fallKing(king);
    await wait(1400);
    if (token === state.token && state.phase === 'over') board.resetCamera(1400);
  }
}

function resultPanel() {
  const { winner, reason } = state.result;
  const won = !vsComputer || winner === state.side;
  const title = !winner ? 'Draw' : vsComputer ? (won ? `You beat ${state.opponent.name}` : `${state.opponent.name} wins`) : `${sideName(winner)} wins`;
  const detail = winner ? `${sideName(winner)} won ${REASON[reason]}.` : reason === 'timeout' ? `${sideName(state.flagged)} ran out of time, but the other side has only a king.` : REASON[reason];
  const canReview = state.match.moves.length > 0;
  $('panel').innerHTML = `
    <div class="panel-body">
      <h2 tabindex="-1" id="result">${title}</h2>
      <p class="panel-lead">${detail}</p>
      <ol class="moves" id="moves" aria-label="Moves" tabindex="0"></ol>
      <div class="panel-actions">
        ${canReview ? '<button type="button" class="btn btn-primary btn-wide" id="review">Review this game</button>' : ''}
        <button type="button" class="btn btn-secondary" id="again">Play again</button>
        <button type="button" class="btn btn-secondary" id="change">${vsComputer ? 'Change opponent' : 'Change clock'}</button>
      </div>
    </div>`;
  bindAfterGame();
  $('review')?.addEventListener('click', review);
  renderMoves();
  announce(`${title}. ${detail}`);
}

function bindAfterGame() {
  $('again').addEventListener('click', start);
  $('change').addEventListener('click', () => { newGame(); setupPanel(); paint(); });
}

/* ---------- review ---------- */

async function review() {
  const token = ++state.token;
  const { match, result } = state;
  board.resetCamera(600);
  $('panel').innerHTML = `
    <div class="panel-body">
      <h2>Reviewing your game</h2>
      <p class="panel-lead" id="review-text">Getting ready</p>
      <progress id="review-bar" max="${match.fens.length}" value="0"></progress>
      <div class="panel-actions"><button type="button" class="btn btn-secondary" id="stop-review">Cancel</button></div>
    </div>`;
  $('stop-review').addEventListener('click', () => {
    state.token += 1;
    engine?.cancel();
    resultPanel();
  });

  const ended = new Match(Chess, match.fen).result() || ['repetition', 'fifty'].includes(result.reason);
  const scores = [];
  const best = [];
  for (let i = 0; i < match.fens.length; i++) {
    $('review-text').textContent = i < match.moves.length ? `Checking move ${i + 1} of ${match.moves.length}` : 'Finding the key moments';
    $('review-bar').value = i;
    if (i === match.fens.length - 1 && ended) {
      scores.push(resultScore(result));
      best.push(null);
      break;
    }
    const res = await getEngine().search(match.fens[i], { go: 'go depth 14 movetime 150' });
    if (token !== state.token || res.cancelled) return;
    if (res.failed) {
      $('review-text').textContent = 'The review needs the chess engine, which could not load. Reload the page to try again.';
      $('review-bar').remove();
      return;
    }
    scores.push(res.score);
    best.push(res.move);
  }

  const graded = gradeMoves(match.moves, scores, best);
  state.review = { graded, highlights: pickHighlights(graded, vsComputer ? state.side : null) };
  setPhase('review');
  state.ply = match.moves.length;
  reviewPanel(scores);
}

function reviewPanel(scores) {
  const { graded, highlights } = state.review;
  const acc = (c) => { const a = accuracy(graded, c); return a === null ? 'None' : `${Math.round(a)}%`; };
  const label = (c) => (!vsComputer ? sideName(c) : c === state.side ? 'You' : state.opponent.name);
  const order = vsComputer ? [state.side, other(state.side)] : ['w', 'b'];
  $('panel').innerHTML = `
    <div class="panel-body">
      <h2>Game review</h2>
      <dl class="accuracy">${order.map((c) => `<div><dt>${label(c)}</dt><dd>${acc(c)}</dd></div>`).join('')}<p>Accuracy: how close the moves were to the engine's choices.</p></dl>
      ${highlights.length ? `
        <button type="button" class="btn btn-primary btn-wide" id="replay">${icon('fa-play')} Watch the key moments</button>
        <ul class="moments">${highlights.map((h) => `<li><button type="button" data-ply="${h.ply + 1}"><strong>${momentTitle(h)}</strong><span>${moveLabel(h)}</span></button></li>`).join('')}</ul>`
    : '<p class="panel-lead">No big swings in this one. Step through the moves below.</p>'}
      <div id="chart"></div>
      <div class="steps" role="group" aria-label="Step through the game">
        ${[['first', 'fa-backward-fast', 'First position'], ['prev', 'fa-chevron-left', 'Previous move'], ['next', 'fa-chevron-right', 'Next move'], ['last', 'fa-forward-fast', 'Last position']]
    .map(([k, i, l]) => `<button type="button" class="tool" data-step="${k}" aria-label="${l}">${icon(i)}</button>`).join('')}
      </div>
      <ol class="moves" id="moves" aria-label="Moves with grades" tabindex="0"></ol>
      <div class="panel-actions">
        <button type="button" class="btn btn-secondary" id="again">Play again</button>
        <button type="button" class="btn btn-secondary" id="change">${vsComputer ? 'Change opponent' : 'Change clock'}</button>
      </div>
    </div>`;
  bindAfterGame();
  state.review.chart = new Chart($('chart'), scores.map(winPercent), state.match.moves.map((m) => m.san), (ply) => { stopReplay(); goTo(ply); });
  $('replay')?.addEventListener('click', replay);
  goTo(state.match.moves.length);
  $('panel').scrollTop = 0;
}

$('panel').addEventListener('click', (e) => {
  if (state.phase !== 'review') return;
  const ply = e.target.closest('[data-ply]')?.dataset.ply;
  const step = e.target.closest('[data-step]')?.dataset.step;
  if (!ply && !step) return;
  stopReplay();
  goTo(ply ? Number(ply) : { first: 0, prev: state.ply - 1, next: state.ply + 1, last: Infinity }[step]);
});
document.addEventListener('keydown', (e) => {
  if (state.phase !== 'review' || e.defaultPrevented || !['ArrowLeft', 'ArrowRight'].includes(e.key) || e.target.closest?.('input, [role="slider"]')) return;
  e.preventDefault();
  stopReplay();
  goTo(state.ply + (e.key === 'ArrowLeft' ? -1 : 1));
});

function goTo(target) {
  const { match, review: r } = state;
  const ply = Math.max(0, Math.min(match.moves.length, target));
  const forward = ply === state.ply + 1;
  state.ply = ply;
  if (forward) {
    board.setPosition(match.fens[ply - 1]);
    paint();
    animate(match.moves[ply - 1]);
  } else {
    board.setPosition(match.fens[ply]);
    paint();
  }
  r.chart.select(ply);
  setAdvantage(ply ? r.graded[ply - 1].after : r.graded[0].before);
  renderMoves();
}

const owner = (h) => (!vsComputer ? `${sideName(h.color)}'s` : h.color === state.side ? 'Your' : `${state.opponent.name}'s`);
const momentTitle = (h) => ({ best: `${owner(h)} best move`, worst: `${owner(h)} biggest mistake`, turning: 'Turning point' }[h.kind]);
const moveLabel = (h) => `Move ${Math.floor(h.ply / 2) + 1}, ${h.san}`;

function momentText(h) {
  const chance = (white) => Math.round(h.color === 'w' ? white : 100 - white);
  const who = !vsComputer ? sideName(h.color) : h.color === state.side ? 'You' : state.opponent.name;
  if (h.san.includes('#')) return `${h.san} ended the game.`;
  if (h.kind === 'best') return `${h.san} was the engine's first choice too.`;
  const better = h.grade !== 'best' && h.best ? toSan(state.match.fens[h.ply], [h.best])[0] : null;
  const swing = `${who} went from a ${chance(h.before)}% to a ${chance(h.after)}% chance of winning.`;
  return better ? `${swing} ${better} was better.` : swing;
}

let replayId = 0;
function stopReplay() {
  if (!state.showing) return;
  replayId += 1;
  state.showing = false;
  document.body.classList.remove('is-replaying');
  $('caption').hidden = true;
  board?.resetCamera(700);
}
$('caption-skip').addEventListener('click', () => { stopReplay(); goTo(state.ply); });

async function replay() {
  stopReplay();
  const id = ++replayId;
  const live = () => id === replayId && state.phase === 'review';
  state.showing = true;
  document.body.classList.add('is-replaying');
  $('caption').hidden = false;
  $('board').scrollIntoView({ block: 'center', behavior: reducedMotion() ? 'auto' : 'smooth' });

  for (const h of state.review.highlights) {
    const move = state.match.moves[h.ply];
    state.ply = h.ply;
    board.setPosition(state.match.fens[h.ply]);
    paint();
    state.review.chart.select(h.ply);
    renderMoves();
    setAdvantage(h.before);
    $('caption-title').textContent = momentTitle(h);
    $('caption-text').textContent = moveLabel(h);
    await board.focusOn([move.from, move.to]);
    await wait(500);
    if (!live()) return;
    state.ply = h.ply + 1;
    board.highlight({ last: [move.from, move.to] });
    await animate(move, true);
    if (!live()) return;
    setAdvantage(h.after);
    state.review.chart.select(state.ply);
    renderMoves();
    $('caption-text').textContent = momentText(h);
    if (move.san.includes('#')) await board.fallKing(state.match.kingSquare());
    await wait(3400);
    if (!live()) return;
  }
  stopReplay();
  goTo(state.ply);
}

/* ---------- tools ---------- */

function turnView(color) {
  state.view = color;
  board?.setOrientation(color);
  paint();
  renderPlayers();
}

const canUndo = () => state.phase === 'play' && !state.moving && !state.clock
  && (vsComputer ? state.match.moves.some((m) => m.color === state.side) : state.match.moves.length > 0);

$('tool-flip').addEventListener('click', () => turnView(other(state.view)));
$('tool-undo').addEventListener('click', () => {
  if (!canUndo()) return;
  state.token += 1;
  engine?.cancel();
  /* Against the computer, go back to your own last turn. */
  state.match.undo(vsComputer && state.match.turn === state.side ? 2 : 1);
  Object.assign(state, { selected: null, hint: [], thinking: false });
  board.setPosition(state.match.fen);
  if (!vsComputer && prefs.get('autoturn', '1') === '1') turnView(state.match.turn);
  paint();
  renderMoves();
  renderStatus();
  if (vsComputer) measure();
});
$('tool-hint')?.addEventListener('click', async () => {
  if (!canMove()) return;
  const { token, match } = state;
  const ply = match.moves.length;
  renderStatus('Looking for a good move');
  const res = await getEngine().search(match.fen, { go: 'go depth 14 movetime 500' });
  if (token !== state.token || res.cancelled || match.moves.length !== ply) return;
  if (!res.move) return renderStatus('Hints need the chess engine, which could not load. Reload the page to try again.');
  state.hint = [res.move.slice(0, 2), res.move.slice(2, 4)];
  state.selected = null;
  paint();
  renderStatus(`Try ${toSan(match.fen, [res.move])[0]}`);
});

function renderSound() {
  $('tool-sound').innerHTML = `${icon(sound.on ? 'fa-volume-high' : 'fa-volume-xmark')}<span>${sound.on ? 'Sound on' : 'Sound off'}</span>`;
}
sound.on = prefs.get('sound', '1') === '1';
renderSound();
$('tool-sound').addEventListener('click', () => {
  sound.on = !sound.on;
  prefs.set('sound', sound.on ? '1' : '0');
  renderSound();
});
document.querySelectorAll('.switch [data-view]').forEach((b) => b.addEventListener('click', () => {
  stopReplay();
  useBoard(b.dataset.view);
}));

/* ---------- go ---------- */

setupPanel();
useBoard(prefs.get('view', '3d'), false);
