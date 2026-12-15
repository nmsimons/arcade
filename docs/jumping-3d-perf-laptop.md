# Measuring the 3D renderer on the reference laptop

Stage 5 of [the 3D renderer's spec](jumping-3d-renderer.md) (section 10) is judged
on the reference laptop: Snapdragon X Elite, Adreno X1-85, hardware Edge. This is
how to run the whole measurement there and what to send back.

## Run it

On a fresh checkout of the branch, in PowerShell or a terminal, with Node 24
(the version in `.nvmrc`) and Edge installed:

```
npm ci
npm run profile:3d-rooms
```

Close other applications and browser windows first, plug the laptop in, and leave
it alone while it runs: anything else using the CPU or GPU changes the numbers.
It takes about two to three hours (on a Mac, 13 rooms took about 25 minutes at one episode
and section each; the default is three episodes and two sections). It needs no
browser download: it drives the installed Edge.

The script builds one production bundle, then measures each of stage 5's rooms
(Escapade, Spelunk, Full Tilt, World I, Spelunk III, Balls, Quarantine, EVA,
Locks, Waterline II, Concourse, Assessment wing, Tower) at 1280x800 DPR 1.5,
1600x900 DPR 2 and 1920x1080 DPR 2 (4K backing), on today's WebGL renderer and
the 3D renderer in turn, playing with the camera moving. Adaptive quality is off.

It writes everything to one folder, `.local/perf/3d-rooms-<time>/`, and prints
its path at the end.

A shorter run, for a first look or a retry of one room:

```
npm run profile:3d-rooms -- --sizes 1280x800@1.5 --episodes 2
npm run profile:3d-rooms -- --rooms escapade,fulltilt
```

If it stops with "Hardware renderer unavailable", Edge drew in software: check
that Edge's graphics acceleration is on (edge://settings/system) and run again.

## What to send back

Zip the results folder without its `bundle` folder, or send these three files:

- `summary.md`: the table to read.
- `summary.json`: the same numbers, for comparing runs.
- `profile.log`: everything the run printed, errors included.

Each room's `report.json` holds every episode, for questions the summary does not
answer.

## What meets the bar

At 1280x800 DPR 1.5, in every room:

- **58 fps or better** on the 3D renderer.
- **The GPU process under 60% busy** (the traced table's first column; it is
  measured at the largest size, so a room under 60% there is under it at the bar's
  size too).
- **Main thread frame time no higher than today's**: the 3D figures for p50, p95
  and p99 at or below today's WebGL figures in the same row, within a few tenths of
  a millisecond (the noise between runs).

The larger sizes are not part of the bar. They show what grows with pixels: a 3D
figure that rises with size much faster than today's points at a cost to cut. The
entry hitch (the longest frame before play) and the traced draw calls, triangles,
uploads, GPU memory and garbage are there for the same reason: to find where the
time goes when a room misses.

## Where this stands

Written on 14 December 2026, when the work on the reference laptop paused. Four passes are done, each with its
own section below. Every change is its own commit on branch `claude/distracted-murdock-1873b6`, on top of
`f4fb8182`. None of it is pushed.

| Pass | What it fixed | Headline on this laptop |
|---|---|---|
| [First pass](#results-the-december-2026-performance-pass) | Redundant GL state, separate stencil fills, per-frame garbage, sound synthesis on the main thread | Escapade on 3D at 1920x1080 DPR 2: GPU process 100% to 34%, 822 to 288 draws |
| [Lamp pass](#the-lamp-pass) | Lamps whose light reaches nothing in view were still drawn and shaded | Spelunk III on 3D at that size: 45 to 60 fps, GPU process 94% to 22% |
| [Simulation pass](#the-simulation-pass) | A record object per value when a robot holds a rope; a sleeping prop's support check | Mean step down 31% in Scaffold V, 13% in Spelunk III; results unchanged |
| [Out-of-view pass](#the-out-of-view-pass) | The retained terrain scene was replayed whole every frame | Spelunk III tiled four times wide: 584 to 72 draws, the same as the single room |

The picture is identical throughout (max difference 0), and the simulation's results are unchanged.

**Against the bar.** Each pass measured the rooms it touched. The 13-room run under [After](#after) is from the
end of the first pass, when Spelunk III was the one room over. The lamp pass brought that room under 60% of the
GPU process at the largest size. The one run of all 13 rooms at the final code was made on the second reference
laptop after the stabilization work: see
[The stabilized branch on the second laptop](#the-stabilized-branch-on-the-second-laptop).

**Known and not this work's.** One unit test fails, "built-in tap-hold route: Which Way Is Down", and fails the
same way at `f4fb8182`. The 12 `jumpingLighting` browser tests and the WebGL default test fail with
`JUMPING_WEBGL=1`, also the same at `f4fb8182`. Each pass's Checks section has the rest.

**Only on this laptop.** Every run's results, bundles and scripts are in `.local/perf/laptop/`, outside Git.

### What is next

In the order suggested:

1. ~~Run all 13 rooms once at the final commit.~~ Done on the second laptop, 14 December:
   [The stabilized branch on the second laptop](#the-stabilized-branch-on-the-second-laptop). What it leaves open
   is listed there: the 58 fps figure in a visible window, the first-swim stall in Waterline II, and the main
   thread in EVA, Spelunk III and Assessment wing.
2. **Decide whether to build both robot graphs at level entry.** Spelunk III builds the player-size graph
   mid-play, one step of about 0.56 s. Building it at entry removes that stall but changes simulation results.
   See [For you to decide](#for-you-to-decide).
3. **Profile the level entry hitch.** Spelunk III takes 455 to 810 ms, Spelunk (Exit I) and Waterline II 150 to
   215 ms, on both renderers. Nobody has looked at where it goes, beyond Spelunk III's 0.75 s robot graph.
4. **Decide on the first key press of a first visit** (180 to 330 ms when the device's audio rate is not
   48 kHz). The fix lets Web Audio resample, which is not sample-identical. See item 3 under
   [What remains rough](#what-remains-rough).
5. **Spelunk III's slowest steps**, about 17.5 ms at p95: ropes swinging free after a release, solved at full
   passes until they settle. No exact shortcut was found. See
   [What was found and left](#what-was-found-and-left).
6. **Look at Which Way Is Down's tap-hold route**, which was failing before any of this.

Not measured at all: the lab-stress benchmarks, and the heavy rooms on a recorded route (medal routes exist for
14 light rooms only, so the heavy rooms' simulation figures come from explorer scripts).

Held back because they change the picture, and not needed now that every measured room is under the bar's GPU
figure: half-resolution or non-multisampled lamp masks, and 2x multisampling on the main target.

## Results: the December 2026 performance pass

The whole pass ran on the reference laptop, on branch `claude/distracted-murdock-1873b6` at `f4fb8182`.
Its changes are committed one optimization at a time (listed under [What changed](#what-changed)), so each can
be reviewed on its own.

### The machine

| | |
|---|---|
| Laptop | Microsoft Surface Laptop, 7th Edition |
| CPU | Snapdragon X Elite X1E80100, 12 cores, 3.4 GHz |
| GPU | Qualcomm Adreno X1-85, driver 31.0.148.0 |
| Memory | 32 GB |
| OS | Windows 11 Enterprise 26H2, build 26300, ARM64 |
| Display | 2496x1664 at 60 Hz, 150% scale (DPR 1.5) |
| Browser | Edge 158.0.4370.61, hardware accelerated (GPU string "Qualcomm(R) Adreno(TM) X1-85 GPU") |
| Audio | output at 96 kHz |
| Node | 26.13.0 (`.nvmrc` asks for 24) |
| Power | Balanced plan, on AC, with everyday apps open (CPU about 5 to 10% idle) |

### How it was measured

Every number below is from **headless Edge with the GPU on** (`scripts/profile-jumping-level.mjs` and
`npm run profile:3d-rooms`), unless it says headed. Headless Edge still draws on the Adreno, and the profiler
checks that it does. Each episode is 8 seconds of play with the camera moving, at 1280x800 DPR 1.5 (the bar's
size: a 960x600 backing at the default art pixel size of 2) and 1920x1080 DPR 2 (a 1920x1080 backing). Two
episodes and two sections per room and size. Adaptive quality is off.

Things to know when reading the numbers:

- **The 1920x1080 DPR 2 frame rate is the clearest GPU signal.** At the bar's size the backing is small, the GPU
  is far from full, and both renderers hold 60 fps in every room. The large size is where GPU costs show up as
  missed frames.
- **Headless Edge paced some runs at 56.7 fps** (a 17.6 ms vsync) from partway through the baseline, on both
  renderers, with no missed frames. That is the headless compositor, not a cost: compare rooms within one run.
- **Main-thread milliseconds wander with the CPU's clock** (docs/jumping-webgl-renderer.md, "After phase 2"):
  this laptop slows its cores when the GPU process is idle. Before-and-after comparisons were interleaved, episode
  by episode, in one run (`--bundle base=... --bundle opt=...`). Differences of a few tenths of a millisecond in
  p50 are noise.
- **Pictures** were compared with `scripts/compare-jumping-frames.mjs` (deterministic play, both DPRs, four
  moments per room) on both renderers. Under load from other work that tool sometimes captures a frame a pixel
  off. Every difference it reported was re-run on a quiet machine, with a base-against-base control.

The profiler gained some measurements for this pass:

- **The GPU process figure was wrong on Windows.** It summed every GPU-process thread, and `GpuVSyncThread`
  reads about 100% busy there because it waits for vsync inside one task. It is now left out. Earlier Windows
  numbers overstate the GPU process by about 100 points.
- `--alloc`: where garbage comes from, by function (V8's sampling heap profiler, per frame).
- `--gl-calls`: every WebGL call per frame, by name.
- Traced runs report garbage collection: pauses, worst pause and share of the main thread.
- `loadMs`: navigation to a built, playable level.
- `--headed`, and `profile:3d-rooms --bundle <dir>` to reuse a built bundle.
- `jumping:measure-skip-layers` now takes the 3D renderer's stages too (`3d-backdrop`, `3d-terrain`, `3d-covers`,
  `3d-meshes`, `3d-masks`, `3d-msaa`, `3d-stencil-fills`, `3d-thin-max`), so `--skip` can price each one by
  leaving it out. That is how the backdrop's cost was found.

### Baseline

At `f4fb8182`, today's WebGL renderer against 3D, headless. Main thread ms are medians of episodes. The full
table is in `.local/perf/laptop/baseline-headless/summary.md`.

| Room | fps at 1.5 | p50 at 1.5 | p99 at 1.5 | fps at 1920x1080@2 | missed at 1920x1080@2 |
|---|---|---|---|---|---|
| Escapade | 60.1 / 60.1 | 8 / 9.1 | 16 / 17.3 | 60.1 / **58.1** | 0 / **146** |
| Spelunk (Exit I) | 60.1 / 60.1 | 8.6 / 7.2 | 20.1 / 16.4 | 60.1 / 60.1 | 0 / 0 |
| Full Tilt | 60.1 / 60.1 | 3.2 / **6.3** | 8.2 / 16.8 | 60.1 / 60.1 | 0 / 0 |
| World I | 60.1 / 60.1 | 6.8 / 7.2 | 16 / 14.5 | 60.1 / 60.1 | 0 / 0 |
| Spelunk III | 60.1 / 60.1 | 10.2 / 9.6 | 20.6 / 18.3 | 60.1 / **37.4** | 1 / **205** |
| Balls | 56.7 / 56.8 | 5 / 6 | 10.8 / 11 | 56.8 / 56.7 | 0 / 0 |
| Quarantine | 56.7 / 56.6 | 5.1 / **7.5** | 15.2 / 17 | 56.6 / 56.7 | 0 / 0 |
| EVA | 56.7 / 56.7 | 5.2 / 5.8 | 14.4 / 10.5 | 56.8 / 56.8 | 0 / 0 |
| Locks | 56.6 / 56.7 | 4.6 / 4.7 | 12.7 / 11 | 56.8 / 56.8 | 0 / 0 |
| Waterline II | 56.2 / 56.1 | 7.2 / 8.4 | 16 / 19.6 | 56.3 / 56.3 | 1 / 1 |
| Concourse | 56.5 / 56.4 | 7.7 / 8.5 | 22.9 / 23.6 | 56.4 / 56.5 | 1 / 6 |
| Assessment wing | 60.1 / 60.1 | 6.9 / 6.9 | 18.1 / 15.8 | 60.1 / 60.1 | 0 / 0 |
| Tower | 60.1 / 60.1 | 7.2 / 7.2 | 14.8 / 16.6 | 60.1 / 60.1 | 0 / 0 |

Traced at 1920x1080 DPR 2 (today / 3D), for the rooms that stood out:

| Room | GPU process busy | draw calls | WebGL calls | garbage KB/frame |
|---|---|---|---|---|
| Escapade | 31% / **100%** | 164 / 822 | 1,130 / **6,662** | 2,705 / 3,412 |
| Spelunk III | 27% / **89%** | 111 / 495 | | 3,657 / 4,238 |
| Spelunk (Exit I) | 38% / 70% | 136 / 226 | | 1,750 / 1,694 |
| EVA | 30% / 53% | 93 / 137 | | 737 / 1,295 |
| World I | 15% / 23% | 68 / 420 | | 3,188 / 3,558 |

Other costs found along the way:

- **The first key press froze the game for 180 to 330 ms** (headless, production build) on both renderers. The
  game makes its sound samples ahead at 48 kHz, but this laptop outputs at 96 kHz, so the first key press found
  them at the wrong rate and made them all again on the main thread. Where the guess was right, the ahead-of-time
  making ran in idle time, and a sound that waited a second was made at once mid-frame: one 10 to 16 ms task a
  second during the first half minute of play.
- **Garbage of 1 to 4 MB a frame** on both renderers, mostly the shared simulation (World I: about 2.5 MB of its
  3.4 MB is from `stepRun`), with garbage collection taking 3 to 7% of the main thread and pauses up to 7 to 23 ms.
  On 3D, lamp strips added about 0.5 MB a frame in EVA.
- **Entering Spelunk III takes a 455 to 510 ms frame** on both renderers (Waterline II about 185 ms).

### Ranked rough spots

1. **3D was GPU-bound at the large size** in Escapade and Spelunk III (100% and 89% of the GPU process; 58 and
   37 fps). The cause was in the retained backdrop scene, found by leaving each stage out (Spelunk III,
   1920x1080 DPR 2, `--skip`):

   | Left out | GPU process | fps |
   |---|---|---|
   | nothing | 95% | 31 |
   | the backdrop scene | **23%** | **60** |
   | lamp masks | 94% | 44 |
   | multisampling | 99% | 38 |
   | thin-max passes, stencil fills, terrain, covers, solids | 92 to 99% | 31 to 33 |

   The backdrop is cheap geometry, but its clips cover the whole view: a full-screen background, two clips (each
   a stencil winding and a cover), the wall, and two unclips. That is eight full-screen passes, and **every one,
   the six that only write the stencil included, ran the lit flat shader**, which loops over every lamp (nine in
   Spelunk III) with a mask fetch for every pixel.
2. **3D sent about 6,600 WebGL calls and 820 draws a frame in Escapade** against today's 1,130 and 164. Most came
   from replaying the retained terrain scene: 128 of its 152 passes were stencil fills (a level's stains and
   speckles, each a translucent path of overlapping rectangles), each a winding draw and a cover draw with their
   state, plus state set again whether or not it had changed.
3. **The first key press** (180 to 330 ms; above).
4. **Garbage** on both renderers (above).
5. **The Spelunk III entry frame** (above): not addressed in this pass.

### What changed

Each change keeps the picture: `compare-jumping-frames.mjs` reported **max 0** (bit-identical) on both
renderers for the eleven rooms it can open, at DPR 1 and 1.5. It cannot open the facility hubs (Concourse,
Assessment wing): it waits for a level's state line, which hubs do not show. They are not pixel-checked; they
draw through the same code. Physics is unchanged: the golden traces pass, and each rewritten query has a test
comparing it with the form it replaced.

**1. WebGL state cache** (`webgl/glState.ts`, `world3d/gl3d.ts`). The 3D renderer sets fixed-function state
before every draw. A small cache now sends only what changed: enable and disable, stencil function, operation
and mask, colour and depth masks, depth function, blend equation and function. It forgets everything at the start
of each frame, because today's renderer shares the context. The mesh program's camera uniforms are set once a
frame, and each mesh's own values only when they differ from the last. Escapade, 1920x1080 DPR 2: WebGL calls
6,632 to 5,771 a frame; GPU process 47% to 39% in the second section. Test: `tests/jumping-gl-state.test.mjs`.

**2. Joined stencil fills** (`webgl/scene.ts`, shared by both renderers). Consecutive stencilled fills drawn the
same way (the same clip, paint, light and plane, contiguous vertices) whose bounds are apart by more than 0.1 world
units now share one winding draw and one cover draw. No sample can be in two of them, so each sample counts and
covers exactly as before. A group stays within 1,024 world units each way, so today's renderer still skips groups
out of view. Escapade, 1920x1080 DPR 2: draws 822 to 283, WebGL calls 5,771 to 2,013, GPU process 39% to 31% in
the second section. World I: draws 420 to 151, WebGL calls 3,400 to 1,080. Test: the new case in
`tests/jumping-webgl-geometry.test.mjs`.

**3. Allocation-free lamp strips** (`world3d/strips3d.ts`, `world3d/frame3d.ts`). The strips' sweeps no longer
build a polygon list for every quadrilateral, a cast point list per body, or a fresh direction pair per point, and
the strips' vertex list is kept between frames. The arithmetic is unchanged. EVA, 3D: garbage 1,291 to 1,126 and
1,211 to 1,028 KB a frame. Test: `tests/jumping-3d-strips.test.mjs` compares exactly with the original.

**4. Less garbage in the simulation's hottest queries** (`terrain.ts`, `robotPhysics.ts`, `propGeometry.ts`,
`boxSupport.ts`). These are shared by both renderers and by every test. Each rewrite does the same arithmetic in
the same order:

- `groundAt` walks a polygon's edges without a list of every surface.
- A wheel's two edge ends are tested without an array.
- `robotTouchesProps` skips building a wheeled bot's hulls (two 32-sided wheels and the chassis) when no prop's
  bounds come within the hulls' reach. `polygonIntersects` would refuse every such prop anyway.
- A tilted prop's outline is built without intermediate lists.
- A crate is left out of its own supports by a test, not by copying the level's solid list for every crate each
  step.

Test: `tests/jumping-step-allocation.test.mjs` compares each with the original on thousands of seeded cases.
Garbage fell by 0.1 to 0.8 MB a frame (Escapade 3D: 3,412 to 2,642 KB a frame, with the strips and the
stencil merge). The simulation's own time did not change: `benchmark-jumping-simulation.mjs` over 112 scripts
and 123,952 ticks reads -1% overall (mean tick 0.575 ms, p95 2.257 ms), and Spelunk III's 3.03 ms mean tick is
unchanged. Garbage collection's share of the browser's main thread did not move measurably either (2 to 7% in every trace,
before and after). Short-lived objects are cheap in V8's young generation. These cuts are the smallest win of the
pass. They are kept because they are exact and tested, and they cost nothing. They are also the ones to drop if a
reviewer finds them harder to read.

**5. Sound samples made in a worker at the device's own rate** (`sound.ts`, `soundSynthesis.ts`,
`soundSamples.worker.ts`):

- A worker makes the samples, off the main thread. They are bit-identical: checked in Edge, all 31 cues and both
  noises at 96 kHz.
- The first audio context's real rate is remembered (`localStorage` `jumping:audio-rate`), so later visits make
  the right one.
- Without a worker, the idle-time path is unchanged. If the samples are not ready, or are at the wrong rate, the
  first key press makes them as before.
- The synthesis moved to its own module so the worker is 8.6 kB (3.5 kB gzip) rather than pulling in the game.

First key press, dev server, headless and headed: the first visit is unchanged (keydown 424 to 600 ms, longest
frame 384 to 583 ms, dev-mode code); **a later visit takes 56 ms, with a longest frame of 33 to 35 ms**. The idle
path's one-sound-a-second tasks during play are gone wherever workers run.

**6. Stencil-only passes skip the lighting** (`world3d/gl3d.ts`). A fill's or clip's winding, a clip's cover and
an unclip write only the stencil. They now draw with the flat program's coverage mode, which returns before the
lighting. It is the same program, so the same samples are covered. 1920x1080 DPR 2, against the build before it:

| Room, section | fps | missed frames | GPU process |
|---|---|---|---|
| Escapade, first | 51.7 to **60.1** | 110 to **0** | 98% to **35%** |
| Spelunk III, first | 31.5 to **44.1** | 220 to 139 | 97% to 80% |
| Spelunk III, second | 39.9 to **54.2** | 159 to 60 | 74% to 54% |

### Tried and reverted

- **Filling a lamp mask's shadows through their own triangles**, instead of a quad over the whole mask once a
  batch, so the fill would cost the shadows' area. Pixel-exact, but no measurable change on Spelunk III or
  Waterline II (46.1 against 45.4 fps; mixed GPU readings). Reverted.
- **A separate trivial-fragment program for the stencil-only passes.** It took the same GPU saving as change 6,
  but changed pixels: the player's outline in Spelunk (Exit I), max 71. A second program compiles the same
  vertex shader with no guarantee of identical positions, so windings and covers disagreed at edges. Replaced by
  change 6, which stays in one program and is exact.

### After

All changes together, the full 13-room run again (headless, 1920x1080 DPR 2, 3D renderer; GPU process,
draws and garbage are from the traced first section). The full table is in
`.local/perf/laptop/final-headless/summary.md`.

| Room | 3D fps | 3D missed | 3D GPU process | 3D draws | 3D garbage KB/frame | today's GPU process |
|---|---|---|---|---|---|---|
| Escapade | 58.1 → 60.1 | 146 → 1 | **100% → 34%** | 822 → 288 | 3412 → 2642 | 31% → 32% |
| Spelunk (Exit I) | 60.1 → 60.1 | 0 → 1 | **70% → 25%** | 226 → 81 | 1694 → 1537 | 38% → 38% |
| Full Tilt | 60.1 → 60.1 | 0 → 2 | 22% → 34% | 398 → 215 | 1398 → 1389 | 17% → 28% |
| World I | 60.1 → 56.7 | 0 → 2 | 23% → 21% | 420 → 155 | 3558 → 2985 | 15% → 19% |
| Spelunk III | **37.4 → 51.2** | 205 → 86 | 89% → 84% | 495 → 203 | 4238 → 3700 | 27% → 25% |
| Balls | 56.7 → 56.7 | 0 → 0 | 23% → 27% | 69 → 53 | 888 → 808 | 27% → 29% |
| Quarantine | 56.7 → 56.7 | 0 → 0 | 24% → 26% | 171 → 74 | 1497 → 1473 | 21% → 27% |
| EVA | 56.8 → 56.8 | 0 → 0 | **53% → 34%** | 137 → 94 | 1295 → 1132 | 30% → 38% |
| Locks | 56.8 → 56.8 | 0 → 1 | 19% → 29% | 132 → 105 | 1337 → 1294 | 15% → 28% |
| Waterline II | 56.3 → 59.7 | 1 → 1 | 29% → 27% | 173 → 107 | 2846 → 2597 | 20% → 22% |
| Concourse | 56.5 → 60.4 | 6 → 9 | 19% → 21% | 201 → 116 | 2495 → 2274 | 29% → 32% |
| Assessment wing | 60.1 → 60.1 | 0 → 0 | 21% → 22% | 205 → 121 | 2463 → 2349 | 26% → 29% |
| Tower | 60.1 → 60.1 | 0 → 0 | 29% → 26% | 244 → 107 | 1836 → 1787 | 30% → 29% |

Reading it:

- 56.7 against 60.1 is the headless pacing (above), not a change.
- The light rooms' GPU process figures rose on **both** renderers between the two runs (today's renderer in
  Locks: 15% to 28%). That is the GPU's clock at low load, not a cost: compare a room's two renderers within one
  run.
- At the bar's size every room but Spelunk III held 60 (or the 56.7 pacing) on both renderers. Spelunk III's row
  is explained under [What remains rough](#what-remains-rough).
- One episode of Concourse at 1.5 on 3D logged 435 missed frames at 60.7 fps. A rate over 60 with missed frames is
  irregular vsync from the headless compositor (machine CPU 49% during that episode). The other size, and the
  traced section, were clean.

**Headed** (a real Edge window on the laptop's own display, `--headed`), 3D at 1920x1080 DPR 2, base against
final interleaved:

| Room, section | fps | missed | GPU process |
|---|---|---|---|
| Escapade, first | 41.6 → **56.9** | 114 → **1** | 99% → **40%** |
| Escapade, second | 56.2 → 56.6 | 6 → 3 | 51% → 31% |
| Spelunk III, first | 29.0 → **43.1** | 184 → 103 | 82% → 76% |
| Spelunk III, second | 35.0 → **51.2** | 152 → 49 | 79% → 44% |

The window was paced at about 56.8 fps. Headed and headless agree.

**Bundle** (the measurement bundles, which include the 3D renderer): assets 3,235,296 to 3,250,233 bytes; JavaScript
gzip 1,008,429 to 1,013,845 bytes (+5.4 kB). The sound worker is 8.6 kB of that. The game chunk is 412 kB
(145 kB gzip), as before.

### What remains rough

In order of what they cost a player on this laptop:

1. **Spelunk III's main thread.** It is the heaviest room to simulate (3.0 ms mean tick, 19 ms frame p95 in the
   Node benchmark; 10 ms p50 in the browser on either renderer). It holds 60 fps at the bar's size on a cool
   machine. After about three hours of continuous measuring, it fell to about 50 fps on **both renderers and both
   builds**, the baseline included (interleaved run `ab-s3-four`: base 50.1 and 50.0 fps, final 50.3 and 52.0 fps
   on today's renderer). That is why the final table's Spelunk III row at 1.5 reads 51 fps: the machine had
   changed, not the code. The laptop has no headroom in this room once it is warm. A later Node CPU profile of
   the step (inclusive time): `solveRope` 41%, `stepRepulsorBot` 28%, the size-frame walk
   (`enterSizeFrame`/`leaveSizeFrame`) 20%, `botNavigationGraph` 16%. Those are where to look next; the step's
   time is not the renderer's.
   *[The simulation pass](#the-simulation-pass) took 13% off Spelunk III's mean step and up to 31% off other
   robot rope rooms. Warm, Spelunk III now keeps 55 to 56 fps on either renderer, against 52 to 55 before. The
   graph's share turned out to be one-off builds.*
2. **Spelunk III's GPU at the large size.** *Fixed by [the lamp pass](#the-lamp-pass): 22% of the GPU process and
   60 fps, the picture unchanged. What follows is how it stood before.* On 3D it is still GPU-bound at 1920x1080 DPR 2 (80 to 84% of the GPU
   process, 44 to 54 fps). With the backdrop fixed, leaving out any one of the lamp masks (one multisampled pass
   per lamp, nine lamps), multisampling or the backdrop gets it to 60. By the bar's rule (GPU process under 60%,
   measured at the largest size) it is the one room still over. Options, all for you to decide because each
   changes the picture:
   - draw lamp masks at half resolution, or without multisampling (softer or more jagged shadow edges);
   - use 2x multisampling instead of 4x on the main target (more jagged edges everywhere).

   A change that would not alter the picture: give each draw only the lamps whose light can reach it, so the
   fragment loop skips the rest. That is only possible if a lamp's light reaches exactly zero at a finite distance.
   Check that before building it.
3. **The first key press on a first visit** still takes 180 to 330 ms (production) when the device's audio rate
   is not 48 kHz, as on this laptop. Later visits are fixed (above). Removing it on the first visit is a trade-off
   for you: play the 48 kHz samples the game already made through the 96 kHz context and let Web Audio resample
   them. It should sound the same (nothing is lost below 24 kHz), but it is not sample-identical.
4. **Entry hitches**, on both renderers: Spelunk III 455 to 810 ms, Spelunk (Exit I) and Waterline II 150 to
   215 ms. Not investigated.
5. **Garbage**, 1 to 3.7 MB a frame, mostly the simulation's. Garbage collection takes 2 to 6% of the main thread,
   with worst pauses of 6 to 23 ms. The cuts here (change 4) did not move the time. A bigger cut, such as keeping
   robot hulls between steps, is only worth doing if a worst pause is caught causing a missed frame.
6. **Today's renderer uploads 3 to 3.8 MB a frame** in Spelunk (Exit I), Concourse and Assessment wing. 3D uploads
   140 to 290 KB there. Not investigated, since 3D is the renderer going forward.
7. **3D uses more GPU memory**: 170 to 237 MB, against 110 to 167 MB for today's renderer.

### Checks

- `npx tsc -b`: passes.
- `npm run lint`: 9 errors, all in three other sessions' checkouts under `.claude/worktrees/` (react-refresh in
  their `src/components/ui/` badge, button and button-group). None are in this tree, and eslint passes on every
  changed file.
- `npm test`: 4,048 tests, 4,042 pass, 5 skipped, 1 fails. The failure, "built-in tap-hold route: Which Way Is
  Down" (the player must enter the powered doorway), fails the same way on an export of `f4fb8182`. The golden
  traces pass. `tests/jumping-sound-samples.test.mjs` was added after that run and passes on its own.
- Browser specs (`npm run test:browser` on the 17 that cover audio, WebGL layers and lighting, terrain order,
  performance, stress levels, robots and props):
  - **105 pass, 2 fail.** The performance monitor test times out on an export of `f4fb8182` too.
  - The stress-levels test is a timing flake: it fails 2 times in 3 on that export as well. At the Auto pixel size
    Load Test takes 3 to 5.4 s to prepare in the development server, and the spec waits 5 s for its canvas.
- With `JUMPING_WEBGL=1` (Edge on the GPU), 6 specs: **94 pass, 14 fail.**
  - The 14 are the 12 `jumpingLighting` tests (6 in each project, Canvas-only included), the WebGL default test
    in the Canvas-only project, and the stress-levels flake.
  - All but the flake fail identically on the export of `f4fb8182`.
- Pictures: max 0 (identical) on both renderers in all eleven rooms the compare tool can open (above).

New tests:

- `tests/jumping-gl-state.test.mjs`: the state cache.
- `tests/jumping-webgl-geometry.test.mjs`: which fills join.
- `tests/jumping-3d-strips.test.mjs`: strips exact against the original.
- `tests/jumping-step-allocation.test.mjs`: each rewritten query against the original.
- `tests/jumping-sound-samples.test.mjs`: the synthesis module imports only types, which keeps the worker
  small; stepwise and whole synthesis agree.

The scripts used for this pass (interleaved A/B, per-stage pricing, pixel runs, the first-key timing) are in
`.local/perf/laptop/`, with every run's results. That folder is outside Git.

## The lamp pass

A follow-up on the same laptop and branch, after `40e9988d`: make the 3D renderer's lamp cost follow the light
that reaches the view, not the number of lamps in the level, with the picture unchanged. Three changes were
built and measured, each on its own. One was kept.

### What was tried

1. **Leave out each lamp whose light reaches nothing in view** (kept). A lamp across the level can face the
   view while rock stops every ray before it. Such a lamp still cost a multisampled mask pass and a turn of every
   lit pixel's loop. `world3d/lampReach.ts` decides it exactly, from the exit edges the lamp's mask is drawn
   from. A lamp is dark when every ray into its read region crosses one of those edges first. The read region
   is everywhere its mask can be read with its cone above zero, grown by what the shaders carry past what is
   seen:
   - a read 0.75 off its surface;
   - a ball's width, and the reads inside it;
   - the glow's half pixel;
   - five texels of filtering and placement.

   It covers whatever the view can show at any depth drawn. A read beyond the mask counts at the edge texel the
   sampler clamps it to. Dust and spray read no mask and take a lamp's cone whatever stands between, so dark
   lamps stay in the lamp uniforms for them alone.
2. **Scissor each lamp's mask pass to the texels its reads can touch** (reverted: no measurable gain).
3. **Give each 32-pixel screen tile only the lamps whose cones can reach it**, through an integer texture read by
   `lampLight`, `strongestLamp` and the air program (reverted). The shader loops do give exactly zero outside
   the cone (the wedge, grown by a ball's radius in `strongestLamp` and half a device pixel for the glow), so it
   was exact. But with the dark lamps gone, lamp shading costs nothing measurable. Turning lamp light off
   entirely (the measurement switch `3d-lamp-light`) moved the GPU process by under a point, with or without
   tiles. The tiles also added 0.1 to 0.15 ms of build time a frame.

### Results

Spelunk III, 3D, 1920x1080 DPR 2, base (`40e9988d`) against each step, interleaved, three episodes each and a
traced one. Lamps are planned per frame, with lamps judged dark in brackets.

**Headless:**

| | base | cull | cull + scissor | all three |
|---|---|---|---|---|
| First section fps (missed) | 45.2 (112) | **60.1 (0)** | 60.1 (0) | 60.0 (1) |
| First section GPU process | 94% | **22%** | 22% | 23% |
| First section lamps | 8.98 | 4.74 (4.23) | 4.74 | 4.74 |
| First section main thread p50 / p95 ms | 12.4 / 29.3 | 9.6 / 13.4 | 9.6 / 13.0 | 9.7 / 13.6 |
| Second section fps (missed) | 54.8 (41) | **60.0 (1)** | 60.1 (0) | 60.0 (1) |
| Second section GPU process | 90% | **19%** | 20% | 19% |
| Second section lamps | 6.44 | 2.97 (3.50) | 2.97 | 2.97 |
| Draw calls per frame (first, second) | 205, 180 | 178, 156 | 177, 156 | 178, 156 |
| 3D build ms (first, second) | 0.59, 0.40 | 0.61, 0.50 | 0.61, 0.46 | 0.70, 0.58 |

**Headed** (a real Edge window at about 60 Hz):

| | base | cull | cull + scissor | all three |
|---|---|---|---|---|
| First section fps (missed) | 44.2 (128) | **60.1 (0)** | 60.1 (0) | 60.1 (0) |
| First section GPU process | 100% | **26%** | 26% | 27% |
| Second section fps (missed) | 52.0 (71) | **60.1 (1)** | 60.0 (1) | 60.1 (0) |
| Second section GPU process | 97% | **22%** | 25% | 23% |

The cull halves the lamps planned in both sections (four of nine, and three or four of six, are behind rock).
That takes Spelunk III from GPU-bound to under the bar's 60%. Its own cost is 0.02 to 0.1 ms a frame of build
time (one region test per lamp in view). Under the cull, the scissor and the tiles are within
noise.

**Lamp shading's price** (traced GPU process, lamp light on against off):

- cull + scissor: 22.3% against 22.0%, and 18.5% against 18.9%;
- all three: 22.2% against 22.8%, and 19.1% against 19.2%.

**Stress case:** `--repeat 4` tiles Spelunk III four times, walled apart. The level format caps spotlights at 20
(`MAX_LIGHTS`), so the copies carry 20 lamps: the first room's 11 and 9 more, all out of reach. The single room
was measured in the next run.

| | base, single | base, x4 | cull, single | cull, x4 |
|---|---|---|---|---|
| First section fps (missed) | 45.1 (114) | 43.8 (124) | 60.1 (0) | 60.1 (0) |
| First section GPU process | 96% | 97% | 23% | 28% |
| First section lamps | 8.98 | 8.98 | 4.74 | 4.74 (4.24) |
| Second section fps (missed) | 54.6 (42) | 47.8 (93) | 60.1 (0) | 60.1 (0) |
| Second section GPU process | 96% | 97% | 22% | 25% |
| Second section lamps | 6.44 | 7.17 | 2.96 | 2.96 (4.27) |
| Draw calls per frame (first section) | 205 | 608 | 178 | 583 |

With the cull, the lamps planned are identical whatever the level holds. In base, the copies' lamps reach the
second section by their cones (7.17 against 6.44). The cull's remaining 3 to 5 points of GPU in the stress case
come with 3.3 times the draw calls: the copies' things are drawn though they are out of view (see below), not
their lamps. The main thread's p50 rises from 9.7 to 12.6 ms for simulating four rooms.
`tests/jumping-3d-lamp-reach.test.mjs` covers the same case without the cap: 44 lamps in the four copies, of
which exactly the single room's lamps are planned.

### Pictures

`scripts/compare-jumping-frames.mjs` gave max 0 for base against all three changes together. The run covered 15
lamp-lit rooms, three start points each, eight moments over 6.3 s of running and jumping, at DPR 1 and 1.5: 656
frames. The rooms:

- Exit II: lamps 9000 units off, cones reaching the entrance, half blocked at the second start;
- Spelunk III, Escapade, Pinball (balls), Exit I, Tower and Tower II (day), Drift, EVA;
- Quarantine III (a robot's headlight), Ramping Up, Coins, Which Way Is Down, Ascent, Lock Out 1.

The cull alone was checked on Exit II, Spelunk III, Escapade, Pinball and Quarantine III: max 0. Run the comparer
on a quiet machine. While `npm test` ran beside it, Exit II's entrance differed by up to 135, and base against
base under the same CPU load gives exactly those differences.

Two faults were found on the way, and both are now covered by tests:

- The first build left dark lamps out of the uniforms entirely. But matter in the air (dust, spray) reads no
  mask and takes those cones whatever stands between, so it would have lost their light: Exit II's far lamps
  reach its entrance. (The difference first seen there, max 27, may have been the load noise above. The fault
  follows from the shader either way.)
- The scissor build at first drew only the texels inside the wedge. A ball or a solid seen beyond the mask reads
  the mask's clamped edge texel, which can lie outside the wedge, so it read stale texels (Exit II at DPR 1,
  max 163). The read region now clamps reads to the mask as the sampler does. That also makes the cull count
  light that reaches such a texel.

### What remains rough

- **Things out of view are drawn.** The stress case draws 583 calls a frame against 178 for the single room, with
  the same view. Each thing's mesh appears to be drawn wherever it is. Not investigated here. That guess was wrong:
  [the out-of-view pass](#the-out-of-view-pass) found the retained terrain scene replayed whole, and fixed it.
- **The main thread** in Spelunk III: see [What remains rough](#what-remains-rough), item 1.

### Checks

- `npx tsc -b`: passes.
- eslint passes on every changed file.
- `npm test`: the one known failure, "Which Way Is Down" (as above).
- Browser specs: the 17 above plus the 12 lighting, daylight, headlight and flicker specs, 189 pass.
  - With `JUMPING_WEBGL=1`, the 6 above: 95 pass and 13 fail, the known 12 `jumpingLighting` tests and the WebGL
    default test.
  - The stress-levels flake passed both times.
- The production project serves `dist/`, which is older than this work, so its specs do not see it.

New tests, `tests/jumping-3d-lamp-reach.test.mjs`:

- walls and gaps (a slit a hundredth of a unit wide keeps its lamp);
- blockers that cross;
- a random check that a region judged dark is dark at every point;
- Spelunk III's dark lamps checked by sampling;
- the 44-lamp case;
- the mask margins, a ball beside the wedge, and reads beyond the mask;
- dark lamps still lighting dust and spray.

The runs are in `.local/perf/laptop/lamps/`. The reverted scissor and tiles are kept there too, in
`split/v-kept-full/`.

## The simulation pass

A follow-up on the same laptop and branch, after `3fa14a41`: make the simulation step cheaper without changing
a single result. Two changes were kept, two were tried and reverted, and the rest of the step was measured and
left alone. Every golden trace, medal route and tap-hold route ends exactly as before (Which Way Is Down still
fails, as it has since `f4fb8182`), and the 112 timed scripts end in the same place on both builds.

This section is here rather than in [the performance notes](jumping-performance.md) because it continues this
laptop's measured passes, with the same machine, methods and bar, and answers item 1 of
[What remains rough](#what-remains-rough). The performance notes point here.

### How it was measured

- **The step, in Node.** The benchmark's scripts (`scripts/benchmark-jumping-simulation.mjs`, frame cadence: two
  120 Hz ticks and the poses a frame) replayed in one process with both builds loaded side by side, alternating
  build by build and script by script (`.local/perf/laptop/sim/ab.mjs`). This laptop's speed drifts by a factor
  of two with its temperature: the same Scaffold V script took 3.4 ms a tick warm and 1.7 ms cool. Separate runs
  minutes apart could not tell a 10% change from the drift; interleaving can. With three or four rounds, rooms no
  change touches moved by up to 3% either way, so smaller differences are noise. Two rounds are noisier (below).
- **Profiles.** An in-process CPU profile of each heavy room's scripts (200 µs sampling), read by inclusive share
  of the step.
- **The browser.** `scripts/profile-jumping-level.mjs` on production bundles of each commit, interleaved episode
  by episode, at the bar's size (1280x800 DPR 1.5), with traced episodes for garbage and collection.

### Where the step's time went

Inclusive share of the step, explorer scripts, before this pass:

| Room | Rope solver | of it, the size-frame walk | Robots | of it, graph builds | Props | Poses and animation |
|---|---|---|---|---|---|---|
| Spelunk III | 45% | 23% | 29% | 15% | 7% | 9% |
| Scaffold V | 72% | 49% | 14% | 0% | 0% | 9% |
| Ascent | 67% | 42% | 14% | 3% | 0% | 10% |
| Scaffold IV | 65% | 39% | 20% | 2% | 0% | 10% |
| Waterline II | 7% | 7% | 30% | 6% | 17% | 11% |
| World 1 | 5% | 0% | 12% | 0% | 40% | 11% |
| Exit II | 12% | 0% | 0% | 0% | 39% | 23% |
| Escapade | 1% | 0% | 0% | 0% | 54% | 12% |

The rope solver's cost in the robot rooms is the robot holding a rope, not the player: the player climbs for
under a quarter of any of these scripts. A robot larger than the player (`Player.size`) holds the rope in its own
frame, scaled by 1/size, and the rope solver carries it into that frame and back on every pass, 32 or more a step.
The constraint itself (`constrainRopeBody`) was 4 to 6% of the step; the frame's bookkeeping around it was 20 to
50%.

### What changed

1. **The size frame keeps its record flat** (`b68be9bc`, kept). Entering kept each value in a map of maps of
   `{ original, entered }` records, and read and wrote each rope particle through a list of key names. It now
   keeps an object's values three to an entry in one list, and reads particles by name. Every value enters and
   leaves exactly as before. `tests/jumping-size-frame.test.mjs` holds the new form to the old one, written out in
   the test, on body states taken every six ticks from Scaffold V and Ascent, in every mode, with seeded changes
   made in the frame (values changed, rewritten unchanged, set to -0, particles replaced, reversed and added).
   Broken on purpose, it fails on the first tick.

   Node, interleaved against `3fa14a41` (explorers, two rounds):

   | Room | Tick mean, ms | Tick p95 | Frame p95 | Collection a run |
   |---|---|---|---|---|
   | Spelunk III | 6.17 → 5.28 (-15%) | 17.45 → 17.51 | 36.42 → 36.29 | 112 → 89 ms |
   | Scaffold V | 5.12 → 3.52 (-31%) | 7.71 → 5.23 | 16.28 → 11.19 | 74 → 58 ms |
   | Ascent | 4.32 → 3.17 (-27%) | 8.61 → 6.88 | 18.22 → 14.89 | 65 → 62 ms |
   | Scaffold IV | 3.37 → 2.36 (-30%) | 9.44 → 5.90 | 19.42 → 12.18 | 58 → 42 ms |
   | Waterline II | 3.08 → 3.03 (-2%) | 5.34 → 5.21 | 11.14 → 11.00 | 63 → 70 ms |
   | Scaffold III | 1.70 → 1.37 (-19%) | 5.78 → 4.10 | 12.54 → 8.67 | 44 → 35 ms |

   Browser, interleaved, 1280x800 DPR 1.5, today's renderer (frame CPU p95 in ms, garbage a frame in KB, worst
   collection pause in ms):

   | Room, section | Frame p95, ms | Missed frames | Garbage a frame, KB | Worst pause, ms |
   |---|---|---|---|---|
   | Scaffold V, 300:1375 | 19.3 → 20.1 | 7 → 4 | 3643 → 3055 | 4.2 → 5.6 |
   | Scaffold V, 800:625 | 10.1 → 11.3 | 9 → 8 | 2453 → 2413 | 3.2 → 4.4 |
   | Ascent, 200:4905 | 16.5 → 14.7 | 6 → 2 | 3729 → 3178 | 8.0 → 3.2 |
   | Ascent, 1225:1738 | 16.0 → 15.2 | 4 → 4 | 3284 → 3014 | 7.0 → 8.4 |
   | Spelunk III, 150:3820 | 15.6 → 17.1 | 2 → 0 | 4058 → 3867 | 8.8 → 4.6 |
   | Spelunk III, 2500:3110 | 18.5 → 15.9 | 2 → 0 | 3956 → 3554 | 5.6 → 2.6 |

   The browser's episodes run right and jump from two fixed starts, and the robot spends little of them on a
   rope; the explorer scripts wander, and its robot follows them onto ropes. So the Node figures show the change
   more clearly. Garbage fell in every section.

2. **A sleeping prop's support is checked against bounds read once** (`89cc22b3`, kept). Each step, each sleeping
   prop's support query copied the list of every solid but itself, hundreds of convex terrain pieces, and tested
   each one's bounds again. The bounds are now read once a step into flat numbers, and the query is given only the
   solids whose bounds meet its probe, which are the only ones it could hit (`roundQueryNear`). The hits and
   their order are the same; `tests/jumping-step-allocation.test.mjs` holds it to the old form on seeded scenes
   of circles, polygons and boxes.

   Node, interleaved against `b68be9bc` (explorers, three rounds):
   
   | Room | Tick mean, ms | Tick p95 | Frame p95 | Collection a run |
   |---|---|---|---|---|
   | Spelunk III | 5.33 → 5.06 (-5%) | 17.21 → 16.78 | 35.95 → 34.95 | 90 → 89 ms |
   | World 1 | 2.84 → 2.81 (-1%) | 6.26 → 6.59 | 12.66 → 13.49 | 150 → 143 ms |
   | Waterline II | 2.82 → 2.80 (-1%) | 4.51 → 4.59 | 9.58 → 9.65 | 54 → 59 ms |
   | Exit II | 2.30 → 2.14 (-7%) | 6.39 → 6.28 | 14.69 → 14.27 | 77 → 60 ms |
   | Escapade | 2.26 → 2.02 (-11%) | 3.75 → 3.39 | 8.78 → 7.83 | 70 → 62 ms |
   
   Browser, interleaved, 1280x800 DPR 1.5, today's renderer: Escapade frame p95 16.9 → 16.7 and 17.0 → 16.3 ms
   in its two sections, Exit II 26.0 → 23.6 and 18.7 → 18.3 ms. Garbage a frame moved by under 7% either way.

3. **Skip a rope particle beyond every contact box at once** (reverted). In the rope solver's contact loop, a
   particle outside the union of the nearby boxes misses each of them. Exact, but no gain beyond the noise
   (0.97 to 1.03 across five rooms): in caves the boxes are large and their union holds the whole rope.
4. **A list instead of a set for the walk's measured keys** (reverted): no gain beyond the noise.

### What was found and left

- **The robot's planning is built once, not every step.** The navigation graph is cached per run and body size,
  and rebuilt only when the water crosses a 40-unit band. No explorer script moved the water that far. Every
  graph cost in the profiles is a one-off build. Spelunk III builds two: its robot's own (size 1.35, about
  0.75 s) the first time it plans, and the player's (size 1, about 0.56 s) the first time it predicts where the
  player is going, which in the runner script is at tick 175, mid-play. Route searches from the graph were 0.1% of
  the step. In Waterline II the graph is likewise built once; the water key stayed put.
- **A held rope's frame cannot be entered once a step instead of once a pass.** Between body constraints, the
  pass loop pushes the grip off a wall it reads from the rider's own `climbing.wall` (`load.wall`) in world units;
  in the frame for the whole step it would read frame units. A rider of size 1 already skips the frame.
- **The sleeping-rope check scales with the level, but costs little**: filtering the platforms near a rope and
  testing whether it may sleep took 0.5 to 1.4% of the step in every room. A spatial lookup would save less than
  the noise.
- **Poses and animation** take 9 to 12% of the time in most rooms and 23% in Exit II, mostly the clearance
  checks of slide entries and dry turns. The runner explorer reverses and slides far more than a player does,
  so the scripts overstate it.
- **Spelunk III's tick p95 did not move** (17.5 ms in the warm runs). Profiled on their own, its slowest tenth
  of steps spend two thirds of their time in the rope solver with the robot on the ground and the player off the
  ropes: ropes swinging free after a release, solved at full passes until they settle. Most of the rest is the
  player-size graph build. That is the rope's own work, with no exact shortcut found.
- **What remains in the robot rooms** is the rope solver itself (constraints, contacts and bends, already on flat
  numbers) and the rest of the size-frame walk (10 to 27%), mostly its generic walk over the climb's objects. A
  hand-written walk for the grip alone would be faster but would repeat the walk's knowledge of which values are
  lengths, and drift from it.
- **Props** in World 1, Exit II and Escapade: building the correction stage's neighbourhoods over every solid
  each step (8% in Escapade), and each resting box's support against every barrier (6%). Both scale with the
  level; neither was changed here.

### How well the scripts stand for play

Recorded medal routes exist for 14 rooms, none of them heavy. Against the explorer scripts in those rooms:

| Room | Explorers: tick mean / p95 | Medal route: tick mean / p95 |
|---|---|---|
| Drain | 0.77 / 1.92 | 0.62 / 1.43 |
| Coins | 0.54 / 1.53 | 1.08 / 1.79 |
| Which Way Is Down | 0.40 / 0.80 | 0.44 / 0.94 |
| Full Tilt | 0.40 / 4.30 | 0.39 / 0.66 |
| Loopholes | 0.30 / 0.51 | 0.51 / 1.11 |
| jk | 0.18 / 0.33 | 0.19 / 0.37 |
| drift | 0.18 / 0.29 | 0.20 / 0.48 |
| Boxes | 0.14 / 0.23 | 0.17 / 0.27 |
| Spire I | 0.13 / 0.20 | 0.25 / 0.58 |
| 05 | 0.11 / 0.16 | 0.15 / 0.22 |
| 03 | 0.11 / 0.31 | 0.18 / 0.29 |
| curling | 0.10 / 0.15 | 0.15 / 0.25 |
| Lock Out 2 | 0.08 / 0.15 | 0.18 / 0.32 |
| nine | 0.04 / 0.07 | 0.03 / 0.05 |

A route reaches further into its room than an explorer does, where the mechanisms are, so its mean tick is
usually higher (up to twice, Lock Out 2 and Coins). An explorer's p95 can be far higher (Full Tilt 4.3 against
0.66 ms), from a spike a player never meets. Neither covers a heavy room. The heavy rooms' figures here are the
explorers' and should be read as such.

### Results

Every room, Node, interleaved against `3fa14a41` (explorers, two rounds; the 15 dearest of 49):

| Room | Tick mean, ms | Tick p95 | Frame p95 | Collection a run |
|---|---|---|---|---|
| Spelunk III | 3.00 → 2.61 (-13%) | 8.91 → 8.81 | 18.69 → 18.45 | 79 → 71 ms |
| Scaffold V | 2.45 → 1.70 (-31%) | 3.43 → 2.52 | 6.90 → 5.18 | 53 → 44 ms |
| Ascent | 2.11 → 1.56 (-26%) | 4.08 → 3.35 | 8.62 → 7.18 | 51 → 41 ms |
| Waterline II | 1.84 → 1.66 (-10%) | 3.21 → 2.86 | 6.58 → 5.91 | 62 → 49 ms |
| Scaffold IV | 1.74 → 1.23 (-29%) | 4.59 → 3.01 | 9.31 → 6.10 | 43 → 37 ms |
| World 1 | 1.65 → 1.56 (-6%) | 5.43 → 4.20 | 8.91 → 8.14 | 122 → 136 ms |
| Tower II | 1.47 → 1.63 (+11%) | 2.53 → 2.96 | 6.39 → 7.42 | 49 → 67 ms |
| Exit II | 1.22 → 1.12 (-8%) | 3.29 → 3.20 | 7.67 → 7.49 | 51 → 47 ms |
| Escapade | 1.13 → 1.06 (-6%) | 2.06 → 2.00 | 4.48 → 4.65 | 53 → 57 ms |
| Scaffold I | 1.08 → 0.95 (-12%) | 2.81 → 2.58 | 5.97 → 5.66 | 34 → 28 ms |
| Scaffold III | 0.89 → 0.72 (-19%) | 3.14 → 2.35 | 6.78 → 4.70 | 27 → 24 ms |
| 08 | 0.85 → 0.81 (-5%) | 1.72 → 1.68 | 3.67 → 3.44 | 26 → 27 ms |
| Quarantine II | 0.84 → 0.80 (-5%) | 1.16 → 1.16 | 2.65 → 2.63 | 22 → 22 ms |
| Tower | 0.82 → 0.88 (+8%) | 1.73 → 1.86 | 4.19 → 4.49 | 34 → 35 ms |
| Drain | 0.77 → 0.77 (-0%) | 1.92 → 1.91 | 4.13 → 4.03 | 15 → 15 ms |

Over all 98 explorer scripts: mean tick 0.65 → 0.59 ms, tick p95 1.52 → 1.39 ms, frame p95 3.46 → 3.22 ms.
These runs were made at different temperatures, so compare within a table, not across them. Two rounds are
noisy: Tower and Tower II, which neither change touches, read 8 to 11% slower here and within 3% either way in a
four-round rerun, and Waterline II's -10% is not borne out by the three-round runs of each change (-2% and -1%).

Spelunk III at 1280x800 DPR 1.5, base and final, on both renderers, interleaved:

| | Today's renderer, base → final | 3D, base → final |
|---|---|---|
| Cool, 150:3820 | 60.1 → 60.0 fps, p95 15.9 → 16.7 ms, 0 → 1 missed | 60.1 → 60.1 fps, p95 13.2 → 13.8 ms, 0 → 0 missed |
| Cool, 2500:3110 | 59.7 → 60.0 fps, p95 18.3 → 16.6 ms, 3 → 1 missed | 60.0 → 60.1 fps, p95 14.6 → 14.3 ms, 1 → 0 missed |
| Sustained, 150:3820 | 53.6 → 55.3 fps, p95 28.8 → 23.9 ms, 97 → 59 missed | 52.3 → 55.3 fps, p95 32.9 → 21.8 ms, 165 → 36 missed |
| Sustained, 2500:3110 | 55.3 → 56.2 fps, p95 23.9 → 21.3 ms, 48 → 22 missed | 54.4 → 56.1 fps, p95 25.2 → 19.5 ms, 62 → 20 missed |

Cool is three 8-second episodes per section, right after a rest; sustained is two 30-second episodes per section
straight after, on a laptop already warm from an hour of measuring. Cool, all four hold 60 fps and the
differences are within the noise; garbage a frame is 1 to 19% lower on the final build. Warm, the final build
keeps 2 to 3 fps more and misses about half as many frames or fewer, on both renderers. The longer episodes give the
robot time to reach the ropes, which the 8-second ones mostly do not. Spelunk III still drops below 60 once the
laptop is warm.

### For you to decide

- **Build both robot graphs at level entry.** Spelunk III's player-size graph is built mid-play the first time its
  robot predicts the player, a single step of about 0.56 s (more on a warm laptop). Building it at entry would
  move that into the entry hitch. It changes results: the graph reads the exact water levels when it is built,
  and can differ where the water has moved within one 40-unit band since entry.

### What remains rough

- **Spelunk III once the laptop is warm**: 55 to 56 fps on either renderer (above), with free-swinging ropes
  setting the slowest steps.
- **The level entry hitch**, which includes Spelunk III's first robot plan building a 0.75 s graph, and the 3D
  renderer drawing things out of view: both outside this pass. The second is fixed in
  [the out-of-view pass](#the-out-of-view-pass).

### Checks

- `npx tsc -b`: passes.
- eslint passes on every changed file.
- `npm test`: 4063 tests, 4057 pass, 5 skipped, and the one known failure, "Which Way Is Down" (as above).
- Golden traces, built-in medal routes and tap-hold routes: unchanged after each change, apart from that
  known failure.
- Browser specs for robots, ropes, props, balls, boxes and water (42 files, production and development
  projects): 139 pass. The production project serves `dist/`, which is older than this work, so only the
  development project's specs see it.
- New tests:
  - `tests/jumping-size-frame.test.mjs`: the size frame against its old form, on bodies from real runs;
  - `tests/jumping-step-allocation.test.mjs`: the sleeping prop's support query against its old form, on seeded
    scenes.

The runs, bundles and scripts (`ab.mjs` for interleaved Node runs, `scripts.mjs` and `slow.mjs` for profiles,
`br.sh` and `s3.sh` for the browser) are in `.local/perf/laptop/sim/`, outside Git.

## The out-of-view pass

A follow-up on the same laptop and branch, after `3c499176`. The lamp pass left one rough spot: the stress case drew
583 calls a frame against 178 for the single room, with the same view. This pass asked whether the 3D renderer
draws things out of view and, if it does, how to make the cost of a frame follow what is in view rather than the
level's size, with the picture unchanged. It does, and one change was kept. The guess in the lamp pass ("each
thing's mesh") was wrong: the cost is the retained terrain scene.

### How it was measured

As before: `scripts/profile-jumping-level.mjs` on the 3D renderer, 1280x800 at DPR 1.5, two sections a room, the
bundles interleaved, three episodes each and a traced one, headless and in a real Edge window. The base is
`89cc22b3`, which has the same code as `3c499176`.

**Both sides are built from a `git archive`.** A bundle built from the working tree takes `.env.local`, and with it
the sign-in code (the OAuth client IDs); one built from an archive does not. The first build of the cull came from
the working tree and was set against an archive-built base. It read 1 to 1.5 ms worse on Exit II's main thread, in
stages it does not touch. The run was stopped, the cull was built again from an archive, and every figure below
comes from that pair. Measured directly, the sign-in code makes no difference to play (see
[Earlier comparisons](#earlier-comparisons-and-the-sign-in-code)). The confounded run is kept apart, in
`pa-env-confounded/`.

### Where the draws went

An instrumented copy of the base counted, for each stage of a frame, its draws and triangles, and how many of
them touch the canvas. Figures are per render:

| Room | Terrain draws | Terrain in view | All draws | All in view | GPU process | GL calls |
|---|---|---|---|---|---|---|
| Spelunk III | 224 | 15% | 340 | 38% | 18.9% | 1369 |
| Spelunk III, four times wide | 1030 | 3% | 1124 | 9% | 24.7% | 4415 |
| Exit II | 985 | 10% | 1081 | 16% | 28.4% | 4186 |
| World I | 227 | 12% | 301 | 29% | 16.4% | 1174 |
| Full Tilt | 298 | 21% | 458 | 40% | 34.7% | 1855 |
| Escapade | 292 | 11% | 504 | 34% | 26.5% | 1989 |

- **The retained scenes are the cost.** These are the backdrop on the wall, the terrain on the cut plane, and the
  ground cover's four rows. They are built once a level and zoom, with no view, and were replayed whole every
  frame. The terrain alone is 85 to 95% of the extra draws. Exit II's backdrop is 26,500 triangles a frame, none
  in view.
- **The rest already follow the view.** The per-frame passes are recorded against the view (50 to 94% of their
  draws touch it), the masks are drawn for lamps in view, and each mesh is one draw.
- **The main thread**, in a CPU profile of Exit II: the 3D render is 9 to 12% of busy time. The level-wide walks
  over things the frame draws are each 0.6% or under:
  - every mechanism (0.6%);
  - loose bodies (0.6%);
  - ropes (about 0.5%);
  - water fronts (0.4%);
  - the ground under each plate (0.4%).

  That is about 0.1 ms a frame, and none of it grows in the tiled case, which repeats terrain only. They were left
  alone.

### What changed

**The replay leaves out art that can touch no pixel of the canvas** (`world3d/cull3d.ts`, used by `Gl3D.passes`).
Every direct pass, stencil fill, stroke and thin pass in a retained scene already carries a box around its vertices,
in world units on its plane. The replay maps that box to the canvas through the plane's own scale and offset. If
the box lies more than 2 pixels outside the canvas, the pass is skipped. Today's WebGL renderer already did this
(`webgl/glFrame.ts`); the 3D renderer now does it too.

- **A clip that misses the canvas** is skipped with everything inside it, through its unclip. It marks no sample,
  so nothing inside it could draw, and the stencil stays balanced.
- **It is exact.** A box bounds its pass's vertices, so a skipped pass would have drawn no sample. That includes
  multisampled edges, filtering and anything a shader reads: a fragment exists only inside the triangles. Each
  plane is tested on its own, and the wall plane sees past the cut plane on the left, right and below, while the
  cut sees further above. Each scene is tested on the plane it is drawn on, so whatever reaches in from either side
  is kept.
- **The retained scenes are not rebuilt.** The replay skips ranges by their boxes, so a frame costs one box test
  per pass in a scene, and the drawn passes are the same whatever the level's size.
- **The scenes' textures stay uploaded.** Before this change, every frame drew every pass, so every texture a
  retained scene paints with was uploaded at entry and never swept. A skipped pass reads no texture. Left to the
  sweep, such a texture would have been uploaded only when the camera first reached it, and deleted 300 frames
  after it left, then uploaded again mid-play. The replay now marks a drawn scene's textures as used. GPU memory is
  as before (Exit II: 92.6 MB on both builds; 76.7 MB without the fix, when 4 of its 7 scene textures were never
  uploaded).

The frame's own passes go through the same test. They were already recorded against the view, so few are left out.

### Results

Base against the cull, both built from an archive.

**Headless**, per frame, with the first and second section:

| Room | Draws | GL calls | GPU process | Main thread p50 ms |
|---|---|---|---|---|
| Spelunk III | 179 → 71, 156 → 44 | 1445 → 607, 1278 → 397 | 21.0 → 19.7%, 18.8 → 17.0% | 9.0 → 9.3, 8.9 → 8.1 |
| Spelunk III, four times wide | 584 → 72, 551 → 34 | 4560 → 614, 4320 → 318 | 26.8 → 18.1%, 22.4 → 12.5% | 10.6 → 10.3, 9.2 → 8.6 |
| Exit II | 545 → 55, 540 → 105 | 4217 → 523, 4172 → 959 | 27.8 → 18.2%, 28.6 → 17.2% | see below |
| World I | 151 → 38, 157 → 55 | 1184 → 316, 1217 → 428 | 18.4 → 16.1%, 19.4 → 16.7% | 8.9 → 8.7, 9.2 → 9.4 |
| Full Tilt | 203 → 63, 215 → 76 | 1600 → 528, 1745 → 686 | 20.6 → 21.9%, 32.3 → 28.0% | 6.1 → 4.4, 6.5 → 6.7 (second round) |
| Escapade | 261 → 98, 249 → 81 | 2048 → 831, 1955 → 696 | 33.0 → 27.9%, 29.0 → 24.7% | 8.0 → 7.5, 7.8 → 8.6 |

**Headed**, a real Edge window, with the textures kept (the version committed):

| Room | Draws | GPU process | fps (missed), first section | Main thread p50 ms |
|---|---|---|---|---|
| Spelunk III | 179 → 71, 156 → 44 | 25.2 → 22.6%, 21.6 → 17.0% | 55.9 (6) → 56.0 (7) | 12.9 → 12.8, 11.9 → 12.2 |
| Spelunk III, four times wide | 586 → 69, 550 → 32 | 26.3 → 16.6%, 25.5 → 12.7% | 47.7 (62) → 49.2 (53) | 16.6 → 16.1, 12.2 → 12.4 |
| Exit II | 545 → 54, 541 → 102 | 31.3 → 17.1%, 32.8 → 18.8% | 53.2 (14) → 53.7 (16) | 10.0 → 9.3, 10.5 → 10.3 |

The laptop was warm for the headed runs, so both sides ran at 56 fps or less.

- **The draws now follow the view.** The tiled level holds four times the terrain and now draws as many calls as
  the single room (72 and 34 against 71 and 44). GL calls fall by 60 to 93%, and the GPU process by up to 14
  points.
- **The 3D draw stage** halves on the main thread: Exit II's goes from about 1.1 to 0.5 ms.
- **Larger tiled levels cannot be built.** `--repeat 8` makes Spelunk III wider than `MAX_LEVEL_WIDTH` (24,000), and
  the level does not load. Four times is the largest tiled case.

**Exit II's main thread**, headless, reads about 0.5 ms higher at p50 with the cull: 9.92 against 9.44 ms and 10.12
against 9.58 ms, over 15 episodes a side. The draw stage it changes falls by 0.6 ms. The stages it does not touch,
recording and building, rise by 0.1 ms each, and the rest of the frame by more.

A third bundle settles where that comes from. It is the cull's own code with the skip turned off, so it still makes
every decision but draws every pass. Six episodes of each:

| Exit II, headless | base | cull | cull, skip turned off |
|---|---|---|---|
| p50 ms (first, second section) | 9.83, 10.05 | 10.88, 10.52 | 10.28, 10.10 |
| Record ms | 1.32, 1.26 | 1.49, 1.41 | 1.32, 1.25 |
| Build ms | 0.85, 0.56 | 0.98, 0.62 | 0.85, 0.56 |
| Draw ms | 1.18, 1.13 | 0.53, 0.58 | 1.32, 1.28 |
| Machine CPU | 14.8%, 13.9% | 16.0%, 15.5% | 15.0%, 13.9% |

The decisions cost 0.15 ms of draw stage and nothing else. Only when the draws are actually skipped do the untouched
stages slow down, and the machine is busier while doing the same work. That fits the laptop running its cores
slower once the GPU process has less to do. It is not work the change adds.

- **Elsewhere it does not appear.** In a real window, Exit II reads 10.0 → 9.3 and 10.5 → 10.3 ms. Spelunk III,
  the tiled case, World I and Escapade are flat or better.
- **Full Tilt** read worse in the first round (4.5 → 5.1 and 4.5 → 6.0 ms). There, each episode's time followed the
  machine's state, not the bundle: episodes at about 27% machine CPU ran at 4.4 ms on either build, and those at
  about 18% at 5.5 to 6.6 ms. The second round, of six episodes, read 6.1 → 4.4 and 6.5 → 6.7 ms.

### Pictures

`scripts/compare-jumping-frames.mjs` compared base against the cull at DPR 1 and 1.5, at 0, 0.3, 0.6, 0.9, 1.5, 2.1,
2.7 and 3.6 s into each section. It gained `--zoom`, which sets the play camera's zoom for both bundles.

- **Rooms covered:** Spelunk III (7 sections), its four-times tiling (6), Exit II (7), World I (4), Full Tilt (4)
  and Escapade (4).
- **The sections include:**
  - each room's corners and edges, where art crosses the canvas's edge (`edges.mjs` places them);
  - fast camera moments;
  - the tiling and Exit II zoomed out to 0.5 (the game's floor is 0.6).
- **The result:** all 608 frames, max 0. A control of base against itself, max 0.
- **With the textures kept:** Exit II, the tiling and Full Tilt again, max 0. One run of Full Tilt's first section
  differed at DPR 1 in every frame, with the whole view a pixel higher. Run again three times (base against the
  cull, base against base, and the cull with and without the textures kept), it was max 0 each time. Neither
  change touches the camera.

### Earlier comparisons and the sign-in code

Every report of the earlier passes was checked for which bundles it compared, and every bundle for the sign-in
code.

- **The first pass:** every bundle, on both sides, was built from the working tree and has the sign-in code.
- **The simulation pass:** every bundle, on both sides, was built from an archive.
- **The lamp pass:** two comparisons mixed the two kinds, the headless and headed tables in
  [Results](#results). In each, the base (`40e9988d`) and "all three" carried the sign-in code, while "cull" and
  "cull + scissor" were built from an archive. Its other runs (the stress case, the single room, and lamp
  shading's price) compared bundles of one kind.

**The sign-in code's effect**, with the same code built both ways (the cull, from the working tree and from an
archive), interleaved:

- **Frame time:**
  - Spelunk III, p50 12.9 against 13.0 ms and 12.4 against 12.1 ms;
  - Exit II, 10.4 against 10.9 ms and 11.0 against 10.0 ms;
  - in both rooms the sign-in side is sometimes the faster.
- **Garbage:** 3488 against 3470 KB/s and 3372 against 3389 KB/s (Spelunk III); 2316 against 2404 KB/s and 2119
  against 2274 KB/s (Exit II).
- **GPU process and draws:** the same.
- **Load time:** the same, about 1.1 s for Spelunk III and 1.3 s for Exit II on either. Each run's first episode
  loads in 3.4 to 4.1 s whichever bundle it is, because the browser's cache is cold.
- **Bundle size:** 193 bytes, all in the sign-in chunk. Every other chunk is byte-identical apart from the names
  of the chunks it imports.

That fits the code: the sign-in scripts load only when the account panel opens (`AccountControls.tsx`), never
during play, and the test browsers are signed out. So the 1 to 1.5 ms the first cull build read was the laptop's
state, not the sign-in code.

**The lamp pass's comparison was run again** with all four bundles built from an archive (Spelunk III, 1920x1080
at DPR 2, headless, `lamps-plain/`). The base and "all three" were rebuilt from `40e9988d` and from the lamp pass's
own files. The GPU process went 81% → 24.4% (cull), 23.8% (cull + scissor) and 22.1% (all three) in the first
section. In the second it went 68.2% → 19.8%, 18.9% and 20.6%. Lamps planned halved as before. So the conclusion
stands: the cull takes the room from GPU-bound to well under the bar, and the scissor and the tiles add nothing
measurable. The fps and main-thread figures from this re-run are lower on every side (44.5 to 53.3 fps, p50 14 to
15 ms). The laptop was warm by then; in the lamp pass's own runs its main thread read 9.6 ms.

### What remains rough

- **The level entry hitch**, and Spelunk III's player-size robot graph built mid-play (see the simulation pass's
  [For you to decide](#for-you-to-decide)): both outside this pass.
- **A warm laptop.** Several of these runs found Spelunk III and Exit II at 51 to 56 fps on both builds, the main
  thread at 12 to 16 ms, with the same code that ran at 60 fps when the laptop was cool.

### Checks

- `npx tsc -b`: passes.
- eslint passes on every changed file.
- `npm test`: 4067 tests, 4061 pass, 5 skipped, and the one known failure, "Which Way Is Down".
- Browser specs: the lamp pass's 29 files and the new one.
  - Development and production projects: 187 of 191 pass.
    - The stress-levels flake passed when run again.
    - Light flicker (two tests) and the performance monitor time out. They time out the same way at `3c499176`,
      before this change, so they are not this pass's.
  - With `JUMPING_WEBGL=1`, the lamp pass's 6 files and the new one: 99 pass and 13 fail, the same known 12
    `jumpingLighting` tests and the WebGL default test as before.
  - The production project serves `dist/`, which is older than this work, so its specs do not see it.
- New tests:
  - `tests/jumping-3d-cull.test.mjs`:
    - the planes, each showing what lies past the other's edge;
    - the margin's edges;
    - an off-canvas clip skipped with everything inside it and its unclip;
    - stencil balance over 300 seeded pass lists.
  - `tests/browser/jumpingWorld3dCull.dev.spec.mjs`:
    - on the real retained scenes of Exit II, World I, Spelunk III, Full Tilt and Escapade, every boxed pass's
      vertices lie inside its box (worst overshoot about 0.001 units);
    - views of Spelunk III four times wide replay no more passes than the single room (19, 21 and 35 against 19,
      21 and 31 drawn, of 565 against 131);
    - the retained scenes' textures stay uploaded through a sweep. Without the fix, Exit II's 4 of 7 fail.

The runs, bundles and scripts (`perf.sh` for the interleaved runs, `cmp-all.sh` and `edges.mjs` for the pictures,
`mixed.cjs` for the audit of earlier comparisons) are in `.local/perf/laptop/cull/`, outside Git. The lamp pass's
re-run is in `.local/perf/laptop/lamps/lamps-plain/`.

## The stabilized branch on the second laptop

Measured on 14 December 2026 after [the stabilization plan](jumping-3d-stabilization.md), on a second laptop of
the same kind: Snapdragon X Elite (12 cores), Adreno X1-85, Windows 11 on ARM, Edge 159.0.4402.55, Node 24.22,
a 60 Hz panel. Plugged in, cooled for 15 minutes first, nothing else running and nobody at the machine. The code
is `bc91653`; the run is `npm run profile:3d-rooms` as it stands (three episodes of 8 s, two sections a room,
three sizes, headless Edge), 1 hour 51 minutes.

**Every timed frame was the measured renderer's.** The profiler now counts, a frame at a time, who drew
(`scripts/profile-frame-owner.mjs`), and refuses an episode otherwise: the 3D renderer drew 101,333 of the
101,333 frames measured as 3D, and today's WebGL renderer 102,197 of the 102,197 measured as today's, Canvas none.

At 1280x800 DPR 1.5, today's WebGL against 3D (main thread ms, median of episodes; the GPU process is traced at
1920x1080 DPR 2):

| Room | fps (today / 3D) | p50 | p95 | p99 | missed | entry hitch | GPU process |
|---|---|---|---|---|---|---|---|
| Escapade | 56.9 / 56.8 | 11.2 / 9.8 | 17.8 / 15.2 | 21.2 / 19.9 | 1 / 1 | 65 / 61 | 31.6% / 27% |
| Spelunk (Exit I) | 56.7 / 56.7 | 10.4 / 9.5 | 16.1 / 15.5 | 21.1 / 20.3 | 1 / 0 | 195 / 192 | 43.8% / 25.5% |
| Full Tilt | 56.9 / 56.6 | 8.1 / 7.1 | 13 / 11.6 | 17.1 / 15.1 | 0 / 1 | 88 / 73 | 23.8% / 26.4% |
| World I | 56.9 / 56.6 | 10.5 / 10.2 | 17.6 / 16.2 | 23.1 / 21.2 | 1 / 0 | 82 / 93 | 17.2% / 16.8% |
| Spelunk III | 56.6 / 56 | 12.1 / 12.2 | 19.4 / 20.8 | 26 / 28.8 | 3 / 7 | 758 / 763 | 29.3% / 26.3% |
| Balls | 56.8 / 56.8 | 5.4 / 5.7 | 8.4 / 8.4 | 11.1 / 12 | 0 / 0 | 40 / 40 | 26.9% / 27.8% |
| Quarantine | 56.8 / 56.6 | 9.1 / 8.5 | 14.3 / 13.5 | 19.4 / 19.2 | 0 / 1 | 80 / 87 | 27.9% / 23.8% |
| EVA | 57 / 56.7 | 6 / 7.1 | 9.8 / 10.3 | 14.5 / 14.1 | 0 / 0 | 37 / 35 | 39.1% / 34.4% |
| Locks | 56.9 / 56.7 | 8.2 / 8.3 | 11.3 / 12.1 | 15.1 / 15.9 | 0 / 0 | 33 / 32 | 27% / 32.1% |
| Waterline II | 56.1 / 53 | 10.8 / 9.8 | 18.3 / 15.7 | 24.3 / 22.9 | 3 / 3 | 223 / 209 | 30.4% / 31.6% |
| Concourse | 56.8 / 56.3 | 10.3 / 10 | 17.1 / 17.3 | 24.2 / 24.2 | 2 / 3 | 84 / 81 | 32.1% / 18% |
| Assessment wing | 56.7 / 56.3 | 10.6 / 9.8 | 17.2 / 16.9 | 22.4 / 29.2 | 1 / 4 | 72 / 80 | 33.2% / 19.9% |
| Tower | 57 / 56.7 | 9.6 / 8.7 | 14.3 / 14.2 | 18 / 17.8 | 0 / 0 | 49 / 55 | 31.5% / 28.8% |

Against the bar:

- **The GPU process is under 60% in every room**: 17% to 34% on 3D, at the largest size.
- **58 fps is not shown, for either renderer.** Headless Edge paced both at about 56.8 fps through the whole run:
  frames about 17.6 ms apart with none missed, the pacing noted under [How it was measured](#how-it-was-measured). A four-second check
  earlier the same day read 59.7 to 60.3 fps on both. 3D is within 0.6 fps of today's in 12 rooms. A visible
  window was not measured: this laptop turns its display off after five idle minutes.
- **Main thread.** 3D's median is below today's in 9 rooms. It is above by more than the noise in:
  - EVA: median 7.1 against 6.0 ms at this size, 7.1 against 5.8 and 7.1 against 6.4 at the larger ones. No
    frame is missed.
  - Spelunk III: p95 20.8 against 19.4, p99 28.8 against 26.0, and 7 missed frames against 3 (8 against 3, and
    5 against 3, at the larger sizes).
  - Assessment wing: p99 29.2 against 22.4, 4 missed against 1. Concourse has the same tail
    at 1600x900 (29.7 against 23.7).
  - Locks (p95 and p99 0.8 higher) and Balls (p99 0.9 higher), at the edge of the noise.
- **Entry hitches** are the same on both renderers: Spelunk III about 760 ms, Waterline II about 210 ms, Spelunk
  (Exit I) about 195 ms, every other room under 100 ms.

The larger sizes cost 3D nothing more on the main thread (the full table is in the run's `summary.md`). 3D holds
more GPU memory, 170 to 204 MB against 110 to 167 MB at 1920x1080 DPR 2, and uploads more a frame in most rooms
(Waterline II 472 KB against 75 KB), though far less in the three rooms where today's renderer uploads 3 to 4 MB
a frame (Spelunk (Exit I), Concourse, Assessment wing).

### The first swim stalls the GPU process for half a second

Waterline II reads 53.0 fps on 3D against 56.1 because of one gap of 450 to 520 ms with no frame, once in an
episode. It is on both renderers: in 12 of 18 episodes on 3D and 6 of 18 on today's in the full run, and 3 of 6
against 1 of 6 in the short run before it. A few other rooms show the same gap once or twice in 18 episodes
(3D: Escapade, Concourse, Spelunk III, Locks; today's: Quarantine).

A probe of Waterline II from its entrance on 3D (the profiler's script, with a trace) found the gap about 3.2 s
into play, as the robot starts to swim, in 2 of 4 visits. The main thread is idle through it: no task over 50 ms,
and the game asked for its next frame at once. The time is one task on the GPU process's main thread, 474 and
507 ms, inside a single flush of the page's WebGL commands (`CommandBuffer::Flush`). Which command is not known;
a program compiled or a pipeline made on first use would fit, and a headless page has no shader cache on disk
from earlier visits, so a player's own browser may see it once and not again. Nothing was changed. It is the
next thing to look at: it is a visible freeze where it happens, and it is not the 3D renderer's alone.

### What item 5 of the stabilization plan cost

The lamp fix (`845d6d98`, every valid lamp lights the view) was first timed while four sessions shared a
laptop. Measured again cleanly here: its parent `17fa2104` against the final code, episodes interleaved, three of
8 s, 3D at 1280x800 DPR 1.5, traced.

| Scene | Lamps a frame | Draws | GPU memory | GPU process | Main thread p50 / p95 |
|---|---|---|---|---|---|
| 20-lamp fixture, night | 16 → 22.05 | 81.1 → 95.6 | 77.1 → 96 MB | 44.1% → 48.8% | 6.4 / 9.4 → 6.3 / 9.5 ms |
| 20-lamp fixture, day | 15 → 22.05 | 82 → 100 | 77.2 → 96 MB | 43.1% → 47.4% | 6.6 / 10.3 → 6.4 / 9.6 ms |
| Escapade, 4 sections | unchanged | unchanged | 50.5 to 50.9 MB, unchanged | 23.5 to 27.5% → 23.4 to 26.5% | p50 9.6 to 10.0 → 9.4 to 10.3 ms |
| Tower, 3 sections | unchanged | unchanged | 50.2 to 50.3 MB, unchanged | 24.1 to 29.4% → 22.5 to 29.1% | p50 8.5 to 9.1 → 8.6 to 9.4 ms |

No frame was missed in either fixture. Ordinary rooms pay nothing; a room with every allowed lamp in view pays
about 19 MB of GPU memory and 5 points of the GPU process, and stays under the bar.

### What remains rough

- **The 58 fps figure** wants a run in a visible window with the display kept on, or a headless run that happens
  to pace at 60.
- **The first-swim stall**, above.
- **EVA's main thread on 3D**, a millisecond over today's at every size.
- **The tails in Spelunk III and the Assessment wing building** on 3D: more missed frames than today's.
- The decisions under [What is next](#what-is-next) are unchanged.

The run's results are in `.local/perf/rooms-full/` on the second laptop, outside Git; the short run before it
(`--sizes 1280x800@1.5`, the same commit) is in `.local/perf/rooms-short/` and agrees with it.
