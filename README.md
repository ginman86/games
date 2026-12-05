# Games

A small library of games for young children. Each one is a plain web page in its own folder, with no build step and nothing to install.

- **[Word Mirror](word-mirror/)**: shows you on the webcam and spells the words you say. For a child learning letters and sounds.
- **[Monster Feeder](monster-feeder/)**: a maths game for two. One child works out the sum; the other feeds the monster that many apples. Made for an iPad.
- **[Shopkeeper](shopkeeper/)**: a shop game for two. One child fills a basket; the other adds up the prices, takes the coins and makes change. Made for an iPad.

## Running it locally

Run `python3 -m http.server 8000` in this folder and open <http://localhost:8000>.

Tests: `node --test`. Code used by more than one game is in `shared/`.

The two maths games play quiet background music from `shared/music/`. The 🎵 button at the top left turns it off, and the choice is remembered.

When changing a game's scripts, raise the `?v=` number wherever it appears in that game's folder so browsers do not mix old and new files.
