// Parrot mode: records what is said and plays it straight back, optionally in
// a funny voice. The decision about when he has finished talking is in vad.js.
import { VoiceDetector } from './vad.js?v=8';

// rate changes speed and pitch together, like a tape played fast or slow.
export const VOICES = {
  normal: { rate: 1 },
  chipmunk: { rate: 1.6 },
  monster: { rate: 0.65 },
  robot: { rate: 1, robot: true },
  echo: { rate: 1, echo: true },
};

export class Parrot {
  #onState;
  #voice = 'normal';
  #stream = null;
  #ctx = null;
  #detector = null;
  #playing = false;
  #runId = 0;

  // onState is called with 'listening', 'hearing' or 'playing'.
  constructor(onState) {
    this.#onState = onState;
  }

  setVoice(name) {
    if (Object.hasOwn(VOICES, name)) this.#voice = name;
  }

  async start() {
    const runId = ++this.#runId;
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
    });
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    await ctx.resume();
    await ctx.audioWorklet.addModule('recorder-worklet.js?v=8');
    if (runId !== this.#runId) {
      // Stopped while the microphone was still being set up.
      stream.getTracks().forEach((track) => track.stop());
      ctx.close();
      return;
    }
    this.#stream = stream;
    this.#ctx = ctx;
    this.#detector = new VoiceDetector(ctx.sampleRate);
    this.#playing = false;

    const recorder = new AudioWorkletNode(ctx, 'recorder');
    recorder.port.onmessage = (event) => this.feed(event.data);
    ctx.createMediaStreamSource(stream).connect(recorder);
    // Browsers only run a node that leads to the speakers, so connect it silently.
    const silent = ctx.createGain();
    silent.gain.value = 0;
    recorder.connect(silent).connect(ctx.destination);
    this.#onState('listening');
  }

  stop() {
    this.#runId++;
    this.#stream?.getTracks().forEach((track) => track.stop());
    this.#ctx?.close();
    this.#stream = null;
    this.#ctx = null;
    this.#detector = null;
    this.#playing = false;
  }

  // Takes one chunk of microphone samples.
  feed(chunk) {
    if (!this.#detector || this.#playing) return; // deaf while playing, so it does not record itself
    const wasActive = this.#detector.active;
    const recording = this.#detector.push(chunk);
    if (recording) this.#play(recording);
    else if (this.#detector.active !== wasActive) this.#onState(this.#detector.active ? 'hearing' : 'listening');
  }

  #play(samples) {
    const ctx = this.#ctx;
    const runId = this.#runId;
    const voice = VOICES[this.#voice];
    this.#playing = true;
    this.#onState('playing');

    // Bring quiet recordings up to a comfortable volume.
    let peak = 0;
    for (let i = 0; i < samples.length; i++) peak = Math.max(peak, Math.abs(samples[i]));
    const boost = Math.min(8, 0.9 / (peak || 1));

    const buffer = ctx.createBuffer(1, samples.length, ctx.sampleRate);
    buffer.getChannelData(0).set(samples);
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.playbackRate.value = voice.rate;

    const out = ctx.createGain();
    out.gain.value = boost;
    out.connect(ctx.destination);

    let oscillator = null;
    let tailMs = 250;
    if (voice.robot) {
      // Ring modulation: the voice is multiplied by a low buzz.
      const ring = ctx.createGain();
      ring.gain.value = 0;
      oscillator = ctx.createOscillator();
      oscillator.frequency.value = 55;
      oscillator.connect(ring.gain);
      oscillator.start();
      source.connect(ring).connect(out);
      out.gain.value = Math.min(8, boost * 1.5);
    } else if (voice.echo) {
      const delay = ctx.createDelay(1);
      delay.delayTime.value = 0.28;
      const feedback = ctx.createGain();
      feedback.gain.value = 0.45;
      source.connect(out);
      source.connect(delay);
      delay.connect(feedback).connect(delay);
      delay.connect(out);
      tailMs = 1600;
    } else {
      source.connect(out);
    }

    source.onended = () => {
      setTimeout(() => {
        oscillator?.stop();
        out.disconnect();
        if (runId !== this.#runId) return; // stopped or restarted meanwhile
        this.#detector.reset();
        this.#playing = false;
        this.#onState('listening');
      }, tailMs);
    };
    source.start();
  }
}
