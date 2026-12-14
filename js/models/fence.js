// Split-rail fence following the ground. Posts lean; now and then a
// rail has dropped at one end. params.length in metres.
(function () {
  "use strict";
  const V = Game.kit.V;

  Game.defineModel("fence", {
    label: "Fence run", category: "Props",
    labRadius: 11, labTargetY: 0.7,
    defaults: { length: 9.2 },
    fields: [{ key: "length", label: "Length", type: "number", min: 1.6, max: 40, step: 0.1 }],
    build: function (b, site, p) {
      const spans = Math.max(1, Math.round(p.length / 2.3));
      const posts = [];
      for (let i = 0; i <= spans; i++) {
        const x = -p.length / 2 + (i / spans) * p.length;
        posts.push({ x: x, y: site.ground(x, 0) });
      }
      b.grime = { from: -0.3, to: 1.1, dark: 0.6 };
      posts.forEach(function (q, i) {
        b.at(q.x, q.y, 0, { z: Game.rand(-0.07, 0.07), x: Game.rand(-0.06, 0.06) }, function () {
          b.box("bark", 0.18, 1.7, 0.16, 0, -0.5 + Game.rand(-0.1, 0.06), 0, { taper: 0.85 });
        });
        site.mark("shade", q.x, 0, 0.1, 0.1, { soft: 0.35, strength: 0.5, round: true });
        if (!i) return;
        const a = posts[i - 1];
        [0.42, 0.86].forEach(function (h, k) {
          const fallen = k === 1 && Game.rng() < 0.1;
          b.beam("planks", V(a.x - 0.12, a.y + h + Game.rand(-0.04, 0.04), 0.1),
            V(q.x + 0.12, q.y + (fallen ? 0.06 : h + Game.rand(-0.04, 0.04)), fallen ? 0.3 : 0.1), 0.09);
        });
      });
      site.blockBox(0, 0.05, p.length / 2, 0.08);
    },
  });
})();
