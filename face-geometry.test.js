import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mapPoint, faceMetrics } from './face-geometry.js';

const near = (a, b, eps = 1e-6) => assert.ok(Math.abs(a - b) < eps, `${a} is not near ${b}`);

test('mapPoint mirrors a point when the video exactly fills the window', () => {
  assert.deepEqual(mapPoint({ x: 0.25, y: 0.5 }, 1280, 720, 1280, 720), { x: 960, y: 360 });
  assert.deepEqual(mapPoint({ x: 0, y: 0 }, 1280, 720, 1280, 720), { x: 1280, y: 0 });
});

test('mapPoint allows for the video being cropped to cover the window', () => {
  // A 2:1 video in a square window is cropped left and right.
  assert.deepEqual(mapPoint({ x: 0.5, y: 0.5 }, 2000, 1000, 1000, 1000), { x: 500, y: 500 });
  assert.deepEqual(mapPoint({ x: 0.25, y: 1 }, 2000, 1000, 1000, 1000), { x: 1000, y: 1000 });
  // A square video in a 2:1 window is cropped top and bottom.
  assert.deepEqual(mapPoint({ x: 0.5, y: 0.25 }, 1000, 1000, 2000, 1000), { x: 1000, y: 0 });
});

// An upright face, 80 wide and 100 tall, centred on (100, 100).
function face(overrides = {}) {
  const pts = [];
  Object.assign(pts, {
    10: { x: 100, y: 50 }, 152: { x: 100, y: 150 },
    33: { x: 80, y: 90 }, 263: { x: 120, y: 90 },
    1: { x: 100, y: 110 },
    13: { x: 100, y: 125 }, 14: { x: 100, y: 127 },
    61: { x: 90, y: 126 }, 291: { x: 110, y: 126 },
    234: { x: 60, y: 100 }, 454: { x: 140, y: 100 },
  }, overrides);
  return pts;
}

function turned(pts, degrees) {
  const a = (degrees * Math.PI) / 180;
  const out = [];
  pts.forEach((p, i) => {
    const x = p.x - 100;
    const y = p.y - 100;
    out[i] = { x: 100 + x * Math.cos(a) - y * Math.sin(a), y: 100 + x * Math.sin(a) + y * Math.cos(a) };
  });
  return out;
}

test('faceMetrics measures an upright face', () => {
  const m = faceMetrics(face());
  assert.deepEqual(m.center, { x: 100, y: 100 });
  assert.equal(m.width, 80);
  assert.equal(m.height, 100);
  near(m.angle, 0);
  assert.deepEqual(m.eyes, { x: 100, y: 90 });
  assert.deepEqual(m.nose, { x: 100, y: 110 });
  assert.deepEqual(m.mouth, { x: 100, y: 126 });
  near(m.up.x, 0);
  near(m.up.y, -1);
  near(m.mouthOpen, 0.02);
  near(m.smile, 0.25);
});

test('faceMetrics reports an open mouth', () => {
  near(faceMetrics(face({ 14: { x: 100, y: 140 } })).mouthOpen, 0.15);
});

test('faceMetrics follows a tilted head', () => {
  const m = faceMetrics(turned(face(), 30));
  near(m.angle, Math.PI / 6);
  near(m.width, 80);
  near(m.height, 100);
  near(m.up.x, 0.5);
  near(m.up.y, -Math.cos(Math.PI / 6));
});

test('faceMetrics gives the same tilt whichever eye is listed first', () => {
  const f = turned(face(), -20);
  const swapped = f.slice();
  [swapped[33], swapped[263]] = [f[263], f[33]];
  near(faceMetrics(f).angle, (-20 * Math.PI) / 180);
  near(faceMetrics(swapped).angle, (-20 * Math.PI) / 180);
});
