// The lines that have been recorded, for each game. A recording is one
// sentence; longer speech is several played one after another.
// After adding a line here, run tools/gen-voice.mjs to record it.

const count = (from, to, line) => Array.from({ length: to - from + 1 }, (_, i) => line(from + i));

export const LINES = {
  // Said in every game, whether or not it has other recordings.
  everywhere: ['Challenge unlocked!'],
  'monster-towers': [
    'Where will they be level?', 'Now make them all the same!', 'All the same!', 'How tall?', 'Count one tower.',
    'You got it!', 'So close!', ...count(2, 8, (n) => `The average is ${n}.`), 'Not everybody fits!', 'Level up!',
  ],
  'monster-picnic': [
    'The monsters want those!', 'Not fair!', 'That is fair!', 'How many each?', 'How many each, and how many for the dog?',
    'Count one plate.', "Count the dog's bowl.", ...count(1, 10, (n) => `${n} each!`), 'Yum yum!', 'Level up!',
  ],
  'maze-chase': ['Gather all the stars!', 'Try again!', 'You won a trophy!'],
  'pizza-party': [
    'Which gives a bigger slice?', 'How will you cut the pizza?', 'Share out the whole ones first!', 'Now cut what is left!',
    'Share them out!', "It won't share out evenly!", 'Try another cut.', 'Not the same yet!', 'Move a slice.', 'How much did each one get?',
    'How many slices make a whole pizza?', 'Count the slices on one plate.', 'Count the whole pizzas.', 'Fewer monsters, bigger slices!',
    'Level up!',
    ...[
      'one half', 'one third', 'one quarter', 'one fifth', 'one sixth', 'one eighth', 'two thirds', 'two fifths', 'three quarters',
      'three fifths', 'four fifths', 'one and a half', 'one and a third', 'two and a half', 'one and two thirds', 'one and a quarter',
      'three and a half', 'two and a third', 'one and three quarters',
    ].map((share) => `Everyone gets ${share}!`),
  ],
};

// The file a line is kept in, without its ending.
export function clipName(line) {
  return line.toLowerCase().replace(/['’]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

// The recordings that make up `text`, or null unless every part has one.
export function clipsFor(game, text) {
  const sentences = text.match(/[^.!?]+[.!?]*/g)?.map((s) => s.trim()).filter(Boolean) ?? [];
  const known = [...(LINES[game] ?? []), ...LINES.everywhere];
  return sentences.length && sentences.every((s) => known.includes(s)) ? sentences.map(clipName) : null;
}
