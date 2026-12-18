// ------------------------------------------------------------------
// The editor's 3D view: the world as the game draws it, seen from a
// camera that circles a point on the ground, from a bird's eye down to
// standing height. The brushes and notes work here as on the map.
//
//   Game.view3d.target      { x, z }: the point the camera looks at
//   Game.view3d.pick(px, py) -> [x, z] on the ground under the mouse, or null
//   Game.view3d.orbit(dx, dy), pan(dx, dy), zoom(k)
//   Game.view3d.render(overlay)  overlay: { brush, lasso, line, selected }
//   Game.view3d.refresh(box)     what stands on the map changed there
// ------------------------------------------------------------------
(function () {
  "use strict";

  const G = Game.editorGround;
  const canvas = document.getElementById("view3d");
  let renderer = null, scene = null, camera = null, started = false;
  const target = { x: 0, z: 0 };
  const orbit = { yaw: 0.6, pitch: 0.75, dist: 600 };
  let W = 0, H = 0;

  function start() {
    if (started) return;
    started = true;
    renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    scene = new THREE.Scene();
    scene.background = new THREE.Color(0x9b978b);
    camera = new THREE.PerspectiveCamera(55, 1, 0.5, 12000);
    // A long, light haze: far land fades, but nothing is hidden.
    const U = Game.uniforms;
    U.uFogColor.value.set(0x9b978b);
    U.uFogNear.value = 900; U.uFogFar.value = 9000; U.uFogMost.value = 0.55; U.uFogGone.value = 1e6;
    // A low sun from the north-west, as on the map: every hill shows.
    U.uSunDir.value.set(-0.55, 0.6, -0.45).normalize();
    U.uSunColor.value.setRGB(0.78, 0.75, 0.66);
    U.uAmbientSky.value.setRGB(0.5, 0.5, 0.47);
    U.uAmbientGround.value.setRGB(0.22, 0.21, 0.18);
    Game.world.show(scene, renderer);
    resize();
    window.addEventListener("resize", resize);
    buildMarks();
  }
  function resize() {
    if (!renderer) return;
    W = window.innerWidth; H = window.innerHeight;
    renderer.setSize(W, H, false);
    camera.aspect = W / H;
    camera.updateProjectionMatrix();
  }

  function place() {
    const ground = G.heightAt(target.x, target.z);
    const c = Math.cos(orbit.pitch), d = orbit.dist;
    camera.position.set(target.x + Math.sin(orbit.yaw) * c * d, ground + Math.sin(orbit.pitch) * d, target.z + Math.cos(orbit.yaw) * c * d);
    // Never under the ground, whatever the hills do.
    const under = G.heightAt(camera.position.x, camera.position.z) + 2;
    if (camera.position.y < under) camera.position.y = under;
    camera.lookAt(target.x, ground, target.z);
    camera.updateMatrixWorld();
  }

  // ---- Picking the ground --------------------------------------------
  // March along the ray from the camera until it goes under the ground,
  // then close in on the spot.
  const ray = new THREE.Vector3();
  function pick(px, py) {
    if (!started) return null;
    ray.set(px / W * 2 - 1, -(py / H) * 2 + 1, 0.5).unproject(camera).sub(camera.position).normalize();
    const o = camera.position;
    let t = 0, step = Math.max(1, orbit.dist / 200), prev = 0;
    for (let i = 0; i < 2000 && t < 14000; i++) {
      const x = o.x + ray.x * t, z = o.z + ray.z * t, y = o.y + ray.y * t;
      if (y < G.heightAt(x, z)) {
        let a = prev, b = t;
        for (let k = 0; k < 24; k++) {
          const m = (a + b) / 2;
          if (o.y + ray.y * m < G.heightAt(o.x + ray.x * m, o.z + ray.z * m)) b = m; else a = m;
        }
        return [o.x + ray.x * b, o.z + ray.z * b];
      }
      prev = t;
      t += step;
      step *= 1.01;
    }
    return null;
  }

  // ---- Marks on the ground: brush ring, notes, lasso -------------------
  let ring = null, lassoLine = null, drawLine = null, selLine = null, selKey = null, startLine = null;
  const noteLines = new THREE.Group();
  const LIFT = 0.6;
  function draped(points, closed, color, width) {
    const out = [];
    for (let i = 0; i < points.length - (closed ? 0 : 1); i++) {
      const a = points[i], b = points[(i + 1) % points.length];
      const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 4));
      for (let k = 0; k < n; k++) {
        const x = a[0] + (b[0] - a[0]) * k / n, z = a[1] + (b[1] - a[1]) * k / n;
        out.push(new THREE.Vector3(x, G.heightAt(x, z) + LIFT + orbit.dist * 0.002, z));
      }
    }
    if (!closed && points.length) { const p = points[points.length - 1]; out.push(new THREE.Vector3(p[0], G.heightAt(p[0], p[1]) + LIFT, p[1])); }
    const line = new (closed ? THREE.LineLoop : THREE.Line)(new THREE.BufferGeometry().setFromPoints(out),
      new THREE.LineBasicMaterial({ color: color, depthTest: false, transparent: true, opacity: 0.95 }));
    line.renderOrder = 20;
    line.frustumCulled = false;
    return line;
  }
  function circle(x, z, r) {
    const pts = [], n = Math.min(160, Math.max(32, Math.round(r)));
    for (let i = 0; i < n; i++) pts.push([x + Math.cos(i / n * Math.PI * 2) * r, z + Math.sin(i / n * Math.PI * 2) * r]);
    return pts;
  }
  function dispose(obj) { if (obj) { obj.removeFromParent(); obj.geometry.dispose(); obj.material.dispose(); } }
  function buildMarks() { scene.add(noteLines); }
  let notesKey = "";
  function updateNotes() {
    const shown = Game.editor.notesShown;
    const key = shown + JSON.stringify(Game.notes.list.map(function (n) { return [n.area, n.status, n === Game.notes.selected]; }));
    if (key === notesKey) return;
    notesKey = key;
    noteLines.children.slice().forEach(dispose);
    if (!shown) return;
    Game.notes.list.forEach(function (n) {
      if (!n.thread.length && n !== Game.notes.selected) return;
      const pts = n.area.points || circle(n.area.x, n.area.z, n.area.radius);
      const color = n.status === "done" ? 0x9a9a92 : Game.notes.COLORS[n.by];
      noteLines.add(draped(pts, true, color));
    });
  }

  // Notes' numbers, drawn on a flat layer over the picture.
  const labels = document.getElementById("labels3d");
  function updateLabels() {
    labels.innerHTML = "";
    const v = new THREE.Vector3();
    // The start, and the way you face there.
    const sp = (overlay3 && overlay3.spawn) || G.map.spawn;
    v.set(sp.x, G.heightAt(sp.x, sp.z) + 2, sp.z).project(camera);
    if (v.z < 1 && Math.abs(v.x) < 1.1 && Math.abs(v.y) < 1.1) {
      const el = document.createElement("div");
      el.className = "label3d start";
      el.textContent = "Start";
      el.style.left = ((v.x + 1) / 2 * W) + "px";
      el.style.top = ((1 - v.y) / 2 * H) + "px";
      labels.appendChild(el);
    }
    // People: their names, where they will stand.
    (G.map.people || []).forEach(function (p) {
      v.set(p.x, G.heightAt(p.x, p.z) + 2, p.z).project(camera);
      if (v.z > 1 || Math.abs(v.x) > 1.1 || Math.abs(v.y) > 1.1) return;
      const el = document.createElement("div");
      el.className = "label3d person";
      el.textContent = p.name;
      el.style.left = ((v.x + 1) / 2 * W) + "px";
      el.style.top = ((1 - v.y) / 2 * H) + "px";
      labels.appendChild(el);
    });
    (G.map.wagons || []).forEach(function (c) {
      v.set(c.x, G.heightAt(c.x, c.z) + 2.5, c.z).project(camera);
      if (v.z > 1 || Math.abs(v.x) > 1.1 || Math.abs(v.y) > 1.1) return;
      const el = document.createElement("div");
      el.className = "label3d person";
      el.textContent = "Cart";
      el.style.left = ((v.x + 1) / 2 * W) + "px";
      el.style.top = ((1 - v.y) / 2 * H) + "px";
      labels.appendChild(el);
    });
    if (!Game.editor.notesShown) return;
    Game.notes.list.forEach(function (n) {
      if (!n.thread.length) return;
      const c = Game.notes.centreOf(n);
      v.set(c[0], G.heightAt(c[0], c[1]) + 3, c[1]).project(camera);
      if (v.z > 1 || Math.abs(v.x) > 1.1 || Math.abs(v.y) > 1.1) return;
      const el = document.createElement("div");
      el.className = "label3d" + (n.status === "done" ? " done" : "");
      el.textContent = Game.notes.numberOf(n);
      el.style.color = n.status === "done" ? "#9a9a92" : Game.notes.COLORS[n.by];
      el.style.left = ((v.x + 1) / 2 * W) + "px";
      el.style.top = ((1 - v.y) / 2 * H) + "px";
      el.onclick = function () { Game.notes.select(n, false); };
      labels.appendChild(el);
    });
  }

  let last = performance.now();
  let overlay3 = null;
  function render(overlay) {
    overlay3 = overlay;
    const now = performance.now(), dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    place();
    Game.uniforms.uTime.value += dt;
    Game.world.follow(camera.position.x, camera.position.z);
    Game.jobs.run();
    updateNotes();
    dispose(ring); ring = null;
    if (overlay && overlay.brush) { ring = draped(circle(overlay.brush.x, overlay.brush.z, overlay.brush.size), true, 0xffffff); scene.add(ring); }
    dispose(lassoLine); lassoLine = null;
    if (overlay && overlay.lasso && overlay.lasso.length > 1) { lassoLine = draped(overlay.lasso, false, overlay.lassoColor || Game.notes.COLORS.you); scene.add(lassoLine); }
    // The start: an arrow on the ground, the way you will face.
    dispose(startLine);
    const sp = (overlay && overlay.spawn) || G.map.spawn, s = Math.max(2, orbit.dist * 0.025), y = sp.yaw || 0;
    const fx = -Math.sin(y), fz = -Math.cos(y), at = function (f, r) { return [sp.x + fx * f * s - fz * r * s, sp.z + fz * f * s + fx * r * s]; };
    startLine = draped([at(1.6, 0), at(-0.8, 0.9), at(-0.3, 0), at(-0.8, -0.9)], true, 0xffffff);
    scene.add(startLine);
    dispose(drawLine); drawLine = null;
    if (overlay && overlay.line && overlay.line.points.length > 1) { drawLine = draped(overlay.line.points, !!overlay.line.closed, 0xffffff); scene.add(drawLine); }
    // The selected thing: its outline (kept while it doesn't change).
    const sel = overlay && overlay.selected, key = sel ? JSON.stringify(sel.item) + Math.round(orbit.dist / 10) : "";
    if (key !== selKey) {
      selKey = key;
      dispose(selLine); selLine = null;
      if (sel) {
        const it = sel.item;
        const pts = it.points ? (it.kind === "lake" || it.points.length < 3 ? it.points : Game.land.smoothLine(it.points))
          : circle(it.x, it.z, sel.kind === "person" ? 1.5 : sel.kind === "cart" ? 3 : 5);
        selLine = draped(pts, !it.points || it.kind === "lake", 0xffffff);
        scene.add(selLine);
      }
    }
    renderer.render(scene, camera);
    updateLabels();
  }

  Game.view3d = {
    canvas: canvas, target: target, orbit: orbit,
    start: start, pick: pick, render: render,
    get busy() { return started && Game.jobs.waiting > 0; },
    // Drag the view: orbit turns it, pan moves the point it circles.
    turn: function (dx, dy) {
      orbit.yaw -= dx * 0.005;
      orbit.pitch = Math.max(0.08, Math.min(1.5, orbit.pitch + dy * 0.004));
    },
    pan: function (dx, dy) {
      const k = orbit.dist * 0.0016, s = Math.sin(orbit.yaw), c = Math.cos(orbit.yaw);
      target.x -= (dx * c + dy * s) * k;
      target.z -= (-dx * s + dy * c) * k;
    },
    zoom: function (k) { orbit.dist = Math.max(6, Math.min(7000, orbit.dist * k)); },
    get started() { return started; },
    // What stands on the map changed in a box of metres (null: all).
    refresh: function (box) {
      if (!started) return;
      const b = box || [-1e5, -1e5, 1e5, 1e5];
      Game.world.refresh(b[0], b[1], b[2], b[3]);
      selKey = null; // draw the outline again
    },
    // Ground changed: reshape the tiles (and regrow grass when finished).
    changed: function (box, finished) {
      if (!started) return;
      const C = G.CELL, x0 = G.grid.x + box[0] * C, z0 = G.grid.z + box[1] * C;
      Game.world.reshape(x0, z0, G.grid.x + box[2] * C, G.grid.z + box[3] * C, finished);
      notesKey = "";
    },
  };
})();
