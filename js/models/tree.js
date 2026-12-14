// Pine and broadleaf trees: continuous tapered trunks with root
// flares, branches that visibly connect trunk to canopy, and
// overlapping foliage masses — no floating or split parts.
// Built in isolation first (dev/model-lab.html), always textured.
// Registered as model type(s): pine, broadleaf
(function () {
  "use strict";
  const W = Game.W;
  const { cylinder, materials, heightAt, colliders } = W;

  // Tapered limb between two points, seated into both ends.
  function limb(group, from, to, rFrom, rTo) {
    const dir = to.clone().sub(from);
    const len = dir.length();
    const mesh = new THREE.Mesh(
      new THREE.CylinderGeometry(rTo, rFrom, len, 6),
      materials.bark
    );
    mesh.position.copy(from).addScaledVector(dir, 0.5);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
    return mesh;
  }

  // Root flare + half-buried roots so the trunk grows out of the
  // ground instead of ending in a cut-off cylinder.
  function rootFlare(group, radius) {
    cylinder(group, materials.bark, radius * 0.72, radius * 1.5, 0.85, 7, 0, 0.28, 0);
    const roots = 5;
    for (let i = 0; i < roots; i++) {
      const a = (i / roots) * Math.PI * 2 + Game.rand(-0.25, 0.25);
      const reach = radius * Game.rand(2.0, 2.7);
      limb(group,
        new THREE.Vector3(Math.cos(a) * radius * 0.5, 0.42, Math.sin(a) * radius * 0.5),
        new THREE.Vector3(Math.cos(a) * reach, -0.12, Math.sin(a) * reach),
        radius * 0.42, radius * 0.13);
    }
  }

  function buildTree(scene, x, z, pine, opts) {
    opts = opts || {};
    const group = new THREE.Group();
    const y = heightAt(x, z);
    group.position.set(x, y - 0.22, z); // sunk in, so slopes never expose the base
    group.rotation.y = opts.rotY != null ? opts.rotY : Game.rng() * Math.PI * 2;
    group.rotation.z = Game.rand(-0.04, 0.04);
    group.rotation.x = Game.rand(-0.025, 0.025);
    const scale = opts.scale != null ? opts.scale : Game.rand(0.85, 1.3);
    group.scale.set(scale, scale * Game.rand(0.92, 1.15), scale);

    if (pine) {
      // One continuous tapered trunk, root flare to tip.
      cylinder(group, materials.bark, 0.06, 0.3, 6.9, 7, 0, 3.45, 0);
      rootFlare(group, 0.3);
      const mats = materials.pine;
      // Five closed, heavily overlapping tiers: no see-through gaps
      // and no open undersides from any angle.
      const tiers = [
        [1.78, 2.7, 2.55],
        [1.5, 2.5, 3.65],
        [1.18, 2.3, 4.7],
        [0.84, 2.0, 5.65],
        [0.48, 1.7, 6.5],
      ];
      const wobble = Game.rand(0.95, 1.06);
      tiers.forEach(function (tier, i) {
        const cone = new THREE.Mesh(
          new THREE.ConeGeometry(tier[0] * wobble, tier[1], 9),
          mats[i % mats.length]
        );
        cone.position.set(Game.rand(-0.04, 0.04), tier[2], Game.rand(-0.04, 0.04));
        cone.rotation.y = i * 0.35 + Game.rand(-0.08, 0.08);
        cone.castShadow = true;
        cone.receiveShadow = true;
        group.add(cone);
        // Short drooping branch stubs under the lower tiers, running
        // from the trunk out into the foliage so tiers read as grown,
        // not stacked.
        if (i < 3) {
          const stubs = 5;
          for (let s = 0; s < stubs; s++) {
            const a = (s / stubs) * Math.PI * 2 + i * 0.6 + Game.rand(-0.2, 0.2);
            limb(group,
              new THREE.Vector3(0, tier[2] - tier[1] * 0.32, 0),
              new THREE.Vector3(
                Math.cos(a) * tier[0] * 0.82,
                tier[2] - tier[1] * 0.52,
                Math.sin(a) * tier[0] * 0.82),
              0.055, 0.025);
          }
        }
      });
    } else {
      // Thick trunk with a slight bend made of two seated segments,
      // root flare, and real branches carrying the canopy.
      cylinder(group, materials.bark, 0.24, 0.44, 2.2, 7, 0, 1.1, 0);
      const bendX = Game.rand(-0.16, 0.16);
      const bendZ = Game.rand(-0.16, 0.16);
      limb(group, new THREE.Vector3(0, 1.9, 0),
        new THREE.Vector3(bendX, 3.35, bendZ), 0.24, 0.13);
      rootFlare(group, 0.44);

      // Seven overlapping canopy masses of varied size and shade,
      // chained so each touches its neighbours and the trunk top.
      const blobs = [
        [bendX, 4.05, bendZ, 1.55],
        [bendX + 1.05, 3.55, bendZ + 0.35, 1.05],
        [bendX - 1.0, 3.65, bendZ - 0.3, 1.12],
        [bendX + 0.35, 3.4, bendZ + 0.95, 0.95],
        [bendX - 0.4, 3.5, bendZ - 0.95, 0.98],
        [bendX + 0.15, 4.95, bendZ - 0.2, 1.02],
        [bendX - 0.75, 4.45, bendZ + 0.55, 0.82],
      ];
      const centres = blobs.map(function (b) {
        return new THREE.Vector3(
          b[0] + Game.rand(-0.08, 0.08),
          b[1] + Game.rand(-0.06, 0.1),
          b[2] + Game.rand(-0.08, 0.08));
      });
      // Main branches: thick at the trunk, tapering into each blob,
      // plus a thinner fork from mid-branch to the top blob.
      centres.forEach(function (centre, i) {
        if (i === 0) return;
        const from = new THREE.Vector3(
          bendX * 0.55, Game.rand(2.35, 2.95), bendZ * 0.55);
        limb(group, from, centre, 0.11, 0.045);
        if (i % 2 === 0) {
          const mid = from.clone().lerp(centre, 0.55);
          limb(group, mid, centres[5].clone().add(new THREE.Vector3(
            Game.rand(-0.3, 0.3), -0.35, Game.rand(-0.3, 0.3))), 0.05, 0.025);
        }
      });
      // One bare dead branch for character.
      const deadA = Game.rng() * Math.PI * 2;
      limb(group, new THREE.Vector3(0, 2.1, 0),
        new THREE.Vector3(Math.cos(deadA) * 1.05, 2.75, Math.sin(deadA) * 1.05),
        0.06, 0.02);

      blobs.forEach(function (b, i) {
        const blob = new THREE.Mesh(
          new THREE.IcosahedronGeometry(b[3], 0),
          materials.foliage[(i + Math.floor(Game.rng() * 3)) % materials.foliage.length]
        );
        blob.position.copy(centres[i]);
        blob.scale.set(Game.rand(0.95, 1.15), Game.rand(0.8, 0.95), Game.rand(0.95, 1.15));
        blob.rotation.set(Game.rng() * 3, Game.rng() * 3, Game.rng() * 3);
        blob.castShadow = true;
        blob.receiveShadow = true;
        group.add(blob);
      });
    }

    scene.add(group);
    colliders.push({ type: "circle", x: x, z: z, r: 0.42 * scale });
    return group;
  }

  Game.defineModel("pine", {
    label: "Pine tree", category: "Nature", handlesScale: true,
    labRadius: 13, labTargetY: 2.8,
    build: function (scene, obj) {
      return buildTree(scene, obj.x, obj.z, true,
        { rotY: obj.rotY, scale: obj.scale !== 1 ? obj.scale : null });
    },
  });
  Game.defineModel("broadleaf", {
    label: "Broadleaf tree", category: "Nature", handlesScale: true,
    labRadius: 13, labTargetY: 2.5,
    build: function (scene, obj) {
      return buildTree(scene, obj.x, obj.z, false,
        { rotY: obj.rotY, scale: obj.scale !== 1 ? obj.scale : null });
    },
  });
})();
