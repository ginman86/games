# Pizza Party

Fractions as fair sharing: what happens when there is not a whole pizza each?

1. The bubble says how many pizzas and how many monsters, for example 3 pizzas for 4 monsters.
2. Choose how many slices to cut each pizza into: 2, 3, 4, 5, 6 or 8.
3. Share the slices out. Tap a pizza to give every monster one (or, if too few are left, to give one to whoever has fewest), or drag a slice to one monster. Tap a slice on a plate to put it back.
4. When it is fair, type how much each one got: the top number, then the bottom number.
5. The sum is shown (`3 ÷ 4 = 3/4`), and there is a star.

If a cut cannot share out evenly the monsters say so, and the scissors put the pizzas back together. That never counts as a mistake. Any equal fraction is right: 6/8 is accepted for 3/4.

## Levels

1. One pizza, 2 to 4 monsters
2. One pizza, up to 8 monsters, starting with "Which gives a bigger slice?" No choice is wrong; both slices are shown at the end
3. More monsters than pizzas, such as 3 pizzas for 4
4. More pizzas than monsters: tap to share out the whole ones, then cut what is left. The answer is a whole number and a fraction

Three first-try rounds in a row move up a level; two rounds with a wrong answer in a row move down. The − and + buttons change the level by hand. Everyone starts on level 1, whatever their age.

The rules are in `pizza.js`, with tests in `pizza.test.js`. The monster pictures are shared with Monster Feeder. Add `?debug` to the address to set up a round from the browser console: `__pizza.start(3, 3, 4)` is level 3 with 3 pizzas for 4 monsters.
