# Stabilization items 3, 4, 5: hand-over notes

Plan: [docs/jumping-3d-stabilization.md](../jumping-3d-stabilization.md), items 3 to 5. Every check below finished
before the hand-over (2026-12-14); none was cut short. Timings were taken while other sessions shared the machine,
so they are indicative; the clean performance measurement is still to be done.

Branch `claude/stabilize-renderer-recovery-e00fd7` (not pushed). Commits:
- e1c72578 item 3: the recorder leaves out only the unsupported operation
- 6387a7f9 item 4: 3D recovers from context loss and from a frame target that fails
- 17fa2104 merge of `claude/distracted-murdock-1873b6` at 6add8d17 (no conflicts)
- 845d6d98 item 5: every light source a valid level can put in a view lights it

## Picture comparison (scripts/compare-jumping-frames.mjs, Edge GPU, DPR 1.5)
Bundles were built with `node scripts/profile-jumping-level.mjs --build <dir>`. Before = 6add8d17 with these files: level.ts, levelLimits.ts, lightingDefinition.ts, webgl/recorder.ts,
world3d/frame3d.ts, world3d/gl3d.ts, worldFrame.ts, worldRenderer.ts. After = HEAD. Both are profiler
bundles built with VITE_LAB_3D. Results:
max 0, mean 0 at every capture (0, 900, 1800, 2700 ms) for:
- escapade, Spelunk3, Tower, exit2, fulltilt and eva in 3D
- escapade and eva on today's WebGL renderer

## Item 5 cost (scripts/profile-jumping-level.mjs --trace, 1280x800@1.5, Edge, 2 episodes x 6 s)
Indicative only: other sessions were running at the same time.

| case | sources | draws | GPU MB held | GPU proc | CPU p50 | fps |
|---|---|---|---|---|---|---|
| fixture night, before | 16 | 81.7 | 77.1 | 35.3% | 4.9 | 60.6 |
| fixture night, after | 22 | 95.9 | 96 | 40.8% | 5.6 | 60.3 |
| fixture day, before | 15 | 82.3 | 77.2 | 32.6% | 4.2 | 60.4 |
| fixture day, after | 22 | 99.4 | 96 | 33.9% | 4.0 | 60.5 |
| Escapade (4 sections), before | 1.6–3 | 81–117 | 50.5–50.9 | 24–29% | 8.8–9.4 | 60 |
| Escapade, after | same | same | same | 23–28% | 7.8–9.1 | 60 |
| Tower (3 sections), before | 1–2 | 68–105 | 50.3 | 21–28% | 6.1–8.6 | 60.2 |
| Tower, after | same | same | 50.3 | 19–25% | 5.0–6.6 | 60.2 |

- The profiler fixture is a 1300x800 room with 20 lamps at 55 spacing and 3 headlights. It went under
  Tower's file name and id because the profiler only opens built-in links.
  - Copies: `docs/jumping-3d-stabilization/twenty-lamps-{night,day}.jump-level.json` (profiler fixture; run as `node scripts/profile-jumping-level.mjs Tower.jump-level.json --snapshot docs/jumping-3d-stabilization/twenty-lamps-night.jump-level.json --sections 700:800 --bundle base=<dir> --bundle fixed=<dir> --renderer base=3d --renderer fixed=3d --sizes 1280x800@1.5 --episodes 2 --seconds 6 --trace`).
- The entry hitch is within noise: Escapade 51–68 ms against 54–76 ms, Tower 35–78 ms against 50–53 ms.
- Bound for built-in levels: no level has more than 16 sources within 1000 units of any view. Escapade has
  at most 16 and Tower II 11. So no existing view changes its plan, which agrees with the zero diffs.

## Tests on the merged HEAD
- `npx tsc -b`: OK. eslint on the changed files: OK.
- `npm test`: 4075 passed, 0 failed, 5 skipped.
- Plain browser set (lighting*, light flicker, daylight, robot headlight, WebGL layers, world3d*,
  render control and pose, camera render): 134 passed, 2 skipped, 1 failed.
  - The failure is `jumpingLightingEditor:59` (spotlight flicker save, a timeout). It fails on 6add8d17
    too, so it is pre-existing.
- Same set on the GPU (`JUMPING_WEBGL=1`): 94 passed, 31 failed.
  - 30 of the failures are identical on 6add8d17: daylight, flicker, lighting, caches, casters, gates,
    pickups, seams and render pose. They are pre-existing.
  - The 31st, jumpingCameraRender, timed out on `/lab/library` under load. It passed 2 of 2 alone.
  - All the new specs pass on the GPU: Containment, Recovery and Lamps. Cull and WebglLayers pass there too.

## Remaining risks
- A non-GPU exception in paint still stops the game's RAF loop. It is pre-existing, and the tick loop was
  not changed.
- A level whose levelLightCount is over 16 (only Escapade today) compiles the 50-slot programs as it opens.
  No view in Escapade needs them. The cost on the reference laptop is within the entry noise.
- GPUs that cannot link 50 slots fall back to the 16 nearest the view's middle. Adreno links them; nothing
  weaker was tested.
- The bus holds no GPU objects of its own (bus3d and busRoad make no gl calls), so no bus change was needed
  for item 4.
