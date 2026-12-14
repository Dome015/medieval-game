// ------------------------------------------------------------------
// The ground: one mesh and one painted picture per square of land,
// and a coarse mesh of the whole map beyond them.
//
// Roads, mud and contact shadows are not geometry. They are painted
// into the square's picture, which the terrain shader reads, so
// nothing ever lies on top of the ground fighting it for the same
// pixels. Red = dirt, green = mud, blue = shadow; 8 px per metre.
// The shader turns red and green into hard, ragged edges by comparing
// them with a noise texture.
// ------------------------------------------------------------------
(function () {
  "use strict";
  const U = Game.uniforms, SQUARE = Game.land.SQUARE, clamp = Game.clamp;
  const PX = 8;
  const SIZE = SQUARE * PX + 2; // one pixel of the neighbours all round
  const SKIRT = 3;              // metres of wall below a square's rim

  let canvas = null, ctx = null, originX = 0, originZ = 0;

  function channel(kind, value) {
    const v = Math.round(clamp(value, 0, 1) * 255);
    return kind === "dirt" ? "rgb(" + v + ",0,0)"
      : kind === "mud" ? "rgb(0," + v + ",0)" : "rgb(0,0," + v + ")";
  }

  function strokeSoft(kind, points, width, soft, value) {
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    const steps = 6;
    for (let i = 1; i <= steps; i++) {
      ctx.lineWidth = Math.max(0.5, (width + soft * (1 - 2 * i / steps)) * PX);
      ctx.strokeStyle = channel(kind, value * i / steps);
      ctx.beginPath();
      points.forEach(function (p, j) {
        const px = (p[0] - originX) * PX + 1, pz = (p[1] - originZ) * PX + 1;
        if (j) ctx.lineTo(px, pz); else ctx.moveTo(px, pz);
      });
      ctx.stroke();
    }
  }

  function markSoft(m) {
    ctx.save();
    ctx.translate((m.x - originX) * PX + 1, (m.z - originZ) * PX + 1);
    ctx.rotate(-(m.rotY || 0));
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

  function offsetLine(points, offset) {
    return points.map(function (p, i) {
      const a = points[Math.max(0, i - 1)], b = points[Math.min(points.length - 1, i + 1)];
      const dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1;
      return [p[0] - dz / l * offset, p[1] + dx / l * offset];
    });
  }

  function strokeRoad(kind, points, width) {
    if (kind === "road") { // broad, with two cart ruts
      strokeSoft("dirt", points, width, width * 0.415, 1);
      [-0.2, 0.2].forEach(function (side) {
        strokeSoft("mud", offsetLine(points, width * side), 0.34, 0.5, 0.86);
      });
      return;
    }
    strokeSoft("dirt", points, width * 0.8, width * 0.55, 0.95);
    strokeSoft("mud", points, width * 0.16, width * 0.3, 0.6);
  }

  // Paint a square from the map's roads and paint, plus `marks`, the
  // stains its objects leave.
  function paint(square, marks) {
    if (!canvas) {
      canvas = document.createElement("canvas");
      canvas.width = canvas.height = SIZE;
      ctx = canvas.getContext("2d", { willReadFrequently: true });
    }
    originX = square.ix * SQUARE;
    originZ = square.iz * SQUARE;
    ctx.globalCompositeOperation = "source-over";
    ctx.fillStyle = "#000";
    ctx.fillRect(0, 0, SIZE, SIZE);
    // "lighten" keeps the stronger mark per channel, so overlaps
    // never pile up and the three layers stay independent.
    ctx.globalCompositeOperation = "lighten";
    const here = Game.land.squareAt(square.ix, square.iz);
    // Neighbouring runs of one road are one stroke.
    let run = null;
    const strokes = [];
    here.roads.forEach(function (r) {
      if (run && run.road === r.road && run.to === r.from) { run.to = r.to; return; }
      strokes.push(run = { road: r.road, from: r.from, to: r.to });
    });
    strokes.forEach(function (s) {
      strokeRoad(s.road.kind, s.road.line.slice(Math.max(0, s.from - 1), s.to + 2), s.road.width);
    });
    here.paint.forEach(markSoft);
    marks.forEach(function (m) {
      const r = Math.hypot(m.hw, m.hd) + m.soft;
      if (m.x + r < originX || m.x - r > originX + SQUARE ||
          m.z + r < originZ || m.z - r > originZ + SQUARE) return;
      markSoft(m);
    });
    square.picture.set(ctx.getImageData(0, 0, SIZE, SIZE).data);
    square.texture.needsUpdate = true;
  }

  // What is painted at a spot: layer 0 dirt, 1 mud, 2 shade. 0..1.
  function readPicture(square, x, z, layer) {
    const px = clamp(Math.floor((x - square.ix * SQUARE) * PX) + 1, 0, SIZE - 1);
    const pz = clamp(Math.floor((z - square.iz * SQUARE) * PX) + 1, 0, SIZE - 1);
    return square.picture[(pz * SIZE + px) * 4 + layer] / 255;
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

  // ---- Meshes -----------------------------------------------------
  // A grid of `n` by `n` cells from x0, z0, with normals and a broad
  // tint, so the repeating texture never reads as tiles.
  function landMesh(x0, z0, cell, n, m, heightAt, skirt) {
    const w = n + 3, h = new Float32Array(w * (m + 3)); // one extra all round
    for (let j = 0; j < m + 3; j++) {
      for (let i = 0; i < w; i++) h[j * w + i] = heightAt(x0 + (i - 1) * cell, z0 + (j - 1) * cell);
    }
    const p = [], nor = [], col = [], index = [], normal = new THREE.Vector3();
    function vertex(i, j, drop) {
      const x = x0 + i * cell, z = z0 + j * cell, o = (j + 1) * w + i + 1;
      p.push(x, h[o] - drop, z);
      normal.set(h[o - 1] - h[o + 1], 2 * cell, h[o - w] - h[o + w]).normalize();
      nor.push(normal.x, normal.y, normal.z);
      const v = 0.93 + 0.13 * Math.sin(x * 0.31 + z * 0.19) * Math.cos(z * 0.27 - x * 0.12) +
        0.1 * Math.sin(x * 0.09 - z * 0.13 + 1.7);
      col.push(v, v * (0.99 + 0.03 * Math.sin(x * 0.17 + z * 0.1)), v);
    }
    for (let j = 0; j <= m; j++) {
      for (let i = 0; i <= n; i++) {
        vertex(i, j, 0);
        if (i < n && j < m) {
          const a = j * (n + 1) + i, b = a + 1, c = a + n + 1, d = c + 1;
          if ((i + j) % 2) index.push(a, c, b, b, c, d);
          else index.push(a, c, d, a, d, b);
        }
      }
    }
    if (skirt) { // hides the crack where fine ground meets coarse
      const rim = [];
      for (let i = 0; i < n; i++) rim.push([i, 0]);
      for (let j = 0; j < m; j++) rim.push([n, j]);
      for (let i = n; i > 0; i--) rim.push([i, m]);
      for (let j = m; j > 0; j--) rim.push([0, j]);
      const first = p.length / 3;
      rim.forEach(function (r) { vertex(r[0], r[1], skirt); });
      rim.forEach(function (r, k) {
        const q = (k + 1) % rim.length, s = rim[q];
        const a = r[1] * (n + 1) + r[0], b = s[1] * (n + 1) + s[0];
        index.push(a, b, first + k, b, first + q, first + k);
      });
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(p, 3));
    geo.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
    geo.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
    geo.setIndex(index);
    return geo;
  }

  let noise = null;
  const hole = { value: new THREE.Vector4(0, 0, 0, 0) };
  function landMaterial(uniforms, far) {
    noise = noise || edgeNoise();
    const g = Game.glsl;
    return new THREE.ShaderMaterial({
      vertexColors: true,
      uniforms: Object.assign({
        uNoise: { value: noise },
        uGrass: { value: Game.textures.grass }, uDirt: { value: Game.textures.dirt },
        uMud: { value: Game.textures.mud },
      }, uniforms, U),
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
        far ? "uniform vec4 uHole;" : "uniform sampler2D uGround; uniform vec2 uCorner;",
        "uniform sampler2D uNoise;",
        "uniform sampler2D uGrass; uniform sampler2D uDirt; uniform sampler2D uMud;",
        g.lightFragment,
        "varying vec3 vTint; varying vec3 vLight;",
        "void main() {",
        "  vec2 uv = vWorld.xz / 2.0;",
        far
          // The fine squares are drawn here instead.
          ? "  if (all(greaterThan(vWorld.xz, uHole.xy)) && all(lessThan(vWorld.xz, uHole.zw))) discard;" +
            " vec3 map = vec3(0.0);"
          : "  vec3 map = texture2D(uGround, ((vWorld.xz - uCorner) * " + PX.toFixed(1) + " + 1.0) / " +
            SIZE.toFixed(1) + ").rgb;",
        "  float n = texture2D(uNoise, uv, -0.6).r;",
        "  vec3 c = texture2D(uGrass, uv, -0.6).rgb;",
        "  c = mix(c, texture2D(uDirt, uv, -0.6).rgb, step(n, map.r));",
        "  c = mix(c, texture2D(uMud, uv, -0.6).rgb, step(n, map.g));",
        "  vec3 light = vLight * (1.0 - map.b * 0.85) + lamps();",
        "  gl_FragColor = vec4(mix(c * vTint * capped(light), uFogColor, fogAmount()), 1.0);",
        "}",
      ].join("\n"),
    });
  }

  function build(scene, ix, iz) {
    const picture = new Uint8Array(SIZE * SIZE * 4);
    const texture = new THREE.DataTexture(picture, SIZE, SIZE);
    texture.minFilter = texture.magFilter = THREE.LinearFilter;
    const mesh = new THREE.Mesh(
      landMesh(ix * SQUARE, iz * SQUARE, 1, SQUARE, SQUARE, Game.land.heightAt, SKIRT),
      landMaterial({
        uGround: { value: texture },
        uCorner: { value: new THREE.Vector2(ix * SQUARE, iz * SQUARE) },
      }));
    scene.add(mesh);
    return { ix: ix, iz: iz, mesh: mesh, picture: picture, texture: texture };
  }

  function dispose(square) {
    square.mesh.removeFromParent();
    square.mesh.geometry.dispose();
    square.mesh.material.dispose();
    square.texture.dispose();
  }

  // The whole map in coarse cells, with a hole where the player is.
  function buildFar(scene) {
    const b = Game.land.base, width = (b.across - 1) * b.cell, depth = (b.down - 1) * b.cell;
    const cell = Math.max(b.cell, Math.max(width, depth) / 256);
    const mesh = new THREE.Mesh(
      landMesh(b.x, b.z, cell, Math.round(width / cell), Math.round(depth / cell), Game.land.heightAt, 0),
      landMaterial({ uHole: hole }, true));
    mesh.frustumCulled = false;
    scene.add(mesh);
  }

  Game.ground = {
    build: build,
    paint: paint,
    read: readPicture,
    dispose: dispose,
    buildFar: buildFar,
    offsetLine: offsetLine,
    // The squares ix0..ix1, iz0..iz1 are drawn finely.
    setHole: function (ix0, iz0, ix1, iz1) {
      hole.value.set(ix0 * SQUARE, iz0 * SQUARE, (ix1 + 1) * SQUARE, (iz1 + 1) * SQUARE);
    },
  };
})();
