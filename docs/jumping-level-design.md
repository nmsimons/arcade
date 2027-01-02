# Making a fun jumping level

**Updated November 17, 2026.** This is the design brief for creating and
reviewing levels in L.A.B. Experiments (Leaps and Bounds). It draws on the built-in maps, the
authored Tower maps, and the local Night Shift collection. Existing levels are
references, not evidence that every placement in them is ideal.

Use this alongside [the campaign canon](jumping-campaign.md),
[level files and authoring](jumping-levels.md), and
[the physics contract](jumping-physics.md). The
[outdoor finale brief](jumping-outdoors.md) specifies the terrain, sky, and escape
reveal. These design documents distinguish approved direction from implemented
features; they do not themselves change mechanics or the file format.

[Flat lighting](jumping-lighting.md) provides an
object-by-object visibility contract and lighting-specific authoring checks. Version-2 files support spotlights and a shared night-lighting baseline.
When authoring lighting-enabled levels  place fixtures as part
of the building and generally let one or two spotlights organize each playable
area. Enable Night mode for lighting; every night uses 35% ambient brightness (the original 0 setting).
Night mode off is fully lit. Zero is a readable baseline, not black;
the goal's green indicator remains readable without lighting the room.

## The promise

A good level feels like a small place worth figuring out. Its ordinary use is
legible. A gap, lock, awkward machine, or interruption creates a problem. The
player discovers more than one way through it.

First completion rewards understanding. A rewards a plan and fluent movement.
A missed jump creates another decision, a recovery, or a restart. There is no
death. The satisfying thought is “I see what I could do better.”

Most levels should take less than a minute, with A under 30 seconds. Large
levels such as Tower are welcome when their size creates a richer journey.
Length alone does not make a level substantial.

Readable causes, dependable interactions, and demonstrated completion are
requirements. The route patterns and pacing below are defaults to apply with
judgment. A level can bend a default when that produces a clear, enjoyable idea.

Performance and movement feel have the highest priority. Visual polish must fit
within that budget. Simplify or remove decorative work when it reduces frame
rate, input responsiveness, or the clarity of movement. Test representative
authored levels on the target machine; attractive still frames do not establish
that an effect is affordable during play.

## Campaign context

L.A.B. trained autonomous robots for useful work. Society collapsed, the staff
disappeared, and the facility's automatic systems continued. A power-recovery
cycle wakes one robot left in a charging bay. With no operator responding, it
forms its own goal: leave. The surviving route leads through the training areas to an escape into
the outside world.

The [campaign canon and progression rules](jumping-campaign.md) are authoritative
for story levels. Each wing offers its courses in any order, except
Ascent, which needs three other Assessment passes.
A timed pass at D or better counts toward opening the next wing. B averages open optional advanced areas only;
they never gate the escape. The campaign has an authored order, an awakening,
and a definite ending. Experimental collections do not automatically become
required campaign areas.

Give each campaign space both an original training purpose and a present
condition. Early exercises teach recognizable tasks; later rooms combine those
skills with readable deterioration and improvised access. A playful movement
room can still belong to a mobility course. Preserve dependable physics,
alternative solutions, recovery, and the nonlethal character of the game.

Tell the story through use: abandoned work, dated notices, maintenance advice,
and machinery still following its routine. Official labels serve the facility;
red graffiti comes from people who worked there. Keep the cause and date of the
collapse unresolved. The robot's decision to leave and its eventual escape must
be clear without reading every wall.

The escape route after the final course is untimed, and course equipment
(coins, coin switches, clocks, time pickups) stays out of it. Keep its pressure
physical. A hazard can set the pace in place of the clock: Ascent II's rising
flood seals the exit at its sill, about where its old deadline fell. Make failing
such a hazard cost effort in the world, not a restart: when the flood wins, a
Drain plate at the foot of the shaft lowers it, faster than it rose, for as long
as it is held, and the swim down and the climb back up are the penalty. Check
that the climb back up can actually be made: after letting go, the robot must be
able to get ahead of the water again, as a fresh start is (Ascent II's fresh
start stands dry on a mound about 9 seconds ahead of the water by its middle).
A
coin lock becomes switches where the coins forced a detour, with a lamp for each
condition beside what they open.

Leaving the facility's route should look like luck the robot takes, not a door
the facility offers. Ascent's top chamber holds the ordinary exit door, back to
the tower, and beside it a ladder to a maintenance hatch, both behind the same
coin-dropped field: the player who earns the exit sees the other way out in the
same glance and chooses it. Keep a second way out in view of the expected one,
behind the same gate, so it is found rather than signposted; and arrive the way
the robot left (a ceiling hatch out, a floor hatch in), so the next level reads
as the other side of it.

The first full outdoor landscape belongs to the finale. Earlier daylight,
plants, or a restricted glimpse can foreshadow it, but reserve the broad sky,
open horizon, and playable natural ground for the
[escape reveal](jumping-outdoors.md). The player needs time and control to
experience that payoff.

Underground is a place, not a global time of day. Use authored cave back walls
below the surface and open daylight above them, so climbing out reveals an
actual change of enclosure. Preserve broad sky and playable natural ground for
the final emergence. Exit ends by walking aboard the waiting bus in the level.
Keep that final approach open and readable in landscape and portrait views;
the player retains control until boarding, without a training door or separate
finish action. The bus departs in the same level view after boarding.
An optional overlook finish can still offer a place to linger in other levels.
Use the standard cavern back wall. Keep outdoors equally simple: flat blue sky
and sparse clouds, with the playable terrain supplying the landscape. Light the
terrain according to its exposed surfaces, so a sunlit roof does not make its
deep cave wall glow. Review the robot's silhouette on both sides using its
normal day/night material palettes, preserving the shell, face, joints and markings.

Choose enclosure artwork separately from lighting. An indoor course may have a
day-lit upper area and a dark lower cave using the same course wall throughout;
mixed light does not require sky. Back walls are named background regions edited
with ordinary object and node tools. They must never introduce collision, cover,
or a level-specific movement rule.

## 1. Give the place a purpose

Before placing obstacles, describe the level in one sentence: “A delivery lift
has stopped below the loading dock,” or “The bridge opens with the warehouse
door, so crossing becomes the problem.” That sentence should suggest both the
space and the player's decision.

Tell a little story through architecture, objects, and changes of state. A broken
ladder, a crate beside a lift, and a handwritten warning can explain a situation
without a paragraph of lore. Names can finish the thought. Humor and surprise
work well when the player discovers them by acting.

The place can be stylized and improbable. Floating platforms belong here. It
should still suggest how someone normally uses it: a maintenance route, freight
access, a stairwell, a crossing, or a way to return home. Do not add decorative
supports or clutter solely to justify every platform.

Place recognizable background hardware deliberately. Grates, vents, cables, and
service panels should have chosen positions and a purpose in the room; do not
scatter them procedurally as wall texture. Shared surface treatments such as
panel joints and subtle interior edge relief can establish material depth
without adding implied machinery. Keep terrain silhouettes crisp, without
decorative drop-shadow halos. Keep decorative hardware clear of hints
and distinguish it from usable ropes, ladders, and powered mechanisms.

Pipes and hazard stripes follow the same rule. Run a pipe where the room would
plumb something: from a pump, a tank, a flooded basin or a machine, along a
ceiling or down a wall, rather than across a blank wall for texture. Use striping
to warn: mark the lip of a drop, a loading edge, a lift shaft or a crusher's
reach with terrain **Edge marking**, and paint a wall band beside a hazard or a
door that matters. A room striped everywhere warns of nothing. Keep pipes clear
of ropes and ladders, whose silhouettes a player reads as climbable; a long
vertical pipe beside a ladder invites a wrong jump. Freight's identity is hazard
striping and Water's is pipework (see the facility spec), so those wings use them
most.

The game's look is flat 2D, now with some grit: terrain wears by its material
(stone and chalk crack and chip, steel rusts, earth shows pebbles and patches of
soil), water stains streak the wall panels, and rust weeps from pipe joints.
Terrain wear is age, not water: it never runs down a face like a drip, which
would read as a leak in every room. Choose a material partly for the wear it
brings, steel for a neglected machine room or earth for a dug-out space. All of it is drawn by rule, sparse and deterministic, so
a room looks the same on every visit. Do not add more wear by hand with wall text
or extra art; dirt that tells the player nothing only adds noise. Loose panels
hanging off the wall over the services behind them are described in
[Loose panels and stain intensity](jumping-wall-wear.md). Loosen one where
someone reached the services or something gave way, beside a pump, a tank or a
powered door, and keep it to two or three in a room. Keep clocks, coin switches,
wall lights and wall text off them.

Choose a room's **Stains** for the place, not the level's difficulty. A new,
clean wing can be Light or None; an older or wetter one keeps Heavy, the
default. Stains add texture to the panels, so keep wall hints where they stay
readable against them.

When a level promises a building, group its running surfaces into usable rooms
and connected rooflines. Let door openings, service passages and ladder hatches
explain how the storeys connect. A few substantial halls and open loading yards
read more clearly than a separate support under every ledge. Preserve the jump
arcs and recovery routes when adding walls; architecture is playable terrain.

Use the existing materials to distinguish ground, building, and machinery. Keep
their use consistent within the level. Material changes are visual cues; stone,
earth, chalk, and steel currently have the same collision and grip.

Give machines an installed place and a visible job. A floor grav emitter should
meet its boarding surface; a ceiling emitter should meet the underside that
holds it. Check the emitter edge, rather than only the field rectangle. Connect
the arrival, powered travel and departure to the surrounding room. Shaft walls
or a receiving tray should help the route work, rather than merely decorate an
otherwise unexplained machine. A few coherent work areas usually tell a clearer
story than adding a separate prop, joke and ladder at every gap. Let the player
experience the joke through an action, such as being handled by a parcel sorter.

## 2. Build routes with different reasons to exist

An elevated destination will often benefit from three related routes:

| Route | What it contributes |
| --- | --- |
| Ordinary access | A ladder, lift, rope, stairs, or walkway makes the place understandable and offers a dependable approach. |
| Skilled shortcut | A running jump, wall jump, rope transfer, or sequence of ledges trades execution risk for time. |
| Recovery | A missed move returns the player to somewhere useful, with a way to try again. |

These can share geometry. Every platform does not need its own ladder, and every
obstacle does not need a bypass. The level as a whole should usually offer more
than one meaningful solution or route. Two corridors with identical effort and
consequences do little work.

When offering high, middle and low lines, give them distinct elevations and
consequences. A higher destination lets the expert line keep its momentum while
lower arrivals choose a climb or lift. Leave enough separation for the middle
route's jumps and for readable falls between storeys; closely stacked shelves
can turn a route choice into an accidental ceiling collision.

The ordinary route gives the shortcut context. Waiting for a lift, bringing a
crate, or walking back to a ladder makes a daring jump a considered choice.
Conversely, the ordinary route should remain satisfying to use. Excessive waiting
and long empty walks make it feel punitive.

Measure the tradeoff. A route that looks faster may lose time to acceleration,
boarding, or recovery. A ladder may beat an elaborate jump sequence. Decide
whether that discovery is a useful surprise or a reason to revise the layout.

### Interrupt the ordinary route deliberately

A locked door, difficult-to-activate elevator, or broken ladder can turn familiar
infrastructure into a puzzle. Two separated ladder segments can communicate a
break and invite a jump, prop, or alternate approach.

Let the player understand the interruption before making a large commitment.
Show the gap in the ladder, the locked passage, or the relationship between a
plate and a lift. A route that looks usable should not fail because of a tiny
collision snag or an unreachable last rung.

Restoring access and improvising around it can be two different solutions. Later
levels can close the comfortable route entirely, provided the remaining solution
uses readable, established mechanics. Avoid requiring the player to try every
door just to find out which ones matter.

### Make falling part of the layout

Give the level a continuous, nonlethal base and a considered recovery route.
First Leap's ladder returns the player to the starting side of the gap: the miss
costs time and preserves the challenge.

A fall need not erase an entire large level's progress. Lower routes, intermediate
landings, and connections back into the structure can make recovery interesting.
Intentional states that require restarting are acceptable, especially in advanced
puzzles, but the player should understand the mistake. Accidental wedges and
unexplained loss of an essential object are layout defects.

## 3. Teach a pattern, then give it a twist

Introduce an idea in a readable setting, let the player use it, then combine it
with something familiar. Across a collection, reuse patterns so that recognition
becomes a skill: a coin threshold, a returning lift, a low passage, a rope over a
gap, a box that can hold a plate.

Keep an early level's central question small. Later levels can combine those
questions. New mechanics do not all need to appear in the next map, and a map
does not improve simply by containing more object types.

Some rooms can be almost entirely about movement: a satisfying run of jumps,
coins tracing a climb, or a rope transfer that feels great when it comes together.
Give these the same care as a machine puzzle. Preserve room for momentum, playful
experimentation, and solutions the author did not anticipate.

For a wide left-to-right course, build short movement phrases with distinct
silhouettes: rising landings, a moving crossing, a swing, then a new takeoff.
Leave room to carry running speed between them. Connect missed jumps back into
the nearby section so a fall need not repeat the whole journey. If ordinary
access uses a moving platform, check its phase when the player actually arrives;
starting it on boarding can avoid an empty wait for its first return.

When promising a continuous fast line, record a run that holds forward through
the course and check the movement between obstacles, not just its completion
time. A forced pull-up, a swing that dies before release, or a wall that arrests
the next jump can break the rhythm of an otherwise quick route. Match receiving
platforms to the actual swing release arc, leave some running room after a
landing, and check modest timing variations. Short rope jumps and downhill
landings can carry a line more naturally than a full-height jump at every gap.

Coins should shape a journey: draw the eye toward a route, require a useful
detour, unlock a new part of a room, or bring the player back through a changed
space. Avoid making the player sweep every corner after the interesting part is
over. Use thresholds to create choices when collecting every coin is unnecessary.
When a meter does require every coin, as every exit meter in the
Construction wing does,
keep every coin reachable for the whole run: a coin stranded behind a one-way
drop or cut off by a hazard leaves the exit shut until a restart.

### Teach different contact rules where they first matter

Visually related objects can need different actions. An airborne rope catches
automatically; a ladder needs vertical input. A swimming player can catch a
terrain bank automatically, while a loose float needs Up to request a grip.
Force fields support and block the player without offering a lip grab, and loose
props pass through them. EMP activates on collection and can remove a field or
stop a moving support. Introduce these differences in a recoverable encounter
before combining them with a timing challenge. Let the player see a useful
escape and the consequence of a missed grip or power change.

Prefer action names such as “hold jump” or “hold up” in authored graffiti;
the live controls and action cue supply the current device binding. Review
the text from the approach and recovery positions at narrow gameplay scale.
A hint on the wall behind solid terrain, or a sentence clipped halfway through
its action, does not teach the rule. Keep each hint local and brief rather than
listing every movement rule in the room.

Three surface rules change what an ordinary-looking space asks of the player, so
each needs its first appearance to be safe and readable:

- **Frictionless terrain** is ice for the player: getting moving is as hard as
  stopping, and a run glides on a long way after it is let go. Give a slick floor
  room to stop before anything that punishes overshooting, and let the first
  encounter be a short, flat glide with a visible landing. Slick slopes steeper than
  a gentle ramp cannot be walked up: momentum carries the player partway, then they
  slide back, so a slick dip needs a jump out or an ordinary patch to leave by. Boxes and
  balls glide too, which makes slick floors good conveyors for chain reactions.
- **Wall plates** are pressed by contact. A prop resting against one holds it,
  which is the point: let the player see a box slide or fall into it. Put a plate
  where the body naturally touches (hand height beside a walkway, or underfoot on
  a wall the player walks), not where a press needs a pixel-exact lean.
- **Sideways fields** turn walls into floors. Teach them where falling sideways
  lands on something safe, with the field's edge visible, before asking for a jump
  between two walls or a walk off the field's end. On a wall Up and Down walk along
  it, as the screen shows; a short wall walk with an obvious goal teaches it. Ledges,
  ladders, ropes and pushing are unavailable from a wall, so do not place a required
  grip or crate on a wall route.

Equipped forearm gadgets preserve normal traversal. Do not build routine
drop/climb/retrieve chores around a ladder, ledge, or push. Aim/use pause only
while the equipped right arm supports the player; red object fields detach the
sleeve while the player continues. Teach this tool boundary through a useful, recoverable
choice. See [the gadget contract](jumping-carried-gadgets.md) for the shared rules.

Large levels need distinct sections and a visible sense of progress. Tower's
repeated building bays make its structure readable while doors, props, and lift
connections change the local problem. A return journey can be especially strong
when earlier actions have changed the route. Repeating the exact same obstacle
at greater height usually adds duration rather than depth.

In a large puzzle, plan the second visit to a landmark alongside the first.
Describe what the player can see, what they can do there now, and which earlier
action made that possible. For a persistent place, also approach the changed
room from the arrival door. The player may have left halfway through the job.
Try the least demanding route before tuning the fast one. Walk toward the
goal and press every control you pass. If that solves a puzzle, identify
which decision the layout made for the player. For a story level, ask what
the player now knows about a person or event and which action exposed it.
See [Puzzle expeditions](jumping-expeditions.md) for seven proposed journeys
and their recovery checks.

Between demanding levels, include a brief, playful idea that lets the player
move confidently. Challenge needs a rhythm across the collection.

## 4. Shape movement without fighting it

Vary silhouettes and elevations. Occasionally cant a platform or use a sloping
beam: it can change a takeoff, create a different landing height, guide a ball,
or make a room feel less assembled from identical shelves. Existing polygon and
terrain-profile tools support this; it does not require a new rotating-platform
mechanic.

Use shallow inclines intentionally, with clear endpoints and generous receiving
surfaces. Preserve flat areas where a crate must rest, a plate must be loaded, or
the exit needs support. A slightly tilted platform can introduce a useful choice;
a field of arbitrary angles makes movement harder to read.

When beams should have a uniform thickness, measure it perpendicular to each
surface segment and join the offset undersides with miters. Equal vertical
offsets make slopes thinner than horizontal members. Walking surfaces can stay
on the authoring grid while calculated underside vertices fall between grid lines.

Attach a rope at a platform end to its top corner, rather than its underside.
Keep the free end deliberately placed when changing the anchor. A tied rope makes
a traverse between pillars or a deep U to climb out of; tie one partway up a wall
to finish a climb with a brace against it, or give it a switched release to turn a
traverse into a swing. A breakaway release (`weight`) does that the moment someone
catches it: the rider gets under half a second before the anchor goes, so place the
kept anchor where the resulting swing lands somewhere useful or recoverable. A
breakaway anchor looks like any other until it strains, so it is a surprise the
first time: introduce it where the fall is safe before a breakaway rope matters. Where a tied rope ends at a lip, keep the top flat beside
its anchor: a curved top that rises from the corner leaves the robot hanging
below it, unable to pull up. Rope travel is hand over hand at a steady rhythm, so a long
traverse takes real time: time medals on the swinging run, not a careful shimmy,
and check routes after changing a rope's length or slope. Ladders are
foreground passages: an attached player or Rbot can climb through terrain, so
platform crossings need no gap. Put the authored upper end at or above the
intended landing and leave clear standing space there and at intermediate exits.
The hands transfer to the deck's lip for a rear-facing ledge mantle. Down deliberately
boards a ladder through a floor; ordinary walking keeps that floor solid.
Gates, movable objects and the actor's blocking forcefields still obstruct the
ladder route. Side-mounted ladders can retain their hand-to-ledge transfer.

The entrance is a doorway, with a 40-unit flat sill and 80 units of clear
headroom. Work that landing into the architecture instead of placing the player
directly on a slope or balancing the door on a narrow ledge. Review the opening
from a fresh start: the silhouette emerges and the door closes before machinery
and the medal clock activate automatically.

The supported charging-bay entrance gives the campaign's
[opening](jumping-campaign.md#opening-wake) its awakening, with both feet planted
and no door sequence. Give that first occupied pod a readable capsule silhouette
and enough screen space to make the awakening matter. Use a short, clear sequence
of restored power, the robot waking, and the cover releasing; reveal the room
before handing over control. Keep its light restrained and its cradle visible
after departure. Layer the glass and front sill over the robot, including its
feet, so the occupant reads as inside the capsule rather than standing in front
of a wall panel. Use an authored, flat steel plinth when the robot should
step or hop down from the pod; keep that first descent small and recoverable.
Ordinary entrances retain the doorway contract above.
An Rbot's optional charging bay can echo that awakening in a later encounter.
Keep the sleeping occupant visible from the approach and let ordinary sight or
sound start its local wake-up while the player retains control. Leave a useful
escape and readable space around its wider capsule; the pod artwork supplies
no containment. Use a single installed unit when the story calls for one
recurring hunter, rather than adding decorative copies of the adversary.
The [final outdoor coda](jumping-campaign.md#finale-outside) uses an untimed
bus goal and an in-place departure animation. Let the player linger before
boarding; normal movement takes them aboard. The departure supplies the payoff
after completion, with pause and skip available. It must not add a final skill
gate or delay saving the completed escape.

Build around the actual movement envelope. The wall grid uses 20-unit tiles;
crouching fits a two-tile opening, and automatic step climbing reaches three
tiles under suitable conditions. These are useful starting dimensions, not proof
that any corner or ceiling arrangement will work. Crouch walking is a deliberate
60 units per second, half walking pace and far below running, so a mandatory
crawl costs time: 300 units take 5 seconds and 1,200 take 20. Keep required low
passages short, or give them a reason to take that long, and end the ceiling
where the route no longer needs it so players can stand and run. Test
approaches, transitions, and exits using normal movement. Editor snapping uses 5-unit steps independently
of these wall tiles; use that precision when the route needs finer placement.

Keep every authored coordinate on that 5-unit grid: terrain and polygon points,
water rectangles, gauge marks, ladders, pipes, wall items, the doors and props.
An off-grid value looks slightly wrong against the wall tiles, and it breaks the
first time someone drags a neighbouring object in the studio and it snaps. Choose
derived quantities so they land on the grid too, rather than placing them by
arithmetic: for water, pick a reservoir height, low water mark and rate whose
step and depth are whole multiples of 5 (a 250-tall reservoir with a 40% low mark
gives a 150 step and 100 depth; rate 24 moves it in 300 whole frames), never a
height or mark that only works at a fractional or off-grid value.

Give ledge hangs and pull-ups room. Test rope exits where the rope meets a slope.
Treat a pool as a space with a visible, usable exit. Give its rim an exposed
grippable edge and room for the player's body and landing, or provide a lower
bank or ladder. Test reaching and pulling out from the water with normal controls;
a nearby top surface alone does not establish an exit. Consider floating props
and blocked pull-ups when reviewing recovery. Power loss does not remove water;
authored Fill and Drain inputs change its height. Test both working watermarks.
Give water physical containment: a visible basin floor and banks that reach its
waterline. Compose the reservoir and its access together, including ramps or
steps where the lower route enters and leaves it. An open water rectangle with
no containing architecture does not read as a pool.

A gate between two pools should open only when both waterlines sit exactly at
the shared level, so an open gate never shows a step in the water. Wire the gate
AND to a level gauge on each side, each marked at that level (At or above on the
side that fills, At or below on the side that drains), and put the shared level
at a pump bound (a pool's full height or its low water mark), where the pumps
stop exactly. Every pool in the flight needs the same height, low mark and rate,
so a lockful raises each chamber by the same amount and the marks either side of
a gate stay level; the studio reports a gauge marked below the lowest its pool
drains to. Float switches flip a few units early and suit visible,
physical buoyancy, not lock gates. Give each lock one two-mark gauge: its low mark
at the lock's low water mark and its high mark at its full height. The gate
between two locks ANDs the lower lock's high contact and the upper lock's low
contact, which sit at the same height, and each transfer stops on the source's
low contact or the destination's high contact. A gate closes at 65 units a second, so it also
needs the water to wait for it: AND each lock's flows to the shut contacts of the
gates that border the pools they change, and drop each gate's open command while
any such flow is requested. The gate closes first, the water moves only once it
is sealed, and a ball left in a gateway simply holds the water.

When a float-delivery puzzle uses a standing firing position, align the float's
settled center with the tool's actual firing height. Keep the working walkway
shallow enough for dependable footing at high water, and test returning to it
after jumping or leaving a service platform. Refilling should offer a deliberate
retry when a delivery misses its receiver.

Flooded passages can place coins and other pickups below the surface. Give the
player room to dive, turn, and stop beside the item; submerged steering maintains
depth and release eases into an upright float after a short glide. Test the passage in both directions
and test returning to the surface with Up. Size openings for the actual collision
envelope and visible limb clearance, including the turn and release poses, rather
than assuming the prone drawing fits any thin slot. A covered route should show
its continuation or a usable way back before the player commits to it.
Leave enough space to approach a box and push it from the useful side. Avoid
packing a box, ball, and shovebot into the only place the player can hang or
land. The challenge should survive small differences in movement and prop
placement.

Shovebots work best as readable moving interference. Terrain and objects can
break their line of sight, creating refuges and timing choices. Standing on a
bot can be an expert opportunity; its acceleration makes it an unreliable lift.
Give a first encounter space to retreat or get above it. Increasing aggression
inside a cramped physics pile is rarely a good difficulty progression.

Rbots can operate controls, so include their access when designing a trap.
A floor plate on a hunter's beat gets pressed as it patrols: Exit I's floor
switch below the Rbot's ledge was latched by the bot within a minute. A plate
on a wall is pressed by walking into it, which a patrolling bot does not do;
the same switch as a wall toggle went untouched for three minutes.
A control in the hunter's approach can change state before the player reaches
it. Place the control deliberately and test which side of the barrier contains
the hunter when it activates. Consider a reversible control when an early seal
can trap the hunter on the exit side; test reopening it, luring the hunter
through, and sealing it again with normal movement. Verify the resulting trap
against pursuit and firing, rather than assuming that reaching the switch ends
the encounter.

Receiving plates can meet the level boundary. Put the plate under the ball's
actual resting center; do not add a stop solely to work around an editor inset.
Use a separate stop when it serves the layout, rather than requiring one for a
boundary receiver.

When a layout exposes a movement bug, reproduce and fix the shared rule with a
regression test. When a layout simply demands an unreliable maneuver, change
the layout. Do not add object-specific exceptions to make one puzzle work.

### Edges measured while building

These came out of playtesting the Gravity, Puzzles and Assessment courses added
in November 2026. Each is a measurement of the current build, to check again
before leaning on it.

- **Slides.** A slide ends where it meets ground shallower than about 33
  degrees. The player lands there at once, in control, with the forward part
  of the slide's speed: about 675 units per second off a 46.5 degree slide,
  760 off 55 and 400 off 70, well above a run's 410 on the shallower ones.
  Leave run-out room at the foot or end the slide in a lip. Until November
  17, 2026 the same slide stopped the player or kept some speed depending on
  the frame and on which way it faced; routes timed around that need checking.
- **Uphill.** Running uphill slows sharply above 35 degrees: about 312 units
  per second at 34 degrees and 122 at 45.
- **Force fields underfoot.** A blue field gives no automatic step-up and no
  lip to catch. Meet a walkable field with level footing at both ends, and do
  not rely on it to catch a short jump.
- **Floors under water.** A water field is at least 40 deep, and even 40
  slows a walk to about 110 units per second, under a third of a run. A
  flooded floor on a recovery route turns a short walk back into a long wade:
  the Security wing dropped its flooded cell for this. Keep standing water
  off routes a fall returns along, or make the way back short.
- **Elevators in places.** An elevator will not come down onto a robot
  standing under it: it stops and goes back up, so a robot waiting in its shaft
  waits forever. One whose plate is released pauses where it is, which in an
  untimed place can leave it out of reach on the next visit. The Assessment
  wing dropped its freight lift for both. If a lift is central to the room,
  give it a clear waiting area beside the shaft and an independent route up.
  Security uses a pressure plate on the car so it waits where the rider
  steps off. Full-height ladders beside the cells serve both galleries.
- **Climbing speed.** Ladders and ropes climb at about 100 units per second, and
  the pull-up at the top takes about a second more: a 420 storey is about five
  seconds. Keep climbs short where a route is walked often.
- **Rope swings throw far.** From a 560 rope, letting go on the first forward
  swing lands about 540 units on, and a later release overshoots by 300 more.
  Give a rope's landing a generous deck.
- **Lift columns.** A full-speed run passes straight through a column 160
  wide: board at a walk, stop inside, or widen it. A column whose top is level
  with a rim wall can hold a body bobbing against that wall; top the column
  out above the rim and keep it clear of any other field.
- **Weightless fields.** A body has no vertical control in zero gravity. Give
  every weightless field a sideways way out, and keep ceilings clear of it: a
  long hop that rises to a ceiling inside the field stays pressed there until
  the player steers back. A body flying flat out of a field falls flat and
  lands sprawled before it gets up, so a run straight across a floor-level
  plate ends in a belly-flop past its far edge; leave room there, or end the
  plate at a wall the body lands on weightless if the crossing should look clean.
- **Crates and ramps.** A crate shoved hard into the foot of a ramp can ride
  up it and rest tilted, off the plate it was on. Stop a crate with a vertical
  face.
- **Speed carries.** Running speed is kept through jumps, field boundaries
  and gravity flips, so a course of well-tuned contacts can finish under one
  held direction. Hold the direction of travel from the start and see where
  the run stops; if it finishes, the course has not yet asked for a decision
  (see [Scoring a jumping level](jumping-level-rubric.md)).

## 5. Put guidance and displays on the wall thoughtfully

### Graffiti is the voice of a hint

Use the existing red graffiti style for short, human advice near a decision:
“leave something heavy,” “ladder's out,” or “the clock stops. you don't.” Use
official text for functional labels such as a room name or destination.
These labels should read as painted facility stencils; reserve monospace machine
lettering for message screens.

A hint should point toward a relationship or overlooked possibility. It need
not narrate the solution. Place it where the player can read it before the
relevant action, from a safe position. A second, more specific hint can appear
near the difficult part if it earns its space.

Keep text brief. Rotate it with purpose and retain legibility. Avoid scattering
instructions across every surface or recreating a tutorial HUD on the wall.
Check the actual camera view: wall items render behind terrain and physical
objects, so an important sentence can become obscured. The play camera sits
closer than a room-fitting view (`CAMERA_ZOOM`), so a desktop window shows
about 1,440 units across (more only in very wide windows) and 800 to 900 units
of height, not the whole of a large room; place a hint,
meter or clock where it is in view when it matters rather than counting on the
room being seen whole.

Use L.A.B. crate stencils and wall stamps sparingly to suggest the place's
ordinary use. Crate branding is an opt-in appearance choice; plain crates remain
part of the same world. Keep facility marks separate from functional labels and
graffiti hints, with enough space that they do not compete with movement,
collectibles, clocks, or the advice a player needs to read.

Optional wires should read as thin cables mounted on the back wall. End them at
small wall terminals near the connected equipment, leaving a clear gap; avoid
heavy conduit or cables that run directly into a floor switch or moving part.
Keep exit terminals clear of both the indicator pole and the doorway. Wires
approaching from below should rise beside the exit assembly to a separate wall
jack, rather than ending on the pole.
Keep their paths quiet and clear of important lettering. Use the built-in soft gray-green
inactive and quiet green energized appearances to reveal cause and effect.
Color shows each source's signal; the destination may still be waiting for
other inputs. Keep the indication thin and still. A small, soft glow makes live
wires easier to see in Night mode; it should not overwhelm the center line.

Use a message screen for a brief machine status such as “OPERATOR CONNECTION /
NO RESPONSE.” Its dark frame and restrained green phosphor belong to the same
hardware family as clocks. Give it clear space and check its message at gameplay
scale, especially in Night mode. A screen can suggest that an unattended system
is still running; it does not need scrolling diagnostics, a reading delay, or a
large block of lore. Keep human hints in graffiti and destinations in official
lettering. Prefer one purposeful screen to a wall of competing readouts.

### Coin meters belong to an objective

Treat a coin counter as a small status display. It does not need to dominate
the room, sit beside every coin, or lie directly in the player's path. The player
does not need to touch a coin switch to activate it.

Prefer one compact, legible display in a deliberate position: a top corner of
the relevant room, above the goal, or beside the gate or lift whose threshold it
represents. “Top corner” means a useful camera view, not the far corner of a
large map that the player never sees.

If several thresholds control different mechanisms, make each relationship
clear through proximity and a short label where necessary. Group related meters
with consistent spacing. Avoid several unexplained bars that appear to measure
the same objective.

New numeric coin counters use a compact six-by-two-tile face, matching clocks.
Older progress bars remain supported: horizontal bars can be six tiles wide and
one tile tall, and the vertical form swaps those dimensions. Convert old bars
deliberately and review nearby text and terrain after the footprint changes.

### Clocks should be easy to consult and easy to ignore

Place a clock in a quiet corner, near a significant decision, or above the exit.
It should help the player judge the run without competing with a landing,
collectible, hint, or character silhouette.

One display often serves a small level. Large levels may justify additional
clocks at major rooms or return points. Every display shows the same time; each
extra clock needs a visibility reason. Current clocks have a fixed six-by-two
tile footprint, so make them unobtrusive through placement rather than assuming
they can be resized.

Clocks count up. The run itself warns of the power-down in its last 10 seconds
before D, with red clocks, a glow around the edge of the view and a double pip each
second, so no clock needs placing just to carry that warning. A level whose D
deadline is under 10 seconds warns for the whole run.

Compose clocks, meters, and text together, with consistent margins and clear
space around them. Inspect them at gameplay scale, including while moving.
Cleanliness comes from fewer purposeful elements and disciplined use of the
existing palette, textures, and text styles.

### Light the stations, not the shadows

In a night room, give each place the player works one lamp and leave the travel
between them dim. A beam is narrow near its fixture and runs until it meets
terrain, so mount the lamp high (under a pipe run or a ceiling) and let the pool
take in the whole station. Do not answer each shadow with another lamp: Return
Address first shipped with 16 identical lamps, and their cones tiled the wall
into a sawtooth that cut through every sign. Six lamps, one per station and one
at each track field, read as a plan.

Compose each station as a stack on its lamp's centre line: the lamp, whatever
name or status display the station needs, then the machine. Keep lettering wholly inside a pool or wholly
outside it; a cone edge or a platform's shadow crossing a stencil splits it into
two tones. Message screens keep their own glow, so size them to their words
(at font size 20, 12 units a character and 26 a line, plus 24 of frame) and let
them sit in or out of the light as the layout allows. Use one size for place
names and one for control labels through a level.

End every force field on something: a floor, an underside, a corner. A beam
whose emitter hangs in open wall looks unfinished, and one running down the face
of solid terrain does nothing there. When a switched lamp is the only light on a
station, it is also that station's power indicator; say so in the level's note.

### Wing doors open together

Use Always open for ordinary course doors and Always on for their
spotlights. The sole exception is Ascent. Its door and gallery lights
switch on together after any three of the other four Assessment courses
are passed. Painted numbers can
suggest a route. Keep the doors, numbers and lamps aligned. The way to each
door must work on a first visit, including any ropes, fields or basins.
A pass can light a clearance lamp or open a shortcut. Keep the ordinary
route usable with no passes, even on the way back from a direct link.

Place a numeric level switch above each Concourse bulkhead. Wire its door
and any barriers around that door to the same switch. Count distinct course
passes across the facility so extra passes in early wings let players skip
more courses later. Check the doors from a fresh save, one pass short and
at the threshold, including a route that skips a later wing entirely.
See [the facility spec](jumping-facility.md) and
`tests/jumping-hub-door-order.test.mjs`.

## 6. Build more small chain reactions

Rube Goldberg situations fit this game: the player sets something in motion,
sees why the next thing happens, and uses the result. Start with a short chain of
two to four visible consequences. Complexity should come from relationships
between familiar objects.

These are patterns to prototype and playtest, not prevalidated layouts:

| Pattern | Possible sequence | The player's decision |
| --- | --- | --- |
| Delivery chute | Coins open a horizontal gate supporting a ball; the ball rolls down a canted surface into a plate's receiver; the plate powers a lift. | Prepare the route, then collect the final coin and board. |
| One switch, two consequences | A parked crate opens a door and retracts a bridge. | Restore the crossing, or use a rope and keep the door open. |
| Weight handoff | A released ball takes over a plate from a crate. | Recover the crate and use it as a step elsewhere. |
| Power interruption | EMP pauses machinery while a loose ball continues rolling into position. | Choose when to interrupt the machinery and where to be when it resumes. |
| Remote exit | A delivered object presses a separate plate connected to a switched exit. | Arrange the delivery, then travel to the doorway. |

The chain should be understandable in motion. Show the first cause and its
immediate effect together where possible. For a larger machine, let the player's
route reveal each connection. Provide a safe place to observe a first activation.
Avoid requiring a camera-wide search for an unseen consequence.

Give moving props generous ramps, bounded receivers, and stable resting places.
Size a plate receiver around the object's actual resting contact: a ball loads
the floor beneath its center. Put a physical stop where a freely rolling ball
will remain on the plate; do not depend on the player's hands braking a downhill
delivery or on the ball's silhouette merely overlapping the plate. Check the
receiver after the player releases and walks away.
A chain should tolerate ordinary variations in contact and arrival time. Exact
corner impacts, lucky bounces, and dependence on a bot's initial patrol phase
make poor mandatory links. Test from a fresh load and repeated restarts, with
slightly different inputs.

Keep the player involved: preparation, release, boarding, interception, or taking
a newly opened route. Watching a satisfying short reaction is a reward. Waiting
through a long automatic sequence on every gold attempt is a tax.

Use the logic the game actually has. Coin thresholds share the level's collected
count, do not spend coins, and latch once powered and reached. Switched items
default to OR; choose AND for all connected inputs or XOR for exactly one,
optionally reversing the result. One switch can control several mechanisms.
Use a dedicated logic relay for intermediate combinations that need no visible
world object. Physical items can also relay their result when their ordinary
behavior earns a place in the puzzle. Logic nodes are invisible during play,
so make their causes and consequences readable through the actual buttons,
lights and mechanisms. More elaborate sequencing can come from geometry and
motion; programmable delays are not supported.

For reusable circuits and their route, recovery, and playtesting criteria, see
[Button and light puzzle specifications](jumping-logic-puzzles.md). The seven
components cover lamp patterns, agreement, load counts, grouped selections,
load handoffs, changing a crossing into an exit configuration, and buoyant levers
that react to water or grav lifts.

### A puzzle must be reasoned out

A puzzle course earns its place only when the player has to think before
acting. Four Lamps (16 lamp states, toggles you can stamp on and off for free),
One or the Other (two toggles, explained by its own graffiti) and Handoff
("leave something heavy") left the campaign because stepping on everything, or
reading the wall, solved them. The Waterlines stayed: each plate fills one shaft
and drains the next, the water moves slowly, and the robot rides it, so a wrong
move costs time and undoes progress, and the player plans an order instead.

- Make actions cost something: travel, time, a carried object, a water level or
  a position that is slow to restore. Free, instant, reversible toggles invite
  brute force; a small state space is solved by exhausting it.
- Couple the effects: the move that helps one condition should disturb another,
  so the obvious first move is not the answer.
- Put the robot's body in the puzzle: where it stands, what it carries, which
  way gravity pulls, and what it can still reach after acting.
- Never state the solution on the wall. Graffiti may point at a mechanism or a
  consequence; it must not tell the player what to do.
- Hard puzzles belong in the required Puzzles wing, with no enemies and generous
  C and D deadlines, so slow reasoning still passes (see
  [the facility](jumping-facility.md)).

Connections are optional. A switch may serve as a coin meter without activating
anything, and a gate, platform, or switched lamp may remain unconnected. Give
these objects a considered role in the layout; saving and playtesting must not
require wiring every object or invent a connection on the author's behalf.

Choose each plate's behavior deliberately: Pressure needs a continuing load,
Switch preserves a completed action, and Toggle allows the player to reverse it
after releasing and pressing again. Make the consequence legible, especially
for an initially on Switch or Toggle. A Switch that starts on can make a shutdown
permanent until restart; its depressed plate marks the completed action.
Exits default to Always on; a locked exit needs an
explicit switch connection. Use Always on for a continuously cycling lift when
operating a switch adds no meaningful decision.

EMP pauses mechanisms and shovers globally for five seconds. Coins still count,
but a newly reached coin threshold waits for power before switching; an already
latched switch stays latched. Always-on exits remain open; switched exits follow
their inputs, including a Pressure plate turning off. Loose props and the player
keep moving, and stopped machines and bots remain physical obstacles. These
rules can create a puzzle, but should not become a hidden exception needed to
understand an introductory one.

## 7. Make time a route choice

Use collectibles to change decisions, not just decorate the fastest path. A
stopwatch can reward a detour before a long traverse. A time refund can reward
returning through a difficult room after time has accumulated. A visible penalty
can make a shorter passage a real tradeoff.

Respect the differences: the good stopwatch pauses the clock for ten seconds;
a numbered bonus removes up to its value from elapsed time, stopping at zero.
Unused refund is lost. A numbered penalty adds time, and the bad stopwatch makes
the clock run at twice its normal rate for five seconds. EMP affects machinery,
not the clock.

Coin thresholds can gate time rewards in tiers. Cage each reward in blue force
fields switched off (Reversed) by its coin switch, rather than behind gates: a
glowing cage reads as locked. Keep a shut cage passable, above the running line
or low enough to hop, so a missed tier never blocks the route. Give the exit its own, lower coin requirement that
every line meets by collecting what lies on it, and show that requirement where
the level begins as well as at the exit.

Place harmful collectibles where the player can see and evaluate them before
contact. Avoid concealing them behind attractive pickups or putting an
unavoidable surprise penalty just before the exit. A deliberately costly route
should advertise its cost.

Avoid handing out enough clock suppression to make a level's timing meaningless,
unless that is the level's explicit, satisfying discovery. Record both clock time
and real play duration when tuning a level with time effects.

Set grade deadlines from completed runs, including the approach into the exit doorway.
Activating a switched exit opens it; scoring locks when the player enters
the doorway. An object can activate a connected plate, but it cannot complete that final
journey for the player.

Grade times are whole seconds: the studio's fields reject decimals. When two
lines sit less than a second apart, separate them in the layout rather than
with a fractional deadline.

- **A:** an attainable, demonstrated run with a good plan and confident
  execution. Do not require unexplained physics tricks or perfect luck.
- **B:** a sound route with some hesitation, extra travel, or a modest
  recovery.
- **C:** a reasonable learning run that still has momentum.
- **D:** a realistic first completion, including time to read the room and make
  a considered recovery. It must still require purposeful play, rather than
  making the deadline irrelevant. Tune this separately for each level.
- **F:** the D deadline has expired and the level powers down. The room
  lights cut out, coins and every clock collectible vanish, and powered devices
  stop as in an endless EMP, but the exit opens and glows. The player can leave with an F, keep
  exploring with water, ropes, ladders and loose objects, or restart. This run
  cannot earn a pass, even after a time refund. A gate or lift that
  stops in the way of the exit leaves restart as the only way out; that is
  acceptable.

Campaign progression requires D or better, except untimed story sequences.
Clocks show the current grade and time remaining until F; at F they dim at zero.
Locked picker slots reveal only their number and locked status, never a name,
thumbnail or action that exposes the level. The authoring library remains available.
For the
fixed source groups, point values, and permanent unlocks used by optional
advanced areas, follow the [certification rules](jumping-campaign.md#optional-advanced-areas).

Tune each level individually. Automatic multipliers cannot account for lift
cycles, refunds, or alternate routes. Clever solutions within the game's rules
are welcome; they are a reason to evaluate the level, not automatically patch
the shortcut away.

For D, budget time to understand the level's new decision and recover from a
couple of ordinary mistakes. Count the actual return journey after a fall,
another lift cycle, correcting a load, or reversing a mistaken switch choice;
do not just add a few seconds to the expert route. Later courses can rely on
skills already taught, while allowing time to understand their new combination.
Check a route without perfectly timed refunds or stopwatches when those rewards
are optional. Do not make the next unlock depend on knowing the fastest line.
The [D-time review through World I](jumping-d-time-review.md) records the current
deadlines, reasons, route evidence and remaining playtest limits.

Keep normal-control recordings of measured routes against the current level
files, and replay them from a fresh start after movement or puzzle changes.
Capture the reviewed layouts alongside long-lived regression recordings in
`tests/fixtures/` so Studio edits and retired courses do not break old physics
checks. Keep those checks distinct from fresh audits of the current catalog;
passing a captured route does not certify a subsequently edited level.
Include required cargo deliveries and continuing plate loads in the evidence.
Give A some execution margin beyond a reproducible input recording; it is
a demonstration of attainability, not a substitute for playing at normal speed
or reviewing readability and enjoyment.

If a recording is much slower than an author's or player's completed run,
investigate their route before relaxing medals. A successful recording alone
does not establish a fluent gold route.

## 8. Reuse good patterns, not entire answers

| Reference | Pattern worth carrying forward |
| --- | --- |
| [First Leap](../public/levels/jumping/00.json) | A direct challenge and a recovery ladder that preserves the original problem. |
| Cross Purposes (retired reference) | One action helps access and complicates the crossing. |
| [Turnaround](../public/levels/jumping/07.json) | Travel outward to change the route back toward the goal. |
| [Tower I](../public/levels/jumping/Tower.jump-level.json), [Tower II](../public/levels/jumping/Tower%20II.jump-level.json) | Repeated architecture with different local connections, props, and access problems. |
| [Coins](../public/levels/jumping/Coins.jump-level.json) | Shared coin progress unlocks different stages of the same place. |
| Night Shift: Valve One | A moving-platform crossing with a useful recovery path and a timing decision at departure. |
| Night Shift: Nothing to Declare | Coins and a weighted plate offer materially different solutions. |
| Night Shift: Tower of Receipts | A large vertical journey with a return route and late refunds that give descent a purpose. |

Night Shift is a local authoring reference, not a required repository
asset. The lesson is its structure. Display placement, difficulty, and timing
still deserve review when reusing a pattern.

## 9. Author, play, simplify

1. Write the place's purpose and central decision in one sentence. Identify what
   the player already knows and what this level adds.
   For a campaign level, also identify its training purpose, present condition,
   chapter position, and contribution to the journey toward the outside.
2. Sketch ordinary access, a faster or otherwise different solution, and
   recovery. Identify any intentionally broken or locked connection.
3. Build and play the routes with minimal geometry. Verify that both the
   comfortable and ambitious approaches work before adding complications.
4. If the idea calls for an interruption or chain reaction, add it. Check that
   its cause and consequence are legible and that machinery has room to operate.
5. Place purposeful coins and time effects. Compose graffiti, meters, and clocks
   in actual camera views. Apply materials consistently.
6. Test successful runs, mistakes, and alternate solutions. Record medal evidence
   and revise anything that relies on luck or a fragile interaction.
7. Remove objects, text, and empty travel that no longer earn their place.

### Review before calling it ready

- Can a new player see the immediate opportunity and understand the first
  obstacle without being told the whole solution?
- Does the ordinary route make sense? Is its interruption intentional and
  visible? Does another route offer a meaningful difference?
- Do falls, missed boarding attempts, and misplaced props have understandable
  consequences? Are required recoveries actually usable?
- Can every required jump, crouch transition, hang, rope exit, and object move be
  performed with normal controls from a fresh start?
- Do chains reset reliably and tolerate variation? Test riders, obstruction,
  early and late arrivals, and EMP expiry where relevant.
- Are hints readable before they are needed? Are displays compact, deliberately
  placed, and clear of important movement and silhouettes?
- Has someone completed the intended route and each advertised alternative?
  Has a real gold run reached the doorway within the threshold?
- Is it enjoyable to replay? Is any frustration caused by a decision or a
  demanding move, rather than unclear collision, prolonged waiting, or clutter?
- For a campaign level, does its place and condition fit the canon? Does a valid
  D-or-better completion advance the required route? Are optional
  certification requirements visible and separate from that route?
- For the opening and finale, have their story beats, input, scoring boundaries,
  and presentation been reviewed against the campaign and outdoor briefs?
- What can be removed without weakening the idea?
- Does a run that only holds the direction of travel stop somewhere? Has
  someone who did not build the level scored it against
  [the rubric](jumping-level-rubric.md)?

File validation and automated route checks are valuable, but do not establish
fun or legibility. Play at normal speed as well. Add regression coverage for
bugs found during playtesting, and keep level design within dependable shared
mechanics.
