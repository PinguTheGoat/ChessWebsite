/* Wooden knocks made on the fly, so there are no audio files to load. */
let ctx = null;
export const sound = { on: true };

function audio() {
  if (!sound.on) return null;
  ctx ??= new (window.AudioContext || window.webkitAudioContext)();
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

function knock(pitch, volume, at = 0) {
  const a = audio();
  if (!a) return;
  const t = a.currentTime + at;
  const buf = a.createBuffer(1, a.sampleRate * 0.05, a.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length) ** 6;
  const click = a.createBufferSource();
  click.buffer = buf;
  const filter = a.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = pitch * 6;
  const thump = a.createOscillator();
  thump.frequency.setValueAtTime(pitch, t);
  thump.frequency.exponentialRampToValueAtTime(pitch * 0.55, t + 0.08);
  const gain = a.createGain();
  gain.gain.setValueAtTime(volume, t);
  gain.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
  click.connect(filter).connect(gain);
  thump.connect(gain);
  gain.connect(a.destination);
  click.start(t);
  thump.start(t);
  thump.stop(t + 0.13);
}

function tone(freq, at, length = 0.3) {
  const a = audio();
  if (!a) return;
  const t = a.currentTime + at;
  const osc = a.createOscillator();
  const gain = a.createGain();
  osc.type = 'triangle';
  osc.frequency.value = freq;
  gain.gain.setValueAtTime(0.14, t);
  gain.gain.exponentialRampToValueAtTime(0.001, t + length);
  osc.connect(gain).connect(a.destination);
  osc.start(t);
  osc.stop(t + length);
}

export const play = {
  move: () => knock(220, 0.4),
  capture: () => { knock(130, 0.7); knock(260, 0.3, 0.06); },
  check: () => { tone(622, 0.05); tone(831, 0.13); },
  win: () => [523, 659, 784].forEach((f, i) => tone(f, i * 0.12, 0.45)),
  lose: () => [392, 330, 262].forEach((f, i) => tone(f, i * 0.14, 0.45)),
};
