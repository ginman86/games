import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Profiles, startLevel, memoryStorage } from './profiles.js';

const make = () => new Profiles(memoryStorage());

test('there are no players to begin with, and nobody is playing', () => {
  const p = make();
  assert.deepEqual(p.list(), []);
  assert.equal(p.current(), null);
});

test('a new player is saved, tidied up, and becomes the one playing', () => {
  const p = make();
  const sam = p.add({ name: '  Sam  ', age: '7', photo: 'data:image/jpeg;base64,xx' });
  assert.equal(sam.name, 'Sam');
  assert.equal(sam.age, 7);
  assert.equal(sam.photo, 'data:image/jpeg;base64,xx');
  assert.equal(p.current().id, sam.id);
  assert.equal(p.list().length, 1);
});

test('a player needs a name; a silly age is left blank; a long name is cut', () => {
  const p = make();
  assert.throws(() => p.add({ name: '   ' }), /name/);
  assert.equal(p.add({ name: 'Al', age: 'banana' }).age, null);
  assert.equal(p.add({ name: 'Al', age: 250 }).age, null);
  assert.equal(p.add({ name: 'x'.repeat(50) }).name.length, 20);
});

test('players survive a reload', () => {
  const storage = memoryStorage();
  const sam = new Profiles(storage).add({ name: 'Sam', age: 7 });
  const again = new Profiles(storage);
  assert.equal(again.list()[0].name, 'Sam');
  assert.equal(again.current().id, sam.id);
});

test('damaged saved data is treated as no players, not a crash', () => {
  const storage = memoryStorage();
  storage.setItem('games-profiles', '{not json');
  assert.deepEqual(new Profiles(storage).list(), []);
  storage.setItem('games-profiles', '{"profiles":"nope"}');
  assert.deepEqual(new Profiles(storage).list(), []);
});

test('choosing a player switches who is playing; choosing nobody plays as a guest', () => {
  const p = make();
  const sam = p.add({ name: 'Sam' });
  const alex = p.add({ name: 'Alex' });
  assert.equal(p.current().id, alex.id);
  p.select(sam.id);
  assert.equal(p.current().id, sam.id);
  p.select(null);
  assert.equal(p.current(), null);
  p.select('no-such-id');
  assert.equal(p.current(), null);
});

test('each player has their own progress in each game', () => {
  const p = make();
  const sam = p.add({ name: 'Sam' });
  p.saveProgress('monster-feeder', { level: 3, stars: 12 });
  p.saveProgress('shopkeeper', { level: 2, stars: 5 });
  const alex = p.add({ name: 'Alex' });
  assert.deepEqual(p.progress('monster-feeder'), {});
  p.saveProgress('monster-feeder', { level: 1, stars: 2 });
  p.select(sam.id);
  assert.deepEqual(p.progress('monster-feeder'), { level: 3, stars: 12 });
  assert.equal(p.totalStars(sam.id), 17);
  assert.equal(p.totalStars(alex.id), 2);
});

test('a guest keeps progress in the old place, apart from every player', () => {
  const storage = memoryStorage();
  storage.setItem('monster-feeder', '{"level":4,"stars":9}');
  const p = new Profiles(storage);
  assert.deepEqual(p.progress('monster-feeder'), { level: 4, stars: 9 });
  p.saveProgress('monster-feeder', { level: 4, stars: 10 });
  assert.equal(JSON.parse(storage.getItem('monster-feeder')).stars, 10);
});

test('the first player takes over the stars earned before there were players', () => {
  const storage = memoryStorage();
  storage.setItem('monster-feeder', '{"level":4,"stars":9}');
  const p = new Profiles(storage);
  p.add({ name: 'Sam' });
  assert.deepEqual(p.progress('monster-feeder'), { level: 4, stars: 9 });
  p.add({ name: 'Alex' });
  assert.deepEqual(p.progress('monster-feeder'), {}, 'the second player starts fresh');
});

test('stars earned as a guest in Monster Towers go to the first player too', () => {
  const profiles = new Profiles(memoryStorage());
  profiles.saveProgress('monster-towers', { level: 2, stars: 3 });
  profiles.add({ name: 'Sam', age: 8 });
  assert.deepEqual(profiles.progress('monster-towers'), { level: 2, stars: 3 });
});

test('stars earned as a guest in Pizza Party go to the first player too', () => {
  const profiles = new Profiles(memoryStorage());
  profiles.saveProgress('pizza-party', { level: 3, stars: 7 });
  profiles.add({ name: 'Sam', age: 8 });
  assert.deepEqual(profiles.progress('pizza-party'), { level: 3, stars: 7 });
});

test('a player can be changed, reset and removed', () => {
  const p = make();
  const sam = p.add({ name: 'Sam', age: 6 });
  p.saveProgress('shopkeeper', { level: 2, stars: 5 });
  p.update(sam.id, { name: 'Sammy', age: 7 });
  assert.equal(p.current().name, 'Sammy');
  assert.equal(p.current().age, 7);
  assert.deepEqual(p.progress('shopkeeper'), { level: 2, stars: 5 }, 'editing keeps progress');
  p.resetProgress(sam.id);
  assert.deepEqual(p.progress('shopkeeper'), {});
  assert.equal(p.totalStars(sam.id), 0);
  p.remove(sam.id);
  assert.deepEqual(p.list(), []);
  assert.equal(p.current(), null);
});

test('removing one player leaves the others alone', () => {
  const p = make();
  const sam = p.add({ name: 'Sam' });
  const alex = p.add({ name: 'Alex' });
  p.remove(sam.id);
  assert.deepEqual(p.list().map((x) => x.name), ['Alex']);
  assert.equal(p.current().id, alex.id);
});

test('an older child starts a little further on, never past the top level', () => {
  assert.equal(startLevel(4, 8), 1);
  assert.equal(startLevel(null, 8), 1);
  assert.equal(startLevel(7, 8), 2);
  assert.equal(startLevel(8, 8), 2);
  assert.equal(startLevel(10, 8), 3);
  assert.equal(startLevel(10, 2), 2);
});

test('when the device is full, a failed save leaves the players as they were', () => {
  const storage = memoryStorage();
  const p = new Profiles(storage);
  const sam = p.add({ name: 'Sam', age: 6 });
  const setItem = storage.setItem;
  storage.setItem = () => { throw new Error('QuotaExceededError'); };
  assert.throws(() => p.add({ name: 'Alex', photo: 'data:image/jpeg;base64,huge' }));
  assert.deepEqual(p.list().map((x) => x.name), ['Sam']);
  assert.equal(p.current().id, sam.id);
  assert.throws(() => p.update(sam.id, { name: 'Sammy', age: 7 }));
  assert.equal(p.current().name, 'Sam');
  storage.setItem = setItem;
  p.add({ name: 'Alex' });
  assert.deepEqual(p.list().map((x) => x.name), ['Sam', 'Alex']);
});

test('a trophy is saved on the player who won it, once', () => {
  const storage = memoryStorage();
  const p = new Profiles(storage);
  const sam = p.add({ name: 'Sam' });
  const alex = p.add({ name: 'Alex' });
  p.select(sam.id);
  assert.equal(p.winTrophy('maze-chase-1'), true);
  assert.equal(p.winTrophy('maze-chase-1'), true);
  assert.deepEqual(p.trophies(), ['maze-chase-1']);
  assert.deepEqual(p.trophies(alex.id), []);
  const again = new Profiles(storage);
  assert.deepEqual(again.trophies(sam.id), ['maze-chase-1']);
});

test('a guest cannot win a trophy', () => {
  const p = make();
  assert.equal(p.winTrophy('maze-chase-1'), false);
  assert.deepEqual(p.trophies(), []);
  p.add({ name: 'Sam' });
  assert.deepEqual(p.trophies(), []);
});

test('resetting a player clears their trophies', () => {
  const p = make();
  const sam = p.add({ name: 'Sam' });
  p.winTrophy('maze-chase-1');
  p.resetProgress(sam.id);
  assert.deepEqual(p.trophies(), []);
});

test('players saved before trophies, or with damaged trophies, have none', () => {
  const storage = memoryStorage();
  storage.setItem('games-profiles', JSON.stringify({
    current: 'a',
    profiles: [
      { id: 'a', name: 'Old', games: { 'pizza-party': { stars: 20 } } },
      { id: 'b', name: 'Odd', trophies: 'x' },
      { id: 'c', name: 'Mix', trophies: [1, null, 'maze-chase-1'] },
    ],
  }));
  const p = new Profiles(storage);
  assert.deepEqual(p.trophies(), []);
  assert.deepEqual(p.trophies('b'), []);
  assert.deepEqual(p.trophies('c'), ['maze-chase-1']);
  assert.equal(p.winTrophy('maze-chase-1'), true);
  assert.deepEqual(p.trophies(), ['maze-chase-1']);
});

test('the stars of whoever is playing, across all their games', () => {
  const p = make();
  assert.equal(p.totalStars(), 0);
  p.add({ name: 'Sam' });
  p.saveProgress('pizza-party', { level: 1, stars: 9 });
  p.saveProgress('monster-towers', { level: 2, stars: 6 });
  assert.equal(p.totalStars(), 15);
  p.select(null);
  assert.equal(p.totalStars(), 0);
});

test('when the device is full, a trophy that cannot be saved is not shown as won', () => {
  const storage = memoryStorage();
  const p = new Profiles(storage);
  p.add({ name: 'Sam' });
  storage.setItem = () => { throw new Error('full'); };
  assert.throws(() => p.winTrophy('maze-chase-1'));
  assert.deepEqual(p.trophies(), []);
});

// Safari can bring a page back exactly as it was left, with its old copy of
// the players, after another page has saved something newer.
test('a page that was left open does not undo what another page has saved since', () => {
  const storage = memoryStorage();
  const game = new Profiles(storage);
  game.add({ name: 'Sam' });
  game.saveProgress('pizza-party', { level: 1, stars: 15 });
  const maze = new Profiles(storage); // the challenge, opened from the game
  maze.winTrophy('maze-chase-1');
  game.saveProgress('pizza-party', { level: 1, stars: 16 }); // back in the game
  assert.deepEqual(new Profiles(storage).trophies(), ['maze-chase-1']);
  maze.winTrophy('maze-chase-2'); // and back in the challenge
  const now = new Profiles(storage);
  assert.equal(now.totalStars(), 16);
  assert.deepEqual(now.trophies(), ['maze-chase-1', 'maze-chase-2']);
});

test('a page that was left open sees the trophies and stars won elsewhere', () => {
  const storage = memoryStorage();
  const game = new Profiles(storage);
  game.add({ name: 'Sam' });
  const other = new Profiles(storage);
  other.winTrophy('maze-chase-1');
  other.saveProgress('monster-towers', { level: 1, stars: 7 });
  assert.deepEqual(game.trophies(), ['maze-chase-1']);
  assert.equal(game.totalStars(), 7);
});

test('a page left open keeps playing as its own player, and survives the saved players being damaged', () => {
  const storage = memoryStorage();
  const game = new Profiles(storage);
  const sam = game.add({ name: 'Sam' });
  const home = new Profiles(storage);
  const alex = home.add({ name: 'Alex' }); // someone else is chosen on the home page
  game.saveProgress('pizza-party', { level: 1, stars: 3 });
  assert.equal(new Profiles(storage).totalStars(sam.id), 3);
  assert.equal(new Profiles(storage).totalStars(alex.id), 0);
  assert.equal(new Profiles(storage).list().length, 2);
  storage.setItem('games-profiles', '{oops');
  game.saveProgress('pizza-party', { level: 1, stars: 4 });
  assert.equal(new Profiles(storage).totalStars(sam.id), 4);
});
