// ------------------------------------------------------------------
// Everything that can be carried.
//
//   Game.defineItem("bread", {
//     label    "Bread"            its name on screen
//     many     "loaves of bread"  the same for several (default: label + "s")
//     note     a few words about it, shown next to the pointer in the pack
//     stack    how many go together in one slot (default 10; 1: none)
//     model(b) the thing itself, for its picture in the pack: at any
//              size, y up. Things that are held use their build instead.
//              One bold shape that says what it is: it is seen small.
//     view     [x, y, z] how it is turned for that picture, in radians
//              (about y first, then x, then z)
//     short    for long things: that much of their length in the picture,
//              or they come out as a line
//     build(b) draws it in the hand. Whatever has this can be held: it may
//              go in quick access and in the left hand. This and the
//              rest of what held things can have: js/held.js
//     primary  true: for the right hand only
//     putAway  true: lowered out of sight when not used for a while
//              (putAwayAfter in js/config.js); without it, always in view
//   })
//
// The pictures are not drawn but taken: of the model, in its own
// textures, by one low light from the left, a few pixels across.
// ------------------------------------------------------------------
(function () {
  "use strict";

  const V = function (x, y, z) { return new THREE.Vector3(x, y, z); };
  const SIZE = 24, FINER = 4; // pixels across; each the mean of FINER x FINER

  const icons = {};
  let studio = null;
  Game.itemIcon = function (name) { return icons[name] || (icons[name] = photograph(name)); };

  function photograph(name) {
    const def = Game.items[name], group = new THREE.Group();
    Game.withSeed(Game.hashSeed("item:" + name), function () {
      const b = new Game.Builder();
      b.grime = null;
      (def.model || def.build)(b);
      b.finish(group);
    });
    if (def.short) group.children.forEach(function (m) { m.geometry.scale(1, def.short, 1); });
    const turn = new THREE.Quaternion().setFromEuler(new THREE.Euler().fromArray((def.view || [0.45, 0.5, 0]).concat("ZXY")));
    const box = new THREE.Box3(), p = V(0, 0, 0);
    group.children.forEach(function (m) {
      const at = m.geometry.attributes.position;
      for (let i = 0; i < at.count; i++) box.expandByPoint(p.fromBufferAttribute(at, i).applyQuaternion(turn));
      m.material = new THREE.MeshLambertMaterial({ map: Game.textures[m.userData.texture], vertexColors: true, side: THREE.DoubleSide, flatShading: true });
    });
    if (!studio) {
      studio = new THREE.Scene();
      const key = new THREE.DirectionalLight(0xfff0dc, 4.2), low = new THREE.DirectionalLight(0x8a93a0, 0.5);
      key.position.set(-0.75, 1, 0.75); low.position.set(1, -0.1, 0.5);
      studio.add(key, low, new THREE.AmbientLight(0xffffff, 1.5));
    }
    group.quaternion.copy(turn);
    studio.add(group);
    const c = box.getCenter(V(0, 0, 0)), size = box.getSize(V(0, 0, 0)), r = Math.max(size.x, size.y) / 2 * SIZE / (SIZE - 1);
    const camera = new THREE.OrthographicCamera(c.x - r, c.x + r, c.y + r, c.y - r, 0.01, size.z + 4);
    camera.position.z = box.max.z + 1;
    const big = SIZE * FINER, target = new THREE.WebGLRenderTarget(big, big), raw = new Uint8Array(big * big * 4);
    const renderer = Game.screen.renderer, was = renderer.getRenderTarget(), color = renderer.getClearColor(new THREE.Color()), alpha = renderer.getClearAlpha();
    renderer.setRenderTarget(target);
    renderer.setClearColor(0x000000, 0);
    renderer.clear();
    renderer.render(studio, camera);
    renderer.readRenderTargetPixels(target, 0, 0, big, big, raw);
    renderer.setRenderTarget(was);
    renderer.setClearColor(color, alpha);
    studio.remove(group);
    target.dispose();
    group.children.forEach(function (m) { m.geometry.dispose(); m.material.dispose(); });

    const canvas = document.createElement("canvas"), pen = canvas.getContext("2d"), image = pen.createImageData(SIZE, SIZE);
    canvas.width = canvas.height = SIZE;
    for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) {
      const sum = [0, 0, 0], i = (y * SIZE + x) * 4;
      let n = 0;
      for (let v = 0; v < FINER; v++) for (let u = 0; u < FINER; u++) {
        const k = ((big - 1 - (y * FINER + v)) * big + x * FINER + u) * 4;
        if (raw[k + 3] < 128) continue;
        n++;
        for (let j = 0; j < 3; j++) sum[j] += raw[k + j];
      }
      if (n < FINER * FINER * 0.4) continue;
      const grey = (sum[0] * 0.3 + sum[1] * 0.59 + sum[2] * 0.11) / n;
      for (let j = 0; j < 3; j++) image.data[i + j] = Math.round((sum[j] / n * 0.85 + grey * 0.15) / 7) * 7; // few shades, a little drained
      image.data[i + 3] = 255;
    }
    pen.putImageData(image, 0, 0);
    return canvas;
  }

  // "3 apples", "a knife"
  Game.itemsNamed = function (name, count) {
    const def = Game.items[name], one = def.label.toLowerCase();
    return count > 1 ? count + " " + (def.many || one + "s") : (def.one || (/^[aeiou]/.test(one) ? "an " : "a ") + one);
  };

  // ---- Goods ------------------------------------------------------

  Game.defineItem("gold", {
    label: "Gold", one: "a gold piece", many: "gold pieces", note: "what everything is paid with", stack: 50,
    view: [0.42, 0, 0],
    model: function (b) {
      const coin = function (x, y, z, turn) {
        b.at(x, y, z, turn || { y: Game.rng() * 6 }, function () { b.lathe("coinEdge", [[1, 0], [1, 0.26]], 14, { cap: "coin", bottom: true }); });
      };
      // A short pile, and one great coin stood up against it, face on.
      [[0, 0], [0.08, 0], [-0.06, 0], [0.05, 0]].forEach(function (c, i) { coin(c[0] - 0.62, i * 0.3, c[1] - 0.6); });
      coin(0.52, 0.86, 0.75, { x: 1.2, z: -0.12 });
    },
  });
  Game.defineItem("bread", {
    label: "Bread", one: "a loaf of bread", many: "loaves of bread", note: "dark rye, a day old",
    view: [0.75, 0.15, 0.32],
    model: function (b) {
      const ring = function (x, w, h) { return { at: [x, h * 0.75, 0], w: h, h: w }; };
      b.loft("crust", [ring(-1.05, 0.2, 0.16), ring(-0.94, 0.42, 0.32), ring(-0.55, 0.58, 0.46), ring(0, 0.62, 0.52), ring(0.55, 0.58, 0.46), ring(0.94, 0.42, 0.32), ring(1.05, 0.2, 0.16)], 10, { start: true, end: true, side: [0, 1, 0] });
      // Slashed across before it went in the oven: pale and risen there.
      [-0.62, -0.2, 0.22, 0.64].forEach(function (x) {
        const h = 0.75 * 0.5 + 0.5 - Math.abs(x) * 0.16;
        const p = [[-0.2, -0.34, -0.09], [-0.02, -0.02, 0.02], [0.16, 0.3, -0.09]].map(function (o) { return V(x + o[0], h + o[2] + 0.02, o[1]); });
        b.tube("crumb", p[0], p[1], 0.03, 0.095, 5, { cap: "crumb" }); b.tube("crumb", p[1], p[2], 0.095, 0.03, 5, { cap: "crumb" });
      });
    },
  });
  Game.defineItem("apple", {
    label: "Apple", note: "small and sour",
    view: [0.3, 0.2, 0.1],
    model: function (b) {
      b.lathe("appleSkin", [[0.2, 0.06], [0.4, 0], [0.62, 0.24], [0.78, 0.66], [0.83, 1.02], [0.72, 1.36], [0.44, 1.52], [0.18, 1.42], [0.04, 1.26]], 11, { bottom: true });
      b.beam("beam", V(0, 1.26, 0), V(0.12, 1.92, 0), 0.11);
      b.quad("stalk", V(0.08, 1.66, 0.02), V(0.42, 1.6, 0.16), V(0.86, 1.94, 0.1), V(0.44, 1.98, -0.06), { double: true });
    },
  });
  Game.defineItem("turnip", {
    label: "Turnip", note: "soup, most days",
    view: [0.2, 0.3, -0.35],
    model: function (b) {
      b.lathe("turnipSkin", [[0.02, -0.75], [0.07, -0.4], [0.22, -0.05], [0.62, 0.14], [0.84, 0.5], [0.76, 0.86], [0.42, 1.06], [0.16, 1.1]], 10, { v: 0 });
      // The greens, still on: a stalk each, widening into a leaf.
      [[-0.62, 0.9, 0.1], [-0.16, 1.2, -0.12], [0.3, 1.1, 0.1], [0.72, 0.8, -0.05]].forEach(function (s) {
        const root = V(s[0] * 0.12, 1.04, 0), mid = V(s[0] * 0.62, 1.04 + s[1] * 0.5, s[2]), tip = V(s[0] * 1.25, 1.04 + s[1], s[2] * 1.5);
        b.tube("stalk", root, mid, 0.07, 0.07, 5, { cap: "stalk" });
        b.loft("stalk", [0, 0.5, 1].map(function (k) { const p = mid.clone().lerp(tip, k); return { at: [p.x, p.y, p.z], w: [0.07, 0.21, 0.05][k * 2], h: 0.05 }; }), 6, { start: true, end: true });
      });
    },
  });
  Game.defineItem("rope", {
    label: "Rope", one: "a coil of rope", many: "coils of rope", note: "ten paces of hemp", stack: 1,
    view: [0.8, 0.3, 0],
    model: function (b) {
      const at = function (a, r, y) { return V(Math.sin(a) * r, y, Math.cos(a) * r); };
      const N = 11;
      for (let k = 0; k < 5; k++) { // turns, one on another, none quite true
        const r = 1 + Game.rand(-0.07, 0.07), x = Game.rand(-0.05, 0.05), z = Game.rand(-0.05, 0.05);
        for (let i = 0; i < N; i++) {
          const p = at(i / N * 6.283, r, k * 0.17 + 0.1), q = at((i + 1) / N * 6.283, r, k * 0.17 + 0.1);
          p.x += x; q.x += x; p.z += z; q.z += z;
          b.tube("hemp", p, q, 0.115, 0.115, 5, { v: 0 });
        }
      }
      // The end, wound round to hold it, and hanging out.
      [[0.9, 0], [0.98, 0.03]].forEach(function (w) {
        const c = at(w[0], 1, 0.45), round = [[-0.25, -0.5], [-0.27, 0.48], [0.25, 0.52], [0.26, -0.45]].map(function (o) { return V(c.x * (1 + o[0]), c.y + o[1], c.z * (1 + o[0]) + w[1]); });
        round.forEach(function (p, i) { b.tube("hemp", p, round[(i + 1) % 4], 0.1, 0.1, 5, { v: 0 }); });
      });
      b.tube("hemp", V(0.95, 0.1, 0.75), V(1.35, 0.08, 1.25), 0.1, 0.1, 5, { v: 0, cap: "hemp" });
    },
  });
  Game.defineItem("waterskin", {
    label: "Waterskin", note: "goat hide, half full", stack: 1,
    view: [0.1, 0.1, -0.12],
    model: function (b) {
      const ring = function (y, w, d, x) { return { at: [x || 0, y, 0], w: w, h: d }; };
      b.loft("hide", [ring(0, 0.34, 0.2), ring(0.12, 0.62, 0.36), ring(0.45, 0.78, 0.46), ring(0.85, 0.66, 0.38, 0.02), ring(1.15, 0.4, 0.26, 0.05), ring(1.34, 0.19, 0.17, 0.08), ring(1.62, 0.2, 0.17, 0.1)], 9, { start: true, end: true });
      b.loft("hemp", [ring(1.28, 0.25, 0.22, 0.075), ring(1.42, 0.25, 0.22, 0.085)], 9, { start: true, end: true });
      b.tube("clubEnd", V(0.1, 1.6, 0), V(0.12, 1.92, 0), 0.13, 0.15, 7, { cap: "clubEnd" }); // the stopper
      // A cord over the shoulder.
      const cord = [[0.05, 1.36], [-0.5, 1.66], [-0.95, 1.5], [-1.08, 1.0], [-0.92, 0.5], [-0.66, 0.3]];
      cord.forEach(function (s, i) { if (i) b.beam("hemp", V(cord[i - 1][0], cord[i - 1][1], 0.05), V(s[0], s[1], 0.05), 0.1); });
    },
  });

  // ---- Things to hold ---------------------------------------------

  Game.defineItem("lantern", {
    label: "Lantern", note: "for either hand, after dark", stack: 1,
    view: [0.3, 0.1, 0],
    // The glow behind the glass: a short loop of small pictures, in
    // visible steps. See "lampGlass" in textures.js.
    animate: function (t) {
      const frame = Math.floor(t * 9) % Game.LAMP_FRAMES;
      Game.material("lampGlass").uniforms.map.value = Game.textures["lampGlass" + (frame || "")];
    },
    light: { x: 0, y: -0.175, z: 0, color: [1, 0.6, 0.27], radius: 13, strength: 3.6 },
    build: function (b) {
      const turned = Game.heldArm.y; // square to the forearm
      b.at(0, 0, 0, turned, function () {
        // Wire handle, running through the fist.
        b.beam("lampIron", V(-0.06, 0, 0), V(0.06, 0, 0), 0.011);
        [-1, 1].forEach(function (s) {
          b.beam("lampIron", V(s * 0.06, 0.004, 0), V(s * 0.058, -0.1, 0), 0.009);
        });
      });
      b.at(0, 0, 0, 0.42, function () { // turned to show two panes
        const turn = { twist: Math.PI / 4 };
        b.lathe("lampIron", [[0.108, -0.115], [0.05, -0.078], [0.05, -0.06]], 4, Object.assign({ bottom: true }, turn));
        b.box("lampGlass", 0.112, 0.125, 0.112, 0, -0.24, 0, { open: "top bottom" });
        [-1, 1].forEach(function (x) {
          [-1, 1].forEach(function (z) { b.box("lampIron", 0.015, 0.125, 0.015, x * 0.057, -0.24, z * 0.057, { open: "top bottom" }); });
        });
        b.box("lampIron", 0.146, 0.026, 0.146, 0, -0.266, 0);
      });
    },
  });

  // Weapons: for the right hand, and put away between uses. Built along the grip, +y out past the thumb, the edge towards -z.
  Game.defineItem("knife", {
    label: "Knife", note: "a weapon: quick, but short", stack: 1, primary: true, putAway: true,
    view: [0, 0.5, -0.8], short: 0.72,
    grip: "along",
    weapon: { reach: 1.5, hit: 0.18, sound: 1.25 },
    swing: "stab",
    build: function (b) {
      b.at(0, 0, 0, 0.95, function () { // turned a little in the hand, so its side shows
        b.loft("knifeGrip", [ // a scale of ash either side, swelling at the butt
          { at: [0, -0.082, 0.004], w: 0.012, h: 0.017 }, { at: [0, -0.07, 0.003], w: 0.015, h: 0.021 },
          { at: [0, -0.01, 0], w: 0.012, h: 0.016 }, { at: [0, 0.056, 0], w: 0.013, h: 0.018 },
        ], 6, { start: true, end: true, turn: 0.5 });
        b.box("lampIron", 0.03, 0.012, 0.046, 0, 0.052, 0); // the bolster
        // The blade: a straight back, the edge curving up to meet it.
        const back = 0.014, edge = [[0.062, -0.019], [0.13, -0.021], [0.19, -0.013], [0.225, 0.002], [0.245, 0.013]], thick = 0.0035;
        const v = function (y) { return (y - 0.062) / 0.183; }, u = function (z) { return (back - z) / 0.035; };
        [-1, 1].forEach(function (s) {
          for (let i = 0; i + 1 < edge.length; i++) {
            const a = edge[i], c = edge[i + 1];
            const p = [V(s * thick, a[0], back), V(0, a[0], a[1]), V(0, c[0], c[1]), V(s * thick, c[0], back)];
            const uv = [[0, v(a[0])], [u(a[1]), v(a[0])], [u(c[1]), v(c[0])], [0, v(c[0])]];
            if (s > 0) b.quad("blade", p[0], p[1], p[2], p[3], { uv: uv });
            else b.quad("blade", p[3], p[2], p[1], p[0], { uv: uv.reverse() });
          }
        });
        b.quad("blade", V(-thick, 0.062, back), V(thick, 0.062, back), V(thick, 0.245, back), V(-thick, 0.245, back), { uv: [[0, 0], [0.15, 0], [0.15, 1], [0, 1]] });
      });
    },
  });

  Game.defineItem("club", {
    label: "Club", note: "a weapon: slow and heavy", stack: 1, primary: true, putAway: true,
    view: [0, 0.4, -0.8], short: 0.55,
    grip: "along",
    hold: { x: 0.02, y: -0.29, rz: -0.26, wrist: -0.85 }, // up along the side, not across the view
    weapon: { reach: 1.9, hit: 0.3, sound: 0.8 },
    swing: "blow",
    build: function (b) {
      // A length of ash cut below the fork: crooked, thickening to a
      // knotted head, with a strip of hide wound round the grip.
      const ring = function (y, x, z, r) { return { at: [x, y, z], w: r, h: r * 0.94 }; };
      b.loft("clubWood", [
        ring(-0.125, 0.004, 0.004, 0.017), ring(-0.115, 0.004, 0.003, 0.021), ring(0.07, 0, 0, 0.018), ring(0.2, -0.006, -0.008, 0.023),
        ring(0.31, 0.004, -0.004, 0.032), ring(0.37, 0.006, 0, 0.045), ring(0.43, 0.004, 0.004, 0.047), ring(0.48, 0, 0.002, 0.041), ring(0.5, 0, 0, 0.026),
      ], 7, { start: "clubEnd", end: "clubEnd" });
      b.loft("gripHide", [ring(-0.088, 0.003, 0.002, 0.023), ring(0.075, 0, 0, 0.0215)], 7, { start: true, end: true });
      [[0.4, 0.8, 0.05], [0.34, 3.4, 0.036], [0.45, 4.9, 0.044], [0.22, 2.1, 0.022]].forEach(function (k) { // stubs of twigs
        const x = Math.cos(k[1]) * k[2], z = Math.sin(k[1]) * k[2];
        b.tube("clubWood", V(x * 0.7, k[0] - 0.012, z * 0.7), V(x * 1.28, k[0] + 0.006, z * 1.28), 0.014, 0.008, 5, { cap: "clubEnd" });
      });
    },
  });
})();
