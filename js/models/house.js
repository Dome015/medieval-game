// Timber-framed house (thatch or shingle roof, lit or dark windows).
// Built in isolation first (dev/model-lab.html), always textured.
// Registered as model type(s): house
(function () {
  "use strict";
  const W = Game.W;
  const { box, cylinder, prismGeometry, materials, heightAt, roadX,
    colliders, lanternLights, windowMaterials, clonedTexture, addSmoke } = W;
  const tex = Game.textures;

  function buildHouse(scene, spec) {
    const group = new THREE.Group();
    const groundY = heightAt(spec.x, spec.z);
    group.position.set(spec.x, groundY, spec.z);
    group.rotation.y = spec.rotY;
    group.rotation.z = Game.rand(-0.014, 0.014); // settled, slightly crooked
    group.scale.set(Game.rand(0.96, 1.05), Game.rand(0.94, 1.09), Game.rand(0.96, 1.05));
    const { w, d, wallH, roofH } = spec;
    const ridgeOffset = Game.rand(-0.38, 0.38);

    // Stone foundation, plaster walls.
    box(group, materials.stone, w + 0.25, 0.7, d + 0.25, 0, 0.35, 0);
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

    // Roof with overhang, plus plaster gable ends.
    const roof = new THREE.Mesh(
      prismGeometry(w + 0.9, roofH, d + 0.9, ridgeOffset),
      spec.roof === "thatch" ? materials.thatch : materials.shingles
    );
    roof.rotation.z = Game.rand(-0.02, 0.02);
    roof.position.y = 0.55 + wallH;
    roof.castShadow = true;
    roof.receiveShadow = true;
    group.add(roof);

    const gableShape = new THREE.Shape();
    gableShape.moveTo(-w / 2, 0);
    gableShape.lineTo(w / 2, 0);
    gableShape.lineTo(ridgeOffset, roofH - 0.08);
    gableShape.closePath();
    [-1, 1].forEach(function (sz) {
      const gable = new THREE.Mesh(new THREE.ShapeGeometry(gableShape), materials.gable);
      gable.position.set(0, 0.55 + wallH, sz * (d / 2 - 0.01));
      if (sz < 0) gable.rotation.y = Math.PI;
      gable.castShadow = true;
      group.add(gable);
    });

    // Door, step, and a lantern beside it on lit houses.
    const door = box(group, materials.woodDark, 0.98, 1.95, 0.1, 0, 1.5, d / 2 + 0.04);
    door.material = materials.woodDark;
    box(group, materials.beam, 1.18, 0.16, 0.14, 0, 2.55, d / 2 + 0.05);
    box(group, materials.stone, 1.3, 0.18, 0.7, 0, 0.09, d / 2 + 0.42);
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.055, 6, 5), materials.beam);
    knob.position.set(0.34, 1.5, d / 2 + 0.13);
    group.add(knob);

    // Windows: two on the front, one on each side.
    const windowMat = new THREE.MeshBasicMaterial({
      map: spec.lit ? tex.windowLit : tex.windowDark,
    });
    if (spec.lit) windowMaterials.push(windowMat);
    function addWindow(x, y, z, rotY) {
      const frame = box(group, materials.beam, 0.78, 0.92, 0.08, x, y, z, rotY);
      frame.castShadow = false;
      const pane = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.76), windowMat);
      const out = 0.13;
      pane.position.set(
        x + Math.sin(rotY) * out,
        y,
        z + Math.cos(rotY) * out
      );
      pane.rotation.y = rotY;
      group.add(pane);
    }
    addWindow(-w * 0.3, 2.05, d / 2 + 0.03, 0);
    addWindow(w * 0.3, 2.05, d / 2 + 0.03, 0);
    addWindow(w / 2 + 0.03, 2.05, 0, Math.PI / 2);
    addWindow(-w / 2 - 0.03, 2.05, 0.6, -Math.PI / 2);

    // Chimney.
    const chimneyX = w * 0.27;
    const chimney = box(group, materials.stone, 0.62, roofH + 1.1, 0.62,
      chimneyX, 0.55 + wallH + roofH * 0.42, 0);
    chimney.rotation.z = Game.rand(-0.045, 0.045);
    box(group, materials.stone, 0.8, 0.18, 0.8,
      chimneyX, 0.55 + wallH + roofH * 0.42 + (roofH + 1.1) / 2, 0);

    if (spec.lit) {
      // Warm lantern glow by the door.
      const lantern = new THREE.Mesh(
        new THREE.BoxGeometry(0.2, 0.28, 0.2),
        new THREE.MeshBasicMaterial({ color: 0xffb45c })
      );
      lantern.position.set(0.85, 2.3, d / 2 + 0.28);
      group.add(lantern);
      box(group, materials.beam, 0.06, 0.06, 0.34, 0.85, 2.5, d / 2 + 0.14);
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
