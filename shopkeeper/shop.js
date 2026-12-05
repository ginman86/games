// The rules of Shopkeeper: what is on the shelf, what it costs, and how
// paying works. All money is in cents. No browser needed, so it can be tested.

export const MAX_LEVEL = 5;

export const ITEMS = [
  ['🍌', 'banana'], ['🍎', 'apple'], ['🧸', 'teddy'], ['⚽', 'ball'], ['🚗', 'car'], ['🍪', 'cookie'],
  ['🧃', 'juice'], ['🎈', 'balloon'], ['🖍️', 'crayon'], ['📚', 'book'], ['🦖', 'dinosaur'], ['🧁', 'cupcake'],
  ['🪁', 'kite'], ['🎨', 'paints'], ['🥕', 'carrot'], ['🍓', 'strawberry'], ['🧩', 'puzzle'], ['🪀', 'yo-yo'],
  ['🍦', 'ice cream'], ['🥨', 'pretzel'], ['🚂', 'train'], ['🤖', 'robot'], ['🍉', 'watermelon'], ['🎺', 'trumpet'],
].map(([emoji, name]) => ({ emoji, name }));

// For each level: how many things go in the basket, the cheapest and dearest
// price, the step between prices, the note the customer pays with (0 means
// exact coins), and the coins in the purse. The dearest basket always leaves
// the total inside the level, and some change to give on the change levels.
const LEVELS = [
  { basket: 2, min: 1, max: 5, step: 1, note: 0, coins: [1] },
  { basket: 2, min: 2, max: 10, step: 1, note: 0, coins: [10, 5, 1] },
  { basket: 3, min: 5, max: 33, step: 1, note: 0, coins: [25, 10, 5, 1] },
  { basket: 2, min: 5, max: 45, step: 1, note: 100, coins: [25, 10, 5, 1] },
  { basket: 3, min: 25, max: 160, step: 5, note: 500, coins: [100, 25, 10, 5] },
];
const COUNTS = { 100: 5, 25: 4, 10: 5, 5: 4, 1: 6 };

function rules(level) {
  const n = Math.round(Number(level));
  return LEVELS[Math.min(MAX_LEVEL, Math.max(1, Number.isFinite(n) ? n : 1)) - 1];
}

export function basketSize(level) {
  return rules(level).basket;
}

// The note the customer hands over, or 0 when they pay the exact amount.
export function paidWith(level) {
  return rules(level).note;
}

// Six different things with prices for the level.
export function makeShelf(level, random = Math.random) {
  const { min, max, step } = rules(level);
  const pool = [...ITEMS];
  const steps = Math.floor((max - min) / step);
  return Array.from({ length: 6 }, () => {
    const [item] = pool.splice(Math.floor(random() * pool.length), 1);
    return { ...item, price: min + step * Math.floor(random() * (steps + 1)) };
  });
}

// The coins laid out for paying `target`: [{ value, count }], biggest first.
// Level 1 is pennies only, a few more than needed so he has to stop counting.
export function coinsFor(level, target) {
  const { coins } = rules(level);
  if (coins.length === 1) return [{ value: 1, count: target + 3 }];
  return coins.map((value) => ({ value, count: COUNTS[value] }));
}

// Money being counted out towards `target`, into the till or as change.
export class Till {
  constructor(target) {
    this.target = target;
    this.amount = 0;
  }

  get done() {
    return this.amount === this.target;
  }

  add(value) {
    if (this.amount + value > this.target) return 'toomuch';
    this.amount += value;
    return this.done ? 'done' : 'ok';
  }
}

// How an amount is written: 7¢, $3.45.
export function money(cents) {
  if (cents < 100) return `${cents}¢`;
  return `$${Math.floor(cents / 100)}.${String(cents % 100).padStart(2, '0')}`;
}

// How an amount is said aloud.
export function sayMoney(cents) {
  const dollars = Math.floor(cents / 100);
  const rest = cents % 100;
  const d = `${dollars} dollar${dollars === 1 ? '' : 's'}`;
  const c = `${rest} cent${rest === 1 ? '' : 's'}`;
  if (!dollars) return c;
  return rest ? `${d} and ${c}` : d;
}

// The stops when counting up from a price to the money paid: on to the next
// ten, then the next dollar, then the note. It is how change is counted back.
export function countUp(from, to) {
  const stops = [from];
  for (const size of [10, 100]) {
    const last = stops.at(-1);
    const next = Math.ceil(last / size) * size;
    if (next > last && next < to) stops.push(next);
  }
  stops.push(to);
  return stops;
}
