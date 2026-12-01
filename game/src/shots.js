// Screenshot scenes (?shot=...&seed=...): each one stages the real game —
// the world is stepped with a simple autopilot, never drawn by hand, so a
// shot is a render of the game's own code. Scenes: title, play (mid-wave
// action), wave (the wave-clear moment), over (the game-over screen).
import { STEP, resetRun, step } from './world.js';

// Chase the nearest hostile sideways, hold a firing line, never fire
// unless told to.
function autopilotInput(world, firing) {
  const p = world.player;
  let targetX = p.x;
  let nearest = null;
  let nearestD = Infinity;
  for (const e of world.enemies) {
    const d = Math.abs(e.x - p.x) + Math.abs(e.y - p.y);
    if (d < nearestD) { nearestD = d; nearest = e; }
  }
  if (nearest) targetX = nearest.x;
  const dx = targetX - p.x;
  return {
    left: dx < -12, right: dx > 12, up: false, down: p.y < 430,
    fire: firing, pulse: false, pause: false, mute: false, start: false, restart: false,
  };
}

function runSteps(world, seconds, autopilot) {
  const n = Math.floor(seconds / STEP);
  for (let i = 0; i < n; i += 1) {
    step(world, autopilot ? autopilotInput(world, true) : { left: false, right: false, up: false, down: false, fire: false, pulse: false }, STEP);
    if (world.screen === 'over') break;
  }
}

// Set `world` to the named scene and return the screen to draw over it.
export function stageShot(world, shot) {
  if (shot === 'title') {
    world.screen = 'title';
    runSteps(world, 1.2, false);
    return;
  }
  resetRun(world);
  if (shot === 'play') {
    // Mid-wave-1 action, staged early: most of the wave still on screen,
    // bullets flying, and the ship not yet rammed into a blink.
    runSteps(world, 4.5, true);
    world.banner = null;
    return;
  }
  if (shot === 'wave') {
    // Just cleared wave 1: the WAVE CLEAR banner up, next wave about to start.
    runSteps(world, 14, true);
    if (world.waveState !== 'breather') {
      // Autopilot did not finish wave 1 in time; force the clear moment.
      world.enemies = [];
      world.spawnQueue = [];
      world.waveState = 'fighting';
      step(world, autopilotInput(world, true), STEP);
    }
    return;
  }
  if (shot === 'over') {
    // Play until the ship is lost: chase the nearest enemy but never fire,
    // so the rams come fast.
    for (let i = 0; i < 60 / STEP && world.screen !== 'over'; i += 1) {
      step(world, { ...autopilotInput(world, false), fire: false, pulse: false }, STEP);
    }
    if (world.screen !== 'over') {
      world.lives = 0;
      world.screen = 'over';
      if (world.score > world.best) world.best = world.score;
    }
    return;
  }
  world.screen = 'title';
}
