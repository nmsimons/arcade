# Urban Fire

## The Crossing

Choose **The Crossing** on the Urban Fire menu, or open `/urban-fire?mission=crossing` directly. **Deploy** still starts the five-wave Arcade game. The Crossing is a single playable operation with a continuous 9,600 × 6,600 region, 36 times the area of the original district. The two modes share jeep dynamics, weapons, aiming, damage, engine sound and conventional controller inputs.

Choose **Town guide** at the briefing or pause screen to explore South River. The guide opens on Civic Hospital before deployment and at your location when paused. To inspect another part of the region during play, press M, click the tactical map to pin a location and press T or controller Y / △. Use the section buttons and arrows, click a building or vehicle in the close-up, or follow a link between a workplace, a home and a parked car. Back returns to the original screen. The simulation stays paused throughout.

The guide records ordinary life before the evacuation. Opening hours, shifts, histories and people are local stories. There is no civilian movement schedule. A displaced car keeps its driver and original parking assignment. The guide uses its current position for inspection.

The main street runs through the hospital district to Central Bridge. Shopfronts give way to houses with gardens, then orchards and farm lanes. The railway links the freight yards and the port. The only street that ends without a connection leads to the ferry.

The first two service bays are across the road from one another, just north of Camp Larch. Turn around at spawn or reverse up the road. On the tactical map **A** marks an armor workshop, **W** marks a weapons truck and **+** marks a repair stop. Both kinds restore all damaged armor.

* Stop inside the mint workshop or on the amber ramp behind a deployed truck. Two mechanics work on the jeep for 1.9 seconds. Watch the welding sparks and progress bar. Moving out of position or taking a hit interrupts work. A truck can be pushed or shot out of place. Its ramp and marker follow it.
* A new workshop adds a plate, up to six from the initial four. The first truck cuts the held-fire reload time by 30%. A different truck then increases shell speed by 22% at the same range. Each bay grants at most one upgrade. Return for repairs whenever needed. The Field Garage discovery requires a completed stop. The clinic provides a checkpoint only.

Drive south from Camp Larch to Civic Hospital. The two buses wait at the curb until you open a route. When you reach the hospital, each bus becomes a target with ten points of armor. A hostile round costs one point. Your own rounds can nudge a bus without taking armor. Clear the scouts before driving away. An enemy can keep firing even when the buses are offscreen. A nearby jeep can draw fire from an exposed bus.

Follow the gold chevrons along the streets to the current objective. They reroute as you change streets and avoid the raised east span. Gold marks the patrols you need to clear. Blue markers show the buses, with a shared bearing when they’re together offscreen. A hit turns the bus marker red. The two armor gauges keep their original bus numbers throughout the operation. Keep at least one bus alive. Losing both ends the operation, even with an intact jeep.

A light scout comes up Main Street. More cut in from the side roads as you reach the hospital. Look for two yellow turret stripes and a single armor bar. Scouts go down in one hit. They cut ahead of a moving jeep on open roads, flank a stopped jeep and lead their shots a little. Keep moving across their line of fire, turn through a gap too tight for their tracks or double back to catch them following your trail. Heavy tanks lead their shots and take two hits. They can hold a firing lane against a stopped jeep or reverse out of incoming fire if there is room. Only the units guarding your objective have to be destroyed.

Chain kills within eight seconds to multiply the points for each kill, up to ×4. The bar under the score shows the remaining time. Taking damage or letting the bar run out ends the streak. Checkpoints keep the points you earned, and restarting there resets the multiplier.

* **Central Bridge** is the short route. At the blockhouse south of Civic Hospital, loop west with the convoy or take the eastern street past the weapons truck. Clear both bridge tanks. On the south bank choose between the riverside road and the service lane behind the barns, then hunt the patrols on the freight road and its southern spur. The buses hold outside the yard until you clear it.
* **West Locks** has a narrow crossing for the jeep. Go west from the hospital, choose the garage road or the southern village lane at the fork, then cross the gates. Follow the riverside route east past the sidings to the Motor House or detour south to Orchard Clinic. Lowering East Bridge diverts the buses onto the northern road and bypasses the freight stop. Meet the buses on the north approach to East Bridge to clear the ambush.
* **Signal Hill** is optional. Reaching the relay grounds the gunship, including one already airborne. Explore the side roads to discover the Field Garage and Orchard Clinic.
* **Port Meridian** has a patrol on the north approach and a second west of the quay. Clear them and reach the ramp to trigger the counterattack. Stop both columns and any surviving gunship, then remain near the ferry until every surviving bus boards and the last hostile shells have cleared. The convoy follows authored routes and holds at uncleared sections. Vehicles can block a bus, so leave a lane on the ramp. Each bus is safe once it reaches the deck. On victory, the ferry casts off with the surviving buses. Bringing both home earns the Full Evacuation medal. One earns Meridian Escort.

The first spill of masonry is on the southbound road outside Camp Larch. Drive straight through it to feel the jeep rock, or stay on the west side for a clean run. Curbs, loose masonry and shell holes are passable. Use a driveway or parking entrance for a level exit. Crossing fields costs speed and the furrows shake the suspension. On narrow country lanes the painted edges and raised curbs give way to bare shoulders and worn tire paths. The compacted dirt adds a little resistance and suspension movement. Driving on loose ground kicks up dust.

Parked cars, ambulances and burned-out vehicles can shield you. A hit off center turns them and a sustained push can clear a bay, move cover into a lane or shove a neighboring car. Tanks can push them too. Train cars stay coupled and their brakes limit how far they roll along the track.

Press **M** or **View / Share** to freeze the operation and see the region. The mint arrow is the jeep. A gold line marks the suggested road to the current order. The dashed blue line shows the convoy route. Coral marks nearby enemies, enemies threatening the convoy and the closed east span. Click the map to drop a bearing and read its world coordinates. Click the same spot again to clear it. **M**, **Esc** or **View / Share** returns to the jeep. Use **P** or **Menu / Options** to pause. Press and hold **Space** or **A / ×** to fire. Steering changes the direction of the gun.

Orders and discoveries update the respawn point. Completed repairs and upgrades also save progress. The operation keeps one local checkpoint under `urban-fire:crossing:v1`. **Continue** and **Retry** restore the checkpoint site, full upgraded armor, gun level, serviced bays, discoveries, defeated units, route, convoy progress, score and mission time. Surviving patrols return to the starts of their lanes. The convoy returns to its saved route distance with the armor each bus had at that checkpoint. A bus already destroyed at the checkpoint stays lost. Older checkpoints start with both buses at full armor. Parked vehicles and freight cars return to their starting places. Shots, live damage to surviving enemies, the temporary map pin and recent tire trail reset. With storage disabled, retries remain available until the player leaves The Crossing. Starting over during an unfinished operation requires a confirmation.

### Level Studio

Open **The Crossing → Level Studio** in the briefing or visit `/urban-fire?mission=crossing&studio=1`. The first view shows Alder Market. To see the whole region at once, open `/urban-fire?mission=crossing&studio=1&view=town`. That view has its own local draft so earlier street studies stay available. The editor uses the same WebGL scene, lot geometry and street builder as the operation. Without WebGL it provides a flat planning view.

1. Choose **Road** (R). Pick Mixed, Residential, Industrial or Empty frontage. Choose **Road surface → Asphalt** or **Dirt**. Set the width, one or both sides, setback, gap and parking. The surface choice also appears in the inspector for existing roads. Left and right are relative to the direction you draw.
2. Drag a segment or click two points. Click again to extend from the last end. Use **Finish road** or Escape to select the last street. Ends snap to nearby junctions and street centerlines. Hold Alt to bypass the grid and road snapping.
3. The green preview shows the new road and its lots. **Clear lots in road** marks obstructing street lots red and removes them when you commit the segment. Undo restores the road edit and those lots together. Turn it off to keep the lots and resolve overlaps yourself.
4. Choose **Select** (V). Click a road and drag a gold endpoint. Connected corners move together. Pull the mint handle to bend the street into a quadratic Bézier curve. A side road snapped to its centerline follows the bend. Choose **Straighten road** to remove the curve. Lots keep their relative position along the road and rotate with it. Width changes move the curbs. **Rebuild lots** replaces only the selected road’s lots using the current frontage settings. Shortening a road can crowd its lots, so check warnings and rebuild or move individual lots as needed.
5. Choose **Building** (B) or **Parking** (K) and click beside a road. The preview turns red where the parcel will not fit. Automatic placement reserves land for water, fields, tracks, fixed structures, objectives and patrol and convoy lanes. In Select mode drag a lot along the curb or onto another street, flip it, adjust its size and setback, or change the parked vehicles. Delete or Backspace removes the selection. Removing a street also removes its attached lots.
6. Use **Building → Garage** for a workshop or **Mobile garage** for a truck and ramp. Both face their street. Select the lot and choose **Test garage** to start on the road facing the entrance.
7. Choose **Terrain** (T), then **Crater** (C), **Debris** (D) or **Rough ground** (G). Click for the preset size or drag outward from the center. Use **Select** to move an existing patch or pull a gold handle. The inspector accepts exact center coordinates, a crater radius or independent width and height for the other two surfaces. **Place another** repeats the size. Use **Test approach** to spawn facing the feature from a clear run-up. A blocked center may need repositioning. **Clear terrain** and **Restore built-in terrain** leave streets alone.
8. Choose **Test on this street** to start near its midpoint or **Test drive** to deploy at camp. **Back to studio** restores the editor. Test drives use the normal jeep, weapons and traffic, with temporary mission progress separate from your campaign checkpoint.

Scroll to zoom around the pointer. Use **Pan** (H), Space plus drag, the middle mouse button or the overview map to move around. F frames a selected terrain feature or street or fits the region when nothing is selected. **Routes** draws convoy paths in gold and patrol lanes in coral. Use Ctrl or Command + Z to undo and add Shift to redo.

The regular editor autosaves to `urban-fire:crossing:studio:v1`. The full-town link uses the same key with `:town` appended. **Export** downloads a complete Crossing JSON file. **Import** reads roads, street lots, roadside parking and the three terrain layers. Older drafts inherit any missing terrain layers from the built-in map. An explicit empty layer stays empty. Export separate copies to keep multiple designs. The built-in map remains unchanged. **Clear editable streets** starts a fresh street network on the existing terrain. **Restore built-in streets** reloads the shipped design. Both can be undone during the session.

The Civic Quarter, fixed landmarks, fields, river and mission logic remain part of the base map. Moving a road does not reroute buses or patrols. Geometry warnings cannot certify that an edited mission is winnable. Test routes before adopting an export as the new built-in map.

### Editing the region file

[the-crossing.json](../src/games/urbanFire/crossing/the-crossing.json) is the source of the layout. It ships with the game bundle. Coordinates start in the northwest, with positive X east and positive Y south. Pin a location in the tactical map to identify it in the file.

| Field | How to change it |
| --- | --- |
| `sites`, `districts` | Move an objective or recovery point with `[x,y]`. Districts are ordered `[x,y,width,height,label]` rectangles. First match wins. |
| `cityOrigin`, `roads` | Position the original street grid and add centerlines as `[x1,y1,x2,y2,width]`. For curves append the control point as two more numbers, `[x1,y1,x2,y2,width,cx,cy]`. Buildings, parking, curbs and tire contact all use the same path. Join centerlines at their exact endpoints. The street builder splits through roads at intersections, joins curbs and keeps lane paint out of the shared center. Pavement controls grip and skid marks. |
| `dirtRoads` | List the zero-based road indices with compacted dirt, unpainted wheel paths and no raised curb. The editor updates these references when roads move or are deleted. Older drafts with no list keep their paved surfaces. |
| `ponds`, `scars` | Ponds use center and radii `[x,y,rx,ry]`. Bombed-out street remnants use `[x1,y1,x2,y2,width]`. Remnants are scenery, so the ruined alignment does not restore road grip. |
| `river`, `convoy` | Keep bridges, road ends and bus waypoints aligned. Each bus path starts at the hospital and finishes on deck. Measure hold distances along the path from the hospital junction, excluding the approach from the parking bays. Use `yardHold` and `portHold` on the central route and `eastHold` on the diversion. The spacing must leave both buses on the ferry. |
| `frontages` | Each group names a zero-based `street` index in `roads`. Each lot is `[kind,distance,signedSetback,width,depth]`. Measure distance along the centerline from its first point. Setback is the gap from the asphalt to the front wall. Positive puts the building on the right as you travel toward the second point, negative on the left. Moving the road moves and rotates the buildings, entrances, paths and cover with it. Keep road order stable or update these indices and the parking indices together. |
| `compounds`, `containerYards`, `orchards` | Fixed landmarks use `[kind,x,y,width,height]`. Container grids use `[x,y,columns,rows]`. Fields use rectangles. Set the camp helipad with `helipad` as `[x,y,radius]`. Deterministic tree groups avoid roads, structures and objectives. |
| `railway` | Sidings share a northern buffer line at `head`. Give a consist its track center X, start Y and ordered list of `diesel`, `tanker`, `hopper` and `boxcar` vehicles. Each occupies 109 units on a 116-unit pitch. Leave the grade crossings clear. |
| `parking`, `streetParking`, `shells` | Use `[x,y,row]` for fixed courtyards or `[street,distance,signedSetback,row]` for roadside bays. Each character reserves a space on a 24-unit pitch. Use `c` for car, `w` for wreck, `a` for ambulance and `.` for an empty painted bay. Shell holes use `[x,y,radius]` and dip below a raised lip. |
| `rubble`, `rough` | Use `[centerX,centerY,radiusX,radiusY]` for brick piles or uneven ground. Studio displays full widths and heights. Limit rubble radii to 8–120 units, rough ground radii to 8–420 and crater radii to 8–160. Allow up to 300 patches of each type and 160 craters. |
| `patrols` | Set a patrol group and lane with `[group,x1,y1,x2,y2]`. For a `raid` entry the first point is a waiting scout and the second is the junction it covers. Place it on an open lane away from parked buses and garage ramps. Other group names select mission behavior. The first fourteen patrols use their original save indices. Slot 14 stays reserved for the gunship and subsequent patrols use their list index plus one. Serviced bays use the type and authored lot center. Bump the level version when editing invalidates those identities or progress. |

[region.ts](../src/games/urbanFire/crossing/region.ts) turns the plan into shared roads, cover and a spatial index. [frontage.ts](../src/games/urbanFire/crossing/frontage.ts) lays out lots and finds clear street access for fixed landmarks. [traffic.ts](../src/games/urbanFire/crossing/traffic.ts) uses the Arcade vehicle solver for nearby and moving bodies. [operation.ts](../src/games/urbanFire/crossing/operation.ts) owns the objective rules and runs at 60 fixed steps per simulation second. [streets.ts](../src/games/urbanFire/crossing/streets.ts) builds junctions and [railway.ts](../src/games/urbanFire/crossing/railway.ts) builds the freight sidings. The hospital apron, camp, quay and ferry still have placement logic in [streetscape.ts](../src/games/urbanFire/crossing/streetscape.ts) and [landscape.ts](../src/games/urbanFire/crossing/landscape.ts). Moving these landmarks may also require changes there. [Studio](../src/games/urbanFire/crossing/studio/Studio.tsx) edits the street layers through [layout.ts](../src/games/urbanFire/crossing/studio/layout.ts).

[ground.ts](../src/games/urbanFire/crossing/ground.ts) samples the ground under each tire or track and the chassis center. The sampler uses the street network and its corner offsets, including new roads in Studio. The pale strip outside the gutter rises to 3.65 units, with cuts for building entrances and parking. Wheel height changes drive chassis pitch, roll and individual suspension travel. Roughness increases rolling resistance and tracks retain more traction. The camera and aiming plane stay level. [craters.ts](../src/games/urbanFire/crossing/craters.ts) cuts openings through the ground layers when the landscape mesh is built. The bowl replaces the curb or slope inside the rim, and the same height profile guides the tires. Roof scars and burned parking spaces stay flat. Fields, craters and rubble remain fixed when streets move.

To check the suspension, drive south from Camp Larch and turn east across the grass after the first pile of masonry. Cross the crater on the cross street near (4468, 1498). Driving down the middle should pitch the nose down and up. Clipping one side of the crater should lean the chassis toward the hole. The jeep should settle once all four tires reach the asphalt.

### South River addresses

The five shops at Alder Market sell flowers, bread, produce, tools and medicine. Look for the painted trade emblems above the awnings. Fork Road Fuel stands by the route to West Locks. Larch Street School shares its block with the assembly hall, which has a ball court on the roof. The Riveter’s Arms sits on the south side of Central Bridge.

[town.ts](../src/games/urbanFire/crossing/town.ts) assigns designs to parcels. Keep the street indices and distances for landmarks in sync when reordering the built-in map. [architecture.ts](../src/games/urbanFire/crossing/architecture.ts) builds each roof and facade. [directory.ts](../src/games/urbanFire/crossing/directory.ts) connects the county records to the street entrances, households, workplaces, parking and vehicle bodies. Names and assignments are repeatable for a given plan. Changing the plan can redistribute them. Addresses and town history are independent of checkpoints.

Run `node --test tests/urbanFireArchitecture.test.mjs tests/urbanFireTown.test.mjs` to check all 26 designs, fuel station access, addresses, vehicle ownership and original bays.

### Rendering and verification

Both modes look straight down with the same north-up orthographic camera. At 1280 × 800 it covers 1,310 world units across the full screen. The jeep fires along its hood without an aiming reticle.

WebGL 2 draws three-dimensional terrain, trees, bridge trusses, water, vehicles and garage bays. The renderer culls by the actual mesh bounds of each cell and shares a sun shadow map between vehicles and scenery. The renderer keeps parked and rail vehicle geometry in the static vertex buffer. Both light and camera passes position each visible vehicle from its current physics body. Ground vehicles disappear naturally under overhead cover. Helicopters fly above the tallest structures. Canvas 2D uses the same ground coordinates for particles, skid marks and instruments. Losing WebGL pauses the operation. Restoration rebuilds the mesh and waits for Resume. Both modes require WebGL 2. If it is unavailable, enable hardware acceleration and choose **Retry**, or choose **Back** to leave.

Choose **Graphics** in the briefing or pause menu. **Auto** uses the L.A.B. slowdown detector. Two consecutive seconds below 35 fps during focused play select the reduced setting for the rest of the run. Restarting or retrying resets the detector. Both modes use the [arcade pixel grid](game-resolution.md). **Full** targets 2 × 2 device pixels per world pixel with an 8.4 million pixel budget and a 2048² shadow map. **Performance** uses a one million pixel budget and a 1024² shadow map with one filtered lookup per pixel. On smaller screens the world may already fit the lower budget. Only shadows change in that case. The map, HUD, camera coverage and 60 Hz simulation stay unchanged. The preference is stored separately from the checkpoint.

Run `node --test tests/urbanFireConvoy.test.mjs tests/urbanFireCrossing.test.mjs tests/urbanFirePursuit.test.mjs tests/urbanFireCrossingGround.test.mjs tests/urbanFireStudio.test.mjs` to check curb cuts, independent wheel response, dust, settling, street access, angled wall and projectile contacts, vehicle impacts, patrol clearance, bridge barriers, saves, discoveries and four complete drives covering both routes with two approaches each. The route checks steer, drive and fire using ordinary simulation inputs. They establish completion with a practiced route. They do not measure first-time discovery or difficulty. Run `npm run test:browser -- tests/browser/urbanFireCrossing.dev.spec.mjs` for keyboard driving, map pause and pinning, checkpoint resume, WebGL loss and retry when graphics are unavailable. Run `npm run test:browser -- tests/browser/urbanFireStudio.dev.spec.mjs` for drawing, reshaping, lot placement, undo, JSON round trips and isolated test drives.

For a repeatable [five-scene comparison](performance/2026-12-17-urban-crossing-density.json), start Vite with `npm run dev -- --host 127.0.0.1 --port 4283 --strictPort`. Run `node scripts/benchmark-urban-crossing.mjs` and repeat with `--reduced`. Use a quiet machine and compare the same viewport and GPU. The benchmark samples 180 animation intervals per location after 30 warm-up frames. It also measures submission time, triangle counts across all passes and a separate synchronous readback diagnostic. Readback includes CPU work, driver synchronization and the pixel transfer. These measurements exclude the menu and audio. The [original opening sample](performance/2026-12-17-urban-crossing.json) predates the route changes. Driving straight from the base now ends at the blockhouse.

On the M5 Pro at 1280 × 800, moving from the tilted sparse region to the overhead revision increased road segments from 29 to 103 and solid objects excluding pines from 278 to 566. The static GPU vertex buffer fell from 11.62 MB to 5.98 MB. The busiest measured scene, Civic Hospital, went from 60,784 to 39,883 median triangles across all passes. Each setting stayed at or below a 16.8 ms p95 frame interval in each scene. This historical benchmark used the old two-thirds scale of 853 × 533 world pixels at that viewport. The benchmark did not show a consistent wall-clock gain from reducing resolution on this hardware. Lower-end integrated graphics still need hardware testing.

The [street and traffic update](performance/2026-12-17-urban-crossing-traffic.json) increased the same object count from 566 to 623 and the static vertex buffer from 5.98 MB to 6.82 MB. Across the same five sweeps, the worst p95 interval remained 16.8 ms in both modes. No measured interval exceeded 25 ms. The highest p95 submission time was 1.5 ms in Full and 1.9 ms in Performance. These sweeps include the traffic simulation but do not stress simultaneous collisions. A separate browser drive with simulated controller inputs completed the central route in 130.7 simulation seconds. In a separate impact check the jeep pushed a burned vehicle out of its hospital parking space, shifting it by roughly 62 units and turning it 41°.

With [four-wheel terrain sampling and rubble](performance/2026-12-17-urban-crossing-ground.json), the static vertex buffer grew from 6.82 MB to 7.06 MB. The worst p95 interval stayed at 16.8 ms across the same five sweeps in both modes. These runs measure the overhead of adding terrain across the region. The departure regression separately compares crossing the spill with driving around it.

The [town benchmark](performance/2026-12-17-urban-crossing-town.json) compares the earlier service-bay map with the denser street network in Chromium on an M5 Pro. At 853 × 533 with a 1024 shadow map, the worst scene’s 95th percentile frame time stayed at 16.8 ms, with no frames above 25 ms in either run. Static geometry grew from 7.46 to 10.93 MB. The benchmark runs without audio and measures one machine.

## Sound in both modes

The engine responds to throttle and road speed. A separate rolling layer follows ground roughness. Asphalt slides squeal and leave rubber, while loose lanes throw up dust. Rotor sound follows the nearest helicopter. Listen for the direction of incoming fire, sharper impacts on armor and the softer scatter from masonry. Pneumatic tools run only during active repairs in both modes. The radio confirms checkpoints. A horn sounds when the ferry leaves Port Meridian. Both victories have a brass fanfare.

[effectsAudio.ts](../src/games/urbanFire/effectsAudio.ts) synthesizes seeded clips. A worker prepares them during the menu. A missing clip is built on demand. [sound.ts](../src/games/urbanFire/sound.ts) caches the samples, pans nearby action and compresses overlapping effects separately from music. Run `node --test tests/urbanFireEffectsAudio.test.mjs` for deterministic samples and gear changes. The browser audio test renders a stereo mix through Web Audio and checks direction, simultaneous voice limits and silence after pausing.

## Arcade field guide

Choose **Deploy** for a five-wave run in the 1,600 × 1,100 district. Four avenues and three cross streets connect the freight yard, offices, workshops and apartments. Three 38-unit alleys let the jeep slip between blocks. Tank hulls have to go around. All fourteen street exits are barricaded. Use the railway to orient yourself in the north and the river in the south.

### The opening seconds

Two heavy tanks drop on opposite sides of the alley ahead. Watch for red smoke, then look for the first canopy on your street. Turn toward it to line up an early shot, slip through the alley to flank the other tank, or reverse straight into the mint workshop behind the jeep for an extra plate.

Drive with the arrows or WASD. On a controller, steer with the left stick, accelerate with RT/R2 and reverse with LT/L2. Steering needs forward or backward motion. It still works while coasting and reverses direction while backing up. Aim along the hood and lead moving targets. Press Space or A/× to fire, or hold for a shot every 220 ms with the starting gun. Separate taps fire independently.

In both modes jeep rounds travel 380 world units from the muzzle, equivalent to 38 m on the map. The starting round takes 0.95 seconds to reach that limit. The high velocity upgrade gets it there faster. Tanks can start aiming within 400 units. Use corners to close the distance.

Press P or Menu/Options to pause. Losing focus or disconnecting the controller also pauses the run. Release the controls after deploying or resuming. Escape resumes from pause and leaves during combat.

### Service stops

* Start with four armor points. Each of the two mint garages fits one extra plate, up to six. The second workshop faces the north street, west of the central alley.
* The two amber trucks carry weapon upgrades. Stop on the first ramp for a 30% shorter reload on held fire. Visit the other for 22% faster rounds at the same range. A collision or shell can move a truck and its ramp.
* Stop for 1.9 seconds while two mechanics work. Taking a hit or driving away interrupts the job. Garage hints disappear in both modes after the first service on this browser. The crew and progress bar still show active work. Every bay fully repairs the jeep, even on return visits. All repairs and upgrades happen at these stops.

### Reading a fight

Tanks descend under cargo parachutes for 2.6 seconds. Fire as soon as the tracks touch down. The crew takes another 0.8 seconds to get moving. A blocked landing zone sends the tank gliding to clear space. Helicopters approach from beyond both the viewport and district. Amber edge arrows mark arrivals. Coral markers show active enemies, bars show remaining hits and a second chevron warns of a shot.

Heavy tanks lead targets and take two hits. Starting with wave two, one tank in each group is a faster, one-hit scout. Helicopters circle and seek open firing lanes. Cut behind buildings and cars to break sight. Tanks share contacts and get a fresh fix after four seconds out of sight. Some aim to intercept the jeep at a crossing while others close in on its last position. A tank broadside to your shot can surge forward or reverse to dodge. It needs room to maneuver and a few seconds to recover, so follow up quickly. At most six enemy rounds can be in flight.

A hit shows the direction of fire and shoves the jeep. Off-center hits can turn it. The 300 ms armor flash absorbs further shots in the same volley. Chain kills within eight seconds for up to 4× points. Taking damage breaks the streak.

Cars and wrecks move under impacts. Their rotated bodies continue to block shells. Tires and tracks follow curbs, rubble and crater bowls, with level approaches to the workshops and alleys. Listen for tire squeal on pavement and look for dust on loose ground.

| Wave | Tanks including scouts | Helicopters |
| --- | ---: | ---: |
| 1 | 2 | 0 |
| 2 | 3 | 1 |
| 3 | 3 | 2 |
| 4 | 4 | 2 |
| 5 | 4 | 3 |

Each assault ends once incoming enemies and live enemy shells have cleared. A fatal final exchange counts as a defeat. Use each eight-second resupply break to reposition or service the jeep. Pausing freezes the countdown. The last kill plays out before a five-burst salute and the Defender of Sector 04 medal. **District secured** shows score, remaining armor and elapsed play time. **Play again** resets the district, traffic and upgrades. Arcade shares the graphics preference with The Crossing and leaves its checkpoints and Studio drafts alone.

Both missions freeze combat, score and elapsed play time at victory. The [finale](../src/games/urbanFire/finale.ts) animates a snapshot on a separate clock. Reduced motion keeps the camera still and skips fireworks and ferry movement.

## Verification

[District](../src/games/urbanFire/arcade/district.ts) adapts the city plan for workshops, traffic and ground contacts. [Battle](../src/games/urbanFire/arcade/battle.ts) steps the assault at 60 Hz. [Session](../src/games/urbanFire/arcade/session.ts) connects input, sound and the shared WebGL renderer. Run `node --test tests/urbanFire*.test.mjs` for the simulation suite. [Arcade regressions](../tests/urbanFireArcade.test.mjs) cover alley clearance, garage access and interruption, visible mechanics, truck movement, upgrades, opening crossfire, a two-kill drive and offscreen helicopter arrivals.

Run `npm run test:browser -- tests/browser/urbanFire.spec.mjs tests/browser/urbanFireMission.dev.spec.mjs` for keyboard and controller input, parachute timing, service, camera coverage, graphics recovery, pause, victory and restart. The five-wave browser test uses controlled encounters to verify transitions. Difficulty against the mixed forces needs ordinary play. The original supply and Canvas module tests cover historical code only.

`npm run benchmark:urban-fire -- <report.json>` benchmarks the unmodified opening-wave production adapter. Set `BENCHMARK_PORT` to select an isolated local preview port. Set `BENCHMARK_SCENARIO=mixed` to use a controlled four-tank/three-helicopter deployment with 99 starting armor, so the production adapter remains in combat for the entire measurement window. AI, movement, contacts, shots and rendering retain normal behavior. Set `BENCHMARK_REF` to a Git revision to load that revision's Urban Fire source during the temporary benchmark build, allowing paired comparisons without changing the working checkout. `BENCHMARK_GPU=1` requires confirmed hardware Canvas and compositing; `BENCHMARK_BROWSER=msedge` selects Edge. Keep profiling separate from timing runs, and use the same viewport, sample count and episode count for comparisons. Reusing `BENCHMARK_BUILD` requires a build produced with the same revision and scenario.

### Historical Canvas measurements from December 17, 2026

Profiling showed that drawing a scaled city behind an unmoving jeep still cost work every frame. The third frame at an identical camera center and scale now stores that exact view, up to 16 MiB. Moving and resizing invalidate the view immediately. The game keeps tracks, smoke, cars, supplies and combat live. The city itself is opaque and reused across effect restarts. Visibility queries reject distant cover before dividing and avoid constructing temporary arrays for each rectangle.

For a paired production run, set `BENCHMARK_SCENARIO=mixed`, `BENCHMARK_WARMUP=450` and `BENCHMARK_FRAMES=300`. Use `BENCHMARK_REF=259b0dd9` for the baseline and omit it for the working tree. The table shows medians across three fresh deployments on an Apple M5 Pro with headless Chromium 153, software Canvas, 1280 × 800 and DPR 1. Each deployment ended the sample with seven hostiles. The drive ends against cover, so this workload includes stationary combat. It does not measure continuous driving or hardware GPU performance.

| Measurement | [Before](performance/2026-12-17-urban-mixed-before.json) | [After](performance/2026-12-17-urban-mixed-after.json) |
| --- | ---: | ---: |
| Mean callback work | 4.37 ms | 3.12 ms |
| 95th percentile callback work | 5.2 ms | 4.6 ms |
| 95th percentile frame interval | 16.7 ms | 16.8 ms |

Other work was running on this machine. An earlier pair with the same workload measured 3.54 → 2.65 ms mean work and 3.9 → 3.7 ms at the 95th percentile. The browser stayed near 60 Hz in both comparisons.

A separate Node 24 check alternated the two navigators over 21 measured iterations after three warmups. Each iteration built the graph using `createStaticCityWalls()` and routed all 14 entrances to all four patrol goals. All 56 paths matched point for point. Median graph setup fell from 7.71 to 3.78 ms and the complete batch of queries from 13.90 to 9.87 ms.

### Historical Canvas measurements from September 30, 2026

The September 30, 2026 paired measurements used headless Edge 154 with verified Adreno hardware Canvas/compositing, a 1,280 × 800 viewport at DPR 1, and three fresh episodes of 600 sampled game callbacks. The mixed scenario first warmed up for 600 callbacks. The table reports the median of the three episode p95 values. These are local measurements, rather than frame-rate guarantees for other devices; the mixed runs also took place while the playable development preview was available.

| Scenario | Callback work before → after | Frame interval before → after | Reports |
| --- | --- | --- | --- |
| Opening, two tanks | 7.7 → 5.0 ms (35% less) | 33.4 → 17.1 ms | [Before](performance/2026-09-30-urban-opening-before.json), [after](performance/2026-09-30-urban-opening-after.json) |
| Warmed mixed, seven enemies | 13.1 → 8.4 ms (36% less) | 41.5 → 33.5 ms | [Before](performance/2026-09-30-urban-mixed-before.json), [after](performance/2026-09-30-urban-mixed-after.json) |
