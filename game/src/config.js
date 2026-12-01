// VOIDPULSE tuning table, second cut. Every number the simulation and
// the renderer agree on lives here: the arena, the interceptor, the four
// foes, the pickups, the wave ramp and the scoring rules. Foes and pickups
// are tables keyed by kind, so adding a kind is one entry, not a rewrite.
export const ARENA = { w: 960, h: 540 };

export const SHIP = {
  size: 14,
  thrust: 2500,
  top: 350,
  drag: 3.0,
  gap: 0.15,
  quickGap: 0.08,
  shotSpeed: 640,
  safeFor: 2.0,
  blasts: 3,
  blastReach: 150,
  blastWait: 0.9,
};

export const FOE_TABLE = {
  drone: { size: 15, hp: 1, pace: 100, points: 100, hue: '#ff4d6d' },
  weaver: { size: 13, hp: 1, pace: 175, points: 150, hue: '#ffb020' },
  gunner: { size: 17, hp: 2, pace: 75, points: 250, hue: '#c77dff' },
  warden: { size: 26, hp: 4, pace: 52, points: 500, hue: '#4cc9f0' },
};

export const PICKUP_TABLE = {
  spread: { hue: '#39ff9d', tag: 'SPREAD' },
  rapid: { hue: '#ffe14d', tag: 'RAPID' },
  shield: { hue: '#4cc9f0', tag: 'SHIELD' },
  life: { hue: '#ff5da2', tag: '1UP' },
};

export const WAVE_TABLE = {
  first: 6,
  extra: 3,
  paceStep: 0.08,
  paceCap: 1.0,
  wardenEach: 3,
};

export const SCORE_TABLE = {
  clear: 500,
  comboWindow: 2.5,
  comboCap: 6,
  killsPerBlast: 12,
};

export const PALETTE = {
  deep: '#05060f',
  upper: '#0b1030',
  lines: 'rgba(76, 201, 240, 0.08)',
  bright: '#e8f6ff',
  faint: '#8fa8c8',
  mint: '#39ff9d',
  alarm: '#ff4d6d',
};

export const BEST_KEY = 'voidpulse.best.v3';
