// ------------------------------------------------------------------
// Debug mode, for playtesting: O or F3 turns it on and off, and it
// stays as it was over reloads. Game.debug.shown says whether it is on;
// in the open pack it adds an item's internals to its tooltip
// (js/inventory-ui.js). Here, the readout at the top left:
//
//   frames      per second, the average and worst time between them,
//               and how much of that the game itself spent
//   drawing     draw calls and triangles of the last frame (the scene
//               and the screen pass together), what the graphics card
//               holds, and the page's memory where the browser says
//   player      where, which way, how fast, walking or on the cart
//   world       squares of 64 m kept (built, with tree models and
//               grass), ground tiles (still building), building jobs
//               waiting, and tiles needed before they were ready
//
// js/main.js calls Game.debug.begin() and .end() around each frame.
// ------------------------------------------------------------------
(function () {
  "use strict";

  const EVERY = 0.25; // s between updates of the text
  let shown = false, panel = null, lines = [];
  try { shown = localStorage.getItem("debug") === "1"; } catch (e) { /* no storage */ }

  let last = 0, start = 0, sum = 0, count = 0, worst = 0, work = 0, sinceText = 0;
  let calls = 0, triangles = 0, moved = { x: NaN, z: NaN, t: 0, speed: 0 };

  function renderer() { return Game.screen && Game.screen.renderer; }

  function show(on) {
    shown = on;
    try { localStorage.setItem("debug", on ? "1" : "0"); } catch (e) { /* no storage */ }
    const r = renderer();
    if (r) r.info.autoReset = !on; // on: count both passes of a frame
    if (!panel) {
      panel = document.createElement("div");
      panel.id = "debug";
      document.body.appendChild(panel);
    }
    panel.classList.toggle("hidden", !on);
    sum = count = worst = work = 0;
  }

  window.addEventListener("keydown", function (e) {
    if (/INPUT|TEXTAREA/.test(e.target.tagName) || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.code === "KeyO" || e.code === "F3") {
      e.preventDefault();
      show(!shown);
    }
  });

  const COMPASS = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];
  const look = new THREE.Vector3();
  function f(v, d) { return v.toFixed(d === undefined ? 1 : d); }
  function thousands(v) { return v >= 1e6 ? f(v / 1e6, 2) + "M" : v >= 1e4 ? Math.round(v / 1e3) + "k" : String(v); }

  function text() {
    const r = renderer(), p = Game.player.position, land = Game.land;
    Game.camera.getWorldDirection(look);
    // Heading as on a map: north is -z, east +x.
    const deg = (Math.atan2(look.x, -look.z) * 180 / Math.PI + 360) % 360;
    let squares = 0, built = 0, detail = 0;
    Game.world.loaded.forEach(function (s) { squares++; if (s.ready) built++; if (s.detail) detail++; });
    let tiles = 0, building = 0;
    Game.ground.tiles.forEach(function (t) { tiles++; if (!t.ready) building++; });
    const memory = performance.memory ? "  heap " + Math.round(performance.memory.usedJSHeapSize / 1048576) + " MB" : "";
    const size = Game.screen.material.uniforms.uSize.value; // the low-res picture
    const fps = sum ? count / sum : 0;
    const n = Math.max(count, 1);
    return [
      "FPS " + Math.round(fps) + "  " + f(sum / n * 1000) + " ms (worst " + f(worst * 1000) + ")",
      "game " + f(work / n) + " ms  draws " + calls + "  tris " + thousands(triangles),
      "geos " + r.info.memory.geometries + "  tex " + r.info.memory.textures + memory,
      "x " + f(p.x) + "  y " + f(Game.camera.position.y) + "  z " + f(p.z),
      "facing " + Math.round(deg) + " " + COMPASS[Math.round(deg / 45) % 8] + "  " + f(moved.speed) + " m/s  " +
        (Game.player.riding ? "cart" : Game.player.paused ? "paused" : "walking"),
      "square " + land.squareOf(p.x) + ", " + land.squareOf(p.z) + "  ground " + f(Game.world.heightAt(p.x, p.z)),
      "squares " + squares + " (built " + built + ", detail " + detail + ")",
      "tiles " + tiles + " (building " + building + ")",
      "jobs " + Game.jobs.waiting + "  late " + Game.ground.late,
      (Game.map && Game.map.name || "") + "  " + size.x + "×" + size.y,
    ];
  }

  Game.debug = {
    get shown() { return shown; },
    begin: function () {
      start = performance.now();
    },
    end: function () {
      if (!shown) return;
      const now = performance.now(), r = renderer();
      const gap = last ? (now - last) / 1000 : 0;
      last = now;
      if (r) {
        calls = r.info.render.calls;
        triangles = r.info.render.triangles;
        r.info.autoReset = false;
        r.info.reset();
      }
      if (!gap || gap > 1) return; // a pause, or the tab hidden
      sum += gap; count++; worst = Math.max(worst, gap); work += now - start;
      // Speed over the last quarter second, flat.
      const p = Game.player.position;
      moved.t += gap;
      sinceText += gap;
      if (sinceText < EVERY) return;
      moved.speed = isNaN(moved.x) ? 0 : Math.hypot(p.x - moved.x, p.z - moved.z) / moved.t;
      moved.x = p.x; moved.z = p.z; moved.t = 0;
      sinceText = 0;
      const next = text();
      while (panel.children.length < next.length) {
        const line = document.createElement("div");
        line.dataset.px = "1";
        panel.appendChild(line);
      }
      next.forEach(function (t, i) { if (t !== lines[i]) Game.pixelText(panel.children[i], t); });
      lines = next;
      sum = count = worst = work = 0;
    },
    show: show,
  };

  if (shown) window.addEventListener("load", function () { show(true); });
})();
