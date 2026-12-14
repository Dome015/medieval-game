// Straight fence run: crooked posts with two rails, following the
// terrain height along its length. Place several end to end (rotated)
// to follow a road or field edge.
// Registered as model type: fence  (params.length in metres)
(function () {
  "use strict";
  const W = Game.W;
  const { box, materials, heightAt } = W;

  Game.defineModel("fence", {
    label: "Fence run", category: "Props",
    labRadius: 11, labTargetY: 0.7,
    defaults: { length: 9.2 },
    fields: [
      { key: "length", label: "Length", type: "number", min: 2.3, max: 40, step: 0.1 },
    ],
    build: function (scene, obj) {
      const length = (obj.params && obj.params.length) || 9.2;
      const group = new THREE.Group();
      const baseY = heightAt(obj.x, obj.z);
      group.position.set(obj.x, baseY, obj.z);
      group.rotation.y = obj.rotY || 0;
      const step = 2.3;
      const posts = Math.max(2, Math.round(length / step) + 1);
      let prev = null;
      for (let i = 0; i < posts; i++) {
        const lx = -length / 2 + (i / (posts - 1)) * length;
        const off = W.rotOffset(lx, 0, obj.rotY || 0);
        const y = heightAt(obj.x + off[0], obj.z + off[1]) - baseY;
        const post = box(group, materials.woodDark, 0.15, 1.15, 0.15, lx, y + 0.52, 0);
        post.rotation.z = Game.rand(-0.11, 0.11);
        post.rotation.x = Game.rand(-0.08, 0.08);
        if (prev) {
          const dx = lx - prev.x;
          const dy = y - prev.y;
          const len = Math.hypot(dx, dy);
          [0.55, 0.92].forEach(function (railH) {
            const rail = box(group, materials.woodDark, len, 0.1, 0.07,
              (lx + prev.x) / 2, (y + prev.y) / 2 + railH, 0);
            rail.rotation.z = Math.atan2(dy, dx);
          });
        }
        prev = { x: lx, y: y };
      }
      scene.add(group);
      return group;
    },
  });
})();
