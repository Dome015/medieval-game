// ------------------------------------------------------------------
// Shared helpers: a seeded RNG (so the world is the same on every
// load) and small math utilities.
// ------------------------------------------------------------------
(function () {
  "use strict";

  // Deterministic RNG. The global stream keeps the world stable;
  // Game.withSeed runs a callback on a private stream so each placed
  // object (and each texture) is deterministic from its own seed,
  // independent of load order — essential for the editor.
  Game.makeRng = function (initialSeed) {
    let seed = initialSeed | 0;
    return function () {
      seed |= 0;
      seed = (seed + 0x6d2b79f5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };
  Game.rng = Game.makeRng(1337);
  Game.withSeed = function (seed, fn) {
    const previous = Game.rng;
    Game.rng = Game.makeRng(seed);
    try { return fn(); } finally { Game.rng = previous; }
  };
  Game.hashSeed = function (text) {
    let h = 2166136261;
    for (let i = 0; i < text.length; i++) {
      h ^= text.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h | 0;
  };
  Game.rand = function (min, max) {
    return min + Game.rng() * (max - min);
  };
  Game.pick = function (arr) {
    return arr[Math.floor(Game.rng() * arr.length)];
  };

  Game.clamp = function (v, min, max) {
    return Math.max(min, Math.min(max, v));
  };
  Game.lerp = function (a, b, t) {
    return a + (b - a) * t;
  };
  Game.smoothstep = function (edge0, edge1, x) {
    const t = Game.clamp((x - edge0) / (edge1 - edge0), 0, 1);
    return t * t * (3 - 2 * t);
  };
})();
