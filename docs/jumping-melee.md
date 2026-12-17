# Melee: shoves, the hold and the answers to them

A prototype, added December 15, 2026. It builds on the shove
(`src/games/jumping/shove.ts`), which the player and Rbot share, and on the
[controls](jumping-carried-gadgets.md#controls-and-aiming): the shove has its own
control (X / Square, Q, or the touch Shove button), separate from firing a tool.

There is no health. A fight is decided by position: how far a body is thrown,
how high, and how long it cannot act. Try all of it in **Melee Lab**
(`dev/levels/jumping/`, under Stress tests · Development in the level library).

Between two standing bodies a shove is no longer one push. Level hands that
land on a standing body [take hold of it](#the-hold): the two lock up, struggle
for ground, and the next stroke is the throw that ends it. The kinds of shove
below are what that throw is, and what a stroke does to anything that cannot
be held: a crate, a ball, a body in the air, off balance, kneeling without
power or asleep in its bay.

## Kinds of shove

A press starts one stroke. The palms gather for half of the 0.18 s windup, then
drive. What the stroke does depends on how the control was used:

| Shove | How | What it does to a body |
| --- | --- | --- |
| Tap | Press and release | 340 units/s, 0.08 s off balance: makes room. |
| Heavy | Hold at the gather, then let go | Up to 820 units/s after 0.45 s of charge and up to 0.5 s off balance. Past 750 the body is taken off its feet. |
| Running | Tap a stride before arriving | Adds 60% of the runner's forward speed to the hit, and the hit takes half of that speed off the runner. A press made after the run has stopped against the body is a standing shove. |
| Upward | Up with the press, in the hold or with the palms on a crate or ball | The same speed thrown 55 degrees above the floor. |
| Low | From a crouch | 220 units/s at most and 0.9 s off balance: the body goes down where it stood. |
| Flying kick | Press in the air | 540 units/s plus 60% of the speed the kicker came in at, with a little lift, and 0.4 s to 0.9 s off balance. Off a running jump that is about 790: off its feet. Never charged: the leg is out 0.06 s after the press. See below. |

- The charge is linear in the time held, and the stroke lands half a windup
  (0.09 s) after release. The gather cannot be held longer than 1.2 s: the arms
  then let go at full strength.
- Up is read once, at the press; low or level follows the stance until the
  stroke lands, so a press followed by a crouch goes for the legs rather than
  reaching up from the floor. Up is a lift
  and needs something to lift: the Rbot the player is locked up with, or a
  crate or ball the palms reach at that press. At a wall, a standing Rbot or
  nothing, Up changes nothing and the stroke is level.
- Speeds are capped at Rbot's own shove, 900 units/s.
- Crates and balls take the same impulse scaled the same way: a tap gives a
  fifth of a repulsor pulse, a full charge a whole one, and an upward shove
  throws them up as well as along.
- Turning, a climb, a hang or a supporting hand ends the stroke, as before.

**Armed.** A tool on the forearm takes no melee move away. The shove control
shoves, kicks, lifts and trips exactly as it does with empty hands, the
player takes hold and is held, and the shoulder throw works. While a stroke,
a hold or a throw has the arms (`armSupport.ts` `rightArmFighting`) the
sleeve rides the arm doing it: it is not aimed, and Fire answers "Arm busy".
The arm free again, it aims and fires as before. All three tools lie on the
Sparring Deck in Melee Lab to try this with.

## Answers to a shove

Reach is checked again at the strike, so backing away during the windup still
dodges. The player now has two more answers, both made with the shove control
while facing the attacker:

- **Parry.** A stroke begun from rest after the incoming shove was already
  under way meets it palm to palm. The player is not moved. The attacker's
  shove does not land, and it is pushed back at 300 units/s and left off
  balance for 0.8 s, long enough for a charged answer.
- **Brace.** Palms held gathered since before the incoming shove take 30% of
  its throw, with no lift, and the charge is lost to the hit. Against hands
  that come to take hold, braced palms give their opening step nothing and
  keep their charge into the hold, ready to throw.

A stroke thrown straight out of the previous one's recovery does neither.
A player caught in a stroke of their own, or within 0.25 s of one ending, is
open: Rbot's hands do not take hold but land as its full shove. Rbot answers
a shove with its own, which starts during that recovery, so shoving it off
and standing there, or mashing the control, still gets the player thrown
clear. This keeps the rule that Rbot is never locked down.

Rbot does not charge, lift or trip, and it does not parry or brace a single
stroke. What it does have is a guard against a run of them.

## Rbot's guard

Rbot is not to be hit over and over. Before December 16, 2026 it could be:
a crouched sweep mashed at it kept it off balance 94% of ten seconds with no
answer, and a tap out of every hold landed nineteen strokes in ten seconds
with no answer either, because the player's stroke in a hold always starts
before Rbot's.

- **A run.** Strokes that land on Rbot within 1.6 s of each other
  (`GUARD_MEMORY`) are a run. Shoves of every kind and kicks count; the
  shoulder throw does not. The count is on the body (`battered`).
- **It rides them.** Once three have landed (`GUARD_AFTER`), a further one
  that finds it still off balance moves it by 30% and no more: it is not put
  off balance again and not tripped again. It gets its feet back when it
  was going to.
- **The guard.** The moment it can act with three or more in the run and
  the player within 150 units, it faces them and puts its palms up, standing
  its ground, for up to 1.1 s (`GUARD_SECONDS`). Fists gathered at the chest
  and the weight set back are the tell.
- **A stroke on the guard is thrown back.** Any stroke from the front that
  lands on it is met as a parry meets one: Rbot gives no ground, the stroke
  lands on nothing, and the player is pushed back at 300 units/s and left
  off balance for 0.5 s (`GUARD_STAGGER`; a parry's is 0.8 s).
- **Walking into the guard** takes hold of a body with its throw already
  gathered. It lets go at once, and the player is thrown out of the hold.
- **Nothing landing on it,** the guard comes down: as Rbot's own stroke if
  the player is still in reach, which they can parry like any other, and
  otherwise without one. Either way the run is forgotten.

So three quick strokes are free, and the fourth costs. The answers are to
stop and wait the guard out, to parry what comes out of it, to be somewhere
else, or to use the shoulder throw, which the guard does not see coming. A
stroke every two seconds never raises it.

## The hold

Level hands landing on a standing body take hold of it (`clinch.ts`). One of
the two must be the player, armed or not; both must be on their feet on
near-level ground, on balance, and Rbot awake and powered.

**Walking in.** No press is needed. A player who walks into a standing Rbot
takes hold of it as their hands reach it, rather than pushing on it like a
wall, and Rbot does the same when it walks into a player it can hold. Its
pushing stance stops it up to 50 units away, outside its measured reach of
38, so a stroke begun pressed against the player reaches that far.

A stroke Rbot had only begun when the player walks in goes into the hold
with its hands. Before December 16 it carried on and landed 0.17 s later as
the throw that ends the hold, so the same walk-in gave a full hold or an
instant throw depending on which frame the player arrived.

**Rbot is grappled, not pushed.** The wall-push pose is never drawn on a
powered Rbot: walking or running up to it, the player's arms stay down until
the hands take hold. While it cannot be held (stunned, say, off a shove that
put it against a wall) the player stands against it with their arms down and
takes hold the moment it can be held. Its hull is a standing column however
it is posed, so palms planted on the hull's face were planted on air in
front of a body leaning away (`characterAnimation.ts` `onDrawnBody`).

Only an Rbot without power is pushed, slid along like a heavy crate, and then
the palms go on its slumped body as it is drawn (`repulsorBotRig.ts`
`repulsorBotFace`). Once it settles, the hands meet the folded legs from
the front or the upper back from behind. The limp body keeps its facing
through pushes and further hits until it gets back up.

**On the floor.** A thrown Rbot lying on the floor is no wall. The player
walks over it and it over them until they are apart again (`model.ts`
`passesThrough`), it keeps the facing it fell with rather than turning over
to face whoever walks up, and a stroke thrown over it meets nothing. Its far
arm falls back past its head and its near arm lies at its side, so its face
stays in view.

**Locking up.** The two close to arm's length (their hulls face to face, 28.8
units between middles) and keep facing each other. While they are locked the
hold keeps that distance, and neither body's hull blocks the other. Rbot, the larger, takes the
player by the shoulders from above; the player gets under, hands on its ribs.
What each body was moving at comes into the pair by mass (Rbot counts double),
plus the step the one taking hold drives in on: 40 units/s, and up to 170 more
for a charged stroke. So a running tackle, tapped a stride early, carries Rbot
back about 60 units, and Rbot charging in carries the player.

**The struggle.** The pair walks at the difference of what each side drives:
the stick is the player's legs, at up to 70 units/s unopposed, and Rbot drives
1.4 times as hard. Head on, the player is walked back at about 28 units/s;
standing idle, at about 98. The pace answers a change of effort at 260
units/s², which is where the weight is. Each body is moved by its own swept
step, so a wall or an edge that stops one stops or ends the pair:

- **A wall.** A body walked backward into something solid at 85 units/s or
  more is slammed into it. The hold ends, the player is left off balance for
  0.5 s, and Rbot goes down for 1.1 s. Slower than that, the pair is only
  pinned there until the struggle turns the other way. Pushing back takes
  the pace off, so a player who resists is pinned rather than slammed.
  A slam is a body driven into the wall, so it has to have been walked back
  at least 10 units in the hold first (`SLAM_RUN`). Running in at an Rbot
  that already stands with its back to a wall is a grapple there: the run is
  spent on the wall and the hold goes on. Before this rule that run-in
  slammed Rbot on the first step of the hold, which read as hitting it
  instead of grabbing it.
- **An edge.** A body walked off an edge is let go and falls.

**The throw.** A stroke between the two is the throw, and it ends the hold. It
is the shove of the table above: a tap shoves Rbot off, a held gather throws
harder, Up lifts, a crouch trips. A body gathering a throw has its feet set:
it resists at 0.6 of the player's drive and drives nothing itself.

**The shoulder throw.** Pulling the stick away from Rbot with a press throws
it over the player's back. The player plants, turns their back to it and
sinks under it (0.14 s), then bows and drives up, bringing it over the top
(0.3 s). It turns forward over their back, leaves their hands upside down in
front of them and comes down on its own back, head at their feet, legs
slapping down after. The hold ends as it leaves their hands.

- The player is the pivot and gives almost no ground. Rbot's hull passes
  through theirs along the floor to the far side while its drawn body turns
  over the top about its own middle, never higher than it stands, so the
  throw needs no headroom. The player's hands stay on the forearm it had on
  them, wherever the throw has carried that (`clinchStance.ts` `tossedPoint`).
- The throw is made of Rbot's own drive: it slides off along the floor at
  150 units/s from a standstill plus 1.4 for every unit/s it was walking the
  player back at, to 420 at most, and is down for 1.3 s to 1.8 s by the same
  measure. Giving ground first makes the throw harder, and is how the player
  gets slammed if they wait too long.
- It lies where it came down, then spends the last 0.55 s of that time
  sitting up and getting its feet under it. It gets up facing away.
- At an edge it is carried past the edge and falls from there. Something
  solid in its way leaves the way to the player, who comes out from under it:
  pinned on a wall, they end up outside it with Rbot down against the wall.
  With solid on both sides it is set back down and nothing is thrown.
- The throw needs Rbot's hands on the player. Once it has pulled them back to
  gather there is nothing to take it over by, and the press is a stroke (a
  parry, if timed).

**Rbot in the hold.** It walks the player back for 0.7 s, then gathers its
own throw over 0.4 s, which is the tell, and throws at 900 units/s. It starts
that gather at once if the player starts gathering first. The player's answers:

- Shove off with a tap, which lands in 0.18 s. It makes little room, so step
  out of reach before Rbot's answer arrives.
- Throw on a short charge. A gather held past Rbot's own lands as a brace.
- Parry: tap from rest late in its gather. The hold breaks and Rbot is left
  off balance for 0.8 s.
- Throw it over the shoulder, before it gathers.
- Jump. Leaving the floor breaks the hold. So does a power cut.

Rbot still does not parry, brace, lift, trip, kick or throw the player over
its shoulder, and in the hold it only drives forward.

## The flying kick

The shove control pressed in the air is a kick. It is not gathered and not
charged: the knee snaps up and the leg is out 0.06 s after the press
(`KICK_WINDUP`), whether the control is held or let go. The leg then stays
out for 0.6 s (`KICK_LIVE`), which is most of any jump, and strikes the first
thing the foot meets in that time.

It was reworked on December 16, 2026, because it was hard to land. A sweep of
1,452 jump kicks at a standing Rbot (run-ups, jump lengths and press timings
a player could make) landed 17% of them. Four things were in the way, and
each has its own rule below: the 0.18 s windup and the charge; a jump that
climbs over Rbot's head; a press made up against Rbot being a shove; and a
jump that ends on top of Rbot. The same sweep now lands 58%, and what
misses is a kick thrown from too far away or after the jump has already
cleared Rbot's head.

- **The kick commits the jump.** A held jump rises 203 units and Rbot stands
  84, so the jump was over its head within a stride, climbing at 500 units/s.
  Now the press gives up whatever lift the jump still had, and the climb is
  braked (at 6,500 units/s², over about the windup) to what carries the
  kicker's feet 50 units above where the jump began (`KICK_APEX`): about a
  tapped jump's height, which puts the foot at Rbot's head. Already above
  that, the climb is braked to 150 units/s. The body flies in level behind
  the foot. A tapped jump is already that low and is left as it was. The
  cost is real: a kick thrown over a gap gives up the rest of the jump.
- **Up against Rbot it is still a kick.** The motor braces a falling body on
  any upright face, Rbot's hull included, and a braced body's press was a
  shove (or, facing left, nothing: the braced hand counted as busy). A
  body is no wall: against a hull in the air the press is a kick, and a kick
  already out is not stopped by the hull it has flown up against.
- **Coming down on Rbot lands the kick.** A kicker whose feet come within 2
  units of the top of Rbot's hull, falling, with their own hull 10 units or
  more over it, stamps the heel of the folded leg down on its head. That
  drops Rbot where it stands (220 units/s at most, 0.9 s down) rather than
  sending it out from under the kicker. Before this the kicker ended up
  standing on Rbot's head with the leg out.
- **The leg takes aim.** It sees what it is about to meet 50 units before it
  is in reach, and a body under the feet 26 units before the heel lands
  (`shove.aim`), and moves to the height it will land at as it closes. The
  foot is never snapped onto a contact.
- The leg goes out at hip height, 30 units above the bottom of the kicker's
  hull, and reaches 34 ahead of their middle. It is aimed at what there is to
  hit: as low as 6 above that bottom and as high as 44. A body is struck
  anywhere down its length within that span, so the height of the jump
  chooses head, chest or legs, and a jump clean over its head kicks nothing.
  A crate or ball too low for hip height is kicked lower down.
- It hits with the speed the kicker came in at, even if their hull met the
  body a step before the foot did. A standing jump kick knocks Rbot back; a
  running one takes it off its feet. It never takes hold.
- The kicker comes back off a body or a crate at 70 units/s and gains no
  height from it. A wall gives them nothing: the foot meets it and that is all.
- A crate or ball takes 0.55 of a repulsor pulse from a standing kick and a
  whole one from a kick at a full run, against a tap shove's fifth. A kick
  has no charge, so the run-up is what it is scaled by.
- Landing ends the kick: it strikes nothing more and the leg folds down to
  land on. A stroke begun on the ground stays a shove through a jump.
- Not in water, on a wall or rope, or without weight: there the press is the
  stroke it was before.

## No body is drawn longer than itself

A shove, a hold or a throw asks hands to be in particular places. When the
place is further than the body reaches (Rbot reaching for a player who is
running by), the hand falls short. The body never follows it. Two things
hold that:

- The shove's lean is the trunk tipping over the hips at its own length
  (`unstretchedTrunk`), so the shoulders come down as they go forward.
  Before this the lean slid the shoulders forward with the hips left behind,
  drawing a trunk up to 40 percent longer than the body's. That was the
  rubber.
- The last step of every drawn pose (`athleteLimits.ts` `unstretched`) is a
  hard limit whatever a pose asks for: the trunk no more than 2.8 units over
  its standing 16.6, the arms within 4.3 of the shoulders, the legs within
  4.3 of the hips, every bone its own length. The allowances are measured,
  not chosen: the established poses (a working push, a climb seen from
  behind, a hang) draw the trunk a little long as the body reaches, and the
  limit sits just above nearly all of what they draw, so it leaves them
  alone. It trims only the rare extreme, such as a push whose target has
  moved away.

`tests/jumping-melee-poses.test.mjs` holds both over fights and run-bys: no
pose past the limit, and a stroke's trunk within 1.2 units of its length.

## Where the palms land

A shove on a crate or wall lands on the face the palms' line first reaches, up
to 38 units ahead. A shove on a body lands on its trunk, found from the body's
physics rig, not on its collision hull: the hull is a column wider than the
trunk and does not lean with it, so palms placed on it stopped in the air in
front of the figure.

- The player's palms must reach the trunk, at most 33 units ahead: the drawn
  arms reach about 24 and the trunk leans in for the rest. A body the player is
  pushing on, or whose hull is against their own, is always in reach, though
  its trunk may lie further back, as a kneeling Rbot's does; the arms then
  stretch as near as they go.
- Rbot keeps its existing measure, 38 units between middles, which its longer
  arms cover.
- The player's palms stay out for 0.06 s after the windup, so a running shove
  thrown a stride early lands as the runner arrives.
- The shoving hands pass the target's hull to reach it. They still stay out of
  every other solid.

This shortens the player's reach on Rbot from 54 units between middles to
about 37.

## Feedback

- The gathered pose coils further back the longer it charges, and an upward
  stroke finishes rising onto the toes: the heels lift, the feet angle down
  and the toes stay where they stood. The body rises as far as that carries
  it (3.3 units standing), so the feet never leave the floor. A level or low
  stroke sinks to where its palms land; an upward one does not, since a body
  crouched under raised arms lifts nothing. It bends for the gather and
  stands up through the push.
- A parry sounds the shove's thud with a hard knock; a braced hit is the thud
  alone, quieter. Hands taking hold are a soft thud, turning in for the
  shoulder throw a softer one, letting go the shove's thud, and Rbot landing
  on its back (like any slam) the thud with the knock of what was hit. A kick
  that lands on a body or crate adds a quiet knock to the thud.
- In a kick the fists come up into a tight guard and stay there: one by the
  chin, one drawn back at the ribs. The knee snaps up, then the leg drives
  out straight, sole first, the hips in behind it and the trunk laid back
  along its line; the other leg folds up tight under the body and the head
  stays up. The foot stays on what it hit for 0.05 s while the body comes
  away, then the leg snaps back through the knee over 0.16 s, quickly at
  first (`athletePose.ts` `kickingPose`). An earlier version flung the arms
  out wide after the leg; that read as flailing and was dropped.
- A stroke's drive gathers speed all the way into the contact and stops on
  it. It used to ease in to land softly, which put the palms on the body six
  frames before the hit, where they slid up it.
- When what a stroke hit has gone from under the palms, they follow through
  where they landed, carried with the body, and settle from there. They
  used to snap to an empty reach on the frame the body left.
- In the hold the trunk leans in over hips set back and low, further when
  driving and less when walked back. A foot stays where it was set down while
  the body moves over it, then takes one whole placed step to catch up,
  forward or back (see "The feet in a hold").

## Nothing is suddenly anywhere

A polish pass on December 16, 2026 looked for pops: frames on which a drawn
joint crosses further than a limb moves in 1/120 s. These were found and
removed, and `tests/jumping-melee-poses.test.mjs` and
`tests/jumping-melee.test.mjs` hold them:

- **Taking hold.** Hands went to the other body on the frame the hold began:
  27 units in one frame, walking in. They now come onto it over 0.09 s from
  where they hung (`clinch.grip`).
- **A stroke that takes hold.** The stroke ended for the simulation on that
  frame, and the body stood up out of its lean before leaning back in. It
  now keeps a copy of the stroke (`clinch.stroke`), follows it through, and
  settles out of it into the stance.
- **Into the stance.** The lean comes on quickly and eases as it settles
  (0.14 s, fast first), so a body that ran in goes from its stride into the
  lean without standing up between the two.
- **Letting go.** Hands went from the other body to the hips in one frame
  when a hold ended. They come away over 0.13 s from where they held. Hands
  that were back in a gather of their own stay where the gather had them.
- **The lean of a stroke in the hold** is 0.4 of a free stroke's. It eased
  to the full lean on the frame the hold ended; it now eases over the
  release.
- **The kick** (above): the brake on the climb, the aim, and the heel.

Left as they are, on purpose: the frame a parry lands (palms meet palms at
once), a body knocked out of its own stroke by a hit, and Rbot's arm going
to and from its aim.

## The feet in a hold

The first footwork walked a fixed 11 units for each whole cycle of both feet,
by distance covered. At the pace Rbot walks a player back that was about
eleven footfalls a second, each 10 units long: a shuffle. It was replaced on
December 16, 2026 (`clinchStance.ts` `stepFeet`).

- A foot on the floor stays where it was set down, in the world, while the
  body moves over it.
- When the body has left a planted foot 8.5 units behind the place it works
  about (under the hips), that foot takes a step, and lands 9.5 ahead of it
  in the direction the pair is going. That is as far as a leg reaches
  without the hips dropping, so a step covers 18 units of the body's own
  plus what the pair travels while the foot is in the air: about 28 at Rbot's
  walking pace.
- A step takes 0.2 s however slowly the pair is moving, and less (0.1 s at
  least) only when the pair is too fast for the other foot to wait. A step
  begun slowly hurries if the pair gathers pace under it. So a slow struggle
  is an occasional quick, placed step with both feet down between, and not
  one long slow one.
- One foot at a time. The other steps early only when the body has left it
  further behind than a leg reaches, which happens for a few frames as the
  pair picks up speed.
- A drift is met with a short step: a step lands where the body will be 0.35
  s on, up to the whole reach.
- Standing for 0.25 s, a foot left more than 4 units from its place at rest
  (6 ahead, 8 behind) is brought back to it, and then nothing moves.

Measured over a whole hold with the player doing nothing (1.08 s, Rbot
walking them back): the player takes 5 steps averaging 28 units, where the
shuffle took about 12 of 10; Rbot takes 3 of about 30 of its own units.

The pace itself is unchanged. At 98 units/s a body of the player's size
cannot take fewer than about five steps a second without leaving the floor,
so slower steps than these would mean a slower struggle
(`STRUGGLE_SPEED`, `BOT_DRIVE`), which is a question of play and not of
drawing.

## Whose arm is in front

In a hold the two bodies are drawn a layer at a time, not one whole body
over the other (`clinch.ts` `heldRobot`, `athleteDraw.ts` `AthleteLayers`).
Before December 16, 2026 the player was drawn whole over Rbot, so both of
the player's arms lay over Rbot and both of Rbot's hands were hidden behind
the player. From the back forward the order is now:

1. the player's far arm,
2. Rbot's far arm and its body,
3. the player's body,
4. Rbot's near arm, over the player's shoulder,
5. the player's near arm, outside Rbot's, onto its ribs.

Each body has one arm in front of the other and one behind it. The same
order holds while hands that held come away. The shoulder throw keeps the
old order, since Rbot goes over the player's back. Both renderers do this
(`challengeRender.ts` and `world3d/frame3d.ts`, where the two bodies stand on
the same plane and what is drawn later covers).

## Open questions

- Rbot's windup is 0.18 s, at the edge of what can be parried on reaction.
  A parry is easier to land by anticipating its shove than by seeing it.
- A held gather provokes Rbot's answering shove, since it answers any stroke
  of the player's that is under way. That makes the gather a bait as well as a
  brace.
- Touch has no hold yet: its Shove button taps.
- Nothing marks a full charge beyond the pose.
- The shoulder throw is strong and Rbot has no answer to it inside the first
  0.7 s of a hold. If it proves too safe, candidates are an Rbot that sets
  its feet after being thrown once, or a throw that needs it to be driving.
- A thrown Rbot's hull is still a standing column to everything but the
  player: a crate pushed at it stops at the column, not at the body.
- A stunned Rbot cannot be taken hold of until it recovers; the player waits
  against it with their arms down. Whether walking into a stunned Rbot
  should take hold of it at once is open.
- Which body is drawn in front as Rbot goes over is not chosen.
- Rbot does not throw or kick the player.
- Rbot's guard meets a crouched sweep with the same raised palms as a level
  stroke. It reads, but a low block of its own would read better.
- The guard has no sound of its own, and three free strokes before it may be
  one too many or one too few.
- At full pace the feet in a hold still take about five steps a second. If
  that is too quick, the struggle's pace is the thing to change.
- The kick has only the shove's sounds, and nothing marks a kick that could
  have landed but went over.
- A jump followed by a kick is now a quick way out of a hold: the jump
  breaks it at no cost and the kick lands 0.06 s after the press. It may be
  too good an answer.
- A kick gives up the rest of the jump. Over a pit that can cost the player
  the far side.
- A press a stride before reaching a crate is level even with Up held, since
  the palms do not reach it yet.
- A jump breaks the hold at no cost. It may want one while Rbot grips.
- Rbot still prefers its shot: it takes hold only when it has walked into
  the player or they are in its reach. How often it should close to grapple
  rather than shoot is a hunting question, not settled here.
- Taking hold of Rbot from behind turns it round to face the hold. A hold
  from behind probably wants its own stance.
- On a slope the pair does not walk: the hold needs near-level ground.

Tests: `tests/jumping-clinch.test.mjs` for the hold and the shoulder throw,
`tests/jumping-melee.test.mjs` for the strokes, the kick and their answers, and the older shove rules in
`tests/jumping-shove.test.mjs`.
