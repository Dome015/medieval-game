// ------------------------------------------------------------------
// The horse and wagon in the world: driving, and what the horse does
// when nobody drives it. Models and their motion are in
// js/models/horse.js and js/models/wagon.js; this file only moves them.
//
//   E          climb onto the bench / get down (Game.wagons.use)
//   W / S      go on (hold) / stop and back up
//   A / D      turn             Shift  trot faster
//
// How it moves: the horse pulls the front axle, which turns with it;
// the wagon body follows like a trailer, its rear axle dragged along
// behind the front. So the horse turns first and the wagon swings in
// after it, and it can't turn on the spot.
//
// Maps place wagons with "wagons": [{ x, z, rotY }] (the middle of the
// wagon, rotY as for objects: 0 faces +z). See docs/map-format.md.
// ------------------------------------------------------------------
(function () {
  "use strict";

  const A = Game.anim, cfg = Game.CONFIG;
  const MAX_TURN = 0.6;   // radians the front axle can turn under the bed
  const STEEPEST = Math.tan(cfg.maxSlope * Math.PI / 180); // no climbing past this
  const MIDDLE = 1.0;     // the wagon's middle, ahead of the rear axle
  const REACH = 2.2;      // how close you have to be to climb on

  const fwd = function (a) { return [Math.sin(a), Math.cos(a)]; };
  const wrapAngle = function (a) { return Math.atan2(Math.sin(a), Math.cos(a)); };
  // The lantern on the hook shines this much stronger than in the hand:
  // up there it lights the road ahead from above, not just your feet.
  const HOOK_LIGHT = 1.5;
  // A point given in a frame at (x, z) facing `a`, out in the world.
  function out(x, z, a, lx, lz) {
    const c = Math.cos(a), s = Math.sin(a);
    return [x + lx * c + lz * s, z - lx * s + lz * c];
  }

  // How far a circle reaches into the world's things (0 = free).
  function overlap(x, z, r, avoid, people) {
    let sum = 0;
    for (const c of Game.world.collidersNear(x, z)) {
      if (c.type === "circle") {
        sum += Math.max(0, c.r + r - Math.hypot(x - c.x, z - c.z));
      } else {
        const cos = Math.cos(c.rotY), sin = Math.sin(c.rotY), dx = x - c.x, dz = z - c.z;
        const lx = dx * cos - dz * sin, lz = dx * sin + dz * cos;
        const ox = Math.max(0, Math.abs(lx) - c.hw), oz = Math.max(0, Math.abs(lz) - c.hd);
        sum += Math.max(0, r - Math.hypot(ox, oz));
      }
    }
    // Nobody is driven over: the horse stops for people as for a wall.
    if (people) for (const p of people) sum += Math.max(0, p.r + r - Math.hypot(x - p.x, z - p.z));
    if (avoid) sum += Math.max(0, avoid.r + r - Math.hypot(x - avoid.x, z - avoid.z));
    const l = Game.land.limits;
    sum += Math.max(0, l[0] - x + r) + Math.max(0, x + r - l[2]) + Math.max(0, l[1] - z + r) + Math.max(0, z + r - l[3]);
    // The horse won't walk into deep water.
    const pond = Game.world.waterAt(x, z);
    if (pond && Game.world.standAt(x, z) < pond.y - 0.35) sum += 0.5;
    return sum;
  }

  function Wagon(at, scene, seed) {
    this.wagon = Game.buildRig("wagon", seed);
    this.horseRig = Game.buildRig("horse", seed + 1);
    scene.add(this.wagon.root, this.horseRig.root);
    this.horse = Game.horseState();
    this.pose = { steer: 0, shafts: 0, spin: { RL: 0, RR: 0, FL: 0, FR: 0 }, swing: [0, 0] };
    this.swing = { x: 0, z: 0, vx: 0, vz: 0 };
    this.heading = at.rotY || 0;   // the wagon body
    this.pull = this.heading;      // the horse and front axle
    const rear = out(at.x, at.z, this.heading, 0, -MIDDLE);
    this.x = rear[0];              // the middle of the rear axle
    this.z = rear[1];
    this.speed = 0;                // m/s, along the horse
    this.tilt = { y: Game.world.standAt(this.x, this.z), pitch: 0, roll: 0 };
    this.driven = false;
    this.home = { x: at.x, z: at.z };
    this.mind = { mode: "stand", left: 3, steer: 0 };
    this.bounce = 0;
    this.voiceIn = 4 + Math.random() * 8; // seconds to the horse's next snort or grunt
    // The driver's hands on the reins: steering (-1 left .. 1 right),
    // pulling up, urging on, and how slack the reins hang (0 taut .. 1).
    this.hands = { steer: 0, pull: 0, urge: 0, slack: 1 };
    this.wagon.lights.forEach(function (l) { Game.placed.lights.push(l); });
    this.place(0);
  }

  Wagon.prototype = {
    get front() { const f = fwd(this.heading); return [this.x + f[0] * Game.wagonSize.wheelbase, this.z + f[1] * Game.wagonSize.wheelbase]; },
    get horseAt() { const F = this.front, f = fwd(this.pull); return [F[0] + f[0] * Game.wagonSize.horse, F[1] + f[1] * Game.wagonSize.horse]; },

    // Circles that stand for the whole team, for bumping into things.
    circles: function () {
      const list = [];
      [-0.55, 0.35, 1.25, 2.15].forEach(function (lz) {
        const p = out(this.x, this.z, this.heading, 0, lz);
        list.push([p[0], p[1], 0.78]);
      }, this);
      const h = this.horseAt;
      [0.5, -0.45].forEach(function (lz) {
        const p = out(h[0], h[1], this.pull, 0, lz);
        list.push([p[0], p[1], 0.36]);
      }, this);
      return list;
    },
    blocked: function (avoid) {
      const x = this.x, z = this.z;
      const people = Game.people ? Game.people.colliders().filter(function (p) { return Math.hypot(p.x - x, p.z - z) < 9; }) : null;
      return this.circles().reduce(function (sum, c) { return sum + overlap(c[0], c[1], c[2], avoid, people); }, 0);
    },

    // Boxes the player can't walk through.
    colliders: function () {
      const m = out(this.x, this.z, this.heading, 0, MIDDLE), h = this.horseAt;
      return [
        { type: "box", x: m[0], z: m[1], hw: 0.9, hd: 1.85, rotY: this.heading },
        { type: "box", x: h[0], z: h[1], hw: 0.34, hd: 0.95, rotY: this.pull },
      ];
    },

    // input: { forward -1..1, steer -1..1 (right), fast }
    update: function (dt, input) {
      const W = Game.wagonSize;
      this.speak(dt);
      // Head down only while it is grazing by itself; any other time it
      // comes up (quickly, once someone takes the reins). Done here, every
      // frame, so nothing can leave it down.
      const grazing = !this.driven && this.mind.mode === "graze";
      // Down to the grass in about half a second, up a little slower.
      this.horse.graze = A.approach(this.horse.graze, grazing ? 1 : 0, grazing ? 1.9 : 1.5, dt);
      let want = 0;
      if (input.forward > 0) want = input.forward * (input.fast ? cfg.cartFastSpeed : cfg.cartSpeed);
      else if (input.forward < 0) want = input.forward * cfg.cartBackSpeed;
      for (const area of Game.land.slowAreas) {
        const h = this.horseAt;
        if (Math.hypot(h[0] - area.x, h[1] - area.z) < area.radius) want *= area.factor != null ? area.factor : 0.55;
      }
      // Slow to get going, quicker to stop; never straight from
      // forwards to backwards.
      const speeding = Math.abs(want) > Math.abs(this.speed) && Math.sign(want) !== -Math.sign(this.speed);
      this.speed = A.approach(this.speed, Math.sign(want) === -Math.sign(this.speed) ? 0 : want,
        speeding ? cfg.cartPickUp : cfg.cartBrake, dt);

      // The horse turns only while it walks.
      const turning = -input.steer * Math.min(1, Math.abs(this.speed) / 1.2) * Math.min(1, 0.55 + 0.1 * Math.abs(this.speed));
      const before = { x: this.x, z: this.z, heading: this.heading, pull: this.pull };
      Object.defineProperty(before, "lead", { value: this.horseAt, enumerable: false }); // not copied back
      const avoid = this.driven ? null : { x: Game.player.position.x, z: Game.player.position.z, r: 0.4 };
      const stuck = this.blocked(avoid);

      this.pull += turning * dt;
      const F = this.front, f = fwd(this.pull), d = this.speed * dt;
      const nx = F[0] + f[0] * d, nz = F[1] + f[1] * d;
      // The rear axle can only roll along the wagon: it ends up on the
      // line from where it was to where the front axle went (backing too).
      this.heading = Math.atan2(nx - this.x, nz - this.z);
      const hf = fwd(this.heading);
      this.x = nx - hf[0] * W.wheelbase;
      this.z = nz - hf[1] * W.wheelbase;
      if (Math.abs(d) < 1e-6) { this.heading = before.heading; this.x = before.x; this.z = before.z; }
      this.pull = this.heading + Game.clamp(wrapAngle(this.pull - this.heading), -MAX_TURN, MAX_TURN);

      // Ground too steep to walk up stops the horse as it stops you
      // (cfg.maxSlope): whichever end leads must not climb it.
      const leadBefore = this.speed >= 0 ? before.lead : [before.x, before.z];
      const lead = this.speed >= 0 ? this.horseAt : [this.x, this.z];
      const tooSteep = leadBefore && Game.land.standSteepness(lead[0], lead[1]) > STEEPEST &&
        Game.world.standAt(lead[0], lead[1]) > Game.world.standAt(leadBefore[0], leadBefore[1]) + 1e-4;
      if (tooSteep) {
        Object.assign(this, before);
        this.speed = 0;
      }
      // Walked into something: stay where we were, and stop.
      else if (this.blocked(avoid) > stuck + 1e-3) {
        Object.assign(this, before);
        if (Math.abs(this.speed) > 1.5 && Game.sound) Game.sound.play("thud", 0.5, { x: this.x, z: this.z });
        this.speed = 0;
        this.bumped = true;
      }
      this.place(dt, before, input);
    },

    // Put the wagon and horse where the state says, on the ground.
    place: function (dt, before, input) {
      const W = Game.wagonSize, H = Game.world.standAt, P = this.wagon.parts; // on a bridge, its deck
      const rl = out(this.x, this.z, this.heading, W.track, 0), rr = out(this.x, this.z, this.heading, -W.track, 0);
      const F = this.front, fl = out(F[0], F[1], this.pull, W.track, 0), fr = out(F[0], F[1], this.pull, -W.track, 0);
      // The four wheels' contact points, in the wagon's own space (the
      // front ones turned with the axle). It leans to fit the ground
      // under them, smoothly; then Game.settle sets its height so the
      // lowest wheel touches and no wheel is ever below the ground.
      const c = Math.cos(this.heading), sn = Math.sin(this.heading), x0 = this.x, z0 = this.z;
      const local = function (p) {
        const dx = p[0] - x0, dz = p[1] - z0;
        return [dx * c - dz * sn, 0, dx * sn + dz * c];
      };
      const wheels = [local(rl), local(rr), local(fl), local(fr)];
      const fit = Game.settle.fit(x0, z0, this.heading, wheels);
      const k = dt ? 1 - Math.exp(-dt * 14) : 1;
      this.tilt.pitch += (fit.pitch - this.tilt.pitch) * k;
      this.tilt.roll += (fit.roll - this.tilt.roll) * k;
      this.tilt.y = Game.settle.lift(x0, z0, this.heading, this.tilt.pitch, this.tilt.roll, wheels);
      // Everything that moves by itself moves only with each animation
      // frame (CONFIG.animationFps), its place as well as its pose. The
      // wagon you drive is the exception: it carries your eyes, so it
      // goes smoothly, and only its horse (below) steps.
      const posing = Game.time.tick || !dt;
      const root = this.wagon.root;
      if (this.driven || posing) {
        root.position.set(this.x, this.tilt.y, this.z);
        root.rotation.order = "YXZ";
        root.rotation.set(this.tilt.pitch, this.heading, this.tilt.roll);
      }

      // Wheels roll as far as their own rims went.
      const steer = wrapAngle(this.pull - this.heading);
      this.pose.steer = steer;
      if (before) {
        const back = (this.x - before.x) * Math.sin(this.heading) + (this.z - before.z) * Math.cos(this.heading);
        const dh = wrapAngle(this.heading - before.heading), dp = wrapAngle(this.pull - before.pull);
        const front = this.speed * dt;
        this.pose.spin.RL += (back - W.track * dh) / W.rearR;
        this.pose.spin.RR += (back + W.track * dh) / W.rearR;
        this.pose.spin.FL += (front - W.track * dp) / W.frontR;
        this.pose.spin.FR += (front + W.track * dp) / W.frontR;
      }

      // The horse, in the shafts.
      const h = this.horseAt, hr = this.horseRig.root, horse = this.horse;
      const hy = H(h[0], h[1]), was = this.horseWas || h;
      this.horseWas = h;
      const hc = Math.cos(this.pull), hs = Math.sin(this.pull);
      horse.ground = function (lx, lz) {
        return H(h[0] + lx * hc + lz * hs, h[1] - lx * hs + lz * hc) - hy;
      };
      // Where it is drawn is kept from the last animation frame: in the
      // world, or, in the shafts of the wagon you drive, relative to the
      // wagon, so it rides along smoothly but turns and steps by frames.
      if (posing || !this.horseHeld) {
        const c = Math.cos(this.heading), s = Math.sin(this.heading), dx = h[0] - this.x, dz = h[1] - this.z;
        this.horseHeld = { x: h[0], y: hy, z: h[1], turn: this.pull,
          lx: dx * c - dz * s, lz: dx * s + dz * c, ly: hy - this.tilt.y, lturn: wrapAngle(this.pull - this.heading) };
      }
      const held = this.horseHeld;
      if (this.driven) {
        const at = out(this.x, this.z, this.heading, held.lx, held.lz);
        hr.position.set(at[0], this.tilt.y + held.ly, at[1]);
        hr.rotation.y = this.heading + held.lturn;
      } else {
        hr.position.set(held.x, held.y, held.z);
        hr.rotation.y = held.turn;
      }
      if (dt) {
        const ahead = ((h[0] - was[0]) * hs + (h[1] - was[1]) * hc) / dt;
        horse.speed = A.follow(horse.speed, ahead, 20, dt);
        horse.look = A.follow(horse.look, input ? -input.steer * 0.6 : 0, 3, dt);
        const landed = Game.horseStep(horse, dt);
        if (landed.length && Game.sound) Game.sound.hoof(h[0], h[1], horse.trot, landed.length);
      }
      // Their poses (legs, wheels, shafts, the swinging lantern) change
      // only with each animation frame too.
      if (posing) Game.horsePose(this.horseRig, horse);

      // Shafts: up or down from their pin to the horse's harness.
      root.updateMatrixWorld(true);
      const pin = P.shafts.getWorldPosition(new THREE.Vector3());
      const loop = this.horseRig.parts.body.position.y - 1.12 + W.tug[1] + hy;
      const rest = Math.atan2(W.tug[1] - W.hinge[1], W.tug[2] - W.hinge[2]);
      const need = Math.atan2(loop - pin.y, W.horse + 0.12 - (W.hinge[2] - W.wheelbase));
      this.pose.shafts = rest - need - this.tilt.pitch * Math.cos(steer);

      // The lantern swings on its hook: a spring pushed about by the ride.
      if (dt) {
        const s = this.swing, accel = before ? (this.speed - (this.lastSpeed || 0)) / dt : 0;
        const side = this.speed * wrapAngle(this.heading - before.heading) / dt;
        const jolt = Math.sin(A.TAU * 2 * horse.phase) * horse.trot * horse.moving;
        s.vx += (-s.x * 40 - s.vx * 2.2 + accel * 0.35 + jolt * 2) * dt;
        s.vz += (-s.z * 40 - s.vz * 2.2 + side * 0.25) * dt;
        s.x += s.vx * dt;
        s.z += s.vz * dt;
        this.pose.swing[0] = Game.clamp(s.x, -0.5, 0.5);
        this.pose.swing[1] = Game.clamp(s.z, -0.5, 0.5);
        // The hands: a rein drawn back to turn, both back to stop, both
        // forward to go on; the reins hang loose when nothing is asked.
        const h = this.hands, ask = this.driven && input ? input : { forward: 0, steer: 0 };
        h.steer = A.follow(h.steer, ask.steer, 7, dt);
        h.pull = A.follow(h.pull, ask.forward < 0 || (ask.forward === 0 && Math.abs(this.speed) > 0.3) ? 1 : 0, 6, dt);
        h.urge = A.follow(h.urge, ask.forward > 0 && accel > 0.25 ? 1 : 0, 5, dt);
        h.slack = A.follow(h.slack, Math.max(0, 1 - h.pull - Math.abs(h.steer) * 0.6 - Math.min(Math.abs(this.speed), 3) * 0.15), 4, dt);
        this.lastSpeed = this.speed;
        // The bench jolts with every trotting stride.
        this.bounce = Math.abs(Math.sin(A.TAU * horse.phase)) * horse.trot * horse.moving;
      }
      // The carter's own lantern hangs here only while they drive, and
      // only when it would be out in their hand (after dusk, js/held.js);
      // they carry it on foot, so a wagon left behind is dark.
      const hung = this.driven && !!(Game.held && Game.held.lanternOut);
      this.wagon.parts.lantern.visible = hung;
      const lamp = Game.items.lantern.light; // the same lantern, the same light
      this.wagon.lights.forEach(function (l) {
        l.color = lamp.color;
        l.radius = lamp.radius;
        l.strength = hung ? lamp.strength * HOOK_LIGHT : 0;
      }, this);
      if (posing) this.wagon.def.pose(this.wagon, this.pose);
    },

    // Now and then the horse snorts, grunts or nickers: a grunt more
    // likely when pulling hard, a snort after trotting or at the grass.
    speak: function (dt) {
      this.voiceIn -= dt;
      if (this.voiceIn > 0) return;
      const horse = this.horse, effort = horse.trot * horse.moving, r = Math.random();
      const name = r < 0.45 + horse.graze * 0.2 ? "snort" : r < 0.8 + effort * 0.1 ? "grunt" : "nicker";
      const head = this.horseRig.parts.head.getWorldPosition(new THREE.Vector3());
      if (Game.sound) Game.sound.play(name, name === "grunt" ? 0.38 : 0.32, { x: head.x, z: head.z }, 35);
      this.voiceIn = (effort > 0.5 ? 5 : 8) + Math.random() * 12;
    },

    // What the driver's hands are doing, and the reins' way to the bit,
    // for js/held.js (which keeps the hands in view, like any held item).
    // Per side (left first): how far that hand is drawn back towards the
    // chest and lifted, in metres; the rings the rein runs through (back
    // pad, collar) and the bit, in the world; and how slack it hangs.
    reins: function () {
      const h = this.hands, P = this.horseRig.parts;
      const jog = Math.sin(A.TAU * this.horse.phase * 2) * this.horse.trot * this.horse.moving * 0.012;
      return [1, -1].map(function (s) {
        return {
          back: -s * 0.06 * h.steer + 0.05 * h.pull - 0.05 * h.urge, // a rein drawn to turn, both to stop
          lift: 0.035 * h.pull - 0.02 * h.urge + jog,
          rings: [
            P.body.localToWorld(new THREE.Vector3(s * 0.12, 1.54 - 1.12, 0.12)),  // back pad
            P.body.localToWorld(new THREE.Vector3(s * 0.2, 1.5 - 1.12, 0.69)),    // collar
            P.head.localToWorld(new THREE.Vector3(s * 0.07, 1.53 - 1.88, 1.38 - 0.98)), // bit
          ],
          slack: Game.clamp(h.slack + Math.max(0, s * h.steer) * 0.5, 0, 1), // the outside rein gives
        };
      });
    },

    // Where the driver's eyes are.
    eye: function () {
      const W = Game.wagonSize, p = new THREE.Vector3(W.seat[0], W.seat[1] + this.bounce * 0.025, W.seat[2]);
      return this.wagon.root.localToWorld(p);
    },

    // Left alone, the horse grazes, stands, and wanders a little,
    // never far from where it was left.
    think: function (dt) {
      const m = this.mind, horse = this.horse;
      m.left -= dt;
      // Walked into something: back off turning, then go the other way.
      if (this.bumped && m.mode === "walk") {
        m.mode = "back";
        m.left = 1.5 + Math.random();
        m.away = Math.random() < 0.5 ? -1 : 1;
        m.steer = m.away;
      }
      this.bumped = false;
      if (m.left <= 0) {
        const r = Math.random();
        if (m.mode === "graze" || m.mode === "back") m.mode = r < 0.6 ? "stand" : "walk";
        else if (m.mode === "stand") m.mode = r < 0.55 ? "graze" : "walk";
        else m.mode = r < 0.6 ? "graze" : "stand";
        m.left = m.mode === "graze" ? 6 + Math.random() * 10 : m.mode === "walk" ? 2 + Math.random() * 4 : 3 + Math.random() * 5;
        // After backing off turned to one side, it walks on that way.
        m.steer = m.away && m.mode === "walk" ? m.away * 0.9 : (Math.random() * 2 - 1) * 0.8;
        if (m.mode === "walk") m.away = 0;
        const h = this.horseAt, dx = this.home.x - h[0], dz = this.home.z - h[1];
        if (m.mode === "walk" && Math.hypot(dx, dz) > 7) { // head back
          const turn = wrapAngle(Math.atan2(dx, dz) - this.pull);
          m.steer = Game.clamp(-turn * 1.5, -1, 1);
        }
      }
      // It lifts its head before it sets off.
      const walking = m.mode === "walk" && horse.graze < 0.15;
      const backing = m.mode === "back";
      return { forward: walking ? 0.27 : backing ? -0.6 : 0, steer: walking || backing ? m.steer : 0, fast: false };
    },
  };

  // ---- All the wagons, and the one being driven ---------------------
  const list = [];
  let driving = null;

  function nearest() {
    const p = Game.player.position;
    let best = null, distance = REACH;
    list.forEach(function (w) {
      const a = out(w.x, w.z, w.heading, 0, -0.75), b = out(w.x, w.z, w.heading, 0, 2.8);
      const abx = b[0] - a[0], abz = b[1] - a[1];
      const t = Game.clamp(((p.x - a[0]) * abx + (p.z - a[1]) * abz) / (abx * abx + abz * abz), 0, 1);
      const d = Math.hypot(p.x - a[0] - abx * t, p.z - a[1] - abz * t) - 0.9;
      if (d < distance) { distance = d; best = w; }
    });
    return best;
  }

  function climbOn(w) {
    driving = w;
    w.driven = true;
    Game.player.ride({
      eye: function () { return w.eye(); },
      heading: function () { return w.heading; },
    });
    Game.toast("W go · S stop · A/D turn · Shift faster · E get down");
  }

  function getDown() {
    const w = driving;
    if (Math.abs(w.speed) > 1.2) { Game.toast("Stop first"); return; }
    // Off the driver's side if there is room, else the other, else behind.
    const spots = [[1.45, 1.8], [-1.45, 1.8], [0, -1.6], [1.45, -0.2], [-1.45, -0.2]];
    let spot = spots[0];
    for (const s of spots) {
      const p = out(w.x, w.z, w.heading, s[0], s[1]);
      if (overlap(p[0], p[1], 0.4) === 0 && !w.colliders().some(function (c) {
        return Math.abs((p[0] - c.x) * Math.cos(c.rotY) - (p[1] - c.z) * Math.sin(c.rotY)) < c.hw + 0.4 &&
          Math.abs((p[0] - c.x) * Math.sin(c.rotY) + (p[1] - c.z) * Math.cos(c.rotY)) < c.hd + 0.4;
      })) { spot = s; break; }
    }
    const p = out(w.x, w.z, w.heading, spot[0], spot[1]);
    w.driven = false;
    w.home = { x: w.x, z: w.z };
    w.mind = { mode: "stand", left: 2 + Math.random() * 2, steer: 0 };
    driving = null;
    Game.player.ride(null, p[0], p[1]);
  }

  Game.wagons = {
    list: list,
    get driving() { return driving; },

    // Called once the map is open.
    build: function (scene) {
      (Game.land.wagons || []).forEach(function (at, i) {
        list.push(new Wagon(at, scene, 4100 + i * 7));
      });
    },

    // Whether E would do something here, for the hint on screen.
    get canUse() { return !driving && !!nearest(); },
    use: function () {
      if (driving) getDown();
      else {
        const w = nearest();
        if (w) climbOn(w);
      }
    },

    update: function (dt) {
      list.forEach(function (w) {
        w.update(dt, w === driving ? Game.player.input : w.think(dt));
      });
    },

    // Everything the player bumps into besides the map's own things.
    // `all`: the one being driven too, for others than its driver.
    colliders: function (every) {
      const all = [];
      list.forEach(function (w) { if (every || w !== driving) w.colliders().forEach(function (c) { all.push(c); }); });
      return all;
    },

    // The loudest wagon, for the rumble of wheels.
    rumble: function (ear) {
      let best = null, level = 0;
      list.forEach(function (w) {
        const d = Math.hypot(w.x - ear.x, w.z - ear.z), l = Math.max(0, 1 - d / 40) * Math.min(1, Math.abs(w.speed) / 3);
        if (l > level) { level = l; best = w; }
      });
      return best ? { level: level, x: best.x, z: best.z } : null;
    },
  };
  Game.Wagon = Wagon;
})();
