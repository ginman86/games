# Tools

Scripts used to make the art and music. They are not needed to run the games.

They call OpenRouter and read the key from the `OPENROUTER_API_KEY` environment variable. Never put the key in a file in this repo.

- `gen-image.mjs <out> <prompt> [reference images]`: makes one picture with Nano Banana. Give a reference picture to edit it, for example the same monster with its mouth open.
- `cut-monsters.mjs`: cuts the magenta background out of `art/m1-closed.png` and so on, lines up the three poses of each monster, and writes WebP files to `out/`. Needs `npm i sharp`.
- `gen-music.mjs <out> <prompt>`: makes a 30-second clip with Lyria.

The monsters were made on a flat magenta background so it could be cut out, in the poses `closed`, `open` and `happy`.
