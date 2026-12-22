# The Road to the Village

A small first-person medieval world in the browser, in the style of a
PS1 game: low resolution, few polygons, hard pixels, a muddy palette
and weather: cold clear days, thick fog, rain. A dirt road, a forest, a pond and a half-empty settlement,
through a full day and night. Plain HTML, CSS and JavaScript.

## Run it

**Just open `index.html`** in a browser — double-clicking the file
works, no server or internet needed (Three.js is vendored in `lib/`).
It plays the world map, as last saved by the world editor
(`editor.html`); `index.html?map=prototype` plays the older prototype
village.

**Open `maps.html`** for links to everything else the same way: the
test maps (and their speed runs), the editors and the model lab.

If you'd rather serve it (closer to how it will eventually ship):

```sh
python3 dev/serve.py
# then visit http://localhost:8123
```

`dev/serve.py` is Python's plain web server, except that it tells the
browser never to keep old copies of files: with the plain one, a page
reloaded after an edit can run a mix of old and new scripts.

## Controls

| Input | Action |
|---|---|
| Click | Enter the world (pointer lock) |
| WASD / arrows | Walk |
| Mouse | Look |
| Space | Jump: over fences and other low things, or up onto a crate or a barrel |
| Shift | Run (or trot faster, on the wagon) |
| E | Take the bag you are looking at, or else climb onto the wagon's bench / get down |
| I | Open your inventory; I, Esc or the X closes it. The world goes on meanwhile |
| Mouse wheel | Change what is in your right hand: goes round the five quick access slots |
| Left click | Swing the weapon in your right hand |
| Esc | Pause — the world, the clock and the sound all stop |
| Enter | Command palette — time of day, weather, teleport, resolution |
| 1 / 2 / 3 | Picture height: about 240 (default) / 360 / 480 lines |
| P | Save a screenshot (PNG, without the on-screen text) |
| M | Sound on / off |
| F | Fullscreen on / off (Esc twice quickly also leaves it) |
| O or F3 | Debug mode. Top left: FPS, frame times, draws, memory, position, loaded squares and tiles, building jobs. In the open pack, tooltips also tell how the item is defined. Stays on over reloads |
| Touch | Left thumb joystick, right thumb drag to look, tap to jump |

### In the inventory

| Input | Action |
|---|---|
| Left click | Pick up a stack, put it down, add it to its like, or swap. Dragging works too |
| Right click | Pick up half of a stack; put down one |
| Shift + click | Straight across, between the pack and the hands |
| Click outside any slot | Drop it on the ground as a little bag (right button: one of it) |

The five slots at the bottom right, marked with a right hand, are quick
access; the one at the bottom left, marked with a left hand, is held along
with whichever of them is in use, a lantern say.
Both take only things that can be held; weapons go in the right hand only.
A weapon not used for 8 seconds is lowered out of sight (`putAwayAfter` in
js/config.js), and is back the moment you click or change to it.

## What's in the scene

- ~100 × 100 m of rolling terrain
- A winding dirt road (4–5 m wide) with cart-wheel ruts, plus narrower
  branch tracks to the pond, barn, chapel, woodcutter camp and standing stones
- 5 timber-framed houses, a stone chapel with bell tower and graveyard,
  a barn, and a market stall
- Denser pine/broadleaf forest, fences, rocks, bushes, grass tufts
- Landmarks to walk to: ruined tower, standing stones, wheat field with
  scarecrow, woodcutter camp with campfire, pond with dock and rowboat
- A well, hay cart, barrels, crates, firewood, a signpost
- Your horse and covered wagon, on the road ahead of the spawn. Walk up
  to it and press **E** to take the bench: W to go (it walks, then
  trots), S to stop and back up, A/D to turn, Shift to go faster, E to
  get down. Left alone, the horse grazes and wanders a little. After
  dark your lantern, if you have it with you, hangs on the wagon's hook.
- Full daylight cycle (10 min/day by default): bleak grey dawn/dusk, moody
  afternoon, dusk, a near-black night; lanterns, lit windows and
  the campfire take over after dark. Starts at 16:12.
- Command palette (Enter): `time dawn/dusk/night/21:30`, `wait 3`,
  `time stop/go/fast`, `weather sunny/fog/rain`, `fullscreen`,
  `teleport chapel/camp/tower/...`, resolution
- Weather: sunny (the default; cold and clear, you see for kilometres),
  fog (grey, about 120 m of sight) and rain (fog plus rain and its
  sound, and splashes where it lands). It only changes when you ask, and blends over a few
  seconds. `&weather=rain` in the address starts with it.
Deliberately **not** in yet: NPCs, dialogue, inventory, quests,
weather that changes by itself, saving — per the design guide. (Day/night was added early
purely to judge the look at different hours.)

## How the look works

- **Pixels.** The scene is drawn at about 240 lines, then enlarged by a
  whole number of screen pixels, so every game pixel is a hard square.
  No smoothing anywhere. Because the factor is whole, the real line
  count depends on the window: on a 720-pixel-high window, 360 and 480
  come out the same.
- **Colour.** One last pass tints, darkens the corners, dithers and
  reduces the number of colours, on the same pixel grid.
- **Textures** are generated in `js/textures.js` from a few short colour
  ramps, at 32 pixels per metre. They are laid out in metres and never
  stretched, so pixels are the same size on every surface.
- **Models** keep the silhouette in geometry and paint the rest: barrel
  hoops, crate battens, wheel spokes and stacked logs are textures. A
  house is about 430 triangles, a pine 80, a barrel 33.
- **Ground.** Roads, mud and soft shadows are painted into one map that
  the terrain shader reads. Nothing is laid on top of the terrain, so
  nothing flickers against it.

- **Items.** Everything that can be carried is in `js/items.js`
  (`Game.defineItem`): its name, how many go in a stack (10 unless it
  says), and a small model, of which its picture in the pack is taken.
  What the player has is in `js/inventory.js`; a map can say what they
  start with (`inventory`, docs/map-format.md). Not kept between visits yet.
- **Held items.** An item with a `build` can be held, in either hand or,
  if `primary`, only the right one. With `putAway` it is lowered when not
  in use; without, it is always in view. All
  are drawn by `js/held.js` in the same way: a plain block forearm and
  fist from the bottom corner, plus the item. With a `weapon` and a
  `swing` it can be swung. A blow finds what it lands on
  (`Game.held.landed`), but does no harm yet. See one alone at
  `dev/model-lab.html?model=held-club`.
- **Time.** `js/time.js` is the one clock: days, hours, and the seconds
  every animation runs on. Pausing stops the clock, so it stops the
  world. `Game.time.at(18, fn)` runs something every day at that hour.
- **Sound.** Also generated, at 11 kHz and 8 bits, so there are no audio
  files. Footsteps change with the ground; wind, the campfire and the
  pond loop; crows call by day and an owl by night; the chapel bell
  rings at 6:00, 12:00 and 18:00.

## Speed

The world is meant to become very large, so speed is tested on maps much
bigger and denser than the real one (`dev/test-maps.js`), always in
clear weather. Open `dev/speed.html` to walk through them, or run

```sh
node dev/speed-run.mjs
```

A map passes when no frame takes over 8 ms. Results so far are in
`docs/speed.md`.

## Project structure

```
index.html           the game
editor.html          the world editor (needs dev/serve.py; docs/editor.md)
model-editor.html    the model editor: shape and paint any model (docs/model-editor.md)
village-editor.html  the older editor of the prototype village
css/                 style.css (game), world-editor.css, editor.css (village editor)
js/config.js         tuning knobs: speeds, weather, resolution, colour
js/core.js           seeded random numbers, small maths helpers
js/render.js         material shader, low-res screen, final colour pass
js/textures.js       every texture, and the colour ramps
js/builder.js        mesh builder the models are written with
js/models/           one file per model or family; kit.js has shared roofs,
                       windows and doors; registry.js has defineModel
js/world/land.js     the open map as data: heights, roads, woods, by 64 m squares
js/world/core.js     keeps the world around the player: what exists at which distance
js/world/jobs.js     building in small slices, a little every frame
js/world/ground.js   terrain, coarser with distance; painted roads, mud and shadows
js/world/scenery.js  placed objects merged into few meshes; simple versions for afar
js/world/trees.js    trees of woods: models up close, flat pictures from afar
js/world/plants.js   grass, reeds and other flat plants
js/world/sky.js      clouds, moon, stars, crows
js/world/effects.js  smoke, fire, lamplight, boats
js/maps/prototype/   the bundled map and its village (see docs/map-format.md)
js/ui.js             pixel font and on-screen messages
js/debug.js          debug mode and its readout (O or F3)
js/sound.js          every sound, generated at 11 kHz / 8 bits; ambience
js/items.js          everything that can be carried, and its picture
js/inventory.js      what the player carries: slots, stacks, hands
js/inventory-ui.js   the open pack, and the quick access wheel
js/drops.js          bags dropped on the ground, and taking them
js/held.js           what the player holds: arms, hands, items, swings
js/rig.js            models with moving parts, and animation helpers
js/models/walls.js   a town's wall: runs of it, its towers, its open gates
js/models/town.js, quarter.js, market.js, street.js   a town's houses; its church, keep,
                     rows, warehouses, trades; its stalls and lamps; what else stands about
js/models/horse.js   the cart horse and its gaits (a rig)
js/models/wagon.js   the wagon: wheels, turning front axle, shafts (a rig)
js/wagon.js          driving the wagon; the horse left to itself
js/player.js         first-person controls, collision, touch
js/weather.js        weather: sight distance, light, clouds, rain
js/time.js           time of day: sky, fog and light colours
js/palette.js        command palette (Enter)
js/main.js           start-up and game loop
js/editor/           the world editor: files and undo, ground and trees, roads, water and things, notes, map view, 3D view
js/editor.js         the village editor (automation: docs/village-editor-api.md)
js/model-editor.js   the model editor
js/models/wild.js    bushes, stones, dead wood and small plants for forest, plains and mountains (not on any map yet: only the model editor and the lab load it)
js/models/edited.js  loads the models saved by the model editor (js/models/edited/)
js/ways.js           the net of paths villagers walk, and the way from A to B
js/villagers.js      people with a home: their day, talking, noticing you
js/guards.js         the town watch: posts at the gates, patrols with lanterns
js/voice.js          what they say: phrases in a made-up language, synthesised
dev/model-lab.html   one model, or every texture, on its own
dev/test-village.js  the walled town (index.html?map=test-village)
dev/speed.html       very large test maps, to walk in or to time
dev/serve.py         the local helper: serves the game, saves the editors' maps and models
dev/speed-run.mjs    times all of them from the command line
lib/three.min.js     Three.js r158 (vendored, MIT)
```

## World editor

The real map of the game is `js/maps/world/`: 8 × 8 km, shaped in
**`editor.html`**. Start the local helper, then open the editor:

```bash
python3 dev/serve.py
```

and go to <http://localhost:8123/editor.html>. It saves straight into the
project, and picks up changes made by others (Claude) on its own.

- **Map view** and **3D view** (Tab): a relief map with contour lines,
  or the world as the game draws it, from a bird's eye down to the
  ground. Every tool works in both.
- **Ground brushes:** Raise, Lower, Smooth, Flatten, Mountain. `[` `]`
  size, a strength slider. Red on the map: too steep to walk up or drive
  (38°), for natural walls and the edge of the world; bare rock in the game.
- **Trees:** Forest, Thick forest and Clear brushes, with any mix of pine,
  broadleaf, alder, dead trees and bushes.
- **Roads, rivers and lakes** of any shape; rivers and lakes dig their
  own beds. **Objects** (buildings, props, single trees) and **people**
  (farmers who wander near their spot and look at you; js/people.js).
- **Notes:** draw around an area or click a spot, and write. Yours are
  yellow, Claude's blue; ask Claude in the chat to act on them.
- **Undo / Redo** (Ctrl/Cmd+Z, Ctrl/Cmd+Shift+Z) for everything.
- **Start** (G) sets where the game starts; **Play** (P) opens this map
  in a new tab, from there.

All of it, and how Claude works with it, is in `docs/editor.md`.

## Model editor

**`model-editor.html`** opens any model of the game (the villagers, the
horse, the houses...), and lets you shape it polygon by polygon, paint
its textures (brush, line, rectangle, fill, shade, on the model or on
a picture you can turn and zoom) and place them, with left and right
mirrored. The side panels can be dragged wider or narrower. Saving writes
`js/models/edited/<name>.js`, which the game, the lab and the world
editor then use in place of the model made by code; moving models keep
their animation. Open it through the local helper
(<http://localhost:8123/model-editor.html>) and it saves straight into
the project; opened as a plain file, it asks once for the folder
`js/models/edited`. Everything is in `docs/model-editor.md`, and under
its Help (the ⋯ menu, or the ? key).

## Village editor

Open **`village-editor.html`** to edit the prototype village. Every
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

- `js/config.js` — walk/run speed, eye height, starting weather, grass and tree
  counts, resolution, and the picture itself: `colorLevels`,
  `ditherAmount`, `saturation`, `contrast`, `vignette`, `vertexSnap`.
- `js/textures.js` — `RAMPS` at the top holds every colour in the world.
- `js/time.js` — sky, fog and light for each time of day.
- `js/weather.js` — sight distance, sunlight and sky for each weather.
- In game: `1/2/3` for resolution, `weather ...` in the palette, so
  you can A/B the look while standing in the world.
- `js/world/core.js` — `heightAt()` shapes the terrain, `roadX()`
  curves the road. Placement lives in the map data / editor; each
  object's `seed` makes its variation identical on every load.
- Screenshot presets: open `index.html?view=village` (also `spawn`,
  `pond`, `forest`, `chapel`, `camp`, `tower`, `field`) to start
  immediately from a fixed viewpoint, and add `&time=21.5` to freeze
  the clock at that hour.

## Dev: model lab

`dev/model-lab.html?model=pine` shows one model on its own, drawn as in
the game, with its triangle count. `?model=textures` shows every texture.
`?model=rig-horse` and `?model=rig-wagon` show models with moving
parts, posed by their own code; see `docs/rigs.md`.

In the lab, drag to turn the view, use the wheel (or pinch) to zoom,
and right-drag (or Shift-drag) to move it. The model's name (or M) opens
the list of models. **Menu** (or H), or its keys, stop
the spinning (Space), pause the animation (K) and step it one frame at
a time (`,` and `.`). R resets the view. **Copy view link** (C) copies
a link that opens exactly the current view, paused moment included,
which makes it easy to report a problem precisely. For the horse and
the wagon, a second row of buttons (or keys 1–6, G, X, U, O, L) sets the
pace without reloading: stand, back, walk, slow trot, trot, fast trot.
It can also graze, go round a circle, or run in slow motion. **Hit**
(X, horse only) shows how the horse reacts to a blow, from the left
and then the right; **Rear up** (U) has it rise on its hind legs and
scream. The game doesn't use either yet. The pace
eases from one to the next, so the change of gait shows too.

| Option | Effect |
|---|---|
| `&count=3` | several random variants in a row |
| `&angle=0.7` | fixed camera instead of orbiting |
| `&zoom=0.5` `&up=0.6` | closer, higher |
| `&lines=480` | finer picture, to check joints and gaps |
| `&up=0.3` `&zoom=1` `&target=x,y,z` | camera height, distance, and a shift of where it looks |
| `&still` | start without spinning |
| `&speed=1.2` | rigs: walk at that many m/s (the horse trots from 2.7) |
| `&circle=8` | rigs: go round a circle, the camera along (else on the spot) |
| `&phase=0.3` | rigs: stop the stride at that point of the cycle |
| `&slow=0.25` | rigs: slow motion |
| `&graze=1` `&look=0.5` `&steer=0.4` | horse head down / turned; wagon front axle turned |

To add a model, call `Game.defineModel` in a file under `js/models/` and
list the file in `index.html`, `editor.html` and `dev/model-lab.html`.
It then appears in the editor.

Buildings are old, filthy and out of true. `kit.lean` puts the whole
frame out of plumb, `sag` in `kit.roof` lets the roof down, `b.grime`
darkens towards the ground, `b.shade` makes one sootier than the next,
and `kit.weather` lays fallen daub and filth over a wall.
`site.light` and `site.emit` with `night: true` burn only after dark:
`kit.torch` and `kit.brazier` are ready made.
