// Fixed views and fixed steps, shared by the GPU benchmark, the geometry
// budgets and the before/after captures. Runs in a page served by Vite or
// directly in Node. Keep every scene independent of the wall clock.
import { airport } from '../../src/games/chopperValley/airport.ts'
import { duskDuration } from '../../src/games/chopperValley/daybook.ts'
import { initialFlight, cruiseSpeed, neutral, step } from '../../src/games/chopperValley/flight.ts'
import { stand } from '../../src/games/chopperValley/footwork.ts'
import { selectJob, checkJobs, jobSites, order, waitHere } from '../../src/games/chopperValley/jobs.ts'
import { cottageRooms } from '../../src/games/chopperValley/lakeBuildings.ts'
import { updateStaff } from '../../src/games/chopperValley/staff.ts'
import { summerPlan } from '../../src/games/chopperValley/summerSchedule.ts'
import { updateTraffic } from '../../src/games/chopperValley/traffic.ts'
import { bridge, ground, terrainHeight } from '../../src/games/chopperValley/valley.ts'
import { eyeView, framing, nextZoom } from '../../src/games/chopperValley/view.ts'
import { updateWildlife } from '../../src/games/chopperValley/wildlife.ts'
import { startDay, summerMorning } from '../../src/games/chopperValley/workingDay.ts'

const cruise = nextZoom({ vx: 0, vy: -cruiseSpeed }, 0, 8)
export const frameTime = 1 / 60
const sampleFrames = 72
export const framesFor = spec => spec.turn && !spec.partial
  ? Math.ceil(2 * Math.PI / (spec.turn * frameTime)) : sampleFrames

// [name, x, y, z, rotation, speed zoom, pilot on foot, pitch in degrees, turn in rad/s]
const views = [
  ['Riverside', 0, 0, 0, 0, 0],
  ['Mill approach', -18, -61, 10, 0.6, 0],
  ['Main Street', 313, 118, 12, 0.32, 0],
  ['Hospital', -86, 42, 34, 0.76, 1],
  ['Dam', -698, -35, 55, 1.12, 1],
  ['Valley', 0, 0, 145, 0.6, 0],
  ['Ridge', 674, 286, 160, -2.5, 0],
  ['River spray', -18, -32, 3, 0.32, 0],
  ['Haul road', 29, -51, 8, 0.56, 1],
  ['Stockyard', -15, 94, 8, 0.4, 0],
  ['Town cruise', 341, 121, 23, 0.76, cruise],
  ['Mill cruise', -18, -61, 14, 0.6, cruise],
  ['Cabin orbit', 0, 0, 0, 0, 0, [1.552, 0.63], null, 2.62],
  ['Load on foot', 0, 0, 0, 0.46, 0, [3.2, 1.5]],
  ['Fire engine', 0, 0, 0, 0, 0, [348.7, 131.6]],
  ['Loaded crossing', 0, 0, 0, 0, 0],
  ['Hotel wall', 0, 0, 0, 0, 0, [325, 131.4]],
  ['Reservoir', -990, -40, 145, 1.57, cruise],
  ['Lake approach', -1102, -202, 79, 0.1, 1.18],
  ['Lake dock', -1088, -248, 24, 0.42, 0, [-1127, -248, 23.72]],
  ['Swimming', -1088, -248, 24, Math.PI, 0, [-1127, -212, 23]],
  ['Canyon narrows', 739, -20, 13, -1.6, 0.78],
  ['Canyon landing', 1064, 56, 12, 0, 0.41],
  ['Granite face', 995, -31, 88, 0.1, 0.53],
  ['River sink', 1314, -24, 24, -1.74, 0.51],
  ['Footbridge', 1064, 56, 6, 0.13, 0, [994, -24, 2.15]],
  ['River at 5°', 886, -5, 21, 0.12 - Math.PI / 2, 0, null, 5],
  ['Summit at 5°', 984, 5, 54, 1.49 - Math.PI / 2, 0, null, 5],
  ['Canyon turn at 5°', 743, -20, 13, 0, .78, null, 5, 1.2],
].map(([name, x, y, z, rotation, zoom, foot, pitch, turn]) => ({ name, x, y, z, rotation, zoom, foot, pitch, turn }))

// Cover camera movement, dense woods, the binoculars, low sun and the
// generated region too. These join the 29 original views without changing them.
const moving = [
  // A walk along the north trail between the logging road and Fox ridge.
  { name: 'Woodland walk', x: 0, y: 0, z: 0, rotation: 1.2, zoom: 0, foot: [184, -600], walk: [1, -.3], spin: .5 },
  { name: 'Climb from the woods', x: 105, y: -420, z: 6, rotation: .4, zoom: .5, climb: 100 },
  { name: 'Forest approach', x: -240, y: -250, z: 30, rotation: 0, zoom: cruise, fly: [0, -cruiseSpeed * 4] },
  { name: 'Survey pan', x: 200, y: -200, z: 120, rotation: 0, zoom: 1, spin: 1.2, pitch: 18 },
  { name: 'Binoculars ×4', x: 0, y: 0, z: 0, rotation: 2.4, zoom: 0, foot: [8, 6], lens: 2, spin: .12 },
  { name: 'Dusk cruise', x: -18, y: -61, z: 20, rotation: 0.6, zoom: cruise, dusk: .5 },
  { name: 'Moonlit town', x: 313, y: 118, z: 12, rotation: 0.32, zoom: 0, dusk: 1 },
  { name: 'Kestrel woods', x: 0, y: 0, z: 40, rotation: .7, zoom: .8, region: 'airport', spin: .4 },
]
// Keep the original 72-frame samples under their existing budgets too.
// At 60 Hz those cover only 180° at the cabin and 83° over the canyon.
const turns = views.filter(v => v.turn)
export const standardScenes = [
  ...views, ...moving,
  ...turns.map(spec => ({ ...spec, name: spec.name + ' (first 72)', partial: true })),
  ...turns.map(spec => ({ ...spec, name: spec.name + ' at dusk', dusk: .49 })),
]

export const summerScenes = [
  ['Turbines', -690, 52, 62, 1.12, 1, null, 3],
  ['June on the bridge', 1064, 56, 6, Math.PI, 0, [993.48, -26, 2.17], 23, 82, 'two-rolls'],
  ['Timber camp', 18, -485, 22, .2, 1, null, 29],
  ['Fox ridge', 510, -533, 0, 2.35, 0, [598.25, -594.43, 21.29], 31, 141, 'kestrels'],
  ['South approach', 1032, 45, 45, 0, .48, null, 46],
  ['Missing boards', 990, -59, 5, 0, 0, [994, -19, 2.27], 47],
  ['North piers', 957, -6, 55, .8, 1, null, 49],
  ['South piers', -1280, 183, 100, -1, 1, null, 49],
  ['Mill yard', -7, -76, 21, 1.1, .86, null, 52],
  ['New decking', 1064, 56, 6, 0, 0, [993.49, -20, 2.23], 53, 25],
  ['Smoke', 6, -76, 60, .24, 1, null, 54],
  ['Homeward flight', 105, -53, 68, 1.46, cruise, null, 60],
].map(([name, x, y, z, rotation, zoom, foot, date, elapsed, trip]) =>
  ({ name, x, y, z, rotation, zoom, foot, date, elapsed, trip }))

export const scenes = { standard: standardScenes, summer: summerScenes }

function summerFlight({ date, elapsed = 0, trip }) {
  const m = summerMorning(7)
  m.number = date
  m.season.keepsakes = { breakfasts: 2, bridge: date > 52, power: date > 3 }
  m.season.plan = summerPlan(m.season, date)
  const f = startDay(m)
  f.time = 3
  if (trip) {
    // Simulate the walk to a meeting outside the measured frames.
    const index = f.day.jobs.findIndex(j => j.id === trip)
    if (!selectJob(f, index)) throw Error('No fare for ' + trip)
    const j = f.day.jobs[index], t = order(j)
    const pad = jobSites().find(p => p.name === (t.eitherBank ? 'Box Canyon' : t.to))
    j.aboard = true
    j.transport = 'helicopter'
    j.visits = t.sights?.length ?? 0
    for (const [i, id] of t.party.entries()) {
      const a = f.staff.find(p => p.profile.id === id)
      waitHere(a, { x: pad.x + (t.eitherBank ? -4 : 4), y: pad.y - i * 1.6, z: pad.z }, 0, t.arrival)
    }
    checkJobs(f)
    if (!j.paid) throw Error('Missing handoff at ' + trip)
  }
  for (let i = 0; i < elapsed * 60; i++) {
    f.time += frameTime
    updateWildlife(f, frameTime)
    updateStaff(f, frameTime)
  }
  return f
}

// Which of the renderer's three builds a scene needs.
export const rendererFor = spec => spec.region ? [airport, false] : [undefined, spec.dusk ? 'cycle' : false]

// Returns the camera for each successive tick. `update` never draws.
export function stage(spec, w, h) {
  const { name, x, y, z, rotation, zoom, foot } = spec
  const date = spec.date ?? (spec.dusk ? 5 : undefined)
  const f = date ? summerFlight({ ...spec, date }) : initialFlight(spec.region ? airport : undefined)
  Object.assign(f, { x, y, z, yaw: -Math.PI / 2 - rotation, grounded: z === 0 || !!foot })
  if (date && !foot) {
    f.rpm = 1
    Object.assign(f.pilot, { x, y, z, mode: 'seated', focus: 0 })
  }
  if (!spec.region) f.rooms = cottageRooms()
  // Follow frames the route using both airframe heading and ground velocity.
  const speed = zoom === cruise ? cruiseSpeed : zoom * 17.8
  f.vx = Math.cos(f.yaw) * speed
  f.vy = Math.sin(f.yaw) * speed
  if (foot) {
    Object.assign(f.pilot, { x: foot[0], y: foot[1], z: foot[2] ?? ground(foot[0], foot[1]), mode: 'walking', focus: 1 })
    if (name === 'Load on foot') f.kit.place = 'hands'
    stand(f.pilot)
  }
  if (spec.region) f.z += airport.terrainHeight(x, y)
  // The light keeps moving at its usual rate from this point in the evening.
  if (spec.dusk) f.day.dusk = f.time - spec.dusk * (f.day.shift ? 90 : duskDuration)
  const driving = name === 'Loaded crossing'
  if (driving) {
    Object.assign(f.truck, { x: bridge.x + 1.35, y: 9, c: 0, s: -1, speed: 9, blend: 1, ready: true, pace: 9, lead: 9 })
    Object.assign(f.pilot, { mode: 'driving', focus: 1, x: f.truck.x, y: f.truck.y, yaw: -Math.PI / 2 })
    f.kit.place = 'truck'
  }
  const begin = f.time
  let angle = rotation
  return {
    flight: f,
    update() {
      if (driving) step(f, { ...neutral(), walk: { x: 0, y: 0, throttle: 0.2 } })
      else if (name === 'Swimming') step(f, { ...neutral(), walk: { x: 0, y: 1 } })
      else {
        f.time += frameTime
        f.phase += 35 / 60
        if (!spec.region) {
          updateTraffic(f, frameTime)
          updateWildlife(f, frameTime)
          updateStaff(f, frameTime)
          f.rooms.update(f, frameTime)
        }
      }
      if (spec.climb) f.z += spec.climb * frameTime
      if (spec.fly) {
        f.x += spec.fly[0] * frameTime
        f.y += spec.fly[1] * frameTime
        f.z = Math.max(f.z, terrainHeight(f.x, f.y) + 24)
      }
      if (spec.walk) {
        const p = f.pilot
        p.x += spec.walk[0] * 5.4 * frameTime
        p.y += spec.walk[1] * 5.4 * frameTime
        p.z = ground(p.x, p.y)
        stand(p)
      }
      angle = spec.turn ? f.time * spec.turn
        : rotation + (spec.spin ?? 0) * (f.time - begin)
      if (spec.lens !== undefined) return eyeView(f, {
        x: f.pilot.x, y: f.pilot.y, rotation: angle, tilt: .06, blend: 1,
        lens: { power: 2 ** spec.lens, from: spec.lens, stops: spec.lens, elapsed: 1, steady: 1, showHint: false },
      }, w, h)
      const pitch = spec.pitch
      const look = pitch ? { elevation: pitch * Math.PI / 180, rotation: 0, tilt: 0 } : undefined
      return framing(f, zoom, w, h, false, false, angle, 0, 0, undefined, look)
    },
    // Reject a scene that no longer exercises what it is named for.
    check() {
      if (driving && f.truck.y > 0) throw Error('The loaded pickup did not reach the bridge')
      if (name === 'Swimming' && f.pilot.travel.mode !== 'swim') throw Error('The swimmer left the lake')
    },
  }
}
