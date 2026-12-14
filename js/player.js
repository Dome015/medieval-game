// ------------------------------------------------------------------
// First-person player: pointer-lock mouse look, WASD movement with
// gentle acceleration and head-bob, simple collision against the
// world's circles/boxes, and a basic touch fallback (left thumb
// joystick, right thumb drag to look).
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
  let started = false;
  let paused = false;
  let camera = null;
  let canvas = null;

  // Touch state
  let joystickId = null;
  let joystickOrigin = null;
  const joystickVector = { x: 0, y: 0 };
  let lookTouchId = null;
  let lookTouchLast = null;

  function isTouchDevice() {
    return "ontouchstart" in window || navigator.maxTouchPoints > 0;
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

    if (!options.skipPointerLock && !isTouchDevice() && canvas.requestPointerLock) {
      // If pointer lock is refused (e.g. inside some iframes),
      // drag-to-look still works — see the mouse handlers below.
      try {
        const result = canvas.requestPointerLock();
        if (result && result.catch) result.catch(function () {});
      } catch (e) {
        /* drag-look fallback */
      }
    }
  }

  function pause() {
    if (!started || Game.player.suppressPause) return;
    paused = true;
    document.body.classList.remove("playing");
    document.getElementById("overlay").style.display = "flex";
    Game.pixelText(document.getElementById("start-btn"), "Click to continue");
    Object.keys(keys).forEach(function (k) {
      keys[k] = false;
    });
  }

  function resolveCollisions() {
    const radius = 0.38;
    for (let pass = 0; pass < 2; pass++) {
      for (const collider of Game.placed.colliders) {
        if (collider.type === "circle") {
          const dx = position.x - collider.x;
          const dz = position.z - collider.z;
          const dist = Math.hypot(dx, dz);
          const minDist = collider.r + radius;
          if (dist > 0.0001 && dist < minDist) {
            position.x = collider.x + (dx / dist) * minDist;
            position.z = collider.z + (dz / dist) * minDist;
          }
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
            if (pushX < pushZ) lx = Math.sign(lx || 1) * hw;
            else lz = Math.sign(lz || 1) * hd;
            position.x = collider.x + lx * cos + lz * sin;
            position.z = collider.z - lx * sin + lz * cos;
          }
        }
      }
    }
    const bound = cfg.worldSize / 2 - 2.5;
    position.x = Game.clamp(position.x, -bound, bound);
    position.z = Game.clamp(position.z, -bound, bound);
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
    // The walking wobble, -1..1: once side to side for every two steps,
    // down on each footfall, zero when standing. The view and the arm
    // both move to it.
    get bob() {
      return {
        x: Math.sin(bobPhase) * bobStrength,
        y: Math.sin(bobPhase * 2) * bobStrength,
      };
    },
    // Footfalls so far: one each time the head-bob bottoms out.
    get steps() {
      return Math.floor(bobPhase / Math.PI + 0.25);
    },

    init: function (cam, canvasEl) {
      camera = cam;
      canvas = canvasEl;
      const spawn = Game.world.spawn;
      position.set(spawn.x, 0, spawn.z);
      yaw = spawn.yaw;
      pitch = -0.02;
      eyeY = Game.world.heightAt(spawn.x, spawn.z) + cfg.eyeHeight;

      document.getElementById("start-btn").addEventListener("click", function () {
        start();
      });

      document.addEventListener("pointerlockchange", function () {
        if (started && document.pointerLockElement !== canvas && !isTouchDevice()) {
          pause();
        }
      });

      // Mouse look: pointer lock, with drag fallback.
      let dragging = false;
      let lastMouse = null;
      canvas.addEventListener("mousedown", function (e) {
        if (started && document.pointerLockElement !== canvas) {
          dragging = true;
          lastMouse = { x: e.clientX, y: e.clientY };
          if (!isTouchDevice() && canvas.requestPointerLock) {
            try {
              const result = canvas.requestPointerLock();
              if (result && result.catch) result.catch(function () {});
            } catch (err) { /* drag-look fallback */ }
          }
        }
      });
      window.addEventListener("mouseup", function () {
        dragging = false;
      });
      document.addEventListener("mousemove", function (e) {
        if (!started || paused) return;
        let dx = 0;
        let dy = 0;
        if (document.pointerLockElement === canvas) {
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
          if (touch.identifier === lookTouchId) lookTouchId = null;
        }
      }
      document.addEventListener("touchend", endTouch);
      document.addEventListener("touchcancel", endTouch);
    },

    start: start,
    suppressPause: false,
    clearKeys: function () {
      Object.keys(keys).forEach(function (k) { keys[k] = false; });
    },

    // Used by the ?view= presets for screenshots / quick checks.
    setView: function (x, z, newYaw, newPitch) {
      position.set(x, 0, z);
      yaw = newYaw;
      pitch = newPitch || 0;
      eyeY = Game.world.heightAt(x, z) + cfg.eyeHeight;
      velocity.set(0, 0, 0);
    },

    update: function (dt) {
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
      const slowAreas = Game.world.slowAreas || [];
      for (const area of slowAreas) {
        if (Math.hypot(position.x - area.x, position.z - area.z) < area.radius) {
          speed *= area.factor != null ? area.factor : 0.55;
        }
      }

      const sinYaw = Math.sin(yaw);
      const cosYaw = Math.cos(yaw);
      const targetVelocity = new THREE.Vector3(
        (-sinYaw * forwardInput + cosYaw * rightInput) * speed,
        0,
        (-cosYaw * forwardInput - sinYaw * rightInput) * speed
      );
      const blend = 1 - Math.exp(-dt * 9);
      velocity.lerp(targetVelocity, blend);
      position.addScaledVector(velocity, dt);
      resolveCollisions();

      // Head-bob and smooth eye height over the terrain.
      const horizontalSpeed = Math.hypot(velocity.x, velocity.z);
      if (horizontalSpeed > 0.4) bobPhase += dt * horizontalSpeed * 1.85;
      bobStrength = Math.min(horizontalSpeed / cfg.walkSpeed, 1);
      const bobY = Game.player.bob.y * cfg.headBobAmount;
      const groundEyeY =
        Game.world.heightAt(position.x, position.z) + cfg.eyeHeight + bobY;
      eyeY = Game.lerp(eyeY, groundEyeY, 1 - Math.exp(-dt * 11));

      camera.position.set(position.x, eyeY, position.z);
      camera.rotation.order = "YXZ";
      camera.rotation.y = yaw;
      camera.rotation.x = pitch;
      camera.rotation.z = Math.sin(bobPhase) * 0.0035 * Math.min(horizontalSpeed, 1);
    },
  };
})();
