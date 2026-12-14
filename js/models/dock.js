// Wooden dock with a solid plank deck on braced posts, and a
// rowboat with a closed, tapered hull, gunwales and benches.
// Built in isolation first (dev/model-lab.html), always textured.
// Registered as model type(s): dock
(function () {
  "use strict";
  const W = Game.W;
  const { box, cylinder, materials, colliders } = W;

  function buildDockAndBoat(scene, obj) {
    const group = new THREE.Group();
    group.position.set(obj.x, 0, obj.z);
    group.rotation.y = obj.rotY || 0;

    // ---- Dock: solid deck of side-by-side planks on beams,
    // six posts down into the water with diagonal braces.
    const dock = new THREE.Group();
    dock.position.set(-1.0, 0.1, -1.8);
    dock.rotation.y = -0.12;
    const plankMats = [materials.wood, materials.woodDark, materials.wood];
    for (let i = 0; i < 11; i++) {
      const plank = box(dock, plankMats[i % plankMats.length],
        0.34, 0.09, 1.7, -1.85 + i * 0.37, 0.16 + Game.rand(-0.008, 0.008), 0);
      plank.rotation.y = Game.rand(-0.012, 0.012);
    }
    // Longitudinal beams under the deck edges, ends capped by
    // cross beams so the deck edge reads as one structure.
    [-0.72, 0.72].forEach(function (pz) {
      box(dock, materials.beam, 4.1, 0.16, 0.18, 0, 0.04, pz);
    });
    [-2.02, 2.02].forEach(function (px) {
      box(dock, materials.beam, 0.18, 0.2, 1.78, px, 0.06, 0);
    });
    // Posts: three pairs, sunk well below the waterline.
    const postXs = [-1.8, 0, 1.8];
    postXs.forEach(function (px) {
      [-0.68, 0.68].forEach(function (pz) {
        cylinder(dock, materials.bark, 0.1, 0.13, 1.7, 7, px, -0.55, pz);
      });
      // Cross brace between each pair.
      const brace = box(dock, materials.woodDark, 0.09, 1.55, 0.09, px, -0.35, 0);
      brace.rotation.x = 0.72;
    });
    // Diagonal braces along the sides between post pairs.
    [-0.68, 0.68].forEach(function (pz) {
      [-0.9, 0.9].forEach(function (px) {
        const brace = box(dock, materials.woodDark, 2.0, 0.09, 0.09, px, -0.3, pz);
        brace.rotation.z = px < 0 ? 0.42 : -0.42;
      });
    });
    // Mooring posts rising through the deck, with caps and a rope.
    [[1.85, -0.62], [1.85, 0.62]].forEach(function (pos) {
      cylinder(dock, materials.bark, 0.09, 0.11, 1.15, 7, pos[0], 0.45, pos[1]);
      const cap = new THREE.Mesh(new THREE.SphereGeometry(0.11, 6, 5), materials.beam);
      cap.position.set(pos[0], 1.04, pos[1]);
      cap.castShadow = true;
      dock.add(cap);
    });
    const rope = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.035, 5, 10),
      materials.sackDark);
    rope.position.set(1.85, 0.82, 0.62);
    rope.rotation.x = Math.PI / 2;
    dock.add(rope);
    group.add(dock);

    // ---- Boat: segmented flared sides tapering to a closed bow,
    // closed stern, plank floor, gunwale rails following the
    // taper, benches on supports, ribs, oar with a blade.
    const boat = new THREE.Group();
    boat.position.set(1.2, -0.08, 1.9);
    boat.rotation.y = 0.65;
    // Floor planks.
    for (let i = 0; i < 4; i++) {
      box(boat, materials.wood, 0.24, 0.07, 2.55, -0.38 + i * 0.26, 0.16, -0.15);
    }
    const bowFloorShape = new THREE.Shape();
    bowFloorShape.moveTo(-0.5, 0);
    bowFloorShape.lineTo(0.5, 0);
    bowFloorShape.lineTo(0, 0.85);
    bowFloorShape.closePath();
    const bowFloor = new THREE.Mesh(new THREE.ShapeGeometry(bowFloorShape),
      materials.wood);
    bowFloor.rotation.x = -Math.PI / 2;
    bowFloor.position.set(0, 0.2, 1.12);
    boat.add(bowFloor);
    // Side segments: [centreZ, length, xOffset, rotY magnitude]
    const segments = [
      [-1.02, 0.95, 0.5, 0.1],
      [-0.1, 0.95, 0.56, 0.0],
      [0.78, 0.85, 0.47, 0.3],
    ];
    [-1, 1].forEach(function (sx) {
      segments.forEach(function (seg) {
        const side = box(boat, materials.woodDark, 0.09, 0.5, seg[1] + 0.14,
          sx * seg[2], 0.36, seg[0]);
        side.rotation.y = sx * -seg[3];
        side.rotation.z = sx * -0.16; // flare
        // Gunwale rail seated on top of the same segment.
        const rail = box(boat, materials.wood, 0.15, 0.09, seg[1] + 0.18,
          sx * (seg[2] + 0.05), 0.63, seg[0]);
        rail.rotation.y = sx * -seg[3];
      });
      // Bow cheek closing the hull to the stem.
      const cheek = box(boat, materials.woodDark, 0.09, 0.5, 0.98,
        sx * 0.22, 0.38, 1.42);
      cheek.rotation.y = sx * -0.5;
      cheek.rotation.z = sx * -0.1;
      const cheekRail = box(boat, materials.wood, 0.15, 0.09, 1.02,
        sx * 0.24, 0.65, 1.42);
      cheekRail.rotation.y = sx * -0.5;
    });
    // Stem post where the cheeks meet, and a closed stern with rail.
    const stem = box(boat, materials.beam, 0.13, 0.72, 0.16, 0, 0.42, 1.82);
    stem.rotation.x = -0.22;
    box(boat, materials.woodDark, 1.08, 0.52, 0.1, 0, 0.37, -1.48);
    box(boat, materials.wood, 1.16, 0.09, 0.16, 0, 0.65, -1.48);
    // Keel strip under the floor.
    box(boat, materials.beam, 0.14, 0.14, 2.9, 0, 0.05, 0.05);
    // Interior ribs against the sides.
    [-0.95, -0.1, 0.7].forEach(function (rz) {
      [-1, 1].forEach(function (sx) {
        const rib = box(boat, materials.beam, 0.07, 0.44, 0.1, sx * 0.46, 0.38, rz);
        rib.rotation.z = sx * -0.16;
      });
    });
    // Benches spanning wall to wall on support blocks.
    [-0.55, 0.55].forEach(function (bz) {
      box(boat, materials.wood, 1.02, 0.08, 0.42, 0, 0.46, bz);
      [-0.4, 0.4].forEach(function (bx) {
        box(boat, materials.woodDark, 0.12, 0.26, 0.34, bx, 0.3, bz);
      });
    });
    // Oar resting across the benches, blade flattened at the end.
    const oarGroup = new THREE.Group();
    oarGroup.position.set(0.15, 0.56, 0.35);
    oarGroup.rotation.y = 0.55;
    oarGroup.rotation.z = 0.1;
    boat.add(oarGroup);
    const shaft = cylinder(oarGroup, materials.woodDark, 0.032, 0.04, 2.0, 5, 0, 0, 0);
    shaft.rotation.z = Math.PI / 2;
    box(oarGroup, materials.wood, 0.5, 0.04, 0.17, 1.18, 0, 0);
    const grip = new THREE.Mesh(new THREE.SphereGeometry(0.055, 6, 5), materials.beam);
    grip.position.set(-1.02, 0, 0);
    oarGroup.add(grip);
    // Coiled rope and a sack in the stern.
    const coil = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.07, 5, 10),
      materials.sackDark);
    coil.rotation.x = Math.PI / 2;
    coil.position.set(-0.25, 0.26, -1.15);
    coil.castShadow = true;
    boat.add(coil);
    const sack = new THREE.Mesh(new THREE.IcosahedronGeometry(0.3, 0), materials.sack);
    sack.position.set(0.28, 0.38, -1.12);
    sack.scale.set(1, 0.85, 1);
    sack.castShadow = true;
    boat.add(sack);

    group.add(boat);
    W.boats.push({ boat: boat, baseY: -0.08 });
    const boatOff = W.rotOffset(1.2, 1.9, obj.rotY || 0);
    colliders.push({ type: "circle", x: obj.x + boatOff[0], z: obj.z + boatOff[1], r: 1.35 });
    scene.add(group);
    return group;
  }

  Game.defineModel("dock", {
    label: "Dock & boat", category: "Landmarks",
    labRadius: 12, labTargetY: 0.5,
    build: buildDockAndBoat,
  });
})();
