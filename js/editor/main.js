// ------------------------------------------------------------------
// The world editor (editor.html): tools, mouse and keys, saving, and
// the automation interface window.__editor (docs/editor-api.md).
//
// Left mouse uses the tool; right or middle drag (or Space + drag)
// moves the map; the wheel zooms. Keys: 1 note, 2-6 ground brushes,
// 7 forest, 8 thick forest, 9 clear trees, R road, V river, L lake,
// O object, N person, C cart; [ and ] brush size; Q E turn, Del removes;
// G start; Ctrl+Z undo, Ctrl+Shift+Z redo; Tab 3D view; T steep
// ground, H notes, P play.
// ------------------------------------------------------------------
(function () {
  "use strict";

  const G = Game.editorGround, V = Game.view, N = Game.notes;
  const $ = function (id) { return document.getElementById(id); };
  const canvas = V.canvas;

  const C = Game.editorContent;
  const TOOLS = ["note", "raise", "lower", "smooth", "flatten", "mountain", "forest", "thick", "clear",
    "road", "river", "lake", "object", "person", "cart", "start"];
  const KEYS = { KeyR: "road", KeyV: "river", KeyL: "lake", KeyO: "object", KeyN: "person", KeyC: "cart", KeyG: "start" };
  const GROUND = ["raise", "lower", "smooth", "flatten", "mountain"], TREES = ["forest", "thick", "clear"];
  const LINES = ["road", "river", "lake"];
  const HINTS = {
    note: "Draw around an area, or click a spot, to leave a note · click a note to open it",
    raise: "Hold to raise the ground · [ ] size",
    lower: "Hold to lower the ground · [ ] size",
    smooth: "Hold to smooth bumps away · [ ] size",
    flatten: "Starts at the height under the cursor, and brings the ground to it",
    mountain: "Hold to raise rugged mountains · bigger brush, bigger mountains",
    forest: "Hold to paint forest, of the mix of trees below · [ ] size",
    thick: "Hold to paint thick forest, of the mix of trees below · [ ] size",
    clear: "Hold to clear the trees away · [ ] size",
    road: "Click point by point, or drag · double-click or Enter ends · click a road to pick it, drag its points (Alt-click removes one)",
    river: "Click point by point, or drag · double-click or Enter ends · it flows downhill and digs its bed",
    lake: "Draw around the lake, or click point by point and press Enter · it digs its bed",
    object: "Click to place · click one to pick it, drag to move, Q E turn, Del removes",
    person: "Click to put down a farmer, who wanders near there · drag to move, Q E turn, Del removes",
    cart: "Click to put down a horse and cart you can drive · drag to move, Q E turn (the horse in front), Del removes",
    start: "Click where the game starts · drag from there the way to face",
  };
  const TREE_KINDS = [["pine", "Pine"], ["broadleaf", "Broadleaf"], ["alder", "Alder"], ["deadTree", "Dead"], ["bush", "Bush"]];
  const settings = {
    tool: "note", size: 60, strength: 0.5,
    mix: { pine: 100, broadleaf: 0, alder: 0, deadTree: 0, bush: 0 },
    roadKind: "road", roadWidth: 4, riverWidth: 10, objectType: "house", personName: "",
  };
  let notesShown = true;
  let redrawWanted = true;
  let toastTimer = 0;
  let selected = null; // { kind: road | water | object | person, item }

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
    if (drawing && drawing.tool !== tool) drawing = null;
    if (selected && !fits(selected.kind, tool)) select(null);
    settings.tool = tool;
    document.querySelectorAll("#tools [data-tool]").forEach(function (b) {
      b.classList.toggle("active", b.dataset.tool === tool);
    });
    $("brush").hidden = GROUND.indexOf(tool) < 0 && TREES.indexOf(tool) < 0;
    $("mix").hidden = tool !== "forest" && tool !== "thick";
    $("road-options").hidden = tool !== "road";
    $("river-options").hidden = tool !== "river";
    $("object-options").hidden = tool !== "object";
    $("person-options").hidden = tool !== "person";
    $("hint").textContent = HINTS[tool];
    redraw();
  }
  // Which tool picks which things.
  function fits(kind, tool) {
    return ({ road: "road", water: tool === "lake" ? "lake" : "river", object: "object", person: "person", cart: "cart" })[kind] === tool ||
      (kind === "water" && (tool === "lake" || tool === "river"));
  }
  function pickKinds(tool) {
    return { road: ["road"], river: ["water"], lake: ["water"], object: ["object"], person: ["person"], cart: ["cart"] }[tool] || null;
  }
  document.querySelectorAll("#tools [data-tool]").forEach(function (b) {
    b.onclick = function () { setTool(b.dataset.tool); };
  });

  // ---- Selection -------------------------------------------------------
  function select(s) {
    selected = s;
    const panel = $("selection");
    panel.hidden = !s;
    if (s) {
      const it = s.item, def = s.kind === "object" && Game.models[it.type];
      $("selection-name").textContent = s.kind === "road" ? (it.kind === "road" ? "Road" : "Track") + " · " + it.width + " m wide"
        : s.kind === "water" ? (it.kind === "lake" ? "Lake · water at " + it.y + " m" : "River · " + it.width + " m wide")
        : s.kind === "object" ? (def ? def.label : it.type) : s.kind === "cart" ? "Horse and cart" : "Person · " + it.name;
      $("btn-turn-left").hidden = $("btn-turn-right").hidden = !isThing(s.kind);
      if (s.kind === "road") { settings.roadKind = it.kind; settings.roadWidth = it.width; showRoadOptions(); }
      if (s.kind === "person") { $("person-name").value = it.name; }
    }
    redraw();
  }
  // After undo or a change, the selected thing is a new object with the same id.
  function reselect() {
    if (!selected) return;
    const lists = { road: C.map.paths, water: C.map.waters, object: C.map.objects, person: C.map.people, cart: C.map.wagons };
    const it = C.find(lists[selected.kind], selected.item.id);
    select(it ? { kind: selected.kind, item: it } : null);
  }
  // Things that stand at one spot: moved by dragging, turned with Q E.
  function isThing(kind) { return kind === "object" || kind === "person" || kind === "cart"; }
  function turn(by) {
    if (!selected || !isThing(selected.kind)) return;
    C.editThing(selected.item.id, { rotY: (selected.item.rotY || 0) + by }, "turned " + selected.kind);
  }
  $("btn-turn-left").onclick = function () { turn(Math.PI / 12); };
  $("btn-turn-right").onclick = function () { turn(-Math.PI / 12); };
  $("btn-delete-thing").onclick = function () { if (selected) { C.remove(selected.item.id); select(null); } };

  // ---- Tool options ------------------------------------------------------
  // The mix of trees: a slider for each kind.
  TREE_KINDS.forEach(function (k) {
    const label = document.createElement("label");
    label.innerHTML = "<b>" + k[1] + "</b><input type=range min=0 max=100><span></span>";
    const input = label.querySelector("input"), out = label.querySelector("span");
    input.value = settings.mix[k[0]];
    const show = function () { out.textContent = settings.mix[k[0]]; };
    input.oninput = function () { settings.mix[k[0]] = +input.value; show(); };
    show();
    $("mix-kinds").appendChild(label);
  });
  function mixNow() {
    const total = TREE_KINDS.reduce(function (s, k) { return s + settings.mix[k[0]]; }, 0);
    const w = {};
    TREE_KINDS.forEach(function (k) { if (settings.mix[k[0]]) w[k[0]] = settings.mix[k[0]] / (total || 1); });
    return C.mixIndex(w);
  }
  function showRoadOptions() {
    $("road-kind-road").classList.toggle("on", settings.roadKind === "road");
    $("road-kind-track").classList.toggle("on", settings.roadKind === "track");
    $("road-width").value = settings.roadWidth * 10;
    $("road-width-value").textContent = settings.roadWidth + " m";
  }
  function roadChanged() {
    showRoadOptions();
    if (selected && selected.kind === "road") C.editPath(selected.item.id, { kind: settings.roadKind, width: settings.roadWidth });
  }
  $("road-kind-road").onclick = function () { settings.roadKind = "road"; roadChanged(); };
  $("road-kind-track").onclick = function () { settings.roadKind = "track"; roadChanged(); };
  $("road-width").oninput = function () { settings.roadWidth = +$("road-width").value / 10; showRoadOptions(); };
  $("road-width").onchange = roadChanged;
  $("river-width").oninput = function () { settings.riverWidth = +$("river-width").value; $("river-width-value").textContent = settings.riverWidth + " m"; };
  // Every model, by group, for the object tool.
  (function () {
    const groups = {};
    Game.modelOrder.forEach(function (type) {
      const def = Game.models[type];
      if (!def || def.hidden || def.category === "Hidden") return;
      (groups[def.category || "Other"] = groups[def.category || "Other"] || []).push(def);
    });
    Object.keys(groups).forEach(function (g) {
      const og = document.createElement("optgroup");
      og.label = g;
      groups[g].forEach(function (def) {
        const o = document.createElement("option");
        o.value = def.type; o.textContent = def.label || def.type;
        og.appendChild(o);
      });
      $("object-type").appendChild(og);
    });
    $("object-type").value = settings.objectType;
    $("object-type").onchange = function () { settings.objectType = $("object-type").value; };
  })();
  $("person-name").oninput = function () { settings.personName = $("person-name").value; };
  $("person-name").onchange = function () {
    if (selected && selected.kind === "person") C.editThing(selected.item.id, { name: $("person-name").value || "Someone" }, "renamed person");
  };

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
  // The 3D view follows: the ground's shape a few times a second while a
  // brush is held, the grass and trees when it is let go. Changes made
  // in the map view wait until the 3D view is shown.
  let shapeBox = null, treeBox = null, thingBox = null, reshapeAt = 0;
  function grow(box, b) { return box ? [Math.min(box[0], b[0]), Math.min(box[1], b[1]), Math.max(box[2], b[2]), Math.max(box[3], b[3])] : b.slice(); }
  function metres(box) { return [G.grid.x + box[0] * G.CELL, G.grid.z + box[1] * G.CELL, G.grid.x + box[2] * G.CELL, G.grid.z + box[3] * G.CELL]; }
  G.onChange = function (box, finished, kind) {
    if (box) {
      V.update(box);
      if (kind !== "forest") shapeBox = grow(shapeBox, box);
      if (kind === "forest" || kind === "all") treeBox = grow(treeBox, box);
    }
    if (finished) {
      groundChanged();
      flush3d(true);
    }
    redraw();
  };
  C.onChange = function (box) {
    groundChanged();
    V.mixesChanged();
    thingBox = box ? grow(thingBox, box) : [-1e5, -1e5, 1e5, 1e5];
    reselect();
    flush3d(true);
    redraw();
  };
  function flush3d(finished) {
    if (mode !== "3d") return;
    if (shapeBox && (finished || performance.now() - reshapeAt > 120)) {
      D3.changed(shapeBox, finished);
      reshapeAt = performance.now();
      if (finished) shapeBox = null;
    }
    if (finished && (treeBox || thingBox)) {
      let b = treeBox ? metres(treeBox) : null;
      if (thingBox) b = b ? grow(b, thingBox) : thingBox;
      treeBox = thingBox = null;
      D3.refresh(b);
    }
  }

  // ---- Mouse, in either view -----------------------------------------------
  let mode = "map"; // or "3d"
  const D3 = Game.view3d;
  let mouse = { x: 0, y: 0, inside: false };
  let painting = null; // { last, target, mix }
  let lasso = null;
  let dragging = null; // { kind: "pan" | "turn", x, y, cx, cz }
  let drawing = null;  // { tool, points, held, dragged } a road, river or lake being drawn
  let moving = null;   // { item, x, z, points, index, moved } a thing or a road point being dragged
  let starting = null; // { x, z, yaw, at: [px, py] } the start being placed
  let space = false;
  const keysHeld = new Set(); // W A S D move the 3D view

  // The spot on the ground under the mouse, or null (3D: the sky).
  function world() { return mode === "3d" ? D3.pick(mouse.x, mouse.y) : V.toWorld(mouse.x, mouse.y); }
  // Metres a screen pixel covers, about, where the mouse is.
  function metresPerPixel() {
    if (mode !== "3d") return 1 / V.camera.scale;
    return D3.orbit.dist * 1.04 / window.innerHeight;
  }

  function pointerDown(e, w) {
    const tool = settings.tool, mpp = metresPerPixel();
    if (tool === "note") {
      lasso = { points: [w], start: [e.clientX, e.clientY], far: false };
      return;
    }
    if (tool === "start") {
      starting = { x: w[0], z: w[1], yaw: C.map.spawn.yaw || 0, at: [e.clientX, e.clientY] };
      return;
    }
    if (GROUND.indexOf(tool) >= 0 || TREES.indexOf(tool) >= 0) {
      const trees = TREES.indexOf(tool) >= 0;
      G.begin(trees ? "trees" : "ground");
      painting = { last: performance.now(), target: G.heightAt(w[0], w[1]), mix: trees ? mixNow() : 0 };
      return;
    }
    // A point of the selected road, to drag (Alt-click: remove it).
    if (!drawing && selected && selected.kind === "road") {
      const pts = selected.item.points;
      const i = pts.findIndex(function (p) { return Math.hypot(p[0] - w[0], p[1] - w[1]) < 7 * mpp; });
      if (i >= 0) {
        if (e.altKey) {
          if (pts.length > 2) C.editPath(selected.item.id, { points: pts.filter(function (_, k) { return k !== i; }) });
        } else moving = { item: selected.item, points: pts.map(function (p) { return p.slice(); }), index: i, moved: false };
        return;
      }
    }
    // Pick what is there; or start something new.
    if (!drawing) {
      const hit = C.hit(w[0], w[1], 8 * mpp, pickKinds(tool));
      if (hit) {
        select(hit);
        if (isThing(hit.kind)) moving = { item: hit.item, x: hit.item.x, z: hit.item.z, dx: hit.item.x - w[0], dz: hit.item.z - w[1], moved: false };
        return;
      }
      select(null);
    }
    if (tool === "object") {
      const o = C.addObject(settings.objectType, w[0], w[1], 0);
      if (o) select({ kind: "object", item: o });
      return;
    }
    if (tool === "person") {
      const p = C.addPerson(w[0], w[1], settings.personName || "Someone");
      if (p) select({ kind: "person", item: p });
      return;
    }
    if (tool === "cart") {
      const c = C.addCart(w[0], w[1], 0);
      if (c) select({ kind: "cart", item: c });
      return;
    }
    if (LINES.indexOf(tool) >= 0) {
      if (!drawing) drawing = { tool: tool, points: [], held: false, dragged: false };
      // A click on the first point closes a lake.
      if (tool === "lake" && drawing.points.length > 2 &&
        Math.hypot(drawing.points[0][0] - w[0], drawing.points[0][1] - w[1]) < 8 * mpp) { finishDrawing(); return; }
      drawing.points.push(w);
      drawing.held = true;
      drawing.downAt = [e.clientX, e.clientY];
    }
  }

  function finishDrawing() {
    const d = drawing;
    drawing = null;
    if (!d) return;
    const mpp = metresPerPixel();
    // Double-clicks leave points on top of each other.
    const pts = d.points.filter(function (p, i) { return !i || Math.hypot(p[0] - d.points[i - 1][0], p[1] - d.points[i - 1][1]) > 2 * mpp; });
    let made = null;
    if (d.tool === "road" && pts.length >= 2) made = { kind: "road", item: C.addPath(settings.roadKind, settings.roadWidth, C.simplify(pts, Math.max(0.3, mpp))) };
    else if (d.tool === "river" && pts.length >= 2) made = { kind: "water", item: C.addRiver(pts, settings.riverWidth) };
    else if (d.tool === "lake" && pts.length >= 3) made = { kind: "water", item: C.addLake(pts) };
    else toast(d.tool === "lake" ? "A lake needs at least three points" : "A " + d.tool + " needs at least two points");
    if (made && made.item) select(made);
    redraw();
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
      if (w) pointerDown(e, w);
      redraw();
    });
    el.addEventListener("dblclick", function () { if (drawing) finishDrawing(); });
    el.addEventListener("pointermove", function (e) {
      const dx = e.clientX - mouse.x, dy = e.clientY - mouse.y;
      mouse.x = e.clientX; mouse.y = e.clientY; mouse.inside = true;
      if (dragging && mode === "3d") {
        if (dragging.kind === "turn") D3.turn(dx, dy); else D3.pan(dx, dy);
      } else if (dragging) {
        V.camera.x = dragging.cx - (e.clientX - dragging.x) / V.camera.scale;
        V.camera.z = dragging.cz - (e.clientY - dragging.y) / V.camera.scale;
      }
      const w = (lasso || drawing || moving) && world();
      if (lasso) {
        if (Math.hypot(e.clientX - lasso.start[0], e.clientY - lasso.start[1]) > 6) lasso.far = true;
        const last = lasso.points[lasso.points.length - 1];
        if (w && Math.hypot(w[0] - last[0], w[1] - last[1]) / metresPerPixel() > 4) lasso.points.push(w);
      }
      if (drawing && drawing.held && w) {
        // Dragging draws freehand.
        const last = drawing.points[drawing.points.length - 1];
        if (Math.hypot(e.clientX - drawing.downAt[0], e.clientY - drawing.downAt[1]) > 6) drawing.dragged = true;
        if (drawing.dragged && Math.hypot(w[0] - last[0], w[1] - last[1]) / metresPerPixel() > 8) drawing.points.push(w);
      }
      if (starting) {
        const s = world();
        // Dragged away: you will face that way (0 is north, the map's top).
        if (s && Math.hypot(e.clientX - starting.at[0], e.clientY - starting.at[1]) > 8) starting.yaw = Math.atan2(-(s[0] - starting.x), -(s[1] - starting.z));
      }
      if (moving && w) {
        moving.moved = true;
        // Shown as it goes; it becomes a change (with undo) when let go.
        if (moving.points) moving.item.points[moving.index] = [Math.round(w[0] * 10) / 10, Math.round(w[1] * 10) / 10];
        else { moving.item.x = w[0] + moving.dx; moving.item.z = w[1] + moving.dz; }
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
    if (drawing && drawing.held) {
      drawing.held = false;
      // A lake drawn around in one drag is finished when let go.
      if (drawing.tool === "lake" && drawing.dragged && drawing.points.length > 5) finishDrawing();
    }
    if (starting) {
      const s = starting;
      starting = null;
      C.setSpawn(s.x, s.z, s.yaw);
    }
    if (moving) {
      const m = moving;
      moving = null;
      if (m.moved && m.points) {
        const now = m.item.points.map(function (p) { return p.slice(); });
        m.item.points = m.points;
        C.editPath(m.item.id, { points: now });
      } else if (m.moved) {
        const x = m.item.x, z = m.item.z;
        m.item.x = m.x; m.item.z = m.z;
        C.editThing(m.item.id, { x: x, z: z }, "moved " + ({ p: "person", c: "cart" }[m.item.id[0]] || "object"));
      }
    }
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
    }
    redraw();
  }

  // ---- The two views --------------------------------------------------------
  function setMode(m) {
    if (m === mode) return;
    if (m === "3d") {
      D3.start();
      D3.target.x = V.camera.x; D3.target.z = V.camera.z;
      D3.orbit.dist = Math.max(30, Math.min(5000, window.innerHeight / V.camera.scale * 0.8));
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
    flush3d(true); // what changed meanwhile on the map
    redraw();
  }
  $("btn-mode").onclick = function () { setMode(mode === "3d" ? "map" : "3d"); };

  function round(v) { return Math.round(v * 10) / 10; }

  function readout() {
    const w = world();
    if (!w) { $("readout").textContent = "sky"; return; }
    const c = G.cellOf(w[0], w[1]);
    const inMap = c[0] >= 0 && c[1] >= 0 && c[0] < G.N && c[1] < G.N;
    const trees = inMap ? G.densityAt(w[0], w[1]) : 0, water = Game.land.waterAt(w[0], w[1]);
    $("readout").textContent = inMap
      ? "x " + Math.round(w[0]) + "  z " + Math.round(w[1]) + "  ·  height " + G.heightAt(w[0], w[1]).toFixed(1) +
        " m  ·  slope " + Math.round(G.slopeAt(c[0], c[1])) + "°" +
        (trees ? "  ·  " + trees.toFixed(1) + " trees / 100 m²" : "") +
        (water ? "  ·  water " + Math.max(0, water.y - G.heightAt(w[0], w[1])).toFixed(1) + " m deep" : "")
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
    else if (KEYS[e.code]) setTool(KEYS[e.code]);
    else if (e.code === "Enter" && drawing) finishDrawing();
    else if (e.code === "Backspace" && drawing) { drawing.points.pop(); if (!drawing.points.length) drawing = null; redraw(); }
    else if ((e.code === "Delete" || e.code === "Backspace") && selected) { e.preventDefault(); C.remove(selected.item.id); select(null); }
    else if (e.code === "KeyQ") turn(Math.PI / 12);
    else if (e.code === "KeyE") turn(-Math.PI / 12);
    else if (e.code === "BracketLeft") setSize(settings.size / 1.25);
    else if (e.code === "BracketRight") setSize(settings.size * 1.25);
    else if (e.code === "KeyT") toggleSteep();
    else if (e.code === "KeyH") toggleNotes();
    else if (e.code === "KeyP") play();
    else if (e.code === "Escape") { if (drawing) drawing = null; else if (selected) select(null); else N.select(null); redraw(); }
  });
  window.addEventListener("keyup", function (e) { if (e.code === "Space") space = false; keysHeld.delete(e.code); });
  window.addEventListener("blur", function () { keysHeld.clear(); space = false; });

  function undo() { const what = Game.history.undo(); toast(what ? "Undone: " + what : "Nothing to undo"); }
  function redo() { const what = Game.history.redo(); toast(what ? "Redone: " + what : "Nothing to redo"); }
  function toggleSteep() { V.showSteep = !V.showSteep; $("btn-steep").classList.toggle("on", V.showSteep); redraw(); }
  function toggleNotes() { notesShown = !notesShown; $("btn-notes-shown").classList.toggle("on", notesShown); redraw(); }
  // The map as it is now, from its start, in a new tab.
  function play() {
    const go = function () { window.open("index.html?map=world", "_blank"); };
    if (G.unsaved && Game.files.available) { saved("Saving…"); G.saveAll().then(function () { saved("Saved"); go(); }, go); }
    else go();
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
      if (w && TREES.indexOf(settings.tool) >= 0) G.paintTrees(settings.tool, w[0], w[1], settings.size, settings.strength, dt, painting.mix);
      else if (w) G.brush(settings.tool, w[0], w[1], settings.size, settings.strength, dt, painting.target);
      readout();
    }
    const brushOn = (GROUND.indexOf(settings.tool) >= 0 || TREES.indexOf(settings.tool) >= 0) && mouse.inside && !dragging;
    // A road or river being drawn follows the mouse to the next point.
    const line = drawing && drawing.points.length ? {
      points: drawing.held || !mouse.inside ? drawing.points : drawing.points.concat([world() || drawing.points[drawing.points.length - 1]]),
      closed: drawing.tool === "lake",
    } : null;
    if (mode === "3d") {
      // While a brush is held, the 3D ground follows a few times a second.
      if (painting) flush3d(false);
      if (keysHeld.size) {
        const k = 12 * Math.min(0.05, (now - (frame.last || now)) / 1000) * 60;
        D3.pan((keysHeld.has("KeyD") - keysHeld.has("KeyA")) * -k, (keysHeld.has("KeyS") - keysHeld.has("KeyW")) * -k);
      }
      frame.last = now;
      const w = brushOn ? world() : null;
      D3.render({ brush: w ? { x: w[0], z: w[1], size: settings.size } : null, lasso: lasso && lasso.points, line: line, selected: selected, spawn: starting });
      return;
    }
    if (!redrawWanted) return;
    redrawWanted = false;
    const w = world();
    V.draw({
      brush: brushOn ? { x: w[0], z: w[1], size: settings.size } : null,
      lasso: lasso && lasso.points, line: line, selected: selected, spawn: starting,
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
        C.reloaded();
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
  showRoadOptions();
  $("river-width").value = settings.riverWidth;
  $("river-width-value").textContent = settings.riverWidth + " m";
  select(null);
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
    // Trees: paint along points like the forest brushes. tool: forest,
    // thick or clear; mix: { pine: 0.7, broadleaf: 0.3 } (forest, thick).
    paintTrees: function (tool, points, options) {
      const o = Object.assign({ size: 60, strength: 0.5, seconds: 0.5 }, options);
      const mix = tool === "clear" ? 0 : C.mixIndex(o.mix || { pine: 1 });
      G.begin("trees");
      points.forEach(function (p) {
        for (let t = 0; t < o.seconds; t += 0.05) G.paintTrees(tool, p[0], p[1], o.size, o.strength, 0.05, mix);
      });
      G.end();
    },
    densityAt: G.densityAt,
    // Roads, water, things: each returns what it made (with its id).
    addRoad: function (points, kind, width) { return C.addPath(kind || "road", width || 4, points); },
    addRiver: function (points, width) { return C.addRiver(points, width || 10); },
    addLake: function (points, y) { return C.addLake(points, y); },
    addObject: function (type, x, z, rotY) { return C.addObject(type, x, z, rotY); },
    addPerson: function (x, z, name) { return C.addPerson(x, z, name); },
    addCart: function (x, z, rotY) { return C.addCart(x, z, rotY); },
    setStart: function (x, z, yaw) { C.setSpawn(x, z, yaw); return Object.assign({}, C.map.spawn); },
    edit: function (id, values) {
      if (id[0] === "r") C.editPath(id, values);
      else if (id[0] === "w") C.editWater(id, values);
      else C.editThing(id, values);
    },
    remove: function (id) { C.remove(id); },
    content: function () {
      const m = C.map;
      return JSON.parse(JSON.stringify({ paths: m.paths, waters: m.waters, objects: m.objects, people: m.people, wagons: m.wagons, mixes: m.mixes }));
    },
    models: function () { return Game.modelOrder.map(function (t) { return { type: t, label: Game.models[t].label, category: Game.models[t].category }; }); },
  };
  window.__editorReady = true;
})();
