// ------------------------------------------------------------------
// Models made or changed in the model editor (model-editor.html).
//
// Most models are written as code (js/models/*.js). The editor imports
// one by building it and keeping what came out: its triangles, part by
// part, with their texture coordinates and shading, and the pixels of
// its textures. It saves that as a plain file in js/models/edited/,
//
//   Game.defineEdited({ format: 1, name: "peasant8", kind: "rig", ... });
//
// and lists it in js/models/edited/list.js. This script, loaded after
// every model, loads each listed file; each one replaces the model of
// its name (a rig keeps its motion, the pose code, since the parts keep
// their names and pivots; a placed model keeps what its code adds to
// the world besides its shape: lights, smoke, colliders). A file with a
// new name adds a model.
//
// The file's data (see Game.editedFormat below for the layout):
//   name, kind        "rig" (js/rig.js) or "model" (js/models/registry.js)
//   base              the model of the game it was made from (a copy
//                     saved under a new name moves like that one)
//   options           the definition's own settings (label, labRadius,
//                     solid, smooth, crease, rest...)
//   parts             [{ name, parent, pivot, verts, faces }]
//                     verts: [x, y, z, x, y, z, ...] in the model's own
//                     space (a rig's: standing, ground y = 0, front +z)
//                     faces: [a, b, c, texture, u, v, u, v, u, v, s, s, s]
//                     corners (indices into verts), which texture (an
//                     index into `textures` order), the three corners'
//                     texture coordinates, and their shading (1 = none);
//                     a 14th number, 1, lights it like the ground below
//                     (leaves and corn, the builder's `up`)
//   lights            [{ part, at, o }] a rig's lamps
//   textures          { name: { w, h, options, rgba } } pixels as base64;
//                     without rgba, the game's own texture of that name
// ------------------------------------------------------------------
(function () {
  "use strict";

  Game.edited = {}; // name -> the data it was loaded from

  // base64 <-> bytes
  const fromBase64 = function (s) {
    const bin = atob(s), out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  };
  const toBase64 = function (bytes) {
    let s = "";
    for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    return btoa(s);
  };
  Game.editedFormat = { version: 1, fromBase64: fromBase64, toBase64: toBase64 };

  // Draws one part's triangles into a builder (in the model's own
  // space; the builder's frame does the rest), with their shading as
  // saved, so nothing is darkened twice.
  function drawPart(b, part, texNames) {
    const V = THREE.Vector3, vs = part.verts, saved = { grime: b.grime, shade: b.shade };
    b.grime = null;
    const f = part.faces;
    let last = null, lastN = null;
    for (let i = 0; i < f.length; i++) {
      const t = f[i], tex = texNames[t[3]];
      const q = [0, 1, 2].map(function (j) { const k = t[j] * 3; return new V(vs[k], vs[k + 1], vs[k + 2]).applyMatrix4(b.matrix); });
      let n = q[1].clone().sub(q[0]).cross(q[2].clone().sub(q[0]));
      // The second half of a four-cornered face, (a, b, c) then (a, c, d),
      // is lit like the first half, as the builder lights a quad: the
      // two halves of a face that isn't quite flat show as one.
      const half = last && last[3] === t[3] && last[0] === t[0] && last[2] === t[1] && last[1] !== t[2] && lastN;
      last = t;
      if (n.lengthSq() < 1e-16) { lastN = null; continue; } // (a face squashed flat to a line)
      n.normalize();
      lastN = half ? null : n;
      if (half) n = half;
      if (t[13]) n = new V(0, 1, 0); // lit like the ground (cards of corn, leaves)
      for (let j = 0; j < 3; j++) {
        b.shade = saved.shade * t[10 + j];
        b._vertex(tex, q[j], t[4 + j * 2], t[5 + j * 2], n);
      }
    }
    b.grime = saved.grime;
    b.shade = saved.shade;
  }

  Game.defineEdited = function (data) {
    Game.edited[data.name] = data;
    const texNames = Object.keys(data.textures);
    texNames.forEach(function (name) {
      const t = data.textures[name];
      if (!t.rgba) return; // the game's own, unchanged
      Game.defineTexturePixels(name, t.w, t.h, t.options || {}, fromBase64(t.rgba));
    });
    if (data.kind === "rig") {
      const old = Game.rigs[data.name] || Game.rigs[data.base] || { pose: function () {} };
      const def = Object.assign({}, old, data.options, {
        edited: data,
        build: function (r) {
          data.parts.forEach(function (part) {
            r.part(part.name, part.parent, part.pivot, function (b) { drawPart(b, part, texNames); });
          });
          (data.lights || []).forEach(function (l) { r.light(l.part, l.at, l.o); });
        },
      });
      delete def.type;
      if (data.base && data.base !== data.name) def.label = data.name;
      Game.defineRig(data.name, def);
    } else {
      const old = Game.models[data.name] || Game.models[data.base];
      const def = Object.assign({}, old || { label: data.name, category: "Edited" }, data.options, {
        edited: data,
        build: function (b, site, params) {
          // What the model's code adds to the world besides its shape
          // (lights, smoke, colliders...) still comes from its code; the
          // shape it draws goes into a builder that is thrown away.
          if (old && old.build) old.build(new Game.Builder(), site, params);
          data.parts.forEach(function (part) { drawPart(b, part, texNames); });
        },
      });
      delete def.type;
      if (data.base && data.base !== data.name) def.label = data.name;
      if (Game.models[data.name]) { def.type = data.name; Game.models[data.name] = def; } else Game.defineModel(data.name, def);
    }
  };

  // Load every file listed in js/models/edited/list.js (Game.editedList),
  // in order, right after this script.
  const here = document.currentScript && document.currentScript.src;
  if (here && Game.editedList && Game.editedList.length) {
    const dir = here.replace(/[^/]*$/, "") + "edited/";
    Game.editedList.forEach(function (name) {
      document.write('<script src="' + dir + encodeURIComponent(name) + '.js"><\/script>');
    });
  }
})();
