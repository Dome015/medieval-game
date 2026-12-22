// ------------------------------------------------------------------
// The ground, in tiles that get coarser with distance.
//
// A tile always has 32 x 32 cells. On level 0 a cell is 1 m and the
// tile 32 m wide; each level up doubles both. A tile is replaced by
// its four halves when the player comes near, so the whole map is
// always covered by a few hundred tiles, fine ones close by.
//
// Nothing jumps when that happens, and there are no gaps: every corner
// also knows where the next coarser level would put it, and slides
// over to there with distance. By the time a tile meets a coarser one,
// or is replaced by it, the two are exactly the same shape.
//
// Roads, mud and contact shadows are not geometry. They are painted
// into the tile's picture, which the terrain shader reads, so nothing
// ever lies on top of the ground fighting it for the same pixels.
// Red = dirt, green = mud, blue = shadow, alpha = treetops seen from
// afar. The shader turns red and green into hard, ragged edges by
// comparing them with a noise texture.
// ------------------------------------------------------------------
(function () {
  "use strict";
  const U = Game.uniforms, SQUARE = Game.land.SQUARE, clamp = Game.clamp, land = Game.land;
  const CELLS = 32, ROW = CELLS + 1;
  const RANGE = 96;   // metres from which level 0 becomes level 1; doubles per level
  const BEND = 80;    // where it starts sliding towards it
  const AHEAD = 24;   // metres: build tiles this much before they are needed
  const PICTURE = [256, 256, 128]; // pixels across, by level; further levels like the last
  const FULL_MARKS = 0; // the level whose pictures show what objects leave on the ground

  // ---- Painting ----------------------------------------------------
  let canvas = null, ctx = null, originX = 0, originZ = 0, px = 8;

  function channel(kind, value) {
    const v = Math.round(clamp(value, 0, 1) * 255);
    return kind === "dirt" ? "rgb(" + v + ",0,0)"
      : kind === "mud" ? "rgb(0," + v + ",0)" : "rgb(0,0," + v + ")";
  }

  // `least`: never thinner than a pixel; paler instead.
  function strokeSoft(kind, points, width, soft, value) {
    const steps = px >= 4 ? 6 : 2;
    const thin = Math.min(1, width * px);
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    for (let i = 1; i <= steps; i++) {
      ctx.lineWidth = Math.max(1, (width + soft * (1 - 2 * i / steps)) * px);
      ctx.strokeStyle = channel(kind, value * thin * i / steps);
      ctx.beginPath();
      points.forEach(function (p, j) {
        const x = (p[0] - originX) * px + 1, z = (p[1] - originZ) * px + 1;
        if (j) ctx.lineTo(x, z); else ctx.moveTo(x, z);
      });
      ctx.stroke();
    }
  }

  // A stain: full strength over hw x hd, fading out over `soft` more.
  // Written straight into the picture; a wood has hundreds of them.
  const LAYER = { dirt: 0, mud: 1, shade: 2 };
  function* markSoft(m, picture, size) {
    const turn = m.rotY || 0, cos = Math.cos(turn), sin = Math.sin(turn);
    const r = (m.round ? Math.max(m.hw, m.hd) : Math.hypot(m.hw, m.hd)) + m.soft * (m.round ? 1 : 1.42);
    const i0 = Math.max(0, Math.floor((m.x - r - originX) * px + 1)), i1 = Math.min(size - 1, Math.ceil((m.x + r - originX) * px + 1));
    const j0 = Math.max(0, Math.floor((m.z - r - originZ) * px + 1)), j1 = Math.min(size - 1, Math.ceil((m.z + r - originZ) * px + 1));
    const strength = 255 * m.strength, layer = LAYER[m.kind], soft = Math.max(m.soft, 0.5 / px);
    let worked = 0;
    for (let j = j0; j <= j1; j++) {
      const z = (j - 0.5) / px + originZ - m.z;
      for (let i = i0; i <= i1; i++) {
        const x = (i - 0.5) / px + originX - m.x;
        const u = Math.abs(x * cos - z * sin), v = Math.abs(x * sin + z * cos);
        let out; // metres outside the full part
        if (m.round) {
          const l = Math.sqrt(u * u + v * v);
          out = l < 1e-3 ? 0 : l - l / Math.sqrt((u / m.hw) * (u / m.hw) + (v / m.hd) * (v / m.hd));
        } else out = Math.max(u - m.hw, v - m.hd);
        const value = out <= 0 ? strength : strength * (1 - out / soft);
        const o = (j * size + i) * 4 + layer;
        if (value > picture[o]) picture[o] = value;
      }
      if ((worked += i1 - i0) > 12000) { worked = 0; yield; }
    }
  }

  function offsetLine(points, offset) {
    return points.map(function (p, i) {
      const a = points[Math.max(0, i - 1)], b = points[Math.min(points.length - 1, i + 1)];
      const dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1;
      return [p[0] - dz / l * offset, p[1] + dx / l * offset];
    });
  }

  function strokeRoad(kind, points, width) {
    if (kind === "way") return; // only walked (js/ways.js), not worn into the ground
    if (kind === "road") { // broad, with two cart ruts
      strokeSoft("dirt", points, width, width * 0.415, 1);
      if (px >= 1) {
        [-0.2, 0.2].forEach(function (side) {
          strokeSoft("mud", offsetLine(points, width * side), 0.34, 0.5, 0.86);
        });
      }
      return;
    }
    strokeSoft("dirt", points, width * 0.8, width * 0.55, 0.95);
    if (px >= 2) strokeSoft("mud", points, width * 0.16, width * 0.3, 0.6);
  }

  // What lies on or touches a tile, from the squares of the map.
  function contentOf(tile) {
    const strokes = [], paint = new Set(), open = new Map();
    const last = land.squareOf(tile.x + tile.size - 0.01), lastZ = land.squareOf(tile.z + tile.size - 0.01);
    for (let ix = land.squareOf(tile.x); ix <= last; ix++) {
      for (let iz = land.squareOf(tile.z); iz <= lastZ; iz++) {
        const here = land.squareAt(ix, iz);
        here.roads.forEach(function (r) {
          if (!open.has(r.road)) open.set(r.road, new Map());
          open.get(r.road).set(r.from, r.to);
        });
        here.paint.forEach(function (p) { paint.add(p); });
      }
    }
    // Neighbouring runs of one road are one stroke.
    open.forEach(function (runs, road) {
      let run = null;
      Array.from(runs.keys()).sort(function (a, b) { return a - b; }).forEach(function (from) {
        if (run && run.to === from) { run.to = runs.get(from); return; }
        strokes.push(run = { road: road, from: from, to: runs.get(from) });
      });
    });
    return { strokes: strokes, paint: paint };
  }

  function touching(tile, marks) {
    return marks.filter(function (m) {
      const r = Math.hypot(m.hw, m.hd) + m.soft;
      return m.x + r > tile.x && m.x - r < tile.x + tile.size &&
        m.z + r > tile.z && m.z - r < tile.z + tile.size;
    });
  }

  // A generator, like everything that builds. The canvas is shared, so
  // only one tile can be painted at a time; jobs run one by one.
  function* paint(tile) {
    const size = tile.pixels + 2;
    if (!canvas) {
      canvas = document.createElement("canvas");
      canvas.width = canvas.height = PICTURE[0] + 2;
      ctx = canvas.getContext("2d", { willReadFrequently: true });
    }
    const marks = tile.level === FULL_MARKS ? touching(tile, Game.ground.marksNear(tile.x, tile.z, tile.size)) : [];
    const picture = tile.picture, content = contentOf(tile);
    originX = tile.x;
    originZ = tile.z;
    px = tile.pixels / tile.size;
    if (content.strokes.length) {
      ctx.globalCompositeOperation = "source-over";
      ctx.fillStyle = "#000";
      ctx.fillRect(0, 0, size, size);
      // "lighten" keeps the stronger mark per channel, so overlaps
      // never pile up and the three layers stay independent.
      ctx.globalCompositeOperation = "lighten";
      const step = Math.max(1, tile.cell >> 1);
      for (const s of content.strokes) {
        const line = s.road.line.slice(Math.max(0, s.from - 1), s.to + 2);
        strokeRoad(s.road.kind, step === 1 ? line : line.filter(function (_, i) {
          return i % step === 0 || i === line.length - 1;
        }), s.road.width);
        ctx.getImageData(0, 0, 1, 1); // or the browser puts the drawing off until the end
        yield;
      }
      picture.set(ctx.getImageData(0, 0, size, size).data);
    } else picture.fill(0);
    yield;
    for (const m of content.paint) yield* markSoft(m, picture, size);
    for (let i = 0; i < marks.length; i++) {
      yield* markSoft(marks[i], picture, size);
      if (i % 8 === 7) yield;
    }
    yield;
    // Treetops, in blocks of 8 pixels blended into each other.
    const n = tile.pixels / 8, top = new Float32Array((n + 1) * (n + 1));
    let any = false;
    for (let j = 0; j <= n; j++) {
      for (let i = 0; i <= n; i++) {
        any = (top[j * (n + 1) + i] = land.canopyAt(tile.x + i / n * tile.size, tile.z + j / n * tile.size)) > 0 || any;
      }
      if (j % 4 === 3) yield;
    }
    for (let j = 0; j < size; j++) {
      const v = any ? clamp((j - 1) / 8, 0, n - 0.001) : 0, j0 = Math.floor(v), b = v - j0;
      for (let i = 0; i < size; i++) {
        const o = (j * size + i) * 4 + 3;
        if (!any) { picture[o] = 0; continue; }
        const u = clamp((i - 1) / 8, 0, n - 0.001), i0 = Math.floor(u), a = u - i0, k = j0 * (n + 1) + i0;
        picture[o] = 255 * ((top[k] * (1 - a) + top[k + 1] * a) * (1 - b) +
          (top[k + n + 1] * (1 - a) + top[k + n + 2] * a) * b);
      }
      if (any && j % 32 === 31) yield;
    }
    tile.texture.needsUpdate = true;
  }

  // What is painted at a spot: layer 0 dirt, 1 mud, 2 shade. 0..1.
  function read(x, z, layer) {
    const tile = tiles.get(tileKey(0, Math.floor(x / CELLS), Math.floor(z / CELLS)));
    if (!tile || !tile.ready) return 0;
    const size = tile.pixels + 2, scale = tile.pixels / tile.size;
    const i = Math.floor((x - tile.x) * scale) + 1, j = Math.floor((z - tile.z) * scale) + 1;
    return tile.picture[(j * size + i) * 4 + layer] / 255;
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
  // Where a fine tile meets a coarse one the edges match, but drawing
  // can still leave slits a pixel wide. So every tile has a skirt: its
  // edge again, hanging a little lower, both sides drawn.
  const EDGE = [];
  for (let i = 0; i < ROW; i++) EDGE.push(i, CELLS * ROW + i);
  for (let j = 0; j < ROW; j++) EDGE.push(j * ROW, j * ROW + CELLS);
  const VERTICES = ROW * ROW + EDGE.length;

  let index = null;
  function sharedIndex() {
    if (index) return index;
    const list = [];
    for (let j = 0; j < CELLS; j++) {
      for (let i = 0; i < CELLS; i++) {
        const a = j * ROW + i, b = a + 1, c = a + ROW, d = c + 1;
        if ((i + j) % 2) list.push(a, c, b, b, c, d);
        else list.push(a, c, d, a, d, b);
      }
    }
    for (let side = 0; side < 2; side++) { // rows, then columns
      for (let n = 0; n < CELLS; n++) {
        const e = side * ROW * 2 + n * 2; // EDGE runs in pairs: two sides at once
        for (let h = 0; h < 2; h++) {
          const a = EDGE[e + h], b = EDGE[e + h + 2], c = ROW * ROW + e + h, d = c + 2;
          list.push(a, b, c, c, b, d, a, c, b, c, d, b);
        }
      }
    }
    return (index = new THREE.BufferAttribute(new Uint16Array(list), 1));
  }

  // Heights with a margin of two cells, then each corner's own place
  // and slope, and those it has on the next level.
  const SPAN = ROW + 4, heights = new Float32Array(SPAN * SPAN);
  const coarse = new Float32Array(ROW * ROW * 3); // height, slope x, slope z
  function* shape(tile) {
    const cell = tile.cell;
    for (let j = 0; j < SPAN; j++) {
      const z = tile.z + (j - 2) * cell;
      for (let i = 0; i < SPAN; i++) heights[j * SPAN + i] = land.heightAt(tile.x + (i - 2) * cell, z);
      if (j % 6 === 5) yield;
    }
    const position = tile.geometry.attributes.position.array;
    const slide = tile.geometry.attributes.slide.array, slope = tile.geometry.attributes.slope.array;
    for (let j = 0; j < ROW; j += 2) {
      for (let i = 0; i < ROW; i += 2) {
        const o = (j + 2) * SPAN + i + 2, k = (j * ROW + i) * 3;
        coarse[k] = heights[o];
        coarse[k + 1] = (heights[o - 2] - heights[o + 2]) / (4 * cell);
        coarse[k + 2] = (heights[o - 2 * SPAN] - heights[o + 2 * SPAN]) / (4 * cell);
      }
    }
    // Corners the coarser level does not have lie halfway along one of
    // its edges, or halfway along the diagonal of one of its cells.
    for (let j = 0; j < ROW; j++) {
      for (let i = 0; i < ROW; i++) {
        const oddI = i & 1, oddJ = j & 1;
        if (!oddI && !oddJ) continue;
        let a, b;
        if (oddI && oddJ) {
          const flip = (((i >> 1) + (j >> 1)) & 1) ? 1 : -1;
          a = (j - 1) * ROW + i + flip; b = (j + 1) * ROW + i - flip;
        } else if (oddI) { a = j * ROW + i - 1; b = a + 2; } else { a = (j - 1) * ROW + i; b = a + 2 * ROW; }
        const k = (j * ROW + i) * 3;
        for (let q = 0; q < 3; q++) coarse[k + q] = (coarse[a * 3 + q] + coarse[b * 3 + q]) / 2;
      }
    }
    yield;
    let low = Infinity, high = -Infinity;
    for (let j = 0; j < ROW; j++) {
      for (let i = 0; i < ROW; i++) {
        const o = (j + 2) * SPAN + i + 2, k = j * ROW + i, h = heights[o];
        position[k * 3] = i * cell; position[k * 3 + 1] = h; position[k * 3 + 2] = j * cell;
        slide[k] = coarse[k * 3];
        low = Math.min(low, h, slide[k]); high = Math.max(high, h, slide[k]);
        let sx = (heights[o - 1] - heights[o + 1]) / (2 * cell), sz = (heights[o - SPAN] - heights[o + SPAN]) / (2 * cell);
        let l = Math.sqrt(sx * sx + sz * sz + 1);
        slope[k * 4] = sx / l * 127; slope[k * 4 + 1] = sz / l * 127;
        sx = coarse[k * 3 + 1]; sz = coarse[k * 3 + 2];
        l = Math.sqrt(sx * sx + sz * sz + 1);
        slope[k * 4 + 2] = sx / l * 127; slope[k * 4 + 3] = sz / l * 127;
      }
    }
    for (let e = 0; e < EDGE.length; e++) { // the skirt: a copy of the edge
      const from = EDGE[e], to = ROW * ROW + e;
      position[to * 3] = position[from * 3]; position[to * 3 + 1] = position[from * 3 + 1]; position[to * 3 + 2] = position[from * 3 + 2];
      slide[to] = slide[from];
      for (let q = 0; q < 4; q++) slope[to * 4 + q] = slope[from * 4 + q];
    }
    ["position", "slide", "slope"].forEach(function (name) { tile.geometry.attributes[name].needsUpdate = true; });
    const s = tile.geometry.boundingSphere, half = tile.size / 2;
    s.center.set(half, (low + high) / 2, half);
    s.radius = Math.hypot(half, half, (high - low) / 2) + 0.5;
  }

  let material = null;
  function landMaterial() {
    if (material) return material;
    const g = Game.glsl;
    material = new THREE.ShaderMaterial({
      uniforms: Object.assign({
        uNoise: { value: edgeNoise() },
        uGrass: { value: Game.textures.grass }, uDirt: { value: Game.textures.dirt },
        uMud: { value: Game.textures.mud }, uRock: { value: Game.textures.rock },
        // Bare rock from a little below the steepest walkable slope, so
        // rock always means: you can't climb this.
        uSteep: { value: new THREE.Vector2(
          Math.cos((Game.CONFIG.maxSlope - 7) * Math.PI / 180), Math.cos((Game.CONFIG.maxSlope + 1) * Math.PI / 180)) },
        uGround: { value: null }, uTile: { value: new THREE.Vector4() }, // x, z, size, pixels
        uBend: { value: new THREE.Vector2() }, uFocus: { value: focus },
      }, U),
      // No vertex snapping here: a shivering floor is unpleasant.
      vertexShader: [
        g.lightVertex,
        "attribute float slide; attribute float hang; attribute vec4 slope; uniform vec4 uTile; uniform vec2 uBend; uniform vec2 uFocus;",
        "varying vec3 vLight; varying vec3 vWorld; varying vec3 vNormal2; varying float vDist;",
        "void main() {",
        "  vWorld = (modelMatrix * vec4(position, 1.0)).xyz;",
        "  vec2 away = abs(vWorld.xz - uFocus);",
        "  float k = clamp((max(away.x, away.y) - uBend.x) / (uBend.y - uBend.x), 0.0, 1.0);",
        "  vWorld.y = mix(position.y, slide, k) - hang * (0.4 + uTile.z * 0.01);",
        "  vec2 s = mix(slope.xy, slope.zw, k);",
        "  vNormal2 = vec3(s.x, sqrt(max(0.0, 1.0 - dot(s, s))), s.y); vLight = daylight(vNormal2);",
        "  vec4 mv = viewMatrix * vec4(vWorld, 1.0); vDist = length(mv.xyz);",
        // Tiles overlap by a hair, or single pixels would sparkle between them.
        "  mv.xyz += mat3(viewMatrix) * vec3(position.x - uTile.z * 0.5, 0.0, position.z - uTile.z * 0.5) * 0.0008;",
        "  gl_Position = projectionMatrix * mv;",
        "}",
      ].join("\n"),
      fragmentShader: [
        "uniform sampler2D uGround; uniform vec4 uTile;",
        "uniform sampler2D uNoise;",
        "uniform sampler2D uGrass; uniform sampler2D uDirt; uniform sampler2D uMud; uniform sampler2D uRock; uniform vec2 uSteep;",
        g.lightFragment,
        "varying vec3 vLight;",
        // Broad patches, so the repeating texture never reads as tiles.
        "vec3 patches(vec2 p) {",
        "  float v = (0.13 * sin(p.x * 0.31 + p.y * 0.19) * cos(p.y * 0.27 - p.x * 0.12)",
        "    + 0.1 * sin(p.x * 0.09 - p.y * 0.13 + 1.7)) * (1.0 - smoothstep(40.0, 150.0, vDist));",
        // From afar that would look like waves: there, large and bent ones.
        "  vec2 q = p * 0.011 + 1.6 * sin(p.yx * 0.0063 + vec2(0.0, 2.0)) + 0.7 * sin(p.yx * 0.0171 + vec2(4.0, 1.0));",
        "  v = 0.93 + v + 0.085 * sin(q.x + 0.6 * q.y) * sin(q.y - 0.4 * q.x + 1.3);",
        "  return vec3(v, v * (0.99 + 0.03 * sin(q.x * 0.7 + 2.0)), v);",
        "}",
        "void main() {",
        "  vec2 uv = vWorld.xz / 2.0;",
        "  vec4 map = texture2D(uGround, ((vWorld.xz - uTile.xy) / uTile.z * uTile.w + 1.0) / (uTile.w + 2.0));",
        "  float n = texture2D(uNoise, uv, -0.6).r;",
        "  vec3 c = texture2D(uGrass, uv, -0.6).rgb;",
        "  c = mix(c, texture2D(uDirt, uv, -0.6).rgb, step(n, map.r));",
        "  c = mix(c, texture2D(uMud, uv, -0.6).rgb, step(n, map.g));",
        // Steep ground is rock, the picture laid on whichever side faces it.
        "  vec3 nn = normalize(vNormal2);",
        "  float rock = smoothstep(uSteep.x, uSteep.y, nn.y);",
        "  vec2 ruv = (abs(nn.x) > abs(nn.z) ? vWorld.zy : vWorld.xy) / 3.0;",
        "  c = mix(c, texture2D(uRock, ruv, -0.6).rgb * vec3(0.86, 0.84, 0.8), step(n * 0.8 + 0.1, rock));",
        "  c = mix(c, vec3(0.075, 0.095, 0.07), map.a * 0.9 * smoothstep(110.0, 420.0, vDist) * (1.0 - rock));",
        // Shadows under things fade before the level that has them ends.
        "  float shade = map.b * 0.85 * (1.0 - smoothstep(50.0, 90.0, vDist));",
        "  vec3 light = vLight * (1.0 - shade) + lamps();",
        "  gl_FragColor = vec4(mix(c * patches(vWorld.xz) * capped(light), uFogColor, fogAmount()), 1.0);",
        "}",
      ].join("\n"),
    });
    return material;
  }

  // Meshes and pictures are used again and again: making new ones all
  // the time would leave rubbish for the browser to clear up, which
  // takes a moment now and then.
  const spare = {}; // pixels -> tiles' parts
  function takeParts(pixels) {
    const ready = spare[pixels] && spare[pixels].pop();
    if (ready) return ready;
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(new Float32Array(VERTICES * 3), 3));
    geometry.setAttribute("slide", new THREE.BufferAttribute(new Float32Array(VERTICES), 1));
    geometry.setAttribute("slope", new THREE.BufferAttribute(new Int8Array(VERTICES * 4), 4, true));
    const hang = new Float32Array(VERTICES);
    hang.fill(1, ROW * ROW);
    geometry.setAttribute("hang", new THREE.BufferAttribute(hang, 1));
    geometry.setIndex(sharedIndex());
    geometry.boundingSphere = new THREE.Sphere();
    const picture = new Uint8Array((pixels + 2) * (pixels + 2) * 4);
    const texture = new THREE.DataTexture(picture, pixels + 2, pixels + 2);
    texture.minFilter = texture.magFilter = THREE.LinearFilter;
    const mesh = new THREE.Mesh(geometry, landMaterial());
    mesh.matrixAutoUpdate = false;
    mesh.onBeforeRender = function () {
      const u = material.uniforms, t = mesh.userData.tile;
      u.uGround.value = texture;
      u.uTile.value.set(t.x, t.z, t.size, t.pixels);
      u.uBend.value.set(t.bendFrom, t.bendTo);
      material.uniformsNeedUpdate = true;
    };
    return { pixels: pixels, geometry: geometry, picture: picture, texture: texture, mesh: mesh };
  }

  // ---- The tiles --------------------------------------------------
  const tiles = new Map();
  const focus = new THREE.Vector2();
  let scene = null, roots = [], top = 0, frame = 0;

  function tileKey(level, ix, iz) { return level * 1e10 + (ix + 40000) * 100000 + iz + 40000; }

  // Tiles are square, and so is the distance to them.
  function away(tile) {
    return Math.max(0, tile.x - focus.x, focus.x - tile.x - tile.size, tile.z - focus.y, focus.y - tile.z - tile.size);
  }

  function* buildTile(tile) {
    Object.assign(tile, takeParts(tile.pixels));
    tile.mesh.userData.tile = tile;
    tile.mesh.position.set(tile.x, 0, tile.z);
    tile.mesh.updateMatrix();
    tile.mesh.matrixWorld.copy(tile.mesh.matrix);
    yield* shape(tile);
    yield;
    yield* paint(tile);
    yield;
    tile.extras = new THREE.Group();
    tile.extras.visible = tile.mesh.visible = false;
    yield* Game.ground.dress(tile);
    scene.add(tile.mesh);
    scene.add(tile.extras);
    tile.ready = true;
    tile.job = null;
  }

  function want(level, ix, iz, parent) {
    const key = tileKey(level, ix, iz);
    let tile = tiles.get(key);
    if (tile) return tile;
    const size = CELLS << level;
    tile = {
      key: key, level: level, ix: ix, iz: iz, cell: 1 << level, size: size, x: ix * size, z: iz * size,
      pixels: PICTURE[Math.min(level, PICTURE.length - 1)], ready: false, gone: false, shown: 0,
      bendFrom: level < top ? BEND * (1 << level) : 1e9, bendTo: level < top ? RANGE * (1 << level) : 2e9,
    };
    tile.job = Game.jobs.add({
      // The four parts of a tile are needed together.
      near: function () { return parent ? away(parent) - RANGE * (1 << level) : -Infinity; },
      ready: level ? null : function () { return Game.ground.canPaint(tile); },
      work: function () { return buildTile(tile); },
    });
    tiles.set(key, tile);
    return tile;
  }

  function drop(tile) {
    for (let q = 0; tile.level && q < 4; q++) {
      const part = tiles.get(tileKey(tile.level - 1, tile.ix * 2 + (q & 1), tile.iz * 2 + (q >> 1)));
      if (part) drop(part);
    }
    tiles.delete(tile.key);
    tile.gone = true;
    tile.ready = false;
    if (tile.job) tile.job.cancel();
    if (!tile.mesh) return;
    tile.mesh.removeFromParent();
    if (tile.extras) {
      tile.extras.removeFromParent();
      Game.ground.undress(tile);
    }
    (spare[tile.pixels] = spare[tile.pixels] || []).push({
      pixels: tile.pixels, geometry: tile.geometry, picture: tile.picture, texture: tile.texture, mesh: tile.mesh,
    });
  }

  // Show this tile, or its four parts if they are near and finished.
  function choose(tile) {
    if (tile.level) {
      const d = away(tile), range = RANGE * (1 << (tile.level - 1));
      if (d < range + AHEAD) {
        const parts = [];
        for (let q = 0; q < 4; q++) parts.push(want(tile.level - 1, tile.ix * 2 + (q & 1), tile.iz * 2 + (q >> 1), tile));
        if (d < range) {
          if (parts.every(function (p) { return p.ready; })) {
            parts.forEach(choose);
            return;
          }
          Game.ground.late++;
        }
      } else if (d > range + AHEAD * 2) {
        for (let q = 0; q < 4; q++) {
          const part = tiles.get(tileKey(tile.level - 1, tile.ix * 2 + (q & 1), tile.iz * 2 + (q >> 1)));
          if (part) drop(part);
        }
      }
    }
    tile.shown = frame;
  }

  Game.ground = {
    offsetLine: offsetLine,
    read: read,
    tiles: tiles,
    late: 0, // tiles that should have been ready by now, in this frame
    LEVEL0: CELLS,
    RANGE: RANGE,

    // Set by js/world/core.js:
    marksNear: function () { return []; },  // (x, z, size) -> stains of objects
    canPaint: function () { return true; }, // (tile) -> are those known yet?
    dress: function* () {},                 // (tile) add what stands on it to tile.extras
    undress: function () {},

    open: function (target) {
      scene = target;
      const b = land.base, x1 = b.x + (b.across - 1) * b.cell, z1 = b.z + (b.down - 1) * b.cell;
      const wide = Math.max(x1 - b.x, z1 - b.z);
      top = 1;
      while ((CELLS << top) < wide / 4 && top < 8) top++;
      const size = CELLS << top;
      roots = [];
      for (let ix = Math.floor(b.x / size); ix * size < x1; ix++) {
        for (let iz = Math.floor(b.z / size); iz * size < z1; iz++) roots.push([ix, iz]);
      }
    },

    update: function (x, z) {
      focus.set(x, z);
      frame++;
      Game.ground.late = 0;
      roots.forEach(function (r) { choose(want(top, r[0], r[1])); });
      tiles.forEach(function (tile) {
        if (!tile.ready) return;
        const show = tile.shown === frame;
        if (tile.mesh.visible !== show) tile.mesh.visible = tile.extras.visible = show;
      });
    },

    // Is everything near a spot there in full detail?
    hasDetail: function (x0, z0, size) {
      for (let x = x0; x < x0 + size; x += CELLS) {
        for (let z = z0; z < z0 + size; z += CELLS) {
          const tile = tiles.get(tileKey(0, Math.floor(x / CELLS), Math.floor(z / CELLS)));
          if (!tile || !tile.ready) return false;
        }
      }
      return true;
    },

    // For the editor: the heights changed between x0, z0 and x1, z1;
    // give the tiles there their new shape at once.
    reshape: function (x0, z0, x1, z1) {
      tiles.forEach(function (tile) {
        const m = tile.cell * 3;
        if (!tile.ready || tile.x > x1 + m || tile.z > z1 + m || tile.x + tile.size < x0 - m || tile.z + tile.size < z0 - m) return;
        for (const _ of shape(tile)) { /* all at once */ }
      });
    },

    // For the editor: what stands on the map changed in this box. The
    // finest tiles are built again (after the squares they need); the
    // others are painted and dressed again on the spot.
    refresh: function (x0, z0, x1, z1) {
      const list = [];
      tiles.forEach(function (tile) {
        if (tile.x > x1 || tile.z > z1 || tile.x + tile.size < x0 || tile.z + tile.size < z0) return;
        list.push(tile);
      });
      list.forEach(function (tile) {
        if (tile.level === 0) { if (!tile.gone) drop(tile); return; }
        if (!tile.ready) return;
        for (const _ of paint(tile)) { /* all at once */ }
        const shown = tile.mesh.visible;
        tile.extras.removeFromParent();
        Game.ground.undress(tile);
        tile.extras = new THREE.Group();
        for (const _ of Game.ground.dress(tile)) { /* all at once */ }
        tile.extras.visible = shown;
        scene.add(tile.extras);
      });
    },

    // For the editor: paint again where roads or stains have changed.
    repaint: function () {
      tiles.forEach(function (tile) {
        if (!tile.ready || tile.level > 2) return;
        const content = contentOf(tile);
        const now = JSON.stringify([
          content.strokes.map(function (s) { return [s.road.kind, s.road.width, s.road.line.slice(s.from, s.to + 1)]; }),
          Array.from(content.paint),
          tile.level ? 0 : touching(tile, Game.ground.marksNear(tile.x, tile.z, tile.size)),
        ]);
        if (tile.painted === now) return;
        tile.painted = now;
        for (const _ of paint(tile)) { /* all at once */ }
      });
    },
  };
})();
