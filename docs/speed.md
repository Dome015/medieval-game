# Speed

Times from `node dev/speed-run.mjs`, in milliseconds per frame, on an
Apple M2 at 1280 × 720, in clear weather. The target is **no frame over
8 ms**. "arrive" is turning up somewhere out of nowhere; it is not
counted, and at a map's first stop the land is already there.

`node dev/speed-run.mjs --quick [map]` is a short look for checking other
work as it goes: it only fails on frames past 16 ms.

## Plan

1. ~~Test maps and speed run~~
2. ~~Map format with locations; the village moved over~~
3. ~~Detail by distance, merged scenery, building land in small slices~~
4. Weather
5. Moving creatures
6. Editor: terrain, roads, world map, then the rest

## Now (after step 3, and the atlas)

Worst frame per map, in ms, from one run of all maps with nothing else
drawing on the machine. Every stretch is played three times and the
middle time of each frame counts.

| Map | Before step 3 | After step 3 | Now | Draws now | |
|---|---|---|---|---|---|
| prototype | 12.6 | 4.2 | 3.3 | 190 | pass |
| test-village | | | 7.3 | 222-328 | pass (45 people, one draw each: `Game.meltRigs`; since then grown to 520 houses and 162 people: worst 8-15 ms, 330-430 draws, `--quick` only; the first look round after loading has a frame or two of 16-20 ms, gone the second time) |
| test-wide | 151 | 5.2 | 7.4 | 318-506 | on the line: one run passed, one had 3 of 2,610 frames over (8.2) |
| test-forest | 1,918 | 6.6 | 9.6 | 281-479 | **fail**: 6 of 4,350 frames over, at the forest edge |
| test-town | 19.3 | 7.9 | 7.6 | 161-189 | pass |
| test-crowd | 10.2 | 7.7 | 8.4 | 125-135 | **fail**: 1 of 1,740 frames over |
| test-everything | 1,676 | 11.9 | 8.4 | 312-532 | **fail**: 1 of 3,480 frames over (was 37) |

Average frames are 2-5 ms everywhere. The worst frames move by a few
ms between runs of the same code: a browser drawing in another window,
or any busy program, is enough to fail a map. Close them first.

### Hitches while walking (22 December 2026)

A speed run draws everything many times over, so it misses what costs
only once. On a first visit, with no shader kept by the system, a walk
through the village froze for 50-77 ms once or twice in 25 s; now no
frame takes over 20 ms at 60 a second. What did it:

- Every shader, plants and held things included, is drawn once before
  play (`screen.prime`, `warmUp`), into the same kind of picture as in
  play (`Game.frameTarget`): the card prepares a material for each kind.
  **A new kind of material has to be added there too.**
- All people share one shader, whatever number of parts they have.
- Someone far off who comes into the picture waits their turn to be
  posed: a quick look round took up to 5 ms for it, now 1.5. Past 70 m
  people are posed every fourth animation frame.
- `tex` is four bytes a corner, people's parts are placed only when
  posed, and the page enlarges the picture (`createScreen(canvas,
  true)`), the same to the pixel.

Drawing houses simplified from 90 m on instead of 150 m made no difference.
What is left are frames that build land while running (`HURRY`, 2.5 ms,
js/world/jobs.js). To measure, wait until the machine is quiet: a busy one
turned a pass on test-wide into 247 slow frames.

### The atlas

All textures sit in one picture (`Game.atlas`, js/builder.js). Merged
scenery draws a square in two to four calls (one side or both, things
in the wind, and far off windows and doors) instead of one per
texture, and a tree shape is one call instead of one per texture. New
models and textures no longer add draws.

On test-wide, looking round once everything is built:

| Stop | Draws before | Draws after | Sending draws (CPU) before | after |
|---|---|---|---|---|
| village | 518 | 302 | 0.9-1.1 ms | 0.5-1.0 ms |
| open country | 804 | 510 | 1.0-1.3 ms | 0.6 ms |
| wood | 835 | 501 | 1.4-1.9 ms | 0.7-1.0 ms |

Two things to keep: the shader reads nothing from the atlas table per
corner (an earlier try that did made dense forest 1-2 ms slower: forests
are mostly corners), and how far tree models reach is a uniform, so
the three wood densities share one shader instead of compiling two
more the first time one walks into a dense wood.

What is left, steady, on test-wide: the ground about 1 ms, tree models
0.6-1.5 ms in woods, tree pictures 0.3-0.9 ms.

## Starting point (after step 2)

Squares are built whole when the player gets near, every object is drawn
on its own, and beyond about 130–190 m there is only bare land.

```
prototype

stop                       arrive   look:avg  worst    run:avg  worst  slow frames   draws  triangles
start                         3.3      2.3    4.3        1.4   12.6        1/870     343     166971

left in memory after another round: 0 items
FAIL: 1 frames over 8 ms

test-wide

stop                       arrive   look:avg  worst    run:avg  worst  slow frames   draws  triangles
village                       8.8      7.7   10.1        6.7   64.9      115/870    1838     376848
open country                449.7      5.0   28.3        5.3  151.0        5/870    1434     335818
wood                        321.8      4.4    5.7        2.9   23.1        2/870    1009     323414

left in memory after another round: 0 items
FAIL: 122 frames over 8 ms

test-forest

stop                       arrive   look:avg  worst    run:avg  worst  slow frames   draws  triangles
thin                          6.1      3.8    6.3        3.1   60.8        2/870     768     320934
medium                      992.8     13.4   19.5       14.1  217.8      870/870    3019     431678
thick                      2468.3     34.6   45.9       37.3  797.0      870/870    7424     630534
packed                     4934.0     80.5  186.8       76.9 1455.6      870/870   14575     964310
forest edge, looking in    2867.5     46.4 1917.6       53.6  988.6      869/870   13972     947678

left in memory after another round: 0 items
FAIL: 3481 frames over 8 ms

test-town

stop                       arrive   look:avg  worst    run:avg  worst  slow frames   draws  triangles
middle of town                7.2      6.4    8.9        3.2   16.1        7/870    1588     332399
outside, looking in         131.8      4.7    9.8       11.0   17.7      654/870    3171     429250

left in memory after another round: 0 items
FAIL: 661 frames over 8 ms

test-crowd

stop                       arrive   look:avg  worst    run:avg  worst  slow frames   draws  triangles
in the crowd                  6.5      3.4    6.0        2.3   10.2        2/870     407     495916
crowd ahead                  15.2      2.3    3.6        2.6    4.4        0/870     331     499578

left in memory after another round: 0 items
FAIL: 2 frames over 8 ms

test-everything

stop                       arrive   look:avg  worst    run:avg  worst  slow frames   draws  triangles
hilltop                       7.8      9.8   17.6       12.4  298.5      811/870    2864     622974
town                        535.6     12.4   19.3        6.2   39.1      187/870    2996     592863
packed forest              4678.7     79.2  108.6       93.5 1676.3      870/870   14931    1176466
forest edge                2437.2     58.9  822.6       66.7  226.4      870/870   14988    1166258

left in memory after another round: 0 items
FAIL: 2738 frames over 8 ms

6 of 6 maps failed
```

What it says:

- **Stutter**: entering a new row of squares takes 10–150 ms in ordinary
  land and up to 1.7 s in packed forest.
- **Dense places**: thick forest takes about 35 ms a frame and packed
  forest 80–95 ms. The cause is 7,000–15,000 separate draws, not the
  number of triangles.
- **Memory** stays level when places are visited again.

A trial of merging on this map, looking round in the forest:

| | Thick (10 per 100 m²) | Packed (20 per 100 m²) |
|---|---|---|
| As it is | 37.6 ms | 99.8 ms |
| One mesh per texture and square | 2.7 ms | 4.0 ms (worst 10.6) |
| Also flat trees past the nearest squares | not tried | 2.2 ms (worst 3.0) |
