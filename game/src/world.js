// VOIDPULSE world: the whole simulation as one pure step function. The
// same code runs live play and the screenshot staging, so a screenshot is
// always a real game, never a drawing made for the camera.
//
// The loop: title -> play (foes arrive in waves, the wave clears, the next
// one comes faster) -> game over. Kills raise a combo that falls back to
// x1 after three quiet seconds; every twelfth kill and every cleared wave
// recharges one pulse blast. The pulse wipes enemy bullets and hurts
// everything nearby. Foes drop pickups: spread shot, rapid fire, shield,
// 1UP.
import { ARENA, SHIP, FOES, PICKUPS, WAVE_RULES, SCORING } from './config.js';
import { limit, distSq, seededRandom, choose, between } from './random.js';

export const STEP = 1 / 60;
export const FLAGS = { OVER: 1, CLEAR: 2, HURT: 4, DOWN: 8 };

export function makeWorld(seed) {
  const rng = seededRandom(seed);
  const stars = [];
  for (let i = 0; i < 110; i += 1) {
    stars.push({
      x: rng() * ARENA.width,
      y: rng() * ARENA.height,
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
    combo: 1,
    comboLeft: 0,
    lives: 3,
    wave: 1,
    kills: 0,
    killsForBlast: 0,
    queue: [],
    spawnIn: 0,
    phase: 'idle', // idle | spawning | fighting | breather
    restIn: 0,
    flag: null, // { text, sub, t, dur }
    shake: 0,
    ship: {
      x: ARENA.width / 2, y: ARENA.height - 70,
      vx: 0, vy: 0, shotIn: 0, safeFor: 0,
      guard: false, wideFor: 0, fastFor: 0,
      blasts: SHIP.blastMax, blastIn: 0,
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

function beginWave(world, n) {
  world.wave = n;
  const speedMul = 1 + Math.min(WAVE_RULES.speedCap, (n - 1) * WAVE_RULES.speedStep);
  const count = WAVE_RULES.firstCount + WAVE_RULES.extraPerWave * (n - 1);
  const kinds = [];
  for (let i = 0; i < count; i += 1) {
    let kind = 'drone';
    const r = world.rng();
    if (n >= 3 && r < 0.18) kind = 'gunner';
    else if (n >= 2 && r < 0.45) kind = 'weaver';
    kinds.push(kind);
  }
  if (n % WAVE_RULES.wardenEvery === 0) kinds.splice(Math.floor(kinds.length / 2), 0, 'warden');
  // Shuffle so the mix is never grouped by kind.
  for (let i = kinds.length - 1; i > 0; i -= 1) {
    const j = Math.floor(world.rng() * (i + 1));
    [kinds[i], kinds[j]] = [kinds[j], kinds[i]];
  }
  world.queue = kinds.map((kind) => ({ kind, speedMul }));
  world.spawnIn = 0.4;
  world.phase = 'spawning';
  world.flag = { text: `WAVE ${n}`, sub: n === 1 ? 'clear the void — good hunting' : `${count} hostiles inbound`, t: 0, dur: 2.0 };
}

function launchFoe(world, kind, speedMul) {
  const def = FOES[kind];
  const x = between(world.rng, 40, ARENA.width - 40);
  world.foes.push({
    kind, x, y: -30, r: def.radius, hp: def.hp,
    speed: def.speed * speedMul * between(world.rng, 0.9, 1.15),
    age: between(world.rng, 0, 6.28),
    homeX: x, shotIn: between(world.rng, 1.4, 2.6),
    hitFlash: 0, score: def.score,
  });
}

function burst(world, x, y, color, n, speed) {
  for (let i = 0; i < n; i += 1) {
    const a = world.rng() * Math.PI * 2;
    const s = between(world.rng, 40, speed);
    world.sparks.push({
      x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s,
      life: between(world.rng, 0.3, 0.8), maxLife: 0.8,
      size: between(world.rng, 1.5, 3.5), color, kind: 'spark',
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
  world.pickups.push({ kind, x, y, vy: 55, t: 0 });
}

function takePickup(world, kind) {
  const s = world.ship;
  if (kind === 'spread') s.wideFor = 12;
  else if (kind === 'rapid') s.fastFor = 10;
  else if (kind === 'shield') s.guard = true;
  else if (kind === 'life') world.lives = Math.min(5, world.lives + 1);
  world.events.push('grab');
}

function shootShip(world) {
  const s = world.ship;
  const gap = s.fastFor > 0 ? SHIP.fastGap : SHIP.shotGap;
  if (s.shotIn > 0) return;
  s.shotIn = gap;
  const angles = s.wideFor > 0 ? [-0.16, 0, 0.16] : [0];
  for (const a of angles) {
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
  s.blastIn = SHIP.blastGap;
  world.sparks.push({ x: s.x, y: s.y, vx: 0, vy: 0, life: 0.5, maxLife: 0.5, size: SHIP.blastRadius, color: '#39ff9d', kind: 'ring' });
  world.shake = Math.max(world.shake, 6);
  world.events.push('blast');
  for (const foe of [...world.foes]) {
    if (distSq(foe.x, foe.y, s.x, s.y) < (SHIP.blastRadius + foe.r) ** 2) hurtFoe(world, foe, 2, true);
  }
  world.foeShots = world.foeShots.filter((b) => distSq(b.x, b.y, s.x, s.y) >= SHIP.blastRadius ** 2);
}

function hurtFoe(world, foe, dmg, byBlast) {
  foe.hp -= dmg;
  foe.hitFlash = 0.08;
  if (foe.hp > 0) {
    world.events.push('nick');
    return;
  }
  const idx = world.foes.indexOf(foe);
  if (idx !== -1) world.foes.splice(idx, 1);
  const def = FOES[foe.kind];
  world.score += def.score * world.combo;
  world.kills += 1;
  world.killsForBlast += 1;
  if (world.killsForBlast >= 12 && world.ship.blasts < SHIP.blastMax) {
    world.ship.blasts += 1;
    world.killsForBlast = 0;
  }
  world.combo = Math.min(SCORING.comboCap, world.combo + 1);
  world.comboLeft = 3;
  burst(world, foe.x, foe.y, def.color, foe.kind === 'warden' ? 26 : 12, 260);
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
  world.combo = 1;
  world.comboLeft = 0;
  s.safeFor = SHIP.safeSeconds;
  burst(world, s.x, s.y, '#39ff9d', 30, 320);
  world.shake = 12;
  world.events.push('hurt');
  if (world.lives <= 0) {
    world.screen = 'over';
    world.events.push('done');
    if (world.score > world.best) world.best = world.score;
  }
}

// One foe's movement and shooting for this step. Each kind has its own
// pattern: drones drift down in a sine, weavers sweep wide, gunners park
// and aim, wardens hover high and fire three-way spreads.
function moveFoe(world, foe, dt) {
  foe.age += dt;
  foe.hitFlash = Math.max(0, foe.hitFlash - dt);
  if (foe.kind === 'drone') {
    foe.y += foe.speed * dt;
    foe.x = foe.homeX + Math.sin(foe.age * 2.2) * 26;
  } else if (foe.kind === 'weaver') {
    foe.y += foe.speed * 0.85 * dt;
    foe.x = foe.homeX + Math.sin(foe.age * 3.4) * 110;
  } else if (foe.kind === 'gunner') {
    if (foe.y < 110) foe.y += foe.speed * dt;
    else { foe.y += Math.sin(foe.age * 0.8) * 12 * dt; foe.x += Math.cos(foe.age * 0.7) * 55 * dt; }
    foe.shotIn -= dt;
    if (foe.shotIn <= 0 && foe.y > 0 && foe.y < ARENA.height * 0.6) {
      foe.shotIn = between(world.rng, 1.9, 2.7);
      aimedShot(world, foe, 0);
      world.events.push('foeFire');
    }
  } else if (foe.kind === 'warden') {
    if (foe.y < 90) foe.y += foe.speed * dt;
    else { foe.y += Math.sin(foe.age) * 8 * dt; foe.x += Math.cos(foe.age * 0.5) * 70 * dt; }
    foe.shotIn -= dt;
    if (foe.shotIn <= 0 && foe.y > 0) {
      foe.shotIn = between(world.rng, 2.4, 3.2);
      for (const a of [-0.35, 0, 0.35]) aimedShot(world, foe, a);
      world.events.push('foeFire');
    }
  }
  foe.x = limit(foe.x, foe.r, ARENA.width - foe.r);
}

// One aimed foe bullet, fired from `foe` toward the ship, spread by `a`.
function aimedShot(world, foe, a) {
  const s = world.ship;
  const dx = s.x - foe.x, dy = s.y - foe.y;
  const base = Math.atan2(dy, dx) + a;
  world.foeShots.push({ x: foe.x, y: foe.y + foe.r, vx: Math.cos(base) * 240, vy: Math.sin(base) * 240, r: 5, life: 5 });
}

function moveSparks(world, dt) {
  for (const pt of world.sparks) {
    pt.life -= dt;
    if (pt.kind === 'ring') continue;
    pt.x += pt.vx * dt;
    pt.y += pt.vy * dt;
    pt.vx *= Math.exp(-2 * dt);
    pt.vy *= Math.exp(-2 * dt);
  }
  world.sparks = world.sparks.filter((pt) => pt.life > 0);
}

export function step(world, pad, dt) {
  world.time += dt;
  world.events = [];
  // The starfield always drifts, even on the title screen.
  for (const s of world.stars) {
    s.y += s.z * 26 * dt;
    if (s.y > ARENA.height) { s.y = -2; s.x = world.rng() * ARENA.width; }
  }
  if (world.flag) {
    world.flag.t += dt;
    if (world.flag.t > world.flag.dur) world.flag = null;
  }
  world.shake = Math.max(0, world.shake - dt * 26);
  if (world.screen !== 'play') {
    moveSparks(world, dt);
    return 0;
  }

  const s = world.ship;
  // Thrust with inertia and drag: the ship keeps its velocity and the
  // player steers it, the way an arena shooter should feel.
  const ax = (pad.east ? 1 : 0) - (pad.west ? 1 : 0);
  const ay = (pad.south ? 1 : 0) - (pad.north ? 1 : 0);
  s.vx += ax * SHIP.thrust * dt;
  s.vy += ay * SHIP.thrust * dt;
  const drag = Math.exp(-SHIP.drag * dt);
  s.vx *= drag;
  s.vy *= drag;
  const spd = Math.hypot(s.vx, s.vy);
  if (spd > SHIP.topSpeed) { s.vx *= SHIP.topSpeed / spd; s.vy *= SHIP.topSpeed / spd; }
  s.x = limit(s.x + s.vx * dt, SHIP.radius, ARENA.width - SHIP.radius);
  s.y = limit(s.y + s.vy * dt, ARENA.height * 0.45, ARENA.height - SHIP.radius - 8);
  s.shotIn = Math.max(0, s.shotIn - dt);
  s.safeFor = Math.max(0, s.safeFor - dt);
  s.blastIn = Math.max(0, s.blastIn - dt);
  s.wideFor = Math.max(0, s.wideFor - dt);
  s.fastFor = Math.max(0, s.fastFor - dt);
  if (pad.shoot) shootShip(world);
  if (pad.blast) blastPulse(world);
  // Thrust trail while moving fast.
  if (Math.abs(s.vx) + Math.abs(s.vy) > 60) {
    world.sparks.push({
      x: s.x - s.vx * 0.03, y: s.y + 16, vx: -s.vx * 0.1, vy: 60,
      life: 0.3, maxLife: 0.3, size: 2.5, color: '#39ff9d', kind: 'spark',
    });
  }

  // Combo decay: three quiet seconds and the multiplier drops back to x1.
  if (world.comboLeft > 0) {
    world.comboLeft -= dt;
    if (world.comboLeft <= 0) world.combo = 1;
  }

  // Spawning, one foe at a time from the wave's queue.
  if (world.phase === 'spawning') {
    world.spawnIn -= dt;
    if (world.spawnIn <= 0) {
      const next = world.queue.shift();
      if (next) {
        launchFoe(world, next.kind, next.speedMul);
        world.spawnIn = Math.max(0.35, 1.05 - world.wave * 0.06);
      } else {
        world.phase = 'fighting';
      }
    }
  }

  // Foes move and shoot; stragglers that drift off the bottom are gone.
  for (const foe of [...world.foes]) moveFoe(world, foe, dt);
  world.foes = world.foes.filter((foe) => foe.y < ARENA.height + 60);

  // Shots move; the dead ones leave.
  for (const b of world.shots) {
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    b.life -= dt;
  }
  world.shots = world.shots.filter((b) => b.life > 0 && b.y > -20 && b.x > -20 && b.x < ARENA.width + 20);
  for (const b of world.foeShots) {
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    b.life -= dt;
  }
  world.foeShots = world.foeShots.filter((b) => b.life > 0 && b.y < ARENA.height + 20 && b.x > -20 && b.x < ARENA.width + 20);

  // Ship shots vs foes.
  for (const b of [...world.shots]) {
    for (const foe of [...world.foes]) {
      if (distSq(b.x, b.y, foe.x, foe.y) < (b.r + foe.r) ** 2) {
        world.shots.splice(world.shots.indexOf(b), 1);
        hurtFoe(world, foe, 1, false);
        break;
      }
    }
  }

  // Foe shots vs the ship.
  for (const b of [...world.foeShots]) {
    if (distSq(b.x, b.y, s.x, s.y) < (b.r + SHIP.radius - 3) ** 2) {
      world.foeShots.splice(world.foeShots.indexOf(b), 1);
      hurtShip(world);
      break;
    }
  }

  // Foes vs the ship (ramming): both take the hit.
  for (const foe of [...world.foes]) {
    if (distSq(foe.x, foe.y, s.x, s.y) < (foe.r + SHIP.radius - 4) ** 2) {
      hurtFoe(world, foe, 99, false);
      hurtShip(world);
      break;
    }
  }

  // Pickups drift down and bob; touching one applies it.
  for (const u of world.pickups) {
    u.t += dt;
    u.y += u.vy * dt;
    u.x += Math.sin(u.t * 3) * 18 * dt;
  }
  world.pickups = world.pickups.filter((u) => u.y < ARENA.height + 20);
  for (const u of [...world.pickups]) {
    if (distSq(u.x, u.y, s.x, s.y) < (18 + SHIP.radius) ** 2) {
      world.pickups.splice(world.pickups.indexOf(u), 1);
      takePickup(world, u.kind);
    }
  }

  moveSparks(world, dt);

  // Wave cleared: bonus, a blast recharge, a banner, then a breather.
  if (world.phase === 'fighting' && world.foes.length === 0 && world.queue.length === 0) {
    const bonus = SCORING.clearBonus * world.wave;
    world.score += bonus;
    if (world.ship.blasts < SHIP.blastMax) world.ship.blasts += 1;
    world.flag = { text: `WAVE ${world.wave} CLEAR`, sub: `bonus +${bonus}`, t: 0, dur: 2.2 };
    world.events.push('clear');
    world.phase = 'breather';
    world.restIn = 2.4;
  }
  if (world.phase === 'breather') {
    world.restIn -= dt;
    if (world.restIn <= 0) beginWave(world, world.wave + 1);
  }

  let flags = 0;
  if (world.events.includes('done')) flags |= FLAGS.OVER;
  if (world.events.includes('clear')) flags |= FLAGS.CLEAR;
  if (world.events.includes('hurt')) flags |= FLAGS.HURT;
  if (world.events.includes('down')) flags |= FLAGS.DOWN;
  return flags;
}
