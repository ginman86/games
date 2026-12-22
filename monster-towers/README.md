# Monster Towers

A game about averages: how tall would everyone be if it were shared out evenly?

1. Each monster sits on a tower of blocks. The number underneath is how tall it really is, and does not change.
2. Make the towers all the same. Drag a block from one tower to another, or tap a tower to send its top block to the shortest one.
3. When they are level, type how tall they are. That is the average.
4. A door that tall appears and the towers spring back. Monsters up to the average walk through; taller ones bonk. Then they duck, so nobody is left out. Tap to skip this part. The star is earned as soon as the answer is right.
5. "The average is 4. Not everybody fits!" is shown with the sum (`6 + 4 + 2 = 12`, `12 ÷ 3 = 4`).

The average is always a whole number, and somebody is always too tall for the door.

## Levels

1. 3 monsters, up to 6 blocks tall
2. 3 to 5 monsters, up to 9 blocks tall
3. Guess first: slide the line to where they will be level, press the tick, then level them. No guess is wrong; how close it was is shown after the answer
4. Sum first: add up and divide, with no moving blocks. A wrong answer makes the computer level the towers, so the answer can be counted

Three first-try rounds in a row move up a level; two rounds with a wrong answer in a row move down. The − and + buttons at the top right change the level by hand. Everyone starts on level 1, whatever their age, so that nobody skips finding the average by hand.

The rules are in `towers.js`, with tests in `towers.test.js`. The monster pictures are shared with Monster Feeder. Add `?debug` to the address to set up an exact round from the browser console: `__towers.start(1, [6, 4, 2])`.
