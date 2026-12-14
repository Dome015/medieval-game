// Textures for the stall model(s). Loaded before stall.js.
(function () {
  "use strict";

  Game.defineTexture("canopy", 64, function (ctx, s) {
      for (let x = 0; x < s; x += 16) {
        ctx.fillStyle = "#c0b9a5";
        ctx.fillRect(x, 0, 8, s);
        ctx.fillStyle = "#8a5a4a";
        ctx.fillRect(x + 8, 0, 8, s);
      }
      speckle(ctx, s, ["rgba(90,70,50,0.35)"], 140, 1, 3);
    });
})();
