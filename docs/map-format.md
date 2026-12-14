# Map format

A map is a single JSON object. The editor (`editor.html`) loads and
saves this format; the bundled prototype map lives in
`js/maps/prototype.js` as the same JSON assigned to
`Game.maps.prototype` (a script file, so the game also runs from
`file://` with no server — to bundle an edited map, paste the JSON
into that assignment). For scripted/AI editing, see
[`editor-api.md`](editor-api.md) and `window.__editor` in the editor.

```json
{
  "version": 1,
  "name": "The Road to the Village",
  "spawn": { "x": 4.45, "z": 40, "yaw": 0 },
  "slowAreas": [
    { "x": 17, "z": 4, "radius": 5.5, "factor": 0.55, "label": "pond (wading)" }
  ],
  "paths": [
    { "points": [[3.39, 9], [8, 7.5], [11.2, 5.2]], "width": 2.2 }
  ],
  "objects": [
    {
      "id": "house-1", "type": "house",
      "x": -10.5, "z": -25, "rotY": 0.55, "scale": 1,
      "seed": 123456789,
      "params": { "w": 6, "d": 5, "wallH": 3, "roofH": 2.4,
                  "roof": "thatch", "lit": true }
    }
  ]
}
```

## Fields

- `version` — format version, currently `1`.
- `name` — display name; also used for the saved file name.
- `spawn` — player start: `x`, `z` in metres, `yaw` in radians
  (0 faces north, down the road).
- `slowAreas` — optional marked circles where movement is slowed:
  `x`, `z`, `radius` in metres, `factor` multiplies walk/run speed
  (0.55 = wading). Slow ground is always explicit data like this,
  never inferred from terrain height or slope.
- `paths` — optional dirt tracks painted on the ground.
  `points` is a list of `[x, z]` waypoints (smoothed with a spline),
  `width` in metres (clamped 0.8–6). The main road is part of the
  terrain itself.
- `objects` — everything placed in the world:
  - `id` — unique string, stable across edits.
  - `type` — a model type registered in `js/models/`
    (`house`, `chapel`, `barn`, `stall`, `camp`, `tower`, `stones`,
    `dock`, `field`, `well`, `cart`, `signpost`, `barrel`, `crate`,
    `firewood`, `fence`, `pine`, `broadleaf`, `rock`, `bush`).
  - `x`, `z` — position in metres. Height comes from the terrain.
  - `rotY` — rotation around the vertical axis, radians.
  - `scale` — uniform scale multiplier (1 = natural size, clamped 0.1–5).
  - `seed` — drives this object's individual variation
    (crookedness, colours, jitter). Same seed, same look, anywhere.
  - `params` — model-specific options, e.g. house size/roof/lit,
    fence `length`, rock/bush `r`. Defaults come from the model
    definition in its `js/models/<name>.js` file.

Terrain shape, the main road, the pond and grass scatter are engine
features shared by all maps for now; everything you place is data.
