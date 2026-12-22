// ------------------------------------------------------------------
// Voices: people talking in a language nobody knows. Whole phrases,
// spoken in one breath, are worked out here at load the way a throat
// and mouth make them; js/sound.js plays them.
//
//   Game.voice.bank()    { talkM, talkF, humM, humF }: lists of samples,
//                        at Game.voice.RATE (finishes them if need be)
//   Game.voice.phrase(voice, words, tune, seed)   one of them
//
// How it works. The words (WORDS) are spelt in sounds (SOUNDS). Each
// sound says where the mouth's resonances (formants) should be, how
// much voice, breath and hiss it has, and for how long; the mouth glides
// from one to the next and never quite arrives, which is most of what
// tells a voice from a machine. The rest is the throat: it opens and
// shuts softly (glottal pulses, not a buzz), never twice quite alike,
// with breath in between, and its pitch rises on the stressed syllables
// and sinks towards the end of the sentence.
//
// There are two languages (LANGUAGES): the plain one nobody can place, and
// one made to sound like the dialects of Calabria (words that mean nothing,
// with their sounds, endings and tune). Game.CONFIG.calabrianVoices says
// which to start with; the command "voices calabrian" changes it, and the
// browser remembers.
//   Game.voice.calabrian         whether they speak the second
//   Game.voice.setCalabrian(on)
// ------------------------------------------------------------------
(function () {
  "use strict";
  const RATE = 22050, TAU = Math.PI * 2;
  const FRAME = 64;               // samples between moves of the mouth: 3 ms
  const lerp = function (a, b, k) { return a + (b - a) * k; };
  const clamp = function (x, a, b) { return Math.max(a, Math.min(b, x)); };

  // ---- Sounds ----------------------------------------------------------
  // f: the first three resonances (a man's, Hz). v: voice, h: breath
  // through the mouth, s: hiss [loudness, Hz, width]. ms: how long.
  // Two sets of resonances: the mouth moves from one to the other.
  const vowel = function (f, g, ms) { return { f: f, g: g, v: 1, h: 0, ms: ms || 95, vowel: true }; };
  const SOUNDS = {
    a: vowel([740, 1180, 2520]), e: vowel([540, 1780, 2500]), i: vowel([310, 2180, 2850]),
    o: vowel([500, 900, 2450]), u: vowel([340, 980, 2300]), "@": vowel([510, 1420, 2450], null, 62), // (@: as in "the")
    A: vowel([740, 1200, 2520], [420, 1950, 2600], 150), // as in "my"
    O: vowel([560, 980, 2450], [380, 850, 2300], 140),   // "go"
    E: vowel([540, 1780, 2500], [350, 2150, 2700], 135), // "day"
    m: { f: [270, 1000, 2200], v: 0.5, nose: 1, ms: 70 }, n: { f: [280, 1600, 2500], v: 0.5, nose: 1, ms: 62 },
    l: { f: [360, 1150, 2650], v: 0.62, ms: 58 }, r: { f: [370, 1220, 1720], v: 0.66, ms: 62 },
    w: { f: [310, 720, 2250], v: 0.6, ms: 62 }, y: { f: [290, 2150, 2900], v: 0.62, ms: 55 },
    b: { f: [230, 900, 2250], v: 0.1, ms: 55, burst: [0.32, 900, 900] }, d: { f: [230, 1700, 2600], v: 0.1, ms: 48, burst: [0.36, 3300, 1800] },
    g: { f: [230, 1750, 2300], v: 0.1, ms: 55, burst: [0.36, 1900, 900] },
    p: { f: [300, 900, 2250], v: 0, ms: 62, burst: [0.42, 1000, 1000], puff: 32 }, t: { f: [320, 1750, 2650], v: 0, ms: 56, burst: [0.6, 4200, 2200], puff: 38 },
    k: { f: [320, 1750, 2300], v: 0, ms: 62, burst: [0.55, 1900, 900], puff: 42 },
    s: { f: [320, 1700, 2600], v: 0, s: [0.34, 5800, 2400], ms: 92 }, z: { f: [280, 1700, 2600], v: 0.35, s: [0.15, 5600, 2400], ms: 66 },
    S: { f: [320, 1850, 2500], v: 0, s: [0.42, 3000, 1500], ms: 95 }, // "sh"
    f: { f: [320, 1000, 2250], v: 0, s: [0.1, 4200, 5000], ms: 80 }, v: { f: [280, 1000, 2250], v: 0.42, s: [0.04, 4200, 5000], ms: 55 },
    h: { f: null, v: 0.06, h: 0.7, ms: 58 }, // (the mouth is already on its way to the vowel)
  };
  // Calabrian: clear vowels, a tapped r, stops with little breath after
  // them, and what the plain language hasn't got.
  const CALABRIAN_SOUNDS = Object.assign({}, SOUNDS, {
    a: vowel([760, 1240, 2520]), e: vowel([560, 1840, 2550]), i: vowel([300, 2230, 2900]),
    o: vowel([540, 900, 2450]), u: vowel([325, 800, 2300]),
    r: { f: [420, 1420, 2350], v: 0.2, ms: 27, tap: true }, // (one tap of the tongue; r: is rolled)
    p: { f: [300, 900, 2250], v: 0, ms: 62, burst: [0.42, 1000, 1000], puff: 10 }, t: { f: [320, 1750, 2650], v: 0, ms: 56, burst: [0.5, 3900, 2200], puff: 12 },
    k: { f: [320, 1750, 2300], v: 0, ms: 62, burst: [0.5, 1900, 900], puff: 18 },
    // rub: the hiss a stop opens into [loudness, Hz, width, ms].
    c: { f: [320, 1900, 2600], v: 0, ms: 48, burst: [0.4, 3200, 1500], rub: [0.36, 3100, 1500, 52] },   // "ci"
    j: { f: [250, 1950, 2600], v: 0.12, ms: 45, burst: [0.3, 3000, 1500], rub: [0.16, 3000, 1500, 42] }, // "gi"
    Z: { f: [320, 1700, 2600], v: 0, ms: 50, burst: [0.4, 5200, 2200], rub: [0.32, 5600, 2400, 55] },   // "zz"
    T: { f: [320, 1420, 1900], v: 0, ms: 50, burst: [0.45, 2500, 1200], rub: [0.32, 2500, 1300, 48] },  // "tr", the tongue curled back
    D: { f: [240, 1320, 1850], v: 0.16, ms: 52, burst: [0.3, 2100, 1100] },                             // "ddh", the same
    G: { f: [240, 2200, 2900], v: 0.12, ms: 52, burst: [0.28, 2900, 1200] },                            // "gghi"
    H: { f: [300, 2150, 2850], v: 0.05, h: 0.15, s: [0.2, 3500, 1700], ms: 78 },                        // "hj"
    N: { f: [280, 2050, 2750], v: 0.5, nose: 1, ms: 80 },                                               // "gn"
  });
  // The language. ' comes before the stressed vowel.
  const WORDS = ("w'ani m'ela d'Ob@ sul'A n'Ola k'ori v'esh@ gr'ap@ '@mba t'ili br'En h'ala d@n'u f'irbi l'Om@ " +
    "m'@ndi s@l'e y'o n'E p'od@l sh'an@ r'uv@ t@m'ari bl'ish@ 'Ela dr'u g'ab@ n'i v@r'O k'el@m h'Oy b@l'A z'im@ m'a").replace(/sh/g, "S").split(" ");
  // The Calabrian ones: : comes after a doubled consonant. Words end in u, i or a and lean on the last syllable but
  // one; calls are cut short on the stress. None of them mean anything.
  const CALABRIAN_WORDS = ("karm'uD:u SkuT'ala mbrik'ilu p'it:aru fiT'ula zagar'eD:a Him'uri st'ok:ia ng'arpa kat'or:a sp'aGu n'uT:iku " +
    "T'iZ:a m'aN:u kunT'ati arv'uGa b'aSku sur'ic:a muntikar'eD:u v'oHi jir'uni lup'ar:u ncim'ata fr'is:ula kuk:uv'ia par'aG:u " +
    "ndrang'iD:a sk'at:i mal'uHa str'umbulu peT'usa Hur'it:u ak:ut'ari T'emula cirm'eD:a nz'ol:a ruk:ul'ia vast'un:i c'ot:u kal'im:a").split(" ");
  const LITTLE = "u a i ku mi ka nci ndi pi si".split(" ");       // run into the word after them
  const FIRST = ["'oi", "m'o", "mb'e", "'e", "ka", "kump'a"];     // to open with
  const CUT = ["ntuN'u", "mik'e", "T'a", "Hav'o", "kat'i", "per'u"]; // called out

  // ---- One voice -------------------------------------------------------
  // hz: pitch; size: how much shorter the throat (higher resonances);
  // lively: how far the pitch swings; open: how long the throat is open in
  // each pulse; breath, and the part of it that never reaches the mouth
  // but hisses past the teeth (air); soft: Hz above which the voice tires.
  const VOICES = {
    M: { hz: 106, size: 1, lively: 0.36, open: 0.6, breath: 0.05, air: 0.04, soft: 5200, pace: 1.02 },
    F: { hz: 188, size: 1.16, lively: 0.33, open: 0.68, breath: 0.07, air: 0.04, soft: 5200, pace: 1 },
  };

  // The words as a list of sounds, each with its length and stress.
  function score(words, voice, tune, rng) {
    const list = [];
    words.forEach(function (word, w) {
      if (word === ",") { list.push({ rest: 0.12 + rng() * 0.1 }); return; }
      let stress = 0;
      Array.from(word).forEach(function (c) {
        if (c === "'") { stress = 1; return; }
        const S = SOUNDS[c];
        const next = S.vowel ? stress : 0;
        list.push({ S: S, c: c, stress: next, ms: S.ms * voice.pace * (S.vowel ? (next ? 1.32 : 0.86) : 1) * (0.88 + rng() * 0.24), word: w });
        if (S.vowel) stress = 0;
      });
    });
    // The last syllable before a stop is drawn out.
    list.forEach(function (n, i) {
      if (!n.S || !n.S.vowel) return;
      const later = list.slice(i + 1), stop = later.findIndex(function (m) { return m.rest; });
      const rest = stop < 0 ? later : later.slice(0, stop);
      if (!rest.some(function (m) { return m.S.vowel; })) { n.ms *= stop < 0 ? 1.55 : 1.3; n.last = stop < 0; }
    });
    return list;
  }
  // The same for Calabrian.
  const ROLL = { f: [480, 1420, 2350], v: 0.75 }; // between the taps of a rolled r
  function calabrianScore(words, V0, tune, rng) {
    const list = [];
    words.forEach(function (word, w) {
      if (word === ",") { list.push({ rest: 0.12 + rng() * 0.1 }); return; }
      let stress = 0;
      Array.from(word).forEach(function (c) {
        if (c === "'") { stress = 1; return; }
        const was = list[list.length - 1];
        if (c === ":") { // doubled: held; an r rolls
          if (was.c !== "r") { was.ms *= 1.95; was.long = true; return; }
          for (let k = 0; k < 2; k++) list.push({ S: ROLL, c: "", ms: 21 }, { S: was.S, c: "r", ms: was.ms * 0.9 });
          return;
        }
        const S = CALABRIAN_SOUNDS[c], next = S.vowel ? stress : 0;
        // (Every syllable its full vowel, none swallowed.)
        list.push({ S: S, c: c, stress: next, ms: S.ms * (S.tap ? 1 : V0.pace) * (S.vowel ? (next ? 1.4 : 0.86) : 1) * (0.92 + rng() * 0.16), word: w });
        if (S.vowel) stress = 0;
      });
    });
    // Before a stop the last stressed syllable is drawn out, sung nearly.
    list.forEach(function (n, i) {
      if (!n.S || !n.S.vowel) return;
      const later = list.slice(i + 1), stop = later.findIndex(function (m) { return m.rest; });
      const rest = stop < 0 ? later : later.slice(0, stop);
      if (n.stress && !rest.some(function (m) { return m.stress; })) { n.ms *= stop < 0 ? 1.45 : 1.25; n.peak = stop < 0; }
      if (!rest.some(function (m) { return m.S.vowel; })) { n.ms *= 1.2; n.last = stop < 0; }
    });
    return list;
  }

  const LANGUAGES = {
    plain: { sounds: SOUNDS, score: score, unstressed: 0.72, voices: VOICES },
    calabrian: { sounds: CALABRIAN_SOUNDS, score: calabrianScore, unstressed: 0.8, voices: { // (quicker, and more of a song)
      M: Object.assign({}, VOICES.M, { lively: 0.46, pace: 0.92 }), F: Object.assign({}, VOICES.F, { lively: 0.42, pace: 0.9 }),
    } },
  };

  function phrase(voice, words, tune, seed, language) {
    const L = LANGUAGES[language || "plain"], V = L.voices[voice], rng = Game.makeRng(seed), noise = function () { return rng() * 2 - 1; };
    const notes = L.score(words, V, tune, rng);
    // ---- When things happen: targets, frame by frame
    let t = 0.03;
    const marks = []; // from, to, f, g, v, h, s
    notes.forEach(function (n, i) {
      if (n.rest) { marks.push({ from: t, to: t + n.rest, f: null, v: 0, h: 0 }); t += n.rest; return; }
      const S = n.S, len = n.ms / 1000;
      let f = S.f;
      if (!f || S.burst && n.c !== "b" && n.c !== "p") { // h, and the tongue's stops, lean towards the vowel that follows
        const after = notes.slice(i + 1).find(function (m) { return m.S && m.S.vowel; }) || notes.slice(0, i).reverse().find(function (m) { return m.S && m.S.vowel; });
        const vf = after ? after.S.f : L.sounds["@"].f;
        f = f ? [f[0], lerp(f[1], vf[1], n.c === "g" || n.c === "k" ? 0.75 : 0.3), f[2]] : vf;
      }
      const m = { from: t, to: t + len, f: f, g: S.g, v: S.v * (S.vowel ? (n.stress ? 1 : L.unstressed) : 1), h: S.h || 0, s: S.s, nose: S.nose, note: n };
      marks.push(m);
      t += len;
      if (S.burst) {
        marks.push({ from: t, to: t + 0.009, f: f, v: 0.1, h: 0.05, s: S.burst, crisp: true });
        t += 0.009;
        if (S.rub) { const d = S.rub[3] / 1000 * (n.long ? 1.25 : 1); marks.push({ from: t, to: t + d, f: f, v: S.v, h: 0, s: S.rub }); t += d; }
        if (S.puff) { const d = S.puff / 1000 * (n.long ? 2.6 : 1); marks.push({ from: t, to: t + d, f: null, v: 0, h: 0.5 }); t += d; } // (doubled ones are breathed)
      }
    });
    const seconds = t + 0.09, n = Math.floor(seconds * RATE), out = new Float32Array(n);

    // ---- The tune: Hz over time
    const beats = marks.filter(function (m) { return m.note && m.note.stress; }).map(function (m, i) {
      return { at: lerp(m.from, m.to, 0.45), up: V.lively * (i === 0 ? 1.1 : 0.55 + rng() * 0.6) * (rng() < 0.14 ? -0.4 : 1), wide: 0.1 + rng() * 0.05 };
    });
    const end = t, lastVowel = marks.filter(function (m) { return m.note && m.note.last; })[0] || { from: end - 0.2 };
    const high = marks.filter(function (m) { return m.note && m.note.peak; })[0] || lastVowel;
    const peak = { at: lerp(high.from, high.to || end, 0.7), wide: 0.13 };
    const wander = [rng() * 9, rng() * 9, 1.3 + rng(), 2.9 + rng()];
    const pitch = function (t) {
      const u = t / end;
      let k = 1.1 - 0.2 * u + 0.02 * Math.sin(t * wander[2] * TAU + wander[0]) + 0.012 * Math.sin(t * wander[3] * TAU + wander[1]);
      beats.forEach(function (b) { const d = (t - b.at) / b.wide; k += b.up * Math.exp(-d * d); });
      const tail = clamp((t - lastVowel.from) / Math.max(0.08, end - lastVowel.from), 0, 1), e = tail * tail * (3 - 2 * tail);
      // A Calabrian question climbs on its last stressed syllable and falls again.
      const p = (t - peak.at) / peak.wide; let top = Math.exp(-p * p);
      if (L === LANGUAGES.plain) top = 0;
      if (tune === "ask") k += L === LANGUAGES.plain ? 0.55 * e : 0.5 * top - 0.12 * e; else if (tune === "call") k += 0.25 * e * (1 - e) * 4 - 0.12 * e; else k += L === LANGUAGES.plain ? -0.24 * e : 0.12 * top - 0.26 * e;
      return V.hz * Math.max(0.62, k);
    };

    // ---- The mouth and throat, sample by sample
    const F = [500 * V.size, 1450 * V.size, 2450 * V.size, 3350 * V.size, 4250 * V.size], first = marks.find(function (m) { return m.f; });
    if (first) for (let j = 0; j < 3; j++) F[j] = first.f[j] * V.size;
    const G = F.slice(); // (smoothed twice: it sets off gently as well as arriving gently)
    const y1 = [0, 0, 0, 0, 0], y2 = [0, 0, 0, 0, 0], A = [0, 0, 0, 0, 0], B = [0, 0, 0, 0, 0], C = [0, 0, 0, 0, 0];
    let voiced = 0, breath = 0, hiss = 0, hissHz = 4000, hissWide = 2000, nose = 0;
    let phase = 0, hz = V.hz, open = V.open, loud = 1, tilt = 0, tilt2 = 0, mk = 0;
    let h1 = 0, h2 = 0, ha = 0, hb = 0, hc = 0, dc = 0, before = 0, low = 0, top1 = 0, top2 = 0;
    let shake = 0; // slow unsteadiness of the breath behind it all
    for (let i = 0; i < n; i++) {
      const time = i / RATE;
      if (i % FRAME === 0) {
        while (mk < marks.length - 1 && time >= marks[mk].to) mk++;
        const m = marks[mk], over = time >= marks[marks.length - 1].to || time < marks[0].from;
        // The mouth starts for the next sound before this one is over.
        const next = marks[mk + 1], ahead = next && next.f && time > m.to - 0.022 ? next : m;
        let f = ahead.f;
        if (f && ahead === m && m.g) { const u = clamp(((time - m.from) / (m.to - m.from) - 0.25) / 0.6, 0, 1); f = m.f.map(function (x, j) { return lerp(x, m.g[j], u); }); }
        if (!f) { const k = marks.slice(mk + 1).find(function (o) { return o.f; }); f = k ? k.f : null; }
        const quick = 1 - Math.exp(-FRAME / RATE / (m.v < 0.7 && !m.nose ? 0.011 : 0.015));
        for (let j = 0; j < 3; j++) {
          if (f) G[j] += (f[j] * V.size - G[j]) * quick;
          F[j] += (G[j] - F[j]) * quick;
        }
        const soft = 1 - Math.exp(-FRAME / RATE / 0.009);
        voiced += ((over ? 0 : m.v) - voiced) * soft;
        breath += ((over ? 0 : m.h) - breath) * soft;
        nose += ((m.nose ? 1 : 0) - nose) * soft;
        const s = over ? null : m.s;
        hiss += ((s ? s[0] : 0) - hiss) * (m.crisp ? 0.9 : soft * 0.8);
        if (s) { hissHz = s[1] * lerp(1, V.size, 0.6); hissWide = s[2]; }
        shake += (noise() - shake) * 0.06;
        // Resonances: narrow while the throat is shut, wide in the nose.
        const wide = [65 + breath * 180 + nose * 30, 85 + nose * 160, 110 + nose * 160, 170, 220];
        for (let j = 0; j < 5; j++) {
          const r = Math.exp(-Math.PI * wide[j] * V.size / RATE);
          C[j] = -r * r; B[j] = 2 * r * Math.cos(TAU * Math.min(F[j], RATE * 0.46) / RATE); A[j] = 1 - B[j] - C[j];
        }
        const r = Math.exp(-Math.PI * hissWide / RATE);
        hc = -r * r; hb = 2 * r * Math.cos(TAU * Math.min(hissHz, 9500) / RATE); ha = (1 - r) * 1.4;
      }
      // One pulse of the throat: opens slowly, shuts quickly.
      const step = hz / RATE;
      phase += step;
      if (phase >= 1) {
        phase -= 1;
        hz = pitch(time) * (1 + noise() * 0.011 + shake * 0.03);
        loud = 1 + noise() * 0.06 + shake * 0.25;
        open = clamp(V.open + (1 - voiced) * 0.12 + noise() * 0.012 + clamp((time / end - 0.75) * 0.25, 0, 0.07), 0.45, 0.86);
      }
      const q = phase / open;
      let g = q < 1 ? (2 * q - 3 * q * q) : 0;
      // (The snap shut, rounded over a sample or two so it doesn't fizz.)
      const d = (phase - open) / step;
      if (d > -1 && d < 0) g += 0.5 * (1 + d) * (1 + d); else if (d >= 0 && d < 1) g -= 0.5 * (1 - d) * (1 - d);
      // Quieter speech is duller speech.
      const dull = 1 - Math.exp(-TAU * V.soft * (0.55 + 0.45 * voiced) * (0.8 + hz / V.hz * 0.3) / RATE);
      tilt += (g * voiced * loud - tilt) * dull;
      tilt2 += (tilt - tilt2) * 0.82;
      const air = noise(), openly = q < 1 ? 1 : 0.35;
      let x = tilt2 + air * (V.breath * voiced * openly + breath * 0.16);
      for (let j = 0; j < 5; j++) { const y = A[j] * x + B[j] * y1[j] + C[j] * y2[j]; y2[j] = y1[j]; y1[j] = y; x = y; }
      // Presence: what the ear canal and an open mouth add from 2 kHz up.
      low += (x - low) * 0.36;
      x = (x + (x - low) * 1.9) * (1 - nose * 0.25);
      const h = ha * (air + noise() * 0.4) * 0.5 + hb * h1 + hc * h2;
      h2 = h1; h1 = h;
      x += h * hiss * (voiced > 0.25 ? openly : 1);
      // The top of the voice: air, puffing with every pulse.
      top1 += (air - top1) * 0.62; top2 += (air - top1 - top2) * 0.75;
      x += top2 * V.air * voiced * loud * (q < 1 ? 0.35 + 0.65 * q : 0.8 * (1 - phase));
      dc = x - before + 0.995 * dc; before = x; // (nothing below hearing)
      out[i] = dc;
    }
    // Even loudness: speech is squeezed a little, or the peaks set it.
    let power = 0, count = 0;
    for (let i = 0; i < n; i++) if (Math.abs(out[i]) > 0.01) { power += out[i] * out[i]; count++; }
    const gain = 0.2 / Math.sqrt(power / Math.max(1, count));
    for (let i = 0; i < n; i++) out[i] = Math.tanh(out[i] * gain * 1.15) * 0.8 * Math.min(1, i / 60, (n - i) / 400);
    out.rate = RATE;
    return out;
  }

  // ---- What there is to say ----------------------------------------------
  // Longer and shorter sentences: things told, asked and called out.
  const TUNES = ["tell", "ask", "call", "tell", "tell", "tell", "ask", "call", "tell", "ask", "call", "tell", "tell", "tell"];
  const MANY = { plain: [3, 4, 2, 5, 3, 6, 2, 4, 5, 3, 1, 4, 6, 2], calabrian: [3, 3, 1, 4, 2, 5, 2, 2, 4, 3, 2, 3, 5, 2] };
  // While listening: mm-hm, ah, oh (or eh, and eh eh).
  const HUMS = { plain: [["m'@m"], ["m@hm'@m"], ["'a"], ["'O"], ["hm'm@"]], calabrian: [["m'@m"], ["m@hm'@m"], ["'a"], ["'e"], ["e", "'e"]] };
  const jobs = { plain: [], calabrian: [] }, made = { plain: {}, calabrian: {} };
  Object.keys(jobs).forEach(function (language) {
    const calabrian = language === "calabrian", from = calabrian ? CALABRIAN_WORDS : WORDS;
    ["M", "F"].forEach(function (voice, v) {
      const rng = Game.makeRng(311 + v), any = function (list) { return list[Math.floor(rng() * list.length)]; };
      TUNES.forEach(function (tune, i) {
        const many = MANY[language][i], words = [];
        if (calabrian && rng() < 0.5) words.push(any(FIRST));
        for (let k = 0; k < many; k++) {
          let w = any(from);
          while (words.indexOf(w) >= 0) w = any(from);
          if (calabrian && rng() < 0.6) words.push(any(LITTLE));
          words.push(w);
          if (many > (calabrian ? 3 : 4) && k === (many >> 1) - 1) words.push(",");
        }
        if (calabrian && i % 5 === 2) words.push(",", any(CUT)); // (the ones called out: to somebody)
        jobs[language].push(["talk" + voice, voice, words, tune, 900 + v * 100 + i]);
      });
      HUMS[language].forEach(function (words, i) { jobs[language].push(["hum" + voice, voice, words, i % 2 ? "ask" : "tell", 700 + v * 50 + i]); });
    });
  });

  let calabrian = !!(Game.CONFIG && Game.CONFIG.calabrianVoices);
  try { const kept = localStorage.getItem("calabrianVoices"); if (kept !== null) calabrian = kept === "1"; } catch (e) { /* no storage */ }
  const spoken = function () { return calabrian ? "calabrian" : "plain"; };

  // The next phrase of the language they speak now; the other one isn't
  // made until somebody asks for it.
  function one() {
    const L = spoken(), j = jobs[L].shift(), to = made[L];
    if (!j) return false;
    (to[j[0]] = to[j[0]] || []).push(phrase(j[1], j[2], j[3], j[4], L));
    return true;
  }
  // One at a time behind the title screen, so the first click needn't wait.
  const later = window.requestIdleCallback || function (f) { return setTimeout(f, 40); };
  (function idle() { later(function () { if (one()) idle(); }); })();

  Game.voice = {
    RATE: RATE, WORDS: WORDS, phrase: phrase,
    bank: function () { while (one()) { /* go on */ } return made[spoken()]; },
    get calabrian() { return calabrian; },
    setCalabrian: function (on) {
      calabrian = !!on;
      try { localStorage.setItem("calabrianVoices", on ? "1" : "0"); } catch (e) { /* no storage */ }
      if (Game.sound && Game.sound.revoice) Game.sound.revoice();
    },
  };
})();
