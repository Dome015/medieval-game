// ------------------------------------------------------------------
// The model editor (model-editor.html): open any model of the game,
// shape it polygon by polygon, paint its textures, and save it as a
// file in js/models/edited/ that the game loads in place of the code
// that made it (js/models/edited.js has the format).
//
// Inside, a model is:
//   { name, base, kind: "rig" | "model", options, lights,
//     parts: [{ name, parent, pivot: [x, y, z], hidden,
//               verts: [[x, y, z], ...],                (model space)
//               faces: [{ v: [a, b, c], uv: [[u, v] x3], t: texture, s: [shade x3] }] }],
//     textures: { name: { w, h, options, data: Uint8ClampedArray (RGBA),
//                         canvas, tex (THREE texture), shared } } }
// ------------------------------------------------------------------
(function () {
  "use strict";
  const V3 = THREE.Vector3, $ = function (id) { return document.getElementById(id); };
  const TAU = Math.PI * 2;

  // ---- State ---------------------------------------------------------------
  const S = {
    model: null,
    mode: "shape",       // shape | paint | uv
    sel: "face",         // vertex | face | part
    tool: "move",        // move | rotate | scale
    ptool: "brush",      // brush | shade | fill | pick
    part: 0,             // the part being worked on
    verts: [],           // selected points: [part, index], in the order picked
    faces: new Set(),    // selected faces: "part:index"
    mirror: true, edges: true, xray: false, ortho: false,
    texName: null,       // the texture shown in the picture panel
    color: [120, 100, 80, 255], brush: 1,
    dirty: false,
    uvSel: new Set(),    // picked texture corners: "part:face:corner"
  };
  const undoStack = [], redoStack = [];

  // ---- Small helpers ---------------------------------------------------------
  const fkey = function (p, i) { return p + ":" + i; };
  const unkey = function (k) { return k.split(":").map(Number); };
  const round = function (v, d) { const k = Math.pow(10, d); return Math.round(v * k) / k; };
  function flash(text, long) {
    const m = $("msg");
    m.textContent = text;
    m.style.opacity = 1;
    clearTimeout(flash.t);
    flash.t = setTimeout(function () { m.style.opacity = 0; }, long ? 4500 : 1800);
  }
  function markDirty() { S.dirty = true; $("dirty").textContent = "● unsaved"; }
  function partOf(i) { return S.model.parts[i]; }
  // The part on the other side: armL <-> armR. Itself if it has no pair.
  function mirrorPart(i) {
    const n = partOf(i).name, m = /^(.*)([LR])$/.exec(n);
    if (!m) return i;
    const other = m[1] + (m[2] === "L" ? "R" : "L");
    const j = S.model.parts.findIndex(function (p) { return p.name === other; });
    return j < 0 ? i : j;
  }
  // The point on the other side of a point: same part or its pair, at -x.
  function mirrorVert(p, i) {
    const q = mirrorPart(p), v = partOf(p).verts[i], vs = partOf(q).verts;
    let best = -1, bd = 1e-4;
    for (let j = 0; j < vs.length; j++) {
      const d = Math.abs(vs[j][0] + v[0]) + Math.abs(vs[j][1] - v[1]) + Math.abs(vs[j][2] - v[2]);
      if (d < bd) { bd = d; best = j; }
    }
    return best < 0 ? null : [q, best];
  }
  function mirrorFace(p, fi) {
    const f = partOf(p).faces[fi], m = f.v.map(function (v) { return mirrorVert(p, v); });
    if (m.some(function (x) { return !x || x[0] !== m[0][0]; })) return null;
    const q = m[0][0], want = m.map(function (x) { return x[1]; }).sort().join(",");
    const fs = partOf(q).faces;
    for (let j = 0; j < fs.length; j++) if (fs[j].v.slice().sort().join(",") === want) return [q, j];
    return null;
  }

  // ---- Textures ----------------------------------------------------------------
  function makeTexture(name, w, h, options, data) {
    const canvas = document.createElement("canvas");
    canvas.width = w; canvas.height = h;
    const t = { w: w, h: h, options: options || {}, data: data, canvas: canvas, ctx: canvas.getContext("2d") };
    t.tex = new THREE.CanvasTexture(canvas);
    t.tex.magFilter = THREE.NearestFilter;
    t.tex.minFilter = THREE.NearestFilter;
    t.tex.generateMipmaps = false;
    t.tex.wrapS = THREE.RepeatWrapping;
    t.tex.wrapT = t.options.cutout ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
    t.tex.colorSpace = THREE.SRGBColorSpace;
    pushPixels(t);
    return t;
  }
  // New pixels, perhaps of another size.
  function setPixels(t, w, h, data) {
    if (w !== t.w || h !== t.h) {
      t.w = w; t.h = h;
      t.canvas.width = w; t.canvas.height = h;
      t.tex.dispose();
      t.tex.image = t.canvas;
    }
    t.data = data;
    pushPixels(t);
  }
  function pushPixels(t) {
    const img = t.ctx.createImageData(t.w, t.h);
    img.data.set(t.data);
    t.ctx.putImageData(img, 0, 0);
    t.tex.needsUpdate = true;
  }
  // What can be saved of a texture's settings (no functions).
  function plainOptions(o) {
    const out = {};
    Object.keys(o || {}).forEach(function (k) {
      const v = o[k];
      if (typeof v === "function" || k === "width" || k === "height") return;
      try { out[k] = JSON.parse(JSON.stringify(v)); } catch (e) { /* skip */ }
    });
    return out;
  }
  function gameTexture(name) {
    const tex = Game.textures[name];
    if (!tex || !tex.image) return null;
    const img = tex.image, w = img.width, h = img.height;
    const c = document.createElement("canvas");
    c.width = w; c.height = h;
    const g = c.getContext("2d");
    g.drawImage(img, 0, 0);
    return makeTexture(name, w, h, plainOptions(Game.textureInfo[name]), new Uint8ClampedArray(g.getImageData(0, 0, w, h).data));
  }

  // ---- Opening -------------------------------------------------------------------
  // From a saved file's data (js/models/edited.js layout).
  function fromData(d) {
    const texNames = Object.keys(d.textures);
    const textures = {};
    texNames.forEach(function (n) {
      const t = d.textures[n];
      if (!t.rgba) { textures[n] = gameTexture(n) || makeTexture(n, t.w, t.h, {}, new Uint8ClampedArray(t.w * t.h * 4).fill(200)); return; }
      textures[n] = makeTexture(n, t.w, t.h, t.options, new Uint8ClampedArray(Game.editedFormat.fromBase64(t.rgba)));
      textures[n].own = !!t.own;
      textures[n].changed = true;
    });
    return {
      name: d.name, base: d.base || d.name, kind: d.kind, options: d.options || {}, lights: d.lights || [], textures: textures,
      parts: d.parts.map(function (p) {
        const verts = [];
        for (let i = 0; i < p.verts.length; i += 3) verts.push([p.verts[i], p.verts[i + 1], p.verts[i + 2]]);
        return { name: p.name, parent: p.parent, pivot: p.pivot.slice(), verts: verts,
          faces: p.faces.map(function (f) { return { v: [f[0], f[1], f[2]], t: texNames[f[3]], uv: [[f[4], f[5]], [f[6], f[7]], [f[8], f[9]]], s: [f[10], f[11], f[12]], up: f[13] || 0 }; }) };
      }),
    };
  }
  // The settings of a definition that can be saved.
  function defOptions(def) {
    const out = {};
    Object.keys(def).forEach(function (k) {
      if (["build", "pose", "type", "edited"].indexOf(k) >= 0 || typeof def[k] === "function") return;
      try { out[k] = JSON.parse(JSON.stringify(def[k])); } catch (e) { /* skip */ }
    });
    return out;
  }
  // Triangles out of built meshes, into a part: corners at the same
  // place become one point, so moving it moves every face on it.
  function addMeshes(part, meshes, toSpace, textures) {
    const index = new Map();
    const pointAt = function (x, y, z) {
      const k = Math.round(x * 1e5) + "," + Math.round(y * 1e5) + "," + Math.round(z * 1e5);
      let i = index.get(k);
      if (i == null) { i = part.verts.length; part.verts.push([round(x, 5), round(y, 5), round(z, 5)]); index.set(k, i); }
      return i;
    };
    meshes.forEach(function (mesh) {
      const name = mesh.userData.texture, g = mesh.geometry, pos = g.attributes.position, uv = g.attributes.uv, col = g.attributes.color, nor = g.attributes.normal;
      if (!textures[name]) { const t = gameTexture(name); if (!t) return; textures[name] = t; }
      mesh.updateMatrixWorld(true);
      const m = toSpace.clone().multiply(mesh.matrixWorld), p = new V3();
      for (let i = 0; i + 2 < pos.count; i += 3) {
        const f = { v: [], uv: [], s: [], t: name }, q = [];
        for (let j = 0; j < 3; j++) {
          p.fromBufferAttribute(pos, i + j).applyMatrix4(m);
          q.push(p.clone());
          f.v.push(pointAt(p.x, p.y, p.z));
          f.uv.push([round(uv.getX(i + j), 5), round(uv.getY(i + j), 5)]);
          f.s.push(col ? round(col.getX(i + j), 3) : 1);
        }
        // Cards of corn and leaves are lit like the ground below them
        // (the builder's `up`), whichever way they face.
        const gn = q[1].sub(q[0]).cross(q[2].sub(q[0])).normalize();
        if (nor && [0, 1, 2].every(function (j) { return nor.getY(i + j) > 0.9999; }) && Math.abs(gn.y) < 0.99) f.up = 1;
        if (f.v[0] !== f.v[1] && f.v[1] !== f.v[2] && f.v[0] !== f.v[2]) part.faces.push(f);
      }
    });
  }
  function importRig(name) {
    const def = Game.rigs[name], rig = Game.buildRig(name, 1);
    rig.root.scale.setScalar(1); // as it is drawn, not as tall as def.size makes it
    rig.root.updateMatrixWorld(true);
    const textures = {}, parts = [];
    const ident = new THREE.Matrix4();
    Object.keys(rig.parts).forEach(function (pn) {
      const g = rig.parts[pn];
      const part = { name: pn, parent: g.parent === rig.root ? null : g.parent.name, pivot: rig.pivots[pn].slice(), verts: [], faces: [] };
      addMeshes(part, g.children.filter(function (c) { return c.isMesh; }), ident, textures);
      parts.push(part);
    });
    const lights = rig.lights.map(function (l) {
      const pn = l.anchor.parent.name, pv = rig.pivots[pn], o = {};
      Object.keys(l).forEach(function (k) { if (k !== "anchor" && typeof l[k] !== "function") o[k] = l[k]; });
      return { part: pn, at: [l.anchor.position.x + pv[0], l.anchor.position.y + pv[1], l.anchor.position.z + pv[2]], o: o };
    });
    return { name: name, base: name, kind: "rig", options: defOptions(def), lights: lights, textures: textures, parts: parts };
  }
  let landOpen = false;
  function importModel(name) {
    if (!landOpen) { Game.land.open(Game.maps.prototype); landOpen = true; }
    const def = Game.models[name], scene = new THREE.Scene();
    const obj = Game.createObject(name, 0, 0);
    obj.seed = 1;
    // Only the model's own shape: what the last builder pours out.
    // Boats and the like, which its code adds besides, it still adds
    // when the edited model is built (js/models/edited.js).
    const finish = Game.Builder.prototype.finish;
    let own = [];
    Game.Builder.prototype.finish = function (g) {
      const before = g.children.length;
      finish.call(this, g);
      own = g.children.slice(before);
    };
    let group;
    try { group = Game.buildModel(scene, obj); } finally { Game.Builder.prototype.finish = finish; }
    group.updateMatrixWorld(true);
    const toSpace = group.matrixWorld.clone().invert(), meshes = own.filter(function (c) { return c.isMesh && c.userData.texture; });
    const textures = {}, part = { name: "model", parent: null, pivot: [0, 0, 0], verts: [], faces: [] };
    addMeshes(part, meshes, toSpace, textures);
    return { name: name, base: name, kind: "model", options: defOptions(def), lights: [], textures: textures, parts: [part] };
  }
  function openModel(m) {
    S.model = m;
    S.part = 0;
    // Start on the part with the most faces (the body, not an empty root).
    let most = -1;
    m.parts.forEach(function (p, i) { if (p.faces.length > most) { most = p.faces.length; S.part = i; } });
    S.verts = []; S.faces.clear(); S.uvSel.clear();
    undoStack.length = 0; redoStack.length = 0;
    S.texName = Object.keys(m.textures)[0] || null;
    S.dirty = false; $("dirty").textContent = "";
    $("modelName").textContent = m.name + (m.kind === "rig" ? "  (moving model)" : "");
    markShared();
    rebuild(); frameAll(); refreshPanels();
  }
  function openByName(value) {
    const kind = value.split(":")[0], name = value.slice(kind.length + 1);
    try {
      if (kind === "edited") openModel(fromData(Game.edited[name]));
      else if (kind === "rig") openModel(importRig(name));
      else openModel(importModel(name));
      flash("Opened " + name);
    } catch (e) {
      console.error(e);
      flash("Could not open " + name + ": " + e.message, true);
    }
  }
  // Which textures other models of the game use too: painting those
  // changes them everywhere (unless the model gets its own copy).
  // Which models use each texture, found once by building them all:
  // painting a texture changes every model on it.
  let users = null;
  function texUsers() {
    if (users) return users;
    users = {};
    const note = function (model, root) {
      root.traverse(function (c) { if (c.isMesh && c.userData.texture) (users[c.userData.texture] = users[c.userData.texture] || new Set()).add(model); });
    };
    Object.keys(Game.rigs).forEach(function (n) { try { note(n, Game.buildRig(n, 1).root); } catch (e) { /* skip */ } });
    if (!landOpen) { Game.land.open(Game.maps.prototype); landOpen = true; }
    Game.modelOrder.forEach(function (n) {
      try { const o = Game.createObject(n, 0, 0); o.seed = 1; note(n, Game.buildModel(new THREE.Scene(), o)); } catch (e) { /* skip */ }
    });
    return users;
  }
  function markShared() {
    const m = S.model, u = texUsers();
    Object.keys(m.textures).forEach(function (n) {
      const others = Array.from(u[n] || []).filter(function (x) { return x !== m.name && x !== m.base; });
      m.textures[n].shared = !m.textures[n].own && others.length > 0;
      m.textures[n].others = others;
    });
  }
  // The game draws at most 256 textures (one byte picks it), not
  // counting those only moving models wear (they have their own atlas).
  function texturesLeft() {
    const all = new Set(Object.keys(Game.textures).filter(function (n) { return !(Game.textureInfo[n] || {}).rig; }));
    Object.keys(S.model.textures).forEach(function (n) { all.add(n); });
    return 256 - all.size;
  }

  // ---- Saving --------------------------------------------------------------------
  function toData() {
    const m = S.model, texNames = [];
    m.parts.forEach(function (p) { p.faces.forEach(function (f) { if (texNames.indexOf(f.t) < 0) texNames.push(f.t); }); });
    const textures = {};
    texNames.forEach(function (n) {
      const t = m.textures[n];
      // A game texture left as it was is only named: the game still
      // makes it. One painted or made here is saved pixel by pixel.
      if (!t.changed && !t.own && Game.textures[n] && !(Game.edited[m.name] && Game.edited[m.name].textures[n] && Game.edited[m.name].textures[n].rgba)) {
        textures[n] = { w: t.w, h: t.h };
        return;
      }
      textures[n] = { w: t.w, h: t.h, options: t.options, own: !!t.own, rgba: Game.editedFormat.toBase64(new Uint8Array(t.data.buffer, t.data.byteOffset, t.data.length)) };
    });
    return {
      format: 1, name: m.name, base: m.base, kind: m.kind, options: m.options, lights: m.lights,
      parts: m.parts.map(function (p) {
        const verts = [];
        p.verts.forEach(function (v) { verts.push(round(v[0], 5), round(v[1], 5), round(v[2], 5)); });
        return { name: p.name, parent: p.parent, pivot: p.pivot, verts: verts,
          faces: p.faces.map(function (f) {
            return [f.v[0], f.v[1], f.v[2], texNames.indexOf(f.t),
              round(f.uv[0][0], 5), round(f.uv[0][1], 5), round(f.uv[1][0], 5), round(f.uv[1][1], 5), round(f.uv[2][0], 5), round(f.uv[2][1], 5),
              round(f.s[0], 3), round(f.s[1], 3), round(f.s[2], 3)].concat(f.up ? [1] : []);
          }) };
      }),
      textures: textures,
    };
  }
  function fileText(d) {
    // One part, one texture per line, so the file stays readable.
    const head = Object.assign({}, d);
    delete head.parts; delete head.textures;
    const lines = [];
    lines.push("// Made in the model editor (model-editor.html). Format: js/models/edited.js");
    lines.push("Game.defineEdited(Object.assign(" + JSON.stringify(head) + ", {");
    lines.push("parts: [");
    d.parts.forEach(function (p) { lines.push(JSON.stringify(p) + ","); });
    lines.push("],");
    lines.push("textures: {");
    Object.keys(d.textures).forEach(function (n) { lines.push(JSON.stringify(n) + ": " + JSON.stringify(d.textures[n]) + ","); });
    lines.push("},");
    lines.push("}));");
    return lines.join("\n") + "\n";
  }
  function parseFile(text) {
    const at = text.indexOf("Game.defineEdited(");
    if (at < 0) throw new Error("not a file saved by the model editor");
    let data = null;
    const fake = { defineEdited: function (d) { data = d; } };
    // The file is data written by this editor: run it against a stand-in.
    new Function("Game", text)(fake);
    if (!data) throw new Error("no model in the file");
    return data;
  }

  // The folder js/models/edited, once you have picked it (Chrome, Edge):
  // saving then writes there directly and keeps list.js up to date.
  let folder = null;
  const DB = "model-editor";
  function idb(mode, fn) {
    return new Promise(function (resolve, reject) {
      const req = indexedDB.open(DB, 1);
      req.onupgradeneeded = function () { req.result.createObjectStore("handles"); };
      req.onsuccess = function () {
        const tx = req.result.transaction("handles", mode), st = tx.objectStore("handles");
        const r = fn(st);
        tx.oncomplete = function () { resolve(r && r.result); };
        tx.onerror = function () { reject(tx.error); };
      };
      req.onerror = function () { reject(req.error); };
    });
  }
  async function getFolder() {
    if (!window.showDirectoryPicker) return null;
    if (!folder) {
      try { folder = await idb("readonly", function (st) { return st.get("edited"); }); } catch (e) { folder = null; }
    }
    if (folder) {
      const ok = (await folder.queryPermission({ mode: "readwrite" })) === "granted" || (await folder.requestPermission({ mode: "readwrite" })) === "granted";
      if (ok) return folder;
    }
    flash("Pick the folder js/models/edited (in the game's folder) once, so the editor can save there.", true);
    let dir = await window.showDirectoryPicker({ id: "edited", mode: "readwrite" });
    // (The game's own folder, or js, or js/models, will do too.)
    for (const step of ["js", "models", "edited"]) {
      if (dir.name === "edited") break;
      try { dir = await dir.getDirectoryHandle(step); } catch (e) { /* not there: try the next */ }
    }
    try { await dir.getFileHandle("list.js"); } catch (e) {
      throw new Error("that folder isn't js/models/edited (it has no list.js)");
    }
    folder = dir;
    try { await idb("readwrite", function (st) { return st.put(dir, "edited"); }); } catch (e) { /* remembered for this visit only */ }
    return folder;
  }
  async function writeFile(dir, name, text) {
    const fh = await dir.getFileHandle(name, { create: true }), w = await fh.createWritable();
    await w.write(text);
    await w.close();
  }
  function listText(names) {
    return "// The models saved by the model editor (model-editor.html), one file\n" +
      "// each in this folder; js/models/edited.js loads them. The editor keeps\n" +
      "// this list up to date when it saves.\n" +
      "Game.editedList = " + JSON.stringify(names) + ";\n";
  }
  function download(name, text, type) {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([text], { type: type || "text/javascript" }));
    a.download = name;
    a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 2000);
  }
  // Where saving goes: through the game's local helper (dev/serve.py)
  // when the page comes from it, else into the folder you pick once,
  // else a download.
  async function helperSave(path, text) {
    if (location.protocol !== "http:" && location.protocol !== "https:") return false;
    try {
      const r = await fetch("/save", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ path: path, content: text }) });
      if (r.ok) return true;
      if (r.status === 403) throw new Error((await r.json()).error + " (restart dev/serve.py to pick up the model editor)");
      return false;
    } catch (e) {
      if (/restart/.test(e.message)) throw e;
      return false; // no helper here
    }
  }
  async function helperList() {
    try {
      const r = await fetch("js/models/edited/list.js", { cache: "no-store" });
      const m = /Game\.editedList\s*=\s*(\[[^\]]*\])/.exec(await r.text());
      return m ? JSON.parse(m[1]) : [];
    } catch (e) { return Object.keys(Game.edited); }
  }
  function saved(data, where) {
    Game.edited[data.name] = data;
    Object.keys(S.model.textures).forEach(function (n) { S.model.textures[n].savedOnce = true; });
    fillOpenList();
    S.dirty = false; $("dirty").textContent = "";
    flash(where, true);
  }
  async function save(asName) {
    if (!S.model) return;
    if (asName) {
      const n = prompt("Save as a new model called (letters, digits, - and _):", S.model.name + "-2");
      if (!n) return;
      if (!/^[A-Za-z0-9_-]+$/.test(n)) { flash("Use only letters, digits, - and _", true); return; }
      S.model.name = n;
      $("modelName").textContent = n;
    }
    const data = toData(), text = fileText(data), file = data.name + ".js";
    try {
      if (await helperSave("js/models/edited/" + file, text)) {
        const names = await helperList();
        if (names.indexOf(data.name) < 0) { names.push(data.name); await helperSave("js/models/edited/list.js", listText(names)); }
        saved(data, "Saved js/models/edited/" + file + ". Reload the game or the lab to see it.");
        return;
      }
      const dir = await getFolder();
      if (dir) {
        await writeFile(dir, file, text);
        let names = [];
        try {
          const lt = await (await (await dir.getFileHandle("list.js")).getFile()).text();
          const m = /Game\.editedList\s*=\s*(\[[^\]]*\])/.exec(lt);
          if (m) names = JSON.parse(m[1]);
        } catch (e) { /* a fresh list */ }
        if (names.indexOf(data.name) < 0) { names.push(data.name); await writeFile(dir, "list.js", listText(names)); }
        saved(data, "Saved js/models/edited/" + file + ". Reload the game or the lab to see it.");
        return;
      }
    } catch (e) {
      if (e.name === "AbortError") return flash("Not saved");
      console.error(e);
      return flash("Not saved: " + e.message, true);
    }
    download(file, text);
    saved(data, "Downloaded " + file + ": put it in js/models/edited/ and add \"" + data.name + "\" to the list in js/models/edited/list.js.");
  }
  function fillOpenList() {
    const sel = $("open"), cur = sel.value;
    sel.innerHTML = "";
    const add = function (label, items) {
      if (!items.length) return;
      const g = document.createElement("optgroup");
      g.label = label;
      items.forEach(function (it) { const o = document.createElement("option"); o.value = it[0]; o.textContent = it[1]; g.appendChild(o); });
      sel.appendChild(g);
    };
    const head = document.createElement("option");
    head.value = ""; head.textContent = "Open…";
    sel.appendChild(head);
    add("Saved in the editor", Object.keys(Game.edited).map(function (n) { return ["edited:" + n, n]; }));
    add("Moving models (characters, animals, carts)", Object.keys(Game.rigs).filter(function (n) { return !Game.rigs[n].edited; })
      .map(function (n) { return ["rig:" + n, Game.rigs[n].label || n]; }));
    // Placed models by what they are: Buildings, Forest, Props...
    const kinds = {};
    Game.modelOrder.forEach(function (n) {
      const def = Game.models[n], k = def.category || "Other";
      if (!def.edited) (kinds[k] = kinds[k] || []).push(["model:" + n, (def.label || n) + "  (" + n + ")"]);
    });
    Object.keys(kinds).sort().forEach(function (k) { add(k, kinds[k]); });
    sel.value = cur && sel.querySelector('option[value="' + cur + '"]') ? cur : "";
  }

  // ---- Undo ------------------------------------------------------------------------
  function snapParts() {
    return S.model.parts.map(function (p) {
      return { verts: p.verts.map(function (v) { return v.slice(); }),
        faces: p.faces.map(function (f) { return { v: f.v.slice(), uv: f.uv.map(function (u) { return u.slice(); }), s: f.s.slice(), t: f.t, up: f.up }; }) };
    });
  }
  // Call before changing the shape (or a texture, by name).
  function remember(texName) {
    const tt = texName && S.model.textures[texName];
    const entry = texName ? { tex: texName, data: tt.data.slice(), w: tt.w, h: tt.h } : { parts: snapParts(), partList: S.model.parts.map(function (p) { return p; }) };
    undoStack.push(entry);
    if (undoStack.length > 80) undoStack.shift();
    redoStack.length = 0;
    markDirty();
  }
  function swap(entry) {
    if (entry.tex) {
      const t = S.model.textures[entry.tex];
      if (!t) return entry;
      const now = { tex: entry.tex, data: t.data, w: t.w, h: t.h };
      setPixels(t, entry.w, entry.h, entry.data.slice());
      return now;
    }
    const now = { parts: snapParts(), partList: S.model.parts.slice() };
    S.model.parts = entry.partList;
    S.model.parts.forEach(function (p, i) { p.verts = entry.parts[i].verts; p.faces = entry.parts[i].faces; });
    S.verts = []; S.faces.clear(); S.uvSel.clear();
    if (S.part >= S.model.parts.length) S.part = 0;
    rebuild();
    return now;
  }
  function undo() { if (!undoStack.length) return flash("Nothing to undo"); redoStack.push(swap(undoStack.pop())); markDirty(); refreshPanels(); drawTex(); }
  function redo() { if (!redoStack.length) return flash("Nothing to redo"); undoStack.push(swap(redoStack.pop())); markDirty(); refreshPanels(); drawTex(); }

  // ---- The view ------------------------------------------------------------------
  const canvas = $("view");
  const renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: false });
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x30312d);
  scene.add(new THREE.HemisphereLight(0xffffff, 0x8a8478, 2.1));
  const sun = new THREE.DirectionalLight(0xffffff, 1.1);
  sun.position.set(0.6, 1, 0.8);
  scene.add(sun);
  const persp = new THREE.PerspectiveCamera(35, 1, 0.01, 500);
  const ortho = new THREE.OrthographicCamera(-1, 1, 1, -1, -500, 500);
  const cam = { target: new V3(0, 1, 0), yaw: 0.5, pitch: 0.2, dist: 4 };
  let camera = persp;
  // The ground, a grid of 10 cm squares with a line at x = 0 and z = 0.
  const grid = new THREE.GridHelper(4, 40, 0x5a5850, 0x403f3a);
  scene.add(grid);
  const axisLine = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new V3(0, 0.001, -2), new V3(0, 0.001, 2)]), new THREE.LineBasicMaterial({ color: 0x7a4a40 }));
  scene.add(axisLine);
  const world = new THREE.Group(); // the model
  scene.add(world);
  const overlay = new THREE.Group(); // edges, selection, handles
  scene.add(overlay);

  function placeCamera() {
    const off = new V3(Math.sin(cam.yaw) * Math.cos(cam.pitch), Math.sin(cam.pitch), Math.cos(cam.yaw) * Math.cos(cam.pitch));
    const w = canvas.clientWidth || 1, h = canvas.clientHeight || 1;
    camera = S.ortho ? ortho : persp;
    persp.aspect = w / h;
    persp.position.copy(cam.target).addScaledVector(off, cam.dist);
    persp.lookAt(cam.target);
    persp.updateProjectionMatrix();
    const half = cam.dist * Math.tan(persp.fov * Math.PI / 360);
    ortho.left = -half * w / h; ortho.right = half * w / h; ortho.top = half; ortho.bottom = -half;
    ortho.position.copy(cam.target).addScaledVector(off, 50);
    ortho.lookAt(cam.target);
    ortho.updateProjectionMatrix();
    sun.position.copy(off).add(new V3(0.4, 0.8, 0));
  }
  function resize() {
    const w = canvas.parentElement.clientWidth, h = canvas.parentElement.clientHeight;
    renderer.setSize(w, h, false);
    canvas.style.width = w + "px"; canvas.style.height = h + "px";
    sizeTex();
    needDraw = true;
  }
  function frameAll() {
    const box = new THREE.Box3();
    S.model.parts.forEach(function (p) { p.verts.forEach(function (v) { box.expandByPoint(new V3(v[0], v[1], v[2])); }); });
    if (box.isEmpty()) box.set(new V3(-1, 0, -1), new V3(1, 2, 1));
    box.getCenter(cam.target);
    const r = box.getSize(new V3()).length() / 2;
    cam.dist = Math.max(0.5, r / Math.tan(persp.fov * Math.PI / 360) * 1.15);
    const g = Math.max(4, Math.ceil(r * 3));
    grid.scale.setScalar(g / 4);
    axisLine.scale.setScalar(g / 4);
    needDraw = true;
  }
  function setView(which) {
    const v = { front: [0, 0], back: [Math.PI, 0], left: [Math.PI / 2, 0], right: [-Math.PI / 2, 0], top: [0, Math.PI / 2 - 0.001] }[which];
    cam.yaw = v[0]; cam.pitch = v[1];
    needDraw = true;
  }

  // One mesh per part, its faces grouped by texture; tri[i] says which
  // face a drawn triangle is.
  const materials = {};
  function materialFor(name) {
    const t = S.model.textures[name];
    const key = name + (t ? t.tex.uuid : "");
    if (!materials[key]) {
      materials[key] = new THREE.MeshLambertMaterial({ map: t ? t.tex : null, vertexColors: true, flatShading: true, side: THREE.DoubleSide,
        alphaTest: t && t.options.cutout ? 0.5 : 0, transparent: false });
    }
    return materials[key];
  }
  // Triangles that make one face of four corners or more: the builder
  // (and this editor) write them one after another, each starting where
  // the first did and going on from the last one's far corner:
  // (a, b, c), (a, c, d), (a, d, e)... Those are picked together, and
  // the lines between them aren't drawn.
  function findPolys(part) {
    const poly = new Array(part.faces.length);
    let id = -1;
    part.faces.forEach(function (f, i) {
      const g = part.faces[i - 1];
      if (g && poly[i - 1] != null && g.t === f.t && g.v[0] === f.v[0] && g.v[2] === f.v[1] && g.v[1] !== f.v[2]) poly[i] = id;
      else poly[i] = ++id;
    });
    part.poly = poly;
  }
  function polyMembers(p, fi) {
    const part = S.model.parts[p], id = part.poly ? part.poly[fi] : null, out = [fi];
    if (id == null) return out;
    for (let i = fi - 1; i >= 0 && part.poly[i] === id; i--) out.push(i);
    for (let i = fi + 1; i < part.faces.length && part.poly[i] === id; i++) out.push(i);
    return out;
  }
  let meshes = [], geoGen = 0;
  function rebuild() {
    world.clear();
    meshes = [];
    geoGen++;
    S.model.parts.forEach(findPolys);
    S.model.parts.forEach(function (part, pi) {
      if (part.hidden || !part.faces.length) return;
      const order = part.faces.map(function (f, i) { return i; }).sort(function (a, b) { return part.faces[a].t < part.faces[b].t ? -1 : part.faces[a].t > part.faces[b].t ? 1 : a - b; });
      const n = order.length, pos = new Float32Array(n * 9), uv = new Float32Array(n * 6), col = new Float32Array(n * 9);
      const geo = new THREE.BufferGeometry(), mats = [];
      let start = 0, cur = null;
      order.forEach(function (fi, k) {
        const f = part.faces[fi];
        if (f.t !== cur) {
          if (cur !== null) geo.addGroup(start * 3, (k - start) * 3, mats.length - 1);
          cur = f.t; start = k; mats.push(materialFor(f.t));
        }
        for (let j = 0; j < 3; j++) {
          uv[k * 6 + j * 2] = f.uv[j][0]; uv[k * 6 + j * 2 + 1] = f.uv[j][1];
          col[k * 9 + j * 3] = col[k * 9 + j * 3 + 1] = col[k * 9 + j * 3 + 2] = Math.min(1.25, f.s[j]) * 0.8 + 0.2;
        }
      });
      if (cur !== null) geo.addGroup(start * 3, (n - start) * 3, mats.length - 1);
      geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
      geo.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
      geo.setAttribute("color", new THREE.BufferAttribute(col, 3));
      const mesh = new THREE.Mesh(geo, mats);
      mesh.userData = { part: pi, order: order };
      world.add(mesh);
      meshes.push(mesh);
    });
    updatePositions();
  }
  // After points moved: only the corners change.
  function updatePositions() {
    meshes.forEach(function (mesh) {
      const part = S.model.parts[mesh.userData.part], pos = mesh.geometry.attributes.position.array;
      mesh.userData.order.forEach(function (fi, k) {
        const f = part.faces[fi];
        for (let j = 0; j < 3; j++) { const v = part.verts[f.v[j]]; pos[k * 9 + j * 3] = v[0]; pos[k * 9 + j * 3 + 1] = v[1]; pos[k * 9 + j * 3 + 2] = v[2]; }
      });
      mesh.geometry.attributes.position.needsUpdate = true;
      mesh.geometry.computeVertexNormals();
      mesh.geometry.computeBoundingSphere();
      mesh.geometry.computeBoundingBox();
    });
    drawOverlay();
  }

  // Edges, selected faces and points.
  const edgeMat = new THREE.LineBasicMaterial({ color: 0x111111, transparent: true, opacity: 0.55, depthTest: true });
  const edgePaintMat = new THREE.LineBasicMaterial({ color: 0x111111, transparent: true, opacity: 0.14, depthTest: true });
  const edgeCurMat = new THREE.LineBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.8 });
  const selFaceMat = new THREE.MeshBasicMaterial({ color: 0xff9a2a, transparent: true, opacity: 0.45, side: THREE.DoubleSide, depthTest: true, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const selEdgeMat = new THREE.LineBasicMaterial({ color: 0xffc060, depthTest: false, transparent: true, opacity: 0.9 });
  const dotMat = new THREE.PointsMaterial({ color: 0x1a1a1a, size: 5, sizeAttenuation: false, depthTest: true });
  const selDotMat = new THREE.PointsMaterial({ color: 0xffb030, size: 8, sizeAttenuation: false, depthTest: false });
  const hoverMat = new THREE.LineBasicMaterial({ color: 0xffffff, depthTest: false, transparent: true, opacity: 0.6 });
  let hover = null; // { part, face } under the mouse
  // The edges of some faces of a part, once each, leaving out the
  // lines inside a face of four corners or more.
  function edgesOf(part, list) {
    const seen = new Map();
    list.forEach(function (i) {
      const f = part.faces[i];
      if (!f) return;
      for (let j = 0; j < 3; j++) {
        const a = f.v[j], b = f.v[(j + 1) % 3], k = a < b ? a + "," + b : b + "," + a;
        const id = part.poly ? part.poly[i] : i;
        const e = seen.get(k);
        if (!e) seen.set(k, { a: a, b: b, poly: id, inner: false });
        else if (e.poly === id) e.inner = true;
      }
    });
    const out = [];
    seen.forEach(function (e) { if (!e.inner) out.push([e.a, e.b]); });
    return out;
  }
  function vec(p, i) { const v = S.model.parts[p].verts[i]; return new V3(v[0], v[1], v[2]); }
  function drawOverlay() {
    overlay.clear();
    if (!S.model) return;
    const m = S.model;
    // Edges of every shown part (darker for the current one).
    if (S.edges || S.mode === "shape") {
      m.parts.forEach(function (part, pi) {
        if (part.hidden || !part.faces.length || (!S.edges && pi !== S.part)) return;
        const pts = [];
        edgesOf(part, part.faces.map(function (f, i) { return i; })).forEach(function (e) {
          const a = part.verts[e[0]], b = part.verts[e[1]];
          pts.push(a[0], a[1], a[2], b[0], b[1], b[2]);
        });
        const g = new THREE.BufferGeometry();
        g.setAttribute("position", new THREE.Float32BufferAttribute(pts, 3));
        overlay.add(new THREE.LineSegments(g, S.mode === "paint" ? edgePaintMat : pi === S.part ? edgeCurMat : edgeMat));
      });
    }
    // Selected faces.
    if (S.faces.size) {
      const tris = [], lines = [], byPart = {};
      S.faces.forEach(function (k) {
        const pf = unkey(k), part = m.parts[pf[0]], f = part.faces[pf[1]];
        if (!f || part.hidden) return;
        (byPart[pf[0]] = byPart[pf[0]] || []).push(pf[1]);
        for (let j = 0; j < 3; j++) { const v = part.verts[f.v[j]]; tris.push(v[0], v[1], v[2]); }
      });
      Object.keys(byPart).forEach(function (p) {
        const part = m.parts[p];
        edgesOf(part, byPart[p]).forEach(function (e) {
          const a = part.verts[e[0]], b = part.verts[e[1]];
          lines.push(a[0], a[1], a[2], b[0], b[1], b[2]);
        });
      });
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.Float32BufferAttribute(tris, 3));
      overlay.add(new THREE.Mesh(g, selFaceMat));
      const g2 = new THREE.BufferGeometry();
      g2.setAttribute("position", new THREE.Float32BufferAttribute(lines, 3));
      const ls = new THREE.LineSegments(g2, selEdgeMat);
      ls.renderOrder = 5;
      overlay.add(ls);
    }
    // Points: all of the current part's in point mode, and the selected ones.
    if (S.mode === "shape" && S.sel === "vertex") {
      const pts = [];
      m.parts.forEach(function (part, pi) {
        if (part.hidden || (pi !== S.part && !S.xray)) return;
        if (pi !== S.part) return;
        part.verts.forEach(function (v) { pts.push(v[0], v[1], v[2]); });
      });
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.Float32BufferAttribute(pts, 3));
      overlay.add(new THREE.Points(g, dotMat));
    }
    if (S.verts.length) {
      const pts = [];
      S.verts.forEach(function (pv) { const v = m.parts[pv[0]].verts[pv[1]]; if (v) pts.push(v[0], v[1], v[2]); });
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.Float32BufferAttribute(pts, 3));
      const p = new THREE.Points(g, selDotMat);
      p.renderOrder = 6;
      overlay.add(p);
    }
    if (hover && (S.mode !== "paint" || hover.fromPic)) {
      const part = m.parts[hover.part], f = part && part.faces[hover.face];
      if (f) {
        const pts = [];
        edgesOf(part, polyMembers(hover.part, hover.face)).forEach(function (e) {
          const a = part.verts[e[0]], b = part.verts[e[1]];
          pts.push(a[0], a[1], a[2], b[0], b[1], b[2]);
        });
        const g = new THREE.BufferGeometry();
        g.setAttribute("position", new THREE.Float32BufferAttribute(pts, 3));
        const l = new THREE.LineSegments(g, hoverMat);
        l.renderOrder = 4;
        overlay.add(l);
      }
    }
    drawGizmo();
    needDraw = true;
  }

  // ---- Picking ---------------------------------------------------------------------
  const ray = new THREE.Raycaster();
  function mouseNDC(e) {
    const r = canvas.getBoundingClientRect();
    return new THREE.Vector2((e.clientX - r.left) / r.width * 2 - 1, -(e.clientY - r.top) / r.height * 2 + 1);
  }
  function screenOf(p) {
    const v = p.clone().project(camera), r = canvas.getBoundingClientRect();
    return { x: (v.x + 1) / 2 * r.width, y: (1 - v.y) / 2 * r.height, z: v.z };
  }
  function mouseXY(e) { const r = canvas.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }
  // The face under the mouse: { part, face, point, uv-weights }.
  function pickFace(e) {
    ray.setFromCamera(mouseNDC(e), camera);
    const hits = ray.intersectObjects(meshes, false);
    if (!hits.length) return null;
    const h = hits[0], mesh = h.object, fi = mesh.userData.order[h.faceIndex];
    const part = S.model.parts[mesh.userData.part], f = part.faces[fi];
    const bary = new V3();
    THREE.Triangle.getBarycoord(h.point, vec(mesh.userData.part, f.v[0]), vec(mesh.userData.part, f.v[1]), vec(mesh.userData.part, f.v[2]), bary);
    return { part: mesh.userData.part, face: fi, point: h.point, bary: bary, dist: h.distance };
  }
  // Is a point hidden behind the model, from the camera?
  function hidden(p) {
    if (S.xray) return false;
    const from = camera.position.clone();
    let dir;
    if (camera.isOrthographicCamera) {
      dir = new V3(); camera.getWorldDirection(dir);
      from.copy(p).addScaledVector(dir, -100);
    } else dir = p.clone().sub(from).normalize();
    ray.set(from, dir);
    const hits = ray.intersectObjects(meshes, false);
    return hits.length > 0 && hits[0].distance < from.distanceTo(p) - 0.004;
  }
  // The point nearest the mouse (within 12 pixels), of the current part
  // first, then any shown part.
  function pickVert(e) {
    const m = mouseXY(e);
    let best = null, bd = 12;
    const order = [S.part].concat(S.model.parts.map(function (p, i) { return i; }).filter(function (i) { return i !== S.part; }));
    for (const pi of order) {
      const part = S.model.parts[pi];
      if (part.hidden) continue;
      for (let i = 0; i < part.verts.length; i++) {
        const p = vec(pi, i), s = screenOf(p);
        if (s.z > 1) continue;
        const d = Math.hypot(s.x - m.x, s.y - m.y);
        if (d < bd && !hidden(p)) { bd = d; best = [pi, i]; }
      }
      if (best) break;
    }
    return best;
  }

  // ---- Selection --------------------------------------------------------------------
  function selectedVerts() {
    // Every point the selection moves: the points, or the faces' corners.
    const out = new Map();
    const add = function (p, i) { out.set(p + ":" + i, [p, i]); };
    S.verts.forEach(function (pv) { add(pv[0], pv[1]); });
    S.faces.forEach(function (k) { const pf = unkey(k), f = S.model.parts[pf[0]].faces[pf[1]]; if (f) f.v.forEach(function (v) { add(pf[0], v); }); });
    return Array.from(out.values());
  }
  function centre() {
    const vs = selectedVerts();
    if (!vs.length) return null;
    const c = new V3();
    vs.forEach(function (pv) { c.add(vec(pv[0], pv[1])); });
    return c.divideScalar(vs.length);
  }
  function clearSel() { S.verts = []; S.faces.clear(); S.uvSel.clear(); }
  function selectPart(pi, add) {
    if (!add) clearSel();
    S.part = pi;
    S.model.parts[pi].faces.forEach(function (f, i) { S.faces.add(fkey(pi, i)); });
  }
  function toggleVert(pv, add) {
    const i = S.verts.findIndex(function (x) { return x[0] === pv[0] && x[1] === pv[1]; });
    if (!add) { S.verts = [pv]; S.faces.clear(); return; }
    if (i >= 0) S.verts.splice(i, 1); else S.verts.push(pv);
  }
  function toggleFace(p, fi, add) {
    const ks = polyMembers(p, fi).map(function (i) { return fkey(p, i); });
    if (!add) { S.faces.clear(); S.verts = []; ks.forEach(function (k) { S.faces.add(k); }); return; }
    const on = S.faces.has(fkey(p, fi));
    ks.forEach(function (k) { if (on) S.faces.delete(k); else S.faces.add(k); });
  }
  function selectAll() {
    clearSel();
    const part = S.model.parts[S.part];
    if (S.sel === "vertex") part.verts.forEach(function (v, i) { S.verts.push([S.part, i]); });
    else part.faces.forEach(function (f, i) { S.faces.add(fkey(S.part, i)); });
    afterSelect();
  }
  function grow() {
    if (S.sel === "vertex") {
      const have = new Set(S.verts.map(function (pv) { return pv.join(":"); })), add = [];
      S.verts.forEach(function (pv) {
        S.model.parts[pv[0]].faces.forEach(function (f) {
          if (f.v.indexOf(pv[1]) >= 0) f.v.forEach(function (v) { const k = pv[0] + ":" + v; if (!have.has(k)) { have.add(k); add.push([pv[0], v]); } });
        });
      });
      S.verts = S.verts.concat(add);
    } else {
      const pts = new Set();
      S.faces.forEach(function (k) { const pf = unkey(k); S.model.parts[pf[0]].faces[pf[1]].v.forEach(function (v) { pts.add(pf[0] + ":" + v); }); });
      S.model.parts.forEach(function (part, pi) {
        part.faces.forEach(function (f, i) { if (f.v.some(function (v) { return pts.has(pi + ":" + v); })) S.faces.add(fkey(pi, i)); });
      });
    }
    afterSelect();
  }
  // Box select: everything inside the rectangle (not hidden behind).
  function boxSelect(a, b, add) {
    if (!add) clearSel();
    const x0 = Math.min(a.x, b.x), x1 = Math.max(a.x, b.x), y0 = Math.min(a.y, b.y), y1 = Math.max(a.y, b.y);
    const inside = function (p) { const s = screenOf(p); return s.z < 1 && s.x >= x0 && s.x <= x1 && s.y >= y0 && s.y <= y1; };
    S.model.parts.forEach(function (part, pi) {
      if (part.hidden) return;
      if (S.sel === "vertex") {
        part.verts.forEach(function (v, i) {
          const p = vec(pi, i);
          if (inside(p) && !hidden(p) && !S.verts.some(function (x) { return x[0] === pi && x[1] === i; })) S.verts.push([pi, i]);
        });
      } else {
        part.faces.forEach(function (f, i) {
          const c = vec(pi, f.v[0]).add(vec(pi, f.v[1])).add(vec(pi, f.v[2])).divideScalar(3);
          if (!inside(c)) return;
          if (!S.xray) {
            // Facing the camera and not behind something.
            const n = vec(pi, f.v[1]).sub(vec(pi, f.v[0])).cross(vec(pi, f.v[2]).sub(vec(pi, f.v[0])));
            const toCam = camera.isOrthographicCamera ? camera.getWorldDirection(new V3()).negate() : camera.position.clone().sub(c);
            if (n.dot(toCam) <= 0 || hidden(c)) return;
          }
          if (S.sel === "part") { selectPart(pi, true); return; }
          polyMembers(pi, i).forEach(function (j) { S.faces.add(fkey(pi, j)); });
        });
      }
    });
    afterSelect();
  }
  function afterSelect() {
    // The part of the last thing picked becomes the current one.
    let p = null;
    if (S.verts.length) p = S.verts[S.verts.length - 1][0];
    else if (S.faces.size) p = unkey(Array.from(S.faces).pop())[0];
    if (p !== null && p !== S.part) { S.part = p; refreshParts(); }
    showPosition();
    drawOverlay();
    drawTex();
  }

  // ---- Handles: move, turn, size ---------------------------------------------------
  const AXES = { x: new V3(1, 0, 0), y: new V3(0, 1, 0), z: new V3(0, 0, 1) };
  const AXIS_COLOR = { x: 0xe0503c, y: 0x6cc040, z: 0x4a8af0, all: 0xffffff, view: 0xffffff };
  let hotAxis = null;
  function gizmoSize(c) {
    if (camera.isOrthographicCamera) return (ortho.top - ortho.bottom) * 0.13;
    return camera.position.distanceTo(c) * 0.13;
  }
  function gizmoOn() { return S.mode === "shape" && !drag && selectedVerts().length > 0 && !(S.tool !== "move" && selectedVerts().length < 2); }
  function drawGizmo() {
    if (!gizmoOn()) return;
    const c = centre(), L = gizmoSize(c), g = new THREE.Group();
    const mat = function (a) {
      return new THREE.MeshBasicMaterial({ color: a === hotAxis ? 0xffee66 : AXIS_COLOR[a], depthTest: false, transparent: true, opacity: 0.95 });
    };
    const lmat = function (a) { return new THREE.LineBasicMaterial({ color: a === hotAxis ? 0xffee66 : AXIS_COLOR[a], depthTest: false, transparent: true }); };
    Object.keys(AXES).forEach(function (a) {
      const ax = AXES[a];
      if (S.tool === "rotate") {
        const pts = [];
        const u = a === "y" ? AXES.x : AXES.y, v = ax.clone().cross(u);
        for (let i = 0; i <= 64; i++) { const t = i / 64 * TAU; pts.push(c.clone().addScaledVector(u, Math.cos(t) * L).addScaledVector(v, Math.sin(t) * L)); }
        g.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), lmat(a)));
      } else {
        g.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints([c, c.clone().addScaledVector(ax, L)]), lmat(a)));
        const tip = S.tool === "move" ? new THREE.Mesh(new THREE.ConeGeometry(L * 0.07, L * 0.22, 8), mat(a)) : new THREE.Mesh(new THREE.BoxGeometry(L * 0.11, L * 0.11, L * 0.11), mat(a));
        tip.position.copy(c).addScaledVector(ax, L);
        if (a === "x") tip.rotation.z = -Math.PI / 2;
        if (a === "z") tip.rotation.x = Math.PI / 2;
        g.add(tip);
      }
    });
    const mid = new THREE.Mesh(new THREE.BoxGeometry(L * 0.09, L * 0.09, L * 0.09), mat(S.tool === "scale" ? "all" : "view"));
    mid.position.copy(c);
    g.add(mid);
    g.traverse(function (o) { o.renderOrder = 10; });
    overlay.add(g);
  }
  function distToSeg(p, a, b) {
    const dx = b.x - a.x, dy = b.y - a.y, l = dx * dx + dy * dy || 1;
    const t = Game.clamp(((p.x - a.x) * dx + (p.y - a.y) * dy) / l, 0, 1);
    return Math.hypot(p.x - a.x - dx * t, p.y - a.y - dy * t);
  }
  function pickAxis(e) {
    if (!gizmoOn()) return null;
    const c = centre(), L = gizmoSize(c), m = mouseXY(e), sc = screenOf(c);
    if (Math.hypot(m.x - sc.x, m.y - sc.y) < 10) return S.tool === "scale" ? "all" : S.tool === "move" ? "view" : null;
    let best = null, bd = 9;
    Object.keys(AXES).forEach(function (a) {
      const ax = AXES[a];
      if (S.tool === "rotate") {
        const u = a === "y" ? AXES.x : AXES.y, v = ax.clone().cross(u);
        let prev = null;
        for (let i = 0; i <= 48; i++) {
          const t = i / 48 * TAU, s = screenOf(c.clone().addScaledVector(u, Math.cos(t) * L).addScaledVector(v, Math.sin(t) * L));
          if (prev) { const d = distToSeg(m, prev, s); if (d < bd) { bd = d; best = a; } }
          prev = s;
        }
      } else {
        const d = distToSeg(m, sc, screenOf(c.clone().addScaledVector(ax, L * 1.1)));
        if (d < bd) { bd = d; best = a; }
      }
    });
    return best;
  }

  // ---- Dragging points ----------------------------------------------------------------
  let drag = null; // what the left button is doing
  // The points a drag moves, with their mirror images that follow them.
  function startMove(kind, axis, e) {
    const vs = selectedVerts(), have = new Set(vs.map(function (pv) { return pv.join(":"); }));
    const pairs = [], centred = [];
    if (S.mirror) {
      vs.forEach(function (pv) {
        const m = mirrorVert(pv[0], pv[1]);
        if (!m) return;
        if (m[0] === pv[0] && m[1] === pv[1]) { if (Math.abs(vec(pv[0], pv[1]).x) < 1e-4) centred.push(pv); return; }
        if (!have.has(m.join(":"))) { pairs.push([pv, m]); have.add(m.join(":")); }
      });
    }
    drag = {
      kind: kind, axis: axis, m0: mouseXY(e), c: centre(), moved: false,
      verts: vs, orig: vs.map(function (pv) { return vec(pv[0], pv[1]); }), pairs: pairs, centred: centred,
      plane: new THREE.Plane().setFromNormalAndCoplanarPoint(camera.getWorldDirection(new V3()), centre()),
    };
    drag.p0 = planeHit(e, drag.plane);
    drawOverlay();
  }
  function planeHit(e, plane) {
    ray.setFromCamera(mouseNDC(e), camera);
    return ray.ray.intersectPlane(plane, new V3()) || drag && drag.c.clone();
  }
  function snap(v, step, on) { return on ? Math.round(v / step) * step : v; }
  function moveDrag(e) {
    const d = drag, m = mouseXY(e), c = d.c, sc = screenOf(c), snapOn = e.ctrlKey || e.metaKey;
    if (!d.moved) {
      if (Math.hypot(m.x - d.m0.x, m.y - d.m0.y) < 3) return;
      d.moved = true;
      if (!d.remembered) remember();
    }
    let fn;
    if (d.kind === "move" && (d.axis === "view")) {
      const p = planeHit(e, d.plane), delta = p.clone().sub(d.p0);
      if (snapOn) delta.set(snap(delta.x, 0.01, 1), snap(delta.y, 0.01, 1), snap(delta.z, 0.01, 1));
      fn = function (o) { return o.clone().add(delta); };
    } else if (d.kind === "move" || d.kind === "extrude") {
      const ax = d.kind === "extrude" ? d.normal : AXES[d.axis], L = gizmoSize(c);
      const s1 = screenOf(c.clone().addScaledVector(ax, L)), dx = s1.x - sc.x, dy = s1.y - sc.y, len = Math.hypot(dx, dy) || 1;
      let t = ((m.x - d.m0.x) * dx + (m.y - d.m0.y) * dy) / len / (len / L);
      t = snap(t, 0.01, snapOn);
      d.amount = t;
      fn = function (o) { return o.clone().addScaledVector(ax, t); };
    } else if (d.kind === "rotate") {
      const ax = AXES[d.axis];
      const a0 = Math.atan2(d.m0.y - sc.y, d.m0.x - sc.x), a1 = Math.atan2(m.y - sc.y, m.x - sc.x);
      const toCam = camera.isOrthographicCamera ? camera.getWorldDirection(new V3()).negate() : camera.position.clone().sub(c);
      let ang = (a1 - a0) * (ax.dot(toCam) > 0 ? -1 : 1);
      ang = snap(ang, Math.PI / 12, snapOn);
      d.amount = ang * 180 / Math.PI;
      const q = new THREE.Quaternion().setFromAxisAngle(ax, ang);
      fn = function (o) { return o.clone().sub(c).applyQuaternion(q).add(c); };
    } else if (d.kind === "scale") {
      let f;
      if (d.axis === "all") {
        f = Math.hypot(m.x - sc.x, m.y - sc.y) / Math.max(4, Math.hypot(d.m0.x - sc.x, d.m0.y - sc.y));
      } else {
        const ax = AXES[d.axis], s1 = screenOf(c.clone().add(ax)), dx = s1.x - sc.x, dy = s1.y - sc.y, len = Math.hypot(dx, dy) || 1;
        const a = ((m.x - sc.x) * dx + (m.y - sc.y) * dy) / len, b = ((d.m0.x - sc.x) * dx + (d.m0.y - sc.y) * dy) / len;
        f = Math.abs(b) < 4 ? 1 : a / b;
      }
      f = snap(f, 0.1, snapOn);
      d.amount = f;
      fn = function (o) {
        const r = o.clone().sub(c);
        if (d.axis === "all") return r.multiplyScalar(f).add(c);
        const ax = AXES[d.axis], along = r.dot(ax);
        return r.addScaledVector(ax, along * (f - 1)).add(c);
      };
    }
    applyMoved(d, fn);
    status();
  }
  function applyMoved(d, fn) {
    d.verts.forEach(function (pv, i) {
      const n = fn(d.orig[i]), v = S.model.parts[pv[0]].verts[pv[1]];
      v[0] = n.x; v[1] = n.y; v[2] = n.z;
    });
    d.centred.forEach(function (pv) { S.model.parts[pv[0]].verts[pv[1]][0] = 0; });
    d.pairs.forEach(function (pr) {
      const v = S.model.parts[pr[0][0]].verts[pr[0][1]], m = S.model.parts[pr[1][0]].verts[pr[1][1]];
      m[0] = -v[0]; m[1] = v[1]; m[2] = v[2];
    });
    updatePositions();
  }
  function endDrag() {
    drag = null;
    showPosition();
    drawOverlay();
    status();
  }
  // Move the selection by a set amount (the X/Y/Z boxes, the arrow keys).
  function nudge(delta) {
    if (!selectedVerts().length) return;
    remember();
    startMove("move", "view", { clientX: 0, clientY: 0 });
    drag.remembered = true;
    applyMoved(drag, function (o) { return o.clone().add(delta); });
    endDrag();
  }

  // ---- Camera and mouse ---------------------------------------------------------------
  let orbit = null, box = null, paintStroke = null;
  canvas.addEventListener("contextmenu", function (e) { e.preventDefault(); });
  canvas.addEventListener("pointerdown", function (e) {
    canvas.setPointerCapture(e.pointerId);
    if (drag && drag.kind === "extrude") { // the pulled-out faces stop here
      if (e.button === 2) applyMoved(drag, function (o) { return o.clone(); });
      endDrag();
      return;
    }
    const m = mouseXY(e);
    if (e.button === 2 || e.button === 1 || (e.button === 0 && e.altKey && S.mode !== "paint")) {
      orbit = { x: m.x, y: m.y, pan: e.button === 1 || e.shiftKey, yaw: cam.yaw, pitch: cam.pitch, target: cam.target.clone(), moved: false };
      return;
    }
    if (e.button !== 0 || !S.model) return;
    if (S.mode === "paint") { startPaint(e); return; }
    const a = pickAxis(e);
    if (a) { startMove(S.tool, a, e); return; }
    // Pressing on something already selected drags it about (in the
    // view's plane); elsewhere it picks, or draws a box to pick in.
    const f = pickFace(e);
    if (S.mode === "shape" && f && !e.shiftKey && !(e.ctrlKey || e.metaKey)) {
      const pv = S.sel === "vertex" ? pickVert(e) : null;
      const onSel = pv ? S.verts.some(function (x) { return x[0] === pv[0] && x[1] === pv[1]; }) : S.sel !== "vertex" && S.faces.has(fkey(f.part, f.face));
      if (onSel) { startMove("move", "view", e); drag.pending = true; return; }
    }
    box = { a: m, b: m, add: e.shiftKey || e.ctrlKey || e.metaKey, e: e };
  });
  canvas.addEventListener("pointermove", function (e) {
    const m = mouseXY(e);
    if (orbit) {
      const dx = m.x - orbit.x, dy = m.y - orbit.y;
      if (Math.abs(dx) + Math.abs(dy) > 2) orbit.moved = true;
      if (orbit.pan) {
        const span = camera.isOrthographicCamera ? ortho.top - ortho.bottom : 2 * cam.dist * Math.tan(persp.fov * Math.PI / 360);
        const k = span / canvas.clientHeight, right = new V3().setFromMatrixColumn(camera.matrixWorld, 0), up = new V3().setFromMatrixColumn(camera.matrixWorld, 1);
        cam.target.copy(orbit.target).addScaledVector(right, -dx * k).addScaledVector(up, dy * k);
      } else {
        cam.yaw = orbit.yaw - dx * 0.008;
        cam.pitch = Game.clamp(orbit.pitch + dy * 0.008, -1.55, 1.55);
      }
      needDraw = true;
      return;
    }
    if (drag) { moveDrag(e); return; }
    if (paintStroke) { paintMove(e); return; }
    if (box) {
      box.b = m;
      if (Math.hypot(box.b.x - box.a.x, box.b.y - box.a.y) > 4) {
        const el = $("boxSel");
        el.hidden = false;
        el.style.left = Math.min(box.a.x, m.x) + "px"; el.style.top = Math.min(box.a.y, m.y) + "px";
        el.style.width = Math.abs(m.x - box.a.x) + "px"; el.style.height = Math.abs(m.y - box.a.y) + "px";
      }
      return;
    }
    // Hover: light up what a click would pick.
    if (!S.model) return;
    const h = S.mode === "paint" ? null : pickAxis(e);
    if (h !== hotAxis) { hotAxis = h; drawOverlay(); }
    const f = !h && S.mode !== "paint" ? pickFace(e) : null;
    const nh = f ? { part: f.part, face: f.face } : null;
    if ((nh && (!hover || hover.part !== nh.part || hover.face !== nh.face)) || (!nh && hover)) { hover = nh; drawOverlay(); }
    if (S.mode === "paint") paintHover(e);
  });
  canvas.addEventListener("pointerup", function (e) {
    if (orbit) { orbit = null; return; }
    if (drag) {
      if (drag.kind === "extrude") return;
      const wasClick = drag.pending && !drag.moved;
      endDrag();
      if (!wasClick) return;
      box = { a: mouseXY(e), b: mouseXY(e), add: false, e: e };
    }
    if (paintStroke) { endPaint(); return; }
    if (box) {
      const b = box;
      box = null;
      $("boxSel").hidden = true;
      if (Math.hypot(b.b.x - b.a.x, b.b.y - b.a.y) > 4) { boxSelect(b.a, b.b, b.add); return; }
      clickPick(e, b.add);
    }
  });
  function clickPick(e, add) {
    if (S.sel === "vertex" && S.mode === "shape") {
      const pv = pickVert(e);
      if (pv) toggleVert(pv, add); else if (!add) clearSel();
    } else {
      const f = pickFace(e);
      if (!f) { if (!add) clearSel(); }
      else if (S.sel === "part" && S.mode === "shape") selectPart(f.part, add);
      else toggleFace(f.part, f.face, add);
    }
    afterSelect();
  }
  canvas.addEventListener("wheel", function (e) {
    e.preventDefault();
    // Towards what is under the mouse, so a detail stays where you look.
    const old = cam.dist;
    cam.dist = Game.clamp(cam.dist * Math.pow(1.0015, e.deltaY), 0.05, 200);
    const f = S.model && pickFace(e);
    if (f && cam.dist < old) cam.target.lerp(f.point, 1 - cam.dist / old);
    needDraw = true;
  }, { passive: false });
  // Double-click: look at that spot.
  canvas.addEventListener("dblclick", function (e) {
    const f = pickFace(e);
    if (f) { cam.target.copy(f.point); needDraw = true; }
  });

  // ---- Polygon operations ------------------------------------------------------------------
  // Faces selected, by part: { part: [face indices] }, with their mirror
  // images when mirroring (`withMirror`).
  function facesByPart(withMirror) {
    const out = {};
    const add = function (p, i) { (out[p] = out[p] || new Set()).add(i); };
    S.faces.forEach(function (k) { const pf = unkey(k); add(pf[0], pf[1]); });
    if (withMirror && S.mirror) {
      S.faces.forEach(function (k) { const pf = unkey(k), m = mirrorFace(pf[0], pf[1]); if (m) add(m[0], m[1]); });
    }
    return out;
  }
  // Drop points no face uses, and renumber; `keep` maps old -> new for the caller.
  function compact(pi) {
    const part = S.model.parts[pi], used = new Map(), verts = [];
    part.faces.forEach(function (f) { f.v.forEach(function (v) { if (!used.has(v)) { used.set(v, verts.length); verts.push(part.verts[v]); } }); });
    // (Points kept in order of first use would shuffle them; keep the old order instead.)
    const order = Array.from(used.keys()).sort(function (a, b) { return a - b; }), map = new Map();
    order.forEach(function (v, i) { map.set(v, i); });
    part.verts = order.map(function (v) { return part.verts[v]; });
    part.faces.forEach(function (f) { f.v = f.v.map(function (v) { return map.get(v); }); });
    return map;
  }
  function deleteSel() {
    if (!S.faces.size && !S.verts.length) return flash("Select something to delete first");
    remember();
    const kill = {};
    const add = function (p, i) { (kill[p] = kill[p] || new Set()).add(i); };
    const fb = facesByPart(true);
    Object.keys(fb).forEach(function (p) { fb[p].forEach(function (i) { add(p, i); }); });
    // Points: every face on them goes.
    const pts = S.verts.slice();
    if (S.mirror) S.verts.forEach(function (pv) { const m = mirrorVert(pv[0], pv[1]); if (m) pts.push(m); });
    pts.forEach(function (pv) { S.model.parts[pv[0]].faces.forEach(function (f, i) { if (f.v.indexOf(pv[1]) >= 0) add(pv[0], i); }); });
    let n = 0;
    Object.keys(kill).forEach(function (p) {
      const part = S.model.parts[p];
      n += kill[p].size;
      part.faces = part.faces.filter(function (f, i) { return !kill[p].has(i); });
      compact(Number(p));
    });
    clearSel();
    rebuild(); afterSelect();
    flash("Deleted " + n + " face" + (n === 1 ? "" : "s"));
  }
  // New faces get this texture and a placing that keeps its pixels square.
  function planarUV(pts, tex) {
    const t = S.model.textures[tex], mpp = (t && t.options.metres ? t.options.metres / t.w : 0.01);
    const n = pts[1].clone().sub(pts[0]).cross(pts[2].clone().sub(pts[0])).normalize();
    const u = Math.abs(n.y) > 0.9 ? new V3(1, 0, 0) : new V3(0, 1, 0).cross(n).normalize(), v = n.clone().cross(u);
    return pts.map(function (p) { return [p.dot(u) / (mpp * (t ? t.w : 64)), p.dot(v) / (mpp * (t ? t.h : 64))]; });
  }
  function curTex() {
    if (S.texName && S.model.textures[S.texName]) return S.texName;
    return Object.keys(S.model.textures)[0];
  }
  function fillFace() {
    if (S.verts.length < 3 || S.verts.length > 4) return flash("Select 3 or 4 points (Points mode, Shift+click them in order round the face), then Fill");
    const pi = S.verts[0][0];
    if (S.verts.some(function (pv) { return pv[0] !== pi; })) return flash("The points must all be on the same part");
    remember();
    let ids = S.verts.map(function (pv) { return pv[1]; });
    const pts = ids.map(function (i) { return vec(pi, i); });
    const c = pts.reduce(function (a, p) { return a.add(p); }, new V3()).divideScalar(pts.length);
    const n = pts[1].clone().sub(pts[0]).cross(pts[2].clone().sub(pts[0]));
    const toCam = camera.isOrthographicCamera ? camera.getWorldDirection(new V3()).negate() : camera.position.clone().sub(c);
    if (n.dot(toCam) < 0) { ids = ids.reverse(); pts.reverse(); }
    const made = [];
    const make = function (p, a) {
      const tex = curTex(), q = a.map(function (i) { return vec(p, i); });
      const f = { v: a, t: tex, uv: planarUV(q, tex), s: [1, 1, 1] };
      S.model.parts[p].faces.push(f);
      return S.model.parts[p].faces.length - 1;
    };
    const tris = ids.length === 3 ? [ids] : [[ids[0], ids[1], ids[2]], [ids[0], ids[2], ids[3]]];
    tris.forEach(function (a) { made.push(make(pi, a)); });
    if (S.mirror) {
      const m = ids.map(function (i) { return mirrorVert(pi, i); });
      if (m.every(function (x) { return x && x[0] === m[0][0]; }) && !m.every(function (x, k) { return x[1] === ids[k]; })) {
        const mi = m.map(function (x) { return x[1]; }).reverse();
        (mi.length === 3 ? [mi] : [[mi[0], mi[1], mi[2]], [mi[0], mi[2], mi[3]]]).forEach(function (a) { make(m[0][0], a); });
      }
    }
    clearSel();
    made.forEach(function (i) { S.faces.add(fkey(pi, i)); });
    rebuild(); afterSelect();
    flash("Face made. It faces you; Flip (I) turns it round.");
  }
  // Pull the selected faces out along their average facing, with new sides.
  function extrudeFaces(pi, set) {
    const part = S.model.parts[pi], idx = Array.from(set);
    const count = new Map();
    idx.forEach(function (i) {
      const f = part.faces[i];
      for (let j = 0; j < 3; j++) {
        const a = f.v[j], b = f.v[(j + 1) % 3], k = Math.min(a, b) + "," + Math.max(a, b);
        count.set(k, (count.get(k) || 0) + 1);
      }
    });
    const copy = new Map(), normal = new V3();
    const dup = function (v) {
      if (!copy.has(v)) { copy.set(v, part.verts.length); part.verts.push(part.verts[v].slice()); }
      return copy.get(v);
    };
    idx.forEach(function (i) {
      const f = part.faces[i], olds = f.v.slice();
      normal.add(vec(pi, olds[1]).sub(vec(pi, olds[0])).cross(vec(pi, olds[2]).sub(vec(pi, olds[0]))));
      for (let j = 0; j < 3; j++) {
        const a = olds[j], b = olds[(j + 1) % 3];
        if (count.get(Math.min(a, b) + "," + Math.max(a, b)) !== 1) continue;
        // A side: a, b on the old rim, a', b' on the new one.
        const A = dup(a), B = dup(b), ua = f.uv[j], ub = f.uv[(j + 1) % 3], sa = f.s[j], sb = f.s[(j + 1) % 3];
        part.faces.push({ v: [a, b, B], t: f.t, uv: [ua.slice(), ub.slice(), ub.slice()], s: [sa, sb, sb] });
        part.faces.push({ v: [a, B, A], t: f.t, uv: [ua.slice(), ub.slice(), ua.slice()], s: [sa, sb, sa] });
      }
      f.v = olds.map(dup);
    });
    return normal.lengthSq() > 0 ? normal.normalize() : new V3(0, 1, 0);
  }
  function extrude(e) {
    if (S.sel === "vertex" || !S.faces.size) return flash("Select faces (Faces mode) to extrude");
    remember();
    const own = facesByPart(false), all = facesByPart(true);
    let normal = null;
    Object.keys(all).forEach(function (p) {
      const mine = own[p] || new Set(), theirs = new Set(Array.from(all[p]).filter(function (i) { return !mine.has(i); }));
      if (mine.size) { const n = extrudeFaces(Number(p), mine); if (!normal) normal = n; }
      if (theirs.size) extrudeFaces(Number(p), theirs);
    });
    rebuild();
    // Now follow the mouse along the facing until a click.
    startMove("extrude", null, e || lastMouse);
    drag.kind = "extrude";
    drag.normal = normal;
    drag.remembered = true;
    drag.m0 = mouseXY(lastMouse);
    flash("Move the mouse to pull the faces out; click to finish (right-click: no pull)", true);
  }
  function duplicate() {
    if (!S.faces.size) return flash("Select faces to copy");
    remember();
    const fb = facesByPart(false), made = [];
    Object.keys(fb).forEach(function (p) {
      const part = S.model.parts[p], copy = new Map();
      fb[p].forEach(function (i) {
        const f = part.faces[i];
        const v = f.v.map(function (x) { if (!copy.has(x)) { copy.set(x, part.verts.length); part.verts.push(part.verts[x].slice()); } return copy.get(x); });
        part.faces.push({ v: v, t: f.t, uv: f.uv.map(function (u) { return u.slice(); }), s: f.s.slice(), up: f.up });
        made.push(fkey(p, part.faces.length - 1));
      });
    });
    clearSel();
    made.forEach(function (k) { S.faces.add(k); });
    rebuild(); afterSelect();
    flash("Copied: drag it or use the arrows to move the copy");
  }
  function flipFaces() {
    if (!S.faces.size) return flash("Select faces to flip");
    remember();
    const fb = facesByPart(true);
    Object.keys(fb).forEach(function (p) {
      fb[p].forEach(function (i) {
        const f = S.model.parts[p].faces[i];
        f.v = [f.v[0], f.v[2], f.v[1]]; f.uv = [f.uv[0], f.uv[2], f.uv[1]]; f.s = [f.s[0], f.s[2], f.s[1]];
      });
    });
    rebuild(); drawOverlay();
  }
  function lerpUV(a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; }
  function splitFaces() {
    if (!S.faces.size) return flash("Select faces to split");
    remember();
    const fb = facesByPart(true), made = [];
    Object.keys(fb).forEach(function (p) {
      const part = S.model.parts[p];
      fb[p].forEach(function (i) {
        const f = part.faces[i], c = vec(p, f.v[0]).add(vec(p, f.v[1])).add(vec(p, f.v[2])).divideScalar(3);
        const ci = part.verts.length;
        part.verts.push([c.x, c.y, c.z]);
        const cu = [(f.uv[0][0] + f.uv[1][0] + f.uv[2][0]) / 3, (f.uv[0][1] + f.uv[1][1] + f.uv[2][1]) / 3], cs = (f.s[0] + f.s[1] + f.s[2]) / 3;
        const orig = { v: f.v.slice(), uv: f.uv.map(function (u) { return u.slice(); }), s: f.s.slice() };
        for (let j = 0; j < 3; j++) {
          const k = (j + 1) % 3, nf = { v: [orig.v[j], orig.v[k], ci], t: f.t, uv: [orig.uv[j].slice(), orig.uv[k].slice(), cu.slice()], s: [orig.s[j], orig.s[k], cs] };
          if (j === 0) { part.faces[i] = nf; made.push(fkey(p, i)); } else { part.faces.push(nf); made.push(fkey(p, part.faces.length - 1)); }
        }
      });
    });
    clearSel();
    made.forEach(function (k) { S.faces.add(k); });
    rebuild(); afterSelect();
  }
  function splitEdge() {
    if (S.verts.length !== 2 || S.verts[0][0] !== S.verts[1][0]) return flash("Select the 2 points at the ends of an edge (Points mode), then Split edge");
    const pi = S.verts[0][0], a = S.verts[0][1], b = S.verts[1][1];
    const doSplit = function (p, a, b) {
      const part = S.model.parts[p], va = part.verts[a], vb = part.verts[b];
      const mi = part.verts.length;
      part.verts.push([(va[0] + vb[0]) / 2, (va[1] + vb[1]) / 2, (va[2] + vb[2]) / 2]);
      let n = 0;
      part.faces.slice().forEach(function (f, i) {
        const ja = f.v.indexOf(a), jb = f.v.indexOf(b);
        if (ja < 0 || jb < 0) return;
        n++;
        // Corners in order: x = a or b, y the next, z the third.
        const j0 = (jb === (ja + 1) % 3) ? ja : jb, j1 = (j0 + 1) % 3, j2 = (j0 + 2) % 3;
        const mu = lerpUV(f.uv[j0], f.uv[j1], 0.5), ms = (f.s[j0] + f.s[j1]) / 2;
        const o = { v: f.v.slice(), uv: f.uv.map(function (u) { return u.slice(); }), s: f.s.slice() };
        part.faces[i] = { v: [o.v[j0], mi, o.v[j2]], t: f.t, uv: [o.uv[j0], mu.slice(), o.uv[j2]], s: [o.s[j0], ms, o.s[j2]] };
        part.faces.push({ v: [mi, o.v[j1], o.v[j2]], t: f.t, uv: [mu.slice(), o.uv[j1], o.uv[j2].slice()], s: [ms, o.s[j1], o.s[j2]] });
      });
      return n ? mi : -1;
    };
    remember();
    const mi = doSplit(pi, a, b);
    if (mi < 0) { undoStack.pop(); return flash("Those 2 points aren't joined by an edge"); }
    if (S.mirror) {
      const ma = mirrorVert(pi, a), mb = mirrorVert(pi, b);
      if (ma && mb && ma[0] === mb[0] && !(ma[0] === pi && ((ma[1] === a && mb[1] === b) || (ma[1] === b && mb[1] === a)))) doSplit(ma[0], ma[1], mb[1]);
    }
    S.verts = [[pi, mi]]; S.faces.clear();
    rebuild(); afterSelect();
    flash("New point in the middle of the edge: drag it where you want it");
  }
  function mergeVerts() {
    if (S.verts.length < 2) return flash("Select 2 or more points (Points mode) to merge");
    const pi = S.verts[0][0];
    if (S.verts.some(function (pv) { return pv[0] !== pi; })) return flash("The points must all be on the same part");
    remember();
    // Point numbers change as points merge, so each group is found again
    // by where its points are.
    const findAt = function (p, at) {
      const vs = S.model.parts[p].verts;
      for (let i = 0; i < vs.length; i++) if (Math.abs(vs[i][0] - at.x) + Math.abs(vs[i][1] - at.y) + Math.abs(vs[i][2] - at.z) < 1e-7) return i;
      return -1;
    };
    const doMerge = function (p, at) {
      const ids = at.map(function (q) { return findAt(p, q); }).filter(function (i) { return i >= 0; });
      if (ids.length < 2) return;
      const part = S.model.parts[p], c = new V3();
      ids.forEach(function (i) { c.add(vec(p, i)); });
      c.divideScalar(ids.length);
      const keep = ids[0], set = new Set(ids);
      part.verts[keep] = [c.x, c.y, c.z];
      part.faces.forEach(function (f) { f.v = f.v.map(function (v) { return set.has(v) ? keep : v; }); });
      part.faces = part.faces.filter(function (f) { return f.v[0] !== f.v[1] && f.v[1] !== f.v[2] && f.v[0] !== f.v[2]; });
      compact(p);
      return c;
    };
    const at = S.verts.map(function (pv) { return vec(pv[0], pv[1]); });
    let mirrored = null;
    if (S.mirror) {
      const m = S.verts.map(function (pv) { return mirrorVert(pv[0], pv[1]); });
      const same = m.every(function (x) { return x && x[0] === pi && S.verts.some(function (pv) { return pv[1] === x[1]; }); });
      if (m.every(function (x) { return x && x[0] === m[0][0]; }) && !same) mirrored = { p: m[0][0], at: m.map(function (x) { return vec(x[0], x[1]); }) };
    }
    const c = doMerge(pi, at);
    if (mirrored) doMerge(mirrored.p, mirrored.at);
    const k = c ? findAt(pi, c) : -1;
    S.verts = k >= 0 ? [[pi, k]] : []; S.faces.clear();
    rebuild(); afterSelect();
  }

  // ---- Painting -------------------------------------------------------------------------
  const fr = function (x) { return x - Math.floor(x); };
  function texelOf(t, u, v) { return [Math.min(t.w - 1, Math.floor(fr(u) * t.w)), Math.min(t.h - 1, Math.floor(fr(1 - v) * t.h))]; }
  function hitUV(part, fi, bary) {
    const f = S.model.parts[part].faces[fi];
    return [f.uv[0][0] * bary.x + f.uv[1][0] * bary.y + f.uv[2][0] * bary.z, f.uv[0][1] * bary.x + f.uv[1][1] * bary.y + f.uv[2][1] * bary.z];
  }
  // The same spot on the other side (mirror on): the mirror face, with
  // its corners matched to this face's.
  function mirrorUV(part, fi, bary) {
    const mf = mirrorFace(part, fi);
    if (!mf || (mf[0] === part && mf[1] === fi)) return null;
    const f = S.model.parts[part].faces[fi], g = S.model.parts[mf[0]].faces[mf[1]], b = [bary.x, bary.y, bary.z];
    let u = 0, v = 0;
    for (let k = 0; k < 3; k++) {
      const m = mirrorVert(part, f.v[k]), j = m ? g.v.indexOf(m[1]) : -1;
      if (j < 0) return null;
      u += g.uv[j][0] * b[k]; v += g.uv[j][1] * b[k];
    }
    return { t: g.t, uv: [u, v] };
  }
  let warnedShared = {};
  function touch(name) {
    const t = S.model.textures[name];
    if (!paintStroke.touched.has(name)) {
      paintStroke.touched.add(name);
      remember(name);
      if (t.shared && !warnedShared[name]) {
        warnedShared[name] = true;
        flash("“" + name + "” is on other models too (" + t.others.slice(0, 3).join(", ") + (t.others.length > 3 ? "…" : "") + "): they change as well. Undo and click “Own copy” to paint it for this model only.", true);
      }
    }
    t.changed = true;
    return t;
  }
  const mod = function (a, n) { return ((a % n) + n) % n; };
  function getPx(t, x, y) { const i = (y * t.w + x) * 4; return [t.data[i], t.data[i + 1], t.data[i + 2], t.data[i + 3]]; }
  function setPx(t, x, y, c) { const i = (y * t.w + x) * 4; t.data[i] = c[0]; t.data[i + 1] = c[1]; t.data[i + 2] = c[2]; t.data[i + 3] = c[3] == null ? 255 : c[3]; }
  const clamp255 = function (v) { return Math.max(0, Math.min(255, Math.round(v))); };

  // The pixels one dab covers: a square, or round from size 3.
  function brushPixels(x, y, size) {
    const r = size || S.brush, out = [], x0 = x - Math.floor((r - 1) / 2), y0 = y - Math.floor((r - 1) / 2), c = (r - 1) / 2;
    for (let j = 0; j < r; j++) for (let i = 0; i < r; i++) {
      if (S.round && r >= 3 && (i - c) * (i - c) + (j - c) * (j - c) > r * r / 4 + 0.3) continue;
      out.push([x0 + i, y0 + j]);
    }
    return out;
  }
  function dab(name, x, y, size) {
    const t = touch(name);
    brushPixels(x, y, size).forEach(function (q) {
      // Wraps round, like the texture does on the model.
      const px = mod(q[0], t.w), py = mod(q[1], t.h), key = name + ":" + px + ":" + py;
      if (S.ptool === "shade" || S.ptool === "rough") {
        if (paintStroke.done.has(key)) return; // once a stroke
        paintStroke.done.add(key);
      }
      if (S.ptool === "shade") {
        const c = getPx(t, px, py), k = paintStroke.lighten ? 1.15 : 0.85, a = paintStroke.lighten ? 4 : 0;
        setPx(t, px, py, [clamp255(c[0] * k + a), clamp255(c[1] * k + a), clamp255(c[2] * k + a), c[3]]);
      } else if (S.ptool === "rough") {
        const k = 1 + (Math.random() * 2 - 1) * 0.14;
        setPx(t, px, py, [clamp255(S.color[0] * k), clamp255(S.color[1] * k), clamp255(S.color[2] * k), 255]);
      } else setPx(t, px, py, S.color);
    });
    paintStroke.dirty.add(name);
  }
  function linePoints(a, b) {
    const n = Math.max(Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1]), 1), out = [];
    for (let i = 0; i <= n; i++) out.push([Math.round(a[0] + (b[0] - a[0]) * i / n), Math.round(a[1] + (b[1] - a[1]) * i / n)]);
    return out;
  }
  function line(name, a, b) { linePoints(a, b).forEach(function (p) { dab(name, p[0], p[1]); }); }
  function rectPoints(a, b, filled) {
    const x0 = Math.min(a[0], b[0]), x1 = Math.max(a[0], b[0]), y0 = Math.min(a[1], b[1]), y1 = Math.max(a[1], b[1]), out = [];
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (filled || x === x0 || x === x1 || y === y0 || y === y1) out.push([x, y]);
    return out;
  }
  function rect(name, a, b, filled) {
    if (filled) rectPoints(a, b, true).forEach(function (p) { dab(name, p[0], p[1], 1); });
    else { line(name, a, [b[0], a[1]]); line(name, [b[0], a[1]], b); line(name, b, [a[0], b[1]]); line(name, [a[0], b[1]], a); }
  }
  function fill(name, x, y) {
    const t = touch(name), from = getPx(t, x, y), to = S.color;
    if (from[0] === to[0] && from[1] === to[1] && from[2] === to[2]) return;
    const same = function (px, py) { const c = getPx(t, px, py); return c[0] === from[0] && c[1] === from[1] && c[2] === from[2]; };
    const stack = [[x, y]], seen = new Uint8Array(t.w * t.h);
    while (stack.length) {
      const p = stack.pop(), px = p[0], py = p[1];
      if (px < 0 || py < 0 || px >= t.w || py >= t.h || seen[py * t.w + px] || !same(px, py)) continue;
      seen[py * t.w + px] = 1;
      setPx(t, px, py, to);
      stack.push([px + 1, py], [px - 1, py], [px, py + 1], [px, py - 1]);
    }
    paintStroke.dirty.add(name);
  }
  // Every pixel of the clicked colour, anywhere in the picture.
  function replace(name, x, y) {
    const t = touch(name), from = getPx(t, x, y);
    let n = 0;
    for (let py = 0; py < t.h; py++) for (let px = 0; px < t.w; px++) {
      const c = getPx(t, px, py);
      if (c[0] === from[0] && c[1] === from[1] && c[2] === from[2]) { setPx(t, px, py, S.color); n++; }
    }
    paintStroke.dirty.add(name);
    flash(n + " pixels changed");
  }
  function pickColor(name, x, y) {
    const c = getPx(S.model.textures[name], x, y);
    setColor(c);
    flash("Colour picked");
  }

  // Which face of the model a pixel of a picture lies on (and where on
  // it), allowing for faces that run over the picture's edges.
  function facesWith(name) {
    const out = [];
    S.model.parts.forEach(function (p, pi) { if (!p.hidden) p.faces.forEach(function (f, i) { if (f.t === name) out.push([pi, i]); }); });
    return out;
  }
  let faceCache = null;
  function faceAtTexel(name, xy) {
    const t = S.model.textures[name];
    if (!t) return null;
    if (!faceCache || faceCache.name !== name || faceCache.model !== S.model || faceCache.gen !== geoGen) faceCache = { name: name, model: S.model, gen: geoGen, list: facesWith(name) };
    const u = (xy[0] + 0.5) / t.w, v = 1 - (xy[1] + 0.5) / t.h;
    for (const pf of faceCache.list) {
      const f = S.model.parts[pf[0]].faces[pf[1]], a = f.uv[0], b = f.uv[1], c = f.uv[2];
      const minU = Math.min(a[0], b[0], c[0]), maxU = Math.max(a[0], b[0], c[0]), minV = Math.min(a[1], b[1], c[1]), maxV = Math.max(a[1], b[1], c[1]);
      const d = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1]);
      if (Math.abs(d) < 1e-12) continue;
      for (let ku = Math.ceil(minU - u); ku <= Math.floor(maxU - u); ku++) {
        for (let kv = Math.ceil(minV - v); kv <= Math.floor(maxV - v); kv++) {
          const x = u + ku, y = v + kv;
          const l1 = ((b[1] - c[1]) * (x - c[0]) + (c[0] - b[0]) * (y - c[1])) / d, l2 = ((c[1] - a[1]) * (x - c[0]) + (a[0] - c[0]) * (y - c[1])) / d, l3 = 1 - l1 - l2;
          if (l1 >= -1e-6 && l2 >= -1e-6 && l3 >= -1e-6) return { part: pf[0], face: pf[1], bary: new V3(l1, l2, l3) };
        }
      }
    }
    return null;
  }
  // The same spot on the other side (Mirror on), from a picture pixel.
  function mirrorTexel(name, xy) {
    const h = faceAtTexel(name, xy);
    if (!h) return null;
    const m = mirrorUV(h.part, h.face, h.bary);
    if (!m || !S.model.textures[m.t]) return null;
    const mxy = texelOf(S.model.textures[m.t], m.uv[0], m.uv[1]);
    if (m.t === name && mxy[0] === xy[0] && mxy[1] === xy[1]) return null;
    return { name: m.t, xy: mxy };
  }

  // One spot of paint: on the texture `name` at pixel [x, y].
  function paintAt(name, xy, mirrorTo, shift) {
    if (S.ptool === "pick") { pickColor(name, xy[0], xy[1]); return; }
    if (S.ptool === "fill" || S.ptool === "replace") {
      const fn = S.ptool === "fill" ? fill : replace;
      fn(name, xy[0], xy[1]);
      if (mirrorTo && S.ptool === "fill") fill(mirrorTo.name, mirrorTo.xy[0], mirrorTo.xy[1]);
      return;
    }
    // Joined up while dragging, unless the spot jumped (over a seam to
    // another part of the picture); Shift+click joins it to the last one.
    const last = paintStroke.last[name], near = function (a, b) { return Math.max(Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1])) <= (paintStroke.panel ? 64 : 6); };
    if (last && (shift || (paintStroke.moved && near(last, xy)))) line(name, last, xy); else dab(name, xy[0], xy[1]);
    paintStroke.last[name] = xy;
    if (mirrorTo) {
      const ml = paintStroke.last["m:" + mirrorTo.name];
      if (ml && (shift || paintStroke.moved) && near(ml, mirrorTo.xy)) line(mirrorTo.name, ml, mirrorTo.xy); else dab(mirrorTo.name, mirrorTo.xy[0], mirrorTo.xy[1]);
      paintStroke.last["m:" + mirrorTo.name] = mirrorTo.xy;
    }
  }
  function newStroke(e) {
    paintStroke = { touched: new Set(), done: new Set(), dirty: new Set(), last: lastDab, moved: false, lighten: e.shiftKey && S.ptool === "shade", filled: e.shiftKey, m: mouseXY(e) };
    if (!(e.shiftKey && S.ptool === "brush")) lastDab = paintStroke.last = {};
    if (["brush", "line", "rect", "fill", "replace", "rough"].indexOf(S.ptool) >= 0) useColor();
  }
  let lastDab = {};
  // The picture pixel under the mouse on the model: { name, xy, hit }.
  function modelTexel(e) {
    const h = pickFace(e);
    if (!h) return null;
    const f = S.model.parts[h.part].faces[h.face], t = S.model.textures[f.t];
    if (!t) return null;
    const uv = hitUV(h.part, h.face, h.bary);
    return { name: f.t, xy: texelOf(t, uv[0], uv[1]), hit: h };
  }
  function mirrorOfHit(h, name, xy) {
    const m = mirrorUV(h.part, h.face, h.bary);
    if (!m || !S.model.textures[m.t]) return null;
    const mxy = texelOf(S.model.textures[m.t], m.uv[0], m.uv[1]);
    return m.t !== name || mxy[0] !== xy[0] || mxy[1] !== xy[1] ? { name: m.t, xy: mxy } : null;
  }
  function paintOnModel(e) {
    const at = modelTexel(e);
    if (!at) { paintStroke.last = {}; return; }
    const mt = S.mirror && S.ptool !== "pick" ? mirrorOfHit(at.hit, at.name, at.xy) : null;
    if (S.texName !== at.name) { S.texName = at.name; refreshTexList(); }
    paintAt(at.name, at.xy, mt, e.shiftKey);
  }
  // Lines and rectangles: drawn when the button comes up; until then
  // the picture shows where they will go.
  function startShape(name, xy) { paintStroke.shape = { name: name, a: xy, b: xy }; drawTex(); }
  function moveShape(name, xy) { if (name === paintStroke.shape.name) { paintStroke.shape.b = xy; drawTex(); } }
  function commitShape() {
    const sh = paintStroke.shape, filled = paintStroke.filled;
    const draw = function (name, a, b) { if (S.ptool === "line") line(name, a, b); else rect(name, a, b, filled); };
    draw(sh.name, sh.a, sh.b);
    if (S.mirror) {
      const ma = mirrorTexel(sh.name, sh.a), mb = mirrorTexel(sh.name, sh.b);
      if (ma && mb && ma.name === mb.name) draw(ma.name, ma.xy, mb.xy);
    }
    paintStroke.shape = null;
  }
  const shapeTool = function () { return S.ptool === "line" || S.ptool === "rect"; };
  function startPaint(e) {
    const at = modelTexel(e);
    if (e.altKey) { if (at) pickColor(at.name, at.xy[0], at.xy[1]); return; }
    newStroke(e);
    if (shapeTool()) { if (at) { S.texName = at.name; refreshTexList(); startShape(at.name, at.xy); } return; }
    paintOnModel(e);
    flushPaint();
    if (S.ptool === "fill" || S.ptool === "pick" || S.ptool === "replace") endPaint();
  }
  function paintMove(e) {
    if (paintStroke.shape) { const at = modelTexel(e); if (at) moveShape(at.name, at.xy); paintHover(e); return; }
    // Fill in between mouse moves, a few pixels at a time.
    const m = mouseXY(e), a = paintStroke.m, n = Math.ceil(Math.hypot(m.x - a.x, m.y - a.y) / 3);
    const r = canvas.getBoundingClientRect();
    for (let i = 1; i <= n; i++) {
      paintStroke.moved = true;
      paintOnModel({ clientX: r.left + a.x + (m.x - a.x) * i / n, clientY: r.top + a.y + (m.y - a.y) * i / n, shiftKey: false });
    }
    paintStroke.m = m;
    paintHover(e);
    flushPaint();
  }
  function flushPaint() {
    paintStroke.dirty.forEach(function (n) { pushPixels(S.model.textures[n]); });
    paintStroke.dirty.clear();
    drawTex();
    needDraw = true;
  }
  function endPaint() {
    if (!paintStroke) return;
    if (paintStroke.shape) { commitShape(); flushPaint(); }
    lastDab = paintStroke.last;
    paintStroke = null;
    refreshTexList();
    drawTex();
  }
  // Where the brush is, shown on the picture as you move over the model.
  function paintHover(e) {
    const at = modelTexel(e);
    const c = at && at.name === S.texName ? at : null;
    if (JSON.stringify(c && c.xy) !== JSON.stringify(tv.cursor && tv.cursor.xy)) { tv.cursor = c; drawTex(); }
  }

  // ---- Colours ----------------------------------------------------------------------------------
  function setColor(c) {
    S.color = [c[0] | 0, c[1] | 0, c[2] | 0, c[3] == null ? 255 : c[3]];
    $("curColor").style.background = "rgb(" + S.color.slice(0, 3).join(",") + ")";
    $("colorIn").value = "#" + S.color.slice(0, 3).map(function (v) { return v.toString(16).padStart(2, "0"); }).join("");
  }
  const recent = [];
  function useColor() {
    const k = S.color.slice(0, 3).join(","), i = recent.indexOf(k);
    if (i === 0) return;
    if (i > 0) recent.splice(i, 1);
    recent.unshift(k);
    if (recent.length > 20) recent.pop();
    const box = $("recent");
    box.innerHTML = "";
    recent.forEach(function (k) {
      const d = document.createElement("div");
      d.style.background = "rgb(" + k + ")";
      d.addEventListener("click", function () { setColor(k.split(",").map(Number)); });
      box.appendChild(d);
    });
  }
  // A step darker or lighter: the next colour of its ramp, if it is one
  // of the game's; else a little darker or lighter.
  function stepColor(dir) {
    const c = S.color;
    for (const name of Object.keys(Game.RAMPS)) {
      const r = Game.RAMPS[name];
      for (let i = 0; i < r.length; i++) {
        if (r[i][0] === c[0] && r[i][1] === c[1] && r[i][2] === c[2]) { const j = Game.clamp(i + dir, 0, r.length - 1); setColor(r[j]); return; }
      }
    }
    const k = dir > 0 ? 1.12 : 0.88;
    setColor([clamp255(c[0] * k + dir * 3), clamp255(c[1] * k + dir * 3), clamp255(c[2] * k + dir * 3)]);
  }

  // ---- The picture panel -----------------------------------------------------------------
  // The picture can be seen turned by quarters and mirrored (only here:
  // the texture itself doesn't change), each texture its own way.
  const tcan = $("tex"), tctx = tcan.getContext("2d");
  const tv = { zoom: 4, ox: 0, oy: 0, fitted: null, cursor: null };
  let orients = {};
  try { orients = JSON.parse(localStorage.getItem("modelEditor.orient") || "{}"); } catch (e) { orients = {}; }
  // Turned so that up on the model is up in the picture, when the
  // texture hasn't been turned by hand.
  function autoOrient(name) {
    const t = S.model.textures[name];
    let gx = 0, gy = 0;
    facesWith(name).forEach(function (pf) {
      const part = S.model.parts[pf[0]], f = part.faces[pf[1]];
      const p = f.v.map(function (v) { return part.verts[v]; }), q = f.uv.map(function (uv) { return [uv[0] * t.w, (1 - uv[1]) * t.h]; });
      const a1 = q[1][0] - q[0][0], b1 = q[1][1] - q[0][1], a2 = q[2][0] - q[0][0], b2 = q[2][1] - q[0][1];
      const det = a1 * b2 - a2 * b1;
      if (Math.abs(det) < 1e-9) return;
      const y1 = p[1][1] - p[0][1], y2 = p[2][1] - p[0][1];
      // Height grows along (sx, sy) in the picture; weighted by its area.
      const sx = (y1 * b2 - y2 * b1) / det, sy = (a1 * y2 - a2 * y1) / det, w = Math.abs(det);
      gx += sx * w; gy += sy * w;
    });
    // Up on the screen is -y: pick the quarter turn that points it there.
    const turned = [[gx, gy], [-gy, gx], [-gx, -gy], [gy, -gx]];
    let best = 0;
    turned.forEach(function (g, r) { if (-g[1] > -turned[best][1]) best = r; });
    return { rot: Math.hypot(gx, gy) > 0 ? best : 0, flip: false };
  }
  function orientOf(name) {
    if (!orients[name]) orients[name] = autoOrient(name);
    return orients[name];
  }
  function setOrient(fn) {
    const t = curT();
    if (!t) return;
    const o = orientOf(S.texName);
    fn(o);
    o.hand = true;
    try { localStorage.setItem("modelEditor.orient", JSON.stringify(orients)); } catch (e) { /* private window */ }
    tv.fitted = null;
    drawTex();
  }
  // Picture pixels (x right, y down) -> panel, and back.
  function texMatrix(t) {
    const o = orientOf(S.texName), w = t.w, h = t.h;
    const turn = [new DOMMatrix([1, 0, 0, 1, 0, 0]), new DOMMatrix([0, 1, -1, 0, h, 0]), new DOMMatrix([-1, 0, 0, -1, w, h]), new DOMMatrix([0, -1, 1, 0, 0, w])][o.rot & 3];
    const W = o.rot & 1 ? h : w;
    const flip = o.flip ? new DOMMatrix([-1, 0, 0, 1, W, 0]) : new DOMMatrix();
    return new DOMMatrix().translate(tv.ox, tv.oy).scale(tv.zoom).multiply(flip).multiply(turn);
  }
  function shownSize(t) { const o = orientOf(S.texName); return o.rot & 1 ? [t.h, t.w] : [t.w, t.h]; }
  function toPanel(t, x, y) { const p = texMatrix(t).transformPoint(new DOMPoint(x, y)); return { x: p.x, y: p.y }; }
  function fromPanel(t, p) { const q = texMatrix(t).inverse().transformPoint(new DOMPoint(p.x, p.y)); return [q.x, q.y]; }
  function uvToPanel(t, uv) { return toPanel(t, uv[0] * t.w, (1 - uv[1]) * t.h); }
  function panelPixel(t, p) { const q = fromPanel(t, p); return [mod(Math.floor(q[0]), t.w), mod(Math.floor(q[1]), t.h)]; }

  function sizeTex() {
    const w = tcan.parentElement.clientWidth, h = tcan.parentElement.clientHeight, d = window.devicePixelRatio || 1;
    if (!(tv.lastW >= 20) && w >= 20) tv.fitted = null; // shown again: fit the picture
    tv.lastW = w;
    tcan.width = Math.round(w * d); tcan.height = Math.round(h * d);
    drawTex();
  }
  function curT() { return S.model && S.texName ? S.model.textures[S.texName] : null; }
  function fitTex() {
    const t = curT();
    if (!t) return;
    const W = tcan.clientWidth, H = tcan.clientHeight;
    if (W < 20 || H < 20) return; // (folded away: fit it when it shows)
    const sz = shownSize(t);
    tv.zoom = Math.max(0.25, Math.min(W / sz[0], H / sz[1]) * 0.94);
    // Whole pixels look even: zoom by whole steps once they're big.
    if (tv.zoom >= 2 && Math.floor(tv.zoom) / tv.zoom > 0.85) tv.zoom = Math.floor(tv.zoom);
    tv.ox = Math.round((W - sz[0] * tv.zoom) / 2); tv.oy = Math.round((H - sz[1] * tv.zoom) / 2);
    tv.fitted = S.texName;
  }
  // The selected faces on this texture: [part, face].
  function facesOnTex(name) {
    const out = [];
    S.faces.forEach(function (k) { const pf = unkey(k), f = S.model.parts[pf[0]].faces[pf[1]]; if (f && f.t === name) out.push(pf); });
    return out;
  }
  let showWires = false;
  function drawTex() {
    const W = tcan.clientWidth, H = tcan.clientHeight, d = window.devicePixelRatio || 1;
    tctx.setTransform(d, 0, 0, d, 0, 0);
    tctx.fillStyle = "#0d0d0c";
    tctx.fillRect(0, 0, W, H);
    const t = curT();
    $("texTitle").textContent = t ? S.texName + "  " + t.w + "×" + t.h : "No texture";
    if (!t) { $("texZoom").textContent = ""; return; }
    if (tv.fitted !== S.texName) fitTex();
    $("texZoom").textContent = Math.round(tv.zoom * 100) + "%";
    const M = texMatrix(t), Md = new DOMMatrix().scale(d).multiply(M);
    tctx.imageSmoothingEnabled = false;
    // The picture repeats round it (faces can run over its edges), dimmer.
    tctx.setTransform(Md);
    const inv = M.inverse(), corners = [[0, 0], [W, 0], [0, H], [W, H]].map(function (c) { return inv.transformPoint(new DOMPoint(c[0], c[1])); });
    const x0 = Math.min.apply(null, corners.map(function (c) { return c.x; })), x1 = Math.max.apply(null, corners.map(function (c) { return c.x; }));
    const y0 = Math.min.apply(null, corners.map(function (c) { return c.y; })), y1 = Math.max.apply(null, corners.map(function (c) { return c.y; }));
    tctx.fillStyle = tctx.createPattern(t.canvas, "repeat");
    tctx.globalAlpha = 0.3;
    tctx.fillRect(x0, y0, x1 - x0, y1 - y0);
    tctx.globalAlpha = 1;
    tctx.drawImage(t.canvas, 0, 0);
    const px = 1 / tv.zoom; // one screen pixel, in picture pixels
    tctx.lineWidth = px;
    tctx.strokeStyle = "#ffffff66";
    tctx.strokeRect(0, 0, t.w, t.h);
    if (tv.zoom >= 8) { // the pixel grid, close up
      tctx.strokeStyle = "#00000038";
      tctx.beginPath();
      for (let x = 1; x < t.w; x++) { tctx.moveTo(x, 0); tctx.lineTo(x, t.h); }
      for (let y = 1; y < t.h; y++) { tctx.moveTo(0, y); tctx.lineTo(t.w, y); }
      tctx.stroke();
    }
    const tri = function (f) {
      tctx.beginPath();
      f.uv.forEach(function (uv, j) { const x = uv[0] * t.w, y = (1 - uv[1]) * t.h; if (j) tctx.lineTo(x, y); else tctx.moveTo(x, y); });
      tctx.closePath();
    };
    // Every face on this picture, faintly (Wires), so you see what goes where.
    if (showWires && S.mode !== "shape") {
      tctx.strokeStyle = "#ffffff22";
      facesWith(S.texName).forEach(function (pf) { tri(S.model.parts[pf[0]].faces[pf[1]]); tctx.stroke(); });
    }
    // The face under the mouse (on the model or here).
    if (hover && S.model.parts[hover.part] && S.model.parts[hover.part].faces[hover.face] && S.model.parts[hover.part].faces[hover.face].t === S.texName) {
      tctx.strokeStyle = "#ffffffcc";
      polyMembers(hover.part, hover.face).forEach(function (i) { tri(S.model.parts[hover.part].faces[i]); tctx.stroke(); });
    }
    // The selected faces (to place the texture on; not while painting).
    const fs = S.mode === "uv" ? facesOnTex(S.texName) : [];
    fs.forEach(function (pf) {
      tri(S.model.parts[pf[0]].faces[pf[1]]);
      tctx.fillStyle = "#ff9a2a22"; tctx.fill();
      tctx.strokeStyle = "#ffc060"; tctx.stroke();
    });
    // A line or rectangle being drawn.
    if (paintStroke && paintStroke.shape && paintStroke.shape.name === S.texName) {
      const sh = paintStroke.shape;
      const pts = S.ptool === "line" ? linePoints(sh.a, sh.b) : rectPoints(sh.a, sh.b, paintStroke.filled);
      tctx.fillStyle = "rgb(" + S.color.slice(0, 3).join(",") + ")";
      pts.forEach(function (p) { (paintStroke.filled ? [p] : brushPixels(p[0], p[1])).forEach(function (q) { tctx.fillRect(mod(q[0], t.w), mod(q[1], t.h), 1, 1); }); });
    }
    // The brush.
    if (S.mode === "paint" && tv.cursor && tv.cursor.name === S.texName) {
      const big = ["brush", "shade", "rough", "line", "rect"].indexOf(S.ptool) >= 0;
      tctx.fillStyle = "#ffffff55";
      (big ? brushPixels(tv.cursor.xy[0], tv.cursor.xy[1]) : [tv.cursor.xy]).forEach(function (q) { tctx.fillRect(mod(q[0], t.w), mod(q[1], t.h), 1, 1); });
      tctx.strokeStyle = "#ffffffcc";
      const r = big ? S.brush : 1, c0 = tv.cursor.xy[0] - Math.floor((r - 1) / 2), c1 = tv.cursor.xy[1] - Math.floor((r - 1) / 2);
      tctx.strokeRect(c0, c1, r, r);
    }
    // Back to panel pixels: texture corners and the box.
    tctx.setTransform(d, 0, 0, d, 0, 0);
    if (S.mode === "uv") fs.forEach(function (pf) {
      S.model.parts[pf[0]].faces[pf[1]].uv.forEach(function (uv, j) {
        const p = uvToPanel(t, uv), on = S.uvSel.has(pf[0] + ":" + pf[1] + ":" + j);
        tctx.fillStyle = on ? "#ffee66" : "#222";
        tctx.strokeStyle = on ? "#000" : "#ffc060";
        tctx.lineWidth = 1;
        tctx.fillRect(p.x - 3, p.y - 3, 6, 6);
        tctx.strokeRect(p.x - 3.5, p.y - 3.5, 7, 7);
      });
    });
    if (tbox) {
      tctx.strokeStyle = "#fff";
      tctx.lineWidth = 1;
      tctx.setLineDash([4, 3]);
      tctx.strokeRect(Math.min(tbox.a.x, tbox.b.x), Math.min(tbox.a.y, tbox.b.y), Math.abs(tbox.b.x - tbox.a.x), Math.abs(tbox.b.y - tbox.a.y));
      tctx.setLineDash([]);
    }
    let note;
    if (t.shared) note = "⇄ also on " + t.others.slice(0, 3).join(", ") + (t.others.length > 3 ? " +" + (t.others.length - 3) : "");
    else note = "only this model";
    if (S.mode === "uv") { const n = fs.length; note = (n ? n + " picked triangle" + (n > 1 ? "s" : "") : "pick faces in the view") + " · " + note; }
    $("texNote").textContent = note;
    $("texNote").title = t.shared ? "Also on: " + t.others.join(", ") + ". Painting it changes them too; “Own copy” (Texture, below) keeps your changes to this model." : "";
    $("texXY").textContent = tv.cursor && tv.cursor.name === S.texName ? "x " + tv.cursor.xy[0] + "  y " + tv.cursor.xy[1] : "";
    const o = orientOf(S.texName);
    $("texRotL").classList.toggle("on", o.rot !== 0);
    $("texFlip").classList.toggle("on", !!o.flip);
  }
  function panelXY(e) { const r = tcan.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }
  let tpan = null, tbox = null, tdrag = null, spaceDown = false;
  tcan.addEventListener("contextmenu", function (e) { e.preventDefault(); });
  tcan.addEventListener("wheel", function (e) {
    e.preventDefault();
    const p = panelXY(e), k = Math.pow(1.0018, -e.deltaY), z = Game.clamp(tv.zoom * k, 0.25, 96);
    tv.ox = p.x - (p.x - tv.ox) * z / tv.zoom; tv.oy = p.y - (p.y - tv.oy) * z / tv.zoom;
    tv.zoom = z;
    drawTex();
  }, { passive: false });
  function zoomTex(k) {
    const W = tcan.clientWidth / 2, H = tcan.clientHeight / 2, z = Game.clamp(tv.zoom * k, 0.25, 96);
    tv.ox = W - (W - tv.ox) * z / tv.zoom; tv.oy = H - (H - tv.oy) * z / tv.zoom; tv.zoom = z;
    drawTex();
  }
  // UV corners near a panel point (every corner at the same place, so a
  // shared corner moves as one).
  function cornersAt(t, p) {
    const fs = facesOnTex(S.texName);
    let best = null, bd = 8;
    fs.forEach(function (pf) {
      S.model.parts[pf[0]].faces[pf[1]].uv.forEach(function (uv) {
        const q = uvToPanel(t, uv), d = Math.hypot(q.x - p.x, q.y - p.y);
        if (d < bd) { bd = d; best = uv; }
      });
    });
    if (!best) return [];
    const out = [];
    fs.forEach(function (pf) {
      S.model.parts[pf[0]].faces[pf[1]].uv.forEach(function (uv, j) {
        if (Math.abs(uv[0] - best[0]) < 1e-6 && Math.abs(uv[1] - best[1]) < 1e-6) out.push(pf[0] + ":" + pf[1] + ":" + j);
      });
    });
    return out;
  }
  function insideFace(t, p) {
    return facesOnTex(S.texName).some(function (pf) {
      const q = S.model.parts[pf[0]].faces[pf[1]].uv.map(function (uv) { return uvToPanel(t, uv); });
      const s = function (a, b) { return (b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x); };
      const d1 = s(q[0], q[1]), d2 = s(q[1], q[2]), d3 = s(q[2], q[0]);
      return (d1 >= 0 && d2 >= 0 && d3 >= 0) || (d1 <= 0 && d2 <= 0 && d3 <= 0);
    });
  }
  // The texture corners an action works on: the picked ones, else every
  // corner of the selected faces.
  function uvTargets() {
    if (S.uvSel.size) return Array.from(S.uvSel).map(unkey);
    const out = [];
    S.faces.forEach(function (k) { const pf = unkey(k); for (let j = 0; j < 3; j++) out.push([pf[0], pf[1], j]); });
    return out;
  }
  function uvOf(c) { return S.model.parts[c[0]].faces[c[1]].uv[c[2]]; }
  tcan.addEventListener("pointerdown", function (e) {
    tcan.setPointerCapture(e.pointerId);
    const p = panelXY(e), t = curT();
    if (e.button === 1 || e.button === 2 || spaceDown || (e.button === 0 && e.altKey && S.mode !== "paint")) { tpan = { p: p, ox: tv.ox, oy: tv.oy }; tcan.classList.add("pan"); return; }
    if (!t || e.button !== 0) return;
    if (S.mode === "paint") {
      const xy = panelPixel(t, p);
      if (e.altKey) { pickColor(S.texName, xy[0], xy[1]); return; }
      newStroke(e);
      paintStroke.panel = true;
      if (shapeTool()) { startShape(S.texName, xy); return; }
      paintAt(S.texName, xy, S.mirror && S.ptool !== "pick" ? mirrorTexel(S.texName, xy) : null, e.shiftKey);
      flushPaint();
      if (S.ptool === "fill" || S.ptool === "pick" || S.ptool === "replace") endPaint();
      return;
    }
    if (S.mode !== "uv") return;
    const hit = cornersAt(t, p);
    if (hit.length) {
      if (!hit.some(function (k) { return S.uvSel.has(k); })) {
        if (!e.shiftKey) S.uvSel.clear();
        hit.forEach(function (k) { S.uvSel.add(k); });
      } else if (e.shiftKey) { hit.forEach(function (k) { S.uvSel.delete(k); }); drawTex(); return; }
    } else if (!insideFace(t, p) || e.shiftKey) {
      tbox = { a: p, b: p, add: e.shiftKey };
      drawTex();
      return;
    } else if (!S.uvSel.size || !e.shiftKey) S.uvSel.clear(); // drag the whole selection
    const targets = uvTargets();
    tdrag = { p: p, at: fromPanel(t, p), moved: false, targets: targets, orig: targets.map(function (c) { return uvOf(c).slice(); }) };
    drawTex();
  });
  // Over the picture: the face that pixel is on lights up on the model.
  function pictureHover(t, p) {
    const xy = panelPixel(t, p);
    tv.cursor = { name: S.texName, xy: xy };
    const h = faceAtTexel(S.texName, xy), nh = h ? { part: h.part, face: h.face, fromPic: true } : null;
    if ((nh && (!hover || hover.part !== nh.part || hover.face !== nh.face)) || (!nh && hover)) { hover = nh; drawOverlay(); }
    drawTex();
  }
  tcan.addEventListener("pointermove", function (e) {
    const p = panelXY(e), t = curT();
    if (!t) return;
    if (tpan) { tv.ox = tpan.ox + p.x - tpan.p.x; tv.oy = tpan.oy + p.y - tpan.p.y; drawTex(); return; }
    if (paintStroke && paintStroke.panel) {
      const xy = panelPixel(t, p);
      if (paintStroke.shape) { tv.cursor = { name: S.texName, xy: xy }; moveShape(S.texName, xy); return; }
      paintStroke.moved = true;
      paintAt(S.texName, xy, S.mirror ? mirrorTexel(S.texName, xy) : null, false);
      tv.cursor = { name: S.texName, xy: xy };
      flushPaint();
      return;
    }
    if (tbox) { tbox.b = p; drawTex(); return; }
    if (tdrag) {
      if (!tdrag.moved) { if (Math.hypot(p.x - tdrag.p.x, p.y - tdrag.p.y) < 2) return; tdrag.moved = true; remember(); }
      const now = fromPanel(t, p);
      let dx = now[0] - tdrag.at[0], dy = now[1] - tdrag.at[1];
      if (e.ctrlKey || e.metaKey) { dx = Math.round(dx); dy = Math.round(dy); }
      tdrag.targets.forEach(function (c, i) { const uv = uvOf(c); uv[0] = tdrag.orig[i][0] + dx / t.w; uv[1] = tdrag.orig[i][1] - dy / t.h; });
      uvChanged();
      return;
    }
    pictureHover(t, p);
  });
  tcan.addEventListener("pointerleave", function () {
    if (paintStroke || tdrag || tbox || tpan) return;
    tv.cursor = null;
    if (hover && hover.fromPic) { hover = null; drawOverlay(); }
    drawTex();
  });
  tcan.addEventListener("pointerup", function () {
    tcan.classList.remove("pan");
    if (tpan) { tpan = null; return; }
    if (paintStroke && paintStroke.panel) { endPaint(); return; }
    if (tbox) {
      const t = curT(), b = tbox;
      tbox = null;
      if (!b.add) S.uvSel.clear();
      const x0 = Math.min(b.a.x, b.b.x), x1 = Math.max(b.a.x, b.b.x), y0 = Math.min(b.a.y, b.b.y), y1 = Math.max(b.a.y, b.b.y);
      facesOnTex(S.texName).forEach(function (pf) {
        S.model.parts[pf[0]].faces[pf[1]].uv.forEach(function (uv, j) {
          const q = uvToPanel(t, uv);
          if (q.x >= x0 && q.x <= x1 && q.y >= y0 && q.y <= y1) S.uvSel.add(pf[0] + ":" + pf[1] + ":" + j);
        });
      });
      drawTex();
      return;
    }
    tdrag = null;
  });
  // Space held: drag to slide the picture.
  window.addEventListener("keydown", function (e) { if (e.code === "Space" && e.target.tagName !== "INPUT") { spaceDown = true; tcan.classList.add("pan"); } });
  window.addEventListener("keyup", function (e) { if (e.code === "Space") { spaceDown = false; if (!tpan) tcan.classList.remove("pan"); } });
  // A step on the screen (arrow keys) as a step in the picture, however it is turned.
  function screenStep(dx, dy) {
    const t = curT() || { w: 64, h: 64 }, inv = texMatrix(t).inverse();
    const vx = (inv.a * dx + inv.c * dy) * tv.zoom, vy = (inv.b * dx + inv.d * dy) * tv.zoom;
    return [Math.round(vx), Math.round(vy)];
  }
  // After texture corners moved: the model shows them.
  function uvChanged() {
    meshes.forEach(function (mesh) {
      const part = S.model.parts[mesh.userData.part], uv = mesh.geometry.attributes.uv.array;
      mesh.userData.order.forEach(function (fi, k) { const f = part.faces[fi]; for (let j = 0; j < 3; j++) { uv[k * 6 + j * 2] = f.uv[j][0]; uv[k * 6 + j * 2 + 1] = f.uv[j][1]; } });
      mesh.geometry.attributes.uv.needsUpdate = true;
    });
    drawTex();
    needDraw = true;
  }
  // Placing tools: work on the picked corners, or all the selected faces'.
  function uvTransform(fn) {
    const cs = uvTargets();
    if (!cs.length) return flash("Select faces first (in the view)");
    remember();
    const t = curT() || { w: 64, h: 64 };
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    cs.forEach(function (c) { const uv = uvOf(c); x0 = Math.min(x0, uv[0]); x1 = Math.max(x1, uv[0]); y0 = Math.min(y0, uv[1]); y1 = Math.max(y1, uv[1]); });
    const box = { x0: x0, x1: x1, y0: y0, y1: y1, cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, aspect: t.h / t.w };
    cs.forEach(function (c) { const uv = uvOf(c), n = fn(uv, box); uv[0] = n[0]; uv[1] = n[1]; });
    uvChanged();
  }
  function projectFromView() {
    if (!S.faces.size) return flash("Select faces first (in the view)");
    remember();
    const right = new V3().setFromMatrixColumn(camera.matrixWorld, 0), up = new V3().setFromMatrixColumn(camera.matrixWorld, 1);
    const fb = facesByPart(false), t = curT() || { w: 64, h: 64, options: {} };
    // Texels kept square, at the texture's own size if it has one.
    const mpp = t.options && t.options.metres ? t.options.metres / t.w : 0.005;
    let u0 = Infinity, v0 = Infinity;
    Object.keys(fb).forEach(function (p) { fb[p].forEach(function (i) { S.model.parts[p].faces[i].v.forEach(function (v) { const q = vec(p, v); u0 = Math.min(u0, q.dot(right)); v0 = Math.min(v0, q.dot(up)); }); }); });
    Object.keys(fb).forEach(function (p) {
      fb[p].forEach(function (i) {
        const f = S.model.parts[p].faces[i];
        f.uv = f.v.map(function (v) { const q = vec(p, v); return [(q.dot(right) - u0) / (mpp * t.w), (q.dot(up) - v0) / (mpp * t.h)]; });
      });
    });
    S.uvSel.clear();
    uvChanged();
    flash("Placed as seen from here. Drag it on the picture, or Fit to picture.");
  }

  // ---- Adding shapes, flattening --------------------------------------------------------------
  // Polygons (points anticlockwise from outside) of a simple solid, size L,
  // standing on its centre's height minus L/2.
  function shapePolys(kind, c, L) {
    const h = L / 2, P = function (x, y, z) { return new V3(c.x + x * h, c.y + y * h, c.z + z * h); };
    if (kind === "plane") return [[P(-1, 0, 1), P(1, 0, 1), P(1, 0, -1), P(-1, 0, -1)]];
    if (kind === "box") return [
      [P(1, -1, 1), P(1, -1, -1), P(1, 1, -1), P(1, 1, 1)], [P(-1, -1, -1), P(-1, -1, 1), P(-1, 1, 1), P(-1, 1, -1)],
      [P(-1, 1, 1), P(1, 1, 1), P(1, 1, -1), P(-1, 1, -1)], [P(-1, -1, -1), P(1, -1, -1), P(1, -1, 1), P(-1, -1, 1)],
      [P(-1, -1, 1), P(1, -1, 1), P(1, 1, 1), P(-1, 1, 1)], [P(1, -1, -1), P(-1, -1, -1), P(-1, 1, -1), P(1, 1, -1)]];
    if (kind === "wedge") return [
      [P(-1, -1, -1), P(1, -1, -1), P(1, -1, 1), P(-1, -1, 1)], [P(1, -1, -1), P(-1, -1, -1), P(-1, 1, -1), P(1, 1, -1)],
      [P(-1, -1, 1), P(1, -1, 1), P(1, 1, -1), P(-1, 1, -1)], [P(1, -1, 1), P(1, -1, -1), P(1, 1, -1)], [P(-1, -1, -1), P(-1, -1, 1), P(-1, 1, -1)]];
    const n = 6, ring = function (y) { const r = []; for (let i = 0; i < n; i++) { const a = i / n * TAU; r.push(P(Math.cos(a), y, Math.sin(a))); } return r; };
    const lo = ring(-1), hi = ring(1), out = [lo.slice(), hi.slice()];
    for (let i = 0; i < n; i++) out.push([lo[i], lo[(i + 1) % n], hi[(i + 1) % n], hi[i]]);
    return out;
  }
  function addPolys(pi, polys, centreOf, faceUp) {
    const part = S.model.parts[pi], index = new Map(), made = [], tex = curTex();
    const at = function (p) {
      const k = p.toArray().map(function (v) { return Math.round(v * 1e5); }).join(",");
      if (!index.has(k)) { index.set(k, part.verts.length); part.verts.push([p.x, p.y, p.z]); }
      return index.get(k);
    };
    polys.forEach(function (poly) {
      const m = poly.reduce(function (a, p) { return a.add(p); }, new V3()).divideScalar(poly.length);
      const n = poly[1].clone().sub(poly[0]).cross(poly[2].clone().sub(poly[0]));
      const out = faceUp ? new V3(0, 1, 0) : m.clone().sub(centreOf);
      if (n.dot(out) < 0) poly = poly.slice().reverse();
      const uv = planarUV(poly, tex), ids = poly.map(at);
      for (let i = 1; i + 1 < poly.length; i++) {
        part.faces.push({ v: [ids[0], ids[i], ids[i + 1]], t: tex, uv: [uv[0].slice(), uv[i].slice(), uv[i + 1].slice()], s: [1, 1, 1] });
        made.push(fkey(pi, part.faces.length - 1));
      }
    });
    return made;
  }
  function addShape(kind) {
    if (!S.model) return;
    if (!curTex()) return flash("Make a texture first (New… under the picture)");
    remember();
    const part = S.model.parts[S.part];
    const c = centre() || new V3(part.pivot[0], Math.max(0.1, part.pivot[1]), part.pivot[2]);
    const L = Game.clamp(cam.dist * 0.08, 0.05, 1);
    let made = addPolys(S.part, shapePolys(kind, c, L), c, kind === "plane");
    if (S.mirror && Math.abs(c.x) > 0.01) {
      const mc = new V3(-c.x, c.y, c.z);
      made = made.concat(addPolys(mirrorPart(S.part), shapePolys(kind, mc, L), mc, kind === "plane"));
    }
    clearSel();
    made.forEach(function (k) { S.faces.add(k); });
    setSel("face");
    rebuild(); afterSelect();
    flash("Added. Move it with the arrows, size it with Size (R).");
  }
  function flatten(axis) {
    const vs = selectedVerts();
    if (vs.length < 2) return flash("Select the points (or faces) to line up first");
    const k = { x: 0, y: 1, z: 2 }[axis];
    const avg = vs.reduce(function (a, pv) { return a + S.model.parts[pv[0]].verts[pv[1]][k]; }, 0) / vs.length;
    remember();
    startMove("move", "view", { clientX: 0, clientY: 0 });
    drag.remembered = true;
    applyMoved(drag, function (o) { const n = o.clone(); n.setComponent(k, avg); return n; });
    endDrag();
    flash("Lined up: every selected point at " + axis.toUpperCase() + " = " + round(avg, 3));
  }

  // ---- Panels ----------------------------------------------------------------------------------
  function refreshParts() {
    const box = $("parts");
    box.innerHTML = "";
    S.model.parts.forEach(function (part, i) {
      const row = document.createElement("div");
      row.className = i === S.part ? "cur" : "";
      const cb = document.createElement("input");
      cb.type = "checkbox"; cb.checked = !part.hidden; cb.title = "Show or hide";
      cb.addEventListener("click", function (e) { e.stopPropagation(); part.hidden = !cb.checked; rebuild(); });
      const name = document.createElement("span");
      name.className = "grow";
      name.textContent = part.name;
      const n = document.createElement("span");
      n.className = "dim";
      n.textContent = part.faces.length;
      row.append(cb, name, n);
      row.addEventListener("click", function () {
        S.part = i;
        if (S.sel === "part") selectPart(i, false);
        refreshParts(); afterSelect();
      });
      row.addEventListener("dblclick", function () { S.model.parts.forEach(function (p, j) { p.hidden = j !== i && p.faces.length > 0; }); refreshParts(); rebuild(); flash("Only " + part.name + " shown (tick the others to show them)"); });
      box.appendChild(row);
    });
    const tools = $("partTools");
    tools.innerHTML = "";
    const row = document.createElement("div");
    row.className = "row";
    row.style.marginTop = "4px";
    const btn = function (label, title, fn) { const b = document.createElement("button"); b.textContent = label; b.title = title; b.addEventListener("click", fn); row.appendChild(b); };
    btn("Show all", "Show every part", function () { S.model.parts.forEach(function (p) { p.hidden = false; }); refreshParts(); rebuild(); });
    btn("New part", "A new, empty part" + (S.model.kind === "rig" ? ": it moves with the current one" : ""), function () {
      const name = prompt("Name of the new part:", "extra");
      if (!name) return;
      if (S.model.parts.some(function (p) { return p.name === name; })) return flash("There is a part called that already");
      remember();
      const c = centre(), cur = S.model.parts[S.part];
      S.model.parts.push({ name: name, parent: S.model.kind === "rig" ? cur.name : null, pivot: c ? [round(c.x, 4), round(c.y, 4), round(c.z, 4)] : cur.pivot.slice(), verts: [], faces: [], added: true });
      S.part = S.model.parts.length - 1;
      refreshParts();
      flash("New part " + name + ": add a shape to it (right panel)");
    });
    btn("Delete part", "Delete the current part (only parts made here: the game's own are needed by its animation; delete their faces instead)", function () {
      const cur = S.model.parts[S.part];
      if (S.model.kind === "rig" && !cur.added) return flash("This part is part of the animation: select its faces and delete them instead", true);
      if (S.model.parts.some(function (p) { return p.parent === cur.name; })) return flash("Other parts hang from this one");
      if (S.model.parts.length < 2) return flash("A model needs one part at least");
      remember();
      S.model.parts.splice(S.part, 1);
      S.part = 0; clearSel();
      rebuild(); refreshParts(); afterSelect();
    });
    tools.appendChild(row);
  }
  function refreshTexList() {
    const box = $("texs"), used = {};
    S.model.parts.forEach(function (p) { p.faces.forEach(function (f) { used[f.t] = (used[f.t] || 0) + 1; }); });
    box.innerHTML = "";
    Object.keys(S.model.textures).forEach(function (n) {
      const t = S.model.textures[n], row = document.createElement("div");
      row.className = n === S.texName ? "cur" : "";
      const sw = document.createElement("canvas");
      sw.width = 16; sw.height = 16;
      sw.style.cssText = "width:16px;height:16px;image-rendering:pixelated;border:1px solid #0008";
      const g = sw.getContext("2d");
      g.imageSmoothingEnabled = false;
      g.drawImage(t.canvas, 0, 0, 16, 16);
      const name = document.createElement("span");
      name.className = "grow";
      name.textContent = n + (t.changed ? " *" : "");
      name.style.overflow = "hidden"; name.style.textOverflow = "ellipsis";
      const c = document.createElement("span");
      c.className = "dim";
      c.textContent = used[n] || 0;
      c.title = "Faces using it";
      row.append(sw, name, c);
      row.title = n + " (" + t.w + "×" + t.h + ")" + (t.shared ? ", also on " + t.others.join(", ") : ", only on this model");
      if (t.shared) name.textContent += "  ⇄";
      row.addEventListener("click", function () { S.texName = n; refreshTexList(); drawTex(); });
      row.addEventListener("dblclick", function () {
        // Select every face with it.
        clearSel();
        S.model.parts.forEach(function (p, pi) { if (!p.hidden) p.faces.forEach(function (f, i) { if (f.t === n) S.faces.add(fkey(pi, i)); }); });
        setSel("face"); afterSelect();
      });
      box.appendChild(row);
    });
  }
  function showPosition() {
    const c = centre();
    ["px", "py", "pz"].forEach(function (id, k) {
      const el = $(id);
      el.disabled = !c;
      if (document.activeElement !== el) el.value = c ? round(c.getComponent(k), 3) : "";
    });
    status();
  }
  ["px", "py", "pz"].forEach(function (id, k) {
    $(id).addEventListener("change", function () {
      const c = centre(), v = parseFloat($(id).value);
      if (!c || isNaN(v)) return;
      const d = new V3();
      d.setComponent(k, v - c.getComponent(k));
      nudge(d);
    });
  });
  function setMode(m) {
    S.mode = m;
    ["shape", "paint", "uv"].forEach(function (x) { document.body.classList.toggle(x, x === m); });
    // The picture is for painting and placing; shaping doesn't need it.
    $("texPanel").hidden = m === "shape";
    $("texFile").hidden = m === "shape";
    $("ptools").hidden = m !== "paint";
    document.querySelectorAll("[data-mode]").forEach(function (b) { b.classList.toggle("on", b.dataset.mode === m); });
    $("shapePanel").hidden = m !== "shape";
    $("paintPanel").hidden = m !== "paint";
    $("uvPanel").hidden = m !== "uv";
    sizeTex();
    if (m === "uv" && S.sel === "vertex") setSel("face");
    canvas.style.cursor = m === "paint" ? "cell" : "crosshair";
    hover = null;
    drawOverlay(); drawTex(); status();
  }
  function setSel(m) {
    S.sel = m;
    document.querySelectorAll("[data-sel]").forEach(function (b) { b.classList.toggle("on", b.dataset.sel === m); });
    // Points and faces don't mix: keep what fits the new mode.
    if (m === "vertex" && S.faces.size) { S.verts = selectedVerts(); S.faces.clear(); }
    if (m !== "vertex" && S.verts.length) {
      const have = new Set(S.verts.map(function (pv) { return pv.join(":"); }));
      S.verts = [];
      S.model && S.model.parts.forEach(function (p, pi) { p.faces.forEach(function (f, i) { if (f.v.every(function (v) { return have.has(pi + ":" + v); })) S.faces.add(fkey(pi, i)); }); });
    }
    if (S.model) afterSelect();
  }
  function setTool(t) { S.tool = t; document.querySelectorAll("[data-tool]").forEach(function (b) { b.classList.toggle("on", b.dataset.tool === t); }); drawOverlay(); }
  function setPTool(t) { S.ptool = t; document.querySelectorAll("[data-ptool]").forEach(function (b) { b.classList.toggle("on", b.dataset.ptool === t); }); status(); }
  function toggle(id, key) {
    S[key] = !S[key];
    $(id).classList.toggle("on", S[key]);
    if (key === "ortho") placeCamera();
    drawOverlay();
    flash($(id).textContent.replace(/\s*⇆/, "") + (S[key] ? " on" : " off"));
  }
  function refreshPanels() { if (!S.model) return; refreshParts(); refreshTexList(); showPosition(); drawOverlay(); drawTex(); }
  function status() {
    if (!S.model) return;
    const part = S.model.parts[S.part];
    const tris = S.model.parts.reduce(function (a, p) { return a + p.faces.length; }, 0);
    let s = S.model.name + " · " + tris + " triangles · part: " + part.name;
    const polys = new Set();
    S.faces.forEach(function (k) { const pf = unkey(k), pp = S.model.parts[pf[0]].poly; polys.add(pf[0] + ":" + (pp ? pp[pf[1]] : pf[1])); });
    const nf = polys.size, nv = S.verts.length;
    if (nf) s += " · " + nf + " face" + (nf > 1 ? "s" : "") + " selected";
    if (nv) s += " · " + nv + " point" + (nv > 1 ? "s" : "") + " selected";
    if (drag && drag.amount != null && drag.moved) s += " · " + (drag.kind === "rotate" ? round(drag.amount, 1) + "°" : drag.kind === "scale" ? "×" + round(drag.amount, 2) : round(drag.amount, 3) + " m");
    const hint = {
      shape: "Click: pick · Shift+click: add · drag on empty: box pick · drag the picked: move it · Right-drag: turn view · Shift+right-drag / middle: slide view · Wheel: zoom · Double-click: look there",
      paint: "Click/drag: paint on the model · Alt+click: take colour · Shift+click: straight line · Right-drag: turn view",
      uv: "Pick faces in the view, then drag their corners on the picture on the right",
    }[S.mode];
    $("foot").textContent = s + "    —    " + hint;
  }

  // ---- Buttons ----------------------------------------------------------------------------------
  document.querySelectorAll("[data-mode]").forEach(function (b) { b.addEventListener("click", function () { setMode(b.dataset.mode); }); });
  document.querySelectorAll("[data-sel]").forEach(function (b) { b.addEventListener("click", function () { setSel(b.dataset.sel); }); });
  document.querySelectorAll("[data-tool]").forEach(function (b) { b.addEventListener("click", function () { setTool(b.dataset.tool); }); });
  document.querySelectorAll("[data-ptool]").forEach(function (b) { b.addEventListener("click", function () { setPTool(b.dataset.ptool); }); });
  document.querySelectorAll("[data-view]").forEach(function (b) { b.addEventListener("click", function () { setView(b.dataset.view); }); });
  document.querySelectorAll("[data-add]").forEach(function (b) { b.addEventListener("click", function () { addShape(b.dataset.add); }); });
  $("mirror").addEventListener("click", function () { toggle("mirror", "mirror"); });
  $("edges").addEventListener("click", function () { toggle("edges", "edges"); });
  $("xray").addEventListener("click", function () { toggle("xray", "xray"); });
  $("ortho").addEventListener("click", function () { toggle("ortho", "ortho"); });
  $("undo").addEventListener("click", undo);
  $("redo").addEventListener("click", redo);
  $("selAll").addEventListener("click", selectAll);
  $("selNone").addEventListener("click", function () { clearSel(); afterSelect(); });
  $("selGrow").addEventListener("click", grow);
  $("flatX").addEventListener("click", function () { flatten("x"); });
  $("flatY").addEventListener("click", function () { flatten("y"); });
  $("flatZ").addEventListener("click", function () { flatten("z"); });
  $("extrude").addEventListener("click", function () { extrude(); });
  $("dup").addEventListener("click", duplicate);
  $("del").addEventListener("click", deleteSel);
  $("newFace").addEventListener("click", fillFace);
  $("splitFace").addEventListener("click", splitFaces);
  $("splitEdge").addEventListener("click", splitEdge);
  $("merge").addEventListener("click", mergeVerts);
  $("flip").addEventListener("click", flipFaces);
  $("uvProject").addEventListener("click", projectFromView);
  $("uvFit").addEventListener("click", function () {
    uvTransform(function (uv, b) { return [(uv[0] - b.x0) / ((b.x1 - b.x0) || 1), (uv[1] - b.y0) / ((b.y1 - b.y0) || 1)]; });
  });
  $("uvFlipU").addEventListener("click", function () { uvTransform(function (uv, b) { return [2 * b.cx - uv[0], uv[1]]; }); });
  $("uvFlipV").addEventListener("click", function () { uvTransform(function (uv, b) { return [uv[0], 2 * b.cy - uv[1]]; }); });
  $("uvRot").addEventListener("click", function () {
    // A quarter turn, kept square in pixels.
    uvTransform(function (uv, b) { const dx = (uv[0] - b.cx), dy = (uv[1] - b.cy) * b.aspect; return [b.cx - dy, b.cy + dx / b.aspect]; });
  });
  $("uvBig").addEventListener("click", function () { uvTransform(function (uv, b) { return [b.cx + (uv[0] - b.cx) / 1.25, b.cy + (uv[1] - b.cy) / 1.25]; }); });
  $("uvSmall").addEventListener("click", function () { uvTransform(function (uv, b) { return [b.cx + (uv[0] - b.cx) * 1.25, b.cy + (uv[1] - b.cy) * 1.25]; }); });
  $("texZoomIn").addEventListener("click", function () { zoomTex(1.5); });
  $("texZoomOut").addEventListener("click", function () { zoomTex(1 / 1.5); });
  $("texAssign").addEventListener("click", function () {
    if (!S.faces.size || !S.texName) return flash("Select faces in the view first");
    remember();
    const fb = facesByPart(true);
    Object.keys(fb).forEach(function (p) { fb[p].forEach(function (i) { S.model.parts[p].faces[i].t = S.texName; }); });
    rebuild(); refreshTexList(); drawTex();
    flash("The selected faces now use " + S.texName);
  });
  $("texCopy").addEventListener("click", function () {
    const t = curT();
    if (!t) return;
    if (!t.shared) return flash("Only this model uses this texture already: paint away");
    if (texturesLeft() < 1) return flash("The game can't hold another texture (256 at most): paint the shared one, or reuse another", true);
    let n = S.model.name + "_" + S.texName, k = 2;
    while (S.model.textures[n] || Game.textures[n]) n = S.model.name + "_" + S.texName + k++;
    remember();
    const c = makeTexture(n, t.w, t.h, JSON.parse(JSON.stringify(t.options)), t.data.slice());
    c.own = true; c.changed = true;
    S.model.textures[n] = c;
    const from = S.texName;
    S.model.parts.forEach(function (p) { p.faces.forEach(function (f) { if (f.t === from) f.t = n; }); });
    S.texName = n;
    tv.fitted = n;
    rebuild(); refreshTexList(); drawTex();
    flash("This model now has its own copy: " + n + " (room for " + texturesLeft() + " more textures in the game)");
  });
  $("texExport").addEventListener("click", function () {
    const t = curT();
    if (!t) return;
    t.canvas.toBlob(function (b) {
      const a = document.createElement("a");
      a.href = URL.createObjectURL(b);
      a.download = S.texName + ".png";
      a.click();
    });
  });
  $("texImport").addEventListener("click", function () { if (curT()) $("pngIn").click(); });
  $("pngIn").addEventListener("change", function () {
    const file = $("pngIn").files[0];
    $("pngIn").value = "";
    if (!file) return;
    const img = new Image();
    img.onload = function () {
      const t = curT(), c = document.createElement("canvas");
      c.width = img.width; c.height = img.height;
      const g = c.getContext("2d");
      g.drawImage(img, 0, 0);
      remember(S.texName);
      setPixels(t, img.width, img.height, new Uint8ClampedArray(g.getImageData(0, 0, img.width, img.height).data));
      t.changed = true;
      tv.fitted = null;
      refreshTexList(); drawTex(); needDraw = true;
      flash("Picture replaced (" + img.width + "×" + img.height + ")");
    };
    img.src = URL.createObjectURL(file);
  });
  $("texNew").addEventListener("click", function () {
    if (!S.model) return;
    const size = prompt("Size of the new texture, in pixels (width x height). About 5 mm a pixel looks right on a person.", "32x32");
    if (!size) return;
    const m = /^\s*(\d+)\s*[x×*, ]\s*(\d+)\s*$/.exec(size);
    if (!m) return flash("Write it like 32x32");
    if (texturesLeft() < 1) return flash("The game can't hold another texture (256 at most): reuse one of the model's own", true);
    const w = Game.clamp(+m[1], 1, 1024), h = Game.clamp(+m[2], 1, 1024);
    let n = S.model.name + "_tex", k = 2;
    while (S.model.textures[n] || Game.textures[n]) n = S.model.name + "_tex" + k++;
    const data = new Uint8ClampedArray(w * h * 4);
    for (let i = 0; i < w * h; i++) data.set(S.color.slice(0, 3).concat([255]), i * 4);
    const t = makeTexture(n, w, h, { metres: round(w * 0.005, 4) }, data);
    t.own = true; t.changed = true;
    S.model.textures[n] = t;
    S.texName = n;
    markDirty();
    refreshTexList(); drawTex();
    flash("New texture " + n + ". Select faces and click “Use on selection”.", true);
  });
  // The palette: the game's colour ramps.
  (function () {
    const box = $("swatches");
    Object.keys(Game.RAMPS).forEach(function (name) {
      const row = document.createElement("div");
      row.className = "ramp";
      row.title = name;
      Game.RAMPS[name].forEach(function (c) {
        const d = document.createElement("div");
        d.style.background = "rgb(" + c.join(",") + ")";
        d.addEventListener("click", function () { setColor(c); if (S.ptool === "pick" || S.ptool === "shade") setPTool("brush"); });
        row.appendChild(d);
      });
      box.appendChild(row);
    });
  })();
  $("colorIn").addEventListener("input", function () {
    const v = $("colorIn").value;
    setColor([parseInt(v.slice(1, 3), 16), parseInt(v.slice(3, 5), 16), parseInt(v.slice(5, 7), 16)]);
  });
  $("brush").addEventListener("change", function () { S.brush = Game.clamp(parseInt($("brush").value) || 1, 1, 16); $("brush").value = S.brush; });
  $("open").addEventListener("change", function () {
    const v = $("open").value;
    if (!v) return;
    if (S.dirty && !confirm("Leave this model? Your changes since saving would be lost.")) { $("open").value = ""; return; }
    openByName(v);
    $("open").value = "";
    history.replaceState(null, "", "?open=" + encodeURIComponent(v));
  });
  $("openFile").addEventListener("click", function () { $("fileIn").click(); });
  $("fileIn").addEventListener("change", function () {
    const file = $("fileIn").files[0];
    $("fileIn").value = "";
    if (!file) return;
    if (S.dirty && !confirm("Leave this model? Your changes since saving would be lost.")) return;
    file.text().then(function (text) {
      try { openModel(fromData(parseFile(text))); flash("Opened " + file.name); }
      catch (e) { console.error(e); flash("Could not open " + file.name + ": " + e.message, true); }
    });
  });
  $("save").addEventListener("click", function () { save(false); });
  $("saveAs").addEventListener("click", function () { save(true); });
  $("lab").addEventListener("click", function () {
    if (!S.model) return;
    if (S.dirty || !Game.edited[S.model.name]) flash("The lab shows the saved model: save first to see your changes there.", true);
    window.open("dev/model-lab.html?model=" + (S.model.kind === "rig" ? "rig-" : "") + encodeURIComponent(S.model.name) + "&full=1", "_blank");
  });
  $("frame").addEventListener("click", frameAll);
  $("texRotL").addEventListener("click", function () { setOrient(function (o) { o.rot = (o.rot + (o.flip ? 1 : 3)) & 3; }); });
  $("texRotR").addEventListener("click", function () { setOrient(function (o) { o.rot = (o.rot + (o.flip ? 3 : 1)) & 3; }); });
  $("texFlip").addEventListener("click", function () { setOrient(function (o) { o.flip = !o.flip; }); });
  $("texWires").addEventListener("click", function () { showWires = !showWires; $("texWires").classList.toggle("on", showWires); keep.set("wires", showWires); drawTex(); });
  $("texFit").addEventListener("click", function () { tv.fitted = null; drawTex(); });
  $("colDark").addEventListener("click", function () { stepColor(-1); });
  $("colLight").addEventListener("click", function () { stepColor(1); });
  $("brushRound").addEventListener("click", function () {
    S.round = !S.round;
    $("brushRound").classList.toggle("on", S.round);
    keep.set("round", S.round);
    drawTex();
  });

  // ---- Folding: side panels, sections, menus ---------------------------------------------------
  // Remembered between visits.
  const keep = {
    get: function (k, d) { try { const v = localStorage.getItem("modelEditor." + k); return v == null ? d : v === "1"; } catch (e) { return d; } },
    set: function (k, v) { try { localStorage.setItem("modelEditor." + k, v ? "1" : "0"); } catch (e) { /* private window */ } },
  };
  function panel(side, show) {
    const cls = side === "left" ? "noLeft" : "noRight";
    document.body.classList.toggle(cls, !show);
    $(side === "left" ? "toggleLeft" : "toggleRight").classList.toggle("on", !show);
    keep.set("show." + side, show);
  }
  panel("left", keep.get("show.left", true));
  panel("right", keep.get("show.right", true));
  $("toggleLeft").addEventListener("click", function () { panel("left", document.body.classList.contains("noLeft")); });
  // Widths: drag the handle on the view's edge. The right panel holds
  // the picture: make it wide to paint, narrow to shape.
  const WIDTH = { left: 200, right: 300 };
  function width(side, w, save) {
    const other = side === "left" ? widthOf("right") : widthOf("left");
    w = Math.round(Game.clamp(w, 150, Math.max(150, window.innerWidth - other - 260)));
    document.body.style.setProperty(side === "left" ? "--lw" : "--rw", w + "px");
    if (save) try { localStorage.setItem("modelEditor.width." + side, w); } catch (e) { /* private window */ }
    tv.fitted = null;
    return w;
  }
  function widthOf(side) {
    if (document.body.classList.contains(side === "left" ? "noLeft" : "noRight")) return 0;
    return parseFloat(getComputedStyle(document.body).getPropertyValue(side === "left" ? "--lw" : "--rw")) || WIDTH[side];
  }
  ["left", "right"].forEach(function (side) {
    let w = WIDTH[side];
    try { w = Number(localStorage.getItem("modelEditor.width." + side)) || w; } catch (e) { /* default */ }
    width(side, w);
    const h = $(side === "left" ? "splitL" : "splitR");
    h.addEventListener("pointerdown", function (e) {
      e.preventDefault();
      h.setPointerCapture(e.pointerId);
      h.classList.add("drag"); document.body.classList.add("dragging");
      const move = function (ev) { width(side, side === "left" ? ev.clientX : window.innerWidth - ev.clientX, true); };
      const up = function () {
        h.classList.remove("drag"); document.body.classList.remove("dragging");
        h.removeEventListener("pointermove", move); h.removeEventListener("pointerup", up);
      };
      h.addEventListener("pointermove", move);
      h.addEventListener("pointerup", up);
    });
    h.addEventListener("dblclick", function () { if (side === "right") bigPicture(); else width("left", WIDTH.left, true); });
  });
  // Picture large / normal.
  function bigPicture() {
    if (document.body.classList.contains("noRight")) panel("right", true);
    const big = widthOf("right") > WIDTH.right + 40;
    width("right", big ? WIDTH.right : Math.max(480, window.innerWidth * 0.55), true);
    $("texBig").classList.toggle("on", !big);
  }
  $("texBig").addEventListener("click", bigPicture);
  $("texBig").classList.toggle("on", widthOf("right") > WIDTH.right + 40);
  $("toggleRight").addEventListener("click", function () { panel("right", document.body.classList.contains("noRight")); });
  document.querySelectorAll("details.sec[data-key]").forEach(function (d) {
    d.open = keep.get("open." + d.dataset.key, d.open);
    d.addEventListener("toggle", function () { keep.set("open." + d.dataset.key, d.open); });
  });
  // Menus close when something in them is chosen, or on a click elsewhere.
  document.querySelectorAll("details.menu").forEach(function (m) {
    m.querySelectorAll(".pop button").forEach(function (b) {
      if (["ortho", "edges", "xray"].indexOf(b.id) < 0) b.addEventListener("click", function () { m.open = false; });
    });
  });
  document.addEventListener("pointerdown", function (e) {
    // (A click that only closes a menu does nothing else.)
    document.querySelectorAll("details.menu[open]").forEach(function (m) {
      if (m.contains(e.target)) return;
      m.open = false;
      if (e.target === canvas || e.target === tcan) { e.stopPropagation(); e.preventDefault(); }
    });
  }, true);
  // The view and the picture follow their boxes' sizes, whatever folds.
  if (window.ResizeObserver) {
    new ResizeObserver(function () { resize(); }).observe($("viewWrap"));
    new ResizeObserver(function () { sizeTex(); }).observe($("texWrap"));
  }
  $("helpBtn").addEventListener("click", function () { $("help").hidden = !$("help").hidden; });
  window.addEventListener("beforeunload", function (e) { if (S.dirty) { e.preventDefault(); e.returnValue = ""; } });

  // ---- Keys --------------------------------------------------------------------------------------
  let lastMouse = { clientX: 0, clientY: 0 };
  window.addEventListener("pointermove", function (e) { lastMouse = e; }, true);
  window.addEventListener("keydown", function (e) {
    if (e.target.tagName === "INPUT" || e.target.tagName === "SELECT") { if (e.key === "Escape") e.target.blur(); return; }
    const k = e.key.toLowerCase(), mod = e.ctrlKey || e.metaKey;
    if (mod && k === "z") { e.preventDefault(); if (e.shiftKey) redo(); else undo(); return; }
    if (mod && k === "y") { e.preventDefault(); redo(); return; }
    if (mod && k === "s") { e.preventDefault(); save(false); return; }
    if (mod && k === "d") { e.preventDefault(); duplicate(); return; }
    if (mod) return;
    if (e.key === "Escape") {
      if (drag && drag.kind === "extrude") { applyMoved(drag, function (o) { return o.clone(); }); endDrag(); return; }
      if (!$("help").hidden) { $("help").hidden = true; return; }
      clearSel(); afterSelect(); return;
    }
    if (e.key === "Tab") { e.preventDefault(); setMode({ shape: "paint", paint: "uv", uv: "shape" }[S.mode]); return; }
    if (e.key === "?") { $("help").hidden = !$("help").hidden; return; }
    if (k === "x") { toggle("mirror", "mirror"); return; }
    if (k === "o") { toggle("ortho", "ortho"); return; }
    if (e.key === "Home") { frameAll(); return; }
    if (k === "f") { const c = centre(); if (c) cam.target.copy(c); else frameAll(); needDraw = true; return; }
    if (e.key.startsWith("Arrow") && S.mode === "uv") {
      e.preventDefault();
      // One pixel the way the arrow points on the screen, however the picture is turned.
      const t = curT() || { w: 64, h: 64 }, d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key], st = screenStep(d[0], d[1]);
      uvTransform(function (uv) { return [uv[0] + st[0] / t.w, uv[1] - st[1] / t.h]; });
      return;
    }
    if (S.mode === "paint") {
      const p = { b: "brush", l: "line", u: "rect", g: "fill", h: "replace", d: "shade", v: "rough", i: "pick" }[k];
      if (p) { setPTool(p); return; }
      if (e.key === "[" || e.key === "]") { S.brush = Game.clamp(S.brush + (e.key === "]" ? 1 : -1), 1, 16); $("brush").value = S.brush; flash("Brush " + S.brush + " px"); drawTex(); return; }
    }
    if (S.mode === "shape") {
      if (k === "1") return setSel("vertex");
      if (k === "2") return setSel("face");
      if (k === "3") return setSel("part");
      if (k === "w") return setTool("move");
      if (k === "e") return setTool("rotate");
      if (k === "r") return setTool("scale");
      if (k === "t") return extrude(lastMouse);
      if (k === "n") return fillFace();
      if (k === "k") return splitFaces();
      if (k === "j") return splitEdge();
      if (k === "m") return mergeVerts();
      if (k === "i") return flipFaces();
    }
    if (k === "a") return selectAll();
    if (e.key === "+" || e.key === "=") return grow();
    if (e.key === "Delete" || e.key === "Backspace") { e.preventDefault(); return deleteSel(); }
  });

  // ---- Help ---------------------------------------------------------------------------------------
  $("help").innerHTML = [
    "<b>Model editor</b> — press ? or Esc to close this.",
    "",
    "<b>Open</b> a model from the <b>Open</b> list at the top left: any model of the game, or one you saved. <b>Save</b> (Ctrl+S) writes it into <i>js/models/edited/</i>; the game, the lab and the world editor then use your version in place of the one made by code. The first time, the browser asks for that folder: pick <i>js/models/edited</i>. (In a browser that can't, Save downloads the file: put it in that folder and add its name to <i>list.js</i> there.)",
    "",
    "<b>Look around</b>: right-drag turns the view, Shift+right-drag or middle-drag slides it, the wheel zooms, double-click looks at a spot. The <b>Camera</b> menu (top left of the view) has Front/Back/Left/Right/Top, Whole model (Home), Flat view (O: no perspective, good for straight outlines), Edges and X-ray.",
    "",
    "<b>Shape</b> (Tab switches Shape → Paint → Place texture)",
    "• Pick <b>Points</b> (1), <b>Faces</b> (2) or a whole <b>Part</b> (3). Click to pick, Shift+click to add, drag on empty space to pick everything in a box. X-ray picks through the model.",
    "• Drag what you picked to move it, or use the handles: <b>Move</b> (W) arrows, <b>Turn</b> (E) rings, <b>Size</b> (R) cubes (the middle cube sizes all ways). Hold Ctrl to snap. Or type a position in X / Y / Z.",
    "• <b>Mirror</b> (X, on to start with): the other side follows, left arm and right arm too.",
    "• <b>Line up X/Y/Z</b> (under Exact position) lines the picked points up: straight outlines, no curves.",
    "• <b>Extrude</b> (T) pulls faces out with new sides: move the mouse, click to stop. <b>Copy</b> (Ctrl+D), <b>Delete</b> (Del).",
    "• <b>Fill face</b> (N): pick 3 or 4 points in order round the hole, then N. It faces you; <b>Flip</b> (I) turns a face round.",
    "• <b>Split face</b> (K) adds a point in each picked face; <b>Split edge</b> (J): pick the 2 ends of an edge. <b>Merge points</b> (M) joins picked points into one.",
    "• <b>Add a shape</b>: box, wedge, cylinder or square, at the picked spot.",
    "• Parts: click to work on one, double-click to show only it. A moving model's parts are what its animation turns: keep their names.",
    "",
    "<b>Paint</b>: paint straight on the model, or on the picture at the right; either way the other one shows where you are. Tools: <b>Brush</b> (B; Shift+click: a straight line from the last dot), <b>Line</b> (L), <b>Rect</b> (U; Shift: filled), <b>Fill</b> (G: a patch of one colour), <b>Repl.</b> (H: every pixel of that colour in the picture), <b>Shade</b> (D; Shift lightens), <b>Rough</b> (V: the colour a little lighter or darker at random, for worn cloth and wood), <b>Pick</b> (I, or Alt+click). [ and ] size the brush; ● makes it round. − and + next to the colour step it darker or lighter along the game's colour ramps; the row under them holds the colours you used last. With Mirror on, the other side is painted too, from the picture as well.",
    "<b>The picture</b>: wheel zooms, right-drag, middle-drag or Space+drag slides it. ⟲ ⟳ turn it and ⇋ mirrors it, only as you see it here (each texture is shown upright to start with, and keeps the way you turned it). <b>Wires</b> shows every face on the picture; hovering over the picture lights up that face on the model. <b>Fit</b> fits it in.",
    "<b>Panel widths</b>: drag the edge between the view and a side panel. ⤢ (or double-clicking the right edge) makes the picture panel large for painting, and back.",
    "Textures marked ⇄ are on other models too (the note under the picture says which): painting them changes those as well, and <b>Own copy</b> gives this model its own. The game holds 256 textures at most, so copy only when you need to. <b>Export PNG</b> / <b>Import PNG</b> to paint in another program; <b>New…</b> makes a blank texture.",
    "",
    "<b>Place texture</b> (UV): pick faces in the view; their corners show on the picture. Drag a corner (shared corners move together), drag inside to move them all, drag on empty picture to box-pick corners. Arrow keys nudge a pixel the way they point on the screen; Ctrl snaps to whole pixels. Project from view lays the texture on as you see it; Use on selection gives faces the shown texture.",
    "",
    "Undo Ctrl+Z, redo Ctrl+Shift+Z. F looks at the selection. The ⋯ menu has Open file, Save as new model, and Open in the lab (the saved model, moving).",
    "",
    "<b>Room</b>: ◧ and ◨ at the ends of the top bar hide the side panels; click a section's title to fold it. Less used tools (More edits, Exact position, Add a shape, Texture) start folded.",
  ].join("<br>");

  // ---- Start ---------------------------------------------------------------------------------------
  let needDraw = true;
  function loop() {
    if (needDraw) { needDraw = false; placeCamera(); renderer.render(scene, camera); }
    requestAnimationFrame(loop);
  }
  window.addEventListener("resize", resize);
  S.round = keep.get("round", true);
  showWires = keep.get("wires", false);
  $("texWires").classList.toggle("on", showWires);
  $("brushRound").classList.toggle("on", S.round);
  setMode("shape"); setSel("face"); setTool("move"); setPTool("brush");
  $("mirror").classList.toggle("on", S.mirror);
  $("edges").classList.toggle("on", S.edges);
  setColor([169, 133, 104]);
  fillOpenList();
  resize();
  const want = new URLSearchParams(location.search).get("open");
  openByName(want || (Object.keys(Game.edited)[0] ? "edited:" + Object.keys(Game.edited)[0] : "rig:peasant1"));
  if (!want && !Object.keys(Game.edited).length) $("help").hidden = false;
  placeCamera();
  loop();
  Game.modelEditor = { S: S, open: openByName, toData: toData, fileText: fileText, parseFile: parseFile, fromData: fromData, openModel: openModel, _tex: { tv: tv, toPanel: toPanel, panelPixel: panelPixel, orientOf: orientOf, setOrient: setOrient, faceAtTexel: faceAtTexel, drawTex: drawTex } }; // (for the console)
})();
