# L.A.B. review, November 28, 2026

A review of the whole game at this milestone: code (simplicity, performance,
readability, duplication), design (coherence, consistency, narrative), traversal
and animation coverage, and sound. Branch `review/lab-2026-11-28` holds the
proposed fixes, one commit per change so any can be dropped. Everything else
here is a proposal for you to decide on.

Reviews of the code, design and traversal ran as separate read-only passes.
Their probe scripts are in the session scratchpad and are not in the repo. The
sound audit and every fix on the branch were done and checked directly.

## What the branch changes

| Commit | What | Checked by |
| --- | --- | --- |
| Sound impacts along each body's own weight | Prop impacts in every gravity direction, wall and ceiling hits, zero g, prop on prop; landings on ceilings and walls; tool clatter; shovebot landings; Rbot splashes; slide scrape and ice hiss; gate and lift end-stop clunk | 8 new audio tests (each fails on main), medal-route sound counts, browser audio spec |
| Keep each door's lettering object | Door and bulkhead signs stop re-measuring and re-rasterizing every frame; dead `drawPlayground` removed | Type check, lint, wall-door tests |
| Paste up to each kind's real limit | Light paste stopped at 16 of 20; arrow nudges pushed float switches and gauges off the 5-unit grid | New paste test (fails on main) |
| Blend out of a grip that ends unasked | Ladder side step-off, rope finish with Up, knocked off a hang: 30 to 45 unit one-tick snaps become blends | 4 new continuity tests (each fails on main), 244 climbing and animation tests |
| Describe the concourse and Boot Camp chains | Facility doc matched to the wiring the levels actually have | Read against the level JSON |
| Trim per-tick work in the simulation core | Rope solver, ledge catch, push faces, box hangs, mechanisms and Rbot's hull skip repeated work: 8.7% less simulation CPU over the built-in scripts in the profiling pass (up to 29% in Exit II); 4% less wall time in my own noisy replay | A/B replay, 190 of 190 identical in physics, state and pose |

A/B replay of all 190 golden scripts, main against the branch: physics is
identical in all 190. State and pose differ in 10 climbing and running routes,
which is the grip-departure blend and nothing else; the sound, signage and
studio changes leave physics and pose untouched.

Not verified: none of the new sounds have been listened to. Their levels are set
by analogy with the existing cues (`CUE_LEVEL`-style constants in `sound.ts`),
so give them a listen in Which Way Is Down (ceiling and wall knocks), Drift or
EVA (zero g), Curling (ice hiss), Loopholes (gate clunks), Range (dropped
tools) and a steep slide. The blend fix was measured headlessly, not watched.

**The golden traces are stale on main.** On this machine (Apple M5 Pro) all 190
golden subtests fail on main as well as on the branch, the same set; only 69 of
the 190 still match even on physics alone. They need re-recording before they
can vouch for anything again. In their place, every change on the branch was
checked by replaying all 190 golden scripts on main and on the branch and
comparing their per-tick hashes directly (the A/B replay above).

## Sound

The question was whether everything makes the right sound, falling objects in
particular. Mostly it did, carefully, but impacts were measured against the
screen's down rather than each body's own weight, and a few things were silent.
Fixed on the branch:

- **Props falling the other way made no sound.** A crate or ball landing on a
  ceiling under an inverted plate, slammed into a wall by a wall emitter, thrown
  into a wall, or meeting anything in zero g was silent. Only a downward landing
  counted. The prop solver now notes each prop's hardest new contact per run
  step (`propStrikes`), and the observer knocks on it in the material of what it
  struck. Two props meeting make one knock. Dust still rises only where a prop
  comes down on its support.
- **The player and Rbot landed silently on ceilings,** and with only a weak step
  on walls in wall fields, though the dust appeared. Landings now use fall speed
  toward the footing (`fallSpeed`).
- **Dropped tools knocked like wooden crates** and sounded wooden underfoot.
  They now clatter as light metal (`gadget-impact`) and are metal underfoot.
- **A shovebot knocked off a ledge landed in silence.** It now thumps.
- **Rbot went into water without a splash,** sound or picture. It now splashes
  at its own size.
- **An EMP'd or blacked-out Rbot fell silently.** Steps and servos stay quiet
  without power, but landings and splashes now sound.
- **Slides made no sound** (a comment claimed "a slide makes its own grit").
  Slipping down a steep face now scrapes; gliding on ice hisses faintly.
- **Gates and lifts stopped without a sound.** Stopping dead now clunks once.

Busy routes got busier: on the recorded medal routes, Drain goes from 99 ball
knocks to 204 in 42 seconds (12 balls, some under inverted gravity), and Loopholes
gains 15 clunks. The added knocks are mostly hard ones, so they look real, but
Drain deserves a listen.

Still silent, left as proposals:

- Jump take-off, ledge grabs, mantles, ladder and rope climbing for the player
  (Rbot has climbing servos; the player, also a robot, has none).
- Picking up or dropping a tool, and firing one that is cooling or unpowered.
- Getting out of water, and swimming strokes.
- Bumping a force field, and hitting the head on a ceiling.

## Traversal and animation

The inventory covers the full state chain in `resolveAthletePose`
(athletePose.ts) and found locomotion, crouching, slides, ice, wall braces,
pushing, ledges, step-ups, ladders, ropes, gravity turns, swimming, zero g,
wall footing, riders, the bus and the entrance in good shape. Most gaps share
one cause: code that clears a movement state without capturing the pose it
leaves. Measured headlessly, as the largest single-tick joint movement beyond
the body's own travel (the repo's own bound is about 6, and running is 5 to 7):

| Gap | Snap | Status |
| --- | --- | --- |
| Stepping sideways off a ladder (also in zero g, inverted, in water) | 28 to 31 | Fixed on the branch |
| Finishing a rope climb onto a slope with Up | 33 | Fixed |
| A moving solid knocking the player off a hang | 43 | Fixed |
| Jumping out of a prone get-up (`launch`, model.ts) | 45 | Proposed: capture as a departure |
| A prone fall meeting a wall (model.ts, `freeFall = null`) | 47 | Proposed: capture before clearing |
| A weak hit or a contact EMP knocking an actor off a grip (actorImpulse.ts, below 750 units/s) | 29 to 35 | Proposed: seed a departure when no recoil is seeded |
| A jump cancelling impact recoil | 18 to 22 | Proposed: hand the recoil to the departure turn |
| Ladders and ropes in water, both ways | 12 to 27 | Proposed: let the departure run before water takes over; save the swim state in `Climbing.caught` |
| Shoving while swimming or in a prone fall stretches the torso | torso 16 to 24 long | Proposed: block those shoves, or lean along the spine |
| Rbot's arms jump on taking a grip (repulsorBotRig.ts, boolean `gripping`) | 14 to 22 | Proposed: ease the correction |

Also worth a decision: Rbot's collapse is a kneeling slump even in mid-air, in
water or on a wall, and the player has no stunned pose for a contact EMP. Jump
does nothing deep under water or at a pool wall (a kick-off would be natural).
Traversal issues #51, #52, #54 and #57 to #59 are still open in
`jumping-traversal-issues.md`.

## Design

The opening works: the pit to daylight climb, the two jammed doors, Company's
mirrored awakening, and the EXIT door visible from the first concourse visit.
The November 28 hubs (Security, Puzzles, Assessment) set a strong template. The
issues below come from reading the level data and docs, not from play, and need
your judgement. They are ranked by how much a player would feel them.

1. **The escape is still graded, and failing it costs the most.** Ascent II is
   timed (D 50) with no wall clock; Exit I is timed (D 240) with a coin lock and
   a hunter. An F returns the robot to the dispatch door, so failing Exit I
   means replaying Ascent I and II. The canon's payoff is leaving the evaluation
   behind. Consider making the escape untimed, or restarting the same level on
   an F. *Addressed November 29 (see [Escape route](#escape-route-november-29)):
   Ascent II and Exit I are untimed, Ascent I stays the final graded course.*
2. **The campaign is one fixed line, though the canon promises a choice.** Every
   wing opens only the next (a deliberate choice in acbaeb6), but
   `jumping-campaign.md` still says the order "is theirs". Either restore one
   fork (Freight and Construction together, say) or rewrite the canon.
3. **Construction is the pacing low point.** Seven long courses, all-coin exits,
   six with a hunting Rbot, four Scaffolds with identical deadlines and
   footprints, and the wing's longest course as door 2.
4. **The Repulsorbot arc flattens out.** Is it one unit or many? Orientation's
   pod has no number, Security's is "BAY 2", and nothing marks a last
   encounter.
5. **Range's copy.** A placeholder lab stamp reads "Your text" (harmless, since
   stamps don't draw their text, but worth removing). "Weapons training" sets a
   military tone the canon avoids, and five graffiti lines narrate the solution.
6. **Boot Camp's order and signage.** Leaps and Bounds reads as a first lesson
   but is door 3, the doors zigzag, and they carry no numbers.
7. **Gravity's hub is zero g throughout,** which no doc describes. The wing opens
   with Drain, a coin course, while Drift is the real gravity sampler.
8. **Puzzles contradicts itself.** "No enemies", but Waterline II has a hunting
   Rbot. It opens after Boot Camp, not after Gravity and Security as the doc said
   (the doc is fixed on the branch). Its optional status is worded three ways.
9. **Wings apply the conventions unevenly.** Door numbers, entrance signs,
   evaluation boards and "progress changes the room" each appear in some wings
   only. A short per-wing kit would bring Boot Camp, Freight and Construction up
   to the newer hubs.
10. **Names.** JK, LEVEL FIVE, NINE and lowercase "pinball" are still lettered
    over doors. World I has no II, Spelunk III no I or II. "Exit I" and "Exit
    II" read as courses on the robot's own route, and the Ascent series spans
    the test-to-escape boundary.
11. **Escapade gates the release but has no recorded completion,** and its
    graffiti (three sentences, the game's only profanity, "the way out") sits
    against the canon. About 34 of 47 timed courses have no verified
    fresh-start medal route, so most D deadlines are unmeasured.
12. **Missing wall clocks** in Range and EVA, both timed. (Ascent II is untimed now.)

Smaller copy notes: "Don't over think it" (overthink), "Just a Jump." (stray
capital), and Orientation's first required action (the rope out of the pit) has
no hint near it. Worth watching a new player there.

Doc and data disagree in a few more places: Gravity's door list omits Which Way Is
Down; the wall finish table is stale; Wake, the
tutorials and Company are said to stay in the collection but are gone; and the
concourse's 0 to 6 wing numbers are undocumented (the boarded Playground door was removed November 29).

## Escape route (November 29)

Built from Nick's direction on November 29: Ascent I stays the final graded
course and the escape after it is untimed, with physical pressure instead of
the clock. Details are in the facility doc's release section.

- **Dispatch door at the top of the Assessment tower.** It moved off the
  concourse onto the tower's top slab, reached by a new ladder from floor 3
  (about 4 seconds). It opens once all four Assessment courses are passed, with
  a spotlight. Nick put the Assessment bulkhead on the concourse balcony in its place. `areaComplete` now
  skips the dispatch door, so a wing that holds it is complete without it.
- **Ascent II.** Untimed. The flood is the deadline: a float at the exit sill
  seals the exit at about 50 seconds (the old D). The same float opens a hatch
  at the foot of the shaft; its Drain button stops the fill and drains (at a new
  separate drain speed, 10% a second against 1.9% filling) only until the sill
  is dry, then holds, and the robot swims back up. A lamp lights the hatch from
  the start.
- **Exit I.** Untimed, no clock. The two detour coins became toggles on walls
  (a post in the pocket above the rope, the block below the Rbot's ledge) and the exit
  shows three lamps: pocket, floor, ball plate. The third coin was not on any
  needed route and went. Ladder 2455 now reaches the ramp, so Up grabs it from
  standing.
- **Water drain speed** is its own setting (`waterDrainRate`, studio Drain
  speed); unset, it follows the fill speed, so other levels are unchanged.

Evidence, all headless with normal controls from a fresh start
(`tests/jumping-escape-route.test.mjs` replays these routes):

| Route | Frames | Result |
| --- | --- | --- |
| Ascent II climb | 5378 (44.8 s) | Out 5.3 s before the seal at 50.1 s; a skilled route is 1.2 s quicker |
| Ascent II flood recovery | 17452 (145 s) | Sealed, swim down, Drain, exit reopens, swim up and out |
| Ascent II drain and climb (Nick, recorded) | 5888 (49.1 s) | Drain held early until empty, then climb ahead of the refill and out before the seal |
| Ascent II recovery (Nick, recorded) | 17375 (144.8 s) | Sealed at 51.7 s, swim down, Drain held until empty, climb ahead of the refill and out |
| Exit I | 4674 (39.0 s) | Buttons, Floor toggle, Pocket toggle, ball, door |

Found while recording, not changed:

1. **Rbot pressed Exit I's Floor switch.** Left alone, it latched the floor
   plate about 48 seconds in, so a patient player could skip that detour. A low
   roof only the robot fits under wedged the robot beside T16 and was taken
   out. *Resolved November 29:* Nick added a post in the pocket and took the
   T16 ledge down to the floor, and both switches are now toggles on those
   walls. The Rbot never touched the wall toggle in three minutes alone, and a
   test holds that.
2. **Exit I may now be simple** once the trick of bracing on the ball is found:
   the plate's drag always centres the ball. What carries it is the button
   logic, the double wall jump to the pocket and getting back west past the
   Rbot, which spoiled 4 of 10 delayed replays (knocking the robot off ladder
   2455, camping the ramp foot, blocking the climb out), all recoverable.
3. **Rolling Exit I's ball early** is recoverable only by an unhinted sequence
   (jump it, push it back under T0, jump onto it, up to T0).
4. **Ascent II's T11 to T12** (360 high) needs the water: every route waits
   about 10 seconds there. T12 to T13 has an easy dry bypass over the island
   slope that may not be intended.
5. **The Drain plate is pressed from the alcove floor**, not while swimming;
   whether that, the opened hatch and the wait at T11 read in play is unverified.
6. **The concourse no longer shows the way out** from the first visit, which the
   facility canon wanted. Its balcony now holds the Assessment bulkhead, the
   way to the last wing and the Exit above it. The painted 6 still hangs over
   the old Assessment spot, which now leads to Water (Puzzles, optional).
7. **Golden traces** for the four changed levels will move with them; they were
   already stale on main.

### Ascent's hatch (November 29, later)

From Nick's direction: the EXIT bulkhead at the top of the Assessment tower
becomes an ordinary level door to Ascent (renamed from Ascent I), and the way
out is a fortuitous escape at Ascent's top. Nick redesigned the top: the 40-coin
switch now drops a force field into a chamber holding the exit door and a
ladder up a steel bulkhead to a "Maintenance Hatch". He also gave Ascent II a
stone mound for the robot to climb out of.

- **Ladder hatches (new).** `hatch: { leadsTo? }` on a ladder puts a hatch in
  the ceiling at its top. Up at the top climbs through it and finishes the run
  with its grade, like the exit door; only the destination differs. Studio:
  **Hatch at top** on a ladder. The campaign follows a course's exit, then its
  hatches (`courseWaysOn`).
- **Floor hatch entrance (new).** `entrance.kind: "hatch"`: the robot climbs a
  short ladder under the floor and does the ladder's pull-up onto it (about 1.3
  seconds), clipped at the sill, and the lid slides shut. Ascent II uses it.
- **Assessment.** The gallery door is no longer the dispatch door, so Ascent is
  the wing's fifth course and the facility has no dispatch door: passing Ascent
  completes the evaluation and releases the unit. Ascent's exit door now goes
  back to the tower; its hatch leads to Ascent II.
- **Evidence.** Headless, normal controls: from the exit chamber, up onto the
  steel slab (a 210 catch), the ladder and through the hatch (grade A from the
  chamber), and the walk to the exit door, both in
  `tests/jumping-escape-route.test.mjs`. Ascent II's two routes re-recorded for
  the mound (same frame counts). A full 40-coin Ascent completion from the
  entrance is still unrecorded, as it was before.

Open:

1. **A player who leaves by the exit door** has to replay Ascent and collect 40
   coins again to reach the hatch. Whether the exit door should exist only as
   the tempting wrong choice, or the field should stay open on a return, is
   Nick's call.
2. **Readability of the hatch** in play: the lid, the ladder up the steel and
   the climb-out in Ascent II have not been judged in the browser at speed.
3. **Ids keep their history:** the gallery door is still `dispatch-door`, its
   lamp `lamp-dispatch`.

## Code

### Studio, facility and shell

- **Two duplicate implementations disagree.** The tested `duplicateItem`
  (editor.ts, a 30-branch chain) is not what Ctrl+D runs; the studio pastes
  through the clipboard. A duplicated loose panel lands on the original panel.
  Route both through one paste-based function with a per-kind offset.
- **Per-kind tables are written out four or more times** (`itemDefinition`,
  `itemArray`, `allSelections`, paste limits, `addItem` messages, parse caps),
  which is how the light limit drifted. One registry of object kinds would
  collapse about 80 lines.
- **Every pointer move re-renders the whole 1,835-line LevelBuilder,** including
  `placementPreview`'s `structuredClone`. Extract the inspector and tool rail as
  memoized components.
- **HUD metrics re-render the whole game component every 80 ms** during play.
  Move them into a small external store read by a status child.
- **The facility preview misses the campaign cache on every drag frame** (about
  2 ms in Boot Camp). Not done on the branch: the obvious fix would share hub
  maps between preview runs and hide a new door's sign while placing it.
- Dead: the `pillar`, `ramp`, `rough` and `pit` tools; `unlockedLevels`,
  `setPressurePlateFacing` (is a plate-turning control planned?),
  `setTriggerTargets`, `hitItem`, `addPolygon`. About 20 inline
  copy-mutate-commit handlers and 5 copies of the connection toggle could share
  helpers; two handlers commit from the preview `level` rather than
  `history.present`.

### Rendering, animation presentation and audio

- **Paused and dev-dialog screens redraw the full world every frame** at dt 0.
  A dirty flag would leave the GPU idle while paused.
- **Rbot's rig is solved two or three times per WebGL frame,** since only the
  player is inside a pose scope. Wrap `advance` and the render in one scope over
  every actor.
- **Phase 1 WebGL layers are dead in production** (worldLayers.ts and its
  branches in lightingRender.ts, about 150 lines and a second GL context path).
- **Ten `LightingRenderer` options are always on,** kept only as A/B references
  for single specs, and `renderFrame` is about 510 lines with a copy of
  `casters()` inside. Pruning them is the main readability gain there.
- The Canvas and WebGL backends repeat the player ink, region-lit text, lamp
  reach and view bounds; `smoothstep` is defined in eight files; limb artwork
  geometry exists twice in athleteDraw.ts.
- `sound.ts` reschedules every audio parameter every frame even when the target
  is unchanged (50 to 100 automation calls per frame).

### Simulation core

A CPU profile of the simulation benchmark across every built-in level found
most avoidable work in the size frame and in scans that run before a cheap
distance test. The verified ones are on the branch (the last commit); the rest:

- **`resolveSwitchStates` rebuilds the level's wiring graph twice per tick**
  (switchPower.ts, 1.4% of simulation time). Cache the items, ids and relay
  order per level; keep only the input counting per call.
- **The size frame still maps `p.terrain` on every enter and leave**
  (sizeFrame.ts), 3 to 4% for Rbot. A narrower walk for read-only queries.
- **`syncPlatforms` re-registers ledge suppression on fresh prop shapes** each
  sync (0.7 to 1.2 s of 93 s profiled). A flag on the shape would avoid it.
- **Bot navigation rebuilds its whole graph** whenever a pool crosses a
  40-unit band (4.5%). Not preserving, so only as a deliberate re-recorded
  change.
- **Duplication:** the loose-obstacle list (props plus other robots) is built
  identically in seven places, and `kind === 'box' ? boxShape : ballShape`
  appears about 20 times. `propShape` and `looseObstacles` helpers would do.
- **`mirrorPlayerState` reflects `waterMotion` twice,** and a ledge catch's
  shallow copy shares its nested `floor`, `landing` and `ceiling`, which may be
  flipped twice for an inverted swimmer catching a ledge (unconfirmed).
- **`stepMotion` is about 865 lines and `stepPlayer` 350** (model.ts). Their
  phases already end in returns: mantle, climbing, hang and the ledge-catch loop
  extract cleanly.
- Dead: `predictionTarget` (botPrediction.ts), and nine exports used only in
  their own files. `gadgetStatus` (gadgets.ts), the "E · Repulsor rifle" prompt
  line, has no caller either: is there still an on-screen prompt for picking up
  a tool?

## Suggested order

1. Listen to the new sounds and keep, retune or drop each.
2. Re-record the golden traces, so pose and physics changes can be vouched for
   again without a side-by-side replay.
3. Decide the escape's grading and the linear-versus-parallel wing question;
   they shape most of the other design items.
4. Take the remaining snap fixes (prone get-up, prone into a wall brace, weak
   hits off grips), which share the departure capture on this branch.
5. Then the code clean-ups, starting with the single duplicate path and the
   object-kind registry in the studio, and the paused-redraw flag.

### Ascent II's held drain (November 29, later)

Nick reworked Ascent II: the drain hatch and its lamp are gone, the Drain button
is a pressure plate always in reach, and the sill float now only seals the exit.
While Drain is held the shaft empties (about 10 seconds from full, holding Right
and Down so the floating robot keeps contact); as soon as it is let go, the water
rises again at the fill rate, 74 units a second. The mound gained a ledge on its
right side for climbing up from the floor, and the start moved to x 825.

Checked headless with normal controls: the climb still completes; the exit seals
about 50 seconds in; the recorded drain route (seal, swim down, hold Drain until
empty, let go) shows the water rising again at once. The test now checks that
recording instead of a completion.

Found, then answered: **no scripted recovery climb after a full drain.** Nick has
made it by hand, and recorded it (below), so it is possible and the level stays
as he built it; it is clearly tighter than a fresh start. The scripted drain
route still stops at the refill. Released at
the floor with 39 units of water, the robot is swimming within a second, takes
about 4.5 seconds to swim back to the mound, and arrives with the water over the
mound top. From there it rides the water (rising 74 a second, swimming up 100),
which reaches T12 about 2 seconds later than on a fresh start, and covers the
upper platforms before they can be jumped dry; three scripted attempts reached
the exit platform after the seal. A fresh start works because the robot stands
dry on the mound and is about 9 seconds ahead of the water by T10. If the
recovery proves too hard for players, options are the Drain plate on the mound,
a lower `waterMinLevel`, or a shorter recovery.

Nick's first downloaded recording (`ascent-ii-2026-11-30T06-58-53-768Z`, a
studio playtest with a gamepad, now the `drain-and-climb` route in
`tests/fixtures/jumping-escape-completions.json`) takes the other way: down to
the Drain plate at once, held from 7.2 to 11.1 seconds until the shaft is empty,
then a climb ahead of the refilling water and out at 49.1 seconds, before the
exit seals. Draining early resets the flood and buys time, so it is a second
completion rather than a recovery after the seal. The replay ends exactly where
play did (x 817, y 255).

His second recording (`ascent-ii-2026-11-30T07-07-24-849Z`, now the `recovery`
route) is the recovery itself: the climb until the flood seals the exit at 51.7
seconds, a swim down to the floor, Drain held from 96.8 to 108.8 seconds until
the shaft is empty, then the climb ahead of the refill and out at 144.8 seconds.
It replays exactly too, so the recovery after a full drain is proven by a test,
not only by hand.

### Assessment's chained doors (November 30)

Nick rewired the Assessment tower's doors into a chain, numbered on the walls:
World I (1) is open from the start and opens Spelunk III (B) and Escapade (2);
Escapade opens Full Tilt (3), and Full Tilt opens the door to Ascent (4), now
painted 4 above it. Before, all four floor doors stood open and Ascent's door
waited on all four (Logic AND). The ids `dispatch-door` and `lamp-dispatch`
stay on Ascent's door and spotlight.

Checked headless: the levels validate, and a truth table over all 32
combinations of passed courses matches the chain
(`tests/jumping-assessment-wing.test.mjs`); Ascent's door and spotlight follow
Full Tilt alone (`tests/jumping-escape-route.test.mjs`). The tower's ropes are
unchanged.

Noted, not changed: the wiring skips Spelunk III on the way to Ascent, but the
rope to floor 2 drops only once Spelunk III and World I are both passed, so in
play Spelunk III still comes before Escapade. The wing stays incomplete, and
the evaluation with it, until every one of its five courses is passed. Not yet
played through in the browser.
