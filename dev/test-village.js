// ------------------------------------------------------------------
// index.html?map=test-village: a walled town grown out of a village, and
// the people who live in it. Called by dev/test-maps.js.
//
// From the middle outwards: the market square with its moot hall, a ring
// of lanes round it (m..), a second ring (p..) with three smaller market
// places on it, the church and the keep, a lane along the inside of the
// wall (w..), the wall with its gates, and suburbs and farms outside
// along a last ring (o..).
//
// The lanes are drawn by hand below (NODES, LANES); the houses are set
// along them by rule, wall to wall and crooked round the square, poorer
// towards the wall, scattered outside it, wherever there is room.
// Everything is an ordinary object of an ordinary map (docs/map-format.md).
// ------------------------------------------------------------------
(function () {
  "use strict";
  // Somewhere by its bearing from the market cross (degrees, clockwise from
  // north) and how far out it is.
  const P = function (bearing, r) { const a = bearing * Math.PI / 180; return [Math.round(Math.sin(a) * r * 10) / 10, Math.round(-Math.cos(a) * r * 10) / 10]; };
  // Where lanes meet: s.. on the square, m.. the first ring, p.. the
  // second, w.. and q.. (posterns) and r.. (the four roads) along the wall,
  // o.. outside.
  const NODES = {
    sn: [0, -19], sne: [20, -16], se: [23, 1], sse: [21, 16], ss: [2, 19], ssw: [-20, 17], sw: [-23, -1], snw: [-21, -16],
    c1: [-5, 3], c2: [0, 8], c3: [5, 3], c4: [0, -2],
    m1: [-4, -47], m2: [28, -41], m3: [47, -14], m4: [49, 18], m5: [25, 43], m6: [-6, 47], m7: [-35, 39], m8: [-51, 8], m9: [-43, -27],
    p1: P(-3, 83), p3: P(50, 80), p4: P(77, 83), p5: P(104, 82), p7: P(155, 80), p8: P(182, 83), p9: P(208, 80), p11: P(263, 84), p12: P(290, 85), p13: P(318, 82),
    h1: P(310, 66),
    rn: P(-1, 103), wa: P(14, 101), q2: P(31, 103), wb: P(45, 100), wc: P(80, 102), re: P(104, 103), wd: P(118, 101), we: P(133, 104), q7: P(152, 102), wf: P(167, 101), rs: P(181, 103),
    wg: P(198, 101), wh: P(216, 103), q10: P(236, 102), wi: P(250, 101), rw: P(264, 103), wj: P(281, 101), wk: P(299, 103), q13: P(318, 101), wl: P(338, 102),
    o1: [12, -148], o2: [90, -124], o3: [148, -53], o4: [156, 38], o5: [100, 120], o6: [14, 150], o7: [-72, 136], o8: [-146, 66], o9: [-156, -30], o10: [-88, -122],
  };
  // [from, to, kind, width, bends in between]; without bends it curves a little by itself
  const LANES = [
    // round the square and across it: walked, not drawn
    ["sn", "sne", "way", 3, []], ["sne", "se", "way", 3, []], ["se", "sse", "way", 3, []], ["sse", "ss", "way", 3, []], ["ss", "ssw", "way", 3, []], ["ssw", "sw", "way", 3, []], ["sw", "snw", "way", 3, []], ["snw", "sn", "way", 3, []],
    ["c1", "c2", "way", 2, [[-3.6, 6.6]]], ["c2", "c3", "way", 2, [[3.6, 6.6]]], ["c3", "c4", "way", 2, [[3.6, -0.6]]], ["c4", "c1", "way", 2, [[-3.6, -0.6]]],
    ["sw", "c1", "way", 2.4, [[-14, 1.5]]], ["c3", "se", "way", 2.4, [[14, 2]]], ["ss", "c2", "way", 2.4, []], ["snw", "c1", "way", 2, [[-9, -5]]], ["sne", "c3", "way", 2, [[9, -5]]],
    // the four roads out
    ["sn", "m1", "road", 3.8, [[2, -33]]], ["m1", "p1", "road", 3.8, [[-2, -65]]], ["p1", "rn", "road", 3.8], ["rn", "o1", "road", 3.8, [[2, -126]]], ["o1", [44, -440], "road", 3.8, [[26, -220], [22, -320]]],
    ["ss", "m6", "road", 3.8, [[-3, 33]]], ["m6", "p8", "road", 3.8, [[-7, 65]]], ["p8", "rs", "road", 3.8], ["rs", "o6", "road", 3.8, [[3, 126]]], ["o6", [-30, 440], "road", 3.8, [[24, 220], [4, 320]]],
    ["se", "m4", "road", 3.6, [[36, 6]]], ["m4", "p5", "road", 3.6, [[64, 21]]], ["p5", "re", "road", 3.6], ["re", "o4", "road", 3.6, [[128, 28]]], ["o4", [440, 70], "road", 3.6, [[220, 50], [310, 44]]],
    ["sw", "m8", "road", 3.6, [[-37, 1]]], ["m8", "p11", "road", 3.6, [[-67, 12]]], ["p11", "rw", "road", 3.6], ["rw", "o9", "road", 3.6, [[-129, -6]]], ["o9", [-440, -24], "road", 3.6, [[-230, -44], [-330, -20]]],
    // from the square to the first ring, and round that
    ["sne", "m2", "track", 2.1, [[26, -29]]], ["sne", "m3", "track", 1.8, [[33, -20]]], ["sse", "m5", "track", 2.1, [[21, 30]]], ["ssw", "m7", "track", 2.1, [[-30, 26]]], ["snw", "m9", "track", 2.1, [[-31, -19]]],
    ["m1", "m2", "track", 2, [[13, -49]]], ["m2", "m3", "track", 2, [[41, -30]]], ["m3", "m4", "track", 2, [[51, 2]]], ["m4", "m5", "track", 2, [[42, 34]]], ["m5", "m6", "track", 2, [[9, 48]]],
    ["m6", "m7", "track", 2, [[-21, 46]]], ["m7", "m8", "track", 2, [[-48, 25]]], ["m8", "m9", "track", 2, [[-52, -11]]], ["m9", "m1", "track", 2, [[-25, -43]]],
    // on to the second, and round it by way of the three market places
    ["m2", "p2i", "track", 2.2], ["m2", "p3", "track", 1.8], ["m3", "p4", "track", 2], ["m5", "p6i", "track", 2.2], ["m5", "p7", "track", 1.8], ["m7", "p9", "track", 2], ["m7", "p10i", "track", 2.2],
    ["m9", "h1", "track", 2], ["h1", "p13", "track", 2],
    ["p1", "p2n", "track", 2.2], ["p2s", "p3", "track", 2.2], ["p3", "p4", "track", 2.2], ["p4", "p5", "track", 2.2], ["p5", "p6n", "track", 2.2], ["p6s", "p7", "track", 2.2], ["p7", "p8", "track", 2.2],
    ["p8", "p9", "track", 2.2], ["p9", "p10n", "track", 2.2], ["p10s", "p11", "track", 2.2], ["p11", "p12", "track", 2.2], ["p12", "p13", "track", 2.2], ["p13", "p1", "track", 2.2],
    // on to the wall, and along it (but for the keep, which is in the way)
    ["p2o", "q2", "track", 2], ["p3", "wb", "track", 1.8], ["p4", "wc", "track", 1.8], ["p6o", "we", "track", 2], ["p7", "q7", "track", 2], ["p9", "wh", "track", 1.8], ["p10o", "q10", "track", 2], ["p12", "wj", "track", 1.8], ["p13", "q13", "track", 2],
    ["rn", "wa", "track", 1.8], ["wa", "q2", "track", 1.8], ["q2", "wb", "track", 1.8], ["wc", "re", "track", 1.8], ["re", "wd", "track", 1.8], ["wd", "we", "track", 1.8], ["we", "q7", "track", 1.8], ["q7", "wf", "track", 1.8], ["wf", "rs", "track", 1.8],
    ["rs", "wg", "track", 1.8], ["wg", "wh", "track", 1.8], ["wh", "q10", "track", 1.8], ["q10", "wi", "track", 1.8], ["wi", "rw", "track", 1.8], ["rw", "wj", "track", 1.8], ["wj", "wk", "track", 1.8], ["wk", "q13", "track", 1.8], ["q13", "wl", "track", 1.8], ["wl", "rn", "track", 1.8],
    // out by the four posterns, and round outside
    ["q2", "o2", "track", 2], ["q7", "o5", "track", 2], ["q10", "o8", "track", 2], ["q13", "o10", "track", 2],
    ["o1", "o2", "track", 2], ["o2", "o3", "track", 2], ["o3", "o4", "track", 2], ["o4", "o5", "track", 2], ["o5", "o6", "track", 2], ["o6", "o7", "track", 2], ["o7", "o8", "track", 2], ["o8", "o9", "track", 2], ["o9", "o10", "track", 2], ["o10", "o1", "track", 2],
    // blind ends
    ["o10", [-126, -170], "track", 2, [[-104, -150]]], ["o2", [142, -166], "track", 1.8, [[118, -148]]], ["o5", [146, 160], "track", 1.8, [[126, 144]]], ["o8", [-196, 104], "track", 1.8, [[-172, 88]]], ["o7", [-104, 184], "track", 1.8, [[-86, 162]]],
  ];
  // The smaller market places: bearing, how far out, half its depth and
  // width. Each makes four nodes (o, s, i, n: outward, clockwise, inward,
  // back) and the ways round it.
  const PLACES = [
    { id: "p2", bearing: 28, r: 79, hr: 8, ht: 9, middle: "marketCross", goods: ["fish", "greens"] },
    { id: "p6", bearing: 129, r: 80, hr: 9, ht: 11.5, middle: "conduit", goods: ["greens", "pots", "bread", "apples"] },
    { id: "p10", bearing: 236, r: 80, hr: 9, ht: 11, middle: "well", goods: ["cloth", "cheese", "bread", "greens"] },
  ];
  PLACES.forEach(function (p) {
    const c = P(p.bearing, p.r), a = p.bearing * Math.PI / 180, out = [Math.sin(a), -Math.cos(a)], on = [Math.cos(a), Math.sin(a)];
    p.at = c;
    p.spot = function (u, v) { return [Math.round((c[0] + out[0] * u + on[0] * v) * 10) / 10, Math.round((c[1] + out[1] * u + on[1] * v) * 10) / 10]; };
    p.turn = function (u, v) { return Math.atan2(out[0] * u + on[0] * v, out[1] * u + on[1] * v); }; // facing that way
    [["o", p.hr, 0], ["s", 0, p.ht], ["i", -p.hr, 0], ["n", 0, -p.ht]].forEach(function (n) { NODES[p.id + n[0]] = p.spot(n[1], n[2]); });
    const k = 0.82;
    [["o", "s", 1, 1], ["s", "i", -1, 1], ["i", "n", -1, -1], ["n", "o", 1, -1]].forEach(function (l) {
      LANES.push([p.id + l[0], p.id + l[1], "way", 2.6, [p.spot(p.hr * k * l[2], p.ht * k * l[3])]]);
    });
  });
  // (which ways have houses on their outer side: those round an open place)
  const ROUND = function (l) { return l[2] === "way" && (/^s/.test(l[0]) && /^s/.test(l[1]) || /^p/.test(l[0])); };
  // The church, its tower towards h1; the keep, facing in from the wall.
  const CHURCH = { bearing: 287, r: 67 }, KEEP = { bearing: 62.5, r: 98.5 };
  // Fields, by bearing; the first few are worked.
  const FIELDS = [[262, 212, "ploughed"], [168, 214, "stubble"], [350, 212, "ploughed"], [88, 212, "ploughed"], [128, 218, "stubble"], [222, 226, "ploughed"], [20, 218, "wheat"], [108, 230, "wheat"], [152, 236, "wheat"], [186, 218, "wheat"],
    [206, 220, "wheat"], [284, 238, "wheat"], [300, 218, "stubble"], [68, 224, "wheat"], [336, 224, "wheat"], [252, 236, "wheat"]];
  const FARMERS = ["Wat", "Hob", "Piers", "Dickon", "Colin", "Perkin", "Alan"];
  const HOMES = ["crooked", "house", "hovel", "longhouse", "inn", "bakehouse", "row", "archhouse"];

  Game.testVillage = function (name, H) {
    const rand = Game.rand, pick = Game.pick, rng = Game.rng;
    const paths = LANES.map(function (l) {
      const at = function (n) { return typeof n === "string" ? NODES[n] : n; }, a = at(l[0]), b = at(l[1]);
      let bends = l[4];
      if (!bends) { // round the town if that is where it goes, and never quite straight
        const ra = Math.hypot(a[0], a[1]), rb = Math.hypot(b[0], b[1]), mx = (a[0] + b[0]) / 2, mz = (a[1] + b[1]) / 2, far = Math.hypot(b[0] - a[0], b[1] - a[1]);
        const k = Math.abs(ra - rb) < far * 0.5 ? (ra + rb) / 2 / Math.hypot(mx, mz) : 1, off = rand(-0.05, 0.05) * far;
        bends = [[mx * k - (b[1] - a[1]) / far * off, mz * k + (b[0] - a[0]) / far * off].map(H.round)];
      }
      return { kind: l[2], width: l[3], points: [a].concat(bends, [b]) };
    });
    const church = P(CHURCH.bearing, CHURCH.r), churchTurn = Math.atan2(Math.cos(CHURCH.bearing * Math.PI / 180), Math.sin(CHURCH.bearing * Math.PI / 180));
    const porch = [church[0] + Math.sin(churchTurn) * 13.6, church[1] + Math.cos(churchTurn) * 13.6].map(H.round);
    paths.push({ kind: "track", width: 2.2, points: [NODES.h1, porch] });
    const lines = paths.map(function (p) { return Game.land.smoothLine(p.points); });

    // ---- Room ----------------------------------------------------------
    // Turned boxes that nothing else may stand in.
    const CELL = 12, taken = new Map(), trod = new Map(); // by square: boxes, and points of paths
    const squares = function (x, z, r, fn) {
      for (let i = Math.floor((x - r) / CELL); i <= Math.floor((x + r) / CELL); i++) for (let j = Math.floor((z - r) / CELL); j <= Math.floor((z + r) / CELL); j++) fn(i * 4096 + j);
    };
    const into = function (map, k, v) { if (map.has(k)) map.get(k).push(v); else map.set(k, [v]); };
    const take = function (b) { squares(b.x, b.z, b.r, function (k) { into(taken, k, b); }); return b; };
    lines.forEach(function (line, i) { line.forEach(function (p) { into(trod, Math.floor(p[0] / CELL) * 4096 + Math.floor(p[1] / CELL), { x: p[0], z: p[1], w: paths[i].width / 2 }); }); });
    const box = function (x, z, turn, hw, hd) { return { x: x, z: z, c: Math.cos(turn), s: Math.sin(turn), hw: hw, hd: hd, r: Math.hypot(hw, hd) }; };
    const local = function (b, x, z) { const dx = x - b.x, dz = z - b.z; return [dx * b.c - dz * b.s, dx * b.s + dz * b.c]; };
    function apart(a, b) { // on one of the four axes
      return [a, b].some(function (p) {
        const q = p === a ? b : a, l = local(p, q.x, q.z), c = Math.abs(p.c * q.c + p.s * q.s), s = Math.abs(p.s * q.c - p.c * q.s);
        return Math.abs(l[0]) > p.hw + q.hw * c + q.hd * s || Math.abs(l[1]) > p.hd + q.hw * s + q.hd * c;
      });
    }
    function room(b, offPath, but) {
      let ok = true;
      squares(b.x, b.z, b.r, function (k) {
        if (ok && taken.has(k)) ok = !taken.get(k).some(function (o) { return o !== but && Math.hypot(o.x - b.x, o.z - b.z) < o.r + b.r && !apart(o, b); });
      });
      if (!ok || offPath < 0) return ok; // (below 0: paths don't matter)
      squares(b.x, b.z, b.r + 2.2 + offPath, function (k) {
        if (ok && trod.has(k)) ok = !trod.get(k).some(function (p) {
          const w = p.w + offPath, l = local(b, p.x, p.z);
          return Math.hypot(Math.max(0, Math.abs(l[0]) - b.hw), Math.max(0, Math.abs(l[1]) - b.hd)) < w;
        });
      });
      return ok;
    }
    const objects = [];
    const missing = [];
    // Puts down an object if there is room for its hw x hd box (`but`: it
    // may stand in that one, of the house whose wall it leans against).
    function put(type, x, z, turn, params, hw, hd, offPath, but) {
      const b = box(x, z, turn, hw, hd);
      if (!room(b, offPath == null ? 0.3 : offPath, but)) return null;
      take(b);
      const o = H.object(type, x, z, turn, params);
      objects.push(o);
      return o;
    }
    function must(type, x, z, turn, params, hw, hd) {
      // At that spot, or as near to it as there is room.
      for (let d = 0; d <= 3; d += 0.5) {
        for (let a = 0; a < (d ? 12 : 1); a++) {
          const o = put(type, H.round(x + Math.sin(a * Math.PI / 6) * d), H.round(z + Math.cos(a * Math.PI / 6) * d), turn, params, hw, hd, 0.1);
          if (o) return o;
        }
      }
      missing.push(type + " " + x + "," + z);
      return null;
    }

    const laneOf = function (a, b) { return LANES.findIndex(function (l) { return l[0] === a && l[1] === b; }); };
    // ---- The wall --------------------------------------------------------
    // Round the town just outside the lane that follows it, no true circle:
    // a gatehouse on each of the four roads, a small gate on each
    // of the four lanes that go out, towers where it turns.
    const RING = 114, ring = function (a) { return RING + 4 * Math.sin(2 * a + 1) + 2.5 * Math.sin(3 * a); }; // (a: as Math.atan2(x, z))
    const within = function (x, z) { return Math.hypot(x, z) < ring(Math.atan2(x, z)); };
    const walls = [];
    const gates = [["rn", "o1"], ["q2", "o2"], ["re", "o4"], ["q7", "o5"], ["rs", "o6"], ["q10", "o8"], ["rw", "o9"], ["q13", "o10"]].map(function (l) {
      const lane = laneOf(l[0], l[1]), line = lines[lane], k = line.findIndex(function (p) { return !within(p[0], p[1]); });
      const a = line[k - 2], b = line[k + 2], road = LANES[lane][2] === "road", params = { kind: road ? "gatehouse" : "postern", w: road ? 4.8 : 2.8 };
      const g = { x: H.round(line[k][0]), z: H.round(line[k][1]), turn: Math.atan2(b[0] - a[0], b[1] - a[1]), params: params, half: Game.wallSize.gate(params) };
      g.angle = Math.atan2(g.x, g.z);
      return g;
    }).sort(function (a, b) { return a.angle - b.angle; });
    const gateAt = function (to) { return gates.reduce(function (a, b) { return Math.hypot(a.x - to[0], a.z - to[1]) < Math.hypot(b.x - to[0], b.z - to[1]) ? a : b; }); };
    gates.forEach(function (g, i) {
      objects.push(H.object("townGate", g.x, g.z, g.turn, g.params));
      const deep = g.params.kind === "postern" ? 1.4 : 3;
      [-1, 1].forEach(function (s) { // (either side of the way through)
        const o = (g.half + g.params.w / 2) / 2 * s;
        take(box(g.x + Math.cos(g.turn) * o, g.z - Math.sin(g.turn) * o, g.turn, (g.half - g.params.w / 2) / 2, deep));
      });
      take(box(g.x, g.z, g.turn, g.half, 7)); // clear ground before it and behind
      // On to the next gate, by a tower or two.
      const next = gates[(i + 1) % gates.length], end = function (q, s) { return [q.x + Math.cos(q.turn) * (q.half - 0.3) * s, q.z - Math.sin(q.turn) * (q.half - 0.3) * s]; };
      let turn = next.angle - g.angle;
      if (turn <= 0) turn += Math.PI * 2;
      const n = Math.max(1, Math.round(turn * RING / 24) - 1), corners = [end(g, 1)];
      for (let k = 1; k <= n; k++) {
        const a = g.angle + turn * k / (n + 1), r = ring(a) + rand(-1.5, 2);
        corners.push([Math.sin(a) * r, Math.cos(a) * r]);
        objects.push(H.object("wallTower", H.round(Math.sin(a) * r), H.round(Math.cos(a) * r), a, { style: pick(["open", "open", "roof", "broken"]) }));
        take(box(Math.sin(a) * r, Math.cos(a) * r, a, 3, 3));
      }
      corners.push(end(next, -1));
      for (let k = 1; k < corners.length; k++) {
        const a = corners[k - 1], b = corners[k], from = k > 1 ? Game.wallSize.tower - 0.3 : 0, to = k < corners.length - 1 ? Game.wallSize.tower - 0.3 : 0;
        const l = Math.hypot(b[0] - a[0], b[1] - a[1]), ux = (b[0] - a[0]) / l, uz = (b[1] - a[1]) / l, long = l - from - to, parts = Math.max(1, Math.round(long / 8));
        const face = Math.atan2(-uz, ux); // (its outside: to the left of the way round)
        for (let q = 0; q < parts; q++) {
          const m = from + long * (q + 0.5) / parts, x = a[0] + ux * m, z = a[1] + uz * m;
          objects.push(H.object("townWall", H.round(x), H.round(z), face, { length: H.round(long / parts + 0.06) }));
          walls.push({ x: x, z: z, face: face, box: take(box(x, z, face, long / parts / 2, 1.9)) });
        }
      }
    });

    // The horse and cart, pulled up at the side of the south road outside
    // the gate, facing it; you start a little way behind.
    const south = lines[laneOf("rs", "o6")], nearLine = function (z) { return south.reduce(function (a, b) { return Math.abs(b[1] - z) < Math.abs(a[1] - z) ? b : a; }); };
    const c0 = nearLine(131), c1 = nearLine(127), cartTurn = Math.atan2(c1[0] - c0[0], c1[1] - c0[1]);
    const CART = { x: H.round(c0[0] - Math.cos(cartTurn) * 2.9), z: H.round(c0[1] + Math.sin(cartTurn) * 2.9), rotY: H.round(cartTurn) };
    const START = nearLine(146); // you
    take(box(START[0], START[1], cartTurn, 9, 8));
    take(box(CART.x + 2.2, CART.z - 1.5, CART.rotY, 4.6, 6)); // (and open ground beside it)

    // ---- The church and the keep -----------------------------------------
    const direct = function (type, x, z, turn, params, hw, hd, off) { // where it must go
      const o = H.object(type, x, z, turn, params), k = off || 0;
      objects.push(o);
      take(box(x + Math.sin(turn) * k, z + Math.cos(turn) * k, turn, hw, hd));
      return o;
    };
    direct("church", church[0], church[1], churchTurn, {}, 5.2, 11.8, 1.2);
    const beside = function (x, z, turn, u, v) { return [x + Math.cos(turn) * u + Math.sin(turn) * v, z - Math.sin(turn) * u + Math.cos(turn) * v]; };
    [[-9, 7], [-9.5, 0], [-9, -7], [9, 6], [9.5, -1], [9, -8], [0, -14]].forEach(function (g, i) { // the dead, all round it
      const q = beside(church[0], church[1], churchTurn, g[0], g[1]);
      put("graves", q[0], q[1], churchTurn + rand(-0.1, 0.1), { count: 4 + i % 4 }, 3.2, 2.4, 0.2);
    });
    const kb = KEEP.bearing * Math.PI / 180, keepAt = P(KEEP.bearing, KEEP.r), keepTurn = Math.atan2(-Math.sin(kb), Math.cos(kb));
    direct("keep", keepAt[0], keepAt[1], keepTurn, {}, 6.8, 9.2, 2.2);

    // ---- Houses over lanes -------------------------------------------------
    [["m3", "p4"], ["m5", "p7"], ["m7", "p9"], ["p1", "p2n"], ["p9", "wh"], ["p11", "p12"]].forEach(function (l, i) {
      const line = lines[laneOf(l[0], l[1])], k = Math.round(line.length * (i > 3 ? 0.35 : 0.5)), a = line[k - 3], b = line[k + 3], turn = Math.atan2(b[0] - a[0], b[1] - a[1]) + (i % 2 ? Math.PI : 0);
      const p = Object.assign({}, Game.models.archhouse.defaults, { w: 3.4, d: H.round(rand(4.8, 5.8)), wall: pick(["plaster", "plasterOchre", "plasterMud"]), roof: pick(["shingles", "tiles"]) }), leg = Game.archSize(p) - p.w / 2;
      const at = [-1, 1].map(function (s) { const q = beside(line[k][0], line[k][1], turn, s * (p.w / 2 + leg / 2), 0); return box(q[0], q[1], turn, leg / 2 + 0.35, p.d / 2 + 0.5); });
      if (!at.every(function (b) { return room(b, 0.05); })) { missing.push("archhouse " + l); return; }
      at.forEach(take);
      take(box(line[k][0], line[k][1], turn, p.w / 2, p.d / 2 + 1.6)); // the way through
      objects.push(H.object("archhouse", H.round(line[k][0]), H.round(line[k][1]), turn, p));
    });

    // ---- The square ------------------------------------------------------
    must("marketCross", 0, 3, 0, {}, 1.95, 1.95);
    must("moothall", 0, -10.5, 0, {}, 5.4, 3.6);
    must("well", 9.6, 8.6, 0.4, {}, 1.2, 1.2);
    const GOODS = ["greens", "bread", "fish", "cloth", "apples", "pots", "cheese"], AWNING = ["awning", "awningGreen", "awningBlue", "canvas", "awning", "boards", "awningGreen"];
    [[-15.6, -5.4, 1.5], [-15.2, 5.4, 1.62], [-15.4, 11.8, 1.5], [15.8, -8, -1.66], [15.2, -2.4, -1.48], [15.6, 6.4, -1.64], [15.2, 12.6, -1.5], [-8.2, 13.4, 3.22], [7.8, 13.8, 3.03]].forEach(function (s, i) {
      must("marketStall", s[0], s[1], s[2], { goods: GOODS[i % 7], awning: AWNING[i % 7], w: H.round(rand(2.6, 3.2)) }, 1.8, 1.1);
    });
    must("stocks", -9, -9.5, 0.4, {}, 1.1, 1);
    must("trough", 9.4, -10.4, 1.4, {}, 1.1, 0.6);
    must("handcart", -9.8, 9.2, 2.2, { load: "greens" }, 0.7, 1.1);
    [[-8.6, 1.6, 1.3], [8.2, -3.4, -1.1]].forEach(function (b) { must("bench", b[0], b[1], b[2], {}, 0.9, 0.35); });
    // Few enough lanterns that each has its own ground to light.
    const lit = []; // { x, z }: wherever there is a light at night
    [[-11.4, -9.6, "arm"], [11.6, 2, "double"], [-3.6, 11.4, "post"]].forEach(function (l) {
      const o = must("lamppost", l[0], l[1], Math.atan2(-l[0], -l[1]), { style: l[2] }, 0.3, 0.3);
      if (o) lit.push({ x: o.x, z: o.z });
    });

    // ---- The smaller market places -------------------------------------------
    // Stalls back to back round a cross, a conduit or a well, facing the ways
    // round them.
    PLACES.forEach(function (p, i) {
      const c = p.at, sz = p.middle === "conduit" ? 2.5 : p.middle === "well" ? 1.2 : 1.95;
      must(p.middle, c[0], c[1], p.turn(-1, 0), {}, sz, sz);
      p.goods.forEach(function (g, k) {
        const s = k % 2 ? 1 : -1, two = p.goods.length > 2, q = p.spot(two ? (k < 2 ? 2.6 : -2.6) : 0, s * (p.ht - 5));
        must("marketStall", q[0], q[1], p.turn(two ? (k < 2 ? 0.25 : -0.25) : 0, s), { goods: g, awning: AWNING[(i * 3 + k * 2 + 1) % 7], w: H.round(rand(2.4, 2.9)) }, 1.6, 1.1);
      });
      const at = function (type, u, v, turn, params, hw, hd) { const q = p.spot(u, v); return must(type, q[0], q[1], turn, params, hw, hd); };
      const lamp = at("lamppost", p.hr - 3.2, 0.6, p.turn(1, 0), { style: "double" }, 0.3, 0.3);
      if (lamp) lit.push({ x: lamp.x, z: lamp.z });
      const fire = at("brazier", -p.hr + 3, i ? -1 : 1, 0, {}, 0.6, 0.6);
      if (fire) lit.push({ x: fire.x, z: fire.z });
      if (i) at("noticeboard", p.hr + 2.6, p.ht * 0.5, p.turn(-1, 0), {}, 0.9, 0.3);
      if (i === 1) { at("hitchrail", -p.hr - 2.8, -5, p.turn(1, 0), {}, 1.8, 0.8); at("casks", p.hr + 2.6, -4, p.turn(-1, 0), {}, 1.3, 0.6); }
      if (i === 2) at("handcart", 0.5, 3.4, p.turn(0.3, 1), { load: "sacks" }, 0.7, 1.1);
      take(box(c[0], c[1], p.turn(1, 0), p.ht - 1, p.hr - 1)); // and otherwise open
    });
    { const q = beside(porch[0], porch[1], churchTurn, 3.4, 1.5); must("noticeboard", q[0], q[1], churchTurn, {}, 0.9, 0.3); }
    must("noticeboard", 4.6, 12.4, 0.3, {}, 0.9, 0.3);
    { const o = must("brazier", 6.4, -4.6, 0, {}, 0.6, 0.6); if (o) lit.push({ x: o.x, z: o.z }); }

    // ---- By the gates and the roads -------------------------------------------
    // (set down before the houses, which take whatever room they find)
    gates.forEach(function (g) { // where carts wait
      if (g.params.kind !== "gatehouse") return;
      [[-1, -1, "hitchrail", {}, 1.8, 0.8], [1, 1, rng() < 0.5 ? "casks" : "brokencart", {}, 1.4, 1.3]].forEach(function (s) {
        for (let k = 6; k < 18; k++) {
          const q = beside(g.x, g.z, g.turn, s[0] * (g.params.w / 2 + 1.6 + (k % 3) * 0.9), s[1] * k);
          if (put(s[2], q[0], q[1], g.turn + s[0] * Math.PI / 2, s[3], s[4], s[5], 0.3)) return;
        }
      });
    });
    walls.forEach(function (w, i) { // where the wall is being mended
      if (i % 13 === 4) put("scaffold", w.x - Math.sin(w.face) * 2, w.z - Math.cos(w.face) * 2, w.face + Math.PI, {}, 2.4, 0.9, 0.3, w.box);
    });
    const out = function (type, bearing, r, turn, params, hw, hd) { const q = P(bearing, r); return must(type, q[0], q[1], turn, params, hw, hd); };
    out("shrine", 171, 196, -1.6, {}, 1, 1);
    out("shrine", 268, 188, 1.6, {}, 1, 1);
    out("butts", 88, 135, -1.6, {}, 3, 1);
    // The first thing one sees of the town.
    { const q = nearLine(133), a = nearLine(129), l = Math.hypot(a[0] - q[0], a[1] - q[1]), nx = -(a[1] - q[1]) / l, nz = (a[0] - q[0]) / l, s = nx < 0 ? 1 : -1; must("gallows", q[0] + nx * s * 10, q[1] + nz * s * 10, Math.atan2(-nx * s, -nz * s) + 0.35, {}, 2.6, 3); }

    // ---- Houses along the lanes --------------------------------------------
    // Half its width, how far it reaches in front and behind.
    const SIZE = {
      crooked: function (p) { return [p.w / 2 + (p.prop ? 1.25 : 0.4 + p.lean * 2.2), // (room to lean)
        p.d / 2 + 0.5, p.d / 2 + 0.4]; },
      house: function (p) { return [p.w / 2 + 0.5, p.d / 2 + 0.4, p.d / 2 + 0.4]; },
      hovel: function (p) { return [p.w / 2 + 0.75, p.d / 2 + 0.4, p.d / 2 + 0.4]; },
      longhouse: function (p) { return [p.w / 2 + 0.5, p.d / 2 + 1.8, p.d / 2 + 0.4]; },
      inn: function () { return [5.9, 5.6, 3.6]; }, smithy: function () { return [4, 3.2, 3]; }, bakehouse: function () { return [6, 2.9, 2.9]; },
      row: function (p) { return [p.units * p.w / 2 + 0.4, p.d / 2 + 0.7, p.d / 2 + 0.4]; },
      warehouse: function (p) { return [p.w / 2 + 0.6, p.d / 2 + 2, p.d / 2 + 0.5]; }, stable: function (p) { return [p.w / 2 + 0.6, p.d / 2 + 2.3, p.d / 2 + 0.5]; },
      tannery: function () { return [4.3, 3.3, 2.7]; }, kiln: function () { return [3.9, 2.7, 2.1]; }, ruin: function () { return [3, 2.7, 2.7]; },
      granary: function () { return [2.7, 3.2, 2.4]; }, barn: function () { return [5.6, 3.6, 3.6]; }, dovecote: function () { return [2, 2, 2]; }, chapel: function () { return [4.2, 4.6, 6]; },
    };
    // The first place along a lane (side 1: to the right of its line).
    function along(lane, side, from, type, params, setback, until) {
      const line = lines[lane], s = SIZE[type](params), hd = (s[1] + s[2]) / 2;
      for (let i = from; i < Math.min(line.length - 1, until || Infinity); i++) {
        const a = line[Math.max(0, i - 2)], b = line[Math.min(line.length - 1, i + 2)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
        const nx = -(b[1] - a[1]) / l * side, nz = (b[0] - a[0]) / l * side; // away from the lane
        const turn = Math.atan2(-nx, -nz), out = paths[lane].width / 2 + setback;
        const mid = out + hd, at = out + s[1], x = line[i][0] + nx * at, z = line[i][1] + nz * at;
        const b1 = box(line[i][0] + nx * mid, line[i][1] + nz * mid, turn, s[0], hd);
        if (!room(b1, 0.35)) continue;
        take(b1);
        // the ground before the door stays free
        take(box(line[i][0] + nx * out / 2, line[i][1] + nz * out / 2, turn, s[0] * 0.8, out / 2));
        const o = H.object(type, x, z, turn, params);
        objects.push(o);
        return { o: o, end: i + Math.ceil(s[0]), nx: nx, nz: nz, hw: s[0], back: s[2], turn: turn, box: b1 };
      }
      return null;
    }
    const yards = [], ROOF3 = ["tiles", "tiles", "shingles"];
    const keep = function (type, a, b, side, from, params, setback) {
      const got = along(laneOf(a, b), side, from, type, Object.assign({}, Game.models[type].defaults, params), setback);
      if (got) yards.push(got); else missing.push(type);
      return got;
    };
    // (the ring round the square runs clockwise: its left is outside)
    const crooked = function (more) {
      return Object.assign({
        w: H.round(rand(3.9, 5.6)), d: H.round(rand(4.8, 6.6)), storeys: pick([2, 2, 2, 3]), lean: H.round(rand(0.07, 0.19)), prop: rng() < 0.16, jut: H.round(rand(0.25, 0.55)),
        roof: pick(["shingles", "shingles", "tiles", "thatch"]), wall: pick(["plaster", "plaster", "plasterOchre", "plasterMud", "plasterMud"]), shop: "none", lit: rng() < 0.75, smoke: rng() < 0.4,
      }, more);
    };
    keep("inn", "sw", "snw", -1, 1, {}, 0.6);
    keep("bakehouse", "sn", "sne", -1, 4, {}, 0.6);
    keep("smithy", "se", "m4", 1, 4, {}, 1.2);
    keep("inn", "p1", "rn", 1, 2, { wall: "plaster", roof: "shingles" }, 1); // one by the north gate, one by the south
    keep("inn", "p8", "rs", -1, 2, { wall: "plasterMud", roof: "thatch" }, 1);
    keep("inn", "p6s", "p6i", -1, 2, { wall: "plaster", roof: "tiles" }, 0.8);
    keep("smithy", "p5", "re", -1, 2, {}, 1.2);
    keep("smithy", "p10n", "p10o", -1, 2, {}, 1.2);
    keep("bakehouse", "p9", "p10n", -1, 5, {}, 0.8);
    keep("bakehouse", "p2n", "p2o", -1, 1, { wall: "plasterOchre" }, 0.8);
    keep("bakehouse", "p4", "p5", 1, 8, { roof: "thatch" }, 0.8);
    [["p5", "re", 1], ["p11", "rw", -1], ["p8", "rs", 1], ["p1", "rn", -1], ["p6n", "p6o", -1]].forEach(function (l) { keep("stable", l[0], l[1], l[2], 2, { w: H.round(rand(7.5, 9.6)) }, 0.6); });
    [["p5", "p6n", 1], ["p5", "p6n", -1], ["m4", "p5", 1], ["m4", "p5", -1], ["m6", "p8", 1], ["m1", "p1", -1]].forEach(function (l) {
      keep("warehouse", l[0], l[1], l[2], 3, { w: H.round(rand(5.6, 7)), d: H.round(rand(7, 9)), roof: pick(ROOF3) }, 0.7);
    });
    // Burnt out, and nobody has the money to clear them.
    [["wf", "rs", 1, 8], ["wd", "we", -1, 6], ["wl", "rn", -1, 14], ["p8", "p9", -1, 12], ["o5", "o6", 1, 14], ["o9", "o10", -1, 50]].forEach(function (l) { keep("ruin", l[0], l[1], l[2], l[3], {}, 0.8); });
    // The trades nobody wants next door, out west by the wall.
    keep("tannery", "wi", "rw", -1, 4, {}, 0.8);
    keep("tannery", "wi", "rw", 1, 4, {}, 0.8);
    keep("tannery", "rw", "wj", 1, 5, {}, 0.8);
    keep("kiln", "wg", "wh", -1, 5, {}, 0.9);
    keep("kiln", "wh", "q10", 1, 5, {}, 0.9);
    keep("kiln", "rw", "wj", -1, 12, {}, 0.9);
    ["shoe", "shears", "mortar"].forEach(function (shop, i) {
      const l = [["se", "sse"], ["ss", "ssw"], ["snw", "sn"]][i];
      keep("crooked", l[0], l[1], -1, i < 2 ? 1 : 5, crooked({ shop: shop, storeys: 2 + i % 2 }), 0.5);
    });
    keep("granary", "p7", "q7", 1, 4, {}, 1.4);
    keep("granary", "p13", "q13", -1, 4, {}, 1.4);
    keep("dovecote", "q2", "o2", 1, 20, {}, 2);
    keep("barn", "o3", "o4", -1, 8, {}, 2.5);
    keep("barn", "o7", "o8", -1, 8, {}, 2.5);
    keep("barn", "o1", "o2", -1, 12, {}, 2.5);
    keep("barn", "o9", "o10", 1, 20, {}, 2.5);
    keep("barn", "o5", "o6", -1, 30, {}, 2.5);
    keep("barn", "o2", "o3", 1, 14, {}, 2.5);
    const SHOPS = ["loaf", "shoe", "shears", "mortar", "key", "cask", "candle"];
    // What gets built where: [type, share] by district.
    const MIX = {
      market: [["crooked", 0.93], ["row", 0.07]],
      inner: [["crooked", 0.52], ["house", 0.14], ["row", 0.26], ["hovel", 0.08]],
      middle: [["crooked", 0.36], ["house", 0.17], ["row", 0.3], ["hovel", 0.13], ["longhouse", 0.04]],
      wall: [["hovel", 0.42], ["row", 0.3], ["crooked", 0.12], ["house", 0.1], ["ruin", 0.06]],
      outside: [["crooked", 0.08], ["house", 0.3], ["hovel", 0.42], ["longhouse", 0.18], ["ruin", 0.02]],
    };
    const PARAMS = {
      crooked: function (d) {
        if (d === "market") return crooked({ shop: rng() < 0.4 ? pick(SHOPS) : "none" });
        return crooked({ storeys: pick(d === "inner" ? [2, 2, 3] : [1, 2, 2]), shop: d !== "outside" && d !== "wall" && rng() < 0.14 ? pick(SHOPS) : "none", smoke: rng() < 0.22 });
      },
      house: function () { return { w: pick([5, 5.5, 6, 7]), d: pick([4.5, 5, 5.5]), wallH: 3, roofH: 2.4, roof: pick(["thatch", "shingles", "tiles"]), wall: pick(["plaster", "plasterOchre", "plasterMud"]), along: rng() < 0.5, mirror: rng() < 0.5, lit: rng() < 0.4 }; },
      hovel: function () { return { w: H.round(rand(3.8, 5.2)), d: H.round(rand(3.2, 4.2)), h: H.round(rand(1.65, 2.3)), lit: rng() < 0.45, wall: pick(["plaster", "plasterOchre", "plasterMud", "planksDark", "stone"]), roof: pick(["thatch", "thatch", "shingles"]), along: rng() < 0.5, mirror: rng() < 0.5 }; },
      longhouse: function () { return { w: H.round(rand(9, 12)), d: 4.8, wall: pick(["plasterMud", "plaster", "plasterOchre"]), roof: pick(["thatch", "thatch", "shingles"]), mirror: rng() < 0.5, lit: rng() < 0.7 }; },
      row: function (d) { return { units: pick(d === "wall" ? [2, 3, 3, 4] : [3, 4, 4, 5]), w: H.round(rand(3.3, 3.9)), d: H.round(d === "wall" ? rand(4, 4.4) : rand(4.4, 5.2)), roof: pick(["thatch", "thatch", "shingles", "tiles"]), wall: pick(["plaster", "plasterMud", "plasterOchre"]), lit: rng() < 0.85 }; },
      ruin: function () { return {}; },
    };
    const district = function (x, z) { const r = Math.hypot(x, z); return r < 40 ? "market" : r < 66 ? "inner" : r < 93 ? "middle" : within(x, z) ? "wall" : "outside"; };
    // No house like the ones by it: of two dozen drawn, the one least like
    // whatever stands within sight, the nearest counting most.
    const alike = function (a, b) { // 0..1
      const A = a.params, B = b.params, same = a.type === b.type;
      if (a.type === "ruin") return same ? 1 : 0.6;
      return (same ? 0.4 : 0) + (A.wall && A.wall === B.wall ? 0.2 : 0) + (A.roof && A.roof === B.roof ? 0.2 : 0) +
        (same && (A.storeys || A.units || 0) === (B.storeys || B.units || 0) && !A.along === !B.along ? 0.12 : 0) + (same && !A.mirror === !B.mirror ? 0.08 : 0);
    };
    const differ = function (x, z) {
      const near = yards.map(function (y) { return { type: y.o.type, params: y.o.params, d: Math.hypot(y.o.x - x, y.o.z - z) }; }).filter(function (y) { return y.d < 30; });
      return function (draw) {
        let best = null, least = Infinity;
        for (let k = 0; k < 24; k++) {
          const c = draw(k), sum = near.reduce(function (n, o) { const s = alike(c, o); return n + (s > 0.85 && o.d < 22 ? 9 : s * s * s * (1 - o.d / 30)); }, 0);
          if (sum < least) { least = sum; best = c; }
        }
        return best;
      };
    };
    LANES.forEach(function (l, lane) {
      if (l[2] === "way" && !ROUND(l)) return;
      (l[2] === "way" ? [-1] : [1, -1]).forEach(function (side) {
        for (let i = 2; ;) {
          const p = lines[lane][i];
          if (!p || Math.hypot(p[0], p[1]) > 205) break;
          const d = district(p[0], p[1]);
          if (rng() < { market: 0, inner: 0.05, middle: 0.07, wall: 0.12, outside: 0.42 }[d]) { i += d === "outside" ? 10 : 6; continue; } // a gap now and then
          const some = function () { let r = rng(); for (const m of MIX[d]) if ((r -= m[1]) < 0) return m[0]; return MIX[d][0][0]; };
          const kinds = [some(), some()], draw = function (k) { const type = kinds[k % 2]; return { type: type, params: PARAMS[type](d) }; };
          const unlike = differ(p[0], p[1]), first = unlike(draw), type = first.type;
          let got = along(lane, side, i, type, Object.assign({}, Game.models[type].defaults, first.params), rand(0.4, d === "outside" ? 2.2 : 0.9), i + 12);
          // No room for that: something narrower, or a hovel in the corner?
          if (!got && type === "row") got = along(lane, side, i, "row", Object.assign({}, Game.models.row.defaults, unlike(function () { return { type: "row", params: PARAMS.row("wall") }; }).params, { units: 2 }), 0.4, i + 12);
          if (!got && d !== "outside") got = along(lane, side, i, "crooked", Object.assign({}, Game.models.crooked.defaults, unlike(function () { return { type: "crooked", params: PARAMS.crooked(d) }; }).params, { w: H.round(rand(4, 4.6)), d: H.round(rand(4.2, 4.8)), storeys: d === "wall" ? 1 : 2 }), 0.4, i + 8);
          if (!got && d !== "outside") got = along(lane, side, i, "hovel", Object.assign({}, Game.models.hovel.defaults, unlike(function () { return { type: "hovel", params: PARAMS.hovel() }; }).params, { w: 3.8, d: 3.2 }), 0.4, i + 12);
          if (!got) { i += 5; continue; }
          yards.push(got);
          i = got.end + Math.round(d === "outside" ? rand(4, 12) : d === "market" || d === "inner" ? rand(0, 2) : rand(0, 4));
        }
      });
    });
    const paint = [
      { kind: "dirt", x: 0, z: 0, hw: 23, hd: 18.5, soft: 5, strength: 0.95 },
    ];
    PLACES.forEach(function (p) { paint.push({ kind: "dirt", x: p.at[0], z: p.at[1], hw: p.ht + 1.5, hd: p.hr + 1.5, rotY: H.round(p.turn(1, 0)), soft: 4, strength: 0.95 }); });

    // ---- Beyond the houses --------------------------------------------------
    out("chapel", 322, 222, 0.5, {}, 4.6, 6.2);
    [[318, 226], [325, 214], [320, 212]].forEach(function (g, i) { out("graves", g[0], g[1], 0.4 + i * 0.1, { count: 4 + i }, 3.4, 2.4); });
    out("windmill", 44, 212, 0.8, {}, 4, 6);
    out("windmill", 238, 214, 2.2, {}, 4, 6);
    out("skeps", 133, 196, -2.4, {}, 1.3, 0.7);



    [[3, 176, 0], [100, 170, 1], [270, 170, 2]].forEach(function (s) { out("signpost", s[0], s[1], s[2], {}, 0.6, 0.6); });
    const fields = FIELDS.map(function (f) {
      for (let r = f[1]; r < f[1] + 50; r += 6) {
        const q = P(f[0], r), o = put("field", q[0], q[1], rand(-0.35, 0.35), { crop: f[2], w: 24, d: 16, scarecrow: rng() < 0.5, stacks: 1 }, 12.6, 8.6, 1);
        if (o) return o;
      }
      missing.push("field " + f[0]);
      return null;
    });

    // ---- Up against the town wall ----------------------------------------------
    // People with nowhere else to go.
    walls.forEach(function (w) {
      const r = rng(), type = r < 0.24 ? "shelter" : r < 0.32 ? "dungheap" : null;
      if (type) put(type, w.x - Math.sin(w.face) * 2.2, w.z - Math.cos(w.face) * 2.2, w.face + Math.PI, {}, 1.25, 0.9, 0.3, w.box);
    });
    // ---- Yards ----------------------------------------------------------------
    yards.forEach(function (y) {
      // (u: to the building's own right, v: behind it)
      const at = function (u, v) { return [y.o.x + Math.cos(y.turn) * u + y.nx * v, y.o.z - Math.sin(y.turn) * u + y.nz * v]; };
      const far = Math.hypot(y.o.x, y.o.z), side = rng() < 0.5 ? 1 : -1;
      const v = y.back; let half = y.o.params.w ? y.o.params.w / 2 : y.hw - 0.1;
      const set = function (type, u, w, turn, params, hw, hd, but) { const p = at(u, w); return put(type, p[0], p[1], y.turn + turn, params, hw, hd, null, but); };
      // Against the wall at the side, not adrift in the yard; a hovel's
      // left end has its woodpile already.
      const wallSide = y.o.type === "hovel" ? (y.o.params.mirror ? -1 : 1) : side, inTown = within(y.o.x, y.o.z), t0 = y.o.type;
      if (t0 === "ruin" || t0 === "kiln") return;
      if (t0 === "tannery") { set("hiderack", 0, v + 1.6, Math.PI, {}, 1.9, 0.7); set("hiderack", side * (y.hw + 1.4), 0.6, side * 1.4, {}, 1.9, 0.7); return; }
      if (t0 === "row") half = y.o.params.units * y.o.params.w / 2;
      if (t0 === "inn" || t0 === "warehouse") set("casks", side * (half + 1), rand(-1, 1), Math.PI / 2, {}, 1.3, 0.6, y.box);
      else if (!y.o.params.prop && rng() < 0.42) {
        const w = rand(-0.8, 1.4), type = pick(["barrel", "firewood", "barrel", "crate", "sacks", "casks"]);
        if (type === "casks") set(type, wallSide * (half + 0.85), w, Math.PI / 2, {}, 1.3, 0.55, y.box);
        else if (type === "firewood") set(type, wallSide * (half + 0.72), w, Math.PI / 2, {}, 1, 0.4, y.box);
        else set(type, wallSide * (half + 0.78), w, rand(-0.3, 0.3), {}, 0.45, 0.45, y.box);
      }
      if (rng() < 0.08) set("brokencart", side * (y.hw + 1.5), rand(-1, 1), rand(-0.4, 0.4), {}, 1.4, 1.5);
      else if (rng() < 0.13) set("handcart", -beside * (y.hw + 0.7), rand(-1, 1), rand(-0.2, 0.2), { load: pick(["empty", "sacks", "hay", "greens"]) }, 0.7, 1.1);
      // Behind: a garden with a hurdle to keep the pigs out, or the washing.
      if (t0 === "stable" || t0 === "longhouse" || (t0 === "hovel" && rng() < 0.25)) set("dungheap", side * (y.hw + 1.5), rand(-1, 1.5), 0, {}, 1.4, 1.3);
      if (rng() < (far > 40 ? 0.55 : 0.25)) {
        const u = side * rand(0, 0.8);
        if (set("garden", u, v + 2.4, 0, { w: 4.5, d: 3 }, 2.4, 1.7) && rng() < 0.7) set("hurdle", u, v + 4.4, 0, { length: 4.8 }, 2.4, 0.2);
      } else if (rng() < 0.22) set("washing", 0, v + 2.2, rand(-0.1, 0.1), {}, 2.1, 0.5);
      if (far > 40 && rng() < 0.28) set("shed", -side * (y.hw + 1.7), rand(0, 1), 0, {}, 1.6, 1.3);
      else if (far > 90 && rng() < 0.2) set("sty", side * (y.hw + 2.2), rand(0, 2), 0, {}, 1.8, 2);
      else if (!inTown && rng() < 0.3) set("haystack", side * (y.hw + 2.5), rand(1, 4), 0, {}, 1.7, 1.7);
    });

    // ---- Lanterns along the lanes ------------------------------------------------
    // Only where it is dark: well away from each other, and from the lights
    // of the inn, the moot hall, the gates and the houses with a lantern at
    // the door. Hardly any outside the wall, and those on the roads.
    objects.forEach(function (o) {
      if (["inn", "moothall", "townGate", "smithy", "archhouse", "church", "keep"].indexOf(o.type) >= 0 || (o.type === "house" && o.params.lit)) lit.push({ x: o.x, z: o.z, small: o.type === "house" });
    });
    const dark = function (x, z, reach) { return !lit.some(function (l) { return Math.hypot(l.x - x, l.z - z) < (l.small ? 11 : reach); }); };
    ["road", "track"].forEach(function (kind) {
      LANES.forEach(function (l, lane) {
        if (l[2] !== kind) return;
        const line = lines[lane];
        for (let i = 3; i < line.length - 3; i++) {
          const r = Math.hypot(line[i][0], line[i][1]), inside = within(line[i][0], line[i][1]) && r < RING - 4;
          if (r > 175) break;
          if (!inside && kind !== "road") continue;
          const a = line[i - 2], b = line[i + 2], d = Math.hypot(b[0] - a[0], b[1] - a[1]);
          for (const sd of i % 2 ? [1, -1] : [-1, 1]) {
            const nx = -(b[1] - a[1]) / d * sd, nz = (b[0] - a[0]) / d * sd, out = l[3] / 2 + 0.45, x = line[i][0] + nx * out, z = line[i][1] + nz * out;
            if (!dark(x, z, inside ? 21 : 36)) continue;
            if (put("lamppost", x, z, Math.atan2(-nx, -nz), { style: kind === "road" ? "arm" : pick(["arm", "post"]) }, 0.2, 0.2, 0.15)) { lit.push({ x: x, z: z }); break; }
          }
        }
      });
    });

    // ---- Growing things -------------------------------------------------------------
    const grown = { weeds: [], broadleaf: [], alder: [], bush: [], deadTree: [], fern: [] };
    const scatter = function (kind, n, r0, r1, space, s0, s1) {
      for (let i = 0; i < n; i++) {
        const a = rng() * Math.PI * 2, r = Math.sqrt(rand(r0 * r0, r1 * r1)), x = Math.sin(a) * r, z = Math.cos(a) * r;
        if (room(box(x, z, 0, space, space), 0.4)) grown[kind].push([H.round(x), H.round(z), H.round(rand(s0, s1))]);
      }
    };
    scatter("broadleaf", 60, 34, 112, 1.6, 0.55, 0.9);
    scatter("broadleaf", 110, 118, 235, 1.8, 0.6, 1);
    scatter("bush", 230, 30, 240, 0.8, 0.6, 1);
    scatter("weeds", 1100, 26, 235, 0.4, 0.6, 1.1);
    scatter("deadTree", 18, 60, 240, 1.2, 0.8, 1);
    for (let i = 0; i < 9; i++) grown.alder.push([H.round(-250 + Math.sin(i * 0.7) * 21), H.round(168 + Math.cos(i * 0.7) * 21), H.round(rand(0.8, 1.1))]);

    // ---- The people --------------------------------------------------------------------
    // Two or three to a house, all of them grown men and women.
    const homes = objects.filter(function (o) { return HOMES.indexOf(o.type) >= 0; }), people = [];
    homes.slice().forEach(function (o) { if (o.type === "row") homes.push(o, o); }); // (more than one family)
    for (let i = homes.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)), t = homes[i]; homes[i] = homes[j]; homes[j] = t; }
    // Five in six live inside the wall.
    const inTown = homes.filter(function (o) { return within(o.x, o.z); }), outside = homes.filter(function (o) { return !within(o.x, o.z); });
    for (let i = 0; i < 136; i++) {
      const home = i % 6 === 5 ? outside[Math.floor(i / 6) % outside.length] : inTown[Math.floor(i / 1.4) % inTown.length], k = i * 7 % Game.peasants.length + 1, r = rng();
      people.push({
        id: "villager-" + (i + 1), x: home.x, z: home.z, rotY: home.rotY, home: home.id,
        kind: "peasant" + k + (r > 0.38 ? "" : Game.rigs["peasant" + k + "-bag"] ? "-bag" : "-basket"),
        size: H.round(rand(0.96, 1.04)),
      });
    }
    // The farmers, each in the house nearest to where a path is trodden to
    // their field across the grass.
    FARMERS.forEach(function (name, i) {
      const farm = fields[i];
      if (!farm) return;
      const c = Math.cos(farm.rotY), s = Math.sin(farm.rotY), from = [];
      lines.forEach(function (line, k) { if (paths[k].kind !== "way") line.forEach(function (p) { const d = Math.hypot(p[0] - farm.x, p[1] - farm.z); if (d < 90) from.push({ p: p, d: d }); }); });
      from.sort(function (a, b) { return a.d - b.d; });
      let way = null;
      for (let k = 0; k < from.length && !way; k += 2) {
        const p = from[k].p, dx = p[0] - farm.x, dz = p[1] - farm.z, lx = dx * c - dz * s, lz = dx * s + dz * c;
        const m = Math.min(13.6 / Math.max(1e-3, Math.abs(lx)), 9.6 / Math.max(1e-3, Math.abs(lz))); // just off the field's edge
        const to = [farm.x + (lx * c + lz * s) * m, farm.z + (-lx * s + lz * c) * m], n = Math.ceil(Math.hypot(to[0] - p[0], to[1] - p[1]));
        let clear = true;
        for (let j = 1; j < n && clear; j++) clear = room(box(p[0] + (to[0] - p[0]) * j / n, p[1] + (to[1] - p[1]) * j / n, 0, 0.9, 0.9), -1);
        if (clear) way = [p.map(H.round), [(p[0] + to[0]) / 2, (p[1] + to[1]) / 2 + 0.6].map(H.round), to.map(H.round)];
      }
      if (!way) { missing.push("a way to " + name + "'s field"); return; }
      paths.push({ kind: "track", width: 1.4, points: way });
      const near = homes.slice().sort(function (a, b) { return Math.hypot(a.x - way[0][0], a.z - way[0][1]) - Math.hypot(b.x - way[0][0], b.z - way[0][1]); })[0];
      people.push({ id: "farmer" + (i ? "-" + (i + 1) : ""), name: name, kind: "farmer", x: near.x, z: near.z, rotY: near.rotY, home: near.id, field: farm.id });
    });
    // Someone behind every stall, who lives not far off.
    const minded = new Set();
    objects.filter(function (o) { return o.type === "marketStall"; }).forEach(function (o, i) {
      const home = homes.filter(function (h) { return !minded.has(h); }).sort(function (a, b) { return Math.hypot(a.x - o.x, a.z - o.z) - Math.hypot(b.x - o.x, b.z - o.z); })[2];
      minded.add(home);
      people.push({ id: "seller-" + (i + 1), kind: "peasant" + ((i * 9 + 2) % Game.peasants.length + 1), x: home.x, z: home.z, rotY: home.rotY, home: home.id, stall: o.id, size: H.round(0.97 + (i % 4) * 0.02) });
    });
    // The watch: two at every gate, with spears, outside it on either side of the way through; the others, with
    // swords, on their rounds, two about the market and the rest in a ring between it and the wall.
    gates.forEach(function (g, i) {
      const big = g.params.kind === "gatehouse", u = g.params.w / 2 + (big ? 0.95 : 0.8), v = big ? 3.3 : 1.75;
      const pair = [[1, 2], [6, 3], [5, 4], [7, 8], [1, 6], [2, 8], [3, 5], [4, 7]][i % 8];
      [-1, 1].forEach(function (s, k) {
        const at = beside(g.x, g.z, g.turn, s * u, v);
        people.push({ id: "gate-" + (i + 1) + (k ? "b" : "a"), kind: "guard" + pair[k] + "-spear", x: H.round(at[0]), z: H.round(at[1]), rotY: H.round(g.turn - s * 0.12), post: true, size: H.round(0.97 + ((i * 3 + k * 2) % 6) * 0.012) });
      });
    });
    for (let i = 0; i < 12; i++) {
      const a = i / 10 * Math.PI * 2 + 0.3, r = i < 10 ? 68 : 12;
      people.push({ id: "watch-" + (i + 1), kind: "guard" + ((i * 3) % 8 + 1) + "-sword", x: H.round(Math.sin(a) * r), z: H.round(Math.cos(a) * r), rotY: 0, patrol: i < 10 ? 34 : 40, size: H.round(0.97 + (i % 5) * 0.014) });
    }
    if (missing.length) console.warn("test-village: no room for " + missing.join("; "));

    const stop = function (name, a, b, k) { const line = lines[laneOf(a, b)], p = line[k], q = line[k + 5]; return { name: name, x: H.round(p[0]), z: H.round(p[1]), yaw: H.round(Math.atan2(p[0] - q[0], p[1] - q[1])) }; };

    // ---- The land ------------------------------------------------------------------------
    const HIGH = 34, base = H.hills(0, 0, HIGH), pond = [-250, 168], py = H.hills(pond[0], pond[1], HIGH);
    const wood = function (x, z, radius, density, seed) {
      return { x: x, z: z, radius: radius, density: density, edge: 24, seed: seed, mix: H.forest };
    };
    const south0 = gateAt([0, RING]), mill = P(44, 212), mill2 = P(238, 214);
    return {
      version: 2, name: "Test village", spawn: { x: H.round(START[0]), z: H.round(START[1]), yaw: H.round(Math.atan2(START[0] - south0.x, START[1] - south0.z)) },
      objects: objects, paths: paths, paint: paint, people: people, wagons: [CART],
      plants: Object.keys(grown).filter(function (k) { return grown[k].length; }).map(function (k) { return { kind: k, at: grown[k] }; }),
      woods: [wood(-330, -270, 120, 3, 1), wood(300, -320, 120, 3, 2), wood(370, 270, 110, 2, 3), wood(-330, 340, 100, 4, 4), wood(150, 370, 90, 2, 5), wood(-150, -400, 90, 3, 6), wood(420, -90, 70, 2, 7), wood(-420, 90, 70, 3, 8)],
      waters: [{ x: pond[0], z: pond[1], radius: 17, y: H.round(py - 0.5) }],
      slowAreas: [{ x: pond[0], z: pond[1], radius: 17, factor: 0.5 }],
      ground: H.makeGround(1024, HIGH, [
        { x: 0, z: 0, radius: 215, y: base, most: 0.82 }, { x: 0, z: 0, radius: 100, y: base, most: 0.6 }, { x: 0, z: 0, radius: 26, y: base, most: 0.9 },
        { x: pond[0], z: pond[1], radius: 21, y: py }, { x: pond[0], z: pond[1], radius: 10, y: py - 2 },
      ], paths, function (x, z) { return Math.max(8 * (1 - Game.smoothstep(8, 60, Math.hypot(x - mill[0], z - mill[1]))), 6 * (1 - Game.smoothstep(8, 55, Math.hypot(x - mill2[0], z - mill2[1])))); }),
      test: {
        stops: [
          { name: "market square", x: 0, z: 16, yaw: 0 }, stop("a lane", "m7", "m8", 4), stop("under a house", "m7", "p9", 2), stop("by the wall", "wh", "q10", 6),
          { name: "outside, looking in", x: 10, z: 190, yaw: 0 }, { name: "the windmill's rise", x: mill[0] - 8, z: mill[1] + 10, yaw: 2.4 },
        ],
      },
    };
  };
})();
