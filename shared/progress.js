// Keeps a game's stars and decides when it gets harder or easier.
// Shared by the games; no browser needed.

const UP_AFTER = 3; // first-try answers in a row to move up
const DOWN_AFTER = 2; // misses in a row to move down

export class Progress {
  #max;
  #hits = 0;
  #misses = 0;

  constructor(maxLevel, level = 1, stars = 0) {
    this.#max = maxLevel;
    this.level = this.#clamp(level);
    const n = Math.floor(Number(stars));
    this.stars = Number.isFinite(n) && n > 0 ? n : 0;
  }

  #clamp(level) {
    const n = Math.round(Number(level));
    if (!Number.isFinite(n)) return 1;
    return Math.min(this.#max, Math.max(1, n));
  }

  setLevel(level) {
    this.level = this.#clamp(level);
    this.#hits = 0;
    this.#misses = 0;
  }

  // Call when a round is finished. `firstTry` is whether every answer in it
  // was right first time. Returns 'up', 'down' or null.
  record(firstTry) {
    this.stars++;
    if (firstTry) {
      this.#misses = 0;
      if (++this.#hits < UP_AFTER) return null;
      this.#hits = 0;
      if (this.level === this.#max) return null;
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
