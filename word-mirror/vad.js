// Decides when someone has started and stopped talking, from raw microphone
// samples. No browser needed, so it can be tested on its own.

const DEFAULTS = {
  minLevel: 0.03, // quietest sound that can count as a voice (RMS, 0 to 1)
  noiseFactor: 3, // a voice must be this many times louder than the room
  startChunks: 2, // loud chunks in a row needed to start, so a click is ignored
  preRollMs: 300, // sound kept from just before the voice started
  stopMs: 800, // quiet needed to decide he has finished
  tailMs: 200, // quiet kept at the end of the recording
  minMs: 300, // shorter bursts of voice are thrown away
  maxMs: 10000, // longest single recording
};

function rms(chunk) {
  let sum = 0;
  for (let i = 0; i < chunk.length; i++) sum += chunk[i] * chunk[i];
  return Math.sqrt(sum / chunk.length);
}

export class VoiceDetector {
  #rate;
  #o;
  #noise;
  #recent = []; // the last few chunks heard while idle
  #loudRun = 0;
  #recording = null; // chunks of the recording in progress
  #stopLevel = 0;
  #voicedMs = 0;
  #quietMs = 0;
  #totalMs = 0;

  constructor(sampleRate, options = {}) {
    this.#rate = sampleRate;
    this.#o = { ...DEFAULTS, ...options };
    this.#noise = this.#o.minLevel / this.#o.noiseFactor;
  }

  // True while a voice is being recorded.
  get active() {
    return this.#recording !== null;
  }

  reset() {
    this.#recent = [];
    this.#loudRun = 0;
    this.#recording = null;
  }

  // Takes the next chunk of samples. Returns a finished recording as one
  // Float32Array when he stops talking, otherwise null.
  push(chunk) {
    const level = rms(chunk);
    const ms = (chunk.length / this.#rate) * 1000;
    return this.#recording ? this.#whileRecording(chunk, level, ms) : this.#whileIdle(chunk, level, ms);
  }

  #whileIdle(chunk, level, ms) {
    const threshold = Math.max(this.#o.minLevel, this.#noise * this.#o.noiseFactor);
    this.#recent.push(chunk);
    const keep = Math.ceil(this.#o.preRollMs / ms) + this.#o.startChunks;
    if (this.#recent.length > keep) this.#recent.shift();

    if (level <= threshold) {
      this.#loudRun = 0;
      this.#noise = this.#noise * 0.95 + level * 0.05; // follow the room's hum
      return null;
    }
    if (++this.#loudRun < this.#o.startChunks) return null;

    this.#recording = this.#recent;
    this.#recent = [];
    this.#stopLevel = threshold * 0.6;
    this.#voicedMs = this.#loudRun * ms;
    this.#quietMs = 0;
    this.#totalMs = this.#recording.length * ms;
    this.#loudRun = 0;
    return null;
  }

  #whileRecording(chunk, level, ms) {
    this.#recording.push(chunk);
    this.#totalMs += ms;
    if (level > this.#stopLevel) {
      this.#voicedMs += ms;
      this.#quietMs = 0;
    } else {
      this.#quietMs += ms;
    }
    if (this.#quietMs < this.#o.stopMs && this.#totalMs < this.#o.maxMs) return null;

    const chunks = this.#recording;
    const voicedMs = this.#voicedMs;
    const dropChunks = Math.max(0, Math.floor((this.#quietMs - this.#o.tailMs) / ms));
    this.reset();
    if (voicedMs < this.#o.minMs) return null;

    const used = chunks.slice(0, chunks.length - dropChunks);
    const out = new Float32Array(used.reduce((n, c) => n + c.length, 0));
    let at = 0;
    for (const c of used) {
      out.set(c, at);
      at += c.length;
    }
    return out;
  }
}
