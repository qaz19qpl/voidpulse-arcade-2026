// VOIDPULSE — an original neon arena shooter.
// Tuning table: the logical playfield, the interceptor, the four hostiles,
// the pickups, the wave ramp and the scoring rules. Everything the
// simulation and the renderer agree on lives here, in one place.
export const FIELD = { width: 960, height: 540 };

export const PLAYER = {
  radius: 14,
  accel: 2600,
  maxSpeed: 340,
  drag: 3.2,
  fireCooldown: 0.16,
  rapidCooldown: 0.085,
  bulletSpeed: 620,
  invulnSeconds: 2.0,
  pulseMax: 3,
  pulseRadius: 170,
  pulseCooldown: 0.9,
};

export const ENEMIES = {
  drone: { radius: 15, hp: 1, speed: 95, score: 100, color: '#ff4d6d', glow: '#ff4d6d' },
  weaver: { radius: 13, hp: 1, speed: 165, score: 150, color: '#ffb020', glow: '#ffb020' },
  gunner: { radius: 17, hp: 2, speed: 70, score: 250, color: '#c77dff', glow: '#c77dff' },
  warden: { radius: 26, hp: 5, speed: 48, score: 600, color: '#4cc9f0', glow: '#4cc9f0' },
};

export const POWERUPS = {
  spread: { color: '#39ff9d', label: 'SPREAD' },
  rapid: { color: '#ffe14d', label: 'RAPID' },
  shield: { color: '#4cc9f0', label: 'SHIELD' },
  life: { color: '#ff5da2', label: '1UP' },
};

export const WAVES = {
  baseCount: 6,
  perWave: 3,
  speedBonus: 0.07,
  maxSpeedBonus: 0.9,
  wardenEvery: 3,
};

export const SCORE = {
  waveClearBonus: 500,
  comboStep: 8,
  comboMax: 8,
};

export const COLORS = {
  bg: '#05060f',
  bg2: '#0b1030',
  grid: 'rgba(76, 201, 240, 0.07)',
  hud: '#e8f6ff',
  dim: '#8fa8c8',
  accent: '#39ff9d',
  warn: '#ff4d6d',
};

export const STORAGE_BEST = 'voidpulse.best.v1';
