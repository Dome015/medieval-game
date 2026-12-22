// ------------------------------------------------------------------
// Walkers: the motion every person built on the farmer's frame shares
// (Game.farmerKit, js/models/farmer.js): standing and breathing,
// walking and running on feet that keep to the ground, the head turned
// to look, arms bent to reach, a skirt drawn over the moving legs.
//
// A rig that does nothing more needs only a body and three lines:
//
//   const B = Game.walker.body({ shoulder, elbow, wrist, skirts });
//   Game.defineRig("someone", { ..., walker: Game.walker.motion(B) });
//
// and is driven like the farmer: state = def.walker.state(), then each
// frame def.walker.step(state, dt) and def.pose(rig, state). Someone
// with more to do (the farmer's hoe) builds on the pieces instead:
// step(s, dt, { between, home }), legs, bendArm, cloth.
//
// The body (Game.walker.body), on the person's left side, rig space:
//   shoulder, elbow, wrist   the arm's joints (the parts' pivots)
//   fist                     optional: where the fist is held from
//   skirts                   [{ texture, ys }]: meshes on the hips that
//                            drape over the legs, and their rings' heights
//   legPad                   (relative skirts) how much fuller than the
//                            farmer's the legs are built, at the knee
// The legs are the farmer's (Game.farmerKit.J) for all.
// A part "fistL"/"fistR" under the hand (same pivot) is the hand closed:
// shown while running, the hand's own mesh hidden.
// A blow (`Game.walkerHit(state, from)`) layers a hurt reaction over the
// way the person is moving: planted feet and a stagger while standing,
// a flinch that keeps the stride while running.
// ------------------------------------------------------------------
(function () {
  "use strict";
  const A = Game.anim, TAU = Math.PI * 2;
  const V = function (x, y, z) { return new THREE.Vector3(x, y, z); };
  const K = Game.farmerKit, J = K.J, HIP = K.HIP;

  const LOOK_MAX = 1.1;     // radians the head turns either way (63 degrees)
  const RUN_FROM = 2.2, RUN_BY = 1.4; // m/s: walk turns to run between these
  // Running, each foot is down for this much of a stride: short, with
  // both feet off the ground between steps, so a step on the ground is
  // short too and the runner runs tall, not in a crouching lunge.
  const RUN_DUTY = 0.3;

  // ---- Strides --------------------------------------------------------------
  // Stride length (one cycle, both feet) at a speed: short enough that
  // the legs reach the ground without the hips dropping much (they can't
  // stretch). Running goes faster by quicker steps more than longer
  // ones: the legs have to stay under the skirt.
  // Under SLOW the steps keep the pace of SLOW, shorter: starting off or
  // coming to a stop, the feet still keep to the ground.
  const SLOW = 0.7;
  const strideAt = function (v) {
    const k = Math.max(v, SLOW);
    return (0.75 + 0.27 * Math.min(k, 2) + 0.35 * Math.max(0, k - 2)) * Math.min(1, v / SLOW);
  };
  const cadence = function (v) { return Math.max(v, SLOW) / strideAt(Math.max(v, SLOW)); }; // strides a second

  // ---- Feet ---------------------------------------------------------------------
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
  // The feet are kept in the state (s.feet), moved on by step: a foot on
  // the ground stays where it is as the ground goes back under the
  // walker (who walks on the spot; whoever moves them moves the ground),
  // so it never skates, however the speed changes; a foot moves only in
  // the air. Standing, the same steps (no longer than they need be) take
  // each foot where it should stand (`home`, [left, right] ahead).
  // Each foot: ankle height above rest (y), ahead (z), pitch (+: toes
  // down), and `flat`, where the ankle would be with the foot flat.
  const STEP_AT = -0.03; // steps are centred a little behind the hips
  const HOME = [0.03, -0.02];
  function stepFeet(s, dt, v, moving, run, duty, home) {
    home = home || HOME;
    const half = strideAt(v) * duty / 2, swingT = (1 - duty) / cadence(v);
    const lift = Game.lerp(0.075, 0.18, run) * moving, lifts = 0.5 * (1 - 0.4 * run) * moving;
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
      // a step, not a slide; turning on the spot (s.turning), the feet step round
      const up = Math.max(lift, Math.min(0.05, Math.abs(to - from.flat) * 0.6), 0.045 * (s.turning || 0));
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

  // A new walker's state. Whoever moves them sets speed, look (and
  // ground); the rest is kept by step.
  function state() {
    return {
      speed: 0,       // m/s, set by whoever moves them
      look: 0,        // set: head turned this far, + to their left
      ground: null,   // optional function (x, z) -> ground height, rig-local
      phase: 0, lookNow: 0, t: 0, work: 0,
      talk: 0,        // set: 1 while saying something
      listen: 0,      // set: 1 while listening to someone
      turning: 0,     // set: 1 while turning on the spot
      hit: null,      // { t: seconds since, from: 1 left / -1 right } while hurt
    };
  }

  // Struck from the left (from = 1) or right (-1): the walker flinches
  // away, takes the blow on their feet if standing, and keeps running
  // through it if running. Over in HIT_FOR seconds.
  const HIT_FOR = 1.2;
  function hit(s, from) {
    s.hit = { t: 0, from: from || (Math.random() < 0.5 ? 1 : -1) };
  }

  // Moves a walker on by dt seconds. Returns the feet ("L", "R") that
  // came down in this step, for footfall sounds.
  //   o.between(s, moving)  more to do once the stride has moved on (the
  //                         farmer's hoeing), before the feet are stepped
  //   o.home(s)             where the feet stand, [left, right] ahead
  function step(s, dt, o) {
    o = o || {};
    const v = Math.abs(s.speed), moving = Game.clamp(v / 0.7, 0, 1);
    const run = Game.clamp((v - RUN_FROM) / RUN_BY, 0, 1), duty = Game.lerp(0.62, RUN_DUTY, run);
    const before = s.phase;
    s.t += dt;
    if (s.hit && (s.hit.t += dt) > HIT_FOR) s.hit = null;
    // A foot on the ground is where its step says it should be by now, or
    // the step is hurried along until it is: setting off, the foot stood
    // on came down when not moving, and would otherwise be dragged far
    // behind before its heel even began to lift, the legs splayed, the
    // hips sinking and the skirt pushed out.
    let hurry = 0;
    if (s.feet && moving > 0) {
      const stride = strideAt(v), lands = STEP_AT + stride * duty / 2;
      s.feet.forEach(function (f, i) {
        const u = A.wrap(s.phase + i * 0.5);
        if (f.down && u < duty) hurry = Math.max(hurry, Game.clamp((lands - stride * u - f.flat - 0.02) / 0.04, 0, 1));
      });
    }
    // (Not while still leaving off work: its last movement coming down to
    // rest goes with the step, and mustn't be rushed.)
    s.phase += cadence(v) * dt * (1 + 2.5 * hurry * (1 - (s.work || 0)));
    if (o.between) o.between(s, moving);
    s.lookNow = A.follow(s.lookNow, Game.clamp(s.look, -LOOK_MAX, LOOK_MAX), 5, dt);
    s.talkNow = A.follow(s.talkNow || 0, s.talk || 0, 7, dt);
    s.listenNow = A.follow(s.listenNow || 0, s.listen || 0, 3, dt);
    const landed = [];
    if (moving > 0.3) {
      // A foot lands when its own phase passes 0 (left) or 0.5 (right).
      if (Math.floor(s.phase) > Math.floor(before)) landed.push("L");
      if (Math.floor(s.phase + 0.5) > Math.floor(before + 0.5)) landed.push("R");
    }
    s.duty = duty;
    stepFeet(s, dt, v, moving, run, duty, o.home ? o.home(s) : null);
    return landed;
  }

  // How much of each way of being: standing, walking, running (and work,
  // for someone who has it: s.work).
  function weights(s) {
    const v = Math.abs(s.speed), moving = Game.clamp(v / 0.7, 0, 1);
    const run = Game.clamp((v - RUN_FROM) / RUN_BY, 0, 1), work = s.work || 0, rest = 1 - work;
    return { moving: moving, run: run, work: work, stand: rest * (1 - moving), walk: rest * moving * (1 - run), running: rest * moving * run };
  }
  // Seconds for one stride (for the lab's sheets).
  function cycle(s) { return 1 / cadence(Math.abs(s.speed)); }

  // Puts the hips and legs where the feet are. `sink0`: how far the hips
  // are let down anyway (crouching to work). Returns { bob, sink }.
  function legs(rig, s, sink0) {
    const P = rig.parts, rest = rig.rest, W = weights(s);
    const v = Math.abs(s.speed), moving = W.moving, run = W.run;
    const p = s.phase, duty = s.duty || Game.lerp(0.62, RUN_DUTY, run);
    const swing = Math.cos(TAU * p);
    // Walking, the hips rise and fall by themselves (they drop to let the
    // feet reach); running, they dip as each foot takes the weight.
    const bob = -0.03 * run * Math.cos(2 * TAU * (p - duty / 2)) * moving;
    let sink = sink0;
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
    return { bob: bob, sink: sink };
  }

  // ---- Arms -----------------------------------------------------------------
  // An elbow is a hinge: the upper arm turns at the shoulder so the elbow
  // points where it is told (the pole), and the forearm only folds
  // forward about the upper arm's own crosswise axis.
  const sub = function (a, b) { return V(a[0] - b[0], a[1] - b[1], a[2] - b[2]); };
  const mirrorX = function (v, s) { return V(v.x * s, v.y, v.z); };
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
  function bendArm(B, arm, fore, s, wrist, pole) {
    const S = arm.position;
    const up = mirrorX(B.armUp, s).normalize(), low = mirrorX(B.armLow, s).normalize();
    const L_UP = B.lUp, L_LOW = B.lLow;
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

  // ---- The skirt over the legs -------------------------------------------------
  // The skirt drapes over the legs, as cloth does: below the belt, every
  // corner of it is moved out, straight away from the middle of the body,
  // far enough that the faces either side of it clear the legs. A stiff
  // tube of a skirt would let one knee or the other through at every
  // stride; moving only the corner nearest a knee would let it through
  // the flat face beside that corner.
  const SKIRT_TOP = HIP + 0.04 - J.hips[1]; // below this, in the hips' frame
  const AXIS_Z = 0.018;
  const CLEAR = 1 / Math.cos(Math.PI / K.SIDES); // a corner this far out keeps its faces clear
  const legBalls = []; // [x, y, z, r] down each leg, in the hips' frame
  // The balls down a leg from its hip, knee and ankle (hips' frame).
  function ballsDown(out, hip, knee, ankle) {
    for (let j = 0; j <= 10; j++) {
      const a = hip.clone().lerp(knee, j / 10);
      out.push([a.x, a.y, a.z - AXIS_Z, 0.1 - 0.025 * j / 10]);
    }
    for (let j = 1; j <= 8; j++) {
      const a = knee.clone().lerp(ankle, j / 8);
      out.push([a.x, a.y, a.z - AXIS_Z, 0.076 - 0.02 * j / 8]);
    }
  }
  // How far out the legs (as balls) reach in the direction (nx, nz)
  // between heights lo and hi, from rho at least.
  function reachOut(balls, nx, nz, lo, hi, rho) {
    let need = rho;
    for (let k = 0; k < balls.length; k++) {
      const b = balls[k];
      if (b[1] - b[3] >= hi || b[1] + b[3] <= lo) continue;
      need = Math.max(need, (b[0] * nx + b[2] * nz + b[3] + 0.02) * CLEAR); // (slack: each face is two triangles)
    }
    return need;
  }
  // The legs standing at rest, for B.relative.
  const restBalls = [];
  [1, -1].forEach(function (sd) {
    const at = function (p) { return V(sd * p[0] - J.hips[0], p[1] - J.hips[1], p[2] - J.hips[2]); };
    ballsDown(restBalls, at(J.hip), at(J.knee), at(J.ankle));
  });
  // B.relative (a long skirt of few rings, narrower at the hips than the
  // balls are wide): a ball pushes the cloth only by as far as it now
  // reaches past what the skirt already made room for standing (its own
  // rest place, or the cloth's width there, whichever is more), and that
  // push is put on the ring below it if the ring above is at the hips, or
  // on both.
  // So a leg moving about inside a wide skirt leaves it be,
  // and only a knee or foot that really meets the cloth moves it.
  const LOWER_MOST = 2.5;
  const HIPS_RING = -0.1; // (hips' frame) rings above this are the hips': they give only a little
  const HIPS_GIVE = 0.025;
  let PAD = 0; // B.legPad: legs built fuller than the balls (set by cloth)
  function followLegs(nx, nz, y, lo, hi, rho, width) {
    let most = 0;
    for (let k = 0; k < legBalls.length; k++) {
      const b = legBalls[k], r = restBalls[k];
      // (slack: the bent knee stands out past its ball)
      // (and a leg fuller than its balls by PAD has that much less room,
      // once it has moved out from where it stands: none standing still)
      const pad = PAD * Math.min(1, Math.max(0, ((b[0] - r[0]) * nx + (b[2] - r[2]) * nz - 0.01) / 0.03));
      const now = (b[0] * nx + b[2] * nz + b[3] + 0.045 + pad) * CLEAR;
      const room = Math.max(rho * width(b[1]) / width(y), (r[0] * nx + r[2] * nz + r[3] + 0.045) * CLEAR);
      const out = now - room;
      if (out <= 0) continue;
      // Where the ball is between the ring above and the ring below
      // (u: 0 at the lower, 1 at the upper). The lower ring takes the
      // push (the hem swings, the waist stays), as much as its face needs
      // to pass the ball, up to LOWER_MOST times it, if the upper ring is
      // the hips' (which gives only a little).
      const by = b[1];
      let u, mine;
      if (by <= y) { // below this corner: this is the upper ring
        if (y - lo < 1e-4) { if (y - by < b[3]) most = Math.max(most, out); continue; }
        u = 1 - (y - by) / (y - lo); mine = "upper";
      } else {       // above it: this is the lower ring
        if (hi - y < 1e-4) { if (by - y < b[3]) most = Math.max(most, out); continue; }
        u = (by - y) / (hi - y); mine = "lower";
      }
      if (u < 0 || u > 1) continue;
      // Under the hips' ring the lower ring takes it all (as far as it
      // can); further down the two share it, so neither swings far.
      const upper = mine === "upper" ? y : hi;
      let low, up;
      if (upper > HIPS_RING) {
        low = Math.min(out / Math.max(1 - u, 1e-3), LOWER_MOST * out);
        up = u > 1e-3 ? Math.min(HIPS_GIVE, Math.max(0, (out - (1 - u) * low) / u)) : 0;
      }
      else low = up = out;
      most = Math.max(most, mine === "lower" ? low : up);
    }
    return most;
  }
  const SOFT = [1, 0.6, 0.25]; // how much of a corner's push its neighbours round the ring take
  const push = new Float32Array(4096);
  // The corners of each ring, in order round it; corners in the same
  // place (a seam) are one.
  function widthOf(rest, rings) {
    const at = rings.map(function (r) {
      let y = 0, w = 0;
      r.forEach(function (g) { const i = g[0] * 3; y += rest[i + 1]; w += Math.hypot(rest[i], rest[i + 2] - AXIS_Z); });
      return [y / r.length, w / r.length];
    }).sort(function (a, b) { return a[0] - b[0]; });
    return function (y) {
      if (y <= at[0][0]) return at[0][1];
      for (let k = 1; k < at.length; k++) if (y <= at[k][0]) {
        const t = (y - at[k - 1][0]) / (at[k][0] - at[k - 1][0]);
        return at[k - 1][1] + (at[k][1] - at[k - 1][1]) * t;
      }
      return at[at.length - 1][1];
    };
  }
  // The corners of each ring, in order round it (corners in the same
  // place, at a seam, are one), each corner in the ring whose height
  // its level is nearest (level: as if the hem were not hitched), and
  // for every corner the heights of the corners above and below it.
  function ringsOf(rest, ys, level) {
    const by = [], key = [], lev = [];
    for (let i = 0; i < rest.length; i += 3) {
      const x = rest[i], y = rest[i + 1], z = rest[i + 2], dz = z - AXIS_Z;
      if (Math.hypot(x, dz) < 0.05) { key.push(null); continue; }
      const ly = level ? level(x, y, z) : y;
      lev[i / 3] = ly;
      if (isNaN(ly)) { key.push(null); continue; } // (not a ring's corner)
      let j = 0;
      while (j < ys.length - 1 && Math.abs(ys[j] - ly) > Math.abs(ys[j + 1] - ly)) j++;
      const ka = Math.atan2(x, dz).toFixed(2);
      ((by[j] = by[j] || {})[ka] = by[j][ka] || []).push(i / 3);
      key.push([j, ka]);
    }
    // (corners matched between rings, and between skirts, by their place
    // round the ring: their angles differ a little as the rings' shapes do)
    const order = by.map(function (r) { return r ? Object.keys(r).sort(function (a, b) { return a - b; }) : null; });
    key.forEach(function (k) { if (k) k[1] = order[k[0]].indexOf(k[1]); });
    const at = by.map(function (r, j) { return r ? order[j].map(function (ka) { return r[ka]; }) : null; });
    const yAt = function (j, n) { const g = at[j] && at[j][n]; return g ? rest[g[0] * 3 + 1] : ys[j]; };
    const span = [];
    key.forEach(function (k, v) {
      const y = rest[v * 3 + 1];
      if (!k) { span.push(y, y); return; }
      span.push(k[0] + 1 < ys.length ? yAt(k[0] + 1, k[1]) : y, k[0] > 0 ? yAt(k[0] - 1, k[1]) : y);
    });
    return { rings: at.filter(Boolean), span: span, key: key, by: at, level: lev };
  }
  // How far out a skirt reaches at angle ka (a ring key) and height y,
  // now (pos) or standing (rest): between its rings' corners there.
  function reachAt(R, arr, ka, y) {
    let above = null, below = null;
    R.by.forEach(function (r) {
      const g = r && r[ka];
      if (!g) return;
      const i = g[0] * 3, cy = arr[i + 1], cr = Math.hypot(arr[i], arr[i + 2] - AXIS_Z);
      if (cy >= y && (!above || cy < above[0])) above = [cy, cr];
      if (cy <= y && (!below || cy > below[0])) below = [cy, cr];
    });
    if (!above) return below ? below[1] : 0;
    if (!below || above[0] - below[0] < 1e-4) return above[1];
    const t = (y - below[0]) / (above[0] - below[0]);
    return below[1] + (above[1] - below[1]) * t;
  }
  function cloth(rig, B) {
    const P = rig.parts;
    PAD = B.legPad || 0;
    if (!rig.skirts) {
      rig.skirts = [];
      (B.skirts || []).forEach(function (k) {
        P.hips.children.forEach(function (mesh) {
          if (mesh.userData.texture !== k.texture || !mesh.geometry) return;
          mesh.userData.rest = mesh.geometry.attributes.position.array.slice();
          // Each corner answers for the cloth up to the rings above and below
          // it: a knee between two rings pushes out both.
          const ys = k.ys.map(function (y) { return y - J.hips[1]; }), rest = mesh.userData.rest;
          const R = ringsOf(rest, ys, k.level);
          mesh.userData.span = R.span;
          if (!B.relative) { // (the farmer: every ring level, its own height)
            const span = [];
            for (let i = 0; i < rest.length; i += 3) {
              let j = 0;
              while (j < ys.length - 1 && Math.abs(ys[j] - rest[i + 1]) > Math.abs(ys[j + 1] - rest[i + 1])) j++;
              span.push(j + 1 < ys.length ? ys[j + 1] : ys[j], j > 0 ? ys[j - 1] : ys[j]);
            }
            mesh.userData.span = span;
          }
          mesh.userData.R = R;
          mesh.userData.under = k.under || null;
          mesh.frustumCulled = false; // it grows a little past its first bounds
          rig.skirts.push(mesh);
        });
      });
      rig.skirt = rig.skirts[0] || null; // (dev/rig-check.js looks at the first)
      // (a skirt worn over another is draped after it, so it can clear it)
      rig.draping = rig.skirts.slice().sort(function (a, b) {
        return (a.userData.under ? 1 : 0) - (b.userData.under ? 1 : 0);
      });
    }
    if (!rig.skirts.length) return;
    // Each leg as balls along the thigh and shin, a little fatter than
    // they are (cloth doesn't cling).
    legBalls.length = 0;
    ["L", "R"].forEach(function (n) {
      const t = P["thigh" + n], sh = P["shin" + n];
      t.updateMatrix(); sh.updateMatrix();
      const hip = t.position.clone();
      const knee = sub(J.knee, J.hip).applyMatrix4(t.matrix);
      const ankle = sub(J.ankle, J.knee).applyMatrix4(sh.matrix).applyMatrix4(t.matrix);
      ballsDown(legBalls, hip, knee, ankle);
    });
    rig.draping.forEach(function (mesh) {
      const rest = mesh.userData.rest, span = mesh.userData.span, pos = mesh.geometry.attributes.position, out = pos.array;
      const R = mesh.userData.R, ring = R.rings;
      // How wide the skirt is at height y, standing (its rings' mean
      // reach, between them in a line), so a ball between two rings is
      // held to the cloth there.
      const width = B.relative && (mesh.userData.width || (mesh.userData.width = widthOf(rest, ring)));
      for (let i = 0; i < rest.length; i += 3) {
        const lo = span[i / 3 * 2], hi = span[i / 3 * 2 + 1];
        const x = rest[i], y = rest[i + 1], z = rest[i + 2];
        out[i] = x; out[i + 1] = y; out[i + 2] = z;
        if (y > SKIRT_TOP) continue;
        const dz = z - AXIS_Z, rho = Math.hypot(x, dz);
        if (rho < (B.relative ? 0.05 : 1e-4)) continue; // (the middle of a hem's floor has no outward to go)
        const nx = x / rho, nz = dz / rho;
        // How far out the legs reach in this corner's direction, anywhere
        // between the rings either side, made enough for the faces beside.
        // (a skirt worn over another follows that one, not the legs: below)
        if (B.relative && mesh.userData.under) { push[i / 3] = 0; continue; }
        if (B.relative) { push[i / 3] = followLegs(nx, nz, y, lo, hi, rho, width); if (y > HIPS_RING) push[i / 3] = Math.min(push[i / 3], HIPS_GIVE); continue; }
        const need = reachOut(legBalls, nx, nz, lo, hi, rho);
        if (need > rho) { out[i] = nx * need; out[i + 2] = AXIS_Z + nz * need; }
      }
      // B.relative: a corner pushed out takes the corners either side of
      // it along a little, so the hem bends round the knee in a curve, not
      // a point.
      if (B.relative) {
        const soft = push.slice(0, rest.length / 3);
        ring.forEach(function (r) {
          const n = r.length;
          for (let k = 0; k < n; k++) {
            let m = 0;
            for (let d = -2; d <= 2; d++) {
              const g = r[(k + d + n) % n];
              const p = g.reduce(function (a, v) { return Math.max(a, push[v]); }, 0);
              m = Math.max(m, p * SOFT[Math.abs(d)]);
            }
            r[k].forEach(function (v) { soft[v] = m; });
          }
        });
        // Worn over another skirt: kept as far outside it as it is standing.
        const under = mesh.userData.under && rig.skirts.find(function (m) { return m.userData.texture === mesh.userData.under; });
        for (let i = 0; i < rest.length; i += 3) {
          const v = i / 3, x = rest[i], y = rest[i + 1], z = rest[i + 2], dz = z - AXIS_Z, rho = Math.hypot(x, dz);
          if (rho < 0.05 || y > SKIRT_TOP) continue;
          if (y > HIPS_RING) soft[v] = Math.min(soft[v], HIPS_GIVE);
          let need = rho + soft[v];
          if (under && R.key[v]) {
            const U = under.userData.R, ka = R.key[v][1];
            // (at the height it would hang if it were not hitched: a ring
            // moves as one, round, and not corner by corner)
            const ly = R.level[v];
            const was = reachAt(U, under.userData.rest, ka, ly), now = reachAt(U, under.geometry.attributes.position.array, ka, ly);
            if (was > 0) need = Math.max(need, now + Math.max(0.012, rho - was));
          }
          if (y > HIPS_RING) need = Math.min(need, rho + HIPS_GIVE);
          if (need <= rho) continue;
          out[i] = x / rho * need; out[i + 2] = AXIS_Z + dz / rho * need;
        }
        push.fill(0);
      }
      pos.needsUpdate = true;
    });
  }

  // ---- A body ------------------------------------------------------------------
  function body(o) {
    const B = {
      shoulder: o.shoulder, elbow: o.elbow, wrist: o.wrist,
      armUp: sub(o.elbow, o.shoulder), armLow: sub(o.wrist, o.elbow),
      hand: o.fist ? sub(o.fist, o.wrist) : V(0, -0.04, 0),
      skirts: o.skirts || [], relative: !!o.relative, legPad: o.legPad || 0,
    };
    B.lUp = B.armUp.length(); B.lLow = B.armLow.length();
    return B;
  }

  // ---- A blow --------------------------------------------------------------------
  // How a blow shows for a moment: the body flinches first (a sharp
  // jolt rising in a frame or two, then a slower follow-through that
  // settles with a small rebound), the head arrives a beat later.
  // Standing, the feet stay planted and the knees give as the chest
  // rocks and twists away from the blow, the struck arm comes up across
  // the body and the free arm swings out for balance. Walking or
  // running, the same flinch rides over the stride without stopping it:
  // the knees dip, the shoulders hunch and twist, the arms break their
  // pumping (the struck one thrown out, the free one out for balance),
  // and a step later they are back in rhythm.
  const NO_HIT = { active: false, sink: 0, lean: 0, roll: 0, yaw: 0, shiftX: 0, headX: 0, headY: 0, headZ: 0, stand: 0, move: 0, from: 1, knock: 0, hold: 0 };
  function hitOff(t) {
    if (!(t > 0)) return { jolt: 0, follow: 0 };
    const jolt = Game.smoothstep(0, 0.065, t) * Math.exp(-Math.max(0, t - 0.065) * 3.8);
    const follow = Game.smoothstep(0.06, 0.22, t) * Math.exp(-Math.max(0, t - 0.22) * 3.1);
    return { jolt: jolt, follow: follow };
  }
  function hitOf(s) {
    const h = s && s.hit;
    if (!h || !(h.t > 0) || h.t >= HIT_FOR) return NO_HIT;
    const from = h.from < 0 ? -1 : 1, t = h.t;
    // (fade the last third out, so the reaction ends exactly at rest)
    const fade = 1 - Game.smoothstep(HIT_FOR - 0.32, HIT_FOR - 0.04, t);
    const a = hitOff(t), b = hitOff(t - 0.04);
    const jolt = a.jolt * fade, follow = a.follow * fade;
    const joltH = b.jolt * fade, followH = b.follow * fade;
    const knock = jolt - 0.25 * follow;
    const knockH = joltH - 0.20 * followH;
    const hold = Math.max(0, jolt + 0.28 * follow);
    // How the body is moving: feet planted (stand) or stepping (move;
    // walking a little less than running). Uses speed directly so a
    // walker at work, who is also standing, still flinches.
    const v = Math.abs(s.speed || 0);
    const moving = Game.clamp(v / 0.7, 0, 1), run = Game.clamp((v - RUN_FROM) / RUN_BY, 0, 1);
    const stand = 1 - moving, move = moving * (1 - run) * 0.88 + moving * run;
    return {
      active: true, stand: stand, move: move, from: from, knock: knock, hold: hold,
      // The chest rocks and turns away from the blow, folding a little
      // forward; the whole upper body shifts a touch off the hips.
      lean: (0.085 * stand + 0.070 * move) * knock,
      roll: from * (0.150 * stand + 0.125 * move) * knock,
      yaw: -from * (0.165 * stand + 0.150 * move) * knock,
      shiftX: -from * (0.014 * stand + 0.010 * move) * knock,
      // The head is a beat behind, tipped and turned away and ducking.
      headX: (0.095 * stand + 0.085 * move) * knockH,
      headY: -from * (0.105 * stand + 0.080 * move) * knockH,
      headZ: from * (0.095 * stand + 0.075 * move) * knockH,
      // The knees give under the blow; the feet stay where they are.
      sink: (0.042 * stand + 0.030 * move) * jolt + (0.012 * stand + 0.008 * move) * follow,
    };
  }
  // Adds the blow to an already posed person (parts above the hips, and
  // the arms; the knees' dip is in hitOf().sink, used by the leg solver).
  function hitPose(rig, s) {
    const H = hitOf(s);
    if (!H.active) return;
    const P = rig.parts, st = H.stand, mv = H.move, hold = H.hold, from = H.from;
    P.torso.rotation.x += H.lean;
    P.torso.rotation.y += H.yaw;
    P.torso.rotation.z += H.roll;
    P.torso.position.x += H.shiftX;
    P.head.rotation.x += H.headX;
    P.head.rotation.y += H.headY;
    P.head.rotation.z += H.headZ;
    [["L", 1], ["R", -1]].forEach(function (e) {
      const n = e[0], sd = e[1], arm = P["arm" + n], fore = P["fore" + n], hand = P["hand" + n];
      if (!arm || !fore) return;
      if (sd === from) { // the struck side: arm jerks in and up
        arm.rotation.x += (-0.34 * st - 0.18 * mv) * hold;
        arm.rotation.z += sd * (0.14 * st + 0.24 * mv) * hold;
        fore.rotation.x += -(0.68 * st + 0.30 * mv) * hold;
        if (hand) {
          hand.rotation.x += (-0.14 * st - 0.12 * mv) * hold;
          hand.rotation.z += sd * 0.06 * st * hold;
        }
      } else { // free side: arm swings out for balance
        arm.rotation.x += (0.10 * st - 0.14 * mv) * hold;
        arm.rotation.z += sd * (0.26 * st + 0.20 * mv) * hold;
        fore.rotation.x += (0.03 * st - 0.10 * mv) * hold;
        if (hand) {
          hand.rotation.x += (0.16 * st - 0.08 * mv) * hold;
          hand.rotation.z += -sd * 0.05 * st * hold;
        }
      }
    });
  }

  // ---- With empty hands ---------------------------------------------------------
  // Three ways of being, blended by weight so one flows into the next:
  //   stand  breathing, the arms hanging
  //   walk   leaning into it a little, each arm swinging against its leg
  //   run    upright, head level, short quick steps, the arms pumping, bent
  // The arms are turned from how they hang as built, so arms built narrow
  // or wide swing clear of their own clothes.
  function pose(rig, s, B) {
    const P = rig.parts, W = weights(s);
    const moving = W.moving, wStand = W.stand, wWalk = W.walk, wRun = W.running;
    const swing = Math.cos(TAU * s.phase); // +1: left foot ahead, right hand ahead
    const breathe = Math.sin(s.t * 1.7);

    legs(rig, s, 0.025 * wRun + hitOf(s).sink);

    // ---- The body ----
    P.torso.position.copy(rig.rest.torso);
    const lean = (0.03 + 0.008 * breathe) * wStand + 0.07 * wWalk + 0.13 * wRun;
    P.torso.rotation.set(lean, 0.1 * swing * moving, 0, "YXZ");

    // ---- Arms: swung from where they hang ----
    // (Turned from their own rest, not reached for: standing, each arm is
    // exactly as it was built, clear of its clothes; walking it swings
    // from the shoulder, the elbow giving a little as it comes forward;
    // running, the elbows are bent and the forearms pump, a little out.)
    [["L", 1], ["R", -1]].forEach(function (e) {
      const n = e[0], sd = e[1], f = -sd * swing; // this hand: +1 forward
      const upper = -0.3 * f * wWalk - (0.6 * f - 0.15) * wRun;
      const fore = -(0.06 + 0.16 * Math.max(0, f)) * wWalk - 1.3 * wRun;
      // (a little out as it swings, past a skirt pushed out by the legs)
      const out = (0.025 + 0.07 * Math.max(0, f) + 0.11 * Math.max(0, -f)) * wWalk + (0.07 + 0.05 * Math.max(0, f) + 0.2 * Math.max(0, -f)) * wRun;
      P["arm" + n].rotation.set(upper, 0, sd * out);
      P["fore" + n].rotation.set(fore, 0, 0);
      P["hand" + n].rotation.set(-0.12 * wRun, 0, 0);
      // Running, the hand is closed: a rig with a "fist" part under the
      // hand shows that instead of the hand's own open mesh.
      const F = P["fist" + n];
      if (F) {
        const closed = wRun > 0.5;
        F.visible = closed;
        P["hand" + n].children.forEach(function (c) { if (c !== F) c.visible = !closed; });
      }
    });

    // ---- Head: turned by `look`, nodding a little ----
    const nod = 0.04 * wStand + 0.03 * wWalk + 0.06 * wRun; // running: eyes ahead, the head level
    P.head.rotation.set(nod - lean, s.lookNow, 0, "YXZ");

    cloth(rig, B);
  }

  // What a rig with empty hands hands the rest of the game.
  function motion(B) {
    return {
      state: state,
      step: function (s, dt) { return step(s, dt); },
      pose: function (rig, s) { pose(rig, s, B); hitPose(rig, s); },
      cycle: cycle,
    };
  }

  // The head while talking (a, 0..1) or listening (l), at t seconds.
  function talkHead(rig, a, l, t) {
    const r = rig.parts.head.rotation;
    r.x += a * (0.05 * Math.sin(t * 9.3) + 0.045 * Math.sin(t * 5.3 + 1)) + l * 0.07 * Math.pow(Math.max(0, Math.sin(t * 1.9)), 3) * (1 + Math.sin(t * 7));
    r.y += a * 0.09 * Math.sin(t * 2.3);
    r.z += a * 0.055 * Math.sin(t * 3.4 + 0.5) + l * 0.05 * Math.sin(t * 0.7);
  }

  Game.walker = {
    LOOK_MAX: LOOK_MAX, RUN_FROM: RUN_FROM, RUN_BY: RUN_BY, RUN_DUTY: RUN_DUTY,
    strideAt: strideAt, cadence: cadence, stepFeet: stepFeet,
    state: state, step: step, weights: weights, cycle: cycle,
    legs: legs, bendArm: bendArm, cloth: cloth, body: body, pose: pose, motion: motion,
    HIT_FOR: HIT_FOR, hit: hit, hitOf: hitOf, hitPose: hitPose, talkHead: talkHead,
  };
  Game.walkerHit = hit;
})();
