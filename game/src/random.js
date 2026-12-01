// Small shared helpers: a seeded generator (mulberry32) so a staged
// screenshot scene and a fresh run can share one seed, plus the arithmetic
// the simulation reaches for every frame.
export function seededRandom(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function between(rng, low, high) {
  return low + rng() * (high - low);
}

export function choose(rng, list) {
  return list[Math.floor(rng() * list.length)];
}

export function limit(v, low, high) {
  return v < low ? low : v > high ? high : v;
}

export function distSq(ax, ay, bx, by) {
  const dx = ax - bx;
  const dy = ay - by;
  return dx * dx + dy * dy;
}
