import { benchPitch } from './boarding.ts'
import { traveller, type BoardingPose } from './crew.ts'
import type { Flight, Point } from './flight.ts'
import { ease } from './gait.ts'
import type { LiveMesh } from './geometry.ts'
import { deckEdge, platformJob, stance, station, workerSide, workerX } from './lineSurvey.ts'
import type { Passenger } from './passenger.ts'
import { wireMarker } from './powerModels.ts'

const steel = 0xb2c4be, black = 0x233539, safety = 0xffb531
const deck = stance.z
const cabinView = { x: 0, y: 0, z: 0, crash: null, pilot: { x: 0, y: 0, z: 0, focus: 0 } }

// Start in the right rear seat. Pivot under the header, take the fixed
// step, then stand on the deck. The same path runs backwards on the way in.
function crossing(phase: number, clock: number, bend: number) {
  const ramp = (a: number, b: number) => ease((phase - a) / (b - a))
  const x = workerX(phase), y = workerSide(phase)
  const yaw = Math.PI / 2 * ramp(.14, .39)
  const c = Math.cos(yaw), s = Math.sin(yaw)
  const up = ramp(.26, .42), clear = ramp(.54, .76), grip = ramp(.64, .9)
  // Heights relative to skid level, as in the rear passenger boarding rig.
  const pose: BoardingPose = {
    hips: 1.124 + .14 * up - .078 * clear,
    duck: .89 * ramp(.16, .35) * (1 - clear) + bend * clear,
    look: 0, shift: 0, reach: .14 * grip, glance: .12 * Math.sin(clock * 3) * grip,
    elbowDown: 1 - .21 * grip, elbowOut: -.45 * (1 - up), kneeOut: .26 * up,
    hand: d => [.28 + (.12 + d * .14) * grip, (.12 - .085 * grip) * d,
      1.29 + (.045 * d - bend * .4) * grip],
    grip: () => ({ axis: [1, 0, 0], amount: .9 * grip }),
    foot(d) {
      // Plant each boot in aircraft coordinates so it stays put as the
      // hips turn. Clear the floor edge before dropping to the tread.
      const lead = d > 0
      const across = lead ? ramp(.22, .39) : ramp(.37, .54)
      const lower = lead ? ramp(.35, .46) : ramp(.5, .61)
      const onto = lead ? ramp(.5, .71) : ramp(.63, .88)
      const last = lead ? ramp(.78, .98) : 0
      const bootX = -.457 + (-.493 - d * .134) * across + (.25 - .026 * d) * onto
      const bootY = (benchPitch + .134 * d) * (1 - across) + 1.212 * across +
        (lead ? .588 * onto + .555 * last : .953 * onto)
      const lift = .09 * (Math.sin(Math.PI * across) + Math.sin(Math.PI * onto) + Math.sin(Math.PI * last))
      return {
        x: (bootX - x) * c + (bootY - y) * s, y: (bootY - y) * c - (bootX - x) * s,
        yaw: Math.PI / 2 * across - yaw + (.085 + .065 * onto) * d, pitch: 0,
        clearance: .888 - .426 * lower - .252 * onto + lift,
      }
    },
  }
  return { x, y, yaw, pose, grip }
}

// Work in the same local frame as the right runner. Keep the deck
// beneath the door sill and the tool tip fixed to the world fitting
// while the skids move a little in the wind.
export function platform(m: LiveMesh, f: Flight, rider: Passenger) {
  const frame = m.transform, material = m.material
  const phase = f.linePlatform, edge = deckEdge(phase)
  const job = platformJob(f)
  const clock = job?.dwell ?? 0
  const fitting = job && f.day && station(f.day, job)?.fitting
  const marker = fitting && job?.terms?.line === 'marker'
  const reach = ease((phase - .78) / .22) * ease(clock / 1.4)
  const bend = .11 + .18 * reach + .018 * Math.cos(clock * 9)
  m.material = 5
  m.box(-1.34, .94, deck - .1, 1.29, edge - .94, .1, black)
  for (const a of [-1.29, -.16]) {
    m.tube([a, .99, -1.38], [a, edge, deck - .09], .052, steel, 5)
    m.box(a - .04, .99, deck, .09, edge - .99, .06, safety)
  }
  for (let y = 1.13; y < edge; y += .18) m.box(-1.2, y, deck, .94, .043, .014, steel)
  m.box(-1.34, edge - .085, deck, 1.29, .085, .095, safety)
  const { x, y, yaw, pose, grip } = crossing(phase, clock, bend)
  // The passenger and the eye used for face detail are both cabin-local.
  traveller(m, { ...cabinView, time: f.time }, [x, y, -1.45], yaw, 0, pose, rider.person, frame)
  // Keep the tether behind the helmet as he pivots away from the bench.
  m.box(-1.67, .87, .52, .12, .12, .12, steel)
  m.tube([-1.58, .92, .58], [x - .15 * Math.cos(yaw), y - .15 * Math.sin(yaw), deck + 1.22], .026, safety, 5)
  if (grip) {
    const start = frame([x, y + .23, deck + 1.08 - bend * .4])
    const rest = frame([x, y + .23 + .75 * grip, deck + 1.16])
    const end = fitting && reach ? rest.map((a, i) => a + (fitting[i] - a) * reach) as Point : rest
    const along = (t: number): Point => start.map((a, i) => a + t * (end[i] - a)) as Point
    m.transform = p => p
    m.tube(start, end, .068, safety, 6)
    for (const t of [.25, .53, .81]) m.tube(along(t), along(t + .055), .08, black, 6)
    m.tube(along(.91), end, .11, steel, 6)
    if (marker) {
      m.transform = ([x, y, z]) => [end[0] + x * .52, end[1] + y * .52, end[2] + z * .52]
      wireMarker(m)
    } else if (fitting) {
      const t = Math.sin(clock * 11) * .16
      m.tube([end[0] + t, end[1], end[2] - .31], [end[0] - t, end[1], end[2] + .31], .092, steel, 5)
    }
    m.transform = frame
  }
  m.material = material
}
