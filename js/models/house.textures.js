// Textures for the house model(s). Loaded before house.js.
(function () {
  "use strict";

  Game.defineTexture("thatch", 64, function (ctx, s) {
      fill(ctx, s, "#8a764f");
      for (let i = 0; i < 340; i++) {
        ctx.fillStyle = Game.pick(["#77643f", "#9c8659", "#6b5836", "#ab9668"]);
        const x = Math.floor(Game.rng() * s);
        const y = Math.floor(Game.rng() * s);
        ctx.fillRect(x, y, 1, Math.round(Game.rand(5, 13)));
      }
      // horizontal binding rows
      ctx.fillStyle = "rgba(84, 68, 40, 0.65)";
      ctx.fillRect(0, 15, s, 2);
      ctx.fillRect(0, 31, s, 2);
      ctx.fillRect(0, 47, s, 2);
    });

  Game.defineTexture("shingles", 64, function (ctx, s) {
      fill(ctx, s, "#5e4a3a");
      const rows = 6;
      const rowH = s / rows;
      for (let r = 0; r < rows; r++) {
        const offset = r % 2 ? -8 : 0;
        for (let x = offset; x < s; x += 16) {
          ctx.fillStyle = Game.pick(["#71563f", "#664c36", "#7d6046", "#5d4633"]);
          ctx.fillRect(x + 1, r * rowH + 1, 14, rowH - 1);
        }
      }
      speckle(ctx, s, ["#4e3b2c", "#87704f"], 120, 1, 2);
    });

  Game.defineTexture("windowLit", 32, function (ctx, s) {
      fill(ctx, s, "#3a2c1c");
      ctx.fillStyle = "#f2a94e";
      ctx.fillRect(3, 3, s - 6, s - 6);
      speckle(ctx, s, ["#ffc46b", "#e08f36"], 60, 1, 3);
      ctx.fillStyle = "#3a2c1c";
      ctx.fillRect(s / 2 - 1, 0, 3, s);
      ctx.fillRect(0, s / 2 - 1, s, 3);
    });

  Game.defineTexture("windowDark", 32, function (ctx, s) {
      fill(ctx, s, "#2c2419");
      ctx.fillStyle = "#33414a";
      ctx.fillRect(3, 3, s - 6, s - 6);
      ctx.fillStyle = "rgba(190, 205, 205, 0.35)";
      ctx.fillRect(5, 5, 8, 5); // sky reflection
      ctx.fillStyle = "#2c2419";
      ctx.fillRect(s / 2 - 1, 0, 3, s);
      ctx.fillRect(0, s / 2 - 1, s, 3);
    });
})();
