// ------------------------------------------------------------------
// The town watch: people of the map with a `post` or a `patrol`
// (docs/map-format.md), day and night. They have no home to go to and
// never sleep. Their models are in js/models/guard.js.
//
//   - `post: true`: stands where the map puts him, facing the way the map
//     turns him, and stays: only his head follows whoever goes by. Two
//     posted near each other have a few words now and then, each from his
//     own place. Out of the way of a cart he steps, and back again.
//   - `patrol: 45`: walks the streets within that many metres of his spot,
//     always to the crossing that no guard has been by for longest, and
//     stops there to look down the streets. When it gets dark he takes out
//     a lantern, which lights the street round him (Game.people.lamps);
//     he holds it up at a crossing, and at you, met in the night.
//
// Otherwise they are villagers (js/villagers.js): the walking, talking
// and making way are all theirs. One more thing they can be at, besides
// the villagers' (this.mind.mode): "guard", at his post.
// ------------------------------------------------------------------
(function () {
  "use strict";
  const Villager = Game.people.Villager, H = Villager.help, rnd = H.rnd, wrapAngle = H.wrapAngle;
  const EYE = 10, EYES = 1.3;        // metres, and radians either side: whom he keeps an eye on
  const HAIL = 3.4;                  // metres: this near at night, he holds up his lantern at you
  const WATCH = [7, 13];             // seconds he stops at a crossing
  const WORDS = 45;                  // seconds, about, between two posted guards' talks
  const SEEN = 7;                    // metres round him a street counts as looked at
  let clock = 0, lamps = [];

  function Guard(at, scene, seed) {
    Villager.call(this, at, scene, seed);
    this.guard = true;
    this.pitch = 0.82 + (seed * 7 % 11) / 100;
    this.post = at.post ? { x: at.x, z: at.z, face: at.rotY || 0 } : null;
    this.beat = null;
    this.inside = null;
    this.dusk = 0.1 + Math.random() * 0.6;   // how dark it has to be for his lantern
    this.eye = { left: 0, look: 0, who: null }; // where he looks
    this.stamp = 0;
    this.mind = { mode: "stand", left: 1 };
    if (!this.post) {
      this.light = { pos: new THREE.Vector3(), color: [1.0, 0.58, 0.24], radius: 10, strength: 0 };
      lamps.push(this.light);
    }
  }
  const V = Villager.prototype, G = Guard.prototype = Object.create(V);

  G.late = function () { return false; };
  G.notice = function (player) { // nobody startles a guard; but who goes there?
    const m = this.mind;
    if (this.post || !player || !this.state.lamp || this.ignore > 0 || (m.mode !== "go" && m.mode !== "stand")) return;
    if (Math.hypot(player.x - this.x, player.z - this.z) > HAIL || Math.abs(this.bearing(player)) > 1 || H.behindWall(this.x, this.z, player.x, player.z)) return;
    this.mind = { mode: "look", left: rnd([3, 5]), then: m, away: 0, far: HAIL + 1.5 };
  };
  G.meet = function () { if (!this.post) V.meet.call(this); };

  // The clock may jump: it is all the same to them. Only the first time:
  G.settle = function () {
    if (this.set) return;
    this.set = true;
    if (this.post) { this.mind = { mode: "guard" }; return; }
    const from = H.pick(this.streets()) || Game.ways.nearest(this.x, this.z);
    if (from) { this.x = from.x; this.z = from.z; }
    this.choose();
    const q = this.way[1] || this.way[0];
    if (q) this.heading = Math.atan2(q.x - this.x, q.z - this.z);
    this.place(true);
  };

  // ---- On patrol -------------------------------------------------------------
  // The crossings of his beat (or, if it has hardly any, all its streets).
  G.streets = function () {
    if (this.beat) return this.beat;
    const at = this.at, reach = at.patrol === true ? 45 : at.patrol;
    const all = Game.ways.points.filter(function (p) { return p.through && Math.hypot(p.x - at.x, p.z - at.z) < reach; });
    const cross = all.filter(function (p) { return p.next.length > 2; });
    return this.beat = cross.length > 3 ? cross : all;
  };
  G.choose = function () {
    if (this.post) { this.toPost(); return; }
    const self = this;
    let best = null, most = -Infinity;
    this.streets().forEach(function (p) {
      const d = Math.hypot(p.x - self.x, p.z - self.z);
      if (d < 14) return;
      let want = Math.min(600, clock - (p.seen == null ? -600 : p.seen)) * (0.8 + Math.random() * 0.4) - d * 1.5;
      Game.people.list.forEach(function (o) { // (not where another is going)
        if (o === self || !o.guard || o.post || !o.way.length) return;
        const end = o.way[o.way.length - 1];
        if (Math.hypot(end.x - p.x, end.z - p.z) < 18) want -= 300;
      });
      if (want > most) { most = want; best = p; }
    });
    if (!best || !this.setOff({ at: best })) this.mind = { mode: "stand", left: rnd(WATCH) };
  };
  G.arrive = function () {
    const g = this.goal;
    this.goal = null;
    if (this.post) { this.mind = { mode: "guard" }; return; }
    // At the crossing: he turns to one of its streets, and looks down the others.
    const on = g && g.at && g.at.next.length ? H.pick(g.at.next).to : null;
    this.eye.left = 0;
    this.mind = { mode: "stand", left: rnd(WATCH), watch: true, face: on ? Math.atan2(on.x - this.x, on.z - this.z) : null };
  };

  // ---- At his post -------------------------------------------------------------
  G.toPost = function () {
    const p = this.post;
    if (Math.hypot(p.x - this.x, p.z - this.z) < 0.3) { this.mind = { mode: "guard" }; return; }
    this.goal = { post: true, at: p };
    this.way = [{ x: p.x, z: p.z }];
    this.mind = { mode: "go", left: 0 };
    this.stuck = 0;
  };
  G.stay = function (now, dt, player, near) {
    const p = this.post;
    if (Math.hypot(p.x - this.x, p.z - this.z) > 0.3) { this.toPost(); return; }
    if (this.state.speed < 0.1) this.turnTo(p.face, dt);
    this.state.look = this.glance(dt, player, near);
    if (!near || this.quiet > 0 || Math.random() > dt / WORDS) return;
    const self = this;
    if (this.mate === undefined) this.mate = Game.people.list.find(function (o) { return o !== self && o.post && Math.hypot(o.x - self.x, o.z - self.z) < 10; }) || null;
    if (this.mate && this.mate.mind.mode === "guard") H.startTalk(this, this.mate, true);
  };

  // ---- His eyes ------------------------------------------------------------------
  // On you, or whoever else goes by in front of him; else here and there.
  G.glance = function (dt, player, near) {
    const e = this.eye, self = this;
    if (!near) return 0;
    const sees = function (p) { return Math.hypot(p.x - self.x, p.z - self.z) < EYE && Math.abs(self.bearing(p)) < EYES; };
    if (player && sees(player)) { e.left = Math.min(e.left, 0.6); e.who = null; return this.bearing(player); }
    e.left -= dt;
    if (e.left <= 0) {
      e.left = rnd([1.6, 4]);
      e.look = this.mind.watch ? (e.look > 0 ? -1 : 1) * rnd([0.5, 1.15]) : Math.random() < 0.45 ? 0 : (Math.random() - 0.5) * 1.7;
      e.who = null;
      if (Math.random() < 0.7) {
        let far = EYE;
        Game.people.list.forEach(function (p) {
          const d = Math.hypot(p.x - self.x, p.z - self.z);
          if (p !== self && !p.guard && p.mind.mode === "go" && d < far && sees(p)) { far = d; e.who = p; }
        });
      }
    }
    if (e.who && e.who.mind.mode !== "in" && sees(e.who)) return this.bearing(e.who);
    return e.look;
  };

  G.update = function (dt, player, near) {
    const s = this.state;
    if (!this.post) {
      s.lamp = Game.uniforms.uLamp.value > this.dusk ? 1 : 0;
      const m = this.mind;
      s.raise = s.lamp && (m.mode === "look" || (m.mode === "stand" && m.watch && m.left > 1.5)) ? 1 : 0;
      this.stamp -= dt;
      if (this.stamp <= 0) { // what he has looked at
        this.stamp = 2;
        const self = this;
        this.streets().forEach(function (p) { if (Math.hypot(p.x - self.x, p.z - self.z) < SEEN) p.seen = clock; });
      }
    }
    V.update.call(this, dt, player, near);
    if (this.light) {
      if (!near) s.lampNow = s.lamp; // (nobody saw him take it out)
      const l = this.light, c = Math.cos(this.heading), n = Math.sin(this.heading), k = this.size, up = s.raiseNow || 0;
      // Ahead of him and a little out, so his own coat doesn't hide it.
      l.pos.set(this.x + (0.4 * c + 0.5 * n) * k, this.y + (0.95 + 0.4 * up) * k, this.z + (-0.4 * n + 0.5 * c) * k);
      l.strength = 1.15 * Math.max(0, ((s.lampNow || 0) - 0.6) / 0.4);
    }
  };

  Game.people.Guard = Guard;
  Game.people.lamps = lamps; // lights that walk about (js/world/effects.js)
  Game.people.passing = function (dt) { clock += dt; };
})();
