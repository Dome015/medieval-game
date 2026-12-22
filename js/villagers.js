// ------------------------------------------------------------------
// Villagers: people who live somewhere. A person on the map with a
// `home` (the id of a building with a door) spends the day walking the
// village's paths (js/ways.js) from one place to another: to a stall or
// the well, to somebody's door and in, or just for a walk, out by one
// street and home by another. They stop at stalls and the like, and to
// talk; never in the middle of nowhere.
//
//   - The player right up against them, they stop short, startled, and
//     look for a moment, without a word, then go on; for a while after that
//     they take no notice. In their way, he is walked round (V.detour).
//   - Two who meet may stop, face each other and talk, turn about.
//   - One with a `field` as well (the id of a field) works it instead of
//     going about: out first thing, hoeing along the furrows one after
//     another, a rest on the hoe now and then, and home at dusk.
//   - One with a `stall` (the id of a market stall) stands behind it until
//     dusk, and deals with whoever comes to the counter; whatever happens
//     there, that is where they stay.
//   - Towards sunset everybody goes home and stays in until morning.
//
// Their words mean nothing (js/voice.js).
// What they do is this.mind.mode:
//   "go" along this.way · "stand" somewhere · "look" at the player ·
//   "work" the field (js/models/farmer.js: hoeing) ·
//   "sell" behind the stall · "talk" with this.mind.pair · "in" a house (not drawn at all)
// ------------------------------------------------------------------
(function () {
  "use strict";
  const A = Game.anim, Person = Game.people.Person, free = Game.people.free;
  const WALK = 1.15, HURRY = 1.6;     // m/s; hurrying only out of a cart's way
  const TURN = 2.6, TURN_STILL = 1.9; // radians a second, walking and on the spot
  const NOTICE = 1.5;                 // metres: how near the player has to be to startle them
  const STARTLED = 4.5;               // radians a second they turn to him then
  const SIGHT = 1.25;                 // radians either side of ahead they see him in
  const LOOK_FOR = [1.6, 3.2];        // seconds they stand and look
  const IGNORE = [25, 50];            // seconds after that they take no notice
  const MEET = 2.6, MEET_CHANCE = 0.4; // metres, and how often a meeting is a talk
  const TALK_FOR = [9, 22], TALK_AGAIN = [40, 90];
  const APART = 1.25;                 // metres between two who talk
  const FURROW = 1.1, PACE = 1.5;     // metres between furrows (js/models/field.js), and from one spot to the next
  const HOE_FOR = [11, 18];           // seconds hoeing at each spot
  const REST_CHANCE = 0.2, REST_FOR = [4, 8]; // then sometimes a rest
  const COUNTER = 3.1;                // metres: the player this near a seller is at the counter
  const KNOCK_OFF = 18.3;             // the hour work ends, in the fields and at the stalls: at dusk

  const wrapAngle = function (a) { return Math.atan2(Math.sin(a), Math.cos(a)); };
  const rnd = function (r) { return r[0] + Math.random() * (r[1] - r[0]); };
  const pick = function (list) { return list[Math.floor(Math.random() * list.length)]; };
  let doors = null; // every door on the map, for calling on people

  function Villager(at, scene, seed) {
    Person.call(this, at, scene, seed);
    const P = this.rig.def.peasant || {};
    this.woman = !!P.woman;
    this.pitch = 0.94 + (seed * 7 % 13) / 100; // the same two voices, a shade higher or lower
    this.villager = true;
    const house = Game.land.objects.find(function (o) { return o.id === at.home; });
    this.door = Game.ways.doorOf(house);
    if (!doors) doors = Game.land.objects.map(Game.ways.doorOf).filter(Boolean);
    this.side = 0.25 + Math.random() * 0.35; // keeps this far to the right of the middle, as a share of the path
    const field = at.field && Game.land.objects.find(function (o) { return o.id === at.field; });
    this.field = field ? furrowsOf(field) : null;
    this.stall = at.stall ? Game.ways.sellAt(Game.land.objects.find(function (o) { return o.id === at.stall; })) : null;
    this.behind = false;                     // behind the counter now
    this.wake = 6.1 + Math.random() * 1.6;   // the hour they come out
    this.early = Math.random() * 0.5;        // how much before the rest they turn in
    if (this.field) this.wake = 6;           // the first out
    if (this.stall) this.wake = 5.4 + Math.random() * 0.6; // to set out the goods
    this.ignore = Math.random() * 6;         // seconds they won't notice the player for
    this.quiet = Math.random() * 30;         // seconds before they'd stop for a talk
    this.met = null;                         // whom they have just passed without stopping
    this.speech = null;
    this.stuck = 0; this.ghost = 0;
    this.plan = 0;                           // seconds before they look again for a way round the player
    this.hour = null;
    this.way = []; this.goal = null; this.spot = null;
    this.mind = { mode: "in", left: 0 };
    this.inside = this.door;
  }
  Villager.prototype = Object.create(Person.prototype);
  const V = Villager.prototype;

  // ---- Working the land --------------------------------------------------
  // Where to stand to hoe a field, in the order it is done: along one
  // furrow and back along the next, from the side they come in by.
  function furrowsOf(o) {
    const def = Game.models[o.type], p = Object.assign({}, def.defaults, o.params), k = o.scale || 1;
    const c = Math.cos(o.rotY || 0), s = Math.sin(o.rotY || 0), hw = p.w / 2 - 1.2, hd = p.d / 2;
    const at = Game.ways.nearest(o.x, o.z), spots = [];
    if (!at) return null;
    const dx = at.x - o.x, dz = at.z - o.z, side = dx * c - dz * s < 0 ? -1 : 1, front = dx * s + dz * c < 0 ? -1 : 1;
    for (let i = 0, z = hd - 0.6; z > -hd + 0.6; i++, z -= FURROW) {
      const way = i % 2 ? side : -side; // walking towards +x or -x
      for (let x = -hw; x <= hw; x += PACE) {
        const lx = x * way, lz = z * front;
        if (p.scarecrow && Math.hypot(lx - 0.5, lz + 0.5) < 1.6) continue;
        spots.push({ x: o.x + (lx * c + lz * s) * k, z: o.z + (-lx * s + lz * c) * k, face: Math.atan2(way * c, -way * s) });
      }
    }
    return { at: at, spots: spots, next: Math.floor(Math.random() * spots.length) };
  }
  V.inField = function () {
    const f = this.field, s = f.spots[f.next];
    return !this.inside && Math.hypot(s.x - this.x, s.z - this.z) < PACE * 2.5;
  };
  // To the next spot along the furrow.
  V.toWork = function () {
    const f = this.field;
    const goal = { hoe: f.spots[f.next], at: f.at };
    if (this.inField()) {
      this.leaveSpot();
      this.goal = goal;
      this.way = [{ x: goal.hoe.x, z: goal.hoe.z }];
      this.mind = { mode: "go", left: 0 };
      this.stuck = 0;
      return true;
    }
    return this.setOff(goal);
  };
  V.hoe = function (spot) { this.mind = { mode: "work", left: rnd(HOE_FOR), face: spot.face }; };

  // ---- The day ---------------------------------------------------------
  // Whether it is time to be at home: from when they'd need to set off to
  // be in by the time it is dark, until they get up.
  V.late = function () {
    const h = Game.time.hour;
    if (h < this.wake || h > 21) return true;
    if (this.stall || this.field) return h > KNOCK_OFF + this.early;
    const second = 24 / Game.CONFIG.dayLengthSeconds; // hours
    const far = 1.7 * Math.hypot(this.x - this.door.x, this.z - this.door.z) / WALK;
    return h > Game.clamp(20 - far * second, 14.5, 18.9) - this.early;
  };

  // The clock was put on (or this is the start): be where one would be.
  V.settle = function () {
    this.leaveTalk();
    this.speech = null; this.state.talk = 0; this.behind = false;
    if (this.late()) { this.enter(this.door, 0); return; }
    if (this.field) { // at it already
      const spot = this.field.spots[this.field.next];
      this.inside = null; this.goal = null; this.way = [];
      this.x = spot.x; this.z = spot.z; this.heading = spot.face;
      this.hoe(spot);
      this.place(true);
      return;
    }
    if (this.stall) { // minding it
      this.inside = null; this.goal = null; this.way = [];
      this.x = this.stall.x; this.z = this.stall.z; this.heading = this.stall.face;
      this.sell();
      this.place(true);
      return;
    }
    // Somewhere on the way to something.
    this.x = this.door.x; this.z = this.door.z;
    this.inside = null;
    this.mind = { mode: "go", left: 0 };
    this.choose();
    const n = Math.floor(Math.random() * this.way.length * 0.8), p = this.way[n];
    if (!p) return;
    this.way.splice(0, n + 1);
    this.x = p.x; this.z = p.z;
    const q = this.way[0];
    if (q) this.heading = Math.atan2(q.x - p.x, q.z - p.z);
    this.place(true);
  };

  // ---- Where to ----------------------------------------------------------
  V.leaveSpot = function () { if (this.spot) { if (this.spot.user === this) this.spot.user = null; this.spot = null; } };

  // Sets off for a goal: { door }, { spot }, { hoe, at } or { sell }; with
  // `via` (points of the net), round by those, and not twice the same way.
  // (`start`, `past`: from there, and not by way of that: V.otherWay)
  const whither = function (goal) { return (goal.door || goal.spot || goal.sell || goal).at; };
  V.setOff = function (goal, start, past) {
    const to = whither(goal), stall = this.stall;
    let from = start || (this.behind ? stall.at : this.inside ? this.inside.at : Game.ways.nearest(this.x, this.z));
    const way = [], trodden = new Set();
    for (const p of (goal.via || []).concat(to)) {
      const leg = Game.ways.route(from, p, past, trodden);
      if (!leg) return false;
      leg.forEach(function (q) { trodden.add(q); if (way[way.length - 1] !== q) way.push(q); });
      from = p;
    }
    this.leaveSpot();
    if (goal.spot) { goal.spot.user = this; this.spot = goal.spot; }
    this.goal = goal;
    // Keep to the right, so those who meet pass each other.
    this.way = way.map(function (p, i) {
      const a = way[Math.max(0, i - 1)], b = way[Math.min(way.length - 1, i + 1)];
      const dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz) || 1, off = Math.max(0, p.w / 2 - 0.35) * this.side * 2;
      return { x: p.x - dz / l * off, z: p.z + dx / l * off };
    }, this);
    if (goal.door) this.way.push({ x: goal.door.x + Math.sin(goal.door.face) * 0.9, z: goal.door.z + Math.cos(goal.door.face) * 0.9 }, { x: goal.door.x, z: goal.door.z });
    if (goal.spot) this.way.push({ x: goal.spot.x, z: goal.spot.z });
    if (goal.hoe) this.way.push({ x: goal.hoe.x, z: goal.hoe.z });
    if (this.behind && !start) this.way = stall.way.slice().reverse().concat(this.way);
    this.behind = false;
    if (goal.sell) this.way = this.way.concat(stall.way, { x: stall.x, z: stall.z });
    this.mind = { mode: "go", left: 0 };
    this.stuck = 0;
    return true;
  };

  V.choose = function () {
    if (this.field && this.toWork()) return;
    if (this.stall && this.setOff({ sell: this.stall })) return;
    const r = Math.random(), self = this;
    // No further from home than they can be back by dark.
    const left = (19.5 - Game.time.hour) * Game.CONFIG.dayLengthSeconds / 24;
    const reach = Game.clamp(left * 0.5, 25, 95), home = this.door;
    // Of a few that come to mind, the one with the fewest people about or
    // on their way there: so the whole village is lived in, not only its
    // middle.
    const out = Game.people.list.filter(function (p) { return p !== self && p.villager && !p.guard && p.mind.mode !== "in"; });
    const some = function (list) {
      let best = null, least = Infinity;
      for (let i = 0, had = 0; i < 40 && had < 5; i++) { // (in a big town most are out of reach)
        const c = pick(list), d = c ? Math.hypot(c.x - self.x, c.z - self.z) : 0;
        if (d < 12 || Math.hypot(c.x - home.x, c.z - home.z) > reach) continue;
        had++;
        let crowd = d / 130; // (and rather near than far)
        out.forEach(function (p) {
          const end = p.way.length ? p.way[p.way.length - 1] : p;
          crowd += Math.max(0, 1 - Math.hypot(p.x - c.x, p.z - c.z) / 30) + Math.max(0, 1 - Math.hypot(end.x - c.x, end.z - c.z) / 30);
        });
        if (crowd < least) { least = crowd; best = c; }
      }
      return best;
    };
    let goal = null;
    if (r < 0.25) {
      const spot = some(Game.ways.visits().filter(function (v) { return !v.user; }));
      if (spot) goal = { spot: spot };
    } else if (r < 0.55) {
      const door = some(doors);
      if (door) goal = { door: door };
    }
    // Otherwise a walk: round by a street or two and home by others.
    if (!goal) {
      const streets = Game.ways.points.filter(function (p) { return p.through && p.busy < 1.2 && Math.hypot(p.x - home.x, p.z - home.z) < 85; });
      const via = [some(streets), Math.random() < 0.5 ? some(streets) : null].filter(Boolean);
      goal = { door: this.door, via: via };
    }
    if (!this.setOff(goal) && !this.setOff({ door: this.door })) this.enter(this.door, 20); // (cut off from everywhere)
  };

  V.enter = function (door, seconds) {
    this.leaveSpot();
    this.inside = door;
    this.x = door.x; this.z = door.z;
    this.heading = door.face;
    this.state.speed = 0; this.state.look = 0; this.state.lookNow = 0; this.state.feet = null;
    this.mind = { mode: "in", left: seconds };
    this.rig.root.visible = false;
  };

  V.arrive = function () {
    const g = this.goal;
    this.goal = null;
    if (g && g.door) {
      if (g.door !== this.inside) Game.sound.play("door", 0.32, this, 24);
      this.enter(g.door, g.door === this.door ? rnd([15, 45]) : rnd([8, 30]));
    } else if (g && g.hoe) {
      this.hoe(g.hoe);
    } else if (g && g.sell) {
      this.sell();
    } else if (g && g.spot) {
      this.mind = { mode: "stand", left: rnd([6, 16]), face: g.spot.face, at: g.spot.id };
    } else this.choose();
  };

  // ---- Selling -------------------------------------------------------------
  V.sell = function () { this.behind = true; this.mind = { mode: "sell", left: 0 }; };
  // A customer at a counter: a word with whoever sells there.
  V.deal = function () {
    const at = this.mind.at, self = this;
    const seller = Game.people.list.find(function (p) { return p.stall && p.stall.id === at && p.mind.mode === "sell"; });
    if (!seller || seller.speech) return;
    this.mind.at = null;
    startTalk(self, seller, true);
  };

  // ---- Talking -------------------------------------------------------------
  // So many sentences, one after another.
  V.say = function (many) { this.speech = { left: many, wait: 0, saying: 0 }; };
  V.speak = function (dt) {
    const s = this.speech;
    this.state.talk = s && s.saying > 0 ? 1 : 0;
    if (!s) return;
    if (s.saying > 0) { s.saying -= dt; return; }
    s.wait -= dt;
    if (s.wait > 0) return;
    if (!s.left) { this.speech = null; return; }
    s.left--;
    s.saying = this.voice("talk", 0.75) || 0.9 + Math.random() * 1.2;
    s.wait = 0.15 + Math.random() * 0.35;
  };

  // Aloud, in their own pitch; returns for how long.
  V.voice = function (name, loud) {
    return Game.sound.play(name + (this.woman ? "F" : "M"), loud, this, 22, this.pitch * (0.98 + Math.random() * 0.04));
  };

  V.leaveTalk = function () {
    const pair = this.mind.pair;
    if (!pair) return;
    [pair.a, pair.b].forEach(function (p) {
      if (p.behind) p.sell();
      else p.mind = { mode: p.way.length ? "go" : "stand", left: pair.counter ? rnd([1, 4]) : 1, face: pair.counter ? p.spot && p.spot.face : null };
      p.quiet = rnd(TALK_AGAIN);
      p.state.listen = 0;
      p.state.look = 0;
    });
  };
  // `counter`: across one, each staying where they are.
  function startTalk(a, b, counter) {
    const pair = { counter: counter, a: a, b: b, left: rnd(TALK_FOR), turn: Math.random() < 0.5 ? a : b, pause: 0.6 };
    [a, b].forEach(function (p) { p.mind = { mode: "talk", pair: pair }; p.speech = null; });
  }
  // One of the two (a) keeps the talk going: whose turn it is, when it ends.
  function keepTalk(pair, dt) {
    pair.left -= dt;
    const close = pair.counter || Math.hypot(pair.a.x - pair.b.x, pair.a.z - pair.b.z) < APART + 0.6;
    if (!close || pair.a.speech || pair.b.speech) return;
    pair.pause -= dt;
    if (pair.pause > 0) return;
    if (pair.left <= 0) { pair.a.leaveTalk(); return; }
    // The other says something back, or only "mm-hm" and is told more.
    const other = pair.turn === pair.a ? pair.b : pair.a;
    if (pair.said && Math.random() < 0.3) {
      pair.said = false;
      pair.pause = (other.voice("hum", 0.5) || 0.4) + 0.15;
      return;
    }
    if (pair.said) pair.turn = other;
    pair.turn.say(Math.random() < 0.3 ? 2 : 1);
    pair.said = true;
    pair.pause = 0.15 + Math.random() * 0.45;
  }

  // Meeting someone: once for each time two come together.
  V.meet = function () {
    const m = this.mind;
    if (this.met && Math.hypot(this.met.x - this.x, this.met.z - this.z) > MEET * 2) this.met = null;
    if (this.stall) return; // (they only talk across the counter)
    if (this.met || this.quiet > 0 || (m.mode !== "go" && m.mode !== "stand") || this.speech) return;
    for (const p of Game.people.list) {
      if (p === this || !p.villager || p.stall || p.met || p.quiet > 0 || (p.mind.mode !== "go" && p.mind.mode !== "stand")) continue;
      const dx = p.x - this.x, dz = p.z - this.z, d = Math.hypot(dx, dz);
      if (d > MEET || d < 0.5) continue;
      const to = Math.atan2(dx, dz);
      if (Math.cos(to - this.heading) < 0.3 || Math.cos(to + Math.PI - p.heading) < 0.3) continue; // face to face
      if (m.leaving || p.mind.leaving) continue;
      this.met = p; p.met = this;
      if (Math.random() < MEET_CHANCE && !this.late() && !p.late()) startTalk(this, p);
      return;
    }
  };

  // ---- Seeing the player -----------------------------------------------------
  // Walls hide him; stalls, fences and the like don't.
  function behindWall(x0, z0, x1, z1) {
    const n = Math.ceil(Math.hypot(x1 - x0, z1 - z0) / 0.6);
    for (let i = 1; i < n; i++) {
      const x = Game.lerp(x0, x1, i / n), z = Game.lerp(z0, z1, i / n);
      for (const c of Game.world.collidersNear(x, z)) {
        if (c.type !== "box" || Math.min(c.hw, c.hd) < 1) continue;
        const cos = Math.cos(c.rotY), sin = Math.sin(c.rotY), dx = x - c.x, dz = z - c.z;
        if (Math.abs(dx * cos - dz * sin) < c.hw && Math.abs(dx * sin + dz * cos) < c.hd) return true;
      }
    }
    return false;
  }
  V.bearing = function (p) { return wrapAngle(Math.atan2(p.x - this.x, p.z - this.z) - this.heading); };
  V.notice = function (player) {
    const m = this.mind;
    if (!player || this.ignore > 0 || (m.mode !== "go" && m.mode !== "stand" && m.mode !== "work" && m.mode !== "sell")) return;
    const d = Math.hypot(player.x - this.x, player.z - this.z);
    if (d > NOTICE || Math.abs(this.bearing(player)) > SIGHT || behindWall(this.x, this.z, player.x, player.z)) return;
    this.mind = { mode: "look", left: rnd(LOOK_FOR), then: m, away: 0 };
  };

  // Turns on the spot; returns how far there is still to go.
  V.turnTo = function (heading, dt, fast) {
    const off = wrapAngle(heading - this.heading);
    this.heading = wrapAngle(this.heading + Game.clamp(off, -(fast || TURN_STILL) * dt, (fast || TURN_STILL) * dt));
    this.state.turning = Math.abs(off) > 0.12 ? 1 : 0; // (the feet step round: js/models/walker.js)
    return Math.abs(off);
  };

  // ---- Round the player --------------------------------------------------------
  // How near the way ahead (the next `reach` metres of it) passes to him.
  V.passes = function (player, reach) {
    let x = this.x, z = this.z, gone = 0, near = Infinity;
    for (const p of this.way) {
      const dx = p.x - x, dz = p.z - z, l = Math.hypot(dx, dz);
      if (l > 1e-3) {
        const t = Game.clamp(((player.x - x) * dx + (player.z - z) * dz) / (l * l), 0, Math.min(1, (reach - gone) / l));
        near = Math.min(near, Math.hypot(x + dx * t - player.x, z + dz * t - player.z));
      }
      gone += l; x = p.x; z = p.z;
      if (gone > reach) break;
    }
    return near;
  };
  // Finds a way round him, on a grid of little squares about where they
  // are: past houses, stalls and people standing about, back to their own
  // way beyond him. False if there is none (he is standing in a narrow lane).
  const CELL = 0.4, ACROSS = 31, HALF = 15, CLEAR = 1.05;
  V.detour = function (player) {
    // Where to come back to the way: past him, and clear of him.
    let to = -1, gone = 0, x = this.x, z = this.z;
    for (let i = 0; i < this.way.length; i++) {
      const p = this.way[i];
      gone += Math.hypot(p.x - x, p.z - z); x = p.x; z = p.z;
      if (Math.max(Math.abs(p.x - this.x), Math.abs(p.z - this.z)) > HALF * CELL - 0.3) break;
      if (Math.hypot(p.x - player.x, p.z - player.z) > CLEAR + 0.25 && gone > Math.hypot(player.x - this.x, player.z - this.z)) { to = i; break; }
    }
    if (to < 0) return false;
    const x0 = this.x - HALF * CELL, z0 = this.z - HALF * CELL, end = this.way[to];
    const stand = Game.people.list.filter(function (p) {
      return p !== this && p.mind.mode !== "in" && p.mind.mode !== "go" && Math.hypot(p.x - this.x, p.z - this.z) < 8;
    }, this);
    const open = new Int8Array(ACROSS * ACROSS), far = new Float32Array(ACROSS * ACROSS).fill(Infinity), back = new Int16Array(ACROSS * ACROSS).fill(-1);
    const here = Math.hypot(player.x - this.x, player.z - this.z), self = this;
    const can = function (k) {
      if (!open[k]) {
        const px = x0 + (k % ACROSS) * CELL, pz = z0 + Math.floor(k / ACROSS) * CELL;
        open[k] = Math.hypot(px - player.x, pz - player.z) > Math.min(CLEAR, Math.max(0.7, here)) &&
          !stand.some(function (p) { return Math.hypot(p.x - px, p.z - pz) < 0.6; }) && free(px, pz, 0.28) ? 1 : -1;
      }
      return open[k] > 0;
    };
    const from = HALF * ACROSS + HALF, goal = Math.round((end.z - z0) / CELL) * ACROSS + Math.round((end.x - x0) / CELL);
    const heap = [[0, from]];
    open[from] = open[goal] = 1;
    far[from] = 0;
    while (heap.length) {
      let b = 0;
      for (let i = 1; i < heap.length; i++) if (heap[i][0] < heap[b][0]) b = i;
      const k = heap.splice(b, 1)[0][1], i = k % ACROSS, j = Math.floor(k / ACROSS);
      if (k === goal) break;
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
        if ((!di && !dj) || i + di < 0 || j + dj < 0 || i + di >= ACROSS || j + dj >= ACROSS) continue;
        const q = (j + dj) * ACROSS + i + di;
        if (far[q] <= far[k] + 1 || !can(q) || (di && dj && (!can(k + di) || !can(k + dj * ACROSS)))) continue;
        const f = far[k] + (di && dj ? 1.414 : 1);
        if (f >= far[q]) continue;
        far[q] = f; back[q] = k;
        heap.push([f + Math.hypot(i + di - goal % ACROSS, j + dj - Math.floor(goal / ACROSS)), q]);
      }
    }
    if (back[goal] < 0) return false;
    // The squares, then only the corners that matter.
    const path = [];
    for (let k = goal; k !== from; k = back[k]) path.unshift(k);
    const at = function (k) { return { x: x0 + (k % ACROSS) * CELL, z: z0 + Math.floor(k / ACROSS) * CELL }; };
    const straight = function (a, b) {
      const n = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.25);
      for (let i = 1; i < n; i++) {
        const px = Game.lerp(a.x, b.x, i / n), pz = Game.lerp(a.z, b.z, i / n);
        if (!can(Math.round((pz - z0) / CELL) * ACROSS + Math.round((px - x0) / CELL))) return false;
      }
      return true;
    };
    const way = [];
    let last = { x: self.x, z: self.z };
    for (let i = 0; i < path.length;) {
      let k = path.length - 1;
      while (k > i && !straight(last, at(path[k]))) k--;
      last = k === path.length - 1 ? { x: end.x, z: end.z } : at(path[k]);
      last.round = true;
      way.push(last);
      i = k + 1;
    }
    this.way.splice.apply(this.way, [0, to + 1].concat(way));
    return true;
  };
  // Nothing doing here: another lane, if there is one.
  V.otherWay = function (player) {
    const goal = this.goal && Object.assign({}, this.goal, { via: null }), to = goal && whither(goal);
    if (!to || Math.hypot(to.x - player.x, to.z - player.z) < 3) return false;
    let from = null, far = Infinity; // a point of the net on this side of him
    Game.ways.points.forEach(function (p) {
      const d = Math.hypot(p.x - this.x, p.z - this.z);
      if (d < far && d < 6 && (p.x - this.x) * (player.x - this.x) + (p.z - this.z) * (player.z - this.z) <= 0) { far = d; from = p; }
    }, this);
    return !!from && this.setOff(goal, from, { x: player.x, z: player.z, r: 2 });
  };

  // ---- Walking -----------------------------------------------------------------
  // Along this.way, round anyone in it. Returns the speed wanted.
  V.walk = function (dt, player) {
    this.plan -= dt;
    if (player && this.plan <= 0 && Math.hypot(player.x - this.x, player.z - this.z) < 4.5 && this.passes(player, 5) < CLEAR - 0.15) {
      this.plan = 0.35;
      if (!this.detour(player) && this.stuck > 0.8 && this.otherWay(player)) this.plan = 1;
    }
    let to = this.way[0];
    while (to) { // on to the next point once by this one
      const next = this.way[1], dx = to.x - this.x, dz = to.z - this.z, d = Math.hypot(dx, dz);
      if (d < (next ? to.round ? 0.35 : 0.7 : 0.22) || (next && d < 2.2 && dx * (next.x - to.x) + dz * (next.z - to.z) < 0)) { this.way.shift(); to = next; } else break;
    }
    if (!to) { this.arrive(); return 0; }
    let dx = to.x - this.x, dz = to.z - this.z;
    const far = Math.hypot(dx, dz) || 1, last = this.way.length === 1;
    dx /= far; dz /= far;
    let want = WALK, shove = 0, blocked = false, byPlayer = false;
    const self = this;
    const mind = function (x, z, r, him) {
      const ox = x - self.x, oz = z - self.z, d = Math.hypot(ox, oz);
      if (d > 2.4 || d < 1e-3) return;
      const ahead = ox * dx + oz * dz, across = ox * -dz + oz * dx; // + across: to the right of the way
      if (ahead < 0.05) return;
      const room = r + 0.35;
      if (Math.abs(across) > room + 0.15) return;
      // Pass on the side with more room, the right if it is all the same.
      const side = across > 0.12 ? -1 : 1;
      shove += side * (1 - Math.abs(across) / (room + 0.2)) * Game.clamp((2.4 - ahead) / 1.4, 0, 1) * 1.5;
      if (d < room + 0.12 && ahead > d * 0.6) { blocked = true; byPlayer = byPlayer || him; }
    };
    // Round a line from (ax, az) to (bx, bz), a cart's length.
    const cart = function (ax, az, bx, bz, w) {
      const l = Math.hypot(bx - ax, bz - az) || 1, ux = (bx - ax) / l, uz = (bz - az) / l;
      const t = Game.clamp((self.x - ax) * ux + (self.z - az) * uz, 0, l);
      const ox = ax + ux * t - self.x, oz = az + uz * t - self.z, d = Math.hypot(ox, oz);
      const berth = 1.45;
      if (d > 3.2) return;
      // Which side of it they are on already; dead ahead, the right.
      const off = (self.x - ax) * uz - (self.z - az) * ux, side = off < -0.05 ? -1 : 1;
      const sx = uz * side, sz = -ux * side;               // away from it, sideways
      const into = dx * ox / (d || 1) + dz * oz / (d || 1); // heading for it?
      const inLine = d < berth + 0.25 || into > 0.35;
      if (!inLine) return;
      const push = Game.clamp((3.2 - d) / (3.2 - berth), 0, 1.6);
      const aside = sx * -dz + sz * dx, end = t < l / 2 ? -1 : 1;
      // Square on to its side: round the nearer end.
      shove += (Math.abs(aside) > 0.35 ? aside : (ux * -dz + uz * dx) * end) * push * 1.4;
      if (d < berth && into > 0.2 && Math.abs(shove) < 0.2) blocked = true;
      if (w.driven && Math.abs(w.speed) > 0.3 && d < 2) hurry = true;
    };
    let hurry = false;
    if (this.ghost <= 0) {
      for (const p of Game.people.list) if (p !== this && p.mind.mode !== "in") mind(p.x, p.z, 0.3, false);
    }
    if (player) mind(player.x, player.z, 0.4, true);
    // A horse and cart, standing or coming: as a row of posts down its
    // middle, given a wide berth, and more of it the faster it comes.
    if (Game.wagons) for (const w of Game.wagons.list) {
      if (Math.hypot(w.x - this.x, w.z - this.z) > 14) continue;
      const f = w.horseAt, bx = w.x, bz = w.z;
      const run = w.driven ? Math.max(0, w.speed) * 1.2 : 0, hx = Math.sin(w.pull) * run, hz = Math.cos(w.pull) * run;
      cart(bx - Math.sin(w.heading) * 0.8, bz - Math.cos(w.heading) * 0.8, f[0] + Math.sin(w.pull) * 0.9 + hx, f[1] + Math.cos(w.pull) * 0.9 + hz, w);
    }
    let wx = dx - dz * shove, wz = dz + dx * shove;
    if (shove) {
      const l = Math.hypot(wx, wz); wx /= l; wz /= l;
      // Never into a wall for the sake of manners.
      if (!free(this.x + wx * 0.6, this.z + wz * 0.6, 0.25)) { wx = dx; wz = dz; }
    }
    const turn = wrapAngle(Math.atan2(wx, wz) - this.heading);
    this.heading = wrapAngle(this.heading + Game.clamp(turn, -TURN * dt, TURN * dt));
    want *= Game.clamp(1.35 - Math.abs(turn) * 0.9, 0, 1);
    if (last) want *= Game.clamp(far / 0.9, 0.35, 1);
    if (hurry) want = Math.max(want, HURRY);
    if (blocked) want *= byPlayer ? 0 : 0.25;
    // Held up: by others, squeeze through; by the player, think of something else.
    this.stuck = blocked ? this.stuck + dt : Math.max(0, this.stuck - dt * 2);
    if (this.stuck > (byPlayer ? 5 : 1.6)) {
      this.stuck = 0;
      if (byPlayer && !this.late()) this.choose(); else this.ghost = 2.5;
    }
    return want;
  };

  // Out of the way of a cart that somebody drives, whatever they were
  // doing: straight off to the side of where it is going. True while at it.
  V.makeWay = function (dt) {
    const w = Game.wagons && Game.wagons.list.find(function (o) { return o.driven; });
    if (!w || Math.hypot(w.x - this.x, w.z - this.z) > 16) return false;
    const h = w.horseAt, lead = 2.2 + Math.max(0, w.speed) * 1.1, self = this;
    // Two stretches: the cart to its horse, and the horse to where it will be.
    const side = function (ax, az, heading, from, to) {
      const ux = Math.sin(heading), uz = Math.cos(heading), rx = self.x - ax, rz = self.z - az;
      const along = rx * ux + rz * uz, off = rx * uz - rz * ux;
      return along < from || along > to || Math.abs(off) > 1.3 ? null : { x: uz, z: -ux, off: off };
    };
    const s = side(h[0], h[1], w.pull, -1, lead) || side(w.x, w.z, w.heading, -1, 3);
    if (!s) return false;
    let k = s.off < 0 ? -1 : 1;
    const clear = function (k) { return free(self.x + s.x * k * 0.35, self.z + s.z * k * 0.35, 0.2) || Math.abs(s.off + k * 0.35) > Math.abs(s.off) && Math.abs(s.off) > 0.9; };
    if (!clear(k) && Math.abs(s.off) < 0.8 && clear(-k)) k = -k; // a wall on the near side
    const m = this.mind;
    if (m.mode === "talk") this.leaveTalk();
    else if (m.mode === "look") { this.mind = m.then; this.ignore = rnd(IGNORE); }
    this.state.look = 0;
    const turn = wrapAngle(Math.atan2(s.x * k, s.z * k) - this.heading);
    this.heading = wrapAngle(this.heading + Game.clamp(turn, -7 * dt, 7 * dt));
    if (!free(this.x + s.x * k * 0.2, this.z + s.z * k * 0.2, 0.12) && !this.touchesCart(w)) return true; // no further to go
    this.x += s.x * k * HURRY * dt;
    this.z += s.z * k * HURRY * dt;
    this.state.speed = A.approach(this.state.speed * this.size, HURRY, 6, dt) / this.size;
    return true;
  };
  V.touchesCart = function (w) {
    const self = this;
    return w.colliders().some(function (c) {
      const cos = Math.cos(c.rotY), sin = Math.sin(c.rotY), dx = self.x - c.x, dz = self.z - c.z;
      return Math.abs(dx * cos - dz * sin) < c.hw + 0.35 && Math.abs(dx * sin + dz * cos) < c.hd + 0.35;
    });
  };

  // Where they look, going or standing: straight ahead. (A guard's eyes
  // are everywhere: js/guards.js.)
  V.glance = function () { return 0; };

  V.update = function (dt, player, near) {
    const s = this.state, h = Game.time.hour;
    if (this.hour === null || Math.abs(wrapAngle((h - this.hour) / 24 * Math.PI * 2)) > 0.12) { this.hour = h; this.settle(); }
    this.hour = h;
    this.ignore -= dt; this.quiet -= dt; this.ghost -= dt;
    s.turning = 0;
    s.working = false;
    let want = 0;
    const m = this.mind;

    if (m.mode === "in") {
      m.left -= dt;
      const late = this.late(), clear = !player || Math.hypot(player.x - this.x, player.z - this.z) > 1.3;
      if (late ? this.inside !== this.door && clear : m.left <= 0 && clear) {
        const from = this.inside;
        if (late) this.setOff({ door: this.door }); else this.choose();
        if (this.mind.mode === "go") {
          this.way.unshift({ x: from.x + Math.sin(from.face) * 0.9, z: from.z + Math.cos(from.face) * 0.9 });
          this.inside = null;
          this.met = null;
          Game.sound.play("door", 0.28, this, 24);
          this.place(true);
        } else { this.mind = { mode: "in", left: 10 }; }
      }
      return;
    }
    if (this.late() && !(this.goal && this.goal.door === this.door && !this.goal.via) && m.mode !== "look") {
      this.leaveTalk();
      this.setOff({ door: this.door });
    }
    if (near && !this.behind && this.makeWay(dt)) { this.speak(dt); this.stride(dt); this.place(); return; }
    if (near) this.notice(player);
    this.meet();

    const now = this.mind;
    if (now.mode === "go") {
      s.look = this.glance(dt, player, near);
      want = this.walk(dt, player);
      if (this.mind.mode === "in") return;
    } else if (now.mode === "guard") { // (js/guards.js)
      this.stay(now, dt, player, near);
    } else if (now.mode === "stand") {
      s.look = this.glance(dt, player, near);
      now.left -= dt;
      if (now.face != null) this.turnTo(now.face, dt);
      if (now.at && s.speed < 0.1) this.deal();
      if (now.left <= 0 && this.mind === now) this.choose();
    } else if (now.mode === "sell") {
      // An eye on whoever is at the counter, else on the square: now this
      // way, now that.
      now.left -= dt;
      if (now.left <= 0) { now.left = rnd([2, 7]); now.glance = Math.random() < 0.5 ? 0 : (Math.random() - 0.5) * 1.5; }
      const rel = player ? this.bearing(player) : 0;
      s.look = near && player && Math.abs(rel) < 1 && Math.hypot(player.x - this.x, player.z - this.z) < COUNTER ? rel : now.glance;
      this.turnTo(this.stall.face, dt);
    } else if (now.mode === "work") {
      s.look = 0;
      now.left -= dt;
      s.working = this.turnTo(now.face, dt) < 0.12 && now.left > 0;
      if (now.left <= 0) { // the furrow's next spot, or a breather first
        this.field.next = (this.field.next + 1) % this.field.spots.length;
        if (Math.random() < REST_CHANCE) this.mind = { mode: "stand", left: rnd(REST_FOR), face: null };
        else this.choose();
      }
    } else if (now.mode === "look") {
      const d = Math.hypot(player.x - this.x, player.z - this.z), rel = this.bearing(player);
      now.left -= dt;
      now.away = d > (now.far || NOTICE + 1.7) || Math.abs(rel) > 2.2 ? now.away + dt : 0;
      s.look = rel;
      if (s.speed < 0.15 && (now.turn || Math.abs(rel) > 0.8)) now.turn = this.turnTo(this.heading + rel, dt, STARTLED) > 0.15; // round to face him if the neck won't do
      if (now.left <= 0 || now.away > 0.7) {
        this.mind = now.then;
        this.ignore = rnd(IGNORE);
        s.look = 0;
      }
    } else if (now.mode === "talk") {
      const pair = now.pair, other = pair.a === this ? pair.b : pair.a;
      if (pair.a === this) keepTalk(pair, dt);
      if (this.mind === now) {
        const d = Math.hypot(other.x - this.x, other.z - this.z), rel = this.bearing(other);
        s.look = Game.clamp(rel, -0.9, 0.9);
        s.listen = other.speech ? 1 : 0;
        if (!this.post || Math.abs(rel) > 1.1) this.turnTo(this.heading + rel, dt); // (a guard only half turns from his post)
        if (!pair.counter && d > APART && Math.abs(rel) < 0.5) want = Math.min(0.7, (d - APART) * 1.5 + 0.15);
        if (d > MEET * 2) this.leaveTalk();
      }
    }
    this.speak(dt);

    const k = this.size;
    s.speed = A.approach(s.speed * k, want, want > s.speed * k ? 1.8 : now.mode === "look" ? 8 : 3, dt) / k;
    if (want < 0.02 && s.speed * k < 0.05) s.speed = 0;
    this.x += Math.sin(this.heading) * s.speed * k * dt;
    this.z += Math.cos(this.heading) * s.speed * k * dt;
    if (near) this.stride(dt);
    this.place();
  };

  V.collider = function () { return this.mind.mode === "in" ? null : { type: "circle", x: this.x, z: this.z, r: 0.3 }; };

  Villager.help = { rnd: rnd, pick: pick, wrapAngle: wrapAngle, startTalk: startTalk, behindWall: behindWall };
  Game.people.Villager = Villager;
})();
