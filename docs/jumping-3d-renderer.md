# L.A.B. in 3D: build spec for the new world renderer

**Written December 12, 2026.** The owner played the 2.5D trial (look target mode
4 on branch `claude/lab-look-target-b75616`) and said: "That's not amazing. Here
is what I want: actually render the scene in 3D. Figure out what the geometry
should actually be. Let's actually build a properly 2D platformer in 3D but with
all the great player traversal and model work retained. And the core aesthetic.
This is effectively a rewrite."

This spec says what the world's geometry is, how it is lit, how it gets on
screen, and in what order to build it. It replaces the look target work
(modes 1 to 4), which stays on its own branch as reference only.

## 1. What this is, in one paragraph

L.A.B. stays a 2D platformer: the simulation, collision, input, level files and
camera do not change, and play still happens on one plane. What changes is what
is drawn. A level becomes a real scene: a thin slice of a building with a back
wall, floors and decks that have depth, crates that are cubes, lamps that are
objects hanging in the room. One perspective camera looks into that slice, a
depth buffer decides what hides what, and real lights decide what is bright and
where every shadow falls. The player and Rbot keep the original profiles, faces
and animation. Closed shells follow the solved joints and pick up the room's
lighting as the characters move.

## 2. Why the 2.5D trial fell short, and what the references show

Mode 4 already used a true perspective projection, and it still read as the old
flat game with thin tops added. Its projection was not the problem. What it
lacked was light: decks were dark masses with a slim lit strip, nothing cast a
shadow on the wall, nothing but tops ever took a lamp's light, and every surface
was a painted plane with rules about when to show it.

The owner's two reference images are in
`/Users/nick/code/arcade/.local/look/inspiration/` (`nick-1.png`, a night room
with decks, lamps and a row of pressure plates; `nick-2.png`, a crate on a block
by day beside water). He made them with an image generator to express a vision,
and said: "I am counting on you to interpret that and retain the essence of what
makes the game LAB and fun to play." Open both before building and hold every
stage's frames beside them.

What makes them work, and what this renderer must deliver:

- Decks throw shadows on the wall behind them. That, more than any perspective,
  is what says the deck stands off the wall.
- Tops catch the lamp and are the brightest thing on a deck. Fronts sit in
  their own darker value and still read as a material.
- The lamp is an object, with a cone of light in the air under it and a pool
  where the light lands.
- The crate is a cube: three faces, three values, a shadow on the block and on
  the wall.
- Things fixed to the wall (the clock, the loose panel) stand a little proud of
  it and shadow it.
- The eye is only a little above. Depth is slim. Nothing shouts "3D".

What not to take: their soft gradients, texture, noise, bloom, or the zoom. The
game's art is flat fills with hard edges, and that stays (section 3).

## 2a. The Codex prototype, and what to take from it

A second prototype exists: branch `codex/lab-spatial`, one commit (`7854004`) on
top of mode 4, in the worktree `/Users/nick/.codex/worktrees/lab-spatial/arcade`,
served at `http://127.0.0.1:5288/lab/levels/built-in/Boxes.jump-level.json?labView=room`
(`docs/jumping-spatial-prototype.md` there says how to drive it). The owner
played it on December 12: "it is quite good", and "I don't love the background".
Open it and play Boxes, Balls, LAB and Quarantine III before building. Do not
build on it or edit it: it is the mode 4 stack with a room added, and it still
reads its light from the 2D field.

**Its foreground is the bar. Take it:**

- **The deck and the eye** (`spatial.ts`): a play deck from 42 in front of the
  play plane to 106 behind it, a lens 8100 away, the eye 4.5 degrees above.
  (Not its habit of following the robot's height: the eye follows the camera
  only, section 4.) Section 4
  uses these numbers.
- **Balls** (`spatialRoom.ts` `addSphere`, the `sphere()` shader): a true sphere
  shaded in a few flat bands with its marks turning with the roll.
- **Crates**: the owner, December 12: "The crates of the GPT prototype are
  really good." They are the target, to be matched, not interpreted: a cube
  whose top and ends carry the crate's corner plates and inset as its front
  does (`addCrate` in its `lookTargetDepth.ts`, the crate block in its solid
  shader, and the front art it inherits from the mode 4 branch).
- **Day tops**: stone and frame take a warm pale cap over a cooler grey front
  (`#e4dcc9` over `#838d94`). At night a lit top warms slightly.
- **The ends of the room**: side walls that run back with their panel joints
  closing in perspective.
- **The live comparison**: `V` switches between the two renderers on the same
  running game, `P` holds a frame, `H` hides the controls, and the courses open
  from the library in a separate preview save. Build the same for this renderer
  against today's (section 9); it is how the owner will judge it.
- `tests/jumping-spatial.test.mjs`: projection and parallax checks worth having.

**Its background is what the owner does not love. Do not take it:**

- The rear wall is a whole room width behind the deck, so everything the game
  keeps on its wall (writing, graffiti, wiring, clocks, signs, doors) has
  nowhere to be and floats in the air at the play plane.
- The light on that wall is painted or borrowed: fixed "skylight" bands nothing
  casts, and at night the 2D light field stretched over a wall hundreds of
  units away, so its shapes belong to nothing in the room. (The owner likes the
  look of the bands and the wall's tone; section 6.3 makes them real.)
- Decks hang in space with nothing holding them.

This spec's answer to the background is the references' answer: the wall is
right behind the deck, it carries the game's wall art, and real lights put real
shadows on it. Same foreground, a real wall instead of a distant one.

## 3. What must not change

- **Play.** Simulation, physics, collision, contact lines, input, timing,
  scoring, level files and level coordinates. Do not edit a level to suit the
  renderer. Golden traces hash physics and pose, and must not move.
- **Camera.** Position, following, look-ahead, and zoom. A point on the play
  plane lands on the same pixel as it does today.
- **The player and Rbot.** Preserve proportions, faces, poses, joint positions
  and contact points. The 3D renderer shares its plate dimensions and outlines
  with `athleteDraw.ts` and `androidArtwork.ts`. Depth belongs to rendering.
- **Particles and effects** (dust, sparks, splashes, boot jets): same drawings.
- **The character of the lighting.** Night is dark with lamps; day is bright
  and airy. A lamp's light is one flat value inside a cone with a crisp edge and
  no falloff with distance. Lamps combine by the brightest, not by adding.
  Shadows are hard. Lamp positions, directions, spreads, power, switching,
  flicker and EMP behaviour come from the level as today. The haze round a lamp
  and the faint beam under it stay.
- **The art's house rules.** Flat fills only. No outlines, strokes used as
  edges, bevel strips, rings, gradients, glows on surfaces, textures added for
  richness, or blur. Crisp art pixels (the 2x art pixel convention), dot matrix
  screens. Everything in the room must be something real with a purpose in the
  building: no scattered hardware, no decorative supports.
- **The other renderers.** With the new renderer off, every pixel is as it is on
  `main`. The Canvas renderer stays for the level studio, thumbnails, the
  lighting lab, model review and endings, and as the fallback.

What deliberately changes: terrain, the wall and mechanisms receive light and
shadow (today they take ambient only), and the things in section 5 become
solids. The lighting contract in [jumping-lighting.md](jumping-lighting.md)
excludes "material normals" and "3D shading"; this renderer overrides that for
itself and nothing else.

## 4. Space, units and the camera

World axes: `x` right and `y` down, exactly the level's coordinates; `z` into
the screen, zero on the play plane, negative toward the viewer, positive toward
the back wall. For scale: the robot is 24 wide and 62 tall, so about 34 units
are a metre.

```
CUT_Z   = -42     the front of everything built into the room
WALL_Z  = +106    the back wall
LAMP_Z  = -20     a lamp's bulb
LENS    = 8100    the eye's distance in front of the play plane
PITCH   = 4.5 deg the eye's height above the robot, as an angle
```

The deck and the eye are the Codex prototype's (section 2a), which the owner
has played and liked. The room is 148 deep, a little over four metres. The
robot walks 42 in from the front edge, with most of the floor behind it.

**The camera** is a perspective camera that looks straight along `z` (no tilt,
so verticals stay vertical), placed `LENS` in front of the play plane and
`LENS * tan(PITCH)` (about 637) above the centre of the view, with its frustum
shifted so the play plane fills the view exactly as today:

```
V             = (view centre x, view centre y - LENS * tan(PITCH))
s(z)          = LENS / (LENS + z)
screen(p, z)  = V + (p - V) * s(z)          then the usual view and zoom
```

**The eye belongs to the camera and to nothing else.** The owner, December 12:
"the perspective should only change when the camera actually moves. Not just
when the player moves." So `V` is a function of the view alone. If the robot
jumps, crouches or walks and the camera does not move, not one pixel of the
room changes. (The Codex prototype's `roomEye` also follows the robot's height;
do not take that part.)

Build that as one projection matrix and use it for everything. The play plane
does not move. The back wall draws at 0.987 scale about `V`; the cut plane at
1.005.

What those numbers give: a floor at the middle of the view shows about 12 units
of top; a deck near the top of the view is nearly edge on, and one near the
bottom shows about 20; an end face at the side of the view is about 13 wide; no
underside is ever seen. The wall's foot sits at the back edge of the floor,
about 8 units above the robot's feet: the door is behind the robot, not under
it. A ceiling's front hangs about 3 units over the space under it.

Judge these by frames at play scale beside the prototype and the references; if
one is wrong, change it, and record the new value and the reason in this
document. There are no dials in the game.

Depth buffer: the scene spans only a few hundred units of `z`, so give depth a
linear mapping over a fixed range (about -300 to +300) and 24 bits.

## 5. The geometry: what each thing really is

The model is an architect's section: the building cut by a vertical plane at
`CUT_Z` with the near part taken away, so we look into a slice of rooms against
their back wall. Three kinds of thing live in it.

**Structure** is whatever the level calls terrain or a moving mechanism. Each
piece is its side view outline (the polygon collision already uses,
`platformOutline`) pushed straight through the whole depth of the room, from
`CUT_Z` to `WALL_Z`. One consequence matters for everything after: structure is
the same at every depth, so whether a lamp can see a point depends only on
their positions in the side view. Today's 2D shadows are already exactly right
for it.

**Loose things** are in the room but do not fill its depth: crates, balls, the
robots, plates, pipes, lamps. Each has a real depth of its own.

**Surfaces** are flat art on a plane: the wall's paint, panel joints, writing
and screens; the marks on a structure's front.

| Thing | Geometry |
| --- | --- |
| Terrain (every `platforms[]` piece) | Prism from `CUT_Z` to `WALL_Z`. Faces come from the exposed boundary of the union of touching pieces (`terrainBoundary` in `lightingBoundary.ts` already computes it), never from the seams between an author's rectangles. A boundary edge becomes a quad through the depth: a top, an end or an underside by its normal. The front is the piece's fill at `CUT_Z`, carrying its material's own marks. |
| The room's enclosing floor, ceiling and side walls (generated in `levelTerrain`) and the mass outside the room | The same prisms, cut at `CUT_Z`. |
| Gates, lifts, moving platforms | Prisms through the full depth, moving with the mechanism. A gate closes the whole corridor. The bars use the terrain's projection but test just behind its face, so solid terrain hides the retracted section. Clip the gate’s depth faces wherever they meet or overlap terrain so the floor remains visible over a sliding gate. |
| Back wall | One plane at `WALL_Z` carrying the wall's art as it is drawn today: fill, panel joints, finish, stains, writing, graffiti, wiring, stripes. It now receives light and shadow. |
| Crate | A box: its square in the side view, turning with the physics body, and as deep as it is wide up to the room's depth, centred on the play plane and pushed back if that would put its front past `CUT_Z`. Front carries today's crate art without its painted bevel strips; the top and ends carry the same corner plates and inset, as the Codex prototype's do. As a crate rolls, blend the end and top colours by the squared upward component of the face normal. Each lamp fades in from grazing incidence before the renderer selects the brightest contribution. |
| Ball | A sphere about the play plane (as deep as the room at most), in the game's flat language: a few flat bands of value by the light, its marks turning with the roll. The Codex prototype's sphere is the model; here its bands follow the room's real lights. |
| Gadget sleeves | A solid cuff at the loose prop's centre or on the solved forearm. Keep the original emitter, markings and blocked colour. Pickups, including coins and their collection rings, test against terrain at the play plane and leave the depth buffer untouched for every movable body. |
| Player and Rbot | Closed meshes for the shell, frame, head, hands and feet. The original face and eye shapes are projected onto the helmet. The lighting masks still use the traced figure outline. |
| Shovebot | A solid cab and wheels. The grille, eye, headlight, EMP symbol and recovery indicator remain on the front plane. |
| Pressure and gravity plates | A low slab lying on the floor's top (or on the wall or ceiling face it is mounted on): its collision length, 3 high, across the middle of the floor's depth with floor showing in front and behind. Pressed, it sinks toward flush. The owner: plates "should read as rectangular". |
| Lamp | A small shade at `(x, y, LAMP_Z)` aimed along its `direction`, on a straight arm back to the wall. Seen from the front the arm shows as a short stem above the shade. The light itself is section 6. |
| Wall lights, coin switch lamps | A small dome a few units proud of the wall. |
| Doors (entrance, exit, hub doors, bulkheads, the facility exit) | Flat on the wall, as today's: frame, dark opening, leaves, seam and chevrons in one drawing, snapped once (section 12, "Doors and plates flat on the wall"). The frame keeps its slim shadow on the wall. |
| Signs, placards, screens, clocks, timers, the evaluation board | Flat on the wall's plane, glass and lettering included. The owner: "There is no need to add depth to things that don't actually have depth." Their thickness shows only as the slim shadow they leave, as if 3 proud. |
| Loose wall panels | A thin plate hinged off the wall at its `hang`, as drawn today but really tilted, shadowing the wall. |
| Pipes | Round tubes of their `size` standing just off the wall, with their brackets. Rust and leaks stay as marks. |
| Charging bays and pods | A housing proud of the wall with a recess; the cover is a plate over it. |
| Ladders | Rails and rungs as solids fixed to the back wall; where a ladder passes a deck, a passage is cut through the deck at its back, behind the walking line (section 12, "Ladders on the back wall"). A climber is at the ladder, in front of it (section 8). |
| Ropes | A cord on the play plane, as today, hung from a real anchor. |
| Water | A volume through the room's depth: a pale top surface following the waves, and a front tint over what swims in it, as today. |
| Force fields | A sheet through the room's depth, in its ink, lit by itself. |
| Hazard trim, ice glaze, ground cover, wear marks | On the faces they belong to: trim on the front's lip and the top's front edge; glaze and cover on the top; wear on the front. |
| Sky, clouds, cave and painted back walls, the bus | The sky and its clouds flat where the back wall would be, drawn each frame for the view; the cave's and buildings' walls on the wall's plane; the bus a solid standing on the ground, today's rear view on its back (section 12, "Outdoors" and "The bus is a solid"). |

Rules that apply to all of it:

- **Nothing is shown or hidden by rule.** Every face of every solid is in the
  scene; the camera and the depth buffer decide. From this eye that means tops,
  one end at most, and no undersides, but that is a result, not a special case.
  There are no cheats of the kind mode 4 had (fronts trimmed to the collision
  line, a floor with no front edge).
- **Honest overlap.** A front at `CUT_Z` stands 42 nearer than the robot, so a
  ceiling's front hangs about 3 units over the space under it, and a block's
  front covers a few units of a robot pressed against its far side near the
  edge of the view. That is correct. Check the lowest crawl spaces (Spelunk,
  Nine): if the robot's head reads as cut off there, show the frame and say so
  rather than shearing the geometry.
- **Form before light.** Every face has a value from which way it faces,
  before any lamp: tops lightest, fronts the body value, ends a step darker,
  anything facing down darkest. One palette module holds three values for every
  material, derived from the colours the art uses today
  (`lookTargetPalette.ts` on the old branch is a start). No new hues.
- **The old painted depth goes.** In this renderer drop the 2 unit lit strip and
  3 unit dark strip along terrain edges, crate bevels, door frame planes and any
  other paint that fakes a face. Real faces replace them.

## 6. Light

Light is real in this scene, and it keeps the game's rules: flat, neutral, hard
edged, no falloff, brightest wins.

**Ambient.** Night 0.35, day as section 6.3. Regional day and night, and
daylight spilling through openings, stay as the existing 2D ambient field, read
at a fragment's own `x` and `y`. Ambient is multiplied by the face's form value
(section 5).

### 6.1 Lamps: all light is the side view's light

The owner played the first 3D build and said: "It is looking really good. I
think the biggest issues currently are around light and shadows." The first
version of this section made each lamp a real point in the room with a true
cone and true 3D shadows from loose things. Held beside today's renderer that
produced: a cone on the wall with two edges (the beam in the air and the light
on the wall, a few units apart by perspective); shadows with staircase edges;
a figure in a side-shining beam throwing a shadow six times its size hundreds
of units down the wall; pale elliptical pools on floors that did not agree with
the wedge above them; and figures standing in a beam but not lit by it. Today's
lighting, which the owner has called a keeper in full (shapes, reach, shaft
beams), has none of these. So:

**A lamp lights the point (x, y, z) exactly when today's light field lights
(x, y).** Depth plays no part in whether light arrives. Light in L.A.B. travels
in the plane of the side view and washes everything at that place in the room,
from the cut to the wall.

```
light = ambient(x, y) * form(n)
      + (1 - ambient) * field(x, y) * faces(n) * share * tint
```

- `field` is today's lamp field, built as today from the same cones, the same
  reach, the same crisp edge and the same casters, and looked up by a surface's
  own place in the room (its x and y), not by where it falls on the screen. So
  the wedge on the back wall belongs to the wall and slides with it, a top is
  lit across its whole depth between the wedge's two edges, and a crate or a
  robot is lit wherever the side view says it stands in light.
- `faces` uses the surface's direction in the side view. A top under a lamp is
  lit; an underside is not; an end turned toward the lamp is lit. Surfaces that
  face the viewer or the wall (fronts, the wall itself) have no side-view
  direction and take their kind's `share`. Figures, balls and flat art take
  light from any side.
- `share`, `tint` and the night's cool ambient stay as tuned so far (section 12
  of the builder's copy).
- The beam and glow are the same field drawn on the wall. There is one wedge
  per lamp and it has one edge.

### 6.2 Shadows

The owner, after playing the side-view light: "The object and player shadows
are still tricky. And there are no shadows in daylight levels?" and "shadows in
sideways gravity don't match the player orientation." The first side-view build
swept every loose thing's outline along the light through the room's whole
depth: a robot under a lamp cut a notch across the floor and threw a spiky
streak of its limbs up the wall, changing shape with every step. So:

- **Structure shadows everything behind it, as today**: tops, ends, loose
  things and the back wall. This is today's light on the wall and is not to
  change.
- **A loose thing never shadows the back wall.** It stands in the middle of the
  room, and the light runs along the wall, not into it.
- **A loose thing shadows the surface it stands on or over**: a flat strip on
  that surface, starting at its foot and running away from the light for as far
  as the side view says, in a band about as deep as a crate, not the whole
  depth. In the air the strip stays on the surface along the light's line and
  meets the thing on landing.
- **The thing is always in front of its own shadow.** The owner, 2026-12-12:
  "the player's feet and the bottom of other objects ... should always be 'in
  front' of the shadow." The band's near edge is the thing's own contact with
  the surface (a figure's foot line on the play plane, a crate's front bottom
  edge, a ball's contact point) and the band runs back from there toward the
  wall. No part of a thing's shadow lies between the eye and the thing's foot,
  and the shadow is never drawn over the thing.
  The surface may be a floor, a deck top, a wall or a ceiling: whatever
  structure face the light's line reaches, so a robot standing on a wall in
  sideways gravity shadows that wall.
- **It never shadows the back wall or itself.** The owner: "objects and the
  player should only cast shadows on the ground. Not the back wall.", with
  ground meaning "terrain etc. Not just down."
- **On trial: it also shadows the loose things beyond it** along the light's
  line (a robot standing behind a crate, away from the lamp, is in the crate's
  shadow). The owner: "maybe objects and bots should cast on other objects and
  bots? Something to test." Built behind a temporary development key so he can
  compare both in play; the key goes once he has decided.
- **What casts is the thing's body, in the thing's own orientation.** A figure
  casts as its body box, turned with the figure (upright, on a wall, upside
  down, rolling in zero g), not as its limbs. A crate casts as its turned
  square, a ball as its disc. The shadow is calm while the figure runs.
- Flat, hard, one value: a shadow returns a lit surface to its unlit value.
  Edges straight and crisp to one art pixel, from outlines.
- **A ball casts a curved shadow on another ball.** The light mask stores
  how far the casting sphere reaches out of the play plane along each ray.
  The receiving ball compares that depth with its surface at each pixel.
  The shadow takes one flat step off the lit bands and leaves the shaded
  band alone. This replaces the five-point average that dimmed the entire
  ball. Overlapping shadows share the same mask and keep the greatest depth.
- Wall fittings that stand proud (plates, signs, loose panels, pipes, a lamp's
  shade) keep a slim shadow on the wall beside them, on the side away from the
  light, as wide as they stand proud.
- The same rules hold for lamps at night and for the sun by day.

### 6.3 Day

The owner, asked what he did not love in the Codex prototype's background:
"Wall too far away." Its tone and its bands of sunlight are therefore fine.
After playing a day with sun only inside the shafts: "there are no shadows in
daylight levels?" So the day has shadows everywhere, as today's has.

**Daylight.** By day the whole room is lit by today's sun in the side view (25
degrees from vertical, from above and to the left), as through a glazed roof.
A surface the daylight reaches is at its full value in cool sky light (about
(0.94, 0.955, 0.97) of its colour). A surface in shadow is one step down, 0.95
of that, as today's is. The cut's fronts keep (0.91, 0.93, 0.95) whatever the
sun does (section 12, "Terrain keeps its edge"). Shadows follow
section 6.2: structure shadows the wall, tops and things, exactly today's
leaning shapes; loose things shadow the surface under them and each other.
Tune the one step so deck shadows sit quietly on the wall and a crate's strip
still reads on a pale top.

**Shafts.** Clear roof lights add warm sun: slots in the ceiling on a fixed
module along the building, 410 wide and 30 wide (the 30 set 120 before the
wide one) every 2640 units, anchored to the level's coordinates. Each throws a
leaning shaft along the same 25 degrees. Where a shaft lands on a surface the
daylight also reaches, the surface takes warm sun (about (1.0, 0.985, 0.94) at
full value, the prototype's cream band). Whatever shadows the daylight also
cuts the shaft.

So a day wall has at most three flat tones, all leaning the same way: shadow,
daylight, and sun. Hold Boxes, Balls, LAB and the scaffold rooms beside
today's, the prototype's and `nick-2.png`.

### 6.4 Haze, beams and things that light themselves

- The glow at a lamp and the faint beam under it are the light in the room's
  air. Keep them as they are (the 2D lamp field can go on being drawn for them
  alone), placed at the lamp's depth so solids nearer than the lamp cover them.
- Screens, clock digits, live wires, eyes, visor, goal lens and sparks keep
  their floors and full exposure as today (the `paint` exposure classes in
  `worldPaint.ts`). A self lit thing lights nothing else.

## 7. Flat art in a 3D scene

Today every drawing is Canvas 2D calls replayed into WebGL by the recorder
(`webgl/recorder.ts`, `scene.ts`, `glFrame.ts`; see
[jumping-webgl-renderer.md](jumping-webgl-renderer.md)). Keep that path for
everything that is a surface or a figure: the wall and its art, the marks on
fronts, the robots, particles, text, screens. Each recorded draw gains a plane
(its `z`), a kind (wall, front, figure, self lit) for the light, and whether it
writes depth.

Add beside it a mesh path for solids: positions, normals, a material value,
static buffers for structure built once per level, small dynamic buffers for
loose things. Both paths draw into one target with one depth buffer through the
one projection.

Crispness is part of the look. Record the art for a plane with that plane's own
transform to the screen (so `pixelGrid.ts` snapping still sees the truth), and
round each plane's offset to whole canvas pixels as the camera does today.
Lettering and dot matrix screens on the wall must be as sharp as they are on
`main` at 400%, standing still and with the camera moving.

Write this renderer in the existing WebGL 2 code, not on a 3D library. The
scene is small (a few thousand triangles), the look needs its own shaders
either way, and the recorder, the art pixel pipeline, the ambient field and the
haze all live there already.

## 8. Where the robot stands

The robot's depth follows what it is doing, eased over the move so nothing
pops:

- On the ground, in the air, on a rope, in water: the play plane.
- On a ladder: at the back wall, just in front of the ladder, going through a deck by the passage at its back, so the deck's front hides it there; forward to the play plane over a pull-up's second half at the top, back to the wall first when lowering onto a ladder.
- Going through a door: back to the wall, into the opening, turning its back to go in and stepping out in profile ("Going through a door is a movement in depth" below).
- Hanging from a ledge or pressed to a wall: the play plane; the few units of
  overlap that perspective gives are correct.

### Android depth and lighting

The player and Rbot each track their own ladder depth. In `world3d/android3d.ts`
the near arm passes in front of the helmet in profile. On a ladder the hands
reach away from the camera. The body moves forward just enough to fit its
thickness, and folded knees, palms and the entire sleeve stay on the camera
side of the rails. The deck face must hide them all during a crossing. The
browser test in `jumpingLadderPassages.dev.spec.mjs` checks the rendered pixels
below, behind and above a deck. During a grapple, the player's arms straddle
Rbot and the depth buffer resolves the overlap.

`world3d/androidLight.ts` uses the room's exposure and the strongest visible
light direction for the highlights. Tapered capsules along the solved bones
approximate soft shadows between parts. The player retains the night exposure
floor and the eyes and powered visor use emissive masks. At gameplay zoom the
mesh uses fewer rings. Close views sample the same profiles more densely.

Player and Rbot use the same shells through doorways and charging bays.
`world3d/passages3d.ts` places the solved step in front of wall hardware,
behind the closed glass and above the sill. The near boot steps down first,
then the trailing boot clears the edge. Coming in from a run, the arms settle
as the robot brakes and steps into the doorway in profile.
The lamp mount and heel contacts follow the step. During a fade a depth-only
pass selects the visible shell before its colour blends with the room.
Only the play-plane strip fades away as the feet recede. Hatch clips, outdoor
endings and bus boarding retain the composited artwork. Canvas and the earlier
WebGL renderer also use the painted characters and sleeves.

The projected character shadow approximates the whole figure with a simple
outline. It still lands on the ground and nearby props. Characters (including
Shovebot) and guns ignore this part of the mask because it can darken the arm,
gun or wheel that cast it. They still receive terrain, mechanism, crate and
ball shadows. The androids retain the softer shading between their own parts.

### Standing on plates

The owner, 2026-12-12: bots and objects on pressure and gravity plates "just
behave as if they aren't there visually but that feels off." In the game's
rules a plate is a sensor, not a step: whatever loads it (the robot, a bot, a
crate, a ball) stands at the floor's own height. Today's side view hides that
by drawing the feet over the plate. A plate with depth cannot: the thing stands
inside a slab 3 to 7 units high. The fix is in the plate, not the physics.

- **A plate is let into the face it is mounted on.** Its housing (today's base)
  is flush with the floor, wall or ceiling face: an inlaid rectangle in that
  face, the pad's length plus today's inset at each end. It runs through the
  depth of that face, evenly between front and back: the same margin short of
  the cut as of the wall (the owner, 2026-12-12: "Can plates extend all the way
  to the back of the 3D plane (evenly between front and back)?"). Nothing of
  the housing stands proud.
- **A pressure plate's pad stands proud by its travel and is pushed flush.**
  Up, its top is today's 4 units above the face. Loaded, its top is flush with
  the face, so whatever presses it rests exactly on it. The pad's top is never
  higher than the lowest part of a loose thing over it: it goes down with the
  load as the load arrives (no moment with a foot inside a raised pad) and
  rises on today's timing after the load has left. A Switch plate stays flush
  after its first press, as today.
- **The pad keeps its indicator.** Amber idle, green active, on its top and its
  edges, with today's night floor so it reads in the dark.
- **A gravity plate has no moving part**: its emitter is an inlaid panel flush
  with the face, violet live and grey idle, and things stand on it. Its field
  on the wall and its dust stay as today.
- Wall and ceiling plates follow the same rules on their own face.
- **Nothing of a plate is drawn at the cut.** A trial carried the housing and
  the pad's edge forward onto the floor's front, for floors high on the screen;
  the owner, 2026-12-12: "the pressure plate change is good if there was no
  graphics on the side of the terrain." A plate shows only on its own face.

### Going through a door is a movement in depth

The owner, 2026-12-12: "we need to improve the animation for entering and
exiting through doors since this is now a clearly 3D movement", and later "They
should step to the side through the door or turn and walk through it." Drawing
only (poses/doorwayPose.ts): the run's exit and entrance keep their positions
and times, so today's renderer is unchanged.

- **Going in**, the robot eases to the door's middle as today, turns its back to
  the camera with the bus passenger's turn (0.05 to 0.35 s), and walks away into
  the opening seen from behind (0.35 to 0.85 s), feet lifting in turn at a stride
  of 44 units of depth, arms swinging opposite. The doorway's dark takes it over
  the last quarter second. The rig has a back view (ladders, the bus) and no
  front view, so it goes in back first.
- **Coming out**, it steps toward us in profile out of the opening, each foot in
  turn lifting and setting down as the depth eases from the wall to the play
  plane over today's 0.7 s walk.
- **Rbot** coming out of its portal steps out the same way, on its own plane.
- The overlook's open edge keeps the plain move back in depth.

## 9. Switching it on, and what it leaves alone

- `?renderer=3d` in the address, in dev builds. Default stays today's renderer
  until the owner decides otherwise.
- Decided 2026-12-12 (the owner: "stop requiring a url parameter for 3d
  rendering. The work is safe in a branch"): on this branch the 3D renderer
  draws with no parameter; today's needs `?renderer=webgl` (or `canvas`), and
  `?renderer=3d` still adds the comparison bar and the preview save.
- With it on, a live comparison as the Codex prototype has (section 2a): `V`
  switches between this renderer and today's on the same running game, `P`
  holds the frame, `H` hides the controls, and the library opens every course
  in a separate preview save so the owner's own progress is untouched.
- A frame the 3D renderer cannot draw yet falls back whole to today's renderer,
  never half and half, and says so once in the console with the reason.
- The studio, thumbnails, lighting lab, model review, endings and the arcade
  preview are out of scope and stay on Canvas.
- Do not carry the look target flag or its modes into this branch.

## 10. Order of work

Build a complete room first, then widen. The 2.5D trial covered every level
before one room was right; do the opposite.

1. **Skeleton.** The flag, the depth target, the projection, and today's art
   placed on its planes (wall art at `WALL_Z`, the rest on the play plane). The
   picture should be today's with the wall slightly back. Check crispness now.
2. **One room, whole, at night: the Assessment wing** (the Concourse has no
   lamps; section 12). Structure as prisms with form
   values; lamps as real lights with structure shadows and the wall's share;
   lamp shades on arms; haze and beam; the robot lit and shadowing the floor;
   doors, signs and the evaluation board flat on the wall; the ladder and
   the climb in front of it. Send frames and a short film of walking and
   climbing as soon as this stands up, beside `nick-1.png`. Then carry on.
3. **One room, whole, by day: Boxes, and a water room.** The sun and its
   shadows, crates as cubes at rest and tumbling, balls, plates, water. Frames
   beside `nick-2.png`.
4. **Every indoor course and facility area.** Movers, gates, lifts, force
   fields, gravity plates, pipes, loose panels, charging bays, wall lights,
   pickups, gadgets, Rbot, shovebots and their headlights, regional lighting
   and daylight through openings, EMP and switching.
5. **Performance.** The owner, 2026-12-12: "As we get close to being happy, we
   need to look very hard at perf." This is a full pass, not one measurement.
   - **The bar** is the one today's WebGL renderer was built to
     ([jumping-webgl-renderer.md](jumping-webgl-renderer.md), Targets): on the
     reference laptop (Snapdragon X Elite, Adreno X1-85, hardware Edge) at
     1280x800 CSS and DPR 1.5, adaptive quality off, 58 fps or better in every
     section of Full Tilt and Exit, the GPU process under 60% busy, and main
     thread frame time no higher than today's. The 3D renderer must meet it in
     its own heaviest rooms too.
   - **The method** is the repository's: `npm run profile:jumping-level` with a
     browser trace, one production build, both renderers interleaved, several
     episodes per section, played with the camera moving. Report main thread
     p50, p95 and p99, the GPU process's busy share, draw calls, triangles,
     buffer and texture memory, garbage made per frame, and the hitch on
     entering a room (shader compiles, mesh and shadow builds).
   - **The rooms**: most lamps (Escapade, Spelunk), largest (Full Tilt, World
     I, Spelunk III), most loose things (Balls, Quarantine, EVA), water (Locks,
     Waterline II), the hubs (Concourse, Assessment wing), and a day room with
     shafts and a lamp (Tower). At 1280x800 DPR 1.5, 1600x900 DPR 2, and 4K.
   - **Then cut the cost**: rank where the time goes, fix the top of the list,
     measure again, and repeat until the bar is met. Nothing rebuilt per frame
     that does not move; lamp and sun shadows rebuilt only when their casters
     move; no work for rooms or lamps off screen.
   - **Not an answer**: a quality setting, or anything that changes the look
     on slower machines. It is either right or it is not.
   - **On the reference laptop**: `npm run profile:3d-rooms` runs all of the
     above in one go; [jumping-3d-perf-laptop.md](jumping-3d-perf-laptop.md)
     says how, what to send back and what meets the bar.
6. **Outdoors.** Sky, clouds, cave and painted back walls, the bus and its
   ending, Exit II.
7. **Write it down.** Fold what was built, and every number that changed, into
   this document; note in [jumping-lighting.md](jumping-lighting.md) and
   [jumping-webgl-renderer.md](jumping-webgl-renderer.md) what the 3D renderer
   does differently.

## 11. Done means

For each stage, checked by you and stated as checked or not checked:

- With the flag off, pixels identical to `main`. `npx tsc -b`, eslint and
  `npm run levels:check` pass. `npm run test:fast` fails no test that `main`
  does not (192 fail there today, from stale golden traces).
- Frames at play scale, by day and at night, and films made with normal
  controls through the input recorder: walking the length of a room; a jump and
  landing under a lamp and in the sun; pushing a crate until it tips and
  standing on it; a ledge grab and climb; a ladder past two decks; the lowest
  crawl spaces; a gate lifting; swimming; entering a door.
- In every frame: one viewpoint; shadows where the geometry puts them and
  nowhere else; no face flickering, no holes at joins, no shimmer on shadow
  edges while the camera moves; lettering crisp.
- Frame time reported in milliseconds against today's renderer on the same
  machine, with the method.
- A plain list of what looks wrong or unfinished, with the frame that shows it.

The owner judges this by playing it. Frames and films are for catching mistakes
before he does; they are not the verdict.

## 12. Changes made while building

Each change from the numbers and methods above, with the reason. The code is in
`src/games/jumping/world3d/`.

- **Stage 2 room: the Assessment wing, not the Concourse.** The Concourse's
  level has no lighting at all (it is lit by day), so it cannot be shown at
  night with lamps without editing its level. The Assessment wing is a night
  room with six lamps, three ladders, five course doors, a bulkhead, an
  evaluation board and placards, which covers everything stage 2 asks for. The
  Concourse goes with the day stage.
- **Wall share 0.15, not 0.3.** At 0.3 a lamp's pool on the wall came out at
  1.6 times the ambient wall; in `nick-1.png` the pool body is about 1.4 times
  its wall (measured on the image), and today's game about 1.2. 0.15 gives 1.4
  with the beam. At 0.3 the pools competed with the decks.
- **Solids take half a lamp (share 0.5)**: structure, crates and shades. At
  share 1 a lit top reached its material's full day value and read as a pale
  cream slab; the prototype's lit tops and `nick-1.png`'s sit near half their day
  value. Figures keep share 1 (the robot is lit white under a lamp, as today);
  the wall stays at 0.15.
- **Wall lights show their own colours at all times** (floor 1, lens and
  ring), as today's renderer shows them. The first fix, the 0.65 LED floor, still
  left the five lights under Quarantine III's middle deck darker than today's
  pale lenses, because the deck truly shadows them from the lamp above.
- **Art on the wall takes all of a lamp** (lettering, graffiti, indicator lights
  and gauges, share 1), while the wall itself keeps 0.15. Today's lighting
  brings wall art under a lamp to its own colours; at the wall's share the
  "25" in Quarantine III stayed a dull olive instead of its yellow.
- **Night light colour (checkpoint 1 review).** The room's ambient light at night
  is cool: the ambient level times (0.70, 0.87, 0.94), which puts the unlit
  Quarantine III wall at about (50, 67, 73) against the lead's aim of
  (52, 68, 74). Lamplight on what it lands on is (1.0, 0.90, 0.76): at the
  lead's (1.0, 0.93, 0.80) the shafts stayed teal grey; at (1.0, 0.82, 0.60) the
  white robot went beige under a lamp. The light in the air on the wall (beam
  and glow), which never falls on figures, is a deeper amber, (1.0, 0.75,
  0.45). Day stays neutral.
- **The beam is half today's strength at night, and the glow twice.** Light
  inside a cone is flat, so a shaft cannot fade along its length as
  `nick-1.png`'s do; with today's beam the long shafts lifted most of the cool
  wall to an olive grey and the dark wall that makes the night was lost. Wall
  share 0.25 was tried for warmth and was worse for the same reason. The glow
  is today's gradient at the lamp, doubled because against the darker wall
  today's halo all but vanished; it carries the warm light near each lamp.
- **The back wall and the art on it take a lamp by the side view's wedge**, the
  beam's own shape (anything within 5 units of the wall, so plates too); solids
  keep the true cone. The true cone met the wall in an arch inside the wedge,
  two nested shapes per lamp, and for a narrow spot the arch began hundreds of
  units down the beam.
- **The lamp is today's bell as a solid**: the side-view profile of
  `lightFixture.ts` turned round the aim in 12 flat facets, its lens a disc 1.5
  proud inside the rim, on one slim straight arm (1.8 square) back to the wall.
  No bracket and no wall plate.
- **Deck fronts are divided into bays**: every thin (up to 45 units), plain,
  free-standing rectangle, whatever its material (Quarantine III's decks are
  earth, and `nick-1.png` divides exactly those), is split into equal bays as
  near 90 units as a whole number allows, by a 2 unit joint one step darker than
  the front (its end value), on whole units. Nothing else is added.
- **The wall's hairline grid was measured, not changed**: at 400% a grid line sits
  2 levels below a wall of 62 here and 3 below 74 today, the same weight or a
  little quieter.
- **The deck and eye are section 4's numbers**, built as given. (The eye first
  followed the robot's height, as section 4 then said; it now belongs to the
  camera alone, below.)
- **The switch is the address only** (`?renderer=3d`), as section 9 now says, and
  the live comparison is built: `V`, `P`, `H` and a Levels button in a small bar
  at the top right; the preview save is `lab-3d-preview`. A course opened from
  the library keeps the switch.
- **The beam is the light above ambient**, as today's renderer adds it:
  `haze * cone * (1 - ambient) * beam`. Without the `(1 - ambient)` factor the
  beam was half again as strong as today's.
- **Depth is ordinary perspective depth** (near `D - 300`, far `D + 300`), not a
  depth linear in `z`. Perspective depth interpolates correctly across a face;
  linear depth does not.
- **Flat art is placed per plane by a 2D transform** whose offset is rounded to
  whole canvas pixels, and solids get the matching rounding interpolated between
  the cut, play and wall planes. That keeps today's pixel snapping (crisp
  lettering, 2x art pixels) on every plane, and solids meet the art drawn on
  them without a seam.
- **Every face that crosses the play plane is cut there** (`MeshBuilder`). The
  rounding bends at the play plane, and across a face it runs straight between
  the face's corners, so a floor's top from the cut to the wall took none of the
  play plane's rounding while a plate's pad on it, its corners nearer, took
  some. The two parted by up to most of a pixel; on a floor seen at a glancing
  angle a pixel is several units of depth, so a pressed pad 0.15 proud and a
  housing 0.1 proud went under the floor, and came and went as the camera moved
  (the owner, 2026-12-13: "The recess just pops in and out", in Tower and
  Boxes; on a Mac's finer pixels it rarely showed). Cut at the play plane, every
  solid takes the same rounding at every depth, and a face a hair proud of
  another stays in front of it. The edge both faces share is cut from its
  nearer end, so neighbours meet without a crack. Balls are left whole: nothing
  lies flush on one.
- **Structure shadows: today's shadow geometry, per lamp, into a mask** over the
  side view (`lampShadowGeometry`, one layer per lamp, at the light field's
  resolution), read at a fragment's `x` and `y` nudged three quarters of a unit
  along its normal. Same shapes as today by construction; the polar map is not
  needed for that.
- **Loose shadows: six faces of distance and identity around each lamp** (a cube
  map in all but name, 512 square per face) instead of the polar map. The maps
  are fixed to the lamp, not the camera, so edges do not shimmer as the camera
  moves, and any spread costs the same. A lamp's own shade and arm never shadow
  its own light (they enclose the bulb).
- **The lens stands 2 units proud of the shade's rim.** The eye is above the
  room, so a lens flush with the rim faces away from it and could not be seen;
  today's art shows it as a lit strip, and so does this.
- **Door frames are plates.** Today's 3 unit frame (7 with hazard stripes on a
  bulkhead) shadows the wall like any plate on three sides of the opening.
  (Superseded in section 12: doors and plates are drawn flat on the wall.)

Stage 2 measurements (Assessment wing at World I's door, 1600 by 900 at device
pixel ratio 2, hardware Chrome on an Apple Silicon Mac, 400 frames, two rounds,
with section 4's new numbers): a whole frame, from the start of the game's
animation callbacks to the end of a `gl.finish()` after them, has a median of 2.1
to 2.3 ms with today's renderer and 2.4 to 2.5 ms with this one (p90 2.5 against
2.7). The renderer's own CPU time is 0.9 ms today and 1.2 ms here (recording
0.75, building 0.27, submitting 0.16).


Stage 3 changes (day rooms and water):

- **The sun's map is two layers over the side view in sight**: the nearest
  authored structure along each sun ray, and the nearest loose solid (crates,
  balls, slabs, figures, plates) with its identity, so a receiver never shadows
  itself. It is a parallel projection along section 6.3's `SUN`, 2048 square,
  whose rectangle is snapped to whole texels of a size that changes only with
  the zoom, so shadow edges hold still as the camera moves. `DAY` is built as
  given: shade 0.88, sun 1.0.
- **Only authored pieces cast in the sun**, not the room's enclosure (the floor
  mass, ceiling and side walls the renderer adds round a level). The sun comes
  from above and in front, so the enclosure's ceiling put most of every room in
  shade and its side walls cut the room's edges into hard steps.
- **Stone's day top is `#e4dcc9`** (section 2a's warm pale cap) over its own
  cool grey front; other materials keep their own form values by day. At night
  tops are as before.
- **Crates and balls are their own shadow casters**; the prism stand-in is gone
  for both. (The first crate here interpreted the prototype's; it was replaced
  by the prototype's own, below.)
- **A ball is a smooth sphere** (16, 24 or 40 steps by size) about the play
  plane, shaded in the prototype's flat bands by the room's real light: a
  turned-away band at 0.86 of shade, a shaded or lit body, and a small warm
  highlight where the sun meets it squarely. Today's mark (a dark dot at 0.52 of
  the radius, and the heavy ball's two pale dots) is on its facing half and
  turns with the roll.
- **A floor pressure plate is two slabs**: today's base (its length plus 3 at
  each end, 3 high) and pad (3 high, sinking 4 when pressed), 42 and 48 units
  across the middle of the floor's depth. At night the pad has the 0.65 floor
  of the wall lights; at floor 1 the five pads in Quarantine III read as pale
  cream trays rather than amber. Wall and ceiling plates stay today's art.
- **Water's top is a pale surface (`#c9e2ec`) through the room's depth**, along
  each open span of the water, following the waves; it casts nothing. Today's
  tint and waterline are drawn at the cut, over everything in the pool, so the
  pool's front meets the terrain fronts beside it.

Stage 3 measurements (same method as stage 2): Boxes by day has a frame median of
1.1 to 1.2 ms today and 1.5 to 1.6 ms here (p90 1.4 against 1.7 to 1.9). The
Assessment wing at night is now 2.1 to 2.3 ms today and 2.7 to 2.8 ms here
(p90 2.3 to 2.6 against 3.0 to 3.1); the renderer's own CPU time there is 0.9 to
1.0 ms here.

Changes after the lead's second message (the owner's two instructions):

- **The eye belongs to the camera alone**, as section 4 now says: `V` is the
  view's centre less `LENS * tan(PITCH)`, with no clamp to the robot. Checked
  in a course too small for the camera to move (`nine`), at rest and then
  during a jump, a crouch and a few steps, with the frame held: the camera's
  numbers were identical, and outside a box round the robot the only pixels
  that changed were the robot's own sun shadow on the floor (the jump) and the
  course clock starting (the steps); the crouch changed nothing. The old eye
  would have moved the whole room there: the robot's middle stood about 160
  units below the view's, well past the 69 it allowed. The camera's own moves (look-ahead, crouch pan, landing
  settle) move `V` with them by construction; that was not filmed.
- **The crate is the prototype's**, matched: its cube where `addCrate`,
  `crateDepth` and `crateFront` put it; a top 14 units of lightness above the
  body and every other face 6 below (its facet ramp, chroma eased in the darks);
  on a light crate the shader's 13/70 corner plates (`#6b757a` on a top,
  `#3d474d` on an end), the inset (times 0.925) and the front lip (times 1.06,
  the first 0.035 of the depth) on its top and ends; its light crate's front
  from `lookTargetCrate.ts` (body `#b2a28d`, top strip, foot, panel, corner
  plates, tag and lockup on a branded crate), drawn square within a thousandth
  of a radian as its front is; its heavy crate's front as the prototype draws it,
  which is today's, painted bevels included. Beside the prototype at 400% in
  Boxes, at rest and tumbling, the colours of the top, bands, inset, front and
  plates are the same values; what differs is the light and the shadows, the
  eye's height (the prototype's follows the robot), and the lip, which is under
  a pixel tall from this eye and comes out blended where the prototype's is a
  whole pixel.
- **A crate deeper than the room ends at the wall**, with its back plates
  against the wall at the size of its front ones (bands measured from each end
  in the crate's own side). The prototype lets such a crate run on behind the
  wall and its back plates show over it; here the cube stops at the wall, and
  the top looks the same. A crate no deeper than the room (148 units) is laid
  out exactly as the prototype's.
- **The heavy crate's front keeps today's painted bevels**, exactly as the
  prototype's does. Settled, not open: the owner's "really good" covers the
  prototype's crates whole, so this is the one place section 3's rule on bevel
  strips gives way.

Changes after the lead's review of bfb7a31:

- **A lamp on the wall is warm light on a cool wall.** The lit wedges had the
  right step in lightness (1.37 times the unlit wall) but read as paler teal:
  the warm lamp colour times a blue-grey wall stays blue-grey. The wall itself
  and the plates on it now take a lamp in a warmer colour of their own,
  (1.0, 0.62, 0.34); the art on the wall keeps the lamp's (1.0, 0.90, 0.76),
  since in the warmer colour pale lettering went ochre. With wall share 0.17
  and the beam at 0.4 of today's (from 0.5), an unlit Quarantine III wall of
  (50, 67, 73) lit by one lamp or several is (78, 86, 84): 1.32 times its
  lightness (L* 27 to 36), and 1.31 in the Assessment wing. Lower shares with
  this colour gave 1.26 to 1.29. Lamps still combine by the brightest, so an
  overlap is no lighter than one lamp. The unlit wall, fronts and lit tops are
  unchanged.
- **No hairline grid on the wall.** The 3D renderer leaves out today's 20 unit
  measurement grid on the course wall and on loose panels, by day and at night;
  the panel joints, finishes and stains stay. Neither the prototype nor either
  reference has it, and by day it turned the wall into graph paper.
  (`drawLevelBackdrop` and `drawLoosePanels` take a `fineGrid` switch, on by
  default, so today's renderer is unchanged: nine scenes pixel-identical.)
- **The camera's own small moves, filmed** (Assessment wing: a crouch pan,
  look-ahead running each way along the deck and off its end, the landing
  settle, a crouch on the floor; 760 frames with the camera logged each frame).
  The room moves with the camera alone and nothing jumps: look-ahead ramps
  1.7, 3.4, 5.0 and 6.7 units a frame up to 6.7 and back down to rest the same
  way, the landing settle is one step of 3.4 then two of 1.7 back, and every
  step is a whole canvas pixel (1.68 units at this zoom). One long frame
  remains open for stage 5: about 150 ms at the first key press in 3D. None of
  the renderer's record, build or draw time grows there (the gap is between
  frames, not in one), today's renderer has no such frame, and it does not
  happen when any key was pressed earlier, so it looks like first-input work in
  the page or browser rather than the renderer's drawing; not yet proved.

Stage 4, every indoor course and facility area:

- **Every indoor room now draws in 3D**, all 57 of them; Exit II is a
  landscape and waits for stage 6. Lighting regions no longer fall back at
  night (Orientation, Exit I): today's air field (Night and Day regions, and
  daylight through openings with the rock's shadows) is drawn over the lamp
  mask's rectangle and sets each face's ambient, cool in Night regions as the
  rest of the 3D night, neutral at the Day level (0.95) in Day ones. A face
  reads the field 4 units off itself: a texel straddling rock and air striped
  the rock's sloping tops at 0.75. The robot and wall lettering take their
  region's materials, as today.
- **Gates and lifts** are prisms through the room's depth, moving with the
  mechanism, today's art on their fronts at the cut.
- **Plates on any face.** Pressure plates on the ceiling or a wall, and gravity
  plates on any face, are slabs like the floor plates: today's base and pad (or
  emitter) on the face they are mounted on, across the middle of its depth. A
  live emitter keeps the 0.65 floor at night, as a pressed pad does.
- **Force fields** are a translucent sheet through the room's depth along the
  band's middle, in the field's core ink at 0.42, lit by itself, with emitter
  rails through the depth at its ends; the field's art draws at the cut, the
  sheet's near edge. Seen almost edge on, the sheet shows as a sliver that
  widens toward the edges of the view. Translucent meshes test depth and leave
  it, so a robot standing in a red field still draws.
- **Pipes** are tubes of their size 1 unit off the wall, swept along today's
  centre line through its elbows, in 12 facets that take today's lit, body and
  shaded colours by which way they face (lit toward the upper left), with
  flanges and straps as bands and bolts on the wall; rust stays on the wall.
- **Loose panels** leave on the wall only what is behind them (the void, its
  services, the frame's shade, the empty bolt holes, the stains) and hang as
  3 unit plates turned about their bolt as today, leaning off the wall away from
  it until the dropped corner stands 5 proud. The face is the wall's paint and
  takes the wall's share of a lamp by the wedge (as a solid it took the half
  share and read far paler than the wall). The joints' lip and shade are marks
  on the face; the painted shadow and painted edge strip are gone.
- **Far lamps leave the wall's fittings out of their shadows.** A pipe or panel
  shadows the wall only in the light of a lamp within 420 units of it. A far
  lamp's light grazes the wall, and its shadow cube's texels smeared a panel's
  shadow into a staircase tens of units long (Quarantine III's corner lamp,
  1,650 away, threw one 100 units off in steps of about 65).
- **Charging bays and pods** are housings: today's capsule shell as a ring
  round the recess, standing from the wall to 20 behind the play plane so
  the robot sleeping in it is inside it, its outer faces and the recess's
  lining in form values, the sill a block across the mouth, the cradle on the
  wall at the back, and the glass cover and bezel on the housing's front.
  Before, the housing was on the wall and the cover on the play plane, 106
  apart, and a lamp's shadow cut across the robot in the glass.
- **Robots, shovebots and headlights, EMP and switching** need nothing new:
  the 3D frame draws them from the game's state each frame (headlights are
  lamps among `sources`, which fade as today's do; wall lights, gauges, plates
  and fields show the switch and power states). Rbot in Spelunk and Quarantine
  III is checked in frames; an EMP and a power-down have not yet been played
  through in 3D.

Changes after the owner's "biggest issues currently are around light and shadows" (sections 6.1 to 6.3 rewritten):

- **All light is the side view's light.** Each lamp's light is today's field:
  `lampShadowGeometry` over terrain, mechanisms, crates, balls, robots and the
  player, drawn into its layer of the mask at today's light-field resolution and
  read at each surface's own x and y (just off it, along its side-view normal).
  The wedge is today's 2D cone for every surface; a surface turned in the side
  view (a top, an underside, an end) takes a lamp only on its side toward it,
  and fronts and the wall take their share. The per-lamp shadow cube maps, the
  sun's depth map and the shadow-only figure prisms are gone, and with them the
  two-edged cones, the staircase edges, the giant far shadows and the floor
  ellipses. Q3's Rbot in the floor lamp's light is lit as today's is.
- **Loose things cast at night.** Today's game draws its lamps with
  `structural` shadows (the default of `WorldRenderer.render`), so in today's
  frames crates, balls and figures cast no lamp shadow. Section 6.2 asks for
  them, so the 3D frame casts them as today's `full` setting does: a band across
  the floor and a streak up the wall, through the room's depth, each group's
  own outline kept out of its own shadow. A limb outline that today's
  triangulation refuses (the robot climbing out of Ascent II's hatch winds one
  the other way) is turned round, or left out if it still cannot be filled.
- **Structure's fronts at the cut take no lamp and no sun** (share 0). Today's
  terrain stays dark in a lamp's light, and a deck reads as a dark front under
  a lit top. By day a roof light's shaft across a front read as a warm patch on
  the grey (LAB's right-hand block), which the prototype's fronts never show;
  the cut is the section, and its fronts stay in the room's shade.
- **The beam is drawn on the wall**, the same wedge as the wall's light, and the
  glow stays at the lamps' bulbs.
- **Wall fittings' slim shadows** are geometry: each pipe (in straight pieces
  along its centre line, standing proud by its standoff and size), loose panel
  (each corner by how far its face stands there) and facility board or placard
  (3) is swept away from the light, by as far as it stands proud, into the
  mask's second channel, which only the wall reads. The far-lamp limit of the
  cube maps (420 units) went with them.
- **Day is cool shade and warm shafts.** Shade (0.91, 0.93, 0.95) gives the
  plain wall (215, 221, 221) against the prototype's (215, 221, 222). The
  spec's sun (1.0, 0.97, 0.89) gave the cream band (236, 230, 207), yellower
  than the prototype's (237, 233, 219); (1.0, 0.985, 0.94) matches it. The
  slots are the prototype's, from x 290 every 2640 (the 820 slot, and the 58
  slot 120 before it), from the room's top (y 0) along today's 25 degrees;
  structure cuts them with today's day shadows, and crates, balls, robots and
  the player in a shaft shadow along the sun. At 25 degrees the 820 slot's
  shaft is a broad leaning band, about half the width of a view at Boxes' zoom,
  where the prototype's 63 degree bands are long thin rakes: the angle is left
  for the owner (section 6.3).

Changes after the lead's review of edc31d5:

- **Narrower roof lights.** The 820 and 58 slots at 25 degrees put sun on about
  half of a view, a cream wall with grey stripes. They are 410 and 30 now (the
  30 still 120 before the wide one, same 2640 module and angle). Measured over
  the top half of the view: Boxes 26% sun to 63% shade, Balls 25% to 67%, LAB
  29% to 62%, with one shaft and its narrow sliver in each.
- **The glow fits the wedge.** The glow is centred on the bulb (the lamps'
  plane) but cut by the wedge as it lies on the wall, so it shows one edge, the
  wall's. Left as it is: the wedge's apex on the wall sits a few units above
  and toward the vanishing point from the lens, because the bulb hangs 126
  units in front of the wall; at 400% the light seems to start just behind the
  shade.
- **The open exit's chevrons** draw over its doorway in a course, faintly
  readable in the dark (exposure 0.65), as today's; only facility doors had them.

Stage 4, first pass over every indoor room (survey of all 58 built-in rooms at
their entrances, 3D beside today's):

- **Up to 16 lamps in a view** (raised to every source a valid level can put in
  one, stabilization item 5 below). Spelunk shows 11 at its start and left three
  out at 8. The mask array holds only as many layers as the view needs, in steps
  of four, so a room of a few lamps keeps today's memory.
- **Crates and balls take all of a lamp at night**, as today's props do (their
  base colours wherever a lamp reaches); at the solids' half share they read a
  shade darker than today's.
- **A night ball's far side is one band darker, not unlit**: the light reaching
  the ball at its own point, at 0.86, as the day's shade band. Unlit, a ball
  under a lamp read as a dark disc with a lit wedge (Jk, Lock Out I, Eva).
- **Water's front takes the lamps** (share 1): on the cut's share 0 a night
  pool read a dull grey (Puzzles, Ascent II). By day it is as before.
- **EMP and power-down** were played in 3D: an EMP at night puts the lamps out
  for its 5 seconds and they fade back, and a daylit room failing its D time
  cuts to the powered-down night with the shafts gone, as today's.
- Exit II alone fell back (a landscape with the bus) until "Outdoors" in section 12.

Stage 4, rooms in motion (each mechanism played in 3D and filmed beside
today's: a gate and lift in Spire I, a lift carrying the robot in Coins and
Loopholes, Quarantine II's fields on and off, Lock Out 2's ballast filling and
draining, Ascent II's hatch, a gravity plate's drain room, Drift's floating
crates, Rbot in Quarantine II, a shovebot's headlight in Spire II at night, a
ladder climb, a door walk-through, Orientation's charging pod waking, and a coin
taken):

- **A floor hatch stays open.** The ladder and hinged lid sit at the back of
  the deck. The cutaway exposes the last few rungs as the robot climbs up to
  the sill and moves forward onto the walking surface.
- **A bay's glass and bezel take the wall's share of a lamp** (0.17, not 1). At
  a full share Orientation's pod glass read pale green under its lamp where
  today's stays dark.
- Everything else moved as today's, with nothing popping or sorting out of
  depth. The one open point is the owner's: a loose solid's front split by a
  light's edge (Drift's crates at night, a crate half in a shaft by day).

Stage 5, a lamp's shadows are kept between frames: each lamp's field is built in
world units over the view and a quarter of its larger side around it, and is
rebuilt only when the lamp moves, a structure group it sees changes, a loose
caster it can see moves, or the view leaves that margin.

Changes after the owner's notes on shadows, daylight and slick terrain (sections
6.2 and 6.3 rewritten):

- **Loose things shadow the ground only.** A crate, ball, robot, Rbot or
  shovebot casts its body, not its outline: a figure's box along its hip to head
  axis, from its lower foot to the top of its head, 14 body units across, turned
  as the figure is drawn (wall footing, upside down, a zero g roll); a crate's
  turned square; a ball's disc. The body swept away from the light (each lamp, or
  the sun's 25 degrees) is drawn each frame into the mask's third channel, and
  only structure takes it (the room's solids, gates and lifts, and plates), and
  only within 24 units of the play plane, where loose things stand: a band about
  a crate deep, its edges smoothed over a pixel. The back wall, other loose
  things and the thing itself never take it. Beyond the first surface the strip
  needs no clipping, since that surface's own shadow already covers it. The
  lamps' kept fields now hold structure alone, so a robot running under a lamp
  rebuilds nothing.
- **The day has shadows everywhere.** Today's sun lights the whole room; the mask's
  first channel holds structure's shadows along it as today's day casts them, the
  fourth the roof lights' shafts. A surface the sun reaches is at its full value
  in the cool sky light, one in shadow is 0.93 of that, and inside a shaft the sun
  it reaches is warm. At 0.90 the deck shadows on scaffold2's wall came out at
  0.89 of the lit wall (188 against 210) where today's are 0.95 (219 against 231),
  and read heavier than today's; 0.93 sits between and keeps a crate's strip
  readable on a pale top.
- **Frictionless pieces are glazed on every exposed face through the depth**: the
  face's own value under today's coat (`rgba(120, 196, 232, .8)`), so a slick top
  is pale blue and its ends and underside a step darker. Today's band stays on
  the front.
- **Edge treatments, checked**: a ground cover (Full Tilt's moss, Exit II's grass)
  now colours its piece's tops through the depth in the cover's middle tone, the
  front keeping today's fringe. Hazard trim stays on the front: today draws it as
  a band inside the front's top or bottom edge, the fascia, which is the face it
  describes. Wall plates and pressure plates on any face were already slabs on
  their face; pipes are tubes. The level format has no conveyors. Today's edge
  relief (bevels) is not drawn in 3D.

The owner's next round (2026-12-12):

- **Cast on things, on trial.** The comparison bar's K ("Cast on things: on/off",
  on by default) switches whether loose things shadow each other. A body's edges
  turned from the light are swept away from it into the mask's fourth channel,
  and only loose things read it: crates and balls by their mesh, the player and
  the robots by their planes' identity. The region starts at the body's far side,
  so a thing never shadows itself. To free the channel, the roof lights' shafts
  are now worked out in the shader from the slots' places along the ceiling,
  rather than drawn into the sun's mask.
- **A figure's shadow on a thing.** A figure is slim through the depth, so on
  a ball, a crate or another figure its shadow is a short contact shadow close
  under it (22 along the light), not a strip to the room's end. A ball takes
  it at each point at half strength, a step darker than its lit face; a crate
  or a figure takes it only within 19 of the play plane, so a crate's top does
  and its front does not. Crates' and balls' shadows on each other are as
  before (a ball reads them once, at its centre). Swept the whole way, the
  robot's shadow blacked out the whole ball under it (the owner, 2026-12-12:
  "The way the player casts shadows on objects is too binary"); limited by
  depth alone it was an arc along the ball's rim, which read as an outline;
  at full strength it was a black notch. In the mask's fourth channel a
  figure's shadow is written at one half and any other thing's at one, and a
  whole shadow's swept edges stand 1.5 out from its body so its soft edge
  does not lie on its own ball's rim.
- **No frame goes back to today's renderer over one piece of art.** Art the
  recorder cannot take (a gradient, say) is left out of the frame and named
  once in the console; the frame stays 3D. EVA flickered between the two
  renderers because a floating robot's booster puff is a radial gradient: in
  3D the puff is drawn as flat fills (a pale heart on a grey cloud). The
  owner: "Ultimately falling back to 2D should not be possible. It is useful
  for the level editor but that's it." What still declines holds for a whole
  machine: no WebGL. (A landscape and the bus did too, until "Outdoors" below.)
  The recorder leaves out that one operation alone (stabilization item 3,
  2026-12-14): art drawn after it, on any plane, keeps its clips, transform and
  paint. It used to drop everything after the first unsupported operation, so
  one gradient could take the rest of the frame with it. `unsupported` is still
  the first reason, on which today's WebGL renderer hands its whole frame to
  Canvas; `reasons` names every one, each said once.
- **A lost graphics context comes back in 3D (stabilization item 4,
  2026-12-14).** While the context is lost, Canvas draws. Restored, the 3D
  renderer starts again on it (a new `Gl3D`; the kept scenes, structure and
  textures upload on first use) and the same run goes on, with no reload. It
  used to stay declined ("WebGL unavailable") for the rest of the mount, with
  today's renderer drawing. A frame the GPU cannot draw (a target it cannot
  make, a context lost before its event) is today's renderer's, said once,
  and the next 120 frames are too, doubling with each failure in a row to
  1920; then 3D tries again. Today's WebGL renderer, failing the same way,
  leaves its frame to Canvas. Either used to throw out of the game's frame
  and stop it.
- **Every light source a valid level can put in a view lights it
  (stabilization item 5, 2026-12-14).** A level may author 20 lamps
  (`MAX_LIGHTS`) and 30 robots (`MAX_ROBOTS`, now a named limit), each robot's
  headlight a source of its own: `MAX_LIGHT_SOURCES`, 50. The programs that
  light come in two sets, by their lamp slots (`#define LAMP_SLOTS`): today's
  16 for every ordinary view, and 50, made the first time a view needs more, or
  as a level opens whose `levelLightCount` passes 16 (Escapade, 17), so the
  compile is not a hitch in play. The mask array grows in steps of four, as
  before, up to 52 layers (the sun's field by day takes one). A view used to keep
  the first 16 sources in the level's order (15 by day) and drop the rest, so
  reordering a file could put a different lamp out, and the console said
  "today's renderer draws this frame" while the frame stayed 3D. Lamps combine
  by the brightest, so order changes nothing. A GPU that cannot make the larger
  programs lights the view with the 16 nearest its middle, the same ones in any
  order, and says so once. Cost at 1280x800 DPR 1.5 on the reference laptop's
  GPU (Edge, minified, indicative while other sessions ran): a 20-lamp fixture
  with three headlights in view, 22 sources against 16 at night, 81.7 to 95.9
  draws, 77.1 to 96 MB held, GPU process 35% to 41%, frame CPU p50 4.9 to 5.6 ms,
  60 fps; by day 15 to 22 sources, 82 to 99 draws, GPU 33% to 34%. Escapade
  (four sections) and Tower (three) are unchanged: the same draws and memory
  (50.7 and 50.3 MB), 60 fps, CPU and entry within run-to-run noise. No
  built-in room has more than 16 sources within 1000 units of a view, so no
  existing picture changes. `tests/browser/jumpingWorld3dLamps.dev.spec.mjs`.
- **A doorway is one side step, both ways (supersedes section 8's going in).**
  Going in, the robot eases to the door's middle as today and then, still in
  profile, lifts its far leg once and steps sideways into the opening (0.2 to
  0.85 s) as the dark takes it; coming out it lifts the near leg once. It
  turned its back and walked in for a while; the owner, 2026-12-12: "Door
  animation should always just be a side step. The turn and walk through is
  awkward."
- **Ladders, lighter.** Stiles 3 wide and 6 deep, 18 apart overall, rungs 2.5
  high, in a steel between today's ladder grey and the heavy first pass
  (`#788788`, rungs `#869592`). They were 4, 8, 20 and 3 in `#64727a`: the
  owner, "Ladders are much better but are too dark and heavy now."
- **Emitter heads on the back wall (supersedes "Emitter rails").** A force
  field's emitter at each end is a head on the back wall, standing on the
  surface the field ends on: today's cap (12 across, 8 out of the surface), 20
  proud of the wall, with the cap's pale bar and its lens bar on the front and
  the lens along its inner face. From the head a thin lens strip, flush, runs
  across the surface to the cut: the slot the sheet leaves by. Live, the lens
  is its own light. Rails through the whole depth were bumps across the
  robot's way (the owner: "Forcefield emitters look like they should be solid
  but aren't"); flush strips alone had no presence ("Emitters as flush strips
  doesn't look cool"); a dark channel on the wall joining the heads was tried
  and taken out ("I like what you did with the emitters. Except the really
  dark band on the back wall"). Today's cap art is no longer drawn at the cut;
  the field's own art is given the field with its caps moved out into the
  surfaces, clipped to the field, so the beam runs surface to surface.
- **A floor plate sits on its floor.** A plate is let into its face and its
  pad is flush when pressed, so a plate the level has a little under the floor
  (Buoyancy's, on its pool's sloping floor, is nearly 2 under) was buried
  whole once pressed: the owner, "In buoyancy you can't see that the ball
  underwater is pushing down a pressure plate." A floor plate not mounted on a
  mechanism takes the highest of the floor under its ends and middle (within
  6) when that is above its own height. Drawing only.
- **Resting on a ladder (drawing only, both renderers).** A climber that stops
  eases over 0.24 s out of its stroke into one stance: both feet on a rung,
  hips 27 above it, both hands on the rung four above (56), just over the
  head; the body moves at most half a rung from where the climb has it, and
  rejoins the stroke over 0.16 s when the climb goes on
  (climbables.ts `ladderRestRung` and `ladderStance`, `anim.ladderRest`). The
  rung is picked once, where the climber stops, and held until the stroke has
  fully taken over again: picked afresh as the stroke moved off, it flipped a
  whole rung on the first step of a restart and the limbs jumped up to 14 in
  one tick. Stopping again before then, where another rung would be picked,
  blends out first and then settles onto that rung. Frozen in its stroke it
  could hang by one high hand with a knee at its hip: the owner, "When the
  player stops on a ladder the model should shift into a natural position.
  Sometimes it looks super awkward." No stance where the ladder has no such
  pair of rungs in reach, while boarding from the top, or hanging.
- **Outdoors: Exit II is drawn in 3D.** The last level went back to today's
  renderer whole (the owner, 2026-12-12: "The final level drops back to 2D").
  A landscape's sky is today's sky and clouds, which have no depth of their
  own, drawn each frame for the view on the back wall's plane (the clouds
  drift against the camera as today's), fully exposed, taking no shadow; the
  kept wall holds only the cave's and the buildings' walls. The ground and the
  rocks are structure as anywhere, with the sky behind them. The bus is a
  solid (below). Nothing now declines but a machine
  with no WebGL. A bus ending after a level whose goal is not the bus is still
  its own Canvas scene (UntitledJumpingGame.tsx).
- **A crate's or a ball's shadow on a ball covers it by degrees.** A ball
  read those shadows once, at its centre, so it went dark or light all at
  once as one reached it (the owner: "When pushing balls around in escapade
  the shadows are sometimes peculiar and binary looking again"). It now reads
  them at its centre and at four points 0.6 of its radius round it and takes
  the average over the whole ball: no slab across it, and no pop. A figure's
  shadow is written at one half in that channel, and so is the middle of any
  other shadow's soft edge, which drew a thin dark line along a ball's shadow
  on its neighbour: a point is taken for a figure's shadow only where the
  mask is one half all round it.
- **Water tints everything below the waterline, a big thing's front too.**
  The tint at the cut was tested in depth just in front of a climbing robot,
  and a ball over 67 across or a crate that size stands further forward than
  that: afloat, a ball's middle and a crate's front showed through untinted
  (the owner, of balls on Exit II's lake: "Not optimal"; "Same for boxes").
  It is tested just in front of the cut now, in front of everything in the
  pool. The tint is cut to the pool's open space, so it still covers none of
  the structure's cut face.
- **A ball's bands and highlight change by degrees as a lamp takes hold.**
  The bands' direction and the warm highlight were switched by the lamp's
  strength at the ball's centre, so a pushed ball went from two bands to
  three, and its bands turned, all at once (the owner: "It should fade
  between them"). The lamp's hold on a ball now runs from nothing as the
  ball first touches the lamp's edge to full when it is wholly inside; the
  bands turn from the sun's direction to the lamp's and the highlight comes
  up with it.
- **Every ball is centred on the play plane.** A ball too big to stand
  behind the cut was stood back in the depth, so the eye's pitch drew its
  outline a few units higher than the outline the game's contacts use, and
  the robot's hands pushed at air short of it (the owner: "Why don't the
  player hands touch the ball?"). A big ball now comes forward through the
  cut, its outline where the contacts are; water's tint is tested in front
  of it.
- **Ground cover stands in rows through the depth.** Tufts were on the
  fronts at the cut only, a fringe along a flat green top (the owner:
  "ground cover needs to be more 3D now"). Four more rows of the same cover
  stand on their own planes back through the room (z -6, 30, 66, 102), their
  roots between the first row's, lit as the room's art: the top reads as
  planted ground, the last row against the sky or the wall, and the robot's
  feet are in the grass. The side view's own row is unchanged.
- **The bus is a solid standing on the ground (bus3d.ts).** Today's rear
  view hangs in front of the ground, its wheels 32 below the ground line; on
  the play plane of a room with depth that read as a bus sunk into the grass
  (the owner: "the bus at the end isn't right at all anymore. It was
  optimized for the 2D look"). In 3D its back is at the cut and its body
  runs back through the depth nearly to the ground's far edge: a roof with
  rounded shoulders, flanks in the cream and the green skirt, four wheels on
  the ground, and the ground under it in its shade. The rear view on its back
  is today's, laid out to stand on its wheels: everything below the rear
  window is closed up by 32 so the roof stays where the solid body the robot
  can stand on has it (drawBusStanding). The side view's layout and its
  ending's timing are unchanged, for the studio and the Canvas ending.
  The robot boards through the bus's side at the play plane, walking on into
  the body, which hides it; it is not turned or faded as at a door. Leaving,
  it first shrank on today's timing up the ground's top and sank behind its
  far edge, which read as a bus sinking into the grass (the owner,
  2026-12-14: "it needs a curb and a road. But the illusion of it driving off
  into the distance over a hill just isn't working"). That ending is now its
  own design, docs/jumping-bus-ending.md: the stop is paved (sidewalk, kerb,
  the road in a bed the level cuts), and since the camera is too nearly
  orthographic for the room's depth to show distance, the distance is
  painted on the sky's plane behind the ground's far edge (a hill with the
  road climbing it, poles, a paler ridge). The bus drives back along the real
  road as a solid to the far edge, then on the painted road as art on the
  sky's plane, its body projected toward the vanishing point as the solid's
  was at the hand-over, then turning to the painted road's heading as the
  road bends, and over the crest. The sky is tested in depth far behind the back
  wall's plane, so the bus and the painting are seen past the ground's edge.
  The recorder cannot draw gradients (it leaves the art out, and with it
  everything after on that plane), so the road's fade is flat bands.
- **The lamps are on the wall (polish D).** The 3D shade hanging at `LAMP_Z` in
  front of the wall is gone, and with it `LAMP_Z`: every lamp and floor spot is
  today's bell drawn on the back wall, turned as today's, its lens bar at the
  light's origin, so the wedge starts at the lens with no gap or offset anywhere
  on the screen. The glow is centred on the wall with it.
- **Lamps by day.** A lamp's wedge in a day room is a small shaft: what the lamp
  reaches, cut by structure as at night, takes the roof-light sun's warm full
  value, a surface in daylight shadow included, and loose things in it cast their
  ground strips from it. The sun's mask is the layer after the lamps' (so 15
  lamps by day). The glow shows at the bulb by day at today's night strength.
- **Night balls are the day ball under a lamp.** The bands follow the direction
  to the strongest lamp reaching the ball (the sun's direction when none does,
  in the cool ambient), the side turned from it is one band darker (0.86, split
  where the day ball's is), and a warm highlight shows where a lamp meets it
  squarely. The light is read at each point of the ball, as the player's is,
  so a ball crossing a lamp's edge or a shadow's is part lit (the owner,
  2026-12-12: objects "just switch instead of being partially lit like the
  player"). Two things are still read once, at the ball's centre (passed
  exactly from its corners): the bands' direction, so they stay one form, and
  the shadows loose things cast on each other (on trial), which read point by
  point cut a pile's balls into slabs. The day ball is unchanged.
- **What sits on the front of structure stands in front of it (polish C).** A
  rope's pins were drawn on the play plane but in front of the structure in
  depth. They are now on the play plane in depth too, with their rope (the
  owner, 2026-12-12: "Rope anchors on terrain should be mid plane
  consistently"): on a deck's top a pin shows on the top, part way back, and
  the part of it inside the solid is hidden. Wall lettering and screens that sit just under a
  deck slide down the wall until the deck's lower edge cannot hide them from the
  current view, with a unit to spare. The eye is always above the view (its foot
  637 units above the view's middle), so only what is under a deck is ever
  hidden, by up to about 18 units at the view's foot; the slide follows the view
  rather than a fixed worst case because tall rooms show more of the room. It
  stops when the art's middle would meet what is under it. ascent2's DRAIN is now
  clear of its shelf but sits in the pool, where the water's top surface covers
  it: that is the water's (F).
- **Night balls, corrected.** Their light comes from the lamp's side-view
  direction leaning 35 degrees toward the eye, so the band edges curve round the
  ball as the day ball's do, rather than crossing it in straight chords. Lamplight
  on a ball is eased most of the way to white (`[1, .97, .93]`), so the pale teal
  ball reads as itself lit rather than olive.
- **Dropped detail restored (polish A).** Terrain and decks keep today's wear
  (lows, highs and chips) but not today's light and dark edge strips, which the
  solid's own faces now give. The per-bay deck seams are gone. A mechanism's box,
  like every solid with today's art at its front, starts a tenth of a unit behind
  the cut: at the cut exactly, the box's front tied in depth with the art and hid
  the gate rungs and lift slats. Pipes take today's bands by where a facet shows
  across the tube (lit 0.24 to 0.56 of the radius toward the light, shade 0.2 to
  0.64 away, the body at the middle and both edges), on 24 sides so the bands are
  as narrow as today's. The top rung of a ladder sits on the rails' snapped top,
  in today's too: snapped alone, a long rail and a short rung keep their own
  middles and can round to different rows, so the rails poked a pixel above the
  rung in some rooms. Tower II's paint stain under the lift loses its top to the
  lift: that is the wall the lift hides from an eye looking down, as for wall
  lettering, and is left so.
- **Emitter rails (polish B, revised).** A force field's emitters are rails
  through the room's depth at each end of the field, as its sheet runs. They
  were ten-unit caps at the front for a while; the owner, 2026-12-12:
  "Forcefield emitters should extend backwards. They currently are just flat."
  A rail carries today's cap art (lens bars included) on its front, drawn again
  clipped to the caps. Today's lens bar is the edge of a lens: a strip along
  the rail's inner face through the depth, the slot the sheet leaves by, in
  today's bright ink and its own light while the field is live, and today's
  pending or off ink, lit as the rail, otherwise. A live sheet also shows
  where it meets the wall: today's beam between the rails again on the wall's
  plane at 0.55, behind the sheet. With only the near edge drawn the field
  read as a flat beam in front of rails with nothing over them.
- **A thing in a field.** The sheet runs through the whole depth, so a thing
  standing in a field is in the middle of it. The field's near edge (today's
  art, at the cut) and the part of the glass sheet in front of the thing are
  drawn over it; the rest of the sheet and the far edge are behind it. The
  sheets and the near edge are drawn after everything that can stand in a
  field and tested in depth where they are. They were tested behind the play
  plane for a while, as today's draws a field before the things in it; a ball
  half way through then covered the whole field and read as standing in front
  of it (the owner, 2026-12-12: "Consider how an object should look when in a
  forcefield"). A figure on a light bridge stands on the band's top, its soles
  in the glow.
- **Loose panels' edge (polish E).** Today's dark lower edge is the panel's
  thickness showing three units below the face. The slab's own lower side faces
  down, away from an eye that looks down, so the face is drawn again, dropped
  three units, just behind itself in the thickness colour, leaving today's band.
  The thin edge marks stand 0.3 off the face rather than 0.05, so they no longer
  break into a dotted hairline against it.
- **One waterline (polish F).** Water's top is glass at half strength rather
  than an opaque pale plate, so a pipe, a gauge, a ladder, a floating ball or
  wall lettering in the pool shows through it instead of being cut by its band
  (ascent2's DRAIN reads again). Water's front tint wins the depth test against
  everything in the pool, a ladder and a climbing robot included, as today's tint
  is drawn over all of it. The bank overshoot no longer shows once the top is
  glass.
- **Faces of one solid agree at night (polish G).** Three causes, three fixes.
  A solid's faces through the depth read a level's lighting regions a few units
  inside the solid, as its front at the cut does, not in the air above them: a
  top reading the hall's Day air read as a pale shelf on today's dark floor
  (Orientation, exit1), and now stands one step above its front. At night a
  solid's tops and ends take 0.4 of the solid share of a lamp: a top faces a
  hanging lamp squarely and read as a bright pale tab beside a front that takes
  none (Ascent, Quarantine III). The night air's cool lands in full on the wall
  and the art in the room but only 0.35 of it on the cut's fronts and solids'
  faces (the rest neutral at the same level), so wood and earth stay brown beside
  stone as today's keep them (04, rampingup, ascent2, Tower II, jk).
- **Moving structure is lit as terrain (the owner, widening G4).** Gates, lifts
  and every other piece of terrain in motion take light exactly as terrain does:
  today's art on the front at the cut, which takes no lamp and no sun (since the
  polish A depth fix it is no longer hidden behind the box's own lit front), tops
  and ends at terrain's share with the same night easing and region reading, and
  shadows on the wall and the ground as structure. There is no separate share for
  mechanisms. Built as the rule, without a key; the owner judges it by playing. A lit stretch of
  a top ends where the side view's cone ends, so across the depth it ends square
  rather than along the cone's slant (Orientation's lower floor): that is the
  side view's light (6.1), and with the softer tops it no longer reads as a tab.
- **Soft art writes no depth (the owner: the robot vanished against a field).**
  Every plane's art wrote depth over every fragment it drew, its faint parts
  included, so a glow drawn on a plane nearer than the things inside it hid
  whatever was drawn later behind that plane: the robot pressed against a field
  (fixed in 840479f by moving the field's art to depth 30), a crate's top deeper
  than 30 behind the field's glow, a splash inside the water's front. A plane can
  now be glass: its art tests depth but writes none, as the water's top and the
  field sheets already did. The force field's art, the water's front, and a new
  effects plane at the play plane (sparks, impact rings, EMP rings, gadget beams,
  movement effects, splashes) are glass. The power-down warning, drawn around the
  edge of the view, is glass in front of everything. The charging
  pods' covers keep writing depth, since their bezels are solid, and are drawn
  after everything that can stand behind them (the robots in them, the player,
  sparks and beams) rather than a Rbot's cover before the player. Checked in
  motion: the robot against fields from both sides, on and under a horizontal
  field, through an objects-mode field, and with a field switching off and on;
  crates (one heavy, 120 deep) and balls against fields; Rbot and a shovebot at
  fields; gadget beams through a crate and a ball; EMP rings; a gravity plate;
  the waking pod; a doorway; the pool's front with splashes.
- **The lamps' haze over the wall's furniture (polish I).** The haze in a lamp's
  air was drawn just after the wall's own art, before its cables, lettering,
  plates and displays, so a coin meter stayed black where the cone crossed it
  (Tower II) while today's lifts it. It is now drawn after everything on the
  wall and before the pickups and the structure. A light crate's top no longer
  carries its far corner plates: seen nearly edge on, they stood above the top's
  far edge as grey slivers (05, Orientation). Checked and already right in the
  current tree: pickups, coins and gadgets cast nothing (Lock Out I), Lock Out
  2's sign pole keeps its green as the robot's shadow crosses it, spire2's
  pillar edge and 04's hanging block show no sliver or chip. Lock Out 2's pale
  line through the lamp's cone in today's is not matched (left open). Full
  Tilt's top faces carry the moss, and the hazard stripes run unbroken with the
  top's front edge meeting them (polish H, already so since 840479f).
- **Doors and plates flat on the wall (the owner: "There is some subpixel
  weirdness going on with doors as the camera moves").** A door was drawn on
  four planes, each snapped to the art pixel on its own: its frame on a plate 3
  proud, its recess (jambs, threshold, lintel and dark back, 10 deep) on the
  wall, its leaves 4 behind the wall and its chevrons at the recess's back. Their
  parallax against each other is under an art pixel, so the rounding flipped at
  different camera positions: the frame hopped a pixel against the opening, one
  jamb read thick and the other thin, and the recess's jambs, under a pixel wide,
  came and went. A frame 3 proud and a recess 10 deep, 106 back, have no depth
  the eye can see, so a door is now one drawing on the wall, as today's: one
  rectangle for the frame round the opening, laid out on whole art pixels from
  the snapped opening so both jambs and the lintel are the same whole number of
  pixels at every camera position, then the dark opening and over it the leaves
  and seam, or the chevrons. The recess, its leaves' plane and the chevrons'
  plane are gone. The same holds for everything on plates (signs, placards and
  their screens, evaluation boards, clocks, coin meters): drawn on the wall's own
  plane, so they are snapped with the doors and lettering beside them. Plates and
  door frames keep their slim shadows on the wall as if 3 proud. A robot going
  through a door stops just in front of the wall (it used to step 6 behind it,
  into the recess) and fades as today's does. Checked every frame while the
  camera travels: Boot Camp's HOP SKIP JUMP I door and its placard (jambs 6 and
  6 device pixels, the placard 20 from the frame, its screen's layout unchanged,
  frames 5 to 64), jk's clock (70 frames), the pad there (base and pad), Lock Out
  I's lower emitter cap and its lens bars (84 frames) and Orientation's pod
  (bezel against housing, 35 frames). Lamp bells and wall lights were already
  drawn on the wall; gauges and wall lights share its plane.
- **A thing in front of its own shadow (the owner: "the player's feet and the
  bottom of other objects ... should always be 'in front' of the shadow").** The
  strips' band lay across the middle of the depth, 24 either side of the play
  plane, so half of it was nearer than the robot's feet: the strip could sit
  wholly below a planted foot on screen and the robot read as standing behind
  it. The band is still 48 deep but now starts at the thing's own contact and
  runs back toward the wall: a figure's foot line and a ball's contact on the
  play plane, a crate's front bottom edge (its front, or the cut for crates
  deeper than 84). The mask's strip channel says which: under one half a figure's
  or a ball's strip at twice its opacity, over one half a crate's, by how far in
  front of the play plane its front stands; where strips overlap the larger
  value, the most forward contact, is kept. Being in depth, the rule holds on
  floors, slopes, deck tops, terrain walls and in sideways gravity alike. A robot
  stepping through a doorway fades its play-plane strip as its heel contacts
  recede. One climbing a ladder casts no strip (it is at the wall).
  Checked at 400%: the robot standing, walking and landing under Coins' lamp and
  in Boxes' sun, a small crate, the heavy crate and a ball beside it by night
  (Coins) and by day (Boxes, on its slope). The robot on a wall in Which Way Is
  Down is not filmed: the capture tool's patched Sorter did not switch on.

Stage 5, the performance pass (on this Mac, M5 Pro, Chrome; the reference laptop's
run is the owner's, with [jumping-3d-perf-laptop.md](jumping-3d-perf-laptop.md)):

- **The tools.** `profile:jumping-level` gained sizes (`--sizes 1280x800@1.5,...`),
  a browser channel (`--browser`, Edge by default), a `3d` renderer value (the
  level opens with `?renderer=3d`; the bundles the script builds carry the 3D
  switch through `VITE_LAB_3D`, the game's own builds do not), facility areas
  opened at a door, the entry hitch (the longest frame before the first key),
  and traced episodes per renderer that count draw calls, triangles, bytes
  uploaded, GPU memory held and JS allocated per frame. `profile:3d-rooms` runs
  the stage's thirteen rooms at three sizes on both renderers into one folder.
  The "GPU process busy" share is the GPU process's own threads (the command
  work the browser does for the page), as the WebGL renderer's targets measure
  it, not the graphics hardware's time.
- **Where 3D's extra time went,** from a CPU profile of both renderers in the
  same rooms: building every ball's sphere each frame (15% of World I's busy
  time), the strips (each lamp swept and clipped every loose thing in the room:
  up to 11% in EVA), outlining robots across the room for strips, and uploads
  of things that never move (pipes, loose panels, pods' housings, emitter caps
  were rebuilt for the whole room and sent every frame: 670 KB a frame in
  World I) and of the lighting regions' air field (re-cropped and sent whole,
  3.7 MB a frame, whenever the camera moved; today's renderer does the same).
- **The cuts, each checked pixel-identical on still scenes** (the region
  field's change is the dither grain's sub-pixel phase only, now fixed while
  the camera moves within the margin): fixtures built once with the structure
  and kept in its buffer; a ball's sphere worked out once for its size and
  copied; crates and balls outside the view left out; a lamp's and the sun's
  shadow geometry kept on the GPU, the sun's field kept like a lamp's; the air
  field kept over the view and a quarter round it, at the mask's resolution;
  strips swept only for the things in a lamp's cone and between the light and
  the mask (the hull of the lamp and the mask's rectangle, or the rectangle
  swept back up-sun), handed to the mask unclipped (the viewport clips, MAX
  blending makes overlap harmless); things no light can use not outlined at
  all; lettering beyond the view not drawn; each program's lamp uniforms set
  once a frame.
- **Where it stands** (all thirteen rooms at three sizes, one episode each, both
  renderers interleaved; `.local/perf/3d-mac-1` before, `3d-mac-2` after, in the
  worktree). At 1280x800 DPR 1.5, 3D's main thread at p50 was 0.2 to 1.3 ms over
  today's (World I 4.8 against 3.5, Escapade 4.2 against 3.4, Tower 2.9 against
  2.1); it is now within 0.3 ms of today's in every room, lower in Escapade,
  Quarantine and the Assessment wing, level in Spelunk and Spelunk III, and
  0.3 over in EVA, Tower and Concourse (single episodes vary by about 0.2).
  Six rooms measured with three episodes and two sections agree. Every room
  holds 60 fps at every size here. Uploads fell from up to 3.8 MB a frame to
  under 0.4 MB everywhere (Waterline II's water and EVA's and Balls' balls are
  the largest left); the entry hitch is today's in every room (Spelunk III's
  230 ms is both renderers' own). Still above today's: the GPU process's share
  in Escapade (11% against 6.5%, its sixteen lamps' masks: about 790 draw calls
  against 165), and GPU memory, 170 to 236 MB against 110 to 167 (the
  multisampled targets and the mask layers). Whether the reference laptop meets
  the bar is the owner's run to tell.

Effects (2026-12-12):

- **An effect that emits is its own light**: a pickup's collection ring (coins,
  stopwatches, EMP), sparks, gadget beams and pulses. Lit as the play plane's
  art, the coin ring's arc over a floor's top took the shadow inside the solid
  there and drew nearly black. They show their own colours at today's opacity and
  take no lamp, sun, shade or shadow.
- **Dust and spray are matter, not light** (landing and slide dust, debris,
  splash spray): made their own light they read as a pale halo and bright drops
  in a dark room. They take the room's light and shade as today's gives them,
  but no shadow (a plane flag in the shader), so the dark arc cannot return.
- **Plates let into their faces** (section 8, "Standing on plates"): the housing
  an inlaid rectangle flush with the face, the pad proud by today's travel and
  pushed flush by a load, never prouder than the lowest point of a loose thing
  over it (taken from the outlines the strips use), so it goes down with a load
  as it arrives and rises on today's timing after. A gravity plate's emitter is
  flush. Nothing of a plate is drawn on the floor's front at the cut.
- **Pods behind the walking line** (the owner: "Rbot and player pods allow
  walking through the side but they are 3D things now and should act like
  it"). A pod has no collider and walls on its sides would block the floors in
  front of Orientation's and Security's pods, which are routes, so the fix is
  in depth, not physics: the housing's front is now 20 behind the play plane, a
  figure (12 either side of it) passes in front of the pod, and the glass and
  bezel stand on that front. The robot asleep in it stands inside the recess,
  40 back, and steps forward out of it onto the play plane as the glass opens
  (2.45 s to the end of waking), feet lifting in turn; Rbot comes forward the
  same way in its waking pose. A crate deeper than 40 pushed past a pod would
  still cross its front; none in the built-in levels comes near one.
- **Ladders as hardware** (the owner: "Ladders need a lot of work. They feel
  weak now that everything else is so awesome. Maybe they should be mid plane
  but we need to figure out how they allow the player to go through terrain").
  Heavy fixed hardware, not today's lattice (whose 3 unit depth was under a
  pixel on screen): steel stiles 4 wide and 8 deep, 20 apart overall, and rungs
  3 high and 3 deep a step lighter, every 14 from the top as today's; their
  middle at z -26, in front of the walking line and behind the cut, lit as the
  room's other fittings are and laid on whole pixels where the camera stands
  each frame (unseated, the rungs came out a pixel apart in height in turn and
  changed as the camera moved). The climber stands just in front, at -33. Where
  a ladder passes a piece (today's 16 wide box crosses it), a slot is cut into
  the piece from the cut back to -17, 14 either side of the ladder's middle:
  the faces through the depth start at the slot's back there, the slot has a
  back and walls in the piece's own material values (by day the back an end's
  step darker than the front, so the slot reads as an opening), and the front's art is
  left open over it. A bracket ties each stile to the slot's wall at the middle
  of each deck it passes, and a foot plate stands under each stile on a floor.
  The walking surface behind the slot stays whole, so the climber is seen going
  through the deck and steps back onto the whole deck at the top; a ledge beside
  a free-standing ladder is not cut. Its shadows: on the wall, the stiles' and
  rungs' outlines in the fittings' layer, moved along the sun as far as they
  stand proud of the wall, 132, and away from a lamp in proportion to their
  distance from it (132 at 330 from the lamp), as a point light throws them, so
  a stile's shadow is straight and its rungs lie between the stiles'. Moved a
  fixed 132 away from a lamp, a tall stile's shadow was the chord between its
  ends and the rungs fell beside it. On the floor and decks, the two
  stiles as loose bodies in the strips (rungs are left out there: a strip is the
  body swept away from the light, so a rung's would fill the ladder's whole
  width). At night a ladder takes a lamp's light in full, as a figure does,
  over the fittings' night floor: brighter than the lit wall inside a cone,
  dimmer in shadow, part lit across a cone's edge. At a solid's night share it
  never rose above that floor, so it was one fixed tone that all but matched
  the lit wall (the owner, 2026-12-12: "Check contrast on night lighting").
  Physics and routes are as today. A crate deeper than 34 slid over a
  slot would show the slot under its front edge.
- **Ladders on the back wall** (2026-12-13; this replaces the placing, the slot,
  the brackets and the shadows of "Ladders as hardware" above; the stiles, rungs,
  steel, pixel seating and night light there stand). The owner: "I like the
  ladder treatment but there are some things that are awkward about it. What if
  we moved ladders to the back wall? ... The player would always be in front and
  the passage through terrain would be behind the front edge of terrain and the
  player path," then, playing it, "the player should be occluded by terrain when
  climbing a ladder." A ladder's middle is 24 in front of the wall (`LADDER_Z`:
  enough to pass in front of a small or medium pipe and its flanges, as Locks'
  culverts cross its ladders), its feet on a floor under it. Where it passes a piece, a passage 14 either
  side of its middle is cut through the piece from z 44 back to the wall: the
  piece's faces through the depth end at the passage's front there and the
  passage has walls in the piece's own values. The piece's front and its
  walking surface are whole, so nothing a figure, crate or ball stands on is
  cut. A climber stands at the ladder (`CLIMBER_Z`, 3 in front of the stiles):
  it is in front of the ladder, behind the fronts of what the ladder passes, and
  comes out of a deck's top at the back; it eases to and from the play plane as
  it did to and from the slot. Rbot climbing stands there too. On the wall a
  ladder is behind everything that stands in the room, so the robot, crates and
  balls pass in front of it, as today's side view draws them.
  It casts no shadow: no strips on floors (they were what the owner asked
  about on the Assessment wing's Full Tilt floor: "Do ladders cast shadows on
  terrain somehow?"), and none on the wall ("Ladder shadows imply more distance
  between the ladder and the wall than there is. Maybe no shadows?"). A climber
  casts no strip either while it is on the ladder. Not handled: a large pipe (22) that
  crosses a ladder would stand in front of it; no built-in level has one.
- **A lamp's shadow stays with its thing** (2026-12-13). The owner, of the
  Assessment wing's Full Tilt floor: "there are some shadows on the terrain I
  don't understand." The gallery lamp far along that floor grazes it at about 10
  degrees, so the robot's strip from it ran five times the robot's height; the
  door lamp overhead filled in the part inside its own wedge, and what was left
  was a dark strip standing apart from the robot near the far wall. A lamp's
  strip, and a thing's shadow on another thing, now reach no farther than one
  and a half times the thing's own size in the side view (strips3d.ts
  `LONGEST_LAMP_SHADOW`): what a lamp 34 degrees up throws. The sun's are not
  limited.
- **Terrain keeps its edge against the wall** (2026-12-13). The owner: "a few
  contrast issues. Specifically chalk terrain in daylight and the ground in
  dark levels." Measured in CIE lightness on stills, beside the 2D renderer's:
  - *Day wall.* The sky light was (0.91, 0.93, 0.95) with a 0.93 step in
    shadow, so a wall in shadow was 0.86 of its colour where today's is 0.95:
    L\* 79 against 87 in Full Tilt, and every material lost about 6 against it.
    Now (0.94, 0.955, 0.97) with today's 0.95 step: that wall is 83. Lighter
    and the warm shafts stop reading on it (the shaft is 92.6 on a lit wall
    of 86.8). The cut's fronts keep the old value (gl3d.ts `DAY_CUT`), so
    only the wall, tops and things moved. Chalk's front is 10 under the wall
    (6 before, 12 in 2D); earth 20, stone 23.
  - *Chalk's top.* Chalk is nearly as pale as the day wall, and its top at the
    full form step was the wall's own value (0.1 apart in Full Tilt and Spire
    II), so a ledge had no upper edge. Its top is half the step (palette3d.ts
    `TOP_STEPS`), day and night: 77 between a front of 73 and a wall of 83.
  - *Tops at night.* An unlit top stood 4.5 above its own front and 3 under
    the unlit wall (24.7, 20.2, 27.8), and under a lamp it matched the lit
    wall (34.8 against 36.6): the walking surface read as neither surface nor
    edge. Terrain's tops now take 1.4 of the night's ambient (gl3d.ts
    `NIGHT_TOP`; they face up into the room): 34.6 unlit and 44.4 lit, a step
    above the wall behind either way, with the front a step below it. The
    lamp's share on a top is unchanged, so its pool on a floor is the step it
    was.
  - *Fronts at night were left alone.* They are darker than 2D's (20.2
    against 24.5) because the night's cool tint multiplies them down, and the
    wall with them (27.8 against 32.7). Lifting the fronts alone would leave
    them 3 under the wall, and a floating deck would lose its lower edge.
    Lifting both is a change to the night's level. The owner, asked: "Leave
    night as is."
- **A robot in a pod stands on the pod's floor** (2026-12-13). The owner: "the
  player appears to be inside the floor of the pod (presumably also the rbot)."
  The sill is a block 10 high from its front edge back to the wall, so its top
  is the pod's floor, and a robot asleep at `POD_SLEEP_Z` with its feet on the
  room's floor had its shins through it. A figure in a pod is drawn raised onto
  that floor and comes down to the room's over the 14 units in front of the
  sill's edge as it steps out (bays3d.ts `podLift`); the robot and Rbot both.
  Only the drawing moves: the run's robot is where it was.
- **The level gauge in flat fills** (2026-12-13). The owner: "the only item in
  the game that still looks overly fussy and detailed is the level gauge. It
  needs to have the same clean design as everything else." It had an edge line
  round a cream board, a graduation every 8 units in two lengths, a triangular
  pointer either side of each mark, a bezel ring round each lens, a shaded
  strip on each housing and a bracket at a one-mark board's foot. Stripped of
  those, the bare cream board was the day wall's own value (L\* 89.6 on 90.3
  in Locks' sun), and a pale steel board was little better ("simpler but lacks
  contrast", then "Keep trying"). It is now built as the wall light is, a
  steel shape with a paler one set in it: one steel body from the head down
  (the foot too on a two-mark gauge), a cream scale let into it in lengths of
  24 units, a red bar across it at each mark, and the lenses in the body
  (levelGauge.ts `drawLevelGauge`; the 2D renderer and the studio draw the
  same). The body is the outline against a pale wall and the scale against a
  dark one. Its sizes and bounds are unchanged. The body is a cool steel a step
  darker than the ladders' (`#6c797e`), not the wall light's sage: "Not loving
  the kind of green color." In Locks' sun it is 49 on a wall of 90; under a
  lamp at night 44 on 36.
- **Splashes thrown up through the room** (2026-12-16). The owner: "The splash
  animation is very 2D. Make it look good in the context of the new 3D
  renderer." Today's splash, two lobes and a spray of squares on the play
  plane, read as a cut-out standing on the water. The 3D renderer now builds it
  as matter in the loose mesh (splash3d.ts `splashSolids`), from the same
  recorded entry, strength, size and timing, so the sound, the Canvas renderer
  and the tests' account of a splash all still hold: a crown, a thin sheet
  ringed round the entry, nearly clear low down and paler and thicker at a rim
  torn into uneven points, which leaps up, sinks back, closes in and clears; on
  a hard entry a jet from the middle once the crown has fallen; foam and two
  rings spreading on the water's top, riding its waves; and drops thrown every
  way round the entry, small bipyramids with a lit top. Its near half stands in
  front of the body that went in and its far half behind it, inside the room
  (depth drawn at 0.7 of the width and held 36 either side of the play plane,
  short of the cut). Form before light: each face takes a value from the way it
  faces (palette3d.ts `lighten`), as structure does, and the room lights it as
  it lights dust. A mesh vertex whose loose thing is `MATTER_SELF` is matter in
  the shader: in no shadow, not a solid's face, and lit from any side, as matter
  on a plane is. Lit by its faces' normals, the half turned from a lamp went
  dark at night. The Canvas renderer keeps today's drawing.
