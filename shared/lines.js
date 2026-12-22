// The lines that have been recorded, for each game. A recording is one
// sentence; longer speech is several played one after another.
// After adding a line here, run tools/gen-voice.mjs to record it.

const count = (from, to, line) => Array.from({ length: to - from + 1 }, (_, i) => line(from + i));

export const LINES = {
  'monster-towers': [
    'Where will they be level?', 'Now make them all the same!', 'All the same!', 'How tall?', 'Count one tower.',
    'You got it!', 'So close!', ...count(2, 8, (n) => `The average is ${n}.`), 'Not everybody fits!', 'Level up!',
  ],
  'monster-picnic': [
    'The monsters want those!', 'Not fair!', 'That is fair!', 'How many each?', 'How many each, and how many for the dog?',
    'Count one plate.', "Count the dog's bowl.", ...count(1, 10, (n) => `${n} each!`), 'Yum yum!', 'Level up!',
  ],
};

// The file a line is kept in, without its ending.
export function clipName(line) {
  return line.toLowerCase().replace(/['’]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

// The recordings that make up `text`, or null unless every part has one.
export function clipsFor(game, text) {
  const sentences = text.match(/[^.!?]+[.!?]*/g)?.map((s) => s.trim()).filter(Boolean) ?? [];
  const known = LINES[game] ?? [];
  return sentences.length && sentences.every((s) => known.includes(s)) ? sentences.map(clipName) : null;
}
