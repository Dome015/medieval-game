// ------------------------------------------------------------------
// Daylight cycle. Keyframed sky/fog/light colours interpolated over
// 24 hours; the sun arcs east to west, moonlight and stars take over
// at night, and lanterns/windows warm up as it gets dark.
//
// Jump around with the command palette (` key): "time dawn",
// "time dusk", "time night", "time 21:30", "time pause", ...
// ------------------------------------------------------------------
(function () {
  "use strict";

  // hour, sky horizon, sky zenith, fog, sun colour, sun intensity, hemisphere intensity
  const STOPS = [
    // Deliberately no golden hour: dawn and dusk are just greyer,
    // dimmer versions of daytime. Midday is a little brighter than
    // afternoon, but the whole cycle stays bleak and overcast.
    [0.0, 0x1a242c, 0x0b131a, 0x141f26, 0x8fa8c8, 0.0, 0.18],
    [5.0, 0x232f36, 0x111b23, 0x1a262e, 0x8fa8c8, 0.0, 0.2],
    [7.0, 0x7e8d90, 0x4c5e6c, 0x77868a, 0xd8d8cc, 0.72, 0.5],
    [9.5, 0x96a49e, 0x617789, 0x8fa09a, 0xe6e4d4, 1.22, 0.8],
    [13.0, 0xa2aea6, 0x6b8091, 0x9aa9a2, 0xf0ecd8, 1.48, 0.96],
    [16.5, 0x8d9991, 0x576b7a, 0x8b9890, 0xe2ddca, 1.1, 0.76],
    [18.5, 0x6f7f84, 0x425463, 0x66767c, 0xd5d5c6, 0.52, 0.46],
    [20.0, 0x2c3942, 0x141f28, 0x222f38, 0x8fa8c8, 0.0, 0.24],
    [24.0, 0x1a242c, 0x0b131a, 0x141f26, 0x8fa8c8, 0.0, 0.18],
  ].map(function (s) {
    return {
      hour: s[0],
      horizon: new THREE.Color(s[1]),
      zenith: new THREE.Color(s[2]),
      fog: new THREE.Color(s[3]),
      sun: new THREE.Color(s[4]),
      sunIntensity: s[5],
      hemiIntensity: s[6],
    };
  });

  let scene = null;
  let sun = null;
  let hemisphere = null;
  let stars = null;
  let moon = null;
  let hour = Game.CONFIG.startHour;
  let paused = false;
  let speedMultiplier = 1;
  let fogOffset = 0;

  function sampleStops(h) {
    let i = 0;
    while (i < STOPS.length - 2 && STOPS[i + 1].hour <= h) i++;
    const a = STOPS[i];
    const b = STOPS[i + 1];
    const t = (h - a.hour) / (b.hour - a.hour);
    return { a: a, b: b, t: t };
  }

  function phaseName(h) {
    if (h < 5) return "night";
    if (h < 7.5) return "dawn";
    if (h < 11.5) return "morning";
    if (h < 15) return "midday";
    if (h < 18) return "afternoon";
    if (h < 20) return "dusk";
    return "night";
  }

  function apply() {
    const s = sampleStops(hour);
    const mix = function (key, target) {
      target.copy(s.a[key]).lerp(s.b[key], s.t);
    };

    const uniforms = Game.world.skyUniforms;
    if (uniforms) {
      mix("horizon", uniforms.horizon.value);
      mix("zenith", uniforms.zenith.value);
    }
    mix("fog", scene.fog.color);

    // Sun path: rises ~06:00 in the east, sets ~19:00 in the west.
    const dayAngle = ((hour - 6) / 13) * Math.PI;
    const elevation = Math.sin(dayAngle);
    const daylight = Game.clamp(elevation * 3 + 0.28, 0, 1);
    const sunIntensity = Game.lerp(s.a.sunIntensity, s.b.sunIntensity, s.t);
    const hemiIntensity = Game.lerp(s.a.hemiIntensity, s.b.hemiIntensity, s.t);

    if (elevation > -0.08) {
      sun.position.set(
        Math.cos(dayAngle) * 70,
        Math.max(elevation, 0.02) * 62 + 4,
        34
      );
      mix("sun", sun.color);
      sun.intensity = sunIntensity;
    } else {
      // Moonlight: same directional light, cold and faint, from the east.
      const moonAngle = ((hour < 12 ? hour + 24 : hour) - 19.5) / 10.5 * Math.PI;
      sun.position.set(Math.cos(moonAngle) * 60, Math.sin(moonAngle) * 55 + 12, -30);
      sun.color.setHex(0x93aacd);
      sun.intensity = 0.32;
    }
    hemisphere.intensity = hemiIntensity;
    hemisphere.color.setHex(0xd6e0da).lerp(new THREE.Color(0x54687e), 1 - daylight);
    hemisphere.groundColor.setHex(0x5c6650).lerp(new THREE.Color(0x232b26), 1 - daylight);

    // Fog pulls in a little at night; +/- keys offset the far plane.
    scene.fog.near = Game.lerp(15, Game.CONFIG.fogNear, daylight);
    scene.fog.far = Game.clamp(
      Game.lerp(50, Game.CONFIG.fogFar, daylight) + fogOffset,
      30, 170
    );

    // Lanterns, campfire and lit windows take over after dark.
    const night = 1 - daylight;
    const flicker = 0.92 + Math.sin(performance.now() * 0.011) * 0.08;
    Game.world.lanternLights.forEach(function (entry) {
      const strength = entry.flicker
        ? 0.55 + night * 0.75 // campfire burns all day, matters at night
        : 0.12 + night * 1.25;
      entry.light.intensity = entry.base * strength * (entry.flicker ? flicker : 1);
      if (entry.mesh) {
        const glow = 0.45 + night * 0.55;
        entry.mesh.material.color.setRGB(glow, glow * 0.7, glow * 0.36);
      }
    });
    Game.world.cloudMaterials.forEach(function (entry) {
      entry.material.color.copy(entry.day)
        .lerp(new THREE.Color(0x232e36), night * 0.92);
    });
    Game.world.smokeMaterials.forEach(function (material) {
      const shade = 0.22 + daylight * 0.62;
      material.color.setRGB(shade, shade * 1.02, shade);
    });
    Game.world.windowMaterials.forEach(function (material) {
      const glow = 0.5 + night * 0.5;
      material.color.setScalar(glow);
    });

    if (stars) stars.material.opacity = Game.clamp(night * 1.25 - 0.38, 0, 0.85);
    if (moon) {
      const moonAngle = ((hour < 12 ? hour + 24 : hour) - 19.5) / 10.5 * Math.PI;
      moon.position.set(
        Math.cos(moonAngle) * 195,
        Math.sin(moonAngle) * 150 + 35,
        -120
      );
      moon.material.opacity = Game.clamp(night * 1.5 - 0.2, 0, 1);
      moon.lookAt(0, 10, 0);
    }
  }

  Game.time = {
    get hour() { return hour; },
    get paused() { return paused; },

    init: function (sceneRef, sunRef, hemisphereRef) {
      scene = sceneRef;
      sun = sunRef;
      hemisphere = hemisphereRef;

      // Stars on the sky dome, faded in at night.
      const starCount = 650;
      const positions = new Float32Array(starCount * 3);
      for (let i = 0; i < starCount; i++) {
        const theta = Game.rng() * Math.PI * 2;
        const y = Math.pow(Game.rng(), 0.65); // bias towards overhead
        const r = Math.sqrt(1 - y * y) * 215;
        positions[i * 3] = Math.cos(theta) * r;
        positions[i * 3 + 1] = y * 215 + 4;
        positions[i * 3 + 2] = Math.sin(theta) * r;
      }
      const starGeo = new THREE.BufferGeometry();
      starGeo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
      stars = new THREE.Points(
        starGeo,
        new THREE.PointsMaterial({
          color: 0xdfe6ea,
          size: 1.05,
          sizeAttenuation: false,
          transparent: true,
          opacity: 0,
          fog: false,
          depthWrite: false,
        })
      );
      scene.add(stars);

      moon = new THREE.Mesh(
        new THREE.CircleGeometry(9, 14),
        new THREE.MeshBasicMaterial({
          color: 0xd9e0dc,
          transparent: true,
          opacity: 0,
          fog: false,
          depthWrite: false,
        })
      );
      scene.add(moon);

      apply();
    },

    setHour: function (h) {
      hour = ((h % 24) + 24) % 24;
      apply();
    },
    setPaused: function (value) { paused = value; },
    setSpeed: function (multiplier) { speedMultiplier = multiplier; },
    resetFog: function () {
      fogOffset = 0;
      apply();
      return Math.round(scene.fog.far);
    },
    adjustFog: function (delta) {
      fogOffset = Game.clamp(fogOffset + delta, -30, 90);
      apply();
      return Math.round(scene.fog.far);
    },

    label: function () {
      const hh = Math.floor(hour);
      const mm = Math.floor((hour - hh) * 60);
      return (
        String(hh).padStart(2, "0") + ":" + String(mm).padStart(2, "0") +
        " · " + phaseName(hour) + (paused ? " · paused" : "")
      );
    },

    update: function (dt) {
      if (!paused) {
        hour = (hour + (dt * 24 * speedMultiplier) / Game.CONFIG.dayLengthSeconds) % 24;
      }
      apply();
    },
  };
})();
