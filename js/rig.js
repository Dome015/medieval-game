// ------------------------------------------------------------------
// Rigs: models made of parts that move, for things that walk, roll or
// turn (js/models/horse.js, js/models/wagon.js). Like every model they
// are written in code with the mesh builder, and so is their motion:
// no animation files, only functions that set the parts' angles.
//
//   Game.defineRig("horse", {
//     label, labRadius, labTargetY,
//     build(r)  r.part(name, parent, [x, y, z], function (b) { ... })
//               draws one part with the builder `b`. Coordinates are
//               the whole rig's, standing still, ground at y = 0 and
//               the front towards +z: draw every part where it is in
//               that pose. [x, y, z] is the pivot the part turns
//               about; parent is null for the root's own children.
//               r.light(part, [x, y, z], options) is a lamp.
//     pose(rig, state)  sets rig.parts[name].rotation (radians) and
//               .position; called every frame by whoever moves it.
//   })
//
//   const rig = Game.buildRig("horse", seed)
//     rig.root     THREE.Group to place in the world
//     rig.parts    name -> THREE.Group, at its pivot
//     rig.rest     name -> rest position (local to its parent)
//     rig.lights   [{ anchor, color, radius, strength }]
//
// Game.anim holds the small helpers that animations share.
// ------------------------------------------------------------------
(function () {
  "use strict";

  Game.rigs = {};
  Game.defineRig = function (type, def) {
    def.type = type;
    Game.rigs[type] = def;
  };

  Game.buildRig = function (type, seed) {
    const def = Game.rigs[type];
    if (!def) throw new Error("Unknown rig: " + type);
    const root = new THREE.Group(), parts = {}, pivots = {}, rest = {}, lights = [];
    const grime = def.grime || { from: 0, to: 1.5, dark: 0.6 };
    Game.withSeed(seed || 1, function () {
      def.build({
        part: function (name, parent, pivot, draw) {
          const p = pivot || [0, 0, 0], up = parent ? pivots[parent] : [0, 0, 0];
          const g = new THREE.Group();
          g.name = name;
          g.position.set(p[0] - up[0], p[1] - up[1], p[2] - up[2]);
          (parent ? parts[parent] : root).add(g);
          parts[name] = g;
          pivots[name] = p;
          rest[name] = g.position.clone();
          if (draw) {
            const b = new Game.Builder();
            b.solid = def.solid !== false; // gaps at the joints show cloth, not the sky
            b.smooth = def.smooth !== false; // lit smoothly, not in flat panels
            b.crease = def.crease; // degrees: faces further apart keep a hard edge
            // Darker towards the ground of the whole rig, not the part.
            b.grime = grime && { from: grime.from - p[1], to: grime.to - p[1], dark: grime.dark };
            b.at(-p[0], -p[1], -p[2], 0, function () { draw(b); });
            b.finish(g);
          }
          return g;
        },
        light: function (part, at, o) {
          const a = new THREE.Object3D(), p = pivots[part];
          a.position.set(at[0] - p[0], at[1] - p[1], at[2] - p[2]);
          parts[part].add(a);
          lights.push(Object.assign({ anchor: a, color: [1, 0.56, 0.22], radius: 9, strength: 1.1 }, o));
        },
      });
    });
    // def.size: how large this one is, all of it together (1 = as drawn).
    // Its state (speeds, the ground under its feet) stays in its own
    // measure: whoever moves it multiplies by rig.size.
    const size = def.size || 1;
    root.scale.setScalar(size);
    return { type: type, size: size, def: def, root: root, parts: parts, pivots: pivots, rest: rest, lights: lights };
  };

  // Many at once (js/people.js): a rig's thirty-odd meshes, one for each
  // part and texture, melted into one, so it costs one draw. The parts
  // stay as they are, to be posed; every corner knows which of them
  // moves it. `rigs`: all there are, so that they share one picture of
  // everything they wear. Nothing about how they look changes.
  // Cloth that bends corner by corner (skirts: js/models/walker.js) goes
  // on writing to its own mesh on the hips, unseen, whose corners are
  // now a stretch of the melted one's.
  Game.meltRigs = function (rigs) {
    const found = rigs.map(function (rig) {
      const meshes = [];
      rig.root.traverse(function (o) { if (o.isMesh) meshes.push(o); });
      const cloth = function (m) { return m.parent === rig.parts.hips ? 0 : 1; };
      return meshes.sort(function (a, b) { return cloth(a) - cloth(b); }); // (the hips first: one stretch to send)
    });
    const worn = {};
    found.forEach(function (meshes) { meshes.forEach(function (m) { worn[m.userData.texture] = true; }); });
    const atlas = Game.packTextures(Object.keys(worn));
    const boned = found.map(function (meshes) { return Array.from(new Set(meshes.map(function (m) { return m.parent; }))); });
    const most = Math.max.apply(null, boned.map(function (b) { return b.length; }));
    rigs.forEach(function (rig, i) {
      const bones = boned[i], meshes = found[i];
      const material = Game.makeRigMaterial(atlas, bones.map(function (b) { return b.matrixWorld; }), most);
      const total = meshes.reduce(function (n, m) { return n + m.geometry.attributes.position.count; }, 0);
      const geo = new THREE.BufferGeometry(), out = { position: 3, normal: 3, uv: 2, color: 3, bone: 1, tex: 1 };
      Object.keys(out).forEach(function (k) { out[k] = new THREE.BufferAttribute(new Float32Array(total * out[k]), out[k]); geo.setAttribute(k, out[k]); });
      let at = 0, bending = 0;
      meshes.forEach(function (m) {
        const from = m.geometry.attributes, n = from.position.count;
        ["position", "normal", "uv", "color"].forEach(function (k) { out[k].array.set(from[k].array, at * out[k].itemSize); });
        out.bone.array.fill(bones.indexOf(m.parent), at, at + n);
        out.tex.array.fill(atlas.index[m.userData.texture], at, at + n);
        at += n;
        if (m.parent !== rig.parts.hips) { m.parent.remove(m); return; }
        bending = at * 3;
        const own = new THREE.BufferAttribute(out.position.array.subarray((at - n) * 3, at * 3), 3);
        Object.defineProperty(own, "needsUpdate", { set: function () {
          out.position.updateRange.offset = 0;
          out.position.updateRange.count = bending;
          out.position.needsUpdate = true;
        } });
        m.geometry.setAttribute("position", own);
        m.visible = false;
      });
      const mesh = new THREE.Mesh(geo, material);
      mesh.frustumCulled = false; // (its corners aren't where the parts put them)
      rig.root.add(mesh);
    });
  };

  // ---- Shared animation helpers -----------------------------------
  const TAU = Math.PI * 2;
  Game.anim = {
    TAU: TAU,
    // 0..1, wrapped.
    wrap: function (x) { return x - Math.floor(x); },
    // Smooth 0..1..0 bump over 0..1.
    hump: function (u) { return Math.sin(Math.PI * Game.clamp(u, 0, 1)); },
    // Eases 0..1 in and out.
    ease: function (u) { u = Game.clamp(u, 0, 1); return u * u * (3 - 2 * u); },
    // Moves `from` towards `to`, at most `rate` per second.
    approach: function (from, to, rate, dt) {
      const d = to - from, s = rate * dt;
      return Math.abs(d) <= s ? to : from + Math.sign(d) * s;
    },
    // Follows `to` smoothly: a share `speed` per second, in any frame rate.
    follow: function (from, to, speed, dt) { return from + (to - from) * (1 - Math.exp(-speed * dt)); },

    // Two-bone leg in the y/z plane, from a hip to a foot target.
    // Angles are like rotation.x on a part hanging straight down:
    // positive swings its lower end backwards (-z). bend +1 puts the
    // joint forwards (a horse's knee), -1 backwards (its hock).
    // A foot out of reach pulls the lower bone longer, up to `stretch`
    // (1.2 = a fifth): at 240 lines nobody sees that, but everybody
    // sees a hoof hanging in the air.
    // Returns { upper, lower, stretch }: world angles of both bones and
    // how much longer the lower one has to be (its scale.y).
    reach: function (hip, foot, l1, l2, bend, stretch) {
      const dz = foot[1] - hip[1], dy = foot[0] - hip[0], far = Math.hypot(dz, dy);
      const k = Game.clamp((far - l1) / l2 + 1e-4, 1, stretch || 1);
      l2 *= k;
      const d = Game.clamp(far, Math.abs(l1 - l2) + 1e-3, l1 + l2 - 1e-4);
      const toFoot = Math.atan2(-dz, -dy);
      const inner = Math.acos(Game.clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1));
      const upper = toFoot - bend * inner;
      const ky = hip[0] - Math.cos(upper) * l1, kz = hip[1] - Math.sin(upper) * l1;
      const lower = Math.atan2(-(foot[1] - kz), -(foot[0] - ky));
      return { upper: upper, lower: lower, stretch: k };
    },
  };
})();
