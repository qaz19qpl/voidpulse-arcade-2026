// VOIDPULSE world, second cut: the whole simulation as one pure step
// function, broken into small named phases — steer the ship, drip foes in
// from the wave queue, move everything, resolve hits, collect pickups,
// check the wave. The same code runs live play and the screenshot staging,
// so a screenshot is always a real game, never a drawing made for the
// camera.
//
// The loop: title -> play (foes arrive in waves, the wave clears, the next
// one comes faster) -> game over. Kills raise a combo that falls back to
// x1 when its window runs out; every twelfth kill and every cleared wave
// recharges one pulse blast. The pulse wipes enemy bullets and hurts
// everything nearby. Foes drop pickups: spread shot, rapid fire, shield,
// 1UP.
import { ARENA, SHIP, FOE_TABLE, PICKUP_TABLE, WAVE_TABLE, SCORE_TABLE } from './config.js';
import { limit, overlap, sfc32, choose, between } from './random.js';

export const STEP = 1 / 60;
export const FLAGS = { OVER: 1, CLEAR: 2, HURT: 4, DOWN: 8 };

export function makeWorld(seed) {
  const rng = sfc32(seed);
  const stars = [];
  for (let i = 0; i < 110; i += 1) {
    stars.push({
      x: rng() * ARENA.w,
      y: rng() * ARENA.h,
      z: choose(rng, [0.25, 0.5, 1]),
      size: choose(rng, [1, 1, 2]),
    });
  }
  return {
    rng,
    seed,
    time: 0,
    screen: 'title', // title | play | pause | over
    score: 0,
    best: 0,
    combo: { mult: 1, left: 0 },
    lives: 3,
    wave: 1,
    kills: 0,
    killsForBlast: 0,
    queue: [],
    spawnIn: 0,
    phase: 'idle', // idle | spawning | fighting | breather
    restIn: 0,
    notice: null, // { head, tail, age, span }
    shake: 0,
    ship: {
      x: ARENA.w / 2, y: ARENA.h - 70,
      vx: 0, vy: 0, shotIn: 0, safeFor: 0,
      guard: false, wideFor: 0, fastFor: 0,
      blasts: SHIP.blasts, blastIn: 0,
    },
    foes: [],
    shots: [],
    foeShots: [],
    pickups: [],
    sparks: [],
    stars,
    events: [],
  };
}

// Start a fresh run, keeping the starfield, the RNG stream and the best
// score — a restart should feel instant, not like a reload.
export function newRun(world) {
  const keep = { rng: world.rng, stars: world.stars, best: world.best };
  const fresh = makeWorld(world.seed);
  Object.assign(world, fresh, keep);
  world.screen = 'play';
  beginWave(world, 1);
}

// Build the wave's queue from per-kind counts, then shuffle it, so the
// mix is never grouped by kind. Weavers join from wave 2, gunners from
// wave 3, and every third wave carries a warden in the middle.
function beginWave(world, n) {
  world.wave = n;
  const pace = 1 + Math.min(WAVE_TABLE.paceCap, (n - 1) * WAVE_TABLE.paceStep);
  const total = WAVE_TABLE.first + WAVE_TABLE.extra * (n - 1);
  const kinds = [];
  const gunners = n >= 3 ? Math.floor(total * 0.18) : 0;
  const weavers = n >= 2 ? Math.floor(total * 0.27) : 0;
  for (let i = 0; i < total - gunners - weavers; i += 1) kinds.push('drone');
  for (let i = 0; i < weavers; i += 1) kinds.push('weaver');
  for (let i = 0; i < gunners; i += 1) kinds.push('gunner');
  if (n % WAVE_TABLE.wardenEach === 0) kinds.splice(kinds.length >> 1, 0, 'warden');
  for (let i = kinds.length - 1; i > 0; i -= 1) {
    const j = Math.floor(world.rng() * (i + 1));
    const tmp = kinds[i];
    kinds[i] = kinds[j];
    kinds[j] = tmp;
  }
  world.queue = kinds.map((kind) => ({ kind, pace }));
  world.spawnIn = 0.4;
  world.phase = 'spawning';
  world.notice = { head: `WAVE ${n}`, tail: n === 1 ? 'clear the void — good hunting' : `${total} hostiles inbound`, age: 0, span: 2.0 };
}

function launchFoe(world, kind, pace) {
  const def = FOE_TABLE[kind];
  const x = between(world.rng, 40, ARENA.w - 40);
  world.foes.push({
    kind, x, y: -30, r: def.size, hp: def.hp,
    pace: def.pace * pace * between(world.rng, 0.9, 1.15),
    age: between(world.rng, 0, 6.28),
    home: x, cool: between(world.rng, 1.4, 2.6),
    flash: 0, points: def.points,
  });
}

function burst(world, x, y, color, n, speed) {
  for (let i = 0; i < n; i += 1) {
    const a = world.rng() * Math.PI * 2;
    const s = between(world.rng, 40, speed);
    world.sparks.push({
      x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s,
      age: 0, span: between(world.rng, 0.3, 0.8),
      size: between(world.rng, 1.5, 3.5), color, ring: false,
    });
  }
}

function dropPickup(world, x, y, forceKind) {
  let kind = forceKind;
  if (!kind) {
    const roll = world.rng();
    if (roll < 0.3) kind = 'spread';
    else if (roll < 0.6) kind = 'rapid';
    else if (roll < 0.9) kind = 'shield';
    else kind = 'life';
  }
  if (kind === 'life' && world.lives >= 5) kind = 'spread';
  world.pickups.push({ kind, x, y, vy: 55, age: 0 });
}

function takePickup(world, kind) {
  const s = world.ship;
  switch (kind) {
    case 'spread': s.wideFor = 12; break;
    case 'rapid': s.fastFor = 10; break;
    case 'shield': s.guard = true; break;
    case 'life': world.lives = Math.min(5, world.lives + 1); break;
    default: break;
  }
  world.events.push('grab');
}

function shootShip(world) {
  const s = world.ship;
  const gap = s.fastFor > 0 ? SHIP.quickGap : SHIP.gap;
  if (s.shotIn > 0) return;
  s.shotIn = gap;
  const spread = s.wideFor > 0 ? [-0.16, 0, 0.16] : [0];
  for (const a of spread) {
    world.shots.push({
      x: s.x, y: s.y - 18, vx: Math.sin(a) * SHIP.shotSpeed, vy: -Math.cos(a) * SHIP.shotSpeed,
      r: 4, life: 1.2,
    });
  }
  world.events.push('fire');
}

function blastPulse(world) {
  const s = world.ship;
  if (s.blasts <= 0 || s.blastIn > 0) return;
  s.blasts -= 1;
  s.blastIn = SHIP.blastWait;
  world.sparks.push({ x: s.x, y: s.y, vx: 0, vy: 0, age: 0, span: 0.5, size: SHIP.blastReach, color: '#39ff9d', ring: true });
  world.shake = Math.max(world.shake, 6);
  world.events.push('blast');
  for (const foe of [...world.foes]) {
    if (overlap(foe.x, foe.y, foe.r, s.x, s.y, SHIP.blastReach)) hurtFoe(world, foe, 2, true);
  }
  world.foeShots = world.foeShots.filter((b) => !overlap(b.x, b.y, 0, s.x, s.y, SHIP.blastReach));
}

function hurtFoe(world, foe, dmg, byBlast) {
  foe.hp -= dmg;
  foe.flash = 0.08;
  if (foe.hp > 0) {
    world.events.push('nick');
    return;
  }
  const at = world.foes.indexOf(foe);
  if (at !== -1) world.foes.splice(at, 1);
  const def = FOE_TABLE[foe.kind];
  world.score += def.points * world.combo.mult;
  world.kills += 1;
  world.killsForBlast += 1;
  if (world.killsForBlast >= SCORE_TABLE.killsPerBlast && world.ship.blasts < SHIP.blasts) {
    world.ship.blasts += 1;
    world.killsForBlast = 0;
  }
  world.combo.mult = Math.min(SCORE_TABLE.comboCap, world.combo.mult + 1);
  world.combo.left = SCORE_TABLE.comboWindow;
  burst(world, foe.x, foe.y, def.hue, foe.kind === 'warden' ? 26 : 12, 260);
  world.shake = Math.max(world.shake, foe.kind === 'warden' ? 8 : 3);
  world.events.push('down');
  if (foe.kind === 'warden') {
    dropPickup(world, foe.x, foe.y);
  } else if (world.rng() < 0.12) {
    dropPickup(world, foe.x, foe.y);
  }
  if (byBlast) world.events.push('blastKill');
}

function hurtShip(world) {
  const s = world.ship;
  if (s.safeFor > 0 || world.screen !== 'play') return;
  if (s.guard) {
    s.guard = false;
    s.safeFor = 1.2;
    burst(world, s.x, s.y, '#4cc9f0', 14, 220);
    world.events.push('guardPop');
    return;
  }
  world.lives -= 1;
  world.combo.mult = 1;
  world.combo.left = 0;
  s.safeFor = SHIP.safeFor;
  burst(world, s.x, s.y, '#39ff9d', 30, 320);
  world.shake = 12;
  world.events.push('hurt');
  if (world.lives <= 0) {
    world.screen = 'over';
    world.events.push('done');
    if (world.score > world.best) world.best = world.score;
  }
}

// One foe's movement and shooting for this step. Each kind flies its own
// pattern: drones drift down on a slow sine, weavers sweep wide on two
// sines at once, gunners park and track the ship, wardens hover high and
// fan three shots at a time.
function moveFoe(world, foe, dt) {
  foe.age += dt;
  foe.flash = Math.max(0, foe.flash - dt);
  switch (foe.kind) {
    case 'drone':
      foe.y += foe.pace * dt;
      foe.x = foe.home + 24 * Math.sin(2.4 * foe.age);
      break;
    case 'weaver':
      foe.y += foe.pace * 0.85 * dt;
      foe.x = foe.home + 90 * Math.sin(3.1 * foe.age) + 30 * Math.cos(1.3 * foe.age);
      break;
    case 'gunner': {
      if (foe.y < 110) {
        foe.y += foe.pace * dt;
      } else {
        foe.y += 12 * Math.sin(0.8 * foe.age) * dt;
        foe.x += 40 * Math.sin(0.7 * foe.age) * dt;
      }
      foe.cool -= dt;
      if (foe.cool <= 0 && foe.y > 0 && foe.y < ARENA.h * 0.6) {
        foe.cool = between(world.rng, 1.9, 2.7);
        aimedShot(world, foe, 0);
        world.events.push('foeFire');
      }
      break;
    }
    case 'warden': {
      if (foe.y < 90) {
        foe.y += foe.pace * dt;
      } else {
        foe.y += 8 * Math.sin(foe.age) * dt;
        foe.x += 55 * Math.sin(0.5 * foe.age) * dt;
      }
      foe.cool -= dt;
      if (foe.cool <= 0 && foe.y > 0) {
        foe.cool = between(world.rng, 2.4, 3.2);
        for (const a of [-0.35, 0, 0.35]) aimedShot(world, foe, a);
        world.events.push('foeFire');
      }
      break;
    }
    default:
      break;
  }
  foe.x = limit(foe.x, foe.r, ARENA.w - foe.r);
}

// One aimed foe shot, fired from `foe` toward the ship, fanned by `a`.
function aimedShot(world, foe, a) {
  const s = world.ship;
  const dx = s.x - foe.x;
  const dy = s.y - foe.y;
  const base = Math.atan2(dy, dx) + a;
  world.foeShots.push({ x: foe.x, y: foe.y + foe.r, vx: 240 * Math.cos(base), vy: 240 * Math.sin(base), r: 5, life: 5 });
}

function moveSparks(world, dt) {
  for (const pt of world.sparks) {
    pt.age += dt;
    if (pt.ring) continue;
    pt.x += pt.vx * dt;
    pt.y += pt.vy * dt;
    const fade = Math.exp(-2 * dt);
    pt.vx *= fade;
    pt.vy *= fade;
  }
  world.sparks = world.sparks.filter((pt) => pt.age < pt.span);
}

// Thrust with inertia and drag: the ship keeps its velocity and the
// player steers it, the way an arena shooter should feel.
function steerShip(world, pad, dt) {
  const s = world.ship;
  const ax = (pad.goRight ? 1 : 0) - (pad.goLeft ? 1 : 0);
  const ay = (pad.goDown ? 1 : 0) - (pad.goUp ? 1 : 0);
  s.vx += ax * SHIP.thrust * dt;
  s.vy += ay * SHIP.thrust * dt;
  const drag = Math.exp(-SHIP.drag * dt);
  s.vx *= drag;
  s.vy *= drag;
  const spd = Math.hypot(s.vx, s.vy);
  if (spd > SHIP.top) {
    s.vx *= SHIP.top / spd;
    s.vy *= SHIP.top / spd;
  }
  s.x = limit(s.x + s.vx * dt, SHIP.size, ARENA.w - SHIP.size);
  s.y = limit(s.y + s.vy * dt, ARENA.h * 0.45, ARENA.h - SHIP.size - 8);
  s.shotIn = Math.max(0, s.shotIn - dt);
  s.safeFor = Math.max(0, s.safeFor - dt);
  s.blastIn = Math.max(0, s.blastIn - dt);
  s.wideFor = Math.max(0, s.wideFor - dt);
  s.fastFor = Math.max(0, s.fastFor - dt);
  if (pad.firing) shootShip(world);
  if (pad.blasting) blastPulse(world);
  // Thrust trail while moving fast.
  if (Math.abs(s.vx) + Math.abs(s.vy) > 60) {
    world.sparks.push({
      x: s.x - s.vx * 0.03, y: s.y + 16, vx: -s.vx * 0.1, vy: 60,
      age: 0, span: 0.3, size: 2.5, color: '#39ff9d', ring: false,
    });
  }
}

function spawnTick(world, dt) {
  if (world.phase !== 'spawning') return;
  world.spawnIn -= dt;
  if (world.spawnIn > 0) return;
  const next = world.queue.shift();
  if (next) {
    launchFoe(world, next.kind, next.pace);
    world.spawnIn = Math.max(0.35, 1.05 - world.wave * 0.06);
  } else {
    world.phase = 'fighting';
  }
}

function moveShots(world, dt) {
  for (const b of world.shots) {
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    b.life -= dt;
  }
  world.shots = world.shots.filter((b) => b.life > 0 && b.y > -20 && b.x > -20 && b.x < ARENA.w + 20);
  for (const b of world.foeShots) {
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    b.life -= dt;
  }
  world.foeShots = world.foeShots.filter((b) => b.life > 0 && b.y < ARENA.h + 20 && b.x > -20 && b.x < ARENA.w + 20);
}

function collideShots(world) {
  const s = world.ship;
  // Ship shots vs foes.
  for (const b of [...world.shots]) {
    for (const foe of [...world.foes]) {
      if (overlap(b.x, b.y, b.r, foe.x, foe.y, foe.r)) {
        world.shots.splice(world.shots.indexOf(b), 1);
        hurtFoe(world, foe, 1, false);
        break;
      }
    }
  }
  // Foe shots vs the ship.
  for (const b of [...world.foeShots]) {
    if (overlap(b.x, b.y, b.r, s.x, s.y, SHIP.size - 3)) {
      world.foeShots.splice(world.foeShots.indexOf(b), 1);
      hurtShip(world);
      break;
    }
  }
  // Foes vs the ship (ramming): both take the hit.
  for (const foe of [...world.foes]) {
    if (overlap(foe.x, foe.y, foe.r, s.x, s.y, SHIP.size - 4)) {
      hurtFoe(world, foe, 99, false);
      hurtShip(world);
      break;
    }
  }
}

function collectPickups(world, dt) {
  const s = world.ship;
  for (const u of world.pickups) {
    u.age += dt;
    u.y += u.vy * dt;
    u.x += 18 * Math.sin(3 * u.age) * dt;
  }
  world.pickups = world.pickups.filter((u) => u.y < ARENA.h + 20);
  for (const u of [...world.pickups]) {
    if (overlap(u.x, u.y, 18, s.x, s.y, SHIP.size)) {
      world.pickups.splice(world.pickups.indexOf(u), 1);
      takePickup(world, u.kind);
    }
  }
}

function checkClear(world, dt) {
  // Wave cleared: bonus, a blast recharge, a notice, then a breather.
  if (world.phase === 'fighting' && world.foes.length === 0 && world.queue.length === 0) {
    const bonus = SCORE_TABLE.clear * world.wave;
    world.score += bonus;
    if (world.ship.blasts < SHIP.blasts) world.ship.blasts += 1;
    world.notice = { head: `WAVE ${world.wave} CLEAR`, tail: `bonus +${bonus}`, age: 0, span: 2.2 };
    world.events.push('clear');
    world.phase = 'breather';
    world.restIn = 2.4;
  }
  if (world.phase === 'breather') {
    world.restIn -= dt;
    if (world.restIn <= 0) beginWave(world, world.wave + 1);
  }
}

export function step(world, pad, dt) {
  world.time += dt;
  world.events = [];
  // The starfield always drifts, even on the title screen.
  for (const s of world.stars) {
    s.y += s.z * 26 * dt;
    if (s.y > ARENA.h) {
      s.y = -2;
      s.x = world.rng() * ARENA.w;
    }
  }
  if (world.notice) {
    world.notice.age += dt;
    if (world.notice.age > world.notice.span) world.notice = null;
  }
  world.shake = Math.max(0, world.shake - dt * 26);
  if (world.screen !== 'play') {
    moveSparks(world, dt);
    return 0;
  }

  steerShip(world, pad, dt);

  // Combo decay: a quiet window and the multiplier drops back to x1.
  if (world.combo.left > 0) {
    world.combo.left -= dt;
    if (world.combo.left <= 0) world.combo.mult = 1;
  }

  spawnTick(world, dt);
  for (const foe of [...world.foes]) moveFoe(world, foe, dt);
  world.foes = world.foes.filter((foe) => foe.y < ARENA.h + 60);
  moveShots(world, dt);
  collideShots(world);
  collectPickups(world, dt);
  moveSparks(world, dt);
  checkClear(world, dt);

  let flags = 0;
  if (world.events.includes('done')) flags |= FLAGS.OVER;
  if (world.events.includes('clear')) flags |= FLAGS.CLEAR;
  if (world.events.includes('hurt')) flags |= FLAGS.HURT;
  if (world.events.includes('down')) flags |= FLAGS.DOWN;
  return flags;
}
