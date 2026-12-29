// The players, and each one's progress in each game. Everything is kept in
// the browser's own storage on the device; nothing is sent anywhere.

const STORE = 'games-profiles';
const GAMES = ['monster-feeder', 'monster-picnic', 'monster-towers', 'pizza-party', 'shopkeeper', 'word-builder']; // also where a guest's progress is kept
const NAME_MAX = 20;

// Stands in for localStorage in tests, and when the browser refuses storage.
export function memoryStorage() {
  const map = new Map();
  return {
    getItem: (key) => (map.has(key) ? map.get(key) : null),
    setItem: (key, value) => void map.set(key, String(value)),
    removeItem: (key) => void map.delete(key),
  };
}

// The browser's storage, or a stand-in that lasts until the page closes
// (private browsing can refuse storage).
export function deviceStorage() {
  try {
    const s = window.localStorage;
    s.setItem('games-test', '1');
    s.removeItem('games-test');
    return s;
  } catch {
    return memoryStorage();
  }
}

// The level a player of this age starts a game on.
export function startLevel(age, maxLevel) {
  const level = age >= 9 ? 3 : age >= 7 ? 2 : 1;
  return Math.min(level, maxLevel);
}

function tidy({ name, age, photo }) {
  const cleanName = String(name ?? '').trim().slice(0, NAME_MAX);
  if (!cleanName) throw new Error('A player needs a name');
  const n = Math.round(Number(age));
  return {
    name: cleanName,
    age: Number.isFinite(n) && n >= 1 && n <= 120 ? n : null,
    photo: typeof photo === 'string' && photo ? photo : null,
  };
}

function readJson(storage, key) {
  try {
    const value = JSON.parse(storage.getItem(key));
    return value && typeof value === 'object' ? value : null;
  } catch {
    return null;
  }
}

export class Profiles {
  #storage;
  #data;

  constructor(storage) {
    this.#storage = storage;
    const saved = readJson(storage, STORE);
    const profiles = Array.isArray(saved?.profiles) ? saved.profiles.filter((p) => p && p.id && p.name) : [];
    this.#data = { current: saved?.current ?? null, profiles };
  }

  // Takes in what other pages have saved since this one read the players.
  // Safari can bring a page back exactly as it was left, and without this
  // its next save would undo theirs. This page goes on playing as whoever it
  // was playing as.
  #refresh() {
    const saved = readJson(this.#storage, STORE);
    if (!Array.isArray(saved?.profiles)) return;
    this.#data.profiles = saved.profiles.filter((p) => p && p.id && p.name);
    if (!this.#find(this.#data.current)) this.#data.current = null;
  }

  #save() {
    this.#storage.setItem(STORE, JSON.stringify(this.#data));
  }

  // Makes a change and saves it. If the device has no room, the change is
  // undone and the error passed on, so what is shown matches what is saved.
  #change(fn) {
    const before = JSON.stringify(this.#data);
    try {
      fn();
      this.#save();
    } catch (err) {
      this.#data = JSON.parse(before);
      throw err;
    }
  }

  #find(id) {
    return this.#data.profiles.find((p) => p.id === id) ?? null;
  }

  list() {
    return this.#data.profiles;
  }

  // The player who is playing, or null for a guest.
  current() {
    return this.#find(this.#data.current);
  }

  select(id) {
    this.#refresh();
    this.#data.current = this.#find(id) ? id : null;
    this.#save();
  }

  // Adds a player and makes them the one playing. The very first player
  // takes over whatever was earned as a guest.
  add(details) {
    this.#refresh();
    const profile = { id: `p${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`, ...tidy(details), games: {} };
    if (!this.#data.profiles.length) {
      for (const game of GAMES) {
        const earned = readJson(this.#storage, game);
        if (earned) profile.games[game] = earned;
      }
    }
    this.#change(() => {
      this.#data.profiles.push(profile);
      this.#data.current = profile.id;
    });
    return profile;
  }

  update(id, details) {
    this.#refresh();
    if (!this.#find(id)) return;
    const clean = tidy(details);
    this.#change(() => Object.assign(this.#find(id), clean));
  }

  remove(id) {
    this.#refresh();
    this.#data.profiles = this.#data.profiles.filter((p) => p.id !== id);
    if (this.#data.current === id) this.#data.current = null;
    this.#save();
  }

  resetProgress(id) {
    this.#refresh();
    const profile = this.#find(id);
    if (!profile) return;
    profile.games = {};
    profile.trophies = [];
    this.#save();
  }

  // The trophies a player has won (the current one, unless told otherwise).
  trophies(id = this.#data.current) {
    this.#refresh();
    const won = this.#find(id)?.trophies;
    return Array.isArray(won) ? won.filter((t) => typeof t === 'string') : [];
  }

  // Gives the current player a trophy. False for a guest, who has nowhere
  // to keep one.
  winTrophy(trophy) {
    this.#refresh();
    const profile = this.current();
    if (!profile) return false;
    const won = this.trophies();
    if (!won.includes(trophy)) this.#change(() => { this.#find(profile.id).trophies = [...won, trophy]; });
    return true;
  }

  // What the current player has saved for a game ({} if nothing yet).
  progress(game) {
    const profile = this.current();
    if (!profile) return readJson(this.#storage, game) ?? {};
    return profile.games?.[game] ?? {};
  }

  saveProgress(game, progress) {
    this.#refresh();
    const profile = this.current();
    if (!profile) {
      this.#storage.setItem(game, JSON.stringify(progress));
      return;
    }
    profile.games = { ...profile.games, [game]: progress };
    this.#save();
  }

  // A player's stars across all the games (the current one, unless told
  // otherwise; a guest has none that count).
  totalStars(id = this.#data.current) {
    this.#refresh();
    const games = this.#find(id)?.games ?? {};
    return Object.values(games).reduce((sum, g) => sum + (Number(g?.stars) || 0), 0);
  }
}
