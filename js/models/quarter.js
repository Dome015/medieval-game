// ------------------------------------------------------------------
// What a village grows once it is a town: the parish church, the lord's
// keep, rows of cottages under one wall, warehouses, stables, a tanner's
// yard, a potter's kiln, and houses built right over a lane.
// (Timber framing and the like: js/models/town.js.)
// ------------------------------------------------------------------
(function () {
  "use strict";
  const kit = Game.kit, V = kit.V, rand = Game.rand;
  const WALLS = ["plaster", "plasterOchre", "plasterMud"], ROOFS = ["thatch", "shingles", "tiles"];
  const wallField = { key: "wall", label: "Walls", type: "select", options: WALLS };
  const roofField = { key: "roof", label: "Roof", type: "select", options: ROOFS };
  const litField = { key: "lit", label: "Lived in", type: "checkbox" };
  const none = function () { return true; };
  // The four sides of a w x d block: fn(length) draws one, its wall at z = 0.
  const sides = function (b, w, d, fn) {
    [[0, 0, d / 2, w], [Math.PI / 2, w / 2, 0, d], [Math.PI, 0, -d / 2, w], [-Math.PI / 2, -w / 2, 0, d]].forEach(function (s, i) {
      b.at(s[1], 0, s[2], s[0], function () { fn(s[3], i); });
    });
  };
  // Slimy at the foot, as old masonry is.
  const weathered = function (b, len, y, h) {
    for (let x = -len / 2; x < len / 2 - 0.4; x += 2) { const s = Math.min(2, len / 2 - x); b.panel("filth", s, rand(0.8, 1.7), x + s / 2, y, 0.045); }
  };
  // Battlements round a w x d top at height y, some gone.
  const battlements = function (b, w, d, y, gone) {
    sides(b, w, d, function (len) {
      const n = Math.max(2, Math.round(len / 1.5)), step = len / n;
      for (let i = 0; i < n; i++) if (Game.rng() > gone) {
        b.at(-len / 2 + (i + 0.5) * step, y - 0.05, -0.24, { z: rand(-0.05, 0.05) }, function () { b.box("stone", step * 0.56, rand(0.45, 0.95), 0.44, 0, 0, 0, { taper: 0.95 }); });
      }
    });
  };

  // ---- The church ------------------------------------------------------
  // Begun by people with more money than those who had to finish it: a
  // big west tower whose spire was never built, or has come down.
  Game.defineModel("church", {
    label: "Parish church", category: "Landmarks",
    labRadius: 34, labTargetY: 6,
    door: function () { return [0, 12.2]; },
    visits: [[1.6, 14.4], [-1.8, 14.2]],
    build: function (b, site) {
      const w = 7.4, foot = 0.5, h = 5.4, top = foot + h, rh = 5.2, z0 = -4.4, z1 = 7.4;
      const mid = (z0 + z1) / 2, d = z1 - z0;
      b.grime = { from: 0, to: 6, dark: 0.45 };
      b.shade = 0.92;
      // The nave.
      b.box("ashlar", w + 0.5, foot + 1.6, d + 0.4, 0, -1.6, mid, { open: "bottom" });
      b.box("ashlar", w, h, d, 0, foot, mid, { open: "top bottom" });
      kit.gable(b, "ashlar", w, rh, top, z0, -1);
      b.at(0, 0, mid, 0, function () { kit.roof(b, { tex: "shingles", w: w, d: d, y: top, h: rh, over: 0.4, thick: 0.15, sag: 0.35, edge: "beam" }); });
      [-1, 1].forEach(function (s) {
        for (let i = 0; i < 5; i++) {
          const z = z0 + 0.4 + i * (d - 0.8) / 4;
          b.box("stone", 1.3, 4.7, 0.75, s * (w / 2 + 0.2), -0.6, z, { taper: 0.55 });
          site.blockBox(s * (w / 2 + 0.4), z, 0.5, 0.4);
        }
        b.at(s * w / 2, 0, mid, s * Math.PI / 2, function () {
          weathered(b, d, 0.3, h);
          for (let i = 0; i < 4; i++) {
            const x = -d / 2 + 0.4 + (i + 0.5) * (d - 0.8) / 4;
            b.box("stone", 1.35, 3.35, 0.16, x, 1.65, 0);
            b.panel("churchWindow", 1.05, 3, x, 1.85, 0.1);
          }
        });
      });
      // The chancel, lower and older.
      const cw = 5, cd = 4.6, cz = z0 - cd / 2, ch = 3.6;
      b.box("stone", cw + 0.3, foot + 1.6, cd + 0.2, 0, -1.6, cz, { open: "bottom" });
      b.box("stone", cw, ch, cd, 0, foot, cz, { open: "top bottom" });
      kit.gable(b, "stone", cw, 3.3, foot + ch, cz - cd / 2, -1);
      b.at(0, 0, cz + 0.2, 0, function () { kit.roof(b, { tex: "tiles", w: cw, d: cd - 0.4, y: foot + ch, h: 3.3, over: 0.35, thick: 0.13, sag: 0.25, edge: "beam" }); });
      b.at(0, 0, cz - cd / 2, Math.PI, function () { weathered(b, cw, 0.2, ch); b.box("ashlar", 1.9, 3.2, 0.14, 0, 1.6, 0); b.panel("churchWindow", 1.5, 2.8, 0, 1.8, 0.09); });
      [-1, 1].forEach(function (s) { b.at(s * cw / 2, 0, cz, s * Math.PI / 2, function () { weathered(b, cd, 0.2, ch); b.panel("churchWindow", 0.7, 1.9, 0, 1.6, 0.05); }); });
      // The tower, a hand's breadth out of true.
      const tw = 5, tz = z1 + tw / 2 - 0.3, th = 14.5;
      kit.lean(b, 0, 0, 0, 0.022, 0.012, function () {
        b.at(0, 0, tz, 0, function () {
          b.box("ashlar", tw + 0.7, 2.2, tw + 0.7, 0, -1.4, 0, { open: "bottom", taper: 0.94 });
          b.box("ashlar", tw, th - 0.8, tw, 0, 0.8, 0, { open: "bottom", taper: 0.95 });
          [5.2, 9.6].forEach(function (y) { b.box("stone", tw + 0.12, 0.26, tw + 0.12, 0, y, 0); });
          [-1, 1].forEach(function (x) { [-1, 1].forEach(function (z) { b.box("stone", 1.05, 10.5, 1.05, x * (tw / 2 - 0.1), -0.6, z * (tw / 2 - 0.1), { taper: 0.62 }); }); });
          sides(b, tw * 0.965, tw * 0.965, function (len, i) {
            weathered(b, len, 0.7, 13);
            [-0.8, 0.8].forEach(function (x) { // the bells are behind these
              b.box("stone", 1.15, 2.5, 0.16, x, 10.5, -0.02);
              b.panel("dark", 0.8, 2.15, x, 10.65, 0.07);
              for (let k = 0; k < 5; k++) b.at(x, 10.75 + k * 0.42, 0.1, { x: 0.6 }, function () { b.box("beam", 0.8, 0.05, 0.22, 0, 0, 0); });
            });
            if (i !== 2) { b.box("stone", 0.6, 1.7, 0.12, 0, 6.9, 0.01); b.panel("dark", 0.26, 1.35, 0, 7.05, 0.08); }
          });
          battlements(b, tw * 0.95, tw * 0.95, th, 0.25);
          b.box("rock", tw * 0.8, 0.1, tw * 0.8, 0, th - 0.25, 0);
          // The stump of a spire, roofed over with what there was.
          kit.lean(b, th - 0.2, 0, 0, 0.09, -0.05, function () { b.lathe("shingles", [[2.25, th - 0.2], [1.15, th + 2], [0.1, th + 3.5]], 6, { twist: 0.3, cap: false }); });
          b.box("iron", 0.08, 1.2, 0.08, 0.3, th + 3.1, -0.15);
          b.box("iron", 0.55, 0.08, 0.08, 0.3, th + 3.85, -0.15);
        });
      });
      b.at(0, 0, tz + tw / 2 + 0.14, 0, function () {
        b.box("ashlar", 2.9, 3.9, 0.5, 0, 0.2, 0);
        b.box("stone", 2.3, 3.5, 0.12, 0, 0.3, 0.26);
        b.panel("door", 1.75, 3, 0, 0.42, 0.34);
        b.panel("churchWindow", 1.35, 2.6, 0, 4.4, 0.02);
        b.box("stone", 3, 1, 1.4, 0, -0.75, 0.8);
        b.box("stone", 3.6, 0.9, 2.2, 0, -0.82, 1);
      });
      [-1, 1].forEach(function (s) { kit.torch(b, site, s * 1.85, 2.3, tz + tw / 2 + 0.2); });
      site.blockBox(0, mid, w / 2 + 0.2, d / 2);
      site.blockBox(0, cz, cw / 2 + 0.2, cd / 2 + 0.1);
      site.blockBox(0, tz, tw / 2 + 0.4, tw / 2 + 0.3);
      site.mark("shade", 0, mid, w / 2 + 0.7, d / 2, { soft: 2.2, strength: 0.8 });
      site.mark("shade", 0, cz, cw / 2 + 0.3, cd / 2 + 0.2, { soft: 2, strength: 0.75 });
      site.mark("shade", 0, tz, tw / 2 + 0.5, tw / 2 + 0.4, { soft: 2, strength: 0.75 });
      site.mark("dirt", 0, tz + tw / 2 + 2.4, 2.2, 2.2, { soft: 1.8, strength: 0.95, round: true });
    },
  });

  // ---- The keep --------------------------------------------------------
  // Whoever takes the taxes lives here. Four square turrets, a stair up
  // to a door out of reach of an axe, and timber hoardings that were put
  // up for a siege and never came down.
  Game.defineModel("keep", {
    label: "Keep", category: "Landmarks",
    labRadius: 34, labTargetY: 6,
    door: function () { return [0, 9.4]; },
    build: function (b, site) {
      const w = 10, h = 12.5, win = function (x, y, ww, hh) { b.box("ashlar", ww + 0.4, hh + 0.4, 0.14, x, y - 0.2, 0); b.panel("windowNight", ww, hh, x, y, 0.09); };
      const slit = function (x, y) { b.box("ashlar", 0.55, 1.6, 0.14, x, y - 0.15, 0); b.panel("dark", 0.17, 1.3, x, y, 0.09); };
      b.grime = { from: 0, to: 9, dark: 0.4 };
      b.shade = 0.88;
      b.box("stone", w + 1.6, 3.2, w + 1.6, 0, -1.6, 0, { open: "bottom", taper: 0.89 });
      b.box("stone", w, h - 1.5, w, 0, 1.5, 0, { open: "bottom", taper: 0.985 });
      [[-1, -1, 15.2], [1, -1, 14.2], [-1, 1, 14.6], [1, 1, 12.9]].forEach(function (t, i) {
        kit.lean(b, 0, 0, 0, t[0] * -0.008, t[1] * -0.008, function () {
          b.at(t[0] * (w / 2 - 0.5), 0, t[1] * (w / 2 - 0.5), 0, function () {
            b.box("stone", 3, t[2] + 1.4, 3, 0, -1.4, 0, { open: "bottom", taper: 0.93 });
            battlements(b, 2.78, 2.78, t[2], i === 3 ? 0.6 : 0.2);
          });
        });
      });
      sides(b, w * 0.99, w * 0.99, function (len, i) {
        weathered(b, len - 2, 1.4, h - 2);
        [-1.7, 1.7].forEach(function (x) { if (i !== 0 || x > 5) slit(x, 3.4); win(x, 7.6, 0.75, 1.3); });
        if (i) slit(0, 5.6);
        // The hoarding: a boarded gallery out over the wall, one side of it gone.
        if (i !== 3) {
          const l = len - 2.4;
          for (let x = -l / 2 + 0.3; x < l / 2; x += 1.05) { b.box("beam", 0.18, 0.2, 1.5, x, 10.45, 0.5); b.beam("beam", V(x, 9.5, 0.02), V(x, 10.45, 0.95), 0.13); }
          b.at(0, 10.62, 0.62, { z: i === 1 ? 0.02 : -0.012 }, function () {
            b.box("planksDark", l, 1.75, 1.15, 0, 0, 0, { grain: "y", open: "top" });
            for (let x = -l / 2 + 0.8; x < l / 2 - 0.4; x += 1.6) b.panel("dark", 0.55, 0.22, x, 1.05, 0.59);
            b.quad("shingles", V(-l / 2 - 0.2, 1.65, 0.85), V(l / 2 + 0.2, 1.65, 0.85), V(l / 2 + 0.2, 2.5, -0.65), V(-l / 2 - 0.2, 2.5, -0.65), { double: true });
          });
        }
      });
      battlements(b, w * 0.98, w * 0.98, h, 0.35);
      b.box("rock", w - 1, 0.1, w - 1, 0, h - 0.35, 0);
      b.at(-0.6, 0, -0.8, 0, function () { kit.chimney(b, 0, 0, h - 0.5, h + 2.6, 0.03); });
      site.emit("smoke", -0.55, h + 2.9, -0.8);
      // The forebuilding: a stair inside a stone box, a door at its foot.
      b.at(0, 0, w / 2 + 2, 0, function () {
        b.box("stone", 4.3, 6.9, 4.6, 0, -1.4, 0, { open: "bottom", taper: 0.96 });
        b.box("beam", 4.4, 0.2, 4.4, 0, 5.45, 0);
        kit.roof(b, { tex: "shingles", w: 4.2, d: 4.4, y: 5.55, h: 2.3, over: 0.35, thick: 0.13, sag: 0.3, edge: "beam" });
        kit.gable(b, "planksDark", 4.2, 2.3, 5.55, 2.2, 1);
        b.at(0, 0, 2.27, 0, function () {
          weathered(b, 4.1, 0, 5.2);
          b.box("ashlar", 2.1, 2.9, 0.3, 0, 0, 0);
          b.panel("door", 1.4, 2.5, 0, 0.12, 0.16);
          b.box("stone", 2.4, 0.8, 1, 0, -0.68, 0.5);
          slit(0, 3.7);
        });
      });
      [-1, 1].forEach(function (s) { kit.torch(b, site, s * 1.45, 2.2, w / 2 + 4.3); kit.brazier(b, site, s * 3.4, w / 2 + 5.4); });
      site.blockBox(0, 0, w / 2 + 0.9, w / 2 + 0.9);
      site.blockBox(0, w / 2 + 2, 2.2, 2.4);
      site.mark("shade", 0, 0, w / 2 + 1, w / 2 + 1, { soft: 3, strength: 0.85 });
      site.mark("shade", 0, w / 2 + 2, 2.3, 2.4, { soft: 1.5, strength: 0.7 });
      site.mark("dirt", 0, w / 2 + 6.5, 3.6, 3, { soft: 2.4, strength: 0.95, round: true });
    },
  });

  // ---- A row of cottages -------------------------------------------------
  // Built one against the next to save a wall, no two the same height.
  Game.defineModel("row", {
    label: "Row of cottages", category: "Buildings",
    labRadius: 20, labTargetY: 2.4,
    defaults: { units: 4, w: 3.6, d: 4.8, roof: "thatch", wall: "plaster", lit: true },
    fields: [
      { key: "units", label: "Cottages", type: "number", min: 2, max: 6, step: 1 }, { key: "w", label: "Width of each", type: "number", min: 3.2, max: 4.6, step: 0.1 },
      { key: "d", label: "Depth", type: "number", min: 4, max: 6.5, step: 0.1 }, wallField, roofField, litField,
    ],
    door: function (p) { return [-(Math.round(p.units) - 1) / 2 * p.w - p.w * 0.2, p.d / 2]; },
    build: function (b, site, p) {
      const n = Math.round(p.units), w = p.w, d = p.d, foot = 0.35;
      kit.footing(b, n * w, d, foot);
      b.grime = { from: 0, to: 2.4, dark: 0.5 };
      const lean = rand(-0.045, 0.045);
      for (let i = 0; i < n; i++) {
        const x = (i - (n - 1) / 2) * w, two = Game.rng() < 0.3, h = two ? rand(3.9, 4.3) : rand(2.2, 2.75), top = foot + h;
        const glass = p.lit && Game.rng() < 0.75 ? "windowNight" : "windowDark", flip = i % 2 ? -1 : 1;
        const wall = Game.rng() < 0.6 ? p.wall : Game.pick(WALLS), look = kit.roofLook(Game.rng() < 0.75 ? p.roof : Game.pick(ROOFS));
        const doorX = -w * 0.2 * (i ? flip : 1);
        b.shade = rand(0.74, 1);
        kit.lean(b, foot, 0, 0, lean, rand(-0.03, 0.03), function () {
          b.at(x, 0, 0, 0, function () {
            const win = function (at, up) { return { kind: "window", x: at, w: 0.55, h: 0.62, up: up, shutters: Game.rng() < 0.5 }; };
            const front = [{ kind: "door", x: doorX, w: 0.85, h: 1.75 }, win(-doorX * 1.25, 0.95)];
            const o = { w: w, d: d, wall: wall, glass: glass, left: i ? null : [win(0, 1)], right: i === n - 1 ? [win(0.4, 1)] : null, back: [win(0.3, 0.95)] };
            kit.storey(b, Object.assign({}, o, { y: foot, h: two ? 2.15 : h, ground: true, front: front }));
            if (two) kit.storey(b, Object.assign({}, o, { y: foot + 2.15, h: h - 2.15, front: [win(0, 0.6)], left: null, right: null, back: [] }));
            kit.roofAcross(b, { tex: look.tex, w: w - 0.1, d: d, y: top, h: d * rand(0.46, 0.56), over: 0.34, thick: look.thick * 0.8, edge: look.edge, sag: rand(0.1, 0.3) }, wall, { v: 0.6 - top });
            b.box("stone", 1.1, foot + 0.5, 0.55, doorX, -0.62, d / 2 + 0.3);
          });
        });
        if (Game.rng() < 0.6) {
          const cx = x + w * 0.36 * flip, cy = top + d * 0.62 + 0.5, at = kit.chimney(b, cx, -0.4, top - 0.4, cy, rand(-0.06, 0.06));
          if (p.lit && glass === "windowNight" && Game.rng() < 0.6) site.emit("smoke", at, cy + 0.2, -0.4);
        }
        site.mark("mud", x + doorX, d / 2 + 0.8, 0.8, 0.6, { soft: 0.7, strength: 0.85, round: true });
      }
      site.blockBox(0, 0, n * w / 2 + 0.12, d / 2 + 0.15);
      site.mark("shade", 0, 0, n * w / 2 + 0.1, d / 2 + 0.1, { soft: 1.4, strength: 0.72 });
      site.mark("dirt", 0, d / 2 + 1, n * w / 2, 0.9, { soft: 1.2, strength: 0.85 });
    },
  });

  // ---- The warehouse -------------------------------------------------------
  // Three floors of other people's goods behind one gable, hauled up by
  // the beam under the ridge.
  Game.defineModel("warehouse", {
    label: "Warehouse", category: "Buildings",
    labRadius: 20, labTargetY: 4,
    defaults: { w: 6.6, d: 9, roof: "tiles" },
    fields: [{ key: "w", label: "Width", type: "number", min: 5, max: 8, step: 0.1 }, { key: "d", label: "Depth", type: "number", min: 6, max: 12, step: 0.1 }, roofField],
    build: function (b, site, p) {
      const w = p.w, d = p.d, foot = 0.35, h1 = 2.9, h = 5.3, top = foot + h1 + h, rh = w * 0.62, look = kit.roofLook(p.roof), kx = rand(-0.03, 0.03);
      b.grime = { from: 0, to: 5, dark: 0.45 };
      b.shade = rand(0.8, 0.95);
      b.box("stone", w + 0.2, foot + h1 + 1.2, d + 0.2, 0, -1.2, 0, { open: "bottom" });
      sides(b, w + 0.2, d + 0.2, function (len) { weathered(b, len, 0, h1 + foot); });
      kit.lean(b, foot + h1, 0, 0, kx, -0.012, function () {
        const y = foot + h1;
        b.box("planksDark", w, h, d, 0, y, 0, { grain: "y", open: "top bottom" });
        [0, h / 2 - 0.1, h - 0.2].forEach(function (k) { b.box("beam", w + 0.12, 0.22, d + 0.12, 0, y + k, 0); });
        [-1, 1].forEach(function (sx) { [-1, 0, 1].forEach(function (sz) { b.box("beam", 0.24, h, 0.24, sx * (w / 2 - 0.02), y, sz * (d / 2 - 0.04)); }); });
        [1, -1].forEach(function (s) { kit.gable(b, "planksDark", w, rh, top, s * d / 2, s); kit.gableFrame(b, w, rh, top, s * d / 2); });
        kit.roof(b, { tex: look.tex, w: w, d: d, y: top, h: rh, over: 0.4, thick: look.thick, edge: look.edge, sag: rand(0.3, 0.55) });
        sides(b, w, d, function (len, i) {
          if (i % 2) for (let k = 0; k < 2; k++) { b.panel("dark", 0.7, 0.55, len * (k - 0.5) * 0.5, y + 1.3, 0.05); b.box("beam", 0.08, 0.55, 0.08, len * (k - 0.5) * 0.5, y + 1.3, 0.05); }
        });
        // The doors to each floor, one above the other, and the hoist.
        b.at(0, 0, d / 2, 0, function () {
          [y + 0.35, y + h / 2 + 0.25].forEach(function (at, k) {
            b.box("beam", 1.75, 2, 0.16, 0, at - 0.1, 0.03);
            b.panel(k ? "dark" : "barnDoor", 1.45, 1.8, 0, at, 0.12);
            b.box("planks", 1.7, 0.1, 0.5, 0, at - 0.16, 0.3, { grain: "x" });
            if (k) [-1, 1].forEach(function (s) { b.at(s * 0.76, at, 0.14, { y: -s * 0.5 }, function () { b.box("planksDark", 0.7, 1.8, 0.05, s * 0.36, 0, 0); }); });
          });
          const by = top + rh * 0.5;
          b.box("dark", 0.9, 0.9, 0.06, 0, by - 0.6, 0.02);
          b.box("beam", 0.24, 0.26, 2.4, 0, by + 0.25, 0.75);
          b.lathe("bark", [[0.14, -0.05], [0.14, 0.12]], 7, { x: 0, y: by + 0.12, z: 1.7, cap: "iron", bottom: true });
          b.box("sack", 0.045, by - y - 1.35, 0.045, 0, y + 1.5, 1.7);
          b.rock("sack", 0.36, 0.42, 0.34, 0, y + 1.15, 1.7, 0.12);
        });
      });
      b.at(0, 0, d / 2 + 0.1, 0, function () { b.box("beam", 2.5, 2.65, 0.2, 0, 0, 0); b.panel("barnDoor", 2.1, 2.4, 0, 0.05, 0.12); b.panel("filth", 2.1, 0.7, 0, 0.05, 0.13); });
      [[-w / 2 + 0.7, 0.95], [w / 2 - 0.8, 1]].forEach(function (c, i) {
        const g = site.ground(c[0], d / 2 + c[1]);
        if (i) b.at(c[0], g, d / 2 + c[1], 0.2, function () { b.box("crate", 0.82, 0.82, 0.82, 0, 0, 0); b.at(0.05, 0.82, 0, 0.5, function () { b.box("crate", 0.6, 0.6, 0.6, 0, 0, 0); }); });
        else b.lathe("barrel", [[0.3, g - 0.05], [0.4, g + 0.43], [0.31, g + 0.92]], 7, { x: c[0], z: d / 2 + c[1], cap: "planksDark" });
        site.blockCircle(c[0], d / 2 + c[1], 0.5);
      });
      site.blockBox(0, 0, w / 2 + 0.2, d / 2 + 0.2);
      kit.trodden(site, w, d, 0);
      site.mark("mud", 0, d / 2 + 1.6, 1.8, 1.4, { soft: 1.2, strength: 0.9, round: true });
    },
  });

  // ---- The stables -----------------------------------------------------------
  Game.defineModel("stable", {
    label: "Stables", category: "Buildings",
    labRadius: 18, labTargetY: 1.8,
    defaults: { w: 9.6, d: 4.6 },
    fields: [{ key: "w", label: "Length", type: "number", min: 6, max: 14, step: 0.1 }, { key: "d", label: "Depth", type: "number", min: 4, max: 6, step: 0.1 }],
    build: function (b, site, p) {
      const w = p.w, d = p.d, foot = 0.3, h = 2.35, top = foot + h, n = Math.max(2, Math.round(w / 2.2)), bay = w / n;
      b.shade = rand(0.78, 0.95);
      kit.footing(b, w, d, foot);
      kit.lean(b, foot, 0, 0, rand(-0.06, 0.06), rand(-0.03, 0.05), function () {
        b.box("planksDark", w, h, d, 0, foot, 0, { grain: "y", open: "top bottom" });
        [-1, 1].forEach(function (sx) { [-1, 1].forEach(function (sz) { b.box("beam", 0.24, h, 0.24, sx * (w / 2 - 0.05), foot, sz * (d / 2 - 0.05)); }); });
        b.at(0, 0, d / 2, 0, function () {
          b.box("beam", w + 0.1, 0.2, 0.2, 0, top - 0.2, 0);
          for (let i = 0; i < n; i++) {
            const x = -w / 2 + (i + 0.5) * bay;
            b.box("beam", 0.18, h, 0.2, x - bay / 2, foot, 0.02);
            b.panel("dark", bay - 0.5, h - 0.35, x, foot, 0.06);
            b.at(x - (bay - 0.5) / 2, foot, 0.1, { y: Game.rng() < 0.3 ? -0.9 : rand(-0.06, 0), z: rand(-0.03, 0.03) }, function () { // the lower half of each door
              b.box("planks", bay - 0.52, 1.15, 0.06, (bay - 0.5) / 2, 0.06, 0);
              b.box("beam", bay - 0.56, 0.1, 0.09, (bay - 0.5) / 2, 0.95, 0);
              b.panel("filth", bay - 0.52, 0.6, (bay - 0.5) / 2, 0.06, 0.035);
            });
          }
        });
        [[Math.PI / 2, w / 2, 0, d], [Math.PI, 0, -d / 2, w], [-Math.PI / 2, -w / 2, 0, d]].forEach(function (s) { b.at(s[1], 0, s[2], s[0], function () { kit.weather(b, s[3], foot, h, function (x0, x1) { return false; }, false); for (let x = -s[3] / 2; x < s[3] / 2 - 0.4; x += 2) { const l = Math.min(2, s[3] / 2 - x); b.panel("filth", l, 1, x + l / 2, foot, 0.04); } }); });
        kit.roofAcross(b, { tex: "thatch", w: w, d: d, y: top, h: d * 0.55, over: 0.55, thick: 0.34, sag: rand(0.35, 0.6), edge: "thatch" }, "planksDark");
      });
      // Straw everywhere, a heap of what has been forked out.
      const g = site.ground(w / 2 - 0.6, d / 2 + 1.5);
      b.tinted(0.6, function () { b.rock("hay", 0.9, 0.55, 0.8, w / 2 - 0.6, g + 0.08, d / 2 + 1.5, 0.18); });
      b.beam("bark", V(w / 2 - 0.7, g + 0.3, d / 2 + 1.5), V(w / 2 - 0.2, g + 1.9, d / 2 + 1.3), 0.05);
      site.blockCircle(w / 2 - 0.6, d / 2 + 1.5, 0.8);
      site.blockBox(0, 0, w / 2 + 0.15, d / 2 + 0.2);
      kit.trodden(site, w, d, 0);
      site.mark("mud", 0, d / 2 + 1.2, w / 2, 1.2, { soft: 1.2, strength: 0.95 });
    },
  });

  // ---- The tannery -----------------------------------------------------------
  // Downwind of everybody. A roof on posts, vats of bark and worse, hides
  // hung up to drip.
  Game.defineModel("tannery", {
    label: "Tannery", category: "Buildings",
    labRadius: 16, labTargetY: 1.6,
    visits: [[1.2, 3.9]],
    build: function (b, site) {
      const w = 7.4, d = 4.6, h = 2.5;
      b.grime = { from: 0, to: 2.6, dark: 0.5 };
      b.shade = 0.9;
      b.box("planksDark", w, h + 1, 0.12, 0, -1, -d / 2 + 0.1, { grain: "y" });
      kit.lean(b, 0, 0, 0, 0.06, 0.03, function () {
        [-1, 0, 1].forEach(function (i) { [-1, 1].forEach(function (s) { const x = i * (w / 2 - 0.2), z = s * (d / 2 - 0.2); b.box("beam", 0.22, h + 0.6, 0.22, x, -0.6, z); if (s > 0) [-1, 1].forEach(function (k) { if (Math.abs(i + k) < 2) b.beam("beam", V(x, h - 0.7, z), V(x + k * 0.6, h - 0.05, z), 0.12); }); }); });
        [-1, 1].forEach(function (s) { b.box("beam", w + 0.1, 0.2, 0.2, 0, h - 0.15, s * (d / 2 - 0.2)); });
        kit.roofAcross(b, { tex: "shingles", w: w, d: d, y: h, h: 1.7, over: 0.45, thick: 0.12, sag: 0.42, edge: "beam" }, "planksDark");
        // Hides over a pole under the eaves.
        b.box("bark", w - 0.5, 0.09, 0.09, 0, 2.02, d / 2 - 0.2, { grain: "x" });
        [-2.7, -1.75, 2.1, 2.95].forEach(function (x, i) {
          const l = rand(0.95, 1.4), k = 0.4 + (i % 2) * 0.05, z = d / 2 - 0.2;
          b.tinted(i % 2 ? 0.75 : 1, function () {
            [0.07, -0.07].forEach(function (o) { b.quad("leather", V(x - k * 0.8, 2.1 - l, z + o * 1.7), V(x + k, 2.16 - l, z + o * 1.7), V(x + k * 0.9, 2.12, z + o), V(x - k * 0.9, 2.12, z + o), { double: true }); });
          });
        });
      });
      [[-2.6, -0.5], [-1, -0.75], [0.7, -0.5], [2.4, -0.8]].forEach(function (v, i) {
        b.lathe("barrel", [[0.68, -0.3], [0.72, 0.78], [0.62, 0.78], [0.6, 0.55]], 9, { x: v[0], z: v[1], cap: "mud", twist: i });
        if (i % 2) b.beam("bark", V(v[0] + 0.2, 0.4, v[1]), V(v[0] - 0.5, 1.7, v[1] + 0.4), 0.05);
        site.blockCircle(v[0], v[1], 0.75);
      });
      // The scraping beam, a hide over it.
      b.at(-0.3, 0, 1.35, 0.3, function () { b.beam("bark", V(0, -0.1, -0.6), V(0, 0.95, 0.5), 0.26); b.quad("leather", V(-0.32, 0.14, -0.45), V(0.32, 0.14, -0.45), V(0.3, 1.02, 0.42), V(-0.3, 1.02, 0.42), { double: true }); });
      site.blockBox(0, -d / 2 + 0.1, w / 2, 0.2);
      [-1, 0, 1].forEach(function (i) { site.blockCircle(i * (w / 2 - 0.2), d / 2 - 0.2, 0.2); });
      site.blockCircle(-0.3, 1.35, 0.5);
      site.mark("mud", 0, 0.6, w / 2 + 0.4, d / 2 + 0.6, { soft: 1.6, strength: 1 });
      site.mark("shade", 0, 0, w / 2, d / 2, { soft: 0.8, strength: 0.8 });
    },
  });

  // ---- The potter's kiln -----------------------------------------------------
  Game.defineModel("kiln", {
    label: "Kiln", category: "Buildings",
    labRadius: 12, labTargetY: 1.5,
    visits: [[1.5, 3]],
    build: function (b, site) {
      b.grime = { from: 0, to: 2.6, dark: 0.5 };
      kit.lean(b, 0, 0, 0, 0.05, 0.02, function () {
        b.lathe("stone", [[1.75, -0.8], [1.65, 0.9]], 10, { cap: false });
        b.lathe("plasterMud", [[1.68, 0.88], [1.55, 1.7], [1.1, 2.6], [0.55, 3.3], [0.5, 3.75], [0.36, 3.75], [0.36, 3.5]], 10, { cap: "dark" });
        b.lathe("iron", [[1.64, 1.25], [1.64, 1.34]], 10, { cap: false });
      });
      b.at(0, 0, 1.52, 0, function () {
        b.box("stone", 1.3, 1.25, 0.5, 0, -0.3, 0);
        b.panel("coals", 0.6, 0.55, 0, 0.12, 0.26);
      });
      site.light(0, 0.6, 2.5, { color: [1, 0.42, 0.14], radius: 6, strength: 1, fire: true });
      site.emit("smoke", 0.18, 3.85, 0.08);
      // Pots: the good ones on a board, the rest where they broke.
      b.box("planks", 1.9, 0.07, 0.5, 2.7, 0.55, 0.6, { grain: "x" });
      [-0.75, 0.75].forEach(function (x) { b.box("bark", 0.16, 0.8, 0.4, 2.7 + x, -0.25, 0.6); });
      for (let i = 0; i < 5; i++) b.lathe("clay", [[0.09, 0.62], [0.15, 0.76], [0.07, 0.92 + (i % 2) * 0.08]], 7, { x: 1.95 + i * 0.37, z: 0.6 + rand(-0.06, 0.06), cap: "dark" });
      for (let i = 0; i < 6; i++) { const x = 2.2 + rand(-0.5, 0.9), z = 1.7 + rand(-0.4, 0.4); b.rock("clay", 0.12, 0.07, 0.1, x, site.ground(x, z) + 0.04, z, 0.35, true); }
      b.box("logs", 0.6, 0.75, 1.4, -2.5, -0.05, 0.3, { open: "bottom" });
      site.blockCircle(0, 0, 1.85);
      site.blockBox(2.7, 0.6, 1, 0.35);
      site.blockBox(-2.5, 0.3, 0.4, 0.8);
      site.mark("shade", 0, 0, 1.9, 1.9, { soft: 1, strength: 0.8, round: true });
      site.mark("dirt", 0.4, 1.8, 2.4, 1.8, { soft: 1.6, strength: 1, round: true });
    },
  });

  // ---- The house over the lane -----------------------------------------------
  // Two houses joined up in the air, the lane going on underneath along
  // z. params.w: how wide the way through is. Game.archSize: half its width.
  const LEG = 2.7;
  Game.archSize = function (p) { return p.w / 2 + LEG; };
  Game.defineModel("archhouse", {
    label: "House over a lane", category: "Buildings",
    labRadius: 18, labTargetY: 3,
    defaults: { w: 3.4, d: 5.4, roof: "shingles", wall: "plaster", lit: true },
    fields: [{ key: "w", label: "Way through", type: "number", min: 2.6, max: 5, step: 0.1 }, wallField, roofField, litField],
    door: function (p) { return [-p.w / 2 - LEG / 2 - 0.35, p.d / 2]; },
    build: function (b, site, p) {
      const w = p.w, d = p.d, all = w + LEG * 2, foot = 0.35, h = 2.75, up = 2.25, y = foot + h, top = y + up, look = kit.roofLook(p.roof), glass = p.lit ? "windowNight" : "windowDark";
      const win = function (x, k) { return { kind: "window", x: x, w: 0.56, h: 0.68, up: k || 0.8, shutters: Game.rng() < 0.5 }; };
      b.grime = { from: 0, to: 2.8, dark: 0.48 };
      b.shade = rand(0.8, 0.96);
      const kx = rand(-0.035, 0.035);
      kit.lean(b, foot, 0, 0, kx, 0, function () {
        [-1, 1].forEach(function (s) {
          b.at(s * (w / 2 + LEG / 2), 0, 0, 0, function () {
            kit.footing(b, LEG - 0.2, d, foot);
            const door = { kind: "door", x: s * 0.35, w: 0.85, h: 1.8 };
            kit.storey(b, { w: LEG - 0.1, d: d, y: foot, h: h, wall: p.wall, ground: true, glass: glass, front: s < 0 ? [door] : [win(0)], back: s > 0 ? [door] : [win(0)], left: s < 0 ? [win(0)] : [], right: s > 0 ? [win(0)] : [] });
          });
        });
        // The floor over the lane, its joists seen from below.
        b.box("planksDark", all + 0.1, 0.14, d + 0.5, 0, y - 0.05, 0);
        for (let z = -d / 2 + 0.25; z < d / 2; z += 0.68) b.box("beam", w + 0.2, 0.2, 0.18, 0, y - 0.24, z, { grain: "x" });
        [-1, 1].forEach(function (s) { [-1, 1].forEach(function (f) { b.beam("beam", V(s * (w / 2 - 0.02), y - 1, f * (d / 2 - 0.15)), V(s * (w / 2 - 0.75), y - 0.15, f * (d / 2 - 0.15)), 0.18); }); });
      });
      kit.lean(b, y, kx * h, 0, -kx, 0.03, function () {
        const wins = [win(-all * 0.36), win(-w * 0.22), win(w * 0.22), win(all * 0.36)];
        kit.storey(b, { w: all, d: d + 0.4, y: y + 0.06, h: up, wall: p.wall, glass: glass, front: wins, back: wins, left: [win(0)], right: [win(0.6)] });
        kit.roofAcross(b, { tex: look.tex, w: all, d: d + 0.4, y: top + 0.05, h: 2.5, over: 0.42, thick: look.thick, edge: look.edge, sag: 0.55 }, p.wall, { v: 0.6 - top });
      });
      kit.chimney(b, all * 0.4, -0.8, top, top + 3.4, -0.05);
      if (p.lit) site.emit("smoke", all * 0.4 - 0.17, top + 3.65, -0.8);
      b.box("iron", 0.03, 0.5, 0.03, 0, y - 0.65, 0);
      b.box("lanternNight", 0.22, 0.28, 0.22, 0, y - 0.9, 0);
      b.box("iron", 0.28, 0.05, 0.28, 0, y - 0.63, 0);
      site.light(0, y - 1.05, 0, { night: true, radius: 9, strength: 1.15 });
      [-1, 1].forEach(function (s) {
        site.blockBox(s * (w / 2 + LEG / 2), 0, LEG / 2 + 0.02, d / 2 + 0.15);
        site.mark("shade", s * (w / 2 + LEG / 2), 0, LEG / 2, d / 2 + 0.1, { soft: 1.2, strength: 0.72 });
      });
      site.mark("shade", 0, 0, w / 2, d / 2, { soft: 0.8, strength: 0.45 });
    },
  });
})();
