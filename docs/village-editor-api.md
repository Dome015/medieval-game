# Editor automation API

`village-editor.html` (the older editor of the prototype village) exposes `window.__editor` once the first frame has rendered
(`window.__editorReady === true`). Everything the mouse can do is available
here, so maps can be built, inspected and saved by a script or an AI assistant
without clicking. The API works from DevTools, browser automation, or any
`<script>` that runs after the editor's own scripts.

The format written by the editor is documented in
[`map-format.md`](map-format.md). The editor and game run from `file://`, but
loading map JSON with `importMap()` needs no network either way.

## Conventions

- `x` / `z`: metres. `z` points south (towards the spawn at `z = 40`), `x`
  points east. Terrain height is automatic; never pass a `y`.
- `yaw` / `rotY`: radians, counter-clockwise around the vertical axis.
- `scale`: uniform multiplier, `0.1`–`5`.
- Points may be `[x, z]` arrays or `{ x, z }` objects anywhere a point is
  accepted.
- All getters return deep copies. Mutating a returned object does **not**
  change the map; call an update method instead.
- Calls that change the map push an undo step and autosave (debounced). Pass
  `{ pushUndo: false }` to `importMap` / `replaceMap` when loading a whole map
  from disk or restoring a snapshot.
- Errors throw with a readable message; use `validateMap()` first when the
  input comes from a file or another tool.

## Read

```js
__editor.getState()                 // counts, selection, camera, dirty flag
__editor.getMapData()               // full map as a plain object (copy)
__editor.exportMap(2)               // JSON string, 2-space indent (0 = compact)
__editor.listModelTypes()           // [{type,label,category,defaults,fields}]
__editor.listObjects("house")       // all objects, optionally filtered by type
__editor.getObject("house-1")       // one object or null
__editor.listPaths()                // paths with an added .index
__editor.getPath(0)                 // one path or null
__editor.getSpawn()                 // {x,z,yaw}
__editor.help()                     // one-screen cheat sheet
```

## Objects

```js
const house = __editor.addObject("house", -10.5, -25, {
  id: "house-1",              // optional; generated when omitted
  rotY: 0.55,
  scale: 1,
  seed: 123456789,
  params: { w: 7, d: 5.5, roof: "shingles", lit: true },
});

__editor.updateObject("house-1", { x: -9, z: -24, rotY: 0.7 });
__editor.updateObject("house-1", { type: "barn" }); // params reset to defaults
__editor.updateObject("house-1", { params: { lit: false } }); // merges params

const copy = __editor.duplicateObject("house-1", { dx: 8, dz: 2 });
__editor.removeObject(copy.id);      // true, or false when already gone
__editor.select("house-1");          // selects + refreshes the inspector
__editor.select(null);               // clear selection
```

`updateObject` patches only the fields you pass. Changing `type` rebuilds the
object and replaces `params` with the new model's defaults unless `params` is
also supplied. Object ids are immutable; duplicate + remove to "rename".

Model-specific `params` and defaults are discoverable at runtime:

```js
__editor.listModelTypes().find(m => m.type === "house").fields;
// [{key:"w",label:"Width",type:"number",min:4,max:10,step:0.5}, ...]
```

## Paths

```js
const { index, path } = __editor.addPath([[3.4, 9], [8, 7.5], [11.2, 5.2]], 2.2);

__editor.updatePath(index, { width: 2.8 });
__editor.updatePath(index, { points: [[3, 9], [8, 7], [12, 5]] });

const at = __editor.addPathPoint(index, [5, 8], 1); // insert before point 1
__editor.updatePathPoint(index, 1, [5.2, 8.1]);
__editor.removePathPoint(index, 1); // {removedPath:true} if fewer than 2 points remain
__editor.removePath(index);
```

Paths are smoothed with a Catmull-Rom spline in the game. A path has a
`kind`: `"track"` (the default) or `"road"`, which has cart ruts. The main
village road is an ordinary path of kind `"road"`.

## Spawn, name, map lifecycle

```js
__editor.setSpawn(4.45, 40, 0);
__editor.setMapName("Northern March");
__editor.newMap("Empty test map");   // empty map, default spawn, undoable
__editor.resetMap();                 // restore bundled prototype map, undoable

const original = __editor.getMapData();     // snapshot
__editor.importMap(myJson, { pushUndo: false });
__editor.importMap(original);               // undoable restore
```

`importMap` / `replaceMap` accept a JSON string or object, normalize and
validate every object/path, rebuild the scene, and return the applied map.
Invalid input throws before touching the current map. `validateMap(data)`
returns `{ok:true, summary}` or `{ok:false, error}` without applying anything:

```js
__editor.validateMap(myJson);
// { ok:true, summary:{ name, objects, paths, byType, spawn } }
```

## Camera and visual checks

```js
__editor.setCamera({ target: [-12.5, -30], yaw: 0.4, pitch: 0.6, dist: 35 });
__editor.focusObject("chapel-1", 26);
__editor.getState().camera; // {target:[x,z], yaw, pitch, dist, position}
```

`setCamera` accepts `target` as `[x,z]` or `{x,z}`. `yaw` orbits around the
target, `pitch` raises/lowers the camera, `dist` is in metres (4–70 via mouse,
clamped API input). Use this to frame a screenshot after edits.

## Save, load, playtest

```js
__editor.downloadMap();  // triggers a .json download, returns the file name
__editor.playtest();     // saves autosave, opens index.html?playtest=1
__editor.refresh();      // rebuild every object/path from the current data
```

The editor autosaves to `localStorage["ps1-editor-map"]`. Playtest reads that
autosave, so always playtest after changes (or save/export for a permanent
file). **Reset** in the editor restores the bundled map and overwrites the
autosave.

The editor edits one location, the village. To ship it, export it and paste
the JSON into the `Game.defineLocation("prototype", "village", …)` call in
`js/maps/prototype/village.js`.

## Typical AI edit loop

```js
// 1. inspect
const state = __editor.getState();
const snapshot = __editor.getMapData();

// 2. edit
const tree = __editor.addObject("pine", 12, 18, { rotY: 0.4, scale: 1.1 });
__editor.addPath([[12, 34], [14, 24], [13, 14]], 1.8);
__editor.setCamera({ target: [12, 20], yaw: 0.5, pitch: 0.7, dist: 30 });
__editor.refresh();

// 3. validate + export
__editor.validateMap(__editor.getMapData());
const json = __editor.exportMap(1);

// 4. test / ship
__editor.playtest();          // visual check in the game
// paste json into js/maps/prototype/village.js to ship it
```

If an edit is wrong, `__editor.undo()` reverts one step; `__editor.redo()`
reapplies it. `getState().dirty` is `true` while an autosave is pending.
