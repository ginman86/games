// Small sound effects made on the spot, so there are no sound files to load.

let ctx = null;

// Must be called from a tap; browsers keep sound off until then.
export function unlock() {
  const AudioContext = window.AudioContext || window.webkitAudioContext;
  if (!AudioContext) return;
  ctx ??= new AudioContext();
  if (ctx.state !== 'running') ctx.resume();
}

export function state() {
  return ctx?.state ?? 'not started';
}

function tone(from, to, startS, lengthS, type = 'sine', volume = 0.16) {
  if (!ctx) return;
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

export function tap() {
  tone(500, 760, 0, 0.07, 'sine', 0.1);
}

export function chomp() {
  tone(220, 90, 0, 0.09, 'square', 0.1);
  tone(200, 80, 0.11, 0.1, 'square', 0.1);
}

export function ding() {
  tone(1318.51, 1318.51, 0, 0.7, 'sine', 0.14);
  tone(1760, 1760, 0.08, 0.8, 'sine', 0.1);
}

export function nope() {
  tone(220, 200, 0, 0.16, 'triangle', 0.18);
  tone(165, 150, 0.18, 0.25, 'triangle', 0.18);
}

export function spit() {
  tone(900, 250, 0, 0.18, 'sine', 0.14);
}

export function burp() {
  tone(150, 55, 0, 0.45, 'sawtooth', 0.14);
}

export function fanfare() {
  [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => tone(f, f, i * 0.09, i === 3 ? 0.4 : 0.12, 'triangle'));
}

export function pop() {
  tone(350, 950, 0, 0.09, 'sine', 0.12);
}

// A coin landing: higher for smaller coins would be fussy, so one clink.
export function clink() {
  tone(2400, 2300, 0, 0.12, 'triangle', 0.1);
  tone(3600, 3500, 0.02, 0.18, 'sine', 0.06);
}

// The till opening.
export function kaching() {
  tone(1568, 1568, 0, 0.12, 'triangle', 0.14);
  tone(2093, 2093, 0.12, 0.6, 'triangle', 0.14);
  tone(2637, 2637, 0.12, 0.6, 'sine', 0.08);
}
