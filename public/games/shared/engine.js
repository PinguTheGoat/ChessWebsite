/* Stockfish in a worker, one search at a time.
   A new search replaces the old one, but only starts once the old one has
   really stopped, so a late reply can never land on the wrong position. */
export const FULL_STRENGTH = [
  'setoption name UCI_LimitStrength value false',
  'setoption name Skill Level value 20',
];

const defaultWorker = () => new Worker('/games/chess-ai/engine/stockfish-19-lite-single.js');

export class Engine {
  constructor(makeWorker = defaultWorker) {
    this.ready = false;
    this.failed = false;
    this.active = null;
    this.next = null;
    try {
      this.worker = makeWorker();
      this.worker.onmessage = (e) => this.#line(String(e.data ?? '').trim());
      this.worker.onerror = () => this.#fail();
      this.worker.postMessage('uci');
    } catch {
      this.#fail();
    }
  }

  /* Resolves with { move, score, cancelled, failed }. Score is from White's side. */
  search(fen, { go, options = FULL_STRENGTH, onInfo } = {}) {
    this.cancel();
    return new Promise((resolve) => {
      if (this.failed) return resolve({ move: null, score: null, failed: true });
      this.next = { fen, go, options, onInfo, resolve, score: null, cancelled: false };
      this.#pump();
    });
  }

  cancel() {
    if (this.next) {
      this.next.resolve({ move: null, score: null, cancelled: true });
      this.next = null;
    }
    if (this.active && !this.active.cancelled) {
      this.active.cancelled = true;
      this.worker.postMessage('stop');
    }
  }

  #pump() {
    if (!this.ready || this.active || !this.next) return;
    const job = this.next;
    this.next = null;
    this.active = job;
    job.options.forEach((o) => this.worker.postMessage(o));
    this.worker.postMessage(`position fen ${job.fen}`);
    this.worker.postMessage(job.go);
  }

  #line(line) {
    if (line === 'uciok') return this.worker.postMessage('isready');
    if (line === 'readyok') {
      this.ready = true;
      return this.#pump();
    }
    const job = this.active;
    if (!job) return;

    if (line.startsWith('info ')) {
      const score = line.match(/\bscore (cp|mate) (-?\d+)/);
      if (!score || job.cancelled) return;
      const sign = job.fen.split(' ')[1] === 'b' ? -1 : 1;
      job.score = { type: score[1], value: Number(score[2]) * sign };
      job.onInfo?.({
        score: job.score,
        depth: Number(line.match(/\bdepth (\d+)/)?.[1] ?? 0),
        pv: line.match(/\bpv (.+)$/)?.[1].split(/\s+/) ?? [],
      });
    } else if (line.startsWith('bestmove')) {
      const move = line.split(/\s+/)[1];
      this.active = null;
      job.resolve(job.cancelled
        ? { move: null, score: null, cancelled: true }
        : { move: !move || move === '(none)' ? null : move, score: job.score });
      this.#pump();
    }
  }

  #fail() {
    this.failed = true;
    [this.active, this.next].forEach((job) => job?.resolve({ move: null, score: null, failed: true }));
    this.active = this.next = null;
  }
}
