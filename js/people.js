// ------------------------------------------------------------------
// People in the world: walkers (the farmer, js/models/farmer.js; any
// rig with a def.walker, js/models/walker.js), who wander about near
// where the map put them, stop now and then (and, if they have work,
// as the farmer his hoeing, sometimes do it), and turn their heads to
// look at you when you come close in front of them. Their models and
// motion are in js/models; this file only moves them.
//
// Maps place them with "people": [{ id, x, z, rotY, name, kind }]
// (rotY as for objects: 0 faces +z; kind: the rig, "farmer" if none;
// a kind not loaded on the page is left out).
// The editor's Person tool (N) puts them down. See docs/map-format.md.
// ------------------------------------------------------------------
(function () {
  "use strict";

  const A = Game.anim, cfg = Game.CONFIG;
  const WANDER = 9;        // metres from home he walks to, at most
  const WALK = 1.1;        // m/s, an unhurried walk
  const TURN = 2.2;        // radians a second he turns, walking
  const RADIUS = 0.32;     // his body, for bumping
  const SEE = 11;          // metres: how close you have to be to be looked at
  const SIGHT = 1.9;       // radians either side of straight ahead he notices you in
  const SHOW = 160;        // metres: past this he isn't drawn (the haze hides him)
  const ACT = 90;          // metres: past this he isn't moved, only stands
  const STEEPEST = Math.tan((cfg.maxSlope - 8) * Math.PI / 180); // he keeps off steep ground

  const wrapAngle = function (a) { return Math.atan2(Math.sin(a), Math.cos(a)); };

  // Whether he can stand at (x, z): clear of things, water, steep ground
  // and the player.
  function free(x, z, r) {
    for (const c of Game.world.collidersNear(x, z)) {
      if (c.type === "circle") {
        if (Math.hypot(x - c.x, z - c.z) < c.r + r) return false;
      } else {
        const cos = Math.cos(c.rotY), sin = Math.sin(c.rotY), dx = x - c.x, dz = z - c.z;
        if (Math.abs(dx * cos - dz * sin) < c.hw + r && Math.abs(dx * sin + dz * cos) < c.hd + r) return false;
      }
    }
    if (Game.wagons) for (const c of Game.wagons.colliders()) {
      const cos = Math.cos(c.rotY), sin = Math.sin(c.rotY), dx = x - c.x, dz = z - c.z;
      if (Math.abs(dx * cos - dz * sin) < c.hw + r && Math.abs(dx * sin + dz * cos) < c.hd + r) return false;
    }
    const l = Game.land.limits;
    if (x < l[0] + r || x > l[2] - r || z < l[1] + r || z > l[3] - r) return false;
    const water = Game.world.waterAt(x, z);
    if (water && water.water && Game.world.standAt(x, z) < water.y - 0.15) return false;
    return Game.land.standSteepness(x, z) < STEEPEST;
  }
  // Whether the way from (x0, z0) to (x1, z1) is clear, every half metre.
  function clearWay(x0, z0, x1, z1) {
    const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, z1 - z0) / 0.5));
    for (let i = 1; i <= n; i++) if (!free(Game.lerp(x0, x1, i / n), Game.lerp(z0, z1, i / n), RADIUS + 0.1)) return false;
    return true;
  }

  function Person(at, scene, seed) {
    this.at = at;
    this.rig = Game.buildRig(at.kind || "farmer", seed);
    scene.add(this.rig.root);
    this.walker = this.rig.def.walker;
    this.canWork = !!this.rig.def.labAct; // (something to do while standing)
    this.state = this.walker.state();
    this.x = at.x; this.z = at.z;
    this.heading = at.rotY || 0;
    this.home = { x: at.x, z: at.z };
    this.mind = { mode: "stand", left: 1 + Math.random() * 4, to: null };
    this.lookAt = 0; // seconds he has been looking at you, or not
    const self = this;
    // The ground under each foot, as the rig wants it (rig-local, from his feet).
    this.state.ground = function (lx, lz) {
      const c = Math.cos(self.heading), s = Math.sin(self.heading);
      return Game.world.standAt(self.x + lx * c + lz * s, self.z - lx * s + lz * c) - self.y;
    };
    this.y = Game.world.standAt(this.x, this.z);
    this.place(true);
  }

  Person.prototype = {
    // Where he is is worked out every frame; where he is drawn, like his
    // pose, changes only with each animation frame (CONFIG.animationFps),
    // so he steps and turns the way he moves: no smooth glide under a
    // blocky walk. `now`: draw him there at once.
    place: function (now) {
      this.y = Game.world.standAt(this.x, this.z);
      if (!now && !Game.time.tick) return;
      this.rig.root.position.set(this.x, this.y, this.z);
      this.rig.root.rotation.y = this.heading;
    },

    // What to do next: stand a while, hoe a while, or walk somewhere near
    // home that he can get to in a straight line.
    decide: function () {
      const m = this.mind, r = Math.random();
      if (m.mode !== "walk" && r < 0.6) {
        for (let tries = 0; tries < 8; tries++) {
          const a = Math.random() * Math.PI * 2, d = 2 + Math.random() * WANDER;
          // Mostly onwards from where he is, back towards home if far out.
          const far = Math.hypot(this.x - this.home.x, this.z - this.home.z) > WANDER * 0.6;
          const bx = far ? this.home.x : this.x, bz = far ? this.home.z : this.z;
          const x = bx + Math.sin(a) * d, z = bz + Math.cos(a) * d;
          if (Math.hypot(x - this.home.x, z - this.home.z) > WANDER) continue;
          if (clearWay(this.x, this.z, x, z)) {
            m.mode = "walk"; m.to = { x: x, z: z }; m.left = 30;
            return;
          }
        }
      }
      m.to = null;
      m.mode = r < 0.85 || !this.canWork ? "stand" : "work";
      m.left = m.mode === "work" ? 6 + Math.random() * 10 : 2 + Math.random() * 6;
    },

    update: function (dt, player) {
      const s = this.state, m = this.mind;
      m.left -= dt;
      let want = 0;
      if (m.mode === "walk" && m.to) {
        const dx = m.to.x - this.x, dz = m.to.z - this.z, far = Math.hypot(dx, dz);
        const turn = wrapAngle(Math.atan2(dx, dz) - this.heading);
        // He turns as he walks, slower while he still has far to turn;
        // slowing down to arrive.
        want = WALK * Game.clamp(far / 1.2, 0.25, 1) * Game.clamp(1.4 - Math.abs(turn), 0.35, 1);
        this.heading = wrapAngle(this.heading + Game.clamp(turn, -TURN * dt, TURN * dt) * Math.min(1, s.speed / 0.4 + 0.2));
        // Something (you, say) in the way: he stops and thinks again.
        const ahead = Math.max(0.5, s.speed * 0.6);
        const fx = this.x + Math.sin(this.heading) * ahead, fz = this.z + Math.cos(this.heading) * ahead;
        const you = player && Math.hypot(fx - player.x, fz - player.z) < RADIUS + 0.55;
        if (far < 0.25 || m.left <= 0 || you || !free(fx, fz, RADIUS)) { m.mode = "stand"; m.to = null; m.left = you ? 2 + Math.random() * 2 : 1.5 + Math.random() * 3; }
      } else if (m.left <= 0) this.decide();
      s.speed = A.approach(s.speed, want, want > s.speed ? 1.6 : 2.4, dt);
      s.working = m.mode === "work";
      // Moved by his speed along where he faces; his feet keep to the
      // ground by themselves (js/models/farmer.js).
      this.x += Math.sin(this.heading) * s.speed * dt;
      this.z += Math.cos(this.heading) * s.speed * dt;

      // You, near and in front of him: he looks at you, as far as his
      // neck turns; out of sight, he looks ahead again.
      s.look = 0;
      if (player) {
        const dx = player.x - this.x, dz = player.z - this.z, d = Math.hypot(dx, dz);
        const rel = wrapAngle(Math.atan2(dx, dz) - this.heading);
        if (d < SEE && d > 0.3 && Math.abs(rel) < SIGHT) s.look = rel; // + is to his left
      }
      this.walker.step(s, dt);
      this.place();
      // A new pose, with his place, only with each animation frame.
      if (Game.time.tick) this.rig.def.pose(this.rig, s);
    },

    collider: function () { return { type: "circle", x: this.x, z: this.z, r: RADIUS }; },
  };

  const list = [];
  Game.people = {
    list: list,
    // Called once the map is open.
    build: function (scene) {
      (Game.land.people || []).forEach(function (at, i) {
        const def = Game.rigs[at.kind || "farmer"];
        if (!def || !def.walker) return;
        list.push(new Person(at, scene, 5300 + i * 11));
      });
    },
    update: function (dt) {
      const p = Game.player.started || Game.player.position.lengthSq() ? Game.player.position : null;
      list.forEach(function (person) {
        const d = p ? Math.hypot(person.x - p.x, person.z - p.z) : 0;
        person.rig.root.visible = d < SHOW;
        if (d < ACT) person.update(dt, p);
      });
    },
    // What the player bumps into.
    colliders: function () { return list.map(function (person) { return person.collider(); }); },
  };
})();
