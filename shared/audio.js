// One sound output shared by the music and the sound effects.
//
// An iPad can stop a page's sound (after the voice speaks, a call, or a
// switch to another app) in a way that never comes back: the output says it
// is running but its clock has stopped. So every tap checks the clock, and
// if it has not moved since the last tap, the output is thrown away and a
// new one made. That has to happen during a tap, which is when browsers
// allow sound to start.

const STALL_MS = 700; // taps closer together than this are not compared
const listeners = new Set();
let ctx = null;
let lastTapAt = 0; // when the last tap was, by the page's clock
let lastTapTime = 0; // what the sound clock said then
let rebuilt = 0;

// The current output, or null before the first tap.
export function audio() {
  return ctx;
}

// `fn` is called whenever a new output replaces a dead one.
export function onRebuild(fn) {
  listeners.add(fn);
}

function make() {
  const AudioContext = window.AudioContext || window.webkitAudioContext;
  return AudioContext ? new AudioContext() : null;
}

// Call from every tap.
export function unlock() {
  const now = performance.now();
  if (!ctx) {
    ctx = make();
    if (!ctx) return;
  } else if (ctx.state === 'closed' || (now - lastTapAt > STALL_MS && ctx.currentTime === lastTapTime)) {
    // The last tap asked it to run and its clock still has not moved: it is dead.
    const old = ctx;
    ctx = make();
    rebuilt++;
    if (old.state !== 'closed') old.close().catch(() => {});
    for (const fn of listeners) fn();
  }
  if (ctx.state !== 'running') ctx.resume().catch(() => {});
  lastTapAt = now;
  lastTapTime = ctx.currentTime;
}

// Asks a paused output to carry on. Safe to call at any time; outside a tap
// the browser may refuse, and the next tap will sort it out.
export function wake() {
  if (ctx && !document.hidden && ctx.state !== 'running' && ctx.state !== 'closed') ctx.resume().catch(() => {});
}

export function pause() {
  if (ctx && ctx.state === 'running') ctx.suspend().catch(() => {});
}

// For the ?debug readout.
export function audioState() {
  return ctx ? `${ctx.state} ${ctx.currentTime.toFixed(1)}s, remade ${rebuilt}` : 'not started';
}

document.addEventListener('pointerdown', unlock, true);
document.addEventListener('visibilitychange', () => (document.hidden ? pause() : wake()));
