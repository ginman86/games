# Word Mirror

Shows you on the webcam and spells each word you say, one letter at a time, then reads it back.

It needs Chrome on a computer, or Safari on an iPad or iPhone. Nothing is stored. The browser sends the audio to its speech service (Google in Chrome, Apple in Safari) to turn it into words.

## Four modes

- **Spelling** (the default): picks one interesting word from what you say and spells it.
- **Parrot** (the 🦜 button): plays your own voice straight back. The buttons along the bottom pick the voice: normal, chipmunk, monster, robot or echo. The words you say are thrown up on screen as you talk. The recording itself is never saved or sent anywhere; the words come from the browser's speech service, as in spelling mode.

- **Face filters** (the 🎭 button): draws on every face it can see. The buttons along the bottom pick the filter: sunglasses, crown, clown, dragon (open your mouth to breathe fire) or an emoji head that copies your expression, or the letter muncher (😋), where the letters of a word fall from the top and you eat them with an open mouth. Words are thrown on screen here too.

- **Say what you see** (the 🎯 button): shows a picture and waits for you to say what it is, then spells the word and gives a star. The first letter appears as a hint after ten seconds; tapping the picture gives the answer.

## Magic words

In any mode, some words do something: "rain", "snow", "balloon", "bubbles", "hearts", "stars" and "fireworks" fill the screen; "flip", "spin", "disco", "night" and "zoom" change the whole picture for a few seconds. Flying words can be tapped to pop them.

Face filters use Google's MediaPipe face tracker, downloaded from jsDelivr and Google the first time the mode is opened (about 19 MB). The tracking runs in the browser; the camera picture is not sent anywhere.

## Special names

Add names to the address to make them set off confetti: `?names=sam,alex`.

## Running it locally

Run `python3 -m http.server 8000` in the folder above this one and open <http://localhost:8000/word-mirror/>. The camera and microphone only work on `localhost` or over HTTPS.

Timings are in `CONFIG` at the top of `words.js`. Tests: `node --test`.

When changing the scripts, raise the `?v=` number wherever it appears (`index.html`, `app.js`, `parrot.js`, `faces.js`) so browsers do not mix old and new files.
