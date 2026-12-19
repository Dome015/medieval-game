# Map format

A **map** is a large stretch of land: a coarse height grid, plus a list
of **locations** and where they lie. A **location** is one hand-made
place, such as a village, with everything in it. All numbers are metres;
angles are radians.

```
js/maps/prototype/map.js       Game.defineMap("prototype", {...})
js/maps/prototype/village.js   Game.defineLocation("prototype", "village", {...})
```

They are script files holding plain JSON, so the game also runs from
`file://`. Add a new file's `<script>` tag to `index.html`,
`editor.html` and `dev/model-lab.html`.

The game sorts everything into squares of 64 m and only builds the ones
near the player (`js/world/core.js`). You never deal with squares.

## Map

```json
{
  "version": 2,
  "name": "prototype",
  "start": "village",
  "limits": [-47.5, -47.5, 47.5, 47.5],
  "locations": [ { "id": "village", "x": 0, "z": 0 } ],
  "ground": { "x": -192, "z": -192, "cell": 8, "across": 49, "down": 49,
              "step": 0.01, "data": "…" }
}
```

- `name` — the same as in `defineMap`. Open it with `index.html?map=name`.
- `start` — the location whose spawn the game starts at. A map may have
  its own `spawn` instead.
- `limits` — optional: how far the player can go, as
  `[west, north, east, south]`. Without it, the edge of the ground.
- `locations` — each `id` with its place on the map. Everything inside
  a location counts from that point, so moving it moves the lot.
- `ground` — heights of the whole map, usually 8 m apart.
- A map may also have `paths`, `waters`, `woods`, `paint`, `plants`,
  `birds`, `slowAreas`, `wagons` and `objects`, for what lies between
  locations.

### Ground

`across` × `down` heights, `cell` metres apart, starting at `x`, `z`
(the north-west corner), row by row. `data` holds whole numbers of
`step` metres as 16-bit integers in base64 (`Game.packHeights`). The
game draws smooth curves through them.

## Location

```json
{
  "version": 2,
  "name": "The Road to the Village",
  "spawn": { "x": 4.45, "z": 40, "yaw": 0 },
  "objects": [
    { "id": "house-1", "type": "house", "x": -10.5, "z": -25,
      "rotY": 0.55, "scale": 1, "seed": 123456789,
      "params": { "w": 6, "d": 5, "wallH": 3, "roofH": 2.4,
                  "roof": "thatch", "lit": true } }
  ],
  "paths": [ { "kind": "track", "width": 2.2, "points": [[3.39, 9], [8, 7.5], [11.2, 5.2]] } ],
  "waters": [ { "x": 17, "z": 4, "radius": 5.5, "y": -0.16 } ],
  "woods": [ { "x": 90, "z": 0, "radius": 60, "density": 4, "mix": { "pine": 3, "broadleaf": 1 } } ],
  "ground": { "cell": 1, "…": "…" }
}
```

- `spawn` — where you arrive; `yaw` 0 faces north.
- `objects` — everything placed by hand:
  - `id` — unique within the location, stable across edits.
  - `type` — a model from `js/models/`.
  - `x`, `z`, `rotY`, `scale` (0.1–5). Height comes from the ground.
  - `seed` — this object's variation. Same seed, same look, anywhere.
  - `params` — the model's options; defaults are in its file.
- `paths` — painted on the ground along a smooth line through `points`.
  `kind` is `"track"` (trodden earth) or `"road"` (broad, with two cart
  ruts). `width` in metres.
- `waters` — round ponds and lakes with their surface at height `y`.
  The ground has to dip below it.
- `woods` — an area filled with trees: a circle (`x`, `z`, `radius`) or
  a polygon (`points`).
  - `density` — trees per 100 m²: 1 is thin, 4 an ordinary wood, 10
    thick, 20 barely walkable.
  - `mix` — tree types and their shares: `pine`, `broadleaf`, `alder`,
    `deadTree`, `bush`.
  - `edge` — metres over which it thins out (default 6).
  - `gaps` — clearings: `[{ x, z, radius }]`.
  - `seed` — another seed, another arrangement.
  - Trees keep off roads, water and buildings by themselves.
- `paint` — bare patches: `kind` `"dirt"`, `"mud"` or `"shade"`, with
  `x`, `z`, half sizes `hw`, `hd`, `rotY`, `soft` (rim in metres),
  `strength` (0–1) and `round`.
- `plants` — flat plants one by one: `{ kind, at: [[x, z, size], …] }`.
  Kinds: `reeds`, `fern`, `weeds`, `tuft`, `strawTuft`; or a single tree
  or bush: `pine`, `broadleaf`, `alder`, `deadTree`, `bush`. Ordinary
  grass needs no data; it grows wherever the ground is free.
- `birds` — circling crows: `x`, `z`, `count`, `radius`, `height`.
- `wagons` — horse and wagon teams the player can drive: `x`, `z` (the
  middle of the wagon) and `rotY` (0 faces +z, like objects). A map
  may have them too.
- `slowAreas` — circles where walking is slower: `x`, `z`, `radius`, and
  `factor` (0.55 = wading). Slow ground is always marked like this,
  never guessed from the terrain.
- `ground` — optional fine heights, usually 1 m apart, **added to** the
  map's. Bring them to 0 at the rim so the location blends in.

## Format 3: the world map

`js/maps/world/` is made with `editor.html` (`docs/editor.md`). It is
8 × 8 km, centred on 0, 0, and keeps its ground in regions of 1 km, each
in a file of its own:

```
js/maps/world/map.js              Game.defineMap("world", {...})
js/maps/world/regions/3_2.js      Game.defineRegion("world", "3_2", {...})
js/maps/world/notes.json          notes, for the editor only
```

```json
{ "version": 3, "name": "world", "size": 8192, "cell": 4, "region": 1024,
  "step": 0.05, "spawn": { "x": 0, "z": 0, "yaw": 0 },
  "regions": ["3_2", "3_3"], "paths": [], "waters": [], "objects": [],
  "people": [], "mixes": [{ "pine": 1 }] }
```

- `size` — metres across; the map runs from `-size/2` to `size/2`.
- `cell` — metres between heights (4).
- `region` — metres across a region (1024, so 256 × 256 heights each).
- `step` — heights are whole numbers of this many metres.
- `regions` — the regions that have a file, as `"i_j"`: column `i` from
  the west, row `j` from the north, both from 0. A region without a file
  is flat at height 0.
- A region holds `heights`: its 256 × 256 heights, row by row, as 16-bit
  integers in base64. Where trees were painted it also holds `forest`
  (trees per 100 m² in tenths, a byte per cell) and `mix` (a byte per cell:
  which of `mixes` grows there), both in base64.
- `mixes` — the mixes of tree kinds the forest brushes painted, e.g.
  `{ "pine": 0.6, "broadleaf": 0.4 }`; the first is plain pine.
- `waters` — besides round ponds, lakes `{ "id", "kind": "lake",
  "points": [[x, z], ...], "y" }` (`y`: the water level) and rivers
  `{ "id", "kind": "river", "points", "width", "levels" }` (a water level
  for every point; between points it runs along a smooth curve).
  Every shore is dressed by itself, from the water's outline (js/world/
  land.js, `addBanks`): a band of wet mud at the waterline, stretches of
  gravel, reeds in the shallows, weeds, stones, now and then a washed-up
  log or a bush. Nothing of it is saved; it follows the water when it
  changes.
- `paths` — `{ "id", "kind": "road" | "track", "width", "points" }`.
- `objects` — as above, with an `id` like `"o3"`. A `bridge` (params
  `length`, `width`, `rise`) runs along its own z, its middle over the
  water and its ends on the banks: its deck is what you, carts and
  people stand on there (`Game.world.standAt`), instead of wading.
  A `field` has params `w`, `d` (metres), `crop` (`"wheat"`, `"stubble"`
  or `"ploughed"`), `scarecrow` and `stacks` (haystacks, 0-3): lay them
  side by side, fenced, as farmland.
- `wagons` — `{ "id", "x", "z", "rotY" }`, as above, with an `id` like
  `"c1"`: the carts (horse and wagon) the editor's Cart tool put down.
- `people` — `{ "id", "x", "z", "rotY", "name", "kind" }`: people in the
  world (js/people.js). `kind` is the rig: `"farmer"` (the default), or
  any other rig with a walker (`"peasant1"` to `"peasant10"`, when the
  page loads js/models/peasant.js). He wanders within about 9 m of his
  spot, stops, hoes the ground now and then (the farmer only), and turns his head to look at you when you are
  within 11 m and in front of him. You can't walk through him; he stops
  when you are in his way.

The game joins the regions into one height grid when it opens the map
(`Game.joinRegions`), and draws smooth curves through it. `index.html`
plays it (it is the default map; `?map=world` says so outright);
`&at=x,z` starts at a spot. Other maps: `index.html?map=prototype`, or a
test map's name.

## Older files

Version 1 had no ground, water, main road or `kind`; those were built
into the engine. `Game.upgradeLocation` fills them in from the bundled
village, so old editor saves still open.
