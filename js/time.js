// ------------------------------------------------------------------
// Daylight cycle. Keyframed sky and light, blended over 24 hours.
// There is no golden hour and no blue sky: days are the colour of old
// bone, nights close to black, and only fire is warm.
//
// Jump around with the command palette (Enter): "time dawn",
// "time night", "time 21:30", "time pause", ...
// ------------------------------------------------------------------
(function () {
  "use strict";

  // hour, horizon/fog, zenith, cloud rims, sky light, ground light, sun light, night
  const STOPS = [
    [0.0, "#101318", "#060709", "#171a1f", "#22262d", "#101215", "#12161c", 1],
    [5.0, "#15181c", "#08090c", "#1d2024", "#282c32", "#131518", "#14171c", 1],
    [6.8, "#6d6a62", "#35363a", "#85807a", "#7a7873", "#403d39", "#28241f", 0.3],
    [9.0, "#97958c", "#54575a", "#b3afa2", "#b4b0a6", "#6b675d", "#524c40", 0],
    [13.0, "#a8a598", "#666a6b", "#c2beb0", "#c0bcb0", "#777264", "#625b4a", 0],
    [16.5, "#959085", "#4b4e51", "#aea899", "#b3ada0", "#6a6558", "#5c5445", 0],
    [18.4, "#6c655a", "#302f30", "#837869", "#77716a", "#403b36", "#302820", 0.35],
    [20.0, "#16181c", "#090a0d", "#202226", "#2b2e34", "#15171a", "#14171d", 1],
    [24.0, "#101318", "#060709", "#171a1f", "#22262d", "#101215", "#12161c", 1],
  ].map(function (s) {
    const hex = function (v) { // display colours, no conversion
      const n = parseInt(v.slice(1), 16);
      return new THREE.Color().setRGB((n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255);
    };
    return {
      hour: s[0], horizon: hex(s[1]), zenith: hex(s[2]), cloud: hex(s[3]),
      sky: hex(s[4]), ground: hex(s[5]), sun: hex(s[6]), night: s[7],
    };
  });

  let hour = Game.CONFIG.startHour;
  let paused = false;
  let speedMultiplier = 1;
  let fogOffset = 0;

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
    const U = Game.uniforms, S = Game.world.skyUniforms;
    let i = 0;
    while (i < STOPS.length - 2 && STOPS[i + 1].hour <= hour) i++;
    const a = STOPS[i], b = STOPS[i + 1], t = (hour - a.hour) / (b.hour - a.hour);
    const mix = function (key, target) { target.copy(a[key]).lerp(b[key], t); };
    const night = Game.lerp(a.night, b.night, t);

    mix("horizon", U.uFogColor.value);
    mix("zenith", S.uZenith.value);
    mix("cloud", S.uCloud.value);
    mix("sky", U.uAmbientSky.value);
    mix("ground", U.uAmbientGround.value);
    mix("sun", U.uSunColor.value);
    Game.world.night = night;
    U.uGlow.value = Game.lerp(0.42, 0.95, night);

    // Sun from ~06:00 in the east to ~19:00 in the west; then the moon.
    const day = ((hour - 6) / 13) * Math.PI;
    const moon = (((hour < 12 ? hour + 24 : hour) - 19) / 11) * Math.PI;
    S.uMoonDir.value.set(Math.cos(moon) * 0.9, Math.max(0.05, Math.sin(moon)) * 0.5 + 0.06, -0.75).normalize();
    if (Math.sin(day) > 0) {
      U.uSunDir.value.set(Math.cos(day), Math.sin(day) * 0.8 + 0.25, 0.5).normalize();
    } else {
      U.uSunDir.value.copy(S.uMoonDir.value);
    }
    S.uNight.value = Game.smoothstep(0.35, 1, night);

    U.uFogNear.value = Game.lerp(Game.CONFIG.fogNear, 2, night);
    U.uFogFar.value = Game.clamp(
      Game.lerp(Game.CONFIG.fogFar, Game.CONFIG.fogFar * 0.8, night) + fogOffset, 20, 200);
  }

  function fogLabel() { return Math.round(Game.uniforms.uFogFar.value); }

  Game.time = {
    get hour() { return hour; },
    init: apply,
    setHour: function (h) { hour = ((h % 24) + 24) % 24; apply(); },
    setPaused: function (value) { paused = value; },
    setSpeed: function (multiplier) { speedMultiplier = multiplier; },
    resetFog: function () { fogOffset = 0; apply(); return fogLabel(); },
    adjustFog: function (delta) {
      fogOffset = Game.clamp(fogOffset + delta, -40, 120);
      apply();
      return fogLabel();
    },
    label: function () {
      const hh = Math.floor(hour), mm = Math.floor((hour - hh) * 60);
      return String(hh).padStart(2, "0") + ":" + String(mm).padStart(2, "0") +
        " · " + phaseName(hour) + (paused ? " · paused" : "");
    },
    update: function (dt) {
      if (!paused) {
        hour = (hour + (dt * 24 * speedMultiplier) / Game.CONFIG.dayLengthSeconds) % 24;
      }
      apply();
    },
  };
})();
