import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { MAX_LEVEL, makeProblem, shareInWords } from '../pizza-party/pizza.js';
import { LINES, clipName, clipsFor } from './lines.js';

test('what is said is split into sentences, each with its own recording', () => {
  assert.deepEqual(clipsFor('monster-towers', 'The average is 4. Not everybody fits! Level up!'), ['the-average-is-4', 'not-everybody-fits', 'level-up']);
  assert.deepEqual(clipsFor('monster-picnic', "Count the dog's bowl."), ['count-the-dogs-bowl']);
});

test('if any part has no recording there are none, so one voice says it all', () => {
  assert.equal(clipsFor('monster-towers', 'The average is 99. Not everybody fits!'), null);
  assert.equal(clipsFor('monster-feeder', 'Too many!'), null);
  assert.equal(clipsFor('monster-towers', ''), null);
});

test('no two lines share a recording', () => {
  const all = [...new Set(Object.values(LINES).flat())];
  assert.equal(new Set(all.map(clipName)).size, all.length);
});

test('every line has been recorded', () => {
  for (const line of Object.values(LINES).flat()) {
    const file = new URL(`./voice/${clipName(line)}.m4a`, import.meta.url);
    assert.ok(fs.existsSync(file) && fs.statSync(file).size > 1000, line);
  }
});

// Every line a game can say, so that a new one is not forgotten.
test('the games only say lines that are recorded', () => {
  const numbers = (from, to) => Array.from({ length: to - from + 1 }, (_, i) => from + i);
  const said = {
    'monster-towers': ['Now make them all the same!', 'All the same! How tall?', 'Count one tower.', 'You got it!', 'So close!', 'Level up!', 'Where will they be level?', ...numbers(2, 8).map((n) => `The average is ${n}. Not everybody fits! Level up!`)],
    'monster-picnic': ['The monsters want those!', 'Not fair!', 'That is fair! How many each, and how many for the dog?', 'That is fair! How many each?', 'Count one plate.', "Count the dog's bowl.", ...numbers(1, 10).flatMap((n) => [`${n} each! Level up!`, `${n} each! Yum yum!`])],
    'maze-chase': ['Gather all the stars!', 'Try again!', 'You won a trophy!'],
    'pizza-party': [
      'Which gives a bigger slice?', 'How will you cut the pizza?', 'Share out the whole ones first!', 'Now cut what is left!', 'Share them out!',
      "It won't share out evenly! Try another cut.", 'Not the same yet! Move a slice.', 'How much did each one get?', 'Count the whole pizzas.',
      'How many slices make a whole pizza?', 'Count the slices on one plate.',
      ...numbers(1, MAX_LEVEL).flatMap((level) => Array.from({ length: 300 }, () => `Everyone gets ${shareInWords(makeProblem(level))}! Fewer monsters, bigger slices! Level up!`)),
    ],
  };
  for (const [game, lines] of Object.entries(said)) for (const line of lines) assert.ok(clipsFor(game, line), `${game}: ${line}`);
});

test('lines for every game are known whichever game is open, or none', () => {
  assert.deepEqual(clipsFor('monster-feeder', 'Challenge unlocked!'), ['challenge-unlocked']);
  assert.deepEqual(clipsFor('pizza-party', 'Challenge unlocked!'), ['challenge-unlocked']);
  assert.deepEqual(clipsFor(null, 'Challenge unlocked!'), ['challenge-unlocked']);
  assert.deepEqual(clipsFor('pizza-party', 'Share them out! Challenge unlocked!'), ['share-them-out', 'challenge-unlocked']);
});
