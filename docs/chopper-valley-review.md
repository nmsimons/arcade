# Chopper Valley play review

Judge the [game brief](chopper-valley-feel.md) in the same camera and with the same controls people use to play. The chopper is the quality reference. The question for every change is whether the next few seconds feel good enough to repeat for their own sake.

## One continuous pass

1. Start at Riverside. Leave the cockpit, collect the red medical bag beside the landing circle, take it to the rust-coloured pickup and stow it through the tailgate. Go round to the cab, drive, brake, park and get out. Recover the same bag, load it through the rear slider, board, lift off and land. Retrieve it and set it down on a clear patch. Reverse the trip. Watch it once at full speed with sound.
2. Repeat the weakest transition. Approach from the other side, come in too fast, pause, hold a button across the change of control, or try a blocked exit. Move the camera into an inconvenient position. Check that the pilot can recover without restarting.
3. Identify the first visible or audible thing that spoils the trip. Keep the exact inputs, view and frame cost. Change one thing. Play back those inputs, then try the whole trip again. Keep a fix only if it helps the trip and preserves the helicopter, performance and other ways through. Remove unnecessary cues or geometry.
4. Record what changed, what failed and the next trip below. Run the next trip immediately. Keep control tests, staged views, measurements and human play impressions distinct.

## Trips to keep in rotation

| Trip | What earns a pass | Current evidence and open work |
| --- | --- | --- |
| Apron to altitude and back | Both skids settle, the seat and step carry the pilot’s weight, empty and loaded hover differ, overhead and Follow return smoothly. | Scripted takeoff, landing, reboarding and load tests. Watch the cyclic response while lowering collective on a real controller. |
| Run, scramble, recover | Boots hold through a reversal. You can predict the reachable ledge, miss a catch and try again. | Existing rail, ladder, rope, ledge and jump tests. Repeat on broken ground with a low camera. |
| Hand to vehicle | One bag throughout. The hand, handle, sill and door agree. No duplicate occupant or unintended jump. | Pickup, aircraft and ground transfers work in free play. Check alignment on slopes and with passengers. |
| Drive the bridge | Both axles follow the grade, tyres turn and stop, traffic yields, sound changes on timber. Brake, reverse, leave either side and return to the same truck. | One pickup at Riverside. Ordinary input trip on the apron and a staged bridge crossing with traffic. Check sharp steering and blind bends in play. |
| Valley to street | The bank, road shoulder and building entrance read in flight and at walking height. Keep the pilot visible behind the truck, cabin and wall. | Rendered occlusion checks. Follow the new path to the cabin at Gorge Bend. Try the same approach on a town street with traffic. |
| Inside and back | Walk in as someone comes out, yield, climb stairs, leave by a second door. The roof stays solid for a helicopter. | Live Wattle entrances, furnished floors and stairs. Crew visit cabins and the airfield hangar. Check more crowded doorways and a sustained walk through several storeys. |
| Work with a person or animal | A person can join the pilot, travel and stay where delivered. The herd responds to position and settles when the pilot backs off. | One stationary worker can board in the original valley. Check how they approach on uneven ground. Watch how the herd settles after a low pass. |
| Skim a ridge | Keep the aircraft and terrain visible through a descending turn. Rotor contact still matters. | Sweep both shoulders at speed, ease off the cyclic and reverse the turn. Check Wattle near (−3984, 4080) and (−3552, 3360) where the view used to break up. |

## Evidence

Run from the Arcade checkout. Use a fresh output directory for each comparison.

```sh
node --test tests/chopperValley*.test.mjs
node scripts/benchmark-chopper-valley.mjs
node scripts/review-chopper-valley.mjs
CHOPPER_VALLEY_REVIEW=1 npx playwright test chopperValley --workers=1 --output="$(mktemp -d)"
```

The [trip checks](../tests/browser/chopperValleySupplies.spec.mjs) use the app with keyboard and simulated gamepad inputs and save frames when CHOPPER_VALLEY_REVIEW is set. The [visibility check](../tests/browser/chopperValleyVisibility.dev.spec.mjs) uses placed viewpoints and rendered pixels. The benchmark measures warm WebGL batches including readback. The real-time script counts WebGL world colour passes and reports the 99th percentile gap between draws. Its missed intervals are an estimate at 60 Hz. Screen presentation and input latency need separate checks. Keep display density, pixel size, viewport and machine fixed. Check both valleys, low and high flight, standard and Retina displays. Always leave subjective controller feel open until someone plays it.

## Current pass

- An interaction on the normal return run could grab the bag by accident. Moved it clear of the run. A second replay exposed a moving slider with two occupied hands. The pilot now reaches for the handle while supporting the bag.
- The pilot disappeared behind the ambulance, hotel, trees and pickup. A trial cut holes in the scenery. Replaced it with a translucent view of the hidden part of the pilot. On foot this adds two draws using the same pose. Distant scenery haze now follows the person.
- The first parking spot interfered with a tail-first landing. Moved the pickup to the approach road. Checked held throttle, both steps, a moving exit attempt, reverse, parking and a second entry.
- The bare bridge ramp interrupted the wheel tracks and hid its edges. Continued the road surface up the grade, added timber edges and checked the crossing with an oncoming log truck.
- The pad runner followed a fixed clock through the pickup. Staff now plant their feet, brake for a crossing and turn back at a parked obstruction. A run-and-jump regression exposed someone braking in the pilot’s path. Check whether the worker is already clearing the crossing before asking them to stop.
- A quarter metre of roof clearance blocked every ground entrance. The walking surface now changes at pedestrian doors. Five attendants initially waited on the back doormat. They now wait beside it. The [live building checks](../tests/chopperValleyLiveRooms.test.mjs) stage approaches at both ends of 65 placements, try stair flights in both directions and test a continuous cabin trip. They stage each landing separately in taller buildings.
- The first Gorge Bend run gave the pilot a straight line of dirt ending in grass. Follow the worn track from the clearing to the back of the cabin, through the room and out to the Gorge walk. The side path lets you bypass the cabin. Keep the landing ground clear.
- The first cutaway lost the whole roof in one frame. The occupied building now fades over the room in about a third of a second. Turn back midway and the same roof fades in. The surrounding tile stays resident. The helicopter always sees the roof as a solid surface.

### Measured in this pass

Headless Chromium with Metal on an Apple M5 Pro, 1140 × 680 CSS pixels. Standard density used a 570 × 340 world buffer. At double density the world buffer was 1140 × 680. Neither changed size during the run. The 18 real-time samples recorded 2,989 world draws at about 60 per second. Per-scene medians were near 16.7 ms. The largest per-scene 99th percentile was 17.9 ms. No interval triggered the missed-frame estimate. These short runs measure browser draw cadence with simulated controls.

All twelve original flight views retained their draw counts. Six views submitted more triangles, at most 1,804 additional triangles. The Riverside start changed from 53,791 to 55,595 triangles with 25 draws. The warm batch time there moved from 0.66 to 0.82 ms per render. The new loaded crossing submitted 52,956 triangles and 22 draws at 0.58 ms per render. Other work in the shared checkout and variation between runs limit attribution.

### Ridge and ground movement pass

- A turn beside a steep face exposed black gaps in Wattle. Terrain streaming now follows the visible slope across diagonal tile boundaries. Follow eases higher when the hill behind the aircraft would block the view. The [ridge views](../tests/browser/chopperValleyRidgeFlight.dev.spec.mjs) exercise 144 angles. A wider local sweep covered 3,456 views across both valleys at 7 and 14 metres of clearance. No missing aircraft or black gaps appeared. The [contact checks](../tests/chopperValleyRidgeFlight.test.mjs) cover flying into and away from the ridge and matching grass and rock across tile edges.
- At 14 m/s with 70% collective and 75% forward cyclic, the empty aircraft went from climbing at 0.89 m/s to descending at 2.23 m/s after two seconds. Repeat the [dive and recovery](../tests/chopperValleyDive.test.mjs) loaded.
- Checked both sides of the pickup. The driver is visible through the glass and uses the running board. Stair foot targets follow the individual treads while the camera tracks the incline. The Riverside to East Field simulation carried the same worker through boarding and drop-off.
- On the same machine, 18 short runs averaged about 60 world draws per second. The largest per-scene 99th percentile gap was 18.0 ms with no estimated missed intervals. Riverside submitted 55,965 triangles in 25 draws at 0.84 ms per warm render.

### Wide flight and terrain visibility

The low sweeps above checked for black gaps and a visible aircraft. They missed a second defect. With the wide camera at cruise speed, forest and grass covered the front of the eastern peaks. Almost the entire lower half of the view could be wrong while every pixel was filled.

- Fly west from (663, 272) at 102 m above datum and 35 m/s. Follow the snow and rock south of the aircraft as the camera pulls back. The [wide cruise check](../tests/browser/chopperValleyRidgeFlight.dev.spec.mjs) tracks two patches of rock across five frames of flight. One patch had zero visible rock before the repair. All ten samples now exceed 80% coverage.
- Terrain and trees now use their actual depths. The chase camera scans behind the tail up to 512 m and eases up to clear the skyline. During a fast pan only the aircraft gets temporary visibility priority. Fly north from South muster at 7 m clearance to check the summit 233 m behind the aircraft. Reverse and let the camera lower again.
- At high altitude the creek exposed a thin gap beyond the flight boundary. Both ends now meet the distant ground. Across 6,048 rendered views, including wide cruise and ceiling approaches, the sweeps found no blank pixels or missing aircraft. Keep checking peak silhouettes separately.
- Fly south parallel to the eastern ridge from (690, −415) at 105 m above datum and 35 m/s. Watch the helicopter against a fixed point on the screen as the valley passes underneath. The [22-second flight check](../tests/chopperValleyCamera.test.mjs) measures vertical motion, pitch and zoom. In Wide at 1140 × 680 the vertical range fell from 115 to 19 pixels. The camera now smooths short rises at speed, checks for obstructions within 6 m of the centre line and pivots around the aircraft. Repeat while braking into a hover to check that the zoom settles. The instrument should respond immediately to each change in clearance.

### Riverside driving, ground materials and cabin lighting

- Start in the original valley. Take the rust pickup along the apron, turn left onto the main gravel road and keep right across the timber bridge. Accelerate into the first two bends. Check the two worn lanes against the narrow mill spur. Brake with two tyres on the verge, reverse onto gravel and listen for the change on the deck. A staged 16-second drive met the timber lorry and followed the bends at about 45 km/h before stopping.
- Drive east past the landing circle and follow the gravel onto the sealed road into town. Two cars shuttle between the East Field and town turnarounds. Check each end from a parked position, then pull in behind one. The [road tests](../tests/chopperValleyRoads.test.mjs) cover both outside tyre paths, the following driver's view around a bend, and opposite lanes on the bridge. Traffic follows fixed circuits and queues behind a blocked lane.
- Follow the bus east past the shops. With steady throttle the pickup should settle behind it, wait for the pedestrian at the zebra crossing (334.3, 121) and pull away again. Repeat with a short approach to check that the pedestrian waits at the kerb. The [traffic checks](../tests/chopperValleyTraffic.test.mjs) also compare every sampled bus position with every opposing sedan position on the town circuit.
- On level ground, release the throttle at 45 km/h. Coasting to rest now takes 31.25 m in 5.58 s, down from 121.51 m in 23.3 s. Compare a square hit on the apron rail with a glancing one. Watch for suspension compression and rebound on the first and rotation with continued motion along the fence on the second. Other drivers recover from the skid and steer back towards their routes.
- Turn the camera towards the ridge on the dam approach and step out of the cab. The original valley limits how far foreground slopes project over the pilot and pickup. Check both zoom levels for a clear silhouette and any distracting flattening at the bottom of the view. The [road view check](../tests/browser/chopperValleyRoadView.dev.spec.mjs) covers 24 combinations of approach, angle and zoom.
- Compare the apron on foot, the bridge in the pickup and the farms in flight. Small grass strokes and gravel marks should stay attached to the ground and fade at distance. Look for continuous wheel tracks at the bridge, clean paint on the pad and distinct meadow, granite and snow shapes at altitude. Repeat in Wattle over Mill Bridge, Gorge Road and Hut trail.
- Walk around the parked aircraft at Riverside. Face the sliding door with the nose pointing right. The [WebGL check](../tests/browser/chopperValleyShading.dev.spec.mjs) samples the ivory below the windows at 12 rotor angles. The old rail shadow darkened the strip at all 12. The moving blades now fade into the sweep and only the fixed assembly casts a shadow at speed. Check the hub, skid contact and blade tips from overhead too.
- Look along the raised orange housing and the pickup bed rails at an angle. Check for repeating teeth, then walk past a crew member and pull back slowly. The 1024 × 1024 shadow map covers ten metres around the player and blends into the landscape map over the outer metre. It fades out between 14 and 8 world pixels per metre. Two consecutive one-second windows below 35 fps release it until restart. The [slow-frame check](../tests/browser/chopperValleyPixels.spec.mjs) counts the shadow passes across pause and restart.
- At 570 × 340 on an M5 Pro the extra vehicles and road work brought town cruise from 216,783 triangles in 47 draws to 224,563 in 48. The loaded crossing went from 58,640 to 63,495 triangles in 21 draws. With the same traffic and models, switching ground materials left geometry counts unchanged and added a 512 × 512 RGBA tile with mipmaps. Across two runs each, median batch times including readback at the crossing were 0.76 and 0.78 ms before the material change and 0.78 and 0.72 ms after. Repeat with a real controller for steering feel and frame pacing.

### Momentum, sound and visibility at distance

- On the hospital road, catch the eastbound sedan, then try a side strike. Watch both vehicles until the tyres regain grip. In the staged rear impact the sedan went from 7 to 12.9 m/s and the pickup kept rolling at 11.6 m/s. Repeat head-on against the bus and keep the throttle down through the rebound. The [contact checks](../tests/chopperValleyMomentum.test.mjs) cover momentum transfer, rotation, recovery and breakaway under a hard impact.
- Nudge the parked saloon outside the bakery, then strike it squarely and off centre. A light tap rocks the body. A hard hit should move the car, carry the doors and shadow with it and leave the original bay clear. Back away and walk through the empty space. Repeat at the coach depot and push the rust car into the cream wagon outside the shops. In matching 10 m/s rear approaches the saloon slid 4.29 m and the coach 0.33 m.
- Normal flight uses a 22° vertical field of view. Approach the timber bridge, orbit Main Street and switch into overhead above a landing pad with R3 or O. The far edge should recede in flight. As the camera rises, the projection eases to orthographic so a rooftop and its footprint align even near the screen edge. Toggle again halfway through and check for a smooth reversal. Repeat the ridge turns in both valleys and check the lower corners for gaps. With the new lens at 570 × 340, town cruise took 241,102 triangles in 54 draws and the loaded crossing took 66,209 in 28. Median benchmark batches with readback took 0.84 and 0.76 ms on the M5 Pro.
- Listen at a fixed volume from the apron across the timber bridge. Follow the exhaust through the first shift, lift off, then brake. Check that the passing timber lorry, gravel and deck are distinct and that the tyres quieten at rest. Compare a glancing rail scrape with a square metal hit.
- Pull back over the farms and town, then return to street level. The [distance check](../tests/browser/chopperValleyDistance.dev.spec.mjs) compares pixels with and without a worker, bird, cow and car at 13 zoom settings and six camera placements each. At 570 × 340 the 17 benchmark views kept their draw counts across the earlier material and silhouette pass. Town cruise went from 224,563 to 216,663 triangles in 48 draws and the loaded crossing from 63,495 to 60,271 in 21.

### On foot, on the ladder and under the skid

- Fly from Riverside. Press RB or H to engage auto-hover over the H, then Y or E to deploy the pilot line. Watch the trailing sole on the tread, the guide hand and the brake hand as the line takes the load. Stop midway, reverse, land with the stick held down, walk away, then come back and board. Repeat at Wattle on a high pad. Try the 25 m limit from 45 m, release with B or Q and steer the parachute. Repeat without auto-hover and check that the moving aircraft takes the rope with it. [Controller playthrough](../tests/browser/chopperValleyPilot.spec.mjs) and [clearance checks](../tests/chopperValleyClimbing.test.mjs).
- Land at Mill roof and head for the yellow tips beside the loading bay. Watch the roof transfer from the side, descend, stop and reverse. Approach the ladder at the hardware shop from the delivery lane. Check that the pallets leave room to run up. Repeat at the hotel. Look for a stationary glove and a loaded boot, a gap through the parapet and a clear view back down.
- Leave the aircraft, tap A beside the door and hold it on the next jump. Try the rail on a run and turn around on landing. Look for an immediate push, different arcs, steady head direction in the air and the next footfall carrying the same speed.

### Free look, catches and changes of support

- In a steady hover hold LT or L2. Pan with the right stick, look ahead and then down. Release the trigger while the stick is still over. Heading and collective should hold while the camera comes home. Centre the stick, then yaw. Try it over the ridge, in overhead view and while getting out. See the [controller replay](../tests/browser/chopperValley.spec.mjs) and [camera transitions](../tests/chopperValleyCamera.test.mjs).
- Run from (−35.86, 48.83) toward the striped awning. Jump and let go of the controls as the hands catch. Watch the shoulders take the impact and the boots swing through. Wait four seconds, move sideways, then climb or drop. At the apron case, one boot should find the wall. The [rig checks](../tests/chopperValleyFootwork.test.mjs) measure the palms, hips and both boots in world space.
- Park the pickup beside the near slider at Riverside. Invite the worker in orange, cross their path and stop. Step away again. They should walk around the nose and reach the other handle before the slider opens. The [passenger checks](../tests/chopperValleyPassenger.test.mjs) cover a long wait, the approach and both latches. In a staged sweep of 1,824 headings and parking positions every accepted route reached the step.
- Reverse diagonally onto the timber bridge approach, brake and get out uphill. Watch the driver check behind, return to the wheel and straighten as they step down. Walk around the back. Load the kit, drive across both ramps and unload. The [pickup checks](../tests/chopperValleyPickup.test.mjs) measure the cab diagonals and the position of the kit in the bed. Look for a boot dragging or a door opening into passing traffic.
- At Gorge Bend, walk behind the cabin, orbit the pilot and enter as the attendant comes out. Stand on the roof and repeat the orbit. Only an obstructed pilot should cause a reveal. Carry the kit up a Wattle staircase and reverse on a tread. The [room checks](../tests/chopperValleyLiveRooms.test.mjs) cover these separately. The attendant stays on the ground floor.

## Remaining checks

- Try a low diving turn with a physical controller. Watch for the camera lifting too early or staying high after the ridge clears. Check whether the collective gives enough room to arrest the descent.
- When crew use upper floors, carry the kit upstairs with someone coming down. Check the handle against the jamb, foot placement during a reversal and the camera as it crosses the landing.
