# L.A.B. 3D stabilization plan

December 14, 2026 · Implementation handoff · No implementation performed by this review

**Status, December 14, evening:** every item is done or closed by the owner's decision, tested together on the second reference laptop and merged with `main`'s head. What was verified and how, what was not, and what the owner should still play by hand are in [the hand-over](jumping-3d-stabilization/handoff.md).

## Objective

Keep the current perspective, flat materials, android design and overall night brightness. Restore evidence that the revised puzzles are playable, remove discontinuities in animation and drawing, and make renderer failures recoverable. Keep simulation and presentation changes independently testable.

## Start here

The reviewed worktree was `/Users/nick/code/arcade/.claude/worktrees/distracted-murdock-1873b6`, branch `claude/distracted-murdock-1873b6`, HEAD `ef710b2d`, compared with local main `97381b4d`. The primary checkout was on main. Exit II work was changing during review and included untracked `src/games/jumping/busRoad.ts`. A checkout of the commit alone will lack those changes.

1. Confirm the current implementation assignment and its authorized scope. This handoff by itself does not authorize edits, publishing or merging.
2. Run the following from the intended checkout. Inspect untracked files as well. Preserve concurrent work. Reproduce each finding on the current revision before changing it. Record already resolved findings with evidence and move on. If the bus work is still being revised, continue independent items first.

   ```sh
   git worktree list
   git status --short --branch
   git log -1 --oneline
   git diff --stat main
   git diff --cached --stat
   ```

3. Read `AGENTS.md`, `docs/jumping-3d-renderer.md` including its later decisions, and `docs/testing.md`. For bus work also read `docs/jumping-bus-ending.md` if present. Paths below are relative to this checkout. Source paths without a directory prefix are under `src/games/jumping/`.
4. Work in the order below. Keep each fix with its reproducer and regression test. Record the revision, before/after evidence and remaining limitations for each item. Do not overwrite evidence to make a test pass.

## 1 · Restore the Which Way Is Down completion proof

- [x] Run the existing recording before touching the level.

  ```sh
  node --test --test-name-pattern='Which Way Is Down' tests/jumping-builtin-medals.test.mjs
  ```

  The 1,705-tick recording completed in 14.21 seconds using main's level JSON on either game implementation. With the revised level the player ended at (1420, 960), below the exit at (1560, 460). This proves the recording is stale or the route is broken. Solvability remains open.
- [x] Before any layout change follow the repository's level-authoring instructions. Read the design brief, level schema and physics guide and inspect relevant level examples. Review the revised Lift pressure switch, terrain and gadget crates in `public/levels/jumping/Which Way Is Down.jump-level.json`. Play the current design from a fresh start using normal controls. Test recovery after missing the lift.
- [x] If the revised puzzle works, preserve it and capture the successful route in `tests/fixtures/jumping-builtin-medal-runs.json`. Establish medal times from completed runs. If it fails, isolate the broken interaction and make the smallest justified level correction within scope. Preserve the intended puzzle and avoid level-specific physics exceptions.
- [x] **Pass when** the named test and `npm run levels:check` pass, the completed route reaches the powered exit with its recorded grade, and the handoff documents recovery and any unverified visual or enjoyment checks.

**Done 2026-12-14, level layout unchanged.** The revised puzzle works: pick up the repulsor, run the Sorter twice with one shot parking the floor crate on the Chute plate between drops (the first crate drops down the shaft, the second slides along the Chute onto the EXIT plate), then fire about five times while walking behind the floor crate. It runs down the ramp and wedges against the Lift wall plate, which holds the Lift on, floats the shaft crate onto the ceiling EXIT plate and carries the player up to the exit. Headless routes on the final file, normal controls from a fresh start:

| Route | Clock | Grade |
| --- | --- | --- |
| A route, recorded in the medal fixture | 8.78 s | A |
| Expert floor (wait sweep, not recorded) | 7.13 s | A |
| A sixth shot knocks the crate flat 2 units short of the plate; walk over and push it home | 12.03 s | B |
| No gadget: push the floor crate the whole way by hand | 23.77 s | C |

Times are now A 11, B 20, C 45, D 120 (were 15, 26, 50, 120); D is kept for reading a room with a new wall plate and gadgets. Missing the lift is not possible once the crate holds it on: running under it at full speed still lifts the player, and walking back along the ceiling stays in the field. Golden traces for this level (runner, climber, medal route) are re-recorded. Not verified: play at normal speed by a person, how readable the crate falling short of the plate is (2 units, the Lift stays off), and the roof crate recovery through the blue bridge, whose rope could not be caught in a headless probe.

## 2 · Remove the ladder restart snap

- [x] Extend `tests/jumping-ladder-passages.test.mjs` using its existing scene. For each N from 80 through 142, start fresh, hold climb for N ticks at 120 Hz, release for 48 ticks, then resume for 22. Include the transition from the final resting tick. Measure world-space head, elbows, hands, knees and feet with `presentedAthletePose`. Mirror the test for descent where the actor stays on the ladder.
- [x] Reproduce N = 107 first. The resting feet target jumped from 532 to 518 as the body moved 1.14 units. In the upward sweep, 27 of 63 cases exceeded 8 units per tick. Main had zero.
- [x] Inspect `athleteAnimation.ts` → `advanceLadderRest`, `climbables.ts` → `ladderStance` and `poses/climbingPose.ts`. Keep the chosen rest target stable during the blend back to motion. Reset it at the appropriate end of the blend, on detachment and ladder changes. Keep it in animation state.
- [ ] **Pass when** the sweep stays below the existing 8-unit continuity bound, stopped hands and feet rest on rungs, and ladder transitions, ropes and physics cadence tests still pass. Watch a stop and restart at normal speed.

**Fixed in `449f285d` (test), `7e59635e` (fix); see [item-2-notes.md](jumping-3d-stabilization/item-2-notes.md).** Checked together on the second laptop: the sweep and the rest of `tests/jumping-ladder-passages.test.mjs` pass in `npm test`; the two-checkout trace comparison against `6add8d17` has physics identical on all 190 routes, with state differing on the 19 ladder routes and pose on one, as the fix intends; `jumpingLadderPassages.dev.spec.mjs` passes 4 of 4 in Edge on the Adreno X1-85, and item 7's suite stops and restarts on a ladder in verified 3D frames. The "Pass when" box stays open for one thing only: nobody has watched a stop and restart at normal speed by hand.

## 3 · Contain unsupported drawing operations

- [x] In a recorder regression test, draw a valid rectangle, save, draw an unsupported radial gradient, restore, then draw another valid rectangle and a figure. Currently the second rectangle is missing. Exercise a change of plane too.
- [x] In `webgl/recorder.ts`, distinguish diagnostic history from the validity of the current operation. Preserve the original WebGL renderer's whole-frame fallback contract. Check dynamic and retained recordings in `world3d/frame3d.ts`. Verify clipping, transforms and paint are restored correctly.
- [x] **Pass when** both rectangles and the figure survive, the unsupported element is omitted safely, the reason is reported once, and the 3D frame stays in 3D. Include the EVA booster effect in the browser check.

**Fixed in `e1c72578`; see [items-3-5-report.md](jumping-3d-stabilization/items-3-5-report.md).** Checked together on the second laptop: `tests/jumping-recorder-containment.test.mjs` passes in `npm test` (a mocked recording), and `jumpingWorld3dContainment.dev.spec.mjs` passes 3 of 3 in Edge on the GPU: EVA's booster puffs with the gradient left out, EVA played with normal controls staying in 3D every frame, and today's WebGL renderer still handing a whole frame to Canvas.

## 4 · Recover from graphics failure

- [x] Test loss and restoration of the shared context using `WEBGL_lose_context` in a GPU browser. The reviewed event simulation restored only the old renderer. Compare `worldFrame.ts` with `world3d/gl3d.ts` and `world3d/frame3d.ts`.
- [x] Recreate 3D resources after restoration, invalidate stale uploads, and clean up listeners on disposal. Separately inject an incomplete framebuffer during allocation or resize. Check the error path through `worldRenderer.ts` and the tick loop in `src/games/UntitledJumpingGame.tsx`. The exception risk was identified in code and a mock, with no real GPU crash observed.
- [x] **Pass when** two loss/restore cycles return to verified 3D drawing without a reload, the same run continues, and allocation failure leaves a functioning display with a diagnostic. Check that lighting and simulation each advance once per frame as applicable.

**Fixed in `6387a7f9`; see [items-3-5-report.md](jumping-3d-stabilization/items-3-5-report.md).** Checked together on the second laptop: `jumpingWorld3dRecovery.dev.spec.mjs` passes 3 of 3 in Edge on the GPU, with real `WEBGL_lose_context` losses (two cycles, lighting advancing once a frame, the run going on without a reload) and an injected incomplete frame target. No real GPU crash has been observed or provoked; the loss is the extension's.

## 5 · Honor valid lighting configurations

- [x] Create a test fixture with 20 active lamps in view, unobstructed and individually distinguishable. Repeat by day and night, with robot headlights, reordered sources and switches. Validation permits 20 authored lamps. The frame plan included 15 by day and 16 at night. No built-in gameplay failure was established.
- [x] Reconcile `lightingDefinition.ts`, `lightingModel.ts`, `world3d/gl3d.ts` and `World3DFrame.lamps`. Account for the sun and dynamically added headlights. Preserve brightest-light composition and shadow behavior. Correct the diagnostic that claims fallback while continuing to draw a truncated 3D frame.
- [x] **Pass when** every relevant source contributes in the valid fixture, changing source order does not make a lamp disappear, and ordinary rooms retain reasonable memory and frame times.

**Fixed in `845d6d98`; see [items-3-5-report.md](jumping-3d-stabilization/items-3-5-report.md).** Checked together on the second laptop: `jumpingWorld3dLamps.dev.spec.mjs` passes 3 of 3 in Edge on the GPU (night, day, and without the larger programs). Its cost, measured cleanly with the laptop otherwise idle (the fix's parent `17fa2104` against the final code, interleaved, 3 episodes of 8 s, 1280x800 DPR 1.5): ordinary rooms are unchanged (Escapade and Tower: the same lamps, draws and GPU memory, about 50 MB; GPU process and main thread within the noise). Only the 20-lamp fixture pays: 16 to 22 lamps a frame, 81 to 96 draws, GPU memory 77 to 96 MB, GPU process 44% to 49%, main thread unchanged, no missed frames. The figures are in [the perf report](jumping-3d-perf-laptop.md#the-stabilized-branch-on-the-second-laptop).

## 6 · Verify the current bus implementation

- [x] **Departure.** In memory, use the existing walk-off fixture with a valid bus goal at (1080, 400) and no landscape. Check `levelProblems`, `world3d/bus3d.ts` and `world3d/frame3d.ts`. At 8.98 seconds the bus was present. At 9.00 seconds neither representation drew it. Preserve existing valid levels by providing a complete departure on both backgrounds. Verify the transition, passenger, final disappearance and results screen. Confirm Exit II still looks continuous at narrow and wide sizes.
  - *Reproduced on the reference laptop, December 14 (from `6add8d17`).* Before a landscape the departure is complete: solid to the far edge, painted up the road and over the crest, passenger seated, gone, result screen (`tests/jumping-bus-ending.test.mjs`, and real GPU frames at 390x844, 1600x900 and 2560x1080 in Edge). Before an interior or with no environment the 3D bus is still drawn by neither representation from 9.00 s; the Canvas renderer finishes it there (filmed before an interior). How the bus should leave a room without a landscape is not designed, so it is left open for the owner; the test records those cases as todo.
  - *Closed by the owner's decision, December 14:* "The bus works in its current context. It is fine." Nothing is changed for a stop before an interior or no environment; no built-in level has one. The two tests stay todo with that reason (`bc91653`). Before a landscape, the departure was seen again on the second laptop in verified 3D frames: item 7's suite boards at Exit II and rides away over the hill (three phases, 610 to 670 frames, saved in the preview save only), and `jumpingBusEnding.dev.spec.mjs` passes 4 of 4 on the GPU.
- [x] **Vegetation.** In `terrainGroundCover.ts`, apply the paving exclusion to the actual stop and road surfaces for both per-platform cover and legacy spans. An elevated platform lost all eight roots while a legacy span retained 14 roots on paving. Test both elevations, flush and recessed roads, and every depth row.
  - *Fixed December 14:* ground cover is left out only on the sidewalk at the stop's ground and the road at its drop (`busRoad.ts` `onBusPaving`), for per-platform cover and legacy spans. Built-in levels keep the same roots in every row.
- [x] **Road dashes.** The assertion changed during review. The latest focused run passed all 68 tests. Retain the seam and on-screen proportion tests. Visually check the join at the room's far edge before closing this section.
  - *Seen December 14* in Edge on the Adreno X1-85 at 390x844, 1600x900 and 2560x1080 on an empty road: the room's dashes run on into the painted road's with no kink or doubled gap.

## 7 · Prove the renderer is running

- [x] Add a focused GPU suite such as `tests/browser/jumpingWorld3d.dev.spec.mjs`. Verify actual 3D frame counts advance during each 3D interval and check unexpected declines. The comparison bar and the existence of a renderer object alone cannot establish which renderer drew the frame. Apply the same check to `scripts/profile-jumping-level.mjs`.
- [x] Cover Boxes crate contact and ledge climb, an Escapade switch at night, ladder stops, water entry and submerged props, power loss, a held-frame renderer switch and the bus departure. Use the development comparison's isolated preview save. Keep the ordinary Canvas and WebGL paths working.
- [x] Run the GPU suite on a machine with Edge and hardware WebGL. Record skipped GPU checks explicitly.

  ```sh
  JUMPING_WEBGL=1 npm run test:browser -- --project=development-webgl jumpingWorld3d.dev.spec.mjs
  npm run profile:3d-rooms -- --sizes 1280x800@1.5
  ```

  Use `docs/jumping-3d-perf-laptop.md` for the full comparison. At the reference size target at least 58 FPS, GPU busy time under 60%, and main-thread p50, p95 and p99 within measurement noise of the prior renderer. Report entry hitches separately. The earlier M5 Pro results predate these fixes.

**Done in `ec30dcf` and `b059562`.** `tests/browser/jumpingWorld3d.dev.spec.mjs` counts, for every animation frame of each scene, whether the 3D renderer finished a draw (`jumpingWorld3D.frames`), whether today's WebGL renderer or Canvas drew instead, and anything the renderer said about declining; a frame that is not 3D's fails the scene. Its 10 tests pass in Edge 159 on the Adreno X1-85 (`development-webgl`): the seven scenes listed, the frame reports on the game's canvas, and the two named renderers (`?renderer=webgl`, `?renderer=canvas`) each drawing alone. Without hardware WebGL, and in the `*-edge-canvas` projects, the 3D tests are skipped by name. `scripts/profile-jumping-level.mjs` makes the same count on every timed frame and refuses an episode whose frames were not the measured renderer's (`scripts/profile-frame-owner.mjs`, `tests/jumping-profile-frame-owner.test.mjs`); the full 13-room run counted 101,333 of 101,333 frames measured as 3D drawn by 3D, and 102,197 of 102,197 of today's by its WebGL renderer.

Writing the suite found one fault, fixed in `b059562` with its regression test: 3D frames reported the camera and the robot's head on a recording surface instead of the game's canvas, and the camera at the wall plane's scale, so 60 browser tests that read those reports failed wherever 3D is the default: 56 in the GPU production project (the camera, camera encounter, clock, grade, mantle, stairs and touch specs) and four touch tests in WebKit. The game's picture was never affected.

**Against the bar** (the full run at `bc91653`, laptop cool, plugged in and left alone; the table is in [the perf report](jumping-3d-perf-laptop.md#the-stabilized-branch-on-the-second-laptop)):

- **GPU process under 60%: met in all 13 rooms** (3D 17% to 34% at 1920x1080 DPR 2).
- **58 fps: not shown either way.** Headless Edge paced both renderers at about 56.8 fps for the whole run (frames 17.6 ms apart with nothing missed), so neither reaches 58; 3D is within 0.6 fps of today's in 12 rooms. Waterline II reads 53.0 against 56.1 because of one half-second stall of the GPU process the first time the robot swims, which happens on both renderers and fell inside more of 3D's timed episodes.
- **Main thread no higher than today's: met in 8 rooms, not in 5.** 3D's median is lower than today's in 9 rooms. It is over by more than the noise in EVA (median 7.1 against 6.0 ms, at every size), in Spelunk III (p95 20.8 against 19.4, p99 28.8 against 26.0, 7 missed frames against 3), in Assessment wing (p99 29.2 against 22.4, 4 missed against 1), and by 0.8 to 0.9 ms at p95 or p99 in Locks and Balls. None of these rooms drops a frame rate; all are for a performance pass, not this plan.
- **Entry hitches** are the same on both renderers: Spelunk III about 760 ms, Waterline II about 210 ms, Spelunk (Exit I) about 195 ms, every other room under 100 ms.

## Final verification and handoff

```sh
node --test tests/jumping-bus-ending.test.mjs tests/jumping-walk-off.test.mjs tests/jumping-climbables.test.mjs tests/jumping-ladder-passages.test.mjs
npm run levels:check
npm run lint
npx tsc -b
npm run test:fast
git diff --check
git status --short --branch
```

`npm test` contains `npm run test:fast`: when the whole suite is run, the fast tier need not be run as well. What else can be left out, and how long each browser run takes, is under "Browser run times" in [testing.md](testing.md#browser-run-times).

Compare the two checkouts on the same machine. Run this from the implementation checkout, with `BASE` pointing to a verified main checkout. Use the reviewed revision for historical comparison or record the newer baseline used.

```sh
BASE=/Users/nick/code/arcade node -e '
import {runTraces, compareTrace} from "./tests/helpers/jumping-golden.mjs"
const base = new Map((await runTraces({source:process.env.BASE})).map(t => [t.key,t]))
for (const t of await runTraces()) {
  const prior = base.get(t.key)
  const difference = prior ? compareTrace(prior,t) : "added route"
  if (difference) console.log(t.key,difference)
  base.delete(t.key)
}
for (const key of base.keys()) console.log(key,"removed route")
'
node scripts/jumping-flicker.mjs --gate --source /Users/nick/code/arcade
node scripts/jumping-flicker.mjs --gate
```

The reviewed comparison found 164 identical routes, 19 with state or pose differences only, and seven with physics differences confined to Quarantine II, Waterline I and Which Way Is Down. Both checkouts disagreed with all 190 stored golden traces and exceeded the same 25 flicker budgets. Investigate new differences before updating any baseline. Keep intended content changes separate from renderer regressions.

**Run on the second laptop, December 14, on the branch merged with `main` at `951775f`.** The results, with this machine's known failures and the differences from the reviewed comparison, are under "What was checked" in [the hand-over](jumping-3d-stabilization/handoff.md).

**Completion report** — For each numbered item give status, changed files, reproduction, before/after result, tests and remaining risks. Distinguish normal-control play, automated replays, mocked frame plans and real GPU observations. Call out any unresolved failures. Leave broad renderer refactoring and subjective art changes for a separate decision.
