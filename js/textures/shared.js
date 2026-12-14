// Textures shared by many models / the terrain itself.
(function () {
  "use strict";

  Game.defineTexture("grass", 64, function (ctx, s) {
      fill(ctx, s, "#cfd4bd");
      speckle(ctx, s, ["#bcc4a6", "#dde1cb", "#aeb99b", "#c6c9ae"], 420, 1, 3);
      speckle(ctx, s, ["#e6e2c8"], 26, 1, 1); // dry flecks
    });

  Game.defineTexture("dirtRoad", 64, function (ctx, s) {
      fill(ctx, s, "#82745d");
      speckle(ctx, s, ["#75664f", "#8f7f66", "#6b5c46", "#9a8a6e"], 380, 1, 3);
      // Cart-wheel ruts running along the road (v axis).
      ctx.fillStyle = "rgba(84, 70, 52, 0.55)";
      ctx.fillRect(15, 0, 5, s);
      ctx.fillRect(44, 0, 5, s);
      ctx.fillStyle = "rgba(160, 144, 112, 0.5)";
      ctx.fillRect(29, 0, 6, s); // worn centre strip
      speckle(ctx, s, ["#a79b84", "#5d5040"], 90, 1, 2); // stones
    });

  Game.defineTexture("plaster", 64, function (ctx, s) {
      fill(ctx, s, "#c0b9a5");
      speckle(ctx, s, ["#b3ab95", "#cdc5b0", "#a89f88"], 300, 1, 4);
      speckle(ctx, s, ["#978c72"], 40, 2, 6); // weather stains
    });

  Game.defineTexture("stone", 64, function (ctx, s) {
      fill(ctx, s, "#5d5952"); // mortar
      const rows = 5;
      const rowH = s / rows;
      for (let r = 0; r < rows; r++) {
        const offset = r % 2 ? -10 : 0;
        for (let x = offset; x < s; x += 21) {
          ctx.fillStyle = Game.pick(["#77716c", "#817b73", "#6e6963", "#7d7668"]);
          ctx.fillRect(x + 1, r * rowH + 1, 19, rowH - 2);
        }
      }
      speckle(ctx, s, ["#8a8478", "#615c55"], 160, 1, 2);
    });

  Game.defineTexture("woodPlanks", 64, function (ctx, s) {
      fill(ctx, s, "#6f5a40");
      for (let x = 0; x < s; x += 16) {
        ctx.fillStyle = Game.pick(["#7d6547", "#75603f", "#86704f"]);
        ctx.fillRect(x + 1, 0, 14, s);
        // grain
        for (let i = 0; i < 7; i++) {
          ctx.fillStyle = "rgba(70, 54, 36, 0.6)";
          ctx.fillRect(x + 2 + Math.floor(Game.rng() * 11), 0, 1, s);
        }
      }
    });

  Game.defineTexture("water", 64, function (ctx, s) {
      fill(ctx, s, "#5f7683");
      speckle(ctx, s, ["#6d8794", "#546b78", "#7d97a3"], 240, 2, 6);
      speckle(ctx, s, ["#b9c9c6"], 50, 2, 5); // sky glints
    });

  Game.defineTexture("grassBlades", 32, function (ctx, s) {
      ctx.clearRect(0, 0, s, s);
      for (let i = 0; i < 42; i++) {
        const x = 2 + Game.rng() * (s - 4);
        const h = Game.rand(12, 30);
        const lean = Game.rand(-5, 5);
        ctx.strokeStyle = Game.pick(["#5c6e46", "#6b7f50", "#4d5f3c", "#7d8f5a"]);
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(x, s);
        ctx.lineTo(x + lean, s - h);
        ctx.stroke();
      }
      // A few tiny flowers.
      for (let i = 0; i < 5; i++) {
        ctx.fillStyle = Game.pick(["#e8e2cc", "#d9b45c", "#c9c2d9"]);
        ctx.fillRect(Math.floor(Game.rng() * s), Math.floor(Game.rand(2, 12)), 2, 2);
      }
    });

  Game.defineTexture("smoke", 32, function (ctx, s) {
      ctx.clearRect(0, 0, s, s);
      const gradient = ctx.createRadialGradient(s / 2, s / 2, 2, s / 2, s / 2, s / 2);
      gradient.addColorStop(0, "rgba(226, 228, 222, 0.85)");
      gradient.addColorStop(0.6, "rgba(210, 214, 208, 0.45)");
      gradient.addColorStop(1, "rgba(210, 214, 208, 0)");
      ctx.fillStyle = gradient;
      ctx.fillRect(0, 0, s, s);
    });

  Game.defineTexture("cloud", 64, function (ctx, s) {
      fill(ctx, s, "#d4d9d2");
      speckle(ctx, s, ["#c2c9c0", "#e2e6de", "#b2bab0"], 380, 3, 9);
      speckle(ctx, s, ["#9aa59c"], 90, 2, 5);
    });
})();
