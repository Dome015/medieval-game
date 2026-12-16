// ------------------------------------------------------------------
// The world editor (editor.html): tools, mouse and keys, saving, and
// the automation interface window.__editor (docs/editor-api.md).
//
// Left mouse uses the tool; right or middle drag (or Space + drag)
// moves the map; the wheel zooms. Keys: 1 note, 2 raise, 3 lower,
// 4 smooth, 5 flatten, 6 mountain; [ and ] brush size; Ctrl+Z undo,
// Ctrl+Shift+Z redo; T steep ground, H notes, P play here.
// ------------------------------------------------------------------
(function () {
  "use strict";

  const G = Game.editorGround, V = Game.view, N = Game.notes;
  const $ = function (id) { return document.getElementById(id); };
  const canvas = V.canvas;

  const TOOLS = ["note", "raise", "lower", "smooth", "flatten", "mountain"];
  const HINTS = {
    note: "Draw around an area, or click a spot, to leave a note · click a note to open it",
    raise: "Hold to raise the ground · [ ] size",
    lower: "Hold to lower the ground · [ ] size",
    smooth: "Hold to smooth bumps away · [ ] size",
    flatten: "Starts at the height under the cursor, and brings the ground to it",
    mountain: "Hold to raise rugged mountains · bigger brush, bigger mountains",
  };
  const settings = { tool: "note", size: 60, strength: 0.5 };
  let notesShown = true;
  let redrawWanted = true;
  let toastTimer = 0;

  // ---- Status -------------------------------------------------------
  const state = $("save-state");
  function saved(text) {
    if (text === null) state.textContent = Game.files.available ? "Not saved!" : "Read only";
    else state.textContent = text;
  }
  function toast(text) {
    const t = $("toast");
    t.textContent = text; t.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.hidden = true; }, 3500);
  }

  // ---- Tools and brush ------------------------------------------------
  function setTool(tool) {
    settings.tool = tool;
    document.querySelectorAll("#tools [data-tool]").forEach(function (b) {
      b.classList.toggle("active", b.dataset.tool === tool);
    });
    $("brush").hidden = tool === "note";
    $("hint").textContent = HINTS[tool];
    redraw();
  }
  document.querySelectorAll("#tools [data-tool]").forEach(function (b) {
    b.onclick = function () { setTool(b.dataset.tool); };
  });
  // The size slider is even in ratio: 4 m to 600 m.
  const sizeOf = function (v) { return Math.round(4 * Math.pow(150, v / 100)); };
  const sliderOf = function (m) { return Math.log(m / 4) / Math.log(150) * 100; };
  function setSize(m) {
    settings.size = Math.max(4, Math.min(600, Math.round(m)));
    $("size").value = sliderOf(settings.size);
    $("size-value").textContent = settings.size + " m";
    redraw();
  }
  function setStrength(s) {
    settings.strength = Math.max(0.01, Math.min(1, s));
    $("strength").value = Math.round(settings.strength * 100);
    $("strength-value").textContent = Math.round(settings.strength * 100) + "%";
  }
  $("size").oninput = function () { setSize(sizeOf(+$("size").value)); };
  $("strength").oninput = function () { setStrength(+$("strength").value / 100); };

  // ---- Saving -------------------------------------------------------
  let saveTimer = 0;
  function groundChanged() {
    saved("Unsaved…");
    clearTimeout(saveTimer);
    saveTimer = setTimeout(function () {
      if (!G.unsaved) return;
      saved("Saving…");
      G.saveAll().then(function () { saved("Saved"); }).catch(function () { saved(null); });
    }, 700);
  }
  // The 3D view takes the new shape now and then while a brush is held,
  // and fully (with grass) when it is let go.
  let reshapeBox = null, reshapeAt = 0;
  G.onChange = function (box, finished) {
    if (box) {
      V.update(box);
      reshapeBox = reshapeBox ? [Math.min(reshapeBox[0], box[0]), Math.min(reshapeBox[1], box[1]),
        Math.max(reshapeBox[2], box[2]), Math.max(reshapeBox[3], box[3])] : box.slice();
    }
    if (finished) {
      groundChanged();
      if (reshapeBox && mode === "3d") { Game.view3d.changed(reshapeBox, true); reshapeBox = null; }
    }
    redraw();
  };

  // ---- Mouse, in either view -----------------------------------------------
  let mode = "map"; // or "3d"
  const D3 = Game.view3d;
  let mouse = { x: 0, y: 0, inside: false };
  let painting = null; // { last, target }
  let lasso = null;
  let dragging = null; // { kind: "pan" | "turn", x, y, cx, cz }
  let space = false;
  const keysHeld = new Set(); // W A S D move the 3D view

  // The spot on the ground under the mouse, or null (3D: the sky).
  function world() { return mode === "3d" ? D3.pick(mouse.x, mouse.y) : V.toWorld(mouse.x, mouse.y); }
  // Metres a screen pixel covers, about, where the mouse is.
  function metresPerPixel() {
    if (mode !== "3d") return 1 / V.camera.scale;
    return D3.orbit.dist * 1.04 / window.innerHeight;
  }

  [canvas, D3.canvas].forEach(function (el) {
    el.addEventListener("contextmenu", function (e) { e.preventDefault(); });
    el.addEventListener("pointerdown", function (e) {
      el.setPointerCapture(e.pointerId);
      mouse.x = e.clientX; mouse.y = e.clientY;
      const turn = mode === "3d" && e.button === 2;
      if (e.button === 1 || e.button === 2 || (e.button === 0 && space)) {
        dragging = { kind: turn ? "turn" : "pan", x: e.clientX, y: e.clientY, cx: V.camera.x, cz: V.camera.z };
        el.classList.add("panning");
        return;
      }
      if (e.button !== 0) return;
      const w = world();
      if (!w) return;
      if (settings.tool === "note") {
        lasso = { points: [w], start: [e.clientX, e.clientY], far: false };
        return;
      }
      G.begin();
      painting = { last: performance.now(), target: G.heightAt(w[0], w[1]) };
    });
    el.addEventListener("pointermove", function (e) {
      const dx = e.clientX - mouse.x, dy = e.clientY - mouse.y;
      mouse.x = e.clientX; mouse.y = e.clientY; mouse.inside = true;
      if (dragging && mode === "3d") {
        if (dragging.kind === "turn") D3.turn(dx, dy); else D3.pan(dx, dy);
      } else if (dragging) {
        V.camera.x = dragging.cx - (e.clientX - dragging.x) / V.camera.scale;
        V.camera.z = dragging.cz - (e.clientY - dragging.y) / V.camera.scale;
      }
      if (lasso) {
        if (Math.hypot(e.clientX - lasso.start[0], e.clientY - lasso.start[1]) > 6) lasso.far = true;
        const w = world(), last = lasso.points[lasso.points.length - 1];
        if (w && Math.hypot(w[0] - last[0], w[1] - last[1]) / metresPerPixel() > 4) lasso.points.push(w);
      }
      readout();
      redraw();
    });
    el.addEventListener("pointerleave", function () { mouse.inside = false; redraw(); });
    el.addEventListener("pointerup", release);
    el.addEventListener("pointercancel", release);
    el.addEventListener("wheel", function (e) {
      e.preventDefault();
      const k = Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0015));
      if (mode === "3d") { D3.zoom(1 / k); readout(); redraw(); return; }
      const before = V.toWorld(e.clientX, e.clientY);
      V.camera.scale = Math.max(0.04, Math.min(16, V.camera.scale * k));
      const after = V.toWorld(e.clientX, e.clientY);
      V.camera.x += before[0] - after[0];
      V.camera.z += before[1] - after[1];
      readout();
      redraw();
    }, { passive: false });
  });

  function release() {
    if (dragging) { dragging = null; canvas.classList.remove("panning"); D3.canvas.classList.remove("panning"); }
    if (painting) { painting = null; G.end(); }
    if (lasso) {
      const l = lasso;
      lasso = null;
      const w = world() || l.points[l.points.length - 1];
      if (!l.far) {
        // A click: open the note under it, or start one on this spot.
        const hit = N.list.slice().reverse().find(function (n) { return n.thread.length && N.contains(n, w[0], w[1]); });
        if (hit) N.select(hit, false);
        else N.select(N.add({ x: round(w[0]), z: round(w[1]), radius: round(Math.max(12, 18 * metresPerPixel())) }, "you"));
      } else if (l.points.length >= 3) {
        N.select(N.add({ points: l.points.map(function (p) { return [round(p[0]), round(p[1])]; }) }, "you"));
      }
      redraw();
    }
  }

  // ---- The two views --------------------------------------------------------
  function setMode(m) {
    if (m === mode) return;
    if (m === "3d") {
      D3.start();
      D3.target.x = V.camera.x; D3.target.z = V.camera.z;
      D3.orbit.dist = Math.max(30, Math.min(5000, window.innerHeight / V.camera.scale * 0.8));
      reshapeBox = null;
    } else {
      V.camera.x = D3.target.x; V.camera.z = D3.target.z;
      V.camera.scale = Math.max(0.04, Math.min(16, window.innerHeight / D3.orbit.dist * 0.8));
    }
    mode = m;
    canvas.hidden = m === "3d";
    D3.canvas.hidden = m !== "3d";
    $("labels3d").hidden = m !== "3d";
    $("btn-mode").textContent = m === "3d" ? "Map view" : "3D view";
    $("btn-steep").hidden = m === "3d";
    redraw();
  }
  $("btn-mode").onclick = function () { setMode(mode === "3d" ? "map" : "3d"); };

  function round(v) { return Math.round(v * 10) / 10; }

  function readout() {
    const w = world();
    if (!w) { $("readout").textContent = "sky"; return; }
    const c = G.cellOf(w[0], w[1]);
    const inMap = c[0] >= 0 && c[1] >= 0 && c[0] < G.N && c[1] < G.N;
    $("readout").textContent = inMap
      ? "x " + Math.round(w[0]) + "  z " + Math.round(w[1]) + "  ·  height " + G.heightAt(w[0], w[1]).toFixed(1) +
        " m  ·  slope " + Math.round(G.slopeAt(c[0], c[1])) + "°"
      : "outside the map";
  }

  // ---- Keys -----------------------------------------------------------
  window.addEventListener("keydown", function (e) {
    if (/INPUT|TEXTAREA/.test(e.target.tagName)) return;
    if (e.code === "Space") { space = true; e.preventDefault(); return; }
    if (e.code === "Tab") { e.preventDefault(); setMode(mode === "3d" ? "map" : "3d"); return; }
    if (mode === "3d" && /^Key[WASD]$/.test(e.code) && !e.ctrlKey && !e.metaKey) { keysHeld.add(e.code); return; }
    if ((e.ctrlKey || e.metaKey) && e.code === "KeyZ") { e.preventDefault(); (e.shiftKey ? redo : undo)(); return; }
    if ((e.ctrlKey || e.metaKey) && e.code === "KeyY") { e.preventDefault(); redo(); return; }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const digit = /^Digit([1-9])$/.exec(e.code);
    if (digit && TOOLS[digit[1] - 1]) setTool(TOOLS[digit[1] - 1]);
    else if (e.code === "BracketLeft") setSize(settings.size / 1.25);
    else if (e.code === "BracketRight") setSize(settings.size * 1.25);
    else if (e.code === "KeyT") toggleSteep();
    else if (e.code === "KeyH") toggleNotes();
    else if (e.code === "KeyP") play();
    else if (e.code === "Escape") N.select(null);
  });
  window.addEventListener("keyup", function (e) { if (e.code === "Space") space = false; keysHeld.delete(e.code); });
  window.addEventListener("blur", function () { keysHeld.clear(); space = false; });

  function undo() { const what = Game.history.undo(); toast(what ? "Undone: " + what : "Nothing to undo"); }
  function redo() { const what = Game.history.redo(); toast(what ? "Redone: " + what : "Nothing to redo"); }
  function toggleSteep() { V.showSteep = !V.showSteep; $("btn-steep").classList.toggle("on", V.showSteep); redraw(); }
  function toggleNotes() { notesShown = !notesShown; $("btn-notes-shown").classList.toggle("on", notesShown); redraw(); }
  function play() {
    // From the 3D view, you stand where it looks, facing the same way.
    const at = mode === "3d" ? [D3.target.x, D3.target.z, D3.orbit.yaw] : [V.camera.x, V.camera.z, 0];
    window.open("index.html?map=world&at=" + Math.round(at[0]) + "," + Math.round(at[1]) + "," + at[2].toFixed(2), "_blank");
  }
  $("btn-undo").onclick = undo;
  $("btn-redo").onclick = redo;
  $("btn-steep").onclick = toggleSteep;
  $("btn-notes-shown").onclick = toggleNotes;
  $("btn-play").onclick = play;

  // ---- Frames ---------------------------------------------------------
  function redraw() { redrawWanted = true; }
  function frame(now) {
    requestAnimationFrame(frame);
    if (painting && mouse.inside) {
      const dt = Math.min(0.05, (now - painting.last) / 1000);
      painting.last = now;
      const w = world();
      if (w) G.brush(settings.tool, w[0], w[1], settings.size, settings.strength, dt, painting.target);
      readout();
    }
    if (mode === "3d") {
      // While a brush is held, the 3D ground follows a few times a second.
      if (reshapeBox && now - reshapeAt > 120) { D3.changed(reshapeBox, false); reshapeBox = null; reshapeAt = now; }
      if (keysHeld.size) {
        const k = 12 * Math.min(0.05, (now - (frame.last || now)) / 1000) * 60;
        D3.pan((keysHeld.has("KeyD") - keysHeld.has("KeyA")) * -k, (keysHeld.has("KeyS") - keysHeld.has("KeyW")) * -k);
      }
      frame.last = now;
      const w = settings.tool !== "note" && mouse.inside && !dragging ? world() : null;
      D3.render({ brush: w ? { x: w[0], z: w[1], size: settings.size } : null, lasso: lasso && lasso.points });
      return;
    }
    if (!redrawWanted) return;
    redrawWanted = false;
    const w = world();
    V.draw({
      brush: settings.tool !== "note" && mouse.inside && !dragging ? { x: w[0], z: w[1], size: settings.size } : null,
      lasso: lasso && lasso.points,
    });
  }

  // ---- Changes made by others ----------------------------------------------
  Game.files.watch("world", function (path) {
    if (path === N.PATH) {
      N.load().then(function () { toast("Notes updated"); });
    } else if (path === "js/maps/world/map.js") {
      Game.files.load(path).then(function (text) {
        const mine = G.map;
        new Function(text)(); // Game.defineMap(...)
        const fresh = Game.maps.world;
        Game.maps.world = mine;
        Object.keys(fresh).forEach(function (k) { mine[k] = fresh[k]; });
        toast("Map updated");
        redraw();
      });
    } else {
      const m = /regions\/(\d+_\d+)\.js$/.exec(path);
      if (m) Game.files.load(path).then(function (text) { G.reloadRegion(m[1], text); toast("Ground updated"); });
    }
  });

  // ---- Start ----------------------------------------------------------
  Game.editor = {
    saved: saved, toast: toast, redraw: redraw,
    get notesShown() { return notesShown; },
    lookAt: function (p) {
      if (mode === "3d") { D3.target.x = p[0]; D3.target.z = p[1]; return; }
      V.camera.x = p[0]; V.camera.z = p[1]; V.camera.scale = Math.max(V.camera.scale, 0.6); redraw();
    },
  };
  $("readout").textContent = "Move over the map";
  setTool("note");
  setSize(60);
  setStrength(0.5);
  Game.files.ready.then(function (ok) {
    saved(ok ? "Saved" : null);
    if (ok) N.load().catch(function () { N.render(); });
    else { N.render(); toast("Read only: start the helper (python3 dev/serve.py) and open localhost:8123/editor.html"); }
  });
  N.render();
  requestAnimationFrame(frame);

  // ---- Automation (docs/editor-api.md) ------------------------------------
  window.__editor = {
    heightAt: G.heightAt,
    // Shape the ground as if by mouse: a stroke along points [[x, z], ...],
    // `seconds` held on each point.
    stroke: function (tool, points, options) {
      const o = Object.assign({ size: 60, strength: 0.5, seconds: 0.3 }, options);
      G.begin();
      const target = o.target != null ? o.target : G.heightAt(points[0][0], points[0][1]);
      points.forEach(function (p) {
        for (let t = 0; t < o.seconds; t += 0.05) G.brush(tool, p[0], p[1], o.size, o.strength, 0.05, target);
      });
      G.end();
    },
    undo: function () { return Game.history.undo(); },
    redo: function () { return Game.history.redo(); },
    save: function () { return G.saveAll(); },
    notes: function () { return JSON.parse(JSON.stringify(N.list.filter(function (n) { return n.thread.length; }))); },
    addNote: function (area, text, by) { const n = N.add(area, by || "claude", text); N.render(); redraw(); return n.id; },
    reply: function (id, text, by) { const n = N.list.find(function (x) { return x.id === id; }); if (n) { N.say(n, text, by || "claude"); redraw(); } return !!n; },
    setStatus: function (id, status) { const n = N.list.find(function (x) { return x.id === id; }); if (n) N.setStatus(n, status); return !!n; },
    // Where the view is: { x, z, scale } (pixels a metre).
    view: function (x, z, scale) { if (x != null) { V.camera.x = x; V.camera.z = z; if (scale) V.camera.scale = scale; redraw(); } return Object.assign({}, V.camera); },
    fit: function () { V.fit(); redraw(); },
    // "map" or "3d"; in 3D, where the camera circles and how.
    mode: function (m) { if (m) setMode(m); return mode; },
    look3d: function (x, z, dist, yaw, pitch) {
      setMode("3d");
      D3.target.x = x; D3.target.z = z;
      if (dist) D3.orbit.dist = dist;
      if (yaw != null) D3.orbit.yaw = yaw;
      if (pitch != null) D3.orbit.pitch = pitch;
    },
    tool: setTool,
  };
  window.__editorReady = true;
})();
