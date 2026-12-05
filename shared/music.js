// Quiet background music for a game: plays the tracks one after another,
// round and round, with a button to turn it off. The choice is remembered.

const STORE = 'games-music';
const VOLUME = 0.2;
const FADE_S = 1.2;

// `button` toggles the music; `tracks` are the files to play, in order.
// Returns { wake, state }: call wake() to restart music the browser has paused.
export function setUpMusic(button, tracks) {
  const AudioContext = window.AudioContext || window.webkitAudioContext;
  if (!AudioContext) {
    button.hidden = true;
    return { wake() {}, state: () => 'none' };
  }
  let on = true;
  try {
    on = localStorage.getItem(STORE) !== 'off';
  } catch {
    // Private browsing: music is just on each time.
  }
  let ctx = null;
  let source = null;
  let index = 0;
  let turn = 0; // goes up whenever playing is stopped, so a late load is ignored
  const loaded = [];

  function render() {
    button.textContent = on ? '🎵' : '🔇';
    button.setAttribute('aria-pressed', String(on));
  }

  function load(i) {
    loaded[i] ??= fetch(tracks[i])
      .then((r) => r.arrayBuffer())
      .then((data) => ctx.decodeAudioData(data));
    return loaded[i];
  }

  async function play() {
    const mine = ++turn;
    let buffer;
    try {
      buffer = await load(index % tracks.length);
    } catch {
      return; // no music is better than an error on screen
    }
    if (mine !== turn || !on) return;
    const gain = ctx.createGain();
    const now = ctx.currentTime;
    gain.gain.setValueAtTime(0, now);
    gain.gain.linearRampToValueAtTime(VOLUME, now + FADE_S);
    gain.gain.setValueAtTime(VOLUME, now + buffer.duration - FADE_S);
    gain.gain.linearRampToValueAtTime(0, now + buffer.duration);
    source = ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(gain).connect(ctx.destination);
    source.onended = () => {
      if (mine !== turn) return;
      index++;
      play();
    };
    source.start();
  }

  // An iPad pauses sound when the voice speaks or a call comes in, and does
  // not always start it again by itself.
  function wake() {
    if (ctx && on && !document.hidden && ctx.state !== 'running') ctx.resume().catch(() => {});
  }

  function start() {
    if (!on) return;
    if (source) return wake();
    ctx ??= new AudioContext();
    ctx.onstatechange = wake;
    ctx.resume().catch(() => {});
    play();
  }

  function stop() {
    turn++;
    try {
      source?.stop();
    } catch {
      // It had already finished.
    }
    source = null;
  }

  button.addEventListener('click', () => {
    on = !on;
    try {
      localStorage.setItem(STORE, on ? 'on' : 'off');
    } catch {
      // Not remembered, but it still works for now.
    }
    render();
    if (on) start();
    else stop();
  });
  // Browsers keep sound off until the first tap.
  document.addEventListener('pointerdown', start, true);
  // Stop when the iPad is locked or another app is in front.
  document.addEventListener('visibilitychange', () => {
    if (!ctx) return;
    if (document.hidden) ctx.suspend();
    else wake();
  });
  render();
  return { wake, state: () => (on ? ctx?.state ?? 'not started' : 'off') };
}
