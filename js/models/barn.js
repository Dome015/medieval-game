// Wooden barn with thatch roof and hay bales.
// Built in isolation first (dev/model-lab.html), always textured.
// Registered as model type(s): barn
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

  function buildBarn(scene, obj) {
    const group = new THREE.Group();
    const x = obj.x, z = obj.z;
    group.position.set(x, heightAt(x, z), z);
    group.rotation.y = obj.rotY || 0;
    const w = 7, d = 5, wallH = 3.1, roofH = 2.5;
    box(group, materials.stone, w + 0.35, 1.0, d + 0.35, 0, 0.14, 0);
    box(group, materials.stone, w + 0.42, 0.15, d + 0.42, 0, 0.6, 0);
    box(group, Game.makeMaterial({ map: clonedTexture(tex.woodPlanks, 3, 1) }),
      w, wallH, d, 0, 0.45 + wallH / 2, 0);
    // Corner posts and a mid rail tying the plank walls together.
    [-1, 1].forEach(function (sx) {
      [-1, 1].forEach(function (sz) {
        box(group, materials.beam, 0.24, wallH, 0.24,
          sx * (w / 2 - 0.03), 0.45 + wallH / 2, sz * (d / 2 - 0.03));
      });
      box(group, materials.beam, 0.12, 0.18, d + 0.08, sx * (w / 2 + 0.02), 1.9, 0);
      box(group, materials.beam, 0.12, 0.18, d + 0.08, sx * (w / 2 + 0.02), 0.72, 0);
    });
    const barnRidge = Game.rand(-0.45, 0.45);
    solidRoof(group, materials.thatch, materials.wood,
      w, d, 0.45 + wallH, roofH, barnRidge, 0.45);
    // Big double doors in a heavy frame: posts, lintel, threshold,
    // ledges + diagonal braces + hinge straps on each leaf.
    [-1.78, 1.78].forEach(function (dx) {
      box(group, materials.beam, 0.26, 2.95, 0.26, dx, 1.9, d / 2 + 0.04);
    });
    box(group, materials.beam, 3.85, 0.28, 0.28, 0, 3.42, d / 2 + 0.04);
    box(group, materials.stone, 3.9, 0.22, 0.9, 0, 0.32, d / 2 + 0.4);
    [-0.85, 0.85].forEach(function (dx) {
      box(group, materials.woodDark, 1.65, 2.75, 0.14, dx, 1.82, d / 2 + 0.03);
      [0.75, 1.82, 2.9].forEach(function (ly) {
        box(group, materials.beam, 1.55, 0.18, 0.06, dx, ly, d / 2 + 0.12);
      });
      const brace = box(group, materials.beam, 0.17, 2.6, 0.06, dx, 1.82, d / 2 + 0.13);
      brace.rotation.z = dx > 0 ? 0.58 : -0.58;
      [1.0, 2.65].forEach(function (hy) {
        box(group, materials.beam, 0.55, 0.09, 0.05,
          dx + (dx > 0 ? 0.55 : -0.55), hy, d / 2 + 0.14);
      });
    });
    box(group, materials.beam, 0.14, 2.75, 0.1, 0, 1.82, d / 2 + 0.1);
    // Hay loft hatch, framed and seated in the gable.
    box(group, materials.beam, 1.24, 1.24, 0.16, 0, 0.45 + wallH + 0.85, d / 2 + 0.02);
    box(group, materials.woodDark, 1.0, 1.0, 0.12, 0, 0.45 + wallH + 0.85, d / 2 + 0.06);
    const hatchBrace = box(group, materials.beam, 0.13, 1.3, 0.05,
      0, 0.45 + wallH + 0.85, d / 2 + 0.14);
    hatchBrace.rotation.z = 0.7;
    box(group, materials.beam, 1.35, 0.12, 0.3, 0, 0.45 + wallH + 0.18, d / 2 + 0.08);
    // Hay bales beside the barn
    [[-4.6, 1.5], [-4.2, 3.1], [4.4, 2.2]].forEach(function (pos) {
      // Round bale: squashed cylinder sunk slightly into the ground,
      // with twine bands wrapped around it.
      const baleMat = Game.makeMaterial({ map: tex.thatch, color: 0xcbb27e });
      const bale = cylinder(group, baleMat, 0.62, 0.62, 0.95, 10, pos[0], 0.56, pos[1]);
      bale.rotation.z = Math.PI / 2;
      bale.scale.set(1, 1, 0.92);
      [-0.28, 0.28].forEach(function (off) {
        const band = new THREE.Mesh(new THREE.TorusGeometry(0.6, 0.035, 5, 14), materials.beam);
        band.position.set(pos[0] + off, 0.56, pos[1]);
        band.rotation.y = Math.PI / 2;
        band.scale.set(1, 0.94, 1);
        group.add(band);
      });
    });
    // Loose hay pile spilling by the doors.
    const pile = new THREE.Mesh(new THREE.ConeGeometry(0.95, 0.75, 8),
      Game.makeMaterial({ map: tex.thatch, color: 0xd3b678 }));
    pile.position.set(2.6, 0.3, d / 2 + 1.0);
    pile.scale.set(1.25, 1, 1);
    pile.castShadow = true;
    group.add(pile);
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
