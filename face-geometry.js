// Turns face-tracking points into positions on screen and simple measurements.
// No browser needed, so it can be tested on its own.

// The tracker reports points as fractions of the camera picture. The picture
// is shown mirrored and scaled to cover the window (cropping what overflows),
// so this works out where a point actually lands on screen.
export function mapPoint(point, videoW, videoH, viewW, viewH) {
  const scale = Math.max(viewW / videoW, viewH / videoH);
  const shownW = videoW * scale;
  const shownH = videoH * scale;
  const left = (viewW - shownW) / 2;
  const top = (viewH - shownH) / 2;
  return { x: viewW - (left + point.x * shownW), y: top + point.y * shownH };
}

// Which of the tracker's 478 numbered points are used.
const TOP = 10;
const CHIN = 152;
const EYE_A = 33;
const EYE_B = 263;
const NOSE = 1;
const LIP_UPPER = 13;
const LIP_LOWER = 14;
const MOUTH_A = 61;
const MOUTH_B = 291;
const CHEEK_A = 234;
const CHEEK_B = 454;

const mid = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

// Measures one face from its points (already mapped to the screen).
//   angle      head tilt in radians, 0 when level, positive when turned clockwise
//   up         unit vector pointing from chin to the top of the head
//   mouthOpen  gap between the lips as a share of face height
//   smile      mouth width as a share of face width
export function faceMetrics(p) {
  const height = dist(p[TOP], p[CHIN]);
  const width = dist(p[CHEEK_A], p[CHEEK_B]);
  let ex = p[EYE_B].x - p[EYE_A].x;
  let ey = p[EYE_B].y - p[EYE_A].y;
  if (ex < 0) {
    ex = -ex;
    ey = -ey;
  }
  return {
    center: mid(p[TOP], p[CHIN]),
    width,
    height,
    angle: Math.atan2(ey, ex),
    up: { x: (p[TOP].x - p[CHIN].x) / height, y: (p[TOP].y - p[CHIN].y) / height },
    eyes: mid(p[EYE_A], p[EYE_B]),
    nose: { x: p[NOSE].x, y: p[NOSE].y },
    top: { x: p[TOP].x, y: p[TOP].y },
    mouth: mid(p[LIP_UPPER], p[LIP_LOWER]),
    mouthOpen: dist(p[LIP_UPPER], p[LIP_LOWER]) / height,
    smile: dist(p[MOUTH_A], p[MOUTH_B]) / width,
  };
}
