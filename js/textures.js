// ------------------------------------------------------------------
// Every texture in the game, generated at load time. No image files.
//
// Rules that keep the look coherent:
//  - Colours only come from RAMPS: short dark-to-light scales. A
//    texture is mostly a brightness (0..1) per pixel, dithered into a
//    ramp, so everything shares one muddy palette.
//  - `metres` is the real-world size of the whole texture. Nearly all
//    are 32 pixels per metre, and js/builder.js maps them by metres,
//    so pixels are the same size on every surface.
//
// Game.defineTexture(name, width, height, options, setup)
//   options: { metres: [w, h], cutout, glow, wind, grain }
//   setup(w, h) returns pixel(x, y) -> [ramp, value] | null (= clear)
//   y runs downwards: row 0 is the top of the texture.
// ------------------------------------------------------------------
(function () {
  "use strict";

  const RAMPS = {
    soot: ["#0b0a0a", "#141211", "#1f1c1a", "#2c2825"],
    mud: ["#1a1511", "#292019", "#3a2f25", "#4d4032", "#615240", "#776751"],
    earth: ["#332a20", "#463a2d", "#5a4c3b", "#6e5f4a", "#83735b", "#978770"],
    grass: ["#1a1f15", "#272d1d", "#363d28", "#495034", "#5f6343", "#7a7755"],
    straw: ["#2b2317", "#433724", "#5f4f34", "#7c6845", "#988159", "#b39d73"],
    plaster: ["#3b3529", "#5a5040", "#776b57", "#92866f", "#aa9d84", "#beb29a"],
    stone: ["#1d1c1b", "#32302d", "#474440", "#5d5953", "#757067", "#8d877b"],
    wood: ["#1c1611", "#33271d", "#4b3a2b", "#63503c", "#7b664f", "#948069"],
    beam: ["#15110e", "#271f19", "#392e25", "#4b3e32", "#5f5041"],
    slate: ["#171514", "#26221f", "#37302b", "#493f37", "#5d5045"],
    pine: ["#0c100d", "#151b15", "#1f271e", "#2c3527", "#3d4533"],
    moss: ["#222619", "#343923", "#494d30", "#5f613f"],
    rust: ["#1f0e0b", "#371711", "#522419", "#6d3524", "#874a33"],
    cloth: ["#383128", "#564c3d", "#756953", "#92856b", "#ada084"],
    iron: ["#0f0f10", "#1b1b1c", "#2a2a2a", "#3d3c3a"],
    water: ["#12150f", "#1c2119", "#292f25", "#3a4034", "#565a49"],
    bark: ["#1a1613", "#2e2821", "#433a30", "#594f42", "#6f6555"],
    pale: ["#4c4739", "#6b6451", "#898069", "#a69b81"],
    amber: ["#3a1a08", "#7a3a0e", "#b9661c", "#e09a3c", "#f3cf7c"],
    skin: ["#2a1d16", "#4a3427", "#6e503c", "#8f6c52", "#a98568"],
    ember: ["#1a0805", "#4a1207", "#932c0c", "#d8641a", "#f6b04a"],
  };
  Object.keys(RAMPS).forEach(function (name) {
    RAMPS[name] = RAMPS[name].map(function (hex) {
      const n = parseInt(hex.slice(1), 16);
      return [n >> 16, (n >> 8) & 255, n & 255];
    });
  });

  const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

  Game.textures = {};   // name -> THREE texture
  Game.textureInfo = {}; // name -> options

  Game.defineTexture = function (name, w, h, options, setup) {
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    const image = ctx.createImageData(w, h);
    Game.withSeed(Game.hashSeed("tex:" + name), function () {
      const pixel = setup(w, h);
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const p = pixel(x, y);
          if (!p) continue;
          const ramp = RAMPS[p[0]];
          // Half-strength dither: breaks up the steps, stays readable.
          const t = Game.clamp(p[1], 0, 1) * (ramp.length - 1);
          const d = (BAYER[(x & 3) + (y & 3) * 4] + 0.5) / 16;
          const step = Math.min(ramp.length - 1, Math.floor(t + 0.5 + (d - 0.5) * 0.6));
          const c = ramp[step];
          const i = (y * w + x) * 4;
          image.data[i] = c[0];
          image.data[i + 1] = c[1];
          image.data[i + 2] = c[2];
          image.data[i + 3] = 255;
        }
      }
    });
    ctx.putImageData(image, 0, 0);
    const texture = new THREE.CanvasTexture(canvas);
    texture.magFilter = THREE.NearestFilter;
    // Hard pixels up close; pre-shrunk copies only stop distant
    // surfaces from boiling as you walk.
    texture.minFilter = options.cutout ? THREE.NearestFilter : THREE.NearestMipmapNearestFilter;
    texture.generateMipmaps = !options.cutout;
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = options.cutout ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
    texture.colorSpace = THREE.NoColorSpace;
    options.width = w;
    options.height = h;
    Game.textures[name] = texture;
    Game.textureInfo[name] = options;
  };

  // ---- Drawing helpers --------------------------------------------
  const rand = Game.rand;
  function clamp01(v) { return Game.clamp(v, 0, 1); }

  // Smooth tiling noise, gx by gy bumps across the texture.
  function noise(w, h, gx, gy) {
    const g = [];
    for (let i = 0; i < gx * gy; i++) g.push(Game.rng());
    return function (x, y) {
      const fx = ((x / w) % 1 + 1) % 1 * gx, fy = ((y / h) % 1 + 1) % 1 * gy;
      const x0 = Math.floor(fx), y0 = Math.floor(fy);
      let tx = fx - x0, ty = fy - y0;
      tx = tx * tx * (3 - 2 * tx);
      ty = ty * ty * (3 - 2 * ty);
      const at = function (i, j) { return g[(i % gx) + (j % gy) * gx]; };
      return Game.lerp(
        Game.lerp(at(x0, y0), at(x0 + 1, y0), tx),
        Game.lerp(at(x0, y0 + 1), at(x0 + 1, y0 + 1), tx), ty);
    };
  }

  // A pixel buffer to draw lines and dots into; wraps horizontally.
  function buffer(w, h) {
    const data = new Array(w * h).fill(null);
    const b = {
      get: function (x, y) { return data[y * w + x]; },
      set: function (x, y, v) {
        x = Math.round(x); y = Math.round(y);
        if (y < 0 || y >= h) return;
        data[y * w + ((x % w) + w) % w] = v;
      },
      line: function (x0, y0, x1, y1, v) {
        const n = Math.max(1, Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0))));
        for (let i = 0; i <= n; i++) {
          const t = i / n;
          b.set(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, typeof v === "function" ? v(t) : v);
        }
      },
    };
    return b;
  }

  function cracks(w, h, count, length) {
    const b = buffer(w, h);
    for (let i = 0; i < count; i++) {
      let x = rand(0, w), y = rand(0, h);
      for (let j = 0; j < length; j++) {
        b.set(x, ((y % h) + h) % h, true);
        x += rand(-1, 1);
        y += rand(0.2, 1);
      }
    }
    return b;
  }

  // Courses of blocks: each gets its own tone, a lit top/left edge and
  // a dark bottom/right edge, with sunken mortar between.
  function masonry(w, h, rows, minW, maxW, ramp) {
    const id = buffer(w, h);
    let y = 0;
    rows.forEach(function (rowH) {
      const cuts = [];
      let x = Math.floor(rand(0, minW));
      const first = x;
      while (x < first + w - minW) {
        cuts.push(x);
        x += Math.round(rand(minW, maxW));
      }
      cuts.forEach(function (c, i) {
        const end = i + 1 < cuts.length ? cuts[i + 1] : first + w;
        const tone = rand(0.36, 0.7);
        const top = Game.rng() < 0.3 ? 1 : 0;
        for (let yy = y; yy < y + rowH; yy++) {
          for (let xx = c; xx < end; xx++) {
            let v = tone;
            if (xx === end - 1 || yy === y + rowH - 1) v = 0.06;
            else if (yy <= y + top || xx === c) v += 0.16;
            else if (yy === y + rowH - 2 || xx === end - 2) v -= 0.16;
            id.set(xx, yy, v);
          }
        }
      });
      y += rowH;
    });
    const n = noise(w, h, 16, 16), big = noise(w, h, 3, 3);
    return function (x, yy) {
      const v = id.get(x, yy);
      const worn = v + (n(x, yy) - 0.5) * 0.22 + (big(x, yy) - 0.5) * 0.18;
      if (v > 0.1 && big(x + 20, yy + 9) > 0.72 && n(x, yy) > 0.5) return ["moss", worn];
      return [ramp, worn];
    };
  }

  function planks(w, h, widths, ramp, tone) {
    const cols = [];
    widths.forEach(function (pw) {
      const t = rand(tone - 0.16, tone + 0.16), joint = Math.floor(rand(0, h));
      for (let i = 0; i < pw; i++) {
        cols.push({ t: t, edge: i === pw - 1 ? 2 : i === 0 ? 1 : 0, i: i, pw: pw, joint: joint });
      }
    });
    const grain = noise(w, h, w / 2, 5), wear = noise(w, h, 4, 4);
    return function (x, y) {
      const c = cols[x];
      if (c.edge === 2 || y === c.joint) return [ramp, 0.02];
      const nail = (Math.abs(y - c.joint) === 3) && (c.i === 1 || c.i === c.pw - 3);
      if (nail) return ["soot", 0.3];
      return [ramp, c.t + (c.edge === 1 ? 0.1 : 0) + (grain(x, y) - 0.5) * 0.4 +
        (wear(x, y) - 0.5) * 0.3];
    };
  }

  // ---- Ground -----------------------------------------------------
  Game.defineTexture("grass", 64, 64, { metres: [2, 2] }, function (w, h) {
    const blades = buffer(w, h);
    for (let i = 0; i < 420; i++) {
      const x = rand(0, w), y = rand(0, h), v = rand(-0.22, 0.26);
      for (let j = 0; j < rand(2, 5); j++) blades.set(x + (j > 2 ? 1 : 0), (y + j) % h, v);
    }
    const a = noise(w, h, 4, 4), b = noise(w, h, 13, 13);
    return function (x, y) {
      const v = 0.46 + (a(x, y) - 0.5) * 0.28 + (b(x, y) - 0.5) * 0.22 + (blades.get(x, y) || 0);
      return ["grass", v];
    };
  });

  Game.defineTexture("dirt", 64, 64, { metres: [2, 2] }, function (w, h) {
    const a = noise(w, h, 4, 4), b = noise(w, h, 14, 14), pebbles = buffer(w, h);
    for (let i = 0; i < 34; i++) {
      const x = rand(0, w), y = rand(0, h - 2), v = rand(0.16, 0.34), s = Game.rng() < 0.3;
      pebbles.set(x, y, v);
      pebbles.set(x + 1, y, v * 0.6);
      if (s) pebbles.set(x, y - 1, v);
      pebbles.set(x, y + 1, -0.22);
      pebbles.set(x + 1, y + 1, -0.22);
    }
    return function (x, y) {
      return ["earth", 0.4 + (a(x, y) - 0.5) * 0.36 + (b(x, y) - 0.5) * 0.3 + (pebbles.get(x, y) || 0)];
    };
  });

  Game.defineTexture("mud", 64, 64, { metres: [2, 2] }, function (w, h) {
    const a = noise(w, h, 5, 5), b = noise(w, h, 12, 18);
    return function (x, y) {
      const wet = a(x, y);
      if (wet < 0.14) return ["water", 0.55 + b(x, y) * 0.3]; // standing water
      return ["mud", 0.34 + (wet - 0.5) * 0.4 + (b(x, y) - 0.5) * 0.34];
    };
  });

  Game.defineTexture("water", 64, 64, { metres: [4, 4] }, function (w, h) {
    const a = noise(w, h, 4, 9), b = noise(w, h, 9, 24);
    return function (x, y) {
      const v = a(x, y) * 0.55 + b(x, y) * 0.45;
      return ["water", v > 0.68 ? 0.8 : 0.1 + v * 0.55];
    };
  });

  // ---- Masonry and walls ------------------------------------------
  Game.defineTexture("stone", 64, 64, { metres: [2, 2] }, function (w, h) {
    return masonry(w, h, [9, 12, 8, 11, 13, 11], 9, 17, "stone");
  });
  Game.defineTexture("ashlar", 64, 64, { metres: [2, 2] }, function (w, h) {
    return masonry(w, h, [16, 15, 17, 16], 15, 26, "stone");
  });

  // 4 m tall so one wall shows the whole story: soot and streaks
  // under the eaves, damp and bare daub at the foot.
  Game.defineTexture("plaster", 96, 128, { metres: [3, 4] }, function (w, h) {
    const a = noise(w, h, 3, 4), b = noise(w, h, 11, 14), fine = noise(w, h, 40, 50);
    const streak = noise(w, h, 26, 2), edge = noise(w, h, 12, 2);
    const lines = cracks(w, h, 4, 26);
    return function (x, y) {
      const up = (h - y) / 32; // metres above the foot of the wall
      const damp = up + (edge(x, y) - 0.5) * 0.9;
      const bare = b(x, y) * 0.55 + a(x + 40, y) * 0.45;
      if (bare > 0.74 || damp < 0.1) return ["earth", 0.5 + fine(x, y) * 0.3];
      if (bare > 0.72) return ["plaster", 0.3];
      if (lines.get(x, y)) return ["plaster", 0.2];
      let v = 0.72 + (a(x, y) - 0.5) * 0.34 + (b(x, y) - 0.5) * 0.14 + (fine(x, y) - 0.5) * 0.12;
      v -= clamp01(1 - damp / 1.1) * 0.36;
      v -= Math.max(0, streak(x, y) - 0.55) * 0.7;
      return ["plaster", v];
    };
  });

  // ---- Wood -------------------------------------------------------
  Game.defineTexture("planks", 64, 64, { metres: [2, 2], grain: true }, function (w, h) {
    return planks(w, h, [9, 7, 8, 9, 7, 8, 9, 7], "wood", 0.5);
  });
  Game.defineTexture("planksDark", 64, 64, { metres: [2, 2], grain: true }, function (w, h) {
    return planks(w, h, [8, 9, 7, 8, 8, 7, 9, 8], "beam", 0.5);
  });
  Game.defineTexture("beam", 16, 64, { metres: [0.5, 2], grain: true }, function (w, h) {
    const grain = noise(w, h, 8, 5), b = noise(w, h, 3, 8);
    return function (x, y) {
      return ["beam", 0.5 + (grain(x, y) - 0.5) * 0.7 + (b(x, y) - 0.5) * 0.3];
    };
  });
  Game.defineTexture("bark", 32, 64, { metres: [1, 2], grain: true }, function (w, h) {
    const ridge = noise(w, h, 13, 5), b = noise(w, h, 5, 9);
    return function (x, y) {
      const v = 0.45 + (ridge(x, y) - 0.5) * 0.95 + (b(x, y) - 0.5) * 0.25;
      if (b(x + 9, y + 30) > 0.8) return ["moss", v * 0.8];
      return ["bark", v];
    };
  });
  // Detail that is painted rather than modelled: hoops, battens,
  // spokes, stacked logs.
  Game.defineTexture("barrel", 40, 32, { metres: [1.25, 1] }, function (w, h) {
    const p = planks(w, h, [5, 5, 5, 5, 5, 5, 5, 5], "wood", 0.46);
    return function (x, y) {
      if ((y > 4 && y < 8) || (y > 23 && y < 27)) return ["iron", y === 5 || y === 24 ? 1 : 0.55];
      const c = p(x, y);
      return [c[0], c[1] - (y === 8 || y === 27 ? 0.25 : 0)];
    };
  });
  Game.defineTexture("crate", 24, 24, { metres: [0.8, 0.8], fit: true }, function (w, h) {
    const p = planks(w, h, [6, 6, 6, 6], "wood", 0.5);
    return function (x, y) {
      const edge = Math.min(x, y, w - 1 - x, h - 1 - y), slant = Math.abs(x - y);
      const c = p(y, x);
      if (edge < 4 || slant < 2) return ["beam", 0.72 + (c[1] - 0.5) * 0.5 - (edge === 3 ? 0.2 : 0)];
      return [c[0], c[1] - (edge === 4 || slant === 2 ? 0.3 : 0)];
    };
  });
  Game.defineTexture("wheel", 48, 48, { metres: [1.4, 1.4], cutout: true, fit: true }, function (w, h) {
    const n = noise(w, h, 9, 9);
    return function (x, y) {
      const dx = x - 23.5, dy = y - 23.5, k = (n(x, y) - 0.5) * 0.4;
      // Distance measured on a twelve-sided shape, to match the model.
      const side = Math.PI / 6, turn = Math.atan2(dy, dx) + Math.PI * 2;
      const d = Math.hypot(dx, dy) * Math.cos(turn % side - side / 2) / Math.cos(side / 2);
      if (d > 23.8) return null;
      if (d > 22) return ["iron", 0.75 + k];
      if (d > 18) return ["wood", 0.5 + k - (d < 19 ? 0.3 : 0)];
      if (d < 5) return [d < 2 ? "iron" : "wood", 0.45 + k];
      const a = Math.atan2(dy, dx) / Math.PI * 4; // eight spokes
      return Math.abs(a - Math.round(a)) * d * Math.PI / 4 < 1.6 ? ["wood", 0.42 + k] : null;
    };
  });
  Game.defineTexture("logs", 32, 28, { metres: [1, 0.875] }, function (w, h) {
    const n = noise(w, h, 8, 7);
    return function (x, y) {
      const row = Math.floor(y / 7);
      const d = Math.hypot(((x + (row % 2) * 4) % 8) - 3.5, (y % 7) - 3) + (n(x, y) - 0.5) * 0.8;
      if (d > 3.7) return ["soot", 0.2];
      if (d > 2.9) return ["bark", 0.4];
      return ["pale", 0.4 + (Math.floor(d) % 2 ? 0.25 : 0) + n(x >> 3, row) * 0.15];
    };
  });
  Game.defineTexture("endgrain", 16, 16, { metres: [0.3, 0.3], fit: true }, function (w) {
    const n = noise(w, w, 5, 5);
    return function (x, y) {
      const d = Math.hypot(x - 7.5, y - 7.5) + n(x, y) * 1.5;
      return ["pale", d > 7.4 ? 0 : 0.5 + (Math.floor(d) % 2 ? 0.25 : -0.1)];
    };
  });

  // ---- Roofs ------------------------------------------------------
  Game.defineTexture("thatch", 64, 64, { metres: [2, 2] }, function (w, h) {
    const straw = noise(w, h, 40, 7), ragged = noise(w, 1, 22, 1), big = noise(w, h, 4, 3);
    return function (x, y) {
      const row = (y + Math.floor(ragged(x, 0) * 7)) % 21; // layered courses
      let v = 0.4 + (straw(x, y) - 0.5) * 0.75 + (big(x, y) - 0.5) * 0.34;
      if (row < 2) v -= 0.4;
      else v += (row / 21) * 0.16;
      if (big(x + 22, y + 40) > 0.76) return ["moss", v];
      return ["straw", v * 0.86];
    };
  });
  Game.defineTexture("shingles", 64, 64, { metres: [2, 2] }, function (w, h) {
    return masonry(w, h, [8, 8, 8, 8, 8, 8, 8, 8], 6, 11, "slate");
  });

  // ---- Nature -----------------------------------------------------
  Game.defineTexture("rock", 64, 64, { metres: [2, 2] }, function (w, h) {
    const a = noise(w, h, 4, 6), b = noise(w, h, 11, 14), c = noise(w, h, 28, 28);
    const lines = cracks(w, h, 7, 22);
    return function (x, y) {
      if (lines.get(x, y)) return ["stone", 0.1];
      const v = 0.52 + (a(x, y) - 0.5) * 0.32 + (b(x, y) - 0.5) * 0.3 + (c(x, y) - 0.5) * 0.2;
      if (b(x + 30, y + 11) > 0.79) return ["moss", v];
      return ["stone", v];
    };
  });

  // One tier of fir branches: dark near the trunk, ragged at the hem.
  Game.defineTexture("needles", 64, 64, { metres: [2, 2], cutout: true, fit: true }, function (w, h) {
    const n = noise(w, h, 22, 20), shade = noise(w, h, 9, 3);
    const hem = [];
    const spikes = 9;
    for (let x = 0; x < w; x++) {
      const t = (x / w) * spikes, f = Math.abs((t % 1) - 0.5) * 2;
      hem.push(h * (0.6 + 0.38 * (1 - f)) - Math.floor(Game.rng() * 7));
    }
    return function (x, y) {
      if (y > hem[x]) return null;
      const depth = y / h;
      if (depth > 0.5 && n(x, y) > 0.7) return null;
      return ["pine", 0.1 + depth * 0.5 + (n(x, y) - 0.5) * 0.5 + (shade(x, y) - 0.5) * 0.3];
    };
  });

  // A whole fir in one picture, for the far hills.
  Game.defineTexture("farPine", 32, 64, { metres: [4, 8], cutout: true, fit: true }, function (w, h) {
    const n = noise(w, h, 12, 22);
    return function (x, y) {
      const d = Math.abs(x - 15.5);
      if (y > 56) return d < 1.5 ? ["bark", 0.3] : null;
      const tier = (y % 9) / 9;
      if (d > 1 + (y / 56) * 10 * (0.6 + 0.4 * tier) + n(x, y) * 2.4 - 1) return null;
      return ["pine", 0.12 + n(x, y) * 0.36];
    };
  });

  // Bare branches fanning up from the bottom centre.
  Game.defineTexture("twigs", 64, 64, { metres: [2, 2], cutout: true, fit: true }, function (w, h) {
    const b = buffer(w, h);
    (function grow(x, y, angle, length, depth) {
      const steps = Math.ceil(length);
      for (let i = 0; i < steps; i++) {
        if (x > 1 && x < w - 2) {
          b.set(x, y, 0.5 - depth * 0.07);
          if (depth < 2) b.set(x + 1, y, 0.2);
        }
        x += Math.sin(angle);
        y -= Math.cos(angle);
        angle += rand(-0.12, 0.12);
        if (depth < 4 && i > 3 && Game.rng() < 0.2) {
          grow(x, y, angle + (Game.rng() < 0.5 ? -1 : 1) * rand(0.45, 0.95),
            (length - i) * rand(0.6, 0.95), depth + 1);
        }
      }
    })(w / 2, h - 1, 0, 56, 0);
    return function (x, y) {
      const v = b.get(x, y);
      return v === null ? null : ["bark", v];
    };
  });

  // The last leaves of the year.
  Game.defineTexture("deadLeaves", 64, 64, { metres: [2, 2], cutout: true, fit: true }, function (w, h) {
    const clump = noise(w, h, 6, 6), n = noise(w, h, 26, 26);
    return function (x, y) {
      const d = Math.hypot(x - 31.5, y - 31.5) / 32;
      if (clump(x, y) * 0.6 + n(x, y) * 0.5 < 0.36 + d * 0.46) return null;
      return [n(x + 9, y) > 0.72 ? "rust" : "straw", 0.08 + n(x, y + 20) * 0.46 + (1 - y / h) * 0.14];
    };
  });

  Game.defineTexture("bramble", 64, 48, { metres: [2, 1.5], cutout: true, fit: true }, function (w, h) {
    const b = buffer(w, h);
    for (let i = 0; i < 17; i++) { // arching canes
      const x = rand(8, w - 8), span = rand(-24, 24), top = rand(12, 42), tone = rand(0.15, 0.6);
      for (let t = 0; t <= 1; t += 0.015) {
        const px = x + span * t, py = h - Math.sin(t * 2.5) * top;
        if (px < 1 || px > w - 2) break;
        b.set(px, py, ["bark", tone]);
        if (Game.rng() < 0.24) {
          const leaf = ["moss", rand(0, 0.6)];
          b.set(px + 1, py, leaf);
          b.set(px, py - 1, leaf);
          b.set(px + 1, py - 1, leaf);
        }
      }
    }
    return function (x, y) { return b.get(x, y); };
  });

  function blades(name, w, h, metres, count, ramp, minH, lean, ears) {
    Game.defineTexture(name, w, h, { metres: metres, cutout: true, fit: true, wind: true }, function () {
      const b = buffer(w, h);
      for (let i = 0; i < count; i++) {
        const x = rand(3, w - 4), top = rand(minH, 1) * (h - 2), l = rand(-lean, lean);
        const tone = rand(-0.14, 0.14);
        b.line(x, h - 1, Game.clamp(x + l, 1, w - 2), h - top, function (t) {
          return [ramp, 0.16 + t * 0.58 + tone];
        });
        if (ears) {
          for (let e = 0; e < 5; e++) {
            b.set(Game.clamp(x + l, 1, w - 2) + (e % 2), h - top + e, [ramp, 0.85 - e * 0.07]);
          }
        }
      }
      return function (x, y) { return b.get(x, y); };
    });
  }
  blades("tuft", 32, 24, [1, 0.75], 20, "grass", 0.35, 7, false);
  blades("strawTuft", 32, 24, [1, 0.75], 17, "straw", 0.35, 8, false);
  blades("reeds", 32, 48, [1, 1.5], 13, "moss", 0.5, 5, true);
  blades("wheat", 32, 40, [1, 1.25], 24, "straw", 0.6, 5, true);

  Game.defineTexture("ivy", 64, 64, { metres: [2, 2], cutout: true, fit: true }, function (w, h) {
    const clump = noise(w, h, 7, 6), n = noise(w, h, 24, 24);
    return function (x, y) {
      const side = Math.abs(x - 31.5) / 32, up = 1 - y / h;
      if (clump(x, y) * 0.7 + n(x, y) * 0.45 < 0.22 + side * side * 0.5 + up * up * 0.5) return null;
      return ["moss", 0.2 + (n(x + 5, y) - 0.5) * 1.1 + clump(x, y) * 0.4];
    };
  });

  // ---- Cloth and goods --------------------------------------------
  Game.defineTexture("cloth", 64, 64, { metres: [2, 2] }, function (w, h) {
    const a = noise(w, h, 4, 4), b = noise(w, h, 9, 9);
    return function (x, y) {
      const weave = ((x + y) & 1) * 0.07;
      if (x === 0 || x === 1) return ["cloth", 0.2 + (y % 4 < 2 ? 0.2 : 0)]; // stitched seam
      return ["cloth", 0.58 + weave + (a(x, y) - 0.5) * 0.5 + (b(x, y) - 0.5) * 0.2];
    };
  });
  Game.defineTexture("awning", 64, 64, { metres: [2, 2] }, function (w, h) {
    const a = noise(w, h, 5, 4), b = noise(w, h, 20, 6);
    return function (x, y) {
      const v = (a(x, y) - 0.5) * 0.55 + (b(x, y) - 0.5) * 0.25;
      return x % 32 < 16 ? ["rust", 0.6 + v] : ["cloth", 0.62 + v];
    };
  });
  Game.defineTexture("sack", 32, 32, { metres: [1, 1] }, function (w, h) {
    const a = noise(w, h, 4, 4);
    return function (x, y) {
      return ["earth", 0.42 + ((x ^ y) & 1) * 0.12 + (a(x, y) - 0.5) * 0.6];
    };
  });
  Game.defineTexture("hay", 64, 64, { metres: [2, 2] }, function (w, h) {
    const b = buffer(w, h);
    for (let i = 0; i < 520; i++) {
      const x = rand(0, w), y = rand(0, h), a = rand(-0.9, 0.9), l = rand(3, 9), v = rand(0.12, 0.78);
      b.line(x, y, x + Math.sin(a) * l, y + Math.cos(a) * l, v);
    }
    return function (x, y) {
      const v = b.get(x, y);
      return ["straw", v === null ? 0.1 : v];
    };
  });
  Game.defineTexture("iron", 16, 16, { metres: [0.5, 0.5] }, function (w, h) {
    const n = noise(w, h, 6, 6);
    return function (x, y) { return [n(x, y) > 0.8 ? "rust" : "iron", 0.3 + n(x, y) * 0.5]; };
  });
  Game.defineTexture("dark", 8, 8, { metres: [1, 1] }, function () {
    return function () { return ["soot", 0]; };
  });

  // ---- Doors, windows, signs: one picture per object ---------------
  function ironBand(y, rows) {
    for (const r of rows) if (y >= r && y < r + 3) return y === r ? 0.9 : y === r + 2 ? 0.1 : 0.55;
    return null;
  }
  Game.defineTexture("door", 32, 64, { metres: [1, 2], fit: true }, function (w, h) {
    const p = planks(w, h, [8, 8, 8, 8], "wood", 0.36);
    return function (x, y) {
      const band = ironBand(y, [9, 46]);
      if (band !== null && x < 25) return ["iron", band + (x % 6 === 3 ? 0.3 : 0)];
      if (Math.abs(Math.hypot(x - 25, y - 31) - 2.4) < 0.7) return ["iron", 1]; // ring pull
      const c = p(x, y);
      return [c[0], c[1] - (y > 54 ? 0.2 : 0)];
    };
  });
  Game.defineTexture("barnDoor", 64, 96, { metres: [1.7, 2.7], fit: true }, function (w, h) {
    const p = planks(w, h, [8, 8, 8, 8, 8, 8, 8, 8], "wood", 0.42);
    return function (x, y) {
      const diagonal = Math.abs((h - 8 - y) - (x / w) * (h - 16)) < 5;
      const rail = y < 8 || y > h - 9 || (y > 44 && y < 52) || x < 6 || x > w - 7;
      if (rail || (diagonal && y > 7)) {
        const c = p(y % w, x % h);
        return ["wood", c[1] * 0.7 + 0.36];
      }
      const c = p(x, y);
      return [c[0], c[1] - 0.2];
    };
  });

  function windowTexture(name, lit) {
    Game.defineTexture(name, 24, 28, { metres: [0.72, 0.84], fit: true, glow: lit }, function (w, h) {
      const n = noise(w, h, 5, 5);
      return function (x, y) {
        // Leaded diamonds behind a central bar.
        if (x < 1 || x > w - 2 || y < 1 || y > h - 2 || x === 11 || x === 12) return ["soot", 0.1];
        if ((x + y) % 8 === 0 || (x - y + 64) % 8 === 0) return ["soot", 0.35];
        const v = n(x, y);
        if (lit) {
          const d = Math.hypot(x - 12, y - 19) / 18; // candle somewhere inside
          return ["amber", 0.85 - d * 0.55 + (v - 0.5) * 0.25];
        }
        return ["water", 0.1 + v * 0.5 + (y < 8 ? 0.15 : 0)];
      };
    });
  }
  windowTexture("windowLit", true);
  windowTexture("windowDark", false);

  Game.defineTexture("chapelWindow", 24, 64, { metres: [0.75, 2], cutout: true, glow: true, fit: true },
    function (w, h) {
      const n = noise(w, h, 6, 14);
      return function (x, y) {
        const cx = Math.abs(x - 11.5);
        // Pointed arch.
        if (y < 18 && Math.hypot(cx + 6, 18 - y) > 18) return null;
        const inner = y < 18 ? Math.hypot(cx + 6, 18 - y) < 15.8 : cx < 9.6 && y < h - 3;
        if (!inner) return ["stone", 0.35 + n(x, y) * 0.4];
        if (x === 11 || x === 12 || y % 12 === 0 || (x + y) % 8 === 0 || (x - y + 64) % 8 === 0) return ["soot", 0.1];
        const pane = n(Math.floor(x / 6) * 6, Math.floor(y / 10) * 10);
        return [pane > 0.62 ? "ember" : "amber", 0.28 + n(x, y) * 0.36];
      };
    });

  Game.defineTexture("lantern", 8, 8, { metres: [0.25, 0.25], glow: true, fit: true }, function () {
    return function (x, y) {
      if (x === 0 || x === 7 || y === 0 || y === 7) return ["iron", 0.3];
      return ["amber", 1 - Math.hypot(x - 3.5, y - 4.5) * 0.12];
    };
  });
  // For things held close to the eye (js/held.js): finer grained.
  // The arm is three plain blocks, so fingers, knuckles and shadows are
  // painted on. One picture per face: "Top" has the far end at row 0,
  // "Side" has the far end at x = 0.
  const shade = function (v) { return ["skin", v]; };
  // A right hand, palm down: the four fingers go over the handle and
  // curl back under it, the thumb lies along the near side.
  const FINGER = [0.78, 0.98, 0.86, 0.64, 0.16]; // across one finger
  Game.defineTexture("fistTop", 20, 20, { metres: [0.104, 0.11], fit: true }, function (w, h) {
    const n = noise(w, h, 5, 5), knuckles = [9, 8, 9, 11];
    return function (x, y) {
      const i = x / 5 | 0, gap = x % 5 === 4 && i < 3, k = y - knuckles[i];
      const grime = (n(x, y) - 0.5) * 0.18;
      if (k < 0) return shade((gap ? 0.16 : FINGER[Math.min(x % 5, 3)]) - (k === -6 && !gap ? 0.26 : 0) + grime);
      if (k < 2) return shade((gap ? 0.4 : 1) + grime * 0.4);
      if (k === 2) return shade(0.5 + grime);
      return shade(0.7 - (gap ? 0.12 : 0) + grime); // back of the hand
    };
  });
  Game.defineTexture("fistFront", 20, 12, { metres: [0.104, 0.062], fit: true }, function () {
    return function (x, y) { return shade(FINGER[(19 - x) % 5] - (y === 5 ? 0.26 : 0) - y * 0.03); };
  });
  Game.defineTexture("fistThumb", 20, 12, { metres: [0.11, 0.062], fit: true }, function (w, h) {
    const n = noise(w, h, 5, 4);
    return function (x, y) {
      const grime = (n(x, y) - 0.5) * 0.16, d = Math.abs(y - 8) + Math.max(0, 9 - x) * 0.7;
      // The hole the handle goes through, in front of the thumb.
      if (x > 2 && x < 7 && y > 4 && y < 10) return shade(0);
      if (x > 3 && d < 2.8) { // the thumb, nail first
        return x < 11 && y < 8 ? ["pale", 0.5] : shade(0.88 - (y - 7) * 0.1 - (x === 14 ? 0.24 : 0) + grime);
      }
      if (x > 2 && x < 17 && d < 4) return shade(0.14);
      return shade(0.8 - y * 0.05 - (x === 4 && y < 5 ? 0.24 : 0) + grime); // first finger
    };
  });
  Game.defineTexture("fistUnder", 20, 20, { metres: [0.104, 0.11], fit: true }, function () {
    return function (x, y) { // row 0 is the wrist; fingertips tucked in
      if (y < 7) return shade(0.42);
      return shade(y === 7 ? 0.1 : FINGER[x % 5] * 0.6);
    };
  });
  Game.defineTexture("fistOuter", 20, 12, { metres: [0.11, 0.062], fit: true }, function (w, h) {
    const n = noise(w, h, 5, 4);
    return function (x, y) { return shade(0.66 - y * 0.035 + (n(x, y) - 0.5) * 0.25); };
  });
  Game.defineTexture("wristTop", 12, 16, { metres: [0.07, 0.12], fit: true }, function (w, h) {
    const n = noise(w, h, 4, 5);
    return function (x, y) { // darkest under the cuff
      return shade(0.7 - (x === 4 || x === 8 ? 0.1 : 0) - Math.max(0, y - 10) * 0.1 + (n(x, y) - 0.5) * 0.2);
    };
  });
  Game.defineTexture("wristSide", 16, 12, { metres: [0.12, 0.07], fit: true }, function (w, h) {
    const n = noise(w, h, 5, 4);
    return function (x, y) {
      return shade(0.76 - y * 0.05 - Math.max(0, x - 10) * 0.08 + (n(x, y) - 0.5) * 0.2);
    };
  });
  // Rough cloth: along = pixels from the cuff, across = towards the underside.
  function sleeve(along, across, fold, weave) {
    if (along === 5) return ["cloth", 0.02];                                   // hem
    if (along < 5) return ["cloth", 0.56 - across * 0.028 - (along === 3 && across % 3 === 0 ? 0.3 : 0)];
    const crease = fold > 0.64 ? -0.24 : fold > 0.54 ? 0.14 : 0;
    return ["cloth", 0.46 - across * 0.026 + crease + (weave - 0.5) * 0.16];
  }
  Game.defineTexture("sleeveSide", 128, 16, { metres: [0.95, 0.105], fit: true }, function (w, h) {
    const fold = noise(w, h, 14, 2), weave = noise(w, h, 64, 8);
    return function (x, y) { return sleeve(x, y, fold((x + y) % w, y), weave(x, y)); };
  });
  Game.defineTexture("sleeveTop", 16, 128, { metres: [0.105, 0.95], fit: true }, function (w, h) {
    const fold = noise(w, h, 2, 14), weave = noise(w, h, 8, 64);
    return function (x, y) { return sleeve(y, 0, fold(x, (y + x) % h), weave(x, y)); };
  });
  Game.defineTexture("lampIron", 16, 16, { metres: [0.16, 0.16] }, function (w, h) {
    const n = noise(w, h, 6, 6);
    return function (x, y) { return [n(x, y) > 0.86 ? "rust" : "iron", 0.75 + (n(x, y) - 0.3) * 0.6]; };
  });
  // Firelight behind sooty glass. Each frame is one moment of a loop:
  // the bright patch wanders and waves of light climb through it.
  Game.LAMP_FRAMES = 24;
  for (let f = 0; f < Game.LAMP_FRAMES; f++) {
    Game.defineTexture("lampGlass" + (f || ""), 12, 14, { metres: [0.112, 0.125], glow: true, fit: true }, function () {
      const a = f / Game.LAMP_FRAMES * Math.PI * 2; // whole turns only, so it loops
      const cx = 5.5 + Math.sin(a) * 1.3 + Math.sin(a * 3 + 1) * 0.7;
      const cy = 8.2 + Math.sin(a * 2 + 2) * 1.2;
      const size = 1 + Math.sin(a * 3) * 0.1 + Math.sin(a * 5 + 1) * 0.08;
      return function (x, y) {
        const d = Math.hypot(x - cx, (y - cy) * 0.75) / size;
        const wave = Math.sin(x * 0.8 + Math.sin(a + y * 0.5) * 1.2) * Math.sin(y * 0.75 + a * 3);
        return ["amber", Game.clamp(0.8 - d * 0.075 + wave * 0.09, 0.18, 0.82)];
      };
    });
  }
  Game.defineTexture("coals", 16, 16, { metres: [0.5, 0.5], glow: true }, function (w, h) {
    const n = noise(w, h, 6, 6);
    return function (x, y) { return ["ember", n(x, y) * 1.1 - 0.1]; };
  });

  Game.defineTexture("sign", 64, 16, { metres: [1.6, 0.4], fit: true }, function (w, h) {
    const font = {
      V: "101101101111010", I: "111010010010111", L: "100100100100111",
      A: "010101111101101", G: "011100101101011", E: "111100110100111",
    };
    const grain = noise(w, h, 5, 8);
    return function (x, y) {
      const i = Math.floor((x - 9) / 7), cx = Math.floor(((x - 9) % 7) / 2), cy = Math.floor((y - 3) / 2);
      const letter = font["VILLAGE"[i]];
      if (letter && x >= 9 && cx < 3 && cy >= 0 && cy < 5 && letter[cy * 3 + cx] === "1") {
        return ["soot", 0.4];
      }
      return ["wood", y === 0 || y === h - 1 ? 0.15 : 0.62 + (grain(x, y) - 0.5) * 0.6];
    };
  });
})();
