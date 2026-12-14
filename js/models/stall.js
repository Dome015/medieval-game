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
    // Posts sunk into the ground, taller at the back so the canopy
    // slope is structural, with side/back rails tying them together.
    [-1.25, 1.25].forEach(function (px) {
      box(group, materials.beam, 0.15, 2.5, 0.15, px, 1.1, 0.75);
      box(group, materials.beam, 0.15, 2.85, 0.15, px, 1.28, -0.75);
      const sideRail = box(group, materials.beam, 0.1, 0.1, 1.65, px, 2.42, 0);
      sideRail.rotation.x = -0.22;
      box(group, materials.beam, 0.1, 0.1, 1.6, px, 0.45, 0);
    });
    box(group, materials.beam, 2.65, 0.11, 0.11, 0, 2.28, 0.75);
    box(group, materials.beam, 2.65, 0.11, 0.11, 0, 2.62, -0.75);
    box(group, materials.beam, 2.65, 0.1, 0.1, 0, 0.45, -0.75);
    // Counter: thick top slab overhanging a closed front and sides,
    // so there is no hollow gap under the goods.
    box(group, materials.wood, 2.9, 0.14, 1.8, 0, 1.04, 0);
    box(group, materials.woodDark, 2.7, 0.95, 0.12, 0, 0.52, 0.78);
    [-1.32, 1.32].forEach(function (px) {
      box(group, materials.woodDark, 0.12, 0.95, 1.6, px, 0.52, 0);
    });
    box(group, materials.wood, 2.7, 0.1, 0.5, 0, 0.62, -0.55); // low shelf
    // Canopy with real thickness: two sloped panels meeting at a
    // ridge beam, edge trim all round and a hanging front valance.
    const canopyMat = Game.makeMaterial({ map: tex.canopy, side: THREE.DoubleSide });
    const canopyFront = box(group, canopyMat, 3.3, 0.09, 1.35, 0, 2.48, 0.52);
    canopyFront.rotation.x = 0.24;
    const canopyBack = box(group, canopyMat, 3.3, 0.09, 1.35, 0, 2.62, -0.52);
    canopyBack.rotation.x = -0.1;
    box(group, materials.beam, 3.35, 0.12, 0.12, 0, 2.68, -0.08);
    const valance = box(group, canopyMat, 3.3, 0.34, 0.05, 0, 2.18, 1.13);
    valance.rotation.x = 0.06;
    box(group, materials.beam, 3.35, 0.09, 0.09, 0, 2.34, 1.12);
    [-1.62, 1.62].forEach(function (px) {
      const trim = box(group, materials.beam, 0.09, 0.09, 2.35, px, 2.55, 0);
      trim.rotation.x = 0.07;
    });
    // Goods: sacks, crates, a few round cheeses / pumpkins
    [[-0.9, 0.25], [-0.25, -0.3], [0.55, 0.3]].forEach(function (pos, i) {
      const sack = new THREE.Mesh(
        new THREE.IcosahedronGeometry(0.34, 0),
        i === 1 ? materials.sackDark : materials.sack
      );
      sack.position.set(pos[0], 1.32, pos[1]);
      sack.scale.set(1, 0.85, 1);
      // Tied neck on top of each sack.
      const neck = cylinder(group, materials.beam, 0.07, 0.11, 0.16, 6,
        pos[0], 1.62, pos[1]);
      neck.castShadow = false;
      sack.castShadow = true;
      group.add(sack);
    });
    // Cheese wheels stacked squarely on the counter.
    [0, 1].forEach(function (i) {
      const round = cylinder(group, materials.cheese,
        0.26, 0.26, 0.2, 9, 1.05, 1.21 + i * 0.2, -0.3);
      round.castShadow = true;
    });
    const pumpkin = new THREE.Mesh(new THREE.SphereGeometry(0.24, 8, 6), materials.pumpkin);
    pumpkin.position.set(0.62, 1.28, -0.45);
    pumpkin.scale.y = 0.82;
    pumpkin.castShadow = true;
    group.add(pumpkin);
    cylinder(group, materials.beam, 0.035, 0.05, 0.14, 5, 0.62, 1.5, -0.45);
    // Small crate of goods on the counter, seated on the slab.
    box(group, materials.wood, 0.55, 0.34, 0.45, -1.05, 1.28, -0.45, 0.15);
    // Ground props sunk slightly so they sit, not float.
    box(group, materials.wood, 0.7, 0.7, 0.7, 1.75, 0.31, 0.7, 0.4);
    box(group, materials.wood, 0.55, 0.55, 0.55, 1.82, 0.92, 0.62, 0.9);
    cylinder(group, materials.wood, 0.32, 0.36, 0.8, 9, -1.8, 0.36, 0.55);
    cylinder(group, materials.woodDark, 0.37, 0.37, 0.08, 9, -1.8, 0.72, 0.55);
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
