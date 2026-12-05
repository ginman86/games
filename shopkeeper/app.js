// The browser side of Shopkeeper: the shelf, the receipt, the coins and the
// voice. The rules live in shop.js.

import { MAX_LEVEL, basketSize, makeShelf, paidWith, coinsFor, Till, money, sayMoney, countUp } from './shop.js?v=5';
import { Progress } from '../shared/progress.js?v=1';
import * as sound from './sound.js?v=5';
import { Profiles, deviceStorage, startLevel } from '../shared/profiles.js?v=1';
import { avatar } from '../shared/avatar.js?v=1';
import { setUpMusic } from '../shared/music.js?v=2';
import { say as speak, onSpeech, voiceState } from '../shared/voice.js?v=1';

const $ = (id) => document.getElementById(id);

const STORE = 'shopkeeper';
const NEXT_CUSTOMER_MS = 3200;

// Progress is kept for whoever was picked on the home page (or for a guest).
const profiles = new Profiles(deviceStorage());
const player = profiles.current();
const saved = profiles.progress(STORE);
const progress = new Progress(MAX_LEVEL, saved.level ?? startLevel(player?.age, MAX_LEVEL), saved.stars);

function save() {
  profiles.saveProgress(STORE, { level: progress.level, stars: progress.stars });
}

// 'pick' (filling the basket), 'total' and 'change' (typing an answer),
// 'pay' (dragging coins), 'done'
let phase = 'pick';
let basket = [];
let total = 0;
let note = 0; // what the customer pays with on the change levels
let change = 0;
let till = null;
let entry = '';
let firstTry = true;
let timer = 0;

const say = (text) => speak(text, 1.15);

function replay(el, name) {
  el.classList.remove(name);
  void el.offsetWidth; // lets the same animation run again
  el.classList.add(name);
}

function show(shown) {
  for (const id of ['shelf', 'receipt', 'drop', 'basket', 'pad', 'purse']) $(id).hidden = !shown.includes(id);
}

// ---- Dragging ----

// Lets `el` be dragged, or tapped, into `zone`. `canGrab` says whether it may
// move right now; `arrive` is called when it lands and returns false to send
// it back.
function draggable(el, zone, canGrab, arrive) {
  el.move = { x: 0, y: 0 };
  el.addEventListener('pointerdown', (e) => {
    if (!canGrab() || el.classList.contains('held') || el.classList.contains('flying')) return;
    e.preventDefault();
    try {
      el.setPointerCapture(e.pointerId); // keeps the drag alive when the finger leaves it
    } catch {
      // The pointer has already gone; the drag just ends early.
    }
    el.classList.remove('back', 'fresh');
    el.classList.add('held');
    zone.classList.add('open');
    let moved = false;

    const move = (ev) => {
      if (ev.pointerId !== e.pointerId) return;
      el.move = { x: ev.clientX - e.clientX, y: ev.clientY - e.clientY };
      if (Math.hypot(el.move.x, el.move.y) > 10) moved = true;
      el.style.transform = `translate(${el.move.x}px, ${el.move.y}px) scale(1.12)`;
    };
    const drop = (ev) => {
      if (ev.pointerId !== e.pointerId) return;
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerup', drop);
      el.removeEventListener('pointercancel', drop);
      zone.classList.remove('open');
      // A drag must end on the zone; a plain tap sends the thing there too.
      const r = zone.getBoundingClientRect();
      const pad = Math.min(r.width, r.height) * 0.2;
      const over = ev.clientX > r.left - pad && ev.clientX < r.right + pad && ev.clientY > r.top - pad && ev.clientY < r.bottom + pad;
      if (ev.type === 'pointerup' && (!moved || over)) land(el, zone, arrive);
      else sendHome(el);
    };
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', drop);
    el.addEventListener('pointercancel', drop);
  });
}

function sendHome(el) {
  el.classList.remove('held');
  el.classList.add('back');
  el.style.transform = '';
  el.move = { x: 0, y: 0 };
}

async function land(el, zone, arrive) {
  el.classList.remove('held');
  el.classList.add('flying');
  const z = zone.getBoundingClientRect();
  const r = el.getBoundingClientRect();
  const x = el.move.x + z.left + z.width / 2 - (r.left + r.width / 2);
  const y = el.move.y + z.top + z.height / 2 - (r.top + r.height / 2);
  const to = `translate(${x}px, ${y}px) scale(0.5)`;
  await el.animate([{ transform: el.style.transform || 'none' }, { transform: to }], { duration: 220, easing: 'ease-in' }).finished.catch(() => {});
  el.classList.remove('flying');
  if (arrive(el)) {
    el.classList.add('gone');
    el.style.transform = '';
    el.move = { x: 0, y: 0 };
  } else {
    el.style.transform = to;
    void el.offsetWidth;
    sendHome(el);
  }
}

// ---- Picking ----

function renderSlots() {
  $('slots').innerHTML = Array.from({ length: basketSize(progress.level) }, (_, i) => {
    const item = basket[i];
    return item
      ? `<div class="slot full"><span class="pic">${item.emoji}</span><span class="tag">${money(item.price)}</span></div>`
      : '<div class="slot"></div>';
  }).join('');
}

function pick(item) {
  if (phase !== 'pick' || basket.length >= basketSize(progress.level)) return false;
  basket.push(item);
  sound.pop();
  say(`${item.name}. ${sayMoney(item.price)}.`);
  renderSlots();
  if (basket.length === basketSize(progress.level)) {
    phase = 'wait';
    timer = setTimeout(startTotal, 1100);
  }
  return true;
}

// ---- The receipt and the sums ----

function box(mine, solved, value) {
  if (solved) return `<span class="box right">${money(value)}</span>`;
  return `<span class="box">${mine && entry ? money(Number(entry)) : '&nbsp;'}</span>`;
}

function renderReceipt() {
  const typedTotal = phase !== 'total';
  let html = basket.map((i) => `<div class="row"><span>${i.emoji}</span><span>${money(i.price)}</span></div>`).join('');
  html += `<div class="row sum"><small>Total</small>${box(phase === 'total', typedTotal, total)}</div>`;
  if (note && typedTotal) {
    html += `<div class="row"><small>Paid 💵</small><span>${money(note)}</span></div>`;
    html += `<div class="row sum"><small>Change</small>${box(phase === 'change', phase !== 'change', change)}</div>`;
  }
  $('rows').innerHTML = html;
}

// A number drawn as things to count: dots up to 20, rods of ten above that.
function blocks(n) {
  const dots = (count) => `<span class="dots">${'<i></i>'.repeat(count)}</span>`;
  if (n <= 20) return dots(n);
  return `<span class="rods">${'<b></b>'.repeat(Math.floor(n / 10))}</span>${n % 10 ? dots(n % 10) : ''}`;
}

function showHint() {
  let html;
  if (phase === 'change') {
    // Count up from the price to the money paid.
    html = countUp(total, note).map(money).join(' ➜ ');
  } else if (basket.some((i) => i.price >= 100)) {
    // Dollars and cents apart.
    html = `<span class="line">$ &nbsp; ${basket.map((i) => Math.floor(i.price / 100)).join(' + ')}</span>
      <span class="line">¢ &nbsp; ${basket.map((i) => i.price % 100).join(' + ')}</span>`;
  } else {
    html = basket.map((i) => blocks(i.price)).join('<span>+</span>');
  }
  $('hint').innerHTML = html;
  $('hint').hidden = false;
}

function startTotal() {
  total = basket.reduce((sum, i) => sum + i.price, 0);
  note = paidWith(progress.level);
  change = note ? note - total : 0;
  phase = 'total';
  entry = '';
  $('hint').hidden = true;
  renderReceipt();
  show(['receipt', 'pad']);
  say('How much is that?');
}

function press(key) {
  if (phase !== 'total' && phase !== 'change') return;
  if (key === 'ok') return check();
  sound.tap();
  if (key === 'back') entry = entry.slice(0, -1);
  else if (entry.length < 3) entry = (entry === '0' ? '' : entry) + key;
  renderReceipt();
}

function check() {
  if (!entry) return;
  const right = Number(entry) === (phase === 'total' ? total : change);
  entry = '';
  if (!right) {
    firstTry = false;
    sound.nope();
    replay($('receipt'), 'shake');
    renderReceipt();
    showHint();
    return;
  }
  sound.ding();
  $('hint').hidden = true;
  if (phase === 'total' && note) {
    // The customer hands over a note; now work out the change.
    phase = 'change';
    renderReceipt();
    say(`${sayMoney(total)}. Here is ${sayMoney(note)}. How much change?`);
  } else if (phase === 'total') {
    startPaying(total, '💰', `${sayMoney(total)}, please!`);
  } else {
    startPaying(change, '🤲', `${sayMoney(change)} change, please!`);
  }
}

// ---- Paying ----

function coin(value) {
  const el = document.createElement('div');
  el.className = `coin v${value} fresh`;
  el.textContent = value === 100 ? '$1' : `${value}¢`;
  draggable(el, $('drop'), () => phase === 'pay', () => pay(el, value));
  return el;
}

function startPaying(target, icon, words) {
  phase = 'pay';
  till = new Till(target);
  renderReceipt();
  $('dropIcon').textContent = icon;
  $('amount').textContent = money(0);
  $('purse').replaceChildren(
    ...coinsFor(progress.level, target).map(({ value, count }) => {
      const stack = document.createElement('div');
      stack.className = 'stack';
      stack.append(...Array.from({ length: count }, () => coin(value)));
      return stack;
    }),
  );
  show(['receipt', 'drop', 'purse']);
  say(words);
}

function pay(el, value) {
  if (phase !== 'pay') return false;
  const result = till.add(value);
  if (result === 'toomuch') {
    sound.spit();
    replay($('drop'), 'shake');
    say('Too much!');
    return false;
  }
  sound.clink();
  $('amount').textContent = money(till.amount);
  replay($('amount'), 'bump');
  say(sayMoney(till.amount));
  if (result === 'done') {
    sold();
  } else {
    // Put a kind of coin back once he has used all of them.
    const stack = el.parentElement;
    const left = [...stack.children].some((c) => c !== el && !c.classList.contains('gone'));
    if (!left) setTimeout(() => {
      for (const c of stack.children) {
        c.classList.remove('gone', 'back');
        replay(c, 'fresh');
      }
    }, 250);
  }
  return true;
}

function confetti() {
  const fx = $('fx');
  const bits = ['🎉', '⭐', '🛍️', '💛', '✨'];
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

function sold() {
  phase = 'done';
  const moved = progress.record(firstTry);
  save();
  renderTop();
  replay($('stars'), 'bump');
  $('dropIcon').textContent = '🛍️';
  $('keeper').classList.add('happy');
  confetti();
  setTimeout(sound.kaching, 300);
  setTimeout(() => say(moved === 'up' ? 'Thank you! Level up!' : 'Thank you! Come again!'), 1100);
  timer = setTimeout(newRound, NEXT_CUSTOMER_MS);
}

// ---- Rounds ----

function renderTop() {
  $('starCount').textContent = progress.stars;
  $('levelNow').textContent = progress.level;
  $('easier').disabled = progress.level === 1;
  $('harder').disabled = progress.level === MAX_LEVEL;
}

function newRound() {
  clearTimeout(timer);
  phase = 'pick';
  $('keeper').classList.remove('happy');
  basket = [];
  till = null;
  entry = '';
  firstTry = true;
  $('shelf').replaceChildren(
    ...makeShelf(progress.level).map((item) => {
      const el = document.createElement('div');
      el.className = 'item fresh';
      el.innerHTML = `<span class="pic">${item.emoji}</span><span class="tag">${money(item.price)}</span>`;
      draggable(el, $('basket'), () => phase === 'pick', () => pick(item));
      return el;
    }),
  );
  renderSlots();
  renderTop();
  show(['shelf', 'basket']);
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

const music = setUpMusic($('music'), ['../shared/music/wander.mp3', '../shared/music/town.mp3']);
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

  window.__shop = {
    get phase() { return phase; },
    get total() { return total; },
    get change() { return change; },
    get till() { return till; },
  };
}

if (player) $('who').append(avatar(player), player.name);
newRound();
