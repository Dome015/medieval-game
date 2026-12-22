// ------------------------------------------------------------------
// Wild things for open country, by where they belong (`category`):
// Forest, Plains, Mountains. Bushes, stones, dead wood, small plants.
//
// Only model-editor.html and dev/model-lab.html load this file for now.
// To place any of them on a map, list it after rocks.js in index.html,
// editor.html and village-editor.html too.
//
// Few triangles each: leaves, needles and twigs are painted on cards
// (as the grass and the brambles are); stones are cut in flat planes.
// Pictures start with "wd".
// ------------------------------------------------------------------
(function () {
  "use strict";
  const V = Game.kit.V, rand = Game.rand, TAU = Math.PI * 2, noise = Game.paint.noise;
  const lerp = Game.lerp, clamp = Game.clamp;
  const chance = function (p) { return Game.rng() < p; };

  // ---- Pictures ----------------------------------------------------------
  // Dots and lines on an empty picture; what falls outside is dropped.
  function sketch(w, h) {
    const data = new Array(w * h).fill(null);
    const s = {
      get: function (x, y) { return data[y * w + x]; },
      set: function (x, y, v) { x = Math.round(x); y = Math.round(y); if (x >= 0 && y >= 0 && x < w && y < h) data[y * w + x] = v; },
      line: function (x0, y0, x1, y1, v) {
        const n = Math.max(1, Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0))));
        for (let i = 0; i <= n; i++) s.set(x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * i / n, typeof v === "function" ? v(i / n) : v);
      },
    };
    return s;
  }
  const plant = function (metres, wind) { return { metres: metres, cutout: true, fit: true, wind: wind !== false }; };

  // A bush: bare stems below, a ragged round of leaves above.
  //   o: { ramp, v, ramp2 (some of the leaves), share, thin (how much sky
  //        shows through), low (leaves down to the ground), dots: [ramp, v, share], point (narrowing to a tip) }
  function bushPicture(name, w, h, metres, o) {
    Game.defineTexture(name, w, h, plant(metres), function () {
      const clump = noise(w, h, 7, 6), n = noise(w, h, Math.round(w / 2.4), Math.round(h / 2.4)), other = noise(w, h, 5, 5), spark = noise(w, h, w >> 1, h >> 1), stems = sketch(w, h);
      for (let i = 0; i < 9; i++) {
        const x = w / 2 + rand(-3, 3), l = rand(-0.42, 0.42) * w, top = h * rand(0.5, 0.85);
        for (let t = 0; t < 1; t += 1 / h) stems.set(x + l * Math.pow(t, 1.3), h - 1 - top * t, ["bark", 0.32 + t * 0.2 + (i % 3) * 0.08]);
      }
      return function (x, y) {
        const u = (x + 0.5 - w / 2) / (w / 2), t = 1 - y / h, wide = o.point ? Math.min(1, 0.62 + t * 2) * (1 - Math.pow(t, 1.7) * 0.8) : Math.min(1, (o.low ? 0.8 : 0.5) + t * 0.9);
        const up = o.point ? t * t * 0.75 : t > 0.45 ? (t - 0.45) / 0.55 : o.low ? 0 : (0.45 - t) / 0.5, e = (u / wide) * (u / wide) + up * up;
        const full = clump(x, y) * 0.6 + n(x, y) * 0.5;
        if (e > 1 || full < (o.thin || 0.3) + e * 0.36) return stems.get(x, y);
        if (o.dots && other(x + 9, y + 4) > 0.42 && spark(x, y) > 1 - o.dots[2]) return [o.dots[0], o.dots[1] + t * 0.15];
        const v = o.v + t * 0.24 + (n(x + 5, y + 2) - 0.5) * 0.7 - (full - 0.5) * 0.25;
        return [o.ramp2 && other(x, y) > 1 - o.share ? o.ramp2 : o.ramp, v];
      };
    });
  }
  bushPicture("wdHazel", 64, 64, [2, 2], { ramp: "moss", v: 0.22, ramp2: "straw", share: 0.42, thin: 0.32 });
  bushPicture("wdJuniper", 48, 64, [1.5, 2], { ramp: "pine", v: 0.36, thin: 0.24, low: true, point: true });
  bushPicture("wdGorse", 64, 48, [2, 1.5], { ramp: "moss", v: 0.06, thin: 0.16, low: true, dots: ["gold", 0.55, 0.3] });
  // Sprigs side by side, each thick with needles or tiny leaves; `tip`
  // colours their upper part.
  function sprigs(name, w, h, metres, count, ramp, v, tip) {
    Game.defineTexture(name, w, h, plant(metres), function () {
      const s = sketch(w, h);
      for (let i = 0; i < count; i++) {
        const x = lerp(w * 0.22, w * 0.78, Game.rng()), out = (x - w / 2) * rand(0.35, 0.85), top = h * rand(0.5, 0.97) * (1 - Math.pow(Math.abs(x + out - w / 2) / w * 2, 2) * 0.45), tone = rand(-0.12, 0.12), q = tip && chance(0.75);
        for (let t = 0; t <= 1; t += 0.6 / top) {
          const px = x + out * t, py = h - 1 - top * t, c = q && t > 0.5 && chance(0.8) ? [tip[0], tip[1] + (t - 0.5) * 0.6 + tone] : [ramp, v + t * 0.34 + tone];
          s.set(px, py, chance(0.25) ? ["bark", 0.25] : c);
          if (t > 0.12) { s.set(px - 1, py - 1, c); s.set(px + 1, py - 1, [c[0], c[1] - 0.12]); if (!tip && t < 0.9) { s.set(px - 2, py - 2, [c[0], c[1] + 0.08]); s.set(px + 2, py - 2, [c[0], c[1] - 0.05]); } }
        }
      }
      return s.get;
    });
  }
  sprigs("wdHeather", 48, 24, [1.5, 0.75], 46, "moss", 0.08, ["heather", 0.5]);
  sprigs("wdDwarf", 64, 48, [2, 1.5], 30, "pine", 0.3);

  // Blackthorn: a tangle of black twigs, spines, a few sloes left on it.
  Game.defineTexture("wdThorn", 64, 64, plant([2, 2], false), function (w, h) {
    const s = sketch(w, h);
    for (let k = -2; k <= 2; k++) (function grow(x, y, a, len, depth) {
      for (let i = 0; i < len; i++) {
        s.set(x, y, ["bark", 0.12 + depth * 0.11 + (i % 5) * 0.02]);
        if (depth < 1) s.set(x + 1, y, ["bark", 0.06]);
        if (i % 4 === 2 && depth > 0) s.set(x + (chance(0.5) ? 1 : -1), y - 1, ["bark", 0.5]);
        x += Math.sin(a); y -= Math.cos(a) * 0.95; a = clamp(a + rand(-0.3, 0.3), -1.7, 1.7);
        if (depth < 4 && i > 2 && chance(0.2)) grow(x, y, a + (chance(0.5) ? -1 : 1) * rand(0.5, 1.1), (len - i) * rand(0.5, 0.95), depth + 1);
      }
      if (depth > 1 && chance(0.3)) { s.set(x, y, ["woad", 0.45]); s.set(x + 1, y, ["woad", 0.25]); }
    })(w / 2 + k * 2, h - 1, k * 0.33, 40, 0);
    return s.get;
  });

  // Dog rose: long canes falling over, red hips.
  Game.defineTexture("wdRose", 64, 48, plant([2, 1.5]), function (w, h) {
    const s = sketch(w, h);
    for (let i = 0; i < 20; i++) {
      const x = w / 2 + rand(-6, 6), span = rand(-27, 27), top = rand(16, 45), tone = rand(0.15, 0.5);
      for (let t = 0; t <= 1; t += 0.012) {
        const px = x + span * t, py = h - Math.sin(t * 2.35) * top;
        s.set(px, py, [i % 3 ? "bark" : "moss", tone]);
        if (t > 0.2 && chance(0.2)) { const leaf = [chance(0.3) ? "straw" : "moss", rand(0.05, 0.6)]; s.set(px + 1, py, leaf); s.set(px, py - 1, leaf); s.set(px + 1, py + 1, leaf); }
        if (t > 0.4 && chance(0.035)) { s.set(px, py + 1, ["madder", 0.85]); s.set(px, py + 2, ["madder", 0.6]); s.set(px + 1, py + 1, ["madder", 0.7]); }
      }
    }
    return s.get;
  });

  // Tall and small plants of the grass. `head(s, x, y)` draws what is on top.
  function stalks(name, w, h, metres, count, o) {
    Game.defineTexture(name, w, h, plant(metres), function () {
      const s = sketch(w, h);
      for (let i = 0; i < (o.grass || 0); i++) {
        const x = rand(3, w - 4), l = rand(-6, 6), top = rand(0.15, 0.5) * h, tone = rand(-0.1, 0.1);
        s.line(x, h - 1, x + l, h - top, function (t) { return ["grass", 0.2 + t * 0.5 + tone]; });
      }
      for (let i = 0; i < count; i++) {
        const x = lerp(5, w - 6, (i + rand(0.2, 0.8)) / count), top = rand(o.min || 0.55, 0.92) * h, l = rand(-3, 3), tx = clamp(x + l, 3, w - 4), ty = h - top;
        s.line(x, h - 1, tx, ty, function (t) { return [o.stem || "moss", 0.2 + t * 0.35]; });
        for (let y = h - 2; y > ty + 3; y -= o.every || 4) { // leaves up the stem
          const q = chance(0.5) ? 1 : -1, len = (o.leaf || 2) * (0.5 + 0.5 * (y - ty) / top), px = lerp(x, tx, (h - y) / top);
          for (let k = 1; k <= len; k++) s.set(px + q * k, y - k * 0.5, [o.stem || "moss", 0.45 - k * 0.04]);
        }
        o.head(s, Math.round(tx), Math.round(ty), i);
      }
      return s.get;
    });
  }
  const bloom = function (s, x, y, ramp, v, mid) { // seen from the side: a small flat flower
    s.set(x, y, mid); s.set(x - 1, y, [ramp, v]); s.set(x + 1, y, [ramp, v - 0.1]); s.set(x, y - 1, [ramp, v + 0.1]); s.set(x, y + 1, [ramp, v - 0.2]);
  };
  stalks("wdThistle", 32, 48, [1, 1.5], 2, { every: 5, leaf: 7, min: 0.45, grass: 9, stem: "moss", head: function (s, x, y) {
    for (let k = -1; k <= 1; k++) { s.set(x + k, y, ["moss", 0.7]); s.set(x + k, y + 1, ["moss", 0.4]); s.set(x + k, y - 1, ["heather", 0.8]); }
    for (let k = -2; k <= 2; k++) s.set(x + k, y - 2, ["heather", 0.98 - Math.abs(k) * 0.12]);
    s.set(x, y - 3, ["heather", 0.7]); s.set(x - 2, y - 3, ["heather", 0.85]); s.set(x + 2, y - 3, ["heather", 0.75]);
  } });
  stalks("wdMeadow", 48, 32, [1.2, 0.8], 11, { grass: 22, min: 0.45, head: function (s, x, y, i) {
    if (i % 4 === 0) bloom(s, x, y, "madder", 0.85, ["soot", 0.4]);      // poppy
    else if (i % 4 === 1) bloom(s, x, y, "woad", 0.95, ["woad", 0.5]);   // cornflower
    else bloom(s, x, y, "pale", 0.8, ["gold", 0.7]);                     // ox-eye
  } });
  stalks("wdTansy", 32, 40, [0.9, 1.1], 3, { every: 4, leaf: 4, min: 0.4, grass: 10, head: function (s, x, y) { // tansy and yarrow: flat heads
    const yarrow = chance(0.35);
    for (let k = -3; k <= 3; k++) { s.set(x + k, y + (k + 9) % 2, [yarrow ? "pale" : "gold", yarrow ? 0.7 : 0.75 - Math.abs(k) * 0.05]); if (Math.abs(k) < 3) s.set(x + k, y + 1, [yarrow ? "pale" : "gold", 0.35]); }
  } });
  Game.defineTexture("wdTussock", 48, 32, plant([1.5, 1]), function (w, h) { // long grass falling outward from one root
    const s = sketch(w, h);
    for (let i = 0; i < 70; i++) {
      const x = w / 2 + rand(-5, 5), out = rand(-1, 1) * 21, top = rand(0.45, 0.97) * h, dry = chance(0.36), tone = rand(-0.12, 0.12);
      for (let t = 0; t <= 1; t += 0.03) s.set(x + out * t * t, h - 1 - top * Math.sin(t * rand(1.95, 2.05)), [dry ? "straw" : "grass", 0.16 + t * 0.5 + tone]);
    }
    return s.get;
  });

  // Dead leaves lying on the ground, seen from above.
  Game.defineTexture("wdLitter", 64, 64, plant([2, 2], false), function (w, h) {
    const s = sketch(w, h);
    for (let i = 0; i < 230; i++) {
      const a = Game.rng() * TAU, d = Math.pow(Game.rng(), 0.7) * 30, x = 31.5 + Math.cos(a) * d, y = 31.5 + Math.sin(a) * d, c = [["bark", 0.62], ["straw", 0.4], ["wood", 0.5], ["ochre", 0.55], ["rust", 0.55]][Math.floor(Game.rng() * 5)], v = c[1] + rand(-0.2, 0.15), flat = chance(0.5);
      s.set(x, y, [c[0], v]); s.set(x + 1, y, [c[0], v + 0.1]); s.set(x + (flat ? 2 : 0), y + (flat ? 0 : 1), [c[0], v - 0.05]); s.set(x + 1, y + 1, [c[0], v - 0.18]);
    }
    return s.get;
  });

  // Rock of the high ground: beds one on another, split across, with
  // pale lichen.
  Game.defineTexture("wdCrag", 64, 64, { metres: [3.4, 3.4] }, function (w, h) {
    const a = noise(w, h, 3, 6), b = noise(w, h, 7, 13), c = noise(w, h, 30, 26), bend = noise(w, h, 3, 2), gate = noise(w, h, 5, 9), lichen = noise(w, h, 7, 8);
    const beds = [3, 14, 21, 38, 45, 57], breaks = sketch(w, h);
    for (let i = 0; i < 6; i++) { let x = rand(0, w), y = rand(0, h); const slant = rand(-0.5, 0.5); for (let j = rand(6, 17); j > 0; j--) { breaks.set((x + w) % w, y % h, 1); x += slant + rand(-0.5, 0.5); y += 1; } }
    return function (x, y) {
      const yy = ((y + Math.round((bend(x, y) - 0.5) * 16)) % h + h) % h;
      let v = 0.53 + (a(x, yy) - 0.5) * 0.44 + (b(x, yy) - 0.5) * 0.24 + (c(x, y) - 0.5) * 0.2;
      const k = beds.findIndex(function (q) { return yy === q || yy === q + 1; });
      if (k >= 0 && gate(x, y) > 0.46) v += yy === beds[k] ? -0.3 : 0.08;
      if (breaks.get(x, y)) v -= 0.24;
      if (lichen(x, y) > 0.78 && c(x + 3, y) > 0.45) return ["plaster", v * 0.62];
      return ["stone", v];
    };
  });
  // Cloth-like cover and plain stuffs.
  const stuff = function (name, metres, paint, o) { Game.defineTexture(name, 32, 32, Object.assign({ metres: [metres, metres] }, o), paint); };
  stuff("wdMoss", 1.2, function (w, h) {
    const a = noise(w, h, 5, 5), n = noise(w, h, 15, 15);
    return function (x, y) { return [n(x + 4, y) > 0.86 ? "straw" : "moss", 0.36 + (a(x, y) - 0.5) * 0.5 + (n(x, y) - 0.5) * 0.7]; };
  });
  stuff("wdSoil", 1, function (w, h) {
    const a = noise(w, h, 5, 5), n = noise(w, h, 16, 16);
    return function (x, y) { return n(x + 9, y + 2) > 0.88 ? ["stone", 0.5] : ["mud", 0.34 + (a(x, y) - 0.5) * 0.4 + (n(x, y) - 0.5) * 0.6]; };
  });
  stuff("wdNeedleHeap", 0.8, function (w, h) { // what ants pile up
    const n = noise(w, h, 16, 16), a = noise(w, h, 4, 4);
    return function (x, y) { return [n(x + 5, y) > 0.8 ? "rust" : "bark", 0.38 + (n(x, y) - 0.5) * 0.7 + (a(x, y) - 0.5) * 0.3 + ((x * 3 + y * 5) % 7 === 0 ? 0.2 : 0)]; };
  });
  stuff("wdBone", 0.4, function (w, h) {
    const n = noise(w, h, 6, 9), f = noise(w, h, 16, 16);
    return function (x, y) { return [f(x, y) > 0.8 ? "moss" : "pale", 0.62 + (n(x, y) - 0.5) * 0.5 - (f(x, y) > 0.8 ? 0.3 : 0)]; };
  });
  const cap = function (name, ramp, v, spots) {
    stuff(name, 0.2, function (w, h) {
      const n = noise(w, h, 5, 5), f = noise(w, h, 9, 9);
      return function (x, y) { return spots && f(x, y) > 0.76 ? ["pale", 0.75] : [ramp, v + (n(x, y) - 0.5) * 0.35]; };
    });
  };
  cap("wdCap", "earth", 0.42); cap("wdCapRed", "madder", 0.66, true); cap("wdGill", "pale", 0.5);
  // Bark: under moss; silver, off a tree long dead; a birch's.
  const barks = function (name, metres, paint) { Game.defineTexture(name, 32, 64, { metres: metres, grain: true }, paint); };
  barks("wdMossBark", [1, 2], function (w, h) {
    const f = noise(w, h, 16, 7), m = noise(w, h, 4, 5), n = noise(w, h, 16, 30);
    return function (x, y) { return m(x, y) + (n(x, y) - 0.5) * 0.4 > 0.5 ? ["moss", 0.26 + (n(x + 3, y) - 0.5) * 0.55] : ["bark", 0.28 + (f(x, y) - 0.5) * 0.6]; };
  });
  barks("wdRotten", [0.8, 1.6], function (w, h) {
    const f = noise(w, h, 16, 5), n = noise(w, h, 14, 26);
    return function (x, y) { return [n(x, y) > 0.86 ? "rust" : "bark", 0.36 + (f(x, y) - 0.5) * 0.55 + (y % 11 === 0 ? -0.12 : 0)]; };
  });
  barks("wdSilver", [0.8, 1.6], function (w, h) {
    const f = noise(w, h, 16, 4), n = noise(w, h, 8, 12);
    return function (x, y) { const g = f(x + Math.sin(y * 0.1) * 3, y); return [g > 0.86 ? "bark" : "stone", g > 0.86 ? 0.1 : 0.62 + (g - 0.5) * 0.6 + (n(x, y) - 0.5) * 0.2]; };
  });
  barks("wdBirch", [0.6, 1.2], function (w, h) {
    const n = noise(w, h, 5, 20), f = noise(w, h, 10, 30), low = noise(w, h, 4, 6);
    return function (x, y) { return n(x, y) > 0.72 ? ["soot", 0.5 + f(x, y) * 0.4] : [low(x, y) > 0.78 ? "bark" : "pale", 0.42 + (f(x, y) - 0.5) * 0.4]; };
  });

  // ---- Making things -------------------------------------------------------
  // A solid through rings of corners, each closed on itself, from the
  // bottom up (anticlockwise seen from above). skin(up, k) names the
  // texture of a face: up is how far it faces the sky (1 flat), k its ring.
  function solid(b, rings, skin, top) {
    const face = function (p, q, r, k) {
      const n = q.clone().sub(p).cross(r.clone().sub(p)).normalize();
      b.tri(typeof skin === "string" ? skin : skin(n.y, k), p, q, r);
    };
    for (let k = 0; k + 1 < rings.length; k++) {
      const a = rings[k], c = rings[k + 1], n = a.length;
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n;
        if ((i + k) % 2) { face(a[i], a[j], c[j], k); face(a[i], c[j], c[i], k); }
        else { face(a[i], a[j], c[i], k); face(a[j], c[j], c[i], k); }
      }
    }
    if (top === false) return; // (its lid is made apart)
    const last = rings[rings.length - 1], mid = top || last.reduce(function (s, p) { return s.add(p); }, V(0, 0, 0)).multiplyScalar(1 / last.length);
    for (let i = 0; i < last.length; i++) face(mid, last[i], last[(i + 1) % last.length], rings.length);
  }
  // A stone cut in planes, w across, d deep (half sizes), h high, sunk a
  // little. o: { sides, shape: [[how wide, how high], ...], jag, lean: [x, z], skin }
  function stone(b, x, y, z, w, h, d, o) {
    o = o || {};
    const n = o.sides || 7, jag = o.jag == null ? 0.16 : o.jag, turn = Game.rng() * TAU, lean = o.lean || [rand(-0.15, 0.15), rand(-0.15, 0.15)];
    const out = []; for (let i = 0; i < n; i++) out.push([1 + rand(-jag, jag), rand(-0.3, 0.3)]);
    const rings = (o.shape || [[1, -0.2], [1.05, 0.3], [0.86, 0.72], [0.45, 1]]).map(function (s, k, all) {
      return out.map(function (q, i) {
        const a = turn + (i + q[1]) / n * TAU, r = s[0] * q[0] * (1 + rand(-jag, jag) * 0.5), up = Math.max(0, s[1]);
        return V(x + Math.sin(a) * r * w + lean[0] * w * up, y + h * (s[1] + (k ? rand(-0.06, 0.06) : 0)), z + Math.cos(a) * r * d + lean[1] * d * up);
      });
    });
    solid(b, rings, o.skin || "rock");
  }
  const mossy = function (tex, from) { return function (up) { return up > (from == null ? 0.62 : from) ? "wdMoss" : tex; }; };

  // A round stick through points, one skin all along, so no bend opens a
  // gap. radii: one for each point; cap: the picture on its first end.
  function pipe(b, tex, pts, radii, sides, cap) {
    const size = Game.textureInfo[tex].metres, last = pts.length - 1, rings = [], grown = [0];
    const side = V(0, 0, 0), t = V(0, 0, 0);
    pts.forEach(function (p, i) {
      t.copy(pts[Math.min(i + 1, last)]).sub(pts[Math.max(i - 1, 0)]).normalize();
      if (!i) side.set(Math.abs(t.y) > 0.8 ? 1 : 0, Math.abs(t.y) > 0.8 ? 0 : 1, 0); else grown.push(grown[i - 1] + p.distanceTo(pts[i - 1]));
      side.addScaledVector(t, -side.dot(t)).normalize();
      const other = t.clone().cross(side), ring = [];
      for (let j = 0; j < sides; j++) { const a = j / sides * TAU; ring.push(p.clone().addScaledVector(side, Math.cos(a) * radii[i]).addScaledVector(other, Math.sin(a) * radii[i])); }
      rings.push(ring);
    });
    const round = TAU * radii[0] / size[0] / sides;
    for (let i = 0; i < last; i++) for (let j = 0; j < sides; j++) {
      const k = (j + 1) % sides, v0 = grown[i] / size[1], v1 = grown[i + 1] / size[1];
      b.quad(tex, rings[i][j], rings[i][k], rings[i + 1][k], rings[i + 1][j], { uv: [[j * round, v0], [(j + 1) * round, v0], [(j + 1) * round, v1], [j * round, v1]] });
    }
    for (let j = 1; j + 1 < sides; j++) {
      b.tri(cap || tex, rings[0][0], rings[0][j + 1], rings[0][j]);
      if (radii[last] > 0.008) b.tri(tex, rings[last][0], rings[last][j], rings[last][j + 1]);
    }
    return pts;
  }
  // A crooked limb of so many `bends`; returns its points.
  // o: { wander, sides, cap, above(point): the ground, never below it;
  //      lies: and never higher over it than this }
  function limb(b, tex, from, dir, length, r0, r1, bends, o) {
    o = o || {};
    const pts = [from.clone()], radii = [r0], d = dir.clone().normalize(), w = o.wander == null ? 0.3 : o.wander;
    for (let i = 0; i < bends; i++) {
      const next = pts[i].clone().addScaledVector(d, length / bends), r = lerp(r0, r1, (i + 1) / bends);
      if (o.above) {
        const g = o.above(next);
        next.y = Math.max(o.lies ? Math.min(next.y, g + r + o.lies) : next.y, g + r * 0.6);
      }
      pts.push(next); radii.push(r);
      d.add(V(rand(-w, w), rand(-w, w), rand(-w, w))).normalize();
    }
    return pipe(b, tex, pts, radii, o.sides || 4, o.cap);
  }
  // Leaves: cards crossed in the middle and a ring of them leaning out, so
  // it is full from any side and from above.
  function foliage(b, tex, w, h, x, y, z, ring, lean) {
    const turn = Game.rng() * TAU;
    b.cards(tex, w, h, x, y, z, 2, turn);
    for (let i = 0; i < ring; i++) {
      const a = turn + (i + 0.5 + rand(-0.2, 0.2)) / ring * TAU, k = rand(0.72, 0.92);
      b.at(x + Math.sin(a) * w * 0.12, y, z + Math.cos(a) * w * 0.12, { y: a, x: lean || 0.5 }, function () {
        b.quad(tex, V(-w * k / 2, 0, 0), V(w * k / 2, 0, 0), V(w * k / 2, h * k, 0), V(-w * k / 2, h * k, 0), { up: true });
      });
    }
  }
  const spot = function (r) { const a = Game.rng() * TAU, d = Math.sqrt(Game.rng()) * r; return [Math.sin(a) * d, Math.cos(a) * d]; };
  const under = function (site, r, dark, x, z) {
    site.mark("shade", x || 0, z || 0, r, r, { soft: r * 0.7, strength: dark || 0.5, round: true });
    site.mark("mud", x || 0, z || 0, r * 0.8, r * 0.8, { soft: r * 0.6, strength: 0.5, round: true });
  };
  function mushroom(b, x, y, z, r, tex) {
    const h = r * rand(1.3, 2.1), dx = rand(-0.3, 0.3) * r, dz = rand(-0.3, 0.3) * r;
    b.tube("wdGill", V(x, y - 0.03, z), V(x + dx, y + h, z + dz), r * 0.34, r * 0.24, 3);
    b.lathe(tex, [[r, h - r * 0.12], [r * 0.72, h + r * 0.42], [0.001, h + r * 0.62]], 5, { x: x + dx, y: y, z: z + dz, cap: "wdGill", bottom: true, twist: Game.rng() });
  }
  // Fungus growing in shelves out of dead wood.
  const shelf = function (b, x, y, z, r) { b.rock("wdCap", r, r * 0.28, r, x, y, z, 0.12, true); };

  // ---- Bushes ----------------------------------------------------------------
  const SIZE = function (d, min, max) { return { defaults: { r: d }, fields: [{ key: "r", label: "Radius", type: "number", min: min, max: max, step: 0.05 }] }; };
  function bush(type, label, category, r, tex, high, ring, o) {
    o = o || {};
    Game.defineModel(type, Object.assign({
      label: label, category: category, tree: true, labRadius: r * Math.max(5.5, high * 2.7), labTargetY: r * high * 0.45,
      build: function (b, site, p) {
        const h = p.r * high * rand(0.88, 1.12);
        b.grime = { from: 0, to: h, dark: 0.5 };
        foliage(b, tex, p.r * 2.1, h, 0, -0.06, 0, ring, o.lean);
        if (o.second) { const a = Game.rng() * TAU; foliage(b, tex, p.r * 1.3, h * 0.66, Math.sin(a) * p.r * 0.7, -0.06, Math.cos(a) * p.r * 0.7, 2, o.lean); }
        if (o.stems) for (let i = 0; i < o.stems; i++) {
          const a = i / o.stems * TAU + rand(-0.3, 0.3);
          b.tube("bark", V(Math.sin(a) * 0.05, -0.1, Math.cos(a) * 0.05), V(Math.sin(a) * p.r * 0.32, h * 0.48, Math.cos(a) * p.r * 0.32), 0.045 * p.r, 0.012, 3);
        }
        under(site, p.r * 0.75, 0.6);
        if (o.block) site.blockCircle(0, 0, p.r * o.block);
      },
    }, SIZE(r, r * 0.4, r * 2)));
  }
  bush("hazel", "Hazel bush", "Forest", 1.2, "wdHazel", 1.75, 4, { stems: 5, second: true });
  bush("juniper", "Juniper", "Mountains", 0.6, "wdJuniper", 3.6, 4, { lean: 0.13, block: 0.4 });
  bush("gorse", "Gorse", "Plains", 1, "wdGorse", 1.15, 5, { second: true, lean: 0.6 });
  bush("blackthorn", "Blackthorn", "Plains", 1.1, "wdThorn", 1.6, 4, { stems: 4, lean: 0.4, block: 0.35 });
  bush("dogrose", "Dog rose", "Plains", 1.1, "wdRose", 1.3, 4, { lean: 0.55 });

  Game.defineModel("heather", {
    label: "Heather", category: "Mountains", labRadius: 5, labTargetY: 0.2,
    build: function (b, site) {
      b.grime = { from: 0, to: 0.5, dark: 0.6 };
      for (let i = 0; i < 7; i++) { const p = i ? spot(1.1) : [0, 0], s = rand(0.7, 1.15); foliage(b, "wdHeather", s, s * 0.5, p[0], site.ground(p[0], p[1]) - 0.03, p[1], 3, 0.6); }
      site.mark("mud", 0, 0, 1, 1, { soft: 0.8, strength: 0.4, round: true });
    },
  });
  // Mountain pine: it creeps along the ground and turns up at the ends.
  Game.defineModel("dwarfPine", {
    label: "Dwarf mountain pine", category: "Mountains", tree: true, labRadius: 8, labTargetY: 0.6,
    build: function (b, site) {
      b.grime = { from: 0, to: 1.4, dark: 0.6 };
      const n = 6, turn = Game.rng() * TAU;
      for (let i = 0; i < n; i++) {
        const a = turn + (i + rand(-0.25, 0.25)) / n * TAU, l = rand(0.9, 1.7), s = Math.sin(a), c = Math.cos(a), g = site.ground(s * l, c * l);
        const mid = V(s * l * 0.6, g * 0.6 + rand(0.12, 0.3), c * l * 0.6), end = V(s * l, g + rand(0.45, 0.8), c * l);
        pipe(b, "bark", [V(0, 0.02, 0), mid, end], [0.085, 0.06, 0.025], 4);
        const w = rand(1.25, 1.7);
        b.at(end.x, g + 0.08, end.z, { y: a, x: 0.25 }, function () { b.cards("wdDwarf", w, w * 0.72, 0, 0, 0, 2, rand(0, 1)); });
      }
      foliage(b, "wdDwarf", 1.7, 1.2, 0, 0.05, 0, 0);
      under(site, 1.4, 0.65);
      site.blockCircle(0, 0, 0.5);
    },
  });

  // ---- Forest ------------------------------------------------------------------
  Game.defineModel("ferns", {
    label: "Ferns", category: "Forest", labRadius: 5, labTargetY: 0.35,
    build: function (b, site) {
      b.grime = { from: 0, to: 0.8, dark: 0.55 };
      for (let i = 0; i < 4; i++) { const p = i ? spot(0.9) : [0, 0], s = rand(0.8, 1.4); foliage(b, "fern", s * 1.3, s * 0.8, p[0], site.ground(p[0], p[1]) - 0.03, p[1], 3, 0.75); }
      site.mark("shade", 0, 0, 0.8, 0.8, { soft: 0.7, strength: 0.4, round: true });
    },
  });
  // What the wind brings down: a handful of sticks.
  Game.defineModel("twigs", {
    label: "Fallen twigs", category: "Forest", labRadius: 3, labTargetY: 0.05,
    build: function (b, site) {
      const above = function (p) { return site.ground(p.x, p.z); };
      b.tinted(1.3, function () { for (let i = 0; i < 8; i++) {
        const p = spot(0.75), a = Game.rng() * TAU, l = rand(0.35, 1), r = rand(0.012, 0.028), y = site.ground(p[0], p[1]) + r + (i > 5 ? 0.05 : 0);
        const pts = limb(b, ["wdMossBark", "wdSilver", "bark"][i % 3], V(p[0], y, p[1]), V(Math.sin(a), 0, Math.cos(a)), l, r, r * 0.4, 2, { wander: 0.25, sides: 3, above: above, lies: 0.05 });
        if (l > 0.55) b.tube("bark", pts[1], pts[1].clone().add(V(Math.sin(a + 0.8) * l * 0.35, rand(0, 0.08), Math.cos(a + 0.8) * l * 0.35)), r * 0.6, r * 0.2, 3);
      } });
    },
  });
  // A bough torn off, its twigs still on, resting on its elbows.
  Game.defineModel("bough", {
    label: "Fallen bough", category: "Forest", labRadius: 5, labTargetY: 0.35,
    build: function (b, site) {
      b.grime = { from: 0, to: 0.7, dark: 0.65 };
      const above = function (p) { return site.ground(p.x, p.z); }, L = rand(2.4, 3.2), r = rand(0.09, 0.13);
      const main = limb(b, "bark", V(-L / 2, site.ground(-L / 2, 0) + r * 0.7, 0), V(1, 0.1, rand(-0.2, 0.2)), L, r, r * 0.3, 4, { wander: 0.2, sides: 5, cap: "endgrain", above: above, lies: 0.16 });
      b.tube("wdRotten", main[0].clone().add(V(0.02, 0, 0)), main[0].clone().add(V(-rand(0.2, 0.35), 0.05, 0.03)), r * 0.7, 0.01, 3); // where it tore
      [1, 2, 3].forEach(function (k) {
        const s = k % 2 ? 1 : -1, up = k === 2 ? 0.75 : 0.18, l = rand(0.8, 1.25);
        const arm = limb(b, "bark", main[k], V(0.7, up, s * rand(0.6, 0.9)), l, r * 0.5, r * 0.18, 2, { wander: 0.25, sides: 3, above: above }), end = arm[2];
        b.at(end.x - 0.15, end.y - 0.1, end.z - s * 0.1, { y: Math.atan2(0.7, s * 0.8), x: 1.15 - up * 0.6 }, function () { b.cards("twigs", 0.9, 0.95, 0, 0, 0, 2, 0.4); });
      });
      const tip = main[4];
      b.at(tip.x - 0.1, tip.y - 0.03, tip.z, { y: Math.PI / 2, x: 1.25 }, function () { b.cards("twigs", 0.9, 1, 0, 0, 0, 2, 0.3); });
      site.mark("shade", 0, 0, L * 0.4, 0.4, { soft: 0.5, strength: 0.4, round: true });
      site.blockBox(-L * 0.12, 0, L * 0.35, 0.12);
    },
  });
  // Brushwood thrown together, by a flood or by somebody.
  Game.defineModel("brushheap", {
    label: "Brushwood heap", category: "Forest", labRadius: 6, labTargetY: 0.4,
    build: function (b, site) {
      b.grime = { from: 0, to: 1.1, dark: 0.45 };
      for (let i = 0; i < 15; i++) {
        const a = Game.rng() * TAU, l = rand(0.8, 1.35), lift = 0.06 + i * 0.05, r = rand(0.02, 0.05), off = [rand(-0.3, 0.3), rand(-0.3, 0.3)], tip = rand(-0.16, 0.16);
        const s = Math.sin(a) * l, c = Math.cos(a) * l;
        const g = function (x, z) { return site.ground(x, z); };
        b.tube(i % 5 ? "bark" : "wdMossBark", V(off[0] - s, g(off[0] - s, off[1] - c) + Math.max(0.02, lift - tip - 0.08), off[1] - c), V(off[0] + s, g(off[0] + s, off[1] + c) + Math.max(0.03, lift + tip), off[1] + c), r, r * 0.5, 3, { cap: "endgrain", bottom: true });
      }
      for (let i = 0; i < 5; i++) { const a = i / 5 * TAU + rand(-0.3, 0.3); b.at(Math.sin(a) * 0.45, 0.12 + site.ground(Math.sin(a) * 0.45, Math.cos(a) * 0.45), Math.cos(a) * 0.45, { y: a, x: rand(0.7, 1.05) }, function () { b.cards("twigs", 1.2, 1.1, 0, 0, 0, 1, 0); }); }
      b.at(0, 0.25, 0, Game.rng() * 3, function () { b.cards("twigs", 1.4, 0.95, 0, 0, 0, 2, 0); });
      under(site, 1, 0.45);
      site.blockCircle(0, 0, 0.85);
    },
  });
  Game.defineModel("leafLitter", {
    label: "Leaf litter", category: "Forest", labRadius: 4, labTargetY: 0,
    build: function (b, site) {
      const lay = function (cx, cz, s, y, turn) { // four squares, each corner on the ground
        const c = Math.cos(turn), n = Math.sin(turn), at = function (u, v) { const x = cx + ((u - 0.5) * c + (v - 0.5) * n) * s, z = cz + (-(u - 0.5) * n + (v - 0.5) * c) * s; return V(x, site.ground(x, z) + y, z); };
        for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) {
          const u = i / 2, v = j / 2, e = 0.5;
          b.quad("wdLitter", at(u, v + e), at(u + e, v + e), at(u + e, v), at(u, v), { up: true, uv: [[u, 1 - v - e], [u + e, 1 - v - e], [u + e, 1 - v], [u, 1 - v]] });
        }
      };
      lay(0, 0, 2.2, 0.02, Game.rng() * 3); lay(rand(-0.6, 0.6), rand(-0.6, 0.6), 1.7, 0.04, Game.rng() * 3);
      site.mark("mud", 0, 0, 0.9, 0.9, { soft: 0.7, strength: 0.4, round: true });
    },
  });
  Game.defineModel("mushrooms", {
    label: "Mushrooms", category: "Forest", labRadius: 1.6, labTargetY: 0.08,
    defaults: { kind: "brown" },
    fields: [{ key: "kind", label: "Kind", type: "select", options: ["brown", "red"] }],
    build: function (b, site, p) {
      b.grime = { from: 0, to: 0.12, dark: 0.6 };
      const tex = p.kind === "red" ? "wdCapRed" : "wdCap", n = p.kind === "red" ? 5 : 7;
      for (let i = 0; i < n; i++) { const a = i * 2.4 + rand(-0.3, 0.3), d = i ? 0.09 + i * 0.03 : 0, x = Math.sin(a) * d, z = Math.cos(a) * d; mushroom(b, x, site.ground(x, z), z, rand(0.035, 0.075) * (i ? 1 : 1.3), tex); }
    },
  });
  // A trunk down for years: hollow, soft, half gone back to the forest.
  Game.defineModel("rottenLog", {
    label: "Rotten hollow log", category: "Forest", labRadius: 5, labTargetY: 0.3,
    defaults: { length: 3 },
    fields: [{ key: "length", label: "Length", type: "number", min: 1.5, max: 6, step: 0.1 }],
    build: function (b, site, p) {
      const L = p.length, r = rand(0.32, 0.42), n = 8, ya = site.ground(-L / 2, 0), yb = site.ground(L / 2, 0);
      b.grime = { from: Math.min(ya, yb) - 0.1, to: Math.max(ya, yb) + r * 1.6, dark: 0.5 };
      // Rings along it, each ragged at the two ends.
      const ring = function (t, k, rag) {
        const out = [], x = (t - 0.5) * L, y = lerp(ya, yb, t) + r * 0.72;
        for (let i = 0; i < n; i++) { const a = i / n * TAU; out.push(V(x + (rag ? rag[i] : 0), y + Math.cos(a) * r * k, Math.sin(a) * r * k)); }
        return out;
      };
      const ragA = [], ragB = []; for (let i = 0; i < n; i++) { ragA.push(rand(-0.05, 0.32)); ragB.push(-rand(-0.05, 0.4)); }
      const strip = function (tex, A, B, flip, v0, v1) {
        for (let i = 0; i < n; i++) { const j = (i + 1) % n, uv = [[i / 4, v0], [(i + 1) / 4, v0], [(i + 1) / 4, v1], [i / 4, v1]]; if (flip) b.quad(tex, A[j], A[i], B[i], B[j], { uv: [uv[1], uv[0], uv[3], uv[2]] }); else b.quad(tex, A[i], A[j], B[j], B[i], { uv: uv }); }
      };
      const oa = ring(0, 1.04, ragA), om = ring(0.5, 0.97), ob = ring(1, 0.88, ragB), ia = ring(0, 0.8, ragA), im = ring(0.5, 0.72), ib = ring(1, 0.66, ragB);
      strip("wdMossBark", oa, om, false, 0, L / 4); strip("wdMossBark", om, ob, false, L / 4, L / 2);
      strip("wdRotten", oa, ia, true, 0, 0.06); strip("wdRotten", ob, ib, false, 0, 0.06);
      b.tinted(0.45, function () { strip("wdRotten", ia, im, true, 0, L / 4); strip("wdRotten", im, ib, true, L / 4, L / 2); });
      for (let i = 0; i < 4; i++) { const t = rand(0.2, 0.8), x = (t - 0.5) * L, s = i % 2 ? 1 : -1; shelf(b, x, lerp(ya, yb, t) + r * rand(0.7, 1.15), s * r * 0.95, rand(0.07, 0.12)); }
      [-0.3, 0.32].forEach(function (t, i) { const s = i ? 1 : -1, x = t * L; foliage(b, "fern", 0.9, 0.6, x, site.ground(x, s * r * 1.25) - 0.03, s * r * 1.25, 2, 0.7); });
      b.tube("wdMossBark", V(L * 0.1, lerp(ya, yb, 0.6) + r * 1.2, 0), V(L * 0.1 + 0.25, lerp(ya, yb, 0.6) + r * 2.3, 0.2), 0.08, 0.03, 4, { cap: "endgrain" });
      site.blockBox(0, 0, L / 2, r * 0.9);
      site.mark("shade", 0, 0, L / 2, r * 1.2, { soft: 0.4, strength: 0.65 });
      site.mark("mud", 0, 0, L / 2 + 0.2, r + 0.4, { soft: 0.6, strength: 0.6 });
    },
  });
  // Snapped off at a man's height, its heart rotted out.
  Game.defineModel("snappedStump", {
    label: "Snapped stump", category: "Forest", labRadius: 5, labTargetY: 0.7,
    build: function (b, site) {
      const r = rand(0.34, 0.46), h = rand(0.9, 1.6), n = 8, tops = [], peak = Game.rng() * TAU;
      b.grime = { from: 0, to: h, dark: 0.55 };
      for (let i = 0; i < n; i++) tops.push(h * (0.62 + 0.3 * Math.cos(i / n * TAU - peak)) + rand(-0.12, 0.2));
      const ring = function (k, y) { const out = []; for (let i = 0; i < n; i++) { const a = i / n * TAU, q = typeof k === "function" ? k(i) : k; out.push(V(Math.sin(a) * r * q, typeof y === "function" ? y(i) : y, Math.cos(a) * r * q)); } return out; };
      const foot = []; for (let i = 0; i < n; i++) foot.push(i % 2 ? 1.25 : 1.75);
      const skins = ["wdMossBark", "wdMossBark", "wdRotten", "wdRotten"];
      solid(b, [ring(function (i) { return foot[i]; }, -0.15), ring(1.06, 0.3), ring(0.92, function (i) { return tops[i]; }), ring(0.6, function (i) { return tops[i] - 0.08; }), ring(0.45, h * 0.3)],
        function (up, k) { return skins[Math.min(k, 3)]; });
      for (let i = 0; i < 4; i++) { const a = peak + rand(-0.9, 0.9); shelf(b, Math.sin(a) * r * 0.98, h * (0.3 + i * 0.14), Math.cos(a) * r * 0.98, rand(0.08, 0.14)); }
      for (let i = 0; i < 4; i++) { const a = i / 4 * TAU + rand(-0.3, 0.3), l = r * rand(1.9, 2.5); b.tube("wdMossBark", V(Math.sin(a) * r * 0.6, 0.2, Math.cos(a) * r * 0.6), V(Math.sin(a) * l, -0.12, Math.cos(a) * l), r * 0.4, 0.05, 4); }
      site.blockCircle(0, 0, r);
      under(site, r * 1.7, 0.6);
    },
  });
  // Thrown by a storm: the plate of its roots stands up out of the hole.
  Game.defineModel("uprooted", {
    label: "Uprooted tree", category: "Forest", labRadius: 10, labTargetY: 0.9,
    build: function (b, site) {
      const R = rand(1.15, 1.5), L = rand(4.6, 6), r = R * 0.24, end = site.ground(L, 0) + 0.25;
      b.grime = { from: 0, to: 1.6, dark: 0.55 };
      b.tube("bark", V(0.05, R * 0.72, 0), V(L * 0.5, lerp(R * 0.72, end, 0.52), 0.06), r, r * 0.8, 7);
      b.tube("bark", V(L * 0.5 - 0.04, lerp(R * 0.72, end, 0.51), 0.06), V(L, end, rand(-0.2, 0.2)), r * 0.8, r * 0.6, 7, { cap: "endgrain" });
      [0.45, 0.62, 0.8].forEach(function (t, i) { // boughs, broken short on the ground's side
        const s = i % 2 ? 1 : -1, y = lerp(R * 0.72, end, t), arm = limb(b, "bark", V(L * t, y, 0), V(0.5, i === 1 ? 1 : 0.5, s * 0.9), rand(0.7, 1.5), r * 0.36, r * 0.12, 2, { sides: 4, wander: 0.25 });
        if (i !== 0) b.at(arm[2].x, arm[2].y - 0.2, arm[2].z, { y: s > 0 ? 0.4 : 2.7, x: 0.5 }, function () { b.cards("twigs", 1.1, 1.1, 0, 0, 0, 2, 0); });
      });
      // The plate: soil held between the roots, upright, its flat side to -x.
      b.at(0.12, R * 0.62, 0, { z: Math.PI / 2 - 0.14 }, function () {
        stone(b, 0, 0, 0, R, 0.42, R, { sides: 9, jag: 0.2, lean: [0, 0], shape: [[0.12, -0.95], [0.98, -0.1], [0.85, 0.6], [0.4, 1]], skin: "wdSoil" });
        for (let i = 0; i < 9; i++) {
          const a = i / 9 * TAU + rand(-0.2, 0.2), k = rand(1.12, 1.5), y = rand(0, 0.35);
          const mid = V(Math.sin(a) * R * 0.75, 0.4 + y * 0.3, Math.cos(a) * R * 0.75), tip = V(Math.sin(a + 0.2) * R * k, y, Math.cos(a + 0.2) * R * k);
          pipe(b, "bark", [V(Math.sin(a) * 0.1, 0.25, Math.cos(a) * 0.1), mid, tip], [r * 0.5, r * 0.28, 0.012], 4);
        }
        for (let i = 0; i < 3; i++) { const p = spot(R * 0.7); b.rock("rock", 0.14, 0.12, 0.13, p[0], 0.44, p[1], 0.2, true); }
      });
      site.blockBox(L * 0.5, 0, L * 0.5, r); site.blockBox(0, 0, 0.35, R * 0.85);
      site.mark("mud", -0.5, 0, 1.3, R * 1.1, { soft: 0.8, strength: 1, round: true });
      site.mark("shade", -0.4, 0, 0.9, R * 0.8, { soft: 0.6, strength: 0.7, round: true });
      site.mark("shade", L * 0.5, 0, L * 0.45, 0.4, { soft: 0.6, strength: 0.5 });
    },
  });
  Game.defineModel("firSapling", {
    label: "Young fir", category: "Forest", tree: true, labRadius: 6, labTargetY: 0.8,
    build: function (b, site) {
      const h = rand(1.3, 2.3), n = 5;
      b.tube("bark", V(0, -0.1, 0), V(rand(-0.05, 0.05), h * 0.9, 0), 0.04, 0.012, 4);
      for (let k = 0; k < 3; k++) {
        const t = k / 2, r = h * lerp(0.36, 0.15, t) * rand(0.9, 1.1), top = h * lerp(0.52, 1.02, t), drop = h * lerp(0.44, 0.36, t), turn = Game.rng() * 6;
        b.tinted(lerp(0.8, 1.08, t), function () {
          for (let i = 0; i < n; i++) {
            const p = function (j, q, y) { const a = turn + j / n * TAU; return V(Math.sin(a) * r * q, y, Math.cos(a) * r * q); }, u = i * 0.4;
            b.quad("needles", p(i, 1, top - drop), p(i + 1, 1, top - drop), p(i + 1, 0.03, top), p(i, 0.03, top), { uv: [[u, 0.02], [u + 0.4, 0.02], [u + 0.4, 1], [u, 1]] });
          }
        });
      }
      under(site, h * 0.3, 0.55);
    },
  });
  // Three stems from one root, white and thin, nearly bare.
  Game.defineModel("birch", {
    label: "Birch clump", category: "Forest", tree: true, labRadius: 11, labTargetY: 2.6,
    build: function (b, site) {
      const n = 3, turn = Game.rng() * TAU;
      b.grime = { from: 0, to: 1.2, dark: 0.5 };
      for (let i = 0; i < n; i++) {
        const a = turn + i / n * TAU + rand(-0.4, 0.4), h = rand(4.2, 6) * (i ? 0.85 : 1), out = rand(0.08, 0.2), d = V(Math.sin(a) * out, 1, Math.cos(a) * out);
        const pts = limb(b, "wdBirch", V(Math.sin(a) * 0.12, -0.15, Math.cos(a) * 0.12), d, h, 0.11, 0.02, 3, { wander: 0.1, sides: 5 });
        for (let k = 0; k < 4; k++) {
          const p = pts[1].clone().lerp(pts[3], k * 0.32), s = lerp(2.1, 1.2, k / 3), q = k * 2.2 + rand(0, 1);
          b.at(p.x, p.y - 0.12, p.z, { y: q, x: k === 3 ? 0.1 : 0.62 }, function () { b.cards("twigs", s, s, 0, 0, 0, k === 3 ? 2 : 1, 0); if (k > 0) b.cards("deadLeaves", s * 0.75, s * 0.75, 0, s * 0.18, 0.02, 1, 0.5); });
        }
      }
      site.blockCircle(0, 0, 0.32);
      under(site, 0.7, 0.45);
    },
  });
  Game.defineModel("anthill", {
    label: "Wood ants' hill", category: "Forest", labRadius: 4, labTargetY: 0.35,
    build: function (b, site) {
      const r = rand(0.55, 0.85), h = r * rand(0.85, 1.1);
      b.grime = { from: 0, to: h, dark: 0.6 };
      stone(b, 0, 0, 0, r, h, r, { sides: 9, jag: 0.07, shape: [[1.12, -0.15], [0.9, 0.3], [0.58, 0.72], [0.2, 0.98]], skin: "wdNeedleHeap" });
      for (let i = 0; i < 4; i++) { const a = Game.rng() * TAU, d = r * rand(0.6, 0.85); b.tube("bark", V(Math.sin(a) * d, h * 0.3, Math.cos(a) * d), V(Math.sin(a + 0.5) * d * 0.7, h * 0.72, Math.cos(a + 0.5) * d * 0.7), 0.016, 0.008, 3); }
      site.blockCircle(0, 0, r * 0.8);
      under(site, r * 1.15, 0.5);
    },
  });

  // ---- Plains --------------------------------------------------------------------
  function patch(type, label, category, tex, w, h, count, r, ring, lean) {
    Game.defineModel(type, {
      label: label, category: category, labRadius: 2.6 + r * 2.2, labTargetY: h * 0.45,
      build: function (b, site) {
        b.grime = { from: 0, to: h, dark: 0.65 };
        for (let i = 0; i < count; i++) { const p = i ? spot(r) : [0, 0], s = rand(0.75, 1.15); foliage(b, tex, w * s, h * s, p[0], site.ground(p[0], p[1]) - 0.03, p[1], ring, lean); }
      },
    });
  }
  patch("tussock", "Grass tussocks", "Plains", "wdTussock", 1.4, 0.85, 3, 0.9, 3, 0.5);
  patch("thistles", "Thistles", "Plains", "wdThistle", 0.85, 1.25, 4, 0.7, 0);
  patch("meadowFlowers", "Meadow flowers", "Plains", "wdMeadow", 1.1, 0.7, 6, 0.9, 0);
  patch("tansy", "Tansy and yarrow", "Plains", "wdTansy", 0.9, 1.05, 4, 0.7, 0);

  Game.defineModel("molehills", {
    label: "Molehills", category: "Plains", labRadius: 4, labTargetY: 0.05,
    build: function (b, site) {
      let x = -1.1, z = rand(-0.3, 0.3);
      for (let i = 0; i < 5; i++) {
        const r = rand(0.2, 0.34), g = site.ground(x, z);
        b.grime = { from: g, to: g + r * 0.6, dark: 0.7 };
        stone(b, x, g, z, r, r * 0.62, r, { sides: 7, jag: 0.14, shape: [[1.2, -0.2], [0.85, 0.4], [0.35, 0.95]], skin: "wdSoil" });
        site.mark("mud", x, z, r * 1.3, r * 1.3, { soft: 0.25, strength: 0.8, round: true });
        x += rand(0.4, 0.7); z += rand(-0.5, 0.5);
      }
    },
  });
  // Stones picked off a field and thrown in a heap at its edge.
  Game.defineModel("fieldstones", {
    label: "Heap of field stones", category: "Plains", labRadius: 5, labTargetY: 0.3,
    build: function (b, site) {
      b.grime = { from: 0, to: 0.7, dark: 0.45 };
      [[9, 0.85, 0, 0.3], [6, 0.48, 0.27, 0.27], [2, 0.16, 0.52, 0.24]].forEach(function (row) {
        for (let i = 0; i < row[0]; i++) {
          const a = (i + rand(-0.25, 0.25)) / row[0] * TAU, d = row[1] * rand(0.85, 1.15), s = row[3] * rand(0.75, 1.2), x = Math.sin(a) * d, z = Math.cos(a) * d;
          stone(b, x, (row[2] ? row[2] : site.ground(x, z)) - 0.03, z, s, s * 1.05, s * rand(0.75, 1), { sides: 5, shape: row[2] ? [[1, 0], [0.7, 0.85]] : [[1.05, -0.1], [0.72, 0.85]], skin: i % 4 ? "rock" : mossy("rock", 0.5) });
        }
      });
      stone(b, 0, -0.05, 0, 0.6, 0.55, 0.6, { sides: 6 }); // (fills the middle)
      b.cards("weeds", 0.9, 1, 0.75, -0.03, 0.6, 2, 0.4);
      b.cards("tuft", 1, 0.6, -0.8, -0.03, 0.55, 2, 1);
      site.blockCircle(0, 0, 0.95);
      under(site, 1.15, 0.6);
    },
  });
  // Something died here and nobody came for it: a sheep, picked clean.
  Game.defineModel("bones", {
    label: "Old bones", category: "Plains", rest: [[-0.7, 0, -0.3], [-0.7, 0, 0.3], [0.6, 0, -0.3], [0.6, 0, 0.3]], labRadius: 3, labTargetY: 0.12,
    build: function (b, site) {
      b.grime = { from: 0, to: 0.3, dark: 0.65 };
      const g = site.ground(0, 0), T = "wdBone";
      for (let i = 0; i < 7; i++) b.at(-0.42 + i * 0.13, g + 0.03 + (i === 3 ? 0.012 : 0), Math.sin(i * 0.6) * 0.04, { y: Math.cos(i * 0.6) * -0.2 }, function () { b.box(T, 0.095, 0.06, 0.06, 0, 0, 0); b.tri(T, V(-0.03, 0.02, 0.01), V(0.03, 0.02, 0.01), V(-0.015, 0.09, 0), { double: true }); });
      for (let i = 0; i < 5; i++) [-1, 1].forEach(function (s) { // ribs: one side stands, the other has sunk
        if (s < 0 && i === 3) return;
        const x = -0.3 + i * 0.125, up = s > 0 ? 1 : 0.35, l = 0.2 + Math.sin(i / 4 * 3) * 0.06;
        const p0 = V(x, g + 0.06, s * 0.03), p1 = V(x + 0.02, g + 0.06 + l * 0.75 * up, s * l * 0.7), p2 = V(x + 0.05, g + 0.03 + l * 0.62 * up, s * l * 1.25);
        pipe(b, T, [p0, p1, p2], [0.014, 0.012, 0.005], 3);
      });
      b.at(-0.78, g, 0.12, { y: 1.9 + rand(-0.4, 0.4), z: 0.12 }, function () { // the skull, on its jaw
        b.loft(T, [{ at: [0, 0.075, -0.1], w: 0.035, h: 0.04 }, { at: [0, 0.09, -0.04], w: 0.062, h: 0.058 }, { at: [0, 0.075, 0.05], w: 0.052, h: 0.046 }, { at: [0, 0.045, 0.17], w: 0.026, h: 0.024 }], 6, { start: true, end: "dark", turn: 0.5 });
        [-1, 1].forEach(function (s) {
          b.box("dark", 0.014, 0.032, 0.036, s * 0.052, 0.082, 0.012);
          pipe(b, T, [V(s * 0.03, 0.13, -0.05), V(s * 0.11, 0.15, -0.1), V(s * 0.15, 0.08, -0.05)], [0.02, 0.016, 0.004], 4); // horns
        });
      });
      [[0.62, 0.2, 0.7], [0.5, -0.3, 2.3], [-0.15, 0.42, 1.2]].forEach(function (p) { // legs, scattered
        const s = Math.sin(p[2]) * 0.13, c = Math.cos(p[2]) * 0.13, y = site.ground(p[0], p[1]) + 0.02, A = V(p[0] - s, y, p[1] - c), B = V(p[0] + s, y, p[1] + c);
        b.tube(T, A, B, 0.014, 0.012, 4); [A, B].forEach(function (q) { b.rock(T, 0.026, 0.02, 0.026, q.x, q.y, q.z, 0.1, true); });
      });
      b.cards("tuft", 0.5, 0.26, 0.3, g - 0.03, -0.42, 2, 0.5);
      site.mark("mud", 0, 0, 0.7, 0.5, { soft: 0.5, strength: 0.5, round: true });
    },
  });

  // ---- Stones and mountains --------------------------------------------------------
  Game.defineModel("mossyBoulder", {
    label: "Mossy boulder", category: "Forest", labRadius: 7, labTargetY: 0.6,
    defaults: { r: 1 },
    fields: [{ key: "r", label: "Radius", type: "number", min: 0.4, max: 2.5, step: 0.05 }],
    build: function (b, site, p) {
      const r = p.r;
      b.grime = { from: 0, to: r, dark: 0.5 };
      stone(b, 0, 0, 0, r, r * rand(1.05, 1.35), r * rand(0.75, 0.95), { sides: 8, skin: mossy("rock", 0.5) });
      const a = Game.rng() * TAU;
      stone(b, Math.sin(a) * r * 1.1, 0, Math.cos(a) * r, r * 0.42, r * 0.5, r * 0.36, { sides: 6, skin: mossy("rock", 0.55) });
      foliage(b, "fern", r * 0.9, r * 0.6, Math.sin(a + 1.1) * r * 1.02, -0.03, Math.cos(a + 1.1) * r * 0.95, 2, 0.7);
      site.blockCircle(0, 0, r * 0.95);
      under(site, r * 1.1, 0.65);
    },
  });
  Game.defineModel("boulders", {
    label: "Fallen boulders", category: "Mountains", labRadius: 9, labTargetY: 0.8,
    build: function (b, site) {
      b.grime = { from: 0, to: 1.6, dark: 0.55 };
      [[0, 0, 1.25], [1.75, 0.5, 0.8], [-1.35, 0.95, 0.65], [0.5, 1.5, 0.45], [-0.9, -1.3, 0.55]].forEach(function (q, i) {
        const r = q[2] * rand(0.88, 1.12), x = q[0] + rand(-0.15, 0.15), z = q[1] + rand(-0.15, 0.15);
        b.at(x, site.ground(x, z), z, { y: rand(0, 6), x: rand(-0.12, 0.12), z: rand(-0.15, 0.15) }, function () { stone(b, 0, 0, 0, r, r * rand(1, 1.4), r * rand(0.7, 1), { sides: i ? 6 : 8, jag: 0.2, shape: [[0.95, -0.25], [1.06, 0.28], [0.9, 0.7], [0.5, 1]], skin: "wdCrag" }); });
        site.blockCircle(x, z, r * 0.95);
        under(site, r, 0.6, x, z);
      });
      for (let i = 0; i < 6; i++) { const p = spot(2.3), s = rand(0.1, 0.22); b.rock("rock", s, s * 0.7, s, p[0], site.ground(p[0], p[1]) + 0.02, p[1], 0.2, true); }
    },
  });
  // Beds of rock coming up out of the ground, all tipped one way.
  Game.defineModel("outcrop", {
    label: "Rock outcrop", category: "Mountains", labRadius: 11, labTargetY: 1.2,
    defaults: { h: 2.6 },
    fields: [{ key: "h", label: "Height", type: "number", min: 1, max: 7, step: 0.1 }],
    build: function (b, site, p) {
      const h = p.h, tilt = rand(0.24, 0.36);
      b.grime = { from: 0, to: h * 0.7, dark: 0.55 };
      [[0, 0, 1], [-0.52, 0.16, 0.72], [0.46, -0.12, 0.66], [-0.95, -0.05, 0.4], [0.1, 0.44, 0.42]].forEach(function (q, i) {
        const x = q[0] * h, z = q[1] * h, k = q[2] * rand(0.92, 1.08);
        b.at(x, site.ground(x, z), z, { y: rand(-0.14, 0.14), z: tilt + rand(-0.05, 0.05) }, function () {
          stone(b, 0, 0, 0, h * 0.3 * (0.7 + k * 0.35), h * k, h * 0.52 * (0.6 + k * 0.4), { sides: 7, jag: 0.13, lean: [0, rand(-0.12, 0.12)], shape: [[1.05, -0.35], [1.02, 0.35], [0.94, 0.8], [0.68, 1]], skin: mossy("wdCrag", 0.84) });
        });
        site.blockCircle(x - Math.sin(tilt) * h * k * 0.3, z, h * 0.36 * (0.6 + k * 0.4));
      });
      for (let i = 0; i < 5; i++) { const a = Game.rng() * TAU, d = h * rand(0.75, 1.05), s = h * rand(0.05, 0.1), x = Math.sin(a) * d, z = Math.cos(a) * d * 0.8; b.rock("rock", s, s * 0.7, s, x, site.ground(x, z) + 0.02, z, 0.2, true); }
      foliage(b, "wdHeather", h * 0.3, h * 0.14, h * 0.5, site.ground(h * 0.5, h * 0.5) - 0.02, h * 0.5, 2, 0.7);
      under(site, h * 0.9, 0.6, -h * 0.15);
    },
  });
  Game.defineModel("rockNeedle", {
    label: "Rock needle", category: "Mountains", labRadius: 14, labTargetY: 2.6,
    defaults: { h: 5.5 },
    fields: [{ key: "h", label: "Height", type: "number", min: 2, max: 14, step: 0.5 }],
    build: function (b, site, p) {
      const h = p.h, r = h * 0.2;
      b.grime = { from: 0, to: h * 0.6, dark: 0.6 };
      stone(b, 0, 0, 0, r, h, r * 0.85, { sides: 6, jag: 0.26, lean: [rand(-0.7, 0.7), rand(-0.6, 0.6)], shape: [[1.5, -0.08], [1.1, 0.12], [1.08, 0.36], [0.72, 0.52], [0.76, 0.74], [0.24, 1]], skin: "wdCrag" });
      const a = Game.rng() * TAU;
      stone(b, Math.sin(a) * r * 1.05, 0, Math.cos(a) * r * 1.05, r * 0.7, h * 0.46, r * 0.6, { sides: 6, shape: [[1.2, -0.15], [1, 0.4], [0.72, 0.8], [0.3, 1]], skin: "wdCrag" });
      for (let i = 0; i < 5; i++) { const q = a + 1 + i * 1.1, d = r * rand(1.5, 2.1), s = r * rand(0.16, 0.34), x = Math.sin(q) * d, z = Math.cos(q) * d; stone(b, x, site.ground(x, z), z, s, s * 1.1, s, { sides: 5, shape: [[1, -0.2], [1, 0.4], [0.5, 1]], skin: "wdCrag" }); }
      site.blockCircle(0, 0, r * 1.2); site.blockCircle(Math.sin(a) * r * 1.05, Math.cos(a) * r * 1.05, r * 0.75);
      under(site, r * 1.8, 0.65);
    },
  });
  // A length of cliff, its face to +z, solid behind. Set them side by
  // side, sunk into a slope.
  Game.defineModel("cliff", {
    label: "Cliff face", category: "Mountains", labRadius: 17, labTargetY: 2.4,
    defaults: { w: 8, h: 5 },
    fields: [{ key: "w", label: "Width", type: "number", min: 4, max: 16, step: 1 }, { key: "h", label: "Height", type: "number", min: 2, max: 12, step: 0.5 }],
    build: function (b, site, p) {
      // Columns of rock across it, each as far out and as high as it likes,
      // rounded back at the two ends; two ledges run along it.
      const w = p.w, h = p.h, n = Math.round(w / 1.3), deep = 1.8 + h * 0.35, out = [], high = [], rings = [];
      b.grime = { from: 0, to: h * 0.8, dark: 0.5 };
      for (let i = 0; i <= n; i++) {
        const e = Math.abs(i / n - 0.5) * 2;
        out.push(rand(-0.45, 0.55) + (i % 3 === 1 ? 0.5 : 0) - Math.pow(e, 5) * 1.1);
        high.push(1 - rand(0, 0.2) - Math.pow(e, 4) * 0.12);
      }
      const step = h * 0.13; // how deep a ledge is
      [[-0.8 / h, 0.35], [0.16, 0.1], [0.4, 0], [0.42, -step], [0.7, -step * 1.1], [0.72, -step * 1.9], [1, -step * 2.1]].forEach(function (q, k) {
        const ring = [], t = q[0];
        for (let i = 0; i <= n; i++) {
          const wave = k > 1 && k < 6 ? Math.sin(i * 1.7 + (k > 3 ? 2 : 0)) * 0.05 : 0; // (a ledge isn't level)
          ring.push(V((i / n - 0.5) * w + (i && i < n ? rand(-0.2, 0.2) : 0), h * (t + wave) * (k ? high[i] : 1), q[1] + out[i] * (1 - Math.max(0, t) * 0.3) + rand(-0.14, 0.14)));
        }
        const y = function (i) { return h * t * (k ? high[i] : 1); };
        ring.push(V(w / 2 + 0.1, y(n), -deep * 0.55), V(w * 0.44, y(n), -deep), V(-w * 0.44, y(0), -deep), V(-w / 2 - 0.1, y(0), -deep * 0.55));
        rings.push(ring);
      });
      solid(b, rings, mossy("wdCrag", 0.7), false);
      // Its lid: strips from the ragged front edge to the straight back one.
      const edge = rings[rings.length - 1], right = edge[n + 2], left = edge[n + 3];
      for (let i = 0; i < n; i++) b.quad("wdMoss", edge[i], edge[i + 1], left.clone().lerp(right, (i + 1) / n), left.clone().lerp(right, i / n));
      b.tri("wdMoss", edge[n], edge[n + 1], right); b.tri("wdMoss", edge[0], left, edge[n + 4]);
      for (let i = 0; i < 8; i++) { const x = rand(-0.48, 0.48) * w, z = rand(0.5, 1.7), s = rand(0.18, 0.55) * (2 - z * 0.7); stone(b, x, site.ground(x, z), z, s, s, s * 0.85, { sides: 5, shape: [[1, -0.2], [1.02, 0.4], [0.5, 1]], skin: "wdCrag" }); }
      site.blockBox(0, -deep / 2 + 0.2, w / 2, deep / 2 + 0.2);
      site.mark("shade", 0, 0.5, w / 2, 0.8, { soft: 0.9, strength: 0.7 });
      site.mark("mud", 0, 0.9, w / 2, 0.9, { soft: 1, strength: 0.7 });
    },
  });
  Game.defineModel("scree", {
    label: "Scree", category: "Mountains", labRadius: 6, labTargetY: 0.05,
    build: function (b, site) {
      b.grime = { from: -0.05, to: 0.3, dark: 0.6 };
      for (let i = 0; i < 34; i++) {
        const p = spot(1.9), s = rand(0.1, 0.24) * (i % 9 ? 1 : 1.7), g = site.ground(p[0], p[1]);
        b.at(p[0], g + s * 0.2, p[1], { y: rand(0, 6), x: rand(-0.25, 0.25) }, function () { b.rock(i % 3 ? "wdCrag" : "rock", s * 1.15, s * 0.7, s * 0.85, 0, 0, 0, 0.2, true); });
      }
      site.mark("mud", 0, 0, 1.7, 1.7, { soft: 0.8, strength: 0.6, round: true });
    },
  });
  Game.defineModel("slab", {
    label: "Flat slab", category: "Mountains", rest: [[-1, 0, -0.6], [-1, 0, 0.6], [1, 0, -0.6], [1, 0, 0.6]], labRadius: 6, labTargetY: 0.25,
    build: function (b, site) {
      b.grime = { from: 0, to: 0.6, dark: 0.55 };
      const w = rand(1.2, 1.7), d = w * rand(0.6, 0.8);
      stone(b, w * 0.55, 0, 0.1, 0.42, 0.5, 0.5, { sides: 5, shape: [[1.1, -0.2], [1, 0.4], [0.75, 0.9]], skin: "wdCrag" }); // what it leans on
      b.at(0, 0.24, 0, { y: rand(-0.3, 0.3), z: 0.2, x: rand(-0.06, 0.06) }, function () { stone(b, 0, 0, 0, w, 0.36, d, { sides: 8, jag: 0.12, lean: [0, 0], shape: [[0.9, -0.55], [1.03, 0.1], [0.97, 0.9]], skin: mossy("wdCrag", 2) }); });
      site.blockBox(0, 0, w * 0.85, d * 0.8);
      under(site, w * 0.9, 0.5);
    },
  });
  // A pine that died standing on the ridge: wrung by the wind, silver.
  Game.defineModel("snag", {
    label: "Wind-twisted snag", category: "Mountains", tree: true, labRadius: 8, labTargetY: 1.4,
    build: function (b, site) {
      const h = rand(2.6, 3.8), wind = Game.rng() * TAU, W = V(Math.sin(wind), 0, Math.cos(wind));
      b.grime = { from: 0, to: 1, dark: 0.6 };
      const pts = [V(0, -0.15, 0)], r = 0.24;
      for (let k = 1; k <= 5; k++) { const t = k / 5; pts.push(V(rand(-0.13, 0.13), h * t * 0.92, rand(-0.13, 0.13)).addScaledVector(W, t * t * h * 0.42)); }
      pipe(b, "wdSilver", pts, pts.map(function (p, k) { return k === 5 ? 0.012 : r * (1 - k * 0.17); }), 5);
      [[2, 0.9], [3, 1], [3, -0.7], [4, 0.6]].forEach(function (q, i) { // what boughs are left all point away from the wind
        const from = pts[q[0]], d = W.clone().add(V(Math.cos(wind) * q[1] * 0.7, rand(0.05, 0.4), -Math.sin(wind) * q[1] * 0.7));
        const arm = limb(b, "wdSilver", from, d, h * rand(0.24, 0.38), 0.075 - i * 0.01, 0.01, 3, { wander: 0.4, sides: 3 });
        b.tube("wdSilver", arm[1], arm[1].clone().add(V(rand(-0.2, 0.2), rand(0.15, 0.35), rand(-0.2, 0.2))), 0.03, 0.006, 3);
      });
      for (let i = 0; i < 5; i++) { const a = i / 5 * TAU + rand(-0.3, 0.3), l = rand(0.5, 0.9); b.tube("wdSilver", V(Math.sin(a) * 0.06, 0.32, Math.cos(a) * 0.06), V(Math.sin(a) * l, site.ground(Math.sin(a) * l, Math.cos(a) * l) - 0.08, Math.cos(a) * l), 0.13, 0.03, 4); }
      stone(b, -W.x * 0.5, 0, -W.z * 0.5, 0.3, 0.3, 0.26, { sides: 6, skin: "wdCrag" });
      site.blockCircle(0, 0, 0.28);
      under(site, 0.6, 0.5);
    },
  });
})();
