// The speaking voice, shared by the games. Lines that have been recorded (see
// lines.js) play from the recording; anything else, or everything if the
// recordings cannot be loaded, is said by the computer's own voice.
//
// A recording cannot play before the first tap, or before it has arrived. A
// line said then is held and played as soon as it can be, so that a game's
// opening line is not in a different voice from the rest.
//
// On an iPad, speaking can interrupt other sound and leave it switched off,
// so games register a function here to wake their sound up again.

import { audio } from './audio.js?v=1';
import { LINES, clipName, clipsFor } from './lines.js?v=3';

const GAP_S = 0.12; // between one recording and the next
const wakers = new Set();
let current = null; // kept so the browser does not drop it mid-sentence
let timer = 0;
let game = null;
let playing = []; // the recordings playing now, or waiting their turn
const clips = new Map();
const lost = new Set(); // recordings that would not load
const AFTER_TAP_MS = 100; // lets the tap itself say something first
let loading = false;
let waiting = null; // { text, pitch } held until its recording can play

const asked = new Set(); // recordings already sent for

function fetchClips(lines) {
  const Offline = window.OfflineAudioContext || window.webkitOfflineAudioContext;
  if (!Offline) return;
  loading = true;
  const decoder = new Offline(1, 1, 44100); // works before the first tap, unlike the real output
  for (const clip of new Set(lines.map(clipName))) {
    if (asked.has(clip)) continue;
    asked.add(clip);
    fetch(new URL(`./voice/${clip}.m4a?v=1`, import.meta.url))
      .then((res) => (res.ok ? res.arrayBuffer() : Promise.reject(new Error(res.status))))
      .then((data) => new Promise((done, fail) => decoder.decodeAudioData(data, done, fail)))
      .then((sound) => clips.set(clip, sound))
      .catch(() => lost.add(clip)) // the computer's voice says it instead
      .then(sayWaiting);
  }
}

// Fetches a game's recordings, ready to play. Call once, when it opens.
export function loadVoice(name) {
  game = name;
  fetchClips([...(LINES[name] ?? []), ...LINES.everywhere]);
}

// Fetches only the lines said in every game, for a game with no recordings
// of its own.
export function loadEverywhere() {
  fetchClips(LINES.everywhere);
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

// True if `text` has recordings that cannot play yet but will be able to:
// there has been no tap, or they are still on their way.
function worthWaiting(text) {
  const names = clipsFor(game, text);
  if (!loading || !names || names.some((name) => lost.has(name))) return false;
  return !audio() || names.some((name) => !clips.has(name));
}

// Says the held line, if it can be said now.
function sayWaiting() {
  if (!waiting || worthWaiting(waiting.text)) return;
  const { text, pitch } = waiting;
  say(text, pitch);
}
if (typeof document !== 'undefined') {
  for (const type of ['pointerup', 'pointercancel']) {
    document.addEventListener(type, () => setTimeout(sayWaiting, AFTER_TAP_MS), true);
  }
}

// Stops whatever is being said, or waiting to be.
export function hush() {
  clearTimeout(timer);
  waiting = null;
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
  if (waiting) return 'waiting';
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
  if (worthWaiting(text)) {
    waiting = { text, pitch };
    return;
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
