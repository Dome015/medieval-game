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
  // Returns surface(x): roof height above a point, for chimneys.
  kit.roof = function (b, o) {
    const over = o.over == null ? 0.45 : o.over, t = o.thick || 0.14, sag = o.sag || 0;
    const slope = o.h / (o.w / 2), ex = o.w / 2 + over, hd = o.d / 2 + over * 0.8;
    const ridge = o.y + o.h, eave = o.y - over * slope;
    const under = o.under || "planksDark";
    const n = sag ? 2 : 1;
    const dip = function (z) { return sag * (1 - (z / hd) * (z / hd)); };
    for (let i = 0; i < n; i++) {
      const z0 = -hd + (i / n) * hd * 2, z1 = -hd + ((i + 1) / n) * hd * 2;
      [1, -1].forEach(function (s) {
        const e0 = V(s * ex, eave, z0), e1 = V(s * ex, eave, z1);
        const r0 = V(0, ridge - dip(z0), z0), r1 = V(0, ridge - dip(z1), z1);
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

  // Framed picture on a wall, facing +z with the wall at z = 0.
  kit.window = function (b, tex, x, y, w, h) {
    b.box("beam", w + 0.2, h + 0.22, 0.14, x, y - 0.1, 0.02);
    b.panel(tex, w, h, x, y, 0.11);
  };

  kit.door = function (b, x, y, w, h) {
    b.box("beam", w + 0.32, h + 0.18, 0.16, x, y, 0.02);
    b.panel("door", w, h, x, y, 0.12);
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

  // Hanging lantern on a bracket, wall at z = 0.
  kit.lantern = function (b, site, x, y, zOffset) {
    b.box("beam", 0.07, 0.07, 0.42, x, y + 0.36, 0.2);
    b.box("iron", 0.24, 0.14, 0.24, x, y + 0.22, 0.34, { taper: 0.3 });
    b.box("lantern", 0.18, 0.22, 0.18, x, y, 0.34);
    site.light(x, y + 0.05, (zOffset || 0) + 0.75);
  };
})();
