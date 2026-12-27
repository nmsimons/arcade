# Chopper Valley rendering performance

The [full-turn follow-up](#full-camera-turns) covers the current benchmark, [terrain and reflections](#terrain-and-reflection-investigation) and the remaining gaps. The original 24 December 2026 measurements below used `71fcf254` as the baseline.

## Original optimisation

**The original sample showed large geometry savings.** Across all 49 fixed scenes the renderer now submits 61% fewer triangles and makes 63% fewer draw calls. The scenes that had grown past a million triangles fell by 59 to 75%. Median GPU time per frame fell from 6.9 to 4.9 ms over the 37 standard scenes, and by 41 to 75% in the walking and driving views that had been over a million triangles.

- **Walking views:** all but two are under the 500,000 target. Load on foot is 515,738 and Cabin orbit is 524,435 typically with a 574,967 peak. Driving onto the bridge peaks at 508,576.
- **Look:** pixel size, camera, view distance, fog, scenery and contacts are unchanged. Nearby trees are the same triangles as before. Distant trees are redrawn shapes, and side by side at four times size their crowns look slightly simpler.
- **Cost:** the main thread does up to 0.6 ms more work per frame, buffers use about 13 MB more memory, and the valley takes about 80 ms longer to prepare.
- **Not verified:** 60 fps on integrated graphics. No such machine was available. This Mac already held 60 fps before the change.

A test now fails when any scene grows more than 25% past its recorded geometry.

## Baseline

Apple M5 Pro (20-core GPU, 24 GB), macOS, headless Chromium 153 through ANGLE Metal. Window 1920 × 1080 at device pixel ratio 1, so the default world buffer is 960 × 540 with multisampling.

All existing benchmarks ran and reproduced the reported figures: 281,289 triangles at Riverside, 1.9 million orbiting the cabin and 1.66 million on the loaded crossing. The [real-time review](../scripts/review-chopper-valley.mjs) held about 60 world draws per second in every scene, with 99th percentile gaps of 17.1 to 22.8 ms and no missed intervals. Nothing leaked.

The old benchmark only reported the last of its 72 frames. A turning camera hid the worst: the canyon turn peaks at 2.53 million triangles, the heaviest view found.

### Causes

Commit 40310524 fixed real faults: trees changing shape as the camera turned, holes in crowns and missing reflections. It did that by drawing every tree in full, everywhere.

1. **Every tree was full detail.** 63 triangles for a pine and 188 for a broadleaf, even at five pixels tall. Trees were 56% of all triangles.
2. **Each tree was drawn up to six times.** The four shadow maps nest, so a tree beside the pilot was also drawn into all three wider maps that never show it. The 432 m map alone was 23% of all triangles.
3. **Meshes were all or nothing.** A building with one corner in view was submitted whole, and so were every vehicle and person, in every pass.
4. **The river reflected things it could not show.** The mirrored pass drew the whole reflected view, even with a strip of water in frame.
5. **Banks were sent twice.** The pass that shows the pilot in front of a hillside resent all the ground, then discarded nearly all of it in the shader.

## What changed

| Change | Why it works |
| --- | --- |
| [Four tree shapes](../src/games/chopperValley/treeModels.ts) | Pines use 63, 26, 12 and 4 triangles, broadleaves 188, 75, 35 and 8. The shape depends on height in art pixels, so zoom, binoculars and display size are all accounted for. |
| Sliding between shapes | Each corner knows its place in the next shape and moves there before the swap, so both shapes are identical when they change over. Size uses the true distance to the eye, so turning on the spot changes nothing. |
| [Fixed shapes for shadows](../src/games/chopperValley/forest.ts) | Contact shadows and the first two maps keep full trees. The two wide maps use shapes matched to their 14 and 42 cm texels. They never follow the camera, so a shadow cannot change as the view does. |
| No repeated shadow casters | Anything wholly covered by a finer map is left out of the wider ones. |
| [Short runs of triangles](../src/games/chopperValley/runs.ts) | Every mesh is split into runs of 96 triangles with their own bounds. Each pass draws only the runs it can see, in the original order. |
| [A window for the reflection](../src/games/chopperValley/waterMirror.ts) | Only what visible water can show is drawn, including the furthest a ripple can bend it. |
| [Joined corners far away](../src/games/chopperValley/simplify.ts) | Beyond the point where they differ by about half a pixel, bricks, bales and trim share corners. Rails and wires stay whole. |
| Grouped draws | Ranges from one buffer go in a single call where the browser supports it, with a fallback. |

Culling and reflections were compared with a build that draws everything. 47 of 49 scenes match exactly, and one pixel differs in each of the other two. That check caught a mistake in the reflection window, which now has its own test.

**Tried and dropped.** Index buffers for the simpler copies were smaller, but took a frame from 3.8 to 75 ms on this driver. Dropping small parts saved under 3%. Leaving grass out of the widest shadow map saved nothing. Four-triangle pines in reflections saved nothing and lost the trunks beside the bridge.

## Results

GPU and CPU columns are medians for the draw alone. GPU time comes from the browser's timer, and this GPU lowers its clock under light load, so compare columns and not absolute values. Batch time includes a GPU readback and is not a frame rate.

### Standard scenes

| Scene | Peak triangles before | after | Change | Median after | Draw calls | GPU ms | CPU ms | Batch ms |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Riverside | 281,289 | 144,396 | −49% | 139,698 | 91 → 54 | 4.6 → 3.8 | 0.6 → 0.7 | 1.19 → 1.17 |
| Mill approach | 274,360 | 146,758 | −47% | 142,252 | 95 → 52 | 7.2 → 6.4 | 0.4 → 0.5 | 1.18 → 1.20 |
| Main Street | 333,134 | 204,499 | −39% | 199,993 | 83 → 56 | 6.6 → 5.4 | 0.5 → 0.6 | 1.23 → 1.22 |
| Hospital | 367,563 | 201,788 | −45% | 197,282 | 118 → 57 | 7.3 → 6.2 | 0.4 → 0.4 | 1.16 → 1.11 |
| Dam | 93,153 | 61,489 | −34% | 56,981 | 73 → 39 | 4.6 → 4.6 | 0.3 → 0.3 | 0.85 → 0.83 |
| Valley | 562,456 | 234,537 | −58% | 230,031 | 133 → 55 | 6.3 → 4.2 | 0.4 → 0.5 | 1.10 → 0.93 |
| Ridge | 92,001 | 40,050 | −56% | 35,544 | 77 → 29 | 3.4 → 3.6 | 0.3 → 0.4 | 0.69 → 0.71 |
| River spray | 230,998 | 118,040 | −49% | 113,534 | 96 → 53 | 5.3 → 4.3 | 0.3 → 0.4 | 0.92 → 0.95 |
| Haul road | 254,912 | 132,610 | −48% | 128,104 | 100 → 53 | 5.5 → 5.0 | 0.3 → 0.4 | 0.94 → 0.94 |
| Stockyard | 272,727 | 138,875 | −49% | 134,849 | 87 → 46 | 4.2 → 3.1 | 0.5 → 0.6 | 0.98 → 0.97 |
| Town cruise | 734,023 | 341,307 | −54% | 336,797 | 133 → 65 | 7.1 → 5.1 | 0.7 → 0.8 | 1.44 → 1.37 |
| Mill cruise | 492,145 | 242,340 | −51% | 237,834 | 122 → 62 | 8.9 → 6.6 | 0.5 → 0.6 | 1.34 → 1.33 |
| Cabin orbit | 1,911,858 | 574,279 | −70% | 523,747 | 381 → 92 | 8.6 → 3.2 | 1.4 → 2.0 | 2.53 → 2.50 |
| Load on foot | 1,497,048 | 515,738 | −66% | 515,046 | 331 → 76 | 9.9 → 3.9 | 1.0 → 1.4 | 1.96 → 1.89 |
| Fire engine | 1,321,026 | 345,350 | −74% | 344,658 | 230 → 63 | 11.1 → 6.6 | 0.7 → 0.8 | 1.87 → 1.56 |
| Loaded crossing | 1,661,421 | 508,576 | −69% | 493,469 | 373 → 82 | 10.2 → 2.6 | 1.0 → 1.5 | 2.08 → 2.02 |
| Hotel wall | 1,355,688 | 401,723 | −70% | 401,031 | 245 → 67 | 7.1 → 3.1 | 0.9 → 1.1 | 2.40 → 2.11 |
| Reservoir | 193,019 | 72,571 | −62% | 68,063 | 81 → 37 | 3.3 → 3.5 | 0.5 → 0.4 | 0.88 → 0.77 |
| Lake approach | 167,892 | 94,100 | −44% | 89,594 | 77 → 36 | 6.2 → 4.4 | 0.3 → 0.4 | 0.94 → 0.90 |
| Lake dock | 203,178 | 104,668 | −48% | 103,976 | 191 → 48 | 6.7 → 6.0 | 0.3 → 0.4 | 1.07 → 1.02 |
| Swimming | 278,096 | 134,350 | −52% | 133,938 | 258 → 45 | 7.4 → 5.2 | 0.4 → 0.5 | 1.20 → 1.09 |
| Canyon narrows | 144,587 | 96,707 | −33% | 92,201 | 68 → 32 | 6.3 → 5.3 | 0.3 → 0.4 | 0.98 → 0.97 |
| Canyon landing | 182,316 | 116,662 | −36% | 112,156 | 50 → 30 | 5.6 → 5.3 | 0.4 → 0.4 | 1.04 → 0.95 |
| Granite face | 113,119 | 70,421 | −38% | 65,915 | 64 → 29 | 5.4 → 4.1 | 0.3 → 0.4 | 0.88 → 0.84 |
| River sink | 98,514 | 57,016 | −42% | 52,510 | 45 → 17 | 6.2 → 5.7 | 0.3 → 0.3 | 0.94 → 0.89 |
| Footbridge | 230,877 | 106,445 | −54% | 105,753 | 171 → 39 | 6.2 → 5.8 | 0.4 → 0.4 | 1.08 → 1.02 |
| River at 5° | 621,192 | 325,168 | −48% | 320,658 | 158 → 48 | 10.8 → 10.2 | 0.4 → 0.6 | 1.76 → 1.66 |
| Summit at 5° | 217,029 | 122,936 | −43% | 118,426 | 109 → 34 | 5.0 → 4.0 | 0.4 → 0.4 | 0.90 → 0.88 |
| Canyon turn at 5° | 2,527,383 | 719,771 | −72% | 320,479 | 192 → 77 | 9.6 → 5.8 | 0.9 → 1.1 | 2.14 → 2.21 |
| Woodland walk | 1,526,612 | 376,136 | −75% | 279,273 | 197 → 53 | 10.3 → 5.6 | 0.8 → 0.9 | 1.84 → 1.59 |
| Climb from the woods | 317,113 | 168,580 | −47% | 127,112 | 71 → 38 | 5.4 → 3.5 | 0.4 → 0.5 | 0.92 → 0.84 |
| Forest approach | 641,802 | 147,406 | −77% | 136,789 | 101 → 43 | 6.6 → 3.7 | 0.4 → 0.5 | 1.19 → 0.95 |
| Survey pan | 1,275,172 | 352,543 | −72% | 211,654 | 183 → 49 | 7.1 → 3.1 | 0.6 → 0.7 | 1.55 → 1.25 |
| Binoculars ×4 | 1,053,063 | 391,434 | −63% | 380,159 | 294 → 68 | 5.9 → 4.0 | 0.8 → 0.9 | 1.66 → 1.38 |
| Dusk cruise | 591,461 | 264,116 | −55% | 259,610 | 145 → 68 | 9.2 → 7.0 | 0.5 → 0.6 | 1.54 → 1.41 |
| Moonlit town | 333,448 | 207,400 | −38% | 202,894 | 83 → 56 | 6.4 → 5.1 | 0.5 → 0.6 | 1.27 → 1.23 |
| Kestrel woods | 232,137 | 111,777 | −52% | 108,413 | 186 → 135 | 6.4 → 5.6 | 0.3 → 0.4 | 0.94 → 0.90 |

### Summer scenes

| Scene | Peak triangles before | after | Change | Median after | Draw calls | GPU ms | CPU ms | Batch ms |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Turbines | 124,382 | 81,521 | −34% | 77,015 | 86 → 44 | 4.0 → 3.8 | 0.4 → 0.4 | 0.87 → 0.86 |
| June on the bridge | 333,886 | 186,487 | −44% | 185,803 | 165 → 42 | 6.3 → 5.3 | 0.5 → 0.7 | 1.18 → 1.21 |
| Timber camp | 264,867 | 139,332 | −47% | 134,826 | 73 → 39 | 6.1 → 5.2 | 0.4 → 0.5 | 1.05 → 1.02 |
| Fox ridge | 212,847 | 85,884 | −60% | 85,196 | 54 → 33 | 4.0 → 3.3 | 0.5 → 0.5 | 0.88 → 0.88 |
| South approach | 266,187 | 168,807 | −37% | 164,301 | 61 → 36 | 7.2 → 6.1 | 0.4 → 0.4 | 1.08 → 1.05 |
| Missing boards | 213,888 | 116,681 | −45% | 115,989 | 152 → 38 | 5.1 → 4.1 | 0.5 → 0.5 | 1.07 → 1.05 |
| North piers | 237,711 | 156,856 | −34% | 152,350 | 69 → 31 | 6.9 → 5.5 | 0.3 → 0.4 | 1.00 → 1.02 |
| South piers | 116,668 | 59,292 | −49% | 54,786 | 94 → 33 | 4.0 → 3.9 | 0.3 → 0.3 | 0.88 → 0.79 |
| Mill yard | 414,379 | 222,732 | −46% | 218,226 | 108 → 55 | 8.4 → 6.8 | 0.5 → 0.6 | 1.38 → 1.34 |
| New decking | 218,885 | 115,094 | −47% | 115,084 | 153 → 39 | 6.0 → 5.7 | 0.4 → 0.5 | 1.05 → 1.04 |
| Smoke | 502,777 | 231,770 | −54% | 227,264 | 121 → 55 | 5.9 → 4.7 | 0.4 → 0.4 | 1.06 → 1.02 |
| Homeward flight | 1,090,179 | 443,869 | −59% | 439,225 | 137 → 71 | 7.7 → 4.3 | 0.8 → 1.0 | 1.63 → 1.57 |

### By pass

Totals over the worst frame of all 49 scenes.

| Pass | Before | After | Change |
| --- | ---: | ---: | ---: |
| colour | 14,099,912 | 5,751,824 | -59% |
| shadow 432 m | 6,213,499 | 1,118,076 | -82% |
| shadow 144 m | 2,758,276 | 1,607,339 | -42% |
| shadow 48 m | 1,272,680 | 815,953 | -36% |
| reflection | 1,057,561 | 366,514 | -65% |
| shadow 16 m | 731,047 | 455,537 | -38% |
| actor shadow | 547,349 | 285,501 | -48% |
| post | 144 | 143 | -1% |

All shadow maps together fell 63%.

### By kind

| Category | Before | After | Change |
| --- | ---: | ---: | ---: |
| trees | 14,845,179 | 3,152,052 | -79% |
| buildings | 3,239,230 | 1,543,990 | -52% |
| actors | 2,828,120 | 1,420,631 | -50% |
| structures | 2,171,905 | 1,294,147 | -40% |
| terrain | 1,654,795 | 1,368,075 | -17% |
| plants | 734,899 | 589,337 | -20% |
| meadow | 605,300 | 605,300 | 0% |
| rock | 283,672 | 182,850 | -36% |
| water | 192,652 | 147,088 | -24% |
| roads | 124,572 | 97,274 | -22% |
| screen | 144 | 143 | -1% |

### Frame pacing

The table shows browser frame intervals for 180 frames of each scene. Before and after are the same because this Mac was never limited by the GPU.

| Scene | Median | 99th percentile | Worst |
| --- | ---: | ---: | ---: |
| Riverside, Cabin orbit, Loaded crossing, Canyon turn, Survey pan, Woodland walk, Binoculars, Dusk cruise | 16.7 ms | 16.8 ms | 16.8 ms |

The [real-time review](../scripts/review-chopper-valley.mjs) plays the actual game with a simulated pad: stepping out, walking into and out of Dispatch, boarding, starting, lifting off and flying the river. It still draws 60 worlds a second with no missed intervals. Its 99th percentile gaps are 17.5 to 23.6 ms, against 17.1 to 22.8 ms before. That is one run of each build, so it shows no improvement and no clear loss.

## Appearance

Before is on the left in each pair.

![On foot at Riverside, before and after](images/chopper-valley-performance-walk.webp)

![Driving onto the bridge, before and after](images/chopper-valley-performance-bridge.webp)

![The survey pan at 120 m, before and after](images/chopper-valley-performance-survey.webp)

![Cruising past the mill at dusk, before and after](images/chopper-valley-performance-dusk.webp)

This is the clearest difference, at four times size on the flight home. Broadleaf crowns have fewer lumps.

![Distant trees at four times size, before and after](images/chopper-valley-performance-trees.webp)

Views with the most distant forest differ most: 4.5 levels out of 255 on average in the survey pan, 3.7 approaching the forest, and under 1 in most walking views. No scene changed in overall brightness by more than 0.4 of a level.

Six moving shots were captured frame by frame for 36 frames each: a survey pan, a forest approach, a climb, the canyon turn, a woodland walk and the flight home. The change from frame to frame matched the original within 2%, with no added flicker. This is a measurement, not a substitute for watching it in play.

Takeoff, a canyon landing, the falls ledge, the river sink from the air and a full sunset at Riverside and in town were also filmed for 36 frames each. The average difference never passed 0.33 of a level and the change between frames matched the original, so the moving sun adds no new shadow movement. The game has no separate dawn lighting to compare.

Thirteen trips with keyboard and simulated pad, including driving, loading and the Dispatch doorway, were played in both builds. The differences seen in the four least alike pairs were camera position, walking pose and a screen fade caught at different moments. WebKit draws the six scenes tried exactly as Chromium does.

Repeat any of this with `node scripts/capture-chopper-valley.mjs --out DIR`, adding `--root` for another checkout.

## Full camera turns

The December 26 follow-up used the renderer at `cab898d4`. The 49-scene results above describe the earlier benchmark. The original 72 ticks cover about 180° at the cabin and only 83° in the canyon. The revised [scene list](../scripts/chopper-valley/scenes.mjs) keeps those views as “(first 72)” and adds complete turns at both daylight and low sun. All 49 original median and peak triangle counts, peak calls and tree counts were reproduced at the previous reference commit, `17b13e58`. The expanded fixture uses that same commit.

| Scene | Frames | Peak frame | Peak triangles | Peak calls with multi-draw | Peak calls without |
|---|---:|---:|---:|---:|---:|
| Cabin orbit (first 72) | 72 | 24 | 576,617 | 93 | 453 |
| Cabin orbit | 144 | 108 | 825,776 | 102 | 523 |
| Cabin orbit at dusk | 144 | 70 | 870,079 | 107 | 556 |
| Canyon turn at 5° (first 72) | 72 | 72 | 727,013 | 78 | 249 |
| Canyon turn at 5° | 315 | 84 | 779,141 | 81 | 301 |
| Canyon turn at 5° at dusk | 315 | 218 | 874,813 | 86 | 376 |

These are deterministic Node counts. Each column has its own maximum. In Chromium the daylight cabin peak was 824,802 and the dusk peak was 869,105. Occlusion queries can change which objects are replayed. Both measurements exceed the 500,000 on-foot target. The relative regression check does not certify that absolute target.

## Geometry budgets

[The recorded budgets](../tests/fixtures/chopper-valley-geometry-budget.json) cover 41 standard and 12 summer samples. [The test](../tests/chopperValleyBudget.test.mjs) runs the actual renderer twice on a counting context, once with grouped draws and once with the extension unavailable. It compares triangle summaries and pass peaks between paths and budgets their draw calls separately. Median and peak triangles, buffer memory, calls, tree instances and each pass's peak triangles are checked for growth over 25%. For small counts the test permits at least eight additional calls, 400 additional tree instances or 5,000 additional triangles per pass. Timings remain outside CI.

### Reproduce a peak

```sh
node scripts/chopper-valley-budget.mjs --json /tmp/geometry.json
node scripts/benchmark-chopper-valley.mjs --1080p --pace --scenes 'Cabin orbit|Cabin orbit at dusk' --json /tmp/orbit.json
node scripts/benchmark-chopper-valley.mjs --1080p --no-multi-draw --scenes 'Cabin orbit' --json /tmp/fallback.json
node scripts/capture-chopper-valley.mjs --scenes 'Cabin orbit' --ticks 24,108,118 --out /tmp/cabin
```

- `frames` is the count of measured simulation ticks. `peakFrame` is the one-based tick at the scene's largest triangle total. Capture ticks use the same numbering.
- `passes` and `categories` explain the single frame at that peak. The browser table shows that simultaneous breakdown.
- `passPeaks` records each pass's own highest triangle count and tick. Do not add these together. The cabin reflection peaks at 141,411 on tick 118. In Forest approach the 48 m shadow map reaches 8,855 on tick 69, compared with 1,899 at the overall peak.
- `environment.multiDraw` reports the active browser path. The browser measures the path selected for that run. Use `--no-multi-draw` to exercise the fallback on supporting hardware. The Node JSON includes both `calls` and `fallbackCalls`.
- The meter forgets the landscape buffer when the renderer deletes it. In Chromium, Dusk cruise now records the same 12,120 terrain triangles and 59,068 building triangles when run separately and after daylight.

### Changing a budget

1. Run the geometry command above and inspect the failures.
2. Find the scene, pass and frame that grew. Compare the same shot at the same resolution and lighting.
3. Reduce the cost first. If the growth is worth it, compare the look and timing before and after.
4. Record accepted changes with `node scripts/chopper-valley-budget.mjs --write --note 'What was added and why'`. Inspect the fixture diff and commit it with the change that needs it. A full write refreshes every scene.

## Terrain and reflection investigation

The busiest daylight view at the cabin faces the river. Most of the increase over the earlier sample comes from the two fine terrain surveys. The [landscape builder](../src/games/chopperValley/geometry.ts) meshes the canyon at 2 m spacing and the springs at 1 m, compared with 8 m for the surrounding valley. These surveys are useful at ground level but still contribute at long range.

| Terrain triangles only | Tick 24 | Tick 108 | Increase |
|---|---:|---:|---:|
| Colour | 44,736 | 153,510 | 108,774 |
| Reflection | 31,750 | 88,306 | 56,556 |
| All passes including shadows | 84,578 | 249,328 | 164,750 |

That accounts for 66% of the increase in total triangles. Trees fall from 181,706 to 174,173. The reflection pass as a whole contributes 139,341 of the 825,776 triangles on tick 108. Removing every reflection would still leave over 686,000.

In a temporary instrumented build I classified submitted terrain by triangle centroid against the [survey bounds](../src/games/chopperValley/relief.ts). Tick 108 submits 82,376 canyon and 28,908 springs triangles in colour, plus 59,344 canyon triangles in reflection. All 170,628 of those submissions are over 600 m from the view centre. Of the reflected canyon triangles, 53,428 pass a conservative per-triangle window check and project to less than one pixel of area in the 360 × 203 mirror. That does not mean they are invisible. Even small triangles contribute to silhouettes and the sampled water colour.

### Isolated experiments

These experiments changed only temporary builds. The first table uses the same Node scene and frame 108. The number of ranges indicates the cost of submitting draws without the grouping extension.

| Experiment | Total triangles | Reflection triangles | Ranges |
|---|---:|---:|---:|
| Current renderer | 825,776 | 139,341 | 489 |
| Stop merging across gaps | 819,728 | 137,517 | 543 |
| Reduce runs from 96 to 24 triangles | 799,709 | 132,941 | 638 |
| Double survey spacing to 4 m and 2 m | 692,196 | 95,249 | 480 |
| Suppress the reflection pass | 686,434 | 0 | 387 |

For timing, I held the camera at the same angle for 72 ticks in Chromium on an M5 Pro, at 1920 × 1080 with a 960 × 540 world. I ran the five builds in order and again in reverse. The ranges below are the two median results in milliseconds. The fixed-angle test has different animation timing from the rotating benchmark.

| Experiment | GPU draw | CPU draw | Batch per frame including readback |
|---|---:|---:|---:|
| Current renderer | 3.54–4.16 | 1.9 | 2.58–2.68 |
| Stop merging across gaps | 3.76–4.23 | 1.9 | 2.57–2.65 |
| Smaller runs | 2.86–3.57 | 2.3–2.4 | 2.95–2.97 |
| Coarser surveys | 3.34–3.38 | 1.9–2.0 | 2.52–2.73 |
| Suppress reflections | 4.86–5.54 | 1.4–1.7 | 2.13–2.33 |

The coarser meshes saved 16.2% of geometry, with a lower GPU timer reading but overlapping batch times. Smaller runs increased CPU work. Disabling reflections saved submission time while GPU timer readings moved the other way. GPU clocks vary under light loads. These trials do not establish a reliable frame-rate improvement.

I compared 48 matched 960 × 540 world captures for each visual experiment across daylight and dusk cabin rotations, loading and driving. Coarser surveys changed eight captures, including 7,653 pixels at tick 108. A separate experiment skipped reflected scenery cells entirely beyond 600 m from the view centre. It affected 38 captures. At tick 108 it visibly darkened the water under the bridge. A 200 m cutoff also affected 38 captures. A hard distance cutoff would harm the image.

## Distant scenery and low sunlight

The [distant mesh](../src/games/chopperValley/distantTerrain.ts) reuses survey vertices on dry tiles. It keeps all boundary samples and splits edges where the midpoint differs by more than 2 m from a straight line. The mirror uses this mesh when that tolerance projects to less than one mirror pixel at the nearest corner. The main camera uses a two-art-pixel threshold. Shorelines, simulation and shadow maps retain the original survey.

Below two art pixels per metre, the main camera can draw [simpler crops](../src/games/chopperValley/crops.ts). A hay roll keeps its octagonal outline with 32 triangles instead of 160. Each vegetable keeps four triangles. Mixed cells preserve intervening scenery. The renderer keeps full foreground detail and skips alternate buffers that would save less than a quarter of the cell.

### Combined results

These are full-turn Node peaks at 1920 × 1080 against `c2a6b69f`, with all three changes enabled. Each column measures its own peak. The original regression budgets remain in place.

| Turn | Triangles before | Triangles after | Fallback calls before | Fallback calls after |
|---|---:|---:|---:|---:|
| Cabin, daylight | 825,776 | 788,112 | 523 | 617 |
| Cabin, dusk | 870,079 | 832,407 | 556 | 653 |
| Canyon, daylight | 779,141 | 726,029 | 301 | 322 |
| Canyon, dusk | 874,813 | 743,362 | 376 | 351 |

Peak grouped calls stayed level in all four turns. The extra buffers cost 3.47 MiB per valley renderer. Switching between full and distant terrain breaks up contiguous draws on the fallback path. The cabin remains above the 500,000-triangle walking target, as does loading on foot at 516,912. At the dusk cabin peak, terrain accounts for 210,280 triangles, trees for 192,092 and structures for 140,059. Check frame pacing on modest integrated graphics before drawing conclusions about frame rate.

### Directional shadow culling

In low sunlight, a ridge behind the camera can fill most of the outer shadow map even when its shadow falls away from the view. For static scenery the [renderer](../src/games/chopperValley/renderer.ts) first checks the light footprint and cascade overlap as usual. The [directional test](../src/games/chopperValley/runs.ts) then sweeps each box along the shadow direction. Each camera plane limits how far the box can travel. The renderer skips the box only if no distance satisfies all five planes at once. An offscreen tower that casts onto a visible road still passes.

The test uses the allocated map size. A landscape quadrant has half the atlas width, and the close map uses its full width. The guard includes receiver motion, three texels for the widest bilinear filter and the maximum depth shift from the cliff shader. Keep these bounds in sync with [the shadow filters](../src/games/chopperValley/shadowAtlas.ts). Short daylight and moon shadows keep the cheaper light-space test.

In a separate development build with terrain and crop detail held constant, directional culling reduced mean shadow geometry from 166,804 to 113,834 triangles over the 315-frame dusk canyon turn. At tick 218 the 432 m map drew 9,126 terrain triangles, down from 53,904. The daylight turn was unchanged. The [regression tests](../tests/chopperValleyDirectionalShadows.test.mjs) check offscreen casters, filter margins, both atlas sizes and the canyon opening. When changing the test, compare both directions along the valley and check the transition to moonlight.

### Cabin draw calls

At the cabin, a view along the river alternates between ordinary scenery and dry tiles in a separate part of the vertex buffer. Previously each switch ended the current draw. The [scenery builder](../src/games/chopperValley/sceneryBlocks.ts) now packs opaque cells in three-cell rows, reversing direction on alternate rows. Five rows form a block for visibility checks. Blended ground marks keep their original order. The [range collector](../src/games/chopperValley/runs.ts) can extend the last dry terrain draw across intervening objects when the survey vertices are consecutive. Both the mirror and the camera use it. A skipped span or a flush ends the run.

These 1920 × 1080 Node counts compare the same local build at `d463086c` before and after repacking. Each turn covers 144 frames. The most expensive angle for calls differs from the one for triangles.

| Cabin turn | Median fallback calls | Peak fallback calls | Peak grouped calls | Peak triangles |
|---|---:|---:|---:|---:|
| Daylight | 407 → 363 | 617 → 530 | 102 | 788,112 |
| Dusk | 442 → 389 | 653 → 567 | 107 | 832,407 |

Every cabin frame needed fewer fallback calls and kept the same triangle count per pass. Across 53 scenes, peak fallback calls fell in 29, rose in 18 and stayed level in six. Homeward flight had the largest increase, from 172 to 189. All budgets passed unchanged. Grouped call peaks and buffer memory stayed level. In Chromium on the M5 Pro both paths held 16.7 ms median frame intervals and 16.8 ms at the 99th percentile. Repeated GPU timings varied too much to establish a speedup.
