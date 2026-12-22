// Plank barn under heavy thatch, with hay spilling out beside it.
(function () {
  "use strict";
  const kit = Game.kit, V = kit.V;

  Game.defineModel("barn", {
    door: function () { return [0.85, 3]; }, // [x, z] of its door (js/villagers.js)
    label: "Barn", category: "Buildings",
    labRadius: 16, labTargetY: 2.2,
    build: function (b, site) {
      const w = 7, d = 6, foot = 0.35, h = 2.9, top = foot + h, roofH = 3.3;
      b.box("stone", w + 0.24, foot + 1.1, d + 0.24, 0, -1.1, 0, { open: "bottom" });
      b.box("planks", w, h, d, 0, foot, 0, { grain: "y", open: "top bottom" });
      [1, -1].forEach(function (s) {
        kit.gable(b, "planks", w, roofH, top, s * d / 2, s);
        b.box("beam", w + 0.08, 0.24, 0.16, 0, top - 0.12, s * d / 2);
        [-1, 1].forEach(function (sx) {
          b.box("beam", 0.28, h, 0.28, sx * (w / 2 - 0.07), foot, s * (d / 2 - 0.07));
        });
      });
      [-1, 1].forEach(function (sx) {
        b.box("beam", 0.16, 0.2, d, sx * w / 2, foot + 1.3, 0);
      });
      kit.roof(b, {
        tex: "thatch", w: w, d: d, y: top, h: roofH, over: 0.6, thick: 0.38, sag: 0.42,
      });

      b.at(0, 0, d / 2, 0, function () {
        [-1, 1].forEach(function (s) { b.box("beam", 0.24, 2.8, 0.24, s * 1.82, foot, 0.04); });
        b.box("beam", 4, 0.26, 0.28, 0, foot + 2.7, 0.04);
        b.panel("barnDoor", 1.7, 2.7, -0.85, foot, 0.08);
        // The right leaf stands ajar on a black interior.
        b.panel("dark", 1.7, 2.7, 0.85, foot, 0.03);
        b.at(1.7, foot, 0.12, { y: 0.5 }, function () {
          b.box("planksDark", 1.6, 2.68, 0.08, -0.8, 0, 0);
          b.panel("barnDoor", 1.6, 2.68, -0.8, 0, 0.05);
        });
        b.box("beam", 1.2, 1.15, 0.12, 0, top + 0.75, 0);
        b.panel("planksDark", 0.98, 0.93, 0, top + 0.86, 0.08);
        b.box("beam", 0.18, 0.18, 1.2, 0, top + 2.25, 0.5); // hoist arm
        b.box("cloth", 0.04, 0.9, 0.04, 0, top + 1.4, 0.95);
      });

      // Loose hay against the wall and by the doors.
      b.rock("hay", 1.3, 1.05, 0.95, -w / 2 - 0.7, 0.2, 0.9, 0.16);
      b.rock("hay", 0.8, 0.55, 0.8, 2.9, 0.1, d / 2 + 0.7, 0.2);
      // Pitchfork leaning on the jamb.
      b.beam("beam", V(-2.35, 0, d / 2 + 0.5), V(-2.2, 1.75, d / 2 + 0.1), 0.05);

      site.blockBox(0, 0, w / 2 + 0.15, d / 2 + 0.15);
      site.blockCircle(-w / 2 - 0.7, 0.9, 0.8);
      site.mark("shade", 0, 0, w / 2 + 0.1, d / 2 + 0.1, { soft: 1.7, strength: 0.75 });
      site.mark("mud", 0, d / 2 + 1.6, 2.2, 1.2, { soft: 1.2, strength: 0.85, round: true });
    },
  });
})();
