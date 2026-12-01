// VOIDPULSE world: the whole simulation in one pure step function. The
// same code runs live play and the screenshot staging, so a screenshot is
// always a real game, never a drawing made for the camera.
//
// The loop: title -> play (waves of hostiles spawn, fight, clear, next
// wave) -> game over. Kills raise a combo multiplier that decays after
// three quiet seconds; every twelfth kill and every cleared wave recharges
// one pulse blast. The pulse clears enemy bullets and hurts everything
// nearby. Hostiles drop power-ups: spread shot, rapid fire, shield, 1UP.
import { FIELD, PLAYER, ENEMIES, POWERUPS, WAVES, SCORE } from './config.js';
import { clamp, dist2, mulberry32, pick, range } from './random.js';

export const STEP = 1 / 60;
export const EVENT = { OVER: 1, WAVE_CLEAR: 2, PLAYER_HIT: 4, KILL: 8 };

export function createWorld(seed) {
  const rng = mulberry32(seed);
  const stars = [];
  for (let i = 0; i < 110; i += 1) {
    stars.push({
      x: rng() * FIELD.width,
      y: rng() * FIELD.height,
      z: pick(rng, [0.25, 0.5, 1]),
      size: pick(rng, [1, 1, 2]),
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
    comboTimer: 0,
    lives: 3,
    wave: 1,
    kills: 0,
    killsSincePulse: 0,
    spawnQueue: [],
    spawnTimer: 0,
    waveState: 'idle', // idle | spawning | fighting | breather
    breatherTimer: 0,
    banner: null, // { text, sub, t, dur }
    shake: 0,
    player: {
      x: FIELD.width / 2, y: FIELD.height - 70,
      vx: 0, vy: 0, fireCd: 0, invuln: 0,
      shield: false, spread: 0, rapid: 0,
      pulse: PLAYER.pulseMax, pulseCd: 0,
    },
    enemies: [],
    bullets: [],
    ebullets: [],
    powerups: [],
    particles: [],
    stars,
    events: [],
  };
}

// Start a fresh run, keeping the starfield, the RNG stream and the best
// score — a restart should feel instant, not like a reload.
export function resetRun(world) {
  const keep = { rng: world.rng, stars: world.stars, best: world.best };
  const fresh = createWorld(world.seed);
  Object.assign(world, fresh, keep);
  world.screen = 'play';
  startWave(world, 1);
}

function startWave(world, n) {
  world.wave = n;
  const speedMul = 1 + Math.min(WAVES.maxSpeedBonus, (n - 1) * WAVES.speedBonus);
  const count = WAVES.baseCount + WAVES.perWave * (n - 1);
  const queue = [];
  for (let i = 0; i < count; i += 1) {
    let kind = 'drone';
    const r = world.rng();
    if (n >= 3 && r < 0.18) kind = 'gunner';
    else if (n >= 2 && r < 0.45) kind = 'weaver';
    queue.push(kind);
  }
  if (n % WAVES.wardenEvery === 0) queue.splice(Math.floor(queue.length / 2), 0, 'warden');
  // Shuffle so the mix is never grouped by kind.
  for (let i = queue.length - 1; i > 0; i -= 1) {
    const j = Math.floor(world.rng() * (i + 1));
    [queue[i], queue[j]] = [queue[j], queue[i]];
  }
  world.spawnQueue = queue.map((kind) => ({ kind, speedMul }));
  world.spawnTimer = 0.4;
  world.waveState = 'spawning';
  world.banner = { text: `WAVE ${n}`, sub: n === 1 ? 'clear the void — good hunting' : `${count} hostiles inbound`, t: 0, dur: 2.0 };
}

function spawnEnemy(world, kind, speedMul) {
  const def = ENEMIES[kind];
  const x = range(world.rng, 40, FIELD.width - 40);
  world.enemies.push({
    kind, x, y: -30, r: def.radius, hp: def.hp,
    speed: def.speed * speedMul * range(world.rng, 0.9, 1.15),
    t: range(world.rng, 0, 6.28),
    baseX: x, fireCd: range(world.rng, 1.4, 2.6),
    flash: 0, score: def.score,
  });
}

function explode(world, x, y, color, n, speed) {
  for (let i = 0; i < n; i += 1) {
    const a = world.rng() * Math.PI * 2;
    const s = range(world.rng, 40, speed);
    world.particles.push({
      x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s,
      life: range(world.rng, 0.3, 0.8), maxLife: 0.8,
      size: range(world.rng, 1.5, 3.5), color, kind: 'spark',
    });
  }
}

function dropPowerup(world, x, y, forceKind) {
  let kind = forceKind;
  if (!kind) {
    const roll = world.rng();
    if (roll < 0.3) kind = 'spread';
    else if (roll < 0.6) kind = 'rapid';
    else if (roll < 0.9) kind = 'shield';
    else kind = 'life';
  }
  if (kind === 'life' && world.lives >= 5) kind = 'spread';
  world.powerups.push({ kind, x, y, vy: 55, t: 0 });
}

function applyPowerup(world, kind) {
  const p = world.player;
  if (kind === 'spread') p.spread = 12;
  else if (kind === 'rapid') p.rapid = 10;
  else if (kind === 'shield') p.shield = true;
  else if (kind === 'life') world.lives = Math.min(5, world.lives + 1);
  world.events.push('powerup');
}

function firePlayer(world) {
  const p = world.player;
  const cd = p.rapid > 0 ? PLAYER.rapidCooldown : PLAYER.fireCooldown;
  if (p.fireCd > 0) return;
  p.fireCd = cd;
  const angles = p.spread > 0 ? [-0.16, 0, 0.16] : [0];
  for (const a of angles) {
    world.bullets.push({
      x: p.x, y: p.y - 18, vx: Math.sin(a) * PLAYER.bulletSpeed, vy: -Math.cos(a) * PLAYER.bulletSpeed,
      r: 4, life: 1.2,
    });
  }
  world.events.push('shoot');
}

function firePulse(world) {
  const p = world.player;
  if (p.pulse <= 0 || p.pulseCd > 0) return;
  p.pulse -= 1;
  p.pulseCd = PLAYER.pulseCooldown;
  world.particles.push({ x: p.x, y: p.y, vx: 0, vy: 0, life: 0.5, maxLife: 0.5, size: PLAYER.pulseRadius, color: '#39ff9d', kind: 'ring' });
  world.shake = Math.max(world.shake, 6);
  world.events.push('pulse');
  for (const e of [...world.enemies]) {
    if (dist2(e.x, e.y, p.x, p.y) < (PLAYER.pulseRadius + e.r) ** 2) damageEnemy(world, e, 2, true);
  }
  world.ebullets = world.ebullets.filter((b) => dist2(b.x, b.y, p.x, p.y) >= PLAYER.pulseRadius ** 2);
}

function damageEnemy(world, enemy, dmg, byPulse) {
  enemy.hp -= dmg;
  enemy.flash = 0.08;
  if (enemy.hp > 0) {
    world.events.push('enemyHit');
    return;
  }
  const idx = world.enemies.indexOf(enemy);
  if (idx !== -1) world.enemies.splice(idx, 1);
  const def = ENEMIES[enemy.kind];
  world.score += def.score * world.combo;
  world.kills += 1;
  world.killsSincePulse += 1;
  if (world.killsSincePulse >= 12 && world.player.pulse < PLAYER.pulseMax) {
    world.player.pulse += 1;
    world.killsSincePulse = 0;
  }
  world.combo = Math.min(SCORE.comboMax, world.combo + 1);
  world.comboTimer = 3;
  explode(world, enemy.x, enemy.y, def.color, enemy.kind === 'warden' ? 26 : 12, 260);
  world.shake = Math.max(world.shake, enemy.kind === 'warden' ? 8 : 3);
  world.events.push('kill');
  if (enemy.kind === 'warden') {
    dropPowerup(world, enemy.x, enemy.y);
  } else if (world.rng() < 0.12) {
    dropPowerup(world, enemy.x, enemy.y);
  }
  if (byPulse) world.events.push('pulseKill');
}

function hitPlayer(world) {
  const p = world.player;
  if (p.invuln > 0 || world.screen !== 'play') return;
  if (p.shield) {
    p.shield = false;
    p.invuln = 1.2;
    explode(world, p.x, p.y, '#4cc9f0', 14, 220);
    world.events.push('shieldBreak');
    return;
  }
  world.lives -= 1;
  world.combo = 1;
  world.comboTimer = 0;
  p.invuln = PLAYER.invulnSeconds;
  explode(world, p.x, p.y, '#39ff9d', 30, 320);
  world.shake = 12;
  world.events.push('playerHit');
  if (world.lives <= 0) {
    world.screen = 'over';
    world.events.push('over');
    if (world.score > world.best) world.best = world.score;
  }
}

// One hostile's movement and shooting for this step. Each kind has its
// own pattern: drones drift down in a sine, weavers sweep wide, gunners
// park and aim, wardens hover high and fire three-way spreads.
function updateEnemy(world, e, dt) {
  e.t += dt;
  e.flash = Math.max(0, e.flash - dt);
  if (e.kind === 'drone') {
    e.y += e.speed * dt;
    e.x = e.baseX + Math.sin(e.t * 2.2) * 26;
  } else if (e.kind === 'weaver') {
    e.y += e.speed * 0.85 * dt;
    e.x = e.baseX + Math.sin(e.t * 3.4) * 110;
  } else if (e.kind === 'gunner') {
    if (e.y < 110) e.y += e.speed * dt;
    else { e.y += Math.sin(e.t * 0.8) * 12 * dt; e.x += Math.cos(e.t * 0.7) * 55 * dt; }
    e.fireCd -= dt;
    if (e.fireCd <= 0 && e.y > 0 && e.y < FIELD.height * 0.6) {
      e.fireCd = range(world.rng, 1.9, 2.7);
      aimShot(world, e, 0);
      world.events.push('enemyShoot');
    }
  } else if (e.kind === 'warden') {
    if (e.y < 90) e.y += e.speed * dt;
    else { e.y += Math.sin(e.t) * 8 * dt; e.x += Math.cos(e.t * 0.5) * 70 * dt; }
    e.fireCd -= dt;
    if (e.fireCd <= 0 && e.y > 0) {
      e.fireCd = range(world.rng, 2.4, 3.2);
      for (const a of [-0.35, 0, 0.35]) aimShot(world, e, a);
      world.events.push('enemyShoot');
    }
  }
  e.x = clamp(e.x, e.r, FIELD.width - e.r);
}

// One aimed enemy bullet, fired from `e` toward the player, spread by `a`.
function aimShot(world, e, a) {
  const p = world.player;
  const dx = p.x - e.x, dy = p.y - e.y;
  const base = Math.atan2(dy, dx) + a;
  world.ebullets.push({ x: e.x, y: e.y + e.r, vx: Math.cos(base) * 240, vy: Math.sin(base) * 240, r: 5, life: 5 });
}

function updateParticles(world, dt) {
  for (const pt of world.particles) {
    pt.life -= dt;
    if (pt.kind === 'ring') continue;
    pt.x += pt.vx * dt;
    pt.y += pt.vy * dt;
    pt.vx *= Math.exp(-2 * dt);
    pt.vy *= Math.exp(-2 * dt);
  }
  world.particles = world.particles.filter((pt) => pt.life > 0);
}

export function step(world, input, dt) {
  world.time += dt;
  world.events = [];
  // The starfield always drifts, even on the title screen.
  for (const s of world.stars) {
    s.y += s.z * 26 * dt;
    if (s.y > FIELD.height) { s.y = -2; s.x = world.rng() * FIELD.width; }
  }
  if (world.banner) {
    world.banner.t += dt;
    if (world.banner.t > world.banner.dur) world.banner = null;
  }
  world.shake = Math.max(0, world.shake - dt * 26);
  if (world.screen !== 'play') {
    updateParticles(world, dt);
    return 0;
  }

  const p = world.player;
  // Thrust with inertia and drag: the ship keeps its velocity and the
  // player steers it, the way an arena shooter should feel.
  const ax = (input.right ? 1 : 0) - (input.left ? 1 : 0);
  const ay = (input.down ? 1 : 0) - (input.up ? 1 : 0);
  p.vx += ax * PLAYER.accel * dt;
  p.vy += ay * PLAYER.accel * dt;
  const drag = Math.exp(-PLAYER.drag * dt);
  p.vx *= drag;
  p.vy *= drag;
  const spd = Math.hypot(p.vx, p.vy);
  if (spd > PLAYER.maxSpeed) { p.vx *= PLAYER.maxSpeed / spd; p.vy *= PLAYER.maxSpeed / spd; }
  p.x = clamp(p.x + p.vx * dt, PLAYER.radius, FIELD.width - PLAYER.radius);
  p.y = clamp(p.y + p.vy * dt, FIELD.height * 0.45, FIELD.height - PLAYER.radius - 8);
  p.fireCd = Math.max(0, p.fireCd - dt);
  p.invuln = Math.max(0, p.invuln - dt);
  p.pulseCd = Math.max(0, p.pulseCd - dt);
  p.spread = Math.max(0, p.spread - dt);
  p.rapid = Math.max(0, p.rapid - dt);
  if (input.fire) firePlayer(world);
  if (input.pulse) firePulse(world);
  // Thrust trail while moving fast.
  if (Math.abs(p.vx) + Math.abs(p.vy) > 60) {
    world.particles.push({
      x: p.x - p.vx * 0.03, y: p.y + 16, vx: -p.vx * 0.1, vy: 60,
      life: 0.3, maxLife: 0.3, size: 2.5, color: '#39ff9d', kind: 'spark',
    });
  }

  // Combo decay: three quiet seconds and the multiplier drops back to x1.
  if (world.comboTimer > 0) {
    world.comboTimer -= dt;
    if (world.comboTimer <= 0) world.combo = 1;
  }

  // Spawning, one hostile at a time from the wave's queue.
  if (world.waveState === 'spawning') {
    world.spawnTimer -= dt;
    if (world.spawnTimer <= 0) {
      const next = world.spawnQueue.shift();
      if (next) {
        spawnEnemy(world, next.kind, next.speedMul);
        world.spawnTimer = Math.max(0.35, 1.05 - world.wave * 0.06);
      } else {
        world.waveState = 'fighting';
      }
    }
  }

  // Enemies move and shoot; stragglers that drift off the bottom are gone.
  for (const e of [...world.enemies]) updateEnemy(world, e, dt);
  world.enemies = world.enemies.filter((e) => e.y < FIELD.height + 60);

  // Bullets move; the dead ones leave.
  for (const b of world.bullets) {
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    b.life -= dt;
  }
  world.bullets = world.bullets.filter((b) => b.life > 0 && b.y > -20 && b.x > -20 && b.x < FIELD.width + 20);
  for (const b of world.ebullets) {
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    b.life -= dt;
  }
  world.ebullets = world.ebullets.filter((b) => b.life > 0 && b.y < FIELD.height + 20 && b.x > -20 && b.x < FIELD.width + 20);

  // Player bullets vs enemies.
  for (const b of [...world.bullets]) {
    for (const e of [...world.enemies]) {
      if (dist2(b.x, b.y, e.x, e.y) < (b.r + e.r) ** 2) {
        world.bullets.splice(world.bullets.indexOf(b), 1);
        damageEnemy(world, e, 1, false);
        break;
      }
    }
  }

  // Enemy bullets vs the player.
  for (const b of [...world.ebullets]) {
    if (dist2(b.x, b.y, p.x, p.y) < (b.r + PLAYER.radius - 3) ** 2) {
      world.ebullets.splice(world.ebullets.indexOf(b), 1);
      hitPlayer(world);
      break;
    }
  }

  // Enemies vs the player (ramming): both take the hit.
  for (const e of [...world.enemies]) {
    if (dist2(e.x, e.y, p.x, p.y) < (e.r + PLAYER.radius - 4) ** 2) {
      damageEnemy(world, e, 99, false);
      hitPlayer(world);
      break;
    }
  }

  // Power-ups drift down and bob; touching one applies it.
  for (const u of world.powerups) {
    u.t += dt;
    u.y += u.vy * dt;
    u.x += Math.sin(u.t * 3) * 18 * dt;
  }
  world.powerups = world.powerups.filter((u) => u.y < FIELD.height + 20);
  for (const u of [...world.powerups]) {
    if (dist2(u.x, u.y, p.x, p.y) < (18 + PLAYER.radius) ** 2) {
      world.powerups.splice(world.powerups.indexOf(u), 1);
      applyPowerup(world, u.kind);
    }
  }

  updateParticles(world, dt);

  // Wave cleared: bonus, a pulse recharge, a banner, then a breather.
  if (world.waveState === 'fighting' && world.enemies.length === 0 && world.spawnQueue.length === 0) {
    const bonus = SCORE.waveClearBonus * world.wave;
    world.score += bonus;
    if (world.player.pulse < PLAYER.pulseMax) world.player.pulse += 1;
    world.banner = { text: `WAVE ${world.wave} CLEAR`, sub: `bonus +${bonus}`, t: 0, dur: 2.2 };
    world.events.push('waveClear');
    world.waveState = 'breather';
    world.breatherTimer = 2.4;
  }
  if (world.waveState === 'breather') {
    world.breatherTimer -= dt;
    if (world.breatherTimer <= 0) startWave(world, world.wave + 1);
  }

  let flags = 0;
  if (world.events.includes('over')) flags |= EVENT.OVER;
  if (world.events.includes('waveClear')) flags |= EVENT.WAVE_CLEAR;
  if (world.events.includes('playerHit')) flags |= EVENT.PLAYER_HIT;
  if (world.events.includes('kill')) flags |= EVENT.KILL;
  return flags;
}
