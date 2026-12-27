// Seeded random number generator (mulberry32), so the same seed always gives the same dungeon.
"use strict";

function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// random integer in [0, n)
function randInt(rng, n) {
  return Math.floor(rng() * n);
}