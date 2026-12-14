// Plank landing and a small rowing boat.
(function () {
  "use strict";
  const V = Game.kit.V;

  Game.defineModel("dock", {
    label: "Dock & boat", category: "Landmarks",
    labRadius: 10, labTargetY: 0.2, labAt: [13.9, 5],
    build: function (b, site) {
      const water = site.waterY, deck = water + 0.36;
      b.at(-0.9, 0, -1.8, -0.12, function () {
        // Two decks of painted planks; the gap between them is where
        // one gave way.
        b.box("planks", 3.1, 0.08, 1.75, -0.72, deck, 0, { grain: "z" });
        b.box("planks", 1.05, 0.08, 1.65, 1.68, deck - 0.02, 0.03, { grain: "z" });
        [-0.62, 0.62].forEach(function (z) { b.box("beam", 4.6, 0.16, 0.16, 0, deck - 0.16, z); });
        [-1.9, 0, 1.9].forEach(function (x, i) {
          [-0.72, 0.72].forEach(function (z, j) {
            const rise = i === 2 ? 0.75 : j ? 0.12 : 0.3;
            b.lathe("bark", [[0.12, water - 1.4], [0.1, deck + rise]], 5, { x: x, z: z, cap: "endgrain" });
          });
        });
      });

      // Boat: the hull is lofted through four ribs, inside and out.
      site.floating(1.5, water, 1.7, 0.65, function (b) {
        b.grime = { from: -0.1, to: 0.5, dark: 0.55 };
        // [z, half beam at gunwale, half beam at floor, keel y, gunwale y]
        const ribs = [
          [-1.5, 0.48, 0.3, -0.08, 0.46], [-0.2, 0.66, 0.43, -0.15, 0.39],
          [1.05, 0.46, 0.25, -0.1, 0.46], [1.8, 0.004, 0.002, 0.06, 0.64],
        ];
        for (let i = 0; i + 1 < ribs.length; i++) {
          const p = ribs[i], q = ribs[i + 1];
          [1, -1].forEach(function (s) {
            const a = V(s * p[2], p[3], p[0]), c = V(s * q[2], q[3], q[0]);
            const e = V(s * p[1], p[4], p[0]), g = V(s * q[1], q[4], q[0]);
            if (s > 0) b.quad("planksDark", c, a, e, g, { turn: true, double: true });
            else b.quad("planksDark", a, c, g, e, { turn: true, double: true });
          });
          b.quad("planks", V(-p[2], p[3] + 0.04, p[0]), V(p[2], p[3] + 0.04, p[0]),
            V(q[2], q[3] + 0.04, q[0]), V(-q[2], q[3] + 0.04, q[0]), { double: true });
        }
        const s0 = ribs[0];
        b.quad("planksDark", V(-s0[2], s0[3], s0[0]), V(s0[2], s0[3], s0[0]),
          V(s0[1], s0[4], s0[0]), V(-s0[1], s0[4], s0[0]), { double: true });
        b.box("planks", 0.94, 0.06, 0.26, 0, 0.2, -0.5);
        b.beam("planks", V(-0.5, 0.3, -1.1), V(0.35, 0.42, 1.0), 0.05); // oar
        b.at(0.35, 0.42, 1, { y: 0.4 }, function () { b.box("planks", 0.16, 0.04, 0.5, 0, 0, 0.2, { grain: "z" }); });
      });
      site.blockCircle(1.5, 1.7, 1.2);
      site.mark("mud", -3.1, -1.6, 1.2, 1, { soft: 1, strength: 1, round: true });
    },
  });
})();
