// ------------------------------------------------------------------
// Smoke, fire, lamplight and boats on the water.
// ------------------------------------------------------------------
(function () {
  "use strict";
  const U = Game.uniforms, lerp = Game.lerp, clamp = Game.clamp;

  // Every particle's position is a pure function of time, drawn as one
  // batch; transparency is a dither pattern.
  const MAX_PARTICLES = 1200, SMOKE_REACH = 150;
  let particles = null;
  function buildParticles(scene) {
    const geo = new THREE.InstancedBufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(
      [-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
    geo.setIndex([0, 1, 2, 0, 2, 3]);
    const place = new THREE.InstancedBufferAttribute(new Float32Array(MAX_PARTICLES * 4), 4);
    const look = new THREE.InstancedBufferAttribute(new Float32Array(MAX_PARTICLES * 4), 4);
    geo.setAttribute("place", place); // xyz, size
    geo.setAttribute("look", look);   // heat (-1 = smoke), opacity, seed, stretch
    const mesh = new THREE.Mesh(geo, new THREE.ShaderMaterial({
      side: THREE.DoubleSide,
      uniforms: U,
      vertexShader: [
        "attribute vec4 place; attribute vec4 look;",
        "varying vec2 vAt; varying vec4 vLook; varying float vDist;",
        "void main() {",
        "  vAt = position.xy; vLook = look;",
        "  vec4 mv = viewMatrix * vec4(place.xyz, 1.0);",
        "  mv.xy += position.xy * place.w * vec2(1.0, look.w); vDist = length(mv.xyz);",
        "  gl_Position = projectionMatrix * mv;",
        "}",
      ].join("\n"),
      fragmentShader: [
        "varying vec2 vAt; varying vec4 vLook; varying float vDist;",
        "uniform vec3 uFogColor; uniform float uFogNear; uniform float uFogFar;",
        "uniform vec3 uAmbientSky;",
        Game.glsl.bayer,
        "void main() {",
        "  vec2 q = vAt; float wob = sin(q.y * 5.0 + vLook.z) * 0.16 + sin(q.x * 4.0 - vLook.z * 2.0) * 0.14;",
        "  if (vLook.x >= 0.0) q.x *= 1.0 + max(q.y, 0.0) * 1.6;", // flames taper
        "  float r = length(q) + wob;",
        "  float a = clamp(1.0 - r * r, 0.0, 1.0) * vLook.y;",
        "  if (a < bayer4(gl_FragCoord.xy)) discard;",
        "  vec3 c;",
        "  if (vLook.x < 0.0) c = uAmbientSky * 0.62;",
        "  else {",
        "    float heat = vLook.x + 0.35 * (1.0 - r);",
        "    c = heat > 0.95 ? vec3(0.98, 0.83, 0.50) : heat > 0.62 ? vec3(0.90, 0.50, 0.14)",
        "      : heat > 0.32 ? vec3(0.66, 0.22, 0.06) : vec3(0.32, 0.08, 0.04);",
        "  }",
        "  float fog = clamp((vDist - uFogNear) / (uFogFar - uFogNear), 0.0, 1.0);",
        "  gl_FragColor = vec4(mix(c, uFogColor, fog * (vLook.x < 0.0 ? 1.0 : 0.6)), 1.0);",
        "}",
      ].join("\n"),
    }));
    mesh.frustumCulled = false;
    scene.add(mesh);
    particles = { geo: geo, place: place, look: look };
  }

  function rnd(i, cycle, salt) {
    const s = Math.sin(i * 127.1 + cycle * 311.7 + salt * 74.7) * 43758.5453;
    return s - Math.floor(s);
  }

  const tmp = new THREE.Vector3();
  function updateParticles(t, camera) {
    if (!particles) return;
    const P = particles.place.array, L = particles.look.array;
    let k = 0, dim = 1;
    function put(x, y, z, size, heat, opacity, seed, stretch) {
      if (k >= MAX_PARTICLES) return;
      P[k * 4] = x; P[k * 4 + 1] = y; P[k * 4 + 2] = z; P[k * 4 + 3] = size;
      L[k * 4] = heat; L[k * 4 + 1] = opacity * dim; L[k * 4 + 2] = seed; L[k * 4 + 3] = stretch;
      k++;
    }
    function smoke(o, count, speed, size, rise, opacity, id) {
      for (let i = 0; i < count; i++) {
        const phase = t * speed + i / count + id * 0.37, cycle = Math.floor(phase), a = phase - cycle;
        const sway = Math.sin(t * 0.5 + i * 1.7) * 0.3 * a;
        put(o.x + a * a * rise * 0.85 + sway, o.y + a * rise, o.z + a * a * rise * 0.35 + sway * 0.5,
          size * (0.35 + a * 1.5), -1, opacity * Math.min(1, a * 6) * (1 - a), rnd(i, cycle, 1) * 7, 1);
      }
    }
    // Fires first, then chimneys: a whole town smoking must not leave
    // none of the pool for the brazier in front of you.
    const lamp = U.uLamp.value;
    ["fire", "smoke"].forEach(function (kind) { Game.world.each("emitters", function (e, id) {
      if (e.kind !== kind || (e.night && lamp <= 0)) return;
      if (e.pos) tmp.copy(e.pos); else e.anchor.getWorldPosition(tmp);
      // Thinner with distance, so it never appears all of a sudden.
      dim = camera ? 1 - Game.smoothstep(SMOKE_REACH * 0.6, SMOKE_REACH, tmp.distanceTo(camera.position)) : 1;
      if (dim <= 0) return;
      const o = { x: tmp.x, y: tmp.y, z: tmp.z };
      if (e.kind === "smoke") {
        smoke(o, Math.ceil(5 + 9 * dim), 0.07, 0.6, 6.5, 0.6, id); // (fewer puffs far off)
        return;
      }
      const k = (e.size || 1) * (e.night ? 0.5 + lamp * 0.5 : 1);
      for (let i = 0; i < 16; i++) {
        const phase = t * (1.1 + rnd(i, 0, 5) * 0.7) + i * 0.37, cycle = Math.floor(phase), a = phase - cycle;
        const ang = i * 2.4 + cycle * 1.9, r = (0.06 + rnd(i, cycle, 2) * 0.16) * (1 - a) * k;
        put(o.x + Math.cos(ang) * r, o.y + (0.1 + a * 0.85) * k, o.z + Math.sin(ang) * r,
          0.23 * k * (1 - a * 0.75), 0.86 - a * 0.85, 1.5, ang, 1.6);
      }
      for (let i = 0; i < 9; i++) {
        const phase = t * 0.45 + i * 0.29, cycle = Math.floor(phase), a = phase - cycle;
        const ang = rnd(i, cycle, 3) * 6.28;
        put(o.x + Math.cos(ang) * 0.35 * a + a * 0.5, o.y + 0.5 + a * 2.2, o.z + Math.sin(ang) * 0.35 * a,
          0.022, 0.5, 2 * (1 - a), 0, 1);
      }
      smoke({ x: o.x, y: o.y + 0.9 * k, z: o.z }, Math.ceil(10 * k), 0.12, 0.45 * k, 4.2 * k, 0.42, id);
    }); });
    particles.geo.instanceCount = k;
    particles.place.needsUpdate = true;
    particles.look.needsUpdate = true;
  }

  // The nearest few lamps go to the shaders, a big fire counting as
  // nearer than a candle at the same distance. Those about to lose
  // their place to a nearer one are faded out first.
  const nearest = [];
  for (let i = 0; i <= Game.MAX_LIGHTS; i++) nearest.push({ l: null, id: 0, d: Infinity, p: new THREE.Vector3() });
  function updateLights(t, camera) {
    const night = Game.world.night, own = Game.world.carried; // the player's lantern, always first
    const places = Game.MAX_LIGHTS - (own ? 1 : 0);
    nearest.forEach(function (n) { n.l = null; n.d = Infinity; });
    const lit = U.uLamp.value;
    const consider = function (l, id) {
      if (l.night && lit <= 0) return; // a street lamp, out by day
      if (l.pos) tmp.copy(l.pos); else l.anchor.getWorldPosition(tmp);
      const d = camera ? tmp.distanceTo(camera.position) * 10 / (l.radius + 1) : id;
      if (d >= nearest[places].d) return;
      const n = nearest.splice(places, 1)[0];
      n.l = l; n.id = id; n.d = d; n.p.copy(tmp);
      let i = 0;
      while (i < places && nearest[i].d <= d) i++;
      nearest.splice(i, 0, n);
    };
    Game.world.each("lights", consider);
    // Lanterns carried about by people (js/guards.js).
    const walking = Game.people && Game.people.lamps;
    if (walking) for (let i = 0; i < walking.length; i++) if (walking[i].strength > 0) consider(walking[i], 500 + i);
    const limit = nearest[places].d; // the first one left out
    for (let i = 0; i < Game.MAX_LIGHTS; i++) {
      const pos = U.uLightPos.value[i], col = U.uLightColor.value[i];
      const e = own ? (i ? nearest[i - 1] : null) : nearest[i], l = e ? e.l : own, id = e ? e.id : 99;
      if (!l) { col.set(0, 0, 0); continue; }
      // Candles gutter in little steps rather than pulsing smoothly.
      const step = Math.floor(t * 9 + id * 3.7);
      const gutter = 1 - rnd(id, step, 9) * (l.fire ? 0.22 : 0.08);
      const room = e && limit < Infinity ? clamp((limit - e.d) / (limit * 0.2), 0, 1) : 1;
      const k = l.strength * gutter * room * (l.night ? lit : lerp(l.fire ? 0.6 : 0.28, 1, night)), p = e ? e.p : l.pos;
      pos.set(p.x, p.y, p.z, l.radius);
      col.set(l.color[0] * k, l.color[1] * k, l.color[2] * k);
    }
  }

  Game.effects = {
    build: buildParticles,
    update: function (t, camera) {
      Game.world.each("boats", function (e, i) {
        e.group.position.y = e.baseY + Math.sin(t * 0.9 + i * 1.7) * 0.03;
        e.group.rotation.z = Math.sin(t * 0.7 + i) * 0.02;
      });
      updateParticles(t, camera);
      updateLights(t, camera);
    },
  };
})();
