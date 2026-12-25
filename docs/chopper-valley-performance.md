# Chopper Valley rendering performance

Measured on 24 December 2026 against `71fcf254`. This covers the baseline, what changed, the results, the geometry budgets and what is left.

## Summary

**The regression is fixed on geometry, with two views a little over target.** Across all 49 fixed scenes the renderer now submits 61% fewer triangles and makes 63% fewer draw calls. The scenes that had grown past a million triangles fell by 59 to 75%. Median GPU time per frame fell from 6.9 to 4.9 ms over the 37 standard scenes, and by 41 to 75% in the walking and driving views that had been over a million triangles.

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

## Geometry budgets

[The budget file](../tests/fixtures/chopper-valley-geometry-budget.json) records 37 standard and 12 summer scenes: typical and peak triangles, draw calls, tree instances, triangles in each pass and buffer memory. [The test](../tests/chopperValleyBudget.test.mjs) runs with `npm test`. It counts the real renderer's calls without a GPU, so the numbers are the same on every machine. Timing stays out of it.

More than 25% growth fails and names the scene, the metric, the budget and the count, for example:

```text
Fire engine: peak triangles is 565,974, over its budget of 431,687 (baseline 345,350)
```

### Changing a budget

1. Run `node scripts/chopper-valley-budget.mjs` to see every scene against its baseline.
2. Find which pass and kind grew with `node scripts/benchmark-chopper-valley.mjs --1080p --scenes 'Name' --json out.json`.
3. Reduce it first. If the growth is worth it, compare the look and timing before and after.
4. Record it with `node scripts/chopper-valley-budget.mjs --write --note 'What was added and why'`. The note stays in the file. Commit it with the change that needs it.

Record a new baseline after an improvement too, or the saving can quietly be spent.

## What is left

- **Two walking views over 500,000.** Most of what remains in them is genuinely in view: about 117,000 to 131,000 triangles of nearby and middle-distance trees, 90,000 to 107,000 of reflections across open water and 189,000 of shadows around the airfield. Getting under would mean simpler trees at close range or a shorter shadow distance, and both show. I recommend accepting them.
- **The canyon turn** peaks at 724,277 as it sweeps across the whole valley. Its typical frame is 324,985.
- **Main-thread time** is now the larger share on a fast GPU, mostly testing trees, foreground obstructions and posing actors.
- **Simplified meshes** account for the extra memory and most of the extra setup time.
- **Integrated graphics, Windows and real displays** were not tested.

### Next, in order

1. Run the benchmark with `--1080p --pace` on an integrated-graphics laptop. This is the one target still open.
2. Skip tree and obstruction tests for stands that are far off screen, to win back the main-thread time.
3. Reuse the two widest shadow maps while the sun and scenery hold still. They are 26% of what is left.
4. Prepare simplified meshes at build time to recover the setup cost.
5. Give vehicles and people a simpler distant model. Actors are 14% of what is left.
