// A field: the last of the wheat left standing, stubble, or ploughed
// furrows; a scarecrow and haystacks if wanted.
(function () {
  "use strict";
  const V = Game.kit.V;

  // params: w, d (metres), crop "wheat" (standing), "stubble" (cut) or
  // "ploughed" (bare furrows), scarecrow, stacks (haystacks, 0-3).
  // Fields are laid side by side as farmland, so most have no scarecrow
  // and a different crop from the next.
  Game.defineModel("field", {
    label: "Field", category: "Landmarks",
    labRadius: 19, labTargetY: 1.1,
    defaults: { w: 16.8, d: 11.8, crop: "wheat", scarecrow: true, stacks: 2 },
    fields: [
      { key: "crop", label: "Crop", type: "select", options: ["wheat", "stubble", "ploughed"] },
      { key: "w", label: "Width", type: "number", min: 6, max: 40, step: 0.5 },
      { key: "d", label: "Depth", type: "number", min: 6, max: 30, step: 0.5 },
      { key: "scarecrow", label: "Scarecrow", type: "checkbox" },
      { key: "stacks", label: "Haystacks", type: "number", min: 0, max: 3, step: 1 },
    ],
    build: function (b, site, p) {
      const hw = p.w / 2, hd = p.d / 2;
      // The soil is painted on the ground; no slab, no skirts.
      site.mark("mud", 0, 0, hw, hd, { soft: 0.7, strength: p.crop === "stubble" ? 0.55 : 1 });

      b.grime = null;
      if (p.crop === "ploughed") {
        // Furrows: darker lines along the field, a ridge of clods between.
        for (let z = -hd + 0.6; z < hd - 0.3; z += 1.1) {
          site.mark("shade", 0, z, hw - 0.4, 0.18, { soft: 0.15, strength: 0.45 });
        }
      } else {
        // Sown in rows, with bald patches where it has been flattened;
        // stubble short and sparse, the wheat that is left standing tall.
        const cut = p.crop === "stubble", step = cut ? 1.5 : 0.9 + Math.max(0, p.w * p.d - 200) / 900;
        for (let row = -hd + 0.5; row <= hd - 0.5; row += cut ? 1.2 : 0.95) {
          for (let x = -hw + 0.4; x <= hw - 0.4; x += step) {
            const px = x + Game.rand(-0.14, 0.14), pz = row + Game.rand(-0.1, 0.1);
            const thin = Math.sin(px * 0.55 + 1) * Math.cos(pz * 0.6) + 0.45 * Math.sin(px * 1.3 - pz);
            if (thin < -0.62 || Math.hypot(px - 0.5, pz + 0.5) < 0.9) continue;
            const s = (cut ? Game.rand(0.3, 0.42) : Game.rand(1.02, 1.3)) * (thin < -0.3 ? 0.6 : 1);
            b.tinted(Game.rand(0.72, 1) * (cut ? 0.8 : 1), function () {
              b.cards("wheat", s * (cut ? 1.6 : 1), s * 1.1, px, site.ground(px, pz) - 0.04, pz, 2, Game.rand(0.2, 0.9));
            });
          }
        }
      }

      // Scarecrow.
      if (p.scarecrow) {
        b.grime = { from: 0, to: 1.8, dark: 0.6 };
        b.at(0.5, site.ground(0.5, -0.5), -0.5, { y: 0.5, z: 0.06 }, function () {
          b.box("beam", 0.12, 3, 0.12, 0, -0.4, 0);
          b.beam("beam", V(-1.15, 1.98, 0), V(1.15, 2.1, 0), 0.1);
          // Coat hanging off the crossbar, frayed at the hem.
          b.lathe("sack", [[0.42, 0.85], [0.34, 2.05], [0.1, 2.22]], 5, { cap: false, double: true });
          [-1, 1].forEach(function (s) {
            b.tube("sack", V(s * 0.2, 2.02 + s * 0.02, 0), V(s * 0.95, 2 + s * 0.05, 0), 0.17, 0.14, 4, { double: true });
            b.rock("hay", 0.18, 0.12, 0.12, s * 1.08, 2 + s * 0.05, 0, 0.3, true);
          });
          b.lathe("cloth", [[0.1, 2.16], [0.24, 2.4], [0.1, 2.7]], 6, {});
          b.box("dark", 0.05, 0.06, 0.02, -0.08, 2.4, 0.215);
          b.box("dark", 0.05, 0.06, 0.02, 0.08, 2.4, 0.215);
          b.at(0, 2.6, 0, { z: 0.14, x: -0.08 }, function () {
            b.lathe("hay", [[0.5, -0.02], [0.24, 0.06], [0.13, 0.36]], 6, { bottom: true });
          });
        });
      }

      // Haystacks: a rounded dome, not a cone, slumped to one side; just
      // off the field's edge.
      b.grime = { from: 0, to: 1.8, dark: 0.6 };
      [[-hw - 2.2, -hd * 0.5, 1], [hw * 0.7, hd + 1.7, 0.85], [-hw * 0.4, -hd - 1.9, 0.95]].slice(0, p.stacks).forEach(function (h) {
        const y = site.ground(h[0], h[1]), k = h[2];
        b.at(h[0], y, h[1], { z: Game.rand(-0.06, 0.06), y: Game.rng() * 3 }, function () {
          b.lathe("hay", [[1.5 * k, -0.4], [1.6 * k, 0.6 * k], [1.15 * k, 1.75 * k], [0.14, 2.6 * k]], 7, {});
          b.box("beam", 0.08, 0.7, 0.08, 0, 2.4 * k, 0);
        });
        site.blockCircle(h[0], h[1], 1.55 * k);
        site.mark("shade", h[0], h[1], 1.6 * k, 1.6 * k, { soft: 1, strength: 0.65, round: true });
      });
    },
  });
})();
