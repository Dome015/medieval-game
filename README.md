# The Road to the Village — PS1 Medieval Prototype

A small, explorable first-person 3D world in the browser, built to
validate the look and feel of a PS1-style medieval game before any
mechanics or content. A dirt road, forest, a pond, and a small
settlement dissolving into distant fog — now with a full daylight
cycle, so the same places can be judged at dawn, dusk and night.

## Run it

**Just open `index.html`** in a browser — double-clicking the file
works, no server or internet needed (Three.js is vendored in `lib/`).

If you'd rather serve it (closer to how it will eventually ship):

```sh
python3 -m http.server 8000
# then visit http://localhost:8000
```

## Controls

| Input | Action |
|---|---|
| Click | Enter the world (pointer lock) |
| WASD / arrows | Walk |
| Mouse | Look |
| Shift | Run |
| Esc | Pause |
| Enter | Command palette — jump time of day, teleport, tune fog/resolution |
| 1 / 2 / 3 | Render resolution: 480p / 720p / native (default) |
| + / − | Fog distance |
| Touch | Left thumb joystick, right thumb drag to look |

## What's in the scene

- ~100 × 100 m of rolling, low-poly terrain with vertex-colour variation
- A winding dirt road (4–5 m wide) with cart-wheel ruts, plus narrower
  branch tracks to the pond, barn, chapel, woodcutter camp and standing stones
- 5 timber-framed houses, a stone chapel with bell tower and graveyard,
  a barn, and a market stall
- Denser pine/broadleaf forest, fences, rocks, bushes, grass tufts
- Landmarks to walk to: ruined tower, standing stones, wheat field with
  scarecrow, woodcutter camp with campfire, pond with dock and rowboat
- A well, hay cart, barrels, crates, firewood, a signpost
- Full daylight cycle (10 min/day by default): bleak grey dawn/dusk (no golden hour), moody
  afternoon, dusk, moonlit night with stars; lanterns, lit windows and
  the campfire take over after dark. Starts at 16:12.
- Command palette (Enter): `time dawn/dusk/night/21:30`, `time pause`,
  `time fast`, `teleport chapel/camp/tower/...`, fog and resolution tuning
- PS1 rendering: native internal resolution by default (480p/720p
  on keys 1/2), subtle vertex snapping (the wobble), flat shading,
  32–128px procedural textures, and a pixelated dithered vignette

Deliberately **not** in yet: NPCs, dialogue, inventory, quests,
weather, saving — per the design guide. (Day/night was added early
purely to judge the look at different hours.)

## Project structure

```
index.html          the game
editor.html         the world editor (handcraft the map)
css/style.css       game overlay, HUD, pixelated upscale
css/editor.css      editor UI
js/config.js        tuning knobs (speeds, fog, resolution, counts)
js/core.js          palette, seeded RNG, PS1 material factory (vertex snap)
js/textures/core.js texture factory; shared.js = shared textures
js/models/          one file per model + its textures, e.g.
                      house.js + house.textures.js, tree.js, camp.js…
                      registry.js = model registry (defineModel)
js/world/core.js    terrain, sky, roads, pond, grass, map build
js/maps/prototype.js the bundled map as data (see docs/map-format.md)
js/editor.js        editor logic
js/player.js        first-person controls, collision, touch fallback
js/time.js          daylight cycle: sky/fog/light keyframes, stars, moon
js/palette.js       command palette (Enter): time jumps, teleports
js/main.js          renderer, lighting, fog, game loop, tuning keys
dev/model-lab.html  one model in isolation (asset workflow)
docs/map-format.md  the map JSON format
lib/three.min.js    Three.js r158 (vendored, MIT — see header in file)
```

## World editor

Open **`editor.html`** to handcraft the map. The world is data: every
placed object is `{type, x, z, rotY, scale, seed, params}` in a JSON
map file (format: `docs/map-format.md`). The bundled prototype map
(138 objects) loads by default.

- **Palette** (left): every model, grouped and searchable. Click one,
  then click the ground to place it (Shift-click repeats, Esc stops).
- **Select** by clicking; drag to move. `Q`/`E` rotate, `[`/`]` scale,
  `Ctrl+D` duplicate, `Delete` removes, `F` focuses the camera.
- **Inspector** (right): position, rotation, scale, plus model options
  (house size/roof/lit windows, fence length, rock size…), and
  **Re-roll** for a new random variation of that object.
- **Camera:** WASD pan, wheel zoom, right-drag orbit.
- `Ctrl+Z`/`Ctrl+Y` undo/redo. Edits **autosave** to the browser.
- **Save JSON** downloads the map; **Load…** opens one. **▶ Playtest**
  opens the game with your edited map. **Reset** returns to the
  bundled prototype map; **New** starts empty.
- **✎ Paths** (toolbar): branch dirt paths are editable map data.
  Drag a waypoint handle to reshape a path, double-click a path to
  insert a point, Alt-click/`Delete` removes a point, width is in the
  inspector, and **New path** draws one click by click (Enter or
  right-click finishes). Undo/redo and autosave cover paths too.
- Terrain shape, the main road and the pond are engine features for
  now; branch paths and the spawn point are map data (spawn via the
  **Set spawn** button).

Scripts are plain (non-module) files sharing a `Game` namespace, in
load order. That's what lets the game run from `file://` with no
build step. If/when the project grows, migrating to ES modules +
a bundler (Vite) is a mechanical change: each file already maps to
one module with a clear responsibility.

## Tuning the feel

- `js/config.js` — walk/run speed, eye height, head-bob, fog range,
  tree/grass counts, default resolution.
- In game: `1/2/3` for resolution, `+`/`-` for fog distance, so you
  can A/B the look while standing in the world.
- `js/world/core.js` — `heightAt()` shapes the terrain, `roadX()`
  curves the road. Placement lives in the map data / editor; each
  object's `seed` makes its variation identical on every load.
- Screenshot presets: open `index.html?view=village` (also `spawn`,
  `pond`, `forest`, `chapel`, `camp`, `tower`, `field`) to start
  immediately from a fixed viewpoint, and add `&time=21.5` to freeze
  the clock at that hour.

## Dev: model lab

`dev/model-lab.html?model=pine` renders one registered model in
isolation on an empty ground plane — any type from `js/models/`
(pine, broadleaf, house, chapel, barn, stall, camp, tower, stones,
dock, field, well, cart, signpost, barrel, crate, firewood, fence,
rock, bush). Optional `&angle=<radians>` orbits the camera and
`&count=3` shows seed variants in a row. Asset workflow: iterate a
model here until it's right (always textured), then place it with
the editor.
