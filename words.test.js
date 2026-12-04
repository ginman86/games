import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Challenge, CONFIG, cleanWords, describeWord, parseNames, pickWord, PICTURE_WORDS, WordQueue, WordStream } from './words.js';

test('CONFIG carries the timings from the design', () => {
  assert.equal(CONFIG.letterMs, 600);
  assert.equal(CONFIG.highlightMs, 400);
  assert.equal(CONFIG.holdMs, 2000);
  assert.equal(CONFIG.queueMax, 2);
  assert.equal(CONFIG.sillyChance, 0.2);
  assert.equal(CONFIG.effectMs, 4000);
  assert.equal(CONFIG.lang, 'en-US');
  assert.deepEqual(CONFIG.names, []);
});

test('cleanWords lowercases, strips punctuation, splits', () => {
  assert.deepEqual(cleanWords('The dog, RAN!'), ['the', 'dog', 'ran']);
  assert.deepEqual(cleanWords('  '), []);
  assert.deepEqual(cleanWords('ice-cream'), ['ice', 'cream']);
});

test('cleanWords keeps apostrophes inside words', () => {
  assert.deepEqual(cleanWords("don’t touch daddy's hat"), ["don't", 'touch', "daddy's", 'hat']);
  assert.deepEqual(cleanWords("'hello' dogs'"), ['hello', 'dogs']);
});

test('cleanWords drops masked and blocklisted words', () => {
  assert.deepEqual(cleanWords('oh s*** poop'), ['oh', 'poop']);
  assert.deepEqual(cleanWords('damn dog'), ['dog']);
});

test('cleanWords spells 0-10 and drops other numbers', () => {
  assert.deepEqual(cleanWords('3 dogs and 10 cats 42'), ['three', 'dogs', 'and', 'ten', 'cats']);
});

test('cleanWords maps a near spelling of a name to the name', () => {
  assert.deepEqual(cleanWords('Olivr is here', ['oliver']), ['oliver', 'is', 'here']);
  assert.deepEqual(cleanWords('mix', ['max']), ['mix']); // short names match exactly only
});

test('describeWord gives a plain word its emoji', () => {
  assert.deepEqual(describeWord('dog'), { text: 'dog', emoji: '🐶', color: null, effect: null, size: 'normal' });
  assert.equal(describeWord('dogs').emoji, '🐶');
  assert.equal(describeWord('strawberries').emoji, '🍓');
  assert.equal(describeWord('buses').emoji, '🚌');
  assert.equal(describeWord('zxqv').emoji, null);
});

test('describeWord marks colour words', () => {
  assert.equal(describeWord('red').color, '#e53935');
  assert.equal(describeWord('dog').color, null);
});

test('describeWord treats words that are JavaScript built-in names as plain words', () => {
  assert.deepEqual(describeWord('constructor'), { text: 'constructor', emoji: null, color: null, effect: null, size: 'normal' });
});

test('describeWord marks magic words', () => {
  assert.equal(describeWord('rain').effect, 'rain');
  assert.equal(describeWord('snow').effect, 'snow');
  assert.equal(describeWord('balloon').effect, 'balloon');
  assert.equal(describeWord('big').size, 'big');
  assert.equal(describeWord('tiny').size, 'tiny');
});

test('describeWord capitalises a special name and gives it confetti', () => {
  const n = describeWord('oliver', ['oliver']);
  assert.equal(n.text, 'Oliver');
  assert.equal(n.effect, 'confetti');
});

test('WordQueue drops the oldest when full', () => {
  const q = new WordQueue(2);
  q.push('a'); q.push('b'); q.push('c');
  assert.equal(q.length, 2);
  assert.equal(q.next(), 'b');
  assert.equal(q.next(), 'c');
  assert.equal(q.next(), undefined);
});

test('cleanWords drops inflected and compound swear words', () => {
  assert.deepEqual(cleanWords("fuckin' shits assholes shithead dumbass bitchy boobs dog"), ['dog']);
  assert.deepEqual(cleanWords('damned crappy pissing classes hello'), ['classes', 'hello']);
});

test('cleanWords drops formatted numbers whole', () => {
  assert.deepEqual(cleanWords('1,000 2:30 3.5 1/2 007 ½ 3rd cat'), ['cat']);
  assert.deepEqual(cleanWords('I have 3, and 10.'), ['i', 'have', 'three', 'and', 'ten']);
});

test('describeWord does not treat ordinary words as plurals of short words', () => {
  assert.equal(describeWord('his').emoji, null);
  assert.equal(describeWord('cares').emoji, null);
  assert.equal(describeWord('stares').emoji, null);
  assert.equal(describeWord('foxes').emoji, '🦊');
});

test('describeWord looks past a possessive', () => {
  assert.equal(describeWord("daddy's").emoji, '👨');
  const n = describeWord("oliver's", ['oliver']);
  assert.equal(n.text, "Oliver's");
  assert.equal(n.effect, 'confetti');
});

test('describeWord writes the word I with a capital', () => {
  assert.equal(describeWord('i').text, 'I');
  assert.equal(describeWord("i'm").text, "I'm");
  assert.equal(describeWord("i'll").text, "I'll");
  assert.equal(describeWord('in').text, 'in');
});

test('parseNames reads special names from the address', () => {
  assert.deepEqual(parseNames('?names=Oliver,%20Max'), ['oliver', 'max']);
  assert.deepEqual(parseNames('?say=dog'), []);
  assert.deepEqual(parseNames(''), []);
  assert.deepEqual(parseNames('?names=,<b>x</b>,3,Zo%C3%AB'), ['bxb', 'zoë']);
});

test('cleanWords and describeWord use no names unless given some', () => {
  assert.deepEqual(cleanWords('olivr'), ['olivr']);
  assert.equal(describeWord('oliver').effect, null);
});

test('pickWord ignores conversational filler', () => {
  assert.equal(pickWord(['it']), null);
  assert.equal(pickWord(['i', 'want', 'something']), null);
  assert.equal(pickWord(["it's", 'over', 'there']), null);
  assert.equal(pickWord(["don't", 'do', 'that']), null);
  assert.equal(pickWord([]), null);
});

test('pickWord takes one word from a burst, preferring one with a picture or effect', () => {
  assert.equal(pickWord(['look', 'at', 'the', 'dog', 'running', 'outside']), 'dog');
  assert.equal(pickWord(['i', 'want', 'the', 'big', 'red', 'truck']), 'truck');
  assert.equal(pickWord(['is', 'it', 'going', 'to', 'snow', 'today']), 'snow');
});

test('pickWord falls back to the last plain word', () => {
  assert.equal(pickWord(['we', 'went', 'outside', 'and', 'jumped']), 'jumped');
});

test('pickWord puts a special name first', () => {
  assert.equal(pickWord(['oliver', 'has', 'a', 'dog'], ['oliver']), 'oliver');
});

test('pickWord treats yes, no and hi as filler even though they have pictures', () => {
  assert.equal(pickWord(['no', 'hi', 'yes']), null);
});

test('WordStream hands out each word once as live results grow', () => {
  const s = new WordStream();
  assert.deepEqual(s.next(0, ['the'], false), []); // last word may still change
  assert.deepEqual(s.next(0, ['the', 'dog'], false), ['the']);
  assert.deepEqual(s.next(0, ['the', 'dog', 'ran'], true), ['dog', 'ran']);
  assert.deepEqual(s.next(0, ['the', 'dog', 'ran'], true), []);
});

test('WordStream does not repeat words when a result is revised shorter', () => {
  const s = new WordStream();
  assert.deepEqual(s.next(0, ['a', 'big', 'cat'], false), ['a', 'big']);
  assert.deepEqual(s.next(0, ['a', 'pig'], true), []);
});

test('WordStream treats each result separately and can be reset', () => {
  const s = new WordStream();
  assert.deepEqual(s.next(0, ['one'], true), ['one']);
  assert.deepEqual(s.next(1, ['two'], true), ['two']);
  s.reset();
  assert.deepEqual(s.next(0, ['three'], true), ['three']);
});

test('describeWord knows the magic spell words', () => {
  assert.equal(describeWord('flip').effect, 'flip');
  assert.equal(describeWord('upside').effect, 'flip');
  assert.equal(describeWord('spin').effect, 'spin');
  assert.equal(describeWord('disco').effect, 'disco');
  assert.equal(describeWord('night').effect, 'night');
  assert.equal(describeWord('zoom').effect, 'zoom');
  assert.equal(describeWord('fireworks').effect, 'fireworks');
  assert.equal(describeWord('bubbles').effect, 'bubbles');
  assert.equal(describeWord('hearts').effect, 'hearts');
  assert.equal(pickWord(['can', 'we', 'do', 'a', 'flip']), 'flip');
});

test('every challenge picture has its own emoji', () => {
  const emoji = PICTURE_WORDS.map((w) => describeWord(w).emoji);
  assert.ok(emoji.every(Boolean));
  assert.equal(new Set(emoji).size, PICTURE_WORDS.length);
  assert.ok(PICTURE_WORDS.length >= 30);
});

test('Challenge accepts the word, its plural, or another word for the same picture', () => {
  const c = new Challenge(['dog']);
  assert.deepEqual(c.current, { word: 'dog', emoji: '🐶' });
  assert.equal(c.matches(['a', 'dog']), true);
  assert.equal(c.matches(['dogs']), true);
  assert.equal(c.matches(['puppy']), true);
  assert.equal(c.matches(['cat']), false);
  assert.equal(c.matches([]), false);
});

test('Challenge goes through every picture before repeating, and never shows one twice running', () => {
  let seed = 7;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const c = new Challenge(['dog', 'cat', 'cow'], random);
  const seen = [c.current.word];
  for (let i = 0; i < 59; i++) {
    c.next();
    seen.push(c.current.word);
  }
  for (let i = 0; i < 60; i += 3) assert.equal(new Set(seen.slice(i, i + 3)).size, 3);
  for (let i = 1; i < 60; i++) assert.notEqual(seen[i], seen[i - 1]);
});
