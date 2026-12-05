import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MAX_LEVEL, makeProblem, Progress, Feeding, supply } from './game.js';

// A repeatable stand-in for Math.random.
function seeded(seed) {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}

function many(level, check) {
  const random = seeded(level * 7 + 1);
  for (let i = 0; i < 500; i++) check(makeProblem(level, random));
}

test('every problem is a true sum with a whole answer of at least 1', () => {
  for (let level = 1; level <= MAX_LEVEL; level++) {
    many(level, (p) => {
      const result = p.op === '+' ? p.a + p.b : p.a - p.b;
      assert.equal(result, p.result, JSON.stringify(p));
      assert.equal(p.answer, p[p.missing], JSON.stringify(p));
      assert.ok(Number.isInteger(p.answer) && p.answer >= 1, JSON.stringify(p));
      assert.ok(p.a >= 1 && p.b >= 1, JSON.stringify(p));
    });
  }
});

test('level 1 adds within 10', () => {
  many(1, (p) => {
    assert.equal(p.op, '+');
    assert.equal(p.missing, 'result');
    assert.ok(p.result <= 10);
  });
});

test('level 2 adds to between 11 and 20', () => {
  many(2, (p) => {
    assert.equal(p.op, '+');
    assert.ok(p.result >= 11 && p.result <= 20, JSON.stringify(p));
  });
});

test('level 3 subtracts within 20', () => {
  many(3, (p) => {
    assert.equal(p.op, '-');
    assert.equal(p.missing, 'result');
    assert.ok(p.a <= 20);
  });
});

test('level 4 hides the second number of an addition within 20', () => {
  many(4, (p) => {
    assert.equal(p.op, '+');
    assert.equal(p.missing, 'b');
    assert.ok(p.result <= 20);
  });
});

test('level 5 adds and subtracts within 100, with answers above 20', () => {
  const ops = new Set();
  many(5, (p) => {
    ops.add(p.op);
    assert.ok(p.a <= 100 && p.result <= 100, JSON.stringify(p));
    assert.ok(p.answer > 20, JSON.stringify(p));
  });
  assert.deepEqual([...ops].sort(), ['+', '-']);
});

test('a level outside the range is treated as the nearest real level', () => {
  assert.equal(makeProblem(0, seeded(1)).op, '+');
  assert.ok(makeProblem(99, seeded(1)).answer > 20);
});

test('three first-try answers in a row move up a level', () => {
  const p = new Progress();
  assert.equal(p.record(true), null);
  assert.equal(p.record(true), null);
  assert.equal(p.record(true), 'up');
  assert.equal(p.level, 2);
  assert.equal(p.stars, 3);
  assert.equal(p.record(true), null, 'the run starts again after moving up');
});

test('a miss breaks the run, and two misses in a row move down', () => {
  const p = new Progress(3, 0);
  p.record(true);
  p.record(true);
  assert.equal(p.record(false), null);
  assert.equal(p.record(true), null);
  assert.equal(p.level, 3);
  p.record(false);
  assert.equal(p.record(false), 'down');
  assert.equal(p.level, 2);
});

test('levels stop at the bottom and the top', () => {
  const low = new Progress(1, 0);
  low.record(false);
  assert.equal(low.record(false), null);
  assert.equal(low.level, 1);
  const high = new Progress(MAX_LEVEL, 0);
  high.record(true);
  high.record(true);
  assert.equal(high.record(true), null);
  assert.equal(high.level, MAX_LEVEL);
});

test('a bad saved level or star count falls back to something sensible', () => {
  const p = new Progress('banana', -4);
  assert.equal(p.level, 1);
  assert.equal(p.stars, 0);
  p.setLevel(42);
  assert.equal(p.level, MAX_LEVEL);
});

test('feeding counts up and finishes on the target', () => {
  const f = new Feeding(3);
  assert.equal(f.feed(1), 'ate');
  assert.equal(f.feed(1), 'ate');
  assert.equal(f.eaten, 2);
  assert.equal(f.done, false);
  assert.equal(f.feed(1), 'done');
  assert.equal(f.done, true);
});

test('one too many is refused and does not count', () => {
  const f = new Feeding(12);
  assert.equal(f.feed(10), 'ate');
  assert.equal(f.feed(10), 'toomuch');
  assert.equal(f.eaten, 10);
  f.feed(1);
  assert.equal(f.feed(1), 'done');
  assert.equal(f.feed(1), 'toomuch');
  assert.equal(f.eaten, 12);
});

test('up to 20 the tray is single apples with a few spare', () => {
  assert.deepEqual(supply(7), { crates: 0, apples: 10 });
  assert.deepEqual(supply(20), { crates: 0, apples: 23 });
});

test('above 20 the tray has crates of ten, one spare, and a dozen apples', () => {
  assert.deepEqual(supply(34), { crates: 4, apples: 12 });
  assert.deepEqual(supply(21), { crates: 3, apples: 12 });
});
