// The world: the real map of the game, 8 x 8 km, made in editor.html.
// See docs/map-format.md (format 3). Its ground is in regions/.
Game.defineMap("world", {
  "version": 3,
  "name": "world",
  "size": 8192,
  "cell": 4,
  "region": 1024,
  "step": 0.05,
  "spawn": {
    "x": 0,
    "z": 0,
    "yaw": 0
  },
  "regions": [],
  "paths": [],
  "waters": [],
  "objects": [],
  "people": [],
  "mixes": [
    {
      "pine": 1
    }
  ]
});
