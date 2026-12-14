// Pine and broadleaf trees. Tiers/canopy centred on the trunk.
// Built in isolation first (dev/model-lab.html), always textured.
// Registered as model type(s): pine, broadleaf
(function () {
  "use strict";
  const W = Game.W;
  const { box, cylinder, prismGeometry, materials, heightAt, roadX,
    colliders, lanternLights, windowMaterials, clonedTexture, addSmoke } = W;
  const tex = Game.textures;

  function buildTree(scene, x, z, pine, opts) {
    opts = opts || {};
    const group = new THREE.Group();
    const y = heightAt(x, z);
    group.position.set(x, y - 0.22, z); // sunk in, so slopes never expose the base
    group.rotation.y = opts.rotY != null ? opts.rotY : Game.rng() * Math.PI * 2;
    // A gentle lean only: the crookedness comes from proportions,
    // not from parts drifting off the trunk axis.
    group.rotation.z = Game.rand(-0.045, 0.045);
    group.rotation.x = Game.rand(-0.03, 0.03);
    const scale = opts.scale != null ? opts.scale : Game.rand(0.85, 1.3);
    group.scale.set(scale, scale * Game.rand(0.92, 1.18), scale);

    if (pine) {
      // Trunk runs the full height of the tree, tapering, so every
      // tier is visibly attached to it.
      cylinder(group, materials.bark, 0.07, 0.27, 6.4, 6, 0, 3.2, 0);
      const mat = Game.pick(materials.pine);
      // Four tiers centred on the trunk axis, overlapping heavily.
      // Open-ended cones: no flat disc underside when seen from below.
      const tiers = [
        [1.7, 2.9, 2.75],
        [1.38, 2.6, 4.0],
        [1.02, 2.3, 5.15],
        [0.62, 1.9, 6.2],
      ];
      const wobble = Game.rand(0.94, 1.08);
      tiers.forEach(function (tier, i) {
        const cone = new THREE.Mesh(
          new THREE.ConeGeometry(tier[0] * wobble, tier[1], 8, 1, true),
          mat
        );
        cone.position.set(0, tier[2], 0);
        cone.rotation.y = i * 0.39 + Game.rand(-0.1, 0.1); // stagger the facets
        cone.castShadow = true;
        cone.receiveShadow = true;
        group.add(cone);
      });
    } else {
      // Trunk rises well into the canopy; branches start on the
      // trunk and end inside the foliage blobs.
      cylinder(group, materials.bark, 0.13, 0.34, 3.6, 6, 0, 1.8, 0);
      const mat = Game.pick(materials.foliage);
      const blobs = [
        [0, 3.9, 0, 1.6],
        [0.95, 3.35, 0.3, 1.05],
        [-0.9, 3.45, -0.25, 1.1],
        [0.25, 3.2, 0.85, 0.95],
        [-0.3, 3.3, -0.85, 0.95],
        [0.1, 4.7, -0.15, 1.0],
      ];
      blobs.forEach(function (b) {
        const blob = new THREE.Mesh(new THREE.IcosahedronGeometry(b[3], 0), mat);
        blob.position.set(
          b[0] + Game.rand(-0.1, 0.1),
          b[1] + Game.rand(-0.08, 0.12),
          b[2] + Game.rand(-0.1, 0.1)
        );
        blob.scale.set(Game.rand(0.92, 1.12), Game.rand(0.78, 0.92), Game.rand(0.92, 1.12));
        blob.rotation.set(Game.rng() * 3, Game.rng() * 3, Game.rng() * 3);
        blob.castShadow = true;
        blob.receiveShadow = true;
        group.add(blob);
      });
      // Branches from the upper trunk out to the side blobs.
      blobs.slice(1, 5).forEach(function (b) {
        const from = new THREE.Vector3(0, 2.7, 0);
        const to = new THREE.Vector3(b[0] * 0.85, b[1] - 0.25, b[2] * 0.85);
        const dir = to.clone().sub(from);
        const len = dir.length();
        const branch = new THREE.Mesh(
          new THREE.CylinderGeometry(0.045, 0.09, len, 5),
          materials.bark
        );
        branch.position.copy(from).addScaledVector(dir, 0.5);
        branch.quaternion.setFromUnitVectors(
          new THREE.Vector3(0, 1, 0),
          dir.normalize()
        );
        branch.castShadow = true;
        group.add(branch);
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
