// Village props: well, cart, signpost, barrel, crate, firewood stack.
// Each is its own placeable model type. Always textured.
// Registered as model types: well, cart, signpost, barrel, crate, firewood
(function () {
  "use strict";
  const W = Game.W;
  const { box, cylinder, prismGeometry, materials, heightAt, colliders } = W;
  const tex = Game.textures;

  function baseGroup(scene, obj) {
    const group = new THREE.Group();
    group.position.set(obj.x, heightAt(obj.x, obj.z), obj.z);
    group.rotation.y = obj.rotY || 0;
    scene.add(group);
    return group;
  }

  Game.defineModel("well", {
    label: "Well", category: "Props",
    labRadius: 8, labTargetY: 1.1,
    build: function (scene, obj) {
      const well = baseGroup(scene, obj);
      cylinder(well, materials.stone, 0.85, 0.95, 0.85, 9, 0, 0.42, 0);
      const wellWater = new THREE.Mesh(
        new THREE.CircleGeometry(0.68, 9),
        Game.makeMaterial({ color: 0x33454f, snap: false })
      );
      wellWater.rotation.x = -Math.PI / 2;
      wellWater.position.y = 0.72;
      well.add(wellWater);
      [-0.8, 0.8].forEach(function (x) {
        box(well, materials.beam, 0.14, 1.9, 0.14, x, 0.95, 0);
      });
      const wellRoof = new THREE.Mesh(prismGeometry(2.1, 0.75, 1.5), materials.shingles);
      wellRoof.rotation.y = Math.PI / 2;
      wellRoof.position.y = 1.85;
      wellRoof.castShadow = true;
      well.add(wellRoof);
      cylinder(well, materials.woodDark, 0.09, 0.09, 1.6, 6, 0, 1.55, 0).rotation.z = Math.PI / 2;
      box(well, materials.wood, 0.34, 0.34, 0.34, 0, 1.05, 0); // bucket
      colliders.push({ type: "circle", x: obj.x, z: obj.z, r: 1.05 });
      return well;
    },
  });

  Game.defineModel("cart", {
    label: "Hay cart", category: "Props",
    labRadius: 8, labTargetY: 0.9,
    build: function (scene, obj) {
      const cart = baseGroup(scene, obj);
      box(cart, materials.wood, 1.5, 0.12, 2.4, 0, 0.85, 0);
      [-0.72, 0.72].forEach(function (x) {
        box(cart, materials.wood, 0.09, 0.55, 2.4, x, 1.18, 0);
      });
      [-1.16, 1.16].forEach(function (z) {
        box(cart, materials.wood, 1.5, 0.55, 0.09, 0, 1.18, z);
      });
      const hay = new THREE.Mesh(
        new THREE.IcosahedronGeometry(0.95, 0),
        Game.makeMaterial({ map: tex.thatch, color: 0xd8bc7e })
      );
      hay.position.y = 1.45;
      hay.scale.set(0.75, 0.55, 1.15);
      hay.castShadow = true;
      cart.add(hay);
      [-0.85, 0.85].forEach(function (x) {
        const wheel = cylinder(cart, materials.woodDark, 0.62, 0.62, 0.1, 10, x, 0.62, 0.25);
        wheel.rotation.z = Math.PI / 2;
        const hub = cylinder(cart, materials.beam, 0.14, 0.14, 0.16, 6, x, 0.62, 0.25);
        hub.rotation.z = Math.PI / 2;
      });
      [-0.5, 0.5].forEach(function (x) {
        const shaft = box(cart, materials.woodDark, 0.09, 0.09, 1.9, x, 0.55, 2.0);
        shaft.rotation.x = 0.28;
      });
      colliders.push({ type: "circle", x: obj.x, z: obj.z, r: 1.5 });
      return cart;
    },
  });

  Game.defineModel("signpost", {
    label: "Signpost", category: "Props",
    labRadius: 7, labTargetY: 1.2,
    build: function (scene, obj) {
      const sign = baseGroup(scene, obj);
      box(sign, materials.beam, 0.16, 2.3, 0.16, 0, 1.15, 0);
      box(sign, materials.wood, 1.7, 0.42, 0.07, 0.35, 1.95, 0);
      const signFace = new THREE.Mesh(
        new THREE.PlaneGeometry(1.62, 0.36),
        new THREE.MeshBasicMaterial({ map: tex.signpost })
      );
      signFace.position.set(0.35, 1.95, 0.1);
      sign.add(signFace);
      const lowerBoard = box(sign, materials.wood, 1.25, 0.34, 0.07, -0.3, 1.45, 0);
      lowerBoard.rotation.z = -0.06;
      colliders.push({ type: "circle", x: obj.x, z: obj.z, r: 0.35 });
      return sign;
    },
  });

  Game.defineModel("barrel", {
    label: "Barrel", category: "Props",
    labRadius: 5, labTargetY: 0.5,
    build: function (scene, obj) {
      const group = baseGroup(scene, obj);
      cylinder(group, materials.wood, 0.34, 0.38, 0.85, 9, 0, 0.43, 0);
      colliders.push({ type: "circle", x: obj.x, z: obj.z, r: 0.48 });
      return group;
    },
  });

  Game.defineModel("crate", {
    label: "Crate", category: "Props",
    labRadius: 5, labTargetY: 0.5,
    build: function (scene, obj) {
      const group = baseGroup(scene, obj);
      box(group, materials.wood, 0.8, 0.8, 0.8, 0, 0.4, 0);
      colliders.push({ type: "circle", x: obj.x, z: obj.z, r: 0.6 });
      return group;
    },
  });

  Game.defineModel("firewood", {
    label: "Firewood stack", category: "Props",
    labRadius: 6, labTargetY: 0.5,
    build: function (scene, obj) {
      const stack = baseGroup(scene, obj);
      for (let row = 0; row < 3; row++) {
        for (let i = 0; i < 5 - (row === 2 ? 1 : 0); i++) {
          const log = cylinder(stack, materials.bark, 0.13, 0.13, 1.1, 6,
            -0.55 + i * 0.28 + (row % 2) * 0.12, 0.15 + row * 0.24, 0);
          log.rotation.x = Math.PI / 2;
        }
      }
      colliders.push({ type: "circle", x: obj.x, z: obj.z, r: 0.85 });
      return stack;
    },
  });
})();
