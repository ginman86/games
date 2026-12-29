import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MAZES, Maze, settings, swipeDir, grumpyWay } from './maze.js';

const near = (a, b) => Math.abs(a - b) < 1e-6;
const steps = (maze, seconds, dt = 0.05) => {
  const all = [];
  for (let t = 0; t < seconds - 1e-9; t += dt) all.push(...maze.step(dt));
  return all;
};
// Steps until something in `until` happens (or 20 seconds pass).
const until = (maze, ...events) => {
  for (let i = 0; i < 400; i++) {
    const got = maze.step(0.05);
    if (got.some((e) => events.includes(e))) return got;
  }
  return [];
};
const RING = ['#####', '#P..#', '#.#.#', '#...#', '#####'];

test('every maze is a walled rectangle with everything reachable and no dead ends', () => {
  assert.equal(MAZES.length, 3);
  MAZES.forEach((rows, i) => {
    const w = rows[0].length, h = rows.length;
    const at = (x, y) => rows[y]?.[x] ?? '#';
    for (const row of rows) assert.equal(row.length, w, `maze ${i + 1} is ragged`);
    for (let x = 0; x < w; x++) assert.ok(at(x, 0) === '#' && at(x, h - 1) === '#');
    for (let y = 0; y < h; y++) assert.ok(at(0, y) === '#' && at(w - 1, y) === '#');
    const all = rows.join('');
    assert.equal(all.split('P').length - 1, 1);
    assert.equal(all.split('G').length - 1, i + 2);
    const slices = all.split('o').length - 1;
    assert.ok(slices >= 2 && slices <= 8);
    assert.match(all, /^[#.oPG ]+$/);
    const start = { x: rows.find((r) => r.includes('P')).indexOf('P'), y: rows.findIndex((r) => r.includes('P')) };
    const seen = new Set([`${start.x},${start.y}`]);
    for (const todo = [start]; todo.length; ) {
      const { x, y } = todo.pop();
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const key = `${x + dx},${y + dy}`;
        if (at(x + dx, y + dy) !== '#' && !seen.has(key)) { seen.add(key); todo.push({ x: x + dx, y: y + dy }); }
      }
    }
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      if (at(x, y) === '#') continue;
      assert.ok(seen.has(`${x},${y}`), `maze ${i + 1}: ${x},${y} cannot be reached`);
      const ways = [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([dx, dy]) => at(x + dx, y + dy) !== '#').length;
      assert.ok(ways >= 2, `maze ${i + 1}: ${x},${y} is a dead end`);
    }
  });
  assert.ok(MAZES[0][0].length < MAZES[1][0].length && MAZES[1][0].length < MAZES[2][0].length);
});

test('settings follow the age bands and never let a grumpy match the child', () => {
  assert.deepEqual(settings(1, 5), { speed: 4, grumpySpeed: 2, keen: 0.25, sleepS: 10 });
  assert.deepEqual(settings(1, null), settings(1, 5));
  assert.deepEqual(settings(1, 6), settings(1, 5));
  assert.deepEqual(settings(1, 7), { speed: 4, grumpySpeed: 2.48, keen: 0.4, sleepS: 8 });
  assert.deepEqual(settings(1, 8), settings(1, 7));
  assert.deepEqual(settings(1, 9), { speed: 4, grumpySpeed: 3, keen: 0.55, sleepS: 7 });
  for (const level of [1, 2, 3]) for (const age of [null, 4, 7, 9, 40]) assert.ok(settings(level, age).grumpySpeed < settings(level, age).speed);
});

// A later maze is bigger and has more of them, which is what makes it harder.
test('with more grumpy monsters about, each one is a little slower and less keen', () => {
  assert.deepEqual(settings(2, 5), { speed: 4, grumpySpeed: 1.88, keen: 0.2, sleepS: 10 });
  assert.deepEqual(settings(3, 12), { speed: 4, grumpySpeed: 2.76, keen: 0.45, sleepS: 7 });
});

test('a swipe needs to be long enough, and takes its longer side', () => {
  assert.equal(swipeDir(5, 3), null);
  assert.equal(swipeDir(40, 30), 'right');
  assert.equal(swipeDir(-40, 30), 'left');
  assert.equal(swipeDir(-10, -60), 'up');
  assert.equal(swipeDir(10, 60), 'down');
  assert.equal(swipeDir(10, 0, 8), 'right');
});

test('a maze starts ready, with three hearts, a star on every open square but the starts', () => {
  const maze = new Maze(1, 5);
  assert.equal(maze.status, 'ready');
  assert.equal(maze.hearts, 3);
  assert.equal(maze.grumpies.length, 2);
  const open = MAZES[0].join('').split('').filter((c) => c === '.').length;
  assert.equal(maze.starsLeft, open);
  assert.equal(new Maze(3, 5).grumpies.length, 4);
});

test('nothing moves until the child first steers', () => {
  const maze = new Maze(1, 5, () => 0);
  const before = JSON.stringify([maze.me, maze.grumpies]);
  assert.deepEqual(steps(maze, 1), []);
  assert.equal(JSON.stringify([maze.me, maze.grumpies]), before);
  maze.steer('left');
  assert.equal(maze.status, 'playing');
  maze.step(0.1);
  assert.notEqual(JSON.stringify(maze.grumpies), JSON.stringify(JSON.parse(before)[1]));
});

test('steering somewhere that is not a direction does nothing', () => {
  const maze = new Maze(RING, 5);
  maze.steer('sideways');
  assert.equal(maze.status, 'ready');
});

test('the child walks at four squares a second, gathers stars and stops at a wall', () => {
  const maze = new Maze(RING, 5);
  assert.equal(maze.starsLeft, 7);
  maze.steer('right');
  maze.step(0.1);
  assert.ok(near(maze.me.x, 1.4) && maze.me.y === 1);
  const events = steps(maze, 1);
  assert.deepEqual(events, ['star', 'star']);
  assert.deepEqual(maze.me, { x: 3, y: 1, dir: null });
  assert.equal(maze.starsLeft, 5);
});

test('a turn asked for early is remembered and taken at the corner', () => {
  const maze = new Maze(RING, 5);
  maze.steer('right');
  maze.step(0.1);
  maze.steer('down'); // a wall below here, so not yet
  steps(maze, 0.2);
  assert.equal(maze.me.y, 1);
  steps(maze, 1.2);
  assert.deepEqual(maze.me, { x: 3, y: 3, dir: null });
});

test('turning back happens at once', () => {
  const maze = new Maze(RING, 5);
  maze.steer('right');
  maze.step(0.1);
  maze.steer('left');
  maze.step(0.05);
  assert.ok(near(maze.me.x, 1.2));
});

test('a grumpy monster walks at its own speed', () => {
  const maze = new Maze(['#########', '#P.....G#', '#########'], 5, () => 0);
  maze.steer('left');
  maze.step(0.1);
  assert.ok(near(maze.grumpies[0].x, 7 - 0.2));
});

test('being caught costs a heart, and everyone goes back to their starts', () => {
  const maze = new Maze(['#########', '#P.....G#', '#########'], 5, () => 0);
  maze.steer('right');
  assert.deepEqual(until(maze, 'caught'), ['caught']);
  assert.equal(maze.hearts, 2);
  assert.equal(maze.status, 'caught');
  const left = maze.starsLeft;
  assert.ok(left < 5);
  assert.deepEqual(steps(maze, 0.5), []); // waiting to carry on
  maze.carryOn();
  assert.equal(maze.status, 'ready');
  assert.deepEqual(maze.me, { x: 1, y: 1, dir: null });
  assert.deepEqual(maze.grumpies.map((g) => [g.x, g.y]), [[7, 1]]);
  assert.equal(maze.starsLeft, left); // gathered stars stay gathered
});

test('the third catch loses the game', () => {
  const maze = new Maze(['#########', '#P.....G#', '#########'], 5, () => 0);
  for (let i = 0; i < 2; i++) { maze.steer('left'); until(maze, 'caught'); maze.carryOn(); }
  maze.steer('left');
  assert.deepEqual(until(maze, 'caught'), ['caught', 'lost']);
  assert.equal(maze.hearts, 0);
  assert.equal(maze.status, 'lost');
  maze.carryOn();
  assert.equal(maze.status, 'lost');
  maze.steer('right');
  assert.deepEqual(steps(maze, 0.5), []);
});

test('a pizza slice sends the grumpy monsters to sleep, and a sleeping one is safe to pass', () => {
  const maze = new Maze(['##########', '#Po...G..#', '##########'], 5, () => 0);
  maze.steer('right');
  assert.deepEqual(until(maze, 'pizza'), ['pizza']);
  assert.equal(maze.sleepLeft, 10);
  assert.ok(maze.grumpies.every((g) => g.asleep));
  const where = maze.grumpies[0].x;
  const events = steps(maze, 1.2); // walks right past it
  assert.ok(!events.includes('caught'));
  assert.ok(maze.me.x > where);
  assert.equal(maze.grumpies[0].x, where);
  assert.equal(maze.status, 'playing');
});

test('they stir once before waking, then come after the child again', () => {
  const maze = new Maze(['##########', '#Po.....G#', '#.######.#', '#........#', '##########'], 5, () => 0);
  maze.steer('right');
  until(maze, 'pizza');
  maze.steer('left');
  const events = steps(maze, 10.2);
  assert.equal(events.filter((e) => e === 'stir').length, 1);
  assert.equal(events.filter((e) => e === 'wake').length, 1);
  assert.ok(events.indexOf('stir') < events.indexOf('wake'));
  assert.equal(maze.sleepLeft, 0);
  assert.ok(maze.grumpies.every((g) => !g.asleep));
});

test('a second slice starts the sleep again, and eaten slices stay eaten', () => {
  const maze = new Maze(['###########', '#Po..o...G#', '###########'], 5, () => 0);
  maze.steer('right');
  until(maze, 'pizza');
  maze.step(0.05);
  assert.ok(maze.sleepLeft < 10);
  until(maze, 'pizza');
  assert.equal(maze.sleepLeft, 10);
  assert.equal(maze.cells[1][2], ' ');
  assert.equal(maze.cells[1][5], ' ');
});

test('the last star wins, even with a grumpy monster right beside the child', () => {
  const maze = new Maze(['#####', '#P.G#', '#####'], 5, () => 0);
  maze.steer('right');
  assert.deepEqual(until(maze, 'won', 'caught'), ['star', 'won']);
  assert.equal(maze.status, 'won');
  assert.equal(maze.hearts, 3);
  assert.deepEqual(steps(maze, 0.5), []);
});

test('a long gap between frames moves nobody further than a short one', () => {
  const a = new Maze(1, 5, () => 0), b = new Maze(1, 5, () => 0);
  a.steer('right'); b.steer('right');
  a.step(5); b.step(0.1);
  assert.deepEqual(a.me, b.me);
  assert.deepEqual(a.grumpies, b.grumpies);
  assert.deepEqual(a.step(0), []);
  assert.deepEqual(a.step(-1), []);
  assert.deepEqual(a.step(NaN), []);
  assert.deepEqual(a.me, b.me);
});

test('nobody ever ends up inside a wall, however the child steers', () => {
  let seed = 7;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (const level of [1, 2, 3]) {
    const maze = new Maze(level, 9, random);
    for (let i = 0; i < 4000; i++) {
      if (i % 7 === 0) maze.steer(['up', 'down', 'left', 'right'][Math.floor(random() * 4)]);
      maze.step(0.016 + random() * 0.09);
      if (maze.status === 'caught') maze.carryOn();
      if (maze.status === 'lost' || maze.status === 'won') break;
      for (const m of [maze.me, ...maze.grumpies]) {
        assert.ok(Number.isInteger(m.x) || Number.isInteger(m.y), 'off the grid lines');
        for (const [x, y] of [[Math.floor(m.x), Math.floor(m.y)], [Math.ceil(m.x), Math.ceil(m.y)]]) assert.notEqual(MAZES[level - 1][y][x], '#');
      }
    }
  }
});

test('a keen grumpy monster takes the way that brings it closer, but never straight back', () => {
  const cells = MAZES[0].map((row) => [...row]);
  const keen = () => 0;
  assert.equal(grumpyWay(cells, { x: 5, y: 3 }, 'right', { x: 13, y: 1 }, 0.5, keen), 'right');
  assert.equal(grumpyWay(cells, { x: 5, y: 3 }, 'right', { x: 5, y: 1 }, 0.5, keen), 'up');
  assert.equal(grumpyWay(cells, { x: 5, y: 3 }, 'right', { x: 1, y: 3 }, 0.5, keen), 'up'); // the child is behind it
});

test('one that is not keen wanders, but still never straight back', () => {
  const cells = MAZES[0].map((row) => [...row]);
  const from = (...values) => () => values.shift();
  assert.equal(grumpyWay(cells, { x: 5, y: 3 }, 'right', { x: 5, y: 1 }, 0.5, from(0.99, 0.99)), 'right');
  assert.equal(grumpyWay(cells, { x: 5, y: 3 }, 'right', { x: 13, y: 1 }, 0.5, from(0.99, 0)), 'up');
  for (let i = 0; i < 50; i++) assert.notEqual(grumpyWay(cells, { x: 5, y: 3 }, 'right', { x: 1, y: 3 }, 0, Math.random), 'left');
});

test('a grumpy monster turns back only in a dead end, and one standing still may go any way', () => {
  const cells = ['#####', '#...#', '#####'].map((row) => [...row]);
  assert.equal(grumpyWay(cells, { x: 1, y: 1 }, 'left', { x: 1, y: 1 }, 1, () => 0), 'right');
  assert.equal(grumpyWay(cells, { x: 2, y: 1 }, null, { x: 1, y: 1 }, 1, () => 0), 'left');
  assert.equal(grumpyWay([['#', '#', '#'], ['#', '.', '#'], ['#', '#', '#']], { x: 1, y: 1 }, null, { x: 1, y: 1 }, 1, () => 0), null);
});
