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
    // Canvas tent
    const tent = new THREE.Mesh(prismGeometry(2.7, 1.8, 3.1), materials.canvas);
    tent.position.set(-1.6, 0.02, -1.2);
    tent.castShadow = true;
    group.add(tent);
    const mouthShape = new THREE.Shape();
    mouthShape.moveTo(-0.55, 0);
    mouthShape.lineTo(0.55, 0);
    mouthShape.lineTo(0, 1.25);
    mouthShape.closePath();
    const tentMouth = new THREE.Mesh(
      new THREE.ShapeGeometry(mouthShape),
      new THREE.MeshBasicMaterial({ color: 0x191d1a })
    );
    tentMouth.position.set(-1.6, 0.04, 0.38);
    group.add(tentMouth);
    const tentBack = new THREE.Mesh(
      new THREE.ShapeGeometry(mouthShape), materials.canvas
    );
    tentBack.scale.set(2.45, 1.42, 1);
    tentBack.position.set(-1.6, 0.02, -2.72);
    tentBack.rotation.y = Math.PI;
    group.add(tentBack);
    const ridgePole = cylinder(group, materials.bark, 0.045, 0.045, 3.5, 5, -1.6, 1.86, -1.2);
    ridgePole.rotation.x = Math.PI / 2;
    [-2.85, 0.45].forEach(function (pz) {
      cylinder(group, materials.bark, 0.05, 0.06, 1.95, 5, -1.6, 0.95, pz);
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
    [[0.2, 2.3, 0.4], [2.6, 0.1, 1.2]].forEach(function (pos) {
      const seat = cylinder(group, materials.bark, 0.24, 0.24, 1.7, 7, pos[0], 0.24, pos[1]);
      seat.rotation.z = Math.PI / 2;
      seat.rotation.y = pos[2];
    });
    cylinder(group, materials.bark, 0.34, 0.4, 0.55, 8, -0.4, 0.28, 2.2);
    const axeHandle = cylinder(group, materials.woodDark, 0.035, 0.045, 0.85, 5, -0.28, 0.85, 2.2);
    axeHandle.rotation.z = -0.5;
    box(group, materials.rockDark, 0.3, 0.16, 0.05, -0.48, 0.62, 2.2);
    for (let row = 0; row < 3; row++) {
      for (let i = 0; i < 4; i++) {
        const log = cylinder(group, materials.bark, 0.12, 0.12, 1.15, 6,
          2.9, 0.14 + row * 0.23, -1.9 + i * 0.27 + (row % 2) * 0.12);
        log.rotation.z = Math.PI / 2;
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
