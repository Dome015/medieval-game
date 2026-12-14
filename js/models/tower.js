// Ruined stone tower: continuous jagged rim seated on the wall,
// framed plank door, recessed slit windows, ivy flattened against
// the masonry, buttresses and rubble.
// Built in isolation first (dev/model-lab.html), always textured.
// Registered as model type(s): tower
(function () {
  "use strict";
  const W = Game.W;
  const { box, cylinder, materials, heightAt, colliders, clonedTexture } = W;
  const tex = Game.textures;

  function buildRuinedTower(scene, obj) {
    const group = new THREE.Group();
    const x = obj.x, z = obj.z;
    group.rotation.y = obj.rotY || 0;
    group.position.set(x, heightAt(x, z) - 0.3, z);
    const towerMat = Game.makeMaterial({ map: clonedTexture(tex.stone, 5, 3) });
    const trimMat = Game.makeMaterial({
      map: clonedTexture(tex.stone, 1.5, 1), color: 0xb9b2a4,
    });
    const darkMat = Game.makeMaterial({
      map: clonedTexture(tex.stone, 3, 1), color: 0x55534e,
    });

    // Tapered drum on a wider plinth, with two string-course rings
    // seated around the wall so the silhouette has structure.
    cylinder(group, towerMat, 3.85, 4.15, 0.9, 12, 0, 0.45, 0);
    const tower = cylinder(group, towerMat, 3.0, 3.7, 9.5, 12, 0, 4.75, 0);
    tower.castShadow = true;
    function wallRadiusAt(y) { return 3.7 - (y / 9.5) * 0.7; }
    [3.1, 6.3].forEach(function (ry) {
      cylinder(group, trimMat, wallRadiusAt(ry) + 0.1, wallRadiusAt(ry) + 0.14,
        0.3, 12, 0, ry, 0);
    });
    // Cap the hollow top with a dark stone floor just below the rim.
    cylinder(group, darkMat, 2.85, 2.85, 0.3, 12, 0, 9.32, 0);

    // Continuous broken rim: every segment is seated into the wall
    // top (base below 9.5) and overlaps its neighbours; the
    // collapsed side is lower, never missing or floating.
    const rimSegments = 16;
    for (let i = 0; i < rimSegments; i++) {
      const a = (i / rimSegments) * Math.PI * 2;
      const collapsed = (i >= 5 && i <= 7);
      const h = collapsed ? Game.rand(0.28, 0.55) : Game.rand(0.55, 1.45);
      const seg = box(group, towerMat, 1.28, h, 0.78,
        Math.cos(a) * 2.8, 9.32 + h / 2, Math.sin(a) * 2.8);
      seg.rotation.y = -a + Math.PI / 2;
      seg.rotation.z = Game.rand(-0.03, 0.03);
    }

    // Buttresses leaning into the wall, feet on the plinth.
    [2.4, 3.6, 4.9, 5.9].forEach(function (a) {
      const butt = box(group, towerMat, 0.85, 3.4, 0.75,
        Math.cos(a) * 3.62, 1.55, Math.sin(a) * 3.62);
      butt.rotation.y = -a + Math.PI / 2;
      butt.rotation.x = 0.1;
      const cap = box(group, trimMat, 0.95, 0.24, 0.85,
        Math.cos(a) * 3.5, 3.32, Math.sin(a) * 3.5);
      cap.rotation.y = -a + Math.PI / 2;
    });

    // Openings built in a subgroup facing outward: dark recess
    // seated into the wall, stone jambs/lintel/sill proud of it.
    function opening(angle, y, w, h, withDoor) {
      const sub = new THREE.Group();
      const r = wallRadiusAt(y);
      sub.position.set(Math.cos(angle) * r, y, Math.sin(angle) * r);
      sub.rotation.y = -angle + Math.PI / 2; // local +z points outward
      group.add(sub);
      const recess = new THREE.Mesh(
        new THREE.BoxGeometry(w, h, 0.34),
        new THREE.MeshBasicMaterial({ color: 0x101418 })
      );
      recess.position.z = -0.1;
      sub.add(recess);
      [-1, 1].forEach(function (sx) {
        box(sub, trimMat, 0.24, h + 0.24, 0.3, sx * (w / 2 + 0.1), 0, 0.02);
      });
      box(sub, trimMat, w + 0.55, 0.26, 0.34, 0, h / 2 + 0.14, 0.02); // lintel
      box(sub, trimMat, w + 0.45, 0.2, 0.36, 0, -h / 2 - 0.1, 0.04); // sill
      if (withDoor) {
        // Plank door, slightly ajar on its hinge, iron bands across.
        const hinge = new THREE.Group();
        hinge.position.set(-w / 2, 0, 0.06);
        hinge.rotation.y = -0.38;
        sub.add(hinge);
        for (let i = 0; i < 3; i++) {
          box(hinge, materials.woodDark, w / 3 - 0.03, h - 0.06, 0.09,
            w / 6 + i * (w / 3), 0, 0);
        }
        [-h * 0.32, 0, h * 0.32].forEach(function (by) {
          box(hinge, materials.beam, w - 0.08, 0.11, 0.05, w / 2, by, 0.07);
        });
        const knob = new THREE.Mesh(
          new THREE.SphereGeometry(0.07, 6, 5), materials.beam);
        knob.position.set(w - 0.16, 0, 0.12);
        hinge.add(knob);
        // Worn stone step seated against the plinth.
        box(sub, trimMat, w + 0.5, 0.24, 0.85, 0, -h / 2 - 0.28, 0.42);
      } else {
        // Slit window cross mullion.
        box(sub, materials.beam, 0.07, h - 0.05, 0.08, 0, 0, 0.1);
        box(sub, materials.beam, w - 0.04, 0.07, 0.08, 0, 0.08, 0.1);
      }
    }
    opening(Math.PI / 4, 1.62, 1.15, 2.35, true);
    opening(Math.PI / 4, 6.5, 0.36, 1.05, false);
    opening(1.35, 7.7, 0.36, 1.05, false);
    opening(0.15, 5.1, 0.36, 1.05, false);
    opening(2.7, 4.2, 0.36, 1.05, false);

    // Ivy: flattened leaf masses pressed to the wall curve, joined
    // by vine stems that hug the masonry.
    for (let patch = 0; patch < 4; patch++) {
      const baseA = Game.rand(0.3, 2.6);
      const baseY = Game.rand(0.7, 1.6);
      const blobs = 4;
      for (let i = 0; i < blobs; i++) {
        const a = baseA + Game.rand(-0.16, 0.16);
        const iy = baseY + i * Game.rand(0.75, 1.05);
        if (iy > 6.4) break;
        const r = wallRadiusAt(iy) - 0.08;
        const ivy = new THREE.Mesh(
          new THREE.IcosahedronGeometry(Game.rand(0.55, 0.85), 0),
          Game.pick(materials.foliage));
        ivy.position.set(Math.cos(a) * r, iy, Math.sin(a) * r);
        ivy.scale.set(1.05, 1.35, 0.38);
        ivy.rotation.y = -a + Math.PI / 2;
        ivy.castShadow = true;
        group.add(ivy);
      }
      const vineR = wallRadiusAt(baseY + 1.6) - 0.02;
      const vine = cylinder(group, materials.bark, 0.035, 0.05, 3.4, 5,
        Math.cos(baseA) * vineR, baseY + 1.6, Math.sin(baseA) * vineR);
      vine.rotation.z = Math.cos(baseA) * 0.07;
      vine.rotation.x = -Math.sin(baseA) * 0.07;
    }

    // Rubble seated on the ground, plus a couple of fallen blocks.
    for (let i = 0; i < 8; i++) {
      const a = Game.rng() * Math.PI * 2;
      const r = Game.rand(4.1, 5.6);
      const rr = Game.rand(0.32, 0.75);
      const rubble = new THREE.Mesh(new THREE.DodecahedronGeometry(rr, 0),
        Game.rng() < 0.5 ? materials.rock : materials.rockDark);
      rubble.position.set(Math.cos(a) * r, rr * 0.34, Math.sin(a) * r);
      rubble.scale.y = 0.72;
      rubble.rotation.set(Game.rng() * 3, Game.rng() * 3, Game.rng() * 3);
      rubble.castShadow = true;
      rubble.receiveShadow = true;
      group.add(rubble);
    }
    for (let i = 0; i < 3; i++) {
      const a = Game.rand(0.6, 1.6);
      const block = box(group, towerMat, Game.rand(0.8, 1.2), 0.55, 0.7,
        Math.cos(a) * Game.rand(4.3, 5.0), 0.2, Math.sin(a) * Game.rand(4.3, 5.0));
      block.rotation.set(Game.rand(-0.15, 0.15), Game.rng() * 3, Game.rand(-0.15, 0.15));
    }

    scene.add(group);
    colliders.push({ type: "circle", x: x, z: z, r: 3.95 });
    return group;
  }

  Game.defineModel("tower", {
    label: "Ruined tower", category: "Landmarks",
    labRadius: 19, labTargetY: 4.2,
    build: buildRuinedTower,
  });
})();
