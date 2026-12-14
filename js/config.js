// ------------------------------------------------------------------
// Tuning knobs. Start here when adjusting the look and feel.
// ------------------------------------------------------------------
window.Game = window.Game || {};

Game.CONFIG = {
  // Player
  eyeHeight: 1.65,        // metres
  walkSpeed: 3.5,         // m/s
  runSpeed: 6.0,          // m/s, hold Shift
  mouseSensitivity: 0.0022,
  headBobAmount: 0.045,   // metres; set to 0 to disable
  armBobAmount: 0.014,    // the same wobble for the arm and what it holds
  fov: 62,                // vertical degrees

  // World
  worldSize: 100,         // playable area is roughly this many metres across
  grassTuftCount: 1500,
  farTreeCount: 420,      // silhouettes on the hills outside the play area

  // Atmosphere. Fog always takes the colour of the sky's horizon.
  fogNear: 6,
  fogFar: 62,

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

  vertexSnap: true,   // vertices land on whole pixels: the PS1 wobble
};
