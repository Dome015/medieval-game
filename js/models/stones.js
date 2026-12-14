// Standing-stone circle: leaning megaliths, one long fallen.
(function () {
  "use strict";

  function megalith(b, w, h, d) {
    // Two stacked, narrowing blocks read as one worn monolith.
    b.box("rock", w, h * 0.7, d, 0, -0.5, 0, { taper: 0.86, open: "top bottom" });
    b.box("rock", w * 0.86, h * 0.3 + 0.5, d * 0.86, 0, h * 0.7 - 0.5, 0, { taper: 0.6, open: "bottom" });
  }

  Game.defineModel("stones", {
    label: "Standing stones", category: "Landmarks",
    labRadius: 13, labTargetY: 1.2,
    build: function (b, site) {
      b.grime = { from: 0, to: 2.2, dark: 0.5 };
      const count = 7;
      for (let i = 0; i < count; i++) {
        const a = (i / count) * Math.PI * 2 + 0.4, r = 3.7;
        const x = Math.sin(a) * r, z = Math.cos(a) * r, y = site.ground(x, z);
        if (i === 3) { // the fallen one
          b.at(x * 0.72, y + 0.35, z * 0.72, { y: a + 0.5, z: Math.PI / 2 - 0.1 }, function () {
            megalith(b, 0.95, 2.5, 0.75);
          });
          site.blockCircle(x * 0.6, z * 0.6, 0.8);
          continue;
        }
        b.at(x, y, z, { y: a + Game.rand(-0.2, 0.2), x: Game.rand(-0.1, 0.06), z: Game.rand(-0.1, 0.1) }, function () {
          megalith(b, Game.rand(0.9, 1.3), Game.rand(2.1, 3.3), Game.rand(0.5, 0.7));
        });
        b.rock("rock", 0.35, 0.22, 0.3, x + Game.rand(-0.7, 0.7), y + 0.02, z + 0.5, 0.2, true);
        site.blockCircle(x, z, 0.65);
        site.mark("shade", x, z, 0.6, 0.6, { soft: 0.9, strength: 0.65, round: true });
      }
      // Flat altar slab with an old burnt patch before it.
      b.box("rock", 1.5, 0.5, 0.95, 0, -0.15, 0, { taper: 0.94 });
      site.blockCircle(0, 0, 0.75);
      site.mark("mud", 0, 0, 2.4, 2.4, { soft: 1.8, strength: 0.75, round: true });
      site.mark("shade", 0, 1.3, 0.5, 0.5, { soft: 0.6, strength: 0.8, round: true });
    },
  });
})();
