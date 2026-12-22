// ------------------------------------------------------------------
// The buildings of a proper village: crooked jettied houses and shops,
// an inn, a longhouse, a smithy, a bakehouse, a granary, a windmill, a
// dovecote, a moot hall on posts for the market square, and sheds.
// (The plain house and hovel are in house.js and hovel.js.)
//
// Windows here are candlelit only after dark (texture "windowNight").
// def.door(p) says where a building's front door is, [x, z] in its own
// space, for the villagers who live there (js/villagers.js).
// ------------------------------------------------------------------
(function () {
  "use strict";
  const kit = Game.kit, V = kit.V, rand = Game.rand;
  const WALLS = ["plaster", "plasterOchre", "plasterMud"], ROOFS = ["thatch", "shingles", "tiles"];
  const wallField = { key: "wall", label: "Walls", type: "select", options: WALLS };
  const roofField = { key: "roof", label: "Roof", type: "select", options: ROOFS };
  const litField = { key: "lit", label: "Lived in", type: "checkbox" };
  const size = function (key, label, min, max) { return { key: key, label: label, type: "number", min: min, max: max, step: 0.1 }; };

  // ---- Timber framing ----------------------------------------------
  // One framed wall, seen from outside, its foot at height y on z = 0:
  // rails, studs between the openings, a brace in each end bay.
  //   holes: [{ kind: "door" | "window" | "shop", x, w, h, up }]
  //   (up: metres above the floor)
  function framed(b, len, y, h, holes, glass) {
    const clear = function (x0, x1) {
      return holes.every(function (o) { return x1 < o.x - o.w / 2 - 0.16 || x0 > o.x + o.w / 2 + 0.16; });
    };
    kit.weather(b, len, y, h, clear, y < 0.6);
    b.at(0, y + h - 0.2, 0, { z: rand(-0.012, 0.012) }, function () { b.box("beam", len + 0.06, 0.2, 0.17, 0, 0, 0); });
    if (!holes.some(function (o) { return o.kind === "door"; })) b.box("beam", len + 0.04, 0.16, 0.15, 0, y, 0);
    const n = Math.max(2, Math.round(len / 1.15)), bay = (len - 0.2) / n;
    for (let i = 1; i < n; i++) {
      // No two studs alike, or quite upright.
      const x = -len / 2 + 0.1 + (i + rand(-0.12, 0.12)) * bay, k = rand(-0.07, 0.07);
      if (clear(Math.min(x, x + k) - 0.08, Math.max(x, x + k) + 0.08)) b.beam("beam", V(x, y, 0), V(x + k, y + h - 0.1, 0), rand(0.11, 0.17));
    }
    [-1, 1].forEach(function (s) {
      const x0 = s * (len / 2 - 0.12), x1 = s * (len / 2 - Math.min(1, bay));
      if (clear(Math.min(x0, x1), Math.max(x0, x1))) {
        b.beam("beam", V(x0, y + h * rand(0.08, 0.34), 0), V(x1, y + h - 0.12, 0), rand(0.1, 0.14));
      }
    });
    holes.forEach(function (o) {
      const at = y + (o.up || 0);
      if (o.kind === "door") { kit.door(b, o.x, at, o.w, o.h); return; }
      if (o.kind === "shop") { shopfront(b, o, at); return; }
      kit.window(b, o.dark ? "windowDark" : glass, o.x, at, o.w, o.h);
      if (o.shutters) [-1, 1].forEach(function (s) {
        b.at(o.x + s * (o.w / 2 + 0.1), at - 0.04, 0.1, { y: -s * rand(0.1, 0.6), z: Game.rng() < 0.3 ? s * rand(-0.22, -0.08) : 0 }, function () { // (some hang by one hinge)
          b.box("planksDark", 0.34, o.h + 0.06, 0.04, s * 0.18, 0, 0, { open: "front" });
          b.panel("shutter", 0.34, o.h + 0.06, s * 0.18, 0, 0.021);
        });
      });
    });
  }

  // A shop's hatch: a wide dark opening, its lower shutter let down for
  // a counter with the trade's goods, the upper one propped up over it.
  const GOODS = {
    loaf: function (b) { for (let i = 0; i < 4; i++) b.rock("crust", 0.17, 0.1, 0.12, -0.45 + i * 0.3, 0.09, rand(-0.05, 0.05), 0.12, true); },
    shoe: function (b) { for (let i = 0; i < 3; i++) b.box("leather", 0.12, 0.1, 0.27, -0.35 + i * 0.35, 0, 0, { taper: 0.7 }); },
    mortar: function (b) { for (let i = 0; i < 4; i++) b.lathe(i % 2 ? "clay" : "stone", [[0.06, 0], [0.1, 0.1], [0.05, 0.2]], 6, { x: -0.45 + i * 0.3, z: rand(-0.06, 0.06), cap: "dark" }); },
    key: function (b) { for (let i = 0; i < 4; i++) b.at(-0.45 + i * 0.3, 0, 0, rand(-0.5, 0.5), function () { b.box("iron", 0.16, 0.08, 0.2, 0, 0, 0); b.box("iron", 0.04, 0.04, 0.2, 0, 0.02, 0.16); }); },
    cask: function (b) { for (let i = 0; i < 3; i++) b.lathe("barrel", [[0.1, 0], [0.14, 0.13], [0.1, 0.27]], 7, { x: -0.38 + i * 0.36, cap: "planksDark" }); },
    candle: function (b) { for (let i = 0; i < 9; i++) b.box("plaster", 0.05, rand(0.12, 0.26), 0.05, -0.5 + i * 0.12, 0, (i % 3 - 1) * 0.09); },
    shears: function (b) { ["clothMadder", "clothWoad", "cloth"].forEach(function (t, i) { b.box(t, 0.3, 0.12, 0.34, -0.4 + i * 0.38, 0, 0); }); },
  };
  function shopfront(b, o, y) {
    b.box("beam", o.w + 0.2, o.h + 0.2, 0.15, o.x, y - 0.1, 0.02);
    b.panel("dark", o.w, o.h, o.x, y, 0.1);
    b.box("planks", o.w, 0.06, 0.5, o.x, y - 0.06, 0.34, { grain: "x" });
    [-1, 1].forEach(function (s) { b.beam("beam", V(o.x + s * (o.w / 2 - 0.1), y - 0.5, 0.06), V(o.x + s * (o.w / 2 - 0.1), y - 0.06, 0.5), 0.06); });
    b.at(o.x, y + o.h, 0.1, { x: 1.15 }, function () { b.box("planksDark", o.w, 0.62, 0.05, 0, 0, 0, { grain: "x" }); });
    if (GOODS[o.goods]) b.at(o.x, y, 0.36, 0, function () { GOODS[o.goods](b); });
  }

  // A trade's sign on a bracket out over the street, wall at z = 0.
  kit.sign = function (b, name, x, y) {
    b.box("beam", 0.08, 0.08, 1, x, y, 0.45);
    b.beam("beam", V(x, y - 0.42, 0.05), V(x, y + 0.02, 0.5), 0.06);
    b.at(x, y - 0.62, 0.6, { y: Math.PI / 2, x: rand(-0.06, 0.06) }, function () {
      [-0.2, 0.2].forEach(function (z) { b.box("iron", 0.03, 0.1, 0.03, z, 0.55, 0); });
      b.box("beam", 0.66, 0.58, 0.05, 0, -0.01, 0);
      b.panel("sign_" + name, 0.62, 0.55, 0, 0.005, 0.03);
      b.at(0, 0, 0, Math.PI, function () { b.panel("sign_" + name, 0.62, 0.55, 0, 0.005, 0.03); });
    });
  };

  // One storey: daub walls and a frame on all four sides.
  function storey(b, o) {
    const w = o.w, d = o.d, y = o.y, h = o.h;
    b.box(o.wall, w, h, d, 0, y, 0, { v0: o.ground ? y - 0.05 : y - 1.1, open: "top bottom" });
    [-1, 1].forEach(function (sx) {
      [-1, 1].forEach(function (sz) { b.box("beam", 0.22, h, 0.22, sx * (w / 2 - 0.05), y, sz * (d / 2 - 0.05)); });
    });
    [[0, 0, d / 2, w, o.front], [Math.PI / 2, w / 2, 0, d, o.right], [Math.PI, 0, -d / 2, w, o.back], [-Math.PI / 2, -w / 2, 0, d, o.left]].forEach(function (s) {
      b.at(s[1], 0, s[2], s[0], function () { framed(b, s[3], y, h, s[4] || [], o.glass); });
    });
  }

  // Gable end boards: rafters up the slope, a collar and a king post.
  function gableFrame(b, w, h, y, z) {
    [-1, 1].forEach(function (s) { b.beam("beam", V(s * (w / 2 - 0.04), y, z), V(0, y + h - 0.05, z), 0.14); });
    b.box("beam", 0.14, h * 0.5, 0.12, 0, y + h * 0.45, z);
    b.box("beam", w * 0.52, 0.13, 0.13, 0, y + h * 0.42, z);
  }
  const roofLook = function (roof) {
    return { tex: roof, thick: roof === "thatch" ? 0.34 : 0.12, edge: roof === "thatch" ? "thatch" : "beam" };
  };
  function chimney(b, x, z, y0, y1, tilt) {
    kit.lean(b, y0, 0, 0, tilt || 0, 0, function () {
      b.box("stone", 0.7, y1 - y0, 0.7, x, y0, z, { open: "bottom", taper: 0.88 });
      b.box("stone", 0.82, 0.16, 0.82, x, y1, z);
      b.box("dark", 0.4, 0.05, 0.4, x, y1 + 0.13, z);
    });
    return x + (tilt || 0) * (y1 - y0);
  }
  function footing(b, w, d, foot) { b.box("stone", w + 0.22, foot + 1.3, d + 0.22, 0, -1.3, 0, { open: "bottom" }); }
  function trodden(site, w, d, doorX) {
    site.mark("shade", 0, 0, w / 2 + 0.1, d / 2 + 0.1, { soft: 1.4, strength: 0.72 });
    site.mark("mud", doorX, d / 2 + 0.9, 0.9, 0.7, { soft: 0.8, strength: 0.85, round: true });
    site.mark("dirt", doorX, d / 2 + 1.3, 1.6, 1.5, { soft: 1.4, strength: 0.9, round: true });
  }

  // (for the other buildings: js/models/quarter.js)
  Object.assign(kit, { storey: storey, framed: framed, gableFrame: gableFrame, roofLook: roofLook, chimney: chimney, footing: footing, trodden: trodden });

  // ---- The crooked house -------------------------------------------
  // Gable to the street, each floor jutting out over the one below, and
  // the whole of it settled askew: every floor leans its own way, and
  // where it has gone too far a timber is set to prop it up. As a shop
  // it has a hatch on the street and a sign.
  const LOW = 2.35, UP = 2.1;
  Game.defineModel("crooked", {
    label: "Crooked house", category: "Buildings",
    labRadius: 15, labTargetY: 3,
    defaults: { w: 4.6, d: 5.4, storeys: 2, lean: 0.1, prop: true, jut: 0.4, roof: "shingles", wall: "plaster", shop: "none", lit: true, smoke: true },
    fields: [
      { key: "storeys", label: "Storeys", type: "number", min: 1, max: 3, step: 1 },
      { key: "lean", label: "Crookedness", type: "number", min: 0, max: 0.2, step: 0.01 },
      { key: "prop", label: "Propped up", type: "checkbox" },
      size("jut", "Overhang", 0, 0.7), wallField, roofField,
      { key: "shop", label: "Shop", type: "select", options: ["none", "loaf", "shoe", "shears", "mortar", "key", "cask", "candle"] },
      litField, { key: "smoke", label: "Smoke", type: "checkbox" }, size("w", "Width", 3.6, 7), size("d", "Depth", 3.6, 8),
    ],
    door: function (p) { return [p.w * (p.shop === "none" ? -0.18 : -0.27), p.d / 2]; },
    build: function (b, site, p) {
      const foot = 0.4, side = Game.rng() < 0.5 ? -1 : 1, n = Math.round(p.storeys), shop = p.shop !== "none";
      const glass = p.lit ? "windowNight" : "windowDark", doorX = p.w * (shop ? -0.27 : -0.18);
      const twist = Game.rng() < 0.5 ? -0.5 : 1; // the upper floors lean on, or back again
      b.grime = { from: 0, to: 2.6, dark: 0.5 };
      b.shade = rand(0.76, 1); // some sootier than others
      footing(b, p.w, p.d, foot);
      b.box("stone", 1.3, foot + 0.5, 0.7, doorX, -0.62, p.d / 2 + 0.35); // the step
      let y = foot, w = p.w, d = p.d, ox = 0, oz = 0, kx = 0;
      for (let i = 0; i < n; i++) {
        const h = i ? UP : LOW, kz = rand(-0.4, 0.4) * p.lean;
        kx = side * p.lean * (i === 0 ? 0.6 : i === 1 ? twist : -twist * 0.7);
        if (i) { // the floor above, carried on joists
          const w0 = w, d0 = d;
          w += p.jut * 0.5; d += p.jut; oz += p.jut / 2;
          const from = oz, fromX = ox;
          b.box("planksDark", w + 0.02, 0.16, d + 0.02, fromX, y - 0.1, from);
          for (let x = -w / 2 + 0.25; x < w / 2; x += 0.55) b.box("beam", 0.13, 0.15, p.jut + 0.12, fromX + x, y - 0.24, from + d / 2 - p.jut / 2 + 0.05);
          if (p.jut > 0.25) [-1, 1].forEach(function (s) {
            b.beam("beam", V(fromX + s * (w0 / 2 - 0.1), y - 0.8, from - p.jut / 2 + d0 / 2), V(fromX + s * (w0 / 2 - 0.02), y - 0.12, from + d / 2 - 0.1), 0.13);
          });
        }
        const wide = w > 4.2;
        const front = i === 0
          ? [{ kind: "door", x: doorX, w: 0.92, h: 1.85 }].concat(shop
            ? [{ kind: "shop", x: w * 0.2, w: Math.min(1.7, w * 0.36), h: 0.85, up: 0.9, goods: p.shop }]
            : [{ kind: "window", x: w * 0.26, w: 0.6, h: 0.72, up: 0.95, shutters: Game.rng() < 0.6 }])
          : wide ? [{ kind: "window", x: -w * 0.24, w: 0.58, h: 0.72, up: 0.75, shutters: Game.rng() < 0.4 }, { kind: "window", x: w * 0.24, w: 0.58, h: 0.72, up: 0.75, shutters: Game.rng() < 0.4 }]
            : [{ kind: "window", x: 0, w: 0.9, h: 0.72, up: 0.75, shutters: true }];
        const o = {
          w: w, d: d, y: y, h: h, wall: p.wall, glass: glass, ground: i === 0, front: front,
          left: [{ kind: "window", x: rand(-0.2, 0.2) * d, w: 0.5, h: 0.62, up: 0.85, dark: Game.rng() < 0.5 }],
          right: i || Game.rng() < 0.5 ? [{ kind: "window", x: rand(-0.2, 0.2) * d, w: 0.5, h: 0.62, up: 0.85 }] : [],
          back: i ? [{ kind: "window", x: 0, w: 0.5, h: 0.62, up: 0.85 }] : [],
        };
        kit.lean(b, y, ox, oz, kx, kz, function () { storey(b, o); });
        ox += kx * h; oz += kz * h; y += h;
      }
      // The roof slumps on over the way the top floor leans.
      const roofH = w * (p.roof === "thatch" ? 0.66 : 0.72), look = roofLook(p.roof);
      kit.lean(b, y, ox, oz, kx * 1.3, 0, function () {
        [1, -1].forEach(function (s) {
          kit.gable(b, p.wall, w, roofH, y, s * d / 2, s, { v: 0.6 - y });
          gableFrame(b, w, roofH, y, s * d / 2);
        });
        b.at(0, 0, d / 2, 0, function () { kit.window(b, glass, 0, y + roofH * 0.12, 0.42, roofH * 0.22); });
        kit.roof(b, { tex: look.tex, w: w, d: d, y: y, h: roofH, over: 0.42, thick: look.thick, edge: look.edge, sag: rand(0.28, 0.55) });
      });
      const cx = -side * w * 0.24, cz = -d * 0.2, cTop = y + roofH * 0.62 + 1;
      const smokeX = chimney(b, ox + cx, oz + cz, y - 0.3, cTop, rand(0.05, 0.13) * -side);
      if (p.lit && p.smoke) site.emit("smoke", smokeX, cTop + 0.2, oz + cz);

      if (shop) b.at(0, 0, p.d / 2, 0, function () { kit.sign(b, p.shop, p.w * 0.47, foot + 2.02); });
      // Propped up on the side it leans to.
      if (p.prop && p.lean > 0.065) {
        const z = rand(-0.3, 0.1) * p.d, k = side * p.lean * 0.6, up = foot + LOW * 0.82;
        const foot0 = site.ground(side * (p.w / 2 + 1.05), z);
        b.beam("beam", V(side * (p.w / 2 + 1.05), foot0 - 0.15, z), V(side * p.w / 2 + k * (up - foot) + side * 0.03, up, z), 0.17);
        b.box("beam", 0.5, 0.12, 0.3, side * (p.w / 2 + 1.05), foot0 - 0.05, z);
        site.blockCircle(side * (p.w / 2 + 0.8), z, 0.3);
      }
      site.blockBox(0, 0, p.w / 2 + 0.15, p.d / 2 + 0.15);
      trodden(site, p.w, p.d, doorX);
    },
  });

  // ---- The inn ---------------------------------------------------------
  // Two broad floors along the street with a gabled wing thrown forward,
  // the ale-jug hung out, benches at a trestle table by the door.
  Game.defineModel("inn", {
    label: "Inn", category: "Buildings",
    labRadius: 20, labTargetY: 3.2,
    defaults: { roof: "tiles", wall: "plasterOchre" },
    fields: [wallField, roofField],
    door: function () { return [1.1, 3]; },
    visits: [[3.6, 5.3]],
    build: function (b, site, p) {
      const w = 11, d = 6, foot = 0.4, glass = "windowNight", look = roofLook(p.roof);
      const y1 = foot + 2.6, y2 = y1 + 2.3, roofH = 2.9, win = function (x, up) { return { kind: "window", x: x, w: 0.66, h: 0.8, up: up || 0.85, shutters: true }; };
      b.grime = { from: 0, to: 2.4, dark: 0.55 };
      footing(b, w, d, foot);
      b.shade = 0.88;
      kit.lean(b, foot, 0, 0, -0.03, 0.012, function () {
        storey(b, { w: w, d: d, y: foot, h: 2.6, wall: "stone", ground: true, glass: glass, front: [{ kind: "door", x: 1.1, w: 1.15, h: 2.05 }, win(2.9), win(4.4)], back: [win(-3), win(2)], left: [win(0)], right: [win(0)] });
        storey(b, { w: w, d: d + 0.3, y: y1, h: 2.3, wall: p.wall, glass: glass, front: [win(0.9, 0.8), win(2.7, 0.8), win(4.4, 0.8)], back: [win(-3.4, 0.8), win(0, 0.8), win(3.4, 0.8)], left: [win(-1, 0.8)], right: [win(1, 0.8)] });
        kit.roofAcross(b, { tex: look.tex, w: w, d: d + 0.3, y: y2, h: roofH, over: 0.45, thick: look.thick, edge: look.edge, sag: 0.42 }, p.wall, { v: 0.6 - y2 });
      });
      // The wing: its ridge runs back into the main roof.
      b.at(-3.1, 0, 1.6, 0, function () {
        const ww = 3.8, dd = 6.2;
        footing(b, ww, dd, foot);
        storey(b, { w: ww, d: dd, y: foot, h: 2.6, wall: "stone", ground: true, glass: glass, front: [win(0)], right: [{ kind: "window", x: -2.2, w: 0.5, h: 0.7, up: 0.9 }] });
        b.box("planksDark", ww + 0.42, 0.16, dd + 0.42, 0, y1 - 0.12, 0);
        storey(b, { w: ww + 0.4, d: dd + 0.4, y: y1, h: 2.3, wall: p.wall, glass: glass, front: [win(-0.85, 0.75), win(0.85, 0.75)] });
        const rh = 2.6, zf = dd / 2 + 0.2;
        kit.gable(b, p.wall, ww + 0.4, rh, y2, zf, 1, { v: 0.6 - y2 });
        gableFrame(b, ww + 0.4, rh, y2, zf);
        // (it starts at the main ridge, not behind it, or it would come out through the back slope)
        b.at(0, 0, zf - 2.15, 0, function () { kit.roof(b, { tex: look.tex, w: ww + 0.4, d: 4.3, y: y2, h: rh, over: 0.4, thick: look.thick, edge: look.edge }); });
      });
      b.box("stone", 1.8, foot + 0.6, 0.9, 1.1, -0.72, d / 2 + 0.45);
      b.at(0, 0, d / 2, 0, function () {
        kit.lantern(b, site, 2, foot + 1.95, d / 2, true);
        kit.sign(b, "inn", 0.2, y1 + 0.35);
      });
      [[4.2, -1.2], [-4.4, -1.6]].forEach(function (c, i) {
        chimney(b, c[0], c[1], y2 - 0.2, y2 + roofH + 0.7, i ? 0.03 : -0.02);
        site.emit("smoke", c[0], y2 + roofH + 0.95, c[1]);
      });
      // Trestle table and benches in front, a barrel by the door.
      const g = site.ground(3.8, d / 2 + 1.7);
      b.at(3.8, g, d / 2 + 1.7, 0.04, function () {
        b.box("planks", 2.2, 0.08, 0.75, 0, 0.72, 0, { grain: "x" });
        [-0.8, 0.8].forEach(function (x) { b.box("beam", 0.1, 0.9, 0.6, x, -0.18, 0); });
        [-0.75, 0.75].forEach(function (z) {
          b.box("planksDark", 2, 0.07, 0.28, 0, 0.42, z, { grain: "x" });
          [-0.75, 0.75].forEach(function (x) { b.box("beam", 0.09, 0.6, 0.22, x, -0.18, z); });
        });
        b.lathe("planksDark", [[0.07, 0.8], [0.06, 0.98]], 6, { x: -0.4, cap: "dark" });
        b.lathe("clay", [[0.08, 0.8], [0.12, 0.92], [0.06, 1.06]], 6, { x: 0.5, cap: "dark" });
      });
      site.blockBox(3.8, d / 2 + 1.7, 1.1, 0.8);
      site.blockBox(0, 0, w / 2 + 0.15, d / 2 + 0.2);
      site.blockBox(-3.1, 1.6, 2.05, 3.25);
      trodden(site, w, d, 1.1);
      site.mark("mud", 3.6, d / 2 + 2, 2.2, 1.6, { soft: 1.2, strength: 0.75, round: true });
    },
  });

  // ---- The longhouse ---------------------------------------------------
  // People at one end, beasts at the other, one low thatch over both.
  Game.defineModel("longhouse", {
    label: "Longhouse", category: "Buildings",
    labRadius: 17, labTargetY: 2,
    defaults: { w: 11, d: 4.8, wall: "plasterMud", roof: "thatch", mirror: false, lit: true },
    fields: [wallField, roofField, { key: "mirror", label: "Mirrored", type: "checkbox" }, litField, size("w", "Length", 8, 16), size("d", "Depth", 4, 6.5)],
    door: function (p) { return [(p.mirror ? 1 : -1) * p.w * 0.14, p.d / 2]; },
    build: function (b, site, p) {
      const w = p.w, d = p.d, foot = 0.32, h = 1.95, top = foot + h, glass = p.lit ? "windowNight" : "windowDark", m = p.mirror ? -1 : 1, doorX = -m * w * 0.14, look = roofLook(p.roof), thatch = p.roof === "thatch";
      footing(b, w, d, foot);
      b.shade = rand(0.8, 1);
      kit.lean(b, foot, 0, 0, rand(-0.05, 0.05), rand(-0.04, 0.04), function () {
        storey(b, {
          w: w, d: d, y: foot, h: h, wall: p.wall, ground: true, glass: glass,
          front: [{ kind: "door", x: doorX, w: 0.9, h: 1.65 }, { kind: "window", x: -m * w * 0.33, w: 0.5, h: 0.5, up: 0.8, shutters: true }],
          left: [{ kind: "window", x: 0, w: 0.45, h: 0.5, up: 0.8 }],
        });
        // The byre's doors, one hung open on the dark.
        b.at(m * w * 0.3, 0, d / 2, 0, function () {
          b.box("beam", 2, 1.86, 0.18, 0, foot, 0.02);
          b.panel("dark", 1.7, 1.7, 0, foot, 0.115);
          b.panel("barnDoor", 0.85, 1.7, -0.42, foot, 0.125);
          b.at(0.86, foot, 0.13, { y: 0.9 }, function () { b.box("planksDark", 0.85, 1.68, 0.06, -0.42, 0, 0); });
        });
        const roofH = d * 0.62;
        kit.roofAcross(b, { tex: look.tex, w: w, d: d, y: top, h: roofH, over: thatch ? 0.62 : 0.45, thick: thatch ? 0.4 : look.thick, sag: rand(0.35, 0.65), edge: look.edge }, p.wall, { v: 0.6 - top });
        if (p.lit) site.emit("smoke", -m * w * 0.28, top + roofH + 0.1, 0);
      });
      // Muck from the byre, forked out against the wall.
      const g = site.ground(m * w * 0.45, d / 2 + 1);
      b.tinted(0.6, function () { b.rock("hay", 0.95, 0.5, 0.75, m * w * 0.45, g + 0.08, d / 2 + 1, 0.16); });
      site.blockCircle(m * w * 0.45, d / 2 + 1, 0.75);
      site.blockBox(0, 0, w / 2 + 0.15, d / 2 + 0.15);
      trodden(site, w, d, doorX);
      site.mark("mud", m * w * 0.36, d / 2 + 1.1, 1.9, 1, { soft: 1, strength: 0.95, round: true });
    },
  });

  // ---- The smithy ------------------------------------------------------
  // Two stone walls and a roof on posts, open to the street: the forge
  // under its hood, its coals never quite out, and the anvil.
  Game.defineModel("smithy", {
    label: "Smithy", category: "Buildings",
    labRadius: 13, labTargetY: 1.8,
    visits: [[1.2, 3.6]],
    build: function (b, site) {
      const w = 6.4, d = 4.8, h = 2.7;
      b.grime = { from: 0, to: 2.6, dark: 0.5 };
      b.box("stone", w, h + 1.1, 0.45, 0, -1.1, -d / 2 + 0.22, { open: "bottom" });
      b.box("stone", 0.45, h + 1.1, d - 0.4, -w / 2 + 0.22, -1.1, 0.1, { open: "bottom" });
      [[w / 2 - 0.15, d / 2 - 0.15], [0.2, d / 2 - 0.15], [-w / 2 + 0.2, d / 2 - 0.15], [w / 2 - 0.15, -0.2]].forEach(function (q) {
        b.box("beam", 0.24, h + 0.5, 0.24, q[0], -0.5, q[1]);
        b.box("stone", 0.45, 0.6, 0.45, q[0], -0.42, q[1], { taper: 0.85 });
      });
      b.box("beam", w + 0.1, 0.24, 0.2, 0, h - 0.12, d / 2 - 0.15);
      b.box("beam", 0.2, 0.22, d, w / 2 - 0.15, h - 0.12, 0);
      [[w / 2 - 0.15, -1], [0.2, 1], [0.2, -1], [-w / 2 + 0.2, 1]].forEach(function (q) {
        b.beam("beam", V(q[0], h - 0.75, d / 2 - 0.15), V(q[0] + q[1] * 0.65, h - 0.05, d / 2 - 0.15), 0.13);
      });
      kit.roofAcross(b, { tex: "shingles", w: w, d: d, y: h, h: 2, over: 0.45, thick: 0.12, sag: 0.28, edge: "beam" }, "planksDark");
      // The forge, its hood and stack.
      const fx = -1.5, fz = -1.35;
      b.box("stone", 1.8, 1.35, 1.35, fx, -0.5, fz);
      b.box("coals", 1.05, 0.08, 0.75, fx, 0.83, fz + 0.12);
      b.box("stone", 1.5, 1.15, 1, fx, 1.75, fz - 0.15, { taper: 0.45, open: "bottom" });
      [-0.75, 0.75].forEach(function (x) { b.box("stone", 0.25, 0.95, 0.4, fx + x, 0.82, fz - 0.45); });
      b.box("stone", 0.7, 3.4, 0.62, fx, 2.6, fz - 0.15, { open: "bottom" });
      b.box("dark", 0.4, 0.05, 0.36, fx, 5.99, fz - 0.15);
      site.emit("smoke", fx, 6.05, fz - 0.15);
      site.light(fx + 0.2, 1.3, fz + 0.7, { color: [1, 0.4, 0.12], radius: 6.5, strength: 1.2, fire: true });
      // Anvil on its stump, the quenching trough, bars against the wall.
      b.lathe("bark", [[0.3, -0.3], [0.27, 0.5]], 7, { x: 0.7, z: -0.1, cap: "endgrain" });
      b.box("iron", 0.18, 0.16, 0.28, 0.7, 0.5, -0.1, { taper: 0.8 });
      b.box("iron", 0.62, 0.14, 0.2, 0.72, 0.65, -0.1);
      b.box("iron", 0.26, 0.08, 0.12, 1.12, 0.69, -0.1, { taper: 0.5 });
      b.box("planksDark", 0.6, 0.75, 1.3, 2.2, -0.2, -1.2);
      b.box("water", 0.48, 0.02, 1.15, 2.2, 0.55, -1.2);
      for (let i = 0; i < 4; i++) b.beam("iron", V(0.2 + i * 0.22, 0, -1.55), V(0.1 + i * 0.24, 1.7 + (i % 2) * 0.3, -1.93), 0.05);
      b.at(-w / 2 - 0.12, 0.66, 0.9, { y: Math.PI / 2, x: -0.12 }, function () { kit.wheel(b, 0.66); });
      b.at(0, 0, d / 2 - 0.1, 0, function () { kit.sign(b, "horseshoe", w / 2 - 0.15, h + 0.05); });
      site.blockBox(0, -d / 2 + 0.22, w / 2, 0.3);
      site.blockBox(-w / 2 + 0.15, 0.1, 0.4, d / 2);
      site.blockBox(fx, fz, 0.95, 0.75);
      site.blockCircle(0.8, -0.1, 0.4);
      site.blockBox(2.2, -1.2, 0.35, 0.7);
      [[w / 2 - 0.15, d / 2 - 0.15], [0.2, d / 2 - 0.15], [-w / 2 + 0.2, d / 2 - 0.15], [w / 2 - 0.15, -0.2]].forEach(function (q) { site.blockCircle(q[0], q[1], 0.25); });
      site.mark("dirt", 0, 0.2, w / 2, d / 2 + 0.4, { soft: 1.2, strength: 1 });
      site.mark("shade", 0, -0.2, w / 2, d / 2, { soft: 0.8, strength: 0.85 });
    },
  });

  // ---- The bakehouse ---------------------------------------------------
  // A squat house with its bread oven bulging out of the end wall.
  Game.defineModel("bakehouse", {
    label: "Bakehouse", category: "Buildings",
    labRadius: 13, labTargetY: 1.8,
    defaults: { wall: "plaster", roof: "tiles" },
    fields: [wallField, roofField],
    door: function () { return [-1.3, 2.4]; },
    build: function (b, site, p) {
      const w = 5.6, d = 4.8, foot = 0.38, h = 2.4, top = foot + h, look = roofLook(p.roof);
      footing(b, w, d, foot);
      b.shade = 0.9;
      kit.lean(b, foot, 0, 0, -0.035, 0.02, function () {
      storey(b, {
        w: w, d: d, y: foot, h: h, wall: p.wall, ground: true, glass: "windowNight",
        front: [{ kind: "door", x: -1.3, w: 0.95, h: 1.85 }, { kind: "shop", x: 1.2, w: 1.8, h: 0.85, up: 0.85, goods: "loaf" }],
        left: [{ kind: "window", x: 0, w: 0.55, h: 0.65, up: 0.9 }], back: [{ kind: "window", x: 0, w: 0.55, h: 0.65, up: 0.9 }],
      });
      kit.roofAcross(b, { tex: look.tex, w: w, d: d, y: top, h: 2.3, over: 0.45, thick: look.thick, edge: look.edge, sag: 0.42 }, p.wall, { v: 0.6 - top });
      });
      // The oven: a clay dome on a stone bed under a little lean-to.
      const ox = w / 2 + 0.85;
      b.box("stone", 1.9, 1.8, 2.3, ox, -0.95, -0.4);
      b.at(ox, 0.8, -0.4, 0, function () { b.lathe("plasterMud", [[0.95, 0], [0.88, 0.5], [0.55, 0.95], [0.12, 1.12]], 8, { twist: Math.PI / 8 }); });
      b.box("stone", 0.55, 4.8, 0.6, w / 2 + 0.2, 0.8, -1.1, { taper: 0.85 });
      b.box("dark", 0.3, 0.05, 0.3, w / 2 + 0.2, 5.6, -1.1);
      site.emit("smoke", w / 2 + 0.2, 5.65, -1.1);
      b.at(ox, 0, 0.76, 0, function () {
        b.box("stone", 0.8, 0.62, 0.12, 0, 0.8, 0);
        b.panel("coals", 0.44, 0.34, 0, 0.9, 0.065);
      });
      site.light(ox, 1.2, 1.3, { color: [1, 0.42, 0.14], radius: 4.5, strength: 0.8, fire: true });
      b.box("logs", 0.5, 0.7, 1.2, ox + 1.25, -0.05, -0.4, { open: "bottom" });
      b.at(0, 0, d / 2, 0, function () { kit.sign(b, "loaf", 0.05, foot + 2.15); });
      b.box("stone", 1.4, foot + 0.6, 0.7, -1.3, -0.72, d / 2 + 0.35);
      site.blockBox(0, 0, w / 2 + 0.15, d / 2 + 0.15);
      site.blockBox(ox + 0.2, -0.4, 1.35, 1.25);
      trodden(site, w, d, -1.3);
    },
  });

  // ---- The granary -----------------------------------------------------
  // Boarded, and up on staddle stones the rats can't climb.
  Game.defineModel("granary", {
    label: "Granary", category: "Buildings",
    labRadius: 11, labTargetY: 2,
    build: function (b, site) {
      const w = 4.2, d = 3.6, floor = 0.85, h = 2.1, top = floor + h;
      [-1, 0, 1].forEach(function (i) {
        [-1, 1].forEach(function (s) {
          const x = i * (w / 2 - 0.3), z = s * (d / 2 - 0.3), g = site.ground(x, z);
          b.lathe("stone", [[0.26, g - 0.4], [0.17, floor - 0.32], [0.36, floor - 0.26], [0.3, floor - 0.1]], 7, { x: x, z: z });
          site.mark("shade", x, z, 0.3, 0.3, { soft: 0.4, strength: 0.6, round: true });
        });
      });
      b.box("beam", w + 0.1, 0.22, d + 0.1, 0, floor - 0.1, 0);
      kit.lean(b, floor, 0, 0, rand(-0.06, 0.06), rand(-0.03, 0.03), function () {
        b.box("planks", w, h, d, 0, floor + 0.1, 0, { grain: "y", open: "top bottom" });
        [-1, 1].forEach(function (sx) {
          [-1, 1].forEach(function (sz) { b.box("beam", 0.2, h, 0.2, sx * (w / 2 - 0.04), floor + 0.1, sz * (d / 2 - 0.04)); });
        });
        [1, -1].forEach(function (s) { kit.gable(b, "planksDark", w, 2.3, top + 0.1, s * d / 2, s); });
        kit.roof(b, { tex: "thatch", w: w, d: d, y: top + 0.1, h: 2.3, over: 0.55, thick: 0.36, sag: 0.25, edge: "thatch" });
        b.at(0, 0, d / 2, 0, function () { kit.door(b, 0, floor + 0.12, 0.95, 1.6); });
      });
      // A ladder up to the door.
      const g = site.ground(0, d / 2 + 1);
      [-0.28, 0.28].forEach(function (x) { b.beam("beam", V(x, g - 0.05, d / 2 + 0.95), V(x, floor + 0.35, d / 2 + 0.12), 0.08); });
      [0.25, 0.5, 0.75].forEach(function (t) { b.box("beam", 0.56, 0.06, 0.08, 0, g + (floor + 0.3 - g) * t - 0.03, d / 2 + 0.95 - 0.83 * t); });
      site.blockBox(0, 0, w / 2 + 0.1, d / 2 + 0.1);
      site.blockBox(0, d / 2 + 0.6, 0.35, 0.5);
      site.mark("shade", 0, 0, w / 2, d / 2, { soft: 0.9, strength: 0.8 });
      site.mark("dirt", 0, d / 2 + 1.4, 1.3, 1, { soft: 1.2, strength: 0.8, round: true });
    },
  });

  // ---- The windmill ----------------------------------------------------
  // A post mill: the whole boarded house turned about one great post to
  // face the wind. Becalmed, its sails furled.
  Game.defineModel("windmill", {
    label: "Windmill", category: "Landmarks",
    labRadius: 24, labTargetY: 5,
    build: function (b, site) {
      b.grime = { from: 0, to: 3, dark: 0.6 };
      // The trestle: crossed sills on stone piers, struts up to the post.
      b.box("beam", 0.75, 4, 0.75, 0, 0.4, 0, { taper: 0.85 });
      [0, 1].forEach(function (i) {
        b.at(0, 0, 0, Math.PI / 4 + i * Math.PI / 2, function () {
          b.box("beam", 6, 0.36, 0.36, 0, 0.62 + i * 0.3, 0);
          [-1, 1].forEach(function (s) {
            const c = Math.cos(Math.PI / 4 + i * Math.PI / 2), n = Math.sin(Math.PI / 4 + i * Math.PI / 2), g = site.ground(s * 2.7 * c, -s * 2.7 * n);
            b.box("stone", 0.9, 0.7 + i * 0.3 - g + 0.3, 0.9, s * 2.7, g - 0.35, 0, { taper: 0.85 });
            b.beam("beam", V(s * 2.6, 0.9 + i * 0.3, 0), V(s * 0.3, 3.3, 0), 0.3);
          });
        });
      });
      const w = 3.5, d = 4.4, y = 3.3, h = 4.1, top = y + h;
      b.box("beam", w + 0.1, 0.3, d + 0.1, 0, y - 0.28, 0);
      b.box("planks", w, h, d, 0, y, 0, { grain: "y", open: "top" });
      [-1, 1].forEach(function (sx) {
        [-1, 1].forEach(function (sz) { b.box("beam", 0.24, h, 0.24, sx * (w / 2 - 0.05), y, sz * (d / 2 - 0.05)); });
        b.box("beam", 0.14, 0.2, d, sx * w / 2, y + h * 0.5, 0);
      });
      [1, -1].forEach(function (s) { kit.gable(b, "planksDark", w, 2.1, top, s * d / 2, s); b.box("beam", w + 0.06, 0.22, 0.16, 0, top - 0.12, s * d / 2); });
      kit.roof(b, { tex: "shingles", w: w, d: d, y: top, h: 2.1, over: 0.3, thick: 0.12, sag: 0.1, edge: "beam" });
      b.at(w / 2, 0, 0.4, Math.PI / 2, function () { kit.window(b, "windowDark", 0, y + 2.4, 0.5, 0.55); });
      // The back: a door, and the long stair the miller climbs.
      b.at(0, 0, -d / 2, Math.PI, function () {
        kit.door(b, 0, y, 0.95, 1.8);
        [-0.5, 0.5].forEach(function (x) { b.beam("beam", V(x, 0.05, 3.5), V(x, y, 0.1), 0.14); });
        for (let i = 1; i < 10; i++) b.box("planksDark", 1, 0.05, 0.28, 0, y * i / 10 - 0.02, 3.5 - 3.4 * i / 10, { grain: "x" });
        b.beam("beam", V(0, y - 0.3, 0.1), V(0, 0.9, 6), 0.22); // the tail pole, to turn her by
      });
      // The sails, on a windshaft tipped up a little.
      b.at(0, top + 0.1, d / 2 + 0.1, { x: -0.1 }, function () {
        b.box("beam", 0.42, 0.42, 1.2, 0, -0.21, 0.3);
        b.box("iron", 0.55, 0.55, 0.2, 0, -0.27, 0.85);
        const turn = rand(0.25, 1.1);
        for (let i = 0; i < 4; i++) {
          b.at(0, 0, 0.78 + (i % 2) * 0.16, { z: turn + i * Math.PI / 2 }, function () {
            b.box("beam", 0.17, 5.9, 0.14, 0, 0, 0, { taper: 0.7 });
            // The lattice, one side of the stock, with its cloth rolled.
            [0.28, 0.62, 0.95].forEach(function (x) { b.box("beam", 0.05, 4.4, 0.05, x, 1.4, 0); });
            for (let k = 0; k < 7; k++) b.box("beam", 1.02, 0.05, 0.05, 0.5, 1.4 + k * 0.72, 0);
            b.box("canvas", 0.2, 4.3, 0.16, 0.16, 1.45, 0.08);
          });
        }
      });
      site.blockCircle(0, 0, 0.6);
      [0, 1, 2, 3].forEach(function (i) {
        const a = Math.PI / 4 + i * Math.PI / 2;
        site.blockCircle(Math.cos(a) * 2.7, -Math.sin(a) * 2.7, 0.6);
        site.blockCircle(Math.cos(a) * 1.6, -Math.sin(a) * 1.6, 0.4);
      });
      site.blockBox(0, -d / 2 - 2.3, 0.65, 1.4);
      site.mark("shade", 0, 0, 2.6, 2.6, { soft: 1.4, strength: 0.7, round: true });
      site.mark("dirt", 0, 0, 3.6, 3.6, { soft: 2, strength: 0.7, round: true });
    },
  });

  // ---- The dovecote ----------------------------------------------------
  Game.defineModel("dovecote", {
    label: "Dovecote", category: "Buildings",
    labRadius: 11, labTargetY: 2.8,
    build: function (b, site) {
      const N = 8, r = 1.75, h = 3.9;
      b.lathe("stone", [[r + 0.12, -1], [r + 0.08, 0.35], [r, 0.4], [r * 0.95, h]], N, { twist: Math.PI / N, cap: false });
      b.lathe("shingles", [[r + 0.4, h - 0.12], [0.5, h + 1.7]], N, { twist: Math.PI / N, cap: "dark", bottom: true });
      [0, 1, 2, 3].forEach(function (i) { b.at(0, 0, 0, i * Math.PI / 2 + Math.PI / 4, function () { b.box("beam", 0.1, 0.6, 0.1, 0, h + 1.6, 0.42); }); });
      b.lathe("shingles", [[0.72, h + 2.15], [0.03, h + 2.8]], N, { twist: Math.PI / N, cap: false, bottom: true });
      // Rows of holes the birds go in by, each with its ledge.
      const face = r * 0.97 * Math.cos(Math.PI / N);
      for (let i = 0; i < N; i++) {
        b.at(0, 0, 0, i / N * Math.PI * 2, function () {
          [2.35, 3.05].forEach(function (y) {
            [-0.28, 0.28].forEach(function (x) { b.panel("dark", 0.17, 0.2, x, y, face + 0.02); });
            b.box("beam", 1.05, 0.06, 0.16, 0, y - 0.07, face + 0.04);
          });
        });
      }
      b.at(0, 0, face + 0.05, 0, function () { kit.door(b, 0, 0.05, 0.75, 1.4); });
      site.blockCircle(0, 0, r + 0.15);
      site.mark("shade", 0, 0, r + 0.2, r + 0.2, { soft: 1, strength: 0.7, round: true });
      site.mark("dirt", 0, r + 0.9, 1, 0.9, { soft: 1, strength: 0.8, round: true });
    },
  });

  // ---- The moot hall ---------------------------------------------------
  // Stands in the market square on oak posts: trade underneath out of
  // the rain, the village's business in the room above, a bell on top.
  Game.defineModel("moothall", {
    label: "Moot hall", category: "Landmarks",
    labRadius: 20, labTargetY: 3.4,
    defaults: { wall: "plaster", roof: "shingles" },
    fields: [wallField, roofField],
    visits: [[0, 0.6], [3, -0.4]],
    build: function (b, site, p) {
      const w = 9.6, d = 6, h = 2.75, look = roofLook(p.roof), top = h + 2.5;
      const xs = [-1, -1 / 3, 1 / 3, 1].map(function (k) { return k * (w / 2 - 0.25); }), zs = [-d / 2 + 0.25, d / 2 - 0.25];
      const win = function (x) { return { kind: "window", x: x, w: 0.7, h: 0.95, up: 0.8 }; };
      xs.forEach(function (x, i) {
        zs.forEach(function (z) {
          const g = site.ground(x, z);
          b.box("ashlar", 0.62, 0.95, 0.62, x, g - 0.6, z, { taper: 0.88 });
          b.box("beam", 0.32, h - g - 0.3, 0.32, x, g + 0.32, z);
          [-1, 1].forEach(function (s) {
            if (xs[i + s] !== undefined) b.beam("beam", V(x, h - 0.85, z), V(x + s * 0.75, h - 0.08, z), 0.17);
          });
          b.beam("beam", V(x, h - 0.85, z), V(x, h - 0.08, z - Math.sign(z) * 0.75), 0.17);
          site.blockCircle(x, z, 0.36);
          site.mark("shade", x, z, 0.35, 0.35, { soft: 0.5, strength: 0.65, round: true });
        });
        b.box("beam", 0.24, 0.24, d + 0.5, x, h - 0.22, 0);
      });
      zs.forEach(function (z) { b.box("beam", w + 0.3, 0.26, 0.26, 0, h - 0.2, z); });
      b.box("planksDark", w + 0.5, 0.14, d + 0.6, 0, h, 0);
      b.shade = 0.9;
      kit.lean(b, h, 0, 0, 0.028, -0.012, function () {
      storey(b, { w: w + 0.4, d: d + 0.5, y: h + 0.12, h: 2.38, wall: p.wall, glass: "windowNight", front: [win(-3.2), win(-1.1), win(1.1), win(3.2)], back: [win(-3.2), win(-1.1), win(1.1), win(3.2)], left: [win(0)], right: [win(1.5)] });
      kit.roofAcross(b, { tex: look.tex, w: w + 0.4, d: d + 0.5, y: top, h: 3, over: 0.45, thick: look.thick, edge: look.edge, sag: 0.42 }, p.wall, { v: 0.6 - top });
      });
      // The bell turret, astride the ridge.
      const ty = top + 2.5;
      kit.lean(b, top, 0.1, 0, 0.075, 0.03, function () { // (it has a list of its own)
      b.box("planksDark", 1.2, 0.9, 1.2, 0, ty - 0.5, 0, { grain: "y" });
      [-1, 1].forEach(function (sx) { [-1, 1].forEach(function (sz) { b.box("beam", 0.13, 0.85, 0.13, sx * 0.5, ty + 0.4, sz * 0.5); }); });
      b.lathe("iron", [[0.26, 0], [0.16, 0.34], [0.04, 0.42]], 6, { y: ty + 0.68, bottom: true });
      b.lathe("shingles", [[1.05, 0], [0.04, 1.3]], 4, { y: ty + 1.2, twist: Math.PI / 4, cap: false, bottom: true });
      });
      // Outside stair up the east end to a door.
      const rise = h + 0.12, run = 4.1, sx = w / 2 + 0.85, z0 = d / 2 - 0.2;
      for (let i = 0; i < 11; i++) b.box("planks", 1.05, 0.07, 0.42, sx, rise * (i + 1) / 11 - 0.07, z0 - run * i / 11, { grain: "x" });
      [-0.52, 0.52].forEach(function (x) { b.beam("beam", V(sx + x, -0.05, z0 + 0.35), V(sx + x, rise - 0.1, z0 - run * 10.4 / 11), 0.15); });
      b.box("planks", 1.05, 0.09, 1.15, sx, rise - 0.07, z0 - run - 0.45, { grain: "x" });
      [z0 - run + 0.05, z0 - run - 0.95].forEach(function (z) { b.box("beam", 0.16, rise + 0.95, 0.16, sx + 0.46, -0.05, z); });
      b.box("beam", 0.09, 0.09, 1.1, sx + 0.46, rise + 0.82, z0 - run - 0.45);
      b.beam("beam", V(sx + 0.46, 0.9, z0 + 0.2), V(sx + 0.46, rise + 0.86, z0 - run + 0.05), 0.09);
      b.at(w / 2 + 0.2, 0, z0 - run - 0.45, Math.PI / 2, function () { kit.door(b, 0, rise, 0.85, 1.75); });
      // Lanterns under the beams, for the market's early mornings.
      b.at(0, 0, d / 2 + 0.1, 0, function () { [-1.6, 1.6].forEach(function (x) { kit.lantern(b, site, x, h - 0.62, d / 2 + 0.1, true); }); });
      site.blockBox(sx, z0 - run / 2 - 0.3, 0.62, run / 2 + 0.75);
      site.mark("shade", 0, 0, w / 2, d / 2, { soft: 0.9, strength: 0.6 });
      site.mark("dirt", 0, 0, w / 2 + 0.5, d / 2 + 0.5, { soft: 1.4, strength: 1 });
    },
  });

  // ---- Small outbuildings ------------------------------------------------
  // A boarded lean-to: tools, a goat, or the privy.
  Game.defineModel("shed", {
    label: "Shed", category: "Buildings",
    labRadius: 7, labTargetY: 1.1,
    defaults: { w: 2.6, d: 1.9 },
    fields: [size("w", "Width", 1.2, 4), size("d", "Depth", 1.2, 3)],
    build: function (b, site, p) {
      const w = p.w, d = p.d, lo = 1.75, hi = 2.35, o = 0.22, t = 0.09;
      kit.lean(b, 0, 0, 0, rand(-0.13, 0.13), rand(-0.06, 0.06), function () {
        b.box("planksDark", w, hi + 0.5, 0.08, 0, -0.5, d / 2, { grain: "y" });
        b.box("planksDark", w, lo + 0.5, 0.08, 0, -0.5, -d / 2, { grain: "y" });
        [-1, 1].forEach(function (s) {
          const x = s * w / 2, a = V(x, -0.5, -d / 2), c = V(x, -0.5, d / 2), e = V(x, hi, d / 2), f = V(x, lo, -d / 2);
          if (s > 0) b.quad("planksDark", c, a, f, e); else b.quad("planksDark", a, c, e, f);
          [-d / 2, d / 2].forEach(function (z) { b.box("beam", 0.14, (z > 0 ? hi : lo) + 0.5, 0.14, x, -0.5, z); });
        });
        // One slope of shingles, thick at the edges.
        const k = (hi - lo) / d, y = function (z) { return lo + (z + d / 2) * k; }, z0 = -d / 2 - o, z1 = d / 2 + o, X = w / 2 + o;
        const P = function (x, z, up) { return V(x, y(z) + (up || 0), z); };
        b.quad("shingles", P(X, z0, t), P(-X, z0, t), P(-X, z1, t), P(X, z1, t));
        b.tinted(0.55, function () { b.quad("planksDark", P(-X, z0), P(X, z0), P(X, z1), P(-X, z1)); });
        b.quad("beam", P(-X, z1), P(X, z1), P(X, z1, t), P(-X, z1, t));
        b.quad("beam", P(X, z0), P(-X, z0), P(-X, z0, t), P(X, z0, t));
        b.quad("beam", P(X, z1), P(X, z0), P(X, z0, t), P(X, z1, t));
        b.quad("beam", P(-X, z0), P(-X, z1), P(-X, z1, t), P(-X, z0, t));
        b.at(0, 0, d / 2 + 0.03, 0, function () { kit.door(b, -w * 0.15, 0.05, 0.75, 1.75); });
      });
      site.blockBox(0, 0, w / 2 + 0.1, d / 2 + 0.1);
      site.mark("shade", 0, 0, w / 2 + 0.05, d / 2 + 0.05, { soft: 0.8, strength: 0.65 });
      site.mark("mud", -w * 0.15, d / 2 + 0.6, 0.6, 0.5, { soft: 0.6, strength: 0.7, round: true });
    },
  });

  // A pig's sty: a low thatched hutch in a pen of hurdles.
  Game.defineModel("sty", {
    label: "Pigsty", category: "Buildings",
    labRadius: 7, labTargetY: 0.7,
    build: function (b, site) {
      const g = function (x, z) { return site.ground(x, z); };
      b.at(0, 0, -1, 0, function () {
        b.box("stone", 2.2, 1.35, 1.5, 0, -0.5, 0, { open: "top bottom" });
        [1, -1].forEach(function (s) { kit.gable(b, "planksDark", 2.2, 0.75, 0.85, s * 0.75, s); });
        kit.roof(b, { tex: "thatch", w: 2.2, d: 1.5, y: 0.85, h: 0.75, over: 0.28, thick: 0.24, edge: "thatch" });
        b.panel("dark", 0.75, 0.75, 0, 0, 0.765);
      });
      // Hurdles round the front.
      [[V(-1.5, 0, -0.25), V(-1.5, 0, 1.6)], [V(-1.5, 0, 1.6), V(1.5, 0, 1.6)], [V(1.5, 0, 1.6), V(1.5, 0, -0.25)]].forEach(function (e) {
        const a = e[0], c = e[1], ya = g(a.x, a.z) - 0.1, yc = g(c.x, c.z) - 0.1, l = a.distanceTo(c) / 1.5;
        b.quad("wattle", V(a.x, ya, a.z), V(c.x, yc, c.z), V(c.x, yc + 0.9, c.z), V(a.x, ya + 0.9, a.z), { uv: [[0, 0], [l, 0], [l, 1], [0, 1]] });
        b.box("bark", 0.1, 1.3, 0.1, a.x, ya - 0.2, a.z);
        b.box("bark", 0.1, 1.3, 0.1, c.x, yc - 0.2, c.z);
      });
      b.box("planksDark", 1, 0.26, 0.4, 0.5, g(0.5, 1.1) - 0.02, 1.15);
      b.box("mud", 0.84, 0.02, 0.26, 0.5, g(0.5, 1.1) + 0.24, 1.15);
      site.blockBox(0, 0, 1.6, 1.8);
      site.mark("mud", 0, 0.6, 1.4, 1, { soft: 0.6, strength: 1 });
      site.mark("shade", 0, -1, 1.2, 0.8, { soft: 0.7, strength: 0.7 });
    },
  });
})();
