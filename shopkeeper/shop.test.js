import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MAX_LEVEL, basketSize, makeShelf, paidWith, coinsFor, Till, money, sayMoney, countUp } from './shop.js';

function seeded(seed) {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}

// The dearest basket a child could pick from a shelf.
function dearest(shelf, n) {
  return shelf.map((i) => i.price).sort((a, b) => b - a).slice(0, n).reduce((a, b) => a + b, 0);
}

test('a shelf has six different things, each with a name and a price', () => {
  for (let level = 1; level <= MAX_LEVEL; level++) {
    const random = seeded(level);
    for (let i = 0; i < 200; i++) {
      const shelf = makeShelf(level, random);
      assert.equal(shelf.length, 6);
      assert.equal(new Set(shelf.map((x) => x.emoji)).size, 6);
      for (const item of shelf) {
        assert.ok(item.name && item.emoji);
        assert.ok(Number.isInteger(item.price) && item.price >= 1, JSON.stringify(item));
      }
    }
  }
});

test('whatever is picked, the total stays inside the level', () => {
  const limits = { 1: 10, 2: 20, 3: 99, 4: 90, 5: 480 };
  for (let level = 1; level <= MAX_LEVEL; level++) {
    const random = seeded(level + 50);
    for (let i = 0; i < 300; i++) {
      const shelf = makeShelf(level, random);
      assert.ok(dearest(shelf, basketSize(level)) <= limits[level], `level ${level}: ${JSON.stringify(shelf)}`);
    }
  }
});

test('level 5 prices are in dollars and cents, in steps of 5 cents', () => {
  const random = seeded(9);
  let dollars = false;
  for (let i = 0; i < 100; i++) {
    for (const item of makeShelf(5, random)) {
      assert.equal(item.price % 5, 0);
      if (item.price >= 100) dollars = true;
    }
  }
  assert.ok(dollars);
});

test('the customer pays with a note only on the change levels', () => {
  assert.deepEqual([1, 2, 3, 4, 5].map(paidWith), [0, 0, 0, 100, 500]);
});

test('level 1 is paid in pennies, with a few spare', () => {
  assert.deepEqual(coinsFor(1, 7), [{ value: 1, count: 10 }]);
});

test('later levels bring in bigger coins, and level 5 has dollar notes and no pennies', () => {
  assert.deepEqual(coinsFor(2, 14).map((c) => c.value), [10, 5, 1]);
  assert.deepEqual(coinsFor(3, 60).map((c) => c.value), [25, 10, 5, 1]);
  assert.deepEqual(coinsFor(4, 37).map((c) => c.value), [25, 10, 5, 1]);
  assert.deepEqual(coinsFor(5, 215).map((c) => c.value), [100, 25, 10, 5]);
});

test('the till adds coins up, refuses too much, and knows when it is paid', () => {
  const till = new Till(16);
  assert.equal(till.add(10), 'ok');
  assert.equal(till.add(10), 'toomuch');
  assert.equal(till.amount, 10);
  assert.equal(till.add(5), 'ok');
  assert.equal(till.done, false);
  assert.equal(till.add(1), 'done');
  assert.equal(till.done, true);
  assert.equal(till.add(1), 'toomuch');
});

test('money is written as cents below a dollar and as dollars from there', () => {
  assert.equal(money(7), '7¢');
  assert.equal(money(99), '99¢');
  assert.equal(money(100), '$1.00');
  assert.equal(money(345), '$3.45');
  assert.equal(money(205), '$2.05');
  assert.equal(money(0), '0¢');
});

test('money is said the way people say it', () => {
  assert.equal(sayMoney(1), '1 cent');
  assert.equal(sayMoney(7), '7 cents');
  assert.equal(sayMoney(100), '1 dollar');
  assert.equal(sayMoney(300), '3 dollars');
  assert.equal(sayMoney(345), '3 dollars and 45 cents');
  assert.equal(sayMoney(101), '1 dollar and 1 cent');
});

test('counting up for change stops at the next ten and the next dollar', () => {
  assert.deepEqual(countUp(63, 100), [63, 70, 100]);
  assert.deepEqual(countUp(70, 100), [70, 100]);
  assert.deepEqual(countUp(265, 500), [265, 270, 300, 500]);
  assert.deepEqual(countUp(300, 500), [300, 500]);
  assert.deepEqual(countUp(95, 100), [95, 100]);
});
