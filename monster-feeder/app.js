// The browser side of Monster Feeder: the screen, the dragging and the voice.
// The rules live in game.js.

import { MAX_LEVEL, makeProblem, Progress, Feeding, supply, groupSize } from './game.js?v=7';
import * as sound from './sound.js?v=7';
import { Profiles, deviceStorage, startLevel } from '../shared/profiles.js?v=1';
import { avatar } from '../shared/avatar.js?v=1';
import { setUpMusic } from '../shared/music.js?v=2';
import { say, onSpeech, voiceState } from '../shared/voice.js?v=1';

const $ = (id) => document.getElementById(id);
const monster = $('monster');
const tray = $('tray');

const STORE = 'monster-feeder';
const NEXT_MONSTER_MS = 3200;
const SIGNS = { '+': '+', '-': '−', '*': '×' };

// Progress is kept for whoever was picked on the home page (or for a guest).
const profiles = new Profiles(deviceStorage());
const player = profiles.current();
const saved = profiles.progress(STORE);
const progress = new Progress(saved.level ?? startLevel(player?.age, MAX_LEVEL), saved.stars);

function save() {
  profiles.saveProgress(STORE, { level: progress.level, stars: progress.stars });
}

let phase = 'sum'; // 'sum' (typing the answer), 'feed' (dragging apples), 'party'
let problem = null;
let feeding = null;
let entry = '';
let firstTry = true;
let holding = 0; // apples being dragged right now
let nextTimer = 0;

function replay(el, name) {
  el.classList.remove(name);
  void el.offsetWidth; // lets the same animation run again
  el.classList.add(name);
}

// ---- The monster ----

const MONSTERS = 8; // art/m1-closed.webp ... art/m8-happy.webp
let monsterNow = 0;

// Each monster is three pictures stacked up: mouth closed, mouth open and
// cheering. The styles show one at a time.
function drawMonster() {
  let n;
  do n = 1 + Math.floor(Math.random() * MONSTERS); while (n === monsterNow);
  monsterNow = n;
  monster.innerHTML = ['closed', 'open', 'happy']
    .map((pose) => `<img class="${pose}" src="art/m${n}-${pose}.webp?v=1" alt="" draggable="false">`)
    .join('') + '<div class="mouth"></div>';
  monster.className = '';
  replay(monster, 'arrive');
}

function showMouth() {
  monster.classList.toggle('open', holding > 0);
}

function chew() {
  monster.classList.add('open');
  setTimeout(showMouth, 180);
}

// ---- The sum ----

function renderSum(right = false) {
  const box = `<span class="box${right ? ' right' : ''}">${right ? problem.answer : entry || '&nbsp;'}</span>`;
  const part = (key) => (problem.missing === key ? box : `<span>${problem[key]}</span>`);
  const sign = SIGNS[problem.op];
  $('sum').innerHTML = `${part('a')}<span>${sign}</span>${part('b')}<span>=</span>${part('result')}`;
  $('sum').classList.toggle('long', `${problem.a}${problem.b}${problem.result}`.length > 4);
}

// A number drawn as things to count: dots up to 20, rods of ten above that.
function blocks(n, second = false, crossed = 0) {
  const cls = second ? ' second' : '';
  const dots = (count, cross = 0) =>
    `<span class="dots${cls}">${Array.from({ length: count }, (_, i) => `<i${i >= count - cross ? ' class="x"' : ''}></i>`).join('')}</span>`;
  if (n <= 20) return dots(n, crossed);
  const tens = Math.floor(n / 10);
  return `<span class="rods${cls}">${'<b></b>'.repeat(tens)}</span>${n % 10 ? dots(n % 10) : ''}`;
}

function showHint() {
  const { a, b, op, result, missing } = problem;
  let html;
  if (op === '*') {
    // Rows of dots: 6 x 7 is six rows of seven.
    html = `<span class="dots array${result > 50 ? ' small' : ''}" style="grid-template-columns: repeat(${b}, 1fr)">${'<i></i>'.repeat(result)}</span>`;
  } else if (op === '-' && a <= 20) html = blocks(a, false, b);
  else if (missing === 'b') html = `${blocks(a)}<span>+</span><span>❓</span><span>=</span>${blocks(result, true)}`;
  else html = `${blocks(a)}<span>${SIGNS[op]}</span>${blocks(b, true)}`;
  $('hint').innerHTML = html;
  $('hint').hidden = false;
}

function press(key) {
  if (phase !== 'sum') return;
  if (key === 'ok') return check();
  sound.tap();
  if (key === 'back') entry = entry.slice(0, -1);
  else if (entry.length < 3) entry = (entry === '0' ? '' : entry) + key;
  renderSum();
}

function check() {
  if (!entry) return;
  if (Number(entry) === problem.answer) return startFeeding();
  firstTry = false;
  entry = '';
  sound.nope();
  replay($('bubble'), 'shake');
  replay(monster, 'shake');
  renderSum();
  showHint();
}

// ---- Feeding ----

function food(amount) {
  const el = document.createElement('div');
  el.className = amount > 1 ? 'food crate fresh' : 'food fresh';
  el.dataset.amount = amount;
  if (amount > 1) {
    // A stack: its apples in two rows, with the number on a label.
    el.style.gridTemplateColumns = `repeat(${Math.ceil(amount / 2)}, 1fr)`;
    el.innerHTML = `${'<span>🍎</span>'.repeat(amount)}<b>${amount}</b>`;
  } else {
    el.textContent = '🍎';
  }
  el.addEventListener('pointerdown', grab);
  return el;
}

function startFeeding() {
  phase = 'feed';
  feeding = new Feeding(problem.answer);
  sound.ding();
  renderSum(true);
  $('hint').hidden = true;
  const group = groupSize(problem);
  const { crates, apples } = supply(feeding.target, group);
  tray.replaceChildren(
    ...Array.from({ length: crates }, () => food(group)),
    ...Array.from({ length: apples }, () => food(1)),
  );
  $('want').textContent = `${feeding.target} 🍎`;
  $('pad').hidden = true;
  $('feed').hidden = false;
  $('count').textContent = '0';
  $('count').hidden = false;
  say(feeding.target === 1 ? 'One apple, please!' : `${feeding.target} apples, please!`);
}

function sendHome(el) {
  el.classList.remove('held');
  el.classList.add('back');
  el.style.transform = '';
  el.move = { x: 0, y: 0 };
}

function overMonster(x, y) {
  const r = $('monsterWrap').getBoundingClientRect();
  const pad = r.width * 0.12;
  return x > r.left - pad && x < r.right + pad && y > r.top - pad && y < r.bottom + pad;
}

function grab(e) {
  const el = e.currentTarget;
  if (phase !== 'feed' || el.classList.contains('held') || el.classList.contains('flying')) return;
  e.preventDefault();
  try {
    el.setPointerCapture(e.pointerId); // keeps the drag alive when the finger leaves the apple
  } catch {
    // The pointer has already gone; the drag just ends early.
  }
  el.classList.remove('back', 'fresh');
  el.classList.add('held');
  el.move = { x: 0, y: 0 };
  let moved = false;
  holding++;
  showMouth();

  const move = (ev) => {
    if (ev.pointerId !== e.pointerId) return;
    el.move = { x: ev.clientX - e.clientX, y: ev.clientY - e.clientY };
    if (Math.hypot(el.move.x, el.move.y) > 10) moved = true;
    el.style.transform = `translate(${el.move.x}px, ${el.move.y}px) scale(1.15)`;
  };
  const drop = (ev) => {
    if (ev.pointerId !== e.pointerId) return;
    el.removeEventListener('pointermove', move);
    el.removeEventListener('pointerup', drop);
    el.removeEventListener('pointercancel', drop);
    holding--;
    showMouth();
    // A drag must end on the monster; a plain tap sends the apple there too.
    const fed = ev.type === 'pointerup' && (moved ? overMonster(ev.clientX, ev.clientY) : true);
    if (fed) offer(el);
    else sendHome(el);
  };
  el.addEventListener('pointermove', move);
  el.addEventListener('pointerup', drop);
  el.addEventListener('pointercancel', drop);
}

// Flies the apple into the mouth, then finds out whether the monster wants it.
async function offer(el) {
  el.classList.remove('held');
  el.classList.add('flying');
  const mouth = monster.querySelector('.mouth').getBoundingClientRect();
  const r = el.getBoundingClientRect();
  const x = el.move.x + mouth.left + mouth.width / 2 - (r.left + r.width / 2);
  const y = el.move.y + mouth.top + mouth.height / 2 - (r.top + r.height / 2);
  monster.classList.add('open');
  const from = el.style.transform || 'none';
  const to = `translate(${x}px, ${y}px) scale(0.3)`;
  await el.animate([{ transform: from }, { transform: to }], { duration: 220, easing: 'ease-in' }).finished.catch(() => {});
  el.classList.remove('flying');

  const result = phase === 'feed' ? feeding.feed(Number(el.dataset.amount)) : 'toomuch';
  if (result === 'toomuch') {
    if (phase === 'feed') {
      sound.spit();
      replay(monster, 'shake');
      say('Too many!');
    }
    el.style.transform = to;
    void el.offsetWidth;
    sendHome(el);
    showMouth();
    return;
  }
  el.classList.add('gone');
  el.style.transform = '';
  el.move = { x: 0, y: 0 };
  sound.chomp();
  chew();
  $('count').textContent = feeding.eaten;
  replay($('count'), 'bump');
  say(String(feeding.eaten));
  if (result === 'done') party();
  else refill();
}

// Puts the single apples back if he has used them all up.
function refill() {
  const singles = [...tray.querySelectorAll('.food:not(.crate)')];
  if (singles.some((el) => !el.classList.contains('gone'))) return;
  for (const el of singles) {
    el.classList.remove('gone', 'back');
    replay(el, 'fresh');
  }
}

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
  const change = progress.record(firstTry);
  save();
  renderTop();
  replay($('stars'), 'bump');
  monster.classList.remove('open', 'shake');
  monster.classList.add('dance');
  confetti();
  setTimeout(sound.burp, 350);
  setTimeout(sound.fanfare, 900);
  setTimeout(() => say(change === 'up' ? 'Yum yum! Level up!' : 'Yum yum!'), 1100);
  nextTimer = setTimeout(newRound, NEXT_MONSTER_MS);
}

// ---- Rounds ----

function renderTop() {
  $('starCount').textContent = progress.stars;
  $('levelNow').textContent = progress.level;
  $('easier').disabled = progress.level === 1;
  $('harder').disabled = progress.level === MAX_LEVEL;
}

function newRound() {
  clearTimeout(nextTimer);
  const last = problem;
  for (let i = 0; i < 6; i++) {
    problem = makeProblem(progress.level);
    if (!last || problem.a !== last.a || problem.b !== last.b || problem.op !== last.op) break;
  }
  phase = 'sum';
  feeding = null;
  entry = '';
  firstTry = true;
  holding = 0;
  $('hint').hidden = true;
  $('count').hidden = true;
  $('feed').hidden = true;
  $('pad').hidden = false;
  tray.replaceChildren();
  drawMonster();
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
document.addEventListener('pointerdown', sound.unlock, true);
document.addEventListener('keydown', (e) => {
  const key = e.key >= '0' && e.key <= '9' ? e.key : { Backspace: 'back', Enter: 'ok' }[e.key];
  if (!key) return;
  e.preventDefault(); // or Enter would also press whichever button was tapped last
  press(key);
});
// Stops the iPad pinching, scrolling or selecting during a drag.
document.addEventListener('gesturestart', (e) => e.preventDefault());
document.addEventListener('touchmove', (e) => e.preventDefault(), { passive: false });

const music = setUpMusic($('music'), ['../shared/music/town.mp3', '../shared/music/wander.mp3']);
onSpeech(() => {
  sound.unlock();
  music.wake();
});

if (new URLSearchParams(location.search).has('debug')) {

  // A small readout for tracking down sound problems: add ?debug to the address.
  const box = document.createElement('div');
  box.style.cssText = 'position:fixed;left:1vw;bottom:1vh;z-index:9;padding:4px 8px;border-radius:6px;background:rgba(0,0,0,.7);color:#fff;font:500 13px system-ui';
  document.body.append(box);
  setInterval(() => {
    box.textContent = `music: ${music.state()} | effects: ${sound.state()} | voice: ${voiceState()}`;
  }, 400);
  window.__mf = { get problem() { return problem; }, get phase() { return phase; }, get feeding() { return feeding; } };
}

if (player) $('who').append(avatar(player), player.name);
newRound();
