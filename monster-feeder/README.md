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
5. Adding and taking away within 100
6. Multiplying by 2, 5 and 10
7. Times tables from 2 to 10
8. The 11 and 12 times tables

A meal of more than 20 apples comes with stacks as well as single apples. For adding and taking away they are stacks of ten. For a times sum they match the sum: 6 × 7 is fed as six stacks of 7, and the count goes 7, 14, 21. A wrong answer to a times sum draws it as rows of dots.

Three first-try answers in a row move up a level; two misses in a row move down. The − and + buttons at the top right change the level by hand. Stars and the level are remembered on the device.

The rules are in `game.js`, with tests in `game.test.js`.
