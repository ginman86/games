import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MAX_LEVEL, makeProblem, sameHeights, Towers, fits, doorOrder, judgeGuess } from './towers.js';

function seeded(seed) {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}

function many(level, check) {
  const random = seeded(level * 11 + 3);
  for (let i = 0; i < 500; i++) check(makeProblem(level, random));
}

const RULES = [
  { n: [3, 3], average: [2, 4], heights: [1, 6], guess: false, sumFirst: false },
  { n: [3, 5], average: [3, 6], heights: [1, 9], guess: false, sumFirst: false },
  { n: [3, 5], average: [3, 6], heights: [1, 9], guess: true, sumFirst: false },
  { n: [3, 5], average: [3, 8], heights: [1, 10], guess: false, sumFirst: true },
];
const within = (x, [min, max]) => x >= min && x <= max;

test('every problem follows its level', () => {
  RULES.forEach((r, i) => many(i + 1, (p) => {
    assert.ok(within(p.heights.length, r.n) && within(p.average, r.average), JSON.stringify(p));
    assert.ok(p.heights.every((h) => Number.isInteger(h) && within(h, r.heights)), JSON.stringify(p));
    assert.equal(p.guess, r.guess);
    assert.equal(p.sumFirst, r.sumFirst);
  }));
});

test('the average is whole and somebody is always too tall', () => {
  for (let level = 1; level <= MAX_LEVEL; level++) many(level, (p) => {
    assert.equal(p.heights.reduce((a, b) => a + b), p.total);
    assert.equal(p.average * p.heights.length, p.total);
    assert.ok(Math.max(...p.heights) > p.average, JSON.stringify(p));
  });
});

test('a stuck random source still makes a problem', () => {
  for (const r of [0, 0.5, 0.999]) assert.ok(Math.max(...makeProblem(2, () => r).heights) > makeProblem(2, () => r).average);
});

test('a level that makes no sense is treated as the nearest real one', () => {
  assert.equal(makeProblem(99).sumFirst, true);
  assert.equal(makeProblem('x').heights.length, 3);
});

test('the same heights in another order are the same set', () => {
  assert.equal(sameHeights([6, 4, 2], [2, 6, 4]), true);
  assert.equal(sameHeights([6, 4, 2], [5, 5, 2]), false);
  assert.equal(sameHeights([3, 3], [3, 3, 3]), false);
});

test('moving a block keeps the total and the real heights', () => {
  const t = new Towers([6, 4, 2]);
  assert.equal(t.move(0, 2), true);
  assert.deepEqual(t.now, [5, 4, 3]);
  assert.deepEqual(t.real, [6, 4, 2]);
  assert.equal(t.isLevel, false);
  assert.equal(t.move(0, 2), true);
  assert.equal(t.isLevel, true);
});

test('moves that cannot be made change nothing', () => {
  const t = new Towers([10, 0, 2]);
  for (const [from, to] of [[2, 0], [1, 2], [0, 0], [0, 3], [-1, 0], [0, NaN]]) assert.equal(t.move(from, to), false);
  assert.deepEqual(t.now, [10, 0, 2]);
});

test('tapping sends a block to the shortest tower, but not from it', () => {
  const t = new Towers([6, 4, 2]);
  assert.equal(t.moveToShortest(0), 2);
  assert.deepEqual(t.now, [5, 4, 3]);
  assert.equal(t.moveToShortest(2), -1);
  assert.equal(new Towers([2, 5, 2]).moveToShortest(2), -1);
});

test('the computer can level any problem, then stops', () => {
  for (let level = 1; level <= MAX_LEVEL; level++) many(level, (p) => {
    const t = new Towers(p.heights);
    for (let i = 0; i < 50 && t.levelNext(); i++);
    assert.ok(t.now.every((h) => h === p.average));
    assert.equal(t.levelNext(), null);
  });
});

test('the door lets in anyone up to its height, shortest first', () => {
  assert.deepEqual([2, 4, 6].map((h) => fits(h, 4)), [true, true, false]);
  assert.deepEqual(doorOrder([6, 2, 4, 2]), [1, 3, 2, 0]);
});

test('guesses are exact, close or far', () => {
  assert.deepEqual([4, 3, 5, 6, 1].map((g) => judgeGuess(g, 4)), ['exact', 'close', 'close', 'far', 'far']);
});
