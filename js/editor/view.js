// ------------------------------------------------------------------
// The world map as you see it in the editor: one pixel for every 4 m
// grid point, shaded like a relief map, with contour lines every 10 m
// and ground too steep to walk up in red. Notes, the brush and the
// spawn are drawn over it.
//
//   Game.view.camera          { x, z, scale } (scale: pixels a metre)
//   Game.view.toWorld(px, py) / toScreen(x, z)
//   Game.view.update(box)     reshade grid points i0, j0 .. i1, j1
//   Game.view.draw(overlay)   overlay: { brush, lasso }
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
    const sp = toScreen(G.map.spawn.x, G.map.spawn.z);
    ctx.fillStyle = "#fff"; ctx.strokeStyle = "#000"; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(sp[0], sp[1] - 7); ctx.lineTo(sp[0] + 5, sp[1] + 5); ctx.lineTo(sp[0] - 5, sp[1] + 5); ctx.closePath();
    ctx.stroke(); ctx.fill();

    if (Game.editor.notesShown) drawNotes();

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
    get showSteep() { return showSteep; },
    set showSteep(v) { showSteep = v; update(null); },
  };
})();
