# Monster Feeder

A maths game for two children on one iPad.

1. The monster shows a sum. The older child types the answer on the number pad.
2. The monster asks for that many apples.
3. The younger child drags apples into its mouth, or taps them. The count is shown and spoken.
4. At the right number the monster is full, and they get a star.

A wrong answer draws the sum as dots to count. One apple too many is spat back out.

## Levels

1. Adding within 10
2. Adding within 20
3. Taking away within 20
4. Finding the missing number (`8 + ? = 14`)
5. Adding and taking away within 100, with crates of ten apples

Three first-try answers in a row move up a level; two misses in a row move down. The − and + buttons at the top right change the level by hand. Stars and the level are remembered on the device.

The rules are in `game.js`, with tests in `game.test.js`.
