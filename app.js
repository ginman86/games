// Word Mirror: the browser side. Camera, listening, the spelling animation,
// read-back and effects. Word rules and timings live in words.js.
import { CONFIG, cleanWords, describeWord, parseNames, pickWord, WordQueue } from './words.js';
import { Parrot } from './parrot.js';

const $ = (id) => document.getElementById(id);
const cam = $('cam');
const wordEl = $('word');
const emojiEl = $('emoji');
const startBtn = $('start');
const noticeEl = $('notice');
const effectsEl = $('effects');
const statusEl = $('status');
const stageEl = $('stage');
const modeBtn = $('mode');
const voicesEl = $('voices');

// 'spell' spells words on screen; 'parrot' plays his own voice back.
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

  for (const span of letters) {
    span.classList.add('in');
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
  if (mode !== 'spell' || !('speechSynthesis' in window)) return Promise.resolve();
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
  rec.interimResults = false;
  rec.lang = CONFIG.lang;
  rec.onstart = () => {
    running = true;
    starting = false;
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
      if (!event.results[i].isFinal) continue;
      if (enqueue(event.results[i][0].transcript)) refreshStatus();
      else flashThinking();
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
    if (errored && ++errorCount >= 3) {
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
  if (mode !== 'spell') return;
  wantListening = true;
  tryStart();
}

function stopListening() {
  wantListening = false;
  if (!rec) return;
  // stop() still delivers a word he was halfway through; abort() would lose it.
  if (running) rec.stop();
  else if (starting) rec.abort();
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

const EFFECTS = {
  rain: { emoji: ['💧'], minMs: 900, maxMs: 1400, drift: 0 },
  snow: { emoji: ['❄️'], minMs: 2800, maxMs: 3600, drift: 12 },
  balloon: { emoji: ['🎈'], minMs: 2500, maxMs: 3500, drift: 6 },
  confetti: { emoji: ['🎉', '🎊', '⭐'], minMs: 1800, maxMs: 3000, drift: 10 },
};

function playEffect(effect) {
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
      p.className = `p p-${effect}`;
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
  parrotState = state;
  refreshStatus();
});
let switching = false;

async function setMode(next) {
  if (next === mode || switching) return;
  switching = true;
  if (next === 'parrot') {
    mode = 'parrot';
    stopListening();
    if ('speechSynthesis' in window) speechSynthesis.cancel();
    while (queue.next() !== undefined); // forget words still waiting
    skipHold?.();
    wordEl.replaceChildren();
    emojiEl.textContent = '';
    stageEl.hidden = true;
    voicesEl.hidden = false;
    modeBtn.textContent = '🔤';
    modeBtn.setAttribute('aria-label', 'Spelling mode');
    parrotState = 'asleep';
    statusEl.hidden = false;
    refreshStatus();
    try {
      await parrot.start();
    } catch {
      showNotice('Allow the microphone for this page, then reload.');
    }
  } else {
    parrot.stop();
    mode = 'spell';
    stageEl.hidden = false;
    voicesEl.hidden = true;
    modeBtn.textContent = '🦜';
    modeBtn.setAttribute('aria-label', 'Parrot mode');
    statusEl.hidden = !Recognition;
    refreshStatus();
    startListening();
  }
  switching = false;
}

modeBtn.addEventListener('click', () => setMode(mode === 'spell' ? 'parrot' : 'spell'));

voicesEl.addEventListener('click', (event) => {
  const button = event.target.closest('button[data-voice]');
  if (!button) return;
  parrot.setVoice(button.dataset.voice);
  for (const b of voicesEl.querySelectorAll('button')) b.setAttribute('aria-pressed', String(b === button));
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
  modeBtn.hidden = false;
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
    const each = testWords.split(',');
    // Each comma-separated piece is one burst; spaced out so the short queue is not overrun.
    each.forEach((burst, i) => setTimeout(() => enqueue(burst), i * 100));
  }
});
