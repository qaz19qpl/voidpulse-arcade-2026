// Small shared helpers. The generator is sfc32: four 32-bit words of state,
// good enough for starfields and spawn rolls, and a fixed seed replays the
// same game — a staged screenshot scene and a fresh run can share one.
// `overlap` answers the only geometry question the simulation asks.
export function sfc32(seed) {
  let a = seed >>> 0;
  let b = (seed ^ 0x9e3779b9) >>> 0;
  let c = (seed ^ 0x85ebca6b) >>> 0;
  let d = (seed ^ 0xc2b2ae35) >>> 0;
  return function next() {
    a |= 0; b |= 0; c |= 0; d |= 0;
    const t = (((a + b) | 0) + d) | 0;
    d = (d + 1) | 0;
    a = b ^ (b >>> 9);
    b = (c + ((c << 3) | 0)) | 0;
    c = (c << 21) | (c >>> 11);
    c = (c + t) | 0;
    return ((t >>> 0) / 4294967296);
  };
}

export function between(rng, low, high) {
  return low + (high - low) * rng();
}

export function choose(rng, list) {
  return list[(rng() * list.length) | 0];
}

export function limit(v, low, high) {
  return Math.max(low, Math.min(high, v));
}

export function overlap(ax, ay, ar, bx, by, br) {
  const dx = ax - bx;
  const dy = ay - by;
  const reach = ar + br;
  return dx * dx + dy * dy < reach * reach;
}
