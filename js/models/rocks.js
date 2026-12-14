// Boulders and brambles.
(function () {
  "use strict";

  Game.defineModel("rock", {
    label: "Rock", category: "Nature",
    labRadius: 6, labTargetY: 0.6,
    defaults: { r: 0.8 },
    fields: [{ key: "r", label: "Radius", type: "number", min: 0.25, max: 2.5, step: 0.05 }],
    build: function (b, site, p) {
      const r = p.r;
      b.grime = { from: 0, to: r, dark: 0.55 };
      b.rock("rock", r * Game.rand(0.95, 1.2), r * Game.rand(0.65, 0.95), r * Game.rand(0.85, 1.05),
        0, r * 0.22, 0, 0.16);
      if (r > 0.5) {
        const a = Game.rng() * 6.28;
        b.rock("rock", r * 0.5, r * 0.38, r * 0.45, Math.sin(a) * r * 1.1, r * 0.06, Math.cos(a) * r * 1.1, 0.2, true);
      }
      if (r > 0.6) site.blockCircle(0, 0, r * 0.95);
      site.mark("shade", 0, 0, r * 0.9, r * 0.9, { soft: r * 0.7, strength: 0.6, round: true });
      site.mark("mud", 0, 0, r * 0.9, r * 0.9, { soft: 0.5, strength: 0.6, round: true });
    },
  });

  Game.defineModel("bush", {
    label: "Bush", category: "Nature", tree: true, // a flat picture from afar
    labRadius: 6, labTargetY: 0.6,
    defaults: { r: 0.8 },
    fields: [{ key: "r", label: "Radius", type: "number", min: 0.3, max: 1.8, step: 0.05 }],
    build: function (b, site, p) {
      const r = p.r;
      b.grime = { from: 0, to: r, dark: 0.5 };
      for (let i = 0; i < 2; i++) {
        const a = (i / 2) * 6.28 + Game.rng(), s = r * Game.rand(0.85, 1.1), off = i ? r * 0.45 : 0;
        b.cards("bramble", s * 2.3, s * 1.65, Math.sin(a) * off, -0.08, Math.cos(a) * off, 2, Game.rng() * 3);
      }
      site.mark("shade", 0, 0, r * 0.8, r * 0.8, { soft: 0.6, strength: 0.55, round: true });
      site.mark("mud", 0, 0, r * 0.6, r * 0.6, { soft: 0.7, strength: 0.6, round: true });
    },
  });
})();
