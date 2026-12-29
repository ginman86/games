// The browser side of Monster Towers: the towers, the door and the voice.
// The rules live in towers.js.

import { MAX_LEVEL, MAX_HEIGHT, makeProblem, sameHeights, Towers, fits, doorOrder, judgeGuess } from './towers.js?v=1';
import { Progress } from '../shared/progress.js?v=1';
import { Profiles, deviceStorage } from '../shared/profiles.js?v=4';
import { orChallenge } from '../shared/unlock.js?v=1';
import { avatar } from '../shared/avatar.js?v=1';
import { setUpMusic } from '../shared/music.js?v=3';
import { say, hush, onSpeech, loadVoice } from '../shared/voice.js?v=5';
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
const NEXT_ROUND_MS = 3600;
const AUTO_LEVEL_MS = 350;
const calm = matchMedia('(prefers-reduced-motion: reduce)');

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

// 'guess' (sliding the line), 'level' (moving blocks), 'answer' (typing how
// tall), 'watch' (the computer is levelling to show the answer), 'door'
// (seeing who fits), 'party'
let phase = 'level';
let problem = null;
let towers = null;
let entry = '';
let drag = null; // the block being dragged; only one at a time
let guess = 0; // where the line is, or 0 on levels without one
let sliding = null; // the finger moving the line
let firstTry = true;
let levelUp = false; // whether this round's answer moved up a level
let told = false; // whether the end of the round is on show
let timer = 0;
let show = 0; // raised to stop a door scene that is still running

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

const lesson = () => `The average is ${problem.average}. Not everybody fits!`;

function renderSum() {
  const typing = phase === 'answer';
  const box = phase === 'door' || phase === 'party' ? `<span class="box right">${problem.average}</span>` : `<span class="box${typing ? ' active' : ''}">${(typing && entry) || '&nbsp;'}</span>`;
  const adding = problem.heights.join(' + ');
  let html;
  if (problem.sumFirst) html = `<span>(${adding}) ÷ ${problem.heights.length} =</span>${box}`;
  else if (phase === 'guess') html = '<span>Where will they be level?</span>';
  else if (phase === 'level') html = '<span>Make them all the same!</span>';
  else if (phase === 'answer') html = `<span>How tall?</span>${box}`;
  else html = `<span>Average height</span>${box}`;
  $('sum').innerHTML = html;
  $('sum').classList.toggle('long', problem.sumFirst);
  // At the end of a round, what it showed takes over, with the sum for it.
  const ending = told || phase === 'party';
  const sums = problem.sumFirst
    ? `<span>(${adding}) ÷ ${problem.heights.length} = ${problem.average}</span>`
    : `<span>${adding} = ${problem.total}</span><span>${problem.total} ÷ ${problem.heights.length} = ${problem.average}</span>`;
  $('sum').hidden = ending;
  $('fact').hidden = !ending;
  $('fact').innerHTML = `<strong>${lesson()}</strong><div>${sums}</div>`;
  $('pad').classList.toggle('off', phase !== 'answer' && phase !== 'guess');
  $('pad').classList.toggle('tick', phase === 'guess');
}

function renderLines(showReal = false) {
  $('line').hidden = !guess;
  $('line').style.setProperty('--at', guess);
  $('line').firstElementChild.textContent = guess;
  $('realLine').hidden = !showReal;
  $('realLine').style.setProperty('--at', problem.average);
}

// ---- Guessing ----

function slide(e) {
  const floor = towerEls()[0].querySelector('.blocks').getBoundingClientRect().bottom;
  const block = towerEls()[0].querySelector('.block').getBoundingClientRect().height;
  const at = Math.min(MAX_HEIGHT, Math.max(1, Math.round((floor - e.clientY) / block)));
  if (at === guess) return;
  guess = at;
  sound.tap();
  renderLines();
}

$('stage').addEventListener('pointerdown', (e) => {
  if (phase === 'door') return skipDoor();
  if (phase !== 'guess' || sliding !== null) return;
  sliding = e.pointerId;
  slide(e);
});
document.addEventListener('pointermove', (e) => {
  if (phase === 'guess' && e.pointerId === sliding) slide(e);
});
for (const type of ['pointerup', 'pointercancel']) {
  document.addEventListener(type, (e) => {
    if (e.pointerId === sliding) sliding = null;
  });
}

// No guess is wrong, and nothing is said about it until the answer is known.
function lockGuess() {
  phase = 'level';
  sliding = null;
  sound.pop();
  renderSum();
  say('Now make them all the same!');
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

// The computer levels the towers, so the answer can be counted.
function watchLevel() {
  phase = 'watch';
  renderSum();
  timer = setInterval(() => {
    const step = towers.levelNext();
    if (step) {
      sound.tap();
      render(step.to);
      return;
    }
    clearInterval(timer);
    phase = 'answer';
    renderSum();
    hint();
  }, AUTO_LEVEL_MS);
}

function hint() {
  replay(towerEls()[0], 'pulse');
  say('Count one tower.');
}

function press(key) {
  if (phase === 'guess' && key === 'ok') return lockGuess();
  if (phase !== 'answer') return;
  if (key === 'ok') return check();
  sound.tap();
  if (key === 'back') entry = entry.slice(0, -1);
  else if (entry.length < 2) entry = (entry === '0' ? '' : entry) + key;
  renderSum();
}

function check() {
  if (!entry) return;
  const right = Number(entry) === problem.average;
  entry = '';
  if (right) return openDoor();
  firstTry = false;
  sound.nope();
  replay($('bubble'), 'shake');
  if (!towers.isLevel) return watchLevel();
  renderSum();
  hint();
}

// ---- The door ----

const wait = (ms) => new Promise((done) => setTimeout(done, ms));

// Moves something and leaves it where it ends up.
function glide(el, frames, ms) {
  el.animate(frames, { duration: ms, easing: 'ease-in-out', fill: 'forwards' });
  return wait(ms);
}

function setDoor(up) {
  $('door').classList.toggle('up', up);
  $('door').style.setProperty('--tall', problem.average);
  $('door').querySelector('.tag').textContent = problem.average;
}

// Everyone tries the door, shortest first. After each wait, `over()` says
// whether the round has moved on without this scene.
async function openDoor() {
  phase = 'door';
  const mine = ++show;
  const over = () => mine !== show;
  // The star is earned by the answer, so leaving during the door keeps it.
  levelUp = progress.record(firstTry) === 'up';
  save();
  renderTop();
  replay($('stars'), 'bump');
  sound.ding();
  renderSum();
  // An iPad may only let the voice start from a tap, and on this level the
  // tick can be the first one.
  if (problem.sumFirst) say('You got it!');

  if (guess) {
    const how = judgeGuess(guess, problem.average);
    renderLines(true);
    if (how !== 'far') say(how === 'exact' ? 'You got it!' : 'So close!');
    await wait(1500);
    if (over()) return;
    guess = 0;
    renderLines();
  }

  setDoor(true);
  towers = new Towers(problem.heights); // back to their real heights
  render();
  await wait(700);
  if (over()) return;

  const els = towerEls();
  // How far to the middle of the door, or to just outside it, in tower widths
  // (so turning the iPad is fine).
  const away = (el) => {
    const door = $('door').getBoundingClientRect();
    const r = el.getBoundingClientRect();
    return { inside: ((door.left + door.width / 2 - r.left - r.width / 2) / r.width) * 100, outside: ((door.left - r.right) / r.width) * 100 + 12 };
  };
  const go = (x, more = '') => `translateX(${x}%) ${more}`;
  const through = (el, x, squash = 1) => {
    el.classList.add('happy');
    el.style.zIndex = 9;
    if (calm.matches) return glide(el, [{ opacity: 1 }, { opacity: 0 }], 500);
    return glide(
      el,
      [
        { transform: go(0), opacity: 1 },
        { transform: go(x, `scaleY(${squash})`), opacity: 1, offset: 0.75 },
        { transform: go(x, `scale(0.8, ${squash * 0.8})`), opacity: 0 },
      ],
      900,
    );
  };
  const tooTall = [];
  for (const i of doorOrder(problem.heights)) {
    const el = els[i];
    const { inside, outside } = away(el);
    if (fits(problem.heights[i], problem.average)) {
      sound.pop();
      await through(el, inside);
    } else {
      tooTall.push([el, inside, problem.heights[i]]);
      el.style.zIndex = 9;
      if (!calm.matches) glide(el, [{ transform: go(0) }, { transform: go(outside) }], 450);
      await wait(430);
      if (over()) return;
      sound.nope();
      if (calm.matches) {
        await glide(el, [{ opacity: 1 }, { opacity: 0.4 }, { opacity: 1 }], 500);
      } else {
        await glide(
          el,
          [
            { transform: go(outside) },
            { transform: go(outside - 25, 'rotate(-9deg)') },
            { transform: go(outside - 45, 'rotate(6deg)') },
            { transform: go(0) },
          ],
          700,
        );
      }
      el.style.zIndex = '';
    }
    if (over()) return;
  }

  told = true;
  renderSum();
  say(lesson());
  await wait(1300);
  if (over()) return;
  // The tall ones duck, so nobody is left out. A head is 2.3 blocks high.
  sound.spit();
  await Promise.all(tooTall.map(([el, x, h]) => through(el, x, (problem.average + 2.3) / (h + 2.3))));
  if (over()) return;
  party();
}

function skipDoor() {
  // All in one go, so that one part cannot cut off the other.
  say(levelUp ? `${lesson()} Level up!` : lesson());
  const long = levelUp;
  levelUp = false;
  guess = 0;
  towers = new Towers(problem.heights);
  render();
  setDoor(true);
  party(long ? NEXT_ROUND_MS + 1400 : NEXT_ROUND_MS); // time to finish speaking
}

// ---- Rounds ----

function confetti() {
  if (calm.matches) return;
  const bits = ['🎉', '⭐', '🧱', '🚪', '✨'];
  for (let i = 0; i < 28; i++) {
    const s = document.createElement('span');
    s.textContent = bits[i % bits.length];
    s.style.left = `${Math.random() * 96}%`;
    $('fx').append(s);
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

// Puts everyone back in their places, whatever the door scene was doing.
function stopDoor() {
  show++;
  for (const el of towerEls()) {
    for (const a of el.getAnimations()) a.cancel();
    el.style.zIndex = '';
  }
}

function party(lasts = NEXT_ROUND_MS) {
  stopDoor();
  phase = 'party';
  renderSum();
  renderLines();
  scene.classList.add('party');
  confetti();
  sound.fanfare();
  if (levelUp) setTimeout(() => phase === 'party' && say('Level up!'), 2300);
  timer = setTimeout(() => orChallenge(profiles, () => newRound()), lasts);
}

function renderTop() {
  $('starCount').textContent = progress.stars;
  $('levelNow').textContent = progress.level;
  $('easier').disabled = progress.level === 1;
  $('harder').disabled = progress.level === MAX_LEVEL;
}

function newRound(given = null) {
  clearTimeout(timer);
  clearInterval(timer);
  stopDoor();
  const last = problem;
  for (let i = 0; i < 6; i++) {
    problem = given ?? makeProblem(progress.level);
    if (!last || !sameHeights(problem.heights, last.heights)) break;
  }
  towers = new Towers(problem.heights);
  drag = null;
  sliding = null;
  entry = '';
  firstTry = true;
  levelUp = false;
  told = false;
  guess = problem.guess ? 1 : 0;
  phase = problem.guess ? 'guess' : problem.sumFirst ? 'answer' : 'level';
  scene.classList.remove('party');
  setScene();
  setDoor(false);
  render();
  renderLines();
  renderSum();
  renderTop();
  if (problem.guess) say('Where will they be level?');
}

function stepLevel(by) {
  progress.setLevel(progress.level + by);
  save();
  hush();
  newRound();
}

$('pad').addEventListener('click', (e) => {
  const key = e.target.closest('button')?.dataset.key;
  if (key) press(key);
});
document.addEventListener('keydown', (e) => {
  const key = e.key >= '0' && e.key <= '9' ? e.key : { Backspace: 'back', Enter: 'ok' }[e.key];
  if (!key) return;
  e.preventDefault(); // or Enter would also press whichever button was tapped last
  press(key);
});
$('easier').addEventListener('click', () => stepLevel(-1));
$('harder').addEventListener('click', () => stepLevel(1));
// The size of a block: a head, ten blocks and a name tag fit from top to
// bottom; five towers and the door fit from side to side.
new ResizeObserver(([{ contentRect: r }]) => {
  scene.style.setProperty('--b', `${Math.min(r.height / 13.6, r.width / 17.2)}px`);
}).observe($('stage'));
// Stops the iPad scrolling the page during a drag.
document.addEventListener('touchmove', (e) => e.preventDefault(), { passive: false });

setUpMusic($('music'), ['../shared/music/wander.mp3', '../shared/music/town.mp3']);
onSpeech(wake);
loadVoice(STORE);

if (new URLSearchParams(location.search).has('debug')) {
  // For testing: add ?debug to the address, then window.__towers.start(1, [6, 4, 2]).
  window.__towers = {
    get phase() { return phase; },
    get problem() { return problem; },
    get towers() { return towers; },
    get guess() { return guess; },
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
