// ------------------------------------------------------------------
// The sky, and the crows that circle in it. Its colours are set by
// js/time.js.
// ------------------------------------------------------------------
(function () {
  "use strict";
  const U = Game.uniforms;

  const skyUniforms = {
    uHorizon: U.uFogColor,
    uZenith: { value: new THREE.Color(0.35, 0.34, 0.31) },
    uCloud: { value: new THREE.Color(0.7, 0.67, 0.58) },
    uNight: { value: 0 },
    uMoonDir: { value: new THREE.Vector3(0, 1, 0) },
    uSunDir: U.uSunDir,
    uTime: U.uTime,
    // js/weather.js: x how cloudy, y how hazy, z how much sun shows,
    // w how pale the clouds are (fair weather) instead of dark
    uWeather: { value: new THREE.Vector4(1, 0, 1, 0) },
  };
  let sky = null;
  function buildSky(scene) {
    sky = new THREE.Mesh(new THREE.SphereGeometry(200, 16, 12), new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, depthTest: false,
      uniforms: skyUniforms,
      vertexShader: "varying vec3 vDir; void main() { vDir = position;" +
        " gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
      fragmentShader: [
        "varying vec3 vDir; uniform vec3 uHorizon; uniform vec3 uZenith; uniform vec3 uCloud;",
        "uniform float uNight; uniform vec3 uMoonDir; uniform vec3 uSunDir; uniform float uTime; uniform vec4 uWeather;",
        "float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }",
        "float noise(vec2 p) {",
        "  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);",
        "  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);",
        "}",
        "float fbm(vec2 p) {",
        "  float s = 0.0, a = 0.5;",
        "  for (int i = 0; i < 4; i++) { s += a * noise(p); p = p * 2.1 + 7.3; a *= 0.5; }",
        "  return s / 0.9375;",
        "}",
        "void main() {",
        "  vec3 d = normalize(vDir); float h = max(d.y, 0.0);",
        "  vec2 p = d.xz / (h + 0.2) * vec2(0.7, 1.7);",
        "  float warp = fbm(p * 0.7 + uTime * 0.006);",
        "  float c = fbm(p + warp * 0.7 + vec2(uTime * 0.012, 0.0));",
        "  float lift = smoothstep(0.16, 0.5, h);",
        "  vec3 col = mix(uHorizon, uZenith, smoothstep(0.1, 0.7, h));",
        // Torn bands: dark bellies with pale rims.
        // Fewer clouds: only the thickest parts of the noise are cloud.
        "  float few = (1.0 - uWeather.x) * 0.2; c -= few;",
        "  col = mix(col, mix(uZenith * 0.72, uCloud * 0.85, uWeather.w * 0.6), smoothstep(0.42, 0.75, c) * lift * 0.75);",
        "  col = mix(col, uCloud, smoothstep(0.34, 0.46, c) * (1.0 - smoothstep(0.46, 0.6, c)) * lift * 0.4);",
        "  float sun = max(dot(d, uSunDir), 0.0);",
        "  float shows = uWeather.z * (1.0 - uNight);",
        "  col += uCloud * pow(sun, 24.0) * 0.16 * shows;",
        // A pale disc, dimmed where a cloud goes over it.
        "  float disc = smoothstep(0.99975, 0.99985, sun) * (1.0 - smoothstep(0.3, 0.6, c));",
        "  col = mix(col, vec3(0.9, 0.9, 0.86), disc * smoothstep(0.6, 1.0, shows));",
        "  col += uCloud * pow(sun, 6.0) * 0.06 * smoothstep(0.6, 1.0, shows);",
        // Fog and rain: the sky melts into the fog, more so low down.
        "  col = mix(col, uHorizon, uWeather.y * (0.75 + 0.25 * (1.0 - h)));",
        "  if (uNight > 0.0) {",
        "    float clear = (1.0 - smoothstep(0.36, 0.52, c)) * uNight * (1.0 - min(1.0, uWeather.y * 1.4));",
        "    vec2 cell = floor(d.xz / (h + 0.5) * 170.0);",
        "    col += step(0.9978, hash(cell)) * step(0.06, h) * clear * 0.5;",
        "    float m = dot(d, uMoonDir);",
        "    float veil = 1.0 - 0.6 * smoothstep(0.35, 0.8, c);",
        "    float moon = uNight * (1.0 - min(1.0, uWeather.y * 1.4));",
        "    col = mix(col, vec3(0.80, 0.77, 0.66) * veil, smoothstep(0.99885, 0.9989, m) * moon);",
        "    col += vec3(0.16, 0.17, 0.17) * pow(max(m, 0.0), 60.0) * moon;",
        "  }",
        "  gl_FragColor = vec4(col, 1.0);",
        "}",
      ].join("\n"),
    }));
    sky.renderOrder = -10;
    sky.frustumCulled = false;
    scene.add(sky);
    buildCrows(scene);
  }

  const crows = [];
  function buildCrows(scene) {
    const b = new Game.Builder();
    b.grime = null;
    const V = function (x, y, z) { return new THREE.Vector3(x, y, z); };
    b.tri("dark", V(0, 0, 0.22), V(0.7, 0, -0.12), V(0, 0, -0.18), { double: true });
    const wing = b.finish(new THREE.Group()).children[0];
    Game.land.birds.forEach(function (flock) { for (let i = 0; i < flock.count; i++) {
      const crow = new THREE.Group();
      const left = wing.clone(), right = wing.clone();
      right.rotation.z = Math.PI; // same wing turned over; it is two-sided
      const flap = new THREE.Group();
      flap.add(right);
      crow.add(left, flap);
      crow.userData = {
        left: left, right: flap,
        x: flock.x, z: flock.z,
        angle: Game.rng() * 7, radius: Game.rand(5, flock.radius),
        height: Game.rand(flock.height * 0.72, flock.height) + Game.land.heightAt(flock.x, flock.z),
        speed: Game.rand(0.16, 0.3), phase: Game.rng() * 7,
      };
      scene.add(crow);
      crows.push(crow);
    } });
  }

  Game.sky = {
    uniforms: skyUniforms,
    build: buildSky,
    update: function (dt, t, camera) {
      if (sky && camera) sky.position.copy(camera.position);
      const now = Game.time ? Game.time.seconds : t; // the editors have no game clock
      crows.forEach(function (crow) {
        const u = crow.userData;
        u.angle += dt * u.speed;
        // Like everything that lives, they move only with each animation
        // frame (CONFIG.animationFps): flight and wingbeats alike.
        if (Game.time && !Game.time.tick) return;
        crow.position.set(u.x + Math.cos(u.angle) * u.radius,
          u.height + Math.sin(now * 0.5 + u.phase) * 1.2, u.z + Math.sin(u.angle) * u.radius);
        crow.rotation.y = -u.angle;
        // A few wingbeats, then a glide.
        const beat = Math.sin(t * 0.8 + u.phase) > 0.1 ? Math.sin(t * 11 + u.phase) * 0.6 : 0.18;
        u.left.rotation.z = beat;
        u.right.rotation.z = -beat;
      });
    },
  };
})();
