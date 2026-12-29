// The browser side of Maze Chase: drawing the maze, steering by swipe, and
// the trophy at the end. The rules live in maze.js.

import { Maze, swipeDir } from './maze.js?v=1';
import { find, canPlay, trophyId, backUrl } from '../shared/trophies.js?v=1';
import { Profiles, deviceStorage } from '../shared/profiles.js?v=5';
import { avatar } from '../shared/avatar.js?v=1';
import { setUpMusic } from '../shared/music.js?v=3';
import { say, onSpeech, loadVoice } from '../shared/voice.js?v=5';
import * as sound from '../shared/sound.js?v=1';
import { wake } from '../shared/audio.js?v=1';
import '../shared/nozoom.js?v=1';

const $ = (id) => document.getElementById(id);
const GAME = 'maze-chase';
const CAUGHT_MS = 1100; // a breath before everyone goes back to their starts
const MOUTH_MS = 160; // how fast the child's monster chomps as it walks
const ME = 1; // which felt monster is the child's (pictures shared with Monster Feeder)
const GRUMPY = [3, 5, 7, 8];
const WALL = '#7a63e0';
const WALL_TOP = '#927df0';
const FLOOR = '#161d3f';
const calm = matchMedia('(prefers-reduced-motion: reduce)');

const params = new URLSearchParams(location.search);
const profiles = new Profiles(deviceStorage());
const player = profiles.current();
const challenge = find(GAME, params.get('level'));
const back = backUrl(params.get('from'));

// Only with the stars for it: otherwise back to the home page.
if (!challenge || !canPlay(GAME, challenge.level, profiles.totalStars())) location.replace('../');
else start();

function picture(n, pose) {
  const img = new Image();
  img.src = `../monster-feeder/art/m${n}-${pose}.webp`;
  return img;
}

function start() {
  const canvas = $('maze');
  const ctx = canvas.getContext('2d');
  const art = {
    me: { closed: picture(ME, 'closed'), open: picture(ME, 'open'), happy: picture(ME, 'happy') },
    grumpies: GRUMPY.map((n) => picture(n, 'closed')),
  };
  let maze = new Maze(challenge.level, player?.age);
  let cell = 10; // the size of one square on screen
  let last = performance.now();
  let caughtAt = 0;
  let facing = 1; // -1 when the child's monster last went left

  $('home').href = back;
  $('leave').href = back;
  if (player) $('who').append(avatar(player), player.name);

  // ---- Drawing ----

  function layout() {
    const stage = $('stage');
    const style = getComputedStyle(stage);
    const w = stage.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
    const h = stage.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom);
    const cols = maze.cells[0].length, rows = maze.cells.length;
    cell = Math.max(4, Math.floor(Math.min(w / cols, h / rows)));
    const ratio = window.devicePixelRatio || 1;
    canvas.style.width = `${cols * cell}px`;
    canvas.style.height = `${rows * cell}px`;
    canvas.width = Math.round(cols * cell * ratio);
    canvas.height = Math.round(rows * cell * ratio);
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    draw(performance.now());
  }

  function star(x, y, r) {
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * 2 * Math.PI - Math.PI / 2;
      const d = i % 2 ? r * 0.45 : r;
      ctx.lineTo(x + d * Math.cos(a), y + d * Math.sin(a));
    }
    ctx.closePath();
    ctx.fill();
  }

  function emoji(text, x, y, size) {
    ctx.font = `${size}px system-ui, "Apple Color Emoji", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, x, y);
  }

  // A felt monster with its feet on square (x, y). `flip` faces it left.
  function monster(img, x, y, { flip = false, lean = 0, faded = false } = {}) {
    if (!img.complete || !img.naturalWidth) return;
    const w = cell * 1.3, h = w * (img.naturalHeight / img.naturalWidth);
    ctx.save();
    ctx.translate((x + 0.5) * cell, (y + 0.5) * cell);
    ctx.rotate(lean);
    if (flip) ctx.scale(-1, 1);
    if (faded) ctx.globalAlpha = 0.55;
    ctx.drawImage(img, -w / 2, -h / 2, w, h);
    ctx.restore();
  }

  function draw(now) {
    const { cells, me } = maze;
    const cols = cells[0].length, rows = cells.length;
    ctx.fillStyle = FLOOR;
    ctx.fillRect(0, 0, cols * cell, rows * cell);
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        const c = cells[y][x];
        if (c === '#') {
          ctx.fillStyle = WALL;
          ctx.fillRect(x * cell, y * cell, cell, cell);
          ctx.fillStyle = WALL_TOP;
          ctx.fillRect((x + 0.12) * cell, (y + 0.1) * cell, cell * 0.76, cell * 0.62);
        } else if (c === '.') {
          ctx.fillStyle = '#ffd84a';
          star((x + 0.5) * cell, (y + 0.5) * cell, cell * 0.17);
        } else if (c === 'o') {
          const bob = calm.matches ? 0 : Math.sin(now / 300 + x) * cell * 0.05;
          emoji('🍕', (x + 0.5) * cell, (y + 0.5) * cell + bob, cell * 0.72);
        }
      }
    }

    const stirring = maze.sleepLeft > 0 && maze.sleepLeft < 1.5;
    maze.grumpies.forEach((g, i) => {
      // A red patch underfoot marks the ones to keep away from.
      ctx.fillStyle = g.asleep ? 'rgba(160, 170, 210, 0.35)' : 'rgba(255, 70, 70, 0.5)';
      ctx.beginPath();
      ctx.ellipse((g.x + 0.5) * cell, (g.y + 0.5) * cell, cell * 0.6, cell * 0.6, 0, 0, 2 * Math.PI);
      ctx.fill();
      const wobble = stirring && !calm.matches ? Math.sin(now / 45) * 0.16 : 0;
      monster(art.grumpies[i % art.grumpies.length], g.x, g.y, { lean: wobble, faded: g.asleep, flip: g.dir === 'left' });
      emoji(g.asleep ? '💤' : '💢', (g.x + 0.95) * cell, (g.y + 0.02) * cell, cell * 0.5);
    });

    if (me.dir === 'left') facing = -1;
    if (me.dir === 'right') facing = 1;
    const pose = maze.status === 'won' ? 'happy' : me.dir && Math.floor(now / MOUTH_MS) % 2 ? 'open' : 'closed';
    const shake = maze.status === 'caught' && !calm.matches ? Math.sin(now / 30) * 0.2 : 0;
    monster(art.me[pose], me.x, me.y, { flip: facing < 0, lean: shake });
    if (maze.status === 'caught' || maze.status === 'lost') emoji('💥', (me.x + 0.5) * cell, (me.y + 0.1) * cell, cell * 0.8);
  }

  function renderTop() {
    $('hearts').textContent = '❤️'.repeat(maze.hearts) + '🤍'.repeat(3 - maze.hearts);
    $('left').textContent = `⭐ ${maze.starsLeft}`;
  }

  function replay(el, name) {
    el.classList.remove(name);
    void el.offsetWidth;
    el.classList.add(name);
  }

  function confetti() {
    if (calm.matches) return;
    const bits = ['🎉', '⭐', challenge.icon, '🎈', '✨'];
    for (let i = 0; i < 32; i++) {
      const s = document.createElement('span');
      s.textContent = bits[i % bits.length];
      s.style.left = `${Math.random() * 96}%`;
      $('fx').append(s);
      const drift = (Math.random() - 0.5) * 30;
      s.animate(
        [
          { transform: 'translate(0, -15vh) rotate(0deg)' },
          { transform: `translate(${drift}vw, 115vh) rotate(${(Math.random() - 0.5) * 720}deg)` },
        ],
        { duration: 1800 + Math.random() * 1200, delay: Math.random() * 500, fill: 'both' },
      ).finished.then(() => s.remove(), () => s.remove());
    }
  }

  // ---- The game ----

  function show(kind) {
    $('over').className = kind;
    $('overIcon').textContent = kind === 'won' ? challenge.icon : '💔';
    $('overText').textContent = kind === 'won' ? 'You won a trophy!' : 'Out of hearts!';
    $('again').textContent = kind === 'won' ? '▶ Play again' : '↻ Try again';
    $('over').hidden = false;
  }

  function happened(events) {
    for (const what of events) {
      if (what === 'star') sound.pop();
      if (what === 'pizza') sound.chomp();
      if (what === 'wake') sound.tap();
      if (what === 'caught') {
        sound.nope();
        caughtAt = performance.now();
        replay($('hearts'), 'bump');
      }
      if (what === 'lost') {
        show('lost');
        say('Try again!');
      }
      if (what === 'won') {
        try {
          profiles.winTrophy(trophyId(challenge));
        } catch {
          // The device is full: the ceremony still happens.
        }
        sound.fanfare();
        confetti();
        show('won');
        say('You won a trophy!');
      }
    }
    if (events.length) renderTop();
  }

  function frame(now) {
    const dt = (now - last) / 1000;
    last = now;
    if (!document.hidden) {
      happened(maze.step(dt));
      if (maze.status === 'caught' && now - caughtAt > CAUGHT_MS) {
        maze.carryOn();
        $('hint').hidden = false;
      }
      draw(now);
    }
    requestAnimationFrame(frame);
  }

  function steer(dir) {
    if (!$('over').hidden) return;
    maze.steer(dir);
    if (maze.status === 'playing') $('hint').hidden = true;
  }

  function newGame() {
    maze = new Maze(challenge.level, player?.age);
    $('over').hidden = true;
    $('hint').hidden = false;
    $('fx').replaceChildren();
    renderTop();
    layout();
  }

  // ---- Steering ----

  // Any finger that moves steers, so a thumb resting on the screen does not
  // get in the way. Each swipe is measured from where that finger's last one
  // ended, so turns can follow one another without lifting.
  const fingers = new Map();
  document.addEventListener('pointerdown', (e) => {
    if (e.target.closest('button, a')) return;
    fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  });
  document.addEventListener('pointermove', (e) => {
    const finger = fingers.get(e.pointerId);
    if (!finger) return;
    const dir = swipeDir(e.clientX - finger.x, e.clientY - finger.y);
    if (!dir) return;
    finger.x = e.clientX;
    finger.y = e.clientY;
    steer(dir);
  });
  for (const type of ['pointerup', 'pointercancel']) {
    document.addEventListener(type, (e) => fingers.delete(e.pointerId));
  }
  document.addEventListener('keydown', (e) => {
    const dir = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right' }[e.key];
    if (!dir) return;
    e.preventDefault();
    steer(dir);
  });
  // Stops the iPad scrolling the page during a swipe.
  document.addEventListener('touchmove', (e) => e.preventDefault(), { passive: false });

  $('again').addEventListener('click', newGame);
  new ResizeObserver(layout).observe($('stage'));
  // Coming back to the page: the time away is not played out.
  document.addEventListener('visibilitychange', () => {
    last = performance.now();
  });
  for (const img of [...Object.values(art.me), ...art.grumpies]) img.addEventListener('load', () => draw(performance.now()));

  setUpMusic($('music'), ['../shared/music/wander.mp3', '../shared/music/town.mp3']);
  onSpeech(wake);
  loadVoice(GAME);

  if (params.has('debug')) {
    // For testing: add ?debug to the address, then window.__maze.maze.
    window.__maze = {
      get maze() { return maze; },
      get cell() { return cell; },
      newGame,
    };
  }

  renderTop();
  layout();
  say('Gather all the stars!');
  requestAnimationFrame(frame);
}
