// ------------------------------------------------------------------
// What the player holds: forearm, hand and item, at the bottom of the
// screen, the right hand on the right and the left on the left. Every
// held item uses this same arm; the left one is it mirrored.
//
// What is held comes from the inventory (js/inventory.js): the quick
// slot selected, and the left hand's slot. For an item to be held, its
// definition (js/items.js) has:
//
//     build(b)   draws it. Origin = the middle of the fist, where the
//                fingers close around it; y up, -z away from you.
//     grip       "along": it is a handle, gripped. Then +y runs along
//                the handle out past the thumb, -z over the knuckles.
//     hold       { x, y, z, roll, rx, ry, rz, wrist }: where it differs from
//                HOLD or GRIPPED below
//     animate(t) optional; t = world seconds. Change textures here.
//     light      { x, y, z, color, radius, strength } in the same space
//     primary    true: the right hand only
//     putAway    true: lowered out of sight after a while without a blow
//                or a change; up again at once for either
//     weapon     { reach: metres, hit: seconds into the swing it lands,
//                sound: how high the swish }
//     swing      which of SWINGS below (the left button; right hand only)
//
// On a wagon the hands hold the reins instead: two of the same arms,
// low at the bottom of the view, moved by the driving (js/wagon.js,
// reins()); the reins run from them out to the horse's bit.
//
// Close to the eye, so items need finer textures than the world:
// about 100 pixels per metre instead of 32.
// ------------------------------------------------------------------
(function () {
  "use strict";

  const V = function (x, y, z) { return new THREE.Vector3(x, y, z); };
  const ARM = { y: 0.5, x: 0.4, z: 0.3 }; // up from the bottom right, palm down
  // Where things are held: they pass through the fist level, coming out
  // of the dark hole between thumb and fingers painted on "fistThumb".
  const GRIP = V(-0.052, -0.01, -0.029)
    .applyEuler(new THREE.Euler(ARM.x, ARM.y, ARM.z, "YXZ"))
    .add(V(Math.cos(ARM.y), 0, -Math.sin(ARM.y)).multiplyScalar(0.052));

  const FOREARM = V(0, 0, 1).applyEuler(new THREE.Euler(ARM.x, ARM.y, ARM.z, "YXZ"));

  Game.heldArm = ARM;
  Game.drawFist = fist;
  Game.items = {};
  Game.defineItem = function (name, def) { Game.items[name] = def; };

  // The fist, PS1 style: few faces, a shape you know at a glance. Seen
  // from the side it is a six-sided profile (flat back of the hand, a
  // slope down over the knuckles, the curled fingers, rounded under),
  // pushed out across the hand, which is wider at the knuckles than at
  // the wrist. 20 triangles. Each face takes its picture from the box
  // it fits in ("fistTop" and friends), so the painting lines up.
  // A right hand; `mirror` -1 makes it a left one; `empty`: nothing in
  // it, so no hole for a handle. Also Game.drawFist, for people
  // (js/models/farmer.js): the fingers' fronts towards -z, the wrist
  // towards +z, the back of the hand up.
  // `people`: in the villagers' skin ("handTop" and friends).
  function fist(b, mirror, empty, people) {
    const m = mirror || 1;
    const W = 0.1, H = 0.058, D = 0.102, y0 = -0.032, y1 = y0 + H, z0 = -D / 2, z1 = D / 2;
    // Side profile (y, z), wrist end first, round the bottom to the top.
    const profile = [
      [y0, z1], [y0, z0 + 0.026],          // palm and curled fingers underneath
      [y0 + 0.017, z0], [y1 - 0.02, z0],   // the fronts of the fingers
      [y1, z0 + 0.03], [y1, z1],           // over the knuckles, back of the hand
    ];
    const half = function (z) { return 0.05 - (z - z0) / D * 0.011; }; // knuckles to wrist
    // Box faces as box() lays them out, for where each picture goes.
    const x0 = -W / 2, x1 = W / 2;
    const frame = {
      front: [V(x0, y0, z1), V(x1, y0, z1), V(x1, y1, z1), V(x0, y1, z1)],
      back: [V(x1, y0, z0), V(x0, y0, z0), V(x0, y1, z0), V(x1, y1, z0)],
      right: [V(x1, y0, z1), V(x1, y0, z0), V(x1, y1, z0), V(x1, y1, z1)],
      left: [V(x0, y0, z0), V(x0, y0, z1), V(x0, y1, z1), V(x0, y1, z0)],
      top: [V(x0, y1, z1), V(x1, y1, z1), V(x1, y1, z0), V(x0, y1, z0)],
      bottom: [V(x0, y0, z0), V(x1, y0, z0), V(x1, y0, z1), V(x0, y0, z1)],
    };
    if (m < 0) Object.keys(frame).forEach(function (k) { frame[k].forEach(function (p) { p.x = -p.x; }); });
    const tex = { top: "fistTop", bottom: "fistUnder", front: "fistFront", back: "fistFront", left: empty ? "fistThumbShut" : "fistThumb", right: "fistOuter" };
    const uvOn = function (name, p) {
      const q = frame[name], e1 = q[1].clone().sub(q[0]), e2 = q[3].clone().sub(q[0]), d = p.clone().sub(q[0]);
      return [Game.clamp(d.dot(e1) / e1.lengthSq(), 0, 1), Game.clamp(d.dot(e2) / e2.lengthSq(), 0, 1)];
    };
    const centre = V(0, y0 + H / 2, 0);
    function face(name, pts) { // wound to face away from the middle
      const n = pts[1].clone().sub(pts[0]).cross(pts[2].clone().sub(pts[0]));
      const mid = pts.reduce(function (a, p) { return a.add(p); }, V(0, 0, 0)).multiplyScalar(1 / pts.length);
      if (n.dot(mid.sub(centre)) < 0) pts = pts.slice().reverse();
      b.quad(people ? tex[name].replace("fist", "hand") : tex[name], pts[0], pts[1], pts[2], pts[3], { uv: pts.map(function (p) { return uvOn(name, p); }) });
    }
    const at = function (side, i) { const p = profile[i]; return V(m * side * half(p[1]), p[0], p[1]); };
    const faces = ["bottom", "bottom", "back", "top", "top", "front"]; // the profile's edges
    profile.forEach(function (_, i) {
      const k = (i + 1) % profile.length;
      face(faces[i], [at(-1, i), at(1, i), at(1, k), at(-1, k)]);
    });
    [[-1, "left"], [1, "right"]].forEach(function (s) { // the two sides, in two quads each
      face(s[1], [at(s[0], 0), at(s[0], 1), at(s[0], 2), at(s[0], 3)]);
      face(s[1], [at(s[0], 3), at(s[0], 4), at(s[0], 5), at(s[0], 0)]);
    });
  }

  // Forearm, wrist and fist, along +z from the fist (at the origin)
  // back towards the elbow. The arm only ever gets thinner towards the
  // hand: the sleeve tapers to its cuff, and the bare wrist out of it
  // goes on narrowing until it meets the fist (fist() above), its
  // fingers, knuckles and thumb painted on ("fistTop"
  // and friends in textures.js).
  function drawArm(b, noFist) {
    b.at(0, 0, 0, ARM, function () {
      if (!noFist) fist(b);
      b.loft("wristTop", [ // from inside the cuff, narrowing all the way to the hand
        { at: [0, -0.004, 0.19], w: 0.046, h: 0.037 },
        { at: [0, -0.004, 0.115], w: 0.043, h: 0.034 },
        { at: [0, -0.003, 0.07], w: 0.041, h: 0.031 },
        { at: [0, -0.002, 0.03], w: 0.04, h: 0.029 },  // into the fist
      ], 8, { fit: true, turn: 0.5 });
      b.loft("sleeveTop", [ // elbow to cuff: a working man's forearm in a coarse sleeve
        { at: [0, -0.004, 1.12], w: 0.078, h: 0.07 },
        { at: [0, -0.003, 0.72], w: 0.075, h: 0.066 },
        { at: [0, -0.003, 0.36], w: 0.066, h: 0.058 },
        { at: [0, -0.003, 0.17], w: 0.058, h: 0.051 },
        { at: [0, -0.003, 0.128], w: 0.056, h: 0.049 }, // the cuff
      ], 8, { fit: true, turn: 0.5, end: "sleeveSide" });
    });
  }

  // An arm on its own: the fist at the origin, as in buildItem.
  function buildArm(seedName) {
    const group = new THREE.Group();
    Game.withSeed(Game.hashSeed(seedName), function () {
      const b = new Game.Builder();
      b.grime = null;
      drawArm(b);
      b.finish(group);
    });
    group.traverse(function (m) { m.frustumCulled = false; });
    return group;
  }

  // Arm plus item, as a group the game (or the model lab) can place. The
  // fist and what is in it are a group of their own, to turn at the wrist
  // (bend(), below).
  Game.buildItem = function (name) {
    const def = Game.items[name], group = new THREE.Group(), hand = new THREE.Group(), item = new THREE.Group();
    Game.withSeed(Game.hashSeed("item:" + name), function () {
      let b = new Game.Builder();
      b.grime = null;
      drawArm(b, true);
      b.finish(group);
      b = new Game.Builder();
      b.grime = null;
      b.at(0, 0, 0, ARM, function () { fist(b); });
      b.finish(hand);
      b = new Game.Builder();
      b.grime = null;
      def.build(b);
      b.finish(item);
    });
    item.position.copy(GRIP);
    if (def.grip === "along") {
      const turn = new THREE.Euler(ARM.x, ARM.y, ARM.z, "YXZ");
      item.quaternion.setFromEuler(turn).multiply(new THREE.Quaternion().setFromAxisAngle(V(0, 0, 1), Math.PI / 2));
      item.position.set(0, -0.004, -0.026).applyEuler(turn);
    }
    hand.add(item);
    group.add(hand);
    group.userData.hand = hand;
    group.userData.item = item;
    group.traverse(function (m) { m.frustumCulled = false; });
    return group;
  };

  // ---- Holding it -------------------------------------------------

  const scene = new THREE.Scene();
  let dark = false;          // lantern time, for the hook on the wagon
  const flame = new THREE.Vector3(), lamp = { pos: new THREE.Vector3() };
  let lit = null;            // the hand whose lantern lights the view

  // How a thing is held: moved in the view (x right, y up, z towards
  // you), rolled about the forearm, then turned (x: + tips it back), and
  // the hand bent at the wrist (- tips a handle forward).
  const HOLD = { x: 0, y: -0.06, z: 0, roll: 0, rx: 0, ry: -0.35, rz: 0, wrist: 0 };
  const GRIPPED = { x: -0.02, y: -0.2, z: 0.02, roll: -1.25, rx: 0.3, ry: -0.3, rz: 0, wrist: -0.6 }; // the elbow out of sight below
  const kept = {}; // HOLD or GRIPPED with the item's own `hold` over it
  // Swings, as moments: [seconds, x, y, z, rx, ry, rz, wrist] added to
  // that. The forearm keeps coming from below right, as an arm does: it
  // is mostly the wrist that turns.
  const SWINGS = {
    blow: [ // up over the shoulder, and down across
      [0, 0, 0, 0, 0, 0, 0, 0], [0.2, -0.03, 0.2, 0.02, 0.1, 0, -0.12, 0.42], [0.24, -0.03, 0.21, 0.02, 0.1, 0, -0.13, 0.45],
      [0.32, -0.16, 0.1, -0.12, -0.2, 0, 0.35, -0.35], [0.42, -0.26, -0.04, -0.1, -0.3, 0, 0.7, -0.6], [0.72, 0, 0, 0, 0, 0, 0, 0],
    ],
    stab: [ // drawn back, and straight in
      [0, 0, 0, 0, 0, 0, 0, 0], [0.1, 0.05, -0.02, 0.1, 0.05, 0, 0, -0.3], [0.19, -0.13, 0.08, -0.16, -0.1, -0.2, 0, -0.75],
      [0.26, -0.135, 0.075, -0.15, -0.1, -0.2, 0, -0.75], [0.46, 0, 0, 0, 0, 0, 0, 0],
    ],
  };
  function swung(keys, t) {
    let i = 0;
    while (i + 2 < keys.length && t > keys[i + 1][0]) i++;
    const a = keys[i], b = keys[i + 1], u = Game.smoothstep(a[0], b[0], t);
    return a.map(function (v, k) { return Game.lerp(v, b[k], u); });
  }

  // `up`: 0 below the screen .. 1 in place. `swing`: seconds into one,
  // or null; `again`: clicked for another already.
  function Hand(side) {
    this.side = side; // 1 right, -1 left
    this.name = null; this.group = null; this.built = {};
    this.up = 0;
    this.wanted = null; this.queued = false;
    this.idle = 0; // seconds since it was taken out or used
    this.swing = null; this.again = false; this.landed = false;
    this.still = [0, 0, 0, 0, 0, 0, 0, 0];
    this.posed = { up: 0, swing: this.still };
  }
  const right = new Hand(1), left = new Hand(-1), hands = [right, left];
  let slot = -1; // the quick slot last in hand
  const nowhere = { right: null, left: null };
  // How the arms move in the view (the bob of your steps, raising and
  // lowering, the hands on the reins), as last posed: they stay fixed to
  // the view, but move in it only with each animation frame.
  const posed = { bob: { x: 0, y: 0 }, reinsUp: 0, sides: [] };

  const RAISE = 0.24, SNATCH = 0.08, LOWER = 0.7; // seconds: up or down for a change; up into a blow; put away
  // Where the fists are: this far off, and this far in from the sides of
  // the view, whatever the shape of the window. Measured from the sides,
  // not from the middle: a wide window leaves more to see, not more arm.
  const REACH = 0.72, IN = 0.25;

  Hand.prototype.show = function (name) {
    if (this.group) this.group.visible = false;
    this.name = name;
    this.group = name ? this.ready(name) : null;
    this.swing = null; this.again = false;
    this.idle = 0;
    if (this.queued) { this.queued = false; this.strike(); }
  };
  Hand.prototype.ready = function (name) {
    if (!this.built[name]) {
      const g = this.built[name] = Game.buildItem(name);
      g.scale.x = this.side;
      g.visible = false;
      scene.add(g);
    }
    return this.built[name];
  };

  const ARMWISE = new THREE.Quaternion().setFromEuler(new THREE.Euler(ARM.x, ARM.y, ARM.z, "YXZ")), BACK = ARMWISE.clone().invert(), UP = V(0, 1, 0);
  function bend(hand, a) { hand.quaternion.setFromAxisAngle(UP, a).premultiply(ARMWISE).multiply(BACK); }
  const turn = new THREE.Quaternion(), more = new THREE.Quaternion(), angles = new THREE.Euler();
  Hand.prototype.update = function (dt, camera, wanted) {
    this.wanted = wanted;
    if (wanted !== this.name && this.up === 0) this.show(wanted);
    const def = this.name && Game.items[this.name], same = wanted === this.name;
    if (this.swing !== null) this.idle = 0;
    else if (Game.player.started) this.idle += dt;
    const target = same && this.name && !this.away() ? 1 : 0;
    this.up = Game.clamp(this.up + Math.sign(target - this.up) * dt / (this.swing !== null ? SNATCH : same && !target ? LOWER : RAISE), 0, 1);
    if (Math.abs(target - this.up) < 0.02) this.up = target;
    if (this.swing !== null) {
      const keys = SWINGS[def.swing];
      this.swing += dt;
      if (!this.landed && this.swing >= def.weapon.hit) { this.landed = true; strike(def.weapon, camera); }
      if (this.swing >= keys[keys.length - 1][0]) {
        this.swing = null;
        if (this.again) this.strike();
      }
    }
    const visible = !!this.group && this.up > 0 && Game.player.started;
    if (this.group) this.group.visible = visible;
    if (Game.time.tick) {
      this.posed.up = this.up;
      this.posed.swing = this.swing === null ? this.still : swung(SWINGS[def.swing], this.swing);
    }
    if (!visible) return false;

    // At the sides, out of the way of what you are looking at. The arm
    // wobbles with your steps, like the view; the item is fixed in the
    // hand, so this works for anything held.
    const s = this.side, hold = kept[this.name] || (kept[this.name] = Object.assign({}, def.grip === "along" ? GRIPPED : HOLD, def.hold)), w = this.posed.swing;
    const bob = posed.bob, sway = Game.CONFIG.armBobAmount, depth = REACH;
    const half = Math.tan(camera.fov * Math.PI / 360) * depth;
    const wide = half * camera.aspect, x = Math.max(wide - IN, wide * 0.55);
    const hidden = (1 - this.posed.up) * (1 - this.posed.up);
    this.group.position.set(
      s * (x + hold.x + w[1] + hidden * 0.08) + bob.x * sway,
      -half * 0.1 + hold.y + w[2] + bob.y * sway - hidden * 0.75,
      -depth + hold.z + w[3]).applyQuaternion(camera.quaternion).add(camera.position);
    angles.set(hold.rx + w[4], s * (hold.ry + w[5]), s * (hold.rz + w[6]), "YXZ");
    turn.setFromEuler(angles);
    if (hold.roll) turn.multiply(more.setFromAxisAngle(along.set(FOREARM.x * s, FOREARM.y, FOREARM.z), hold.roll * s));
    this.group.quaternion.copy(camera.quaternion).multiply(turn);
    bend(this.group.userData.hand, hold.wrist + w[7]);

    if (def.animate) def.animate(Game.time.frame);
    if (def.light) {
      this.group.updateMatrixWorld(true);
      flame.set(def.light.x, def.light.y, def.light.z);
      this.group.userData.item.localToWorld(flame);
      // Towards the eye and above the fist, so the sides you see are lit.
      flame.add(V(-0.08 * s, 0.26, 0.2).applyQuaternion(camera.quaternion));
      // For the world, the light sits close to the body: held at arm's
      // length it would end up inside the wall you are facing.
      lamp.pos.set(0.2 * s, -0.25, -0.15).applyQuaternion(camera.quaternion).add(camera.position);
      lamp.color = def.light.color;
      lamp.radius = def.light.radius;
      // (by day there is little to see of it)
      lamp.strength = def.light.strength * this.up * Game.lerp(0.25, 1, Game.world.night);
      Game.world.carried = lamp;
      lit = this;
    }
    return true;
  };

  // Not used for a while, and one of the things that are then put away.
  Hand.prototype.away = function () {
    return !!this.name && !!Game.items[this.name].putAway && this.idle > Game.CONFIG.putAwayAfter;
  };

  // A blow with what is in the hand, if it is a weapon. It starts at
  // once, even from out of sight: the hand comes up into it. Clicked
  // while one is under way, another follows it; while changing to
  // another weapon, that one strikes as it comes up.
  Hand.prototype.strike = function () {
    const next = this.wanted && Game.items[this.wanted];
    if (!next || !next.weapon) return;
    if (this.wanted !== this.name) { this.queued = true; return; }
    const def = next;
    if (this.swing !== null) { this.again = this.landed; return; }
    this.swing = 0;
    this.idle = 0;
    this.again = this.landed = false;
    if (Game.sound) Game.sound.play("swish", 0.3, null, 0, def.weapon.sound * (0.95 + Math.random() * 0.1));
  };

  // What a blow lands on, straight ahead within reach: the first person,
  // cart, wall or other thing, or the ground. Nothing comes of it yet
  // but the sound; Game.held.landed (who, what, where) is for what will.
  const look = V(0, 0, 0);
  function strike(weapon, camera) {
    camera.getWorldDirection(look);
    const from = camera.position, at = { x: 0, y: 0, z: 0 };
    const people = Game.people ? Game.people.list : [], carts = Game.wagons ? Game.wagons.colliders() : [];
    for (let d = 0.35; d <= weapon.reach; d += 0.1) {
      at.x = from.x + look.x * d; at.y = from.y + look.y * d; at.z = from.z + look.z * d;
      const who = people.find(function (p) { return p.rig.root.visible && Math.hypot(p.x - at.x, p.z - at.z) < 0.4 && at.y > p.y && at.y < p.y + 1.8 * p.size; });
      const cart = carts.find(function (c) {
        const cos = Math.cos(c.rotY), sin = Math.sin(c.rotY), dx = at.x - c.x, dz = at.z - c.z;
        return Math.abs(dx * cos - dz * sin) < c.hw && Math.abs(dx * sin + dz * cos) < c.hd && at.y < Game.world.standAt(at.x, at.z) + 1.7;
      });
      const thing = who || cart || Game.world.solidAt(at.x, at.z, at.y);
      const ground = !thing && at.y <= Game.world.standAt(at.x, at.z);
      if (!thing && !ground) continue;
      if (Game.sound) Game.sound.play(who ? "hoofSoft" : ground ? "thud" : "knock", who ? 0.5 : 0.45);
      if (Game.held.landed) Game.held.landed(who ? "person" : ground ? "ground" : "thing", who || thing, at);
      return;
    }
  }

  function wantedNow() { return Game.player.riding || !Game.inventory ? nowhere : Game.inventory.inHand; }
  function update(dt, camera) {
    const night = Game.world.night;
    if (night > 0.55) dark = true;
    else if (night < 0.45) dark = false;
    if (Game.time.tick) {
      posed.bob.x = Game.player.bob.x; posed.bob.y = Game.player.bob.y - Game.player.lift * 2.5;
    }
    // On a wagon both hands are on the reins.
    const hold = wantedNow();
    Game.world.carried = lit = null;
    // Picking the slot again counts as taking it out.
    if (Game.inventory && Game.inventory.selected !== slot) { slot = Game.inventory.selected; right.idle = 0; }
    const a = right.update(dt, camera, hold.right), b = left.update(dt, camera, hold.left);
    scene.visible = updateReins(dt, camera) || a || b;
  }

  // ---- Reins ------------------------------------------------------
  // Two fists, the reins from each out to the horse's bit through the
  // rings on its back and collar, and the loose ends hanging between the
  // hands. The fists are drawn over the world like any held item; the
  // reins belong to the world, so the horse and wagon can hide them.
  const REIN = [10, 3, 6];      // points per stretch: hand-pad, pad-collar, collar-bit
  let reins = null, reinsUp = 0;
  // A rein is a strip of leather through `points`, turned to face the
  // eye so it always shows its width (a GL line is one pixel, too thin
  // to see at this resolution). Lit and textured like the harness.
  const WIDTH = 0.025, REPEAT = 0.4; // metres across, metres per texture
  function line(points, parent) {
    const geometry = new THREE.BufferGeometry(), index = [];
    geometry.setAttribute("position", new THREE.BufferAttribute(new Float32Array(points * 6), 3));
    geometry.setAttribute("normal", new THREE.BufferAttribute(new Float32Array(points * 6), 3));
    geometry.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(points * 4), 2));
    geometry.setAttribute("color", new THREE.BufferAttribute(new Float32Array(points * 6).fill(1), 3));
    for (let i = 0; i + 1 < points; i++) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    geometry.setIndex(index);
    const l = new THREE.Mesh(geometry, Game.material("rein"));
    l.userData.path = new Float32Array(points * 3);
    l.frustumCulled = false;
    parent.add(l);
    return l;
  }
  const along = V(0, 0, 0), across = V(0, 0, 0), toEye = V(0, 0, 0), p0 = V(0, 0, 0), facing = V(0, 0, 0);
  // Widens the path of a strip into its two edges, facing the eye.
  function widen(l, eye) {
    const path = l.userData.path, n = path.length / 3, A = l.geometry.attributes;
    const out = A.position.array, normal = A.normal.array, uv = A.uv.array;
    let length = 0;
    for (let i = 0; i < n; i++) {
      const a = Math.max(0, i - 1), b = Math.min(n - 1, i + 1);
      along.set(path[b * 3] - path[a * 3], path[b * 3 + 1] - path[a * 3 + 1], path[b * 3 + 2] - path[a * 3 + 2]);
      p0.set(path[i * 3], path[i * 3 + 1], path[i * 3 + 2]);
      if (i) length += Math.hypot(p0.x - path[i * 3 - 3], p0.y - path[i * 3 - 2], p0.z - path[i * 3 - 1]);
      toEye.copy(eye).sub(p0);
      across.crossVectors(along, toEye).normalize().multiplyScalar(WIDTH / 2);
      // Lit as if lying mostly flat, a little towards the eye.
      facing.copy(toEye).normalize().multiplyScalar(0.4).add(V(0, 1, 0)).normalize();
      out[i * 6] = p0.x - across.x; out[i * 6 + 1] = p0.y - across.y; out[i * 6 + 2] = p0.z - across.z;
      out[i * 6 + 3] = p0.x + across.x; out[i * 6 + 4] = p0.y + across.y; out[i * 6 + 5] = p0.z + across.z;
      for (let e = 0; e < 2; e++) {
        normal[i * 6 + e * 3] = facing.x; normal[i * 6 + e * 3 + 1] = facing.y; normal[i * 6 + e * 3 + 2] = facing.z;
        uv[i * 4 + e * 2] = e; uv[i * 4 + e * 2 + 1] = length / REPEAT;
      }
    }
    A.position.needsUpdate = A.normal.needsUpdate = A.uv.needsUpdate = true;
  }

  function buildReins() {
    const n = REIN[0] + REIN[1] + REIN[2] + 1;
    reins = {
      arms: [buildArm("arm:left"), buildArm("arm:right")],
      // In the overlay with the fists, drawn over the world: a rein that
      // passes through the horse's head or the footboard still shows.
      lines: [line(n, scene), line(n, scene)],
      ends: line(12, scene), // the loose ends, between the hands
    };
    reins.arms[0].scale.x = -1; // the left arm: the right one mirrored
    reins.arms.forEach(function (a) { scene.add(a); });
  }
  const tmp = V(0, 0, 0), from = V(0, 0, 0);
  // Each fist rolled a little outwards about the forearm, so the thumb
  // side just shows, as when holding reins; the left arm is the right
  // one mirrored, so its roll is mirrored too.
  const ROLL = -0.38;
  const inward = [0.3, -0.3].map(function (a, k) {
    const axis = k === 0 ? V(-FOREARM.x, FOREARM.y, FOREARM.z) : FOREARM.clone();
    const roll = new THREE.Quaternion().setFromAxisAngle(axis, k === 0 ? -ROLL : ROLL);
    return new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), a).multiply(roll);
  });
  // Points from a to b on the line, sagging by `sag` at the middle.
  function sagging(out, at, a, b, count, sag, first) {
    for (let i = first ? 0 : 1; i <= count; i++) {
      const t = i / count;
      tmp.lerpVectors(a, b, t);
      tmp.y -= sag * 4 * t * (1 - t);
      out[at * 3] = tmp.x; out[at * 3 + 1] = tmp.y; out[at * 3 + 2] = tmp.z;
      at++;
    }
    return at;
  }
  function updateReins(dt, camera) {
    const wagon = Game.wagons && Game.wagons.driving;
    const want = wagon && Game.player.riding && Game.player.started ? 1 : 0;
    reinsUp = Game.clamp(reinsUp + Math.sign(want - reinsUp) * dt / 0.4, 0, 1);
    if (!reins) {
      if (!reinsUp) return false;
      buildReins();
    }
    const shown = reinsUp > 0 && !!wagon;
    reins.arms.forEach(function (a) { a.visible = shown; });
    reins.lines.forEach(function (l) { l.visible = shown; });
    reins.ends.visible = shown;
    if (!shown) return false;
    const sides = wagon.reins();
    if (Game.time.tick || posed.sides.length !== sides.length) {
      posed.reinsUp = reinsUp;
      posed.sides = sides.map(function (s) { return { lift: s.lift, back: s.back }; });
    }
    const low = (1 - posed.reinsUp) * (1 - posed.reinsUp) * 0.3;
    // Like the lantern: a fixed place in the view, low down, so the fists
    // and a little forearm show at the bottom of the screen.
    const depth = 0.72, half = Math.tan(camera.fov * Math.PI / 360) * depth;
    const apart = Math.min(half * camera.aspect * 0.34, 0.2), bob = posed.bob, sway = Game.CONFIG.armBobAmount;
    const back = [];
    sides.forEach(function (side, k) {
      const arm = reins.arms[k];
      const pose = posed.sides[k];
      arm.position.set(
        (k === 0 ? -apart : apart) + bob.x * sway,
        -half * 0.78 + pose.lift + bob.y * sway - low,
        -depth + pose.back).applyQuaternion(camera.quaternion).add(camera.position);
      // Forearms reaching forward from the elbows at the sides: the arm
      // as drawn for a lantern points out, so turn each one inwards.
      arm.quaternion.copy(camera.quaternion).multiply(inward[k]);
      arm.updateMatrixWorld(true);
      // Out of the front of the fist, to the bit.
      const mirror = k === 0 ? -1 : 1;
      from.set(GRIP.x * mirror, GRIP.y, GRIP.z - 0.05);
      arm.localToWorld(from);
      back.push(arm.localToWorld(V(GRIP.x * mirror, GRIP.y - 0.01, GRIP.z + 0.05)));
      const l = reins.lines[k], out = l.userData.path, r = side.rings;
      let at = sagging(out, 0, from, r[0], REIN[0], 0.03 + side.slack * 0.22, true);
      at = sagging(out, at, r[0], r[1], REIN[1], 0.01);
      sagging(out, at, r[1], r[2], REIN[2], 0.02 + side.slack * 0.06);
      widen(l, camera.position);
    });
    // The ends: out of the back of one fist, down, up into the other.
    sagging(reins.ends.userData.path, 0, back[0], back[1], 11, 0.2, true);
    widen(reins.ends, camera.position);
    return true;
  }

  Game.held = {
    scene: scene,
    update: update,
    get item() { return right.name; },
    get leftItem() { return left.name; },
    // How long a blow with it takes, in seconds.
    swingTime: function (name) { const k = SWINGS[Game.items[name].swing]; return k[k.length - 1][0]; },
    // Whether the right hand's weapon has been put away for now.
    get away() { return right.away(); },
    get swinging() { return right.swing !== null; },
    // Swing what is in the right hand (js/player.js, the left button).
    strike: function () {
      right.wanted = wantedNow().right; // (it may have changed since the last frame)
      right.strike();
    },
    landed: null,
    // Everything that can be held, made ready before play, so that
    // nothing hitches when it is first taken out.
    build: function () {
      Object.keys(Game.items).forEach(function (n) {
        if (Game.items[n].build) hands.forEach(function (h) { if (h === right || !Game.items[n].primary) h.ready(n); });
      });
    },
    // Whether the lantern hangs out on the wagon's hook: after dark, if
    // the player has one with them.
    get lanternOut() { return dark && !!Game.inventory && Game.inventory.count("lantern") > 0; },
    // Called between drawing the world and drawing the arm: the arm is
    // lit from where the flame really is.
    beforeRender: function () {
      if (lit) {
        // Whiter than the light it throws, or skin turns to rust.
        const c = Game.items[lit.name].light.color, k = lit.up * Game.lerp(0.4, 1, Game.world.night);
        Game.uniforms.uLightPos.value[0].set(flame.x, flame.y, flame.z, 3);
        Game.uniforms.uLightColor.value[0].set(c[0] * k, (c[1] + 0.12) * k, (c[2] + 0.16) * k);
      }
    },
  };
})();
