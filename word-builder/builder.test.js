import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MAX_LEVEL, WORDS, SOUNDS, makeRound, Build } from './builder.js';

function seeded(seed) {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}

test('every word is spelled by its parts, has a picture, and uses only sounds we have', () => {
  assert.ok(WORDS.length >= 40);
  for (const w of WORDS) {
    assert.equal(w.parts.join(''), w.word, w.word);
    assert.ok(w.emoji, w.word);
    for (const part of w.parts) assert.ok(SOUNDS.includes(part), `${w.word}: no sound for "${part}"`);
  }
  assert.equal(new Set(WORDS.map((w) => w.word)).size, WORDS.length, 'no word twice');
});

test('every level has plenty of words', () => {
  for (let level = 1; level <= MAX_LEVEL; level++) {
    const seen = new Set();
    const random = seeded(level);
    for (let i = 0; i < 300; i++) seen.add(makeRound(level, random).word);
    assert.ok(seen.size >= 8, `level ${level} has ${seen.size}`);
  }
});

test('levels 1 to 3 are three-letter words made of single letters', () => {
  for (const level of [1, 2, 3]) {
    const random = seeded(level + 10);
    for (let i = 0; i < 200; i++) {
      const r = makeRound(level, random);
      assert.equal(r.parts.length, 3);
      assert.ok(r.parts.every((p) => p.length === 1), r.word);
    }
  }
});

test('level 1 shows the letters faintly in the slots; later levels do not', () => {
  assert.equal(makeRound(1, seeded(1)).ghosts, true);
  for (const level of [2, 3, 4, 5]) assert.equal(makeRound(level, seeded(1)).ghosts, false);
});

test('levels 1 and 2 offer exactly the word\'s letters; later levels add two wrong ones', () => {
  const sorted = (a) => [...a].sort().join(',');
  for (const level of [1, 2]) {
    const random = seeded(level + 20);
    for (let i = 0; i < 100; i++) {
      const r = makeRound(level, random);
      assert.equal(sorted(r.tiles), sorted(r.parts), r.word);
    }
  }
  for (const level of [3, 4, 5]) {
    const random = seeded(level + 30);
    for (let i = 0; i < 100; i++) {
      const r = makeRound(level, random);
      assert.equal(r.tiles.length, r.parts.length + 2, r.word);
      const extra = [...r.tiles];
      for (const p of r.parts) extra.splice(extra.indexOf(p), 1);
      assert.equal(extra.length, 2);
      for (const e of extra) assert.ok(!r.parts.includes(e), `${r.word}: wrong letter ${e} is in the word`);
    }
  }
});

test('the tiles are never laid out already spelling the word', () => {
  for (let level = 1; level <= MAX_LEVEL; level++) {
    const random = seeded(level + 40);
    for (let i = 0; i < 200; i++) {
      const r = makeRound(level, random);
      if (new Set(r.parts).size > 1) assert.notEqual(r.tiles.slice(0, r.parts.length).join(''), r.word, r.word);
    }
  }
});

test('level 4 words have four single letters; level 5 words have a letter pair', () => {
  let random = seeded(4);
  for (let i = 0; i < 200; i++) {
    const r = makeRound(4, random);
    assert.equal(r.parts.length, 4, r.word);
    assert.ok(r.parts.every((p) => p.length === 1), r.word);
  }
  random = seeded(5);
  for (let i = 0; i < 200; i++) assert.ok(makeRound(5, random).parts.some((p) => p.length === 2));
});

test('the same word does not come up twice in a row', () => {
  const random = seeded(9);
  let last = null;
  for (let i = 0; i < 300; i++) {
    const r = makeRound(1, random, last);
    assert.notEqual(r.word, last);
    last = r.word;
  }
});

test('a right letter stays in its slot; the last one finishes the word', () => {
  const b = new Build(['c', 'a', 't']);
  assert.equal(b.next, 0);
  assert.equal(b.place(0, 'c'), 'ok');
  assert.equal(b.next, 1);
  assert.equal(b.place(2, 't'), 'ok', 'slots can be filled in any order');
  assert.equal(b.next, 1);
  assert.equal(b.place(1, 'a'), 'done');
  assert.equal(b.done, true);
  assert.equal(b.mistakes, 0);
});

test('a wrong letter is refused and counted; a full slot is left alone', () => {
  const b = new Build(['c', 'a', 't']);
  assert.equal(b.place(0, 't'), 'wrong');
  assert.equal(b.mistakes, 1);
  assert.deepEqual(b.slots, [null, null, null]);
  b.place(0, 'c');
  assert.equal(b.place(0, 'c'), 'full');
  assert.equal(b.place(7, 'c'), 'full');
  assert.equal(b.mistakes, 1);
});

test('a word with the same letter twice takes either tile in either slot', () => {
  const b = new Build(['t', 'e', 'n', 't']);
  assert.equal(b.place(3, 't'), 'ok');
  assert.equal(b.place(0, 't'), 'ok');
});
