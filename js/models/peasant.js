// ------------------------------------------------------------------
// Villagers: the peasants of the towns and villages, about 1300-1350,
// central Europe. Built on the farmer's body (js/models/farmer.js), part
// for part and joint for joint, so they can take his motion; only their
// build, faces, hair and clothes differ. They walk and run on the shared
// walker motion (js/models/walker.js), and each stands with a slow idle
// of their own (idleOf, below).
//
//   dev/model-lab.html?model=rig-peasant1 ... rig-peasant20
//   carrying variants: rig-peasant1-bag (men, 1-5 and 11-15: a large
//   tied sack over the shoulder), rig-peasant6-basket (women, 6-10 and
//   16-20: a wicker basket of market goods in hand)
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
//    knotted at the nape for work. An unmarried woman goes bareheaded, her hair in
//    braids.
//  - Colours: undyed wool (browns, greys) most of all; woad blue, madder
//    red and weld greens and yellows, never bright; linen undyed or
//    bleached.
//
// Shape and painting as the farmer: PS1 style, few sides, every piece
// its own capped loft, pictures painted to fit. Headwear is built over
// the head's own corners (gauge), its face opening turned in round the
// face. Check with &holes.
// ------------------------------------------------------------------
(function () {
  "use strict";
  const K = Game.farmerKit;
  const V = function (x, y, z) { return new THREE.Vector3(x, y, z); };
  const R = function (x, y, z, w, h) { return { at: [x, y, z], w: w, h: h }; };
  const TAU = Math.PI * 2, HIP = K.HIP, SIDES = K.SIDES, TURN = K.TURN, J = K.J;
  const H = function (x, y, z, w, h) { return R(x, y + HIP, z, w, h); };
  const mirror = function (rings, s, k) {
    const q = k || 1;
    return rings.map(function (r) {
      const m = R(s * r.at[0], r.at[1], r.at[2], r.w * q, r.h * q);
      if (r.pts) {
        const p = r.pts.map(function (c) { return [c[0] * q, c[1] * q]; });
        // (a hand's given corners face across to the other side as well,
        // and go round the other way, so its faces still face out)
        m.pts = s < 0
          ? [p[0], p[5], p[4], p[3], p[2], p[1]].map(function (c) { return [c[0], -c[1]]; })
          : p;
      }
      if (r.shape) m.shape = r.shape;
      return m;
    });
  };
  const at3 = function (p, s) { return [s * p[0], p[1], p[2]]; };
  // (P.over[piece], a guard's: paints over a piece's picture once it is made)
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
    const g = P.girth || 1, own = P.torso || function (rings) { return rings; };
    const f = function (k) { return 1 + (g - 1) * k; }; // (a stout woman is broad in the waist first)
    if (P.woman) return own([
      H(0, 0.594, 0.014, 0.039, 0.038),  // 0 neck (inside the neck piece, so no top of the body shows round it)
      H(0, 0.56, 0.004, 0.11, 0.08),     // 1 the slope of the shoulders
      H(0, 0.505, -0.004, 0.172 * f(0.4), 0.1 * f(0.4)),   // 2 the shoulder's point
      H(0, 0.43, 0.004, 0.176 * f(0.7), 0.118 * f(0.8)),   // 3 under the arms
      Object.assign(H(0, 0.34, 0.022, 0.17 * f(0.8), 0.132 * f(0.9)), { shape: bust(1.16) }), // 4 the bust
      H(0, 0.16, 0.012 + (g - 1) * 0.04, 0.142 * f(1.3), 0.104 * f(1.5)),   // 5 the waist
      H(0, 0.1, 0.014 + (g - 1) * 0.04, 0.136 * f(1.2), 0.098 * f(1.4)),    // 6 into the skirt
    ]);
    return own([
      H(0, 0.598, 0.014, 0.044, 0.043),          // 0 neck (inside the neck piece, so no top of the body shows round it)
      H(0, 0.565, 0.002, 0.135, 0.095),          // 1 the slope of the shoulders
      H(0, 0.515, -0.006, 0.205 * (1 + (g - 1) * 0.4), 0.125), // 2 the shoulder's point
      H(0, 0.44, -0.002, 0.214 * (1 + (g - 1) * 0.6), 0.145 * g), // 3 under the arms
      H(0, 0.27, 0.026 + (g - 1) * 0.12, 0.214 * g, 0.163 * g),  // 4 belly
      H(0, 0.16, 0.024 + (g - 1) * 0.12, 0.21 * g, 0.16 * g),    // 5 over the belt
      H(0, 0.1, 0.02 + (g - 1) * 0.1, 0.194 * g, 0.15 * g),      // 6 its lower edge, just over the skirt
    ]);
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
    const x = (W ? (P.hitched ? 0.97 : 0.89) : 1 + (g - 1) * 0.8) * (P.armOut || 1), t = (W ? 0.93 : 1 + (g - 1) * 0.6) * (P.armThick || 1); // across, thickness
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
    // Not thin as a stick: the sleeves and the forearms are fuller than
    // the rings above give, by `FULL`, less on a stout man whose arms are thick already (the ring inside the body as it
    // was, the shoulder's ring a little, so the shoulder's line holds).
    // The last ring, the end at the hand, is left as it was (it fits the
    // wrist), so the fuller arm tapers back to the fist.
    const FULL = g > 1 ? 1.16 : 1.32, full = function (r, k) { r.w *= k; r.h *= k; };
    upper.forEach(function (r, i) { full(r, i === 0 ? 1 : i === 1 ? 1 + (FULL - 1) * 0.4 : FULL); });
    fore.forEach(function (r, i) { full(r, i === fore.length - 1 ? 1 : FULL); });
    // (the upper arm, and a long sleeve, straight past their middles:
    // few rings, as a low-poly limb wants)
    const foreOut = rolled ? fore : [fore[0], fore[1], fore[3], fore[4]];
    // The hand is the farmer's own closed fist (Game.drawFist in
    // js/held.js), the same model standing, walking and running. Its top
    // border (the wrist end) is turned square to the forearm's end and
    // centred on it, a little way below the cuff, so a wrist shows
    // between them.
    const fe = foreOut[foreOut.length - 1].at, fp = foreOut[foreOut.length - 2].at;
    const d = [fe[0] - fp[0], fe[1] - fp[1], fe[2] - fp[2]], dl = Math.hypot(d[0], d[1], d[2]);
    d[0] /= dl; d[1] /= dl; d[2] /= dl;
    const tilt = Math.atan2(d[2], -d[1]); // the cuff's forward lean
    // The wrist, a short piece of the hand's own skin: from up inside the
    // cuff, narrower than its opening so the sleeve hangs round it, out
    // to a little way into the fist.
    const WRIST = 0.02; // the wrist's length, from the cuff's edge to the fist
    const along = function (k, w, h) { return R(fe[0] + k * d[0], fe[1] + k * d[1], fe[2] + k * d[2], w, h); };
    const wrist = [
      along(-0.012, 0.034, 0.0255), // up inside the sleeve, inside the cuff's opening
      along(0.008, 0.037, 0.0275),  // just out of it
      along(WRIST, 0.04, 0.03),     // at the fist's wrist end, covering it
      along(WRIST + 0.012, 0.04, 0.03), // a little way into the fist
    ];
    // (the fist's wrist-end face centre is at (YC, +0.051) in its middle's
    // frame: js/held.js, fist())
    const YC = -0.003, Z1 = 0.051;
    const fist = [
      fe[0] + WRIST * d[0] - YC,
      fe[1] + WRIST * d[1] - Z1 * Math.cos(tilt),
      fe[2] + WRIST * d[2] + Z1 * Math.sin(tilt),
    ];
    return {
      upper: [upper[0], upper[1], upper[3], upper[4]], fore: foreOut,
      fist: fist, tilt: tilt, wrist: wrist,
      // Its joints (the left's), where this arm bends: at the shoulder's
      // point, in the elbow, in the cuff. (Not the farmer's: arms set in
      // narrower would turn about points beside them.)
      joints: { shoulder: [0.19 * x, HIP + 0.44, -0.01], elbow: [0.256 * x, HIP + 0.205, -0.02], wrist: fe.slice() },
    };
  }
  // A turnshoe round the foot of the leg (x: the leg's line): low, close
  // to the foot, its sole flat on the ground, the toe a little pointed.
  function shoeOf(P, x, s) {
    const f = P.woman ? 0.9 : 1;
    // Six-sided, flat on top and on the sole, few rings.
    {
      const M = function (dx, z, w, h) { return R(x + s * dx, 0.866 * h + 0.002, z * f, w * f, h); };
      return [M(0, -0.066, 0.034, 0.048), M(0.002, 0.03, 0.044, 0.044), M(0.006, 0.105, 0.044, 0.028), M(0.012, 0.172, 0.013, 0.012)];
    }
  }
  // The skirt of the cote or kirtle, from up inside the body to the hem:
  // to the knee, the calf, or the ankle.
  function skirtOf(P) {
    const g = P.woman ? 1 : P.girth || 1, f = P.woman ? 1 + ((P.girth || 1) - 1) * 0.9 : 1;
    const top = P.woman ? [
      // (up inside the body, clear of its lower edge)
      H(0, 0.2, 0.016, 0.136 * f, 0.1 * f), H(0, 0.04, 0.018, 0.185 * f, 0.145 * f), H(0, 0.0, 0.018, 0.205 * f, 0.16 * f),
    ] : K.SKIRT.slice(0, 4).map(function (r) { return R(0, r.at[1], r.at[2] + (g - 1) * 0.1, r.w * g, r.h * g); });
    const hem = P.hem || { knee: -0.44, calf: -0.62, ankle: -0.8 }[P.length || "knee"];
    const out = top.slice();
    // (a woman's skirt falls in one straight cone from the hips, with a
    // ring halfway down on the cone's line, where it bends round a knee
    // as she walks; a hitched one bends with the smock under it: one more)
    const n = P.hitched ? 3 : 2, w0 = top[top.length - 1].w, h0 = top[top.length - 1].h;
    for (let i = 1; i <= n; i++) {
      const t = i / n, flare = P.woman ? 0.1 : (P.flare || 0.06) + (P.length === "knee" ? 0 : 0.01);
      out.push(H(0, hem * t, 0.018 - 0.002 * t, w0 + flare * t * (1 + 0.15 * (g - 1)), h0 + flare * 1.05 * t));
    }
    return P.skirt ? P.skirt(out) : out;
  }
  // The linen smock showing under a hitched-up kirtle.
  // The thigh: the farmer's, its top lower and slimmer, well inside the
  // skirt at the hips (its corners showed through behind).
  // (Legs fuller than the farmer's, not sticks: the knee and calf by a
  // quarter, the ankle by less; the thigh's top and middle, always under
  // the skirt, and the foot's end in the shoe as they were.)
  const THIGH = [
    R(0.088, 0.925, 0, 0.074, 0.078),
    R(0.1, 0.74, 0.008, 0.086, 0.09),
    R(0.1, 0.56, 0.014, 0.07, 0.074),
    R(0.1, 0.47, 0.012, 0.062, 0.066),
    R(0.1, 0.43, 0.01, 0.07, 0.074),
  ];
  // The shin: the farmer's, slimmer at the ankle, so the shoe closes round it.
  const SHIN = [
    R(0.1, 0.54, 0.012, 0.064, 0.068),  // inside the thigh
    R(0.1, 0.47, 0.012, 0.08, 0.084),   // knee
    R(0.1, 0.36, -0.015, 0.082, 0.092), // calf
    R(0.1, 0.1, 0.0, 0.042, 0.047),     // ankle
    R(0.1, 0.05, 0.0, 0.031, 0.033),    // inside the shoe
  ];
  // (from well up inside the kirtle, which is hitched high at the front)
  const SMOCK = [H(0, -0.15, 0.016, 0.19, 0.15), H(0, -0.45, 0.016, 0.24, 0.2), H(0, -0.8, 0.016, 0.275, 0.24)];
  // A hitched kirtle: its hem drawn up into the girdle at the front
  // corners of the hips, so it rises from the back to them and dips a
  // little again under the apron. The hem's height (over the hips) at
  // each corner of the skirt, by how far round from the front it is.
  const HITCH = function (aff) {
    const d = Math.abs(aff) / Math.PI * 180;
    return d < 45 ? -0.47 : d < 90 ? -0.34 : d < 135 ? -0.48 : -0.58;
  };
  // The skirt's rings with their corners: every corner below the hips
  // drawn up as its own hem is (P.hitched), and the picture laid on as a
  // loft lays it (by length down the middle).
  // (a woman's skirt not hitched goes through here too, flat at the hem:
  // each face in two triangles, its diagonals mirrored either side)
  function hitchedSkirt(b, tex, S, flat) {
    const n = SIDES, hem = S[S.length - 1].at[1] - HIP;
    const rings = S.map(function (r) {
      const y0 = r.at[1] - HIP, out = [];
      for (let i = 0; i < n; i++) {
        const a = (i + TURN) / n * TAU, k = y0 < 0 && !flat ? HITCH(a - Math.PI / 2) / hem : 1;
        out.push(V(Math.cos(a) * r.w, HIP + y0 * k, r.at[2] + Math.sin(a) * r.h));
      }
      return out;
    });
    const len = [0];
    for (let k = 1; k < S.length; k++) len.push(len[k - 1] + Math.hypot(S[k].at[1] - S[k - 1].at[1], S[k].at[2] - S[k - 1].at[2]));
    const vk = function (k) { return len[k] / len[len.length - 1]; };
    for (let k = 0; k + 1 < rings.length; k++) for (let i = 0; i < n; i++) {
      const i1 = (i + 1) % n, p = [rings[k][i], rings[k][i1], rings[k + 1][i1], rings[k + 1][i]];
      const uv = [[i / n, vk(k)], [(i + 1) / n, vk(k)], [(i + 1) / n, vk(k + 1)], [i / n, vk(k + 1)]];
      const left = (i + 0.5) / n > 0.25 && (i + 0.5) / n < 0.75;
      (left ? [[0, 1, 3], [1, 2, 3]] : [[0, 1, 2], [0, 2, 3]]).forEach(function (t) { b.tri(tex, p[t[0]], p[t[1]], p[t[2]], { uv: [uv[t[0]], uv[t[1]], uv[t[2]]] }); });
    }
    // capped at the top (inside the body) and under the hem
    [[0, false], [rings.length - 1, true]].forEach(function (e) {
      const ring = rings[e[0]], c = V(0, 0, 0), v = vk(e[0]);
      ring.forEach(function (q) { c.add(q); });
      c.multiplyScalar(1 / n);
      for (let i = 0; i < n; i++) {
        const a = ring[i], bb = ring[(i + 1) % n], uv = [[(i + 0.5) / n, v], [i / n, v], [(i + 1) / n, v]];
        if (e[1]) b.tri(tex, c, a, bb, { uv: uv }); else b.tri(tex, c, bb, a, { uv: [uv[0], uv[2], uv[1]] });
      }
    });
    if (flat) return;
    // Where each corner is tucked under the girdle: a fold of the hem
    // standing out over it, a little flap (closed behind, into the skirt).
    [1, -1].forEach(function (s) {
      const a = Math.PI / 2 - s * (Math.PI / 2 - (1 + TURN) / n * TAU) , ca = Math.cos(a), sa = Math.sin(a);
      const at = function (y, dA, out) {
        const r = skirtRing(S, y), aa = a + dA;
        return V(Math.cos(aa) * (r.w + out), HIP + y, r.z + Math.sin(aa) * (r.h + out));
      };
      const A = at(0.075, -0.13, 0.004), B2 = at(0.075, 0.13, 0.004), C = at(-0.02, 0, 0.022), D = at(0.02, 0, -0.02);
      const u = (i0) => [[0.3 + 0, 0.2], [0.36, 0.2], [0.33, 0.3]];
      const uvF = [[(1 + TURN) / n - 0.03, 0.18], [(1 + TURN) / n + 0.03, 0.18], [(1 + TURN) / n, 0.28]];
      [[A, C, B2], [A, D, C], [B2, C, D], [A, B2, D]].forEach(function (t) {
        // (each turned to face out from the flap's middle)
        const m = A.clone().add(B2).add(C).add(D).multiplyScalar(0.25), f = t[1].clone().sub(t[0]).cross(t[2].clone().sub(t[0]));
        const mid = t[0].clone().add(t[1]).add(t[2]).multiplyScalar(1 / 3).sub(m);
        if (f.dot(mid) < 0) b.tri(tex, t[0], t[2], t[1], { uv: [uvF[0], uvF[2], uvF[1]] });
        else b.tri(tex, t[0], t[1], t[2], { uv: uvF });
      });
    });
  }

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
  // The same on the front (or, side -1, the back) of the body.
  function onTorso(P, x, y, side) {
    const T = torsoOf(P);
    let i = 0;
    while (i < T.length - 2 && T[i + 1].at[1] - HIP > y) i++;
    const a = T[i], b = T[i + 1], t = Game.clamp((a.at[1] - HIP - y) / (a.at[1] - b.at[1]), 0, 1);
    const z = Game.lerp(a.at[2], b.at[2], t), w = Game.lerp(a.w, b.w, t), h = Game.lerp(a.h, b.h, t), ax = Math.abs(x);
    const d = ax <= C3 * w ? C1 * h : C1 * h - (ax - C3 * w) / w * h;
    return z + (side || 1) * d;
  }
  // How far round (about y) the skirt's face there is turned.
  function skirtFacing(S, x, y) {
    const r = skirtRing(S, y);
    if (Math.abs(x) <= C3 * r.w) return 0;
    return Math.sign(x) * Math.atan2(r.h, r.w);
  }

  // ---- Heads ---------------------------------------------------------------
  // A head of flat planes, as the farmer's: eight corners round, the
  // front one down the middle of the face (the line of brow, bridge,
  // lip and chin), the two either side of it the outer corners of the
  // face (brow ridge, eye socket, cheekbone, jaw), then the sides, the
  // back corners and the back. The nose and the ears are pieces of
  // their own (noseOf, earOf), so the face behind them can stand
  // upright and take the light, and is not one wedge from brow to chin.
  // Low-poly: every outline straight, no run of rings bending round a
  // curve. From the front the sides go straight up from the jaw to the
  // cheekbones, then out a little to the temples, in at the crown's
  // bevel; from the back the skull is widest above the ears and narrows
  // to the nape; in profile the back of the head is upright, then cut
  // in one plane to the nape, the jaw's underside flat back to the neck.
  // Each ring: its height, half width, the back of it, the front corner
  // and the face's outer corners (z, metres before k); b2: the back
  // corners, out (over 1) or in; "line" puts it on the straight line
  // between the rings either side of the run it is in.
  const HEADB = [
    { y: 0.262, w: 0.07, back: -0.088, front: 0.07, d: 0.052, b2: 1.0 },      // 0 the flat of the crown
    { y: 0.24, w: 0.094, back: -0.108, front: 0.097, d: 0.077, b2: 1.0 },     // 1 its edge: the forehead starts back here
    { y: 0.17, w: 0.098, back: -0.12, front: 0.12, d: 0.096, b2: 1.03 },      // 2 brow ridge
    { y: 0.145, w: 0.096, back: -0.117, front: 0.114, d: 0.087, b2: 1.03 },   // 3 eyes: the sockets under the brow, the bridge
    { y: 0.095, w: 0.088, back: -0.096, front: 0.115, d: 0.09, b2: 0.98 },    // 4 cheekbones, the foot of the nose
    { y: 0.07, w: "line", back: "line", front: 0.111, d: 0.081, b2: 0.97 },   // 5 the mouth
    { y: 0.045, w: 0.066, back: -0.062, front: 0.103, d: 0.069, b2: 0.96 },   // 6 the foot of the chin
    // 7 under the jaw: its cap is the jaw's underside, flat back to the
    // neck (every ring on one upright line, below, keeps it level).
    { y: 0.04, w: 0.05, back: -0.038, front: 0.068, d: 0.045, b2: 1.0 },
  ];
  // A ring's corners as scales of its oval: f the front one, d the two
  // either side of it, b2 the back two (sides and back on the oval).
  const faceShape = function (f, d, b2) {
    return function (a) { const s = Math.sin(a); return s > 0.99 ? f : s > 0.7 ? d : s < -0.7 && s > -0.99 ? b2 : 1; };
  };
  // The face is drawn out a little below the brow: everything under
  // FACE_FROM goes FACE_LONG times as far down from it. Pictures and the
  // shells' openings are worked out in the head's own heights (faceY
  // undoes it), so they stay where they were on it.
  const FACE_FROM = 0.17, FACE_LONG = 1.12;
  const longer = function (y) { return y < FACE_FROM ? FACE_FROM - (FACE_FROM - y) * FACE_LONG : y; };
  const faceY = function (y) { return y < FACE_FROM ? FACE_FROM - (FACE_FROM - y) / FACE_LONG : y; };
  const CENTRE = 0.006;
  // The rings' final sizes, in head units: the jaw (narrower or broader
  // from the mouth down, and shallower or deeper), then the "line" rings
  // put on their straight lines.
  function headRings(P) {
    const jaw = P.jaw || 1;
    const R0 = HEADB.map(function (r, i) {
      const o = Object.assign({}, r);
      if (i >= 6) {
        const hk = (1 + jaw) / 2, fk = (3 + jaw) / 4; // (a small jaw is narrow more than short)
        o.w *= jaw;
        o.back = CENTRE + (o.back - CENTRE) * hk;
        o.front = CENTRE + (o.front - CENTRE) * fk;
        o.d = CENTRE + (o.d - CENTRE) * fk;
      }
      return o;
    });
    // The brow ridge heavier or lighter (P.brow, metres); a woman's
    // brow and cheekbones softer and her face narrower below the eyes;
    // the old with sunken eyes and hollow cheeks.
    const brow = (P.brow || 0) - (P.woman ? 0.005 : 0);
    R0[2].front += brow; R0[2].d += brow * 0.8;
    if (P.woman) {
      for (let i = 1; i <= 6; i++) if (typeof R0[i].w === "number") R0[i].w *= i >= 4 ? 0.94 : 0.97;
      R0[4].d -= 0.002;
    }
    if (P.old) { R0[3].d -= 0.003; R0[5].d -= 0.004; }
    if (P.face) P.face(R0); // (somebody's own: js/models/guard.js)
    const onLine = function (i, key, a, b) {
      R0[i][key] = Game.lerp(R0[a][key], R0[b][key], (R0[a].y - R0[i].y) / (R0[a].y - R0[b].y));
    };
    ["w", "back"].forEach(function (key) { onLine(5, key, 4, 6); });
    return R0;
  }
  function headOf(P) {
    const k = P.headK;
    // Every ring centred on one upright line (CENTRE ahead): a loft tilts
    // each ring to follow its line, and on a line that wanders forward
    // and back the tilt moves the front corners up and down, bending the
    // straight profiles. The corners are pushed out to their places.
    return headRings(P).map(function (r) {
      const depth = CENTRE - r.back;
      const ring = R(0, longer(r.y) * k, CENTRE * k, r.w * k, depth * k);
      ring.shape = faceShape((r.front - CENTRE) / depth, (r.d - CENTRE) / (depth * Math.SQRT1_2), r.b2);
      ring.plain = ring.shape; // (for shells over it)
      return ring;
    });
  }
  // Half the head's width (its side corners) and depth (to the back) at
  // height y (head units, before longer and k).
  function headAt(P, y) {
    const H0 = headRings(P);
    for (let i = 1; i < H0.length; i++) if (y >= H0[i].y) {
      const t = (y - H0[i].y) / (H0[i - 1].y - H0[i].y);
      return { w: Game.lerp(H0[i].w, H0[i - 1].w, t), h: CENTRE - Game.lerp(H0[i].back, H0[i - 1].back, t) };
    }
    const r = H0[H0.length - 1];
    return { w: r.w, h: CENTRE - r.back };
  }
  // Where a point by the head falls on its picture: round from the side
  // (+x at the picture's left edge), down from the crown.
  const HEAD_TOP = HEADB[0].y, HEAD_FOOT = longer(HEADB[HEADB.length - 1].y);
  function headUV(P, p) {
    const r = headAt(P, p[1]);
    let a = Math.atan2((p[2] - CENTRE) / r.h, p[0] / r.w) / TAU;
    if (a < 0) a += 1;
    return [a, (HEAD_TOP - longer(p[1])) / (HEAD_TOP - HEAD_FOOT)];
  }
  // A closed solid of a few triangles, each turned to face out from its
  // middle (corners in head units; y drawn out with the face, k
  // applied), painted with the head's own picture where it stands, or
  // at the places given.
  function solid(b, P, pts, tris) {
    const k = P.headK;
    const v = pts.map(function (p) { return V(p[0] * k, longer(p[1]) * k, p[2] * k); });
    const mid = V(0, 0, 0);
    v.forEach(function (p) { mid.add(p); });
    mid.multiplyScalar(1 / v.length);
    tris.forEach(function (t) {
      const A = v[t[0]], B = v[t[1]], C = v[t[2]];
      const uv = t[3] || [headUV(P, pts[t[0]]), headUV(P, pts[t[1]]), headUV(P, pts[t[2]])];
      const n = B.clone().sub(A).cross(C.clone().sub(A)), c = A.clone().add(B).add(C).multiplyScalar(1 / 3);
      if (n.dot(c.sub(mid)) < 0) b.tri(P.id + "Head", A, C, B, { uv: [uv[0], uv[2], uv[1]] });
      else b.tri(P.id + "Head", A, B, C, { uv: uv });
    });
  }
  // The nose: a ridge from the bridge to the tip, its wings either side
  // and its foot back into the lip.
  function noseOf(b, P) {
    const tip = 0.126 + (P.nose || 0.3) * 0.026, wide = 0.016 + (P.jaw || 1) * 0.003 + (P.noseWide || 0);
    solid(b, P, [
      [0, 0.153, 0.108 + (P.noseBridge || 0)], // 0 the bridge, in the face between the eyes
      [P.noseBent || 0, 0.1 - (P.noseHook || 0), tip],            // 1 the tip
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
  function earOf(b, P, s) {
    const yt = EAR.top, yb = EAR.foot, ym = 0.135, big = P.ears || 1; // (big: standing out further)
    const x = function (y, out) { return s * (headAt(P, y).w + (out > 0 ? out * (1 + (big - 1) * 2.5) : out)); };
    const u = function (side) { const a = (-s * side + Math.PI / 2) / TAU; return a < 0 ? a + 1 : a; };
    const v = function (y) { return (HEAD_TOP - longer(y)) / (HEAD_TOP - HEAD_FOOT); };
    const uvAt = function (f, y) { return [u(Game.lerp(EAR.front, EAR.back, f)), v(y)]; };
    // its face, front to back: [x out, y, z]; and its back, into the head
    const F = [
      [x(yt, -0.01), yt, -0.002],           // 0 front, top (in the head)
      [x(yt + 0.002, 0.008), yt + 0.002, -0.022], // 1 the top of the rim
      [x(ym, 0.014), ym, -0.038],           // 2 the back of the rim, standing out
      [x(yb, 0.008), yb, -0.02],            // 3 the lobe
      [x(yb, -0.01), yb + 0.004, -0.004],   // 4 front, foot (in the head)
      [x(yt, -0.024), yt - 0.004, -0.03],   // 5 behind it, back into the head
      [x(yb, -0.022), yb + 0.006, -0.022],  // 6 (well in, so nothing of it shows through)
    ];
    const UV = [uvAt(0, yt), uvAt(0.65, yt + 0.002), uvAt(1, ym), uvAt(0.6, yb), uvAt(0, yb + 0.004), uvAt(1, yt), uvAt(1, yb)];
    const t = function (a, b2, c) { return [a, b2, c, [UV[a], UV[b2], UV[c]]]; };
    const skin = headUV(P, [0.055, 0.125, 0.085]); // its back: plain skin, from the cheek
    const k = function (a, b2, c) { return [a, b2, c, [skin, skin, skin]]; };
    solid(b, P, F, [
      t(0, 4, 3), t(0, 3, 2), t(0, 2, 1),               // the ear's face
      k(1, 2, 5), k(2, 6, 5), k(2, 3, 6), k(3, 4, 6),   // behind it
      k(0, 1, 5), k(0, 5, 6), k(0, 6, 4),               // inside the head
    ]);
  }
  // Ears are built where they show: not under a hood, coif, veil, band
  // or kerchief, nor long hair.
  const earsShow = function (P) {
    return P.gugel !== true && P.hairStyle !== "long" && (!P.headwear || P.headwear === "cap" || P.headwear === "straw");
  };
  // Where the back of the body is, a distance x to the side, at height
  // y over the hips: on the torso's eight flat sides as built (turned
  // half a side, so the back is one flat face).
  function backOf(P, x, y) {
    const T = torsoOf(P);
    let i = 1;
    while (i < T.length - 1 && T[i].at[1] - HIP > y) i++;
    const A = T[i - 1], B = T[i], t = Math.max(0, Math.min(1, (A.at[1] - HIP - y) / (A.at[1] - B.at[1])));
    const w = Game.lerp(A.w, B.w, t), h = Game.lerp(A.h, B.h, t), cz = Game.lerp(A.at[2], B.at[2], t);
    const ax = Math.min(Math.abs(x), w * 0.98);
    for (let j = 0; j < SIDES; j++) {
      const a0 = (j + TURN) / SIDES * TAU, a1 = (j + 1 + TURN) / SIDES * TAU;
      const x0 = Math.cos(a0) * w, x1 = Math.cos(a1) * w, z0 = Math.sin(a0) * h, z1 = Math.sin(a1) * h;
      if (z0 > 0.001 || z1 > 0.001) continue; // the back half only
      if (ax >= Math.min(x0, x1) && ax <= Math.max(x0, x1) && x0 !== x1) return cz + Game.lerp(z0, z1, (ax - x0) / (x1 - x0));
    }
    return cz - h;
  }
  // A braid: from behind the ear, hanging free past the neck, then lying
  // on the back to below the shoulder blades, half sunk in it so it
  // neither floats off it nor cuts through; the ribbon at its end. In the
  // head's place (y from the neck's foot, z from the neck).
  function braidOf(P, s) {
    const k = P.headK, top = 0.6, dz = 0.022, out = [];
    out.push(R(s * 0.058 * k, 0.128 * k, -0.07 * k, 0.026, 0.026));     // in the head, behind the ear
    out.push(R(s * 0.07, 0.055, -0.098, 0.025, 0.024));                  // past the neck, free
    // On the back it runs straight, resting on whatever stands out most
    // (the shoulder blades), never into it.
    const L = [[0.555, 0.024], [0.43, 0.022], [0.3, 0.016], [0.28, 0.01]].map(function (q, j) {
      const x = s * (0.072 - (0.555 - q[0]) * 0.055);
      return { x: x, y: q[0], r: q[1], z: backOf(P, x, q[0]) + q[1] * 0.3 };
    });
    const n = L.length - 1;
    let z0 = L[0].z, z1 = L[n].z;
    for (let pass = 0; pass < 2; pass++) L.forEach(function (q, j) {
      const t = j / n, z = Game.lerp(z0, z1, t);
      if (q.z < z) { if (t < 0.5) z0 -= (z - q.z) / (1 - t); else z1 -= (z - q.z) / t; }
    });
    L.forEach(function (q, j) { out.push(R(q.x, q.y - top, Game.lerp(z0, z1, j / n) - dz, q.r, q.r * 0.9)); });
    return out;
  }
  // Hair loose down the back: flat and broad, out of the back of the head
  // in one line with it, onto the back to height P.mane (over the hips).
  function maneOf(P) {
    // (flush with the skull at the top, leaving it little by little)
    const k = P.headK, G = gauge(P), out = [[0.2, 0.05, 0.03, -0.004], [0.15, 0.068, 0.036, 0.003], [0.08, 0.076, 0.036, 0.01]].map(function (q) {
      return R(0, q[0] * k, G.at(6, q[0] * k, q[3])[2] + q[2] * k * 0.87, q[1] * k, q[2] * k);
    });
    [[0.555, 0.074, 0.03], [0.48, 0.066, 0.02], [P.mane, 0.04, 0.012]].forEach(function (q) { out.push(R(0, q[0] - 0.6, backOf(P, 0, q[0]) - 0.022 - q[2] * 0.4, q[1], q[2])); });
    return out;
  }
  // A full beard, built over the head's corners: from inside the face,
  // out round the chin's own corners (so it carries on the chin's planes
  // with no step), under the chin and along the jaw, its back into the
  // throat, to a blunt point on the chest and no further.
  function beardRings(P) {
    const G = gauge(P), y6 = G.y(6), j6 = function (j) { return G.at(j, y6, 0); };
    const front = j6(2)[2], wide = j6(0)[0], d = j6(1);
    // A ring: across, the front, the corners either side; its back corners in the throat.
    const ring = function (y, w, f, dx, dz, bz) {
      const sz = (dz + bz) / 2;
      return [[w, y, sz], [dx, y, dz], [0, y, f], [-dx, y, dz], [-w, y, sz], [-w * 0.55, y, bz], [0, y, bz - 0.006], [w * 0.55, y, bz]];
    };
    return [
      G.ring(y6 + 0.016, 0, function (j) { return G.inside(j, y6 + 0.016, 0.8); }),   // in the face
      G.ring(y6, 0, function (j) { if (j >= 5) return G.inside(j, y6, 0.7); }),         // round the chin
      ring(y6 - 0.02, wide * 0.9, front - 0.005, d[0] * 0.9, d[2] - 0.005, 0.004),    // under it, along the jaw
      ring(y6 - 0.046, wide * 0.64, front - 0.013, d[0] * 0.64, d[2] - 0.008, 0.026),
      ring(y6 - 0.066, wide * 0.24, front - 0.026, d[0] * 0.24, d[2] - 0.016, 0.04),  // its point, on the chest
    ];
  }
  // A beard is not a piece put on the chin: it is the head itself, the
  // jaw's own corners drawn out from the mouth down and hung to an end
  // below, the sides running to it straight from the corners of the jaw.
  // P.beardTo: [the height of its end (head units), how broad it is there
  // (of the chin's width), its fullness, how far to one side it hangs].
  // The head's rings of eight down to the chin, and the beard's from there,
  // back in under it to the throat.
  function beardedHead(P) {
    const G = gauge(P), e = P.beardTo, full = e[2], dx = e[3] || 0, y6 = G.y(6), up = [];
    for (let i = 0; i < 6; i++) up.push(G.ring(G.y(i), 0, i === 5 && function (j) { if (j >= 1 && j <= 3) return G.at(j, G.y(5), 0.003 * full); }));
    const chin = G.ring(y6, 0, function (j) { return j < 5 && G.at(j, y6, [0.003, 0.009, 0.012, 0.009, 0.003][j] * full); });
    up.push(chin);
    const hang = function (t, wide, fwd, side) {
      const y = G.Y(Game.lerp(0.045, e[0], t)), lift = (y6 - y) * 0.16;
      return chin.map(function (p, j) {
        if (j > 4) return p;
        if (j === 0 || j === 4) return [p[0] * side, Game.lerp(y6, G.y(7), t * 0.8), p[2] + 0.02 * t]; // (never under the throat's ring)
        return [p[0] * wide + dx * t, y + (j === 2 ? 0 : lift), p[2] + fwd];
      });
    };
    const end = hang(1, e[1], -0.003, 0.86);
    // Back in under it to the throat, always inside the beard's end (a
    // double chin is broader than a trimmed beard).
    const under = G.ring(G.y(7), 0, function (j, p) {
      if (j > 4) return p;
      const q = end[j], x = Math.min(Math.abs(p[0]), Math.abs(q[0] - dx) - 0.005);
      return [j === 2 ? 0 : Math.sign(p[0]) * x, p[1], j === 0 || j === 4 ? p[2] : Math.min(p[2], q[2] - 0.01)];
    });
    return { head: up, beard: [chin, hang(0.55, Game.lerp(1, e[1], 0.42), 0.004 * full, 0.97), end, under] };
  }
  // The hair of it at column x of w round the head, t (head units) down
  // from the lip: the same on the face and on what hangs from it, so it
  // runs on from cheek to end without a break.
  const beardHair = function (P, x, w, t) {
    const u = (x + 0.5) * 128 / w + Math.sin(t * 60 + x * 0.35) * 0.9, sd = P.seed;
    const tuft = hash(Math.floor(u / 3), 1, 61 + sd), hair = hash(Math.floor(u), Math.floor(t / 0.02 + tuft * 3), 62 + sd);
    const gap = ((Math.floor(u) + (tuft > 0.5 ? 1 : 0)) % 6 + 6) % 6 === 0;
    return [P.beard[0], P.beard[1] + (tuft - 0.5) * 0.12 + (hair - 0.5) * 0.13 - (gap ? 0.06 + Math.min(0.14, Math.max(0, t - 0.02) * 2) : 0) - Math.min(0.08, Math.max(0, t) * 0.6)];
  };
  const LIP = 0.08;
  // The flat of the crown, closing the head's loft, in the hair painted
  // round its first ring (the loft's own cap would take the picture
  // flat across, wherever it falls).
  function crownOf(b, P) {
    const r = headOf(P)[0], c = V(r.at[0], r.at[1], r.at[2]), pts = [];
    for (let i = 0; i <= 8; i++) {
      const a = i / 8 * TAU, f = r.shape(a);
      pts.push(V(Math.cos(a) * r.w * f, r.at[1], r.at[2] + Math.sin(a) * r.h * f));
    }
    for (let i = 0; i < 8; i++) b.tri(P.id + "Head", c, pts[i + 1], pts[i], { uv: [[(i + 0.5) / 8, 0.004], [(i + 1) / 8, 0.004], [i / 8, 0.004]] });
  }
  // ---- Headwear ----------------------------------------------------------------
  // Built over the head's own corners: eight round it (j, at j * 45
  // degrees from across: 2 the front, 6 the back), read off headOf at any
  // height, so headwear hugs whatever head it is given and follows it
  // when the head changes. A ring of headwear is eight points. A face
  // opening is made in a ring by setting its front corner deep inside the
  // head and the corners either side on the opening's rim, just off the
  // head: the cloth turns in there round the face, and the turn shows as
  // its edge (a lining, a hem). Above and below the opening a closed ring
  // a few millimetres away makes a straight edge across the forehead and
  // under the chin. Every piece is closed, its ends capped inside the
  // head or the body.
  function gauge(P) {
    const HR = headOf(P), k = P.headK, zc = HR[0].at[2];
    const C = HR.map(function (r) {
      const out = [];
      for (let j = 0; j < 8; j++) {
        const a = j / 8 * TAU;
        if (r.pts) out.push([r.pts[j][0], r.pts[j][1]]);
        else { const f = r.shape ? r.shape(a) : 1; out.push([Math.cos(a) * r.w * f, Math.sin(a) * r.h * f]); }
      }
      return out;
    });
    // The head's corner j at height y: [across, ahead of its middle].
    function corner(j, y) {
      j = ((j % 8) + 8) % 8;
      if (y >= HR[0].at[1]) return C[0][j];
      for (let i = 0; i + 1 < HR.length; i++) {
        const y0 = HR[i].at[1], y1 = HR[i + 1].at[1];
        if (y >= y1) {
          const t = (y0 - y) / (y0 - y1);
          return [Game.lerp(C[i][j][0], C[i + 1][j][0], t), Game.lerp(C[i][j][1], C[i + 1][j][1], t)];
        }
      }
      return C[C.length - 1][j];
    }
    const G = {
      k: k, zc: zc, top: HR[0].at[1], y: function (i) { return HR[i].at[1]; }, last: HR.length - 1,
      // A height on the face, as the pictures give it, as built.
      Y: function (fy) { return longer(fy) * k; },
      // Corner j at height y (the head's there, or at height `from`),
      // `out` metres off it, away from the head's middle.
      at: function (j, y, out, from) {
        const c = corner(j, from == null ? y : from), l = Math.hypot(c[0], c[1]) || 1;
        return [c[0] * (1 + out / l), y, zc + c[1] * (1 + out / l)];
      },
      // ... or s of the way out from the middle: inside the head for s < 1.
      inside: function (j, y, s, from) {
        const c = corner(j, from == null ? y : from);
        return [c[0] * s, y, zc + c[1] * s];
      },
      // All eight `out` off the head; f(j, point) may put one elsewhere.
      ring: function (y, out, f, from) {
        const r = [];
        for (let j = 0; j < 8; j++) { const p = G.at(j, y, out, from); r.push((f && f(j, p)) || p); }
        return r;
      },
      // Open over the face: the corners beside it on the rim (`rim` off
      // the head, brought `fwd` forward), the front one deep inside.
      open: function (y, out, rim, fwd, f, from) {
        return G.ring(y, out, function (j, p) {
          if (j === 2) return G.inside(2, y, 0.25, from);
          if (j === 1 || j === 3) { const q = G.at(j, y, rim, from); q[2] += fwd || 0; return q; }
          return f && f(j, p);
        }, from);
      },
      // Drawn in under itself: every corner inside the head (or the neck).
      tuck: function (y, s, from) {
        return G.ring(y, 0, function (j) { return G.inside(j, y, j === 2 ? 0.25 : s, from); });
      },
    };
    return G;
  }
  // Eight corners on an oval (below the head: a throat, a cape).
  const oval = function (y, w, h, z, f) {
    const r = [];
    for (let j = 0; j < 8; j++) {
      const a = j / 8 * TAU, p = [Math.cos(a) * w, y, z + Math.sin(a) * h];
      r.push((f && f(j, p)) || p);
    }
    return r;
  };
  // Rings of points to a closed surface, top ring first, corners round
  // from across through the front, the picture fitted (u round, v down,
  // one band of it to each pair of rings), each face in four triangles
  // round its middle so the facets fall the same on both sides; ends
  // capped (`start`, `end`) in the colours of their edge.
  function sheet(b, tex, rings, o) {
    o = o || {};
    const n = rings[0].length, m = rings.length, P3 = function (p) { return V(p[0], p[1], p[2]); };
    const VV = o.v || [0, 1], vAt = function (t) { return Game.lerp(VV[0], VV[1], t); };
    const vOf = function (k) { return o.vs ? o.vs[k] : vAt(k / (m - 1)); };
    for (let k = 0; k + 1 < m; k++) {
      const v0 = vOf(k), v1 = vOf(k + 1);
      for (let i = 0; i < n; i++) {
        if (o.skip && o.skip(k, i)) continue; // (a face nobody sees)
        const i1 = (i + 1) % n, u0 = i / n, u1 = (i + 1) / n;
        const p = [rings[k][i], rings[k][i1], rings[k + 1][i1], rings[k + 1][i]].map(P3);
        const uv = [[u0, v0], [u1, v0], [u1, v1], [u0, v1]];
        const c = p[0].clone().add(p[1]).add(p[2]).add(p[3]).multiplyScalar(0.25), cu = [(u0 + u1) / 2, (v0 + v1) / 2];
        if (o.two) {
          // (two triangles, fewer: split corner to corner, the split
          // mirrored on the left side so the facets fall alike on both)
          const d = c.x >= 0 ? [[0, 1, 2], [0, 2, 3]] : [[0, 1, 3], [1, 2, 3]];
          d.forEach(function (t) {
            if (p[t[0]].distanceToSquared(p[t[1]]) < 1e-10 || p[t[1]].distanceToSquared(p[t[2]]) < 1e-10 || p[t[2]].distanceToSquared(p[t[0]]) < 1e-10) return;
            b.tri(tex, p[t[0]], p[t[1]], p[t[2]], { uv: [uv[t[0]], uv[t[1]], uv[t[2]]] });
          });
          continue;
        }
        for (let q = 0; q < 4; q++) {
          if (p[q].distanceToSquared(p[(q + 1) % 4]) < 1e-10) continue; // a corner shared: no sliver
          b.tri(tex, p[q], p[(q + 1) % 4], c, { uv: [uv[q], uv[(q + 1) % 4], cu] });
        }
      }
    }
    const cap = function (ring, v, outward, t) {
      const c = ring.reduce(function (s, p) { return s.add(P3(p)); }, V(0, 0, 0)).multiplyScalar(1 / n);
      if (t) { // in another picture, plain (a loft's own cap)
        for (let i = 0; i < n; i++) {
          const a = P3(ring[i]), bb = P3(ring[(i + 1) % n]);
          if (outward) b.tri(t, c, a, bb); else b.tri(t, c, bb, a);
        }
        return;
      }
      for (let i = 0; i < n; i++) {
        const i1 = (i + 1) % n, a = P3(ring[i]), bb = P3(ring[i1]), uv = [[i / n, v], [(i + 1) / n, v], [(i + 0.5) / n, v]];
        if (outward) b.tri(tex, c, a, bb, { uv: [uv[2], uv[0], uv[1]] });
        else b.tri(tex, c, bb, a, { uv: [uv[2], uv[1], uv[0]] });
      }
    };
    if (o.start !== false) cap(rings[0], vOf(0), false);
    if (o.end !== false) cap(rings[m - 1], vOf(m - 1), true, o.endTex);
  }
  // Rings of points round a line (a liripipe, a knot), as a loft makes
  // them: each square to the line, its width across (x).
  function tube(rs, sides) {
    return rs.map(function (r, k) {
      const a = rs[Math.max(k - 1, 0)].at, c = rs[Math.min(k + 1, rs.length - 1)].at;
      const d = V(c[0] - a[0], c[1] - a[1], c[2] - a[2]).normalize();
      const x = V(1, 0, 0).addScaledVector(d, -d.x).normalize(), u = d.clone().cross(x), out = [];
      for (let i = 0; i < sides; i++) {
        const t = i / sides * TAU, cs = Math.cos(t) * r.w, sn = Math.sin(t) * r.h;
        out.push([r.at[0] + x.x * cs + u.x * sn, r.at[1] + x.y * cs + u.y * sn, r.at[2] + x.z * cs + u.z * sn]);
      }
      return out;
    });
  }
  // How the pictures are shared out (the texture atlas is full): the
  // hood's picture carries its point below it, the veil's the wimple,
  // the kerchief's its knot and ends.
  const SPLIT = { hood: 0.82, veil: 0.5, fall: 0.3, kerchief: 0.84 };

  // The gugel's hood: a full crown, the face opening framed by its
  // turned edge, closed under the chin, the throat, its foot down inside
  // the cape (capeRings), which lies on the shoulders. `mark`: which
  // rings the picture needs to know.
  const HOOD_NAPE = -0.128; // (how far back the hood's foot is, behind: head place)
  function hoodRings(P) {
    const G = gauge(P), o = 0.018, top = G.top, yA = G.Y(0.2), y7 = G.y(G.last);
    const rings = [
      G.ring(top + 0.028, 0, function (j) { return G.inside(j, top + 0.028, 0.62); }),
      G.ring(top + 0.016, o * 0.8),
      G.ring(G.y(1), o),
      G.ring(yA, o, function (j) { if (j >= 1 && j <= 3) return G.at(j, yA, o + 0.004); }),
      G.open(yA - 0.007, o, o - 0.004, 0),
    ];
    for (let i = 2; i <= 6; i += 2) if (G.y(i) < yA - 0.012) rings.push(G.open(G.y(i), o, o - 0.004, 0)); // (every other: the cloth runs straight past the rest)
    const mark = { brow: 3, chin: rings.length };
    // (under the jaw the back corners stand well off: the neck comes up behind)
    rings.push(G.ring(y7 - 0.012, o * 0.8, function (j) {
      if (j === 2) return G.at(2, y7 - 0.012, o * 0.7, y7);
      if (j >= 5) return G.at(j, y7 - 0.012, 0.03, y7);
    }, y7));
    mark.throat = rings.length;
    rings.push(oval(-0.014, 0.098, 0.098, -0.008));
    rings.push(oval(-0.04, 0.08, 0.08, -0.008));
    // Behind, it falls straight from the back of the skull to the cape,
    // loose over the nape, not drawn in under the head.
    const y3 = G.y(3), z3 = rings[mark.brow + 2][6][2], z9 = HOOD_NAPE, y9 = -0.014;
    rings.forEach(function (r, i) {
      if (i <= mark.brow + 2 || i > mark.throat) return;
      const y = r[6][1], line = Game.lerp(z3, z9, (y3 - y) / (y3 - y9));
      r[6][2] = Math.min(r[6][2], line);
      [5, 7].forEach(function (j) { r[j][2] = Math.min(r[j][2], G.zc + (line - G.zc) * 0.74); });
    });
    mark.n = rings.length;
    return { rings: rings, mark: mark };
  }
  // The gugel's shoulder cape, on the torso (it stays when the head
  // turns): from inside the hood's throat, a collar round it, then down
  // over the shoulders close on the body, eight corners on the torso's
  // own eight (so its faces lie flat on the body's and leave no ledge),
  // into the body where the painted cape carries on down to its hem.
  function capeRings(P) {
    const T = torsoOf(P), zh = 0.022 + (P.headOut || 0); // (the head's place ahead of the torso's)
    const ring = function (y, w, h, z) {
      const r = [];
      for (let j = 0; j < 8; j++) { const a = (j + TURN) / SIDES * TAU; r.push([Math.cos(a) * w, y + HIP, z + Math.sin(a) * h]); }
      return r;
    };
    const body = function (y, off) {
      let i = 1;
      while (i < T.length - 1 && T[i].at[1] - HIP > y) i++;
      const A = T[i - 1], B = T[i], t = Game.clamp((A.at[1] - HIP - y) / (A.at[1] - B.at[1]), 0, 1);
      const w = Game.lerp(A.w, B.w, t), h = Game.lerp(A.h, B.h, t);
      return ring(y, w + off, h + off, Game.lerp(A.at[2], B.at[2], t));
    };
    const throat = 0.6 - 0.014, tz = -0.008 + zh, k = 1 / Math.cos(Math.PI / 8); // round the hood's throat
    // (its back corners round the hood's foot, which falls loose behind)
    const nape = function (r, z) { [4, 5, 6, 7].forEach(function (j) { r[j][2] = Math.min(r[j][2], j === 5 || j === 6 ? z : tz + (z - tz) * 0.45); }); return r; };
    // (its front corners close round the hood's throat, not standing out
    // past it and the cape below as a lip under the chin)
    const chest = function (r) {
      r.forEach(function (p, j) {
        const a = (j + TURN) / SIDES * TAU, sn = Math.sin(a);
        if (sn > 0.2) { const w = 0.098 * k + 0.008 - 0.016 * sn; /* (in under the hood's edge) */ p[0] = Math.cos(a) * w; p[2] = tz + sn * w; }
      });
      return r;
    };
    return [
      ring(throat + 0.006, 0.09, 0.09, tz),                                 // inside the hood
      chest(nape(ring(throat + 0.008, 0.098 * k + 0.008, 0.098 * k + 0.008, tz), HOOD_NAPE + zh - 0.008)), // the collar, round the hood's throat
      nape(body(0.566, 0.014), HOOD_NAPE + zh - 0.012),
      body(0.525, 0.008), body(0.495, 0.003),
      body(0.48, -0.012),                                                   // into the body
    ];
  }
  // A gugel worn down: its hood fallen back, the face opening a loose roll
  // of cloth round the neck, thick behind where the hood's bag hangs from
  // it (the bag is painted on the back). On the torso, its corners on the
  // torso's own; painted with the torso's picture where the cape is.
  function rollRings(P) {
    const ring = function (y, w, h, z, back) {
      const r = [];
      for (let j = 0; j < 8; j++) {
        const a = (j + TURN) / SIDES * TAU, s = Math.sin(a);
        r.push([Math.cos(a) * w, y + HIP, z + s * h - (s < 0 ? back * -s : 0)]);
      }
      return r;
    };
    return [
      ring(0.585, 0.05, 0.049, 0.014, 0),         // inside the body, in through its top
      ring(0.614, 0.055, 0.054, 0.018, 0),        // just inside the neck, above the body's top
      ring(0.624, 0.088, 0.086, 0.006, 0.022),    // the top of the roll
      ring(0.597, 0.104, 0.1, 0.0, 0.034),        // its outside
      ring(0.573, 0.128, 0.1, 0.004, 0.03),       // down onto the shoulders
      ring(0.55, 0.13, 0.085, 0.004, 0),          // into the body
    ];
  }
  // Where a height on the torso falls on its picture (0 the neck, 1 the foot).
  function torsoV(P, y) {
    const T = torsoOf(P), len = [0];
    for (let i = 1; i < T.length; i++) len.push(len[i - 1] + Math.hypot(T[i].at[1] - T[i - 1].at[1], T[i].at[2] - T[i - 1].at[2]));
    for (let i = 1; i < T.length; i++) {
      const y0 = T[i - 1].at[1] - HIP, y1 = T[i].at[1] - HIP;
      if (y >= y1) return Game.lerp(len[i - 1], len[i], (y0 - y) / (y0 - y1)) / len[len.length - 1];
    }
    return 1;
  }
  // A linen coif: close over the crown, the ears and the nape, open from
  // the brow down, its hem along the jaw (tied under the beard).
  function coifRings(P) {
    const G = gauge(P), o = 0.008, top = G.top, yA = G.Y(0.205), yH = G.y(5);
    const rings = [
      G.ring(top + 0.012, 0, function (j) { return G.inside(j, top + 0.012, 0.7); }),
      G.ring(top + 0.003, o),
      G.ring(G.y(1), o),
      G.ring(yA, o, function (j) { if (j >= 1 && j <= 3) return G.at(j, yA, o + 0.005); }),
      G.open(yA - 0.005, o, o, 0.002),
    ];
    for (let i = 2; i <= 4; i += 2) if (G.y(i) < yA - 0.01) rings.push(G.open(G.y(i), o, o, 0.002));
    const mark = { brow: 3, hem: rings.length };
    // The hem: beside the face at the mouth, then down over the ears to
    // the jaw's corner and round the nape at the chin's height (P.coifLow).
    const low = function (j) { return P.coifLow && (j === 0 || j >= 4) ? G.y(6) : yH; };
    rings.push(G.open(yH, o, o, 0.002, function (j) { if (low(j) !== yH) return G.at(j, low(j), o); }));
    rings.push(G.tuck(yH - 0.006, 0.8).map(function (p, j) { return low(j) !== yH ? G.inside(j, low(j) - 0.006, 0.8) : p; }));
    mark.n = rings.length;
    return { rings: rings, mark: mark };
  }
  // Eight points round the body at height yh in the head's place (over
  // its neck), each on the body's flat faces, `off` out from them, in
  // the head's eight directions (j * 45 degrees from across).
  function onBody(P, yh, off) {
    const T = torsoOf(P), y = yh + 0.6;
    let i = 1;
    while (i < T.length - 1 && T[i].at[1] - HIP > y) i++;
    const A = T[i - 1], B = T[i], t = Game.clamp((A.at[1] - HIP - y) / (A.at[1] - B.at[1]), 0, 1);
    const w = Game.lerp(A.w, B.w, t), h = Game.lerp(A.h, B.h, t), cz = Game.lerp(A.at[2], B.at[2], t) - 0.022;
    const C = [];
    for (let k = 0; k < SIDES; k++) { const q = (k + TURN) / SIDES * TAU; C.push([Math.cos(q) * w, Math.sin(q) * h]); }
    const out = [];
    for (let j = 0; j < 8; j++) {
      const a = j / 8 * TAU, dx = Math.cos(a), dz = Math.sin(a);
      let best = 0;
      for (let k = 0; k < SIDES; k++) { // the ray from the middle through edge k
        const p = C[k], q = C[(k + 1) % SIDES], ex = q[0] - p[0], ez = q[1] - p[1], den = dx * ez - dz * ex;
        if (Math.abs(den) < 1e-9) continue;
        const r = (p[0] * ez - p[1] * ex) / den, u = (p[0] * dz - p[1] * dx) / den;
        if (r > 0 && u >= -1e-6 && u <= 1 + 1e-6) best = r;
      }
      out.push([dx * (best + off), yh, cz + dz * (best + off)]);
    }
    return out;
  }
  // The wimple: from under the veil round the face, under the chin, down
  // the throat and onto the breast, into the kirtle's neck.
  function wimpleRings(P) {
    const G = gauge(P), o = 0.007, yA = G.Y(0.2), y7 = G.y(G.last);
    const rings = [
      G.tuck(G.Y(0.245), 0.8),
      // (on the head up under the veil, above its edge: no skin between)
      G.ring(G.Y(0.226), o, function (j) { if (j >= 1 && j <= 3) return G.at(j, G.Y(0.226), o + 0.003); }),
      G.ring(yA, o, function (j) { if (j >= 1 && j <= 3) return G.at(j, yA, o + 0.005); }),
      G.open(yA - 0.005, o, o, 0.002),
    ];
    // (round the face at the brow, the cheekbones and the chin: few rings)
    [2, 4, 6].forEach(function (i) { if (G.y(i) < yA - 0.01) rings.push(G.open(G.y(i), o, o, 0.002)); });
    const mark = { brow: 2, chin: rings.length };
    rings.push(G.ring(y7 - 0.012, o, function (j) { if (j === 2) return G.at(2, y7 - 0.012, o + 0.006, y7); }, y7));
    rings.push(oval(-0.015, 0.075, 0.078, -0.005));
    // Onto the body round the foot of the neck, lying on it, then in under
    // its own edge (a ring on the body's own eight flat faces: its corners
    // can't cut the body's).
    rings.push(onBody(P, -0.042, 0.01));
    rings.push(onBody(P, -0.056, -0.012));
    mark.n = rings.length;
    return { rings: rings, mark: mark };
  }
  // The veil over it: on the head, its edge across the brow above the
  // wimple's, its sides falling straight from the temples past the
  // cheeks, and behind straight down past the nape onto the shoulders,
  // into the body (its fall down the back is painted there).
  function veilRings(P) {
    const G = gauge(P), o = 0.012, top = G.top, yA = G.Y(0.215), y4 = G.y(4);
    const fall = function (y) { return Math.max(y, G.y(2)); }; // (the head's widest, at the temples)
    // Below the cheekbones it spreads a little to the sides, over the shoulders.
    const hang = function (y, out, s) {
      const F = fall(y), wide = 1 + Math.max(0, y4 - y) * 1.4;
      return G.ring(y, out, function (j, p) {
        if (j === 2) return [0, y, G.zc];
        if (j === 1 || j === 3) { const a = G.at(j === 1 ? 0 : 4, y, out, F), b = G.at(j, y, out, F); p = [Game.lerp(a[0], b[0], 0.45), y, Game.lerp(a[2], b[2], 0.45)]; }
        return [p[0] * wide * (s || 1), y, G.zc + (p[2] - G.zc) * (s || 1)];
      }, F);
    };
    const rings = [
      G.ring(top + 0.01, 0, function (j) { return G.inside(j, top + 0.01, 0.7); }),
      G.ring(top - 0.002, o * 0.85),
      G.ring(G.y(1), o),
      // (its edge across the brow: the corners beside it already where they hang below)
      // (straight across the brow, on the head's own corners: no ridge)
      G.ring(yA, o, function (j) { if (j === 2) return G.at(2, yA, 0.011); }), // (lying on the wimple)
      G.ring(yA - 0.005, o, function (j) { if (j === 2) return [0, yA - 0.005, G.zc]; }),
    ];
    // (below the temples it falls straight: a ring at the brow and the cheekbones will do)
    rings.push(hang(G.y(4), o)); // (below the temples it falls straight: one ring at the cheekbones)
    // To the neck, then turned in under the fall (veilFall), which takes
    // it on over the shoulders and down the back: the head can turn
    // without the fall swinging through the body.
    // (at the neck its back corners spread, to go on over the shoulders)
    const neck = function (y, out, s) {
      return hang(y, out, s).map(function (p, j) { return j === 5 || j === 7 ? [p[0] * 1.2, p[1], p[2]] : p; });
    };
    rings.push(neck(-0.02, o));
    rings.push(neck(-0.03, 0, 0.84));
    return { rings: rings, mark: { brow: 3, n: rings.length }, hang: hang, neck: neck, o: o, G: G };
  }
  // The veil's fall, on the body (built with the torso): from up inside
  // the veil at the neck, over the tops of the shoulders and down the
  // back, narrowing to its hem, a rounded point between the shoulder
  // blades, lying a little off the back and clear of the arms. Its front
  // corners go into the body. Rings of eight in the body's place.
  function veilFall(P) {
    const VR = veilRings(P), G = VR.G, hang = VR.hang, o = VR.o, off = 0.01;
    // the head's place to the body's: up by the neck, forward a little
    const place = function (r, s) {
      return r.map(function (p) { return [p[0] * s, p[1] + 0.6, 0.022 + G.zc + (p[2] - G.zc) * s]; }); // (y over the hips)
    };
    const T = torsoOf(P);
    const bodyAt = function (y) { // half width, centre z of the torso at y (over the hips)
      let i = 1;
      while (i < T.length - 1 && T[i].at[1] - HIP > y) i++;
      const A = T[i - 1], B = T[i], t = Game.clamp((A.at[1] - HIP - y) / (A.at[1] - B.at[1]), 0, 1);
      return { w: Game.lerp(A.w, B.w, t), h: Game.lerp(A.h, B.h, t), z: Game.lerp(A.at[2], B.at[2], t) };
    };
    const ringIn = bodyAt;
    const r1 = place(VR.neck(-0.02, o), 1); // (the veil's last ring: one surface on)
    // Lying on the back at height y, w across: side corners, the corners
    // where the back turns, the middle; the front ones inside the body.
    // dy: how much lower the middle hangs than the sides (the hem's curve).
    const onBack = function (y, w, sideZ, dyMid, inside) {
      const ym = y - (dyMid || 0), b = bodyAt(y), bm = bodyAt(ym);
      const xc = Math.min(w * 0.62, 0.383 * bm.w); // where the back's flat turns
      const z = function (x, yy) { return backOf(P, x, yy) - (inside ? -0.016 : off); };
      const yc = Game.lerp(y, ym, 0.6), s = inside ? 0.9 : 1;
      const side = [w * s, y + (inside ? -0.006 : 0), sideZ == null ? z(w, y) : sideZ];
      const back = [xc * s, yc + (inside ? -0.006 : 0), z(xc, yc)];
      const mid = [0, ym + (inside ? -0.006 : 0), z(0, ym)];
      const fr = function (x) { return [x, y, backOf(P, x, y) + 0.04]; };
      return [side, fr(w * 0.5), [0, y, Math.min(b.z, backOf(P, 0, y) + 0.05)], fr(-w * 0.5),
        [-side[0], side[1], side[2]], [-back[0], back[1], back[2]], mid, back];
    };
    // Over the shoulders at height y: the side corners on the body's own
    // corners where its side turns to the back, the back ones where the
    // back turns (so the veil lies flat on its flat faces and never cuts
    // a corner of the body), the back falling straight from the head
    // until it meets the body; the front corners down into the body.
    const over = function (y) {
      const r = ringIn(y), out = off + 0.004;
      const sx = 0.924 * r.w + out * 0.92, sz = r.z - 0.383 * r.h - out * 0.38;
      const bx = 0.383 * r.w + out * 0.38, bz = r.z - 0.924 * r.h - out * 0.92;
      return [
        [sx, y, sz], [sx * 0.8, y - 0.012, r.z + 0.5 * r.h], [0, y - 0.02, r.z + 0.02], [-sx * 0.8, y - 0.012, r.z + 0.5 * r.h],
        [-sx, y, sz],
        [-bx, y, Math.min(r1[5][2], bz)],
        [0, y, Math.min(r1[6][2], r.z - r.h - out)],
        [bx, y, Math.min(r1[7][2], bz)],
      ];
    };
    return [
      place(hang(0.012, o), 0.92), // up inside the veil
      r1,
      over(0.545),
      over(T[2].at[1] - HIP + 0.004),
      onBack(0.47, 0.124, null, 0.004),
      onBack(0.405, 0.08, null, 0.035),      // its hem
      onBack(0.405, 0.08, null, 0.035, true), // turned in under it
    ].map(function (r) { return r.map(function (p) { return [p[0], p[1] + HIP, p[2]]; }); });
  }
  // As sheet (above), but each face in two triangles, not four (the
  // women's headwear: fewer polygons). The diagonals are mirrored either
  // side of the middle, so the facets still fall alike left and right.
  function sheetLow(b, tex, rings, o) {
    o = o || {};
    const n = rings[0].length, m = rings.length, P3 = function (p) { return V(p[0], p[1], p[2]); };
    const VV = o.v || [0, 1], vAt = function (t) { return Game.lerp(VV[0], VV[1], t); };
    for (let k = 0; k + 1 < m; k++) {
      const v0 = vAt(k / (m - 1)), v1 = vAt((k + 1) / (m - 1));
      for (let i = 0; i < n; i++) {
        if (o.skip && o.skip(k, i)) continue; // (a face nobody sees)
        const i1 = (i + 1) % n, u0 = i / n, u1 = (i + 1) / n;
        const p = [rings[k][i], rings[k][i1], rings[k + 1][i1], rings[k + 1][i]].map(P3), uv = [[u0, v0], [u1, v0], [u1, v1], [u0, v1]];
        const left = (i + 0.5) / n > 0.25 && (i + 0.5) / n < 0.75; // (the -x half)
        const T = left ? [[0, 1, 3], [1, 2, 3]] : [[0, 1, 2], [0, 2, 3]];
        T.forEach(function (t) {
          if (p[t[0]].distanceToSquared(p[t[1]]) < 1e-10 || p[t[1]].distanceToSquared(p[t[2]]) < 1e-10 || p[t[2]].distanceToSquared(p[t[0]]) < 1e-10) return;
          b.tri(tex, p[t[0]], p[t[1]], p[t[2]], { uv: [uv[t[0]], uv[t[1]], uv[t[2]]] });
        });
      }
    }
    const cap = function (ring, v, outward) {
      const c = ring.reduce(function (s0, p) { return s0.add(P3(p)); }, V(0, 0, 0)).multiplyScalar(1 / n);
      for (let i = 0; i < n; i++) {
        const i1 = (i + 1) % n, a = P3(ring[i]), bb = P3(ring[i1]), uv = [[i / n, v], [(i + 1) / n, v], [(i + 0.5) / n, v]];
        if (outward) b.tri(tex, c, a, bb, { uv: [uv[2], uv[0], uv[1]] });
        else b.tri(tex, c, bb, a, { uv: [uv[2], uv[1], uv[0]] });
      }
    };
    if (o.start !== false) cap(rings[0], vAt(0), false);
    if (o.end !== false) cap(rings[m - 1], vAt(1), true);
  }
  // The Gebende: the barbette, a linen band from the crown down before
  // the ears and under the chin, and behind it her hair gathered in a
  // net, full at the nape; then the fillet on top.
  function gebendeRings(P) {
    const G = gauge(P), o = 0.006, top = G.top, yA = G.Y(0.205), y7 = G.y(G.last);
    // How far the net stands off the head at the back, ring by ring (the knot of hair in it).
    const bun = function (o5, o6) { return function (j, p) { if (j === 6) return G.at(6, p[1], o6); if (j === 5 || j === 7) return G.at(j, p[1], o5); }; };
    const rings = [
      G.ring(top + 0.01, 0, function (j) { return G.inside(j, top + 0.01, 0.7); }),
      G.ring(top + 0.002, o),
      G.ring(G.y(1), o),
      G.ring(yA, o, function (j) { if (j >= 1 && j <= 3) return G.at(j, yA, o + 0.005); }),
      G.open(yA - 0.005, o, o, 0.002),
    ];
    const back = { 2: [0.008, 0.01], 3: [0.012, 0.016], 4: [0.02, 0.026], 5: [0.024, 0.032], 6: [0.016, 0.024] };
    [2, 4, 6].forEach(function (i) { if (G.y(i) < yA - 0.01) rings.push(G.open(G.y(i), o, o, 0.002, bun(back[i][0], back[i][1]))); });
    const mark = { brow: 3, chin: rings.length };
    rings.push(G.ring(y7 - 0.01, o, function (j) { if (j === 2) return G.at(2, y7 - 0.01, o + 0.004, y7); }, y7));
    rings.push(G.tuck(y7 - 0.016, 0.62, y7));
    mark.n = rings.length;
    return { rings: rings, mark: mark };
  }
  // The fillet: a stiff linen band round the head over the barbette,
  // a little wider at the top, closed by a flat top sunk inside its rim;
  // its pleats painted. Eight corners, as the head.
  function filletRings(P) {
    // (a hand's breadth high: from the top of the brow to a little over the crown)
    const G = gauge(P), y0 = G.Y(0.208), y1 = G.top + 0.014;
    const ring = function (y, out, s) {
      return G.ring(y, out, null, y0).map(function (p) { return [p[0] * s, y, G.zc + (p[2] - G.zc) * s]; });
    };
    return [ring(y1 - 0.005, 0.017, 0.88), ring(y1, 0.017, 1), ring(y0, 0.013, 1), ring(y0 - 0.005, 0, 0.84)];
  }
  // A kerchief: over the head, its hem across the brow, over the ears
  // and down behind them to the nape, where its ends are knotted. The
  // hem's height at each corner (on the face, from the top ring down).
  const KERCHIEF = [
    [0.21, 0.19, 0.178, 0.168],   // across, over the ear
    [0.215, 0.205, 0.197, 0.19],
    [0.215, 0.21, 0.205, 0.2],    // the front
    [0.215, 0.205, 0.197, 0.19],
    [0.21, 0.19, 0.178, 0.168],
    [0.2, 0.14, 0.095, 0.072],
    [0.2, 0.14, 0.095, 0.045],    // the back, down to the nape
    [0.2, 0.14, 0.095, 0.072],
  ];
  function kerchiefRings(P) {
    const G = gauge(P), o = 0.008, top = G.top;
    const rings = [
      G.ring(top + 0.012, 0, function (j) { return G.inside(j, top + 0.012, 0.7); }),
      G.ring(top + 0.003, o),
      G.ring(G.y(1), o),
    ];
    for (let s = 0; s < 4; s++) rings.push(G.ring(0, o, function (j) { return G.at(j, G.Y(KERCHIEF[j][s]), o); }));
    rings.push(G.ring(0, 0, function (j) { const y = G.Y(KERCHIEF[j][3]) - 0.005; return G.inside(j, y, j === 2 ? 0.5 : 0.8); }));
    return { rings: rings, mark: { hem: rings.length - 2, n: rings.length } };
  }
  // The knot at the nape (centre, height and how far back), the ends hanging from it.
  function knotAt(P) {
    const G = gauge(P), y = G.Y(0.105);
    return { y: y, z: G.at(6, y, 0.008)[2] - 0.004, G: G };
  }
  // A straw hat: a low round crown, a wide brim drooping a little, its
  // underside up to the head. [radius, height] from the top of the crown
  // round the brim's edge to the underside.
  const HAT = [[0.06, 0.11], [0.12, 0.084], [0.133, 0.012], [0.222, -0.021], [0.226, -0.032], [0.13, -0.002], [0.07, 0.012]];
  // A felt cap: a low dome, its edge rolled up into a thick brim over the brow.
  function capRings(P) {
    const G = gauge(P), top = G.top, yR = G.Y(0.222), yB = G.Y(0.196);
    const rings = [
      G.ring(top + 0.036, 0, function (j) { return G.inside(j, top + 0.036, 0.5); }),
      G.ring(top + 0.024, 0.004),
      G.ring(G.y(1) + 0.004, 0.013),
      G.ring(yR, 0.024),
      G.ring(yB, 0.021),
      G.tuck(yB + 0.004, 0.8),
    ];
    return { rings: rings, mark: { roll: 3, n: rings.length } };
  }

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
  // Mail: rows of links, every other row the other way, dark between
  // them, dull with old oil and dirt.
  function mail(base, w, h, seed) {
    const big = noise(w, h, 7, 5, seed), wear = noise(w, h, 20, 10, seed + 1);
    return function (x, y) {
      const row = y >> 1, u = (x + (row & 1) * 2) & 3;
      let v = base + (big(x, y) - 0.5) * 0.24 + (wear(x, y) - 0.5) * 0.14;
      v += u === 3 ? -0.26 : y & 1 ? (u === 1 ? 0.02 : -0.1) : u === 1 ? 0.22 : 0.08;
      return ["steel", v];
    };
  }
  // The cloth a garment is made of: [ramp, value], or of mail: ["steel", value].
  const stuff = function (c, w, h, seed, o) { return c[0] === "steel" ? mail(c[1], w, h, seed) : wool(c[0], c[1], w, h, seed, o); };
  // Pixels round the body from the line at angle a0 (both in radians).
  const round = function (a, a0, w) {
    let d = a - a0;
    while (d > Math.PI) d -= TAU;
    while (d < -Math.PI) d += TAU;
    return Math.abs(d) * w / TAU;
  };
  // A seam d pixels away: a dark line, a stitch beside it every third row.
  const seam = function (d, row, v) { return d < 0.5 ? v - 0.17 : d < 1.5 && row % 3 === 0 ? v + 0.06 : v; };
  // A full beard's locks: strands in short dark runs, staggered.
  const locks = function (x, row) { const t = hash(x, (row + (x * 5) % 7) >> 3, 41); return t < 0.3 ? -0.07 : t > 0.8 ? 0.04 : 0; };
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
    const e = y - capeY(a) - (P.capeAt ? P.capeAt - 0.3 : 0);
    if (e < -2 * dy) return null;
    if (e < 0) return [under[0], under[1] - 0.14]; // its shadow
    const v = cape(x, row, 0.9);
    if (e < 2 * dy) v[1] -= 0.12;                                   // the hem
    else if (e < 3.2 * dy && x % 3 === 0) v[1] += 0.07;             // its stitches
    return v;
  }

  function paint(P) {
    const id = P.id, C = P.cote, HEADR = headOf(P);
    const tex = function (name, w, h, paintIt) {
      const over = P.over && P.over[name.slice(id.length)];
      K.tex(name, w, h, over ? function (w, h) { return over(w, h, paintIt(w, h)); } : paintIt);
    };
    const T = torsoOf(P), S = skirtOf(P), ARM = armOf(P);
    const body = P.shirtOnly ? ["pale", 0.36] : C;
    // The hands are the farmer's own (Game.drawFist, js/held.js), their
    // skin texture darkened to the face's (K.inSkin). Paint every bare inch of the
    // villagers - face, neck, arms - on that same weathered skin, so they
    // match the hands in colour and tone, the blotches as broad as the
    // fist's grime.
    const skin = P.skin + 0.35;
    const SK = "weathered";
    // ---- The body -------------------------------------------------------
    tex(id + "Torso", 192, 128, function (w, h) {
      const c = stuff(body, w, h, P.seed, { weave: P.shirtOnly ? 0.6 : 1 });
      const shirt = wool("pale", 0.38, w, h, P.seed + 40, { weave: 0.5, folds: 18 });
      const cape = P.gugel ? stuff(P.hood, w, h, P.seed + 30, { folds: 22 }) : null;
      const veil = P.headwear === "veil" ? wool("pale", P.linen, w, h, P.seed + 31, { folds: 9, weave: 0.4 }) : null;
      const bib = P.bib ? leather(P.bib[0], P.bib[1], w, h, P.seed + 41) : null;
      const at = ringAt(T), along = yAlong(T);
      const dy = (along(0, h) - along(h - 1, h)) / h;
      return function (x, row) {
        const k = at(row, h), y = along(row, h) - HIP, a = fromFront(x, w, TURN, SIDES), side = Math.abs(a);
        const back = Math.PI - side; // 0 down the middle of the back
        // The neckline, and the shirt or smock inside it.
        // (the same way round the neck, on one row of the picture, so its
        // edge runs even along the body's ring, not in steps across it)
        const cut = P.woman ? 0.8 : 0.66;
        // (plain: no hem or stitches along it, which at the game's few
        // pixels blur into a muddy brown rim)
        if (k < cut) return ["pale", 0.38 + (hash(x, row, P.seed + 7) - 0.5) * 0.03];
        // The shadow under the veil's fall (built: veilFall), at its hem.
        if (veil && back < 0.75 && y < 0.42 && y > 0.34) {
          const hemAt = 0.38 + 0.035 * (back / 0.75) * (back / 0.75);
          if (y < hemAt + 0.005 && y > hemAt - 0.025) return [body[0], body[1] - 0.12 * (1 - (hemAt + 0.005 - y) / 0.03)];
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
        // (the neck's hem: plain, for the same reason)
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
          if (d < 0.7) return [SK, skin - 0.15];
          if (y > 0.468 && d < 2.2 && row % 5 === 0) return ["pale", 0.15]; // (two ties across it)
        }
        // A kirtle laced up the front: the smock in the gap, eyelets, the cord.
        if (P.laced && y > 0.17) { // (from the waist up to the collar)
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
          // (down past the torso's foot: it carries on under the belt as the apron)
          if (y < 0.36 && d < 22) {
            const b2 = bib(x, row);
            if (d > 20.5 || y > 0.35) b2[1] -= 0.14;                               // its edge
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
    // (no shrunk copies: they smear the white collar into the red, pink)
    Game.sharpenTexture(id + "Torso");
    // ---- The skirt: belt or girdle, gores, apron, hem, mud ------------------
    tex(id + "Skirt", 192, 192, function (w, h) {
      const c = stuff(body, w, h, P.seed + 1, { folds: 18, foldRows: 2, weave: P.shirtOnly ? 0.6 : 1 });
      const apron = P.apron ? wool(P.apron[0], P.apron[1], w, h, P.seed + 2, { folds: 12, weave: 0.5 }) : null;
      const leatherApron = P.apron && P.bib ? leather(P.bib[0], P.bib[1], w, h, P.seed + 41) : null;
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
          // (a leather apron: the same hide as its bib above the belt, no band)
          const v = leatherApron ? leatherApron(x, row) : apron(x, row, 1);
          const edge = Math.min((0.74 - side) * w / TAU, (y - hemY - (P.length === "ankle" ? 0.16 : 0.08)) / dy);
          if (leatherApron) { if (edge < 1.3) v[1] -= 0.14; else if (edge < 2.4 && (x + row) % 2 === 0) v[1] += 0.1; }
          else if (y > 0.02) { v[1] -= 0.05; if (row % 2 === 0 && edge > 1) v[1] += 0.06; }  // the band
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
        // (a hitched kirtle's hem is kept up out of the mud; a woman's long
        // skirt is splashed in specks, not dashes)
        if (P.woman) {
          if (!P.hitched && y < hemY + 0.08 && hash(x, row >> 1, 4 + P.seed) < (hemY + 0.08 - y) * 3) return ["mud", 0.34 + hash(x, row, 3) * 0.08];
        } else if (y < hemY + 0.1 && hash(x >> 2, row >> 1, 4 + P.seed) < (hemY + 0.1 - y) * 4) return ["mud", 0.34 + hash(x, row, 3) * 0.08];
        // Drawn up into the girdle at the front of the hips: folds pulled
        // from the hem up to where it is tucked.
        if (P.hitched && y < 0.03) {
          const t = Math.abs(a) - (1 + TURN) / SIDES * TAU, f = t / (0.08 + (0.03 - y) * 1.2);
          if (Math.abs(f) < 1.2) { const q = ((f * 2.5) % 1 + 1) % 1; if (q < 0.18) v -= 0.12; else if (q < 0.3) v += 0.06; }
        }
        return [body[0], v];
      };
    });
    if (P.hitched) tex(id + "Smock", 96, 48, function (w, h) {
      const c = wool("pale", 0.32, w, h, P.seed + 5, { folds: 16, weave: 0.5 }), along = yAlong(SMOCK);
      return function (x, row) {
        const y = along(row, h) - HIP;
        if (y < -0.785) return ["pale", 0.14];
        if (y < -0.765 && x % 3 === 0) return ["pale", 0.4];
        if (y < -0.72 && hash(x, row >> 1, 6) < (-0.72 - y) * 3) return ["mud", 0.3 + hash(x, row, 2) * 0.06];
        return c(x, row, 0.9);
      };
    });
    // ---- Sleeves -------------------------------------------------------------
    // Round a sleeve: angle 0 is the front, PI the back, where its seam is.
    const sleeveAngle = function (x, w) { return x / w * TAU; };
    tex(id + "Upper", 64, 96, function (w, h) {
      const c = stuff(body, w, h, P.seed + 9, { folds: 8, foldRows: 4 });
      const cape = P.gugel ? stuff(P.hood, w, h, P.seed + 33, { folds: 10 }) : null;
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
      const c = stuff(body, w, h, P.seed + 11, { folds: 8, foldRows: 5 });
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
    // ---- Legs ------------------------------------------------------------------
    // Hose: cut on the cross, seamed up the back, gartered under the knee;
    // braies and bare shins on a haymaker.
    tex(id + "Thigh", 48, 96, function (w, h) {
      const c = P.shirtOnly ? wool("pale", 0.32, w, h, P.seed + 13, { folds: 6, foldRows: 5, weave: 0.5 }) : wool(P.hose[0], P.hose[1], w, h, P.seed + 13, { folds: 5, weave: 0.7 });
      const along = yAlong([THIGH[0], THIGH[1], THIGH[4]]);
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
          return [SK, skin - 0.04 + (n(x, row) - 0.5) * 0.11 - (hash(x, row, 3) < 0.08 ? 0.07 : 0) - (y < 0.22 && hash(x >> 1, row, 5) < 0.3 ? 0.08 : 0)];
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
        let v = skin - 0.06 + (n(x, row) - 0.5) * 0.11;
        if (front < 0.25 && !P.woman && row > h * 0.45 && row < h * 0.6) v += 0.05;  // the larynx
        if (front > 0.4 && front < 0.7) v -= 0.04;                                   // the tendons' hollow
        return [SK, v];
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
    // (A straw hat with nothing hung from the belt takes this picture
    // for its own: its plait sewn round and round, see HAT.)
    if (P.headwear === "straw" && !P.pouch && !P.knife) tex(id + "Pouch", 32, 32, function (w, h) {
      const n = noise(w, h, 4, 4, P.seed + 18);
      return function (x, row) {
        const kk = (row + 0.5) / h * (HAT.length - 1);
        if (P.hat) // (or of felt, greasy where it is handled, a cord round the crown: P.hat its colour)
          return kk > 1.9 && kk < 2.5 ? ["wood", 0.12] : [P.hat[0], P.hat[1] + (n(x, row) - 0.5) * 0.2 + (hash(x, row, 8) - 0.5) * 0.05 + (kk > 3.6 && kk < 4.4 ? 0.08 : 0) - (kk > 4.5 ? 0.05 : 0)];
        let v = 0.5 + (n(x, row) - 0.5) * 0.08;
        if (row % 3 === 0) v -= 0.1;                                      // between the coils
        else v += ((x + (row % 3) * 2) >> 1) % 2 ? 0.05 : -0.03;          // the plait
        if (kk > 2.55 && kk < 3.1) v -= 0.08;                             // where the crown is sewn to the brim
        if (kk > 5.2 && kk < 6.4 && hash(x, row, 8) < 0.3) v += 0.08;     // the edge, frayed
        if (kk > 6.4) v -= 0.06;                                          // underneath
        return ["straw", v];
      };
    });
    else tex(id + "Pouch", 32, 32, function (w, h) {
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
      const n = noise(w, h, 24, 16, P.seed + 20), m = noise(w, h, 12, 8, P.seed + 21), strand = noise(w, h, 40, 3, P.seed + 22), at = ringAt(HEADR);
      const k0 = P.headK, hair = P.hair, sk = skin, W = P.woman, BR = P.brows || {};
      return function (x, row) {
        const k = at(row, h), i = Math.min(Math.floor(k), HEADR.length - 2);
        const y0 = Game.lerp(HEADR[i].at[1], HEADR[i + 1].at[1], k - i) / k0, y = faceY(y0), a = fromFront(x, w), side = Math.abs(a);
        let s = sk + (n(x, row) - 0.5) * 0.11;
        if (side > 0.45 && side < 0.8 && y > 0.112 && y < 0.138) s += 0.06;           // cheekbones
        if (side > 0.3 && side < 0.7 && y > 0.085 && y < 0.115) s += W ? 0.03 : 0.015; // colour in the cheeks
        if (side > 0.9 && side < 1.25 && y > 0.15 && y < 0.2) s -= 0.04;             // temples
        if (side > 1.2) s -= 0.08;
        if (y < 0.095 && y > 0.047 && side < 1.1) s += 0.04;                         // (the lower face turns from the light)
        if (y < 0.047) s -= 0.1;                                                     // under the jaw
        const hv = hair[1] + (m(x, row) - 0.5) * 0.12 + (strand(x, row) - 0.5) * 0.14;
        // The ears, where they are built: their faces take this picture.
        const ears = earsShow(P);
        if (ears && side >= EAR.front && side <= EAR.back && y >= EAR.foot && y <= EAR.top) {
          const ex = (side - EAR.front) / (EAR.back - EAR.front), ey = (y - EAR.foot) / (EAR.top - EAR.foot);
          // (its outline as built: the rim's top, its back, the lobe)
          const out = ey > 0.58 ? Game.lerp(1, 0.65, (ey - 0.58) / 0.42) : Game.lerp(0.6, 1, ey / 0.58);
          const rim = Math.min(out - ex, (1 - ey) * 1.5);
          if (rim < 0.16) return [SK, sk - 0.02];                                    // the rim, lit
          if (rim < 0.3) return [SK, sk - 0.19];                                     // its shadow
          if (ex < 0.3 && ey > 0.3 && ey < 0.58) return [SK, sk - (ex < 0.12 ? 0.08 : 0.24)]; // the hole, before it the tragus
          if (ey < 0.25) return [SK, sk - 0.05];                                     // the lobe
          return [SK, sk - 0.12];                                                    // the bowl
        }
        // The hair.
        if (P.hairStyle === "bald") {
          // a fringe round the back, over the ears, grey
          // (thin and ragged: low over the ears, a little higher round the back)
          // (round the back of the head above the ears, down to the nape
          // behind them; in front of them it thins to the beard)
          const ragged = Math.floor(m(x, row) * 3) * 0.006 + hash(x >> 1, 0, 11) * 0.012;
          const top = (side < EAR.front ? 0.17 : side < EAR.back + 0.1 ? 0.182 : 0.19) + ragged;
          // (down in front of the ear and under it to the jaw, so it meets
          // the beard with no bare skin between: the ear is painted first)
          const from = 1.25; // (the sideburn's front edge: behind the eye, over the beard's back, no column of skin between)
          const foot = side < 2.3 ? -1 : 0.05; // (under the jaw too, as far back as the neck)
          if (side > from && y > foot && y < top) return [hair[0], hv - (y > top - 0.01 ? 0.07 : 0) + (x % 2 ? -0.04 : 0.03)];
        } else if (P.hairStyle === "long") {
          // parted, drawn down over the temples and the ears to the braids
          const line = 0.214 - Math.min(1, side / 1.2) * 0.05;
          const behind = 1.12 + Math.max(0, 0.15 - y) * 9; // drawn back behind the ears into the braids
          if (y > line || side > behind && y > 0.05 || side > 2.2) {
            if (side < 0.04 && y > 0.22) return [hair[0], hair[1] - 0.16];                // the parting
            return [hair[0], hv + (x % 3 === 0 ? -0.05 : 0.02) - (y < line + 0.006 && side < 1.12 || side < behind + 0.04 && y < 0.15 ? 0.08 : 0)];
          }
        } else {
          // cropped: a ragged line over the brow, the temples, sideburns
          // in front of the ears, short behind them down to the nape
          const ragged = Math.floor(m(x, row) * 3) * 0.006;
          const line = (P.hairLine || 0.205) + (side > 0.55 ? 0.008 : 0) + ragged;
          const burn = P.burns || [1.25, 0.1]; // (the sideburns: how far forward, how far down)
          if (y > line || side > burn[0] && y > burn[1] + ragged + Math.max(0, EAR.front - side) * (burn[2] || 0) || side > 1.9 && y > 0.07 + ragged - (side > 2.5 ? 0.012 : 0)) return [hair[0], hv];
          if (side > 1.25 && y > 0.09) s -= 0.04; // shaven
        }
        if (side > 1.25 && !(P.beardTo && y < 0.13)) return [SK, s];
        // Brows.
        // (P.brows: `up`, metres; `tilt`, the outer ends higher (stern) or lower; `thick`; `light`, paler)
        const yb = y - (BR.up || 0) - (BR.tilt || 0) * (side - 0.46) * 0.5, th = BR.thick || 0;
        if (side > 0.24 && side < 0.68 && (W ? yb > 0.166 - th && yb < 0.172 + th : yb > 0.162 - th && yb < 0.173 + th - (side > 0.55 ? 0.003 : 0)))
          return [hair[0], Math.max(0.06, hair[1] - 0.18) + (BR.light || 0) + (hash(x, row, 4) - 0.5) * 0.08];
        // The eyes: in shadow under the brow, a lid, the white, the iris.
        if (y > 0.133 && y <= 0.163 && side > 0.2 && side < 0.72) {
          const eye = side > 0.3 && side < 0.6;
          if (eye && y > 0.141 && y < 0.156) {
            const c = (side - 0.45) * 20;
            if (y > 0.152) return [SK, sk - 0.32];                       // the upper lid, lashes
            if (Math.abs(c) < 1.1) return ["soot", y > 0.146 ? 0.2 : 0.35];   // the iris, the pupil
            if (Math.abs(c) < 2.8) return ["pale", 0.24 + (y < 0.145 ? -0.06 : 0)];
            return [SK, sk - 0.22];                                      // the corners
          }
          if (eye && y >= 0.137 && y <= 0.141) return [SK, s - 0.1];    // the lower lid
          // the socket: deep under the brow, less beside the eye, a little under it
          const edge = side < 0.26 || side > 0.64 ? 0.5 : 1;
          return [SK, s - (y > 0.156 ? 0.13 : y > 0.141 ? 0.08 : 0.035) * edge];
        }
        // Age: a furrowed brow, crow's feet, lines from the nose, a lean jaw.
        if (P.old) {
          if (side > 0.15 && side < 0.8 && (Math.abs(y - 0.185) < 0.0025 || Math.abs(y - 0.196) < 0.0025)) return [SK, s - 0.12];
          if (side > 0.68 && side < 0.82 && y > 0.135 && y < 0.16 && (row + x) % 3 === 0) return [SK, s - 0.12];
          if (side > 0.17 && side < 0.23 && y > 0.06 && y < 0.098 && !(P.beard && P.beard[2])) return [SK, s - 0.14];
          if (side > 0.6 && side < 0.95 && y > 0.04 && y < 0.09) s -= 0.05;
        }
        // The beard and moustache, in strands: the moustache over the lip
        // and down past the mouth's corners, the beard on the chin and
        // along the jaw (a full one up the cheeks), the mouth showing.
        if (P.beardTo) {
          const rag = (hash(x, 3, 71 + P.seed) - 0.5) * 0.007, t = longer(LIP) - y0;
          const low = 0.0835 - side * 0.05, high = 0.0935 - Math.max(0, side - 0.12) * 0.034; // the moustache, falling to either side
          if (side < 0.44 && y < high && y > low) {
            const m = beardHair(P, x, w, t);
            m[1] += 0.07 - (side < 0.03 ? 0.14 : 0) - (y < low + 0.0025 ? 0.08 : 0);
            return m;
          }
          if (side < 0.17 && y > 0.0765 && y <= 0.084) return [SK, sk - 0.32];            // the mouth, in its shadow
          if (side < 0.14 && y > 0.071 && y <= 0.0765) return [SK, sk - 0.15];            // the lower lip
          const top = Math.min(0.128, 0.08 + (P.beardTop || 0) + Math.max(0, side - 0.3) * 0.04) + rag;
          if (y < top && side < 1.95) {
            const c = beardHair(P, x, w, t);
            if (side < 0.16 && y > 0.064 || side < 0.46 && y > low - 0.005) c[1] -= 0.12;   // under the lip, under the moustache
            if (y > top - 0.005) c[1] += (hash(x, row, 72) - 0.5) * 0.1;
            return c;
          }
        } else if (P.beard) {
          const B = P.beard, bv = B[1] + (m(x, row) - 0.5) * 0.1 + (strand(x, row) - 0.5) * 0.16 - (B[2] ? 0.06 : 0);
          if (side < (B[2] ? 0.1 : 0.15) && Math.abs(y - 0.079) < (B[2] ? 0.0014 : 0.002)) return [SK, sk - 0.3]; // the mouth
          const hair = B[2] ? locks(x, row) : 0; // (a full one in locks)
          if (y > 0.0805 && y < 0.092 && side < 0.28 - (y - 0.0805) * 6) return [B[0], bv - 0.05 + (B[2] ? hair - 0.02 : y > 0.088 ? 0.03 : 0)]; // moustache
          if (!B[2] && side > 0.17 && side < 0.27 && y > 0.066 && y <= 0.0805) return [B[0], bv - 0.05];     // its ends
          // (a full beard's edge runs up the cheek from the moustache's corner to the ear)
          const top = B[2] ? Math.min(0.135, 0.083 + Math.max(0, side - 0.25) * 0.045) : 0.073 - Math.max(0, side - 0.5) * 0.03;
          if (y < top && side < (B[2] ? 1.5 : 1.35) && (B[2] || !(side < 0.17 && y > 0.07))) {
            return [B[0], bv + hair + (hash(x, row >> 1, 37) - 0.5) * 0.07 - (y < 0.05 ? 0.04 : 0)];
          }
        }
        // The nose is built; under it, in its shadow, the groove of the lip.
        if (y > 0.083 && y < 0.094 && side < 0.16) s -= 0.04;
        if (y > 0.083 && y < 0.094 && side < 0.03) s -= 0.03;
        // The mouth: a straight dark line, the lower lip a little lit.
        const mw = W ? 0.2 : 0.23, mouth = 0.079 + (P.smile || 0) * (Math.min(1, side / mw) - 0.4); // (its corners up or down)
        if (side < mw && Math.abs(y - mouth) < 0.0022) return [SK, sk - (side > mw - 0.04 ? 0.18 : 0.26)];
        if (side < mw - 0.05 && y < mouth - 0.0022 && y > mouth - 0.008) s += W ? 0.02 : 0.03;
        if (side < mw - 0.04 && y > mouth + 0.0022 && y < mouth + 0.005) s -= 0.04;
        if (y > 0.047 && y < 0.062 && side < 0.1) s += 0.04;                                    // the chin, lit
        if (P.freckles && side > 0.15 && side < 0.75 && y > 0.09 && y < 0.14 && hash(x, row, 13) < 0.07) return [SK, s - 0.07];
        if (P.stubble && y < 0.08 && side < 0.95 && hash(x, row, 31) < 0.22) return [SK, s - 0.06];
        return [SK, s];
      };
    });
    // ---- Headwear cloth -----------------------------------------------------------
    // Painted to the rings they are built of: a band of the picture to
    // each pair of rings (`mark` names the ones that matter: the brow,
    // the chin, the hem), the eight corners round it, the front at a = 0.
    // Where two pieces share a picture (SPLIT), the first takes the top
    // part of it, from row 0 to `to` (a part of the whole).
    const ringOf = function (row, h, n, from, to) { return (((row + 0.5) / h - (from || 0)) / ((to || 1) - (from || 0))) * (n - 1); };
    const RIM = Math.PI / 4; // the corners beside the face
    // In and round a face opening (between rings `from` and `to`): 1 the
    // turned edge, lit; 2 inside it, in its shadow; 3 the hem along it;
    // 4 its stitches.
    const faceEdge = function (kk, side, w, row, from, to) {
      if (kk < from - 0.3 || kk > to + 1.3) return 0;
      if (side < RIM) return kk > from && kk < to + 1 ? ((RIM - side) * w / TAU < 1.5 ? 1 : 2) : 3;
      if (side < RIM + 0.09) return 3;
      return side < RIM + 0.22 && row % 3 === 0 ? 4 : 0;
    };
    const edged = function (e, v, inside) {
      if (e === 1) v[1] += 0.03;
      else if (e === 2) v[1] -= inside;
      else if (e === 3) v[1] -= 0.09;
      else if (e === 4) v[1] += 0.06;
      return v;
    };
    // The gugel's hood, its lining in the shadow of the face opening;
    // below it, its point.
    if (P.gugel === true) {
      const M = hoodRings(P).mark;
      tex(id + "Hood", P.hood[0] === "steel" ? 192 : 96, P.hood[0] === "steel" ? 208 : 128, // (links as fine as the rest of the mail)
        function (w, h) {
        const c = stuff(P.hood, w, h, P.seed + 30, { folds: 12, foldRows: 6 });
        return function (x, row) {
          const a = fromFront(x, w), side = Math.abs(a), v = c(x, row, 0.9);
          if ((row + 0.5) / h > SPLIT.hood) { // the point: seamed underneath, darker to its end
            v[1] = seam(round(x / w * TAU, Math.PI * 1.5, w), row, v[1]) - ((row + 0.5) / h - SPLIT.hood) * 0.3;
            return v;
          }
          const kk = ringOf(row, h, M.n, 0, SPLIT.hood);
          const e = faceEdge(kk, side, w, row, M.brow, M.chin);
          if (e) return edged(e, v, 0.22);
          v[1] = seam(round(a, Math.PI, w), row, v[1]);                        // up the back to the point
          if (kk < 2) v[1] = seam(round(a, 0, w), row, v[1]);                  // and over the crown
          if (kk > M.throat - 0.6 && kk < M.throat + 0.6 && hash(x >> 2, row >> 1, 5) > 0.55) v[1] -= 0.07; // creased round the throat
          if (kk > M.throat) v[1] -= 0.05 * Math.max(0, Math.cos(a * 4));      // falling in folds over the shoulders
          return v;
        };
      });
    }
    // Linen: fine, slubby, soft folds, yellowed in places.
    const linen = function (name, seed, folds, paint) {
      tex(name, 96, 128, function (w, h) {
        const c = wool("pale", P.linen, w, h, P.seed + seed, { folds: folds, foldRows: 5, weave: 0.5 }), yel = noise(w, h, 3, 3, P.seed + seed + 3);
        return function (x, row) {
          const a = fromFront(x, w), side = Math.abs(a), v = c(x, row, 0.7);
          v[1] -= (yel(x, row) - 0.5) * 0.08;
          return paint(a, side, x, row, v, w, h) || v;
        };
      });
    };
    // Along a hem at ring `at` (the cloth's last before it turns under): turned, stitched.
    const hemAt = function (kk, at, x, v) {
      if (kk > at + 0.75) v[1] -= 0.1;
      else if (kk > at + 0.55 && x % 3 === 0) v[1] += 0.06;
      return v;
    };
    const hw = P.headwear;
    if (hw === "coif") {
      const M = coifRings(P).mark;
      linen(id + "Linen", 31, 10, function (a, side, x, row, v, w, h) {
        const kk = ringOf(row, h, M.n);
        const e = faceEdge(kk, side, w, row, M.brow, M.hem);
        if (e) return edged(e, v, 0.12);
        if (kk > M.hem - 1) hemAt(kk, M.hem - 1, x, v);
        v[1] = seam(round(a, Math.PI, w), row, v[1]);          // seamed front to back over the crown
        if (kk < 3) v[1] = seam(round(a, 0, w), row, v[1]);
        return v;
      });
    }
    if (hw === "veil") {
      const MW = wimpleRings(P).mark, MV = veilRings(P).mark;
      linen(id + "Linen", 31, 8, function (a, side, x, row, v, w, h) {
        if ((row + 0.5) / h > SPLIT.veil) { // the wimple
          const kk = ringOf(row, h, MW.n, SPLIT.veil, 1);
          const e = faceEdge(kk, side, w, row, MW.brow, MW.chin);
          if (e) return edged(e, v, 0.12);
          if (kk > MW.chin + 0.5 && side < 1.2 && (x + (row >> 2)) % 9 === 0) v[1] -= 0.08; // drawn in folds under the chin
          return v;
        }
        const kk = ringOf(row, h, MV.n, 0, SPLIT.veil), fv = (row + 0.5) / h;
        // (the last rows: the hem of the fall, veilFall, turned and stitched)
        if (fv > SPLIT.veil - 0.022 && side > 1.0) { v[1] -= 0.1; return v; }
        if (fv > SPLIT.veil - 0.03 && side > 1.0 && x % 3 === 0) v[1] += 0.06;
        const e = faceEdge(kk, side, w, row, MV.brow, MV.n);
        if (e) return edged(e, v, 0.14);
        if (kk > MV.brow + 1 && side > 2.2) v[1] -= 0.05 * Math.max(0, Math.cos(a * 8)); // falling in folds behind
        return v;
      });
    }
    if (hw === "gebende") {
      const M = gebendeRings(P).mark;
      const strand = noise(96, 128, 30, 4, P.seed + 37);
      linen(id + "Linen", 31, 10, function (a, side, x, row, v, w, h) {
        const kk = ringOf(row, h, M.n);
        const e = faceEdge(kk, side, w, row, M.brow, M.chin);
        if (e) return edged(e, v, 0.12);
        // Behind the barbette, the net over her hair: linen thread knotted in lozenges.
        if (side > 2.0 && kk > M.brow - 0.6) {
          if (side < 2.08) return ["bark", 0.3];                                       // its drawstring edge
          const d1 = (x + row) % 8, d2 = (x - row + 800) % 8;
          if (d1 === 0 && d2 === 0) return ["pale", 0.3];
          if (d1 === 0 || d2 === 0) return ["pale", 0.2];
          return [P.hair[0], P.hair[1] - 0.03 + (strand(x, row) - 0.5) * 0.16];
        }
        if (side > 1.9 && side <= 2.0) v[1] -= 0.08;                                    // the barbette's edge
        return v;
      });
      // The fillet: stiff, pleated, crimped along its top edge.
      tex(id + "Cap", 64, 64, function (w, h) {
        const c = wool("pale", P.cap[1], w, h, P.seed + 32, { folds: 4, foldRows: 2, weave: 0.3 });
        return function (x, row) {
          const kk = ringOf(row, h, 4), v = c(x, row, 0.4);
          if (kk < 1) { v[1] -= 0.1; return v; }                                       // the top, inside its rim
          const pleat = (x * 16 / w) % 1;
          v[1] += pleat < 0.2 ? 0.08 : pleat > 0.6 ? -0.07 : 0;
          if (kk < 1.15) v[1] += x % 2 ? 0.08 : -0.06;                                 // crimped
          if (kk > 1.9) v[1] -= 0.12;                                                  // its lower edge
          return v;
        };
      });
    }
    if (hw === "kerchief") {
      const M = kerchiefRings(P).mark;
      linen(id + "Linen", 31, 9, function (a, side, x, row, v, w, h) {
        if ((row + 0.5) / h > SPLIT.kerchief) { if ((x + row) % 7 === 0) v[1] -= 0.1; return v; } // the knot and its ends
        const kk = ringOf(row, h, M.n, 0, SPLIT.kerchief);
        if (kk > M.hem - 1) hemAt(kk, M.hem - 1, x, v);
        if (side > 2.7 && kk > 3) v[1] -= 0.04 * (kk - 3);                             // drawn tight to the knot
        return v;
      });
    }
    // A felt cap: fulled wool, no weave; the rolled brim lit along its top, dark under it.
    if (hw === "cap") {
      const M = capRings(P).mark;
      tex(id + "Cap", 64, 64, function (w, h) {
        const n = noise(w, h, 8, 6, P.seed + 32);
        return function (x, row) {
          const kk = ringOf(row, h, M.n);
          let v = P.cap[1] + (n(x, row) - 0.5) * 0.1 + (hash(x, row, 7) - 0.5) * 0.05;
          if (kk > M.roll - 0.5 && kk < M.roll + 0.2) v += 0.06;
          else if (kk > M.roll + 0.8) v -= 0.08;
          return [P.cap[0], v];
        };
      });
    }
    // A plait: three strands crossing, seen as a chevron; the ribbon at its end.
    if (P.braids || P.headwear === "gebende") tex(id + "Braid", 24, 96, function (w, h) {
      return function (x, row) {
        if (row > h - 6 && P.braids) return ["madder", 0.42 + (row % 2 ? 0.04 : -0.04)];
        const off = x < w / 2 ? x : w - 1 - x, band = Math.floor((row * 2 + off) / 6) % 2;
        return [P.hair[0], P.hair[1] + (band ? 0.05 : -0.06) - (((row * 2 + off) % 6) === 0 ? 0.08 : 0) + (hash(x, row, 3) - 0.5) * 0.06];
      };
    });
    // Locks of hair modelled on their own (js/models/guard.js).
    if (P.fringe || P.mane) tex(id + "Hair", 24, 32, function (w, h) {
      const strand = noise(w, h, 12, 2, P.seed + 29);
      return function (x, row) {
        return [P.hair[0], P.hair[1] + (strand(x, row) - 0.5) * 0.18 - row / h * 0.05 + (P.mane ? 0.04 : 0) + (hash(x, row >> 2, 41) - 0.5) * 0.08];
      };
    });
    if (P.beard) tex(id + "Beard", P.beardTo ? 128 : 32, P.beardTo ? 32 : 48, function (w, h) {
      const strand = noise(w, h, 16, 2, P.seed + 23);
      return function (x, row) {
        if (P.beardTo) { const t = longer(LIP) - longer(0.045) + (row + 0.5) / h * (longer(0.045) - longer(P.beardTo[0])); return beardHair(P, x, w, t); }
        return [P.beard[0], P.beard[1] - (P.beard[2] ? 0.06 : 0) + (strand(x, row) - 0.5) * 0.2 - row / h * 0.08 + (hash(x, row >> 1, 37) - 0.5) * 0.07 + (P.beard[2] ? locks(x, row) : 0)];
      };
    });
  }

  // ---- What they carry ------------------------------------------------------
  // A man's sack and a woman's basket, each a part of its own hung on the
  // torso ("sack", "basket"), and the arm that holds it bent to it every
  // frame (carryPose, below).
  //
  // The sack: slung over the right shoulder, its weight on his back, the
  // gathered neck drawn forward over the shoulder and down through the
  // right fist, which holds it in front of the collarbone, thumb towards
  // the shoulder, the elbow hanging under it.
  // The basket: its handle over the left forearm, bent across in front;
  // it hangs plumb from there at her hip, whatever her body does.
  const SACK = {
    fist: V(-0.15, HIP + 0.485, 0.2),              // rig space
    run: V(0, -0.66, 0.7513),                      // the neck's way through the fist, to the mouth
    // (steep enough that the hand grips it with the wrist straight)
    pole: V(-0.7, -1, 0.12),
  };
  const BASKET = {
    wrist: V(0.222, HIP + 0.33, 0.285),            // rig space: where her wrist is held
    pole: V(0.9, -1, -0.1),
    along: 0.5,                                    // how far down the forearm the handle lies
    over: 0.062,                                   // and how far over the arm's middle
    drop: 0.19,                                    // the handle's crown to the rim
    r: 0.142, deep: 0.155,
  };
  const inTorso = function (p) { return V(p.x - J.torso[0], p.y - J.torso[1], p.z - J.torso[2]); };

  // The sack's rings, mouth first, down the back to its foot: a flat seam
  // with a corner at either end, as a sewn sack has. Each: x, y (over the
  // hips), z, half width, half depth.
  function sackRings(P) {
    const g = (P.girth || 1) - 1, F = SACK.fist, D = SACK.run;
    const on = function (k, w, h) { return R(F.x + D.x * k, F.y + D.y * k, F.z + D.z * k, w, h); };
    // (gathered cloth: every other corner drawn in, so it stands in pleats)
    const pleat = function (k, r) { r.shape = function (a) { return Math.round((a / TAU) * 8 - 0.5) & 1 ? 1 - k : 1 + k * 0.6; }; return r; };
    return [
      pleat(0.24, on(0.12, 0.06, 0.046)),     // 0 the mouth's edge, fanned out
      on(0.075, 0.027, 0.025),                     // 1 the cord
      // (through the fist it is squeezed smaller than the fist is thick,
      // 0.058 with the fingers round it, or it comes out of the hand)
      on(0.05, 0.02, 0.026),                       // 2 out of the fist
      on(-0.05, 0.02, 0.026),                      // 3 into it
      pleat(0.12, on(-0.085, 0.04, 0.036)),        // 4 swelling again behind it
      pleat(0.14, H(-0.166, 0.6, 0.01, 0.06, 0.044)), // 5 over the shoulder
      pleat(0.09, H(-0.15, 0.562, -0.13 - g * 0.05, 0.112, 0.074)), // 6 behind it, filling out
      H(-0.115, 0.43, -0.24 - g * 0.1, 0.172, 0.122),
      H(-0.092, 0.11, -0.316 - g * 0.14, 0.222, 0.182), // 8 the belly of it
      H(-0.088, -0.06, -0.295 - g * 0.14, 0.192, 0.07), // 9 the seam at its foot
    ];
  }
  const alongOf = function (rings) { // where each ring falls down the picture, 0..1
    const at = [0];
    for (let i = 1; i < rings.length; i++) {
      const a = rings[i - 1].at, c = rings[i].at;
      at.push(at[i - 1] + Math.hypot(a[0] - c[0], a[1] - c[1], a[2] - c[2]));
    }
    return at.map(function (v) { return v / at[at.length - 1]; });
  };
  // Sackcloth, the whole sack in one picture: gathers running out of the
  // neck and dying away over the belly, the cord round the mouth, a seam
  // up each side, a mended corner, and the dirt of every floor at its foot.
  Game.defineTexture("pzSack", 128, 128, { metres: [1, 1], blend: true }, function (w, h) {
    const big = noise(w, h, 5, 5, 221), mid = noise(w, h, 14, 10, 222), fold = noise(w, h, 22, 3, 223);
    // The gathers: creases of their own lengths, wandering a little.
    const crease = [];
    for (let x = 2; x < w - 2; x += 6 + Math.floor(hash(x, 1, 225) * 8)) crease.push([x, 0.35 + 0.65 * hash(x, 2, 225), (hash(x, 3, 225) - 0.5) * 7]);
    const at = alongOf(sackRings({})).map(function (v) { return v * h; });
    return function (x, row) {
      const y = h - 1 - row; // (a loft's picture starts at its bottom row)
      if (y >= at[1] - 2.5 && y < at[1] + 2.5) { // the cord, two turns of it
        const r = Math.floor(y - at[1] + 2.5);
        return ["straw", r === 2 ? 0.16 : 0.42 + ((x + r * 2) % 5 < 2 ? -0.16 : 0.08)];
      }
      let v = 0.47 + ((x + y) & 1 ? 0.025 : -0.025) + (y % 3 === 0 ? -0.03 : 0.01);
      v += (big(x, y) - 0.5) * 0.2 + (mid(x, y) - 0.5) * 0.12;
      // (gathers: deep at the neck, gone by the belly)
      const g = y < at[5] ? 1 : Math.pow(Game.clamp(1 - (y - at[5]) / (at[8] - at[5]), 0, 1), 0.8);
      v += (fold(x, y) - 0.5) * 0.4 * g;
      const down = Game.clamp((y - at[3]) / (at[8] - at[3]), 0, 1);
      for (let i = 0; i < crease.length; i++) {
        const c = crease[i], left = 1 - down / c[1];
        if (left <= 0) continue;
        const d = x - Math.round(c[0] + c[2] * down);
        if (d === 0) v -= 0.12 + 0.24 * left; else if (d === 1) v += 0.1 + 0.08 * left;
      }
      if (y > at[1] - 6 && y < at[1] + 6) v -= 0.12; // in the cord's shade
      if (y < 2) v += 0.12;                          // the mouth's turned hem
      // The side seams, stitched over.
      const s = Math.min(Math.abs(x - 56), Math.abs(x - 120));
      if (y > at[6]) { if (s === 0) v -= 0.26; else if (s === 1) v += y % 4 < 2 ? 0.2 : -0.04; }
      // A patch on the side that shows, its stitches round it.
      const px = x - 90, py = y - (at[8] - 4);
      if (px >= 0 && px < 17 && py >= 0 && py < 15) {
        const edge = px === 0 || px === 16 || py === 0 || py === 14;
        if (edge) return ["earth", (px + py) % 3 ? 0.14 : 0.85];
        v -= 0.17;
      }
      v -= 0.24 * Game.smoothstep(h - 18, h, y) + (y > h - 3 ? 0.08 : 0);
      return ["earth", Game.clamp(v, 0.06, 0.9)];
    };
  });
  function drawSack(b, P) {
    b.tinted(P.sackTint || 1, function () {
      b.loft("pzSack", sackRings(P), 8, { fit: true, start: true, end: true, turn: 0.5 });
    });
  }

  // Wickerwork, the basket's wall in one picture from its foot (row 31) to
  // the rim: weavers over and under upright stakes, a thick plaited band
  // round the rim. `cloth`: a corner of the cloth inside hangs out over it.
  function wicker(name, cloth) {
    Game.defineTexture(name, 160, 32, { metres: [0.9, 0.18], blend: true }, function (w, h) {
      const n = noise(w, h, 10, 4, 211), fine = noise(w, h, 60, 16, 212);
      return function (x, y) {
        if (cloth) {
          const cx = Math.abs(x - 104), d = 20 - cx * 1.15 - y; // (a corner, point down)
          if (d >= 0) return ["pale", d < 1.5 ? 0.3 : 0.5 + (cx % 7 === 0 ? -0.1 : 0.03) + (n(x, y) - 0.5) * 0.2];
          if (d > -2.5) return ["straw", 0.12];
        }
        if (y < 6) { // the rim's plait
          const t = (x + y * 1.5) % 8;
          return ["straw", (t < 1.5 ? 0.14 : 0.46 + (y < 2 ? 0.1 : y > 4 ? -0.14 : 0)) + (fine(x, y) - 0.5) * 0.1];
        }
        const stake = Math.floor(x / 8), row = Math.floor((y - 6) / 3), over = (stake + row) & 1, in3 = (y - 6) % 3, u = x % 8;
        let v = in3 === 2 ? 0.16 : in3 === 0 ? 0.5 : 0.4;    // a round rod, dark between it and the next
        if (!over) v *= u < 2 || u > 5 ? 0.6 : 0.42;          // going behind the stake
        if (!over && (u === 3 || u === 4)) v = 0.5;           // the stake itself
        v += (n(x, y) - 0.5) * 0.14 + (fine(x, y) - 0.5) * 0.08 - (y > 26 ? 0.08 : 0);
        return ["straw", Game.clamp(v, 0.04, 0.85)];
      };
    });
  }
  wicker("pzWicker", false);
  wicker("pzWickerCloth", true);
  Game.defineTexture("pzWithy", 32, 16, { metres: [0.3, 0.06], blend: true }, function (w, h) { // the handle, bound round
    const n = noise(w, h, 6, 4, 213);
    return function (x, y) { const t = (x + y) & 7; return ["straw", (t < 2 ? 0.18 : t < 4 ? 0.5 : 0.4) + (n(x, y) - 0.5) * 0.14]; };
  });
  Game.defineTexture("pzCrust", 32, 32, { metres: [0.2, 0.2], blend: true }, function (w, h) { // a dark loaf end to end, slashed across
    const n = noise(w, h, 6, 6, 241);
    return function (x, y) {
      const cut = (y + (x >> 2)) % 9;
      if (y > 5 && y < 27 && x > 2 && x < 20 && cut < 2) return ["straw", cut ? 0.5 : 0.78];
      return ["bay", 0.86 + (n(x, y) - 0.5) * 0.34 - (y < 4 || y > 27 ? 0.12 : 0)];
    };
  });
  Game.defineTexture("pzApple", 16, 16, { metres: [0.12, 0.12], blend: true }, function (w, h) {
    const n = noise(w, h, 4, 4, 251);
    return function (x, y) { const v = n(x, y); return v > 0.68 ? ["straw", 0.5] : ["madder", 0.5 + v * 0.45]; };
  });
  // A basket's heap seen from above: apples (or turnip tops) close together, dark between.
  Game.defineTexture("pzApples", 48, 48, { metres: [0.3, 0.3], blend: true }, function (w, h) {
    const n = noise(w, h, 8, 8, 255);
    return function (x, y) {
      const r = Math.floor(y / 9), u = (((x + (r & 1) * 5) % 10) + 10) % 10 - 4.5, t = y % 9 - 4, d = Math.hypot(u, t), q = hash(Math.floor((x + (r & 1) * 5) / 10), r, 256);
      if (d > 4.7) return ["bark", 0.06];
      const v = 0.3 + q * 0.2 - (u + t) * 0.045 - (d > 3.8 ? 0.14 : 0) + (n(x, y) - 0.5) * 0.1;
      return Math.hypot(u + 0.5, t + 0.5) < 0.8 ? ["bark", 0.12] : q > 0.72 && u < 1 ? ["straw", 0.16 + v * 0.6] : ["madder", 0.3 + v * 0.8];
    };
  });
  Game.defineTexture("pzTops", 48, 48, { metres: [0.3, 0.3], blend: true }, function (w, h) {
    const n = noise(w, h, 9, 9, 257);
    return function (x, y) { const a = n(x, y) * 14 + x * 0.7, t = ((a % 5) + 5) % 5; return ["moss", (t < 1 ? 0.12 : t < 2 ? 0.8 : 0.42) + (hash(x, y, 258) - 0.5) * 0.12]; };
  });
  Game.defineTexture("pzLeaf", 32, 32, { metres: [0.16, 0.16], blend: true }, function (w, h) { // cabbage and leek: pale ribs
    const n = noise(w, h, 7, 7, 252);
    return function (x, y) {
      const rib = (x + Math.floor(n(x, y) * 6)) % 8 === 0;
      return ["moss", rib ? 0.98 : 0.5 + (n(x, y) - 0.5) * 0.6];
    };
  });
  Game.defineTexture("pzTurnip", 16, 16, { metres: [0.12, 0.12], blend: true }, function (w, h) { // root (the loft's start) to crown
    const n = noise(w, h, 4, 4, 253);
    return function (x, y) { const v = (n(x, y) - 0.5) * 0.3; return y < 2 ? ["moss", 0.9] : y + n(x, 3) * 4 < 9 ? ["madder", 0.42 + v] : ["pale", 0.6 + v]; };
  });
  Game.defineTexture("pzLeek", 16, 32, { metres: [0.05, 0.3], blend: true }, function (w, h) { // white root to green leaves
    const n = noise(w, h, 8, 3, 254);
    return function (x, y) {
      const k = h - 1 - y, v = (n(x, y) - 0.5) * 0.3 - (x % 4 === 0 ? 0.16 : 0);
      return k < 12 ? ["pale", 0.72 + v] : k < 16 ? ["moss", 0.98 + v * 0.5] : ["moss", 0.62 + v];
    };
  });

  // A round of points at height y, `n` of them, going the way that makes
  // walls built upwards face out.
  const roundOf = function (n, r, y) {
    const out = [];
    for (let i = 0; i < n; i++) { const a = (i + 0.5) / n * TAU; out.push(V(Math.cos(a) * r, y, -Math.sin(a) * r)); }
    return out;
  };
  // Walls from one round to the next; vs: where each falls down the picture.
  function rounds(b, tex, rs, vs) {
    const n = rs[0].length;
    for (let k = 0; k + 1 < rs.length; k++) for (let i = 0; i < n; i++) {
      const j = (i + 1) % n, u0 = i / n, u1 = (i + 1) / n;
      b.quad(tex, rs[k][i], rs[k][j], rs[k + 1][j], rs[k + 1][i], { uv: [[u0, 1 - vs[k]], [u1, 1 - vs[k]], [u1, 1 - vs[k + 1]], [u0, 1 - vs[k + 1]]] });
    }
  }
  function lid(b, tex, r, c, down) {
    r.forEach(function (p, i) { const q = r[(i + 1) % r.length]; if (down) b.tri(tex, c, q, p); else b.tri(tex, c, p, q); });
  }
  // The basket, hung from its handle's crown at the origin.
  function drawBasket(b, P) {
    const N = 8, r = BASKET.r, rim = -BASKET.drop, foot = rim - BASKET.deep, load = P.load || "bread";
    const wall = load === "bread" ? "pzWickerCloth" : "pzWicker";
    // (its rim's band and its weave are painted: "pzWicker")
    const W = [roundOf(N, r * 0.72, foot), roundOf(N, r + 0.004, rim - 0.034), roundOf(N, r + 0.01, rim), roundOf(N, r - 0.016, rim), roundOf(N, r - 0.02, rim - 0.035)];
    rounds(b, wall, W, [1, 0.2, 0.02, 0.1, 0.2]);
    lid(b, wall, W[0], V(0, foot, 0), true);
    // The handle: a bent rod bound with withy, from inside the rim's band
    // on one side over to the other.
    const hr = r + 0.002, arch = [], M = 5;
    for (let i = 0; i <= M; i++) {
      const a = i / M * Math.PI;
      arch.push(R(-hr * Math.cos(a) * (i === 0 || i === M ? 1 : 1.02), rim - 0.02 + (BASKET.drop + 0.02) * Math.pow(Math.sin(a), 0.85), 0, 0.017, 0.012));
    }
    b.loft("pzWithy", arch, 4, { start: true, end: true, side: [0, 0, 1], turn: 0.5 });
    // What is in it, on a floor just under the rim.
    const on = function (p) { return [0.5 + p.x / 0.3, 0.5 + p.z / 0.3]; }; // (its picture laid flat over it)
    const heap = function (tex, k, up) { // a mound of cloth (or straw) filling it
      const m = roundOf(N, r * 0.55, rim + up * 0.8);
      m.forEach(function (p, i) { p.y += (i % 3 - 1) * 0.007; });
      const outer = roundOf(N, r - 0.012, rim - 0.03);
      b.tinted(k, function () {
        for (let i = 0; i < N; i++) { const j = (i + 1) % N; b.quad(tex, outer[i], outer[j], m[j], m[i], { uv: [on(outer[i]), on(outer[j]), on(m[j]), on(m[i])] }); }
        const c = V(0, rim + up, 0);
        m.forEach(function (p, i) { const q = m[(i + 1) % N]; b.tri(tex, c, p, q, { uv: [on(c), on(p), on(q)] }); });
      });
    };
    const loaf = function (x, z, turn, y, k) {
      b.at(x, rim + y, z, { y: turn, z: 0.1 }, function () {
        b.loft("pzCrust", [R(-0.082 * k, -0.004, 0, 0.022, 0.018), R(-0.05 * k, 0, 0, 0.046, 0.036), R(0.05 * k, 0, 0, 0.046, 0.036), R(0.082 * k, -0.004, 0, 0.022, 0.018)],
          5, { fit: true, start: true, end: true, side: [0, 0, 1] });
      });
    };
    const lump = function (tex, s, x, y, z, k) { b.tinted(k || 1, function () { b.rock(tex, s, s * 0.88, s, x, rim + y, z, 0.07); }); };
    if (load === "bread") {
      heap("linen", 0.8, 0.012);
      loaf(-0.02, -0.055, 0.3, 0.016, 1); loaf(0.012, 0.045, -0.2, 0.014, 1);
    } else if (load === "apples") {
      heap("pzApples", 0.85, 0.012);
      [[-0.05, -0.04], [0.055, -0.012], [-0.012, 0.055]].forEach(function (p, i) { lump("pzApple", 0.038, p[0], 0.02, p[1], 0.82 + i * 0.1); });
    } else if (load === "greens") {
      heap("pzLeaf", 0.45, -0.012);
      lump("pzLeaf", 0.066, -0.05, 0.012, -0.03, 1); lump("pzLeaf", 0.06, 0.055, 0.008, -0.04, 0.85); lump("pzLeaf", 0.058, 0.015, 0.008, 0.062, 0.93);
    } else if (load === "roots") { // turnips on their greens, crowns up or lolling
      heap("pzTops", 0.8, 0.0);
      [[-0.055, -0.045, 0.9], [0.06, -0.01, -0.8], [-0.015, 0.06, 0.6]].forEach(function (p, i) {
        b.at(p[0], rim + 0.014, p[1], { y: i * 1.3, z: p[2] }, function () {
          b.loft("pzTurnip", [R(0, -0.046, 0, 0.008, 0.008), R(0, 0.0, 0, 0.042, 0.042), R(0, 0.038, 0, 0.014, 0.014)], 5, { fit: true, start: true, end: true });
        });
      });
    } else { // leeks laid along the basket, their leaves out over the rim in front, a cabbage behind
      heap("pzLeaf", 0.45, -0.012);
      lump("pzLeaf", 0.056, 0.05, 0.004, -0.055, 1);
      [[-0.065, -0.1, 0], [-0.015, 0.06, 0.008], [0.045, 0.24, 0.003]].forEach(function (p, i) {
        b.at(p[0], rim + 0.012 + p[2], -0.01, { y: p[1] }, function () {
          b.loft("pzLeek", [R(0, 0, -0.095, 0.017, 0.016), R(0, 0.01, 0.09, 0.022, 0.016), R(0.008 * (i % 2 ? 1 : -1), 0.002, 0.2 + 0.015 * (i % 2), 0.034, 0.006)],
            4, { fit: true, start: true, end: true });
        });
      });
    }
  }

  // ---- Building one ----------------------------------------------------------
  function build(P, carry, ARM) {
    const id = P.id, T = torsoOf(P), S = skirtOf(P), HEADR = headOf(P), k = P.headK;
    // Nothing is built that is never seen: the legs above the calf in a
    // skirt to the ground, and the crown and back of a head under a hood,
    // a veil or a net (only its face, from the brow down, is).
    const hidden = P.length === "ankle" && !P.hitched && !P.hem;
    const covered = !P.on && (P.gugel === true || P.headwear === "veil" || P.headwear === "gebende");
    const capped = covered || !P.on && (P.headwear === "cap" || P.headwear === "kerchief");
    return function (r) {
      r.part("hips", null, J.hips, function (b) {
        if (P.on && P.on.hips) P.on.hips(b, S);
        if (P.woman) hitchedSkirt(b, id + "Skirt", S, !P.hitched);
        else b.loft(id + "Skirt", S, SIDES, { fit: true, start: true, end: true, turn: TURN }); // (a man's in fewer triangles)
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
        // A cow's horn, to blow: its tip up at the belt, curving down to its mouth.
        if (P.horn) hang(0.14 * g, 0.06, -0.12, 0.026, function () {
          b.loft("pzHorn", [R(-0.004, 0.0, 0, 0.007, 0.007), R(-0.004, -0.08, 0, 0.016, 0.014), R(0.014, -0.148, 0.004, 0.025, 0.02)], 4, { fit: true, end: true, side: [1, 0, 0], turn: 0.5 });
        });
        // Keys on a ring hung from the girdle.
        if (P.keys) hang(0.06, 0.07, -0.07, 0.004, function () {
          b.box("pzIron", 0.006, 0.14, 0.006, 0, -0.14, 0);       // the ring's shank and the keys' stems
          b.box("pzIron", 0.035, 0.012, 0.004, 0.006, -0.135, 0); // their bits, side by side
        });
      });
      r.part("torso", "hips", J.torso, function (b) {
        if (P.on && P.on.torso) P.on.torso(b);
        b.loft(id + "Torso", T, SIDES, { fit: true, start: true, end: true, turn: TURN });
        if (P.gugel === "down") sheet(b, id + "Torso", rollRings(P), { two: true, v: [torsoV(P, 0.43), torsoV(P, 0.4)] });
        if (P.gugel === true) { const M = hoodRings(P).mark; sheet(b, id + "Hood", capeRings(P), { two: true, v: [(M.throat - 0.5) / (M.n - 1) * SPLIT.hood, SPLIT.hood] }); }
        // A veil's fall over the shoulders and down the back.
        if (P.headwear === "veil") sheetLow(b, id + "Linen", veilFall(P), { v: [SPLIT.fall, SPLIT.veil] });
        // The neck: slimmer than the farmer's, a woman's slimmer still.
        const nk = P.woman ? 0.78 : 0.86;
        // From the collar's top (the body's top ring, just inside it) straight
        // up into the head: none of it under the collar.
        const neck = [H(0, P.woman ? 0.594 : 0.598, 0.014, 0.062 * nk, 0.06 * nk), H(0, 0.68 + (P.headUp || 0), 0.03 + (P.headOut || 0), 0.04 * nk, 0.04 * nk)];
        if (P.neck) P.neck(neck);
        b.loft(id + "Skin", neck, 6, { fit: true, start: true }); // (open at the top, in the head)
      });
      if (carry === "bag") r.part("sack", "torso", SACK.fist.toArray(), function (b) { drawSack(b, P); });
      if (carry === "basket") {
        const at = [0.28, HIP + 0.31, 0.2]; // (where the handle lies is set by the pose)
        r.part("basket", "torso", at, function (b) { b.at(at[0], at[1], at[2], 0, function () { drawBasket(b, P); }); });
      }
      r.part("head", "torso", [0, J.head[1] + (P.headUp || 0), J.head[2] + (P.headOut || 0)], function (b) {
        b.at(0, HIP + 0.6 + (P.headUp || 0), 0.022 + (P.headOut || 0), 0, function () {
          if (P.on && P.on.head) P.on.head(b);
          { // (in two triangles to a face, fewer: see sheet)
            const G0 = gauge(P), y0 = HEADR[0].at[1], y1 = HEADR[HEADR.length - 1].at[1];
            const grown = P.beardTo && beardedHead(P);
            if (grown) {
              sheet(b, id + "Head", grown.head, { two: true, start: false, end: false, skip: capped && function (k) { return k < 1; }, vs: HEADR.slice(0, 7).map(function (r) { return (y0 - r.at[1]) / (y0 - y1); }) });
              sheet(b, id + "Beard", grown.beard, { two: true, start: false, endTex: id + "Skin", vs: [0, 0.55, 1, 0.5] });
            } else sheet(b, id + "Head", HEADR.map(function (r) { return G0.ring(r.at[1], 0); }), {
              two: true, start: false, end: !covered, skip: capped && function (k, i) { return k < 1 || covered && i > 3; }, endTex: P.beard ? id + "Beard" : id + "Skin",
              vs: HEADR.map(function (r) { return (y0 - r.at[1]) / (y0 - y1); }),
            });
          }
          if (!capped) crownOf(b, P);
          noseOf(b, P);
          if (earsShow(P)) { earOf(b, P, 1); earOf(b, P, -1); }
          const hw = P.headwear;
          // The headwear, built over the head's corners (gauge, above).
          const G = gauge(P);
          // A straw hat: a wide plaited brim drooping a little, its
          // underside up to the head; a low round crown.
          if (hw === "straw") {
            const y0 = G.Y(0.207), z0 = G.zc - 0.004;
            if (P.pouch || P.knife) b.lathe("strawHat", HAT.slice().reverse().map(function (p) { return [p[0] * k, p[1] * k]; }), 8, { y: y0, z: z0, cap: "strawHat", bottom: true });
            else sheet(b, id + "Pouch", HAT.map(function (p) { return oval(y0 + p[1] * k, p[0] * k, p[0] * k, z0, P.hat && p[0] > 0.2 && function (j, q) { if (j % 4 === 0) q[1] -= 0.02 * k; }); }), { two: true }); // (felt hangs at the sides)
          }
          if (hw === "cap") sheet(b, id + "Cap", capRings(P).rings, { two: true });
          if (P.gugel === true) {
            sheet(b, id + "Hood", hoodRings(P).rings, { two: true, v: [0, SPLIT.hood] });
          }
          if (hw === "coif") sheet(b, id + "Linen", coifRings(P).rings, { two: true });
          if (hw === "veil") {
            sheetLow(b, id + "Linen", veilRings(P).rings, { v: [0, SPLIT.veil] });
            const wr = wimpleRings(P), wc = wr.mark.chin;
            sheetLow(b, id + "Linen", wr.rings, { v: [SPLIT.veil, 1], start: false, skip: function (k, i) { return i > 3 && k < wc; } }); // (not behind, under the veil)
          }
          if (hw === "gebende") {
            sheetLow(b, id + "Linen", gebendeRings(P).rings);
            sheetLow(b, id + "Cap", filletRings(P));
          }
          if (hw === "kerchief") {
            sheetLow(b, id + "Linen", kerchiefRings(P).rings, { v: [0, SPLIT.kerchief] });
            // The knot at the nape, and its two ends hanging from it, close
            // over the cloth of its point.
            const kn = knotAt(P), ky = kn.y, kz = kn.z, kv = { v: [SPLIT.kerchief, 1] };
            // (a knot as big as a walnut; the ends broad, flat on the cloth, splayed)
            sheetLow(b, id + "Linen", tube([R(0, ky, kz + 0.018, 0.022, 0.016), R(0, ky - 0.001, kz - 0.002, 0.026, 0.018), R(0, ky - 0.002, kz - 0.014, 0.016, 0.011)], 4), kv);
            [1, -1].forEach(function (s) {
              const on = function (fy, dx, w, h) { const y = G.Y(fy); return R(s * dx, y, G.at(6, y, 0.008)[2] - h - 0.001, w, h); };
              sheetLow(b, id + "Linen", tube([
                R(s * 0.006, ky, kz + 0.004, 0.013, 0.005), on(0.058, 0.03, 0.014, 0.003),
              ], 4), kv);
            });
          }
          if (P.braids) [1, -1].forEach(function (s) { b.loft(id + "Braid", braidOf(P, s), 4, { fit: true, start: true, end: true }); }); // (four-sided: a plait's ridge down it)
          // A full beard: from inside the jaw, under the chin and along
          // both sides of it, its back into the throat, hanging to a
          // blunt point on the chest and no further.
          if (P.hair3d) P.hair3d(b, G);
          if (P.beard && P.beard[2] && !P.beardTo && !P.locks) sheet(b, id + "Beard", beardRings(P), { two: true });
        });
      });
      // (Its own part, so that it stays on her back when she turns her head, see poseOf.)
      if (P.mane) r.part("mane", "head", [0, J.head[1] + (P.headUp || 0), J.head[2] + (P.headOut || 0)], function (b) {
        b.at(0, HIP + 0.6 + (P.headUp || 0), 0.022 + (P.headOut || 0), 0, function () { b.loft(id + "Hair", maneOf(P), 6, { fit: true, start: true, end: true }); });
      });
      if (P.on && P.on.parts) P.on.parts(r); // (what else hangs from them, or is held)
      [["L", 1], ["R", -1]].forEach(function (e) {
        const n = e[0], s = e[1];
        r.part("arm" + n, "torso", at3(ARM.joints.shoulder, s), function (b) {
          b.loft(id + "Upper", mirror(ARM.upper, s), 6, { fit: true, start: true, end: true, side: [0, 0, 1] });
          if (P.on && P.on.arm) P.on.arm(b, s, ARM);
        });
        r.part("fore" + n, "arm" + n, at3(ARM.joints.elbow, s), function (b) {
          const F = mirror(ARM.fore, s);
          // (bent this far, the end inside the upper arm would stand out
          // behind the elbow: a carrying arm's is drawn in to a point)
          if (carry && n === (carry === "bag" ? "R" : "L")) { F[0].w *= 0.4; F[0].h *= 0.4; }
          b.loft(id + "Fore", F, 6, { fit: true, start: id + "Upper", end: true, side: [0, 0, 1] });
          if (P.on && P.on.fore) P.on.fore(b, s, ARM);
        });
        // The farmer's own fist (the player's model, Game.drawFist in
        // js/held.js), the same standing, walking and running: wrist end
        // up inside the cuff, back of the hand out, thumb forward,
        // darkened to this one's own skin, as the face is (K.inSkin). A little of
        // the wrist shows between cuff and hand, in the same skin.
        r.part("hand" + n, "fore" + n, at3(ARM.joints.wrist, s), function (b) {
          K.inSkin(b, P.skin + 0.35, function () {
            b.loft("handWrist", mirror(ARM.wrist, s), 6, { fit: true, start: true, end: true, side: [0, 0, 1] });
          });
          b.at(s * ARM.fist[0], ARM.fist[1], ARM.fist[2], { x: -ARM.tilt }, function () {
            b.at(0, 0, 0, { x: -Math.PI / 2, y: -s * Math.PI / 2 }, function () {
              K.inSkin(b, P.skin + 0.35, function () { Game.drawFist(b, -s, true, true); });
            });
          });
        });
        r.part("thigh" + n, "hips", at3(J.hip, s), function (b) {
          if (!hidden) b.loft(id + "Thigh", mirror([THIGH[0], THIGH[1], THIGH[4]], s, P.woman ? 0.92 : P.legThick || 1), 6, { fit: true, end: true }); // (straight, under the skirt)
        });
        r.part("shin" + n, "thigh" + n, at3(J.knee, s), function (b) {
          b.loft(id + "Shin", mirror(hidden ? SHIN.slice(2) : SHIN, s, P.woman ? 0.9 : P.legThick || 1), 6, { fit: true, start: true, end: true });
        });
        r.part("foot" + n, "shin" + n, at3(J.ankle, s), function (b) {
          b.loft(id + "Shoe", shoeOf(P, s * 0.1, s), 6, { fit: true, start: true, end: true });
        });
      });
    };
  }

  // Iron and a sheath's leather, the same for all (the textures are many).
  plain("pzIron", "iron", 0.45, 317);
  plain("pzSheath", "bark", 0.2, 318);
  Game.defineTexture("pzHorn", 16, 32, { metres: [0.1, 0.16], blend: true }, function (w, h) { // black at the tip (the loft's start), a thong round it
    const n = noise(w, h, 5, 5, 319);
    return function (x, y) {
      const k = h - 1 - y, v = (n(x, y) - 0.5) * 0.18;
      if (k > 9 && k < 14) return ["bark", k === 11 ? 0.08 : 0.24];
      return k < 9 ? ["soot", 0.5 + v] : ["straw", 0.2 + (k - 9) * 0.013 + v];
    };
  });

  // ---- Standing idle -------------------------------------------------------------
  // What a peasant does with themselves when they are just standing:
  // the walker's stand (legs planted, the base breath) plus their own
  // slow life over it. One shared sway makes ten copies of one puppet,
  // so each has a private tempo and way of carrying their weight (from
  // age, build and character, and fixed by their seed so a reload gives
  // the same person). Everything is scaled by how much they are standing
  // and layered on the walker's pose after it: walking and running keep
  // exactly their own motion, and stopping or setting off blends in and
  // out without a jump.
  function idleOf(P) {
    const old = !!P.old, woman = !!P.woman, girth = woman ? 1 : P.girth || 1;
    // Deterministic 0..1 noise by property, not Math.random (pose must be
    // a function of the state only).
    const frac = function (k) {
      const x = Math.sin((P.seed + 17) * 1.137 + k * 78.233) * 43758.5453;
      return x - Math.floor(x);
    };
    // Periods in seconds: breath, shifting the weight, the head's own scan.
    let breath = 4.35, sway = 9.8, scan = 12.5;
    if (old) { breath = 5.2; sway = 12.4; scan = 15.0; }
    if (woman) { breath *= 0.94; sway *= 0.90; scan *= 1.05; }
    if (girth > 1.04) { breath *= 1.08; sway *= 1.12; }
    // The young and the working woman are quicker; the reeve holds himself.
    if (P.name === "Hob" || P.name === "Tibb" || P.name === "Alys") { breath *= 0.88; sway *= 0.76; scan *= 0.86; }
    if (P.name === "Herry") { sway *= 1.15; scan *= 1.10; }
    const rate = function (sec) { return TAU / sec; };
    const round = function (k) { return (frac(k) - 0.5) * 0.35; }; // (a lead or lag for one arm)
    return {
      breath: rate(breath), breathPhase: frac(0) * TAU,
      sway: rate(sway), swayPhase: frac(1) * TAU,
      scan: rate(scan), scanPhase: frac(2) * TAU,
      breathLean: (0.006 + frac(3) * 0.0025) * (old ? 0.8 : 1) * (0.9 + 0.2 * girth),
      breathRise: (0.0016 + frac(4) * 0.0007) * (girth > 1.04 ? 1.15 : 1),
      swayRoll: (0.012 + frac(5) * 0.006) * (old ? 0.8 : 1) * (girth > 1.04 ? 0.85 : 1),
      swayYaw: 0.009 + frac(6) * 0.006,
      shiftX: (0.003 + frac(7) * 0.002) * (girth > 1.04 ? 0.85 : 1),
      armOut: (0.014 + frac(8) * 0.009) * (woman ? 0.9 : 1),
      armSwing: 0.009 + frac(9) * 0.007,
      armPend: 0.006 + frac(10) * 0.005,
      elbow: (woman ? 0.055 : 0.04) + frac(11) * 0.025,
      elbowBreath: 0.02 + frac(12) * 0.018,
      handNod: 0.018 + frac(13) * 0.016,
      headYaw: 0.028 + frac(14) * 0.030,
      headNod: 0.008 + frac(15) * 0.008,
      headTilt: (woman ? 0.010 : 0.006) + frac(16) * 0.009,
      stoop: old ? 0.016 + frac(19) * 0.010 : 0,
      armPhaseL: round(17), armPhaseR: round(18),
    };
  }
  function idlePose(rig, s, I, w) {
    const P = rig.parts;
    if (w <= 0) return; // (the walker's pose has already put the torso back)
    const t = s.t;
    const bt = t * I.breath + I.breathPhase, st = t * I.sway + I.swayPhase, ht = t * I.scan + I.scanPhase;
    // Breath: in a little sharper than out, the shoulders and arms arriving after the chest.
    const br = Math.sin(bt) + 0.14 * Math.sin(2 * bt + 0.8);
    const brDel = Math.sin(bt - 0.55) + 0.10 * Math.sin(2 * bt - 0.3);
    // Weight rocks slowly from one foot to the other, with a second,
    // quicker motion over it so it never settles into a metronome.
    const sw = Math.sin(st) + 0.18 * Math.sin(2 * st + 1.3);
    const swLag = Math.sin(st - 0.65) + 0.12 * Math.sin(2 * st - 0.2);
    // Head: a slow drift either side, with a small nod and tilt of its own.
    const hd = Math.sin(ht) * 0.72 + Math.sin(ht * 0.47 + 1.7) * 0.28;
    const hdB = Math.sin(ht * 1.6 + 0.4);

    // Torso: the chest opens a touch on the in-breath (and an old back
    // carries a little stoop), the weight rolls and turns above planted feet.
    const lean = (-I.breathLean * br + I.stoop) * w;
    const roll = I.swayRoll * sw * w;
    const yaw = (I.swayYaw * swLag + 0.0025 * Math.sin(bt + 0.3)) * w;
    P.torso.rotation.x += lean;
    P.torso.rotation.y += yaw;
    P.torso.rotation.z += roll;
    // The torso rises on the breath and carries the weight across; its
    // lower edge is inside the skirt, so the feet and hem stay put. (Added
    // to the walker's own offset, so a blow's shift stays on top.)
    P.torso.position.x += I.shiftX * sw * w;
    P.torso.position.y += I.breathRise * br * w;

    // Head: takes out most of the torso's breath and roll, so the eyes
    // stay level, and adds its own small life. Less scanning while it is
    // deliberately looking at someone (s.look).
    const look = 1 - 0.45 * Game.clamp(Math.abs(s.lookNow || 0) / 0.6, 0, 1);
    P.head.rotation.x += -0.55 * lean - 0.35 * I.stoop * w + (I.headNod * brDel + 0.006 * hdB) * w;
    P.head.rotation.y += -0.55 * yaw + I.headYaw * hd * look * w;
    P.head.rotation.z += I.headTilt * Math.sin(ht * 0.63 + 2.1) * w + 0.25 * roll;

    // Arms hang: the torso moving under them is taken out at the shoulder,
    // they lift out a little on the breath (outward only, clear of the
    // clothes built at their sides), and follow the weight a beat late
    // like a pendulum. Elbows give a little more on the in-breath, and the
    // hands settle after the forearm rather than moving with it.
    [["L", 1, I.armPhaseL], ["R", -1, I.armPhaseR]].forEach(function (e) {
      const n = e[0], sd = e[1], ph = e[2], arm = P["arm" + n], fore = P["fore" + n], hand = P["hand" + n];
      if (!arm || !fore) return;
      const brA = Math.sin(bt - 0.55 + ph) + 0.10 * Math.sin(2 * bt - 0.3 + ph);
      const swA = Math.sin(st - 0.80 + ph * 0.6) + 0.12 * Math.sin(2 * st - 0.3 + ph * 0.4);
      const inhA = 0.5 + 0.5 * brA;
      arm.rotation.x += (-0.55 * lean + (I.armSwing * 0.65 * brA + I.armPend * swA) * w);
      arm.rotation.z += -0.40 * roll + sd * I.armOut * (0.55 + 0.45 * inhA) * w;
      const bend = (I.elbow + I.elbowBreath * inhA) * w;
      fore.rotation.x += -bend + I.armPend * 0.35 * swA * w;
      if (hand) {
        hand.rotation.x += 0.60 * bend + I.handNod * Math.sin(bt - 1.35 + ph) * w;
        hand.rotation.z += -0.15 * roll + sd * 0.005 * inhA * w;
      }
    });
  }

  // ---- Talking -----------------------------------------------------------------
  // Layered on after the rest (s.talkNow, 0..1): the head goes with the
  // words, nodding, turning and tipping, and now and then the free hand
  // comes up a little to help them along. Listening (s.listenNow), a slow
  // nod. Each person has their own rhythm.
  function talkPose(rig, s, carry, seed) {
    const a = s.talkNow || 0, l = (s.listenNow || 0) * (1 - a), P = rig.parts;
    if (a < 0.01 && l < 0.01) return;
    const t = s.t + seed * 0.37;
    Game.walker.talkHead(rig, a, l, t);
    P.torso.rotation.y += a * 0.03 * Math.sin(t * 2.3 - 0.4);
    // Up and down with a slow swell, so it is a gesture and not a pump.
    const g = a * Game.smoothstep(-0.35, 0.6, Math.sin(t * 1.25)), beat = Math.sin(t * 4.4);
    const n = carry === "bag" ? "L" : "R", sd = n === "L" ? 1 : -1;
    P["arm" + n].rotation.x -= g * (0.3 + 0.07 * beat);
    P["arm" + n].rotation.z += sd * g * 0.1;
    P["fore" + n].rotation.x -= g * (0.78 + 0.2 * beat);
    P["hand" + n].rotation.x -= g * 0.2 * Math.sin(t * 4.4 - 0.7);
  }

  // ---- Carrying ----------------------------------------------------------------
  // Puts a carrying arm's fist at `fist` (torso frame), the elbow out
  // towards `pole`, the fist turned so its thumb side points `along` what
  // it holds. The wrist takes up what the arm leaves over; the fist's own
  // turn moves the wrist, so it is worked out in a few rounds.
  function holdArm(B, arm, fore, hand, s, fist, pole, along, ARM) {
    const off = V((ARM.fist[0] - ARM.joints.wrist[0]) * s, ARM.fist[1] - ARM.joints.wrist[1], ARM.fist[2] - ARM.joints.wrist[2]);
    const thumb = V(0, 0, 1), turn = new THREE.Quaternion();
    let wrist = fist.clone().sub(off), r = null;
    for (let k = 0; k < 8; k++) {
      r = Game.walker.bendArm(B, arm, fore, s, wrist, pole);
      turn.setFromUnitVectors(thumb.clone().applyQuaternion(r.q), along).multiply(r.q);
      wrist = fist.clone().sub(off.clone().applyQuaternion(turn));
    }
    r = Game.walker.bendArm(B, arm, fore, s, wrist, pole);
    hand.quaternion.copy(r.q.clone().invert().multiply(turn));
  }

  // Layered on the walker's pose: how the load sits on the body, then the
  // arm that holds it. The load rides on the torso, and the hand is held
  // to a point of the torso's frame, so neither leaves the other in any
  // gait, breath or blow; the other arm keeps its swing.
  function carryPose(rig, s, carry, B, ARM, out) {
    const P = rig.parts, W = Game.walker.weights(s), bag = carry === "bag";
    // Two dips a stride as the feet take the weight, one sway side to side;
    // the load answers a little after the body.
    const dip = Math.cos(2 * TAU * (s.phase - 0.12)) * (0.6 * W.walk + W.running), sway = Math.sin(TAU * (s.phase - 0.08)) * (0.6 * W.walk + W.running);
    // Bowed under the sack, and leaning off from it; a basket only tips her
    // a little to the other side. (Running he leans already.)
    const lean = bag ? 0.1 * (1 - W.running) + 0.03 * W.running : 0, roll = bag ? -0.035 : 0.03;
    P.torso.rotation.x += lean; P.torso.rotation.z += roll;
    P.head.rotation.x -= lean * 0.8; P.head.rotation.z -= roll * 0.8;
    const free = bag ? "L" : "R"; // the free arm still hangs straight down
    P["arm" + free].rotation.x -= lean; P["arm" + free].rotation.z -= roll * 0.5;
    if (bag) {
      holdArm(B, P.armR, P.foreR, P.handR, -1, inTorso(SACK.fist), SACK.pole, SACK.run.clone().negate(), ARM);
      // (its pivot is the fist, so the neck never slips out of the hand)
      P.sack.rotation.set(0.012 * dip, 0, 0.016 * sway);
      return;
    }
    const wrist = inTorso(BASKET.wrist);
    wrist.x += out; // (clear of a stout woman's hips)
    wrist.y += 0.008 * dip; // the arm gives under it
    const r = Game.walker.bendArm(B, P.armL, P.foreL, 1, wrist, BASKET.pole);
    P.handL.rotation.set(0, 0, 0);
    const at = P.foreL.position.clone().applyQuaternion(P.armL.quaternion).add(P.armL.position).addScaledVector(r.f, B.lLow * BASKET.along);
    at.y += BASKET.over;
    P.basket.position.copy(at);
    // Plumb: the body's lean and roll taken out again, but for its own swing.
    P.basket.rotation.set(-P.torso.rotation.x + 0.05 * dip, Math.atan2(r.f.x, r.f.z), -P.torso.rotation.z + 0.04 * sway, "XZY");
  }

  // ---- What makes one of them --------------------------------------------------
  // A lock of beard, or of hair (tex: "Hair", with P.fringe), on the face
  // wherever x falls, between its front and the corner beside it. Points:
  // [x, y (head units), out from the face, half width, half thickness].
  const lock = function (b, P, G, pts, tex) {
    b.loft(P.id + (tex || "Beard"), pts.map(function (q) {
      const y = Math.max(q[1], 0.05), f = G.at(2, G.Y(y), 0)[2], c = G.at(1, G.Y(y), 0);
      return R(q[0], G.Y(q[1]), Game.lerp(f, c[2], Math.min(1.2, Math.abs(q[0]) / c[0])) + q[2], q[3], q[4]);
    }), 5, { fit: true, start: true, end: true, side: [1, 0, 0] });
  };
  // Hair hanging in the face, painted on it: from under what they wear, or
  // their own hair, down to a point. P.tufts: [[how far round (radians, + his
  // left), half its width there, the height of its end, how far the end
  // leans over]].
  const tuft = function (P, a, y, c, x, row) {
    for (let i = 0; i < P.tufts.length; i++) {
      const q = P.tufts[i], t = (y - q[2]) / (0.21 - q[2]), d = a - q[0] - q[3] * (1 - t), w = q[1] * Math.min(1.1, 0.12 + t * 0.95);
      if (t > 0 && y < 0.225 && Math.abs(d) < w) return [P.hair[0], P.hair[1] + (hash(x, row >> 3, 43) - 0.5) * 0.16 - (d < -w * 0.5 ? 0.08 : 0) + (t < 0.5 ? 0.03 : 0)];
      if (t > -0.12 && y < 0.2 && d < w + 0.05 && d > 0 && c[0] === "weathered") c[1] -= 0.09; // the shadow beside it
    }
    return c;
  };
  // Bent forward from the hips, the head held up and the arms hanging straight.
  const bow = function (P, by) {
    P.torso.rotation.x += by; P.head.rotation.x -= by * 0.75;
    P.armL.rotation.x -= by; P.armR.rotation.x -= by;
  };
  // Over a face: bags under the eyes; a flush across the nose and cheeks, its edge clean.
  const tired = function (side, y, c) {
    if (c[0] === "weathered" && Math.abs(y - (0.13 + Math.pow((side - 0.45) * 5, 2) * 0.004)) < 0.0016 && side > 0.28 && side < 0.64) c[1] -= 0.13;
    return c;
  };
  // A moustache hanging past the corners of the mouth, down to y0.
  const drooping = function (P, side, y, c, x, row, y0) {
    const x0 = 0.24 + (0.085 - y) * 1.6, w = 0.11 * Math.min(1, 0.25 + (y - y0) / 0.02); // its ends: straight down beside the mouth, thinning
    const over = side < 0.3 && y < 0.0945 - Math.max(0, side - 0.12) * 0.03 && y > 0.0825 - side * 0.012;
    if (!over && !(y > y0 && y < 0.088 && Math.abs(side - x0) < w)) return c;
    return [P.hair[0], P.hair[1] - 0.02 + (hash(x, row >> 2, 47) - 0.5) * 0.18 - (side < 0.03 ? 0.1 : 0)];
  };
  const flushed = function (side, y, c, wide, at, high) {
    return c[0] === "weathered" && Math.hypot(side / wide, (y - at) / high) < 1 ? ["blush", c[1] * 0.98] : c;
  };

  // ---- The twenty ------------------------------------------------------------------
  // cote: [ramp, value] of the outer garment; hose likewise; apron,
  // hood, cap: [ramp, value]; linen: how white the linen is.
  // size: how tall they are next to the farmer (1), all of them together
  // (js/rig.js, def.size).
  // girth, armThick, armOut, legThick, torso, face: the body's shape and
  // the head's; brows, smile, nose..., ears: the features; look: paints
  // over the face; tufts: hair painted hanging in it; beardTo: a beard,
  // grown out of the head's own jaw (beardedHead); gait: how they carry themselves, on top of the shared
  // motion. What is odd about each is in the body, the face and the walk:
  // no scars, no costumes, and few polygons (about 1100 each): the shape
  // makes the outline, everything finer is painted.
  // (Grown men and women, all of them: no children in this game. Nobody
  // under about 1.65 m either, `size` 0.96, or they are taken for one.)
  const PEASANTS = [
    { name: "Hob", size: 0.98, sackTint: 0.95, what: "young cowherd, lanky, woad-blue gugel, its hood drawn to a point, a cow's horn at his belt",
      cote: ["earth", 0.26], length: "knee", sleeves: "long", hose: ["bark", 0.22], gugel: true, point: 1.8, hood: ["woad", 0.42], patch: [2.6, 0.26, "earth", 0.36],
      girth: 0.9, armThick: 0.9, armOut: 0.98, legThick: 0.88, headOut: 0.014,
      headK: 1.03, skin: 0.45, hair: ["bark", 0.3], stubble: true, pouch: true, horn: true, tufts: [[-0.42, 0.17, 0.176, 0.06], [-0.1, 0.17, 0.168, 0.08], [0.24, 0.16, 0.18, 0.05], [0.52, 0.12, 0.172, 0.04]], jaw: 0.9, nose: 0.6, noseHook: -0.004, brows: { up: 0.003 }, smile: 0.003,
      // All knees and elbows, his head nodding along in front of him.
      gait: function (P, s, W) {
        const g = W.walk + W.running, up = Math.cos(2 * TAU * (s.phase - 0.3));
        bow(P, 0.05 * (1 - W.running)); P.torso.rotation.z += 0.03 * (1 - g);
        P.head.rotation.z -= 0.035 * (1 - g); P.head.rotation.x += 0.035 * up * g;
        P.torso.position.y += 0.006 * up * g;
      } },
    { name: "Elis", size: 0.99, sackTint: 0.85, what: "old man, bent, russet cote to the calf, bald, big ears, a long grey beard",
      cote: ["rust", 0.36], length: "calf", sleeves: "long", hose: ["stone", 0.3],
      girth: 0.95, armThick: 0.94, headOut: 0.034, headUp: -0.016,
      headK: 1.05, skin: 0.42, hair: ["stone", 0.6], hairStyle: "bald", beard: ["stone", 0.72, true], beardTo: [-0.045, 0.3, 1, -0.006], old: true, pouch: true, jaw: 0.93, nose: 0.8, noseHook: 0.005, ears: 1.3, brows: { thick: 0.002, light: 0.14, tilt: -0.012 },
      torso: function (r) { // round-backed, his shoulders come forward
        r[1].h *= 1.14; r[1].at[2] -= 0.008; r[2].w *= 0.95; r[2].h *= 1.14; r[2].at[2] -= 0.012; r[3].h *= 1.05; r[3].at[2] -= 0.006;
        return r;
      },
      look: function (a, side, y, c) { return tired(side, y, c); },
      // Short careful steps, looking where he puts his feet.
      gait: function (P, s, W) {
        const g = W.walk + W.running, sw = Math.sin(TAU * (s.phase - 0.1));
        bow(P, 0.07 * (1 - W.running)); P.head.rotation.x += 0.03 * g;
        P.torso.rotation.z += 0.025 * sw * g; P.head.rotation.z -= 0.03 * sw * g;
      } },
    { name: "Gilot", size: 1.0, sackTint: 1.05, what: "woodman, broad and heavy, moss-green cote, leather apron, felt cap, a great red beard",
      cote: ["moss", 0.4], length: "knee", sleeves: "rolled", hose: ["earth", 0.2], headwear: "cap", cap: ["soot", 0.75], bib: ["wood", 0.3], apron: ["wood", 0.3],
      girth: 1.18, armThick: 1.08, armOut: 1.02, legThick: 1.1, headUp: -0.026, headOut: 0.016,
      headK: 1.1, skin: 0.46, hair: ["rust", 0.45], beard: ["rust", 0.45, true], beardTo: [0.0, 0.62, 1.5, 0.003], burns: [1.2, 0.045], knife: true, jaw: 1.12, nose: 0.5, noseWide: 0.005, brows: { thick: 0.002, tilt: 0.01 },
      torso: function (r) { // no neck, a back as broad as the door
        r[1].w *= 1.14; r[1].h *= 1.1; r[2].w *= 1.06; r[2].h *= 1.06;
        return r;
      },
      look: function (a, side, y, c) { return flushed(side, y, c, 0.55, 0.104, 0.017); },
      // He rolls from foot to foot.
      gait: function (P, s, W) {
        const g = W.walk + W.running, sw = Math.sin(TAU * (s.phase - 0.1));
        P.torso.rotation.z += 0.04 * sw * g; P.head.rotation.z -= 0.03 * sw * g;
        P.torso.rotation.x -= 0.03 * (1 - W.running); P.head.rotation.x += 0.03;
      } },
    { name: "Robin", size: 1.1, sackTint: 0.9, what: "haymaker in summer, long and loose, shirt and braies, hose rolled down, straw hat, a straw in his mouth",
      shirtOnly: true, cote: ["pale", 0.34], length: "knee", sleeves: "long", hose: ["bark", 0.3], bareShins: true, headwear: "straw", burns: [1.5, 0.13, 0.2],
      girth: 0.92, armThick: 0.95, armOut: 0.98, legThick: 0.9, headUp: 0.014,
      headK: 0.99, skin: 0.42, hair: ["straw", 0.5], stubble: true, tufts: [[-0.4, 0.17, 0.176, -0.05], [-0.16, 0.12, 0.184, -0.04], [0.36, 0.2, 0.174, 0.08]], shoes: ["wood", 0.2], jaw: 0.94, nose: 0.52, ears: 1.3, brows: { up: 0.002, tilt: -0.01 }, smile: 0.004,
      hair3d: function (b, G) { // the straw, from the corner of his mouth: three thin sides
        const k = this.headK, y = G.Y(0.079), z = G.at(2, y, 0)[2] - 0.004, e = V(0.042 * k, G.Y(0.064), z + 0.062);
        const q = [V(0.014 * k, y + 0.004, z), V(0.01 * k, y - 0.003, z), V(0.018 * k, y - 0.003, z)];
        for (let i = 0; i < 3; i++) b.tri("pzLeek", q[i], q[(i + 1) % 3], e, { uv: [[0.4, 0.9], [0.5, 0.9], [0.45, 0.95]] });
      },
      // A long slack stride, leaning back on it.
      gait: function (P, s, W) {
        const g = W.walk + W.running, sw = Math.sin(TAU * (s.phase - 0.15));
        P.torso.rotation.x -= 0.05 * (1 - W.running); P.head.rotation.x += 0.03;
        P.torso.rotation.z += 0.03 * (1 - g) + 0.025 * sw * g; P.head.rotation.z += 0.03 * (1 - g);
        P.torso.rotation.y += 0.04 * sw * g; P.head.rotation.y -= 0.03 * sw * g;
      } },
    { name: "Herry", size: 1.03, sackTint: 1, what: "the reeve, well fed and knows it: madder-red cote to the calf, brown gugel worn down, knife and purse",
      cote: ["madder", 0.42], length: "calf", sleeves: "long", hose: ["soot", 0.55], gugel: "down", hood: ["earth", 0.16], brooch: true, buttons: ["iron", 0.7],
      girth: 1.12, armThick: 0.95, armOut: 1.01, headUp: 0.004,
      headK: 1.08, skin: 0.46, hair: ["bark", 0.18], hairLine: 0.224, beard: ["bark", 0.26, true], beardTo: [0.034, 0.8, 0.5], beardTop: -0.008, pouch: true, knife: true, shoes: ["bark", 0.18], jaw: 1.12, nose: 0.42, noseWide: 0.003, brows: { up: 0.004, tilt: -0.014 },
      face: function (r) { // a second chin
        r[4].w += 0.004; r[6].w += 0.004; r[7].w += 0.012; r[7].front += 0.012; r[7].d += 0.01;
      },
      torso: function (r) { // narrow above, his dinner in front of him
        r[1].w *= 0.95; r[2].w *= 0.94; r[4].h *= 1.06; r[4].at[2] += 0.016; r[5].h *= 1.08; r[5].at[2] += 0.02;
        return r;
      },
      // His belly first, his chin up, nobody to hurry for.
      gait: function (P, s, W) {
        const g = W.walk + W.running, sw = Math.sin(TAU * (s.phase - 0.1));
        P.torso.rotation.x -= 0.06 * (1 - W.running); P.head.rotation.x += 0.025;
        P.torso.rotation.y += 0.035 * sw * g; P.head.rotation.y -= 0.035 * sw * g;
      } },
    { name: "Mogg", size: 0.98, load: "apples", what: "goodwife, stout, round-faced: woad-blue kirtle, linen veil and wimple, apron",
      woman: true, cote: ["woad", 0.4], length: "ankle", sleeves: "long", hose: ["stone", 0.3], headwear: "veil", linen: 0.4, apron: ["pale", 0.36],
      girth: 1.2, armThick: 1.14, armOut: 1.1,
      headK: 1.0, skin: 0.47, hair: ["bark", 0.3], jaw: 1.04, nose: 0.24, noseWide: 0.002, noseHook: -0.002, brows: { up: 0.002, tilt: -0.008 }, smile: 0.005,
      face: function (r) { r[4].w *= 1.06; r[4].d += 0.003; r[6].w *= 1.06; r[6].front -= 0.003; },
      look: function (a, side, y, c) { return Math.hypot((side - 0.5) / 0.2, (y - 0.104) / 0.015) < 1 && c[0] === "weathered" ? ["blush", c[1]] : c; },
      gait: function (P, s, W) { // from side to side, like a goose
        const g = W.walk + W.running, sw = Math.sin(TAU * (s.phase - 0.1));
        P.torso.rotation.z += 0.045 * sw * g; P.head.rotation.z -= 0.035 * sw * g + 0.03 * (1 - g);
        P.torso.rotation.x -= 0.03 * (1 - W.running);
      } },
    { name: "Joan", size: 0.96, load: "greens", what: "old widow, small, bent, sharp-nosed: dark undyed kirtle, veil and wimple, brown apron",
      woman: true, cote: ["stone", 0.24], length: "ankle", sleeves: "long", hose: ["soot", 0.5], headwear: "veil", linen: 0.3, apron: ["earth", 0.3], old: true, patch: [-2.4, 0.3, "stone", 0.32],
      girth: 0.95, armThick: 0.92,
      headK: 0.98, skin: 0.41, hair: ["plaster", 0.6], jaw: 0.84, nose: 0.78, noseHook: 0.006, pouch: true, brows: { tilt: 0.012 }, smile: -0.005,
      face: function (r) { r[4].d -= 0.002; r[5].front -= 0.004; r[6].front += 0.005; }, // no teeth behind her lips, the chin come up to meet her nose
      torso: function (r) { r[1].h *= 1.12; r[1].at[2] -= 0.006; r[2].h *= 1.16; r[2].at[2] -= 0.012; r[3].h *= 1.05; r[3].at[2] -= 0.006; return r; },
      look: function (a, side, y, c) { return tired(side, y, c); },
      gait: function (P, s, W) { // bent well over, looking up from under it
        const g = W.walk + W.running, sw = Math.sin(TAU * (s.phase - 0.1));
        bow(P, 0.15 - 0.08 * W.running);
        P.torso.rotation.z += 0.03 * sw * g; P.head.rotation.z -= 0.03 * sw * g;
      } },
    { name: "Tibb", size: 0.98, load: "bread", what: "a young woman not yet married, slight, freckled: bareheaded, fair braids, madder-red kirtle",
      woman: true, cote: ["madder", 0.46], length: "ankle", sleeves: "long", hose: ["earth", 0.3], braids: true, girdleEnd: true, laced: true, freckles: true,
      girth: 0.9, armThick: 0.88, armOut: 0.98,
      headK: 0.95, skin: 0.49, hair: ["straw", 0.62], hairStyle: "long", tufts: [[0.92, 0.12, 0.085, 0.12], [-0.92, 0.12, 0.11, -0.1]], jaw: 0.8, nose: 0.3, noseHook: -0.005, brows: { up: 0.002 }, smile: 0.004,
      look: function (a, side, y, c, n, x, row) { // her freckles
        if (c[0] === "weathered" && side < 0.75 && y > 0.1 && y < 0.134 && hash(x, row, 17) < 0.14) c[1] -= 0.11;
        return c;
      },
      gait: function (P, s, W) { // light on her feet
        const g = W.walk + W.running, up = Math.cos(2 * TAU * (s.phase - 0.32)), sw = Math.sin(TAU * (s.phase - 0.1));
        P.torso.rotation.x -= 0.03 * (1 - W.running); P.torso.position.y += 0.008 * up * g;
        P.torso.rotation.y += 0.05 * sw * g; P.head.rotation.y -= 0.04 * sw * g; P.head.rotation.z += 0.045 * (1 - g);
      } },
    { name: "Agnes", size: 1.05, load: "roots", what: "German goodwife, tall, square-shouldered: Gebende (barbette and fillet), weld-green kirtle, keys",
      woman: true, cote: ["moss", 0.5], length: "ankle", sleeves: "long", hose: ["stone", 0.3], headwear: "gebende", linen: 0.42, cap: ["pale", 0.44], hair: ["bark", 0.26],
      armThick: 1.04, armOut: 1.06,
      keys: true, pouch: true, girdleEnd: true, buttons: ["wood", 0.5], headK: 0.99, skin: 0.46, jaw: 1.04, nose: 0.5, noseBridge: 0.003, brows: { tilt: 0.016, thick: 0.001 }, smile: -0.002,
      face: function (r) { r[4].w *= 1.03; r[4].d += 0.002; r[6].front += 0.002; }, // high cheekbones, a square chin
      torso: function (r) { r[1].w *= 1.08; r[2].w *= 1.08; r[3].w *= 1.04; r[5].w *= 1.03; return r; },
      gait: function (P, s, W) { // she holds herself like a post
        const g = W.walk + W.running, sw = Math.sin(TAU * (s.phase - 0.1));
        P.torso.rotation.x -= 0.04 * (1 - W.running); P.head.rotation.x += 0.01;
        P.torso.rotation.z -= 0.012 * sw * g;
      } },
    { name: "Alys", size: 0.98, load: "leeks", what: "working woman, wiry, sunburnt: kerchief, brown kirtle hitched over her smock, sleeves turned back, dark apron",
      woman: true, cote: ["earth", 0.36], length: "calf", hitched: true, laced: true, sleeves: "rolled", hose: ["bark", 0.25], headwear: "kerchief", linen: 0.32, apron: ["bark", 0.22],
      armThick: 1.06,
      headK: 0.98, skin: 0.39, hair: ["bark", 0.22], hairStyle: "long", jaw: 0.9, nose: 0.42, noseHook: 0.002, brows: { tilt: 0.008 }, smile: 0.002,
      face: function (r) { r[4].d -= 0.003; r[5].d -= 0.003; r[6].front += 0.002; },
      look: function (a, side, y, c) { return flushed(side, y, c, 0.6, 0.11, 0.018); },
      gait: function (P, s, W) { // leaning into it, there is more to do
        const g = W.walk + W.running;
        bow(P, 0.03 + 0.05 * W.walk); P.torso.rotation.z -= 0.02 * (1 - g);
      } },
    // ---- Ten more
    { name: "Wenzel", size: 0.99, sackTint: 1.15, what: "the miller, short and round as his sacks, floury: pale grey cote, linen coif, apron",
      cote: ["stone", 0.46], length: "knee", sleeves: "rolled", hose: ["earth", 0.34], headwear: "coif", linen: 0.42, apron: ["pale", 0.4], pouch: true,
      girth: 1.24, armThick: 1.0, armOut: 1.0, legThick: 1.06, headUp: -0.018, headOut: 0.012,
      headK: 1.09, skin: 0.5, hair: ["bay", 0.4], jaw: 1.14, nose: 0.3, noseWide: 0.004, noseHook: -0.004, brows: { up: 0.005, tilt: -0.01 }, smile: 0.005,
      face: function (r) { r[4].w *= 1.05; r[4].d += 0.004; r[6].w += 0.003; r[7].w += 0.01; r[7].front += 0.012; r[7].d += 0.01; },
      torso: function (r) { r[1].w *= 0.98; r[2].w *= 0.95; r[4].h *= 1.05; r[4].at[2] += 0.012; r[5].h *= 1.06; r[5].at[2] += 0.014; return r; },
      look: function (a, side, y, c) { return flushed(side, y, c, 0.7, 0.106, 0.018); },
      // Small quick steps under a big load, even with no load.
      gait: function (P, s, W) {
        const g = W.walk + W.running, sw = Math.sin(TAU * (s.phase - 0.1));
        P.torso.rotation.z += 0.05 * sw * g; P.head.rotation.z -= 0.045 * sw * g;
        P.torso.rotation.x -= 0.045 * (1 - W.running); P.head.rotation.x += 0.03;
      } },
    { name: "Kunz", size: 1.12, sackTint: 0.88, what: "a ditcher hired by the day, very tall, gaunt, a drooping moustache: patched brown cote, dirty yellow gugel",
      cote: ["bark", 0.44], length: "knee", sleeves: "long", hose: ["earth", 0.24], gugel: true, hood: ["straw", 0.17], patch: [0.7, 0.24, "stone", 0.34],
      girth: 0.9, armThick: 0.92, armOut: 0.99, legThick: 0.88, headOut: 0.014,
      headK: 0.98, skin: 0.4, hair: ["bark", 0.34], stubble: true, jaw: 0.9, nose: 0.72, noseBent: 0.003, brows: { tilt: -0.02, thick: 0.001 }, smile: -0.006,
      face: function (r) { r[4].w *= 0.96; r[5].d -= 0.007; r[6].front += 0.004; },
      torso: function (r) { r[2].w *= 1.03; r[4].h *= 0.94; r[5].h *= 0.94; return r; },
      look: function (a, side, y, c, n, x, row) { return drooping(this, side, y, tired(side, y, c), x, row, 0.052); },
      // Shoulders down, arms hanging, one heavy foot after the other.
      gait: function (P, s, W) {
        const g = W.walk + W.running, up = Math.cos(2 * TAU * (s.phase - 0.12));
        bow(P, 0.085 * (1 - W.running)); P.head.rotation.x += 0.05 + 0.02 * up * g;
        P.torso.position.y -= 0.006 * up * g; P.torso.rotation.z -= 0.025 * (1 - g);
      } },
    { name: "Veltin", size: 0.99, sackTint: 0.98, what: "the tailor, a small dry man of fifty, big ears, thin on top, a pointed copper beard, crooked from the bench: grey cote",
      cote: ["stone", 0.3], length: "knee", sleeves: "long", hose: ["bark", 0.3], patch: [-0.7, 0.3, "woad", 0.36], pouch: true,
      girth: 0.92, armThick: 0.9, armOut: 0.98, legThick: 0.88, headOut: 0.02,
      headK: 0.99, skin: 0.45, hair: ["bay", 0.5], hairLine: 0.232, beard: ["bay", 0.5, true], beardTo: [-0.012, 0.36, 0.9], beardTop: -0.012, old: true, jaw: 0.88, nose: 0.58, noseHook: 0.002, ears: 1.5, brows: { up: 0.004, tilt: -0.008 }, smile: 0.002,
      face: function (r) { r[4].w *= 0.97; r[5].d -= 0.003; },
      torso: function (r) { r[1].h *= 1.1; r[1].at[2] -= 0.004; r[2].w *= 0.95; r[2].h *= 1.08; r[2].at[2] -= 0.006; r[3].w *= 0.97; return r; },
      // One shoulder low, quick short steps, looking up at everybody.
      gait: function (P, s, W) {
        const g = W.walk + W.running, sw = Math.sin(TAU * (s.phase - 0.1));
        bow(P, 0.06 * (1 - W.running)); P.head.rotation.x -= 0.03;
        P.torso.rotation.z += 0.045 + 0.025 * sw * g; P.head.rotation.z -= 0.04 + 0.02 * sw * g;
      } },
    { name: "Urban", size: 1.03, sackTint: 0.8, what: "the smith, all shoulders and forearms, bald, a short black beard, sooty: dark leather apron",
      cote: ["earth", 0.2], length: "knee", sleeves: "rolled", hose: ["soot", 0.5], bib: ["bark", 0.16], apron: ["bark", 0.16], knife: true,
      girth: 1.08, armThick: 1.24, armOut: 1.09, legThick: 1.0, headUp: -0.02, headOut: 0.02,
      headK: 1.02, skin: 0.41, hair: ["bark", 0.16], hairStyle: "bald", beard: ["bark", 0.2, true], beardTo: [0.022, 0.78, 0.8], beardTop: -0.003, jaw: 1.12, nose: 0.46, noseWide: 0.003, noseBent: -0.004, brow: 0.004, brows: { thick: 0.002, tilt: 0.008 },
      torso: function (r) { // a wedge: the hammer has made him so
        r[1].w *= 1.18; r[1].h *= 1.12; r[2].w *= 1.12; r[2].h *= 1.1; r[3].w *= 1.06; r[3].h *= 1.05; r[4].w *= 0.96; r[4].h *= 0.94; r[5].w *= 0.94; r[5].h *= 0.92;
        return r;
      },
      look: function (a, side, y, c, n) { // soot where he has wiped his face with the back of his hand
        if (c[0] === "weathered" && n > 0.6 && y > 0.1) c[1] -= Math.min(0.09, (n - 0.6) * 0.6);
        return c;
      },
      // Square on, the arms held off by their own thickness.
      gait: function (P, s, W) {
        const g = W.walk + W.running, sw = Math.sin(TAU * (s.phase - 0.1));
        P.torso.rotation.y += 0.05 * sw * g; P.head.rotation.y -= 0.05 * sw * g;
        P.torso.rotation.x += 0.02; P.armL.rotation.z += 0.05; P.armR.rotation.z -= 0.05;
      } },
    { name: "Jobst", size: 1.06, sackTint: 1, what: "an old shepherd, long and dry, white hair to his collar: undyed cote to the calf, wide felt hat",
      cote: ["pale", 0.18], length: "calf", sleeves: "long", hose: ["bark", 0.3], headwear: "straw", hat: ["earth", 0.4], gugel: "down", hood: ["moss", 0.24],
      girth: 0.92, armThick: 0.92, armOut: 0.98, headOut: 0.022,
      headK: 1.0, skin: 0.36, hair: ["plaster", 0.62], hairStyle: "long", stubble: true, old: true, jaw: 0.92, nose: 0.86, noseBridge: 0.003, noseHook: 0.003, brows: { thick: 0.002, tilt: -0.012 }, smile: 0.002,
      face: function (r) { r[4].w *= 0.97; r[5].d -= 0.004; r[6].front += 0.003; },
      torso: function (r) { r[1].h *= 1.1; r[1].at[2] -= 0.006; r[2].h *= 1.08; r[2].at[2] -= 0.008; return r; },
      look: function (a, side, y, c) { return tired(side, y, c); },
      // He has walked further than any of them: long, slow, the head still.
      gait: function (P, s, W) {
        const g = W.walk + W.running, sw = Math.sin(TAU * (s.phase - 0.12));
        bow(P, 0.045 * (1 - W.running)); P.head.rotation.x -= 0.02;
        P.torso.rotation.z += 0.02 * sw * g; P.head.rotation.z -= 0.02 * sw * g; P.torso.rotation.y += 0.03 * sw * g; P.head.rotation.y -= 0.03 * sw * g;
      } },
    { name: "Else", size: 0.98, load: "apples", what: "the weaver, narrow above and broad below, never hurried: weld-yellow kirtle, kerchief",
      woman: true, cote: ["straw", 0.24], length: "ankle", sleeves: "long", hose: ["stone", 0.3], headwear: "kerchief", linen: 0.42, girdleEnd: true,
      girth: 1.0, armThick: 0.98, armOut: 1.0,
      basketOut: 0.053,
      headK: 1.0, skin: 0.49, hair: ["bay", 0.36], hairStyle: "long", jaw: 0.96, nose: 0.34, noseHook: -0.003, brows: { up: 0.003, tilt: -0.012 }, smile: 0.003,
      face: function (r) { r[4].w *= 1.04; },
      torso: function (r) { r[1].w *= 0.94; r[2].w *= 0.93; r[3].w *= 0.95; r[5].w *= 1.06; r[6].w *= 1.12; r[6].h *= 1.06; return r; },
      skirt: function (r) { r[1].w *= 1.13; r[1].h *= 1.1; r[2].w *= 1.14; r[2].h *= 1.12; r[3].w *= 1.09; r[3].h *= 1.08; r[4].w *= 1.04; r[4].h *= 1.04; return r; },
      look: function (a, side, y, c) { return flushed(side, y, c, 0.55, 0.108, 0.014); },
      gait: function (P, s, W) { // all of it from the hips
        const g = W.walk + W.running, sw = Math.sin(TAU * (s.phase - 0.1));
        P.torso.rotation.z -= 0.035 * sw * g; P.head.rotation.z += 0.03 * sw * g; P.torso.rotation.y += 0.04 * sw * g; P.head.rotation.y -= 0.04 * sw * g;
        P.torso.rotation.x -= 0.02; P.head.rotation.z += 0.035 * (1 - g);
      } },
    { name: "Grete", size: 1.08, load: "greens", what: "the washerwoman, long and bony with a long nose: faded blue kirtle, sleeves turned back, kerchief",
      woman: true, cote: ["woad", 0.56], length: "ankle", sleeves: "rolled", hose: ["soot", 0.5], headwear: "kerchief", linen: 0.26, apron: ["pale", 0.28], patch: [2.5, 0.28, "stone", 0.4],
      girth: 0.86, armThick: 0.98, armOut: 1.0, headUp: 0.012, headOut: 0.01,
      headK: 0.98, skin: 0.44, hair: ["earth", 0.3], hairStyle: "long", jaw: 0.94, nose: 0.88, noseBridge: 0.002, brows: { up: 0.004, tilt: -0.004 }, smile: -0.002,
      face: function (r) { r[4].w *= 0.95; r[5].d -= 0.004; r[6].front += 0.004; },
      torso: function (r) { r[1].w *= 1.05; r[2].w *= 1.06; r[4].h *= 0.94; return r; },
      look: function (a, side, y, c) { return flushed(side, y, c, 0.16, 0.112, 0.02); }, // the steam gets into the nose
      gait: function (P, s, W) { // all length, the head going on before
        const g = W.walk + W.running, up = Math.cos(2 * TAU * (s.phase - 0.3)), sw = Math.sin(TAU * (s.phase - 0.12));
        bow(P, 0.05 * (1 - W.running)); P.head.rotation.x += 0.03 * up * g;
        P.torso.rotation.z -= 0.03 * (1 - g); P.head.rotation.z += 0.05 * (1 - g); P.torso.rotation.y += 0.03 * sw * g;
      } },
    { name: "Walburga", size: 1.07, load: "roots", what: "the alewife, as big as a door and not to be argued with: russet kirtle, Gebende, keys",
      woman: true, cote: ["bay", 0.44], length: "ankle", sleeves: "rolled", hose: ["stone", 0.3], headwear: "gebende", linen: 0.36, cap: ["pale", 0.36], apron: ["stone", 0.42], keys: true,
      girth: 1.32, armThick: 1.3, armOut: 1.2,
      basketOut: 0.009,
      headK: 1.06, skin: 0.45, hair: ["soot", 0.5], jaw: 1.18, nose: 0.36, noseWide: 0.004, brows: { tilt: 0.014, thick: 0.002 }, smile: -0.003,
      face: function (r) { r[4].w *= 1.05; r[4].d += 0.003; r[6].w *= 1.06; r[7].w += 0.008; r[7].front += 0.01; r[7].d += 0.008; },
      torso: function (r) { r[1].w *= 1.18; r[1].h *= 1.1; r[2].w *= 1.1; r[2].h *= 1.1; return r; },
      look: function (a, side, y, c) { return flushed(side, y, c, 0.75, 0.104, 0.016); },
      gait: function (P, s, W) { // people make way
        const g = W.walk + W.running, sw = Math.sin(TAU * (s.phase - 0.1));
        P.torso.rotation.z += 0.05 * sw * g; P.head.rotation.z -= 0.05 * sw * g;
        P.torso.rotation.x -= 0.035 * (1 - W.running); P.armL.rotation.z += 0.05; P.armR.rotation.z -= 0.05;
      } },
    { name: "Barbel", size: 1.0, load: "bread", what: "the herb woman, lean and weathered, long grey hair loose down her back: dark green kirtle",
      woman: true, cote: ["moss", 0.26], length: "ankle", sleeves: "long", hose: ["earth", 0.3], laced: true, pouch: true, girdleEnd: true, mane: 0.36,
      girth: 0.93, armThick: 0.95, armOut: 0.99, headOut: 0.008,
      headK: 1.0, skin: 0.38, hair: ["plaster", 0.36], hairStyle: "long", old: true, jaw: 0.94, nose: 0.56, noseBridge: 0.003, brows: { tilt: 0.01, light: 0.06 }, smile: 0,
      face: function (r) { r[4].d += 0.003; r[5].d -= 0.005; r[6].front += 0.003; },
      torso: function (r) { r[1].w *= 1.04; r[2].w *= 1.03; r[4].h *= 0.95; return r; },
      look: function (a, side, y, c) { return tired(side, y, c); },
      gait: function (P, s, W) { // without a sound, her eyes on the ground
        const g = W.walk + W.running, up = Math.cos(2 * TAU * (s.phase - 0.12));
        bow(P, 0.03 * (1 - W.running)); P.head.rotation.x += 0.05 * g; P.torso.position.y -= 0.004 * up * g;
        P.head.rotation.z += 0.03 * (1 - g);
      } },
    { name: "Hedwig", size: 0.96, load: "leeks", what: "an old widow who has seen it all and laughed: small, round, dark kirtle, grey kerchief, blue apron",
      woman: true, cote: ["bark", 0.26], length: "ankle", sleeves: "long", hose: ["soot", 0.5], headwear: "kerchief", linen: 0.18, apron: ["woad", 0.32], old: true, pouch: true,
      girth: 1.22, armThick: 1.12, armOut: 1.09, headUp: -0.014, headOut: 0.014,
      basketOut: 0.011,
      headK: 1.02, skin: 0.44, hair: ["plaster", 0.56], hairStyle: "long", jaw: 1.0, nose: 0.5, noseWide: 0.005, noseHook: 0.001, brows: { up: 0.003, tilt: -0.014, light: 0.1 }, smile: 0.008,
      face: function (r) { r[4].w *= 1.06; r[4].d += 0.005; r[5].front -= 0.004; r[6].front += 0.003; },
      torso: function (r) { r[1].h *= 1.12; r[1].at[2] -= 0.004; r[2].h *= 1.12; r[2].at[2] -= 0.008; r[4].at[1] -= 0.03; return r; },
      look: function (a, side, y, c) { return flushed(side, y, tired(side, y, c), 0.72, 0.106, 0.017); },
      gait: function (P, s, W) { // rocking along
        const g = W.walk + W.running, sw = Math.sin(TAU * (s.phase - 0.1));
        bow(P, 0.05 * (1 - W.running)); P.torso.rotation.z += 0.065 * sw * g; P.head.rotation.z -= 0.05 * sw * g;
      } },
  ];
  // Their pictures painted and their motion made, from their parameters.
  function dress(P) {
    if ((P.look || P.tufts) && !P.over) P.over = { Head: function (w, h, f) { // (the guards paint more over: js/models/guard.js)
      const Y = yAlong(headOf(P)), n = noise(w, h, 26, 18, P.seed + 81);
      return function (x, row) { const a = fromFront(x, w); const y = faceY(Y(row, h) / P.headK);
        let c = f(x, row);
        if (P.look) c = P.look(a, Math.abs(a), y, c, n(x, row), x, row);
        return P.tufts ? tuft(P, a, y, c, x, row) : c;
      };
    } };
    paint(P);
    // Their motion: standing, walking, running, looking round, as every
    // walker does (js/models/walker.js), with this body's own arms and
    // the skirts (and Alys's smock) drawn over the legs.
    const ARM = armOf(P), joints = ARM.joints, ys = function (rings) { return rings.map(function (r) { return r.at[1]; }); };
    const S = skirtOf(P), skirts = [{ texture: P.id + "Skirt", ys: ys(S) }];
    if (P.hitched) {
      // (her kirtle's corners, drawn up as hitchedSkirt draws them, are
      // put back level to find their rings; it is worn over the smock)
      const hem = S[S.length - 1].at[1] - HIP;
      // (NaN: not a corner of a ring, but of a fold tucked under the girdle)
      const heights = S.map(function (r) { return r.at[1] - HIP; });
      skirts[0].level = function (x, y, z) {
        const y0 = y + J.hips[1] - HIP;
        if (y0 >= -0.05) return heights.some(function (h) { return Math.abs(h - y0) < 0.003; }) ? y : NaN;
        const r = skirtRing(S, 0), a = (Math.atan2(z + J.hips[2] - r.z, x) + TAU) % TAU; // (as hitchedSkirt goes round)
        const k = HITCH(a - Math.PI / 2) / hem;
        return y0 / k - J.hips[1] + HIP;
      };
      skirts[0].under = P.id + "Smock";
      skirts.push({ texture: P.id + "Smock", ys: ys(SMOCK) });
    }
    const body = Game.walker.body({ shoulder: joints.shoulder, elbow: joints.elbow, wrist: joints.wrist, skirts: skirts, relative: true, legPad: 0.014 });
    const motion = Game.walker.motion(body);
    return { arm: ARM, body: body, motion: motion, idle: idleOf(P) };
  }
  PEASANTS.forEach(function (P, i) {
    P.id = "pz" + (i + 1);
    P.seed = 300 + i * 41;
    const D = dress(P), ARM = D.arm, body = D.body, motion = D.motion, idle = D.idle, basePose = motion.pose;
    const poseOf = function (carry) {
      return function (rig, s) {
        basePose(rig, s);
        const W = Game.walker.weights(s);
        idlePose(rig, s, idle, W.stand);
        if (P.gait) P.gait(rig.parts, s, W);
        if (carry) carryPose(rig, s, carry, body, ARM, P.woman ? Math.max(0, (P.girth || 1) - 1) * 0.27 + (P.basketOut || 0) : 0);
        talkPose(rig, s, carry, P.seed);
        const p = rig.parts;
        if (p.mane) p.mane.rotation.set(-0.8 * p.head.rotation.x, -0.88 * p.head.rotation.y, -0.8 * p.head.rotation.z);
      };
    };
    const rigDef = function (label, carry) {
      return {
        label: label,
        // Lit flat, face by face: low-poly, no curves. Smooth lighting
        // rounds the blocks off.
        labRadius: 3, labTargetY: 0.95, smooth: false,
        peasant: P, size: P.size,
        build: build(P, carry, ARM),
        labSpeeds: [["Stand", 0], ["Walk", 1.3], ["Run", 4]],
        walker: motion,
        pose: poseOf(carry),
      };
    };
    Game.defineRig("peasant" + (i + 1),
      rigDef("Villager " + (i + 1) + ": " + P.name + " (" + P.what + ")", null));
    // The carrying variant: the women with a wicker basket, the men with
    // a large tied sack over the shoulder.
    const carry = P.woman ? "basket" : "bag";
    Game.defineRig("peasant" + (i + 1) + "-" + carry,
      rigDef("Villager " + (i + 1) + ": " + P.name + ", carrying " +
        (P.woman ? "a wicker basket" : "a large tied bag on his shoulder") + " (" + P.what + ")", carry));
  });
  // What they wear never goes into the scenery's atlas (js/builder.js).
  Object.keys(Game.textureInfo).forEach(function (n) { if (/^pz/.test(n)) Game.textureInfo[n].rig = true; });
  Game.peasants = PEASANTS;
  // For others built on the same body (js/models/guard.js). Their P may
  // have, besides what the villagers have, their own shape: `torso(rings)` and
  // `face(rings)` change the rings, `armOut`, `armThick`, `legThick`,
  // `hem`, `flare`, `capeAt` (where a hood's cape ends), `headUp`, `headOut`
  // (metres), `locks` (his full beard is built by himself, in `hair3d`),
  // `noseHook`, `noseBent`, `noseBridge`, `noseWide`; `hair3d(b, gauge)`
  // builds what else is on the head; `on` (functions that add to a part: hips, torso, head,
  // arm, fore; `parts(r)` adds parts); `over` (by piece, "Torso": a
  // function that paints over its picture); cloth given as ["steel", v]
  // is mail.
  Game.peasantKit = {
    dress: dress, build: build, idlePose: idlePose, talkPose: talkPose, holdArm: holdArm,
    torsoOf: torsoOf, skirtOf: skirtOf, armOf: armOf, headOf: headOf, onSkirt: onSkirt, skirtFacing: skirtFacing, onTorso: onTorso,
    gauge: gauge, sheet: sheet, lock: lock, oval: oval, tube: tube, hoodRings: hoodRings,
    wool: wool, leather: leather, mail: mail, round: round, seam: seam, faceY: faceY, sleeve: mirror,
  };
})();
