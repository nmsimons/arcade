# Scoring the L.A.B. look

**Written December 11, 2026**, from a design review of L.A.B.'s visuals and the
owner's direction during it. [The look plan](jumping-look-plan.md) says how the
current look was built and [the lighting contract](jumping-lighting.md) says how
light behaves. This says how to judge whether a change to the world's art makes
the game look better, as a 100-point rubric a reviewer can apply to captures.

## The goal

A polished, professional game that can ship, with the same "Portal in 2D" idea
it has now: a clean white test facility, a small robot, flat neutral light. The
owner's words: "everything needs to feel real and purposeful in the context of
the game narrative."

The complaint that started the review was that the world felt "flat and clumsy"
next to the things that already work.

## What is already right and must not change

These are the keepers. A change to the look is judged on what it does around
them, never on changing them.

1. **The lighting, all of it.** Not only "flat and hard-edged": the shapes of
   the light, how far it reaches, what blocks it, how it spills through
   openings and the faint haze in the air. The reference is Tower II's shaft:
   the top lamp spreads wide across the top floor, the floors squeeze it and it
   runs the full height of the shaft. The owner on a version that changed this:
   "It used to be awesome and dramatic." Levels were lit by hand for this
   system. The strength of light may be offered as a dial; its behaviour may
   not change.
2. **The player and Rbot models and their animation.**
3. **Particles and impact effects.**
4. **Camera zoom, the 2x art-pixel default, and all simulation.**

## What the review found

Measured on 32 captures of the game on December 11, 2026 (1600 by 900, WebGL).
A reviewer should re-measure, not trust these.

1. **Daylight frames had no darks.** The darkest 5% of pixels sat at L\* 56 to
   64 in LAB, Tower, Scaffold I and World I. Stone against the wall is 2.4:1,
   earth 2.2:1, steel 2.2:1. Everything is a pale grey on a paler grey.
2. **The art is the collision shape with a fill.** Terrain, slabs and props are
   their polygons in one colour, so nothing reads as built or as having weight.
3. **Two planes.** A wall and the things in front of it. Nothing behind,
   nothing near.
4. **Night frames are carried by the lighting alone.** That works; the wall is
   meant to stay dark. Structure against the unlit wall was weak (about 1.3 to
   1.5:1), so buildings such as Tower II nearly vanish where no lamp is on.
5. **Rooms inside structures look like outside.** In Tower and Escapade the
   wall inside a room is the wall outside it. A lit room reads (Tower II's
   lobby) because its walls contain the light.
6. **Many voices.** 266 distinct colour literals, several lettering treatments,
   props drawn at different levels of finish.

## What was tried and rejected

So a reviewer does not ask for these again.

- **Rebuilding light.** Lamp light landing on the back wall as a flat pool, a
  limit on a lamp's reach, narrower cones, sun shadows as bands of fixed depth,
  lower day ambient, warm or banded light, glow halos, a vignette. All
  rejected: they looked good in a hand-built mock room and broke real levels.
- **Hardware by rule.** Hanger rods on every thin platform, ducts and beam
  sections inside terrain masses, a cable tray along the top of every room.
  [The design brief](jumping-level-design.md) already forbids it: "Do not add
  decorative supports or clutter solely to justify every platform" and "Place
  recognizable background hardware deliberately ... do not scatter them
  procedurally as wall texture."
- **Overriding the author's material.** A slab's material says what the thing
  is. Turning earth boards into steel decks changed what a level says.
- **A mock as the target.** The mocks under `.local/look/` show ideas for world
  art. Their lighting is superseded. Do not score toward them.

## Two kinds of art

- **Automatic, by rule: surface treatment only.** Colour, caps, seams, plates,
  panel joints: things that give material depth "without adding implied
  machinery". These must hold in every level they touch.
- **Authored, per level.** Anything that implies support, services, machinery
  or a space beyond the room. Each needs a reason that can be said in one
  sentence about this room in this facility: what it was for, and what state it
  is in now ([storytelling and level identity](jumping-campaign.md#storytelling-and-level-identity)).

## The rubric (100 points)

Score what the captures show. Plain is not a fault: a quiet room with a clear
value structure and nothing false in it can score in the nineties. Decoration
earns nothing by existing.

| Criterion | Max | Full marks look like |
| --- | --- | --- |
| Value structure | 20 | Each frame has a clear lightest, darkest and middle. By day the building gives real darks against the white wall. By night structure separates from the unlit wall. The eye lands on the robot and the route first. Squint test: the frame still reads at one eighth size. |
| Real and purposeful | 20 | A stranger can say what every visible thing is and why it is there. Nothing implies support, services or machinery by rule. Materials are the author's. Nothing contradicts the facility's story or settles what the canon leaves open. |
| Play readability | 15 | Platform edges, hazards, pickups, hints, doors, clocks, ropes, ladders and powered things read at least as well as before, at gameplay scale, by day and by night. Art still matches the collision shape. Nothing decorative can be mistaken for something usable. |
| Craft and consistency | 15 | One hand drew it. Flat fills, no outlines, strokes, bezels, gradients or glow. A small disciplined palette. One signage system. Every instance of a thing gets the same treatment. Crisp at 2x art pixels, on the 5-unit grid, nothing clipped, no stray pixels, no seams. |
| Sense of place | 10 | It reads as a built facility seen in section: mass, thickness, inside and outside, a room among rooms. Restraint: the white test chamber stays the subject. |
| Serves the keepers | 10 | The art gives the lighting, the robot and the particles a better stage. Beams and shadows read at least as clearly as before; the lit robot is never lost against new art. |
| Holds across the catalog | 10 | A day course, a night course, a hub, a wing, a structure with rooms and a level the change should not touch (a cave, the outdoors) all hold. No level is made worse to make another better. |

### Caps

Apply after scoring. Say which applied.

- **Lighting changed.** If back-wall pixels that no new art covers differ from
  the unchanged game by more than the removed hairline grid, or any light
  shape, reach or occlusion differs: total capped at 50.
- **The unchanged game changed.** If the look is behind a flag and flag-off
  frames differ from the game before the change, or WebGL declines frames it
  drew before: total capped at 60.
- **Hardware by rule.** Any rule-placed element that implies support, services
  or machinery: Real and purposeful capped at 8.
- **No reason.** For each authored element whose purpose the reviewer cannot
  state from the picture, and the author's note does not make convincing: 3
  points off Real and purposeful.
- **Readability lost.** Any gameplay object measurably harder to read than
  before (contrast down by more than a tenth, or hidden, or confusable): Play
  readability capped at 7.
- **Outlines, gradients or glow in new art:** Craft and consistency capped at 7.
- **A keeper touched** (models, particles, zoom, pixel size, simulation):
  total capped at 40.

## How to review

1. **Capture before judging.** The same scenes with the change off and on, at
   play zoom, hardware WebGL, plus at least two whole-building views. Include a
   day course, a night course, a hub, a wing, Tower II's shaft, a room in
   Escapade, a cave and one scene the builder did not name.
2. **First impressions first.** Before reading the builder's notes, write what
   a stranger would say each "on" frame shows and where the eye goes.
3. **Check the keepers by measurement**, not by eye: pixel differences between
   off and on, classified by what causes them.
4. **Inventory the new art.** Every element the change adds: rule or authored,
   and its purpose in the reviewer's own sentence. An element the reviewer
   cannot explain is a finding.
5. **Measure the values.** L\* at the 5th, 50th and 95th percentile per frame,
   and contrast for the pairs that matter: structure and wall, robot and what
   is behind it, each gameplay object and its ground, off against on.
6. **Look closely.** Crops at one device pixel per image pixel for edges,
   joins, lettering and anything at the frame edge.
7. **Score, cap, and say what would raise the score most.** Each change
   concrete enough to act on, with the scene and pixel position that shows the
   problem. Mark the ones that are the owner's taste to decide.

A score levels off when two rounds in a row move the total by two points or
less, or when everything left is the owner's call.
