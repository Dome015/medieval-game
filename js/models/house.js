// Timber-framed house: daub walls on a fieldstone footing, with a
// sagging thatch or shingle roof. Windows are lit or dark.
(function () {
  "use strict";
  const kit = Game.kit, V = kit.V;

  Game.defineModel("house", {
    door: function (p) { return [0, p.d / 2]; }, // [x, z] of its door (js/villagers.js)
    label: "House", category: "Buildings",
    labRadius: 14, labTargetY: 2.2,
    defaults: { w: 6, d: 5, wallH: 3, roofH: 2.4, roof: "thatch", wall: "plaster", along: false, mirror: false, lit: true },
    fields: [
      { key: "roof", label: "Roof", type: "select", options: ["thatch", "shingles", "tiles"] },
      { key: "wall", label: "Walls", type: "select", options: ["plaster", "plasterOchre", "plasterMud"] },
      { key: "along", label: "Ridge along the front", type: "checkbox" }, { key: "mirror", label: "Mirrored", type: "checkbox" },
      { key: "lit", label: "Lit windows", type: "checkbox" },
      { key: "w", label: "Width", type: "number", min: 3.5, max: 10, step: 0.1 },
      { key: "d", label: "Depth", type: "number", min: 3.5, max: 9, step: 0.1 },
      { key: "wallH", label: "Wall height", type: "number", min: 2.2, max: 5, step: 0.1 },
      { key: "roofH", label: "Roof height", type: "number", min: 1.4, max: 4.5, step: 0.1 },
    ],
    build: function (b, site, p) {
      const w = p.w, d = p.d, h = p.wallH, foot = 0.42, top = foot + h, m = p.mirror ? -1 : 1;
      const thatch = p.roof === "thatch";
      const roofH = p.roofH * (thatch ? 1.25 : 1.15); // steep, to shed snow
      const glass = p.lit ? "windowLit" : "windowDark";

      // The whole frame has gone over, some more than others.
      b.shade = Game.rand(0.78, 1);
      const clear = function (at) { return function (x0, x1) { return at.every(function (o) { return x1 < o[0] - o[1] || x0 > o[0] + o[1]; }); }; };
      kit.lean(b, foot, 0, 0, Game.rand(-0.07, 0.07), Game.rand(-0.045, 0.045), function () {
        b.box("stone", w + 0.24, foot + 1.1, d + 0.24, 0, -1.1, 0, { open: "bottom" });
        b.box(p.wall, w, h, d, 0, foot, 0, { v0: foot, open: "top bottom" });

        // Frame: posts at the corners, rails, one brace per wall end.
        [-1, 1].forEach(function (sx) {
          [-1, 1].forEach(function (sz) {
            b.box("beam", 0.26, h, 0.26, sx * (w / 2 - 0.06), foot, sz * (d / 2 - 0.06));
          });
          b.box("beam", 0.14, 0.2, d, sx * w / 2, top - 0.2, 0);
        });
        [-1, 1].forEach(function (sz) {
          const z = sz * d / 2;
          b.box("beam", w + 0.06, 0.24, 0.16, 0, top - 0.12, z);
          if (!p.along) b.box("beam", 0.18, roofH - 0.1, 0.14, 0, top, z); // king post
          [-1, 1].forEach(function (sx) {
            if (!p.along) b.beam("beam", V(sx * w * 0.3, top + 0.05, z), V(sx * 0.05, top + roofH * 0.52, z), 0.14);
            b.beam("beam", V(sx * (w / 2 - 0.1), foot + h * 0.42, z),
              V(sx * (w / 2 - h * 0.34), top - 0.08, z), 0.13);
          });
          if (sz < 0) b.box("beam", 0.18, h, 0.14, 0, foot, z);
        });

        if (p.along) b.at(0, 0, 0, Math.PI / 2, function () { [1, -1].forEach(function (s) { kit.gableFrame(b, d, roofH, top, s * w / 2); }); });
        kit.roofEither(b, {
          tex: p.roof, w: w, d: d, y: top, h: roofH,
          over: 0.5, thick: thatch ? 0.34 : 0.12, sag: Game.rand(0.28, 0.55),
          edge: thatch ? "thatch" : "beam",
        }, p.wall, { v: 0.6 - top }, p.along);

        [[0, 0, d / 2, w, [[0, 0.75], [-w * 0.31, 0.5], [w * 0.31, 0.5]]], [Math.PI / 2, w / 2, 0, d, [[0, 0.5]]], [Math.PI, 0, -d / 2, w, [[0, 0.1]]], [-Math.PI / 2, -w / 2, 0, d, [[0.4, 0.5]]]].forEach(function (s) {
          b.at(s[1], 0, s[2], s[0], function () { kit.weather(b, s[3] - 0.3, foot, h, clear(s[4]), true); });
        });

        // Front: door and two windows. Sides: one window each.
        const wy = foot + h * 0.42;
        b.at(0, 0, d / 2, 0, function () {
          kit.door(b, 0, foot, 1, 2);
          b.box("stone", 1.9, 1, 0.9, 0, foot - 1.2, 0.5);
          kit.window(b, glass, -w * 0.31, wy, 0.72, 0.84);
          kit.window(b, glass, w * 0.31, wy, 0.72, 0.84);
          if (p.lit) kit.lantern(b, site, m * 0.86, foot + 1.75, d / 2);
        });
        b.at(w / 2, 0, 0, Math.PI / 2, function () { kit.window(b, glass, 0, wy, 0.72, 0.84); });
        b.at(-w / 2, 0, 0, -Math.PI / 2, function () { kit.window(b, "windowDark", 0.4, wy, 0.72, 0.84); });

        // Chimney stack.
        const cx = m * w * 0.27, cz = -d * 0.16, cTop = top + roofH + 0.75;
        b.box("stone", 0.72, cTop - top + 0.4, 0.72, cx, top - 0.4, cz, { open: "bottom", taper: 0.9 });
        b.box("stone", 0.84, 0.16, 0.84, cx, cTop, cz);
        b.box("dark", 0.4, 0.06, 0.4, cx, cTop + 0.13, cz);
        if (p.lit) site.emit("smoke", cx, cTop + 0.2, cz);
      });

      site.blockBox(0, 0, w / 2 + 0.15, d / 2 + 0.15);
      site.mark("shade", 0, 0, w / 2 + 0.1, d / 2 + 0.1, { soft: 1.5, strength: 0.72 });
      site.mark("mud", 0, d / 2 + 1, 1, 0.8, { soft: 0.9, strength: 0.9, round: true });
      site.mark("dirt", 0, d / 2 + 1.4, 1.7, 1.6, { soft: 1.6, strength: 0.9, round: true });
    },
  });
})();
