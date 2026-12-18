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
    // forward (clothOverLegs, below).
    H(0, -0.15, 0.018, 0.232, 0.186), // 4
    H(0, -0.3, 0.017, 0.25, 0.204),   // 5
    H(0, -0.44, 0.016, 0.266, 0.222), // 6 hem
  ];
  // His left arm; the right is its mirror. The upper arm from deep in the
  // body over the shoulder's cap to the elbow, ending inside the rolled
  // cuff; the forearm from up inside the sleeve, through the cuff, to the
  // wrist.
  const UPPER = [
    H(0.1, 0.43, -0.006, 0.056, 0.06),   // 0 inside the body
    H(0.21, 0.455, -0.008, 0.08, 0.082), // 1 the shoulder's cap
    H(0.28, 0.22, -0.02, 0.068, 0.07),   // 2 elbow
    H(0.285, 0.185, -0.02, 0.058, 0.06), // 3 inside the cuff
  ];
  const FORE = [
    H(0.278, 0.26, -0.018, 0.056, 0.058), // 0 inside the sleeve
    H(0.284, 0.205, -0.019, 0.078, 0.08), // 1 the sleeve rolled back to the elbow
    H(0.288, 0.168, -0.016, 0.078, 0.08), // 2
    H(0.289, 0.16, -0.015, 0.058, 0.056), // 3 the forearm, out from under it
    H(0.3, -0.058, 0.025, 0.04, 0.026),   // 4 the sleeve's end, at the wrist (the fist goes up inside it)
  ];
  // The fist (the player's own, Game.drawFist in js/held.js): its centre.
  // The hand turns at the wrist; at rest the fist grips fore and aft
  // (GRIP), square to the forearm.
  const FIST = [0.3, HIP - 0.095, 0.028]; // (its wrist end 1.4 cm up inside the sleeve)
  const WRIST = [0.3, HIP - 0.058, 0.025];
  const GRIP = [0, 0, 1];
  // His left leg: the thigh ends inside the shin's knee; the shin goes
  // down inside the shoe.
  const THIGH = [
    R(0.085, 0.95, 0, 0.09, 0.094),
    R(0.1, 0.74, 0.008, 0.086, 0.09),
    R(0.1, 0.56, 0.014, 0.07, 0.074),
    R(0.1, 0.47, 0.012, 0.062, 0.066),
    R(0.1, 0.43, 0.01, 0.056, 0.06),
  ];
  const SHIN = [
    R(0.1, 0.54, 0.012, 0.052, 0.056),  // inside the thigh
    R(0.1, 0.47, 0.012, 0.064, 0.068),  // knee
    R(0.1, 0.36, -0.012, 0.066, 0.075), // calf
    R(0.1, 0.1, 0.002, 0.043, 0.047),   // ankle
    R(0.1, 0.06, 0.002, 0.041, 0.045),  // inside the shoe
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

  // ---- Wat's pictures -----------------------------------------------------
  const COTE = ["earth", 0.31];
  // The body: linen shirt at the neck, a green patch high on his right
  // back, the cloth bunched over the belt at the bottom.
  tex("watTorso", 128, 112, function (w, h) {
    const c = cloth(COTE[0], COTE[1], w, h, 100), at = ringAt(TORSO), along = yAlong(TORSO);
    return function (x, row) {
      const k = at(row, h), y = along(row, h) - HIP, a = fromFront(x, w, TURN, SIDES), side = Math.abs(a);
      if (k < 0.75 && side < 0.45 - k * 0.3) return ["pale", 0.42 - k * 0.1]; // shirt at the neck
      if (k < 0.2) return [COTE[0], COTE[1] - 0.16];                             // the neckline
      const dx = (a - 2.5) * w / TAU, dy = (k - 2.35) * 40; // the patch
      if (Math.abs(dx) < 9 && Math.abs(dy) < 10) {
        if (Math.abs(dx) > 7.5 || Math.abs(dy) > 8.5) return (x + row) % 3 ? ["moss", 0.42] : ["soot", 0.6]; // stitched edge
        return ["moss", 0.46];
      }
      const v = c(x, row, 0.7);
      if (y < 0.16) v[1] -= 0.18 * Math.min(1, (0.16 - y) / 0.05); // bunched over the belt
      return v;
    };
  });
  // The skirt: the belt with its buckle, gathered folds under it, mud and
  // a dark hem at the bottom.
  tex("watSkirt", 128, 112, function (w, h) {
    const c = cloth(COTE[0], COTE[1], w, h, 101), pleat = noise(w, h, 18, 1, 106), along = yAlong(SKIRT);
    return function (x, row) {
      const y = along(row, h) - HIP, a = fromFront(x, w, TURN, SIDES), side = Math.abs(a);
      if (y > 0.045 && y < 0.1) { // the belt, a buckle at the front
        const edge = y > 0.094 || y < 0.051;
        if (side < 0.09) return edge || side > 0.07 ? ["iron", 0.7] : ["iron", 0.25];
        return ["wood", edge ? (y > 0.07 ? 0.36 : 0.1) : 0.2];
      }
      if (y < -0.425) return [COTE[0], COTE[1] - 0.2]; // hem
      if (y < -0.33 && hash(x >> 2, row >> 1, 4) < (-0.33 - y) * 6) return ["mud", 0.34];
      const v = c(x, row, 0.7);
      if (y < 0.045) { // gathered folds, deepest under the belt
        const p = pleat(x, row), deep = Math.max(0, 1 - (0.045 - y) / 0.45);
        v[1] += (p > 0.64 ? -0.2 * (0.4 + deep) : p < 0.3 ? 0.06 : 0) - (y > 0.02 ? 0.1 : 0);
      }
      return v;
    };
  });
  // The sleeve, bunched towards the elbow.
  tex("watUpper", 64, 96, function (w, h) {
    const c = cloth(COTE[0], COTE[1], w, h, 109), bend = noise(w, h, 4, 12, 110), along = yAlong(UPPER);
    return function (x, row) {
      const y = along(row, h) - HIP, v = c(x, row, 0.4), near = Game.clamp((0.36 - y) / 0.14, 0, 1);
      v[1] += bend(x, row) > 0.6 ? -0.18 * near : 0;
      return v;
    };
  });
  // The forearm: the coat's sleeve up inside, rolled back to the elbow
  // in a white linen roll; below it his linen undershirt's sleeve, down
  // to the wrist (greyer than the roll, creased, a worn hem). Only the
  // hand shows skin: bare forearms read, from behind, as flat patches of
  // an odd colour, not as arms.
  tex("watFore", 64, 128, function (w, h) {
    const c = cloth(COTE[0], COTE[1], w, h, 111), shirt = cloth("pale", 0.24, w, h, 112), at = ringAt(FORE);
    return function (x, row) {
      const k = at(row, h);
      if (k < 0.85) return c(x, row, 0.4);
      if (k < 2) return ["pale", Math.floor((k - 0.85) * 9) % 3 === 0 ? 0.22 : 0.4]; // the roll
      if (k < 3) return ["pale", 0.2]; // the roll's underside
      const v = shirt(x, row, 0.5);
      if (k < 3.12) v[1] -= 0.08; // in the shadow of the roll
      else if (k > 3.9) v[1] -= 0.08; // the hem
      return v;
    };
  });
  // Hose: the thigh; the shin with a garter under the knee.
  tex("watThigh", 32, 96, function (w, h) {
    const c = cloth("bark", 0.32, w, h, 40);
    return function (x, row) { return c(x, row, 0.3); };
  });
  tex("watShin", 32, 96, function (w, h) {
    const c = cloth("bark", 0.32, w, h, 41), along = yAlong(SHIN);
    return function (x, row) {
      const y = along(row, h);
      if (y > 0.4 && y < 0.44) return ["wood", y > 0.435 ? 0.32 : y < 0.405 ? 0.08 : 0.18];
      const v = c(x, row, 0.3);
      if (y < 0.2 && (row + (x >> 2)) % 7 === 0) v[1] -= 0.12; // bagging at the ankle
      return v;
    };
  });
  tex("watSkin", 32, 64, function (w, h) {
    const n = noise(w, h, 4, 6, 50);
    return function (x, y) { return ["skin", 0.38 + (n(x, y) - 0.5) * 0.05]; }; // in the shadow of the head
  });
  // A turnshoe, heel (row 0) to toe; the sole round the bottom.
  tex("watShoe", 64, 32, function (w, h) {
    return function (x, y) {
      const a = x / w * TAU, s = Math.sin(a);
      if (s < -0.6) return ["soot", 0.4];
      if (s < -0.42) return ["wood", 0.08]; // the welt
      if (y === 8 && Math.cos(a) > 0.6) return ["wood", 0.12];
      return ["wood", 0.24 + (s > 0.5 ? 0.05 : 0)];
    };
  });
  tex("watPouch", 16, 16, function (w, h) {
    return function (x, y) { return ["wood", y < 4 ? 0.32 : 0.2]; };
  });

  // The head: eight sides, the face painted on, few and plain. Rings
  // from the crown down.
  // The one corner at the front of a ring pushed out by `by` (a share
  // of its depth): a hard wedge of a nose, two flat faces and a ridge,
  // out of the head itself. Steep enough that the smooth lighting
  // keeps the ridge sharp.
  const nose = function (by) {
    return function (a) { return Math.abs(Math.sin(a) - 1) < 1e-6 ? 1 + by : 1; };
  };
  // A block of a head: a flat top, straight sides, a hard jaw; the nose
  // a wedge on the front corner, one straight slope from the brow.
  const HEAD = [
    R(0, 0.262, -0.01, 0.072, 0.082),  // 0 the flat of the crown
    R(0, 0.24, -0.006, 0.099, 0.113),  // 1 its edge
    R(0, 0.17, 0.0, 0.1, 0.114),       // 2 brow
    R(0, 0.145, 0.001, 0.099, 0.112),  // 3 eyes: the bridge of the nose
    R(0, 0.095, 0.004, 0.095, 0.107),  // 4 the tip of the nose
    R(0, 0.066, 0.006, 0.088, 0.1),    // 5 jaw
    R(0, 0.022, 0.016, 0.056, 0.07),   // 6 chin
  ];
  HEAD[2].shape = nose(0.08);  // its root, under the brow
  HEAD[3].shape = nose(0.2);
  HEAD[4].shape = nose(0.32);  // the tip, then straight back in
  tex("watHead", 96, 64, function (w, h) {
    const n = noise(w, h, 6, 4, 110), m = noise(w, h, 12, 8, 111), at = ringAt(HEAD);
    return function (x, row) {
      const k = at(row, h), i = Math.min(Math.floor(k), HEAD.length - 2);
      const y = Game.lerp(HEAD[i].at[1], HEAD[i + 1].at[1], k - i), a = fromFront(x, w), side = Math.abs(a);
      const cheeks = side > 0.25 && side < 0.6 && y > 0.085 && y < 0.135 ? 0.06 : 0;
      // Lit from above: darker down the face, darkest under the brim.
      const skin = ["skin", 0.44 + (n(x, row) - 0.5) * 0.05 + cheeks - (side > 1.2 ? 0.08 : 0) - (y < 0.09 ? 0.04 : 0)];
      // Dark hair, cropped: over the top and round behind the ears.
      const line = 0.205 + (side > 0.6 ? -0.02 : 0) + Math.floor(m(x, row) * 3) * 0.006;
      if (y > line || (side > 1.3 && y > 0.075)) return ["bark", 0.2 + (m(x, row) - 0.5) * 0.12];
      if (side > 1.3) return skin;
      const eye = side > 0.26 && side < 0.66;
      if (y > 0.163 && y < 0.172 && eye) return ["bark", 0.1];                   // brows
      // The eyes, sunk in the shadow of the brow: a dark socket, and in it
      // only a glint of the eye.
      if (y > 0.133 && y <= 0.163 && side > 0.21 && side < 0.71) {
        if (side > 0.37 && side < 0.54 && y > 0.144 && y < 0.155) return ["soot", 0.3];
        return ["skin", y > 0.14 && eye ? 0.16 : 0.26];
      }
      // The nose: light down its ridge, shade down the side away from the
      // sun, a shadow under it.
      if (y > 0.088 && y < 0.096 && side < 0.22) return ["skin", 0.2];
      if (y >= 0.096 && y < 0.165 && side < 0.09) return ["skin", 0.52];
      if (y >= 0.096 && y < 0.15 && a < -0.12 && a > -0.36) return ["skin", 0.3];
      if (y > 0.064 && y < 0.071 && side < 0.2) return ["skin", 0.18];           // mouth
      if (y < 0.085 && side < 1.0 && m(x, row) > 0.62) return ["skin", 0.36];    // a few days' stubble
      return skin;
    };
  });

  // For js/models/peasant.js: the villagers are built on Wat's body, so
  // they can share his motion later; his painting helpers too.
  Game.farmerKit = {
    hash: hash, noise: noise, fromFront: fromFront, tex: tex, cloth: cloth, ringAt: ringAt, yAlong: yAlong,
    HIP: HIP, SIDES: SIDES, TURN: TURN, TORSO: TORSO, SKIRT: SKIRT, UPPER: UPPER, FORE: FORE,
    THIGH: THIGH, SHIN: SHIN, J: J, FIST: FIST, WRIST: WRIST, HEAD: HEAD, nose: nose,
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

  Game.defineRig("farmer", {
    label: "Farmer (Wat)", labRadius: 3, labTargetY: 0.95, crease: 35,
    labSpeeds: [["Stand", 0], ["Walk", 1.3], ["Run", 4]],
    labAct: "Work",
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
        // The head, and on it the straw hat: a flat brim, a straight crown.
        b.at(0, HIP + 0.6, 0.022, 0, function () {
          const k = 1.08; // the head a little big, as on a stocky man
          // (The rings run from the crown down: the end, under the chin,
          // is capped in the neck's skin; the head's own picture would put
          // the hair there, a black line under the chin.)
          b.loft("watHead", HEAD.map(function (r) { return Object.assign(R(0, r.at[1] * k, r.at[2] * k, r.w * k, r.h * k), { shape: r.shape }); }), 8, { fit: true, start: true, end: "watSkin" });
          b.lathe("strawHat", [
            [0.215, -0.032], [0.13, 0.004],
            [0.118, 0.098], [0.06, 0.108],
          ].map(function (p) { return [p[0] * k, p[1] * k]; }), 8, { y: 0.236 * k, z: -0.006, cap: "strawHat", bottom: true });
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
        // The hand turns at the wrist: the fist, straight out of the
        // sleeve, its wrist end up inside it, so no gap opens as it turns.
        r.part("hand" + n, "fore" + n, at3(WRIST, s), function (b) {
          // The fist: wrist end up, the back of the hand out, the thumb
          // forward; its pictures (the player's paler hand) darkened.
          b.at(s * FIST[0], FIST[1], FIST[2], { x: -Math.PI / 2, y: -s * Math.PI / 2 }, function () {
            b.tinted(0.68, function () { Game.drawFist(b, -s, true); });
          });
        });
        r.part("thigh" + n, "hips", at3(J.hip, s), function (b) {
          b.loft("watThigh", mirror(THIGH, s), 6, { fit: true, start: true, end: true });
        });
        r.part("shin" + n, "thigh" + n, at3(J.knee, s), function (b) {
          b.loft("watShin", mirror(SHIN, s), 6, { fit: true, start: true, end: true });
        });
        r.part("foot" + n, "shin" + n, at3(J.ankle, s), function (b) {
          const x = s * 0.1; // a turnshoe, round the bottom of the leg
          b.loft("watShoe", [
            R(x, 0.048, -0.078, 0.03, 0.03),
            R(x, 0.056, -0.058, 0.053, 0.056),
            R(x, 0.05, 0.05, 0.057, 0.05),
            R(x + s * 0.004, 0.036, 0.145, 0.047, 0.035),
            R(x + s * 0.008, 0.028, 0.195, 0.022, 0.02),
          ], 6, { fit: true, start: true, end: true });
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
  const LOOK_MAX = 1.1;     // radians the head turns either way (63 degrees)
  const RUN_FROM = 2.2, RUN_BY = 1.4; // m/s: walk turns to run between these
  // Running, each foot is down for this much of a stride: short, with
  // both feet off the ground between steps, so a step on the ground is
  // short too and he runs tall, not in a crouching lunge.
  const RUN_DUTY = 0.3;

  Game.farmerState = function () {
    return {
      speed: 0,       // m/s, set by whoever moves him
      working: false, // set: hoe the ground while standing
      look: 0,        // set: head turned this far, + to his left
      ground: null,   // optional function (x, z) -> ground height, rig-local
      phase: 0, workT: 0, work: 0, settle: 1, grip: 0, lookNow: 0, t: 0,
    };
  };

  // Stride length (one cycle, both feet) at a speed: short enough that
  // his legs reach the ground without the hips dropping much (they can't
  // stretch). Running, he goes faster by quicker steps more than longer
  // ones: the legs have to stay under the skirt.
  // Under SLOW he steps at the same pace as at SLOW, the steps shorter:
  // starting off or coming to a stop, the feet still keep to the ground.
  const SLOW = 0.7;
  const strideAt = function (v) {
    const k = Math.max(v, SLOW);
    return (0.75 + 0.27 * Math.min(k, 2) + 0.35 * Math.max(0, k - 2)) * Math.min(1, v / SLOW);
  };
  const cadence = function (v) { return Math.max(v, SLOW) / strideAt(Math.max(v, SLOW)); }; // strides a second

  // Moves him on by dt seconds. Returns the feet ("L", "R") that came
  // down in this step, for footfall sounds.
  Game.farmerStep = function (s, dt) {
    const v = Math.abs(s.speed), moving = Game.clamp(v / 0.7, 0, 1);
    const run = Game.clamp((v - RUN_FROM) / RUN_BY, 0, 1), duty = Game.lerp(0.62, RUN_DUTY, run);
    const before = s.phase;
    s.t += dt;
    // A foot on the ground is where its step says it should be by now, or
    // the step is hurried along until it is: setting off, the foot he
    // stood on came down when he wasn't moving, and would otherwise be
    // dragged far behind him before its heel even began to lift, his
    // legs splayed, his hips sinking and the skirt pushed out.
    let hurry = 0;
    if (s.feet && moving > 0) {
      const stride = strideAt(v), lands = STEP_AT + stride * duty / 2;
      s.feet.forEach(function (f, i) {
        const u = A.wrap(s.phase + i * 0.5);
        if (f.down && u < duty) hurry = Math.max(hurry, Game.clamp((lands - stride * u - f.flat - 0.02) / 0.04, 0, 1));
      });
    }
    // (Not while he is still leaving off hoeing: the swing of the hoe
    // coming down to rest goes with the step, and mustn't be rushed.)
    s.phase += cadence(v) * dt * (1 + 2.5 * hurry * (1 - s.work));
    // Hoeing: he takes it up at a steady pace and leaves it quickly (he
    // may be running away). Whenever he isn't at it, the stroke settles
    // back to the blade in the soil, so the hoe never has to turn the
    // long way round from wherever it was to how he carries it.
    const hoeing = s.working && moving < 0.05;
    if (hoeing && s.work < 0.01) s.workT = 0; // a fresh start, from the blade in the soil
    s.work = A.approach(s.work, hoeing ? 1 : 0, hoeing ? 1.4 : 1.6, dt);
    s.settle = A.approach(s.settle, hoeing ? 0 : 1, 1.7, dt);
    // The left hand takes the shaft, and the strokes start once it has it;
    // leaving off, it lets go at once, as the hoe comes down to rest.
    s.grip = A.approach(s.grip, hoeing && s.work > 0.5 ? 1 : 0, 1.5, dt);
    if (hoeing && s.grip >= 1) s.workT += dt / WORK_FOR;
    s.lookNow = A.follow(s.lookNow, Game.clamp(s.look, -LOOK_MAX, LOOK_MAX), 5, dt);
    const landed = [];
    if (moving > 0.3) {
      // A foot lands when its own phase passes 0 (left) or 0.5 (right).
      if (Math.floor(s.phase) > Math.floor(before)) landed.push("L");
      if (Math.floor(s.phase + 0.5) > Math.floor(before + 0.5)) landed.push("R");
    }
    s.duty = duty;
    stepFeet(s, dt, v, moving, run, duty);
    return landed;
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
  const L_UP = ARM_UP.length(), L_LOW = ARM_LOW.length();
  const GRIP_V = V(GRIP[0], GRIP[1], GRIP[2]);
  const OBLIQUE = 0.65; // radians: how far a shaft may slant across his fist
  // The turn that takes the frame (a, b) onto (c, d): a onto c exactly,
  // b as near d as it can go.
  const frame = function (a, b) {
    const x = a.clone().normalize(), y = b.clone().addScaledVector(x, -b.dot(x)).normalize();
    return new THREE.Matrix4().makeBasis(x, y, x.clone().cross(y));
  };
  const turnOnto = function (a, b, c, d) {
    return new THREE.Quaternion().setFromRotationMatrix(frame(c, d).multiply(frame(a, b).transpose()));
  };

  // Bends an arm (torso frame) so the wrist reaches `wrist`, the elbow
  // towards `pole`. Returns the forearm's turn and direction.
  function bendArm(arm, fore, s, wrist, pole) {
    const S = arm.position;
    const up = mirrorX(ARM_UP, s).normalize(), low = mirrorX(ARM_LOW, s).normalize();
    const hinge0 = V(-1, 0, 0).addScaledVector(up, up.x).normalize(); // folds the forearm forward
    const to = wrist.clone().sub(S), far = Math.max(to.length(), 1e-6);
    const d = Game.clamp(far, Math.abs(L_UP - L_LOW) + 1e-3, L_UP + L_LOW - 1e-3);
    const dir = to.multiplyScalar(1 / far);
    const pp = pole.clone().addScaledVector(dir, -pole.dot(dir));
    if (pp.lengthSq() < 1e-8) pp.set(0, 0, -1).addScaledVector(dir, -dir.z);
    pp.normalize();
    const a = Math.acos(Game.clamp((L_UP * L_UP + d * d - L_LOW * L_LOW) / (2 * L_UP * d), -1, 1));
    const u = dir.clone().multiplyScalar(Math.cos(a)).addScaledVector(pp, Math.sin(a));
    arm.quaternion.copy(turnOnto(up, hinge0, u, pp.clone().cross(dir)));
    const f = dir.clone().multiplyScalar(d).sub(u.clone().multiplyScalar(L_UP)).normalize();
    fore.quaternion.setFromUnitVectors(low, f.clone().applyQuaternion(arm.quaternion.clone().invert()));
    return { q: arm.quaternion.clone().multiply(fore.quaternion), f: f };
  }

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

  // ---- Legs -------------------------------------------------------------------
  const LEG_UP = Math.hypot(J.knee[1] - J.hip[1], J.knee[2] - J.hip[2]);
  const LEG_LOW = Math.hypot(J.ankle[1] - J.knee[1], J.ankle[2] - J.knee[2]);
  const REST_THIGH = Math.atan2(-(J.knee[2] - J.hip[2]), -(J.knee[1] - J.hip[1]));
  const REST_SHIN = Math.atan2(-(J.ankle[2] - J.knee[2]), -(J.ankle[1] - J.knee[1]));
  // The ankle's height; how far ahead of it, and how high, the toe the
  // foot rolls over as the heel lifts.
  const ANKLE = J.ankle[1], BALL = 0.18, BALL_Y = 0.006, HEEL = 0.075;
  // The ankle for a foot whose ball is at z on the ground, the heel
  // lifted by `pitch` (it rolls over the ball, which stays put).
  function roll(z, pitch) {
    const c = Math.cos(pitch), sn = Math.sin(pitch), up = ANKLE - BALL_Y;
    return { y: up * c + BALL * sn - up, z: z + BALL + up * sn - BALL * c, pitch: pitch };
  }
  // The feet are kept in the state (s.feet), moved on by farmerStep: a
  // foot on the ground stays where it is as the ground goes back under
  // him (he walks on the spot; whoever moves him moves the ground), so it
  // never skates, however his speed changes; a foot moves only in the
  // air. Standing, the same steps (no longer than they need be) take
  // each foot where it should stand: into the stance for hoeing, say.
  // Each foot: ankle height above rest (y), ahead (z), pitch (+: toes
  // down), and `flat`, where the ankle would be with the foot flat.
  const STEP_AT = -0.03; // his steps are centred a little behind his hips
  function stepFeet(s, dt, v, moving, run, duty) {
    const half = strideAt(v) * duty / 2, swingT = (1 - duty) / cadence(v);
    const lift = Game.lerp(0.075, 0.18, run) * moving, lifts = 0.5 * (1 - 0.4 * run) * moving;
    const home = [Game.lerp(0.03, 0.2, s.work), Game.lerp(-0.02, -0.14, s.work)]; // where each stands
    if (!s.feet) s.feet = home.map(function (z) { return { y: 0, z: z, pitch: 0, flat: z, down: true }; });
    s.feet.forEach(function (f, i) {
      const u = A.wrap(s.phase + i * 0.5);
      if (u < duty) { // on the ground
        // (Landed where the swing ended, some of this frame ago.)
        if (!f.down) { f.down = true; f.flat = (f.to != null ? f.to : f.z) - v * u / cadence(v) + v * dt; }
        f.flat -= v * dt;
        const r = roll(f.flat, lifts * A.ease((u / duty - 0.62) / 0.38));
        f.y = r.y; f.z = r.z; f.pitch = r.pitch;
        return;
      }
      if (f.down) { // leaving the ground: from where the step on the ground ends
        f.down = false;
        f.to = null;
        // (Where it was at the very moment it left: some of this frame
        // has gone by since, which the swing below makes up.)
        f.flat -= v * dt;
        f.from = { flat: f.flat + v * swingT * (u - duty) / (1 - duty), pitch: lifts };
      }
      // Through the air to a long step ahead (or to where it stands),
      // leaving and landing at the ground's speed, so the toe doesn't
      // skid as it leaves nor the heel as it lands.
      // (Running, the foot leaves and lands slower than the ground goes,
      // or it would kick far back and reach far ahead, a lunge; it's in
      // the air as it changes, so it doesn't skid.)
      const w = (u - duty) / (1 - duty), w2 = w * w, w3 = w2 * w, m = -v * swingT * Game.lerp(1, 0.45, run);
      // Where it lands: chosen as it goes, then held for the last of the
      // step, so a change of pace can't drag it along as it comes down.
      if (w < 0.6 || f.to == null) f.to = half + Game.lerp(home[i], STEP_AT, moving);
      const to = f.to, from = f.from;
      // (The track is the toe's, as on the ground, and the foot turns about
      // the toe as the heel comes down: so the toe peels off the ground
      // where it was, rather than being swept along it.)
      const zt = (2 * w3 - 3 * w2 + 1) * from.flat + (w3 - 2 * w2 + w) * m + (3 * w2 - 2 * w3) * to + (w3 - w2) * m;
      const up = Math.max(lift, Math.min(0.05, Math.abs(to - from.flat) * 0.6)); // a step, not a slide
      const r = roll(zt, from.pitch * (1 - A.ease(w / 0.45)));
      // Toe up a little, to land heel first (turned about the heel, so the
      // heel doesn't dip to the ground before the foot lands).
      const toeUp = 0.06 * moving * A.hump(Game.clamp((w - 0.45) / 0.55, 0, 1));
      // (Its height falls steeply at the end: the foot is set down on its
      // spot, not skimmed along the ground into it.)
      // Running, the foot is highest early on (the heel kicked up behind,
      // the leg folding), before the knee leads it forward.
      const wy = Math.pow(w, Game.lerp(1, 0.7, run));
      f.z = r.z; f.y = r.y + up * Math.pow(A.hump(wy), 0.6) + HEEL * Math.sin(toeUp);
      f.pitch = r.pitch - toeUp;
    });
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

  // How much of each way of being.
  function weights(s) {
    const v = Math.abs(s.speed), moving = Game.clamp(v / 0.7, 0, 1);
    const run = Game.clamp((v - RUN_FROM) / RUN_BY, 0, 1), work = s.work, rest = 1 - work;
    return { moving: moving, run: run, work: work, stand: rest * (1 - moving), walk: rest * moving * (1 - run), running: rest * moving * run };
  }
  // Seconds for one whole cycle of what he is doing (for the lab's sheets).
  Game.farmerCycle = function (s) { return s.working && Math.abs(s.speed) < 0.035 ? WORK_FOR : 1 / cadence(Math.abs(s.speed)); };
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
    const p = s.phase, duty = s.duty || Game.lerp(0.62, RUN_DUTY, run);
    const swing = Math.cos(TAU * p); // +1: left foot ahead, right hand ahead
    const st = stroke(s.workT, s.settle);
    const breathe = Math.sin(s.t * 1.7);

    // ---- Feet first: where they go says how low the hips must be ----
    // Walking, the hips rise and fall by themselves (they drop to let the
    // feet reach); running, they dip as each foot takes his weight.
    const bob = -0.03 * run * Math.cos(2 * TAU * (p - duty / 2)) * moving;
    let sink = 0.025 * wRun + (0.02 + 0.04 * st.dip) * wWork;
    if (!s.feet) stepFeet(s, 0, v, moving, run, duty);
    const feet = s.feet.map(function (f, i) {
      const ground = s.ground ? s.ground(J.ankle[0] * (i ? -1 : 1), f.z) : 0;
      return { y: J.ankle[1] + f.y + ground, z: f.z, pitch: f.pitch };
    });
    // A leg can't stretch: drop the hips until both feet are in reach.
    const most = (LEG_UP + LEG_LOW) * 0.997;
    feet.forEach(function (f) {
      const hy = J.hip[1] + bob - sink, dz = f.z;
      if (Math.abs(dz) < most) sink += Math.max(0, hy - (f.y + Math.sqrt(most * most - dz * dz)));
    });
    P.hips.position.set(rest.hips.x, rest.hips.y + bob - sink, rest.hips.z);
    P.hips.rotation.y = -0.08 * swing * moving;
    feet.forEach(function (f, i) {
      const n = i ? "R" : "L";
      const leg = A.reach([J.hip[1] + bob - sink, 0], [f.y, f.z], LEG_UP, LEG_LOW, 1, 1);
      const thigh = leg.upper - REST_THIGH, shin = leg.lower - REST_SHIN;
      // (Turned back against the hips' swing, so a planted foot stays
      // pointing where it was put.)
      P["thigh" + n].rotation.set(thigh, -P.hips.rotation.y, 0, "YXZ");
      P["shin" + n].rotation.x = shin - thigh;
      P["foot" + n].rotation.x = f.pitch - shin;
    });

    // ---- The body ----
    const lean = (0.03 + 0.008 * breathe) * wStand + 0.07 * wWalk + 0.13 * wRun + st.lean * wWork; // running: a slight lean from the ankles, not a stoop
    P.torso.rotation.set(lean, 0.1 * swing * moving - 0.1 * wWork, 0, "YXZ");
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
    P.head.rotation.set(nod - lean, s.lookNow, 0, "YXZ");

    clothOverLegs(rig);
  };

  // The skirt drapes over his legs, as cloth does: below the belt, every
  // corner of it is moved out, straight away from the middle of him,
  // far enough that the faces either side of it clear the legs. A stiff
  // tube of a skirt would let one knee or the other through at every
  // stride; moving only the corner nearest a knee would let it through
  // the flat face beside that corner.
  const SKIRT_TOP = HIP + 0.04 - J.hips[1]; // below this, in the hips' frame
  const AXIS_Z = 0.018;
  const CLEAR = 1 / Math.cos(Math.PI / SIDES); // a corner this far out keeps its faces clear
  const legBalls = []; // [x, y, z, r] down each leg, in the hips' frame
  function clothOverLegs(rig) {
    const P = rig.parts;
    let mesh = rig.skirt;
    if (!mesh) {
      P.hips.children.forEach(function (m) { if (m.userData.texture === "watSkirt") mesh = m; });
      if (!mesh) return;
      mesh.userData.rest = mesh.geometry.attributes.position.array.slice();
      // Each corner answers for the cloth up to the rings above and below
      // it: a knee between two rings pushes out both.
      const ys = SKIRT.map(function (r) { return r.at[1] - J.hips[1]; }), rest = mesh.userData.rest, span = [];
      for (let i = 0; i < rest.length; i += 3) {
        let k = 0;
        while (k < ys.length - 1 && Math.abs(ys[k] - rest[i + 1]) > Math.abs(ys[k + 1] - rest[i + 1])) k++;
        span.push(k + 1 < ys.length ? ys[k + 1] : ys[k], k > 0 ? ys[k - 1] : ys[k]);
      }
      mesh.userData.span = span;
      mesh.frustumCulled = false; // it grows a little past its first bounds
      rig.skirt = mesh;
    }
    // Each leg as balls along the thigh and shin, a little fatter than
    // they are (cloth doesn't cling).
    legBalls.length = 0;
    ["L", "R"].forEach(function (n) {
      const t = P["thigh" + n], sh = P["shin" + n];
      t.updateMatrix(); sh.updateMatrix();
      const hip = t.position.clone();
      const knee = sub(J.knee, J.hip).applyMatrix4(t.matrix);
      const ankle = sub(J.ankle, J.knee).applyMatrix4(sh.matrix).applyMatrix4(t.matrix);
      for (let j = 0; j <= 10; j++) {
        const a = hip.clone().lerp(knee, j / 10);
        legBalls.push([a.x, a.y, a.z - AXIS_Z, 0.1 - 0.025 * j / 10]);
      }
      for (let j = 1; j <= 8; j++) {
        const a = knee.clone().lerp(ankle, j / 8);
        legBalls.push([a.x, a.y, a.z - AXIS_Z, 0.076 - 0.02 * j / 8]);
      }
    });
    const rest = mesh.userData.rest, span = mesh.userData.span, pos = mesh.geometry.attributes.position, out = pos.array;
    for (let i = 0; i < rest.length; i += 3) {
      const lo = span[i / 3 * 2], hi = span[i / 3 * 2 + 1];
      const x = rest[i], y = rest[i + 1], z = rest[i + 2];
      out[i] = x; out[i + 1] = y; out[i + 2] = z;
      if (y > SKIRT_TOP) continue;
      const dz = z - AXIS_Z, rho = Math.hypot(x, dz);
      if (rho < 1e-4) continue;
      const nx = x / rho, nz = dz / rho;
      // How far out the legs reach in this corner's direction, anywhere
      // between the rings either side, made enough for the faces beside.
      let need = rho;
      for (let k = 0; k < legBalls.length; k++) {
        const b = legBalls[k];
        if (b[1] - b[3] >= hi || b[1] + b[3] <= lo) continue;
        need = Math.max(need, (b[0] * nx + b[2] * nz + b[3] + 0.02) * CLEAR); // (slack: each face is two triangles)
      }
      if (need > rho) { out[i] = nx * need; out[i + 2] = AXIS_Z + nz * need; }
    }
    pos.needsUpdate = true;
  }
})();
