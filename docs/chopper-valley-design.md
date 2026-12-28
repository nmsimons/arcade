# Chopper Valley

*Fly the valley. Bring people home.*

## The game

You’re Jason, a working chopper pilot in a mountain valley. Taxi tourists over a saddle, look for a stranded hiker, carry someone to safety, fight a grass fire and coax cattle through a gate. It’s civilian work, with rescue gear and no weapons. The chopper is the heart of it, and you’re still the pilot when you step out.

**It’s mostly a Pepper sim.** Pepper has a window seat, a private pilot and a man who throws the ball. The fares cover her operating costs.

Give [Pepper](chopper-valley-blackwood.md#pepper) the same care as the chopper. She wakes up beside the stove, scoots across to make room and brings the ball along for the ride. You get back to Riverside after a long day, shut the engine down and hear the ball hit the ground. Of course she wants another throw. Leave time for that. A good test of a new feature is whether you still want to spend a day in the valley with her when the job board is empty.

Spot a coat halfway down a bluff. From the air, pick a patch of grass big enough for the rotors and look for a way down. On the ground, walk to the lip, find a foothold, scramble down and help the person back up. Where you put the skids matters all the way to the cabin door. On another trip you might drive up a service road, go inside a shed for supplies and load them onto the chopper yourself.

**The valley should be as good up close as it is from the sky.** A road you can follow from the air should be a pleasure to drive. A bank should show where the skids can settle as you hover, and where a boot can find purchase when you step out. Keep the building count low. Give the pilot and NPCs the same freedom to walk in, move between rooms and come back outside. A roof you recognise from the air should lead to a door you can find on foot and a room worth entering.

**Less detail, more attention to detail.** Every detail has a clear job. Strip anything unnecessary. This applies to the whole game, from a mountain silhouette to a controller response. Keep shapes clean, without outlines. Judge the [simpler version in play](chopper-valley-feel.md#what-earns-its-place) before adding anything back.

**The chopper sets the standard.** Keep the coupled flight, the angled 3D view and Urban Fire’s simple shapes, colour and light. Take L.A.B.’s care with gesture, weight and contact into everything the pilot touches. A boot grips wet boards, a hand takes the weight of a pack, the SUV settles on its springs, a door opens for someone and shuts behind them. You should want to do the trip again with no score or story attached.

**Current priority.** Judge the mechanics by playing a [working day in Blackwood](chopper-valley-blackwood.md). Test the [environment at every scale](chopper-valley-feel.md#the-environment-is-part-of-the-controls) and [measure performance](chopper-valley-feel.md#rendering-and-performance-at-every-scale) through the transitions. Keep the games of flying, driving and moving on foot worth playing in isolation. The mill call and basket designs below are future sketches.

## Start playing

Open [Chopper Valley](/chopper-valley) to choose a working day, a free flight or the [flight school at Kestrel Field](/chopper-valley/training). A new [working game](/chopper-valley/blackwood) spans a [60-day summer](chopper-valley-season.md). Wake in Kit’s Cabin or resume the autosave. Check the board with **D-pad up** or **J**. Track two jobs together and switch focus with **D-pad right** or **T**. The [Blackwood guide](chopper-valley-blackwood.md) covers charters, rescues, night calls, extra orders and buying the helicopter. Paid detours can affect waiting customers. Ordinary work and exploration remain unhurried.

The [Blackwood story](../public/stories/blackwood.json) supplies the missions, briefs, radio calls and daily routines. [Write and rehearse a shift](chopper-valley-story.md) in the local editor. Put the reason for a trip in its brief. Let the pilot discover the rest through a familiar face, a new destination or the way someone reacts to yesterday’s landing. Give the pilot a reason to combine trips or change plans. Flying a local errand can cost more than the fare. Charters, remote landings, extra passengers and short notice all pay more.

Choose **Free flight** to pick a Blackwood starting site and **Day** or **Night** on the [chart](/chopper-valley/blackwood?chart). Night flights take place under a full moon. Select **Start flight** to fly from [Riverside](/chopper-valley/blackwood?start=riverside) or another site. **Reset** in Pause returns you there. **R** retries after a crash. **Change starting site** reopens the chart with the same site and time of day selected. Free flight leaves your working day and school logbook alone.

Open **Controls** from the main menu or pause to look up keyboard and controller actions. During play the guide opens to your current activity. The HUD keeps nearby interactions, flight warnings and the current lesson in view. Press **Esc**, **P** or the controller’s **Menu / Options** button to pause. **Settings** remembers sound, camera distance, pixel size and controller rumble in this browser. Opening the job board, logbook, controls or settings from pause lets you go back without resuming play.

In a development build press **backquote** (<kbd>&#96;</kbd>) from the title, during play or on pause to open the developer panel. It links to training sites, night flying, the story editor and the building inventory. In play you can also test fixed and follow cameras, tilt presets and wind. Passenger ballast is available in free flight. Close the panel with the same key or **Esc**. See the [play review](chopper-valley-review.md) for trips on foot, by road and in the air.

At a fresh start the engine is off. From the pilot’s seat, hold **RB / R1** or **I** until the turbine catches, then release. When the blades reach 52% idle, tap the same button to bring them up to flight speed. Use **RT / R2** or **W** to lift off.

Raising collective at idle slows the blades and sounds the low rotor RPM horn. The helicopter stays on its skids. Release **RT / R2** or hold **S** to lower collective. The horn stops and rotor speed recovers. A tap while collective is raised has no effect. Tap **RB / R1** or **I** again with collective down to engage flight power.

To shut down, land, come to a stop and lower collective fully. Hold **RB / R1** or **I** through idle until the fuel cuts off. You can step out while the blades coast to a stop. A short tap leaves the engine idling for a quick departure.

**Leaving the controls.** If you step out on the ground at flight RPM, a warning gives you a few seconds to climb back in. Left alone, the collective creeps up, the chopper starts to turn and a gust can lift it off the pad. Catching a skid while banked can roll it over. Wind brings the onset forward. Selecting idle first prevents this in the game.

**Fuel.** The 240 L tank lasts about 15 minutes at full collective or 24 minutes in an empty hover. The engine also burns fuel at idle and during auto-hover. The gauge turns amber at 60 L and red at 24 L. Hold **B / ○** or **F** in flight to check the bearing to Riverside. Release to restore the selected destination.

**Refuelling.** Land on the home pad, shut down and step out. At the striped tank northwest of the pad, press **X / □** or **E** to take the nozzle. Walk the hose to the small brass filler just behind the left sliding door. Press the same button to connect. The interlock requires a complete rotor stop. The pump clicks off when the tank is full. Press again to disconnect whenever you like, then walk back and return the nozzle before boarding.

**Practise autorotation.** Try it from a steady hover about 35 m over the pad. Hold **RB / R1** or **I** in flight for two seconds. Release during the countdown to cancel. Cutting fuel disengages auto-hover and leaves the remaining fuel in the tank. Running dry also cuts power.

Release **RT / R2** or hold **S** to lower collective and keep the rotor turning as you descend. Steer towards the pad. When the flare cue appears, squeeze **RT / R2** or hold **W** to spend rotor speed slowing the descent. The keyboard cue comes earlier to allow for the slower rise in collective. Check the landing rate and drift, then let the blades stop before restarting.

Try the [building walkthrough](chopper-valley-buildings.md#walk-through-a-building) at `/dev/chopper-valley/?inside#chalet`. Walk in with WASD and start **NPC tour** to watch a crew member enter independently. Blackwood uses the same floor plans fitted to its own building footprints. The pilot and residents share the front doors, stairs and corridors.

Fly with **left stick for cyclic**, **right stick left and right for pedals** and **RT / R2 for collective**. Push the right stick forward to lower the view to 5° or pull it back to look down. At speed, Follow lowers the camera from 35° to 14° to show the skyline. Braking holds the view until you descend. Tilt adjusts that view and carries through the approach. Click **L3** or press **Backslash** to restore automatic framing. In development builds use **Tilt preset** in the developer panel to switch between 35° and 45°. The camera settles behind the chopper as you pick up speed. Click the right stick **(R3)** or press **O** to ease into a straight-down view. Press again to return. Squeeze halfway for a gentle empty takeoff, or about three quarters with three passengers. Ease off slightly to descend. Releasing the trigger completely sets collective to zero, even with passengers. After pausing, release the controls and squeeze back to the previous setting to take over. Hold **LT / L2** and move the right stick to look around.

Hold **X / □** and tap **Y / △**, or press **M**, to cycle through the landing sites and the unmarked setting. Try lifting off, turning over the creek and landing on the mill. Check the touchdown speed and drift. Repeat with a west wind or a full cabin.

Park and lower collective. Press **Y / △** or **E** to step out. Tilt the left stick halfway to walk or all the way to jog. Hold **RB / R1** while moving to sprint. Use the right stick to look around, then let Follow ease in behind you. Push the right stick forward to lower the walking camera to 5° above horizontal. If a roof or parked vehicle hides you, the whole obstruction fades while the camera holds its angle. From a summit, you can see across Blackwood Valley to the far ridges. On keyboard use WASD or arrows and hold Shift to sprint. Approach either clear cabin door and press the same button to board.

**Scan the valley.** On foot, hold **LT / L2** and pan with the right stick, or hold **B** and use the arrow keys. You stop walking and look out at eye level. Click the right stick (**R3**) or tap **Space** to raise the binoculars. Each tap takes you through 2×, 4×, 8× and back to the unaided view. Let the binoculars settle between sweeps. You can still hear a radio call and check the chart. Release the trigger or **B** to return to your previous camera angle.

Press **LB / L1** or **H** in flight to toggle **Auto-hover**. You can also click the button beside Pause. First hold a controlled hover for 0.35 seconds. Keep ground speed at or below 1 m/s, climb or descent within 0.6 m/s and bank and pitch within 10°. Steady the cyclic, collective and pedals until the button lights up. An early press gives a hint and leaves you in control. Once engaged, it holds altitude and heading while making small banking corrections around the hover point. A west wind makes it work a little harder. Press again to resume manual flight. Release the controls, then squeeze RT back to the current collective.

To leave the cockpit in flight, engage **Auto-hover** with **LB / L1** or **H** and wait for the helicopter to settle. Press **Y / △** or **E** when the rappel prompt appears. An early press leaves you at the controls. You can rappel at any height, but check the distance to the ground first.

Pull the left stick down or hold **S** to descend. Centre the stick or release the key to brake. Push up or hold **W** to winch yourself back to the cabin. You can reverse partway down or pause the hoist at any height. Auto-hover stays on until you switch it off. If the line reaches a clear landing spot, walk away and return to it with **Y / △** or **E** to clip back in.

Tilt the left stick lightly, flick it, or tap **WASD** to swing in any direction on screen. Hold the stick fully up or down to work the winch. Lean with the returning swing to build momentum. Tap **RT / R2** or **E** for a kick. Jump to carry that momentum into a leap, or let go with **B / ○** or **Q**. Within reach of the chimney wall, **X / □** or **E** grabs the rock.

**Every helicopter carries a 50 m line.** At the end you can hang in place or hoist back up. Above 3 m, hold **B / ○** or **Q** to let go, or **A / ×** or **Space** to jump. Release the button within 0.6 seconds to cancel. Short hops still take a tap. A fall of more than 10 m ends the flight and returns you to your [last safe stop or the morning](chopper-valley-blackwood.md#evening-and-autosave). If the line ends above the ground, you can’t reach it to climb back up.

On foot **A / ×** or **Space** jumps, even when you’re standing beside a passenger or parcel. Hold for more height. Use **X / □** or **E** to interact. Run at the low rail by the SUV and jump to vault it. In Blackwood, land on the sawmill roof and look for the gold rail tips beside the loading bay. Walk into either end of a ladder and keep moving in the same direction to climb or descend. Release to stop and use up or down to move again. **X / □** or **E** also grabs a ladder from a standstill. Try stopping between rungs, reversing and stepping back onto the roof. Jump to push off or use **B / ○** or **Q** to drop.

At the [Box Canyon chimney](chopper-valley-blackwood.md#the-old-workings), the pilot carries a separate climbing rope. Every edge works, including on a return visit or after a helicopter rappel. Press **B / ○** or **Q** on the rim and move down. Use **X / □** or **E** to take a rock hold from the rope or start climbing from the gallery. The upper walls allow a sideways traverse around the whole opening.

A hovering utility helicopter can lift the pilot and an injured passenger together on the same line. Carry the patient back to the line and press **X / □** or **E**. The pilot fits a padded rescue collar under the passenger’s arms and clips it to the end fitting. They hold on to each other as the winch takes the weight. Push up to hoist, release to brake or pull down to lower together. At the skid the pilot braces, helps the passenger into the rear seat and returns to the cockpit.

At [Lake shore](/chopper-valley/blackwood?start=lake-shore), step out and walk down the gravel beach in front of the helicopter. The boots follow the lake bed and the water slows each stride. At about a metre deep the pilot pushes off into breaststroke. Use the movement stick or WASD to steer, release to tread water, or tap **A / ×** or **Space** for an extra kick. Swim into the end of a dock and keep pressing towards the planks to climb out.

In free flight, use **X / □** or **E** beside the red medical bag. Take it to either rear slider, stow it, board and lift off. The hover mark changes with the load. After landing select ground idle, then stand a step aft of the cockpit to unload. Use the same button to set it down on clear ground.

The pilot’s rust-orange SUV at Riverside carries the same bag. Open the split cargo doors to stow it, then get in through a front door. Steer with **left stick** or **A / D**, drive and reverse with **RT / LT** or **W / S**, brake with **B** or **Space**. Stop before getting out. Return to the cargo doors for the bag.

The SUV camera looks down at 5°. Move the right stick sideways to orbit. Vertical stick movement has no effect while driving. As the pilot climbs in, ease from a 22° vertical field of view to 50° and bring the camera closer. Keep that lens in Close and Wide. Pull back gently with speed so the lane stays visible over the cab and the verge and bridge rails sweep past the truck.

The SUV speedometer reads in mph and includes sideways motion. The SUV keeps full steering lock up to its 60 mph limit. Use small inputs to hold a line. Hold the throttle and throw the stick hard over to swing the tail out. Steer into the slide to catch it, or hold opposite lock to flick the tail the other way.

Reserve the orange body, white alpine roof and door-mounted spare for the pilot. A hard slide leaves paired marks at the rear tyres, dark on tarmac and earthy on gravel, with a little smoke as the tyres slip. At driving height, follow the worn tracks through bends. The main ruts continue past side roads while joining tracks feather into the shared gravel. As the helicopter climbs, let the finer stones and ruts recede.

**Pepper rides up front.** Three people can come along. In the utility chopper, open one slider and watch the first guest move across the bench so the others can follow. In the SUV, fill the two rear seats first. When someone needs the front, Pepper scoots into the middle. The window is hers again the moment they step down. A family travelling together shares an invitation and a fare. People with separate bookings can share the journey, each with their own stop.

The SUV never makes the pilot wait outside. Get in while passengers are still walking over or stepping down. The brake holds until they’ve finished with the doors, and trying to drive names who you’re waiting for. The helicopter still boards its passengers before the pilot, who has to work the sliding doors.

A passenger never gets stuck behind the tail boom. Anyone invited beneath it steps out sideways on the side nearer their door. If they can’t, the hint says the tail is in their way.

At Riverside, leave room for an SUV passenger to step down. If a fence blocks the next stride, the passenger walks along the SUV to a clear end. At the pilot’s house, walking toward either door gently lines up the last couple of steps. Pepper can step aside and follow through the opening even if you turn back on the porch.

At [Riverside](/chopper-valley/blackwood?start=riverside), walk west across the apron to Dispatch and enter through the north door. At [Lake shore](/chopper-valley/blackwood?start=lake-shore), try walking through a cottage and out the other side. In a multi-storey building, approach the staircase from the lower landing and walk up. Turn back at any point.

On the [Box Canyon trail](/chopper-valley/blackwood?start=canyon-camp), a natural slope steeper than 55° stops uphill strides and repeated jumps. Check the full slope across both boots, including on a diagonal. Leave a downhill escape. The marked climbing pitches and training walls retain their own holds.

![A civilian helicopter lowering a basket to a hiker beside a rocky river](images/chopper-valley-concept.webp)

*River pickup, an [art study](images/bac-concept-prompts.md#chopper-valley) with instruments hidden. The shadow falls downstream. The ripples show where the aircraft actually hovers.*

The following sections mix flight tuning targets with proposals for later playtests. Blackwood already has [a cargo tether](chopper-valley-blackwood.md#power-for-the-camp), [radio calls](chopper-valley-blackwood.md#dispatch-radio) and [patient carries](chopper-valley-blackwood.md#carrying-an-injured-patient). The powered hook, rescue basket and Kit’s rooftop call below are proposals.

## Flight school at Kestrel Field

Choose **Training** to start or continue a lesson. Kestrel Field is a separate 400 m square airport. You can start a working day in Blackwood without completing training. At Kestrel the sun stays up, there are no fares, and the school logbook is saved separately from the working day. A soft limit keeps the pilot on the field.

The **Finch** has two seats side by side, a bubble nose, a short pair of skids and a two-bladed rotor. Use the same controls as the utility chopper. Its smaller rotor disc and shorter tail change how much room you need. There’s no rear cabin or passenger load. Find the filler on the left, just behind the seat.

Open the **Pilot logbook** with **D-pad up** or **J**. Choose any lesson, go straight to free practice or fly the six lessons in order without a break. Sign off all six to earn your wings.

Look for a pulsing dashed circle on the apron or deck. In the circuit, a continuous ring floats at the minimum crossing height. Fly over its centre and keep below 45 m.

1. **Cold start.** Start up on Alpha and bring the rotor through idle to flight RPM.
2. **Light on the skids.** Lift off and hold a steady hover inside the circle for two seconds. Try to keep the vertical speed close to zero.
3. **Hover taxi.** Follow the yellow line through the halfway marker below 7 m. Tilt back gently to slow over Bravo.
4. **Side step.** Slide across to Charlie. Turn to heading 090° and settle both skids on the pad.
5. **Around the field.** Cross the four numbered rings at 10–45 m. The clock starts at the first ring and stops at the last. A continuous run can set a personal best. There’s no time limit.
6. **Check ride.** Climb clear of the 8 m high deck before approaching. Land on the roof, return to Alpha and shut down.

On final approach, the green band on the climb gauge shows the gentle descent range. Brake to less than 1 m/s of drift, level the skids and descend at less than 1 m/s. A firm landing still counts once the Finch settles inside the ring.

**Retry training** in Pause or **R** sets up another attempt at the current step. A crash ends in a bad dream. Wake up in the ready room and take the east door to the apron. The Finch waits on Alpha except on the homeward leg of the check ride. For that leg, follow the markers to the high deck or use Retry to start in the cockpit on the roof. The logbook keeps the completed lessons and the current flight checkpoint. An interrupted lap can still earn a sign-off.

Walk through the wide doors on the apron to explore the Finch workshop and flight briefing hall. The ready room and briefing hall have scale models of the circuit. Climb the ladder on the south side of the control tower to reach the radio desk. The rescue bay under the high deck has a ladder on its south wall that takes you back to the helipad.

Walk south from Alpha to the **gym**, or pick a starting point in the logbook. Race up the rescue tower from the wagon, choose a route up the climbing wall, swing across both ropes or sprint up the scramble ridge. The logbook shows where to continue a flight after a break at the gym. Select an active lesson again to fly it from the beginning. Each drill keeps its own best time. The clock starts when you move. Use Retry after finishing to race again. These drills are optional.

## A call from the mill

> “Kit's somewhere below the washout. Red tin roof. Says she can hear the mill.”

You know two red roofs. You flew the millwright out to one this morning. That's a loose sheet of tin flashing on the mill. Further down the creek, a yellow coat waves from the other roof. The radio crackles. “That's you! I can see you now.”

Kit's on the pump house beside a rescue basket wedged between the vent and the broken gutter. You turn the nose upstream. The helicopter is still sliding towards the gutter. A tap on a bumper sends the hook down. The first pass puts it over water. Reel it up past the lip. Watch the little circle sweep back across the roof as the cable swings under you. Tap to lower it again.

The hook catches the basket's lifting eye. Two clicks. Kit clips in and raises a hand. Tap again. As the line takes her weight the machine settles and the rotor beat thickens. The basket comes up to the door. A sliding latch, then a small voice in your headset. “Can we go round by the bridge?”

At the clinic the skids settle beside a waiting stretcher. The crew rolls it inside. Next time you pass the pump house, the yellow coat is gone.

## The pilot's hands

| Action | Controller | Keyboard |
| --- | --- | --- |
| On the ground, hold to start or shut down, tap to switch between idle and flight speed | RB / R1 | I |
| Cut fuel in flight for autorotation | Hold RB / R1 for 2 s | Hold I for 2 s |
| Find the fuel base in flight | Hold B / ○ | Hold F |
| On-foot actions, including refuelling, deliveries and rescues | X / □ | E |
| Lift or set down an injured patient | RT / R2 | G |
| Raise / lower collective | Squeeze / ease off RT or R2 | W / S |
| Cyclic, relative to the nose | Left stick | Arrows, hold Shift for half tilt |
| Left / right pedal | Right stick left / right | A / D |
| Look ahead / down in flight | Right stick forward / back | [ / ] |
| Restore automatic tilt | L3 | Backslash |
| Enter or exit a vehicle | Y / △ | E |
| Unload from the cockpit step | X / □ | X |
| Toggle overhead view | Click right stick (R3) | O |
| Toggle auto-hover | LB / L1 | H |
| Look left / right in flight | Hold LT / L2 and move right stick | Hold comma / period |
| Look around on foot | Right stick | Comma / period and [ / ] |
| First person on foot | Hold LT / L2 and move right stick | Hold B and use arrows |
| Cycle binoculars on foot | Hold LT / L2 and click R3 | Hold B and press Space |
| Deploy or rejoin pilot line | Y / △ | E |
| Rappel / hoist on the helicopter line | Left stick down / up | S / W |
| Descend / climb on fixed ropes and ladders | Left stick down / up | S / W |
| Let go | B / ○ | Q |
| Jump on foot | A / × | Space |
| Chart on foot | Hold LB / L1, tap Y / △ to cycle pads | C / M |
| Chart in a vehicle | Hold X / □, tap Y / △ to cycle pads | C / M |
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

**Keep the view steady through obstructions.** On foot and in helicopter free look, lift the eye just enough to stay above the terrain. Keep the chosen bearing and zoom, anticipate the next part of a turn and ease back to the requested pitch when clear. On foot, blend the bank where it crosses the pilot’s silhouette. The rock and trail keep their world positions. Ordinary flight holds its pitch through turns.

In third person, let a partial overlap pass. When the pilot, SUV or helicopter disappears behind foreground objects, fade the objects crossing the sightline together. A glimpse of a boot under a chassis is too little to navigate by. Give passing objects 60 ms to clear, then ease the blockers to 20% opacity over 240 ms. Restore them over 300 ms when the subject comes back into view.

Every camera cutaway fades in both directions. Give nearby cliffs, terrain, tunnel faces and mine scenery about 160 ms to change visibility, even when the camera crosses a threshold in a single frame. On a reversal, resume from the current opacity. Keep the mine floor and ledges solid throughout. Resolve overlapping surfaces against one clear view so transparency never stacks over the pilot.

Fade an entire vehicle, including its doors, wheels and seated passengers. Keep pedestrians, people stepping in or out, and the helicopter blades overhead at their normal opacity. Preserve shadows, collisions and the solid scenery beyond the obstruction. Follow still tracks movement and aligns with the controls once the pilot catches a climbing hold.

Judge cover against the posed head and torso on foot and the cabin in a vehicle. Leave a tree beside the tail solid, even if its crown reaches into the rotor disc. In a fast turn, a tree or rock sweeping across most of the cabin can fade sooner. Check the slope along the actual sightline to the cabin before fading a ridge. A steep wall at the edge of the screen can stay close to the lens without hiding the aircraft. From outside a building, a fading façade must never reveal a furnished room or its occupants. Reveal that floor on entry.

An awning can fade on its own when it hides a doorway. It must never be more opaque than the building, even while the door swings or the pilot turns back. Keep roof trim, signs and fixed roof ladders with the exterior. At the sill, blend the street and the exposed room with their own shadows so reversing a step also reverses the light.

Start 35° above the ground. As the helicopter accelerates from 12 to 31 m/s, ease down toward 14° when at least 23 m clear of terrain. Keep that view through braking and turns. Ease back to the approach angle as clearance drops from 23 to 5 m. Keep the pilot’s tilt adjustment relative to that moving angle. At cruise, pivot around the cabin and keep its size steady as the pilot looks around. At shallow angles, frame the cabin below centre and keep the lens steady through turns. Ease the foreground behind the tail out of the way when it would hide the aircraft. As forward speed builds, leave more room ahead of the nose. In Close, stop pulling back at cruise framing, even in a high hover. Widen the vertical field of view from 22° to 45° with speed and hold it through braking at altitude. At 35 m/s just above the creek, show at least two seconds of ground ahead. Bring the camera closer as the skids approach the ground. For close work, ease the camera directly overhead and centre the aircraft. Keep tracking speed and heading so returning to Follow is one continuous movement, even if the pilot turns or brakes during the switch. Never chase a swinging load with the camera. **Pause → View → Fixed** keeps the original 45° diagonal across the valley for comparison.

- **Where am I pointing?** A broad orange nose, dark wraparound glass and a white striped tail read through the turning blades. Repeat the nose direction as a small wedge on the surface directly below the mast. A thin arrow shows actual drift and shrinks to a dot at rest. Both use the same projection as the terrain and fade on fast, low passes when they would cover the tail.
- **What's under me?** Use the near-noon shadow directly beneath the aircraft and rotor wash to read height. Leave the space between the helicopter and the ground clear. Measure skid clearance straight down beneath the mast to terrain, water, a roof or a bridge deck. Use that same clearance for zoom and the altitude instrument. Show the reading immediately and ease the camera across sudden changes in surface height. Fade foreground foliage that hides the aircraft or work site. Keep the silhouettes of collision hazards visible. In the evening, let shadows stretch away from the sunset to three times the height of whatever casts them. The altitude reading, nose wedge and rotor wash carry the landing then. Fade them out as the sun goes, and only then bring in the shorter moon shadows. Never swing a visible shadow from one light to the other.
- **Where will the hook touch?** Give the hook its own hollow footprint and height above the surface beneath it. Split the footprint into jaws when aligned with an eye. Close them only on an actual catch. If alignment looks good but the hook is moving too fast, show *Swinging*. A shadow crossing an eye earns nothing.

## Rules of the job

**Find.** Dispatch gives a landmark and a clue. Gold edge chevrons lead to the search area and disappear inside it. Give each person a repeating visible signal and a directional sound with a caption. A clear sightline nearby confirms identification and marks the site on the map. Offer a narrower search area on request from the paused call sheet.

**Lift.** Tap to pay out to surface contact or cable limit. Tap again to reel in. Each tap reverses travel. Catch automatically within 0.6 m of a compatible eye in 3D, with relative speed below 1 m/s and a clear line. Slow the hook near a surface so that a steady approach qualifies. Stop the drum on capture. The next tap reels in once the passenger signals *Ready*. Occupied baskets stay secured. If the cable hits an obstruction, stall the drum, highlight the contact and let the player move clear.

On a prepared site like the pump house, grapple the eye of the basket on site. For a wilderness call, leave the clinic with an empty basket already on the hook. Set it down on clear ground within walking distance of the person. They approach only when the basket is supported and still. Both pickups use the same *Ready* signal. Keep the hook clear of people throughout.

**Land.** Both skids supported inside the marked zone, level within 8°, horizontal and vertical speed each below 1 m/s for two seconds. Show the unmet condition. Passengers board or leave automatically. A rescue counts when the receiving crew takes over. Save the handoff immediately.

**Recover.** A missed hook costs a pass. A rough landing can bounce. A glancing strike should leave room to recover. During a working day, show the [repair charge](chopper-valley-blackwood.md#evening-and-autosave) when the aircraft takes damage and collect it with maintenance at bedtime. Count a string of bounces or a sustained scrape as one incident. A crash or an unprotected fall of more than 10 m during a working day triggers the same bad dream. Count from the highest point reached since the last firm footing or secure grip to the landing. At exactly 10 m the pilot recovers normally. A fatal landing ends with the pilot collapsing and lying still before the fade. Wake at the last safe stop, or in the cabin with the original morning’s jobs, balance, fuel and vehicles if there is no stop. A night rescue restarts at the call. Free flight keeps its site reset.

## A season in Blackwood

### The free-flight valley

Blackwood Valley spans 3,088 m east to west and 1,488 m north to south. Full lift is available to 150 m above the valley floor. Climb fades progressively above that. The clearance instrument measures the distance to the local surface, so expect a lower reading crossing the lookout shelf or the raised lake at the same altitude. Ridges surround the reservoir west of the dam. In gaps, ease away outward momentum without warning or resetting the pilot. Terrain, trees and buildings still make contact.

**Let the pilot fly out of a mistake.** Glance off the mill and keep sliding along its wall. Catch a skid and feel the airframe rock back. A dip in the creek throws spray and leaves a moment to climb out. Leaves, grit and sparks show where the aircraft touched. Only a severe impact or a sustained dunk ends free flight. Keep the camera on the aircraft through the fall, bounce and rotor spin-down. Leave the wreck visible above **Reset to Riverside**.

**The valley keeps working.** Each resident has a home and somewhere to be. Parked vehicles and moored boats belong to people. Blackwood has no anonymous traffic loops. The convoy simulation remains available to exercise clearance, braking and the tunnel signals in tests. Birds rise ahead of a low pass and cattle lift their heads. Rotor wash should read in grass, treetops, spray and dust.

For the valley chart, hold **LB / L1** on foot or **X / □** in a vehicle. On keyboard hold **C** anywhere. Tap **Y / △** with the chart open, or **M** at any time, to cycle pads and the unmarked free-flight setting. The chart keeps north at the top and numbers the stops on the current job. The small compass rotates with the view.

**Give every object a job.** At Riverside the fuel tank needs a pump, a hose, a protected apron and a route to the aircraft. The dock needs a boat, a mooring, a way ashore. Test new places in the same way. During a flyover you should be able to tell who works here, what arrives and what leaves.

- **Follow the freight.** Blackwood Valley lies in the Cascades of the Pacific Northwest. Follow the paved road south from Riverside past South muster to the [freight depot](/chopper-valley/blackwood?start=freight-depot). Climb the ramp to the receiving shed. The playable road ends inside the lit entrance to Blackwood Tunnel.
- **Follow the water.** Fly upstream past the turbine hall and over the dam. The islands split the lake into two reaches. Look for three docks and two groups of cottages. Downstream, the rapids mark the end of vehicle access. Cross the suspension bridge on foot and follow the river to the sink.
- **Follow the power.** Water runs down the penstocks to the turbine hall. A buried cable serves the dam crest. Steel towers carry the output south along the western flats, around both hills and east to the substation by Blackwood Tunnel. The export cable goes underground at the pass. A lower-voltage feeder leaves the substation on wooden poles, follows the freight road to Riverside and turns east into town. Pole transformers supply buried connections to nearby buildings.
- **Look for the orange generators.** Logging camp, Canyon camp and the fire lookout have their own sets. The cottages at Lake shore and South cove share one installation on each shore. Solar panels charge batteries for radios and light loads. The engines handle heavy work and long spells without sun. At the dam, two standby sets can run the gate hoists if the station supply fails.
- **Follow the timber.** Take the haul road from the logging camp to the sawmill. Look for the stack ends, kiln roof lights and dust collector. A foot trail reaches the fire lookout.
- **Follow Main Street.** Walk from the green to Pike Hardware, visit the hotel or step inside the volunteer fire hall. Follow the road west to Riverside. The hospital receives patients through the covered entrance across from the pad.
- **Watch the pumps at Dale Motors.** When the shops are quiet, Nina Dale sometimes brings the market hatchback in for gas and Martin Pike brings the hardware wagon in for diesel. Each parks beside the pump, works the hose and drives back to the shop. Ground vehicles have unlimited fuel. Only the aircraft uses the pilot’s fuel budget.

Keep the flight model independent of drawing detail. Survey contact envelopes once, share tree placements between the renderer and collision tests, and use the same triangles for terrain height and rendering. Compare low hover, Main Street, ridge and high survey views with `node scripts/benchmark-chopper-valley.mjs`. Compare submission counts and warm batch timing on the same hardware. A new model or denser scenery has to fit the [geometry budgets](chopper-valley-performance.md#geometry-budgets). Also fly the route and check for obstructions and visible changes in detail.

Draw and test each suspended conductor along the same sagging path. Preserve the gap below it. Keep the wires close to one art pixel in flight, dark by day and silver in moonlight. Blend them into the scenery with distance from the pilot. Give the closely spaced town wires less contrast and keep the orange markers solid. Check both forest and rooftops on approach and from altitude. A direct wire strike brings the aircraft down. A snag confined to the sling returns the generator to Mill yard. Check both departures from [East field](/chopper-valley/blackwood?start=east-field) and the loaded flight out of Mill yard when changing the survey.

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

Once the [free-roam playtests](chopper-valley-feel.md) feel good, try the mill flight and Kit's rescue in one bend of the creek. Include both roofs, a gentle crosswind, a real swinging basket, cabin transfer, clinic handoff and retry. Keep timed calls and weather variants for a later experiment.

Test fresh starts with five first-time players on a physical pad and five on keyboard. Apply these targets to each group.

- Four can lift off, ease into a controlled descent and explain the lever tick within a minute.
- Four can turn through 180°, name their drift direction and stop over the gravel bar. Repeat with Fixed and compare how often they steer the wrong way on the first correction.
- Four find Kit from the clues and complete the lift within three passes. Repeat muted. Watch hands for abandoned controls and test simultaneous keyboard input.
- After a deliberate miss and a crash, everyone can recover without replaying the taxi flight. Verify pause and reconnect mid-lift produce no extra winch command.

Finally, offer another flight with no reward. Watch who takes it and ask what they want to try differently. If players blame the camera for misses or spend the trip staring at the lever, revisit those cues before adding another job.
