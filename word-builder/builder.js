// The rules of Word Builder: the words, how they break into sounds, and how
// a word is built from letter tiles. No browser needed, so it can be tested.

export const MAX_LEVEL = 5;

// Every letter and letter pair there is a recorded sound for (sounds/<name>.wav).
export const SOUNDS = [
  ...'abcdefghijklmnoprstuvwxyz',
  'sh', 'ch', 'ck', 'll', 'oo', 'ee', 'ar', 'or',
];

// Words are written with spaces between their sounds: "sh i p".
function words(list) {
  return list.map(([spelled, emoji]) => {
    const parts = spelled.split(' ');
    return { word: parts.join(''), parts, emoji };
  });
}

// Three sounds, one letter each.
const SHORT = words([
  ['c a t', '🐱'], ['d o g', '🐶'], ['s u n', '☀️'], ['p i g', '🐷'], ['b u s', '🚌'], ['h a t', '🎩'],
  ['b e d', '🛏️'], ['c u p', '🥤'], ['f o x', '🦊'], ['h e n', '🐔'], ['b u g', '🐛'], ['b a t', '🦇'],
  ['v a n', '🚐'], ['w e b', '🕸️'], ['n u t', '🥜'], ['l o g', '🪵'], ['b o x', '📦'], ['p e n', '🖊️'],
  ['m a p', '🗺️'], ['a n t', '🐜'], ['p a n', '🍳'], ['l e g', '🦵'], ['h u t', '🛖'], ['r a t', '🐀'],
  ['r a m', '🐏'], ['c a n', '🥫'], ['s i x', '6️⃣'], ['t e n', '🔟'], ['g e m', '💎'], ['p i n', '📌'],
]);

// Four sounds, one letter each.
const LONGER = words([
  ['f r o g', '🐸'], ['d r u m', '🥁'], ['c r a b', '🦀'], ['m i l k', '🥛'], ['n e s t', '🪺'], ['h a n d', '✋'],
  ['t e n t', '⛺'], ['g i f t', '🎁'], ['f l a g', '🚩'], ['s w i m', '🏊'], ['s t o p', '🛑'], ['s l e d', '🛷'],
  ['v e s t', '🦺'], ['f i s t', '✊'], ['g o l f', '⛳'], ['p l u g', '🔌'],
]);

// Words where two letters make one sound; the pair is a single tile.
const PAIRS = words([
  ['sh i p', '🚢'], ['f i sh', '🐟'], ['d u ck', '🦆'], ['s o ck', '🧦'], ['b e ll', '🔔'], ['m oo n', '🌙'],
  ['s t ar', '⭐'], ['c or n', '🌽'], ['sh ee p', '🐑'], ['sh ar k', '🦈'], ['ch i ck', '🐥'], ['s p oo n', '🥄'],
  ['t r u ck', '🚚'], ['c l o ck', '⏰'], ['b r oo m', '🧹'], ['sh e ll', '🐚'], ['b oo t', '🥾'], ['t r ee', '🌳'],
  ['b ee', '🐝'], ['c ar', '🚗'], ['f or k', '🍴'],
]);

export const WORDS = [...SHORT, ...LONGER, ...PAIRS];

// For each level: which words, whether the slots show the letters faintly,
// and how many wrong letters are mixed into the tiles.
const LEVELS = [
  { pool: SHORT, ghosts: true, extra: 0 },
  { pool: SHORT, ghosts: false, extra: 0 },
  { pool: SHORT, ghosts: false, extra: 2 },
  { pool: LONGER, ghosts: false, extra: 2 },
  { pool: PAIRS, ghosts: false, extra: 2 },
];
const EXTRA_LETTERS = [...'abcdefghilmnoprstuw'];

function pick(list, random) {
  return list[Math.floor(random() * list.length)];
}

function shuffle(list, random) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// A word to build: its picture, its sounds, and the tiles to build it from.
export function makeRound(level, random = Math.random, lastWord = null) {
  const n = Math.round(Number(level));
  const rules = LEVELS[Math.min(MAX_LEVEL, Math.max(1, Number.isFinite(n) ? n : 1)) - 1];
  let chosen = pick(rules.pool, random);
  for (let i = 0; i < 20 && chosen.word === lastWord; i++) chosen = pick(rules.pool, random);

  // Wrong letters are never ones that appear anywhere in the word.
  const used = new Set(chosen.word);
  const spare = shuffle(EXTRA_LETTERS.filter((l) => !used.has(l)), random).slice(0, rules.extra);
  let tiles = shuffle([...chosen.parts, ...spare], random);
  const spelled = () => tiles.slice(0, chosen.parts.length).join('') === chosen.word;
  for (let i = 0; i < 20 && spelled(); i++) tiles = shuffle(tiles, random);
  if (spelled()) tiles.reverse();
  return { ...chosen, tiles, ghosts: rules.ghosts };
}

// A word being built, one slot for each sound.
export class Build {
  #parts;

  constructor(parts) {
    this.#parts = parts;
    this.slots = parts.map(() => null);
    this.mistakes = 0;
  }

  // The first empty slot, or -1 when the word is finished.
  get next() {
    return this.slots.indexOf(null);
  }

  get done() {
    return this.next === -1;
  }

  // Tries a tile in a slot: 'ok', 'done' (that finished the word), 'wrong',
  // or 'full' if the slot is taken or does not exist.
  place(slot, part) {
    if (this.slots[slot] !== null) return 'full';
    if (this.#parts[slot] !== part) {
      this.mistakes++;
      return 'wrong';
    }
    this.slots[slot] = part;
    return this.done ? 'done' : 'ok';
  }
}
