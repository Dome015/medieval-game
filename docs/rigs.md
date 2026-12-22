# Rigs and animation

Things that move (the horse, the wagon) are **rigs**: models made of
parts that turn about pivots. Like every model they are plain code
written with the mesh builder, and so is their motion. There are no
animation files: a pose function sets each part's angles every frame,
from a few numbers such as speed and stride phase.

```
js/rig.js            Game.defineRig, Game.buildRig, Game.anim helpers
js/models/horse.js   the horse rig, its gaits and its pose
js/models/wagon.js   the wagon rig and its pose
js/models/farmer.js  the farmer (Wat): his shape, pictures and motion
js/models/walker.js  Game.walker: standing, walking and running, shared by
                     anyone on two legs (the farmer, the twenty peasants)
js/wagon.js          moves both through the world; driving and wandering
```

## Defining a rig

```js
Game.defineRig("horse", {
  label: "Cart horse", labRadius: 5, labTargetY: 1.1,
  build: function (r) {
    r.part("body", null, [0, 1.12, 0], function (b) { /* builder calls */ });
    r.part("LF", "body", [0.165, 1.015, 0.5], function (b) { ... });
    r.part("LFlow", "LF", [0.165, 0.545, 0.5], function (b) { ... });
  },
});
```

- Everything is drawn in **rig space**, the whole rig standing still:
  ground at y = 0, front towards +z, its left at +x. Draw each part
  where it is in that pose; `buildRig` moves the geometry onto the
  part's pivot for you.
- `r.part(name, parent, pivot, draw)`: `pivot` is where the part turns,
  also in rig space. `parent` is another part, or `null`.
- `r.light(part, [x, y, z], options)` adds a lamp that moves with a part.
- Limbs and bodies are best grown with `b.loft(tex, rings, sides)`
  (js/builder.js): a tube through oval rings, each `{ at, w, h }`.

`Game.buildRig(type, seed)` returns `{ root, parts, rest, lights }`.
`root` goes in the scene; `parts.name` are THREE groups to turn.

Optional, for the model lab: `labSpeeds` (`[["Stand", 0], ["Walk", 1.3], ...]`,
its speed buttons and keys 1, 2, ...) and `labAct` (the label of the
button that is "Graze" for the horse, "Work" for the farmer).
`crease` (degrees) sets which edges stay hard under smooth lighting.

## Modelling without holes

People and animals bend, so their seams must not open. Rules:

- **One loft per limb, and one for the trunk.** Do not make a joint
  where two lofts "share" a ring: `b.loft` tilts each ring to follow
  its own path, so the two copies of the ring do not quite match and
  leave a slit. Run the whole limb (sleeve, forearm and hand, say)
  through one loft, and paint its picture along it: with `fit: true`
  the picture runs the length of the loft, so a painter can work out
  which ring a row of pixels falls on (see `ringAt` in
  js/models/farmer.js) and paint the sleeve, the cuff and the skin
  in their places.
- **Separate pieces start well inside what they join** (an arm deep in
  the trunk, a neck inside the head, a leg down inside the shoe),
  never flush with it.
- **Cap every loft end**, even ones meant to be hidden inside another
  piece (`start` / `end`, with the piece's own picture, `true`, never
  a dark one, which shows as a black spot): when the side count or a
  size changes, a hidden end can poke out, and a capped one is still
  a closed surface.
- **Paint thin things on** (belts, hems, garters, seams) rather than
  laying a second surface a few millimetres over the first: two
  surfaces that close flicker.
- **Look at it in the holes view**: `&holes` in the lab, or key V.
  The inside of every solid surface turns magenta, so any gap shows at
  once. Look from the front, back, sides, above and below, and fix
  every magenta spot that is not meant to be there (looking up into
  a skirt is fine).

Rigs are solid (`solid: false` in the definition turns it off), and so
is a model that sets `solid: true`: both sides are drawn, the inside
as the surface itself a little shaded. In the game, a slit that does
open when a limb bends shows cloth or hide, not the sky behind; and
the faces along an outline that the pixel snapping turns round look
like the rest of the surface (drawn flat dark, they gave every
outline a black rim).
This is only a safety net; still close the slits.

Rigs are also lit smoothly (`smooth: false` turns it off; a model can
ask with `smooth: true`): each corner takes the mean facing of the
faces that meet there, so light rolls round a limb, as on the
characters of the time, instead of breaking into flat panels with dark
bands along their edges. Faces more than about 50 degrees apart are
not averaged, so a hat's brim or a shoe's sole keeps its crease.
`crease: 35` in the definition makes that threshold lower: the edges
between the faces of a six- or eight-sided limb stay hard too, flat
planes as on the player's fist, which is the PS1 look of the farmer.

## Low-poly shapes: straight lines, no curves

The figures are low-poly: their outlines are straight runs between a
few corners, never curves. A profile is drawn as straight lines (brow
to nose tip, nose tip to chin, a flat jaw back to the neck) and each
line must stay straight from every side.

- **Rings on one line run straight.** A loft turns each ring to face
  the path between its neighbours' centres; if the centres wander (a
  chin ring set back from the one above), the rings tilt and a line
  meant to be straight bends, or a flat underside slopes. Keep the
  centres of a straight run on one line, and shape the outline with
  each ring's own width and depth (or its corners, `ring.pts`, see
  js/builder.js) instead.
- **A corner that should lie on a straight line goes on it**: work out
  its place from the two ends (see `onLine` in js/models/peasant.js)
  rather than picking a number by eye.
- **Light it flat**: `smooth: false` gives each face its own light, so
  the planes read as planes. Smooth light makes any few-sided shape look
  round.
- **Check the profile, not the front**: from the side (`&angle=1.571`)
  and three-quarters, at full resolution (`&full=1`), close
  (`&zoom=0.2` with `&target=`). Read the corner positions back as
  numbers when it has to be exact: the slope of each segment along a
  line should be the same.

A turnaround shows every side at once:
`dev/model-lab.html?model=rig-peasant1&full=1&zoom=0.2&up=0&target=0,0.64,0&turn=0,0.785,1.571,2.356,3.142,-1.571&ups=0,-0.6`
(`turn` the camera angles, `ups` one row per camera height). To compare
several models, `dev/gallery.html?models=rig-peasant1-10&full=1` stacks
one lab per model, with the same options.

A model can also be shaped by hand in the model editor
(`model-editor.html`, docs/model-editor.md): its Flat view and
Flatten X / Y / Z line corners up exactly. A model saved there is
loaded **instead of** its code (js/models/edited/): check
`js/models/edited/list.js` before changing a model's code.

## The animation format

There are no animation files or keyframe tracks to load: every animated
thing is three functions in its model file, named after it.

```js
const s = Game.horseState();        // or Game.farmerState()
// every frame:
s.speed = 1.3;                       // the owner sets what it wants...
const landed = Game.horseStep(s, dt); // ...step moves time on...
Game.horsePose(rig, s);              // ...and pose sets the parts.
```

- **State** is a plain object. Some fields are *inputs*, set by
  whoever drives the rig (the game, the lab): speed, what it should be
  doing (grazing, working), where to look. The rest is *its own*:
  stride phase, how far into a stroke or a rear, eased values. Keep it
  plain numbers, so a state can be copied or saved.
- **Step** (`state, dt`) moves the state on by `dt` seconds: advances
  phases, eases towards the inputs, starts and ends actions. It returns
  events the owner may want, such as feet that just landed (for
  footfall sounds). It never touches the rig.
- **Pose** (`rig, state`) sets the parts' rotations and positions from
  the state alone. It keeps no memory between frames, so the same
  state always gives the same pose, and pausing or stepping frames in
  the lab works.
- **Blending.** An animal or person does several things in turn; give
  each a weight from the state (0..1) and blend the *numbers* each one
  asks for (lean, where a hand goes, where a foot is), then pose once.
  A change of gait or task eases across instead of jumping.
- **Actions** that run once (the horse's hit and rear) are started by a
  function (`Game.horseRear(state)`) that puts a timer in the state;
  step runs it out.
- **15 frames a second.** The game animates like the old consoles:
  everything that moves by itself changes only `CONFIG.animationFps`
  (15) times a second, its pose and its place alike (where it stands,
  which way it faces, where a head turns). Step every frame, as above,
  but draw (pose, and set the root's place) only when `Game.time.tick`
  is true; anything animated by time (fire, smoke, rain, grass and
  trees in the wind, the lantern, boats, wingbeats) goes by
  `Game.time.frame`, the world clock in those steps, not
  `Game.time.seconds`. The one thing that stays smooth is what carries
  your eyes: you, and the wagon you drive; its horse is kept relative to
  the wagon from the last tick, so it rides along smoothly but turns and
  steps by frames. `animationFps: 0` animates every frame.

## Writing motion

Pose functions set `rotation` (radians) and sometimes `position` or
`scale` of parts. Conventions:

- `rotation.x` positive tips a part's front (+z) down, and swings the
  lower end of a hanging part backwards.
- `rotation.y` positive turns +z towards +x (left).
- Use rotation order `"YXZ"` when a part both turns and nods.

`Game.anim` has the shared helpers: `wrap`, `hump`, `ease`,
`approach`, `follow`, and `reach`, a two-bone leg solver that puts a
foot exactly on a target (and may stretch the lower bone a little).

### The horse

`GAITS` in js/models/horse.js is the whole description of how it
walks and trots: when each foot comes down in the cycle, how long it
stays down, how high it lifts, how many strides per second at a speed,
how much the body bobs and the head nods. Between walk and trot every
number is blended by speed, so there is no jump between gaits.

Feet are placed, not swung: while down, a foot moves back exactly as
fast as the ground passes (so it never slides), and it leaves and
meets the ground at that speed (so it never skids). `reach` bends the
leg to get there, on uneven ground too.

`Game.horseState()` holds speed, phase, graze, look; `Game.horseStep`
advances it and returns the feet that just landed (for sounds);
`Game.horsePose` poses the rig. Things to tune: `GAITS`, `TROT_FROM` /
`TROT_BY`, and the neck/head/tail lines at the end of `horsePose`.

`Game.horseHit(state, from)` starts the reaction to a blow from the
left (`from` 1) or right (-1): the body rocks away about planted
hooves, the head is thrown up and away, the tail clamps, and the hind
leg on that side kicks out. It lasts `HIT_FOR` (2 s) and is driven by
`state.hit`. Not used in the game yet; try it with **Hit** (X) in the
model lab.

`Game.horseRear(state)` makes it rear (`REAR_FOR`, 3.2 s): it gathers
itself, rises on its hind legs (kept planted, the body lifted and moved
back over them), paws the air with the front legs, screams with its
head thrown back, and comes down with a jolt. `state.cry` is true for
the one step in which it screams, for playing the "scream" sound. Try
it with **Rear up** (U). In the lab, `&rear=1.2` or `&hit=0.3` (with
`&from=-1` for the right side) stops either at that many seconds in.

### The farmer

js/models/farmer.js. Parts: `hips` (the skirt and pouch), `torso`
(body and neck), `head` (head and hat), `armL/R` (upper arms),
`foreL/R` (forearms), `handL/R` (the fist, turning
at the wrist), `thighL/R`, `shinL/R`, `footL/R`, and the `hoe`. At
every joint the lower piece starts inside the upper one: the forearm
inside the sleeve under its white roll, the fist's wrist end up
inside the sleeve's loose end, the shin inside the thigh, the skirt up inside the body. The
skirt drapes over the legs each frame (`clothOverLegs`): below the belt
each corner of it is pushed straight out from his middle, far enough
that the faces either side of it clear every knee and shin, so no leg
comes through it.

State inputs: `speed` (m/s), `working` (hoe the ground while standing),
`look` (head turn, radians, + to his left, up to `LOOK_MAX`, 63
degrees, whatever the body does), and optionally `ground` (as on the
horse). `Game.farmerStep` returns the feet that just landed.

Four ways of being, blended by weight:

- **stand**: his right hand on the hoe planted beside him like a staff,
  the left hanging, breathing;
- **work**: the stroke in `STROKE` (one every `WORK_FOR` seconds): the
  blade bites, is dragged back, lifted over and brought down; he leans
  into it and looks at the ground. Both hands on the shaft;
- **walk**: the hoe held at his right side, handle forward, the blade
  low and trailing; the left arm swinging;
- **run** (from `RUN_FROM` m/s, running away): upright with a slight
  lean, eyes ahead and the head level, each foot only briefly on the
  ground (`RUN_DUTY`) with both off between steps, the heel kicked up
  behind and the knee leading forward, arms pumping; the hoe held near
  level at his side, handle ahead and blade trailing, keeping its angle
  as the arm pumps. A deep lean, a crouch or long reaching steps read as
  a lunge, not a run.

What makes it hold together (each of these was once a visible fault):

- **Feet live in the state.** `farmerStep` moves each foot (`s.feet`):
  on the ground it stays where it was put while the ground goes back
  under him, and rolls over the toe as the heel lifts; in the air it
  follows a curve that leaves and lands at ground speed, set from the
  exact moment of lifting off and landing, and comes down steeply onto
  its spot. So a planted foot never skates, whatever the speed does.
  The thighs turn back against the hips' swing, so a planted foot keeps
  pointing where it was put. The legs never stretch: the hips drop
  instead if a foot is far.
- **Elbows are hinges.** `bendArm` bends the elbow toward a pole (one per
  way: out and back, never into the body), so an arm can't twist into a
  shape no arm makes. The wrist turns the fist onto the shaft only past
  the slant a fist can hold (`OBLIQUE`), and the grip always runs up the
  shaft, so a hand never flips round from one frame to the next.
- **Hands lead, the hoe follows.** Each way says where the right hand
  is and which way the shaft runs. The shaft slides through the hand
  rather than the blade going into the ground or the handle into his
  body. The left hand is measured from the right, so both stay put
  when the shaft slides.
- **The left hand takes the shaft in time.** `s.grip` eases on while
  hoeing and off otherwise, and strokes start only once it is on. So
  the hand never chases a shaft that is moving fast, and coming out of
  work it lets go before the hoe swings out of reach.

### Walkers: motion shared between people

js/models/walker.js holds the plain motion every person has: standing
(breathing, swaying), walking and running (feet planted and stepped,
legs by IK, arms swinging, a lean and a nod), turning the head to look,
and skirts that drape over the moving legs. A model gives it its
joints and skirts once, and gets back a motion to put on its rig def:

```js
const motion = Game.walker.motion(Game.walker.body({
  shoulder, elbow, wrist,                 // the left arm's joints, at rest
  skirts: [{ texture: "pz1Skirt", ys: [ /* ring heights */ ] }],
  relative: true,                         // skirts follow the legs from rest
}));
Game.defineRig("peasant1", { ..., walker: motion, pose: motion.pose });
// motion.state(), motion.step(s, dt), motion.pose(rig, s), motion.cycle(s)
```

Arms are swung from how they hang as built, so narrow and wide arms
stay clear of their own clothes. A rig with a `fistL`/`fistR` part
under each hand (same pivot, the hand drawn closed) runs with its fists
clenched: the walker shows the fist and hides the open hand. The farmer uses the same pieces
(`Game.walker.state/step/legs/cloth`) and adds his hoeing on top.
js/people.js moves any rig with a `def.walker`; a rig with a
`labAct` (the farmer) also stops to work now and then.
The twenty villagers (`PEASANTS`, js/models/peasant.js; grown men and
women, all of them: there are no children in this game) differ in body, face
and walk before clothes: `girth`, `torso(rings)` and `face(rings)` change
the shape without adding to it, `brows`, `smile`, `nose` and `ears` the
features, and `gait(parts, state, weights)` is their own bearing, added
after the idle and before what they carry. Keep them low: about 1100
triangles each, 1400 with a basket or sack. Hair in the face (`tufts`),
flushed cheeks, tired eyes (`look`), the hair of a beard and most of a basket's load are painted, and what is never seen
(legs in a skirt to the ground, a head's back under a veil) isn't built.

Hair loose down the back (`mane`, Barbel) is a part of its own, hung on
the head but turned back against it in `poseOf`: she looks round, and it
stays on her back instead of cutting through her shoulder. `skirt(rings)`
shapes a woman's skirt as `torso` does her body, `basketOut` (metres)
holds the basket clear of a wide one, `hat` makes the straw hat one of felt.

A beard is never a piece put on the chin: it always shows. With `beardTo`
(`beardedHead`) the jaw's own corners are drawn out and hung down, so the
beard is the same surface as the cheeks, and one hair pattern
(`beardHair`) is painted across both, from a ragged edge on the cheek to
the end.

The villagers' carrying variants (js/models/peasant.js: `-bag` for the
men, `peasant1` to `5` and `11` to `15`; `-basket` for the women,
`peasant6` to `10` and `16` to `20`) are
separate rigs on the same motion, with one more part hung on the torso:

- **`sack`** (men): over the right shoulder, its weight on the back, the
  gathered neck through the right fist in front of the collarbone, the
  thumb towards the shoulder. One loft from its mouth to the seam at its
  foot (`sackRings`), one picture along it (`pzSack`). Where the fist
  holds it, it is squeezed thinner than the fist, or the cloth comes out
  through the hand. It pivots at the fist, so the neck never slips out of the hand as it sways; he bows a
  little under it and leans off from it.
- **`basket`** (women): its handle lies over the left forearm, bent
  across in front. `carryPose` puts it on the forearm each frame and
  takes the body's lean out again, so it hangs plumb. `load` in
  `PEASANTS` says what is in it: apples, bread, greens, roots, leeks.

`SACK` and `BASKET` (above `sackRings`) hold where the hand is and which
way the elbow points; `bendArm` does the rest. The free arm still walks,
runs and takes the blow. A load may press into the shoulder it rests on
(2-3 cm), and nothing else: after moving one, look at it walking and
running, where the knees push the skirt out towards the basket.

### Talking, and turning on the spot

`state.talk` (0..1) is set while a peasant says something: the head goes
with the words and the free hand helps a little (`talkPose`,
js/models/peasant.js). `state.listen` is the other one's slow nod, and
`state.turning` lifts the feet while someone turns where they stand. In
the lab: **Talk** (T), or `&talk=1`, `&listen=1`. What they say is
js/voice.js: whole made-up sentences (`talkM`, `talkF`), gibberish in one
of two languages (a plain one, or one like Calabrian dialect: `calabrianVoices`
in js/config.js, or the command `voices calabrian`), and the listener's
"mm-hm" (`humM`, `humF`) for each voice.

### The watch

`guard1` to `guard8`, each as `-spear` and `-sword`
(js/models/guard.js), are built on the peasants' body with `Game.peasantKit`: `dressed` puts the same uniform on each, and an
entry of `GUARDS` holds only what is his own (build, face, wear, `gait`,
`hold` for the spear and `sword` for the sword). Three more inputs to the state:
`state.lamp` (1: a lantern in the left hand), `state.raise` (1: held up),
and `state.carryNow`, worked out from the speed: from the spear grounded
to the spear carried. In the lab: **Lantern** (N) and **Hold it up** (Y),
or `&lamp=1`, `&raise=1`.

### Size, and many at once

`size` in a rig's definition is how large the whole of it is (each
peasant has their own height). The state stays in the rig's own measure:
whoever moves it multiplies distances by `rig.size` and divides speeds.

A person is thirty-odd meshes. On a map, js/people.js melts each into one
(`Game.meltRigs`, js/rig.js), so a person costs one draw; the parts are
posed as ever. Nothing in a rig's own code needs to know, as long as only
meshes on `hips` have their corners moved.

### The wagon

Its pose only turns the front axle (`steer`), lifts the shafts
(`shafts`), spins the wheels (`spin`) and swings the lantern
(`swing`). js/wagon.js works those out from the motion. The sizes it
needs (wheelbase, wheel sizes, where the horse and the seat are) are in
`Game.wagonSize`.

### Standing on the ground

Anything that rests on a few points (wheels, a crate's corners) uses
`Game.settle` (js/models/registry.js): `fit` tilts it to the plane
that best matches the ground under those points, and `lift` sets its
height so the lowest one touches and none is ever below the ground.
The wagon does this every frame with its four wheels, the front two
turned with the axle. Static models opt in with a `rest` list of points
in their definition (the hay cart, barrels and crates do). On uneven
ground a wheel may float a little, but it never sinks.

## Checking your work

Open the model lab:

```
dev/model-lab.html?model=rig-horse                     standing, orbiting
dev/model-lab.html?model=rig-horse&speed=1.3            walking on the spot
dev/model-lab.html?model=rig-horse&speed=4.5&circle=8   trotting round, camera along
dev/model-lab.html?model=rig-horse&speed=4.5&phase=0.3&angle=1.57   one frozen moment, from the side
dev/model-lab.html?model=rig-horse&graze=1              grazing
dev/model-lab.html?model=rig-wagon&speed=2&steer=0.4    wheels turning, front axle turned
dev/model-lab.html?model=rig-farmer                     standing, leaning on the hoe
dev/model-lab.html?model=rig-farmer&speed=1.3           walking   (&speed=4: running)
dev/model-lab.html?model=rig-farmer&graze=1             hoeing    (&phase=0.75: one moment of the stroke)
dev/model-lab.html?model=rig-farmer&look=round          head turning to and fro (&look=1.1: held)
```

For the farmer, J (or **Look round**) turns his head from side to side
and G (**Work**) starts or stops him hoeing.

The lab animates at 15 fps like the game; F (or **Menu**) switches it
off and on, and `&fps=0` opens it off. `&slow=0.25` slows it down;
`&lines=480` gives a finer picture. Drag,
zoom, pause (K) and step frames (`,` `.`) to look closely; a link from
**Copy view link** reopens the same view at the same moment, which is
what a bug report should carry.

A quick numeric check of the feet, from the browser console in the lab:
build a rig, move its root forward at `speed`, call `Game.horseStep`
and `Game.horsePose` each step, and read each hoof's world position
(`parts.LFlow.localToWorld(new THREE.Vector3(0, -0.55, 0))`). While a
foot is down it should neither move nor rise.

### Contact sheets: the whole motion at once

One screenshot shows one moment, and most of what goes wrong in a
motion happens between moments. A contact sheet lays one cycle (or a
stretch of time) out as a row of frames, from one or more sides:

```
dev/model-lab.html?model=rig-farmer&speed=1.3&sheet=8                one walking cycle, from the side and the front
dev/model-lab.html?model=rig-farmer&speed=4&sheet=4&views=1.571,0    running, 4 larger frames
dev/model-lab.html?model=rig-farmer&graze=1&sheet=8&views=1.571,0.6  one hoeing stroke
dev/model-lab.html?model=rig-farmer&graze=1&sheet=10&over=2.2&at=0.8:graze=0,0.8:speed=4&views=1.2
                                                                      hoeing, then running off at 0.8 s
```

`sheet=N` frames; `views` the camera angles, one row each (radians
round him: 1.571 his left side, 0 his front); `over=S` spreads the
frames over S seconds of simulated time instead of one cycle, and
`at=sec:key=val` (comma separated) changes `speed`, `graze` or `look`
at that time. Fewer frames make larger pictures.

### Making a motion: the process

Most of what looks wrong in a motion only shows between frames, or in
the change from one way of moving to another. Work in this order:

1. **Say what the body does, in words, before any numbers.** Which hand
   holds what, which way the elbows point, where the weight is, how a
   real person moves like that (a tool held at its balance when
   running, a hand letting go before the tool swings away). Write it in
   the comment above that way's pose.
2. **Build the motion from things that can't go wrong.** Use joints
   that bend only as they really bend (hinged elbows and knees), feet
   kept in the state rather than worked out from the phase, and limbs
   that never stretch. Hand turns must not depend on a choice made
   anew each frame. A rule like that stops a whole kind of fault;
   tuning numbers only hides it.
3. **Give everything that changes over time a rate, in the state.** A
   hand taking hold, a stroke settling, a way's weight: move each
   toward its target with `approach`. Nothing should flip from one
   value to another between two frames. Don't let one motion start
   while another is still under way (the strokes wait for the left
   hand).
4. **Every way of moving gets a case in the checker, and so does every
   change between two of them.** Start a case already settled, the way
   the game would show him.
5. **Run the checker until it says "No faults".** For each fault:
   - Use the detail mode to see where it is.
   - Trace that part frame by frame around that moment: positions,
     speeds, the state.
   - Find the cause and fix it there.
   - Fix the earliest cause first. One fault often causes others: a
     hand flip shows up as a pop, a bad grip and a bent wrist at once.
   - Never loosen a limit to make a fault pass. If the checker is
     wrong, fix the checker and add the case to its self-test.
6. **Look at the contact sheets**: each way from the side and the front,
   then each change over a few seconds. The checker finds what is
   wrong; only your eyes find what is ugly, unnatural or unreadable (a
   hoe whipping through big angles passes every check).
7. **Check the holes view** up close on every joint that moves.
8. **Run the checker again after every change**, however small. A fix
   in one place often breaks a change between two ways somewhere else.

New kinds of fault go into the checker with a planted example in its
self-test, so the same mistake can't come back unseen.

### The rig checker (the farmer)

dev/rig-check.js plays every case (stand, walk, run, work, look round,
and every change between them), frame by frame in simulated time, and
measures each frame for the faults that show:

```
arm-body      an arm sunk into the body (beyond how it sits at rest)
fist-head     a fist in the head
leg-skirt     a thigh or shin through the skirt (rays against its faces)
grip          a hand that should hold the shaft off it, or holding it crooked
hoe-body      the shaft through his body, head or legs
hoe-ground    the blade below the ground (beyond a bite, hoeing)
wrist         a wrist bent further than a wrist goes
foot-ground   a sole below the ground
foot-slide    the part of a shoe on the ground sliding along it
elbow, knee   bent backwards, or too far
legs-cross    knees or ankles through each other
pop           a part turning or moving too far in one frame
nan           anything not a number
```

Run it in the lab's console as `Game.reportFarmer()` (one case:
`Game.reportFarmer("walk to run")`; `Game.reportFarmer(undefined, true)`
says where each fault is), or open the lab with `&check` to see the
report over the view. Before reporting, it plants each kind of fault on
purpose and makes sure it is caught: a checker that can't see a fault
says so ("CHECKER ...") instead of passing.

The way to work on a motion: change it, run the checker until it says
"No faults", then look at the contact sheets of each way and each
change (the checker can't tell ugly from wrong), then the holes view.
When the checker finds a fault, trace that part frame by frame around
that moment, find the cause, and fix it there. Don't loosen a limit to
make a fault go away.
