# Chopper Valley on desktop

The standalone edition launches at the Chopper Valley title. It shares the flight
code, story, geometry, controls and save format with the arcade. The default
package runs offline. No Steam App ID is assigned to this project yet.

Chopper Valley defaults to **Electron 46.0.0-beta.7** for development, tests
and packaging on all three platforms. This was the preview in the
[Mac benchmark report](chopper-valley-desktop-benchmark.md). It avoids the
[macOS USB Xbox polling issue](https://issues.chromium.org/issues/573664752).
The full arcade stays on Electron 42.11.18.

## Build and play

Use Node 24 and run these commands from the repository root on the target OS.
Windows and Linux use x64 and Mac uses Apple silicon.

```sh
npm ci
npm ci --prefix desktop
npm run package:chopper
npm run test:chopper:steam
ARCADE_TEST_PACKAGED=1 npm run test:chopper
```

On Windows PowerShell, set `$env:ARCADE_TEST_PACKAGED = "1"` before the last
command. For development, `npm run dev:chopper` builds the renderer and opens it in
the installed Electron. `npm run build:chopper` builds just the renderer, and
`npm run test:chopper` without the environment variable tests that renderer.

| Platform | Launch from `desktop/out/` |
| --- | --- |
| Windows | `chopper-valley-win32-x64/chopper-valley.exe` |
| Linux | `chopper-valley-linux-x64/chopper-valley` |
| macOS | `Chopper Valley-darwin-arm64/Chopper Valley.app` |

`npm run archive:chopper` packs the current OS build as a tar.gz under
`desktop/out/`. Separate Windows ZIP, Linux tar.gz and signed Mac ZIP downloads
go in `chopper-downloads/`. Use the [Mac signing setup](platform-builds.md)
before distributing a Mac build. The manual **Chopper Valley desktop checks**
workflow builds and tests offline packages on all three runners and saves
short-lived test artifacts. It has no release or Steam upload step.

For an offline pair of Windows and Linux x64 builds from a Mac, use
`npm run package:chopper:pc`. This uses the host's `tar` and `zip` tools.
It writes both unpacked folders and their archives. Check both on the
target machines before sharing. Build packages with Steam on the target OS
so the native adapter matches.

For the Electron 42 fallback, run `npm run package:chopper:stable`. It creates
the same platform folder under `desktop/out/stable/`. Use
`npm run test:chopper:stable` and `npm run benchmark:desktop -- --stable`
to exercise that package. Archives and Steam staging use the normal output
directory. Both runtimes are pinned in `desktop/package.json`. The
`electron-chopper` alias supplies the beta and `electron` supplies stable.

**Both builds share local game saves.** Quit one before launching the other.
The default retains the preview's Chromium profile in the `Preview` subfolder,
including its graphics preferences. The fallback keeps the original stable
profile. Tests and benchmarks use disposable profiles. Recheck the controller
fix on a stable Electron release before deciding which version to ship.

The standalone Vite entry is [main.chopper.tsx](../src/main.chopper.tsx).
Only the game's imported assets, font, icon and generated scenery ship with it.
The Blackwood terrain cache adds about 13 MiB of compressed data. The build
runs the same terrain generator that the web game uses. Training, WebGL context
recovery and a missing or unreadable cache use the procedural path. The browser
and full arcade keep their existing profiles. Build outputs are separate.

## Controller and graphics

Use the D-pad or left stick to navigate, A to select, B to go back and Menu
to pause. From the title, B opens a quit confirmation with **Keep playing**
selected. The title also has a Fullscreen button. F11 toggles window mode.
On Mac these use [simple fullscreen](https://www.electronjs.org/docs/latest/api/browser-window#winsetsimplefullscreenflag-macos)
on the current desktop. The green window button still supports a separate Space.
Minimizing, losing focus, system sleep or a Steam overlay pauses a live flight.
Release held buttons before choosing Resume. Test rumble in Pause → Settings.

Desktop graphics settings are saved on this machine. The default is Quality.
The [art pixel rules](game-resolution.md) and instrument resolution are shared.

| Profile | Shadow maps | Water | Frame target |
| --- | --- | --- | --- |
| Quality | 4096 and 2048 where supported | Reflections | 60 |
| Balanced | 2048 and 1024 | Reflections | 60 |
| Handheld | 2048 only | No reflection pass | 40 at 40, 80 or 120 Hz, otherwise 60 |

Quality and Balanced can switch to reduced detail after two consecutive
seconds below 35 fps. Handheld starts at reduced detail. Its 40 fps target
requires a steady compatible callback rate so it does not alternate short and
long draws on a 60 or 90 Hz panel. Physics remains at 60 steps per second.
The controller is polled on display callbacks, including ticks between draws.
Use the separate Pixel size setting to override the automatic grid.

## Benchmark an installed package

Build each product first. For a comparison with an older checkout, point
`--executable` at that checkout's actual packaged binary. On Mac use the binary
inside `Contents/MacOS/`. Run one benchmark at a time and keep the window active.

```sh
npm run benchmark:desktop -- --product arcade --gpu --json .local/arcade.json
npm run benchmark:desktop -- --gpu --compare .local/arcade.json --json .local/game.json
npm run benchmark:desktop -- --warm --scenes summer,refuel --saves --hud
npm run benchmark:desktop -- --scenes input --seconds 12 --rumble --trace .local/response
npm run benchmark:desktop -- --scenes summer --seconds 900 --gpu
npm run benchmark:desktop -- --cycles 12 --scenes summer
npm run benchmark:desktop -- --graphics Handheld --size 1280x800 --fullscreen
```

The runner opens a fresh temporary profile outside the normal save directory,
clears Steam launch IDs, and removes the profile on exit. `--warm` first starts a
day, closes the app and relaunches the same profile. This controls app cache and
save state. OS disk and driver caches can remain warm in either test. Menu time
ends at the first visible menu. Gameplay time includes selecting Chopper Valley
in the arcade and starting or continuing Blackwood through the title.

The default routes cover a cold start and flight, the Dispatch doorway,
a working summer morning, Box Canyon, the moonlit dam, a cliff hoist approach
and controller-driven searchlight changes. The final `refuel` route connects
the nozzle from a working-day save and fills a nearly empty tank. Use a
comma-separated `--scenes` list. Flight, Dispatch and refuelling take fixed
times. Other scenes use `--seconds`, default 12 per scene. Long tests record
successive windows of up to 30 seconds.

| Option | What it measures |
| --- | --- |
| `--gpu` | WebGL timer queries when available, from the first clear including shadow passes through the draw callback |
| `--hud` | DOM attribute mutations and elapsed time inside the instrument canvas's outer save and restore pair |
| `--rumble` | Requests and stops sent to a virtual dual-rumble actuator |
| `--saves` | Main flight snapshot serialization and the surrounding world draw interval |
| `--cycles N` | Heap, buffers, DOM counters and memory after each entry and exit through the title, with no page reload between visits |
| `--footprint` | macOS physical footprint after each route for Electron and its own helpers |
| `--cpu PREFIX` | Renderer DevTools CPU profiles |
| `--trace PREFIX` | Chromium presentation, queue, input, garbage collection and layout events. Use short scenes because raw traces are large |
| `--scale 1`, `--size 1280x800`, `--fullscreen` | Compare actual viewport, backing size and display mode |
| `--angle`, `--power`, `--no-graphite`, `--software-hud`, `--no-aa`, `--desync` | Run isolated graphics experiments. Check the GPU status, device and accepted context attributes in the JSON |

Reports default to `.local/benchmarks/`. The JSON holds individual process
samples, scene data and diagnostics. The Markdown report compares completed
runs. Missing GPU or trace data is left blank. CPU and wakeups from
[Electron process metrics](https://www.electronjs.org/docs/latest/api/app#appgetappmetrics)
are power proxies. Windows does not expose wakeups through
[this API](https://www.electronjs.org/docs/latest/api/structures/cpu-usage),
so the report leaves those cells blank. Working sets can count shared pages more than once.
A change in working set alone does not establish a leak. Check sustained trends
in heap, backing buffers and process memory together.

Draw intervals count world submissions once even when the frame renders two
views. A long interval can occur with a steady visible presentation rate.
Refresh p99 uses the browser's display timestamps for frames that ran a draw.
Use a trace to compare those with compositor presentation intervals.
The input probe toggles the searchlight via a synthetic standard controller.
It measures the first poll and the draw callback containing the changed light.
A trace pairs that callback with Chromium's presentation timestamp. Physical
button travel, USB or Bluetooth latency and screen response remain unmeasured.

## Local saves and Steam Cloud

The standalone game keeps the current Blackwood summer, its recovery copy
when present, and the training logbook in separate files. A direct launch uses
the `local` player. A Steam launch uses the authenticated 64-bit Steam ID,
including in Offline Mode when identity is available. If Steam initialization
fails, the game explains that it is using a separate local save. Player progress
never silently moves between identities or the browser and desktop.

| OS | Folder containing the player subdirectories |
| --- | --- |
| Windows | `%APPDATA%\Chopper Valley\saves` |
| Linux | `$XDG_DATA_HOME/Chopper Valley/saves`, default `~/.local/share/Chopper Valley/saves` |
| macOS | `~/Library/Application Support/Chopper Valley/saves` |

Ordinary six-second checkpoints and one-second fuel checkpoints run after the
frame. Pause, event, exit and recovery writes still run immediately. Each file
write uses the existing conflict check, temporary file, disk sync and rename.
A newer save supersedes a pending checkpoint. Device preferences remain in the
Chromium profile. The full arcade's existing Blackwood saves stay in its own
local storage.

Once the game has an App ID, configure [Steam Auto-Cloud](https://partner.steamgames.com/doc/features/cloud)
with the cross-platform root `WinAppDataRoaming`, subdirectory
`Chopper Valley/saves/{64BitSteamID}`, pattern `*.json` and recursion off.
Add root overrides to `LinuxXdgDataHome` and `MacAppSupport`, keeping the same
subdirectory. Allow at least three files of up to 4 MiB each. Leave the local
player directory, preferences and temp files outside Cloud. Verify sync and
conflict resolution with a private test account before enabling it for players.

## Steamworks setup when an App ID exists

1. Use the game's assigned public App ID. Set `CHOPPER_STEAM_APP_ID` to its
   numeric value and `STEAMWORKS_SDK` to an authorized local SDK directory
   containing `redistributable_bin`. Keep the SDK and Steam credentials outside
   this repository. Run `npm run package:chopper` and the packaged smoke tests
   separately on Windows and Linux. Only the selected redistributable and
   native dependencies are staged under `resources/steam/`. The runtime requires
   a matching Steam launch and checks the client App ID and player identity.
   The sandboxed renderer has no access to the SDK, account ID or filesystem.
2. Configure the standard Gamepad template in [Steam Input](https://partner.steamgames.com/doc/features/steam_controller/steam_input_gamepad_emulation_bestpractices).
   The game reads one standard controller through Chromium. The Steam panel
   opens the controller binding screen or the achievements overlay. Follow
   [Valve's overlay guidance](https://partner.steamgames.com/doc/features/overlay)
   and test that the native overlay actually appears over the accelerated
   window in both display modes. Its callbacks pause the game and block
   underlying input until the panel closes.
3. Create these provisional achievement API names in Steamworks. Progress
   is checked on launch and after successful saves. Failed requests can retry
   on subsequent saves. Confirm unlocks in both online and offline play.

   | API name | Saved milestone |
   | --- | --- |
   | `CV_COLD_START` | First training lesson passed |
   | `CV_WINGS` | All six flight-school lessons passed |
   | `CV_FIRST_DAY` | Advanced to day two or later |
   | `CV_OWNER` | Own the helicopter with no outstanding balance |

4. Put the two tested folders from the same revision in `desktop/out/`.
   Run `npm run stage:chopper:steam -- OUTPUT APP_ID WINDOWS_DEPOT LINUX_DEPOT BETA_BRANCH`
   with a fresh output directory and an existing private branch. It verifies
   the packaged metadata and required files and prepares local
   [SteamPipe](https://partner.steamgames.com/doc/sdk/uploading) scripts plus
   `content/win32-x64` and `content/linux-x64`. It does not upload anything.
   The existing **Prepare Steam upload** action stages the full arcade only.

The Steam test uses a temporary copy of the app and a simulated client. It
covers the overlay, input gate, account changes, saved achievements, an
incomplete terrain cache and direct offline play without an App ID. The real
client, native overlay injection, Steam Input mapping, Cloud transfers and
achievement service still need a private Steam build.

## Hardware acceptance checks

- On Windows, check the default accelerated renderer, 60 and high refresh,
  fullscreen transitions, controller reconnects, audio and offline relaunch.
- On Deck, test Gaming Mode at 1280 × 800 with the built-in controls, a dock
  and a paired controller. Check default text sizes, stick drift, rumble,
  Steam and Quick Access overlays, graphics profiles and frame pacing.
  Use an actual 40 or 80 Hz mode when evaluating the 40 fps cap.
- Suspend in flight, during fuel delivery and with an overlay open. Verify
  audio and rumble stop, the checkpoint survives, and held buttons do not
  resume the game. Check that play resumes deliberately with the controller.
- Switch Steam accounts, play offline, reconcile a Cloud conflict and transfer
  a summer and training logbook between Windows and Linux. Confirm the local
  player stays isolated. Review [Valve's compatibility criteria](https://partner.steamgames.com/doc/steamhardware/compat).
- Repeat the long benchmark on battery and plugged in. Measure actual power
  and physical input latency separately. Compare runs at the same display
  refresh, scale and graphics profile.
