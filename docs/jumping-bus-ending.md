# The bus ending

The L.A.B. game ends on Exit II: the robot comes out onto open ground, walks up to a bus stop, boards the bus through
its side, and the bus drives away into the distance and over a hill. The result screen then says "On your way." It
is the last thing a player sees, so it has to be calm, clear and convincing: a real place, a real bus, and a real
sense of it leaving for somewhere far away.

The owner, 2026-12-14: "The bus at the end of the game is very rough now. It needs a ton of polish. For one thing, it
needs a curb and a road. But the illusion of it driving off into the distance over a hill just isn't working."

## How it is built

- **The stop is paved** (`src/games/jumping/busRoad.ts`, `world3d/bus3d.ts` `busPaving`): a sidewalk at the ground
  line under the sign, a kerb stone along its edge, and the road beyond it. On Exit II the level cuts the road's bed
  10 below the sidewalk from the kerb (80 left of the bus) to its right edge, so the kerb is a real step, and the bus
  stands in the road 8 clear of it. A stop placed on flat ground (the studio's finish picker) lays its road flush.
  No ground cover grows on the paving (`terrainGroundCover.ts`). At the cut the paving shows its section: the
  sidewalk's slab, the deeper kerb stone, and the road's asphalt over its base (`drawBusStopSection`).
  The sidewalk ends at its left in an edging stone; the road's far side meets the grass with no shoulder, since a
  shoulder stopping at the ground's far edge read as a brief strip that went nowhere.
- **Under the bus** (`busEndingRender.ts` `BUS_WHEELS`, `treadBands`, `BUS_UNDER`, `BUS_CONTACT`; `bus3d.ts`
  `busShade`; shared by the solid and the painted bus so the hand-over does not change it) follows the owner's
  reference, a coach seen straight from behind. Dual tyres at the back, each pair about a quarter of the body's width
  with a narrow gap, near black all the way down with rounded feet and one faint sheen about the axle's height; behind
  them a screen across the body's width that shows, from the road up, the road in the bus's shadow, a half-shaded
  step, daylight seen straight through under the body, and the body's dark underside along the top. The tyres read by
  standing near black against that daylight and apart from the lighter shadow, which has a darker core under each
  pair. The road under the body carries the same shadow, a little wider than the body, running at least to the screen
  so it never comes loose from the bus where it leaves the room. The screen also hides the robot's legs as it boards
  and the hill behind, which once showed through the gap.
  Tried and rejected: a flat grey slab (read as an unfinished, static shadow); tyres lit lighter toward their tops
  (they melted into the light behind); tyres half as wide (stilts) or the shadow's own colour (their feet vanished);
  an axle and differential, or a slit of light (at the gap's size, about 25 pixels at 1600x900, a barbell or rails); a
  deep shadow alone (plain, but not a bus's underside); and a soft shadow out behind the back (about a pixel at this
  camera, it showed only when it came loose at the hand-over).
- **The centre line** is dashed 110 long every 170 of the room's depth, 5 wide (`busRoad.ts` `CENTRE_DASH`), in the
  room and on the painted road at their distances' sizes; where a gap gets under 1.5 units on screen the line goes on
  unbroken and fainter. The room's depth shows as about 15 units on screen, so shorter dashes read as a dotted line,
  and the earlier 6-wide ones as square tiles.
- **The painted road bends, and the bus turns with it.** At its foot the painted road carries on the room road's lean
  toward the room's vanishing point, then eases to straight up the hill a few units aside (`busRoad.ts` `roadShift`):
  the whole road, kerb, line, poles and bus move together, so the line meets the room's with no kink. (Bending only
  the line back to the road's middle kinked at the seam once the dashes grew long.) The painted bus hands over from
  its solid swept toward that vanishing point, then over two lengths turns to its heading up the painted road, its
  front where the road is a bus length on (`busHeading`), so it shows the flank the road turns it to and levels over
  the brow. Only the faces turned toward us are drawn (`facesUs`). A bus left swept toward the room's vanishing point
  kept the room's heading while the road turned under it.
- **Distance is painted.** The 3D camera is all but orthographic (`world3d/space.ts` `LENS`, 4.5 degree pitch), so
  the room's 148 units of depth show as about 15 units of ground top and cannot make anything look far away. Behind
  the ground's far edge, on the sky's plane, `drawRoadDistance` paints a hill whose foot the ground hides, the road
  climbing it to the crest (narrowing as it rises, its centre line's dashes shortening, paler with distance), poles
  along the verge at their distances' sizes, and a paler ridge behind, lower than the crest.
- **One model of the bus's distance** (`busRoute`) places it everywhere. Its size is its parked distance over its
  distance now. It pulls away (accelerating over 2.4 s), drives back along the real road through the room as a solid
  (`bus3d.ts`) to the ground's far edge, then is painted on the sky's plane (`busEndingRender.ts` `drawBusFar`, with
  its body projected toward the vanishing point as the solid's would be), on the painted road at the size the road's
  width gives it there, climbs to the crest and goes over it, the hill hiding it from the wheels up.
- The robot inside, seen through the rear window, and the boarding are `busEnding.ts`; the frame's hooks are in
  `world3d/frame3d.ts` (search for "bus").

## The look it must keep

The owner's standing direction for L.A.B. art applies in full:

- Flat fills only: no outlines, strokes, bezels, rings or rules. Plain over fussy. Gradients cannot be drawn by the 3D
  renderer's recorder at all (it leaves the art out), so a fade is done in flat bands.
- Everything real and purposeful in the story: no decorative clutter. A stop, a kerb, a road, poles carrying a line:
  yes. Arbitrary props: no.
- A coherent palette with smart contrast, subtle effects, crisp art pixels. Distance thins colour toward the sky's.
- The original lighting, player and robot models are keepers. Do not change the camera's zoom without asking.

## Rubric (100 points)

| Criterion | Max | What full marks looks like |
| --- | --- | --- |
| The stop | 15 | Sidewalk, kerb and road read at once, at the cut and on the ground's top. The bus stands in the road against the kerb, the sign on the sidewalk. Nothing grows on the paving. Materials and colours belong together and with the earth and grass. |
| Boarding | 10 | The robot walks along the sidewalk and boards at the bus's door naturally; the door closes; the passenger is seen walking to the back seat and sitting. Nothing pops, floats or clips. |
| Pulling away | 15 | The bus sets off gently and drives straight back along the real road, wheels on the road, its shade with it. Where it leaves the room for the painted road there is no visible jump in size, place, colour or shape. |
| The distance illusion | 25 | It reads unmistakably as a bus driving away along a road into the distance: size and height on screen agree with the road's narrowing, the dashes and the poles; it climbs the screen at a steady, believable pace; colours thin with distance. No moment reads as shrinking in place, sinking, floating or sliding. |
| Over the crest | 15 | It goes over the hill and is hidden by the crest from the wheels up, while still big enough to read as a bus, and is gone cleanly, with no pop. The timing leaves a moment of empty road before the result screen. |
| Composition and backdrop | 10 | The hill, ridge, road and sky sit together as one landscape that belongs to Exit II; no seam where the ground's far edge meets the painting; the level's edge does not crowd the scene; the stop and the road are framed well by the existing camera. |
| Polish and coherence | 10 | The owner's look rules held; no artefacts (banding, jaggies, z-fighting, flicker, misregistration between the solid and the painting); the frame stays in 3D (no fallback to Canvas) and fast. |

Caps:

- The ending does not play (the robot cannot board, a level check fails, an exception): total at most 30.
- The frame falls back to the Canvas renderer or art is left out: total at most 50.
- The bus at any moment reads as sinking into the ground or shrinking in place: "The distance illusion" at most 10.
- A visible pop (size, place or colour) where the bus leaves the room: "Pulling away" at most 6.

## Reviewing it

The `bus-reviewer` agent (`.claude/agents/bus-reviewer.md`) scores the ending against this rubric from films of the
real game. It films with `.local/look/3d/capture.mjs` (the `bus-ride` and `bus-drive` scenes) against a dev server of
the working tree.
