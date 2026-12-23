# Chopper Valley issue review

The fixes below cover the eight reproducible bugs in the recent batch. The [work list](chopper-valley-work-list.md) records the five smaller changes, the playable summer and the open playtest questions.

## Fixes and evidence

| Issue | What changed | Checks |
| --- | --- | --- |
| [#125 · Autosave](https://github.com/nmsimons/arcade/issues/125) | A failed write retries on the next save. A persistent warning clears on success. A competing tab pauses play for **Load other save**, **Keep this session** or **Stay paused**. Both choices recheck the value on disk. | Temporary read and write failures, an unreadable slot, a second change while choosing, an attempted overwrite that fails, and the in-game keyboard dialog. |
| [#122 · Pike Hardware](https://github.com/nmsimons/arcade/issues/122) | Entrance clearance uses the wall thickness and walking radius used indoors. Recovery can free a pilot outside an open room. A running vault also checks for a low roof above the landing, which fixed a second walking trap at Valley Produce. | Repeat both approaches and reload old trapped positions. A sweep across 93 exterior doors in 44 buildings checked 62,100 valid approaches, including 54,205 jumps or vaults. No blocked standing positions remained. |
| [#123 · Hillside flameout](https://github.com/nmsimons/arcade/issues/123) | A sustained series of unpowered strikes ends in the regular crash recovery after 1.5 seconds. A glancing contact can still clear. | All five reported slopes, varying collective, a level landing and the morning checkpoint. Another 1,200 simulated cuts from 35 m reached a landing or crash within 10 seconds of the cut. |
| [#124 · Trapped pickup](https://github.com/nmsimons/arcade/issues/124) | Check the vehicle footprint after traffic and parked-car shoves. Reject a blocked move. On load and overnight, find nearby room to drive out of permanent scenery. | Drive into the mechanic's car, reverse, restore a wedged cab with its driver and leave valid parking untouched. Also swept 7,575 approach setups near Dale Motors. |
| [#126 · People under the skids](https://github.com/nmsimons/arcade/issues/126) | Nearby walkers look up and step clear when they can. Powered descent holds over anyone still in the way. The pilot can move sideways. | Lou on day 1, a reload mid-step, approaches from different headings, a blocked route, an injured person, and resuming work or boarding. |
| [#127 · Pilot line](https://github.com/nmsimons/arcade/issues/127) | Jump and release both deploy the parachute above 5 m. Jump keeps its outward kick. | Long drops at 31 and 111 m and checks below, at and just above the threshold. |
| [#128 · Repeat fines](https://github.com/nmsimons/arcade/issues/128) | One landing fine per arrival. A new arrival needs 1.5 seconds in the air. | Town and road approaches, ten seconds of wavering collective, reload, departure and return, the green and emergency exemptions. |
| [#129 · Frame pacing](https://github.com/nmsimons/arcade/issues/129) | Start the 60 Hz simulation clock one eighth of a tick into the interval, away from the refresh boundaries. | A browser replay with jittered timestamps at 60, 120 and 240 Hz produced 299 evenly spaced intervals per run. This checks scheduling. Physical high-refresh presentation still needs a device check. |

### Reports left alone

- [#120 · Wattle ridge](https://github.com/nmsimons/arcade/issues/120) predates the rescaled valley. The old position is outside the current boundary. The corresponding ridge at (−1776, 1680), 14 m up, showed 216, 220, 216 and 213 aircraft pixels at 320°, 330°, 340° and 350°. The aircraft stayed visible in those views. All four current ridge locations and the additional forward and reverse sweeps passed at 640 × 360. Reopen the investigation with a current location if it recurs.
- [#130 · Retina instruments](https://github.com/nmsimons/arcade/issues/130#issuecomment-7941540817) was closed deliberately. Retain the existing world pixel budget. If readability becomes a problem, compare a sharper instrument layer alone at the same world resolution and measure frame time.
- [#132 · Persistent controls](https://github.com/nmsimons/arcade/issues/132#issuecomment-7941539922) is already resolved. Preserve the quieter on-foot view when adding first-use help.

## Recommendations in order of play

The five smaller changes and the 90-day ownership model in #133 are implemented locally. The earlier bug-fix release is separate.

### [#135 · Touch devices](https://github.com/nmsimons/arcade/issues/135)

**The touch-only menu waits for a keyboard or controller.** A dismissible warning would still let a player enter a game they cannot control. The menu says “Press a key or a controller button to play.” That first press unlocks Start or Continue, New game, Training and Free flight. Controls and Back stay available throughout.

The browser can report touch and pointer capabilities more reliably than the presence of a keyboard. A primary mouse or trackpad keeps hybrid laptops playable. A standard controller unlocks play while connected. A keyboard event counts for the current visit. [Menu tests](../tests/browser/chopperValleyMenus.spec.mjs) cover narrow screens, device changes and accidental activation. Full touch play would need its own controls for flight, driving, walking and climbing.

### [#131 · First minute](https://github.com/nmsimons/arcade/issues/131)

**Teach one action where it helps.** The movement hint stays alongside the job-board goal until the pilot walks a few steps. Run appears on an open stretch outside and Jump at a low obstacle. The hints follow the last input device. The working-day save remembers demonstrated actions. Training stays in the main menu so the first boarding goes straight to the normal cockpit controls.

[First-day tests](../tests/browser/chopperValleyFirstSteps.spec.mjs) cover waiting in the cabin, accepting a job before moving, switching input devices, running outside and reloading after a vault.

### [#134 · Finding places](https://github.com/nmsimons/arcade/issues/134)

**Hold C or the controller map button for a north-up valley chart.** The wider chart follows the job board's orientation and gives the east–west valley room. The small compass still rotates with the camera.

Numbered stops take priority over landmarks. On Sylvie’s tour, Town green carries both 1 and 4. Mint highlights the next stop. An alternate landing site selected with M appears in amber alongside the itinerary. The South cove rescue route crosses at the dam gap. Short screens omit the address list and can move labels to the top and bottom edges. [Chart tests](../tests/browser/chopperValleyChart.dev.spec.mjs) check orientation and stop names throughout the authored routes at seven sizes.

### [#136 · Accidental restart](https://github.com/nmsimons/arcade/issues/136)

**Free flight resets from Pause.** Pressing or holding R beside E during a live flight leaves the pilot in place. Reset shows the starting site's name in Pause. A hold would need a timing cue and a confirmation would interrupt play. R still retries a crash, brings up the working-day confirmation and preserves the [Training](../tests/browser/chopperValleySchool.spec.mjs) retry flow.

[Flight and cockpit checks](../tests/browser/chopperValley.spec.mjs) cover accidental key presses and crash recovery. They and the [adaptive resolution checks](../tests/browser/chopperValleyPixels.spec.mjs) use Pause for deliberate live resets.

### [#133 · Ownership and a way back](chopper-valley-ownership.md)

**The accounts and the recovery route work together.** A paid regular day earns a share even after an expensive flight. See the [90-day calendar](chopper-valley-season.md), [ownership choices and recovery](chopper-valley-ownership.md) and [daylight, holiday prices and extra work](chopper-valley-daylight.md).

### [#121 · Controller feedback](https://github.com/nmsimons/arcade/issues/121)

**All six effects are in the local game.** The turbine pulses when it catches. Touchdown scales with landing speed and ignores a second contact on a bounce. The SUV uses rear slip for skids, short kicks for bumps, irregular light pulses for gravel and a stronger jolt for a collision. An impact takes priority. Steady hovering and cruising stay quiet. [Rumble tests](../tests/chopperValleyRumble.test.mjs) check the requested effects, interruptions and unsupported devices.

**Physical feedback is still unverified.** Settings defaults to Low and remembers Off, Low or Normal. Test sends a single strong pulse at either enabled level. Chrome reported completion for the 440 ms test, but the wired Xbox controller stayed silent. A separate 500 ms native Mac test on both grips also produced no perceptible feedback. Check Bluetooth next and compare the three levels on hardware that responds to Test.
