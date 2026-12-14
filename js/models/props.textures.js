// Textures for the props model(s). Loaded before props.js.
(function () {
  "use strict";

  Game.defineTexture("signpost", 128, function (ctx, w, h) {
      ctx.fillStyle = "#7d6547";
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 160; i++) {
        ctx.fillStyle = Game.pick(["#6f5a40", "#86704f"]);
        ctx.fillRect(Math.floor(Game.rng() * w), Math.floor(Game.rng() * h), 2, 1);
      }
      ctx.fillStyle = "#e8dfc6";
      ctx.font = "bold 19px Georgia, serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("VILLAGE →", w / 2, h / 2 + 1);
    }, null, 32);
})();
