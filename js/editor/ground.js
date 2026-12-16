// ------------------------------------------------------------------
// The editor's ground: the whole map's heights in one grid, the
// brushes that shape it, undo, and saving the regions that changed.
//
// Heights are whole numbers of map.step metres, one every map.cell
// metres (4 m), joined from the region files by Game.land.open, exactly
// as in the game.
// ------------------------------------------------------------------
(function () {
  "use strict";

  const map = Game.maps.world;
  // The land the game uses, so the 3D view shows every change at once:
  // the editor shapes the very same heights.
  Game.land.open(map);
  const grid = Game.land.base; // { x, z, cell, across, down, step, data }
  // Painted forest, per cell: trees per 100 m2 in tenths, and the mix.
  const forest = Game.land.forest, mixGrid = Game.land.mix;
  const N = grid.across, PER = map.region / map.cell, CELL = grid.cell;
  const LIMIT = 32760; // the most an Int16 can hold, nearly

  // ---- Reading -----------------------------------------------------
  function cellOf(x, z) { return [Math.floor((x - grid.x) / CELL), Math.floor((z - grid.z) / CELL)]; }
  function at(i, j) {
    i = i < 0 ? 0 : i >= N ? N - 1 : i;
    j = j < 0 ? 0 : j >= N ? N - 1 : j;
    return grid.data[j * N + i] * grid.step;
  }
  // Straight between the grid points: plenty for the editor.
  function heightAt(x, z) {
    const u = (x - grid.x) / CELL, v = (z - grid.z) / CELL;
    const i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j;
    return (at(i, j) * (1 - a) + at(i + 1, j) * a) * (1 - b) + (at(i, j + 1) * (1 - a) + at(i + 1, j + 1) * a) * b;
  }
  // Degrees, over the neighbouring grid points.
  function slopeAt(i, j) {
    const gx = (at(i + 1, j) - at(i - 1, j)) / (2 * CELL), gz = (at(i, j + 1) - at(i, j - 1)) / (2 * CELL);
    return Math.atan(Math.hypot(gx, gz)) * 180 / Math.PI;
  }

  // ---- Noise for mountains ------------------------------------------
  function hash(x, z) {
    let h = Math.imul(x, 374761393) + Math.imul(z, 668265263);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  }
  function noise(x, z) {
    const i = Math.floor(x), j = Math.floor(z), a = x - i, b = z - j;
    const sa = a * a * (3 - 2 * a), sb = b * b * (3 - 2 * b);
    return (hash(i, j) * (1 - sa) + hash(i + 1, j) * sa) * (1 - sb) + (hash(i, j + 1) * (1 - sa) + hash(i + 1, j + 1) * sa) * sb;
  }
  // Sharp ridges and peaks, 0..1.
  function ridges(x, z) {
    let sum = 0, amp = 0.55, f = 1 / 170;
    for (let o = 0; o < 4; o++) {
      sum += amp * (1 - Math.abs(noise(x * f + o * 17.3, z * f - o * 9.1) * 2 - 1));
      amp *= 0.5; f *= 2.1;
    }
    return sum / 1.03;
  }

  // ---- Undo ---------------------------------------------------------
  // A stroke keeps a copy of each region as it was before it touched it.
  let stroke = null; // { before: Map key -> { h, f, m } }
  const dirty = new Set(); // regions to save

  function regionKey(i, j) { return Math.floor(i / PER) + "_" + Math.floor(j / PER); }
  function copyLayer(key, layer, Type) {
    const ij = key.split("_").map(Number), out = new Type(PER * PER);
    for (let r = 0; r < PER; r++) {
      const o = (ij[1] * PER + r) * N + ij[0] * PER;
      out.set(layer.subarray(o, o + PER), r * PER);
    }
    return out;
  }
  function putLayer(key, layer, from) {
    const ij = key.split("_").map(Number);
    for (let r = 0; r < PER; r++) layer.set(from.subarray(r * PER, r * PER + PER), (ij[1] * PER + r) * N + ij[0] * PER);
  }
  function copyRegion(key) {
    return { h: copyLayer(key, grid.data, Int16Array), f: copyLayer(key, forest, Uint8Array), m: copyLayer(key, mixGrid, Uint8Array) };
  }
  function putRegion(key, from) {
    putLayer(key, grid.data, from.h); putLayer(key, forest, from.f); putLayer(key, mixGrid, from.m);
    const b = regionBox(key);
    Game.land.forestChanged(b[0], b[1], b[2], b[3]);
  }
  function regionBox(key) {
    const ij = key.split("_").map(Number);
    return [ij[0] * PER, ij[1] * PER, ij[0] * PER + PER - 1, ij[1] * PER + PER - 1];
  }

  function begin(label) { stroke = { before: new Map(), label: label || "ground" }; }
  function touch(i0, j0, i1, j1) {
    for (let rj = Math.floor(j0 / PER); rj <= Math.floor(j1 / PER); rj++) {
      for (let ri = Math.floor(i0 / PER); ri <= Math.floor(i1 / PER); ri++) {
        const key = ri + "_" + rj;
        if (stroke && !stroke.before.has(key)) stroke.before.set(key, copyRegion(key));
        dirty.add(key);
      }
    }
  }
  function end() {
    if (stroke && stroke.before.size) {
      const step = stroke;
      Game.history.push({ label: step.label, undo: function () { swap(step); }, redo: function () { swap(step); } });
    }
    stroke = null;
    Game.editorGround.onChange(null, true);
  }
  // Swap the regions of a step with what is there now.
  function swap(step) {
    const boxes = [];
    step.before.forEach(function (old, key) {
      const now = copyRegion(key);
      putRegion(key, old);
      step.before.set(key, now);
      dirty.add(key);
      boxes.push(regionBox(key));
    });
    boxes.forEach(function (b) { Game.editorGround.onChange(b, false, "all"); });
    Game.editorGround.onChange(null, true);
  }

  // ---- Brushes ------------------------------------------------------
  //   tool: raise, lower, smooth, flatten, mountain
  //   x, z: centre; size: radius in metres; strength 0..1; dt: seconds
  //   target: for flatten, the height to bring the ground to
  function brush(tool, x, z, size, strength, dt, target) {
    const c = cellOf(x, z), r = Math.max(1, size / CELL);
    const i0 = Math.max(0, Math.floor(c[0] - r)), i1 = Math.min(N - 1, Math.ceil(c[0] + r));
    const j0 = Math.max(0, Math.floor(c[1] - r)), j1 = Math.min(N - 1, Math.ceil(c[1] + r));
    if (i0 > i1 || j0 > j1) return null;
    touch(i0, j0, i1, j1);
    const d = grid.data, step = grid.step;
    // Metres a second at the middle of the brush: big brushes move a lot.
    const rate = strength * (3 + size * 0.06) * dt;
    // Smoothing reads the ground as it was before this step.
    const sw = i1 - i0 + 3, source = tool === "smooth" ? new Int16Array(sw * (j1 - j0 + 3)) : null;
    if (source) for (let j = j0 - 1; j <= j1 + 1; j++) for (let i = i0 - 1; i <= i1 + 1; i++) {
      source[(j - j0 + 1) * sw + (i - i0 + 1)] = d[Math.min(N - 1, Math.max(0, j)) * N + Math.min(N - 1, Math.max(0, i))];
    }
    for (let j = j0; j <= j1; j++) {
      for (let i = i0; i <= i1; i++) {
        const q = Math.hypot(i - c[0], j - c[1]) / r;
        if (q >= 1) continue;
        const fall = (1 - q * q) * (1 - q * q), o = j * N + i;
        let h = d[o] * step;
        if (tool === "raise") h += rate * fall;
        else if (tool === "lower") h -= rate * fall;
        else if (tool === "mountain") {
          const wx = grid.x + i * CELL, wz = grid.z + j * CELL;
          h += rate * 1.6 * fall * Math.pow(ridges(wx, wz), 2.2) * 1.8;
        } else if (tool === "flatten") {
          h += (target - h) * Math.min(1, strength * 6 * dt) * fall;
        } else if (tool === "smooth") {
          let sum = 0;
          for (let b = 0; b <= 2; b++) for (let a = 0; a <= 2; a++) sum += source[(j - j0 + b) * sw + (i - i0 + a)];
          h += (sum / 9 * step - h) * Math.min(1, strength * 8 * dt) * fall;
        }
        // Rounded at random: steps smaller than a height step still add
        // up, instead of leaving terraces at the brush's soft rim.
        const v = Math.floor(h / step + Math.random());
        d[o] = v > LIMIT ? LIMIT : v < -LIMIT ? -LIMIT : v;
      }
    }
    const box = [i0, j0, i1, j1];
    Game.editorGround.onChange(box, false);
    return box;
  }

  // ---- Trees -----------------------------------------------------------
  //   tool: forest, thick (thick forest) or clear; mix: index into
  //   map.mixes, the kinds of trees that grow where the brush paints.
  const DENSE = { forest: 70, thick: 180, clear: 0 }; // tenths of trees per 100 m2
  function paintTrees(tool, x, z, size, strength, dt, mix) {
    const c = cellOf(x, z), r = Math.max(1, size / CELL);
    const i0 = Math.max(0, Math.floor(c[0] - r)), i1 = Math.min(N - 1, Math.ceil(c[0] + r));
    const j0 = Math.max(0, Math.floor(c[1] - r)), j1 = Math.min(N - 1, Math.ceil(c[1] + r));
    if (i0 > i1 || j0 > j1) return null;
    touch(i0, j0, i1, j1);
    const want = DENSE[tool], k = Math.min(1, strength * 5 * dt);
    for (let j = j0; j <= j1; j++) {
      for (let i = i0; i <= i1; i++) {
        const q = Math.hypot(i - c[0], j - c[1]) / r;
        if (q >= 1) continue;
        // Flat in the middle, soft at the rim: woods fray at the edge.
        const fall = q < 0.6 ? 1 : 1 - (q - 0.6) / 0.4, o = j * N + i, f = forest[o];
        let v = f + (want - f) * k * fall;
        v = v > f ? Math.max(Math.ceil(v), Math.min(want, f + 1)) : Math.min(Math.floor(v), Math.max(want, f - 1));
        if (fall < 0.999 && v !== want && Math.random() > fall + 0.2) v = f;
        forest[o] = v;
        // The mix takes over cell by cell, raggedly at the rim.
        if (tool !== "clear" && mixGrid[o] !== mix && Math.random() < fall * Math.min(1, strength * 10 * dt + 0.15)) mixGrid[o] = mix;
      }
    }
    Game.land.forestChanged(i0, j0, i1, j1);
    const box = [i0, j0, i1, j1];
    Game.editorGround.onChange(box, false, "forest");
    return box;
  }

  // Change heights in a box of cells at once (lakes and rivers dig their
  // beds this way). fn(x, z, height) -> new height. Inside begin/end.
  function sculpt(x0, z0, x1, z1, fn) {
    const a = cellOf(x0, z0), b = cellOf(x1, z1);
    const i0 = Math.max(0, a[0]), j0 = Math.max(0, a[1]), i1 = Math.min(N - 1, b[0] + 1), j1 = Math.min(N - 1, b[1] + 1);
    if (i0 > i1 || j0 > j1) return;
    touch(i0, j0, i1, j1);
    for (let j = j0; j <= j1; j++) {
      for (let i = i0; i <= i1; i++) {
        const o = j * N + i, h = grid.data[o] * grid.step;
        const v = Math.round(fn(grid.x + i * CELL, grid.z + j * CELL, h) / grid.step);
        grid.data[o] = v > LIMIT ? LIMIT : v < -LIMIT ? -LIMIT : v;
      }
    }
    Game.editorGround.onChange([i0, j0, i1, j1], false);
  }

  // ---- Saving -------------------------------------------------------
  function regionText(key) {
    const data = copyRegion(key), parts = ["\"heights\":\"" + Game.packHeights(data.h) + "\""];
    if (data.f.some(function (v) { return v; })) {
      parts.push("\"forest\":\"" + Game.packHeights(data.f) + "\"", "\"mix\":\"" + Game.packHeights(data.m) + "\"");
    }
    return "// Ground of the world map: region " + key + " (1 km square), made in editor.html.\n" +
      "// Heights every " + CELL + " m, as whole numbers of " + grid.step + " m; forest in tenths\n" +
      "// of trees per 100 m2, and its mix of kinds (docs/map-format.md).\n" +
      "Game.defineRegion(\"world\", \"" + key + "\", {" + parts.join(",") + "});\n";
  }
  function mapText() {
    return "// The world: the real map of the game, 8 x 8 km, made in editor.html.\n" +
      "// See docs/map-format.md (format 3). Its ground is in regions/.\n" +
      "Game.defineMap(\"world\", " + JSON.stringify(map, null, 2) + ");\n";
  }
  // Every changed region, and the map when it changed (its lists, or
  // the list of regions grew).
  let mapDirty = false;
  function saveAll() {
    const keys = Array.from(dirty);
    dirty.clear();
    let listed = mapDirty;
    mapDirty = false;
    keys.forEach(function (key) {
      if (map.regions.indexOf(key) < 0) { map.regions.push(key); map.regions.sort(); listed = true; }
    });
    const jobs = keys.map(function (key) {
      return Game.files.save("js/maps/world/regions/" + key + ".js", regionText(key));
    });
    if (listed) jobs.push(Game.files.save("js/maps/world/map.js", mapText()));
    return Promise.all(jobs).catch(function (e) { keys.forEach(function (k) { dirty.add(k); }); if (listed) mapDirty = true; throw e; });
  }

  // A region file changed on disk (someone else): take it in.
  function reloadRegion(key, text) {
    new Function(text)(); // Game.defineRegion(...)
    const r = Game.regions["world/" + key];
    if (r && r.heights) {
      putRegion(key, {
        h: Game.unpack(r.heights, Int16Array),
        f: r.forest ? Game.unpack(r.forest, Uint8Array) : new Uint8Array(PER * PER),
        m: r.mix ? Game.unpack(r.mix, Uint8Array) : new Uint8Array(PER * PER),
      });
    }
    if (map.regions.indexOf(key) < 0) { map.regions.push(key); map.regions.sort(); }
    Game.editorGround.onChange(regionBox(key), false, "all");
    Game.editorGround.onChange(null, true);
  }

  Game.editorGround = {
    map: map, grid: grid, N: N, CELL: CELL, PER: PER,
    at: at, heightAt: heightAt, slopeAt: slopeAt, cellOf: cellOf,
    brush: brush, begin: begin, end: end, paintTrees: paintTrees, sculpt: sculpt,
    forest: forest, mix: mixGrid,
    densityAt: function (x, z) { const c = cellOf(x, z); return c[0] < 0 || c[1] < 0 || c[0] >= N || c[1] >= N ? 0 : forest[c[1] * N + c[0]] / 10; },
    markMap: function () { mapDirty = true; },
    get unsaved() { return dirty.size > 0 || mapDirty; },
    saveAll: saveAll,
    mapText: mapText,
    reloadRegion: reloadRegion,
    onChange: function () {}, // (box of cells or null, finished) set by the view
  };
})();
