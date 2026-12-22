import type { Mesh } from './geometry.ts'
import type { RoadKind } from './driving.ts'

// Mirror each lens about the vehicle centre. A zero height denotes a
// round lens. Positions are measured at the outside face of the glass.
type Lens = [x: number, y: number, z: number, width: number, height: number]
export type LampSet = { beam: Lens; turn: Lens; brake: Lens; amber: Lens }

export const lamps: Record<RoadKind | 'utility', LampSet> = {
  pickup: {
    beam: [2.224, .601, .772, .213, 0], turn: [2.203, .776, .657, .085, 0],
    brake: [-2.171, .704, .682, .158, .111], amber: [-2.171, .704, .801, .158, .087],
  },
  utility: {
    beam: [2.202, .601, .771, .229, .159], turn: [2.181, .601, .572, .149, .04],
    brake: [-2.17, .704, .727, .152, .184], amber: [-2.174, .704, .891, .154, .09],
  },
  car: {
    beam: [2.061, .642, .675, .177, 0], turn: [2.033, .642, .53, .149, .04],
    brake: [-2.035, .642, .646, .183, .151], amber: [-2.035, .642, .784, .188, .074],
  },
  sedan: {
    beam: [2.047, .642, .675, .222, .129], turn: [2.034, .803, .675, .051, .128],
    brake: [-2.035, .642, .691, .246, .102], amber: [-2.035, .642, .776, .28, .05],
  },
  bus: {
    beam: [4.589, .833, .758, .196, 0], turn: [4.544, .843, 1.019, .187, .071],
    brake: [-4.535, .833, .691, .263, .108], amber: [-4.535, .833, .776, .28, .05],
  },
  ambulance: {
    beam: [2.947, .727, .858, .248, .158], turn: [2.934, .9, .858, .051, .158],
    brake: [-2.935, .727, .691, .263, .108], amber: [-2.935, .727, .776, .28, .05],
  },
  timber: {
    beam: [3.491, .791, 1.071, .23, .177], turn: [3.489, .791, .929, .23, .069],
    brake: [-3.466, .686, .657, .237, .171], amber: [-3.466, .686, .789, .239, .073],
  },
}

export function litLens(m: Mesh, [x, y, z, width, height]: Lens, side: number, color: number, scale = 1) {
  const radius = width * .5 * scale
  const dx = x > 0 ? .012 : -.012
  const material = m.material
  m.material = 28
  if (height) {
    const h = height * scale
    m.box(x + Math.min(0, dx) - .003, y * side - radius, z - h / 2, .018, 2 * radius, h, color)
  } else m.tube([x - .003, y * side, z], [x + dx, y * side, z], radius, color, 8)
  m.material = material
}
