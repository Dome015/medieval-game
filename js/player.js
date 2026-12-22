// ------------------------------------------------------------------
// First-person player: pointer-lock mouse look, WASD movement with
// gentle acceleration and head-bob, a jump (Space) that clears low
// things and lands on them, simple collision against the world's
// circles/boxes, and a basic touch fallback (left thumb joystick,
// right thumb drag to look, tap to jump). The left mouse button swings
// what is in the right hand (js/held.js); E takes a bag that is looked
// at (js/drops.js), or else the reins of a wagon.
// ------------------------------------------------------------------
(function () {
  "use strict";

  const cfg = Game.CONFIG;
  const keys = {};
  const velocity = new THREE.Vector3();
  const position = new THREE.Vector3();
  let yaw = 0;
  let pitch = 0;
  let eyeY = 0;
  let bobPhase = 0;
  let bobStrength = 0; // 0 standing .. 1 walking
  // The feet's height; in the air, how fast it changes. `wish`: how long
  // a press of Space still counts (pressed just before landing, it
  // jumps on landing); `dip`: the knees giving as you land.
  let feet = 0, airborne = false, rise = 0, wish = 0, dip = 0;
  const TUCK = 0.6;   // legs drawn up: this much more is cleared in the air
  const STEP = 0.15;  // stepped onto without a jump
  const over = new Map(); // what you are above of: collider -> how far inside its edge
  let started = false;
  let paused = false;
  let camera = null;
  let canvas = null;
  // On a wagon's bench: { eye(), heading() } (js/wagon.js). The view
  // turns with the wagon; `climb` eases the eyes up onto the bench.
  let riding = null;
  let rideHeading = 0;
  let climb = 1;
  const climbFrom = new THREE.Vector3();

  // Touch state
  let joystickId = null;
  let joystickOrigin = null;
  const joystickVector = { x: 0, y: 0 };
  let lookTouchId = null;
  let lookTouchLast = null;
  let tap = null; // a touch that may yet be a tap: { x, y, at }

  function isTouchDevice() {
    return "ontouchstart" in window || navigator.maxTouchPoints > 0;
  }

  // Ask for the mouse. If it is refused (e.g. inside some iframes),
  // drag-to-look still works: see the mouse handlers below.
  //
  // Browsers only give it within a few seconds of a key or click, and Esc
  // does not count as a key: after closing the inventory with it, the
  // answer is often no. So with `follow`, the view goes with the pointer
  // (hidden) all the same, and the next key or click asks again.
  let following = false, asked = 0;
  function follow(on) {
    following = on;
    document.body.classList.toggle("following", on);
  }
  // Following a mouse that is not ours yet.
  function loose() {
    return following && started && !paused && document.pointerLockElement !== canvas && !Game.pack.open && !Game.palette.open;
  }
  function grabMouse(keepUp) {
    if (isTouchDevice() || !canvas.requestPointerLock) return;
    if (keepUp) { follow(true); asked = 0; }
    // Refused with nothing against it: it never will be given here.
    else if (following && ++asked > 3) follow(false);
    try {
      const result = canvas.requestPointerLock();
      if (result && result.catch) result.catch(function () {});
    } catch (e) {
      /* drag-look fallback */
    }
  }

  function start(options) {
    options = options || {};
    started = true;
    paused = false;
    document.body.classList.add("playing");
    document.getElementById("overlay").style.display = "none";
    const hud = document.getElementById("hud");
    hud.classList.remove("hidden", "faded");
    setTimeout(function () {
      hud.classList.add("faded");
    }, 7000);

    if (!options.skipPointerLock) grabMouse();
  }

  function pause() {
    if (!started || Game.player.suppressPause) return;
    paused = true;
    follow(false);
    document.body.classList.remove("playing");
    document.getElementById("overlay").style.display = "flex";
    Game.pixelText(document.getElementById("start-btn"), "Click to continue");
    Object.keys(keys).forEach(function (k) {
      keys[k] = false;
    });
  }

  // Ground steeper than cfg.maxSlope can't be climbed: the uphill part
  // of a step is taken away, so you slide along the foot of a cliff.
  // Down and across it you can still go. Maps use this for natural
  // walls and the edge of the world.
  const steepest = Math.tan(cfg.maxSlope * Math.PI / 180);
  function holdOnSteepGround(fromX, fromZ) {
    const h = Game.world.standAt, x = position.x, z = position.z, e = 0.5; // a bridge's deck, or the ground
    const gx = (h(x + e, z) - h(x - e, z)) / (2 * e), gz = (h(x, z + e) - h(x, z - e)) / (2 * e);
    const slope = Math.hypot(gx, gz);
    if (slope <= steepest) return;
    const ux = gx / slope, uz = gz / slope;
    const up = (x - fromX) * ux + (z - fromZ) * uz;
    if (up > 0) { position.x -= ux * up; position.z -= uz * up; }
    const v = velocity.x * ux + velocity.z * uz;
    if (v > 0) { velocity.x -= ux * v; velocity.z -= uz * v; }
  }

  // Water deeper than this can't be walked into: no swimming (yet).
  function tooDeep(x, z) {
    const w = Game.world.waterAt(x, z);
    return !!w && w.y - Game.world.standAt(x, z) > 1.1;
  }
  function keepOutOfDeepWater(fromX, fromZ) {
    if (!tooDeep(position.x, position.z) || tooDeep(fromX, fromZ)) return;
    // Slide along the shore if one of the two ways is dry.
    if (!tooDeep(position.x, fromZ)) { position.z = fromZ; velocity.z = 0; }
    else if (!tooDeep(fromX, position.z)) { position.x = fromX; velocity.x = 0; }
    else { position.x = fromX; position.z = fromZ; velocity.x = velocity.z = 0; }
  }

  // The height of a thing's top, near you; Infinity if it has none.
  function topOf(c) {
    if (c.high != null) return Game.world.standAt(position.x, position.z) + c.high;
    return c.top != null ? c.top : Infinity;
  }
  // What the feet would come down on: the ground, or a low thing's top.
  function footing() {
    const reach = feet + (airborne ? TUCK : STEP);
    let y = Game.world.standAt(position.x, position.z);
    for (const c of Game.world.collidersNear(position.x, position.z)) {
      if (c.top == null || c.bare || c.top <= y || c.top > reach) continue;
      const dx = position.x - c.x, dz = position.z - c.z;
      if (c.type === "circle") { if (Math.hypot(dx, dz) < c.r) y = c.top; continue; }
      const cos = Math.cos(c.rotY), sin = Math.sin(c.rotY);
      if (Math.abs(dx * cos - dz * sin) < c.hw && Math.abs(dx * sin + dz * cos) < c.hd) y = c.top;
    }
    return y;
  }
  // How far to move out of something you are `deep` inside the edge of:
  // nothing while you are above it; all the way if you walked into it;
  // but come down on it, or off its edge, only a little at a time.
  function pushOut(c, deep) {
    const top = topOf(c);
    if (top === Infinity) return deep;
    if (feet + (airborne ? TUCK : STEP) >= top) { over.set(c, deep); return 0; }
    if (!over.has(c)) return deep;
    const left = Math.min(deep, over.get(c)) - 0.035;
    if (left <= 0) { over.delete(c); return deep; }
    over.set(c, left);
    return deep - left;
  }

  function resolveCollisions() {
    const radius = 0.38;
    for (let pass = 0; pass < 2; pass++) {
      const near = Game.world.collidersNear(position.x, position.z);
      const moving = (Game.wagons ? Game.wagons.colliders() : []).concat(Game.people ? Game.people.colliders() : []);
      for (const collider of near.concat(moving)) {
        if (collider.type === "circle") {
          const dx = position.x - collider.x;
          const dz = position.z - collider.z;
          const dist = Math.hypot(dx, dz);
          const minDist = collider.r + radius;
          if (dist > 0.0001 && dist < minDist) {
            const to = dist + pushOut(collider, minDist - dist);
            position.x = collider.x + (dx / dist) * to;
            position.z = collider.z + (dz / dist) * to;
          } else if (over.size) over.delete(collider);
        } else {
          // Oriented box: work in the box's local space, using the
          // same rotation convention as Three.js.
          const cos = Math.cos(collider.rotY);
          const sin = Math.sin(collider.rotY);
          const dx = position.x - collider.x;
          const dz = position.z - collider.z;
          let lx = dx * cos - dz * sin;
          let lz = dx * sin + dz * cos;
          const hw = collider.hw + radius;
          const hd = collider.hd + radius;
          if (Math.abs(lx) < hw && Math.abs(lz) < hd) {
            const pushX = hw - Math.abs(lx);
            const pushZ = hd - Math.abs(lz);
            const push = pushOut(collider, Math.min(pushX, pushZ));
            if (pushX < pushZ) lx += Math.sign(lx || 1) * push;
            else lz += Math.sign(lz || 1) * push;
            position.x = collider.x + lx * cos + lz * sin;
            position.z = collider.z - lx * sin + lz * cos;
          } else if (over.size) over.delete(collider);
        }
      }
    }
    const limits = Game.land.limits;
    position.x = Game.clamp(position.x, limits[0], limits[2]);
    position.z = Game.clamp(position.z, limits[1], limits[3]);
  }

  // Put down on the ground where you are, not in the middle of a jump.
  function plant() {
    feet = Game.world.standAt(position.x, position.z);
    airborne = false;
    rise = wish = dip = 0;
    over.clear();
  }

  // Up and down, a step of time on. Returns how far the jump carried you.
  function upAndDown(dt, depth) {
    wish = Math.max(0, wish - dt);
    dip *= Math.exp(-dt * 9);
    const under = footing(), was = feet;
    if (!airborne) {
      if (wish > 0 && depth < 0.7) {
        airborne = true;
        wish = 0;
        rise = Math.sqrt(2 * cfg.gravity * cfg.jumpHeight * (depth > 0.2 ? 0.5 : 1));
        if (Game.sound) Game.sound.tread(position, 0.7);
      } else if (under < feet - 0.35) { // off the edge of something
        airborne = true;
        rise = 0;
      } else { feet = under; return 0; }
    }
    rise -= cfg.gravity * dt;
    feet += rise * dt;
    const down = footing();
    if (feet <= down && (rise <= 0 || down <= Game.world.standAt(position.x, position.z))) {
      const hard = Math.min(1, Math.max(0, -rise) / 6);
      feet = down;
      airborne = false;
      dip = 0.17 * hard;
      if (Game.sound && hard > 0.2) Game.sound.tread(position, 0.8 + hard * 0.8);
      return Math.min(0, feet - was); // (a last heave up onto it is eased, below)
    }
    return feet - was;
  }

  Game.player = {
    get started() {
      return started;
    },
    // While true, js/main.js keeps the whole world still.
    get paused() {
      return paused;
    },
    position: position,
    get riding() {
      return !!riding;
    },
    // Keys and touch as a driver's wishes: forward -1..1, steer -1..1
    // (to the right), fast.
    get input() {
      let forward = 0, steer = 0;
      if (started && !paused) {
        if (keys.KeyW || keys.ArrowUp) forward += 1;
        if (keys.KeyS || keys.ArrowDown) forward -= 1;
        if (keys.KeyD || keys.ArrowRight) steer += 1;
        if (keys.KeyA || keys.ArrowLeft) steer -= 1;
        forward = Game.clamp(forward - joystickVector.y, -1, 1);
        steer = Game.clamp(steer + joystickVector.x, -1, 1);
      }
      return { forward: forward, steer: steer, fast: !!(keys.ShiftLeft || keys.ShiftRight) };
    },
    // Sit on a wagon (seat), or get down from it onto x, z (seat null).
    ride: function (seat, x, z) {
      riding = seat;
      wish = dip = 0;
      velocity.set(0, 0, 0);
      if (seat) {
        rideHeading = seat.heading();
        climb = 0;
        climbFrom.set(position.x, eyeY, position.z);
      } else {
        position.set(x, 0, z);
        plant();
        resolveCollisions();
      }
    },
    // The walking wobble, -1..1: once side to side for every two steps,
    // down on each footfall, zero when standing. The view and the arm
    // both move to it.
    get bob() {
      return {
        x: Math.sin(bobPhase) * bobStrength,
        y: Math.sin(bobPhase * 2) * bobStrength,
      };
    },
    get airborne() {
      return airborne;
    },
    // Off the ground, how fast up (1) or down (-1): the arm trails after.
    get lift() {
      return airborne ? Game.clamp(rise / 5, -1, 1) : 0;
    },
    jump: function () {
      if (started && !paused && !riding) wish = 0.16;
    },
    // Footfalls so far: one each time the head-bob bottoms out.
    get steps() {
      return Math.floor(bobPhase / Math.PI + 0.25);
    },

    init: function (cam, canvasEl) {
      camera = cam;
      canvas = canvasEl;
      const spawn = Game.land.spawn;
      position.set(spawn.x, 0, spawn.z);
      yaw = spawn.yaw;
      pitch = -0.02;
      plant();
      eyeY = feet + cfg.eyeHeight;

      document.getElementById("start-btn").addEventListener("click", function () {
        start();
      });

      document.addEventListener("pointerlockchange", function () {
        if (document.pointerLockElement === canvas) {
          follow(false);
          if (Game.pack.open) document.exitPointerLock(); // given too late: opened again meanwhile
        }
        if (started && document.pointerLockElement !== canvas && !isTouchDevice()) {
          pause();
        }
      });

      // Mouse look: pointer lock, with drag fallback.
      let dragging = false;
      let lastMouse = null;
      window.addEventListener("keydown", function (e) {
        if (!loose() || e.repeat) return;
        if (e.code === "Escape") pause(); // as it does when the mouse is ours
        else setTimeout(function () { if (loose()) grabMouse(); }, 0); // unless the key opened something
      });
      window.addEventListener("blur", function () { if (loose()) pause(); });
      canvas.addEventListener("mousedown", function (e) {
        if (loose()) {
          grabMouse();
          if (e.button === 0) Game.held.strike();
        } else if (started && document.pointerLockElement !== canvas) {
          dragging = true;
          lastMouse = { x: e.clientX, y: e.clientY };
          grabMouse();
        } else if (started && !paused && e.button === 0) Game.held.strike();
      });
      window.addEventListener("mouseup", function () {
        dragging = false;
      });
      document.addEventListener("mousemove", function (e) {
        if (!started || paused) return;
        let dx = 0;
        let dy = 0;
        if (document.pointerLockElement === canvas || loose()) {
          dx = e.movementX || 0;
          dy = e.movementY || 0;
        } else if (dragging && lastMouse) {
          dx = e.clientX - lastMouse.x;
          dy = e.clientY - lastMouse.y;
          lastMouse = { x: e.clientX, y: e.clientY };
        } else {
          return;
        }
        yaw -= dx * cfg.mouseSensitivity;
        pitch = Game.clamp(pitch - dy * cfg.mouseSensitivity, -1.45, 1.45);
      });

      window.addEventListener("keydown", function (e) {
        keys[e.code] = true;
        if (e.code === "KeyE" && !e.repeat && started && !paused) {
          if (Game.drops.target) Game.drops.take();
          else if (Game.wagons) Game.wagons.use();
        }
        if (e.code === "Space" && !e.repeat) Game.player.jump();
        if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].includes(e.code)) {
          e.preventDefault();
        }
      });
      window.addEventListener("keyup", function (e) {
        keys[e.code] = false;
      });
      window.addEventListener("blur", function () {
        Object.keys(keys).forEach(function (k) {
          keys[k] = false;
        });
      });

      // Touch: left half = joystick, right half = look.
      const joystickEl = document.getElementById("joystick");
      const knobEl = document.getElementById("joystick-knob");
      document.addEventListener("touchstart", function (e) {
        if (!started || paused) return;
        for (const touch of e.changedTouches) {
          if (touch.clientX < window.innerWidth / 2 && joystickId === null) {
            joystickId = touch.identifier;
            joystickOrigin = { x: touch.clientX, y: touch.clientY };
            joystickEl.classList.remove("hidden");
            joystickEl.style.left = touch.clientX - 55 + "px";
            joystickEl.style.top = touch.clientY - 55 + "px";
          } else if (lookTouchId === null) {
            lookTouchId = touch.identifier;
            lookTouchLast = { x: touch.clientX, y: touch.clientY };
            tap = { x: touch.clientX, y: touch.clientY, at: performance.now() };
          }
        }
        if (e.target === canvas) e.preventDefault();
      }, { passive: false });

      document.addEventListener("touchmove", function (e) {
        if (!started || paused) return;
        for (const touch of e.changedTouches) {
          if (touch.identifier === joystickId && joystickOrigin) {
            let dx = (touch.clientX - joystickOrigin.x) / 48;
            let dy = (touch.clientY - joystickOrigin.y) / 48;
            const len = Math.hypot(dx, dy);
            if (len > 1) {
              dx /= len;
              dy /= len;
            }
            joystickVector.x = dx;
            joystickVector.y = dy;
            knobEl.style.transform =
              "translate(" + dx * 34 + "px," + dy * 34 + "px)";
          } else if (touch.identifier === lookTouchId && lookTouchLast) {
            yaw -= (touch.clientX - lookTouchLast.x) * 0.0045;
            pitch = Game.clamp(
              pitch - (touch.clientY - lookTouchLast.y) * 0.0045,
              -1.45, 1.45
            );
            lookTouchLast = { x: touch.clientX, y: touch.clientY };
          }
        }
        e.preventDefault();
      }, { passive: false });

      function endTouch(e) {
        for (const touch of e.changedTouches) {
          if (touch.identifier === joystickId) {
            joystickId = null;
            joystickVector.x = 0;
            joystickVector.y = 0;
            joystickEl.classList.add("hidden");
            knobEl.style.transform = "";
          }
          if (touch.identifier === lookTouchId) {
            lookTouchId = null;
            if (e.type === "touchend" && tap && performance.now() - tap.at < 220 && Math.hypot(touch.clientX - tap.x, touch.clientY - tap.y) < 12) Game.player.jump();
          }
        }
      }
      document.addEventListener("touchend", endTouch);
      document.addEventListener("touchcancel", endTouch);
    },

    start: start,
    grabMouse: grabMouse,
    suppressPause: false,
    clearKeys: function () {
      Object.keys(keys).forEach(function (k) { keys[k] = false; });
    },

    // Used by the ?view= presets for screenshots / quick checks.
    setView: function (x, z, newYaw, newPitch) {
      position.set(x, 0, z);
      yaw = newYaw;
      pitch = newPitch || 0;
      plant();
      eyeY = feet + cfg.eyeHeight;
      velocity.set(0, 0, 0);
    },

    update: function (dt) {
      if (riding) {
        // Carried along: the view turns as the wagon turns.
        const heading = riding.heading();
        yaw += Math.atan2(Math.sin(heading - rideHeading), Math.cos(heading - rideHeading));
        rideHeading = heading;
        climb = Math.min(1, climb + dt / 0.45);
        const eye = riding.eye(), k = Game.smoothstep(0, 1, climb);
        position.set(Game.lerp(climbFrom.x, eye.x, k), 0, Game.lerp(climbFrom.z, eye.z, k));
        eyeY = Game.lerp(climbFrom.y, eye.y, k);
        bobStrength = 0;
        camera.position.set(position.x, eyeY, position.z);
        camera.rotation.order = "YXZ";
        camera.rotation.y = yaw;
        camera.rotation.x = pitch;
        camera.rotation.z = 0;
        return;
      }
      let forwardInput = 0;
      let rightInput = 0;
      if (started) {
        if (keys.KeyW || keys.ArrowUp) forwardInput += 1;
        if (keys.KeyS || keys.ArrowDown) forwardInput -= 1;
        if (keys.KeyD || keys.ArrowRight) rightInput += 1;
        if (keys.KeyA || keys.ArrowLeft) rightInput -= 1;
        forwardInput += -joystickVector.y;
        rightInput += joystickVector.x;
      }

      const inputLength = Math.hypot(forwardInput, rightInput);
      if (inputLength > 1) {
        forwardInput /= inputLength;
        rightInput /= inputLength;
      }

      const running = keys.ShiftLeft || keys.ShiftRight;
      let speed = running ? cfg.runSpeed : cfg.walkSpeed;
      // Slow areas are explicit map data (map.slowAreas): marked
      // circles with a speed factor, e.g. wading in the pond.
      // Never infer this from terrain height — low ground is not
      // automatically slow ground.
      for (const area of Game.land.slowAreas) {
        if (Math.hypot(position.x - area.x, position.z - area.z) < area.radius) {
          speed *= area.factor != null ? area.factor : 0.55;
        }
      }
      // Wading through a lake or river (old ponds have slow areas).
      const wading = Game.world.waterAt(position.x, position.z);
      let deep = 0;
      if (wading && wading.water.kind !== "pond") {
        const depth = wading.y - Game.world.standAt(position.x, position.z); // 0 or less on a bridge
        deep = depth;
        if (depth > 0.15 && !airborne) speed *= Math.max(0.45, 1 - depth * 0.6);
      }

      const sinYaw = Math.sin(yaw);
      const cosYaw = Math.cos(yaw);
      const targetVelocity = new THREE.Vector3(
        (-sinYaw * forwardInput + cosYaw * rightInput) * speed,
        0,
        (-cosYaw * forwardInput - sinYaw * rightInput) * speed
      );
      const blend = 1 - Math.exp(-dt * (airborne ? 3 : 9)); // (little to push against in the air)
      velocity.lerp(targetVelocity, blend);
      const beforeX = position.x, beforeZ = position.z;
      position.addScaledVector(velocity, dt);
      holdOnSteepGround(beforeX, beforeZ);
      keepOutOfDeepWater(beforeX, beforeZ);
      resolveCollisions();
      const carried = upAndDown(dt, deep);

      // Head-bob and smooth eye height over the terrain.
      const horizontalSpeed = Math.hypot(velocity.x, velocity.z);
      if (horizontalSpeed > 0.4 && !airborne) bobPhase += dt * horizontalSpeed * 1.85;
      bobStrength = Game.lerp(bobStrength, airborne ? 0 : Math.min(horizontalSpeed / cfg.walkSpeed, 1), 1 - Math.exp(-dt * 14));
      const bobY = Game.player.bob.y * cfg.headBobAmount;
      const wantEyeY = feet + cfg.eyeHeight + bobY - dip;
      eyeY = Game.lerp(eyeY + carried, wantEyeY, 1 - Math.exp(-dt * 11));

      camera.position.set(position.x, eyeY, position.z);
      camera.rotation.order = "YXZ";
      camera.rotation.y = yaw;
      camera.rotation.x = pitch;
      camera.rotation.z = Math.sin(bobPhase) * 0.0035 * Math.min(horizontalSpeed, 1);
    },
  };
})();
