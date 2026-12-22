// ------------------------------------------------------------------
// Sound. Every sample is generated here at load, at 11 kHz and 8 bits
// like a PS1 sound bank: no files, no licences, works from file://.
// (People's voices are made in js/voice.js, finer.)
//
//   Game.sound.play(name, volume, {x, z}, reach, rate)   position optional
//   Game.sound.toggle()                     M key
//   Game.sound.update(dt, camera)           footsteps and ambience
//
// Browsers allow sound only after a click or key press, so everything
// is created on the first one.
// ------------------------------------------------------------------
(function () {
  "use strict";

  const RATE = 11025;
  const TAU = Math.PI * 2;
  const rnd = function () { return Game.rng() * 2 - 1; };
  const pick = function (list) { return list[Math.floor(Math.random() * list.length)]; };

  // ---- Making samples ---------------------------------------------

  // Filter that keeps the sound around `hz`; q sets how narrow.
  function band(q) {
    let low = 0, mid = 0;
    return function (x, hz) {
      const f = 2 * Math.sin(Math.PI * Math.min(hz, RATE * 0.16) / RATE);
      low += f * mid;
      mid += f * (x - low - mid / q);
      return mid;
    };
  }

  // fn(t) -> sample. Scaled to full volume, then crushed to 8 bits.
  function sample(seconds, fn) {
    const n = Math.floor(seconds * RATE), data = new Float32Array(n);
    let peak = 0.001;
    for (let i = 0; i < n; i++) {
      data[i] = fn(i / RATE);
      peak = Math.max(peak, Math.abs(data[i]));
    }
    for (let i = 0; i < n; i++) {
      const tail = Math.min(1, (n - i) / 60); // no click at the end
      data[i] = Math.round(data[i] / peak * tail * 120) / 127;
    }
    return data;
  }

  // Same, with the end blended into the start.
  function loop(seconds, fn) {
    const n = Math.floor(seconds * RATE), fade = Math.floor(RATE * 0.4);
    const raw = sample(seconds + 0.45, fn), data = raw.slice(0, n);
    for (let i = 0; i < fade; i++) {
      const k = i / fade;
      data[i] = raw[i] * Math.sqrt(k) + raw[n + i] * Math.sqrt(1 - k);
    }
    return data;
  }

  function thump(t, hz, decay) { return Math.sin(TAU * hz * t * (1 - t * 1.5)) * Math.exp(-t * decay); }

  function makeBank() {
    const bank = {};
    const times = function (n, make) { return Array.from({ length: n }, function (_, i) { return make(i); }); };

    bank.grass = times(4, function () {
      const f = band(0.9), hz = Game.rand(1150, 1600), second = Game.rand(0.06, 0.09);
      return sample(0.2, function (t) {
        const swish = Math.exp(-t * 30) + 0.7 * (t > second ? Math.exp(-(t - second) * 32) : 0);
        return f(rnd(), hz) * swish;
      });
    });
    // Damp soil: a soft press, then the ground letting go. No pitch and
    // no sharp start, or it turns into a knock on wood.
    const soil = function (wet) {
      return function () {
        const press = band(0.6), squish = band(1.8), hz = Game.rand(230, 300), from = Game.rand(480, 620);
        const lift = Game.rand(0.07, 0.1);
        let bubble = 0;
        return sample(0.34, function (t) {
          const down = Math.min(1, t / 0.014) * Math.exp(-t * 19);
          const up = t < lift ? 0 : Math.min(1, (t - lift) / 0.03) * Math.exp(-(t - lift) * 17);
          // Wet clods part in little bursts, not as an even hiss.
          if (Game.rng() < 170 / RATE) bubble = Game.rand(0.3, 1.5);
          bubble *= 0.986;
          return press(rnd(), hz - t * 350) * down * 1.2 +
            squish(rnd(), from + t * 2400) * (down * 0.3 + up) * bubble * wet;
        });
      };
    };
    bank.dirt = times(5, soil(0.75));
    bank.mud = times(5, soil(1.6));
    bank.water = times(4, function () {
      const f = band(1.6), g = band(6), hz = Game.rand(500, 800);
      return sample(0.42, function (t) {
        return f(rnd(), hz + t * 1500) * Math.exp(-t * 11) +
          g(rnd(), 380 + 500 * Math.abs(Math.sin(t * 23))) * Math.exp(-t * 8) * 0.5;
      });
    });

    bank.caw = times(3, function (k) {
      const f = band(2.2), calls = 2 + (k % 2), base = Game.rand(390, 450);
      let phase = 0;
      return sample(calls * 0.42, function (t) {
        const u = (t % 0.42) / 0.27; // one call, then a breath
        if (u >= 1) return f(0, 1300);
        phase += base * (1.12 - 0.3 * u * u) / RATE;
        const rasp = (phase % 1) * 2 - 1 + rnd() * 0.7;
        return f(rasp, 1250 + 300 * Math.sin(u * Math.PI)) * Math.pow(Math.sin(Math.PI * u), 0.5);
      });
    });
    bank.owl = [sample(2.2, function (t) {
      let out = 0; // hoo... hu-hoooo
      [[0, 0.5], [0.95, 0.16], [1.2, 0.85]].forEach(function (note) {
        const u = (t - note[0]) / note[1];
        if (u <= 0 || u >= 1) return;
        const hz = 345 + 14 * Math.sin(u * Math.PI);
        out += Math.sin(Math.PI * u) * (Math.sin(TAU * hz * t) + rnd() * 0.06);
      });
      return out;
    })];
    bank.bell = [sample(4.5, function (t) { // small, cracked, out of tune
      return [[0.5, 0.5, 0.7], [1, 1, 1], [1.19, 0.7, 1.3], [1.51, 0.45, 1.7], [2.02, 0.6, 2.4], [2.74, 0.35, 4], [4.1, 0.25, 8]]
        .reduce(function (sum, p) {
          return sum + Math.sin(TAU * 392 * p[0] * t) * p[1] * Math.exp(-t * p[2]);
        }, 0) + rnd() * Math.exp(-t * 90);
    })];
    // Hooves: a hollow knock on a beaten road, a dull thump on turf.
    bank.clop = times(4, function () {
      const f = band(3), hz = Game.rand(600, 760), knock = Game.rand(380, 470);
      return sample(0.16, function (t) {
        return thump(t, knock, 55) * 0.9 + f(rnd(), hz) * Math.exp(-t * 70) * 0.8;
      });
    });
    bank.hoofSoft = times(4, function () {
      const f = band(0.8), hz = Game.rand(260, 340);
      return sample(0.2, function (t) {
        return thump(t, Game.rand(150, 180), 30) * 0.7 + f(rnd(), hz - t * 400) * Math.min(1, t / 0.01) * Math.exp(-t * 26);
      });
    });
    bank.thud = [sample(0.4, function (t) { return thump(t, 95, 14) + rnd() * 0.4 * Math.exp(-t * 60); })];
    bank.click = [sample(0.07, function (t) { return thump(t, 420, 60) + rnd() * 0.3 * Math.exp(-t * 160); })];
    bank.shutter = [sample(0.16, function (t) {
      return rnd() * (Math.exp(-t * 130) + (t > 0.08 ? 0.8 * Math.exp(-(t - 0.08) * 110) : 0));
    })];

    const w1 = band(1.4), w2 = band(5);
    bank.wind = [loop(9, function (t) {
      const a = Math.sin(TAU * t / 9), b = Math.sin(TAU * t / 4.5 + 1);
      return w1(rnd(), 230 + 70 * a) + w2(rnd(), 480 + 130 * b) * 0.13 * (1 + a);
    })];
    const f1 = band(0.8), f2 = band(1.2);
    let pop = 0;
    bank.fire = [loop(5, function () {
      if (Game.rng() < 11 / RATE) pop = Game.rand(0.5, 2.6);
      pop *= 0.975;
      return f1(rnd(), 150) * 0.9 + f2(rnd(), 1500) * (pop + 0.05);
    })];
    // Iron tyres on a dirt road: a low grumble, wheels knocking over
    // stones now and then, and a few creaks of the bed. A creak is wood
    // sticking and slipping: a slow, uneven train of clicks through the
    // hollow of the boards, not a tone, so it never turns into a beep.
    const r1 = band(1.2), r2 = band(3), r3 = band(1.5);
    const creaks = [[0.7, 0.34, 55, 520], [3.3, 0.22, 80, 640], [5.6, 0.3, 45, 450]]; // at, seconds, clicks/s, body Hz
    let knock = 0, slip = 0, lastClick = 0;
    bank.rumble = [loop(7, function (t) {
      if (Game.rng() < 3 / RATE) knock = Game.rand(0.5, 1.2);
      knock *= Math.exp(-28 / RATE);
      let creak = 0, body = 550;
      creaks.forEach(function (c) {
        const u = (t - c[0]) / c[1];
        if (u <= 0 || u >= 1) return;
        body = c[3];
        const click = Math.floor(t * c[2] * (1 + 0.25 * Math.sin(u * 9)));
        if (click !== lastClick) { lastClick = click; slip = Game.rand(0.4, 1); }
        creak = Math.sin(Math.PI * u) * slip;
      });
      slip *= Math.exp(-900 / RATE);
      return r1(rnd(), 95 + 25 * Math.sin(TAU * t * 2)) * 1.2 +
        r3(rnd(), 170) * knock * 0.9 +
        r2(rnd() * creak, body) * 0.6;
    })];

    // The horse: a snort (air blown out through the nose, lips
    // fluttering), a grunt (a short low voice, as with effort), and a
    // nicker (a low, soft "huh-huh-huh").
    bank.snort = times(3, function () {
      const f = band(1.4), hz = Game.rand(700, 950), flutter = Game.rand(22, 32), long = Game.rand(0.45, 0.7);
      return sample(long, function (t) {
        const u = t / long, env = Math.min(1, t / 0.03) * Math.pow(1 - u, 1.6);
        return f(rnd(), hz - u * 300) * env * (0.55 + 0.45 * Math.sin(TAU * flutter * t));
      });
    });
    const voiced = function (seconds, pitch, drop, beats) {
      const f = band(2), g = band(4), breath = band(1);
      let phase = 0;
      return sample(seconds, function (t) {
        const u = t / seconds;
        phase += (pitch - drop * u) * (1 + 0.04 * rnd()) / RATE;
        const saw = (phase % 1) * 2 - 1;
        const pulse = beats ? Math.pow(0.5 + 0.5 * Math.cos(TAU * beats * t), 2) : 1;
        const env = Math.min(1, t / 0.04) * Math.pow(1 - u, 1.2) * pulse;
        return (f(saw, 380) + g(saw, 900) * 0.35 + breath(rnd(), 600) * 0.35) * env;
      });
    };
    // A rearing horse's scream: a high, shrill whinny falling away in a
    // shaking warble, two rough voices beating together, ending in a
    // rattling flutter low in the throat.
    bank.scream = times(2, function () {
      const T = Game.rand(1.35, 1.6), top = Game.rand(880, 990);
      const f1 = band(3), f2 = band(4), f3 = band(1.2), air = band(0.8);
      let p1 = 0, p2 = 0;
      return sample(T, function (t) {
        const u = t / T, rise = Math.min(1, t / 0.08);
        const fall = u < 0.7 ? 1 - 0.5 * (u / 0.7) : 0.5 - 0.2 * ((u - 0.7) / 0.3);
        const warble = 1 + (0.04 + 0.1 * u) * Math.sin(TAU * (10 + 4 * u) * t);
        const hz = top * (0.75 + 0.25 * rise) * fall * warble;
        p1 += hz / RATE; p2 += hz * 1.013 / RATE;
        const voice = (p1 % 1) * 2 - 1 + 0.6 * ((p2 % 1) * 2 - 1) + rnd() * 0.35;
        const rattle = u > 0.65 ? 0.55 + 0.45 * Math.sin(TAU * 15 * t) : 1;
        const env = Math.min(1, t / 0.05) * Math.pow(1 - u, 0.6) * rattle;
        return (f1(voice, hz) * 0.8 + f3(voice, 1100) * 0.6 + f2(voice, 2400) * 0.5 + air(rnd(), 1800) * 0.25) * env;
      });
    });
    bank.grunt = times(3, function () { return voiced(Game.rand(0.3, 0.45), Game.rand(85, 110), 20, 0); });
    bank.nicker = times(2, function () { return voiced(Game.rand(0.7, 0.9), Game.rand(110, 135), 25, Game.rand(7, 9)); });
    // The hoe going into the ground: the thud of the blow, the blade
    // cutting damp soil, clods falling apart; now and then a stone.
    bank.hoe = times(5, function (k) {
      const cut = band(0.8), crumbs = band(1.4), hz = Game.rand(78, 96), bright = Game.rand(1000, 1400), stone = k === 4 ? 0.22 : 0;
      let crumb = 0;
      return sample(0.42, function (t) {
        if (Game.rng() < 120 * Math.exp(-t * 7) / RATE) crumb = Game.rand(0.3, 1);
        crumb *= 0.978;
        return thump(t, hz, 24) * 0.9 + cut(rnd(), bright - t * 2600) * Math.exp(-t * 34) * 1.5 +
          crumbs(rnd(), 1100) * crumb * (t > 0.03 ? 0.7 : 0) + Math.sin(TAU * 2350 * t) * Math.exp(-t * 45) * stone;
      });
    });
    // ... and dragged back through it.
    bank.drag = times(3, function () {
      const earth = band(0.7), grit = band(1.8), hz = Game.rand(420, 560);
      let bit = 0;
      return sample(0.5, function (t) {
        if (Game.rng() < 210 / RATE) bit = Game.rand(0.2, 1);
        bit *= 0.98;
        const u = t / 0.5, swell = Math.sin(Math.PI * Math.pow(u, 0.7));
        return (earth(rnd(), hz) * 0.8 + grit(rnd(), 1300 + 500 * u) * bit) * swell;
      });
    });
    // A plank door: the latch, a dry creak of the hinge, wood on wood.
    bank.door = times(2, function () {
      const body = band(3), hz = Game.rand(430, 560);
      let last = 0, slip = 0;
      return sample(0.62, function (t) {
        const click = Math.floor(t * (60 + 50 * Math.sin(t * 7)));
        if (click !== last) { last = click; slip = t > 0.08 && t < 0.42 ? Game.rand(0.3, 1) : 0; }
        slip *= Math.exp(-800 / RATE);
        return body(rnd() * slip, hz + 200 * t) * 1.3 + (t < 0.05 ? thump(t, 500, 90) * 0.3 : 0) + (t > 0.46 ? thump(t - 0.46, 120, 26) * 0.9 : 0);
      });
    });
    const l1 = band(4);
    // Things handled: a weapon through the air, wood struck, cloth and
    // straps, and the small knock of something set down on a board.
    const handling = Game.rng; Game.rng = Game.makeRng(31); // (the sounds after it stay as they were)
    bank.swish = times(3, function () {
      const air = band(1.1), hiss = band(0.8), hz = Game.rand(420, 520);
      return sample(0.26, function (t) {
        const u = t / 0.26, swell = Math.pow(Math.sin(Math.PI * Math.pow(u, 0.8)), 2);
        return (air(rnd(), hz + 700 * swell) + hiss(rnd(), 1900) * 0.3) * swell;
      });
    });
    bank.knock = times(3, function () {
      const f = band(4), hz = Game.rand(300, 390);
      return sample(0.24, function (t) {
        return thump(t, hz * 0.55, 26) * 0.9 + f(rnd(), hz * 2.2) * Math.exp(-t * 60) * 1.4;
      });
    });
    bank.rustle = times(3, function () {
      const f = band(0.9);
      let fold = 0;
      return sample(0.34, function (t) {
        if (Game.rng() < 70 / RATE) fold = Game.rand(0.3, 1);
        fold *= 0.994;
        return f(rnd(), 900 + 500 * fold) * fold * Math.sin(Math.PI * t / 0.34);
      });
    });
    bank.tock = times(3, function () {
      const hz = Game.rand(250, 310);
      return sample(0.09, function (t) { return thump(t, hz, 62) + rnd() * 0.25 * Math.exp(-t * 220); });
    });
    Game.rng = handling;
    bank.lapping = [loop(6, function (t) {
      const wave = Math.pow(0.5 + 0.5 * Math.sin(TAU * t / 2), 3) + 0.5 * Math.pow(0.5 + 0.5 * Math.sin(TAU * t / 1.5 + 2), 4);
      return l1(rnd(), 330 + 260 * wave) * (0.08 + wave);
    })];
    // Rain: a soft hiss, and drops ticking close by. Sample rate is
    // low, so the hiss sits in the middle, a bit like radio static.
    const h1 = band(0.7), h2 = band(2.5);
    let tick = 0;
    bank.rain = [loop(6, function (t) {
      if (Game.rng() < 40 / RATE) tick = Game.rand(0.3, 1);
      tick *= 0.93;
      const swell = 0.85 + 0.15 * Math.sin(TAU * t / 3);
      return h1(rnd(), 1300) * swell + h2(rnd(), 2200 + 600 * Game.rng()) * tick * 0.7;
    })];
    return bank;
  }

  // ---- Playing them -----------------------------------------------

  let ctx = null, master = null, bank = null, muted = false;
  const loops = {}, last = {};
  const ear = { x: 0, z: 0, rx: 1, rz: 0 }; // position and right-hand side

  function fill(made) {
    Object.keys(made).forEach(function (name) {
      bank[name] = made[name].map(function (data) {
        const buffer = ctx.createBuffer(1, data.length, data.rate || RATE);
        buffer.copyToChannel(data, 0);
        return buffer;
      });
    });
  }
  // What people say, in the language they speak now (js/voice.js).
  function revoice() { if (bank && Game.voice) fill(Game.voice.bank()); }
  function unlock() {
    if (!ctx) {
      const Context = window.AudioContext || window.webkitAudioContext;
      if (!Context) return;
      ctx = new Context();
      master = ctx.createGain();
      master.gain.value = 0;
      master.connect(ctx.destination);
      bank = {};
      fill(Game.withSeed(9, makeBank));
      revoice();
      ["wind", "fire", "lapping", "rumble", "rain"].forEach(function (name) {
        loops[name] = voice(bank[name][0], 0, true);
      });
      // The chapel rings at six, noon and six.
      if (Game.time) [[6, 3], [12, 5], [18, 3]].forEach(function (b) {
        Game.time.at(b[0], function () { for (let i = 0; i < b[1]; i++) tolls.push(time + i * 2.3); });
      });
    }
    if (ctx.state === "suspended" && !document.hidden) ctx.resume();
  }
  ["pointerdown", "keydown", "click"].forEach(function (type) {
    window.addEventListener(type, unlock, true);
  });
  document.addEventListener("visibilitychange", function () {
    if (ctx && document.hidden) ctx.suspend(); // update() wakes it again
  });

  function voice(buffer, volume, looping) {
    const source = ctx.createBufferSource(), gain = ctx.createGain();
    source.buffer = buffer;
    source.loop = !!looping;
    gain.gain.value = volume;
    let out = gain, pan = null;
    if (ctx.createStereoPanner) {
      pan = ctx.createStereoPanner();
      gain.connect(pan);
      out = pan;
    }
    source.connect(gain);
    out.connect(master);
    source.start();
    return { source: source, gain: gain, pan: pan };
  }

  // Loudness 0..1 and side -1..1 of something in the world.
  function heard(at, reach) {
    const dx = at.x - ear.x, dz = at.z - ear.z, d = Math.hypot(dx, dz);
    const near = Math.max(0, 1 - d / reach);
    return { level: near * near, side: d < 0.5 ? 0 : (dx * ear.rx + dz * ear.rz) / Math.max(d, 4) * 0.8 };
  }

  // Returns how long it lasts, in seconds (0: not heard). `rate`: faster
  // and higher (1.1) or slower and lower than it is; without it, a
  // little of either, so no two sound the same.
  function play(name, volume, at, reach, rate) {
    if (!ctx || muted) return 0;
    const h = at ? heard(at, reach || 60) : { level: 1, side: 0 };
    if (h.level <= 0) return 0;
    let sound = pick(bank[name]);
    if (sound === last[name] && bank[name].length > 2) sound = pick(bank[name]); // (rarely the same twice running)
    last[name] = sound;
    const v = voice(sound, (volume == null ? 1 : volume) * h.level);
    v.source.playbackRate.value = rate || (name === "bell" ? 1 : 0.93 + Math.random() * 0.14);
    if (v.pan) v.pan.pan.value = h.side;
    return sound.duration / v.source.playbackRate.value;
  }

  function setLoop(name, volume, side) {
    const l = loops[name], now = ctx.currentTime;
    l.gain.gain.setTargetAtTime(volume, now, 0.25);
    if (l.pan) l.pan.pan.setTargetAtTime(side || 0, now, 0.1);
  }

  // ---- What the world sounds like ---------------------------------

  let steps = 0, nextCall = 6, time = 0, tolls = [], quietSince = 0;

  // A foot coming down at p: grass, dirt, mud or water. `share`: how loud
  // beside the player's own; with it, it is heard from where it is.
  function footstep(p, share) {
    const pond = Game.world.waterAt(p.x, p.z);
    let name = "grass";
    if (pond && pond.edge > 0.4 && Game.world.heightAt(p.x, p.z) < pond.y) name = "water";
    else if (Game.world.groundAt(p.x, p.z, 1) > 0.55) name = "mud";
    else if (Game.world.groundAt(p.x, p.z, 0) > 0.5) name = "dirt";
    const loud = { grass: 0.2, dirt: 0.34, mud: 0.36, water: 0.4 }[name];
    if (share == null) play(name, loud); else play(name, loud * share, p, 17);
  }

  function nearestFire() {
    const spot = new THREE.Vector3();
    let best = { level: 0, side: 0 };
    Game.world.each("emitters", function (e) {
      if (e.kind !== "fire" || (e.night && Game.uniforms.uLamp.value <= 0)) return;
      const h = heard(e.anchor.getWorldPosition(spot), 15);
      if (h.level > best.level) best = h;
    });
    return best;
  }

  function update(dt, camera) {
    if (!ctx) return;
    ear.x = camera.position.x;
    ear.z = camera.position.z;
    ear.rx = Math.cos(camera.rotation.y);
    ear.rz = -Math.sin(camera.rotation.y);

    // On the title and pause screens: fade out, then stop everything
    // where it is, so a bell carries on after the pause.
    const playing = document.body.classList.contains("playing");
    master.gain.setTargetAtTime(playing && !muted ? Game.CONFIG.soundVolume : 0, ctx.currentTime, playing ? 0.15 : 0.04);
    if (!playing) {
      quietSince = quietSince || performance.now();
      if (performance.now() - quietSince > 300 && ctx.state === "running") ctx.suspend();
      steps = Game.player.steps;
      return;
    }
    quietSince = 0;
    if (ctx.state === "suspended" && !document.hidden) ctx.resume();
    time += dt;

    if (Game.player.steps !== steps) footstep(Game.player.position);
    steps = Game.player.steps;

    const gust = 0.5 + 0.3 * Math.sin(time * 0.23) + 0.2 * Math.sin(time * 0.61 + 2);
    const rain = Game.weather ? Game.weather.rain : 0;
    setLoop("wind", (0.025 + 0.05 * gust) * (1 + rain * 0.8), Math.sin(time * 0.11) * 0.4);
    setLoop("rain", rain * 0.16);
    const fire = nearestFire(), water = Game.world.nearestWater(ear.x, ear.z, 16);
    const pond = water ? heard(water, water.radius + 11.5) : { level: 0, side: 0 };
    setLoop("fire", fire.level * 2.2, fire.side);
    setLoop("lapping", pond.level * 0.3, pond.side);
    const cart = Game.wagons && Game.wagons.rumble(ear), wheels = cart ? heard(cart, 40) : null;
    setLoop("rumble", cart ? cart.level * (Game.player.riding ? 0.32 : 0.5 * wheels.level) : 0, wheels ? wheels.side : 0);

    // Crows by day, an owl after dark, from somewhere around you.
    nextCall -= dt;
    if (nextCall <= 0) {
      const dark = Game.world.night > 0.6, a = Math.random() * TAU, d = 10 + Math.random() * 22;
      const at = { x: ear.x + Math.sin(a) * d, z: ear.z + Math.cos(a) * d };
      if (rain < 0.5) play(dark ? "owl" : "caw", dark ? 0.45 : 0.4, at); // birds keep quiet in the rain
      nextCall = dark ? 14 + Math.random() * 22 : 8 + Math.random() * 18;
    }

    if (tolls.length && time >= tolls[0]) {
      tolls.shift();
      const chapel = Game.world.nearest("chapel", ear.x, ear.z);
      if (chapel) play("bell", 0.75, chapel, 130);
    }
  }

  Game.sound = {
    play: play,
    revoice: revoice,
    // Hooves coming down at x, z: `count` of them at once.
    hoof: function (x, z, trot, count) {
      const name = Game.world.groundAt(x, z, 0) > 0.5 && Game.world.groundAt(x, z, 1) < 0.55 ? "clop" : "hoofSoft";
      play(name, (0.22 + trot * 0.12) * Math.min(1.5, count), { x: x, z: z }, 45);
    },
    // Somebody else's foot coming down (js/people.js).
    tread: function (at, share) { if (ctx && Math.hypot(at.x - ear.x, at.z - ear.z) < 17) footstep(at, share); },
    update: update,
    // For dev pages with no world (the model lab): play a sound as it is,
    // at full volume. Returns how long it lasts.
    preview: function (name, volume) {
      unlock();
      if (!ctx) return 0;
      master.gain.value = 1;
      return play(name, volume == null ? 0.6 : volume);
    },
    get muted() { return muted; },
    get state() { return { ctx: ctx, master: master, bank: bank, loops: loops }; }, // for testing
    toggle: function () {
      muted = !muted;
      Game.toast(muted ? "Sound off" : "Sound on");
    },
  };
})();
