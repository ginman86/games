// The browser side of Monster Picnic: the monsters, plates, basket and voice.
// The rules live in picnic.js.

import { MAX_LEVEL, makeProblem, Picnic } from './picnic.js?v=2';
import { Progress } from '../shared/progress.js?v=1';
import { Profiles, deviceStorage, startLevel } from '../shared/profiles.js?v=4';
import { orChallenge } from '../shared/unlock.js?v=1';
import { avatar } from '../shared/avatar.js?v=1';
import { setUpMusic } from '../shared/music.js?v=3';
import { say, onSpeech, voiceState, loadVoice } from '../shared/voice.js?v=5';
import * as sound from '../shared/sound.js?v=1';
import { wake, audioState } from '../shared/audio.js?v=1';
import '../shared/nozoom.js?v=1';

const $ = (id) => document.getElementById(id);
const table = $('table');
const basket = $('basket');

const STORE = 'monster-picnic';
const MONSTERS = 8; // pictures shared with Monster Feeder
const NEXT_PICNIC_MS = 3600;
const AUTO_DEAL_MS = 90;

// Progress is kept for whoever was picked on the home page (or for a guest).
const profiles = new Profiles(deviceStorage());
const player = profiles.current();
const saved = profiles.progress(STORE);
const progress = new Progress(MAX_LEVEL, saved.level ?? startLevel(player?.age, MAX_LEVEL), saved.stars);

function save() {
  profiles.saveProgress(STORE, { level: progress.level, stars: progress.stars });
}

// 'deal' (sharing the apples out), 'answer' (typing how many each),
// 'watch' (the computer is dealing to show the answer), 'party'
let phase = 'deal';
let problem = null;
let picnic = null;
let cast = []; // which monster picture sits at each plate
let asking = 'each'; // which box is being typed: 'each', then 'left' if there are leftovers
let entry = '';
let firstTry = true;
let timer = 0;

function replay(el, name) {
  el.classList.remove(name);
  void el.offsetWidth; // lets the same animation run again
  el.classList.add(name);
}

// ---- Drawing ----

function renderSum() {
  const box = (key) => {
    if (phase === 'party' || (key === 'each' && asking === 'left')) return `<span class="box right">${problem[key]}</span>`;
    const mine = phase === 'answer' && asking === key;
    return `<span class="box${mine ? ' active' : ''}">${mine && entry ? entry : '&nbsp;'}</span>`;
  };
  let html = `<span>${problem.total}</span><span>÷</span><span>${problem.sharers}</span><span>=</span>${box('each')}`;
  if (problem.left) html += `<span>🐶</span>${box('left')}`;
  $('sum').innerHTML = html;
  $('pad').classList.toggle('off', phase !== 'answer');
}

function apples(count, fresh) {
  return Array.from({ length: count }, (_, i) => `<span${i === count - 1 && fresh ? ' class="fresh"' : ''}>🍎</span>`).join('');
}

// Draws the plates and the basket from the picnic. `to` is the plate (or
// 'pet') that just got an apple, so it can pop in.
function render(to = null) {
  picnic.plates.forEach((count, i) => {
    cells()[i].querySelector('.plate').innerHTML = apples(count, to === i);
  });
  const bowl = table.querySelector('.pet .plate');
  if (bowl) bowl.innerHTML = apples(picnic.pet, to === 'pet');
  basket.className = picnic.basket > 40 ? 'lots' : picnic.basket > 14 ? 'some' : '';
  basket.innerHTML = apples(picnic.basket, to === 'basket');
}

function setTable() {
  const n = problem.sharers + (problem.left ? 1 : 0);
  const rows = n > 5 ? 2 : 1;
  const perRow = Math.ceil(n / rows);
  table.style.setProperty('--w', `min(${Math.floor(88 / perRow)}vw, ${rows === 1 ? 26 : 14}vh)`);
  const pool = Array.from({ length: MONSTERS }, (_, i) => i + 1).sort(() => Math.random() - 0.5);
  cast = Array.from({ length: problem.sharers }, (_, i) => pool[i % MONSTERS]);
  // With two rows, a break after the first keeps them even.
  let html = cast
    .map(
      (m, i) => `${rows === 2 && i === perRow ? '<i class="break"></i>' : ''}<div class="cell" data-zone="${i}">
        <div class="mon">${['closed', 'open', 'happy'].map((p) => `<img class="${p}" src="../monster-feeder/art/m${m}-${p}.webp?v=1" alt="" draggable="false">`).join('')}</div>
        <div class="plate"></div>
      </div>`,
    )
    .join('');
  if (problem.left) html += '<div class="cell pet" data-zone="pet"><div class="mon">🐶</div><div class="plate"></div></div>';
  table.innerHTML = html;
  table.className = '';
}

// ---- Dealing ----

const cells = () => table.querySelectorAll('.cell');

function zoneAt(x, y) {
  for (const cell of cells()) {
    const r = cell.getBoundingClientRect();
    if (x >= r.left && x <= r.right && y >= r.top - 20 && y <= r.bottom + 20) return cell.dataset.zone;
  }
  return null;
}

// Moves one apple and reacts to how fair things now are.
function move(act, to) {
  if (phase !== 'deal' || !act()) return;
  sound.pop();
  render(to);
  for (const cell of cells()) cell.classList.remove('grumpy');
  const status = picnic.status;
  if (status === 'unfair') {
    sound.nope();
    for (const i of picnic.grumpy) replay(cells()[i], 'grumpy');
    say(picnic.pet >= problem.sharers ? 'The monsters want those!' : 'Not fair!');
  } else if (status === 'fair') {
    startAnswer(true);
  }
}

function give(zone) {
  if (zone === 'pet') move(() => picnic.toPet(), 'pet');
  else if (zone !== null) move(() => picnic.deal(Number(zone)), Number(zone));
}

// An apple in the basket: drag it to a monster, or tap it to give it to
// whoever has fewest.
basket.addEventListener('pointerdown', (e) => {
  const el = e.target.closest('span');
  if (!el || phase !== 'deal') return;
  e.preventDefault();
  try {
    el.setPointerCapture(e.pointerId); // keeps the drag alive when the finger leaves the apple
  } catch {
    // The pointer has already gone; the drag just ends early.
  }
  el.classList.add('held');
  table.classList.add('hungry');
  let moved = false;
  let over = null;
  const mark = (zone) => {
    if (zone === over) return;
    over = zone;
    for (const cell of cells()) cell.classList.toggle('target', cell.dataset.zone === zone);
  };
  const drag = (ev) => {
    if (ev.pointerId !== e.pointerId) return;
    const dx = ev.clientX - e.clientX;
    const dy = ev.clientY - e.clientY;
    if (Math.hypot(dx, dy) > 10) moved = true;
    el.style.transform = `translate(${dx}px, ${dy}px) scale(1.2)`;
    mark(zoneAt(ev.clientX, ev.clientY));
  };
  const drop = (ev) => {
    if (ev.pointerId !== e.pointerId) return;
    el.removeEventListener('pointermove', drag);
    el.removeEventListener('pointerup', drop);
    el.removeEventListener('pointercancel', drop);
    el.classList.remove('held');
    el.style.transform = '';
    table.classList.remove('hungry');
    mark(null);
    if (ev.type !== 'pointerup') return;
    if (moved) give(zoneAt(ev.clientX, ev.clientY));
    else move(() => picnic.dealNext() >= 0, picnic.plates.indexOf(Math.min(...picnic.plates)));
  };
  el.addEventListener('pointermove', drag);
  el.addEventListener('pointerup', drop);
  el.addEventListener('pointercancel', drop);
});

// Tapping an apple on a plate puts it back in the basket; tapping the pet
// with apples still in the basket gives it one.
table.addEventListener('click', (e) => {
  if (phase !== 'deal') return;
  const cell = e.target.closest('.cell');
  if (!cell) return;
  const onPlate = e.target.closest('.plate span');
  if (cell.dataset.zone === 'pet') {
    if (onPlate) move(() => picnic.petBack(), 'basket');
    else give('pet');
  } else if (onPlate) {
    move(() => picnic.takeBack(Number(cell.dataset.zone)), 'basket');
  }
});

// ---- Answering ----

function startAnswer(justDealt) {
  phase = 'answer';
  entry = '';
  renderSum();
  if (justDealt) {
    sound.ding();
    say(problem.left ? 'That is fair! How many each, and how many for the dog?' : 'That is fair! How many each?');
  }
}

// The computer shares the apples out to show the answer.
function watchDeal() {
  phase = 'watch';
  renderSum();
  timer = setInterval(() => {
    const to = picnic.dealNext();
    if (to < 0) {
      clearInterval(timer);
      startAnswer(false);
      say('Count one plate.');
      return;
    }
    sound.tap();
    render(to);
  }, AUTO_DEAL_MS);
}

function press(key) {
  if (phase !== 'answer') return;
  if (key === 'ok') return check();
  sound.tap();
  if (key === 'back') entry = entry.slice(0, -1);
  else if (entry.length < 2) entry = (entry === '0' ? '' : entry) + key;
  renderSum();
}

function check() {
  if (!entry) return;
  const right = Number(entry) === problem[asking];
  entry = '';
  if (!right) {
    firstTry = false;
    sound.nope();
    replay($('bubble'), 'shake');
    if (picnic.basket > 0) return watchDeal(); // not dealt yet: show it
    renderSum();
    const plate = table.querySelector(asking === 'left' ? '.pet .plate' : '.plate');
    replay(plate, 'pulse');
    say(asking === 'left' ? "Count the dog's bowl." : 'Count one plate.');
    return;
  }
  sound.ding();
  if (asking === 'each' && problem.left) {
    asking = 'left';
    renderSum();
    return;
  }
  party();
}

// ---- Rounds ----

function confetti() {
  const fx = $('fx');
  const bits = ['🎉', '⭐', '🍎', '💚', '✨'];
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

function party() {
  phase = 'party';
  // Answered without dealing: put the apples on the plates so the answer shows.
  while (picnic.dealNext() >= 0);
  render();
  renderSum();
  // The times sum that goes with it.
  $('fact').textContent = `${problem.sharers} × ${problem.each}${problem.left ? ` + ${problem.left}` : ''} = ${problem.total}`;
  $('fact').hidden = false;
  const moved = progress.record(firstTry);
  save();
  renderTop();
  replay($('stars'), 'bump');
  table.classList.add('party');
  confetti();
  setTimeout(sound.fanfare, 300);
  setTimeout(() => say(moved === 'up' ? `${problem.each} each! Level up!` : `${problem.each} each! Yum yum!`), 700);
  timer = setTimeout(() => orChallenge(profiles, newRound), NEXT_PICNIC_MS);
}

function renderTop() {
  $('starCount').textContent = progress.stars;
  $('levelNow').textContent = progress.level;
  $('easier').disabled = progress.level === 1;
  $('harder').disabled = progress.level === MAX_LEVEL;
}

function newRound() {
  clearTimeout(timer);
  clearInterval(timer);
  const last = problem;
  for (let i = 0; i < 6; i++) {
    problem = makeProblem(progress.level);
    if (!last || problem.total !== last.total || problem.sharers !== last.sharers) break;
  }
  picnic = new Picnic(problem.total, problem.sharers);
  phase = problem.dealFirst ? 'deal' : 'answer';
  asking = 'each';
  entry = '';
  firstTry = true;
  $('fact').hidden = true;
  setTable();
  render();
  renderSum();
  renderTop();
}

function stepLevel(by) {
  progress.setLevel(progress.level + by);
  save();
  newRound();
}

$('pad').addEventListener('click', (e) => {
  const key = e.target.closest('button')?.dataset.key;
  if (key) press(key);
});
$('easier').addEventListener('click', () => stepLevel(-1));
$('harder').addEventListener('click', () => stepLevel(1));
document.addEventListener('keydown', (e) => {
  const key = e.key >= '0' && e.key <= '9' ? e.key : { Backspace: 'back', Enter: 'ok' }[e.key];
  if (!key) return;
  e.preventDefault(); // or Enter would also press whichever button was tapped last
  press(key);
});
// Stops the iPad scrolling the page during a drag.
document.addEventListener('touchmove', (e) => e.preventDefault(), { passive: false });

const music = setUpMusic($('music'), ['../shared/music/wander.mp3', '../shared/music/town.mp3']);
onSpeech(wake);
loadVoice(STORE);

if (new URLSearchParams(location.search).has('debug')) {
  // A small readout for tracking down sound problems: add ?debug to the address.
  const box = document.createElement('div');
  box.style.cssText = 'position:fixed;left:1vw;bottom:1vh;z-index:9;padding:4px 8px;border-radius:6px;background:rgba(0,0,0,.7);color:#fff;font:500 13px system-ui';
  document.body.append(box);
  setInterval(() => {
    box.textContent = `sound: ${audioState()} | music: ${music.state()} | voice: ${voiceState()}`;
  }, 400);
  window.__picnic = {
    get phase() { return phase; },
    get problem() { return problem; },
    get picnic() { return picnic; },
  };
}

if (player) $('who').append(avatar(player), player.name);
newRound();
