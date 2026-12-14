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
  const NOTHING = { grounds: [], objects: [], plants: [], roads: [], paint: [], woods: [], waters: [] };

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
      const water = moved(w), r = w.radius + 2;
      land.waters.push(water);
      file("waters", water, water.x - r, water.z - r, water.x + r, water.z + r);
    });
    (from.paint || []).forEach(function (p) {
      const mark = moved(p), r = Math.hypot(p.hw, p.hd) + p.soft;
      file("paint", mark, mark.x - r, mark.z - r, mark.x + r, mark.z + r);
    });
    (from.plants || []).forEach(function (group) {
      group.at.forEach(function (p) {
        const x = p[0] + dx, z = p[1] + dz;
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
      file("woods", wood, Math.min.apply(null, xs), Math.min.apply(null, zs),
        Math.max.apply(null, xs), Math.max.apply(null, zs));
    });
    (from.slowAreas || []).forEach(function (a) { land.slowAreas.push(moved(a)); });
    (from.birds || []).forEach(function (b) { land.birds.push(moved(b)); });
    (from.objects || []).forEach(function (o) {
      const object = moved(o);
      if (prefix) object.id = prefix + "/" + o.id;
      file("objects", object, object.x, object.z, object.x, object.z);
    });
  }

  function open(map) {
    squares = new Map();
    land = { map: map, waters: [], slowAreas: [], birds: [], base: openGrid(map.ground) };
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

  // ---- Woods ------------------------------------------------------
  // A wood is an area and a density; its trees are worked out square
  // by square, always the same ones. They stand on a shaken grid:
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

  function treesIn(ix, iz) {
    const here = squareAt(ix, iz), trees = [];
    if (!here.woods.length) return trees;
    const x0 = ix * SQUARE, z0 = iz * SQUARE;
    const built = []; // trees keep clear of what people made
    for (let a = -1; a <= 1; a++) {
      for (let b = -1; b <= 1; b++) {
        squareAt(ix + a, iz + b).objects.forEach(function (o) {
          const def = Game.models[o.type];
          if (def && def.category !== "Nature") built.push(o);
        });
      }
    }
    here.woods.forEach(function (wood) {
      const kinds = Object.keys(wood.mix), cell = 10 / Math.sqrt(wood.density);
      const total = kinds.reduce(function (sum, k) { return sum + wood.mix[k]; }, 0);
      for (let gx = Math.floor(x0 / cell); gx * cell < x0 + SQUARE; gx++) {
        for (let gz = Math.floor(z0 / cell); gz * cell < z0 + SQUARE; gz++) {
          const seed = Math.imul(gx, 73856093) ^ Math.imul(gz, 19349663) ^ Math.imul(wood.seed, 83492791);
          const rng = Game.makeRng(seed);
          const x = (gx + 0.1 + rng() * 0.8) * cell, z = (gz + 0.1 + rng() * 0.8) * cell;
          // Cells on the border are tried from both sides; the tree
          // belongs to the square it stands in.
          if (squareOf(x) !== ix || squareOf(z) !== iz) continue;
          const depth = insideWood(wood, x, z);
          if (depth < 0 || rng() * wood.edge > depth + wood.edge * 0.15) continue;
          if (onRoad(here.roads, x, z)) continue;
          if (here.waters.some(function (w) { return Math.hypot(x - w.x, z - w.z) < w.radius + 1.5; })) continue;
          if (built.some(function (o) { return Math.hypot(x - o.x, z - o.z) < 6; })) continue;
          let pick = rng() * total, kind = kinds[0];
          for (let i = 0; i < kinds.length; i++) {
            kind = kinds[i];
            pick -= wood.mix[kind];
            if (pick < 0) break;
          }
          trees.push({
            id: "tree/" + gx + "," + gz + "," + wood.seed, type: kind, x: x, z: z,
            rotY: rng() * 6.283, scale: 0.8 + rng() * 0.4, seed: seed >>> 1, params: {},
          });
        }
      }
    });
    return trees;
  }

  Game.land = {
    SQUARE: SQUARE,
    open: open,
    keyOf: keyOf,
    squareOf: squareOf,
    squareAt: squareAt,
    treesIn: treesIn,
    heightAt: heightAt,
    baseHeightAt: function (x, z) { return smooth(land.base, x, z); },
    smoothLine: smoothLine,
    get map() { return land.map; },
    get base() { return land.base; },
    get waters() { return land.waters; },
    get slowAreas() { return land.slowAreas; },
    get birds() { return land.birds; },
    get spawn() { return land.spawn; },
    get limits() {
      const b = land.base, w = (b.across - 1) * b.cell, d = (b.down - 1) * b.cell;
      return land.map.limits || [b.x + 3, b.z + 3, b.x + w - 3, b.z + d - 3];
    },
  };
})();
