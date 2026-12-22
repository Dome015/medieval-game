// ------------------------------------------------------------------
// The speed run: plays a map by itself and times every frame.
//   index.html?map=test-forest&speedrun
//
// At each of the map's stops the player arrives, looks all the way
// round, then runs 75 m in a straight line, through anything, which
// always crosses into new squares. One frame is one step of the game,
// the drawing, and waiting until the graphics card has finished.
//
// All of it is done TIMES times over, and the middle time of every
// frame counts: a frame that is slow because of the game is slow each
// time, one that is slow because another program is busy is not.
//
// A map passes when no frame takes longer than LIMIT, the land is
// always finished before one gets there, and going round the stops
// again leaves nothing more in memory.
// Arriving out of nowhere is timed but does not count.
//
// &speedrun=quick: a short look, once over, that only fails on frames
// past 16 ms (under 60 a second). For checking other work as it goes.
// ------------------------------------------------------------------
(function () {
  "use strict";
  const QUICK = new URLSearchParams(location.search).get("speedrun") === "quick";
  const LIMIT = QUICK ? 16 : 8, DT = 1 / 60, LOOK = QUICK ? 60 : 120, RUN = QUICK ? 200 : 750, TIMES = QUICK ? 1 : 3;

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
    let list = [], calls = 0, triangles = 0;
    const all = [];
    return function () {
      const p = at(list.length);
      list.push(frame(p[0], p[1], p[2]));
      if (Game.ground.late) row.late = (row.late || 0) + 1;
      calls = Math.max(calls, renderer.info.render.calls);
      triangles = Math.max(triangles, renderer.info.render.triangles);
      if (list.length < frames) return true;
      all.push(list);
      if (all.length < TIMES) {
        list = [];
        // Arrive from far away again, so that everything is new again.
        frame(at(0)[0] + 3000, at(0)[1] + 3000, 0);
        frame(at(0)[0], at(0)[1], at(0)[2]);
        frame(at(0)[0], at(0)[1], at(0)[2]);
        return true;
      }
      const raw = all.map(function (l) { return Math.max.apply(null, l); });
      list = list.map(function (_, i) {
        return all.map(function (l) { return l[i]; }).sort(function (a, b) { return a - b; })[TIMES >> 1];
      });
      const sorted = list.slice().sort(function (a, b) { return a - b; });
      row[name] = {
        average: list.reduce(function (a, b) { return a + b; }) / list.length,
        worst: sorted[sorted.length - 1], raw: raw,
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
    // Memory: go round all the stops three times more, the same way,
    // and compare the last two. Nothing is new any more, so nothing may be added.
    function visit(s) {
      for (let i = 0; i <= 12; i++) frame(s.x, s.z, s.yaw + i / 12 * Math.PI * 2);
    }
    const tour = stops.slice(1).concat(stops[0]);
    ["settle", "before", "after"].forEach(function (when) {
      tour.forEach(function (s) { tasks.push(function () { visit(s); return false; }); });
      tasks.push(function () { stops[when] = inMemory(); return false; });
    });
  }

  function ms(v) { return v.toFixed(1).padStart(7); }
  function show(done) {
    const lines = [Game.map.name + (done ? "" : "  (running...)"), "",
      "stop".padEnd(26) + " arrive   look:avg  worst    run:avg  worst  slow frames  late   draws  triangles"];
    let slow = 0, late = 0;
    results.forEach(function (r) {
      if (!r.run) return;
      slow += r.look.slow + r.run.slow;
      late += r.late || 0;
      lines.push(r.stop.padEnd(26) + ms(r.arrive) + "  " + ms(r.look.average) + ms(r.look.worst) + "    " +
        ms(r.run.average) + ms(r.run.worst) + String(r.look.slow + r.run.slow).padStart(9) + "/" + (r.look.frames + r.run.frames) + String(r.late || 0).padStart(6) +
        String(Math.max(r.look.calls, r.run.calls)).padStart(8) + String(Math.max(r.look.triangles, r.run.triangles)).padStart(11));
    });
    if (done) {
      const leak = stops.length > 1 ? stops.after - stops.before : 0;
      const pass = !slow && !late && leak <= 0;
      lines.push("", "left in memory after another round: " + (leak > 0 ? "+" : "") + leak + " items",
        pass ? "PASS: no frame over " + LIMIT + " ms" : "FAIL: " + slow + " frames over " + LIMIT + " ms" + (late ? ", land too late" : "") + (leak > 0 ? ", memory grows" : ""));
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
