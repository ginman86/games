# Shopkeeper

A shop game for two children on one iPad. One is the customer and one is the shopkeeper.

1. The customer drags things from the shelf into the basket, or taps them.
2. The shopkeeper adds up the prices and types the total.
3. Coins are dragged into the till. It shows the amount so far and says it aloud. Any coins that make the right amount will do.
4. The till rings and they get a star.

A wrong total draws the prices as dots to count. A coin that would be too much is pushed back.

## Levels

1. Pennies: two things at 1¢ to 5¢, paid in pennies
2. Nickels and dimes: totals up to 20¢
3. Quarters: three things, totals under $1
4. Making change: the customer pays with $1, and the shopkeeper works out the change and counts it back
5. Dollars and cents: prices up to $1.60, with change from $5

Three first-try rounds in a row move up a level; two rounds with a wrong answer in a row move down. The − and + buttons at the top right change the level by hand. Stars and the level are remembered on the device.

Totals are typed in cents, so $3.45 is typed as 345.

The rules are in `shop.js`, with tests in `shop.test.js`.
