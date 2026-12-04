import { test } from 'node:test';
import assert from 'node:assert/strict';
import { VoiceDetector } from './vad.js';

const RATE = 48000;
const CHUNK = 2048;

// A chunk whose loudness (RMS) is exactly `level`.
function chunk(level) {
  const c = new Float32Array(CHUNK);
  for (let i = 0; i < CHUNK; i++) c[i] = i % 2 ? level : -level;
  return c;
}

// Feeds `seconds` of sound at `level`; returns every recording that came out.
function feed(detector, level, seconds) {
  const out = [];
  const n = Math.round((seconds * RATE) / CHUNK);
  for (let i = 0; i < n; i++) {
    const done = detector.push(chunk(level));
    if (done) out.push(done);
  }
  return out;
}

test('silence produces nothing', () => {
  const d = new VoiceDetector(RATE);
  assert.deepEqual(feed(d, 0.001, 3), []);
  assert.equal(d.active, false);
});

test('a second of speech then quiet comes back as one recording', () => {
  const d = new VoiceDetector(RATE);
  feed(d, 0.001, 1);
  assert.deepEqual(feed(d, 0.2, 1), []);
  assert.equal(d.active, true);
  const out = feed(d, 0.001, 1.5);
  assert.equal(out.length, 1);
  assert.ok(out[0] instanceof Float32Array);
  const seconds = out[0].length / RATE;
  assert.ok(seconds > 1.0 && seconds < 1.6, `got ${seconds}s`);
  assert.equal(d.active, false);
});

test('the recording includes a little sound from just before the voice started', () => {
  const d = new VoiceDetector(RATE);
  feed(d, 0.001, 1);
  feed(d, 0.2, 1);
  const [rec] = feed(d, 0.001, 1.5);
  assert.ok(Math.abs(rec[0]) < 0.01, 'starts with the quiet lead-in');
});

test('a short click is ignored', () => {
  const d = new VoiceDetector(RATE);
  feed(d, 0.001, 1);
  d.push(chunk(0.5));
  assert.deepEqual(feed(d, 0.001, 2), []);
  feed(d, 0.5, 0.15);
  assert.deepEqual(feed(d, 0.001, 2), []);
});

test('steady background noise does not count as a voice, but speech over it does', () => {
  const d = new VoiceDetector(RATE);
  assert.deepEqual(feed(d, 0.02, 5), []);
  assert.equal(d.active, false);
  feed(d, 0.25, 1);
  assert.equal(d.active, true);
  assert.equal(feed(d, 0.02, 1.5).length, 1);
});

test('non-stop talking is cut off at ten seconds', () => {
  const d = new VoiceDetector(RATE);
  const out = feed(d, 0.2, 12);
  assert.equal(out.length, 1);
  const seconds = out[0].length / RATE;
  assert.ok(seconds > 9.5 && seconds <= 10.2, `got ${seconds}s`);
});

test('reset drops a recording in progress', () => {
  const d = new VoiceDetector(RATE);
  feed(d, 0.2, 1);
  d.reset();
  assert.equal(d.active, false);
  assert.deepEqual(feed(d, 0.001, 2), []);
});
