import { createTraffic as placeVehicles, trafficLanes } from '../../src/games/chopperValley/traffic.ts'

// Stress the controller with opposing lanes, several convoy lengths and
// both gate approaches. These trips belong exclusively to driving tests.
// Locate each vehicle by its physical position. Changing the length of
// a bend upstream must not move a convoy across the tunnel signals.
function station(lane, value, direction) {
  const points = trafficLanes[lane]
  const axis = lane === 'trunk' ? 1 : 0
  const i = points.findIndex((p, i) =>
    i > 0 && (p[axis] - value) * direction >= 0 && (points[i - 1][axis] - value) * direction < 0)
  if (i < 1) throw Error(`No station on ${lane} at ${value}`)
  const after = points[i][axis]
  return (i - (after - value) / (after - points[i - 1][axis])) / 2
}
export function village(x, kind, speed = 7, direction = 1) {
  return { lane: 'east', start: station('east', x, direction), speed, kind }
}
function trunk(y, kind, direction = 1, freight = false) {
  return { lane: 'trunk', start: station('trunk', y, direction), speed: 9, kind, freight }
}
const routes = [
  village(297.94,'bus'), village(355.94,'sedan'), village(404.93,'ambulance'),
  village(460,'car'), village(516,'sedan'),
  trunk(-402, 'sedan'), trunk(-57.6, 'timber'), trunk(293, 'car'),
  trunk(534.5, 'sedan'), trunk(574.5, 'timber'), trunk(598.5, 'car'),
  trunk(722.36, 'car'), trunk(732.24, 'timber', -1, true),
  trunk(704.47, 'sedan', -1), trunk(674.49, 'timber', -1, true),
  trunk(300.58, 'timber', -1), trunk(46.69, 'car', -1), trunk(-252.02, 'sedan', -1),
  { lane: 'west', start: 32, speed: 8, kind: 'ambulance' },
  { lane: 'west', start: 326, speed: 8, kind: 'sedan' },
  { lane: 'west', start: 803, speed: 8, kind: 'car' },
  village(158,'sedan',10.5), village(222,'car',10.5),
  village(508,'sedan',6.6,-1), village(425,'car',8.2,-1),
  village(381,'sedan',7.5,-1), village(316,'car',7.9,-1),
  village(244,'sedan',8.2,-1), village(182,'car',7.5,-1),
]
export const createTraffic = () => placeVehicles(routes)
export const impactTraffic = () => placeVehicles([routes[0],village(326,'sedan'),...routes.slice(2)])
