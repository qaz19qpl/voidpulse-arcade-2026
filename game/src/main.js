// VOIDPULSE · an original neon arena shooter, second cut.
// Title / play / pause / game over, waves, combo scoring, pulse blasts,
// pickups, WebAudio bleeps, local best score. No libraries, no network.
//
// The frame loop steps the world at a fixed 60 Hz while the screen is
// `play`, and lets the starfield drift on every other screen. Screen
// changes come from one keydown handler; sounds follow the world's events.
import { BEST_KEY } from './config.js';
import { makeControls } from './input.js';
import { makeSynth } from './audio.js';
import { makeWorld, newRun, step, STEP } from './world.js';
import { render } from './render.js';
import { poseScene } from './shots.js';

const board = document.getElementById('game');
const brush = board.getContext('2d');
const label = document.getElementById('status');
const params = new URLSearchParams(location.search);
const grain = Number(params.get('seed') || '7') || 7;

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
  if (label) label.textContent = text;
}

function ringEvents() {
  for (const e of game.events) {
    switch (e) {
      case 'fire': synth.pew(); break;
      case 'nick': synth.nick(); break;
      case 'down': synth.boom(); break;
      case 'hurt': synth.crash(); break;
      case 'guardPop': synth.nick(); break;
      case 'grab': synth.chime(); break;
      case 'blast': synth.whoosh(); break;
      case 'clear': synth.fanfare(); break;
      case 'done': synth.dirge(); storeBest(); break;
      default: break; // foeFire is quiet: too frequent.
    }
  }
}

let last = performance.now();
let acc = 0;

function fit() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  board.width = Math.floor(innerWidth * dpr);
  board.height = Math.floor(innerHeight * dpr);
  board.style.width = `${innerWidth}px`;
  board.style.height = `${innerHeight}px`;
  brush.setTransform(dpr, 0, 0, dpr, 0, 0);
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
  render(brush, game, innerWidth, innerHeight);
  requestAnimationFrame(frame);
}

// Screen changes happen on keydown. The `edge` set is NOT cleared here:
// the next frame's step still needs it (the pulse key X is read as a
// press). The frame loop clears it.
function onKey(e) {
  if (e.repeat) return;
  synth.enable();
  if (pad.justPressed('KeyM')) {
    say(synth.flipMute() ? 'Sound off' : 'Sound on');
    return;
  }
  switch (game.screen) {
    case 'title':
      if (pad.starting) {
        synth.launch();
        newRun(game);
        say('Wave 1. Good hunting.');
      }
      break;
    case 'play':
      if (pad.pausing) {
        game.screen = 'pause';
        say('Paused');
      }
      break;
    case 'pause':
      if (pad.pausing) {
        game.screen = 'play';
        say('Resumed');
      }
      break;
    case 'over':
      if (pad.retrying) {
        synth.launch();
        newRun(game);
        say('Wave 1. Good hunting.');
      }
      break;
    default:
      break;
  }
}

window.addEventListener('keydown', onKey);
window.addEventListener('resize', fit);
board.addEventListener('mousedown', () => {
  synth.enable();
  if (game.screen === 'title' || game.screen === 'over') {
    synth.launch();
    newRun(game);
  }
});

fit();
const shot = params.get('shot');
if (shot) poseScene(game, shot);
if (game.screen === 'title') say('VOIDPULSE. Press Enter to launch.');
window.__shotReady = true;
requestAnimationFrame(frame);
