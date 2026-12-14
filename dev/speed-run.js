// ------------------------------------------------------------------
// The speed run: plays a map by itself and times every frame.
//   index.html?map=test-forest&speedrun
//
// At each of the map's stops the player arrives, looks all the way
// round, then runs 75 m in a straight line, through anything, which
// always crosses into new squares. One frame is one step of the game,
// the drawing, and waiting until the graphics card has finished.
//
// A map passes when no frame takes longer than LIMIT, and going round
// the stops again leaves nothing more in memory.
// Arriving out of nowhere is timed but does not count.
// ------------------------------------------------------------------
(function () {
  "use strict";
  const LIMIT = 8, DT = 1 / 60, LOOK = 120, RUN = 750;

  const panel = document.createElement("pre");
  panel.style.cssText = "position:fixed;left:8px;top:8px;z-index:99;margin:0;padding:10px;background:#000c;color:#d8c9a3;font:12px/1.5 monospace";
  document.body.appendChild(panel);

  let renderer, gl, stops, tasks;
  const pixel = new Uint8Array(4), results = [];

  function frame(x, z, yaw) {
    const start = performance.now();
    Game.player.setView(x, z, yaw, -0.03);
    Game.step(DT);
    renderer.info.reset();
    Game.screen.render(Game.scene, Game.camera, Game.held);
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel); // waits for the card
    return performance.now() - start;
  }

  // The number of things in memory, once everything has settled.
  function inMemory() { return renderer.info.memory.geometries + renderer.info.memory.textures; }

  function measure(row, name, frames, at) {
    const list = [];
    let calls = 0, triangles = 0;
    return function () {
      const p = at(list.length);
      list.push(frame(p[0], p[1], p[2]));
      calls = Math.max(calls, renderer.info.render.calls);
      triangles = Math.max(triangles, renderer.info.render.triangles);
      if (list.length < frames) return true;
      const sorted = list.slice().sort(function (a, b) { return a - b; });
      row[name] = {
        average: list.reduce(function (a, b) { return a + b; }) / list.length,
        worst: sorted[sorted.length - 1],
        slow: list.filter(function (ms) { return ms > LIMIT; }).length, frames: list.length,
        calls: calls, triangles: triangles,
      };
      return false;
    };
  }

  function begin() {
    renderer = Game.screen.renderer;
    renderer.info.autoReset = false;
    gl = renderer.getContext();
    const test = Game.map.test || {};
    stops = test.stops || [{ name: "start", x: Game.land.spawn.x, z: Game.land.spawn.z, yaw: Game.land.spawn.yaw }];
    Game.time.setHour(13);
    Game.time.setStopped(true);
    Game.time.setClear(4000);
    Game.player.start({ skipPointerLock: true });
    tasks = [];
    stops.forEach(function (s) {
      const row = { stop: s.name };
      results.push(row);
      tasks.push(
        function () { row.arrive = frame(s.x, s.z, s.yaw); frame(s.x, s.z, s.yaw); return false; },
        measure(row, "look", LOOK, function (i) { return [s.x, s.z, s.yaw + i / LOOK * Math.PI * 2]; }),
        measure(row, "run", RUN, function (i) {
          const d = i * DT * 6;
          return [s.x - Math.sin(s.yaw) * d, s.z - Math.cos(s.yaw) * d, s.yaw];
        }));
    });
    // Memory: go round all the stops twice more, the same way, and
    // compare. Nothing is new any more, so nothing may be added.
    function visit(s) {
      for (let i = 0; i <= 12; i++) frame(s.x, s.z, s.yaw + i / 12 * Math.PI * 2);
    }
    const tour = stops.slice(1).concat(stops[0]);
    ["before", "after"].forEach(function (when) {
      tour.forEach(function (s) { tasks.push(function () { visit(s); return false; }); });
      tasks.push(function () { stops[when] = inMemory(); return false; });
    });
  }

  function ms(v) { return v.toFixed(1).padStart(7); }
  function show(done) {
    const lines = [Game.map.name + (done ? "" : "  (running...)"), "",
      "stop".padEnd(26) + " arrive   look:avg  worst    run:avg  worst  slow frames   draws  triangles"];
    let slow = 0;
    results.forEach(function (r) {
      if (!r.run) return;
      slow += r.look.slow + r.run.slow;
      lines.push(r.stop.padEnd(26) + ms(r.arrive) + "  " + ms(r.look.average) + ms(r.look.worst) + "    " +
        ms(r.run.average) + ms(r.run.worst) + String(r.look.slow + r.run.slow).padStart(9) + "/" + (r.look.frames + r.run.frames) +
        String(Math.max(r.look.calls, r.run.calls)).padStart(8) + String(Math.max(r.look.triangles, r.run.triangles)).padStart(11));
    });
    if (done) {
      const leak = stops.length > 1 ? stops.after - stops.before : 0;
      const pass = !slow && leak <= 0;
      lines.push("", "left in memory after another round: " + (leak > 0 ? "+" : "") + leak + " items",
        pass ? "PASS: no frame over " + LIMIT + " ms" : "FAIL: " + slow + " frames over " + LIMIT + " ms" + (leak > 0 ? ", memory grows" : ""));
      window.__speedRun = { map: Game.map.name, limit: LIMIT, pass: pass, slow: slow, leak: leak, stops: results, text: lines.join("\n") };
    }
    panel.textContent = lines.join("\n");
  }

  let warm = 0;
  Game.takeover = function () {
    if (!tasks) begin();
    if (warm++ < 30) { frame(stops[0].x, stops[0].z, stops[0].yaw); if (warm === 1) show(); return; }
    const until = performance.now() + 60;
    while (tasks.length && performance.now() < until) {
      if (!tasks[0]()) { tasks.shift(); show(!tasks.length); }
    }
    if (!tasks.length) Game.takeover = function () {};
  };
})();
