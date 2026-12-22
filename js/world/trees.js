// ------------------------------------------------------------------
// The trees of woods: a few of each kind, used over and over. Up close
// they are real models, drawn many at a time; from 80 metres on
// (sooner in dense woods) they are flat pictures that turn to face you. The pictures are taken
// of the very same models when the game starts.
// ------------------------------------------------------------------
(function () {
  "use strict";

  const KINDS = { pine: 4, broadleaf: 3, bush: 3, alder: 3, deadTree: 3 }; // how many of each
  const CELL = 64, SHARP = 4; // pixels per picture; drawn this much finer first
  const LEVELS = 5;           // shrunken copies, down to 4 pixels
  const BUSH_REACH = 260;

  const shapes = {}; // kind -> [{ meshes: [{ geometry, texture }], size, height, placed, picture }]
  let sheet = null, total = 0;

  function build() {
    if (total) return;
    Object.keys(KINDS).forEach(function (kind) {
      shapes[kind] = [];
      for (let i = 0; i < KINDS[kind]; i++) {
        const shared = Game.placed, placed = {};
        Object.keys(shared).forEach(function (k) { placed[k] = []; });
        Game.placed = placed;
        const b = new Game.Builder(), group = new THREE.Group(), def = Game.models[kind];
        // At the origin, without the land: stains and obstacles come
        // out relative to the tree.
        const site = {
          blockCircle: function (x, z, r) { placed.colliders.push({ type: "circle", x: x, z: z, r: r }); },
          mark: function (k, x, z, hw, hd, o) {
            placed.marks.push({ kind: k, x: x, z: z, hw: hw, hd: hd, soft: o.soft, strength: o.strength, round: true });
          },
        };
        Game.withSeed(101 + i * 977, function () { def.build(b, site, Object.assign({}, def.defaults)); });
        Game.placed = shared;
        b.finish(group);
        const box = new THREE.Box3().setFromObject(group);
        const wide = 2 * Math.max(-box.min.x, box.max.x, -box.min.z, box.max.z);
        shapes[kind].push({
          meshes: group.children.map(function (m) {
            m.geometry.computeBoundingSphere();
            return { geometry: m.geometry, texture: m.userData.texture };
          }),
          size: Math.max(wide, box.max.y) * 1.02, height: box.max.y, placed: placed, picture: total++,
        });
      }
    });
  }

  // A shape's parts in one geometry over the atlas, so that a shape is
  // one draw, whatever textures it has.
  function merged(shape) {
    if (shape.merged) return shape.merged;
    const index = Game.atlas().index, lists = { position: [], normal: [], uv: [], color: [] }, which = [];
    shape.meshes.forEach(function (m) {
      Object.keys(lists).forEach(function (k) { lists[k].push(m.geometry.attributes[k].array); });
      for (let i = 0; i < m.geometry.attributes.position.count; i++) which.push(index[m.texture]);
    });
    const geo = new THREE.BufferGeometry();
    Object.keys(lists).forEach(function (k) {
      const size = k === "uv" ? 2 : 3, n = lists[k].reduce(function (sum, a) { return sum + a.length; }, 0);
      const all = new Float32Array(n);
      let o = 0;
      lists[k].forEach(function (a) { all.set(a, o); o += a.length; });
      geo.setAttribute(k, new THREE.BufferAttribute(all, size));
    });
    geo.setAttribute("tex", new THREE.BufferAttribute(new Uint8Array(which.length * 4).map(function (_, i) { return which[i >> 2]; }), 4));
    geo.computeBoundingSphere();
    return (shape.merged = geo);
  }

  function shapeOf(tree) {
    const list = shapes[tree.kind] || shapes.pine;
    return list[tree.seed % list.length];
  }

  // ---- Pictures ---------------------------------------------------
  // Every shape from the side, next to each other, plus smaller copies
  // that keep the same share of the picture filled: a bare tree must
  // not dissolve with distance, nor a fir grow fat.
  function takePictures(renderer) {
    const big = CELL * SHARP, target = new THREE.WebGLRenderTarget(big, big);
    const camera = new THREE.OrthographicCamera(-0.5, 0.5, 1, 0, 0.1, 60);
    const scene = new THREE.Scene(), raw = new Uint8Array(big * big * 4);
    const levels = [];
    for (let l = 0; l < LEVELS; l++) {
      levels.push({ data: new Uint8Array((CELL >> l) * total * (CELL >> l) * 4), width: (CELL >> l) * total, height: CELL >> l });
    }
    const plain = {}; // the textures themselves, unlit
    const material = function (tex) {
      return plain[tex] || (plain[tex] = new THREE.ShaderMaterial({
        uniforms: { map: { value: Game.textures[tex] } }, vertexColors: true, side: THREE.DoubleSide,
        vertexShader: "varying vec2 vUv; varying vec3 vTint; void main() { vUv = uv; vTint = color;" +
          " gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
        fragmentShader: "uniform sampler2D map; varying vec2 vUv; varying vec3 vTint; void main() {" +
          " vec4 t = texture2D(map, vUv); if (t.a < 0.5) discard; gl_FragColor = vec4(t.rgb * vTint, 1.0); }",
      }));
    };
    const before = renderer.getRenderTarget(), clear = new THREE.Color(), alpha = renderer.getClearAlpha();
    renderer.getClearColor(clear);
    renderer.setClearColor(0x000000, 0);
    Object.keys(shapes).forEach(function (kind) {
      shapes[kind].forEach(function (shape) {
        scene.clear();
        shape.meshes.forEach(function (m) { scene.add(new THREE.Mesh(m.geometry, material(m.texture))); });
        const s = shape.size;
        camera.left = -s / 2; camera.right = s / 2; camera.bottom = 0; camera.top = s;
        camera.position.set(0, 0, 30);
        camera.updateProjectionMatrix();
        renderer.setRenderTarget(target);
        renderer.clear();
        renderer.render(scene, camera);
        renderer.readRenderTargetPixels(target, 0, 0, big, big, raw);
        let filled = 0;
        for (let i = 3; i < raw.length; i += 4) if (raw[i]) filled++;
        filled /= big * big;
        levels.forEach(function (level, l) {
          const n = CELL >> l, step = big / n, cells = [];
          for (let y = 0; y < n; y++) {
            for (let x = 0; x < n; x++) {
              let r = 0, g = 0, b = 0, a = 0;
              for (let j = 0; j < step; j++) {
                for (let i = 0; i < step; i++) {
                  const o = ((y * step + j) * big + x * step + i) * 4;
                  if (raw[o + 3]) { r += raw[o]; g += raw[o + 1]; b += raw[o + 2]; a++; }
                }
              }
              if (a) cells.push({ o: (y * level.width + shape.picture * n + x) * 4, a: a, c: [r / a, g / a, b / a] });
            }
          }
          cells.sort(function (p, q) { return q.a - p.a; });
          cells.slice(0, Math.max(1, Math.round(filled * n * n * 1.1))).forEach(function (c) {
            level.data.set([c.c[0], c.c[1], c.c[2], 255], c.o);
          });
        });
      });
    });
    renderer.setRenderTarget(before);
    renderer.setClearColor(clear, alpha);
    target.dispose();
    Object.keys(plain).forEach(function (k) { plain[k].dispose(); });
    sheet = new THREE.DataTexture(levels[0].data, levels[0].width, levels[0].height);
    sheet.mipmaps = levels;
    sheet.magFilter = THREE.NearestFilter;
    sheet.minFilter = THREE.NearestMipmapNearestFilter;
    sheet.generateMipmaps = false;
    sheet.needsUpdate = true;
  }

  let material = null;
  function pictureMaterial() {
    if (material) return material;
    const g = Game.glsl;
    return (material = new THREE.ShaderMaterial({
      uniforms: Object.assign({ uSheet: { value: sheet } }, Game.uniforms),
      side: THREE.DoubleSide,
      vertexShader: [
        g.vertexCommon, g.lightVertex, g.fadeVertex,
        "attribute vec4 place; attribute vec4 look;", // x, y, z, size; picture, reach, tone, range of the model
        "varying vec2 vUv; varying vec3 vTint; varying vec3 vLight;",
        "varying vec3 vWorld; varying vec3 vNormal2; varying float vDist;",
        "void main() {",
        "  vec3 base = (modelMatrix * vec4(place.xyz, 1.0)).xyz;",
        "  vec2 way = cameraPosition.xz - base.xz; float d = length(way); way /= max(d, 0.01);",
        // Far off there are fewer trees, each standing in for several.
        "  float size = place.w * (1.0 + clamp((d - 350.0) / 900.0, 0.0, 1.6));",
        "  vWorld = base + vec3(way.y, 0.0, -way.x) * position.x * size;",
        "  vWorld.y += position.y * place.w * (1.0 + clamp((d - 350.0) / 2500.0, 0.0, 0.5));",
        "  vUv = vec2((look.x + 0.5 + position.x * 0.98) / " + total.toFixed(1) + ", position.y * 0.99);",
        "  vNormal2 = normalize(vec3(way.x, 0.45, way.y));",
        "  vTint = vec3(look.z); vLight = daylight(vNormal2);",
        "  vec4 mv = viewMatrix * vec4(vWorld, 1.0); vDist = length(mv.xyz);",
        "  gl_Position = projectionMatrix * mv;",
        "  if (faded(base.xz, look.w, look.y)) gl_Position = " + g.nowhere + ";",
        "}",
      ].join("\n"),
      fragmentShader: [
        "uniform sampler2D uSheet;", g.bayer, g.lightFragment, g.fadeFragment,
        "varying vec2 vUv; varying vec3 vTint; varying vec3 vLight;",
        "void main() {",
        "  if (unseen()) discard;",
        "  vec4 t = texture2D(uSheet, vUv); if (t.a < 0.5) discard;",
        "  gl_FragColor = vec4(mix(t.rgb * vTint * capped(vLight + lamps()), uFogColor, fogAmount()), 1.0);",
        "}",
      ].join("\n"),
    }));
  }

  let card = null;
  function pictures(list, x, z, size) {
    if (!card) {
      card = new THREE.BufferGeometry();
      card.setAttribute("position", new THREE.Float32BufferAttribute([-0.5, 0, 0, 0.5, 0, 0, 0.5, 1, 0, -0.5, 1, 0], 3));
      card.setIndex([0, 1, 2, 0, 2, 3]);
    }
    const geo = new THREE.InstancedBufferGeometry();
    geo.index = card.index;
    geo.setAttribute("position", card.attributes.position);
    const place = new Float32Array(list.length * 4), look = new Float32Array(list.length * 4);
    let low = Infinity, high = -Infinity;
    list.forEach(function (t, i) {
      const shape = shapeOf(t);
      place[i * 4] = t.x - x; place[i * 4 + 1] = t.y; place[i * 4 + 2] = t.z - z;
      place[i * 4 + 3] = shape.size * t.scale;
      look[i * 4] = shape.picture;
      look[i * 4 + 1] = t.kind === "bush" ? Math.min(BUSH_REACH, t.reach) : t.reach;
      look[i * 4 + 3] = t.full;
      look[i * 4 + 2] = 0.85 + (t.seed % 64) / 64 * 0.25;
      low = Math.min(low, t.y); high = Math.max(high, t.y + 14);
    });
    geo.setAttribute("place", new THREE.InstancedBufferAttribute(place, 4));
    geo.setAttribute("look", new THREE.InstancedBufferAttribute(look, 4));
    geo.instanceCount = list.length;
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(size / 2, (low + high) / 2, size / 2),
      Math.hypot(size / 2, size / 2, (high - low) / 2) + 8);
    const mesh = new THREE.Mesh(geo, pictureMaterial());
    mesh.position.set(x, 0, z);
    mesh.matrixAutoUpdate = false;
    mesh.updateMatrix();
    return mesh;
  }

  // Real models for the trees of one square, one draw per shape in
  // each piece of 32 m: small pieces, as these are by far the most
  // work to draw. A generator.
  const PIECE = 32;
  function* models(list, group) {
    const groups = {};
    list.forEach(function (t) {
      const s = shapeOf(t), x = Math.floor(t.x / PIECE) * PIECE, z = Math.floor(t.z / PIECE) * PIECE;
      const key = [s.picture, t.full, x, z].join();
      (groups[key] = groups[key] || { shape: s, full: t.full, trees: [], x: x, z: z }).trees.push(t);
    });
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
    const at = new THREE.Vector3(), size = new THREE.Vector3();
    for (const key of Object.keys(groups)) {
      const g = groups[key], trees = g.trees, matrices = new Float32Array(trees.length * 16);
      for (let i = 0; i < trees.length; i++) {
        const t = trees[i];
        m.compose(at.set(t.x, t.y, t.z), q.setFromAxisAngle(up, t.rotY), size.setScalar(t.scale)).toArray(matrices, i * 16);
        if (i % 64 === 63) yield;
      }
      const mesh = new THREE.InstancedMesh(merged(g.shape), Game.atlasMaterial("tree", { reach: g.full }), 1);
      mesh.instanceMatrix = new THREE.InstancedBufferAttribute(matrices, 16);
      mesh.count = trees.length;
      mesh.computeBoundingSphere();
      mesh.userData.range = { x: g.x, z: g.z, size: PIECE, to: g.full };
      group.add(mesh);
      yield;
    }
  }

  Game.trees = {
    KINDS: KINDS,
    shapeOf: shapeOf,
    merged: merged,
    pictures: pictures,
    models: models,
    init: function (renderer) {
      build();
      if (!sheet) takePictures(renderer);
    },
    get sheet() { return sheet; },
    get shapes() { return shapes; },
  };
})();
