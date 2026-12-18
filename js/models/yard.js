// Small things about a village and its roads: a wayside shrine,
// graves, a haystack, a tree stump.
(function () {
  "use strict";
  const V = Game.kit.V;

  // A tall cross by the road, with a little gabled roof over the
  // crossing, set in a heap of stones. Rough and weathered.
  Game.defineModel("shrine", {
    label: "Wayside shrine", category: "Props",
    labRadius: 5, labTargetY: 1.6,
    build: function (b, site) {
      b.at(0, 0, 0, { z: Game.rand(-0.04, 0.04), x: Game.rand(-0.03, 0.03) }, function () {
        // The little roof: two boards whose top edges meet at the ridge,
        // resting on the top of the post, with a cap over the joint.
        const ridge = 3, L = 0.34, T = 0.05, tilt = 0.75;
        b.box("beam", 0.2, ridge - 0.14 + 0.3, 0.2, 0, -0.3, 0);
        b.box("beam", 1.25, 0.16, 0.16, 0, 2.05, 0.02);
        [-1, 1].forEach(function (s) {
          const cx = L * Math.cos(tilt) - T * Math.sin(tilt), cy = ridge - L * Math.sin(tilt) - T * Math.cos(tilt);
          b.at(s * cx, cy, 0.02, { z: -s * tilt }, function () {
            b.box("planksDark", L * 2, T, 0.5, 0, 0, 0);
          });
        });
        b.box("beam", 0.09, 0.07, 0.54, 0, ridge - 0.045, 0.02);
        // The post's top is cut to the pitch: fill the small triangle
        // between its flat top and the boards, front and back.
        [-0.1, 0.1].forEach(function (z) {
          b.tri("beam", V(-0.12, ridge - 0.16, z), V(0.12, ridge - 0.16, z), V(0, ridge - 0.01, z), { double: true });
        });
        b.box("iron", 0.12, 0.28, 0.06, 0, 2.3, 0.11); // a small tin figure, long gone dark
      });
      b.rock("rock", 0.55, 0.3, 0.5, 0, 0, 0, 0.25, true);
      site.blockCircle(0, 0, 0.4);
      site.mark("dirt", 0, 0, 0.9, 0.9, { soft: 0.6, strength: 0.7, round: true });
    },
  });

  // A few graves: earth mounds with crooked wooden crosses, one fallen.
  Game.defineModel("graves", {
    label: "Graves", category: "Props",
    labRadius: 6, labTargetY: 0.6,
    defaults: { count: 4 },
    fields: [{ key: "count", label: "Graves", type: "number", min: 1, max: 8, step: 1 }],
    build: function (b, site, p) {
      const n = Math.round(p.count);
      for (let i = 0; i < n; i++) {
        const x = (i - (n - 1) / 2) * 1.25 + Game.rand(-0.15, 0.15), z = Game.rand(-0.25, 0.25);
        b.at(x, 0, z, Game.rand(-0.12, 0.12), function () {
          b.rock("dirt", 0.46, 0.24, 0.95, 0, 0, 0, 0.08); // the mound, sunk a little
          const fallen = Game.rng() < 0.2, h = Game.rand(0.9, 1.25);
          b.at(0, 0, -0.95, fallen ? { x: 1.35 } : { x: Game.rand(-0.15, 0.15), z: Game.rand(-0.2, 0.2) }, function () {
            b.box("beam", 0.09, h + 0.3, 0.07, 0, -0.3, 0);
            b.box("beam", 0.5, 0.08, 0.07, 0, h * 0.68, 0);
          });
        });
      }
      site.mark("mud", 0, 0, n * 0.65, 1.2, { soft: 0.8, strength: 0.55 });
    },
  });

  // Hay stacked round a pole, wider at the shoulder than at the foot,
  // and gone grey on the weather side.
  Game.defineModel("haystack", {
    label: "Haystack", category: "Props",
    labRadius: 6, labTargetY: 1.6,
    build: function (b, site) {
      const s = Game.rand(0.85, 1.15), h = 3.4 * s;
      b.grime = { from: 0, to: 1.2, dark: 0.7 };
      b.at(0, 0, 0, { x: Game.rand(-0.04, 0.04), z: Game.rand(-0.04, 0.04) }, function () {
        b.tinted(0.75, function () { // weathered grey-brown, not fresh gold
          b.lathe("hay", [[0.9 * s, -0.1], [1.25 * s, 0.9 * s], [1.15 * s, 1.7 * s], [0.55 * s, h * 0.86], [0.05, h]], 7, { cap: false });
        });
        b.box("beam", 0.1, 1, 0.1, 0, h - 0.2, 0); // the pole sticks out of the top
      });
      site.blockCircle(0, 0, 1.15 * s);
      site.mark("shade", 0, 0, 1.4 * s, 1.4 * s, { soft: 1, strength: 0.55, round: true });
      site.mark("dirt", 0, 0, 1.6 * s, 1.6 * s, { soft: 1.2, strength: 0.6, round: true });
    },
  });

  // What is left of a felled tree: cut flat, the roots still in the
  // ground. Its pale cut top shows from far off.
  Game.defineModel("stump", {
    label: "Tree stump", category: "Nature",
    labRadius: 3, labTargetY: 0.3,
    build: function (b, site) {
      const r = Game.rand(0.28, 0.42), h = Game.rand(0.35, 0.65);
      b.grime = { from: 0, to: h, dark: 0.6 };
      b.lathe("bark", [[r * 1.3, -0.15], [r, 0.2], [r * 0.92, h]], 6, { cap: "endgrain" });
      for (let i = 0; i < 3; i++) { // roots
        const a = (i / 3) * 6.28 + Game.rand(-0.4, 0.4), l = Game.rand(0.55, 0.85);
        b.tube("bark", V(Math.sin(a) * r * 0.5, h * 0.4, Math.cos(a) * r * 0.5),
          V(Math.sin(a) * l, -0.12, Math.cos(a) * l), r * 0.45, 0.04, 3);
      }
      site.blockCircle(0, 0, r);
      site.mark("mud", 0, 0, 0.6, 0.6, { soft: 0.5, strength: 0.55, round: true });
    },
  });

  // A fallen log, bark half gone, sunk into the ground (or washed up on
  // a bank), with a snapped branch or two. Lies along its x.
  Game.defineModel("log", {
    label: "Fallen log", category: "Nature",
    labRadius: 4, labTargetY: 0.3,
    defaults: { length: 3.2 },
    fields: [{ key: "length", label: "Length", type: "number", min: 1, max: 8, step: 0.1 }],
    build: function (b, site, p) {
      const L = p.length / 2, r = Game.rand(0.17, 0.26);
      const ya = site.ground(-L, 0), yb = site.ground(L, 0);
      b.grime = { from: Math.min(ya, yb) - 0.2, to: Math.max(ya, yb) + r * 2, dark: 0.55 };
      b.tube("bark", V(-L, ya + r * 0.55, 0), V(L, yb + r * 0.45, Game.rand(-0.2, 0.2)), r, r * 0.8, 6, { cap: "endgrain" });
      for (let i = 0; i < 2; i++) {
        const t = Game.rand(-0.6, 0.7), x = t * L, y = ya + (yb - ya) * (t + 1) / 2 + r * 0.6, s = Game.rng() < 0.5 ? -1 : 1;
        b.tube("bark", V(x, y, 0), V(x + Game.rand(0.1, 0.5), y + Game.rand(0.2, 0.6), s * Game.rand(0.4, 0.9)), r * 0.35, 0.03, 3);
      }
      site.blockBox(0, 0, L, r);
      site.mark("mud", 0, 0, L + 0.2, r + 0.3, { soft: 0.5, strength: 0.6 });
      site.mark("shade", 0, 0.15, L, r + 0.2, { soft: 0.5, strength: 0.5 });
    },
  });
})();
