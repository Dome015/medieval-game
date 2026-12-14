// ------------------------------------------------------------------
// Model registry. Every placeable thing is a model type, defined in
// js/models/ with Game.defineModel.
//
// A placed object in a map file looks like:
//   { id, type, x, z, rotY, scale, seed, params }
//
// A model's build(b, site, params) draws around its own origin, with
// the ground at y = 0 and its front facing +z:
//   b     the mesh builder (js/builder.js)
//   site  everything a model adds to the world besides its mesh.
//         Same local coordinates; placement is handled here.
//
// Randomness comes from a private stream seeded by obj.seed, so an
// object looks the same in the game, the editor and the model lab.
// ------------------------------------------------------------------
(function () {
  "use strict";

  Game.models = {};     // type -> definition
  Game.modelOrder = []; // registration order, for the editor

  // What placed objects contribute to the world. In the game each square
  // of land has its own set (js/world/core.js) and this one is empty; the
  // editor keeps everything here, and removes an object's entries again
  // when it is moved or deleted.
  Game.placed = {
    colliders: [], // {type:"circle",x,z,r} | {type:"box",x,z,hw,hd,rotY}
    marks: [],     // painted on the ground: {kind:"shade"|"mud", ...}
    lights: [],    // {anchor, color, radius, strength, fire}
    emitters: [],  // {anchor, kind:"smoke"|"fire"}
    boats: [],     // {group, baseY}
  };

  // def: { label, category, build, defaults,
  //        fields: [{key, label, type: "select"|"checkbox"|"number",
  //                  options, min, max, step}],
  //        labRadius, labTargetY }
  Game.defineModel = function (type, def) {
    def.type = type;
    Game.models[type] = def;
    Game.modelOrder.push(type);
  };

  let nextId = 1;
  Game.newObjectId = function () {
    return "obj-" + Date.now().toString(36) + "-" + nextId++;
  };

  // A fresh placed object of the given type at (x, z).
  Game.createObject = function (type, x, z) {
    const def = Game.models[type];
    return {
      id: Game.newObjectId(), type: type, x: x, z: z, rotY: 0, scale: 1,
      seed: Math.floor(Math.random() * 1e9),
      params: JSON.parse(JSON.stringify((def && def.defaults) || {})),
    };
  };

  function makeSite(group, obj) {
    const rotY = obj.rotY || 0, k = obj.scale || 1;
    const c = Math.cos(rotY), s = Math.sin(rotY);
    const baseY = Game.world.heightAt(obj.x, obj.z), water = Game.world.nearestWater(obj.x, obj.z);
    const placed = Game.placed;
    function world(lx, lz) {
      return [obj.x + (lx * c + lz * s) * k, obj.z + (-lx * s + lz * c) * k];
    }
    function anchor(x, y, z) {
      const a = new THREE.Object3D();
      a.position.set(x, y, z);
      group.add(a);
      return a;
    }
    const site = {
      waterY: water ? (water.y - baseY) / k : 0, // nearest water surface, local
      // Terrain height at a local point, relative to the origin.
      ground: function (lx, lz) {
        const w = world(lx, lz);
        return (Game.world.heightAt(w[0], w[1]) - baseY) / k;
      },
      blockCircle: function (lx, lz, r) {
        const w = world(lx, lz);
        placed.colliders.push({ type: "circle", x: w[0], z: w[1], r: r * k });
      },
      blockBox: function (lx, lz, hw, hd, turn) {
        const w = world(lx, lz);
        placed.colliders.push({
          type: "box", x: w[0], z: w[1], hw: hw * k, hd: hd * k, rotY: rotY + (turn || 0),
        });
      },
      // Dark or muddy ground: an ellipse/box with a soft rim.
      mark: function (kind, lx, lz, hw, hd, o) {
        const w = world(lx, lz);
        o = o || {};
        placed.marks.push({
          kind: kind, x: w[0], z: w[1], hw: hw * k, hd: hd * k, rotY: rotY + (o.turn || 0),
          soft: (o.soft == null ? 0.8 : o.soft) * k,
          strength: o.strength == null ? 0.5 : o.strength, round: !!o.round,
        });
      },
      light: function (x, y, z, o) {
        placed.lights.push(Object.assign(
          { anchor: anchor(x, y, z), color: [1, 0.56, 0.22], radius: 9, strength: 1.1 }, o));
      },
      emit: function (kind, x, y, z) {
        placed.emitters.push({ anchor: anchor(x, y, z), kind: kind });
      },
      // A separately moving piece.
      floating: function (x, y, z, rot, draw) {
        const part = new THREE.Group();
        part.position.set(x, y, z);
        part.rotation.y = rot;
        const b = new Game.Builder();
        draw(b);
        b.finish(part);
        group.add(part);
        placed.boats.push({ group: part, baseY: y });
      },
    };
    return site;
  }

  // Build one placed object into the scene. Returns its root group,
  // tagged with userData.objectId for editor picking.
  Game.buildModel = function (scene, obj) {
    const def = Game.models[obj.type];
    if (!def) {
      console.warn("Unknown model type:", obj.type);
      return null;
    }
    const group = new THREE.Group();
    group.position.set(obj.x, Game.world.heightAt(obj.x, obj.z), obj.z);
    group.rotation.y = obj.rotY || 0;
    group.scale.setScalar(obj.scale || 1);
    Game.withSeed(obj.seed || 1, function () {
      const b = new Game.Builder();
      def.build(b, makeSite(group, obj), Object.assign({}, def.defaults, obj.params));
      b.finish(group);
    });
    group.traverse(function (child) { child.userData.objectId = obj.id; });
    scene.add(group);
    return group;
  };
})();
