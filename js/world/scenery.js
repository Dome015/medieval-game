// ------------------------------------------------------------------
// Scenery: placed objects, melted together. A graphics card draws one
// big mesh much faster than a thousand small ones, so everything in a
// square becomes a few meshes: all textures sit in one atlas (see
// Game.atlas), and only the side rule (one side, or both for cutouts)
// and, far off, windows and doors keep meshes apart. Every corner
// still knows which object it belongs to, so objects fade in and out
// with distance one by one.
//
//   up close           the model as it was built
//   from FULL metres   its large faces only, found automatically
//   from its reach on  nothing; the larger the object, the further
//
// Trees turn into flat pictures instead (js/world/trees.js).
// ------------------------------------------------------------------
(function () {
  "use strict";

  const FULL = 150;
  const TREE_FULL = 80;        // trees, and where their pictures take over
  const REACH_PER_METRE = 250; // an object this many times its size away is a dot
  const LARGE = 0.28;          // m2: smaller faces are left out from afar

  // Build one object on its own. Returns its meshes by texture, in
  // place, and whatever moves or shines separately.
  const still = new Map(); // id -> { reach, sets } for the far version
  function bake(obj) {
    const holder = new THREE.Group();
    const root = Game.buildModel(holder, obj);
    if (!root) return null;
    root.updateMatrixWorld(true);
    const sets = {}, loose = [], box = new THREE.Box3();
    root.children.slice().forEach(function (part) {
      if (!part.isMesh) { loose.push(part); return; }
      part.geometry.applyMatrix4(part.matrixWorld);
      part.geometry.computeBoundingBox();
      box.union(part.geometry.boundingBox);
      const a = part.geometry.attributes;
      sets[part.userData.texture] = { p: a.position.array, n: a.normal.array, uv: a.uv.array, c: a.color.array };
    });
    const tall = box.isEmpty() ? 1 : Math.max(box.max.y - box.min.y - 0.5, (box.max.x - box.min.x) * 0.6, (box.max.z - box.min.z) * 0.6);
    const reach = Game.clamp(tall * REACH_PER_METRE, 60, Game.land.FARTHEST);
    const baked = { x: obj.x, z: obj.z, sets: sets, loose: loose, root: root, reach: reach, height: box.isEmpty() ? 1 : box.max.y - root.position.y };
    if (!still.has(obj.id)) still.set(obj.id, { reach: reach, height: baked.height, sets: isTree(obj) ? {} : largeFaces(sets) });
    return baked;
  }

  function isTree(obj) { return !!(Game.models[obj.type] || {}).tree; }

  // The faces that still matter from afar: the large ones, and lights.
  function largeFaces(sets) {
    const out = {};
    Object.keys(sets).forEach(function (tex) {
      const s = sets[tex], least = Game.textureInfo[tex].glow ? 0.1 : LARGE, keep = [];
      for (let i = 0; i < s.p.length; i += 9) {
        const ax = s.p[i + 3] - s.p[i], ay = s.p[i + 4] - s.p[i + 1], az = s.p[i + 5] - s.p[i + 2];
        const bx = s.p[i + 6] - s.p[i], by = s.p[i + 7] - s.p[i + 1], bz = s.p[i + 8] - s.p[i + 2];
        if (Math.hypot(ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx) / 2 > least) keep.push(i / 9);
      }
      if (!keep.length) return;
      const pick = function (from, size) {
        const to = new Float32Array(keep.length * size);
        keep.forEach(function (t, k) { to.set(from.subarray(t * size, t * size + size), k * size); });
        return to;
      };
      out[tex] = { p: pick(s.p, 9), n: pick(s.n, 9), uv: pick(s.uv, 6), c: pick(s.c, 9) };
    });
    return out;
  }

  // The far version, and how far the object can be seen at all.
  function farVersion(obj) {
    if (!still.has(obj.id)) {
      // Only its looks are wanted: what it adds to the world is not.
      const shared = Game.placed, scratch = {};
      Object.keys(shared).forEach(function (kind) { scratch[kind] = []; });
      Game.placed = scratch;
      let baked;
      try { baked = bake(obj); } finally { Game.placed = shared; }
      if (baked) discard(baked);
      else still.set(obj.id, { reach: 0, height: 1, sets: {} });
    }
    return still.get(obj.id);
  }

  function discard(baked) {
    baked.root.traverse(function (o) { if (o.geometry) o.geometry.dispose(); });
  }

  // Collects objects by texture, then melts them into a few meshes.
  // Places are kept relative to x, z: exact however large the map is.
  function Pot(x, z) {
    this.x = x;
    this.z = z;
    this.parts = {};
  }
  Pot.prototype.add = function (sets, x, z, from, to) {
    Object.keys(sets).forEach(function (tex) {
      (this.parts[tex] = this.parts[tex] || []).push({ set: sets[tex], home: [x, z, from, to] });
    }, this);
  };
  // All textures of a kind go into one mesh, over the atlas: a square
  // is drawn in two or three draws, however many textures it uses.
  Pot.prototype.pour = function* (group, far) {
    const classes = {}, index = Game.atlas().index;
    Object.keys(this.parts).forEach(function (tex) {
      const kind = Game.atlasClass(tex, far);
      (classes[kind] = classes[kind] || []).push(tex);
    });
    for (const kind of Object.keys(classes)) {
      const list = [];
      classes[kind].forEach(function (tex) {
        this.parts[tex].forEach(function (part) { list.push({ set: part.set, home: part.home, tex: index[tex] }); });
      }, this);
      const n = list.reduce(function (sum, part) { return sum + part.set.p.length / 3; }, 0);
      const p = new Float32Array(n * 3), nor = new Int8Array(n * 4), uv = new Float32Array(n * 2);
      const c = new Uint8Array(n * 4), home = new Float32Array(n * 4);
      const which = new Uint8Array(n * 4); // (one number each, but cards want theirs four bytes apart)
      let o = 0, worked = 0;
      for (const part of list) {
        const s = part.set, count = s.p.length / 3;
        which.fill(part.tex, o * 4, (o + count) * 4);
        for (let i = 0; i < count; i++, o++) {
          p[o * 3] = s.p[i * 3] - this.x; p[o * 3 + 1] = s.p[i * 3 + 1]; p[o * 3 + 2] = s.p[i * 3 + 2] - this.z;
          nor[o * 4] = s.n[i * 3] * 127; nor[o * 4 + 1] = s.n[i * 3 + 1] * 127; nor[o * 4 + 2] = s.n[i * 3 + 2] * 127;
          uv[o * 2] = s.uv[i * 2]; uv[o * 2 + 1] = s.uv[i * 2 + 1];
          c[o * 4] = c[o * 4 + 1] = c[o * 4 + 2] = Math.min(255, s.c[i * 3] * 204); // 204 = 255 / 1.25
          home[o * 4] = part.home[0]; home[o * 4 + 1] = part.home[1];
          home[o * 4 + 2] = part.home[2]; home[o * 4 + 3] = part.home[3];
          if (++worked % 1500 === 0) yield;
        }
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.BufferAttribute(p, 3));
      geo.setAttribute("normal", new THREE.BufferAttribute(nor, 4, true));
      geo.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
      geo.setAttribute("color", new THREE.BufferAttribute(c, 4, true));
      geo.setAttribute("home", new THREE.BufferAttribute(home, 4));
      geo.setAttribute("tex", new THREE.BufferAttribute(which, 4));
      geo.computeBoundingSphere();
      const mesh = new THREE.Mesh(geo, Game.atlasMaterial(kind, far ? FAR : NEAR));
      mesh.position.set(this.x, 0, this.z);
      mesh.matrixAutoUpdate = false;
      mesh.updateMatrix();
      group.add(mesh);
      yield;
    }
  };
  const NEAR = { homes: true }, FAR = { homes: true, far: true };

  Game.scenery = {
    FULL: FULL, TREE_FULL: TREE_FULL, NEAR: NEAR, FAR: FAR,
    bake: bake,
    isTree: isTree,
    farVersion: farVersion,
    Pot: Pot,
    forget: function () { still.clear(); },
    // A moving part, such as a boat: drawn on its own, same fading.
    fade: function (part, x, z, to) {
      part.traverse(function (m) {
        if (!m.isMesh) return;
        const n = m.geometry.attributes.position.count, home = new Float32Array(n * 4), old = m.geometry.attributes.color.array;
        const c = new Float32Array(n * 4);
        for (let i = 0; i < n; i++) { home[i * 4] = x; home[i * 4 + 1] = z; home[i * 4 + 3] = to; }
        for (let i = 0; i < n; i++) c[i * 4] = c[i * 4 + 1] = c[i * 4 + 2] = old[i * 3] / 1.25;
        m.geometry.setAttribute("home", new THREE.BufferAttribute(home, 4));
        m.geometry.setAttribute("color", new THREE.BufferAttribute(c, 4));
        m.material = Game.material(m.userData.texture, NEAR);
      });
    },
  };
})();
