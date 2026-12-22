// ------------------------------------------------------------------
// Interface text in a 5x7 bitmap font, drawn at the size of the
// game's own pixels so it belongs to the same picture.
//
//   Game.pixelText(element, "text")   (re)draw an element's text
//   <p data-px="2">...</p>            drawn at load, twice as large
//   Game.drawPixelText(ctx, "text", x, y, color)   on a canvas
// ------------------------------------------------------------------
(function () {
  "use strict";

  // Five columns per character, top bit lowest, from "!" to "z".
  const FONT = ("00005F0000,0007000700,147F147F14,242A7F2A12,2313086462,3649562050,0008070300,001C224100," +
    "0041221C00,2A1C7F1C2A,08083E0808,0080703000,0808080808,0000606000,2010080402,3E5149453E,00427F4000," +
    "7249494946,2141494D33,1814127F10,2745454539,3C4A494931,4121110907,3649494936,464949291E,0000140000," +
    "0040340000,0008142241,1414141414,0041221408,0201590906,3E415D594E,7C1211127C,7F49494936,3E41414122," +
    "7F4141413E,7F49494941,7F09090901,3E41415173,7F0808087F,00417F4100,2040413F01,7F08142241,7F40404040," +
    "7F021C027F,7F0408107F,3E4141413E,7F09090906,3E4151215E,7F09192946,2649494932,03017F0103,3F4040403F," +
    "1F2040201F,3F4038403F,6314081463,0304780403,6159494D43,007F414141,0204081020,004141417F,0402010204," +
    "4040404040,0003070800,2054547840,7F28444438,3844444428,384444287F,3854545418,00087E0902,18A4A49C78," +
    "7F08040478,00447D4000,2040403D00,7F10284400,00417F4000,7C04780478,7C08040478,3844444438,FC18242418," +
    "18242418FC,7C08040408,4854545424,04043F4424,3C4040207C,1C2040201C,3C4030403C,4428102844,4C9090907C," +
    "4464544C44").split(",");
  const EXTRA = { "·": "0000080000", "−": "0808080808", "×": "0014081400" };

  const glyphs = {};
  function glyph(ch) {
    if (glyphs[ch]) return glyphs[ch];
    const code = FONT[ch.charCodeAt(0) - 33] || EXTRA[ch];
    let columns = code ? code.match(/../g).map(function (h) { return parseInt(h, 16); }) : [0, 0, 0];
    if (code) { // proportional: trim the empty sides
      while (columns.length > 1 && !columns[0]) columns = columns.slice(1);
      while (columns.length > 1 && !columns[columns.length - 1]) columns.pop();
    }
    return (glyphs[ch] = columns);
  }

  // The same letters on a canvas, x, y the top left of the first, with a
  // dark shadow for reading on anything. Returns the width.
  Game.pixelWidth = function (text) {
    return Array.from(text).reduce(function (sum, ch) { return sum + glyph(ch).length + 1; }, 0);
  };
  Game.drawPixelText = function (ctx, text, x, y, color) {
    [["#0b0a0a", 1], [color, 0]].forEach(function (pass) {
      ctx.fillStyle = pass[0];
      let at = x + pass[1];
      Array.from(text).forEach(function (ch) {
        const g = glyph(ch);
        g.forEach(function (bits, i) {
          for (let k = 0; k < 8; k++) if (bits & (1 << k)) ctx.fillRect(at + i, y + k + pass[1], 1, 1);
        });
        at += g.length + 1;
      });
    });
    return Game.pixelWidth(text);
  };

  Game.pixelText = function (el, text) {
    if (el.getAttribute("aria-label") === text) return;
    el.setAttribute("aria-label", text);
    el.setAttribute("role", el.tagName === "BUTTON" ? "button" : "img");
    const letters = Array.from(text).map(glyph);
    const width = letters.reduce(function (sum, g) { return sum + g.length + 1; }, 1);
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = 10;
    const ctx = canvas.getContext("2d");
    function draw(dx, dy) {
      let x = dx;
      letters.forEach(function (g) {
        g.forEach(function (bits, i) {
          for (let y = 0; y < 8; y++) if (bits & (1 << y)) ctx.fillRect(x + i, y + dy, 1, 1);
        });
        x += g.length + 1;
      });
    }
    ctx.fillStyle = "#0b0a0a";
    draw(1, 1);
    ctx.fillStyle = getComputedStyle(el).color;
    draw(0, 0);
    const k = Number(el.dataset.px || 1);
    canvas.style.width = "calc(var(--ui) * " + width * k + ")";
    canvas.style.height = "calc(var(--ui) * " + 10 * k + ")";
    el.replaceChildren(canvas);
  };

  // Small transient message at the bottom of the screen.
  let toastTimer = null;
  Game.toast = function (text) {
    const el = document.getElementById("toast");
    if (!el) return;
    el.classList.remove("hidden");
    Game.pixelText(el, text);
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.add("hidden"); }, 1600);
  };

  document.querySelectorAll("[data-px]").forEach(function (el) {
    Game.pixelText(el, el.textContent.trim().replace(/\s+/g, " "));
  });
})();
