// ------------------------------------------------------------------
// More of what stands about in a town: fires for the night, a conduit,
// casks, dung, notices, broken carts, hides, a beggar's shelter, poles
// round a wall being mended, the archers' butts, the gallows.
// (Stalls, lanterns, gardens and the like: js/models/market.js.)
// ------------------------------------------------------------------
(function () {
  "use strict";
  const kit = Game.kit, V = kit.V, rand = Game.rand;

  Game.defineModel("brazier", {
    label: "Brazier", category: "Props", labRadius: 5, labTargetY: 0.7,
    build: function (b, site) {
      b.grime = { from: 0, to: 0.9, dark: 0.6 };
      kit.brazier(b, site, 0, 0);
      for (let i = 0; i < 3; i++) kit.log(b, 0.08, rand(0.5, 0.7), 0.75 + rand(-0.05, 0.05), 0.07 + (i === 2 ? 0.14 : 0), -0.1 + i * 0.16 - (i === 2 ? 0.24 : 0), rand(-0.2, 0.2));
      site.mark("mud", 0, 0, 1, 1, { soft: 0.9, strength: 0.8, round: true });
    },
  });

  // Water led in from a spring by whoever built the walls, and still running.
  Game.defineModel("conduit", {
    label: "Conduit", category: "Props", labRadius: 11, labTargetY: 1.7,
    visits: [[2.6, 0.7], [-2.5, 1], [0.4, -2.7]],
    build: function (b, site) {
      const T = Math.PI / 8;
      b.grime = { from: 0, to: 2.4, dark: 0.45 };
      b.lathe("stone", [[2.35, -0.6], [2.3, 0.18], [1.9, 0.2]], 8, { twist: T });
      b.lathe("ashlar", [[1.85, 0.1], [1.8, 0.85], [1.5, 0.85], [1.45, 0.5]], 8, { twist: T, cap: "water" });
      kit.lean(b, 0, 0, 0, 0.03, -0.02, function () {
        b.lathe("ashlar", [[0.62, 0.3], [0.55, 1.7], [0.72, 1.78], [0.7, 1.95]], 8, { twist: T });
        b.lathe("stone", [[0.62, 1.95], [0.5, 2.5], [0.2, 3.4], [0.08, 3.5]], 8, { twist: T });
        b.box("iron", 0.07, 0.6, 0.07, 0, 3.45, 0);
        for (let i = 0; i < 4; i++) b.at(0, 0, 0, i * Math.PI / 2, function () {
          b.box("stone", 0.34, 0.36, 0.3, 0, 1.12, 0.6);
          b.panel("dark", 0.14, 0.12, 0, 1.2, 0.76);
          if (i !== 2) b.beam("water", V(0, 1.22, 0.74), V(0, 0.5, 1.05), 0.06);
        });
      });
      for (let i = 0; i < 8; i++) b.at(0, 0, 0, i * Math.PI / 4, function () { b.panel("filth", 1.35, rand(0.3, 0.6), 0, 0.15, 1.72); });
      site.blockCircle(0, 0, 1.95);
      site.mark("shade", 0, 0, 2.3, 2.3, { soft: 0.9, strength: 0.7, round: true });
      site.mark("mud", 0, 0, 2.9, 2.9, { soft: 1.5, strength: 0.9, round: true });
    },
  });

  Game.defineModel("casks", {
    label: "Stacked casks", category: "Props", labRadius: 6, labTargetY: 0.7,
    build: function (b, site) {
      b.grime = { from: 0, to: 1.4, dark: 0.55 };
      const cask = function (x, y, z) { b.at(x, y, z + rand(-0.08, 0.08), { x: Math.PI / 2, y: rand(-0.05, 0.05) }, function () { b.lathe("barrel", [[0.3, -0.5], [0.39, 0], [0.3, 0.5]], 8, { cap: "planksDark", bottom: true, twist: rand(0, 1) }); }); };
      [-0.35, 0.35].forEach(function (z) { b.box("beam", 2.5, 0.16, 0.14, 0, -0.1, z); });
      [-0.82, 0, 0.82].forEach(function (x) { cask(x, 0.42, 0); });
      cask(-0.41, 1.1, 0);
      if (Game.rng() < 0.6) cask(0.41, 1.1, 0);
      site.blockBox(0, 0, 1.25, 0.55);
      site.mark("shade", 0, 0, 1.2, 0.5, { soft: 0.6, strength: 0.7 });
    },
  });

  Game.defineModel("dungheap", {
    label: "Dungheap", category: "Props", labRadius: 6, labTargetY: 0.4,
    build: function (b, site) {
      b.grime = { from: 0, to: 0.9, dark: 0.6 };
      const g = site.ground(0, 0);
      b.tinted(0.5, function () { b.rock("hay", 1.15, 0.62, 0.95, 0, g + 0.1, 0, 0.18); b.rock("hay", 0.7, 0.4, 0.6, 0.8, g + 0.05, 0.4, 0.2); });
      b.beam("bark", V(-0.2, g + 0.4, 0.1), V(-0.75, g + 1.9, 0.35), 0.05);
      [-0.1, 0, 0.1].forEach(function (x) { b.beam("iron", V(-0.15 + x, g + 0.62, 0.05), V(-0.05 + x, g + 0.3, 0), 0.025); });
      site.blockCircle(0.1, 0.1, 1.05);
      site.mark("mud", 0.1, 0.2, 1.6, 1.4, { soft: 1.2, strength: 1, round: true });
    },
  });

  // What the reeve wants known, and what others think of it.
  Game.defineModel("noticeboard", {
    label: "Notice board", category: "Props", labRadius: 6, labTargetY: 1.2,
    visits: [[0.1, 1.3]],
    build: function (b, site) {
      b.at(0, 0, 0, { z: rand(-0.06, 0.06), x: -0.04 }, function () {
        [-0.8, 0.8].forEach(function (x) { b.box("beam", 0.15, 2.8, 0.15, x, -0.5, 0); });
        b.box("planksDark", 1.55, 1.05, 0.07, 0, 0.95, 0, { grain: "x" });
        b.at(0, 2.2, 0, Math.PI / 2, function () { kit.roof(b, { tex: "shingles", w: 0.5, d: 1.8, y: 0, h: 0.3, over: 0.15, thick: 0.06, edge: "beam" }); });
        for (let i = 0; i < 6; i++) b.at(-0.55 + (i % 3) * 0.5 + rand(-0.06, 0.06), 1.05 + Math.floor(i / 3) * 0.46 + rand(-0.05, 0.05), 0.04 + i * 0.002, { z: rand(-0.22, 0.22) }, function () { if (Game.rng() < 0.85) b.panel("notice", 0.32, 0.4, 0, 0, 0); });
      });
      site.blockBox(0, 0, 0.9, 0.12);
      site.mark("shade", 0, 0, 0.8, 0.1, { soft: 0.4, strength: 0.5 });
      site.mark("mud", 0, 0.9, 0.9, 0.6, { soft: 0.8, strength: 0.8, round: true });
    },
  });

  Game.defineModel("brokencart", {
    label: "Broken cart", category: "Props", labRadius: 8, labTargetY: 0.6,
    build: function (b, site) {
      b.grime = { from: 0, to: 1, dark: 0.6 };
      b.shade = 0.85;
      const r = 0.66;
      b.at(0, 0.3, 0, { z: 0.3, x: 0.1 }, function () {
        b.box("planks", 1.5, 0.1, 2.3, 0, 0.1, 0, { grain: "z" });
        b.box("beam", 1.95, 0.12, 0.12, 0, 0, 0.1);
        [-1, 1].forEach(function (s) { b.box("beam", 0.12, 0.14, 2.6, s * 0.6, -0.02, 0); });
        b.box("planks", 0.06, 0.42, 2.2, 0.72, 0.2, 0);
        b.box("planks", 0.06, 0.4, 1.1, -0.72, 0.2, -0.5);
        b.beam("beam", V(0.6, 0.05, 1), V(0.5, 0.1, 2.7), 0.1);
        b.beam("beam", V(-0.6, 0.05, 1), V(-0.62, -0.05, 1.6), 0.1);
        b.at(1, 0.06, 0.1, Math.PI / 2, function () { kit.wheel(b, r); });
      });
      b.at(-1.6, 0.1, 0.8, { x: -Math.PI / 2 + 0.12, z: 0.4 }, function () { kit.wheel(b, r); }); // the other one
      site.blockBox(0, 0, 0.95, 1.2);
      site.mark("shade", 0, 0, 0.9, 1.2, { soft: 0.7, strength: 0.7 });
      site.mark("mud", -0.4, 0.2, 1.5, 1.5, { soft: 1, strength: 0.7, round: true });
    },
  });

  Game.defineModel("hitchrail", {
    label: "Hitching rail", category: "Props", labRadius: 7, labTargetY: 0.7,
    build: function (b, site) {
      [-1.5, 0, 1.5].forEach(function (x) { b.at(x, 0, 0, { z: rand(-0.07, 0.07), x: rand(-0.05, 0.05) }, function () { b.box("beam", 0.17, 1.65, 0.17, 0, -0.55, 0, { taper: 0.9 }); }); });
      b.beam("bark", V(-1.75, 0.94, 0.02), V(1.75, 1, -0.02), 0.13);
      b.rock("hay", 0.5, 0.16, 0.35, -0.6, 0.04, -0.6, 0.2);
      site.blockBox(0, 0, 1.6, 0.12);
      site.mark("mud", 0, 0.5, 1.8, 1, { soft: 1.1, strength: 0.95 });
    },
  });

  // Skins laced into frames to dry.
  Game.defineModel("hiderack", {
    label: "Hides drying", category: "Props", labRadius: 7, labTargetY: 1,
    build: function (b, site) {
      b.grime = { from: 0, to: 1.6, dark: 0.65 };
      [-0.95, 0.95].forEach(function (x, i) {
        b.at(x, 0, 0, { y: rand(-0.15, 0.15), x: -0.16, z: rand(-0.04, 0.04) }, function () {
          [-0.75, 0.75].forEach(function (s) { b.box("bark", 0.09, 2.5, 0.09, s, -0.3, 0); });
          [0.3, 1.95].forEach(function (y) { b.box("bark", 1.7, 0.08, 0.08, 0, y, 0.02, { grain: "x" }); });
          b.beam("bark", V(0, 1.9, 0), V(0, -0.2, -0.85), 0.08);
          b.tinted(i ? 0.8 : 1.05, function () { // four legs and a belly
            const p = [[-0.55, 0.42], [-0.3, 0.6], [0.3, 0.55], [0.56, 0.4], [0.42, 0.95], [0.4, 1.4], [0.6, 1.82], [0.15, 1.72], [-0.2, 1.75], [-0.58, 1.84], [-0.42, 1.35], [-0.45, 0.9]];
            for (let k = 0; k < p.length; k++) { const q = p[(k + 1) % p.length]; b.tri("leather", V(0, 1.1, 0.03), V(p[k][0], p[k][1], 0.03), V(q[0], q[1], 0.03), { double: true }); }
          });
          [[-0.55, 0.42, -0.75, 0.3], [0.56, 0.4, 0.75, 0.3], [0.6, 1.82, 0.75, 1.95], [-0.58, 1.84, -0.75, 1.95]].forEach(function (q) { b.beam("sack", V(q[0], q[1], 0.03), V(q[2], q[3], 0.03), 0.02); });
        });
      });
      site.blockBox(0, -0.1, 1.8, 0.35);
      site.mark("mud", 0, 0.1, 1.8, 0.8, { soft: 0.9, strength: 0.85 });
    },
  });

  // Somebody lives here: sacking over sticks against a wall (at -z).
  Game.defineModel("shelter", {
    label: "Beggar's shelter", category: "Props", labRadius: 6, labTargetY: 0.7,
    build: function (b, site) {
      b.grime = { from: 0, to: 1.5, dark: 0.55 };
      b.shade = 0.8;
      const y0 = 1.65, y1 = 0.85, z0 = -0.75, z1 = 0.75, sag = 0.14;
      [[-1.05, -0.1], [1, 0.08]].forEach(function (p) { b.beam("bark", V(p[0], -0.3, z1), V(p[0] + p[1], y1 + 0.06, z1), 0.07); b.beam("bark", V(p[0], -0.3, z0), V(p[0], y0 + 0.05, z0), 0.07); });
      const x = [-1.15, -0.4, 0.4, 1.12];
      for (let i = 0; i < 3; i++) {
        const s0 = i ? sag : 0, s1 = i < 2 ? sag : 0;
        b.quad(i === 1 ? "canvas" : "sack", V(x[i], y1 - s0, z1 + 0.1), V(x[i + 1], y1 - s1, z1 + 0.1), V(x[i + 1], y0 - s1 * 0.5, z0), V(x[i], y0 - s0 * 0.5, z0), { double: true });
      }
      b.quad("sack", V(-1.15, 0.02, z0), V(-1.12, 0.05, z1), V(-1.15, y1, z1 + 0.05), V(-1.15, y0, z0), { double: true });
      b.tinted(0.7, function () { b.rock("hay", 0.95, 0.14, 0.5, 0, 0.05, -0.2, 0.15); });
      b.at(-0.2, 0.14, -0.2, 0.1, function () { b.rock("sack", 0.65, 0.13, 0.32, 0, 0, 0, 0.18); });
      b.lathe("clay", [[0.05, 0], [0.12, 0.09]], 7, { x: 0.85, z: 1, cap: "dark" });
      site.blockBox(0, 0, 1.15, 0.8);
      site.mark("mud", 0, 0.3, 1.3, 1.1, { soft: 0.9, strength: 0.9 });
      site.mark("shade", 0, 0, 1.1, 0.7, { soft: 0.5, strength: 0.7 });
    },
  });

  // Poles, planks and good intentions, against a wall at -z.
  Game.defineModel("scaffold", {
    label: "Scaffold", category: "Props", labRadius: 10, labTargetY: 2,
    build: function (b, site) {
      b.grime = { from: 0, to: 2.5, dark: 0.65 };
      [-2, 0, 2].forEach(function (x) {
        [-0.6, 0.6].forEach(function (z) { b.beam("bark", V(x + rand(-0.08, 0.08), -0.5, z), V(x + rand(-0.12, 0.12), rand(4.3, 5), z), 0.12); });
        [1.9, 3.6].forEach(function (y) { b.box("bark", 0.09, 0.09, 1.6, x, y, 0, { grain: "z" }); });
      });
      [1.9, 3.6].forEach(function (y, i) {
        [-0.6, 0.6].forEach(function (z) { b.box("bark", 4.5, 0.09, 0.09, rand(-0.1, 0.1), y - 0.1, z, { grain: "x" }); });
        [-0.36, 0, 0.36].forEach(function (z) { if (!i || z) b.at(0, y + 0.08, z, { y: rand(-0.02, 0.02) }, function () { b.box("planks", 4.3, 0.05, 0.3, rand(-0.2, 0.2), 0, 0, { grain: "x" }); }); });
      });
      b.beam("bark", V(-2, 0.1, 0.64), V(2, 3.5, 0.64), 0.08);
      [-0.22, 0.22].forEach(function (x) { b.beam("bark", V(1.2 + x, -0.1, 1.5), V(1.2 + x, 2.6, 0.66), 0.07); });
      for (let i = 1; i < 7; i++) b.box("bark", 0.5, 0.05, 0.05, 1.2, i * 0.37 - 0.1, 1.5 - i * 0.115);
      for (let i = 0; i < 4; i++) b.rock("stone", 0.22, 0.16, 0.2, -1.4 + i * 0.4, 2.12, rand(-0.2, 0.2), 0.2, true);
      for (let i = 0; i < 5; i++) { const x = -1.6 + rand(-0.6, 0.6), z = 1.3 + rand(-0.3, 0.4); b.rock("stone", rand(0.2, 0.34), 0.22, 0.26, x, site.ground(x, z) + 0.06, z, 0.25, true); }
      site.blockBox(0, 0, 2.2, 0.75);
      site.blockCircle(-1.6, 1.4, 0.7);
      site.mark("dirt", 0, 0.4, 2.6, 1.6, { soft: 1.2, strength: 0.9 });
    },
  });

  Game.defineModel("butts", {
    label: "Archery butts", category: "Props", labRadius: 10, labTargetY: 1,
    build: function (b, site) {
      [-2.2, 0, 2.2].forEach(function (x, i) {
        const g = site.ground(x, 0);
        b.at(x, g, rand(-0.2, 0.2), { x: -0.2, z: rand(-0.06, 0.06) }, function () {
          [-0.45, 0.45].forEach(function (s) { b.beam("bark", V(s * 1.2, -0.3, 0), V(s * 0.5, 1.9, 0), 0.1); });
          b.beam("bark", V(0, 1.7, 0), V(0, -0.2, -1.1), 0.09);
          b.at(0, 1.05, 0.08, { x: Math.PI / 2 }, function () { b.lathe("hay", [[0.62, 0], [0.62, 0.2]], 12, { bottom: true }); });
          b.panel("clothMadder", 0.24, 0.24, 0, 0.93, 0.3);
          for (let k = 0; k < i + 1; k++) { const u = rand(-0.4, 0.4), v = 1.05 + rand(-0.4, 0.4); b.beam("bark", V(u, v, 0.22), V(u + rand(-0.08, 0.08), v + 0.1, 0.85), 0.022); b.panel("cloth", 0.06, 0.1, u, v + 0.03, 0.84); }
        });
        site.blockCircle(x, 0, 0.6);
        site.mark("shade", x, 0, 0.5, 0.4, { soft: 0.6, strength: 0.6, round: true });
      });
      site.mark("dirt", 0, 1.4, 2.8, 1.2, { soft: 1.6, strength: 0.7 });
    },
  });

  // Outside the walls, by the road, where nobody can miss it.
  Game.defineModel("gallows", {
    label: "Gallows", category: "Landmarks", labRadius: 13, labTargetY: 2.4,
    build: function (b, site) {
      b.grime = { from: 0, to: 4, dark: 0.55 };
      b.box("planksDark", 4.2, 0.12, 2.4, 0, 1.2, 0, { grain: "x" });
      [-1.9, 0, 1.9].forEach(function (x) { [-1, 1].forEach(function (z) { b.box("beam", 0.2, 1.8, 0.2, x, -0.6, z); }); });
      [-1, 1].forEach(function (z) { b.box("beam", 4.3, 0.18, 0.14, 0, 1.02, z * 1.08); b.beam("beam", V(-1.8, 0.1, z), V(0, 1.1, z), 0.1); });
      kit.lean(b, 0, 0, 0, 0.03, 0, function () {
        [-1.7, 1.7].forEach(function (x, i) {
          b.box("beam", 0.26, 5.1, 0.26, x, -0.6, 0);
          b.beam("beam", V(x, 3.6, 0), V(x + (i ? -0.8 : 0.8), 4.4, 0), 0.16);
        });
        b.box("beam", 4.3, 0.26, 0.26, 0.05, 4.4, 0);
        [-0.7, 0.65].forEach(function (x, i) { // the ropes
          const l = i ? 1.15 : 0.95;
          b.box("sack", 0.05, l, 0.05, x, 4.42 - l, 0);
          for (let k = 0; k < 8; k++) { const a = k / 8 * Math.PI * 2, c = (k + 1) / 8 * Math.PI * 2, y = 4.22 - l; b.beam("sack", V(x + Math.sin(a) * 0.15, y + Math.cos(a) * 0.2, 0), V(x + Math.sin(c) * 0.15, y + Math.cos(c) * 0.2, 0), 0.045); }
        });
      });
      for (let i = 0; i < 5; i++) b.box("planksDark", 1, 0.07, 0.3, 0, 0.2 + i * 0.21, 2.5 - i * 0.27, { grain: "x" });
      [-0.5, 0.5].forEach(function (x) { b.beam("beam", V(x, 0, 2.7), V(x, 1.15, 1.25), 0.1); });
      site.blockBox(0, 0, 2.2, 1.3);
      site.blockBox(0, 1.9, 0.6, 0.9);
      site.mark("shade", 0, 0, 2, 1.1, { soft: 0.9, strength: 0.75 });
      site.mark("dirt", 0, 1.6, 2.6, 2.2, { soft: 1.8, strength: 0.8, round: true });
    },
  });
})();
