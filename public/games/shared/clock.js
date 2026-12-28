/* Two-player chess clock. The caller supplies the time, so it is easy to test. */
export class Clock {
  constructor(ms, increment = 0) {
    this.left = { w: ms, b: ms };
    this.increment = increment;
    this.running = null;
    this.since = 0;
  }

  start(color, now) {
    this.pause(now);
    this.running = color;
    this.since = now;
  }

  pause(now) {
    if (!this.running) return;
    this.left[this.running] = this.remaining(this.running, now);
    this.running = null;
  }

  /* The side to move has moved: add the increment and start the other clock. */
  press(now) {
    const color = this.running;
    if (!color) return;
    this.pause(now);
    this.left[color] += this.increment;
    this.start(color === 'w' ? 'b' : 'w', now);
  }

  remaining(color, now) {
    const used = this.running === color ? now - this.since : 0;
    return Math.max(0, this.left[color] - used);
  }

  flagged(now) {
    return this.running && this.remaining(this.running, now) === 0 ? this.running : null;
  }
}

export function formatClock(ms) {
  if (ms < 10000) return (Math.floor(ms / 100) / 10).toFixed(1);
  const s = Math.floor(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}
