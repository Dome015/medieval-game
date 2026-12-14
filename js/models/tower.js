// Ruined watchtower: a thick drum with one side fallen in, so you
// can see the hollow inside from the road.
(function () {
  "use strict";
  const V = Game.kit.V;

  Game.defineModel("tower", {
    label: "Ruined tower", category: "Landmarks",
    labRadius: 21, labTargetY: 4.6,
    build: function (b, site) {
      const sides = 10, r0 = 3.75, r1 = 3.15, thick = 0.75, full = 10.5;
      b.grime = { from: 0, to: 5, dark: 0.5 };
      // Broken height of the wall at each corner.
      const breach = 0.62; // radians: where the wall came down
      const heights = [];
      for (let i = 0; i < sides; i++) {
        const a = (i / sides) * Math.PI * 2;
        let away = Math.abs(a - breach - 0.9);
        away = Math.min(away, Math.PI * 2 - away);
        heights.push(Game.lerp(4.9, full, Game.smoothstep(0.1, 1.5, away)) + Game.rand(-0.45, 0.45));
      }
      function at(i, y, inset) {
        const a = (i / sides) * Math.PI * 2, r = Game.lerp(r0, r1, Math.max(0, y) / full) - inset;
        return V(Math.sin(a) * r, y, Math.cos(a) * r);
      }
      const bay = (2 * Math.PI * r0) / sides;
      for (let i = 0; i < sides; i++) {
        const j = i + 1, hi = heights[i], hj = heights[j % sides];
        const u0 = i * bay / 2, u1 = j * bay / 2;
        const floor = 2.5;
        // Courses between fixed heights keep the stonework level.
        [[-1, 4.4], [4.4, 99]].forEach(function (band) {
          const a0 = Math.min(band[0], hi), a1 = Math.min(band[0], hj);
          const t0 = Math.min(band[1], hi), t1 = Math.min(band[1], hj);
          if (t0 <= a0 && t1 <= a1) return;
          b.quad("ashlar", at(i, a0, 0), at(j, a1, 0), at(j, t1, 0), at(i, t0, 0),
            { uv: [[u0, a0 / 2], [u1, a1 / 2], [u1, t1 / 2], [u0, t0 / 2]] });
        });
        b.tinted(0.5, function () {
          b.quad("stone", at(j, floor, thick), at(i, floor, thick), at(i, hi, thick), at(j, hj, thick),
            { uv: [[u1, floor / 2], [u0, floor / 2], [u0, hi / 2], [u1, hj / 2]] });
        });
        b.quad("stone", at(i, hi, 0), at(j, hj, 0), at(j, hj, thick), at(i, hi, thick));
      }
      b.tinted(0.5, function () {
        b.lathe("rock", [[r0 - 0.5, 2.4], [r0 - 0.5, 2.5]], sides, {});
      });
      // Battered foot and one string course below the breach.
      b.lathe("stone", [[r0 + 0.5, -1], [r0 - 0.02, 0.75]], sides, { cap: false });

      function opening(angle, y, w, h, door) {
        const r = Game.lerp(r0, r1, y / full) * Math.cos(Math.PI / sides);
        b.at(Math.sin(angle) * r, y, Math.cos(angle) * r, angle, function () {
          b.box("ashlar", w + 0.54, h + 0.46, 0.3, 0, -0.18, 0.02);
          b.panel("dark", w, h, 0, 0, 0.185);
          if (door) { // stands open, hinged on the left jamb
            b.at(-w / 2 - 0.03, 0, 0.17, -0.9, function () {
              b.box("planksDark", w + 0.02, h - 0.06, 0.09, w / 2, 0.02, 0);
              [0.35, h - 0.5].forEach(function (y) { b.box("iron", 0.6, 0.09, 0.13, 0.26, y, 0); });
            });
            b.box("stone", w + 0.9, 1, 1.1, 0, -1.15, 0.55);
          }
        });
      }
      const bayAngle = (Math.PI * 2) / sides;
      opening(bayAngle * 0.5, 0.72, 1.15, 2.2, true);
      opening(bayAngle * 1.5 + Math.PI, 5.6, 0.34, 1.2);
      opening(-bayAngle * 1.5, 5.4, 0.34, 1.2);
      opening(-bayAngle * 4.5, 7, 0.34, 1.2);
      opening(bayAngle * 0.5, 4.4, 0.34, 1.1);

      // Charred floor beams poking out of the breach.
      [[1.1, 4.1], [1.75, 4.4], [1.45, 4.25]].forEach(function (f) {
        b.beam("beam", V(Math.sin(f[0] + 2.6) * 2.6, f[1] + 0.3, Math.cos(f[0] + 2.6) * 2.6),
          V(Math.sin(f[0]) * 3.9, f[1] + 1.1, Math.cos(f[0]) * 3.9), 0.24);
      });

      // Ivy climbing the bays away from the door.
      [[-2.5, 0, 3.2, 4.2], [-3.5, 0, 2.6, 3], [4.5, 0, 2.6, 3.4]].forEach(function (v) {
        const a = bayAngle * v[0], r = r0 * Math.cos(Math.PI / sides) + 0.12;
        b.at(Math.sin(a) * r, 0, Math.cos(a) * r, { y: a, x: -(r0 - r1) / full }, function () {
          b.panel("ivy", v[2] * 0.6, v[3], 0, v[1], 0);
        });
      });

      // The fallen side, lying where it fell.
      for (let i = 0; i < 8; i++) {
        const a = 1.52 + Game.rand(-0.75, 0.75), r = Game.rand(4.2, 7.4), s = Game.rand(0.3, 0.7);
        const x = Math.sin(a) * r, z = Math.cos(a) * r, y = site.ground(x, z);
        b.at(x, y + s * 0.1, z, { x: Game.rand(-0.5, 0.5), y: Game.rng() * 3, z: Game.rand(-0.5, 0.5) }, function () {
          b.box("ashlar", s * 1.7, s, s * 1.2, 0, -s * 0.4, 0);
        });
      }
      b.rock("stone", 1.7, 1, 1.4, Math.sin(1.52) * 4.5, 0.15, Math.cos(1.52) * 4.5, 0.25);

      site.blockCircle(0, 0, 4.15);
      site.blockCircle(Math.sin(1.52) * 4.8, Math.cos(1.52) * 4.8, 1.3);
      site.mark("shade", 0, 0, 4.2, 4.2, { soft: 2.2, strength: 0.8, round: true });
      site.mark("mud", Math.sin(1.52) * 5.6, Math.cos(1.52) * 5.6, 2, 2, { soft: 1.6, strength: 0.75, round: true });
      site.mark("dirt", Math.sin(0.25) * 5.4, Math.cos(0.25) * 5.4, 1.2, 1.4, { soft: 1.6, strength: 0.85, round: true });
    },
  });
})();
