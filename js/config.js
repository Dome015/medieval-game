// ------------------------------------------------------------------
// Tuning knobs. Start here when adjusting the look and feel.
// ------------------------------------------------------------------
window.Game = window.Game || {};

Game.CONFIG = {
  // Player
  eyeHeight: 1.65,        // metres
  walkSpeed: 3.5,         // m/s
  runSpeed: 6.0,          // m/s, hold Shift
  jumpHeight: 0.75,       // metres; with the legs drawn up it clears a fence of 1.3
  gravity: 12.5,          // m/s2; more than real, or the jump seems to float
  mouseSensitivity: 0.0022,
  maxSlope: 38,           // degrees; steeper ground can't be walked up
  headBobAmount: 0.045,   // metres; set to 0 to disable
  armBobAmount: 0.014,    // the same wobble for the arm and what it holds
  putAwayAfter: 8,        // seconds without a blow before a weapon is lowered
  fov: 62,                // vertical degrees

  // Horse and wagon (js/wagon.js). The horse walks below about 2 m/s
  // and trots above; js/models/horse.js matches its legs to any speed.
  cartSpeed: 4.5,         // m/s, holding W: a steady trot
  cartFastSpeed: 6.5,     // m/s, with Shift
  cartBackSpeed: 1.0,     // m/s, backing up with S
  cartPickUp: 1.4,        // m/s gained per second
  cartBrake: 3.2,         // m/s lost per second when slowing

  // World
  grassPer100m2: 11,      // tufts on open ground
  viewDistance: 6000,     // metres; nothing is drawn past this

  // Weather (js/weather.js): "sunny", "fog" or "rain". How far you can
  // see, the light and the sky for each are in that file.
  startWeather: "sunny",

  // Animation frames a second. Things move about smoothly, but people,
  // animals, wheels, fire, smoke, rain and the grass in the wind change
  // only this many times a second, as on the old consoles. 0: every
  // frame.
  animationFps: 15,

  // Daylight cycle. A full day lasts dayLengthSeconds of real time;
  // the command palette (Enter key) can jump to any hour.
  startHour: 16.2,
  dayLengthSeconds: 600,

  // Internal resolution, in lines. The picture is then enlarged by a
  // whole number of screen pixels, so every game pixel is the same
  // size and perfectly square. Real height varies a little to fit.
  resolutionModes: [
    { name: "240 lines", height: 240 },
    { name: "360 lines", height: 360 },
    { name: "480 lines", height: 480 },
  ],
  defaultResolutionMode: 0,

  // Final image grade (js/render.js).
  colorLevels: 26,    // shades per channel; PS1 hardware had 32
  ditherAmount: 1,    // 0 = flat banding, 1 = full ordered dither
  saturation: 0.95,
  contrast: 1.12,
  vignette: 0.36,

  soundVolume: 0.8,   // 0..1
  calabrianVoices: false, // villagers talk in mock Calabrian (command: voices calabrian)

  vertexSnap: true,   // vertices land on whole pixels: the PS1 wobble
};
