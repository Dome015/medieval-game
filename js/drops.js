// ------------------------------------------------------------------
// What the player has dropped: a little tied bag on the ground for each
// stack. Look at one close by and press E to take it (js/player.js).
//
//   Game.drops.drop({ item, count })   tossed down in front of you
//   Game.drops.target                  the bag being looked at, or null
//   Game.drops.take()                  into the pack, as much as fits
//   Game.drops.place(x, z, { item, count })   lying there already
// ------------------------------------------------------------------
(function () {
  "use strict";

  const REACH = 2.9;      // metres from the eye
  const SEEN = 60;        // metres; further off they are not drawn
  const TOSS = 0.38;      // seconds to land
  const list = [];        // { item, count, x, y, z, group, from, t }
  let scene = null, shape = null, target = null;

  function model() {
    if (!shape) {
      shape = new THREE.Group();
      Game.withSeed(77, function () {
        const b = new Game.Builder();
        Game.models.bag.build(b);
        b.finish(shape);
      });
    }
    return shape.clone(); // (the shapes themselves are shared)
  }

  // Where a thing comes to rest at x, z: on the ground, on top of a low
  // thing, or afloat.
  function restAt(x, z, under) {
    let y = Game.world.standAt(x, z);
    const w = Game.world.waterAt(x, z);
    if (w) y = Math.max(y, w.y - 0.1);
    for (const c of Game.world.collidersNear(x, z)) {
      if (c.top > y && !c.bare && c.top <= under && Game.world.solidAt(x, z, c.top - 0.01) === c) y = c.top;
    }
    return y;
  }

  function place(x, z, stack, from) {
    const y = restAt(x, z, from ? from.y : Infinity);
    const bag = { item: stack.item, count: stack.count, x: x, y: y, z: z, group: model(), from: from || null, t: from ? 0 : TOSS };
    bag.group.position.set(x, y, z);
    bag.group.rotation.y = Math.random() * Math.PI * 2;
    if (from) bag.group.position.copy(from);
    scene.add(bag.group);
    list.push(bag);
    return bag;
  }

  function drop(stack) {
    if (!stack || !stack.count) return;
    const eye = Game.camera.position, look = Game.camera.getWorldDirection(new THREE.Vector3());
    const a = Math.atan2(look.x, look.z) + (Math.random() - 0.5) * 0.7, far = 1.15 + Math.random() * 0.35;
    // As far as there is room: not into a wall, or over it.
    let d = 0;
    const at = function (k) { return [eye.x + Math.sin(a) * k, eye.z + Math.cos(a) * k]; };
    while (d < far) {
      const p = at(d + 0.25), c = Game.world.solidAt(p[0], p[1], eye.y - 0.5);
      if (c) break;
      d += 0.05;
    }
    const p = at(d);
    place(p[0], p[1], stack, new THREE.Vector3(eye.x + Math.sin(a) * Math.min(d, 0.3), eye.y - 0.55, eye.z + Math.cos(a) * Math.min(d, 0.3)));
  }

  // The bag nearest to the middle of the view, if one is close to it
  // and nothing stands between.
  const look = new THREE.Vector3();
  function aimedAt(camera) {
    if (!list.length || Game.player.riding) return null;
    camera.getWorldDirection(look);
    let best = null, least = 0.3;
    const eye = camera.position;
    for (const bag of list) {
      const dx = bag.x - eye.x, dy = bag.y + 0.12 - eye.y, dz = bag.z - eye.z, d = Math.hypot(dx, dy, dz);
      if (d > REACH || bag.t < TOSS) continue;
      const along = dx * look.x + dy * look.y + dz * look.z, off = Math.sqrt(Math.max(0, d * d - along * along));
      if (along < 0 || off >= least) continue;
      let hidden = false;
      for (let k = 0.2; k < 0.9 && !hidden; k += 0.1) hidden = !!Game.world.solidAt(eye.x + dx * k, eye.z + dz * k, eye.y + dy * k);
      if (!hidden) { least = off; best = bag; }
    }
    return best;
  }

  function remove(bag) {
    scene.remove(bag.group);
    list.splice(list.indexOf(bag), 1);
    if (target === bag) target = null;
  }

  function take() {
    const bag = target;
    if (!bag) return;
    const left = Game.inventory.add(bag.item, bag.count), got = bag.count - left;
    if (got) {
      Game.sound.play("rustle", 0.4);
      Game.toast(left ? "Took " + got + ", no room for the rest" : "Took " + Game.itemsNamed(bag.item, got));
    } else Game.toast("Your inventory is full");
    bag.count = left;
    if (!left) remove(bag);
  }

  Game.drops = {
    list: list,
    get target() { return target; },
    build: function (into) { scene = into; },
    sample: model, // (drawn once before play, js/main.js)
    drop: drop, place: place, take: take,
    update: function (dt, camera) {
      for (const bag of list) {
        if (bag.t < TOSS) {
          bag.t = Math.min(TOSS, bag.t + dt);
          const u = bag.t / TOSS, f = bag.from;
          bag.group.position.set(Game.lerp(f.x, bag.x, u), Game.lerp(f.y, bag.y, u * u) + 0.12 * u * (1 - u) * 4, Game.lerp(f.z, bag.z, u));
          bag.group.rotation.x = (1 - u) * 1.2;
          if (u === 1) Game.sound.play("rustle", 0.35, bag, 15);
        }
        bag.group.visible = Math.hypot(bag.x - camera.position.x, bag.z - camera.position.z) < SEEN;
      }
      target = aimedAt(camera);
    },
  };
})();
