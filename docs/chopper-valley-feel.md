# Chopper Valley · From the air to arm’s reach

**Make a place you want to fly over. Make it even more interesting when you land.**

You’re the pilot people in a mountain valley call when they need a lift, a search, supplies or help. Flying the chopper is a pleasure in its own right. The bigger ambition is that you can land beside almost anything that catches your eye, step out, and find a place that holds up to your curiosity. Getting back into your familiar seat and lifting off should feel like coming home.

**What we’re building now** is the ability to fly, land, move, handle things, drive and go inside with the same confidence and pleasure. The immediate work is mechanics, assets, rendering and controls. Test them together in small, reusable scenes. Use the [continuous review](chopper-valley-review.md) to test the [game](chopper-valley-design.md#start-playing). The final geography, map size, missions and story can wait.

## What holds the game together

**One remarkable machine.** Keep the chopper at the centre. There’s joy in feeling its weight shift, coming to a hover exactly where you intended and touching both skids down gently. Let the player build the same familiarity with the aircraft from outside. They know which side to approach, where a passenger sits, where the kit goes and how the machine feels with everybody aboard.

**One capable person.** The player is always somewhere in the world, with hands, boots and a line of sight. Give the pilot L.A.B.’s agility, clarity and sense of effort. They can wander, break into a run, brace, climb, scramble, give someone a hand and drive. Each should be enjoyable to practise for its own sake. A truck lets you take people or equipment where rotors won’t fit. A short walk can be the most interesting part of a flight.

**A valley with a life of its own.** People have places to go. An ambulance waiting by the clinic, a farmer opening a gate and hikers sheltering under a porch tell you what’s happening. You can see what your help changed when you fly past later. Some of the best moments should happen on an uneventful trip home.

## What earns its place

**Less detail, more attention to detail.** Every detail has a clear job. Strip anything unnecessary. The job can be as simple as making a cow seem curious. A turn of the head towards the rotor wash can do that. Keep the rest of the animal still enough to see it.

**No outlines.** Let glass meet paint directly. Use recessed panels, changes in material, highlights and real shadows to describe openings on aircraft, road vehicles and buildings. Check at flight scale too, where even a narrow dark border can dominate the whole shape.

**No gradient fills.** Give a surface a colour and let its planes, lighting and cast shadows describe its shape. Group river depth into clear bands. Reserve bright moving marks for wakes, the spillway and downwash.

**Reduce detail, keep the subject.** Follow a walker, a car and a flying bird from ground level to the widest view and back. Keep their colour, heading and movement continuous. When a body would cover less than a pixel, give its simplest silhouette enough coverage to hold on the actual world buffer. Walls, terrain and boarding can still hide it naturally.

| In review | What to look for |
| --- | --- |
| Aircraft, vehicles and equipment | Can you tell which way it moves, where someone sits and what they can use? The cabin step earns its place when a boot lands on it and stays there as the body moves. |
| People and animals | Look for intent, weight and response. A crew member watches the approach, steps clear and waits. Let a gesture finish. |
| Terrain, buildings and interiors | Read the bend from the air, the shoulder while driving and the entrance on foot. Spend the care on how those surfaces meet. Leave clear space around a landing spot, a path or a doorway. |
| Light, sound and effects | Make distance, speed, material or a change of state perceptible. The latch clicks once. The engine recedes as you walk away. Keep the quiet parts. |
| Mechanics, controls, camera and HUD | Give each input a predictable effect. Keep the action visible as control changes hands. Show a cue when the player needs it and clear it when the decision is over. |

**Review by subtraction.** Name the job, remove the detail and replay the same short trip. Compare the approach, contact and departure in the normal camera at normal speed. If the simpler version feels just as good and reads just as clearly, keep it. If something was lost, restore the smallest change that brings it back. Check the frame cost in the same views.

## The environment is part of the controls

A good surface tells you what you can do next. You should be able to pick a landing, judge a hover, take a bend or choose a foothold from the world itself. Give every environment asset a reason to look good at several scales. Judge it in motion, especially during the descent from one scale to the next.

| High flight | Low and slow |
| --- | --- |
| ![The river, bridge, fields and forest in a survey view](images/chopper-valley-air.webp) | ![A low hover reveals the bank, skids, shadow and windsock](images/chopper-valley-hover.webp) |
| **Compose the landscape.** Give ridges distinct profiles, trees the shape of a forest with clearings, and water a course you can follow. Use broad stretches of quiet colour so a tiny moving vehicle or signal stands out. | **Make distance and air visible.** Use the skid shadow, tree crowns, banks and roof edges to judge clearance. Let grass, spray and dust react differently to the same rotor wash. Keep hazards visible through it. |

| Road and verge | Street and doorway |
| --- | --- |
| ![The bridge deck and its approach viewed from the ground](images/chopper-valley-road.webp) | ![A parked vehicle obscures the pilot outside a shop](images/chopper-valley-town.webp) |
| **Driving.** Give the eye a bend to anticipate and a shoulder to judge speed by. Let the verge fall away at a ditch, the tyres settle on the bridge deck and the sound change over the boards. A side road must look usable before you reach it. | **Walking.** Give the shop a recess, a handle, a sill, a shadow under the awning and a glimpse inside. Keep the pilot visible as they pass the parked truck. Footpaths, worn ground and steps should lead somewhere. |

*Early game renders at the default art pixel size, with the HUD omitted. The lower two views use staged pilot positions. The lower views predate the bridge and visibility pass. The captions describe the target.*

**Start with the joins.** In these frames the river and fields already read well from altitude. Close up, the bridge ends in a straight line across the dirt and a parked vehicle can hide most of the pilot. Work on road to bridge, water to bank, grass to gravel, rock to trail and pavement to doorway. These joins are where the player slows down and where errors in height, scale and collision show up.

**Build a small set of exceptional examples.** One stand of trees with an edge you can walk through. One bank with shallows, stones and a shelf you can land on. One rock face with a route you can read from below. One road with a bend, a bridge and a pull-off. One building with a roof, an entrance and a room. Test each from the back and side as well as the flattering angle. Use variations in shape, spacing, wear and light to make them feel natural. Keep Urban Fire’s simple forms and L.A.B.’s crisp pixels even at arm’s reach.

## Where we are

**The chopper already makes a convincing promise. The ground game is where we have to keep it.** The strongest part of the prototype is the relationship between the machine and its surroundings. Drift, shadow, rotor wash, sound, traffic yielding and animals reacting give you a sense of being there. Protect that feel through every stage.

| Area | What we can play or see today | What’s missing for the vision |
| --- | --- | --- |
| Flying | Coupled flight, changing load and wind, landings, impacts and recovery | Decisions about the approach that carry through to the work on the ground |
| The pilot | One pilot rig from seat to ground, boarding from either side, analogue walk and run, planted feet, camera orbit and follow | Natural movement through turns, stops and changes of scale. Check hand, boot and seat contact on uneven landings |
| Travel | Drive and park the Riverside SUV, load the cargo compartment, brake for staff and meet traffic on the bridge | Additional vehicles, natural seat contact in the cab and longer routes with people aboard |
| Environment | A shared terrain survey, broad ground shading, instanced trees, water, shadows and wash | Close surfaces, convincing edges and stable visibility as the camera changes scale |
| Buildings | Live entry and stairs in Blackwood, with doors and furnished rooms at Kestrel Field. All 36 models have furnished [walkthroughs](chopper-valley-buildings.md#walk-through-a-building) | Smooth the roof reveal, extend crew trips through town and check meetings in tight corridors. |
| Helping | The pilot can carry, stow, fly and deliver one medical bag. Passengers board and wildlife reacts | Persistent people you can help, suspended loads, firefighting and deliberate herding |

![The pilot standing beside a moored boat on the Riverside dock](images/chopper-valley-dock.webp)

*This is the opportunity. Sixteen metres from the chopper, the dock already looks like somewhere you’d stop. Now imagine hearing the boards underfoot, taking a bag from the boat and carrying it back to the aircraft.*

## The plan

**Prove the mechanics and the environment together.** Use a handful of test scenes that can be rearranged or discarded. Add one difficult case to each simple one. Keep the chopper available in every outdoor test as the benchmark for scale, responsiveness and visual quality.

### 1. Establish the controls and contact with the world

Land, step out on either side, walk around the nose, ease into a run, reverse, stop on a narrow board and climb back in. Repeat on a slope and beside a wall. Preserve the flight controls. On foot the left stick sets direction and speed, the right stick looks around and follow eases back without steering a held course. Keep keyboard and controller equally usable. A held input must never trigger an unintended action when control changes hands.

For a tight turn, plant a boot, shift weight and lean into the new direction. Try reversing on either foot and at different points in the stride. Give the movement system the height, slope, material and edges of the surface under each boot. Test the skid, apron, board, truck step, door sill and rocky slope. The player should sense a change of footing through movement and sound without losing sight of their boots.

**Bring [L.A.B.’s traversal](jumping-physics.md) into three dimensions.** Use a gap, a low fence, a ledge and a hanging rope to judge jumping, vaulting, scrambling and rope climbing. Approach each head-on and obliquely. Can you see where you’ll land, which edge you can catch and where the rope ends? Turn the camera during a climb, let go halfway and try again. Keep the handhold, contact surface and shadow in agreement from every side. Use those results to set dimensions for the wider environment kit.

### 2. Let the pilot and NPCs use the same buildings

**Every building chosen for the game should allow both the player and NPCs to enter and leave.** Start with a single room and two exits, then a furnished building with stairs. Use the existing [floor plans and navigation](chopper-valley-buildings.md#placing-the-kit-in-the-next-map). Prove this in the live game before deciding where buildings belong.

- Connect the outside path to the real opening. Keep direct control of the pilot across the sill. NPCs should be able to come from a vehicle, walk to a room and find their way back out independently.
- Give both actors the same walls, furniture, stairs, door swing and rules for clearance. Open a door for someone using it, hold it for the next person and close it when clear. When two people meet, let one yield and make room. Try blocking the doorway, turning back and following closely.
- Keep the camera on the person being controlled. Reveal the occupied floor without losing the entrance or changing stick direction. A crew member entering alone should leave the roof intact for someone flying overhead. A pilot landing on the roof should stay on the roof.
- Walk in while a crew member walks out. Turn back at the sill, then follow them inside on their return. Take the stairs both ways and leave through a different exit. Check that both people remain visible when they should, nobody gets stuck and the parked vehicle is where it was. Repeat with the camera facing the wall.

### 3. Give vehicles and equipment the same physical care

Take a bag from a room, set it down, carry it to a utility truck, drive, park, unload and secure it in the chopper. Try an awkward side approach, a blocked door, reversing on a grade and a passenger waiting to board. Reuse the driving simulation. Prototype steering, acceleration, braking, reverse and camera control at parking speed before judging the open road.

Follow the bag with your eyes and feel when its weight passes from hand to vehicle. Follow a passenger the same way, including their approach, step, seat, ride and exit. Use one consistent interaction for the obvious nearby action, make its target clear and let the player change their mind before committing. Try every transition on keyboard and pad, including pause and reconnect.

You should be able to pick out the pilot’s orange SUV across the parking lot. Only it has wide tires and cream three-slot wheels, including the spare. Give each neighbor’s vehicle its own stance and put something in the truck bed or on the rack that tells you where they work or why they came here. Keep the silhouette, load and tire contact when you pull back to flying height. Up close, look through both windows, check that boots meet the floor and follow a hand from the door to the wheel.

### 4. Prove the working tools in free play

Test one person who can signal, accept help and travel to safety. Try a suspended load that catches, swings and settles. Dip a bucket and see water affect a fire. Learn to move a small herd with the aircraft. These are tests of motion, control, feedback and cause and effect. Keep each independently repeatable. The test is whether players can see what happened, recover from a mistake and enjoy trying again.

## Rendering and performance at every scale

**Target smooth 60 Hz play throughout the change of scale.** The difficult shot is a continuous descent over trees, braking above a busy apron, getting out, turning the camera, crossing a threshold and looking back outside. Include the reverse trip, a fast drive past successive buildings and an abrupt turn back towards a scene that just left the frame.

- Keep one physical shape for the things people touch. A simpler distant model must keep the same skyline, clearance, ground line and shadow direction. Add near detail where it reveals material or depth. Watch for shimmer, sudden changes and repeated patterns as the camera slows.
- Build on the [renderer’s visible scenery cells and shared tree meshes](../src/games/chopperValley/renderer.ts). Reuse static geometry. Choose detail by [projected size](../src/games/chopperValley/treeModels.ts) and visibility, including a low hover and a high mountain walk. Keep close surface detail local instead of increasing the resolution of the entire [ground map](../src/games/chopperValley/surface.ts).
- Prepare a room before the player crosses the sill. Draw only what the camera can see. Keep people and objects in their proper places even when their detailed models are hidden. Check the first visit for a hitch and repeated visits for memory growth.
- Compare the same inputs, device, viewport and [art pixel setting](../src/games/chopperValley/resolution.ts) before and after each pass. Check standard and Retina displays. Record frame times including the slowest one percent, missed frames, draw calls, triangles and resolution changes. At 60 Hz a frame has about 16.7 ms. A drop in resolution can conceal a slowdown.

The [benchmark](../scripts/benchmark-chopper-valley.mjs) covers 41 fixed scenes on foot, in flight and driving, and twelve more in summer. Its warm batch timings include GPU readback. [Rendering performance](chopper-valley-performance.md) has the current figures and the geometry budgets that guard them. The [real-time check](../scripts/review-chopper-valley.mjs) measures world draws during flight, boarding, camera movement and a trip through the hangar in the running app.

**Initial comparison.** On an Apple M5 Pro at 1140 × 680 with a 570 × 340 world buffer, a temporary extension of that benchmark measured 0.86 ms per frame in the high view above, 0.49 ms in the hover, 0.63 ms by the bridge and 0.73 ms beside the shop. These are medians from five warm batches of twelve renders with traffic and wildlife active. The two ground views used a stationary pilot. These samples establish a rendering reference only. See the [current pass](chopper-valley-review.md#current-pass) for later measurements.

## How we keep the little things

For each trip, follow the pilot continuously. Start with where their hips sit in the seat, what they can see through the glass and whether their hands and feet reach the controls. Follow the hand to the latch, the weight onto the skid, the boot onto the ground and the first step the player controls. Do the return journey too. Repeat that level of care for the truck, a doorway, a ledge and a passenger.

Give each transition a short review in the running game. Watch at normal speed first. Try stopping, turning back, approaching from the awkward side and coming in too fast. Check it close up, from the ordinary play camera and from the air. Listen with your eyes closed. Look closely at individual frames when something feels wrong. Keep a reference take of what already feels good and change one thing at a time.

A technically correct foot plant or a fast rendering benchmark can still leave a movement that feels wrong. The deciding test is playing it.

## Reference cases from the initial review

| Just outside the cabin | A few seconds later, with no input |
| --- | --- |
| ![The pilot stands beside the right skid](images/chopper-valley-exit.webp) | ![The follow camera has put the cabin between the viewer and pilot](images/chopper-valley-follow.webp) |

At Riverside, automatic follow hid the stationary pilot behind the chopper. A second test found that after holding right for two seconds, a single neutral tick and the same input again changed the requested direction by about 76°. The body turns over time, but the request changes in an instant. Retest [camera and steering together](../src/games/chopperValley/view.ts) as the movement work evolves.

![The pilot running up the steep rock below the lookout](images/chopper-valley-slope.webp)

In a staged [lookout test](../src/games/chopperValley/pilot.ts), the pilot gained 7.8 m in 5.5 m of horizontal travel and reached full running speed. At the same window size the on-foot view showed 49 pixels per metre at Riverside and 14 at the lookout because zoom still takes the parked aircraft’s elevation into account. The [sound mix](../src/games/chopperValley/audio.ts) now follows the pilot to the river and lets the engine recede. Retest slopes and framing as traversal evolves.

These are WebGL captures at 1140 × 680 and scripted simulation checks. The dock and slope views use staged starting positions. The next judgement about feel needs a controller in hand.
