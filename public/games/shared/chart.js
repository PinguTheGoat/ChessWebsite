/* White's winning chance after each move. Click, drag or use arrow keys to step. */
export class Chart {
  constructor(host, values, sans, onSelect) {
    this.values = values;
    this.sans = sans;
    this.n = values.length - 1;
    const x = (i) => (i / Math.max(1, this.n)) * 100;
    const line = values.map((v, i) => `${x(i).toFixed(2)},${(100 - v).toFixed(2)}`).join(' ');
    host.innerHTML = `
      <figure class="chart">
        <figcaption>White's winning chance</figcaption>
        <div class="chart-plot" role="slider" tabindex="0" aria-label="Position in the game" aria-valuemin="0" aria-valuemax="${this.n}">
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
            <polygon points="0,100 ${line} 100,100"></polygon>
            <line x1="0" x2="100" y1="50" y2="50"></line>
            <polyline points="${line}"></polyline>
          </svg>
          <span class="chart-now"></span><span class="chart-dot"></span>
          <span class="chart-tip" hidden></span>
        </div>
        <div class="chart-axis" aria-hidden="true"><span>Start</span><span>End</span></div>
      </figure>`;
    this.plot = host.querySelector('.chart-plot');
    this.tip = host.querySelector('.chart-tip');
    const at = (e) => {
      const r = this.plot.getBoundingClientRect();
      return Math.round(Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)) * this.n);
    };
    this.plot.addEventListener('pointermove', (e) => {
      const i = at(e);
      this.tip.hidden = false;
      this.tip.textContent = this.#text(i);
      this.tip.style.left = `${Math.min(82, Math.max(18, x(i)))}%`;
      if (e.buttons && i !== this.ply) onSelect(i);
    });
    this.plot.addEventListener('pointerleave', () => { this.tip.hidden = true; });
    this.plot.addEventListener('pointerdown', (e) => onSelect(at(e)));
    this.plot.addEventListener('keydown', (e) => {
      const to = { ArrowLeft: this.ply - 1, ArrowDown: this.ply - 1, ArrowRight: this.ply + 1, ArrowUp: this.ply + 1, Home: 0, End: this.n }[e.key];
      if (to === undefined) return;
      e.preventDefault();
      onSelect(to);
    });
  }

  #text(i) {
    const name = i ? `${Math.ceil(i / 2)}${i % 2 ? '.' : '...'} ${this.sans[i - 1]}` : 'Start';
    return `${name}: ${Math.round(this.values[i])}%`;
  }

  select(ply) {
    this.ply = ply;
    this.plot.style.setProperty('--x', `${(ply / Math.max(1, this.n)) * 100}%`);
    this.plot.style.setProperty('--y', `${100 - this.values[ply]}%`);
    this.plot.setAttribute('aria-valuenow', ply);
    this.plot.setAttribute('aria-valuetext', this.#text(ply));
  }
}
