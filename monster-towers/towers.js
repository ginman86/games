// The rules of Monster Towers: finding the average by levelling towers of
// blocks. No browser needed, so it can be tested on its own.

export const MAX_LEVEL = 4;
export const MAX_HEIGHT = 10;

// For each level: how many monsters, what their average height is, how short
// and tall they can be, whether a guess comes first, and whether the answer
// is worked out as a sum before any blocks move.
const LEVELS = [
  { monsters: [3, 3], average: [2, 4], heights: [1, 6], guess: false, sumFirst: false },
  { monsters: [3, 5], average: [3, 6], heights: [1, 9], guess: false, sumFirst: false },
  { monsters: [3, 5], average: [3, 6], heights: [1, 9], guess: true, sumFirst: false },
  { monsters: [3, 5], average: [3, 8], heights: [1, 10], guess: false, sumFirst: true },
];

function between([min, max], random) {
  return min + Math.floor(random() * (max - min + 1));
}

// Starts with every tower at the average and moves blocks about at random, so
// the average is always a whole number. Somebody always ends up too tall.
export function makeProblem(level, random = Math.random) {
  const wanted = Math.round(Number(level));
  const rules = LEVELS[Math.min(MAX_LEVEL, Math.max(1, Number.isFinite(wanted) ? wanted : 1)) - 1];
  const n = between(rules.monsters, random);
  const average = between(rules.average, random);
  const [shortest, tallest] = rules.heights;
  const heights = Array(n).fill(average);
  for (let i = 0; i < n * average; i++) {
    const from = between([0, n - 1], random);
    const to = between([0, n - 1], random);
    if (from === to || heights[from] <= shortest || heights[to] >= tallest) continue;
    heights[from]--;
    heights[to]++;
  }
  if (heights.every((h) => h === average)) {
    heights[0]--;
    heights[1]++;
  }
  return { heights, average, total: n * average, guess: rules.guess, sumFirst: rules.sumFirst };
}

// Whether two rounds have the same heights, in any order.
export function sameHeights(a, b) {
  const sorted = (list) => [...list].sort((x, y) => x - y).join();
  return sorted(a) === sorted(b);
}

// The towers while blocks are being moved. `real` is how tall each monster
// really is; `now` is how many blocks its tower has at the moment.
export class Towers {
  constructor(heights) {
    this.real = [...heights];
    this.now = [...heights];
  }

  get isLevel() {
    return this.now.every((h) => h === this.now[0]);
  }

  // Moves the top block of one tower onto another.
  move(from, to) {
    if (from === to || !(from in this.now) || !(to in this.now)) return false;
    if (this.now[from] < 1 || this.now[to] >= MAX_HEIGHT) return false;
    this.now[from]--;
    this.now[to]++;
    return true;
  }

  // Moves a block to the shortest tower. Returns which one, or -1 if this
  // tower is already as short as any.
  moveToShortest(from) {
    const least = Math.min(...this.now);
    if (this.now[from] === least) return -1;
    const to = this.now.indexOf(least);
    return this.move(from, to) ? to : -1;
  }

  // One step of the computer levelling the towers, or null when it is done.
  levelNext() {
    if (this.isLevel) return null;
    const from = this.now.indexOf(Math.max(...this.now));
    const to = this.now.indexOf(Math.min(...this.now));
    return this.move(from, to) ? { from, to } : null;
  }
}

// Whether a monster this tall can walk through a door as tall as the average.
export function fits(height, average) {
  return height <= average;
}

// The order the monsters go to the door: shortest first.
export function doorOrder(heights) {
  return heights.map((_, i) => i).sort((a, b) => heights[a] - heights[b]);
}

export function judgeGuess(guess, average) {
  const off = Math.abs(guess - average);
  return off === 0 ? 'exact' : off === 1 ? 'close' : 'far';
}
