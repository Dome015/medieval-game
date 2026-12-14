// ------------------------------------------------------------------
// Entry point: renderer (low internal resolution, upscaled chunky),
// overcast lighting, fog, the game loop, and look-and-feel keys:
//   1 / 2 / 3  render resolution      + / -  fog distance
// Screenshot presets: ?view=spawn|village|pond|forest starts the
// game immediately from that spot (handy for quick visual checks).
// ------------------------------------------------------------------
(function () {
  "use strict";

  const cfg = Game.CONFIG;
  const canvas = document.getElementById("game");

  const renderer = new THREE.WebGLRenderer({
    canvas: canvas,
    antialias: true, // native res now; AA stops ground shimmer
    powerPreference: "high-performance",
  });
  renderer.setPixelRatio(1);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  // The world is static and the sun moves slowly: re-rendering the
  // shadow map every frame was the biggest frame cost. Refresh it
  // a few times a second instead (see the game loop).
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true; // soft-ish, low-res
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NoToneMapping;

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(cfg.fogColor, cfg.fogNear, cfg.fogFar);

  const camera = new THREE.PerspectiveCamera(72, 1, 0.1, 480);

  // Overcast daylight: bright sky bounce, one soft sun.
  const hemisphere = new THREE.HemisphereLight(0xd6e0da, 0x66735a, 1.35);
  scene.add(hemisphere);

  const sun = new THREE.DirectionalLight(0xfff1da, 1.65);
  sun.position.set(38, 52, 24);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.camera.left = -58;
  sun.shadow.camera.right = 58;
  sun.shadow.camera.top = 58;
  sun.shadow.camera.bottom = -58;
  sun.shadow.camera.near = 5;
  sun.shadow.camera.far = 140;
  sun.shadow.bias = -0.0015;
  scene.add(sun);
  scene.add(sun.target);

  // Map data: the bundled prototype map, or the editor's playtest
  // map from localStorage when arriving via editor.html?playtest.
  let map = Game.maps.prototype;
  if (new URLSearchParams(window.location.search).has("playtest")) {
    try {
      const saved = localStorage.getItem("ps1-editor-map");
      if (saved) map = JSON.parse(saved);
    } catch (e) { /* fall back to the bundled map */ }
  }
  Game.world.build(scene, map);
  Game.player.init(camera, canvas);
  Game.time.init(scene, sun, hemisphere);
  Game.palette.init();
  buildPixelVignette();

  // ---- Pixelated vignette ----
  // A tiny canvas of stepped, dithered alpha, stretched full-screen
  // with nearest-neighbour scaling: chunky bands instead of a smooth
  // gradient, consistent with the rest of the rendering.
  function buildPixelVignette() {
    const w = 320;
    const h = 180;
    const vignetteCanvas = document.createElement("canvas");
    vignetteCanvas.width = w;
    vignetteCanvas.height = h;
    const ctx = vignetteCanvas.getContext("2d");
    const image = ctx.createImageData(w, h);
    const bayer = [
      [0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5],
    ];
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const dx = (x / w - 0.5) * 2;
        const dy = (y / h - 0.5) * 2;
        const dist = Math.sqrt(dx * dx * 0.82 + dy * dy);
        let alpha = Game.clamp((dist - 0.7) / 0.68, 0, 1);
        alpha = Math.pow(alpha, 1.7) * 0.3;
        // Posterise into bands with Bayer ordered dithering, so the
        // band edges dissolve into a pixel pattern (very PS1) instead
        // of showing as clean concentric rings.
        const bands = 12;
        const threshold = (bayer[y % 4][x % 4] + 0.5) / 16;
        const stepped = Math.floor(alpha * bands + threshold) / bands;
        const i = (y * w + x) * 4;
        image.data[i] = 12;
        image.data[i + 1] = 18;
        image.data[i + 2] = 16;
        image.data[i + 3] = Math.round(Game.clamp(stepped, 0, 0.32) * 255);
      }
    }
    ctx.putImageData(image, 0, 0);
    const el = document.getElementById("vignette");
    el.style.backgroundImage = "url(" + vignetteCanvas.toDataURL() + ")";
  }

  // ---- Render resolution (the PS1 upscale) ----
  let resolutionMode = cfg.defaultResolutionMode;
  function applyResolution() {
    const mode = cfg.resolutionModes[resolutionMode];
    const aspect = window.innerWidth / window.innerHeight;
    let width, height;
    if (mode.height === 0) {
      width = window.innerWidth;
      height = window.innerHeight;
    } else {
      height = mode.height;
      width = Math.round(height * aspect);
    }
    renderer.setSize(width, height, false); // CSS stretches it to full screen
    camera.aspect = aspect;
    camera.updateProjectionMatrix();
  }
  window.addEventListener("resize", applyResolution);
  applyResolution();
  Game.setResolution = function (mode) {
    resolutionMode = mode;
    applyResolution();
    Game.toast("Resolution: " + cfg.resolutionModes[resolutionMode].name);
  };

  // ---- Look-and-feel tuning keys ----
  window.addEventListener("keydown", function (e) {
    if (e.code === "Digit1" || e.code === "Digit2" || e.code === "Digit3") {
      resolutionMode = Number(e.code.slice(-1)) - 1;
      applyResolution();
      Game.toast("Resolution: " + cfg.resolutionModes[resolutionMode].name);
    } else if (e.code === "Equal" || e.code === "NumpadAdd") {
      Game.toast("Fog distance: " + Game.time.adjustFog(8) + "m");
    } else if (e.code === "Minus" || e.code === "NumpadSubtract") {
      Game.toast("Fog distance: " + Game.time.adjustFog(-8) + "m");
    }
  });

  // ---- Optional screenshot / preview presets ----
  const view = new URLSearchParams(window.location.search).get("view");
  const VIEWS = {
    spawn: null, // default spawn
    village: { x: 1.5, z: -17, yaw: 0.12, pitch: -0.03 },
    pond: { x: 8.5, z: 10.5, yaw: -0.85, pitch: -0.06 },
    forest: { x: -13, z: 20, yaw: 0.75, pitch: 0.02 },
    chapel: { x: -8.5, z: -34, yaw: 0.75, pitch: 0.08 },
    camp: { x: -19.5, z: 4.5, yaw: 1.15, pitch: -0.04 },
    tower: { x: -24.5, z: -21, yaw: 0.8, pitch: 0.1 },
    field: { x: 12.5, z: 15.5, yaw: -2.2, pitch: -0.03 },
  };
  const timeParam = new URLSearchParams(window.location.search).get("time");
  if (timeParam !== null && !isNaN(parseFloat(timeParam))) {
    Game.time.setHour(parseFloat(timeParam));
    Game.time.setPaused(true);
  }
  if (view !== null && view in VIEWS) {
    const preset = VIEWS[view];
    if (preset) Game.player.setView(preset.x, preset.z, preset.yaw, preset.pitch);
    Game.player.start({ skipPointerLock: true });
  }

  // ---- Game loop ----
  const clock = new THREE.Clock();
  let lastShadowUpdate = -10;
  let firstFrame = true;
  function animate() {
    requestAnimationFrame(animate);
    const rawDt = clock.getDelta();
    const dt = Math.min(rawDt, 0.05);
    const t = clock.elapsedTime;
    // Movement uses real elapsed time in fixed substeps, so walking
    // speed stays constant even if the frame rate dips (the old
    // 0.05 clamp made the whole game slow down under 20 fps).
    let remaining = Math.min(rawDt, 0.25);
    while (remaining > 0) {
      const step = Math.min(remaining, 1 / 60);
      Game.player.update(step);
      remaining -= step;
    }
    if (t - lastShadowUpdate > 0.6) {
      lastShadowUpdate = t;
      renderer.shadowMap.needsUpdate = true;
    }
    Game.world.update(dt, t);
    Game.time.update(dt);
    const clockEl = document.getElementById("clock");
    if (Game.player.started) {
      clockEl.classList.remove("hidden");
      clockEl.textContent = Game.time.label();
    }
    renderer.render(scene, camera);
    if (firstFrame) {
      firstFrame = false;
      window.__gameReady = true;
    }
  }
  animate();
})();
