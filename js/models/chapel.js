// Stone chapel with bell tower, buttresses and graveyard.
// Built in isolation first (dev/model-lab.html), always textured.
// Registered as model type(s): chapel
(function () {
  "use strict";
  const W = Game.W;
  const { box, cylinder, prismGeometry, materials, heightAt, roadX,
    colliders, lanternLights, windowMaterials, clonedTexture, addSmoke } = W;
  const tex = Game.textures;

  function buildChapel(scene, obj) {
    const group = new THREE.Group();
    const x = obj.x, z = obj.z;
    group.position.set(x, heightAt(x, z), z);
    group.rotation.y = obj.rotY || 0;
    const w = 4.6, d = 7, wallH = 3.6, roofH = 3.0;

    box(group, materials.stone, w + 0.3, 0.7, d + 0.3, 0, 0.35, 0);
    box(group, materials.stone, w, wallH, d, 0, 0.55 + wallH / 2, 0);
    const chapelRidge = Game.rand(-0.3, 0.3);
    const roof = new THREE.Mesh(prismGeometry(w + 0.8, roofH, d + 0.8, chapelRidge), materials.shingles);
    roof.position.y = 0.55 + wallH;
    roof.castShadow = true;
    group.add(roof);
    const gableShape = new THREE.Shape();
    gableShape.moveTo(-w / 2, 0);
    gableShape.lineTo(w / 2, 0);
    gableShape.lineTo(chapelRidge, roofH - 0.08);
    gableShape.closePath();
    [-1, 1].forEach(function (sz) {
      const gable = new THREE.Mesh(new THREE.ShapeGeometry(gableShape), materials.gable);
      gable.position.set(0, 0.55 + wallH, sz * (d / 2 - 0.01));
      if (sz < 0) gable.rotation.y = Math.PI;
      group.add(gable);
    });
    // Buttresses
    [-1, 1].forEach(function (sx) {
      [-2.2, 0, 2.2].forEach(function (bz) {
        const b = box(group, materials.stone, 0.55, 2.4, 0.7, sx * (w / 2 + 0.22), 1.2, bz);
        b.rotation.z = sx * -0.18;
      });
    });
    // Door and tall lit window above it
    box(group, materials.woodDark, 1.1, 2.2, 0.1, 0, 1.65, d / 2 + 0.05);
    box(group, materials.stone, 1.5, 0.18, 0.8, 0, 0.09, d / 2 + 0.45);
    const chapelWindowMat = new THREE.MeshBasicMaterial({ map: tex.windowLit });
    windowMaterials.push(chapelWindowMat);
    const win = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 1.45), chapelWindowMat);
    win.position.set(0, 4.55, d / 2 + 0.14);
    group.add(win);
    box(group, materials.beam, 0.95, 1.6, 0.07, 0, 4.55, d / 2 + 0.03);
    // Side windows, dimmer
    [-1, 1].forEach(function (sx) {
      [-1.6, 1.2].forEach(function (wz) {
        const side = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 1.25), chapelWindowMat);
        side.position.set(sx * (w / 2 + 0.13), 2.5, wz);
        side.rotation.y = sx * Math.PI / 2;
        group.add(side);
      });
    });
    // Bell tower over the front gable, with cross
    box(group, materials.stone, 1.35, 2.6, 1.35, 0, 0.55 + wallH + 1.15, d / 2 - 0.75);
    const bellOpening = new THREE.Mesh(
      new THREE.PlaneGeometry(0.7, 1.0),
      new THREE.MeshBasicMaterial({ color: 0x14181c })
    );
    bellOpening.position.set(0, 0.55 + wallH + 1.55, d / 2 - 0.75 + 0.72);
    group.add(bellOpening);
    const spire = new THREE.Mesh(new THREE.ConeGeometry(1.15, 1.7, 4), materials.shingles);
    spire.position.set(0, 0.55 + wallH + 3.3, d / 2 - 0.75);
    spire.rotation.y = Math.PI / 4;
    spire.castShadow = true;
    group.add(spire);
    box(group, materials.beam, 0.09, 0.85, 0.09, 0, 0.55 + wallH + 4.45, d / 2 - 0.75);
    box(group, materials.beam, 0.5, 0.09, 0.09, 0, 0.55 + wallH + 4.55, d / 2 - 0.75);
    // Lantern by the chapel door
    const lantern = new THREE.Mesh(
      new THREE.BoxGeometry(0.2, 0.28, 0.2),
      new THREE.MeshBasicMaterial({ color: 0xffb45c })
    );
    lantern.position.set(0.95, 2.4, d / 2 + 0.3);
    group.add(lantern);
    const light = new THREE.PointLight(0xffa04e, 7, 12, 2);
    light.position.set(0.95, 2.4, d / 2 + 0.75);
    group.add(light);
    lanternLights.push({ light: light, base: 7, mesh: lantern });

    scene.add(group);
    colliders.push({ type: "box", x: x, z: z, hw: w / 2 + 0.3, hd: d / 2 + 0.15, rotY: obj.rotY || 0 });

    // Small graveyard beside the chapel
    const yard = new THREE.Group();
    const yardOff = W.rotOffset(5.8, -1.2, obj.rotY || 0);
    const yardX = x + yardOff[0], yardZ = z + yardOff[1];
    yard.position.set(5.8, heightAt(yardX, yardZ) - heightAt(x, z), -1.2);
    yard.rotation.y = -0.15;
    for (let i = 0; i < 7; i++) {
      const gx = Game.rand(-1.8, 1.8);
      const gz = Game.rand(-2.4, 2.4);
      const gy = heightAt(yardX + gx, yardZ + gz) - heightAt(yardX, yardZ);
      const stone = box(yard, i % 2 ? materials.rock : materials.rockDark,
        0.55, Game.rand(0.7, 1.05), 0.14, gx, gy + 0.4, gz, Game.rand(-0.25, 0.25));
      stone.rotation.z = Game.rand(-0.14, 0.14);
      stone.rotation.x = Game.rand(-0.1, 0.1);
    }
    group.add(yard);
    return group;
  }



  Game.defineModel("chapel", {
    label: "Chapel", category: "Buildings",
    labRadius: 17, labTargetY: 3,
    build: buildChapel,
  });
})();
