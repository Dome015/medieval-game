// Market stall with striped canopy, sacks and cheeses.
// Built in isolation first (dev/model-lab.html), always textured.
// Registered as model type(s): stall
(function () {
  "use strict";
  const W = Game.W;
  const { box, cylinder, prismGeometry, materials, heightAt, roadX,
    colliders, lanternLights, windowMaterials, clonedTexture, addSmoke } = W;
  const tex = Game.textures;

  function buildMarketStall(scene, obj) {
    const group = new THREE.Group();
    const x = obj.x, z = obj.z;
    group.position.set(x, heightAt(x, z), z);
    group.rotation.y = obj.rotY || 0;
    [-1.25, 1.25].forEach(function (px) {
      [-0.75, 0.75].forEach(function (pz) {
        box(group, materials.beam, 0.13, 2.3, 0.13, px, 1.15, pz);
      });
    });
    box(group, materials.wood, 2.8, 0.12, 1.7, 0, 1.02, 0); // counter
    box(group, materials.woodDark, 2.8, 0.85, 0.1, 0, 0.55, 0.8);
    const canopy = box(group, Game.makeMaterial({ map: tex.canopy, side: THREE.DoubleSide }),
      3.2, 0.07, 2.2, 0, 2.42, 0);
    canopy.rotation.x = 0.16;
    // Goods: sacks, crates, a few round cheeses / pumpkins
    [[-0.9, 0.25], [-0.25, -0.3], [0.55, 0.3]].forEach(function (pos, i) {
      const sack = new THREE.Mesh(
        new THREE.IcosahedronGeometry(0.34, 0),
        i === 1 ? materials.sackDark : materials.sack
      );
      sack.position.set(pos[0], 1.3, pos[1]);
      sack.scale.y = 0.85;
      sack.castShadow = true;
      group.add(sack);
    });
    [0.95, 1.25].forEach(function (px, i) {
      const round = cylinder(group,
        i ? materials.cheese : materials.pumpkin,
        0.24, 0.24, 0.2, 8, px, 1.18 + i * 0.21, -0.25);
      round.castShadow = true;
    });
    box(group, materials.wood, 0.7, 0.7, 0.7, 1.75, 0.35, 0.7, 0.4);
    cylinder(group, materials.wood, 0.32, 0.36, 0.8, 9, -1.8, 0.4, 0.55);
    scene.add(group);
    colliders.push({ type: "circle", x: x, z: z, r: 1.65 });
    return group;
  }


  Game.defineModel("stall", {
    label: "Market stall", category: "Buildings",
    labRadius: 9, labTargetY: 1.3,
    build: buildMarketStall,
  });
})();
