import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CHALLENGES, trophyId, shelf, crossed, find, canPlay, challengeUrl, backUrl } from './trophies.js';

test('six milestones, the two games taking turns', () => {
  assert.deepEqual(CHALLENGES.map((c) => [c.stars, c.game, c.level]), [
    [15, 'maze-chase', 1], [25, 'tower-climb', 1], [40, 'maze-chase', 2],
    [60, 'tower-climb', 2], [80, 'maze-chase', 3], [100, 'tower-climb', 3],
  ]);
  assert.equal(new Set(CHALLENGES.map((c) => c.icon)).size, 6);
  assert.equal(trophyId(CHALLENGES[0]), 'maze-chase-1');
});

test('a shelf of six, in order, with the right state for each', () => {
  assert.deepEqual(shelf(0, []).map((t) => t.state), ['locked', 'soon', 'locked', 'soon', 'locked', 'soon']);
  assert.deepEqual(shelf(45, ['maze-chase-1']).map((t) => t.state), ['won', 'soon', 'ready', 'soon', 'locked', 'soon']);
  assert.equal(shelf(15, [])[0].state, 'ready');
  assert.equal(shelf(14, [])[0].state, 'locked');
  assert.equal(shelf(45, [])[2].id, 'maze-chase-2');
});

test('a won trophy stays won, even if the stars have gone', () => {
  assert.equal(shelf(0, ['maze-chase-1'])[0].state, 'won');
});

test('a round that reaches a milestone unlocks its challenge, once', () => {
  assert.equal(crossed(14, 15, []).stars, 15);
  assert.equal(crossed(15, 16, []), null); // already past it
  assert.equal(crossed(14, 15, ['maze-chase-1']), null); // already won
  assert.equal(crossed(24, 25, []), null); // coming soon
  assert.equal(crossed(10, 45, []).stars, 15); // the lowest of several
  assert.equal(crossed(10, 45, ['maze-chase-1']).stars, 40);
  assert.equal(crossed(3, 4, []), null);
});

test('a challenge is found by its game and level, as written in an address', () => {
  assert.equal(find('maze-chase', '2').stars, 40);
  assert.equal(find('maze-chase', 2).stars, 40);
  assert.equal(find('maze-chase', '2.5'), null);
  assert.equal(find('nothing', 1), null);
});

test('a challenge can only be opened with the stars for it', () => {
  assert.equal(canPlay('maze-chase', '1', 15), true);
  assert.equal(canPlay('maze-chase', 1, 14), false);
  for (const level of ['9', 'abc', null, '', undefined]) assert.equal(canPlay('maze-chase', level, 999), false);
  assert.equal(canPlay('tower-climb', 1, 999), false);
});

test('the way to a challenge says which game to go back to', () => {
  assert.equal(challengeUrl(CHALLENGES[0], 'pizza-party'), '../maze-chase/?level=1&from=pizza-party');
  assert.equal(challengeUrl(CHALLENGES[2]), '../maze-chase/?level=2');
});

test('going back is only ever to one of the games', () => {
  assert.equal(backUrl('pizza-party'), '../pizza-party/');
  assert.equal(backUrl('word-builder'), '../word-builder/');
  for (const from of ['//elsewhere.com', 'maze-chase', 'word-mirror', '', null, undefined, '../x']) assert.equal(backUrl(from), '../');
});
