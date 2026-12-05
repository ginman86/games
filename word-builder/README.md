# Word Builder

A spelling game for a child who is starting to sound words out.

1. A picture appears and the word is said aloud. Tap the picture to hear it again.
2. Drag the letter tiles into the slots to spell it, or tap a tile to try it in the next empty slot.
3. Each tile makes its sound as it lands (the sound "mmm", not the name "em"). A wrong tile makes its sound, wobbles and goes back.
4. When the word is built, it is sounded out one slot at a time, then said whole.

Vowels are orange and the other letters are blue. Tap a filled slot to hear its sound again.

## Levels

1. Three-letter words, with the letters shown faintly in the slots to copy
2. Three-letter words with empty slots
3. Three-letter words with two wrong letters mixed in
4. Four-letter words such as frog and nest
5. Words where two letters make one sound (ship, moon, duck); the pair is one wider tile

A round with no more than one slip counts as right first time. Three of those in a row move up a level; two rounds with more slips in a row move down.

## The sounds

The letter sounds are recordings in `sounds/`, one for each letter and letter pair in `SOUNDS` in `builder.js`. They were made with a speech model (`tools/gen-speech.mjs`, then `tools/trim-sounds.mjs`) and should be checked by ear; any that sound wrong can be replaced with a recording of your own under the same name (a short mono WAV).

To add a word, add it to a list in `builder.js` with spaces between its sounds, for example `['sh i p', '🚢']`. A test checks that every sound it uses has a recording.
