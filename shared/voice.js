// The computer's speaking voice, shared by the games.
//
// On an iPad, speaking can interrupt other sound and leave it switched off,
// so games register a function here to wake their sound up again.

const wakers = new Set();
let current = null; // kept so the browser does not drop it mid-sentence
let timer = 0;

// `fn` is called whenever speech starts or finishes.
export function onSpeech(fn) {
  wakers.add(fn);
}

function wake() {
  for (const fn of wakers) fn();
}

export function voiceState() {
  const synth = window.speechSynthesis;
  if (!synth) return 'none';
  return synth.speaking ? 'speaking' : synth.pending ? 'pending' : 'idle';
}

// Says `text`, dropping anything still being said.
export function say(text, pitch = 1.2) {
  const synth = window.speechSynthesis;
  if (!synth) return;
  clearTimeout(timer);
  const speak = () => {
    const u = new SpeechSynthesisUtterance(text);
    u.lang = 'en-US';
    u.rate = 0.95;
    u.pitch = pitch;
    u.onstart = wake;
    u.onend = u.onerror = () => {
      if (current === u) current = null;
      wake();
    };
    current = u;
    synth.speak(u);
  };
  if (synth.speaking || synth.pending) {
    // Safari can go silent if it is told to speak straight after a cancel.
    synth.cancel();
    timer = setTimeout(speak, 80);
  } else {
    speak();
  }
}
