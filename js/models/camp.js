// Woodcutter's camp: ridge tent, fire ring, log seats, chopping block.
(function () {
  "use strict";
  const V = Game.kit.V;

  function log(b, r, length, x, y, z, rotY) {
    b.at(x, y, z, { y: rotY, z: Math.PI / 2 }, function () {
      b.lathe("bark", [[r, -length / 2], [r * 0.94, length / 2]], 6, { cap: "endgrain", bottom: true });
    });
  }
  Game.kit.log = log;

  Game.defineModel("camp", {
    label: "Woodcutter camp", category: "Landmarks",
    labRadius: 12, labTargetY: 1.1,
    build: function (b, site) {
      b.grime = { from: 0, to: 0.7, dark: 0.65 };
      // Tent, open end facing the fire. Canvas is one folded sheet,
      // sagging between the poles.
      b.at(-1.8, 0, -1.3, 0.25, function () {
        const w = 1.35, h = 1.85, d = 1.6, n = 2;
        for (let i = 0; i < n; i++) {
          const z0 = -d + (i / n) * d * 2, z1 = -d + ((i + 1) / n) * d * 2;
          const dip = function (z) { return h - 0.16 * (1 - (z / d) * (z / d)); };
          [1, -1].forEach(function (s) {
            const e0 = V(s * w, 0, z0), e1 = V(s * w, 0, z1), r0 = V(0, dip(z0), z0), r1 = V(0, dip(z1), z1);
            if (s > 0) b.quad("cloth", e1, e0, r0, r1, { u: -z1, double: true });
            else b.quad("cloth", e0, e1, r1, r0, { u: z0, double: true });
          });
        }
        b.tri("cloth", V(w, 0, -d), V(-w, 0, -d), V(0, h, -d), { double: true });
        // Front flaps tied back either side of the dark.
        b.tri("cloth", V(-w, 0, d), V(-w * 0.55, 0, d + 0.12), V(0, h, d), { double: true });
        b.tri("cloth", V(w * 0.45, 0, d + 0.16), V(w, 0, d), V(0, h, d), { double: true });
        b.tinted(0.45, function () { b.box("sack", w * 1.8, 0.08, d * 1.9, 0, 0, 0); });
        b.box("sack", 0.6, 0.22, 1.6, -0.5, 0.06, -0.2); // bedroll
        [-1, 1].forEach(function (s) {
          b.beam("bark", V(0, -0.2, s * (d + 0.02)), V(0, h + 0.3, s * (d + 0.02)), 0.08);
          [-1, 1].forEach(function (sx) {
            b.beam("sack", V(0, h, s * d), V(sx * 1.7, 0, s * (d + 1.1)), 0.025);
          });
        });
      });
      site.blockCircle(-1.8, -1.3, 1.55);
      site.mark("shade", -1.8, -1.3, 1.5, 1.8, { turn: 0.25, soft: 0.8, strength: 0.6 });

      // Fire.
      const fx = 1.3, fz = 0.9;
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * Math.PI * 2;
        b.rock("rock", 0.24, 0.2, 0.22, fx + Math.sin(a) * 0.58, 0.06, fz + Math.cos(a) * 0.58, 0.2, true);
      }
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2 + 0.3;
        b.tinted(0.6, function () {
          b.tube("bark", V(fx + Math.sin(a) * 0.42, 0.02, fz + Math.cos(a) * 0.42),
            V(fx - Math.sin(a) * 0.06, 0.4, fz - Math.cos(a) * 0.06), 0.07, 0.05, 4);
        });
      }
      b.rock("coals", 0.3, 0.12, 0.3, fx, 0.03, fz, 0.25);
      site.emit("fire", fx, 0.1, fz);
      site.light(fx, 0.9, fz, { fire: true, radius: 12, strength: 1.5, color: [1, 0.48, 0.16] });
      site.blockCircle(fx, fz, 0.75);
      site.mark("mud", fx, fz, 1.9, 1.9, { soft: 1.6, strength: 0.95, round: true });
      site.mark("shade", fx, fz, 0.5, 0.5, { soft: 0.5, strength: 0.7, round: true });

      log(b, 0.24, 1.8, 0.3, 0.2, 2.6, 0.35);
      log(b, 0.22, 1.6, 3, 0.19, 0.4, 1.35);

      // Chopping block with the axe left in it.
      b.lathe("bark", [[0.42, -0.2], [0.34, 0.08], [0.33, 0.52]], 6, { x: -0.9, z: 2.2, cap: "endgrain" });
      b.at(-0.95, 0.5, 2.2, { y: 0.6, z: -0.6 }, function () {
        b.box("planks", 0.05, 0.85, 0.05, 0, 0.02, 0);
        b.box("iron", 0.26, 0.15, 0.05, 0.06, -0.02, 0);
      });
      // Split wood.
      for (let row = 0; row < 2; row++) {
        for (let i = 0; i < 3 - row; i++) {
          log(b, 0.19, 1.2, 3, 0.17 + row * 0.32, -1.9 + i * 0.39 + row * 0.195, 0);
        }
      }
      site.mark("shade", 3, -1.5, 0.6, 0.6, { soft: 0.5, strength: 0.5 });
    },
  });
})();
