// ------------------------------------------------------------------
// Shared helpers: palette, a seeded RNG (so the world is the same on
// every load), small math utilities, and the PS1 material factory.
// ------------------------------------------------------------------
(function () {
  "use strict";

  // Palette from the design guide.
  Game.PALETTE = {
    forest: 0x35483d,
    coldTeal: 0x697d78,
    earth: 0x82745d,
    oldWood: 0xa18a69,
    fadedBlue: 0x758a9a,
    ochre: 0xb49a72,
    stone: 0x77716c,
    linen: 0xc0b9a5,
  };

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

  // ---------------------------------------------------------------
  // PS1 material factory.
  //
  // Two tricks do most of the work:
  //  1. flat shading + nearest-neighbour textures (set in textures.js)
  //  2. vertex snapping: vertices are rounded to a coarse grid in
  //     screen space, so geometry wobbles slightly as you move —
  //     exactly like the original hardware's lack of sub-pixel precision.
  // ---------------------------------------------------------------
  Game.makeMaterial = function (options) {
    const opts = Object.assign(
      { roughness: 1, metalness: 0, flatShading: true },
      options || {}
    );
    const snap = opts.snap !== false && Game.CONFIG.vertexSnap;
    delete opts.snap;

    const material = new THREE.MeshStandardMaterial(opts);

    if (snap) {
      material.onBeforeCompile = function (shader) {
        shader.vertexShader = shader.vertexShader.replace(
          "#include <project_vertex>",
          [
            "#include <project_vertex>",
            // Snap to a 960x540 grid in NDC space: a hint of the
            // PS1 wobble without the motion sickness of 320x240.
            "gl_Position.xy = floor(gl_Position.xy / gl_Position.w * vec2(480.0, 270.0))",
            "               / vec2(480.0, 270.0) * gl_Position.w;",
          ].join("\n")
        );
      };
    }
    return material;
  };

  // Small transient message at the bottom of the screen.
  let toastTimer = null;
  Game.toast = function (text) {
    const el = document.getElementById("toast");
    if (!el) return;
    el.textContent = text;
    el.classList.remove("hidden");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      el.classList.add("hidden");
    }, 1600);
  };
})();
