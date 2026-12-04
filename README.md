# Word Mirror

Shows you on the webcam and spells each word you say, one letter at a time, then reads it back.

It needs Chrome on a computer, or Safari on an iPad or iPhone. Nothing is stored. The browser sends the audio to its speech service (Google in Chrome, Apple in Safari) to turn it into words.

## Special names

Add names to the address to make them set off confetti: `?names=sam,alex`.

## Running it locally

Run `python3 -m http.server 8000` in this folder and open <http://localhost:8000>. The camera and microphone only work on `localhost` or over HTTPS.

Timings are in `CONFIG` at the top of `words.js`. Tests: `node --test`.
