// ------------------------------------------------------------------
// What stands about in a village's lanes and on its market square:
// stalls of many kinds, lanterns on poles that are lit at dusk, the
// market cross, benches, a trough, handcarts, washing, gardens, hurdles.
//
// def.visits: where people stop to look at it, [[x, z], ...] in its own
// space, facing it (js/villagers.js). def.sell: [x, z, side], where
// whoever sells there stands, facing +z, and how far to the side of the
// middle one can walk past it.
// ------------------------------------------------------------------
(function () {
  "use strict";
  const kit = Game.kit, V = kit.V, rand = Game.rand;

  // ---- Lanterns on poles -------------------------------------------------
  // Out by day, the glass dull; lit at dusk (Game.uniforms.uLamp).
  Game.defineModel("lamppost", {
    label: "Lantern pole", category: "Props",
    labRadius: 7, labTargetY: 1.6,
    defaults: { style: "arm" },
    fields: [{ key: "style", label: "Kind", type: "select", options: ["arm", "double", "post"] }],
    build: function (b, site, p) {
      const lean = { x: rand(-0.06, 0.06), z: rand(-0.1, 0.1) };
      const lamp = function (x, y) { // hung from a hook at y
        b.box("iron", 0.03, 0.16, 0.03, x, y - 0.14, 0);
        b.lathe("iron", [[0.17, y - 0.24], [0.03, y - 0.12]], 4, { x: x, twist: Math.PI / 4, bottom: true, cap: false });
        b.box("lanternNight", 0.2, 0.26, 0.2, x, y - 0.5, 0);
        b.box("iron", 0.24, 0.05, 0.24, x, y - 0.54, 0);
        site.light(x, y - 0.4, 0.16, { night: true, radius: 10, strength: 1.15 });
      };
      b.at(0, 0, 0, lean, function () {
        if (p.style === "post") { // the lantern sits on top, under a little roof
          b.box("beam", 0.18, 3, 0.18, 0, -0.6, 0, { taper: 0.85 });
          b.box("planksDark", 0.4, 0.06, 0.4, 0, 2.4, 0);
          b.box("lanternNight", 0.24, 0.32, 0.24, 0, 2.46, 0);
          [-1, 1].forEach(function (x) { [-1, 1].forEach(function (z) { b.box("beam", 0.05, 0.36, 0.05, x * 0.15, 2.44, z * 0.15); }); });
          b.lathe("shingles", [[0.4, 2.78], [0.03, 3.1]], 4, { twist: Math.PI / 4, bottom: true, cap: false });
          site.light(0, 2.6, 0.3, { night: true, radius: 10, strength: 1.15 });
          return;
        }
        b.box("beam", 0.17, 3.7, 0.17, 0, -0.6, 0, { taper: 0.8 });
        (p.style === "double" ? [1, -1] : [1]).forEach(function (s) {
          b.beam("beam", V(-s * 0.06, 2.78, 0), V(s * 0.82, 2.88, 0), 0.09);
          b.beam("beam", V(s * 0.04, 2.3, 0), V(s * 0.5, 2.82, 0), 0.07);
          lamp(s * 0.7, 2.83);
        });
      });
      for (let i = 0; i < 3; i++) {
        const a = i * 2.1 + rand(0, 1);
        b.rock("rock", 0.18, 0.13, 0.16, Math.sin(a) * 0.22, 0.02, Math.cos(a) * 0.22, 0.2, true);
      }
      site.blockCircle(0, 0, 0.18);
      site.mark("shade", 0, 0, 0.25, 0.25, { soft: 0.35, strength: 0.6, round: true });
    },
  });

  // ---- Market stalls -------------------------------------------------------
  // What is laid out on the counter, its middle at the origin, top at y = 0;
  // L: how long it is.
  const GOODS = {
    greens: function (b, L) {
      for (let k = 0; k < 2; k++) {
        const x = (k - 0.5) * L * 0.46;
        b.box("planks", L * 0.4, 0.13, 0.62, x, 0, 0);
        for (let i = 0; i < 6; i++) b.rock(k ? "greens" : "plaster", 0.13, 0.11, 0.13, x + ((i % 3) - 1) * L * 0.12, 0.19, (i < 3 ? -0.14 : 0.14), 0.16, true);
      }
    },
    apples: function (b, L) {
      [-0.33, 0, 0.33].forEach(function (k, i) {
        b.lathe("hay", [[0.2, 0], [0.27, 0.2]], 8, { x: k * L, cap: i === 1 ? "greens" : "apples" });
        for (let j = 0; j < 5; j++) b.rock(i === 1 ? "greens" : "apples", 0.075, 0.07, 0.075, k * L + Math.sin(j * 1.26) * 0.13, 0.23, Math.cos(j * 1.26) * 0.13, 0.1, true);
      });
    },
    bread: function (b, L) {
      for (let i = 0; i < 7; i++) b.at(-L * 0.38 + i * L * 0.125, 0, rand(-0.12, 0.12), rand(-0.4, 0.4), function () { b.rock("crust", 0.13, 0.1, 0.24, 0, 0.08, 0, 0.1); });
      b.rock("crust", 0.2, 0.12, 0.2, L * 0.1, 0.24, 0, 0.1);
    },
    fish: function (b, L) {
      [-0.23, 0.23].forEach(function (k) {
        b.at(k * L, 0.05, 0.02, { x: 0.12 }, function () {
          b.box("planksDark", L * 0.42, 0.05, 0.66, 0, 0, 0);
          b.quad("fishes", V(-L * 0.2, 0.055, 0.3), V(L * 0.2, 0.055, 0.3), V(L * 0.2, 0.055, -0.3), V(-L * 0.2, 0.055, -0.3));
        });
      });
    },
    cloth: function (b, L) {
      const T = ["clothMadder", "clothWoad", "cloth", "clothMoss", "sack"];
      for (let i = 0; i < 5; i++) {
        const n = 1 + (i * 7 + 2) % 3;
        for (let k = 0; k < n; k++) b.box(T[(i + k * 2) % 5], L * 0.15, 0.09, 0.56, (i - 2) * L * 0.18, k * 0.09, rand(-0.04, 0.04));
      }
      // One length let down over the front of the counter.
      b.quad("clothMadder", V(-L * 0.12, -0.75, 0.6), V(L * 0.08, -0.7, 0.6), V(L * 0.08, 0.012, 0.58), V(-L * 0.12, 0.012, 0.58), { double: true });
      b.quad("clothMadder", V(-L * 0.12, 0.012, 0.58), V(L * 0.08, 0.012, 0.58), V(L * 0.08, 0.012, 0.1), V(-L * 0.12, 0.012, 0.1));
    },
    pots: function (b, L) {
      for (let i = 0; i < 7; i++) {
        const s = rand(0.75, 1.25), x = -L * 0.4 + (i % 4) * L * 0.26 + (i > 3 ? L * 0.13 : 0), z = i > 3 ? 0.2 : -0.16;
        b.lathe(i % 3 === 2 ? "stone" : "clay", [[0.08 * s, 0], [0.15 * s, 0.13 * s], [0.11 * s, 0.26 * s], [0.13 * s, 0.31 * s]], 7, { x: x, z: z, cap: "dark" });
      }
    },
    cheese: function (b, L) {
      b.lathe("hay", [[0.24, 0], [0.24, 0.16]], 8, { x: -L * 0.3 });
      b.lathe("hay", [[0.2, 0.16], [0.2, 0.3]], 8, { x: -L * 0.3 });
      b.lathe("plaster", [[0.17, 0], [0.17, 0.13]], 8, { x: 0 });
      b.lathe("clay", [[0.09, 0], [0.15, 0.16], [0.09, 0.32]], 7, { x: L * 0.2, cap: "dark" });
      b.rock("crust", 0.17, 0.1, 0.13, L * 0.38, 0.09, 0, 0.12, true);
    },
  };
  const AWNINGS = ["awning", "awningGreen", "awningBlue", "canvas", "boards"];
  Game.defineModel("marketStall", {
    label: "Market stall (goods)", category: "Props",
    labRadius: 9, labTargetY: 1.3,
    defaults: { goods: "greens", awning: "awning", w: 2.8 },
    fields: [
      { key: "goods", label: "Goods", type: "select", options: Object.keys(GOODS) },
      { key: "awning", label: "Awning", type: "select", options: AWNINGS },
      { key: "w", label: "Width", type: "number", min: 2, max: 4, step: 0.1 },
    ],
    visits: [[-0.6, 1.75], [0.65, 1.7]],
    sell: function (p) { return [0, -0.92, p.w / 2 + 0.5]; },
    build: function (b, site, p) {
      const L = p.w, X = L / 2, y = 0.92;
      [-X, X].forEach(function (x) {
        b.at(x, 0, 0, { z: rand(-0.035, 0.035), x: rand(-0.02, 0.02) }, function () {
          b.box("beam", 0.12, 2.6, 0.12, 0, -0.4, 0.75);
          b.box("beam", 0.12, 3.05, 0.12, 0, -0.4, -0.8);
        });
        b.beam("beam", V(x, 2.14, 0.8), V(x, 2.58, -0.85), 0.09);
      });
      b.box("beam", L + 0.2, 0.09, 0.09, 0, 2.12, 0.75);
      b.box("beam", L + 0.2, 0.09, 0.09, 0, 2.56, -0.8);
      if (p.awning === "boards") {
        b.at(0, 2.42, 0, { x: 0.275 }, function () { b.box("planksDark", L + 0.5, 0.06, 2.2, 0, 0, 0.05, { grain: "z" }); });
      } else {
        // A cloth sagging between the rails, its front edge hanging ragged.
        const n = 4, W = X + 0.22, drops = [0, 1, 2, 3, 4].map(function () { return rand(-0.09, 0.03); });
        for (let i = 0; i < n; i++) {
          const x0 = -W + i / n * W * 2, x1 = -W + (i + 1) / n * W * 2;
          const sag = function (x) { return 0.16 * (1 - (x / W) * (x / W)); };
          const f = function (x) { return V(x, 2.2 - sag(x) * 0.6 + drops[Math.round((x + W) / W / 2 * n)], 1.12); }, m = function (x) { return V(x, 2.47 - sag(x), 0); }, k = function (x) { return V(x, 2.75, -1.02); };
          b.quad(p.awning, f(x0), f(x1), m(x1), m(x0), { u: x0 + W, double: true });
          b.quad(p.awning, m(x0), m(x1), k(x1), k(x0), { u: x0 + W, v: 1.15, double: true });
          const a = f(x0), c = f(x1);
          b.quad(p.awning, V(x0, a.y - 0.24 - (i % 2) * 0.07, 1.13), V(x1, c.y - 0.31 + (i % 2) * 0.07, 1.13), c, a, { u: x0 + W, double: true });
        }
      }
      // The counter: boards on trestles, open below, a crate or sack under it.
      b.box("planks", L + 0.1, 0.08, 1.16, 0, y - 0.08, 0.02, { grain: "x" });
      [-X + 0.3, X - 0.3].forEach(function (x) {
        [-0.4, 0.4].forEach(function (z) { b.beam("beam", V(x, -0.15, z * 1.15), V(x, y - 0.06, z * 0.7), 0.08); });
        b.box("beam", 0.07, 0.07, 0.8, x, 0.36, 0);
      });
      if (Game.rng() < 0.6) b.rock("sack", 0.3, 0.3, 0.26, rand(-0.5, 0.5), 0.2, -0.1, 0.13);
      else b.box("crate", 0.5, 0.45, 0.5, rand(-0.5, 0.5), -0.03, -0.1);
      b.at(0, y, 0.02, 0, function () { GOODS[p.goods](b, L); });
      site.blockBox(0, 0, X + 0.12, 0.88);
      site.mark("shade", 0, 0, X, 0.9, { soft: 0.9, strength: 0.65 });
    },
  });

  // ---- The square's own ------------------------------------------------------
  // The market cross: a worn shaft on steps, where bargains are sworn.
  Game.defineModel("marketCross", {
    label: "Market cross", category: "Landmarks",
    labRadius: 9, labTargetY: 1.8,
    visits: [[0, 2.7], [2.6, 0.5], [-2.6, -0.3]],
    build: function (b, site) {
      [[1.9, 0], [1.4, 0.28], [0.92, 0.55]].forEach(function (s, i) {
        b.lathe("ashlar", [[s[0], i ? s[1] - 0.02 : -0.8], [s[0] * 0.98, s[1] + 0.27]], 8, { twist: Math.PI / 8 });
      });
      b.box("ashlar", 0.72, 0.55, 0.72, 0, 0.8, 0, { taper: 0.9 });
      b.at(0, 1.3, 0, { z: 0.03, x: -0.02 }, function () {
        b.box("stone", 0.34, 2.5, 0.34, 0, 0, 0, { taper: 0.75 });
        b.box("stone", 0.44, 0.2, 0.44, 0, 2.42, 0);
        b.box("stone", 0.2, 0.95, 0.18, 0, 2.6, 0);
        b.box("stone", 0.78, 0.2, 0.17, 0, 2.98, 0);
      });
      site.blockCircle(0, 0, 1.9);
      site.mark("shade", 0, 0, 1.9, 1.9, { soft: 0.7, strength: 0.65, round: true });
      site.mark("dirt", 0, 0, 2.6, 2.6, { soft: 1, strength: 1, round: true });
    },
  });

  // The stocks, for drunks and short-weighters.
  Game.defineModel("stocks", {
    label: "Stocks", category: "Props",
    labRadius: 5, labTargetY: 0.6,
    build: function (b, site) {
      [-0.85, 0.85].forEach(function (x) { b.box("beam", 0.18, 1.5, 0.18, x, -0.45, 0); });
      b.box("planks", 1.6, 0.3, 0.1, 0, 0.2, 0, { grain: "x" });
      b.box("planks", 1.6, 0.27, 0.1, 0, 0.53, 0, { grain: "x" });
      [-0.45, -0.15, 0.15, 0.45].forEach(function (x) {
        [1, -1].forEach(function (s) { b.at(x, 0.43, 0, s > 0 ? 0 : Math.PI, function () { b.panel("dark", 0.13, 0.15, 0, 0, 0.055); }); });
      });
      b.box("iron", 0.06, 0.6, 0.13, 0.72, 0.2, 0);
      b.box("planksDark", 1.5, 0.09, 0.3, 0, 0.36, -0.75, { grain: "x" });
      [-0.6, 0.6].forEach(function (x) { b.box("beam", 0.12, 0.6, 0.22, x, -0.22, -0.75); });
      site.blockBox(0, -0.35, 0.95, 0.55);
      site.mark("mud", 0, 0.5, 0.9, 0.6, { soft: 0.6, strength: 0.7, round: true });
    },
  });

  Game.defineModel("bench", {
    label: "Bench", category: "Props",
    labRadius: 4, labTargetY: 0.4,
    rest: [[0.6, 0, 0.12], [-0.6, 0, 0.12], [0.6, 0, -0.12], [-0.6, 0, -0.12]], maxTilt: 0.25,
    build: function (b, site) {
      b.box("planks", 1.6, 0.08, 0.34, 0, 0.42, 0, { grain: "x" });
      [-0.6, 0.6].forEach(function (x) { b.box("beam", 0.1, 0.46, 0.3, x, -0.03, 0, { taper: 0.8 }); });
      b.box("beam", 1.2, 0.07, 0.06, 0, 0.2, 0);
      site.blockBox(0, 0, 0.8, 0.2);
      site.mark("shade", 0, 0, 0.7, 0.18, { soft: 0.35, strength: 0.55 });
    },
  });

  // A log hollowed out for the beasts, green water standing in it.
  Game.defineModel("trough", {
    label: "Water trough", category: "Props",
    labRadius: 5, labTargetY: 0.4,
    build: function (b, site) {
      const w = 2.1, d = 0.66;
      [-0.7, 0.7].forEach(function (x) { b.box("stone", 0.34, 0.5, 0.6, x, -0.3, 0); });
      [-1, 1].forEach(function (s) {
        b.box("bark", w, 0.42, 0.1, 0, 0.18, s * (d / 2 - 0.05), { grain: "x" });
        b.box("bark", 0.12, 0.42, d - 0.18, s * (w / 2 - 0.06), 0.18, 0);
      });
      b.box("bark", w - 0.1, 0.08, d - 0.12, 0, 0.18, 0, { grain: "x" });
      b.quad("water", V(-w / 2 + 0.1, 0.5, d / 2 - 0.09), V(w / 2 - 0.1, 0.5, d / 2 - 0.09), V(w / 2 - 0.1, 0.5, -d / 2 + 0.09), V(-w / 2 + 0.1, 0.5, -d / 2 + 0.09));
      site.blockBox(0, 0, w / 2, d / 2);
      site.mark("mud", 0, 0, w / 2 + 0.2, 0.7, { soft: 0.8, strength: 0.95, round: true });
    },
  });

  // A barrow with one wheel, left where the work stopped.
  Game.defineModel("handcart", {
    label: "Barrow", category: "Props",
    labRadius: 5, labTargetY: 0.5,
    defaults: { load: "sacks" },
    fields: [{ key: "load", label: "Load", type: "select", options: ["empty", "sacks", "hay", "greens"] }],
    build: function (b, site, p) {
      b.at(0, 0.36, 0.85, Math.PI / 2, function () { kit.wheel(b, 0.36); });
      [-1, 1].forEach(function (s) {
        b.beam("beam", V(s * 0.12, 0.36, 0.95), V(s * 0.36, 0.62, -1.25), 0.08);
        b.box("beam", 0.08, 0.55, 0.08, s * 0.32, 0, -0.45);
        b.box("planks", 0.05, 0.32, 1.1, s * 0.4, 0.52, -0.1, { grain: "z" });
      });
      b.box("planks", 0.8, 0.06, 1.1, 0, 0.5, -0.1, { grain: "z" });
      b.box("planks", 0.8, 0.38, 0.05, 0, 0.52, 0.45, { grain: "x" });
      if (p.load === "sacks") { b.rock("sack", 0.32, 0.24, 0.42, -0.08, 0.76, 0, 0.12); b.rock("sack", 0.28, 0.2, 0.34, 0.1, 1, -0.12, 0.13); }
      if (p.load === "hay") b.rock("hay", 0.45, 0.4, 0.6, 0, 0.85, -0.08, 0.15);
      if (p.load === "greens") for (let i = 0; i < 7; i++) b.rock("greens", 0.15, 0.13, 0.15, (i % 2 - 0.5) * 0.36, 0.68 + (i > 5 ? 0.15 : 0), -0.45 + (i % 6 >> 1) * 0.32, 0.16, true);
      site.blockBox(0, -0.1, 0.45, 0.9);
      site.mark("shade", 0, -0.1, 0.4, 0.7, { soft: 0.5, strength: 0.6 });
    },
  });

  // Sacks and baskets set down together.
  Game.defineModel("sacks", {
    label: "Sacks and baskets", category: "Props",
    labRadius: 4, labTargetY: 0.4,
    build: function (b, site) {
      const n = 2 + Math.floor(Game.rng() * 2);
      for (let i = 0; i < n; i++) b.at((i - (n - 1) / 2) * 0.55, 0, rand(-0.1, 0.1), { y: rand(0, 6), z: rand(-0.12, 0.12) }, function () {
        b.lathe("sack", [[0.2, -0.05], [0.27, 0.2], [0.24, 0.5], [0.09, 0.66], [0.13, 0.76]], 7, { cap: "dark" });
      });
      if (Game.rng() < 0.7) b.lathe("hay", [[0.22, -0.03], [0.3, 0.28]], 8, { x: rand(-0.2, 0.2), z: 0.55, cap: Game.pick(["greens", "apples", "dark"]) });
      site.blockCircle(0, 0, 0.55);
      site.mark("shade", 0, 0.1, 0.7, 0.35, { soft: 0.45, strength: 0.6, round: true });
    },
  });

  // ---- Behind the houses -----------------------------------------------------
  // Washing on a line between two poles: a sheet, a shirt, a kirtle.
  Game.defineModel("washing", {
    label: "Washing line", category: "Props",
    labRadius: 6, labTargetY: 1,
    build: function (b, site) {
      const L = 4.2, y = 1.95, g = [site.ground(-L / 2, 0), site.ground(L / 2, 0)];
      [-1, 1].forEach(function (s, i) {
        b.at(s * L / 2, g[i], 0, { z: -s * 0.06 }, function () { b.box("bark", 0.11, y + 0.6, 0.11, 0, -0.45, 0); });
      });
      const line = function (x) { return Game.lerp(g[0], g[1], x / L + 0.5) + y - 0.2 * (1 - (x / L * 2) * (x / L * 2)); };
      for (let i = 0; i < 4; i++) { const x0 = -L / 2 + i * L / 4, x1 = x0 + L / 4; b.beam("sack", V(x0, line(x0), 0), V(x1, line(x1), 0), 0.02); }
      const hang = function (tex, x, w, h, slant) {
        b.quad(tex, V(x - w / 2 + slant, line(x - w / 2) - h, 0.06), V(x + w / 2 + slant, line(x + w / 2) - h * 0.96, 0.03), V(x + w / 2, line(x + w / 2), 0), V(x - w / 2, line(x - w / 2), 0), { double: true });
      };
      hang("canvas", -1.2, 1.15, 1.2, 0.04);
      const dyed = Game.pick(["clothMadder", "clothWoad", "clothMoss"]);
      hang("cloth", 0.15, 0.62, 0.8, 0.02);
      hang("cloth", -0.3, 0.26, 0.3, -0.05); hang("cloth", 0.6, 0.26, 0.3, 0.06); // its sleeves
      hang(dyed, 1.35, 0.7, 1.25, 0.05);
      [-1, 1].forEach(function (s) { site.blockCircle(s * L / 2, 0, 0.15); });
    },
  });

  // Rows of cabbages, leeks and beans, dug by hand.
  Game.defineModel("garden", {
    label: "Kitchen garden", category: "Props",
    labRadius: 7, labTargetY: 0.3,
    defaults: { w: 4.5, d: 3 },
    fields: [{ key: "w", label: "Width", type: "number", min: 2, max: 9, step: 0.1 }, { key: "d", label: "Depth", type: "number", min: 1.5, max: 7, step: 0.1 }],
    build: function (b, site, p) {
      site.mark("mud", 0, 0, p.w / 2, p.d / 2, { soft: 0.4, strength: 0.95 });
      const rows = Math.max(1, Math.floor(p.d / 0.95));
      for (let r = 0; r < rows; r++) {
        const z = (r - (rows - 1) / 2) * 0.95, kind = Math.floor(Game.rng() * 3);
        for (let x = -p.w / 2 + 0.35; x < p.w / 2 - 0.2; x += kind === 2 ? 0.9 : 0.62) {
          if (Game.rng() < 0.14) continue;
          const g = site.ground(x, z);
          if (kind === 0) b.rock("greens", 0.2, 0.15, 0.2, x, g + 0.08, z, 0.2, true);
          else if (kind === 1) b.cards("weeds", 0.5, 0.45, x, g - 0.04, z, 2, x);
          else { // beans up three sticks
            [0, 2.1, 4.2].forEach(function (a) { b.beam("bark", V(x + Math.sin(a) * 0.22, g - 0.1, z + Math.cos(a) * 0.22), V(x, g + 1.35, z), 0.035); });
            b.cards("ivy", 0.55, 0.95, x, g, z, 2, x);
          }
        }
      }
    },
  });

  // A run of woven hurdles, following the ground. params.length in metres.
  Game.defineModel("hurdle", {
    label: "Hurdle fence", category: "Props",
    labRadius: 8, labTargetY: 0.5,
    defaults: { length: 6 },
    fields: [{ key: "length", label: "Length", type: "number", min: 1.5, max: 30, step: 0.1 }],
    build: function (b, site, p) {
      const n = Math.max(1, Math.round(p.length / 1.5)), step = p.length / n;
      b.grime = { from: -0.3, to: 0.9, dark: 0.6 };
      const at = [];
      for (let i = 0; i <= n; i++) { const x = -p.length / 2 + i * step; at.push(V(x, site.ground(x, 0) - 0.08, rand(-0.05, 0.05))); }
      at.forEach(function (a, i) {
        b.at(a.x, a.y, a.z, { z: rand(-0.07, 0.07), x: rand(-0.05, 0.05) }, function () { b.box("bark", 0.1, 1.45, 0.1, 0, -0.35, 0, { taper: 0.8 }); });
        if (!i) return;
        const q = at[i - 1], h = rand(0.86, 0.98), t = step / 1.5;
        b.quad("wattle", q, a, V(a.x, a.y + h, a.z), V(q.x, q.y + h, q.z), { uv: [[0, 0], [t, 0], [t, 1], [0, 1]] });
      });
      site.blockBox(0, 0, p.length / 2, 0.08);
      site.mark("shade", 0, 0, p.length / 2, 0.08, { soft: 0.3, strength: 0.4 });
    },
  });

  // Straw beehives on a plank, out of the wind.
  Game.defineModel("skeps", {
    label: "Beehives", category: "Props",
    labRadius: 4, labTargetY: 0.5,
    build: function (b, site) {
      b.box("planksDark", 2.1, 0.07, 0.55, 0, 0.45, 0, { grain: "x" });
      [-0.85, 0.85].forEach(function (x) { b.box("stone", 0.3, 0.75, 0.45, x, -0.3, 0); });
      [-0.68, 0, 0.68].forEach(function (x) {
        const s = rand(0.9, 1.1);
        b.lathe("hay", [[0.27 * s, 0.52], [0.28 * s, 0.7], [0.2 * s, 0.95], [0.05, 1.05]], 8, { x: x });
        b.panel("dark", 0.1, 0.06, x, 0.53, 0.27 * s);
      });
      site.blockBox(0, 0, 1.1, 0.35);
      site.mark("shade", 0, 0, 1, 0.3, { soft: 0.4, strength: 0.6 });
    },
  });
})();
