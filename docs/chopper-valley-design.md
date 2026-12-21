# Chopper Valley

*Fly the valley. Bring people home.*

## The game

You’re a working chopper pilot in a mountain valley. Taxi tourists over a saddle, look for a stranded hiker, carry someone to safety, fight a grass fire and coax cattle through a gate. It’s civilian work, with rescue gear and no weapons. The chopper is the heart of it, and you’re still the pilot when you step out.

Spot a coat halfway down a bluff. From the air, pick a patch of grass big enough for the rotors and look for a way down. On the ground, walk to the lip, find a foothold, scramble down and help the person back up. Where you put the skids matters all the way to the cabin door. On another trip you might drive up a service road, go inside a shed for supplies and load them onto the chopper yourself.

**The valley should be as good up close as it is from the sky.** A road you can follow from the air should be a pleasure to drive. A bank should show where the skids can settle as you hover, and where a boot can find purchase when you step out. Keep the building count low. Give the pilot and NPCs the same freedom to walk in, move between rooms and come back outside. A roof you recognise from the air should lead to a door you can find on foot and a room worth entering.

**Less detail, more attention to detail.** Every detail has a clear job. Strip anything unnecessary. This applies to the whole game, from a mountain silhouette to a controller response. Keep shapes clean, without outlines. Judge the [simpler version in play](chopper-valley-feel.md#what-earns-its-place) before adding anything back.

**The chopper sets the standard.** Keep the coupled flight, the angled 3D view and Urban Fire’s simple shapes, colour and light. Take L.A.B.’s care with gesture, weight and contact into everything the pilot touches. A boot grips wet boards, a hand takes the weight of a pack, the truck settles on its springs, a door opens for someone and shuts behind them. You should want to do the trip again with no score or story attached.

**Current priority — mechanics, assets, rendering and controls.** Follow the [development plan](chopper-valley-feel.md#the-plan). Test the [environment at every scale](chopper-valley-feel.md#the-environment-is-part-of-the-controls) and [measure performance](chopper-valley-feel.md#rendering-and-performance-at-every-scale) through the transitions. Use both prototype valleys for experiments. Leave map size, geography, missions and narrative open. The mill call and job designs below are future sketches.

## Play the prototype

Open [Chopper Valley](/chopper-valley) to choose between Riverside and [Wattle Valley](chopper-valley-wattle.md). Pick a starting site on either map, then select **Start flight**. Each valley has its own direct flight link, [Riverside](/chopper-valley/riverside) and [Wattle Valley](/chopper-valley/wattle). Reset returns you to the chosen site. **Choose valley and starting site** in the pause menu opens both maps again. See the [play review](chopper-valley-review.md) for trips on foot, by road and in the air.

Both valleys start with the engine off. From the pilot’s seat, hold **LB / L1** or **I** until the turbine catches, then release. When the blades reach 52% idle, tap the same button to bring them up to flight speed. Use **RT / R2** or **W** to lift off.

To shut down, land, come to a stop and lower collective fully. Hold **LB / L1** or **I** through idle until the fuel cuts off. You can step out while the blades coast to a stop. A short tap leaves the engine idling for a quick departure.

**Leaving the controls.** If you step out on the ground at flight RPM, a warning gives you a few seconds to climb back in. Left alone, the collective creeps up, the chopper starts to turn and a gust can lift it off the pad. Catching a skid while banked can roll it over. Wind brings the onset forward. Selecting idle first prevents this in the game.

**Fuel.** The 240 L tank lasts about 15 minutes at full collective or 24 minutes in an empty hover. The engine also burns fuel at idle and during auto-hover. The gauge turns amber at 60 L and red at 24 L. Hold **B / ○** or **F** in flight to check the bearing to Riverside or Wattle Airfield. Release to restore the selected destination.

**Refuelling.** Land on the home pad, shut down and step out. At the striped tank northwest of the pad, press **A / ×** or **E** to take the nozzle. Walk the hose to the small brass filler just behind the left sliding door. Press the same button to connect. The interlock requires a complete rotor stop. The pump clicks off when the tank is full. Press again to disconnect whenever you like, then walk back and return the nozzle before boarding.

**Practise autorotation.** Try it from a steady hover about 35 m over the pad. Hold **LB / L1** or **I** in flight for two seconds. Release during the countdown to cancel. Cutting fuel disengages auto-hover and leaves the remaining fuel in the tank. Running dry also cuts power.

Release **RT / R2** or hold **S** to lower collective and keep the rotor turning as you descend. Steer towards the pad. When the flare cue appears, squeeze **RT / R2** or hold **W** to spend rotor speed slowing the descent. The keyboard cue comes earlier to allow for the slower rise in collective. Check the landing rate and drift, then let the blades stop before restarting.

Try the [building walkthrough](chopper-valley-buildings.md#walk-through-a-building) at `/dev/chopper-valley/?inside#chalet`. Walk in with WASD and start **NPC tour** to watch a crew member enter independently. Wattle and the cottages above Riverside’s dam use these plans in live play. The rest of Riverside keeps its original buildings.

Fly with **left stick for cyclic**, **right stick left and right for pedals** and **RT / R2 for collective**. Push the right stick forward to see farther ahead or pull it back to look down. Release the stick to keep that angle through climbs and speed changes. Each flight starts at 35°. Use **Tilt preset** in the pause menu to switch between 35° and 45°. The camera settles behind the chopper as you pick up speed. Click the right stick **(R3)** or press **O** to ease into a straight-down view. Press again to return. Squeeze halfway for a gentle empty takeoff, or about three quarters with three passengers. Ease off slightly to descend. Releasing the trigger completely sets collective to zero, even with passengers. After pausing, release the controls and squeeze back to the previous setting to take over. Hold **LT / L2** and move the right stick to look around.

Hold **X / □** and tap **Y / △**, or press **M**, to cycle through the landing sites and the unmarked setting. Try lifting off, turning over the creek and landing on the mill. Check the touchdown speed and drift. Repeat with a west wind or a full cabin.

Park and lower collective. Press **Y / △** or **E** to step out. Ease the left stick from a walk into a run, use the right stick to look around, then let Follow ease in behind you. Hold **LT / L2** on the ground to stop and look around in first person with the right stick. Release the trigger to return to the outside camera and move again. On keyboard use WASD or arrows and hold Shift to run. Approach either clear cabin door and press the same button to board.

In either valley, press **RB / R1** or **H** in flight to toggle **Auto-hover**. You can also click the button beside Pause. First hold a controlled hover for 0.35 seconds. Keep ground speed at or below 1 m/s, climb or descent within 0.6 m/s and bank and pitch within 10°. Steady the cyclic, collective and pedals until the button lights up. An early press gives a hint and leaves you in control. Once engaged, it holds altitude and heading while making small banking corrections around the hover point. A west wind makes it work a little harder. Press again to resume manual flight. Release the controls, then squeeze RT back to the current collective.

Press **Y / △** or **E** in flight to rappel. You can do this at any height. Without auto-hover the helicopter keeps moving and the collective eases down as you leave the controls. The line goes with the helicopter. If it crashes while you’re outside, you can keep playing as the pilot.

Pull the left stick down or hold **S** to descend. Centre the stick or release the key to brake. Push up or hold **W** to climb back into the cabin. Auto-hover stays on until you switch it off. If the line reaches a clear landing spot, walk away and return to it with **Y / △** or **E** to clip back in.

**The line runs out at 25 m.** You can hang there, climb back up or press **B / ○** or **Q** to let go. The parachute opens automatically for drops over 5 m. Steer with the left stick or WASD. The lines stretch, the canopy fills and the pilot pulls both toggles to slow down just above the ground. You can walk away while the canopy folds behind you. If the line ends above the ground, you can’t reach it to climb back up.

On foot **A / ×** or **Space** jumps. Hold for more height. Run at the low rail by the pickup and jump to vault it. On the original map, land at Mill roof and look for the gold rail tips beside the loading bay. Press **A / ×** or **E** to take the ladder, then move up or down. Try stopping between rungs, reversing and stepping back onto the roof. Jump to push off or use **B / ○** or **Q** to drop.

At [Lake shore](/chopper-valley/riverside?start=lake-shore), step out and walk down the gravel beach in front of the helicopter. The boots follow the lake bed and the water slows each stride. At about a metre deep the pilot pushes off into breaststroke. Use the movement stick or WASD to steer, release to tread water, or tap **A / ×** or **Space** for an extra kick. Swim into the end of a dock and keep pressing towards the planks to climb out.

Use **E** or **A / ×** beside the red medical bag. Take it to either rear slider, stow it, board and lift off. The hover mark changes with the load. After landing, stand a step aft of the cockpit to unload. Use the same button to set it down on clear ground.

The rust-coloured pickup beside Riverside carries the same bag. Stow it at the tailgate and board at either cab door. Steer with **left stick** or **A / D**, drive and reverse with **RT / LT** or **W / S**, brake with **B** or **Space**. The pickup camera stays at 15° for a long view up the road. Move the right stick sideways to orbit. Vertical stick movement has no effect while driving. Stop before getting out. Return to the tailgate for the bag.

The pickup keeps full steering lock up to 100 km/h. Use small inputs to hold a line. Hold the throttle and throw the stick hard over to swing the tail out. Steer into the slide to catch it, or hold opposite lock to flick the tail the other way.

Reserve the orange body, cream roof and open timber tray for the pilot. A hard slide leaves paired marks at the rear tyres, dark on tarmac and earthy on gravel, with a little smoke as the tyres slip. At driving height, follow the worn tracks through bends. The main ruts continue past side roads while joining tracks feather into the shared gravel. As the helicopter climbs, let the finer stones and ruts recede.

At [Wattle Airfield](/chopper-valley/wattle), go around the nose and cross the apron to the small door beside the hangar shutter. Walk straight in. At [Gorge Bend](/chopper-valley/wattle?start=gorge), cross the clearing south of the pad, enter the cabin and walk out the other side. In a multi-storey building, approach the staircase from the lower landing and walk up. Turn back at any point.

![A civilian helicopter lowering a basket to a hiker beside a rocky river](images/chopper-valley-concept.webp)

*River pickup, an [art study](images/bac-concept-prompts.md#chopper-valley) with instruments hidden. The shadow falls downstream. The ripples show where the aircraft actually hovers.*

The following sections mix flight tuning targets with proposals for later playtests. The cargo hook, rescue basket and calls are future work.

## A call from the mill

> “Kit's somewhere below the washout. Red tin roof. Says she can hear the mill.”

You know two red roofs. You flew the millwright out to one this morning. That's a loose sheet of tin flashing on the mill. Further down the creek, a yellow coat waves from the other roof. The radio crackles. “That's you! I can see you now.”

Kit's on the pump house beside a rescue basket wedged between the vent and the broken gutter. You turn the nose upstream. The helicopter is still sliding towards the gutter. A tap on a bumper sends the hook down. The first pass puts it over water. Reel it up past the lip. Watch the little circle sweep back across the roof as the cable swings under you. Tap to lower it again.

The hook catches the basket's lifting eye. Two clicks. Kit clips in and raises a hand. Tap again. As the line takes her weight the machine settles and the rotor beat thickens. The basket comes up to the door. A sliding latch, then a small voice in your headset. “Can we go round by the bridge?”

At the clinic the skids settle beside a waiting stretcher. The crew rolls it inside. Next time you pass the pump house, the yellow coat is gone.

## The pilot's hands

| Action | Controller | Keyboard |
| --- | --- | --- |
| On the ground, hold to start or shut down, tap to switch between idle and flight speed | LB / L1 | I |
| Cut fuel in flight for autorotation | Hold LB / L1 for 2 s | Hold I for 2 s |
| Find the fuel base in flight | Hold B / ○ | Hold F |
| Take nozzle, connect, disconnect or return nozzle on foot | A / × | E |
| Raise / lower collective | Squeeze / ease off RT or R2 | W / S |
| Cyclic, relative to the nose | Left stick | Arrow keys |
| Left / right pedal | Right stick left / right | A / D |
| Look ahead / down in flight | Right stick forward / back | — |
| Enter or exit a vehicle | Y / △ | E |
| Toggle overhead view | Click right stick (R3) | O |
| Toggle auto-hover | RB / R1 | H |
| Free look in flight / first person on foot | Hold LT / L2 and move right stick | — |
| Deploy or rejoin pilot line | Y / △ | E |
| Descend / climb | Left stick down / up | S / W |
| Let go | B / ○ | Q |
| Jump on foot | A / × | Space |
| Chart / next pad | Hold X / □, tap Y / △ to cycle | C / M |
| Pause, read call or inspect map | Menu / Options | P or Esc |
| Choose / confirm / back in menus | Stick or D-pad · A / × · B / ○ | Arrows · Enter · Esc |

**Left thumb tilts the disc.** Up tips towards the nose, right towards the right skid. In a hover, bank right to slide along the hangar doors. Flying forward, the same bank takes the nose around a right-hand bend. Backing up, the tail leads around the bend and the nose swings left. Centre returns the disc towards neutral with a short lag. The aircraft keeps its momentum.

**Keep steering through a descent.** At zero collective the spinning rotor still lets you change course, slide towards a clearing or brake with back cyclic. Give the stick an immediate response that grows as the descent builds. Blend into normal powered flight as collective comes back. The player still needs collective to arrest the descent.

**Right thumb turns the nose.** Move the stick left or right to apply pedal pressure. Centre releases the pedals. The right index finger controls collective independently, with fine adjustment around hover.

**Keyboard.** Inputs ramp smoothly to full travel. Releasing W or S freezes the lever immediately so taps give fine corrections.

Follow [Bring a Controller conventions](../README.md#controls) for menus, focus loss and controller disconnect. Pause the world and sound, retain lever and winch state, require neutral controls before resuming. Rotate the minimap, drift arrow and pad finder with the view. Keep the labels upright.

## What the aircraft owes the player

Run a fixed 60 Hz simulation with a rigid fuselage, angular inertia, gravity, air-relative drag and thrust acting through the rotor head. Let the disc tilt and the body follow. Banking diverts lift sideways. Adding collective increases rotor load and reaction torque. Pedals change tail thrust, producing yaw and a little side drift. A governed rotor recovers speed with a lag and has finite power. Indicate the limit on the lever strip. More lever at the limit should sound strained and yield little extra lift.

**Cruise reference.** Full forward cyclic and full collective should settle into level flight at 35 m/s through the air below the ceiling with either cabin load. Keep the original handling through 12 m/s. Wind changes the ground speed shown on the instrument panel. The nose stays down. Easing back on the cyclic restores climb, easing off the trigger starts a descent. Let changes in vertical speed settle gradually without locking to an altitude.

**Banked turns.** Blend in yaw from lateral rotor thrust between 2 and 8 m/s of forward or backward travel over the ground. Sideways speed alone never starts a turn. Trim most of the engine torque as the turn coordination comes in so opposite banks feel equally responsive. Pedals can tighten, flatten or oppose the arc.

**Automatic anti-torque.** Balance steady rotor torque at every collective setting. Let compensation trail a power change by about 80 ms so a sudden trigger release from hover nudges the nose about one degree right and settles in roughly a second. Leave pedal input, banked turns, wind drift and load transfer for the player to feel. Only the explicit auto-hover toggle holds altitude, position and heading.

Tune load transfer against a simple test. With the same lever setting, an empty machine can climb where a full bucket leaves it barely level.

Give the pilot a reason to plan the approach. Model a modest gain in rotor efficiency with forward airspeed and a cushion of ground effect close to broad surfaces. Blend both continuously. On a loaded approach, slowing into a hover high above the creek should demand more collective than carrying speed towards the gravel bar. Sample the surface across the rotor disc so crossing a roof edge never produces a sudden kick.

The hook and load swing in three dimensions. A slack line exerts no pull. A taut one transmits tension back through the attachment point, including during reeling. Limit winch acceleration so taking up slack gives a tug the player can read. Transfer mass to the cabin once at the door. A passenger still weighs something on the way home.

## Reading a landing from an angle

Keep [The Crossing's orthographic projection](../src/games/urbanFire/crossing/camera.ts). In **Follow**, let the nose lead each turn. Ease the camera behind it along the shortest arc, leaving about 20° of lag at full pedal. The pilot can back away from a roof or slide sideways along the creek without swinging the view. Keep cyclic relative to the fuselage in both views.

Start 35° above the ground. Keep the angle the pilot sets through acceleration, braking and climbs. Lift the camera temporarily when a ridge blocks the aircraft. As forward speed builds, leave more room ahead of the nose. Let altitude and horizontal speed independently widen the frame. At 35 m/s just above the creek, show at least two seconds of ground ahead. Pull back quickly on acceleration, then ease into the close view as the pilot slows near the ground. For close work, ease the camera directly overhead and centre the aircraft. Keep tracking speed and heading so returning to Follow is one continuous movement, even if the pilot turns or brakes during the switch. Never chase a swinging load with the camera. **Pause → View → Fixed** keeps the original 45° diagonal across the valley for comparison.

- **Where am I pointing?** A broad orange nose, dark wraparound glass and a white striped tail read through the turning blades. Repeat the nose direction as a small wedge on the surface directly below the mast. A thin arrow shows actual drift and shrinks to a dot at rest. Both use the same projection as the terrain and fade on fast, low passes when they would cover the tail.
- **What's under me?** Use the near-noon shadow directly beneath the aircraft and rotor wash to read height. Leave the space between the helicopter and the ground clear. Measure skid clearance straight down beneath the mast to terrain, water, a roof or a bridge deck. Use that same clearance for zoom and the altitude instrument. Show the reading immediately and ease the camera across sudden changes in surface height. Fade foreground foliage that hides the aircraft or work site. Keep the silhouettes of collision hazards visible.
- **Where will the hook touch?** Give the hook its own hollow footprint and height above the surface beneath it. Split the footprint into jaws when aligned with an eye. Close them only on an actual catch. If alignment looks good but the hook is moving too fast, show *Swinging*. A shadow crossing an eye earns nothing.

## Rules of the job

**Find.** Dispatch gives a landmark and a clue. Gold edge chevrons lead to the search area and disappear inside it. Give each person a repeating visible signal and a directional sound with a caption. A clear sightline nearby confirms identification and marks the site on the map. Offer a narrower search area on request from the paused call sheet.

**Lift.** Tap to pay out to surface contact or cable limit. Tap again to reel in. Each tap reverses travel. Catch automatically within 0.6 m of a compatible eye in 3D, with relative speed below 1 m/s and a clear line. Slow the hook near a surface so that a steady approach qualifies. Stop the drum on capture. The next tap reels in once the passenger signals *Ready*. Occupied baskets stay secured. If the cable hits an obstruction, stall the drum, highlight the contact and let the player move clear.

On a prepared site like the pump house, grapple the eye of the basket on site. For a wilderness call, leave the clinic with an empty basket already on the hook. Set it down on clear ground within walking distance of the person. They approach only when the basket is supported and still. Both pickups use the same *Ready* signal. Keep the hook clear of people throughout.

**Land.** Both skids supported inside the marked zone, level within 8°, horizontal and vertical speed each below 1 m/s for two seconds. Show the unmet condition. Passengers board or leave automatically. A rescue counts when the receiving crew takes over. Save the handoff immediately.

**Recover.** A missed hook costs a pass. A rough landing can bounce. A glancing strike should leave room to recover. For future missions, offer **Retry leg** after the wreck comes to rest. Restore the last safe departure, keeping discoveries and completed jobs. After cabin transfer, retry starts in clear air near the pickup with the passenger aboard. Also offer **Restart call**. No lives or countdown on the first run.

## A season in the original valley

### The free-flight valley

Riverside spans 2,288 m east to west and 1,488 m north to south. Full lift is available to 150 m above the valley floor. Climb fades progressively above that. The clearance instrument measures the distance to the local surface, so expect a lower reading crossing the lookout shelf or the raised lake at the same altitude. Ridges surround the reservoir west of the dam. In gaps, ease away outward momentum without warning or resetting the pilot. Terrain, trees and buildings still make contact.

**Let the pilot fly out of a mistake.** Glance off the mill and keep sliding along its wall. Catch a skid and feel the airframe rock back. A dip in the creek throws spray and leaves a moment to climb out. Leaves, grit and sparks show where the aircraft touched. Only a severe impact or a sustained dunk ends free flight. Keep the camera on the aircraft through the fall, bounce and rotor spin-down. Leave the wreck visible above **Reset to Riverside**.

**The valley keeps working.** Follow a loaded timber truck onto the bridge, then land ahead of it. The driver brakes, waits and rolls on after liftoff. A boat leaves a wake, birds rise ahead of a low pass and cattle lift their heads. Rotor wash should read in grass, treetops, spray and dust. The helicopter sets the visual standard for the people, vehicles and animals. Judge silhouette and movement next to it at normal flying distance.

Hold **X / □** or **C** for the valley chart. Tap **Y / △** with the chart open, or **M** at any time, to cycle pads and the unmarked free-flight setting. Both maps rotate with the view.

**Give every object a job.** At Riverside the fuel tank needs a pump, a hose, a protected apron and a route to the aircraft. The dock needs a boat, a mooring, a way ashore. Test new places in the same way. During a flyover you should be able to tell who works here, what arrives and what leaves.

- **Follow the water.** Fly upstream past the turbine hall and over the dam. The islands split the lake into two reaches. Look for three docks and two small groups of cottages facing one another across the water. Downstream the launch crew work out of Riverside. A ferry waits at the end of the eastern road.
- **Follow the timber.** From the northern logging camp, take the haul road to the sawmill. Look for the stack ends, kiln roof lights and dust collector. A cross-braced lookout sits above the tree line on a 42 m shelf.
- **Follow the harvest.** The orchard and hay strips lead to packing sheds, the header tank, stockyards and the southern muster. The small clinic beside the orchards feeds the district hospital. Look for matching green crosses and ambulance markings.
- **Follow Main Street.** Bread ovens need flues. The produce store needs refrigeration. Both take deliveries on the rear service lane. Across the crossing are the hotel, flats, fire appliances and coach bays. The hospital lift house leaves the centre of the 16 m roof clear.

Keep the flight model independent of drawing detail. Survey contact envelopes once, share tree placements between the renderer and collision tests, and use the same triangles for terrain height and rendering. Compare low hover, Main Street, ridge and high survey views with `node scripts/benchmark-chopper-valley.mjs`. Compare submission counts and warm batch timing on the same hardware. Also fly the route and check for obstructions and visible changes in detail.

### Proposed jobs

Open with a paying passenger from the clinic to the mill. Teach lift, turning, braking and touchdown at an open gravel bar. The passenger points out the pump house. Give the player Kit's call next. Then let them choose any job on the dispatch board.

| Call | New demand | Success |
| --- | --- | --- |
| Fence down | Hover behind the herd to push it away from you, then slide to one flank to steer it. Low, close rotor wash scatters cattle. Give strays room to regroup. | Every animal through the gate. The farmer shuts it. |
| Grass fire | Hook a bucket. The line locks at working length. Dip to fill, tap to dump. Wind carries the water. Wet grass stops spread. | Extinguish every hot patch before the shed catches. Retry from the creek if it does. |
| Last ferry | Choose between two short taxi runs and one heavier flight over the saddle. | All passengers at the landing before the ferry leaves. |

Unlock harder combinations of familiar jobs, changing wind and visibility. Keep the aircraft consistent. Record clean completions and optional best times separately. A first rescue deserves the full welcome even after six approaches.

## Art and sound

Borrow [The Crossing's palette and geometry](../src/games/urbanFire/crossing/landscape.ts). Tiered, faceted pines, rust-red barn roofs, pale clinic green, rutted tracks and steel trusses catch the same near-noon sun as the skids. Model the undersides and side doors the angled camera exposes. Let wash flatten grass, kick dust down the track and stipple the creek. Keep the cable legible against all three.

Build on [Urban Fire's spatial mix and radio confirmations](urban-fire.md#sound-in-both-modes). Centre a steady turbine whine, let blade rhythm follow rotor speed and deepen the slap under load. Pan the mill, dogs and shouted calls. Duck the engine briefly for the catch and cabin latch. Keep music at dispatch and homecoming. Every critical sound gets a visible counterpart.

## Later playtest for the first rescue call

Once the [free-roam playtests](chopper-valley-feel.md) feel good, try the mill flight and Kit's rescue in one bend of the creek. Include both roofs, a gentle crosswind, a real swinging basket, cabin transfer, clinic handoff and retry. Defer the board, other tools, timed calls and weather variants.

Test fresh starts with five first-time players on a physical pad and five on keyboard. Apply these targets to each group.

- Four can lift off, ease into a controlled descent and explain the lever tick within a minute.
- Four can turn through 180°, name their drift direction and stop over the gravel bar. Repeat with Fixed and compare how often they steer the wrong way on the first correction.
- Four find Kit from the clues and complete the lift within three passes. Repeat muted. Watch hands for abandoned controls and test simultaneous keyboard input.
- After a deliberate miss and a crash, everyone can recover without replaying the taxi flight. Verify pause and reconnect mid-lift produce no extra winch command.

Finally, offer another flight with no reward. Watch who takes it and ask what they want to try differently. If players blame the camera for misses or spend the trip staring at the lever, revisit those cues before adding another job.
