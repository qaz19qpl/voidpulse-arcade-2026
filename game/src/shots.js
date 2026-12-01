// Screenshot scenes (?shot=...&seed=...): each one poses the real game —
// the world is stepped with a simple autopilot, never drawn by hand, so a
// shot is a render of the game's own code. Scenes: title, play (mid-wave
// action), wave (the wave-clear moment), over (the game-over screen).
import { STEP, newRun, step } from './world.js';

// Chase the nearest foe sideways, hold a firing line, never fire unless
// told to.
function autoPilot(world, firing) {
  const s = world.ship;
  let targetX = s.x;
  let nearest = null;
  let nearestD = Infinity;
  for (const foe of world.foes) {
    const d = Math.abs(foe.x - s.x) + Math.abs(foe.y - s.y);
    if (d < nearestD) { nearestD = d; nearest = foe; }
  }
  if (nearest) targetX = nearest.x;
  const dx = targetX - s.x;
  return {
    west: dx < -12, east: dx > 12, north: false, south: s.y < 430,
    shoot: firing, blast: false, hold: false, quiet: false, begin: false, again: false,
  };
}

function advance(world, seconds, autopilot) {
  const n = Math.floor(seconds / STEP);
  for (let i = 0; i < n; i += 1) {
    step(world, autopilot ? autoPilot(world, true) : { west: false, east: false, north: false, south: false, shoot: false, blast: false }, STEP);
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
    world.flag = null;
    return;
  }
  if (shot === 'wave') {
    // Just cleared wave 1: the WAVE CLEAR banner up, next wave about to start.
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
    // Play until the ship is lost: chase the nearest foe but never fire,
    // so the rams come fast.
    for (let i = 0; i < 60 / STEP && world.screen !== 'over'; i += 1) {
      step(world, { ...autoPilot(world, false), shoot: false, blast: false }, STEP);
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
