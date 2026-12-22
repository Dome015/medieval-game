// ------------------------------------------------------------------
// The town watch: men-at-arms of about 1270, in the town's own dress,
// all alike: an iron hat (Eisenhut) over a mail coif, a padded
// jack, a mail shirt, and over it the town's surcoat, madder red gone
// dull, its tower sewn on the breast. A leather belt, bracers, dark
// hose. Each comes twice: with a winged spear, the town's shield on his
// back ("guard1-spear": for the gates), and with a sword at his hip
// ("guard1-sword": for the rounds). What differs is the man inside: his
// build, his face, how he stands and goes, and what he has done to his coat.
//
//   guard1  Ortolf, the sergeant: a barrel with no neck, a drinker's
//           nose and a great moustache, the gate's keys
//   guard2  Veit: far too tall, thin, stooping, long-faced, his hat too
//           low over his eyes
//   guard3  Rupp: short and as wide as a door, black-bearded, his nose
//           broken
//   guard4  Lutz: the old one, hollow, grey-bearded, lame
//   guard5  Matthes: the youngest, thin and freckled, his coat too big
//   guard6  Burkhart: a giant, slow and mild, a forked red-brown beard
//   guard7  Konrad: an old soldier, lean and straight, a hawk's nose, a
//           trimmed beard, his coat well kept
//   guard8  Heinz: pear-shaped, heavy-lidded, ill-shaven
//
//   dev/model-lab.html?model=rig-guard1-spear&full=1
//   dev/gallery.html?models=rig-guard1-spear,rig-guard1-sword&full=1&turn=0,0.785,1.571,3.142
//   &lamp=1   with a lantern in the left hand   &raise=1   holding it up
//
// They are built on the villagers' body (Game.peasantKit, js/models/
// peasant.js), each with his own shape. What is odd about a man is in his
// build, his bearing and his hair, not in props, scars or blotches. Iron
// is dull and dark, never bright.
//
// The spear is a part of its own ("weapon", its butt at its origin, up
// along +y) hung on the torso, and the right arm is bent to it each
// frame: P.hold. The sword hangs from the hips, the left hand resting on
// it. A lantern ("lantern", its handle at the origin) is in the left
// hand when state.lamp is 1; state.raise holds it up to see by.
// js/guards.js moves them.
// ------------------------------------------------------------------
(function () {
  "use strict";
  const K = Game.farmerKit, Q = Game.peasantKit, A = Game.anim;
  const V = function (x, y, z) { return new THREE.Vector3(x, y, z); };
  const R = function (x, y, z, w, h) { return { at: [x, y, z], w: w, h: h }; };
  const TAU = Math.PI * 2, HIP = K.HIP, SIDES = K.SIDES, TURN = K.TURN, J = K.J;
  const hash = K.hash, noise = K.noise, fromFront = K.fromFront, yAlong = K.yAlong, ringAt = K.ringAt;
  const H = function (x, y, z, w, h) { return R(x, y + HIP, z, w, h); };
  const clamp = Game.clamp, lerp = Game.lerp;

  // ---- Shared stuff to make them of ---------------------------------------
  // Iron: dark, scoured in places, dented, brown where the wet sits.
  const iron = function (w, h, seed, base) {
    const big = noise(w, h, 5, 5, seed), fine = noise(w, h, 22, 22, seed + 1), scr = noise(w, h, 4, 30, seed + 2);
    return function (x, y) {
      let v = base + (big(x, y) - 0.5) * 0.3 + (fine(x, y) - 0.5) * 0.1;
      if (scr(x, y) > 0.8) v += 0.07;
      if (big(x, y) < 0.3 && fine(x, y) > 0.5) return ["bark", v * 0.7 + 0.12];
      return ["steel", v];
    };
  };
  Game.defineTexture("pzgIron", 64, 64, { metres: [0.36, 0.36], blend: true }, function (w, h) { return iron(w, h, 401, 0.5); });
  // A blade, from its back (x 0) to its edge (the picture's far side).
  Game.defineTexture("pzgBlade", 48, 64, { metres: [1, 1], blend: true }, function (w, h) {
    const f = iron(w, h, 407, 0.46), nick = noise(w, h, 2, 20, 409);
    return function (x, y) {
      const c = f(x, y), t = x / w, edge = 0.8 + (nick(x, y) - 0.5) * 0.14;
      if (t > edge) return ["steel", 0.86 - (hash(x, y, 3) < 0.12 ? 0.3 : 0)];
      if (t > edge - 0.05) c[1] -= 0.08;
      return c;
    };
  });
  Game.defineTexture("pzgHaft", 24, 96, { metres: [0.12, 0.8], blend: true }, function (w, h) {
    const g = noise(w, h, 8, 3, 411), big = noise(w, h, 2, 5, 412);
    return function (x, y) { return ["wood", 0.3 + (g(x, y) - 0.5) * 0.26 + (big(x, y) - 0.5) * 0.2 + (hash(x, y, 5) < 0.03 ? -0.14 : 0)]; };
  });
  Game.defineTexture("pzgHide", 32, 32, { metres: [0.16, 0.16], blend: true }, function (w, h) {
    const f = Q.leather("wood", 0.2, w, h, 415);
    return function (x, y) { const v = f(x, y); if ((x + y) % 11 === 0) v[1] -= 0.12; return v; };
  });
  // The town's red: rag, sash, painted wood.
  Game.defineTexture("pzgRag", 32, 32, { metres: [0.2, 0.2], blend: true }, function (w, h) {
    const f = Q.wool("madder", 0.34, w, h, 417, { folds: 6, foldRows: 4 });
    return function (x, y) { return f(x, y, 1); };
  });
  // ---- Weapons ---------------------------------------------------------------
  // A blade along sections, bottom to top: each [y, z] of its back and
  // of its edge; thick at the back, nothing at the edge.
  function blade(b, secs, thick) {
    const y0 = secs[0][1], span = secs[secs.length - 1][1] - y0 || 1;
    const face = secs[1][0] > secs[1][2] ? -1 : 1; // (its edge behind it: the other way round)
    const vAt = function (q) { return clamp((q - y0) / span, 0, 1); };
    [1, -1].forEach(function (s) {
      for (let i = 0; i + 1 < secs.length; i++) {
        const a = secs[i], c = secs[i + 1];
        const p = [V(s * thick, a[1], a[0]), V(0, a[3], a[2]), V(0, c[3], c[2]), V(s * thick, c[1], c[0])];
        const uv = [[0.02, vAt(a[1])], [0.98, vAt(a[3])], [0.98, vAt(c[3])], [0.02, vAt(c[1])]];
        const tri = function (q) { // (a section may come to a point)
          if (p[q[0]].distanceToSquared(p[q[1]]) < 1e-9 || p[q[1]].distanceToSquared(p[q[2]]) < 1e-9 || p[q[2]].distanceToSquared(p[q[0]]) < 1e-9) return;
          const t = s * face < 0 ? q : [q[0], q[2], q[1]];
          b.tri("pzgBlade", p[t[0]], p[t[1]], p[t[2]], { uv: [uv[t[0]], uv[t[1]], uv[t[2]]] });
        };
        tri([0, 1, 2]); tri([0, 2, 3]);
      }
    });
    // the back, and its two ends
    const back = function (a, c) { b.quad("pzgBlade", V(-thick, a[1], a[0]), V(-thick, c[1], c[0]), V(thick, c[1], c[0]), V(thick, a[1], a[0]), { uv: [[0, 0], [0, 1], [0.2, 1], [0.2, 0]] }); };
    for (let i = 0; i + 1 < secs.length; i++) back(secs[i], secs[i + 1]);
    [secs[0], secs[secs.length - 1]].forEach(function (a, i) {
      const p = [V(-thick, a[1], a[0]), V(thick, a[1], a[0]), V(0, a[3], a[2])], uv = [[0, 0.5], [0.2, 0.5], [0.9, 0.5]];
      if (p[2].distanceToSquared(p[0]) < 1e-6) return;
      if (i) b.tri("pzgBlade", p[0], p[2], p[1], { uv: [uv[0], uv[2], uv[1]] }); else b.tri("pzgBlade", p[0], p[1], p[2], { uv: uv });
    });
  }
  // A shaft that never grew quite straight.
  function haft(b, long, r, bend) {
    b.loft("pzgHaft", [R(0, 0, 0, r * 1.05, r * 1.05), R(bend, long * 0.3, bend * 0.5, r, r), R(-bend * 0.7, long * 0.68, -bend * 0.4, r * 0.96, r * 0.96), R(0, long, 0, r * 0.86, r * 0.86)],
      6, { start: true, end: true, side: [0, 0, 1] });
    b.loft("pzgIron", [R(0, -0.012, 0, r * 0.5, r * 0.5), R(0, 0.012, 0, r * 1.25, r * 1.25), R(0, 0.1, 0, r * 1.2, r * 1.2)], 6, { start: true, end: true, side: [0, 0, 1] });
  }
  const socket = function (b, y0, y1, r) { b.loft("pzgIron", [R(0, y0, 0, r, r), R(0, y1, 0, r * 0.94, r * 0.94)], 6, { start: true, end: true, side: [0, 0, 1] }); };
  // A strip of the town's red, tied under the head and hanging along it.
  const rag = function (b, y, r, long) {
    b.loft("pzgRag", [R(0, y - 0.03, 0, r, r), R(0, y - 0.012, 0, r * 1.45, r * 1.45), R(0, y + 0.012, 0, r * 1.4, r * 1.4), R(0, y + 0.03, 0, r, r)], 6, { start: true, end: true, side: [0, 0, 1] });
    [[-0.012, 1], [0.014, 0.66]].forEach(function (t) {
      const l = long * t[1], z = -r * 1.2;
      b.loft("pzgRag", [R(t[0], y, z, 0.016, 0.006), R(t[0] * 1.8, y - l * 0.4, z - 0.018, 0.026, 0.005), R(t[0] * 1.2, y - l * 0.75, z - 0.01, 0.024, 0.005), R(t[0] * 2.4, y - l, z - 0.022, 0.007, 0.004)],
        4, { start: true, end: true, turn: 0.5 });
    });
  };
  // A winged spear, and the town's rag under its head.
  function drawSpear(b) {
    haft(b, 2.12, 0.0165, -0.009);
    b.loft("pzgIron", [R(0, 1.98, 0, 0.022, 0.022), R(0, 2.12, 0, 0.019, 0.019), R(0, 2.19, 0, 0.012, 0.012)], 6, { start: true, end: true, side: [0, 0, 1] });
    [1, -1].forEach(function (s) { // the wings
      b.loft("pzgIron", [R(0, 2.05, s * 0.014, 0.013, 0.007), R(0, 2.065, s * 0.06, 0.012, 0.006), R(0, 2.095, s * 0.095, 0.004, 0.004)], 4, { start: true, end: true });
    });
    const leaf = [[2.16, 0.01], [2.22, 0.034], [2.28, 0.037], [2.4, 0.022], [2.5, 0.002]];
    [1, -1].forEach(function (s) { blade(b, leaf.map(function (q) { return [0, q[0], s * q[1], q[0]]; }), 0.0085); });
    rag(b, 1.94, 0.021, 0.34);
  }
  // A sword in its scabbard, hung at the left hip: drawn from the
  // scabbard's mouth at the origin, the hilt up along +y, the cross
  // front to back (z). HILT: how far up the hand rests.
  const HILT = 0.072;
  function drawSword(b) {
    b.loft("pzgHide", [R(0, 0.0, 0, 0.012, 0.031), R(0, -0.45, 0, 0.011, 0.027), R(0, -0.74, 0, 0.0095, 0.02)], 6, { start: true, end: true });
    b.loft("pzgIron", [R(0, 0.004, 0, 0.0135, 0.0335), R(0, -0.05, 0, 0.0135, 0.033)], 6, { start: true, end: true });
    b.loft("pzgIron", [R(0, -0.69, 0, 0.0115, 0.0225), R(0, -0.755, 0, 0.01, 0.015), R(0, -0.785, 0, 0.004, 0.004)], 6, { start: true, end: true });
    b.loft("pzgIron", [R(0, 0.012, -0.105, 0.008, 0.007), R(0, 0.016, 0, 0.0095, 0.0095), R(0, 0.012, 0.105, 0.008, 0.007)], 4, { start: true, end: true, turn: 0.5 });
    b.loft("pzgHide", [R(0, 0.018, 0, 0.0125, 0.017), R(0, 0.07, 0, 0.0135, 0.018), R(0, 0.128, 0, 0.0105, 0.013)], 6, { start: true, end: true });
    b.loft("pzgIron", [R(-0.013, 0.153, 0, 0.018, 0.018), R(-0.009, 0.153, 0, 0.03, 0.03), R(0.009, 0.153, 0, 0.03, 0.03), R(0.013, 0.153, 0, 0.018, 0.018)], 8, { start: true, end: true, side: [0, 0, 1] }); // a wheel pommel
  }
  // The watch's lantern: iron, four panes of horn, its handle at the origin.
  function drawLantern(b) {
    b.beam("lampIron", V(-0.055, 0, 0), V(0.055, 0, 0), 0.012);
    [-1, 1].forEach(function (s) { b.beam("lampIron", V(s * 0.055, 0.004, 0), V(s * 0.05, -0.115, 0), 0.009); });
    b.lathe("lampIron", [[0.012, -0.07], [0.05, -0.088], [0.05, -0.1], [0.108, -0.134]].reverse(), 4, { bottom: true, twist: Math.PI / 4 });
    b.box("lampGlass", 0.114, 0.13, 0.114, 0, -0.262, 0, { open: "top bottom" });
    [-1, 1].forEach(function (x) { [-1, 1].forEach(function (z) { b.box("lampIron", 0.016, 0.134, 0.016, x * 0.057, -0.264, z * 0.057, { open: "top bottom" }); }); });
    b.box("lampIron", 0.146, 0.028, 0.146, 0, -0.29, 0);
  }

  // ---- Painting ------------------------------------------------------------
  // Quilting: cloth stitched down in channels over tow, plump between
  // the stitches; burst here and there, the tow coming out.
  function quilt(f, w, h, cols, seed, o) {
    o = o || {};
    const burst = noise(w, h, 9, 7, seed), dirt = noise(w, h, 5, 4, seed + 1);
    return function (x, y) {
      const v = f(x, y, 0.4), t = (x * cols / w) % 1, d = Math.min(t, 1 - t) * w / cols;
      if (d < 0.55) v[1] -= y % 3 === 0 ? 0.1 : 0.24;
      else v[1] += Math.sin(t * Math.PI) * 0.16 - 0.08 + (t < 0.45 ? 0.04 : 0);
      if (o.cross && y % o.cross === 0) v[1] -= 0.1;
      v[1] -= Math.max(0, dirt(x, y) - 0.5) * 0.4;
      if (o.burst && burst(x, y) > 1 - o.burst && d > 0.6) return ["pale", 0.2 + hash(x, y, seed) * 0.34];
      return v;
    };
  }
  const angle = function (x, w) { return fromFront(x, w, TURN, SIDES); };
  const heights = function (rings) { const f = yAlong(rings); return function (row, h) { return f(row, h) - HIP; }; };

  // Rings of 8 (as the head's corners go) or any number, for hats.
  const hat = function (n, y, w, h, z, f) {
    const out = [];
    for (let j = 0; j < n; j++) { const a = j / n * TAU, p = [Math.cos(a) * w, y, z + Math.sin(a) * h]; out.push((f && f(a, p)) || p); }
    return out;
  };

  // ---- The town's dress ------------------------------------------------------
  // The tower: u -1..1 across, v 0..1 down; true where it is.
  const towerAt = function (u, v) {
    const a = Math.abs(u);
    if (v < 0 || v > 1) return false;
    if (v < 0.13) return a < 0.92 && (a < 0.22 || a > 0.58);  // its battlements
    if (v < 0.27) return a < 0.92;
    if (v > 0.68 && a < 0.24) return false;                   // the gate
    return a < 0.66 && !(v > 0.38 && v < 0.54 && a < 0.12);   // a window
  };
  // How the sword hangs: the way its hilt points.
  const HANG = V(-0.12, 0.83, 0.54).normalize();
  // The same coat on all: P.wear says what each has done to his (burst:
  // how much of the padding is out; dirt; patch, tear, stain: where).
  function dressed(P) {
    const W = P.wear;
    Object.assign(P, {
      length: "knee", sleeves: "long", cote: ["madder", W.red], hose: ["bark", 0.2], shoes: ["bark", 0.14],
      // (all of it inside the coif: thin, upright, right under the head, so
      // that none of it comes out of the mail when he turns)
      neck: function (r) { r.forEach(function (q) { q.w = q.h = 0.03; q.at[2] = 0.022 + (P.headOut || 0); }); r[0].at[1] -= 0.03; r[1].at[1] -= 0.02; },
      gugel: true, hood: ["steel", 0.42], capeAt: 0.45, headwear: "helm", hem: P.hem || -0.46, flare: P.flare || 0.06,
    });
    // The red cloth, with what has happened to it.
    const coat = function (w, h, seed, folds) {
      const c = Q.wool("madder", W.red, w, h, P.seed + seed, { folds: folds, foldRows: 3 }), big = noise(w, h, 5, 4, P.seed + seed + 1), spot = noise(w, h, 17, 11, P.seed + seed + 2);
      return function (x, y) {
        const v = c(x, y, 1);
        v[1] += (big(x, y) - 0.5) * 0.2 - 0.03;                          // sun and rain
        if (spot(x, y) > 1 - W.dirt * 0.4) v[1] -= 0.1;
        if (big(x, y) + spot(x, y) > 1.62 - W.dirt * 0.4) return ["bark", 0.14 + v[1] * 0.3];
        return v;
      };
    };
    const jack = function (w, h, cols, seed, burst) { return quilt(Q.wool("earth", 0.24, w, h, P.seed + seed), w, h, cols, P.seed + seed + 1, { burst: burst == null ? W.burst : burst }); };
    P.over = {
      Torso: function (w, h, f) {
        const Y = heights(Q.torsoOf(P)), c = coat(w, h, 60, 20), M = Q.mail(0.4, w, h, P.seed + 63), fray = noise(w, h, 40, 30, P.seed + 64), wide = w / 1.28;
        return function (x, row) {
          const y = Y(row, h), a = angle(x, w), side = Math.abs(a);
          if (y > 0.52) return M(x, row); // (the coif's skirt)
          const m = f(x, row);
          if (m[0] === "steel") return m;
          // the armholes: mail under the arms
          if (Math.abs(side - Math.PI / 2) < 0.3 && y > 0.33) return M(x, row);
          const v = c(x, row);
          if (y > 0.415) v[1] -= 0.1;                                    // in the shade of the mail
          v[1] = Q.seam(Q.round(side, Math.PI / 2, w), row, v[1]);
          if (y < 0.2) { v[1] -= 0.13 * Math.min(1, (0.2 - y) / 0.07); if (row % 5 === 0 && hash(x >> 3, row, 5) > 0.35) v[1] -= 0.06; }
          // The tower on his breast, sewn on.
          const u = a / TAU * w / wide / 0.082, t = (0.405 - y) / 0.2;
          if (towerAt(u, t)) {
            if (fray(x, row) > 0.93 - W.dirt * 0.16) return v;
            return ["pale", 0.2 + W.red * 0.3 + (fray(x, row) - 0.5) * 0.12 - (towerAt(u, t + 0.03) && towerAt(u + 0.1, t) && towerAt(u - 0.1, t) ? 0 : 0.12)];
          }
          return W.torso ? W.torso(x, row, a, y, w, h, v) : v;
        };
      },
      // The coat to above the knee, a hand of mail, the padded jack's edge.
      Skirt: function (w, h, f) {
        const Y = heights(Q.skirtOf(P)), c = coat(w, h, 66, 16), M = Q.mail(0.4, w, h, P.seed + 69), q = jack(w, h, 26, 70), rip = noise(w, h, 30, 2, P.seed + 72), end = P.hem;
        return function (x, row) {
          const y = Y(row, h), a = angle(x, w), m = f(x, row);
          if (y > 0.03 || (a > 0.05 && a < 0.2 && y > -0.12)) return m;  // the belt, its end
          if (m[0] === "mud") return m;
          const edge = end + 0.135 + (rip(x, row) - 0.3) * W.rags;
          if (y > edge) {
            const v = c(x, row);
            const slit = Q.round(a, 0, w); // split up the front, to walk in
            if (y < -0.1 && slit < 1) { v[1] -= 0.2; return v; }
            if (y < edge + 0.012) v[1] -= 0.14;
            if (y > -0.05) v[1] -= 0.08;
            return W.skirt ? W.skirt(x, row, a, y, w, h, v) : v;
          }
          const dag = end + 0.066 + Math.abs(((x * 20 / w) % 1) - 0.5) * 0.04;
          if (y > dag) { const v = M(x, row); if (y > edge - 0.016) v[1] -= 0.18; return v; }
          const v = q(x, row);
          if (y > dag - 0.012) v[1] -= 0.16;
          return v;
        };
      },
      Upper: function (w, h) { return Q.mail(0.4, w, h, P.seed + 74); },
      Fore: function (w, h) { // the jack's sleeve, a leather bracer laced over it
        const Y = heights(Q.armOf(P).fore), q = jack(w, h, 8, 76), L = Q.leather("wood", 0.17, w, h, P.seed + 78), M = Q.mail(0.36, w, h, P.seed + 79);
        return function (x, row) {
          const y = Y(row, h);
          if (y > 0.165) return M(x, row);
          if (y < 0.09) {
            const v = L(x, row);
            if (y > 0.082 || y < -0.04) v[1] -= 0.1;
            return Q.round(x / w * TAU, 0, w) < 3 && row % 6 < 2 ? ["straw", 0.2] : v;
          }
          const v = q(x, row);
          if (y > 0.15 || y < 0.102) v[1] -= 0.14;
          return v;
        };
      },
      Head: function (w, h, f) {
        const Y = heights(Q.headOf(P)), k = P.headK, n = noise(w, h, 26, 18, P.seed + 81);
        return function (x, row) {
          const y = Q.faceY((Y(row, h) + HIP) / k), a = fromFront(x, w), side = Math.abs(a), c = f(x, row);
          // Brows drawn down together (not on everyone: P.calm), the eyes in the hat's shade.
          if (!P.calm && side > 0.13 && side < 0.66 && y > 0.151 + side * 0.022 && y < 0.166 + side * 0.012) return [P.hair[0], Math.max(0.05, P.hair[1] - 0.14)];
          if (c[0] === "weathered" && y > 0.125 && side < 1) c[1] -= Math.min(0.2, (y - 0.12) * 4);
          return P.look ? P.look(a, side, y, c, n(x, row), x, row) : c;
        };
      },
    };
    P.on = {
      // The iron hat, the same on every head, though not beaten in the
      // same place: a riveted band, a ridge over it, a wide brim.
      head: function (b) {
        const G = Q.gauge(P), k = P.headK, y0 = G.Y(W.hat || 0.208), z0 = G.zc - 0.002, n = 10, D = 1.13;
        const at = function (r, y, dent) {
          return hat(n, y0 + y * k, r * k, r * k * D, z0, dent && function (a, p) { const d = Math.max(0, Math.cos(a - W.dent)); p[1] -= 0.022 * d * d + 0.006 * Math.max(0, Math.sin(a)); return p; });
        };
        b.at(0, y0, z0, { z: W.tilt || 0, x: W.pitch || 0 }, function () { b.at(0, -y0, -z0, 0, function () {
          Q.sheet(b, "pzgHat", [at(0.03, 0.138), at(0.082, 0.124), at(0.118, 0.084), at(0.129, 0.034), at(0.135, 0.022), at(0.218, -0.03, 1), at(0.221, -0.04, 1), at(0.13, 0.008), at(0.11, 0.002), at(0.08, 0.02)], { two: true });
          b.loft("pzgIron", [[-0.127, 0.03], [-0.115, 0.085], [-0.08, 0.126], [0, 0.141], [0.08, 0.126], [0.115, 0.085], [0.127, 0.03]].map(function (q) {
            return R(0, y0 + q[1] * k, z0 + q[0] * k * D, 0.013, 0.007);
          }), 4, { start: true, end: true, turn: 0.5 });
        }); });
        if (P.hair3d) P.hair3d(b, G);
      },
      torso: function (b) {
        // Mail bunched round the neck, filling the collar: when the head
        // turns, the coif's loose nape swings away from it.
        const zh = 0.022 + (P.headOut || 0), ring = function (y, r, back) {
          const out = [];
          for (let j = 0; j < 8; j++) {
            const a = j / 8 * TAU, s = Math.sin(a);
            out.push([Math.cos(a) * r, HIP + y, zh - 0.008 + s * (s < -0.1 ? back : r)]);
          }
          return out;
        };
        Q.sheet(b, P.id + "Upper", [ring(0.622, 0.03, 0.03), ring(0.619, 0.054, 0.066), ring(0.599, 0.094, 0.12), ring(0.56, 0.085, 0.11)], { two: true });
      },
      hips: function (b, S) {
        if (P.keys3d) P.keys3d(b, S);
      },
    };
  }
  // The sword at the hip, the scabbard's mouth at p (P.sword), and its two
  // straps, up to the belt.
  function hangSword(b, p) {
    const q = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), HANG), "YXZ");
    b.at(p[0], p[1], p[2], { x: q.x, y: q.y, z: q.z }, function () { drawSword(b); });
    [[-0.03, 0.1], [-0.17, -0.03]].forEach(function (e) {
      const a = V(p[0], p[1], p[2]).addScaledVector(HANG, e[0]), x = p[0] * 0.93;
      b.beam("pzgHide", a, V(x, HIP + 0.075, p[2] - 0.05 + e[1]), 0.013);
    });
  }
  // The town's shield, slung on the back.
  function drawShield(b, P) {
    const W = 0.186, T = 0.47, F = -0.1, back = Q.onTorso(P, 0, 0.44, -1), zb = back - 0.05, n = 6, rows = [[T, 1], [T - 0.2, 1], [T - 0.36, 0.78], [T - 0.48, 0.42], [F, 0.03]];
    b.at(0, HIP, 0, { z: -0.14 }, function () {
      const pt = function (r, i, inner) { const u = (i / n - 0.5) * 2; return V(-u * W * r[1], r[0], zb + (inner ? 0.013 : 0) + 0.052 * u * u * r[1] - (T - r[0]) * 0.07); };
      for (let k = 0; k + 1 < rows.length; k++) for (let i = 0; i < n; i++) {
        const uv = function (r, i) { return [0.5 + (i / n - 0.5) * r[1], 1 - (T - r[0]) / (T - F)]; }, a = rows[k], d = rows[k + 1];
        b.quad("pzgShield", pt(d, i), pt(d, i + 1), pt(a, i + 1), pt(a, i), { uv: [uv(d, i), uv(d, i + 1), uv(a, i + 1), uv(a, i)] });
        b.quad("pzgHaft", pt(a, i, 1), pt(a, i + 1, 1), pt(d, i + 1, 1), pt(d, i, 1));
      }
      for (let k = 0; k + 1 < rows.length; k++) [0, n].forEach(function (i) {
        const p = [pt(rows[k], i), pt(rows[k + 1], i), pt(rows[k + 1], i, 1), pt(rows[k], i, 1)];
        if (!i) p.reverse();
        b.quad("pzgHide", p[0], p[1], p[2], p[3]);
      });
      for (let i = 0; i < n; i++) {
        b.quad("pzgHide", pt(rows[0], i), pt(rows[0], i + 1), pt(rows[0], i + 1, 1), pt(rows[0], i, 1));
        b.quad("pzgHide", pt(rows[4], i, 1), pt(rows[4], i + 1, 1), pt(rows[4], i + 1), pt(rows[4], i));
      }
    });
  }

  // ---- The men ----------------------------------------------------------------
  // hold (with a spear): `grip` where the hand is (rig space; standing it
  // stays put in the world, walking it goes with the body), `up` how far
  // along the shaft that is from the butt, `lean` how far the shaft tips
  // forward and `out` to his right (radians). sword (with one): where the
  // scabbard's mouth is. lamp: the left fist, the lantern low, and held up.
  const GUARDS = [];
  // A tail of beard or moustache: rings at [x, y on the face, ahead of it, w, h].
  const tail = function (b, P, G, pts) {
    b.loft(P.id + "Beard", pts.map(function (q) { return R(q[0], G.Y(q[1]), G.at(2, G.Y(Math.max(q[1], 0.05)), q[2])[2], q[3], q[4]); }), 5, { fit: true, start: true, end: true, side: [1, 0, 0] });
  };
  // The same on the face wherever x falls, between its front and the corner
  // beside it: a lock of beard, or of hair (tex: "Hair").
  const lock = function (b, P, G, pts, tex) {
    b.loft(P.id + (tex || "Beard"), pts.map(function (q) {
      const y = Math.max(q[1], 0.05), f = G.at(2, G.Y(y), 0)[2], c = G.at(1, G.Y(y), 0);
      return R(q[0], G.Y(q[1]), lerp(f, c[2], Math.min(1.2, Math.abs(q[0]) / c[0])) + q[2], q[3], q[4]);
    }), 5, { fit: true, start: true, end: true, side: [1, 0, 0] });
  };

  GUARDS.push({
    name: "Ortolf", what: "the sergeant: a barrel with no neck, a great moustache, the gate's keys",
    size: 1.02, girth: 1.24, armThick: 1.04, armOut: 1.02, legThick: 1.1, hem: -0.46, flare: 0.05,
    headK: 1.12, headUp: -0.045, headOut: 0.03, skin: 0.43, hair: ["stone", 0.42], beard: ["stone", 0.5, false], old: true, jaw: 1.22, nose: 0.62, noseBent: 0.003,
    wear: {
      red: 0.32, burst: 0, dirt: 0.25, rags: 0.0, dent: 2.3,
      torso: function (x, row, a, y, w, h, v) { // last night's wine, down the belly
        const d = Math.hypot((a + 0.42) * 5, (y - 0.2) * 16) + (hash(x >> 2, row >> 2, 3) - 0.5) * 0.4;
        if (d < 1) v[1] -= 0.13;
        return v;
      },
    },
    sword: [0.262, HIP + 0.02, 0.1],
    hold: {
      stand: { grip: [-0.42, HIP + 0.33, 0.27], up: 1.21, lean: 0.03, out: 0.03, turn: 0 },
      walk: { grip: [-0.37, HIP + 0.12, 0.2], up: 0.84, lean: -0.12, out: 0.05, turn: 0 },
    },
    lamp: { low: [0.36, HIP + 0.22, 0.28], high: [0.33, HIP + 0.58, 0.36] },
    face: function (r) { // jowls wider than his brow
      r[4].w += 0.012; r[4].d += 0.004; r[6].w += 0.012; r[6].front += 0.002; r[7].w += 0.02; r[7].front += 0.012; r[7].d += 0.012; r[7].back -= 0.02;
      r[2].front += 0.004; r[2].d += 0.003;
    },
    torso: function (r) { // the shoulders fall away, the belly comes first and hangs over the belt
      r[1].w *= 1.14; r[1].h *= 1.12; r[1].at[1] += 0.006;
      r[2].w *= 0.99; r[3].h *= 1.02;
      r[4].h *= 1.1; r[4].at[2] += 0.028; r[4].w *= 1.03; r[4].at[1] -= 0.02;
      r[5].h *= 1.12; r[5].at[2] += 0.034; r[5].w *= 1.04; r[5].at[1] -= 0.012;
      return r;
    },
    look: function (a, side, y, c) { // a drinker's nose and cheeks
      if (c[0] !== "weathered") return c;
      if (y > 0.09 && y < 0.142 && side < 0.2 - Math.max(0, y - 0.112) * 5) return ["rust", c[1] * 0.62];
      if (Math.hypot(side / 0.62, (y - 0.106) / 0.02) < 1) return ["ruddy", c[1] * 0.96];
      return c;
    },
    hair3d: function (b, G) { // the moustache: two falls of it, past the chin
      const P = this;
      [1, -1].forEach(function (s) { tail(b, P, G, [[s * -0.006, 0.089, -0.012, 0.012, 0.012], [s * 0.022, 0.086, 0, 0.018, 0.016], [s * 0.048, 0.066, -0.004, 0.02, 0.018], [s * 0.055, 0.03, -0.004, 0.017, 0.015], [s * 0.05, -0.012, 0.004, 0.004, 0.004]]); });
    },
    // The gate's keys, on a ring as big as a hand.
    keys3d: function (b, S) {
      const x = -0.17, z = Q.onSkirt(S, x, 0.03);
      b.at(x, HIP + 0.05, z + 0.012, { y: Q.skirtFacing(S, x, 0), x: -0.12 }, function () { b.tinted(1.5, function () {
        for (let i = 0; i < 7; i++) {
          const a0 = i / 7 * TAU, a1 = (i + 1) / 7 * TAU;
          b.beam("pzgIron", V(Math.sin(a0) * 0.042, -0.042 + Math.cos(a0) * 0.042, 0.004), V(Math.sin(a1) * 0.042, -0.042 + Math.cos(a1) * 0.042, 0.004), 0.008);
        }
        [[-0.022, 0.2, 0.17], [0.004, -0.03, 0.2], [0.026, -0.24, 0.15]].forEach(function (e, i) {
          b.at(e[0], -0.082, 0.008 + i * 0.004, { z: e[1] }, function () {
            b.box("pzgIron", 0.011, e[2], 0.009, 0, -e[2], 0);
            b.box("pzgIron", 0.036, 0.034, 0.007, 0.016, -e[2], 0);
            b.box("pzgIron", 0.026, 0.02, 0.008, 0, -0.012, 0);
          });
        });
      }); });
    },
    // He goes from foot to foot like a loaded boat.
    gait: function (P, s, W) {
      const g = W.walk + W.running, sw = Math.sin(TAU * (s.phase - 0.1));
      P.torso.rotation.x += -0.05 * (1 - g) - 0.03 * g;
      P.torso.rotation.z += 0.055 * sw * g; P.head.rotation.z -= 0.04 * sw * g;
      P.torso.position.x += 0.014 * sw * g;
      P.head.rotation.x += 0.05;
    },
  });

  GUARDS.push({
    name: "Veit", what: "far too tall, thin, stooping, long-faced",
    size: 1.11, girth: 0.86, armThick: 0.84, armOut: 1.1, legThick: 0.8, hem: -0.42, flare: 0.085,
    headK: 0.98, headUp: 0.006, headOut: 0.046, skin: 0.36, hair: ["bark", 0.12], stubble: true, jaw: 0.97, nose: 0.85, noseHook: 0.006, noseBridge: 0.003,
    wear: {
      red: 0.27, burst: 0.2, dirt: 0.5, rags: 0.09, dent: 0.6, tilt: 0.05, hat: 0.192,
      skirt: function (x, row, a, y, w, h, v) { // a patch of somebody's cloak
        const dx = (a + 0.75) * w / TAU, dy = (y + 0.16) * 260;
        if (Math.abs(dx) < 9 && Math.abs(dy) < 13) return Math.abs(dx) > 7 || Math.abs(dy) > 11 ? ((x + row) % 3 ? ["bark", 0.08] : ["pale", 0.2]) : ["earth", 0.17 + (hash(x, row, 3) - 0.5) * 0.06];
        return v;
      },
    },
    hold: {
      stand: { grip: [-0.33, HIP + 0.36, 0.25], up: 1.26, lean: 0.05, out: -0.02, turn: 0 },
      walk: { grip: [-0.3, HIP + 0.1, 0.13], up: 0.8, lean: -0.1, out: 0.03, turn: 0 },
    },
    sword: [0.205, HIP + 0.03, 0.09],
    lamp: { low: [0.27, HIP + 0.24, 0.3], high: [0.24, HIP + 0.62, 0.38] },
    face: function (r) { // long and narrow
      r[2].w *= 0.97; r[3].w *= 0.96; r[4].w *= 0.94;
      r[6].w *= 0.93; r[6].front += 0.003; r[6].y -= 0.008; r[7].y -= 0.008; r[7].w *= 0.93;
    },
    torso: function (r) { // no chest, narrow sloping shoulders, the coat hanging off him
      r[1].w *= 0.9; r[2].w *= 0.94; r[2].at[1] -= 0.006; r[3].h *= 0.98; r[3].w *= 0.96;
      r[4].w *= 1.0; r[5].w *= 1.04; r[5].h *= 1.04; r[6].w *= 1.03; r[6].h *= 1.03;
      return r;
    },
    look: function (a, side, y, c) { if (c[0] === "weathered" && y < 0.1 && y > 0.055 && side > 0.42 && side < 0.95) c[1] -= 0.07; return c; }, // thin cheeks
    // Stooped, the head poked forward at each step like a bird's.
    gait: function (P, s, W) {
      const g = W.walk + W.running, peck = Math.cos(2 * TAU * (s.phase - 0.2));
      P.torso.rotation.x += 0.1; P.head.rotation.x += -0.05 + 0.05 * peck * W.walk;
      P.head.rotation.z += 0.05;
      P.torso.position.z += 0.008 * peck * g;
    },
  });

  GUARDS.push({
    name: "Rupp", what: "short and as wide as a door, black-bearded, his nose broken",
    size: 0.93, girth: 1.16, armThick: 1.14, armOut: 1.12, legThick: 1.18, hem: -0.42, flare: 0.055,
    headK: 1.08, headUp: -0.03, headOut: 0.045, skin: 0.4, hair: ["soot", 0.4], beard: ["soot", 0.55, false], jaw: 1.16, nose: 0.3, noseBent: 0.008, brow: 0.008,
    wear: {
      red: 0.31, burst: 0.08, dirt: 0.7, rags: 0.05, dent: 4.2, tilt: -0.03,
      torso: function (x, row, a, y, w, h, v) { // slashed once, and sewn up with twine
        const px = (a - 0.52) * w / TAU, d = px + (y - 0.27) * 70;
        if (y > 0.16 && y < 0.36) { if (Math.abs(d) < 0.8) return ["soot", 0.3]; if (Math.abs(d) < 3 && row % 5 === 0) return ["straw", 0.3]; if (Math.abs(d) < 2) v[1] -= 0.08; }
        return v;
      },
    },
    hold: {
      stand: { grip: [-0.41, HIP + 0.27, 0.24], up: 1.14, lean: 0.02, out: 0.05, turn: 0 },
      walk: { grip: [-0.27, HIP + 0.24, 0.27], up: 0.78, lean: -0.8, out: 0.1, turn: 0 },
    },
    sword: [0.248, HIP + 0.03, 0.1],
    lamp: { low: [0.38, HIP + 0.18, 0.26], high: [0.34, HIP + 0.56, 0.36] },
    torso: function (r) { // all shoulders
      r[1].w *= 1.24; r[1].h *= 1.18; r[1].at[1] += 0.004; r[1].at[2] -= 0.01;
      r[2].w *= 1.18; r[2].h *= 1.12; r[2].at[2] -= 0.008; r[3].w *= 1.12; r[3].h *= 1.05;
      r[4].w *= 0.98; r[5].w *= 0.94; r[6].w *= 0.94;
      return r;
    },
    // Low and forward, his shoulders going.
    gait: function (P, s, W) {
      const g = W.walk + W.running, sw = Math.cos(TAU * s.phase);
      P.torso.rotation.x += 0.09 + 0.05 * g; P.head.rotation.x -= 0.07 + 0.03 * g;
      P.torso.rotation.y += 0.07 * sw * g; P.head.rotation.y -= 0.07 * sw * g;
      P.armL.rotation.x -= 0.1; P.armL.rotation.z += 0.08;
    },
  });

  GUARDS.push({
    name: "Lutz", what: "the old one: hollow, grey-bearded, lame",
    size: 0.98, girth: 0.97, armThick: 0.96, armOut: 1.03, legThick: 0.94, hem: -0.46, flare: 0.065,
    headK: 1.0, headUp: -0.005, headOut: 0.036, skin: 0.36, hair: ["stone", 0.62], beard: ["stone", 0.56, true], old: true, jaw: 0.96, nose: 0.75, noseHook: 0.006,
    wear: {
      red: 0.22, burst: 0.05, dirt: 0.3, rags: 0.03, dent: 1.2, tilt: 0.02,
      skirt: function (x, row, a, y, w, h, v) { // mended, and mended again
        const m = function (at, y0, l) { const dx = (a - at) * w / TAU, dy = (y - y0) * 260; return Math.abs(dx) < l && Math.abs(dy) < l * 1.2 && (Math.abs(dx) > l - 1.4 || Math.abs(dy) > l * 1.2 - 1.6); };
        if (m(0.8, -0.13, 8) || m(-1.7, -0.2, 10)) return (x + row) % 3 ? ["madder", 0.08] : ["straw", 0.24];
        return v;
      },
    },
    sword: [0.225, HIP + 0.03, 0.1],
    hold: {
      stand: { grip: [-0.34, HIP + 0.34, 0.26], up: 1.22, lean: 0.06, out: 0.0, turn: 0 },
      walk: { grip: [-0.31, HIP + 0.1, 0.17], up: 0.82, lean: -0.14, out: 0.03, turn: 0 },
    },
    lamp: { low: [0.29, HIP + 0.24, 0.29], high: [0.26, HIP + 0.66, 0.35] },
    face: function (r) { r[3].d -= 0.004; r[5].d -= 0.007; r[4].w *= 0.95; r[6].w *= 0.92; },
    torso: function (r) { r[1].w *= 0.98; r[3].h *= 0.97; r[4].h *= 0.96; return r; },
    look: function (a, side, y, c) { if (c[0] === "weathered" && y < 0.105 && y > 0.06 && side > 0.42 && side < 0.95) c[1] -= 0.04; return c; },
    // A drooping moustache running into a long, uneven beard, all of it in
    // locks that grow out of the face and the jaw, each to its own point.
    locks: true,
    hair3d: function (b, G) {
      const P = this;
      // where it grows, how broad, its end (x, y)
      [[0.046, 0.017, 0.036, -0.006], [-0.047, 0.017, -0.034, -0.018], [0.026, 0.022, 0.024, -0.046], [-0.026, 0.021, -0.014, -0.036], [0, 0.025, 0.004, -0.066]].forEach(function (l, i) {
        const x = l[0], w = l[1], e = l[2], y = l[3], out = 0.002 * (i % 3);
        lock(b, P, G, [[x * 0.9, 0.077, -0.012, w * 0.7, 0.008], [x, 0.06, 0.002 + out, w, 0.012], [lerp(x, e, 0.2), 0.032, 0.007 + out, w, 0.015], [lerp(x, e, 0.55), lerp(0.032, y, 0.55), 0.01 + out, w * 0.72, 0.012], [e, y, 0.007 + out, 0.003, 0.003]]);
      });
      [1, -1].forEach(function (s) {
        lock(b, P, G, [[s * 0.002, 0.09, -0.01, 0.009, 0.008], [s * 0.02, 0.087, 0.002, 0.014, 0.012], [s * 0.042, 0.07, 0.007, 0.014, 0.013], [s * 0.05, 0.044, 0.009, 0.011, 0.01], [s * 0.046, s > 0 ? 0.008 : 0.016, 0.01, 0.003, 0.003]]);
      });
    },
    // Lame in the right leg: he drops onto it at every step.
    gait: function (P, s, W) {
      const g = W.walk + 0.6 * W.running, onBad = A.hump(clamp(A.wrap(s.phase - 0.5) / 0.55, 0, 1));
      P.torso.rotation.x += 0.05 + 0.05 * onBad * g; P.head.rotation.x -= 0.02 + 0.03 * onBad * g;
      P.torso.rotation.z += 0.04 * (1 - g) - (0.09 * onBad - 0.03) * g; P.head.rotation.z += 0.06 * onBad * g - 0.045 * (1 - g);
      P.torso.position.y -= 0.018 * onBad * g;
    },
  });

  GUARDS.push({
    name: "Matthes", what: "the youngest: a thin, freckled lad in a coat cut for somebody bigger",
    size: 0.97, girth: 0.86, armThick: 0.84, armOut: 1.03, legThick: 0.84, hem: -0.49, flare: 0.085,
    headK: 0.99, headUp: 0.004, headOut: 0.03, skin: 0.46, hair: ["straw", 0.24], hairLine: 0.186, fringe: true, freckles: true, calm: true, jaw: 0.9, nose: 0.4, brow: -0.003,
    wear: { red: 0.38, burst: 0, dirt: 0.12, rags: 0, dent: 0.9, pitch: -0.1, hat: 0.214 },
    hold: {
      stand: { grip: [-0.31, HIP + 0.37, 0.24], up: 1.25, lean: 0.02, out: -0.01, turn: 0 },
      walk: { grip: [-0.29, HIP + 0.12, 0.16], up: 0.84, lean: -0.1, out: 0.02, turn: 0 },
    },
    sword: [0.208, HIP + 0.03, 0.09],
    lamp: { low: [0.27, HIP + 0.25, 0.29], high: [0.24, HIP + 0.64, 0.36] },
    face: function (r) { r[4].w *= 0.98; r[6].front -= 0.003; }, // a smooth face, a small chin
    torso: function (r) { // no shoulders to speak of; the coat stands off him below
      r[1].w *= 0.94; r[2].w *= 0.95; r[4].w *= 1.03; r[5].w *= 1.08; r[5].h *= 1.06; r[6].w *= 1.04;
      return r;
    },
    hair3d: function (b, G) { // his hair, come out from under the coif
      const P = this;
      [[-0.046, 0.022, 0.168], [-0.018, 0.021, 0.174], [0.012, 0.024, 0.163], [0.042, 0.02, 0.176]].forEach(function (l) {
        lock(b, P, G, [[l[0] * 0.9, 0.205, -0.004, l[1] * 0.8, 0.007], [l[0], 0.192, 0.004, l[1], 0.008], [l[0] + 0.006, lerp(0.192, l[2], 0.6), 0.005, l[1] * 0.7, 0.006], [l[0] + 0.012, l[2], 0.003, 0.003, 0.003]], "Hair");
      });
    },
    look: function (a, side, y, c, n, x, row) { // freckles over the nose and cheeks
      if (c[0] === "weathered" && side < 0.8 && y > 0.1 && y < 0.136 && hash(x, row, 17) < 0.13) c[1] -= 0.11;
      return c;
    },
    // Very straight, and a spring in his step.
    gait: function (P, s, W) {
      const g = W.walk + W.running, up = Math.cos(2 * TAU * (s.phase - 0.32));
      P.torso.rotation.x -= 0.035 * (1 - W.running); P.head.rotation.x += 0.02;
      P.torso.position.y += 0.007 * up * g; P.head.rotation.x -= 0.025 * up * g;
    },
  });

  GUARDS.push({
    name: "Burkhart", what: "a giant, slow and mild, with a great forked red-brown beard",
    size: 1.1, girth: 1.12, armThick: 1.18, armOut: 1.1, legThick: 1.12, hem: -0.44, flare: 0.055,
    headK: 1.02, headUp: -0.012, headOut: 0.036, skin: 0.42, hair: ["bay", 0.42], beard: ["bay", 0.6, true], locks: true, jaw: 1.08, nose: 0.5, brow: 0.004,
    wear: { red: 0.3, burst: 0.06, dirt: 0.35, rags: 0.03, dent: 3.4 },
    hold: {
      stand: { grip: [-0.41, HIP + 0.3, 0.25], up: 1.18, lean: 0.03, out: 0.03, turn: 0 },
      walk: { grip: [-0.37, HIP + 0.1, 0.17], up: 0.8, lean: -0.12, out: 0.05, turn: 0 },
    },
    sword: [0.242, HIP + 0.03, 0.1],
    lamp: { low: [0.37, HIP + 0.19, 0.27], high: [0.33, HIP + 0.57, 0.36] },
    face: function (r) { r[4].w += 0.004; r[6].w += 0.004; },
    torso: function (r) { // a back like an ox
      r[1].w *= 1.14; r[1].h *= 1.12; r[2].w *= 1.12; r[2].h *= 1.08; r[3].w *= 1.06; r[3].h *= 1.04; r[5].w *= 0.98;
      return r;
    },
    hair3d: function (b, G) {
      const P = this;
      // the two halves of it, the short hair at the jaw, the moustache over it
      [1, -1].forEach(function (s) {
        lock(b, P, G, [[s * 0.047, 0.078, -0.012, 0.012, 0.008], [s * 0.052, 0.058, 0.002, 0.017, 0.012], [s * 0.05, 0.03, 0.007, 0.016, 0.014], [s * 0.043, -0.012, 0.007, 0.003, 0.003]]);
        lock(b, P, G, [[s * 0.017, 0.078, -0.012, 0.018, 0.008], [s * 0.021, 0.058, 0.004, 0.026, 0.014], [s * 0.024, 0.026, 0.01, 0.028, 0.018], [s * 0.029, -0.018, 0.013, 0.021, 0.015], [s * 0.036, s > 0 ? -0.066 : -0.056, 0.01, 0.003, 0.003]]);
        lock(b, P, G, [[s * 0.002, 0.091, -0.01, 0.01, 0.009], [s * 0.022, 0.088, 0.003, 0.017, 0.014], [s * 0.046, 0.072, 0.007, 0.015, 0.014], [s * 0.058, 0.052, 0.006, 0.003, 0.003]]);
      });
    },
    // He sets each foot down as if the ground might not hold.
    gait: function (P, s, W) {
      const g = W.walk + W.running, sw = Math.sin(TAU * (s.phase - 0.1));
      P.torso.rotation.x += 0.02 + 0.02 * g; P.torso.rotation.z += 0.032 * sw * g; P.head.rotation.z -= 0.024 * sw * g;
      P.head.rotation.x += 0.03; P.armL.rotation.z += 0.05;
    },
  });

  GUARDS.push({
    name: "Konrad", what: "an old soldier: lean and straight, a hawk's nose, a trimmed beard, the best-kept coat of them all",
    size: 1.04, girth: 0.95, armThick: 0.98, armOut: 1.03, legThick: 0.95, hem: -0.45, flare: 0.06,
    headK: 1.0, headUp: 0.004, headOut: 0.026, skin: 0.38, hair: ["bark", 0.2], beard: ["bark", 0.42, true], locks: true, old: true, jaw: 0.95, nose: 0.95, noseHook: 0.007, noseBridge: 0.003,
    wear: { red: 0.35, burst: 0, dirt: 0.06, rags: 0, dent: 5.2 },
    hold: {
      stand: { grip: [-0.34, HIP + 0.36, 0.24], up: 1.24, lean: 0, out: 0, turn: 0 },
      walk: { grip: [-0.31, HIP + 0.12, 0.17], up: 0.84, lean: -0.06, out: 0.02, turn: 0 },
    },
    sword: [0.222, HIP + 0.03, 0.1],
    lamp: { low: [0.29, HIP + 0.25, 0.29], high: [0.26, HIP + 0.64, 0.35] },
    face: function (r) { r[4].w *= 0.96; r[6].w *= 0.96; r[6].front += 0.003; },
    torso: function (r) { // chest out, belly in
      r[1].w *= 1.03; r[2].w *= 1.05; r[2].h *= 1.05; r[2].at[2] += 0.006; r[4].w *= 0.97; r[5].w *= 0.96; r[5].h *= 0.95;
      return r;
    },
    hair3d: function (b, G) { // kept short, along the whole jaw; the moustache narrow, out past the mouth
      const P = this;
      [[0.046, 0.015, 0.04, 0.03], [-0.046, 0.015, -0.04, 0.028], [0.025, 0.02, 0.019, 0.012], [-0.025, 0.02, -0.018, 0.016], [0, 0.021, 0.001, 0.004]].forEach(function (l) {
        lock(b, P, G, [[l[0], 0.074, -0.012, l[1] * 0.8, 0.007], [l[0] * 1.03, 0.06, 0.001, l[1], 0.01], [lerp(l[0], l[2], 0.6), lerp(0.06, l[3], 0.55), 0.005, l[1] * 0.85, 0.011], [l[2], l[3], 0.005, 0.006, 0.005]]);
      });
      [1, -1].forEach(function (s) {
        lock(b, P, G, [[s * 0.002, 0.091, -0.01, 0.008, 0.007], [s * 0.021, 0.088, 0.002, 0.012, 0.011], [s * 0.043, 0.078, 0.005, 0.01, 0.01], [s * 0.057, 0.066, 0.005, 0.003, 0.003]]);
      });
    },
    // As he was taught: head up, no hurry, nothing wasted.
    gait: function (P, s, W) {
      const g = W.walk + W.running, sw = Math.cos(TAU * s.phase);
      P.torso.rotation.x -= 0.045 * (1 - W.running); P.head.rotation.x += 0.02;
      P.torso.rotation.y -= 0.03 * sw * g; P.head.rotation.y += 0.03 * sw * g;
    },
  });

  GUARDS.push({
    name: "Heinz", what: "pear-shaped, heavy-lidded, ill-shaven, never quite awake",
    size: 0.95, girth: 1.06, armThick: 1.0, armOut: 1.04, legThick: 1.06, hem: -0.46, flare: 0.05,
    headK: 1.09, headUp: -0.03, headOut: 0.04, skin: 0.44, hair: ["bark", 0.22], stubble: true, calm: true, jaw: 1.16, nose: 0.9, brow: 0.003,
    wear: {
      red: 0.27, burst: 0.04, dirt: 0.45, rags: 0.03, dent: 1.8, tilt: 0.02, pitch: -0.09, hat: 0.216,
      torso: function (x, row, a, y, w, h, v) { // his dinner, wiped off on it
        if (Math.hypot((a - 0.5) * 4, (y - 0.17) * 15) + (hash(x >> 2, row >> 2, 3) - 0.5) * 0.4 < 1) v[1] -= 0.09;
        return v;
      },
    },
    hold: {
      stand: { grip: [-0.38, HIP + 0.32, 0.26], up: 1.2, lean: 0.06, out: 0.02, turn: 0 },
      walk: { grip: [-0.34, HIP + 0.13, 0.22], up: 0.85, lean: -0.16, out: 0.05, turn: 0 },
    },
    sword: [0.24, HIP + 0.02, 0.1],
    lamp: { low: [0.34, HIP + 0.2, 0.29], high: [0.31, HIP + 0.56, 0.36] },
    face: function (r) { // soft all the way down
      r[4].w += 0.004; r[6].w += 0.01; r[7].w += 0.014; r[7].front += 0.012; r[7].d += 0.012; r[6].front -= 0.002;
    },
    torso: function (r) { // narrow above, wide below
      r[1].w *= 0.94; r[2].w *= 0.93; r[2].h *= 0.98; r[4].h *= 1.1; r[4].w *= 1.06; r[4].at[2] += 0.014; r[4].at[1] -= 0.02;
      r[5].w *= 1.09; r[5].h *= 1.14; r[5].at[2] += 0.02; r[5].at[1] -= 0.012;
      return r;
    },
    look: function (a, side, y, c, n, x, row) { // his lids half down, bags under them; four days' beard
      if (side > 0.3 && side < 0.6 && y > 0.149 && y < 0.156) return y < 0.151 ? ["weathered", 0.12] : ["weathered", 0.34];
      if (c[0] !== "weathered") return c;
      if (Math.abs(y - (0.13 + Math.pow((side - 0.45) * 5, 2) * 0.004)) < 0.0016 && side > 0.28 && side < 0.64) c[1] -= 0.12;
      const beard = Math.min(1, Math.max(0, (0.094 + Math.max(0, side - 0.4) * 0.02 - y) / 0.012));
      if (side < 1.3 && beard > 0 && Math.abs(y - 0.079) > 0.003) c[1] -= beard * (0.07 + (hash(x, row, 31) < 0.4 ? 0.07 : 0));
      return c;
    },
    // Sagging where he stands, and in no hurry anywhere.
    gait: function (P, s, W) {
      const g = W.walk + W.running, sw = Math.sin(TAU * (s.phase - 0.12));
      P.torso.rotation.x += 0.06; P.torso.rotation.z += 0.03 * (1 - g) + 0.03 * sw * g;
      P.head.rotation.x -= 0.05; P.head.rotation.z += 0.02 * (1 - g) + 0.03 * sw * g;
    },
  });

  // ---- Pictures of their own ------------------------------------------------------
  // The iron hats: ring by ring from the crown to inside the brim.
  const ironFit = function (name, seed, base, rings, more) {
    K.tex(name, 128, 96, function (w, h) {
      const f = iron(w, h, seed, base);
      return function (x, row) { const k = (row + 0.5) / h * (rings - 1), c = f(x, row); return more(k, x, c, w, row) || c; };
    });
  };
  const rivets = function (x, w, many) { const t = (x * many / w) % 1; return t < 0.14 ? 1 : t < 0.26 ? -1 : 0; };
  ironFit("pzgHat", 501, 0.5, 10, function (k, x, c, w) {
    if (k > 3 && k < 3.85) { // the band the brim is riveted to
      c[1] += k < 3.15 ? 0.12 : -0.05;
      const r = rivets(x, w, 12);
      if (k > 3.3 && k < 3.65 && r) return ["steel", r > 0 ? 0.85 : 0.14];
    }
    if (k >= 3.85 && k < 4.25) c[1] -= 0.16;
    if (k > 5.7 && k < 6.3) c[1] += 0.2;       // the brim's edge, worn bright
    if (k > 6.3) c[1] -= 0.22;                 // under it
  });
  // The town's shield: its tower in dirty white on the red, the paint
  // flaking off the hide, two cuts in it.
  Game.defineTexture("pzgShield", 64, 96, { metres: [1, 1], fit: true, blend: true }, function (w, h) {
    const n = noise(w, h, 9, 13, 513), m = noise(w, h, 24, 30, 514), g = noise(w, h, 4, 4, 515);
    return function (x, y) {
      const u = (x + 0.5) / w - 0.5, v = (y + 0.5) / h, cut = Math.abs((v - 0.3) - (u + 0.1) * 0.7) < 0.008 && u > -0.05 && u < 0.3 || Math.abs((v - 0.62) + u * 1.3) < 0.007 && u > -0.22 && u < 0.05;
      if (cut) return ["straw", 0.2];
      const flake = n(x, y) * 0.6 + m(x, y) * 0.4;
      if (flake > 0.67 || v < 0.03) return ["bark", 0.24 + m(x, y) * 0.2];
      const tower = towerAt(u / 0.19, (v - 0.18) / 0.54);
      const d = (g(x, y) - 0.5) * 0.2 + (m(x, y) - 0.5) * 0.12;
      return tower ? ["pale", 0.3 + d] : ["madder", 0.3 + d];
    };
  });

  // ---- Holding on -------------------------------------------------------------------
  const inTorso = function (p) { return V(p[0] - J.torso[0], p[1] - J.torso[1], p[2] - J.torso[2]); };
  const UP = V(0, 1, 0), ONE = new THREE.Quaternion(), eul = new THREE.Euler();
  const tq = new THREE.Quaternion(), tm = V(0, 0, 0), iq = new THREE.Quaternion();
  const turned = function (h, q) { return (q || new THREE.Quaternion()).setFromEuler(eul.set(h.lean, h.turn, h.out, "XZY")); };
  const mix = function (a, b, w) { return { lean: lerp(a.lean, b.lean, w), out: lerp(a.out, b.out, w), turn: lerp(a.turn, b.turn, w), up: lerp(a.up, b.up, w) }; };

  function holdPose(rig, s, G, D, spear) {
    const P = rig.parts, W = Game.walker.weights(s), hold = spear && G.hold, w = A.ease(s.carryNow || 0);
    // The torso's place in the rig's frame, and back.
    tq.copy(P.hips.quaternion).multiply(P.torso.quaternion);
    tm.copy(P.torso.position).applyQuaternion(P.hips.quaternion).add(P.hips.position);
    iq.copy(tq).invert();
    const toTorso = function (p) { return p.clone().sub(tm).applyQuaternion(iq); };
    const swing = Math.cos(TAU * s.phase), dip = Math.cos(2 * TAU * (s.phase - 0.12));

    // ---- The spear, in the right hand
    if (hold) {
      const S = hold.stand, M = hold.walk, h = mix(S, M, w);
      // Standing, its butt on the ground beside him; the ground may be uneven.
      const foot = V(S.grip[0], S.grip[1], S.grip[2]).addScaledVector(UP.clone().applyQuaternion(turned(S)), -S.up);
      const lift = s.ground && w < 1 ? clamp(s.ground(foot.x, foot.z), -0.12, 0.12) : 0;
      const gw = inTorso(M.grip);
      gw.y += 0.01 * dip * W.walk; gw.z += 0.012 * swing * W.walk;
      const grip = toTorso(V(S.grip[0], S.grip[1] + lift, S.grip[2])).lerp(gw, w);
      // (his lean taken out of it while it stands on the ground)
      const q = ONE.clone().slerp(iq, 1 - w).multiply(turned(h)), along = UP.clone().applyQuaternion(q);
      P.weapon.position.copy(grip).addScaledVector(along, -h.up);
      P.weapon.quaternion.copy(q);
      Q.holdArm(D.body, P.armR, P.foreR, P.handR, -1, grip, V(-0.75, -1, -0.25), along, D.arm);
    }

    // ---- The left arm: hanging free, or resting on the sword, or with a lantern
    const left = [P.armL, P.foreL, P.handL];
    const towards = function (e, fist, pole, along) { // that far (0..1) into a hold
      const was = left.map(function (p) { return p.quaternion.clone(); });
      Q.holdArm(D.body, P.armL, P.foreL, P.handL, 1, fist, pole, along, D.arm);
      if (e < 1) left.forEach(function (p, i) { const to = p.quaternion.clone(); p.quaternion.copy(was[i]).slerp(to, e); });
    };
    const on = s.lampNow || 0, rest = hold ? 0 : 1 - W.running;
    if (rest > 0.01) {
      const at = V(G.sword[0], G.sword[1], G.sword[2]).addScaledVector(HANG, HILT + 0.012);
      at.x -= J.hips[0]; at.y -= J.hips[1]; at.z -= J.hips[2];
      const axis = HANG.clone().applyQuaternion(P.hips.quaternion).applyQuaternion(iq);
      towards(A.ease(rest), toTorso(at.applyQuaternion(P.hips.quaternion).add(P.hips.position)), V(1, -0.35, -0.8), axis);
    }
    const L = P.lantern;
    L.visible = on > 0.6; // (from under the coat, once the hand is clear of it)
    L.scale.setScalar(L.visible ? 1 : 1e-4); // (melted into one, js/rig.js, a part can't be hidden)
    if (on < 0.02) return;
    const r = A.ease(s.raiseNow || 0), f = inTorso(G.lamp.low).lerp(inTorso(G.lamp.high), r);
    f.y += 0.012 * dip * W.walk; f.z -= 0.02 * swing * W.walk * (1 - r);
    towards(A.ease(on), f, V(0.7, -1, -0.15), V(-1, 0, 0.12).normalize());
    // where the hand has got to
    const a = D.arm, J0 = a.joints;
    f.set(a.fist[0] - J0.wrist[0], a.fist[1] - J0.wrist[1], a.fist[2] - J0.wrist[2]);
    [P.handL, P.foreL, P.armL].forEach(function (p) { f.applyQuaternion(p.quaternion).add(p.position); });
    L.position.copy(f);
    // Plumb, but for a swing of its own.
    L.quaternion.copy(iq).multiply(new THREE.Quaternion().setFromEuler(eul.set(0.1 * Math.sin(TAU * 2 * s.phase - 0.8) * W.walk + 0.02 * Math.sin(s.t * 1.9), 0.25, 0.07 * Math.sin(TAU * s.phase) * W.walk, "XYZ")));
  }

  // ---- Making them ---------------------------------------------------------------------
  GUARDS.forEach(function (G, i) {
    G.id = "pzg" + (i + 1);
    G.seed = 700 + i * 37;
    G.guard = true;
    dressed(G);
    const D = Q.dress(G);
    const step = function (s, dt) {
      s.carryNow = A.approach(s.carryNow || 0, Math.abs(s.speed) > 0.22 ? 1 : 0, 2.1, dt);
      s.lampNow = A.approach(s.lampNow == null ? s.lamp || 0 : s.lampNow, s.lamp || 0, 1.6, dt);
      s.raiseNow = A.approach(s.raiseNow || 0, s.raise || 0, 1.5, dt);
      return D.motion.step(s, dt);
    };
    // The same man, dressed and painted once, armed two ways.
    ["spear", "sword"].forEach(function (arms) {
      const spear = arms === "spear";
      const M = Object.assign({}, G, { arms: arms, on: Object.assign({}, G.on, {
        torso: function (b) { if (spear) drawShield(b, G); G.on.torso(b); },
        hips: function (b, S) { if (!spear) hangSword(b, G.sword); G.on.hips(b, S); },
        parts: function (r) {
          if (spear) r.part("weapon", "torso", [0, 0, 0], function (b) { b.grime = null; drawSpear(b); });
          r.part("lantern", "torso", [0, 1.5, 0], function (b) { b.grime = null; b.at(0, 1.5, 0, 0, function () { drawLantern(b); }); });
        },
      }) });
      Game.defineRig("guard" + (i + 1) + "-" + arms, {
        label: "Guard " + (i + 1) + ", " + arms + ": " + G.name + " (" + G.what + ")",
        labRadius: 3.2, labTargetY: 1.05, smooth: false,
        peasant: M, size: G.size,
        build: Q.build(M, null, D.arm),
        labSpeeds: [["Stand", 0], ["Walk", 1.15], ["Run", 3.6]],
        walker: Object.assign({}, D.motion, { step: step }),
        pose: function (rig, s) {
          D.motion.pose(rig, s);
          const W = Game.walker.weights(s);
          Q.idlePose(rig, s, D.idle, W.stand);
          G.gait(rig.parts, s, W, s.t, rig);
          Q.talkPose(rig, s, spear ? "bag" : null, G.seed); // (the hand that is free helps)
          holdPose(rig, s, G, D, spear);
        },
      });
    });
  });
  Object.keys(Game.textureInfo).forEach(function (n) { if (/^pzg/.test(n)) Game.textureInfo[n].rig = true; });
  Game.guards = GUARDS;
})();
