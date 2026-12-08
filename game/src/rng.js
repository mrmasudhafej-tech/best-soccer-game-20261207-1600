// Seeded random numbers, so a staged screenshot scene always renders the same frame.
export function mulberry32(seed) {
  let state = seed >>> 0;
  return function nextRandom() {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

/** A small helper: pick a value in [min, max) from a seeded generator. */
export function randomRange(random, min, max) {
  return min + random() * (max - min);
}
