import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { Match } from '../public/games/shared/match.js';
import { Clock, formatClock } from '../public/games/shared/clock.js';
import { Engine } from '../public/games/shared/engine.js';
import { winPercent, gradeMoves, pickHighlights, accuracy } from '../public/games/shared/review.js';
import { OPPONENTS, bookMove } from '../public/games/shared/opponents.js';

const { Chess } = createRequire(import.meta.url)('../public/games/chess-ai/lib/chessboardjs/js/chess.js');
const play = (sans, fen) => {
  const m = new Match(Chess, fen);
  sans.split(' ').filter(Boolean).forEach((s) => assert.ok(m.playSan(s), `legal: ${s}`));
  return m;
};

test('en passant is offered and removes the pawn', () => {
  const m = play('e4 a6 e5 d5');
  assert.ok(m.targets('e5').includes('d6'));
  const mv = m.move('e5', 'd6');
  assert.ok(mv.flags.includes('e'));
  assert.equal(m.get('d5'), null);
});

test('stalemate and bare kings are draws, not wins', () => {
  assert.deepEqual(new Match(Chess, '7k/5Q2/6K1/8/8/8/8/8 b - - 0 1').result(), { winner: null, reason: 'stalemate' });
  assert.equal(new Match(Chess, '7k/8/6K1/8/8/8/8/8 b - - 0 1').result().reason, 'material');
});

test('repetition and checkmate', () => {
  assert.equal(play('Nf3 Nf6 Ng1 Ng8 Nf3 Nf6 Ng1 Ng8').result().reason, 'repetition');
  assert.deepEqual(play('f3 e5 g4 Qh4#').result(), { winner: 'b', reason: 'checkmate' });
});

test('promotion needs a choice and honours it', () => {
  const m = new Match(Chess, '7k/P7/8/8/8/8/8/K7 w - - 0 1');
  assert.equal(m.needsPromotion('a7', 'a8'), true);
  assert.equal(m.needsPromotion('a1', 'a2'), false);
  assert.equal(m.needsPromotion('a7', 'b8'), false);
  m.move('a7', 'a8', 'n');
  assert.equal(m.get('a8').type, 'n');
});

test('captured pieces and material ignore promotions', () => {
  const m = play('e4 d5 exd5 Qxd5');
  assert.deepEqual(m.captured(), { w: ['p'], b: ['p'] });
  assert.equal(m.material(), 0);
  const p = new Match(Chess, '1n5k/P7/8/8/8/8/8/K7 w - - 0 1');
  p.move('a7', 'b8', 'q');
  assert.deepEqual(p.captured().w, ['n']);
});

test('undo and positions stay in step', () => {
  const m = play('e4 e5 Nf3');
  assert.equal(m.fens.length, 4);
  m.undo(2);
  assert.equal(m.moves.length, 1);
  assert.equal(m.fens.length, 2);
  assert.equal(m.turn, 'b');
  m.undo(5);
  assert.equal(m.moves.length, 0);
});

test('timeout wins, unless the opponent cannot mate', () => {
  assert.equal(new Match(Chess).timeout('w').winner, 'b');
  assert.equal(new Match(Chess, '7k/8/6K1/8/8/8/8/Q7 w - - 0 1').timeout('w').winner, null);
});

test('clock adds increment, pauses and flags', () => {
  const c = new Clock(10000, 2000);
  c.start('w', 0);
  assert.equal(c.remaining('w', 3000), 7000);
  c.press(3000);
  assert.equal(c.remaining('w', 9000), 9000);
  assert.equal(c.remaining('b', 4000), 9000);
  c.pause(4000);
  assert.equal(c.remaining('b', 99999), 9000);
  c.start('b', 100000);
  assert.equal(c.flagged(108999), null);
  assert.equal(c.flagged(109000), 'b');
  assert.equal(formatClock(65000), '1:05');
  assert.equal(formatClock(9400), '9.4');
});

class FakeWorker {
  sent = [];
  postMessage(c) { this.sent.push(c); }
  say(l) { this.onmessage({ data: l }); }
}
const START = new Chess().fen();
const BLACK = START.replace(' w ', ' b ');

test('a cancelled search never hands its move to the next one', async () => {
  const w = new FakeWorker();
  const e = new Engine(() => w);
  w.say('uciok'); w.say('readyok');
  const a = e.search(START, { go: 'go depth 1' });
  const b = e.search(BLACK, { go: 'go depth 2' });
  assert.ok(!w.sent.includes('go depth 2'), 'waits for the first to stop');
  w.say('bestmove e2e4');
  assert.equal((await a).cancelled, true);
  assert.ok(w.sent.includes('go depth 2'));
  w.say('info depth 2 score cp 30 pv e7e5');
  w.say('bestmove e7e5');
  const r = await b;
  assert.equal(r.move, 'e7e5');
  assert.deepEqual(r.score, { type: 'cp', value: -30 }, 'score is from White\'s side');
});

test('searches before ready wait; cancel and errors settle them', async () => {
  const w = new FakeWorker();
  const e = new Engine(() => w);
  const a = e.search(START, { go: 'go depth 1' });
  e.cancel();
  assert.equal((await a).cancelled, true);
  const b = e.search(START, { go: 'go depth 1' });
  w.onerror(new Error('x'));
  assert.equal((await b).failed, true);
  assert.equal((await e.search(START, { go: 'go' })).failed, true);
});

test('win chance is symmetric and handles mate', () => {
  assert.equal(winPercent({ type: 'cp', value: 0 }), 50);
  assert.ok(Math.abs(winPercent({ type: 'cp', value: 200 }) + winPercent({ type: 'cp', value: -200 }) - 100) < 1e-9);
  assert.equal(winPercent({ type: 'mate', value: -3 }), 0);
});

test('grades: blunder for the mover, best for the engine move', () => {
  const m = play('f3 e5 g4 Qh4#');
  const cp = (value) => ({ type: 'cp', value });
  const g = gradeMoves(m.moves, [cp(20), cp(-60), cp(-50), { type: 'mate', value: -1 }, { type: 'mate', value: -1 }],
    ['e2e4', 'e7e5', 'd2d4', 'd8h4', null]);
  assert.equal(g[2].grade, 'blunder');
  assert.equal(g[3].grade, 'best');
  assert.ok(accuracy(g, 'b') > 95 && accuracy(g, 'w') < accuracy(g, 'b'));
  const h = pickHighlights(g, 'b');
  assert.equal(h.find((x) => x.kind === 'best').ply, 3);
  assert.equal(new Set(h.map((x) => x.ply)).size, h.length, 'no move shown twice');
  assert.deepEqual(pickHighlights([], 'w'), []);
});

test('every opponent line is legal, and book moves follow the game', () => {
  for (const o of OPPONENTS) {
    for (const line of [...o.book.w, ...o.book.b]) play(line);
    for (const k of ['start', 'capture', 'check', 'win', 'loss', 'draw']) assert.ok(o.says[k].length, `${o.id} ${k}`);
  }
  const o = { book: { w: ['e4 e5 f4'], b: ['e4 c5'] } };
  assert.equal(bookMove(o, 'w', []), 'e4');
  assert.equal(bookMove(o, 'w', ['e4', 'e5']), 'f4');
  assert.equal(bookMove(o, 'w', ['e4', 'c5']), null);
  assert.equal(bookMove(o, 'b', ['e4']), 'c5');
});
