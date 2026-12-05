// The rules of Monster Picnic: sharing apples fairly between monsters.
// No browser needed, so it can be tested on its own.

export const MAX_LEVEL = 5;

// For each level: how many monsters share, how many each one ends up with,
// whether the apples are dealt out before the answer is asked for, and
// whether there are leftovers for the pet.
const LEVELS = [
  { sharers: [2, 3], each: [1, 4], dealFirst: true, leftovers: false },
  { sharers: [2, 5], each: [2, 5], dealFirst: true, leftovers: false },
  { sharers: [2, 5], each: [1, 10], dealFirst: false, leftovers: false },
  { sharers: [2, 10], each: [1, 10], dealFirst: false, leftovers: false },
  { sharers: [2, 4], each: [1, 5], dealFirst: true, leftovers: true },
];

function between([min, max], random) {
  return min + Math.floor(random() * (max - min + 1));
}

// A sharing problem: `total` apples between `sharers` monsters gives `each`
// apiece with `left` over.
export function makeProblem(level, random = Math.random) {
  const n = Math.round(Number(level));
  const rules = LEVELS[Math.min(MAX_LEVEL, Math.max(1, Number.isFinite(n) ? n : 1)) - 1];
  const sharers = between(rules.sharers, random);
  const each = between(rules.each, random);
  const left = rules.leftovers ? between([1, sharers - 1], random) : 0;
  return { total: sharers * each + left, sharers, each, left, dealFirst: rules.dealFirst };
}

// One picnic: a basket of apples, a plate for each monster, and a bowl for
// the pet's leftovers.
export class Picnic {
  constructor(total, sharers) {
    this.basket = total;
    this.plates = Array(sharers).fill(0);
    this.pet = 0;
  }

  // Puts one apple from the basket on plate `i`.
  deal(i) {
    if (this.basket < 1 || !(i in this.plates)) return false;
    this.basket--;
    this.plates[i]++;
    return true;
  }

  // Deals one apple to whoever has fewest. Returns the plate, or -1.
  dealNext() {
    const i = this.plates.indexOf(Math.min(...this.plates));
    return this.deal(i) ? i : -1;
  }

  takeBack(i) {
    if (!this.plates[i]) return false;
    this.plates[i]--;
    this.basket++;
    return true;
  }

  toPet() {
    if (this.basket < 1) return false;
    this.basket--;
    this.pet++;
    return true;
  }

  petBack() {
    if (this.pet < 1) return false;
    this.pet--;
    this.basket++;
    return true;
  }

  // 'dealing' while apples are in the basket; then 'fair' if every monster
  // has the same and the pet has only what could not be shared.
  get status() {
    if (this.basket > 0) return 'dealing';
    return this.grumpy.length ? 'unfair' : 'fair';
  }

  // The monsters with a reason to complain once the basket is empty: those
  // with less than another, or everyone if the pet got apples they could
  // have shared.
  get grumpy() {
    const most = Math.max(...this.plates);
    const short = this.plates.flatMap((n, i) => (n < most ? [i] : []));
    if (short.length) return short;
    return this.pet >= this.plates.length ? this.plates.map((_, i) => i) : [];
  }
}
