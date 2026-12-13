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

## Results: the December 2026 performance pass

The whole pass ran on the reference laptop, on branch `claude/distracted-murdock-1873b6` at `f4fb8182`.
Nothing is committed: the changes are in the working tree, one optimization per file group (listed under
[What changed](#what-changed)), so each can be reviewed on its own.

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
   changed, not the code. The laptop has no headroom in this room once it is warm. **Recommendation:** profile
   Spelunk III's step (`--cpu-profile`) for what dominates. This pass did not, because the step's time is not
   the renderer's.
2. **Spelunk III's GPU at the large size.** On 3D it is still GPU-bound at 1920x1080 DPR 2 (80 to 84% of the GPU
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
