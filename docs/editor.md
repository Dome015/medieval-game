# The world editor

`editor.html` shapes the world map (`js/maps/world/`), and is where the
person making the map and Claude leave each other notes.

## Starting it

```bash
python3 dev/serve.py
```

then open <http://localhost:8123/editor.html>. The helper saves your
edits straight into the project files and tells the editor when someone
else (Claude) changed them; it only listens on this computer. Opened as a
plain file, the editor still shows the map but can't save.

## Using it

- **Move around:** right or middle drag, or Space + drag. The wheel zooms.
- **Map view / 3D view** (Tab): the relief map, or the world as the game
  draws it. In 3D, right drag turns, middle drag or Space + drag moves, W A S D
  fly over the land, the wheel zooms from a bird's eye down to the ground.
- **Ground** (keys 2–6): Raise, Lower, Smooth, Flatten, Mountain. Hold the
  left button to use a brush. `[` and `]` change the brush size (4–600 m);
  the strength slider sets how fast it works. **Flatten** brings the ground
  to the height where the stroke starts; **Mountain** raises rugged ridges
  and peaks, bigger with a bigger brush. Steep ground is bare rock in the
  game.
- **Trees** (7–9): Forest, Thick forest, Clear. The sliders under them set
  the mix of kinds (pine, broadleaf, alder, dead, bush) the brush paints;
  any mix works, and each spot keeps the mix it was painted with.
- **Road** (R): click point by point, or drag; double-click or Enter ends,
  Backspace takes back a point, Esc stops. Road or track, and the width,
  in the panel. Click a road to pick it: drag its points, Alt-click one to
  remove it, change its kind or width, Del removes the road.
- **River** (V): drawn like a road, with a width. It flows from its
  higher end to its lower one, never uphill, and digs its own bed, cutting
  through any ground in the way.
- **Lake** (L): draw around it in one drag, or click point by point and
  press Enter (or click the first point). The water stands just below the
  lowest spot of its shore, and the bed is dug deeper towards the middle.
- **Object** (O): pick a building, prop or single tree from the list, and
  click to place it. Click one to pick it; drag to move, Q / E turn it,
  Del removes it.
- **Person** (N): puts down a farmer, with a name. In the game he
  wanders about near that spot and looks at you as you come by.
- **Cart** (C): puts down a horse and cart you can drive (E, beside
  it, in the game). The line out of it is the horse, the way it faces;
  Q E turn it, Del removes it.
- **In the game**: you can't walk up past 38°, nor drive the cart; you
  wade into lakes and rivers, slower as it gets deeper, but can't go in
  past 1.1 m.
- **Steep** (T) shows in red the ground too steep to walk up
  (`maxSlope` in `js/config.js`, 38°). Use it for natural walls and the
  edge of the world.
- **Undo / Redo:** Ctrl/Cmd+Z, Ctrl/Cmd+Shift+Z (or Ctrl+Y), or the buttons. One
  history for everything: ground, trees, roads, water, objects, people and
  notes (a deleted note comes back too). A lake or river and the bed it dug
  are one step.
- **Start** (G): click where the game starts; drag from there the way to face.
- **Play** (P) saves, then opens the game on this map, from its start, in a new tab
  (`index.html?map=world`).
- Contour lines every 10 m, stronger every 50 m; grid lines every 1 km,
  and every 100 m close up.

Everything saves by itself a moment after you stop.

## Notes

Pick **Note**, then draw around an area or click a spot, and write. The
right panel lists the open notes; click one to read and answer it. **Done**
puts a note away (the **All** filter shows it again).

Yellow notes are yours, blue ones Claude's. Ask Claude in the chat to act
on them, for example "do what the open notes say", and it answers in the
note's conversation. Notes are only in the editor: the game never loads
them.

They are kept in `js/maps/world/notes.json`:

```json
{ "notes": [ {
  "id": "n3", "by": "you", "status": "open",
  "area": { "points": [[-1700, -1600], [-200, -1700], [-100, -900]] },
  "thread": [ { "by": "you", "at": "2026-12-16T10:00:00Z", "text": "A lake here" } ]
} ] }
```

- `by` — `"you"` or `"claude"`; also on each message.
- `status` — `"open"` or `"done"`.
- `area` — an outline, `{ "points": [[x, z], ...] }`, or a spot,
  `{ "x", "z", "radius" }`, in metres.

Claude edits this file directly; the editor picks changes up within a
couple of seconds.

## For Claude: changing the map

The ground is in region files (format 3, `docs/map-format.md`). The
simplest way to change it is the editor itself, in a headless browser,
through `window.__editor` (ready when `window.__editorReady` is true). It
saves through the helper like the mouse does, so the person sees the
change appear.

```js
__editor.stroke("mountain", [[-1500, -1200], [-700, -1250]], { size: 350, strength: 1, seconds: 2 })
__editor.stroke("flatten", [[850, 650]], { size: 120, target: 40 })  // tools: raise lower smooth flatten mountain
__editor.heightAt(850, 650)
await __editor.save()                       // or wait: it saves by itself
__editor.notes()                            // every note, as data
__editor.addNote({ x: 850, z: 650, radius: 200 }, "Flattened this hill for the village", "claude")
__editor.reply("n3", "Done: the lake is 6 m deep", "claude")
__editor.setStatus("n3", "done")
__editor.view(850, 650, 0.6)                // look somewhere (pixels a metre), then take a screenshot
__editor.undo(); __editor.redo(); __editor.fit()
__editor.look3d(850, 650, 400, 0.5, 0.6)     // 3D: target x, z, distance, turn, tilt
__editor.mode("map")                        // back to the flat map

// Trees: forest, thick or clear, along points; any mix of kinds.
__editor.paintTrees("forest", [[300, 200], [420, 260]], { size: 120, mix: { pine: 0.6, broadleaf: 0.4 } })
__editor.densityAt(300, 200)                // trees per 100 m2 (forest about 7, thick 18)
// Roads, water, things: each returns what it made, with its id.
__editor.addRoad([[0, 0], [200, 40], [400, 20]], "road", 4)   // or "track", 2.2
__editor.addRiver([[900, -600], [700, -200], [600, 100]], 10)
__editor.addLake([[100, 300], [180, 280], [200, 360], [120, 390]])   // level found by itself
__editor.addObject("house", 120, 40, 0.3)   // type (see __editor.models()), x, z, turn
__editor.addPerson(130, 50, "Old Miller")
__editor.addCart(140, 50, 0)                // x, z, turn (0: the horse to the south)
__editor.setStart(0, 0, 0)                  // x, z, way to face (0: north)
__editor.edit("o3", { x: 125, rotY: 1.2 }); __editor.remove("r2")
__editor.content()                          // paths, waters, objects, people, wagons, mixes
```
