// ------------------------------------------------------------------
// What the player holds: forearm, hand and item, at the bottom right
// of the screen. Every held item uses this same arm.
//
//   Game.defineItem("lantern", {
//     label,
//     build(b)   draws the item. Origin = the middle of the fist, where
//                the fingers close around it; y up, -z away from you.
//     swings     true: hangs from the fist and sways
//     light      { x, y, z, color, radius, strength } in the same space
//   })
//   Game.held.equip("lantern" | null)
//
// Close to the eye, so items need finer textures than the world:
// about 100 pixels per metre instead of 32.
// ------------------------------------------------------------------
(function () {
  "use strict";

  const V = function (x, y, z) { return new THREE.Vector3(x, y, z); };
  const GRIP = V(0, -0.02, 0);      // where things hang from or pass through the fist
  const ARM = { y: 0.5, x: 0.4, z: 0.3 }; // up from the bottom right, palm down

  Game.items = {};
  Game.defineItem = function (name, def) { Game.items[name] = def; };

  // A block with its own picture on each kind of face.
  function block(b, w, h, d, y, z, faces) {
    const all = ["front", "back", "left", "right", "top", "bottom"];
    Object.keys(faces).forEach(function (names) {
      const open = all.filter(function (f) { return names.split(" ").indexOf(f) < 0; });
      b.box(faces[names], w, h, d, 0, y, z, { open: open.join(" ") });
    });
  }

  // Three plain blocks in one straight line. Keep it that way: fingers
  // and folds are painted on, see "fistTop" and friends in textures.js.
  function drawArm(b) {
    b.at(0, 0, 0, ARM, function () {
      block(b, 0.104, 0.062, 0.11, -0.034, 0,
        { top: "fistTop", left: "fistThumb", "front back": "fistFront", right: "fistOuter", bottom: "fistUnder" });
      block(b, 0.078, 0.054, 0.12, -0.03, 0.11,
        { "left right front back": "wristSide", "top bottom": "wristTop" });
      block(b, 0.112, 0.094, 0.95, -0.05, 0.62,
        { "left right front back": "sleeveSide", "top bottom": "sleeveTop" });
    });
  }

  // Arm plus item, as a group the game (or the model lab) can place.
  Game.buildItem = function (name) {
    const def = Game.items[name], group = new THREE.Group(), item = new THREE.Group();
    Game.withSeed(Game.hashSeed("item:" + name), function () {
      let b = new Game.Builder();
      b.grime = null;
      drawArm(b);
      b.finish(group);
      b = new Game.Builder();
      b.grime = null;
      def.build(b);
      b.finish(item);
    });
    item.position.copy(GRIP);
    group.add(item);
    group.userData.item = item;
    group.traverse(function (m) { m.frustumCulled = false; });
    return group;
  };

  Game.defineItem("lantern", {
    label: "Lantern",
    swings: true,
    light: { x: 0, y: -0.175, z: 0, color: [1, 0.6, 0.27], radius: 13, strength: 3.6 },
    build: function (b) {
      b.at(0, 0, 0, ARM.y, function () {
        // Wire handle, running through the fist.
        b.beam("lampIron", V(-0.06, 0, 0), V(0.06, 0, 0), 0.011);
        [-1, 1].forEach(function (s) {
          b.beam("lampIron", V(s * 0.06, 0.004, 0), V(s * 0.058, -0.1, 0), 0.009);
        });
      });
      b.at(0, 0, 0, 0.42, function () { // turned to show two panes
        const turn = { twist: Math.PI / 4 };
        b.lathe("lampIron", [[0.108, -0.115], [0.05, -0.078], [0.05, -0.06]], 4, Object.assign({ bottom: true }, turn));
        b.box("lampGlass", 0.112, 0.125, 0.112, 0, -0.24, 0, { open: "top bottom" });
        [-1, 1].forEach(function (x) {
          [-1, 1].forEach(function (z) { b.box("lampIron", 0.015, 0.125, 0.015, x * 0.057, -0.24, z * 0.057, { open: "top bottom" }); });
        });
        b.box("lampIron", 0.146, 0.026, 0.146, 0, -0.266, 0);
      });
    },
  });

  // ---- Holding it -------------------------------------------------

  const scene = new THREE.Scene();
  const built = {};
  let name = null, next = null, group = null;
  let raised = 0;            // 0 below the screen .. 1 in place
  let sway = 0, swayV = 0, tilt = 0, tiltV = 0; // hanging items
  let lagX = 0, lagY = 0, lastYaw = null, lastPitch = 0;
  const flame = new THREE.Vector3(), lamp = { pos: new THREE.Vector3() };

  function show(itemName) {
    if (group) scene.remove(group);
    name = itemName;
    group = name ? built[name] || (built[name] = Game.buildItem(name)) : null;
    if (group) scene.add(group);
  }

  // A pendulum pulled back to rest, in small steps so it never blows up.
  function spring(value, speed, push, dt) {
    speed += (push - value * 60 - speed * 3.2) * dt;
    return [value + speed * dt, speed];
  }

  function update(dt, camera) {
    // After dark the lantern comes out by itself, and goes away at dawn.
    const night = Game.world.night;
    if (night > 0.55) next = "lantern";
    else if (night < 0.45) next = null;

    if (next !== name && raised === 0) show(next);
    const target = next === name && name ? 1 : 0;
    raised = Game.clamp(raised + Math.sign(target - raised) * dt / 0.55, 0, 1);
    if (Math.abs(target - raised) < 0.02) raised = target;
    const visible = !!group && raised > 0 && Game.player.started;
    Game.world.carried = null;
    scene.visible = visible;
    if (!visible) { lastYaw = null; return; }

    // The hand trails a little behind when you look around.
    const yaw = camera.rotation.y, pitch = camera.rotation.x;
    if (lastYaw === null) { lastYaw = yaw; lastPitch = pitch; }
    const turn = Game.clamp(yaw - lastYaw, -0.15, 0.15), nod = Game.clamp(pitch - lastPitch, -0.15, 0.15);
    lastYaw = yaw;
    lastPitch = pitch;
    const ease = Math.exp(-dt * 9);
    lagX = Game.clamp((lagX + turn * 0.16) * ease, -0.05, 0.05);
    lagY = Game.clamp((lagY - nod * 0.16) * ease, -0.04, 0.04);

    // Same place on screen whatever the shape of the window.
    const bob = Game.player.bob, depth = 0.82;
    const half = Math.tan(camera.fov * Math.PI / 360) * depth;
    const x = Math.min(half * camera.aspect * 0.56, 0.5);
    const hidden = (1 - raised) * (1 - raised);
    const offset = V(
      x + Math.sin(bob.phase) * 0.013 * bob.amount + lagX + hidden * 0.08,
      -half * 0.24 + Math.abs(Math.cos(bob.phase)) * 0.014 * bob.amount + lagY - hidden * 0.62,
      -depth);
    group.position.copy(offset).applyQuaternion(camera.quaternion).add(camera.position);
    group.quaternion.copy(camera.quaternion);

    const def = Game.items[name], item = group.userData.item;
    if (def.swings) {
      for (let left = dt; left > 0; left -= 1 / 120) {
        const h = Math.min(left, 1 / 120);
        let s = spring(sway, swayV, Math.sin(bob.phase) * 4 * bob.amount - turn / Math.max(dt, 0.004) * 2.2, h);
        sway = Game.clamp(s[0], -0.5, 0.5); swayV = s[1];
        s = spring(tilt, tiltV, Math.cos(bob.phase * 2) * 2.5 * bob.amount, h);
        tilt = Game.clamp(s[0], -0.4, 0.4); tiltV = s[1];
      }
      // Hangs straight down even when you look up or down.
      item.rotation.set(Game.clamp(-pitch, -0.5, 0.5) + tilt, 0, sway);
    } else item.rotation.set(0, 0, 0);

    if (def.light) {
      group.updateMatrixWorld(true);
      flame.set(def.light.x, def.light.y, def.light.z);
      item.localToWorld(flame);
      // Towards the eye and above the fist, so the sides you see are lit.
      flame.add(V(-0.08, 0.26, 0.2).applyQuaternion(camera.quaternion));
      // For the world, the light sits close to the body: held at arm's
      // length it would end up inside the wall you are facing.
      lamp.pos.set(0.2, -0.25, -0.15).applyQuaternion(camera.quaternion).add(camera.position);
      lamp.color = def.light.color;
      lamp.radius = def.light.radius;
      lamp.strength = def.light.strength * raised;
      Game.world.carried = lamp;
    }
  }

  Game.held = {
    scene: scene,
    update: update,
    equip: function (itemName) { next = itemName; },
    get item() { return name; },
    // Called between drawing the world and drawing the arm: the arm is
    // lit from where the flame really is.
    beforeRender: function () {
      if (Game.world.carried) {
        // Whiter than the light it throws, or skin turns to rust.
        const c = Game.items[name].light.color, k = raised * 1.3;
        Game.uniforms.uLightPos.value[0].set(flame.x, flame.y, flame.z, 1.1);
        Game.uniforms.uLightColor.value[0].set(c[0] * k, (c[1] + 0.12) * k, (c[2] + 0.16) * k);
      }
    },
  };
})();
