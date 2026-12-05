import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Progress } from './progress.js';

test('the top level is whatever the game says it is', () => {
  const p = new Progress(3, 2, 0);
  p.record(true);
  p.record(true);
  assert.equal(p.record(true), 'up');
  assert.equal(p.level, 3);
  p.record(true);
  p.record(true);
  assert.equal(p.record(true), null);
  assert.equal(p.level, 3);
  p.setLevel(9);
  assert.equal(p.level, 3);
});

test('two misses in a row move down, and every sale earns a star', () => {
  const p = new Progress(5, 2, 7);
  p.record(false);
  assert.equal(p.record(false), 'down');
  assert.equal(p.level, 1);
  assert.equal(p.stars, 9);
});

test('a bad saved level or star count falls back to something sensible', () => {
  const p = new Progress(5, 'banana', -4);
  assert.equal(p.level, 1);
  assert.equal(p.stars, 0);
});
