// The letter muncher game: the letters of a word fall one at a time and are
// eaten with an open mouth. No browser needed, so it can be tested on its own.

const MAX_LETTERS = 10;
const FALL_MS = 4000; // time for a letter to cross the screen
const PAUSE_MS = 2500; // a finished word stays this long before the next
const HOMING = 0.0006; // how strongly a letter drifts towards the nearest mouth

export class Muncher {
  #fallback;
  #random;
  #letters = [];
  #word = '';
  #emoji = null;
  #eaten = 0;
  #falling = null;
  #next = null;
  #pauseMs = 0;
  #started = false;

  // fallback() supplies a { text, emoji } word when he has not said one.
  constructor(fallback, random = Math.random) {
    this.#fallback = fallback;
    this.#random = random;
  }

  start() {
    this.#started = true;
    this.#begin(this.#next ?? this.#fallback());
    this.#next = null;
  }

  // Offers a word for the next round. Returns false if it cannot be used.
  setWord({ text, emoji }) {
    const letters = Array.from(text.toLowerCase()).filter((ch) => /\p{L}/u.test(ch));
    if (letters.length === 0 || letters.length > MAX_LETTERS) return false;
    this.#next = { text: letters.join(''), emoji };
    return true;
  }

  // What to draw: the word, how many letters are eaten, and the falling letter.
  get state() {
    return { word: this.#word, emoji: this.#emoji, eaten: this.#eaten, falling: this.#falling };
  }

  #begin({ text, emoji }) {
    this.#letters = Array.from(text);
    this.#word = text;
    this.#emoji = emoji;
    this.#eaten = 0;
    this.#falling = null;
    this.#pauseMs = 0;
  }

  // Moves the game on by dtMs. mouths is a list of { x, y, open, size }.
  // Returns what happened: { type: 'eat', char, index } and { type: 'done', word, emoji }.
  update(dtMs, viewW, viewH, mouths) {
    if (!this.#started) return [];
    if (this.#eaten >= this.#letters.length) {
      this.#pauseMs -= dtMs;
      if (this.#pauseMs <= 0) this.start();
      return [];
    }

    const size = Math.min(viewW, viewH) * 0.18;
    const drop = () => ({ char: this.#letters[this.#eaten], x: viewW * (0.2 + 0.6 * this.#random()), y: -size, size });
    this.#falling ??= drop();
    const letter = this.#falling;
    letter.y += (viewH / FALL_MS) * dtMs;
    if (letter.y > viewH + size) {
      this.#falling = drop(); // missed: it comes round again
      return [];
    }

    let nearest = null;
    for (const mouth of mouths) {
      const gap = Math.hypot(mouth.x - letter.x, mouth.y - letter.y);
      if (!nearest || gap < nearest.gap) nearest = { mouth, gap };
    }
    if (!nearest) return [];
    letter.x += (nearest.mouth.x - letter.x) * Math.min(1, HOMING * dtMs);
    if (!nearest.mouth.open || nearest.gap > Math.max(nearest.mouth.size, size * 0.6)) return [];

    const events = [{ type: 'eat', char: letter.char, index: this.#eaten }];
    this.#eaten++;
    this.#falling = null;
    if (this.#eaten >= this.#letters.length) {
      this.#pauseMs = PAUSE_MS;
      events.push({ type: 'done', word: this.#word, emoji: this.#emoji });
    }
    return events;
  }
}
