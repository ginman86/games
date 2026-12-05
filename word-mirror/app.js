// Word Mirror: the browser side. Camera, listening, the spelling animation,
// read-back and effects. Word rules and timings live in words.js.
import {
  Challenge, CONFIG, cleanWords, describeWord, parseNames, pickWord, PICTURE_WORDS, WordQueue, WordStream,
} from './words.js?v=8';
import * as sound from './sound.js?v=8';
import '../shared/nozoom.js?v=1';
import { Parrot } from './parrot.js?v=8';
import { FaceFilters } from './faces.js?v=8';

const $ = (id) => document.getElementById(id);
const cam = $('cam');
const wordEl = $('word');
const emojiEl = $('emoji');
const startBtn = $('start');
const noticeEl = $('notice');
const effectsEl = $('effects');
const statusEl = $('status');
const stageEl = $('stage');
const modesEl = $('modes');
const filtersEl = $('filters');
const facesEl = $('faces');
const loadingEl = $('loading');
const starsEl = $('stars');
const starCountEl = $('starCount');
const voicesEl = $('voices');
const tossEl = $('toss');

// 'spell' spells one word at a time; 'parrot' plays his own voice back;
// 'face' draws filters on faces (both also throw every word on screen);
// 'quiz' shows a picture and waits for him to say what it is.
let mode = 'spell';

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const rand = (min, max) => min + Math.random() * (max - min);

function showNotice(text) {
  noticeEl.textContent = text;
  noticeEl.hidden = false;
}

// ---- The listening indicator ----

// 👂 listening (wiggles while it hears a voice), 🔊 the computer is talking,
// 🤔 heard something but found no word worth spelling, 😴 not listening.
const STATUS = { listening: '👂', hearing: '👂', speaking: '🔊', thinking: '🤔', asleep: '😴' };
let speaking = false;
let thinkingTimer = null;

function setStatus(state) {
  statusEl.textContent = STATUS[state];
  statusEl.className = state;
}

let parrotState = 'asleep';

function refreshStatus() {
  clearTimeout(thinkingTimer);
  if (mode === 'parrot') setStatus(parrotState === 'playing' ? 'speaking' : parrotState);
  else setStatus(speaking ? 'speaking' : running ? 'listening' : 'asleep');
}

function flashThinking() {
  if (speaking) return;
  clearTimeout(thinkingTimer);
  setStatus('thinking');
  thinkingTimer = setTimeout(refreshStatus, 1200);
}

// ---- The queue and the show loop ----

// Special names come from the address (?names=sam,alex) so they are not in the code.
const names = [...CONFIG.names, ...parseNames(location.search)];

const queue = new WordQueue(CONFIG.queueMax);
let wake = null;
let skipHold = null;
let showing = null;
let lastQueued = null;

// One burst of speech puts at most one word on screen: the most interesting one.
// Returns false when the burst had no word worth showing.
function enqueue(transcript) {
  if (mode !== 'spell') return true;
  const word = pickWord(cleanWords(transcript, names), names);
  if (!word) return false;
  // Repeating the word that is on screen or next in line does not queue it twice.
  if (word === showing || (queue.length > 0 && word === lastQueued)) return true;
  lastQueued = word;
  queue.push(word);
  wake?.();
  skipHold?.();
  return true;
}

async function showLoop() {
  for (;;) {
    const word = queue.next();
    if (word === undefined) {
      await new Promise((resolve) => { wake = resolve; });
      wake = null;
      continue;
    }
    showing = word;
    await showWord(describeWord(word, names));
    showing = null;
  }
}

async function showWord(desc) {
  const letters = Array.from(desc.text).map((ch) => {
    const span = document.createElement('span');
    span.className = 'letter';
    span.textContent = ch;
    return span;
  });
  emojiEl.textContent = '';
  emojiEl.classList.remove('in');
  wordEl.style.setProperty('--n', letters.length);
  wordEl.style.setProperty('--scale', { big: 1.4, tiny: 0.5 }[desc.size] ?? 1);
  wordEl.style.setProperty('--fill', desc.color ?? '#fff');
  wordEl.style.setProperty('--stroke', desc.color === '#212121' ? '#fff' : '#111');
  // All letters take their place at once, hidden, so the word does not slide
  // sideways as each one lands.
  wordEl.replaceChildren(...letters);

  for (const [i, span] of letters.entries()) {
    span.classList.add('in');
    sound.blip(i);
    await sleep(CONFIG.letterMs);
  }
  for (const span of letters) {
    span.classList.add('lit');
    await sleep(CONFIG.highlightMs);
    span.classList.remove('lit');
  }
  if (mode !== 'spell') return; // switched to parrot mode part-way through
  if (desc.emoji) {
    emojiEl.textContent = desc.emoji;
    emojiEl.classList.add('in');
  }
  if (desc.effect) playEffect(desc.effect);
  sound.fanfare();
  await sleep(450);
  await sayWord(desc.text);
  // Hold the finished word, but move on early when he has said something new.
  await sleep(CONFIG.minHoldMs);
  if (queue.length === 0) {
    await Promise.race([
      sleep(CONFIG.holdMs - CONFIG.minHoldMs),
      new Promise((resolve) => { skipHold = resolve; }),
    ]);
    skipHold = null;
  }
}

// ---- Read-back ----

function sayWord(text) {
  if (mode === 'parrot' || !('speechSynthesis' in window)) return Promise.resolve();
  return new Promise((resolve) => {
    stopListening(); // so the page does not hear itself
    speaking = true;
    refreshStatus();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = CONFIG.lang;
    utterance.rate = 0.8;
    const silly = Math.random() < CONFIG.sillyChance;
    utterance.pitch = silly ? (Math.random() < 0.5 ? 2 : 0.3) : 1.1;
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      speaking = false;
      refreshStatus();
      startListening();
      resolve();
    };
    utterance.onend = finish;
    utterance.onerror = finish;
    const timer = setTimeout(() => {
      speechSynthesis.cancel();
      finish();
    }, 4000);
    speechSynthesis.speak(utterance);
  });
}

// ---- Listening ----

const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
const RETRY_MIN_MS = 250;
const RETRY_MAX_MS = 5000;
let rec = null;
let wantListening = false;
let running = false;
let starting = false;
let errorCount = 0;
let refused = false;
let errored = false;
let retryMs = RETRY_MIN_MS;

function setUpListening() {
  rec = new Recognition();
  rec.continuous = true;
  rec.interimResults = true; // parrot mode throws words up as he speaks
  rec.lang = CONFIG.lang;
  rec.onstart = () => {
    running = true;
    starting = false;
    stream.reset();
    refreshStatus();
  };
  rec.onspeechstart = () => {
    if (running && !speaking) setStatus('hearing');
  };
  rec.onspeechend = () => {
    if (statusEl.className === 'hearing') refreshStatus();
  };
  rec.onresult = (event) => {
    retryMs = RETRY_MIN_MS;
    errorCount = 0;
    noticeEl.hidden = true;
    for (let i = event.resultIndex; i < event.results.length; i++) {
      hear(event.results[i][0].transcript, event.results[i].isFinal, i);
    }
  };
  rec.onerror = (event) => {
    if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
      refused = true;
      showNotice('Allow the microphone for this page, then reload.');
    } else if (event.error !== 'no-speech' && wantListening) {
      // Includes 'aborted', which is what a second open tab causes.
      errored = true;
    }
  };
  rec.onend = () => {
    running = false;
    starting = false;
    refreshStatus();
    if (refused) return;
    // Outside spelling mode the words are a bonus, so trouble hearing them is not announced.
    if (errored && ++errorCount >= 3 && mode === 'spell') {
      showNotice('The page cannot hear. Check the microphone and the internet, and close other tabs of this page.');
    }
    if (!wantListening) {
      errored = false;
      return;
    }
    // Chrome ends recognition after a silence: start again straight away.
    // After a real error, wait, and wait longer each time it repeats.
    let delay = 0;
    if (errored) {
      delay = retryMs;
      retryMs = Math.min(retryMs * 2, RETRY_MAX_MS);
      errored = false;
    }
    setTimeout(tryStart, delay);
  };
}

// Acts on something the recogniser heard. isFinal is false for a live guess
// that may still change; index numbers the results within one listening session.
function hear(transcript, isFinal, index) {
  const words = cleanWords(transcript, names);
  if (mode === 'quiz') {
    if (challenge.matches(words)) quizReveal(true);
  } else if (mode === 'spell') {
    if (!isFinal) return;
    if (enqueue(transcript)) refreshStatus();
    else flashThinking();
  } else {
    stream.next(index, words, isFinal).forEach(tossWord);
    if (mode === 'face' && isFinal) {
      const word = pickWord(words, names);
      if (word) faces.offerWord(describeWord(word, names));
    }
  }
}

function tryStart() {
  if (!rec || !wantListening || refused || running || starting) return;
  starting = true;
  try {
    rec.start();
  } catch {
    starting = false;
  }
}

function startListening() {
  if (mode === 'parrot' && parrotState === 'playing') return;
  wantListening = true;
  tryStart();
}

// drop = true throws away anything half-heard, instead of waiting for it.
function stopListening(drop = false) {
  wantListening = false;
  if (!rec) return;
  // stop() still delivers a word he was halfway through; abort() loses it.
  if (running && !drop) rec.stop();
  else if (running || starting) rec.abort();
}

// ---- Camera ----

async function startCamera() {
  try {
    cam.srcObject = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user' } });
  } catch {
    // No camera or it was refused: the words still work on the plain background.
  }
}

// ---- Effects ----

// anim names a CSS animation where it differs from the effect's own name.
const EFFECTS = {
  rain: { emoji: ['💧'], minMs: 900, maxMs: 1400, drift: 0 },
  snow: { emoji: ['❄️'], minMs: 2800, maxMs: 3600, drift: 12 },
  balloon: { emoji: ['🎈'], minMs: 2500, maxMs: 3500, drift: 6 },
  confetti: { emoji: ['🎉', '🎊', '⭐'], minMs: 1800, maxMs: 3000, drift: 10 },
  bubbles: { emoji: ['🫧'], minMs: 2600, maxMs: 3600, drift: 8, anim: 'balloon' },
  hearts: { emoji: ['❤️', '💖', '💕'], minMs: 2400, maxMs: 3400, drift: 6, anim: 'balloon' },
  stars: { emoji: ['⭐', '🌟', '✨'], minMs: 1800, maxMs: 3000, drift: 10, anim: 'confetti' },
  fireworks: { emoji: ['🎆', '🎇', '✨'], minMs: 900, maxMs: 1500, drift: 0, anim: 'burst' },
};

// Magic words that change the whole picture for a few seconds.
const SCREEN_EFFECTS = ['flip', 'spin', 'disco', 'night', 'zoom'];
let screenTimer = null;

function screenEffect(name) {
  clearTimeout(screenTimer);
  document.body.classList.remove(...SCREEN_EFFECTS.map((n) => `fx-${n}`));
  void document.body.offsetWidth; // so saying the same word twice starts it again
  document.body.classList.add(`fx-${name}`);
  screenTimer = setTimeout(() => document.body.classList.remove(`fx-${name}`), 6000);
  if (name === 'night') playEffect('stars');
}

function playEffect(effect) {
  if (SCREEN_EFFECTS.includes(effect)) return screenEffect(effect);
  const spec = EFFECTS[effect];
  if (!spec) return;
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const batch = [];
  for (let i = 0; i < (still ? 8 : 40); i++) {
    const p = document.createElement('span');
    p.textContent = spec.emoji[i % spec.emoji.length];
    p.style.left = `${rand(0, 94)}vw`;
    p.style.fontSize = `${rand(3, 7)}vw`;
    if (still) {
      p.className = 'p p-still';
      p.style.top = `${rand(5, 60)}vh`;
    } else {
      p.className = `p p-${spec.anim ?? effect}`;
      if (spec.anim === 'burst') p.style.top = `${rand(5, 65)}vh`;
      const duration = rand(spec.minMs, spec.maxMs);
      p.style.animationDuration = `${duration}ms`;
      p.style.animationDelay = `${rand(0, CONFIG.effectMs - duration)}ms`;
      p.style.setProperty('--dx', `${rand(-spec.drift, spec.drift)}vw`);
      p.style.setProperty('--rot', `${rand(-720, 720)}deg`);
    }
    batch.push(p);
  }
  effectsEl.append(...batch);
  setTimeout(() => batch.forEach((p) => p.remove()), CONFIG.effectMs);
}

// ---- Parrot mode ----

const parrot = new Parrot((state) => {
  const wasPlaying = parrotState === 'playing';
  parrotState = state;
  refreshStatus();
  if (mode !== 'parrot') return;
  // While his voice plays back, the word listener is off so it does not
  // write down the playback as if he had said it again.
  if (state === 'playing') stopListening(true);
  else if (wasPlaying) startListening();
});

// ---- Words thrown on screen in parrot and face modes ----

// Tapping a flying word pops it.
function popWord(el) {
  const box = el.getBoundingClientRect();
  const x = box.left + box.width / 2;
  const y = box.top + box.height / 2;
  el.remove();
  sound.pop();
  const bits = ['💥', '✨', '✨', '✨', '✨', '✨'].map((char, i) => {
    const bit = document.createElement('span');
    bit.className = 'bit';
    bit.textContent = char;
    bit.style.left = `${x}px`;
    bit.style.top = `${y}px`;
    const angle = (i / 5) * 2 * Math.PI;
    const reach = i === 0 ? 0 : rand(8, 14);
    const frames = [
      { transform: 'translate(-50%, -50%) scale(0.3)', opacity: 1 },
      { transform: `translate(-50%, -50%) translate(${Math.cos(angle) * reach}vw, ${Math.sin(angle) * reach}vw) scale(${i === 0 ? 1.8 : 1})`, opacity: 0 },
    ];
    bit.animate(frames, { duration: 450, easing: 'ease-out', fill: 'both' }).onfinish = () => bit.remove();
    return bit;
  });
  tossEl.append(...bits);
}

const stream = new WordStream();
const TOSS_COLORS = ['#ffffff', '#ffe14d', '#ff8a65', '#4dd0e1', '#aed581', '#f48fb1', '#ce93d8'];
const TOSS_MAX = 14;

function tossWord(word) {
  const desc = describeWord(word, names);
  const el = document.createElement('span');
  el.className = 'toss';
  el.textContent = desc.emoji ? `${desc.text} ${desc.emoji}` : desc.text;
  el.style.color = desc.color ?? TOSS_COLORS[Math.floor(Math.random() * TOSS_COLORS.length)];
  if (desc.color === '#212121') el.style.setProperty('--stroke', '#fff');
  const special = desc.emoji || desc.effect || desc.color;
  const size = rand(5, 8) * (special ? 1.4 : 1) * ({ big: 1.6, tiny: 0.5 }[desc.size] ?? 1);
  el.style.fontSize = `min(${size}vw, ${90 / Array.from(el.textContent).length * 1.6}vw)`;
  tossEl.append(el);
  sound.pop();
  el.addEventListener('pointerdown', () => popWord(el), { once: true });
  while (tossEl.children.length > TOSS_MAX) tossEl.firstChild.remove();
  if (desc.effect) playEffect(desc.effect);

  // Thrown up from the bottom middle, hangs for a moment, then drops away.
  const x = rand(-34, 34); // vw from the centre
  const y = rand(-80, -38); // vh up from the bottom
  const tilt = rand(-18, 18);
  const at = (dx, dy, scale, turn) => `translate(-50%, 0) translate(${dx}vw, ${dy}vh) scale(${scale}) rotate(${turn}deg)`;
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const frames = still
    ? [
        { transform: at(x, y, 1, 0), opacity: 0 },
        { transform: at(x, y, 1, 0), opacity: 1, offset: 0.1 },
        { transform: at(x, y, 1, 0), opacity: 1, offset: 0.85 },
        { transform: at(x, y, 1, 0), opacity: 0 },
      ]
    : [
        { transform: at(0, 0, 0.2, tilt * -3), opacity: 0, easing: 'cubic-bezier(0.2, 0.9, 0.3, 1)' },
        { transform: at(x, y - 4, 1.15, tilt), opacity: 1, offset: 0.14 },
        { transform: at(x, y, 1, tilt), opacity: 1, offset: 0.22 },
        { transform: at(x, y + 1.5, 1, tilt * 0.6), opacity: 1, offset: 0.78, easing: 'ease-in' },
        { transform: at(x * 1.1, 30, 0.9, tilt * 4), opacity: 0 },
      ];
  el.animate(frames, { duration: 3800, fill: 'both' }).onfinish = () => el.remove();
}
const faces = new FaceFilters(cam, facesEl, {
  fallbackWord() {
    const text = PICTURE_WORDS[Math.floor(Math.random() * PICTURE_WORDS.length)];
    return { text, emoji: describeWord(text).emoji };
  },
  onEvent(event) {
    if (event.type === 'eat') sound.chomp();
    if (event.type === 'done') {
      sound.fanfare();
      playEffect('confetti');
      sayWord(event.word);
    }
  },
});

// ---- Say what you see ----

const challenge = new Challenge();
let quizTimers = [];
let quizBusy = false;
let stars = 0;

function quizClearTimers() {
  quizTimers.forEach(clearTimeout);
  quizTimers = [];
}

// Shows the current picture with a blank for each letter of its word.
function quizShow() {
  quizClearTimers();
  quizBusy = false;
  const { word, emoji } = challenge.current;
  const letters = Array.from(word).map((ch) => {
    const span = document.createElement('span');
    span.className = 'letter';
    span.textContent = ch;
    return span;
  });
  wordEl.style.setProperty('--n', letters.length + 1);
  wordEl.style.setProperty('--scale', 0.8);
  wordEl.style.setProperty('--fill', '#fff');
  wordEl.style.setProperty('--stroke', '#111');
  wordEl.replaceChildren(...letters);
  emojiEl.textContent = emoji;
  emojiEl.classList.remove('in');
  void emojiEl.offsetWidth;
  emojiEl.classList.add('in');
  quizTimers.push(
    setTimeout(() => {
      letters[0].classList.add('in'); // a hint: the first letter
      sound.blip(0);
    }, 10000),
    setTimeout(() => quizReveal(false), 30000),
  );
}

// Fills in the word, with a star if he said it, then moves to the next picture.
async function quizReveal(won) {
  if (quizBusy || mode !== 'quiz') return;
  quizBusy = true;
  quizClearTimers();
  const { word } = challenge.current;
  if (won) {
    stars++;
    starCountEl.textContent = stars;
    sound.ding();
    playEffect('confetti');
  }
  for (const [i, span] of [...wordEl.children].entries()) {
    if (!span.classList.contains('in')) {
      span.classList.add('in');
      sound.blip(i);
      await sleep(180);
    }
  }
  await sleep(300);
  if (mode !== 'quiz') return;
  await sayWord(word);
  await sleep(1500);
  if (mode !== 'quiz') return;
  challenge.next();
  quizShow();
}

// Tapping the picture gives the answer and moves on.
emojiEl.addEventListener('click', () => quizReveal(false));
let switching = false;

function showModeUi() {
  for (const b of modesEl.querySelectorAll('button')) b.setAttribute('aria-pressed', String(b.dataset.mode === mode));
  stageEl.hidden = mode !== 'spell' && mode !== 'quiz';
  stageEl.classList.toggle('quizzing', mode === 'quiz');
  starsEl.hidden = mode !== 'quiz';
  voicesEl.hidden = mode !== 'parrot';
  filtersEl.hidden = mode !== 'face';
  facesEl.hidden = mode !== 'face';
  statusEl.hidden = mode !== 'parrot' && !Recognition;
}

async function setMode(next) {
  if (next === mode || switching) return;
  switching = true;

  // Leave the old mode.
  if (mode === 'parrot') parrot.stop();
  if (mode === 'face') faces.stop();
  if (mode === 'quiz') quizClearTimers();
  if (mode === 'spell' || mode === 'quiz') {
    if ('speechSynthesis' in window) speechSynthesis.cancel();
    while (queue.next() !== undefined); // forget words still waiting
    skipHold?.();
    wordEl.replaceChildren();
    emojiEl.textContent = '';
  }
  tossEl.replaceChildren();

  // Enter the new one. Every mode listens for words; parrot pauses that while it plays.
  mode = next;
  sound.setMuted(mode === 'parrot'); // so the effects are not recorded with his voice
  if (mode === 'quiz') quizShow();
  parrotState = 'asleep';
  showModeUi();
  refreshStatus();
  startListening();
  try {
    if (mode === 'parrot') await parrot.start();
    if (mode === 'face') {
      loadingEl.hidden = false; // the face tracker is a big download the first time
      await faces.start();
    }
  } catch {
    showNotice(
      mode === 'parrot'
        ? 'Allow the microphone for this page, then reload.'
        : 'The face filters could not load. Check the internet connection.',
    );
  }
  loadingEl.hidden = true;
  switching = false;
}

function pressOne(group, button) {
  for (const b of group.querySelectorAll('button')) b.setAttribute('aria-pressed', String(b === button));
}

modesEl.addEventListener('click', (event) => {
  const button = event.target.closest('button[data-mode]');
  if (button) setMode(button.dataset.mode);
});

voicesEl.addEventListener('click', (event) => {
  const button = event.target.closest('button[data-voice]');
  if (!button) return;
  parrot.setVoice(button.dataset.voice);
  pressOne(voicesEl, button);
});

filtersEl.addEventListener('click', (event) => {
  const button = event.target.closest('button[data-filter]');
  if (!button) return;
  faces.setFilter(button.dataset.filter);
  pressOne(filtersEl, button);
});

// ---- Start ----

// For checking the page without a microphone: ?say=dog,rain,hippopotamus
const testWords = new URLSearchParams(location.search).get('say');

if (!Recognition) {
  showNotice('Open this page in Chrome on a computer, or in Safari on an iPad or iPhone.');
  if (!testWords) startBtn.hidden = true;
}

startBtn.addEventListener('click', () => {
  startBtn.hidden = true;
  modesEl.hidden = false;
  sound.unlock();
  // iPad and iPhone only allow speech that begins with a tap, so start a silent one now.
  if ('speechSynthesis' in window) speechSynthesis.speak(new SpeechSynthesisUtterance(''));
  startCamera();
  if (Recognition) {
    statusEl.hidden = false;
    refreshStatus();
    setUpListening();
    startListening();
  }
  showLoop();
  if (testWords) {
    window.__parrot = parrot; // lets a test feed it sound without a microphone
    window.__toss = tossWord;
    window.__faces = faces;
    window.__hear = hear;
    const each = testWords.split(',');
    // Each comma-separated piece is one burst; spaced out so the short queue is not overrun.
    each.forEach((burst, i) => setTimeout(() => enqueue(burst), i * 100));
  }
});
