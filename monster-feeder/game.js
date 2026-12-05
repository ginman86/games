// The rules of Monster Feeder: the sums, the levels, and how feeding works.
// No browser needed, so it can be tested on its own.

export const MAX_LEVEL = 8;
const UP_AFTER = 3; // first-try answers in a row to move up
const DOWN_AFTER = 2; // misses in a row to move down

// A whole number from min to max, both included.
function between(min, max, random) {
  return min + Math.floor(random() * (max - min + 1));
}

function clampLevel(level) {
  const n = Math.round(Number(level));
  if (!Number.isFinite(n)) return 1;
  return Math.min(MAX_LEVEL, Math.max(1, n));
}

function add(a, b, missing = 'result') {
  const p = { a, b, op: '+', result: a + b, missing };
  return { ...p, answer: p[missing] };
}

function subtract(a, b) {
  return { a, b, op: '-', result: a - b, missing: 'result', answer: a - b };
}

function times(a, b, random) {
  if (random() < 0.5) [a, b] = [b, a];
  return { a, b, op: '*', result: a * b, missing: 'result', answer: a * b };
}

// A sum for the level: `a op b = result`, with the part named by `missing`
// left for the child to work out.
export function makeProblem(level, random = Math.random) {
  switch (clampLevel(level)) {
    case 1: {
      const a = between(1, 9, random);
      return add(a, between(1, 10 - a, random));
    }
    case 2: {
      const a = between(2, 10, random);
      return add(a, between(Math.max(1, 11 - a), 10, random));
    }
    case 3: {
      const a = between(3, 20, random);
      return subtract(a, between(1, a - 1, random));
    }
    case 4: {
      const a = between(1, 12, random);
      return add(a, between(1, Math.min(10, 20 - a), random), 'b');
    }
    case 6:
      return times([2, 5, 10][between(0, 2, random)], between(1, 10, random), random);
    case 7:
      return times(between(2, 10, random), between(2, 10, random), random);
    case 8:
      return times(between(11, 12, random), between(2, 12, random), random);
    default: {
      if (random() < 0.5) {
        const a = between(10, 89, random);
        return add(a, between(Math.max(1, 21 - a), Math.min(60, 100 - a), random));
      }
      const a = between(30, 100, random);
      return subtract(a, between(1, a - 21, random));
    }
  }
}

// Keeps the stars and decides when the sums get harder or easier.
export class Progress {
  #hits = 0;
  #misses = 0;

  constructor(level = 1, stars = 0) {
    this.level = clampLevel(level);
    const n = Math.floor(Number(stars));
    this.stars = Number.isFinite(n) && n > 0 ? n : 0;
  }

  setLevel(level) {
    this.level = clampLevel(level);
    this.#hits = 0;
    this.#misses = 0;
  }

  // Call when a monster has been fed. `firstTry` is whether the sum was
  // answered without a wrong go. Returns 'up', 'down' or null.
  record(firstTry) {
    this.stars++;
    if (firstTry) {
      this.#misses = 0;
      if (++this.#hits < UP_AFTER) return null;
      this.#hits = 0;
      if (this.level === MAX_LEVEL) return null;
      this.level++;
      return 'up';
    }
    this.#hits = 0;
    if (++this.#misses < DOWN_AFTER) return null;
    this.#misses = 0;
    if (this.level === 1) return null;
    this.level--;
    return 'down';
  }
}

// One monster's meal: it wants exactly `target` apples.
export class Feeding {
  constructor(target) {
    this.target = target;
    this.eaten = 0;
  }

  get done() {
    return this.eaten === this.target;
  }

  // Offers `amount` apples (1, or 10 for a crate).
  feed(amount) {
    if (this.eaten + amount > this.target) return 'toomuch';
    this.eaten += amount;
    return this.done ? 'done' : 'ate';
  }
}

// How many apples are in each stack on the tray. A times sum is fed in its
// own groups (6 x 7 is six stacks of 7); everything else in tens.
export function groupSize(problem) {
  return problem.op === '*' && problem.b >= 2 ? problem.b : 10;
}

// What goes on the tray for a meal of `target` apples: single apples for a
// small meal, stacks of `group` as well for a big one. There are always a few
// more than needed, so he has to stop at the right number.
export function supply(target, group = 10) {
  if (target <= 20) return { crates: 0, apples: target + 3 };
  return { crates: Math.floor(target / group) + 1, apples: 12 };
}
