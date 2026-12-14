// ------------------------------------------------------------------
// World editor: handcraft the map.
//
// The map is plain data (docs/map-format.md): a list of placed
// objects {id, type, x, z, rotY, scale, seed, params} plus paths and
// a spawn point. The editor renders the real game world (terrain,
// road, pond, paths, grass) and every object through the same model
// registry the game uses, so what you see is what you play.
//
// Camera: WASD pan, wheel zoom, right-drag orbit, F focus.
// Objects: click palette -> click ground to place (Shift = keep
// placing), drag to move, Q/E rotate, [ ] scale, Ctrl+D duplicate,
// Delete removes, Ctrl+Z/Y undo/redo. Paths mode (✎ Paths): drag
// path points to reshape, double-click a path to insert a point,
// Alt-click/Del removes a point, New path draws one click by click.
// Autosaves to localStorage; Save JSON downloads the map file;
// Playtest opens the game with it.
// ------------------------------------------------------------------
(function () {
  "use strict";

  const AUTOSAVE_KEY = "ps1-editor-map";
  const canvas = document.getElementById("view");
  const statusEl = document.getElementById("status");

  // ---- Map state -------------------------------------------------
  function clone(obj) { return JSON.parse(JSON.stringify(obj)); }
  let map = null;
  let restored = false;
  try {
    const saved = localStorage.getItem(AUTOSAVE_KEY);
    if (saved) { map = JSON.parse(saved); restored = true; }
  } catch (e) { /* ignore */ }
  if (!map || !Array.isArray(map.objects)) {
    map = clone(Game.maps.prototype);
    restored = false;
  }

  // ---- Renderer / scene ------------------------------------------
  const renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.25));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NoToneMapping;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x8d9991);
  scene.fog = new THREE.Fog(0x8d9991, 90, 260); // editor sees further than the game
  scene.add(new THREE.HemisphereLight(0xd6e0da, 0x66735a, 1.35));
  const sun = new THREE.DirectionalLight(0xfff1da, 1.65);
  sun.position.set(38, 52, 24);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.camera.left = -62; sun.shadow.camera.right = 62;
  sun.shadow.camera.top = 62; sun.shadow.camera.bottom = -62;
  sun.shadow.camera.near = 5; sun.shadow.camera.far = 150;
  sun.shadow.bias = -0.0015;
  scene.add(sun);
  scene.add(sun.target);

  Game.W.editorMode = true;
  Game.world.dev.buildMaterials();
  Game.world.dev.buildTerrain(scene);
  Game.world.dev.buildRoad(scene);
  Game.world.dev.buildPond(scene);
  let pathsGroup = new THREE.Group();
  scene.add(pathsGroup);
  function rebuildPaths() {
    scene.remove(pathsGroup);
    pathsGroup = new THREE.Group();
    scene.add(pathsGroup);
    Game.world.dev.buildPaths(pathsGroup, map.paths);
  }
  rebuildPaths();
  Game.world.dev.buildGrassTufts(scene);

  // ---- Grid following the terrain --------------------------------
  const grid = (function () {
    const positions = [];
    const extent = 50, step = 2;
    for (let i = -extent; i <= extent; i += step) {
      for (let j = -extent; j < extent; j += step) {
        positions.push(i, Game.world.heightAt(i, j) + 0.06, j);
        positions.push(i, Game.world.heightAt(i, j + step) + 0.06, j + step);
        positions.push(j, Game.world.heightAt(j, i) + 0.06, i);
        positions.push(j + step, Game.world.heightAt(j + step, i) + 0.06, i);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    const lines = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({
      color: 0xd8d2c0, transparent: true, opacity: 0.14,
    }));
    scene.add(lines);
    return lines;
  })();

  // ---- Objects ----------------------------------------------------
  const objectsGroup = new THREE.Group();
  scene.add(objectsGroup);
  const groupsById = {}; // object id -> root group

  function buildObject(obj) {
    const group = Game.buildModel(objectsGroup, obj);
    if (group) {
      group.userData.baseYOffset = group.position.y - Game.world.heightAt(obj.x, obj.z);
      groupsById[obj.id] = group;
    }
    return group;
  }
  function removeGroup(obj) {
    const group = groupsById[obj.id];
    if (!group) return;
    objectsGroup.remove(group);
    group.traverse(function (child) {
      if (child.geometry) child.geometry.dispose();
    });
    delete groupsById[obj.id];
  }
  function rebuildObject(obj) {
    removeGroup(obj);
    buildObject(obj);
    updateSelectionRing();
  }
  function rebuildAllObjects() {
    Object.keys(groupsById).forEach(function (id) {
      removeGroup({ id: id });
    });
    map.objects.forEach(buildObject);
  }
  rebuildAllObjects();

  // Spawn marker
  const spawnMarker = new THREE.Group();
  const spawnCone = new THREE.Mesh(
    new THREE.ConeGeometry(0.45, 1.3, 8),
    new THREE.MeshBasicMaterial({ color: 0xd9b45c })
  );
  spawnCone.rotation.x = Math.PI;
  spawnCone.position.y = 1.6;
  spawnMarker.add(spawnCone);
  scene.add(spawnMarker);
  function updateSpawnMarker() {
    const s = map.spawn || { x: 0, z: 40 };
    spawnMarker.position.set(s.x, Game.world.heightAt(s.x, s.z), s.z);
  }
  updateSpawnMarker();

  // Selection ring
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.92, 1.0, 40),
    new THREE.MeshBasicMaterial({
      color: 0xe8d98a, transparent: true, opacity: 0.9,
      side: THREE.DoubleSide, depthWrite: false,
    })
  );
  ring.rotation.x = -Math.PI / 2;
  ring.visible = false;
  scene.add(ring);

  // ---- Path editing ------------------------------------------------
  // Branch paths are map data too, so they get the same treatment as
  // objects: visible handles on every waypoint, drag to reshape.
  let pathMode = false;
  let selectedPath = null;   // index into map.paths
  let selectedPoint = null;  // index into that path's points
  let drawingPath = false;   // New path: clicks append points
  const pathHandles = new THREE.Group();
  pathHandles.visible = false;
  scene.add(pathHandles);
  const handleGeo = new THREE.SphereGeometry(0.38, 10, 8);
  const handleMats = {
    normal: new THREE.MeshBasicMaterial({ color: 0xd8d2c0, depthTest: false }),
    onPath: new THREE.MeshBasicMaterial({ color: 0xa8c686, depthTest: false }),
    active: new THREE.MeshBasicMaterial({ color: 0xe8d98a, depthTest: false }),
  };
  function rebuildPathHandles() {
    while (pathHandles.children.length) pathHandles.remove(pathHandles.children[0]);
    (map.paths || []).forEach(function (path, pi) {
      (path.points || []).forEach(function (point, qi) {
        const handle = new THREE.Mesh(handleGeo,
          pi === selectedPath && qi === selectedPoint ? handleMats.active
          : pi === selectedPath ? handleMats.onPath : handleMats.normal);
        handle.position.set(point[0], Game.world.heightAt(point[0], point[1]) + 0.45, point[1]);
        handle.renderOrder = 10;
        handle.userData.pathIndex = pi;
        handle.userData.pointIndex = qi;
        pathHandles.add(handle);
      });
    });
  }
  function refreshPaths() {
    rebuildPaths();
    rebuildPathHandles();
  }
  function currentPath() {
    return selectedPath != null && map.paths ? map.paths[selectedPath] || null : null;
  }
  function finishDrawing() {
    if (!drawingPath) return;
    drawingPath = false;
    const path = currentPath();
    if (path && path.points.length < 2) {
      // A path needs at least two points; drop the stub.
      map.paths.splice(selectedPath, 1);
      selectedPath = null;
      selectedPoint = null;
      refreshPaths();
      markDirty();
    }
    statusEl.textContent = path && path.points.length >= 2
      ? "Path finished · " + path.points.length + " points"
      : "Path cancelled";
    refreshInspector();
  }
  function deleteSelectedPoint() {
    const path = currentPath();
    if (!path || selectedPoint == null) return;
    pushUndo();
    path.points.splice(selectedPoint, 1);
    if (path.points.length < 2) {
      map.paths.splice(selectedPath, 1);
      selectedPath = null;
    }
    selectedPoint = null;
    refreshPaths();
    markDirty();
    refreshInspector();
  }
  function deleteSelectedPath() {
    if (!currentPath()) return;
    pushUndo();
    map.paths.splice(selectedPath, 1);
    selectedPath = null;
    selectedPoint = null;
    drawingPath = false;
    refreshPaths();
    markDirty();
    refreshInspector();
  }

  // ---- Camera ------------------------------------------------------
  const cam = {
    target: new THREE.Vector3(0, 0, -18),
    yaw: 0.5, pitch: 0.85, dist: 55,
  };
  const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 600);
  function applyCamera() {
    cam.pitch = Game.clamp(cam.pitch, 0.12, 1.45);
    cam.dist = Game.clamp(cam.dist, 4, 170);
    const ty = Game.world.heightAt(cam.target.x, cam.target.z);
    camera.position.set(
      cam.target.x + Math.sin(cam.yaw) * Math.cos(cam.pitch) * cam.dist,
      ty + Math.sin(cam.pitch) * cam.dist,
      cam.target.z + Math.cos(cam.yaw) * Math.cos(cam.pitch) * cam.dist
    );
    camera.lookAt(cam.target.x, ty, cam.target.z);
  }
  function resize() {
    renderer.setSize(window.innerWidth, window.innerHeight, false);
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
  }
  window.addEventListener("resize", resize);
  resize();

  // ---- Picking -----------------------------------------------------
  const raycaster = new THREE.Raycaster();
  function groundPoint(event) {
    const rect = canvas.getBoundingClientRect();
    const ndc = new THREE.Vector2(
      ((event.clientX - rect.left) / rect.width) * 2 - 1,
      -((event.clientY - rect.top) / rect.height) * 2 + 1
    );
    raycaster.setFromCamera(ndc, camera);
    const origin = raycaster.ray.origin;
    const dir = raycaster.ray.direction;
    // March along the ray until it dips below the terrain, then bisect.
    let prevT = 0;
    let prevDiff = origin.y - Game.world.heightAt(origin.x, origin.z);
    for (let t = 1; t < 400; t += 1.5) {
      const x = origin.x + dir.x * t;
      const y = origin.y + dir.y * t;
      const z = origin.z + dir.z * t;
      const diff = y - Game.world.heightAt(x, z);
      if (diff <= 0 && prevDiff > 0) {
        let lo = prevT, hi = t;
        for (let i = 0; i < 18; i++) {
          const mid = (lo + hi) / 2;
          const mx = origin.x + dir.x * mid;
          const my = origin.y + dir.y * mid;
          const mz = origin.z + dir.z * mid;
          if (my - Game.world.heightAt(mx, mz) > 0) lo = mid; else hi = mid;
        }
        const ft = (lo + hi) / 2;
        return { x: origin.x + dir.x * ft, z: origin.z + dir.z * ft };
      }
      prevT = t; prevDiff = diff;
    }
    return null;
  }
  function pickObject(event) {
    const rect = canvas.getBoundingClientRect();
    const ndc = new THREE.Vector2(
      ((event.clientX - rect.left) / rect.width) * 2 - 1,
      -((event.clientY - rect.top) / rect.height) * 2 + 1
    );
    raycaster.setFromCamera(ndc, camera);
    const hits = raycaster.intersectObjects(objectsGroup.children, true);
    for (const hit of hits) {
      const id = hit.object.userData.objectId;
      if (id) return map.objects.find(function (o) { return o.id === id; }) || null;
    }
    return null;
  }
  function pickPathHandle(event) {
    const rect = canvas.getBoundingClientRect();
    const ndc = new THREE.Vector2(
      ((event.clientX - rect.left) / rect.width) * 2 - 1,
      -((event.clientY - rect.top) / rect.height) * 2 + 1
    );
    raycaster.setFromCamera(ndc, camera);
    const hits = raycaster.intersectObjects(pathHandles.children, false);
    return hits.length ? hits[0].object.userData : null;
  }
  function pickPathRibbon(event) {
    const rect = canvas.getBoundingClientRect();
    const ndc = new THREE.Vector2(
      ((event.clientX - rect.left) / rect.width) * 2 - 1,
      -((event.clientY - rect.top) / rect.height) * 2 + 1
    );
    raycaster.setFromCamera(ndc, camera);
    const hits = raycaster.intersectObjects(pathsGroup.children, false);
    for (const hit of hits) {
      if (hit.object.userData.pathIndex != null) return hit.object.userData.pathIndex;
    }
    return null;
  }

  // ---- Selection / inspector --------------------------------------
  let selected = null;
  const inspEmpty = document.getElementById("inspector-empty");
  const inspBody = document.getElementById("inspector-body");
  const inspTitle = document.getElementById("insp-title");
  const inspX = document.getElementById("insp-x");
  const inspZ = document.getElementById("insp-z");
  const inspRot = document.getElementById("insp-rot");
  const inspScale = document.getElementById("insp-scale");
  const inspFields = document.getElementById("insp-fields");
  const inspPath = document.getElementById("inspector-path");
  const pathTitle = document.getElementById("path-title");
  const pathInfo = document.getElementById("path-info");
  const pathWidthInput = document.getElementById("path-width");

  function updateSelectionRing() {
    if (!selected || !groupsById[selected.id]) {
      ring.visible = false;
      return;
    }
    const box = new THREE.Box3().setFromObject(groupsById[selected.id]);
    const size = box.getSize(new THREE.Vector3());
    const radius = Math.max(0.9, Math.hypot(size.x, size.z) / 2 + 0.35);
    ring.scale.set(radius, radius, 1);
    ring.position.set(
      selected.x,
      Game.world.heightAt(selected.x, selected.z) + 0.09,
      selected.z
    );
    ring.visible = true;
  }

  const inspectorEl = document.getElementById("inspector");
  function refreshInspector() {
    if (pathMode) {
      inspectorEl.classList.remove("hidden");
      inspEmpty.hidden = true;
      inspBody.hidden = true;
      inspPath.hidden = false;
      ring.visible = false;
      const path = currentPath();
      const total = (map.paths || []).length;
      pathTitle.textContent = drawingPath ? "Drawing path…"
        : path ? "Path " + (selectedPath + 1) + " of " + total : "Paths";
      pathInfo.textContent = drawingPath
        ? (path ? path.points.length + " point(s) — keep clicking, Enter to finish"
                : "Click the ground to drop the first point")
        : path
          ? path.points.length + " points" +
            (selectedPoint != null ? " · point " + (selectedPoint + 1) + " selected" : "")
          : total + " path(s) — click a point or a path to select it";
      pathWidthInput.disabled = !path;
      if (path) pathWidthInput.value = (path.width || 2.2).toFixed(1);
      document.getElementById("btn-path-del-point").disabled = selectedPoint == null;
      document.getElementById("btn-path-delete").disabled = !path;
      return;
    }
    inspPath.hidden = true;
    if (!selected) {
      inspectorEl.classList.add("hidden");
      inspEmpty.hidden = false;
      inspBody.hidden = true;
      updateSelectionRing();
      return;
    }
    const def = Game.models[selected.type];
    inspectorEl.classList.remove("hidden");
    inspEmpty.hidden = true;
    inspBody.hidden = false;
    inspTitle.textContent = def.label;
    inspX.value = selected.x.toFixed(2);
    inspZ.value = selected.z.toFixed(2);
    inspRot.value = Math.round((selected.rotY || 0) * 180 / Math.PI);
    inspScale.value = (selected.scale || 1).toFixed(2);
    inspFields.innerHTML = "";
    (def.fields || []).forEach(function (field) {
      const label = document.createElement("label");
      label.textContent = field.label + " ";
      let input;
      if (field.type === "select") {
        input = document.createElement("select");
        field.options.forEach(function (opt) {
          const option = document.createElement("option");
          option.value = opt;
          option.textContent = opt;
          input.appendChild(option);
        });
        input.value = selected.params[field.key];
        input.addEventListener("change", function () {
          pushUndo();
          selected.params[field.key] = input.value;
          rebuildObject(selected);
          markDirty();
        });
      } else if (field.type === "checkbox") {
        input = document.createElement("input");
        input.type = "checkbox";
        input.checked = !!selected.params[field.key];
        input.addEventListener("change", function () {
          pushUndo();
          selected.params[field.key] = input.checked;
          rebuildObject(selected);
          markDirty();
        });
      } else {
        input = document.createElement("input");
        input.type = "number";
        if (field.min != null) input.min = field.min;
        if (field.max != null) input.max = field.max;
        if (field.step != null) input.step = field.step;
        input.value = selected.params[field.key];
        input.addEventListener("change", function () {
          const value = parseFloat(input.value);
          if (isNaN(value)) return;
          pushUndo();
          selected.params[field.key] = value;
          rebuildObject(selected);
          markDirty();
        });
      }
      label.appendChild(input);
      inspFields.appendChild(label);
    });
    updateSelectionRing();
  }

  function select(obj) {
    selected = obj;
    refreshInspector();
  }

  function bindInspectorNumber(input, apply) {
    input.addEventListener("change", function () {
      if (!selected) return;
      const value = parseFloat(input.value);
      if (isNaN(value)) { refreshInspector(); return; }
      pushUndo();
      apply(value);
      rebuildObject(selected);
      markDirty();
      refreshInspector();
    });
  }
  bindInspectorNumber(inspX, function (v) { selected.x = v; });
  bindInspectorNumber(inspZ, function (v) { selected.z = v; });
  bindInspectorNumber(inspRot, function (v) { selected.rotY = v * Math.PI / 180; });
  bindInspectorNumber(inspScale, function (v) { selected.scale = Game.clamp(v, 0.1, 5); });

  // ---- Undo / autosave ---------------------------------------------
  const undoStack = [];
  const redoStack = [];
  function snapshot() { return JSON.stringify(map); }
  function pushUndo() {
    undoStack.push(snapshot());
    if (undoStack.length > 80) undoStack.shift();
    redoStack.length = 0;
  }
  function restore(json) {
    const selectedId = selected && selected.id;
    const keepPath = selectedPath, keepPoint = selectedPoint;
    map = JSON.parse(json);
    if (!Array.isArray(map.paths)) map.paths = [];
    selectedPath = keepPath != null && map.paths[keepPath] ? keepPath : null;
    selectedPoint = selectedPath != null && keepPoint != null &&
      map.paths[selectedPath].points[keepPoint] ? keepPoint : null;
    drawingPath = false;
    rebuildAllObjects();
    refreshPaths();
    updateSpawnMarker();
    document.getElementById("map-name").value = map.name || "";
    selected = map.objects.find(function (o) { return o.id === selectedId; }) || null;
    refreshInspector();
    markDirty();
  }
  function undo() {
    if (!undoStack.length) return;
    redoStack.push(snapshot());
    restore(undoStack.pop());
  }
  function redo() {
    if (!redoStack.length) return;
    undoStack.push(snapshot());
    restore(redoStack.pop());
  }
  let dirtyTimer = null;
  function markDirty() {
    const summary = map.objects.length + " objects · " +
      (map.paths || []).length + " paths";
    statusEl.textContent = summary + " · saving…";
    clearTimeout(dirtyTimer);
    dirtyTimer = setTimeout(function () {
      try {
        localStorage.setItem(AUTOSAVE_KEY, JSON.stringify(map));
        statusEl.textContent = summary + " · autosaved";
      } catch (e) {
        statusEl.textContent = summary + " · autosave unavailable";
      }
    }, 350);
  }

  // ---- Palette ------------------------------------------------------
  // Model previews: each palette thumbnail is the actual model,
  // rendered once offscreen (transparent background) and cached as
  // a data URL. Generated a few per frame after load so the editor
  // opens instantly.
  const thumbnails = {};
  function renderThumbnail(type) {
    const def = Game.models[type];
    const w = 138, h = 102;
    if (!renderThumbnail.renderer) {
      renderThumbnail.renderer = new THREE.WebGLRenderer({
        antialias: true, alpha: true, preserveDrawingBuffer: true,
      });
      renderThumbnail.renderer.setSize(w, h);
      renderThumbnail.renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderThumbnail.renderer.shadowMap.enabled = true;
      renderThumbnail.renderer.shadowMap.type = THREE.PCFShadowMap;
    }
    const thumbRenderer = renderThumbnail.renderer;
    const thumbScene = new THREE.Scene();
    thumbScene.add(new THREE.HemisphereLight(0xd6e0da, 0x5c6650, 1.25));
    const thumbSun = new THREE.DirectionalLight(0xfff1da, 1.8);
    thumbSun.position.set(14, 20, 9);
    thumbSun.castShadow = true;
    thumbSun.shadow.mapSize.set(512, 512);
    thumbSun.shadow.camera.left = -16; thumbSun.shadow.camera.right = 16;
    thumbSun.shadow.camera.top = 16; thumbSun.shadow.camera.bottom = -16;
    thumbScene.add(thumbSun);
    thumbScene.add(thumbSun.target);
    const groundY = Game.world.heightAt(0, 0);
    const disc = new THREE.Mesh(
      new THREE.CircleGeometry((def.labRadius || 10) * 0.52, 24),
      new THREE.MeshStandardMaterial({ color: 0x5f6f57, roughness: 1 })
    );
    disc.rotation.x = -Math.PI / 2;
    disc.position.y = groundY - 0.03;
    disc.receiveShadow = true;
    thumbScene.add(disc);
    // Building a model registers colliders/lights/particles; roll
    // those back so thumbnails leave no trace in the real world.
    const marks = [
      Game.W.colliders, Game.W.lanternLights, Game.W.windowMaterials,
      Game.W.campfireParticles, Game.W.boats,
    ].map(function (arr) { return [arr, arr.length]; });
    const obj = Game.createObject(type, 0, 0);
    obj.seed = 4242;
    obj.rotY = def.type === "fence" ? 0.5 : 0;
    const group = Game.buildModel(thumbScene, obj);
    marks.forEach(function (mark) { mark[0].length = mark[1]; });
    // Frame from the model's actual bounds so small props fill
    // their preview just like buildings do.
    const bbox = new THREE.Box3().setFromObject(group);
    const center = bbox.getCenter(new THREE.Vector3());
    const size = bbox.getSize(new THREE.Vector3());
    const radius = Math.max(size.x, size.y, size.z) * 1.28 + 0.6;
    const camera = new THREE.PerspectiveCamera(40, w / h, 0.1, 200);
    camera.position.set(
      center.x + Math.sin(0.7) * radius,
      center.y + radius * 0.42,
      center.z + Math.cos(0.7) * radius
    );
    camera.lookAt(center.x, center.y, center.z);
    thumbRenderer.setClearColor(0x000000, 0);
    thumbRenderer.render(thumbScene, camera);
    thumbnails[type] = thumbRenderer.domElement.toDataURL("image/png");
    if (group) {
      group.traverse(function (child) {
        if (child.geometry) child.geometry.dispose();
      });
    }
    document.querySelectorAll('img[data-thumb-for="' + type + '"]')
      .forEach(function (img) { img.src = thumbnails[type]; });
  }
  function generateThumbnails() {
    const queue = Game.modelOrder.slice();
    (function next() {
      const type = queue.shift();
      if (!type) return;
      try { renderThumbnail(type); } catch (e) { /* preview is optional */ }
      setTimeout(next, 30);
    })();
  }

  let placingType = null;
  let ghost = null;
  const paletteList = document.getElementById("palette-list");
  function buildPalette(filter) {
    paletteList.innerHTML = "";
    const categories = {};
    Game.modelOrder.forEach(function (type) {
      const def = Game.models[type];
      if (filter && def.label.toLowerCase().indexOf(filter) === -1 &&
          type.indexOf(filter) === -1) return;
      (categories[def.category] = categories[def.category] || []).push(def);
    });
    Object.keys(categories).forEach(function (category) {
      const head = document.createElement("div");
      head.className = "palette-category";
      head.textContent = category;
      paletteList.appendChild(head);
      categories[category].forEach(function (def) {
        const btn = document.createElement("button");
        btn.className = "palette-item" + (placingType === def.type ? " placing" : "");
        const img = document.createElement("img");
        img.alt = "";
        img.dataset.thumbFor = def.type;
        if (thumbnails[def.type]) img.src = thumbnails[def.type];
        const name = document.createElement("span");
        name.textContent = def.label;
        btn.appendChild(img);
        btn.appendChild(name);
        btn.addEventListener("click", function () {
          startPlacing(placingType === def.type ? null : def.type);
        });
        paletteList.appendChild(btn);
      });
    });
  }
  function startPlacing(type) {
    if (type && pathMode) setPathMode(false);
    placingType = type;
    if (ghost) {
      objectsGroup.remove(ghost);
      ghost = null;
    }
    if (type) {
      const obj = Game.createObject(type, cam.target.x, cam.target.z);
      obj.id = "__ghost";
      ghost = Game.buildModel(objectsGroup, obj);
      ghost.traverse(function (child) {
        if (child.isMesh) {
          child.material = child.material.clone();
          child.material.transparent = true;
          child.material.opacity = 0.55;
          child.castShadow = false;
        }
        child.userData.objectId = null;
      });
      ghost.userData.baseYOffset =
        ghost.position.y - Game.world.heightAt(obj.x, obj.z);
      select(null);
      statusEl.textContent = "Placing " + Game.models[type].label + " — click ground, Shift to repeat, Esc to stop";
    } else {
      markDirty();
    }
    buildPalette(document.getElementById("palette-search").value.toLowerCase());
  }
  document.getElementById("palette-search").addEventListener("input", function (e) {
    buildPalette(e.target.value.toLowerCase());
  });
  buildPalette("");
  setTimeout(generateThumbnails, 60);

  // ---- Mouse interaction --------------------------------------------
  let snap = true;
  function snapped(v) { return snap ? Math.round(v * 2) / 2 : Math.round(v * 100) / 100; }
  let drag = null; // {mode: "move"|"orbit"|"pan", ...}
  canvas.addEventListener("contextmenu", function (e) { e.preventDefault(); });

  canvas.addEventListener("pointerdown", function (event) {
    canvas.setPointerCapture(event.pointerId);
    if (event.button === 2) {
      if (placingType) { startPlacing(null); return; }
      if (drawingPath) { finishDrawing(); return; }
      drag = { mode: "orbit", x: event.clientX, y: event.clientY };
      return;
    }
    if (event.button === 1) {
      drag = { mode: "pan", x: event.clientX, y: event.clientY };
      return;
    }
    if (event.button !== 0) return;
    const ground = groundPoint(event);
    if (pathMode) {
      const handle = pickPathHandle(event);
      if (handle && !drawingPath) {
        selectedPath = handle.pathIndex;
        selectedPoint = handle.pointIndex;
        if (event.altKey) { deleteSelectedPoint(); return; }
        pushUndo();
        drag = { mode: "path-point", moved: false };
        rebuildPathHandles();
        refreshInspector();
        return;
      }
      if (drawingPath) {
        if (!ground) return;
        pushUndo();
        if (!currentPath()) {
          map.paths.push({ width: 2.2, points: [] });
          selectedPath = map.paths.length - 1;
        }
        currentPath().points.push([snapped(ground.x), snapped(ground.z)]);
        selectedPoint = currentPath().points.length - 1;
        refreshPaths();
        markDirty();
        refreshInspector();
        return;
      }
      const ribbon = pickPathRibbon(event);
      if (ribbon != null) {
        selectedPath = ribbon;
        selectedPoint = null;
        rebuildPathHandles();
        refreshInspector();
        return;
      }
      selectedPath = null;
      selectedPoint = null;
      rebuildPathHandles();
      refreshInspector();
      drag = { mode: "orbit", x: event.clientX, y: event.clientY };
      return;
    }
    if (placingType) {
      if (!ground) return;
      pushUndo();
      const obj = Game.createObject(placingType, snapped(ground.x), snapped(ground.z));
      map.objects.push(obj);
      buildObject(obj);
      if (!event.shiftKey) {
        startPlacing(null);
        select(obj);
      }
      markDirty();
      return;
    }
    const hit = pickObject(event);
    if (hit) {
      select(hit);
      pushUndo();
      drag = {
        mode: "move", obj: hit,
        dx: hit.x - (ground ? ground.x : hit.x),
        dz: hit.z - (ground ? ground.z : hit.z),
        moved: false,
      };
    } else {
      select(null);
      drag = { mode: "orbit", x: event.clientX, y: event.clientY };
    }
  });

  canvas.addEventListener("pointermove", function (event) {
    if (placingType && ghost) {
      const ground = groundPoint(event);
      if (ground) {
        ghost.position.x = snapped(ground.x);
        ghost.position.z = snapped(ground.z);
        ghost.position.y =
          Game.world.heightAt(ghost.position.x, ghost.position.z) +
          ghost.userData.baseYOffset;
      }
      return;
    }
    if (!drag) return;
    if (drag.mode === "orbit") {
      cam.yaw -= (event.clientX - drag.x) * 0.005;
      cam.pitch += (event.clientY - drag.y) * 0.005;
      drag.x = event.clientX; drag.y = event.clientY;
    } else if (drag.mode === "pan") {
      panBy(event.clientX - drag.x, event.clientY - drag.y);
      drag.x = event.clientX; drag.y = event.clientY;
    } else if (drag.mode === "path-point") {
      const ground = groundPoint(event);
      const path = currentPath();
      if (!ground || !path || selectedPoint == null) return;
      path.points[selectedPoint] = [snapped(ground.x), snapped(ground.z)];
      drag.moved = true;
      refreshPaths();
    } else if (drag.mode === "move") {
      const ground = groundPoint(event);
      if (!ground) return;
      drag.obj.x = snapped(ground.x + drag.dx);
      drag.obj.z = snapped(ground.z + drag.dz);
      drag.moved = true;
      const group = groupsById[drag.obj.id];
      if (group) {
        group.position.x = drag.obj.x;
        group.position.z = drag.obj.z;
        group.position.y =
          Game.world.heightAt(drag.obj.x, drag.obj.z) + group.userData.baseYOffset;
      }
      refreshInspector();
    }
  });

  canvas.addEventListener("pointerup", function () {
    if (drag && drag.mode === "path-point") {
      if (drag.moved) markDirty();
      else undoStack.pop(); // click without drag: no undo entry
      refreshInspector();
    }
    if (drag && drag.mode === "move") {
      if (drag.moved) {
        // Terrain-baked models (field, fence) need a rebuild at the
        // new spot; simple models were already moved live.
        if (drag.obj.type === "field" || drag.obj.type === "fence") {
          rebuildObject(drag.obj);
        }
        markDirty();
      } else {
        undoStack.pop(); // click without drag: no undo entry
      }
      refreshInspector();
    }
    drag = null;
  });

  canvas.addEventListener("dblclick", function (event) {
    if (!pathMode || drawingPath) return;
    const ground = groundPoint(event);
    if (!ground) return;
    // Insert into the selected path, or the one under the cursor.
    let pi = pickPathRibbon(event);
    if (pi == null) pi = selectedPath;
    if (pi == null || !map.paths[pi]) return;
    const path = map.paths[pi];
    // Find the segment the new point belongs to (nearest segment).
    let best = 1, bestDist = Infinity;
    for (let i = 0; i < path.points.length - 1; i++) {
      const ax = path.points[i][0], az = path.points[i][1];
      const bx = path.points[i + 1][0], bz = path.points[i + 1][1];
      const dx = bx - ax, dz = bz - az;
      const len2 = dx * dx + dz * dz || 1;
      const t = Game.clamp(((ground.x - ax) * dx + (ground.z - az) * dz) / len2, 0, 1);
      const dist = Math.hypot(ground.x - (ax + dx * t), ground.z - (az + dz * t));
      if (dist < bestDist) { bestDist = dist; best = i + 1; }
    }
    pushUndo();
    path.points.splice(best, 0, [snapped(ground.x), snapped(ground.z)]);
    selectedPath = pi;
    selectedPoint = best;
    refreshPaths();
    markDirty();
    refreshInspector();
  });

  canvas.addEventListener("wheel", function (event) {
    event.preventDefault();
    cam.dist *= event.deltaY > 0 ? 1.12 : 0.89;
  }, { passive: false });

  function panBy(dx, dy) {
    const scale = cam.dist * 0.0016;
    const sin = Math.sin(cam.yaw), cos = Math.cos(cam.yaw);
    cam.target.x -= (dx * cos - dy * sin) * scale;
    cam.target.z -= (-dx * sin - dy * cos) * scale;
  }

  // ---- Keyboard -------------------------------------------------------
  const keys = {};
  window.addEventListener("keydown", function (e) {
    if (e.target.tagName === "INPUT" || e.target.tagName === "SELECT") return;
    keys[e.code] = true;
    const mod = e.ctrlKey || e.metaKey;
    if (mod && e.code === "KeyZ") { e.preventDefault(); undo(); return; }
    if (mod && e.code === "KeyY") { e.preventDefault(); redo(); return; }
    if (mod && e.code === "KeyD") { e.preventDefault(); duplicateSelected(); return; }
    if (e.code === "Escape") {
      if (drawingPath) finishDrawing();
      else if (placingType) startPlacing(null);
      else if (pathMode) setPathMode(false);
      else select(null);
    } else if (e.code === "Enter" && drawingPath) {
      finishDrawing();
    } else if ((e.code === "Delete" || e.code === "Backspace") && pathMode) {
      if (selectedPoint != null) deleteSelectedPoint();
    } else if ((e.code === "Delete" || e.code === "Backspace") && selected) {
      deleteSelected();
    } else if (e.code === "KeyQ" && selected) {
      rotateSelected(snap ? Math.PI / 12 : 0.05);
    } else if (e.code === "KeyE" && selected) {
      rotateSelected(snap ? -Math.PI / 12 : -0.05);
    } else if (e.code === "BracketLeft" && selected) {
      scaleSelected(0.92);
    } else if (e.code === "BracketRight" && selected) {
      scaleSelected(1.08);
    } else if (e.code === "KeyF" && selected) {
      cam.target.set(selected.x, 0, selected.z);
      cam.dist = Math.min(cam.dist, 26);
    } else if (e.code === "KeyG") {
      toggleGrid();
    }
  });
  window.addEventListener("keyup", function (e) { keys[e.code] = false; });

  function rotateSelected(delta) {
    pushUndo();
    selected.rotY = (selected.rotY || 0) + delta;
    rebuildObject(selected);
    markDirty();
    refreshInspector();
  }
  function scaleSelected(factor) {
    pushUndo();
    selected.scale = Game.clamp((selected.scale || 1) * factor, 0.1, 5);
    rebuildObject(selected);
    markDirty();
    refreshInspector();
  }
  function duplicateSelected() {
    if (!selected) return;
    pushUndo();
    const copy = clone(selected);
    copy.id = Game.newObjectId();
    copy.x = snapped(copy.x + 2);
    copy.z = snapped(copy.z + 2);
    map.objects.push(copy);
    buildObject(copy);
    select(copy);
    markDirty();
  }
  function deleteSelected() {
    if (!selected) return;
    pushUndo();
    removeGroup(selected);
    map.objects = map.objects.filter(function (o) { return o.id !== selected.id; });
    select(null);
    markDirty();
  }
  document.getElementById("btn-duplicate").addEventListener("click", duplicateSelected);
  document.getElementById("btn-delete").addEventListener("click", deleteSelected);
  document.getElementById("btn-reroll").addEventListener("click", function () {
    if (!selected) return;
    pushUndo();
    selected.seed = Math.floor(Math.random() * 1e9);
    rebuildObject(selected);
    markDirty();
  });

  // ---- Toolbar ---------------------------------------------------------
  const mapNameInput = document.getElementById("map-name");
  mapNameInput.value = map.name || "";
  mapNameInput.addEventListener("change", function () {
    map.name = mapNameInput.value;
    markDirty();
  });

  document.getElementById("btn-new").addEventListener("click", function () {
    if (!confirm("Start a new empty map? Unsaved edits will be lost (autosave is replaced).")) return;
    pushUndo();
    map = {
      version: 1, name: "Untitled map",
      spawn: { x: 4.45, z: 40, yaw: 0 },
      paths: [], objects: [],
    };
    mapNameInput.value = map.name;
    selectedPath = null; selectedPoint = null; drawingPath = false;
    rebuildAllObjects();
    refreshPaths();
    updateSpawnMarker();
    select(null);
    markDirty();
  });
  document.getElementById("btn-reset").addEventListener("click", function () {
    if (!confirm("Discard edits and reload the bundled prototype map?")) return;
    pushUndo();
    map = clone(Game.maps.prototype);
    mapNameInput.value = map.name || "";
    selectedPath = null; selectedPoint = null; drawingPath = false;
    rebuildAllObjects();
    refreshPaths();
    updateSpawnMarker();
    select(null);
    markDirty();
  });

  const fileInput = document.getElementById("file-load");
  document.getElementById("btn-load").addEventListener("click", function () {
    fileInput.click();
  });
  fileInput.addEventListener("change", function () {
    const file = fileInput.files[0];
    if (!file) return;
    file.text().then(function (text) {
      try {
        const loaded = JSON.parse(text);
        if (!loaded || !Array.isArray(loaded.objects)) {
          throw new Error("not a map file (missing objects array)");
        }
        pushUndo();
        map = loaded;
        mapNameInput.value = map.name || "";
        if (!Array.isArray(map.paths)) map.paths = [];
        selectedPath = null; selectedPoint = null; drawingPath = false;
        rebuildAllObjects();
        refreshPaths();
        updateSpawnMarker();
        select(null);
        markDirty();
        statusEl.textContent = "Loaded " + file.name + " · " + map.objects.length + " objects";
      } catch (err) {
        alert("Could not load map: " + err.message);
      }
      fileInput.value = "";
    });
  });

  document.getElementById("btn-save").addEventListener("click", function () {
    const blob = new Blob([JSON.stringify(map, null, 1)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = (map.name || "map").toLowerCase().replace(/[^a-z0-9]+/g, "-") + ".json";
    a.click();
    URL.revokeObjectURL(a.href);
    statusEl.textContent = "Saved " + a.download;
  });

  document.getElementById("btn-undo").addEventListener("click", undo);
  document.getElementById("btn-redo").addEventListener("click", redo);

  const gridBtn = document.getElementById("btn-grid");
  function toggleGrid() {
    grid.visible = !grid.visible;
    gridBtn.classList.toggle("on", grid.visible);
  }
  gridBtn.addEventListener("click", toggleGrid);

  const snapBtn = document.getElementById("btn-snap");
  snapBtn.addEventListener("click", function () {
    snap = !snap;
    snapBtn.classList.toggle("on", snap);
  });

  const pathsBtn = document.getElementById("btn-paths");
  function setPathMode(on) {
    if (!on && drawingPath) finishDrawing();
    pathMode = on;
    pathsBtn.classList.toggle("on", on);
    pathHandles.visible = on;
    if (on) {
      if (placingType) startPlacing(null);
      selected = null;
      if (!Array.isArray(map.paths)) map.paths = [];
      rebuildPathHandles();
      statusEl.textContent = "Paths — drag points to reshape, double-click a path to add a point";
    } else {
      selectedPath = null;
      selectedPoint = null;
      markDirty();
    }
    refreshInspector();
  }
  pathsBtn.addEventListener("click", function () { setPathMode(!pathMode); });
  document.getElementById("btn-path-new").addEventListener("click", function () {
    drawingPath = true;
    selectedPath = null;
    selectedPoint = null;
    rebuildPathHandles();
    statusEl.textContent = "Drawing path — click points on the ground, Enter to finish";
    refreshInspector();
  });
  document.getElementById("btn-path-del-point").addEventListener("click", deleteSelectedPoint);
  document.getElementById("btn-path-delete").addEventListener("click", deleteSelectedPath);
  pathWidthInput.addEventListener("change", function () {
    const path = currentPath();
    const value = parseFloat(pathWidthInput.value);
    if (!path || isNaN(value)) { refreshInspector(); return; }
    pushUndo();
    path.width = Game.clamp(value, 0.8, 6);
    refreshPaths();
    markDirty();
    refreshInspector();
  });

  document.getElementById("btn-spawn").addEventListener("click", function () {
    pushUndo();
    const at = selected || cam.target;
    map.spawn = {
      x: Math.round(at.x * 100) / 100,
      z: Math.round(at.z * 100) / 100,
      yaw: (map.spawn && map.spawn.yaw) || 0,
    };
    updateSpawnMarker();
    markDirty();
    statusEl.textContent = "Spawn set to " + map.spawn.x + ", " + map.spawn.z;
  });

  document.getElementById("btn-playtest").addEventListener("click", function () {
    try { localStorage.setItem(AUTOSAVE_KEY, JSON.stringify(map)); } catch (e) {}
    window.open("index.html?playtest=1&view=spawn", "_blank");
  });

  // ---- Loop --------------------------------------------------------------
  const clock = new THREE.Clock();
  let firstFrame = true;
  function animate() {
    requestAnimationFrame(animate);
    const dt = Math.min(clock.getDelta(), 0.05);
    // WASD pan relative to camera yaw.
    const speed = cam.dist * 0.9 * dt;
    const sin = Math.sin(cam.yaw), cos = Math.cos(cam.yaw);
    if (keys.KeyW) { cam.target.x -= sin * speed; cam.target.z -= cos * speed; }
    if (keys.KeyS) { cam.target.x += sin * speed; cam.target.z += cos * speed; }
    if (keys.KeyA) { cam.target.x -= cos * speed; cam.target.z += sin * speed; }
    if (keys.KeyD) { cam.target.x += cos * speed; cam.target.z -= sin * speed; }
    cam.target.x = Game.clamp(cam.target.x, -70, 70);
    cam.target.z = Game.clamp(cam.target.z, -70, 70);
    applyCamera();
    spawnCone.position.y = 1.6 + Math.sin(clock.elapsedTime * 2.4) * 0.18;
    Game.world.update(dt, clock.elapsedTime); // fire, boats, water
    renderer.render(scene, camera);
    if (firstFrame) {
      firstFrame = false;
      window.__editorReady = true;
    }
  }
  animate();

  statusEl.textContent = map.objects.length + " objects" +
    (restored ? " · restored autosave (Reset for the bundled map)" : " · bundled prototype map");
  refreshInspector();

  // Exposed for headless tests.
  window.__editor = {
    get map() { return map; },
    get pathMode() { return pathMode; },
    get selectedPath() { return selectedPath; },
    get selectedPoint() { return selectedPoint; },
    select: select,
    startPlacing: startPlacing,
    setPathMode: setPathMode,
    undo: undo,
  };
})();
