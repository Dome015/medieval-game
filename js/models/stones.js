// Standing-stone circle: thick grey megaliths seated deep with
// packing stones at their feet, one fallen in the middle.
// Vertex jitter is hashed by position so shared corners move
// together — faces stay welded, no split seams.
// Built in isolation first (dev/model-lab.html), always textured.
// Registered as model type(s): stones
(function () {
  "use strict";
  const W = Game.W;
  const { materials, heightAt, colliders, clonedTexture } = W;
  const tex = Game.textures;

  // Deterministic jitter from a vertex position: coincident
  // vertices (box faces duplicate corners) get identical offsets.
  function hashJitter(x, y, z, amount) {
    const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453;
    return ((s - Math.floor(s)) - 0.5) * 2 * amount;
  }

  function stoneGeometry(w, h, d) {
    const geo = new THREE.BoxGeometry(w, h, d, 2, 4, 2);
    const pos = geo.attributes.position;
    for (let v = 0; v < pos.count; v++) {
      const vx = pos.getX(v), vy = pos.getY(v), vz = pos.getZ(v);
      const t = (vy / h) + 0.5; // 0 base, 1 top
      const taper = 1 - t * 0.22;
      const bulge = 1 + Math.sin(t * Math.PI) * 0.07;
      pos.setX(v, vx * taper * bulge + hashJitter(vx, vy, vz, 0.045));
      pos.setZ(v, vz * taper * bulge + hashJitter(vz, vx, vy, 0.04));
      if (t > 0.02 && t < 0.98) {
        pos.setY(v, vy + hashJitter(vy, vz, vx, 0.03));
      }
    }
    geo.computeVertexNormals();
    return geo;
  }

  function buildStandingStones(scene, obj) {
    const group = new THREE.Group();
    const x = obj.x, z = obj.z;
    group.position.set(x, heightAt(x, z), z);
    group.rotation.y = obj.rotY || 0;
    // Grey weathered stone, not brown: cool tint over rock texture.
    const stoneMats = [0x9aa0a2, 0x8f979c, 0xa8a9a2].map(function (tint) {
      return Game.makeMaterial({
        map: clonedTexture(tex.rockFace, 1, 2.2), color: tint,
      });
    });

    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 + 0.4;
      const sx = Math.cos(a) * 3.1;
      const sz = Math.sin(a) * 3.1;
      const h = Game.rand(1.9, 2.9);
      const stone = new THREE.Mesh(
        stoneGeometry(Game.rand(1.0, 1.3), h, Game.rand(0.72, 0.92)),
        stoneMats[i % stoneMats.length]);
      stone.position.set(sx, h / 2 - 0.38, sz); // seated deep
      stone.rotation.y = -a + Game.rand(-0.14, 0.14);
      stone.rotation.z = Game.rand(-0.055, 0.055);
      stone.rotation.x = Game.rand(-0.045, 0.045);
      stone.castShadow = true;
      stone.receiveShadow = true;
      group.add(stone);
      // Packing stones wedged around the foot.
      for (let k = 0; k < 4; k++) {
        const pa = Game.rng() * Math.PI * 2;
        const pr = Game.rand(0.55, 0.8);
        const pack = new THREE.Mesh(
          new THREE.DodecahedronGeometry(Game.rand(0.2, 0.34), 0),
          materials.rockDark);
        pack.position.set(sx + Math.cos(pa) * pr, 0.08, sz + Math.sin(pa) * pr);
        pack.scale.y = 0.65;
        pack.rotation.set(Game.rng() * 3, Game.rng() * 3, Game.rng() * 3);
        pack.castShadow = true;
        pack.receiveShadow = true;
        group.add(pack);
      }
      const off = W.rotOffset(sx, sz, obj.rotY || 0);
      colliders.push({ type: "circle", x: x + off[0], z: z + off[1], r: 0.7 });
    }

    // Fallen stone, half-buried, same welded geometry.
    const fallen = new THREE.Mesh(stoneGeometry(0.95, 2.5, 0.78), stoneMats[1]);
    fallen.position.set(0.3, 0.3, -0.4);
    fallen.rotation.set(0, 0.7, Math.PI / 2 - 0.07);
    fallen.castShadow = true;
    fallen.receiveShadow = true;
    group.add(fallen);
    // Small offering stones in the centre.
    for (let i = 0; i < 3; i++) {
      const a = Game.rng() * Math.PI * 2;
      const pebble = new THREE.Mesh(
        new THREE.DodecahedronGeometry(Game.rand(0.14, 0.22), 0),
        materials.rock);
      pebble.position.set(Math.cos(a) * 0.9, 0.07, Math.sin(a) * 0.9);
      pebble.scale.y = 0.6;
      pebble.castShadow = true;
      group.add(pebble);
    }
    scene.add(group);
    return group;
  }

  Game.defineModel("stones", {
    label: "Standing stones", category: "Landmarks",
    labRadius: 13, labTargetY: 1.2,
    build: buildStandingStones,
  });
})();
