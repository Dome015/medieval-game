// ------------------------------------------------------------------
// Villagers: the peasants of the towns and villages, about 1300-1350,
// central Europe. Built on the farmer's body (js/models/farmer.js), part
// for part and joint for joint, so they can take his motion later; only
// their build, faces, hair and clothes differ. Not animated yet: they
// stand at rest.
//
//   dev/model-lab.html?model=rig-peasant1 ... rig-peasant10
//
// What they wear, from the pictures of the time (the Sachsenspiegel
// picture books, the Codex Manesse, the Luttrell Psalter, the Wenceslas
// Bible, the Tacuinum Sanitatis):
//  - Men: a linen shirt and braies under a woollen cote, belted, to the
//    knee for work or the calf for the old and better off; hose to the
//    thigh, gartered; turnshoes. On the head a gugel (hood and shoulder
//    cape in one, its crown drawn to a point), a linen coif
//    tied under the chin, a felt cap or a straw hat. In summer field
//    work, shirt and braies alone.
//  - Women: a linen smock under an ankle-length woollen kirtle, long
//    sleeved and girdled, hitched up or the sleeves turned back for
//    work, often an apron. A married woman covers her hair: a veil with
//    a wimple round the throat, or the German Gebende (a linen band under
//    the chin with a stiff round fillet on the head), or a plain kerchief
//    knotted at the nape for work. A girl goes bareheaded, her hair in
//    braids.
//  - Colours: undyed wool (browns, greys) most of all; woad blue, madder
//    red and weld greens and yellows, never bright; linen undyed or
//    bleached.
//
// Shape and painting as the farmer: PS1 style, few sides, every piece
// its own capped loft, pictures painted to fit. Headwear is a shell
// round the head, its front pulled in behind the face so the face
// shows through. Check with &holes.
// ------------------------------------------------------------------
(function () {
  "use strict";
  const K = Game.farmerKit;
  const V = function (x, y, z) { return new THREE.Vector3(x, y, z); };
  const R = function (x, y, z, w, h) { return { at: [x, y, z], w: w, h: h }; };
  const TAU = Math.PI * 2, HIP = K.HIP, SIDES = K.SIDES, TURN = K.TURN, J = K.J;
  const H = function (x, y, z, w, h) { return R(x, y + HIP, z, w, h); };
  const mirror = function (rings, s, k) {
    return rings.map(function (r) { return R(s * r.at[0], r.at[1], r.at[2], r.w * (k || 1), r.h * (k || 1)); });
  };
  const at3 = function (p, s) { return [s * p[0], p[1], p[2]]; };
  const tex = K.tex, cloth = K.cloth, fromFront = K.fromFront, ringAt = K.ringAt, yAlong = K.yAlong, hash = K.hash, noise = K.noise;
  // A plain texture by metres (for lathes: a felt cap; pleated, a fillet).
  function plain(name, ramp, v, seed, pleats) {
    Game.defineTexture(name, 64, 64, { metres: [0.4, 0.4], blend: true }, function () {
      const n = noise(64, 64, 6, 6, seed || 1);
      return function (x, y) {
        let t = v + (n(x, y) - 0.5) * 0.08 + (hash(x, y, seed || 1) - 0.5) * 0.03;
        if (pleats) t += x % 4 === 0 ? -0.1 : x % 4 === 1 ? 0.04 : 0;
        return [ramp, t];
      };
    });
  }

  // ---- Bodies ----------------------------------------------------------------
  // A man's body is Wat's, fuller or leaner at the belly; a woman's is
  // narrower in the shoulders, with a bust and a waist. Rings from the
  // neck down. The shoulders slope from the neck to the shoulder's point
  // and the arm carries on from under it, so the line runs on into the
  // sleeve: the body's sides below the shoulder are inside the arm.
  function torsoOf(P) {
    if (P.woman) return [
      H(0, 0.585, 0.012, 0.056, 0.054),  // 0 neck (inside the neck piece)
      H(0, 0.56, 0.004, 0.11, 0.08),     // 1 the slope of the shoulders
      H(0, 0.505, -0.004, 0.172, 0.1),   // 2 the shoulder's point
      H(0, 0.43, 0.004, 0.176, 0.118),   // 3 under the arms
      Object.assign(H(0, 0.34, 0.022, 0.17, 0.132), { shape: bust(1.16) }), // 4 the bust
      H(0, 0.24, 0.012, 0.152, 0.11),    // 5 under it
      H(0, 0.16, 0.012, 0.142, 0.104),   // 6 the waist
      H(0, 0.1, 0.014, 0.136, 0.098),    // 7 into the skirt
    ];
    const g = P.girth || 1;
    return [
      H(0, 0.59, 0.012, 0.066, 0.062),           // 0 neck (inside the neck piece)
      H(0, 0.565, 0.002, 0.135, 0.095),          // 1 the slope of the shoulders
      H(0, 0.515, -0.006, 0.205 * (1 + (g - 1) * 0.4), 0.125), // 2 the shoulder's point
      H(0, 0.44, -0.002, 0.214 * (1 + (g - 1) * 0.6), 0.145 * g), // 3 under the arms
      H(0, 0.27, 0.026 + (g - 1) * 0.12, 0.214 * g, 0.163 * g),  // 4 belly
      H(0, 0.16, 0.024 + (g - 1) * 0.12, 0.21 * g, 0.16 * g),    // 5 over the belt
      H(0, 0.1, 0.02 + (g - 1) * 0.1, 0.194 * g, 0.15 * g),      // 6 its lower edge, just over the skirt
    ];
  }
  // The bust: the front corners of an eight-sided ring pushed forward.
  function bust(f) {
    return function (a) { const s = Math.sin(a); return s > 0.9 ? f : s > 0.3 ? 1 + (f - 1) * 0.35 : 1; };
  }
  // The arm, left side (x > 0), hanging easy: the upper arm from deep in
  // the body under the shoulder's slope to the elbow, the forearm from up
  // inside it to the wrist, the hand from up inside the sleeve. The
  // joints (J) stay the farmer's; the arm lies a little inside them, a
  // body's width from the hips and skirt.
  function armOf(P) {
    const W = P.woman, g = W ? 1 : P.girth || 1;
    const x = W ? 0.89 : 1 + (g - 1) * 0.5, t = W ? 0.86 : 1 + (g - 1) * 0.6; // across, thickness
    const A = function (ax, y, z, w, h) { return H(ax * x, y, z, w * t, h * t); };
    const rolled = P.sleeves === "rolled";
    const upper = [
      A(0.09, 0.505, -0.008, 0.05, 0.05),     // 0 inside the body
      A(0.19, 0.455, -0.01, 0.062, 0.066),    // 1 the shoulder, under its point
      A(0.238, 0.32, -0.016, 0.056, 0.058),   // 2 the upper arm
      A(0.256, 0.215, -0.02, rolled ? 0.056 : 0.05, rolled ? 0.057 : 0.052), // 3 elbow
      A(0.258, 0.18, -0.02, rolled ? 0.05 : 0.046, rolled ? 0.051 : 0.048),  // 4 its end (inside the forearm's top)
    ];
    const fore = rolled ? [
      A(0.252, 0.25, -0.019, 0.044, 0.046),   // 0 inside the sleeve
      A(0.258, 0.205, -0.019, 0.06, 0.06),    // 1 the sleeve rolled back to the elbow
      A(0.261, 0.17, -0.017, 0.06, 0.06),     // 2
      A(0.262, 0.16, -0.016, 0.048, 0.048),   // 3 the forearm, out from under it
      A(0.27, -0.045, 0.018, 0.036, 0.03),    // 4 the wrist (the hand goes up inside it)
    ] : [
      A(0.252, 0.25, -0.019, 0.042, 0.044),   // 0 inside the upper sleeve
      A(0.258, 0.17, -0.019, 0.048, 0.05),    // 1 out from under it at the elbow
      A(0.264, 0.06, -0.006, 0.046, 0.043),   // 2 the forearm
      A(0.27, -0.035, 0.016, 0.04, 0.034),    // 3 the cuff
      A(0.27, -0.05, 0.02, 0.039, 0.033),     // 4 its edge (the hand goes up inside it)
    ];
    // The hand, hanging open, palm to the thigh, the fingers a little
    // curled; the thumb forward.
    const hk = W ? 0.9 : 1, hx = 0.27 * x;
    const B = function (dx, y, z, w, h) { return H(hx + dx * hk, -0.03 + (y + 0.03) * hk, z, w * hk, h * hk); };
    const hand = [
      B(0, -0.02, 0.02, 0.026, 0.02),          // 0 up inside the sleeve
      B(0, -0.07, 0.022, 0.028, 0.019),        // 1 the wrist
      B(-0.002, -0.105, 0.026, 0.042, 0.019),  // 2 the palm
      B(-0.004, -0.15, 0.03, 0.044, 0.015),    // 3 the knuckles
      B(-0.01, -0.192, 0.036, 0.037, 0.012),   // 4 the fingers, curling in
      B(-0.017, -0.215, 0.04, 0.026, 0.009),   // 5 their tips
    ];
    const thumb = [ // along the front edge of the palm, on its inner side
      B(-0.012, -0.082, 0.05, 0.012, 0.011),
      B(-0.016, -0.112, 0.07, 0.011, 0.01),
      B(-0.02, -0.136, 0.074, 0.008, 0.008),
    ];
    return { upper: upper, fore: fore, hand: hand, thumb: thumb };
  }
  // A turnshoe round the foot of the leg (x: the leg's line): low, close
  // to the foot, its sole flat on the ground, the toe a little pointed.
  function shoeOf(P, x, s) {
    const f = P.woman ? 0.9 : 1;
    // Eight-sided, flat on top, bottom and sides: each ring's sole on
    // the ground (y = 0.924 h).
    const S = function (dx, z, w, h) { return R(x + s * dx, 0.924 * h + 0.002, z * f, w * f, h); };
    return [
      S(0, -0.07, 0.024, 0.03),     // the back of the heel
      S(0, -0.055, 0.037, 0.052),   // the heel, up round the ankle
      S(0.002, 0.03, 0.041, 0.04),  // the instep
      S(0.006, 0.1, 0.042, 0.025),  // the ball of the foot
      S(0.01, 0.15, 0.032, 0.018),  // the toes
      S(0.012, 0.172, 0.013, 0.011), // the point
    ];
  }
  // The skirt of the cote or kirtle, from up inside the body to the hem:
  // to the knee, the calf, or the ankle.
  function skirtOf(P) {
    const g = P.woman ? 1 : P.girth || 1;
    const top = P.woman ? [
      // (up inside the body, clear of its lower edge)
      H(0, 0.24, 0.016, 0.128, 0.094), H(0, 0.12, 0.016, 0.152, 0.114), H(0, 0.04, 0.018, 0.185, 0.145), H(0, 0.0, 0.018, 0.205, 0.16),
    ] : K.SKIRT.slice(0, 4).map(function (r) { return R(0, r.at[1], r.at[2] + (g - 1) * 0.1, r.w * g, r.h * g); });
    const hem = { knee: -0.44, calf: -0.62, ankle: -0.8 }[P.length || "knee"];
    const out = top.slice();
    const n = Math.max(2, Math.round(-hem / 0.15)), w0 = top[3].w, h0 = top[3].h;
    for (let i = 1; i <= n; i++) {
      const t = i / n, flare = P.woman ? 0.1 : 0.06 + (P.length === "knee" ? 0 : 0.01);
      out.push(H(0, hem * t, 0.018 - 0.002 * t, w0 + flare * t * (1 + 0.15 * (g - 1)), h0 + flare * 1.05 * t));
    }
    return out;
  }
  // The linen smock showing under a hitched-up kirtle.
  // The thigh: the farmer's, its top lower and slimmer, well inside the
  // skirt at the hips (its corners showed through behind).
  const THIGH = [
    R(0.088, 0.925, 0, 0.074, 0.078),
    R(0.1, 0.74, 0.008, 0.086, 0.09),
    R(0.1, 0.56, 0.014, 0.07, 0.074),
    R(0.1, 0.47, 0.012, 0.062, 0.066),
    R(0.1, 0.43, 0.01, 0.056, 0.06),
  ];
  // The shin: the farmer's, slimmer at the ankle, so the shoe closes round it.
  const SHIN = [
    R(0.1, 0.54, 0.012, 0.052, 0.056),  // inside the thigh
    R(0.1, 0.47, 0.012, 0.064, 0.068),  // knee
    R(0.1, 0.36, -0.012, 0.064, 0.072), // calf
    R(0.1, 0.1, 0.0, 0.036, 0.04),      // ankle
    R(0.1, 0.05, 0.0, 0.031, 0.033),    // inside the shoe
  ];
  const SMOCK = [H(0, -0.45, 0.016, 0.24, 0.2), H(0, -0.6, 0.016, 0.262, 0.222), H(0, -0.8, 0.016, 0.275, 0.24)];

  // Where the front of the skirt is, x across at height y (over the
  // hips): its eight-sided rings have a flat front and flat sides, and
  // flat faces slanting between them.
  function skirtRing(S, y) {
    let i = 0;
    while (i < S.length - 2 && S[i + 1].at[1] - HIP > y) i++;
    const a = S[i], b = S[i + 1], t = Game.clamp((a.at[1] - HIP - y) / (a.at[1] - b.at[1]), 0, 1);
    return { z: Game.lerp(a.at[2], b.at[2], t), w: Game.lerp(a.w, b.w, t), h: Game.lerp(a.h, b.h, t) };
  }
  const C1 = Math.cos(Math.PI / 8), C3 = Math.cos(3 * Math.PI / 8);
  function onSkirt(S, x, y) {
    const r = skirtRing(S, y), ax = Math.abs(x);
    if (ax <= C3 * r.w) return r.z + C1 * r.h;
    return r.z + C1 * r.h - (ax - C3 * r.w) / ((C1 - C3) * r.w) * (C1 - C3) * r.h;
  }
  // How far round (about y) the skirt's face there is turned.
  function skirtFacing(S, x, y) {
    const r = skirtRing(S, y);
    if (Math.abs(x) <= C3 * r.w) return 0;
    return Math.sign(x) * Math.atan2(r.h, r.w);
  }

  // ---- Heads ---------------------------------------------------------------
  // A block of a head, in profile one wedge: the forehead slopes
  // forward in a straight line to the tip of the nose, the face runs
  // straight back from there to the foot of the chin, and the jaw's
  // underside goes flat back to the neck. k: the head's size, jaw: how
  // broad the jaw, nose: how far its tip stands out.
  // The profile: how far forward the front of each ring comes (metres,
  // before k), from the crown down; null keeps the ring's own round.
  // Low-poly: every outline straight, no run of rings bending round a
  // curve. Seen from the front the sides go straight down from the
  // crown's bevel to the cheekbones, then in a straight line to the chin;
  // in profile the back of the head is upright, then cut in one plane to
  // the nape, and the face is the wedge above.
  // Each ring: its height, half width, the back of it and the front of
  // it (z, metres before k); "line" puts it on the straight line between
  // the rings either side of the run it is in.
  const HEADB = [
    { y: 0.262, w: 0.072, back: -0.088, front: 0.072 },   // 0 the flat of the crown
    { y: 0.24, w: 0.1, back: -0.115, front: 0.098 },      // 1 its edge: the forehead starts back here
    { y: 0.17, w: 0.1, back: -0.115, front: "line" },     // 2 brow
    { y: 0.145, w: 0.1, back: -0.115, front: "line" },    // 3 eyes
    { y: 0.095, w: 0.1, back: -0.115, front: 0.13 },      // 4 the tip of the nose (P.nose), the cheekbones
    { y: 0.07, w: "line", back: "line", front: "line" },  // 5 on the straight lines from there to the chin
    { y: 0.045, w: 0.07, back: -0.063, front: 0.087 },    // 6 the foot of the chin
    // 7 under the jaw: its cap is the jaw's underside, flat back to the
    // neck (every ring on one upright line, below, keeps it level).
    { y: 0.04, w: 0.052, back: -0.038, front: 0.062 },
  ];
  // The front corner takes the profile; the corners either side follow
  // it halfway, so the face is a broad plane, not a ridge down the middle.
  const faceShape = function (f) {
    const d = 1 + (f - 1) * 0.5;
    return function (a) { const s = Math.sin(a); return s > 0.99 ? f : s > 0.7 ? d : 1; };
  };
  // The face is drawn out a little below the brow: everything under
  // FACE_FROM goes FACE_LONG times as far down from it. Pictures and the
  // shells' openings are worked out in the head's own heights (faceY
  // undoes it), so they stay where they were on it.
  const FACE_FROM = 0.17, FACE_LONG = 1.12;
  const longer = function (y) { return y < FACE_FROM ? FACE_FROM - (FACE_FROM - y) * FACE_LONG : y; };
  const faceY = function (y) { return y < FACE_FROM ? FACE_FROM - (FACE_FROM - y) / FACE_LONG : y; };
  function headOf(P) {
    const k = P.headK, jaw = P.jaw || 1, CENTRE = 0.006;
    // The rings' final sizes: the nose, the jaw (narrower or broader from
    // the mouth down, and shallower or deeper), then the "line" rings put
    // on their straight lines.
    const R0 = HEADB.map(function (r, i) {
      const o = Object.assign({}, r);
      if (i === 4) o.front = 0.122 + (P.nose || 0.3) * 0.03; // a longer or shorter nose
      if (i >= 6) {
        const hk = (1 + jaw) / 2;
        o.w *= jaw;
        o.back = CENTRE + (o.back - CENTRE) * hk;
        o.front = CENTRE + (o.front - CENTRE) * hk;
      }
      return o;
    });
    const onLine = function (i, key, a, b) {
      R0[i][key] = Game.lerp(R0[a][key], R0[b][key], (R0[a].y - R0[i].y) / (R0[a].y - R0[b].y));
    };
    onLine(2, "front", 1, 4); onLine(3, "front", 1, 4);
    ["w", "back", "front"].forEach(function (key) { onLine(5, key, 4, 6); });
    // Every ring centred on one upright line (CENTRE ahead): a loft tilts
    // each ring to follow its line, and on a line that wanders forward
    // and back the tilt moves the front corners up and down, bending the
    // straight profile from the nose to the chin. The front corner is
    // pushed out to the ring's front (the corners either side halfway).
    return R0.map(function (r) {
      const depth = CENTRE - r.back;
      const ring = R(0, longer(r.y) * k, CENTRE * k, r.w * k, depth * k);
      ring.shape = faceShape((r.front - CENTRE) / depth);
      ring.plain = ring.shape; // (for shells over it)
      return ring;
    });
  }
  // A shell round the head (hood, coif, veil...): the head's rings grown,
  // and over `open` (the y range of the face, unscaled) the front
  // corners drawn back inside the head, so the face shows. `more`: rings
  // that carry on below (throat, cape, drape), in head space.
  function shellOf(P, grow, add, open, more, from, to) {
    const k = P.headK, out = [], head = headOf(P);
    head.forEach(function (r, i) {
      if (i < (from || 0) || i > (to == null ? head.length - 1 : to)) return;
      const w = r.w * grow + add, h = r.h * grow + add, y = faceY(r.at[1] / k);
      const ring = R(0, r.at[1] + (i === 0 ? add * 0.8 : 0), r.at[2], w, h);
      if (open && y <= open[0] && y >= open[1]) {
        const f = 0.84 * r.h / h;
        ring.shape = function (a) { const s = Math.sin(a); return s > 0.99 ? f : s > 0.7 ? f * 0.97 : 1; };
      } else ring.shape = i >= 5 ? r.shape : r.plain; // down to the chin, the face's own shape
      out.push(ring);
    });
    return out.concat(more || []);
  }
  // The gugel's hood in one piece: from its point, up and behind the
  // crown, round the head and the face, closed under the chin, its neck
  // tucked down into the body (the cape is painted on the shoulders).
  function hoodRings(P) {
    const k = P.headK, pt = P.point || 1;
    return [
      R(0, (0.3 + 0.02 * pt) * k, (-0.07 - 0.06 * pt) * k, 0.012, 0.012),
      R(0, 0.288 * k, -0.045 * k, 0.07 * k, 0.085 * k),
    ].concat(shellOf(P, 1.16, 0.008, [0.15, 0.042], [
      R(0, -0.035, 0.004, 0.088, 0.095), R(0, -0.075, -0.008, 0.085, 0.08),
    ], 1));
  }
  // Open in front: a drape hanging behind (a veil), its front corners
  // tucked away inside the body.
  const openFront = function (f, d) { return function (a) { const s = Math.sin(a); return s > 0.99 ? f : s > 0.7 ? d : 1; }; };

  // ---- Pictures ---------------------------------------------------------------
  // Painted as close as the hands (js/textures.js, "fistTop"): about
  // half a centimetre a pixel, and the cloth has its make painted in:
  // the twill, a thicker thread, folds with a lit edge, seams and their
  // stitches, turned hems, laces, buttons. Over-garments that lie on the
  // body (the gugel's shoulder cape, a hood worn down, the veil's fall
  // down the back) are painted on it, not built.
  //
  // Woollen cloth seen close.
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
  const round = function (a, a0, w) {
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
  // Where a gugel's cape ends, height over the hips (lower at front and back).
  const capeY = function (a) { return 0.3 - 0.018 * Math.cos(2 * a); };
  // The cape over cloth at height y: its own cloth, a turned hem with
  // stitches, and below it the shadow it casts. null where it isn't.
  function capeOver(P, cape, x, row, y, a, dy, under) {
    const e = y - capeY(a);
    if (e < -2 * dy) return null;
    if (e < 0) return [under[0], under[1] - 0.14]; // its shadow
    const v = cape(x, row, 0.9);
    if (e < 2 * dy) v[1] -= 0.12;                                   // the hem
    else if (e < 3.2 * dy && x % 3 === 0) v[1] += 0.07;             // its stitches
    return v;
  }

  function paint(P) {
    const id = P.id, C = P.cote, HEADR = headOf(P);
    const T = torsoOf(P), S = skirtOf(P), ARM = armOf(P);
    const body = P.shirtOnly ? ["pale", 0.36] : C;
    // ---- The body -------------------------------------------------------
    tex(id + "Torso", 192, 128, function (w, h) {
      const c = wool(body[0], body[1], w, h, P.seed, { weave: P.shirtOnly ? 0.6 : 1 });
      const shirt = wool("pale", 0.38, w, h, P.seed + 40, { weave: 0.5, folds: 18 });
      const cape = P.gugel ? wool(P.hood[0], P.hood[1], w, h, P.seed + 30, { folds: 22 }) : null;
      const veil = P.headwear === "veil" ? wool("pale", P.linen, w, h, P.seed + 31, { folds: 9, weave: 0.4 }) : null;
      const bib = P.bib ? leather(P.bib[0], P.bib[1], w, h, P.seed + 41) : null;
      const at = ringAt(T), along = yAlong(T);
      const dy = (along(0, h) - along(h - 1, h)) / h;
      return function (x, row) {
        const k = at(row, h), y = along(row, h) - HIP, a = fromFront(x, w, TURN, SIDES), side = Math.abs(a);
        const back = Math.PI - side; // 0 down the middle of the back
        // The neckline, and the shirt or smock inside it.
        const cut = P.woman ? 0.95 - 0.35 * Math.min(1, side / 1.6) : 0.72 - 0.25 * Math.min(1, side / 1.6);
        if (k < cut) {
          const v = shirt(x, row, 0.4);
          if (k > cut - 0.1) v[1] -= 0.08; // its own hem, just showing
          return v;
        }
        // The hood worn down, lying on the back of the neck and shoulders.
        if (P.gugel === "down" && back < 0.75 && y > 0.36) {
          const top = 0.56 - back * back * 0.14, low = 0.36 + back * 0.12;
          if (y < top && y > low) {
            const v = cape(x * 2, row, 1.2);
            v[1] -= 0.06 + (top - y) * 0.35;                              // deeper into the bag of it
            if (top - y < 2 * dy) v[1] -= 0.12;                           // the rim of its face opening
            if (y - low < 2 * dy) v[1] -= 0.08;                           // its point, below
            return v;
          }
          if (y < low && low - y < 2 * dy) { const v = y > capeY(a) ? cape(x, row, 0.9) : [body[0], body[1]]; v[1] -= 0.15; return v; } // its shadow
        }
        // The veil's fall down the back: from the nape over the shoulder
        // blades, its hem curving lower in the middle.
        if (veil && back < 1.2) {
          const half = Math.min(1.05, 0.62 + (0.58 - y) * 2.6), e = back / half, bottom = 0.355 + 0.075 * e * e;
          if (back < half && y > bottom) {
            const v = veil(x, row, 1.1);
            if ((half - back) * w / TAU < 1.5 || y - bottom < 2 * dy) v[1] -= 0.09;  // its hem
            else if ((half - back) * w / TAU < 2.5 && row % 3 === 0) v[1] += 0.05;   // stitched
            return v;
          }
          if (y < bottom && bottom - y < 2.5 * dy && back < half) return [body[0], body[1] - 0.16]; // its shadow
          if (back > half && back - half < 0.06 && y > bottom) return [body[0], body[1] - 0.1];
        }
        if (cape) {
          const v = capeOver(P, cape, x, row, y, a, dy, body);
          if (v) {
            if (back * w / TAU < 0.6) v[1] -= 0.1; // the seam down its back
            return v;
          }
        }
        let v = c(x, row, 0.55)[1];
        const r = body[0];
        // The neck's hem: a band, stitches under it.
        if (k < cut + 0.09) v -= 0.12;
        else if (k < cut + 0.15 && x % 3 === 0) v += 0.06;
        // A man's cote: a slit at the throat, the shirt in it; a brooch.
        if (!P.woman && !P.shirtOnly && y > 0.44) {
          const d = round(a, 0, w);
          if (d < 0.8) return ["pale", 0.24];
          if (d < 1.6) return [r, v - 0.2];
          if (P.brooch && y > 0.52 && y < 0.545 && d < 3) return ["iron", d < 2 && y > 0.528 && y < 0.537 ? 0.15 : 0.75];
        }
        // The shirt's own slit, tied with a string.
        if (P.shirtOnly && y > 0.46) {
          const d = round(a, 0, w);
          if (d < 0.7) return ["skin", P.skin - 0.15];
          if (y < 0.5 && y > 0.43 && d < 2.5 && (row % 3 === 0)) return ["pale", 0.15];
        }
        // A kirtle laced up the front: the smock in the gap, eyelets, the cord.
        if (P.laced && y > 0.17 && y < 0.5) {
          const d = round(a, 0, w);
          if (d < 0.8) return row % 4 === 0 ? ["bark", 0.45] : ["pale", 0.2];
          if (d < 2.2 && row % 4 === 0) return ["soot", 0.4];
          if (d < 2.2) v -= 0.05;
        }
        // Side seams, and one down the back.
        v = seam(round(a, Math.PI / 2, w), row, v);
        v = seam(round(a, -Math.PI / 2, w), row, v);
        if (!P.woman) v = seam(round(a, Math.PI, w), row, v);
        // A leather apron's bib, on straps round the neck.
        if (bib) {
          const d = round(a, 0, w);
          if (y > 0.12 && y < 0.36 && d < 22) {
            const b2 = bib(x, row);
            if (d > 20.5 || y > 0.35 || y < 0.125) b2[1] -= 0.14;                  // its edge
            else if ((d > 18.5 && d < 19.5 || y > 0.335 && y < 0.34) && row % 2 === 0) b2[1] += 0.1; // stitched
            return b2;
          }
          const sd = Math.min(round(a, 0.62, w), round(a, -0.62, w));
          if (y >= 0.36 && sd < 2) return [P.bib[0], P.bib[1] - (sd > 1.2 ? 0.14 : 0.02)];
        }
        // A patch, sewn on with big stitches.
        if (P.patch) {
          const dx = (a - P.patch[0]) * w / TAU, dyy = (y - P.patch[1]) / dy;
          if (Math.abs(dx) < 8 && Math.abs(dyy) < 7) {
            if (Math.abs(dx) > 6.5 || Math.abs(dyy) > 5.5) return (Math.abs(dx) > 6.5 ? row : x) % 2 ? [r, v - 0.2] : ["pale", 0.3];
            return [P.patch[2], P.patch[3] + (hash(x, row, 9) - 0.5) * 0.06 + ((x + row) % 4 < 2 ? 0.02 : -0.02)];
          }
        }
        if (P.woman && k > 3.4 && k < 4.6) v += 0.03 * Math.cos((k - 4) * 3); // the bust caught by light
        if (side > 1.3 && side < 1.85 && y > 0.36 && y < 0.46) v -= 0.06;        // under the arms
        // Bunched over the belt: blousing folds, darker (a man's cote).
        if (y < 0.2 && !P.woman) {
          v -= 0.16 * Math.min(1, (0.2 - y) / 0.07);
          if (row % 5 === 0 && hash(x >> 3, row, 5) > 0.35) v -= 0.07;
        }
        return [r, v];
      };
    });
    // ---- The skirt: belt or girdle, gores, apron, hem, mud ------------------
    tex(id + "Skirt", 192, 192, function (w, h) {
      const c = wool(body[0], body[1], w, h, P.seed + 1, { folds: 18, foldRows: 2, weave: P.shirtOnly ? 0.6 : 1 });
      const apron = P.apron ? wool(P.apron[0], P.apron[1], w, h, P.seed + 2, { folds: 12, weave: 0.5 }) : null;
      const belt = leather("wood", 0.2, w, h, P.seed + 3);
      const along = yAlong(S), dy = (along(0, h) - along(h - 1, h)) / h;
      const hemY = S[S.length - 1].at[1] - HIP;
      return function (x, row) {
        const y = along(row, h) - HIP, a = fromFront(x, w, TURN, SIDES), side = Math.abs(a), front = round(a, 0, w);
        // The belt: a strap with stitched edges, the buckle at the front,
        // its end through a loop and hanging.
        if (!P.woman && !P.shirtOnly) {
          if (y > 0.045 && y < 0.1) {
            if (front < 4.5 && front > 0.5 && (y < 0.052 || y > 0.093 || front > 3.5)) return ["iron", 0.75]; // the buckle's frame
            if (front < 0.8 && y > 0.06 && y < 0.085) return ["iron", 0.6];                                   // its tongue
            const v = belt(x, row);
            if (y < 0.05 || y > 0.095) v[1] -= 0.12;
            else if ((y < 0.056 || y > 0.089) && x % 2 === 0) v[1] += 0.08;
            if (a < -0.02 && a > -0.3 && round(a, -0.2, w) < 0.6) v[1] -= 0.15; // a hole
            return v;
          }
          // the end, hanging from the buckle
          if (a > 0.05 && a < 0.2 && y < 0.045 && y > -0.12) {
            if (y < -0.105) return ["iron", 0.6]; // its strap-end
            const v = belt(x, row);
            if (round(a, 0.125, w) > 1.6) v[1] -= 0.12;
            return v;
          }
        }
        if (P.shirtOnly && y > 0.05 && y < 0.068) return ["pale", row % 2 ? 0.16 : 0.24]; // a twisted cord
        // A woman's girdle: a narrow strap, knotted at the front, a long end.
        if (P.woman && y > 0.058 && y < 0.086) {
          if (front < 2.5) return ["wood", 0.12 + (y > 0.072 ? 0.12 : 0)];
          const v = belt(x, row);
          if (y < 0.062 || y > 0.082) v[1] -= 0.12;
          return v;
        }
        if (P.woman && P.girdleEnd && a > -0.12 && a < 0.02 && y < 0.06 && y > -0.36) {
          if (y < -0.34) return ["iron", 0.55];
          const v = belt(x, row);
          if (round(a, -0.05, w) > 1.3) v[1] -= 0.12;
          return v;
        }
        // The apron: hemmed sides and foot, a band at the waist.
        if (apron && side < 0.74 && y < 0.05 && y > hemY + (P.length === "ankle" ? 0.16 : 0.08)) {
          const v = apron(x, row, 1);
          const edge = Math.min((0.74 - side) * w / TAU, (y - hemY - (P.length === "ankle" ? 0.16 : 0.08)) / dy);
          if (y > 0.02) { v[1] -= 0.05; if (row % 2 === 0 && edge > 1) v[1] += 0.06; }  // the band
          else if (edge < 1.3) v[1] -= 0.12;
          else if (edge < 2.4 && (x + row) % 3 === 0) v[1] += 0.07;
          if (hash(x >> 2, row >> 2, P.seed + 8) < 0.03) v[1] -= 0.12; // a stain
          return v;
        }
        // The cloth: gores sewn in at the front, the sides and the back.
        let v = c(x, row, 0.85)[1];
        if (y < 0.03) {
          v = seam(round(a, 0, w), row, v);
          v = seam(round(a, Math.PI / 2, w), row, v);
          v = seam(round(a, -Math.PI / 2, w), row, v);
          v = seam(round(a, Math.PI, w), row, v);
        }
        if (y < 0.045 && y > -0.05) v -= 0.1 * (y + 0.05) / 0.095; // gathered under the belt
        // The hem: turned twice, stitched; mud splashed up from the road.
        const up = (y - hemY) / dy;
        if (up < 1.2) return [body[0], body[1] - 0.22];
        if (up < 3.2) v -= 0.06;
        else if (up < 4.2 && x % 3 === 0) v += 0.06;
        if (y < hemY + 0.1 && hash(x >> 2, row >> 1, 4 + P.seed) < (hemY + 0.1 - y) * 4) return ["mud", 0.34 + hash(x, row, 3) * 0.08];
        return [body[0], v];
      };
    });
    if (P.hitched) tex(id + "Smock", 96, 48, function (w, h) {
      const c = wool("pale", 0.32, w, h, P.seed + 5, { folds: 16, weave: 0.5 }), along = yAlong(SMOCK);
      return function (x, row) {
        const y = along(row, h) - HIP;
        if (y < -0.785) return ["pale", 0.14];
        if (y < -0.765 && x % 3 === 0) return ["pale", 0.4];
        if (y < -0.72 && hash(x >> 2, row >> 1, 6) < (-0.72 - y) * 4) return ["mud", 0.3 + hash(x, row, 2) * 0.06];
        return c(x, row, 0.9);
      };
    });
    // ---- Sleeves -------------------------------------------------------------
    // Round a sleeve: angle 0 is the front, PI the back, where its seam is.
    const sleeveAngle = function (x, w) { return x / w * TAU; };
    tex(id + "Upper", 64, 96, function (w, h) {
      const c = wool(body[0], body[1], w, h, P.seed + 9, { folds: 8, foldRows: 4 });
      const cape = P.gugel ? wool(P.hood[0], P.hood[1], w, h, P.seed + 33, { folds: 10 }) : null;
      const along = yAlong(ARM.upper), dy = (along(0, h) - along(h - 1, h)) / h;
      return function (x, row) {
        const y = along(row, h) - HIP, ang = sleeveAngle(x, w);
        if (cape) { const v = capeOver(P, cape, x, row, y, Math.PI / 2, dy, body); if (v) return v; }
        let v = c(x, row, 0.6)[1];
        v = seam(round(ang, Math.PI, w), row, v);
        if (y < 0.3 && Math.cos(ang) < -0.3) v += 0.05;                      // worn thin at the elbow
        if (y < 0.29 && row % 4 === 0 && Math.cos(ang) > 0.3) v -= 0.1;      // creased inside it
        return [body[0], v];
      };
    });
    tex(id + "Fore", 64, 128, function (w, h) {
      const c = wool(body[0], body[1], w, h, P.seed + 11, { folds: 8, foldRows: 5 });
      const shirt = wool("pale", 0.36, w, h, P.seed + 12, { folds: 8, weave: 0.5 }), at = ringAt(ARM.fore), along = yAlong(ARM.fore);
      const dy = (along(0, h) - along(h - 1, h)) / h, end = ARM.fore[ARM.fore.length - 1].at[1] - HIP;
      return function (x, row) {
        const k = at(row, h), y = along(row, h) - HIP, ang = sleeveAngle(x, w), d = round(ang, Math.PI, w);
        if (P.sleeves === "rolled") {
          if (k < 0.85) return c(x, row, 0.4);
          if (k < 2) { // the turned-back cuff: rolls of linen
            const roll = (k - 0.85) * 9;
            return ["pale", 0.36 + (roll % 3 < 1 ? -0.14 : roll % 3 < 2 ? 0.05 : -0.02) + (hash(x, row, 7) - 0.5) * 0.04];
          }
          if (k < 2.6) return ["pale", 0.2];
          const v = shirt(x, row, 0.5);
          if (y - end < 2.5 * dy) v[1] -= 0.1; // its hem at the wrist
          return v;
        }
        // Close to the wrist: buttoned up the back seam (the better off), a cuff.
        let v = c(x, row, 0.5)[1];
        const up = (y - end) / dy; // pixels up from the sleeve's end
        if (P.buttons && y < 0.07 && up > 4 && d < 1.6) return row % 3 === 0 ? [P.buttons[0], P.buttons[1]] : [body[0], v - 0.18];
        v = seam(d, row, v);
        if (y > 0.09 && y < 0.17 && row % 9 === 0) v -= 0.12; // creased at the elbow
        if (up < 2) v -= 0.12;                                 // the turned hem
        else if (up < 3 && x % 3 === 0) v += 0.06;
        if (y < 0.02 && hash(x, row, 21) < 0.1) v -= 0.08;     // grubby at the wrist
        return [body[0], v];
      };
    });
    // The hand: the back and palm, knuckles, the fingers apart, nails.
    tex(id + "Hand", 32, 48, function (w, h) {
      const n = noise(w, h, 4, 6, P.seed + 19), at = ringAt(ARM.hand);
      return function (x, row) {
        const k = at(row, h), a = x / w * TAU, side = Math.abs(Math.sin(a)); // 1 on the palm and the back
        let v = P.skin + 0.03 + (n(x, row) - 0.5) * 0.06;
        if (k < 1.05) return ["skin", v - 0.08];                   // in the cuff's shadow
        if (side < 0.6) v -= 0.05;                                 // its edges, in shade
        if (k > 2.8 && k < 3.15 && side > 0.6) v += 0.05;          // the knuckles, lit
        if (k > 3.15 && side > 0.6) {                               // the fingers
          const f = ((Math.cos(a) * 0.5 + 0.5) * 4) % 1;
          if (f < 0.16) v -= 0.14;
          if (k > 4.6) v += 0.04;                                   // the nails
        }
        if (P.old && hash(x, row, 23) < 0.1) v -= 0.06;            // spots of age
        return ["skin", v];
      };
    });
    // ---- Legs ------------------------------------------------------------------
    // Hose: cut on the cross, seamed up the back, gartered under the knee;
    // braies and bare shins on a haymaker.
    tex(id + "Thigh", 48, 96, function (w, h) {
      const c = P.shirtOnly ? wool("pale", 0.32, w, h, P.seed + 13, { folds: 6, foldRows: 5, weave: 0.5 }) : wool(P.hose[0], P.hose[1], w, h, P.seed + 13, { folds: 5, weave: 0.7 });
      const along = yAlong(THIGH);
      return function (x, row) {
        const y = along(row, h), ang = x / w * TAU;
        const v = c(x, row, P.shirtOnly ? 1 : 0.4);
        v[1] = seam(round(ang, 3 * Math.PI / 2, w), row, v[1]);
        if (P.shirtOnly && y < 0.5 && y > 0.48) v[1] -= 0.14; // the braies' drawstring
        return v;
      };
    });
    tex(id + "Shin", 48, 96, function (w, h) {
      const c = wool(P.hose[0], P.hose[1], w, h, P.seed + 14, { folds: 5, foldRows: 6, weave: 0.7 }), along = yAlong(SHIN), n = noise(w, h, 3, 6, P.seed + 15);
      return function (x, row) {
        const y = along(row, h), ang = x / w * TAU, frontD = round(ang, Math.PI / 2, w);
        if (P.bareShins) {
          if (y < 0.16) return ["bark", 0.3 + (row % 4 === 0 ? -0.14 : row % 4 === 1 ? 0.06 : 0)]; // hose rolled round the ankle
          if (y > 0.47) return ["pale", y < 0.485 ? 0.16 : 0.3];                                    // the braies' leg, tied
          return ["skin", P.skin - 0.04 + (n(x, row) - 0.5) * 0.05 - (hash(x, row, 3) < 0.08 ? 0.07 : 0) - (y < 0.22 && hash(x >> 1, row, 5) < 0.3 ? 0.08 : 0)];
        }
        // The garter, its knot and ends at the front.
        if (!P.woman && y > 0.4 && y < 0.44) {
          if (frontD < 2) return ["wood", 0.34];
          return ["wood", y > 0.435 ? 0.32 : y < 0.405 ? 0.08 : 0.2];
        }
        if (!P.woman && y > 0.34 && y < 0.4 && (frontD > 1 && frontD < 2.2)) return ["wood", 0.26];
        const v = c(x, row, 0.4);
        v[1] = seam(round(ang, 3 * Math.PI / 2, w), row, v[1]);
        if (y > 0.44 && y < 0.52 && frontD < 4) v[1] += 0.05;                 // the knee, worn
        if (y < 0.2 && (row + (x >> 2)) % 7 === 0) v[1] -= 0.12;              // wrinkled at the ankle
        if (y < 0.24 && hash(x >> 1, row, 8 + P.seed) < (0.24 - y) * 3) return ["mud", 0.26 + hash(x, row, 2) * 0.1];
        return v;
      };
    });
    tex(id + "Skin", 32, 64, function (w, h) {
      const n = noise(w, h, 4, 6, P.seed + 16);
      return function (x, row) {
        const a = fromFront(x, w), front = Math.abs(a);
        let v = P.skin - 0.06 + (n(x, row) - 0.5) * 0.05;
        if (front < 0.25 && !P.woman && row > h * 0.45 && row < h * 0.6) v += 0.05;  // the larynx
        if (front > 0.4 && front < 0.7) v -= 0.04;                                   // the tendons' hollow
        return ["skin", v];
      };
    });
    // Turnshoes: a sole stitched round, a seam up the vamp, a strap and
    // toggle over the instep, creased at the toes, scuffed and muddy.
    tex(id + "Shoe", 64, 48, function (w, h) {
      const s0 = P.shoes || ["wood", 0.24], n = noise(w, h, 6, 3, P.seed + 17);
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
        if (t > 0.62 && t < 0.66 && s > 0.3) v -= 0.1;                            // creased over the toes
        if (t > 0.85 && hash(x, row, 6) < 0.2) v += 0.1;                           // scuffed toe
        if (s < 0 && hash(x >> 1, row, 9) < 0.35) return ["mud", 0.3];
        return [s0[0], v + (s > 0.5 ? 0.04 : 0)];
      };
    });
    tex(id + "Pouch", 32, 32, function (w, h) {
      const L = leather("wood", 0.26, w, h, P.seed + 18);
      return function (x, row) {
        const v = L(x, row);
        if (row < 6) v[1] += row % 2 ? 0.06 : -0.1;    // gathered on its drawstring
        else if (row < 8) v[1] -= 0.14;
        if (x % 4 === 0 && row > 8) v[1] -= 0.04;
        return v;
      };
    });

    // ---- The face ---------------------------------------------------------------
    // As the farmer's, finer: lidded eyes with whites, nostrils, lips,
    // the cheekbones, ears; the hair in strands; age in lines.
    tex(id + "Head", 128, 96, function (w, h) {
      const n = noise(w, h, 6, 4, P.seed + 20), m = noise(w, h, 12, 8, P.seed + 21), strand = noise(w, h, 40, 3, P.seed + 22), at = ringAt(HEADR);
      const k0 = P.headK, hair = P.hair, sk = P.skin, W = P.woman;
      return function (x, row) {
        const k = at(row, h), i = Math.min(Math.floor(k), HEADR.length - 2);
        const y0 = Game.lerp(HEADR[i].at[1], HEADR[i + 1].at[1], k - i) / k0, y = faceY(y0), a = fromFront(x, w), side = Math.abs(a);
        let s = sk + (n(x, row) - 0.5) * 0.05;
        if (side > 0.45 && side < 0.8 && y > 0.112 && y < 0.138) s += 0.06;           // cheekbones
        if (side > 0.3 && side < 0.7 && y > 0.085 && y < 0.115) s += W ? 0.03 : 0.015; // colour in the cheeks
        if (side > 0.9 && side < 1.25 && y > 0.15 && y < 0.2) s -= 0.04;             // temples
        if (side > 1.2) s -= 0.08;
        if (y < 0.047) s -= 0.1;                                                     // under the jaw
        const hv = hair[1] + (m(x, row) - 0.5) * 0.12 + (strand(x, row) - 0.5) * 0.14;
        // The hair.
        if (P.hairStyle === "bald") {
          if (side > 1.0 && y > 0.07 && y < 0.18 && !(side > 1.35 && side < 1.75 && y > 0.1 && y < 0.16)) return [hair[0], hv];
        } else if (P.hairStyle === "long") {
          const line = 0.215 - (side > 0.5 ? 0.025 : 0) - (side > 0.9 ? 0.03 : 0);
          if (y > line || side > 1.05) {
            if (side < 0.04 && y > 0.22) return [hair[0], hair[1] - 0.16];                // the parting
            return [hair[0], hv + (x % 3 === 0 ? -0.05 : 0.02)];
          }
        } else {
          const line = (P.hairLine || 0.205) + (side > 0.6 ? -0.02 : 0) + Math.floor(m(x, row) * 3) * 0.006;
          if (y > line || (side > 1.3 && y > 0.075 && !(side > 1.4 && side < 1.75 && y > 0.1 && y < 0.16))) return [hair[0], hv];
        }
        // The ears (left bare by the cropped hair).
        if (side > 1.4 && side < 1.75 && y > 0.1 && y < 0.16) {
          const e = Math.min(side - 1.4, 1.75 - side) * 40, ey = Math.min(y - 0.1, 0.16 - y) * 300;
          if (e < 1.2 || ey < 1.2) return ["skin", sk - 0.02];   // the rim, lit
          if (e < 2.4 || ey < 2.4) return ["skin", sk - 0.18];   // the hollow
          return ["skin", sk - 0.1];
        }
        if (side > 1.3) return ["skin", s];
        // Brows.
        if (side > 0.24 && side < 0.68 && (W ? y > 0.166 && y < 0.172 : y > 0.162 && y < 0.173 - (side > 0.55 ? 0.003 : 0)))
          return [hair[0], Math.max(0.06, hair[1] - 0.18) + (hash(x, row, 4) - 0.5) * 0.08];
        // The eyes: in shadow under the brow, a lid, the white, the iris.
        if (y > 0.133 && y <= 0.163 && side > 0.2 && side < 0.72) {
          const eye = side > 0.3 && side < 0.6;
          if (eye && y > 0.141 && y < 0.156) {
            const c = (side - 0.45) * 20;
            if (y > 0.152) return ["skin", sk - 0.32];                       // the upper lid, lashes
            if (Math.abs(c) < 1.1) return ["soot", y > 0.146 ? 0.2 : 0.35];   // the iris, the pupil
            if (Math.abs(c) < 2.8) return ["pale", 0.24 + (y < 0.145 ? -0.06 : 0)];
            return ["skin", sk - 0.22];                                      // the corners
          }
          if (eye && y >= 0.137 && y <= 0.141) return ["skin", sk - 0.12];  // the lower lid
          return ["skin", y > 0.15 ? sk - 0.2 : sk - 0.12];                  // the socket
        }
        // Age: a furrowed brow, crow's feet, lines from the nose, a lean jaw.
        if (P.old) {
          if (side > 0.15 && side < 0.8 && (Math.abs(y - 0.185) < 0.0025 || Math.abs(y - 0.196) < 0.0025)) return ["skin", s - 0.12];
          if (side > 0.68 && side < 0.82 && y > 0.135 && y < 0.16 && (row + x) % 3 === 0) return ["skin", s - 0.12];
          if (side > 0.17 && side < 0.23 && y > 0.06 && y < 0.098) return ["skin", s - 0.14];
          if (side > 0.6 && side < 0.95 && y > 0.04 && y < 0.09) s -= 0.05;
        }
        // The nose: a lit ridge down the front corner, one side in shade.
        // (No mouth or nostrils: painted across the corners of the
        // wedge they fold and warp; the shape is the face.)
        if (y >= 0.096 && y < 0.165 && side < 0.08) return ["skin", s + 0.08];
        if (y >= 0.096 && y < 0.15 && side < 0.18) return ["skin", s - (a < 0 ? 0.1 : 0.03)];
        if (y > 0.07 && y < 0.096 && side < 0.18) s -= 0.05; // under the nose, in its shadow
        // The beard and moustache, in strands.
        if (P.beard) {
          const B = P.beard, bv = B[1] + (m(x, row) - 0.5) * 0.1 + (strand(x, row) - 0.5) * 0.16;
          if (y > 0.07 && y < 0.087 && side < 0.3 - (0.087 - y) * 3) return [B[0], bv];   // moustache
          if (y < (B[2] ? 0.1 : 0.072 - side * 0.02) && side < (B[2] ? 1.3 : 0.95)) {
            return [B[0], bv + (x % 2 ? -0.04 : 0.02)];
          }
        }
        if (y > 0.047 && y < 0.062 && side < 0.1) s += 0.04;                                    // the chin, lit
        if (P.freckles && side > 0.15 && side < 0.75 && y > 0.09 && y < 0.14 && hash(x, row, 13) < 0.12) return ["skin", s - 0.1];
        if (P.stubble && y < 0.08 && side < 0.95 && hash(x, row, 31) < 0.22) return ["skin", s - 0.06];
        return ["skin", s];
      };
    });
    // ---- Headwear cloth -----------------------------------------------------------
    // The hood: seamed over the crown to its point, a turned hem round
    // the face with the lining in shadow inside it.
    if (P.gugel === true) tex(id + "Hood", 96, 128, function (w, h) {
      const rings = hoodRings(P), c = wool(P.hood[0], P.hood[1], w, h, P.seed + 30, { folds: 12, foldRows: 6 }), at = ringAt(rings);
      return function (x, row) {
        const kk = at(row, h), i = Math.min(Math.floor(kk), rings.length - 2);
        const y0 = Game.lerp(rings[i].at[1], rings[i + 1].at[1], kk - i) / P.headK, y = faceY(y0), a = fromFront(x, w), side = Math.abs(a);
        const v = c(x, row, 0.9);
        const open = kk > 3.4 && y > 0.02 && y < 0.16;
        if (open && side < 0.95) { v[1] -= side < 0.8 ? 0.22 : 0.12; return v; } // the lining, the rim
        if (open && side < 1.05 && row % 3 === 0) v[1] += 0.08;                   // stitched
        v[1] = seam(round(a, Math.PI, w), row, v[1]);
        if (y < 0.0 && hash(x >> 2, row, 5) > 0.5 && row % 4 < 2) v[1] -= 0.08;    // crumpled at the neck
        return v;
      };
    });
    // Linen: finer, slubby, soft folds, yellowed in places.
    if (P.linen) tex(id + "Linen", 96, 128, function (w, h) {
      const c = wool("pale", P.linen, w, h, P.seed + 31, { folds: 10, foldRows: 5, weave: 0.5 }), y0 = noise(w, h, 3, 3, P.seed + 34);
      return function (x, row) {
        const v = c(x, row, 0.7);
        v[1] -= (y0(x, row) - 0.5) * 0.08;
        if (x % 24 === 0) v[1] -= 0.05; // where it was folded in the chest
        return v;
      };
    });
    // A plait: three strands crossing, seen as a chevron; the ribbon at its end.
    if (P.braids || P.headwear === "gebende") tex(id + "Braid", 24, 96, function (w, h) {
      return function (x, row) {
        if (row > h - 6 && P.braids) return ["madder", 0.42 + (row % 2 ? 0.04 : -0.04)];
        const off = x < w / 2 ? x : w - 1 - x, band = Math.floor((row * 2 + off) / 6) % 2;
        return [P.hair[0], P.hair[1] + (band ? 0.05 : -0.06) - (((row * 2 + off) % 6) === 0 ? 0.08 : 0) + (hash(x, row, 3) - 0.5) * 0.06];
      };
    });
    if (P.beard) tex(id + "Beard", 32, 48, function (w, h) {
      const strand = noise(w, h, 16, 2, P.seed + 23);
      return function (x, row) { return [P.beard[0], P.beard[1] + (strand(x, row) - 0.5) * 0.2 - row / h * 0.08 + (x % 2 ? -0.03 : 0.02)]; };
    });
    if (P.cap) plain(id + "Cap", P.cap[0], P.cap[1], P.seed + 32, P.headwear === "gebende");
  }

  // ---- Building one ----------------------------------------------------------
  function build(P) {
    const id = P.id, T = torsoOf(P), S = skirtOf(P), HEADR = headOf(P), k = P.headK;
    const ARM = armOf(P);
    return function (r) {
      r.part("hips", null, J.hips, function (b) {
        b.loft(id + "Skirt", S, SIDES, { fit: true, start: true, end: true, turn: TURN, fan: true });
        if (P.hitched) b.loft(id + "Smock", SMOCK, SIDES, { fit: true, start: true, end: true, turn: TURN });
        // Things hung from the belt lie on the skirt: each is set on its
        // surface where it hangs (onSkirt), tilted out as the skirt flares
        // and turned to face as the skirt's side does.
        const hang = function (x, top, bottom, depth, fn) {
          const z0 = onSkirt(S, x, top), z1 = onSkirt(S, x, bottom);
          b.at(x, HIP + top, z0 + depth, { x: -Math.atan2(z1 - z0, top - bottom), y: skirtFacing(S, x, top) }, fn);
        };
        const g = P.woman ? 1 : P.girth || 1;
        if (P.pouch) hang(-0.15 * g, 0.075, -0.06, 0.016, function () {
          b.loft(id + "Pouch", [R(0, 0.01, 0, 0.04, 0.014), R(0, -0.05, 0.004, 0.05, 0.024), R(0, -0.1, 0.002, 0.036, 0.016)], 6, { fit: true, start: true, end: true });
        });
        // A knife in its sheath, the grip standing out of it over the belt.
        if (P.knife) hang(0.13 * g, 0.05, -0.12, 0.014, function () {
          b.at(0, 0, 0, { z: 0.16 }, function () {
            b.box(id + "Pouch", 0.026, 0.048, 0.02, 0, 0.0, 0);                       // the grip
            b.loft("pzSheath", [R(0, 0.004, 0, 0.017, 0.01), R(0, -0.06, 0, 0.015, 0.009), R(0, -0.15, 0, 0.006, 0.006)], 4, { start: true, end: true, turn: 0.5 });
          });
        });
        // Keys on a ring hung from the girdle.
        if (P.keys) hang(0.06, 0.07, -0.07, 0.004, function () {
          b.box("pzIron", 0.006, 0.14, 0.006, 0, -0.14, 0);
          b.box("pzIron", 0.035, 0.012, 0.004, 0.012, -0.14, 0);
          b.box("pzIron", 0.03, 0.012, 0.004, -0.01, -0.118, 0);
        });
      });
      r.part("torso", "hips", J.torso, function (b) {
        b.loft(id + "Torso", T, SIDES, { fit: true, start: true, end: true, turn: TURN, fan: true });
        // The neck: slimmer than the farmer's, a woman's slimmer still.
        const nk = P.woman ? 0.78 : 0.86;
        b.loft(id + "Skin", [H(0, 0.5, 0.0, 0.058 * nk, 0.056 * nk), H(0, 0.59, 0.014, 0.062 * nk, 0.06 * nk), H(0, 0.635, 0.022, 0.049 * nk, 0.049 * nk), H(0, 0.68, 0.03, 0.04 * nk, 0.04 * nk)], 6, { fit: true, start: true, end: true });
      });
      r.part("head", "torso", J.head, function (b) {
        b.at(0, HIP + 0.6, 0.022, 0, function () {
          b.loft(id + "Head", HEADR, 8, { fit: true, start: true, end: id + "Skin", fan: true });
          const hw = P.headwear;
          if (hw === "straw") b.lathe("strawHat", [[0.215, -0.032], [0.13, 0.004], [0.118, 0.098], [0.06, 0.108]].map(function (p) { return [p[0] * k, p[1] * k]; }), 8, { y: 0.236 * k, z: -0.006, cap: "strawHat", bottom: true });
          if (hw === "cap") b.lathe(id + "Cap", [[0.124, 0], [0.128, 0.045], [0.112, 0.085], [0.06, 0.1]].map(function (p) { return [p[0] * k, p[1] * k]; }), 8, { y: 0.19 * k, z: -0.008, cap: id + "Cap", bottom: true });
          if (P.gugel === true) {
            b.loft(id + "Hood", hoodRings(P), 8, { fit: true, start: true, end: true });
          }
          if (hw === "coif") b.loft(id + "Linen", shellOf(P, 1.07, 0.006, [0.15, 0.0]), 8, { fit: true, start: true, end: true });
          if (hw === "kerchief") {
            b.loft(id + "Linen", shellOf(P, 1.08, 0.006, [0.15, 0.09], null, 0, 4), 8, { fit: true, start: true, end: true });
            // The knot at the nape, and its two ends hanging down it.
            b.loft(id + "Linen", [R(0, 0.125 * k, -0.11 * k, 0.03, 0.02), R(0, 0.105 * k, -0.122 * k, 0.036, 0.024), R(0, 0.085 * k, -0.112 * k, 0.024, 0.016)], 6, { fit: true, start: true, end: true });
            [1, -1].forEach(function (s) {
              b.loft(id + "Linen", [R(s * 0.012, 0.092 * k, -0.124 * k, 0.016, 0.006), R(s * 0.024, 0.035 * k, -0.108 * k, 0.019, 0.005)], 4, { fit: true, start: true, end: true });
            });
          }
          if (hw === "veil") {
            // The wimple: round the face, under the chin, down the throat.
            b.loft(id + "Linen", shellOf(P, 1.06, 0.006, [0.15, 0.042], [
              R(0, -0.03, 0.012, 0.084, 0.088), R(0, -0.075, -0.006, 0.08, 0.08), // into the body
            ]), 8, { fit: true, start: true, end: true });
            // The veil over it: on the head, down the nape into the body;
            // its fall down the back is painted there.
            const veil = shellOf(P, 1.16, 0.01, [0.17, 0.0], null, 0, 5);
            veil.push(Object.assign(R(0, -0.035, -0.03, 0.105, 0.1), { shape: openFront(0.5, 0.72) }));
            veil.push(Object.assign(R(0, -0.075, -0.04, 0.09, 0.08), { shape: openFront(0.6, 0.8) }));
            b.loft(id + "Linen", veil, 8, { fit: true, start: true, end: true });
          }
          if (hw === "gebende") {
            // The barbette: a band from the crown down the cheeks and
            // under the chin; on top, the round stiff fillet.
            b.loft(id + "Linen", shellOf(P, 1.06, 0.006, [0.17, 0.042], [
              R(0, -0.02, 0.012, 0.08, 0.086), R(0, -0.075, -0.006, 0.08, 0.08),
            ]), 8, { fit: true, start: true, end: true });
            b.lathe(id + "Cap", [[0.124 * k, 0], [0.126 * k, 0.078], [0.118 * k, 0.082]], 10, { y: 0.205 * k, z: -0.004, cap: id + "Cap", bottom: true });
            // Her hair gathered in a net at the nape.
            b.loft(id + "Braid", [R(0, 0.12, -0.095, 0.04, 0.03), R(0, 0.09, -0.13, 0.055, 0.04), R(0, 0.05, -0.12, 0.04, 0.03)], 6, { fit: true, start: true, end: true });
          }
          if (P.braids) [1, -1].forEach(function (s) {
            b.loft(id + "Braid", [
              R(s * 0.06 * k, 0.13 * k, -0.075 * k, 0.026, 0.026), R(s * 0.072, 0.04, -0.105, 0.025, 0.025),
              R(s * 0.07, -0.06, -0.13, 0.023, 0.023), R(s * 0.066, -0.18, -0.152, 0.021, 0.021),
              R(s * 0.062, -0.3, -0.16, 0.016, 0.016), R(s * 0.06, -0.33, -0.158, 0.01, 0.01),
            ], 5, { fit: true, start: true, end: true });
          });
          // A full beard: a wedge from inside the chin, down to the chest
          // and no further.
          if (P.beard && P.beard[2]) b.loft(id + "Beard", [
            R(0, 0.052 * k, 0.0, 0.066 * k, 0.074 * k), R(0, 0.02, 0.022, 0.066, 0.074), R(0, -0.008, 0.045, 0.045, 0.045), R(0, -0.02, 0.055, 0.014, 0.014),
          ], 6, { fit: true, start: true, end: true });
        });
      });
      [["L", 1], ["R", -1]].forEach(function (e) {
        const n = e[0], s = e[1];
        r.part("arm" + n, "torso", at3(J.shoulder, s), function (b) {
          b.loft(id + "Upper", mirror(ARM.upper, s), 6, { fit: true, start: true, end: true, side: [0, 0, 1] });
        });
        r.part("fore" + n, "arm" + n, at3(J.elbow, s), function (b) {
          b.loft(id + "Fore", mirror(ARM.fore, s), 6, { fit: true, start: id + "Upper", end: true, side: [0, 0, 1] });
        });
        // The hand, in the face's skin: open, hanging from the cuff.
        r.part("hand" + n, "fore" + n, at3(K.WRIST, s), function (b) {
          b.loft(id + "Hand", mirror(ARM.hand, s), 6, { fit: true, start: true, end: true, side: [0, 0, 1] });
          b.loft(id + "Hand", mirror(ARM.thumb, s), 4, { start: true, end: true, side: [0, 0, 1], turn: 0.5 });
        });
        r.part("thigh" + n, "hips", at3(J.hip, s), function (b) {
          b.loft(id + "Thigh", mirror(THIGH, s, P.woman ? 0.92 : 1), 6, { fit: true, start: true, end: true });
        });
        r.part("shin" + n, "thigh" + n, at3(J.knee, s), function (b) {
          b.loft(id + "Shin", mirror(SHIN, s, P.woman ? 0.9 : 1), 6, { fit: true, start: true, end: true });
        });
        r.part("foot" + n, "shin" + n, at3(J.ankle, s), function (b) {
          b.loft(id + "Shoe", shoeOf(P, s * 0.1, s), 8, { fit: true, start: true, end: true, turn: 0.5 });
        });
      });
    };
  }

  // Iron and a sheath's leather, the same for all (the textures are many).
  plain("pzIron", "iron", 0.45, 317);
  plain("pzSheath", "bark", 0.2, 318);

  // ---- The ten ------------------------------------------------------------------
  // cote: [ramp, value] of the outer garment; hose likewise; apron,
  // hood, cap: [ramp, value]; linen: how white the linen is.
  const PEASANTS = [
    { name: "Hob", what: "young cowherd, woad-blue gugel, its hood drawn to a point",
      cote: ["earth", 0.26], length: "knee", sleeves: "long", hose: ["bark", 0.22], gugel: true, point: 1.8, hood: ["woad", 0.42], patch: [2.6, 0.26, "earth", 0.36],
      headK: 1.03, skin: 0.45, hair: ["bark", 0.3], stubble: true, pouch: true, nose: 0.26 },
    { name: "Elis", what: "old man, russet cote to the calf, linen coif, grey beard",
      cote: ["rust", 0.36], length: "calf", sleeves: "long", hose: ["stone", 0.3], headwear: "coif", linen: 0.36,
      headK: 1.05, skin: 0.42, hair: ["plaster", 0.6], hairStyle: "bald", beard: ["plaster", 0.6, true], old: true, pouch: true, jaw: 0.95, nose: 0.38 },
    { name: "Gilot", what: "stout woodman, moss-green cote, leather apron, felt cap, red beard",
      cote: ["moss", 0.4], length: "knee", sleeves: "rolled", hose: ["earth", 0.2], headwear: "cap", cap: ["soot", 0.75], bib: ["wood", 0.3], apron: ["wood", 0.3],
      girth: 1.1, headK: 1.1, skin: 0.46, hair: ["rust", 0.55], beard: ["rust", 0.5, false], knife: true, jaw: 1.08, nose: 0.28 },
    { name: "Robin", what: "haymaker in summer: shirt and braies, hose rolled down, straw hat",
      shirtOnly: true, cote: ["pale", 0.34], length: "knee", sleeves: "long", hose: ["bark", 0.3], bareShins: true, headwear: "straw",
      headK: 1.02, skin: 0.47, hair: ["straw", 0.6], stubble: true, shoes: ["wood", 0.2], nose: 0.28 },
    { name: "Herry", what: "the reeve: madder-red cote to the calf, brown gugel worn down, knife and purse",
      cote: ["madder", 0.42], length: "calf", sleeves: "long", hose: ["soot", 0.55], gugel: "down", hood: ["earth", 0.16], brooch: true, buttons: ["iron", 0.7],
      headK: 1.06, skin: 0.44, hair: ["bark", 0.18], hairLine: 0.21, beard: ["bark", 0.26, false], pouch: true, knife: true, shoes: ["bark", 0.18], jaw: 1.02 },
    { name: "Mogg", what: "goodwife: woad-blue kirtle, linen veil and wimple, apron",
      woman: true, cote: ["woad", 0.4], length: "ankle", sleeves: "long", hose: ["stone", 0.3], headwear: "veil", linen: 0.4, apron: ["pale", 0.36],
      headK: 0.97, skin: 0.47, hair: ["bark", 0.3], jaw: 0.88, nose: 0.22 },
    { name: "Joan", what: "old widow: dark undyed kirtle, veil and wimple, brown apron",
      woman: true, cote: ["stone", 0.24], length: "ankle", sleeves: "long", hose: ["soot", 0.5], headwear: "veil", linen: 0.3, apron: ["earth", 0.3], old: true, patch: [-2.4, 0.3, "stone", 0.32],
      headK: 0.96, skin: 0.43, hair: ["plaster", 0.6], jaw: 0.86, nose: 0.3, pouch: true },
    { name: "Tibb", what: "unmarried girl: bareheaded, fair braids, madder-red kirtle",
      woman: true, cote: ["madder", 0.46], length: "ankle", sleeves: "long", hose: ["earth", 0.3], braids: true, girdleEnd: true, laced: true, freckles: true,
      headK: 0.95, skin: 0.49, hair: ["straw", 0.62], hairStyle: "long", jaw: 0.84, nose: 0.2 },
    { name: "Agnes", what: "German goodwife: Gebende (barbette and fillet), weld-green kirtle, keys",
      woman: true, cote: ["moss", 0.5], length: "ankle", sleeves: "long", hose: ["stone", 0.3], headwear: "gebende", linen: 0.42, cap: ["pale", 0.44], hair: ["bark", 0.26],
      keys: true, pouch: true, girdleEnd: true, buttons: ["wood", 0.5], headK: 0.97, skin: 0.46, jaw: 0.9, nose: 0.24 },
    { name: "Alys", what: "working woman: kerchief, brown kirtle hitched over her smock, sleeves turned back, dark apron",
      woman: true, cote: ["earth", 0.36], length: "calf", hitched: true, laced: true, sleeves: "rolled", hose: ["bark", 0.25], headwear: "kerchief", linen: 0.32, apron: ["bark", 0.22],
      headK: 0.98, skin: 0.45, hair: ["bark", 0.22], hairStyle: "long", jaw: 0.92, nose: 0.26 },
  ];
  // The glimpse of hair under a veil or band: cropped short to the head.
  PEASANTS.forEach(function (P, i) {
    P.id = "pz" + (i + 1);
    P.seed = 300 + i * 41;
    paint(P);
    Game.defineRig("peasant" + (i + 1), {
      label: "Villager " + (i + 1) + ": " + P.name + " (" + P.what + ")",
      // Lit flat, face by face: low-poly, no curves. Smooth lighting
      // rounds the blocks off.
      labRadius: 3, labTargetY: 0.95, smooth: false,
      peasant: P,
      build: build(P),
      pose: function () {}, // standing at rest, not animated yet
    });
  });
  Game.peasants = PEASANTS;
})();
