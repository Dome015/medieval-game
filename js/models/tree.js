// Trees. Firs are ragged skirts of branches on a bare trunk;
// broadleaf trees have lost, or nearly lost, their leaves.
(function () {
  "use strict";
  const V = Game.kit.V;

  Game.defineModel("pine", {
    label: "Pine tree", category: "Nature", tree: true, // a flat picture from afar
    labRadius: 13, labTargetY: 3.2,
    build: function (b, site) {
      const size = Game.rand(0.85, 1.35), h = 7.6 * size;
      const lean = { x: Game.rand(-0.03, 0.03), z: Game.rand(-0.04, 0.04) };
      b.grime = null;
      b.at(0, 0, 0, lean, function () {
        b.lathe("bark", [[0.46 * size, -0.4], [0.27 * size, 0.5], [0.04, h - 0.3]], 5, { cap: false });
        // Dead stubs below the lowest living branches.
        for (let i = 0; i < 2; i++) {
          const a = Game.rng() * 6.28, y = Game.rand(0.8, 1.9) * size, l = Game.rand(0.3, 0.8);
          b.tube("bark", V(0, y, 0), V(Math.sin(a) * l, y + Game.rand(-0.1, 0.2), Math.cos(a) * l), 0.045, 0.015, 3);
        }
        const tiers = 4;
        for (let i = 0; i < tiers; i++) {
          const t = i / (tiers - 1);
          const r = Game.lerp(2, 0.62, t) * size * Game.rand(0.88, 1.1);
          const drop = Game.lerp(2.6, 2, t) * size;
          const top = Game.lerp(3.2 * size, h + 0.1, t);
          // Tilt each tier around its own top, so it stays on the trunk.
          b.at(0, top, 0, { y: Game.rng() * 6, x: Game.rand(-0.07, 0.07), z: Game.rand(-0.07, 0.07) }, function () {
            b.tinted(Game.lerp(0.78, 1.05, t), function () {
              skirt(b, r, 0, drop);
            });
          });
        }
      });
      site.blockCircle(0, 0, 0.4 * size);
      site.mark("shade", 0, 0, 0.9 * size, 0.9 * size, { soft: 1.7, strength: 0.6, round: true });
      site.mark("mud", 0, 0, 0.6, 0.6, { soft: 1.4, strength: 0.55, round: true });
    },
  });

  function skirt(b, r, top, drop) {
    const n = 6, spread = 3; // the branch picture repeats `spread` times
    for (let i = 0; i < n; i++) {
      const a0 = (i / n) * Math.PI * 2, a1 = ((i + 1) / n) * Math.PI * 2;
      const u0 = i / n * spread, u1 = (i + 1) / n * spread;
      const p = function (a, k, y) { return V(Math.sin(a) * r * k, y, Math.cos(a) * r * k); };
      b.quad("needles", p(a0, 1, top - drop), p(a1, 1, top - drop), p(a1, 0.02, top), p(a0, 0.02, top),
        { uv: [[u0, 0.02], [u1, 0.02], [u1, 1], [u0, 1]] });
    }
  }

  Game.defineModel("broadleaf", {
    label: "Broadleaf tree", category: "Nature", tree: true, // a flat picture from afar
    labRadius: 13, labTargetY: 3,
    build: function (b, site) {
      const size = Game.rand(0.85, 1.25);
      const leafy = Game.rng() < 0.4;
      b.grime = { from: 0, to: 3, dark: 0.75 };
      // Each limb bends once, then splits; the last split ends in twigs.
      (function limb(from, dir, length, radius, depth) {
        const bend = dir.clone().add(V(Game.rand(-0.28, 0.28), Game.rand(-0.02, 0.2), Game.rand(-0.28, 0.28))).normalize();
        const mid = from.clone().addScaledVector(dir, length * 0.52);
        const end = mid.clone().addScaledVector(bend, length * 0.52);
        const sides = depth === 0 ? 5 : depth === 1 ? 4 : 3;
        // Only the trunk and main limbs are worth a bend.
        if (depth > 1) b.tube("bark", from, end, radius, radius * 0.5, sides);
        else b.tube("bark", from, mid, radius, radius * 0.78, sides);
        if (depth < 2) b.tube("bark", mid.clone().addScaledVector(dir, -radius * 0.3), end, radius * 0.78, radius * 0.52, sides);
        if (depth >= 2) {
          const s = Game.rand(1.5, 2.1) * size;
          const facing = Math.atan2(bend.x, bend.z);
          b.at(end.x, end.y, end.z, { y: facing, x: Math.acos(Game.clamp(bend.y, -1, 1)) * 0.8 }, function () {
            b.cards("twigs", s, s, 0, -0.1, 0, 2, Game.rng() * 3);
            if (leafy && Game.rng() < 0.75) {
              b.cards("deadLeaves", s * 0.8, s * 0.8, 0, s * 0.15, 0, 2, Game.rng() * 3);
            }
          });
          return;
        }
        const kids = depth === 0 ? 4 : 2, turn = Game.rng() * 6.28;
        for (let i = 0; i < kids; i++) {
          const a = turn + (i / kids) * Math.PI * 2 + Game.rand(-0.35, 0.35);
          const out = depth === 0 ? Game.rand(0.55, 0.95) : Game.rand(0.35, 0.7);
          const d = bend.clone().multiplyScalar(0.8)
            .add(V(Math.sin(a) * out, Game.rand(0.1, 0.35), Math.cos(a) * out)).normalize();
          const start = depth === 0 && i > 1 ? mid.clone().lerp(end, 0.55) : end.clone().addScaledVector(bend, -radius * 0.4);
          limb(start, d, length * Game.rand(0.52, 0.72), radius * 0.5, depth + 1);
        }
      })(V(0, -0.2, 0), V(Game.rand(-0.1, 0.1), 1, Game.rand(-0.1, 0.1)).normalize(), 3.1 * size, 0.34 * size, 0);
      // Roots gripping the soil.
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * 6.28 + Game.rand(-0.3, 0.3), r = Game.rand(0.65, 0.95) * size;
        b.tube("bark", V(Math.sin(a) * 0.1, 0.5 * size, Math.cos(a) * 0.1),
          V(Math.sin(a) * r, -0.2, Math.cos(a) * r), 0.2 * size, 0.06, 3);
      }
      site.blockCircle(0, 0, 0.45 * size);
      site.mark("shade", 0, 0, 0.6, 0.6, { soft: 1.3, strength: 0.5, round: true });
      site.mark("mud", 0, 0, 0.5, 0.5, { soft: 1.2, strength: 0.6, round: true });
    },
  });
})();
