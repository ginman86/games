// The browser side of Pizza Party: the pizzas, the plates and the voice.
// The rules live in pizza.js.

import { MAX_LEVEL, CUTS, makeProblem, sameRound, judge, shareInWords, Party } from './pizza.js?v=1';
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
const table = $('table');
const guests = $('guests');

const STORE = 'pizza-party';
const MONSTERS = 8; // pictures shared with Monster Feeder
const DOUBLE_TAP_MS = 400; // the scissors sit where the cut buttons were, so a second tap is ignored
const TAP_PX = 10; // a finger that moves less than this was a tap
const NEXT_ROUND_MS = 4200;
const COMPARE_MS = 2600; // extra time to look at the two slices
const calm = matchMedia('(prefers-reduced-motion: reduce)');

// Progress is kept for whoever was picked on the home page (or for a guest).
// Everyone starts on level 1, whatever their age: later levels take cutting
// and sharing as known.
const profiles = new Profiles(deviceStorage());
const player = profiles.current();
const saved = profiles.progress(STORE);
const progress = new Progress(MAX_LEVEL, saved.level ?? 1, saved.stars);

function save() {
  profiles.saveProgress(STORE, { level: progress.level, stars: progress.stars });
}

// 'ask' (which slice is bigger), 'wholes' (dealing whole pizzas), 'cut'
// (choosing a cut), 'deal' (sharing the slices), 'answer', 'party'
let phase = 'cut';
let problem = null;
let party = null;
let note = ''; // what the monsters think of the sharing
let asking = 'top'; // the box being typed in: 'whole', 'top' or 'bottom'
let typed = { whole: '', top: '', bottom: '' };
let showCuts = false; // whether a whole pizza is on show as a hint
let drag = null; // the slice being dragged; only one at a time
let firstTry = true;
let timer = 0;
let swappedAt = -DOUBLE_TAP_MS; // when the buttons along the bottom last changed

function replay(el, name) {
  el.classList.remove(name);
  void el.offsetWidth; // lets the same animation run again
  el.classList.add(name);
}

// ---- Drawing ----

const fraction = (top, bottom) => `<span class="frac"><span>${top}</span><span>${bottom}</span></span>`;
const many = (n, thing) => `${n} ${thing}${n === 1 ? '' : 's'}`;

// Slice `s` of a pizza cut into `cut`: the whole picture, trimmed to a wedge
// and nudged outwards so the cuts show.
function slice(s, cut, more = '') {
  const angle = (part) => ((s + part) / cut) * 2 * Math.PI;
  const at = (a, r) => `${(50 + r * Math.sin(a)).toFixed(2)}% ${(50 - r * Math.cos(a)).toFixed(2)}%`;
  const rim = Array.from({ length: 13 }, (_, i) => at(angle(i / 12), 50.5));
  const mid = angle(0.5);
  return `<i class="slice ${more}" data-s="${s}" style="clip-path:polygon(50% 50%, ${rim.join(', ')});--dx:${(2.2 * Math.sin(mid)).toFixed(2)}%;--dy:${(-2.2 * Math.cos(mid)).toFixed(2)}%"></i>`;
}

const slices = (count, cut) => Array.from({ length: count }, (_, s) => slice(s, cut)).join('');
const head = (m) => ['closed', 'happy'].map((p) => `<img class="${p}" src="../monster-feeder/art/m${m}-${p}.webp?v=1" alt="" draggable="false">`).join('');

let cast = []; // which monster picture sits at each plate

function setGuests() {
  cast = Array.from({ length: MONSTERS }, (_, i) => i + 1).sort(() => Math.random() - 0.5);
  guests.innerHTML = party.plates.map((_, i) => `<div class="guest" data-i="${i}"><div class="mon">${head(cast[i])}</div><div class="plate"></div></div>`).join('');
}

function render() {
  let html;
  if (phase === 'ask') {
    const pair = [problem.monsters, problem.other].sort((a, b) => a - b);
    html = pair.map((n) => `<button class="card" data-n="${n}"><span class="pizza"><i class="slice"></i></span><span>for ${n} monsters</span><span class="heads">${Array.from({ length: n }, (_, i) => `<img src="../monster-feeder/art/m${i + 1}-closed.webp?v=1" alt="">`).join('')}</span></button>`).join('');
  } else if (phase === 'party' && problem.other) {
    const pair = [problem.monsters, problem.other].sort((a, b) => a - b);
    html = pair.map((n) => `<div class="pizza empty">${slice(0, n)}<span class="label">${fraction(1, n)}</span></div>`).join('');
  } else if (party.cut) {
    html = showCuts
      ? `<div class="pizza hint">${slices(party.cut, party.cut)}</div>`
      : party.table.map((left, k) => `<div class="pizza empty" data-k="${k}">${left.map((there, s) => (there ? slice(s, party.cut) : '')).join('')}</div>`).join('');
  } else {
    html = Array.from({ length: party.pizzasLeft }, (_, k) => `<div class="pizza" data-k="${k}"><i class="slice"></i></div>`).join('');
  }
  table.innerHTML = html;
  table.dataset.phase = phase;

  party.plates.forEach((n, i) => {
    const plate = guests.children[i].querySelector('.plate');
    const parts = Array.from({ length: party.wholes }, () => '<div class="part whole"><i class="slice"></i></div>');
    for (let left = n; left > 0; left -= party.cut) parts.push(`<div class="part">${slices(Math.min(left, party.cut), party.cut)}</div>`);
    const room = Math.max(parts.length, problem.whole + 1);
    while (parts.length < room) parts.push('<div class="part"></div>');
    plate.style.setProperty('--across', room > 4 ? 3 : room > 1 ? 2 : 1);
    plate.innerHTML = parts.join('');
  });
  guests.hidden = phase === 'ask';
  guests.classList.toggle('party', phase === 'party');
  renderBubble();
  layout();
}

function renderBubble() {
  const box = (key) => `<span class="box${phase === 'answer' && asking === key ? ' active' : ''}" data-box="${key}">${typed[key] || '&nbsp;'}</span>`;
  const wholeOnes = problem.whole ? '<span class="and">and</span>' : '';
  let html;
  if (phase === 'ask') html = 'Which gives a bigger slice?';
  else if (phase === 'wholes') html = `<span class="two"><span>${many(problem.pizzas, 'pizza')} for ${many(problem.monsters, 'monster')}</span><span>Share out the whole ones first!</span></span>`;
  else if (phase === 'cut') html = problem.whole ? `${many(party.pizzasLeft, 'pizza')} left for ${many(problem.monsters, 'monster')}` : `${many(problem.pizzas, 'pizza')} for ${many(problem.monsters, 'monster')}`;
  else if (phase === 'deal') html = note || 'Share them out!';
  else if (phase === 'answer') html = `<span>Each one got</span>${problem.whole ? box('whole') + wholeOnes : ''}${fraction(box('top'), box('bottom'))}`;
  else {
    const share = `${problem.whole || ''}${fraction(problem.top, problem.bottom)}`;
    const same = Number(typed.bottom) === problem.bottom ? '' : `<small>${fraction(typed.top, typed.bottom)} is the same as ${fraction(problem.top, problem.bottom)}</small>`;
    html = `<span>${problem.pizzas} ÷ ${problem.monsters} =</span><span class="share">${share}</span>${same}`;
  }
  $('say').innerHTML = html;
  $('pad').classList.toggle('on', phase === 'answer');
  $('cuts').classList.toggle('on', phase === 'cut');
  $('again').classList.toggle('on', phase === 'deal');
}

// The biggest size at which `n` things fit in one or two rows. `tall` is how
// high each is for its width.
function fit(n, width, height, tall) {
  let best = { size: 0, across: n };
  for (const rows of [1, 2]) {
    const across = Math.ceil(n / rows);
    const size = Math.min((width / across) * 0.94, (height / rows / tall) * 0.95);
    if (size > best.size) best = { size, across };
  }
  return best;
}

function layout() {
  const { width, height } = $('stage').getBoundingClientRect();
  const put = (el, n, high, tall) => {
    const { size, across } = fit(n, width, high, tall);
    el.style.setProperty('--w', `${size}px`);
    el.style.maxWidth = `${across * size * 1.06}px`;
  };
  if (phase === 'ask') return put(table, 2, height, 1.75);
  put(table, table.children.length || 1, height * 0.4, 1);
  put(guests, party.plates.length, height * 0.59, 1.6);
}

// ---- Which gives a bigger slice? ----

// Nothing is said about the choice: the slices themselves show the answer.
table.addEventListener('click', (e) => {
  if (phase === 'ask' && e.target.closest('.card')) {
    sound.pop();
    startCut();
  } else if (phase === 'wholes' && e.target.closest('.pizza') && party.dealWhole()) {
    sound.pop();
    if (party.status === 'cut') startCut();
    else render();
  }
});

// ---- Cutting ----

function startCut() {
  phase = 'cut';
  swappedAt = performance.now();
  note = '';
  render();
  say(problem.whole ? 'Now cut what is left!' : 'How will you cut the pizza?');
}

for (const cut of CUTS) {
  const b = document.createElement('button');
  b.dataset.cut = cut;
  b.setAttribute('aria-label', `${cut} slices`);
  const lines = Array.from({ length: cut }, (_, i) => `<line x1="20" y1="20" x2="${(20 + 18 * Math.sin((i / cut) * 2 * Math.PI)).toFixed(1)}" y2="${(20 - 18 * Math.cos((i / cut) * 2 * Math.PI)).toFixed(1)}"/>`).join('');
  b.innerHTML = `<svg viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="18"/>${lines}</svg><span>${cut}</span>`;
  $('cuts').append(b);
}

const tooSoon = () => performance.now() - swappedAt < DOUBLE_TAP_MS;

$('cuts').addEventListener('click', (e) => {
  if (tooSoon()) return;
  const cut = Number(e.target.closest('button')?.dataset.cut);
  if (phase !== 'cut' || !party.cutInto(cut)) return;
  phase = 'deal';
  swappedAt = performance.now();
  sound.chomp();
  say('Share them out!');
  react();
});

$('again').addEventListener('click', () => {
  if (phase !== 'deal' || tooSoon()) return;
  drag = null;
  for (const g of guests.children) g.classList.remove('target');
  party.together();
  sound.spit();
  startCut();
});

// ---- Sharing out ----

// Draws the slices and says what the monsters think, if it has changed.
function react() {
  const before = note;
  note = { wont: "It won't share out evenly!", uneven: 'Not the same yet!' }[party.status] ?? '';
  render();
  if (party.status === 'fair') return startAnswer();
  if (note && note !== before) say(party.status === 'wont' ? `${note} Try another cut.` : `${note} Move a slice.`);
  const wont = party.status === 'wont';
  $('again').classList.toggle('look', wont);
  $('again').textContent = wont ? '✂️ Try another cut' : '✂️ Cut again';
}

function guestAt(x, y) {
  for (const el of guests.children) {
    const r = el.getBoundingClientRect();
    if (x >= r.left && x <= r.right && y >= r.top - 10 && y <= r.bottom + 10) return Number(el.dataset.i);
  }
  return -1;
}

table.addEventListener('pointerdown', (e) => {
  // A tap counts anywhere on a pizza, even where slices have gone.
  const pizza = e.target.closest('.pizza');
  if (!pizza || drag || phase !== 'deal') return;
  e.preventDefault();
  const el = e.target.closest('.slice');
  const r = pizza.getBoundingClientRect();
  const s = Number(el?.dataset.s);
  const mid = ((s + 0.5) / party.cut) * 2 * Math.PI;
  drag = {
    id: e.pointerId, el, s, k: Number(pizza.dataset.k), x: e.clientX, y: e.clientY, far: false,
    midX: r.left + r.width * (0.5 + 0.28 * Math.sin(mid)), midY: r.top + r.height * (0.5 - 0.28 * Math.cos(mid)),
  };
});

document.addEventListener('pointermove', (e) => {
  if (e.pointerId !== drag?.id) return;
  if (!drag.far && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < TAP_PX) return;
  drag.far = true;
  if (!drag.el) return;
  drag.el.classList.add('held');
  drag.el.style.transform = `translate(${e.clientX - drag.midX}px, ${e.clientY - drag.midY}px)`;
  const over = guestAt(e.clientX, e.clientY);
  [...guests.children].forEach((g, i) => g.classList.toggle('target', i === over));
});

function letGo(e) {
  if (e.pointerId !== drag?.id) return;
  const { k, s, far } = drag;
  drag = null;
  for (const g of guests.children) g.classList.remove('target');
  let done = false;
  if (e.type === 'pointerup') done = far ? party.give(k, s, guestAt(e.clientX, e.clientY)) : party.dealRound(k) || party.dealOne(k);
  if (!done) return render(); // puts the slice back
  sound.pop();
  react();
}
document.addEventListener('pointerup', letGo);
document.addEventListener('pointercancel', letGo);

// Tapping a slice on a plate puts one back on the table.
guests.addEventListener('click', (e) => {
  const guest = e.target.closest('.guest');
  if (phase !== 'deal' || drag || !guest || !e.target.closest('.slice') || e.target.closest('.whole')) return;
  if (!party.takeBack(Number(guest.dataset.i))) return;
  sound.tap();
  react();
});

// ---- Answering ----

function startAnswer() {
  phase = 'answer';
  asking = problem.whole ? 'whole' : 'top';
  typed = { whole: '', top: '', bottom: '' };
  render();
  sound.ding();
  say('How much did each one get?');
}

function press(key) {
  if (phase !== 'answer') return;
  if (key === 'ok') return check();
  sound.tap();
  const now = typed[asking];
  if (key === 'back') {
    if (!now && asking === 'bottom') asking = 'top';
    else typed[asking] = now.slice(0, -1);
  } else if (now.length < 2) {
    typed[asking] = (now === '0' ? '' : now) + key;
  }
  renderBubble();
}

function miss(selector, words) {
  firstTry = false;
  sound.nope();
  render();
  replay($('bubble'), 'shake');
  const el = document.querySelector(selector);
  if (el) replay(el, 'pulse');
  say(words);
}

function check() {
  if (!typed[asking]) return;
  if (asking === 'whole') {
    if (Number(typed.whole) !== problem.whole) {
      typed.whole = '';
      return miss('.guest .plate', 'Count the whole pizzas.');
    }
    asking = 'top';
    sound.ding();
    return renderBubble();
  }
  if (asking === 'top') {
    asking = 'bottom';
    sound.tap();
    return renderBubble();
  }
  const how = judge(problem, party.cut, Number(typed.top), Number(typed.bottom));
  if (how === 'right') return celebrate();
  typed.top = typed.bottom = '';
  asking = 'top';
  if (how === 'bottom') {
    showCuts = true; // a whole pizza, to count its slices
    return miss('.pizza.hint', 'How many slices make a whole pizza?');
  }
  miss('.guest .plate', 'Count the slices on one plate.');
}

// ---- Rounds ----

function confetti() {
  if (calm.matches) return;
  const bits = ['🎉', '⭐', '🍕', '🎈', '✨'];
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

function celebrate() {
  phase = 'party';
  const levelUp = progress.record(firstTry) === 'up';
  save();
  render();
  renderTop();
  replay($('stars'), 'bump');
  confetti();
  sound.fanfare();
  // All in one go, so that one part cannot cut off another.
  say([`Everyone gets ${shareInWords(problem)}!`, problem.other && 'Fewer monsters, bigger slices!', levelUp && 'Level up!'].filter(Boolean).join(' '));
  timer = setTimeout(() => orChallenge(profiles, () => newRound()), NEXT_ROUND_MS + (problem.other ? COMPARE_MS : 0));
}

function renderTop() {
  $('starCount').textContent = progress.stars;
  $('levelNow').textContent = progress.level;
  $('easier').disabled = progress.level === 1;
  $('harder').disabled = progress.level === MAX_LEVEL;
}

function newRound(given = null) {
  clearTimeout(timer);
  const last = problem;
  for (let i = 0; i < 12; i++) {
    problem = given ?? makeProblem(progress.level);
    if (given || !last || !sameRound(problem, last)) break;
  }
  party = new Party(problem);
  drag = null;
  note = '';
  showCuts = false;
  firstTry = true;
  typed = { whole: '', top: '', bottom: '' };
  phase = problem.other ? 'ask' : party.status;
  setGuests();
  render();
  renderTop();
  say({ ask: 'Which gives a bigger slice?', wholes: 'Share out the whole ones first!', cut: 'How will you cut the pizza?' }[phase]);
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
  if (phase !== 'answer') return; // so the other buttons work from a keyboard
  const key = e.key >= '0' && e.key <= '9' ? e.key : { Backspace: 'back', Enter: 'ok' }[e.key];
  if (!key) return;
  e.preventDefault(); // or Enter would also press whichever button was tapped last
  press(key);
});
$('easier').addEventListener('click', () => stepLevel(-1));
$('harder').addEventListener('click', () => stepLevel(1));
new ResizeObserver(layout).observe($('stage'));
// Stops the iPad scrolling the page during a drag.
document.addEventListener('touchmove', (e) => e.preventDefault(), { passive: false });

setUpMusic($('music'), ['../shared/music/town.mp3', '../shared/music/wander.mp3']);
onSpeech(wake);
loadVoice(STORE);

if (new URLSearchParams(location.search).has('debug')) {
  // For testing: add ?debug to the address, then window.__pizza.start(3, 3, 4).
  window.__pizza = {
    get phase() { return phase; },
    get problem() { return problem; },
    get party() { return party; },
    get stars() { return progress.stars; },
    start(level, pizzas, monsters, other = 0) {
      progress.setLevel(level);
      let p;
      do p = makeProblem(level); while (p.pizzas !== pizzas || p.monsters !== monsters);
      newRound({ ...p, other: other || p.other });
    },
  };
}

if (player) $('who').append(avatar(player), player.name);
newRound();
