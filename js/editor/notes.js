// ------------------------------------------------------------------
// Notes: areas of the map with a conversation attached, between the
// person making the map and Claude. Only the editor shows them; the
// game never loads them. Saved in js/maps/world/notes.json:
//
//   { "notes": [ {
//       "id": "n3", "by": "you" | "claude", "status": "open" | "done",
//       "area": { "points": [[x, z], ...] }      an outline, or
//               { "x": 0, "z": 0, "radius": 30 } a spot,
//       "thread": [ { "by": "you", "at": "2026-12-16T10:00:00Z", "text": "..." } ]
//   } ] }
//
// Claude reads and writes this file directly; the editor picks the
// change up within a couple of seconds.
// ------------------------------------------------------------------
(function () {
  "use strict";

  const PATH = "js/maps/world/notes.json";
  const COLORS = { you: "#e8c547", claude: "#6cc4d8" };
  const NAMES = { you: "You", claude: "Claude" };
  let notes = [];
  let selected = null;
  let showAll = false;

  const $ = function (id) { return document.getElementById(id); };
  const list = $("note-list"), thread = $("note-thread"), reply = $("reply");

  function find(id) { return notes.find(function (n) { return n.id === id; }) || null; }
  function titleOf(n) {
    const first = n.thread[0];
    return first ? first.text.split("\n")[0] : "(new note)";
  }
  function numberOf(n) { return notes.indexOf(n) + 1; }

  // ---- Files --------------------------------------------------------
  // Readable JSON, with each point on one line: [x, z].
  function format(data) {
    return JSON.stringify(data, null, 2).replace(/\[\s*(-?[\d.e+-]+),\s*(-?[\d.e+-]+)\s*\]/g, "[$1, $2]") + "\n";
  }
  let saveTimer = 0;
  function save() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(function () {
      const kept = notes.filter(function (n) { return n.thread.length; }); // drafts with no text yet are not kept
      Game.files.save(PATH, format({ notes: kept })).then(function () {
        Game.editor.saved("Notes saved");
      }).catch(function () { Game.editor.saved(null); });
    }, 300);
  }
  function load() {
    return Game.files.load(PATH).then(function (text) {
      const data = JSON.parse(text);
      const drafts = notes.filter(function (n) { return !n.thread.length; });
      notes = (data.notes || []).concat(drafts);
      if (selected && !find(selected.id)) selected = null;
      else if (selected) selected = find(selected.id);
      render();
      Game.editor.redraw();
    });
  }

  // ---- Editing ------------------------------------------------------
  // Every change to the notes can be undone: the step keeps the notes
  // as they were before and after.
  function kept() { return JSON.stringify(notes.filter(function (n) { return n.thread.length; })); }
  function remember(label, change) {
    const before = kept();
    change();
    const after = kept();
    if (before === after) return;
    const restore = function (text) {
      const drafts = notes.filter(function (n) { return !n.thread.length; });
      notes = JSON.parse(text).concat(drafts);
      selected = selected && find(selected.id);
      save(); render(); Game.editor.redraw();
    };
    Game.history.push({ label: label, undo: function () { restore(before); }, redo: function () { restore(after); } });
  }
  function nextId() {
    let n = 1;
    notes.forEach(function (x) { n = Math.max(n, parseInt(String(x.id).replace(/\D/g, ""), 10) + 1 || n); });
    return "n" + n;
  }
  function add(area, by, text) {
    const note = { id: nextId(), by: by || "you", status: "open", area: area, thread: [] };
    remember("note", function () {
      if (text) note.thread.push({ by: note.by, at: new Date().toISOString(), text: text });
      notes.push(note);
    });
    if (text) save();
    return note;
  }
  function say(note, text, by) {
    if (!text.trim()) return;
    remember("message", function () { note.thread.push({ by: by || "you", at: new Date().toISOString(), text: text.trim() }); });
    save();
    render();
  }
  function remove(note) {
    remember("deleted note", function () { notes = notes.filter(function (n) { return n !== note; }); });
    if (selected === note) selected = null;
    save();
    render();
    Game.editor.redraw();
  }
  function setStatus(note, status) {
    remember(status === "done" ? "note done" : "note reopened", function () { note.status = status; });
    save(); render(); Game.editor.redraw();
  }

  // ---- Panel --------------------------------------------------------
  function render() {
    if (selected) {
      list.hidden = true;
      thread.hidden = false;
      $("thread-title").textContent = "#" + numberOf(selected) + "  " + (selected.thread.length ? titleOf(selected) : "New note");
      const box = $("thread-messages");
      box.innerHTML = "";
      selected.thread.forEach(function (m) {
        const el = document.createElement("div");
        el.className = "message";
        el.style.borderColor = COLORS[m.by] || "#999";
        const when = new Date(m.at);
        el.innerHTML = '<div class="who"></div><div class="body"></div>';
        el.querySelector(".who").textContent = (NAMES[m.by] || m.by) + " · " +
          when.toLocaleDateString(undefined, { day: "numeric", month: "short" }) + " " +
          when.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" });
        el.querySelector(".body").textContent = m.text;
        box.appendChild(el);
      });
      box.scrollTop = box.scrollHeight;
      $("btn-done").textContent = selected.status === "done" ? "Reopen" : "Done";
      $("btn-done").hidden = !selected.thread.length;
      reply.placeholder = selected.thread.length ? "Reply… (Ctrl+Enter sends)" : "What is this about? (Ctrl+Enter sends)";
      return;
    }
    list.hidden = false;
    thread.hidden = true;
    list.innerHTML = "";
    const shown = notes.filter(function (n) { return n.thread.length && (showAll || n.status !== "done"); });
    if (!shown.length) {
      const e = document.createElement("div");
      e.className = "empty";
      e.textContent = notes.some(function (n) { return n.thread.length; })
        ? "No open notes." : "No notes yet. Pick Note (1), then draw around an area or click a spot.";
      list.appendChild(e);
    }
    shown.forEach(function (n) {
      const last = n.thread[n.thread.length - 1];
      const el = document.createElement("div");
      el.className = "note-item" + (n.status === "done" ? " done" : "");
      el.innerHTML = '<span class="num"></span><span class="dot"></span><span class="text"></span><span class="who"></span>';
      el.querySelector(".num").textContent = numberOf(n);
      el.querySelector(".dot").style.background = COLORS[n.by];
      el.querySelector(".text").textContent = titleOf(n);
      el.querySelector(".who").textContent = n.thread.length > 1 ? n.thread.length + " · " + NAMES[last.by] : "";
      el.title = titleOf(n);
      el.onclick = function () { select(n, true); };
      list.appendChild(el);
    });
  }

  function select(note, fly) {
    // An empty draft is dropped when you go elsewhere.
    if (selected && selected !== note && !selected.thread.length) notes = notes.filter(function (n) { return n !== selected; });
    selected = note;
    render();
    if (note && fly) Game.editor.lookAt(centreOf(note));
    if (note && !note.thread.length) reply.focus();
    Game.editor.redraw();
  }

  function centreOf(n) {
    if (n.area.points) {
      let x = 0, z = 0;
      n.area.points.forEach(function (p) { x += p[0]; z += p[1]; });
      return [x / n.area.points.length, z / n.area.points.length];
    }
    return [n.area.x, n.area.z];
  }
  function contains(n, x, z) {
    const a = n.area;
    if (!a.points) return Math.hypot(x - a.x, z - a.z) < a.radius;
    let inside = false;
    const p = a.points;
    for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
      if ((p[i][1] > z) !== (p[j][1] > z) && x < (p[j][0] - p[i][0]) * (z - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]) inside = !inside;
    }
    return inside;
  }

  $("btn-send").onclick = function () {
    if (!selected) return;
    say(selected, reply.value, "you");
    reply.value = "";
    Game.editor.redraw();
  };
  reply.addEventListener("keydown", function (e) {
    e.stopPropagation(); // typing is not a shortcut
    if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); $("btn-send").onclick(); }
    if (e.key === "Escape") { reply.blur(); select(null); }
  });
  $("btn-back").onclick = function () { select(null); };
  $("btn-done").onclick = function () { if (selected) setStatus(selected, selected.status === "done" ? "open" : "done"); };
  $("btn-delete-note").onclick = function () {
    if (selected && (!selected.thread.length || confirm("Delete note #" + numberOf(selected) + " and its conversation?"))) remove(selected);
  };
  $("filter-open").onclick = function () { showAll = false; $("filter-open").classList.add("on"); $("filter-all").classList.remove("on"); render(); };
  $("filter-all").onclick = function () { showAll = true; $("filter-all").classList.add("on"); $("filter-open").classList.remove("on"); render(); };

  Game.notes = {
    PATH: PATH, COLORS: COLORS,
    get list() { return notes; },
    get selected() { return selected; },
    load: load, add: add, say: say, remove: remove, setStatus: setStatus,
    select: select, contains: contains, centreOf: centreOf, numberOf: numberOf, render: render,
  };
})();
