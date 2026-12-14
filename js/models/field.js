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
    // Soil patch: finely segmented so it hugs the terrain, furrow
    // ridges baked into the heights, and a skirt around the edge
    // dropping below ground so no floating slab edge is visible.
    const soilW = 17, soilD = 12, segX = 24, segZ = 17;
    function soilHeight(lx, lz) {
      const wx = cx + lx * Math.cos(rotY) - lz * Math.sin(rotY);
      const wz = cz + lx * Math.sin(rotY) + lz * Math.cos(rotY);
      const furrow = 0.04 * (0.5 + 0.5 * Math.cos(lx * 4.4));
      return heightAt(wx, wz) + 0.04 + furrow;
    }
    const soil = new THREE.Mesh(
      new THREE.PlaneGeometry(soilW, soilD, segX, segZ),
      Game.makeMaterial({ map: clonedTexture(tex.dirtRoad, 7, 5), color: 0x84755c })
    );
    soil.rotation.x = -Math.PI / 2;
    const soilPos = soil.geometry.attributes.position;
    for (let i = 0; i < soilPos.count; i++) {
      const lx = soilPos.getX(i);
      const ly = soilPos.getY(i); // plane +y becomes group -z
      soilPos.setZ(i, soilHeight(lx, -ly));
    }
    soil.geometry.computeVertexNormals();
    soil.receiveShadow = true;
    group.add(soil);
    // Edge skirt: quads from each border vertex straight down.
    const skirtPos = [];
    const skirtUv = [];
    function skirtQuad(ax, az, bx, bz) {
      const ay = soilHeight(ax, az), by = soilHeight(bx, bz);
      skirtPos.push(ax, ay, az, bx, by, bz, bx, by - 0.75, bz);
      skirtPos.push(ax, ay, az, bx, by - 0.75, bz, ax, ay - 0.75, az);
      skirtUv.push(0, 1, 1, 1, 1, 0, 0, 1, 1, 0, 0, 0);
    }
    for (let i = 0; i < segX; i++) {
      const x0 = -soilW / 2 + (i / segX) * soilW;
      const x1 = -soilW / 2 + ((i + 1) / segX) * soilW;
      skirtQuad(x0, -soilD / 2, x1, -soilD / 2);
      skirtQuad(x1, soilD / 2, x0, soilD / 2);
    }
    for (let i = 0; i < segZ; i++) {
      const z0 = -soilD / 2 + (i / segZ) * soilD;
      const z1 = -soilD / 2 + ((i + 1) / segZ) * soilD;
      skirtQuad(soilW / 2, z0, soilW / 2, z1);
      skirtQuad(-soilW / 2, z1, -soilW / 2, z0);
    }
    const skirtGeo = new THREE.BufferGeometry();
    skirtGeo.setAttribute("position", new THREE.Float32BufferAttribute(skirtPos, 3));
    skirtGeo.setAttribute("uv", new THREE.Float32BufferAttribute(skirtUv, 2));
    skirtGeo.computeVertexNormals();
    const skirt = new THREE.Mesh(skirtGeo,
      Game.makeMaterial({ map: clonedTexture(tex.dirtRoad, 8, 1), color: 0x6e604a }));
    skirt.receiveShadow = true;
    group.add(skirt);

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
        new THREE.Vector3(lx, soilHeight(lx, lz) - 0.03, lz),
        quaternion,
        new THREE.Vector3(s, s * 1.15, s)
      );
      wheat.setMatrixAt(i, matrix);
      color.setHSL(0.11 + Game.rand(-0.015, 0.015), 0.5, Game.rand(0.5, 0.66));
      wheat.setColorAt(i, color);
    }
    group.add(wheat);

    // Scarecrow: post and crossbar, sleeved arms ending in straw
    // hands, shirt torso, trouser legs, sack head with a proper
    // brimmed hat — every part attached to the next.
    const crow = new THREE.Group();
    crow.position.set(0.5, heightAt(cx + 0.5, cz), -0.5);
    crow.rotation.y = 0.5;
    const strawMat = Game.makeMaterial({ map: tex.thatch, color: 0xd8bc7e });
    box(crow, materials.beam, 0.14, 2.6, 0.14, 0, 1.3, 0);
    const crossbar = box(crow, materials.beam, 2.0, 0.11, 0.11, 0, 1.98, 0);
    crossbar.rotation.z = 0.045;
    // Torso: tapered shirt over a straw-stuffed belly.
    const torso = cylinder(crow, materials.shirt, 0.3, 0.42, 1.0, 8, 0, 1.58, 0);
    torso.scale.z = 0.72;
    const belly = new THREE.Mesh(new THREE.IcosahedronGeometry(0.4, 0), materials.shirt);
    belly.position.set(0, 1.28, 0.02);
    belly.scale.set(1, 0.85, 0.72);
    belly.castShadow = true;
    crow.add(belly);
    // Belt rope and straw spilling at the waist.
    const belt = new THREE.Mesh(new THREE.TorusGeometry(0.37, 0.045, 5, 10),
      materials.sackDark);
    belt.rotation.x = Math.PI / 2;
    belt.position.y = 1.14;
    belt.scale.z = 0.75;
    crow.add(belt);
    const waistStraw = new THREE.Mesh(new THREE.ConeGeometry(0.34, 0.4, 8), strawMat);
    waistStraw.rotation.x = Math.PI;
    waistStraw.position.y = 0.98;
    crow.add(waistStraw);
    // Sleeves along the crossbar, straw hands at the ends.
    [-1, 1].forEach(function (sx) {
      const sleeve = cylinder(crow, materials.shirt, 0.1, 0.14, 0.85, 6,
        sx * 0.62, 1.98 - sx * 0.045, 0);
      sleeve.rotation.z = Math.PI / 2 - sx * 0.045;
      const cuff = cylinder(crow, materials.sackDark, 0.12, 0.12, 0.14, 6,
        sx * 1.02, 1.98 - sx * 0.09, 0);
      cuff.rotation.z = Math.PI / 2;
      const hand = new THREE.Mesh(new THREE.IcosahedronGeometry(0.19, 0), strawMat);
      hand.position.set(sx * 1.16, 1.9 - sx * 0.09, 0);
      hand.scale.set(1.25, 0.8, 0.8);
      hand.castShadow = true;
      crow.add(hand);
      // Trouser legs hanging from the waist, boots at the bottom.
      const leg = cylinder(crow, materials.sackDark, 0.13, 0.16, 0.85, 6,
        sx * 0.2, 0.68, 0);
      leg.rotation.z = sx * 0.07;
      const boot = box(crow, materials.beam, 0.17, 0.13, 0.34, sx * 0.24, 0.2, 0.07);
      boot.rotation.z = sx * 0.07;
      const legStraw = new THREE.Mesh(new THREE.IcosahedronGeometry(0.13, 0), strawMat);
      legStraw.position.set(sx * 0.23, 0.3, 0);
      crow.add(legStraw);
    });
    // Head on a straw collar, hat with brim seated on top.
    const collar = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.34, 8), strawMat);
    collar.rotation.x = Math.PI;
    collar.position.y = 2.16;
    crow.add(collar);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.28, 8, 6), materials.sack);
    head.position.y = 2.44;
    head.scale.y = 1.08;
    head.castShadow = true;
    crow.add(head);
    const brim = cylinder(crow, strawMat, 0.5, 0.52, 0.05, 10, 0.03, 2.64, 0);
    brim.rotation.z = 0.1;
    const crown = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.36, 9), strawMat);
    crown.position.set(0.05, 2.82, 0);
    crown.rotation.z = 0.1;
    crown.castShadow = true;
    crow.add(crown);
    const hatBand = cylinder(crow, materials.sackDark, 0.31, 0.33, 0.09, 9, 0.04, 2.68, 0);
    hatBand.rotation.z = 0.1;
    group.add(crow);

    // Haystacks: banded cones on a skirted base with a top pole.
    [[-9.5, -3], [6, 7.2]].forEach(function (pos) {
      const wx = cx + pos[0] * Math.cos(rotY) - pos[1] * Math.sin(rotY);
      const wz = cz + pos[0] * Math.sin(rotY) + pos[1] * Math.cos(rotY);
      const baseY = heightAt(wx, wz);
      const stackGroup = new THREE.Group();
      stackGroup.position.set(pos[0], baseY, pos[1]);
      group.add(stackGroup);
      const hayMat = Game.makeMaterial({ map: tex.thatch, color: 0xd3b678 });
      const hayDark = Game.makeMaterial({ map: tex.thatch, color: 0xb89a5e });
      const skirtCone = new THREE.Mesh(new THREE.ConeGeometry(1.75, 0.7, 9), hayDark);
      skirtCone.position.y = 0.3;
      skirtCone.castShadow = true;
      skirtCone.receiveShadow = true;
      stackGroup.add(skirtCone);
      const cone = new THREE.Mesh(new THREE.ConeGeometry(1.5, 2.5, 9), hayMat);
      cone.position.y = 1.45;
      cone.rotation.y = Game.rng() * 3;
      cone.castShadow = true;
      cone.receiveShadow = true;
      stackGroup.add(cone);
      // Rope bands hugging the cone at three heights.
      [[0.85, 1.28], [1.5, 0.94], [2.1, 0.58]].forEach(function (band) {
        const ring = new THREE.Mesh(
          new THREE.TorusGeometry(band[1], 0.045, 5, 14), materials.sackDark);
        ring.rotation.x = Math.PI / 2;
        ring.position.y = band[0];
        stackGroup.add(ring);
      });
      cylinder(stackGroup, materials.beam, 0.05, 0.06, 0.8, 5, 0, 2.85, 0);
      const tuft = new THREE.Mesh(new THREE.IcosahedronGeometry(0.24, 0), hayMat);
      tuft.position.y = 3.22;
      tuft.scale.y = 0.75;
      stackGroup.add(tuft);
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
