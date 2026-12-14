// ------------------------------------------------------------------
// Sound. Every sample is generated here at load, at 11 kHz and 8 bits
// like a PS1 sound bank: no files, no licences, works from file://.
//
//   Game.sound.play(name, volume, {x, z})   position is optional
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
    const l1 = band(4);
    bank.lapping = [loop(6, function (t) {
      const wave = Math.pow(0.5 + 0.5 * Math.sin(TAU * t / 2), 3) + 0.5 * Math.pow(0.5 + 0.5 * Math.sin(TAU * t / 1.5 + 2), 4);
      return l1(rnd(), 330 + 260 * wave) * (0.08 + wave);
    })];
    return bank;
  }

  // ---- Playing them -----------------------------------------------

  let ctx = null, master = null, bank = null, muted = false;
  const loops = {};
  const ear = { x: 0, z: 0, rx: 1, rz: 0 }; // position and right-hand side

  function unlock() {
    if (!ctx) {
      const Context = window.AudioContext || window.webkitAudioContext;
      if (!Context) return;
      ctx = new Context();
      master = ctx.createGain();
      master.gain.value = 0;
      master.connect(ctx.destination);
      const made = Game.withSeed(9, makeBank);
      bank = {};
      Object.keys(made).forEach(function (name) {
        bank[name] = made[name].map(function (data) {
          const buffer = ctx.createBuffer(1, data.length, RATE);
          buffer.copyToChannel(data, 0);
          return buffer;
        });
      });
      ["wind", "fire", "lapping"].forEach(function (name) {
        loops[name] = voice(bank[name][0], 0, true);
      });
      // The chapel rings at six, noon and six.
      [[6, 3], [12, 5], [18, 3]].forEach(function (b) {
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

  function play(name, volume, at, reach) {
    if (!ctx || muted) return;
    const h = at ? heard(at, reach || 60) : { level: 1, side: 0 };
    if (h.level <= 0) return;
    const v = voice(pick(bank[name]), (volume == null ? 1 : volume) * h.level);
    v.source.playbackRate.value = name === "bell" ? 1 : 0.93 + Math.random() * 0.14;
    if (v.pan) v.pan.pan.value = h.side;
  }

  function setLoop(name, volume, side) {
    const l = loops[name], now = ctx.currentTime;
    l.gain.gain.setTargetAtTime(volume, now, 0.25);
    if (l.pan) l.pan.pan.setTargetAtTime(side || 0, now, 0.1);
  }

  // ---- What the world sounds like ---------------------------------

  let steps = 0, nextCall = 6, time = 0, tolls = [], quietSince = 0;

  function footstep() {
    const p = Game.player.position, pond = Game.world.nearestWater(p.x, p.z);
    let name = "grass";
    if (pond && Math.hypot(p.x - pond.x, p.z - pond.z) < pond.radius - 0.4) name = "water";
    else if (Game.world.groundAt(p.x, p.z, 1) > 0.55) name = "mud";
    else if (Game.world.groundAt(p.x, p.z, 0) > 0.5) name = "dirt";
    play(name, { grass: 0.2, dirt: 0.34, mud: 0.36, water: 0.4 }[name]);
  }

  function nearestFire() {
    const spot = new THREE.Vector3();
    let best = { level: 0, side: 0 };
    Game.world.each("emitters", function (e) {
      if (e.kind !== "fire") return;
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

    if (Game.player.steps !== steps) footstep();
    steps = Game.player.steps;

    const gust = 0.5 + 0.3 * Math.sin(time * 0.23) + 0.2 * Math.sin(time * 0.61 + 2);
    setLoop("wind", 0.025 + 0.05 * gust, Math.sin(time * 0.11) * 0.4);
    const fire = nearestFire(), water = Game.world.nearestWater(ear.x, ear.z);
    const pond = water ? heard(water, water.radius + 11.5) : { level: 0, side: 0 };
    setLoop("fire", fire.level * 2.2, fire.side);
    setLoop("lapping", pond.level * 0.3, pond.side);

    // Crows by day, an owl after dark, from somewhere around you.
    nextCall -= dt;
    if (nextCall <= 0) {
      const dark = Game.world.night > 0.6, a = Math.random() * TAU, d = 10 + Math.random() * 22;
      const at = { x: ear.x + Math.sin(a) * d, z: ear.z + Math.cos(a) * d };
      play(dark ? "owl" : "caw", dark ? 0.45 : 0.4, at);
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
    update: update,
    get muted() { return muted; },
    get state() { return { ctx: ctx, master: master, bank: bank, loops: loops }; }, // for testing
    toggle: function () {
      muted = !muted;
      Game.toast(muted ? "Sound off" : "Sound on");
    },
  };
})();
