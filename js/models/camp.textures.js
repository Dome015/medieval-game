// Textures for the camp model(s). Loaded before camp.js.
(function () {
  "use strict";

  Game.defineTexture("canvas", 64, function (ctx, s) {
      fill(ctx, s, "#b3a888");
      for (let i = 0; i < s; i += 3) {
        ctx.fillStyle = i % 6 ? "rgba(120, 106, 78, 0.35)" : "rgba(205, 195, 165, 0.4)";
        ctx.fillRect(0, i, s, 1);
        ctx.fillRect(i, 0, 1, s);
      }
      speckle(ctx, s, ["#9a8c6c", "#c4b896"], 160, 1, 4); // stains
      ctx.fillStyle = "rgba(96, 84, 60, 0.8)";
      ctx.fillRect(0, 31, s, 2); // seam
    });
})();
