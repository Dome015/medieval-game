// Boulders and bushes. Rocks are clusters of angular chunks seated
// into the ground with a moss cap; bushes are overlapping foliage
// blobs on visible twigs over a leaf-litter disc. Always textured.
// Registered as model types: rock, bush
(function () {
  "use strict";
  const W = Game.W;
  const { materials, heightAt, colliders } = W;
  const tex = Game.textures;

  function chunk(parent, geometry, material, x, y, z, sx, sy, sz) {
    const m = new THREE.Mesh(geometry, material);
    m.position.set(x, y, z);
    m.scale.set(sx, sy, sz);
    m.rotation.set(Game.rand(-0.5, 0.5), Game.rng() * Math.PI * 2,
      Game.rand(-0.5, 0.5));
    m.castShadow = true;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  }

  Game.defineModel("rock", {
    label: "Rock", category: "Nature",
    labRadius: 6, labTargetY: 0.6,
    defaults: { r: 0.8 },
    fields: [
      { key: "r", label: "Radius", type: "number", min: 0.25, max: 2.5, step: 0.05 },
    ],
    build: function (scene, obj) {
      const r = (obj.params && obj.params.r) || 0.8;
      const group = new THREE.Group();
      group.position.set(obj.x, heightAt(obj.x, obj.z) - r * 0.08, obj.z);
      group.rotation.y = obj.rotY || 0;

      // Main mass plus two shoulder chunks, all overlapping and
      // sunk so no face ever hovers above the ground. Greyer stone
      // (rockDark) dominates; one warmer chunk for variation.
      chunk(group, new THREE.DodecahedronGeometry(r, 0), materials.rockDark,
        0, r * 0.36, 0,
        Game.rand(0.95, 1.25), Game.rand(0.6, 0.8), Game.rand(0.9, 1.15));
      chunk(group, new THREE.IcosahedronGeometry(r * 0.62, 0), materials.rock,
        r * 0.62, r * 0.2, r * 0.3,
        1.1, 0.62, 0.95);
      chunk(group, new THREE.DodecahedronGeometry(r * 0.45, 0), materials.rockDark,
        -r * 0.58, r * 0.14, -r * 0.34,
        1.0, 0.58, 1.1);
      // Small rubble at the foot.
      for (let i = 0; i < 3; i++) {
        const a = Game.rng() * Math.PI * 2;
        chunk(group, new THREE.DodecahedronGeometry(r * Game.rand(0.16, 0.26), 0),
          materials.rockDark,
          Math.cos(a) * r * 0.95, r * 0.05, Math.sin(a) * r * 0.95,
          1, 0.55, 1);
      }
      // Moss cap settled into the top face.
      const moss = chunk(group, new THREE.IcosahedronGeometry(r * 0.55, 0),
        Game.pick(materials.foliage),
        Game.rand(-0.15, 0.15) * r, r * 0.78, Game.rand(-0.15, 0.15) * r,
        1.15, 0.32, 1.0);
      moss.rotation.set(0, Game.rng() * 3, 0);

      scene.add(group);
      if (r > 0.7) colliders.push({ type: "circle", x: obj.x, z: obj.z, r: r * 0.9 });
      return group;
    },
  });

  Game.defineModel("bush", {
    label: "Bush", category: "Nature",
    labRadius: 6, labTargetY: 0.6,
    defaults: { r: 0.8 },
    fields: [
      { key: "r", label: "Radius", type: "number", min: 0.3, max: 1.8, step: 0.05 },
    ],
    build: function (scene, obj) {
      const r = (obj.params && obj.params.r) || 0.8;
      const group = new THREE.Group();
      group.position.set(obj.x, heightAt(obj.x, obj.z) - 0.04, obj.z);
      group.rotation.y = obj.rotY || 0;

      // Leaf litter the bush grows out of — no gap at the base.
      const litter = new THREE.Mesh(
        new THREE.CircleGeometry(r * 1.12, 10),
        Game.makeMaterial({
          map: tex.grass, color: 0x6d6248, side: THREE.DoubleSide,
        }));
      litter.rotation.x = -Math.PI / 2;
      litter.position.y = 0.03;
      litter.receiveShadow = true;
      group.add(litter);

      // Overlapping blobs in varied shades: a low skirt touching
      // the ground, a main mass and a top tuft.
      const blobs = [
        { x: 0, y: r * 0.62, z: 0, s: 0.78 },
        { x: r * 0.52, y: r * 0.42, z: r * 0.18, s: 0.56 },
        { x: -r * 0.5, y: r * 0.45, z: -r * 0.12, s: 0.58 },
        { x: r * 0.1, y: r * 0.4, z: -r * 0.52, s: 0.5 },
        { x: -r * 0.12, y: r * 1.02, z: r * 0.08, s: 0.5 },
      ];
      blobs.forEach(function (b) {
        // Twig from the base into each blob.
        const a = new THREE.Vector3(0, 0.02, 0);
        const c = new THREE.Vector3(b.x, b.y, b.z);
        const dir = c.clone().sub(a);
        const twig = new THREE.Mesh(
          new THREE.CylinderGeometry(0.035, 0.05, dir.length(), 5),
          materials.bark);
        twig.position.copy(a).add(c).multiplyScalar(0.5);
        twig.quaternion.setFromUnitVectors(
          new THREE.Vector3(0, 1, 0), dir.normalize());
        twig.castShadow = true;
        group.add(twig);

        chunk(group, new THREE.IcosahedronGeometry(r * b.s, 0),
          Game.pick(materials.foliage), b.x, b.y, b.z,
          Game.rand(0.95, 1.2), Game.rand(0.72, 0.88), Game.rand(0.95, 1.15));
      });

      // A few dull berries caught in the outer foliage.
      for (let i = 0; i < 7; i++) {
        const a = Game.rng() * Math.PI * 2;
        const berry = new THREE.Mesh(
          new THREE.IcosahedronGeometry(0.045, 0), materials.pumpkin);
        berry.position.set(
          Math.cos(a) * r * 0.72,
          r * Game.rand(0.45, 0.95),
          Math.sin(a) * r * 0.72);
        group.add(berry);
      }

      scene.add(group);
      return group;
    },
  });
})();
