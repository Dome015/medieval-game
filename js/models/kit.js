// ------------------------------------------------------------------
// Building parts shared by the houses, barn, chapel, well and stall.
// Fronts face +z, ridges run front to back.
// ------------------------------------------------------------------
(function () {
  "use strict";

  const V = function (x, y, z) { return new THREE.Vector3(x, y, z); };
  const kit = (Game.kit = { V: V });

  // Pitched roof as one solid piece: top, underside, eaves and gable
  // edges share their corners. The underside meets the wall tops at
  // height y. o: { tex, w, d, y, h, over, thick, sag, under }
  //   sag: how far the ridge dips in the middle — old roofs do.
  // The eaves and the ridge's ends have settled too, unevenly.
  // Returns surface(x): roof height above a point, for chimneys.
  kit.roof = function (b, o) {
    const over = o.over == null ? 0.45 : o.over, t = o.thick || 0.14, sag = o.sag || 0;
    const slope = o.h / (o.w / 2), ex = o.w / 2 + over, hd = o.d / 2 + over * 0.8;
    const ridge = o.y + o.h, eave = o.y - over * slope;
    const under = o.under || "planksDark";
    const n = sag ? 3 : 1, slack = sag ? Math.min(0.16, t * 0.6) : 0, drops = [];
    for (let i = 0; i <= n; i++) drops.push({ ridge: i && i < n ? Game.rand(-0.1, 0.12) * Math.min(1, sag * 4) : Game.rand(0, slack), 1: Game.rand(0, slack), "-1": Game.rand(0, slack) });
    const dip = function (z, i) { return sag * (1 - (z / hd) * (z / hd)) + drops[i].ridge; };
    for (let i = 0; i < n; i++) {
      const z0 = -hd + (i / n) * hd * 2, z1 = -hd + ((i + 1) / n) * hd * 2;
      [1, -1].forEach(function (s) {
        const e0 = V(s * ex, eave - drops[i][s], z0), e1 = V(s * ex, eave - drops[i + 1][s], z1);
        const r0 = V(0, ridge - dip(z0, i), z0), r1 = V(0, ridge - dip(z1, i + 1), z1);
        const up = function (p) { return V(p.x, p.y + t, p.z); };
        const E0 = up(e0), E1 = up(e1), R0 = up(r0), R1 = up(r1);
        if (s > 0) {
          b.quad(o.tex, E1, E0, R0, R1, { u: -z1 });
          b.tinted(0.55, function () { b.quad(under, e0, e1, r1, r0, { u: z0 }); });
          b.tinted(0.7, function () { b.quad(o.tex, e1, e0, E0, E1, { u: -z1 }); });
        } else {
          b.quad(o.tex, E0, E1, R1, R0, { u: z0 });
          b.tinted(0.55, function () { b.quad(under, e1, e0, r0, r1, { u: -z1 }); });
          b.tinted(0.7, function () { b.quad(o.tex, e0, e1, E1, E0, { u: z0 }); });
        }
        if (i === n - 1) {
          b.tinted(0.7, function () {
            if (s > 0) b.quad(o.edge || o.tex, r1, e1, E1, R1);
            else b.quad(o.edge || o.tex, e1, r1, R1, E1);
          });
        }
        if (i === 0) {
          b.tinted(0.7, function () {
            if (s > 0) b.quad(o.edge || o.tex, e0, r0, R0, E0);
            else b.quad(o.edge || o.tex, r0, e0, E0, R0);
          });
        }
      });
    }
    return function (x) { return ridge + t - Math.abs(x) * slope; };
  };

  // Triangular wall under a pitched roof. face = +1 front, -1 back.
  kit.gable = function (b, tex, w, h, y, z, face, o) {
    const l = V(-w / 2, y, z), r = V(w / 2, y, z), top = V(0, y + h, z);
    if (face > 0) b.tri(tex, l, r, top, o);
    else b.tri(tex, r, l, top, o);
  };

  // Everything drawn in fn leans: at height y above y0 it is shifted by
  // kx, kz metres for each metre up, and by ox, oz all over. Floors stay
  // level and posts stay joined, as in a house that has settled crooked.
  kit.lean = function (b, y0, ox, oz, kx, kz, fn) {
    const saved = b.matrix;
    b.matrix = saved.clone().multiply(new THREE.Matrix4().set(
      1, kx, 0, ox - kx * y0, 0, 1, 0, 0, 0, kz, 1, oz - kz * y0, 0, 0, 0, 1));
    fn();
    b.matrix = saved;
  };

  // The roof turned across: ridge along x, with both gable walls.
  kit.roofAcross = function (b, o, wall, gable) {
    b.at(0, 0, 0, Math.PI / 2, function () {
      kit.roof(b, Object.assign({}, o, { w: o.d, d: o.w }));
      if (wall) [1, -1].forEach(function (s) { kit.gable(b, wall, o.d, o.h, o.y, s * o.w / 2, s, gable); });
    });
  };

  // The same, whichever way it goes: `along` turns the ridge along the
  // front (x) instead of the gable to it.
  kit.roofEither = function (b, o, wall, gable, along) {
    if (along) { kit.roofAcross(b, o, wall, gable); return; }
    [1, -1].forEach(function (s) { kit.gable(b, wall, o.w, o.h, o.y, s * o.d / 2, s, gable); });
    kit.roof(b, o);
  };

  // Framed picture on a wall, facing +z with the wall at z = 0. Never
  // quite square; under a few of them the wall is stained.
  kit.window = function (b, tex, x, y, w, h) {
    b.at(x, y, 0, { z: Game.rand(-0.05, 0.05) }, function () {
      b.box("beam", w + 0.2, h + 0.22, 0.14, 0, -0.1, 0.02);
      b.box("beam", w + 0.34, 0.08, 0.2, Game.rand(-0.04, 0.04), -0.14, 0.04);
      b.panel(tex, w, h, 0, 0, 0.11);
    });
    if (Game.rng() < 0.25) b.panel("dirtRun", w, 0.4, x, y - 0.46, 0.035);
  };

  // What years do to a daubed wall, laid over it: places where the daub
  // has dropped off the wattle, a stain under a beam, filth
  // along the foot. The wall faces +z at z = 0, `len` long, from y up to
  // y + h; clear(x0, x1) says whether there is no door or window there.
  kit.weather = function (b, len, y, h, clear, ground) {
    const rand = Game.rand;
    const n = Game.rng() < 0.62 ? 1 + (len > 5 && Game.rng() < 0.5 ? 1 : 0) : 0;
    for (let i = 0; i < n; i++) {
      const s = rand(0.55, 1.15), x = rand(-1, 1) * (len / 2 - s * 0.6), at = y + rand(0.12, Math.max(0.15, h - s - 0.15));
      if (clear(x - s / 2, x + s / 2)) b.panel("bareDaub", s, Math.min(s * rand(0.8, 1.3), y + h - at - 0.1), x, at, 0.03);
    }
    if (Game.rng() < 0.35) { // (a hint: the plaster's own streaks do the rest)
      const s = rand(0.4, 0.8), x = rand(-1, 1) * (len / 2 - s / 2), l = rand(0.3, 0.6);
      if (clear(x - s / 2, x + s / 2)) b.panel("dirtRun", s, l, x, y + h - 0.12 - l, 0.036);
    }
    if (ground) for (let x = -len / 2; x < len / 2 - 0.3; x += 2) {
      const s = Math.min(2, len / 2 - x);
      if (clear(x + 0.1, x + s - 0.1)) b.panel("filth", s, rand(0.6, 1.1), x + s / 2, y, 0.042);
    }
  };

  kit.door = function (b, x, y, w, h) {
    b.at(x, y, 0, { z: Game.rand(-0.022, 0.022) }, function () {
      b.box("beam", w + 0.32, h + 0.18, 0.16, 0, 0, 0.02);
      b.panel("door", w, h, 0, 0, 0.12);
      b.panel("filth", w, 0.45, 0, 0, 0.13);
    });
  };

  // A twelve-sided cart wheel in the x/y plane. The two faces are painted
  // cutouts; the rim and the spokes are solid in between.
  kit.wheel = function (b, r) {
    const N = 12, z = 0.045, out = r * 0.985, inn = r * 0.75;
    b.quad("wheel", V(-r, -r, z), V(r, -r, z), V(r, r, z), V(-r, r, z));
    b.quad("wheel", V(r, -r, -z), V(-r, -r, -z), V(-r, r, -z), V(r, r, -z));
    const p = function (i, d, s) {
      const a = i / N * Math.PI * 2;
      return V(Math.cos(a) * d, Math.sin(a) * d, s);
    };
    for (let i = 0; i < N; i++) {
      b.quad("iron", p(i, out, z), p(i, out, -z), p(i + 1, out, -z), p(i + 1, out, z));
      b.quad("beam", p(i, inn, -z), p(i, inn, z), p(i + 1, inn, z), p(i + 1, inn, -z));
    }
    for (let i = 0; i < 4; i++) {
      b.at(0, 0, 0, { z: i / 4 * Math.PI }, function () {
        b.box("beam", inn * 2, 0.07, z * 2, 0, -0.035, 0, { open: "front back left right" });
      });
    }
    b.box("iron", 0.2, 0.2, 0.26, 0, -0.1, 0);
  };

  // Hanging lantern on a bracket, wall at z = 0. `night`: lit only
  // after dark, as the street lamps.
  kit.lantern = function (b, site, x, y, zOffset, night) {
    b.box("beam", 0.07, 0.07, 0.42, x, y + 0.36, 0.2);
    b.box("iron", 0.24, 0.14, 0.24, x, y + 0.22, 0.34, { taper: 0.3 });
    b.box(night ? "lanternNight" : "lantern", 0.18, 0.22, 0.18, x, y, 0.34);
    site.light(x, y + 0.05, (zOffset || 0) + 0.75, night ? { night: true } : undefined);
  };

  // Fire out of doors, lit at dusk and burnt out by morning. (On a wall
  // facing +z at z = 0: draw it unturned, or the light goes astray.)
  const NIGHT_FIRE = { night: true, fire: true, color: [1, 0.5, 0.17] };
  // A pitch torch in an iron bracket; zOffset: how far out the wall is.
  kit.torch = function (b, site, x, y, zOffset, face) {
    const f = face || 1, z = zOffset || 0;
    b.box("iron", 0.12, 0.34, 0.05, x, y - 0.1, z + f * 0.03);
    b.beam("iron", V(x, y, z), V(x, y + 0.12, z + f * 0.34), 0.05);
    b.lathe("iron", [[0.05, y + 0.02], [0.11, y + 0.2]], 6, { x: x, z: z + f * 0.36, cap: false, bottom: true, double: true });
    b.beam("bark", V(x, y - 0.22, z + f * 0.32), V(x, y + 0.42, z + f * 0.38), 0.08);
    b.box("embers", 0.13, 0.17, 0.13, x, y + 0.36, z + f * 0.38);
    site.emit("fire", x, y + 0.42, z + f * 0.38, { night: true, size: 0.5 });
    site.light(x, y + 0.6, z + f * 0.95, Object.assign({}, NIGHT_FIRE, { radius: 11, strength: 1.2 }));
  };
  // An iron basket of burning logs on three legs.
  kit.brazier = function (b, site, x, z) {
    const g = site.ground(x, z);
    b.at(x, g, z, { y: Game.rand(0, 2), x: Game.rand(-0.04, 0.04), z: Game.rand(-0.04, 0.04) }, function () {
      for (let i = 0; i < 3; i++) {
        const a = i * Math.PI * 2 / 3, s = Math.sin(a), c = Math.cos(a);
        b.beam("iron", V(s * 0.42, -0.06, c * 0.42), V(s * 0.2, 0.82, c * 0.2), 0.06);
      }
      b.lathe("iron", [[0.18, 0.62], [0.34, 0.8]], 8, { cap: false, bottom: true, double: true });
      for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; b.beam("iron", V(Math.sin(a) * 0.33, 0.78, Math.cos(a) * 0.33), V(Math.sin(a) * 0.41, 1.12, Math.cos(a) * 0.41), 0.035); }
      b.lathe("iron", [[0.4, 1.06], [0.43, 1.12]], 8, { cap: false, double: true });
      b.lathe("embers", [[0.33, 0.8], [0.3, 0.98]], 7, { cap: "embers" });
      for (let i = 0; i < 4; i++) b.at(0, 0.98, 0, { y: i * 0.9, z: 0.25 }, function () { b.box("bark", 0.62, 0.09, 0.1, 0, Game.rand(-0.03, 0.06), Game.rand(-0.12, 0.12), { grain: "x" }); });
    });
    site.emit("fire", x, g + 0.95, z, { night: true });
    site.light(x, g + 1.9, z, Object.assign({}, NIGHT_FIRE, { radius: 17, strength: 2.1 }));
    site.blockCircle(x, z, 0.4);
    site.mark("shade", x, z, 0.4, 0.4, { soft: 0.5, strength: 0.6, round: true });
  };
})();
