// VOIDPULSE tuning table — one place for every number the simulation and
// the renderer agree on: the arena, the interceptor, the four foes, the
// pickups, the wave ramp and the scoring rules. Change a number here and
// the whole game follows it.
export const ARENA = { width: 960, height: 540 };

export const SHIP = {
  radius: 14,
  thrust: 2600,
  topSpeed: 340,
  drag: 3.2,
  shotGap: 0.16,
  fastGap: 0.085,
  shotSpeed: 620,
  safeSeconds: 2.0,
  blastMax: 3,
  blastRadius: 170,
  blastGap: 0.9,
};

export const FOES = {
  drone: { radius: 15, hp: 1, speed: 95, score: 100, color: '#ff4d6d', glow: '#ff4d6d' },
  weaver: { radius: 13, hp: 1, speed: 165, score: 150, color: '#ffb020', glow: '#ffb020' },
  gunner: { radius: 17, hp: 2, speed: 70, score: 250, color: '#c77dff', glow: '#c77dff' },
  warden: { radius: 26, hp: 5, speed: 48, score: 600, color: '#4cc9f0', glow: '#4cc9f0' },
};

export const PICKUPS = {
  spread: { color: '#39ff9d', label: 'SPREAD' },
  rapid: { color: '#ffe14d', label: 'RAPID' },
  shield: { color: '#4cc9f0', label: 'SHIELD' },
  life: { color: '#ff5da2', label: '1UP' },
};

export const WAVE_RULES = {
  firstCount: 6,
  extraPerWave: 3,
  speedStep: 0.07,
  speedCap: 0.9,
  wardenEvery: 3,
};

export const SCORING = {
  clearBonus: 500,
  comboStep: 8,
  comboCap: 8,
};

export const PALETTE = {
  bg: '#05060f',
  bg2: '#0b1030',
  grid: 'rgba(76, 201, 240, 0.07)',
  hud: '#e8f6ff',
  dim: '#8fa8c8',
  accent: '#39ff9d',
  warn: '#ff4d6d',
};

export const BEST_KEY = 'voidpulse.best.v2';
