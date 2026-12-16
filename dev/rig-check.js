// ------------------------------------------------------------------
// Automatic checks for the farmer's motion. Every animation and every
// change from one to another is played at 60 frames a second, and each
// frame is measured for the faults that are easy to miss by eye:
//
//   arm-body    an arm or fist sunk into his body (more than at rest)
//   fist-head   a fist through his head
//   leg-skirt   a thigh or shin out through the skirt above the hem
//                 (traced against the skirt's own triangles)
//   grip        a hand that should hold the hoe off its shaft, or
//                 holding it crooked (the shaft not through the fist)
//   wrist       a hand bent too far at the wrist
//   hoe-body    the hoe's shaft through his body, head or legs
//   hoe-ground  the blade deep in the ground (it may bite, working)
//   foot-ground a shoe sunk into the ground
//   foot-slide  the part of a shoe on the ground sliding along it
//   elbow/knee  a joint bent the wrong way, or past what it can
//   legs-cross  knees or ankles through each other
//   pop         a part turning or moving too far in one frame
//   nan         a broken number (which would make the rest pass)
//
// Game.checkFarmer() first plants one of each fault in a still pose and
// makes sure it is caught (a check that can't see is worse than none),
// then plays the cases. In the model lab: &check on a rig-farmer link,
// or Game.reportFarmer() in the console. Each fault names the case, the
// time and the part, to open with &sheet=..&over=.. or &phase=..
// ------------------------------------------------------------------
(function () {
  "use strict";
  const V = function (x, y, z) { return new THREE.Vector3(x, y, z); };
  const mirror = function (p, s) { return [p[0] * s, p[1], p[2]]; };
  const lerp3 = function (a, b, u) { return [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u]; };

  // A part's matrix in the root's frame.
  function partM(rig, part) {
    const chain = [];
    for (let o = rig.parts[part]; o && o !== rig.root; o = o.parent) chain.unshift(o);
    const m = new THREE.Matrix4();
    chain.forEach(function (o) { o.updateMatrix(); m.multiply(o.matrix); });
    return m;
  }
  // Where a point of a part (given in rig space, at rest) is now, in
  // the rig root's frame.
  function now(rig, part, restPoint) {
    const p = rig.pivots[part];
    return V(restPoint[0] - p[0], restPoint[1] - p[1], restPoint[2] - p[2]).applyMatrix4(partM(rig, part));
  }
  const dirOf = function (rig, part, d) { return V(d[0], d[1], d[2]).transformDirection(partM(rig, part)); };

  // Cross-section of the body (torso rings) at a height, for "sunk".
  function section(rings, y) {
    if (y > rings[0].at[1] || y < rings[rings.length - 1].at[1]) return null;
    let i = 0;
    while (rings[i + 1].at[1] > y) i++;
    const a = rings[i], b = rings[i + 1], u = (a.at[1] - y) / (a.at[1] - b.at[1]);
    return { z: a.at[2] + (b.at[2] - a.at[2]) * u, w: a.w + (b.w - a.w) * u, h: a.h + (b.h - a.h) * u };
  }
  // How deep a ball (p, r) in the body's rest frame is in the body.
  function sunk(rings, p, r) {
    const s = section(rings, p.y);
    if (!s) return 0;
    const q = Math.hypot(p.x / (s.w + r), (p.z - s.z) / (s.h + r));
    return q < 1 ? (1 - q) * Math.min(s.w, s.h) : 0;
  }

  // Distance between two segments.
  function segDist(p1, q1, p2, q2) {
    const d1 = q1.clone().sub(p1), d2 = q2.clone().sub(p2), r = p1.clone().sub(p2);
    const a = d1.dot(d1), e = d2.dot(d2), f = d2.dot(r), c = d1.dot(r), b = d1.dot(d2), den = a * e - b * b;
    let s = den > 1e-9 ? Game.clamp((b * f - c * e) / den, 0, 1) : 0;
    let t = (b * s + f) / e;
    if (t < 0) { t = 0; s = Game.clamp(-c / a, 0, 1); } else if (t > 1) { t = 1; s = Game.clamp((b - c) / a, 0, 1); }
    return p1.clone().addScaledVector(d1, s).distanceTo(p2.clone().addScaledVector(d2, t));
  }

  // A ray against every triangle of a mesh's own geometry (both faces):
  // the nearest hit's distance, or Infinity.
  const tri = { e1: V(0, 0, 0), e2: V(0, 0, 0), p: V(0, 0, 0), t: V(0, 0, 0), q: V(0, 0, 0) };
  function rayHit(pos, o, d) {
    let best = Infinity;
    const a = pos.array;
    for (let i = 0; i < a.length; i += 9) {
      tri.e1.set(a[i + 3] - a[i], a[i + 4] - a[i + 1], a[i + 5] - a[i + 2]);
      tri.e2.set(a[i + 6] - a[i], a[i + 7] - a[i + 1], a[i + 8] - a[i + 2]);
      tri.p.copy(d).cross(tri.e2);
      const det = tri.e1.dot(tri.p);
      if (Math.abs(det) < 1e-9) continue;
      tri.t.set(o.x - a[i], o.y - a[i + 1], o.z - a[i + 2]);
      const u = tri.t.dot(tri.p) / det;
      if (u < -1e-6 || u > 1 + 1e-6) continue;
      tri.q.copy(tri.t).cross(tri.e1);
      const v = d.dot(tri.q) / det;
      if (v < -1e-6 || u + v > 1 + 1e-6) continue;
      const t = tri.e2.dot(tri.q) / det;
      if (t > 1e-6 && t < best) best = t;
    }
    return best;
  }
  // How far a ball (c, r; the skirt mesh's own frame) is out through the
  // skirt: rays from the skirt's middle at that height, out through the
  // edge of the ball all round.
  function throughSkirt(mesh, c, r, axisZ) {
    const pos = mesh.geometry.attributes.position, o = V(0, c.y, axisZ);
    let out = 0;
    for (let k = 0; k < 12; k++) {
      const a = k / 12 * Math.PI * 2, q = V(c.x + r * Math.cos(a), c.y, c.z + r * Math.sin(a));
      const d = q.clone().sub(o), far = d.length();
      if (far < 1e-4) continue;
      d.multiplyScalar(1 / far);
      const wall = rayHit(pos, o, d);
      if (wall < Infinity) out = Math.max(out, far - wall);
    }
    return out;
  }

  // ---- Measuring one frame ------------------------------------------------
  // ctx: { note(kind, what, amount, limit), prev: {}, frame, dt, rest, torso, holds }
  function measure(rig, s, ctx) {
    const S = Game.farmerShape, J = S.J, P = rig.parts, note = ctx.note;
    // Broken numbers make every other check pass: catch them first.
    const bad = Object.keys(P).filter(function (k) {
      const e = partM(rig, k).elements;
      for (let i = 0; i < 16; i++) if (!isFinite(e[i])) return true;
      return false;
    });
    if (bad.length || !isFinite(s.speed)) { note("nan", bad.join(" ") || "speed", 1, 0); return; }

    const hasHand = function (n) { return !!P["hand" + n]; };
    const fistPart = function (n) { return hasHand(n) ? "hand" + n : "fore" + n; };
    const wrist = S.WRIST || S.FIST;
    const torsoInv = partM(rig, "torso").invert();
    const toT = function (p) { return p.clone().applyMatrix4(torsoInv); };

    // Arms and fists into the body; fists into the head.
    [["L", 1], ["R", -1]].forEach(function (e) {
      const where = {}, n = e[0], deep = armSunk(rig, n, e[1], toT, where);
      if (deep > ctx.rest.sunk[n] + 0.01) note("arm-body", "arm" + n + " (" + where.at + ")", deep - ctx.rest.sunk[n], 0.01);
      const fist = now(rig, fistPart(n), mirror(S.FIST, e[1]));
      const head = now(rig, "head", [0, J.head[1] + 0.14, 0.03]);
      const into = 0.16 - fist.distanceTo(head);
      if (into > 0) note("fist-head", "fist" + n, into, 0);
    });

    // Legs through the skirt, above the hem.
    if (rig.skirt) {
      const mesh = rig.skirt, inv = partM(rig, "hips").multiply(mesh.matrix).invert();
      const top = S.HIP + 0.04 - J.hips[1], hem = ctx.rest.hem;
      [["L", 1], ["R", -1]].forEach(function (e) {
        const n = e[0], k = e[1];
        const balls = [];
        for (let j = 0; j <= 8; j++) balls.push([now(rig, "thigh" + n, lerp3(mirror(J.hip, k), mirror(J.knee, k), j / 8)), 0.088 - 0.024 * j / 8]);
        for (let j = 0; j <= 8; j++) balls.push([now(rig, "shin" + n, lerp3(mirror(J.knee, k), mirror(J.ankle, k), j / 8)), 0.064 - 0.02 * j / 8]);
        let out = 0, at = null;
        balls.forEach(function (b, j) {
          const c = b[0].applyMatrix4(inv);
          if (c.y < top && c.y > hem + 0.04) {
            const o = throughSkirt(mesh, c, b[1], 0.018);
            if (o > out) { out = o; at = (j < 9 ? "thigh " : "shin ") + c.toArray().map(function (v) { return v.toFixed(2); }).join(","); }
          }
        });
        if (out > 0.006) note("leg-skirt", "leg" + n + (ctx.detail ? " " + at : ""), out, 0.006);
      });
    }

    // The hoe: the shaft's line, and the hands on it.
    const hoeM = partM(rig, "hoe");
    const hoeAt = function (y) { return V(0, y, 0).applyMatrix4(hoeM); };
    const shaftUp = V(0, 1, 0).transformDirection(hoeM);
    const holds = ctx.holds(s, rig);
    const gripAt = {};
    [["L", 1], ["R", -1]].forEach(function (e) {
      const n = e[0];
      if (!holds[n]) return;
      const f = now(rig, fistPart(n), mirror(S.FIST, e[1]));
      const base = hoeAt(0), along = f.clone().sub(base).dot(shaftUp);
      gripAt[n] = along;
      const off = f.distanceTo(base.clone().addScaledVector(shaftUp, along));
      const outside = along < 0.1 || along > 1.38;
      if (off > 0.012 || outside) note("grip", "hand" + n + (outside ? " past the shaft's end" : ""), off, 0.012);
      // The shaft should run through the fist, along its grip.
      if (hasHand(n) && S.GRIP) {
        // (A fist may hold it slanting across the palm, up to OBLIQUE.)
        const slant = Math.acos(Game.clamp(Math.abs(dirOf(rig, "hand" + n, S.GRIP).dot(shaftUp)), 0, 1)), most = (S.OBLIQUE || 0.3) + 0.05;
        if (slant > most) note("grip", "hand" + n + " crooked", slant, most);
      }
    });
    // The shaft through the body, head or legs, away from the hands.
    let into = 0, where = "";
    const headC = now(rig, "head", [0, J.head[1] + 0.13, 0.03]);
    for (let j = 2; j <= 27; j++) {
      const y = j * 0.05;
      if (Object.keys(gripAt).some(function (n) { return Math.abs(gripAt[n] - y) < 0.09; })) continue;
      const w = hoeAt(y);
      const d1 = sunk(ctx.torso, toT(w), 0.016);
      if (d1 > into) { into = d1; where = "body"; }
      const d2 = 0.135 - w.distanceTo(headC);
      if (d2 > into) { into = d2; where = "head"; }
    }
    ["L", "R"].forEach(function (n, i) {
      const k = i ? -1 : 1;
      const hip = now(rig, "thigh" + n, mirror(J.hip, k)), knee = now(rig, "shin" + n, mirror(J.knee, k)), ankle = now(rig, "foot" + n, mirror(J.ankle, k));
      const lo = hoeAt(0.03), hi = hoeAt(1.3);
      const d = Math.max(0.085 - segDist(lo, hi, hip, knee), 0.065 - segDist(lo, hi, knee, ankle));
      if (d > into) { into = d; where = "leg" + n; }
    });
    if (into > 0.01) note("hoe-body", "hoe in " + where, into, 0.01);
    const blade = Math.min(hoeAt(0).y, V(0, 0.01, -0.13).applyMatrix4(hoeM).y);
    const bite = 0.01 + 0.05 * Math.min(1, s.work * 2); // working, it bites
    if (-blade > bite) note("hoe-ground", "blade", -blade, bite);

    // Wrists.
    if (S.FORE_DIR) {
      [["L", 1], ["R", -1]].forEach(function (e) {
        const n = e[0];
        if (!hasHand(n)) return;
        const d = mirror(S.FORE_DIR, e[1]);
        const bend = Math.acos(Game.clamp(dirOf(rig, "fore" + n, d).dot(dirOf(rig, "hand" + n, d)), -1, 1));
        if (bend > 0.9) note("wrist", "wrist" + n, bend, 0.9);
      });
    }

    // Feet: on the ground or above; what touches it stays put.
    [["L", 1], ["R", -1]].forEach(function (e) {
      const n = e[0], x = 0.1 * e[1];
      const sole = [[x, 0.0, -0.075], [x, 0.0, 0.05], [x, 0.0, 0.13], [x, 0.008, 0.185]].map(function (p) { return now(rig, "foot" + n, p); });
      let low = 0;
      sole.forEach(function (p, i) { if (p.y < sole[low].y) low = i; });
      const g = sole[low].y;
      if (g < -0.012) note("foot-ground", "foot" + n, -g, 0.012);
      const last = ctx.prev["foot" + n];
      if (last && g < 0.008 && last.y < 0.008 && last.i === low && ctx.frame > 1) {
        // The rig walks on the spot: the ground goes back under him at his speed.
        const p = sole[low];
        const slide = Math.hypot((p.z - last.p.z) / ctx.dt + s.speed, (p.x - last.p.x) / ctx.dt);
        if (slide > 0.2) note("foot-slide", "foot" + n + (ctx.detail ? " point " + low + " phase " + Game.anim.wrap(s.phase + (n === "R" ? 0.5 : 0)).toFixed(2) : ""), slide, 0.2);
      }
      ctx.prev["foot" + n] = { p: sole[low], y: g, i: low };
    });

    // Elbows bend forward (about the upper arm's own crosswise axis)
    // only, and not past 150 degrees. Knees bend back only.
    [["L", 1], ["R", -1]].forEach(function (e) {
      const n = e[0], k = e[1];
      const sh = now(rig, "arm" + n, mirror(J.shoulder, k)), el = now(rig, "fore" + n, mirror(J.elbow, k));
      const wr = now(rig, fistPart(n), mirror(wrist, k));
      const up = el.clone().sub(sh).normalize(), low = wr.clone().sub(el).normalize();
      const bend = Math.acos(Game.clamp(up.dot(low), -1, 1));
      const sense = up.clone().cross(low).dot(dirOf(rig, "arm" + n, ctx.rest.hinge[n]));
      if (bend > 0.2 && sense < -0.05) note("elbow", "elbow" + n + " backwards", bend, 0);
      if (bend > 2.6) note("elbow", "elbow" + n + " too far", bend, 2.6);
      const knee = P["shin" + n].rotation.x;
      if (knee < -0.03) note("knee", "knee" + n + " backwards", -knee, 0.03);
      if (knee > 2.3) note("knee", "knee" + n + " too far", knee, 2.3);
    });
    const kneeL = now(rig, "shinL", J.knee), kneeR = now(rig, "shinR", mirror(J.knee, -1));
    const ankL = now(rig, "footL", J.ankle), ankR = now(rig, "footR", mirror(J.ankle, -1));
    const gap = Math.min(kneeL.distanceTo(kneeR) - 0.12, ankL.distanceTo(ankR) - 0.09);
    if (gap < 0) note("legs-cross", "legs", -gap, 0);

    // Pops.
    Object.keys(P).forEach(function (k) {
      const m = partM(rig, k), q = new THREE.Quaternion().setFromRotationMatrix(m), pos = V(0, 0, 0).applyMatrix4(m);
      const last = ctx.prev["p" + k];
      if (last && ctx.frame > 1) {
        const turn = 2 * Math.acos(Math.min(1, Math.abs(q.dot(last.q))));
        // In 1/60 s. Running legs swing fast; the hoe's blade may not go
        // faster than a hard chop (about 10 m/s).
        const v = Math.abs(s.speed), moved = pos.distanceTo(last.pos);
        const limit = k === "hoe" ? 0.4 : 0.3 + 0.05 * v, far = k === "hoe" ? 0.18 : 0.06 + 0.03 * v;
        if (turn > limit) note("pop", k + " turned", turn, limit);
        if (moved > far) note("pop", k + " jumped", moved, far);
      }
      ctx.prev["p" + k] = { q: q, pos: pos };
    });
  }

  // How deep an arm (upper arm, forearm, fist) is in the body.
  function armSunk(rig, n, k, toT, where) {
    const S = Game.farmerShape, J = S.J, torso = restFor().torso;
    const sh = mirror(J.shoulder, k), el = mirror(J.elbow, k), fi = mirror(S.FIST, k), wr = mirror(S.WRIST || S.FIST, k);
    let deep = 0, at = "";
    const take = function (d, what) { if (d > deep) { deep = d; at = what; } };
    for (let j = 6; j <= 10; j++) take(sunk(torso, toT(now(rig, "arm" + n, lerp3(sh, el, j / 10))), 0.035), j < 10 ? "upper arm" : "elbow");
    for (let j = 1; j <= 10; j++) take(sunk(torso, toT(now(rig, "fore" + n, lerp3(el, wr, j / 10))), 0.03), "forearm");
    take(sunk(torso, toT(now(rig, rig.parts["hand" + n] ? "hand" + n : "fore" + n, fi)), 0.045), "fist");
    if (where) where.at = at;
    return deep;
  }

  // Things measured once, on the rig at rest.
  let restCache = null;
  function restFor() {
    if (restCache) return restCache;
    const S = Game.farmerShape, J = S.J;
    const torso = S.TORSO.map(function (r) { return { at: [r.at[0], r.at[1] - J.torso[1], r.at[2] - J.torso[2]], w: r.w, h: r.h }; });
    restCache = { torso: torso };
    const rig = Game.buildRig("farmer", 1);
    const torsoInv = partM(rig, "torso").invert();
    const toT = function (p) { return p.clone().applyMatrix4(torsoInv); };
    restCache.sunk = { L: armSunk(rig, "L", 1, toT), R: armSunk(rig, "R", -1, toT) };
    // The elbow's hinge: crosswise to the upper arm, so the forearm comes
    // forward (+z) as it bends.
    restCache.hinge = {};
    [["L", 1], ["R", -1]].forEach(function (e) {
      const up = V((J.elbow[0] - J.shoulder[0]) * e[1], J.elbow[1] - J.shoulder[1], J.elbow[2] - J.shoulder[2]).normalize();
      const h = V(-1, 0, 0).addScaledVector(up, up.x).normalize();
      restCache.hinge[e[0]] = [h.x, h.y, h.z];
    });
    Game.farmerPose(rig, Game.farmerState());
    let hem = Infinity;
    const a = rig.skirt ? rig.skirt.userData.rest : [];
    for (let i = 1; i < a.length; i += 3) hem = Math.min(hem, a[i]);
    restCache.hem = hem;
    return restCache;
  }

  // ---- The cases ----------------------------------------------------------
  // Each is a list of [seconds, inputs]: from that time on, those inputs.
  const CASES = {
    "stand": [[0, { speed: 0 }], [3, null]],
    "walk": [[0, { speed: 1.3 }], [4, null]],
    "run": [[0, { speed: 4 }], [4, null]],
    "work": [[0, { working: true }], [5, null]],
    "look round": [[0, { look: 1.1 }], [1.5, { look: -1.1 }], [3, null]],
    "stand to walk": [[0, { speed: 0 }], [1, { speed: 1.3 }], [4, null]],
    "walk to run": [[0, { speed: 1.3 }], [1.5, { speed: 4 }], [5, null]],
    "run to stand": [[0, { speed: 4 }], [1.5, { speed: 0 }], [5, null]],
    "stand to work": [[0, { speed: 0 }], [1, { working: true }], [5, null]],
    "work to walk": [[0, { working: true }], [2.2, { working: false, speed: 1.3 }], [6, null]],
    "walk to work": [[0, { speed: 1.3 }], [1.5, { speed: 0, working: true }], [6, null]],
    "work to run": [[0, { working: true }], [1.3, { working: false, speed: 4 }], [5, null]],
    "run, look back": [[0, { speed: 4, look: -1.1 }], [3, null]],
  };
  // Which hands are on the hoe: the right always; the left while working
  // (the rig says, if it can).
  const holds = function (s, rig) { return Game.farmerHolds ? Game.farmerHolds(s, rig) : { R: true, L: s.work > 0.97 && s.speed === 0 }; };

  let detailNext = false; // say where (Game.reportFarmer(case, true))
  function newCtx(record) {
    const rest = restFor();
    return { prev: {}, frame: 0, dt: 1 / 60, rest: rest, torso: rest.torso, holds: holds, note: record, detail: detailNext };
  }

  // Plants each fault in a still pose; returns the kinds not caught.
  function selfTest() {
    const S = Game.farmerShape, missed = [];
    const plant = function (kind, spoil, twoFrames) {
      const rig = Game.buildRig("farmer", 1), s = Game.farmerState();
      Game.farmerStep(s, 0);
      Game.farmerPose(rig, s);
      const got = {};
      const ctx = newCtx(function (k) { got[k] = true; });
      if (twoFrames) { measure(rig, s, ctx); ctx.frame = 2; }
      spoil(rig, s);
      measure(rig, s, ctx);
      if (!got[kind]) missed.push(kind);
    };
    plant("arm-body", function (r) { r.parts.armL.rotation.set(0, 0, -1.0); });
    plant("fist-head", function (r) { // the head moved onto the left fist
      const fist = now(r, r.parts.handL ? "handL" : "foreL", S.FIST), head = now(r, "head", [0, S.J.head[1] + 0.14, 0.03]);
      r.parts.head.position.add(fist.sub(head));
    });
    plant("leg-skirt", function (r) { r.parts.thighL.rotation.x = -1.1; r.parts.shinL.rotation.x = 0.6; });
    plant("grip", function (r) { r.parts.hoe.position.x += 0.1; });
    plant("hoe-body", function (r) { r.parts.hoe.position.set(0, 0.6, 0.05); r.parts.hoe.quaternion.identity(); });
    plant("hoe-ground", function (r) { r.parts.hoe.position.y -= 0.2; });
    plant("foot-ground", function (r) { r.parts.hips.position.y -= 0.1; });
    plant("foot-slide", function (r) { r.parts.hips.position.x += 0.05; }, true);
    plant("elbow", function (r) { r.parts.foreL.quaternion.setFromAxisAngle(V(1, 0, 0), 1.2); });
    plant("knee", function (r) { r.parts.shinL.rotation.x = -0.5; });
    plant("legs-cross", function (r) { r.parts.thighL.rotation.z = -0.4; });
    plant("pop", function (r) { r.parts.torso.rotation.y += 1; }, true);
    plant("nan", function (r) { r.parts.armL.position.x = NaN; });
    if (S.FORE_DIR) plant("wrist", function (r) { r.parts.handL.rotation.set(1.4, 0, 0); });
    return missed;
  }

  Game.checkFarmer = function (only) {
    restCache = null;
    const faults = [], worst = {};
    selfTest().forEach(function (k) { faults.push({ kind: "CHECKER", name: "self-test", t: 0, what: k + " not caught", amount: 1, limit: 0 }); });
    Object.keys(CASES).forEach(function (name) {
      if (only && name !== only) return;
      const plan = CASES[name], end = plan[plan.length - 1][0], dt = 1 / 60;
      const rig = Game.buildRig("farmer", 1), s = Game.farmerState();
      const want = {};
      let speed = 0, t = 0;
      // He starts settled into what the case starts with (a few seconds
      // of it, unmeasured): the game eases him into things too.
      Object.assign(want, plan[0][1]);
      speed = want.speed || 0;
      for (let k = 0; k < 240; k++) {
        s.speed = speed; s.working = !!want.working; s.look = want.look || 0;
        Game.farmerStep(s, 1 / 60);
      }
      const ctx = newCtx(function (kind, what, amount, limit) {
        const key = name + "|" + kind + "|" + what;
        if (!worst[key] || worst[key].amount < amount) worst[key] = { kind: kind, name: name, t: t, what: what, amount: amount, limit: limit };
      });
      for (let step = 0; t < end; step++) {
        t = step * dt;
        plan.forEach(function (p) { if (p[1] && Math.abs(p[0] - t) < dt / 2) Object.assign(want, p[1]); });
        speed = Game.anim.approach(speed, want.speed || 0, 2.2, step ? dt : 0); // as the lab eases it
        s.speed = speed; s.working = !!want.working; s.look = want.look || 0;
        Game.farmerStep(s, step ? dt : 0);
        Game.farmerPose(rig, s);
        ctx.frame = step;
        measure(rig, s, ctx);
      }
    });
    Object.keys(worst).forEach(function (k) { faults.push(worst[k]); });
    return faults;
  };

  Game.reportFarmer = function (only, detail) {
    detailNext = !!detail;
    const f = Game.checkFarmer(only);
    if (!f.length) return "No faults (self-test passed: every planted fault was caught).";
    return f.map(function (e) {
      return e.name + " @" + e.t.toFixed(2) + "s  " + e.kind + "  " + e.what + "  " + e.amount.toFixed(3) + " (limit " + e.limit + ")";
    }).join("\n");
  };
})();
