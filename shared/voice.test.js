import { test } from 'node:test';
import assert from 'node:assert/strict';

// A pretend browser: enough of one for voice.js and audio.js to run.
const spoken = []; // what the computer's own voice said
const played = []; // the recordings that were started
const handlers = {};
const fetches = []; // recordings asked for, to be answered by each test

class Output {
  currentTime = 0;
  state = 'running';
  destination = {};
  createBufferSource() {
    return { connect() {}, stop() {}, start() { played.push(this.buffer.name); } };
  }
  resume() { return Promise.resolve(); }
}
class Decoder {
  decodeAudioData(data, done) { done({ name: data, duration: 1 }); }
}
globalThis.window = {
  AudioContext: Output,
  OfflineAudioContext: Decoder,
  speechSynthesis: { speaking: false, pending: false, cancel() {}, speak(u) { spoken.push(u.text); } },
};
globalThis.SpeechSynthesisUtterance = class { constructor(text) { this.text = text; } };
globalThis.document = { hidden: false, addEventListener(type, fn) { (handlers[type] ??= []).push(fn); } };
globalThis.fetch = (url) => new Promise((answer) => {
  const name = String(url).match(/voice\/(.+)\.m4a/)[1];
  fetches.push({ name, arrive: () => answer({ ok: true, arrayBuffer: async () => name }), fail: () => answer({ ok: false, status: 404 }) });
});

const soon = (ms = 0) => new Promise((done) => setTimeout(done, ms));
const fire = (type) => (handlers[type] ?? []).forEach((fn) => fn({}));
async function tap() {
  fire('pointerdown');
  fire('pointerup');
  await soon(200);
}
// A fresh copy of the voice each time; the sound output is shared, as on a page.
let copy = 0;
let last = null;
async function open(game, load = (voice) => voice.loadVoice(game)) {
  last?.hush(); // the copy before must not answer this test's taps
  spoken.length = played.length = fetches.length = 0;
  const voice = last = await import(`./voice.js?copy=${++copy}`);
  load(voice);
  return voice;
}
async function arrive(...names) {
  for (const f of fetches) if (!names.length || names.includes(f.name)) f.arrive();
  await soon();
}

test('before the first tap a recorded line is held, not said in the other voice', async () => {
  const voice = await open('pizza-party');
  await arrive();
  voice.say('How will you cut the pizza?');
  await soon(200);
  assert.deepEqual(spoken, []);
  assert.deepEqual(played, []);
  assert.equal(voice.voiceState(), 'waiting');
});

test('a line with no recording is said at once in the other voice', async () => {
  const voice = await open('pizza-party');
  await arrive();
  voice.say('Hello there!');
  assert.deepEqual(spoken, ['Hello there!']);
});

test('a held line whose recording will not load is said in the other voice', async () => {
  const voice = await open('pizza-party');
  voice.say('How will you cut the pizza?');
  assert.deepEqual(spoken, []);
  fetches.find((f) => f.name === 'how-will-you-cut-the-pizza').fail();
  await soon();
  assert.deepEqual(spoken, ['How will you cut the pizza?']);
});

test('hush drops a held line', async () => {
  const voice = await open('pizza-party');
  await arrive();
  voice.say('How will you cut the pizza?');
  assert.equal(voice.voiceState(), 'waiting');
  voice.hush();
  assert.equal(voice.voiceState(), 'idle');
});

// From here on the page has been tapped, so there is a sound output.

test('the first tap plays the newest held line from its recording', async () => {
  const voice = await open('monster-towers');
  await arrive();
  voice.say('Where will they be level?');
  voice.say('Now make them all the same!');
  await tap();
  assert.deepEqual(played, ['now-make-them-all-the-same']);
  assert.deepEqual(spoken, []);
});

test('after a tap, a line waits for its recording to arrive', async () => {
  const voice = await open('pizza-party');
  voice.say('Share them out!');
  assert.deepEqual(spoken, []);
  await arrive('how-will-you-cut-the-pizza');
  assert.deepEqual(played, []);
  await arrive('share-them-out');
  assert.deepEqual(played, ['share-them-out']);
});

test('once loaded, recorded lines play straight away', async () => {
  const voice = await open('pizza-party');
  await arrive();
  voice.say("It won't share out evenly! Try another cut.");
  assert.deepEqual(played, ['it-wont-share-out-evenly', 'try-another-cut']);
  assert.deepEqual(spoken, []);
});

test('a line for every game plays from its recording in a game with no voice of its own', async () => {
  const voice = await open(null, (v) => v.loadEverywhere());
  assert.deepEqual(fetches.map((f) => f.name), ['challenge-unlocked']);
  await arrive();
  voice.say('Challenge unlocked!');
  assert.deepEqual(played, ['challenge-unlocked']);
  assert.deepEqual(spoken, []);
});

test('a game with a voice of its own also has the lines for every game', async () => {
  const voice = await open('monster-picnic');
  assert.ok(fetches.some((f) => f.name === 'challenge-unlocked'));
  voice.loadEverywhere(); // asked for again: not fetched twice
  assert.equal(fetches.filter((f) => f.name === 'challenge-unlocked').length, 1);
});
