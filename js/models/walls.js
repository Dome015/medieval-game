// ------------------------------------------------------------------
// A town's wall: runs of old rubble wall, the towers where it turns, and
// its gates, which always stand open. Neglected for a hundred years:
// it leans, its battlements have gaps like teeth, and where a stretch
// has come down it has been made good with timber.
//
//   townWall   { length }          a run along x, outside at +z
//   wallTower  { style }           where two runs meet
//   townGate   { kind, w }         a way through along z, outside at +z
//
// Game.wallSize says how wide each of them is, for whoever lays them
// out end to end (dev/test-village.js).
// ------------------------------------------------------------------
(function () {
  "use strict";
  const kit = Game.kit, V = kit.V, rand = Game.rand;
  const H = 4.1, THICK = 1.3; // the wall: up to the battlements, and through at the foot
  Game.wallSize = {
    tower: 1.7, // from its middle to where a run begins (which runs on inside it)
    gate: function (p) { return p.kind === "postern" ? p.w / 2 + 1.2 : p.w / 2 + 2.9; }, // half its width
  };

  // ---- The wall --------------------------------------------------------
  Game.defineModel("townWall", {
    label: "Town wall", category: "Buildings",
    labRadius: 14, labTargetY: 2,
    defaults: { length: 8 },
    fields: [{ key: "length", label: "Length", type: "number", min: 2, max: 16, step: 0.1 }],
    build: function (b, site, p) {
      const L = p.length, n = Math.max(2, Math.round(L / 1.9)), step = L / n;
      b.grime = { from: -0.2, to: 4.4, dark: 0.42 };
      b.shade = 0.95;
      const list = rand(-0.12, 0.14), at = [];
      for (let i = 0; i <= n; i++) {
        const end = i === 0 || i === n, x = -L / 2 + i * step, g = site.ground(x, 0);
        at.push({ x: x, g: g, top: g + H + (end ? 0 : rand(-0.3, 0.16)), out: end ? 0 : list + rand(-0.07, 0.07) });
      }
      // A stretch that fell, mended with stakes.
      const gap = n > 3 && Game.rng() < 0.3 ? 1 + Math.floor(Game.rng() * (n - 2)) : -1;
      for (let i = 0; i < n; i++) {
        const a = at[i], c = at[i + 1], broken = i === gap, u = { u: i * step + 0.3 };
        const top = function (q) { return broken ? q.g + 2.1 + (q === a ? 0.35 : 0) : q.top; };
        const P = function (q, z, y) { return V(q.x, y, z + q.out * Math.max(0, (y - q.g) / H)); };
        const face = function (tex, z0, z1, y0, y1, back) {
          const e = [P(a, z0, y0(a)), P(c, z0, y0(c)), P(c, z1, y1(c)), P(a, z1, y1(a))];
          if (back) b.quad(tex, e[1], e[0], e[3], e[2], { u: -u.u }); else b.quad(tex, e[0], e[1], e[2], e[3], u);
        };
        const foot = function (q) { return q.g - 1; }, walk = function (q) { return top(q) - (broken ? 0 : 0.95); };
        const h = THICK / 2;
        face("stone", h, h - 0.12, foot, top);                                     // outside
        face("stone", -h, -h + 0.08, foot, walk, true);                            // inside
        face("stone", h - 0.12, broken ? -h + 0.08 : h - 0.52, top, top);          // along the top
        if (!broken) {
          face("stone", h - 0.52, h - 0.52, walk, top, true);                      // behind the parapet
          face("rock", h - 0.52, -h + 0.08, walk, walk);                           // the walk
        }
        if (broken) [[a, 1], [c, -1]].forEach(function (e) { // the torn ends either side of it
          const q = e[0], lo = top(q), side = function (z0, z1, y0, y1) {
            const r = [P(q, z0, y0), P(q, z1, y0), P(q, z1, y1), P(q, z0, y1)];
            if (e[1] > 0) b.quad("stone", r[0], r[1], r[2], r[3]); else b.quad("stone", r[1], r[0], r[3], r[2]);
          };
          side(h, -h, lo - 0.1, q.top - 0.95);
          side(h - 0.02, h - 0.52, q.top - 0.95, q.top);
        });
        const mid = (a.x + c.x) / 2, g = (a.g + c.g) / 2, o = (a.out + c.out) / 2;
        if (broken) {
          // Stakes of all lengths, a rail to hold them, rubble left below.
          for (let x = a.x - 0.05; x < c.x + 0.05; x += 0.27) {
            b.at(x, g + 1.4, h + 0.06, { z: rand(-0.06, 0.06), x: rand(-0.05, 0.02) }, function () { b.box("planksDark", 0.24, rand(2.2, 3), 0.07, 0, 0, 0, { grain: "y" }); });
          }
          b.box("beam", step + 0.5, 0.16, 0.14, mid, g + 2.9, h - 0.05);
          [a.x + 0.2, c.x - 0.2].forEach(function (x) { b.beam("beam", V(x, g - 0.2, -h - 1.2), V(x, g + 3, h - 0.1), 0.16); });
          for (let k = 0; k < 4; k++) b.rock("stone", rand(0.2, 0.45), rand(0.15, 0.3), rand(0.2, 0.4), mid + rand(-1, 1), g + 0.05, h + rand(0.3, 1), 0.3, true);
        } else if (Game.rng() < 0.8) {
          // A merlon, worn to a stump or whole.
          const w = step * rand(0.42, 0.56), high = Game.rng() < 0.25 ? rand(0.15, 0.35) : rand(0.55, 0.78);
          b.at(mid + rand(-0.12, 0.12), (a.top + c.top) / 2 - 0.12, h - 0.32 + o, { z: rand(-0.07, 0.07), x: rand(-0.05, 0.05) }, function () {
            b.box("stone", w, high + 0.12, 0.42, 0, 0, 0, { taper: 0.94 });
          });
        }
        if (!broken && Game.rng() < 0.22) { // a buttress against the lean
          b.at(mid, g, h, 0, function () {
            b.quad("stone", V(-0.45, -0.8, 1), V(0.45, -0.8, 1), V(0.4, 2.7, 0.05), V(-0.4, 2.7, 0.05));
            b.quad("stone", V(0.45, -0.8, 1), V(0.45, -0.8, -0.2), V(0.4, 2.7, -0.2), V(0.4, 2.7, 0.05));
            b.quad("stone", V(-0.45, -0.8, -0.2), V(-0.45, -0.8, 1), V(-0.4, 2.7, 0.05), V(-0.4, 2.7, -0.2));
          });
          site.blockBox(mid, h + 0.4, 0.45, 0.4);
        }
        // Filth along the foot, and what grows up it.
        [1, -1].forEach(function (s) {
          const tilt = s > 0 ? -(0.12 - o) / H : 0.02;
          b.at(mid, g, s * (h + 0.03), { y: s > 0 ? 0 : Math.PI }, function () {
            b.at(0, 0, 0, { x: tilt }, function () {
              b.panel("filth", step, rand(0.8, 1.5), 0, 0, 0.035);
              if (Game.rng() < 0.16 && !broken) b.panel("ivy", rand(1.5, 2.1), rand(1.8, 3.2), 0, -0.1, 0.07);
            });
          });
        });
      }
      // The ends, seen where one run stands higher than the next.
      [[at[0], -1], [at[n], 1]].forEach(function (e) {
        const q = e[0], h = THICK / 2, r = [V(q.x, q.g - 1, h), V(q.x, q.g - 1, -h), V(q.x, q.top - 0.95, -h), V(q.x, q.top, h - 0.12)];
        if (e[1] > 0) b.quad("stone", r[0], r[1], r[2], r[3]); else b.quad("stone", r[1], r[0], r[3], r[2]);
      });
      site.blockBox(0, 0, L / 2, THICK / 2 + 0.1);
      site.mark("shade", 0, 0, L / 2, THICK / 2 + 0.1, { soft: 1.3, strength: 0.8 });
      site.mark("mud", 0, THICK / 2 + 0.3, L / 2, 0.4, { soft: 1, strength: 0.55 });
    },
  });

  const slit = function (b, y) {
    b.box("ashlar", 0.5, 1.35, 0.14, 0, y - 0.15, 0);
    b.panel("dark", 0.15, 1.05, 0, y, 0.08);
  };

  // ---- The towers ------------------------------------------------------
  // Squat drums; some have kept a roof, most only what is left of their
  // battlements, and some not that.
  Game.defineModel("wallTower", {
    label: "Wall tower", category: "Buildings",
    labRadius: 15, labTargetY: 3,
    defaults: { style: "open" },
    fields: [{ key: "style", label: "Top", type: "select", options: ["open", "roof", "broken"] }],
    build: function (b, site, p) {
      const N = 9, r = 2.15, h = p.style === "roof" ? 6 : 5.6, twist = rand(0, 1);
      b.grime = { from: 0, to: 5.5, dark: 0.42 };
      b.shade = 0.92;
      const spot = function (i, y, out) { const a = i / N * Math.PI * 2 + twist, k = (y > 0.7 ? r - (y - 0.7) * 0.035 : r + (0.7 - y) * 0.22) + out; return V(Math.sin(a) * k, y, Math.cos(a) * k); };
      kit.lean(b, 0, 0, 0, rand(-0.045, 0.045), rand(-0.045, 0.045), function () {
        const tops = [], away = rand(0, N);
        for (let i = 0; i < N; i++) {
          const d = Math.abs(((i - away + N * 1.5) % N) - N / 2);
          tops.push(p.style === "broken" ? Game.lerp(2.6, h, Game.smoothstep(0.4, 3.2, d)) + rand(-0.35, 0.3) : h + rand(-0.08, 0.08));
        }
        const bay = 2 * Math.PI * r / N / 2;
        for (let i = 0; i < N; i++) {
          const j = i + 1, a = tops[i], c = tops[j % N], y = [-1.2, 0.7];
          b.quad("stone", spot(i, y[0], 0), spot(j, y[0], 0), spot(j, y[1], 0), spot(i, y[1], 0), { uv: [[i * bay, -0.6], [j * bay, -0.6], [j * bay, 0.35], [i * bay, 0.35]] });
          b.quad("stone", spot(i, y[1], 0), spot(j, y[1], 0), spot(j, c, 0), spot(i, a, 0), { uv: [[i * bay, 0.35], [j * bay, 0.35], [j * bay, c / 2], [i * bay, a / 2]] });
          b.quad("stone", spot(i, a, 0), spot(j, c, 0), spot(j, c, -0.5), spot(i, a, -0.5));
          b.tinted(0.55, function () { b.quad("stone", spot(j, 2, -0.5), spot(i, 2, -0.5), spot(i, a, -0.5), spot(j, c, -0.5)); });
          const m = (i + 0.5) / N * Math.PI * 2 + twist, f = r * Math.cos(Math.PI / N);
          b.at(Math.sin(m) * f, 0, Math.cos(m) * f, { y: m, x: -0.035 }, function () {
            b.panel("filth", 1.45, rand(0.7, 1.4), 0, 0.65, 0.04);
            if (i % 3 === 1 && Math.min(a, c) > 4.9) slit(b, 3.2);
            if (p.style === "open" && Game.rng() < 0.75) b.at(0, h - 0.1, -0.35, { z: rand(-0.08, 0.08) }, function () { b.box("stone", 0.8, Game.rng() < 0.3 ? 0.35 : 0.8, 0.45, 0, 0, 0, { taper: 0.93 }); });
          });
        }
        b.tinted(0.7, function () { b.lathe("rock", [[r - 0.45, h - (p.style === "broken" ? 3.4 : 1)], [r - 0.45, h - (p.style === "broken" ? 3.35 : 0.95)]], N, { twist: twist }); });
        if (p.style === "roof") {
          // An open storey of posts, and a cone of shingles slumped on it.
          for (let i = 0; i < N; i += 1.5) { const q = spot(i, h, -0.28); b.box("beam", 0.17, 1.15, 0.17, q.x, h - 0.1, q.z); }
          kit.lean(b, h + 1, 0, 0, rand(-0.12, 0.12), rand(-0.12, 0.12), function () {
            b.lathe("shingles", [[r + 0.45, h + 0.9], [r * 0.52, h + 2.3], [0.05, h + 3.5]], N, { twist: twist, cap: false, bottom: true });
          });
        }
        if (p.style === "broken") for (let k = 0; k < 6; k++) {
          const a = (away / N) * Math.PI * 2 + twist + rand(-0.7, 0.7), d = rand(2.8, 4.2), x = Math.sin(a) * d, z = Math.cos(a) * d, s = rand(0.2, 0.5);
          b.rock("stone", s, s * 0.7, s, x, site.ground(x, z) + 0.05, z, 0.3, true);
        }
      });
      site.blockCircle(0, 0, r + 0.25);
      site.mark("shade", 0, 0, r + 0.2, r + 0.2, { soft: 1.4, strength: 0.8, round: true });
    },
  });

  // ---- The gates -------------------------------------------------------
  // The stone over an arch, d deep and w wide, springing at y0 and
  // rising to y0 + rise, filled up to y1. Returns its height at x.
  function arch(b, w, d, y0, rise, y1) {
    const N = 7, high = function (x) { return y0 + rise * Math.sqrt(Math.max(0, 1 - Math.pow(x / (w / 2), 2))); };
    for (let i = 0; i < N; i++) {
      const x0 = -Math.cos(i / N * Math.PI) * w / 2, x1 = -Math.cos((i + 1) / N * Math.PI) * w / 2, h0 = high(x0), h1 = high(x1), z = d / 2;
      const uv = [[x0 / 2, h0 / 2], [x1 / 2, h1 / 2], [x1 / 2, y1 / 2], [x0 / 2, y1 / 2]];
      b.quad("stone", V(x0, h0, z), V(x1, h1, z), V(x1, y1, z), V(x0, y1, z), { uv: uv });
      b.quad("stone", V(x1, h1, -z), V(x0, h0, -z), V(x0, y1, -z), V(x1, y1, -z), { uv: [uv[1], uv[0], uv[3], uv[2]] });
      b.tinted(0.55, function () { b.quad("ashlar", V(x0, h0, -z), V(x1, h1, -z), V(x1, h1, z), V(x0, h0, z)); });
      // The ring of dressed stones round it, some shaken loose.
      const a = (x0 + x1) / 2, m = (h0 + h1) / 2, turn = Math.atan2(h1 - h0, x1 - x0), l = Math.hypot(h1 - h0, x1 - x0);
      [1, -1].forEach(function (s) {
        b.at(a, m, s * z, { z: turn }, function () { b.box("ashlar", l * 0.93, 0.36, 0.16, 0, rand(-0.05, 0.02), 0); });
      });
    }
    return high;
  }
  // A leaf of the gate, hinged at x on its side s, swung open.
  function leaf(b, x, z, w, h, turn, s) {
    b.at(x, 0, z, { y: turn, z: s * 0.018 }, function () {
      b.box("planksDark", w, h, 0.12, s * w / 2, 0.08, 0, { grain: "y" });
      [0.5, h * 0.52, h - 0.45].forEach(function (y) { b.box("iron", w * 0.92, 0.11, 0.17, s * w * 0.47, y, 0); });
      [1, -1].forEach(function (f) { b.at(s * w / 2, 0, 0, f > 0 ? 0 : Math.PI, function () { b.panel("filth", w, 0.7, 0, 0.08, 0.075); }); });
    });
  }

  Game.defineModel("townGate", {
    label: "Town gate", category: "Buildings",
    labRadius: 20, labTargetY: 3.4,
    defaults: { kind: "gatehouse", w: 4.8 },
    fields: [
      { key: "kind", label: "Kind", type: "select", options: ["gatehouse", "postern"] },
      { key: "w", label: "Opening", type: "number", min: 2.2, max: 5.4, step: 0.1 },
    ],
    build: function (b, site, p) {
      const w = p.w;
      b.shade = 0.92;
      if (p.kind === "postern") {
        // A plain arch through a thicker piece of wall, a pent roof on it.
        const d = 1.9, pier = 1.2, top = 4.9;
        b.grime = { from: 0, to: 4.4, dark: 0.42 };
        kit.lean(b, 0, 0, 0, rand(-0.03, 0.03), rand(-0.02, 0.02), function () {
          [-1, 1].forEach(function (s) { b.box("stone", pier + 0.3, top + 1, d, s * (w / 2 + pier / 2 + 0.15), -1, 0, { open: "bottom" }); });
          arch(b, w, d, 2, Math.min(1.25, w / 2), top);
          kit.roofAcross(b, { tex: "shingles", w: w + pier * 2 + 0.2, d: d, y: top, h: 1.15, over: 0.35, thick: 0.12, sag: 0.3, edge: "beam" }, "planksDark");
          [1, -1].forEach(function (s) {
            b.at(0, 0, s * d / 2, s > 0 ? 0 : Math.PI, function () {
              [-1, 1].forEach(function (k) { b.panel("filth", pier, rand(0.8, 1.4), k * (w / 2 + pier / 2 + 0.1), 0, 0.04); });
            });
          });
          kit.torch(b, site, w / 2 + 0.55, 2.1, d / 2);
          kit.torch(b, site, w / 2 + 0.6, 2.1, -d / 2, -1);
        });
        leaf(b, -w / 2 + 0.05, -d / 2 + 0.1, w * 0.95, 2.35, 1.72, 1);
        [-1, 1].forEach(function (s) { site.blockBox(s * (w / 2 + pier / 2), 0, pier / 2, d / 2 + 0.05); });
        site.blockBox(-w / 2 - 0.1, -d / 2 - w * 0.45, 0.12, w * 0.45);
        site.mark("shade", 0, 0, w / 2 + pier, d / 2, { soft: 1.2, strength: 0.75 });
        site.mark("mud", 0, 0, w / 2 - 0.2, 2.4, { soft: 1, strength: 0.7, round: true });
        return;
      }
      // Two square towers that no longer agree with each other, the arch
      // between them, and a timbered room over it.
      const d = 4, tw = 2.9, top = 4.75;
      b.grime = { from: 0, to: 6, dark: 0.42 };
      [-1, 1].forEach(function (s) {
        const h = s < 0 ? 8 : 7, x = s * (w / 2 + tw / 2);
        kit.lean(b, 0, 0, 0, s * rand(0.015, 0.045), rand(-0.03, 0.03), function () {
          b.at(x, 0, 0.3, 0, function () {
            const D = d + 0.8;
            b.box("stone", tw + 0.5, 1.8, D + 0.5, 0, -1, 0, { open: "bottom", taper: 0.9 });
            b.box("stone", tw, h - 0.8, D, 0, 0.8, 0, { open: "bottom", taper: 0.97 });
            // What is left round the top.
            const n = 3;
            if (s > 0) [[0, D / 2 - 0.25, 0], [0, -D / 2 + 0.25, 0], [tw / 2 - 0.25, 0, 1], [-tw / 2 + 0.25, 0, 1]].forEach(function (e) {
              const long = e[2] ? D : tw;
              for (let i = 0; i < n; i++) {
                if (Game.rng() < 0.25) continue;
                const o = (i - 1) * (long / 2 - 0.36);
                b.at(e[2] ? e[0] : o, h - 0.05, e[2] ? o : e[1], { z: rand(-0.06, 0.06) }, function () { b.box("stone", e[2] ? 0.42 : 0.68, rand(0.35, 0.85), e[2] ? 0.68 : 0.42, 0, 0, 0, { taper: 0.94 }); });
              }
            });
            else {
              [-1, 1].forEach(function (i) { [-1, 1].forEach(function (k) { b.box("beam", 0.2, 1, 0.2, i * (tw / 2 - 0.25), h - 0.1, k * (D / 2 - 0.25)); }); });
              kit.lean(b, h + 0.8, 0, 0, 0.07, -0.05, function () {
                b.at(0, 0, 0, 0, function () { kit.roof(b, { tex: "shingles", w: tw, d: D, y: h + 0.85, h: 2.1, over: 0.4, thick: 0.13, sag: 0.35, edge: "beam" }); });
                [1, -1].forEach(function (f) { kit.gable(b, "planksDark", tw, 2.1, h + 0.85, f * D / 2, f, { double: true }); });
              });
            }
            [[0, D / 2, tw], [Math.PI, D / 2, tw], [Math.PI / 2, tw / 2, D], [-Math.PI / 2, tw / 2, D]].forEach(function (f, i) {
              b.at(0, 0, 0, f[0], function () {
                b.at(0, 0, f[1] * 0.985, 0, function () {
                  b.panel("filth", f[2], 1.3, 0, 0.75, 0.05);
                  if (i < 2) { slit(b, 2.6); if (h > 7.5) slit(b, 5.4); }
                });
              });
            });
          });
        });
      });
      const high = arch(b, w + 0.1, d, 2.55, 1.45, top);
      // (jambs, where the towers have drawn away from it)
      [-1, 1].forEach(function (s) { b.box("stone", 0.45, top - 0.02, d - 0.04, s * (w / 2 + 0.26), 0, 0, { open: "bottom" }); });
      // The portcullis, drawn up and rusted there.
      const zp = d / 2 - 0.6;
      for (let x = -w / 2 + 0.3; x < w / 2 - 0.2; x += 0.52) b.box("beam", 0.13, 1.1, 0.13, x, high(x) - 0.36 + rand(-0.06, 0.06), zp);
      b.box("beam", w * 0.8, 0.14, 0.18, 0, high(0) - 0.02, zp);
      // The room over it: framed, daubed, sagging in the middle.
      const rw = w + 0.5, rh = 2.05, rd = d + 0.7;
      b.box("planksDark", rw, 0.2, rd + 0.1, 0, top - 0.02, 0.1);
      for (let x = -rw / 2 + 0.3; x < rw / 2; x += 0.62) b.box("beam", 0.16, 0.2, rd + 0.4, x, top - 0.2, 0.1);
      kit.lean(b, top, 0, 0, -0.03, 0.03, function () {
        b.at(0, 0, 0.1, 0, function () {
          b.box("plasterMud", rw, rh, rd, 0, top + 0.18, 0, { v0: top - 1, open: "top bottom" });
          [1, -1].forEach(function (s) {
            b.at(0, top + 0.18, s * rd / 2, s > 0 ? 0 : Math.PI, function () {
              const no = function (x0, x1) { return [-1.2, 1.2].every(function (o) { return x1 < o - 0.45 || x0 > o + 0.45; }); };
              kit.weather(b, rw, 0, rh, no, false);
              [0, rh - 0.18].forEach(function (y) { b.box("beam", rw + 0.1, 0.2, 0.16, 0, y, 0); });
              [-rw / 2 + 0.1, -0.45, 0.4, rw / 2 - 0.1].forEach(function (x) { b.beam("beam", V(x, 0, 0), V(x + rand(-0.08, 0.08), rh, 0), rand(0.14, 0.2)); });
              [-1.2, 1.2].forEach(function (x) { kit.window(b, "windowNight", x, 0.75, 0.5, 0.66); });
            });
          });
          kit.roofAcross(b, { tex: "shingles", w: rw - 0.6, d: rd, y: top + rh + 0.15, h: 2, over: 0.4, thick: 0.13, sag: 0.4, edge: "beam" }, "planksDark");
        });
      });
      // The leaves, folded back against the town side since anyone remembers.
      leaf(b, -w / 2 + 0.05, -d / 2 + 0.2, w / 2 - 0.1, 3, 1.66, 1);
      leaf(b, w / 2 - 0.05, -d / 2 + 0.2, w / 2 - 0.1, 3, -1.5, -1);
      // Fires for the night: torches either side of the arch, a brazier
      // before the gate and another behind it, a lantern in the passage.
      [-1, 1].forEach(function (s) { kit.torch(b, site, s * (w / 2 + 0.6), 2.5, d / 2 + 0.72); });
      kit.torch(b, site, -w / 2 - 2.3, 2.5, -d / 2 - 0.1, -1);
      kit.brazier(b, site, w / 2 + 1.7, d / 2 + 2.4);
      kit.brazier(b, site, w / 2 + 1.7, -d / 2 - 1.9);
      b.box("iron", 0.03, 0.8, 0.03, 0, 3.2, -0.2);
      b.box("lanternNight", 0.24, 0.3, 0.24, 0, 2.92, -0.2);
      b.box("iron", 0.3, 0.05, 0.3, 0, 3.22, -0.2);
      site.light(0, 2.7, -0.2, { night: true, radius: 8, strength: 1.1 });
      // Stones set to keep cart wheels off the corners.
      [-1, 1].forEach(function (s) { [d / 2 + 0.75, -d / 2 - 0.1].forEach(function (z) { b.rock("stone", 0.24, 0.42, 0.24, s * (w / 2 + 0.02), site.ground(s * w / 2, z) + 0.12, z, 0.2, true); }); });
      [-1, 1].forEach(function (s) {
        site.blockBox(s * (w / 2 + tw / 2 + 0.08), 0.3, tw / 2 + 0.05, d / 2 + 0.55);
        site.blockBox(s * (w / 2 + 0.05), -d / 2 - w / 4 + 0.1, 0.13, w / 4);
      });
      site.mark("shade", 0, 0.2, w / 2 + tw, d / 2 + 0.4, { soft: 1.8, strength: 0.6 });
      site.mark("mud", 0, 0.5, w / 2 - 0.3, d / 2 + 2.5, { soft: 1.4, strength: 0.6, round: true });
    },
  });
})();
