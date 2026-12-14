// Wooden dock and bobbing rowboat.
// Built in isolation first (dev/model-lab.html), always textured.
// Registered as model type(s): dock
(function () {
  "use strict";
  const W = Game.W;
  const { box, cylinder, prismGeometry, materials, heightAt, roadX,
    colliders, lanternLights, windowMaterials, clonedTexture, addSmoke } = W;
  const tex = Game.textures;

  function buildDockAndBoat(scene, obj) {
    const group = new THREE.Group();
    group.position.set(obj.x, 0, obj.z);
    group.rotation.y = obj.rotY || 0;
    const dock = new THREE.Group();
    dock.position.set(-1.0, 0.1, -1.8);
    dock.rotation.y = -0.12;
    for (let i = 0; i < 6; i++) {
      box(dock, materials.wood, 0.55, 0.09, 1.5, -1.5 + i * 0.6, 0.12, 0);
    }
    [[-1.6, -0.6], [-1.6, 0.6], [1.6, -0.6], [1.6, 0.6]].forEach(function (pos) {
      cylinder(dock, materials.bark, 0.09, 0.11, 1.0, 6, pos[0], -0.3, pos[1]);
    });
    group.add(dock);

    const boat = new THREE.Group();
    boat.position.set(1.2, -0.08, 1.9);
    boat.rotation.y = 0.65;
    box(boat, materials.woodDark, 0.92, 0.3, 2.7, 0, 0.15, 0); // hull floor
    [-1, 1].forEach(function (sx) {
      const side = box(boat, materials.woodDark, 0.09, 0.46, 2.75, sx * 0.52, 0.32, 0);
      side.rotation.z = sx * -0.22; // flared sides
    });
    box(boat, materials.woodDark, 1.12, 0.46, 0.09, 0, 0.32, -1.36); // stern
    const bow = new THREE.Mesh(prismGeometry(1.15, 0.42, 0.85), materials.woodDark);
    bow.rotation.x = Math.PI; // point the prism forward-ish
    bow.rotation.y = Math.PI / 2;
    bow.position.set(0, 0.42, 1.72);
    bow.castShadow = true;
    boat.add(bow);
    [-0.52, 0.52].forEach(function (sx) {
      box(boat, materials.wood, 0.1, 0.14, 2.75, sx, 0.48, 0);
    });
    box(boat, materials.wood, 1.0, 0.08, 0.4, 0, 0.42, -0.4); // bench
    box(boat, materials.wood, 1.0, 0.08, 0.4, 0, 0.42, 0.75); // bench
    const oar = cylinder(boat, materials.woodDark, 0.035, 0.035, 1.9, 5, 0.25, 0.5, 0.5);
    oar.rotation.z = Math.PI / 2.3;
    oar.rotation.y = 0.5;
    group.add(boat);
    W.boats.push({ boat: boat, baseY: -0.08 });
    const boatOff = W.rotOffset(1.2, 1.9, obj.rotY || 0);
    colliders.push({ type: "circle", x: obj.x + boatOff[0], z: obj.z + boatOff[1], r: 1.35 });
    scene.add(group);
    return group;
  }



  Game.defineModel("dock", {
    label: "Dock & boat", category: "Landmarks",
    labRadius: 12, labTargetY: 0.5,
    build: buildDockAndBoat,
  });
})();
