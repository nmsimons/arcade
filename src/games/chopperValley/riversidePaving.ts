import { loadingPad } from './dispatchBay.ts'
import { clinicFront, forecourt, riverside } from './district.ts'
import { bridgeToe, cabinLane, highway, track, townTurn } from './roadSurvey.ts'
import { highwayHalfWidth, streetLevel } from './townPaving.ts'

type Spot = [number, number]

// The apron meets the landing pad at grade. Bring the bridge road up
// onto its country-road crown beyond the last turn into the forecourt.
export const bridgeGrade = (x: number, y: number) => Math.min(1, Math.max(0, (2 * x + y - 72) / 5))
export const roadHeight = (x: number, y: number) => 0.003 + (streetLevel - 0.003) * bridgeGrade(x, y)

function roadside(y: number, side: number): Spot {
  const dx = track(y + 1) - track(y - 1)
  const scale = (side * highwayHalfWidth) / Math.hypot(dx, 2)
  return [track(y) + 2 * scale, y - dx * scale]
}
function corner([x, y]: Spot, [a, b]: Spot, [u, v]: Spot) {
  return Array.from({ length: 9 }, (_, i): Spot => {
    const t = i / 8,
      s = 1 - t
    return [s * s * x + 2 * s * t * a + t * t * u, s * s * y + 2 * s * t * b + t * t * v]
  })
}

// A single opening off the bridge, divided into an entry beside the
// landing and an exit past the ambulance. The light path stays level.
export const apronEnd = 22,
  turnStart = townTurn - 7,
  turnEnd = townTurn + 7
const { left, bottom } = forecourt
export const riverCurb: Spot[] = [
  ...corner([5.2, 7.55], [6.1, 7.55], [6.8, 5.71]),
  ...corner([6.8, 5.71], [7.55, 3.73], [9.8, 3.73]).slice(1),
  ...corner([15.8, 3.73], [17.25, 3.73], [18.7, 5.52]),
  ...corner([18.7, 5.52], [19.97, 7], roadside(bridgeToe, -1)).slice(1),
]
export const clinicCurb = [
  ...corner([15, bottom], [17.6, bottom], [19.63, 21.5]),
  ...corner([19.63, 21.5], [23.4, 21.04], roadside(apronEnd, -1)).slice(1),
]
const apron: Spot[] = [
  [left, 7.55],
  ...riverCurb,
  ...Array.from({ length: apronEnd - Math.ceil(bridgeToe) - 1 }, (_, i) =>
    roadside(Math.ceil(bridgeToe) + 1 + i, -1),
  ),
  ...clinicCurb.slice().reverse(),
  [left, bottom],
]

// Flare the gravel lane into the yard behind the visitor spaces.
// The veranda and flight cases are reached on foot from the same apron.
const [laneX, laneY] = cabinLane.at(-1)!,
  [prevX, prevY] = cabinLane.at(-2)!
const laneScale = 1.85 / Math.hypot(laneX - prevX, laneY - prevY)
const gravelEdge = (side: number): Spot => [
  laneX + (prevY - laneY) * laneScale * side,
  laneY + (laneX - prevX) * laneScale * side,
]
export const westCurb = corner([left, 15.88], [-10.25, 15.88], gravelEdge(1))
export const dispatchCurb = corner(gravelEdge(-1), [-12.98, 13.42], [-13, 11.46])
const dispatch: Spot[] = [[-13, 7.55], [left, 7.55], ...westCurb, ...dispatchCurb]

// Return the two kerbs to the exact edges of the road running into
// town. End the side road here so its shoulder never crosses traffic.
const [x, y] = highway[0],
  [u, v] = highway[1]
const k = highwayHalfWidth / Math.hypot(u - x, v - y)
const north: Spot = [x + (v - y) * k, y - (u - x) * k]
const south: Spot = [x - (v - y) * k, y + (u - x) * k]
export const townNorth = corner(roadside(turnStart, 1), [30.8, 23.2], north)
export const townSouth = corner(south, [32.5, 29.1], roadside(turnEnd, 1))
const junction: Spot[] = [
  ...townNorth,
  ...townSouth,
  ...Array.from({ length: 13 }, (_, i) => roadside(townTurn + 6 - i, 1)),
]

// The service truck and the marked loading pad share one hardstand.
export const hardstand = [
  [loadingPad.right, -3.54, -3.7, 3],
  [-13, 3, -3, 7.55],
]
// The footpath widens to the full canopy at the doors. Two short
// lawns separate the accessible drop-off strip from the veranda.
const door = riverside.surgery.x, end = door + riverside.surgery.w / 2
export const walkway = {
  start: 16.21,
  landing: bottom + 1.45,
  veranda: clinicFront - 2.8,
  end,
}
export const walk = [
  [loadingPad.right, 9, -13, 11.46],
  [-22.83, loadingPad.bottom, loadingPad.right, 11.46],
  [left, bottom, end, walkway.landing],
  [door - 3.2, walkway.landing, door + 3.2, walkway.veranda],
  [left, walkway.veranda, end, clinicFront],
]

// The same triangles supply the visible seal, tyre grip and footsteps.
function paving(rim: Spot[], centre: Spot) {
  return rim.map((a, i) => [centre, a, rim[(i + 1) % rim.length]] as const)
}
export const apronPaving = [...paving(apron, [18.75, 8.38]), ...paving(dispatch, [-9, 10])]
export const turnPaving = paving(junction, [32.3, 26.2])
const side = ([x, y]: Spot, [u, v]: Spot, a: number, b: number) => (u - x) * (b - y) - (v - y) * (a - x)
const service = [...hardstand, ...walk]
export function onAccess(x: number, y: number) {
  if (x < loadingPad.left || x > 39 || y < -3.54 || y > 35) return false
  if (x * x + y * y <= 7.8 ** 2) return false // the H takes priority over the adjoining hardstand
  if ((x < -3 && y <= 11.46) || y >= bottom) {
    if (x <= loadingPad.right && y >= loadingPad.top && y <= loadingPad.bottom) return true
    for (const [a, b, c, d] of service) if (x >= a && x <= c && y >= b && y <= d) return true
  }
  if (x < -15 || y < 3) return false
  if (x >= -13 && x <= 19 && y >= 7.55 && y <= 11) return true
  if (x >= left && x <= 15 && y >= 11 && y <= bottom) return true
  const surface = x < 26 ? apronPaving : turnPaving
  for (const [a, b, c] of surface)
    if (side(a, b, x, y) >= -1e-7 && side(b, c, x, y) >= -1e-7 && side(c, a, x, y) >= -1e-7) return true
  return false
}
