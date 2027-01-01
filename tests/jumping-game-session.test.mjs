import test from 'node:test'
import assert from 'node:assert/strict'
import { GameClock, GameSession, PlaytestHistory } from '../src/games/jumping/gameSession.ts'
import { HitchMonitor, PerformanceMonitor } from '../src/games/jumping/performanceMonitor.ts'

for (const hz of [30, 60, 120, 144]) test(`the clock preserves simulation time at ${hz} Hz, caps stalls and holds while paused`, () => {
  const clock = new GameClock()
  function frame(now, playing = true) {
    const { resumed } = clock.frame(now, playing)
    while (clock.takeStep()) { /* Drain elapsed steps. */ }
    return resumed
  }
  for (let i = 0; i <= hz; i++) frame(i * 1000 / hz)
  assert.ok(Math.abs(clock.shown + 1 - 120) < 1e-9)
  const steps = clock.steps
  frame(1200)
  assert.equal(clock.steps, steps + 6)
  assert.equal(clock.discardedMs, 150)
  const shown = clock.shown
  frame(1300, false); frame(9000, false)
  assert.equal(clock.shown, shown)
  assert.equal(clock.discardedMs, 0)
  assert.equal(frame(9010), true)
  assert.equal(clock.steps, steps + 7)
  clock.frame(9060, true)
  assert.ok(clock.takeStep())
  clock.finish()
  assert.equal(clock.takeStep(), false)
})

test('a slow update yields before further catch-up and preserves the fractional step', () => {
  const clock = new GameClock()
  clock.frame(0, true)
  clock.frame(4, true) // Less than one tick carried over.
  clock.frame(104, true) // 50 ms capped, six ticks due.
  assert.ok(clock.takeStep())
  assert.ok(clock.takeStep(10))
  assert.equal(clock.takeStep(34), false)
  assert.equal(clock.steps, 2)
  assert.ok(Math.abs(clock.discardedMs - (50 + 4000 / 120)) < 1e-9)
  assert.ok(Math.abs(clock.shown - 1.48) < 1e-9)
  clock.frame(109, true)
  assert.ok(clock.takeStep())
  assert.equal(clock.takeStep(), false)
  assert.equal(clock.discardedMs, 0)
})

test('the performance window reports discarded time and ages it out', () => {
  const monitor = new PerformanceMonitor()
  monitor.record(0, 0, 0, 0)
  monitor.record(200, 2, 3, 6, 150)
  assert.equal(monitor.record(500, 2, 3, 6, 250).discardedMs, 400)
  assert.equal(monitor.record(2600, 2, 3, 6, 2050).discardedMs, 2050)
})

test('superseded and cancelled destinations never become the active place', () => {
  const session = new GameSession(), initial = { level: 'opening' }
  session.activate(session.prepare(initial))
  const old = session.prepare({ level: 'wing' })
  const next = session.prepare({ level: 'course' })
  assert.equal(old.controller.signal.aborted, true)
  assert.equal(session.activate(old), false)
  session.cancel()
  assert.equal(session.activate(next), false)
  assert.equal(session.place, initial)
  session.leave()
  assert.equal(session.place, null)
})

test('leaving a playable room stops optional planning even after its loading screen closes', () => {
  const session = new GameSession()
  for (const leave of [() => session.prepare(null), () => session.cancel(), () => session.leave()]) {
    const request = session.prepare(null)
    assert.equal(session.activate(request), true)
    session.pending = null
    assert.equal(request.controller.signal.aborted, false)
    leave()
    assert.equal(request.controller.signal.aborted, true)
  }
})

test('a run finishes once, failed trials stay failures, and unfinished untimed areas resume', () => {
  const session = new GameSession()
  const run = { level: { id: 'course' }, started: true, finished: true }
  session.begin(run, 'course', false)
  assert.equal(session.claimFinish(run), true)
  assert.equal(session.claimFinish(run), false)
  assert.equal(session.end(true, false).outcome, 'pass')
  assert.equal(session.end(true, false), null)
  session.begin({ ...run, failed: true }, 'course', false)
  assert.equal(session.end(false, true).outcome, 'fail')
  session.activate(session.prepare({ level: 'course' }))
  session.begin({ ...run, level: { ...run.level, timing: 'untimed' } }, 'course', false)
  assert.equal(session.end(false, true), null)
  session.begin(run, 'course', true)
  assert.equal(session.end(true, false), null)
})

test('Studio keeps recent independent drafts and never aliases an expired history entry', () => {
  const history = new PlaytestHistory(), level = { props: [{ x: 0 }] }
  const ids = []
  for (let x = 0; x < 100; x++) {
    level.props[0].x = x
    ids.push(history.add(level, '/test', '/builder'))
  }
  assert.equal(new Set(ids).size, 100)
  assert.equal(ids.filter(id => history.get(id)).length, 12)
  assert.equal(history.get(ids[0]), undefined)
  assert.equal(history.get(ids[98]).level.props[0].x, 98)
})

test('hitch report attributes stalls to the preceding callback and excludes paused time', () => {
  const monitor = new HitchMonitor()
  monitor.begin(0)
  monitor.end(1, 3, 4, 5, 92, 712, '3d')
  monitor.begin(120)
  monitor.end(121, 127, 128, 129, 134, 830, '3d')
  monitor.begin(137)
  assert.equal(monitor.report(), '1/2 frames ≥50 ms. 3d at x=712. Worst 120 ms. Input 1, physics 2, audio 1, saves/prep 1, draw 87, between frames 28 ms.')
  monitor.reset()
  monitor.begin(5000)
  monitor.end(5000, 5002, 5002, 5002, 5004, 10, 'canvas')
  monitor.begin(5050)
  assert.match(monitor.report(), /^1\/1 frames ≥50 ms. canvas at x=10. Worst 50 ms.*between frames 46 ms/)
})
