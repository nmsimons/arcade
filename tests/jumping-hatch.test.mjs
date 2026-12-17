import test from 'node:test'
import assert from 'node:assert/strict'
import { createRun as createRawRun, stepRun } from '../src/games/jumping/challenge.ts'
import { createRun } from './helpers/jumping-active-run.mjs'
import { blankTrial, levelProblems, parseLevel } from '../src/games/jumping/level.ts'
import { NEUTRAL_INPUT, STEP } from '../src/games/jumping/model.ts'
import { setLadderHatch } from '../src/games/jumping/editor.ts'
import { campaignProblems, courseWaysOn, parseCampaign } from '../src/games/jumping/campaign.ts'
import { nextPlace, resolveCampaign } from '../src/games/jumping/facility.ts'
import { presentedAthletePose } from '../src/games/jumping/athletePose.ts'
import { ceilingHatchOpening, HATCH_RISE } from '../src/games/jumping/hatch.ts'
import { entranceDuration } from '../src/games/jumping/goal.ts'

// Hatches (hatch.ts): a course's second way out, through the ceiling at the top of a ladder, and an entrance that
// climbs up out of the floor.

/** A room with a ceiling slab at y 600 to 640 and a ladder from the floor up to its underside at x 400. */
const room = (hatch = { leadsTo: { level: 'next' } }, more = {}) => parseLevel({ ...blankTrial(), id: 'room',
  platforms: [{ x: 0, y: 600, w: 1800, h: 40 }],
  climbables: { ropes: [], ladders: [{ x: 400, top: 640, bottom: 920, platform: -1, side: 1, ...hatch ? { hatch } : {} }] }, ...more })
const up = { ...NEUTRAL_INPUT, climb: true }
/** Walk to the ladder, then hold Up: the climb, then through the hatch if there is one. */
function climbToHatch(run, frames = 120 * 8) {
  while (run.player.x < 398) stepRun(run, { ...NEUTRAL_INPUT, move: .3 }, STEP)
  for (let i = 0; i < frames && !run.finished; i++) stepRun(run, up, STEP)
}

test('a ladder keeps its hatch and where it leads; a facility area has none', () => {
  assert.deepEqual(room().climbables.ladders[0].hatch, { leadsTo: { level: 'next' } })
  assert.deepEqual(room({}).climbables.ladders[0].hatch, {}, 'without a destination it goes back where the robot came from')
  assert.equal('hatch' in room(null).climbables.ladders[0], false)
  for (const broken of [{ leadsTo: 'next' }, { leadsTo: {} }, 'yes']) assert.throws(() => room(broken), /not a valid jumping level/, JSON.stringify(broken))
  assert.throws(() => parseLevel({ ...room(), kind: 'hub', timing: 'untimed', goal: undefined, times: undefined, courseDoors: [], bulkheads: [], evaluationBoards: [] }),
    /not a valid jumping level/, 'an area is left only through its doors')
  // The studio adds and clears it.
  const plain = room(null), given = setLadderHatch(plain, 0, { leadsTo: { level: 'hall', arrival: 'door' } })
  assert.deepEqual(given.climbables.ladders[0].hatch, { leadsTo: { level: 'hall', arrival: 'door' } })
  assert.equal(plain.climbables.ladders[0].hatch, undefined, 'the original is untouched')
  assert.equal('hatch' in setLadderHatch(given, 0, undefined).climbables.ladders[0], false)
  assert.equal(setLadderHatch(given, 0, { leadsTo: { level: 'hall', arrival: 'door' } }), given, 'no change, no new level')
})

test('at the top of a hatch ladder, Up climbs on through the ceiling and finishes the run with its grade', () => {
  const run = createRun(room())
  climbToHatch(run)
  assert.equal(run.finished, true)
  assert.equal(run.exit.hatch.ladder, 0)
  assert.equal(run.grade, 'A')
  assert.ok(run.player.y < 640, `climbed up through the hatch (feet at ${run.player.y.toFixed(1)})`)
  // Without a hatch, the same climb stops at the top of the ladder.
  const plain = createRun(room(null))
  climbToHatch(plain, 120 * 4)
  assert.equal(plain.finished, false)
  assert.ok(plain.player.climbing && plain.player.y > 640 + 62)
})

test('the climber reaches the pull and leaves the hatch open through the transition', () => {
  const run = createRun(room()), p = run.player, top = run.level.climbables.ladders[0].top
  climbToHatch(run, 0)
  let previous = 0, reached = false, passed = false
  for (let frame = 0; frame < 8 / STEP && !run.finished; frame++) {
    stepRun(run, up, STEP)
    if (!run.exit?.hatch) continue
    const opening = ceilingHatchOpening(run.exit.elapsed), pose = presentedAthletePose(p)
    const height = point => p.y + point[1] - top
    if (!previous && opening > 0) {
      const hand = pose.frontArm.hand ?? pose.frontArm.end
      assert.ok(Math.abs(hand[0]) <= 7 && Math.abs(height(hand) - 5) < 2, 'hand on the pull as the lid starts to swing')
      reached = true
    }
    if (height(pose.head) <= 5 && p.y > top) {
      assert.equal(opening, 1, 'the helmet and body pass through the fully open hatch')
      passed = true
    }
    assert.ok(opening >= previous, 'the lid never swings back onto the climber')
    previous = opening
  }
  assert.ok(run.finished && reached && passed)
  assert.equal(previous, 1, 'the hatch stays open')
  assert.ok(p.y < top - HATCH_RISE, 'the climber clears the visible shaft')
})

test('a hatch leads where it says when the run passes, while the exit door keeps its own way', () => {
  const levels = new Map([room(), parseLevel({ ...blankTrial(), id: 'next' })].map(level => [level.id, level]))
  const campaign = { start: 'hall', areas: [], wings: [], chained: {} }
  const back = { kind: 'hub', level: 'hall', arrival: { kind: 'door', id: 'door-room' } }, place = { kind: 'course', level: 'room', back, via: 'door' }
  assert.deepEqual(nextPlace(campaign, place, null, levels, true, 0), { kind: 'course', level: 'next', back, via: 'exit' })
  assert.deepEqual(nextPlace(campaign, place, null, levels, true), back, 'the exit door leads nowhere else, so back')
  assert.deepEqual(nextPlace(campaign, place, null, levels, false, 0), back, 'an F goes back')
  assert.deepEqual(courseWaysOn(levels.get('room')), [{ to: { level: 'next' }, way: 'hatch' }])
})

test('the campaign follows a hatch like an exit: its course is chained, and a broken destination is reported', () => {
  const hall = parseLevel({ ...blankTrial(), id: 'hall', name: 'Hall', kind: 'hub', timing: 'untimed', goal: undefined, times: undefined,
    courseDoors: [{ id: 'door-room', x: 300, y: 920, course: 'room' }], bulkheads: [], evaluationBoards: [] })
  const levels = [hall, room(), parseLevel({ ...blankTrial(), id: 'next', name: 'Next' })]
  const campaign = resolveCampaign(parseCampaign({ version: 3, start: 'hall' }), new Map(levels.map(level => [level.id, level])))
  assert.deepEqual(campaign.chained, { next: 'room' })
  assert.deepEqual(campaignProblems(campaign, levels), [])
  const lost = [hall, room({ leadsTo: { level: 'gone' } })]
  assert.deepEqual(campaignProblems(campaign, lost), ['The hatch of “Untitled level” leads to “gone”, which is not in the collection.'])
})

test('a floor hatch entrance climbs the robot up out of the floor and onto it, at the entrance', () => {
  const level = parseLevel({ ...blankTrial(), entrance: { x: 160, y: 920, kind: 'hatch' } })
  assert.equal(level.entrance.kind, 'hatch')
  assert.deepEqual(levelProblems(level).filter(problem => /Entrance|hatch/.test(problem)), [])
  const run = createRawRun(level), entrance = run.entrance
  assert.equal(entrance.kind, 'hatch')
  assert.ok(entrance.player.climbing && entrance.player.y - 62 > 920, 'it starts on the shaft ladder, its head below the floor')
  const duration = entranceDuration(entrance)
  assert.equal(duration, entrance.hatch.climbSeconds, 'control returns on landing with no closing delay')
  assert.ok(duration > 1 && duration < 2, `the climb out takes ${duration.toFixed(2)} s`)
  while (!run.started) stepRun(run, NEUTRAL_INPUT, 1 / 60)
  assert.deepEqual([entrance.player.x, entrance.player.y, entrance.player.grounded, !!entrance.player.climbing], [160, 920, true, false], 'standing at the entrance')
  assert.deepEqual([run.player.x, run.player.y], [160, 920])
})
