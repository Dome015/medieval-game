// ------------------------------------------------------------------
// The pack opened up (I), and the wheel of quick access round the
// crosshair (mouse wheel). The rules are in js/inventory.js.
//
// Both are painted pixel by pixel, like the game's textures and out of
// the same colours: a chest lid of old oak, black with handling, split
// and stained, held together by pegs; the slots are cut into it. Wood
// and nothing else. One of its pixels is about one of the game's.
// ------------------------------------------------------------------
(function () {
  "use strict";

  const inv = function () { return Game.inventory; };
  const BONE = "#b8ae97", DIM = "#7d7462", WORN = "#8b7d62";

  // ---- Where things are, in its own pixels ------------------------
  const W = 288, H = 184, PITCH = 31, SLOT = 28, LEFT = 21, PAD = 2; // PAD: from a slot's edge to its picture
  const PACK_Y = 37, HANDS_Y = 142;
  const CLOSE = { x: W - 40, y: 11, w: 18, h: 17 };
  const places = []; // slot number -> [x, y]
  for (let i = 0; i < 24; i++) places.push([LEFT + (i % 8) * PITCH, PACK_Y + Math.floor(i / 8) * PITCH]);
  for (let i = 0; i < 5; i++) places.push([LEFT + (i + 3) * PITCH, HANDS_Y]); // the right hand, on the right
  places.push([LEFT, HANDS_Y]); // and the left

  // ---- Painting the wood ------------------------------------------
  // Boards of uneven width, each a tone of its own, with grain along it,
  // splits running in from the ends, dirt gathered in the corners and
  // the edges worn; pegged at the ends and at the corners of the frame.
  function paintPanel() {
    return Game.paint("inventory", W, H, { dither: 0.45 }, function () {
      const noise = Game.paint.noise, grain = noise(W, H, 6, 105), fine = noise(W, H, 40, 105), patch = noise(W, H, 6, 5), grit = noise(W, H, 72, 52), stain = noise(W, H, 4, 3);
      const boards = [0, 32, 66, 98, 132, H];
      const tone = boards.map(function () { return Game.rand(-0.09, 0.07); });
      const joint = [0, 0, 171, 88, 0, 0];
      // Splits: thin dark lines wandering along the grain.
      const split = {};
      for (let i = 0; i < 16; i++) {
        const left = Game.rng() < 0.5, long = Game.rand(14, 60);
        let y = Game.rand(9, H - 10);
        for (let k = 0; k < long; k++) {
          const x = left ? 7 + k : W - 8 - k;
          if (Game.rng() < 0.16) y += Game.pick([-1, 1]);
          split[Math.round(y) * W + x] = k / long;
        }
      }
      // Knife cuts and scrapes across it.
      const scrape = [];
      for (let i = 0; i < 12; i++) scrape.push([Game.rand(10, W - 40), Game.rand(10, H - 10), Game.rand(6, 26), Game.rand(-0.5, 0.5)]);
      const bite = noise(W, H, 40, 30); // where the edge has splintered away
      return function (x, y) {
        const edge = Math.min(x, y, W - 1 - x, H - 1 - y);
        const cx = Math.min(x, W - 1 - x), cy = Math.min(y, H - 1 - y), near = Math.min(cx, cy), far = Math.max(cx, cy);
        if (cx + cy < 3) return null;
        if (edge === 0) return bite(x, y) > 0.72 ? null : ["beam", 0.26 + (grit(x, y) - 0.5) * 0.3];
        // How dark with dirt: the corners and edges, and in blotches.
        const dirt = Math.max(0, 1 - near / 26) * 0.16 + Math.max(0, stain(x, y) - 0.5) * 0.4 + Math.max(0, 0.42 - patch(x, y)) * 0.35;
        if (edge < 8) { // the frame round it
          if (edge === 7) return ["beam", 0.1];
          if (edge === 1 && bite(x, y) > 0.66) return ["beam", 0.2];
          // Mitred corners, a peg through each.
          const px = cx - 4, py = cy - 4;
          if (px * px + py * py < 3) return px * px + py * py < 1.5 ? ["beam", 0.62] : ["soot", 0.1];
          if (cx === cy) return ["soot", 0.1];
          const lit = edge === 1 ? (x === 1 || y === 1 ? 0.2 : -0.2) : edge === 6 ? -0.18 : 0;
          const g = near === cy ? grain(x, y) : grain(y * 1.4, x * 0.7);
          return ["beam", 0.5 + lit + (g - 0.5) * 0.6 + (grit(x, y) - 0.5) * 0.2 - dirt];
        }
        let i = 0;
        while (y >= boards[i + 1]) i++;
        const into = y - boards[i], under = boards[i + 1] - 1 - y;
        if (under === 0 || x === joint[i]) return ["soot", 0.05];
        const s = split[y * W + x];
        if (s !== undefined) return ["soot", 0.1 + s * 0.5];
        const nx = [14, W - 15, joint[i] - 5, joint[i] + 5].find(function (n) { return n > 9 && Math.abs(x - n) < 2; }), ny = into - Math.floor((boards[i + 1] - boards[i]) / 2);
        if (nx !== undefined && ny > -2 && ny < 2) return x === nx && ny === 0 ? ["beam", 0.55] : ["soot", 0.12]; // a peg
        let v = 0.52 + tone[i] + (grain(x + i * 57, y) - 0.5) * 0.72 + (fine(x, y) - 0.5) * 0.3 + (grit(x, y) - 0.5) * 0.12 - dirt;
        if (into === 0) v += 0.12;
        if (under === 1) v -= 0.14;
        for (const c of scrape) if (x > c[0] && x < c[0] + c[2] && Math.round(c[1] + (x - c[0]) * c[3]) === y) v += 0.2;
        return ["beam", v];
      };
    });
  }

  // A slot: gouged out of the board, black at the bottom, a worn lower
  // lip. For the hands, with a raised rim round it.
  function paintSlot(name, bound, w, h) {
    return Game.paint("slot:" + name, w || SLOT, h || SLOT, { dither: 0.45 }, function (w, h) {
      const wall = Math.floor(Math.min(w, h) / 6), n = Game.paint.noise(w, h, 5, 12), rough = Game.paint.noise(w, h, 13, 13);
      return function (x, y) {
        const edge = Math.min(x, y, w - 1 - x, h - 1 - y), low = y === h - 1 || x === w - 1;
        if (edge === 0) {
          if (bound) return ["beam", (low ? 0.55 : 0.85) + (rough(x, y) - 0.5) * 0.5];
          return ["beam", (low ? 0.62 : 0.2) + (rough(x, y) - 0.5) * 0.5];
        }
        // Shaded from the top left, as something sunk in would be: no
        // line, the wood only goes darker.
        const deep = Math.min(1, Math.min(x, y) / wall);
        return ["beam", 0.02 + deep * 0.13 + (n(x, y) - 0.5) * 0.12];
      };
    });
  }

  // The right hand, its back to you as when you hold it up; the left is
  // it mirrored.
  const HAND = [
    ".......##......",
    "....##.##.##...",
    "....##.##.##...",
    "....##.##.##.##",
    "....##.##.##.##",
    "....##.##.##.##",
    "....##.##.##.##",
    "##..##.##.##.##",
    "##..###########",
    "###.###########",
    ".##############",
    ".##############",
    "..#############",
    "...###########.",
    "....#########..",
    ".....#######...",
    ".....#######...",
  ];
  // Rubbed into the wood, so quiet: a shade or two paler than it.
  function paintHand(left) {
    return Game.paint("hand", HAND[0].length, HAND.length, { dither: 0.45 }, function (w, h) {
      const n = Game.paint.noise(w, h, 6, 6);
      return function (x, y) { return HAND[y][left ? w - 1 - x : x] === "#" ? ["beam", 0.62 + (n(x, y) - 0.5) * 0.35] : null; };
    });
  }

  let art = null;
  function paints() {
    return art || (art = { panel: paintPanel(), slot: paintSlot("pack"), bound: paintSlot("hand", true), close: paintSlot("close", true, CLOSE.w, CLOSE.h), wheels: [],
      right: paintHand(false), left: paintHand(true) });
  }

  function drawStack(ctx, stack, x, y) {
    ctx.drawImage(Game.itemIcon(stack.item), x, y);
    if (stack.count > 1) {
      const text = String(stack.count);
      Game.drawPixelText(ctx, text, x + 25 - Game.pixelWidth(text), y + 17, "#dcd3bd");
    }
  }
  function frame(ctx, x, y, w, h, color) {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, 1); ctx.fillRect(x, y + h - 1, w, 1);
    ctx.fillRect(x, y, 1, h); ctx.fillRect(x + w - 1, y, 1, h);
  }

  // ---- The open pack ----------------------------------------------
  let open = false, canvas = null, ctx = null, scale = 1;
  let px = 0, py = 0;            // where the panel's corner is
  let mouse = { x: -99, y: -99 }, pressed = null;
  let refused = { slot: -1, until: 0, why: "" };

  function size() {
    const dpr = window.devicePixelRatio || 1, w = Math.round(window.innerWidth * dpr), h = Math.round(window.innerHeight * dpr);
    // As large as leaves some of the world round it, in whole pixels.
    scale = Math.max(1, Math.floor(Math.min(w * 0.95 / W, h * 0.8 / H)));
    canvas.width = Math.ceil(w / scale);
    canvas.height = Math.ceil(h / scale);
    canvas.style.width = canvas.width * scale / dpr + "px";
    canvas.style.height = canvas.height * scale / dpr + "px";
    px = Math.floor((canvas.width - W) / 2);
    py = Math.floor((canvas.height - H) / 2);
  }
  function point(e) {
    const k = (window.devicePixelRatio || 1) / scale;
    mouse = { x: Math.floor(e.clientX * k), y: Math.floor(e.clientY * k) };
  }
  // A slot's number, "close", or null for outside any slot.
  function under() {
    const x = mouse.x - px, y = mouse.y - py;
    if (x >= CLOSE.x && x < CLOSE.x + CLOSE.w && y >= CLOSE.y && y < CLOSE.y + CLOSE.h) return "close";
    for (let i = 0; i < places.length; i++) {
      if (x >= places[i][0] && x < places[i][0] + PITCH && y >= places[i][1] && y < places[i][1] + PITCH) return i;
    }
    return null;
  }

  function draw() {
    const a = paints(), I = inv(), hover = under();
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = "rgba(8,7,7,0.55)";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.save();
    ctx.translate(px, py);
    ctx.fillStyle = "rgba(11,10,10,0.5)"; // its shadow
    ctx.fillRect(4, 5, W, H);
    ctx.drawImage(a.panel, 0, 0);
    Game.drawPixelText(ctx, "Inventory", LEFT, 16, BONE);
    ctx.drawImage(a.close, CLOSE.x, CLOSE.y);
    ctx.fillStyle = hover === "close" ? BONE : DIM;
    for (let i = 0; i < 8; i++) {
      ctx.fillRect(CLOSE.x + 5 + i, CLOSE.y + 5 + i, 1, 1);
      ctx.fillRect(CLOSE.x + 12 - i, CLOSE.y + 5 + i, 1, 1);
    }
    places.forEach(function (p, i) {
      ctx.drawImage(i < I.PACK ? a.slot : a.bound, p[0], p[1]);
      if (i === hover) { ctx.fillStyle = "rgba(184,174,151,0.1)"; ctx.fillRect(p[0] + 1, p[1] + 1, SLOT - 2, SLOT - 2); }
      if (i === refused.slot && performance.now() < refused.until) { ctx.fillStyle = "rgba(95,28,16,0.5)"; ctx.fillRect(p[0] + 1, p[1] + 1, SLOT - 2, SLOT - 2); }
      if (i >= I.PACK && !I.slots[i]) { // empty: which hand it is for
        const hand = i === I.LEFT ? a.left : a.right;
        ctx.drawImage(hand, p[0] + Math.round((SLOT - hand.width) / 2), p[1] + Math.round((SLOT - hand.height) / 2));
      }
      if (I.slots[i]) drawStack(ctx, I.slots[i], p[0] + PAD, p[1] + PAD);
      if (i === I.PACK + I.selected) frame(ctx, p[0] - 1, p[1] - 1, SLOT + 2, SLOT + 2, WORN);
    });
    ctx.restore();
    if (I.carried) drawStack(ctx, I.carried, mouse.x - 12, mouse.y - 12);
    const s = typeof hover === "number" && I.slots[hover];
    if (hover === refused.slot && performance.now() < refused.until) tip([refused.why]);
    else if (s && !I.carried) tip([Game.items[s.item].label, Game.items[s.item].note], Game.debug.shown ? internals(s, hover) : []);
  }
  // In debug mode (js/debug.js): how the item is defined, and where it
  // is. Groups of [name, value], a table each.
  function internals(stack, slot) {
    const I = inv(), def = Game.items[stack.item], w = def.weapon, l = def.light;
    const groups = [[
      ["ID", stack.item],
      ["Slot", slot + (slot < I.PACK ? ", pack" : slot < I.LEFT ? ", quick " + (slot - I.PACK + 1) : ", left hand")],
      ["Stack", stack.count + " / " + I.limit(stack.item)],
      ["Carried", String(I.count(stack.item))],
    ], [
      ["Hand", !def.build ? "none" : def.primary ? "right only" : "either"],
    ]];
    if (def.build) groups[1].push(["Idle", def.putAway ? "put away, " + Game.CONFIG.putAwayAfter + " s" : "stays out"]);
    if (w) groups.push([["Reach", w.reach + " m"], ["Hits at", w.hit + " s"], ["Swing", def.swing + ", " + Game.held.swingTime(stack.item) + " s"], ["Pitch", "\u00d7" + w.sound]]);
    if (l) groups.push([["Light", l.radius + " m"], ["Strength", String(l.strength)]]);
    return groups;
  }
  // A few words next to the pointer: the first line is a name, the
  // others about it, and `groups` (as from internals()) under them, each
  // below a thin line, their values in one column. On the pointer's
  // other side where the window ends.
  const LINE = 11, RULE = 7, EDGE = 7; // a line of text, the space a thin line takes, the margin
  function tip(lines, groups) {
    lines = lines.filter(Boolean);
    groups = groups || [];
    const rows = [].concat.apply([], groups), width = Game.pixelWidth, most = function (list) { return Math.max.apply(null, [0].concat(list)); };
    const column = most(rows.map(function (r) { return width(r[0]); })) + 10;
    const css = (window.devicePixelRatio || 1) / scale, off = inv().carried ? 15 : Math.ceil(14 * css); // clear of the arrow
    const w = Math.max(most(lines.map(width)), rows.length ? column + most(rows.map(function (r) { return width(r[1]); })) : 0) + EDGE * 2 - 1;
    const h = (lines.length + rows.length) * LINE + groups.length * RULE + EDGE * 2 - 3;
    let x = mouse.x + off, y = mouse.y + Math.ceil(4 * css);
    if (x + w > canvas.width - 2) x = Math.max(2, mouse.x - w - Math.ceil(4 * css));
    if (y + h > canvas.height - 2) y = Math.max(2, canvas.height - 2 - h);
    ctx.fillStyle = groups.length ? "rgba(8,7,7,0.9)" : "rgba(8,7,7,0.82)"; // (more to read: less showing through)
    ctx.fillRect(x, y, w, h);
    x += EDGE; y += EDGE - 1;
    lines.forEach(function (line, i) { Game.drawPixelText(ctx, line, x, y, i ? "#978d78" : "#cfc5ad"); y += LINE; });
    groups.forEach(function (rows) {
      ctx.fillStyle = "rgba(184,174,151,0.22)";
      ctx.fillRect(x, y + 1, w - EDGE * 2, 1);
      y += RULE;
      rows.forEach(function (r) {
        Game.drawPixelText(ctx, r[0], x, y, DIM);
        Game.drawPixelText(ctx, r[1], x + column, y, BONE);
        y += LINE;
      });
    });
  }

  function refuse(slot, quickly) {
    const I = inv(), stack = quickly && !I.carried ? I.slots[slot] : I.carried, to = stack === I.carried ? slot : I.PACK;
    const why = !Game.items[stack.item].build ? "Only things to hold go there" : !I.fits(stack.item, to) ? "Only for the right hand" : "No room for it there";
    refused = { slot: slot, until: performance.now() + 900, why: why };
    setTimeout(function () { if (open) draw(); }, 920);
  }
  function drop(n) {
    const stack = inv().letGo(n);
    if (stack) Game.drops.drop(stack);
  }
  // Shift: straight across to the other part.
  function act(where, split, quickly) {
    if (where === "close") { if (!split) hide(); return null; }
    if (where === null) { drop(split ? 1 : 0); return "dropped"; }
    const did = inv().click(where, split, quickly);
    if (did === "refused") refuse(where, quickly);
    else if (did) Game.sound.play("tock", did === "picked" ? 0.22 : 0.32);
    return did;
  }

  function show() {
    if (open || !Game.player.started || Game.player.paused || Game.palette.open) return;
    open = true;
    Game.player.suppressPause = true; // the world goes on
    Game.player.clearKeys();
    wheelUntil = 0; drawWheel();
    document.body.classList.add("in-pack");
    canvas.classList.remove("hidden");
    size();
    mouse = { x: -99, y: -99 };
    pressed = null;
    refused.until = 0;
    Game.sound.play("rustle", 0.3);
    if (document.pointerLockElement) document.exitPointerLock();
    draw();
  }
  function hide() {
    if (!open) return;
    open = false;
    // What was on the pointer goes back, or down if there is no room.
    const held = inv().letGo();
    if (held) {
      held.count = inv().add(held.item, held.count);
      if (held.count) Game.drops.drop(held);
    }
    document.body.classList.remove("in-pack");
    canvas.classList.add("hidden");
    Game.sound.play("rustle", 0.22);
    Game.player.grabMouse(true);
    // (letting go of the mouse, above, may only be reported now)
    setTimeout(function () { if (!open && !Game.palette.open) Game.player.suppressPause = false; }, 400);
  }

  // ---- The wheel --------------------------------------------------
  // A cart wheel round the crosshair, a slot at the end of each spoke.
  const WHEEL = 132, RIM = 47, WHEEL_SHOWN = 1300; // ms
  let wheel = null, wheelCtx = null, wheelUntil = 0, wheelTimer = 0;
  const spots = [0, 1, 2, 3, 4].map(function (i) {
    const a = i / 5 * Math.PI * 2;
    return [Math.round(WHEEL / 2 + Math.sin(a) * RIM), Math.round(WHEEL / 2 - Math.cos(a) * RIM)];
  });

  function paintWheel(chosen) {
    return Game.paint("wheel", WHEEL, WHEEL, { dither: 0.5 }, function (w, h) {
      const grain = Game.paint.noise(w, h, 44, 8), n = Game.paint.noise(w, h, 40, 40), patch = Game.paint.noise(w, h, 9, 9);
      return function (x, y) {
        for (let i = 0; i < 5; i++) {
          const dx = x - spots[i][0] + 0.5, dy = y - spots[i][1] + 0.5, d = Math.hypot(dx, dy), on = i === chosen, r = 17.5;
          if (d > r) continue;
          const light = -(dx + dy) / r * 0.2, worn = (n(x, y) - 0.5) * 0.45;
          if (d > r - 3.6) return ["beam", (on ? 1.05 : 0.7) + light * 0.9 + worn * 0.7 - (on ? 0 : Math.max(0, patch(x, y) - 0.5) * 0.6)]; // the rim of a bowl, the chosen one rubbed pale
          return ["beam", (on ? 0.16 : 0.06) - light * 0.2 + worn * 0.2];
        }
        const dx = x - w / 2 + 0.5, dy = y - h / 2 + 0.5, d = Math.hypot(dx, dy), off = Math.abs(d - RIM);
        if (off > 3) return null;
        return ["beam", 0.5 - (d - RIM) * 0.07 - (dx + dy) / RIM * 0.1 + (grain(Math.atan2(dy, dx) / Math.PI / 2 * w + w, d * 5) - 0.5) * 0.7 - Math.max(0, patch(x, y) - 0.55)];
      };
    });
  }
  function drawWheel() {
    const shown = performance.now() < wheelUntil && !open;
    wheel.classList.toggle("hidden", !shown);
    if (!shown) return;
    const I = inv(), a = paints(), k = I.selected;
    wheelCtx.clearRect(0, 0, wheel.width, wheel.height);
    wheelCtx.save();
    wheelCtx.translate((wheel.width - WHEEL) / 2, 0);
    wheelCtx.drawImage(a.wheels[k] || (a.wheels[k] = paintWheel(k)), 0, 0);
    spots.forEach(function (p, i) {
      const s = I.slots[I.PACK + i];
      if (s) drawStack(wheelCtx, s, p[0] - 12, p[1] - 12);
    });
    wheelCtx.restore();
    const s = I.slots[I.PACK + k], text = s ? Game.items[s.item].label : "Empty hand";
    Game.drawPixelText(wheelCtx, text, Math.round((wheel.width - Game.pixelWidth(text)) / 2), WHEEL + 3, BONE);
  }
  function turn(by) {
    inv().turn(by);
    Game.sound.play("tock", 0.2);
    wheelUntil = performance.now() + WHEEL_SHOWN;
    clearTimeout(wheelTimer);
    wheelTimer = setTimeout(drawWheel, WHEEL_SHOWN + 20);
    drawWheel();
  }

  // One slot for each notch of a mouse wheel. A touchpad sends a stream
  // of small moves instead: one slot for the first of them, and for
  // every so much further.
  let lastMove = 0, gathered = 0;
  function onWheel(e) {
    if (open || !Game.player.started || Game.player.paused || Game.palette.open || Game.player.riding || e.ctrlKey) return;
    const y = (e.deltaY || e.deltaX) * (e.deltaMode ? 40 : 1), now = performance.now();
    if (!y) return;
    const fresh = now - lastMove > 60 || Math.sign(y) !== Math.sign(gathered || y);
    lastMove = now;
    gathered = fresh ? 0 : gathered + y;
    if (!fresh && Math.abs(gathered) < 110) return;
    gathered = Math.sign(y) * 0.001;
    turn(Math.sign(y));
  }

  Game.pack = {
    get open() { return open; },
    show: show, hide: hide,
    init: function () {
      canvas = document.getElementById("inventory");
      ctx = canvas.getContext("2d");
      wheel = document.getElementById("quick-wheel");
      wheel.width = 160; wheel.height = WHEEL + 14;
      wheel.style.marginLeft = "calc(var(--ui) * " + -wheel.width / 2 + ")";
      wheel.style.marginTop = "calc(var(--ui) * " + -WHEEL / 2 + ")";
      wheel.style.width = "calc(var(--ui) * " + wheel.width + ")";
      wheel.style.height = "calc(var(--ui) * " + wheel.height + ")";
      wheelCtx = wheel.getContext("2d");
      paints();
      window.addEventListener("wheel", onWheel, { passive: true });
      window.addEventListener("resize", function () { if (open) { size(); draw(); } });

      canvas.addEventListener("contextmenu", function (e) { e.preventDefault(); });
      canvas.addEventListener("mousedown", function (e) {
        e.preventDefault();
        if (e.button !== 0 && e.button !== 2) return;
        point(e);
        const where = under(), did = act(where, e.button === 2, e.shiftKey);
        pressed = did === "picked" && e.button === 0 ? where : null;
        if (open) draw();
      });
      canvas.addEventListener("mousemove", function (e) { point(e); draw(); });
      canvas.addEventListener("mouseleave", function () { if (open && !inv().carried) { mouse = { x: -99, y: -99 }; draw(); } });
      // Dragged with the button down: put down where it is let go.
      canvas.addEventListener("mouseup", function (e) {
        if (e.button !== 0 || pressed === null) return;
        point(e);
        const where = under();
        if (where !== pressed && where !== "close") act(where, false);
        pressed = null;
        draw();
      });

      // Before anything else hears of the keys (the palette, pause).
      window.addEventListener("keydown", function (e) {
        if (e.ctrlKey || e.metaKey || e.altKey || /INPUT|TEXTAREA/.test(e.target.tagName)) return;
        if (!open) {
          if (e.code === "KeyI" && !e.repeat) show();
          return;
        }
        if (/^(F\d+|KeyO)$/.test(e.code)) { setTimeout(function () { if (open) draw(); }, 0); return; } // debug mode changes what is told
        e.stopPropagation();
        e.preventDefault();
        if (!e.repeat && /^(KeyI|Escape|KeyE)$/.test(e.code)) hide();
      }, true);
    },
  };
})();
