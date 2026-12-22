// ------------------------------------------------------------------
// Model registry. Every placeable thing is a model type, defined in
// js/models/ with Game.defineModel.
//
// A placed object in a map file looks like:
//   { id, type, x, z, rotY, scale, seed, params }
//
// A model that stands on a few points, rather than on a foundation,
// lists them as `rest: [[x, y, z], ...]` (y = 0 where it touches): it
// is then tilted to the slope and lifted so none of them sinks (see
// Game.settle below; `maxTilt` limits the lean, default 0.6 rad).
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
    colliders: [], // {type:"circle",x,z,r} | {type:"box",x,z,hw,hd,rotY}, and top, high, bare: see measureTops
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
      // o: { night: burns only from dusk to dawn, size (1): of the flames }
      emit: function (kind, x, y, z, o) {
        placed.emitters.push(Object.assign({ anchor: anchor(x, y, z), kind: kind }, o));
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

  // ---- Resting on the ground --------------------------------------
  // One rule for anything that stands on a few points (wheels, feet,
  // the corners of a crate): tilt it to fit the ground under those
  // points, then lift it just enough that none of them is below the
  // ground. On a twisted patch some points float a little; none sinks.
  //
  // It stands on what you would (Game.world.standAt): a bridge's deck,
  // or the ground.
  //
  // contacts: [[lx, ly, lz], ...] in the thing's own space (front +z),
  // usually with ly = 0 where it meets the ground. The tilt goes into
  // rotation (pitch, rotY, roll) with rotation.order "YXZ".
  const tiltQ = new THREE.Quaternion(), tiltE = new THREE.Euler(), tiltV = new THREE.Vector3();
  Game.settle = {
    // The tilt of the plane that best fits the ground under the contacts.
    fit: function (x, z, rotY, contacts, scale, maxTilt) {
      const k = scale || 1, c = Math.cos(rotY), s = Math.sin(rotY), n = contacts.length;
      let mx = 0, mz = 0, mh = 0;
      const pts = contacts.map(function (p) {
        const lx = p[0] * k, lz = p[2] * k;
        const h = Game.world.standAt(x + lx * c + lz * s, z - lx * s + lz * c);
        mx += lx; mz += lz; mh += h;
        return [lx, lz, h];
      });
      mx /= n; mz /= n; mh /= n;
      let xx = 0, xz = 0, zz = 0, xh = 0, zh = 0;
      pts.forEach(function (p) {
        const dx = p[0] - mx, dz = p[1] - mz, dh = p[2] - mh;
        xx += dx * dx; xz += dx * dz; zz += dz * dz; xh += dx * dh; zh += dz * dh;
      });
      // Slopes across (b) and along (c); with the points all in a line,
      // only the slope along that line is known.
      const det = xx * zz - xz * xz;
      let b = 0, along = 0;
      if (det > 1e-9) { b = (xh * zz - zh * xz) / det; along = (zh * xx - xh * xz) / det; }
      else { b = xx > 1e-9 ? xh / xx : 0; along = zz > 1e-9 ? zh / zz : 0; }
      const most = maxTilt == null ? 0.6 : maxTilt;
      const pitch = Game.clamp(-Math.atan(along), -most, most);
      return { pitch: pitch, roll: Game.clamp(Math.atan(b * Math.cos(pitch)), -most, most) };
    },
    // The lowest height that keeps every contact on or above the ground.
    lift: function (x, z, rotY, pitch, roll, contacts, scale) {
      const k = scale || 1;
      tiltQ.setFromEuler(tiltE.set(pitch, rotY, roll, "YXZ"));
      let y = -Infinity;
      for (let i = 0; i < contacts.length; i++) {
        const p = contacts[i];
        tiltV.set(p[0] * k, p[1] * k, p[2] * k).applyQuaternion(tiltQ);
        y = Math.max(y, Game.world.standAt(x + tiltV.x, z + tiltV.z) - tiltV.y);
      }
      return y;
    },
    // Both at once: { y, pitch, roll }.
    rest: function (x, z, rotY, contacts, scale, maxTilt) {
      const t = this.fit(x, z, rotY, contacts, scale, maxTilt);
      t.y = this.lift(x, z, rotY, t.pitch, t.roll, contacts, scale);
      return t;
    },
  };

  // ---- How high things are ------------------------------------------
  // Gives each low collider its `top`, a height in the world, measured
  // from the triangles drawn over it: what a jump may clear, or land on
  // (js/player.js). No top: too high to cross, or with a roof over it.
  // `bare`: nothing to stand on up there. A thin one, such as a fence,
  // is that, and as it follows the ground it has its height above that
  // instead, as `high`.
  const LOW = 1.7, THIN = 0.15, STEP = 0.2;
  function measureTops(group, colliders, foot) {
    group.updateMatrixWorld(true);
    const v = new THREE.Vector3(), tris = [];
    group.traverse(function (mesh) {
      const at = mesh.isMesh && mesh.geometry.attributes.position;
      if (!at) return;
      const index = mesh.geometry.index, n = index ? index.count : at.count, pts = new Float32Array(at.count * 3);
      for (let i = 0; i < at.count; i++) v.fromBufferAttribute(at, i).applyMatrix4(mesh.matrixWorld).toArray(pts, i * 3);
      tris.push({ pts: pts, index: index, n: n });
    });
    colliders.forEach(function (c) {
      const thin = c.type === "box" && Math.min(c.hw, c.hd) < THIN;
      const round = c.type === "circle", hw = round ? c.r : c.hw, hd = round ? c.r : c.hd;
      const cos = Math.cos(c.rotY || 0), sin = Math.sin(c.rotY || 0), T = [0, 0, 0, 0, 0, 0, 0, 0, 0], over = [0, 0, 0];
      // The surface seen from above, on a grid of points.
      const nx = Math.max(1, Math.ceil(hw * 2 / STEP)), nz = Math.max(1, Math.ceil(hd * 2 / STEP)), seen = new Float32Array(nx * nz).fill(-1e9);
      let top = -Infinity;
      for (const m of tris) for (let i = 0; i < m.n; i += 3) {
        for (let k = 0; k < 3; k++) {
          const j = (m.index ? m.index.getX(i + k) : i + k) * 3, dx = m.pts[j] - c.x, dz = m.pts[j + 2] - c.z;
          over[k] = j;
          T[k * 3] = dx * cos - dz * sin; T[k * 3 + 1] = m.pts[j + 1]; T[k * 3 + 2] = dx * sin + dz * cos;
        }
        const x0 = Math.min(T[0], T[3], T[6]), x1 = Math.max(T[0], T[3], T[6]), z0 = Math.min(T[2], T[5], T[8]), z1 = Math.max(T[2], T[5], T[8]);
        if (x1 < -hw || x0 > hw || z1 < -hd || z0 > hd) continue;
        if (round && Math.hypot(Game.clamp(0, x0, x1), Game.clamp(0, z0, z1)) > c.r) continue;
        for (let k = 0; k < 3; k++) {
          const j = over[k], y = m.pts[j + 1] - (thin ? Game.world.standAt(m.pts[j], m.pts[j + 2]) : foot);
          if (y > top) top = y; // (above the ground)
        }
        if (top > LOW) return;
        if (thin) continue;
        const det = (T[5] - T[8]) * (T[0] - T[6]) + (T[6] - T[3]) * (T[2] - T[8]);
        if (Math.abs(det) < 1e-6) continue; // (upright)
        const cx = function (i) { return -hw + (i + 0.5) / nx * hw * 2; }, cz = function (j) { return -hd + (j + 0.5) / nz * hd * 2; };
        for (let a = Math.max(0, Math.floor((x0 + hw) / hw / 2 * nx - 0.5)); a < nx && cx(a) <= x1; a++) {
          for (let b = Math.max(0, Math.floor((z0 + hd) / hd / 2 * nz - 0.5)); b < nz && cz(b) <= z1; b++) {
            const p = ((T[5] - T[8]) * (cx(a) - T[6]) + (T[6] - T[3]) * (cz(b) - T[8])) / det, q = ((T[8] - T[2]) * (cx(a) - T[6]) + (T[0] - T[6]) * (cz(b) - T[8])) / det;
            if (p >= -1e-3 && q >= -1e-3 && p + q <= 1.001) seen[a * nz + b] = Math.max(seen[a * nz + b], p * T[1] + q * T[4] + (1 - p - q) * T[7]);
          }
        }
      }
      if (top === -Infinity) return; // nothing drawn there
      if (thin) { c.high = top; c.bare = true; return; }
      // Stand at the height of most of it, if most of it is there.
      const levels = [];
      for (let a = 0; a < nx; a++) for (let b = 0; b < nz; b++) if (!round || Math.hypot((a + 0.5) / nx * 2 - 1, (b + 0.5) / nz * 2 - 1) < 1) levels.push(seen[a * nz + b]);
      levels.sort(function (a, b) { return b - a; });
      const level = levels[Math.floor(levels.length * 0.4)];
      if (level > foot + 0.1 && foot + top - level < 0.5) c.top = level;
      else { c.top = foot + top; c.bare = true; }
    });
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
    // Models that stand on a few points (def.rest) lean with the slope
    // and never sink a corner or a wheel; the rest stay upright and deal
    // with slopes themselves (foundations, through site.ground).
    if (def.rest) {
      const t = Game.settle.rest(obj.x, obj.z, obj.rotY || 0, def.rest, obj.scale || 1, def.maxTilt);
      group.position.y = t.y;
      group.rotation.order = "YXZ";
      group.rotation.set(t.pitch, obj.rotY || 0, t.roll);
    }
    const before = Game.placed.colliders.length;
    Game.withSeed(obj.seed || 1, function () {
      const b = new Game.Builder();
      b.solid = !!def.solid;
      b.smooth = !!def.smooth;
      b.crease = def.crease;
      def.build(b, makeSite(group, obj), Object.assign({}, def.defaults, obj.params));
      b.finish(group);
    });
    const own = Game.placed.colliders.slice(before);
    if (own.length) measureTops(group, own, Game.world.heightAt(obj.x, obj.z));
    group.traverse(function (child) { child.userData.objectId = obj.id; });
    scene.add(group);
    return group;
  };
})();
