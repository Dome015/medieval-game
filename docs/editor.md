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
- **Tools** (left panel, keys 1–6): Note, Raise, Lower, Smooth, Flatten,
  Mountain. Hold the left button to use a brush. `[` and `]` change the
  brush size (4–600 m); the strength slider sets how fast it works.
- **Flatten** brings the ground to the height where the stroke starts.
- **Mountain** raises rugged ridges and peaks; a bigger brush makes
  bigger mountains.
- **Steep** (T) shows in red the ground too steep to walk up
  (`maxSlope` in `js/config.js`, 38°). Use it for natural walls and the
  edge of the world.
- **Undo / Redo:** Ctrl/Cmd+Z, Ctrl/Cmd+Shift+Z (or Ctrl+Y), or the buttons. One
  history for the ground and the notes: a deleted note comes back too.
- **Play here** (P) opens the game at the middle of the view.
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
```
