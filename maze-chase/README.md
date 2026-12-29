# Maze Chase

A challenge, not a lesson: it unlocks when a player's stars reach a milestone (see "Trophies" in the main README), and winning it earns a trophy. It is meant to be hard, and can be tried as often as it takes.

## How to play

- Your monster walks a maze with a star on every square. Gather every star to win.
- Swipe anywhere to turn. The monster keeps walking until it meets a wall. A swipe made before a corner is remembered and taken at the corner. On a computer, use the arrow keys.
- Grumpy monsters (red underfoot, with 💢) wander the maze and come after you. They do not move until you first swipe.
- You have three hearts. If an awake grumpy monster touches you, you lose a heart and everyone goes back to where they started. The stars you have gathered stay gathered.
- A pizza slice sends every grumpy monster to sleep for a few seconds. A sleeping one (💤, faded) stands still and is safe to walk past. They wobble just before they wake. A second slice starts the sleep again.
- No hearts left: "Try again" starts the maze afresh.
- There is no clock.

## Levels

There are three mazes, one for each Maze Chase trophy. Each is bigger than the last and has more grumpy monsters and more pizza slices.

| Maze | Trophy at | Size | Grumpy monsters | Pizza slices | Stars |
|------|-----------|------|-----------------|--------------|-------|
| 1 | 15 stars | 15 × 9 | 2 | 3 | 59 |
| 2 | 40 stars | 17 × 11 | 3 | 5 | 90 |
| 3 | 80 stars | 21 × 11 | 4 | 8 | 110 |

The player's age sets how fierce the grumpy monsters are (a player with no age counts as the youngest):

| Age | Their speed, as a share of yours | How often they head straight for you | Sleep |
|-----|----------------------------------|--------------------------------------|-------|
| 6 and under | 50% | 1 time in 4 | 10 s |
| 7 to 8 | 62% | 2 in 5 | 8 s |
| 9 and over | 75% | just over half | 7 s |

On mazes 2 and 3 each grumpy monster is a little slower and less keen than on the maze before (3% of your speed and 5 in 100 per maze), because there are more of them and further to go.

## How the numbers were chosen

They have not been tried by children yet. They were set by having a pretend child play each maze a few hundred times in `maze.js` alone: one that looks around a few times a second, heads for the nearest star, keeps a couple of squares from the grumpy monsters, and sometimes swipes the wrong way (more often when younger). It wins maze 1 about 4 or 5 times in 10, maze 2 about 1 in 8, and maze 3 about 1 in 10. If a real child finds a maze too easy or too hard, the numbers to change are in `settings()` in `maze.js`, and the mazes and their pizza slices are in `MAZES` at the top of it.

## The files

- `maze.js`: the rules, with no browser needed. Tested by `maze.test.js`.
- `app.js`: the page: drawing on a canvas, swiping, sounds and the trophy.
- The monsters' pictures are Monster Feeder's.

Add `?debug` to the address for `window.__maze` in the console.
