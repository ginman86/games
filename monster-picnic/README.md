# Monster Picnic

A division game: sharing apples fairly between monsters.

1. The sum says how many apples and how many monsters, for example `12 ÷ 3`.
2. Deal the apples from the basket onto the monsters' plates. Drag one to a monster, or tap it to give it to whoever has fewest.
3. When every monster has the same and the basket is empty, type how many each one got.
4. The monsters cheer, the matching times sum is shown (`3 × 4 = 12`), and there is a star.

If the plates are not equal, the monsters with less go grey and grumble. Tap an apple on a plate to put it back in the basket.

## Levels

1. Dealing first: 2 or 3 monsters, up to 4 apples each
2. Dealing first: up to 5 monsters and 5 apples each
3. Answer first: up to 5 monsters and 10 apples each
4. Answer first: up to 10 monsters, covering the times tables to 10 × 10
5. Leftovers: the apples do not share out exactly, and the ones left over go to the dog (tap the dog, or drag an apple to it). Two answers are typed: how many each, and how many for the dog.

On the answer-first levels a wrong answer makes the computer deal the apples out, so the answer can be counted from a plate.

Three first-try rounds in a row move up a level; two rounds with a wrong answer in a row move down. The − and + buttons at the top right change the level by hand.

The rules are in `picnic.js`, with tests in `picnic.test.js`. The monster pictures are shared with Monster Feeder.
