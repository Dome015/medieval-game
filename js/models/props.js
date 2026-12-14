// Village props: well, cart, signpost, barrel, crate, firewood stack.
// Each is its own placeable model type. Always textured, and built
// so every part physically touches the next — closed gables, seated
// rails, bolted boards, attached shafts. Slightly irregular, never
// floating.
// Registered as model types: well, cart, signpost, barrel, crate, firewood
(function () {
  "use strict";
  const W = Game.W;
  const { box, cylinder, materials, heightAt, colliders } = W;
  const tex = Game.textures;

  function baseGroup(scene, obj) {
    const group = new THREE.Group();
    group.position.set(obj.x, heightAt(obj.x, obj.z), obj.z);
    group.rotation.y = obj.rotY || 0;
    scene.add(group);
    return group;
  }

  function mesh(parent, geometry, material, x, y, z) {
    const m = new THREE.Mesh(geometry, material);
    m.position.set(x || 0, y || 0, z || 0);
    m.castShadow = true;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  }

  // A beam/cylinder stretched exactly between two points, so joints
  // always meet — used for braces, shafts, spokes and ropes.
  function strut(parent, material, ax, ay, az, bx, by, bz, thickness, round) {
    const a = new THREE.Vector3(ax, ay, az);
    const b = new THREE.Vector3(bx, by, bz);
    const dir = b.clone().sub(a);
    const len = dir.length();
    const geometry = round
      ? new THREE.CylinderGeometry(thickness, thickness, len, 6)
      : new THREE.BoxGeometry(thickness, thickness, len);
    const m = new THREE.Mesh(geometry, material);
    m.position.copy(a).add(b).multiplyScalar(0.5);
    m.quaternion.setFromUnitVectors(
      new THREE.Vector3(0, 0, 1), dir.normalize());
    if (round) {
      // Cylinder axis is Y, not Z: rotate the alignment accordingly.
      m.quaternion.setFromUnitVectors(
        new THREE.Vector3(0, 1, 0),
        b.clone().sub(a).normalize());
    }
    m.castShadow = true;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  }

  // Flat triangle (gable ends, sign tips), double-sided.
  function triangle(parent, material, w, h, x, y, z, rotY) {
    const shape = new THREE.Shape();
    shape.moveTo(-w / 2, 0);
    shape.lineTo(w / 2, 0);
    shape.lineTo(0, h);
    shape.closePath();
    const m = new THREE.Mesh(new THREE.ShapeGeometry(shape), material);
    m.position.set(x, y, z);
    if (rotY) m.rotation.y = rotY;
    m.castShadow = true;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  }

  let ironMat = null;   // dark hoops/bolts, still textured
  let endGrainMat = null;
  let gableMat = null;
  function localMaterials() {
    if (!ironMat) {
      ironMat = Game.makeMaterial({ map: tex.stone, color: 0x55565c });
      endGrainMat = Game.makeMaterial({ map: tex.woodPlanks, color: 0xe0cda2 });
      gableMat = Game.makeMaterial({
        map: tex.woodPlanks, color: 0x8a7154, side: THREE.DoubleSide,
      });
    }
  }

  // ---------------------------------------------------------------
  Game.defineModel("well", {
    label: "Well", category: "Props",
    labRadius: 8, labTargetY: 1.1,
    build: function (scene, obj) {
      localMaterials();
      const well = baseGroup(scene, obj);

      // Stone shaft sunk into the ground, with a rolled rim ring and
      // a dark inner wall so you never see through the model.
      cylinder(well, materials.stone, 0.88, 1.02, 0.95, 11, 0, 0.4, 0);
      const rim = mesh(well, new THREE.TorusGeometry(0.8, 0.15, 6, 12),
        materials.stone, 0, 0.88, 0);
      rim.rotation.x = Math.PI / 2;
      const inner = mesh(well,
        new THREE.CylinderGeometry(0.7, 0.7, 0.55, 11, 1, true),
        Game.makeMaterial({ map: tex.stone, color: 0x4c4a44, side: THREE.DoubleSide }),
        0, 0.62, 0);
      inner.castShadow = false;
      const water = mesh(well, new THREE.CircleGeometry(0.7, 11),
        Game.makeMaterial({ map: tex.water, color: 0x51626b, snap: false }),
        0, 0.55, 0);
      water.rotation.x = -Math.PI / 2;
      water.castShadow = false;
      // Rubble stones seated against the base.
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2 + Game.rand(-0.3, 0.3);
        const stone = mesh(well, new THREE.DodecahedronGeometry(Game.rand(0.16, 0.26), 0),
          materials.rockDark, Math.cos(a) * 1.02, 0.05, Math.sin(a) * 1.02);
        stone.scale.y = 0.55;
        stone.rotation.y = Game.rng() * 3;
      }

      // Posts, cross beams and diagonal braces.
      [-0.92, 0.92].forEach(function (x) {
        box(well, materials.beam, 0.18, 2.2, 0.18, x, 1.0, 0);
        box(well, materials.beam, 0.16, 0.14, 1.8, x, 1.98, 0); // eave beam
        strut(well, materials.beam, x, 1.3, 0.55, x, 1.95, 0.05, 0.09);
        strut(well, materials.beam, x, 1.3, -0.55, x, 1.95, -0.05, 0.09);
      });

      // Closed roof: two thick slabs meeting at a ridge beam, gable
      // triangles filling both ends, eave boards along the edges.
      const slope = Math.atan2(0.53, 0.95);
      [1, -1].forEach(function (side) {
        const slab = box(well, materials.shingles, 2.55, 0.09, 1.28,
          0, 2.29, side * 0.46);
        slab.rotation.x = side * slope;
        box(well, materials.beam, 2.55, 0.11, 0.09, 0, 2.0, side * 0.99);
      });
      box(well, materials.beam, 2.65, 0.13, 0.16, 0, 2.57, 0); // ridge
      [-1.04, 1.04].forEach(function (x) {
        triangle(well, gableMat, 1.9, 0.55, x, 2.0, 0, Math.PI / 2);
      });

      // Windlass with crank, rope and a bucket that hangs from it.
      const drum = cylinder(well, materials.woodDark, 0.11, 0.11, 1.95, 8, 0, 1.62, 0);
      drum.rotation.z = Math.PI / 2;
      strut(well, materials.beam, 1.02, 1.62, 0, 1.02, 1.38, 0.22, 0.07);
      const grip = cylinder(well, materials.wood, 0.045, 0.045, 0.3, 6, 1.16, 1.38, 0.22);
      grip.rotation.z = Math.PI / 2;
      strut(well, materials.sackDark, 0, 1.6, 0, 0, 1.18, 0, 0.028, true);
      const bucket = cylinder(well, materials.wood, 0.22, 0.16, 0.36, 9, 0, 0.98, 0);
      bucket.castShadow = true;
      const bucketRim = mesh(well, new THREE.TorusGeometry(0.21, 0.03, 5, 10),
        ironMat, 0, 1.15, 0);
      bucketRim.rotation.x = Math.PI / 2;
      const handle = mesh(well, new THREE.TorusGeometry(0.19, 0.025, 5, 10, Math.PI),
        ironMat, 0, 1.16, 0);
      handle.rotation.z = 0; // arc over the top, ends at the rim

      colliders.push({ type: "circle", x: obj.x, z: obj.z, r: 1.1 });
      return well;
    },
  });

  // ---------------------------------------------------------------
  Game.defineModel("cart", {
    label: "Hay cart", category: "Props",
    labRadius: 9, labTargetY: 0.9,
    build: function (scene, obj) {
      localMaterials();
      const cart = baseGroup(scene, obj);

      // Axle and spoked wheels: rim ring, inner ring, hub, 8 spokes.
      const axle = cylinder(cart, materials.beam, 0.07, 0.07, 1.95, 7, 0, 0.64, 0.25);
      axle.rotation.z = Math.PI / 2;
      [-0.94, 0.94].forEach(function (x) {
        const wheel = new THREE.Group();
        wheel.position.set(x, 0.64, 0.25);
        cart.add(wheel);
        const rim = mesh(wheel, new THREE.TorusGeometry(0.57, 0.075, 6, 14),
          materials.woodDark, 0, 0, 0);
        rim.rotation.y = Math.PI / 2;
        const tyre = mesh(wheel, new THREE.TorusGeometry(0.63, 0.035, 5, 14),
          ironMat, 0, 0, 0);
        tyre.rotation.y = Math.PI / 2;
        const hub = cylinder(wheel, materials.beam, 0.16, 0.16, 0.2, 8, 0, 0, 0);
        hub.rotation.z = Math.PI / 2;
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * Math.PI * 2 + 0.2;
          strut(wheel, materials.wood,
            0, Math.cos(a) * 0.1, Math.sin(a) * 0.1,
            0, Math.cos(a) * 0.55, Math.sin(a) * 0.55, 0.038, true);
        }
      });

      // Bed: frame rails, cross beams, individual planks.
      [-0.62, 0.62].forEach(function (x) {
        box(cart, materials.beam, 0.14, 0.16, 2.5, x, 0.78, 0);
      });
      [-1.05, 0.25, 1.05].forEach(function (z) {
        box(cart, materials.beam, 1.55, 0.13, 0.15, 0, 0.82, z);
      });
      for (let i = 0; i < 5; i++) {
        box(cart, materials.wood, 0.3, 0.09, 2.5,
          -0.64 + i * 0.32, 0.92 + Game.rand(-0.006, 0.006), 0);
      }
      // Side and end boards: two planks held by stakes into the bed.
      [-0.79, 0.79].forEach(function (x) {
        [1.14, 1.4].forEach(function (y) {
          box(cart, materials.wood, 0.07, 0.23, 2.5, x, y, 0);
        });
        [-1.15, 0, 1.15].forEach(function (z) {
          box(cart, materials.beam, 0.1, 0.68, 0.1, x, 1.2, z);
        });
      });
      [-1.24, 1.24].forEach(function (z) {
        [1.14, 1.4].forEach(function (y) {
          box(cart, materials.wood, 1.58, 0.23, 0.07, 0, y, z);
        });
      });

      // Shafts bolted to the bed frame, resting toward the ground,
      // joined by a crossbar; support legs keep the bed level.
      [-0.55, 0.55].forEach(function (x) {
        strut(cart, materials.woodDark, x, 0.88, 1.05, x * 1.15, 0.16, 2.8, 0.095);
        box(cart, ironMat, 0.13, 0.13, 0.2, x, 0.88, 1.1); // bracket
        strut(cart, materials.beam, x, 0.85, 1.12, x, 0.02, 1.38, 0.09);
      });
      strut(cart, materials.woodDark, -0.63, 0.18, 2.72, 0.63, 0.18, 2.72, 0.07, true);

      // Hay: three overlapping thatch blobs, rope bands, loose strands.
      const hayMat = Game.makeMaterial({ map: tex.thatch, color: 0xd8bc7e });
      [[0, 1.5, -0.45, 0.92], [0.08, 1.58, 0.35, 0.85], [-0.1, 1.44, 0.95, 0.62]]
        .forEach(function (h) {
          const blob = mesh(cart, new THREE.IcosahedronGeometry(h[3], 0),
            hayMat, h[0], h[1], h[2]);
          blob.scale.set(0.82, 0.58, 1.05);
          blob.rotation.set(Game.rand(-0.3, 0.3), Game.rng() * 3, Game.rand(-0.2, 0.2));
        });
      [-0.55, 0.45].forEach(function (z) {
        const band = mesh(cart, new THREE.TorusGeometry(0.74, 0.03, 5, 12),
          materials.sackDark, 0, 1.42, z);
        band.scale.set(1, 0.72, 1);
      });
      for (let i = 0; i < 14; i++) {
        const x = Game.rand(-0.55, 0.55);
        const z = Game.rand(-1.0, 1.1);
        strut(cart, hayMat, x, 1.72, z,
          x + Game.rand(-0.35, 0.35), 1.95 + Game.rand(0, 0.15),
          z + Game.rand(-0.35, 0.35), 0.018, true);
      }

      colliders.push({ type: "circle", x: obj.x, z: obj.z, r: 1.55 });
      return cart;
    },
  });

  // ---------------------------------------------------------------
  Game.defineModel("signpost", {
    label: "Signpost", category: "Props",
    labRadius: 7, labTargetY: 1.2,
    build: function (scene, obj) {
      localMaterials();
      const sign = baseGroup(scene, obj);

      box(sign, materials.beam, 0.19, 2.55, 0.19, 0, 1.18, 0);
      const cap = mesh(sign, new THREE.ConeGeometry(0.21, 0.2, 4),
        materials.beam, 0, 2.55, 0);
      cap.rotation.y = Math.PI / 4;
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2 + 0.5;
        const stone = mesh(sign, new THREE.DodecahedronGeometry(0.17, 0),
          materials.rockDark, Math.cos(a) * 0.24, 0.04, Math.sin(a) * 0.24);
        stone.scale.y = 0.55;
      }
      const wrap = mesh(sign, new THREE.TorusGeometry(0.15, 0.035, 5, 9),
        materials.sackDark, 0, 2.28, 0);
      wrap.rotation.x = Math.PI / 2;

      // A board bolted through the post, with a brace under it.
      // dir = +1 points right, -1 points left; tilt pivots on the post.
      function board(y, dir, length, tilt, faceTexture) {
        const g = new THREE.Group();
        g.position.set(0, y, 0);
        g.rotation.z = tilt;
        sign.add(g);
        box(g, materials.wood, length, 0.42, 0.08, dir * (length / 2 - 0.12), 0, 0);
        // Pointed tip, flush with the board end.
        const tip = triangle(g, gableMat, 0.42, 0.34,
          dir * (length - 0.12), -0.21, 0, 0);
        tip.rotation.z = dir > 0 ? -Math.PI / 2 : Math.PI / 2;
        tip.scale.x = 1;
        if (faceTexture) {
          const face = new THREE.Mesh(
            new THREE.PlaneGeometry(length - 0.18, 0.36),
            new THREE.MeshBasicMaterial({ map: faceTexture }));
          face.position.set(dir * (length / 2 - 0.12), 0, 0.045);
          if (dir < 0) face.rotation.y = Math.PI;
          g.add(face);
        }
        // Bolts through board and post.
        [-0.11, 0.11].forEach(function (dy) {
          const bolt = cylinder(g, ironMat, 0.04, 0.04, 0.3, 6, 0, dy, 0);
          bolt.rotation.x = Math.PI / 2;
        });
        strut(sign, materials.beam,
          0, y - 0.52, 0, dir * length * 0.55, y - 0.16, 0, 0.07);
        return g;
      }
      board(1.98, 1, 1.75, 0.015, tex.signpost);
      board(1.42, -1, 1.35, -0.045, null);

      colliders.push({ type: "circle", x: obj.x, z: obj.z, r: 0.35 });
      return sign;
    },
  });

  // ---------------------------------------------------------------
  Game.defineModel("barrel", {
    label: "Barrel", category: "Props",
    labRadius: 5, labTargetY: 0.5,
    build: function (scene, obj) {
      localMaterials();
      const group = baseGroup(scene, obj);
      group.rotation.y += Game.rand(-0.2, 0.2);

      // Bulged stave profile, closed top and bottom.
      const profile = [
        [0.02, 0.0], [0.29, 0.0], [0.355, 0.1], [0.4, 0.42],
        [0.355, 0.74], [0.29, 0.85], [0.02, 0.85],
      ].map(function (p) { return new THREE.Vector2(p[0], p[1]); });
      mesh(group, new THREE.LatheGeometry(profile, 12), materials.wood, 0, 0, 0);
      // Iron hoops seated on the bulge.
      [[0.13, 0.368], [0.42, 0.408], [0.71, 0.368]].forEach(function (hoop) {
        const ring = mesh(group, new THREE.TorusGeometry(hoop[1], 0.03, 5, 14),
          ironMat, 0, hoop[0], 0);
        ring.rotation.x = Math.PI / 2;
      });
      // Lid with cross battens and a bung plug in the side.
      cylinder(group, materials.woodDark, 0.29, 0.29, 0.05, 12, 0, 0.86, 0);
      box(group, materials.beam, 0.56, 0.045, 0.11, 0, 0.9, 0);
      const bung = cylinder(group, materials.beam, 0.05, 0.06, 0.09, 7, 0.39, 0.55, 0);
      bung.rotation.z = Math.PI / 2;

      colliders.push({ type: "circle", x: obj.x, z: obj.z, r: 0.48 });
      return group;
    },
  });

  // ---------------------------------------------------------------
  Game.defineModel("crate", {
    label: "Crate", category: "Props",
    labRadius: 5, labTargetY: 0.5,
    build: function (scene, obj) {
      localMaterials();
      const group = baseGroup(scene, obj);

      box(group, materials.wood, 0.78, 0.78, 0.78, 0, 0.4, 0);
      // Corner posts proud of the faces.
      [-0.37, 0.37].forEach(function (x) {
        [-0.37, 0.37].forEach(function (z) {
          box(group, materials.beam, 0.13, 0.86, 0.13, x, 0.42, z);
        });
      });
      // Top and bottom rails on all four faces.
      [0.09, 0.75].forEach(function (y) {
        [-0.405, 0.405].forEach(function (off) {
          box(group, materials.woodDark, 0.86, 0.13, 0.06, 0, y, off);
          box(group, materials.woodDark, 0.06, 0.13, 0.86, off, y, 0);
        });
      });
      // Diagonal braces front and back, ends tucked under the rails.
      [0.41, -0.41].forEach(function (z, i) {
        const brace = box(group, materials.woodDark, 1.02, 0.12, 0.05, 0, 0.42, z);
        brace.rotation.z = (i === 0 ? 1 : -1) * 0.72;
      });
      // Lid planks.
      [-0.26, 0, 0.26].forEach(function (x) {
        box(group, materials.wood, 0.24, 0.05, 0.84, x, 0.845, 0);
      });

      colliders.push({ type: "circle", x: obj.x, z: obj.z, r: 0.6 });
      return group;
    },
  });

  // ---------------------------------------------------------------
  Game.defineModel("firewood", {
    label: "Firewood stack", category: "Props",
    labRadius: 6, labTargetY: 0.5,
    build: function (scene, obj) {
      localMaterials();
      const stack = baseGroup(scene, obj);

      // Ground rails and end supports the logs rest against.
      [-0.42, 0.42].forEach(function (x) {
        box(stack, materials.beam, 0.12, 0.1, 1.3, x, 0.05, 0);
      });
      [-0.82, 0.82].forEach(function (x) {
        [-0.48, 0.48].forEach(function (z) {
          const post = box(stack, materials.beam, 0.1, 1.05, 0.1, x, 0.5, z);
          post.rotation.z = (x > 0 ? -1 : 1) * 0.07;
        });
        box(stack, materials.beam, 0.09, 0.09, 1.06, x, 0.98, 0);
      });

      // Logs stacked touching, end grain showing on both faces.
      const rows = [
        { y: 0.23, count: 5 }, { y: 0.46, count: 5 },
        { y: 0.68, count: 4 }, { y: 0.89, count: 3 },
      ];
      rows.forEach(function (row) {
        for (let i = 0; i < row.count; i++) {
          const x = (i - (row.count - 1) / 2) * 0.265 + Game.rand(-0.012, 0.012);
          const z = Game.rand(-0.035, 0.035);
          const len = 1.14 + Game.rand(-0.06, 0.06);
          const log = cylinder(stack, materials.bark, 0.13, 0.13, len, 7,
            x, row.y, z);
          log.rotation.x = Math.PI / 2;
          log.rotation.y = Game.rand(-0.02, 0.02);
          [1, -1].forEach(function (side) {
            const end = mesh(stack, new THREE.CircleGeometry(0.115, 9),
              endGrainMat, x, row.y, z + side * (len / 2 + 0.002));
            if (side < 0) end.rotation.y = Math.PI;
            end.castShadow = false;
            const heart = mesh(stack, new THREE.CircleGeometry(0.04, 7),
              materials.beam, x, row.y, z + side * (len / 2 + 0.004));
            if (side < 0) heart.rotation.y = Math.PI;
            heart.castShadow = false;
          });
        }
      });
      // Bark cover spanning end post to end post, on battens that
      // rest directly on the top row of logs — attached, not floating.
      [-0.4, 0.4].forEach(function (z) {
        box(stack, materials.beam, 1.72, 0.07, 0.09, 0, 1.0, z);
      });
      const cover = box(stack, materials.woodDark, 1.8, 0.06, 1.32, 0, 1.065, 0);
      cover.rotation.z = 0.012;

      colliders.push({ type: "circle", x: obj.x, z: obj.z, r: 0.9 });
      return stack;
    },
  });
})();
