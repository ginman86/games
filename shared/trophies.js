// The star milestones, the challenge each one unlocks, and the trophy for
// winning it. Shared by the games and the home page; no browser needed.

// A player's stars across all the games are what count.
export const CHALLENGES = [
  { stars: 15, game: 'maze-chase', level: 1, icon: '🥉' },
  { stars: 25, game: 'tower-climb', level: 1, icon: '🥈' },
  { stars: 40, game: 'maze-chase', level: 2, icon: '🥇' },
  { stars: 60, game: 'tower-climb', level: 2, icon: '🏆' },
  { stars: 80, game: 'maze-chase', level: 3, icon: '👑' },
  { stars: 100, game: 'tower-climb', level: 3, icon: '💎' },
];

// The challenge games that exist. The rest show as "coming soon".
export const BUILT = ['maze-chase'];

// The games that give stars, and so the only places to go back to.
const STAR_GAMES = ['monster-feeder', 'monster-picnic', 'monster-towers', 'pizza-party', 'shopkeeper', 'word-builder'];

// The name a won trophy is saved under. Not its stars, so those can change.
export function trophyId(challenge) {
  return `${challenge.game}-${challenge.level}`;
}

// Every milestone for a player with this many stars and these trophies:
// 'won', 'ready' (unlocked, not yet won), 'locked' or 'soon' (not built yet).
export function shelf(totalStars, won) {
  return CHALLENGES.map((challenge) => {
    const id = trophyId(challenge);
    const state = won.includes(id) ? 'won'
      : !BUILT.includes(challenge.game) ? 'soon'
      : totalStars >= challenge.stars ? 'ready' : 'locked';
    return { ...challenge, id, state };
  });
}

// The challenge unlocked by going from `before` stars to `after`, or null.
// The lowest, if there are several, that can be played and is not yet won.
export function crossed(before, after, won) {
  return shelf(after, won).find((t) => t.state === 'ready' && t.stars > before) ?? null;
}

// `level` may come from an address, so it may be anything.
export function find(game, level) {
  return CHALLENGES.find((c) => c.game === game && String(c.level) === String(level)) ?? null;
}

export function canPlay(game, level, totalStars) {
  const challenge = find(game, level);
  return Boolean(challenge) && BUILT.includes(game) && totalStars >= challenge.stars;
}

// From inside one game's folder to a challenge; `from` is the game to come
// back to afterwards.
export function challengeUrl(challenge, from) {
  return `../${challenge.game}/?level=${challenge.level}${from ? `&from=${from}` : ''}`;
}

// Where to go when a challenge is left. `from` comes from the address, so
// anything but one of the games means the home page.
export function backUrl(from) {
  return STAR_GAMES.includes(from) ? `../${from}/` : '../';
}
