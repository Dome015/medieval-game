// Village props: well, hay cart, signpost, barrel, crate, firewood.
(function () {
  "use strict";
  const kit = Game.kit, V = kit.V;

  Game.defineModel("well", {
    visits: [[1.7, 0.6], [-1.5, 0.9]], // where people stop at it (js/villagers.js)
    label: "Well", category: "Props",
    labRadius: 8, labTargetY: 1.1,
    build: function (b, site) {
      // Shaft: outside, rim and inside wall in one profile.
      b.lathe("stone", [[1.08, -0.6], [0.98, 0.8], [0.98, 0.9], [0.7, 0.9], [0.7, 0.2]], 8, { cap: "dark" });
      [-1, 1].forEach(function (s) {
        b.box("beam", 0.17, 2.7, 0.17, s * 0.98, -0.5, 0);
      });
      // The roof kit's ridge runs front to back; turn it across.
      b.at(0, 0, 0, Math.PI / 2, function () {
        kit.roof(b, { tex: "shingles", w: 1.5, d: 2, y: 2.15, h: 0.75, over: 0.25, thick: 0.08, edge: "beam" });
        kit.gable(b, "planksDark", 1.5, 0.75, 2.15, 1, 1);
        kit.gable(b, "planksDark", 1.5, 0.75, 2.15, -1, -1);
      });
      b.at(0, 1.5, 0, { z: Math.PI / 2 }, function () {
        b.lathe("bark", [[0.1, -1], [0.1, 1.12]], 5, { cap: "endgrain", bottom: true });
      });
      b.beam("iron", V(1.12, 1.5, 0), V(1.12, 1.25, 0.24), 0.05);
      b.box("sack", 0.04, 0.45, 0.04, 0.1, 1.08, 0);
      b.lathe("planksDark", [[0.14, 0.74], [0.19, 1.06]], 5, { x: 0.1, cap: "dark", bottom: true });
      site.blockCircle(0, 0, 1.05);
      site.mark("shade", 0, 0, 0.95, 0.95, { soft: 0.8, strength: 0.7, round: true });
      site.mark("mud", 0, 0, 1.4, 1.4, { soft: 1.1, strength: 0.9, round: true });
    },
  });

  // A little bag tied at the neck: what the player drops (js/drops.js).
  Game.defineModel("bag", {
    label: "Little bag", category: "Props",
    labRadius: 1.4, labTargetY: 0.15,
    build: function (b) {
      b.grime = { from: 0, to: 0.2, dark: 0.5 };
      const ring = function (y, r, x) { return { at: [x || 0, y, 0], w: r, h: r * 0.92 }; };
      b.loft("linen", [ring(0, 0.115), ring(0.05, 0.165, 0.004), ring(0.125, 0.15, 0.01), ring(0.185, 0.085, 0.008), ring(0.215, 0.036, 0.006)], 7, { start: true });
      // The mouth above the tie: gathered folds, flopping open.
      const fold = function (a) { return 1 + 0.28 * Math.cos(a * 4 + 0.6); };
      b.loft("linen", [ring(0.212, 0.036, 0.006), Object.assign(ring(0.265, 0.098, 0.02), { shape: fold }), Object.assign(ring(0.258, 0.05, 0.018), { shape: fold })], 8, { end: "dark" });
      b.loft("hood", [ring(0.2, 0.05, 0.006), ring(0.228, 0.05, 0.008)], 7, { start: true, end: true });
      b.beam("hood", V(0.035, 0.212, 0.03), V(0.1, 0.12, 0.135), 0.018);
      b.beam("hood", V(0.03, 0.212, 0.035), V(0.02, 0.135, 0.15), 0.018);
    },
  });

  Game.defineModel("cart", {
    label: "Hay cart", category: "Props",
    labRadius: 9, labTargetY: 0.9,
    rest: [[0.98, 0, 0.2], [-0.98, 0, 0.2], [0.5, 0.17, 3.2], [-0.5, 0.17, 3.2]], // wheels, shaft ends
    build: function (b, site) {
      b.grime = { from: 0, to: 1, dark: 0.65 };
      const r = 0.66;
      [-1, 1].forEach(function (s) {
        b.at(s * 0.98, r - 0.06, 0.2, Math.PI / 2, function () { kit.wheel(b, r); });
      });
      // Bed tipped forward onto its shafts.
      b.at(0, r - 0.06, 0.2, { x: 0.13 }, function () {
        b.box("beam", 1.9, 0.12, 0.12, 0, -0.06, 0);
        b.box("planks", 1.5, 0.1, 2.5, 0, 0.16, -0.1, { grain: "z" });
        [-1, 1].forEach(function (s) {
          b.box("beam", 0.12, 0.14, 2.6, s * 0.6, 0.04, -0.1);
          b.beam("beam", V(s * 0.6, 0.1, 1), V(s * 0.5, 0.02, 3.05), 0.1);
          b.box("beam", 0.08, 0.6, 0.08, s * 0.76, 0.16, 1);
          b.box("planks", 0.06, 0.46, 2.45, s * 0.72, 0.28, -0.1);
        });
        b.box("planks", 1.45, 0.44, 0.05, 0, 0.3, -1.3, { grain: "x" });
        b.rock("hay", 0.78, 0.6, 1.2, 0, 0.6, -0.15, 0.14);
      });
      site.blockBox(0, 0.2, 1, 1.3);
      site.mark("shade", 0, 0.1, 0.8, 1.2, { soft: 0.7, strength: 0.65 });
      site.mark("mud", 0, 0.3, 1.1, 1.3, { soft: 0.9, strength: 0.6 });
    },
  });

  Game.defineModel("signpost", {
    label: "Signpost", category: "Props",
    labRadius: 7, labTargetY: 1.2,
    build: function (b, site) {
      b.at(0, 0, 0, { z: -0.05, x: 0.03 }, function () {
        b.box("beam", 0.17, 3, 0.17, 0, -0.5, 0, { taper: 0.85 });
        b.at(0.62, 1.82, 0.12, { z: 0.03 }, function () {
          b.box("planks", 1.6, 0.4, 0.06, 0, 0, 0);
          b.panel("sign", 1.6, 0.4, 0, 0, 0.035);
          b.tri("planks", V(0.8, 0, 0.03), V(1.05, 0.2, 0.03), V(0.8, 0.4, 0.03), { double: true });
        });
        b.at(-0.45, 1.3, 0.12, { z: 0.14 }, function () {
          b.box("planksDark", 1.2, 0.32, 0.06, 0, 0, 0);
          b.tri("planksDark", V(-0.6, 0, 0.03), V(-0.6, 0.32, 0.03), V(-0.82, 0.16, 0.03), { double: true });
        });
      });
      for (let i = 0; i < 3; i++) {
        const a = i * 2.1 + 0.5;
        b.rock("rock", 0.2, 0.15, 0.18, Math.sin(a) * 0.26, 0.03, Math.cos(a) * 0.26, 0.2, true);
      }
      site.blockCircle(0, 0, 0.3);
      site.mark("shade", 0, 0, 0.3, 0.3, { soft: 0.4, strength: 0.6, round: true });
    },
  });

  Game.defineModel("barrel", {
    label: "Barrel", category: "Props",
    labRadius: 5, labTargetY: 0.5,
    rest: [[0.3, 0, 0], [-0.3, 0, 0], [0, 0, 0.3], [0, 0, -0.3]], maxTilt: 0.3,
    build: function (b, site) {
      b.grime = { from: 0, to: 0.9, dark: 0.6 };
      b.at(0, 0, 0, Game.rng() * 6, function () {
        b.lathe("barrel", [[0.3, -0.05], [0.4, 0.43], [0.31, 0.92]], 7, { cap: "planksDark" });
      });
      site.blockCircle(0, 0, 0.42);
      site.mark("shade", 0, 0, 0.36, 0.36, { soft: 0.4, strength: 0.65, round: true });
    },
  });

  Game.defineModel("crate", {
    label: "Crate", category: "Props",
    labRadius: 5, labTargetY: 0.5,
    rest: [[0.4, 0, 0.4], [-0.4, 0, 0.4], [0.4, 0, -0.4], [-0.4, 0, -0.4]], maxTilt: 0.3,
    build: function (b, site) {
      b.grime = { from: 0, to: 0.9, dark: 0.6 };
      b.box("crate", 0.82, 0.82, 0.82, 0, -0.04, 0);
      site.blockCircle(0, 0, 0.5);
      site.mark("shade", 0, 0, 0.4, 0.4, { soft: 0.4, strength: 0.65 });
    },
  });

  Game.defineModel("firewood", {
    label: "Firewood stack", category: "Props",
    labRadius: 6, labTargetY: 0.5,
    build: function (b, site) {
      b.grime = { from: 0, to: 1, dark: 0.65 };
      [-1, 1].forEach(function (s) {
        [-0.45, 0.45].forEach(function (z) { b.box("beam", 0.1, 1.6, 0.1, s * 0.92, -0.35, z); });
      });
      // The stack is one block with the log ends painted on.
      b.box("logs", 1.75, 0.98, 1.1, 0, -0.05, 0, { open: "left right top bottom" });
      b.box("bark", 1.75, 0.98, 1.1, 0, -0.05, 0, { open: "front back bottom", grain: "z" });
      [-0.6, -0.32, 0.1].forEach(function (x) {
        kit.log(b, 0.13, 1.15 + Game.rand(-0.1, 0.1), x, 1.03, 0, Math.PI / 2);
      });
      b.at(0, 1.2, 0, { x: 0.1 }, function () {
        b.box("planksDark", 2.05, 0.06, 1.35, 0, 0, 0, { grain: "x" });
      });
      site.blockBox(0, 0, 0.95, 0.6);
      site.mark("shade", 0, 0, 0.9, 0.55, { soft: 0.6, strength: 0.65 });
    },
  });
})();
