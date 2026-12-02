// CHAINWORD's bootstrap: wires the board, the buttons and the keyboard to the
// game, runs the clock, and stages a screenshot scene when ?shot= is given.
import { ChainGame } from './chain.js';
import { Renderer } from './render.js';
import { Sounds } from './sounds.js';
import { stageShot } from './shots.js';

const params = new URLSearchParams(window.location.search);
const shotName = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isFinite(seedParam) ? seedParam : 20261203;

const game = new ChainGame();
const renderer = new Renderer(game, document.getElementById('root'));
const sounds = new Sounds();
let dirty = true;
let lastShownSecond = -1;

function markDirty() {
  dirty = true;
}

function playDaily() {
  sounds.ensure();
  game.start('daily');
  sounds.tap();
  markDirty();
}

function playRandom() {
  sounds.ensure();
  game.start('random');
  sounds.tap();
  markDirty();
}

renderer.playDailyBtn.addEventListener('click', playDaily);
renderer.playRandomBtn.addEventListener('click', playRandom);
renderer.againBtn.addEventListener('click', () => {
  sounds.ensure();
  game.start(game.mode);
  sounds.tap();
  markDirty();
});
renderer.dailyBtn.addEventListener('click', playDaily);

renderer.boardEl.addEventListener('click', (event) => {
  const tile = event.target.closest('.tile');
  if (!tile) return;
  const index = Number.parseInt(tile.dataset.index, 10);
  if (game.select(index)) {
    sounds.tap();
    markDirty();
  }
});

renderer.submitBtn.addEventListener('click', () => {
  const before = game.streak;
  const result = game.submit();
  if (result.ok) {
    if (game.streak >= 3) sounds.fever();
    else sounds.good();
  } else if (result.reason) sounds.bad();
  if (before !== game.streak) markDirty();
  markDirty();
});
renderer.clearBtn.addEventListener('click', () => {
  game.clearSelection();
  markDirty();
});
renderer.hintBtn.addEventListener('click', () => {
  const hint = game.hint();
  if (hint) {
    sounds.tap();
    renderer.flashHint(hint.path);
  } else sounds.bad();
  markDirty();
});
renderer.shuffleBtn.addEventListener('click', () => {
  if (game.shuffleBoard()) sounds.tap();
  else sounds.bad();
  markDirty();
});
renderer.soundBtn.addEventListener('click', () => {
  sounds.muted = !sounds.muted;
  renderer.soundBtn.textContent = sounds.muted ? '🔇 Sound off' : '🔊 Sound on';
});

document.addEventListener('keydown', (event) => {
  if (!game.started || game.over) return;
  if (event.key === 'Enter') {
    event.preventDefault();
    renderer.submitBtn.click();
  } else if (event.key === 'Escape' || event.key === 'Backspace') {
    event.preventDefault();
    game.clearSelection();
    markDirty();
  } else if (/^[a-zA-Z]$/.test(event.key)) {
    if (game.typeLetter(event.key)) {
      sounds.tap();
      markDirty();
    }
  }
});

// The clock: one animation frame loop, rendering when the shown second moves
// or something changed. In shot mode the clock is frozen for a stable frame.
let lastTime = performance.now();
function frame(now) {
  const elapsed = Math.min(0.25, (now - lastTime) / 1000);
  lastTime = now;
  if (!shotName && game.started && !game.over) {
    game.tick(elapsed);
    if (game.over) sounds.over();
  }
  const shownSecond = Math.ceil(game.timeLeft);
  if (dirty || shownSecond !== lastShownSecond) {
    renderer.render();
    dirty = false;
    lastShownSecond = shownSecond;
  }
  requestAnimationFrame(frame);
}

if (shotName) {
  stageShot(shotName, game, seed);
  renderer.render();
  document.title = `CHAINWORD — ${shotName} shot`;
} else {
  renderer.render();
  requestAnimationFrame(frame);
}

// Handle for local testing and for the screenshot script.
window.__chainword = { game, renderer, sounds };
