// ------------------------------------------------------------------
// Grass and other flat plants: crossed cards, drawn many at a time.
// Grass grows by itself on open ground. The other kinds are listed in
// the map, in a location's `plants`.
// ------------------------------------------------------------------
(function () {
  "use strict";
  const SQUARE = Game.land.SQUARE;

  const KINDS = { // texture, width, height
    tuft: ["tuft", 1, 0.75],
    strawTuft: ["strawTuft", 1, 0.75],
    reeds: ["reeds", 1, 1.5],
    farPine: ["farPine", 4, 8],
  };
  const shapes = {};
  function shape(kind) {
    if (shapes[kind]) return shapes[kind];
    const k = KINDS[kind], b = new Game.Builder();
    b.grime = { from: 0, to: k[2], dark: 0.75 };
    b.cards(k[0], k[1], k[2], 0, 0, 0, 2, 0);
    return (shapes[kind] = b.finish(new THREE.Group()).children[0].geometry);
  }

  function scatter(group, kind, places) {
    if (!places.length) return;
    const mesh = new THREE.InstancedMesh(shape(kind), Game.material(KINDS[kind][0]), places.length);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), c = new THREE.Color();
    const up = new THREE.Vector3(0, 1, 0), at = new THREE.Vector3(), size = new THREE.Vector3();
    places.forEach(function (p, i) {
      m.compose(at.set(p.x, Game.land.heightAt(p.x, p.z) - 0.03, p.z),
        q.setFromAxisAngle(up, Game.rng() * Math.PI), size.set(p.s, p.s * Game.rand(0.8, 1.2), p.s));
      mesh.setMatrixAt(i, m);
      mesh.setColorAt(i, c.setScalar(p.tone || Game.rand(0.75, 1)));
    });
    mesh.computeBoundingSphere();
    group.add(mesh);
  }

  // Everything for one square, in a group. `ground` is the painted
  // square and `colliders` what stands there: no grass on either.
  function build(scene, ground, colliders) {
    const ix = ground.ix, iz = ground.iz, x0 = ix * SQUARE, z0 = iz * SQUARE;
    const group = new THREE.Group();
    Game.withSeed(Math.imul(ix, 7919) ^ Math.imul(iz, 104729) ^ 4021, function () {
      const tufts = [], straw = [], count = Math.round(Game.CONFIG.grassPer100m2 * SQUARE * SQUARE / 100);
      for (let i = 0; i < count * 4 && tufts.length + straw.length < count; i++) {
        const x = x0 + Game.rng() * SQUARE, z = z0 + Game.rng() * SQUARE;
        // Clumps, not an even sprinkle.
        const patch = Math.sin(x * 0.33 + 2) * Math.cos(z * 0.29) + Math.sin(x * 0.12 - z * 0.17);
        if (patch < Game.rand(-1.1, 0.9)) continue;
        if (Game.ground.read(ground, x, z, 0) > 0.25 || Game.ground.read(ground, x, z, 1) > 0.25) continue;
        const blocked = colliders.some(function (c) {
          return Math.hypot(x - c.x, z - c.z) < (c.type === "box" ? Math.min(c.hw, c.hd) + 0.3 : c.r);
        });
        if (blocked) continue;
        (Game.rng() < 0.72 ? tufts : straw).push({ x: x, z: z, s: Game.rand(0.45, 0.95), tone: Game.rand(0.8, 1.05) });
      }
      scatter(group, "tuft", tufts);
      scatter(group, "strawTuft", straw);
      const listed = {};
      Game.land.squareAt(ix, iz).plants.forEach(function (p) {
        (listed[p.kind] = listed[p.kind] || []).push(p);
      });
      Object.keys(listed).forEach(function (kind) { scatter(group, kind, listed[kind]); });
    });
    scene.add(group);
    return group;
  }

  Game.plants = {
    kinds: Object.keys(KINDS),
    build: build,
    dispose: function (group) {
      group.removeFromParent();
      group.children.forEach(function (mesh) { mesh.dispose(); }); // the shapes are shared
    },
  };
})();
