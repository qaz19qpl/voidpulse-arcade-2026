// VOIDPULSE — an original neon arena shooter.
// Title / play / pause / game over, waves, combo scoring, pulse blasts,
// power-ups, WebAudio bleeps, local best score. No libraries, no network.
import { FIELD, STORAGE_BEST } from './config.js';
import { createInput } from './input.js';
import { createAudio } from './audio.js';
import { createWorld, resetRun, step, STEP } from './world.js';
import { render } from './render.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');
const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed') || '7') || 7;

const input = createInput();
input.attach(window);
const audio = createAudio();
const world = createWorld(seed);
try {
  world.best = Number(localStorage.getItem(STORAGE_BEST) || '0') || 0;
} catch { world.best = 0; }

function saveBest() {
  try { localStorage.setItem(STORAGE_BEST, String(world.best)); } catch { /* storage may be off */ }
}

function announce(text) {
  if (statusEl) statusEl.textContent = text;
}

// Sounds follow the world's events; the game-over event also saves the
// best score.
function playEvents() {
  for (const e of world.events) {
    if (e === 'shoot') audio.shoot();
    else if (e === 'enemyHit') audio.enemyHit();
    else if (e === 'kill') audio.explode();
    else if (e === 'playerHit') audio.playerHit();
    else if (e === 'shieldBreak') audio.enemyHit();
    else if (e === 'powerup') audio.powerup();
    else if (e === 'pulse') audio.pulse();
    else if (e === 'waveClear') audio.waveClear();
    else if (e === 'over') { audio.gameOver(); saveBest(); }
    else if (e === 'enemyShoot') { /* quiet: too frequent */ }
  }
}

let last = performance.now();
let acc = 0;

function resize() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.floor(innerWidth * dpr);
  canvas.height = Math.floor(innerHeight * dpr);
  canvas.style.width = `${innerWidth}px`;
  canvas.style.height = `${innerHeight}px`;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

function frame(now) {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  if (world.screen === 'play') {
    acc += dt;
    while (acc >= STEP) {
      step(world, input, STEP);
      playEvents();
      input.endStep();
      acc -= STEP;
    }
  } else {
    // Title / pause / over: keep the starfield drifting.
    step(world, input, dt);
    input.endStep();
  }
  render(ctx, world, innerWidth, innerHeight);
  requestAnimationFrame(frame);
}

// Screen changes happen on keydown. The `pressed` set is NOT cleared
// here: the next frame's step still needs it (the pulse key X is read
// as a press). The frame loop clears it.
function onKey(e) {
  if (e.repeat) return;
  audio.unlock();
  if (input.wasPressed('KeyM')) {
    const muted = audio.toggleMute();
    announce(muted ? 'Sound off' : 'Sound on');
  }
  if (world.screen === 'title' && input.start) {
    audio.start();
    resetRun(world);
    announce('Wave 1. Good hunting.');
  } else if (world.screen === 'play' && input.pause) {
    world.screen = 'pause';
    announce('Paused');
  } else if (world.screen === 'pause' && input.pause) {
    world.screen = 'play';
    announce('Resumed');
  } else if (world.screen === 'over' && input.restart) {
    audio.start();
    resetRun(world);
    announce('Wave 1. Good hunting.');
  }
}

window.addEventListener('keydown', onKey);
window.addEventListener('resize', resize);
canvas.addEventListener('mousedown', () => {
  audio.unlock();
  if (world.screen === 'title') { audio.start(); resetRun(world); }
  else if (world.screen === 'over') { audio.start(); resetRun(world); }
});

resize();
const shot = params.get('shot');
if (shot) stageShot(world, shot);
if (world.screen === 'title') announce('VOIDPULSE. Press Enter to launch.');
window.__shotReady = true;
requestAnimationFrame(frame);
