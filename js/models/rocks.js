// Boulders and bushes. Rock-face texture with cracks and moss;
// bushes use the foliage texture. Always textured.
// Registered as model types: rock, bush
(function () {
  "use strict";
  const W = Game.W;
  const { materials, heightAt, colliders } = W;

  Game.defineModel("rock", {
    label: "Rock", category: "Nature",
    labRadius: 6, labTargetY: 0.6,
    defaults: { r: 0.8 },
    fields: [
      { key: "r", label: "Radius", type: "number", min: 0.25, max: 2.5, step: 0.05 },
    ],
    build: function (scene, obj) {
      const r = (obj.params && obj.params.r) || 0.8;
      const group = new THREE.Group();
      group.position.set(obj.x, heightAt(obj.x, obj.z), obj.z);
      const rock = new THREE.Mesh(
        new THREE.DodecahedronGeometry(r, 0),
        Game.rng() < 0.5 ? materials.rock : materials.rockDark
      );
      rock.position.y = r * 0.32;
      rock.scale.set(Game.rand(0.8, 1.45), Game.rand(0.45, 0.85), Game.rand(0.8, 1.3));
      rock.rotation.set(Game.rng() * 3, obj.rotY || 0, Game.rng() * 3);
      rock.castShadow = true;
      rock.receiveShadow = true;
      group.add(rock);
      scene.add(group);
      if (r > 0.7) colliders.push({ type: "circle", x: obj.x, z: obj.z, r: r * 0.85 });
      return group;
    },
  });

  Game.defineModel("bush", {
    label: "Bush", category: "Nature",
    labRadius: 6, labTargetY: 0.6,
    defaults: { r: 0.8 },
    fields: [
      { key: "r", label: "Radius", type: "number", min: 0.3, max: 1.8, step: 0.05 },
    ],
    build: function (scene, obj) {
      const r = (obj.params && obj.params.r) || 0.8;
      const group = new THREE.Group();
      group.position.set(obj.x, heightAt(obj.x, obj.z), obj.z);
      const bush = new THREE.Mesh(
        new THREE.IcosahedronGeometry(r, 0),
        Game.pick(materials.foliage)
      );
      bush.position.y = 0.4;
      bush.scale.set(Game.rand(0.85, 1.4), Game.rand(0.5, 0.85), Game.rand(0.85, 1.3));
      bush.rotation.z = Game.rand(-0.12, 0.12);
      bush.rotation.y = obj.rotY || 0;
      bush.castShadow = true;
      bush.receiveShadow = true;
      group.add(bush);
      scene.add(group);
      return group;
    },
  });
})();
