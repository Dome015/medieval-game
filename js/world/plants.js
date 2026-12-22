// ------------------------------------------------------------------
// Grass and other flat plants: crossed cards, drawn many at a time.
// Grass grows by itself on open ground. The other kinds are listed in
// the map, in a location's `plants`.
// ------------------------------------------------------------------
(function () {
  "use strict";
  const SQUARE = Game.land.SQUARE;

  const KINDS = { // texture, width, height, metres they can be seen from
    tuft: ["tuft", 1, 0.75, 62],
    strawTuft: ["strawTuft", 1, 0.75, 62],
    reeds: ["reeds", 1, 1.5, 90],
    fern: ["fern", 1.5, 1, 62],
    weeds: ["weeds", 1, 1.25, 70],
  };
  const shapes = {};
  function shape(kind) {
    if (shapes[kind]) return shapes[kind];
    const k = KINDS[kind], b = new Game.Builder();
    b.grime = { from: 0, to: k[2], dark: 0.75 };
    b.cards(k[0], k[1], k[2], 0, 0, 0, 2, 0);
    return (shapes[kind] = b.finish(new THREE.Group()).children[0].geometry);
  }

  function* scatter(group, kind, places, rng, area) {
    if (!places.length) return;
    const mesh = new THREE.InstancedMesh(shape(kind), Game.material(KINDS[kind][0], { reach: KINDS[kind][3] }), places.length);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), c = new THREE.Color();
    const up = new THREE.Vector3(0, 1, 0), at = new THREE.Vector3(), size = new THREE.Vector3();
    for (let i = 0; i < places.length; i++) {
      const p = places[i];
      m.compose(at.set(p.x, Game.land.heightAt(p.x, p.z) - 0.03, p.z),
        q.setFromAxisAngle(up, rng() * Math.PI), size.set(p.s, p.s * (0.8 + rng() * 0.4), p.s));
      mesh.setMatrixAt(i, m);
      mesh.setColorAt(i, c.setScalar(p.tone));
      if (i % 60 === 59) yield;
    }
    mesh.computeBoundingSphere();
    mesh.userData.range = { x: area.x, z: area.z, size: SQUARE, to: KINDS[kind][3] };
    group.add(mesh);
    yield;
  }

  // Colliders sorted into cells of 4 m, to find what stands at a spot.
  function raster(colliders, x0, z0) {
    const cells = {};
    colliders.forEach(function (c) {
      const r = c.type === "box" ? Math.min(c.hw, c.hd) + 0.3 : c.r;
      for (let i = Math.floor((c.x - r - x0) / 4); i <= (c.x + r - x0) / 4; i++) {
        for (let j = Math.floor((c.z - r - z0) / 4); j <= (c.z + r - z0) / 4; j++) {
          if (i < 0 || j < 0 || i > 15 || j > 15) continue;
          (cells[i * 16 + j] = cells[i * 16 + j] || []).push(c);
        }
      }
    });
    return function (x, z) {
      const list = cells[Math.floor((x - x0) / 4) * 16 + Math.floor((z - z0) / 4)];
      return !!list && list.some(function (c) {
        return Math.hypot(x - c.x, z - c.z) < (c.type === "box" ? Math.min(c.hw, c.hd) + 0.3 : c.r);
      });
    };
  }

  // Everything for the square ix, iz, into `group`. No grass on roads
  // or where `colliders` stand. A generator.
  function* build(group, ix, iz, colliders) {
    const x0 = ix * SQUARE, z0 = iz * SQUARE;
    const rng = Game.makeRng(Math.imul(ix, 7919) ^ Math.imul(iz, 104729) ^ 4021);
    const rand = function (a, b) { return a + rng() * (b - a); };
    const blocked = raster(colliders, x0, z0);
    const steepGrass = Math.tan((Game.CONFIG.maxSlope - 5) * Math.PI / 180);
    yield;
    const tufts = [], straw = [], count = Math.round(Game.CONFIG.grassPer100m2 * SQUARE * SQUARE / 100);
    for (let i = 0; i < count * 4 && tufts.length + straw.length < count; i++) {
      if (i % 60 === 59) yield;
      const x = x0 + rng() * SQUARE, z = z0 + rng() * SQUARE;
      // Clumps, not an even sprinkle.
      const patch = Math.sin(x * 0.33 + 2) * Math.cos(z * 0.29) + Math.sin(x * 0.12 - z * 0.17);
      if (patch < rand(-1.1, 0.9)) continue;
      if (Game.ground.read(x, z, 0) > 0.25 || Game.ground.read(x, z, 1) > 0.25) continue;
      if (blocked(x, z)) continue;
      if (Game.land.steepness(x, z) > steepGrass) continue; // bare rock
      (rng() < 0.72 ? tufts : straw).push({ x: x, z: z, s: rand(0.45, 0.95), tone: rand(0.8, 1.05) });
    }
    const listed = { tuft: tufts, strawTuft: straw };
    Game.land.squareAt(ix, iz).plants.forEach(function (p) {
      (listed[p.kind] = listed[p.kind] || []).push({ x: p.x, z: p.z, s: p.s, tone: rand(0.75, 1) });
    });
    for (const kind of Object.keys(listed)) yield* scatter(group, kind, listed[kind], rng, { x: x0, z: z0 });
  }

  Game.plants = {
    kinds: Object.keys(KINDS),
    // One of each, to be drawn before play (js/world/core.js: warmUp): each
    // reach is a shader of its own.
    samples: function () {
      return Object.keys(KINDS).map(function (kind) {
        const mesh = new THREE.InstancedMesh(shape(kind), Game.material(KINDS[kind][0], { reach: KINDS[kind][3] }), 1);
        mesh.setMatrixAt(0, new THREE.Matrix4());
        mesh.setColorAt(0, new THREE.Color(1, 1, 1));
        return mesh;
      });
    },
    build: build,
    dispose: function (group) {
      group.removeFromParent();
      group.children.forEach(function (mesh) { mesh.dispose(); }); // the shapes are shared
    },
  };
})();
