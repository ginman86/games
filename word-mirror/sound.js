// Small sound effects made on the spot, so there are no sound files to load.

let ctx = null;
let muted = false;

// Must be called from a tap or click; browsers keep sound off until then.
export function unlock() {
  const AudioContext = window.AudioContext || window.webkitAudioContext;
  if (!AudioContext) return;
  ctx ??= new AudioContext();
  ctx.resume();
}

// Parrot mode turns the effects off so they are not recorded with his voice.
export function setMuted(value) {
  muted = value;
}

function tone(from, to, startS, lengthS, type = 'sine', volume = 0.16) {
  if (!ctx || muted) return;
  const start = ctx.currentTime + startS;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(from, start);
  if (to !== from) osc.frequency.exponentialRampToValueAtTime(to, start + lengthS);
  gain.gain.setValueAtTime(0, start);
  gain.gain.linearRampToValueAtTime(volume, start + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.001, start + lengthS);
  osc.connect(gain).connect(ctx.destination);
  osc.start(start);
  osc.stop(start + lengthS + 0.02);
}

const SCALE = [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.66, 1318.51];

// A note for the nth letter of a word; each letter is a step higher.
export function blip(n) {
  const f = SCALE[n % SCALE.length];
  tone(f, f, 0, 0.16, 'triangle');
}

export function fanfare() {
  [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => tone(f, f, i * 0.09, i === 3 ? 0.4 : 0.12, 'triangle'));
}

export function pop() {
  tone(350, 950, 0, 0.09, 'sine', 0.12);
}

export function chomp() {
  tone(220, 90, 0, 0.09, 'square', 0.1);
  tone(200, 80, 0.11, 0.1, 'square', 0.1);
}

export function ding() {
  tone(1318.51, 1318.51, 0, 0.7, 'sine', 0.14);
  tone(1760, 1760, 0.08, 0.8, 'sine', 0.1);
}
