// ------------------------------------------------------------------
// Weather: how far you can see, how strong the sun is, the clouds,
// and rain. It sits on top of the daylight from js/time.js.
//
//   Game.weather.set("rain")        change over a few seconds
//   Game.weather.set("fog", true)   change at once
//   Game.weather.name               "sunny", "fog" or "rain"
//   Game.weather.rain               0..1, how hard it is raining now
//
// For now it never changes by itself; the command palette (Enter)
// has "weather sunny", "weather fog" and "weather rain".
//
// Sight distance comes from the weather alone. Nothing is ever left
// out of the picture because the fog would hide it: what the fog
// hides is still drawn, so the game is as fast on a clear day.
// ------------------------------------------------------------------
(function () {
  "use strict";

  // see:    metres at which the fog is as thick as it gets
  // clear:  metres of clear air before the fog begins
  // most:   how much the fog hides, at most (1 = all), out to...
  // gone:   metres at which everything is hidden all the same: from `see`
  //         to here the last of it fades (so far things fade in as you
  //         come nearer, and the edges of the world don't wall you in)
  // sun:    sunlight, times the daylight's own
  // light:  sky and ground light, times the daylight's own
  // grey:   how much colour the fog and sky lose
  // dark:   fog and sky colour, times the daylight's own
  // clouds: how much of the sky is cloud, 0..1
  // haze:   how far the sky melts into the fog colour, 0..1
  // rain:   0..1
  // cool:   how far the high sky turns a cold, pale steel colour
  // pale:   how much colour the sunlight loses: a clear day here is
  //         still a cold one, never golden
  // soft:   0: the fog comes on quickly, then slowly reaches its most;
  //         1: it thickens evenly all the way out
  const KINDS = {
    sunny: { see: 2600, gone: 4200, clear: 90, most: 0.8, sun: 1.3, light: 1.06, grey: 0, dark: 1.06, clouds: 0.6, haze: 0, rain: 0, cool: 0.55, pale: 0.4, soft: 0 },
    fog: { see: 120, gone: 200, clear: 6, most: 1, sun: 0.22, light: 0.96, grey: 0.55, dark: 0.98, clouds: 1, haze: 0.85, rain: 0, cool: 0, pale: 0, soft: 1 },
    rain: { see: 95, gone: 160, clear: 5, most: 1, sun: 0.1, light: 0.72, grey: 0.6, dark: 0.74, clouds: 1, haze: 0.75, rain: 1, cool: 0, pale: 0, soft: 1 },
  };
  const BLEND = 5; // seconds to go from one weather to the next

  let name = "sunny";
  const now = Object.assign({}, KINDS.sunny);
  let from = Object.assign({}, now), to = KINDS.sunny, left = 0;

  function blend(t) {
    t = t * t * (3 - 2 * t);
    Object.keys(now).forEach(function (k) {
      // Sight distance changes evenly by ratio, not by metres.
      now[k] = k === "see" || k === "clear" || k === "gone"
        ? Math.exp(Game.lerp(Math.log(from[k]), Math.log(to[k]), t))
        : Game.lerp(from[k], to[k], t);
    });
  }

  // ---- Rain --------------------------------------------------------
  // Streaks in a box around the camera. Each drop falls on the clock
  // and wraps around the box in the shader, so moving them costs
  // nothing: the box goes where you go.
  const DROPS = 2400, BOX = 26, HIGH = 14;
  let drops = null;
  function buildRain(scene) {
    const g = new THREE.BufferGeometry();
    const seed = new Float32Array(DROPS * 2 * 4);
    for (let i = 0; i < DROPS; i++) {
      const x = Game.rng(), y = Game.rng(), z = Game.rng(), s = Game.rng();
      for (let e = 0; e < 2; e++) seed.set([x, y, z, e === 0 ? s : s + 10], (i * 2 + e) * 4);
    }
    g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(DROPS * 2 * 3), 3));
    g.setAttribute("seed", new THREE.BufferAttribute(seed, 4));
    const U = Game.uniforms;
    drops = new THREE.LineSegments(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false,
      uniforms: {
        uTime: U.uTime, uFogColor: U.uFogColor, uFogNear: U.uFogNear, uFogFar: U.uFogFar,
        uAmbientSky: U.uAmbientSky, uRain: { value: 0 }, uAt: { value: new THREE.Vector3() },
      },
      vertexShader: [
        "attribute vec4 seed; uniform float uTime; uniform float uRain; uniform vec3 uAt;",
        "varying float vDist; varying float vShow;",
        "const float BOX = " + BOX.toFixed(1) + "; const float HIGH = " + HIGH.toFixed(1) + ";",
        "void main() {",
        "  float tail = step(9.0, seed.w); float s = seed.w - tail * 10.0;",
        "  float speed = 11.0 + s * 3.0;",
        "  vec3 wind = vec3(0.9, 0.0, 0.35);",
        "  float fall = mod(seed.y * HIGH - uTime * speed, HIGH);",
        // Around the camera, wrapped, so the drops stay put in the world.
        "  vec3 p = vec3(seed.x * BOX, 0.0, seed.z * BOX) - uAt;",
        "  p.xz = mod(p.xz, BOX) - BOX * 0.5;",
        "  p.y = fall - HIGH * 0.4;",
        "  p += uAt - wind * (fall / speed);",
        "  p += (vec3(0.0, 1.0, 0.0) - wind / speed) * tail * 0.55;",
        "  vShow = step(s, uRain);",
        "  vec4 view = modelViewMatrix * vec4(p, 1.0);",
        "  vDist = length(view.xyz);",
        "  gl_Position = projectionMatrix * view;",
        "}",
      ].join("\n"),
      fragmentShader: [
        "uniform vec3 uFogColor; uniform float uFogNear; uniform float uFogFar; uniform vec3 uAmbientSky;",
        "varying float vDist; varying float vShow;",
        "void main() {",
        "  if (vShow < 0.5) discard;",
        "  float fog = clamp((vDist - uFogNear) / (uFogFar - uFogNear), 0.0, 1.0);",
        "  vec3 c = mix(uAmbientSky * 1.25 + 0.06, uFogColor, 0.4);",
        "  gl_FragColor = vec4(c, 0.3 * (1.0 - fog) * smoothstep(0.4, 1.6, vDist));",
        "}",
      ].join("\n"),
    }));
    drops.frustumCulled = false;
    drops.renderOrder = 5;
    drops.visible = false;
    scene.add(drops);
    buildSplashes(scene);
  }

  // Where a drop lands: a tiny crown of three droplets thrown up and
  // out, gone in a third of a second. Only near you, where you would
  // see them; each one is put down on the ground (or a pond) when it
  // starts, and the shader does the rest.
  const SPLASHES = 800, NEAR = 15, LIFE = 0.32, RAYS = 3;
  let splashes = null, splashAt = null, splashBorn = null, lastSplash = 0;
  function buildSplashes(scene) {
    const g = new THREE.BufferGeometry(), n = SPLASHES * RAYS * 2;
    splashAt = new THREE.BufferAttribute(new Float32Array(n * 3), 3);
    splashBorn = new THREE.BufferAttribute(new Float32Array(n).fill(-99), 1);
    splashAt.setUsage(THREE.DynamicDrawUsage);
    splashBorn.setUsage(THREE.DynamicDrawUsage);
    const ray = new Float32Array(n * 4);
    for (let i = 0; i < SPLASHES; i++) {
      const turn = Game.rng() * Math.PI * 2;
      for (let r = 0; r < RAYS; r++) {
        const a = turn + r / RAYS * Math.PI * 2, out = Game.rand(0.7, 1.2);
        for (let e = 0; e < 2; e++) ray.set([Math.cos(a) * out, Game.rand(0.8, 1.3), Math.sin(a) * out, e], ((i * RAYS + r) * 2 + e) * 4);
      }
    }
    g.setAttribute("position", splashAt);
    g.setAttribute("born", splashBorn);
    g.setAttribute("ray", new THREE.BufferAttribute(ray, 4));
    const U = Game.uniforms;
    splashes = new THREE.LineSegments(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false,
      uniforms: {
        uTime: U.uTime, uFogColor: U.uFogColor, uFogNear: U.uFogNear, uFogFar: U.uFogFar,
        uAmbientSky: U.uAmbientSky,
      },
      vertexShader: [
        "attribute float born; attribute vec4 ray; uniform float uTime;",
        "varying float vDist; varying float vLeft;",
        "void main() {",
        "  float t = (uTime - born) / " + LIFE.toFixed(2) + ";",
        "  vLeft = t >= 0.0 && t <= 1.0 ? 1.0 - t : 0.0;",
        // Each droplet is a short streak along its own path: up and out,
        // then falling back.
        "  float s = clamp(t, 0.0, 1.0) * 0.85 + 0.15 - (1.0 - ray.w) * 0.2;",
        "  vec3 p = position + vec3(ray.x * 0.2 * s, ray.y * (s - 0.9 * s * s) * 0.38 + 0.02, ray.z * 0.2 * s);",
        "  vec4 view = modelViewMatrix * vec4(p, 1.0);",
        "  vDist = length(view.xyz);",
        "  gl_Position = projectionMatrix * view;",
        "}",
      ].join("\n"),
      fragmentShader: [
        "uniform vec3 uFogColor; uniform float uFogNear; uniform float uFogFar; uniform vec3 uAmbientSky;",
        "varying float vDist; varying float vLeft;",
        "void main() {",
        "  if (vLeft <= 0.0) discard;",
        "  float fog = clamp((vDist - uFogNear) / (uFogFar - uFogNear), 0.0, 1.0);",
        "  vec3 c = mix(uAmbientSky * 1.15 + 0.04, uFogColor, 0.35);",
        "  gl_FragColor = vec4(c, 0.45 * min(1.0, vLeft * 2.5) * (1.0 - fog));",
        "}",
      ].join("\n"),
    }));
    splashes.frustumCulled = false;
    splashes.renderOrder = 5;
    splashes.visible = false;
    scene.add(splashes);
  }

  // Start the splashes that are due, spread over the time since the
  // last frame so they do not land in waves.
  function splash(camera) {
    const t = Game.uniforms.uTime.value, a = splashAt.array, b = splashBorn.array;
    const per = RAYS * 2;
    let changed = false;
    for (let i = 0; i < SPLASHES; i++) {
      if (t - b[i * per] < LIFE) continue;
      // Free: start again with a chance that follows how hard it rains.
      if (Game.rng() > now.rain * Math.min(1, (t - lastSplash) * 4)) continue;
      const r = Math.sqrt(Game.rng()) * NEAR, an = Game.rng() * Math.PI * 2;
      const x = camera.position.x + Math.cos(an) * r, z = camera.position.z + Math.sin(an) * r;
      let y = Game.world.heightAt(x, z);
      const pond = Game.world.waterAt(x, z);
      if (pond) y = Math.max(y, pond.y);
      const when = t - Game.rng() * Math.min(LIFE, t - lastSplash);
      for (let v = 0; v < per; v++) {
        a[(i * per + v) * 3] = x; a[(i * per + v) * 3 + 1] = y; a[(i * per + v) * 3 + 2] = z;
        b[i * per + v] = when;
      }
      changed = true;
    }
    lastSplash = t;
    if (changed) { splashAt.needsUpdate = true; splashBorn.needsUpdate = true; }
  }

  // ---- Applying it -------------------------------------------------
  const grey = new THREE.Color();
  const lightness = function (c) { return c.r * 0.3 + c.g * 0.55 + c.b * 0.15; };
  function dull(color, amount, dark) {
    const l = lightness(color);
    color.lerp(grey.setRGB(l, l, l), amount).multiplyScalar(dark);
  }

  // Called by js/time.js after it has set the daylight.
  function apply(night) {
    const U = Game.uniforms, S = Game.sky.uniforms;
    dull(U.uSunColor.value, now.pale * (1 - night), Game.lerp(now.sun, 1, night * 0.6));
    U.uAmbientSky.value.multiplyScalar(now.light);
    U.uAmbientGround.value.multiplyScalar(now.light);
    dull(U.uFogColor.value, now.grey, now.dark);
    dull(S.uZenith.value, now.grey, now.dark);
    dull(S.uCloud.value, now.grey, now.dark);
    const l = lightness(S.uZenith.value) * 1.1;
    S.uZenith.value.lerp(grey.setRGB(l * 0.86, l * 1.0, l * 1.14), now.cool);
    S.uZenith.value.lerp(U.uFogColor.value, now.haze * 0.9);
    S.uWeather.value.set(now.clouds, now.haze, 1 - now.haze - now.rain * 0.3, now.cool * 1.1);
    // Night pulls the fog in a little: you see less in the dark.
    U.uFogNear.value = now.clear * Game.lerp(1, 0.5, night);
    U.uFogFar.value = now.see * Game.lerp(1, 0.8, night);
    U.uFogGone.value = now.gone * Game.lerp(1, 0.8, night);
    U.uFogMost.value = now.most;
    U.uFogSoft.value = now.soft;
  }

  Game.weather = {
    KINDS: Object.keys(KINDS),
    get name() { return name; },
    get rain() { return now.rain; },
    get see() { return now.see; },
    build: buildRain,
    apply: apply,
    set: function (kind, instant) {
      if (!KINDS[kind]) return;
      name = kind;
      from = Object.assign({}, now);
      to = KINDS[kind];
      left = instant ? 0 : BLEND;
      if (instant) blend(1);
    },
    update: function (dt, camera) {
      if (left > 0) {
        left = Math.max(0, left - dt);
        blend(1 - left / BLEND);
      }
      if (!drops) return;
      drops.visible = now.rain > 0.01;
      drops.material.uniforms.uRain.value = now.rain;
      if (camera) drops.material.uniforms.uAt.value.copy(camera.position);
      splashes.visible = drops.visible;
      if (splashes.visible && camera) splash(camera);
    },
  };
})();
