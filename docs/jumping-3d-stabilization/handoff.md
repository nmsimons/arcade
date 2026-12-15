# Stabilization plan: hand-over

First written on 14 December 2026, when the work moved from one reference laptop to another, and brought up to date
that evening when the second laptop finished it. It is for whoever picks up
[the stabilization plan](../jumping-3d-stabilization.md) next, with none of the earlier conversations to hand.

Everything is on branch `claude/distracted-murdock-1873b6`, merged with `main` at `951775f`. Every item of the
plan is done or closed by the owner's decision, and the whole was tested together on the second laptop: see
[What was checked](#what-was-checked). What nobody has done is play it by hand at normal speed; the list is under
[For the owner to play](#for-the-owner-to-play).

## Where each item stands

| Item | Status | Commits | Notes |
|---|---|---|---|
| 1 · Which Way Is Down | Done on the owner's Mac; confirmed on both laptops | `d83eb31b` | [item-1-notes.md](item-1-notes.md) |
| 2 · Ladder restart snap | Fixed; a stop and restart not yet watched by hand | `449f285d` test, `7e59635e` fix, `3a7d72ee` doc | [item-2-notes.md](item-2-notes.md) |
| 3 · Unsupported drawing operations | Fixed | `e1c72578` | [items-3-5-report.md](items-3-5-report.md) |
| 4 · Graphics failure | Fixed | `6387a7f9` | same |
| 5 · Valid lighting configurations | Fixed; cost measured cleanly | `845d6d98` | same, and [the perf report](../jumping-3d-perf-laptop.md#what-item-5-of-the-stabilization-plan-cost) |
| 6 · Bus: vegetation | Fixed | `56febd51` | [item-6-notes.md](item-6-notes.md) |
| 6 · Bus: road dashes | Checked in real frames | none | same |
| 6 · Bus: departure with no landscape | Closed by the owner: left as it is | `fb3e5281` test, `bc91653` decision | below |
| 7 · Prove the renderer is running | Done | `ec30dcf` suite and profiler check, `b059562` fix | below |
| Final verification | Done on the second laptop | `1ae740c` merge of `main` | below |

The fixes for items 2 to 6 were each made on a branch of their own on the first laptop and reported by the session
that made them; those reports are in the notes linked above. The second laptop changed none of those fixes. It ran everything
together, wrote item 7, and fixed the one fault item 7 found, after reproducing it.

## What the second laptop did

1. **The bus departure with no landscape: decided.** The owner was given the four options and answered: "The bus
   works in its current context. It is fine." Nothing changes for a stop before an interior or no environment; no
   built-in level has one. The two tests in `tests/jumping-bus-ending.test.mjs` stay todo and say why.
2. **Item 7.** `tests/browser/jumpingWorld3d.dev.spec.mjs` proves, a frame at a time, that the 3D renderer is the
   one drawing, in the plan's seven scenes, and that the two renderers asked for by name each draw alone.
   `scripts/profile-jumping-level.mjs` makes the same count on every timed frame and refuses an episode that was
   not the measured renderer's.
3. **One fault found and fixed** (`b059562`). 3D frames reported the camera and the robot's head on a recording
   surface, not the game's canvas, and the camera at the wall plane's scale. Browser probes that read those reports
   saw nothing or the wrong place, so 60 tests failed wherever 3D is the default: 56 in the GPU production project
   and four touch tests in WebKit (which has hardware WebGL on this laptop, so draws 3D). Reports now name the
   game's canvas and carry the play plane's camera; the picture is untouched. The suite has the regression test.
4. **The measurement.** The short run, then the full 13-room run with the laptop cool, plugged in and left alone,
   and item 5's cost from a clean interleaved comparison. Results and the reading against the bar are in
   [the perf report](../jumping-3d-perf-laptop.md#the-stabilized-branch-on-the-second-laptop). In short: the GPU
   process is under 60% everywhere; 58 fps is not shown for either renderer because headless Edge paced both at
   56.8; the main thread on 3D is above today's in EVA, Spelunk III and Assessment wing; and Waterline II has a
   half-second stall of the GPU process at the first swim, on both renderers.
5. **`main` merged in** (`1ae740c`): one commit, the Return Address level. The only conflict was the stored
   traces' provenance note.
6. **The plan's final verification**, on the merged head: below.

## For the owner to play

Nobody has played any of this by hand at normal speed. Automated runs used real key presses in a real browser, and
the GPU runs drew real 3D frames, but a person has not judged how any of it feels or reads:

- Which Way Is Down from a fresh start, including the crate falling 2 units short of the plate, and the roof-crate
  recovery (the first laptop's browser panes ran at 1 to 12 frames a second).
- A ladder stop and restart, going up and going down, on 3D and on today's renderer (V switches).
- EVA: booster burns and puffs, and a renderer switch mid-flight.
- The Exit II bus ending, at a narrow and a wide window.
- Waterline II's first swim, for the half-second freeze the measurement found.
- Return Address, which came in from `main` and has only been run by its own tests under this branch's code.

## For the owner to decide

- **Which Way Is Down's roof-crate recovery** works only by jumping from a crate standing under the rope. From the
  floor the rope cannot be reached (feet peak at y 717, the rope ends at 605), and nothing in the room hints at it.
  Options if it should change: a longer rope, a step under it, or a wall hint. The level was left as it is.
- **Three older browser tests compare pixels with the flat picture and fail under 3D** in `development-webgl`:
  `jumpingDaylight.dev.spec.mjs` "existing version-1 levels receive daylight", `jumpingLevelMenu.dev.spec.mjs`
  "pause has no brightness control", and `jumpingThumbnailLayers.dev.spec.mjs` "objects occlude collectibles".
  They pass on `main`, which has no 3D renderer, and on this branch with Canvas. The 3D picture differs by
  design, so the tests were left alone: they want either new expectations for 3D or to ask for today's renderer.
- **The stored golden traces need re-recording on the Mac.** Item 2 changes animation state on ladders, and the
  stored set is for Apple Silicon only, so it cannot be re-recorded or checked on these laptops.
- The decisions still open from the performance work, listed under "What is next" in
  [jumping-3d-perf-laptop.md](../jumping-3d-perf-laptop.md): building both robot graphs at level entry, and the
  first key press of a first visit. The second laptop's run adds the first-swim stall and the main thread in
  three rooms.

## What was checked

All on the second laptop (Windows 11 on ARM, Snapdragon X Elite, Adreno X1-85, Edge 159, Node 24.22).

On the merged head `1ae740c` (the branch with `main` at `951775f` merged in):

- `npx tsc -b`, `npm run lint`, `git diff --check`, `npm run build`: all pass.
- `npm run levels:check`: 59 built-in levels and the campaign valid.
- `node --test tests/jumping-bus-ending.test.mjs tests/jumping-walk-off.test.mjs tests/jumping-climbables.test.mjs
  tests/jumping-ladder-passages.test.mjs`: 75 tests, 73 pass, 0 fail, 2 todo (the indoor departure).
- `npm run test:fast`: 3449 tests, 3442 pass, 0 fail, 5 skipped, 2 todo.
- `npm test`: 4095 tests, 4088 pass, 0 fail, 5 skipped, 2 todo. The skips are the machine's: two need Windows
  symlinks, three are the stored golden traces and flicker budget, recorded for Apple Silicon only.
- **Trace comparison against `main` at `951775f`** (two checkouts, 193 routes): 165 identical, 19 differing in
  state or pose only, 9 in physics. The same set as against the old branch point `97381b4d`; Return Address's three
  routes are identical. The routes are listed below.
- **Flicker gate** (`node scripts/jumping-flicker.mjs --gate`), on `main` at `951775f` and on the branch: both exit
  1 with the same count, 137 of 193 routes clean, 112 flickers, 0 snaps. One flicker on Which Way Is Down's climber
  reads 12.6 units on the branch against 12.7. Nothing is new on the branch.
- **Browser specs with `JUMPING_WEBGL=1`** (headless Edge on the Adreno, 1547 tests): 1392 pass, 135 fail, 20
  skipped. Every failure is accounted for below. `jumpingWorld3d.dev.spec.mjs` 10 of 10,
  `jumpingWorld3dRecovery.dev.spec.mjs` 3 of 3, `jumpingWorld3dLamps.dev.spec.mjs` 3 of 3,
  `jumpingWorld3dContainment.dev.spec.mjs` 3 of 3, `jumpingWorld3dCull.dev.spec.mjs` 2 of 2,
  `jumpingLadderPassages.dev.spec.mjs` 4 of 4 and `jumpingBusEnding.dev.spec.mjs` 4 of 4, in `development-webgl`,
  where 3D draws. `production-webgl` has no failure.
- **Browser specs, plain set** (bundled Chromium and WebKit, 1169 tests): 1143 pass, 13 fail, 13 skipped. Every
  failure is accounted for below. The four WebKit touch tests that failed before `b059562` pass.
- **Three timeouts in those two runs, each passing 3 of 3 when run alone afterwards:**
  `jumpingStressLevels.dev.spec.mjs:3` and `jumpingSwitchEditor.dev.spec.mjs:205` in `development-webgl`, and
  `jumpingCameraEncounters.spec.mjs` "ladder … at 1280x800 day" in `production`. The laptop was in use during
  those runs, and the GPU set took 95 minutes against 66 at the baseline.

On `bc91653`, before the merge (the merge added one level and no code):

- **The profile runs**: the short run and the full 13-room run, every timed frame owned by the measured renderer,
  and item 5's cost from an interleaved comparison with its parent commit. See
  [the perf report](../jumping-3d-perf-laptop.md#the-stabilized-branch-on-the-second-laptop).
- **Trace comparison against `6add8d17`** (at `23b65ee`): 171 identical, 0 physics differences, 19 state or pose
  only, as the first laptop reported.

How each thing was checked:

- **On the real GPU, in real frames:** item 7's ten tests; the recovery, lamp, containment and cull suites; the
  ladder and bus browser suites; the whole `JUMPING_WEBGL=1` set; the profile runs. All headless, at the test
  viewports.
- **By automated play with normal controls:** the browser suites press keys in a running game. The unit suites and
  the trace comparison replay recorded inputs through the simulation with no picture.
- **Mocked:** `tests/jumping-recorder-containment.test.mjs` (a mocked recording) and
  `tests/jumping-profile-frame-owner.test.mjs` (frame counts given by hand).
- **Not checked:** nothing was played by hand at normal speed; no real GPU crash was provoked (context loss is the
  extension's); 58 fps was not shown for either renderer, because headless Edge paced both at about 56.8; no
  headed, on-screen measurement was made; the stored golden traces were not replayed (Windows ARM); nothing was
  run on the Mac or on a phone.

## Expected differences and known failures

So that a failure on another machine can be told from a new one.

- **Trace comparison against `main`** (`951775f`, and the same against `97381b4d`). Physics differs on 9 routes:
  Quarantine II (runner, climber), Waterline I (runner, climber) and Which Way Is Down (runner, climber, medal
  route), which are the plan's seven, and Range (runner, climber), from the level edit `443ee75`. With the branch's
  code on `main`'s level files, no route differs in physics. State or pose differs on 19 more: 17 are item 2's
  ladder rests, and Exit II's two are from the level edit `ca0de25`.
- **Trace comparison against `6add8d17`.** Physics identical on every route; state differs on 19, every one a
  place where the player or an Rbot rests on a ladder, and only in `anim.ladderRest.ladder` and
  `anim.ladderRest.feet`. The route keys are in [item-2-notes.md](item-2-notes.md).
- **Stored golden traces are not checked on Windows ARM.** They are recorded for Apple Silicon only, so
  `tests/jumping-golden-traces.test.mjs` skips its replay there (`docs/testing.md`). Item 2's state change and the
  two level edits mean the stored set needs re-recording on a Mac; `main`'s Return Address entries are not
  affected. On Windows ARM, use the plan's comparison of two checkouts (`runTraces` and `compareTrace` from
  `tests/helpers/jumping-golden.mjs`). The base export needs a `node_modules`: junction it to a checkout's, and
  afterwards remove the junction, not the folder.
- **Flicker gate.** Exits 1 on this machine for `main` and the branch alike: 56 routes over 12 units, 112
  flickers, 0 snaps. The plan recorded 25 shared over-budget routes on the Mac; the budgets are recorded for Apple
  Silicon.
- **Plain browser set, this machine: 12 failures, the same on `main`.**
  - `jumpingWaterEditor.dev.spec.mjs`, all 11: the spec launches its own Chromium, which fails with `spawn
    UNKNOWN` on Windows ARM.
  - `jumpingWallText.dev.spec.mjs:3`: one pixel.
- **`JUMPING_WEBGL=1`, this machine: 133 failures.**
  - 119 fail identically on `main` at `97381b4d`: pixel values in headless Edge in the lighting, daylight,
    exposure, flicker, cache, caster, gate, pickup, seam, palette, render-pose, entrance, surface-depth and
    ground-cover specs, in both `development-webgl` and `development-edge-canvas`, with the wall-text pixel.
  - The 11 water-editor launches again, in `development-edge-canvas`.
  - Three in `development-webgl` only, where 3D now draws: `jumpingDaylight.dev.spec.mjs:163`,
    `jumpingLevelMenu.dev.spec.mjs:161` and `jumpingThumbnailLayers.dev.spec.mjs:7`. Each probes the flat
    picture's pixels at a place where the 3D picture differs by design. They are listed under "For the owner to
    decide".
- **Timeouts under load.** The browser suites run in real time, two at a time. A test that times out while the
  laptop is busy and passes alone is load; this run had three (above).
- **Not seen here, though the first laptop reported them:** `jumpingLightingEditor:59`, the bus review page test
  and the performance monitor test all pass on this machine.
- **Pictures.** Items 3 to 5 measured max difference 0 against `6add8d17` in Escapade, Spelunk III, Tower, Exit II,
  Full Tilt and EVA. Item 2 changes poses on ladders and item 6 changes ground cover only where a bus stop's paving
  was wrongly treated, with built-in levels' roots unchanged. `b059562` changes what frames report, not what they
  draw.

## Setting up the other laptop

```
git fetch origin
git switch claude/distracted-murdock-1873b6
npm ci
```

- Node: `.nvmrc` says 24. The first laptop ran 26; the second ran 24.22.
- Type-check with `npx tsc -b`. Plain `tsc -p .` checks nothing in this repository.
- Edge must draw on the GPU: if a profile run stops with "Hardware renderer unavailable", turn on graphics
  acceleration at edge://settings/system.
- The dev server is `dev` in `.claude/launch.json` (port 5173). The page reloads itself when the checkout changes.
- Playwright's servers use ports 4175 and 4176. Two checkouts running browser specs at once collide; a wrapper
  config that moves the ports works (see [item-6-notes.md](item-6-notes.md)).
- Timing figures mean nothing while anything else is running. The perf report's method section says how the
  first laptop's numbers were taken.

## What did not travel

These exist only on the laptop named and are not needed to continue:

- On the second laptop, `.local/perf/rooms-full/`, `.local/perf/rooms-short/` and `.local/perf/item5-*/`: the
  13-room runs and item 5's cost; and `.local/stabilize/`: the test logs and Playwright reports behind
  [What was checked](#what-was-checked).

On the first laptop:

- `.local/perf/laptop/`: every performance run's raw results, bundles and helper scripts. The figures that matter
  are in [jumping-3d-perf-laptop.md](../jumping-3d-perf-laptop.md).
- `.local/bus-look/out/` in the bus session's worktree: the filmed frames of the bus departure.
- `.env.local`: the sign-in configuration. Play and measurement do not need it.
- The session branches `claude/stabilize-ladder-snap-5e268d`, `claude/stabilize-bus-ending-29803a` and
  `claude/stabilize-renderer-recovery-e00fd7`: fully merged here, so they were not pushed.
