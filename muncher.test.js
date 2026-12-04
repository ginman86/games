import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Muncher } from './muncher.js';

const W = 1000;
const H = 800;
const cat = () => ({ text: 'cat', emoji: '🐱' });
const mouthAt = (m, open = true) => [{ x: m.state.falling.x, y: m.state.falling.y, open, size: 60 }];

// Runs one small step so the first letter appears.
function started(fallback = cat) {
  const m = new Muncher(fallback, () => 0.5);
  m.start();
  m.update(16, W, H, []);
  return m;
}

test('a round starts with the first letter falling from the top', () => {
  const m = started();
  assert.equal(m.state.word, 'cat');
  assert.equal(m.state.emoji, '🐱');
  assert.equal(m.state.eaten, 0);
  assert.equal(m.state.falling.char, 'c');
  assert.ok(m.state.falling.y < 0);
});

test('the letter falls, and comes round again if nobody eats it', () => {
  const m = started();
  const y0 = m.state.falling.y;
  m.update(1000, W, H, []);
  assert.ok(m.state.falling.y > y0 + 100);
  for (let i = 0; i < 10; i++) m.update(1000, W, H, []);
  assert.equal(m.state.falling.char, 'c');
  assert.equal(m.state.eaten, 0);
  assert.ok(m.state.falling.y < H + 200);
});

test('an open mouth on the letter eats it', () => {
  const m = started();
  m.update(1000, W, H, []);
  const events = m.update(16, W, H, mouthAt(m));
  assert.deepEqual(events, [{ type: 'eat', char: 'c', index: 0 }]);
  assert.equal(m.state.eaten, 1);
  m.update(16, W, H, []);
  assert.equal(m.state.falling.char, 'a');
});

test('a closed mouth, or an open one far away, eats nothing', () => {
  const m = started();
  m.update(1000, W, H, []);
  assert.deepEqual(m.update(16, W, H, mouthAt(m, false)), []);
  const far = [{ x: m.state.falling.x + 400, y: m.state.falling.y + 300, open: true, size: 60 }];
  assert.deepEqual(m.update(16, W, H, far), []);
  assert.equal(m.state.eaten, 0);
});

function eatAll(m) {
  const events = [];
  for (let i = 0; i < 50 && !events.some((e) => e.type === 'done'); i++) {
    m.update(300, W, H, []);
    if (m.state.falling) events.push(...m.update(16, W, H, mouthAt(m)));
  }
  return events;
}

test('eating every letter finishes the word, then a new one starts after a pause', () => {
  const m = started();
  const events = eatAll(m);
  assert.deepEqual(events.map((e) => e.type), ['eat', 'eat', 'eat', 'done']);
  assert.deepEqual(events.at(-1), { type: 'done', word: 'cat', emoji: '🐱' });
  assert.equal(m.state.falling, null);
  assert.equal(m.state.eaten, 3);
  m.update(1000, W, H, []);
  assert.equal(m.state.eaten, 3, 'still showing the finished word');
  m.update(3000, W, H, []);
  m.update(16, W, H, []);
  assert.equal(m.state.eaten, 0);
  assert.equal(m.state.falling.char, 'c');
});

test('a word he says is used for the next round', () => {
  const m = started();
  assert.equal(m.setWord({ text: "dog's", emoji: '🐶' }), true);
  assert.equal(m.state.word, 'cat', 'the round in progress is not interrupted');
  eatAll(m);
  m.update(4000, W, H, []);
  m.update(16, W, H, []);
  assert.equal(m.state.word, 'dogs');
  assert.equal(m.state.emoji, '🐶');
});

test('words that are too long or have no letters are refused', () => {
  const m = started();
  assert.equal(m.setWord({ text: 'hippopotamus', emoji: null }), false);
  assert.equal(m.setWord({ text: "'", emoji: null }), false);
});
