// Woodcutter camp: canvas tent, particle campfire, log seats, wood pile.
// Built in isolation first (dev/model-lab.html), always textured.
// Registered as model type(s): camp
(function () {
  "use strict";
  const W = Game.W;
  const { box, cylinder, prismGeometry, materials, heightAt, roadX,
    colliders, lanternLights, windowMaterials, clonedTexture, addSmoke } = W;
  const tex = Game.textures;

  function buildCamp(scene, obj) {
    const group = new THREE.Group();
    const x = obj.x, z = obj.z;
    group.position.set(x, heightAt(x, z), z);
    group.rotation.y = obj.rotY || 0;
    // Canvas tent: two sloped panels meeting at the ridge pole,
    // closed triangular ends, groundsheet, guy ropes to pegs.
    // Nothing floats and there are no open gaps at the ends.
    const tentGroup = new THREE.Group();
    tentGroup.position.set(-1.6, 0, -1.2);
    group.add(tentGroup);
    const groundsheet = box(tentGroup, materials.sackDark, 2.95, 0.07, 3.45, 0, 0.035, 0);
    groundsheet.receiveShadow = true;
    const slopeLen = 2.28;
    const slopeAngle = Math.atan2(1.78, 1.38);
    [-1, 1].forEach(function (sx) {
      const panel = box(tentGroup, materials.canvas, slopeLen, 0.07, 3.25,
        sx * 0.69, 0.96, 0);
      panel.rotation.z = sx * -slopeAngle;
      // Seam strip running down the panel, seated on its surface.
      const seam = box(tentGroup, materials.sackDark, slopeLen * 0.96, 0.03, 0.09,
        sx * 0.69, 0.99, sx * 0.8);
      seam.rotation.z = sx * -slopeAngle;
      // Eave pole along the bottom edge of each panel.
      const eave = cylinder(tentGroup, materials.bark, 0.04, 0.04, 3.3, 5,
        sx * 1.38, 0.1, 0);
      eave.rotation.x = Math.PI / 2;
    });
    // End triangles: back fully closed; front closed with a dark
    // doorway slit and one flap tied open.
    function endTriangle(zPos, flip) {
      const shape = new THREE.Shape();
      shape.moveTo(-1.38, 0.02);
      shape.lineTo(1.38, 0.02);
      shape.lineTo(0, 1.86);
      shape.closePath();
      const mesh = new THREE.Mesh(new THREE.ShapeGeometry(shape), materials.canvas);
      mesh.position.set(0, 0, zPos);
      if (flip) mesh.rotation.y = Math.PI;
      mesh.castShadow = true;
      tentGroup.add(mesh);
      return mesh;
    }
    endTriangle(-1.6, true);
    endTriangle(1.6, false);
    const doorShape = new THREE.Shape();
    doorShape.moveTo(-0.42, 0.02);
    doorShape.lineTo(0.42, 0.02);
    doorShape.lineTo(0, 1.3);
    doorShape.closePath();
    const doorway = new THREE.Mesh(new THREE.ShapeGeometry(doorShape),
      new THREE.MeshBasicMaterial({ color: 0x141816 }));
    doorway.position.set(0, 0, 1.63);
    tentGroup.add(doorway);
    const flap = box(tentGroup, materials.canvas, 0.62, 1.28, 0.05, 0.52, 0.66, 1.72);
    flap.rotation.y = 0.85;
    flap.rotation.z = 0.18;
    // Ridge pole with capped ends, end poles seated in the ground.
    const ridgePole = cylinder(tentGroup, materials.bark, 0.045, 0.045, 3.6, 5, 0, 1.88, 0);
    ridgePole.rotation.x = Math.PI / 2;
    [-1.78, 1.78].forEach(function (pz) {
      const cap = new THREE.Mesh(new THREE.SphereGeometry(0.085, 6, 5), materials.beam);
      cap.position.set(0, 1.88, pz);
      cap.castShadow = true;
      tentGroup.add(cap);
      cylinder(tentGroup, materials.bark, 0.05, 0.065, 1.98, 5, 0, 0.95, pz * 0.92);
    });
    // Guy ropes from eave corners down to pegs.
    [[-1.38, -1.55], [1.38, -1.55], [-1.38, 1.55], [1.38, 1.55]].forEach(function (corner) {
      const pegX = corner[0] * 1.45;
      const pegZ = corner[1] * 1.22;
      const from = new THREE.Vector3(corner[0], 0.32, corner[1]);
      const to = new THREE.Vector3(pegX, 0.05, pegZ);
      const dir = to.clone().sub(from);
      const rope = new THREE.Mesh(
        new THREE.CylinderGeometry(0.016, 0.016, dir.length(), 4),
        materials.sackDark);
      rope.position.copy(from).addScaledVector(dir, 0.5);
      rope.quaternion.setFromUnitVectors(
        new THREE.Vector3(0, 1, 0), dir.normalize());
      tentGroup.add(rope);
      const peg = box(tentGroup, materials.beam, 0.07, 0.34, 0.07, pegX, 0.1, pegZ);
      peg.rotation.z = corner[0] > 0 ? -0.4 : 0.4;
    });
    // Campfire: stone ring, logs, animated flames, warm light
    const fire = new THREE.Group();
    fire.position.set(1.3, 0, 0.9);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const stone = new THREE.Mesh(new THREE.DodecahedronGeometry(0.17, 0), materials.rockDark);
      stone.position.set(Math.cos(a) * 0.55, 0.1, Math.sin(a) * 0.55);
      stone.castShadow = true;
      fire.add(stone);
    }
    for (let i = 0; i < 4; i++) {
      const log = cylinder(fire, materials.bark, 0.07, 0.09, 0.85, 5, 0, 0.14, 0);
      log.rotation.z = Math.PI / 2.4;
      log.rotation.y = (i / 4) * Math.PI;
    }
    // Glowing coals nestled in the logs.
    for (let i = 0; i < 7; i++) {
      const coal = new THREE.Mesh(
        new THREE.DodecahedronGeometry(Game.rand(0.07, 0.12), 0),
        new THREE.MeshBasicMaterial({ color: i % 2 ? 0xd94f16 : 0xf07b24 })
      );
      const a = Game.rng() * Math.PI * 2;
      coal.position.set(Math.cos(a) * 0.22, 0.16, Math.sin(a) * 0.22);
      fire.add(coal);
    }
    // Particle fire: soft sprites that spawn in the logs, rise,
    // shrink and cool from pale yellow through orange to dark red.
    // Embers drift higher; a thin smoke column rises above.
    const particles = [];
    function addParticle(kind) {
      const material = new THREE.SpriteMaterial({
        map: tex.smoke,
        transparent: true,
        depthWrite: false,
        blending: kind === "smoke" ? THREE.NormalBlending : THREE.AdditiveBlending,
        opacity: 0,
      });
      const sprite = new THREE.Sprite(material);
      sprite.userData = {
        kind: kind,
        age: Game.rng(),
        life: kind === "flame" ? Game.rand(0.45, 0.85)
          : kind === "ember" ? Game.rand(1.1, 2.0) : Game.rand(2.2, 3.4),
        angle: Game.rng() * Math.PI * 2,
        radius: kind === "flame" ? Game.rand(0, 0.3) : Game.rand(0, 0.18),
        phase: Game.rng() * Math.PI * 2,
      };
      fire.add(sprite);
      particles.push(sprite);
    }
    for (let i = 0; i < 46; i++) addParticle("flame");
    for (let i = 0; i < 22; i++) addParticle("ember");
    for (let i = 0; i < 10; i++) addParticle("smoke");
    const fireLight = new THREE.PointLight(0xff8f3e, 11, 15, 2);
    fireLight.position.y = 1.0;
    fire.add(fireLight);
    group.add(fire);
    lanternLights.push({ light: fireLight, base: 11, mesh: null, flicker: true });
    particles.forEach(function (p) { W.campfireParticles.push(p); });
    // Log seats, chopping stump with axe, wood pile
    // Log seats: bark sides, pale sawn end caps, stub supports.
    const endCapMat = Game.makeMaterial({ map: tex.canvas, color: 0xd6c49c });
    function logWithCaps(parent, r, len, x, y, z, rotY) {
      const logGroup = new THREE.Group();
      logGroup.position.set(x, y, z);
      logGroup.rotation.y = rotY;
      parent.add(logGroup);
      const log = cylinder(logGroup, materials.bark, r, r, len, 8, 0, 0, 0);
      log.rotation.z = Math.PI / 2;
      [-1, 1].forEach(function (sx) {
        const cap = new THREE.Mesh(new THREE.CircleGeometry(r * 0.96, 8), endCapMat);
        cap.position.set(sx * (len / 2 + 0.005), 0, 0);
        cap.rotation.y = sx * Math.PI / 2;
        logGroup.add(cap);
        const ring = new THREE.Mesh(new THREE.RingGeometry(r * 0.45, r * 0.58, 8),
          materials.sackDark);
        ring.position.set(sx * (len / 2 + 0.01), 0, 0);
        ring.rotation.y = sx * Math.PI / 2;
        logGroup.add(ring);
      });
      return logGroup;
    }
    [[0.2, 2.3, 0.4], [2.6, 0.1, 1.2]].forEach(function (pos) {
      logWithCaps(group, 0.24, 1.7, pos[0], 0.3, pos[1], pos[2]);
      [-0.55, 0.55].forEach(function (off) {
        cylinder(group, materials.bark, 0.13, 0.15, 0.22, 6,
          pos[0] + Math.cos(pos[2]) * off, 0.1, pos[1] - Math.sin(pos[2]) * off);
      });
    });
    cylinder(group, materials.bark, 0.34, 0.42, 0.55, 8, -0.4, 0.28, 2.2);
    const stumpTop = new THREE.Mesh(new THREE.CircleGeometry(0.33, 8), endCapMat);
    stumpTop.rotation.x = -Math.PI / 2;
    stumpTop.position.set(-0.4, 0.56, 2.2);
    group.add(stumpTop);
    const axeHandle = cylinder(group, materials.woodDark, 0.035, 0.045, 0.85, 5, -0.28, 0.85, 2.2);
    axeHandle.rotation.z = -0.5;
    box(group, materials.rockDark, 0.3, 0.16, 0.05, -0.48, 0.62, 2.2);
    for (let row = 0; row < 3; row++) {
      for (let i = 0; i < 4 - (row === 2 ? 1 : 0); i++) {
        logWithCaps(group, 0.12, 1.15,
          2.9, 0.14 + row * 0.23, -1.9 + i * 0.27 + (row % 2) * 0.12, 0);
      }
    }
    scene.add(group);
    const tentOff = W.rotOffset(-1.6, -1.2, obj.rotY || 0);
    const fireOff = W.rotOffset(1.3, 0.9, obj.rotY || 0);
    colliders.push({ type: "circle", x: x + tentOff[0], z: z + tentOff[1], r: 1.7 });
    colliders.push({ type: "circle", x: x + fireOff[0], z: z + fireOff[1], r: 0.85 });
    return group;
  }



  Game.defineModel("camp", {
    label: "Woodcutter camp", category: "Landmarks",
    labRadius: 12, labTargetY: 1.1,
    build: buildCamp,
  });
})();
