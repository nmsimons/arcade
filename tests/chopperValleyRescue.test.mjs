import assert from 'node:assert/strict'
import test from 'node:test'
import { workingSession } from '../src/games/chopperValley/autosave.ts'
import { firstMorning } from '../src/games/chopperValley/workingDay.ts'
import { neutral, dt } from '../src/games/chopperValley/flight.ts'
import { stand } from '../src/games/chopperValley/footwork.ts'
import { handleMark, passengerAction, riderDoor } from '../src/games/chopperValley/passenger.ts'
import { jobHint, jobSites, order, waypoint } from '../src/games/chopperValley/jobs.ts'
import { footbridge } from '../src/games/chopperValley/footbridge.ts'
import { landing } from '../src/games/chopperValley/canyon.ts'
import { lastSeen, northBank, rescueAction, rescueStart, shelf } from '../src/games/chopperValley/rescue.ts'
import { nearbyTrees, walkingHeight } from '../src/games/chopperValley/valley.ts'
import { surface, trunkClearance } from '../src/games/chopperValley/traversal.ts'

const hospital = jobSites().find((s) => s.name === 'Riverside hospital')
const camp = jobSites().find((s) => s.name === 'Logging camp')
const near = (p, q) => Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z)

function route(day, start) {
  const morning = firstMorning()
  morning.number = day
  Object.assign(morning.aircraft, start)
  let value = JSON.stringify({ morning })
  const store = {
    getItem: () => value,
    setItem: (_, s) => {
      value = s
    },
  }
  let session = workingSession(store)
  const state = () => session.flight
  const job = () => state().day.jobs[0]
  const pilot = () => state().pilot
  const guest = () => state().staff.find((a) => a.profile.id === job().rescue.id) ?? state().rider.person
  const tick = (n, walk = {}, action = {}) => {
    for (let i = 0; i < n; i++)
      session.tick({ ...neutral(), walk: { x: 0, y: 0, climb: 0, across: 0, ...walk }, ...action }, 0)
  }
  const use = () => tick(1, {}, { interact: true })
  function place(x, y, z = walkingHeight(x, y, 0), yaw = -Math.PI / 2) {
    const p = pilot()
    Object.assign(p, { mode: 'walking', x, y, z, yaw, speed: 0, vx: 0, vy: 0, focus: 1 })
    state().rooms.update(state(), dt)
    stand(p)
    session.save()
  }
  function walk(points, pace = 0.42, { check, radius = 0.185 } = {}) {
    const p = pilot()
    for (const [x, y] of points) {
      for (let i = 0; Math.hypot(x - p.x, y - p.y) > radius; i++) {
        assert.ok(i < 470, 'blocked walking to ' + [x, y] + ' near ' + [p.x, p.y, p.z])
        const d = Math.hypot(x - p.x, y - p.y)
        const speed = Math.min(pace, Math.max(0.17, d * 0.57)) / d
        tick(1, { x: (x - p.x) * speed, y: (y - p.y) * speed })
        check?.()
      }
    }
    for (let i = 0; i < 25; i++) {
      tick(1)
      check?.()
    }
  }
  function reload() {
    const p = pilot(),
      a = guest(),
      before = job()
    session.save()
    session = workingSession(store)
    assert.equal(session.warning, '')
    assert.ok(session.resumed)
    assert.equal(job().rescue.stage, before.rescue.stage)
    assert.equal(p.travel.mode, pilot().travel.mode)
    assert.ok(near(p, pilot()) < 0.001)
    assert.ok(near(a, guest()) < 0.001)
    assert.equal(state().staff.filter((b) => b.profile.id === a.profile.id).length, 1)
  }
  function rearDoor() {
    const f = state()
    const point = handleMark(f, f.rider.side)
    place(point.x, point.y, f.z, point.yaw)
    assert.match(passengerAction(f).label, /Open door/)
    use()
    tick(475)
    assert.equal(riderDoor(f.rider), 0)
  }
  function airlift() {
    const f = state(),
      a = guest()
    assert.equal(passengerAction(f)?.person, a)
    use()
    assert.equal(f.rider?.mode, 'coming')
    place(f.x + 6, f.y - 3)
    tick(590)
    assert.equal(f.rider?.mode, 'waiting')
    assert.equal(riderDoor(f.rider), 0)
    rearDoor()
    assert.equal(f.rider.mode, 'riding')
    assert.equal(f.staff.includes(a), false)
    assert.equal(f.day.earnings, 0)
    // The ferry legs have their own handling tests. Stage cruise and
    // landing, then actually invite the same passenger out of the cabin.
    Object.assign(pilot(), { mode: 'seated', focus: 0 })
    Object.assign(f, { x: hospital.x, y: hospital.y, z: 42, grounded: false, rpm: 1, lever: 0.58 })
    Object.assign(f.engine, { stage: 'running', turbine: 1 })
    tick(12)
    assert.ok(job().aboard)
    Object.assign(f, {
      x: hospital.x,
      y: hospital.y,
      z: 0,
      yaw: -Math.PI / 2,
      vx: 0,
      vy: 0,
      vz: 0,
      grounded: true,
      rpm: 0,
      lever: 0,
      roll: 0,
      pitch: 0,
      cushion: 0,
    })
    Object.assign(f.engine, { stage: 'off', turbine: 0 })
    assert.equal(f.day.earnings, 0)
    rearDoor()
    assert.equal(f.rider, null)
    assert.equal(a, guest())
  }
  tick(158)
  return { state, pilot, guest, job, tick, place, walk, reload, use, airlift }
}

test('a whistle gives a bearing, not a precise fix, and Lou walks the turns back to camp', () => {
  const { state, job, guest, walk, place, tick, use, reload, airlift } = route(5, camp)
  const goal = () => waypoint(state())
  place(lastSeen.x, lastSeen.y)
  assert.equal(rescueAction(state()), 'Whistle')
  assert.ok(near(goal(), guest()) > 30)
  tick(1, {}, { whistle: true })
  tick(46)
  assert.equal(job().rescue.answer, undefined)
  reload()
  tick(20)
  assert.ok(job().rescue.answer)
  assert.equal(goal().bearing, true)
  assert.equal(goal().label, 'Whistle')
  assert.match(state().day.notice, /faint whistle · northeast/)
  assert.notEqual(near(goal(), guest()), 0)
  const points = [
    [64, -519],
    [73, -530],
    [86, -533],
    [96.13, -543.12],
  ]
  walk(points)
  assert.equal(passengerAction(state()), undefined)
  assert.equal(rescueAction(state()), 'Lead Lou back')
  use()
  assert.equal(job().rescue.stage, 'guide')
  walk(
    [
      [86, -533],
      [73, -530],
    ],
    0.56,
  )
  reload()
  walk(
    [
      [64, -519],
      [54, -511],
      [46, -505],
      [35, -495],
    ],
    0.54,
  )
  tick(324)
  assert.ok(near(guest(), camp) < 6)
  airlift()
  assert.equal(state().day.earnings, order(job()).fare)
  reload()
  assert.equal(guest().trip.action, 'Checking in with Sal')
  const sal = state().staff.find((a) => a.profile.id === 'sal')
  assert.ok(near(sal, hospital) < 13)
})

test('an unanswered call still gives the search party a way to find the pack', () => {
  const { state, place, tick, use } = route(5, camp)
  place(12, -482)
  assert.equal(rescueAction(state()), 'Whistle')
  use()
  tick(76)
  assert.match(state().day.notice, /No reply/)
  assert.equal(waypoint(state()).label, 'Pack')
})

test('the search leaves the pickup door and freight interaction available on the same key', () => {
  const { state, place } = route(5, camp)
  const f = state()
  place(lastSeen.x, lastSeen.y)
  assert.equal(rescueAction(f), 'Whistle')
  Object.assign(f.truck, { x: lastSeen.x, y: lastSeen.y + 1.6, z: 0, c: 1, s: 0 })
  assert.equal(rescueAction(f), undefined)
  f.truck.y += 12
  Object.assign(f.kit, { ...lastSeen, shelf: 0 })
  assert.equal(rescueAction(f), undefined)
})

test('the same search can start without a whistle, and all alternates have open footing', () => {
  const locations = new Set()
  for (const day of [5, 17, 29]) {
    const { state, guest, place, job, use } = route(day, camp)
    const q = rescueStart('woods', day)
    assert.ok(near(q, guest()) < 0.01)
    locations.add(q.x)
    assert.equal(surface(state(), q.x, q.y, guest()), q.z)
    place(q.x - 0.6, q.y + 0.9)
    use()
    assert.equal(job().rescue.stage, 'guide')
  }
  assert.equal(locations.size, 3)
})

for (const pace of [0.2, 0.54])
  test(`pilot and Lou clear both bends in the northern woods at ${pace} stick`, () => {
    for (const [start, bend, next] of [
      [
        [84.16, -562.25],
        [82.6, -561.8],
        [82.8, -556],
      ],
      [
        [86.02, -562.59],
        [87, -561.9],
        [87, -555],
      ],
    ]) {
      const { tick, use, place, guest, job, pilot, walk, reload } = route(29, camp)
      place(...start)
      use()
      tick(94)
      assert.equal(job().rescue.stage, 'guide')
      let before = { x: guest().x, y: guest().y, z: guest().z }
      function check() {
        const a = guest()
        assert.ok(near(a, before) <= 4.9 * dt, 'no skipped steps')
        for (const tree of nearbyTrees(a.x, a.y))
          assert.ok(Math.hypot(a.x - tree.x, a.y - tree.y) >= trunkClearance, 'keep shoulders clear')
        before = { x: a.x, y: a.y, z: a.z }
      }
      walk([bend, next], pace, { check, radius: 0.28 })
      reload()
      walk(
        [
          [84, -548],
          [84, -534],
        ],
        pace,
        { check, radius: 0.28 },
      )
      tick(260)
      assert.ok(near(pilot(), guest()) < 1.8, 'Lou should reach the next clearing')
    }
  })

test('the larger canyon clearing offers a route to the ledge and back across the bridge', () => {
  const { state, job, pilot, guest, place, walk, tick, use, reload } = route(10, landing)
  const { x, y, half } = footbridge
  place(1060.4, 55.2, 6)
  assert.match(jobHint(state(), job()), /suspension bridge/)
  assert.equal(waypoint(state()).y, y + half)
  place(x, y + half, footbridge.h)
  assert.equal(waypoint(state()).y, y - half)
  walk(
    [
      [x, y],
      [x, y - half],
      [994, -50],
    ],
    0.42,
  )
  assert.equal(waypoint(state()).label, 'Ledge')
  place(shelf.x - 1.2, shelf.y, shelf.z)
  use()
  tick(245)
  tick(540, { climb: -1 })
  assert.equal(job().rescue.stage, 'guide')
  assert.equal(waypoint(state()).y, y - half)
  walk(
    [
      [990, -58],
      [994, -50],
      [x, y - half],
    ],
    0.28,
  )
  tick(275)
  assert.equal(waypoint(state()).y, y + half)
  walk([[x, y]], 0.28)
  tick(240)
  reload()
  assert.ok(near(pilot(), guest()) < 2)
  assert.ok(guest().z > 2 && guest().z < 2.3)
  walk(
    [
      [x, y + half],
      [997, 4],
    ],
    0.28,
  )
  tick(280)
  assert.ok(near(pilot(), guest()) < 2)
  assert.equal(waypoint(state()).label, 'Heli')
})

test('climb, rig two real lines, brake, haul, resume in midair and walk Robin into Treatment', () => {
  const { state, job, guest, pilot, walk, place, tick, use, reload, airlift } = route(10, northBank)
  place(990, -65.2, 5)
  assert.equal(rescueAction(state()), undefined)
  assert.equal(passengerAction(state()), undefined)
  assert.ok(near(guest(), shelf) < 0.01)
  const modes = new Set()
  for (let i = 0; i < 720; i++) {
    tick(1, { y: -0.57, climb: 1, jump: i >= 6 && i < 53 })
    if (i === 176) reload()
    modes.add(pilot().travel.mode)
    if (i > 55 && pilot().travel.mode === 'ground' && pilot().z >= 16.98) break
  }
  assert.ok(['climb', 'hang', 'mantle'].every((m) => modes.has(m)))
  tick(35)
  walk([[shelf.x - 1.2, shelf.y]], 0.31)
  assert.equal(rescueAction(state()), 'Rig ropes with Robin')
  use()
  tick(220)
  assert.equal(job().rescue.stage, 'descent')
  assert.equal(pilot().travel.mode, 'abseil')
  tick(82, { climb: -1 })
  tick(24)
  const height = pilot().z
  assert.ok(height > 8 && height < 13)
  assert.ok(guest().z - height > 0.18)
  assert.ok(pilot().travel.lifeline)
  reload()
  tick(67, { jump: true, drop: true })
  assert.ok(Math.abs(pilot().z - height) < 0.01, 'both stay secured while the stick is released')
  tick(66, { climb: 1 })
  assert.ok(pilot().z > height + 0.4)
  for (let n = 0; job().rescue.stage !== 'guide'; n++) {
    assert.ok(n < 460)
    tick(1, { climb: -1 })
  }
  assert.ok(Math.abs(guest().z - 5) < 0.02)
  assert.equal(state().day.earnings, 0)
  tick(28)
  walk(
    [
      [992.87, -65],
      [993, -62],
      [993, -59],
    ],
    0.36,
  )
  tick(196)
  airlift()
  assert.equal(state().day.earnings, 0)
  assert.equal(job().rescue.stage, 'escort')
  reload()
  walk(
    [
      [-82, 59],
      [-82, 55],
      [-85.91, 48.8],
      [-86, 42.57],
    ],
    0.32,
  )
  tick(160)
  assert.equal(
    job().rescue.stage,
    'ward',
    JSON.stringify([guest().x, guest().y, guest().yaw, job().rescue.trail.length]),
  )
  reload()
  assert.equal(rescueAction(state()), undefined)
  walk(
    [
      [-86, 40],
      [-86, 33.23],
      [-89.21, 32.94],
    ],
    0.29,
  )
  tick(505)
  assert.equal(state().rooms.name, 'Treatment')
  assert.equal(guest().trip.inside, state().rooms.cut.lot)
  assert.equal(rescueAction(state()), 'Hand over to Sal')
  assert.equal(state().day.earnings, 0)
  use()
  tick(286)
  reload()
  assert.equal(state().day.earnings, order(job()).fare)
  assert.equal(guest().trip.motion, 'cot')
  assert.equal(state().staff.find((a) => a.profile.id === 'sal').trip.motion, 'ankle')
  walk(
    [
      [-86, 32.9],
      [-86, 40.7],
      [-86, 44.1],
    ],
    0.34,
  )
  assert.equal(state().rooms.cut, undefined)
  use()
  assert.equal(state().day.earnings, order(job()).fare)
})
