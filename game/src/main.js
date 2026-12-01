// VOIDPULSE · an original neon arena shooter.
// Title / play / pause / game over, waves, combo scoring, pulse blasts,
// pickups, WebAudio bleeps, local best score. No libraries, no network.
import { BEST_KEY } from './config.js';
import { makeControls } from './input.js';
import { makeSynth } from './audio.js';
import { makeWorld, newRun, step, STEP } from './world.js';
import { render } from './render.js';
import { poseScene } from './shots.js';

const cv = document.getElementById('game');
const g = cv.getContext('2d');
const note = document.getElementById('status');
const query = new URLSearchParams(location.search);
const grain = Number(query.get('seed') || '7') || 7;

const pad = makeControls();
pad.attach(window);
const synth = makeSynth();
const game = makeWorld(grain);
try {
  game.best = Number(localStorage.getItem(BEST_KEY) || '0') || 0;
} catch { game.best = 0; }

function storeBest() {
  try { localStorage.setItem(BEST_KEY, String(game.best)); } catch { /* storage may be off */ }
}

function say(text) {
  if (note) note.textContent = text;
}

// Sounds follow the world's events; the game-over event also stores the
// best score.
function ringEvents() {
  for (const e of game.events) {
    if (e === 'fire') synth.pew();
    else if (e === 'nick') synth.nick();
    else if (e === 'down') synth.boom();
    else if (e === 'hurt') synth.crash();
    else if (e === 'guardPop') synth.nick();
    else if (e === 'grab') synth.chime();
    else if (e === 'blast') synth.whoosh();
    else if (e === 'clear') synth.fanfare();
    else if (e === 'done') { synth.dirge(); storeBest(); }
    else if (e === 'foeFire') { /* quiet: too frequent */ }
  }
}

let last = performance.now();
let acc = 0;

function fit() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  cv.width = Math.floor(innerWidth * dpr);
  cv.height = Math.floor(innerHeight * dpr);
  cv.style.width = `${innerWidth}px`;
  cv.style.height = `${innerHeight}px`;
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
}

function frame(now) {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  if (game.screen === 'play') {
    acc += dt;
    while (acc >= STEP) {
      step(game, pad, STEP);
      ringEvents();
      pad.endStep();
      acc -= STEP;
    }
  } else {
    // Title / pause / over: keep the starfield drifting.
    step(game, pad, dt);
    pad.endStep();
  }
  render(g, game, innerWidth, innerHeight);
  requestAnimationFrame(frame);
}

// Screen changes happen on keydown. The `edge` set is NOT cleared here:
// the next frame's step still needs it (the pulse key X is read as a
// press). The frame loop clears it.
function onKey(e) {
  if (e.repeat) return;
  synth.enable();
  if (pad.justPressed('KeyM')) {
    const off = synth.flipMute();
    say(off ? 'Sound off' : 'Sound on');
  }
  if (game.screen === 'title' && pad.begin) {
    synth.launch();
    newRun(game);
    say('Wave 1. Good hunting.');
  } else if (game.screen === 'play' && pad.hold) {
    game.screen = 'pause';
    say('Paused');
  } else if (game.screen === 'pause' && pad.hold) {
    game.screen = 'play';
    say('Resumed');
  } else if (game.screen === 'over' && pad.again) {
    synth.launch();
    newRun(game);
    say('Wave 1. Good hunting.');
  }
}

window.addEventListener('keydown', onKey);
window.addEventListener('resize', fit);
cv.addEventListener('mousedown', () => {
  synth.enable();
  if (game.screen === 'title') { synth.launch(); newRun(game); }
  else if (game.screen === 'over') { synth.launch(); newRun(game); }
});

fit();
const shot = query.get('shot');
if (shot) poseScene(game, shot);
if (game.screen === 'title') say('VOIDPULSE. Press Enter to launch.');
window.__shotReady = true;
requestAnimationFrame(frame);
