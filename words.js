// Word Mirror: everything about words that does not need a browser.

// Change timings and names here.
export const CONFIG = {
  letterMs: 600, // gap between letters landing
  highlightMs: 400, // how long each letter stays lit
  holdMs: 2000, // how long a finished word stays before the next
  queueMax: 2, // words allowed to wait in line; small, so the screen stays current
  minHoldMs: 600, // a finished word stays at least this long when another is waiting
  sillyChance: 0.2, // share of words read back in a silly voice
  effectMs: 4000, // how long rain, snow, balloons and confetti last
  lang: 'en-US',
  names: [], // lowercase; saying one sets off confetti. Usually given in the address: ?names=sam,alex
};

const NUMBERS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];

// Words that never reach the screen. Toilet words a small child says are allowed.
const BLOCKED = new Set([
  'ass', 'asses', 'asshole', 'bastard', 'bitch', 'bitches', 'bollocks', 'bullshit', 'cock', 'crap',
  'cunt', 'damn', 'dammit', 'dick', 'dickhead', 'fag', 'faggot', 'fuck', 'fucked', 'fucker',
  'fucking', 'goddamn', 'hell', 'jackass', 'motherfucker', 'nigga', 'nigger', 'penis', 'piss',
  'pissed', 'porn', 'boob', 'prick', 'pussy', 'retard', 'sex', 'sexy', 'shit', 'shitty', 'slut', 'tits',
  'twat', 'vagina', 'wanker', 'whore',
]);

// Any word containing one of these is dropped, whatever is attached to it.
const BLOCKED_STEMS = ['fuck', 'shit', 'nigg', 'cunt', 'bitch', 'asshole', 'dumbass', 'jackass', 'whore', 'slut'];

const SUFFIXES = ['', 's', 'es', 'ed', 'd', 'ing', 'in', 'er', 'ers', 'y'];

function isBlocked(word) {
  const base = word.replace(/'s$/, '');
  if (BLOCKED_STEMS.some((stem) => base.includes(stem))) return true;
  for (const suffix of SUFFIXES) {
    if (!base.endsWith(suffix)) continue;
    const root = base.slice(0, base.length - suffix.length);
    if (BLOCKED.has(root)) return true;
    // "crappy" is "crap" + "p" + "y"
    if (root.length > 2 && root.at(-1) === root.at(-2) && BLOCKED.has(root.slice(0, -1))) return true;
  }
  return false;
}

const COLORS = {
  red: '#e53935', blue: '#1e88e5', green: '#43a047', yellow: '#fdd835', orange: '#fb8c00',
  purple: '#8e24aa', pink: '#ec407a', black: '#212121', white: '#ffffff', brown: '#6d4c41',
};

// Magic words. The first group fills the screen with things; the second group
// does something to the whole picture.
const EFFECTS = {
  rain: 'rain', snow: 'snow', balloon: 'balloon', balloons: 'balloon',
  firework: 'fireworks', fireworks: 'fireworks', bubble: 'bubbles', bubbles: 'bubbles',
  heart: 'hearts', hearts: 'hearts', love: 'hearts', star: 'stars', stars: 'stars',
  flip: 'flip', upside: 'flip', spin: 'spin', spinning: 'spin', disco: 'disco', dance: 'disco',
  night: 'night', dark: 'night', zoom: 'zoom', giant: 'zoom', huge: 'zoom',
};

const SIZES = { big: 'big', tiny: 'tiny' };

const EMOJI = {
  // animals
  dog: '🐶', puppy: '🐶', cat: '🐱', kitten: '🐱', cow: '🐮', pig: '🐷', horse: '🐴', sheep: '🐑',
  duck: '🦆', chicken: '🐔', bird: '🐦', fish: '🐟', frog: '🐸', bear: '🐻', lion: '🦁',
  tiger: '🐯', monkey: '🐵', elephant: '🐘', giraffe: '🦒', zebra: '🦓', rabbit: '🐰', bunny: '🐰',
  mouse: '🐭', bee: '🐝', butterfly: '🦋', spider: '🕷️', snake: '🐍', turtle: '🐢', whale: '🐳',
  shark: '🦈', dinosaur: '🦖', dragon: '🐉', unicorn: '🦄', owl: '🦉', penguin: '🐧', fox: '🦊',
  bug: '🐛', snail: '🐌', octopus: '🐙', crab: '🦀',
  // food
  apple: '🍎', banana: '🍌', orange: '🍊', grape: '🍇', strawberry: '🍓', watermelon: '🍉',
  carrot: '🥕', corn: '🌽', bread: '🍞', cheese: '🧀', egg: '🥚', pizza: '🍕', cake: '🎂',
  cookie: '🍪', candy: '🍬', milk: '🥛', juice: '🧃', water: '💧', pancake: '🥞', sandwich: '🥪',
  cream: '🍦', popcorn: '🍿', donut: '🍩', pasta: '🍝',
  // vehicles
  car: '🚗', truck: '🚚', bus: '🚌', train: '🚂', plane: '✈️', airplane: '✈️', boat: '⛵',
  ship: '🚢', bike: '🚲', rocket: '🚀', tractor: '🚜', helicopter: '🚁', digger: '🚜',
  firetruck: '🚒', ambulance: '🚑',
  // family and people
  mom: '👩', mommy: '👩', mama: '👩', dad: '👨', daddy: '👨', dada: '👨', baby: '👶',
  grandma: '👵', grandpa: '👴', boy: '👦', girl: '👧', family: '👨‍👩‍👦', friend: '🤝',
  // weather and sky
  sun: '☀️', moon: '🌙', star: '⭐', cloud: '☁️', rain: '🌧️', snow: '❄️', rainbow: '🌈',
  wind: '💨', fire: '🔥',
  // body
  hand: '✋', foot: '🦶', feet: '🦶', eye: '👁️', ear: '👂', nose: '👃', mouth: '👄', tooth: '🦷',
  teeth: '🦷',
  // magic words
  firework: '🎆', bubble: '🫧', disco: '🪩', dance: '💃', night: '🌃', dark: '🌃', spin: '🌀',
  flip: '🙃', zoom: '🔍', giant: '🦕',
  // toys, home and outside
  ball: '⚽', balloon: '🎈', book: '📖', robot: '🤖', teddy: '🧸', toy: '🧸', block: '🧱',
  drum: '🥁', guitar: '🎸', house: '🏠', home: '🏠', bed: '🛏️', door: '🚪', chair: '🪑',
  tree: '🌳', flower: '🌸', leaf: '🍃', hat: '🎩', shoe: '👟', sock: '🧦', key: '🔑',
  clock: '⏰', phone: '📱', light: '💡', present: '🎁', heart: '❤️', love: '❤️', hello: '👋',
  hi: '👋', bye: '👋', yes: '👍', no: '👎', poop: '💩', happy: '😀', sad: '😢', sleep: '😴',
  school: '🏫', park: '🛝', beach: '🏖️', christmas: '🎄', santa: '🎅', snowman: '⛄',
  birthday: '🎂', party: '🎉', music: '🎵', king: '🤴', queen: '👸', pirate: '🏴‍☠️', ghost: '👻',
  monster: '👹', pumpkin: '🎃',
};

function own(table, word) {
  return Object.hasOwn(table, word) ? table[word] : null;
}

function lookup(table, word) {
  word = word.replace(/'s$/, '');
  if (Object.hasOwn(table, word)) return table[word];
  // Plurals: "strawberries", "foxes", "dogs". Short words such as "his" are
  // left alone so they are not read as plurals of "hi".
  let singular = null;
  if (word.endsWith('ies')) singular = `${word.slice(0, -3)}y`;
  else if (/(s|x|z|ch|sh)es$/.test(word)) singular = word.slice(0, -2);
  else if (word.endsWith('s') && word.length >= 4) singular = word.slice(0, -1);
  return singular && Object.hasOwn(table, singular) ? table[singular] : null;
}

// True when a and b differ by one letter added, removed or changed.
function oneEditApart(a, b) {
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && i < b.length && a[i] === b[i]) i++;
  if (a.length === b.length) return a.slice(i + 1) === b.slice(i + 1);
  const [long, short] = a.length > b.length ? [a, b] : [b, a];
  return long.slice(i + 1) === short.slice(i);
}

function matchName(word, names) {
  for (const name of names) {
    if (word === name) return name;
    if (name.length >= 5 && word[0] === name[0] && oneEditApart(word, name)) return name;
  }
  return null;
}

// Reads special names from the page address, e.g. "?names=sam,alex".
export function parseNames(search) {
  const raw = new URLSearchParams(search).get('names') ?? '';
  return raw
    .toLowerCase()
    .split(',')
    .map((name) => name.replace(/[^\p{L}]/gu, ''))
    .filter(Boolean)
    .slice(0, 20);
}

// Turns what the recogniser heard into the words to show, in order.
export function cleanWords(transcript, names = CONFIG.names) {
  const out = [];
  const tokens = transcript.toLowerCase().replace(/[‘’ʼ]/g, "'").split(/\s+/);
  for (const token of tokens) {
    if (token.includes('*')) continue; // Chrome masks swear words with asterisks
    if (/\p{N}/u.test(token)) {
      // Only a bare 0 to 10 is spelled out. "1,000", "2:30" and "3rd" are dropped whole.
      const bare = token.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '');
      if (/^\d{1,2}$/.test(bare) && Number(bare) <= 10) out.push(NUMBERS[Number(bare)]);
      continue;
    }
    for (let word of token.split(/[^\p{L}']+/u)) {
      word = word.replace(/^'+|'+$/g, '');
      if (!word || isBlocked(word)) continue;
      out.push(matchName(word, names) ?? word);
    }
  }
  return out;
}

// Says how one cleaned word should look and what it should set off.
export function describeWord(word, names = CONFIG.names) {
  const capitalised = word[0].toUpperCase() + word.slice(1);
  if (names.includes(word.replace(/'s$/, ''))) {
    return { text: capitalised, emoji: null, color: null, effect: 'confetti', size: 'normal' };
  }
  const isI = word === 'i' || word.startsWith("i'");
  return {
    text: isI ? capitalised : word,
    emoji: lookup(EMOJI, word),
    color: own(COLORS, word),
    effect: own(EFFECTS, word),
    size: own(SIZES, word) ?? 'normal',
  };
}

// Conversational filler that is never worth spelling: "it", "something", "want".
const FILLER = new Set(`
  a an the this that these those it its he she we they you i me my mine your yours his her hers
  him our ours us them their theirs who what when where why how which
  is am are was were be been being do does did done doing have has had having
  can could will would shall should may might must
  don doesn didn isn aren wasn weren can couldn won wouldn shouldn ain let lets
  and or but so if then than because as of at to in on for with from by about into onto up
  down out off over under there here now just very really too also not no yes yeah yep nope
  ok okay oh um uh hmm hey hi well like some any all more one something anything nothing
  everything someone anyone thing things stuff got get gets getting go goes going gonna went
  want wants wanna need put look looks see saw say said says know think make made come came
  again please thanks thank maybe still only even much many lot lots bit little other another
`.split(/\s+/).filter(Boolean));

function isFiller(word) {
  return FILLER.has(word) || FILLER.has(word.split("'")[0]);
}

// From one burst of speech, picks the single word most worth spelling, or null.
// A special name beats a word with a picture, colour or effect, which beats a
// plain word. Between equals the later word wins, since that is usually the noun.
export function pickWord(words, names = CONFIG.names) {
  let best = null;
  let bestScore = 0;
  for (const word of words) {
    const d = describeWord(word, names);
    let score;
    if (d.effect === 'confetti') score = 3;
    else if (isFiller(word)) continue;
    else if (d.emoji || d.color || d.effect || d.size !== 'normal') score = 2;
    else score = 1;
    if (score >= bestScore) {
      best = word;
      bestScore = score;
    }
  }
  return best;
}

// Words waiting to be shown. When full, the oldest waiting word is dropped.
export class WordQueue {
  #items = [];
  #max;

  constructor(max) {
    this.#max = max;
  }

  push(word) {
    this.#items.push(word);
    if (this.#items.length > this.#max) this.#items.shift();
  }

  next() {
    return this.#items.shift();
  }

  get length() {
    return this.#items.length;
  }
}

// Hands out each word once while the recogniser's live guesses grow and change.
// The last word of an unfinished guess is held back, because it often changes.
export class WordStream {
  #given = new Map(); // result number -> how many of its words have been handed out

  reset() {
    this.#given.clear();
  }

  next(resultIndex, words, isFinal) {
    const given = this.#given.get(resultIndex) ?? 0;
    const upTo = isFinal ? words.length : words.length - 1;
    if (upTo <= given) return [];
    this.#given.set(resultIndex, upTo);
    return words.slice(given, upTo);
  }
}

// Pictures for the "say what you see" game. Each has its own emoji above.
export const PICTURE_WORDS = [
  'dog', 'cat', 'cow', 'pig', 'duck', 'fish', 'frog', 'bear', 'lion', 'monkey', 'elephant', 'bee',
  'butterfly', 'snake', 'turtle', 'apple', 'banana', 'pizza', 'cake', 'cookie', 'egg', 'car',
  'truck', 'bus', 'train', 'plane', 'boat', 'rocket', 'sun', 'moon', 'star', 'tree', 'flower',
  'ball', 'book', 'house', 'hat', 'shoe', 'key', 'robot', 'rainbow', 'fire',
];

// One round after another of "say what you see".
export class Challenge {
  #words;
  #random;
  #bag = [];
  #word = null;

  constructor(words = PICTURE_WORDS, random = Math.random) {
    this.#words = words;
    this.#random = random;
    this.next();
  }

  get current() {
    return { word: this.#word, emoji: EMOJI[this.#word] };
  }

  // Moves to the next picture. Every picture comes up once before any repeats.
  next() {
    if (this.#bag.length === 0) {
      const bag = [...this.#words];
      for (let i = bag.length - 1; i > 0; i--) {
        const j = Math.floor(this.#random() * (i + 1));
        [bag[i], bag[j]] = [bag[j], bag[i]];
      }
      // The next one is taken from the end; do not let it repeat the last picture.
      if (bag.length > 1 && bag.at(-1) === this.#word) [bag[0], bag[bag.length - 1]] = [bag.at(-1), bag[0]];
      this.#bag = bag;
    }
    this.#word = this.#bag.pop();
  }

  // True when any of the words he said names the picture: "dog", "dogs" or "puppy".
  matches(words) {
    const wanted = EMOJI[this.#word];
    return words.some((word) => lookup(EMOJI, word) === wanted);
  }
}
