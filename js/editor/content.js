// ------------------------------------------------------------------
// What stands on the world map, as the editor changes it: roads and
// tracks, lakes and rivers, objects (buildings, props, single trees),
// people (the farmers who wander about), carts (horse and wagon teams
// the player can drive) and the mixes of tree kinds
// the forest brushes paint. All of it lives in js/maps/world/map.js.
//
//   map.paths   [{ id, kind: "road" | "track", width, points }]
//   map.waters  [{ id, kind: "lake", points, y }
//                { id, kind: "river", points, width, levels }]
//   map.objects [{ id, type, x, z, rotY, scale, seed }]
//   map.people  [{ id, x, z, rotY, name }]
//   map.wagons  [{ id, x, z, rotY }]  the middle of the wagon; rotY 0
//               faces +z (south on the map), the horse in front
//   map.mixes   [{ pine: 1 }, { pine: 0.6, broadleaf: 0.4 }, ...]
//
// Every change is one undo step; lakes and rivers also dig their beds
// into the ground, in the same step.
// ------------------------------------------------------------------
(function () {
  "use strict";

  const G = Game.editorGround, map = G.map;
  ["paths", "waters", "objects", "people", "wagons"].forEach(function (k) { map[k] = map[k] || []; });
  map.mixes = map.mixes || [{ pine: 1 }];

  // Ids for whatever has none yet (paths saved before had none).
  function nextId(prefix, list) {
    let n = 1;
    list.forEach(function (it) { const m = new RegExp("^" + prefix + "(\\d+)$").exec(it.id || ""); if (m) n = Math.max(n, +m[1] + 1); });
    return prefix + n;
  }
  function ensureIds() {
    ["paths", "waters", "objects", "people", "wagons"].forEach(function (k) { map[k] = map[k] || []; });
    [["r", map.paths], ["w", map.waters], ["o", map.objects], ["p", map.people], ["c", map.wagons]].forEach(function (pair) {
      pair[1].forEach(function (it) { if (!it.id) it.id = nextId(pair[0], pair[1]); });
    });
  }
  ensureIds();

  // ---- Changes, undo, and telling the views ------------------------------
  function snapshot() {
    // (Not the mixes: they are only ever added, and painted forest may
    // still use one after the step that added it is undone.)
    return JSON.stringify({ paths: map.paths, waters: map.waters, objects: map.objects, people: map.people, wagons: map.wagons, spawn: map.spawn });
  }
  function applied(box) {
    Game.land.refile();
    G.markMap();
    Content.onChange(box);
  }
  // fn changes map; box: [x0, z0, x1, z1] in metres, where things moved.
  function change(label, box, fn) {
    const before = snapshot();
    const result = fn();
    const after = snapshot();
    if (before === after) return result;
    const restore = function (text) { Object.assign(map, JSON.parse(text)); applied(box); };
    Game.history.push({ label: label, undo: function () { restore(before); }, redo: function () { restore(after); } });
    applied(box);
    return result;
  }
  function boxOf(points, margin) {
    const xs = points.map(function (p) { return p[0]; }), zs = points.map(function (p) { return p[1]; });
    const m = margin || 0;
    return [Math.min.apply(null, xs) - m, Math.min.apply(null, zs) - m, Math.max.apply(null, xs) + m, Math.max.apply(null, zs) + m];
  }
  function join(a, b) { return [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3])]; }
  function round(v) { return Math.round(v * 10) / 10; }
  function roundPoints(points) { return points.map(function (p) { return [round(p[0]), round(p[1])]; }); }

  // ---- Shapes ---------------------------------------------------------
  function toSegment(x, z, a, b) { // [distance, 0..1 along]
    const dx = b[0] - a[0], dz = b[1] - a[1];
    const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1)));
    return [Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t), t];
  }
  function toLine(points, x, z) {
    let best = Infinity;
    for (let i = 0; i + 1 < points.length; i++) best = Math.min(best, toSegment(x, z, points[i], points[i + 1])[0]);
    return best;
  }
  function insidePolygon(p, x, z) { // metres in from the edge; outside, minus
    let inside = false, near = Infinity;
    for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
      const a = p[j], b = p[i];
      if ((a[1] > z) !== (b[1] > z) && x < (b[0] - a[0]) * (z - a[1]) / (b[1] - a[1]) + a[0]) inside = !inside;
      near = Math.min(near, toSegment(x, z, a, b)[0]);
    }
    return inside ? near : -near;
  }
  // Fewer points, none further than `tolerance` from the line they made.
  function simplify(points, tolerance) {
    if (points.length < 3) return points.slice();
    let far = 0, at = 0;
    for (let i = 1; i < points.length - 1; i++) {
      const d = toSegment(points[i][0], points[i][1], points[0], points[points.length - 1])[0];
      if (d > far) { far = d; at = i; }
    }
    if (far <= tolerance) return [points[0], points[points.length - 1]];
    const a = simplify(points.slice(0, at + 1), tolerance), b = simplify(points.slice(at), tolerance);
    return a.slice(0, -1).concat(b);
  }

  // ---- Roads ------------------------------------------------------------
  function addPath(kind, width, points) {
    const pts = roundPoints(points);
    if (pts.length < 2) return null;
    return change(kind === "road" ? "road" : "track", boxOf(pts, width + 12), function () {
      const path = { id: nextId("r", map.paths), kind: kind, width: width, points: pts };
      map.paths.push(path);
      return path;
    });
  }
  function editPath(id, values) {
    const p = find(map.paths, id);
    if (!p) return;
    let box = boxOf(p.points, p.width + 12);
    if (values.points) box = join(box, boxOf(values.points, (values.width || p.width) + 12));
    change("road", box, function () {
      Object.assign(p, values);
      if (values.points) p.points = roundPoints(values.points);
    });
  }

  // ---- Lakes --------------------------------------------------------------
  // The water stands a little below the lowest spot of the shore, so it
  // stays inside; the bed is dug deeper towards the middle, and low
  // ground just outside is raised into a bank.
  function addLake(points, y) {
    const pts = roundPoints(simplify(points, 1.5));
    if (pts.length < 3) return null;
    let low = Infinity;
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i], b = pts[(i + 1) % pts.length], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 2));
      for (let k = 0; k < n; k++) low = Math.min(low, G.heightAt(a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n));
    }
    const level = y != null ? y : round(low - 0.3);
    const box = boxOf(pts, 10);
    let lake = null;
    Game.history.group("lake", function () {
      G.begin("lake bed");
      G.sculpt(box[0], box[1], box[2], box[3], function (x, z, h) {
        const e = insidePolygon(pts, x, z);
        if (e > 0) return Math.min(h, level - Math.min(5, 0.6 + e * 0.25));
        if (e > -6) return Math.max(h, level + 0.2 - e * 0.05);
        return h;
      });
      G.end();
      lake = change("lake", box, function () {
        const w = { id: nextId("w", map.waters), kind: "lake", points: pts, y: level };
        map.waters.push(w);
        return w;
      });
    });
    return lake;
  }

  // ---- Rivers -------------------------------------------------------------
  // The water runs downhill from the higher end to the lower one, and
  // never climbs: where the ground rises in its way, the river cuts
  // through it.
  function addRiver(points, width) {
    let pts = roundPoints(simplify(points, 1.5));
    if (pts.length < 2) return null;
    const half = width / 2;
    const groundAt = function (p, q) { // the lowest of the river's cross-section
      const dx = q[0] - p[0], dz = q[1] - p[1], l = Math.hypot(dx, dz) || 1;
      let low = G.heightAt(p[0], p[1]);
      [-1, -0.5, 0.5, 1].forEach(function (s) { low = Math.min(low, G.heightAt(p[0] - dz / l * half * s, p[1] + dx / l * half * s)); });
      return low;
    };
    const along = pts.map(function (p, i) { return groundAt(p, i < pts.length - 1 ? pts[i + 1] : pts[i - 1]); });
    if (along[0] < along[along.length - 1]) { pts = pts.reverse(); along.reverse(); }
    const levels = [];
    along.forEach(function (g, i) { levels.push(round(Math.min(i ? levels[i - 1] : Infinity, g - 0.4))); });
    const water = Game.land.smoothLine ? (pts.length > 2 ? Game.land.smoothLine(pts) : pts) : pts;
    // A level for every point of the smooth line (as js/world/land.js does).
    const n = water.length - 1, last = pts.length - 1;
    const heights = water.map(function (_, k) {
      const t = n ? k / n * last : 0, i = Math.min(Math.floor(t), Math.max(0, last - 1)), a = t - i;
      return levels[i] + ((levels[i + 1] != null ? levels[i + 1] : levels[i]) - levels[i]) * a;
    });
    // Nearest spot of the river for every cell near it, once.
    const reach = half + 6, best = new Map(), C = G.CELL;
    for (let k = 0; k < n; k++) {
      const a = water[k], b = water[k + 1];
      const i0 = Math.floor((Math.min(a[0], b[0]) - reach - G.grid.x) / C), i1 = Math.ceil((Math.max(a[0], b[0]) + reach - G.grid.x) / C);
      const j0 = Math.floor((Math.min(a[1], b[1]) - reach - G.grid.z) / C), j1 = Math.ceil((Math.max(a[1], b[1]) + reach - G.grid.z) / C);
      for (let j = j0; j <= j1; j++) {
        for (let i = i0; i <= i1; i++) {
          const x = G.grid.x + i * C, z = G.grid.z + j * C, s = toSegment(x, z, a, b), key = j * G.N + i;
          const was = best.get(key);
          if (s[0] < reach && (!was || s[0] < was[0])) best.set(key, [s[0], heights[k] + (heights[k + 1] - heights[k]) * s[1]]);
        }
      }
    }
    const shape = function (x, z, h) {
      const i = Math.round((x - G.grid.x) / C), j = Math.round((z - G.grid.z) / C), b = best.get(j * G.N + i);
      if (!b) return h;
      const d = b[0], y = b[1];
      if (d < half) return Math.min(h, y - (0.5 + 1.3 * (1 - (d / half) * (d / half))));
      return Math.max(h, y + 0.2 + (d - half) * 0.05);
    };
    const box = boxOf(water, reach + 4);
    let river = null;
    Game.history.group("river", function () {
      G.begin("river bed");
      for (let k = 0; k < n; k += 24) { // in runs, so only the regions it crosses change
        const run = boxOf(water.slice(k, k + 25), reach + 2);
        G.sculpt(run[0], run[1], run[2], run[3], shape);
      }
      G.end();
      river = change("river", box, function () {
        const w = { id: nextId("w", map.waters), kind: "river", points: pts, width: width, levels: levels };
        map.waters.push(w);
        return w;
      });
    });
    return river;
  }

  function editWater(id, values) {
    const w = find(map.waters, id);
    if (w) change(w.kind, boxOf(w.points, (w.width || 0) + 12), function () { Object.assign(w, values); });
  }

  // ---- Objects and people ---------------------------------------------------
  function addObject(type, x, z, rotY) {
    return change("object", [x - 30, z - 30, x + 30, z + 30], function () {
      const o = Game.createObject(type, round(x), round(z)); // with the model's default options
      o.id = nextId("o", map.objects);
      o.rotY = round(rotY || 0);
      map.objects.push(o);
      return o;
    });
  }
  function addPerson(x, z, name) {
    return change("person", [x - 4, z - 4, x + 4, z + 4], function () {
      const p = { id: nextId("p", map.people), x: round(x), z: round(z), rotY: 0, name: name || "Someone" };
      map.people.push(p);
      return p;
    });
  }
  function addCart(x, z, rotY) {
    return change("cart", [x - 8, z - 8, x + 8, z + 8], function () {
      const c = { id: nextId("c", map.wagons), x: round(x), z: round(z), rotY: round(rotY || 0) };
      map.wagons.push(c);
      return c;
    });
  }
  const THINGS = { p: "person", c: "cart", o: "object" };
  function thingList(id) { return id[0] === "p" ? map.people : id[0] === "c" ? map.wagons : map.objects; }
  // Move or turn an object, person or cart: values { x, z, rotY, name, ... }.
  function editThing(id, values, label) {
    const list = thingList(id), it = find(list, id);
    if (!it) return;
    const box = join([it.x - 30, it.z - 30, it.x + 30, it.z + 30],
      [(values.x != null ? values.x : it.x) - 30, (values.z != null ? values.z : it.z) - 30, (values.x != null ? values.x : it.x) + 30, (values.z != null ? values.z : it.z) + 30]);
    change(label || THINGS[id[0]], box, function () {
      Object.keys(values).forEach(function (k) { it[k] = typeof values[k] === "number" ? round(values[k]) : values[k]; });
    });
  }

  // ---- Where the game starts --------------------------------------------------
  // yaw: the way you face (0: north, the map's top).
  function setSpawn(x, z, yaw) {
    const s = map.spawn;
    change("start", [Math.min(s.x, x) - 10, Math.min(s.z, z) - 10, Math.max(s.x, x) + 10, Math.max(s.z, z) + 10], function () {
      map.spawn = { x: round(x), z: round(z), yaw: Math.round((yaw != null ? yaw : s.yaw || 0) * 100) / 100 };
    });
  }

  // ---- Removing ------------------------------------------------------------
  function remove(id) {
    const lists = { r: map.paths, w: map.waters, o: map.objects, p: map.people, c: map.wagons }, list = lists[id[0]];
    const it = list && find(list, id);
    if (!it) return;
    const box = it.points ? boxOf(it.points, (it.width || 0) + 12) : [it.x - 30, it.z - 30, it.x + 30, it.z + 30];
    change("deleted " + ({ r: "road", w: it.kind, o: "object", p: "person", c: "cart" })[id[0]], box, function () {
      list.splice(list.indexOf(it), 1);
    });
  }

  function find(list, id) { return list.find(function (it) { return it.id === id; }); }

  // ---- Mixes of trees ----------------------------------------------------------
  // The index of a mix ({ kind: weight }) in map.mixes, added if new.
  function mixIndex(weights) {
    const mix = {};
    Object.keys(weights).sort().forEach(function (k) { if (weights[k] > 0) mix[k] = Math.round(weights[k] * 100) / 100; });
    if (!Object.keys(mix).length) mix.pine = 1;
    const key = JSON.stringify(mix);
    let i = map.mixes.findIndex(function (m) { return JSON.stringify(m) === key; });
    if (i < 0) {
      if (map.mixes.length >= 255) return 0;
      i = map.mixes.length;
      map.mixes.push(mix);
      G.markMap();
    }
    return i;
  }

  // ---- Finding things under the mouse ---------------------------------------------
  // The nearest thing to x, z within `reach` metres: { kind, item }.
  function hit(x, z, reach, kinds) {
    let best = null, distance = reach;
    const consider = function (kind, item, d) { if (d < distance) { distance = d; best = { kind: kind, item: item }; } };
    const want = function (k) { return !kinds || kinds.indexOf(k) >= 0; };
    if (want("person")) map.people.forEach(function (p) { consider("person", p, Math.hypot(x - p.x, z - p.z) - 1); });
    if (want("cart")) map.wagons.forEach(function (c) { consider("cart", c, Math.max(0, Math.hypot(x - c.x, z - c.z) - 2.5)); });
    if (want("object")) map.objects.forEach(function (o) {
      const def = Game.models[o.type], r = def && def.radius ? def.radius : 3;
      consider("object", o, Math.max(0, Math.hypot(x - o.x, z - o.z) - r * 0.6));
    });
    if (want("road")) map.paths.forEach(function (p) { consider("road", p, Math.max(0, toLine(p.points, x, z) - p.width / 2)); });
    if (want("water")) map.waters.forEach(function (w) {
      if (w.kind === "lake") consider("water", w, Math.max(0, -insidePolygon(w.points, x, z)) + (insidePolygon(w.points, x, z) > 0 ? reach * 0.5 : 0));
      else if (w.kind === "river") consider("water", w, Math.max(0, toLine(w.points, x, z) - w.width / 2));
    });
    return best;
  }

  const Content = Game.editorContent = {
    map: map,
    addPath: addPath, editPath: editPath,
    addLake: addLake, addRiver: addRiver, editWater: editWater,
    addObject: addObject, addPerson: addPerson, addCart: addCart, editThing: editThing,
    remove: remove, hit: hit, setSpawn: setSpawn, mixIndex: mixIndex, find: find,
    insidePolygon: insidePolygon, toLine: toLine, simplify: simplify, boxOf: boxOf,
    // The map changed on disk (someone else): take its lists in.
    reloaded: function () { ensureIds(); Game.land.refile(); Content.onChange(null); },
    onChange: function () {}, // (box in metres, or null: everywhere) set by the editor
  };
})();
