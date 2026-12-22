// Stone chapel: tall and narrow, with buttresses, pointed windows
// and an open bellcote over the door.
(function () {
  "use strict";
  const kit = Game.kit, V = kit.V;

  Game.defineModel("chapel", {
    door: function () { return [0, 3.7]; }, // [x, z] of its door (js/villagers.js)
    label: "Chapel", category: "Buildings",
    labRadius: 17, labTargetY: 3,
    build: function (b, site) {
      const w = 4.6, d = 7.4, foot = 0.4, h = 3.7, top = foot + h, roofH = 4;
      b.grime = { from: 0, to: 3, dark: 0.5 };
      b.box("ashlar", w + 0.3, foot + 1.2, d + 0.3, 0, -1.2, 0, { open: "bottom" });
      b.box("ashlar", w, h, d, 0, foot, 0, { open: "top bottom" });
      [1, -1].forEach(function (s) { kit.gable(b, "ashlar", w, roofH, top, s * d / 2, s); });
      kit.roof(b, {
        tex: "shingles", w: w, d: d, y: top, h: roofH, over: 0.35, thick: 0.14, sag: 0.1, edge: "beam",
      });

      [-1, 1].forEach(function (s) {
        [-d / 2 + 0.35, 0, d / 2 - 0.35].forEach(function (z) {
          b.box("stone", 0.95, 3.9, 0.6, s * (w / 2 + 0.12), -0.6, z, { taper: 0.6 });
        });
        [-1.75, 1.75].forEach(function (z) {
          b.at(s * w / 2, 0, z, s * Math.PI / 2, function () {
            b.panel("chapelWindow", 0.75, 2, 0, 1.55, 0.04);
          });
        });
      });

      b.at(0, 0, d / 2, 0, function () {
        b.box("ashlar", 1.9, 2.85, 0.34, 0, foot, 0.06);
        b.panel("door", 1.24, 2.5, 0, foot, 0.245);
        b.box("stone", 2.3, 1, 1.1, 0, foot - 1.2, 0.6);
        b.panel("chapelWindow", 0.95, 2.2, 0, foot + 3.35, 0.04);
        kit.lantern(b, site, 1.2, foot + 2.1, d / 2);
      });

      // Bellcote: two piers and a lintel astride the ridge.
      const y = top + roofH - 0.55, z = d / 2 - 0.4;
      // The base goes down past the slope of the roof on both sides.
      b.box("ashlar", 1.5, 1.9, 0.75, 0, y - 1, z);
      [-1, 1].forEach(function (s) { b.box("ashlar", 0.32, 1.25, 0.6, s * 0.56, y + 0.9, z); });
      b.box("ashlar", 1.56, 0.28, 0.75, 0, y + 2.15, z);
      b.lathe("shingles", [[1.12, 0], [0.04, 1.35]], 4,
        { y: y + 2.43, z: z, twist: Math.PI / 4, cap: false, bottom: true });
      b.lathe("iron", [[0.3, 0], [0.18, 0.4], [0.04, 0.5]], 6, { y: y + 1.25, z: z, bottom: true });
      b.box("beam", 0.9, 0.1, 0.1, 0, y + 1.76, z);
      b.box("iron", 0.08, 0.95, 0.08, 0, y + 3.65, z);
      b.box("iron", 0.5, 0.08, 0.08, 0, y + 4.22, z);

      // A few leaning graves along the west wall.
      [[-3.9, 2.4], [-5, 1.2], [-4.1, -0.4], [-5.3, -1.5]].forEach(function (g) {
        const gy = site.ground(g[0], g[1]);
        b.at(g[0], gy - 0.35, g[1], { y: Game.rand(-0.25, 0.25), z: Game.rand(-0.16, 0.16), x: Game.rand(-0.12, 0.1) },
          function () {
            if (Game.rng() < 0.4) {
              b.box("beam", 0.12, 1.35, 0.1, 0, 0, 0);
              b.box("beam", 0.6, 0.12, 0.08, 0, 0.95, 0);
            } else b.box("stone", 0.62, 1.15, 0.18, 0, 0, 0, { taper: 0.85 });
          });
        site.mark("mud", g[0], g[1] + 0.8, 0.35, 0.75, { soft: 0.4, strength: 0.8 });
      });

      site.blockBox(0, 0, w / 2 + 0.55, d / 2 + 0.15);
      site.mark("shade", 0, 0, w / 2 + 0.5, d / 2 + 0.1, { soft: 1.7, strength: 0.78 });
      site.mark("dirt", 0, d / 2 + 1.6, 1.4, 1.6, { soft: 1.4, strength: 0.9, round: true });
    },
  });
})();
