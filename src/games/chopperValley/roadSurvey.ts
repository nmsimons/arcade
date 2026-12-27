import { receivingLane, tunnel } from './blackwood.ts'
import { creek } from './lake.ts'
import { villageRoad } from './townPaving.ts'
import { forecourt, mailbox, turnoff } from './district.ts'

export const bridge = { x: 24, y: creek(24), width: 6, length: 34, height: 0.6 }

// The sealed road starts at the south ramp. Town traffic turns east
// well past the hospital entrance, leaving a single through carriageway.
export const bridgeToe = bridge.y + bridge.length / 2 + 4
export const townTurn = 27

// Survey stations [metres south, metres east]. The two long straights
// pass the dairy and the muster shed. Between them the road follows the
// edge of the hayfields. The gravel haul road skirts the timber stand.
const survey = [
  [-453, 24], [-315, 15], [-257, 15], [-132, 34], [-78, 34],
  [-36, bridge.x], [9, bridge.x], [38, 31], [147, 31],
  [258, 14], [313, 14], [437, tunnel.x],
]

export function track(y: number) {
  for(let i=1; i<survey.length; i++){
    const [end,x] = survey[i]
    if(y>end) continue
    const [start,a] = survey[i-1]
    if (a === x || y <= start) return a
    const t = (y-start)/(end-start)
    return a+(x-a)*t*t*(3-2*t)
  }
  return tunnel.x
}

// Cubic farm lanes. The same samples reserve clearings and paint the chart.
const routes = [
  [-11, 6, -4, 11, 12, 6, track(9), 9],
  [-35, -63, -15, -49, 10, -61, track(-62), -62],
  // Take the riverside bend north of the fence and East Field's landing circle.
  [track(townTurn), townTurn, 47, 20, 42, -5.25, 103, 7],
  [track(51), 51, -26, 56, -82, 46, -116, 52],
  [-27, 52, -10, 36, -18, 17, -7.5, 8.75],
  [-34, -62, -68, -62, -41, -96, -99, -89],
  [track(-73), -73, 54, -68, 80, -76, 99, -71],
  [-658, 60.4, -688, 73, -693, 53, -690, 31],
  [602, 64, 603, 48, 625, 50.7, 626, 60],
  [-116, 52, -169, 61, -244, 34, -332, 64],
  [-332, 64, -425, 95, -552, 72, -644, 59.4],
  [103, 7, 209, 20, 228, 121, 280, 121],
  [416, 121, 480, 121, 521, 59, 602, 64],
  [track(-476), -476, 16, -470, 5, -477, 8, -490],
  [track(484), 484, 43, 485, 47, 491, 49, 502],
  [track(97), 97, 37, 95, 47, 99, 57, 96],
  // Short gravel drives end at an actual home, shop or workshop.
  [281,121,286,129,282.5,145,297,149],
  [292,121,292,117.5,291,115,294,113.4],
  [331.5,121,331,119,330,115,327,113],
  [315,121,315,125,316,129,322,130],
  [362,119.4,363,125,360,128,360,135],
  [389,119.1,392,124,390,128,390,132],
  [341,121,338,117,337,110,335,103],
  // Leave a walkable strip outside Hydro. The old tyre line ran
  // straight through the easternmost post of the front veranda.
  [-644, 59.4, -649, 58.72, -654, 58.72, -658, 60.4],
]
function curve([x, y, a, b, c, d, u, v]: number[]) {
  return Array.from({ length: 61 }, (_, i) => {
    const t = i / 60,
      s = 1 - t
    return [
      x * s ** 3 + 3 * a * t * s * s + 3 * c * s * t * t + u * t ** 3,
      y * s ** 3 + 3 * b * t * s * s + 3 * d * s * t * t + v * t ** 3,
    ]
  })
}
export const lanes = routes.map(curve)
// Through the gap between the hayfields, then back across the hillside.
// Match the tangents where the bends join and straighten out in the yard.
const junction = mailbox.y - 5
export const turnoffLane = [
  ...curve([track(junction), junction, -7, junction, -13, 338, -44, 338]),
  ...curve([-44, 338, -75, 338, -74, 385, -106, 385]).slice(1),
  ...curve([-106, 385, -138, 385, -133, 346, -158, 346]).slice(1),
  ...curve([-158, 346, -164, 346, -170, 346, turnoff.x + 1, turnoff.y - 14]).slice(1),
]
lanes.push(turnoffLane)
// The two sides of a short divider serve the pad and the ambulance bay.
export const landingDrive = lanes[0]
export const cabinLane = lanes[4].slice(0,46)
export const hospitalDrive = [[forecourt.left, forecourt.driveY], [forecourt.right, forecourt.driveY],
  [track(forecourt.driveY), forecourt.driveY]]
lanes.push(hospitalDrive)

// Flared gravel turning heads. The same tyre tracks are baked into the
// terrain, clear the trees and give the longest wheelbase room to turn.
export function turningHead(x: number, y: number, c: number, s: number, radius: number, lane=1.15) {
  const point = (forward: number, side: number) => [x + c * forward - s * side, y + s * forward + c * side]
  return [
    point(-14, lane),
    point(-8, radius * 0.58),
    point(-4, radius),
    ...Array.from({ length: 9 }, (_, i) =>
      point(radius * Math.sin((i * Math.PI) / 8), radius * Math.cos((i * Math.PI) / 8)),
    ),
    point(-4, -radius),
    point(-8, -radius * 0.58),
    point(-14, -lane),
  ]
}
// Reserve both shuttle turns for long vehicles, clear of roadside posts.
// The western turn swings away from the hospital garden.
export const westReturn = turningHead(16, 55.6, 1, 0, 5.8)
export const eastReturn = turningHead(98.8, 6.39, -0.988, -0.153, 6.75, 1.62)
export const turnouts = [
  turningHead(24, -468, 0, -1, 6.7),
  turningHead(-620, 60, -0.986, -0.167, 5.8),
  turningHead(596.2, 63.7, 0.999, 0.035, 6.75,1.62),
]
lanes.push(villageRoad, receivingLane)
export const roadStart = -479,
  roadEnd = 640
export const trunkLaneOffset = 1.35
export const trunk = Array.from({ length: roadEnd - roadStart + 1 }, (_, i) => [track(roadStart + i), roadStart + i])
lanes.push(trunk)
// Through roads carry two streams of traffic. Spur tracks serve one yard.
export const throughRoads = new Set([lanes[2], lanes[3], lanes[9], lanes[10], lanes[11], villageRoad, lanes[12], trunk])

// Both paved routes keep the same shoulder width and dash spacing.
// The first few metres of the town turn are the flared junction.
export const bridgeRoad = [
  ...Array.from({ length: tunnel.end - roadEnd }, (_,i) => [tunnel.x,tunnel.end-i]),
  ...trunk.slice(Math.ceil(bridgeToe) + 1 - roadStart).reverse(),
  [bridge.x, bridgeToe],
]
export const highway = [
  ...lanes[2].slice(9), ...lanes[11].slice(1), ...villageRoad.slice(1), ...lanes[12].slice(1),
]
export const highwaySections = new Set([lanes[2],lanes[11],villageRoad,lanes[12]])
