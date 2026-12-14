// Wheat field with scarecrow and haystacks.
// Built in isolation first (dev/model-lab.html), always textured.
// Registered as model type(s): field
(function () {
  "use strict";
  const W = Game.W;
  const { box, cylinder, prismGeometry, materials, heightAt, roadX,
    colliders, lanternLights, windowMaterials, clonedTexture, addSmoke } = W;
  const tex = Game.textures;

  function buildField(scene, obj) {
    const cx = obj.x, cz = obj.z, rotY = obj.rotY || 0;
    const group = new THREE.Group();
    group.position.set(cx, 0, cz);
    group.rotation.y = rotY;
    // Soil patch following the terrain roughly (flat, slightly raised)
    const soil = new THREE.Mesh(
      new THREE.PlaneGeometry(17, 12, 8, 6),
      Game.makeMaterial({ map: clonedTexture(tex.dirtRoad, 6, 4), color: 0x8a7a5e })
    );
    soil.rotation.x = -Math.PI / 2;
    const soilPos = soil.geometry.attributes.position;
    for (let i = 0; i < soilPos.count; i++) {
      const lx = soilPos.getX(i);
      const ly = soilPos.getY(i);
      const wx = cx + lx * Math.cos(rotY) + ly * Math.sin(rotY);
      const wz = cz - lx * Math.sin(rotY) + ly * Math.cos(rotY);
      soilPos.setZ(i, heightAt(wx, wz) + 0.05);
    }
    soil.geometry.computeVertexNormals();
    soil.receiveShadow = true;
    group.add(soil);

    // Wheat: golden crossed quads in loose rows
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute([
      -0.5, 0, 0, 0.5, 0, 0, 0.5, 1, 0, -0.5, 1, 0,
      0, 0, -0.5, 0, 0, 0.5, 0, 1, 0.5, 0, 1, -0.5,
    ], 3));
    geo.setAttribute("uv", new THREE.Float32BufferAttribute(
      [0, 0, 1, 0, 1, 1, 0, 1, 0, 0, 1, 0, 1, 1, 0, 1], 2));
    const normals = [];
    for (let i = 0; i < 8; i++) normals.push(0, 1, 0);
    geo.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
    geo.setIndex([0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7]);
    const wheat = new THREE.InstancedMesh(
      geo,
      Game.makeMaterial({ map: tex.grassBlades, alphaTest: 0.45, side: THREE.DoubleSide }),
      300
    );
    const matrix = new THREE.Matrix4();
    const quaternion = new THREE.Quaternion();
    const euler = new THREE.Euler();
    const color = new THREE.Color();
    for (let i = 0; i < 300; i++) {
      const lx = Game.rand(-8, 8);
      const lz = Game.rand(-5.4, 5.4);
      const wx = cx + lx * Math.cos(rotY) - lz * Math.sin(rotY);
      const wz = cz + lx * Math.sin(rotY) + lz * Math.cos(rotY);
      euler.set(0, Game.rng() * Math.PI, 0);
      quaternion.setFromEuler(euler);
      const s = Game.rand(0.65, 0.95);
      matrix.compose(
        new THREE.Vector3(lx, heightAt(wx, wz) + 0.02, lz),
        quaternion,
        new THREE.Vector3(s, s * 1.15, s)
      );
      wheat.setMatrixAt(i, matrix);
      color.setHSL(0.11 + Game.rand(-0.015, 0.015), 0.5, Game.rand(0.5, 0.66));
      wheat.setColorAt(i, color);
    }
    group.add(wheat);

    // Scarecrow
    const crow = new THREE.Group();
    crow.position.set(0.5, heightAt(cx + 0.5, cz), -0.5);
    crow.rotation.y = 0.5;
    box(crow, materials.beam, 0.13, 2.5, 0.13, 0, 1.25, 0);
    box(crow, materials.beam, 1.9, 0.11, 0.11, 0, 1.95, 0);
    box(crow, materials.shirt, 0.72, 0.95, 0.4, 0, 1.62, 0);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.27, 7, 6), materials.sack);
    head.position.y = 2.42;
    head.castShadow = true;
    crow.add(head);
    const hat = new THREE.Mesh(new THREE.ConeGeometry(0.48, 0.34, 8),
      Game.makeMaterial({ map: tex.thatch, color: 0xd8bc7e }));
    hat.position.y = 2.72;
    hat.rotation.z = 0.12;
    crow.add(hat);
    [-1.0, 1.0].forEach(function (hx) {
      const straw = new THREE.Mesh(new THREE.IcosahedronGeometry(0.2, 0),
        Game.makeMaterial({ map: tex.thatch, color: 0xd8bc7e }));
      straw.position.set(hx, 1.9, 0);
      straw.scale.y = 1.4;
      crow.add(straw);
    });
    group.add(crow);

    // Haystacks at the field edge
    [[-9.5, -3], [6, 7.2]].forEach(function (pos) {
      const wx = cx + pos[0] * Math.cos(rotY) - pos[1] * Math.sin(rotY);
      const wz = cz + pos[0] * Math.sin(rotY) + pos[1] * Math.cos(rotY);
      const stack = new THREE.Mesh(new THREE.ConeGeometry(1.5, 2.4, 8),
        Game.makeMaterial({ map: tex.thatch, color: 0xd3b678 }));
      stack.position.set(pos[0], heightAt(wx, wz) + 1.15, pos[1]);
      stack.castShadow = true;
      group.add(stack);
      colliders.push({ type: "circle", x: wx, z: wz, r: 1.55 });
    });
    scene.add(group);
    return group;
  }


  Game.defineModel("field", {
    label: "Wheat field", category: "Landmarks",
    labRadius: 19, labTargetY: 1.1,
    build: buildField,
  });
})();
