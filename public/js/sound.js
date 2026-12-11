// All the Me That I Was: 2026 - v 00.11-c
// Mechanical sounds made in code (no recordings), plus a short vibration where a phone allows it.
const KEY = 'themethatiwas-sound';
let ctx = null;
let master = null;
let noiseBuf = null;
let on = true;
try { on = localStorage.getItem(KEY) !== 'off'; } catch (e) { /* default on */ }

function ready() {
  if (!on) return false;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return false;
  if (!ctx) {
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 0.7;
    master.connect(ctx.destination);
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 1.5, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  if (ctx.state === 'suspended') ctx.resume();
  return true;
}

// a burst of filtered noise: the body of every click, clunk and hiss
function noise(t, { dur, freq, q = 1, type = 'bandpass', gain = 0.5, attack = 0.002, sweep = 0 }) {
  const src = ctx.createBufferSource(); src.buffer = noiseBuf;
  const f = ctx.createBiquadFilter(); f.type = type; f.Q.value = q;
  f.frequency.setValueAtTime(freq, t);
  if (sweep) f.frequency.exponentialRampToValueAtTime(Math.max(40, freq + sweep), t + dur);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(gain, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(f).connect(g).connect(master);
  src.start(t, Math.random() * 0.5); src.stop(t + dur + 0.02);
}
// a pitched tone: the ring of struck metal, or the thump under a clunk
function tone(t, { freq, dur, gain = 0.3, type = 'sine', drop = 0 }) {
  const o = ctx.createOscillator(); o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (drop) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq - drop), t + dur); // a negative drop sweeps upward
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(gain, t + 0.004);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(master);
  o.start(t); o.stop(t + dur + 0.02);
}

const SOUNDS = {
  // a tab or time stop seating home: woody thump and a brass tick
  clunk(t) {
    tone(t, { freq: 150, drop: 80, dur: 0.11, gain: 0.5 });
    noise(t, { dur: 0.05, freq: 1900, q: 1.4, gain: 0.35 });
    noise(t + 0.045, { dur: 0.035, freq: 3200, q: 3, gain: 0.14 });
  },
  // one ratchet tooth on a dial; pitch climbs with the setting
  tick(t, n = 3) {
    noise(t, { dur: 0.03, freq: 2300 + n * 420, q: 5, gain: 0.85 });
    tone(t, { freq: 520 + n * 110, dur: 0.08, gain: 0.2, type: 'triangle' });
  },
  // a small press: buttons and chips
  tap(t) {
    noise(t, { dur: 0.035, freq: 1500, q: 2, gain: 0.7 });
  },
  // the cover: latch springs, then leather and hinges give
  open(t) {
    noise(t, { dur: 0.04, freq: 2800, q: 4, gain: 0.4 });
    tone(t + 0.02, { freq: 190, drop: 110, dur: 0.16, gain: 0.5 });
    noise(t + 0.16, { dur: 0.55, freq: 340, q: 7, gain: 0.2, attack: 0.12, sweep: 380 });
    tone(t + 0.62, { freq: 110, drop: 50, dur: 0.2, gain: 0.4 });
  },
  // the key: three teeth, then the bolt
  key(t) {
    for (let i = 0; i < 3; i++) noise(t + i * 0.085, { dur: 0.03, freq: 2600 + i * 250, q: 5, gain: 0.36 });
    tone(t + 0.3, { freq: 130, drop: 70, dur: 0.18, gain: 0.55 });
    noise(t + 0.3, { dur: 0.06, freq: 1400, q: 1.2, gain: 0.3 });
  },
  // the reading arrives: steam lets go, then a small bell
  arrive(t) {
    noise(t, { dur: 0.7, freq: 5200, q: 0.6, type: 'highpass', gain: 0.16, attack: 0.05 });
    for (const [f, g, d] of [[1318.5, 0.22, 1.5], [1975.5, 0.1, 1.1], [2637, 0.05, 0.8]]) tone(t + 0.42, { freq: f, dur: d, gain: g });
  },
  // Spout arrives: a small eager squeak
  squeak(t) {
    tone(t, { freq: 620, drop: -480, dur: 0.12, gain: 0.16, type: 'triangle' });
    tone(t + 0.14, { freq: 880, drop: -520, dur: 0.14, gain: 0.14, type: 'triangle' });
  },
  // something would not go: a dull double knock
  refuse(t) {
    tone(t, { freq: 120, drop: 30, dur: 0.09, gain: 0.4 });
    tone(t + 0.13, { freq: 105, drop: 30, dur: 0.11, gain: 0.4 });
  },
};
const BUZZ = { squeak: 8, clunk: 12, tick: 6, tap: 5, open: [10, 60, 25], key: [8, 50, 8, 50, 22], arrive: 30, refuse: [20, 60, 20] };

export function play(name, arg) {
  try {
    if (on && navigator.vibrate) navigator.vibrate(BUZZ[name] || 8);
    if (!ready()) return;
    SOUNDS[name]?.(ctx.currentTime + 0.005, arg);
  } catch (e) { /* sound is a garnish; never let it break the journal */ }
}
export function soundOn() { return on; }
export function setSound(value) {
  on = value;
  try { localStorage.setItem(KEY, on ? 'on' : 'off'); } catch (e) { /* ignore */ }
  if (on) play('tick', 3);
}
// for testing: the sounds, so they can be rendered offline and measured
export const _SOUNDS = SOUNDS;
export function _useContext(c) { ctx = c; master = c.createGain(); master.gain.value = 0.7; master.connect(c.destination); noiseBuf = c.createBuffer(1, c.sampleRate * 1.5, c.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
