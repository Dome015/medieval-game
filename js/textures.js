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
    // Buildings, as weather and smoke leave them: limewash gone grey,
    // ochre gone dull, clay tiles gone brown, straw gone the colour of rain.
    daub: ["#241f18", "#3b3429", "#544a3b", "#6b604d", "#80745f", "#93876f"],
    ochre: ["#241d13", "#3b301f", "#51432c", "#665538", "#796746", "#8a7753"],
    tile: ["#170f0c", "#281813", "#3a231c", "#4b2f26", "#5d3d32"],
    oldstraw: ["#1b1711", "#2d261c", "#40372a", "#534838", "#665a46", "#7a6d56"],
    stone: ["#1d1c1b", "#32302d", "#474440", "#5d5953", "#757067", "#8d877b"],
    wood: ["#1c1611", "#33271d", "#4b3a2b", "#63503c", "#7b664f", "#948069"],
    beam: ["#15110e", "#271f19", "#392e25", "#4b3e32", "#5f5041"],
    slate: ["#171514", "#26221f", "#37302b", "#493f37", "#5d5045"],
    pine: ["#0c100d", "#151b15", "#1f271e", "#2c3527", "#3d4533"],
    moss: ["#222619", "#343923", "#494d30", "#5f613f"],
    rust: ["#1f0e0b", "#371711", "#522419", "#6d3524", "#874a33"],
    // Dyed wool, as a village could have it: woad's dull blue, madder's
    // brick red (js/models/peasant.js).
    woad: ["#14171b", "#20262d", "#2e3740", "#3e4955", "#525d68"],
    madder: ["#220f0c", "#3a1913", "#55251b", "#6f3425", "#874536"],
    cloth: ["#383128", "#564c3d", "#756953", "#92856b", "#ada084"],
    iron: ["#0f0f10", "#1b1b1c", "#2a2a2a", "#3d3c3a"],
    // Iron that is worn and handled: armour and blades, dull, never bright.
    steel: ["#0d0d0d", "#1b1a19", "#2c2a28", "#403e3a", "#57544e", "#716d65"],
    water: ["#12150f", "#1c2119", "#292f25", "#3a4034", "#565a49"],
    bark: ["#1a1613", "#2e2821", "#433a30", "#594f42", "#6f6555"],
    pale: ["#4c4739", "#6b6451", "#898069", "#a69b81"],
    amber: ["#3a1a08", "#7a3a0e", "#b9661c", "#e09a3c", "#f3cf7c"],
    skin: ["#2a1d16", "#4a3427", "#6e503c", "#8f6c52", "#a98568"],
    // The same skin weathered (0.68 of it): the villagers', their faces
    // and their hands ("handTop" and so on, below).
    weathered: ["#1d140f", "#32231b", "#4b3629", "#614938", "#735a47"],
    ruddy: ["#1e130f", "#352119", "#502f24", "#683f31", "#7a5140"], // the same, flushed
    blush: ["#1d140f", "#33221a", "#4d3327", "#644536", "#765745"], // and only a little
    gold: ["#211a10", "#443419", "#6b5428", "#91743a", "#b59a60"],
    ember: ["#1a0805", "#4a1207", "#932c0c", "#d8641a", "#f6b04a"],
    bay: ["#140e0b", "#22170f", "#332216", "#46301e", "#5a3f28", "#6f5034"],
    heather: ["#1a1518", "#30242b", "#48353f", "#604a55", "#77606b"], // heather and thistles, gone dusty
  };
  Object.keys(RAMPS).forEach(function (name) {
    RAMPS[name] = RAMPS[name].map(function (hex) {
      const n = parseInt(hex.slice(1), 16);
      return [n >> 16, (n >> 8) & 255, n & 255];
    });
  });

  const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
  Game.RAMPS = RAMPS; // (the model editor's palette)

  Game.textures = {};   // name -> THREE texture
  Game.textureInfo = {}; // name -> options

  // Paints a picture by the rules above onto a canvas of its own: for
  // textures, and for the interface (js/items.js, js/inventory-ui.js).
  Game.paint = function (name, w, h, options, setup) {
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    const image = ctx.createImageData(w, h);
    // options.dither: how strongly shades between two of the ramp's
    // colours are dithered (default 0.6); low makes flatter patches.
    // options.blend: no stepping at all, shades in between are mixed
    // (for faces and figures, where steps read as blotches).
    const dither = options.dither == null ? 0.6 : options.dither;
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
          let c;
          if (options.blend) {
            const lo = Math.min(ramp.length - 2, Math.floor(t)), f = t - lo;
            c = [0, 1, 2].map(function (j) { return Math.round(ramp[lo][j] + (ramp[lo + 1][j] - ramp[lo][j]) * f); });
          } else {
            c = ramp[Math.min(ramp.length - 1, Math.floor(t + 0.5 + (d - 0.5) * dither))];
          }
          const i = (y * w + x) * 4;
          image.data[i] = c[0];
          image.data[i + 1] = c[1];
          image.data[i + 2] = c[2];
          image.data[i + 3] = 255;
        }
      }
    });
    ctx.putImageData(image, 0, 0);
    return canvas;
  };
  Game.defineTexture = function (name, w, h, options, setup) {
    finishTexture(name, Game.paint(name, w, h, options, setup), options, w, h);
  };

  // A texture from its pixels as they are (the model editor's pictures,
  // js/models/edited.js): `rgba` holds w * h * 4 bytes, row 0 at the top.
  // Defining a name again replaces it.
  Game.defineTexturePixels = function (name, w, h, options, rgba) {
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d"), image = ctx.createImageData(w, h);
    image.data.set(rgba);
    ctx.putImageData(image, 0, 0);
    finishTexture(name, canvas, Object.assign({}, options), w, h);
  };

  function finishTexture(name, canvas, options, w, h) {
    const texture = new THREE.CanvasTexture(canvas);
    texture.magFilter = THREE.NearestFilter;
    // Hard pixels up close; pre-shrunk copies only stop distant
    // surfaces from boiling as you walk.
    texture.minFilter = options.cutout || options.sharp ? THREE.NearestFilter : THREE.NearestMipmapNearestFilter;
    texture.generateMipmaps = !options.cutout && !options.sharp;
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = options.cutout ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
    texture.colorSpace = THREE.NoColorSpace;
    options.width = w;
    options.height = h;
    Game.textures[name] = texture;
    Game.textureInfo[name] = options;
  }

  // No shrunk copies for a texture already made: for a thin band of one
  // colour against another (a collar), which the averaged copies would
  // smear into a third colour (white on red into pink) at a distance.
  Game.sharpenTexture = function (name) {
    const texture = Game.textures[name];
    Game.textureInfo[name].sharp = true;
    texture.minFilter = THREE.NearestFilter;
    texture.generateMipmaps = false;
    texture.needsUpdate = true;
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

  Game.paint.noise = noise;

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
  // under the eaves, damp, green slime and bare daub at the foot. In a
  // few washes: lime gone grey, ochre, and a wash of the mud itself.
  function plaster(name, ramp, tone) {
    Game.defineTexture(name, 96, 128, { metres: [3, 4] }, function (w, h) {
      const a = noise(w, h, 3, 4), b = noise(w, h, 11, 14), fine = noise(w, h, 40, 50);
      const streak = noise(w, h, 30, 2), broad = noise(w, h, 9, 2), edge = noise(w, h, 12, 2), slime = noise(w, h, 18, 9);
      const lines = cracks(w, h, 9, 34);
      return function (x, y) {
        const up = (h - y) / 32; // metres above the foot of the wall
        const damp = up + (edge(x, y) - 0.5) * 1.2;
        const bare = b(x, y) * 0.55 + a(x + 40, y) * 0.45;
        if (bare > 0.7 || damp < 0.16) return ["earth", 0.3 + fine(x, y) * 0.35];
        if (bare > 0.68) return [ramp, 0.12];
        if (lines.get(x, y)) return [ramp, 0.12];
        if (damp < 0.75 && slime(x, y) > 0.5 + damp * 0.35) return ["moss", 0.12 + fine(x, y) * 0.4];
        let v = tone + (a(x, y) - 0.5) * 0.5 + (b(x, y) - 0.5) * 0.26 + (fine(x, y) - 0.5) * 0.16;
        v -= clamp01(1 - damp / 1.5) * 0.42;
        v -= Math.max(0, streak(x, y) - 0.5) * 0.8 + Math.max(0, broad(x, y) - 0.55) * 0.6;
        v -= clamp01((up - 2.9) / 1.1) * 0.18; // smoke, higher up
        return v < 0.2 && fine(x, y) > 0.45 ? ["mud", 0.3 + v] : [ramp, v];
      };
    });
  }
  plaster("plaster", "daub", 0.72);
  plaster("plasterOchre", "ochre", 0.7);
  plaster("plasterMud", "earth", 0.52);

  // Laid over a wall (kit.weather, js/models/kit.js). Where the daub has
  // dropped off: the hazel woven behind it, and a rim of broken mud.
  Game.defineTexture("bareDaub", 40, 40, { metres: [1.25, 1.25], cutout: true, fit: true }, function (w, h) {
    const n = noise(w, h, 7, 7), f = noise(w, h, 20, 20);
    return function (x, y) {
      const d = Math.hypot((x - 19.5) / 19.5, (y - 19.5) / 19.5) + (n(x, y) - 0.5) * 0.75 + (f(x, y) - 0.5) * 0.12;
      if (d > 0.88) return null;
      if (d > 0.72) return ["earth", 0.22 + f(x, y) * 0.4];
      if (y % 5 === 4 || d > 0.67) return ["soot", 0.25];
      const over = (Math.floor(x / 9) + Math.floor(y / 5)) % 2;
      if (x % 9 < 2 && !over) return ["bark", 0.35];
      return f(x, y) > 0.7 ? ["mud", 0.4] : ["bark", 0.3 + f(x, y) * 0.35 + (y % 5 === 0 ? 0.15 : 0)];
    };
  });
  // A stain under a sill or a beam: specks, thinning out within a hand
  // or two, not much darker than the wall.
  Game.defineTexture("dirtRun", 24, 16, { metres: [0.75, 0.5], cutout: true, fit: true }, function (w, h) {
    const n = noise(w, h, 24, 16), broad = noise(w, h, 6, 1);
    return function (x, y) {
      const side = Math.min(1, Math.min(x, w - 1 - x) / 5), k = (1 - y / h) * side * (0.35 + broad(x, 0) * 0.6);
      return n(x, y) > 0.28 + k * 0.45 ? null : ["earth", 0.3 + n(x + 7, y) * 0.3];
    };
  });
  // Mud thrown up, and what grows in the wet, along the foot of a wall.
  Game.defineTexture("filth", 64, 32, { metres: [2, 1], cutout: true, fit: true }, function (w, h) {
    const rise = noise(w, 1, 9, 1), n = noise(w, h, 24, 12), green = noise(w, h, 7, 3);
    return function (x, y) {
      const up = (h - y) / h, top = 0.2 + rise(x, 0) * 0.75;
      if (up > top || BAYER[(x & 3) + (y & 3) * 4] / 16 > (1 - up / top) * 1.5 + (n(x, y) - 0.5) * 0.4) return null;
      return green(x, y) > 0.52 ? ["moss", 0.05 + n(x, y) * 0.35] : ["mud", 0.1 + n(x, y) * 0.35];
    };
  });

  // Woven hazel: rods in and out of upright stakes, for hurdles.
  Game.defineTexture("wattle", 48, 32, { metres: [1.5, 1], cutout: true }, function (w, h) {
    const n = noise(w, h, 16, 10), gap = noise(w, h, 7, 9);
    return function (x, y) {
      const stake = x % 12 < 2, row = Math.floor(y / 3), over = (Math.floor(x / 12) + row) % 2;
      const ragged = y < 3 + gap(x, 0) * 4;
      if (ragged && !stake) return null;
      if (stake && (y < 3 || !over)) return ["bark", 0.55 + n(x, y) * 0.3 - (x % 12) * 0.12];
      if (y % 3 === 2) return gap(x, y) > 0.62 ? null : ["bark", 0.08];
      return ["bark", 0.42 + n(x, y) * 0.5 + (y % 3 === 0 ? 0.14 : 0)];
    };
  });

  // Clay roof tiles, dull red and half gone over to moss.
  Game.defineTexture("tiles", 64, 64, { metres: [2, 2] }, function (w, h) {
    const tone = [], n = noise(w, h, 24, 24), big = noise(w, h, 4, 4);
    for (let i = 0; i < 128; i++) tone.push(rand(-0.13, 0.13));
    return function (x, y) {
      const row = Math.floor(y / 8), at = (x + (row % 2) * 4) % 64, col = Math.floor(at / 8), yy = y % 8;
      if (yy === 7 || at % 8 === 0) return ["soot", 0.35];
      if (tone[(row * 8 + col + 31) % 128] > 0.115) return ["soot", 0.15 + n(x, y) * 0.3]; // slipped and gone
      const v = 0.46 + tone[(row * 8 + col) % 128] + (n(x, y) - 0.5) * 0.25 + (yy === 6 ? 0.14 : yy === 0 ? -0.12 : 0);
      if (big(x, y) > 0.64 && n(x, y) > 0.45) return ["moss", v * 0.5];
      return ["tile", v + (big(x + 30, y + 11) - 0.5) * 0.4];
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
  // Alder leaves: a dense, ragged clump of very dark green, a few
  // gone brown, with holes the sky shows through.
  Game.defineTexture("alderLeaves", 64, 64, { metres: [2, 2], cutout: true, fit: true }, function (w, h) {
    const clump = noise(w, h, 5, 5), n = noise(w, h, 24, 24);
    return function (x, y) {
      const d = Math.hypot(x - 31.5, (y - 34) * 1.1) / 32;
      if (d > 0.97 || clump(x, y) * 0.55 + n(x, y) * 0.55 < 0.2 + d * 0.5) return null;
      const dark = 0.12 + n(x, y + 20) * 0.38 + (1 - y / h) * 0.14;
      return [n(x + 9, y) > 0.8 ? "rust" : "pine", n(x + 9, y) > 0.8 ? dark * 0.6 : dark];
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
      if (big(x + 22, y + 40) > 0.7) return ["moss", v * 0.65];
      if (big(x + 9, y + 13) < 0.24) return ["mud", v * 0.8]; // rotted through
      return ["oldstraw", v];
    };
  });
  Game.defineTexture("shingles", 64, 64, { metres: [2, 2] }, function (w, h) {
    const p = masonry(w, h, [8, 8, 8, 8, 8, 8, 8, 8], 6, 11, "slate"), big = noise(w, h, 4, 4), n = noise(w, h, 16, 8);
    return function (x, y) {
      const c = p(x, y);
      if (n(x, Math.floor(y / 8) * 8) > 0.86) return ["soot", 0.2]; // some gone
      if (big(x, y) > 0.68 && n(x + 5, y) > 0.45) return ["moss", c[1] * 0.55];
      return [c[0], c[1] * 0.9];
    };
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

  // Bracken: fronds arching out from the root, leaflets along each;
  // half of them already dead and brown.
  Game.defineTexture("fern", 48, 32, { metres: [1.5, 1], cutout: true, fit: true, wind: true }, function (w, h) {
    const b = buffer(w, h);
    for (let i = 0; i < 15; i++) {
      const side = i % 2 ? 1 : -1, reach = rand(6, 22), rise = rand(12, 29), dead = Game.rng() < 0.45;
      const ramp = dead ? "straw" : "moss", tone = rand(-0.1, 0.12) - (dead ? 0.08 : 0);
      for (let t = 0; t <= 1; t += 0.03) {
        const x = w / 2 + side * reach * t + rand(-0.4, 0.4), y = h - 1 - rise * Math.sin(t * 2.2) * (1 - t * 0.25);
        b.set(x, y, [ramp, 0.3 + tone]);
        const leaf = Math.round((1 - t * 0.8) * 4.5);
        for (let k = 1; k <= leaf; k++) { // leaflets hang off both sides
          b.set(x - side * k * 0.3, y + k, [ramp, 0.5 + tone - k * 0.06]);
          b.set(x + side * k * 0.4, y - k * 0.6 + 1, [ramp, 0.42 + tone]);
        }
      }
    }
    return function (x, y) { return b.get(x, y); };
  });
  // Dead weeds: thistle and dock gone to seed, tall dry stalks with a
  // few dark seed heads and a ragged leaf or two.
  Game.defineTexture("weeds", 32, 40, { metres: [1, 1.25], cutout: true, fit: true, wind: true }, function (w, h) {
    const b = buffer(w, h);
    for (let i = 0; i < 7; i++) {
      const x = rand(4, w - 5), top = rand(0.45, 1) * (h - 4), l = rand(-4, 4), tone = rand(-0.1, 0.1);
      const tx = Game.clamp(x + l, 2, w - 3), ty = h - top;
      b.line(x, h - 1, tx, ty, function (t) { return ["straw", 0.22 + t * 0.35 + tone]; });
      if (Game.rng() < 0.7) { // a seed head
        for (let k = 0; k < 4; k++) b.set(tx + (k % 2) - 0.5, ty - 1 + (k >> 1), ["bark", 0.25 + k * 0.05]);
      } else { // dock: a spike of rusty seeds
        for (let k = 0; k < 6; k++) b.set(tx + (k % 2), ty + k, ["rust", 0.45 + (k % 3) * 0.1]);
      }
      if (Game.rng() < 0.6) { // a hanging dead leaf
        const ly = h - top * rand(0.2, 0.5);
        for (let k = 0; k < 3; k++) b.set(x + 1 + k, ly + k * 0.7, ["straw", 0.3 - k * 0.04]);
      }
    }
    return function (x, y) { return b.get(x, y); };
  });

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
  function awning(name, ramp, tone) {
    Game.defineTexture(name, 64, 64, { metres: [2, 2] }, function (w, h) {
      const a = noise(w, h, 5, 4), b = noise(w, h, 20, 6), stain = noise(w, h, 6, 5), fine = noise(w, h, 30, 30);
      const px = Math.floor(rand(6, 40)), py = Math.floor(rand(8, 40));
      return function (x, y) {
        const v = (a(x, y) - 0.5) * 0.6 + (b(x, y) - 0.5) * 0.3, s = stain(x, y);
        if (s > 0.7) return ["mud", 0.75 - (s - 0.7) * 1.2 + v * 0.5];   // bird lime, soot, last year's leaves
        if (x >= px && x < px + 13 && y >= py && y < py + 10) return ["cloth", (x === px || y === py || x === px + 12 || y === py + 9 ? 0.15 : 0.36) + v * 0.6]; // a patch
        if (s > 0.64 && fine(x, y) > 0.5) return ["mud", 0.6];
        return x % 32 < 16 ? [ramp, tone * 0.85 + v] : ["cloth", 0.44 + v];
      };
    });
  }
  awning("awning", "rust", 0.6);
  awning("awningGreen", "moss", 0.45);
  awning("awningBlue", "woad", 0.55);

  // Dyed lengths and washing, one colour each.
  [["clothMadder", "madder", 0.6], ["clothWoad", "woad", 0.6], ["clothMoss", "moss", 0.5]].forEach(function (c) {
    Game.defineTexture(c[0], 32, 32, { metres: [1, 1] }, function (w, h) {
      const a = noise(w, h, 5, 2), b = noise(w, h, 12, 12);
      return function (x, y) { return [c[1], c[2] + (a(x, y) - 0.5) * 0.5 + (b(x, y) - 0.5) * 0.15]; };
    });
  });
  // Goods on the stalls, seen from a few metres: patches of shade.
  [["clay", "rust", 0.42, 6], ["greens", "moss", 0.5, 9], ["crust", "wood", 0.6, 7], ["apples", "madder", 0.7, 5]].forEach(function (g) {
    Game.defineTexture(g[0], 16, 16, { metres: [0.4, 0.4] }, function (w, h) {
      const a = noise(w, h, g[3], g[3]);
      return function (x, y) { return [g[1], g[2] + (a(x, y) - 0.5) * 0.7]; };
    });
  });
  // Fish laid side by side on a board, heads up.
  Game.defineTexture("fishes", 48, 24, { metres: [1.2, 0.6], fit: true }, function (w, h) {
    const n = noise(w, h, 20, 10);
    return function (x, y) {
      const i = x % 8 - 3.5, u = (y - 2) / 20;
      if (u < 0 || u > 1) return ["wood", 0.35 + n(x, y) * 0.2];
      const half = u < 0.75 ? 3 * Math.pow(Math.sin(Math.PI * Math.min(1, u * 0.95 + 0.12)), 0.7) : (u - 0.7) * 9;
      if (Math.abs(i) > half) return ["wood", 0.18 + n(x, y) * 0.2];
      if (y === 5 && Math.abs(i) === 1.5) return ["soot", 0.1];
      return [i < 0 ? "stone" : "iron", (i < 0 ? 0.65 : 0.85) + (n(x, y) - 0.5) * 0.4];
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

  // ---- Horse and wagon (js/models/horse.js, wagon.js) --------------
  // Coat: a dark bay, the hair running along the body.
  Game.defineTexture("coat", 64, 64, { metres: [2, 2] }, function (w, h) {
    const big = noise(w, h, 3, 4), hair = noise(w, h, 32, 4);
    return function (x, y) {
      return ["bay", 0.55 + (big(x, y) - 0.5) * 0.45 + (hair(x, y) - 0.5) * 0.35];
    };
  });
  // Mane and tail: strands, nearly black.
  // ---- People ------------------------------------------------------
  // Weathered skin, blotchy from sun and cold.
  Game.defineTexture("skin", 16, 16, { metres: [0.3, 0.3] }, function (w, h) {
    const a = noise(w, h, 4, 4), b = noise(w, h, 8, 8);
    return function (x, y) { return ["skin", 0.5 + (a(x, y) - 0.5) * 0.35 + (b(x, y) - 0.5) * 0.2]; };
  });
  // Faces, painted on the front of a plain head, 16 x 16 from brow to
  // chin. `beard`: grey and full; otherwise a few days' stubble.
  function face(beard) {
    return function (w, h) {
      const n = noise(w, h, 8, 8);
      return function (x, y) {
        const v = n(x, y), side = Math.min(x, w - 1 - x);
        if (y >= 4 && y <= 5 && side >= 3 && side <= 5) return ["soot", y === 4 ? 0.9 : 0.4]; // eyes in shadow
        if (y === 3 && side >= 2 && side <= 6) return [beard ? "pale" : "bark", beard ? 0.7 : 0.25]; // brows
        if (y >= 6 && y <= 10 && side === 7) return ["skin", 0.62]; // the ridge of the nose
        if (y >= 6 && y <= 10 && side === 6) return ["skin", 0.3];
        if (beard && y >= 9) return y === 11 && side >= 5 ? ["soot", 0.5] : ["pale", 0.35 + v * 0.45];
        if (y === 12 && side >= 5) return ["skin", 0.12]; // mouth
        if (!beard && y >= 10 && side < 7 && v > 0.45) return ["bark", 0.3]; // stubble
        return ["skin", 0.42 + (v - 0.5) * 0.25 - (side < 2 ? 0.12 : 0)];
      };
    };
  }
  Game.defineTexture("face", 16, 16, { metres: [0.15, 0.15], fit: true }, face(false));
  Game.defineTexture("faceOld", 16, 16, { metres: [0.15, 0.15], fit: true }, face(true));
  // Undyed wool, felted and dirty: tunics and hose.
  Game.defineTexture("wool", 32, 32, { metres: [0.8, 0.8] }, function (w, h) {
    const a = noise(w, h, 5, 5), b = noise(w, h, 16, 16);
    return function (x, y) {
      const weave = (x + y) % 3 === 0 ? -0.08 : 0;
      return ["earth", 0.32 + weave + (a(x, y) - 0.5) * 0.35 + (b(x, y) - 0.5) * 0.25 - (y < 5 ? 0.12 : 0)];
    };
  });
  // Coarse linen for a smock: pale once, grey-brown now.
  Game.defineTexture("linen", 32, 32, { metres: [0.8, 0.8] }, function (w, h) {
    const a = noise(w, h, 4, 6), b = noise(w, h, 16, 16);
    return function (x, y) {
      return ["pale", 0.38 + (x % 2 ? -0.05 : 0) + (a(x, y) - 0.5) * 0.4 + (b(x, y) - 0.5) * 0.2 - (y < 7 ? 0.15 : 0)];
    };
  });
  // A hood and shoulder cape of dark russet wool.
  Game.defineTexture("hood", 32, 32, { metres: [0.8, 0.8] }, function (w, h) {
    const a = noise(w, h, 5, 5), b = noise(w, h, 16, 16);
    return function (x, y) { return ["rust", 0.42 + ((x + y) % 3 === 0 ? -0.1 : 0) + (a(x, y) - 0.5) * 0.4 + (b(x, y) - 0.5) * 0.25]; };
  });
  // Worn leather: boots, belts, a jerkin.
  Game.defineTexture("leather", 16, 16, { metres: [0.4, 0.4] }, function (w, h) {
    const a = noise(w, h, 4, 4), b = noise(w, h, 8, 8);
    return function (x, y) { return ["wood", 0.22 + (a(x, y) - 0.5) * 0.3 + (b(x, y) > 0.75 ? 0.15 : 0)]; };
  });
  // A plaited straw hat, sun-bleached and frayed.
  Game.defineTexture("strawHat", 32, 16, { metres: [0.5, 0.25] }, function (w, h) {
    const a = noise(w, h, 6, 3);
    return function (x, y) {
      const plait = ((x >> 1) + y) % 4 < 2 ? 0.1 : -0.06;
      return ["straw", 0.5 + plait + (a(x, y) - 0.5) * 0.35 - (y % 4 === 0 ? 0.15 : 0)];
    };
  });
  // Wool in the dull plant dyes a peasant could get: walnut brown,
  // a weld-and-woad green gone grey, madder faded to a brick russet.
  function dyedWool(ramp, base) {
    return function (w, h) {
      const a = noise(w, h, 5, 5), b = noise(w, h, 16, 16);
      return function (x, y) {
        const weave = (x + y) % 3 === 0 ? -0.07 : (x - y + 64) % 3 === 0 ? 0.04 : 0;
        const wear = a(x, y) - 0.5;
        return [ramp, base + weave + wear * 0.35 + (b(x, y) - 0.5) * 0.22 - (y < 6 ? 0.1 : 0)];
      };
    };
  }
  Game.defineTexture("woolBrown", 32, 32, { metres: [0.7, 0.7] }, dyedWool("earth", 0.3));
  Game.defineTexture("woolGreen", 32, 32, { metres: [0.7, 0.7] }, dyedWool("moss", 0.55));
  Game.defineTexture("woolRusset", 32, 32, { metres: [0.7, 0.7] }, dyedWool("rust", 0.36));
  // Dark wool hose.
  Game.defineTexture("hose", 32, 32, { metres: [0.6, 0.6] }, function (w, h) {
    const a = noise(w, h, 4, 8);
    return function (x, y) { return ["bark", 0.25 + ((x + y) % 3 === 0 ? -0.1 : 0) + (a(x, y) - 0.5) * 0.3]; };
  });
  // A linen coif: the cleanest thing he owns, which is not saying much.
  Game.defineTexture("coif", 16, 16, { metres: [0.3, 0.3] }, function (w, h) {
    const a = noise(w, h, 4, 4);
    return function (x, y) { return ["pale", 0.62 + (a(x, y) - 0.5) * 0.35 - (x === 7 ? 0.15 : 0)]; }; // a seam over the crown
  });
  // Linen strips wound round the shins.
  Game.defineTexture("wraps", 16, 16, { metres: [0.25, 0.25] }, function (w, h) {
    const a = noise(w, h, 4, 4);
    return function (x, y) { return ["pale", ((x + y * 2) % 8 < 1 ? 0.12 : 0.4) + (a(x, y) - 0.5) * 0.3]; };
  });
  // A whole head wrapped round a rounded shape: the face is in the
  // middle of the front (u = 0.75 on a loft), hair behind and on top.
  // Rows from the top: crown 0-4, brow 9, eyes 10-11, nose to 15,
  // mouth 18, chin 23. `hair` and `beard` are ramps, or null.
  function head(hair, beard, hairTone) {
    return function (w, h) {
      const n = noise(w, h, 12, 6), m = noise(w, h, 24, 12);
      return function (x, y) {
        let dx = x - w * 0.75;
        if (dx > w / 2) dx -= w;
        if (dx < -w / 2) dx += w;
        const side = Math.abs(dx), v = n(x, y), skin = 0.45 + (v - 0.5) * 0.2;
        // Hair: over the top, and all round behind the ears.
        if (hair && (y < 7 - (side < 6 ? 2 : 0) || (side > 10 && y < 17))) {
          return [hair, hairTone + (m(x, y) - 0.5) * 0.4 - (x % 3 === 0 ? 0.1 : 0)];
        }
        if (side > 10) return ["skin", skin - 0.1];
        if (y === 9 && side >= 1 && side <= 5) return [beard || "bark", beard ? 0.55 : 0.18]; // brows
        if (y === 10 && side >= 2 && side <= 5) return ["skin", 0.22]; // the shadow under them
        if (y === 11 && side >= 2 && side <= 4) return side === 3 ? ["soot", 0.3] : ["pale", 0.5]; // eyes
        if (y >= 11 && y <= 15 && side === 0) return ["skin", 0.62 - (y === 15 ? 0.3 : 0)]; // nose
        if (y >= 12 && y <= 15 && side === 1) return ["skin", 0.3];
        if (y >= 12 && y <= 15 && side >= 5 && side <= 7) return ["skin", skin - 0.12]; // hollow cheeks
        if (beard && y >= 16 && side <= 9) {
          if (y === 18 && side <= 2) return ["soot", 0.6];
          return [beard, 0.45 + (m(x, y) - 0.5) * 0.5 - (side > 7 ? 0.15 : 0)];
        }
        if (y === 18 && side <= 2) return ["skin", 0.1]; // mouth
        if (y === 19 && side <= 2) return ["skin", 0.55];
        if (y >= 17 && side <= 8 && m(x, y) > 0.62) return ["skin", skin - 0.14]; // stubble
        return ["skin", skin];
      };
    };
  }
  Game.defineTexture("headYoung", 48, 24, { metres: [0.6, 0.3], fit: true }, head("bark", null, 0.2));
  Game.defineTexture("headOld", 48, 24, { metres: [0.6, 0.3], fit: true }, head("pale", "pale", 0.45));
  // Grey hair, thinning.
  Game.defineTexture("hairGrey", 16, 16, { metres: [0.2, 0.2] }, function (w, h) {
    const strand = [], along = noise(w, h, 4, 4);
    for (let x = 0; x < w; x++) strand.push(rand(0.2, 0.7));
    return function (x, y) { return ["pale", strand[x] * 0.7 + (along(x, y) - 0.5) * 0.3]; };
  });

  Game.defineTexture("mane", 16, 32, { metres: [0.5, 1] }, function (w, h) {
    const strand = [], along = noise(w, h, 4, 6);
    for (let x = 0; x < w; x++) strand.push(rand(0.1, 0.6));
    return function (x, y) {
      const v = strand[x] + (along(x, y) - 0.5) * 0.4;
      return [v > 0.45 ? "bay" : "soot", v > 0.45 ? v - 0.2 : v * 2];
    };
  });
  // Lower leg to the ground, whole: black skin at the top, pale dirty
  // feathers over the fetlock, then the hoof. Row 0 is the ground.
  Game.defineTexture("hoof", 8, 24, { metres: [0.3, 0.6], fit: true }, function (w, h) {
    const edge = [];
    for (let x = 0; x < w; x++) edge.push(Math.round(rand(9, 13)));
    return function (x, y) {
      if (y < 3) return ["soot", 0.45 + ((x + y) & 1) * 0.3];          // hoof
      if (y < edge[x]) return ["straw", 0.25 + rand(0, 0.35) - (y < 5 ? 0.15 : 0)]; // feathers, muddy
      return ["soot", 0.55 + rand(-0.2, 0.2)];
    };
  });
  // Harness: worn leather straps, stitched along both edges.
  Game.defineTexture("harness", 16, 16, { metres: [0.5, 0.5] }, function (w, h) {
    const n = noise(w, h, 4, 4);
    return function (x, y) {
      if ((y === 1 || y === h - 2) && x % 3 === 0) return ["straw", 0.25];
      if (x === 7 && y === 7) return ["iron", 0.9];
      return ["mud", 0.32 + (n(x, y) - 0.5) * 0.4];
    };
  });
  // A rein: a narrow strap of the same dark leather, darker at its
  // edges, worn unevenly along its length.
  Game.defineTexture("rein", 4, 32, { metres: [0.025, 0.4] }, function (w, h) {
    const n = noise(w, h, 2, 8);
    return function (x, y) {
      const edge = x === 0 || x === w - 1;
      return ["mud", (edge ? 0.14 : 0.28) + (n(x, y) - 0.5) * 0.3 - (y % 11 === 0 ? 0.08 : 0)];
    };
  });
  // The wagon's cover: old canvas, patched and stained from below.
  Game.defineTexture("canvas", 64, 64, { metres: [2, 2] }, function (w, h) {
    const a = noise(w, h, 4, 4), b = noise(w, h, 12, 12), stain = noise(w, h, 5, 3);
    const patches = [];
    for (let i = 0; i < 3; i++) {
      patches.push({ x: Math.floor(rand(4, 44)), y: Math.floor(rand(4, 44)), w: Math.floor(rand(8, 16)), h: Math.floor(rand(7, 14)), t: rand(-0.2, 0.15) });
    }
    return function (x, y) {
      let v = 0.62 + ((x + y) & 1) * 0.05 + (a(x, y) - 0.5) * 0.4 + (b(x, y) - 0.5) * 0.15;
      if (x % 32 === 0) return ["cloth", 0.25 + (y % 4 < 2 ? 0.15 : 0)]; // seams
      for (const p of patches) {
        if (x >= p.x && x < p.x + p.w && y >= p.y && y < p.y + p.h) {
          const rim = x === p.x || y === p.y || x === p.x + p.w - 1 || y === p.y + p.h - 1;
          v += p.t + (rim && (x + y) % 2 ? -0.25 : 0);
        }
      }
      const dirt = Game.clamp((y / h - 0.55) * 2.5, 0, 1) * stain(x, y);
      if (dirt > 0.45) return ["mud", 0.75 - dirt * 0.4];
      return ["cloth", v - dirt * 0.3];
    };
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

  // lit: true, false, or "night": dark by day, candlelit after dusk.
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
  windowTexture("windowNight", "night");

  // A shutter: two boards and a pair of battens.
  Game.defineTexture("shutter", 12, 28, { metres: [0.36, 0.84], fit: true }, function (w, h) {
    const p = planks(w, h, [6, 6], "wood", 0.34);
    return function (x, y) {
      if (x === 0 || x === w - 1 || y === 0 || y === h - 1) return ["soot", 0.3];
      const c = p(x, y), batten = (y > 4 && y < 9) || (y > 19 && y < 24);
      return batten ? ["wood", c[1] * 0.6 + 0.3] : [c[0], c[1]];
    };
  });

  // (the church's are lit for vespers, the chapel's always)
  ["chapelWindow", "churchWindow"].forEach(function (name) { Game.defineTexture(name, 24, 64, { metres: [0.75, 2], cutout: true, glow: name === "churchWindow" ? "night" : true, fit: true },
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
    }); });

  ["lantern", "lanternNight"].forEach(function (name) { // (the street's are lit only at night)
    Game.defineTexture(name, 8, 8, { metres: [0.25, 0.25], glow: name === "lantern" ? true : "night", fit: true }, function () {
      return function (x, y) {
        if (x === 0 || x === 7 || y === 0 || y === 7) return ["iron", 0.3];
        return ["amber", 1 - Math.hypot(x - 3.5, y - 4.5) * 0.12];
      };
    });
  });
  // For things held close to the eye (js/held.js): finer grained.
  // The fist is a plain block, so fingers and knuckles are painted on;
  // the skin is a young carter's: some colour to it, not wrinkled.
  // One picture per face: "Top" has the far end at row 0,
  // "Side" has the far end at x = 0.
  const shade = function (v) { return ["skin", v]; };
  // A right hand, palm down: the four fingers go over the handle and
  // curl back under it, the thumb lies along the near side.
  const FINGER = [0.78, 0.98, 0.86, 0.64, 0.16]; // across one finger
  // Each hand picture twice: as it is, for the player's, and for the
  // villagers ("handTop" and so on) in their weathered skin, its shades
  // mixed as their faces' are. In steps, and off another ramp, the hands
  // came out in other colours than the face.
  const hand = function (name, w, h, options, setup) {
    Game.defineTexture(name, w, h, options, setup);
    Game.defineTexture(name.replace(/^fist/, "hand").replace("wristTop", "handWrist"), w, h, Object.assign({}, options, { blend: true, rig: true }), function (w, h) {
      const at = setup(w, h);
      return function (x, y) { const c = at(x, y); return c[0] === "skin" ? ["weathered", c[1] > 0.74 ? 0.74 + (c[1] - 0.74) * 0.4 : c[1]] : [c[0], c[1] * 0.2]; }; // (its lights, and the nail, no brighter than a face's)
    });
  };
  hand("fistTop", 20, 20, { metres: [0.104, 0.11], fit: true }, function (w, h) {
    const n = noise(w, h, 5, 5), knuckles = [9, 8, 9, 11];
    return function (x, y) {
      const i = x / 5 | 0, gap = x % 5 === 4 && i < 3, k = y - knuckles[i];
      const grime = (n(x, y) - 0.5) * 0.12;
      if (k < 0) return shade((gap ? 0.3 : 0.7 + FINGER[Math.min(x % 5, 3)] * 0.28) - (k === -6 && !gap ? 0.16 : 0) + grime);
      if (k < 2) return shade((gap ? 0.6 : 0.95) + grime);
      if (k === 2) return shade(0.72 + grime);
      return shade(0.8 - (gap ? 0.04 : 0) + grime); // back of the hand: smooth
    };
  });
  hand("fistFront", 20, 12, { metres: [0.104, 0.062], fit: true }, function () {
    return function (x, y) { return shade(0.62 + FINGER[(19 - x) % 5] * 0.3 - (y === 5 ? 0.12 : 0) - y * 0.02); };
  });
  // `holding`: the hole a handle goes through, in front of the thumb;
  // "fistThumbShut" is the same thumb on an empty fist.
  const fistThumb = function (holding) { return function (w, h) {
    const n = noise(w, h, 5, 4);
    return function (x, y) {
      const grime = (n(x, y) - 0.5) * 0.11, d = Math.abs(y - 8) + Math.max(0, 9 - x) * 0.7;
      if (holding && x > 2 && x < 7 && y > 4 && y < 10) return shade(0);
      if (x > 3 && d < 2.8) { // the thumb, nail first
        return x < 11 && y < 8 ? ["pale", 0.55] : shade(0.9 - (y - 7) * 0.06 - (x === 14 ? 0.1 : 0) + grime);
      }
      if (x > 2 && x < 17 && d < 4) return shade(0.4);
      return shade(0.84 - y * 0.03 - (x === 4 && y < 5 ? 0.1 : 0) + grime); // first finger
    };
  }; };
  hand("fistThumb", 20, 12, { metres: [0.11, 0.062], fit: true }, fistThumb(true));
  hand("fistThumbShut", 20, 12, { metres: [0.11, 0.062], fit: true }, fistThumb(false));
  hand("fistUnder", 20, 20, { metres: [0.104, 0.11], fit: true }, function () {
    return function (x, y) { // row 0 is the wrist; fingertips tucked in
      if (y < 7) return shade(0.6);
      return shade(y === 7 ? 0.35 : 0.45 + FINGER[x % 5] * 0.25);
    };
  });
  hand("fistOuter", 20, 12, { metres: [0.11, 0.062], fit: true }, function (w, h) {
    const n = noise(w, h, 5, 4);
    return function (x, y) { return shade(0.76 - y * 0.025 + (n(x, y) - 0.5) * 0.14); };
  });
  hand("wristTop", 12, 16, { metres: [0.07, 0.12], fit: true }, function (w, h) {
    const n = noise(w, h, 4, 5);
    return function (x, y) { // darkest under the cuff
      return shade(0.78 - Math.max(0, y - 11) * 0.07 + (n(x, y) - 0.5) * 0.13);
    };
  });
  Game.defineTexture("wristSide", 16, 12, { metres: [0.12, 0.07], fit: true }, function (w, h) {
    const n = noise(w, h, 5, 4);
    return function (x, y) {
      return shade(0.78 - y * 0.03 - Math.max(0, x - 11) * 0.06 + (n(x, y) - 0.5) * 0.13);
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
  // Small goods (js/items.js), painted large for their size.
  Game.defineTexture("coin", 24, 24, { metres: [2, 2], fit: true }, function (w, h) {
    const n = noise(w, h, 5, 5);
    return function (x, y) { // a raised rim, and a cross struck in the field
      const dx = Math.abs(x - 11.5), dy = Math.abs(y - 11.5), d = Math.hypot(dx, dy);
      const v = d > 9.2 ? 0.8 : d > 7.6 ? 0.25 : Math.min(dx, dy) < 1.7 && Math.max(dx, dy) < 6.2 ? 0.15 : 0.56;
      return ["gold", v + (n(x, y) - 0.5) * 0.24];
    };
  });
  Game.defineTexture("coinEdge", 16, 4, { metres: [2, 0.26] }, function (w, h) {
    const n = noise(w, h, 7, 2);
    return function (x, y) { return ["gold", [0.65, 0.4, 0.32, 0][y] + (n(x, y) - 0.5) * 0.25]; };
  });
  // A rye loaf: baked brown, floury in places; and the pale crumb where
  // it was slashed.
  Game.defineTexture("crust", 32, 32, { metres: [2, 2] }, function (w, h) {
    const n = noise(w, h, 6, 6), g = noise(w, h, 16, 16);
    return function (x, y) { return ["ochre", 0.56 + (n(x, y) - 0.5) * 0.35 + (g(x, y) - 0.5) * 0.25]; };
  });
  Game.defineTexture("crumb", 8, 8, { metres: [0.5, 0.5] }, function (w, h) {
    const n = noise(w, h, 4, 4);
    return function (x, y) { return ["plaster", 0.82 + (n(x, y) - 0.5) * 0.3]; };
  });
  Game.defineTexture("appleSkin", 32, 32, { metres: [2.6, 2.6] }, function (w, h) {
    const s = noise(w, h, 22, 5), g = noise(w, h, 14, 14);
    return function (x, y) { return ["madder", 0.68 + (s(x, y) - 0.5) * 0.45 + (g(x, y) - 0.5) * 0.15]; };
  });
  Game.defineTexture("turnipSkin", 32, 32, { metres: [2.6, 2.7] }, function (w, h) {
    const n = noise(w, h, 8, 8), g = noise(w, h, 14, 24);
    return function (x, y) { // row 0 the crown: purple down to the shoulder, white below
      const v = y + (n(x, y) - 0.5) * 5;
      return v < 11.5 ? ["madder", 0.55 + (g(x, y) - 0.5) * 0.35] : ["plaster", 0.85 + (g(x, y) - 0.5) * 0.3 - (y > 24 ? 0.2 : 0)];
    };
  });
  Game.defineTexture("stalk", 8, 8, { metres: [0.4, 0.4] }, function (w, h) {
    const n = noise(w, h, 4, 2);
    return function (x, y) { return ["grass", 0.82 + (n(x, y) - 0.5) * 0.4]; };
  });
  Game.defineTexture("hemp", 8, 8, { metres: [0.36, 0.3] }, function (w, h) {
    const n = noise(w, h, 4, 4);
    return function (x, y) { return ["oldstraw", ((x + y) % 4 === 0 ? 0.25 : 0.78) + (n(x, y) - 0.5) * 0.4]; };
  });
  Game.defineTexture("hide", 32, 32, { metres: [1.6, 1.6] }, function (w, h) {
    const n = noise(w, h, 5, 5), g = noise(w, h, 16, 16);
    return function (x, y) { // greasy goat hide, a seam sewn up it
      if (x === 8 && y % 3) return ["mud", 0.1];
      return ["mud", 0.66 + (n(x, y) - 0.5) * 0.5 + (g(x, y) - 0.5) * 0.2];
    };
  });
  // Weapons in the hand (js/items.js). The blade: row 0 the point, the
  // left the thick back, the right the edge, whetted bright.
  Game.defineTexture("blade", 8, 24, { metres: [0.035, 0.183], fit: true }, function (w, h) {
    const n = noise(w, h, 3, 6);
    return function (x, y) {
      if (x === 0) return ["iron", 0.9];
      if (n(x, y) > 0.8 && x < 5) return ["iron", 0.75]; // pitted
      return ["stone", (x > 4 ? 0.92 : 0.6) + (n(x, y) - 0.5) * 0.4];
    };
  });
  Game.defineTexture("knifeGrip", 8, 16, { metres: [0.09, 0.14] }, function (w, h) {
    const n = noise(w, h, 8, 3);
    return function (x, y) { return ["wood", 0.42 + (n(x, y) - 0.5) * 0.5]; };
  });
  Game.defineTexture("clubWood", 16, 32, { metres: [0.16, 0.32] }, function (w, h) {
    const n = noise(w, h, 8, 3), k = noise(w, h, 4, 4);
    return function (x, y) { return ["wood", 0.5 + (n(x, y) - 0.5) * 0.45 - (k(x, y) > 0.8 ? 0.28 : 0)]; };
  });
  Game.defineTexture("clubEnd", 8, 8, { metres: [0.09, 0.09] }, function () {
    return function (x, y) { return ["wood", 0.72 - (Math.round(Math.hypot(x - 3.5, y - 3.5)) % 2) * 0.2]; };
  });
  Game.defineTexture("gripHide", 16, 8, { metres: [0.14, 0.055] }, function (w, h) {
    const n = noise(w, h, 5, 4);
    return function (x, y) { // wound at a slant
      const turn = (y * 2 + x) % 16;
      return ["beam", (turn < 3 ? 0.08 : 0.5 + (turn - 8) * 0.02) + (n(x, y) - 0.5) * 0.3];
    };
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

  // Written and nailed up: few can read these either.
  Game.defineTexture("notice", 12, 16, { metres: [0.3, 0.4], fit: true }, function (w, h) {
    const n = noise(w, h, 5, 6);
    return function (x, y) {
      if (y > 2 && y < 13 && y % 2 && x > 1 && x < 10 - (y * 7) % 4 && (x * 5 + y * 3) % 7) return ["soot", 0.7];
      if (x > 7 && y > 12 && x < 10) return ["madder", 0.5];
      return ["cloth", 0.5 + n(x, y) * 0.5];
    };
  });

  // The same, out by day: ash, and black ends of logs.
  Game.defineTexture("embers", 16, 16, { metres: [0.5, 0.5], glow: "night" }, function (w, h) {
    const n = noise(w, h, 6, 6);
    return function (x, y) { return ["ember", n(x, y) * 1.1 - 0.05]; };
  });

  // Hanging signs: few can read, so each trade hangs out its picture.
  const TRADES = {
    // (16 x 14, drawn: # dark, o pale, . board)
    inn: ["................", "...######.......", "...#oooo#.......", "...######.......", "...#.#.##.##....", "...#.#.#...#....", "...#.#.#...#....",
      "...#.#.#...#....", "...#.#.#...#....", "...#.#.##.##....", "...#.#.#........", "...######.......", "................", "................"],
    loaf: ["................", "................", "................", ".....######.....", "...##oooooo##...", "..#oo#oo#ooo#...", "..#ooo#oo#ooo#..",
      ".#oooo#oo#oooo#.", ".#ooooooooooooo#", ".##oooooooooooo#", "..############..", "................", "................", "................"],
    shoe: ["................", "...####.........", "...#oo#.........", "...#oo#.........", "...#oo#.........", "...#ooo#........", "...#oooo##......",
      "...#oooooo###...", "...#ooooooooo#..", "...#oooooooooo#.", "...############.", "...##...........", "................", "................"],
    shears: ["................", "..##........##..", "...##......##...", "....##....##....", ".....##..##.....", "......####......", ".......##.......",
      "......####......", ".....##..##.....", "...###....###...", "..#o#......#o#..", "..#o#......#o#..", "...#........#...", "................"],
    mortar: ["................", "..........##....", ".........#o#....", "........#o#.....", "..#############.", "..#ooooooooooo#.", "...#ooooooooo#..",
      "...#ooooooooo#..", "....#ooooooo#...", ".....#ooooo#....", "......#ooo#.....", "....#########...", "................", "................"],
    key: ["................", "...####.........", "..#oooo#........", ".#oo##oo#.......", ".#o#..#o########", ".#o#..#ooooooooo", ".#oo##oo####o#o#", "..#oooo#...#o#o#", "...####....###.#",
      "................", "................", "................", "................", "................"],
    cask: ["................", "....########....", "...#oooooooo#...", "..############..", "..#oo#oo#oo#o#..", ".#ooo#oo#oo#oo#.", ".#ooo#oo#oo#oo#.", ".#ooo#oo#oo#oo#.",
      ".#ooo#oo#oo#oo#.", "..#oo#oo#oo#o#..", "..############..", "...#oooooooo#...", "....########....", "................"],
    candle: [".......#........", "......#o#.......", "......#o#.......", ".......#........", ".....#####......", ".....#ooo#......", ".....#ooo#......", ".....#ooo#......",
      ".....#ooo#......", ".....#ooo#......", "...#########....", "..#ooooooooo#...", "...#########....", "................"],
    horseshoe: ["................", "....##....##....", "...#o#....#o#...", "...#o#....#o#...", "..#o#......#o#..", "..#o#......#o#..", "..#o#......#o#..",
      "..#oo#....#oo#..", "...#oo####oo#...", "...##oooooo##...", ".....######.....", "................", "................", "................"],
  };
  Object.keys(TRADES).forEach(function (name) {
    Game.defineTexture("sign_" + name, 20, 18, { metres: [0.62, 0.56], fit: true }, function (w, h) {
      const grain = noise(w, h, 5, 8);
      return function (x, y) {
        if (x === 0 || y === 0 || x === w - 1 || y === h - 1) return ["soot", 0.4];
        const c = (TRADES[name][y - 2] || "")[x - 2];
        if (c === "#") return ["soot", 0.3];
        if (c === "o") return ["pale", 0.75 + (grain(x, y) - 0.5) * 0.3];
        return ["wood", 0.5 + (grain(x, y) - 0.5) * 0.5];
      };
    });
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
