// The rules of Pizza Party: fractions as fair sharing. No browser needed, so
// it can be tested on its own.

export const MAX_LEVEL = 4;
export const CUTS = [2, 3, 4, 5, 6, 8]; // how many slices a pizza can be cut into

const range = (min, max) => Array.from({ length: max - min + 1 }, (_, i) => min + i);
const pairs = (pizzas, monsters, keep) => pizzas.flatMap((p) => monsters.filter((m) => keep(p, m)).map((m) => [p, m]));

// Every round each level can have, as [pizzas, monsters].
const LEVELS = [
  pairs([1], range(2, 4), () => true),
  pairs([1], CUTS, () => true),
  pairs(range(2, 4), range(3, 6), (p, m) => m > p),
  pairs(range(3, 7), range(2, 4), (p, m) => p > m && p % m !== 0),
];
const ASK_LEVEL = 2; // starts with "Which gives a bigger slice?"

function pick(list, random) {
  return list[Math.floor(random() * list.length)];
}

export function simplest(top, bottom) {
  let [a, b] = [top, bottom];
  while (b) [a, b] = [b, a % b];
  return [top / a, bottom / a];
}

// Each monster gets `whole` pizzas and `top`/`bottom` of another; `toCut` is
// how many pizzas are left once the whole ones have gone round. `other` is
// the number of monsters to compare with, on the level that asks.
export function makeProblem(level, random = Math.random) {
  const n = Math.round(Number(level));
  const at = Math.min(MAX_LEVEL, Math.max(1, Number.isFinite(n) ? n : 1));
  const [pizzas, monsters] = pick(LEVELS[at - 1], random);
  const toCut = pizzas % monsters;
  const [top, bottom] = simplest(toCut, monsters);
  const other = at === ASK_LEVEL ? pick(CUTS.filter((c) => Math.abs(c - monsters) >= 2), random) : 0;
  return { pizzas, monsters, whole: Math.floor(pizzas / monsters), toCut, top, bottom, other };
}

export function sameRound(a, b) {
  return a.pizzas === b.pizzas && a.monsters === b.monsters;
}

// Whether this many pizzas, cut this way, can be shared out exactly.
export function works(pizzas, monsters, cut) {
  return (pizzas * cut) % monsters === 0;
}

// Any fraction equal to the share is right. If not, says which number to
// give a hint about.
export function judge(problem, cut, top, bottom) {
  if (bottom > 0 && top * problem.bottom === problem.top * bottom) return 'right';
  return bottom === cut ? 'top' : 'bottom';
}

const NUMBERS = ['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven'];
const PARTS = { 2: ['half', 'halves'], 3: ['third', 'thirds'], 4: ['quarter', 'quarters'], 5: ['fifth', 'fifths'], 6: ['sixth', 'sixths'], 8: ['eighth', 'eighths'] };

// The share the way people say it: "three quarters", "one and a half".
export function shareInWords({ whole, top, bottom }) {
  const part = PARTS[bottom][top === 1 ? 0 : 1];
  if (!whole) return `${NUMBERS[top]} ${part}`;
  return `${NUMBERS[whole]} and ${top === 1 ? 'a' : NUMBERS[top]} ${part}`;
}

// One party: the pizzas on the table and what is on each monster's plate.
export class Party {
  constructor(problem) {
    this.problem = problem;
    this.wholes = 0; // whole pizzas each monster has been given
    this.cut = 0; // slices to a pizza, or 0 while they are still whole
    this.table = []; // for each cut pizza, which of its slices are still there
    this.plates = Array(problem.monsters).fill(0); // slices on each plate
  }

  get pizzasLeft() {
    return this.problem.pizzas - this.wholes * this.problem.monsters;
  }

  // Gives every monster a whole pizza, while there are enough.
  dealWhole() {
    if (this.wholes >= this.problem.whole) return false;
    this.wholes++;
    return true;
  }

  cutInto(cut) {
    if (this.status !== 'cut' || !CUTS.includes(cut)) return false;
    this.cut = cut;
    this.table = Array.from({ length: this.problem.toCut }, () => Array(cut).fill(true));
    return true;
  }

  // Puts the cut pizzas back together, to try another cut.
  together() {
    this.cut = 0;
    this.table = [];
    this.plates.fill(0);
  }

  get #left() {
    return this.table.flat().filter(Boolean).length;
  }

  // Gives slice `s` of pizza `k` to one monster.
  give(k, s, to) {
    if (!this.table[k]?.[s] || !(to in this.plates)) return false;
    this.table[k][s] = false;
    this.plates[to]++;
    return true;
  }

  // Gives every monster one slice, starting with pizza `k`.
  dealRound(k) {
    if (this.#left < this.plates.length) return false;
    const order = [k, ...this.table.keys()];
    for (const i of this.plates.keys()) {
      const from = order.find((p) => this.table[p]?.includes(true));
      this.give(from, this.table[from].indexOf(true), i);
    }
    return true;
  }

  // Gives a slice to whoever has fewest, to even things up. Not when everyone
  // has the same, or leftovers would seem to share out.
  dealOne(k) {
    const least = Math.min(...this.plates);
    const from = [k, ...this.table.keys()].find((p) => this.table[p]?.includes(true));
    if (from === undefined || this.plates.every((n) => n === least)) return false;
    return this.give(from, this.table[from].indexOf(true), this.plates.indexOf(least));
  }

  // Puts a slice from a plate back on the table.
  takeBack(i) {
    if (!this.plates[i]) return false;
    const k = this.table.findIndex((slices) => slices.includes(false));
    this.table[k][this.table[k].indexOf(false)] = true;
    this.plates[i]--;
    return true;
  }

  // 'wholes' while whole pizzas can still go round, 'cut' when it is time to
  // choose a cut, then 'dealing', and at the end 'fair', 'uneven' (this cut
  // works but the plates differ) or 'wont' (this cut can never share out).
  get status() {
    if (this.wholes < this.problem.whole) return 'wholes';
    if (!this.cut) return 'cut';
    const left = this.#left;
    const same = this.plates.every((n) => n === this.plates[0]);
    const good = works(this.problem.toCut, this.plates.length, this.cut);
    if (left === 0) return !good ? 'wont' : same ? 'fair' : 'uneven';
    return !good && same && left < this.plates.length ? 'wont' : 'dealing';
  }
}
