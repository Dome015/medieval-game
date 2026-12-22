// ------------------------------------------------------------------
// Command palette (Enter key). Mainly for jumping around the
// daylight cycle while validating the look, plus teleports and the
// other tuning knobs. Type to filter, arrows + Enter or click.
// ------------------------------------------------------------------
(function () {
  "use strict";

  const TELEPORTS = {
    village: { x: 1.5, z: -17, yaw: 0.12 },
    pond: { x: 8.5, z: 10.5, yaw: -0.85 },
    forest: { x: -13, z: 20, yaw: 0.75 },
    chapel: { x: -8.5, z: -34, yaw: 0.75 },
    barn: { x: 9, z: -16.5, yaw: -1.07 },
    camp: { x: -19.5, z: 4.5, yaw: 1.15 },
    tower: { x: -24.5, z: -21, yaw: 0.8 },
    stones: { x: -14.5, z: 24, yaw: 1.5 },
    field: { x: 12.5, z: 15.5, yaw: -2.2 },
  };

  function timeCommand(name, hour, desc) {
    return {
      cmd: "time " + name,
      desc: desc,
      run: function () {
        Game.time.skipTo(hour);
        Game.toast("Time: " + Game.time.label());
      },
    };
  }

  function weatherCommand(name, desc) {
    return {
      cmd: "weather " + name, desc: desc,
      run: function () { Game.weather.set(name); Game.toast("Weather: " + name); },
    };
  }

  const COMMANDS = [
    timeCommand("dawn", 6.6, "grey first light"),
    timeCommand("morning", 9, "pale overcast morning"),
    timeCommand("noon", 13, "brightest it gets"),
    timeCommand("afternoon", 16.5, "dimmer than midday, bleak grey"),
    timeCommand("dusk", 18.8, "grey evening, lanterns coming on"),
    timeCommand("night", 21.5, "moonlight, lit windows"),
    timeCommand("midnight", 0, "deep night, stars out"),
    {
      cmd: "time stop", desc: "hold the clock at this hour",
      run: function () { Game.time.setStopped(true); Game.toast("Clock stopped · " + Game.time.label()); },
    },
    {
      cmd: "time go", desc: "let the clock run again",
      run: function () { Game.time.setStopped(false); Game.toast("Clock running · " + Game.time.label()); },
    },
    {
      cmd: "time fast", desc: "cycle runs 8× faster",
      run: function () { Game.time.setSpeed(8); Game.time.setStopped(false); Game.toast("Time speed ×8"); },
    },
    {
      cmd: "time normal speed", desc: "cycle back to normal speed",
      run: function () { Game.time.setSpeed(1); Game.toast("Time speed ×1"); },
    },
  ];

  function waitCommand(hours) {
    const name = hours + (hours === 1 ? " hour" : " hours");
    return {
      cmd: "wait " + name, desc: "let " + name + " go by",
      run: function () { Game.time.wait(hours); Game.toast(Game.time.label()); },
    };
  }
  COMMANDS.push(waitCommand(1), waitCommand(6));

  // Known spots of the village, or every location of another map.
  function addTeleports() {
    const spots = Game.map.name === "prototype" ? TELEPORTS : {};
    (Game.map.locations || []).forEach(function (place) {
      const to = (place.content || Game.locations[Game.map.name + "/" + place.id] || {}).spawn;
      if (to && !spots[place.id]) {
        spots[place.id] = { x: to.x + (place.x || 0), z: to.z + (place.z || 0), yaw: to.yaw || 0 };
      }
    });
    spots.spawn = Game.land.spawn;
    Object.keys(spots).forEach(function (name) {
      const spot = spots[name];
      COMMANDS.push({
        cmd: "teleport " + name,
        desc: "jump to the " + name,
        run: function () {
          Game.player.setView(spot.x, spot.z, spot.yaw, -0.03);
          Game.toast("Teleported: " + name);
        },
      });
    });
    filtered = COMMANDS.slice();
  }

  COMMANDS.push(
    {
      cmd: "screenshot", desc: "save the picture as a PNG (P)",
      run: function () { Game.takeScreenshot(); },
    },
    {
      cmd: "fullscreen", desc: "fill the whole screen, or go back (F)",
      run: function () { Game.toggleFullscreen(); },
    },
    {
      cmd: "sound", desc: "turn sound on or off (M)",
      run: function () { Game.sound.toggle(); },
    },
    {
      cmd: "voices calabrian", desc: "villagers talk in mock Calabrian",
      run: function () { Game.voice.setCalabrian(true); Game.toast("Voices: Calabrian"); },
    },
    {
      cmd: "voices normal", desc: "villagers talk as they used to",
      run: function () { Game.voice.setCalabrian(false); Game.toast("Voices: normal"); },
    },
    {
      cmd: "resolution 240", desc: "240 lines, the real thing",
      run: function () { Game.setResolution(0); },
    },
    {
      cmd: "resolution 360", desc: "360 lines, a little finer",
      run: function () { Game.setResolution(1); },
    },
    {
      cmd: "resolution 480", desc: "480 lines, finest",
      run: function () { Game.setResolution(2); },
    },
    weatherCommand("sunny", "clear sky, see for miles"),
    weatherCommand("fog", "grey and cloudy, thick fog"),
    weatherCommand("rain", "fog and rain"),
    {
      cmd: "vignette off", desc: "no darkened corners",
      run: function () { Game.screen.material.uniforms.uVignette.value = 0; },
    },
    {
      cmd: "vignette on", desc: "darkened corners (default)",
      run: function () { Game.screen.material.uniforms.uVignette.value = Game.CONFIG.vignette; },
    }
  );

  let open = false;
  let selected = 0;
  let filtered = COMMANDS.slice();
  let input = null;
  let list = null;

  function dynamicCommands(query) {
    const hours = query.match(/^wait\s+(\d{1,2})(\s*h\w*)?$/);
    if (hours && Number(hours[1]) > 0) return [waitCommand(Number(hours[1]))];
    // "time 21:30" / "time 7" style jumps.
    const match = query.match(/^time\s+(\d{1,2})(?::(\d{2}))?$/);
    if (!match) return [];
    const hour = Number(match[1]) + Number(match[2] || 0) / 60;
    if (hour >= 24) return [];
    return [{
      cmd: "time " + match[1].padStart(2, "0") + ":" + (match[2] || "00"),
      desc: "jump to that hour",
      run: function () {
        Game.time.skipTo(hour);
        Game.toast("Time: " + Game.time.label());
      },
    }];
  }

  function render() {
    const query = input.value.trim().toLowerCase();
    filtered = dynamicCommands(query).concat(
      COMMANDS.filter(function (c) {
        return !query || c.cmd.includes(query) || c.desc.toLowerCase().includes(query);
      })
    );
    selected = Game.clamp(selected, 0, Math.max(filtered.length - 1, 0));
    document.getElementById("palette-clock").textContent = Game.time.label();
    list.innerHTML = "";
    if (!filtered.length) {
      const empty = document.createElement("div");
      empty.className = "palette-item";
      empty.innerHTML = '<span class="desc">No matching command</span>';
      list.appendChild(empty);
      return;
    }
    filtered.forEach(function (command, i) {
      const item = document.createElement("div");
      item.className = "palette-item" + (i === selected ? " selected" : "");
      const cmd = document.createElement("span");
      cmd.className = "cmd";
      cmd.textContent = command.cmd;
      const desc = document.createElement("span");
      desc.className = "desc";
      desc.textContent = command.desc;
      item.appendChild(cmd);
      item.appendChild(desc);
      item.addEventListener("click", function () {
        runCommand(command);
      });
      item.addEventListener("mousemove", function () {
        if (selected !== i) {
          selected = i;
          render();
        }
      });
      list.appendChild(item);
    });
    const selectedEl = list.children[selected];
    if (selectedEl) selectedEl.scrollIntoView({ block: "nearest" });
  }

  function runCommand(command) {
    closePalette();
    Game.sound.play("click", 0.35);
    command.run();
  }

  function openPalette() {
    open = true;
    Game.player.suppressPause = true;
    Game.player.clearKeys();
    document.getElementById("palette").classList.remove("hidden");
    input.value = "";
    selected = 0;
    render();
    input.focus();
  }

  function closePalette() {
    if (!open) return;
    open = false;
    Game.player.suppressPause = false;
    document.getElementById("palette").classList.add("hidden");
    input.blur();
  }

  Game.palette = {
    get open() { return open; },
    init: function () {
      addTeleports();
      input = document.getElementById("palette-input");
      list = document.getElementById("palette-list");

      input.addEventListener("input", function () {
        selected = 0;
        render();
      });

      // Capture phase so typing never reaches the movement keys.
      document.addEventListener("keydown", function (e) {
        // Enter opens the palette (backquote still works too).
        // When open, Enter runs the selected command below.
        if (e.code === "Backquote" || (e.code === "Enter" && !open)) {
          if (!open && (!Game.player.started || Game.player.paused)) return;
          e.preventDefault();
          e.stopPropagation();
          if (open) closePalette();
          else openPalette();
          return;
        }
        if (!open) return;
        e.stopPropagation();
        if (e.code === "Escape") {
          e.preventDefault();
          closePalette();
        } else if (e.code === "ArrowDown") {
          e.preventDefault();
          selected = Math.min(selected + 1, filtered.length - 1);
          render();
        } else if (e.code === "ArrowUp") {
          e.preventDefault();
          selected = Math.max(selected - 1, 0);
          render();
        } else if (e.code === "Enter") {
          e.preventDefault();
          if (filtered[selected]) runCommand(filtered[selected]);
        }
      }, true);

      // Esc while pointer-locked exits the lock instead of reaching
      // the page; treat that as "close the palette", not "pause".
      document.addEventListener("pointerlockchange", function () {
        if (open && !document.pointerLockElement) closePalette();
      });

      document.getElementById("palette").addEventListener("mousedown", function (e) {
        if (e.target === this) closePalette();
      });
    },
  };
})();
