// ------------------------------------------------------------------
// The editor's files: saving straight into the project through the
// local helper (dev/serve.py), and noticing when someone else changes
// them, for instance Claude working on the same map.
//
//   Game.files.ready            Promise: true when the helper answers
//   Game.files.save(path, text) Promise
//   Game.files.load(path)       Promise of the text
//   Game.files.watch(map, fn)   fn(path) for each file changed by others
//
// Without the helper (the page opened as a plain file) nothing can be
// saved; the editor says so and still works.
// ------------------------------------------------------------------
(function () {
  "use strict";

  const known = {}; // path -> time of the version we have
  const saving = {}; // path -> saves under way: not someone else's change
  let available = false;

  const ready = location.protocol.startsWith("http")
    ? fetch("/helper").then(function (r) { return r.ok ? r.json() : {}; })
      .then(function (j) { available = !!j.helper; return available; })
      .catch(function () { return false; })
    : Promise.resolve(false);

  function save(path, content) {
    if (!available) return Promise.reject(new Error("no helper"));
    saving[path] = (saving[path] || 0) + 1;
    const done = function () { saving[path]--; };
    return fetch("/save", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ path: path, content: content }),
    }).then(function (r) { return r.json(); }).then(function (j) {
      if (!j.ok) throw new Error(j.error || "not saved");
      known[path] = j.time;
      return j;
    }).finally(done);
  }

  function load(path) {
    return fetch(path + "?t=" + Date.now()).then(function (r) {
      if (!r.ok) throw new Error(path + ": " + r.status);
      return r.text();
    });
  }

  // Every 1.5 s: which files of the map changed, other than by us.
  function watch(mapName, changed) {
    let first = true;
    function look() {
      fetch("/changes?map=" + mapName).then(function (r) { return r.json(); }).then(function (j) {
        Object.keys(j.files).forEach(function (path) {
          if (/\.part$/.test(path) || saving[path]) return;
          const time = j.files[path];
          if (first || known[path] === undefined) { known[path] = time; if (!first) changed(path); return; }
          if (time !== known[path]) { known[path] = time; changed(path); }
        });
        first = false;
      }).catch(function () { /* helper gone for a moment */ }).then(function () {
        setTimeout(look, 1500);
      });
    }
    ready.then(function (ok) { if (ok) look(); });
  }

  // ---- Undo and redo ----------------------------------------------------
  // One history for everything the editor changes, ground and notes
  // alike: each step knows how to undo and redo itself.
  const undos = [], redos = [];
  let gathering = null;
  Game.history = {
    push: function (step) {
      if (gathering) { gathering.push(step); return; }
      undos.push(step); redos.length = 0; if (undos.length > 100) undos.shift();
    },
    // Everything pushed while fn runs becomes one step.
    group: function (label, fn) {
      const list = [], outer = gathering;
      gathering = list;
      try { fn(); } finally { gathering = outer; }
      if (!list.length) return;
      Game.history.push({
        label: label,
        undo: function () { list.slice().reverse().forEach(function (s) { s.undo(); }); },
        redo: function () { list.forEach(function (s) { s.redo(); }); },
      });
    },
    undo: function () { const s = undos.pop(); if (!s) return null; s.undo(); redos.push(s); return s.label; },
    redo: function () { const s = redos.pop(); if (!s) return null; s.redo(); undos.push(s); return s.label; },
    get canUndo() { return undos.length > 0; },
    get canRedo() { return redos.length > 0; },
  };

  Game.files = {
    ready: ready,
    get available() { return available; },
    save: save,
    load: load,
    watch: watch,
  };
})();
