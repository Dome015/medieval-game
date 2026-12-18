# Model editor

`model-editor.html` edits models by hand: their shape, polygon by
polygon, and their textures, pixel by pixel. Every model of the game
starts as code (`js/models/*.js`); the editor opens one by building it
and keeping what came out, and saves that as a plain data file that the
game loads **instead of** the code's version.

```bash
python3 dev/serve.py
```

then open <http://localhost:8123/model-editor.html>. Saving then writes
straight into the project. Opened as a plain file (double-click), it
works the same, but the first save asks for the folder
`js/models/edited` (Chrome and Edge; other browsers download the file,
which you put there yourself and add to `list.js`).

Help (the ⋯ menu, or the ? key) lists every tool and key. ◧ and ◨ hide the side panels, and every section folds at its title.
Drag the edge between the view and a side panel to size it; ⤢ above the
picture (or double-clicking the right edge) makes the picture panel
large for painting and back. Widths are remembered.

## What is saved, and where

```
js/models/edited/list.js     the names of the saved models: Game.editedList
js/models/edited/<name>.js   one model: Game.defineEdited({...})
js/models/edited.js          loads them, after every other model
```

Each file holds the model's parts, their points and triangles (with
their texture, texture placing and baked shading), and the pixels of
every texture that was painted or made in the editor. A texture of the
game left as it was is only named, and the game keeps making it from
code. The layout is described at the top of `js/models/edited.js`.

- A **moving model** (a rig: the farmer, the villagers, the horse, the
  wagon) keeps its parts' names and pivots, so its animation code still
  moves it. Don't rename or delete those parts: delete their faces.
  New parts can be added; they hang from the part that was current.
- A **placed model** (houses, props, trees) keeps what its code adds
  besides its shape: lights, smoke, boats, colliders, ground marks.
- A model's parameters (a house's size, a tree's kind) are fixed at the
  ones it was opened with: the saved version is one shape.
- **Save as…** makes a new model under another name. It moves like the
  one it was made from, but nothing in the game uses it until a map or
  the code places it.
- To go back to the code's version, delete the file and its name in
  `list.js`.

The code's version is still in `js/models/`: changing that code does
not change a saved model (except its unchanged textures, which come
from the code).

## Textures

Painting a texture changes it on every model that uses it. The editor
finds which ones those are (⇄ in the texture list, and the note under
the picture). **Own copy** gives the model a texture of its own. The
game holds at most 256 textures (it picks each with one byte; see the
atlas in `js/builder.js`), and about 230 are in use, so copy only when
you need to.

The picture panel paints with Brush, Line, Rect, Fill, Replace (one
colour everywhere in the picture), Shade and Rough (the colour with a
little random light and dark). Mirror works from the picture too: the
editor finds the face under the pixel and paints the matching spot on
the other side. ⟲ ⟳ ⇋ turn and mirror the picture **as shown only**:
the texture and its placing don't change. Each texture starts turned so
that up on the model is up in the picture; turns you make are kept in
the browser (`localStorage` `modelEditor.orient`).

## For Claude

- After a model is saved, check it in the lab, at full resolution and
  from every side, as for any model: `dev/model-lab.html?model=rig-peasant1&full=1`.
- The editor's state is on `Game.modelEditor` in the page (`S`, `open`,
  `toData`, `fileText`; `_tex` has the picture panel's view and its
  pixel <-> panel conversions, for tests).
- An edited model wins over the code: when changing a model's code,
  check `js/models/edited/list.js` first, or the change won't show.
