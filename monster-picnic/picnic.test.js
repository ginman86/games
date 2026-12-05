import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MAX_LEVEL, makeProblem, Picnic } from './picnic.js';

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

test('every problem adds up: sharers times each, plus the leftovers, is the total', () => {
  for (let level = 1; level <= MAX_LEVEL; level++) {
    many(level, (p) => {
      assert.equal(p.sharers * p.each + p.left, p.total, JSON.stringify(p));
      assert.ok(p.sharers >= 2 && p.each >= 1, JSON.stringify(p));
      assert.ok(p.left >= 0 && p.left < p.sharers, JSON.stringify(p));
    });
  }
});

test('levels 1 and 2 are dealt out first, between a few monsters, with nothing left over', () => {
  many(1, (p) => {
    assert.equal(p.dealFirst, true);
    assert.equal(p.left, 0);
    assert.ok(p.sharers <= 3 && p.each <= 4, JSON.stringify(p));
  });
  many(2, (p) => {
    assert.equal(p.dealFirst, true);
    assert.equal(p.left, 0);
    assert.ok(p.sharers <= 5 && p.each >= 2 && p.each <= 5, JSON.stringify(p));
  });
});

test('levels 3 and 4 ask for the answer first; level 4 goes up to ten monsters', () => {
  many(3, (p) => {
    assert.equal(p.dealFirst, false);
    assert.equal(p.left, 0);
    assert.ok(p.sharers <= 5 && p.each <= 10, JSON.stringify(p));
  });
  let most = 0;
  many(4, (p) => {
    assert.equal(p.dealFirst, false);
    assert.equal(p.left, 0);
    assert.ok(p.sharers <= 10 && p.each <= 10, JSON.stringify(p));
    most = Math.max(most, p.sharers);
  });
  assert.equal(most, 10);
});

test('level 5 always has leftovers, and is dealt out first', () => {
  many(5, (p) => {
    assert.equal(p.dealFirst, true);
    assert.ok(p.left >= 1, JSON.stringify(p));
    assert.ok(p.sharers <= 4 && p.each <= 5, JSON.stringify(p));
  });
});

test('a level outside the range is treated as the nearest real level', () => {
  assert.equal(makeProblem(0, seeded(1)).dealFirst, true);
  assert.ok(makeProblem(99, seeded(1)).left >= 1);
});

test('dealing puts an apple on a plate and takes it from the basket', () => {
  const p = new Picnic(6, 3);
  assert.equal(p.basket, 6);
  assert.deepEqual(p.plates, [0, 0, 0]);
  assert.equal(p.deal(1), true);
  assert.deepEqual(p.plates, [0, 1, 0]);
  assert.equal(p.basket, 5);
  assert.equal(p.status, 'dealing');
});

test('dealing the next apple goes to whoever has fewest, leftmost first', () => {
  const p = new Picnic(5, 3);
  p.deal(1);
  assert.equal(p.dealNext(), 0);
  assert.equal(p.dealNext(), 2);
  assert.equal(p.dealNext(), 0);
  assert.deepEqual(p.plates, [2, 1, 1]);
});

test('an empty basket cannot be dealt from', () => {
  const p = new Picnic(1, 2);
  p.deal(0);
  assert.equal(p.deal(1), false);
  assert.equal(p.dealNext(), -1);
  assert.equal(p.toPet(), false);
});

test('equal plates and an empty basket is fair', () => {
  const p = new Picnic(6, 3);
  for (let i = 0; i < 6; i++) p.dealNext();
  assert.deepEqual(p.plates, [2, 2, 2]);
  assert.equal(p.status, 'fair');
  assert.deepEqual(p.grumpy, []);
});

test('unequal plates are not fair, and the monsters with less are grumpy', () => {
  const p = new Picnic(6, 3);
  for (let i = 0; i < 4; i++) p.deal(0);
  p.deal(1);
  p.deal(1);
  assert.equal(p.status, 'unfair');
  assert.deepEqual(p.grumpy, [1, 2]);
});

test('an apple can be taken back off a plate and dealt again', () => {
  const p = new Picnic(4, 2);
  for (let i = 0; i < 4; i++) p.deal(0);
  assert.equal(p.takeBack(1), false, 'nothing on that plate');
  assert.equal(p.takeBack(0), true);
  assert.equal(p.takeBack(0), true);
  assert.equal(p.basket, 2);
  p.deal(1);
  p.deal(1);
  assert.equal(p.status, 'fair');
});

test('leftovers go to the pet, and then it is fair', () => {
  const p = new Picnic(7, 3);
  for (let i = 0; i < 6; i++) p.dealNext();
  assert.equal(p.status, 'dealing');
  assert.equal(p.toPet(), true);
  assert.equal(p.pet, 1);
  assert.equal(p.status, 'fair');
});

test('giving the pet apples the monsters could have shared is not fair to anyone', () => {
  const p = new Picnic(7, 3);
  for (let i = 0; i < 3; i++) p.dealNext();
  for (let i = 0; i < 4; i++) p.toPet();
  assert.equal(p.status, 'unfair');
  assert.deepEqual(p.grumpy, [0, 1, 2]);
  assert.equal(p.petBack(), true);
  assert.equal(p.basket, 1);
  assert.equal(p.pet, 3);
});

test('the leftover apple on a plate is unfair until it goes to the pet', () => {
  const p = new Picnic(7, 3);
  for (let i = 0; i < 7; i++) p.dealNext();
  assert.deepEqual(p.plates, [3, 2, 2]);
  assert.equal(p.status, 'unfair');
  p.takeBack(0);
  p.toPet();
  assert.equal(p.status, 'fair');
});
