# Tools

Scripts used to make the art and music. They are not needed to run the games.

They call OpenRouter and read the key from the `OPENROUTER_API_KEY` environment variable. Never put the key in a file in this repo.

- `gen-image.mjs <out> <prompt> [reference images]`: makes one picture with Nano Banana. Give a reference picture to edit it, for example the same monster with its mouth open.
- `cut-monsters.mjs`: cuts the magenta background out of `art/m1-closed.png` and so on, lines up the three poses of each monster, and writes WebP files to `out/`. Needs `npm i sharp`.
- `cut-character.mjs <name> <pose> ...`: the same cut-out for any one character, for example `keeper closed happy`.
- `gen-speech.mjs <out.wav> <instruction>`: records one short spoken clip, used for the letter sounds in Word Builder. Some takes come out silent; run it again.
- `gen-voice.mjs`: records the lines in `shared/lines.js` that have no recording yet, in the Marin voice, and saves them in `shared/voice/`. Each take is checked against its words. Delete a file and run it again to redo a line. Needs a Mac.
- `trim-sounds.mjs [name]`: trims the clips in `snd/raw/` to the sound itself, caps the length, sets a common loudness, and writes `snd/<name>.wav`.
- `gen-music.mjs <out> <prompt>`: makes a 30-second clip with Lyria.

The monsters were made on a flat magenta background so it could be cut out, in the poses `closed`, `open` and `happy`.

Set `ASPECT=1:1` (or `16:9`) before `gen-image.mjs` to choose the shape. The home page covers are in `art/`, and the shop backdrop and shopkeeper are in `shopkeeper/art/`.
