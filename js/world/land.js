// ------------------------------------------------------------------
// The land as data: everything that is known about the open map,
// and nothing that is drawn. See docs/map-format.md.
//
// A map has a coarse height grid for its whole surface and a list of
// locations. A location brings its own finer ground, roads, water,
// woods and objects, in metres from its own origin.
//
// Opening a map sorts all of it into squares of 64 m. The game only
// ever asks about one square at a time (js/world/core.js), so it does
// not matter how large the map is.
//
// heightAt() is the single source of truth for the ground: the
// terrain, every object and the player's feet all use it.
// ------------------------------------------------------------------
(function () {
  "use strict";

  const SQUARE = 64;

  Game.maps = Game.maps || {};      // name -> map
  Game.locations = {}; // "map/location" -> location
  Game.defineMap = function (name, map) { Game.maps[name] = map; };
  Game.defineLocation = function (mapName, id, location) {
    Game.locations[mapName + "/" + id] = location;
  };

  // ---- Regions (format 3) -------------------------------------------
  // A very large map keeps its ground in square regions (1 km), each in
  // a file of its own, so a file stays small and only the regions that
  // were ever shaped exist at all. Opening the map joins them into one
  // height grid; a missing region is flat at height 0.
  Game.regions = {}; // "map/i_j" -> { heights, forest }
  Game.defineRegion = function (mapName, key, region) { Game.regions[mapName + "/" + key] = region; };
  // <script> tags for a map's region files, written while the page is
  // still loading (index.html), so it also works from file://.
  Game.writeRegionTags = function (mapName) {
    const map = Game.maps[mapName];
    (map && map.regions || []).forEach(function (key) {
      document.write('<script src="js/maps/' + mapName + '/regions/' + key + '.js"><\/script>');
    });
  };
  Game.unpack = function (text, Type) {
    const raw = atob(text), bytes = new Uint8Array(raw.length);
    for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
    return new Type(bytes.buffer);
  };
  // The whole map's height grid and forest grid, from its regions.
  //   map: { size, cell, region, step, regions: ["i_j", ...] }
  Game.joinRegions = function (map) {
    const across = map.size / map.cell, per = map.region / map.cell, half = map.size / 2;
    const heights = new Int16Array(across * across), forest = new Uint8Array(across * across), mix = new Uint8Array(across * across);
    (map.regions || []).forEach(function (key) {
      const r = Game.regions[map.name + "/" + key];
      if (!r) return;
      const ij = key.split("_").map(Number);
      const h = r.heights ? Game.unpack(r.heights, Int16Array) : null;
      const f = r.forest ? Game.unpack(r.forest, Uint8Array) : null;
      const m = r.mix ? Game.unpack(r.mix, Uint8Array) : null;
      for (let row = 0; row < per; row++) {
        const o = (ij[1] * per + row) * across + ij[0] * per;
        if (h) heights.set(h.subarray(row * per, row * per + per), o);
        if (f) forest.set(f.subarray(row * per, row * per + per), o);
        if (m) mix.set(m.subarray(row * per, row * per + per), o);
      }
    });
    return {
      ground: { x: -half, z: -half, cell: map.cell, across: across, down: across, step: map.step, data: heights },
      forest: forest, // trees per 100 m2, in tenths, per cell
      mix: mix,       // which of map.mixes, per cell (0: the default)
    };
  };

  // Locations saved before format 2 had no ground, water or road of
  // their own: those were part of the engine, and always the village's.
  Game.upgradeLocation = function (saved) {
    if (!saved || saved.version >= 2) return saved;
    const village = JSON.parse(JSON.stringify(Game.locations["prototype/village"]));
    const road = village.paths.filter(function (p) { return p.kind === "road"; });
    return Object.assign(village, saved, {
      version: 2,
      paths: (saved.paths || []).map(function (p) {
        return Object.assign({ kind: "track" }, p);
      }).concat(road),
    });
  };

  // Squares are numbered; a pair of numbers packs into one key.
  function keyOf(ix, iz) { return (ix + 32768) * 65536 + iz + 32768; }
  function squareOf(v) { return Math.floor(v / SQUARE); }

  // ---- Height grids -----------------------------------------------
  // { x, z, cell, across, down, step, data }: `across` by `down`
  // heights, `cell` metres apart, starting at x, z. data holds whole
  // numbers of `step` metres, as an Int16Array or as base64 text.
  function openGrid(grid, dx, dz) {
    let data = grid.data;
    if (typeof data === "string") {
      const raw = atob(data), bytes = new Uint8Array(raw.length);
      for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
      data = new Int16Array(bytes.buffer);
    }
    if (data.length !== grid.across * grid.down) throw new Error("height grid has the wrong size");
    return {
      x: grid.x + (dx || 0), z: grid.z + (dz || 0), cell: grid.cell,
      across: grid.across, down: grid.down, step: grid.step, data: data,
    };
  }

  // The inverse, for saving.
  Game.packHeights = function (data) {
    const bytes = new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
    let raw = "";
    for (let i = 0; i < bytes.length; i += 8192) {
      raw += String.fromCharCode.apply(null, bytes.subarray(i, i + 8192));
    }
    return btoa(raw);
  };

  // Straight lines between heights; nothing outside the grid.
  function straight(g, x, z) {
    const u = (x - g.x) / g.cell, v = (z - g.z) / g.cell;
    if (u < 0 || v < 0 || u > g.across - 1 || v > g.down - 1) return 0;
    const i = Math.min(Math.floor(u), g.across - 2), j = Math.min(Math.floor(v), g.down - 2);
    const a = u - i, b = v - j, o = j * g.across + i, d = g.data;
    return ((d[o] * (1 - a) + d[o + 1] * a) * (1 - b) +
      (d[o + g.across] * (1 - a) + d[o + g.across + 1] * a) * b) * g.step;
  }

  // Smooth curves through the heights, for the coarse grid. Past the
  // edge of the map the border height goes on.
  function smooth(g, x, z) {
    const u = Game.clamp((x - g.x) / g.cell, 0, g.across - 1);
    const v = Game.clamp((z - g.z) / g.cell, 0, g.down - 1);
    const i = Math.min(Math.floor(u), g.across - 2), j = Math.min(Math.floor(v), g.down - 2);
    const a = u - i, b = v - j, d = g.data, n = g.across;
    const i0 = Math.max(i - 1, 0), i3 = Math.min(i + 2, n - 1);
    const w0 = a * (-0.5 + a * (1 - 0.5 * a)), w1 = 1 + a * a * (1.5 * a - 2.5);
    const w2 = a * (0.5 + a * (2 - 1.5 * a)), w3 = a * a * (0.5 * a - 0.5);
    const b0 = b * (-0.5 + b * (1 - 0.5 * b)), b1 = 1 + b * b * (1.5 * b - 2.5);
    const b2 = b * (0.5 + b * (2 - 1.5 * b)), b3 = b * b * (0.5 * b - 0.5);
    const r0 = Math.max(j - 1, 0) * n, r1 = j * n, r2 = r1 + n, r3 = Math.min(j + 2, g.down - 1) * n;
    return (
      b0 * (w0 * d[r0 + i0] + w1 * d[r0 + i] + w2 * d[r0 + i + 1] + w3 * d[r0 + i3]) +
      b1 * (w0 * d[r1 + i0] + w1 * d[r1 + i] + w2 * d[r1 + i + 1] + w3 * d[r1 + i3]) +
      b2 * (w0 * d[r2 + i0] + w1 * d[r2 + i] + w2 * d[r2 + i + 1] + w3 * d[r2 + i3]) +
      b3 * (w0 * d[r3 + i0] + w1 * d[r3 + i] + w2 * d[r3 + i + 1] + w3 * d[r3 + i3])) * g.step;
  }

  // ---- The open map -----------------------------------------------
  let land = null;
  let squares = null; // key -> what lies in that square
  const NOTHING = { grounds: [], objects: [], plants: [], trees: [], roads: [], paint: [], woods: [], waters: [], decks: [] };

  function squareAt(ix, iz) { return squares.get(keyOf(ix, iz)) || NOTHING; }
  function file(kind, item, x0, z0, x1, z1) {
    for (let ix = squareOf(x0); ix <= squareOf(x1); ix++) {
      for (let iz = squareOf(z0); iz <= squareOf(z1); iz++) {
        const key = keyOf(ix, iz);
        let s = squares.get(key);
        if (!s) {
          s = {};
          Object.keys(NOTHING).forEach(function (k) { s[k] = []; });
          squares.set(key, s);
        }
        s[kind].push(item);
      }
    }
  }

  // The line a road or track really follows, about a metre a step.
  function smoothLine(points) {
    const curve = new THREE.CatmullRomCurve3(points.map(function (p) {
      return new THREE.Vector3(p[0], 0, p[1]);
    }));
    let length = 0;
    for (let i = 1; i < points.length; i++) {
      length += Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]);
    }
    return curve.getPoints(Math.max(40, Math.round(length))).map(function (p) { return [p.x, p.z]; });
  }

  // Both maps and locations may have all of these.
  function addContent(from, dx, dz, prefix) {
    const shift = function (p) { return [p[0] + dx, p[1] + dz]; };
    const moved = function (item) {
      return Object.assign({}, item, { x: item.x + dx, z: item.z + dz });
    };
    (from.paths || []).forEach(function (path) {
      if (!path.points || path.points.length < 2) return;
      const line = smoothLine(path.points.map(shift)), width = path.width || 2.2;
      const road = { kind: path.kind || "track", width: width, line: line };
      land.roads.push(road);
      // File runs of the line, so a square never walks a whole road.
      for (let i = 0; i < line.length - 1; i += 16) {
        const run = line.slice(i, i + 17), m = width + 3;
        const xs = run.map(function (p) { return p[0]; }), zs = run.map(function (p) { return p[1]; });
        file("roads", { road: road, from: i, to: Math.min(i + 16, line.length - 1) },
          Math.min.apply(null, xs) - m, Math.min.apply(null, zs) - m,
          Math.max.apply(null, xs) + m, Math.max.apply(null, zs) + m);
      }
    });
    (from.waters || []).forEach(function (w) {
      const water = prepareWater(w, shift);
      land.waters.push(water);
      if (water.kind === "river") { // in runs, like roads
        for (let i = 0; i < water.line.length - 1; i += 16) {
          const run = water.line.slice(i, i + 17), m = water.width / 2 + 3;
          const xs = run.map(function (p) { return p[0]; }), zs = run.map(function (p) { return p[1]; });
          file("waters", { water: water, from: i, to: Math.min(i + 16, water.line.length - 1) },
            Math.min.apply(null, xs) - m, Math.min.apply(null, zs) - m,
            Math.max.apply(null, xs) + m, Math.max.apply(null, zs) + m);
        }
      } else {
        const b = water.box;
        file("waters", { water: water, from: 0, to: 0 }, b[0] - 2, b[1] - 2, b[2] + 2, b[3] + 2);
      }
      addBanks(water, prefix);
    });
    (from.paint || []).forEach(function (p) {
      const mark = moved(p), r = Math.hypot(p.hw, p.hd) + p.soft;
      file("paint", mark, mark.x - r, mark.z - r, mark.x + r, mark.z + r);
    });
    (from.plants || []).forEach(function (group) {
      group.at.forEach(function (p) {
        const x = p[0] + dx, z = p[1] + dz;
        const model = Game.models[group.kind];
        if (model && model.tree) { // single trees (and bushes)
          const seed = hash(Math.round(x * 100), Math.round(z * 100), 1) >>> 1;
          file("trees", { kind: group.kind, seed: seed, x: x, z: z, rotY: seed % 628 / 100, scale: p[2], reach: FARTHEST, full: 80 }, x, z, x, z);
          return;
        }
        file("plants", { kind: group.kind, x: x, z: z, s: p[2] }, x, z, x, z);
      });
    });
    (from.woods || []).forEach(function (w, i) {
      const wood = Object.assign({ density: 1, edge: 6, seed: i + 1, mix: { pine: 1 } }, w);
      if (w.points) wood.points = w.points.map(shift);
      else { wood.x = w.x + dx; wood.z = w.z + dz; }
      wood.gaps = (w.gaps || []).map(moved);
      const xs = wood.points ? wood.points.map(function (p) { return p[0]; }) : [wood.x - w.radius, wood.x + w.radius];
      const zs = wood.points ? wood.points.map(function (p) { return p[1]; }) : [wood.z - w.radius, wood.z + w.radius];
      wood.box = [Math.min.apply(null, xs), Math.min.apply(null, zs),
        Math.max.apply(null, xs), Math.max.apply(null, zs)];
      // In a dense wood one can't see far, and there are many trees:
      // they turn into flat pictures sooner.
      wood.full = wood.density > 12 ? 40 : wood.density > 6 ? 55 : 80;
      land.woods.push(wood);
      file("woods", wood, wood.box[0], wood.box[1], wood.box[2], wood.box[3]);
    });
    (from.slowAreas || []).forEach(function (a) { land.slowAreas.push(moved(a)); });
    (from.birds || []).forEach(function (b) { land.birds.push(moved(b)); });
    (from.wagons || []).forEach(function (w) { land.wagons.push(moved(w)); });
    (from.people || []).forEach(function (p) { 
      const person = moved(p);
      if (prefix && person.home) person.home = prefix + "/" + person.home;
      if (prefix && person.field) person.field = prefix + "/" + person.field;
      land.people.push(person);
    });
    (from.objects || []).forEach(function (o) {
      const object = moved(o);
      if (prefix) object.id = prefix + "/" + o.id;
      file("objects", object, object.x, object.z, object.x, object.z);
      land.placed.push(object);
      const def = Game.models && Game.models[o.type];
      if (def && def.deck) addDeck(object, def);
    });
  }

  // ---- Banks: where the water meets the land -------------------------
  // Every shore gets the same treatment, made up from the water itself
  // (so it follows any change to it): a band of wet mud along the
  // waterline, stretches of gravel, reeds in clumps at the edge, weeds,
  // stones and now and then a washed-up log or a bush. Seeded by the
  // water, so it comes out the same every time.
  const BANK_STEP = 2.5;
  function nearRoad(x, z, m) {
    const runs = squareAt(squareOf(x), squareOf(z)).roads;
    for (let r = 0; r < runs.length; r++) {
      const road = runs[r].road, line = road.line;
      for (let i = runs[r].from; i <= runs[r].to; i += 2) {
        if (Math.abs(line[i][0] - x) < road.width / 2 + m && Math.abs(line[i][1] - z) < road.width / 2 + m) return true;
      }
    }
    return false;
  }
  function addBanks(water, prefix) {
    const seed = (hash(Math.round(water.x * 10), Math.round(water.z * 10), 911) >>> 1) || 1;
    const rng = Game.makeRng(seed), rand = function (a, b) { return a + rng() * (b - a); };
    const edges = []; // [points, side]: side +1 if the land is to the left
    if (water.kind === "river") {
      [-1, 1].forEach(function (side) {
        edges.push([water.line.map(function (p, i) {
          const a = water.line[Math.max(0, i - 1)], c = water.line[Math.min(water.line.length - 1, i + 1)];
          const dx = c[0] - a[0], dz = c[1] - a[1], l = Math.hypot(dx, dz) || 1, o = water.width / 2 * side;
          return [p[0] - dz / l * o, p[1] + dx / l * o];
        }), side]);
      });
    } else if (water.kind === "lake") {
      edges.push([water.points.concat([water.points[0]]), 0]);
    } else {
      const ring = [];
      for (let a = 0; a <= 64; a++) ring.push([water.x + Math.cos(a / 64 * 6.2832) * water.radius, water.z + Math.sin(a / 64 * 6.2832) * water.radius]);
      edges.push([ring, 0]);
    }
    let n = 0;
    const phase = rand(0, 100);
    edges.forEach(function (edge) {
      const pts = edge[0];
      let along = 0;
      for (let i = 0; i + 1 < pts.length; i++) {
        const a = pts[i], b = pts[i + 1], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz);
        if (l < 1e-3) continue;
        const tx = dx / l, tz = dz / l;
        // The way to the land: the river's side, or out of the lake.
        let nx = -tz, nz = tx;
        if (edge[1]) { nx *= edge[1]; nz *= edge[1]; }
        else if (waterAt(a[0] + nx * 3, a[1] + nz * 3)) { nx = -nx; nz = -nz; }
        const turn = Math.atan2(-tz, tx);
        for (let k = 0; k < l; k += BANK_STEP) {
          const d = along + k, x = a[0] + tx * k, z = a[1] + tz * k;
          const at = function (out, side) { return [x + nx * out + tx * (side || 0), z + nz * out + tz * (side || 0)]; };
          // Slow changes along the shore: where it is reedy, where gravelly.
          const reedy = Math.sin(d * 0.021 + phase) + 0.6 * Math.sin(d * 0.057 + phase * 2);
          const stony = Math.sin(d * 0.013 + phase * 3) + 0.5 * Math.sin(d * 0.041 + phase);
          if (nearRoad(x, z, 3)) continue;
          const mud = at(rand(0.3, 1.6));
          file("paint", { kind: "mud", x: mud[0], z: mud[1], hw: rand(1.6, 2.6), hd: rand(0.7, 2.1), soft: 1.3,
            strength: rand(0.45, 0.85), rotY: turn }, mud[0] - 5, mud[1] - 5, mud[0] + 5, mud[1] + 5);
          if (stony > 0.75) { // gravel and sand where the water is quicker
            const g = at(rand(1.5, 3.5));
            file("paint", { kind: "dirt", x: g[0], z: g[1], hw: rand(2, 3.5), hd: rand(1.4, 2.8), soft: 1.6,
              strength: rand(0.5, 0.8), rotY: turn }, g[0] - 6, g[1] - 6, g[0] + 6, g[1] + 6);
            if (rng() < 0.18) {
              const r = at(rand(-0.4, 2.5), rand(-1, 1));
              file("objects", { id: prefix + "bank" + water.id + "-" + n++, type: "rock", x: r[0], z: r[1], rotY: rand(0, 6.28),
                params: { r: rand(0.2, 0.55) } }, r[0], r[1], r[0], r[1]);
            }
          }
          if (reedy > 0.1 && rng() < 0.85) { // a clump of reeds at the edge
            const c = at(rand(-1.6, 0.8), rand(-1, 1)), many = 3 + Math.floor(rng() * 6);
            for (let r = 0; r < many; r++) {
              const px = c[0] + rand(-1.1, 1.1), pz = c[1] + rand(-1.1, 1.1);
              const wet = waterAt(px, pz); // only in the shallows
              if (wet && heightAt(px, pz) < wet.y - 0.45) continue;
              file("plants", { kind: "reeds", x: px, z: pz, s: rand(0.75, 1.35) }, px, pz, px, pz);
            }
          }
          if (rng() < 0.35) {
            const w = at(rand(1.5, 4.5), rand(-1, 1));
            file("plants", { kind: rng() < 0.6 ? "weeds" : "strawTuft", x: w[0], z: w[1], s: rand(0.6, 1.1) }, w[0], w[1], w[0], w[1]);
          }
          if (rng() < 0.006) { // a log the water left
            const g = at(rand(0.5, 2.5));
            file("objects", { id: prefix + "bank" + water.id + "-" + n++, type: "log", x: g[0], z: g[1], rotY: turn + rand(-0.5, 0.5),
              params: { length: +rand(2, 4.5).toFixed(1) } }, g[0], g[1], g[0], g[1]);
          } else if (rng() < 0.012) { // a bush or a sapling on the bank
            const t = at(rand(3, 6)), kind = rng() < 0.6 ? "bush" : rng() < 0.6 ? "alder" : "deadTree";
            const ts = hash(Math.round(t[0] * 100), Math.round(t[1] * 100), 1) >>> 1;
            file("trees", { kind: kind, seed: ts, x: t[0], z: t[1], rotY: ts % 628 / 100, scale: rand(0.6, 1), reach: FARTHEST, full: 80 }, t[0], t[1], t[0], t[1]);
          }
        }
        along += l;
      }
    });
  }

  // ---- Decks: things to stand on (bridges) ---------------------------
  // A model with `deck(params)` -> { length, width, rise } has a strip
  // along its z that you stand on instead of the ground (or water)
  // below: from the ground at one end to the ground at the other, arched
  // by `rise` (def.deckY gives the shape, the same the model draws).
  function addDeck(obj, def) {
    const p = Object.assign({}, def.defaults, obj.params), d = def.deck(p), k = obj.scale || 1;
    const r = obj.rotY || 0, c = Math.cos(r), s = Math.sin(r), hl = d.length / 2 * k;
    const deck = {
      x: obj.x, z: obj.z, c: c, s: s, hl: hl, hw: d.width / 2 * k, rise: d.rise * k, shape: def.deckY,
      a: heightAt(obj.x - hl * s, obj.z - hl * c), b: heightAt(obj.x + hl * s, obj.z + hl * c),
    };
    const m = hl + deck.hw;
    file("decks", deck, obj.x - m, obj.z - m, obj.x + m, obj.z + m);
  }
  // The top of a deck at a spot, or null.
  function deckAt(x, z) {
    const items = squareAt(squareOf(x), squareOf(z)).decks;
    let best = null;
    for (let i = 0; i < items.length; i++) {
      const d = items[i], dx = x - d.x, dz = z - d.z;
      const lx = dx * d.c - dz * d.s, lz = dx * d.s + dz * d.c;
      if (Math.abs(lx) > d.hw || Math.abs(lz) > d.hl) continue;
      const y = d.shape(d.a, d.b, (lz + d.hl) / (2 * d.hl), d.rise);
      if (best === null || y > best) best = y;
    }
    return best;
  }
  // What you stand on: a deck where there is one, else the ground.
  function standAt(x, z) {
    const d = deckAt(x, z);
    return d === null ? heightAt(x, z) : Math.max(d, heightAt(x, z));
  }

  function open(map) {
    const joined = map.regions ? Game.joinRegions(map) : null;
    land = {
      map: map,
      base: openGrid(joined ? joined.ground : map.ground),
      forest: joined ? joined.forest : null, mix: joined ? joined.mix : null,
    };
    forestMax = null;
    if (land.forest) forestChanged(0, 0, land.base.across - 1, land.base.down - 1);
    refile();
  }

  // Sort everything on the map into its squares again (the editor does
  // this after a change); the ground stays as it is.
  function refile() {
    const map = land.map;
    squares = new Map();
    Object.assign(land, { woods: [], waters: [], slowAreas: [], birds: [], wagons: [], people: [], roads: [], placed: [] });
    addContent(map, 0, 0, "");
    land.spawn = Object.assign({ x: 0, z: 0, yaw: 0 }, map.spawn);
    (map.locations || []).forEach(function (place) {
      const location = place.content || Game.locations[map.name + "/" + place.id];
      if (!location) throw new Error("Unknown location: " + map.name + "/" + place.id);
      const dx = place.x || 0, dz = place.z || 0;
      addContent(location, dx, dz, place.id);
      if (location.ground) {
        const g = openGrid(location.ground, dx, dz);
        file("grounds", g, g.x, g.z, g.x + (g.across - 1) * g.cell, g.z + (g.down - 1) * g.cell);
      }
      if (place.id === map.start && location.spawn) {
        land.spawn = { x: location.spawn.x + dx, z: location.spawn.z + dz, yaw: location.spawn.yaw || 0 };
      }
    });
    lastX = lastZ = NaN;
  }

  // Heights are asked for by the thousand in one spot, so the square
  // found last is tried first.
  let lastX = NaN, lastZ = NaN, lastGrounds = null;
  function heightAt(x, z) {
    const ix = Math.floor(x / SQUARE), iz = Math.floor(z / SQUARE);
    if (ix !== lastX || iz !== lastZ) {
      lastX = ix; lastZ = iz;
      lastGrounds = squareAt(ix, iz).grounds;
    }
    let h = smooth(land.base, x, z);
    for (let i = 0; i < lastGrounds.length; i++) h += straight(lastGrounds[i], x, z);
    return h;
  }

  // ---- Water ------------------------------------------------------
  // Old maps have round ponds { x, z, radius, y }. Lakes are any shape,
  // { kind: "lake", points, y }; rivers a line, { kind: "river",
  // points, width, levels } with a water level at every point.
  function prepareWater(w, shift) {
    const water = Object.assign({ kind: w.points ? "lake" : "pond" }, w);
    if (!w.points) {
      const c = shift([w.x, w.z]);
      water.x = c[0]; water.z = c[1];
      water.box = [water.x - w.radius, water.z - w.radius, water.x + w.radius, water.z + w.radius];
      return water;
    }
    water.points = w.points.map(shift);
    const m = water.kind === "river" ? (w.width || 6) / 2 : 0;
    const xs = water.points.map(function (p) { return p[0]; }), zs = water.points.map(function (p) { return p[1]; });
    water.box = [Math.min.apply(null, xs) - m, Math.min.apply(null, zs) - m, Math.max.apply(null, xs) + m, Math.max.apply(null, zs) + m];
    water.x = (water.box[0] + water.box[2]) / 2; water.z = (water.box[1] + water.box[3]) / 2;
    if (water.kind === "river") {
      water.width = w.width || 6;
      water.line = water.points.length > 2 ? smoothLine(water.points) : water.points.slice();
      // A level for every point of the smooth line, between those given.
      const n = water.line.length - 1, last = water.points.length - 1, levels = w.levels || [];
      water.heights = water.line.map(function (_, k) {
        const t = n ? k / n * last : 0, i = Math.min(Math.floor(t), Math.max(0, last - 1)), a = t - i;
        const y0 = levels[i] != null ? levels[i] : 0, y1 = levels[i + 1] != null ? levels[i + 1] : y0;
        return y0 + (y1 - y0) * a;
      });
      water.y = Math.min.apply(null, water.heights);
    }
    return water;
  }

  function toSegment(x, z, ax, az, bx, bz) { // [distance, 0..1 along]
    const dx = bx - ax, dz = bz - az;
    const t = Game.clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1), 0, 1);
    return [Math.hypot(x - ax - dx * t, z - az - dz * t), t];
  }
  // Inside a polygon: metres in from its edge; outside: minus that.
  function insidePolygon(p, x, z) {
    let inside = false, near = Infinity;
    for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
      const ax = p[j][0], az = p[j][1], bx = p[i][0], bz = p[i][1];
      if ((az > z) !== (bz > z) && x < (bx - ax) * (z - az) / (bz - az) + ax) inside = !inside;
      near = Math.min(near, toSegment(x, z, ax, az, bx, bz)[0]);
    }
    return inside ? near : -near;
  }
  // One filed piece of water at x, z: { water, y, edge } with `edge`
  // the metres in from the shore (below 0: out of the water).
  function waterHere(item, x, z) {
    const w = item.water;
    if (w.kind === "pond") return { water: w, y: w.y, edge: w.radius - Math.hypot(x - w.x, z - w.z) };
    if (w.kind === "lake") return { water: w, y: w.y, edge: insidePolygon(w.points, x, z) };
    let best = null;
    for (let k = item.from; k < item.to; k++) {
      const a = w.line[k], b = w.line[k + 1], s = toSegment(x, z, a[0], a[1], b[0], b[1]);
      const edge = w.width / 2 - s[0];
      if (!best || edge > best.edge) best = { water: w, y: w.heights[k] + (w.heights[k + 1] - w.heights[k]) * s[1], edge: edge };
    }
    return best;
  }
  // The water at a spot, or null: { water, y (its surface), edge }.
  function waterAt(x, z) {
    const items = squareAt(squareOf(x), squareOf(z)).waters;
    let best = null;
    for (let i = 0; i < items.length; i++) {
      const h = waterHere(items[i], x, z);
      if (h && h.edge > 0 && (!best || h.edge > best.edge)) best = h;
    }
    return best;
  }
  // The nearest water within `reach` metres (default 64), as a round
  // pond would be: { x, z, radius, y }. For a lake or river, x, z is the
  // nearest spot of its shore and radius 0.
  function nearestWater(x, z, reach) {
    reach = reach || 64;
    let best = null, edge = -Infinity;
    const seen = new Set();
    for (let ix = squareOf(x - reach); ix <= squareOf(x + reach); ix++) {
      for (let iz = squareOf(z - reach); iz <= squareOf(z + reach); iz++) {
        squareAt(ix, iz).waters.forEach(function (item) {
          if (seen.has(item)) return;
          seen.add(item);
          const h = waterHere(item, x, z);
          if (h && h.edge > edge) { edge = h.edge; best = h; }
        });
      }
    }
    if (!best || edge < -reach) return null;
    const w = best.water;
    if (w.kind === "pond") return w;
    // Walk to the shore: down the way the edge distance falls.
    const e = 0.5, d = function (px, pz) { const h = waterAt(px, pz); return h ? h.edge : 0; };
    const gx = d(x + e, z) - d(x - e, z), gz = d(x, z + e) - d(x, z - e), g = Math.hypot(gx, gz);
    const sx = edge > 0 && g > 0 ? x - gx / g * edge : x, sz = edge > 0 && g > 0 ? z - gz / g * edge : z;
    return { x: sx, z: sz, radius: 0, y: best.y, water: w };
  }

  // ---- Forest painted in the editor (format 3) ----------------------
  // For every 4 m cell of the map: trees per 100 m2 in tenths (a byte),
  // and which mix of kinds grows there (an index into map.mixes). The
  // trees come in layers of rising density: a far tile walks only the
  // layers its forest reaches, and each layer thins out with distance
  // just as a wood does.
  const LAYERS = [[0.5, 1], [1, 2], [2, 4], [4, 8], [8, 16], [16, 25.5]];
  const BLOCK = 16; // cells: the densest forest in every 64 m block is kept
  let forestMax = null;
  function forestChanged(i0, j0, i1, j1) {
    const b = land.base, nb = Math.ceil(b.across / BLOCK);
    if (!forestMax) forestMax = new Uint8Array(nb * nb);
    for (let bj = Math.floor(j0 / BLOCK); bj <= Math.floor(j1 / BLOCK); bj++) {
      for (let bi = Math.floor(i0 / BLOCK); bi <= Math.floor(i1 / BLOCK); bi++) {
        let most = 0;
        for (let j = bj * BLOCK; j < Math.min(b.down, bj * BLOCK + BLOCK); j++) {
          for (let i = bi * BLOCK, o = j * b.across + i; i < Math.min(b.across, bi * BLOCK + BLOCK); i++, o++) {
            if (land.forest[o] > most) most = land.forest[o];
          }
        }
        forestMax[bj * nb + bi] = most;
      }
    }
  }
  function forestCell(x, z) {
    const b = land.base, i = Math.floor((x - b.x) / b.cell), j = Math.floor((z - b.z) / b.cell);
    return i < 0 || j < 0 || i >= b.across || j >= b.down ? -1 : j * b.across + i;
  }
  function densityAt(x, z) { // trees per 100 m2
    if (!land.forest) return 0;
    const o = forestCell(x, z);
    return o < 0 ? 0 : land.forest[o] / 10;
  }
  function forestMost(x0, z0, x1, z1) {
    if (!forestMax) return 0;
    const b = land.base, nb = Math.ceil(b.across / BLOCK), span = b.cell * BLOCK;
    const bi0 = Math.max(0, Math.floor((x0 - b.x) / span)), bi1 = Math.min(nb - 1, Math.floor((x1 - b.x) / span));
    const bj0 = Math.max(0, Math.floor((z0 - b.z) / span)), bj1 = Math.min(nb - 1, Math.floor((z1 - b.z) / span));
    let most = 0;
    for (let bj = bj0; bj <= bj1; bj++) for (let bi = bi0; bi <= bi1; bi++) most = Math.max(most, forestMax[bj * nb + bi]);
    return most / 10;
  }
  const DEFAULT_MIX = { pine: 1 };
  function mixAt(o) {
    const mixes = land.map.mixes || [];
    return land.mix && mixes[land.mix[o]] || DEFAULT_MIX;
  }

  // ---- Woods ------------------------------------------------------
  // A wood is an area and a density; its trees are worked out square
  // of land by piece, always the same ones. They stand on a shaken grid:
  // irregular, but never two in one spot however dense it gets.
  function insideWood(wood, x, z) { // metres in from the edge, or < 0
    for (let i = 0; i < wood.gaps.length; i++) {
      const g = wood.gaps[i];
      if (Math.hypot(x - g.x, z - g.z) < g.radius) return -1;
    }
    if (!wood.points) return wood.radius - Math.hypot(x - wood.x, z - wood.z);
    let inside = false, near = Infinity;
    const p = wood.points;
    for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
      const ax = p[j][0], az = p[j][1], bx = p[i][0], bz = p[i][1];
      if ((az > z) !== (bz > z) && x < (bx - ax) * (z - az) / (bz - az) + ax) inside = !inside;
      const t = Game.clamp(((x - ax) * (bx - ax) + (z - az) * (bz - az)) /
        ((bx - ax) * (bx - ax) + (bz - az) * (bz - az) || 1), 0, 1);
      near = Math.min(near, Math.hypot(x - ax - (bx - ax) * t, z - az - (bz - az) * t));
    }
    return inside ? near : -near;
  }

  function onRoad(roads, x, z) {
    for (let i = 0; i < roads.length; i++) {
      const r = roads[i], line = r.road.line, reach = r.road.width / 2 + 1.4;
      for (let k = r.from; k <= r.to; k++) {
        if (Math.abs(line[k][0] - x) < reach && Math.abs(line[k][1] - z) < reach) return true;
      }
    }
    return false;
  }

  // How far away a tree can be seen. Of a crowd of trees fewer and
  // fewer are drawn with distance, so there are never more than
  // `crowd(d)` per 100 m2 at d metres. Each tree fades out for good at
  // its own distance; nothing ever changes all at once.
  const FARTHEST = 6000;
  function reachOf(share) { // share: trees per 100 m2 that are at least as visible
    const d = 90 * Math.pow(14 / share, 1 / 1.4);
    return Math.min(FARTHEST, d < 640 ? d : 640 * Math.sqrt(0.9 / share));
  }
  function shareAt(reach) { // the inverse
    return reach < 640 ? 14 * Math.pow(90 / reach, 1.4) : 0.9 * 640 * 640 / (reach * reach);
  }

  function hash(a, b, c) {
    let h = Math.imul(a, 73856093) ^ Math.imul(b, 19349663) ^ Math.imul(c, 83492791);
    h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
    h = Math.imul(h ^ (h >>> 12), 0x297a2d39);
    return (h ^ (h >>> 15)) >>> 0;
  }

  // Which trees stay longest has to be known without looking at all of
  // them. Grid cells are grouped in blocks of 2 x 2, those in blocks of
  // 4 x 4 and so on, and every block picks one of its four parts.
  function chosen(level, bx, bz, seed) {
    for (let l = level; l > 0; l--) {
      const q = hash(bx, bz, seed * 16 + l);
      bx = bx * 2 + (q & 1);
      bz = bz * 2 + ((q >> 1) & 1);
    }
    return [bx, bz];
  }
  function rankOf(level, gx, gz, seed) { // blocks this cell is the pick of
    let l = level, bx = gx >> l, bz = gz >> l;
    while (l < 12) {
      const q = hash(bx >> 1, bz >> 1, seed * 16 + l + 1);
      if ((bx & 1) !== (q & 1) || (bz & 1) !== ((q >> 1) & 1)) break;
      bx >>= 1; bz >>= 1; l++;
    }
    return l;
  }

  function buildingsNear(x0, z0, size) { // trees keep clear of what people made
    const built = [];
    for (let ix = squareOf(x0 - 6); ix <= squareOf(x0 + size + 6); ix++) {
      for (let iz = squareOf(z0 - 6); iz <= squareOf(z0 + size + 6); iz++) {
        squareAt(ix, iz).objects.forEach(function (o) {
          const def = Game.models[o.type];
          if (def && def.category !== "Nature") built.push(o);
        });
      }
    }
    return built;
  }

  // The trees of all woods in an area, those that can be seen from at
  // least `minReach` metres. A generator: it yields now and then, and
  // returns the list of { kind, seed, x, z, rotY, scale, reach,
  // full }; from `full` metres on it is a flat picture.
  function* treesIn(x0, z0, size, minReach) {
    const trees = [], x1 = x0 + size, z1 = z0 + size;
    const woods = land.woods.filter(function (w) {
      return w.box[0] < x1 && w.box[2] > x0 && w.box[1] < z1 && w.box[3] > z0;
    });
    const painted = forestMost(x0, z0, x1, z1);
    if (!woods.length && !painted) return trees;
    const built = buildingsNear(x0, z0, size);
    if (painted) yield* forestTrees(trees, x0, z0, x1, z1, minReach, built, painted);
    let tried = 0;
    for (const wood of woods) {
      const kinds = Object.keys(wood.mix), cell = 10 / Math.sqrt(wood.density);
      const total = kinds.reduce(function (sum, k) { return sum + wood.mix[k]; }, 0);
      const level = Math.max(0, Math.min(12, Math.floor(-Math.log2(shareAt(minReach) / wood.density) / 2)));
      const block = cell * (1 << level);
      const bx0 = Math.floor(Math.max(x0, wood.box[0]) / block), bx1 = Math.min(x1, wood.box[2]);
      const bz0 = Math.floor(Math.max(z0, wood.box[1]) / block), bz1 = Math.min(z1, wood.box[3]);
      for (let bx = bx0; bx * block < bx1; bx++) {
        for (let bz = bz0; bz * block < bz1; bz++) {
          if (++tried % 64 === 0) yield;
          const g = chosen(level, bx, bz, wood.seed), gx = g[0], gz = g[1];
          const seed = Math.imul(gx, 73856093) ^ Math.imul(gz, 19349663) ^ Math.imul(wood.seed, 83492791);
          const rng = Game.makeRng(seed);
          const x = (gx + 0.1 + rng() * 0.8) * cell, z = (gz + 0.1 + rng() * 0.8) * cell;
          if (x < x0 || x >= x1 || z < z0 || z >= z1) continue;
          const rank = rankOf(level, gx, gz, wood.seed) + (hash(gx, gz, 7) & 1023) / 1024;
          const reach = reachOf(wood.density * Math.pow(4, -rank));
          if (reach < minReach) continue;
          const depth = insideWood(wood, x, z);
          if (depth < 0 || rng() * wood.edge > depth + wood.edge * 0.15) continue;
          const here = squareAt(squareOf(x), squareOf(z));
          if (onRoad(here.roads, x, z)) continue;
          if (wet(here, x, z)) continue;
          if (built.some(function (o) { return Math.hypot(x - o.x, z - o.z) < 6; })) continue;
          let pick = rng() * total, kind = kinds[0];
          for (let i = 0; i < kinds.length; i++) {
            kind = kinds[i];
            pick -= wood.mix[kind];
            if (pick < 0) break;
          }
          trees.push({
            kind: kind, seed: seed >>> 1, x: x, z: z,
            rotY: rng() * 6.283, scale: 0.8 + rng() * 0.4, reach: reach, full: wood.full,
          });
        }
      }
    }
    return trees;
  }

  function wet(here, x, z) {
    for (let i = 0; i < here.waters.length; i++) {
      const h = waterHere(here.waters[i], x, z);
      if (h && h.edge > -1.5) return true;
    }
    return false;
  }

  // The trees of the painted forest in an area (see forestChanged).
  function* forestTrees(trees, x0, z0, x1, z1, minReach, built, most) {
    const tooSteep = Math.tan((Game.CONFIG.maxSlope + 14) * Math.PI / 180);
    let tried = 0;
    for (let k = 0; k < LAYERS.length; k++) {
      const low = k ? LAYERS[k][0] : 0, high = LAYERS[k][1], density = high - low, seed = 1000 + k;
      if (most <= low || most < LAYERS[0][0]) break;
      const cell = 10 / Math.sqrt(density);
      const level = Math.max(0, Math.min(12, Math.floor(-Math.log2(shareAt(minReach) / density) / 2)));
      const block = cell * (1 << level);
      for (let bx = Math.floor(x0 / block); bx * block < x1; bx++) {
        for (let bz = Math.floor(z0 / block); bz * block < z1; bz++) {
          if (++tried % 64 === 0) yield;
          const g = chosen(level, bx, bz, seed), gx = g[0], gz = g[1];
          const tseed = Math.imul(gx, 73856093) ^ Math.imul(gz, 19349663) ^ Math.imul(seed, 83492791);
          const rng = Game.makeRng(tseed);
          const x = (gx + 0.1 + rng() * 0.8) * cell, z = (gz + 0.1 + rng() * 0.8) * cell;
          if (x < x0 || x >= x1 || z < z0 || z >= z1) continue;
          const o = forestCell(x, z);
          if (o < 0) continue;
          const here = land.forest[o] / 10;
          // Only as much of this layer as the forest here is dense.
          if (here < LAYERS[0][0] || here <= low || rng() * density > here - low) continue;
          const rank = rankOf(level, gx, gz, seed) + (hash(gx, gz, 7) & 1023) / 1024;
          const reach = reachOf(here * Math.pow(4, -rank));
          if (reach < minReach) continue;
          const sq = squareAt(squareOf(x), squareOf(z));
          if (onRoad(sq.roads, x, z) || wet(sq, x, z)) continue;
          if (built.some(function (b) { return Math.hypot(x - b.x, z - b.z) < 6; })) continue;
          if (Game.land.steepness(x, z) > tooSteep) continue;
          const mix = mixAt(o), kinds = Object.keys(mix);
          let total = 0;
          for (let i = 0; i < kinds.length; i++) total += mix[kinds[i]];
          let pick = rng() * total, kind = kinds[0];
          for (let i = 0; i < kinds.length; i++) {
            kind = kinds[i];
            pick -= mix[kind];
            if (pick < 0) break;
          }
          trees.push({
            kind: kind, seed: tseed >>> 1, x: x, z: z, rotY: rng() * 6.283, scale: 0.8 + rng() * 0.4,
            reach: reach, full: here > 12 ? 40 : here > 6 ? 55 : 80,
          });
        }
      }
    }
  }

  // How closed the treetops are at a spot, 0..1. From afar the ground
  // itself takes on the colour of the wood.
  function canopyAt(x, z) {
    const woods = squareAt(squareOf(x), squareOf(z)).woods;
    let best = Math.min(1, densityAt(x, z) / 6);
    for (let i = 0; i < woods.length; i++) {
      const depth = insideWood(woods[i], x, z);
      if (depth > 0) best = Math.max(best, Math.min(1, depth / (woods[i].edge + 1)) * Math.min(1, woods[i].density / 6));
    }
    return best;
  }

  Game.land = {
    SQUARE: SQUARE,
    open: open,
    keyOf: keyOf,
    squareOf: squareOf,
    squareAt: squareAt,
    treesIn: treesIn,
    canopyAt: canopyAt,
    refile: refile,
    waterAt: waterAt,
    nearestWater: nearestWater,
    deckAt: deckAt,
    standAt: standAt,
    // How steep what you stand on is, like steepness below.
    standSteepness: function (x, z) {
      const gx = standAt(x + 0.5, z) - standAt(x - 0.5, z), gz = standAt(x, z + 0.5) - standAt(x, z - 0.5);
      return Math.hypot(gx, gz);
    },
    densityAt: densityAt,
    forestChanged: forestChanged, // (cells i0, j0, i1, j1) after painting
    get mix() { return land.mix; },
    FARTHEST: FARTHEST,
    heightAt: heightAt,
    // How steep the ground is: rise over run (tan of the slope).
    steepness: function (x, z) {
      const gx = heightAt(x + 0.5, z) - heightAt(x - 0.5, z), gz = heightAt(x, z + 0.5) - heightAt(x, z - 0.5);
      return Math.hypot(gx, gz);
    },
    baseHeightAt: function (x, z) { return smooth(land.base, x, z); },
    smoothLine: smoothLine,
    get map() { return land.map; },
    get base() { return land.base; },
    get forest() { return land.forest; },
    get waters() { return land.waters; },
    get slowAreas() { return land.slowAreas; },
    get birds() { return land.birds; },
    get wagons() { return land.wagons; },
    get roads() { return land.roads; },   // [{ kind, width, line }], every path of the map
    get objects() { return land.placed; }, // every placed object, at its place on the map
    get people() { return land.people; },
    get spawn() { return land.spawn; },
    get limits() {
      const b = land.base, w = (b.across - 1) * b.cell, d = (b.down - 1) * b.cell;
      return land.map.limits || [b.x + 3, b.z + 3, b.x + w - 3, b.z + d - 3];
    },
  };
})();
