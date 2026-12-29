// The browser side of Word Builder: the picture, the slots, the letter tiles
// and their sounds. The rules live in builder.js.

import { MAX_LEVEL, makeRound, Build } from './builder.js?v=1';
import { Progress } from '../shared/progress.js?v=1';
import { Profiles, deviceStorage, startLevel } from '../shared/profiles.js?v=4';
import { orChallenge } from '../shared/unlock.js?v=1';
import { avatar } from '../shared/avatar.js?v=1';
import { setUpMusic } from '../shared/music.js?v=3';
import { say, onSpeech, voiceState } from '../shared/voice.js?v=5';
import * as sound from '../shared/sound.js?v=1';
import { audio, wake, audioState } from '../shared/audio.js?v=1';
import '../shared/nozoom.js?v=1';

const $ = (id) => document.getElementById(id);
const slotsEl = $('slots');
const tilesEl = $('tiles');

const STORE = 'word-builder';
const NEXT_WORD_MS = 3200;
const BLEND_GAP_MS = 650; // between sounds when the finished word is sounded out
const VOWELS = new Set(['a', 'e', 'i', 'o', 'u', 'oo', 'ee']);
const CLEAN = 1; // a round with this many slips or fewer counts as right first time

// Progress is kept for whoever was picked on the home page (or for a guest).
const profiles = new Profiles(deviceStorage());
const player = profiles.current();
const saved = profiles.progress(STORE);
const progress = new Progress(MAX_LEVEL, saved.level ?? startLevel(player?.age, MAX_LEVEL), saved.stars);

function save() {
  profiles.saveProgress(STORE, { level: progress.level, stars: progress.stars });
}

let phase = 'build'; // 'build', then 'blend' while the finished word is sounded out
let round = null;
let build = null;
let timer = 0;

function replay(el, name) {
  el.classList.remove(name);
  void el.offsetWidth; // lets the same animation run again
  el.classList.add(name);
}

const wait = (ms) => new Promise((done) => { timer = setTimeout(done, ms); });

// ---- Letter sounds ----

const clips = new Map(); // letter or pair -> its decoded recording

function loadClip(part) {
  const ctx = audio();
  if (!ctx) return Promise.resolve(null);
  if (!clips.has(part)) {
    clips.set(
      part,
      fetch(`sounds/${part}.wav?v=1`)
        .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error('missing'))))
        .then((data) => ctx.decodeAudioData(data))
        .catch(() => {
          clips.delete(part); // try again next time
          return null;
        }),
    );
  }
  return clips.get(part);
}

// Plays the sound a letter or pair makes. Returns how long it lasts, in ms.
async function playSound(part) {
  const buffer = await loadClip(part);
  const ctx = audio();
  if (!buffer || !ctx) return 0;
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  source.connect(ctx.destination);
  source.start();
  return buffer.duration * 1000;
}

// ---- Drawing ----

function wide(part) {
  return part.length > 1 ? ' wide' : '';
}

function renderSlots() {
  slotsEl.innerHTML = round.parts
    .map((part, i) => {
      const filled = build.slots[i] !== null;
      const letter = filled || round.ghosts ? part : '';
      return `<div class="slot${wide(part)}${filled ? ' full' : ''}" data-slot="${i}">${letter}</div>`;
    })
    .join('');
}

function renderTiles() {
  tilesEl.replaceChildren(
    ...round.tiles.map((part) => {
      const el = document.createElement('div');
      el.className = `tile fresh${wide(part)}${VOWELS.has(part) ? ' vowel' : ''}`;
      el.textContent = part;
      el.dataset.part = part;
      return el;
    }),
  );
}

// ---- Building ----

function slotAt(x, y) {
  for (const el of slotsEl.children) {
    const r = el.getBoundingClientRect();
    const pad = r.width * 0.25;
    if (x >= r.left - pad && x <= r.right + pad && y >= r.top - pad && y <= r.bottom + pad) return Number(el.dataset.slot);
  }
  return -1;
}

function sendHome(el) {
  el.classList.remove('held');
  el.classList.add('back');
  el.style.transform = '';
}

function tryTile(el, slot) {
  const part = el.dataset.part;
  const result = build.place(slot, part);
  if (result === 'full') return sendHome(el);
  playSound(part);
  if (result === 'wrong') {
    sendHome(el);
    replay(el, 'no');
    return;
  }
  el.classList.remove('held');
  el.classList.add('gone');
  el.style.transform = '';
  sound.pop();
  renderSlots();
  if (result === 'done') finish();
}

// A tile: drag it to a slot, or tap it to try it in the next empty slot.
tilesEl.addEventListener('pointerdown', (e) => {
  const el = e.target.closest('.tile');
  if (!el || phase !== 'build' || el.classList.contains('held')) return;
  e.preventDefault();
  try {
    el.setPointerCapture(e.pointerId); // keeps the drag alive when the finger leaves the tile
  } catch {
    // The pointer has already gone; the drag just ends early.
  }
  el.classList.remove('back', 'fresh', 'no');
  el.classList.add('held');
  let moved = false;
  let over = -1;
  const mark = (slot) => {
    if (slot === over) return;
    over = slot;
    for (const s of slotsEl.children) s.classList.toggle('over', Number(s.dataset.slot) === slot);
  };
  const drag = (ev) => {
    if (ev.pointerId !== e.pointerId) return;
    const dx = ev.clientX - e.clientX;
    const dy = ev.clientY - e.clientY;
    if (Math.hypot(dx, dy) > 10) moved = true;
    el.style.transform = `translate(${dx}px, ${dy}px) scale(1.1)`;
    mark(slotAt(ev.clientX, ev.clientY));
  };
  const drop = (ev) => {
    if (ev.pointerId !== e.pointerId) return;
    el.removeEventListener('pointermove', drag);
    el.removeEventListener('pointerup', drop);
    el.removeEventListener('pointercancel', drop);
    mark(-1);
    if (ev.type !== 'pointerup' || phase !== 'build') return sendHome(el);
    const slot = moved ? slotAt(ev.clientX, ev.clientY) : build.next;
    if (slot < 0) return sendHome(el);
    tryTile(el, slot);
  };
  el.addEventListener('pointermove', drag);
  el.addEventListener('pointerup', drop);
  el.addEventListener('pointercancel', drop);
});

// Tapping a filled slot plays its sound again; tapping the picture says the word.
slotsEl.addEventListener('click', (e) => {
  const el = e.target.closest('.slot.full');
  if (el && phase === 'build') playSound(round.parts[Number(el.dataset.slot)]);
});
$('picture').addEventListener('click', () => say(round.word));

// ---- Rounds ----

function confetti() {
  const fx = $('fx');
  const bits = ['🎉', '⭐', round.emoji, '💛', '✨'];
  for (let i = 0; i < 28; i++) {
    const s = document.createElement('span');
    s.textContent = bits[i % bits.length];
    s.style.left = `${Math.random() * 96}%`;
    fx.append(s);
    const drift = (Math.random() - 0.5) * 30;
    s.animate(
      [
        { transform: 'translate(0, -15vh) rotate(0deg)' },
        { transform: `translate(${drift}vw, 115vh) rotate(${(Math.random() - 0.5) * 720}deg)` },
      ],
      { duration: 1800 + Math.random() * 1200, delay: Math.random() * 500, fill: 'both' },
    ).finished.then(() => s.remove(), () => s.remove());
  }
}

// Sounds the finished word out, one slot at a time, then says it whole.
async function finish() {
  phase = 'blend';
  const mine = round;
  await wait(500);
  for (const [i, part] of mine.parts.entries()) {
    if (round !== mine) return; // the level was changed part-way through
    const el = slotsEl.children[i];
    el.classList.add('lit');
    const length = await playSound(part);
    await wait(Math.max(BLEND_GAP_MS, length + 150));
    el.classList.remove('lit');
  }
  if (round !== mine) return;
  for (const el of slotsEl.children) el.classList.add('lit');
  const moved = progress.record(build.mistakes <= CLEAN);
  save();
  renderTop();
  replay($('stars'), 'bump');
  $('picture').classList.add('cheer');
  say(moved === 'up' ? `${mine.word}! Level up!` : `${mine.word}!`);
  sound.fanfare();
  confetti();
  await wait(NEXT_WORD_MS);
  if (round === mine) orChallenge(profiles, newRound);
}

function renderTop() {
  $('starCount').textContent = progress.stars;
  $('levelNow').textContent = progress.level;
  $('easier').disabled = progress.level === 1;
  $('harder').disabled = progress.level === MAX_LEVEL;
}

function newRound() {
  clearTimeout(timer);
  round = makeRound(progress.level, Math.random, round?.word);
  build = new Build(round.parts);
  phase = 'build';
  $('picture').textContent = round.emoji;
  $('picture').classList.remove('cheer');
  renderSlots();
  renderTiles();
  renderTop();
  for (const part of round.tiles) loadClip(part); // have the sounds ready
  say(round.word);
}

function stepLevel(by) {
  progress.setLevel(progress.level + by);
  save();
  newRound();
}

$('easier').addEventListener('click', () => stepLevel(-1));
$('harder').addEventListener('click', () => stepLevel(1));
// Stops the iPad scrolling the page during a drag.
document.addEventListener('touchmove', (e) => e.preventDefault(), { passive: false });

const music = setUpMusic($('music'), ['../shared/music/town.mp3', '../shared/music/wander.mp3']);
onSpeech(wake);

if (new URLSearchParams(location.search).has('debug')) {
  // A small readout for tracking down sound problems: add ?debug to the address.
  const box = document.createElement('div');
  box.style.cssText = 'position:fixed;left:1vw;bottom:1vh;z-index:9;padding:4px 8px;border-radius:6px;background:rgba(0,0,0,.7);color:#fff;font:500 13px system-ui';
  document.body.append(box);
  setInterval(() => {
    box.textContent = `sound: ${audioState()} | music: ${music.state()} | voice: ${voiceState()}`;
  }, 400);
  window.__builder = {
    get phase() { return phase; },
    get round() { return round; },
    get build() { return build; },
  };
}

if (player) $('who').append(avatar(player), player.name);
newRound();
