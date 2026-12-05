// Quiet background music for a game: plays the tracks one after another,
// round and round, with a button to turn it off. The choice is remembered.

import { audio, onRebuild } from './audio.js?v=1';

const STORE = 'games-music';
const VOLUME = 0.2;
const FADE_S = 1.2;

// `button` toggles the music; `tracks` are the files to play, in order.
// Returns { state } for the ?debug readout.
export function setUpMusic(button, tracks) {
  let on = true;
  try {
    on = localStorage.getItem(STORE) !== 'off';
  } catch {
    // Private browsing: music is just on each time.
  }
  let source = null;
  let index = 0;
  let turn = 0; // goes up whenever playing is stopped, so a late load is ignored
  const loaded = [];

  function render() {
    button.textContent = on ? '🎵' : '🔇';
    button.setAttribute('aria-pressed', String(on));
  }

  // Decoded sound can be played on any output, so it is kept across rebuilds.
  function load(i) {
    loaded[i] ??= fetch(tracks[i])
      .then((r) => r.arrayBuffer())
      .then((data) => audio().decodeAudioData(data));
    loaded[i].catch(() => {
      loaded[i] = null; // try again next time round
    });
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
    const ctx = audio();
    if (mine !== turn || !on || !ctx) return;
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

  function start() {
    if (on && !source && audio()) play();
  }

  function stop() {
    turn++;
    try {
      source?.stop();
    } catch {
      // It had already finished, or its output has gone.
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
  // Browsers keep sound off until the first tap. This runs after the shared
  // output has been unlocked by the same tap.
  document.addEventListener('pointerdown', () => setTimeout(start, 0), true);
  // The old output died and was replaced: start the tune again on the new one.
  onRebuild(() => {
    stop();
    start();
  });
  render();
  return { state: () => (on ? (source ? 'playing' : 'waiting') : 'off') };
}
