// Cuts the magenta background out of the poses of one character and saves
// aligned, trimmed WebP files. Usage: node cut-character.mjs keeper closed happy
// reads art/keeper-closed.png ... and writes out/keeper-closed.webp ...
import fs from 'node:fs';
import sharp from 'sharp';
const LO = 60, HI = 125;
const [NAME, ...POSES] = process.argv.slice(2);
fs.mkdirSync('out', { recursive: true });

async function key(file) {
  const { data, info } = await sharp(file).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const { width: w, height: h } = info;
  const m = (i) => Math.min(data[i * 4], data[i * 4 + 2]) - data[i * 4 + 1]; // how magenta a pixel is
  // Background is magenta joined to the edge of the picture, or to a patch of pure magenta.
  const bg = new Uint8Array(w * h), stack = [];
  const push = (i) => { if (!bg[i] && m(i) > LO) { bg[i] = 1; stack.push(i); } };
  for (let x = 0; x < w; x++) { push(x); push((h - 1) * w + x); }
  for (let y = 0; y < h; y++) { push(y * w); push(y * w + w - 1); }
  // Pockets of pure magenta shut in by an arm or an ear are background too.
  for (let i = 0; i < w * h; i++) if (m(i) > 140) push(i);
  while (stack.length) {
    const i = stack.pop(), x = i % w;
    if (x > 0) push(i - 1); if (x < w - 1) push(i + 1); if (i >= w) push(i - w); if (i < w * (h - 1)) push(i + w);
  }
  let x0 = w, y0 = h, x1 = 0, y1 = 0;
  for (let i = 0; i < w * h; i++) {
    if (bg[i]) {
      const mm = m(i), a = Math.max(0, Math.min(1, (HI - mm) / (HI - LO)));
      data[i * 4 + 3] = Math.round(a * 255);
      // Take the magenta tint off the soft edge.
      const spill = mm * (1 - a * 0.3);
      data[i * 4] = Math.max(0, data[i * 4] - spill);
      data[i * 4 + 2] = Math.max(0, data[i * 4 + 2] - spill);
    }
    if (data[i * 4 + 3] > 40) { const x = i % w, y = (i / w) | 0; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  }
  return { data, w, h, box: [x0, y0, x1, y1] };
}

const poses = await Promise.all(POSES.map((p) => key(`art/${NAME}-${p}.png`)));
// One crop for all the poses so they line up when swapped.
const pad = 12;
const x0 = Math.max(0, Math.min(...poses.map((p) => p.box[0])) - pad), y0 = Math.max(0, Math.min(...poses.map((p) => p.box[1])) - pad);
const x1 = Math.min(poses[0].w - 1, Math.max(...poses.map((p) => p.box[2])) + pad), y1 = Math.min(poses[0].h - 1, Math.max(...poses.map((p) => p.box[3])) + pad);
for (const [k, p] of poses.entries()) {
  const out = `out/${NAME}-${POSES[k]}.webp`;
  await sharp(p.data, { raw: { width: p.w, height: p.h, channels: 4 } })
    .extract({ left: x0, top: y0, width: x1 - x0 + 1, height: y1 - y0 + 1 })
    .resize({ width: 720, height: 720, fit: "inside" })
    .webp({ quality: 82, alphaQuality: 90 })
    .toFile(out);
  console.log(out, Math.round(fs.statSync(out).size / 1024) + "k");
}
