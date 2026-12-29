import type { Point } from './flight.ts'
import { form, shell } from './forms.ts'
import type { Mesh } from './geometry.ts'

// Local X runs across the knuckles towards the thumb, Y into the palm
// and Z back to the wrist. Mirror the palm when changing hands.
type Section = [x: number, y: number, z: number, width: number, depth: number, curl: number]
const loose: Section[] = [
  [0, 0, 0.086, 0.025, 0.026, 0],
  [0, 0, 0.043, 0.038, 0.034, 0],
  [0.003, -0.001, 0.012, 0.047, 0.03, 0],
  [0, -0.002, -0.016, 0.048, 0.027, 0.08],
  [0.001, 0.003, -0.047, 0.044, 0.022, 0.32],
  [0.004, 0.013, -0.067, 0.039, 0.018, 0.69],
  [0.009, 0.026, -0.075, 0.029, 0.012, 1.13],
]
const supporting: Section[] = [
  ...loose.slice(0, 4),
  [0.001, -0.004, -0.036, 0.044, 0.024, 0],
  [0.002, -0.002, -0.054, 0.04, 0.019, 0.12],
  [0.005, 0.001, -0.063, 0.029, 0.014, 0.38],
]
const closed: Section[] = [
  [0, 0, 0.085, 0.034, 0.033, 0],
  [0, -0.016, 0.057, 0.04, 0.033, -0.49],
  [0.003, -0.039, 0.024, 0.046, 0.028, -0.28],
  [0, -0.043, -0.015, 0.049, 0.025, 0.32],
  [0, -0.02, -0.041, 0.047, 0.021, 1.13],
  [0, 0.015, -0.04, 0.041, 0.019, 1.93],
  [0, 0.036, -0.012, 0.034, 0.015, 2.76],
]

// Curved fingers share one silhouette at game scale. Leave the centre of
// the curl open for a rim or handle, and oppose it with a separate thumb.
export function hands(Part: new () => Mesh, skin: number, size: number, glove = false) {
  function build(rows: Section[]) {
    const mesh = new Part()
    const rings = rows.map(([x, y, z, w, d, angle]) =>
      Array.from({ length: 6 }, (_, i): Point => {
        const a = (i * Math.PI) / 3
        const r = d * Math.sin(a)
        return [x + w * Math.cos(a), y + r * Math.cos(angle), z + r * Math.sin(angle)]
      }),
    )
    shell(mesh, rings, band => glove ? (band === 0 ? 0x263744 : band < 4 ? skin : 0x79462d) : skin)
    const grip = rows === closed
    form(mesh, [
      [grip ? 0.021 : 0.049, grip ? 0.036 : 0.023, grip ? -0.02 : -0.029, 0.01, 0.011],
      [grip ? 0.037 : 0.052, grip ? 0.031 : 0.021, -0.009, 0.015, 0.015],
      [0.04, 0.012, 0.019, 0.02, 0.021],
      [0.021, 0, 0.05, 0.015, 0.019],
    ], [glove ? 0x9b6440 : skin], 5)
    for (let i = 0; i < mesh.data.length; i += 5) {
      mesh.data[i] *= size
      mesh.data[i + 1] *= size
      mesh.data[i + 2] *= size
    }
    return mesh
  }

  let rest: Mesh, handle: Mesh, flat: Mesh, moving: Mesh
  return (amount = 0, support = false) => {
    rest ??= build(loose)
    if (!amount) return rest
    const end = support ? (flat ??= build(supporting)) : (handle ??= build(closed))
    if (amount >= 1) return end
    // Only the few frames of closing and releasing need a moving mesh.
    moving ??= new Part()
    for (let i = 0; i < rest.data.length; i++)
      moving.data[i] = rest.data[i] + amount * (end.data[i] - rest.data[i])
    return moving
  }
}

export type Grip = { axis: Point; amount: number; support?: boolean; wristLift?: number }

// Both nozzles lean towards the spout. Keep the thumb on the high end
// while the person turns from the pump to the filler.
export function nozzleGrip(yaw: number, amount: number): Grip {
  return { axis: [0.24 * Math.cos(yaw), 0.24 * Math.sin(yaw), 1], amount }
}

// Opposite points a quarter turn around the rim give the true tangent,
// including the rake of the column and the direction of the turn.
export function wheelGrip(wheel: (angle: number) => Point, angle: number, side: number, amount = 1): Grip {
  const a = wheel(angle - side * Math.PI / 2), b = wheel(angle + side * Math.PI / 2)
  return { axis: [b[0] - a[0], b[1] - a[1], b[2] - a[2]], amount }
}

const cross = (a: Point, b: Point): Point => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
]

function unit([x, y, z]: Point): Point {
  const length = Math.hypot(x, y, z)
  return length > 0.0001 ? [x / length, y / length, z / length] : [1, 0, 0]
}

// The hand stays centred on the solved contact. Turn the knuckles along
// the handle as the fingers close, keeping the wrist facing the elbow.
export function hold(
  m: Mesh,
  model: ReturnType<typeof hands>,
  place: (x: number, y: number, z: number) => Point,
  hand: Point,
  elbow: Point,
  side: number,
  palm: number,
  grip?: Grip,
) {
  const close = grip?.amount ?? 0
  // When a forearm points along the handle, keep the knuckles over it.
  // Fade that bias out with the grip as the hand leaves the case.
  const lift = (grip?.wristLift ?? 0) * close
  const arm = unit([elbow[0] - hand[0], elbow[1] - hand[1], elbow[2] - hand[2] + lift])
  const wrist = palm ? unit([arm[0] * (1 - palm) - palm, arm[1] * (1 - palm), arm[2] * (1 - palm)]) : arm
  // Rotate the thumb with the forearm from a relaxed diagonal reach.
  // Using the same plane through sideways and overhead reaches keeps
  // the hand from flipping as it passes a door jamb.
  const out = -side * 0.5, up = Math.sqrt(0.75)
  const tilt = wrist[0] / Math.max(0.0001, 1 + out * wrist[1] + up * wrist[2])
  const free: Point = [1 - wrist[0] * tilt, -(wrist[1] + out) * tilt, -(wrist[2] + up) * tilt]
  let across = free
  if (close || palm) {
    const axis = grip ? unit(grip.axis) : free
    across = unit([
      free[0] * (1 - close - palm) + axis[0] * close,
      free[1] * (1 - close - palm) + axis[1] * close - side * palm,
      free[2] * (1 - close - palm) + axis[2] * close,
    ])
  }
  // Looking straight along a handle leaves the palm plane ambiguous.
  // Use the free thumb as the second axis in that one position.
  const normal = cross(across, wrist)
  const inside = unit(Math.abs(normal[0]) + Math.abs(normal[1]) + Math.abs(normal[2]) < 0.001
    ? cross(across, free) : normal)
  const back = cross(inside, across)
  m.transform = ([x, y, z]) => place(
    hand[0] + x * across[0] + y * side * inside[0] + z * back[0],
    hand[1] + x * across[1] + y * side * inside[1] + z * back[1],
    hand[2] + x * across[2] + y * side * inside[2] + z * back[2],
  )
  m.stamp(model(close, grip?.support))
}
