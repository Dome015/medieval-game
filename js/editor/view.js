// ------------------------------------------------------------------
// The world map as you see it in the editor: one pixel for every 4 m
// grid point, shaded like a relief map, with contour lines every 10 m
// and ground too steep to walk up in red. Notes, the brush and the
// spawn are drawn over it.
//
//   Game.view.camera          { x, z, scale } (scale: pixels a metre)
//   Game.view.toWorld(px, py) / toScreen(x, z)
//   Game.view.update(box)     reshade grid points i0, j0 .. i1, j1
//   Game.view.draw(overlay)   overlay: { brush, lasso, line, selected }
//
// Forest darkens the ground in the colour of its trees; water, roads,
// objects and people are drawn over it.
// ------------------------------------------------------------------
(function () {
  "use strict";

  const G = Game.editorGround, N = G.N, CELL = G.CELL, grid = G.grid;
  const canvas = document.getElementById("map");
  const ctx = canvas.getContext("2d");
  const shade = document.createElement("canvas");
  shade.width = shade.height = N;
  const sctx = shade.getContext("2d");
  const image = sctx.createImageData(N, N);
  const px = image.data;
  let showSteep = true;

  // Colour by height: low meadow, upland, bare rock, pale peaks.
  const STOPS = [[-30, 62, 70, 56], [0, 90, 100, 72], [60, 108, 110, 82], [200, 126, 119, 98], [450, 148, 144, 136], [900, 205, 203, 197]];
  function base(h) {
    let k = 0;
    while (k < STOPS.length - 2 && h > STOPS[k + 1][0]) k++;
    const a = STOPS[k], b = STOPS[k + 1], t = Math.max(0, Math.min(1, (h - a[0]) / (b[0] - a[0])));
    return [a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t, a[3] + (b[3] - a[3]) * t];
  }
  // Forest: the colour of its mix of trees, as dark as it is dense.
  const TREE_COLOURS = { pine: [30, 48, 38], broadleaf: [62, 76, 38], alder: [46, 66, 42], deadTree: [84, 76, 64], bush: [64, 74, 44] };
  const mixColours = [];
  function mixColour(m) {
    if (mixColours[m]) return mixColours[m];
    const mix = (G.map.mixes || [])[m] || { pine: 1 };
    let r = 0, g = 0, b = 0, total = 0;
    Object.keys(mix).forEach(function (k) {
      const c = TREE_COLOURS[k] || TREE_COLOURS.pine, w = mix[k];
      r += c[0] * w; g += c[1] * w; b += c[2] * w; total += w;
    });
    return (mixColours[m] = [r / total, g / total, b / total]);
  }
  const steepTan = function () { return Math.tan(Game.CONFIG.maxSlope * Math.PI / 180); };

  function update(box) {
    const b = box || [0, 0, N - 1, N - 1], tan = steepTan();
    const i0 = Math.max(0, b[0] - 1), j0 = Math.max(0, b[1] - 1), i1 = Math.min(N - 1, b[2] + 1), j1 = Math.min(N - 1, b[3] + 1);
    for (let j = j0; j <= j1; j++) {
      for (let i = i0; i <= i1; i++) {
        const h = G.at(i, j), e = G.at(i + 1, j), w = G.at(i - 1, j), s = G.at(i, j + 1), n = G.at(i, j - 1);
        const gx = (e - w) / (2 * CELL), gz = (s - n) / (2 * CELL);
        const c = base(h);
        // Light from the north-west, like an old relief map.
        let k = 1 + (-gx - gz) * 0.55;
        k = k < 0.45 ? 0.45 : k > 1.4 ? 1.4 : k;
        if (Math.floor(h / 10) !== Math.floor(e / 10) || Math.floor(h / 10) !== Math.floor(s / 10)) {
          k *= Math.floor(h / 50) !== Math.floor(e / 50) || Math.floor(h / 50) !== Math.floor(s / 50) ? 0.72 : 0.86;
        }
        let r = c[0] * k, g = c[1] * k, bl = c[2] * k;
        const f = G.forest[j * N + i];
        if (f) {
          const t = Math.min(0.85, 0.25 + f / 200), m = mixColour(G.mix[j * N + i]), lit = 0.75 + k * 0.25;
          r = r * (1 - t) + m[0] * lit * t; g = g * (1 - t) + m[1] * lit * t; bl = bl * (1 - t) + m[2] * lit * t;
        }
        if (showSteep && Math.hypot(gx, gz) > tan) { r = r * 0.45 + 180 * 0.55; g = g * 0.45 + 62 * 0.55; bl = bl * 0.45 + 48 * 0.55; }
        const o = (j * N + i) * 4;
        px[o] = r; px[o + 1] = g; px[o + 2] = bl; px[o + 3] = 255;
      }
    }
    sctx.putImageData(image, 0, 0, i0, j0, i1 - i0 + 1, j1 - j0 + 1);
  }

  // ---- Camera -------------------------------------------------------
  const camera = { x: 0, z: 0, scale: 0.1 };
  let W = 0, H = 0, dpr = 1;
  function resize() {
    dpr = window.devicePixelRatio || 1;
    W = window.innerWidth; H = window.innerHeight;
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
  }
  function toWorld(sx, sy) { return [camera.x + (sx - W / 2) / camera.scale, camera.z + (sy - H / 2) / camera.scale]; }
  function toScreen(x, z) { return [(x - camera.x) * camera.scale + W / 2, (z - camera.z) * camera.scale + H / 2]; }
  function fit() {
    const size = G.map.size;
    camera.x = 0; camera.z = 0;
    camera.scale = Math.min(W - 480, H - 80) / size;
  }

  // ---- Drawing ------------------------------------------------------
  function draw(overlay) {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = "#1b1c1a";
    ctx.fillRect(0, 0, W, H);
    // The ground: hard pixels up close, smooth when shrunk.
    ctx.imageSmoothingEnabled = camera.scale < 1 / CELL;
    const o = toScreen(grid.x - CELL / 2, grid.z - CELL / 2);
    ctx.drawImage(shade, o[0], o[1], N * CELL * camera.scale, N * CELL * camera.scale);

    // Grid: 1 km regions always, 100 m squares close up.
    const lines = function (step, alpha) {
      ctx.strokeStyle = "rgba(0,0,0," + alpha + ")";
      ctx.lineWidth = 1;
      ctx.beginPath();
      const half = G.map.size / 2;
      for (let v = -half; v <= half; v += step) {
        const a = toScreen(v, -half), b = toScreen(v, half), c = toScreen(-half, v), d = toScreen(half, v);
        ctx.moveTo(Math.round(a[0]) + 0.5, a[1]); ctx.lineTo(Math.round(b[0]) + 0.5, b[1]);
        ctx.moveTo(c[0], Math.round(c[1]) + 0.5); ctx.lineTo(d[0], Math.round(d[1]) + 0.5);
      }
      ctx.stroke();
    };
    if (camera.scale > 0.35) lines(100, Math.min(0.18, (camera.scale - 0.35) * 0.3));
    lines(1000, 0.35);

    // The spawn.
    // The start: a triangle pointing the way you face.
    const spawn = (overlay && overlay.spawn) || G.map.spawn, sp = toScreen(spawn.x, spawn.z);
    ctx.save(); ctx.translate(sp[0], sp[1]); ctx.rotate(-(spawn.yaw || 0));
    ctx.fillStyle = "#fff"; ctx.strokeStyle = "#000"; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(0, -9); ctx.lineTo(6, 6); ctx.lineTo(0, 3); ctx.lineTo(-6, 6); ctx.closePath();
    ctx.stroke(); ctx.fill();
    ctx.restore();

    drawContent(overlay || {});
    if (Game.editor.notesShown) drawNotes();

    if (overlay && overlay.line && overlay.line.points.length) {
      const l = overlay.line;
      ctx.strokeStyle = "#fff"; ctx.lineWidth = 2; ctx.setLineDash([6, 4]);
      ctx.beginPath();
      l.points.forEach(function (p, i) { const s = toScreen(p[0], p[1]); if (i) ctx.lineTo(s[0], s[1]); else ctx.moveTo(s[0], s[1]); });
      if (l.closed) ctx.closePath();
      ctx.stroke(); ctx.setLineDash([]);
      l.points.forEach(function (p) { const s = toScreen(p[0], p[1]); ctx.fillStyle = "#fff"; ctx.fillRect(s[0] - 2, s[1] - 2, 4, 4); });
    }
    if (overlay && overlay.lasso && overlay.lasso.length > 1) {
      ctx.strokeStyle = Game.notes.COLORS.you; ctx.lineWidth = 2; ctx.setLineDash([5, 4]);
      ctx.beginPath();
      overlay.lasso.forEach(function (p, i) { const s = toScreen(p[0], p[1]); if (i) ctx.lineTo(s[0], s[1]); else ctx.moveTo(s[0], s[1]); });
      ctx.stroke(); ctx.setLineDash([]);
    }
    if (overlay && overlay.brush) {
      const b = overlay.brush, c = toScreen(b.x, b.z), r = Math.max(2, b.size * camera.scale);
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = "rgba(0,0,0,0.7)";
      ctx.beginPath(); ctx.arc(c[0], c[1], r + 1, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = "rgba(255,255,255,0.9)";
      ctx.beginPath(); ctx.arc(c[0], c[1], r, 0, Math.PI * 2); ctx.stroke();
    }
  }

  // ---- What stands on the map ----------------------------------------
  const WATER = "rgba(64, 84, 92, 0.9)";
  function path(points, closed) {
    ctx.beginPath();
    points.forEach(function (p, i) { const s = toScreen(p[0], p[1]); if (i) ctx.lineTo(s[0], s[1]); else ctx.moveTo(s[0], s[1]); });
    if (closed) ctx.closePath();
  }
  function smooth(points) { return points.length > 2 ? Game.land.smoothLine(points) : points; }
  const smoothed = new WeakMap(); // points -> smooth line, worked out once
  function line(points) {
    let l = smoothed.get(points);
    if (!l) smoothed.set(points, l = smooth(points));
    return l;
  }
  function drawContent(overlay) {
    const map = G.map, k = camera.scale, sel = overlay.selected && overlay.selected.item;
    ctx.lineJoin = ctx.lineCap = "round";
    (map.waters || []).forEach(function (w) {
      if (w.kind === "lake") {
        path(w.points, true);
        ctx.fillStyle = WATER; ctx.fill();
        ctx.strokeStyle = "rgba(20, 28, 30, 0.6)"; ctx.lineWidth = 1; ctx.stroke();
      } else if (w.kind === "river") {
        path(line(w.points));
        ctx.strokeStyle = WATER; ctx.lineWidth = Math.max(2, w.width * k); ctx.stroke();
      }
    });
    (map.paths || []).forEach(function (p) {
      path(line(p.points));
      ctx.strokeStyle = p.kind === "road" ? "rgba(146, 122, 88, 0.95)" : "rgba(160, 140, 104, 0.85)";
      ctx.lineWidth = Math.max(p.kind === "road" ? 2 : 1.2, p.width * k);
      ctx.stroke();
    });
    (map.objects || []).forEach(function (o) {
      const s = toScreen(o.x, o.z), def = Game.models[o.type], r = Math.max(2.5, (def && def.tree ? 2 : 4) * k);
      ctx.save(); ctx.translate(s[0], s[1]); ctx.rotate(-(o.rotY || 0));
      ctx.fillStyle = def && def.tree ? "rgba(28, 44, 34, 0.95)" : "rgba(40, 34, 28, 0.95)";
      ctx.strokeStyle = "rgba(230, 222, 200, 0.85)"; ctx.lineWidth = 1;
      ctx.fillRect(-r, -r, r * 2, r * 2); ctx.strokeRect(-r, -r, r * 2, r * 2);
      ctx.restore();
      if (k > 1.5 && def) label(def.label || o.type, s[0], s[1] + r + 9, "rgba(240,236,224,0.85)");
    });
    // Carts: the wagon (about 1.6 x 3 m), a line out to the horse in
    // front, the way it faces.
    (map.wagons || []).forEach(function (c) {
      const s = toScreen(c.x, c.z), m = Math.max(k, 2.2);
      ctx.save(); ctx.translate(s[0], s[1]); ctx.rotate(-(c.rotY || 0));
      ctx.fillStyle = "#8a5a32"; ctx.strokeStyle = "#000"; ctx.lineWidth = 1.5;
      ctx.fillRect(-0.8 * m, -1.5 * m, 1.6 * m, 3 * m); ctx.strokeRect(-0.8 * m, -1.5 * m, 1.6 * m, 3 * m);
      ctx.strokeStyle = "#e6d8b8"; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(0, 1.5 * m); ctx.lineTo(0, 4 * m); ctx.stroke();
      ctx.restore();
      if (k > 0.4) label("Cart", s[0], s[1] - 3 * m - 8, "#e6d8b8");
    });
    (map.people || []).forEach(function (p) {
      const s = toScreen(p.x, p.z);
      ctx.fillStyle = "#d9b38c"; ctx.strokeStyle = "#000"; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(s[0], s[1], 5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      if (k > 0.4) label(p.name, s[0], s[1] - 12, "#f0e2cf");
    });
    if (sel) drawSelected(overlay.selected);
  }
  function label(text, x, y, color) {
    ctx.font = "11px system-ui, sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillStyle = "rgba(0,0,0,0.6)";
    const w = ctx.measureText(text).width + 8;
    ctx.fillRect(x - w / 2, y - 8, w, 16);
    ctx.fillStyle = color; ctx.fillText(text, x, y + 0.5);
  }
  function drawSelected(sel) {
    const it = sel.item;
    ctx.strokeStyle = "#fff"; ctx.lineWidth = 2; ctx.setLineDash([5, 4]);
    if (it.points) {
      path(sel.kind === "water" && it.kind === "lake" ? it.points : line(it.points), it.kind === "lake");
      ctx.stroke(); ctx.setLineDash([]);
      // Handles on the points (roads can be reshaped by them).
      it.points.forEach(function (p) {
        const s = toScreen(p[0], p[1]);
        ctx.fillStyle = "#fff"; ctx.strokeStyle = "#000"; ctx.lineWidth = 1;
        ctx.fillRect(s[0] - 3.5, s[1] - 3.5, 7, 7); ctx.strokeRect(s[0] - 3.5, s[1] - 3.5, 7, 7);
      });
    } else {
      const s = toScreen(it.x, it.z);
      ctx.beginPath(); ctx.arc(s[0], s[1], Math.max(10, 8 * camera.scale), 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);
    }
  }

  function drawNotes() {
    const sel = Game.notes.selected;
    Game.notes.list.forEach(function (n) {
      const done = n.status === "done", color = done ? "#9a9a92" : Game.notes.COLORS[n.by];
      ctx.beginPath();
      if (n.area.points) {
        n.area.points.forEach(function (p, i) { const s = toScreen(p[0], p[1]); if (i) ctx.lineTo(s[0], s[1]); else ctx.moveTo(s[0], s[1]); });
        ctx.closePath();
      } else {
        const c = toScreen(n.area.x, n.area.z);
        ctx.arc(c[0], c[1], Math.max(6, n.area.radius * camera.scale), 0, Math.PI * 2);
      }
      ctx.globalAlpha = done ? 0.06 : n === sel ? 0.22 : 0.13;
      ctx.fillStyle = color; ctx.fill();
      ctx.globalAlpha = done ? 0.5 : 1;
      ctx.lineWidth = n === sel ? 3 : 1.6;
      ctx.setLineDash(done ? [4, 4] : []);
      ctx.strokeStyle = "rgba(0,0,0,0.5)"; ctx.stroke();
      ctx.lineWidth = n === sel ? 2 : 1;
      ctx.strokeStyle = color; ctx.stroke();
      ctx.setLineDash([]);
      // The number, in a little dark disc.
      const c = Game.notes.centreOf(n), s = toScreen(c[0], c[1]), label = String(Game.notes.numberOf(n));
      ctx.globalAlpha = done ? 0.55 : 1;
      ctx.fillStyle = "rgba(0,0,0,0.7)";
      ctx.beginPath(); ctx.arc(s[0], s[1], 9, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = color; ctx.font = "bold 11px system-ui, sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
      ctx.fillText(label, s[0], s[1] + 0.5);
      ctx.globalAlpha = 1;
    });
  }

  resize();
  fit();
  update(null);
  window.addEventListener("resize", function () { resize(); Game.editor.redraw(); });

  Game.view = {
    canvas: canvas, camera: camera,
    get width() { return W; }, get height() { return H; },
    toWorld: toWorld, toScreen: toScreen, fit: fit,
    update: update, draw: draw,
    mixesChanged: function () { mixColours.length = 0; },
    get showSteep() { return showSteep; },
    set showSteep(v) { showSteep = v; update(null); },
  };
})();
