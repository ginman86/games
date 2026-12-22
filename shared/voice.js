// The speaking voice, shared by the games. Lines that have been recorded (see
// lines.js) play from the recording; anything else, or everything if the
// recordings cannot be loaded, is said by the computer's own voice.
//
// On an iPad, speaking can interrupt other sound and leave it switched off,
// so games register a function here to wake their sound up again.

import { audio } from './audio.js?v=1';
import { LINES, clipName, clipsFor } from './lines.js?v=2';

const GAP_S = 0.12; // between one recording and the next
const wakers = new Set();
let current = null; // kept so the browser does not drop it mid-sentence
let timer = 0;
let game = null;
let playing = []; // the recordings playing now, or waiting their turn
const clips = new Map();

// Fetches a game's recordings, ready to play. Call once, when it opens.
export function loadVoice(name) {
  game = name;
  const Offline = window.OfflineAudioContext || window.webkitOfflineAudioContext;
  if (!Offline) return;
  const decoder = new Offline(1, 1, 44100); // works before the first tap, unlike the real output
  for (const clip of new Set((LINES[name] ?? []).map(clipName))) {
    fetch(new URL(`./voice/${clip}.m4a?v=1`, import.meta.url))
      .then((res) => (res.ok ? res.arrayBuffer() : Promise.reject(new Error(res.status))))
      .then((data) => new Promise((done, fail) => decoder.decodeAudioData(data, done, fail)))
      .then((sound) => clips.set(clip, sound))
      .catch(() => {}); // the computer's voice says it instead
  }
}

// Plays the recordings for `text`. False if there are none, or no output yet.
function playClips(text) {
  const ctx = audio();
  const sounds = clipsFor(game, text)?.map((name) => clips.get(name));
  if (!ctx || ctx.state === 'closed' || !sounds?.every(Boolean)) return false;
  let at = ctx.currentTime + 0.02;
  playing = sounds.map((sound) => {
    const source = ctx.createBufferSource();
    source.buffer = sound;
    source.connect(ctx.destination);
    source.start(at);
    at += sound.duration + GAP_S;
    return source;
  });
  const mine = playing;
  mine[mine.length - 1].onended = () => {
    if (playing === mine) playing = [];
  };
  return true;
}

// Stops whatever is being said.
export function hush() {
  clearTimeout(timer);
  for (const source of playing) {
    try {
      source.stop();
    } catch {
      // Its output has gone.
    }
  }
  playing = [];
  const synth = window.speechSynthesis;
  if (synth?.speaking || synth?.pending) synth.cancel();
}

// `fn` is called whenever speech starts or finishes.
export function onSpeech(fn) {
  wakers.add(fn);
}

function wake() {
  for (const fn of wakers) fn();
}

export function voiceState() {
  if (playing.length) return 'recording';
  const synth = window.speechSynthesis;
  if (!synth) return 'none';
  return synth.speaking ? 'speaking' : synth.pending ? 'pending' : 'idle';
}

// Says `text`, dropping anything still being said.
export function say(text, pitch = 1.2) {
  const synth = window.speechSynthesis;
  const talking = synth?.speaking || synth?.pending;
  hush();
  try {
    if (playClips(text)) return;
  } catch {
    hush(); // speech must never stop a game: use the other voice
  }
  if (!synth) return;
  const speak = () => {
    const u = new SpeechSynthesisUtterance(text);
    u.lang = 'en-US';
    u.rate = 0.95;
    u.pitch = pitch;
    u.onstart = wake;
    u.onend = u.onerror = () => {
      if (current === u) current = null;
      wake();
    };
    current = u;
    synth.speak(u);
  };
  if (talking) {
    // Safari can go silent if it is told to speak straight after a cancel.
    timer = setTimeout(speak, 80);
  } else {
    speak();
  }
}
