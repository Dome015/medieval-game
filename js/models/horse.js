// ------------------------------------------------------------------
// The cart horse: a dark bay cob in collar and blinkers, and how it
// moves. A rig (js/rig.js): parts that turn about pivots, posed every
// frame by the code at the bottom. Nothing here knows about carts;
// js/wagon.js puts the horse in the shafts and tells it how fast to go.
//
// Rig space: ground at y = 0, nose towards +z, the horse's left at +x.
// ------------------------------------------------------------------
(function () {
  "use strict";
  const A = Game.anim;

  // Legs: the hip (or shoulder) each leg turns about, and its two bones.
  // Front knees bend forwards, hind hocks backwards. Each leg hangs
  // straight down in the drawing; the pose bends it.
  // Hips stand a little lower than the legs are long, so a foot can
  // still reach the ground at both ends of a stride.
  const FRONT = { hip: [0.165, 1.015, 0.5], l1: 0.47, l2: 0.55, bend: 1 };
  const HIND = { hip: [0.175, 1.08, -0.56], l1: 0.55, l2: 0.6, bend: -1 };
  const LEGS = {
    LF: { side: 1, at: FRONT, front: true }, RF: { side: -1, at: FRONT, front: true },
    LH: { side: 1, at: HIND, front: false }, RH: { side: -1, at: HIND, front: false },
  };
  const BODY = [0, 1.12, 0]; // the body's pivot: it bobs and tilts about here
  const NECK = [0, 1.12, 0.44]; // low in the chest, so the head reaches the grass
  const POLL = [0, 1.88, 0.98];

  Game.defineRig("horse", {
    label: "Cart horse",
    labRadius: 5, labTargetY: 1.1,
    grime: { from: 0, to: 1.3, dark: 0.55 },
    build: function (r) {
      // Main volumes are octagons turned half a side: flat back, belly
      // and flanks, rounded corners, so the barrel reads as one smooth
      // body rather than a box. Joints overlap their neighbours a little,
      // so bending never opens a gap.
      const ROUND = { turn: 0.5 };
      r.part("body", null, BODY, function (b) {
        b.loft("coat", [
          { at: [0, 1.22, -0.97], w: 0.1, h: 0.12 },   // under the tail
          { at: [0, 1.2, -0.9], w: 0.21, h: 0.25 },    // buttocks
          { at: [0, 1.17, -0.72], w: 0.29, h: 0.315 }, // hindquarters
          { at: [0, 1.13, -0.4], w: 0.325, h: 0.36 },
          { at: [0, 1.12, 0.05], w: 0.33, h: 0.38 },   // barrel
          { at: [0, 1.15, 0.42], w: 0.305, h: 0.365 }, // behind the shoulder
          { at: [0, 1.13, 0.68], w: 0.235, h: 0.3 },   // chest
          { at: [0, 1.08, 0.84], w: 0.14, h: 0.19 },   // breast
        ], 8, { start: true, end: true, turn: 0.5 });
        // Collar, hames and the pad and band that carry the shafts.
        b.loft("harness", [
          { at: [0, 1.3, 0.58], w: 0.21, h: 0.29 },
          { at: [0, 1.4, 0.7], w: 0.2, h: 0.28 },
        ], 8);
        [-1, 1].forEach(function (s) {
          b.beam("beam", new THREE.Vector3(s * 0.225, 1.08, 0.6), new THREE.Vector3(s * 0.21, 1.46, 0.69), 0.045);
          b.box("iron", 0.05, 0.08, 0.1, s * 0.35, 1.06, 0.12); // shaft loop
        });
        b.box("harness", 0.34, 0.05, 0.3, 0, 1.455, 0.12);
        b.loft("harness", [
          { at: [0, 1.12, 0.07], w: 0.345, h: 0.395 },
          { at: [0, 1.12, 0.16], w: 0.343, h: 0.394 },
        ], 8, ROUND);
        // Breeching: a strap round the hindquarters.
        b.loft("harness", [
          { at: [0.31, 1.03, -0.32], w: 0.045, h: 0.012 },
          { at: [0.28, 1.0, -0.7], w: 0.045, h: 0.012 },
          { at: [0.14, 0.98, -0.9], w: 0.045, h: 0.012 },
          { at: [-0.14, 0.98, -0.9], w: 0.045, h: 0.012 },
          { at: [-0.28, 1.0, -0.7], w: 0.045, h: 0.012 },
          { at: [-0.31, 1.03, -0.32], w: 0.045, h: 0.012 },
        ], 4, { side: [0, 1, 0] });
      });

      // The neck rises from deep in the chest; its last ring and the
      // head's first nearly coincide at the poll, where the head turns.
      const CREST = [ // where the mane grows: withers to poll
        [1.43, 0.34], [1.61, 0.57], [1.8, 0.75], [1.955, 0.87],
      ];
      r.part("neck", "body", NECK, function (b) {
        b.loft("coat", [
          { at: [0, 1.06, 0.38], w: 0.18, h: 0.28 },
          { at: [0, 1.24, 0.56], w: 0.165, h: 0.26 },
          { at: [0, 1.5, 0.75], w: 0.14, h: 0.21 },
          { at: [0, 1.72, 0.89], w: 0.115, h: 0.165 },
          { at: [0, 1.9, 0.98], w: 0.1, h: 0.13 },
        ], 8, { turn: 0.5, end: true });
        // The mane: a ridge along the crest, deepest mid-neck.
        b.loft("mane", CREST.map(function (c, k) {
          return { at: [0, c[0], c[1]], w: 0.034, h: [0.03, 0.065, 0.06, 0.035][k] };
        }), 4, { start: true });
      });

      r.part("head", "neck", POLL, function (b) {
        // A long wedge: straight forehead, deep cheeks, narrow muzzle.
        b.loft("coat", [
          { at: [0, 1.89, 0.88], w: 0.095, h: 0.12 },  // inside the neck's end
          { at: [0, 1.85, 1.04], w: 0.1, h: 0.145 },   // cheeks
          { at: [0, 1.74, 1.2], w: 0.087, h: 0.11 },
          { at: [0, 1.64, 1.33], w: 0.072, h: 0.083 },
          { at: [0, 1.575, 1.425], w: 0.068, h: 0.073 }, // muzzle
        ], 6, { start: true, end: "dark" }); // closed both ends: a nod never shows a hole
        b.loft("harness", [ // noseband
          { at: [0, 1.665, 1.31], w: 0.08, h: 0.097 },
          { at: [0, 1.635, 1.345], w: 0.078, h: 0.093 },
        ], 6);
        // The mane goes on over the poll and falls as a forelock.
        b.loft("mane", [
          { at: [0, 1.965, 0.86], w: 0.032, h: 0.03 },
          { at: [0, 2.0, 0.95], w: 0.035, h: 0.025 },
          { at: [0, 1.95, 1.05], w: 0.04, h: 0.016 },
          { at: [0, 1.88, 1.1], w: 0.028, h: 0.01 },
        ], 4, { end: true });
        [-1, 1].forEach(function (s) {
          b.loft("coat", [ // ears
            { at: [s * 0.05, 1.96, 0.95], w: 0.03, h: 0.02 },
            { at: [s * 0.06, 2.03, 0.94], w: 0.024, h: 0.016 },
            { at: [s * 0.068, 2.1, 0.93], w: 0.004, h: 0.003 },
          ], 4, { end: true });
          // Eyes, set high on the side of the head, the blinker cup
          // just behind them.
          b.at(s * 0.083, 1.885, 1.115, { y: s * 0.35, z: -s * 0.35 }, function () {
            b.box("dark", 0.014, 0.034, 0.046, 0, -0.017, 0);
          });
          b.at(s * 0.107, 1.93, 1.02, { x: 0.25, y: s * 0.2 }, function () { // blinkers
            b.box("harness", 0.018, 0.1, 0.1, 0, -0.1, 0);
          });
          b.box("iron", 0.03, 0.05, 0.05, s * 0.07, 1.53, 1.38); // bit rings
        });
      });

      r.part("tail", "body", [0, 1.3, -0.88], function (b) {
        b.loft("mane", [
          { at: [0, 1.3, -0.86], w: 0.06, h: 0.06 },
          { at: [0, 1.2, -0.99], w: 0.09, h: 0.07 },
          { at: [0, 0.95, -1.03], w: 0.11, h: 0.06 },
          { at: [0, 0.58, -1.0], w: 0.075, h: 0.04 },
        ], 6, { end: true });
      });

      // Legs: six-sided, flat in front and behind. Each bone runs a
      // little past its joint, so the joint stays closed when it bends.
      Object.keys(LEGS).forEach(function (name) {
        const leg = LEGS[name], h = leg.at.hip, x = h[0] * leg.side, z = h[2];
        const knee = h[1] - leg.at.l1, foot = knee - leg.at.l2;
        r.part(name, "body", [x, h[1], z], function (b) {
          b.loft("coat", leg.front ? [
            { at: [x, 1.22, z + 0.02], w: 0.1, h: 0.15 },     // shoulder, in the body
            { at: [x, 0.95, z + 0.01], w: 0.09, h: 0.12 },    // forearm
            { at: [x, 0.72, z], w: 0.066, h: 0.082 },
            { at: [x, knee + 0.02, z + 0.005], w: 0.058, h: 0.07 }, // knee
            { at: [x, knee - 0.05, z + 0.005], w: 0.054, h: 0.064 },
          ] : [
            { at: [x, 1.32, z + 0.08], w: 0.13, h: 0.24 },    // thigh, in the body
            { at: [x, 1.02, z + 0.02], w: 0.115, h: 0.18 },   // stifle
            { at: [x, 0.78, z - 0.01], w: 0.08, h: 0.11 },    // gaskin
            { at: [x, knee + 0.03, z - 0.02], w: 0.062, h: 0.088 }, // hock
            { at: [x, knee - 0.05, z - 0.02], w: 0.058, h: 0.08 },
          ], 6, { start: true });
        });
        r.part(name + "low", name, [x, knee, z], function (b) {
          const back = leg.front ? 0 : -0.025; // the point of the hock
          b.loft("hoof", [
            { at: [x, knee + 0.06, z + back], w: 0.058, h: leg.front ? 0.068 : 0.085 },
            { at: [x, foot + 0.3, z], w: 0.042, h: 0.05 },          // cannon
            { at: [x, foot + 0.17, z + 0.008], w: 0.052, h: 0.062 }, // fetlock
            { at: [x, foot + 0.075, z + 0.022], w: 0.07, h: 0.078 }, // feathers over the hoof
            { at: [x, foot, z + 0.03], w: 0.08, h: 0.09 },           // hoof
          ], 6, { fit: true, end: "dark" });
        });
      });
    },
  });

  // ---- Motion -----------------------------------------------------
  // A gait is a cycle of four footfalls. `legs` says when in the cycle
  // (0..1) each foot comes down; it stays down for `stance` of the
  // cycle, travelling back under the body as fast as the ground goes
  // by, so it never slides. Then it swings forward, `lift` metres up
  // (front, hind), leaving and meeting the ground at the ground's own
  // speed, so it never skids either. Cycles per second = cadence[0] + cadence[1] * speed.
  // Between the two gaits every number is blended by speed.
  const GAITS = {
    walk: {
      legs: { LH: 0, LF: 0.25, RH: 0.5, RF: 0.75 }, // four beats, one foot after another
      stance: 0.64, lift: [0.13, 0.1], cadence: [0.55, 0.32],
      bob: 0.014, nod: 0.08,
    },
    trot: {
      legs: { LH: 0, RF: 1, LF: 0.5, RH: 0.5 }, // diagonal pairs (RF 1 = 0, reached from 0.75)
      stance: 0.38, lift: [0.2, 0.15], cadence: [1.15, 0.23],
      bob: 0.04, nod: 0.02,
    },
  };
  const TROT_FROM = 1.7, TROT_BY = 2.7; // m/s: the walk turns into a trot

  function mix(key, g) {
    const w = GAITS.walk[key], t = GAITS.trot[key];
    return Array.isArray(w) ? w.map(function (v, i) { return Game.lerp(v, t[i], g); }) : Game.lerp(w, t, g);
  }

  // A horse's moving state. js/wagon.js and the model lab keep one each.
  Game.horseState = function () {
    return {
      speed: 0,   // m/s along its nose; negative backs up
      phase: 0,   // where in the stride cycle
      stride: 0,  // metres per cycle
      trot: 0,    // 0 walking .. 1 trotting
      moving: 0,  // 0 standing .. 1 striding
      graze: 0,   // 0 head up .. 1 muzzle in the grass
      look: 0,    // head turned, -1 right .. 1 left
      hit: null,  // { t: seconds since, from: 1 left / -1 right } while it reacts to a blow
      rear: null, // { t: seconds since } while it rears up
      cry: false, // true for the one step in which it screams (for the sound)
      t: Math.random() * 100, // seconds, for idle movements (each horse its own)
      ground: null, // function (x, z) in rig space -> ground height there
    };
  };

  // The horse is struck from its left (from = 1) or right (-1): it
  // flinches away, throws its head up, clamps its tail and lashes out
  // behind with the hind leg on that side. Over in about two seconds.
  const HIT_FOR = 2;
  Game.horseHit = function (s, from) {
    s.hit = { t: 0, from: from || (Math.random() < 0.5 ? 1 : -1) };
  };

  // The horse rears: gathers itself, goes up on its hind legs pawing the
  // air and screams, holds there a moment, and comes down hard.
  const REAR_FOR = 3.2, CRY_AT = 0.45;
  Game.horseRear = function (s) {
    s.rear = { t: 0 };
  };

  // Moves the stride on by dt. Returns the feet that came down.
  Game.horseStep = function (s, dt) {
    const v = Math.abs(s.speed);
    s.t += dt;
    if (s.hit && (s.hit.t += dt) > HIT_FOR) s.hit = null;
    s.cry = false;
    if (s.rear) {
      const before = s.rear.t;
      s.rear.t += dt;
      s.cry = before < CRY_AT && s.rear.t >= CRY_AT;
      if (s.rear.t > REAR_FOR) s.rear = null;
    }
    s.trot = Game.smoothstep(TROT_FROM, TROT_BY, v);
    s.moving = Game.smoothstep(0.03, 0.5, v);
    const c = mix("cadence", s.trot), cadence = c[0] + c[1] * v;
    s.stride = v / cadence;
    const before = s.phase;
    s.phase += Math.sign(s.speed) * cadence * dt;
    const landed = [];
    if (s.moving > 0.3) {
      Object.keys(LEGS).forEach(function (k) {
        const off = Game.lerp(GAITS.walk.legs[k], GAITS.trot.legs[k], s.trot);
        if (Math.floor(before - off) !== Math.floor(s.phase - off)) landed.push(k);
      });
    }
    return landed;
  };

  const ground0 = function () { return 0; };
  Game.horsePose = function (rig, s) {
    const P = rig.parts, R = rig.rest, g = s.trot, m = s.moving;
    const ground = s.ground || ground0;
    const stance = mix("stance", g), lift = mix("lift", g);
    const travel = s.stride * stance; // how far a foot goes back while down

    // Body: down a little as each foot (or pair) takes the weight;
    // tilted along the slope under it.
    const gf = (ground(0, FRONT.hip[2]) ), gh = ground(0, HIND.hip[2]);
    const dip = 0.5 + 0.5 * Math.cos(2 * A.TAU * (s.phase - stance / 2));
    const bob = -mix("bob", g) * m * dip;

    // Struck: a sharp jolt (flinch), the head thrown up and away (throw),
    // the whole body tight for a moment (tense), a shudder through head
    // and tail (shake), and one kick out behind (kick).
    const ht = s.hit ? s.hit.t : HIT_FOR, from = s.hit ? s.hit.from : 0;
    const flinch = ht < 0.06 ? ht / 0.06 : Math.exp(-(ht - 0.06) * 4);
    const throwUp = Game.smoothstep(0, 0.14, ht) * Math.exp(-Math.max(0, ht - 0.14) * 2);
    const tense = Game.smoothstep(0, 0.1, ht) * (1 - Game.smoothstep(0.6, 1.7, ht));
    const shake = Game.smoothstep(0.1, 0.25, ht) * Math.exp(-ht * 2.2) * Math.sin(ht * 17);
    const kick = A.hump(Game.clamp((ht - 0.12) / 0.5, 0, 1));

    // Rearing: gathered (crouch), up on the hind legs (up), front legs
    // pawing the air (paw), screaming with its head thrown back (cry),
    // and the jolt of the front hooves coming down (land).
    const rt = s.rear ? s.rear.t : REAR_FOR;
    const crouch = A.hump(Game.clamp(rt / 0.4, 0, 1));
    const up = Game.smoothstep(0.15, 0.8, rt) * (1 - Game.smoothstep(1.9, 2.6, rt));
    const legsUp = Game.smoothstep(0.2, 0.6, rt) * (1 - Game.smoothstep(1.95, 2.5, rt));
    const cry = Game.smoothstep(0.4, 0.6, rt) * (1 - Game.smoothstep(1.3, 1.8, rt));
    const land = A.hump(Game.clamp((rt - 2.45) / 0.4, 0, 1));
    const rise = -(0.95 + 0.04 * Math.sin(rt * 5)) * up; // nose up, swaying as it balances
    // Lifted so the hind hips stay just above their hocks, and moved back
    // so they stay over the hind hooves.
    const hy = HIND.hip[1] - BODY[1], hz = HIND.hip[2] - BODY[2];
    const rearLift = hy * (1 - Math.cos(rise)) + hz * Math.sin(rise) - 0.12 * up;
    const bodyZ = R.body.z - ((hy * Math.sin(rise) + hz * Math.cos(rise)) - hz) * 0.85;

    const pitch = -Math.atan2(gf - gh, FRONT.hip[2] - HIND.hip[2]) + Math.sin(A.TAU * s.phase) * 0.012 * m * (1 - g) -
      0.05 * tense + rise; // tucks its hindquarters under when struck
    const bodyY = R.body.y + bob + (gf + gh) / 2 - 0.04 * tense + rearLift - 0.05 * crouch - 0.06 * land;
    // The body rocks away from the blow about the hooves, which stay put.
    const roll = from * 0.07 * flinch;
    P.body.position.set(R.body.x - Math.sin(roll) * (bodyY - (gf + gh) / 2), bodyY, bodyZ);
    P.body.rotation.x = pitch;
    P.body.rotation.z = roll;

    Object.keys(LEGS).forEach(function (k) {
      const leg = LEGS[k], at = leg.at;
      const off = Game.lerp(GAITS.walk.legs[k], GAITS.trot.legs[k], g);
      const lp = A.wrap(s.phase - off);
      let z, y = 0;
      if (lp < stance) {
        z = travel / 2 - travel * (lp / stance);
      } else {
        const u = (lp - stance) / (1 - stance);
        // From back to front; at both ends going as fast as the ground.
        const u2 = u * u, u3 = u2 * u, slip = -s.stride * (1 - stance);
        z = -travel / 2 * (2 * u3 - 3 * u2 + 1) + travel / 2 * (3 * u2 - 2 * u3) + slip * (u3 - 2 * u2 + u) + slip * (u3 - u2);
        // Front hooves flick up early, hind ones later and lower.
        const shape = leg.front ? A.hump(Math.pow(u, 0.7)) : A.hump(Math.pow(u, 1.2));
        y = lift[leg.front ? 0 : 1] * shape * m * Math.min(1, s.stride / 0.8);
      }
      // Hip, where the tilted body has carried it.
      const hy = at.hip[1] - BODY[1], hz = at.hip[2] - BODY[2];
      const hip = [bodyY + hy * Math.cos(pitch) - hz * Math.sin(pitch), bodyZ + hy * Math.sin(pitch) + hz * Math.cos(pitch)];
      // The hind leg on the struck side lashes out backwards.
      const lash = !leg.front && leg.side === from ? kick : 0;
      const fz = at.hip[2] + z + (leg.front ? 0.02 : -0.02) - 0.42 * lash;
      let foot = [ground(at.hip[0] * leg.side, fz) + y + 0.34 * lash, fz];
      // Reared, the front legs fold up under the chest and paw the air,
      // one after the other.
      if (leg.front && legsUp > 0) {
        const paw = Math.sin(rt * 7.5 + (leg.side > 0 ? 0 : 2.2)) * Game.smoothstep(0.5, 0.8, rt);
        const air = [hip[0] - 0.5 + 0.08 * paw, hip[1] + 0.28 + 0.14 * paw];
        foot = [Game.lerp(foot[0], air[0], legsUp), Game.lerp(foot[1], air[1], legsUp)];
      }
      const a = A.reach(hip, foot, at.l1, at.l2, at.bend, 1.2);
      P[k].rotation.x = a.upper - pitch;
      P[k + "low"].rotation.x = a.lower - a.upper;
      P[k + "low"].scale.y = a.stretch;
    });

    // Neck and head: nod with each step at a walk, steadier at a trot;
    // down to the grass when grazing; now and then a look about.
    const nod = mix("nod", g) * m * Math.cos(2 * A.TAU * s.phase);
    const idle = (1 - m) * (0.04 * Math.sin(s.t * 0.7) + 0.03 * Math.sin(s.t * 1.9));
    // Grazing is never still: every second or so a short tug as it tears
    // a mouthful off, chewing in between, and the muzzle slowly drifting
    // from one tuft to the next. All of it fades out as the head comes up.
    const down = Game.smoothstep(0.75, 1, s.graze), t = s.t;
    const bite = A.wrap(t * 0.72 + 0.15 * Math.sin(t * 0.37)); // uneven rhythm
    const tug = bite < 0.22 ? Math.sin(Math.PI * bite / 0.22) * (0.75 + 0.25 * Math.sin(t * 0.53)) : 0;
    const chew = (1 - tug) * 0.018 * Math.sin(t * 8.5);
    const drift = 0.16 * Math.sin(t * 0.21) + 0.07 * Math.sin(t * 0.67 + 1);
    P.neck.rotation.order = P.head.rotation.order = "YXZ";
    // Reared, the neck bends forward to keep the head up, but is flung
    // back while it screams; a nod as the front hooves hit the ground.
    P.neck.rotation.x = -0.05 + nod + idle + s.graze * 1.66 - g * m * 0.1 - down * tug * 0.05 - 0.5 * throwUp +
      0.5 * up - 0.3 * cry + 0.15 * land;
    P.neck.rotation.y = s.look * 0.35 + down * drift - from * 0.4 * throwUp + 0.1 * shake;
    P.neck.rotation.z = down * 0.04 * Math.sin(t * 0.29);
    P.head.rotation.x = 0.05 - nod * 0.5 - s.graze * 0.08 + g * m * 0.1 + down * (chew - tug * 0.16) - 0.3 * throwUp +
      0.15 * up - 0.4 * cry;
    P.head.rotation.y = s.look * 0.25 + down * drift * 0.5 - from * 0.15 * throwUp;
    P.head.rotation.z = 0.14 * shake + 0.12 * cry * Math.sin(rt * 9);

    // Tail: hangs, swings with the stride, swishes at flies.
    const swish = Math.pow(0.5 + 0.5 * Math.sin(s.t * 0.43), 6) * Math.sin(s.t * 6.5) * 0.35;
    P.tail.rotation.x = -0.12 * g * m + 0.04 * Math.sin(A.TAU * s.phase) * m + 0.3 * tense + // clamped down when struck
      0.75 * up; // reared, it still hangs
    P.tail.rotation.z = swish * (1 - tense) + 0.06 * Math.sin(A.TAU * s.phase) * m + 0.5 * shake;
  };
  Game.rigs.horse.pose = Game.horsePose;
  Game.horseGaits = GAITS;
})();
