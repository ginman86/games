import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MAX_LEVEL, CUTS, makeProblem, works, sameRound, simplest, judge, shareInWords, Party } from './pizza.js';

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

const within = (x, min, max) => x >= min && x <= max;

test('each level has its own mix of pizzas and monsters', () => {
  many(1, (p) => assert.ok(p.pizzas === 1 && within(p.monsters, 2, 4) && !p.other, JSON.stringify(p)));
  many(2, (p) => {
    assert.ok(p.pizzas === 1 && [2, 3, 4, 5, 6, 8].includes(p.monsters), JSON.stringify(p));
    assert.ok([2, 3, 4, 5, 6, 8].includes(p.other) && Math.abs(p.other - p.monsters) >= 2, JSON.stringify(p));
  });
  many(3, (p) => assert.ok(within(p.pizzas, 2, 4) && within(p.monsters, 3, 6) && p.monsters > p.pizzas && !p.other, JSON.stringify(p)));
  many(4, (p) => assert.ok(within(p.pizzas, 3, 7) && within(p.monsters, 2, 4) && p.pizzas > p.monsters && p.pizzas % p.monsters !== 0, JSON.stringify(p)));
});

test('some cut always works, without too many slices', () => {
  for (let level = 1; level <= MAX_LEVEL; level++) {
    many(level, (p) => {
      const cut = CUTS.find((c) => works(p.toCut, p.monsters, c));
      assert.ok(cut && cut * p.toCut <= 24, JSON.stringify(p));
    });
  }
});

test('a level that makes no sense is treated as the nearest real one', () => {
  const top = makeProblem(99);
  assert.ok(top.pizzas > top.monsters);
  assert.equal(makeProblem('x').pizzas, 1);
});

test('the share is whole pizzas and a fraction in its simplest form', () => {
  const p = makeProblem(4, () => 0.999);
  assert.equal(p.whole, Math.floor(p.pizzas / p.monsters));
  assert.equal(p.toCut, p.pizzas % p.monsters);
  assert.deepEqual([p.top, p.bottom], simplest(p.toCut, p.monsters));
  assert.deepEqual(simplest(6, 8), [3, 4]);
  assert.deepEqual(simplest(2, 5), [2, 5]);
});

test('rounds are the same when they share the same pizzas between as many', () => {
  assert.equal(sameRound({ pizzas: 1, monsters: 3 }, { pizzas: 1, monsters: 3 }), true);
  assert.equal(sameRound({ pizzas: 1, monsters: 3 }, { pizzas: 1, monsters: 4 }), false);
});

const threeForFour = { pizzas: 3, monsters: 4, toCut: 3, whole: 0, top: 3, bottom: 4 };

test('any equal fraction is right; otherwise the hint is for the part that is wrong', () => {
  assert.equal(judge(threeForFour, 4, 3, 4), 'right');
  assert.equal(judge(threeForFour, 8, 6, 8), 'right');
  assert.equal(judge(threeForFour, 8, 3, 4), 'right');
  assert.equal(judge(threeForFour, 4, 3, 12), 'bottom');
  assert.equal(judge(threeForFour, 4, 2, 4), 'top');
  assert.equal(judge(threeForFour, 4, 0, 0), 'bottom');
});

test('the share is said the way people say it', () => {
  const say = (whole, top, bottom) => shareInWords({ whole, top, bottom });
  assert.equal(say(0, 1, 2), 'one half');
  assert.equal(say(0, 3, 4), 'three quarters');
  assert.equal(say(0, 2, 5), 'two fifths');
  assert.equal(say(0, 1, 8), 'one eighth');
  assert.equal(say(1, 1, 2), 'one and a half');
  assert.equal(say(1, 2, 3), 'one and two thirds');
  assert.equal(say(2, 1, 3), 'two and a third');
});

test('dealing round by round from a good cut comes out fair, with no false alarm', () => {
  const party = new Party(threeForFour);
  assert.equal(party.status, 'cut');
  assert.equal(party.cutInto(4), true);
  const seen = [];
  while (party.dealRound(0)) seen.push(party.status);
  assert.deepEqual(seen, ['dealing', 'dealing', 'fair']);
  assert.deepEqual(party.plates, [3, 3, 3, 3]);
});

test('dealing one at a time never says another cut is needed when this one works', () => {
  const party = new Party(threeForFour);
  party.cutInto(4);
  for (let n = 0; n < 12; n++) {
    assert.equal(party.give(Math.floor(n / 4), n % 4, n % 4), true);
    assert.equal(party.status, n === 11 ? 'fair' : 'dealing');
  }
});

test('a cut that cannot share out says so once too few are left', () => {
  const party = new Party(threeForFour);
  party.cutInto(2);
  assert.equal(party.status, 'dealing');
  party.dealRound(1);
  assert.equal(party.status, 'wont');
  assert.equal(party.dealRound(0), false);
  for (const [k, slices] of party.table.entries()) slices.forEach((there, s) => there && party.give(k, s, 0));
  assert.equal(party.status, 'wont', 'still no good with the leftovers handed out');
  assert.equal(new Party({ ...threeForFour, toCut: 1, pizzas: 1 }).cutInto(2), true);
});

test('all dealt but unequal is uneven, and moving a slice puts it right', () => {
  const party = new Party({ pizzas: 1, monsters: 2, toCut: 1, whole: 0, top: 1, bottom: 2 });
  party.cutInto(4);
  [0, 0, 0, 1].forEach((to, s) => party.give(0, s, to));
  assert.equal(party.status, 'uneven');
  assert.equal(party.takeBack(0), true);
  const back = party.table[0].indexOf(true);
  assert.equal(party.give(0, back, 1), true);
  assert.equal(party.status, 'fair');
});

test('when too few are left for a round, a slice goes to whoever has fewest', () => {
  const party = new Party({ pizzas: 1, monsters: 4, toCut: 1, whole: 0, top: 1, bottom: 4 });
  party.cutInto(4);
  party.give(0, 0, 2);
  assert.equal(party.dealRound(0), false);
  for (let i = 0; i < 3; i++) assert.equal(party.dealOne(0), true);
  assert.equal(party.status, 'fair');
  assert.equal(party.dealOne(0), false, 'none left');
});

test('leftovers are not handed out when everyone has the same', () => {
  const party = new Party(threeForFour);
  party.cutInto(2);
  party.dealRound(0);
  assert.equal(party.dealOne(0), false);
});

test('slices are never lost or made up', () => {
  const party = new Party(threeForFour);
  party.cutInto(4);
  const count = () => party.table.flat().filter(Boolean).length + party.plates.reduce((a, b) => a + b);
  party.give(0, 1, 2);
  assert.equal(party.give(0, 1, 2), false, 'that slice has gone');
  assert.equal(party.give(0, 2, 9), false, 'no such monster');
  assert.equal(party.give(7, 0, 0), false, 'no such pizza');
  assert.equal(party.takeBack(3), false, 'nothing on that plate');
  assert.equal(count(), 12);
});

test('putting the pizzas back together clears the plates, ready for another cut', () => {
  const party = new Party(threeForFour);
  party.cutInto(2);
  party.dealRound(0);
  party.together();
  assert.deepEqual([party.status, party.cut, party.plates], ['cut', 0, [0, 0, 0, 0]]);
  assert.equal(party.cutInto(7), false, 'not one of the cuts');
});

test('whole pizzas go out first, and only the rest are cut', () => {
  const party = new Party({ pizzas: 7, monsters: 3, toCut: 1, whole: 2, top: 1, bottom: 3 });
  assert.equal(party.status, 'wholes');
  assert.equal(party.cutInto(3), false, 'not yet');
  assert.equal(party.dealWhole(), true);
  assert.equal(party.pizzasLeft, 4);
  assert.equal(party.dealWhole(), true);
  assert.equal(party.dealWhole(), false);
  assert.deepEqual([party.status, party.wholes, party.pizzasLeft], ['cut', 2, 1]);
  party.cutInto(3);
  party.together();
  assert.equal(party.wholes, 2, 'the whole ones stay put');
});
