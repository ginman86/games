// The browser side of Monster Feeder: the screen, the dragging and the voice.
// The rules live in game.js.

import { MAX_LEVEL, makeProblem, Progress, Feeding, supply, groupSize } from './game.js?v=3';
import * as sound from './sound.js?v=3';

const $ = (id) => document.getElementById(id);
const monster = $('monster');
const tray = $('tray');

const STORE = 'monster-feeder';
const NEXT_MONSTER_MS = 3200;
const SIGNS = { '+': '+', '-': '−', '*': '×' };

function load() {
  try {
    return JSON.parse(localStorage.getItem(STORE)) ?? {};
  } catch {
    return {};
  }
}

function save() {
  try {
    localStorage.setItem(STORE, JSON.stringify({ level: progress.level, stars: progress.stars }));
  } catch {
    // Private browsing: the stars just do not survive a reload.
  }
}

const saved = load();
const progress = new Progress(saved.level, saved.stars);

let phase = 'sum'; // 'sum' (typing the answer), 'feed' (dragging apples), 'party'
let problem = null;
let feeding = null;
let entry = '';
let firstTry = true;
let holding = 0; // apples being dragged right now
let nextTimer = 0;

function say(text) {
  const synth = window.speechSynthesis;
  if (!synth) return;
  synth.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = 'en-US';
  u.rate = 0.95;
  u.pitch = 1.2;
  synth.speak(u);
}

function replay(el, name) {
  el.classList.remove(name);
  void el.offsetWidth; // lets the same animation run again
  el.classList.add(name);
}

// ---- The monster ----

function drawMonster() {
  const hue = Math.floor(Math.random() * 360);
  const eyes = 1 + Math.floor(Math.random() * 3);
  const r = [0, 27, 21, 16][eyes];
  const xs = [[], [100], [70, 130], [56, 100, 144]][eyes];
  const body = `hsl(${hue} 70% 55%)`;
  const dark = `hsl(${hue} 70% 35%)`;
  const horns = Math.random() < 0.6
    ? `<path d="M50 56 L36 10 L80 36 Z" fill="${dark}"/><path d="M150 56 L164 10 L120 36 Z" fill="${dark}"/>`
    : `<circle cx="38" cy="44" r="18" fill="${dark}"/><circle cx="162" cy="44" r="18" fill="${dark}"/>`;
  const eyeDots = xs
    .map((x) => `<circle cx="${x}" cy="74" r="${r}" fill="#fff" stroke="#111" stroke-width="3"/>
      <circle class="pupil" cx="${x}" cy="77" r="${r * 0.45}" fill="#111"/>`)
    .join('');
  monster.innerHTML = `<svg viewBox="0 0 200 200">
    ${horns}
    <ellipse cx="62" cy="188" rx="24" ry="10" fill="${dark}"/><ellipse cx="138" cy="188" rx="24" ry="10" fill="${dark}"/>
    <path d="M100 22 C160 22 188 70 188 122 C188 172 150 190 100 190 C50 190 12 172 12 122 C12 70 40 22 100 22 Z" fill="${body}" stroke="#111" stroke-width="3"/>
    ${eyeDots}
    <g class="mouth">
      <ellipse cx="100" cy="142" rx="52" ry="34" fill="#3a0d1c" stroke="#111" stroke-width="3"/>
      <ellipse cx="100" cy="162" rx="28" ry="11" fill="#ff6b81"/>
      <path d="M68 116 l9 16 l9 -16 z M114 116 l9 16 l9 -16 z" fill="#fff"/>
    </g>
  </svg>`;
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

if (new URLSearchParams(location.search).has('debug')) {
  window.__mf = { get problem() { return problem; }, get phase() { return phase; }, get feeding() { return feeding; } };
}

newRound();
