// The browser side of Monster Towers: the towers, the door and the voice.
// The rules live in towers.js.

import { MAX_LEVEL, makeProblem, sameHeights, Towers } from './towers.js?v=1';
import { Progress } from '../shared/progress.js?v=1';
import { Profiles, deviceStorage } from '../shared/profiles.js?v=1';
import { avatar } from '../shared/avatar.js?v=1';
import { setUpMusic } from '../shared/music.js?v=3';
import { say, onSpeech } from '../shared/voice.js?v=1';
import * as sound from '../shared/sound.js?v=1';
import { wake } from '../shared/audio.js?v=1';
import '../shared/nozoom.js?v=1';

const $ = (id) => document.getElementById(id);
const scene = $('scene');
const row = $('towers');

const STORE = 'monster-towers';
const MONSTERS = 8; // pictures shared with Monster Feeder
const COLOURS = ['#ff8a80', '#ffc94d', '#7fd37a', '#6ab8ff', '#c79bff', '#ff9fce', '#5fd6c8', '#ffab66'];
const TAP_PX = 10; // a finger that moves less than this was a tap

// Progress is kept for whoever was picked on the home page (or for a guest).
// Everyone starts on level 1, whatever their age: finding the average by hand
// is the point, and later levels take it as known.
const profiles = new Profiles(deviceStorage());
const player = profiles.current();
const saved = profiles.progress(STORE);
const progress = new Progress(MAX_LEVEL, saved.level ?? 1, saved.stars);

function save() {
  profiles.saveProgress(STORE, { level: progress.level, stars: progress.stars });
}

// 'level' (moving blocks), 'answer' (typing how tall)
let phase = 'level';
let problem = null;
let towers = null;
let entry = '';
let drag = null; // the block being dragged; only one at a time

const towerEls = () => row.querySelectorAll('.tower');

function replay(el, name) {
  el.classList.remove(name);
  void el.offsetWidth; // lets the same animation run again
  el.classList.add(name);
}

// ---- Drawing ----

function setScene() {
  const pick = (count) => Array.from({ length: count }, (_, i) => i).sort(() => Math.random() - 0.5);
  const cast = pick(MONSTERS);
  const colours = pick(COLOURS.length);
  row.innerHTML = problem.heights
    .map(
      (h, i) => `<div class="tower" data-i="${i}" style="--real:${h};--c:${COLOURS[colours[i]]}">
        <div class="outline"></div>
        <div class="blocks"></div>
        <div class="head">${['closed', 'happy'].map((p) => `<img class="${p}" src="../monster-feeder/art/m${cast[i] + 1}-${p}.webp?v=1" alt="" draggable="false">`).join('')}</div>
        <div class="tag">${h}</div>
      </div>`,
    )
    .join('');
}

// Draws the blocks. `to` is the tower that just got one, so it can pop in.
function render(to = -1) {
  towers.now.forEach((n, i) => {
    const el = towerEls()[i];
    el.style.setProperty('--n', n);
    el.querySelector('.blocks').innerHTML = Array.from({ length: n }, (_, k) => `<div class="block${i === to && k === n - 1 ? ' fresh' : ''}"></div>`).join('');
  });
}

function renderSum() {
  const box = `<span class="box active">${entry || '&nbsp;'}</span>`;
  $('sum').innerHTML = phase === 'level' ? '<span>Make them all the same!</span>' : `<span>How tall?</span>${box}`;
  $('pad').classList.toggle('off', phase !== 'answer');
}

// ---- Moving blocks ----

function towerAt(x, y) {
  for (const el of towerEls()) {
    const r = el.getBoundingClientRect();
    if (x >= r.left && x <= r.right && y >= r.top - 20 && y <= r.bottom + 20) return Number(el.dataset.i);
  }
  return -1;
}

function moved(to) {
  sound.pop();
  render(to);
  if (towers.isLevel) startAnswer();
}

row.addEventListener('pointerdown', (e) => {
  const el = e.target.closest('.tower');
  if (!el || drag || phase !== 'level') return;
  e.preventDefault();
  const from = Number(el.dataset.i);
  const block = el.querySelector('.block:last-child');
  if (!block) return;
  const r = block.getBoundingClientRect();
  drag = { id: e.pointerId, from, el, block, x: e.clientX, y: e.clientY, midX: r.left + r.width / 2, midY: r.top + r.height / 2, far: false };
});

document.addEventListener('pointermove', (e) => {
  if (e.pointerId !== drag?.id) return;
  if (!drag.far) {
    if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < TAP_PX) return;
    drag.far = true;
    drag.block.classList.remove('fresh');
    drag.block.classList.add('held');
    drag.el.classList.add('holding');
    drag.el.style.setProperty('--n', towers.now[drag.from] - 1); // the head drops onto the next block
  }
  drag.block.style.transform = `translate(${e.clientX - drag.midX}px, ${e.clientY - drag.midY}px) scale(1.12)`;
  const over = towerAt(e.clientX, e.clientY);
  towerEls().forEach((el, i) => el.classList.toggle('target', i === over && i !== drag.from));
});

function letGo(e) {
  if (e.pointerId !== drag?.id) return;
  const { from, far, el } = drag;
  drag = null;
  el.classList.remove('holding');
  for (const t of towerEls()) t.classList.remove('target');
  let to = -1;
  if (e.type === 'pointerup') {
    if (!far) {
      to = towers.moveToShortest(from);
    } else {
      const over = towerAt(e.clientX, e.clientY);
      if (towers.move(from, over)) to = over;
    }
  }
  if (to >= 0) moved(to);
  else render(); // puts the block back
}
document.addEventListener('pointerup', letGo);
document.addEventListener('pointercancel', letGo);

// ---- Answering ----

function startAnswer() {
  phase = 'answer';
  entry = '';
  renderSum();
  sound.ding();
  say('All the same! How tall?');
}

// ---- Rounds ----

function renderTop() {
  $('starCount').textContent = progress.stars;
  $('levelNow').textContent = progress.level;
  $('easier').disabled = progress.level === 1;
  $('harder').disabled = progress.level === MAX_LEVEL;
}

function newRound(given = null) {
  const last = problem;
  for (let i = 0; i < 6; i++) {
    problem = given ?? makeProblem(progress.level);
    if (!last || !sameHeights(problem.heights, last.heights)) break;
  }
  towers = new Towers(problem.heights);
  drag = null;
  entry = '';
  phase = 'level';
  setScene();
  render();
  renderSum();
  renderTop();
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

setUpMusic($('music'), ['../shared/music/wander.mp3', '../shared/music/town.mp3']);
onSpeech(wake);

if (new URLSearchParams(location.search).has('debug')) {
  // For testing: add ?debug to the address, then window.__towers.start(1, [6, 4, 2]).
  window.__towers = {
    get phase() { return phase; },
    get problem() { return problem; },
    get towers() { return towers; },
    get stars() { return progress.stars; },
    start(level, heights) {
      progress.setLevel(level);
      const total = heights.reduce((a, b) => a + b);
      newRound({ ...makeProblem(level), heights, total, average: total / heights.length });
    },
  };
}

if (player) $('who').append(avatar(player), player.name);
newRound();
