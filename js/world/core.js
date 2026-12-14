// ------------------------------------------------------------------
// World core: terrain, sky, roads, pond, grass scatter, and the
// data-driven build that places every object from a map file.
// Individual models live in js/models/<name>.js (registered in
// js/models/registry.js); their textures in <name>.textures.js.
// Shared construction helpers are exposed to model files as Game.W.
//
// Layout (metres, player spawns at the south end of the road):
//   road runs roughly north (-z), curving gently
//   village around z = -30, pond to the east around (17, 4)
//   forest thickens towards the east/west edges, hills ring the map
// ------------------------------------------------------------------
(function () {
  "use strict";

  const P = Game.PALETTE;
  const tex = Game.textures;

  const POND = { x: 17, z: 4, radius: 5.5 };
  const VILLAGE = { x: -1, z: -31 };

  const HOUSES = [
    { x: -10.5, z: -25, rotY: 0.55, w: 6, d: 5, wallH: 3, roofH: 2.4, roof: "thatch", lit: true },
    { x: 7.5, z: -31, rotY: -0.45, w: 5.4, d: 4.6, wallH: 2.8, roofH: 2.2, roof: "shingles", lit: true },
    { x: -7, z: -38.5, rotY: 0.18, w: 7, d: 5.4, wallH: 3.2, roofH: 2.7, roof: "thatch", lit: false },
    { x: -13, z: -13, rotY: 0.95, w: 5.2, d: 4.4, wallH: 2.7, roofH: 2.1, roof: "thatch", lit: true },
    { x: 13.5, z: -37, rotY: -0.35, w: 5.8, d: 4.8, wallH: 2.9, roofH: 2.3, roof: "shingles", lit: true },
  ];

  // Landmarks trees/props should keep clear of: [x, z, radius]
  const AVOID = [
    [-16, -43, 8], [14.5, -19.5, 8], [-24, 2, 7], [-31, -27, 8],
    [-20, 24, 6.5], [23, 25, 12], [-5.2, -27.5, 4],
  ];

  // ---------------------------------------------------------------
  // Terrain shape. heightAt() is the single source of truth: the
  // terrain mesh, every prop, and the player's feet all use it.
  // ---------------------------------------------------------------
  function roadX(z) {
    return 4.5 * Math.sin(z * 0.028 + 0.6);
  }

  function heightAt(x, z) {
    // Rolling hills.
    let h =
      0.95 * Math.sin(x * 0.045 + 1.3) * Math.cos(z * 0.05) +
      0.55 * Math.sin(x * 0.11) * Math.sin(z * 0.09 + 2.0) +
      0.3 * Math.sin((x + z) * 0.16);

    // Flatten towards the road, which undulates gently on its own.
    const roadH = 0.6 * Math.sin(z * 0.045 + 0.5);
    const roadBlend = 1 - Game.smoothstep(2.5, 13, Math.abs(x - roadX(z)));
    h = Game.lerp(h, roadH, roadBlend * 0.92);

    // Flatten the village ground.
    const villageDist = Math.hypot(x - VILLAGE.x, z - VILLAGE.z);
    const villageBlend = 1 - Game.smoothstep(8, 21, villageDist);
    h = Game.lerp(h, -0.45, villageBlend * 0.9);

    // Scoop out the pond.
    const pondDist = Math.hypot(x - POND.x, z - POND.z);
    const pondBlend = 1 - Game.smoothstep(POND.radius * 0.7, POND.radius + 3.5, pondDist);
    h = Game.lerp(h, -0.55, pondBlend);

    // Hills rise at the edges to close the world in.
    const edge = Math.max(Math.abs(x), Math.abs(z));
    if (edge > 43) {
      const t = (edge - 43) / 10;
      h += t * t * 3.4;
    }
    return h;
  }

  // ---------------------------------------------------------------
  // Small construction helpers
  // ---------------------------------------------------------------
  function clonedTexture(texture, repeatX, repeatY) {
    const t = texture.clone();
    t.needsUpdate = true;
    t.repeat.set(repeatX, repeatY);
    return t;
  }

  function box(parent, material, w, h, d, x, y, z, rotY) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
    mesh.position.set(x, y, z);
    if (rotY) mesh.rotation.y = rotY;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  }

  function cylinder(parent, material, rTop, rBottom, h, sides, x, y, z) {
    const mesh = new THREE.Mesh(
      new THREE.CylinderGeometry(rTop, rBottom, h, sides),
      material
    );
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  }

  // Triangular prism (ridge along z) for roofs.
  function prismGeometry(w, h, d, ridgeOffset) {
    const hw = w / 2, hd = d / 2;
    const ridge = ridgeOffset || 0;
    const lf = [-hw, 0, hd], lb = [-hw, 0, -hd];
    const rf = [hw, 0, hd], rb = [hw, 0, -hd];
    const tf = [ridge, h, hd], tb = [ridge, h, -hd];
    const positions = [];
    const uvs = [];
    function quad(a, b, c, e) {
      positions.push(...a, ...b, ...c, ...a, ...c, ...e);
      const u = d / 2.2;
      uvs.push(0, 0, 0, 1.4, u, 1.4, 0, 0, u, 1.4, u, 0);
    }
    quad(lf, tf, tb, lb); // left slope
    quad(rb, tb, tf, rf); // right slope
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
    geo.computeVertexNormals();
    return geo;
  }

  // ---------------------------------------------------------------
  // Build
  // ---------------------------------------------------------------
  const colliders = []; // {type:"circle",x,z,r} | {type:"box",x,z,hw,hd,rotY}
  const lanternLights = []; // {light, base, mesh, flicker} — driven by time.js
  const windowMaterials = []; // lit-window materials, dimmed by day
  const cloudMaterials = []; // tinted by time of day
  const smokeMaterials = [];
  let skyUniforms = null;
  let campfireParticles = [];
  const FIRE_HOT = new THREE.Color(0xffd27a);
  const FIRE_MID = new THREE.Color(0xff8a30);
  const FIRE_COOL = new THREE.Color(0xc33d12);
  const boats = []; // {boat, baseY} — bobbed in update()
  const smokeParticles = [];
  const clouds = [];
  const birds = [];
  let waterTexture = null;

  const materials = {};
  function buildMaterials() {
    materials.plaster = Game.makeMaterial({ map: clonedTexture(tex.plaster, 2, 1), color: 0xcac2ae });
    materials.gable = Game.makeMaterial({
      map: clonedTexture(tex.plaster, 0.3, 0.3),
      side: THREE.DoubleSide,
    });
    materials.stone = Game.makeMaterial({ map: clonedTexture(tex.stone, 2, 1) });
    materials.wood = Game.makeMaterial({ map: tex.woodPlanks });
    materials.woodDark = Game.makeMaterial({ map: tex.woodPlanks, color: 0x9a7f63 });
    materials.beam = Game.makeMaterial({ map: tex.woodPlanks, color: 0x6b543a });
    materials.thatch = Game.makeMaterial({ map: tex.thatch, side: THREE.DoubleSide });
    materials.shingles = Game.makeMaterial({ map: tex.shingles, side: THREE.DoubleSide });
    materials.bark = Game.makeMaterial({ map: clonedTexture(tex.bark, 2, 2) });
    materials.rock = Game.makeMaterial({ map: tex.rockFace });
    materials.rockDark = Game.makeMaterial({ map: tex.rockFace, color: 0x9d968c });
    materials.standingStone = Game.makeMaterial({
      map: clonedTexture(tex.rockFace, 1, 2.5), color: 0xb8b0a2,
    });
    materials.canvas = Game.makeMaterial({ map: tex.canvas, side: THREE.DoubleSide });
    materials.sack = Game.makeMaterial({ map: tex.canvas, color: 0xc4b294 });
    materials.sackDark = Game.makeMaterial({ map: tex.canvas, color: 0xa8946e });
    materials.cheese = Game.makeMaterial({ map: tex.plaster, color: 0xd9b45c });
    materials.pumpkin = Game.makeMaterial({ map: tex.plaster, color: 0xb06a35 });
    materials.shirt = Game.makeMaterial({ map: tex.canvas, color: 0x75828e });
    materials.foliage = [0x354d36, 0x3f5a3c, 0x304434, 0x476040, 0x3a513a].map(
      function (color) {
        return Game.makeMaterial({ map: clonedTexture(tex.leaves, 3, 2), color: color });
      }
    );
    materials.pine = [0x273f2e, 0x2f4734, 0x23392a].map(function (color) {
      return Game.makeMaterial({ map: clonedTexture(tex.leaves, 4, 2), color: color });
    });
  }

  function buildSky(scene) {
    const sky = new THREE.Mesh(
      new THREE.SphereGeometry(230, 18, 12),
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        fog: false,
        uniforms: {
          horizon: { value: new THREE.Color(Game.CONFIG.skyHorizon) },
          zenith: { value: new THREE.Color(Game.CONFIG.skyZenith) },
        },
        vertexShader:
          "varying vec3 vPos; void main(){ vPos = position;" +
          " gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
        fragmentShader:
          "varying vec3 vPos; uniform vec3 horizon; uniform vec3 zenith;" +
          " void main(){ float t = clamp(normalize(vPos).y * 1.05 + 0.28, 0.0, 1.0);" +
          " vec3 col = mix(horizon, zenith, pow(t, 0.75));" +
          " gl_FragColor = vec4(pow(col, vec3(0.4545)), 1.0); }",
      })
    );
    scene.add(sky);
    skyUniforms = sky.material.uniforms;

    // Low, flat, overcast cloud blobs drifting slowly.
    const cloudMat = Game.makeMaterial({ map: tex.cloud, color: 0xc3cbc6, snap: false });
    const cloudMatDark = Game.makeMaterial({ map: tex.cloud, color: 0x9faba4, snap: false });
    cloudMaterials.push(
      { material: cloudMat, day: new THREE.Color(0xc3cbc6) },
      { material: cloudMatDark, day: new THREE.Color(0xa9b4ae) }
    );
    for (let i = 0; i < 24; i++) {
      const cloud = new THREE.Group();
      const blobs = 3 + Math.floor(Game.rng() * 4);
      for (let b = 0; b < blobs; b++) {
        const blob = new THREE.Mesh(
          new THREE.IcosahedronGeometry(Game.rand(3.5, 7), 0),
          Game.rng() < 0.5 ? cloudMat : cloudMatDark
        );
        blob.position.set(b * Game.rand(3, 5) - blobs * 2, Game.rand(-0.6, 0.6), Game.rand(-2, 2));
        blob.scale.y = 0.32;
        cloud.add(blob);
      }
      cloud.position.set(Game.rand(-110, 110), Game.rand(30, 50), Game.rand(-110, 80));
      cloud.userData.speed = Game.rand(0.3, 0.85);
      scene.add(cloud);
      clouds.push(cloud);
    }

    // A few distant birds circling — two triangles and a flap.
    const birdMat = new THREE.MeshBasicMaterial({ color: 0x2e3833, side: THREE.DoubleSide });
    for (let i = 0; i < 5; i++) {
      const bird = new THREE.Group();
      const wingGeo = new THREE.BufferGeometry();
      wingGeo.setAttribute(
        "position",
        new THREE.Float32BufferAttribute([0, 0, 0, 1.1, 0, 0.28, 1.1, 0, -0.28], 3)
      );
      wingGeo.computeVertexNormals();
      const left = new THREE.Mesh(wingGeo, birdMat);
      const right = new THREE.Mesh(wingGeo, birdMat);
      right.scale.x = -1;
      bird.add(left, right);
      bird.userData = {
        left: left,
        right: right,
        angle: Game.rng() * Math.PI * 2,
        radius: Game.rand(26, 44),
        height: Game.rand(24, 32),
        speed: Game.rand(0.03, 0.055),
        phase: Game.rng() * Math.PI * 2,
      };
      scene.add(bird);
      birds.push(bird);
    }
  }

  function buildTerrain(scene) {
    const size = 116;
    const segments = 96;
    const geo = new THREE.PlaneGeometry(size, size, segments, segments);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position;
    const colors = [];
    const deep = new THREE.Color(0x334a36);
    const meadow = new THREE.Color(0x4f6244);
    const dry = new THREE.Color(0x676a4e);
    const earth = new THREE.Color(0x7d6f55);
    const c = new THREE.Color();

    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const h = heightAt(x, z);
      pos.setY(i, h);

      // Smooth large-scale variation only. Per-vertex random noise
      // here read as glitching/checkerboard facets on the ground.
      const n =
        0.5 +
        0.32 * Math.sin(x * 0.32 + z * 0.21) * Math.cos(z * 0.27 - x * 0.13) +
        0.18 * Math.sin(x * 0.09 - z * 0.14 + 1.7);
      c.copy(deep).lerp(meadow, Game.clamp(n, 0, 1));
      if (h > 1.6) c.lerp(dry, Game.clamp((h - 1.6) / 3, 0, 0.7));
      const roadDist = Math.abs(x - roadX(z));
      if (roadDist < 4.2) c.lerp(earth, (1 - roadDist / 4.2) * 0.55);
      const pondDist = Math.hypot(x - POND.x, z - POND.z);
      if (pondDist < POND.radius + 2) c.lerp(earth, 0.45);
      colors.push(c.r, c.g, c.b);
    }
    geo.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
    geo.computeVertexNormals();

    const terrain = new THREE.Mesh(
      geo,
      Game.makeMaterial({
        map: clonedTexture(tex.grass, 30, 30),
        vertexColors: true,
        // No vertex snap on the ground: snapping big terrain
        // triangles opens visible cracks between facets.
        snap: false,
      })
    );
    terrain.receiveShadow = true;
    scene.add(terrain);

    // Ground continuing out to the horizon under the fog.
    const outer = new THREE.Mesh(
      new THREE.CircleGeometry(230, 36),
      Game.makeMaterial({ map: clonedTexture(tex.grass, 70, 70), color: 0x5d7057, snap: false })
    );
    outer.rotation.x = -Math.PI / 2;
    outer.position.y = -0.4;
    scene.add(outer);

    // Distant hill silhouettes dissolving into fog.
    const hillMat = Game.makeMaterial({ map: clonedTexture(tex.grass, 6, 3), color: 0x5f7268, snap: false });
    const hillMatFar = Game.makeMaterial({ map: clonedTexture(tex.grass, 6, 3), color: P.fadedBlue, snap: false });
    for (let i = 0; i < 14; i++) {
      const angle = (i / 14) * Math.PI * 2 + Game.rand(-0.12, 0.12);
      const dist = Game.rand(92, 128);
      const hill = new THREE.Mesh(
        new THREE.ConeGeometry(Game.rand(24, 42), Game.rand(16, 30), 6),
        i % 2 ? hillMat : hillMatFar
      );
      hill.position.set(Math.cos(angle) * dist, Game.rand(2, 5), Math.sin(angle) * dist);
      hill.rotation.y = Game.rng() * Math.PI;
      scene.add(hill);
    }
  }

  function buildRoad(scene) {
    // A ribbon following the road curve, edges slightly irregular.
    const positions = [];
    const uvs = [];
    const indices = [];
    const steps = 110;
    const zStart = 52;
    const zEnd = -46;
    for (let i = 0; i <= steps; i++) {
      const z = Game.lerp(zStart, zEnd, i / steps);
      const cx = roadX(z);
      const halfWidth = 2.3 + 0.28 * Math.sin(z * 0.55) + Game.rand(-0.08, 0.08);
      const lx = cx - halfWidth;
      const rx = cx + halfWidth;
      positions.push(lx, heightAt(lx, z) + 0.06, z);
      positions.push(rx, heightAt(rx, z) + 0.06, z);
      const v = (zStart - z) / 4.2;
      uvs.push(0, v, 1, v);
      if (i < steps) {
        const a = i * 2;
        indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();

    const road = new THREE.Mesh(
      geo,
      Game.makeMaterial({
        map: tex.dirtRoad,
        color: 0xbdb2a0,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        snap: false,
      })
    );
    road.receiveShadow = true;
    scene.add(road);

    // A worn dirt patch where the road meets the village.
    const patch = new THREE.Mesh(
      new THREE.CircleGeometry(9.5, 9),
      Game.makeMaterial({ map: clonedTexture(tex.dirtRoad, 4, 4), polygonOffset: true, polygonOffsetFactor: -2, snap: false })
    );
    patch.rotation.x = -Math.PI / 2;
    patch.rotation.z = 0.4;
    patch.position.set(VILLAGE.x, heightAt(VILLAGE.x, VILLAGE.z) + 0.055, VILLAGE.z);
    patch.receiveShadow = true;
    scene.add(patch);
  }

  function buildPond(scene) {
    waterTexture = clonedTexture(tex.water, 3, 3);
    const water = new THREE.Mesh(
      new THREE.CircleGeometry(POND.radius, 11),
      Game.makeMaterial({
        map: waterTexture,
        color: 0xb9c8c9,
        roughness: 0.55,
        snap: false,
      })
    );
    water.rotation.x = -Math.PI / 2;
    water.position.set(POND.x, -0.16, POND.z);
    scene.add(water);

    // Lily pads.
    const padMat = Game.makeMaterial({ map: tex.leaves, color: 0x4d6b45 });
    for (let i = 0; i < 6; i++) {
      const pad = new THREE.Mesh(new THREE.CircleGeometry(Game.rand(0.28, 0.5), 7), padMat);
      pad.rotation.x = -Math.PI / 2;
      const a = Game.rng() * Math.PI * 2;
      const r = Game.rng() * (POND.radius - 1.4);
      pad.position.set(POND.x + Math.cos(a) * r, -0.13, POND.z + Math.sin(a) * r);
      scene.add(pad);
    }
  }

  function addSmoke(scene, x, y, z) {
    for (let i = 0; i < 14; i++) {
      const material = new THREE.SpriteMaterial({
        map: tex.smoke,
        color: 0xc9cfc9,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
      smokeMaterials.push(material);
      const sprite = new THREE.Sprite(material);
      sprite.userData = {
        origin: new THREE.Vector3(x, y, z),
        age: Game.rng(), // 0..1 through its life
        speed: Game.rand(0.055, 0.085),
        drift: Game.rand(0.6, 1.1),
        wobble: Game.rng() * Math.PI * 2,
      };
      scene.add(sprite);
      smokeParticles.push(sprite);
    }
  }

  function clearOfWorld(x, z, roadClearance) {
    if (Math.abs(x - roadX(z)) < roadClearance) return false;
    if (Math.hypot(x - POND.x, z - POND.z) < POND.radius + 2.2) return false;
    for (const house of HOUSES) {
      if (Math.hypot(x - house.x, z - house.z) < 8.5) return false;
    }
    if (Math.hypot(x - VILLAGE.x, z - VILLAGE.z) < 7) return false;
    for (const spot of AVOID) {
      if (Math.hypot(x - spot[0], z - spot[1]) < spot[2]) return false;
    }
    return true;
  }

  function buildGrassTufts(scene) {
    // Two crossed quads, instanced a few hundred times.
    const geo = new THREE.BufferGeometry();
    const positions = [
      -0.5, 0, 0, 0.5, 0, 0, 0.5, 1, 0, -0.5, 1, 0,
      0, 0, -0.5, 0, 0, 0.5, 0, 1, 0.5, 0, 1, -0.5,
    ];
    const uvs = [0, 0, 1, 0, 1, 1, 0, 1, 0, 0, 1, 0, 1, 1, 0, 1];
    const normals = [];
    for (let i = 0; i < 8; i++) normals.push(0, 1, 0);
    geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
    geo.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
    geo.setIndex([0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7]);

    const material = Game.makeMaterial({
      map: tex.grassBlades,
      alphaTest: 0.45,
      side: THREE.DoubleSide,
      snap: false,
    });
    const count = Game.CONFIG.grassTuftCount;
    const tufts = new THREE.InstancedMesh(geo, material, count);
    const matrix = new THREE.Matrix4();
    const quaternion = new THREE.Quaternion();
    const euler = new THREE.Euler();
    const color = new THREE.Color();
    let placed = 0;
    let attempts = 0;
    while (placed < count && attempts < count * 8) {
      attempts++;
      let x, z;
      if (placed % 9 === 0) {
        // Reeds around the pond.
        const a = Game.rng() * Math.PI * 2;
        const r = POND.radius + Game.rand(0.1, 1.1);
        x = POND.x + Math.cos(a) * r;
        z = POND.z + Math.sin(a) * r;
      } else {
        x = Game.rand(-47, 47);
        z = Game.rand(-47, 47);
        if (Math.abs(x - roadX(z)) < 2.7) continue;
        if (Math.hypot(x - POND.x, z - POND.z) < POND.radius - 0.4) continue;
      }
      const s = Game.rand(0.38, 0.72);
      euler.set(0, Game.rng() * Math.PI, 0);
      quaternion.setFromEuler(euler);
      matrix.compose(
        new THREE.Vector3(x, heightAt(x, z) - 0.03, z),
        quaternion,
        new THREE.Vector3(s, s * Game.rand(0.8, 1.3), s)
      );
      tufts.setMatrixAt(placed, matrix);
      color.setHSL(0.26 + Game.rand(-0.03, 0.03), 0.27, Game.rand(0.38, 0.54));
      tufts.setColorAt(placed, color);
      placed++;
    }
    tufts.count = placed;
    scene.add(tufts);
  }

  function buildPath(scene, points, width) {
    if (!points || points.length < 2) return null;
    const curve = new THREE.CatmullRomCurve3(
      points.map(function (p) { return new THREE.Vector3(p[0], 0, p[1]); })
    );
    const samples = 42;
    const positions = [];
    const uvs = [];
    const indices = [];
    let distance = 0;
    let prev = null;
    for (let i = 0; i <= samples; i++) {
      const t = i / samples;
      const point = curve.getPoint(t);
      const tangent = curve.getTangent(t);
      const nx = -tangent.z;
      const nz = tangent.x;
      const taper = Math.min(1, Math.min(t, 1 - t) * 6 + 0.25);
      const half = (width / 2) * taper;
      const lx = point.x + nx * half;
      const lz = point.z + nz * half;
      const rx = point.x - nx * half;
      const rz = point.z - nz * half;
      if (prev) distance += Math.hypot(point.x - prev.x, point.z - prev.z);
      prev = point;
      positions.push(lx, heightAt(lx, lz) + 0.055, lz);
      positions.push(rx, heightAt(rx, rz) + 0.055, rz);
      uvs.push(0, distance / 3, 1, distance / 3);
      if (i < samples) {
        const a = i * 2;
        indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    const path = new THREE.Mesh(
      geo,
      Game.makeMaterial({
        map: tex.dirtRoad,
        color: 0xbfb29c,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        snap: false,
      })
    );
    path.receiveShadow = true;
    scene.add(path);
    return path;
  }

  function buildPaths(scene, paths) {
    (paths || []).forEach(function (path, index) {
      const mesh = buildPath(scene, path.points, path.width || 2.2);
      if (mesh) mesh.userData.pathIndex = index; // editor picking
    });
  }

  // ---------------------------------------------------------------
  // Extra buildings and landmarks
  // ---------------------------------------------------------------
  // Shared construction context for model files (js/models/*.js).
  Game.W = {
    box: box,
    cylinder: cylinder,
    prismGeometry: prismGeometry,
    clonedTexture: clonedTexture,
    materials: materials,
    heightAt: heightAt,
    roadX: roadX,
    pond: POND,
    slowAreas: [], // set from map data in build()
    colliders: colliders,
    lanternLights: lanternLights,
    windowMaterials: windowMaterials,
    campfireParticles: campfireParticles,
    boats: boats,
    addSmoke: addSmoke,
    editorMode: false, // editor sets this: no chimney smoke sprites
    // Rotate a local (dx, dz) offset by rotY (for colliders).
    rotOffset: function (dx, dz, rotY) {
      const c = Math.cos(rotY), s = Math.sin(rotY);
      return [dx * c + dz * s, -dx * s + dz * c];
    },
  };

  // ---------------------------------------------------------------
  Game.world = {
    heightAt: heightAt,
    roadX: roadX,
    colliders: colliders,
    lanternLights: lanternLights,
    windowMaterials: windowMaterials,
    cloudMaterials: cloudMaterials,
    smokeMaterials: smokeMaterials,
    get skyUniforms() { return skyUniforms; },

    // Dev hooks: model lab + editor + one-off map generation.
    dev: {
      buildMaterials: buildMaterials,
      materials: function () { return materials; },
      clearOfWorld: clearOfWorld,
      HOUSES: HOUSES,
      AVOID: AVOID,
      POND: POND,
      buildSky: buildSky,
      buildTerrain: buildTerrain,
      buildRoad: buildRoad,
      buildPond: buildPond,
      buildPaths: buildPaths,
      buildGrassTufts: buildGrassTufts,
    },
    spawn: { x: roadX(40), z: 40, yaw: 0 }, // facing north, down the road

    // Build the world from map data (see docs/map-format.md).
    // Terrain/roads/pond/sky are engine features; every placed
    // object comes from map.objects via the model registry.
    build: function (scene, map) {
      map = map || Game.maps.prototype;
      if (map.spawn) Game.world.spawn = map.spawn;
      Game.world.slowAreas = map.slowAreas || [];
      buildMaterials();
      buildSky(scene);
      buildTerrain(scene);
      buildRoad(scene);
      buildPond(scene);
      buildPaths(scene, map.paths);
      (map.objects || []).forEach(function (obj) {
        Game.buildModel(scene, obj);
      });
      buildGrassTufts(scene);
    },

    update: function (dt, t) {
      if (waterTexture) {
        waterTexture.offset.x = (t * 0.008) % 1;
        waterTexture.offset.y = (t * 0.005) % 1;
      }
      clouds.forEach(function (cloud) {
        cloud.position.x += dt * (cloud.userData.speed || 0.55);
        if (cloud.position.x > 130) cloud.position.x = -130;
      });
      birds.forEach(function (bird) {
        const u = bird.userData;
        u.angle += dt * u.speed;
        bird.position.set(
          Math.cos(u.angle) * u.radius,
          u.height + Math.sin(t * 0.7 + u.phase) * 1.2,
          -8 + Math.sin(u.angle) * u.radius
        );
        bird.rotation.y = -u.angle;
        const flap = Math.sin(t * 7 + u.phase) * 0.55;
        u.left.rotation.z = flap;
        u.right.rotation.z = -flap;
      });
      campfireParticles.forEach(function (sprite) {
        const u = sprite.userData;
        u.age += dt / u.life;
        if (u.age > 1) {
          u.age -= 1;
          u.angle = Game.rng() * Math.PI * 2;
          u.radius = u.kind === "flame" ? Game.rand(0, 0.3) : Game.rand(0, 0.18);
        }
        const a = u.age;
        const sway = Math.sin(t * 6.5 + u.phase) * 0.07 * a;
        if (u.kind === "flame") {
          const r = u.radius * (1 - a * 0.75);
          sprite.position.set(
            Math.cos(u.angle + a * 2.2) * r + sway,
            0.24 + a * 1.02,
            Math.sin(u.angle + a * 2.2) * r
          );
          const s = (0.4 * (1 - a) + 0.09) * (1 + Math.sin(t * 13 + u.phase) * 0.12);
          sprite.scale.set(s, s * 1.55, 1);
          if (a < 0.35) {
            sprite.material.color.copy(FIRE_HOT).lerp(FIRE_MID, a / 0.35);
          } else {
            sprite.material.color.copy(FIRE_MID).lerp(FIRE_COOL, (a - 0.35) / 0.65);
          }
          sprite.material.opacity = 0.4 * Math.sin(Math.PI * Math.min(a * 1.25, 1));
        } else if (u.kind === "ember") {
          sprite.position.set(
            Math.cos(u.angle) * u.radius + sway * 2.4 + a * 0.35,
            0.4 + a * 1.9,
            Math.sin(u.angle) * u.radius + Math.cos(t * 5 + u.phase) * 0.06 * a
          );
          const s = 0.055 * (1 - a * 0.6);
          sprite.scale.set(s, s, 1);
          sprite.material.color.copy(FIRE_MID);
          sprite.material.opacity = 0.9 * (1 - a) * (0.6 + 0.4 * Math.sin(t * 17 + u.phase));
        } else {
          sprite.position.set(sway * 2 + a * 0.8, 1.15 + a * 2.4, Math.cos(t * 2 + u.phase) * 0.1 * a);
          const s = 0.5 + a * 1.15;
          sprite.scale.set(s, s, 1);
          sprite.material.color.setHex(0x8d968f);
          sprite.material.opacity = 0.15 * Math.sin(Math.PI * a);
        }
      });
      boats.forEach(function (entry, i) {
        entry.boat.position.y = entry.baseY + Math.sin(t * 0.9 + i * 1.7) * 0.035;
        entry.boat.rotation.z = Math.sin(t * 0.7 + i) * 0.025;
      });
      smokeParticles.forEach(function (sprite) {
        const u = sprite.userData;
        u.age += dt * u.speed;
        if (u.age > 1) u.age -= 1;
        const a = u.age;
        sprite.position.set(
          u.origin.x + a * 3.2 * u.drift + Math.sin(t * 0.9 + u.wobble) * 0.25 * a,
          u.origin.y + a * 4.6,
          u.origin.z + a * 0.9
        );
        const scale = 0.55 + a * 1.9;
        sprite.scale.set(scale, scale, 1);
        sprite.material.opacity = 0.2 * Math.sin(Math.PI * Math.min(a * 1.15, 1));
      });
    },
  };
})();
