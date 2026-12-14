// Textures for the rocks model(s). Loaded before rocks.js.
(function () {
  "use strict";

  Game.defineTexture("rockFace", 64, function (ctx, s) {
      fill(ctx, s, "#7b766d");
      speckle(ctx, s, ["#6b665e", "#8a8478", "#5f5a52", "#948d7e"], 460, 2, 6);
      // cracks
      ctx.strokeStyle = "rgba(52, 48, 42, 0.7)";
      ctx.lineWidth = 1;
      for (let i = 0; i < 9; i++) {
        let x = Game.rng() * s, y = Game.rng() * s;
        ctx.beginPath();
        ctx.moveTo(x, y);
        for (let j = 0; j < 4; j++) {
          x += Game.rand(-7, 7); y += Game.rand(3, 10);
          ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
      speckle(ctx, s, ["#5d6b4a", "#6b7a52"], 70, 1, 3); // moss
    });
})();
