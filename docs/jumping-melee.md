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
| Flying kick | Press in the air | 540 units/s plus 60% of the speed the kicker came in at, with a little lift, and 0.4 s to 0.9 s off balance. Off a running jump that is about 790: off its feet. See below. |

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

Rbot does not parry or brace in this prototype, and it does not charge, lift
or trip. The rules above are written per body rather than for the player, with
one gate (`defends` in `shove.ts`), so giving them to Rbot is a matter of
deciding when it should use them.

## The hold

Level hands landing on a standing body take hold of it (`clinch.ts`). One of
the two must be the player, armed or not; both must be on their feet on
near-level ground, on balance, and Rbot awake and powered.

**Walking in.** No press is needed. A player who walks into a standing Rbot
takes hold of it as their hands reach it, rather than pushing on it like a
wall, and Rbot does the same when it walks into a player it can hold. Its
pushing stance stops it up to 50 units away, outside its measured reach of
38, so a stroke begun pressed against the player reaches that far.

**Rbot is grappled, not pushed.** The wall-push pose is never drawn on a
powered Rbot: walking or running up to it, the player's arms stay down until
the hands take hold. While it cannot be held (stunned, say, off a shove that
put it against a wall) the player stands against it with their arms down and
takes hold the moment it can be held. Its hull is a standing column however
it is posed, so palms planted on the hull's face were planted on air in
front of a body leaning away (`characterAnimation.ts` `onDrawnBody`).

Only an Rbot without power is pushed, slid along like a heavy crate, and then
the palms go on its slumped body as it is drawn (`repulsorBotRig.ts`
`repulsorBotFace`): on its helmet and shoulder from the front, low on its
back from behind, at the highest place within reach that has any of it.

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

The shove control pressed in the air is a kick. The knee comes up as the
stroke gathers (holding the control holds it there, charging), then the leg
drives straight out from the hip, and stays out for 0.3 s: it strikes the
first thing the foot meets in that time.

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
- A crate or ball takes at least 0.55 of a repulsor pulse, against a tap
  shove's fifth.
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
  chin, one drawn back at the ribs. The knee comes up as the stroke gathers,
  then the leg drives out straight, sole first, the hips in behind it and
  the trunk laid a little back; the other leg folds up under the body and
  the head stays up. The foot stays on what it hit for 0.05 s while the body
  comes away, then the leg folds back through the knee over 0.2 s
  (`athletePose.ts` `kickingPose`). An earlier version flung the arms out
  wide after the leg; that read as flailing and was dropped.
- In the hold the trunk leans in over hips set back and low, further when
  driving and less when walked back. A foot stays where it was set down while
  the body moves over it, then steps to catch up, forward or back
  (`clinchStance.ts`).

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
- The kick has only the shove's sounds, and nothing marks a kick that could
  have landed but went over.
- A kick held chambered charges as a shove does; whether a kick should
  charge at all is open.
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
