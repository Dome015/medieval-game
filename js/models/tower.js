// Ruined stone tower with jagged rim, ivy and rubble.
// Built in isolation first (dev/model-lab.html), always textured.
// Registered as model type(s): tower
(function () {
  "use strict";
  const W = Game.W;
  const { box, cylinder, prismGeometry, materials, heightAt, roadX,
    colliders, lanternLights, windowMaterials, clonedTexture, addSmoke } = W;
  const tex = Game.textures;

  function buildRuinedTower(scene, obj) {
    const group = new THREE.Group();
    const x = obj.x, z = obj.z;
    group.rotation.y = obj.rotY || 0;
    group.position.set(x, heightAt(x, z) - 0.3, z);
    const towerMat = Game.makeMaterial({ map: clonedTexture(tex.stone, 5, 3) });
    const tower = cylinder(group, towerMat, 3.0, 3.7, 9.5, 10, 0, 4.75, 0);
    tower.castShadow = true;
    // Jagged broken rim
    for (let i = 0; i < 10; i++) {
      if (i === 3 || i === 4) continue; // the collapsed side
      const a = (i / 10) * Math.PI * 2;
      box(group, towerMat, 1.7, Game.rand(0.5, 1.6), 0.65,
        Math.cos(a) * 2.95, 9.5 + Game.rand(0, 0.5), Math.sin(a) * 2.95, -a + Math.PI / 2);
    }
    // Dark doorway and slit windows facing the village. Thin boxes
    // seated into the tapered wall (radius 3.7 at base, 3.0 at top)
    // so they never clip into triangles against the curve.
    function wallRadiusAt(y) { return 3.7 - (y / 9.5) * 0.7; }
    function opening(angle, y, w, h, color) {
      const r = wallRadiusAt(y) - 0.06;
      const mesh = new THREE.Mesh(
        new THREE.BoxGeometry(w, h, 0.22),
        new THREE.MeshBasicMaterial({ color: color })
      );
      mesh.position.set(Math.cos(angle) * r, y, Math.sin(angle) * r);
      mesh.rotation.y = -angle + Math.PI / 2;
      group.add(mesh);
      // Stone lintel above each opening.
      const lintel = box(group, towerMat, w + 0.35, 0.22, 0.3,
        Math.cos(angle) * r, y + h / 2 + 0.12, Math.sin(angle) * r);
      lintel.rotation.y = -angle + Math.PI / 2;
    }
    opening(Math.PI / 4, 1.45, 1.15, 2.3, 0x11151a);
    opening(Math.PI / 4, 6.4, 0.34, 1.0, 0x141a20);
    opening(1.35, 7.6, 0.34, 1.0, 0x141a20);
    opening(0.15, 5.0, 0.34, 1.0, 0x141a20);
    // Ivy and rubble
    for (let i = 0; i < 5; i++) {
      const ivy = new THREE.Mesh(new THREE.IcosahedronGeometry(Game.rand(0.6, 1.1), 0),
        Game.pick(materials.foliage));
      const a = Game.rand(0.4, 2.4);
      const ivyY = Game.rand(0.8, 4.2);
      ivy.position.set(Math.cos(a) * (3.7 - (ivyY / 9.5) * 0.7 - 0.25), ivyY,
        Math.sin(a) * (3.7 - (ivyY / 9.5) * 0.7 - 0.25));
      ivy.scale.y = 1.5;
      group.add(ivy);
    }
    for (let i = 0; i < 7; i++) {
      const a = Game.rng() * Math.PI * 2;
      const r = Game.rand(3.9, 5.4);
      const rubble = new THREE.Mesh(new THREE.DodecahedronGeometry(Game.rand(0.35, 0.8), 0),
        materials.rock);
      rubble.position.set(Math.cos(a) * r, 0.25, Math.sin(a) * r);
      rubble.rotation.set(Game.rng() * 3, Game.rng() * 3, Game.rng() * 3);
      rubble.castShadow = true;
      group.add(rubble);
    }
    scene.add(group);
    colliders.push({ type: "circle", x: x, z: z, r: 3.95 });
    return group;
  }


  Game.defineModel("tower", {
    label: "Ruined tower", category: "Landmarks",
    labRadius: 19, labTargetY: 4.2,
    build: buildRuinedTower,
  });
})();
