# Chopper Valley · Wattle Valley

Apply [less detail, more attention to detail](chopper-valley-feel.md#what-earns-its-place) at every height. Check that a road, riverbank or clearing reads from the air, then land and check the same edge at walking speed. Keep the ground quiet where the player needs to judge clearance.

[Choose a starting site](/chopper-valley/wattle?chart) or [fly from Wattle Airfield](/chopper-valley/wattle). This study is available by direct link and from the developer panel. In a development build press **backquote** on the [main menu](/chopper-valley) and choose **Wattle Valley**. Press **M** to cycle landing sites, hold **C** for the valley chart and use **E** with the collective down to step out. Pause to reset or choose another Wattle starting site.

## The place

Wattle Valley is fictional. Its reference is the upper Kiewa Valley in Victoria. The [Kiewa Valley Highway and Tawonga Gap approach](https://www.travelvictoria.com.au/mountbeauty/) give two different ways into a river town. The [Mount Beauty regulating pondage](https://vfa.vic.gov.au/recreational-fishing/fishing-locations/inland-angling-guide/areas/kiewa/kiewa-angling-waters) buffers hydro releases. The [pondage circuit](https://www.visitmountbeauty.com.au/listing/mount-beauty-pondage-walk/) and [gorge walk](https://www.visitmountbeauty.com.au/weekendadventureritinerary/) put people beside the water.

The map borrows those relationships. The heights, streets, properties and names are original. The hydro system is represented by the basin, intake, pump house and turbine hall. The underground conduit is implied. The river and basin share a level water surface.

- **North.** Two working cattle properties and the pear orchards occupy the broad flats. Orchard Bridge gives trucks access to the highway and packing shed. The forestry road branches off the east bank and ends at Timber Camp. Only a foot track continues to Eagle Spur.
- **Middle.** The grass strip and hangar occupy open ground north of town. The mill sits across the river on the freight side. The hospital and ambulance bay share a drive. Deliveries use the lane behind the shops. The western street leads to a loop around the pond.
- **South.** The highway crosses below the pond. A narrower road winds upriver past Gorge Bend to the intake. The eastern branch climbs to Snowgum Lodge. On the other side of the valley the forestry road ends well below Ridge Hut.
- **West.** The road to Wattle Gap climbs through the saddle and continues beyond the map. Its shelter is a useful check on a low approach with high ground on both sides.

## Distances that matter

One metre is one game unit. The playable square is 12.6 km on each side, about 159 km². At 35 m/s an edge-to-edge crossing takes six minutes at cruise. The base is central so most jobs can use a much shorter leg. A 60 m walk takes about 39 seconds at the pilot’s 1.52 m/s walking pace.

| From the airfield | Still-air cruise only | What to inspect |
| --- | ---: | --- |
| District Hospital | 32 s | The roof has a stair tower and plant. The school oval offers a ground landing. |
| Sawyers Mill | 38 s | Approach from the yard to keep clear of the cyclone. |
| Flat Creek | 1 min 13 s | Step out in the field, then walk south to the gate and trough. |
| Timber Camp | 1 min 48 s | Compare the short flight and the winding forestry road. |
| Snowgum Lodge | 2 min 34 s | Climb before the final ridge. The clearing is 128 m above base. |
| Eagle Spur | 3 min 19 s | The shelter is above the road head. Landing near it saves a long walk. |

These times exclude takeoff, climb, wind, turns and landing. The map uses a 335 m power ceiling above the airfield datum so some high ridges still call for a detour. The original valley retains its own ceiling.

## Playable scope

Flight, roof and ground landings, walking, jumping, swimming and reactive cattle use the shared game systems. The 65 building placements use 35 types from the [building inventory](chopper-valley-buildings.md). There is no ferry crossing here. The hospital and mill roof pads are separate from the ground approaches. Walk up to a pedestrian entrance to see the occupied floor. Try the small door beside the hangar shutter, or walk right through the cabin at Gorge Bend. Crew use both buildings. Stairs connect storeys. The [interior viewer](/dev/chopper-valley/?inside#hospital) lets you inspect all the layouts. Vehicles here are parked. Try driving at Riverside.

The [layout](../src/games/chopperValley/wattle/plan.ts) defines the road network, fields, lots and landing grounds. It includes about 45.6 km of roads and vehicle tracks and 8.9 km of foot trails. The [terrain survey](../src/games/chopperValley/wattle/survey.ts) and [scenery](../src/games/chopperValley/wattle/scenery.ts) share 8 m triangles in streamed 144 m tiles. The chart uses the same routes and elevation function.

The [road survey](../src/games/chopperValley/wattle/roads.ts) uses the centreline to place the shoulders, paint, kerbs and collision geometry. Follow the 7.4 m highway across Mill Bridge to see the transition from open road to town. High Street has 6.5 m of asphalt between the footways. At the dairy, look for paired wheel tracks on the 4.6 m gravel lane. The narrow 1.45 m trails continue beyond some turning heads.

Run `node --test tests/chopperValleyWattle.test.mjs tests/chopperValleyLiveRooms.test.mjs` for flight time, landing clearances, plot and road checks, route connectivity and terrain seams. The [browser walkthrough](../tests/browser/chopperValleyWattle.spec.mjs) covers starting at altitude, stepping out, resetting and returning to Riverside.

## Free look at altitude

A shallow view can reach thousands of 48 m forest patches. The [forest cache](../src/games/chopperValley/groveStream.ts) checks the whole patch against the camera before generating trees. It keeps the previous view intact, even when that view exceeds the usual cache budget. The flight model keeps a separate set of nearby trees for contact checks.

Run `node scripts/benchmark-wattle.mjs` on a hardware GPU. It tilts towards the horizon, holds the view and turns through 360° at the airfield, Snowgum Lodge and Ridge Hut. Check that `reloads` stays at zero while holding still. Compare the initial tilt peak and the slowest part of the turn as well as median frame times. The timings include a synchronous WebGL readback at 1440 × 900 and exclude the HUD and flight simulation.

Run `node --test tests/chopperValleyGroves.test.mjs` to check cache reuse, expiry, crown visibility and agreement with contact queries.
