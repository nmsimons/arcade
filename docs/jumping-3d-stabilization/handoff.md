# Stabilization plan: hand-over

Written on 14 December 2026, when the work moved from one reference laptop to another. It is for whoever picks up
[the stabilization plan](../jumping-3d-stabilization.md) next, with none of the earlier conversations to hand.

Everything is on branch `claude/distracted-murdock-1873b6`. The fixes for items 2 to 6 were each made on a branch of
their own and are merged here. **None of it has been tested together beyond a type-check and a few focused tests**
(listed under [What was checked on the merged branch](#what-was-checked-on-the-merged-branch)). The owner's rule:
test before opening a pull request.

## Where each item stands

| Item | Status | Commits | Notes |
|---|---|---|---|
| 1 · Which Way Is Down | Done on the owner's Mac; confirmed on the laptop | `d83eb31b` | [item-1-notes.md](item-1-notes.md) |
| 2 · Ladder restart snap | Fixed | `449f285d` test, `7e59635e` fix, `3a7d72ee` doc | [item-2-notes.md](item-2-notes.md) |
| 3 · Unsupported drawing operations | Fixed | `e1c72578` | [items-3-5-report.md](items-3-5-report.md) |
| 4 · Graphics failure | Fixed | `6387a7f9` | same |
| 5 · Valid lighting configurations | Fixed; needs a clean performance measurement | `845d6d98` | same |
| 6 · Bus: vegetation | Fixed | `56febd51` | [item-6-notes.md](item-6-notes.md) |
| 6 · Bus: road dashes | Checked in real frames | none | same |
| 6 · Bus: departure with no landscape | **Open: needs the owner's design choice** | `fb3e5281` test only | below |
| 7 · Prove the renderer is running | **Not started** | none | below |
| Final verification | **Not started** | none | below |

Each fix was reported by the session that made it. Those reports are in the notes linked above; the figures in them
are that session's own and were not re-measured after the merge.

## What is left, in order

1. **Choose how a bus leaves a room that has no landscape.** In 3D the bus is drawn by neither representation from
   9.00 s when the stop is before an interior or no environment at all, because the painted bus is only drawn where
   a landscape paints the road and hill. No built-in level is affected; Exit II is complete at narrow and wide sizes.
   Two tests in `tests/jumping-bus-ending.test.mjs` are marked todo for it, and the fix goes in `busFarRoute`
   (`src/games/jumping/world3d/bus3d.ts`). The options set out, none chosen:
   - Always paint the sky, hill and road behind a bus stop, even indoors. Existing levels stay valid and get the
     designed ending, but an outdoor view shows behind a facility wall. (The coordinator's recommendation, since it
     alone meets the plan's "complete departure on both backgrounds" without new art.)
   - Report a bus stop without a landscape as a level problem. Simple, but a player's saved indoor bus level would
     start failing the check, which the plan asks to avoid.
   - Shrink and sink as the side view does. The owner already rejected that look in 3D.
   - A new indoor look: a fade, or a doorway in the back wall.
2. **Item 7: the GPU suite.** Nothing has been written. Three new browser specs from items 3 to 5 already exist and
   pass on the GPU (`jumpingWorld3dContainment`, `jumpingWorld3dRecovery`, `jumpingWorld3dLamps`), next to the
   perf work's `jumpingWorld3dCull`. Item 7 still needs the suite that proves 3D frames are advancing, with the
   scenes it lists, and the same check in `scripts/profile-jumping-level.mjs`.
3. **Measure on a quiet laptop.** `npm run profile:3d-rooms -- --sizes 1280x800@1.5`, then the full run
   (two to three hours), cold and plugged in, with nothing else running. This serves three things at once:
   - item 7's bar;
   - item 5's cost, whose timings were taken while four sessions shared the machine;
   - the perf report's own first open step (no 13-room run exists at any commit after the first perf pass; see
     "Where this stands" in [jumping-3d-perf-laptop.md](../jumping-3d-perf-laptop.md)).
4. **The plan's final verification**, all of it, on the merged branch. Nothing in that list has been run on the
   merged branch except `npx tsc -b`, `npm run levels:check` and four of its test files.
5. **Play by hand.** Nobody has played any of this at normal speed:
   - Which Way Is Down from a fresh start (the sessions' browser panes ran at 1 to 12 frames a second);
   - a ladder stop and restart, on both renderers (watched once by the ladder session before its merge);
   - EVA's booster effect and a renderer switch;
   - the Exit II bus ending.

## For the owner to decide

- The indoor bus departure (item 1 of the list above).
- **Which Way Is Down's roof-crate recovery** works only by jumping from a crate standing under the rope. From the
  floor the rope cannot be reached (feet peak at y 717, the rope ends at 605), and nothing in the room hints at it.
  Options if it should change: a longer rope, a step under it, or a wall hint. The level was left as it is.
- The decisions still open from the performance work, listed under "What is next" in
  [jumping-3d-perf-laptop.md](../jumping-3d-perf-laptop.md): building both robot graphs at level entry, and the
  first key press of a first visit.

## What was checked on the merged branch

At the merge of all three branches, on the first laptop:

- `npx tsc -b`: passes.
- `npm run levels:check`: 58 built-in levels and the campaign valid.
- `node --test tests/jumping-bus-ending.test.mjs tests/jumping-walk-off.test.mjs tests/jumping-climbables.test.mjs
  tests/jumping-ladder-passages.test.mjs tests/jumping-recorder-containment.test.mjs`: 80 tests, 78 pass, 0 fail,
  2 todo (the indoor departure).

Not run on the merged branch: `npm test`, `npm run test:fast`, `npm run lint`, any browser spec, the trace
comparison against `main`, the flicker gate, and the frame comparison. Each branch ran its own subset before the
merge; see its notes.

## Expected differences and known failures

So that a failure on the new laptop can be told from a new one:

- **Trace comparison.** Item 2 changes animation state on purpose. Against `6add8d17`: physics identical on all 190
  routes; state differs on 19 routes, every one a place where the player or an Rbot rests on a ladder, and only in
  the two new fields `anim.ladderRest.ladder` and `anim.ladderRest.feet`; pose differs on one route
  (`fixture:ladder-scaffold-exit.json|climber`, four sampled ticks). The route keys are in
  [item-2-notes.md](item-2-notes.md). Items 3 to 6 reported no trace difference.
- **Stored golden traces are not checked on Windows ARM.** They are recorded for Apple Silicon only, so
  `tests/jumping-golden-traces.test.mjs` skips its replay there (`docs/testing.md`). Item 2's state change means the
  stored set will need re-recording on a Mac. On the laptop, use the plan's comparison of two checkouts
  (`runTraces` and `compareTrace` from `tests/helpers/jumping-golden.mjs`). The base export needs a `node_modules`:
  junction it to a checkout's, and afterwards remove the junction, not the folder.
- **Browser specs that failed before this work**, by the sessions' accounts:
  - plain set: `jumpingLightingEditor:59` (spotlight flicker save) times out; in `jumpingBusEnding.dev.spec.mjs`,
    "the review page lets the player walk aboard using normal controls" fails and the other three flake by timing;
    the performance monitor test times out;
  - with `JUMPING_WEBGL=1`: 30 failures in the lighting, daylight, flicker, caches, casters, gates, pickups, seams
    and render-pose specs, identical on `6add8d17`.
- **Pictures.** Items 3 to 5 measured max difference 0 against `6add8d17` in Escapade, Spelunk III, Tower, Exit II,
  Full Tilt and EVA. Item 2 changes poses on ladders and item 6 changes ground cover only where a bus stop's paving
  was wrongly treated, with built-in levels' roots unchanged.

## Setting up the other laptop

```
git fetch origin
git switch claude/distracted-murdock-1873b6
npm ci
```

- Node: `.nvmrc` says 24. The first laptop ran 26 and everything above was measured on it.
- Type-check with `npx tsc -b`. Plain `tsc -p .` checks nothing in this repository.
- Edge must draw on the GPU: if a profile run stops with "Hardware renderer unavailable", turn on graphics
  acceleration at edge://settings/system.
- The dev server is `dev` in `.claude/launch.json` (port 5173). The page reloads itself when the checkout changes.
- Playwright's servers use ports 4175 and 4176. Two checkouts running browser specs at once collide; a wrapper
  config that moves the ports works (see [item-6-notes.md](item-6-notes.md)).
- Timing figures mean nothing while anything else is running. The perf report's method section says how the
  first laptop's numbers were taken.

## What did not travel

These exist only on the first laptop and are not needed to continue:

- `.local/perf/laptop/`: every performance run's raw results, bundles and helper scripts. The figures that matter
  are in [jumping-3d-perf-laptop.md](../jumping-3d-perf-laptop.md).
- `.local/bus-look/out/` in the bus session's worktree: the filmed frames of the bus departure.
- `.env.local`: the sign-in configuration. Play and measurement do not need it.
- The session branches `claude/stabilize-ladder-snap-5e268d`, `claude/stabilize-bus-ending-29803a` and
  `claude/stabilize-renderer-recovery-e00fd7`: fully merged here, so they were not pushed.
