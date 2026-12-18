# Bumper Ball computer opponent

The first evaluation found several decision-making problems:

- Possession logic treated the opponent like a teammate and yielded stationary balls. In one fixture the computer did not touch the ball within 45 seconds.
- The car aimed through the ball while trying to reach an approach point. That could bypass its own bumper detours and produce poor contacts.
- Linear ball prediction ignored rebounds, leading the car toward unreachable positions.
- Wall clearances could send the ball along the defended wall toward its own goal.
- Shot scoring accidentally preferred later goals over earlier ones.
- The computer could turn at up to 6.7 radians/second and accelerate at up to 1.75 times the player's rate.

The revised opponent challenges possession, reaches its approach point before lining up a shot, and requires a better contact angle before committing. It predicts friction, walls, bumpers, goal posts and the ball speed cap when intercepting. Shot planning uses the same goal-line crossing and boundary checks as the match. Defensive decisions consider which side of the incoming ball the defender occupies, and own-wall clearances point away from the defended goal. Earlier predicted goals score better. The computer turns at up to 4 radians/second and accelerates at 350 units/second², matching Cricket. Each kickoff resets the opponent's tactical memory.

## Player cars

The garage uses the same [chassis settings](../src/games/bumperBall/cars.ts) as the match.
Speed is in arena units per second. Acceleration is the forward thrust in units per
second squared before drag. Weight is relative to Cricket at 100. All cars share
the same steering rate, collision radius and boost strength.

| Model | Top speed | Acceleration | Weight | Boost cooldown |
| --- | ---: | ---: | ---: | ---: |
| Cricket | 189 | 350 | 100 | 3.0 s |
| Comet | 232 | 415 | 68 | 4.0 s |
| Ox | 158 | 285 | 152 | 2.2 s |

Top speed is the equilibrium between full throttle and drag. Impacts and boosts
can push a car past this speed. Heavier cars take less recoil and pass more
momentum to the ball and the opponent at the same closing speed. Use
`node --test tests/bumperBallCars.test.mjs` to check those differences.

## Repeatable evaluation

The trials use Cricket's settings for both sides. Each gets a half-second boost
followed by a three-second cooldown. They share the same impulse, boost
acceleration and 400-unit forward boost speed limit. The
computer uses boosts for aligned strikes and long, clear repositioning runs. It
checks wall clearance, bumpers, the opposing car and sideways drift, and avoids
boosted shots when the ball is within 220 units of the attacking goal.
Pausing freezes both cooldowns; a kickoff resets both charges. The normal driving
limits above still apply outside the shared boost mechanic.

Run `npm run benchmark:bumper-ai`. The benchmark and regression tests import the same opponent, arena and collision physics used by the browser game.

Each trial runs at 60 steps/second until the first goal or 45 seconds. These are short situations, not full three-minute matches. The fixed set covers possession, finishing, bumper navigation, wall recovery, incoming shots and moving balls, with a stationary opposing car. A separate set uses 24 starting positions generated with seed `20260921`, against an independent opponent that turns toward the ball and accelerates. It uses Cricket's movement limits and can boost along a clear path toward the ball. The benchmark reports the computer's boost count as well as goals and touches. Pass `boosts: false` to `runTrial` to compare normal driving alone.

The following results are historical, from the circular goals with gravity:

| Trial set | Original: scored / conceded / unresolved | Revised, before boosts | With boosts |
| --- | --- | --- | --- |
| 12 fixed situations | 3 / 3 / 6 | 8 / 1 / 3 | 9 / 1 / 2 |
| 24 seeded ball-chaser situations | 10 / 11 / 3 | 12 / 8 / 4 | 14 / 7 / 3 |

Baseline results were captured from the original opponent in the fixed 1,600 × 1,000 arena before these AI edits. In the revised possession fixture, first contact occurs at 2.33 seconds and the computer scores at 14.90 seconds. Boosting converts the open finishing chance in 1.52 seconds, versus 3.10 seconds with boost disabled. Both horizontal wall fixtures finish within 14 seconds.

## Soccer goals

Goals now sit in openings at the end walls. Shots must carry the entire ball across the line between the posts; there is no pull toward a goal. Cars and balls can enter the net pocket, with solid posts, side netting and a back boundary. The opponent's predictions use this geometry, and steering permits entry through the goal mouth.

The first soccer-goal version regressed to 2 scored / 1 conceded / 9 unresolved in the fixed situations. It continued chasing after off-line touches, steered beyond incoming balls, and repeatedly banked wall-bound balls into the rail. Setup timers could delay a ready strike, and the orbit-side sign could send the car across the ball instead of around it.

The follow-up fixes the decisions without changing match physics or the existing test thresholds:

- Predict both position and velocity through rebounds, lead by time until contact, and estimate a kick from relative velocity rather than a fixed extra impulse.
- Aim beyond the goal line so the entire ball can cross; take an already-clear lane through the posts instead of circling for a center shot.
- Follow a moving striking line continuously, compensate for drift, and maintain speed when the setup point is moving. Shorten the approach under nearby opposing pressure.
- Keep orbiting on the current approach side and route around the ball as well as bumpers. Reach the outside edge of a rail-bound ball instead of pinning it with repeated wall shots.
- Keep wall-release touches controlled, and allow boosts for long clear pursuits in any tactical phase. Alignment, traffic, cooldown and player-equivalent limits still apply.

Current results, using the unchanged 45-second trials:

| Trial set | Scored | Conceded | Unresolved |
| --- | --- | --- | --- |
| 12 fixed situations | 12 | 0 | 0 |
| 24 ball-chaser situations, seed `20260921` | 13 | 8 | 3 |
| Additional 24 situations, seed `20260922` | 15 | 3 | 6 |
| Additional 24 situations, seed `20260923` | 11 | 11 | 2 |

The open chance scores in 1.08 seconds. Top- and bottom-wall recoveries score in 7.00 and 7.12 seconds, and the corner recovery scores in 13.93 seconds. Regression tests also cover ready strikes during setup commitment, stationary-ball orbit direction, unboosted wall releases, and boosts during long straight pursuits.

These trials do not measure difficulty or enjoyment against human players. Planning also uses an approximate prediction without forecasting the human's next input.

## Live match and timing checks

The live match now uses the trials' 60 Hz clock. `driveMatch` accumulates steering
and throttle between ticks, including short presses. Steering previews the
partial turn immediately. `stepPhysics` advances one logical tick, subdividing
fast contacts as needed. Applying its drag once per animation frame previously
made high-refresh displays slow down both cars and the ball.

Matches open straight across midfield. After goals the starting line rotates
through mirrored diagonals and straight starts. Both cars always face the ball
from 150 units away. The CPU uses the same planner in each formation. The fixed
benchmark's kickoff remains the original straight start. The match and both
forecasts now share the pinball rebound calculation. All three count the ball
rolling along the inside side net once the whole ball has crossed.

Run `node --test tests/bumperBall*.test.mjs` for simulation checks, including
identical drives at 30–240 Hz and boosted challenges from every opening. Use
`npm run benchmark:bumper-ai -- --timing` for a warmup and five timed repetitions
of the 36 trials. Compare median microseconds per simulated tick under similar
machine load and check the outcome totals too. This measures the two drivers
and physics in Node. It excludes drawing, audio and browser input.

A local Node 24 comparison alternated the original and revised modules over
four paired runs. Median cost fell from 95.5 to 43.9 µs/tick. The 12 fixed and
24 seeded outcomes stayed the same, with small timing differences in two
seeded trials. This comparison used the primary seed only. The additional
seeds in the historical table above were not rerun.

## Rivals, handbrake and match flow

Choose an opponent on the entry screen. Play Again keeps that choice.

- **Classic** puts Pip the beagle in Soda Pop, a scarlet roadster. Pip uses
  the original tactics and serves as the benchmark baseline.
- **Striker** puts Kit the fox in Hotwire, an orange sports coupe. Kit
  contests the ball earlier and spends boost on shorter pursuits.
- **Keeper** puts Gus the bear in Lockbox, a cranberry monster truck. Gus
  retreats along the goal-to-ball line when the other car closes on the ball
  or the ball heads toward goal, then breaks cover at clearing distance.
- **Banker** puts Dot the raccoon in Ricochet, a pink streamliner. Dot checks
  the direct lane for an obstruction. When there is room, Dot aims via
  a side rail, allowing for the loss of speed on the rebound and
  checking both legs for the opposing car and bumpers.

The four CPU cars share the same driving limits and collision radius. Their
paint and bodywork identify the driver during play and replays.

Hold **Shift**
or **X / □** while turning at speed to lock the rear wheels. This sheds forward
speed, keeps lateral momentum and increases the turn rate. Release to regain
grip. Boost is still **Space** or **A / ×**.

The camera widens by up to 17% of its base zoom at speed. Hard contacts
briefly shake the view, with less motion for distant impacts. A tone marks
the final 30 seconds, followed by one tone per second for the last five. A tie at the buzzer keeps play live until the next goal.
A goal on the last regulation tick counts before deciding overtime.

Bank shots, goals at 320 units/second or faster, and golden goals receive
a half-speed replay after the celebration. A circular buffer holds up to
121 poses at 60 Hz, covering two seconds of play. No AI, scoring, boost
or clock updates run during playback. Press **Space** or **A / ×** to skip.
Reduced motion disables automatic replays, camera shake, speed zoom,
tire smoke and flashing light changes.

## Crowd recordings

Crowd sounds can be switched off in the pause menu for the rest of the
session. During play a quiet stadium murmur with occasional fan horns
runs underneath the reactions. Pausing fades it out and resuming picks
up at the same point. The crowd rises as a shot approaches either goal. The match
projects the ball's path to the goal line so passes across the box and
shots well wide stay quiet. A post, a close save or a shot just wide can
turn the swell into a groan. A three-second pause after a miss keeps
scrambles from repeating the reaction. A goal always takes priority.

`src/games/bumperBall/spectators.mp3` contains four short stereo edits.
The first two are cheers and the last two are near misses.
`src/games/bumperBall/anticipation.mp3` holds two more two-second excerpts
from Millerntor Stadium for the approach. The second goal cheer combines
the first two sources below. `src/games/bumperBall/stands.mp3` is a
42.5-second mono loop of quieter passages from Mood Waves with three
short, distant horn calls from Vuvuzelas. All clips were trimmed, filtered,
level-adjusted and faded.
The original recordings are available under
[CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/).

- [Crowd Cheer](https://freesound.org/people/FoolBoyMedia/sounds/397434/) by FoolBoyMedia.
- [Millerntor Stadium Crowd Reaction Chance Missed 01](https://freesound.org/people/itmightgetloud/sounds/829452/) by Philipp Feit (itmightgetloud), Sound of Sankt Pauli.
- [Millerntor Stadium Crowd Reaction Mood Waves 01](https://freesound.org/people/itmightgetloud/sounds/829456/) by Philipp Feit (itmightgetloud), Sound of Sankt Pauli.
- [Vuvuzelas](https://freesound.org/people/GirlWithSoundRecorder/sounds/417136/) by GirlWithSoundRecorder.

## Tournament

**Quick game** plays a single match against your selected rival. **Tournament**
draws three of the four rivals at random. Visit the Garage before the first
kickoff to choose your car and paint. The draw stays put while you choose.
Both car and paint stay locked until the tournament ends.

Each driver starts in the upper bracket. Losing once sends you to the lower
bracket. Losing twice eliminates you. The numbered board shows who advances
from each match, with completed scores beside each driver.

1. Two semifinals start the upper bracket. The winners meet in the upper final.
2. The semifinal losers play an elimination match. Its winner meets the loser
   of the upper final in the lower final.
3. The bracket winners meet in the grand final. The unbeaten driver takes the
   cup with one win. A victory by the lower finalist leaves both with one
   loss, forcing a deciding match.

A perfect run takes three wins. Recovering from an opening loss takes four
wins after that defeat. Every playable match has the usual three-minute
clock and golden goal rule. CPU-only matches use simulated scores, with
more scoring chances in attacking pairings. Those scores are recorded when
the fixture resolves. If you go out, the board finishes the remaining CPU
matches and displays the champion.

Pause or use the board between rounds to withdraw. Confirming withdrawal
returns to the menu and clears the run. Progress lasts for the current
session. Your Quick game rival selection stays independent.
