// Wooden barn with thatch roof and hay bales.
// Built in isolation first (dev/model-lab.html), always textured.
// Registered as model type(s): barn
(function () {
  "use strict";
  const W = Game.W;
  const { box, cylinder, prismGeometry, materials, heightAt, roadX,
    colliders, lanternLights, windowMaterials, clonedTexture, addSmoke } = W;
  const tex = Game.textures;

  function buildBarn(scene, obj) {
    const group = new THREE.Group();
    const x = obj.x, z = obj.z;
    group.position.set(x, heightAt(x, z), z);
    group.rotation.y = obj.rotY || 0;
    const w = 7, d = 5, wallH = 3.1, roofH = 2.5;
    box(group, materials.stone, w + 0.25, 0.6, d + 0.25, 0, 0.3, 0);
    box(group, Game.makeMaterial({ map: clonedTexture(tex.woodPlanks, 3, 1) }),
      w, wallH, d, 0, 0.45 + wallH / 2, 0);
    const barnRidge = Game.rand(-0.45, 0.45);
    const roof = new THREE.Mesh(prismGeometry(w + 0.9, roofH, d + 0.9, barnRidge), materials.thatch);
    roof.rotation.z = Game.rand(-0.025, 0.025);
    roof.position.y = 0.45 + wallH;
    roof.castShadow = true;
    group.add(roof);
    const gableShape = new THREE.Shape();
    gableShape.moveTo(-w / 2, 0);
    gableShape.lineTo(w / 2, 0);
    gableShape.lineTo(barnRidge, roofH - 0.08);
    gableShape.closePath();
    [-1, 1].forEach(function (sz) {
      const gable = new THREE.Mesh(new THREE.ShapeGeometry(gableShape), materials.wood);
      gable.position.set(0, 0.45 + wallH, sz * (d / 2 - 0.01));
      if (sz < 0) gable.rotation.y = Math.PI;
      group.add(gable);
    });
    // Big double doors with cross braces
    [-0.85, 0.85].forEach(function (dx) {
      box(group, materials.woodDark, 1.65, 2.6, 0.1, dx, 1.75, d / 2 + 0.05);
      const brace = box(group, materials.beam, 0.16, 2.9, 0.06, dx, 1.75, d / 2 + 0.13);
      brace.rotation.z = dx > 0 ? 0.55 : -0.55;
    });
    // Hay loft hatch
    box(group, materials.woodDark, 1.0, 1.0, 0.09, 0, 0.45 + wallH + 0.85, d / 2 + 0.06);
    // Hay bales beside the barn
    [[-4.6, 1.5], [-4.2, 3.1], [4.4, 2.2]].forEach(function (pos) {
      const bale = cylinder(group, Game.makeMaterial({ map: tex.thatch, color: 0xcbb27e }),
        0.62, 0.62, 0.95, 9, pos[0], 0.62, pos[1]);
      bale.rotation.z = Math.PI / 2;
    });
    scene.add(group);
    colliders.push({ type: "box", x: x, z: z, hw: w / 2 + 0.15, hd: d / 2 + 0.15, rotY: obj.rotY || 0 });
    return group;
  }


  Game.defineModel("barn", {
    label: "Barn", category: "Buildings",
    labRadius: 16, labTargetY: 2.2,
    build: buildBarn,
  });
})();
