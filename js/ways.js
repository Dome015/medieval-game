// ------------------------------------------------------------------
// Ways: how villagers get about. Every path of the map (roads, tracks,
// and "way"s, which are walked but not drawn) becomes a net of points a
// couple of metres apart, joined where paths meet. Nothing has to be
// added to a map for it: paths that touch are joined.
//
//   Game.ways.nearest(x, z, faces)   the closest point; faces (radians,
//                                    as rotY): only in front of a door
//   Game.ways.route(from, to, past, trodden)
//                                    [point, ...] along the shortest way
//   Game.ways.doorOf(object)         { x, z, face, at } of a building
//   Game.ways.visits()               [{ x, z, face, at }] where people
//                                    stop: at stalls, wells, crosses
//   Game.ways.sellAt(object)         { x, z, face, at, way } behind a
//                                    stall; way: from `at` round to it
//
// A point is { x, z, w (the path's width), next: [{ to, far }],
// through (false on a blind end, which leads nowhere but back) }.
// ------------------------------------------------------------------
(function () {
  "use strict";
  const STEP = 2, JOIN = 1.7;
  let points = null, visits = null, cells = null;

  const key = function (x, z) { return Math.floor(x / 4) + "," + Math.floor(z / 4); };
  function near(x, z, reach, fn) {
    const r = Math.ceil(reach / 4), cx = Math.floor(x / 4), cz = Math.floor(z / 4);
    for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) (cells.get(cx + i + "," + (cz + j)) || []).forEach(function (p) {
      const d = Math.hypot(p.x - x, p.z - z);
      if (d <= reach) fn(p, d);
    });
  }
  function link(a, b) {
    if (a === b || a.next.some(function (n) { return n.to === b; })) return;
    const far = Math.hypot(a.x - b.x, a.z - b.z);
    a.next.push({ to: b, far: far });
    b.next.push({ to: a, far: far });
  }

  function open() {
    points = []; visits = []; cells = new Map();
    Game.land.roads.forEach(function (road, r) {
      let last = null, gone = Infinity;
      road.line.forEach(function (p, i) {
        if (i) gone += Math.hypot(p[0] - road.line[i - 1][0], p[1] - road.line[i - 1][1]);
        if (gone < STEP && i < road.line.length - 1) return;
        gone = 0;
        const q = { x: p[0], z: p[1], w: road.width, road: r, id: points.length, next: [] };
        points.push(q);
        const k = key(q.x, q.z);
        if (!cells.has(k)) cells.set(k, []);
        cells.get(k).push(q);
        if (last) link(last, q);
        last = q;
      });
    });
    // Where paths meet or cross: each point to the nearest of the other's.
    points.forEach(function (p) {
      const best = new Map();
      near(p.x, p.z, JOIN, function (q, d) {
        if (q.road !== p.road && (!best.has(q.road) || d < best.get(q.road).d)) best.set(q.road, { q: q, d: d });
      });
      best.forEach(function (b) { link(p, b.q); });
    });
    Game.land.objects.forEach(function (o) {
      ((Game.models[o.type] || {}).visits || []).forEach(function (v) {
        const at = place(o, v[0], v[1]), p = nearest(at.x, at.z);
        if (p && Math.hypot(p.x - at.x, p.z - at.z) < 8) {
          visits.push({ x: at.x, z: at.z, face: Math.atan2(o.x - at.x, o.z - at.z), at: p, user: null, id: o.id });
        }
      });
    });
    // Blind ends: what is left over when dead ends are taken off, one
    // point after another.
    const ends = [];
    points.forEach(function (p) { p.through = true; p.open = p.next.length; if (p.open < 2) ends.push(p); });
    while (ends.length) {
      const p = ends.pop();
      if (!p.through) continue;
      p.through = false;
      p.next.forEach(function (n) { if (n.to.through && --n.to.open < 2) ends.push(n.to); });
    }
    // A market is in the way: whoever isn't going there would rather walk
    // round it. (busy: how much longer a stretch seems than it is.)
    points.forEach(function (p) {
      const stalls = visits.reduce(function (n, v) { return n + (Math.hypot(v.x - p.x, v.z - p.z) < 14 ? 1 : 0); }, 0);
      p.busy = 1 + 0.3 * Math.min(4, stalls);
    });
  }

  // A spot of an object's own space, on the map.
  function place(o, lx, lz) {
    const c = Math.cos(o.rotY || 0), s = Math.sin(o.rotY || 0), k = o.scale || 1;
    return { x: o.x + (lx * c + lz * s) * k, z: o.z + (-lx * s + lz * c) * k };
  }

  function nearest(x, z, faces) {
    if (!points) open();
    let best = null, far = Infinity;
    for (let reach = 4; reach <= 32 && !best; reach *= 2) near(x, z, reach, function (p, d) {
      if (faces != null && d > 1) {
        const off = Math.atan2(p.x - x, p.z - z) - faces;
        if (Math.cos(off) < 0.35) return; // beside or behind the door
        d /= 0.6 + 0.4 * Math.cos(off);
      }
      if (d < far) { far = d; best = p; }
    });
    return best;
  }

  // Shortest way between two points (A*), or null if they aren't joined.
  let round = 0;
  // `past`: { x, z, r }, somewhere to keep out of. `trodden`: a Set of
  // points they'd rather not walk again.
  function route(from, to, past, trodden) {
    if (!from || !to) return null;
    const stamp = ++round, heap = [];
    const push = function (p, f) {
      let i = heap.push({ p: p, f: f }) - 1;
      while (i) { const up = (i - 1) >> 1; if (heap[up].f <= heap[i].f) break; const t = heap[i]; heap[i] = heap[up]; heap[up] = t; i = up; }
    };
    const pop = function () {
      const top = heap[0], end = heap.pop();
      if (heap.length) {
        heap[0] = end;
        for (let i = 0; ;) {
          let c = 2 * i + 1;
          if (c >= heap.length) break;
          if (c + 1 < heap.length && heap[c + 1].f < heap[c].f) c++;
          if (heap[i].f <= heap[c].f) break;
          const t = heap[i]; heap[i] = heap[c]; heap[c] = t; i = c;
        }
      }
      return top;
    };
    from.round = stamp; from.far = 0; from.back = null; from.done = false;
    push(from, 0);
    while (heap.length) {
      const p = pop().p;
      if (p === to) {
        const way = [];
        for (let q = to; q; q = q.back) way.push(q);
        return way.reverse();
      }
      if (p.done) continue;
      p.done = true;
      p.next.forEach(function (n) {
        const q = n.to, far = p.far + n.far * q.busy * (trodden && trodden.has(q) ? 12 : 1);
        if (past && q !== to && Math.hypot(q.x - past.x, q.z - past.z) < past.r) return;
        if (q.round === stamp && q.far <= far) return;
        q.round = stamp; q.far = far; q.back = p; q.done = false;
        push(q, far + Math.hypot(q.x - to.x, q.z - to.z));
      });
    }
    return null;
  }

  Game.ways = {
    get points() { if (!points) open(); return points; },
    visits: function () { if (!points) open(); return visits; },
    forget: function () { points = null; }, // the map's paths have changed
    nearest: nearest, route: route,
    // Behind the counter, and the way there round the end of the stall:
    // from the point of the net that makes it shortest.
    sellAt: function (o) {
      const def = o && Game.models[o.type];
      if (!def || !def.sell) return null;
      const s = typeof def.sell === "function" ? def.sell(Object.assign({}, def.defaults, o.params)) : def.sell;
      const c = Math.cos(o.rotY || 0), n = Math.sin(o.rotY || 0), k = o.scale || 1, back = -1.5;
      if (!points) open();
      let best = null, least = Infinity;
      near(o.x, o.z, 12, function (p) {
        const dx = p.x - o.x, dz = p.z - o.z, x = (dx * c - dz * n) / k, z = (dx * n + dz * c) / k, way = [];
        if (z > back) {
          const side = x < 0 ? -s[2] : s[2];
          if (Math.abs(x) < s[2]) way.push([side, Math.min(z, 1.5)]);
          way.push([side, back]);
        }
        way.push([s[0], back]);
        let far = 0, a = [x, z];
        way.forEach(function (b) { far += Math.hypot(b[0] - a[0], b[1] - a[1]); a = b; });
        if (far < least) { least = far; best = { at: p, way: way }; }
      });
      if (!best) return null;
      const at = place(o, s[0], s[1]);
      return { x: at.x, z: at.z, face: o.rotY || 0, at: best.at, id: o.id, way: best.way.map(function (b) { return Object.assign(place(o, b[0], b[1]), { round: true }); }) };
    },
    // The door: x, z on its threshold; `at` the point of the net before it.
    doorOf: function (o) {
      const def = o && Game.models[o.type];
      if (!def || !def.door) return null;
      const d = def.door(Object.assign({}, def.defaults, o.params)), p = place(o, d[0], d[1] + 0.2), face = o.rotY || 0;
      const at = nearest(p.x, p.z, face);
      return at ? { x: p.x, z: p.z, face: face, at: at, id: o.id, type: o.type } : null;
    },
  };
})();
