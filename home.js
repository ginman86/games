// The library's home page: choosing who is playing, adding and changing
// players, and the buttons for the games.

import { Profiles, deviceStorage } from './shared/profiles.js?v=5';
import { avatar } from './shared/avatar.js?v=1';
import { shelf, challengeUrl } from './shared/trophies.js?v=1';
import './shared/nozoom.js?v=1';

const $ = (id) => document.getElementById(id);
const profiles = new Profiles(deviceStorage());

const FACES = ['🦊', '🐼', '🦁', '🐸', '🐵', '🦄', '🐙', '🐯'];
const PHOTO_PX = 240; // pictures are kept this small so they fit in the device's storage
const SURE_MS = 4000;

// ---- The players and the games ----

function playerButton(profile) {
  const b = document.createElement('button');
  const playing = profiles.current()?.id === profile.id;
  b.className = 'player';
  b.setAttribute('aria-pressed', String(playing));
  const name = document.createElement('span');
  name.className = 'name';
  name.textContent = profile.name;
  const stars = document.createElement('span');
  stars.className = 'stars';
  stars.textContent = `⭐ ${profiles.totalStars(profile.id)}`;
  b.append(avatar(profile), name, stars);
  // Tapping the player who is already playing goes back to nobody.
  b.addEventListener('click', () => {
    profiles.select(playing ? null : profile.id);
    render();
  });
  return b;
}

// One trophy for each star milestone: won, ready to be won, or still locked.
function trophy(t, playing) {
  const open = playing && (t.state === 'won' || t.state === 'ready');
  const el = document.createElement(open ? 'a' : 'span');
  const state = playing ? t.state : t.state === 'soon' ? 'soon' : 'locked';
  el.className = `trophy ${state}`;
  if (open) el.href = challengeUrl(t).slice(3); // the home page is one folder up from the games
  const what = { won: 'Won!', ready: '▶ Play', locked: `${t.stars} ⭐`, soon: 'Soon' }[state];
  el.setAttribute('aria-label', { won: `Trophy won. Play again`, ready: `Play for a trophy`, locked: `Trophy at ${t.stars} stars`, soon: `Trophy at ${t.stars} stars, coming soon` }[state]);
  el.innerHTML = `<span class="icon">${t.icon}</span><span class="what">${what}</span>`;
  return el;
}

function render() {
  const me = profiles.current();
  const add = document.createElement('button');
  add.className = 'player add';
  add.innerHTML = '<span class="avatar">＋</span><span class="name">New player</span>';
  add.addEventListener('click', () => openEditor(null));
  $('players').replaceChildren(...profiles.list().map(playerButton), add);
  $('hello').textContent = me ? `Hi ${me.name}! Pick a game` : profiles.list().length ? "Who's playing?" : 'Pick a game';
  $('edit').hidden = !me;

  const trophies = shelf(profiles.totalStars(), profiles.trophies()).map((t) => trophy(t, Boolean(me)));
  if (!me) {
    const note = document.createElement('p');
    note.textContent = 'Pick a player to win trophies';
    trophies.push(note);
  }
  $('shelf').replaceChildren(...trophies);

  // Stars so far on each game's button.
  for (const tile of document.querySelectorAll('.game[data-game]')) {
    tile.querySelector('.badge')?.remove();
    const stars = Number(profiles.progress(tile.dataset.game).stars) || 0;
    if (!stars) continue;
    const badge = document.createElement('span');
    badge.className = 'badge';
    badge.textContent = `⭐ ${stars}`;
    tile.append(badge);
  }

  // Word Mirror throws confetti for special names: the players' names, plus
  // any given in the address (games/?names=sam,alex).
  const fromAddress = (new URLSearchParams(location.search).get('names') ?? '').split(',');
  const names = [...new Set([...fromAddress, ...profiles.list().map((p) => p.name)].map((n) => n.trim().toLowerCase()).filter(Boolean))];
  $('mirror').href = names.length ? `word-mirror/?names=${encodeURIComponent(names.join(','))}` : 'word-mirror/';
}

// ---- Adding or changing a player ----

let editing = null; // the player being changed, or null for a new one
let picture = null; // a photo (data: address) or one of the faces
let age = 5;
let stream = null;

function showPicture() {
  const isPhoto = picture?.startsWith('data:');
  $('photo').hidden = !isPhoto;
  if (isPhoto) $('photo').src = picture;
  $('face').textContent = isPhoto ? '' : picture;
  for (const b of $('faces').children) b.setAttribute('aria-pressed', String(b.textContent === picture));
}

function stopCamera() {
  stream?.getTracks().forEach((t) => t.stop());
  stream = null;
  $('cam').hidden = true;
  $('cam').srcObject = null;
}

async function startCamera() {
  try {
    stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 640 } }, audio: false });
  } catch {
    // No camera, or not allowed: the faces are there to pick from.
    $('snap').hidden = true;
    return;
  }
  if (!$('editor').open) return stopCamera(); // closed while the camera was starting
  $('cam').srcObject = stream;
  $('cam').hidden = false;
  $('photo').hidden = true;
  $('snap').textContent = '📸 Take picture';
}

// Copies the middle of the camera picture, the way the mirror shows it.
function snap() {
  const video = $('cam');
  const side = Math.min(video.videoWidth, video.videoHeight);
  if (!side) return;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = PHOTO_PX;
  const g = canvas.getContext('2d');
  g.translate(PHOTO_PX, 0);
  g.scale(-1, 1);
  g.drawImage(video, (video.videoWidth - side) / 2, (video.videoHeight - side) / 2, side, side, 0, 0, PHOTO_PX, PHOTO_PX);
  picture = canvas.toDataURL('image/jpeg', 0.8);
  stopCamera();
  showPicture();
  $('snap').textContent = '🔄 Take it again';
}

function checkForm() {
  $('save').disabled = !$('name').value.trim();
  $('age').textContent = age;
}

function calm(button, label) {
  button.classList.remove('sure');
  button.textContent = label;
}

function openEditor(profile) {
  editing = profile;
  picture = profile?.photo ?? FACES[Math.floor(Math.random() * FACES.length)];
  age = profile?.age ?? 5;
  $('editorTitle').textContent = profile ? `Change ${profile.name}` : 'New player';
  $('name').value = profile?.name ?? '';
  $('dangerRow').hidden = !profile;
  calm($('reset'), 'Reset stars, levels and trophies');
  calm($('remove'), 'Delete player');
  $('snap').hidden = false;
  $('snap').textContent = profile?.photo?.startsWith('data:') ? '🔄 Take it again' : '📸 Take picture';
  showPicture();
  checkForm();
  $('editor').showModal();
  // A new player goes straight to the camera; changing one keeps their picture until asked.
  if (!profile) startCamera();
}

// Dangerous buttons need a second tap within a few seconds.
function twoTaps(button, label, act) {
  let timer = 0;
  button.addEventListener('click', () => {
    if (!button.classList.contains('sure')) {
      button.classList.add('sure');
      button.textContent = 'Tap again to do it';
      timer = setTimeout(() => calm(button, label), SURE_MS);
      return;
    }
    clearTimeout(timer);
    act();
    $('editor').close();
  });
}

$('faces').append(
  ...FACES.map((face) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = face;
    b.setAttribute('aria-pressed', 'false');
    b.addEventListener('click', () => {
      picture = face;
      stopCamera();
      $('snap').textContent = '📸 Take picture';
      showPicture();
    });
    return b;
  }),
);
$('snap').addEventListener('click', () => (stream ? snap() : startCamera()));
$('name').addEventListener('input', checkForm);
$('younger').addEventListener('click', () => { age = Math.max(2, age - 1); checkForm(); });
$('older').addEventListener('click', () => { age = Math.min(99, age + 1); checkForm(); });
$('cancel').addEventListener('click', () => $('editor').close());
$('edit').addEventListener('click', () => openEditor(profiles.current()));
$('form').addEventListener('submit', (e) => {
  e.preventDefault();
  if (!$('name').value.trim()) return;
  // If the camera is still running, the picture on screen is the one they want.
  if (stream) snap();
  const details = { name: $('name').value, age, photo: picture };
  try {
    if (editing) profiles.update(editing.id, details);
    else profiles.add(details);
  } catch {
    // The device's storage is full: keep the player, drop the photo.
    const small = { ...details, photo: FACES[0] };
    if (editing) profiles.update(editing.id, small);
    else profiles.add(small);
  }
  $('editor').close();
});
twoTaps($('reset'), 'Reset stars, levels and trophies', () => profiles.resetProgress(editing.id));
twoTaps($('remove'), 'Delete player', () => profiles.remove(editing.id));
$('editor').addEventListener('close', () => {
  stopCamera();
  render();
});
// Coming back from a game: show the stars just earned.
window.addEventListener('pageshow', (e) => {
  if (e.persisted) location.reload();
});

render();
