import type { BoardingPose } from './crew.ts'
import type { Day } from './daybook.ts'
import type { Flight, Point } from './flight.ts'
import { pilotPose } from './footwork.ts'
import { ease } from './gait.ts'
import type { Mesh } from './geometry.ts'
import { nozzleAt, valveAt } from './lumber.ts'
import { savedTin, smokeSource, sweep, waterOff, waterOn, waterTravel } from './sawdust.ts'
import { photographs } from './turnoffModel.ts'

const brass = 0xe9b152, iron = 0x273b40, red = 0xc43e24
const pressure = (t: number) => ease(t / waterOn) * ease((waterOff + .6 - t) / .6)
const height = (t: number) => 1.07 + .11 * pressure(t)
const angle = (t: number) => -.23 + .62 * pressure(t)
const wheel = (t: number) => 1.3 * pressure(t)

export function firePose(a: Flight['staff'][number], day: Day, t: number): BoardingPose | undefined {
  const ray = a.profile.id === 'ray'
  if (!a.trip?.wait || (!ray && (a.profile.id !== 'ruth' || day.morning.number !== 54))) return
  const point = (ray ? nozzleAt : valveAt)(smokeSource(day))
  if (Math.hypot(point.x - a.x, point.y - a.y) > .04) return
  const pose: BoardingPose = pilotPose(a)
  pose.elbowDown = .7
  pose.gripWeight = () => 1
  if (ray) {
    pose.duck = .11 + .1 * pressure(t)
    pose.hand = side => {
      const reach = side > 0 ? .24 : .51
      return [reach, .14 + side * .046, height(t) + (reach - .35) * angle(t)]
    }
    pose.look = .08
  } else {
    pose.look = -.44
    pose.hand = side => [.45 + side * .18 * Math.sin(wheel(t)), side * .18 * Math.cos(wheel(t)), 1.04]
  }
  return pose
}

export function fireHose(m: Mesh, day: Day, time: number, marked: number) {
  const pile = smokeSource(day)
  const { x, y } = nozzleAt(pile), valve = valveAt(pile)
  const u = valve.x, v = valve.y - .45
  const t = day.morning.number === 7 ? 0 : marked
  // A cast iron foot, pump housing and brass valve. The photographs
  // travel with Ruth only if Jason got them out of the empty cabin.
  m.cone(u, v, 0, .29, .25, .15, iron, 10)
  m.cone(u, v, .15, .17, .17, .59, red, 10)
  m.cone(u, v, .74, .215, .135, .105, red, 10)
  m.cone(u, v, .84, .039, .039, .2, brass, 6)
  for (let i = 0; i < 10; i++) {
    const rim = (n: number): Point => [u + .18 * Math.cos(n * Math.PI / 5 + wheel(t)), v - .18 * Math.sin(n * Math.PI / 5 + wheel(t)), 1.04]
    m.tube(rim(i), rim(i + 1), .023, iron, 5)
    if (i % 5 === 0) m.tube([u, v, 1.04], rim(i), .022, brass, 5)
  }
  if (day.morning.number === 54) {
    // Keep the box on the dry side of the valve, clear of Ruth's shoulder.
    const cx = u + .73, cy = v + (x < -27 ? 1.15 : -.14)
    m.box(cx - .36, cy - .28, 0, .72, .56, .52, 0x86633f)
    m.box(cx - .38, cy - .3, .52, .76, .6, .055, 0xe3b676)
    if (savedTin(day)) photographs(m, cx, cy, .575)
  }
  const z = height(t)
  const nozzle = (d: number): Point => [x + .14, y - d, z + (d - .35) * angle(t)]
  const hose: Point[] = [[u, v, .4], [u - .36, v, .4], [u - .64, v, .12], [u - 1, v - .03, .055],
    [x - .63, y + 2.82, .055], [x - .85, y + 2.47, .055], [x - .63, y + 2, .055],
    [x + .36, y + 1.28, .067], [x + .42, y + .73, .38], [x + .35, y + .28, .85], nozzle(.14)]
  for (let i = 1; i < hose.length; i++) m.tube(hose[i-1], hose[i], .067, i === 1 ? brass : 0xffca53, 7)
  m.tube(nozzle(.14), nozzle(.68), .063, iron, 8)
  m.tube(nozzle(.56), nozzle(.71), .079, brass, 8)
  if (t <= waterOn || t > waterOff + waterTravel) return
  // Each part of the stream left the nozzle at a different time.
  // With a 0.75 second flight the arc rises about 70 cm above the chord.
  const [x0, y0, z0] = nozzle(.71)
  const stream = (k: number): Point => [
    x0 + k * (pile.x - x0 + sweep(time - k * waterTravel)),
    y0 + k * (pile.y - y0),
    z0 + (1.68 - z0) * k + 4.905 * waterTravel ** 2 * k * (1 - k),
  ]
  const first = Math.max(0, (t - waterOff) / waterTravel)
  const last = Math.min(1, (t - waterOn) / waterTravel)
  for (let i = 0; i < 16; i++) {
    const a = Math.max(first, i / 16), b = Math.min(last, (i + 1) / 16)
    if (a < b) m.tube(stream(a), stream(b), .068 + .043 * a, i % 3 ? 0xb7e7f3 : 0xe8faff, 6)
  }
}
