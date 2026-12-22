// ------------------------------------------------------------------
// Very large maps for testing speed. They are made by rules from a
// fixed seed, so they are the same every time, but they are ordinary
// maps in the ordinary format (docs/map-format.md): whatever is fast
// here is fast for hand-made land too.
//
//   index.html?map=test-village     a walled town and the people who
//                                   live in it (dev/test-village.js)
//   index.html?map=test-wide        8 x 8 km, 40 villages, woods, lakes,
//                                   ruins and shrines in between
//   index.html?map=test-forest      4 x 4 km of forest, thin to packed
//   index.html?map=test-town        400 houses wall to wall
//   index.html?map=test-crowd       2,000 walkers in the open
//   index.html?map=test-everything  all of it around one hilltop
//
// Add &speedrun to measure. The weather starts sunny, the clearest
// there is (&weather=fog to change it): fog must never be what makes
// the game fast.
//
// map.test = { stops: [{ name, x, z, yaw }], walkers } is only for
// the speed run; the game ignores it.
// ------------------------------------------------------------------
(function () {
  "use strict";
  const smoothstep = Game.smoothstep, lerp = Game.lerp;
  const round = function (v) { return Math.round(v * 100) / 100; };

  // Rolling hills: higher further from anything built.
  function hills(x, z, height) {
    return height * (
      0.5 * Math.sin(x * 0.0031 + 1) * Math.cos(z * 0.0027) +
      0.25 * Math.sin(x * 0.0083 - z * 0.0061) +
      0.1 * Math.sin(x * 0.023 + 2) * Math.cos(z * 0.019) +
      0.03 * Math.sin(x * 0.061) * Math.sin(z * 0.053 + 1));
  }

  // flats: [{x, z, radius, y}] level the land; roads follow gently.
  function makeGround(size, height, flats, roads, raise) {
    const cell = 8, n = size / cell + 1, data = new Int16Array(n * n), step = 0.02;
    const level = new Float32Array(n * n);
    for (let j = 0; j < n; j++) {
      for (let i = 0; i < n; i++) {
        const x = i * cell - size / 2, z = j * cell - size / 2;
        level[j * n + i] = hills(x, z, height) + (raise ? raise(x, z) : 0);
      }
    }
    flats.forEach(function (f) {
      const reach = f.radius * 1.8;
      const i0 = Math.max(0, Math.floor((f.x - reach + size / 2) / cell)), i1 = Math.min(n - 1, Math.ceil((f.x + reach + size / 2) / cell));
      const j0 = Math.max(0, Math.floor((f.z - reach + size / 2) / cell)), j1 = Math.min(n - 1, Math.ceil((f.z + reach + size / 2) / cell));
      for (let j = j0; j <= j1; j++) {
        for (let i = i0; i <= i1; i++) {
          const d = Math.hypot(i * cell - size / 2 - f.x, j * cell - size / 2 - f.z);
          level[j * n + i] = lerp(level[j * n + i], f.y, (f.most || 1) * (1 - smoothstep(f.radius, reach, d)));
        }
      }
    });
    for (let i = 0; i < data.length; i++) data[i] = Math.round(level[i] / step);
    return { x: -size / 2, z: -size / 2, cell: cell, across: n, down: n, step: step, data: data };
  }

  let count = 0;
  function object(type, x, z, rotY, params) {
    return {
      id: type + "-" + ++count, type: type, x: round(x), z: round(z), rotY: round(rotY || 0), scale: 1,
      seed: Math.floor(Game.rng() * 1e9),
      params: Object.assign({}, Game.models[type].defaults, params),
    };
  }
  function house(x, z, rotY) {
    return object("house", x, z, rotY, {
      w: Game.pick([5, 5.5, 6, 7]), d: Game.pick([4.5, 5, 5.5]), roof: Game.pick(["thatch", "shingles"]),
      lit: Game.rng() < 0.6,
    });
  }

  function hovel(x, z, rotY) {
    return object("hovel", x, z, rotY, { w: Game.rand(3.8, 5.2), d: Game.rand(3.2, 4.2), lit: Game.rng() < 0.5 });
  }
  // Points round a ring, with a size each: for plants.
  function ring(n, r0, r1, s0, s1) {
    const at = [];
    for (let i = 0; i < n; i++) {
      const a = Game.rng() * Math.PI * 2, r = Game.rand(r0, r1);
      at.push([round(Math.sin(a) * r), round(Math.cos(a) * r), round(Game.rand(s0, s1))]);
    }
    return at;
  }

  // A small village round a green: houses and poorer hovels, now and
  // then one burnt out; graves by the chapel, hay by the barn, a shrine
  // where the road comes in, stumps where the wood was cut back, and
  // dead weeds wherever nobody treads.
  function village(houses) {
    const objects = [object("well", 0, 0)];
    for (let i = 0; i < houses; i++) {
      const a = i / houses * Math.PI * 2 + Game.rand(-0.1, 0.1), r = Game.rand(17, 24) + (i % 2) * 11;
      const x = Math.sin(a) * r, z = Math.cos(a) * r, pick = Game.rng();
      objects.push(pick < 0.6 ? house(x, z, a + Math.PI) : pick < 0.9 ? hovel(x, z, a + Math.PI) : object("ruin", x, z, a + Math.PI));
      if (Game.rng() < 0.5) objects.push(object(Game.pick(["barrel", "crate", "firewood"]), x * 0.8 + 2, z * 0.8 + 2, Game.rng() * 6));
    }
    objects.push(object("stall", 9, 4, -1.2), object("cart", -7, 6, 0.7), object("chapel", 0, -48, 0), object("barn", 46, 12, -1.5));
    objects.push(object("graves", -9, -43, 0.1, { count: Math.round(Game.rand(3, 7)) }),
      object("graves", 9, -44, -0.1, { count: Math.round(Game.rand(2, 5)) }));
    objects.push(object("haystack", 41, 20, 0), object("haystack", 51, 21, 0));
    objects.push(object("shrine", 4, 58, Math.PI));
    for (let i = 0; i < 6; i++) {
      const a = Game.rng() * Math.PI * 2, r = Game.rand(56, 70);
      objects.push(object("stump", Math.sin(a) * r, Math.cos(a) * r, Game.rng() * 6));
    }
    return {
      version: 2, name: "Village", spawn: { x: 0, z: 9, yaw: 0 }, objects: objects,
      paint: [{ kind: "dirt", x: 0, z: 0, hw: 11, hd: 11, soft: 6, strength: 0.9, round: true }],
      plants: [
        { kind: "weeds", at: ring(28, 12, 15, 0.7, 1.1).concat(ring(30, 52, 75, 0.7, 1.2)) },
        { kind: "alder", at: ring(2, 60, 72, 0.9, 1.1) },
        { kind: "deadTree", at: ring(1, 58, 70, 1, 1) },
      ],
    };
  }

  // Streets of houses wall to wall, with carts, stalls and barrels.
  function town(across, down) {
    const objects = [], paths = [], bx = 22, bz = 9;
    for (let i = 0; i < across; i++) {
      const x = (i - (across - 1) / 2) * bx;
      paths.push({ kind: "track", width: 4.5, points: [[x, -down * bz / 2 - 8], [x, 0], [x, down * bz / 2 + 8]] });
      for (let j = 0; j < down; j++) {
        const z = (j - (down - 1) / 2) * bz;
        [-1, 1].forEach(function (side) {
          const pick = Game.rng(), hx = x + side * 6.5, turn = -side * Math.PI / 2;
          objects.push(pick < 0.8 ? house(hx, z, turn) : pick < 0.95 ? hovel(hx, z, turn) : object("ruin", hx, z, turn));
        });
        if (j % 3 === 0) objects.push(object(Game.pick(["barrel", "crate", "firewood", "stall", "cart"]), x + Game.rand(-2, 2), z + 4.4, Game.rng() * 6));
      }
    }
    return { version: 2, name: "Town", spawn: { x: 0, z: 0, yaw: 0 }, objects: objects, paths: paths };
  }

  const FOREST = { pine: 6, broadleaf: 2, bush: 2, alder: 1, deadTree: 1 };
  // Other kinds of wood for the wide maps: an alder carr, and a dead
  // wood of snags among the firs.
  const GROVE = { alder: 5, pine: 1, bush: 2 }, DEAD = { deadTree: 4, pine: 3, bush: 1 };

  // Villages in a loose grid, a road from each to the next, woods and
  // lakes in between.
  function wide(name, size, places, woods, lakes, extra) {
    const flats = [], locations = [], paths = [], across = Math.ceil(Math.sqrt(places));
    const gap = size / (across + 0.5);
    for (let i = 0; i < places; i++) {
      const row = Math.floor(i / across), col = row % 2 ? across - 1 - i % across : i % across;
      const x = Math.round((col - (across - 1) / 2) * gap + Game.rand(-0.25, 0.25) * gap);
      const z = Math.round((row - (Math.ceil(places / across) - 1) / 2) * gap + Game.rand(-0.25, 0.25) * gap);
      if (extra.keepOut && Math.hypot(x, z) < extra.keepOut) continue;
      flats.push({ x: x, z: z, radius: 75, y: hills(x, z, extra.height) });
      locations.push({ id: "village-" + i, x: x, z: z, content: village(Math.round(Game.rand(8, 18))) });
    }
    const shrines = [];
    for (let i = 1; i < locations.length; i++) {
      const a = locations[i - 1], b = locations[i], mx = (a.x + b.x) / 2 + Game.rand(-90, 90), mz = (a.z + b.z) / 2 + Game.rand(-90, 90);
      paths.push({ kind: "road", width: 4, points: [[a.x, a.z], [mx, mz], [b.x, b.z]] });
      // Halfway along every other road, a shrine at the roadside.
      if (i % 2) {
        const dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz);
        shrines.push(object("shrine", mx - dz / l * 4.5, mz + dx / l * 4.5, Math.atan2(-dz, dx)));
      }
    }
    const waters = [], slowAreas = [];
    for (let i = 0; i < lakes; i++) {
      const x = Math.round(Game.rand(-0.45, 0.45) * size), z = Math.round(Game.rand(-0.45, 0.45) * size), r = Game.rand(20, 60);
      if (flats.some(function (f) { return Math.hypot(f.x - x, f.z - z) < f.radius * 1.8 + r * 2 + 20; })) continue;
      const y = hills(x, z, extra.height);
      flats.push({ x: x, z: z, radius: r * 1.25, y: y }, { x: x, z: z, radius: r * 0.6, y: y - 2 });
      waters.push({ x: x, z: z, radius: round(r), y: round(y - 0.5) });
      slowAreas.push({ x: x, z: z, radius: round(r), factor: 0.5 });
    }
    const areas = [], plants = [{ kind: "fern", at: [] }, { kind: "weeds", at: [] }, { kind: "deadTree", at: [] }, { kind: "alder", at: [] }];
    const objects = [];
    for (let i = 0; i < woods; i++) {
      const x = Math.round(Game.rand(-0.48, 0.48) * size), z = Math.round(Game.rand(-0.48, 0.48) * size);
      const radius = Math.round(Game.rand(60, 220)), kind = Game.rng();
      areas.push({
        x: x, z: z, radius: radius, density: Game.pick([1, 2, 3, 5]), edge: 20, seed: i + 1,
        mix: kind < 0.7 ? FOREST : kind < 0.85 ? GROVE : DEAD,
        // A village in the way is cleared, its fields and graves too.
        gaps: flats.filter(function (f) { return Math.hypot(f.x - x, f.z - z) < radius + f.radius; })
          .map(function (f) { return { x: f.x, z: f.z, radius: f.radius * 0.95 }; }),
      });
      // Bracken along the edge, and stumps where it was cut back.
      ring(30, radius * 0.75, radius * 1.05, 0.7, 1.3).forEach(function (p) { plants[0].at.push([p[0] + x, p[1] + z, p[2]]); });
      for (let k = 0; k < 4; k++) {
        const a = Game.rng() * Math.PI * 2, r = radius * Game.rand(1.02, 1.15);
        objects.push(object("stump", x + Math.sin(a) * r, z + Math.cos(a) * r, Game.rng() * 6));
      }
    }
    // Out in the open country: ruins of farms nobody came back to, with
    // weeds and a dead tree or an alder or two grown up round them.
    const ruins = [];
    for (let i = 0; i < places; i++) {
      const x = Game.rand(-0.45, 0.45) * size, z = Game.rand(-0.45, 0.45) * size;
      if (flats.some(function (f) { return Math.hypot(f.x - x, f.z - z) < f.radius * 1.8 + 30; })) continue;
      if (areas.some(function (w) { return Math.hypot(w.x - x, w.z - z) < w.radius + 25; })) continue;
      if (extra.keepOut && Math.hypot(x, z) < extra.keepOut * 1.8) continue; // the hill, its town and forests
      ruins.push(object("ruin", x, z, Game.rng() * 6, { w: Game.rand(5, 8), d: Game.rand(4, 6) }));
      ring(14, 5, 12, 0.8, 1.3).forEach(function (p) { plants[1].at.push([p[0] + x, p[1] + z, p[2]]); });
      plants[Game.rng() < 0.5 ? 2 : 3].at.push([round(x + Game.rand(-9, 9)), round(z + Game.rand(7, 11)), 1]);
    }
    const start = locations[Math.floor(locations.length / 2)];
    return Object.assign({
      version: 2, name: name, start: start.id, locations: locations.concat(extra.locations || []), paths: paths,
      woods: areas.concat(extra.woods || []), waters: waters, slowAreas: slowAreas,
      objects: objects.concat(shrines, ruins), plants: plants,
      // A horse and wagon by the spawn, to drive off down the roads.
      wagons: [{ x: start.x + 3, z: start.z + 4, rotY: Math.PI }],
      ground: makeGround(size, extra.height, flats.concat(extra.flats || []), paths, extra.raise),
      test: extra.test || {
        stops: [
          { name: "village", x: start.x, z: start.z + 9, yaw: 0 },
          { name: "open country", x: start.x + gap * 0.4, z: start.z + gap * 0.4, yaw: 2 },
          { name: "wood", x: areas[0].x, z: areas[0].z, yaw: 1 },
        ],
      },
    }, extra.spawn ? { spawn: extra.spawn, start: null } : {});
  }

  const MAPS = {
    // A walled town, laid out by dev/test-village.js.
    "test-village": function (name) { return Game.testVillage(name, { object: object, makeGround: makeGround, hills: hills, round: round, forest: FOREST }); },

    "test-wide": function (name) { return wide(name, 8192, 40, 320, 40, { height: 60 }); },

    // Four belts side by side, each 1 km wide, trees per 100 m2:
    // thin 1 (10 m apart), medium 4 (5 m), thick 10 (3 m), packed 20
    // (a good 2 m: crowns grown into each other, barely walkable).
    "test-forest": function (name) {
      const size = 4096, belts = [["thin", 1], ["medium", 4], ["thick", 10], ["packed", 20]];
      const woods = belts.map(function (b, i) {
        const x = (i - 2) * 1000;
        return {
          points: [[x, -2000], [x + 1000, -2000], [x + 1000, 2000], [x, 2000]], density: b[1], edge: 2, seed: i + 1, mix: FOREST,
          gaps: [{ x: x + 500, z: 120, radius: 14 }], // a clearing in each
        };
      });
      return {
        version: 2, name: name, spawn: { x: -500, z: 40, yaw: 0 }, woods: woods,
        paths: [{ kind: "track", width: 2.4, points: [[-1990, 40], [-900, -60], [0, 60], [900, -40], [1990, 30]] }],
        ground: makeGround(size, 40, [], []),
        test: {
          stops: belts.map(function (b, i) { return { name: b[0], x: (i - 2) * 1000 + 500, z: 0, yaw: 0.3 }; })
            .concat({ name: "forest edge, looking in", x: 2030, z: 0, yaw: Math.PI / 2 }),
        },
      };
    },

    "test-town": function (name) {
      return {
        version: 2, name: name, start: "town", locations: [{ id: "town", x: 0, z: 0, content: town(10, 20) }],
        ground: makeGround(2048, 20, [{ x: 0, z: 0, radius: 190, y: 0 }], []),
        woods: [{ x: 0, z: 420, radius: 180, density: 3, edge: 20, mix: FOREST }],
        test: { stops: [{ name: "middle of town", x: 11, z: 2, yaw: 0 }, { name: "outside, looking in", x: 0, z: 150, yaw: 0 }] },
      };
    },

    "test-crowd": function (name) {
      return {
        version: 2, name: name, start: "village", locations: [{ id: "village", x: 0, z: 0, content: village(14) }],
        ground: makeGround(2048, 20, [{ x: 0, z: 0, radius: 75, y: 0 }], []),
        woods: [{ x: 250, z: 0, radius: 120, density: 2, edge: 20, mix: FOREST }],
        test: { walkers: 2000, stops: [{ name: "in the crowd", x: 0, z: 30, yaw: 0 }, { name: "crowd ahead", x: 0, z: 170, yaw: 0 }] },
      };
    },

    // A hill with a town to the north, packed forest to the east,
    // thick forest to the south, and the wide map all round.
    "test-everything": function (name) {
      return wide(name, 8192, 40, 320, 40, {
        height: 60, keepOut: 700, spawn: { x: 0, z: 0, yaw: 0 },
        raise: function (x, z) { return 70 * (1 - smoothstep(20, 260, Math.hypot(x, z))); },
        flats: [{ x: 0, z: -420, radius: 130, y: 5 }],
        locations: [{ id: "town", x: 0, z: -420, content: town(8, 16) }],
        woods: [
          { points: [[170, -350], [800, -350], [800, 350], [170, 350]], density: 20, edge: 4, seed: 901, mix: FOREST },
          { points: [[-600, 180], [150, 180], [150, 900], [-600, 900]], density: 10, edge: 4, seed: 902, mix: FOREST },
        ],
        test: {
          walkers: 2000,
          stops: [
            { name: "hilltop", x: 0, z: 0, yaw: 0 }, { name: "town", x: 11, z: -420, yaw: 0 },
            { name: "packed forest", x: 480, z: 0, yaw: 1 }, { name: "forest edge", x: 150, z: 60, yaw: -1.4 },
          ],
        },
      });
    },
  };

  const wanted = new URLSearchParams(location.search).get("map");
  if (!MAPS[wanted]) return;
  Game.withSeed(20260, function () { Game.defineMap(wanted, MAPS[wanted](wanted)); });
  // Something of everything to start with, for trying the pack.
  const map = Game.maps[wanted];
  map.inventory = map.inventory || {
    pack: [["gold", 50], ["gold", 23], ["bread", 3], ["apple", 10], ["apple", 2], ["turnip", 5], ["waterskin"], ["rope"]],
    quick: ["knife", "club", "lantern"],
  };
  const test = Game.maps[wanted].test;
  const asked = new URLSearchParams(location.search).get("walkers"); // &walkers=0 for none
  if (asked !== null) test.walkers = Number(asked);

  // ---- Stand-in creatures -----------------------------------------
  // Eight swinging boxes each, walking in circles, all in one draw
  // call. Only here until the game has real ones.
  const PARTS = 8;
  let walkers = null;
  function addWalkers(scene, n) {
    const b = new Game.Builder();
    b.grime = null;
    b.box("sack", 0.22, 0.4, 0.7, 0, 0, 0);
    const shape = b.finish(new THREE.Group()).children[0];
    walkers = new THREE.InstancedMesh(shape.geometry, shape.material, n * PARTS);
    walkers.frustumCulled = false;
    scene.add(walkers);
  }
  function moveWalkers(t) {
    const m = walkers.instanceMatrix.array, n = walkers.count / PARTS;
    for (let i = 0; i < n; i++) {
      const r = 8 + i * 0.07, a = i * 2.399 + t * 1.2 / r;
      const x = Math.cos(a) * r, z = Math.sin(a) * r, y = Game.land.heightAt(x, z);
      const c = Math.cos(-a), s = Math.sin(-a);
      for (let k = 0; k < PARTS; k++) {
        const swing = Math.sin(t * 6 + i + (k % 2) * Math.PI) * 0.5, cs = Math.cos(swing), sn = Math.sin(swing);
        const o = (i * PARTS + k) * 16, side = (k % 4 - 1.5) * 0.24;
        m[o] = c; m[o + 1] = 0; m[o + 2] = -s; m[o + 3] = 0;
        m[o + 4] = s * sn; m[o + 5] = cs; m[o + 6] = c * sn; m[o + 7] = 0;
        m[o + 8] = s * cs; m[o + 9] = -sn; m[o + 10] = c * cs; m[o + 11] = 0;
        m[o + 12] = x + side * c; m[o + 13] = y + 0.4 + (k >> 2) * 0.5; m[o + 14] = z - side * s; m[o + 15] = 1;
      }
    }
    walkers.instanceMatrix.needsUpdate = true;
  }

  const build = Game.world.build, update = Game.world.update;
  Game.world.build = function (scene, map, renderer) {
    build(scene, map, renderer);
    if (test.walkers) addWalkers(scene, test.walkers);
  };
  Game.world.update = function (dt, t, camera) {
    if (walkers) moveWalkers(t);
    update(dt, t, camera);
  };
})();
