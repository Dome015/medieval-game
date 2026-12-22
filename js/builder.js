// ------------------------------------------------------------------
// Mesh builder: models are written as a list of simple solids, and
// come out as one mesh per texture.
//
//   b.box("stone", 2, 1, 2, 0, 0, 0)     width, height, depth, at x, y, z
//                                        (y is the BOTTOM of the box)
//   b.at(x, y, z, rot, function () {})   draw inside a moved/turned frame;
//                                        rot = angle around y, or {x, y, z}
//
// Textures are laid out in metres, never stretched to fit, so texels
// are the same size everywhere. Wood-like textures (`grain`) run along
// the longest side. Pictures such as doors (`fit`) fill their face.
//
// Corners are darkened towards the ground (b.grime), which stands in
// for the shadows PS1 games baked into their vertex colours.
// ------------------------------------------------------------------
(function () {
  "use strict";

  const V = function (x, y, z) { return new THREE.Vector3(x, y, z); };

  Game.Builder = function () {
    this.sets = {};
    this.matrix = new THREE.Matrix4();
    this.grime = { from: 0, to: 1.5, dark: 0.6 }; // null = none
    this.shade = 1;
  };
  const B = Game.Builder.prototype;

  B.at = function (x, y, z, rot, fn) {
    const saved = this.matrix;
    const r = typeof rot === "number" ? { y: rot } : rot || {};
    this.matrix = saved.clone().multiply(new THREE.Matrix4().compose(
      V(x, y, z),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(r.x || 0, r.y || 0, r.z || 0, "YXZ")),
      V(1, 1, 1)));
    fn.call(this, this);
    this.matrix = saved;
  };

  // Everything drawn in fn gets multiplied by a brightness.
  B.tinted = function (shade, fn) {
    const saved = this.shade;
    this.shade = saved * shade;
    fn.call(this, this);
    this.shade = saved;
  };

  B._vertex = function (tex, p, u, v, n) {
    const set = this.sets[tex] || (this.sets[tex] = { p: [], n: [], uv: [], c: [] });
    let c = this.shade;
    if (this.grime) {
      const g = this.grime;
      c *= Game.lerp(g.dark, 1, Game.clamp((p.y - g.from) / (g.to - g.from), 0, 1));
    }
    set.p.push(p.x, p.y, p.z);
    set.n.push(n.x, n.y, n.z);
    set.uv.push(u, v);
    set.c.push(c, c, c);
  };

  function size(tex) {
    const info = Game.textureInfo[tex];
    if (!info) throw new Error("Unknown texture: " + tex);
    return info;
  }

  // Corners anticlockwise from outside: bottom-left, bottom-right,
  // top-right, top-left. o.u / o.v shift the texture (metres);
  // o.turn runs it sideways; o.up lights it like the ground.
  B.quad = function (tex, p0, p1, p2, p3, o) {
    o = o || {};
    const info = size(tex), m = info.metres;
    const ps = [p0, p1, p2, p3];
    const along = p1.clone().sub(p0).normalize();
    let uv = ps.map(function (p, i) {
      if (info.fit && !o.metres) return [i === 1 || i === 2 ? 1 : 0, i > 1 ? 1 : 0];
      const d = p.clone().sub(p0);
      const s = d.dot(along);
      const t = Math.sqrt(Math.max(0, d.lengthSq() - s * s));
      return o.turn
        ? [(t + (o.v || 0)) / m[0], (s + (o.u || 0)) / m[1]]
        : [(s + (o.u || 0)) / m[0], (t + (o.v || 0)) / m[1]];
    });
    if (o.uv) uv = o.uv;
    const q = ps.map(function (p) { return p.clone().applyMatrix4(this.matrix); }, this);
    const n = o.up ? V(0, 1, 0)
      : q[1].clone().sub(q[0]).cross(q[2].clone().sub(q[0]));
    if (n.lengthSq() < 1e-12) n.copy(q[2]).sub(q[0]).cross(q[3].clone().sub(q[0]));
    n.normalize();
    [0, 1, 2, 0, 2, 3].forEach(function (i) {
      this._vertex(tex, q[i], uv[i][0], uv[i][1], n);
    }, this);
    // Cutouts and solid models (rigs) show from both sides already: a
    // second copy in the same place would fight with the first and
    // flicker.
    if (o.double && !info.cutout && !this.solid) this.quad(tex, p1, p0, p3, p2, Object.assign({}, o, {
      double: false, uv: [uv[1], uv[0], uv[3], uv[2]],
    }));
  };

  // Triangle textured by its x/y (or z/y, x/z) position, whichever
  // plane it mostly faces.
  B.tri = function (tex, a, b, c, o) {
    o = o || {};
    const m = size(tex).metres;
    const ln = b.clone().sub(a).cross(c.clone().sub(a));
    const ax = Math.abs(ln.x), ay = Math.abs(ln.y), az = Math.abs(ln.z);
    const q = [a, b, c].map(function (p) { return p.clone().applyMatrix4(this.matrix); }, this);
    const n = o.up ? V(0, 1, 0)
      : q[1].clone().sub(q[0]).cross(q[2].clone().sub(q[0])).normalize();
    [a, b, c].forEach(function (p, i) {
      const s = ax > ay && ax > az ? p.z : p.x, t = ay > ax && ay > az ? p.z : p.y;
      if (o.uv) this._vertex(tex, q[i], o.uv[i][0], o.uv[i][1], n);
      else this._vertex(tex, q[i], (s + (o.u || 0)) / m[0], (t + (o.v || 0)) / m[1], n);
    }, this);
    if (o.double && !size(tex).cutout && !this.solid) this.tri(tex, a, c, b, Object.assign({}, o, { double: false }));
  };

  // o: { grain: "x"|"y"|"z", v0: height where the texture starts,
  //      open: "top bottom ..." faces to leave out, taper: top scale }
  B.box = function (tex, w, h, d, x, y, z, o) {
    o = o || {};
    const info = size(tex);
    const grain = o.grain || (info.grain
      ? (h >= w && h >= d ? "y" : w >= d ? "x" : "z") : "y");
    // Grained pieces start anywhere on the plank, so no two match.
    const ou = info.grain ? Math.floor(Game.rng() * info.width) / info.width * info.metres[0] : 0;
    const ov = info.grain ? Math.floor(Game.rng() * info.height) / info.height * info.metres[1] : 0;
    const k = o.taper || 1;
    const x0 = x - w / 2, x1 = x + w / 2, z0 = z - d / 2, z1 = z + d / 2, y1 = y + h;
    const tx0 = x - w / 2 * k, tx1 = x + w / 2 * k, tz0 = z - d / 2 * k, tz1 = z + d / 2 * k;
    const v = y - (o.v0 || 0) + ov;
    const open = o.open || "";
    const self = this;
    function face(name, a, b, c, e, u, vv, turn) {
      if (open.indexOf(name) >= 0) return;
      self.quad(tex, a, b, c, e,
        turn ? { turn: true, u: u + ov, v: vv + ou } : { u: u + ou, v: vv });
    }
    face("front", V(x0, y, z1), V(x1, y, z1), V(tx1, y1, tz1), V(tx0, y1, tz1), x0, v, grain === "x");
    face("back", V(x1, y, z0), V(x0, y, z0), V(tx0, y1, tz0), V(tx1, y1, tz0), -x1, v, grain === "x");
    face("right", V(x1, y, z1), V(x1, y, z0), V(tx1, y1, tz0), V(tx1, y1, tz1), -z1, v, grain === "z");
    face("left", V(x0, y, z0), V(x0, y, z1), V(tx0, y1, tz1), V(tx0, y1, tz0), z0, v, grain === "z");
    face("top", V(tx0, y1, tz1), V(tx1, y1, tz1), V(tx1, y1, tz0), V(tx0, y1, tz0), x0, -z1 + ov, grain === "x");
    face("bottom", V(x0, y, z0), V(x1, y, z0), V(x1, y, z1), V(x0, y, z1), x0, z0 + ov, grain === "x");
  };

  // A picture standing on its own (door, window), facing +z.
  B.panel = function (tex, w, h, x, y, z) {
    this.quad(tex, V(x - w / 2, y, z), V(x + w / 2, y, z),
      V(x + w / 2, y + h, z), V(x - w / 2, y + h, z));
  };

  // Round shapes: rings of [radius, height] from bottom to top.
  // o: { x, y, z, cap: texture | false, bottom: bool, double, arc }
  B.lathe = function (tex, rings, sides, o) {
    o = o || {};
    const m = size(tex).metres, self = this;
    const x = o.x || 0, y = o.y || 0, z = o.z || 0;
    const widest = Math.max.apply(null, rings.map(function (r) { return r[0]; }));
    const around = Math.max(1, Math.round(2 * Math.PI * widest / m[0])); // whole repeats
    const twist = o.twist || 0;
    function point(r, i) {
      const a = (i / sides) * Math.PI * 2 + twist;
      return V(x + Math.sin(a) * r[0], y + r[1], z + Math.cos(a) * r[0]);
    }
    let v = o.v || 0;
    for (let k = 0; k + 1 < rings.length; k++) {
      const a = rings[k], b = rings[k + 1];
      const v1 = v + Math.hypot(b[0] - a[0], b[1] - a[1]) / m[1];
      for (let i = 0; i < sides; i++) {
        const u0 = i / sides * around, u1 = (i + 1) / sides * around;
        self.quad(tex, point(a, i), point(a, i + 1), point(b, i + 1), point(b, i),
          { uv: [[u0, v], [u1, v], [u1, v1], [u0, v1]], double: o.double });
      }
      v = v1;
    }
    function disc(r, up) {
      const ct = o.cap || tex, fit = size(ct).fit, cm = size(ct).metres;
      const at = function (i) {
        const p = point(r, i), dx = p.x - x, dz = p.z - z;
        return { p: p, uv: fit ? [0.5 + dx / r[0] / 2, 0.5 + dz / r[0] / 2] : [dx / cm[0], dz / cm[1]] };
      };
      const a = at(0);
      for (let i = 1; i + 1 < sides; i++) {
        const c = up ? at(i) : at(i + 1), d = up ? at(i + 1) : at(i);
        self.tri(ct, a.p, c.p, d.p, { uv: [a.uv, c.uv, d.uv] });
      }
    }
    const last = rings[rings.length - 1];
    if (o.cap !== false && last[0] > 0.001) disc(last, true);
    if (o.bottom) disc(rings[0], false);
  };

  // Tapered limb between two points. Open ended: bury both ends.
  B.tube = function (tex, from, to, r0, r1, sides, o) {
    const dir = to.clone().sub(from), length = dir.length();
    const q = new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), dir.normalize());
    const saved = this.matrix;
    this.matrix = saved.clone().multiply(new THREE.Matrix4().compose(from, q, V(1, 1, 1)));
    this.lathe(tex, [[r0, 0], [r1, length]], sides || 5,
      Object.assign({ cap: false, v: Math.floor(Game.rng() * 8) / 8 }, o));
    this.matrix = saved;
  };

  // A body grown through rings: [{ at: [x, y, z], w, h }, ...]. Each
  // ring is an oval, w across and h deep (half sizes), facing along the
  // line, so trunks, necks and limbs can bend. A ring's `shape(angle)`,
  // if it has one, scales its radius round the oval (to push out a
  // nose, say). Its flat sides face
  // left/right; h lies in the plane of the line and o.side. Or a ring
  // may give its corners one by one, `pts: [[across, ahead], ...]`
  // (`sides` of them, in the order the angle goes round: from across,
  // through ahead), to shape it as freely as a head needs.
  //   o: { side: [x, y, z] where w points (default across, +x),
  //        start, end: cap texture or true (same) | false,
  //        fit: the texture covers the whole body once,
  //        turn: rings turned by that part of a side; 0.5 gives
  //        flat top, bottom and sides with an even count,
  //        fan: each quad in four triangles round its middle, so a line
  //        painted down the middle of a tapering side stays straight
  //        (two triangles bend it where they meet) }
  B.loft = function (tex, rings, sides, o) {
    o = o || {};
    const m = size(tex).metres, fit = o.fit;
    const pts = rings.map(function (r) { return V(r.at[0], r.at[1], r.at[2]); });
    const side0 = o.side ? V(o.side[0], o.side[1], o.side[2]).normalize() : V(1, 0, 0);
    const circ = [];
    const loops = rings.map(function (r, k) {
      const d = pts[Math.min(k + 1, pts.length - 1)].clone().sub(pts[Math.max(k - 1, 0)]).normalize();
      const x = side0.clone().addScaledVector(d, -d.dot(side0)).normalize();
      const u = d.clone().cross(x);
      const ring = [];
      let len = 0;
      for (let i = 0; i <= sides; i++) {
        const a = ((i + (o.turn || 0)) / sides) * Math.PI * 2;
        if (r.pts) { // corners given one by one: [across, ahead] in the ring's plane
          const c = r.pts[i % sides];
          ring.push(pts[k].clone().addScaledVector(x, c[0]).addScaledVector(u, c[1]));
        } else {
          const f = r.shape ? r.shape(a) : 1; // a ring may bulge somewhere (a nose)
          ring.push(pts[k].clone().addScaledVector(x, Math.cos(a) * r.w * f).addScaledVector(u, Math.sin(a) * r.h * f));
        }
        if (i) len += ring[i].distanceTo(ring[i - 1]);
      }
      circ.push(len);
      return ring;
    });
    let along = 0, total = 0;
    for (let k = 1; k < pts.length; k++) total += pts[k].distanceTo(pts[k - 1]);
    for (let k = 0; k + 1 < loops.length; k++) {
      const step = pts[k + 1].distanceTo(pts[k]);
      const v0 = fit ? along / total : along / m[1], v1 = fit ? (along + step) / total : (along + step) / m[1];
      for (let i = 0; i < sides; i++) {
        const u0 = fit ? i / sides : i / sides * circ[k] / m[0], u1 = fit ? (i + 1) / sides : (i + 1) / sides * circ[k] / m[0];
        const p = [loops[k][i], loops[k][i + 1], loops[k + 1][i + 1], loops[k + 1][i]];
        const uv = [[u0, v0], [u1, v0], [u1, v1], [u0, v1]];
        if (o.fan) {
          const c = p[0].clone().add(p[1]).add(p[2]).add(p[3]).multiplyScalar(0.25), cu = [(u0 + u1) / 2, (v0 + v1) / 2];
          for (let j = 0; j < 4; j++) this.tri(tex, p[j], p[(j + 1) % 4], c, { uv: [uv[j], uv[(j + 1) % 4], cu] });
        } else this.quad(tex, p[0], p[1], p[2], p[3], { uv: uv });
      }
      along += step;
    }
    const self = this;
    function cap(ring, centre, outward, t) {
      for (let i = 0; i < sides; i++) {
        if (outward) self.tri(t, centre, ring[i], ring[i + 1]);
        else self.tri(t, centre, ring[i + 1], ring[i]);
      }
    }
    const last = loops.length - 1;
    if (o.start) cap(loops[0], pts[0], false, o.start === true ? tex : o.start);
    if (o.end) cap(loops[last], pts[last], true, o.end === true ? tex : o.end);
  };

  // Square-section beam between two points.
  B.beam = function (tex, from, to, thickness) {
    const dir = to.clone().sub(from), length = dir.length();
    const q = new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), dir.normalize());
    const saved = this.matrix;
    this.matrix = saved.clone().multiply(new THREE.Matrix4().compose(from, q, V(1, 1, 1)));
    this.box(tex, thickness, length, thickness, 0, 0, 0, { grain: "y" });
    this.matrix = saved;
  };

  // Lumpy faceted stone. Corners shared between faces move together,
  // so the surface never splits. 20 faces, or 8 for `pebble`s.
  B.rock = function (tex, rx, ry, rz, x, y, z, rough, pebble) {
    const geo = pebble ? new THREE.OctahedronGeometry(1) : new THREE.IcosahedronGeometry(1);
    // Lay pebbles on a flat side: point-up they look like pyramids.
    if (pebble) geo.rotateY(Math.PI / 4).rotateX(Math.atan(Math.SQRT2)).rotateY(Game.rng() * 6);
    const pos = geo.attributes.position, seed = Game.rng() * 100, moved = [];
    const k = rough == null ? 0.22 : rough;
    for (let i = 0; i < pos.count; i++) {
      const px = pos.getX(i), py = pos.getY(i), pz = pos.getZ(i);
      const s = Math.sin(Math.round(px * 90) * 12.9 + Math.round(py * 90) * 78.2 +
        Math.round(pz * 90) * 37.7 + seed) * 43758.5;
      const f = 1 + ((s - Math.floor(s)) - 0.5) * 2 * k;
      moved.push(V(x + px * f * rx, y + py * f * ry, z + pz * f * rz));
    }
    for (let i = 0; i < moved.length; i += 3) this.tri(tex, moved[i], moved[i + 1], moved[i + 2]);
    geo.dispose();
  };

  // See-through pictures of plants: `count` upright cards crossed at
  // one spot, lit like the ground they stand on.
  B.cards = function (tex, w, h, x, y, z, count, rotY) {
    for (let i = 0; i < count; i++) {
      this.at(x, y, z, (rotY || 0) + (i / count) * Math.PI, function () {
        this.quad(tex, V(-w / 2, 0, 0), V(w / 2, 0, 0), V(w / 2, h, 0), V(-w / 2, h, 0), { up: true });
      });
    }
  };

  // Smooth lighting, for bodies: each corner takes the mean facing of
  // the faces that meet there (across every texture), so light rolls
  // over a limb instead of breaking into flat panels with dark bands
  // at the edges. Only faces within about 50 degrees of each other
  // are averaged, so a real crease (a hat's brim, a shoe's sole)
  // stays sharp; `crease` (degrees) sets how far apart that is. A low
  // one (35) keeps the edges round a six- or eight-sided limb hard,
  // flat planes as on the player's fist, and smooths only along it.
  function smoothNormals(sets, crease) {
    const CREASE = Math.cos((crease || 50) * Math.PI / 180);
    const groups = new Map();
    const key = function (p, i) {
      return Math.round(p[i] * 2000) + "," + Math.round(p[i + 1] * 2000) + "," + Math.round(p[i + 2] * 2000);
    };
    Object.keys(sets).forEach(function (tex) {
      const s = sets[tex];
      for (let i = 0; i < s.p.length; i += 3) {
        const k = key(s.p, i);
        let g = groups.get(k);
        if (!g) groups.set(k, g = []);
        g.push(s.n, i);
      }
    });
    groups.forEach(function (g) {
      if (g.length <= 2) return;
      const faces = [];
      for (let j = 0; j < g.length; j += 2) faces.push([g[j][g[j + 1]], g[j][g[j + 1] + 1], g[j][g[j + 1] + 2]]);
      const out = faces.map(function (f) {
        let x = 0, y = 0, z = 0;
        faces.forEach(function (o) {
          if (f[0] * o[0] + f[1] * o[1] + f[2] * o[2] >= CREASE) { x += o[0]; y += o[1]; z += o[2]; }
        });
        const l = Math.hypot(x, y, z) || 1;
        return [x / l, y / l, z / l];
      });
      for (let j = 0; j < g.length; j += 2) {
        const n = g[j], i = g[j + 1], o = out[j / 2];
        n[i] = o[0]; n[i + 1] = o[1]; n[i + 2] = o[2];
      }
    });
  }

  // Pour everything drawn so far into `group`.
  B.finish = function (group) {
    if (this.smooth) smoothNormals(this.sets, this.crease);
    Object.keys(this.sets).forEach(function (tex) {
      const set = this.sets[tex];
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.Float32BufferAttribute(set.p, 3));
      geo.setAttribute("normal", new THREE.Float32BufferAttribute(set.n, 3));
      geo.setAttribute("uv", new THREE.Float32BufferAttribute(set.uv, 2));
      geo.setAttribute("color", new THREE.Float32BufferAttribute(set.c, 3));
      // Solid builders (rigs, and models that ask) show their own inside
      // through any gap; see Game.makeMaterial.
      const mesh = new THREE.Mesh(geo, Game.material(tex, this.solid ? { solid: true } : undefined));
      mesh.userData.texture = tex;
      group.add(mesh);
    }, this);
    this.sets = {};
    return group;
  };

  // ---- The atlas: every texture in one picture ---------------------
  // Each texture with its shrunken copies (none for cutouts, as on
  // their own), packed into rows. The shader repeats them by itself.
  // Built the first time it is asked for, once all textures exist.
  const COPIES = 8;
  let atlas = null;
  Game.atlas = function () {
    if (atlas) return atlas;
    // (Not the pictures only rigs wear: those have an atlas of their own, js/rig.js.)
    const names = Object.keys(Game.textures).filter(function (n) { return !(Game.textureInfo[n] || {}).rig; });
    // Corners name their texture in one byte (js/world/scenery.js).
    if (names.length > 256) throw new Error("the atlas holds 256 textures; make the texture number 16-bit");
    return atlas = Game.packTextures(names);
  };
  Game.packTextures = function (names) {
    const pieces = [];
    names.forEach(function (name, index) {
      const info = Game.textureInfo[name], image = Game.textures[name].image;
      if (!info || !image || !image.getContext) return; // not one of ours
      const w = image.width, h = image.height, raw = image.getContext("2d").getImageData(0, 0, w, h).data;
      // Upside down, as the graphics card has it (flipY): row 0 is v = 0.
      const full = new Uint8Array(w * h * 4);
      for (let y = 0; y < h; y++) full.set(raw.subarray((h - 1 - y) * w * 4, (h - y) * w * 4), y * w * 4);
      const levels = [{ w: w, h: h, data: full }];
      while (!info.cutout && !info.sharp && levels.length < COPIES) {
        const last = levels[levels.length - 1];
        if (last.w === 1 && last.h === 1) break;
        const lw = Math.max(1, Math.floor(w / (1 << levels.length))), lh = Math.max(1, Math.floor(h / (1 << levels.length)));
        const data = new Uint8Array(lw * lh * 4);
        for (let y = 0; y < lh; y++) {
          for (let x = 0; x < lw; x++) {
            const x0 = Math.floor(x * w / lw), x1 = Math.floor((x + 1) * w / lw), y0 = Math.floor(y * h / lh), y1 = Math.floor((y + 1) * h / lh);
            const sum = [0, 0, 0, 0];
            for (let j = y0; j < y1; j++) for (let i = x0; i < x1; i++) for (let c = 0; c < 4; c++) sum[c] += full[(j * w + i) * 4 + c];
            const n = (x1 - x0) * (y1 - y0);
            for (let c = 0; c < 4; c++) data[(y * lw + x) * 4 + c] = Math.round(sum[c] / n);
          }
        }
        levels.push({ w: lw, h: lh, data: data });
      }
      levels.forEach(function (l, k) { pieces.push({ index: index, level: k, w: l.w, h: l.h, data: l.data }); });
    });
    // Rows, tallest first.
    const WIDE = 1024;
    pieces.sort(function (a, b) { return b.h - a.h || b.w - a.w; });
    let x = 0, y = 0, row = 0;
    pieces.forEach(function (p) {
      if (x + p.w > WIDE) { x = 0; y += row; row = 0; }
      p.x = x; p.y = y; x += p.w; row = Math.max(row, p.h);
    });
    let high = 1;
    while (high < y + row) high *= 2;
    const data = new Uint8Array(WIDE * high * 4), info = new Float32Array(10 * names.length * 4);
    pieces.forEach(function (p) {
      for (let j = 0; j < p.h; j++) data.set(p.data.subarray(j * p.w * 4, (j + 1) * p.w * 4), ((p.y + j) * WIDE + p.x) * 4);
      info.set([p.x, p.y, p.w, p.h], (p.index * 10 + p.level) * 4);
      const o = (p.index * 10 + 9) * 4;
      info[o] = Math.max(info[o], p.level + 1);
    });
    const index = {};
    names.forEach(function (name, i) {
      const t = Game.textureInfo[name] || {};
      info.set([t.cutout ? 1 : 0, t.glow === "night" ? 2 : t.glow ? 1 : 0, t.wind ? 1 : 0, t.fit ? 1 : 0], (i * 10 + 8) * 4);
      index[name] = i;
    });
    const texture = new THREE.DataTexture(data, WIDE, high);
    texture.needsUpdate = true;
    const table = new THREE.DataTexture(info, 10, names.length, THREE.RGBAFormat, THREE.FloatType);
    table.needsUpdate = true;
    return { texture: texture, info: table, index: index, width: WIDE, height: high };
  };

  // Which atlas material a texture goes with in merged scenery: one
  // for each side rule, one for things that sway in the wind, and for
  // the far copies one more for windows and doors, which have to win
  // against their wall.
  Game.atlasClass = function (tex, far) {
    const t = Game.textureInfo[tex];
    return (t.cutout ? "double" : "front") + (t.wind ? " wind" : "") + (far && t.fit ? " fit" : "");
  };
  Game.atlasMaterials = {};
  Game.atlasMaterial = function (kind, fade) {
    const key = kind + JSON.stringify(fade || {});
    if (!Game.atlasMaterials[key]) {
      Game.atlasMaterials[key] = Game.makeAtlasMaterial(Object.assign({
        double: / ?double/.test(kind) || kind === "tree", fit: / fit/.test(kind), wind: / wind/.test(kind),
      }, fade));
    }
    return Game.atlasMaterials[key];
  };

  // One shared material per texture, and one more for each way of
  // fading (see Game.makeMaterial).
  Game.materials = {};
  Game.material = function (tex, fade) {
    const key = fade ? tex + JSON.stringify(fade) : tex;
    return Game.materials[key] || (Game.materials[key] =
      Game.makeMaterial(Game.textures[tex], fade ? Object.assign({}, size(tex), fade) : size(tex)));
  };
})();
