// Timber-framed house (thatch or shingle roof, lit or dark windows).
// Built in isolation first (dev/model-lab.html), always textured.
// Registered as model type(s): house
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

  function buildHouse(scene, spec) {
    const group = new THREE.Group();
    const groundY = heightAt(spec.x, spec.z);
    group.position.set(spec.x, groundY, spec.z);
    group.rotation.y = spec.rotY;
    group.rotation.z = Game.rand(-0.014, 0.014); // settled, slightly crooked
    group.scale.set(Game.rand(0.96, 1.05), Game.rand(0.94, 1.09), Game.rand(0.96, 1.05));
    const { w, d, wallH, roofH } = spec;
    const ridgeOffset = Game.rand(-0.38, 0.38);

    // Stone foundation (sunk into the ground so slopes never expose
    // a floating edge), a foundation trim ledge, plaster walls.
    box(group, materials.stone, w + 0.35, 1.1, d + 0.35, 0, 0.18, 0);
    box(group, materials.stone, w + 0.42, 0.16, d + 0.42, 0, 0.68, 0);
    box(group, materials.plaster, w, wallH, d, 0, 0.55 + wallH / 2, 0);

    // Timber framing: corner posts, top/bottom rails, front studs.
    const beamY0 = 0.62;
    const beamY1 = 0.55 + wallH - 0.08;
    [-1, 1].forEach(function (sx) {
      [-1, 1].forEach(function (sz) {
        box(group, materials.beam, 0.2, wallH, 0.2,
          sx * (w / 2 - 0.02), 0.55 + wallH / 2, sz * (d / 2 - 0.02));
      });
    });
    [-1, 1].forEach(function (sz) {
      box(group, materials.beam, w + 0.06, 0.18, 0.1, 0, beamY0, sz * (d / 2 + 0.02));
      box(group, materials.beam, w + 0.06, 0.18, 0.1, 0, beamY1, sz * (d / 2 + 0.02));
      [-0.33, 0, 0.33].forEach(function (fx) {
        if (sz > 0 && fx === 0) return; // door sits in the middle of the front
        box(group, materials.beam, 0.15, wallH, 0.08,
          fx * w, 0.55 + wallH / 2, sz * (d / 2 + 0.02));
      });
    });

    [-1, 1].forEach(function (sx) {
      box(group, materials.beam, 0.1, 0.18, d + 0.06, sx * (w / 2 + 0.02), beamY0, 0);
      box(group, materials.beam, 0.1, 0.18, d + 0.06, sx * (w / 2 + 0.02), beamY1, 0);
      [-0.28, 0.28].forEach(function (fz) {
        box(group, materials.beam, 0.08, wallH, 0.15,
          sx * (w / 2 + 0.02), 0.55 + wallH / 2, fz * d);
      });
    });

    // Solid roof: closed gables, underside, fascia/barge boards.
    solidRoof(group,
      spec.roof === "thatch" ? materials.thatch : materials.shingles,
      materials.gable, w, d, 0.55 + wallH, roofH, ridgeOffset, 0.45);

    // Door seated in a timber frame, with ledges, hinges and
    // two stone steps attached to the foundation.
    [-0.58, 0.58].forEach(function (dx) {
      box(group, materials.beam, 0.18, 2.15, 0.2, dx, 1.55, d / 2 + 0.03);
    });
    box(group, materials.beam, 1.34, 0.2, 0.22, 0, 2.68, d / 2 + 0.03);
    box(group, materials.woodDark, 0.98, 2.05, 0.12, 0, 1.55, d / 2 + 0.02);
    [0.85, 1.55, 2.25].forEach(function (ly) {
      box(group, materials.beam, 0.9, 0.14, 0.05, 0, ly, d / 2 + 0.1);
    });
    [1.05, 2.05].forEach(function (hy) {
      box(group, materials.beam, 0.3, 0.07, 0.04, -0.32, hy, d / 2 + 0.11);
    });
    box(group, materials.stone, 1.5, 0.22, 0.85, 0, 0.42, d / 2 + 0.5);
    box(group, materials.stone, 1.7, 0.2, 1.15, 0, 0.16, d / 2 + 0.68);
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.055, 6, 5), materials.beam);
    knob.position.set(0.34, 1.5, d / 2 + 0.13);
    group.add(knob);

    // Windows: two on the front, one on each side.
    const windowMat = new THREE.MeshBasicMaterial({
      map: spec.lit ? tex.windowLit : tex.windowDark,
    });
    if (spec.lit) windowMaterials.push(windowMat);
    function addWindow(x, y, z, rotY) {
      // Frame with real depth, half-seated into the wall; pane set
      // into the frame (no floating plane, no z-fighting), sill and
      // lintel attached, mullion cross in front of the pane.
      const frame = box(group, materials.beam, 0.82, 0.96, 0.18, x, y, z, rotY);
      frame.castShadow = false;
      const nx = Math.sin(rotY), nz = Math.cos(rotY);
      const pane = new THREE.Mesh(new THREE.PlaneGeometry(0.64, 0.78), windowMat);
      pane.position.set(x + nx * 0.1, y, z + nz * 0.1);
      pane.rotation.y = rotY;
      group.add(pane);
      const sill = box(group, materials.beam, 0.98, 0.11, 0.26,
        x + nx * 0.05, y - 0.54, z + nz * 0.05, rotY);
      sill.castShadow = false;
      box(group, materials.beam, 0.94, 0.13, 0.2,
        x + nx * 0.03, y + 0.55, z + nz * 0.03, rotY);
      box(group, materials.beam, 0.05, 0.78, 0.04,
        x + nx * 0.12, y, z + nz * 0.12, rotY);
      box(group, materials.beam, 0.64, 0.05, 0.04,
        x + nx * 0.12, y, z + nz * 0.12, rotY);
    }
    addWindow(-w * 0.3, 2.05, d / 2 + 0.03, 0);
    addWindow(w * 0.3, 2.05, d / 2 + 0.03, 0);
    addWindow(w / 2 + 0.03, 2.05, 0, Math.PI / 2);
    addWindow(-w / 2 - 0.03, 2.05, 0.6, -Math.PI / 2);

    // Chimney, with a stone flashing collar where it pierces the
    // roof slope and a cap slab on top.
    const chimneyX = w * 0.27;
    const chimney = box(group, materials.stone, 0.62, roofH + 1.1, 0.62,
      chimneyX, 0.55 + wallH + roofH * 0.42, 0);
    chimney.rotation.z = Game.rand(-0.03, 0.03);
    const slopeT = (chimneyX - ridgeOffset) / (w / 2 + 0.45 - ridgeOffset);
    const pierceY = 0.55 + wallH + roofH * (1 - Math.max(0, slopeT));
    const flashing = box(group, materials.stone, 0.95, 0.2, 0.95,
      chimneyX, pierceY + 0.02, 0);
    flashing.rotation.z = -Math.atan2(roofH, w / 2 + 0.45 - ridgeOffset);
    box(group, materials.stone, 0.84, 0.18, 0.84,
      chimneyX, 0.55 + wallH + roofH * 0.42 + (roofH + 1.1) / 2, 0);
    box(group, materials.stone, 0.5, 0.22, 0.5,
      chimneyX, 0.55 + wallH + roofH * 0.42 + (roofH + 1.1) / 2 + 0.18, 0);

    if (spec.lit) {
      // Warm lantern glow by the door.
      const lantern = new THREE.Mesh(
        new THREE.BoxGeometry(0.2, 0.28, 0.2),
        new THREE.MeshBasicMaterial({ color: 0xffb45c })
      );
      lantern.position.set(0.85, 2.3, d / 2 + 0.28);
      group.add(lantern);
      // Bracket arm anchored to the wall, cap and base on the lantern.
      box(group, materials.beam, 0.07, 0.07, 0.42, 0.85, 2.52, d / 2 + 0.12);
      box(group, materials.beam, 0.07, 0.3, 0.07, 0.85, 2.4, d / 2 + 0.02);
      box(group, materials.beam, 0.28, 0.06, 0.28, 0.85, 2.47, d / 2 + 0.28);
      box(group, materials.beam, 0.26, 0.05, 0.26, 0.85, 2.13, d / 2 + 0.28);
      const light = new THREE.PointLight(0xffa04e, 7, 12, 2);
      light.position.set(0.85, 2.3, d / 2 + 0.7);
      group.add(light);
      lanternLights.push({ light: light, base: 7, mesh: lantern });
    }

    scene.add(group);
    colliders.push({
      type: "box", x: spec.x, z: spec.z,
      hw: w / 2 + 0.15, hd: d / 2 + 0.15, rotY: spec.rotY,
    });

    // Where the smoke comes out, in world space.
    if (spec.lit && !W.editorMode) {
      const local = new THREE.Vector3(
        chimneyX,
        0.55 + wallH + roofH * 0.42 + (roofH + 1.1) / 2 + 0.15,
        0
      );
      local.applyAxisAngle(new THREE.Vector3(0, 1, 0), spec.rotY);
      addSmoke(scene, spec.x + local.x, groundY + local.y, spec.z + local.z);
    }
    return group;
  }


  Game.defineModel("house", {
    label: "House",
    category: "Buildings",
    labRadius: 14, labTargetY: 2.2,
    defaults: { w: 6, d: 5, wallH: 3, roofH: 2.4, roof: "thatch", lit: true },
    fields: [
      { key: "roof", label: "Roof", type: "select", options: ["thatch", "shingles"] },
      { key: "lit", label: "Lit windows", type: "checkbox" },
      { key: "w", label: "Width", type: "number", min: 3.5, max: 10, step: 0.1 },
      { key: "d", label: "Depth", type: "number", min: 3.5, max: 9, step: 0.1 },
      { key: "wallH", label: "Wall height", type: "number", min: 2.2, max: 5, step: 0.1 },
      { key: "roofH", label: "Roof height", type: "number", min: 1.4, max: 4.5, step: 0.1 },
    ],
    build: function (scene, obj) {
      const spec = Object.assign({}, obj.params, {
        x: obj.x, z: obj.z, rotY: obj.rotY || 0,
      });
      return buildHouse(scene, spec);
    },
  });
})();
