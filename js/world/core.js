// ------------------------------------------------------------------
// The world around the player. The map can be any size, so only what
// is near exists in full; the rest is there in ever simpler forms.
// Distances in metres:
//
//   0 - 62    grass
//   0 - 80    trees of woods as models, then flat pictures (trees.js)
//   0 - 150   objects as they were built, then their large faces
//             only (scenery.js)
//   0 - edge  the ground, coarser and coarser (ground.js)
//
// Everything is built a little each frame (jobs.js), somewhat before
// it is needed, and fades in by itself. Here the pieces are put
// together: the ground asks for what stands on each tile, and squares
// of 64 m hold what is near the player.
// ------------------------------------------------------------------
(function () {
  "use strict";

  const land = Game.land, SQUARE = land.SQUARE;
  const LOAD = 190;      // squares nearer than this exist: the ground needs
                         // the stains of objects a little past its finest level
  const DETAIL = 105;    // squares with tree models and grass
  const SPARE = 45;      // kept this much longer, so pacing about builds nothing
  const STAINS = 8;      // how far objects can stain the ground beyond their square

  let scene = null, objectsElsewhere = false, player = { x: NaN, z: NaN };
  const loaded = new Map(); // key -> square

  function newSet() {
    const set = {};
    Object.keys(Game.placed).forEach(function (kind) { set[kind] = []; });
    return set;
  }
  function away(s) {
    return Math.max(0, s.x - player.x, player.x - s.x - SQUARE, s.z - player.z, player.z - s.z - SQUARE);
  }

  // ---- Squares -----------------------------------------------------
  function* buildSquare(s) {
    const here = land.squareAt(s.ix, s.iz);
    const pot = new Game.scenery.Pot(s.x, s.z);
    for (const o of objectsElsewhere ? [] : here.objects) {
      const shared = Game.placed; // models write to Game.placed
      Game.placed = s.placed;
      let baked;
      try { baked = Game.scenery.bake(o); } finally { Game.placed = shared; }
      if (!baked) continue;
      pot.add(baked.sets, o.x, o.z, 0, Game.scenery.isTree(o) ? Game.scenery.TREE_FULL : Math.min(Game.scenery.FULL, baked.reach));
      if (baked.loose.length) { // lamps, smoke, boats: not melted
        baked.root.children.slice().forEach(function (m) { if (m.isMesh) m.removeFromParent(); });
        baked.loose.forEach(function (part) { Game.scenery.fade(part, o.x, o.z, Game.scenery.FULL); });
        s.group.add(baked.root);
      }
      yield;
    }
    ["lights", "emitters"].forEach(function (kind) { // they stand still
      s.placed[kind].forEach(function (e) { e.pos = e.anchor.getWorldPosition(new THREE.Vector3()); });
    });
    yield* pot.pour(s.group);
    s.trees = (yield* land.treesIn(s.x, s.z, SQUARE, 0)).concat(here.trees);
    for (let i = 0; i < s.trees.length; i++) {
      const t = s.trees[i], from = Game.trees.shapeOf(t).placed;
      t.y = land.heightAt(t.x, t.z);
      from.colliders.forEach(function (c) {
        s.placed.colliders.push({ type: "circle", x: t.x, z: t.z, r: c.r * t.scale });
      });
      from.marks.forEach(function (m) {
        s.placed.marks.push({
          kind: m.kind, x: t.x, z: t.z, hw: m.hw * t.scale, hd: m.hd * t.scale, soft: m.soft * t.scale,
          strength: m.strength, round: true, small: true,
        });
      });
      if (i % 40 === 39) yield;
    }
    scene.add(s.group);
    s.ready = true;
    s.job = null;
    near.clear();
  }

  // Tree models and grass, once the ground there is finished.
  function* buildDetail(s) {
    const group = new THREE.Group();
    s.detail = group;
    yield* Game.trees.models(s.trees, group);
    yield* Game.plants.build(group, s.ix, s.iz, around(s.x, s.z, SQUARE, "colliders"));
    scene.add(group);
    s.detailJob = null;
  }

  function disposeGroup(group) {
    group.removeFromParent();
    group.traverse(function (o) {
      if (o.isInstancedMesh) o.dispose(); // its shape is shared
      else if (o.geometry) o.geometry.dispose();
    });
  }
  function dropDetail(s) {
    if (s.detailJob) { s.detailJob.cancel(); s.detailJob = null; }
    if (s.detail) { disposeGroup(s.detail); s.detail = null; }
  }

  function updateSquares() {
    const reach = LOAD + SQUARE;
    for (let ix = land.squareOf(player.x - reach); ix <= land.squareOf(player.x + reach); ix++) {
      for (let iz = land.squareOf(player.z - reach); iz <= land.squareOf(player.z + reach); iz++) {
        const key = land.keyOf(ix, iz);
        if (loaded.has(key)) continue;
        const s = {
          key: key, ix: ix, iz: iz, x: ix * SQUARE, z: iz * SQUARE, ready: false, group: new THREE.Group(),
          placed: newSet(), trees: [], detail: null, detailJob: null,
        };
        if (away(s) > LOAD) continue;
        loaded.set(key, s);
        s.job = Game.jobs.add({
          near: function () { return away(s) - LOAD + 22; }, // before the ground that needs it
          work: function () { return buildSquare(s); },
        });
      }
    }
    loaded.forEach(function (s) {
      const d = away(s);
      if (d > LOAD + SPARE) {
        if (s.job) s.job.cancel();
        dropDetail(s);
        disposeGroup(s.group);
        loaded.delete(s.key);
        near.clear();
        return;
      }
      s.group.visible = d < Game.scenery.FULL;
      if (s.detail) s.detail.children.forEach(function (mesh) { // nothing to draw where all has faded out
        const r = mesh.userData.range;
        const dx = Math.max(0, r.x - player.x, player.x - r.x - r.size), dz = Math.max(0, r.z - player.z, player.z - r.z - r.size);
        mesh.visible = dx * dx + dz * dz < r.to * r.to;
      });
      if (d > DETAIL + SPARE) dropDetail(s);
      else if (d < DETAIL && s.ready && !s.detail && !s.detailJob) {
        s.detailJob = Game.jobs.add({
          near: function () { return away(s) - Game.scenery.TREE_FULL; },
          ready: function () { return squaresReady(s.x, s.z, SQUARE) && Game.ground.hasDetail(s.x, s.z, SQUARE); },
          work: function () { return buildDetail(s); },
        });
      }
    });
  }

  // Do fn for all squares touched by an area with STAINS around it.
  function squaresOf(x, z, size, fn) {
    for (let ix = land.squareOf(x - STAINS); ix <= land.squareOf(x + size + STAINS); ix++) {
      for (let iz = land.squareOf(z - STAINS); iz <= land.squareOf(z + size + STAINS); iz++) fn(loaded.get(land.keyOf(ix, iz)));
    }
  }
  function squaresReady(x, z, size) {
    let all = true;
    squaresOf(x, z, size, function (s) { all = all && !!s && s.ready; });
    return all;
  }
  function around(x, z, size, kind) {
    const lists = [Game.placed[kind]];
    squaresOf(x, z, size, function (s) { if (s) lists.push(s.placed[kind]); });
    return [].concat.apply([], lists);
  }

  // ---- What stands on a tile of ground, seen from afar ---------------
  function* dress(tile) {
    const least = tile.level ? Game.ground.RANGE / 2 * tile.cell : 0; // it is never nearer than this
    const trees = [], pot = new Game.scenery.Pot(tile.x, tile.z);
    const inside = function (t) {
      return t.x >= tile.x && t.z >= tile.z && t.x < tile.x + tile.size && t.z < tile.z + tile.size;
    };
    if (tile.level === 0) {
      loaded.get(land.keyOf(land.squareOf(tile.x), land.squareOf(tile.z))).trees.forEach(function (t) {
        if (inside(t)) trees.push(t);
      });
    } else {
      for (const t of yield* land.treesIn(tile.x, tile.z, tile.size, least)) trees.push(t);
    }
    for (let ix = land.squareOf(tile.x); ix * SQUARE < tile.x + tile.size; ix++) {
      for (let iz = land.squareOf(tile.z); iz * SQUARE < tile.z + tile.size; iz++) {
        const here = land.squareAt(ix, iz);
        if (tile.level) here.trees.forEach(function (t) { trees.push(t); });
        if (objectsElsewhere) continue;
        for (const o of here.objects) {
          if (!inside(o)) continue;
          const v = Game.scenery.farVersion(o);
          yield;
          if (Game.scenery.isTree(o)) {
            const t = { kind: o.type, seed: o.seed, x: o.x, z: o.z, rotY: o.rotY, scale: 1, reach: 3000, full: Game.scenery.TREE_FULL };
            t.scale = v.height / Game.trees.shapeOf(t).height;
            trees.push(t);
          } else if (v.reach > Math.max(least, Game.scenery.FULL)) {
            pot.add(v.sets, o.x, o.z, Game.scenery.FULL, v.reach);
          }
        }
      }
    }
    for (let i = 0; i < trees.length; i++) {
      if (trees[i].y === undefined) trees[i].y = land.heightAt(trees[i].x, trees[i].z);
      if (i % 100 === 99) yield;
    }
    if (trees.length) tile.extras.add(Game.trees.pictures(trees, tile.x, tile.z, tile.size));
    yield* pot.pour(tile.extras, true);
  }

  Game.ground.dress = dress;
  Game.ground.undress = function (tile) { disposeGroup(tile.extras); tile.extras = null; };
  Game.ground.marksNear = function (x, z, size) { return around(x, z, size, "marks"); };
  Game.ground.canPaint = function (tile) { return squaresReady(tile.x, tile.z, tile.size); };

  // Ponds, lakes and rivers: flat sheets of water. A lake reaches a
  // little past its outline and a river past its banks, so the shore is
  // where the ground comes up through the water.
  let waterGroup = null;
  function addWaters() {
    if (waterGroup) disposeGroup(waterGroup);
    waterGroup = new THREE.Group();
    land.waters.forEach(function (w) {
      const b = new Game.Builder();
      b.grime = null;
      const group = new THREE.Group();
      if (w.kind === "pond") {
        b.lathe("water", [[w.radius + 1, -0.01], [w.radius + 1, 0]],
          Math.max(14, Math.round(w.radius * 1.2)), { cap: "water" });
        group.position.set(w.x, w.y, w.z);
      } else if (w.kind === "lake") {
        const outline = grow(w.points, 1.5);
        const contour = outline.map(function (p) { return new THREE.Vector2(p[0], p[1]); });
        THREE.ShapeUtils.triangulateShape(contour, []).forEach(function (t) {
          up(b, [outline[t[0]], outline[t[1]], outline[t[2]]].map(function (p) { return new THREE.Vector3(p[0], w.y, p[1]); }));
        });
      } else if (w.kind === "river") {
        const half = w.width / 2 + 1.5, line = w.line;
        const side = function (k, s) {
          const a = line[Math.max(0, k - 1)], c = line[Math.min(line.length - 1, k + 1)];
          const dx = c[0] - a[0], dz = c[1] - a[1], l = Math.hypot(dx, dz) || 1;
          return new THREE.Vector3(line[k][0] - dz / l * half * s, w.heights[k], line[k][1] + dx / l * half * s);
        };
        for (let k = 0; k + 1 < line.length; k++) {
          const a = side(k, 1), b2 = side(k, -1), c = side(k + 1, 1), d = side(k + 1, -1);
          up(b, [a, b2, c]);
          up(b, [b2, d, c]);
        }
      }
      waterGroup.add(b.finish(group));
    });
    scene.add(waterGroup);
  }
  function up(b, t) { // a triangle facing the sky
    const n = t[1].clone().sub(t[0]).cross(t[2].clone().sub(t[0]));
    if (n.y < 0) b.tri("water", t[0], t[2], t[1], { up: true });
    else b.tri("water", t[0], t[1], t[2], { up: true });
  }
  function grow(points, by) { // an outline moved outwards
    let area = 0;
    for (let i = 0, j = points.length - 1; i < points.length; j = i++) area += (points[j][0] - points[i][0]) * (points[j][1] + points[i][1]);
    const s = area > 0 ? 1 : -1;
    return points.map(function (p, i) {
      const a = points[(i + points.length - 1) % points.length], c = points[(i + 1) % points.length];
      const dx = c[0] - a[0], dz = c[1] - a[1], l = Math.hypot(dx, dz) || 1;
      return [p[0] + dz / l * by * s, p[1] - dx / l * by * s];
    });
  }

  // Everything is drawn once, out of sight, before the game starts:
  // the first time, the graphics card needs a moment for each texture
  // and shader.
  function warmUp(renderer) {
    const hidden = new THREE.Scene(), camera = new THREE.PerspectiveCamera(), geo = new THREE.BufferGeometry();
    const zeros = function (n) { return new THREE.Float32BufferAttribute(new Float32Array(n * 3), n); };
    geo.setAttribute("position", zeros(3)); geo.setAttribute("normal", zeros(3)); geo.setAttribute("uv", zeros(2));
    geo.setAttribute("color", zeros(4)); geo.setAttribute("home", zeros(4));
    const add = function (mesh) { mesh.frustumCulled = false; hidden.add(mesh); };
    Object.keys(Game.textures).forEach(function (tex) {
      if (/^lampGlass\d/.test(tex)) return;
      add(new THREE.Mesh(geo, Game.material(tex, Game.scenery.NEAR)));
      add(new THREE.Mesh(geo, Game.material(tex, Game.scenery.FAR)));
    });
    // And as moving things and what is held in the hand wear them.
    const plain = geo.clone();
    plain.deleteAttribute("home");
    plain.setAttribute("color", zeros(3));
    Object.keys(Game.textures).forEach(function (tex) { if (!/^lampGlass\d/.test(tex)) add(new THREE.Mesh(plain, Game.material(tex))); });
    // The atlas materials: merged scenery near and far, tree models.
    // (Its numbers stored as js/world/scenery.js stores them: the card
    // prepares a material for that, too.)
    const atlasGeo = geo.clone();
    atlasGeo.setAttribute("normal", new THREE.BufferAttribute(new Int8Array(12), 4, true));
    atlasGeo.setAttribute("color", new THREE.BufferAttribute(new Uint8Array(12), 4, true));
    atlasGeo.setAttribute("tex", new THREE.BufferAttribute(new Uint8Array(12), 4));
    ["front", "double", "front fit", "double fit", "double wind", "double wind fit"].forEach(function (kind) {
      add(new THREE.Mesh(atlasGeo, Game.atlasMaterial(kind, Game.scenery.NEAR)));
      add(new THREE.Mesh(atlasGeo, Game.atlasMaterial(kind, Game.scenery.FAR)));
    });
    Object.keys(Game.trees.shapes).forEach(function (kind) {
      Game.trees.shapes[kind].forEach(function (s) {
        add(new THREE.InstancedMesh(Game.trees.merged(s), Game.atlasMaterial("tree", { reach: Game.scenery.TREE_FULL }), 1));
      });
    });
    add(Game.trees.pictures([{ kind: "pine", seed: 0, x: 0, y: 0, z: 0, scale: 1, reach: 1, full: 80 }], 0, 0, 1));
    Game.plants.samples().forEach(add);
    const target = Game.frameTarget(4, 4), before = renderer.getRenderTarget();
    renderer.setRenderTarget(target);
    renderer.render(hidden, camera);
    renderer.setRenderTarget(before);
    target.dispose();
    geo.dispose();
    atlasGeo.dispose();
    plain.dispose();
  }

  // ---- Near the player ----------------------------------------------
  // Colliders that could touch something at x, z.
  const near = new Map(); // cell -> its colliders, until the squares change
  function collidersNear(x, z) {
    const ix = Math.floor(x / 16), iz = Math.floor(z / 16), key = land.keyOf(ix, iz);
    let list = near.get(key);
    if (!list) {
      if (near.size > 600) near.clear();
      list = around(ix * 16, iz * 16, 16, "colliders").filter(function (c) {
        const r = (c.type === "box" ? Math.hypot(c.hw, c.hd) : c.r) + 1;
        return c.x + r > ix * 16 && c.x - r < ix * 16 + 16 && c.z + r > iz * 16 && c.z - r < iz * 16 + 16;
      });
      near.set(key, list);
    }
    return list;
  }


  // The first thing standing at x, z whose top is above height y (left
  // out: anything at all), or null.
  function solidAt(x, z, y) {
    for (const c of collidersNear(x, z)) {
      const dx = x - c.x, dz = z - c.z;
      if (c.type === "circle") { if (dx * dx + dz * dz > c.r * c.r) continue; }
      else {
        const cos = Math.cos(c.rotY), sin = Math.sin(c.rotY);
        if (Math.abs(dx * cos - dz * sin) > c.hw || Math.abs(dx * sin + dz * cos) > c.hd) continue;
      }
      const top = c.high != null ? land.standAt(x, z) + c.high : c.top != null ? c.top : Infinity;
      if (y == null || top > y) return c;
    }
    return null;
  }

  // Run fn on every light, emitter, boat... there is right now.
  function each(kind, fn) {
    let i = 0;
    const visit = function (e) { fn(e, i++); };
    Game.placed[kind].forEach(visit);
    loaded.forEach(function (s) { if (s.ready) s.placed[kind].forEach(visit); });
  }

  Game.world = {
    heightAt: land.heightAt,
    // Where feet and wheels go: a bridge's deck, or else the ground.
    standAt: land.standAt,
    deckAt: land.deckAt,
    groundAt: Game.ground.read,
    collidersNear: collidersNear,
    solidAt: solidAt,
    nearestWater: land.nearestWater,
    waterAt: land.waterAt,
    each: each,
    loaded: loaded,
    night: 0, // 0 day .. 1 night, set by js/time.js
    carried: null, // light in the player's hand, set by js/held.js

    // The nearest object of a type among the loaded squares.
    nearest: function (type, x, z) {
      let best = null, distance = Infinity;
      loaded.forEach(function (s) {
        land.squareAt(s.ix, s.iz).objects.forEach(function (o) {
          const d = Math.hypot(o.x - x, o.z - z);
          if (o.type === type && d < distance) { distance = d; best = o; }
        });
      });
      return best;
    },

    // Start drawing the open map (Game.land.open). With ownObjects the
    // caller builds the placed objects, as the editor does.
    show: function (target, renderer, ownObjects) {
      scene = target;
      objectsElsewhere = !!ownObjects;
      Game.trees.init(renderer);
      warmUp(renderer);
      Game.ground.open(scene);
      addWaters();
      Game.effects.build(scene);
    },

    // For the editor: the ground changed between x0, z0 and x1, z1.
    // The tiles take the new shape now; with `all`, the grass and
    // plants there grow again on it too.
    reshape: function (x0, z0, x1, z1, all) {
      Game.ground.reshape(x0, z0, x1, z1);
      if (!all) return;
      loaded.forEach(function (s) {
        if (s.x > x1 + 4 || s.z > z1 + 4 || s.x + SQUARE < x0 - 4 || s.z + SQUARE < z0 - 4) return;
        if (s.detailJob) { s.detailJob.cancel(); s.detailJob = null; }
        dropDetail(s);
      });
    },

    // For the editor: what stands on the map changed between x0, z0 and
    // x1, z1 (objects, roads, water, forest). Call Game.land.refile first
    // when the map's lists changed. Squares there are built again, and
    // the ground tiles painted and dressed again.
    refresh: function (x0, z0, x1, z1) {
      loaded.forEach(function (s) {
        if (s.x > x1 + STAINS || s.z > z1 + STAINS || s.x + SQUARE < x0 - STAINS || s.z + SQUARE < z0 - STAINS) return;
        if (s.job) s.job.cancel();
        dropDetail(s);
        disposeGroup(s.group);
        loaded.delete(s.key);
      });
      near.clear();
      Game.ground.refresh(x0 - STAINS, z0 - STAINS, x1 + STAINS, z1 + STAINS);
      addWaters();
      updateSquares();
    },

    // For the game: open a map and show it.
    build: function (target, map, renderer) {
      land.open(map);
      Game.world.show(target, renderer);
      Game.sky.build(target);
      Game.world.follow(land.spawn.x, land.spawn.z);
    },

    // Keep the world around x, z. After a jump the surroundings are
    // finished on the spot; otherwise only the list of work is updated.
    follow: function (x, z) {
      const jumped = !(Math.hypot(x - player.x, z - player.z) < 40);
      player.x = x;
      player.z = z;
      updateSquares();
      Game.ground.update(x, z);
      for (let i = 0; jumped && i < 20; i++) {
        const before = Game.jobs.done;
        Game.jobs.finish();
        updateSquares();
        Game.ground.update(x, z);
        if (Game.jobs.done === before) break;
      }
    },

    update: function (dt, t, camera) {
      Game.uniforms.uTime.value = t;
      Game.world.follow(camera.position.x, camera.position.z);
      Game.jobs.run();
      Game.sky.update(dt, t, camera);
      Game.effects.update(t, camera);
    },
  };
})();
