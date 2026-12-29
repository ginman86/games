// The rules of Maze Chase: the mazes, how the child's monster and the grumpy
// ones move, and what wins and loses. No browser needed.
//
// Squares are counted from the top left. Everyone walks along the lines
// through the middles of the squares, so one of x and y is always whole.

// # wall, . star, o pizza slice, P the child's start, G a grumpy start.
// Every maze has ways round, so there is always somewhere to run.
export const MAZES = [
  [
    '###############',
    '#G...........G#',
    '#.###.###.###.#',
    '#......o......#',
    '#.#.###.###.#.#',
    '#.............#',
    '#.###.###.###.#',
    '#o.....P.....o#',
    '###############',
  ],
  [
    '#################',
    '#G......G......G#',
    '#.###.#.#.#.###.#',
    '#...............#',
    '#.#.###.#.###.#.#',
    '#o......o......o#',
    '#.###.#.#.#.###.#',
    '#...............#',
    '#.#.###.#.###.#.#',
    '#o......P......o#',
    '#################',
  ],
  [
    '#####################',
    '#G........G........G#',
    '#.###.###.#.###.###.#',
    '#....o.........o....#',
    '#.#.###.#.#.#.###.#.#',
    '#o........G........o#',
    '#.###.###.#.###.###.#',
    '#....o.........o....#',
    '#.#.###.#.#.#.###.#.#',
    '#o........P........o#',
    '#####################',
  ],
];

const SPEED = 4; // squares a second, for the child's monster
const HEARTS = 3;
const CATCH = 0.6; // how close, in squares, a grumpy monster has to be
const STIR_S = 1.5; // they stir this long before waking
const MAX_STEP_S = 0.1; // a longer gap between frames counts as this much
const WAYS = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
const BACK = { up: 'down', down: 'up', left: 'right', right: 'left' };
const round2 = (n) => Math.round(n * 100) / 100;

// How fierce the grumpy monsters are, by the child's age: their speed as a
// share of the child's, how keen they are, and how long a pizza slice sends
// them to sleep. A later maze is bigger and has more of them, so each one is
// a little slower and less keen there. They are never as fast as the child.
// The numbers were settled by playing: see the README.
export function settings(level, age) {
  const [share, keen, sleepS] = age >= 9 ? [0.75, 0.55, 7] : age >= 7 ? [0.62, 0.4, 8] : [0.5, 0.25, 10];
  const more = Math.max(0, level - 1);
  return {
    speed: SPEED,
    grumpySpeed: SPEED * round2(share - 0.03 * more),
    keen: round2(keen - 0.05 * more),
    sleepS,
  };
}

// Which way a finger went, or null if it hardly moved.
export function swipeDir(dx, dy, minPx = 24) {
  if (Math.max(Math.abs(dx), Math.abs(dy)) < minPx) return null;
  if (Math.abs(dx) >= Math.abs(dy)) return dx > 0 ? 'right' : 'left';
  return dy > 0 ? 'down' : 'up';
}

const isOpen = (cells, x, y, dir) => (cells[y + WAYS[dir][1]]?.[x + WAYS[dir][0]] ?? '#') !== '#';

// The way a grumpy monster standing on square `at` goes next. A keen one
// takes the way that brings it closest to the child; otherwise any way.
// Never straight back, except out of a dead end.
export function grumpyWay(cells, at, dir, me, keen, random) {
  const open = Object.keys(WAYS).filter((way) => isOpen(cells, at.x, at.y, way));
  const ways = open.filter((way) => way !== BACK[dir]);
  if (!ways.length) return open[0] ?? null;
  if (ways.length === 1) return ways[0];
  if (random() < keen) {
    const far = (way) => Math.hypot(at.x + WAYS[way][0] - me.x, at.y + WAYS[way][1] - me.y);
    return ways.reduce((best, way) => (far(way) < far(best) ? way : best));
  }
  return ways[Math.min(ways.length - 1, Math.floor(random() * ways.length))];
}

const onSquare = (m) => Number.isInteger(m.x) && Number.isInteger(m.y);

// Moves `m` up to `far` squares along its line. `choose` sets m.dir each
// time it stands on a square; `arrive` is called as it reaches one.
function walk(m, far, choose, arrive) {
  for (let turns = 0; far > 1e-9 && turns < 8; turns++) {
    if (onSquare(m)) choose(m);
    if (!m.dir) return;
    const [dx, dy] = WAYS[m.dir];
    const axis = dx ? 'x' : 'y';
    const sign = dx || dy;
    const next = sign > 0 ? Math.floor(m[axis]) + 1 : Math.ceil(m[axis]) - 1;
    const gap = Math.abs(next - m[axis]);
    if (far >= gap - 1e-9) {
      m[axis] = next;
      far -= gap;
      arrive(m);
    } else {
      m[axis] += sign * far;
      far = 0;
    }
  }
}

export class Maze {
  #want = null; // the way the child last asked for
  #starts;
  #random;
  #stirred = false;

  // `level` is 1, 2 or 3, or a maze of one's own for trying the rules out.
  constructor(level, age, random = Math.random) {
    const rows = Array.isArray(level) ? level : MAZES[level - 1];
    Object.assign(this, settings(Array.isArray(level) ? 1 : level, age));
    this.#random = random;
    this.#starts = { me: null, grumpies: [] };
    this.cells = rows.map((row, y) => [...row].map((c, x) => {
      if (c === 'P') this.#starts.me = { x, y };
      if (c === 'G') this.#starts.grumpies.push({ x, y });
      return c === 'P' || c === 'G' ? ' ' : c;
    }));
    this.starsLeft = this.cells.flat().filter((c) => c === '.').length;
    this.hearts = HEARTS;
    this.sleepLeft = 0;
    this.status = 'ready';
    this.#toStarts();
  }

  #toStarts() {
    this.#want = null;
    this.me = { ...this.#starts.me, dir: null };
    this.grumpies = this.#starts.grumpies.map((g) => ({ ...g, dir: null, asleep: false }));
    this.sleepLeft = 0;
  }

  // Turns the child's monster. A way that is not open yet is remembered
  // and taken at the next square where it is.
  steer(dir) {
    if (!WAYS[dir] || (this.status !== 'ready' && this.status !== 'playing')) return;
    this.status = 'playing';
    this.#want = dir;
    if (this.me.dir === BACK[dir]) this.me.dir = dir;
  }

  // After being caught: everyone back to where they started.
  carryOn() {
    if (this.status !== 'caught') return;
    this.#toStarts();
    this.status = 'ready';
  }

  // Moves everything on by `dt` seconds. Returns what happened: 'star',
  // 'pizza', 'stir', 'wake', 'caught', 'lost', 'won'.
  step(dt) {
    if (this.status !== 'playing' || !(dt > 0)) return [];
    dt = Math.min(dt, MAX_STEP_S);
    const events = [];
    const { cells, me } = this;

    walk(me, this.speed * dt, () => {
      if (this.#want && isOpen(cells, me.x, me.y, this.#want)) me.dir = this.#want;
      else if (me.dir && !isOpen(cells, me.x, me.y, me.dir)) me.dir = null;
    }, () => {
      const here = cells[me.y][me.x];
      if (here === '.') {
        this.starsLeft--;
        events.push('star');
      } else if (here === 'o') {
        this.sleepLeft = this.sleepS;
        this.#stirred = false;
        for (const g of this.grumpies) g.asleep = true;
        events.push('pizza');
      }
      cells[me.y][me.x] = ' ';
    });
    // It stops where it stands if the way ahead is shut.
    if (onSquare(me) && me.dir && !isOpen(cells, me.x, me.y, me.dir) && !(this.#want && isOpen(cells, me.x, me.y, this.#want))) me.dir = null;

    if (this.starsLeft === 0) {
      this.status = 'won';
      events.push('won');
      return events;
    }
    if (events.includes('pizza')) return events;

    if (this.sleepLeft > 0) {
      this.sleepLeft = Math.max(0, this.sleepLeft - dt);
      if (this.sleepLeft === 0) {
        for (const g of this.grumpies) g.asleep = false;
        events.push('wake');
      } else if (this.sleepLeft < STIR_S && !this.#stirred) {
        this.#stirred = true;
        events.push('stir');
      }
      return events;
    }

    for (const g of this.grumpies) {
      walk(g, this.grumpySpeed * dt, () => {
        g.dir = grumpyWay(cells, g, g.dir, me, this.keen, this.#random);
      }, () => {});
    }
    if (this.grumpies.some((g) => Math.hypot(g.x - me.x, g.y - me.y) < CATCH)) {
      this.hearts--;
      this.status = this.hearts > 0 ? 'caught' : 'lost';
      events.push('caught');
      if (this.status === 'lost') events.push('lost');
    }
    return events;
  }
}
