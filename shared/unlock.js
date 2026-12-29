// The "Challenge unlocked!" banner. A game calls orChallenge where it would
// have started its next round: if the round just finished took the player's
// stars to a milestone, the banner is shown instead, and the next round
// starts when they choose "Later".

import { Profiles, deviceStorage } from './profiles.js?v=5';
import { crossed, challengeUrl } from './trophies.js?v=1';
import { say, loadEverywhere } from './voice.js?v=5';
import * as sound from './sound.js?v=1';

// The stars when the page opened, read here so that a milestone reached in
// the very first round is not missed.
let stars = new Profiles(deviceStorage()).totalStars();
// The banner arrives by itself, perhaps under a finger already on its way
// down, so its buttons do nothing for a moment.
const ARM_MS = 700;
loadEverywhere();

const STYLE = `
  .unlock {
    position: fixed; inset: 0; z-index: 1000; touch-action: none;
    display: flex; align-items: center; justify-content: center;
    background: rgba(27, 42, 74, 0.82);
  }
  .unlock .card {
    display: flex; flex-direction: column; align-items: center; gap: 2.5vmin;
    padding: 5vmin 7vmin; border-radius: 5vmin; text-align: center;
    background: #fff8e6; color: #1b2a4a; box-shadow: 0 1.5vmin 5vmin rgba(0, 0, 0, 0.45);
    font-size: min(6vw, 7vh);
  }
  .unlock .icon { font-size: 2.6em; line-height: 1; }
  .unlock .row { display: flex; gap: 3vmin; margin-top: 1vmin; }
  .unlock button {
    font: inherit; font-size: 0.7em; color: inherit; cursor: pointer; touch-action: none;
    padding: 0.5em 1em; border: 0; border-radius: 0.6em; background: #e4e9f5;
  }
  .unlock button.go { background: #ffcf33; }
  @media (prefers-reduced-motion: no-preference) {
    .unlock .card { animation: unlock-pop 0.45s cubic-bezier(0.2, 1.6, 0.4, 1) both; }
    .unlock .icon { animation: unlock-shine 1.6s ease-in-out infinite alternate; }
  }
  @keyframes unlock-pop { from { transform: scale(0.4); opacity: 0; } }
  @keyframes unlock-shine { to { transform: scale(1.12) rotate(6deg); } }
`;

// The folder this game is in, which is the name the challenge comes back to.
function thisGame() {
  return location.pathname.split('/').filter((part) => part && part !== 'index.html').pop() ?? '';
}

function show(challenge, next) {
  if (!document.getElementById('unlock-style')) {
    const style = document.createElement('style');
    style.id = 'unlock-style';
    style.textContent = STYLE;
    document.head.append(style);
  }
  const layer = document.createElement('div');
  layer.className = 'unlock';
  layer.setAttribute('role', 'dialog');
  layer.setAttribute('aria-label', 'Challenge unlocked');
  layer.innerHTML = `
    <div class="card">
      <span class="icon">${challenge.icon}</span>
      <strong>Challenge unlocked!</strong>
      <div class="row">
        <button class="go">▶ Play now</button>
        <button class="later">Later</button>
      </div>
    </div>`;
  const shownAt = performance.now();
  const tooSoon = () => performance.now() - shownAt < ARM_MS;
  layer.querySelector('.go').addEventListener('click', () => {
    if (tooSoon()) return;
    location.href = challengeUrl(challenge, thisGame());
  });
  layer.querySelector('.later').addEventListener('click', () => {
    if (tooSoon()) return;
    layer.remove();
    next();
  });
  document.body.append(layer);
  sound.fanfare();
  say('Challenge unlocked!');
}

// Starts the next round with `next`, unless there is a challenge to offer
// first. A guest is never offered one: trophies are kept on a player.
export function orChallenge(profiles, next) {
  const before = stars;
  stars = profiles.totalStars();
  const challenge = profiles.current() ? crossed(before, stars, profiles.trophies()) : null;
  if (challenge) show(challenge, next);
  else next();
}
