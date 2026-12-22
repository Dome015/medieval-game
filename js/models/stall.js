// Market stall under a patched awning, with not much left to sell.
(function () {
  "use strict";
  const V = Game.kit.V;

  Game.defineModel("stall", {
    visits: [[-0.7, 1.9], [0.7, 1.9]], // (js/villagers.js)
    sell: [0, -0.6, 1.95], // where the seller stands, and how far to the side it is clear
    label: "Market stall", category: "Buildings",
    labRadius: 9, labTargetY: 1.3,
    build: function (b, site) {
      [-1.3, 1.3].forEach(function (x) {
        b.box("beam", 0.14, 2.75, 0.14, x, -0.4, 0.8);
        b.box("beam", 0.14, 3.2, 0.14, x, -0.4, -0.8);
        b.beam("beam", V(x, 2.28, 0.8), V(x, 2.73, -0.8), 0.1);
      });
      b.box("beam", 2.8, 0.1, 0.1, 0, 2.24, 0.8);
      b.box("beam", 2.8, 0.1, 0.1, 0, 2.68, -0.8);

      // Awning: one sheet sagging between the rails, and a ragged
      // valance along the front.
      const n = 2;
      for (let i = 0; i < n; i++) {
        const x0 = -1.6 + (i / n) * 3.2, x1 = -1.6 + ((i + 1) / n) * 3.2;
        const sag = function (x) { return 0.14 * (1 - (x / 1.6) * (x / 1.6)); };
        const f0 = V(x0, 2.34 - sag(x0) * 0.5, 1.15), f1 = V(x1, 2.34 - sag(x1) * 0.5, 1.15);
        const m0 = V(x0, 2.56 - sag(x0), 0), m1 = V(x1, 2.56 - sag(x1), 0);
        const k0 = V(x0, 2.9, -1.05), k1 = V(x1, 2.9, -1.05);
        b.quad("awning", f0, f1, m1, m0, { u: x0 + 1.6, double: true });
        b.quad("awning", m0, m1, k1, k0, { u: x0 + 1.6, v: 1.2, double: true });
        const drop = i === 1 ? 0.2 : 0.32;
        b.quad("awning", V(x0, f0.y - 0.32, 1.17), V(x1, f1.y - drop, 1.17), f1, f0, { u: x0 + 1.6, double: true });
      }

      // Counter.
      b.box("planksDark", 2.7, 1.35, 0.1, 0, -0.4, 0.7, { grain: "y" });
      [-1.3, 1.3].forEach(function (x) { b.box("planksDark", 0.1, 1.35, 1.3, x, -0.4, 0.05, { grain: "y" }); });
      b.box("planks", 2.95, 0.09, 1.1, 0, 0.95, 0.35, { grain: "x" });

      // A slumped sack, a tray of turnips, a cheese.
      b.rock("sack", 0.32, 0.3, 0.28, -0.95, 1.24, 0.3, 0.14);
      b.box("planks", 0.8, 0.14, 0.55, 0.05, 1.04, 0.35);
      for (let i = 0; i < 5; i++) {
        b.rock("plaster", 0.13, 0.12, 0.13, -0.2 + (i % 3) * 0.25, 1.22, 0.24 + Math.floor(i / 3) * 0.24, 0.15, true);
      }
      b.lathe("hay", [[0.22, 0], [0.22, 0.16]], 6, { x: 0.95, y: 1.04, z: 0.35 });

      site.blockBox(0, 0.1, 1.5, 0.85);
      site.mark("shade", 0, 0, 1.4, 0.9, { soft: 0.9, strength: 0.7 });
    },
  });
})();
