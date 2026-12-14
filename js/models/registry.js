// ------------------------------------------------------------------
// Model registry. Every placeable thing in the world is a model type
// defined in its own file under js/models/ (with its textures in
// <name>.textures.js), registered here with Game.defineModel.
//
// A placed object in a map file looks like:
//   { id, type, x, z, rotY, scale, seed, params }
// buildModel() runs the model's builder on a private RNG stream
// seeded from obj.seed, so an object's variation (crookedness,
// colours, jitter) is stable wherever and whenever it is built —
// in the game, the editor, or the model lab.
// ------------------------------------------------------------------
(function () {
  "use strict";

  Game.models = {}; // type -> definition
  Game.modelOrder = []; // registration order, for palettes

  // def: {
  //   label, category,           // for editor palette / model lab
  //   build(scene, obj) -> group // creates the model at obj.x/z
  //   defaults: { params },      // default params for new objects
  //   fields: [ {key, label, type: "select"|"checkbox"|"number",
  //              options, min, max, step} ],  // editor inspector
  //   labRadius, labTargetY,     // model-lab framing
  //   handlesScale               // builder applies obj.scale itself
  // }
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
      id: Game.newObjectId(),
      type: type,
      x: x,
      z: z,
      rotY: 0,
      scale: 1,
      seed: Math.floor(Math.random() * 1e9),
      params: JSON.parse(JSON.stringify((def && def.defaults) || {})),
    };
  };

  // Build one placed object into the scene. Returns its root group,
  // tagged with userData.objectId for editor picking.
  Game.buildModel = function (scene, obj) {
    const def = Game.models[obj.type];
    if (!def) {
      console.warn("Unknown model type:", obj.type);
      return null;
    }
    const group = Game.withSeed(obj.seed || 1, function () {
      return def.build(scene, obj);
    });
    if (group) {
      if (obj.scale && obj.scale !== 1 && !def.handlesScale) {
        group.scale.multiplyScalar(obj.scale);
      }
      group.userData.objectId = obj.id;
      group.traverse(function (child) {
        child.userData.objectId = obj.id;
      });
    }
    return group;
  };
})();
