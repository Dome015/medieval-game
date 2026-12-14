// ------------------------------------------------------------------
// The world around the models: terrain, sky, pond, grass, the far
// tree line, crows, smoke and fire.
//
// Layout (metres, player spawns at the south end of the road):
//   road runs roughly north (-z), curving gently
//   village around z = -30, pond to the east around (17, 4)
//   hills ring the map; the road leaves through a gap at each end
//
// Roads, mud and contact shadows are not geometry. They are painted
// into one "ground map" that the terrain shader reads, so nothing
// ever lies on top of the ground fighting it for the same pixels.
// ------------------------------------------------------------------
(function () {
  "use strict";

  const U = Game.uniforms;
  const POND = { x: 17, z: 4, radius: 5.5 };
  const WATER_Y = -0.16;
  const VILLAGE = { x: -1, z: -31 };
  const smoothstep = Game.smoothstep, lerp = Game.lerp, clamp = Game.clamp;

  // ---------------------------------------------------------------
  // Terrain shape. heightAt() is the single source of truth: the
  // terrain mesh, every prop, and the player's feet all use it.
  // ---------------------------------------------------------------
  function roadX(z) {
    return 4.5 * Math.sin(z * 0.028 + 0.6);
  }

  function heightAt(x, z) {
    let h =
      0.95 * Math.sin(x * 0.045 + 1.3) * Math.cos(z * 0.05) +
      0.55 * Math.sin(x * 0.11) * Math.sin(z * 0.09 + 2.0) +
      0.3 * Math.sin((x + z) * 0.16);

    // Flatten towards the road, which undulates gently on its own.
    const roadDist = Math.abs(x - roadX(z));
    const roadH = 0.6 * Math.sin(z * 0.045 + 0.5);
    h = lerp(h, roadH, (1 - smoothstep(2.5, 13, roadDist)) * 0.92);

    // Flatten the village ground.
    const villageDist = Math.hypot(x - VILLAGE.x, z - VILLAGE.z);
    h = lerp(h, -0.45, (1 - smoothstep(8, 21, villageDist)) * 0.9);

    // The pond: a level bank all the way round, then the basin, so
    // the water's edge is always where the ground dips under it.
    const pondDist = Math.hypot(x - POND.x, z - POND.z);
    h = lerp(h, 0.04, 1 - smoothstep(POND.radius + 1.2, POND.radius + 6, pondDist));
    h -= 0.95 * (1 - smoothstep(POND.radius * 0.45, POND.radius + 1, pondDist));

    // Hills close the world in, except where the road leaves.
    const edge = Math.pow(x * x * x * x + z * z * z * z, 0.25);
    if (edge > 45) {
      const rise = smoothstep(45, 92, edge) *
        (9 + 4 * Math.sin(x * 0.06 + 1) * Math.cos(z * 0.05) + 2 * Math.sin(x * 0.13 - z * 0.09));
      h += rise * lerp(0.1, 1, smoothstep(5, 26, roadDist));
    }
    return h;
  }

  // ---------------------------------------------------------------
  // Ground map. Red = dirt, green = mud, blue = shadow; 8 px per
  // metre. The terrain shader turns red and green into hard, ragged
  // edges by comparing them with a noise texture.
  // ---------------------------------------------------------------
  const MAP_SIZE = 1024, MAP_METRES = 128, PX = MAP_SIZE / MAP_METRES;
  let groundCanvas = null, groundTexture = null, groundData = null;

  function channel(kind, value) {
    const v = Math.round(clamp(value, 0, 1) * 255);
    return kind === "dirt" ? "rgb(" + v + ",0,0)"
      : kind === "mud" ? "rgb(0," + v + ",0)" : "rgb(0,0," + v + ")";
  }

  function strokeSoft(ctx, kind, points, width, soft, value) {
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    const steps = 6;
    for (let i = 1; i <= steps; i++) {
      ctx.lineWidth = Math.max(0.5, (width + soft * (1 - 2 * i / steps)) * PX);
      ctx.strokeStyle = channel(kind, value * i / steps);
      ctx.beginPath();
      points.forEach(function (p, j) {
        const px = (p[0] + MAP_METRES / 2) * PX, pz = (p[1] + MAP_METRES / 2) * PX;
        if (j) ctx.lineTo(px, pz); else ctx.moveTo(px, pz);
      });
      ctx.stroke();
    }
  }

  function markSoft(ctx, m) {
    ctx.save();
    ctx.translate((m.x + MAP_METRES / 2) * PX, (m.z + MAP_METRES / 2) * PX);
    ctx.rotate(-m.rotY);
    const steps = 9;
    for (let i = 1; i <= steps; i++) {
      const grow = m.soft * (1 - i / steps);
      const hw = (m.hw + grow) * PX, hd = (m.hd + grow) * PX;
      ctx.fillStyle = channel(m.kind, m.strength * i / steps);
      ctx.beginPath();
      if (m.round) ctx.ellipse(0, 0, hw, hd, 0, 0, Math.PI * 2);
      else ctx.rect(-hw, -hd, hw * 2, hd * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function pathPoints(path) {
    const curve = new THREE.CatmullRomCurve3(path.points.map(function (p) {
      return new THREE.Vector3(p[0], 0, p[1]);
    }));
    return curve.getPoints(40).map(function (p) { return [p.x, p.z]; });
  }

  function offsetLine(points, offset) {
    return points.map(function (p, i) {
      const a = points[Math.max(0, i - 1)], b = points[Math.min(points.length - 1, i + 1)];
      const dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1;
      return [p[0] - dz / l * offset, p[1] + dx / l * offset];
    });
  }

  function paintGround(paths) {
    if (!groundCanvas) {
      groundCanvas = document.createElement("canvas");
      groundCanvas.width = groundCanvas.height = MAP_SIZE;
      groundTexture = new THREE.CanvasTexture(groundCanvas);
      groundTexture.flipY = false;
      groundTexture.generateMipmaps = false;
      groundTexture.minFilter = groundTexture.magFilter = THREE.LinearFilter;
      groundTexture.colorSpace = THREE.NoColorSpace;
    }
    const ctx = groundCanvas.getContext("2d", { willReadFrequently: true });
    ctx.globalCompositeOperation = "source-over";
    ctx.fillStyle = "#000";
    ctx.fillRect(0, 0, MAP_SIZE, MAP_SIZE);
    // "lighten" keeps the stronger mark per channel, so overlaps
    // never pile up and the three layers stay independent.
    ctx.globalCompositeOperation = "lighten";

    const road = [];
    for (let z = 66; z >= -66; z -= 1) road.push([roadX(z), z]);
    strokeSoft(ctx, "dirt", road, 4.1, 1.7, 1);
    [-0.82, 0.82].forEach(function (off) { // cart ruts
      strokeSoft(ctx, "mud", offsetLine(road, off), 0.34, 0.5, 0.86);
    });
    // Trodden village green.
    markSoft(ctx, {
      kind: "dirt", x: VILLAGE.x, z: VILLAGE.z, hw: 7, hd: 7.5, rotY: 0,
      soft: 5, strength: 0.85, round: true,
    });
    markSoft(ctx, { // pond bank
      kind: "mud", x: POND.x, z: POND.z, hw: POND.radius + 0.2, hd: POND.radius + 0.2, rotY: 0,
      soft: 1.8, strength: 1, round: true,
    });
    (paths || []).forEach(function (path) {
      if (!path.points || path.points.length < 2) return;
      const points = pathPoints(path), width = path.width || 2.2;
      strokeSoft(ctx, "dirt", points, width * 0.8, width * 0.55, 0.95);
      strokeSoft(ctx, "mud", points, width * 0.16, width * 0.3, 0.6);
    });
    Game.placed.marks.forEach(function (m) { markSoft(ctx, m); });
    groundData = ctx.getImageData(0, 0, MAP_SIZE, MAP_SIZE).data;
    groundTexture.needsUpdate = true;
  }

  function groundAt(x, z, layer) { // layer 0 dirt, 1 mud, 2 shade
    const px = clamp(Math.floor((x + MAP_METRES / 2) * PX), 0, MAP_SIZE - 1);
    const pz = clamp(Math.floor((z + MAP_METRES / 2) * PX), 0, MAP_SIZE - 1);
    return groundData ? groundData[(pz * MAP_SIZE + px) * 4 + layer] / 255 : 0;
  }

  // Random clumps, evenly spread over 0..1, for ragged edges.
  function edgeNoise() {
    const n = 64, raw = [];
    Game.withSeed(77, function () {
      const coarse = [];
      for (let i = 0; i < 256; i++) coarse.push(Game.rng());
      for (let i = 0; i < n * n; i++) {
        const x = i % n, y = Math.floor(i / n);
        raw.push([coarse[(x >> 2) + (y >> 2) * 16] * 0.55 + Game.rng() * 0.45, i]);
      }
    });
    raw.sort(function (a, b) { return a[0] - b[0]; });
    const data = new Uint8Array(n * n * 4);
    raw.forEach(function (r, rank) {
      data.fill(Math.floor(rank / raw.length * 254) + 1, r[1] * 4, r[1] * 4 + 4);
    });
    const t = new THREE.DataTexture(data, n, n);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.magFilter = THREE.NearestFilter;
    t.minFilter = THREE.NearestMipmapNearestFilter;
    t.generateMipmaps = true;
    t.needsUpdate = true;
    return t;
  }

  function buildTerrain(scene) {
    if (!groundTexture) paintGround([]);
    // One-metre cells where the player walks, stretching outwards.
    const n = 150, half = n / 2, inner = 58, reach = 180;
    const coord = [];
    for (let i = 0; i <= n; i++) {
      const u = (i - half) / half, a = Math.abs(u), k = 0.77;
      const d = a < k ? (a / k) * inner
        : inner + (reach - inner) * Math.pow((a - k) / (1 - k), 1.7) +
          (a - k) / k * inner * (1 - (a - k) / (1 - k));
      coord.push(Math.sign(u) * d);
    }
    const p = [], nor = [], col = [], index = [];
    const normal = new THREE.Vector3();
    for (let j = 0; j <= n; j++) {
      for (let i = 0; i <= n; i++) {
        const x = coord[i], z = coord[j], e = 0.6;
        p.push(x, heightAt(x, z), z);
        normal.set(heightAt(x - e, z) - heightAt(x + e, z), 2 * e,
          heightAt(x, z - e) - heightAt(x, z + e)).normalize();
        nor.push(normal.x, normal.y, normal.z);
        // Broad patches, so the repeating texture never reads as tiles.
        const v = 0.93 + 0.13 * Math.sin(x * 0.31 + z * 0.19) * Math.cos(z * 0.27 - x * 0.12) +
          0.1 * Math.sin(x * 0.09 - z * 0.13 + 1.7);
        col.push(v, v * (0.99 + 0.03 * Math.sin(x * 0.17 + z * 0.1)), v);
        if (i < n && j < n) {
          const a = j * (n + 1) + i, b = a + 1, c = a + n + 1, d = c + 1;
          if ((i + j) % 2) index.push(a, c, b, b, c, d);
          else index.push(a, c, d, a, d, b);
        }
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(p, 3));
    geo.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
    geo.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
    geo.setIndex(index);

    const g = Game.glsl;
    const terrain = new THREE.Mesh(geo, new THREE.ShaderMaterial({
      vertexColors: true,
      uniforms: Object.assign({
        uGround: { value: groundTexture }, uNoise: { value: edgeNoise() },
        uGrass: { value: Game.textures.grass }, uDirt: { value: Game.textures.dirt },
        uMud: { value: Game.textures.mud },
      }, U),
      // No vertex snapping here: a shivering floor is unpleasant.
      vertexShader: [
        g.lightVertex,
        "varying vec3 vTint; varying vec3 vLight;",
        "varying vec3 vWorld; varying vec3 vNormal2; varying float vDist;",
        "void main() {",
        "  vWorld = (modelMatrix * vec4(position, 1.0)).xyz; vNormal2 = normal;",
        "  vTint = color; vLight = daylight(normal);",
        "  vec4 mv = viewMatrix * vec4(vWorld, 1.0); vDist = length(mv.xyz);",
        "  gl_Position = projectionMatrix * mv;",
        "}",
      ].join("\n"),
      fragmentShader: [
        "uniform sampler2D uGround; uniform sampler2D uNoise;",
        "uniform sampler2D uGrass; uniform sampler2D uDirt; uniform sampler2D uMud;",
        g.lightFragment,
        "varying vec3 vTint; varying vec3 vLight;",
        "void main() {",
        "  vec2 uv = vWorld.xz / 2.0;",
        "  vec3 map = texture2D(uGround, vWorld.xz / " + MAP_METRES.toFixed(1) + " + 0.5).rgb;",
        "  float n = texture2D(uNoise, uv, -0.6).r;",
        "  vec3 c = texture2D(uGrass, uv, -0.6).rgb;",
        "  c = mix(c, texture2D(uDirt, uv, -0.6).rgb, step(n, map.r));",
        "  c = mix(c, texture2D(uMud, uv, -0.6).rgb, step(n, map.g));",
        "  vec3 light = vLight * (1.0 - map.b * 0.85) + lamps();",
        "  gl_FragColor = vec4(mix(c * vTint * capped(light), uFogColor, fogAmount()), 1.0);",
        "}",
      ].join("\n"),
    }));
    terrain.frustumCulled = false;
    scene.add(terrain);
  }

  // Invisible ribbons so the editor can click on a path.
  function buildPathHandles(scene, paths) {
    const material = new THREE.MeshBasicMaterial({ visible: false, side: THREE.DoubleSide });
    (paths || []).forEach(function (path, index) {
      if (!path.points || path.points.length < 2) return;
      const points = pathPoints(path), half = (path.width || 2.2) / 2;
      const left = offsetLine(points, half), right = offsetLine(points, -half);
      const positions = [], idx = [];
      points.forEach(function (_, i) {
        [left[i], right[i]].forEach(function (p) {
          positions.push(p[0], heightAt(p[0], p[1]) + 0.05, p[1]);
        });
        if (i) idx.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2 - 1, i * 2 + 1, i * 2);
      });
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
      geo.setIndex(idx);
      const mesh = new THREE.Mesh(geo, material);
      mesh.userData.pathIndex = index;
      scene.add(mesh);
    });
  }

  function buildPond(scene) {
    const b = new Game.Builder();
    b.grime = null;
    b.lathe("water", [[POND.radius + 1, -0.01], [POND.radius + 1, 0]], 14, { cap: "water" });
    const group = new THREE.Group();
    group.position.set(POND.x, WATER_Y, POND.z);
    b.finish(group);
    scene.add(group);
  }

  // ---------------------------------------------------------------
  // Sky: a low lid of cloud, moon and stars when it thins at night.
  // ---------------------------------------------------------------
  const skyUniforms = {
    uHorizon: U.uFogColor,
    uZenith: { value: new THREE.Color(0.35, 0.34, 0.31) },
    uCloud: { value: new THREE.Color(0.7, 0.67, 0.58) },
    uNight: { value: 0 },
    uMoonDir: { value: new THREE.Vector3(0, 1, 0) },
    uSunDir: U.uSunDir,
    uTime: U.uTime,
  };
  let sky = null;
  function buildSky(scene) {
    sky = new THREE.Mesh(new THREE.SphereGeometry(200, 16, 12), new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, depthTest: false,
      uniforms: skyUniforms,
      vertexShader: "varying vec3 vDir; void main() { vDir = position;" +
        " gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
      fragmentShader: [
        "varying vec3 vDir; uniform vec3 uHorizon; uniform vec3 uZenith; uniform vec3 uCloud;",
        "uniform float uNight; uniform vec3 uMoonDir; uniform vec3 uSunDir; uniform float uTime;",
        "float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }",
        "float noise(vec2 p) {",
        "  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);",
        "  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);",
        "}",
        "float fbm(vec2 p) {",
        "  float s = 0.0, a = 0.5;",
        "  for (int i = 0; i < 4; i++) { s += a * noise(p); p = p * 2.1 + 7.3; a *= 0.5; }",
        "  return s / 0.9375;",
        "}",
        "void main() {",
        "  vec3 d = normalize(vDir); float h = max(d.y, 0.0);",
        "  vec2 p = d.xz / (h + 0.2) * vec2(0.7, 1.7);",
        "  float warp = fbm(p * 0.7 + uTime * 0.006);",
        "  float c = fbm(p + warp * 0.7 + vec2(uTime * 0.012, 0.0));",
        "  float lift = smoothstep(0.16, 0.5, h);",
        "  vec3 col = mix(uHorizon, uZenith, smoothstep(0.1, 0.7, h));",
        // Torn bands: dark bellies with pale rims.
        "  col = mix(col, uZenith * 0.72, smoothstep(0.42, 0.75, c) * lift * 0.75);",
        "  col = mix(col, uCloud, smoothstep(0.34, 0.46, c) * (1.0 - smoothstep(0.46, 0.6, c)) * lift * 0.4);",
        "  float sun = max(dot(d, uSunDir), 0.0);",
        "  col += uCloud * pow(sun, 24.0) * 0.16 * (1.0 - uNight);",
        "  if (uNight > 0.0) {",
        "    float clear = (1.0 - smoothstep(0.36, 0.52, c)) * uNight;",
        "    vec2 cell = floor(d.xz / (h + 0.5) * 170.0);",
        "    col += step(0.9978, hash(cell)) * step(0.06, h) * clear * 0.5;",
        "    float m = dot(d, uMoonDir);",
        "    float veil = 1.0 - 0.6 * smoothstep(0.35, 0.8, c);",
        "    col = mix(col, vec3(0.80, 0.77, 0.66) * veil, smoothstep(0.99885, 0.9989, m) * uNight);",
        "    col += vec3(0.16, 0.17, 0.17) * pow(max(m, 0.0), 60.0) * uNight;",
        "  }",
        "  gl_FragColor = vec4(col, 1.0);",
        "}",
      ].join("\n"),
    }));
    sky.renderOrder = -10;
    sky.frustumCulled = false;
    scene.add(sky);
    buildCrows(scene);
  }

  const crows = [];
  function buildCrows(scene) {
    const b = new Game.Builder();
    b.grime = null;
    const V = function (x, y, z) { return new THREE.Vector3(x, y, z); };
    b.tri("dark", V(0, 0, 0.22), V(0.7, 0, -0.12), V(0, 0, -0.18), { double: true });
    const wing = b.finish(new THREE.Group()).children[0];
    for (let i = 0; i < 9; i++) {
      const crow = new THREE.Group();
      const left = wing.clone(), right = wing.clone();
      right.rotation.z = Math.PI; // same wing turned over; it is two-sided
      const flap = new THREE.Group();
      flap.add(right);
      crow.add(left, flap);
      const overTower = i < 5;
      crow.userData = {
        left: left, right: flap,
        x: overTower ? -31 : 20, z: overTower ? -27 : 24,
        angle: Game.rng() * 7, radius: Game.rand(5, overTower ? 13 : 20),
        height: overTower ? Game.rand(13, 18) : Game.rand(9, 14),
        speed: Game.rand(0.16, 0.3), phase: Game.rng() * 7,
      };
      scene.add(crow);
      crows.push(crow);
    }
  }

  // ---------------------------------------------------------------
  // Scattered plants, instanced: one draw call per kind.
  // ---------------------------------------------------------------
  function scatter(scene, tex, cards, w, h, places) {
    if (!places.length) return;
    const b = new Game.Builder();
    b.grime = { from: 0, to: h, dark: 0.75 };
    b.cards(tex, w, h, 0, 0, 0, cards, 0);
    const geo = b.finish(new THREE.Group()).children[0].geometry;
    const mesh = new THREE.InstancedMesh(geo, Game.material(tex), places.length);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), c = new THREE.Color();
    const up = new THREE.Vector3(0, 1, 0);
    places.forEach(function (p, i) {
      m.compose(new THREE.Vector3(p.x, heightAt(p.x, p.z) - 0.03, p.z),
        q.setFromAxisAngle(up, Game.rng() * Math.PI), new THREE.Vector3(p.s, p.s * Game.rand(0.8, 1.2), p.s));
      mesh.setMatrixAt(i, m);
      mesh.setColorAt(i, c.setScalar(p.tone));
    });
    mesh.frustumCulled = false;
    scene.add(mesh);
  }

  function buildGrassTufts(scene) {
    Game.withSeed(4021, function () {
      const tufts = [], straw = [], reeds = [];
      for (let i = 0; i < 46; i++) {
        const a = Game.rng() * Math.PI * 2, r = POND.radius + Game.rand(-0.7, 0.7);
        if (a > 2 && a < 4.2) continue; // the landing stays open
        reeds.push({ x: POND.x + Math.cos(a) * r, z: POND.z + Math.sin(a) * r, s: Game.rand(0.6, 1), tone: 0.9 });
      }
      const count = Game.CONFIG.grassTuftCount;
      for (let i = 0; i < count * 4 && tufts.length + straw.length < count; i++) {
        const x = Game.rand(-58, 58), z = Game.rand(-58, 58);
        // Clumps, not an even sprinkle.
        const patch = Math.sin(x * 0.33 + 2) * Math.cos(z * 0.29) + Math.sin(x * 0.12 - z * 0.17);
        if (patch < Game.rand(-1.1, 0.9)) continue;
        if (groundAt(x, z, 0) > 0.25 || groundAt(x, z, 1) > 0.25) continue;
        const blocked = Game.placed.colliders.some(function (c) {
          return Math.hypot(x - c.x, z - c.z) < (c.type === "box" ? Math.min(c.hw, c.hd) + 0.3 : c.r);
        });
        if (blocked) continue;
        (Game.rng() < 0.72 ? tufts : straw).push({ x: x, z: z, s: Game.rand(0.45, 0.95), tone: Game.rand(0.8, 1.05) });
      }
      scatter(scene, "tuft", 2, 1, 0.75, tufts);
      scatter(scene, "strawTuft", 2, 1, 0.75, straw);
      scatter(scene, "reeds", 2, 1, 1.5, reeds);
    });
  }

  function buildFarTrees(scene) {
    Game.withSeed(911, function () {
      const places = [];
      for (let i = 0; i < 6000 && places.length < Game.CONFIG.farTreeCount; i++) {
        const x = Game.rand(-105, 105), z = Game.rand(-105, 105);
        const edge = Math.pow(x * x * x * x + z * z * z * z, 0.25);
        if (edge < 51 || edge > 105) continue;
        if (Math.abs(x - roadX(z)) < 9) continue;
        const patch = Math.sin(x * 0.11 + 1) * Math.cos(z * 0.09) + 0.5 * Math.sin((x - z) * 0.07);
        if (patch < Game.rand(-0.9, 0.5)) continue;
        places.push({ x: x, z: z, s: Game.rand(0.75, 1.35), tone: Game.rand(0.75, 1) });
      }
      scatter(scene, "farPine", 2, 4, 8, places);
    });
  }

  // ---------------------------------------------------------------
  // Smoke and fire. Every particle's position is a pure function of
  // time, drawn as one batch; transparency is a dither pattern.
  // ---------------------------------------------------------------
  const MAX_PARTICLES = 600;
  let particles = null;
  function buildParticles(scene) {
    const geo = new THREE.InstancedBufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(
      [-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
    geo.setIndex([0, 1, 2, 0, 2, 3]);
    const place = new THREE.InstancedBufferAttribute(new Float32Array(MAX_PARTICLES * 4), 4);
    const look = new THREE.InstancedBufferAttribute(new Float32Array(MAX_PARTICLES * 4), 4);
    geo.setAttribute("place", place); // xyz, size
    geo.setAttribute("look", look);   // heat (-1 = smoke), opacity, seed, stretch
    const mesh = new THREE.Mesh(geo, new THREE.ShaderMaterial({
      side: THREE.DoubleSide,
      uniforms: U,
      vertexShader: [
        "attribute vec4 place; attribute vec4 look;",
        "varying vec2 vAt; varying vec4 vLook; varying float vDist;",
        "void main() {",
        "  vAt = position.xy; vLook = look;",
        "  vec4 mv = viewMatrix * vec4(place.xyz, 1.0);",
        "  mv.xy += position.xy * place.w * vec2(1.0, look.w); vDist = length(mv.xyz);",
        "  gl_Position = projectionMatrix * mv;",
        "}",
      ].join("\n"),
      fragmentShader: [
        "varying vec2 vAt; varying vec4 vLook; varying float vDist;",
        "uniform vec3 uFogColor; uniform float uFogNear; uniform float uFogFar;",
        "uniform vec3 uAmbientSky;",
        Game.glsl.bayer,
        "void main() {",
        "  vec2 q = vAt; float wob = sin(q.y * 5.0 + vLook.z) * 0.16 + sin(q.x * 4.0 - vLook.z * 2.0) * 0.14;",
        "  if (vLook.x >= 0.0) q.x *= 1.0 + max(q.y, 0.0) * 1.6;", // flames taper
        "  float r = length(q) + wob;",
        "  float a = clamp(1.0 - r * r, 0.0, 1.0) * vLook.y;",
        "  if (a < bayer4(gl_FragCoord.xy)) discard;",
        "  vec3 c;",
        "  if (vLook.x < 0.0) c = uAmbientSky * 0.62;",
        "  else {",
        "    float heat = vLook.x + 0.35 * (1.0 - r);",
        "    c = heat > 0.95 ? vec3(0.98, 0.83, 0.50) : heat > 0.62 ? vec3(0.90, 0.50, 0.14)",
        "      : heat > 0.32 ? vec3(0.66, 0.22, 0.06) : vec3(0.32, 0.08, 0.04);",
        "  }",
        "  float fog = clamp((vDist - uFogNear) / (uFogFar - uFogNear), 0.0, 1.0);",
        "  gl_FragColor = vec4(mix(c, uFogColor, fog * (vLook.x < 0.0 ? 1.0 : 0.6)), 1.0);",
        "}",
      ].join("\n"),
    }));
    mesh.frustumCulled = false;
    scene.add(mesh);
    particles = { geo: geo, place: place, look: look };
  }

  function rnd(i, cycle, salt) {
    const s = Math.sin(i * 127.1 + cycle * 311.7 + salt * 74.7) * 43758.5453;
    return s - Math.floor(s);
  }

  const tmp = new THREE.Vector3();
  function updateParticles(t) {
    if (!particles) return;
    const P = particles.place.array, L = particles.look.array;
    let k = 0;
    function put(x, y, z, size, heat, opacity, seed, stretch) {
      if (k >= MAX_PARTICLES) return;
      P[k * 4] = x; P[k * 4 + 1] = y; P[k * 4 + 2] = z; P[k * 4 + 3] = size;
      L[k * 4] = heat; L[k * 4 + 1] = opacity; L[k * 4 + 2] = seed; L[k * 4 + 3] = stretch;
      k++;
    }
    function smoke(o, count, speed, size, rise, opacity, id) {
      for (let i = 0; i < count; i++) {
        const phase = t * speed + i / count + id * 0.37, cycle = Math.floor(phase), a = phase - cycle;
        const sway = Math.sin(t * 0.5 + i * 1.7) * 0.3 * a;
        put(o.x + a * a * rise * 0.85 + sway, o.y + a * rise, o.z + a * a * rise * 0.35 + sway * 0.5,
          size * (0.35 + a * 1.5), -1, opacity * Math.min(1, a * 6) * (1 - a), rnd(i, cycle, 1) * 7, 1);
      }
    }
    Game.placed.emitters.forEach(function (e, id) {
      e.anchor.getWorldPosition(tmp);
      const o = { x: tmp.x, y: tmp.y, z: tmp.z };
      if (e.kind === "smoke") {
        smoke(o, 14, 0.07, 0.6, 6.5, 0.6, id);
        return;
      }
      for (let i = 0; i < 16; i++) {
        const phase = t * (1.1 + rnd(i, 0, 5) * 0.7) + i * 0.37, cycle = Math.floor(phase), a = phase - cycle;
        const ang = i * 2.4 + cycle * 1.9, r = (0.06 + rnd(i, cycle, 2) * 0.16) * (1 - a);
        put(o.x + Math.cos(ang) * r, o.y + 0.1 + a * 0.85, o.z + Math.sin(ang) * r,
          0.23 * (1 - a * 0.75), 0.86 - a * 0.85, 1.5, ang, 1.6);
      }
      for (let i = 0; i < 9; i++) {
        const phase = t * 0.45 + i * 0.29, cycle = Math.floor(phase), a = phase - cycle;
        const ang = rnd(i, cycle, 3) * 6.28;
        put(o.x + Math.cos(ang) * 0.35 * a + a * 0.5, o.y + 0.5 + a * 2.2, o.z + Math.sin(ang) * 0.35 * a,
          0.022, 0.5, 2 * (1 - a), 0, 1);
      }
      smoke({ x: o.x, y: o.y + 0.9, z: o.z }, 10, 0.12, 0.45, 4.2, 0.42, id);
    });
    particles.geo.instanceCount = k;
    particles.place.needsUpdate = true;
    particles.look.needsUpdate = true;
  }

  // The nearest few lamps go to the shaders.
  function updateLights(t, camera) {
    const night = Game.world.night;
    const list = Game.placed.lights.map(function (l, id) {
      const p = l.anchor.getWorldPosition(new THREE.Vector3());
      return { l: l, p: p, id: id, d: camera ? p.distanceTo(camera.position) : 0 };
    }).sort(function (a, b) { return a.d - b.d; });
    const own = Game.world.carried; // the player's lantern, always first
    if (own) list.unshift({ l: own, p: own.pos, id: 99 });
    for (let i = 0; i < Game.MAX_LIGHTS; i++) {
      const pos = U.uLightPos.value[i], col = U.uLightColor.value[i], e = list[i];
      if (!e) { col.set(0, 0, 0); continue; }
      // Candles gutter in little steps rather than pulsing smoothly.
      const step = Math.floor(t * 9 + e.id * 3.7);
      const gutter = 1 - rnd(e.id, step, 9) * (e.l.fire ? 0.22 : 0.08);
      const k = e.l.strength * gutter * lerp(e.l.fire ? 0.6 : 0.28, 1, night);
      pos.set(e.p.x, e.p.y, e.p.z, e.l.radius);
      col.set(e.l.color[0] * k, e.l.color[1] * k, e.l.color[2] * k);
    }
  }

  // ---------------------------------------------------------------
  Game.world = {
    heightAt: heightAt,
    groundAt: groundAt,
    roadX: roadX,
    pond: POND,
    waterY: WATER_Y,
    skyUniforms: skyUniforms,
    night: 0, // 0 day .. 1 night, set by js/time.js
    carried: null, // light in the player's hand, set by js/held.js
    spawn: { x: roadX(40), z: 40, yaw: 0 }, // facing north, down the road
    slowAreas: [],

    // The pieces, for the editor and the model lab.
    paintGround: paintGround,
    buildTerrain: buildTerrain,
    buildPond: buildPond,
    buildPathHandles: buildPathHandles,
    buildGrassTufts: buildGrassTufts,
    buildParticles: buildParticles,

    // Build the world from map data (see docs/map-format.md).
    build: function (scene, map) {
      if (map.spawn) Game.world.spawn = map.spawn;
      Game.world.slowAreas = map.slowAreas || [];
      buildSky(scene);
      (map.objects || []).forEach(function (obj) { Game.buildModel(scene, obj); });
      paintGround(map.paths); // after the objects: they leave marks
      buildTerrain(scene);
      buildPond(scene);
      buildGrassTufts(scene);
      buildFarTrees(scene);
      buildParticles(scene);
    },

    update: function (dt, t, camera) {
      U.uTime.value = t;
      if (sky && camera) sky.position.copy(camera.position);
      crows.forEach(function (crow) {
        const u = crow.userData;
        u.angle += dt * u.speed;
        crow.position.set(u.x + Math.cos(u.angle) * u.radius,
          u.height + Math.sin(t * 0.5 + u.phase) * 1.2, u.z + Math.sin(u.angle) * u.radius);
        crow.rotation.y = -u.angle;
        // A few wingbeats, then a glide.
        const beat = Math.sin(t * 0.8 + u.phase) > 0.1 ? Math.sin(t * 11 + u.phase) * 0.6 : 0.18;
        u.left.rotation.z = beat;
        u.right.rotation.z = -beat;
      });
      Game.placed.boats.forEach(function (e, i) {
        e.group.position.y = e.baseY + Math.sin(t * 0.9 + i * 1.7) * 0.03;
        e.group.rotation.z = Math.sin(t * 0.7 + i) * 0.02;
      });
      updateParticles(t);
      updateLights(t, camera);
    },
  };
})();
