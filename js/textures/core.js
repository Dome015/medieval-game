// ------------------------------------------------------------------
// Procedural low-resolution textures, drawn on small canvases
// (32-128px) and sampled with nearest-neighbour filtering so the
// pixels stay hard-edged. No image files needed.
//
// Each model file defines its own textures with Game.defineTexture
// next to the model that uses them; textures shared by many models
// live in js/textures/shared.js. Drawing uses a private seeded RNG
// (from the texture name) so textures never disturb world placement.
// ------------------------------------------------------------------
(function () {
  "use strict";

  Game.textures = {};

  function makeTexture(size, draw, repeat, height) {
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = height || size;
    const ctx = canvas.getContext("2d");
    draw(ctx, size, canvas.height);
    const texture = new THREE.CanvasTexture(canvas);
    texture.magFilter = THREE.NearestFilter;
    texture.minFilter = THREE.NearestFilter;
    texture.generateMipmaps = false;
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.RepeatWrapping;
    texture.colorSpace = THREE.SRGBColorSpace;
    if (repeat) texture.repeat.set(repeat[0], repeat[1]);
    return texture;
  }

  Game.defineTexture = function (name, size, draw, repeat, height) {
    Game.textures[name] = Game.withSeed(Game.hashSeed("tex:" + name), function () {
      return makeTexture(size, draw, repeat, height);
    });
  };

  // Helpers available to texture draw functions in every file.
  Game.texFill = function (ctx, size, color) {
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, size, size);
  };
  Game.texSpeckle = function (ctx, size, colors, count, minPx, maxPx) {
    for (let i = 0; i < count; i++) {
      ctx.fillStyle = Game.pick(colors);
      const w = Math.round(Game.rand(minPx, maxPx));
      const h = Math.round(Game.rand(minPx, maxPx));
      ctx.fillRect(
        Math.floor(Game.rng() * size),
        Math.floor(Game.rng() * size),
        w, h
      );
    }
  };
})();

// Short aliases used inside texture draw functions.
const fill = Game.texFill;
const speckle = Game.texSpeckle;
