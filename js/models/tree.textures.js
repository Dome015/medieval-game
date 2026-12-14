// Textures for the tree model(s). Loaded before tree.js.
(function () {
  "use strict";

  Game.defineTexture("bark", 32, function (ctx, s) {
      fill(ctx, s, "#54432f");
      for (let i = 0; i < 26; i++) {
        ctx.fillStyle = Game.pick(["#42331f", "#665239", "#372b1a"]);
        ctx.fillRect(Math.floor(Game.rng() * s), 0, 2, s);
      }
      speckle(ctx, s, ["#5d6b4a"], 30, 1, 3); // moss
    });

  Game.defineTexture("leaves", 64, function (ctx, s) {
      fill(ctx, s, "#aebba2");
      speckle(ctx, s, ["#8fa382", "#c3ceb4", "#7c9070", "#d8dec9"], 620, 2, 5);
      speckle(ctx, s, ["#5f7355", "#e4e8d2"], 220, 1, 3);
    });
})();
