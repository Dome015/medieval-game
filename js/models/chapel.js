// Stone chapel with bell tower, buttresses and graveyard.
// Built in isolation first (dev/model-lab.html), always textured.
// Registered as model type(s): chapel
(function () {
  "use strict";
  const W = Game.W;
  const { box, cylinder, prismGeometry, materials, heightAt, roadX,
    colliders, lanternLights, windowMaterials, clonedTexture, addSmoke } = W;
  const tex = Game.textures;


  // Solid roof assembly: the prism shell alone leaves see-through
  // slots at the gable/eave junctions and a paper-thin eave edge.
  // This closes every gap: extruded gables that meet the slopes,
  // a dark underside, fascia boards along the eaves, barge boards
  // along the gable slopes, a ridge beam and wall top plates.
  function solidRoof(group, roofMat, gableMat, w, d, topY, roofH, ridge, overhang) {
    const roofW = w + overhang * 2;
    const roofD = d + overhang * 2;
    const roof = new THREE.Mesh(prismGeometry(roofW, roofH, roofD, ridge), roofMat);
    roof.position.y = topY;
    roof.castShadow = true;
    roof.receiveShadow = true;
    group.add(roof);
    // Underside, slightly inset and lower, so looking up at the
    // eaves shows dark timber instead of through the building.
    const underside = new THREE.Mesh(
      prismGeometry(roofW - 0.1, roofH - 0.16, roofD - 0.1, ridge),
      Game.makeMaterial({ map: tex.woodPlanks, color: 0x6b5a44, side: THREE.DoubleSide })
    );
    underside.position.y = topY - 0.03;
    group.add(underside);
    // Gables: solid extrusions from wall face into the roof volume,
    // tall enough to meet the slopes with no slot at the ridge.
    const gableShape = new THREE.Shape();
    gableShape.moveTo(-w / 2 - 0.04, -0.05);
    gableShape.lineTo(w / 2 + 0.04, -0.05);
    gableShape.lineTo(ridge, roofH + 0.04);
    gableShape.closePath();
    [-1, 1].forEach(function (sz) {
      const gable = new THREE.Mesh(
        new THREE.ExtrudeGeometry(gableShape, { depth: 0.22, bevelEnabled: false }),
        gableMat
      );
      gable.position.set(0, topY, sz > 0 ? d / 2 - 0.22 : -d / 2);
      gable.castShadow = true;
      gable.receiveShadow = true;
      group.add(gable);
      // Barge boards following both gable slopes, capping the
      // roof edge where it overhangs the gable.
      [-1, 1].forEach(function (sx) {
        const ex = sx * (roofW / 2);
        const dx = ridge - ex;
        const dy = roofH;
        const len = Math.hypot(dx, dy) + 0.15;
        const barge = box(group, materials.beam, len, 0.2, 0.13,
          (ex + ridge) / 2, topY + roofH / 2, sz * (roofD / 2 - 0.04));
        barge.rotation.z = Math.atan2(dy, dx);
      });
    });
    // Fascia boards along both eaves: gives the roof edge real
    // thickness and closes the wall/roof junction.
    [-1, 1].forEach(function (sx) {
      box(group, materials.beam, 0.15, 0.24, roofD,
        sx * (roofW / 2 - 0.05), topY + 0.03, 0);
      // Wall top plate under the eave.
      box(group, materials.beam, 0.18, 0.18, d + 0.1,
        sx * (w / 2 + 0.01), topY - 0.1, 0);
    });
    [-1, 1].forEach(function (sz) {
      box(group, materials.beam, w + 0.1, 0.18, 0.18,
        0, topY - 0.1, sz * (d / 2 + 0.01));
    });
    // Ridge beam capping the peak.
    box(group, materials.beam, 0.22, 0.18, roofD + 0.05, ridge, topY + roofH + 0.02, 0);
    return roof;
  }

  function buildChapel(scene, obj) {
    const group = new THREE.Group();
    const x = obj.x, z = obj.z;
    group.position.set(x, heightAt(x, z), z);
    group.rotation.y = obj.rotY || 0;
    const w = 4.6, d = 7, wallH = 3.6, roofH = 3.0;

    box(group, materials.stone, w + 0.45, 1.1, d + 0.45, 0, 0.18, 0);
    box(group, materials.stone, w + 0.52, 0.16, d + 0.52, 0, 0.68, 0);
    box(group, materials.stone, w, wallH, d, 0, 0.55 + wallH / 2, 0);
    // Corner pilasters tying walls to foundation and top plate.
    [-1, 1].forEach(function (sx) {
      [-1, 1].forEach(function (sz) {
        box(group, materials.stone, 0.42, wallH, 0.42,
          sx * (w / 2 - 0.05), 0.55 + wallH / 2, sz * (d / 2 - 0.05));
      });
    });
    const chapelRidge = Game.rand(-0.3, 0.3);
    solidRoof(group, materials.shingles, materials.gable,
      w, d, 0.55 + wallH, roofH, chapelRidge, 0.4);
    // Buttresses: stepped, tapered masses grown out of the wall —
    // deep base sunk into the foundation, narrower upper stage and
    // a sloped cap, all overlapping the wall so nothing detaches.
    [-1, 1].forEach(function (sx) {
      [-2.2, 0, 2.2].forEach(function (bz) {
        box(group, materials.stone, 0.85, 1.5, 0.85, sx * (w / 2 + 0.18), 0.55, bz);
        box(group, materials.stone, 0.68, 1.3, 0.72, sx * (w / 2 + 0.12), 1.85, bz);
        const cap = box(group, materials.stone, 0.85, 0.18, 0.8,
          sx * (w / 2 + 0.16), 2.58, bz);
        cap.rotation.z = sx * 0.5;
        box(group, materials.stone, 0.5, 0.9, 0.6, sx * (w / 2 + 0.05), 3.0, bz);
      });
    });
    // Door in a stone surround, steps attached to the foundation.
    [-0.68, 0.68].forEach(function (dx) {
      box(group, materials.stone, 0.26, 2.5, 0.24, dx, 1.8, d / 2 + 0.04);
    });
    box(group, materials.stone, 1.62, 0.3, 0.26, 0, 3.12, d / 2 + 0.04);
    box(group, materials.woodDark, 1.1, 2.35, 0.14, 0, 1.72, d / 2 + 0.02);
    [1.0, 1.75, 2.5].forEach(function (ly) {
      box(group, materials.beam, 1.0, 0.15, 0.05, 0, ly, d / 2 + 0.11);
    });
    box(group, materials.stone, 1.7, 0.24, 0.9, 0, 0.42, d / 2 + 0.55);
    box(group, materials.stone, 1.95, 0.2, 1.25, 0, 0.16, d / 2 + 0.75);
    const chapelWindowMat = new THREE.MeshBasicMaterial({ map: tex.windowLit });
    windowMaterials.push(chapelWindowMat);
    // Tall window above the door, framed with depth and a sill.
    box(group, materials.stone, 1.0, 1.7, 0.2, 0, 4.55, d / 2 + 0.02);
    const win = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 1.45), chapelWindowMat);
    win.position.set(0, 4.55, d / 2 + 0.13);
    group.add(win);
    box(group, materials.stone, 1.15, 0.14, 0.3, 0, 3.66, d / 2 + 0.06);
    box(group, materials.beam, 0.06, 1.45, 0.04, 0, 4.55, d / 2 + 0.15);
    // Side windows, framed and seated into the wall.
    [-1, 1].forEach(function (sx) {
      [-1.6, 1.2].forEach(function (wz) {
        box(group, materials.stone, 0.2, 1.5, 0.85, sx * (w / 2 + 0.02), 2.5, wz);
        const side = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 1.25), chapelWindowMat);
        side.position.set(sx * (w / 2 + 0.13), 2.5, wz);
        side.rotation.y = sx * Math.PI / 2;
        group.add(side);
        box(group, materials.stone, 0.3, 0.13, 1.0, sx * (w / 2 + 0.06), 1.7, wz);
        box(group, materials.beam, 0.04, 1.25, 0.06, sx * (w / 2 + 0.15), 2.5, wz);
      });
    });
    // Bell tower over the front gable: a flared skirt merges it
    // into the roof slopes, corner pilasters, framed bell opening
    // with an actual bell, eave slab under the spire.
    const towerZ = d / 2 - 0.75;
    const skirt = cylinder(group, materials.stone, 0.95, 1.55, 1.1, 4,
      0, 0.55 + wallH + 0.35, towerZ);
    skirt.rotation.y = Math.PI / 4;
    box(group, materials.stone, 1.35, 2.6, 1.35, 0, 0.55 + wallH + 1.15, towerZ);
    [-1, 1].forEach(function (sx) {
      [-1, 1].forEach(function (sz) {
        box(group, materials.stone, 0.24, 2.6, 0.24,
          sx * 0.62, 0.55 + wallH + 1.15, towerZ + sz * 0.62);
      });
    });
    box(group, materials.stone, 0.95, 1.3, 0.18, 0, 0.55 + wallH + 1.55, towerZ + 0.62);
    const bellOpening = new THREE.Mesh(
      new THREE.PlaneGeometry(0.7, 1.05),
      new THREE.MeshBasicMaterial({ color: 0x14181c })
    );
    bellOpening.position.set(0, 0.55 + wallH + 1.55, towerZ + 0.72);
    group.add(bellOpening);
    const bell = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.55, 8), materials.beam);
    bell.position.set(0, 0.55 + wallH + 1.62, towerZ + 0.68);
    group.add(bell);
    box(group, materials.beam, 0.8, 0.1, 0.1, 0, 0.55 + wallH + 1.95, towerZ + 0.66);
    box(group, materials.stone, 1.65, 0.2, 1.65, 0, 0.55 + wallH + 2.5, towerZ);
    const spire = new THREE.Mesh(new THREE.ConeGeometry(1.25, 1.8, 4), materials.shingles);
    spire.position.set(0, 0.55 + wallH + 3.45, towerZ);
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
    box(group, materials.beam, 0.07, 0.07, 0.44, 0.95, 2.62, d / 2 + 0.12);
    box(group, materials.beam, 0.28, 0.06, 0.28, 0.95, 2.57, d / 2 + 0.3);
    box(group, materials.beam, 0.26, 0.05, 0.26, 0.95, 2.23, d / 2 + 0.3);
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
      // Gravestone on a sunk plinth with a dirt mound, so it sits
      // in the slope instead of floating or clipping through it.
      const stoneH = Game.rand(0.7, 1.05);
      const rot = Game.rand(-0.25, 0.25);
      box(yard, materials.rockDark, 0.72, 0.3, 0.4, gx, gy + 0.02, gz, rot);
      const mound = new THREE.Mesh(new THREE.SphereGeometry(0.55, 7, 5), materials.rockDark);
      mound.position.set(gx, gy - 0.32, gz + 0.55);
      mound.scale.set(0.85, 0.55, 1.5);
      mound.rotation.y = rot;
      yard.add(mound);
      const stone = box(yard, i % 2 ? materials.rock : materials.rockDark,
        0.55, stoneH, 0.15, gx, gy + stoneH / 2 + 0.08, gz, rot);
      stone.rotation.z = Game.rand(-0.1, 0.1);
      stone.rotation.x = Game.rand(-0.07, 0.07);
      box(yard, i % 2 ? materials.rockDark : materials.rock,
        0.62, 0.12, 0.2, gx, gy + stoneH + 0.12, gz, rot);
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
