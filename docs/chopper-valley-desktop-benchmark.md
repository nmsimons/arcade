# Chopper Valley desktop benchmark

## Decision

Keep the standalone Electron build. On this Mac all three packages ran close
to the 60 fps display limit. The stable game entered Blackwood sooner, used
about 15% less memory than the arcade and stopped drawing when minimized.
The 1 GB gameplay goal remains open. Quality is the default until tests on
a gaming PC and a Steam Deck can tell us where the lighter profiles help.

The largest CPU saving came from changing Chromium versions with a wired
Xbox controller attached. The preview cut average total CPU by 77% versus
stable on this machine. It also had five late intervals in the short run.
After the playtest, the preview became the default for Chopper Valley.
The tables retain the original labels. **Preview** means the current
Electron 46 beta build and **Stable** means the Electron 42 fallback.

## Eight-route comparison

Measured on 28 December 2026. The [test conditions](#test-conditions) describe
the applications, display, routes and commands.

| Metric | Arcade | Standalone stable | Standalone preview |
| --- | ---: | ---: | ---: |
| World draws | 5,660 | 5,660 | 5,655 |
| Measured fps range | 59.9–60.2 | 59.9–60.3 | 59.7–60.2 |
| Median of 19 segment p99 draw intervals, ms | 18.7 | 18.7 | 18.7 |
| Slowest individual draw interval, ms | 48.0 | 24.8 | 33.5 |
| Estimated missed intervals | 3 | 0 | 5 |
| GPU time, median of segment medians, ms | 4.20 | 4.15 | 4.11 |
| Mean total CPU | 6.81% | 6.90% | 1.59% |
| Browser process CPU | 5.54% | 5.55% | 0.02% |
| Renderer CPU | 0.81% | 0.86% | 0.95% |
| GPU process CPU | 0.45% | 0.47% | 0.60% |
| Mean physical footprint, MiB | 1,420 | 1,212 | 1,230 |
| Physical footprint range, MiB | 1,329–1,592 | 1,100–1,404 | 1,050–1,433 |
| HUD attribute changes per draw | 27.80 | 1.52 | 1.52 |
| Menu CPU | 5.60% | 5.60% | 0.11% |
| Minimized total CPU | 7.20% | 5.64% | 0.11% |
| Minimized GPU process CPU | 0.54% | <0.01% | <0.01% |
| Minimized wakeups per second | 410 | 21 | 25 |
| Minimized draws in 3.5 seconds | 210 | 0 | 0 |

The original minimized window reported focus and page visibility and kept
playing. Both standalone builds paused and stopped game callbacks and polls.
The stable CPU cost in the browser process persisted. The gamepad route used
a virtual standard controller to drive the game. Chromium could still poll
the physical USB device.

Writing only changed values cut the summer scene's HUD mutations from 35 to
one per draw. The instrument canvas was inexpensive already. Its measured
p99 was at most 0.4 ms per segment, close to the precision of the timer.
Instruments and text retained their original resolution. Average total CPU
on stable was similar to the arcade.

The largest GPU times on stable were at the Dispatch doorway. The median
was 6.72 ms and the p99 was 17.01 ms over 46 samples at the threshold.
The summer camera used 1.51 ms at the median. Profile that doorway again
on handheld hardware before reducing detail globally.

## Startup

| Milliseconds from process launch | Arcade | Stable | Preview |
| --- | ---: | ---: | ---: |
| Fresh profile to first menu, median | 287 | 277 | 265 |
| Fresh profile to Blackwood, median | 2,046 | 1,041 | 963 |
| Fresh profile to Blackwood, range | 2,023–3,739 | 1,009–1,296 | 944–1,074 |
| Warm launch to first menu, median | 261 | 256 | 246 |
| Warm launch to Blackwood, median | 2,011 | 994 | 920 |

Five launches per package used fresh profiles. Three repeat launches per
package followed a prior launch and day start with that profile. The order
varied between trials. The OS and driver caches were left alone, so these
measure app starts on a running machine. The title target of three seconds
and the gameplay target of five seconds held in all runs.

The first arcade menu is a game selector. Its gameplay time includes the
automatic selection of Chopper Valley. All three chose Start or Continue
immediately and waited for the first playable Blackwood scene. The opening
story starts in a truck. The separate flight route tested turbine start,
lift-off and steering.

## Controller timing and presentation

Three warm launches per package used a simulated standard gamepad to toggle
the searchlight 28 times each, at different phases of the display refresh.
All 252 changes reached a drawn frame and a matching Chromium presentation
timestamp. Each entry below is the median of three run medians unless the
row specifies a range or maximum.

| Milliseconds unless specified | Arcade | Stable | Preview |
| --- | ---: | ---: | ---: |
| Press to poll | 9.5 | 8.3 | 7.0 |
| Poll to first clear of the changed frame | 0.6 | 0.5 | 0.9 |
| Press to end of draw callback | 10.1 | 9.0 | 8.3 |
| Press to presentation | 49.05 | 47.94 | 48.24 |
| Range of press-to-presentation medians | 48.02–49.18 | 37.03–65.72 | 46.77–49.09 |
| Earlier draws in flight, range of medians | 3 | 2–4 | 3 |
| Highest p99 presentation interval | 16.67 | 16.67 | 16.67 |
| Longest traced renderer GC event | 0.49 | 0.53 | 0.69 |

The clear follows input handling and the simulation update. It gives an
upper bound on time to simulation for this action. The presentation estimate
excludes controller transport and physical display response. Queue depth
varied enough between launches to obscure any small latency difference.
Short traces used `--warm --scenes input --seconds 10 --gpu --saves --rumble --trace .local/input`. One run per package also traced a summer scene first.

The flight clock keeps 60 simulation steps per second. Separate tests drove
synthetic display callbacks from 40 to 240 Hz, switched rates during play
and verified a short press between two 40 fps draws. The packaged controller
test also navigated the title, practice, free flight, fullscreen and quit.
The benchmark's simulated actuator recorded one rumble request per route
suite. Physical rumble, stick feel and button-to-photon latency need a human
test with the actual device.

## Saving during play

In the matched refuelling run each build completed all 12 checkpoints.
The main snapshot took 0.2 ms at the median in all three packages. The
arcade wrote to browser storage. Stable and preview wrote player files and
waited for disk synchronization. Their median file write times were 4.35 and
4.02 ms, with worst writes of 5.45 and 4.51 ms. The median world draw interval
around a save was 17.0 ms in the arcade, 16.6 ms on stable and 16.7 ms on
preview. These timings exclude the initial save on entering the map.

## Graphics profiles

The stable package ran each camera pan for nine seconds. Each row shows
the median GPU time per route and mean physical footprint of the two routes.
Every segment ran at 60 fps with no estimated missed intervals.

| Mode | World buffer | Box Canyon, ms | Moonlit dam, ms | MiB |
| --- | ---: | ---: | ---: | ---: |
| Quality | 853 × 533 | 3.77 | 3.74 | 1,173 |
| Balanced | 853 × 533 | 3.00 | 3.02 | 1,085 |
| Handheld | 853 × 533 | 2.21 | 2.18 | 1,079 |
| Quality fullscreen | 1600 × 900 | 3.98 | 4.06 | 1,412 |

Balanced kept water reflections and reduced median GPU time by about 20%.
Handheld removed the reflection pass and used one shadow map, saving about
42% of GPU time. All three kept the art grid and the same HUD sizing rules.
The 60 Hz panel kept Handheld at 60 fps. Test the 40 fps cap on a 40, 80
or 120 Hz display. Mac fullscreen used a 3200 × 1800 CSS viewport at 2×
scale and consumed about 239 MiB more than windowed Quality.

The profiles were checked visually in the packaged app, along with the title,
compact menus and the simulated Steam panel. These short runs do not establish
sustained performance, thermals or battery life on a handheld.

## Fifteen minutes in Blackwood

Each package ran the same summer camera continuously with no reloads and
no forced garbage collection. All 30 half-minute windows showed movement.
There were 897 process and heap samples per package.

| Metric | Arcade | Stable | Preview |
| --- | ---: | ---: | ---: |
| World draws | 53,988 | 53,989 | 54,008 |
| Range of half-minute frame rates | 59.8–60 | 59.9–60 | 60 |
| Estimated missed intervals | 18 | 17 | 1 |
| Highest half-minute p99 draw interval, ms | 18.7 | 18.7 | 18.7 |
| Longest draw interval, ms | 34.5 | 35.0 | 27.9 |
| Average total CPU | 6.06% | 6.06% | 0.88% |
| Checkpoints written | 149 | 149 | 149 |
| Longest interval around a checkpoint, ms | 19.0 | 18.7 | 18.8 |
| First 30 samples, median JS heap, MiB | 235.5 | 57 | 56 |
| Last 30 samples, median JS heap, MiB | 61 | 57.5 | 55 |
| First 30 samples, median backing storage, MiB | 174 | 27 | 29 |
| Last 30 samples, median backing storage, MiB | 27 | 27 | 29 |
| Final physical footprint, MiB | 953 | 922 | 880 |

The standalone build avoids much of the temporary memory used to generate
scenery. The arcade released much of that memory during the second minute.
By the end of the run the gap between stable and the arcade was only 31 MiB.
All three were under 1 GB in this scene. The short multi-route test and the
return-to-title test still exceeded that budget.

No sustained heap or backing storage growth appeared in these runs. A single
static location with a moving camera cannot establish memory use across a
whole summer. Likewise the ranking of late draws changed between the short
and long tests. The preview's CPU advantage was the consistent result.

To repeat, run `npm run benchmark:desktop -- --scenes summer --seconds 900 --gpu --footprint --saves`
for each package. Use the same executable options as in the route comparison.

## Test conditions

The reference was an unmodified archive of `f4c798b6` packaged as Dream Large
Arcade. Stable used the same Electron 42.11.18 as that reference. Preview used
Electron 46.0.0-beta.7 with the same standalone game. All ran one at a time on
an Apple M5 Pro with 18 logical CPUs and 24 GiB of memory, macOS 26.7.3,
a wired Xbox controller and hardware WebGL through Metal. The default test
window was 1280 × 800 CSS pixels at 2× scale with 60 Hz callbacks. The game
used the automatic 853 × 533 art grid and a separate high-resolution overlay.

Each run used its own temporary profile. The timed routes were takeoff and
flight, Dispatch, a working summer morning, Box Canyon, the moonlit dam, a
hoist approach, searchlight changes and refuelling. Each route loaded a new
document. The first two routes included movement and interaction checks.
Other routes ran for ten seconds each, except the 12.5-second fuel stop.
The camera rotated in the landscape views. The tests did not play an
entire shift or simulate a Steam Deck.

See the [desktop guide](chopper-valley-desktop.md#benchmark-an-installed-package)
for setup and the individual probes. To reproduce the route comparison on
a Mac, build the reference separately and set `ARCADE_EXE` to its executable.
Build both packages in this checkout first.

```sh
npm run package:chopper
npm run package:chopper:stable
run_chopper_route_comparison() {
  npm run benchmark:desktop -- --seconds 10 --gpu --hud --saves --rumble --footprint \
    --scenes flight,dispatch,summer,canyon,night,hoist,input,refuel "$@"
}
run_chopper_route_comparison --product arcade --executable "$ARCADE_EXE" --json .local/reference.json
run_chopper_route_comparison --stable --compare .local/reference.json --json .local/standalone.json
run_chopper_route_comparison --compare .local/reference.json --json .local/preview.json
```

Throughput and interval estimates refer to WebGL world draws. A missed
interval rounds each gap to the nearest number of target refreshes and
counts the extra intervals. It does not count compositor drops. The timed
table combines all one-second CPU samples and weights HUD writes by draws.
Memory is the average of the eight route-end physical footprint readings
from macOS, summed over the application and its helpers. CPU is percentage
of the entire machine, so one fully occupied core is about 5.6%. Wakeups
and CPU use are proxies for power. Neither measures watts or battery life.

## What the experiments changed

- **Runtime.** Electron 42.11.18 and 45.8.2 both spent about 5.5% of the
  machine’s CPU in the browser process with the wired Xbox controller attached,
  even when minimized. Sampling showed the gamepad polling thread working in
  the USB open path. Enabling and disabling the alternate Mac Xbox reader in
  isolated runs made no material difference. The preview avoids this behavior.
  See the [Chromium issue](https://issues.chromium.org/issues/573664752) and
  [delayed retry in the Mac driver](https://chromium.googlesource.com/chromium/src/+/main/device/gamepad/xbox_data_fetcher_mac.cc#189).
  Repeat the comparison on a stable release containing the fix before
  choosing a shipping version.
- **Graphics switches.** In short exploratory runs, forcing OpenGL increased
  CPU in the summer scene from 6.5% to 10.2% and lost GPU timer queries.
  Disabling Graphite reduced GPU process memory in two samples without a
  consistent whole-app gain. Software canvas, forced high performance and
  disabling antialiasing did not improve frame pacing. The driver ignored the
  desynchronized context hint. The lower 1× display scale reduced work at the
  expense of Retina detail. Keep hardware acceleration, Metal on this Mac,
  native display scaling and the existing sandbox.
- **Loading.** The standalone build precomputes fixed Blackwood scenery and
  stores its vertex data and visibility information in two compressed files.
  This costs about 13 MiB on disk. The same game can regenerate the terrain
  if the files are missing. Shader compilation now overlaps setup and includes
  the first roof fade and outline.
- **Checkpoints.** In a separate 12-save fuel-pump comparison on Electron 42,
  the slowest snapshot serialization was 0.4 ms and a synchronized file write
  reached 10.4 ms. Moving ordinary checkpoints out of the drawing callback
  brought the median interval surrounding a save from 23.0 to 16.7 ms.
  The worst fell from 27.7 to 21.8 ms. Both traces had a median presentation
  interval of 16.67 ms. This change reduces frame pressure. It does not prove
  every drive or every save is free from visible stutter.
- **Returning to the title.** A 16-visit test on stable Electron used the same
  document throughout. Releasing a detached canvas’s WebGL context reduced
  median title memory from 1,500 to 1,123 MiB. The median in play was nearly
  unchanged at 1,585 and 1,575 MiB. These samples were taken one second after
  each transition. A separate forced-collection diagnostic found no retained
  world canvases after each of seven returns. The timed tests allow normal
  collection. They use locators so the driver does not keep old screens alive.

## Release checks still needed

The offline fixture earned the cold-start achievement with the training
controls, verified a relaunch and switched between two simulated players and
a local profile. It also exercised the overlay pause and binding-panel calls.
The game has no assigned Steam App ID. Only a private Steam build can confirm
the real overlay, input mappings, account identity, achievement service and
Cloud transfers.

The Windows and Linux archives were built and inspected on Mac. Their native
performance and compatibility remain unmeasured. Follow the
[hardware checklist](chopper-valley-desktop.md#hardware-acceptance-checks)
before choosing Deck defaults or distributing a build.
