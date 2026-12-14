// Standing-stone circle with one fallen stone.
// Built in isolation first (dev/model-lab.html), always textured.
// Registered as model type(s): stones
(function () {
  "use strict";
  const W = Game.W;
  const { box, cylinder, prismGeometry, materials, heightAt, roadX,
    colliders, lanternLights, windowMaterials, clonedTexture, addSmoke } = W;
  const tex = Game.textures;

  function buildStandingStones(scene, obj) {
    const group = new THREE.Group();
    const x = obj.x, z = obj.z;
    group.position.set(x, heightAt(x, z), z);
    group.rotation.y = obj.rotY || 0;
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 + 0.4;
      const sx = Math.cos(a) * 3.1;
      const sz = Math.sin(a) * 3.1;
      const h = Game.rand(1.7, 2.7);
      const stoneGeo = new THREE.BoxGeometry(Game.rand(0.8, 1.1), h, 0.55, 1, 3, 1);
      const posAttr = stoneGeo.attributes.position;
      for (let v = 0; v < posAttr.count; v++) {
        const vy = posAttr.getY(v);
        const taper = 1 - ((vy / h) + 0.5) * 0.28; // narrower at the top
        posAttr.setX(v, posAttr.getX(v) * taper + Game.rand(-0.05, 0.05));
        posAttr.setZ(v, posAttr.getZ(v) * taper + Game.rand(-0.04, 0.04));
      }
      stoneGeo.computeVertexNormals();
      const stone = new THREE.Mesh(stoneGeo, materials.standingStone);
      stone.position.set(sx, h / 2 - 0.15, sz);
      stone.rotation.y = -a;
      stone.castShadow = true;
      stone.receiveShadow = true;
      group.add(stone);
      stone.rotation.z = Game.rand(-0.1, 0.1);
      stone.rotation.x = Game.rand(-0.08, 0.08);
      const off = W.rotOffset(sx, sz, obj.rotY || 0);
      colliders.push({ type: "circle", x: x + off[0], z: z + off[1], r: 0.65 });
    }
    // One fallen stone in the middle
    const fallen = box(group, materials.standingStone, 2.3, 0.6, 0.9, 0.3, 0.3, -0.4, 0.7);
    fallen.rotation.z = 0.06;
    scene.add(group);
    return group;
  }



  Game.defineModel("stones", {
    label: "Standing stones", category: "Landmarks",
    labRadius: 13, labTargetY: 1.2,
    build: buildStandingStones,
  });
})();
