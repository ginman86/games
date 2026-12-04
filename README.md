# Word Mirror

Shows you on the webcam and spells each word you say, one letter at a time, then reads it back.

It needs Chrome on a computer, or Safari on an iPad or iPhone. Nothing is stored. The browser sends the audio to its speech service (Google in Chrome, Apple in Safari) to turn it into words.

## Two modes

- **Spelling** (the default): picks one interesting word from what you say and spells it.
- **Parrot** (the 🦜 button): plays your own voice straight back. The buttons along the bottom pick the voice: normal, chipmunk, monster, robot or echo. Nothing is recorded to disk or sent anywhere in this mode.

## Special names

Add names to the address to make them set off confetti: `?names=sam,alex`.

## Running it locally

Run `python3 -m http.server 8000` in this folder and open <http://localhost:8000>. The camera and microphone only work on `localhost` or over HTTPS.

Timings are in `CONFIG` at the top of `words.js`. Tests: `node --test`.
