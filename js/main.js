// ------------------------------------------------------------------
// Entry point: builds the world and runs the game loop.
//   1 / 2 / 3  internal resolution      P  save a screenshot
//   M  sound on / off                   F  fullscreen
// ?view=village (see VIEWS) starts at a fixed spot, &time=21.5 stops
// the clock at that hour, &weather=rain sets the weather. Handy for
// quick visual checks.
// ------------------------------------------------------------------
(function () {
  "use strict";

  const cfg = Game.CONFIG;
  const query = new URLSearchParams(window.location.search);
  const canvas = document.getElementById("game");
  const screen = Game.createScreen(canvas, true);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(cfg.fov, 1, 0.15, cfg.viewDistance);

  // ?map=name picks a map; without it, the world (the map editor.html
  // saves). Arriving from the village editor's Playtest, the location
  // being edited takes the place of the prototype's bundled one.
  const fallback = query.has("playtest") ? Game.maps.prototype : Game.maps.world || Game.maps.prototype;
  let map = (query.has("map") && Game.maps[query.get("map")]) || fallback;
  if (query.has("playtest")) {
    try {
      const saved = Game.upgradeLocation(JSON.parse(localStorage.getItem("ps1-editor-map")));
      if (saved) map = Object.assign({}, map, { locations: [{ id: "village", x: 0, z: 0, content: saved }] });
    } catch (e) { /* fall back to the bundled map */ }
  }

  // For the console and automation.
  Game.screen = screen;
  Game.scene = scene;
  Game.camera = camera;
  Game.map = map;

  Game.world.build(scene, map, screen.renderer);
  Game.wagons.build(scene);
  Game.people.build(scene);
  Game.weather.build(scene);
  Game.weather.set(Game.weather.KINDS.indexOf(query.get("weather")) >= 0 ? query.get("weather") : cfg.startWeather, true);
  Game.player.init(camera, canvas);
  Game.time.init();
  Game.palette.init();
  Game.drops.build(scene);
  // Without word from the map, a lantern to put in a hand after dark.
  Game.inventory.fill(map.inventory || { quick: [null, "lantern"] });
  Game.pack.init();
  Game.held.build();

  let mode = cfg.defaultResolutionMode;
  function resize() {
    camera.aspect = screen.resize(cfg.resolutionModes[mode].height);
    camera.updateProjectionMatrix();
  }
  window.addEventListener("resize", resize);
  resize();
  Game.setResolution = function (index) {
    mode = index;
    resize();
    Game.toast("Resolution: " + cfg.resolutionModes[mode].name);
  };

  // Saves the picture, without the interface, as a PNG. The canvas can
  // only be read right after drawing, so the next frame does the work.
  let screenshotWanted = false;
  Game.takeScreenshot = function () { screenshotWanted = true; };
  function saveScreenshot() {
    screenshotWanted = false;
    Game.sound.play("shutter", 0.4);
    const now = new Date();
    const local = new Date(now - now.getTimezoneOffset() * 60000);
    const stamp = local.toISOString().slice(0, 19).replace("T", "-").replace(/:/g, "");
    // At the size it has on screen.
    const large = document.createElement("canvas"), pen = large.getContext("2d");
    large.width = screen.size[0];
    large.height = screen.size[1];
    pen.imageSmoothingEnabled = false;
    pen.drawImage(canvas, 0, 0, canvas.width * screen.enlarged, canvas.height * screen.enlarged);
    large.toBlob(function (blob) {
      if (!blob) { Game.toast("Screenshot failed"); return; }
      const link = document.createElement("a");
      link.href = URL.createObjectURL(blob);
      link.download = "village-" + stamp + ".png";
      link.click();
      setTimeout(function () { URL.revokeObjectURL(link.href); }, 10000);
      Game.toast("Screenshot saved");
    }, "image/png");
  }

  // The whole screen: no tabs, address bar or window frame. Browsers
  // only allow it right after a key press or click.
  //
  // Esc pauses, so it must not also leave fullscreen: where the browser
  // lets a page have the Esc key (Chrome, Edge, Brave...), one press
  // pauses and two quick presses leave. Elsewhere Esc leaves as usual.
  const page = document.documentElement;
  const fullscreenButton = document.getElementById("fullscreen-btn");
  Game.toggleFullscreen = function () {
    if (!page.requestFullscreen) { Game.toast("Fullscreen isn't available here"); return; }
    const change = document.fullscreenElement
      ? document.exitFullscreen() : page.requestFullscreen({ navigationUI: "hide" });
    if (change) {
      change.then(function () {
        if (document.fullscreenElement && navigator.keyboard && navigator.keyboard.lock) {
          navigator.keyboard.lock(["Escape"]).catch(function () {});
        }
      }, function () { Game.toast("The browser refused fullscreen"); });
    }
  };
  let lastEscape = 0;
  document.addEventListener("keydown", function (e) {
    if (e.code !== "Escape" || e.repeat || !document.fullscreenElement) return;
    const now = performance.now();
    if (now - lastEscape < 500) {
      lastEscape = 0;
      document.exitFullscreen().catch(function () {});
    } else {
      lastEscape = now;
      if (document.pointerLockElement) document.exitPointerLock(); // pauses
      Game.toast("Esc again quickly: leave fullscreen");
    }
  });
  fullscreenButton.classList.toggle("hidden", !page.requestFullscreen);
  fullscreenButton.addEventListener("click", function () {
    fullscreenButton.blur(); // or the next Space would press it again
    Game.toggleFullscreen();
  });
  document.addEventListener("fullscreenchange", function () {
    if (!document.fullscreenElement && navigator.keyboard && navigator.keyboard.unlock) navigator.keyboard.unlock();
    Game.pixelText(fullscreenButton, document.fullscreenElement ? "Leave fullscreen" : "Fullscreen");
  });

  window.addEventListener("keydown", function (e) {
    if (/INPUT|TEXTAREA/.test(e.target.tagName)) return;
    if (/^Digit[123]$/.test(e.code)) Game.setResolution(Number(e.code.slice(-1)) - 1);
    else if (e.code === "KeyP" && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey) {
      Game.takeScreenshot();
    } else if (e.code === "KeyM" && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey) {
      Game.sound.toggle();
    } else if (e.code === "KeyF" && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey) {
      Game.toggleFullscreen();
    }
  });

  const VIEWS = {
    spawn: null,
    village: { x: 1.5, z: -17, yaw: 0.12, pitch: -0.03 },
    pond: { x: 8.5, z: 10.5, yaw: -0.85, pitch: -0.06 },
    forest: { x: -13, z: 20, yaw: 0.75, pitch: 0.02 },
    chapel: { x: -12.5, z: -30, yaw: 0.35, pitch: 0.16 },
    camp: { x: -19.5, z: 4.5, yaw: 1.15, pitch: -0.04 },
    tower: { x: -27, z: -13.5, yaw: 0.28, pitch: 0.18 },
    field: { x: 12.5, z: 15.5, yaw: -2.31, pitch: -0.03 },
  };
  const time = parseFloat(query.get("time"));
  if (!isNaN(time)) {
    Game.time.setHour(time);
    Game.time.setStopped(true);
  }
  // &at=x,z[,yaw] starts there: the editor's "play from here".
  const at = (query.get("at") || "").split(",").map(Number);
  if (at.length >= 2 && at.every(isFinite)) {
    Game.player.setView(at[0], at[1], at[2] || 0, -0.03);
    Game.player.start({ skipPointerLock: true });
  }
  const view = query.get("view");
  if (view in VIEWS) {
    const v = map.name === "prototype" ? VIEWS[view] : null;
    if (v) Game.player.setView(v.x, v.z, v.yaw, v.pitch);
    Game.player.start({ skipPointerLock: true });
  }

  const samples = new THREE.Group().add(...Game.plants.samples()); // (reeds, say, wait for the first pond)
  samples.position.set(camera.position.x, camera.position.y - 1, camera.position.z);
  samples.add(Game.drops.sample());
  scene.add(samples);
  screen.prime(scene, camera, Game.held);
  scene.remove(samples);
  const clock = new THREE.Clock();
  const clockLabel = document.getElementById("clock");
  const promptLabel = document.getElementById("prompt");
  // One step of time drives everything. Paused, there are no steps:
  // the same still picture is drawn until play goes on.
  function step(dt) {
    // The clock first: its animation frame (Game.time.frame, .tick) is
    // what everything below poses and animates by.
    Game.time.update(dt, Game.player.started);
    // Fixed substeps: walking speed and collision don't depend on the
    // frame rate.
    for (let left = dt; left > 0; left -= 1 / 60) {
      Game.wagons.update(Math.min(left, 1 / 60));
      Game.people.update(Math.min(left, 1 / 60));
      Game.player.update(Math.min(left, 1 / 60));
    }
    Game.people.draw(camera);
    Game.weather.update(dt, camera);
    Game.drops.update(dt, camera);
    Game.held.update(dt, camera);
    Game.world.update(dt, Game.time.frame, camera);
  }
  Game.step = step;
  function animate() {
    requestAnimationFrame(animate);
    if (Game.takeover) { Game.takeover(); return; } // dev/speed-run.js drives
    Game.debug.begin();
    const dt = Math.min(clock.getDelta(), 0.25);
    if (!Game.player.paused) step(dt);
    if (Game.player.started) {
      clockLabel.classList.remove("hidden");
      Game.pixelText(clockLabel, Game.time.label());
    }
    const bag = Game.drops.target;
    const hint = !Game.player.started || Game.player.paused || Game.pack.open ? null
      : bag ? "E  Take " + Game.itemsNamed(bag.item, bag.count) : Game.wagons.canUse ? "E  Drive the cart" : null;
    promptLabel.classList.toggle("hidden", !hint);
    if (hint) Game.pixelText(promptLabel, hint);
    Game.sound.update(dt, camera);
    screen.render(scene, camera, Game.held);
    Game.debug.end();
    if (screenshotWanted) saveScreenshot();
    window.__gameReady = true;
  }
  animate();
})();
