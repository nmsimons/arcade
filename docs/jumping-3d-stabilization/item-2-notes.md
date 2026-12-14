# Item 2: ladder restart snap (branch claude/stabilize-ladder-snap-5e268d)

Commits: 449f285d (sweep test, fails on base), 7e59635e (fix), 3a7d72ee (renderer doc note), then
9e3051e2 merges 6add8d17 (the moved 3D branch; clean, and the branch's diff against 6add8d17 is only the 7 files
below).

## What to expect in a trace comparison after merging

Compared on this Windows ARM machine against a `git archive` of 6add8d17 (and earlier of 0becb8c8; both gave the
same result), with `runTraces` / `compareTrace`:

- physics: identical on all 190 routes.
- state: 19 routes differ. Each is a route where the player or an Rbot actor rests on a ladder. After removing
  only the two new fields `anim.ladderRest.ladder` and `anim.ladderRest.feet` from the state projection, every
  tick of all 19 matches the base. The keys:
  d5e4ea37…|climber, 5b6e15bf…|runner, 16782da7…|climber, ab711d55…|runner+climber, 363a26b8…|climber,
  ujg-uninvited-company-v2|runner, e7940f79…|runner+climber, ecbb07bd…|runner+climber, 5dcc2db5…|runner+climber,
  fixture:00-json-test-lab.json|runner+climber, fixture:ladder-scaffold-exit.json|climber,
  fixture:little-swing-rope.json|climber, fixture:spire2-ledge-approach.json|climber,
  fixture:waterline-ii-rbot-water.json|climber.
- pose: one route, fixture:ladder-scaffold-exit.json|climber, 4 sampled ticks (74–80), the player on ladder 0
  blending back into the climb after a stop. The largest limb step over those two-tick samples was 8.24 on the
  base and 3.33 now, so this is the snap being removed. Largest coordinate change 4.91.

If item 2 merges together with other items, those other items' differences come on top of these.

## Files touched

src/games/jumping/athleteAnimation.ts (advanceLadderRest), characterTypes.ts (ladderRest type),
climbables.ts (ladderStance split into ladderRestRung + ladderStance), poses/climbingPose.ts,
tests/jumping-ladder-passages.test.mjs, tests/jumping-climbables.test.mjs (old ladderStance signature),
docs/jumping-3d-renderer.md (one paragraph in the ladder rest entry).
