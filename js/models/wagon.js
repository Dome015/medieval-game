// ------------------------------------------------------------------
// The carter's wagon: four wheels, a canvas cover over the load and a
// bench in front. A rig (js/rig.js): the wheels spin, the front axle
// turns with the horse, the shafts rise and fall to meet its harness
// and the lantern swings. js/wagon.js drives it.
//
// Rig space: ground at y = 0, the middle of the rear axle at x = z = 0,
// the front towards +z, the wagon's left at +x.
// ------------------------------------------------------------------
(function () {
  "use strict";
  const kit = Game.kit, V = kit.V;

  // Shared with js/wagon.js, which works out where everything goes.
  const W = Game.wagonSize = {
    wheelbase: 2.0,   // rear axle to front axle
    track: 0.8,       // axle middle to wheel
    rearR: 0.58, frontR: 0.4,
    horse: 2.1,       // front axle to the middle of the horse
    hinge: [0, 0.5, 2.1],      // where the shafts are pinned to the front axle
    tug: [0.36, 1.08, 4.22],   // where a shaft rests in the horse's loop
    seat: [0, 2.29, 1.8],      // the driver's eyes: mid-bench, the horse straight ahead
    bed: { x: 0.62, z0: -0.75, z1: 2.45, floor: 0.9, top: 1.28 },
  };
  const bed = W.bed;

  // Cover: a half oval over the load, `k` wider and taller at the ends.
  function arch(k, z, i, n) {
    const a = i / n * Math.PI;
    return V(Math.cos(a) * 0.67 * k, bed.top + Math.sin(a) * 0.92 * k, z);
  }

  Game.defineRig("wagon", {
    label: "Freight wagon",
    labRadius: 7, labTargetY: 1.1,
    grime: { from: 0, to: 1.2, dark: 0.6 },
    build: function (r) {
      r.part("body", null, [0, 0, 0], function (b) {
        // Running gear under the bed.
        b.box("beam", 1.76, 0.11, 0.12, 0, W.rearR - 0.06, 0);
        b.box("beam", 1.3, 0.14, 0.14, 0, W.rearR + 0.05, 0);
        b.beam("beam", V(0, W.rearR, -0.35), V(0, W.frontR + 0.08, W.wheelbase), 0.1);
        [-1, 1].forEach(function (s) {
          b.box("beam", 0.1, 0.1, bed.z1 - bed.z0 + 0.1, s * 0.42, bed.floor - 0.18, (bed.z0 + bed.z1) / 2);
        });
        // Bed, sides, tailboard and front board.
        b.box("planks", bed.x * 2, 0.08, bed.z1 - bed.z0, 0, bed.floor - 0.08, (bed.z0 + bed.z1) / 2, { grain: "z" });
        [-1, 1].forEach(function (s) {
          b.box("planks", 0.05, bed.top - bed.floor, bed.z1 - bed.z0, s * (bed.x - 0.025), bed.floor, (bed.z0 + bed.z1) / 2, { grain: "z" });
          [-0.62, 0.38, 1.38, 2.36].forEach(function (z) { // stakes
            b.box("beam", 0.07, bed.top - bed.floor + 0.14, 0.07, s * (bed.x + 0.035), bed.floor - 0.1, z);
          });
        });
        b.box("planksDark", bed.x * 2 - 0.1, bed.top - bed.floor - 0.04, 0.05, 0, bed.floor, bed.z0 + 0.025, { grain: "x" });
        b.box("planksDark", bed.x * 2 - 0.1, bed.top - bed.floor - 0.08, 0.05, 0, bed.floor, bed.z1 - 0.025, { grain: "x" });

        // Canvas cover on three hoops, sagging between them.
        const rings = [[-0.68, 1.03], [-0.16, 0.97], [0.36, 1], [0.86, 0.97], [1.42, 1.02]], n = 6;
        let arc = 0;
        const arcs = [0];
        for (let i = 0; i < n; i++) arcs.push(arc += arch(1, 0, i, n).distanceTo(arch(1, 0, i + 1, n)));
        const vOf = function (i) { return Math.min(arcs[i], arc - arcs[i]) / 2; }; // 0 at the bottom edges
        for (let k = 0; k + 1 < rings.length; k++) {
          const z0 = rings[k][0], z1 = rings[k + 1][0];
          for (let i = 0; i < n; i++) {
            const u0 = z0 / 2, u1 = z1 / 2;
            b.quad("canvas", arch(rings[k][1], z0, i, n), arch(rings[k + 1][1], z1, i, n),
              arch(rings[k + 1][1], z1, i + 1, n), arch(rings[k][1], z0, i + 1, n),
              { uv: [[u0, vOf(i)], [u1, vOf(i)], [u1, vOf(i + 1)], [u0, vOf(i + 1)]], double: true });
          }
        }
        [[-0.6, 1.035], [0.36, 1.012], [1.34, 1.035]].forEach(function (h) { // hoops
          for (let i = 0; i < n; i++) b.beam("beam", arch(h[1], h[0], i, n), arch(h[1], h[0], i + 1, n), 0.045);
        });

        // The load: crates, a barrel, sacks.
        b.box("crate", 0.62, 0.62, 0.62, 0.24, bed.floor, -0.35);
        // The top crate sits inboard, clear of the cover's sloping side.
        b.at(0.12, bed.floor + 0.62, -0.34, 0.3, function () { b.box("crate", 0.4, 0.4, 0.4, 0, 0, 0); });
        b.lathe("barrel", [[0.24, 0], [0.3, 0.36], [0.24, 0.72]], 7, { x: -0.3, y: bed.floor, z: -0.38, cap: "planksDark" });
        b.lathe("barrel", [[0.22, 0], [0.27, 0.32], [0.22, 0.64]], 7, { x: -0.32, y: bed.floor, z: 0.26, cap: "planksDark" });
        b.rock("sack", 0.3, 0.2, 0.38, 0.25, bed.floor + 0.18, 0.4, 0.15);
        b.rock("sack", 0.28, 0.19, 0.36, 0.2, bed.floor + 0.17, 1.02, 0.15);
        b.rock("sack", 0.27, 0.2, 0.34, -0.26, bed.floor + 0.17, 0.98, 0.15);

        // Bench, with a footboard sloping down in front of it.
        b.box("planks", bed.x * 2 + 0.06, 0.06, 0.36, 0, 1.45, 1.8, { grain: "x" });
        [-1, 1].forEach(function (s) {
          b.box("beam", 0.08, 1.45 - bed.floor, 0.3, s * 0.48, bed.floor, 1.8);
        });
        b.at(0, 1.08, 2.28, { x: -0.5 }, function () {
          b.box("planks", bed.x * 2 - 0.1, 0.04, 0.42, 0, 0, 0, { grain: "x" });
        });

        // Lantern post at a front corner, to the side of the driver (who
        // sits mid-bench): out of their view ahead, lighting bench and horse.
        b.beam("iron", V(-bed.x - 0.04, 1.0, 2.4), V(-bed.x - 0.04, 2.08, 2.4), 0.04);
        b.beam("iron", V(-bed.x - 0.04, 2.06, 2.4), V(-bed.x - 0.04, 2.06, 2.62), 0.035);
      });

      r.part("lantern", "body", [-bed.x - 0.04, 2.04, 2.6], function (b) {
        const x = -bed.x - 0.04, z = 2.6;
        b.beam("iron", V(x, 2.04, z), V(x, 1.93, z), 0.015);
        b.box("iron", 0.2, 0.08, 0.2, x, 1.86, z, { taper: 0.4 });
        b.box("lantern", 0.15, 0.2, 0.15, x, 1.66, z);
        b.box("iron", 0.18, 0.03, 0.18, x, 1.63, z);
      });
      r.light("lantern", [-bed.x - 0.04, 1.76, 2.6], { radius: 10, strength: 1.2 });

      [-1, 1].forEach(function (s) {
        r.part(s > 0 ? "wheelRL" : "wheelRR", "body", [s * W.track, W.rearR, 0], function (b) {
          b.at(s * W.track, W.rearR, 0, Math.PI / 2, function () { kit.wheel(b, W.rearR); });
        });
      });

      r.part("front", "body", [0, W.frontR, W.wheelbase], function (b) {
        b.box("beam", 1.76, 0.11, 0.11, 0, W.frontR - 0.055, W.wheelbase);
        b.box("beam", 1.1, 0.15, 0.14, 0, W.frontR + 0.05, W.wheelbase);
        b.box("beam", 0.9, 0.12, 0.16, 0, W.frontR + 0.2, W.wheelbase);
      });
      [-1, 1].forEach(function (s) {
        r.part(s > 0 ? "wheelFL" : "wheelFR", "front", [s * W.track, W.frontR, W.wheelbase], function (b) {
          b.at(s * W.track, W.frontR, W.wheelbase, Math.PI / 2, function () { kit.wheel(b, W.frontR); });
        });
      });

      r.part("shafts", "front", W.hinge, function (b) {
        const h = W.hinge, t = W.tug;
        const rise = (t[1] - h[1]) / (t[2] - h[2]);
        [-1, 1].forEach(function (s) {
          const end = t[2] + 0.5;
          b.beam("beam", V(s * 0.46, h[1], h[2] - 0.12), V(s * t[0], h[1] + rise * (end - h[2]), end), 0.075);
        });
        const zc = 2.82, yc = h[1] + rise * (zc - h[2]);
        b.box("beam", 0.86, 0.08, 0.08, 0, yc - 0.04, zc);
      });
    },
  });

  // state: { steer, shafts, spin: { RL, RR, FL, FR }, swing: [x, z] }
  Game.rigs.wagon.pose = function (rig, s) {
    const P = rig.parts;
    P.front.rotation.y = s.steer || 0;
    P.shafts.rotation.x = s.shafts || 0;
    ["RL", "RR", "FL", "FR"].forEach(function (k) { P["wheel" + k].rotation.x = s.spin ? s.spin[k] : 0; });
    P.lantern.rotation.x = s.swing ? s.swing[0] : 0;
    P.lantern.rotation.z = s.swing ? s.swing[1] : 0;
  };
})();
