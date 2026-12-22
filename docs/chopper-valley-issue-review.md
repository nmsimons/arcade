# Chopper Valley issue review

The fixes below cover the eight reproducible bugs in the recent batch. The design recommendations are for discussion. They leave the current controls, economy and saves in place.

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

### [#135 · Touch devices](https://github.com/nmsimons/arcade/issues/135)

**Warn before launch and keep Start available.** The phone layout fits, but an unaided touch player reaches a keyboard start prompt. A hard block would also catch tablets with keyboards and prevent connecting a controller later. On a touch-first device without a known controller or recent keyboard input, show “Playing requires a keyboard or controller. You can connect one at any time.” Treat detection as a hint. Dismiss on input and keep focus stable during connection changes.

Full touch play needs separate layouts for flight, driving, walking and climbing. Decide that separately after a two-thumb prototype can start, hover, land and make a handoff. Check portrait, short landscape, a hybrid laptop, a paired pad and a pad connected after launch.

### [#131 · First minute](https://github.com/nmsimons/arcade/issues/131)

**Teach one action where it helps.** Controls already lists the bindings, but day 1 leads with the job board and leaves movement unexplained. Keep the job-board goal. On waking show “Move · WASD or arrows” or “Move · Left stick” until about two metres of intentional walking. Standing still should never time it out. Show run on the first open stretch and jump at a useful low obstacle. Suppress a hint if the player already demonstrated the action. Change prompts with the last active device and never cover an interaction.

Keep Training skippable. Offer it once at the first cockpit visit for an unqualified pilot, with a clear return to the saved day. Requiring a lesson before the first job would block a perfectly good road trip. Check a fresh keyboard and pad start from cabin to accepted job, a returning player and a player who chooses the SUV.

### [#134 · Finding places](https://github.com/nmsimons/arcade/issues/134)

**Name the route first on the expanded chart.** A selected site can have a readout, but dots alone do little to connect a job to the surrounding valley. A permanent label on every dot would crowd the town. Use the same site names and collection points as the board. Mark pickup and drop with distinct symbols, merge a round trip at its shared stop and emphasise the next leg. Preserve both names in a keyed legend if they cannot fit beside their markers.

Next place Riverside, Town green, Dam works, Lake shore and the Freight depot by the tunnel. Add smaller sites only in free space. Keep text upright, use stable positions, and leave the small flight display clear. Check the board, free flight and the held chart on foot and in a vehicle, with a dense town route, a multi-stop tour and a narrow screen.

### [#136 · Accidental restart](https://github.com/nmsimons/arcade/issues/136)

**Use the existing confirmation pattern for a live free flight.** The R key beside E currently resets a healthy flight immediately. A one-second hold with visible progress is faster for frequent resets but requires a new cue and cancellation on focus loss. Remapping alone loses muscle memory. Pause and focus **Cancel**, require a fresh press to confirm, and resume the same flight on Escape. Keep instant R after a crash, the working-day confirmation and the training retry flow. Test key repeat and controller focus.

### [#133 · Ownership and a way back](chopper-valley-ownership.md)

**Prototype the accounts and the recovery route together.** A day of work should move the player closer to owning the aircraft, even after an expensive flight. The [work list](chopper-valley-work-list.md) tracks the [90-day season](chopper-valley-season.md), [ownership choices and recovery](chopper-valley-ownership.md) and [daylight, tourist fares and side work](chopper-valley-daylight.md).

### [#121 · Controller feedback](https://github.com/nmsimons/arcade/issues/121)

**Start with grip loss and touchdown, with an off switch.** Scale a light effect from the same rear slip that drives tyre squeal. Fade as grip returns. Give a soft touchdown a barely perceptible tap and a hard one a stronger short pulse. Treat bounces as one landing. A constant engine or hover vibration would mask both cues.

Try a brief turbine catch, bump and collision pulses next. Add a faint irregular gravel texture only if a physical road test makes dirt easier to read. Fade with speed and wheel contact and cut it on asphalt. Cap combined intensity, prioritise impacts and stop feedback on pause, blur, disconnect or exit. Unsupported controllers and keyboards must work silently. Compare on hardware with feedback disabled, low and normal, including long cruises, hovering, skids across the road edge and soft and hard landings.
