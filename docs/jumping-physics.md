# Jumping game contacts

The player uses the custom movement controller for its existing acceleration,
jumps on press, slope traction and climbing. Matter simulates loose props. Their
boundary is the contact model in `src/games/jumping/playerContacts.ts`.

Terrain can have cubic Bézier edges, authored as optional node handles. One
cached polygon outline fitted to the 5-unit grid supplies player
sweeps, slope support, loose-prop hulls, ropes, water masks and rendering. Editing
handles invalidates the outline and dependent geometry. Generated subdivisions
do not create grabbable ledges: only authored corners can offer grips. Reflected
gravity uses the same curves with reflected nodes and control vectors. Existing
friction, slope, clearance and wall-contact rules apply without curve-specific
movement exceptions. Coverage lives in `tests/jumping-terrain-curves.test.mjs`.
Explicit authored anchors retain their positions; intermediate samples are snapped
and duplicate/collinear points removed. Handles aid authoring rather than requiring
subpixel collision geometry. Prop correction neighborhoods are constructed only
for queried bodies, avoiding quadratic terrain/terrain adjacency work each tick.

The [carried-gadget prototype](jumping-carried-gadgets.md) equips a right-forearm
sleeve from an explicit physical prop. Equipping permits normal traversal,
including pushing, climbing, ledge catches, and wall jumps. Aim/use pause while
the right arm supports the player; the sleeve follows its ordinary working pose.
Ordinary impacts and support
loads against ordinary props remain physical. Loose sleeves do not collide with
or receive impulses from the player, while water, gravity lifts, world geometry,
bots, and other props retain physical contacts. A held sleeve shares its loose
rectangular hull and sweeps against red object fields, including during climbing.
An active red field detaches the sleeve on the approach side while player motion
and grip progress continue. Ordinary terrain/prop clearance remains the movement
rig's responsibility. Blue fields retain their player-only collision policy.
Movement inputs also point either tool in eight directions, with no aim mode.
Neutral directions return to horizontal hip fire; loaded right-arm contacts take
priority over aiming and use. Momentum, gravity, buoyancy, and support motion
continue. Rifle
pulses stop at the first solid/red boundary and apply a finite mass-dependent
impulse to a prop, or bounded shovebot recoil; they do not directly flip switches.
Tractor beams use the same ray, prop impulse and bot recoil reversed, never on the
player's own footing. Nothing brakes the arrival: a pulled item or bot meets the player
under the ordinary prop and bot contact rules.
The reusable carried EMP fires a swept electric bolt at 1,200 units/second,
with a 900-unit range and one-second cooldown. Its first hit disables just that
mechanism, shovebot, force field, or dry gravity emitter for five seconds.
Machinery and bots freeze in place and stay solid; fields lose their effect.
Rehits refresh the duration. Terrain and props absorb bolts. Active blue and red
beams absorb bolts and disable only the struck field; either emitter remains
targetable while its beam is off. Water is unaffected and does not block shots. This local disable
does not alter wiring, switches, other devices, or the legacy automatic EMP's
global power outage. Bolts, cooldowns, and disable timers use simulation time.

Each collider has a stable identity and a current geometry snapshot. Terrain,
mechanisms, boxes and balls all appear in the player's collision world. A contact
query identifies the supporting surface and the nearest reachable pushing face.
The same policy supplies prop forces, the player motor, support transport and
the pushing pose. Only the selected prop receives the player's shove; a nearer
wall blocks an object behind it.

Running into a loose box or ball shares momentum by mass, on every surface. On the
first step the working hands are on an object, a body arriving faster than the
object moves away (by more than 5 units/second, `IMPACT_CLOSING` in `model.ts`)
collides with it, however gently: the object gains the player's share of that closing speed
(`PLAYER_MASS / (PLAYER_MASS + mass)`, the player 2.5), published as a riding body
contact `kick` and applied in `reactToPushOffs` (`propPhysics.ts`), and the stance
then follows it at its own pace. A running player therefore starts an 80-unit crate
at about 60 rather than the walking push's 48, with the palms staying on its face,
and a light ball leaves ahead of the hands, which let go and relax with the body.
Only the hands' arrival is a collision, and only the body's own speed counts. While
the hands stay on an object (`pushHold`), the push owns its pace, however fast the
stance walks the body back to it or a player who started with hands on it
accelerates; without that rule a crouched pusher on Boxes' ramp struck its crate
some 30 times in a row and chased it at 240. A ball rolling into a standing player
is the contact solver's to stop. The share has no higher threshold: at 60, a slow
arrival was caught at the face instead and lost its momentum, so on ice a slightly
longer run-up delivered a crate about 30% shorter. Regression coverage lives in
`tests/jumping-push-impact.test.mjs`.

If the player braces against a wall or another object while standing on a loose
prop, the supporting prop receives the opposite shove at the feet. This lets a
ball roll back from a wall instead of behaving like fixed ground under the player.
Standing on a grippable surface balances weight and traction; it does not apply
a sideways force to that support. This keeps an idle player from propelling a
ball simply by standing off its center. The foot reaction requires an active shove.
On crates, that reaction is bounded by the player's mass rather than growing
with the supporting crate. Oversized reactions at the feet can otherwise torque
a compressed pile upward despite its weight. Small props retain their usual
response, and balls keep their existing rolling traction.

Pushing steps follow resolved travel relative to the supporting surface. Their
forward-step decision averages signed travel and requires net progress since
the last landing, so small alternating contact corrections do not repeatedly
lift a blocked player's feet. Once a foot starts
a forward or bracing step, it keeps that plan until landing instead of switching
between those targets mid-swing. Sustained slow pushes still advance the feet;
a blocked stance settles while retaining its hand contact and jump response.

Grounded bracing uses the actual exposed vertical face at hand height, including
faces inset within a single terrain polygon, rather than its bounding edge.
Airborne bracing and wall jumps also accept exposed faces canted up to 30 degrees
from vertical, in either lean direction. The full player hull must actually touch
the face, and the bracing pose follows its angle. The inside of an L-shaped
polygon supports wall jumps like separate pieces of terrain; covered seams,
ordinary ramps, ceilings, and gaps cannot supply a wall jump. Canted contacts
use the same press buffer, tap/hold lift and outward kick as vertical walls.
Body contacts also transfer normal load while airborne. A player wedged between
a ball and a wall can therefore displace the ball and regain footing. Requested
motion away from a contact does not cancel the weight on it when another wall
prevents separation. These contacts use the same swept player hull as movement.
Ball settling drag, including the stronger pressure-plate drag, applies only
without an active player load or shove. Otherwise it can cancel the force on a
large ball every physics step and leave the player suspended beside a wall.
The normal settling behavior resumes when the player releases contact.

A shove, body load or impact wakes the touching prop chain before the contact
solve. A sleeping neighbor must receive the transmitted force, rather than
acting as a fixed obstacle until the first prop gains speed. Connected driven
chains use extra velocity iterations to settle their coupled constraints when
blocked; isolated props retain the usual solver budget. Resting objects still
sleep normally. Regression coverage lives in `tests/jumping-prop-sleep.test.mjs`.

That wake reaches across one step of gravity sag. Integration lowers an awake,
pushed crate before contacts are found while a sleeping crate on top stays put,
so a touching-only probe never found the crate on top: it saw no contact and
the support slid out from under it (#106, the Concourse freight pile). A crate
resting on a pushed prop, or on one being carried, is then carried by that prop's actual travel each
step, the whole slip while its weight's static friction can hold it and
sliding friction beyond that, from the bottom of a pile up. Matter's own
friction scales with contact overlap, which the solver's tiny slop keeps near
zero, so on its own a riding crate crept off the back of a pushed one. Only a
support that is really travelling carries anything, so a settled pile someone
hangs from is not nudged, and crates that are merely jostled keep Matter's own
contact response.

An Rbot standing on a prop rides it as the player does: carried by the prop's
travel and turn each step, swept against terrain, mechanisms, object fields and
the other props. Before, a crate pushed with an Rbot on it left the body where
it stood over the floor, and it slid off the back.
`tests/jumping-rbot-rides-crate.test.mjs`.

Prop-driven player displacement and carrying sweep against terrain, mechanisms,
other props and shovebots. During the shared contact solve, these sweeps use
the latest corrected prop positions, excluding only the object supplying the
motion. Any blocked displacement resolves back into that object. This keeps a
shove from squeezing the player inside a neighbouring ball or box, regardless
of contact order, while leaving normal movement and jumping available.

Mechanisms share position and travel geometry for both axes. A closing
gate reverses when blocked, completes its opening stroke, and waits for its full
closing path to clear for 0.6 seconds. Safety clearance checks the gate's actual
swept volume, rather than the travel requested for its passengers.

Carrying is requested movement, not a rigid attachment. When a player, box, or
ball on a mechanism meets an obstacle, resolve the passenger against that
obstacle and let the mechanism continue if its own next position fits. Horizontal
gates and platforms can slide out from under blocked passengers; descending
mechanisms can leave cargo on a receiving ledge. A player riding a carried crate
can also be left behind while the crate continues. Clipping a carry does not add
an artificial backward velocity.

A horizontal gate carries a rider only on its exposed face. Where the gate
slides into a floor or ceiling, fixed terrain takes the load as soon as it
supports the center of the contact. A box or wheeled bot bridging a narrow
gap also stays put when both ends have fixed support. For a tilted box, use
the corner or edge touching the gate. A blocked bot can be left behind and
falls if the gate slides clear.

A grip is the exception. Hands on a mechanism's lip, hanging or part way through
a pull-up, hold the lip itself, so they are carried the whole step or not at all.
If an obstacle stops the body short, the mechanism is blocked as it is by any
squeeze: a closing gate reverses onto its safety hold and a lift ends its trip.
A clipped carry used to leave the grip a fraction of a unit behind the lip, where
the pull-up then collided with the leaf it was holding. Each mechanism also
checks its rider against the other mechanisms where they stand now, not where
they were before this step. Two leaves closing on a hanging player otherwise
carried them into the leaf that had just arrived, and the contact solver let go
of the lip. `tests/jumping-gate-grip.test.mjs` covers both orders.

Elevators first try to displace a contacted ball using the prop solver's collision
hulls. Floor, platform and wall normals are solved together, so a ball can roll
along a surface or push neighboring balls out of the way. Carried boxes use that
same contact solver, and the player's carry is swept against the available space.
Trial positions are committed only when every final hull fits. A passenger
trapped between the mechanism and terrain still blocks it; blocked trials impart
no motion or momentum. Near the crown of a ball, the elevator takes a shorter step to keep its
contact-driven speed bounded. A flat contact with no sideways normal does not
invent a rolling direction.
If terrain, another mechanism, a player or a trapped prop prevents further
travel, that position becomes the endpoint for the current trip. The elevator
uses its normal endpoint pause and reverses, continuing to cycle in the available
space. Each trip retries the full configured travel, so removing an obstruction
automatically restores the original range. Releasing its pressure plate still
pauses both travel and endpoint waiting.

Repulsorbots (`robots[].kind: "repulsor"`) use an actual `Player` actor and
`stepPlayer` for movement, contacts, jumps, ledge transfers, ladders, ropes,
gravity and water. Their heavier build (`REPULSOR_BOT_BUILD`) only sizes the
artwork's parts across their own axes, so the drawn joints, planted feet and
palms, muzzle and shadow stay on the solved rig at Rbot's size.
They share visible rope state; the primary player step advances each rope once,
using a bot rider when the player is not attached. Humanoid bodies stay outside
rope obstacle geometry throughout attachment and release, matching the player;
their body cannot suddenly kick the rope during an exit. Their route planner supplies
controls from a bounded, shared graph; collision queries determine actual travel.
Water contributes surface and submerged waypoints to the same graph. Swimming
connections require continuous filled water and body clearance, including live red
fields and mechanisms. The hunter steers Up/Down and sideways through the shared
swimming motor and prioritizes leaving the water over pursuit or attacks. It
commits to reachable dry footing, using ordinary surface jumps and ledge catches
to leave a pool. Once a swimmer leaves a waypoint to approach takeoff, replanning
retains that approach while its path stays clear. A changed exit or live barrier
can still replace the route. Rope and ladder approaches retain swimming controls until the
actual grip is accepted; reaching a climb waypoint alone does not count as a catch.
Shallow ground takeoffs hold the ordinary jump, and airborne bank approaches
retain their planned clearance. A rope release waits until the actual feet can
reach the destination, including when low water requires a jump onto a hanging
rope first. A submerged player is pursued from reachable shore after the
escape, rather than provoking another dive. Dry chase and patrol routes use
land and climbing connections, including ordinary jumps over water. Beneath a bank, the swimmer first
clears the overhang, rises beside it, then approaches the lip. Live obstructions
can select another exit; a temporarily sealed pool waits near the surface and
rechecks when it opens. Waterline changes refresh this bounded topology;
disconnected reservoirs do not create swimming shortcuts. Waypoint depth follows
the displaced body rather than the changing foot root, preserving a level stroke
as the body turns. Escaping hunters interrupt weapon windup/recovery and
reserve palm shoves for dry footing. EMP still leaves the body under ordinary passive
water physics. Regression coverage includes the Quarantine II water route in
`tests/jumping-rbot-water.test.mjs` and `tests/browser/jumpingRbotWater.dev.spec.mjs`.
Without weight (`botFloatNavigation.ts`), nothing walks, so the ground graph has
nothing to offer and Rbot flies on its boots instead. It uses the player's
controls: Left/Right in proportion, and Up and Down either on or off. The
vertical boots engage and release with hysteresis, so they never flicker. Small
corrections against its facing coast rather than turn the body round and back.
It plans through a coarse 40-unit grid of open weightless space, sized to its
own body. It searches with A*, never cutting a blocked corner, and flies at the
farthest route point in clear view. It plans its braking from below the boots'
real braking, so it stops short rather than overshoot. Patrolling, it keeps to
its beat (its definition's left and right) on the floor of its home height. It
skates along that floor by holding Down into it and stops by letting go, and it
pauses at each end. Floating anywhere else, it flies home and lands feet-first
through the ordinary roll. A ledge caught in passing is let go, not climbed:
without weight, a shelf is no way up. Hunting, it flies to the clue. Once it
sees the player, it holds a standoff 230 away on its own side, at their height,
matching their drift. It backs off rather than come within about a body length
of them or rest against them. A hover slower than 45 counts as footing for a
shot, and the pulse pushes the floating body back at 70. After 0.35 seconds of
recovery it brakes and holds its ground. A goal outside the field is reached by
straight flight to the field's edge, and gravity does the rest. The ground graph
plans again from wherever it lands. A robot under gravity does not yet plan a
way up into a weightless field above it. Coverage is in
`tests/jumping-rbot-zero-g.test.mjs`.
Without weight (), nothing walks, so the ground graph has
nothing to offer and Rbot flies on its boots instead. It uses the player's
controls: Left/Right in proportion, and Up and Down either on or off. The
vertical boots engage and release with hysteresis, so they never flicker. Small
corrections against its facing coast rather than turn the body round and back.
It plans through a coarse 40-unit grid of open weightless space, sized to its
own body. It searches with A*, never cutting a blocked corner, and flies at the
farthest route point in clear view. It plans its braking from below the boots'
real braking, so it stops short rather than overshoot. Patrolling, it keeps to
its beat (its definition's left and right) on the floor of its home height. It
skates along that floor by holding Down into it and stops by letting go, and it
pauses at each end. Floating anywhere else, it flies home and lands feet-first
through the ordinary roll. A ledge caught in passing is let go, not climbed:
without weight, a shelf is no way up. Hunting, it flies to the clue. Once it
sees the player, it holds a standoff 230 away on its own side, at their height,
matching their drift. It backs off rather than come within about a body length
of them or rest against them. A hover slower than 45 counts as footing for a
shot, and the pulse pushes the floating body back at 70. After 0.35 seconds of
recovery it brakes and holds its ground. A goal outside the field is reached by
straight flight to the field's edge, and gravity does the rest. The ground graph
plans again from wherever it lands. A robot under gravity does not yet plan a
way up into a weightless field above it. Coverage is in
.
Climb routes include intermediate ledge heights and exposed-lip handoffs onto
the supporting platform. Jump edges retain their required strength, allowing
short jumps under low ceilings as well as full-height reaches. Takeoff approach
speed follows the planned arc; high jumps steer toward the outside handhold
before pulling onto the surface. Takeoff waits for sufficient ground speed when
there is still footing; near-apex grips use the controller's existing hand-reach
window. Exposed lips also supply standing samples on irregular terrain that
uniform sampling can miss. When a normal landing arc is blocked or too short,
moderate rises can use the same ordinary hand catch; live barriers check that
catch arc too. Planned jumps retain running-speed air control during patrol as
well as pursuit, and passing above a setup cannot skip a required landing.
Patrol destinations share one reachability search rather than searching again
for each inaccessible shelf. Planned rope exits issue the ordinary jump
control instead of continuing to hold the rope. Leaving a rope for somewhere level
or lower, the bot holds Detach while the rope is still in reach, so it cannot catch
the same rope again on the way past (see Rope travel).
Ground launches check the rising body from its actual position and momentum,
including terrain, red fields, mechanisms and loose obstacles. A blocked arc
settles at its planned takeoff once, then chooses another approach if needed;
it does not repeatedly jump into the ceiling. That check stops counting once the
body has risen as high as a hop over a loose obstacle needs: a ceiling that only
the top of a full jump would graze does not keep it pressing on a crate. A
run-up is taken only over ground clear of loose obstacles, and ends if it presses
into one. High ledge catches retain their
airborne destination and brake using the remaining flight time. An unsupported
bot faces its actual horizontal travel, retaining that heading through small
corrections instead of flipping with each braking command or sighting. Steering
against the travel keeps the facing it had: a bot that lands while carried
backward and jumps straight back toward its target does not face away for the
jump and turn round again on landing.
Dry flight resolves that heading once inside the motor, before advancing the
shared turn animation. Braking and new clues cannot restart cosmetic turns;
an actual velocity reversal passes through one continuous articulated turn.
Airborne wall braces, grips and gravity turns also retain the motor's outgoing
facing before a new sighting is considered. Looking behind cannot mirror a
contact-owned pose and restart its turn every frame when a red field closes
during a jump. The ordinary wall contact and fall still resolve the blocked arc.
Rbot's senses and aim turn it outside the motor (toward a noise, a player
noticed behind it, a shot it lines up), after the motor would have captured the
outgoing rig. It turns through depth from the pose it was last drawn in, as the
motor's own turns do, so no turn mirrors the figure in one frame, and a turn
undone part way swings back the same way.
Descending ladder exits keep Down until the body clears the floor, then detach
and fall through ordinary contacts rather than jumping into the underside.
Before grabbing, local steering samples visible segments of the simulated rope
and leads their motion briefly. It aims the hands at an attainable segment and
keeps Up available; the player controller still enforces the usual catch radius
and blocked reach. The navigation graph retains stable rope topology.
Long rope catches approach the actual platform lip before launching, including
the controller's normal coyote window. Rope graph points include feet below the
dangling handhold. Rbot's dry airborne horizontal speed cap is 1.2 times the
player's running speed, reached through ordinary air acceleration. Ground speed,
vertical jump strength, hand reach and collision rules retain their player values.
The route planner uses that horizontal profile. When a pull-up leaves too little
runway beside a long-jump lip, Rbot backs up on clear footing and takes a running
jump instead of repeatedly launching at low speed from the edge.
Rbot is 1.35 times the player's size (`sizeFrame.ts`), and plans with its own body:
its clearances, catches and rises are that much larger. A jump down to footing
steers its arc to land on that footing, as a ledge catch does, instead of pushing
on at full speed until overhead and carrying past it; coming down where the player
stands, it lands beside them on the near side. Where even the smallest hop would
rise into a low ceiling, the graph holds a walk-off drop: the bot walks off the end
of its footing at the pace the fall needs, lands on footing it can stand on, and
walks on; landing a little past the waypoint it was for, on the same footing, counts
(it walks back), so a deck that ends just inside the floor below is not a trap. Besides footing sampled along each surface, the graph stands footing either
side of each sharp bend in a ground outline's walkable top, where nothing stands near
already (not at the foot of a wall or under an overhang): the
foot of a rise too steep to stand on is where a jump up it is taken, and a sample that
falls on the rise itself (where the body does not stand clear) left none near enough to
clear the corner, so a slope below such a rise looked like a pit (Slow is Smooth's start). That footing goes only on
surfaces of 35° or less: the sides of a narrow V grip a body standing still but are too steep to walk to a takeoff
on, and a route starting there jumped from the wrong side (Ascent I's notch by its bottom ledge). On a rope, a waypoint on that rope is reached by the grip's height,
wherever the rope swings, and the last handhold is never let go by holding Down
unless a planned drop asks for it. A rope waypoint already stands below the grip
it is caught by, so a jump to it does not count the arms' reach twice. A patrol
prefers goals it can come back from: a drop or jump down into a pit it could not
climb out of is taken only when every way on is one way. A chase may still follow
the player down. A shot is wound up only when both the line to the target and the
pulse's actual path along the arm are clear, so it does not clip an edge it only
just clears. Water shallower than half its height is ground it wades, and so is
the air above it: jumping from the shallows or holding a rope that hangs into them,
it is not swimming, so it climbs the rope out instead of letting go to reach the
floor beneath it. Stuck there with no dry route on, it swims out like any other
swimmer. A ledge caught from the water is always the way out, never a drop.
These are covered by `tests/jumping-rbot-pursuit.test.mjs`,
`tests/jumping-bot-spelunk.test.mjs` and `tests/jumping-bot-level-routes.test.mjs`.
Exposed-lip climb routes work in both directions: a hunter can lower from a
platform onto its rope and search back down after the player leaves. Live red
fields still block that return route; loss of sight alone does not close it.
The hunt starts with the run: before any sighting or sound, a bot reasons from
the authored entrance as from a player last seen standing there, and predicts
where they are going from the level (pickups it believes remain, plates that
would light the exit, the exit itself). A hunter whose home is weightless keeps
its beat, and one docked in a charging bay sleeps, until a real clue. This map
knowledge creates no player sighting. How the hunter predicts, intercepts, finds
firing positions and breaks stalls is in [How Rbot hunts](jumping-rbot-hunting.md).
Acquisition requires line of sight. The alerted hunt persists using the last
confirmed position and velocity through occlusion, then expands its search
through reachable surface and climb routes. Routes that stop making progress
give way to other search points. Hidden player movement cannot update this
memory. Recent sightings can also motivate physical plate presses or repulsor
shots at plate cargo to disrupt relevant mechanisms through normal wiring.
Running foot contacts, hard landings, player gadget shots and collected pickups
(a chime, carrying about as far as footfalls) emit short-lived
world noises independently of audio playback. Quiet walking/crouching and NPC
shots do not. Each intervening solid wall or mechanism attenuates the range.
Hearing records an approximate point and time, without player velocity or a
confirmed sighting. New noises redirect an old search; silence never updates
that point. The bot remembers and investigates it through occlusion rather than
expiring the clue during a progressing route. Firing at the player still requires
actual sight. These distinct visual and acoustic memories allow deliberate
lures and quiet escapes without revealing hidden movement.
Search rules out visible empty surfaces and compares actual route costs to
other places. The last observed vertical velocity biases which floor to check
first. Patrols select reachable destinations across floors, then continue from
route ends rather than holding against a wall. A bot standing on the player
steps onto clear ground before charging its weapon.
Blue fields pass the bot; red fields contain its body and shots. Locomotion
climbs over loose props instead of applying a pushing motor. Accepted ledge
transfers finish before a replan; blocked transfers return through normal controls.
Both actors follow the current lip and slope of a settling held box. Its support
is excluded from its own pull-up separation, so a mantle cannot shove the box
away and stall against its old edge. A humanoid pinned between rounded props
without standing footing backs out using ordinary jump/climb controls before
replanning; it receives no extra jump or direct positional correction.
Rope descent never sends opposing Up/Down inputs; a walking route near the
floor releases a low grip through the normal detach control.
Planned lowering keeps Down through the ladder or rope handoff. Walk routes
follow the actual surface around shallow crests without unnecessary jumps;
their final clear approach reaches the target beyond the graph's coarse sample.
Hunters board foreground ladders through solid floors, use intermediate floor
crossings, and step down through existing openings instead of jumping across them.
On a descending route, an unrelated thin beam does not start a repeated pull-up.
A blocked rope descent can release at the shelf end and replan from the normal
falling body. A hunter standing on the player keeps its chosen step-off direction
until it reaches separate footing, including at the room center.
Ground approaches ease off the motor before a waypoint, avoiding an overshoot
off a thin or irregular platform. Jumping past a setup waypoint advances the
route instead of steering back toward a spot beneath the bot. Player collision
bodies never expose grabbable ledges to NPCs, preventing a midair collision
from leaving a grip fixed at the player's old position.
Their charged repulsor locks aim before firing, sweeps the first physical hit,
and adds a bounded player velocity impulse. The aim leads a player running or
falling at a steady pace by the time left to fire (at most 160 units), never a
climber. Along level ground the pulse meets a player anywhere on its line, so a
shot is dodged by leaving the line, not by stopping: a jump after the aim locks
(0.44 s into the windup), a drop, or cover. A windup is cut short by a shove only to answer the player's own shove, and after a shove lands the bot
waits 1.5 s, or until it has seen the player stand for 0.3 s with nothing of its
own landing on them in the last second, before shoving again. After its
own shot the bot stands 0.45 s, then moves on, in the air too, while the arm
finishes its recovery. Normal walls, props, supports and
water resolve that motion. EMP and repulsor hits interrupt the weapon; no hit
directly changes position. See the [authoring contract](jumping-levels.md) and
`tests/jumping-repulsor-bot.test.mjs` for tuning and traversal coverage.
With empty hands, F / RT-R2 starts a shove even if nothing is within reach.
Carried tools keep their ordinary fire action. Both player and Rbot gather for
0.18 seconds and return over 0.22 seconds, with no additional cooldown. A fresh
press after the motion finishes starts another player shove. The first physical surface
within a 38-unit hand reach receives the hit; cover and reach are checked at
impact, so retreat can dodge it. Low boxes and balls use their existing palm
contacts. Normal pushing can transition into a shove, while hands supporting
an airborne brace, climb or hang cannot leave that support.
The player's shove adds 340 units/second horizontally to a humanoid, without
lifting it. Props and shovebots receive 20% of the rifle's normal impulse;
the same mass calculation makes heavy cargo harder to move. Rbot retains a
900-unit/second shove with 150 units/second of lift against the target's gravity.
A hit interrupts an attack briefly, but does not leave Rbot in a long weapon
recovery or prevent a close counterattack. All displacement uses normal swept
contacts, including walls, fields and ledge falls. EMP stops retaliation, while
an externally shoved bot still moves and settles through its normal controller.
Both rigs gather and drive the body through the stroke, retain planted ankles,
and limit their palms and lean against real surfaces, including pinned targets.
Successful contact makes a short impact sound. Coverage lives in
`tests/jumping-shove.test.mjs`.
`tests/jumping-bot-level-routes.test.mjs` also replays saved Aloft and Uninvited
Company layouts through the real controller, including waiting at the entrance.

Repulsor recoil can force a shovebot beyond its patrol bounds or off a ledge.
The external impulse sweeps its real chassis and wheel pieces against terrain,
objects, other bots and red fields; normal driving still requires both wheels
to have footing. Once unsupported, it falls under gravity and lands through
the same swept hulls. EMP pauses this motion. Leaving the authored patrol range
deactivates the motor and headlight permanently for the run; its body remains
solid and can still be repulsed. It never drives back toward an obsolete range.
When a falling wheel meets a sloped face, the chassis and both wheels share its
resolved slide and retain tangential momentum. A single wheel against a flared
wall cannot anchor the bot in midair. Mirrored contacts at 30, 60 and 120 Hz are
covered in `tests/jumping-repulsor-robots.test.mjs`; the normal-control browser
case lives in `tests/browser/jumpingGadgets.dev.spec.mjs`.
Repulsorbots can jump over shovebots or deliberately fire to clear one from a
hunt route. Wheeled drive also respects other bots' bodies.

Shovebots and Rbots are enemies. Shovebots choose the nearest visible player or
active Rbot within their existing sight and patrol limits; touch also reveals a
rival. They retain a charge target through small distance ties. A charging
chassis that actually meets Rbot interrupts its attack and adds knockback through
the normal humanoid motor, with no positional jump. The heavy collision ends
the charge and gives the wheeled drive time to reset, allowing retaliation.
Rbot can shove a touching rival or fire at a nearby visible shovebot without a
player sighting. Its player memory survives the fight, and an available rope
shot still takes priority. There is no added health or destruction system;
existing recoil, ledge falls, containment and deactivation decide the encounter.
Blue shovebots also apply their two-second contact EMP to Rbot. A longer
handheld EMP outage is preserved. Disabled or deactivated bots are not selected
as active rivals, though their solid bodies can still block a route.
Each humanoid step refreshes other bots' current hulls, including during rear
ladder mantles. Wheeled drive finishes the clear fraction of a blocked movement
step so its collision and contact attack agree. Regression coverage includes a
shovebot crowding a ladder landing in `tests/jumping-bot-combat.test.mjs` and
`tests/browser/jumpingRepulsorBot.dev.spec.mjs`.

Robot movement produces positional audio with ordinary distance falloff. Rbot's
heavy footfalls follow solved foot plants and landings; climbing and pull-ups
have a quieter servo whirr. Grip distance distinguishes climbing from idle rope
swing. Shovebot wheel motors follow resolved travel, with a faster pitch during
a charge. Blocked wheels, passive transport, airborne wheels, and EMP-disabled
or deactivated bots do not run movement sounds. Footfalls use one reusable
synthesized buffer, and robot motors share the existing six-voice loop budget.
Pausing silences them through the ordinary game audio session. Coverage lives in
`tests/jumping-audio.test.mjs` and `tests/browser/jumpingAudio.dev.spec.mjs`.

An optional `mode: "emp"` on a shovebot
adds electrical contact to the same chassis and motor. Its swept body must
actually touch the player; proximity, cover, and contact with props do not
shock them. A powered contact starts or refreshes a two-second player-only
disable. Player input (including tools and shoves) is suppressed, supporting
hands release, and automatic catches wait until control returns. Physical
motion, gravity, collision resolution, carried equipment, and other mechanisms
continue normally. The blue crackle uses the existing three-arc effect, without
particles or a new light source. Global EMP, a direct handheld EMP hit on the
bot, and permanent deactivation suppress the shock. The duration uses gameplay
time independently of stopwatch effects. See `tests/jumping-contact-emp.test.mjs`.

Ordinary and EMP shovebots start aligned with their supporting slope and use each surface's
normal to account for a round wheel's clearance. This lets valid steep slopes
support both uphill and downhill driving without treating downhill travel as
a cliff. Each wheel still needs terrain directly beneath its center, and the
full chassis must clear the terrain. Regression coverage lives in
`tests/jumping-robot-slopes.test.mjs` and `tests/jumping-object-slopes.test.mjs`.

Shovebots recheck their current wheel support independently of driving. When a
prop moves out from under a wheel, the chassis settles toward the available
support with bounded tilt and downward motion, including during idle recovery.
Settling checks the complete hull and uses the same player displacement rules as
driving. The drive query retains its short support reach and cliff avoidance;
EMP pauses both driving and settling. Regression coverage lives in
`tests/jumping-robot-settling.test.mjs`.

Shovebot sight uses its current left/right facing before checking range and cover.
A player behind it cannot trigger a chase, windup, or charge through sight alone.
Physical player contact or a repulsor hit turns it to face the player, including
from behind. A nearby player without contact does not turn it.
Moving behind an aggressive bot loses sight and restores patrol; an ordinary
patrol turn can reveal the player again. The eye color follows this same detection.

## Variable-height jumps

Every supported jump starts on a fresh press, including ground/coyote-time,
wall, slope, ledge, ladder and rope jumps. Ground and wall presses retain the
0.13-second buffer; holding never repeats a jump. Catching a rope
or ledge consumes the held press, so release and press again to jump away.
A press during an automatic short step launches when that step finishes;
pausing clears pending presses.

Keyboard and controller jumps start immediately at 400 units/second upward.
Holding Space or A/Cross adds lift over the next 0.18 seconds of ascent. A quick
tap rises about 50 units; a full hold reaches about 203, preserving the previous
800-unit/second jump ceiling. Intermediate holds give intermediate heights.
There is no wait or charge before takeoff. Direction controls movement and
climbing independently of jump height.

Lift spends the energy difference between the base and full jump, rather than
adding an unrestricted acceleration. Release, landing, a catch, a ceiling hit,
or pause ends the lift permanently. A later airborne press cannot restart it.
Buffered taps launch at base strength; buffered holds start building lift only
after takeoff. Touch taps and upward flicks request explicit base/full impulses,
which remain fixed through buffering and automatic steps.

Horizontal momentum carries through takeoff, with gradual air steering, so
running still covers more distance than starting from rest. Wall jumps use the
same tap/hold rule, starting at 500 and building to a 600-unit/second jump budget.
That gives about 79 units of height from a tap and 113 from a full hold. Their
300-unit/second outward kick is unchanged. Touch taps/flicks select the base/full
wall impulse, respectively. Every bounce still requires a fresh press.
Grips and slopes use the same hold rule; rope releases also keep real
rope momentum. Holding cannot turn a ground jump into a later wall jump.

The selected defaults in `movementTuning.ts` are 400 base jump, 800 full held
jump, 410 running speed, 1550 gravity, 300 air acceleration, 2000 ground
acceleration and 500 wall jump. Walking is 125 and crouch walking 60. The
crouched cap follows the crouch shuffle's own stride (a 14-unit step in .24 s,
about four steps a second); matching walking speed only sped that short step
into a patter. Crouch speed therefore stays separate from the walking speed,
and anything that moves a crouched body by input scale, such as the collapsed
repulsor bot's slide, divides by it. Hands push props at 90, but crouched hands
roll a ball at the crouch pace (`ballPushPace`): driven at 90, a ball left a
crouched pusher's palms and was caught again several times a second. A ball
still rolling at 90 when its pusher drops into a crouch settles to 60 under the
palms, as an unloaded ball settles. Boxes keep the 90 target at either height;
their own drag holds them below both paces. The temporary in-game tuning sliders have been
removed; saved experimental browser settings no longer override these values.
The [medal audit](jumping-medal-audit.md) records the earlier directional-jump
controls. A full medal-time audit with variable-height jumping remains unverified.

## Touch input

`touchInput.ts` translates screen-space gestures into the existing `JumpInput`.
A tap completes on release within 150 ms and 10 CSS pixels of travel. A still
hold starts walking after 150 ms on either side of the screen; the middle 16%
is neutral. A predominantly horizontal swipe of 24 CSS pixels starts running
immediately. Subsequent opposite swipes turn without lifting.

An upward flick requests full jump strength; a tap requests base strength even
while running. Both are fresh jump pulses, separated by a released simulation
step so quick gestures survive low frame rates. Horizontal momentum, buffers,
wall-jump impulses and gravity use the usual movement rules.

A vertical stroke becomes continuous Up or Down after holding its endpoint for
120 ms. Up climbs or pulls up. Down crouches, lowers over an edge or descends;
horizontal touch input uses full deflection during crouching to retain the usual
crouch-walk speed. Lifting before that threshold completes an upward jump flick
or a downward detach flick. Release after continuous movement never also jumps.

The first contact owns movement; a second can supply jump and vertical actions.
Contact roles persist until lift, and remaining action fingers never acquire
movement automatically. The adapter captures each pointer and scopes scrolling,
zooming, selection, callout and context-menu suppression to the playing canvas.
Cancellation, lost capture, pause, restart, visibility loss and orientation
changes clear touch input. Browser regressions exercise these gestures through
the real game adapter; an actual iPhone playtest is still needed to tune feel.

## Step order

An untimed `goal.kind: "walk-off"` opens the right boundary above the authored
goal ground. That ground continues beyond the rectangle for the player's last
stride. Ordinary running or jumping completes only after the player passes the
edge by one body width; props cannot complete it. The camera's right edge stays
at the map boundary, with no automatic doorway step or player fade. Other level
boundaries and normal movement contacts keep their existing rules.

Every door is entered with Up while the robot stands grounded in its open
doorway: the exit, and a facility area's level doors and bulkheads. Walking past
a door never enters it. At the exit, Up held on the way in enters on arrival;
level doors and bulkheads need a fresh press, because they stand in rows and the
robot steps out of them. Without weight, Up in an open doorway belongs to the door: the boots do not
lift the robot off its floor there, so it can stand still and go through. The bus is no door: it is solid, and the robot boards it
by walking into its left side at the stop, as its hands meet it. Its roof and far
side never board it.
Each open door shows three faint chevrons stacked in its doorway, with a soft
glow running up them from the bottom one to the top. Closed and blocked doors
show none, and neither does the studio's editing view.

Levels begin through a 40-by-80 entrance door, without the exit's indicator.
Its sill needs continuous flat terrain and an unobstructed doorway. During
the 1.35-second entrance, a separate presentation actor emerges using the ordinary
walking rig; clocks, props, ropes, pumps, robots and gameplay input remain frozen.
When the door disappears, the world and clock activate automatically, including
with neutral input. The entrance time does not count toward medals. Pause freezes
its progress; restart reconstructs it. Static editor previews show the open entrance.

Ordinary Repulsorbots enter simultaneously through the same doorway animation at
their authored positions. Their presentation actors, shadows and door closures
share the player's timing; AI, physical bodies and sensory memory stay frozen.
Headlights turn on after their doors close. A bot's entire 40-by-80 doorway must
have flat support, clear space and fit inside the level; otherwise it retains
its ordinary static start until the author fixes its placement. No terrain or
bot positions are adjusted. Editor previews remain static and show each bot's
full portal footprint, including starts awaiting manual repair. Installed charging
bays keep their local awakening instead of using an entrance portal.

An authored `entrance.kind: "charging-bay"` replaces that door presentation with
a 3.6-second awakening: power returns, the robot rises from its slumped pose,
and the capsule cover retracts. The separate actor stays on its planted feet;
the physical player, world, and input remain frozen. Presentation framing
starts closer to the pod and returns continuously to the normal camera before
control activates.
Control activates automatically when the sequence finishes. Pause and restart
apply as for the door. The installed bay is non-colliding back-wall artwork and
uses the same clear 40-by-80 start footprint. `timing: "untimed"` keeps score at
zero and awards no medal, while active simulation, mechanisms, and animation
continue normally after waking. Completion is saved independently of best time.

Repulsorbots may independently start in a `chargingBay`. They wait on their
ordinary supported body rather than patrolling to the entrance. Actual sight,
hearing or contact triggers the same 3.6-second planted awakening and glass
release locally, without freezing the world or player. Real sensory memory is
retained for the ensuing hunt. EMP pauses this progress; an external impulse
still uses normal body physics. The wider installed shell remains at its
authored position and adds no collision. Pod sounds reuse positional servo and
gate buffers. Coverage is in `tests/jumping-robot-pod.test.mjs`.

Optional wall conduit follows authored switch connections without changing
contacts, switching, EMP, or power propagation. It has no physical shape, grip,
delay, light emission, or simulated cable behavior.

1. Read pressure plates and move mechanisms, carrying supported riders.
2. Apply shovebot actions and advance prop physics using the selected pushing
   contact. Carry riders and their foot anchors with their supporting prop.
3. Refresh collider geometry and calculate player movement. A braced motor
   follows the contact face and its footing instead of accelerating freely and
   then pulling the body back into place.
4. Sweep the player against all solids and resolve support, landing and sliding.
5. Publish `player.contacts`: final support, push contact, and resolved travel.
   Update the pushing blend, gait and footwork exactly once, from that result.
6. Evaluate pickups, pressure plates and goal completion at the final positions.

The exit has no pressure plate. Always-on exits start open; switched exits follow
their selected switch logic, opening and closing normally. Gates, elevators,
moving platforms, wall lights, spotlights and switched exits share OR (any active input),
AND (every connected input), or XOR (exactly one active input). Reversed flips
the combined result. Unconnected items stay off normally and on when reversed.
Omission preserves OR with reversal off. Enabling Relay makes an item's combined
result an input to its connected targets; Relay is off by default. Acyclic relay
chains settle immediately, independent of object order. Feedback loops are
invalid. Previews and gameplay use the same initial inputs and rules. Relay
outputs describe logical activation rather than physical gate position, safety
holds, movement, light fading or flicker. They follow inputs during EMP while
mechanisms pause and spotlights fade off normally.

Dedicated logic relays use that same evaluator and always expose their combined
result as an output. They have no physical geometry, lighting, sound or contact
behavior. Their position and rule artwork exist only in the studio; gameplay
and thumbnails never draw them. EMP affects their sensor inputs under the normal
pressure/latching rules, without adding a separate relay power state.

Pressure plates can mount on lifts: both contact samples, rendering and sound
use the host's current position plus the plate's saved horizontal offset.
The normal passenger solver carries player and prop loads. Mounting does not
change contact rules, debounce, plate modes or EMP behavior. Wall lights use the
goal indicator's activation colors and brightness, without emitting light or
adding colliders.

Plate inputs use Pressure (while loaded), Switch (one reversal until restart), or Toggle (one reversal
per press after release). Switch and Toggle have an authored initial state,
defaulting to off. Physical load and stored activation are distinct; two sensor
samples in one physics step cannot toggle
twice. Switch and Toggle retain their state during EMP; new presses wait for power.
Switch plates start raised and, once switched on or off, stay visually depressed
until restart, including during EMP. Pressure and Toggle plates retain their
existing press and release animation.
Toggle groups store one shared activation and initial state. Each member keeps
its own load, debounce and release state, so a new press can flip the group while
another member remains held. Simultaneous press edges in one sensor sample flip
the group once. All member indicators and outgoing signals update before target
evaluation; a target wired to several members counts the shared group once.
Only newly pressed members emit a switch click. Group state follows ordinary
Toggle EMP and restart rules.
Always-on elevators and moving platforms still obey global EMP pauses.

Entering the fully open back-wall door locks scoring and
starts a short authored movement, followed by the same contact/animation
finalization as normal movement. Its approach is swept against nearby objects;
entry never requires reaching a center point blocked by a prop. The result dialog
waits until this exit finishes.

Geometry must be refreshed after moving objects, and final contacts must be
revalidated after a jump or collision. These are successive stages of the same
contact policy, not independent object-specific decisions about the player.
An approaching prop reach needs a usable grip at least 12 units above the feet.
Standing on a ball beside a box must not prepare a grip below the player's feet.
When higher footing brings a tall box's upper face into reach, the palms follow that face
instead of pulling the torso down toward the box's center.
When identifying the contacted face, retain only faces whose outward normal
can supply the collision's separating normal. A tall body's side midpoint may
sit above a short box; tiny solver overlap must not turn that lateral contact
into footing on the box's top. Otherwise a player pressed between that box and
a ball can alternate between distant slide-pose anchors while barely moving.
Nearly vertical faces remain wall contacts for slide selection: an upward normal
component below 0.01 can come from a resting box's slight solver tilt, and does
not provide a sliding foot placement. The solid body sweep still resolves those
faces normally.

Ledge grabs, side-mounted ladder exits, rope transfers and lowering over an edge share the
terrain's actual exposed top corners. Inset towers and shelves within a single
polygon work like separate terrain pieces. Climbing exempts only the supporting
corner from the standing-body hull; ceilings and other parts of the same polygon
still obstruct the climb. A flush wall beneath a separate cap continues the same
supporting face, so its internal seam cannot block a rope transfer, pull-up or
lowering motion. Follow only touching face intervals; real gaps retain separate
collision geometry. A rope transfer takes the same landings as a catch from a
jump (`ledgeLanding`): when the usual landing does not clear, one nearer the lip,
or a crouched one into an opening as tall as a crouch.

Ladders are foreground passages through static terrain while attached, shared
by the player and Rbot. Ordinary walking still treats the crossing floor as
solid. Up boards from below; Down over the ladder boards directly from a deck
(on a deck sloping up to the ladder, from either side of it),
before ordinary edge lowering. Climbing may cross multiple solid platforms.
Sideways, jump and drop release require a clear standing body. Feet up to 18
units into a walkable terrain lip can settle onto its top when releasing, provided
the complete body fits there; walls and low ceilings still prevent departure.
An obstructed end keeps the grip and permits retreat. Gates, props, other actors
and each actor's blocking forcefields still stop the climb without releasing
the rider inside terrain. Ladder geometry remains exactly as authored. At the
upper deck, the hands transfer to its lip and start the existing ledge mantle
viewed from behind: pull, knee support, trailing foot, then stand. Forward reach
projects into depth rather than shifting sideways. The shared mantle timing
also determines when the equipped arm becomes free. Direct downward boarding
at a flush top gathers the stance and reaches down to the first real rung;
the visible rung cycle cannot extend above the authored ladder. Side-mounted
exits reverse the pull-up onto the ladder. Moving mechanisms and forcefields can stop it without dropping
the rider inside terrain.
Intermediate floors support sideways departure. The bot graph includes these
boarding/exit points and checks active mechanism/field barriers on ladder legs.

The outside face below a lip may lean outward by up to ten degrees from vertical,
including a pool bank with a sloping top. This only admits the corner for a
possible grip: the catch sweep, hanging body and complete pull-up path still
have to clear the actual terrain. Supporting-corner clearance follows the real
slanted face, including flush joined pieces; a leaning bank's own wedge does not
block its pull-up. Steeper outward banks, shallow hill crests and concave
recesses do not gain ledge grips.

Hanging follows an eligible wall's lean instead of requiring the vertical-wall
body envelope to fit there. The pose and collision hull lean together below the
hands, keeping the lip fixed. Feet brace on the actual face when it continues
below the grip, including across flush joins. In every braced hang a visible
forefoot pad lies flat along the wall, with the heel back and lower than the
contact. Keep the normal heel, instep and toe proportions; only rotate the native
forefoot at its toe joint, without stretching or scaling either section. Place
the ankle using that native reach. Drawing and clearance samples share the same
joint bend. It blends in on a catch and releases smoothly as the pull-up begins;
the original close leg placement remains. Air gaps, receding faces and real obstructions still determine
whether bracing is possible.

Final ankle articulation follows the solved shin after clearance and pose
transfers. Free shoes rotate toward that shin only as far as the terrain and
ledge corner permit. Supported soles keep their ankle, angle and toe contact;
the knee opens through depth with fixed thigh and shin lengths. The bend eases
into its limit so a foot-facing reversal cannot introduce an abrupt depth
change. A long leg against a steep wall uses its best reachable knee bend while
retaining its sole contact. The native foot dimensions and braced toe pad stay
unchanged. During pull-up the free trailing shoe lifts above the lip before
planting, and foot-angle blends take the short path across the angle boundary.

A top that slopes downhill inward from the lip can offer a hand grip down to
sixty degrees below horizontal, independently of standing traction. Uphill tops
keep the ordinary foot-grip limit. This still requires a convex, exposed corner
and the same reachable hands, catch sweep and clear hanging space. Pull-ups use
the actual sloping top and complete body-clearance checks. When a clear landing
is too steep for traction, ordinary sliding takes over after the pull-up;
otherwise the player keeps hanging and can jump or drop away. This does not
make steep tops walkable or change a shallow crest into a ledge.

Running off a lip retains the departing surface velocity. A trailing foot may
briefly touch an outward-sloping bank, but a contact the player is moving away
from cannot redirect that momentum into a downhill slide.

A leap that falls just short meets the lip with the 18-unit bevel under the
toes before the hands reach it. A lip answers the same way however the terrain
is drawn. A rectangle and a polygon with the same outline give the same motion
on every frame, whatever the player holds, because three rules apply to both:

- Feet that come down across the lip's height in the step that carries them
  over it land on top.
- Feet that cross that height just outside the lip, with the body's width
  overlapping the wall, are stood off the wall and lose their run. A missed
  corner is a side contact, not support under empty space. A corner buried in
  a neighbouring piece is a seam in the ground, not a wall: a hop that lands
  just short of a flush seam keeps its run. It used to stop dead on about one
  such landing in twenty when the level listed the far piece first.
- A corner that meets the toe bevel pushes as the wall beneath it does: it
  stops movement into the wall and leaves the fall alone.

Rectangles settle the first two before the body sweep. Polygons find the same
lip from their outline: a vertical face whose upper end meets a top the player
can stand on. For the third, a polygon corner pushes the bevel diagonally,
which once turned a fast fall into a throw back out of the pit (410
units/second in, 250 back) from a 22-unit band of takeoffs. Cancelling that
throw only while the player held toward the lip left it in place for a player
holding nothing, holding away or holding Down, and without the first two rules
the polygon still stopped the body a frame later and up to 10 units further in
than the rectangle. Keeping the fall speed matters too: without it the toes
creep down the corner instead of dropping to the catch. Only fixed terrain and
the upright hull take part; loose props and a turned body keep the swept
contact. `tests/jumping-polygon-lip-leap.test.mjs` sweeps leaps, hops and
step-offs against both encodings.

Two things a polygon lip used to do went with the diagonal push, and routes
must not count on them. A running leap that met the lip a few units low was
slowed and crept up the bevel before dropping to the catch; it now stops at the
wall and drops at once, as it always did at a rectangle. No leap lost its
landing: the rectangle's lip is the more generous one, and a polygon lip now
gives a clean landing from about 3 more units of takeoff. Walking off a lip
pushed the body outward by about 50 units/second and slowed its fall; it now
drops straight, so a walk-off lands nearer the wall (84 units nearer after
Spire I's 640-unit drop).

Collision cuts a drawn outline into triangles, and the lines between them are
not surfaces. Where two corners meet at a point, the body's and the terrain's,
several directions separate them equally well, and roundoff used to choose
among them, including those cuts. Three rules now settle such a meeting the
same way however the outline is cut, leftward and rightward alike:

- A real face of the terrain answers before an edge of the body, a cut answers
  only when nothing else can, and of two alike the one met more squarely
  answers. This holds between the pieces of one solid as well as within one.
- A cut never supplies the way out of an overlap.
- A corner that only brushes past another, in and out at once, has met
  nothing. Feet that run off the end of a face pass through its corner point
  and keep the surface velocity they left with.

The place this matters most is the foot of a ramp, where feet that come down
the ramp arrive exactly at the point its pieces share. In a sweep of landings
on and around a ramp, about one in seventy used to take a push from a cut or
from the body's own bevel: most of those threw the player upward (a 934
units/second fall onto
a 45 degree ramp left at 467 forward and 123 up, or stopped at 40, depending
only on how the bank was drawn) and some stopped a run dead. It now does what
a landing anywhere else on that ramp does: the ramp turns the fall along
itself and the floor keeps the forward part. Running off a sloped lip used to
be bounced the same way (384 forward became 196 forward and 134 up at Round
Trip's first lip); it now leaves with the slope's own velocity.

A slide ends on ground where sliding friction alone would bring the slip to
rest, which is ground shallower than about 33 degrees. There the feet take
hold at once and the body lands with the speed it brought, under ordinary
ground control, as a fall onto that ground would. A face between that and the
46 degree grip limit holds a standing body but not a slipping one, so a slide
carries on across it. Slides used to end only by the corner fault above: the
two- or three-frame hop at the bottom of a slide was a push from a cut, and
what it left depended on the drawing (a 55 degree slide kept 446 units/second
rightward and 581 leftward, a 46.5 degree one 321 and none). A slide now keeps
the forward part of its speed, the same in both directions: 675 at 46.5
degrees, 759 at 55, 634 at 60, 400 at 70.

A steep face cannot take back the speed of a body that is leaving it with its
feet on such ground, however much of the hull still touches the face. Two
things depended on this. Past the toe bevel's 56 degrees the bevel's upper
corner rides the ramp instead of the feet, and the ramp used to brake the body
almost to a stop as the feet reached the flat (a 70 degree slide kept none of
its 400 forward). And ground built from pieces could stall a runner: where one
piece ends in a leaning face buried in the next, stepping from one top to the
other was taken for landing on that buried face, and a 410 units/second run
dropped to 55 or stopped (Spelunk's lower outcrop did this). Neither happens
now. Standing at the foot of a steep face and pressing into it is unchanged.
`tests/jumping-ramp-foot.test.mjs` drops, hops and slides the player onto ramp
feet drawn three ways in both directions, and runs across such seams.

Box grips allow the same 0.001-radian resting tilt that the prop solver corrects
once a box stops moving. Ordinary player contact must not remove a supported
box's lip because of imperceptible solver rotation. The box still needs two flat
base contacts, grounded support, and low vertical and angular speed; falling,
tipping, balancing, and floating boxes remain ineligible.
Supporting crates in a stack may retain that same resting tilt, with the
corresponding tiny height difference across the base. Grip eligibility accepts
those contacts, while independently squaring a crate still requires horizontal
supports so it cannot open a gap within the stack. Fresh-start normal-control
regressions climb all three layers from either side, dry and in shallow water,
in `tests/jumping-box-hang.test.mjs`.

Near a box's top, the two pushing palms must remain within one arm's reach of
each other. If a tiny tilt sends the higher palm to a distant top corner, lower
the pair onto the near face instead. Nearby contacts around a tumbling corner
retain their normal transition. Airborne hand preparation follows its existing
folded arc only as far as the drawn limb clears the solids; a raised knee uses
the same riser clearance as walking, including resting crate tilt. The packed
mountain regressions in `tests/jumping-box-bin.test.mjs` cover jumps, reaching,
sustained pushing, release and mirrored approaches at 120 and 30 Hz, including
the actual rendered skin as well as collision hulls.

Ropes up to 800 units use eight-unit material segments; longer ropes use
twelve-unit segments, with a shorter final segment when needed. Rope mass,
grip interpolation, impulses and saved rest distances use that same spacing.
Saved eight-unit layouts remain readable and rebuild their rest geometry without
changing the authored length or anchor. Longer spans still add independent
terrain bend joints at corners. Short ropes retain the finer resolution needed
around anchors and sloping exits.

Each synchronous rope solve shares validated terrain outlines and spatial
queries across its constraint passes. Outside particles only search for faces
within the rope radius; embedded particles still find the full separating face.
Terrain edits are checked again at the next solve. Constraint pass counts,
collision padding, damping, sleeping and offscreen simulation retain their
existing rules.

Rope contacts apply to the complete path, including spans between particles and
corner bends. Body corrections during climbing must keep adjacent spans clear;
clear endpoints alone cannot justify pulling a rope through an open gate or
window post. If the final constraint solve cuts through a solid, shorten that
step toward the previous clear configuration and reduce its stored velocity.
Rope contacts include gates and terrain throughout climbing and window transfers.
Regression coverage lives in `tests/jumping-rope-gate.test.mjs` and
`tests/browser/jumpingRopeGate.dev.spec.mjs`.

At a fixed rope pin, the first span's collision padding cannot exceed the pin's
actual clearance from that solid. A ball rolling across a ledge can touch the
pin; demanding the full rope radius there amplifies a tiny contact into an
unbounded correction of the first free particle. Solid penetration still
resolves, and subsequent spans retain their normal padding. Both rolling
directions and 120/30 Hz steps are covered in `tests/jumping-rope-props.test.mjs`.

### Rope travel

Hanging on a rope is arms-only: the body hangs below its hands and the feet never
take the rope, on a hanging rope or a tied one. Each hand keeps its own hold.
Traveling, the hands go hand over hand: one lets go and reaches to its next hold
while the other bears the weight, so a hand is free to aim a held tool only while it
is reaching on. Hanging still, both hold, the lower hand sliding up beside the other.
The highest a grip can go is 18 below the anchor (`ROPE_TOP_GRIP`), leaving the
reaching hands clear of it; catches and climbs both stop there.

Two bodies can share a rope, the player and Rbot. The player's step moves the rope
with its own load and Rbot rides it. Each body keeps its own stretch: a grip climbs
up to the other body's feet (66 below that body's grip, at its size) or down to its
hands, and no further, but one already too close is only kept from closing in, never
pushed away. While they share the rope, and afterwards until they come apart,
neither body blocks the other. Another moving body (the player, a robot) also never
shoves a body hanging on a rope, nor gives its feet a wall to brace on: it only
stops a climb into it. The rope would otherwise swing the shoved body straight back
(`model.ts` `sharesRope`, `passesThrough`; `tests/jumping-rbot-pursuit.test.mjs`).

Speed comes from reach, not rhythm. The hands keep a steady 2.5 to 3 changes a
second, and the grip travels the rhythm times each hand's stride along the rope:
about 48 a second shimmying along a level rope, 74 climbing up and 79 climbing
down (`ropeTravelSpeed`). Holding Left or Right fully along a level or sloped rope
builds, after half a second of travel and over about another second, into a swinging
run with longer reaches and a slightly slower rhythm, at about 70 a second; easing
off, stopping or turning back drops to the careful pace within 0.3 seconds. Setting
off or turning back, the grip eases up to speed rather than reversing at full pace.

The run is drawn heavy and loose (`stepRopeSway`). The hands change about 2.5
times a second, far quicker than a body the robot's size swings under gravity, so
the body cannot flip from arm to arm as one stiff piece. The chest leans only part
way along the line of the holding arm, the bearing arm stays nearly straight, and
the legs hang from the hips as a pendulum of their own under the game's gravity,
held toward the chest only by the hips' tone. A surge of the hips swings them back
and they swing on through each catch, so the body bends at the hips; easing off a
run, they keep swinging and settle over about a second and a half. Along a level or
sloping rope, the body also drops a little onto each arm as it takes the weight,
most when running. All of this is drawn only: the drop has its own spring, apart
from the sway whose motion the hang's physics reads.

A steep climb is drawn as a run of pulls (`stepRopeStroke`). The grip climbs at
an even pace, but the body is drawn rising in surges: still rising as a hand
takes hold, it settles as the other lets go, then surges as that hand reaches on,
at between 0.3 and 1.7 times the grip's speed. Over each pull it keeps the grip's
pace, so it is never drawn more than about 3 units from it, and it is drawn
furthest ahead as each hand takes hold, so a hand at full stretch never holds it
back. The elbows
point down, so the lower arm draws the rope down to the chest; the legs hang
together, a little forward, and the knees tuck a little with each surge. The
robot stays side-on while it climbs and turns its back to the camera only once
it stops. This too is drawn only; the physics never reads it.

The robot faces the way it travels along a rope and turns around instead of going
backward; the hands keep their holds while it turns. These rules apply to robots
too, since they share the player's contacts. A robot's planned leap off a rope toward
somewhere level or lower declines to catch that same rope again while it is still in
reach, holding Detach as a player would; leaping for somewhere above, it may take a
fresh grip higher up the same rope.

Tied ropes hang between two anchors (see the level format). Traveling along one
follows the same rules, sloped stretches included; arriving where it is tied
partway up a wall, the feet brace on the wall face as on a wall-side rope. When a
switch releases one anchor, riders keep their grip and swing down with the rope.
Regression coverage lives in `tests/jumping-tied-rope.test.mjs`,
`tests/jumping-climbables.test.mjs` and `tests/browser/jumpingTiedRope.dev.spec.mjs`.

Automatic steps up low terrain prefer their normal 12-unit landing inset, but
can shorten it to 8 units when the next riser leaves a narrow tread. Both flat
soles need supported landing contacts, and the entire path uses the ordinary
player hull against every solid, including the supporting stair. This allows
20-unit treads without skipping risers, bridging gaps or accepting unsupported
tiny shelves. The hand-assisted climb above 40 units retains its existing path.

Pull-ups first choose a clear, supported landing with all current solids present,
including loose props. Prefer the usual reach, then a compact stance near the lip.
This lets the player climb at the normal pace into an existing pocket beside a
box and use the ordinary grounded shove when continuing forward. Only plan a
route through a movable prop when no clear landing route exists.

When a loose object resists that pull-up, advance the climb by the collision-safe
fraction of the current physics step along its authored curve. Waiting for an
entire animation step to fit creates long frozen poses punctuated by full-step
jumps, even when rendering is fast. The root, torso/head contact hull and limbs
must share the accepted progress. Prop forces still probe the next requested
step, so a yielding box permits continuous progress while a pinned obstacle
holds a stable pose. Returning to the ledge remains available.

Hanging free from a ledge, nothing under the feet, the body swings from its
shoulders beneath arms locked to the grip (`hangSway`). A catch carries it on the
way it was going, toward the wall or away, settling over a second or so; after
that it sways slightly, the legs trailing the body and each foot drawn up a little
in turn. Swinging toward the wall, the trunk stops short of any face below the
lip and the feet keep clear of it; the palms, wrists and head never move. A braced
hang has no idle sway. Climbing on from a swing, the swing settles over a quarter of a
second. It is presentation only.

A loose ball can knock the player off a ledge. During a hang, the ball and
player share the closing speed perpendicular to the contact by mass. If that
would give the player at least 30 units/second, the grip breaks and the player
takes the impact with the normal re-grab delay. Otherwise the hands stay put
and the ball resolves against the held body. Above 5 units/second, a hit the
hands hold sets the body swinging. The moment of the impact about the grip
sets the direction and strength, including for a ball coming down on the
head just outside the lip. The legs trail the hips, or the knees flex with
the toes still planted against a wall. Further hits add to the swing as it
settles. This response is visual only and adds no speed to a jump or drop.
Glancing contact, boxes, and a blocked pull-up cannot drag a grip away from
its edge. See
`tests/jumping-ledge-clutter.test.mjs` for both directions and Ramping Up.

The usual pull-up lands 20 units inside the lip. If a resisted pull stays below
half its normal pace for 0.15 seconds, look again for a clear near-edge stance.
This includes space opened by a still-moving prop, without waiting for it to
stop. The pull may reposition smoothly onto a tighter path with an inset as
small as 8 units. Check the full path and supported destination against the
current collision world before choosing it, then sweep both repositioning and
progress. The compact pose keeps its hand/knee supports at the same corner and
plants its feet at the nearer destination. Lowering searches the same paths,
so a narrow standing space reached by a jump or pull-up can still lead back to
a hang. Moving props continue to receive the normal shove; an obstruction with
no clear alternative still stops the climb. These are shared movement rules,
not exceptions for particular objects or levels.

## Vertical actions and departures

Keyboard S/Down and controller Down set descend, crouch and drop together;
the touch down-drag produces the same combination. They are contextual actions,
not independently selectable dive and upright-floor-hold commands. W/Up requests
climbing. X, controller B/○ and the released downward touch flick explicitly
detach. A held Jump takes priority over grounded vertical acquisition. In flight,
Up can catch a ladder while Jump is held; catching consumes that press until it
is released and pressed again. Catch alignment checks the whole body against
terrain and mechanisms, so a platform lip cannot be crossed sideways. Holding
Up/Down keeps the ladder grip despite slight sideways steering; release vertical
input to step off sideways. A clear sideways departure into the air allows a
fresh Jump press for the next 0.1 seconds, so direction pressed slightly before
Jump still pushes off the ladder. This grace expires after use; explicit detach,
a consumed held Jump and a release blocked by terrain do not grant it.
In a hang, explicit detach
or an unlocked Down drop takes precedence over Jump.

Down ignores a ladder whose lower end is buried in the floor already supporting
the player. A rider arriving from above keeps its grip at a buried end and can
retreat. At a clear lower end, Down can finish crouched when a low ceiling leaves
room for crouching but not standing.

| Current situation | Action and priority |
| --- | --- |
| Supported, over an eligible ladder | Down boards directly through the floor. Up boards from below; at the upper end it keeps standing. At the bottom, Down does not reacquire. |
| Supported, near an exposed eligible lip without direct ladder boarding | Down first lowers along a clear pull-up path, before a nearby rope acquisition or crouch. The motor and contextual cue share `loweringOption`. |
| Supported, lip path blocked or outside its 32-unit reach | Try eligible vertical climbable acquisition, then crouch. A low ceiling never authorizes standing through a solid. |
| Supported at the middle of a ladder | Vertical input acquires it before ordinary crouch. A clear intermediate floor also permits sideways departure from the ladder. |
| Supported beside a rope | Gravity-facing downward input does not directly acquire the rope. Up can acquire it; airborne acquisition remains automatic. A deliberate lowering can transfer onto a rope or ladder at its lip. |
| Free in water | Up/Down steer ascent/dive; combine with horizontal movement for diagonals. Once swimming below the surface, release glides to a stop and floats upright at the reached depth. On the submerged floor, stand or walk with relaxed arms; Down crouches, release stands, and Up swims away. Swim to push loose props. Only stable supported crates offer a grip: use Up, with a surface jump first if needed. Terrain banks can catch automatically. |
| Hanging after deliberate lowering | Held Down stops in a safe hang. Release and a separate Down press drops once; explicit detach is immediate. Without horizontal input, letting go preserves facing toward the ledge despite its small outward clearance impulse. A fresh Jump leaps outward at 260 units/second and turns the figure outward; Up requests a clear pull-up. |
| Catching while Jump is held | The catch consumes that press. Release, then press again to depart; continued hold cannot launch or renew lift. |
| Inverted support | Up is the gravity-facing lowering request. Holding that original Up stops in a safe hang. Release and another Up press drops; Down requests a pull-up, and explicit detach is immediate. |

`verticalClimbOption` shares the motor's acquisition exclusions with feedback.
`actionFeedback.ts` describes the solved state without advancing physics or input;
its lowering cue uses the full exposed-edge/path check. Pull-up feedback only
advertises a currently clear landing. The motor can additionally start a safe
shove through a yielding loose prop, so a conservative cue may omit that option
while still offering Jump away and explicit detach. No cue promises a grip through
a force field or an obstructed lip. Keyboard/controller/touch labels describe their
actual bindings. Regression coverage includes the action-feedback suite and
`tests/browser/jumpingActions.spec.mjs`.

## Boundaries to preserve

- Animation may reposition limbs, but never the player's physical root.
- Gait uses resolved travel, not requested speed or velocity before a collision.
  Support transport happens before that measurement, so riding does not make
  the player walk in place. Precision movement remains a walk; above walking
  speed, blend into a longer jogging stride with an unloaded flight phase. The
  blend leaves the walk at full slope, so about 155 already jogs: easing in
  to the jog drew a hurried walking step up to about 185.
  Intermediate movement grows stride length rather than churning the walking
  steps; the established full-speed running stride remains unchanged. Planted
  footprints stay fixed to their support throughout the transition.
- Moving box and ball pushes open their supported step as sustained resolved
  travel increases. Do not retain a fixed tiny step and raise its cadence for
  faster pushes. Creep and blocked effort retain the compact brace; crouched
  work keeps its shorter reach. The loaded shoe stays anchored, leg lengths
  remain fixed, and presentation never changes the shove's physical speed.
  Coverage lives in `tests/jumping-push-stride.test.mjs` and
  `tests/browser/jumpingPushStride.dev.spec.mjs`.
- Hand targets use the contacted face, including a box's tilt. Feet sample their
  own points on the terrain, with the resolved support defining their stance.
- Jumping, turning away and losing support release the push constraint. Cosmetic
  blend-out is not a physical contact and cannot keep applying prop forces.
- A ground shove can add forward force to a ball, but cannot brake a ball that
  rolls faster than that shove. Such a ball remains a unilateral obstruction
  until it leaves reach; it supplies no working push pose or hand force and
  cannot accelerate the player beyond their ordinary steering. Released palms
  travel with the player's blend-out, and the arms retain their outgoing phase
  briefly when short supported steps give way to ordinary walking or running.
- Dry airborne ledge catches allow six additional units of horizontal hand
  approach beyond the previous body-near window. The vertical reach, exposed
  lip, facing, deliberate-release cooldown, collision sweep and clear hanging
  space remain required. A catch consumes a held Jump; Up still requests the
  separate, clearance-checked pull-up.
- Holding into a steep face from grippable footing stays supported and still,
  even at the end of a box or ledge. A ball pinned against a box presents its
  upper quarter to the hull's shoulder corner, a contact too steep to stand on;
  the clear stance is searched only as far as the footing reaches, never a full
  body width past its end (#106, Freight). Coverage lives in
  `tests/jumping-pinned-push.test.mjs` and `tests/jumping-friction.test.mjs`.
- A blocked body cannot keep pushing a receding face. When something else stops
  it (a crate riding the pushed one and slipping back against the chest, a low
  ceiling), a working push ends once the face is more than 30 units from the
  root; the push stride's ordinary gap is about 25 to 27. A new push on a
  blocked body starts only within 26.5, so it cannot flicker on and off.
- Something at head height during a push turns the whole trunk at the hip,
  just far enough: ducking forward under something above, straightening back
  from something in front or from the pushed face. The head never moves alone
  off its neck, and a trunk fitted forward to reach the palms keeps the head's
  turn from the torso.
- No drawn body is longer than itself (`athleteLimits.ts` `unstretched`, the last step of the presented pose): the
  trunk is at most `TRUNK_SLACK` over its standing length from the hips, limbs stay within `SOCKET_REACH` of their
  sockets and bones keep their lengths. A hand asked to be out of reach falls short (docs/jumping-melee.md).
- A flying kick is the one stroke that changes the jump it is thrown in (`shove.ts` `KICK_APEX`, `KICK_RISE`,
  `KICK_BRAKE`): the press gives up the jump's remaining lift, and the climb is braked at 6,500 units/s² to what
  carries the feet 50 units above the takeoff, or to 150 units/s if they are already higher. It never adds height
  or speed, and a tapped jump is unchanged. A kicker braced in the air on a body's hull still kicks: a hull is not
  a wall for this (docs/jumping-melee.md).
- The drawn rig stays inside fixed limits (`athleteLimits.ts`): exact bone
  lengths; no knee or elbow closes tighter than 15 degrees; the head within 80
  degrees of the torso's line at a neck length of 5.5 to 9 units; finite values.
  `presentedAthletePose` projects every pose into them last: a folded hinge
  reopens about its own plane, a turned head swings back onto its neck, and a
  non-finite pose is replaced by the actor's last valid one.
  `tests/jumping-rig-limits.test.mjs` holds every frame of every recorded route
  to them. Fix the pose that left the envelope where possible; the limits are a
  guarantee, not the design.
- Physical surfaces belong in the collision world. Do not add a second player
  overlap correction after `stepPlayer`, or rewind and recompute its animation.
- Add future surface friction properties to the contact's collider/material and
  use them in the existing traction calculations; keep material decisions out
  of the renderer.

`tests/jumping-player-contacts.test.mjs` covers contact selection, bracing,
release and support transport. The slope, friction, prop-collision, animation
and climbing suites cover the movement behavior around that boundary.

When a moving curved support exposes a lower walkable floor, an airborne stride
continues from its actual ankle position through the existing 80 ms swing
release. That shoe remains unloaded until its sole reaches the current surface;
declaring it planted above the floor would pull the pelvis down immediately.
This changes foot presentation only, including the visible leg's support state.
The player's collision root and the moving object's forces retain their normal
simulation. Slipping faces use the slide-entry handoff instead of this walking
landing. Coverage includes the actual moving-ball transfer in
`tests/jumping-foot-landings.test.mjs` and the complete steep-slide entry suite.

## Motion continuity and diagnostics

Uninterrupted unsupported travel with gravity beyond 0.9 seconds eases into a
horizontal prone pose over 0.28 seconds. Upward grav lifts use the same timing.
Lasting weightlessness floats instead of falling (see zero g below); a passing
moment of it, shorter than the settle time, still counts toward the fall.
Ordinary jump ascent travels against gravity. The descent of an ordinary jump
does not reach that threshold. Climbing, wall bracing and slope sliding interrupt the fall
timer. The fall state changes presentation only: steering, grabbing, pushing,
jump buffering and jumping retain their ordinary rules. Ground contact starts a
0.95-second automatic recovery: finish flattening, pause briefly, push onto hands
and knees, bring the feet under the body, then stand. Prone knees and elbows
face the contact plane, trailing toes point down, and the neck follows the
horizontal torso so the silhouette reads as belly-down. Jumping or catching a
grip interrupts the pose. A sprawled body that loses its support before it has
got up (sliding off a lip) falls on from the sprawl, easing out of it if it is
not falling fast, rather than snapping upright.
Active steering during recovery can spring into the supported walking gait.
Sideways drift after releasing movement retains the flat impact and full
hands-and-knees recovery; collision corrections and support transport do not
count as a new steering command. This distinction is covered in
`tests/jumping-traversal-presentation.test.mjs`.
Support transport and ordinary collision sweeps still apply; the animation does
not change the player hull. Gravity-facing ceiling contact returns to the normal
supported pose. Leaving weightlessness while traveling against gravity blends
back to the ordinary airborne pose over 0.28 seconds.
The same state runs in the reflected gravity frame. Respawn clears it.
Regression coverage lives in `tests/jumping-free-fall.test.mjs`.

Holding Down during a long fall pitches the player into a hands-first dive
over both land and water. Water entry blends into swimming. On dry ground a
dive at least halfway into its pose rolls over the shoulders and recovers in
0.08 seconds. Ground braking eases back to full strength over the first 0.22
seconds after impact, carrying the incoming horizontal speed. A vertical
dive gains no forward speed. Reversing brakes immediately, jumping interrupts
the roll, and keeping Down held leads into a crouch. The fixed simulation
step handles the roll even with animation disabled. See
`tests/jumping-dive.test.mjs`.

Hard prone landings (downward speed above 1000, prone blend above 0.35) and
strong humanoid repulsor impulses (at least 750) trigger a short constrained
ragdoll response. Angular springs carry impact momentum through the torso, neck,
shoulders, elbows, hips and knees. Bounded
joints, fixed bone lengths and the existing terrain/prop clearance solve keep
the rig together. Knee rotations preserve their incoming hinge direction rather
than extending backward. Falling and recoil share loose-body clearance, applied
after articulation so a landing does not clear the target and final rig twice.
The response scales with impulse magnitude, seeds from the outgoing pose, and
fades back into the active rig within 0.55 seconds. It is
presentation physics around the existing motor hull; it adds no input lock,
damage, death, displacement or longer recovery. Active walking uses the existing
fast get-up; jumping, gripping, bracing, sliding, working push contacts, gravity
turns, water entry and respawn release the response. Working palms and planted
shoes immediately use their real contacts. A gravity turn captures the loose
rig and releases live recoil in the same tick. Dry gravity inversion uses the
same local rig.
The untimed **Impact Lab** development room provides a repeatable high drop,
return ladder and separated repulsor bay. Focused regressions live in
`tests/jumping-impact-ragdoll.test.mjs`.

Prone limbs clear the terrain on the same side as their shoulder or hip. A
penetrating knee, ankle or hand must not take a thin wall's nearer far-side exit
and leave its connecting bone through the wall. The visible foot clearance also
includes the curved skin between contour samples. These presentation corrections
retain fixed bone lengths and leave the collision root unchanged. Mirrored thin
walls, ordinary walk-offs and complete rendered outlines are covered in
`tests/jumping-prone-clearance-acceptance.test.mjs`.

A reach retains the free arm's existing bend through depth, unfolding it as
contact weight increases. Reconstructing its projected angles at full planar
bone length would visibly extend the wrist even at zero reach weight. Both
ordinary and reflected gravity preserve the original rig at zero weight and
fixed 3D bone lengths throughout the blend. Coverage lives in
`tests/jumping-ledge-reach-depth.test.mjs`.

Pose rotations carry the head and explicit palm angles along with their points.
Every arm transfer retains its actual palm contour at zero and full blend,
including transitions from a loaded grip into a free hand. Retargeting, pose
transfers, and wall braces share the fixed-length 3D frame in `limbPose.ts`;
ledge reaches and free-limb bend searches share bone and palm clearance checks.
The traversal modes still select their own targets, bend paths, and anchors.
`tests/jumping-pose-transitions.test.mjs` covers rope-turn head orientation,
release continuity, both facings, and reflected gravity frames.

Dry ledge preparation measures both visible shoulders, starts within 28 units,
and waits for a lip ahead of the body with a clear hand path. Departing motion,
prone falls, slides and wall braces retain their own pose. Candidate selection
compares target strengths before easing, retains a usable target through small
ties and uses coordinates to resolve equal candidates consistently. A physical
push owns its hands; otherwise a selected ledge preparation takes precedence
over an object preparation. These checks do not change physical catch windows.

Ordinary object preparation budgets 240 ms of closing travel before the existing
38-unit pushing window, with a minimum starting gap of 50 units. Relative player
and prop speed gives running approaches more lead distance than walking or
crouching. The unloaded hands and supported trunk gather together toward the
incoming stance; their target reach is capped at the working-window distance,
so an earlier preparation cannot pull the body toward a distant surface. It
supplies no force or player translation and preserves the gait's foot targets.
Both preparation and force use the same motor face and crouched-height query;
curved grips preview the height available at the start of working contact.
Released load fades from the actual outgoing stance even while preparation
continues. A canceled step retains its captured rig and
planned turn toward incoming palms until the real contact owns the transfer;
it does not restart an ordinary free reach during one-tick slips. Coverage lives
in `tests/jumping-reach-preparation.test.mjs`, `tests/jumping-push-anticipation.test.mjs`
and the returning-step regressions.

Catch transfers carry an elbow's bend around the wrist axis through a fixed
reference plane. Opposed bends cannot cancel and flip midway through the reach.
The actual outgoing palm offset and wrapped angle survive a zero-weight reach
and blend continuously into the grip, including arms already folded through
depth beside terrain. Bone lengths and loaded palm anchors remain fixed.

Limb clearance reuses an exactly matching palm position and angle only within
one read-only limb solve. Bend candidates share their root and endpoint caps;
an obstructed cap or fixed-angle palm rejects the common target before searching
its 33 bend planes. Full contour samples, bend order and clearance tolerances
remain in use. Escapade tower regressions cover fresh walking departures into
catches in the complete authored world, with only the entrance repositioned.

A fading pushing pose remembers its collider identity until the blend reaches
zero. Reacquiring that same surface resumes the existing blend, including after
a brief gap in a moving box, ball or bot contact. A new surface starts its own
blend. This memory is presentation only: missing contacts release physical forces
immediately, and jumping or turning away still clears the pose.

Every drawn push starts from the pose actually drawn, on every footing, ice or
grip (`nextPushPose` and `drawnPalmShift` in `playerContacts.ts`, `locomotionPose.ts`):

- The drawn stance (`ready`) forms over a tenth of a second from wherever it was,
  rather than snapping to the full stance, palms on the face, when the first force
  lands. The palms are therefore on their contact once the push has formed (about
  0.1 s), not on the first loaded frame; tests check them with
  `tests/helpers/jumpingDrawnPush.mjs`.
- The body joins the stance (`stance`) no faster than that either. In the air only
  a working push moves the body, while the arms may already reach, so touching
  down mid-reach no longer throws the trunk forward in one frame.
- The trunk meets the working palms only as far as the push has formed (its
  `amount`), over the first half unit past the arms' full stretch, and leaves them
  as the release fades. Part way it is mixed through the limbs' own bends, so bones
  keep their lengths, and a hand the mix sinks into a solid is cleared again.
- A drawn palm is an anchor for arm clearance only once it has arrived on its
  contact; on its way it clears like a free hand.
- When the contact's wrists jump beyond the prop's own travel, the palms come
  across from where they are drawn: more than 6 units, or a face turning more than
  30 degrees, for palms bearing force (a tumbling crate's next face, taken in a frame
  or two); more than 3 units for a free reach, which glides over about 0.1 s (a reach
  that becomes a working push lower on the face, a fading release re-found where the
  crate slid on, a corner grip whose face turns). The wrist, not the palm, is kept,
  because a turning palm face swings the wrist and the whole reach with it.

The motor's push rig (`updatePushRig`), which gameplay reads (`gameplayPose.ts`
draws it in place of the drawn push), keeps its own rules: its force-bearing palms
are established at once and its trunk fitted at once, except on ice, and its
release is slower on ice. The drawn push is never read by physics.

A dry turn budgets every cleared joint (`advanceDryTurn`): in an ordinary turn a
joint may follow its target's own motion and close the rest of the gap at 600
units a second, so a turn that hands over to a stride already under way ends when
the drawn pose has caught up, rather than closing the gap in its last frame.
Slides, reaches, departures, recoils and returning steps keep the bare 600 units
a second. A turn into a working push holds the arms to the incoming palms only
once the drawn push has formed there; until then it turns like a reach, trunk
whole and hands on their way. A shoe the stride sets down while an ordinary turn
is still drawing it elsewhere (short of the contact, or high in its swing) comes
down onto that contact with the turn, and is held to it once it is drawn there.
The contact stays where the stride put it; setting it down where the foot was
drawn left it planted out of step with the stride.

The gravity and size frames carry the drawn palms' offset (`shift`) with the
palms.

Landing preparation (`landingPreparation`) weighs every contact its sweep meets,
counting each contact's time from the start of the whole sweep. A face the body
slides down (a crate tipped a fraction of a degree, whose normal leans slightly
upward) therefore no longer hides the floor below and flickers the arms. A riser
for a stepping foot (`clearTerrain` in `footwork.ts`) includes faces within about
a degree of vertical, so a stepping foot is kept behind a slightly tipped pushed
crate rather than lifted over its face for a frame.

Push and turn scenes are checked for single-frame joint jumps in
`tests/jumping-push-engage.test.mjs`.

A stationary reversal between blocked pushing faces releases the outgoing
hands and reaches toward the incoming brace over the ordinary dry turn. This
is an explicit presentation distinction: the motor selects the new pressure
immediately, while the artwork does not claim an established hand load during
the reach. It is allowed only while the contacted prop's speed is below one
world unit per second. Moving-prop acquisition and returning-step transfers
retain their exact incoming palms; no shove-induced visible object movement is
shown with hands in transit. The completed blocked brace also retains its actual
palms. Planted shoes keep their motor-owned ankles and material orientation,
and the final cleared turning joints are budgeted in three dimensions.
Coverage includes the repeated opposed-box/ball matrix in
`tests/jumping-dry-turn.test.mjs` and the normal keyboard sequence in
`tests/browser/jumpingMotion.spec.mjs`. Motion diagnostics identify this visual
reach separately from an established brace.

Sliding uses the same blended locomotion pose on contact and release. The raw
`sliding.active` flag must not instantly replace the falling or running rig;
the slide amount blends both the body pose and its foot-plane correction. The
finished feet still clear actual terrain. This matters when a falling player
repeatedly touches a ball as it rolls away: real contact gaps can occur without
the limbs snapping back and forth. A separate wall brace keeps its own contact
and release blend when a slope contact starts, and both poses compose through
their existing weights.

A body wedged between a wall and a ball that rests against it, as after pressing
back toward a crate from the ball's steep shoulder, is carried by the ball but
meets it only every few ticks: the ball rolls away and the body falls to catch up.
While the wall brace is active, the slide pose holds between those contacts and
keeps blending in as long as a short drop of the hull (2.5 units) would meet a
steep face leaning the same way. Without a brace a lapsed slide fades as usual, so
a body that brushes a steep face and lands does not carry the slide into its
footing. The pose follows that
face's nearest point to the body, as a touching tick records it. The slide also
starts from an active brace on the tick the face the feet stood on turns too
steep under them, so the brace never shows alone first. Across the gap the brace leaves the feet on the
slipping face: they do not climb the wall, and the hips do not swing out over
the ball. The motor never reads the held slide: `sliding.active` stays false and
its angle and time keep the last contact's values on held ticks, so body motion is
unchanged. `tests/jumping-ball-wedge-pose.test.mjs`
presses into the gap in both directions at 120/30 Hz.

The blended slide trunk clears the actual terrain before the arms and legs are
solved to their targets. A nearly vertical slip must not pull the head or torso
through a wall that the motor hull already cleared. This correction changes
only the visible pose and retains the limb lengths and contact targets.
`tests/jumping-wall-slide-clearance.test.mjs` freezes Exit's two-column encounter
and checks both directions at 120/30 Hz.

When the brace and slip describe the same canted face, the loaded palms keep
their wall targets. Gravity-field bobbing can start and stop the downhill slip
without pulling the palms off that wall; hands can travel along the face to stay
within reach of the moving shoulders. The arm reach carries its elbow bend
through depth so the forearm cannot flip halfway through the brace. This changes
presentation only; collision, sliding friction, and fresh wall jumps keep their
ordinary rules. `tests/jumping-canted-float.test.mjs` covers repeated bobs on
either side and in either gravity orientation at 120/30 Hz.
In weak gravity, the same-face slip also retains the relaxed wall-brace body
instead of planting the feet beneath a straightened torso against the wall.
This blends back to downhill balance as the gravity strength increases.

Facing up a steep slope, as against a canted wall, the knees can only bend toward
it. From about 40 degrees, fully by 60, the hips sit back from the face, the feet
come together, and the soles tilt their toes up no more than about 35 degrees,
the ankle raised until the toes rest on the face. A sole laid flat along a steep
face would need an impossible ankle bend, and the ankle correction would fold
the knees backward to fit it. The ordinary downhill slide is unchanged.

Sliding down a canted wall, the palms stay on the face at a fixed height above
the shoulders wherever the face is actually there, placed on the real surface,
for as long as the brace holds. At a corner the brace's own hand contacts lapse
until the body has slid past it, and the slip's contact leaves the brace's face a
step or two before the brace moves on; neither drops the palms. Sliding off the
foot of a face, the slip's last contact stays behind on the wall, so the fading
slide pose falls with the body, never more than a few units from it, rather than
hanging up there and snapping down on landing. All of this is presentation only.

The last supported rig transfers into a new slide over 120 ms, including a
one-tick slip that temporarily loses contact. A contact-selected facing change
retains the outgoing rig while mechanical steering and fresh jumps remain
immediate. Sliding turns use a 160 ms visible handoff. A connected grippable
face can prepare the next landing up to 100 ms ahead. Its outgoing rig remains
owned until the cleared target is reachable within five units of 3D joint and
shoe-material travel per 1/120-second step. Shoe facing passes through the end
view, and a knee crosses its reach axis through depth. Braking keeps the visible
direction of the outgoing coast and hands the completed landing rig to the dry
turn when needed. These presentation states never supply physical support or
change the exact collision/friction contact. Actual support, gripping, water,
gravity reorientation and cancellation keep their existing control ownership.
Loaded landing shoes reach the actual drawn floor after the pose transfer;
the pelvis lowers only enough to retain reachable fixed leg lengths. That
solved support obeys the same continuity limit. Swing feet retain the running
stride's brief flight phase. Broader dynamic/brief-contact review is tracked in #56;
continuity and clearance alone do not prove a convincing support transfer.

Open either development or production builds with `?motionDebug=1` to observe
the final player state after each physics step with `JumpingMotionDiagnostics`.
This observer is opt-in because it solves the complete pose at 120 Hz in addition
to rendering, which can be expensive around cave lips. It reports repeated contact/state
reversals, abrupt joint reversals relative to the body, and physical root
oscillation separately. These are diagnostic candidates, not proof of a bug.
Intent changes, pauses, new players, respawns and teleports break the detection
window. Ordinary single transitions and continuously changing surface identities
do not count as repeated reversals.

Each episode emits one `[Jumping motion]` console warning. In browser developer
tools, `window.jumpingMotion.read()` returns detached copies of the most recent
two seconds (at most 240 samples) and the last eight reports, including level ID,
inputs, positions, velocities, contact identities, blend weights and local joint
positions. Reports survive pauses/restarts so they can be inspected afterward;
they remain in memory and are never sent to a server. Ordinary play without
the flag does not sample poses for diagnostics.

The observer never changes physics or filters the rendered pose. Use captures to
find and fix unstable contacts or interrupted blends at their source. Do not
hold a physical contact alive, delay controls, move the player root, or smooth
planted feet away from their surface merely to conceal an oscillation.

## Frictionless terrain

A terrain piece with `frictionless: true` is ice. It has one friction coefficient,
for holding and sliding alike, shared by feet and loose props (`SLICK` in
`src/games/jumping/friction.ts`, 0.1), and one sliding rule (`slideOn`): a slide
loses the coefficient times its load (gravity times the cosine of the slope) each
second, and never reverses.

- **Holding.** Feet and props hold on slopes up to about 6 degrees, through the same
  `canGrip` balance used everywhere else; anything steeper slides.
- **Feet on level ice** push off no harder than that friction allows
  (`slickVelocity`): a held direction speeds up or brakes toward its pace, and
  letting go slides to rest, all at about 155 per second squared. Getting moving is
  as hard as stopping. A let-go glide from a run covers about 540 and lasts about
  2.6 seconds; ordinary ground stops in a stride.
- **Props** meet the same friction. Matter pairs take the lower friction of two
  bodies, and making a body static resets its friction to 1, so slick terrain
  bodies set Matter's friction to zero after creation: Matter's contact friction
  stops a sliding box within a stride at any setting this low. `propPhysics.ts`
  applies `slideOn` along the supporting surface after each step instead, unless
  the prop is being pushed. A crate or ball at 300 slides about 290. The static
  slope hold and the ball's ordinary settling drag do not apply on ice.
- **Faces the feet cannot grip**, on any terrain. Walking or sliding into a face
  steeper than the surface's grip holds, the feet plant at the crease and shed what
  speed their grip allows in a planted moment (`CREASE_PLANT`, 0.3 seconds, in
  `model.ts`). Whatever is left carries the body on up the face, along it, and the
  ordinary slide slows it and brings it back down. Ordinary grip sheds more than a
  full run, so walking or running into a steep face stops at its foot as it always
  has; ice sheds little, so a glide carries partway up a slick slope.

Drawn (`characterAnimation.ts`), a body on ice with nothing held slides on planted
feet, its footwork carried as without weight. Any held direction moves the legs:
starting off, braking or pushing up a slick slope, they step at a walking pace and
the planted feet slip back under the body by however much it falls short of that
pace; travelling the way it faces faster than that, they keep pace with it as in an
ordinary run, pushing a crate included. On a slick slope the sliding pose's feet step
along the face in turn (`anim.scrabble`). Pushing on ice, the stance eases in over a
tenth of a second from a standstill and unwinds over 0.4 seconds when let go; let go
the trunk meets the palms only as they take the face, not while they reach for it (a
sprint at a crate leans no further than on ordinary ground), leaves them as gradually
as the hands let go, and palms taken up again during that unwind come across from
where they are drawn. Sliding fast with nothing
held, whether after letting go of a crate or from a run, the player glides in a
curler's stance (`anim.curl`): hips sunk, trunk pitched forward, front foot under the
hips and the trailing leg back, on sliding feet, rising out of it as the slide slows.
A held direction takes the legs out of it at once. Gliding on onto ordinary ground,
the stance eases out as the feet stop; where two pieces of ground meet flush, their
touching sides are solid ground to the legs, not a riser to clear
(`clearRiserLeg` in `athleteClearance.ts`), so the trailing foot does not jump at
the seam. Gliding off a step down, the trailing foot is still over the tread as the
body leaves it and its airborne tilt sinks the sole a few units into the tread's
top; a sole nearer that open top than the step's face leaves through the top, as
airborne feet do, rather than being pushed out through the face across the whole
tread in one frame. Ordinary pushing keeps its
first-force palms. Physics reads none of it.

Ground following and landings use the piece's own grip, so walking or coasting onto
a slick ramp hands the body to the ordinary slide rather than a walking support.
Step-ups need a foothold, so none starts from slick footing. A lip is not a step:
ground following carries a body on slick footing, gliding or running, up over a
rise of at most `SLIDE_LIP` (2 units, `model.ts`) onto the next fixed piece, paying the
climb from its speed as a rise of that height would (a glide at 320 keeps about
315). The body hull's toe bevel reaches the lip's edge a little before the feet do,
so the body is carried onto the top as the toe gets there rather than catching on
the corner. A glide too slow to pay the rise, a loose prop, a lip without headroom,
and anything taller meet the lip as a step, which slick footing still cannot climb.
Pushing works on ice,
as curling (docs/jumping-ice.md): a crate sliding on ice offers almost nothing to
push against, so a push drives it toward the pace the pusher asks for rather than the
walking shove a crate dragging on ordinary ground takes. Feet on grippy footing push
it off as hard as any shove; feet on ice push it only as hard as the ice grips them,
shared between pusher and crate by mass, so a pair on the ice gathers speed slowly.
The hands stay on the face across the edge onto the ice, and letting go leaves both
sliding by the same friction. Feet on ice cannot walk the body to its push stance
any faster or slower than its own steering or the crate it follows, forward or
back: a body closer than the stance bends its arms rather than being drawn back. Jumps,
wall braces, wall jumps, ledges, ladders and ropes do not depend on surface grip and
work as usual. Shovebots keep their wheel drive. The look is part of the contract: a
pale glaze along every exposed face, with glints on its tops
(`src/games/jumping/slickTerrain.ts`). Coverage lives in
`tests/jumping-frictionless-terrain.test.mjs`.

## Gravity fields

Gravity plates define fixed rectangles and use standard switched or Always on
power. They obey EMP independently of logical relay outputs. For the player and
normal-weight props, acceleration is the area-weighted mean of the field across the body.
Each overlapping active device contributes equally at a point; ordinary gravity
applies outside all fields. This prevents a center-point threshold from abruptly
reversing a large object. The player uses its tapered collision hull, rotated
boxes use their square hull, and balls use exact disk/rectangle intersection.
Rope particles use their local field multiplier with the rope's usual baseline.
Grips and authored climbing paths retain their constraints; release returns the
body to free movement. Field forces act through the center of mass.

Balls and boxes have an optional `weight` preset: Normal has 1× mass and Heavy
has 3×. The preset scales solver mass and rotational inertia together;
collision impulses use that real mass. Player and shovebot
push motors retain their normal force budget rather than increasing force to
cancel the extra weight. Negative plate lift is a fixed lifting force, scaled
inversely by this mass factor; heavy props rise more slowly and float deeper
at a plate boundary. Ordinary falling, positive gravity and zero gravity
remain mass-independent.
Cached field spans store their negative lift contribution. Each prop scales it
inside the existing area integration; no additional clipping, bodies or solver
passes are needed. The cached maximum lift also bounds fast-prop substeps.
Unspecified weights preserve existing behavior. The retired light preset is
normalized to ordinary weight on load. Regression coverage is in
`tests/jumping-prop-weights.test.mjs`.

Zero g is gravity, including a sideways pull, within five percent of normal.
Its handling engages once weightlessness has lasted `zeroGravitySettle`
(0.04 seconds), so a body crossing a flipping field's edge keeps ordinary flight
for that step or two. Then:

- Air resistance acts on both axes: velocity decays at `0.15 + 0.0009 * speed`
  per second, gentle at a drift and firmer at speed. With no thrust, the boots
  trim a slow drift: up to 0.5 per second more, fading in below 50, drawn as
  small puffs against it. A 60 nudge still carries about 180 before it stops.
- Booster boots thrust 320 per second squared toward the held screen direction
  (Up and Down included) for as long as it is held; only the air limits the
  speed, near 518 with a direction held. Thrust against the drift brakes twice
  as hard, never past a stop.
- Nothing walks. A held direction that does not press into the surface lifts a
  standing body off it on its boots; one that presses in skates the body along
  the surface on its boots. Otherwise the feet hold: the drift a slow landing
  brings dies away within about 0.15 seconds (`zeroGravityGrip`), except on
  frictionless terrain. Jump pushes off every surface the body touches (floor,
  wall, ceiling or a corner) at 500, opposite the surface, blended with a held
  direction that does not press into it.
- A body heading for a surface rolls feet-first toward it with a released turn
  into that surface's frame. The arrival is predicted from the air's slowing and
  any held thrust or braking, measured to where the body would meet the surface
  feet-first. The roll takes 0.5 to 0.9 seconds and finishes with 0.3 seconds of
  travel left; one that will arrive sooner than planned hurries (down to 0.18
  seconds) to finish first. It turns back if the body stops heading there, unless
  it is already against the surface, where it pivots onto the feet. A plain
  block counts by the face the feet-first body (its width across the travel)
  will meet, found from the body's middle and the travel rather than the turning
  hull, and not at all if that body would pass it by, so a corner gives the same
  face however the hull is turned. The look-ahead can still lose a surface for a
  few frames, so the roll keeps a tally that fills while its surface is out of
  sight (or gives another footing) and drains while it is in sight: it turns
  back only when 0.2 seconds have built up, and one turning back turns on toward
  the surface again only once the tally has drained. A floating body braces
  only on a wall it faces or steers toward: a brace turns the body to face its
  wall, and one its back brushes would spin it round with nothing held. The hull
  always turns the short way; a body drawn head-first for the surface flips
  forward in the drawing only (jumping-animation.md), so physics never depends
  on animation. During the roll the standing body's rectangle checks are
  skipped: the turned hull's sweep meets surfaces. Only a surface the body
  reaches while still weightless counts: one past the edge of the weightless
  field (a wall just beyond a plate's end) is met with weight, so the body
  does not roll for it. A roll begun for it left the body on its side or its
  head as weight came back mid-roll, and it landed that way.
- Weight coming back to a body that has flown flat out for at least 0.25
  seconds (`flatOut`: along its facing at 260 or more, more across gravity than
  along it, with no weightless landing ahead) flings it prone: the float draws
  such a body stretched head-first along its travel, so it falls that way at
  once, lands sprawled and gets up as from a long fall (Motion continuity
  above), however short the drop. A body that has only just left a surface, or
  is coasting onto one, is still drawn upright and lands on its feet.
- Arriving at up to 170, measured across the surface (which may slope), the body
  lands and stays; feet left a hair off a surface by a roll settle onto it.
  Faster, however the last step meets the surface, the legs absorb it. Weightless
  legs are a critically damped spring (`springCrouch`): the hit strikes it so the
  knees give from the touch, folding deeper the harder the hit (nearly a full
  crouch from 240), and the fold bottoms out `zeroGravityAbsorbTime` (0.12
  seconds) later whatever its depth. From the bottom the legs push for 0.05
  seconds with the feet planted, driving the hip away ever faster, and the feet
  leave straight out from the surface at 0.35 of the arrival speed; the legs
  finish straightening in the air. A crouch asked for folds most of the way in
  0.2 seconds on a stiffer setting of the same spring. Ground under the feet
  always lands this way rather than bouncing off at contact.
- A gravity flip turn caught halfway by lasting weightlessness finishes toward
  the frame it was heading for instead of holding (it would block the float).
- Loose props wholly inside lasting weightlessness (every part of them; one
  straddling two fields that average out is not) follow the same rules
  (docs/jumping-zero-g-objects.md). They feel the player's air, and sleep only
  once it has all but stopped them (below 1 a second), so a drift dies away
  rather than stopping dead; with no pull at all a slow one also takes the
  player's settle drag. A contact one begins with a surface or another prop
  closing faster than 30 rebounds at 0.5 of that speed for a ball and 0.3 for a
  box, applied as an impulse at the contact point after the solve (Matter's own
  restitution reaches a box's two-cornered contact only weakly); every body keeps
  restitution 0, so nothing bounces under weight.
- The player and a floating prop share one momentum budget, with the prop
  solver's masses (the player 2.5). A body bump exchanges momentum as before. A
  body arriving feet-first lands on the prop instead (the legs absorb a fast
  arrival and push off again), and the prop takes the player's share of how fast
  the body was closing on it while the player rides it on. A jump or a rebound
  off a prop alone is computed as if the prop were fixed and published as a
  body contact's `kick`; once a tick, before the prop substeps, the prop takes
  the player's share of it the other way and the player gives that share back,
  so a light prop sends the player off more slowly.
- A body coasting at a prop at least 40 across, closing on it faster than 20, rolls
  feet-first onto it as onto terrain. Boots driving at a prop (thrust along the
  travel at 0.3 or more) push it instead: within 34 of the hull the contact
  publishes a floating push with palms on its near face at the standing push's
  height, working through the body's load as a swimmer's push does. Up held at a
  prop overhead puts the palms on its underside. A prop and the body closing on
  each other faster than 30, driven at or not, bring the palms up the same way
  without a push's effort (the bump is still the body's), so the hands meet it.
  Palms handed from one prop to the next keep their offset from the new places,
  dying away over about 0.08 seconds, and released palms fade out as a
  swimmer's do. Meeting a
  prop the body keeps pace with it rather than stopping dead behind it, and a
  prop's curved face is never a slope to slide down or a wall to brace on, so
  held thrust is one continuous push, Up or Down held at one loading it as a
  sideways push does; the body keeps pace with a prop overhead only while Up
  drives it, and drifts clear when let go. A turn that starts after the step has
  published its contacts keeps any reaction still owed to a prop.
- A roll through a big turn takes more of the time its arrival leaves (up to
  finishing just short of the surface), so it peaks under about 3.5 rad/s when
  there is time; a late arrival still turns as fast as it must to land
  feet-first on terrain. A roll onto a floating prop is timed by how fast the two
  close on each other, and one that would have to be quicker than 0.55 of
  unhurried is not started: the hands take the prop. A roll turned back unrolls
  unhurried. A body resting against a prop it is not driving at or closing on
  keeps its palms on it, and the controller's own weightless rebound never acts
  off a loose prop (the body bump exchanges momentum instead).
- Gravity sets walking traction: lighter gravity gives less grip to start and
  stop with.

Grounded and climbing controls otherwise retain their contact rules. Loose props
retain their existing free-drift behavior.

A free-flight collision in reduced gravity with an unsupported prop, or a
weightless collision, exchanges normal momentum using the player's mass and
the prop's mass and rotational inertia. The player slows or recoils,
and off-center box impacts also impart spin. Relative swept contacts work even
with neutral input or when the prop is approaching the player; solid barriers
occlude them. Solver substeps recompute remaining closing speed so an impact
cannot apply its initial momentum repeatedly. Ordinary grounded shoves, bracing
and gravitational loads continue through the existing contact-force policy.
This applies to floating props in weak gravity as well as zero gravity.
Regression coverage lives in `tests/jumping-zero-gravity.test.mjs`; `tests/jumping-zero-gravity-surfaces.test.mjs`
sweeps arrivals on floors, ceilings, both wall faces, a ramp, a sloping ceiling, a leaning wall and frictionless
floor, coasting and under thrust, across speeds either side of the stick limit and angles of attack to 60 degrees.

Dry gravity fields change acceleration and preserve velocity through their
boundaries. An upward field launches the player, balls and boxes beyond its top;
stronger fields build more exit speed within the ordinary integration bounds.
Partial coverage blends the force, without adding surface damping or a velocity
reset. Ordinary gravity outside the field eventually turns an upward flight.
`tests/jumping-gravity-momentum.test.mjs` covers field strength, rotated boxes,
different update rates and dry fields in levels that also contain water.

At the water surface, partial coverage supplies a restoring force. Critical
vertical damping uses the local force gradient to settle bobbing. Water retains
its existing submerged resistance and floating behavior. Surface damping applies
only where water overlaps the body, including its neighboring vertical samples.
Floating props can sleep after settling; impacts and loading wake them.
Landing on a floating prop exchanges momentum and applies the rider's ongoing
weight. Off-center impacts can rotate a box; unloading lets it rise again.
Rider loads follow the live carried position during every prop solver substep,
so a centered rider does not add a false torque as the box drifts. Planted foot
anchors and foot angles rotate with a tilting support; carrying does not advance
the walking gait.

### Sideways fields and wall footing

A gravity plate with `facing: "left" | "right"` stands its emitter on the
rectangle's right or left edge, and its field pulls sideways instead of down:
positive gravity toward the emitter's edge, negative away from it. The field cell
stores a horizontal multiplier (`side`) beside the vertical one; a sideways device
contributes nothing vertical, so it replaces ordinary gravity inside its rectangle.
Overlapping devices still average per point, and bodies average the vector over their
area, so a body straddling a floor field and a wall field feels a diagonal pull.
Sideways pull is not lift: it does not scale with prop weight. Water may not share a
sideways rectangle.

Props receive the sideways pull in the solver's pre-step correction alongside the
vertical difference, and count as falling (so they stay awake) whenever the vector is
non-zero and they are not grounded. Rope particles add the horizontal term to their
Verlet step. Shovebots keep ordinary gravity.

The player gains a third footing besides the floor and the ceiling: a wall
(`src/games/jumping/wallFrame.ts`). `p.wall` names the side gravity pulls toward,
and the ordinary controller runs in a frame turned a quarter so that wall is its
floor. Unlike the ceiling's reflection, the frame is a rotation, but controls stay
screen-relative as they do on a ceiling (`wallInput`): Up and Down walk up and down the
wall and steer along it in the air, pressing toward the wall crouches into it (as Up
crouches toward a ceiling), and pressing away stands and looks out. Inside the frame, the pull across the wall is gravity
and the pull along it acts on a free body as a sideways acceleration; in the ordinary
frame a sideways pull likewise accelerates a free body. When the pull along an axis
clearly wins (by a 1.25 margin, with hysteresis toward the current footing), a free
body starts a released turn of a quarter (between a wall and the floor or a ceiling) or
a half (wall to wall), lifting off its footing if needed. A turn follows the pull: it
unwinds if the pull that started it goes, and an ordinary floor/ceiling half-turn that a
sideways pull catches becomes a turn onto the wall from where it stands, rather than
waiting for a vertical pull that the field no longer supplies. The pull along a wall acts
on a free body throughout, including during a turn. The turn pivots about the feet with the ordinary
released-turn clearance, and the frame changes only when it completes. Position,
velocity and facing carry across; footwork, contacts, braces, slides and pushes start
afresh, because a quarter turn changes what a lone wall x or floor y means.

Player state is stored in world coordinates and turned into the frame for each query,
as the reflected frame does. Pairs, vectors, angles and slopes turn exactly; lone line
values change sign by a fixed rule. Pose resolution, impact ragdolls, contacts and
deferred per-frame animation all enter the same frame; `playerTurnAngle` includes the
frame's quarter turn, so world hull consumers (field coverage, prop collision, plates,
camera) see the turned body. Drawing rotates the athlete by the frame angle.

A wall offers free and grounded movement only: walking, running, crouching, slopes
and jumping. Ledge grips, step-ups, ladders, ropes, swimming and
pushing props are not offered from a wall; ropes keep swinging in the world meanwhile.
Hanging or climbing bodies keep their grip in a sideways field and do not turn.
Exits, lift boarding, robot riding and floor plates require ordinary footing. A quarter
turn between a wall and a ceiling also crosses between the turned frame and the
ceiling's reflected frame, so it reverses the facing, as the reflected frame's own
half-turn does. Coverage lives in
`tests/jumping-sideways-gravity.test.mjs`.

### Buoyant lever switches

Float switches use a normal-weight ball in the ordinary prop solver, constrained
to a fixed wall pivot by a rigid arm. Forces and contacts move the ball along
its arc. The hinge preserves tangential momentum, removes radial motion, and
absorbs outward motion at the travel stops. Water buoyancy, area-weighted grav
lift, prop collisions, and player loads use the existing ball rules. The arm is
a visual linkage rather than a separate standing surface. Obstructions can
stop the ball before its contact changes; the sensor never follows water height
or a field's powered state directly.

Raised becomes true at three degrees above horizontal and false at three degrees
below, retaining its previous value between those positions. Lowered inverts
that mechanical state. EMP suppresses either electrical output like a Pressure
input while the ball continues under the remaining forces. Restart restores the
authored start of travel and contact; editor previews use that same pose.
Pumps or grav lifts controlled by a float form physical feedback, not a cycle
in the immediate relay evaluator. Regression coverage lives in
`tests/jumping-float-switch.test.mjs`.

### Water

Water uses the same rectangle format with `effect: "water"`. The rectangle is
the reservoir at 100%; `waterLevel` sets its initial filled height (0–100,
default 100), measured upward from its fixed bottom. `waterMinLevel` sets the
low water mark (0–100, default 0): Drain stops there, and the authored initial
level cannot be lower. Water itself is passive.
Its Fill and Drain inputs operate pumps through the normal switch evaluator,
including logic relays, OR/AND/XOR and reversal. `waterRate` sets the Fill
pump's speed in percentage points per second (default 10), and `waterDrainRate`
the Drain pump's (default: the same as `waterRate`). Both pumps off or both on hold the current level;
one toggle can drive both ports with Drain reversed. EMP pauses pumping without
removing water. Pause stops progress; restart restores the initial level.
Free swimmers travel upward with each committed waterline rise before their
buoyancy and swimming controls run. The carry uses the same displaced body as
buoyancy and the ordinary swept contact hull, so a roof can stop it. Overlapping
pools blend their rise by submerged area rather than adding duplicate travel.
Surface floating keeps its neck depth and jump opportunity while a pump fills;
submerged steering and depth hold remain relative to the rising pool. Grounded
feet, held grips and airborne jumps retain their ordinary support and motion
rules. The player and Rbot share this transport, including when surface effects
are disabled. Regression coverage is in `tests/jumping-rising-water.test.mjs`
and the keyboard fill/jump cases in `tests/browser/jumpingWaterLevels.dev.spec.mjs`.
Existing files retain their full passive pools. Its buoyancy is
fixed; there is no editable gravity strength. Prop lift uses submerged area
and the weight preset: normal props float half submerged without a rider,
and heavy props sink. Water drag
still follows immersion, independently of weight. Players use a fixed density of 0.78 and a
posture-dependent displacement profile: idle floating is upright with the
waterline at the neck, while horizontal surface swimming lies at the surface.
Stopping eases into an upright float, including below the surface; a submerged
rest holds its reached depth with hand sculling. The glide remains
streamlined until the swimmer slows. Posture changes preserve the displaced
center while the foot root changes its offset, and buoyant force settles the
new immersion depth.
The transition gathers the arms and curls the knees before extending upright.
The tuck scales with the starting angle: a head-first dive curls more than a
horizontal glide, while an upward swimmer is already close to the resting pose.
Loose props and submerged terrain meet a compact convex hull around the swimming
head and torso, including pitch and turns. The old standing axis stops skip
these contacts so an invisible standing head cannot block swimmers beneath
floating objects or inside flooded tunnels. Terrain keeps the foot-root floor
contact for hand-first landings, and surface banks retain their catch envelope.
The hull blends back to the established upright envelope during the last part
of a float transition. Where a tunnel cannot fit an upright float, gathering
stops at the available clearance; leaving the tunnel permits the full transition.
Pose clearance reuses the cached terrain geometry and runs only while gathering
near a solid. Regression coverage includes 34-unit rectangular, sloped and
single-block tunnels and 20-unit vertical shafts, with optional surface physics
both enabled and disabled.
Water's lifting force does not turn a swimmer upside down on a ceiling or rope.

Resting water floats receive a tiny periodic buoyancy force: a moving equilibrium
of at most 2.25 units with a 3.8-second period. Local restoring stiffness scales
the force, with a cap for very small bodies. Phase varies by initial position.
It eases in over 0.9 seconds and fades under movement, diving, jumping, pushing
or impacts over 0.22 seconds. The normal solver retains position and momentum
through both transitions. Drawing adds no bob of its own beyond the treading
rhythm below, which lifts the drawn body less than a unit on each push. A resting rider
is carried by the actual bobbing support with planted feet. Active bobbing floats
remain awake, while settled gravity-plate floats can still sleep. Deep water,
solid footing and leaving the water receive no bob force. EMP leaves water and
its surface motion intact.
While the swimmer or their floating support rests, the camera gradually holds
its vertical framing so following does not hide the real bob. Movement resumes
ordinary following over 0.25 seconds; changing support also releases the anchor
before adopting the new one.
Regression coverage lives in `tests/jumping-water-bob.test.mjs`.

Ledge clearance samples stop at the first obstruction and reuse each sampled
pose across blockers. All landing insets share an initial hang; a blocked hang
rejects them together. Terrain and moving floats are still checked each tick,
so held Down can lower over the bank as soon as an obstacle moves away without
repeating the entire blocked animation search. The bank/float responsiveness
regression lives in `tests/jumping-ledge-performance.test.mjs`.

Left/Right steer horizontally; Up swims upward and Down dives head-first.
Horizontal swimming, ascent and diving use a coordinated
breaststroke arm pull, frog kick and glide, blended into and out of the floating
pose. The physics stroke phase follows actual traveled distance, including
dives, and the hull reads it. The drawn stroke keeps that pace at speed, but a
held direction keeps it working at 0.75 strokes a second when a turn or a wall
slows the body, so the limbs never freeze mid-stroke. Drawn, the hands and feet
trace loops: the pull sweeps deep and the hands rise under the chin before
shooting forward just under the surface, and the heels draw up level with the
body before the kick drives back and down, landing just after the arms recover.
The drawn body surges up to 4 units ahead of its root after the kick and drops
back through the recovery, scaled by the motor's eased effort so a stop at a
wall fades it. Dive pitch follows resolved vertical and
horizontal velocity, including diagonals and wall-blocked sideways motion.
A resting swimmer treads water, drawn only, at 0.8 cycles a second: the legs
trail nearly straight with a small alternating flutter, the hands scull a
figure eight in front of the chest and settle as a stroke takes over, and the
body lifts a little on each push. At the surface it stays upright, so it braces
against and reaches for a bank exactly as before; a hover underwater leans
forward about 34 degrees, head up. The float keeps the usual side profile and
facing, and adds no depth displacement or motion to planted feet. Horizontal swimming targets 110 units
per second and vertical swimming 100. A shared normalized steering vector keeps
diagonals at the same combined pace, with continuous vertical stick control
below the ladder/grip input threshold. Vertical steering uses a seven-per-second
velocity response capped at 260 units per second squared, so reversals brake
through zero. Release uses a gentler four-per-second damping on both axes,
carrying roughly a quarter second of the previous velocity as glide distance
before settling; active input can brake sooner. Body pitch follows the actual
resolved travel through both ascent and descent, blending over 0.42 seconds.
The chest and neck curve toward steering input before the pelvis finishes
following that travel, with a small counterbend in the trailing legs. Horizontal
reversals lead with the head and shoulders while the hips follow, gathering the
limbs without returning upright. Both yaw layers ease through their turn angles;
the elbow/knee depth axis stays continuous when mechanical facing changes.
Interrupted turns and quick Up/Down changes keep every visible rig point
continuous while preserving the limb lengths and normal clearance solves.
Explicit palms follow the wrist's depth and heading through these turns as well;
a facing change cannot leave a hand on the opposite side of the body. Rbot's wider
shell preserves the shared swimming stroke and palm targets. Its horizontal
broadening transfers into the shell's own cross sections as the swimming pose
blends in, keeping the head, torso and limbs broad through horizontal strokes,
dives and turns without lengthening the solved rig. Its artwork, shadow,
headlight and palm emitter use that same presented rig.
The same transfer follows the weightless float as it blends in, since a floating
Rbot lies along any direction. Broadening in the screen's horizontal would
stretch a prone or tumbling body to about 1.6 times its length. On a wall plate
the artwork, visor, headlight and palm emitter broaden along the wall frame's
own horizontal, after its turn, so a robot standing on a wall widens rather
than lengthens. The physics view has no float, so firing never reads it.

Intentional swimming well below the surface engages sculling that balances
physical buoyancy. Horizontal travel can then maintain depth; releasing inputs
decelerates to a quiet hold at the reached position. There is no stored target
position, teleport or hard velocity reset. Contacts can still displace the body.
Water coverage sampled 30 units above the displaced body, relative to its current
coverage, distinguishes a dive from a surface posture change. The comparison
also separates vertical surfacing from lateral clipping at a pool wall; a bank
must not toggle submerged control or repeatedly gather and extend the swimmer.
This applies to a concave pool made from one terrain block as well as separate
banks. Approaching
the surface smoothly releases sculling and restores ordinary buoyancy and drag.
Up prepares the upright float there and settles at the same neck depth as idle,
even while held. An idle entry without swimming still floats upward naturally;
passive vertical resistance limits that ascent to about 85 units per second.
Released, reversed and excess horizontal player momentum also meets water
resistance. Prop translation and box spin damp according to submerged area,
including at the surface. Leaving the rectangle removes that resistance;
switches and EMP do not affect water. Gravity plates retain ordinary horizontal momentum.
Holding Down during an entry retains resistance to falling speed above the
normal dive pace. That excess slows continuously instead of carrying dry falling
velocity through the pool; ordinary dive propulsion and release glides remain
unchanged. A surface jump keeps enough upward launch momentum to clear the water.
Jumping from submerged support supplies the usual immediate leg impulse, but
water drag remains active while a held jump adds lift. Excess upward speed also
meets resistance after the lift ends, including while the swimming motor is
active. A held bottom jump remembers the submerged support while its ordinary
jump pose runs, so releasing it restores neutral sculling and holds the reached
depth. Near the surface that launch resistance fades with upper-body immersion,
preserving deliberate jumps out of a pool. Dry jumping is unchanged.
The bounded vertical motor and sculling apply only in water, never in gravity plates.
Partial coverage fades its force. A fresh jump can launch from a settled surface;
the water remains nonsolid. Both buoyancy and the dive motor apply load through
shared prop contacts. Rims beyond the swimmer's upright arm reach require that
surface jump before catching and pulling up.

Swimming toward a loose prop keeps the body mostly prone, lifts the face clear
and presses both palms against its visible surface when that surface lies within
22 units of the visible shoulders and ahead of the torso. The reach eases in,
and preserves the arm's depth bend while releasing into the free stroke.
Underwater, floating and overhead props require a real side body contact.
For fully submerged, supported props up to 60 units wide, a shallow downward
reach keeps nearby palms useful through the standing-to-swimming transition.
Both palms must remain within their normal 22-unit reach with a clear path to
the surface. Working hands limit the forward stroke and push at a slower
54-unit pace, retaining the prop's weight and the existing push force limits.
This contact cannot pull an escaping prop; vertical steering, reversal or
releasing movement gives back ordinary swimming. The frog kick continues
under pushing effort even when a prop is blocked; the arms hold contact instead
of replaying the breaststroke pull. Unloaded preparation supplies no force;
other swimming pushes retain shared body contact force and torque.
Sideways swimming does not automatically catch a loose prop's ledge. Only a
stable, flat-supported crate at least 78 units tall offers a grip, as on dry
ground; floating/unstable crates and balls have no grabbable ledge. Up requests
an eligible grip, with a surface jump first if its lip is too high. Context
feedback uses the collision world's published ledges and does not offer a grab
on an unsupported float. Terrain keeps the ordinary automatic pool-bank catch.

Starting a swim gathers the arms and knees, then extends into the stroke.
A downward start from an upright float keeps that tuck through the switch to
underwater steering, including starts already below the surface. The knees
draw toward the hips and the arms fold in before extending into the dive.
Reversal brakes the current travel while gathering, changes facing near zero
horizontal speed, and extends into the new heading. The torso rotates without
collapsing its spine; all tucked limbs retain their segment lengths. Extension
does not add a velocity impulse or teleport the displaced body.
Both pitch changes and sideways reversals curve through the chest and neck
while the hips trail. A larger steering difference produces a deeper torso
curve; the curve unwinds as the pelvis catches the requested heading. Gathered
arms and knees extend a little more slowly than they tuck, smoothing interrupted
turns without losing their fixed bone lengths.
Gathering, facing changes, crouch release and bank/floor posture limits blend
continuously. The visible head and spine clear solid boundaries. Arms, knees
and soles fold around terrain corners without changing bone lengths; free
strokes pass through depth beside loose floats instead of contorting around
each moving object. A retained
clearance offset relaxes gradually so adjacent corner faces cannot snap the
torso back and forth during a slow start or stop.
Working-hand clearance includes the full drawn palm. Unanchored swimming hands
use one enclosing 2.352-unit circle, avoiding repeated silhouette queries while
keeping the whole palm clear of terrain.
Closed, relaxed and open hands share that clearance. Flat palm planes are
sampled between their vertices so they cannot cross a prop corner unnoticed.
Working push palms retain their 1.6-unit surface offset while the fingers point
up the face and the wrist meets the heel of the hand. Crouching relaxes the
unloaded wrist and finger shape; loading and release blend that articulation
without changing the arm lengths or the approved hand size.
When a blocked wrist retracts, its contact palm follows it; deliberate pushing
palms meet the prop surface while free sculls retain their stroke.

Ascending toward a solid underside reaches both palms ahead of the head. The
elbows soften and the chest gives slightly as the swimmer meets the surface;
the legs trail instead of abruptly switching to a motionless pose. Stroke
effort eases over a short interval when the collision blocks upward travel.
The reach follows exposed downward faces of terrain, including internal
ceilings of a single concave block and sloped ceilings. Loose objects receive
ordinary head/torso bumps, without overhead hand anchors or per-limb fitting.
Steering carries the hands along terrain undersides, then releases them smoothly
around its edge or when leaving upward intent. These visual contacts supply no
extra lift, lateral shove or force; the ordinary body contacts still own the
physical response.

An extended dive retains its swimming silhouette until the final hand-length
above a grippable floor. The leading hand reaches and plants first. The elbow
softens with the arrival, then extends against the floor to lift and redirect
the chest as the knees gather underneath. Incoming motion controls how deeply
the arm loads; the planted palm releases gradually into the turn and foot placement.
The spine keeps its segment lengths through a modest forward curl, then unfolds
smoothly into standing or crouching without reversing its bend at the waist.
Ground contact cannot snap that captured rig straight upright. Up can interrupt
the landing and blend back into swimming immediately.
Fully submerged neutral control balances buoyancy on support as well
as during free swimming; releasing Down rests on the bottom rather than lifting
the feet repeatedly. On the bottom, standing and steps use the ordinary planted
rig and resolved travel, with relaxed arms and no traveling stroke or treading
animation. Down can crouch with planted feet; release stands back up when the
ceiling is clear. Up supplies a smooth ascent off the support and blends into
the swimming pose. Ordinary jump and contact
rules still apply, and removing water restores ordinary gravity.

When a swimmer rises into the underside of a ball, buoyant load and impact
use the ball's actual curved contact face and the swimming body hull. An
invisible standing cap cannot turn an off-center ball into a balancing shelf. The ordinary contact force lets it roll away from a bank and
leave the ledge usable, without a lifting motor or a proximity shove. Centered
contacts follow the visible head and reflect with facing; ordinary sideways
swimming releases them. Small wet balls (up to 60 units) share a 32-sided
circumscribed hull between both solvers, with less than .15 units of additional
clearance. Dry balls retain their exact original 64-sided geometry.
Small and large balls, both banks, head clearance and contact release are covered
in `tests/jumping-water-ball-contacts.test.mjs`. Six-ball groups at different
spacings/depths, both directions, and 120/30 Hz are covered in
`tests/jumping-water-clusters.test.mjs`, including comparison with untouched
floats during underwater passes, stops and reversals.

Approaching a solid side in water gathers and raises the torso before impact,
with the hands reaching ahead of the head only during the last short approach.
Lip preparation measures the visible swimming shoulders: it starts within 26
units of the wrists' target and rejects tops beyond the arms' vertical range.
Wall palms similarly wait until the side is close, then blend into a lip reach
without discarding their existing brace. The ordinary catch transfer still
settles the body into its loaded grip. A reachable exposed pool lip uses
the ordinary catch; holding Up queues the pull-up. A taller wall gets a palm
brace instead. Body sweeps and
landing clearance still apply; an obstructed pull-up retains a recoverable grip,
and Down releases it. Lower rims can be swum over directly.
Both approaches, high tops, delayed hand motion and surface-jump escapes are
covered at 120/30 Hz in `tests/jumping-water-reach.test.mjs`.

Water draws a blue region at 35% opacity over the player and props, one flat
tone at every depth. Exposed waterlines carry a 2-unit pale line (`#bce3f2`)
and receive small entry ripples. Static terrain,
including concave pool openings, clips both the fill and surface; solid dividers separate
independent ripples, overlapping rectangles share a surface, and flooded roofs
have no air/water boundary. Crests stay below nearby static roofs.
Terrain is subtracted once from each reservoir into disjoint convex regions,
then cached as one Canvas clipping path per reservoir. Overlapping terrain
does not reopen holes. Full-height water therefore works around islands,
slopes, shelves and tunnel roofs without tinting their solid interiors.
Rising and falling water changes immersion through the existing buoyancy,
drag and contact solvers. A rising pool also carries a free swimmer by the
rise weighted by displaced area, subject to collision clearance.
Floats meet roofs and later settle onto terrain as the reservoir drains.

Levels are scalar heights, not conserved volume: terrain does not change the
percentage scale. Each authored reservoir has one shared level, even across
terrain dividers; separate reservoirs do not exchange water or spill outside
their rectangles. No pressure, flood grid or currents are simulated.

The terrain mask is compiled at run creation. Moving levels update field cells
and exposed surface spans at most 30 Hz. Idle/end-point pumps do not rebuild
them, and surface buffers are reused while their topology is unchanged.
Between field updates the renderer samples the same pending pump input as
the level gauges. The fill, highlight and swimmer's carry blend at the same
frame time as floating props. A rider follows the prop's resolved motion
and receives no extra lift. See `tests/jumping-motion-render.test.mjs`.
At most 128 spring points exist
across the whole level. Springs update at 30 Hz with interpolated
drawing and stop when settled; invisible effects submit no artwork.
Surface floats sample the ripples at 30 Hz. Small bounded forces lift balls and
boxes and rock boxes through the existing prop solver, with water resistance
and a restoring force returning their prior attitude. Grounded and deeply
submerged objects receive no ripple forces. Riders follow normal support
contacts. Water adds no emitter, gravity dust, solid boundary or light; its
resting fill keeps the rectangle fast path. This is a surface effect, without
volume flow or additional contact-solver iterations. Coverage lives in
`tests/jumping-water-surface.test.mjs` and
`tests/browser/jumpingWaterSurface.dev.spec.mjs`; the repeatable CPU benchmark
is `scripts/benchmark-jumping-water.mjs` (CPU simulation and drawing submission,
with optional simulated slower CPU). `WATER_CONTACTS=1` adds the six-ball
swimming route and lighting; `WATER_CONTACT_LIGHTING=0` isolates contact and
artwork costs with effects on/off. `WATER_CONTACT_PROFILE=/tmp/water` saves CPU
profiles. Reports identify the lighting backend; GPU completion is excluded.
When automatic performance reduction engages, the surface simulation and its
float forces stop and water returns to a flat, terrain-clipped fill. Fill/drain
mechanics keep operating, without rebuilding ripple geometry. Swimming, ordinary
buoyancy, resistance and splash audio remain active. Restarting or disabling
performance mode restores fresh effects using current immersion, so old entries
and ripples do not replay.
The player, balls and boxes make a spatial splash on entering active water.
Entry speed scales its strength: the speed into the water, with motion along
the surface (a run, a roll) counting for half. At 160 units/s or less a body
slips in with no splash and no sound, so walking down a beach into the water,
or running down it barely, makes none. Larger props have a fuller, lower sound.
Floating and surface bobbing stay quiet. Spawning or resuming in water,
teleports, and EMP do not create an entry sound. Water-entry audio
coverage lives in `tests/jumping-water-audio.test.mjs` and
`tests/browser/jumpingAudio.dev.spec.mjs`.
The same observation draws a splash on the waterline: two lobes and up to ten
drops, gone within 0.6 seconds, growing in from nothing above the silent entry.
Past a short drop's entry (650 units/s) the splash keeps growing with the entry
speed, to three times as hard at 1,200: a jump down from a deck or a long fall
throws taller, wider sheets and, from the player, up to twenty drops, flung
higher, which take up to about 0.9 seconds to fall back in (a large prop's is
bigger again), while the tall sheets thin away as they fall. The entry sound's
strength still tops out at a short drop's (`splashEnergy` in `worldEffects.ts`).
Hard landings of the player and walking robots
raise a low haze of dust that rolls out along the ground and thins away within
0.5 seconds, and crates and balls that land hard squeeze a little dust from
their contact within 0.4 seconds. Each puff is a few faint nested ellipses, so
it reads as soft dust rather than spray. These effects are presentation only
(`worldEffects.ts`, `impactRender.ts`): they are kept beside the run, never on
it, are drawn from gameplay time, and freeze while paused. A walk, a small hop
or a step down draws nothing. Reduced water effects draw no splash and record
none, so restoring them replays nothing.
A body braced on a wall and sliding down it faster than 120 units/s (the wall
brace pose, including a steep canted face whose slope the hands share) leaves a
faint trail of dust up the face, a puff every 1/24 s from the touching feet and
hands in turn, and on stone or steel, once the slide is quick, a few small
sparks that peel off the hand or foot with most of its speed and wink out within
about a quarter second. Running near full speed on stone or steel strikes two
or three short sparks back off the floor with each footfall. Sparks are their
own light; dust receives it. The slide plays a soft slide loop with only a faint
scrape under it, brightening as it quickens (`wall-slide`, `sound.ts`); feet on
a slope keep their own grit. Coverage lives in
`tests/jumping-world-effects.test.mjs`.
A landing that raises dust also sounds as an impact, not a step: the player's
is a deeper cushioned thump with a little grit, about 5 dB over a running step
at the softest and 12 dB at the hardest, and Rbot's a lower, longer knock 3 to
6 dB over its fastest step. Softer landings still sound as steps. Steps and
landings take the character of the solid underfoot (`surfaceOf`,
`audioState.ts`), always as the stone sound with a change meant to be felt more
than heard (`SURFACES`, `sound.ts`): chalk is stone; earth is about 1 dB quieter
with its highs gently dipped; ground cover a little more so, with a trace of
swish; steel terrain, machinery, the bus and robots add a faint echo and a faint
ring of overtones (740 to 1,640 Hz, the floor's own pitch under every step, not
the step's, so walking plays no tune; about 20 dB under the step to the ear,
though only 2% of its level, since the ear is far keener there than at a step's
low thump); a crate adds a faint wooden knock; and a ball is a touch duller. A
crate or ball that strikes something takes its character the same way, from the
solid just past its lowest point (`surfaceUnder`). Every surface stays within
1.5 dB of stone. Coverage lives in `tests/jumping-audio.test.mjs` and
`tests/browser/jumpingAudio.dev.spec.mjs`.
Impacts follow each body's own weight, not the screen's down. A landing's
strength is its fall speed toward what it lands on: up onto a ceiling, or
sideways onto a wall in a wall field (`fallSpeed`, `audioState.ts`). A crate or
ball also knocks on anything else it meets, read from the new contacts the prop
solver begins in each run step (`propStrikes`, `propPhysics.ts`, the same
contacts that rebound a weightless prop): a wall it is thrown or pulled into, a
ceiling, another prop, and anything at all in zero g. It knocks from a closing
speed of 60 units/second, full at about a long drop, and takes the character of
what it struck. Two props meeting make one knock, the faster one's, in the
other's material. Only a prop coming down on its support raises dust. A carried
tool clatters as light metal rather than knocking as a crate, and is metal
underfoot. A shovebot knocked off a ledge lands with a thump as hard as its
fall, Rbot going into water splashes as the player does, and a robot without
power still lands and splashes with a sound, though it neither steps nor
drives. A body slipping down a face too steep to stand on scrapes, and one
gliding on ice hisses faintly. A gate or lift that stops dead, at the end of its
travel or against something in its way, clunks once.
Water remains visible and physical regardless of switches or EMP. The studio
adds a selection outline. Water shares the 16-region field limit,
existing overlap averaging and field compiler. Regression
coverage lives in `tests/jumping-floating.test.mjs`,
`tests/jumping-water-transitions.test.mjs` and `tests/browser/jumpingWater.spec.mjs`.
The transition matrix covers boxes, balls, floating-box departures, pool banks,
floor standing/crouching and departures, close floats and low ceilings, with both directions,
several input strengths and update rates. It checks the visible rig's clearance,
continuity and bone lengths and held-Up surface settling. Browser capture sheets
in `tests/browser/jumpingWater.dev.spec.mjs` support visual review.
The single-block pool fixture also checks both inner walls, depth retention,
blocked posture, release and turning away through shared contacts.
Underwater steering and interrupted turns, release glides, upright depth holds,
analog ascent, and fresh flooded-passage routes with submerged pickups are covered
in `tests/jumping-underwater-steering.test.mjs` and
`tests/browser/jumpingUnderwater.spec.mjs`. The corresponding development browser
test captures the turn/rest poses and crosses the passage at normal speed.
Bottom-jump impulses, held and preset lift, momentum loss, neutral depth holds
and water-exit cleanup are covered in `tests/jumping-water-push-offs.test.mjs`;
`tests/browser/jumpingWaterPushOff.spec.mjs` checks the held keyboard jump from
submerged support through release and rest.
Underside approaches, loaded palms, edge release and mirrored contact data are
covered in `tests/jumping-water-ceilings.test.mjs`. Browser ceiling capture
sheets and a fresh keyboard route through a flooded tunnel are in
`tests/browser/jumpingWaterCeiling.dev.spec.mjs` and
`tests/browser/jumpingWaterCeiling.spec.mjs`.

Ropes can be caught from either player orientation. Up and Down follow the
visible rope's vertical direction, including a rope floating upward from a floor
anchor. Nearly horizontal spans retain their last material direction. A player's
load uses the gravity averaged across their body, scaled to the rope's existing
baseline, independently of the field at their hands. The anchor stays fixed.

Sideways steering applies a finite weight-shift impulse. Starting a swing or
shifting with its motion gets a stronger push; counter-steering retains its
existing braking strength. Holding a direction supplies no continuing motor
force, so building amplitude still rewards timed shifts. Settled free hangs coast
with less drag. Climbing, wall bracing, unoccupied rope damping and sleeping,
contact friction, grip geometry and release momentum rules remain unchanged.

Free rope hangs retain softly bent elbows, relaxed knees and staggered feet.
Two damped body followers respond to acceleration at the retained material grip:
the pelvis lags changes in travel and the legs settle later. Constant velocity
does not sustain a lean. Weak gravity and reduced apparent load soften the arms
and knees; the pose settles without a repeating idle animation. These followers
advance only in simulation, preserve bone lengths and never supply rope forces
or extra release momentum. The collision root follows the same articulated pelvis.

When gravity reverses during a rope hold, the body hangs from the retained hand
grip and turns over 0.45 seconds. The spine curls as the knees gather, the feet
trail the turn, and the limbs unfold into the new hang. The actual rotated hull
is checked along the arc; a blocked turn waits for clearance while climbing or
release remains available. Real gravity-facing contact with a grippable ceiling
can release a blocked rope turn when the full standing body fits there. Loose
props and walls do not supply that automatic transfer. A five-percent gravity
deadband retains the current orientation near zero. Releasing during a turn
continues around the body center in free flight. The ordinary contact solver
separates the changing hull from nearby solids in small bounded steps, allowing
the body to finish turning and settle onto ceiling footing. Insufficient room
still blocks the turn; rotating cannot eject the body from a narrow passage.
The gathered rig blends into free flight over 0.18 seconds on a turning release,
including an automatic transfer, without changing physical velocity.
The camera follows the rotated hull's center throughout the hold and release,
so completing inversion does not switch its target by a full body height.
Turning motion and changes in the catch pose never add release momentum.
Jump pushes against current gravity, carrying real rope motion; letting go or
climbing off the free end preserves momentum without a forced downward kick.
Ceiling and ceiling-slope transfers use the existing reflected contact, support
and clear-path checks. Regression coverage lives in
`tests/jumping-rope-gravity.test.mjs` and
`tests/browser/jumpingRopeGravity.spec.mjs`. Passive follow-through, relaxed
poses, articulated turns, interrupted reversals, render purity and release
momentum are covered at 120/30 Hz in `tests/jumping-rope-body-motion.test.mjs`;
`tests/browser/jumpingRopeBodyMotion.dev.spec.mjs` checks fresh keyboard controls
and captures enlarged poses for visual review. Ceiling landings after manual
release and automatic contact transfers, mirrored approaches, 120/30 Hz,
standing clearance and the ordinary-gravity landing reference are covered in
`tests/jumping-rope-ceiling-landing.test.mjs`. The rope CPU benchmark includes
matched upright and reverse-gravity player loads:
`node scripts/benchmark-jumping-ropes.mjs`.

Gravity that pulls away from the current footing releases ground and slide support
immediately. An unsupported player or R-bot facing against gravity starts turning
in the air, including an inverted fall outside a gravity field. The body rolls
around its center over 0.35 seconds, easing into and out of the turn while gathering
the arms and knees, then unfolding into the new gravity frame's falling pose.
Steering and velocity continue through the turn; rotation adds no momentum.
The rotated collision hull is checked along the arc. A blocked turn waits for
clearance instead of snapping upright on contact or ejecting the body from a
narrow passage. Reversing gravity unwinds a partial roll; the existing five-percent
deadband holds it near zero. Loaded wall palms retain their brace through field
reversals; a free turn becomes available after leaving that contact. Water retains
its swimming posture controller.
A crouched roll uses the compact collision hull. If a standing roll is blocked,
it can finish crouched when the entire compact arc is clear, retaining that stance
until ordinary headroom permits standing.
Ropes remain catchable during the roll using the visible hands and the ordinary
reach and obstruction checks. A catch retains the outgoing rotated rig and angle,
then blends into the hand-pivot hold without first snapping upright.
An ordinary ledge hold cannot take ownership while that roll is active. A held
ledge releases into the same turn if gravity reverses at the body, including
when the body moves outside an adjacent field; the old grip cannot pin an
inverted pose against ordinary gravity.
Under negative gravity, ceilings and the undersides of solid objects
support walking, running, crouching and downward jumps where grip permits;
steeper undersides slide under the same friction rules. The movement controller
uses reflected geometry, retaining ordinary friction, slopes and swept collisions.
Leaving a dry field restores ordinary acceleration without resetting velocity;
the player prepares upright footing while still airborne before a normal floor.
Player vertical speed is bounded to ±1100; props use the solver's ±1000 integration bound. There
are no special field collision exceptions.
Airborne turn continuity, bone lengths, center trajectory, blocked clearance,
reversals, and both characters are covered at 120/30 Hz in
`tests/jumping-airborne-gravity-turn.test.mjs`. Fresh keyboard entry and exit from
reverse gravity and a rendered pose gallery are covered in
`tests/browser/jumpingAirborneGravityTurn.dev.spec.mjs`.

Vertical stick, D-pad, keyboard and touch directions stay relative to the screen.
This includes inverted ladders and ledge transfers. On a ceiling, Up crouches
toward the footing and Down stands and looks away from it. Camera inspection
follows that same body direction: inverted crouch reveals more above, and the
away-facing look reveals more below. The offset eases through gravity turns.
Coverage is in `tests/jumping-screen-directions.test.mjs`,
`tests/jumping-action-feedback.test.mjs`, and `tests/jumping-camera.test.mjs`.

Pressure and gravity plates support ceiling-facing artwork via optional
`ceiling: true`. Gravity flipping selects the rectangle's emitter edge without
changing the field or its multiplier. Ceiling pressure plates use the same press
debounce, modes and EMP behavior, reading inverted feet and a prop's supported
top edge. Prop support follows the contact normal in its gravity direction;
it is not inferred from merely overlapping a switch. Mounted pressure plates
follow a platform's top or underside, carrying supported passengers with the
existing swept motion and obstruction rules. Regression coverage lives in
`tests/jumping-ceiling-plates.test.mjs`.

Pressure plates can also stand on vertical faces (`facing: "left" | "right"`,
`src/games/jumping/wallPlates.ts`). Gravity does not load a wall plate, so contact
presses it: the player's or a humanoid's contact hull touching the face within the
plate's span, or palms working that face from the push stance, or a box's outline or a
ball's side against it. A body leaning, braced or standing on it (on a wall, see below)
therefore presses it, and so does a prop pushed, slid or pulled against it. The usual
0.15-second debounce, Pressure/Switch/Toggle behaviors, toggle groups and EMP rules
apply unchanged. Wall plates take no mount and never count for floor-plate prop drag or
shovebot plate tactics. Coverage lives in `tests/jumping-wall-plates.test.mjs`.

The runtime partitions at most 16 active rectangles into nonoverlapping vertical
strips, merging adjoining equal-gravity spans. This rebuilds only when device
power changes. Body queries reject distant strips/spans, use a fast full-coverage
path, and clip only partial coverage. Polygon clipping reuses bounded scratch
buffers; balls use an analytic area integral rather than particle sampling or
pixel reads. Rectangle size does not change simulation cost.

Matter keeps its existing sleeping and collision solver. Field changes wake
sleeping props; a `beforeSolve` hook corrects only gravitational integration after
Matter's sleep decision and before collision detection. It shifts the integrated
position and velocity while retaining the pre-step position. Applying a persistent
external force before Matter's sleeping decision would keep settled objects awake
indefinitely. Props at a reverse-gravity ceiling can sleep normally and wake on
power changes or contacts. Sleeping support is verified against current hulls
with a sub-pixel contact tolerance. A prop that loses support wakes. Unsupported
props under very weak nonzero acceleration cannot enter speed-based sleep;
ordinary-gravity props wake if that sleep test fires while unsupported. Standing
on a falling prop does not anchor it.
Field changes also wake resting ropes. Regression coverage lives in
`tests/jumping-prop-sleep.test.mjs`, `tests/jumping-gravity.test.mjs` and
`tests/browser/jumpingGravity.spec.mjs`. The reproducible CPU benchmark is
`node scripts/benchmark-jumping-gravity.mjs`; it is not a rendering/FPS guarantee.

Gravity-plate visuals are separate from physics. Gameplay draws no filled rectangle or
direction grid. At most 96 tiny dust motes share the visible view, with at most
64 per plate. Motes keep a 2.5-raster-pixel minimum width when zoomed out and
use contrasting day/night ink with the existing minimum-exposure pass.
World-anchored cells are culled before drawing; large fields and
zoomed-out editor views retain the same limit. Seeded positions are evaluated
from `activeTime`, without particle integration, collision checks, light sources,
sprites or image buffers. Their direction follows the compiled local field, so
overlaps can show floating dust instead of competing arrows. Edge and lifetime
fades keep the rectangle from acquiring a hard visual boundary. Pausing freezes
the effect; EMP and power changes suppress it immediately. The studio retains
an outline for authoring. `node scripts/benchmark-jumping-gravity-render.mjs`
measures Canvas draw submission against a local Vite server on port 4176;
`GRAVITY_URL` can select another server. GPU completion and lighting passes are
excluded from that isolated benchmark.

## Force fields

Blue force-field rectangles (`mode: "player"` or omitted) are appended only to
the player's contact world. They use the existing swept hull, support, wall,
crouch and reflected gravity controller. Their ledges are disabled because a
beam has no physical lip. Player transport from lifts, props and bots still
sweeps against blue fields; the transporting object itself can pass through
when it has room to separate.

Red force fields (`mode: "objects"`) enter Matter's static body contacts, robot
support/navigation, mechanism obstruction checks and complete rope paths. They
are excluded from player contacts and transport sweeps. A loaded rope keeps its
red-field contacts while the attached player's body can pass through. Always-on
red fields participate in rope preparation and editor object surface placement.
Blue fields never enter those object collision paths. Both modes remain
transparent to robot sight and lighting and do not cast shadows.

Always on and standard switched fields obey EMP. A blue field waits to activate
while the player's current body (including a climb or gravity-turn pose)
overlaps it. A red field waits for props, bots, mechanisms and
rope spans, ignoring the player. Removing power removes collision immediately;
red Matter bodies are added/removed only when the active state changes, waking
sleeping props when support changes. A rope threaded through an unpowered red
field keeps it pending when power returns, rather than being cut or launched.
At most 40 fixed rectangles add collision work. Artwork uses simple Canvas fills
with two ripples of at most 24 segments and eight time-evaluated sparks per beam;
no particle simulation, blur or
extra light source is involved. Coverage lives in
`tests/jumping-force-field.test.mjs`, `tests/jumping-red-force-field.test.mjs`,
`tests/jumping-force-field-render.test.mjs` and
`tests/browser/jumpingForceField.dev.spec.mjs`.
