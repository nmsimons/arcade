# L.A.B. Experiments — Puzzle expeditions

**Design proposal · December 14, 2026.** Seven level briefs for prototyping.
Names, campaign placement and wall copy are working drafts. Set grade deadlines
only after completing the routes.

The robot learns how to pass the tests, discovers how the tests were built,
then uses that knowledge to find its way out. Give the player the same discovery
through movement. A good test of a room is whether someone can describe its
story by telling a friend how they got through it.

Use [Making a fun jumping level](jumping-level-design.md) for design and
review, [the campaign](jumping-campaign.md) for canon, [the facility](jumping-facility.md)
for progression, and [level files](jumping-levels.md) and
[contacts](jumping-physics.md) for the current implementation. A **proposal**
below needs new work. A **trial** combines existing features in a way that
still needs proof. Return Address is playable. The other six briefs remain design hypotheses.

## The collection

| Level | What the player has to work out | Proposed home | First thing to prove |
| --- | --- | --- | --- |
| [Return Address](#return-address) | How do I run two stations with one crate? | Puzzles, timed | The order of the transfer changes the return trip |
| [Two Person Job](#two-person-job) | How can I leave my post and keep doing my job? | Puzzles, timed | A load handoff that frees a useful object |
| [The Rigging Loft](#the-rigging-loft) | Which crossing can I afford to lose? | Construction practice, timed | A released rope creates a better second route |
| [The Reservoir](#the-reservoir) | What must I put in place before I flood this room again? | Untimed expedition | One basin worth visiting at three depths |
| [Night Shift](#night-shift) | Where should I be when the line starts? | Untimed expedition | The same factory plays well asleep and running |
| [First Service](#first-service) | How do I catch a service I have to operate myself? | Untimed expedition | A street, its backstage and a moving connection |
| [The Other Side](#the-other-side) | Can I navigate a familiar course from behind its walls? | Late untimed expedition | Recognizing Orientation before seeing the pod |

Keep the quick courses. Prototype these separately. For a campaign trial, use
optional doors off the existing facility, with a clear return to the concourse.
Construction practice could sit in an optional annex. Keep the Puzzles wing
enemy-free. No expedition contributes to evaluation, gates the escape or
reveals the outdoor landscape early. The proposed order of discovery is freight
and staffing, rigging and waterworks, factory and street, then the observation
gallery before Ascent. Every story beat must still work if a player skips one.

### How large should large feel?

| Format | First exploration | Familiar route | Scoring |
| --- | --- | --- | --- |
| Short course, for comparison | 1–3 min | 10–45 s | Existing grades |
| Large puzzle course | 5–12 min | 1–3 min | Grades from completed runs, generous thinking time |
| Expedition | 15–30 min | 3–8 min | Untimed, persistent, no grade |

These are pacing targets, measured in real play time. Cut a wing if players
understand the rest of the route and are just walking it. Keep a short,
exhilarating run after a hard decision so players get to enjoy their solution.

An expedition is a design format. Use an existing untimed finishable level for
a single journey, or a facility area with bulkheads for a place that connects
other places. Decide which before wiring progression. A useful starting shape
is a central landmark, two intersecting loops and a final crossing through
familiar space.

```text
                   observation deck
                     /           \
                rooftops       control room
                   |               |
    entrance — central hall — freight shaft
                   |               |
                pump room —— reservoir
                     \           /
                       old works
```

- **First visit.** Show the destination, the obstacle and one local thing the
  player can change. Frame the first consequence with its cause. Let the player
  inspect it from safe ground.
- **Second visit.** Change what the body can do at the landmark. A reservoir
  becomes a stairwell. A bridge becomes a swing. Show the next destination
  from the new elevation.
- **Last visit.** Let players combine things they arranged earlier. The fastest
  line should reward foresight as well as execution.
- **After leaving.** The [saved world](../src/games/jumping/areaState.ts)
  remembers loads, switches, mechanisms, water and released anchors. Plan for
  the player to approach again from a door. A ladder, return channel or
  unlocked passage must reconnect that door to the work. Never rely on a
  particular moving platform phase, loose object's velocity or pursuing robot
  surviving a visit. Test any changes to authored files on fresh saves because
  edits invalidate that level's saved state.

## Return Address

**Playable · December 14, 2026.** [Return Address](../public/levels/jumping/Return%20Address.jump-level.json)
is the sixth optional Puzzles course. Passing Loopholes starts the last pump
and lights the door. The course uses existing mechanics throughout.

**Revised · December 15, 2026.** A studio edit made Transfer a held plate,
narrowed Send and Receive, removed the tank's two crate stops and took out
the story screens, the handwritten note and the place names. The mechanics
and times below describe the revised course. The two story paragraphs
describe the screens of the first build; the wall now carries only the
MAIL and POWER lamps and the plant's labels.

**Last collection.** A handwritten order asks Len to shut down every bay.
One piece of internal mail never left Dispatch. The hatch beneath the MAIL
and POWER lamps is the way to Records. A letter waits there, addressed to
someone who was supposed to be on the last bus.

    entry   ─ swing ─ Fill   ─ catwalks and Transfer ─ Drain ─ swing ─ climb
    hatch                 Send   ← cradle →   Receive                 Dispatch
      ↓       cup ← west field ←──── mail track ←──── east field ←──────┘
    Records ─── letter ─── exit

**The puzzle.** Send powers the distant field under Dispatch. Receive
powers the field by the cup. The supply crate can hold either contact.
Send only matters while the capsule passes the first field. Receive must
stay powered after the capsule arrives to keep the hatch and exit open.
Dropping into the tank lets the player see the wiring and the lower track.

1. Swing over the receiving pit and leap between the two upper platforms
   above the pumps. Catch the long rope, land on the shelf below Dispatch,
   jump back to the steel step and reverse again to reach the chute.
2. The terminal says the last bus has gone. Vault the capsule and push it
   left. The blue cover supports the robot while the mail drops through.
   Leap back to the rope. The capsule rolls under the plant until the west
   field catches it.
3. Stand on Fill to float the crate clear of the cradle's path. Drop onto
   Transfer between the two high platforms and stay on it. The cradle
   moves only while the plate is held and waits wherever you leave it.
   Step off when it is under the crate, drain to set the crate down, then
   hold Transfer again to carry it across.
4. Float the crate off at the far end. Hold Transfer until the cradle is
   clear and drain again. The crate settles on Receive. The capsule
   reaches the cup and the two lights over the hatch come on. Swing back
   and drop into Records.

**Crate first.** The east field catches the capsule instead. Drop into
the dry west well and stand on Send yourself. Once the capsule passes the
field, climb out. Both orders work without resetting the machinery. Both
rope pits have ladders. The cradle pauses at each end of its travel, so
every trip costs a few seconds of standing on Transfer. The full tank
works, so there is no need to guess a precise water depth. Swimming
behind the floating crate moves it too slowly to replace the cradle.

**What the delivery reveals.** After shutdown, 01 tapped twice on the
glass, a knock Len recognized. Len wired its charger to the sump. The
player has just operated the machinery that could have woken them in
Orientation. This is Len's account in a letter Mara never received. The
automatic recovery cycle still supplies the power. Neither worker's fate
is known.

| Fresh run with ordinary inputs | Clock | Grade |
| --- | ---: | --- |
| Dispatch first, recorded controls | 66.82 s | A |
| Transfer first, stand on Send | 69.41 s | A |
| Miss the first rope, climb out and retry | 76.18 s | B |

The deadlines are 75, 105, 160 and 300 seconds. B allows a detour, C allows
several wasted cradle trips, and D leaves time to inspect the wells and
experiment. These three runs were played in the headless simulation with
ordinary inputs; the revised course has not had a browser keyboard run.
The [recording](../tests/fixtures/jumping-builtin-medal-runs.json)
and [route tests](../tests/jumping-return-address.test.mjs) cover completion
and recovery. Desktop and portrait views were checked on the first build.
A first-time player still needs to try judging the cradle from Transfer,
where the west end of its path can be offscreen. Touch and controller
feel remain unreviewed.

## Two Person Job

**Plant maintenance.** Two galleries face one another across a machine.
Identical workstations are labelled A and B. One bears the note *I'll do this
side.* From A, see the empty station opposite and both status lights.

1. A crate on the A floor plate powers a blue catwalk to B. On the far side
   the upper service hatch is out of reach. Its footprint suggests a step the
   size of the crate just left behind.
2. From B, release a ball into a chute returning to A. It settles on a second
   plate wired in parallel with the first. The ball comes to rest next to the
   crate. Both lamps light. The catwalk now stays up when the crate moves.
3. Get the crate to B. A blue catwalk supports the player alone, so use the
   solid freight deck below. The A circuit also powers the freight lift.
   Retrieve the crate at B and use it as the step to the hatch.
4. At the hatch latch the B switch. The exit needs the A circuit and B
   together. From the final balcony, see the ball still working the other post.
   The second note, *Where are you?*, is visible on the return crossing.

| Load at A | Catwalk and freight lift | What the player learns |
| --- | --- | --- |
| Neither | Off | Leaving the first plate cancels the crossing |
| Crate only | On | The player can reach B but needs the crate there |
| Crate and ball | On | Both loads have a visible independent signal |
| Ball only | On | The crate can travel while the machine works |

**Faster line.** From a narrow maintenance ledge, reach the ball release
before moving the crate. Send the ball first, then take the crate directly to
the freight deck. Retain the need to operate both stations.

**Recovery and trial.** A fixed stair from the lower deck reaches A even
with power off. The ball lands in a bounded pocket clear of the crate's path.
Test unloading midway through a lift trip, dropping the crate from the blue
span and pushing it off the landing in both directions. If the hatch can be
reached by a skillful wall jump, time that route. If simply walking the floor
plates solves the room, redesign the handoff. Compare the retired Handoff
lesson in [the design brief](jumping-level-design.md#a-puzzle-must-be-reasoned-out).

## The Rigging Loft

**Construction training.** An unfinished tower has three open bays. From a
low scaffold, see tied lines overhead and a high platform with no ladder.
A chalk mark beside each releasable end matches its switch. Keep the fixed
anchor and the likely hanging path in view.

- **Practice bay.** Cross a short tied line, then release its near end from
  the far platform. Drop to the deck below and climb the hanging line back
  up. Let the player learn the permanent change in safety.
- **Working bay.** The tied span gives access to a side gallery. Its switch
  extends a solid loading bridge across a gap. Push a crate across to hold
  open the hatch above the fixed anchor. Releasing the span creates the
  climb to that hatch. Release early and reaching the gallery requires a
  longer circuit up the service stairs. Use a horizontal gate wired in
  reverse for the bridge. Keep a recovery lift under the gap.
- **Crown.** A breakaway line catches the player above a broad catch deck.
  As it swings, the hanging ropes created earlier come back into view. Link
  those swings to reach the top. A note at the last anchor reads *Leave the
  rigging up. Back tomorrow.*

**Faster line.** Use the swing from a breakaway anchor to skip an intermediate
landing. For a deliberate mid-traverse release, trial a rolling ball hitting
a latching switch while the player rides the line. A player arriving late
must still be able to catch the hanging rope.

**Recovery and trial.** Sketch every bay with both anchors tied and with its
release spent. Test all orders accessible to the player, including an immediate
drop, a missed swing and a climb from below. Keep ladders to the last useful
deck. A switch releases a specified end once. Choosing either end at runtime
would require a new rope feature and is outside this design.

## The Reservoir

**Flood control.** Enter on the upper rim of a basin roughly three Tower
heights deep as a first scale study. A single striped pump column passes
through the drowned offices and down into the old works. Keep it visible from
every bank. The high outlet is almost reachable. Its dark lamp is wired to a
ceiling contact in a narrow, empty cargo well.

| Visit | What becomes possible | What the player gives up |
| --- | --- | --- |
| Full | Swim to the gallery and start draining | The lower crate floats above its guide rails |
| Middle | Steer the crate over the inspection shelf and open a guide gate | The surface no longer reaches the exit gallery |
| Low | Push the grounded crate along the shelf into the open well and latch the refill control | Swimming can no longer bypass the broken stairs |
| Full again | The crate rises against the contact, lighting the outlet. Ride the water up the adjacent open shaft | The dry maintenance route disappears underwater |

The height sequence must have a physical reason. Set the shelf so it catches
the crate as the surface drops. At middle depth the inspection landing gives
easy access to the guide control. A gauge stops the first drain at the shelf.
Opening the guide enables the second drain. At low water a gauge permits the
bottom service gate to open. A diver may scout the machinery early. Use actual gates and
contacts for restrictions, since the robot can swim underwater. Put a low
control where a dry worker could reach it.

**Faster line.** Dive to the guide control early, position the floating crate
over the shelf and drain past the middle stop in one operation. Alternatively
climb the service structure during refill to meet the surface at the top.

**Recovery and trial.** Use a landing at each mark, with a reachable pump
control and a fixed service spine. A missed alignment drains back onto a wide,
level work floor with access to both sides of the crate. Try partial drains,
a tilted crate, swimming underneath it and leaving during refill. Prototype
the [ceiling contact](../tests/jumping-ceiling-plates.test.mjs) under buoyancy
before building the tower. If unreliable, float the cargo to an upper shelf
and let the player push it onto a dry pressure plate. A depth gauge alone
would lose the cargo puzzle.

**Reveal.** Each descent exposes another repair attempt. Pipes bypass a
damaged section, then a second bypass goes around the first. At the bottom,
a stencilled *TEMPORARY FLOOD MITIGATION* and a little red *temporary*.
On the ascent the water swallows the note again.

## Night Shift

**Production training.** Enter through a stationary assembly line. The
stopped freight lift is a floor, the open scanner a shortcut and the sorting
pit a place to walk. Show the exit high above the entrance. Three dormant
indicators sit beside it. The working title is independent of the local
Night Shift level collection.

| Start | Local consequence | How it changes the way home |
| --- | --- | --- |
| Freight | The floor rises, exposing a lower service run | Board the returning lift to reach the overhead walk |
| Sorting | Sideways gravity sends a ball to a wall plate | The same wall becomes a running surface to the next bay |
| Inspection | The scanner blocks the old passage and starts the transfer deck | Jump from the deck to the exit gallery above the scanner |

Allow freight and sorting to start in either order. Starting freight first
gives access to a high loading point. Starting sorting first sends the ball
to a lower catch where the lift can pick it up. Make the two routes converge
on the same receiver. The scanner draws power only with freight on and the
ball at the receiver. A separate inspection toggle lets the player choose
which side to occupy when the floor starts moving.

**Faster line.** Stage the ball at the high ramp before startup, start sorting
from the upper gallery and board the first outbound deck. Measure the time
saved against simply riding the lift.

**Recovery and trial.** Put paired inspection controls on opposite sides.
Keep a fixed stair clear of the lift and a catch tray under the sorter.
Turning off sideways gravity drops the ball back to a reachable tray. Test
the low pickup, the wall plate under sideways load, field boundaries, a
missed deck and returning with all systems on. No required grips or pushing
while walking on a wall. If rolling cargo and a rider interfere, separate
their lanes with a blue field.

**Reveal.** Begin with room tone. Each restart adds the sound of one real
machine. On the last crossing the factory is lit and running, delivering
to an empty collection bay. Let the player stop there and listen. A single
finite delivery suffices. A perpetual supply of new balls would require a
feeder or a physical recirculation loop.

## First Service

**Residential mobility simulation.** Build a full-size practice street under
an industrial ceiling. The player enters from a service tunnel at pavement
height. The shop, houses, footbridge, roadworks and stop should read as a
neighborhood before the first roof climb reveals the braces holding it up.

```text
       overhead work lights        exposed steel ceiling
          roof path ───── bridge ───── backs of houses
             ↑               │                  ↓
  tunnel → stop A ─── shop / stop B ─── depot / stop C → departure
             ↓          shutter                  ↑
           drains ─── substation ─── service stairs to B
```

1. **Before dawn.** The departure platform is across a missing bridge span.
   The shuttle is parked out of reach. Follow the dead streetlight cable
   through the storm drain to a flooded substation.
2. **Restore service.** Drain the switch room and latch power. The lamps come
   on, the inspection barrier closes across the original shortcut and an
   empty platform sets off overhead. Provide a dry stair to B. On later
   visits call the shuttle at A to bypass the drains and return to B.
3. **Find the connection.** At B, the player can board for C, but the shutter
   at C only opens if the route plate at B is held when the car docks. Riding
   alone teaches the problem. The shuttle comes back. From the roof of the
   shop, find the hollow back of the adjacent house and slide a training
   crate down its service ramp to hold B.
4. **Morning commute.** Take the now-open route to the high departure deck.
   Frame the empty stop below and the lights above. The official sign reads
   *RESIDENTIAL MOBILITY SIMULATION / MORNING COMMUTE*. Underneath, *I hate
   Mondays.*

**Faster line.** Stand on the route plate until the empty shuttle docks
at C. Its arrival lights a matching lamp beside the player's feet. Leave
the plate and race over the roofs during the stop at C. Use the parked car
as the last step up. Both routes answer the same question about
who stays behind. Keep the return service independent of the shutter.

**Recovery and trial.** The shutter guards the landing beyond the shuttle's
travel. A missed connection costs a short roof loop or a return trip. A crate
that overshoots stops against a wall with a push lane on the far side. Keep a
stair to B from both ends after power returns. Check a revisit with the shuttle
at each stop, the shutter closed, the crate displaced and the drains empty.

**Scope.** First build a two-stop B–C shuttle with an existing horizontal
platform. Wire the shutter directly to B for this version. Use a direct
roof jump from the house braces to the far side of the shutter as its expert route.
The full A–B–C service and empty-shuttle solution use the proposed station
controls below. Test street recognition with terrain, installed lights,
blocked doors and stencils before commissioning facade art. There is no real
sky, natural ground or working bus here. Save those for the actual escape.

## The Other Side

**Course maintenance.** Enter through an unmarked service passage after
players know the training rooms. Preserve their proportions, familiar
mistakes and sightlines. Each recognition should help the player predict
something useful about the machinery ahead.

| Seen during training | Discovered behind the wall | What the player does |
| --- | --- | --- |
| The tutorial pool and broken floor | Underfloor pipework and an overflow gallery | Lower the water to open a gauge-controlled inspection gate |
| The giant branded crate in Leaps and Bounds | A loading well beneath the crate's familiar position | Raise the service lift, then cross beneath it |
| The jammed Concourse door in Orientation | The failed approach and an improvised service passage | Follow the passage above the training hall |
| Charging bay 01 | A viewing platform overlooking the empty cradle | Walk back into the opening room under player control |

**Ordinary route.** Take the lower inspection loop, park the lift from the
side and ascend behind the wall to the observation platform. The final
walkway enters from above the first room. Leave the sightline quiet. No
score, lore screen or new objective appears over the pod.

**Faster line.** Before draining the pool, swim to a high overflow ledge.
Use a maintenance rope to reach the lift's upper control and approach the
observation walk from above. Preserve the same final reveal.

**Recovery and trial.** Put lift controls outside its sweep on both decks.
If it stops in the opening, the player can resume it from safe ground. A
fall leads to a service ladder or the old pool. Check high and low water
and every lift stop from the arrival door.

**Continuity.** Use [Orientation](../public/levels/jumping/Orientation.jump-level.json)
and [Leaps and Bounds](../public/levels/jumping/LAB.jump-level.json) as
geometry references. Their jammed doors are artwork. Keep them jammed.
The giant crate belongs to a resettable course, so show the well and stencil
without promising that a previous run's crate position carries across maps.

Prefer a real bulkhead connection into a new observation landing in
Orientation. [Door arrival](../src/games/jumping/facility.ts) already shows
the original pod empty. Protect the first awakening, the response unit's
first encounter and the original route to the concourse. Check both
directions on fresh and returning saves. Adding a door changes Orientation's
save fingerprint. If the connection would expose a premature shortcut,
trial the separate observation view proposed below before touching the
opening. A seamless view between levels would require new rendering work.

## Recurring stories

Let the player uncover these in any order. Each scene should stand on its
own with the writing hidden. The staff left, the robot chose to leave, and
the cause, date and human outcome of the collapse remain open.

### The maintenance worker

Repeat a small handwriting habit, like a sloping underline beneath the last
word. Keep the existing *Do not move crate* joke. In freight, try *Who keeps
moving my crates?* At the reservoir, an old note reads *Lost two more to the
water.* Later, a row of buoyant crates has been left in guide bays so a flood
creates a crossing. The player benefits from someone's work without learning
who they were or whether they made it out. A distinctive new handwriting
asset is optional. Start with the current red graffiti.

### The other awakening

Echo the two unanswered terminals in Orientation. Let the response unit's
continued work contrast with the player's choice to leave. Trial one **optional
Security encounter**, separate from the seven routes. A pressure plate in a
lit holding bay powers a crossing while the hunter occupies it. Lure it onto
the plate and take the crossing, or take the long overhead route. From the
far bank, the player can see who just helped. Pursuit resumes naturally.

The [plate logic](../src/games/jumping/challenge.ts) accepts humanoid actors.
Test the time spent on the plate, an unattended patrol, escape from either
side and a return visit without the hunter. If the moment is too brief, put
a Switch there that drops a tied rope. No friendly AI or compulsory capture
is needed. Keep the identity of the recurring unit consistent.

### Signs of daylight

Progress from the simulated morning, to growth by a leak, an unfamiliar
sound in a vent, a real shaft of light and finally a narrow glimpse of
vegetation. Use indoor lighting and enclosed backgrounds. Reserve the broad
sky, landscape and departure for [the outdoor finale](jumping-outdoors.md).
Growth artwork and a localized outdoor sound source are optional additions.
Check that each clue remains visible or audible during normal movement.

### Procedure continues

Use official lettering for destinations, phosphor screens for machine status
and red graffiti for human reactions. Choose one contradiction at a time.
*PLEASE USE STAIRS* over a collapsed stairwell or *ASSESSOR WILL RETURN
SHORTLY* in an abandoned gallery can carry a scene. If the empty room already
lands, omit the joke. Keep the status static unless the player can actually
change it. Never hide a required instruction inside a punchline.

## Mechanics and production changes

Build the smallest room that can settle each uncertainty. For new behavior,
use a shared device with editor support, validation, serialization, save and
restore, and regression coverage. Keep authored layouts in runtime JSON.
Do not special-case a level ID in physics or rendering.

| Need | Current capability | Decision |
| --- | --- | --- |
| A door that removes a bridge, shared controls, load substitution | Pressure, Switch, grouped Toggle, reversed outputs, AND/OR relays | Use existing [circuit patterns](jumping-logic-puzzles.md) |
| Separate cargo and rider, then reunite them | Blue supports the player, red blocks props and mechanisms | Existing. Check both powered states and blocked reactivation |
| A moving operator station | Plates mount on lifts and platforms and accept riders or cargo | Existing. Trial a crate keeping the deck powered after the player jumps off |
| Delivery arriving after the player leaves | A ball travels under gravity down a bounded chute | Existing. Supply a catch for late arrivals. No scripted delay |
| Rope converted from crossing to swing | One specified anchor releases by switch or weight | Existing. Trial rider timing and recovery after release |
| Float pressing a ceiling plate | Buoyancy and ceiling contacts exist separately | Trial under load. If needed, extend supported contact detection to sustained buoyant pressure and test release on drain |
| Sorter delivering to a wall | Sideways fields, wall footing and vertical plates | Trial the whole transfer. Use separate player and ball lanes if necessary |
| Perpetual production | Finite loose props, moving platforms and gravity fields | Prefer a closed physical return loop. Consider a reusable feeder only if ongoing production matters |
| Shuttle with station calls and an arrival signal | Two endpoints, automatic reversal and pause when unpowered | **New** for the full First Service route |
| Remembering a remote work site | Untimed world state persists, player returns at a door | Existing shortcuts first. **New** return points only if navigation remains tedious |
| Showing an earlier room through glass | Existing artwork and arrival in an actual hub | **New** observation artwork for a separate room. A live cross-level view is out of scope |

### Proposed station controls for First Service

- Give a horizontal platform an optional ordered list of stops along its
  path. Each stop has a call input and a docked output. With no stops authored,
  keep normal platform behavior. Reject overlapping stops and invalid travel.
- A call registers once per press. Finish the current trip before serving
  queued requests in order, merging duplicates. Light a small lamp at the
  requesting stop. On arrival wait long enough to board, then resume the
  scheduled shuttle service if no request is pending.
- A dock contact is active only when powered, stationary and aligned at that
  stop. A blocked platform must never count as docked elsewhere. Retain the
  current obstruction response. After power loss, resume pending service
  without duplicating requests or leaving the car inaccessible.
- At C, remember an arrival while B is held. Use that acknowledgment to
  keep the landing open long enough for the roof route. **New behavior**
  if needed is a latched dock output with an enable input, cleared on the
  next departure from C. Keep the ride and roof approaches viable with
  generous timing. If players routinely wait, move the roof takeoff or hold
  C until called. Show acknowledgment at both B and C.
- Save the active destination, pending requests, dwell and acknowledgment.
  Verify boarding, empty arrival, blocked travel, simultaneous calls, power
  interruption and restoring midway. Compare with the two-stop prototype
  before committing to the added system.

### Optional extensions

**Local return points.** If a returning player spends most of the first
minute retracing solved ground, try a physical shortcut first. A further
option is a small service doorway the player explicitly activates. Save its
ID per untimed area. On resume use a safe, clear sill or fall back to the
original arrival. Respect explicit bulkhead arrivals. Restart area clears
the selection. Never restore an arbitrary midair position.

**Parts feeder.** Only if Night Shift needs sustained circulation, pair a
hopper with one return socket. Accept one designated ball at rest, show
the receipt, then release that same ball at the hopper when clear. Keep
at most one copy, including while saved, obstructed or unpowered. The
player must always have a way to retrieve a missed delivery.

**Observation artwork.** If re-entering Orientation is impractical, add a
reusable, non-colliding empty charging bay and observation frame. Match the
opening's dimensions, plinth, broken floor and lighting. Stage the view
entirely inside the current map. Never wake a second player robot to obtain
the artwork.

## Prototype and review plan

| Order | Smallest playable study | Keep it if… |
| --- | --- | --- |
| 1. Return Address | Two power plates, one crate, a cradle and a mail tube | A new player can explain why the mail stopped and find a way to restart it |
| 2. Two Person Job | Two decks, one crate, two A contacts, one chute and a high B hatch | The player can explain why the ball frees the crate and then uses it |
| 3. First Service | One shop, roof, drain, shutter and two-stop platform | The street reads as a place, the backstage discovery changes the route and the empty service tells the story |
| 4. The Reservoir | One shallow test basin, shelf, guide and ceiling plate | Deliberate placement survives drain, refill and re-entry, with a visible retry |
| 5. The Rigging Loft | Two adjoining bays and one recoverable release | The player can justify which crossing to preserve |
| 6. Night Shift | A lift, sorter and one return crossing | The route is enjoyable before and after startup, with no long idle cycle |
| 7. The Other Side | One recognizable maintenance view and the final sightline | Players identify the room unaided and the opening remains intact |

Use the first three to decide whether to expand the collection. Prototype
the observation sightline early if it could affect the architecture of
Orientation. Keep results with the corresponding JSON revision.

### Evidence before promotion

1. **Play blind.** Ask someone unfamiliar with the layout to play in real time.
   Record their first prediction, first wrong turn, longest wait and what they
   think happened here. Ask which earlier action changed the final crossing.
   Repeat with optional writing hidden. Revise a confusing view before adding
   more words.
2. **Prove the routes.** From a fresh start with normal controls, record the
   ordinary route, each advertised alternative, a missed major move and a
   misplaced essential object. Try holding forward alone and pressing every
   reachable switch. Vary timing and order. Save regressions for failures.
3. **Check the return.** Leave after each major change, during moving machinery
   and before the final crossing. Re-enter from each legal arrival and finish.
   Also verify a fresh save, completed revisit, explicit restart and the
   absence of unintended access to required courses.
4. **Review at play scale.** Inspect landscape and portrait approaches,
   lighting, silhouettes, hints and consequences. Keep clocks at the main
   decision and return point in timed courses. These designs need no coin
   thresholds or meters. Untimed places contain no course equipment. Profile
   the fully active factory and street as well as their quiet openings.
5. **Measure and validate.** Record real duration, scored time where applicable,
   recovery time and the second run's route changes. Set whole-second A–D
   deadlines from doorway completions, including a thinking run and two
   ordinary mistakes for D. Run `npm run levels:index` when adding built-ins
   and `npm run levels:check` to validate. Check new device behavior separately.
6. **Review independently.** Use the [level rubric](jumping-level-rubric.md).
   For expeditions, report pacing, return access and orientation in place of
   grade evidence. Distinguish schema validation, recorded control completion,
   and a human review of readability, enjoyment and story. Record missing
   evidence explicitly.
