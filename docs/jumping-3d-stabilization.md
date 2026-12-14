# L.A.B. 3D stabilization plan

December 14, 2026 · Implementation handoff · No implementation performed by this review

**Status, December 14:** items 1 to 5 and most of item 6 are done and merged on `claude/distracted-murdock-1873b6`, untested together. What is left, what each fix changed and how to carry on from another machine are in [the hand-over](jumping-3d-stabilization/handoff.md).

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

- [ ] Extend `tests/jumping-ladder-passages.test.mjs` using its existing scene. For each N from 80 through 142, start fresh, hold climb for N ticks at 120 Hz, release for 48 ticks, then resume for 22. Include the transition from the final resting tick. Measure world-space head, elbows, hands, knees and feet with `presentedAthletePose`. Mirror the test for descent where the actor stays on the ladder.
- [ ] Reproduce N = 107 first. The resting feet target jumped from 532 to 518 as the body moved 1.14 units. In the upward sweep, 27 of 63 cases exceeded 8 units per tick. Main had zero.
- [ ] Inspect `athleteAnimation.ts` → `advanceLadderRest`, `climbables.ts` → `ladderStance` and `poses/climbingPose.ts`. Keep the chosen rest target stable during the blend back to motion. Reset it at the appropriate end of the blend, on detachment and ladder changes. Keep it in animation state.
- [ ] **Pass when** the sweep stays below the existing 8-unit continuity bound, stopped hands and feet rest on rungs, and ladder transitions, ropes and physics cadence tests still pass. Watch a stop and restart at normal speed.

## 3 · Contain unsupported drawing operations

- [ ] In a recorder regression test, draw a valid rectangle, save, draw an unsupported radial gradient, restore, then draw another valid rectangle and a figure. Currently the second rectangle is missing. Exercise a change of plane too.
- [ ] In `webgl/recorder.ts`, distinguish diagnostic history from the validity of the current operation. Preserve the original WebGL renderer's whole-frame fallback contract. Check dynamic and retained recordings in `world3d/frame3d.ts`. Verify clipping, transforms and paint are restored correctly.
- [ ] **Pass when** both rectangles and the figure survive, the unsupported element is omitted safely, the reason is reported once, and the 3D frame stays in 3D. Include the EVA booster effect in the browser check.

## 4 · Recover from graphics failure

- [ ] Test loss and restoration of the shared context using `WEBGL_lose_context` in a GPU browser. The reviewed event simulation restored only the old renderer. Compare `worldFrame.ts` with `world3d/gl3d.ts` and `world3d/frame3d.ts`.
- [ ] Recreate 3D resources after restoration, invalidate stale uploads, and clean up listeners on disposal. Separately inject an incomplete framebuffer during allocation or resize. Check the error path through `worldRenderer.ts` and the tick loop in `src/games/UntitledJumpingGame.tsx`. The exception risk was identified in code and a mock, with no real GPU crash observed.
- [ ] **Pass when** two loss/restore cycles return to verified 3D drawing without a reload, the same run continues, and allocation failure leaves a functioning display with a diagnostic. Check that lighting and simulation each advance once per frame as applicable.

## 5 · Honor valid lighting configurations

- [ ] Create a test fixture with 20 active lamps in view, unobstructed and individually distinguishable. Repeat by day and night, with robot headlights, reordered sources and switches. Validation permits 20 authored lamps. The frame plan included 15 by day and 16 at night. No built-in gameplay failure was established.
- [ ] Reconcile `lightingDefinition.ts`, `lightingModel.ts`, `world3d/gl3d.ts` and `World3DFrame.lamps`. Account for the sun and dynamically added headlights. Preserve brightest-light composition and shadow behavior. Correct the diagnostic that claims fallback while continuing to draw a truncated 3D frame.
- [ ] **Pass when** every relevant source contributes in the valid fixture, changing source order does not make a lamp disappear, and ordinary rooms retain reasonable memory and frame times.

## 6 · Verify the current bus implementation

- [ ] **Departure.** In memory, use the existing walk-off fixture with a valid bus goal at (1080, 400) and no landscape. Check `levelProblems`, `world3d/bus3d.ts` and `world3d/frame3d.ts`. At 8.98 seconds the bus was present. At 9.00 seconds neither representation drew it. Preserve existing valid levels by providing a complete departure on both backgrounds. Verify the transition, passenger, final disappearance and results screen. Confirm Exit II still looks continuous at narrow and wide sizes.
  - *Reproduced on the reference laptop, December 14 (from `6add8d17`).* Before a landscape the departure is complete: solid to the far edge, painted up the road and over the crest, passenger seated, gone, result screen (`tests/jumping-bus-ending.test.mjs`, and real GPU frames at 390x844, 1600x900 and 2560x1080 in Edge). Before an interior or with no environment the 3D bus is still drawn by neither representation from 9.00 s; the Canvas renderer finishes it there (filmed before an interior). How the bus should leave a room without a landscape is not designed, so it is left open for the owner; the test records those cases as todo.
- [x] **Vegetation.** In `terrainGroundCover.ts`, apply the paving exclusion to the actual stop and road surfaces for both per-platform cover and legacy spans. An elevated platform lost all eight roots while a legacy span retained 14 roots on paving. Test both elevations, flush and recessed roads, and every depth row.
  - *Fixed December 14:* ground cover is left out only on the sidewalk at the stop's ground and the road at its drop (`busRoad.ts` `onBusPaving`), for per-platform cover and legacy spans. Built-in levels keep the same roots in every row.
- [x] **Road dashes.** The assertion changed during review. The latest focused run passed all 68 tests. Retain the seam and on-screen proportion tests. Visually check the join at the room's far edge before closing this section.
  - *Seen December 14* in Edge on the Adreno X1-85 at 390x844, 1600x900 and 2560x1080 on an empty road: the room's dashes run on into the painted road's with no kink or doubled gap.

## 7 · Prove the renderer is running

- [ ] Add a focused GPU suite such as `tests/browser/jumpingWorld3d.dev.spec.mjs`. Verify actual 3D frame counts advance during each 3D interval and check unexpected declines. The comparison bar and the existence of a renderer object alone cannot establish which renderer drew the frame. Apply the same check to `scripts/profile-jumping-level.mjs`.
- [ ] Cover Boxes crate contact and ledge climb, an Escapade switch at night, ladder stops, water entry and submerged props, power loss, a held-frame renderer switch and the bus departure. Use the development comparison's isolated preview save. Keep the ordinary Canvas and WebGL paths working.
- [ ] Run the GPU suite on a machine with Edge and hardware WebGL. Record skipped GPU checks explicitly.

  ```sh
  JUMPING_WEBGL=1 npm run test:browser -- --project=development-webgl jumpingWorld3d.dev.spec.mjs
  npm run profile:3d-rooms -- --sizes 1280x800@1.5
  ```

  Use `docs/jumping-3d-perf-laptop.md` for the full comparison. At the reference size target at least 58 FPS, GPU busy time under 60%, and main-thread p50, p95 and p99 within measurement noise of the prior renderer. Report entry hitches separately. The earlier M5 Pro results predate these fixes.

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

**Completion report** — For each numbered item give status, changed files, reproduction, before/after result, tests and remaining risks. Distinguish normal-control play, automated replays, mocked frame plans and real GPU observations. Call out any unresolved failures. Leave broad renderer refactoring and subjective art changes for a separate decision.
