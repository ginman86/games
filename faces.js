// Face filter mode: finds faces in the camera picture and draws emoji on them.
// The face-tracking library is only downloaded the first time this mode is used.
import { mapPoint, faceMetrics } from './face-geometry.js?v=8';
import { Muncher } from './muncher.js?v=8';

const LIB = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.3.0';
const MODEL = 'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task';

// The tracker's numbered points that face-geometry.js needs.
const USED = [10, 152, 33, 263, 1, 13, 14, 61, 291, 234, 454];

const MOUTH_OPEN = 0.08; // lip gap, as a share of face height, that counts as open
const SMILE = 0.43; // mouth width, as a share of face width, that counts as a smile
const FLAME_MS = 700;
const FONT = '"Arial Rounded MT Bold", "Chalkboard SE", "Comic Sans MS", system-ui, sans-serif';

export class FaceFilters {
  #video;
  #canvas;
  #ctx;
  #tracker = null;
  #filter = 'glasses';
  #frame = 0;
  #running = false;
  #lastVideoTime = -1;
  #faces = [];
  #flames = [];
  #muncher = null;
  #fallbackWord;
  #onEvent;
  #lastTick = 0;

  // fallbackWord() gives a { text, emoji } word for the letter muncher;
  // onEvent is told when a letter is eaten or a word is finished.
  constructor(video, canvas, { fallbackWord, onEvent }) {
    this.#video = video;
    this.#canvas = canvas;
    this.#ctx = canvas.getContext('2d');
    this.#fallbackWord = fallbackWord;
    this.#onEvent = onEvent;
  }

  // Offers a word he just said to the letter muncher, for its next round.
  offerWord(word) {
    this.#muncher?.setWord(word);
  }

  setFilter(name) {
    this.#filter = name;
    this.#flames = [];
    this.#muncher = null;
    if (name === 'munch') {
      this.#muncher = new Muncher(this.#fallbackWord);
      this.#muncher.start();
    }
  }

  // Number of faces found in the latest camera frame.
  get faceCount() {
    return this.#faces.length;
  }

  // Loads the tracker if needed, then starts drawing. Throws if it cannot load.
  async start() {
    this.#running = true;
    if (!this.#tracker) {
      const vision = await import(`${LIB}/vision_bundle.mjs`);
      const files = await vision.FilesetResolver.forVisionTasks(`${LIB}/wasm`);
      const options = (delegate) => ({
        baseOptions: { modelAssetPath: MODEL, delegate },
        runningMode: 'VIDEO',
        numFaces: 3,
      });
      try {
        this.#tracker = await vision.FaceLandmarker.createFromOptions(files, options('GPU'));
      } catch {
        this.#tracker = await vision.FaceLandmarker.createFromOptions(files, options('CPU'));
      }
    }
    if (!this.#running) return; // stopped while loading
    cancelAnimationFrame(this.#frame);
    this.#frame = requestAnimationFrame(this.#tick);
  }

  stop() {
    this.#running = false;
    cancelAnimationFrame(this.#frame);
    this.#faces = [];
    this.#flames = [];
    this.#ctx.clearRect(0, 0, this.#canvas.width, this.#canvas.height);
  }

  #tick = (now) => {
    if (!this.#running) return;
    this.#frame = requestAnimationFrame(this.#tick);
    const video = this.#video;
    const viewW = window.innerWidth;
    const viewH = window.innerHeight;
    const ratio = window.devicePixelRatio || 1;
    if (this.#canvas.width !== Math.round(viewW * ratio) || this.#canvas.height !== Math.round(viewH * ratio)) {
      this.#canvas.width = Math.round(viewW * ratio);
      this.#canvas.height = Math.round(viewH * ratio);
    }

    if (video.readyState >= 2 && video.videoWidth && video.currentTime !== this.#lastVideoTime) {
      this.#lastVideoTime = video.currentTime;
      const found = this.#tracker.detectForVideo(video, now).faceLandmarks;
      this.#faces = found.map((landmarks) => {
        const points = [];
        for (const i of USED) points[i] = mapPoint(landmarks[i], video.videoWidth, video.videoHeight, viewW, viewH);
        return faceMetrics(points);
      });
    }

    const ctx = this.#ctx;
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.clearRect(0, 0, viewW, viewH);
    for (const face of this.#faces) this.#drawFace(face, now);
    this.#drawFlames(now);
    if (this.#muncher) {
      const mouths = this.#faces.map((f) => ({ x: f.mouth.x, y: f.mouth.y, open: f.mouthOpen > MOUTH_OPEN, size: f.width * 0.45 }));
      const dt = Math.min(100, now - (this.#lastTick || now));
      this.#muncher.update(dt, viewW, viewH, mouths).forEach(this.#onEvent);
      this.#drawMuncher(viewW, viewH);
    }
    this.#lastTick = now;
  };

  #emoji(char, x, y, size, angle = 0, alpha = 1) {
    const ctx = this.#ctx;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.font = `${size}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(char, 0, 0);
    ctx.restore();
  }

  #drawFace(f, now) {
    const above = (share) => ({ x: f.top.x + f.up.x * f.height * share, y: f.top.y + f.up.y * f.height * share });
    switch (this.#filter) {
      case 'glasses':
        this.#emoji('🕶️', f.eyes.x, f.eyes.y, f.width * 1.05, f.angle);
        break;
      case 'crown': {
        const at = above(0.2);
        this.#emoji('👑', at.x, at.y, f.width * 0.9, f.angle);
        break;
      }
      case 'clown': {
        const hat = above(0.28);
        this.#emoji('🎩', hat.x, hat.y, f.width * 0.85, f.angle);
        this.#emoji('🔴', f.nose.x, f.nose.y, f.width * 0.3, f.angle);
        break;
      }
      case 'dragon':
        if (f.mouthOpen > MOUTH_OPEN) {
          // Fire shoots out of an open mouth, away from the top of the head.
          for (let i = 0; i < 2; i++) {
            const spread = (Math.random() - 0.5) * 1.1;
            const speed = f.height * (1.6 + Math.random());
            this.#flames.push({
              x: f.mouth.x,
              y: f.mouth.y,
              vx: (-f.up.x + f.up.y * spread) * speed,
              vy: (-f.up.y - f.up.x * spread) * speed,
              size: f.width * 0.3,
              born: now,
            });
          }
        }
        break;
      case 'emoji': {
        const char = f.mouthOpen > MOUTH_OPEN ? '😮' : f.smile > SMILE ? '😄' : '🙂';
        this.#emoji(char, f.center.x, f.center.y, f.height * 1.45, f.angle);
        break;
      }
    }
  }

  #text(char, x, y, size, fill) {
    const ctx = this.#ctx;
    ctx.font = `800 ${size}px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.lineWidth = size * 0.14;
    ctx.strokeStyle = '#111';
    ctx.strokeText(char, x, y);
    ctx.fillStyle = fill;
    ctx.fillText(char, x, y);
  }

  // The word across the top (eaten letters lit up) and the letter that is falling.
  #drawMuncher(viewW, viewH) {
    const { word, emoji, eaten, falling } = this.#muncher.state;
    const letters = Array.from(word);
    const size = Math.min((viewW * 0.7) / (letters.length + 1.5), viewH * 0.13);
    const step = size * 0.8;
    const startX = viewW / 2 - (step * (letters.length - 1 + (emoji ? 1.4 : 0))) / 2;
    const y = viewH * 0.1;
    letters.forEach((char, i) => {
      this.#text(char, startX + i * step, y, size, i < eaten ? '#ffe14d' : 'rgba(255, 255, 255, 0.45)');
    });
    if (emoji) this.#emoji(emoji, startX + letters.length * step + size * 0.3, y, size);
    if (falling) this.#text(falling.char, falling.x, falling.y, falling.size, '#fff');
  }

  #drawFlames(now) {
    this.#flames = this.#flames.filter((flame) => now - flame.born < FLAME_MS);
    for (const flame of this.#flames) {
      const age = (now - flame.born) / FLAME_MS;
      const seconds = (now - flame.born) / 1000;
      this.#emoji('🔥', flame.x + flame.vx * seconds, flame.y + flame.vy * seconds, flame.size * (1 + age * 1.5), 0, 1 - age * age);
    }
  }
}
