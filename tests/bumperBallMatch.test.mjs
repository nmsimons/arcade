import assert from 'node:assert/strict'
import test from 'node:test'
import { MatchClock } from '../src/games/bumperBall/stadium.ts'
import { driveMatch, kickoff } from '../src/games/bumperBall/match.ts'
import { stepPhysics } from '../src/games/bumperBall/physics.ts'

const quiet = { bump() {}, wallBounce() {}, kick() {}, boost() {} }
const neutral = { turn: 0, forward: 0, reverse: 0, boost: false }

test('driving, grip, free ball travel and CPU movement use the same clock at different refresh rates', () => {
  function drive(hz) {
    const match = kickoff()
    match.vehicle2.pos = { x: 1200, y: 850 }
    match.ball.pos = { x: 300, y: 100 }
    match.ball.vel.x = 300
    for (let i = 0; i < hz * 2; i++) {
      driveMatch(match, { ...neutral, forward: 1, turn: i < hz / 2 ? .12 : 0 }, 1 / hz, quiet)
    }
    return [match.vehicle1, match.vehicle2, match.ball].flatMap(({ pos, vel }) => [pos.x, pos.y, vel.x, vel.y])
  }
  const reference = drive(60)
  for (const hz of [30, 50, 90, 120, 144, 240]) {
    drive(hz).forEach((value, i) => assert.ok(Math.abs(value - reference[i]) < 1e-6, `${hz} Hz, value ${i}`))
  }
})

test('a short boost press between ticks reaches the next tick and produces one strong blue strike', () => {
  const match = kickoff()
  const kicks = []
  const sounds = { ...quiet, kick(car, speed) { kicks.push([car.side, speed]) } }
  const drive = { ...neutral, forward: 1 }
  driveMatch(match, { ...drive, boost: true }, 1 / 240, sounds)
  assert.ok(match.boost.activeRemaining < 1e-10)
  for (let i = 0; i < 120; i++) driveMatch(match, drive, 1 / 240, sounds)
  assert.equal(kicks.length, 1)
  assert.equal(kicks[0][0], 'right')
  assert.ok(kicks[0][1] > 200)
  assert.equal(match.impact.side, 'right')
  assert.ok(match.ball.vel.x < -300)
  const fresh = kickoff()
  assert.equal(fresh.impact, null)
  assert.equal(fresh.boost.cooldownRemaining, 0)
  assert.equal(fresh.pendingBoost, false)
})

for (const sign of [-1, 1]) test(`a ball riding the inside net scores exactly once, direction ${sign}`, () => {
  const world = kickoff()
  const goal = world.goals.find(g => g.side === (sign < 0 ? 'left' : 'right'))
  world.ball.pos = { x: goal.pos.x + 29 * sign, y: goal.pos.y + goal.height / 2 - goal.postRadius - world.ball.radius }
  world.ball.vel = { x: 180 * sign, y: 12 }
  assert.equal(stepPhysics(world, 1 / 60), goal)
  assert.equal(stepPhysics(world, 1 / 60), undefined)
})

test('diagonal restarts remain symmetric, face the ball and offer an immediate boost challenge', () => {
  const openings = new Set()
  for (let i = 0; i < 6; i++) {
    const match = kickoff(i)
    openings.add(match.vehicle1.angle)
    for (const car of [match.vehicle1, match.vehicle2]) {
      assert.ok(Math.abs(car.pos.x + 150 * Math.cos(car.angle) - match.ball.pos.x) < 1e-6)
      assert.ok(Math.abs(car.pos.y + 150 * Math.sin(car.angle) - match.ball.pos.y) < 1e-6)
    }
    let first
    const sounds = { ...quiet, kick(car) { first ??= car.side } }
    for (let tick = 0; tick < 30; tick++) driveMatch(match, { ...neutral, forward: 1, boost: tick === 0 }, 1 / 60, sounds)
    assert.equal(first, 'right')
    assert.ok(match.boost.activeRemaining < 1e-10)
  }
  assert.equal(openings.size, 5)
})

test('handbrake turns faster at speed and releases cleanly, with bounded fading tracks', () => {
  const slide = kickoff(), free = kickoff()
  for (const match of [slide, free]) {
    match.vehicle2.pos = { x: 900, y: 840 }
    match.vehicle2.vel = { x: -220, y: 0 }
    driveMatch(match, { ...neutral, turn: 1, brake: match === slide }, .25, quiet)
  }
  assert.ok(slide.vehicle2.angle - free.vehicle2.angle > .25)
  const lateral = ({ angle, vel }) => Math.abs(vel.y * Math.cos(angle) - vel.x * Math.sin(angle))
  assert.ok(lateral(slide.vehicle2) > lateral(free.vehicle2))
  assert.ok(slide.marks.some(mark => mark.side === 'right'))
  driveMatch(slide, neutral, 4, quiet)
  assert.equal(slide.vehicle2.handbrake, 0)
  assert.ok(slide.marks.every(mark => mark.tick > 15))
  assert.ok(slide.marks.length <= 144)
})

test('replay wraps at two seconds and leaves live bodies and score events alone', () => {
  const match = kickoff(), replay = match.highlights
  driveMatch(match, neutral, 4, quiet)
  assert.equal(replay.start(true), true)
  assert.equal(replay.frame.tick, 120)
  const earlier = { ...replay.frame.ball.pos }
  replay.elapsed = 1000
  assert.equal(replay.frame.tick, 150)
  replay.elapsed = replay.duration
  assert.equal(replay.frame.tick, 240)
  assert.deepEqual(replay.frame.ball, match.ball)
  match.ball.pos.x += 12
  assert.notEqual(replay.frame.ball.pos.x, match.ball.pos.x)
  replay.elapsed = 0
  assert.deepEqual(replay.frame.ball.pos, earlier)
  assert.equal(match.tick, 240)
  assert.equal(kickoff(1).highlights.frame, null)
})

test('only hard shots, bank shots and golden goals trigger replays', () => {
  for (const [speed, bank, golden, expected] of [[80, false, false, false], [340, false, false, true],
    [80, true, false, true], [80, false, true, true]]) {
    const match = kickoff()
    match.ball.vel.x = speed
    for (let i = 0; i < 60; i++) match.highlights.record(match)
    match.highlights.banked = bank
    assert.equal(match.highlights.start(golden), expected)
  }
})

test('the buzzer honors the final tick and sudden death ends on the next goal', () => {
  for (const tied of [true, false]) {
    const clock = new MatchClock()
    clock.remaining = 8
    assert.equal(clock.advance(.016, !tied), .008)
    assert.equal(clock.overtime, false)
    assert.equal(clock.advance(.016, tied), tied ? .016 : 0)
    assert.equal(clock.overtime, tied)
    if (tied) assert.equal(clock.advance(.016, true), .016)
    assert.equal(clock.advance(.016, false), 0)
    assert.equal(clock.remaining, 0)
  }
})

test('opponents respond differently to the same contested opening without changing the player', () => {
  const play = opponent => {
    const m = kickoff(0, opponent)
    driveMatch(m, { ...neutral, forward: 1 }, .35, quiet)
    return m
  }
  const classic = play('Classic'), striker = play('Striker'), keeper = play('Keeper'), banker = play('Banker')
  assert.equal(striker.ai.offenseState, 'strike')
  assert.ok(striker.vehicle1.pos.x > classic.vehicle1.pos.x)
  assert.ok(keeper.vehicle1.pos.x < classic.vehicle1.pos.x)
  assert.ok(Math.abs(banker.ai.heldDir.y) > .7)
  for (const m of [striker, keeper, banker]) assert.deepEqual(m.vehicle2, classic.vehicle2)
})

test('only fast shots turned back close to the mouth trigger a crowd reaction', () => {
  for (const [x, y, vx, expected] of [[32, 356, -220, 1], [1568, 644, 220, 1],
    [32, 220, -220, 0], [31, 356, -70, 0], [32, 500, -220, 0]]) {
    const m = kickoff()
    m.ball.pos = { x, y }
    m.ball.vel.x = vx
    let misses = 0
    driveMatch(m, neutral, .1, { ...quiet, nearMiss() { misses++ } })
    assert.equal(misses, expected, JSON.stringify({ x, y, vx }))
  }
})

function crowdTrial(x, y, vx, vy = 0) {
  const match = kickoff(), events = []
  match.ball.pos = { x, y }
  match.ball.vel = { x: vx, y: vy }
  const sounds = { ...quiet, chance() { events.push('chance') }, nearMiss() { events.push('miss') } }
  return { match, events, play: seconds => driveMatch(match, neutral, seconds, sounds) }
}

test('the crowd rises once before a goal at either end and never calls it a miss', () => {
  for (const [x, vx, side] of [[280, -300, 'left'], [1320, 300, 'right']]) {
    const { play, events } = crowdTrial(x, 500, vx)
    assert.equal(play(.25), undefined)
    assert.deepEqual(events, ['chance'])
    assert.equal(play(1.5)?.side, side)
    assert.deepEqual(events, ['chance'])
  }
})

test('posts, narrow misses and slower shots losing speed on the way in resolve the swell', () => {
  for (const shot of [[137, 384, -210], [1450, 329, 220], [105, 670, -105]]) {
    const { play, events } = crowdTrial(...shot)
    play(1.1)
    assert.deepEqual(events, ['chance', 'miss'])
  }
})

test('a glancing save can deflect a shot wide without reversing it, and a scramble stays quiet', () => {
  const { match, events, play } = crowdTrial(1310, 500, 330)
  match.vehicle2.pos = { x: 1480, y: 532 }
  play(.5)
  assert.ok(match.ball.vel.x > 0 && match.ball.vel.y < -200)
  assert.deepEqual(events, ['chance', 'miss'])
  match.ball.pos = { x: 1450, y: 329 }
  match.ball.vel = { x: 220, y: 0 }
  play(1)
  assert.deepEqual(events, ['chance', 'miss'])
})

test('crosses, clearances, slow taps and shots far wide stay quiet', () => {
  for (const shot of [[1460, 500, 0, 300], [100, 500, 140], [31, 356, -70], [1480, 500, 145, 350]]) {
    const { play, events } = crowdTrial(...shot)
    play(1)
    assert.deepEqual(events, [])
  }
})
