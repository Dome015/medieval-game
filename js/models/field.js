// The last of the wheat, left standing, and its scarecrow.
(function () {
  "use strict";
  const V = Game.kit.V;

  Game.defineModel("field", {
    label: "Wheat field", category: "Landmarks",
    labRadius: 19, labTargetY: 1.1,
    build: function (b, site) {
      // The soil is painted on the ground; no slab, no skirts.
      site.mark("mud", 0, 0, 8.4, 5.9, { soft: 0.7, strength: 1 });

      // Sown in rows, with bald patches where it has been flattened.
      b.grime = null;
      for (let row = -5.4; row <= 5.4; row += 0.95) {
        for (let x = -8; x <= 8; x += 0.9) {
          const px = x + Game.rand(-0.14, 0.14), pz = row + Game.rand(-0.1, 0.1);
          const thin = Math.sin(px * 0.55 + 1) * Math.cos(pz * 0.6) + 0.45 * Math.sin(px * 1.3 - pz);
          if (thin < -0.62 || Math.hypot(px - 0.5, pz + 0.5) < 0.9) continue;
          const s = Game.rand(1.02, 1.3) * (thin < -0.3 ? 0.6 : 1);
          b.tinted(Game.rand(0.72, 1), function () {
            b.cards("wheat", s, s * 1.1, px, site.ground(px, pz) - 0.04, pz, 2, Game.rand(0.2, 0.9));
          });
        }
      }

      // Scarecrow.
      b.grime = { from: 0, to: 1.8, dark: 0.6 };
      b.at(0.5, site.ground(0.5, -0.5), -0.5, { y: 0.5, z: 0.06 }, function () {
        b.box("beam", 0.12, 3, 0.12, 0, -0.4, 0);
        b.beam("beam", V(-1.15, 1.98, 0), V(1.15, 2.1, 0), 0.1);
        // Coat hanging off the crossbar, frayed at the hem.
        b.lathe("sack", [[0.42, 0.85], [0.34, 2.05], [0.1, 2.22]], 5, { cap: false, double: true });
        [-1, 1].forEach(function (s) {
          b.tube("sack", V(s * 0.2, 2.02 + s * 0.02, 0), V(s * 0.95, 2 + s * 0.05, 0), 0.17, 0.14, 4, { double: true });
          b.rock("hay", 0.18, 0.12, 0.12, s * 1.08, 2 + s * 0.05, 0, 0.3, true);
        });
        b.lathe("cloth", [[0.1, 2.16], [0.24, 2.4], [0.1, 2.7]], 6, {});
        b.box("dark", 0.05, 0.06, 0.02, -0.08, 2.4, 0.215);
        b.box("dark", 0.05, 0.06, 0.02, 0.08, 2.4, 0.215);
        b.at(0, 2.6, 0, { z: 0.14, x: -0.08 }, function () {
          b.lathe("hay", [[0.5, -0.02], [0.24, 0.06], [0.13, 0.36]], 6, { bottom: true });
        });
      });

      // Haystacks: a rounded dome, not a cone, slumped to one side.
      [[-10.2, -3, 1], [6, 7.6, 0.85]].forEach(function (h) {
        const y = site.ground(h[0], h[1]), k = h[2];
        b.at(h[0], y, h[1], { z: Game.rand(-0.06, 0.06), y: Game.rng() * 3 }, function () {
          b.lathe("hay", [[1.5 * k, -0.4], [1.6 * k, 0.6 * k], [1.15 * k, 1.75 * k], [0.14, 2.6 * k]], 7, {});
          b.box("beam", 0.08, 0.7, 0.08, 0, 2.4 * k, 0);
        });
        site.blockCircle(h[0], h[1], 1.55 * k);
        site.mark("shade", h[0], h[1], 1.6 * k, 1.6 * k, { soft: 1, strength: 0.65, round: true });
      });
    },
  });
})();
