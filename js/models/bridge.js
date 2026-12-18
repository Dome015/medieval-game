// A plain, heavy wooden bridge over a stream or river: three log
// stringers from bank to bank, thick planks across them, braced trestles
// of piles under the middle and a post-and-rail fence each side. Wide
// enough for a cart.
//
// It runs along its own z: put its middle over the water and turn it
// so both ends rest on the banks (params.length: bank to bank). Its
// deck is something to stand on (`deck` below): Game.world.standAt
// gives its height, so you, the cart and people cross on it instead of
// wading. The deck runs straight from the ground at one end to the
// ground at the other, arched up by `rise` in the middle.
(function () {
  "use strict";
  const V = Game.kit.V;

  // Height of the deck's top, t = 0 at the -z end .. 1 at the +z end,
  // from the ground heights at the two ends. The land (js/world/land.js)
  // and the model both use this, so the planks are where you stand.
  function deckY(a, b, t, rise) { return a + (b - a) * t + rise * Math.sin(Math.PI * t); }

  Game.defineModel("bridge", {
    label: "Wooden bridge", category: "Landmarks",
    defaults: { length: 16, width: 3.6, rise: 0.6 },
    fields: [
      { key: "length", label: "Length (m)", type: "number", min: 6, max: 40, step: 1 },
      { key: "width", label: "Width (m)", type: "number", min: 2, max: 5, step: 0.2 },
      { key: "rise", label: "Arch (m)", type: "number", min: 0, max: 2, step: 0.1 },
    ],
    labRadius: 12, labTargetY: 0.6,
    deckY: deckY,
    // What can be stood on: a strip `width` across, `length` along z.
    deck: function (p) { return { length: p.length, width: p.width - 0.3, rise: p.rise }; },
    build: function (b, site, p) {
      const L = p.length, hl = L / 2, hw = p.width / 2;
      const a = site.ground(0, -hl), e = site.ground(0, hl);
      const top = function (z) { return deckY(a, e, (z + hl) / L, p.rise); };
      const water = site.waterY;

      // Stringers: three heavy logs under the deck, in a few straight
      // runs, and a squared beam along each edge.
      const runs = 6, at = function (z) { return top(Math.max(-hl, Math.min(hl, z))); };
      [-hw + 0.5, 0, hw - 0.5].forEach(function (x) {
        for (let i = 0; i < runs; i++) {
          const z0 = -hl - 0.4 + (L + 0.8) * i / runs, z1 = -hl - 0.4 + (L + 0.8) * (i + 1) / runs;
          b.beam("bark", V(x, at(z0) - 0.36, z0), V(x, at(z1) - 0.36, z1), 0.42);
        }
      });
      [-hw - 0.02, hw + 0.02].forEach(function (x) {
        for (let i = 0; i < runs; i++) {
          const z0 = -hl + L * i / runs, z1 = -hl + L * (i + 1) / runs;
          b.beam("beam", V(x, at(z0) - 0.3, z0), V(x, at(z1) - 0.3, z1), 0.26);
        }
      });
      // Thick planks across, each a little off from the next; one
      // patched in a paler board.
      const step = 0.46, n = Math.floor(L / step);
      for (let i = 0; i < n; i++) {
        const z = -hl + step * (i + 0.5);
        const skew = (Game.rng() - 0.5) * 0.05, out = (Game.rng() - 0.5) * 0.14;
        const tex = i === Math.floor(n * 0.3) ? "planks" : "planksDark";
        b.at(out, top(z) - 0.15, z, { y: skew }, function () {
          b.box(tex, p.width + 0.2, 0.15, step - 0.04, 0, 0, 0, { grain: "x" });
        });
      }
      // Trestles under the middle, every few metres: three piles down into
      // the bed, a heavy cap beam across their heads, and two braces.
      const bents = Math.max(1, Math.round(L / 4.5) - 1);
      for (let k = 1; k <= bents; k++) {
        const z = -hl + L * k / (bents + 1), y = top(z) - 0.6;
        const xs = [-hw + 0.35, 0, hw - 0.35];
        const beds = xs.map(function (x) { return Math.min(site.ground(x, z), water) - 1; });
        xs.forEach(function (x, i) {
          b.lathe("bark", [[0.24, beds[i]], [0.2, y]], 6, { x: x, z: z, cap: "endgrain" });
        });
        b.box("beam", p.width + 0.3, 0.3, 0.36, 0, y - 0.05, z); // the cap
        const low = Math.max(Math.min(beds[0], beds[2]) + 1.2, y - 2.2);
        b.beam("beam", V(xs[0], low, z + 0.22), V(xs[2], y - 0.1, z + 0.22), 0.16);
        b.beam("beam", V(xs[2], low, z - 0.22), V(xs[0], y - 0.1, z - 0.22), 0.16);
      }
      // Rails: stout posts every few metres, a top rail and a mid rail.
      const posts = Math.max(2, Math.round(L / 3));
      [-hw, hw].forEach(function (x, side) {
        let last = null;
        for (let i = 0; i <= posts; i++) {
          const z = -hl + 0.3 + (L - 0.6) * i / posts, y = top(z);
          const lean = (Game.rng() - 0.5) * 0.04, ox = side ? 0.06 : -0.06;
          b.at(x + ox, y - 0.45, z, { z: lean }, function () { b.box("beam", 0.22, 1.5, 0.22, 0, 0, 0); });
          const head = V(x + ox + lean, y + 1.0, z), mid = V(x + ox + lean * 0.5, y + 0.5, z);
          if (last) {
            b.beam("bark", last[0], head, 0.15);
            b.beam("bark", last[1], mid, 0.11);
          }
          last = [head, mid];
        }
        site.blockBox(x, 0, 0.14, hl - 0.1);
      });
      // Trodden mud where the road meets each end.
      site.mark("mud", 0, -hl - 1.2, hw + 0.4, 1.6, { soft: 1.2, strength: 0.7 });
      site.mark("mud", 0, hl + 1.2, hw + 0.4, 1.6, { soft: 1.2, strength: 0.7 });
    },
  });
})();
