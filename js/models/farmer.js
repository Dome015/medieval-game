// ------------------------------------------------------------------
// The farmer: Wat, a big ploughman of about 1300 (after the Luttrell
// Psalter), as a rig (js/rig.js). Brown wool cote, belted, sleeves
// pushed up over a linen shirt, a patch on his back, hose gartered
// under the knee, turnshoes, a pouch, a straw hat, and his hoe.
//
//   dev/model-lab.html?model=rig-farmer               standing, leaning on the hoe
//   dev/model-lab.html?model=rig-farmer&speed=1.3     walking, hoe on his shoulder
//   dev/model-lab.html?model=rig-farmer&speed=4       running away
//   dev/model-lab.html?model=rig-farmer&graze=1       working the land
//   dev/model-lab.html?model=rig-farmer&look=0.9      head turned to his left
//
// Shape: PS1 style, few sides and straight runs, hard edges (crease),
// pictures painted to fit each piece and blended, not dithered. Every
// piece is its own capped loft; at a joint the lower piece starts well
// inside the upper one (the forearm inside the sleeve, under the
// rolled sleeve, the undershirt sleeve below; the shin inside the thigh; the skirt up inside the
// body), so nothing opens when he bends. Check with &holes.
//
// Motion: Game.farmerState / Game.farmerStep / Game.farmerPose, the
// same pattern as the horse (docs/rigs.md, "Writing motion").
//
// Rig space: standing, front towards +z, his left at +x, ground y = 0.
// ------------------------------------------------------------------
(function () {
  "use strict";
  const V = function (x, y, z) { return new THREE.Vector3(x, y, z); };
  const R = function (x, y, z, w, h) { return { at: [x, y, z], w: w, h: h }; };
  const TAU = Math.PI * 2;

  // ---- Painting helpers ------------------------------------------------
  function hash(x, y, s) {
    let h = (x * 374761393 + y * 668265263 + s * 2147483647) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  }
  // Value noise, gx by gy cells across the picture, wrapping sideways.
  function noise(w, h, gx, gy, seed) {
    return function (x, y) {
      const fx = x / w * gx, fy = y / h * gy, ix = Math.floor(fx), iy = Math.floor(fy);
      const tx = fx - ix, ty = fy - iy, sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty);
      const g = function (i, j) { return hash(((i % gx) + gx) % gx, j, seed); };
      const a = g(ix, iy) + (g(ix + 1, iy) - g(ix, iy)) * sx;
      const b = g(ix, iy + 1) + (g(ix + 1, iy + 1) - g(ix, iy + 1)) * sx;
      return a + (b - a) * sy;
    };
  }
  // Angle round a loft from its front (+z): 0 at the front, +-PI at
  // the back. (A loft with no turn has its front a quarter of the way
  // across its picture.)
  // `turn` and `sides` as the loft was built with them.
  function fromFront(x, w, turn, sides) {
    let a = x / w * TAU + (turn ? turn * TAU / sides : 0) - Math.PI / 2;
    while (a > Math.PI) a -= TAU;
    while (a < -Math.PI) a += TAU;
    return a;
  }
  // Pictures are painted with row 0 at the loft's first ring; a fitted
  // loft has row 0 at its far end, so they are flipped here.
  const tex = function (name, w, h, paint) {
    Game.defineTexture(name, w, h, { metres: [0.5, 0.5], fit: true, blend: true }, function () {
      const f = paint(w, h);
      return function (x, y) { return f(x, h - 1 - y); };
    });
  };
  // Woollen cloth: soft creases running down it, the weave, wear.
  function cloth(ramp, base, w, h, seed) {
    const fold = noise(w, h, 16, 3, seed), wear = noise(w, h, 7, 5, seed + 1);
    return function (x, y, folds) {
      const f = fold(x, y), k = folds == null ? 1 : folds;
      const crease = f > 0.7 ? -0.16 : f > 0.62 ? 0.07 : 0;
      // Broad patches, not grain: a dark man seen in dim light.
      return [ramp, base + crease * k + (wear(x, y) - 0.5) * 0.1];
    };
  }

  // Where along a loft each picture row falls, as a ring index: 2.5
  // is halfway from ring 2 to ring 3, by length along the loft.
  function ringAt(rings) {
    const len = [0];
    for (let i = 1; i < rings.length; i++) {
      const a = rings[i - 1].at, b = rings[i].at;
      len.push(len[i - 1] + Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]));
    }
    const total = len[len.length - 1];
    return function (row, rows) {
      const d = (row + 0.5) / rows * total;
      for (let i = 1; i < len.length; i++) if (d <= len[i]) return i - 1 + (d - len[i - 1]) / (len[i] - len[i - 1]);
      return rings.length - 1;
    };
  }

  // Height along a loft for a picture row: the rings' y, interpolated.
  function yAlong(rings) {
    const at = ringAt(rings);
    return function (row, rows) {
      const k = at(row, rows), i = Math.min(Math.floor(k), rings.length - 2);
      return Game.lerp(rings[i].at[1], rings[i + 1].at[1], k - i);
    };
  }

  // ---- Wat's shape -----------------------------------------------------------
  // Measured from his hips (HIP) for the body; legs from the ground.
  const HIP = 0.88;
  const H = function (x, y, z, w, h) { return R(x, y + HIP, z, w, h); };
  // Eight sides, turned to give a flat front, back and sides.
  const SIDES = 8, TURN = 0.5;
  // The body, neck to just under the belt, where it laps over the skirt.
  const TORSO = [
    H(0, 0.59, 0.012, 0.066, 0.062),  // 0 neck (inside the neck piece)
    H(0, 0.55, -0.006, 0.17, 0.11),   // 1 the slope of the shoulders
    H(0, 0.47, -0.006, 0.232, 0.14),  // 2 shoulders
    H(0, 0.27, 0.026, 0.222, 0.165),  // 3 belly
    H(0, 0.16, 0.024, 0.212, 0.161),  // 4 over the belt
    H(0, 0.1, 0.02, 0.202, 0.156),    // 5 its lower edge
  ];
  // The skirt, from up inside the body: the belt shows under the body's
  // edge, then the skirt flares to the hem.
  const SKIRT = [
    H(0, 0.24, 0.022, 0.18, 0.135),   // 0 inside the body
    H(0, 0.1, 0.02, 0.188, 0.146),    // 1 under its edge
    H(0, 0.04, 0.02, 0.21, 0.164),    // 2 below the belt
    H(0, 0.0, 0.018, 0.214, 0.168),   // 3 hips
    // Corners down the skirt for the knees to push out, as they come
    // forward (Game.walker.cloth, js/models/walker.js).
    H(0, -0.15, 0.018, 0.232, 0.186), // 4
    H(0, -0.3, 0.017, 0.25, 0.204),   // 5
    H(0, -0.44, 0.016, 0.266, 0.222), // 6 hem
  ];
  // His left arm; the right is its mirror. The upper arm from deep in the
  // body over the shoulder's cap to the elbow, ending inside the rolled
  // cuff; the forearm from up inside the sleeve, through the cuff, to the
  // wrist. Fuller than a stick, as the villagers' are: the sleeve and the
  // forearm taper back to the cuff and the wrist.
  const UPPER = [
    H(0.1, 0.43, -0.006, 0.056, 0.06),   // 0 inside the body
    H(0.21, 0.455, -0.008, 0.086, 0.088), // 1 the shoulder's cap
    H(0.28, 0.22, -0.02, 0.076, 0.078),  // 2 elbow
    H(0.285, 0.185, -0.02, 0.064, 0.066), // 3 inside the cuff
  ];
  const FORE = [
    H(0.278, 0.26, -0.018, 0.06, 0.062),  // 0 inside the sleeve
    H(0.284, 0.205, -0.019, 0.086, 0.088), // 1 the sleeve rolled back to the elbow
    H(0.288, 0.168, -0.016, 0.086, 0.088), // 2
    H(0.289, 0.16, -0.015, 0.066, 0.068),  // 3 the forearm, out from under it
    H(0.3, -0.058, 0.025, 0.04, 0.03),    // 4 the sleeve's end, at the wrist (the fist goes up inside it)
  ];
  // The fist (the player's own, Game.drawFist in js/held.js): its centre.
  // The hand turns at the wrist; at rest the fist grips fore and aft
  // (GRIP), square to the forearm.
  const FIST = [0.3, HIP - 0.095, 0.028]; // (its wrist end 1.4 cm up inside the sleeve)
  const WRIST = [0.3, HIP - 0.058, 0.025];
  const GRIP = [0, 0, 1];
  // His left leg: the thigh ends inside the shin's knee; the shin goes
  // down inside the shoe. Fuller at the knee, calf and heel, as the
  // villagers' legs are, and slimmer again at the ankle in the shoe.
  const THIGH = [
    R(0.088, 0.925, 0, 0.078, 0.082),
    R(0.1, 0.74, 0.008, 0.086, 0.09),
    R(0.1, 0.56, 0.014, 0.07, 0.074),
    R(0.1, 0.47, 0.012, 0.062, 0.066),
    R(0.1, 0.43, 0.01, 0.07, 0.074),
  ];
  const SHIN = [
    R(0.1, 0.54, 0.012, 0.064, 0.068),  // inside the thigh
    R(0.1, 0.47, 0.012, 0.08, 0.084),   // knee
    R(0.1, 0.36, -0.015, 0.082, 0.092), // calf
    R(0.1, 0.1, 0.0, 0.042, 0.047),     // ankle
    R(0.1, 0.05, 0.0, 0.031, 0.033),    // inside the shoe
  ];
  // Joints: where each part turns.
  const J = {
    hips: [0, 0.92, 0],
    torso: [0, HIP + 0.12, 0.02],
    head: [0, HIP + 0.6, 0.02],
    shoulder: [0.19, HIP + 0.44, -0.008],
    elbow: [0.282, HIP + 0.205, -0.02],
    hip: [0.1, 0.9, 0],
    knee: [0.1, 0.47, 0.01],
    ankle: [0.1, 0.085, 0],
  };

  // For dev/rig-check.js, which measures the motion against the body.
  Game.farmerShape = {
    HIP: HIP, TORSO: TORSO, SKIRT: SKIRT, UPPER: UPPER, FORE: FORE, THIGH: THIGH, SHIN: SHIN, J: J,
    FIST: FIST, WRIST: WRIST, GRIP: GRIP, OBLIQUE: 0.65,
    FORE_DIR: (function () { const d = [WRIST[0] - J.elbow[0], WRIST[1] - J.elbow[1], WRIST[2] - J.elbow[2]], l = Math.hypot(d[0], d[1], d[2]); return d.map(function (v) { return v / l; }); })(),
  };

  // ---- Woollen cloth and leather -------------------------------------------
  // Woollen cloth seen close, as the villagers' clothes are painted
  // (js/models/peasant.js): folds with a lit edge, the twill weave, wear.
  function wool(ramp, base, w, h, seed, o) {
    o = o || {};
    const fold = noise(w, h, o.folds || 14, o.foldRows || 3, seed), fine = noise(w, h, 31, 6, seed + 7), wear = noise(w, h, 6, 4, seed + 1);
    const weave = o.weave == null ? 1 : o.weave;
    const at = function (x, y) { return fold(((x % w) + w) % w, y) * 0.7 + fine(((x % w) + w) % w, y) * 0.3; };
    return function (x, y, folds) {
      const k = folds == null ? 1 : folds, f = at(x, y), lit = at(x - 1, y) - f;
      let v = base;
      if (f > 0.64) v -= 0.2 * k * Math.min(1, (f - 0.64) * 10);  // in the fold
      else if (lit > 0.02 && f > 0.48) v += 0.1 * k;               // its lit edge
      v += (wear(x, y) - 0.5) * 0.1;
      v += ((x + y) % 4 < 2 ? 0.03 : -0.03) * weave;               // the twill
      v += (hash(0, y, seed + 3) - 0.5) * 0.06 * weave;            // a thicker weft thread
      if (hash(x, y, seed + 5) < 0.03) v -= 0.09;                   // a fleck, a pill
      return [ramp, v];
    };
  }
  // Pixels round the body from the line at angle a0 (both in radians).
  const roundA = function (a, a0, w) {
    let d = a - a0;
    while (d > Math.PI) d -= TAU;
    while (d < -Math.PI) d += TAU;
    return Math.abs(d) * w / TAU;
  };
  // A seam d pixels away: a dark line, a stitch beside it every third row.
  const seam = function (d, row, v) { return d < 0.5 ? v - 0.17 : d < 1.5 && row % 3 === 0 ? v + 0.06 : v; };
  // Leather: scuffed, darker at its edges.
  function leather(ramp, base, w, h, seed) {
    const n = noise(w, h, 9, 5, seed);
    return function (x, y) {
      let v = base + (n(x, y) - 0.5) * 0.12;
      if (hash(x >> 1, y, seed) < 0.06) v += 0.07; // a scuff
      return [ramp, v];
    };
  }

  // ---- Wat's pictures -----------------------------------------------------
  const COTE = ["earth", 0.33];
  const SK = "weathered"; // the same weathered skin as the hands
  // The hands are the player's fist (Game.drawFist, js/held.js) painted in
  // that skin; this darkens or lightens them to match a face painted at
  // `skin` on the ramp. Drawn without the shade towards the ground
  // (b.grime), which would dim the hands and not the face.
  const inSkin = function (b, skin, fn) {
    const grime = b.grime;
    b.grime = null;
    b.tinted(0.87 + (skin - 0.71) * 1.16, fn);
    b.grime = grime;
  };
  // The body: linen shirt at the neck, a green patch high on his right
  // back, seams down the sides and back, the cloth bunched over the belt.
  tex("watTorso", 192, 128, function (w, h) {
    const c = wool(COTE[0], COTE[1], w, h, 100, { folds: 16, weave: 1 });
    const shirt = wool("pale", 0.38, w, h, 112, { folds: 18, weave: 0.5 });
    const patchC = wool("moss", 0.46, w, h, 120, { folds: 6, weave: 1 });
    const at = ringAt(TORSO), along = yAlong(TORSO);
    return function (x, row) {
      const k = at(row, h), y = along(row, h) - HIP, a = fromFront(x, w, TURN, SIDES), side = Math.abs(a);
      // Linen shirt showing at the neck.
      if (k < 0.75 && side < 0.45 - k * 0.3) {
        const v = shirt(x, row, 0.7);
        if (k > 0.62) v[1] -= 0.1; // under the chin's shadow
        return v;
      }
      if (k < 0.2) return [COTE[0], COTE[1] - 0.16]; // the neckline
      // The patch, sewn on with pale stitches.
      let pa = a - 2.5;
      while (pa > Math.PI) pa -= TAU;
      while (pa < -Math.PI) pa += TAU;
      const px = pa / 0.44, py = (y - 0.4) / 0.052;
      if (Math.abs(px) < 1 && Math.abs(py) < 1) {
        if (Math.abs(px) > 0.86 || Math.abs(py) > 0.86) {
          const q = Math.max(Math.abs(px), Math.abs(py));
          return q > 0.96 ? ["moss", 0.22] : ((Math.abs(px) > 0.86 ? row : x) % 3 === 0 ? ["pale", 0.36] : ["moss", 0.24]);
        }
        return patchC(x, row, 0.85);
      }
      let v = c(x, row, 0.65)[1];
      // Side seams and a seam down the back.
      v = seam(roundA(a, Math.PI / 2, w), row, v);
      v = seam(roundA(a, -Math.PI / 2, w), row, v);
      v = seam(roundA(a, Math.PI, w), row, v);
      if (side > 1.25 && side < 1.9 && y > 0.34 && y < 0.46) v -= 0.06; // under the arms
      if (k > 0.32 && k < 0.46) v -= 0.05 * (1 - Math.abs((k - 0.39) / 0.07)); // shadow of the neck's edge
      // Bunched over the belt: blousing folds, darker.
      if (y < 0.2) {
        v -= 0.16 * Math.min(1, (0.2 - y) / 0.07);
        if (row % 5 === 0 && hash(x >> 3, row, 5) > 0.35) v -= 0.07;
      }
      return [COTE[0], v];
    };
  });
  Game.sharpenTexture("watTorso");
  // The skirt: the belt with its buckle, gathered pleats under it, seams
  // down the gores, mud splashed up and a turned, dark hem.
  tex("watSkirt", 192, 192, function (w, h) {
    const c = wool(COTE[0], COTE[1], w, h, 101, { folds: 18, foldRows: 2, weave: 1 });
    const belt = leather("wood", 0.2, w, h, 103);
    const pleat = noise(w, h, 22, 2, 106);
    const along = yAlong(SKIRT), hemY = SKIRT[SKIRT.length - 1].at[1] - HIP;
    return function (x, row) {
      const y = along(row, h) - HIP, a = fromFront(x, w, TURN, SIDES), side = Math.abs(a);
      if (y > 0.045 && y < 0.1) { // the belt, an iron buckle at the front
        if (side < 0.12) {
          if (side > 0.095 || y < 0.056 || y > 0.089) return ["iron", 0.68]; // its frame
          if (y > 0.066 && y < 0.08 && side < 0.075) return ["iron", 0.42];  // its tongue
          return [COTE[0], COTE[1] - 0.2];                                   // belt through it
        }
        const v = belt(x, row);
        if (y < 0.053 || y > 0.092) v[1] -= 0.12;                            // stitched edges
        else if ((y < 0.06 || y > 0.085) && x % 2 === 0) v[1] += 0.06;
        if (y > 0.069 && y < 0.077 && side > 0.35 && side < 0.7 && x % 5 === 0) v[1] -= 0.16; // holes
        return v;
      }
      let v = c(x, row, 0.85)[1];
      if (y < 0.045) { // gathers and folds under the belt
        if (y > -0.05) v -= 0.1 * (y + 0.05) / 0.095;
        const p = pleat(x, row), deep = Math.max(0, 1 - (0.045 - y) / 0.45);
        if (p > 0.64) v -= 0.2 * (0.4 + deep) * Math.min(1, (0.045 - y) / 0.03 + 0.3);
        else if (p < 0.3) v += 0.06;
        if (y < 0.03) { // gores sewn in at the front, sides and back
          v = seam(roundA(a, 0, w), row, v);
          v = seam(roundA(a, Math.PI / 2, w), row, v);
          v = seam(roundA(a, -Math.PI / 2, w), row, v);
          v = seam(roundA(a, Math.PI, w), row, v);
        }
      }
      // The hem: turned and stitched; mud splashed up from the road.
      if (y < hemY + 0.014) return [COTE[0], COTE[1] - 0.22];
      if (y < hemY + 0.024) v -= 0.06;
      else if (y < hemY + 0.034 && x % 3 === 0) v += 0.06;
      if (y < hemY + 0.11 && hash(x >> 2, row >> 1, 4) < (hemY + 0.11 - y) * 6.5) return ["mud", 0.34 + hash(x, row, 3) * 0.08];
      return [COTE[0], v];
    };
  });
  // The sleeve, bunched towards the elbow, seamed down the back.
  tex("watUpper", 64, 96, function (w, h) {
    const c = wool(COTE[0], COTE[1], w, h, 109, { folds: 8, foldRows: 4 }), along = yAlong(UPPER);
    return function (x, row) {
      const y = along(row, h) - HIP, ang = x / w * TAU;
      let v = c(x, row, 0.6)[1];
      v = seam(roundA(ang, Math.PI, w), row, v); // its back seam
      if (y < 0.3 && Math.cos(ang) < -0.3) v += 0.05;               // worn thin at the elbow
      if (y < 0.29 && row % 4 === 0 && Math.cos(ang) > 0.3) v -= 0.1; // creased inside it
      return [COTE[0], v];
    };
  });
  // The forearm: the coat's sleeve up inside, rolled back to the elbow
  // in a white linen roll; below it his linen undershirt's sleeve, down
  // to the wrist (creased, a worn, turned hem).
  tex("watFore", 64, 128, function (w, h) {
    const c = wool(COTE[0], COTE[1], w, h, 111, { folds: 8, foldRows: 5 });
    const shirt = wool("pale", 0.36, w, h, 112, { folds: 8, weave: 0.5 });
    const at = ringAt(FORE), along = yAlong(FORE), end = FORE[FORE.length - 1].at[1] - HIP;
    return function (x, row) {
      const k = at(row, h), y = along(row, h) - HIP, ang = x / w * TAU, d = roundA(ang, Math.PI, w);
      if (k < 0.85) { const v = c(x, row, 0.4); v[1] = seam(d, row, v[1]); return v; } // the coat's sleeve
      if (k < 2) { // the turned-back cuff: rolls of linen
        const roll = (k - 0.85) * 9;
        return ["pale", 0.36 + (roll % 3 < 1 ? -0.14 : roll % 3 < 2 ? 0.05 : -0.02) + (hash(x, row, 7) - 0.5) * 0.04];
      }
      if (k < 2.6) return ["pale", 0.2]; // the roll's underside
      const v = shirt(x, row, 0.5);
      if (y - end < 0.014) v[1] -= 0.1; // its hem at the wrist
      else if (y - end < 0.024 && x % 3 === 0) v[1] += 0.05; // stitched
      return v;
    };
  });
  // Hose: the thigh; the shin with a garter under the knee.
  tex("watThigh", 48, 96, function (w, h) {
    const c = wool("bark", 0.32, w, h, 40, { folds: 5, weave: 0.7 });
    return function (x, row) {
      const ang = x / w * TAU;
      const v = seam(roundA(ang, 3 * Math.PI / 2, w), row, c(x, row, 0.4)[1]);
      return ["bark", v];
    };
  });
  tex("watShin", 48, 96, function (w, h) {
    const c = wool("bark", 0.32, w, h, 41, { folds: 5, foldRows: 6, weave: 0.7 }), along = yAlong(SHIN);
    return function (x, row) {
      const y = along(row, h), ang = x / w * TAU, frontD = roundA(ang, Math.PI / 2, w);
      if (y > 0.4 && y < 0.44) { // the garter, knotted at the front
        if (frontD < 2) return ["wood", 0.34];
        return ["wood", y > 0.435 ? 0.32 : y < 0.405 ? 0.08 : 0.2];
      }
      if (y > 0.34 && y < 0.4 && frontD > 1 && frontD < 2.2) return ["wood", 0.26]; // its end
      let v = c(x, row, 0.4)[1];
      v = seam(roundA(ang, 3 * Math.PI / 2, w), row, v);
      if (y > 0.44 && y < 0.52 && frontD < 4) v += 0.05;                  // the knee, worn
      if (y < 0.2 && (row + (x >> 2)) % 7 === 0) v -= 0.12;               // wrinkled at the ankle
      if (y < 0.24 && hash(x >> 1, row, 44) < (0.24 - y) * 3) return ["mud", 0.26 + hash(x, row, 2) * 0.1];
      return ["bark", v];
    };
  });
  // The weathered neck, the same skin as the face and the fists.
  tex("watSkin", 32, 64, function (w, h) {
    const n = noise(w, h, 4, 6, 50);
    return function (x, row) {
      const a = fromFront(x, w), front = Math.abs(a);
      let v = 0.78 + (n(x, row) - 0.5) * 0.11;
      if (front < 0.25 && row > h * 0.28 && row < h * 0.55) v += 0.05; // the larynx
      if (front > 0.4 && front < 0.7) v -= 0.04;                       // the tendons' hollow
      if (row < h * 0.2) v -= 0.06;                                    // in the collar's shadow
      return [SK, v];
    };
  });
  // A turnshoe, heel (row 0) to toe: sole stitched round, seam up the
  // vamp, strap and toggle over the instep, creased toes, scuffed, muddy.
  tex("watShoe", 64, 48, function (w, h) {
    const s0 = ["wood", 0.24], n = noise(w, h, 6, 3, 60);
    return function (x, row) {
      const a = x / w * TAU, s = Math.sin(a), t = row / h; // t: heel 0 to toe 1
      let v = s0[1] + (n(x, row) - 0.5) * 0.1;
      if (s < -0.6) return ["soot", 0.4 + (hash(x, row, 4) - 0.5) * 0.1];
      if (s < -0.42) return [s0[0], s0[1] - 0.18 + (x % 3 === 0 ? 0.12 : 0)];  // the welt, stitched
      if (s > 0.96 && t > 0.45) v -= 0.16;                                       // the vamp seam
      if (t > 0.3 && t < 0.38 && s > 0.1) {                                      // the strap
        if (Math.abs(Math.cos(a)) < 0.25 && s > 0.6 && Math.abs(Math.cos(a)) > 0.05) return ["wood", 0.5];
        return [s0[0], s0[1] - 0.08 + (t < 0.31 || t > 0.37 ? -0.08 : 0)];
      }
      if (t > 0.62 && t < 0.66 && s > 0.3) v -= 0.1;                             // creased over the toes
      if (t > 0.85 && hash(x, row, 6) < 0.2) v += 0.1;                           // scuffed toe
      if (s < 0 && hash(x >> 1, row, 9) < 0.35) return ["mud", 0.3];
      return [s0[0], v + (s > 0.5 ? 0.04 : 0)];
    };
  });
  // The pouch: leather, gathered on its drawstring.
  tex("watPouch", 32, 32, function (w, h) {
    const L = leather("wood", 0.26, w, h, 62);
    return function (x, row) {
      const v = L(x, row);
      if (row < 6) v[1] += row % 2 ? 0.06 : -0.1; // gathered on its drawstring
      else if (row < 8) v[1] -= 0.14;
      if (x % 4 === 0 && row > 8) v[1] -= 0.04;
      return v;
    };
  });

  // ---- Heads ---------------------------------------------------------------
  // A head of flat planes, as the villagers' are (js/models/peasant.js):
  // eight corners round, the front one down the middle of the face, the
  // two either side of it the brow ridge, eye socket, cheekbone and jaw,
  // then the sides, the back corners and the back. The nose and the ears
  // are pieces of their own (noseOf, earOf), so the face behind them can
  // stand upright and take the light, and is not one wedge from brow to
  // chin. Low-poly: every outline straight, no run of rings bending round
  // a curve. Wat's is a big ploughman's: a broad jaw, heavy brow, cheeks
  // weathered by the sun and wind.
  const HEADB = [
    { y: 0.262, w: 0.07, back: -0.088, front: 0.07, d: 0.052, b2: 1.0 },      // 0 the flat of the crown
    { y: 0.24, w: 0.094, back: -0.108, front: 0.097, d: 0.077, b2: 1.0 },     // 1 its edge: the forehead starts back here
    { y: 0.17, w: 0.098, back: -0.12, front: 0.12, d: 0.096, b2: 1.03 },      // 2 brow ridge
    { y: 0.145, w: 0.096, back: -0.117, front: 0.114, d: 0.087, b2: 1.03 },   // 3 eyes: the sockets under the brow, the bridge
    { y: 0.095, w: 0.088, back: -0.096, front: 0.115, d: 0.09, b2: 0.98 },    // 4 cheekbones, the foot of the nose
    { y: 0.07, w: "line", back: "line", front: 0.111, d: 0.081, b2: 0.97 },   // 5 the mouth
    { y: 0.045, w: 0.066, back: -0.062, front: 0.103, d: 0.069, b2: 0.96 },   // 6 the foot of the chin
    // 7 under the jaw: its cap is the jaw's underside, flat back to the neck.
    { y: 0.04, w: 0.05, back: -0.038, front: 0.068, d: 0.045, b2: 1.0 },
  ];
  // A ring's corners as scales of its oval: f the front one, d the two
  // either side of it, b2 the back two.
  const faceShape = function (f, d, b2) {
    return function (a) { const s = Math.sin(a); return s > 0.99 ? f : s > 0.7 ? d : s < -0.7 && s > -0.99 ? b2 : 1; };
  };
  // The face is drawn out a little below the brow, as on the villagers.
  const FACE_FROM = 0.17, FACE_LONG = 1.12, CENTRE = 0.006;
  const longer = function (y) { return y < FACE_FROM ? FACE_FROM - (FACE_FROM - y) * FACE_LONG : y; };
  const faceY = function (y) { return y < FACE_FROM ? FACE_FROM - (FACE_FROM - y) / FACE_LONG : y; };
  const HEAD_K = 1.08, JAW = 1.05, BROW = 0.004, NOSE = 0.36;
  const HAIR = ["bark", 0.24], BURNS = [1.45, 0.12, 0.25];
  const SKIN = 0.82; // weathered skin, matching the hands
  // The rings' final sizes, in head units: the jaw (narrower or broader
  // from the mouth down, and shallower or deeper), then the "line" rings
  // put on their straight lines.
  function headRings() {
    const R0 = HEADB.map(function (r, i) {
      const o = Object.assign({}, r);
      if (i >= 6) {
        const hk = (1 + JAW) / 2, fk = (3 + JAW) / 4; // (a small jaw is narrow more than short)
        o.w *= JAW;
        o.back = CENTRE + (o.back - CENTRE) * hk;
        o.front = CENTRE + (o.front - CENTRE) * fk;
        o.d = CENTRE + (o.d - CENTRE) * fk;
      }
      return o;
    });
    R0[2].front += BROW; R0[2].d += BROW * 0.8;
    const onLine = function (i, key, a, b) {
      R0[i][key] = Game.lerp(R0[a][key], R0[b][key], (R0[a].y - R0[i].y) / (R0[a].y - R0[b].y));
    };
    ["w", "back"].forEach(function (key) { onLine(5, key, 4, 6); });
    return R0;
  }
  const HEAD0 = headRings();
  function headOf() {
    return HEAD0.map(function (r) {
      const depth = CENTRE - r.back;
      const ring = R(0, longer(r.y) * HEAD_K, CENTRE * HEAD_K, r.w * HEAD_K, depth * HEAD_K);
      ring.shape = faceShape((r.front - CENTRE) / depth, (r.d - CENTRE) / (depth * Math.SQRT1_2), r.b2);
      return ring;
    });
  }
  const HEAD = headOf();
  // Half the head's width and depth at height y (head units).
  function headAt(y) {
    for (let i = 1; i < HEAD0.length; i++) if (y >= HEAD0[i].y) {
      const t = (y - HEAD0[i].y) / (HEAD0[i - 1].y - HEAD0[i].y);
      return { w: Game.lerp(HEAD0[i].w, HEAD0[i - 1].w, t), h: CENTRE - Game.lerp(HEAD0[i].back, HEAD0[i - 1].back, t) };
    }
    const r = HEAD0[HEAD0.length - 1];
    return { w: r.w, h: CENTRE - r.back };
  }
  const HEAD_TOP = HEADB[0].y, HEAD_FOOT = longer(HEADB[HEADB.length - 1].y);
  // Where a point by the head falls on its picture: round from the side
  // (+x at the picture's left edge), down from the crown.
  function headUV(p) {
    const r = headAt(p[1]);
    let a = Math.atan2((p[2] - CENTRE) / r.h, p[0] / r.w) / TAU;
    if (a < 0) a += 1;
    return [a, (HEAD_TOP - longer(p[1])) / (HEAD_TOP - HEAD_FOOT)];
  }
  // A closed solid of a few triangles, each turned to face out from its
  // middle (corners in head units; y drawn out, HEAD_K applied), painted
  // with the head's own picture where it stands.
  function solid(b, pts, tris) {
    const v = pts.map(function (p) { return V(p[0] * HEAD_K, longer(p[1]) * HEAD_K, p[2] * HEAD_K); });
    const mid = V(0, 0, 0);
    v.forEach(function (p) { mid.add(p); });
    mid.multiplyScalar(1 / v.length);
    tris.forEach(function (t) {
      const A = v[t[0]], B = v[t[1]], C = v[t[2]];
      const uv = t[3] || [headUV(pts[t[0]]), headUV(pts[t[1]]), headUV(pts[t[2]])];
      const n = B.clone().sub(A).cross(C.clone().sub(A)), c = A.clone().add(B).add(C).multiplyScalar(1 / 3);
      if (n.dot(c.sub(mid)) < 0) b.tri("watHead", A, C, B, { uv: [uv[0], uv[2], uv[1]] });
      else b.tri("watHead", A, B, C, { uv: uv });
    });
  }
  // The nose: a ridge from the bridge to the tip, its wings either side
  // and its foot back into the lip.
  function noseOf(b) {
    const tip = 0.126 + NOSE * 0.026, wide = 0.016 + JAW * 0.003;
    solid(b, [
      [0, 0.153, 0.108],        // 0 the bridge, in the face between the eyes
      [0, 0.1, tip],            // 1 the tip
      [wide, 0.097, 0.109],     // 2 the wings
      [-wide, 0.097, 0.109],    // 3
      [0, 0.09, 0.112],         // 4 its foot, into the lip
      [0, 0.12, 0.09],          // 5 deep inside
    ], [[0, 2, 1], [0, 1, 3], [2, 4, 1], [3, 1, 4], [0, 5, 2], [0, 3, 5], [2, 5, 4], [3, 4, 5]]);
  }
  // An ear: a flap standing out from the side of the head just behind
  // its middle, from the brow's height down to the nose's foot, its rim
  // broad at the top and narrowing to the lobe. Its face takes the
  // picture painted for it (EAR) on the side of the head it closes over.
  const EAR = { top: 0.163, foot: 0.097, front: 1.64, back: 1.94 };
  function earOf(b, s) {
    const yt = EAR.top, yb = EAR.foot, ym = 0.135;
    const x = function (y, out) { return s * (headAt(y).w + out); };
    const u = function (side) { const a = (-s * side + Math.PI / 2) / TAU; return a < 0 ? a + 1 : a; };
    const v = function (y) { return (HEAD_TOP - longer(y)) / (HEAD_TOP - HEAD_FOOT); };
    const uvAt = function (f, y) { return [u(Game.lerp(EAR.front, EAR.back, f)), v(y)]; };
    const F = [
      [x(yt, -0.01), yt, -0.002],                     // 0 front, top (in the head)
      [x(yt + 0.002, 0.008), yt + 0.002, -0.022],     // 1 the top of the rim
      [x(ym, 0.014), ym, -0.038],                     // 2 the back of the rim, standing out
      [x(yb, 0.008), yb, -0.02],                      // 3 the lobe
      [x(yb, -0.01), yb + 0.004, -0.004],             // 4 front, foot (in the head)
      [x(yt, -0.024), yt - 0.004, -0.03],             // 5 behind it, back into the head
      [x(yb, -0.022), yb + 0.006, -0.022],            // 6 (well in, so nothing of it shows through)
    ];
    const UV = [uvAt(0, yt), uvAt(0.65, yt + 0.002), uvAt(1, ym), uvAt(0.6, yb), uvAt(0, yb + 0.004), uvAt(1, yt), uvAt(1, yb)];
    const t = function (a, b2, c) { return [a, b2, c, [UV[a], UV[b2], UV[c]]]; };
    const skin = headUV([0.055, 0.125, 0.085]); // its back: plain skin, from the cheek
    const k = function (a, b2, c) { return [a, b2, c, [skin, skin, skin]]; };
    solid(b, F, [
      t(0, 4, 3), t(0, 3, 2), t(0, 2, 1),               // the ear's face
      k(1, 2, 5), k(2, 6, 5), k(2, 3, 6), k(3, 4, 6),   // behind it
      k(0, 1, 5), k(0, 5, 6), k(0, 6, 4),               // inside the head
    ]);
  }
  // The flat of the crown, closing the head's loft, in the hair painted
  // round its first ring.
  function crownOf(b) {
    const r = HEAD[0], c = V(r.at[0], r.at[1], r.at[2]), pts = [];
    for (let i = 0; i <= 8; i++) {
      const a = i / 8 * TAU, f = r.shape(a);
      pts.push(V(Math.cos(a) * r.w * f, r.at[1], r.at[2] + Math.sin(a) * r.h * f));
    }
    for (let i = 0; i < 8; i++) b.tri("watHead", c, pts[i + 1], pts[i], { uv: [[(i + 0.5) / 8, 0.004], [(i + 1) / 8, 0.004], [i / 8, 0.004]] });
  }
  // A surface from rings of eight points (a hat's crown and brim), top
  // ring first, corners round from the side through the front, picture
  // fitted, each face in four triangles round its middle, ends capped.
  function oval(y, w, h, z, f) {
    const r = [];
    for (let j = 0; j < 8; j++) {
      const a = j / 8 * TAU, p = [Math.cos(a) * w, y, z + Math.sin(a) * h];
      r.push((f && f(j, p)) || p);
    }
    return r;
  }
  function sheet(b, texName, rings, o) {
    o = o || {};
    const n = rings[0].length, m = rings.length, P3 = function (p) { return V(p[0], p[1], p[2]); };
    const VV = o.v || [0, 1], vAt = function (t) { return Game.lerp(VV[0], VV[1], t); };
    const vOf = function (k) { return o.vs ? o.vs[k] : vAt(k / (m - 1)); };
    for (let k = 0; k + 1 < m; k++) {
      const v0 = vOf(k), v1 = vOf(k + 1);
      for (let i = 0; i < n; i++) {
        const i1 = (i + 1) % n, u0 = i / n, u1 = (i + 1) / n;
        const p = [rings[k][i], rings[k][i1], rings[k + 1][i1], rings[k + 1][i]].map(P3);
        const uv = [[u0, v0], [u1, v0], [u1, v1], [u0, v1]];
        const c = p[0].clone().add(p[1]).add(p[2]).add(p[3]).multiplyScalar(0.25), cu = [(u0 + u1) / 2, (v0 + v1) / 2];
        if (o.two) {
          const d = c.x >= 0 ? [[0, 1, 2], [0, 2, 3]] : [[0, 1, 3], [1, 2, 3]];
          d.forEach(function (t) {
            if (p[t[0]].distanceToSquared(p[t[1]]) < 1e-10 || p[t[1]].distanceToSquared(p[t[2]]) < 1e-10 || p[t[2]].distanceToSquared(p[t[0]]) < 1e-10) return;
            b.tri(texName, p[t[0]], p[t[1]], p[t[2]], { uv: [uv[t[0]], uv[t[1]], uv[t[2]]] });
          });
          continue;
        }
        for (let q = 0; q < 4; q++) {
          if (p[q].distanceToSquared(p[(q + 1) % 4]) < 1e-10) continue;
          b.tri(texName, p[q], p[(q + 1) % 4], c, { uv: [uv[q], uv[(q + 1) % 4], cu] });
        }
      }
    }
    const cap = function (ring, v, outward, t) {
      const c = ring.reduce(function (s, p) { return s.add(P3(p)); }, V(0, 0, 0)).multiplyScalar(1 / n);
      if (t) {
        for (let i = 0; i < n; i++) {
          const a = P3(ring[i]), bb = P3(ring[(i + 1) % n]);
          if (outward) b.tri(t, c, a, bb); else b.tri(t, c, bb, a);
        }
        return;
      }
      for (let i = 0; i < n; i++) {
        const i1 = (i + 1) % n, a = P3(ring[i]), bb = P3(ring[i1]), uv = [[i / n, v], [(i + 1) / n, v], [(i + 0.5) / n, v]];
        if (outward) b.tri(texName, c, a, bb, { uv: [uv[2], uv[0], uv[1]] });
        else b.tri(texName, c, bb, a, { uv: [uv[2], uv[1], uv[0]] });
      }
    };
    if (o.start !== false) cap(rings[0], vOf(0), false);
    if (o.end !== false) cap(rings[m - 1], vOf(m - 1), true, o.endTex);
  }

  // ---- Wat's face ----------------------------------------------------------
  // As the villagers': weathered skin, lidded eyes with whites, brows and
  // lashes, nostrils, lips, cheekbones, ears, stubble, the hair in strands
  // and a few lines of sun and weather.
  tex("watHead", 128, 96, function (w, h) {
    const n = noise(w, h, 24, 16, 200), m = noise(w, h, 12, 8, 201), strand = noise(w, h, 40, 3, 202), at = ringAt(HEAD);
    return function (x, row) {
      const k = at(row, h), i = Math.min(Math.floor(k), HEAD.length - 2);
      const y0 = Game.lerp(HEAD[i].at[1], HEAD[i + 1].at[1], k - i) / HEAD_K, y = faceY(y0), a = fromFront(x, w), side = Math.abs(a);
      let s = SKIN + (n(x, row) - 0.5) * 0.11;
      if (side > 0.45 && side < 0.8 && y > 0.112 && y < 0.138) s += 0.06;  // cheekbones
      if (side > 0.3 && side < 0.7 && y > 0.085 && y < 0.115) s += 0.015;  // colour in the cheeks
      if (side > 0.9 && side < 1.25 && y > 0.15 && y < 0.2) s -= 0.04;     // temples
      if (side > 1.2) s -= 0.08;
      if (y < 0.095 && y > 0.047 && side < 1.1) s += 0.04;
      if (y < 0.047) s -= 0.1;                                             // under the jaw
      const hv = HAIR[1] + (m(x, row) - 0.5) * 0.12 + (strand(x, row) - 0.5) * 0.14;
      // The ears, where they are built: their faces take this picture.
      if (side >= EAR.front && side <= EAR.back && y >= EAR.foot && y <= EAR.top) {
        const ex = (side - EAR.front) / (EAR.back - EAR.front), ey = (y - EAR.foot) / (EAR.top - EAR.foot);
        const out = ey > 0.58 ? Game.lerp(1, 0.65, (ey - 0.58) / 0.42) : Game.lerp(0.6, 1, ey / 0.58);
        const rim = Math.min(out - ex, (1 - ey) * 1.5);
        if (rim < 0.16) return [SK, SKIN - 0.02];
        if (rim < 0.3) return [SK, SKIN - 0.19];
        if (ex < 0.3 && ey > 0.3 && ey < 0.58) return [SK, SKIN - (ex < 0.12 ? 0.08 : 0.24)];
        if (ey < 0.25) return [SK, SKIN - 0.05];
        return [SK, SKIN - 0.12];
      }
      // Cropped hair: a ragged line over the brow, the temples, sideburns
      // in front of the ears, short behind them down to the nape.
      const ragged = Math.floor(m(x, row) * 3) * 0.006;
      const line = 0.205 + (side > 0.55 ? 0.008 : 0) + ragged;
      if (y > line || side > BURNS[0] && y > BURNS[1] + ragged + Math.max(0, EAR.front - side) * BURNS[2] || side > 1.9 && y > 0.07 + ragged - (side > 2.5 ? 0.012 : 0)) return [HAIR[0], hv];
      if (side > 1.25 && y > 0.09) s -= 0.04;
      if (side > 1.25) return [SK, s];
      // Brows.
      if (side > 0.24 && side < 0.68 && y > 0.162 && y < 0.173 - (side > 0.55 ? 0.003 : 0))
        return [HAIR[0], Math.max(0.06, HAIR[1] - 0.18) + (hash(x, row, 4) - 0.5) * 0.08];
      // The eyes: in shadow under the brow, a lid, the white, the iris.
      if (y > 0.133 && y <= 0.163 && side > 0.2 && side < 0.72) {
        const eye = side > 0.3 && side < 0.6;
        if (eye && y > 0.141 && y < 0.156) {
          const c = (side - 0.45) * 20;
          if (y > 0.152) return [SK, SKIN - 0.32];                       // the upper lid, lashes
          if (Math.abs(c) < 1.1) return ["soot", y > 0.146 ? 0.2 : 0.35];   // the iris, the pupil
          if (Math.abs(c) < 2.8) return ["pale", 0.24 + (y < 0.145 ? -0.06 : 0)];
          return [SK, SKIN - 0.22];                                      // the corners
        }
        if (eye && y >= 0.137 && y <= 0.141) return [SK, s - 0.1];       // the lower lid
        const edge = side < 0.26 || side > 0.64 ? 0.5 : 1;
        return [SK, s - (y > 0.156 ? 0.13 : y > 0.141 ? 0.08 : 0.035) * edge];
      }
      // Sun and weather: a furrowed brow, crow's feet, lines from the nose.
      if (side > 0.15 && side < 0.8 && (Math.abs(y - 0.186) < 0.0016 || Math.abs(y - 0.197) < 0.0016)) return [SK, s - 0.12];
      if (side > 0.68 && side < 0.84 && y > 0.135 && y < 0.16 && (row + x) % 3 === 0) return [SK, s - 0.12];
      if (side > 0.17 && side < 0.23 && y > 0.06 && y < 0.098) return [SK, s - 0.14];
      // The nose is built; under it, in its shadow, the groove of the lip.
      if (y > 0.083 && y < 0.094 && side < 0.16) s -= 0.04;
      if (y > 0.083 && y < 0.094 && side < 0.03) s -= 0.03;
      // The mouth: a straight dark line, the lower lip a little lit.
      const mouth = 0.079, mw = 0.23;
      if (side < mw && Math.abs(y - mouth) < 0.0022) return [SK, SKIN - (side > mw - 0.04 ? 0.18 : 0.26)];
      if (side < mw - 0.05 && y < mouth - 0.0022 && y > mouth - 0.008) s += 0.03;
      if (side < mw - 0.04 && y > mouth + 0.0022 && y < mouth + 0.005) s -= 0.04;
      if (y > 0.047 && y < 0.062 && side < 0.1) s += 0.04;
      // A few days' stubble on the lip and jaw.
      if (y < 0.083 && side < 0.95 && hash(x, row, 31) < 0.22) return [SK, s - 0.06];
      if (y < 0.075 && side > 0.2 && side < 0.8 && hash(x, row, 33) < 0.12) return [SK, s - 0.08];
      return [SK, s];
    };
  });
  // A straw hat: a low round crown, a wide brim drooping a little, its
  // underside up to the head. [radius, height] from the top of the crown
  // round the brim's edge to the underside.
  const HAT = [[0.06, 0.11], [0.12, 0.084], [0.133, 0.012], [0.222, -0.021], [0.226, -0.032], [0.13, -0.002], [0.07, 0.012]];
  tex("watHat", 64, 32, function (w, h) {
    const n = noise(w, h, 4, 4, 64);
    return function (x, row) {
      const kk = (row + 0.5) / h * (HAT.length - 1);
      let v = 0.5 + (n(x, row) - 0.5) * 0.08;
      if (row % 3 === 0) v -= 0.1;                                      // between the coils
      else v += ((x + (row % 3) * 2) >> 1) % 2 ? 0.05 : -0.03;          // the plait
      if (kk > 2.55 && kk < 3.1) v -= 0.08;                             // where the crown is sewn to the brim
      if (kk > 5.2 && kk < 6.4 && hash(x, row, 8) < 0.3) v += 0.08;     // the edge, frayed
      if (kk > 6.4) v -= 0.06;                                          // underneath
      return ["straw", v];
    };
  });

  // For js/models/peasant.js: the villagers are built on Wat's body, so
  // they can share his motion and his painting helpers.
  Game.farmerKit = {
    hash: hash, noise: noise, fromFront: fromFront, tex: tex, cloth: cloth, ringAt: ringAt, yAlong: yAlong,
    HIP: HIP, SIDES: SIDES, TURN: TURN, inSkin: inSkin, TORSO: TORSO, SKIRT: SKIRT, UPPER: UPPER, FORE: FORE,
    THIGH: THIGH, SHIN: SHIN, J: J, FIST: FIST, WRIST: WRIST, HEAD: HEAD, nose: noseOf,
  };

  // ---- Building him ------------------------------------------------------------
  const mirror = function (rings, s) {
    return rings.map(function (r) { return R(s * r.at[0], r.at[1], r.at[2], r.w, r.h); });
  };
  const at3 = function (p, s) { return [s * p[0], p[1], p[2]]; };

  // The hoe, in its own frame: the blade's end at the origin, the shaft
  // up +y, the blade towards -z (towards him, as he swings it). A hand
  // holds it at (0, g, 0).
  function drawHoe(b) {
    b.loft("beam", [R(0, 0.02, 0, 0.019, 0.019), R(0, 1.38, 0, 0.016, 0.016)], 6, { start: true, end: true });
    b.loft("iron", [R(0, 0, 0, 0.03, 0.03), R(0, 0.06, 0, 0.026, 0.026)], 6, { start: true, end: true }); // socket
    // The blade, its back edge in the socket, angled up towards the shaft.
    b.at(0, 0.012, -0.07, { x: 0.3 }, function () {
      b.box("iron", 0.16, 0.012, 0.13, 0, 0, 0, { taper: 0.75 });
    });
  }

  // The wrist: a short piece of the hand's own skin, matching the fists
  // (the player's model, Game.drawFist in js/held.js), from up inside
  // the cuff, out to a little way into the fist.
  const FORE_END = FORE[FORE.length - 1].at, FORE_PREV = FORE[FORE.length - 2].at;
  const WRIST_DIR = (function () {
    const d = [FORE_END[0] - FORE_PREV[0], FORE_END[1] - FORE_PREV[1], FORE_END[2] - FORE_PREV[2]], l = Math.hypot(d[0], d[1], d[2]);
    return d.map(function (v) { return v / l; });
  })();
  const WRIST_PIECE = (function () {
    const along = function (k, w, h) {
      return R(FORE_END[0] + k * WRIST_DIR[0], FORE_END[1] + k * WRIST_DIR[1], FORE_END[2] + k * WRIST_DIR[2], w, h);
    };
    return [
      along(-0.012, 0.034, 0.025), // up inside the sleeve, inside the cuff's opening
      along(0.008, 0.038, 0.028),  // just out of it
      along(0.02, 0.041, 0.031),   // at the fist's wrist end, covering it
      along(0.032, 0.041, 0.031),  // a little way into the fist
    ];
  })();
  // A turnshoe round the foot of the leg: low, close to the foot, its
  // sole flat on the ground, the toe a little pointed.
  function shoeOf(x, s) {
    const M = function (dx, z, w, h) { return R(x + s * dx, 0.866 * h + 0.002, z, w, h); };
    return [M(0, -0.07, 0.024, 0.032), M(0, -0.055, 0.04, 0.056), M(0.002, 0.03, 0.044, 0.044), M(0.006, 0.105, 0.044, 0.028), M(0.012, 0.172, 0.013, 0.012)];
  }

  Game.defineRig("farmer", {
    label: "Farmer (Wat)", labRadius: 3, labTargetY: 0.95, crease: 35,
    labSpeeds: [["Stand", 0], ["Walk", 1.3], ["Run", 4]],
    labAct: "Work",
    // Driven as every walker is (js/models/walker.js), with his hoe.
    walker: {
      state: function () { return Game.farmerState(); },
      step: function (s, dt) { return Game.farmerStep(s, dt); },
      pose: function (rig, s) { Game.farmerPose(rig, s); },
      cycle: function (s) { return Game.farmerCycle(s); },
    },
    build: function (r) {
      r.part("hips", null, J.hips, function (b) {
        b.loft("watSkirt", SKIRT, SIDES, { fit: true, start: true, end: true, turn: TURN });
        // A pouch on his belt at the right hip.
        b.at(-0.16, HIP + 0.06, 0.13, { y: -0.75, z: 0.12 }, function () {
          b.loft("watPouch", [R(0, 0.03, 0, 0.05, 0.022), R(0, -0.04, 0.006, 0.058, 0.03), R(0, -0.1, 0, 0.042, 0.022)], 6, { fit: true, start: true, end: true });
        });
      });
      r.part("torso", "hips", J.torso, function (b) {
        b.loft("watTorso", TORSO, SIDES, { fit: true, start: true, end: true, turn: TURN });
        // The neck: from inside the body up inside the head.
        b.loft("watSkin", [H(0, 0.5, 0.0, 0.06, 0.058), H(0, 0.59, 0.014, 0.068, 0.066), H(0, 0.635, 0.022, 0.05, 0.05), H(0, 0.68, 0.03, 0.04, 0.04)], 6, { fit: true, start: true, end: true });
      });
      r.part("head", "torso", J.head, function (b) {
        // The head, and on it the straw hat: a flat brim, a round crown.
        b.at(0, HIP + 0.6, 0.022, 0, function () {
          const y0 = HEAD[0].at[1], y1 = HEAD[HEAD.length - 1].at[1];
          const rings = HEAD.map(function (r) {
            const out = [];
            for (let j = 0; j < 8; j++) {
              const a = j / 8 * TAU, f = r.shape ? r.shape(a) : 1;
              out.push([Math.cos(a) * r.w * f, r.at[1], r.at[2] + Math.sin(a) * r.h * f]);
            }
            return out;
          });
          // (capped in the neck's skin at the foot, so the jaw's
          // underside is plain skin, not hair.)
          sheet(b, "watHead", rings, {
            two: true, start: false, endTex: "watSkin",
            vs: HEAD.map(function (r) { return (y0 - r.at[1]) / (y0 - y1); }),
          });
          crownOf(b);
          noseOf(b);
          earOf(b, 1);
          earOf(b, -1);
          // The straw hat, built over the head's own corners.
          const hy = longer(0.207) * HEAD_K, hz = CENTRE * HEAD_K - 0.004;
          sheet(b, "watHat", HAT.map(function (p) { return oval(hy + p[1] * HEAD_K, p[0] * HEAD_K, p[0] * HEAD_K, hz); }), { two: true });
        });
      });
      [["L", 1], ["R", -1]].forEach(function (e) {
        const n = e[0], s = e[1];
        r.part("arm" + n, "torso", at3(J.shoulder, s), function (b) {
          b.loft("watUpper", mirror(UPPER, s), 6, { fit: true, start: true, end: true, side: [0, 0, 1] });
        });
        r.part("fore" + n, "arm" + n, at3(J.elbow, s), function (b) {
          // (Its top end, up inside the sleeve, shows behind the elbow
          // when the arm bends: capped in the sleeve's cloth.)
          b.loft("watFore", mirror(FORE, s), 6, { fit: true, start: "watUpper", end: true, side: [0, 0, 1] });
        });
        // The hand turns at the wrist: the wrist and fist, the wrist end
        // up inside the sleeve, so no gap opens as it turns.
        r.part("hand" + n, "fore" + n, at3(WRIST, s), function (b) {
          // The wrist, in the same weathered skin as the hand, a little
          // of it showing between the cuff and the fist.
          inSkin(b, SKIN, function () {
            b.loft("handWrist", mirror(WRIST_PIECE, s), 6, { fit: true, start: true, end: true, side: [0, 0, 1] });
          });
          // The fist: wrist end up, the back of the hand out, the thumb
          // forward; its pictures (the player's paler hand) darkened.
          b.at(s * FIST[0], FIST[1], FIST[2], { x: -Math.PI / 2, y: -s * Math.PI / 2 }, function () {
            inSkin(b, SKIN, function () { Game.drawFist(b, -s, true, true); });
          });
        });
        r.part("thigh" + n, "hips", at3(J.hip, s), function (b) {
          b.loft("watThigh", mirror(THIGH, s), 6, { fit: true, start: true, end: true });
        });
        r.part("shin" + n, "thigh" + n, at3(J.knee, s), function (b) {
          b.loft("watShin", mirror(SHIN, s), 6, { fit: true, start: true, end: true });
        });
        r.part("foot" + n, "shin" + n, at3(J.ankle, s), function (b) {
          b.loft("watShoe", shoeOf(s * 0.1, s), 6, { fit: true, start: true, end: true });
        });
      });
      r.part("hoe", null, [0, 0, 0], drawHoe);
    },
    pose: function (rig, s) { Game.farmerPose(rig, s); },
  });


  // ---- Motion -------------------------------------------------------------
  // Four ways of being, blended by weight so one flows into the next:
  //   stand  his right hand on the hoe planted beside him, breathing
  //   work   hoeing: lift, chop into the soil ahead, drag it back
  //   walk   the hoe at his right side, handle forward, the left arm swinging
  //   run    running away: upright, head level, short quick steps, arms pumping, the hoe held level
  // Each way says where the hoe is (by where his right hand holds it and
  // which way the shaft runs), where his left hand goes, how he leans;
  // the pose blends those, then bends the arms (hinged elbows, bendArm)
  // and legs to reach them. The feet are kept in the state (stepFeet).
  // Checked by dev/rig-check.js (Game.reportFarmer) and the lab's
  // contact sheets: see docs/rigs.md.
  const A = Game.anim;
  const WORK_FOR = 1.6;     // seconds for one stroke of the hoe
  // (Strides, feet, legs, arm bending and the skirt are every walker's:
  // js/models/walker.js. Here: the hoe, and how he works with it.)
  const WK = function () { return Game.walker; }; // (loaded after this file)
  let FB = null; // his body, for the walker's pieces
  const body = function () {
    return FB || (FB = Game.walker.body({ shoulder: J.shoulder, elbow: J.elbow, wrist: WRIST, fist: FIST,
      skirts: [{ texture: "watSkirt", ys: SKIRT.map(function (r) { return r.at[1]; }) }] }));
  };

  Game.farmerState = function () {
    return Object.assign(WK().state(), {
      working: false, // set: hoe the ground while standing
      workT: 0, settle: 1, grip: 0,
    });
  };

  // Moves him on by dt seconds. Returns the feet ("L", "R") that came
  // down in this step, for footfall sounds.
  Game.farmerStep = function (s, dt) {
    return WK().step(s, dt, {
      // Hoeing: he takes it up at a steady pace and leaves it quickly (he
      // may be running away). Whenever he isn't at it, the stroke settles
      // back to the blade in the soil, so the hoe never has to turn the
      // long way round from wherever it was to how he carries it.
      between: function (s, moving) {
        const hoeing = s.working && moving < 0.05;
        if (hoeing && s.work < 0.01) s.workT = 0; // a fresh start, from the blade in the soil
        s.work = A.approach(s.work, hoeing ? 1 : 0, hoeing ? 1.4 : 1.6, dt);
        s.settle = A.approach(s.settle, hoeing ? 0 : 1, 1.7, dt);
        // The left hand takes the shaft, and the strokes start once it has it;
        // leaving off, it lets go at once, as the hoe comes down to rest.
        s.grip = A.approach(s.grip, hoeing && s.work > 0.5 ? 1 : 0, 1.5, dt);
        if (hoeing && s.grip >= 1) s.workT += dt / WORK_FOR;
      },
      // Where his feet stand: apart for hoeing.
      home: function (s) { return [Game.lerp(0.03, 0.2, s.work), Game.lerp(-0.02, -0.14, s.work)]; },
    });
  };

  // The stroke of the hoe: where his right hand is (rig space: up, ahead)
  // and the angle of the shaft from that hand to the blade (0 straight
  // ahead, +PI/2 straight up), how far he leans, how far he sinks. The
  // blade bites the soil a long step ahead, is dragged back through it,
  // comes out, is lifted up in front of him and brought down again.
  const STROKE = [
    { t: 0.0, hand: [1.04, 0.4], shaft: -0.89, lean: 0.36, dip: 1 },    // the blade bites
    { t: 0.28, hand: [1.06, 0.35], shaft: -0.93, lean: 0.3, dip: 0.6 }, // dragged back through the soil
    { t: 0.42, hand: [1.13, 0.36], shaft: -0.7, lean: 0.24, dip: 0.3 }, // out of it
    { t: 0.68, hand: [1.27, 0.33], shaft: 1.0, lean: 0.12, dip: 0 },    // lifted
    { t: 0.74, hand: [1.28, 0.31], shaft: 1.05, lean: 0.12, dip: 0 },
    { t: 1.0, hand: [1.04, 0.4], shaft: -0.89, lean: 0.36, dip: 1 },    // and down
  ];
  const DOWN = 4; // the key the blow starts from
  function stroke(t, settle) {
    if (settle > 0) {
      const a = stroke(t, 0), b = STROKE[0], e = A.ease(settle);
      return { hand: [Game.lerp(a.hand[0], b.hand[0], e), Game.lerp(a.hand[1], b.hand[1], e)],
        shaft: Game.lerp(a.shaft, b.shaft, e), lean: Game.lerp(a.lean, b.lean, e), dip: Game.lerp(a.dip, b.dip, e) };
    }
    t = A.wrap(t);
    let i = 0;
    while (STROKE[i + 1].t < t) i++;
    const a = STROKE[i], b = STROKE[i + 1], u = (t - a.t) / (b.t - a.t);
    // The blow gathers speed all the way down; the rest eases.
    const e = i === DOWN ? Math.pow(u, 1.5) : A.ease(u);
    return {
      hand: [Game.lerp(a.hand[0], b.hand[0], e), Game.lerp(a.hand[1], b.hand[1], e)],
      shaft: Game.lerp(a.shaft, b.shaft, e), lean: Game.lerp(a.lean, b.lean, e), dip: Game.lerp(a.dip, b.dip, e),
    };
  }
  const GRIP_R = 1.3, GRIP_L = 1.14; // his hands up the shaft from the blade, working

  // ---- Arms -----------------------------------------------------------------
  // An elbow is a hinge: the upper arm turns at the shoulder so the elbow
  // points where it is told (the pole), and the forearm only folds
  // forward about the upper arm's own crosswise axis. The hand turns at
  // the wrist: holding the hoe, the shaft runs through the fist.
  const sub = function (a, b) { return V(a[0] - b[0], a[1] - b[1], a[2] - b[2]); };
  const mirrorX = function (v, s) { return V(v.x * s, v.y, v.z); };
  // The left arm's, at rest; the right's are their mirror.
  const ARM_UP = sub(J.elbow, J.shoulder), ARM_LOW = sub(WRIST, J.elbow), HAND = sub(FIST, WRIST);
  const GRIP_V = V(GRIP[0], GRIP[1], GRIP[2]);
  const OBLIQUE = 0.65; // radians: how far a shaft may slant across his fist
  // Bends an arm (torso frame) so the wrist reaches `wrist`, the elbow
  // towards `pole` (js/models/walker.js).
  function bendArm(arm, fore, s, wrist, pole) { return WK().bendArm(body(), arm, fore, s, wrist, pole); }

  // Puts an arm's fist at `fist` (torso frame). `along` (unit, or null):
  // the shaft it holds, from the blade towards the hands, to turn the
  // hand onto by `hold` (0..1). A hand never lets go to turn round: its
  // grip always runs up the shaft (a fist the other way round would mean
  // a wrist turned half round, or a flip from one frame to the next).
  function placeArm(P, n, s, fist, pole, along, hold) {
    const arm = P["arm" + n], fore = P["fore" + n], hand = P["hand" + n];
    const off = mirrorX(HAND, s), grip0 = GRIP_V, low = mirrorX(ARM_LOW, s).normalize();
    let wrist = fist.clone().sub(off), r = null, turn = new THREE.Quaternion();
    for (let k = 0; k < 4; k++) {
      r = bendArm(arm, fore, s, wrist, pole);
      // The hand as it would hang (in line with the forearm), and as it
      // must be to hold the shaft (the grip along it, the rest of the
      // hand as near in line as it can).
      turn.copy(r.q);
      if (along && hold > 0) {
        // A fist holds a shaft slanting across the palm, up to OBLIQUE
        // from square: the wrist turns only for what's past that.
        const n = grip0.clone().applyQuaternion(r.q), a = Math.acos(Game.clamp(n.dot(along), -1, 1));
        if (a > OBLIQUE) {
          const axis = n.clone().cross(along);
          if (axis.lengthSq() < 1e-10) axis.copy(r.f).cross(n);
          turn.premultiply(new THREE.Quaternion().setFromAxisAngle(axis.normalize(), (a - OBLIQUE) * hold));
        }
      }
      wrist = fist.clone().sub(off.clone().applyQuaternion(turn));
    }
    r = bendArm(arm, fore, s, wrist, pole);
    hand.quaternion.copy(r.q.clone().invert().multiply(turn));
  }

  // ---- The hoe ------------------------------------------------------------------
  const SHAFT = 1.38; // the shaft's length, from the blade
  // Whether a point (torso frame) is in his body, or within `margin` of it.
  function inBody(p, margin) {
    const y = p.y + J.torso[1];
    if (y > TORSO[0].at[1] || y < TORSO[TORSO.length - 1].at[1]) return false;
    let i = 0;
    while (TORSO[i + 1].at[1] > y) i++;
    const a = TORSO[i], b = TORSO[i + 1], u = (a.at[1] - y) / (a.at[1] - b.at[1]);
    const w = Game.lerp(a.w, b.w, u) + margin, h = Game.lerp(a.h, b.h, u) + margin, cz = Game.lerp(a.at[2], b.at[2], u) - J.torso[2];
    return (p.x / w) * (p.x / w) + ((p.z - cz) / h) * ((p.z - cz) / h) < 1;
  }
  // Its turn for a shaft running `up` (from the blade to the hands), the
  // blade's flat across `side` (the blade points along -z, square to both).
  const hoeTurn = function (up, side) {
    const y = up.clone().normalize(), x = side.clone().addScaledVector(y, -side.dot(y)).normalize();
    return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, x.clone().cross(y)));
  };

  const weights = function (s) { return WK().weights(s); };
  // Seconds for one whole cycle of what he is doing (for the lab's sheets).
  Game.farmerCycle = function (s) { return s.working && Math.abs(s.speed) < 0.035 ? WORK_FOR : 1 / WK().cadence(Math.abs(s.speed)); };
  // Which hands are on the hoe (for dev/rig-check.js).
  // How far the left hand has gone from his side to the shaft, for how far
  // he is into work: there from 0.9 on.
  function leftGrip(work) { return A.ease(Game.clamp(work / 0.9, 0, 1)); }
  Game.farmerHolds = function (s, rig) {
    return { R: true, L: (rig && rig.leftOnShaft != null ? rig.leftOnShaft : leftGrip(weights(s).work)) > 0.999 };
  };

  Game.farmerPose = function (rig, s) {
    const P = rig.parts, rest = rig.rest, W = weights(s);
    const v = Math.abs(s.speed), moving = W.moving, run = W.run;
    const wStand = W.stand, wWork = W.work, wWalk = W.walk, wRun = W.running;
    const swing = Math.cos(TAU * s.phase); // +1: left foot ahead, right hand ahead
    const st = stroke(s.workT, s.settle);
    const breathe = Math.sin(s.t * 1.7);

    // ---- Feet first: where they go says how low the hips must be ----
    const hit = WK().hitOf(s);
    WK().legs(rig, s, 0.025 * wRun + (0.02 + 0.04 * st.dip) * wWork + hit.sink);

    // ---- The body ----
    // (A blow bends and turns the chest before the hands and hoe are
    // placed, so all he holds follows it; the arms' own reaction is left
    // to free-handed walkers, as his are full.)
    const lean = (0.03 + 0.008 * breathe) * wStand + 0.07 * wWalk + 0.13 * wRun + st.lean * wWork + hit.lean; // running: a slight lean from the ankles, not a stoop
    P.torso.position.set(rest.torso.x + hit.shiftX, rest.torso.y, rest.torso.z);
    P.torso.rotation.set(lean, 0.1 * swing * moving - 0.1 * wWork + hit.yaw, hit.roll, "YXZ");
    P.hips.updateMatrix();
    P.torso.updateMatrix();
    const torsoM = P.hips.matrix.clone().multiply(P.torso.matrix); // torso frame -> rig space
    const toTorso = torsoM.clone().invert();
    const fromT = function (x, y, z) { return V(x, y, z).applyMatrix4(torsoM); };
    const dirT = function (x, y, z) { return V(x, y, z).transformDirection(torsoM); };

    // ---- Ways of holding the hoe (rig space): where the right hand holds
    // it, the hoe's turn, how far up the shaft; where the left hand goes
    // (on the shaft, or free), and which way each elbow points (torso
    // frame). The blade's flat runs across him (side +x) except running.
    // Carried (walking, running), the hoe is wherever a relaxed fist at
    // the end of that arm holds it, turned `twist` round the forearm: it
    // swings with the arm ----
    const carried = function (fist, pole, twist, side) {
      const at = fist.clone().applyMatrix4(toTorso);
      let wrist = at.clone().sub(mirrorX(HAND, -1)), r = null;
      for (let k = 0; k < 2; k++) {
        r = bendArm(P.armR, P.foreR, -1, wrist, pole.clone().normalize());
        wrist = at.clone().sub(mirrorX(HAND, -1).applyQuaternion(r.q));
      }
      const grip = GRIP_V.clone().applyQuaternion(r.q).applyAxisAngle(r.f, twist);
      return hoeTurn(grip.transformDirection(torsoM), side);
    };
    const ways = [];
    if (wStand > 0) { // planted by his right foot, his hand on it like a staff, the left hanging
      const blade = V(-0.32, 0, 0.22), hand = V(-0.28, 1.05 + 0.006 * breathe, 0.25);
      ways.push({ w: wStand, hand: hand, q: hoeTurn(hand.clone().sub(blade), V(1, 0, 0)), g: hand.distanceTo(blade),
        left: 0, free: fromT(0.32, -0.215, 0.03), poleR: V(-0.3, -0.3, -1), poleL: V(0.6, 0, -1) });
    }
    if (wWork > 0) {
      const a = st.shaft;
      ways.push({ w: wWork, hand: V(0.02, st.hand[0], st.hand[1] + 0.02), q: hoeTurn(V(0, -Math.sin(a), -Math.cos(a)), V(1, 0, 0)), g: GRIP_R,
        left: 1, free: fromT(0.32, -0.215, 0.03), poleR: V(-1, -0.4, -0.3), poleL: V(1.3, -0.4, -0.2) });
    }
    if (wWalk > 0) { // upright at his side like a staff, out clear of his legs; the left arm swinging
      const hand = fromT(-0.32, -0.02, 0.2 + 0.05 * swing), poleR = V(-0.3, -0.2, -1);
      ways.push({ w: wWalk, hand: hand, q: carried(hand, poleR, 0, dirT(1, 0, 0)), g: 0.9,
        left: 0, free: fromT(0.335, -0.21 + 0.035 * Math.max(0, -swing), 0.03 - 0.15 * swing), poleR: poleR, poleL: V(0.2, 0, -1) });
    }
    if (wRun > 0) { // arms pumping; the hoe held near level at his side, handle ahead, the blade trailing
      const hand = fromT(-0.3, 0.02 + 0.05 * Math.max(0, swing), 0.1 + 0.17 * swing), poleR = V(-0.2, -0.2, -1);
      ways.push({ w: wRun, hand: hand, q: hoeTurn(dirT(0, 0.3 + 0.08 * swing, 1), dirT(-1, 0, 0)), g: 0.8,
        left: 0, free: fromT(0.28, 0.02 + 0.05 * Math.max(0, -swing), 0.1 - 0.17 * swing), poleR: poleR, poleL: V(0.2, -0.2, -1) });
    }
    // Talking, his free hand helps a little (as the peasants': talkPose,
    // js/models/peasant.js); not while both are at the hoe.
    const talk = (s.talkNow || 0) * wStand;
    if (talk > 0.01) {
      const up = talk * Game.smoothstep(-0.35, 0.6, Math.sin(s.t * 1.25)), beat = Math.sin(s.t * 4.4);
      const f = ways[0];
      f.free.lerp(fromT(0.27, -0.03 + 0.04 * beat, 0.3), up);
      f.poleL.lerp(V(0.5, -0.6, -1), up);
    }
    // Blended: the turns as turns, and the hands' places (what the arms
    // reach for; the blade swings round the hand as the hoe turns).
    const hand = V(0, 0, 0), free = V(0, 0, 0), poleR = V(0, 0, 0), poleL = V(0, 0, 0);
    let q = null, g = 0, left = 0, sum = 0;
    ways.forEach(function (k) {
      sum += k.w;
      if (!q) q = k.q.clone(); else q.slerp(k.q, k.w / sum);
      hand.addScaledVector(k.hand, k.w); free.addScaledVector(k.free, k.w);
      poleR.addScaledVector(k.poleR, k.w); poleL.addScaledVector(k.poleL, k.w);
      g += k.g * k.w; left += k.left * k.w;
    });
    const up = V(0, 1, 0).applyQuaternion(q);
    // The blade may bite the soil, hoeing, but not go through the ground:
    // the shaft slides up through his hand instead.
    {
      const tip = V(0, 0.01, -0.13).applyQuaternion(q), low = Math.min(0, tip.y) - up.y * g + hand.y;
      const bx = hand.x - up.x * g, bz = hand.z - up.z * g;
      const floor = (s.ground ? s.ground(bx, bz) : 0) - 0.03 * wWork;
      if (low < floor) g -= (floor - low) / Math.max(up.y, 0.3);
    }
    // Nor may the end above his hand go into him: it slides on through,
    // just as far as it must (found by halving).
    const clear = function (gg) {
      return !inBody(hand.clone().addScaledVector(up, SHAFT - gg).applyMatrix4(toTorso), 0.03) &&
        !inBody(hand.clone().addScaledVector(up, (SHAFT - gg) / 2).applyMatrix4(toTorso), 0.03);
    };
    if (!clear(g)) {
      let lo = g, hi = SHAFT - 0.02;
      for (let k = 0; k < 12; k++) { const m = (lo + hi) / 2; if (clear(m)) hi = m; else lo = m; }
      g = hi;
    }
    P.hoe.quaternion.copy(q);
    P.hoe.position.copy(hand).addScaledVector(up, -g);
    // (Measured from the right hand, not the blade: when the shaft slides
    // through his hands, both hands stay where they are.)
    const leftOn = hand.clone().addScaledVector(up, GRIP_L - GRIP_R);
    // The left hand is on the shaft for the last fifth of the way into
    // work, and eases between it and his side before that.
    left = Math.min(leftGrip(left), A.ease(s.grip));
    rig.leftOnShaft = left;
    // (Between his side and the shaft, the hand goes round his belly, not
    // through it.)
    const leftHand = free.clone().lerp(leftOn, left).add(dirT(0.1, 0.03, 0.14).multiplyScalar(4 * left * (1 - left)));

    // ---- Arms: the right fist on the hoe, the left where it is wanted ----
    const upT = up.clone().transformDirection(toTorso);
    placeArm(P, "R", -1, hand.clone().applyMatrix4(toTorso), poleR.normalize(), upT, 1);
    poleL.x += 1.2 * left * (1 - left) + 6 * wWork * (1 - wWork); // (the elbow out, as the hand goes round him)
    placeArm(P, "L", 1, leftHand.applyMatrix4(toTorso), poleL.normalize(), upT, left * left);

    // ---- Head: turned by `look`, nodding to where he looks ----
    const nod = 0.04 * wStand + 0.03 * wWalk + 0.06 * wRun + (0.55 + 0.1 * st.dip) * wWork; // running: eyes ahead, the head level
    P.head.rotation.set(nod - (lean - hit.lean) + hit.headX, s.lookNow + hit.headY, hit.headZ, "YXZ");
    const said = s.talkNow || 0;
    WK().talkHead(rig, said, (s.listenNow || 0) * (1 - said) * (1 - wWork), s.t);

    WK().cloth(rig, body());
  };

})();
