// Straight fence run: chunky capped posts with two thick rails
// seated into the post faces and pegged, following the terrain
// height along its length. Place several end to end (rotated)
// to follow a road or field edge.
// Registered as model type: fence  (params.length in metres)
(function () {
  "use strict";
  const W = Game.W;
  const { box, cylinder, materials, heightAt } = W;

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
      const points = [];
      for (let i = 0; i < posts; i++) {
        const lx = -length / 2 + (i / (posts - 1)) * length;
        const off = W.rotOffset(lx, 0, obj.rotY || 0);
        const y = heightAt(obj.x + off[0], obj.z + off[1]) - baseY;
        points.push({ x: lx, y: y });

        // Post sunk well into the ground, slight lean, pointed cap.
        const lean = Game.rand(-0.045, 0.045);
        const post = box(group, materials.woodDark, 0.2, 1.35, 0.2,
          lx, y + 0.52, 0);
        post.rotation.z = lean;
        post.rotation.x = Game.rand(-0.03, 0.03);
        const cap = new THREE.Mesh(new THREE.ConeGeometry(0.19, 0.17, 4),
          materials.beam);
        cap.position.set(lx - Math.sin(lean) * 0.68, y + 1.26, 0);
        cap.rotation.y = Math.PI / 4;
        cap.rotation.z = lean;
        cap.castShadow = true;
        cap.receiveShadow = true;
        group.add(cap);
        // Packing stone at the foot of every other post.
        if (i % 2 === 0) {
          const stone = new THREE.Mesh(
            new THREE.DodecahedronGeometry(0.17, 0), materials.rockDark);
          stone.position.set(lx + Game.rand(-0.08, 0.08), y + 0.03, 0.16);
          stone.scale.y = 0.55;
          stone.castShadow = true;
          stone.receiveShadow = true;
          group.add(stone);
        }
      }

      // Rails run post-centre to post-centre (ends buried in the
      // posts) on the front face, pegged at every post.
      for (let i = 1; i < points.length; i++) {
        const a = points[i - 1];
        const b = points[i];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const len = Math.hypot(dx, dy) + 0.14;
        [0.48, 0.9].forEach(function (railH) {
          const rail = box(group, materials.wood, len, 0.15, 0.09,
            (a.x + b.x) / 2, (a.y + b.y) / 2 + railH, 0.11);
          rail.rotation.z = Math.atan2(dy, dx);
        });
      }
      points.forEach(function (p) {
        [0.48, 0.9].forEach(function (railH) {
          const peg = cylinder(group, materials.beam, 0.035, 0.035, 0.24, 6,
            p.x, p.y + railH, 0.11);
          peg.rotation.x = Math.PI / 2;
        });
      });

      scene.add(group);
      return group;
    },
  });
})();
