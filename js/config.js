// ------------------------------------------------------------------
// Tuning knobs for the prototype. Start here when adjusting the
// look and feel — most values from the design guide live in this file.
// ------------------------------------------------------------------
window.Game = window.Game || {};

Game.CONFIG = {
  // Player
  eyeHeight: 1.65,        // metres
  walkSpeed: 3.5,         // m/s
  runSpeed: 6.0,          // m/s, hold Shift
  mouseSensitivity: 0.0022,
  headBobAmount: 0.045,   // metres; set to 0 to disable

  // World
  worldSize: 100,         // playable area is roughly this many metres across
  treeCount: 55,
  rockCount: 18,
  grassTuftCount: 650,

  // Atmosphere — fog is distant, not close: nearby stays clear,
  // the road and hills dissolve into the horizon.
  fogColor: 0x8b9890,
  fogNear: 24,
  fogFar: 74,
  skyHorizon: 0x8d9991,
  skyZenith: 0x576b7a,

  // Daylight cycle. A full day lasts dayLengthSeconds of real time;
  // the command palette (Enter key) can jump to any hour.
  startHour: 16.2, // late afternoon — the moodiest default light
  dayLengthSeconds: 600,

  // Rendering resolution. The PS1 look comes from the geometry,
  // textures and vertex snap; the internal resolution itself is
  // high by default (240p caused motion sickness in playtesting).
  // Modes are cycled with the 1 / 2 / 3 keys.
  resolutionModes: [
    { name: "480p", height: 480 },
    { name: "720p", height: 720 },
    { name: "Native", height: 0 }, // 0 = full window resolution
  ],
  defaultResolutionMode: 2,
  vertexSnap: true, // wobbly vertices, the other PS1 hallmark
};
