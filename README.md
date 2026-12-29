# Games

A small library of games for young children. Each one is a plain web page in its own folder, with no build step and nothing to install.

- **[Word Mirror](word-mirror/)**: shows you on the webcam and spells the words you say. For a child learning letters and sounds.
- **[Word Builder](word-builder/)**: spelling with letter tiles. Each tile makes its sound as it lands, and the finished word is sounded out. For a child starting to read.
- **[Monster Feeder](monster-feeder/)**: a maths game for two. One child works out the sum; the other feeds the monster that many apples. Made for an iPad.
- **[Monster Picnic](monster-picnic/)**: division as fair sharing. Apples are dealt out between the monsters, then you say how many each one got. Later levels have leftovers. Made for an iPad.
- **[Monster Towers](monster-towers/)**: averages by levelling towers of blocks, then seeing who fits through the door. Made for an iPad.
- **[Pizza Party](pizza-party/)**: fractions as fair sharing. Choose how to cut the pizzas, share out the slices, then say how much each monster got. Made for an iPad.
- **[Shopkeeper](shopkeeper/)**: a shop game for two. One child fills a basket; the other adds up the prices, takes the coins and makes change. Made for an iPad.

## Players

The home page lets each child make a player with a name, an age and a picture taken with the camera (or an animal face). Tap a player to choose who is playing; their stars and levels are then kept apart from everyone else. Tap them again to play as a guest.

"Change" opens the chosen player to rename them, retake the picture, reset their stars, levels and trophies, or delete them. Reset and delete need a second tap.

Everything is kept in the browser on that device (local storage). Nothing is sent anywhere, and there is no way to move players between devices. Safari can clear this storage for a site that has not been opened for a while; adding the page to the Home Screen makes that much less likely.

## Trophies

A player's stars from all the games are added up. At 15, 25, 40, 60, 80 and 100 stars a challenge unlocks: a "Challenge unlocked!" banner appears at the end of that round, with "Play now" or "Later". Winning the challenge earns a trophy, shown on the home page under the players. A challenge can be tried as often as it takes, and a won one can be played again. The home page shows which trophies are won, which are ready to be played for, and how many stars the rest need.

The challenges at 15, 40 and 80 stars are **[Maze Chase](maze-chase/)**: gather every star in a maze while grumpy monsters come after you. The ones at 25, 60 and 100 stars are for a second game that is not built yet, and show as "Soon".

Trophies are kept on a player, so a guest is not offered challenges. Word Mirror has no stars and does not count.

The players' names are also passed to Word Mirror as special names. Age only sets the level a player starts on (Monster Towers and Pizza Party always start on level 1).

## Running it locally

Run `python3 -m http.server 8000` in this folder and open <http://localhost:8000>.

Tests: `node --test`. Code used by more than one game is in `shared/`.

Monster Picnic, Monster Towers and Pizza Party speak with a recorded voice: the lines are listed in `shared/lines.js` and kept in `shared/voice/`. Anything not recorded, and the other games, use the device's own voice.

The maths games play quiet background music from `shared/music/`. The 🎵 button at the top left turns it off, and the choice is remembered.

When changing a game's scripts, raise the `?v=` number wherever it appears in that game's folder so browsers do not mix old and new files.
