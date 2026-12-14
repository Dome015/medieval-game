// ------------------------------------------------------------------
// The world around the player. The map can be any size, so only the
// squares nearby exist: they are built as the player comes near and
// removed again behind him.
//
//   fine ground, grass   GROUND_RING squares each way
//   objects              one square further, because their stains
//                        reach over onto the neighbour's ground
//
// Beyond that there is the coarse far land (js/world/ground.js).
//
// For now a new row of squares is built in one go, which takes longer
// than a frame. The speed run (dev/) measures exactly that.
// ------------------------------------------------------------------
(function () {
  "use strict";

  const land = Game.land, SQUARE = land.SQUARE;
  const GROUND_RING = 2, OBJECT_RING = 3;

  let scene = null, streaming = false, centre = null;
  const loaded = new Map(); // key -> { ix, iz, objects, group, placed, ground, plants }

  function newSet() {
    const set = {};
    Object.keys(Game.placed).forEach(function (kind) { set[kind] = []; });
    return set;
  }

  function neighbours(s, kind) {
    let list = [];
    for (let a = -1; a <= 1; a++) {
      for (let b = -1; b <= 1; b++) {
        const n = loaded.get(land.keyOf(s.ix + a, s.iz + b));
        if (n) list = list.concat(n.placed[kind]);
      }
    }
    return list;
  }

  function addWater(group, w) {
    const b = new Game.Builder();
    b.grime = null;
    b.lathe("water", [[w.radius + 1, -0.01], [w.radius + 1, 0]],
      Math.max(14, Math.round(w.radius * 1.2)), { cap: "water" });
    const disc = new THREE.Group();
    disc.position.set(w.x, w.y, w.z);
    b.finish(disc);
    group.add(disc);
  }

  function loadObjects(ix, iz) {
    const here = land.squareAt(ix, iz);
    const s = { ix: ix, iz: iz, group: new THREE.Group(), placed: newSet(), ground: null, plants: null };
    s.objects = here.objects.concat(land.treesIn(ix, iz));
    const shared = Game.placed; // models write to Game.placed
    Game.placed = s.placed;
    try {
      s.objects.forEach(function (o) { Game.buildModel(s.group, o); });
    } finally { Game.placed = shared; }
    here.waters.forEach(function (w) { // once, by the square it is centred in
      if (land.squareOf(w.x) === ix && land.squareOf(w.z) === iz) addWater(s.group, w);
    });
    scene.add(s.group);
    loaded.set(land.keyOf(ix, iz), s);
    return s;
  }

  function loadGround(s) {
    s.ground = Game.ground.build(scene, s.ix, s.iz);
    Game.ground.paint(s.ground, neighbours(s, "marks"));
    s.plants = Game.plants.build(scene, s.ground, neighbours(s, "colliders"));
  }

  function unload(s) {
    s.group.removeFromParent();
    s.group.traverse(function (o) { if (o.geometry) o.geometry.dispose(); });
    if (s.ground) { Game.ground.dispose(s.ground); Game.plants.dispose(s.plants); }
    loaded.delete(land.keyOf(s.ix, s.iz));
  }

  // Build what is missing around a spot and drop what is far behind.
  // Squares are kept one ring longer than needed, so pacing up and
  // down a border builds nothing.
  function loadAround(x, z) {
    const cx = land.squareOf(x), cz = land.squareOf(z);
    if (centre && centre[0] === cx && centre[1] === cz) return;
    centre = [cx, cz];
    const ring = function (s) { return Math.max(Math.abs(s.ix - cx), Math.abs(s.iz - cz)); };
    for (let ix = cx - OBJECT_RING; ix <= cx + OBJECT_RING; ix++) {
      for (let iz = cz - OBJECT_RING; iz <= cz + OBJECT_RING; iz++) {
        if (!loaded.has(land.keyOf(ix, iz))) loadObjects(ix, iz);
      }
    }
    Array.from(loaded.values()).forEach(function (s) {
      const r = ring(s);
      if (r > OBJECT_RING + 1) { unload(s); return; }
      if (r <= GROUND_RING && !s.ground) loadGround(s);
      const near = r <= GROUND_RING;
      s.group.visible = near;
      if (s.ground) s.ground.mesh.visible = s.plants.visible = near;
    });
    Game.ground.setHole(cx - GROUND_RING, cz - GROUND_RING, cx + GROUND_RING, cz + GROUND_RING);
    near.at = null;
  }

  // Colliders that could touch something at x, z.
  const near = { at: null, list: [] };
  function collidersNear(x, z) {
    const ix = land.squareOf(x), iz = land.squareOf(z), key = land.keyOf(ix, iz);
    if (near.at !== key) {
      near.at = key;
      near.list = neighbours({ ix: ix, iz: iz }, "colliders");
    }
    return near.list;
  }

  function nearestWater(x, z) {
    let best = null, distance = Infinity;
    land.waters.forEach(function (w) {
      const d = Math.hypot(x - w.x, z - w.z) - w.radius;
      if (d < distance) { distance = d; best = w; }
    });
    return best;
  }

  // Run fn on every light, emitter, boat... there is right now.
  function each(kind, fn) {
    let i = 0;
    Game.placed[kind].forEach(function (e) { fn(e, i++); });
    loaded.forEach(function (s) { s.placed[kind].forEach(function (e) { fn(e, i++); }); });
  }

  Game.world = {
    heightAt: land.heightAt,
    groundAt: function (x, z, layer) {
      const s = loaded.get(land.keyOf(land.squareOf(x), land.squareOf(z)));
      return s && s.ground ? Game.ground.read(s.ground, x, z, layer) : 0;
    },
    collidersNear: collidersNear,
    nearestWater: nearestWater,
    each: each,
    loaded: loaded,
    night: 0, // 0 day .. 1 night, set by js/time.js
    carried: null, // light in the player's hand, set by js/held.js

    // The nearest object of a type among the loaded squares.
    nearest: function (type, x, z) {
      let best = null, distance = Infinity;
      loaded.forEach(function (s) {
        s.objects.forEach(function (o) {
          const d = Math.hypot(o.x - x, o.z - z);
          if (o.type === type && d < distance) { distance = d; best = o; }
        });
      });
      return best;
    },

    // For the game: open a map; the world follows the player.
    build: function (target, map) {
      scene = target;
      streaming = true;
      land.open(map);
      Game.sky.build(scene);
      Game.ground.buildFar(scene);
      Game.effects.build(scene);
    },
    loadAround: loadAround,

    // For the editor and the model lab, which place objects
    // themselves: just the land within `reach` metres of the origin.
    // Returns repaint(marks).
    buildLand: function (target, reach) {
      scene = target;
      Game.ground.buildFar(scene);
      Game.effects.build(scene);
      const last = Math.ceil(reach / SQUARE) - 1, squares = [];
      for (let ix = -last - 1; ix <= last; ix++) {
        for (let iz = -last - 1; iz <= last; iz++) {
          const s = { ix: ix, iz: iz, group: new THREE.Group(), objects: [], placed: newSet() };
          land.squareAt(ix, iz).waters.forEach(function (w) {
            if (land.squareOf(w.x) === ix && land.squareOf(w.z) === iz) addWater(s.group, w);
          });
          scene.add(s.group);
          s.ground = Game.ground.build(scene, ix, iz);
          loaded.set(land.keyOf(ix, iz), s);
          squares.push(s);
        }
      }
      Game.ground.setHole(-last - 1, -last - 1, last, last);
      return {
        paint: function () {
          squares.forEach(function (s) { Game.ground.paint(s.ground, Game.placed.marks); });
        },
        grow: function () {
          squares.forEach(function (s) {
            if (s.plants) Game.plants.dispose(s.plants);
            s.plants = Game.plants.build(scene, s.ground, Game.placed.colliders);
          });
        },
        clear: function () {
          squares.forEach(unload);
        },
      };
    },

    update: function (dt, t, camera) {
      Game.uniforms.uTime.value = t;
      if (streaming && camera) loadAround(camera.position.x, camera.position.z);
      Game.sky.update(dt, t, camera);
      Game.effects.update(t, camera);
    },
  };
})();
