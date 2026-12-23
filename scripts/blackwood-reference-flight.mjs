// Called by review-blackwood-budget.mjs --fly. Measure the same reference
// load in calm air for each itinerary. No player settings or saves.
import assert from 'node:assert/strict'
import { clamp, dt, hoverLever, neutral } from '../src/games/chopperValley/flight.ts'
import { jobSites } from '../src/games/chopperValley/jobs.ts'
import { payload } from '../src/games/chopperValley/supplies.ts'
import { ground } from '../src/games/chopperValley/valley.ts'
import { firstMorning, startDay, stepDay } from '../src/games/chopperValley/workingDay.ts'

const { abs, atan2, cos, hypot, max, min, sin, sqrt } = Math
const sites = jobSites()
const steer = x => clamp(x, -1, 1)
const bearing = (a, b) => atan2(b.y - a.y, b.x - a.x)

function route(names) {
  const stops = [...names]
  // Cross the divide by the spillway. Leave the canyon through camp
  // before turning south. The ridges on the direct lines are too high.
  const lake = name => name === 'Lake shore' || name === 'South cove'
  for (let i = names.length - 1; i > 0; i--) {
    const a = names[i - 1], b = names[i]
    if (lake(a) !== lake(b) && a !== 'Dam works' && b !== 'Dam works')
      stops.splice(i, 0, 'Dam works')
  }
  if (names[0] === 'Box Canyon' && names.at(-1) === 'South muster')
    stops.splice(1, 0, 'Canyon camp')
  return stops.map(name => sites.find(s => s.name === name))
}

// Fly with normal controls. Climb clear, aim along the route, brake to
// a hover at the next mark, then either turn or settle onto the skids.
export function referenceLeg(f, target, via, steady, photoHeight) {
  const heading = bearing(f, target)
  let peak = 0
  for (let i = 0; i <= 250; i++)
    peak = max(peak, ground(f.x + (target.x - f.x) * i / 250, f.y + (target.y - f.y) * i / 250))
  const height = min(149, max(42, peak + 27, photoHeight ?? (via ? target.z + 44 : 0)))
  const pace = steady ? 2 : 1
  let phase = 'climb', delay = via ? 10 : steady ? 30 : 0
  for (let i = 0; i < 280 / dt; i++) {
    const dx = target.x - f.x, dy = target.y - f.y, distance = hypot(dx, dy)
    const c = cos(f.yaw), s = sin(f.yaw), along = dx * c + dy * s, across = dy * c - dx * s
    const u = f.vx * c + f.vy * s, v = f.vy * c - f.vx * s
    const angle = heading - f.yaw, error = atan2(sin(angle), cos(angle))
    const pedal = steer(2.5 * error - .35 * f.yawRate)
    if (phase === 'climb' && f.z >= height - 2 && abs(error) < .04) phase = 'cruise'
    if (phase === 'cruise' && along < max(65, 1.3 * u + u * u / 17)) phase = 'brake'
    if (phase === 'brake' && distance < 1.8 && hypot(u, v) < 1) phase = 'wait'
    if (phase === 'wait' && (delay -= dt) < 0) {
      if (via) return
      phase = 'land'
    }

    const speed = min(33 / pace, max(0, along * .9))
    const targetU = phase === 'climb' ? 0 : phase === 'cruise' ? speed : clamp(along * .9, -6, min(12, sqrt(abs(along) * 4)))
    const targetV = phase === 'climb' ? 0 : clamp(across, -4, 4)
    const forward = phase === 'cruise' && !steady ? 1 : steer((targetU - u) * .265 + .068 * targetU)
    const right = steer((targetV - v) * .29 + .07 * targetV)
    const approach = target.z + clamp(.38 * distance, via ? min(40, height - target.z) : 6, height - target.z)
    const aim = phase === 'brake' || phase === 'wait' ? photoHeight ?? approach : height
    let climb = clamp((aim - f.z) * .75, -5 / pace, 5 / pace)
    if (phase === 'land') climb = -clamp((f.z - target.z) * .73, .63, 3 / pace)
    // Compensate for disc tilt and the gain in lift at speed. At full
    // forward cyclic the flight model trims level at full collective.
    const lift = 1 + .062 * f.cushion + .07 * (u * u + v * v) / (100 + u * u + v * v)
    const force = 1 + (1.7 * (climb - f.vz) + .59 * climb + .065 * climb * abs(climb)) / 9.81
    let collective = hoverLever(payload(f, 0)) * force / (lift * cos(f.discPitch) * cos(f.discRoll))
    if (phase === 'cruise' && forward === 1) collective = 1
    else if (phase === 'cruise' && forward > .64) collective = max(collective, .83)
    stepDay(f, { ...neutral(), collectiveTarget: clamp(collective, 0, 1), pedal, forward, right }, 0)
    assert.ok(!f.crash, f.crash?.reason)
    if (i > 100 && f.grounded) {
      assert.ok(!via && distance < 4, 'Landed short of ' + target.name)
      return
    }
  }
  assert.fail('Could not finish ' + phase + ' approaching ' + target.name)
}

const flights = new Map()
export function referenceFlight(names, steady) {
  const key = names.join(' → ') + (steady ? ' (steady)' : ' (quick)')
  if (flights.has(key)) return flights.get(key)
  const [origin, ...path] = route(names)
  const morning = firstMorning()
  const aircraft = { ...morning.aircraft, x: origin.x, y: origin.y, z: origin.z, yaw: bearing(origin, path[0]) }
  const f = startDay({ ...morning, aircraft })
  f.time = 4
  const start = f.time, passes = []
  Object.assign(f.pilot, { mode: 'seated', focus: 0 })
  f.kit.place = 'aboard'
  function hold(ticks, input) {
    for (let i = 0; i < ticks; i++) stepDay(f, { ...neutral(), ...input }, 0)
  }
  hold(88, { power: true })
  hold(99)
  hold(6, { power: true })
  hold(110)
  assert.equal(f.engine.stage, 'running', key)
  for (const [i, target] of path.entries()) {
    referenceLeg(f, target, i < path.length - 1, steady)
    if (i < path.length - 1) passes.push(Math.round((f.time - start) / dt))
  }
  hold(80, { collectiveTarget: 0 })
  hold(420, { power: true })
  hold(3)
  assert.ok(f.grounded && f.softLanding && !f.crash && f.engine.stage === 'off', key)
  assert.ok(!f.day.record.total && !f.day.repairs?.total, 'Unexpected incident on ' + key)
  const result = { ticks: f.day.engineTicks, litres: aircraft.fuel - f.engine.fuel, passes }
  flights.set(key, result)
  return result
}
