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
