// Screenshot scenes (?shot=...&seed=...): each one poses the real game —
// the world is stepped with a simple autopilot, never drawn by hand, so a
// shot is a render of the game's own code. Scenes: title, play (mid-wave
// action), wave (the wave-clear moment), over (the game-over screen).
import { STEP, newRun, step } from './world.js';

// Slide under the lowest foe — the one about to reach the ship — and hold
// a firing line. Fires only when told to.
function autoPilot(world, firing) {
  const s = world.ship;
  let lowest = null;
  for (const foe of world.foes) {
    if (!lowest || foe.y > lowest.y) lowest = foe;
  }
  const dx = lowest ? lowest.x - s.x : 0;
  return {
    goLeft: dx < -12, goRight: dx > 12, goUp: false, goDown: s.y < 430,
    firing, blasting: false, pausing: false, muting: false, starting: false, retrying: false,
  };
}

function advance(world, seconds, autopilot) {
  const n = Math.floor(seconds / STEP);
  for (let i = 0; i < n; i += 1) {
    const pad = autopilot ? autoPilot(world, true) : { goLeft: false, goRight: false, goUp: false, goDown: false, firing: false, blasting: false };
    step(world, pad, STEP);
    if (world.screen === 'over') break;
  }
}

// Set `world` to the named scene and return the screen to draw over it.
export function poseScene(world, shot) {
  if (shot === 'title') {
    world.screen = 'title';
    advance(world, 1.2, false);
    return;
  }
  newRun(world);
  if (shot === 'play') {
    // Mid-wave-1 action, staged early: most of the wave still on screen,
    // shots flying, and the ship not yet rammed into a blink.
    advance(world, 4.5, true);
    world.notice = null;
    return;
  }
  if (shot === 'wave') {
    // Just cleared wave 1: the WAVE CLEAR notice up, next wave about to start.
    advance(world, 14, true);
    if (world.phase !== 'breather') {
      // Autopilot did not finish wave 1 in time; force the clear moment.
      world.foes = [];
      world.queue = [];
      world.phase = 'fighting';
      step(world, autoPilot(world, true), STEP);
    }
    return;
  }
  if (shot === 'over') {
    // Play until the ship is lost: chase the lowest foe but never fire,
    // so the rams come fast.
    for (let i = 0; i < 60 / STEP && world.screen !== 'over'; i += 1) {
      const pad = autoPilot(world, false);
      pad.firing = false;
      pad.blasting = false;
      step(world, pad, STEP);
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
