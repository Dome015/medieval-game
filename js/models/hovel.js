// The poor end of a village: a peasant's hovel, and a house that burnt
// down and was left to fall in.
(function () {
  "use strict";
  const kit = Game.kit, V = kit.V;

  // Low daub walls on a few courses of fieldstone, under a heavy thatch
  // that comes down almost to the ground. No chimney: the smoke finds
  // its own way out under the ridge. A woodpile against one end.
  Game.defineModel("hovel", {
    door: function (p) { return [(p.mirror ? 1 : -1) * p.w * 0.18, p.d / 2]; }, // [x, z] of its door (js/villagers.js)
    label: "Hovel", category: "Buildings",
    labRadius: 10, labTargetY: 1.6,
    defaults: { w: 4.6, d: 3.8, h: 1.75, lit: true, wall: "plaster", roof: "thatch", along: false, mirror: false },
    fields: [
      { key: "wall", label: "Walls", type: "select", options: ["plaster", "plasterOchre", "plasterMud", "planksDark", "stone"] },
      { key: "roof", label: "Roof", type: "select", options: ["thatch", "shingles"] },
      { key: "along", label: "Ridge along the front", type: "checkbox" }, { key: "mirror", label: "Mirrored", type: "checkbox" },
      { key: "lit", label: "Lived in", type: "checkbox" },
      { key: "w", label: "Width", type: "number", min: 3, max: 7, step: 0.1 },
      { key: "d", label: "Depth", type: "number", min: 3, max: 6, step: 0.1 },
      { key: "h", label: "Wall height", type: "number", min: 1.6, max: 2.6, step: 0.05 },
    ],
    build: function (b, site, p) {
      const w = p.w, d = p.d, foot = 0.3, h = p.h, top = foot + h, roofH = (p.along ? d : w) * 0.62, m = p.mirror ? -1 : 1;
      const thatch = p.roof === "thatch", daub = p.wall !== "planksDark" && p.wall !== "stone";
      b.shade = Game.rand(0.74, 0.98);
      const clear = function (at) { return function (x0, x1) { return at.every(function (o) { return x1 < o[0] - o[1] || x0 > o[0] + o[1]; }); }; };
      kit.lean(b, foot, 0, 0, Game.rand(-0.09, 0.09), Game.rand(-0.05, 0.05), function () {
        b.box("stone", w + 0.16, foot + 0.9, d + 0.16, 0, -0.9, 0, { open: "bottom" });
        b.box(p.wall, w, h, d, 0, foot, 0, { v0: foot, open: "top bottom", grain: p.wall === "planksDark" ? "y" : undefined });
        if (daub) [[0, 0, d / 2, w, [[-m * w * 0.18, 0.62], [m * w * 0.24, 0.35]]], [Math.PI / 2, w / 2, 0, d, []], [Math.PI, 0, -d / 2, w, []], [-Math.PI / 2, -w / 2, 0, d, []]].forEach(function (s) {
          b.at(s[1], 0, s[2], s[0], function () { kit.weather(b, s[3] - 0.2, foot, h, clear(s[4]), true); });
        });
        // Corner posts, and one tie beam showing at each gable.
        [-1, 1].forEach(function (sx) {
          [-1, 1].forEach(function (sz) {
            b.box("beam", 0.2, h, 0.2, sx * (w / 2 - 0.04), foot, sz * (d / 2 - 0.04));
          });
        });
        [-1, 1].forEach(function (sz) {
          b.box("beam", w + 0.1, 0.18, 0.14, 0, top - 0.1, sz * d / 2);
          if (p.along) b.box("beam", 0.14, 0.18, d, sz * w / 2, top - 0.1, 0);
        });

        kit.roofEither(b, {
          tex: p.roof, w: w, d: d, y: top, h: roofH, over: (thatch ? 0.75 : 0.5) * (p.along ? 0.75 : 1), thick: thatch ? 0.4 : 0.13,
          sag: Game.rand(0.3, 0.5), edge: thatch ? "thatch" : "beam",
        }, daub ? p.wall : "planksDark", { v: 0.6 - top }, p.along);

        // A low door off to one side, and one small shuttered hole.
        b.at(0, 0, d / 2, 0, function () {
          kit.door(b, -m * w * 0.18, foot, 0.85, 1.5);
          kit.window(b, p.lit ? "windowLit" : "windowDark", m * w * 0.24, foot + 0.75, 0.45, 0.42);
          b.box("stone", 1.1, 0.5, 0.6, -m * w * 0.18, foot - 0.45, 0.35); // the step
        });

        // Firewood stacked against the end by the door, under the eaves.
        b.at(m * (-w / 2 - 0.35), 0, 0, Math.PI / 2, function () {
          b.box("logs", d * 0.7, 0.85, 0.5, 0, 0, 0, { open: "bottom" });
        });
        if (p.lit) site.emit("smoke", p.along ? w * 0.3 * m : w * 0.1, top + roofH - 0.1, 0);
      });

      site.blockBox(0, 0, w / 2 + 0.15, d / 2 + 0.15);
      site.blockBox(m * (-w / 2 - 0.35), 0, 0.3, d * 0.35);
      site.mark("shade", 0, 0, w / 2 + 0.3, d / 2 + 0.3, { soft: 1.3, strength: 0.7 });
      site.mark("mud", -m * w * 0.18, d / 2 + 0.9, 0.9, 0.7, { soft: 0.8, strength: 0.9, round: true });
    },
  });

  // Four stone walls broken off at different heights, door and window
  // holes, a lone chimney still standing, charred beams fallen across,
  // and rubble heaped inside.
  Game.defineModel("ruin", {
    label: "Ruin", category: "Buildings",
    labRadius: 11, labTargetY: 1.4,
    defaults: { w: 6, d: 5 },
    fields: [
      { key: "w", label: "Width", type: "number", min: 3.5, max: 10, step: 0.1 },
      { key: "d", label: "Depth", type: "number", min: 3.5, max: 9, step: 0.1 },
    ],
    build: function (b, site, p) {
      const w = p.w, d = p.d, t = 0.5;
      b.grime = { from: 0, to: 2.4, dark: 0.6 };
      // A wall from a to b (local x along it), broken into stretches of
      // different heights; `holes` are [from, to] spans left open.
      function wall(len, holes) {
        const parts = 4;
        let x = -len / 2;
        for (let i = 0; i < parts; i++) {
          const x1 = i === parts - 1 ? len / 2 : x + len / parts * Game.rand(0.7, 1.3);
          const hole = holes.some(function (hh) { return (x + x1) / 2 > hh[0] && (x + x1) / 2 < hh[1]; });
          const hgt = hole ? Game.rand(0.15, 0.4) : Game.rand(0.6, 2.6);
          b.box("stone", x1 - x, hgt + 0.5, t, (x + x1) / 2, -0.5, 0, { open: "bottom", taper: hole ? 1 : 0.97 });
          x = x1;
        }
      }
      b.at(0, 0, d / 2, 0, function () { wall(w, [[-w * 0.15, w * 0.1]]); });            // the doorway
      b.at(0, 0, -d / 2, 0, function () { wall(w, []); });
      b.at(w / 2, 0, 0, Math.PI / 2, function () { wall(d - t * 2, [[-0.3, 0.6]]); });  // a window gone
      b.at(-w / 2, 0, 0, Math.PI / 2, function () { wall(d - t * 2, []); });

      // The chimney outlived the rest.
      const cx = -w / 2 + 0.55, cz = -d / 2 + 0.55, ch = Game.rand(3.6, 4.6);
      b.box("stone", 0.8, ch + 0.5, 0.8, cx, -0.5, cz, { open: "bottom", taper: 0.85 });
      b.box("dark", 0.36, 0.05, 0.36, cx, ch - 0.02, cz);

      // Charred beams: one leaning on a wall, two fallen inside.
      b.tinted(0.45, function () {
        b.beam("beam", V(w * 0.3, 0, -d * 0.25), V(w / 2 - 0.1, Game.rand(1.4, 2), d * 0.1), 0.22);
        b.beam("beam", V(-w * 0.3, 0.12, d * 0.05), V(w * 0.25, 0.25, -d * 0.2), 0.2);
        b.beam("beam", V(-w * 0.1, 0.1, d * 0.3), V(w * 0.05, 0.75, -d * 0.35), 0.18);
      });
      // Rubble heaped against the walls.
      for (let i = 0; i < 3; i++) {
        const a = Game.rng() * 6.28;
        b.rock("rock", Game.rand(0.5, 0.9), Game.rand(0.25, 0.4), Game.rand(0.5, 0.8),
          Math.sin(a) * w * 0.28, 0, Math.cos(a) * d * 0.28, 0.3, true);
      }

      [[0, d / 2, w / 2, t / 2], [0, -d / 2, w / 2, t / 2], [w / 2, 0, t / 2, d / 2], [-w / 2, 0, t / 2, d / 2]]
        .forEach(function (c) { site.blockBox(c[0], c[1], c[2] + 0.05, c[3] + 0.05); });
      site.blockBox(cx, cz, 0.45, 0.45);
      site.mark("shade", 0, 0, w / 2 + 0.2, d / 2 + 0.2, { soft: 1.6, strength: 0.6 });
      site.mark("mud", 0, 0, w / 2 - 0.4, d / 2 - 0.4, { soft: 1, strength: 0.7 });
    },
  });
})();
