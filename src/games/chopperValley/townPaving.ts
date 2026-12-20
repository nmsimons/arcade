// Centre of the pedestrian route from the shops across Main Street.
export const zebra = { x: 334.3, y: 121, halfWidth: 1.3, approach: 5.2 }

export function usingZebra(a: { crossing: boolean; along: number }) {
  return a.crossing && Math.abs(a.along) < zebra.approach
}

// The physical tread and visible asphalt share these bounds. The short
// flares give long-wheelbase vehicles room to clear the inside kerb.
export const streets = [
  // The side roads stop at the edge of the intersections. Keeping
  // these rectangles disjoint lets the renderer use one road level.
  [290, 74, 54, 6],
  [276.9, 116.8, 138.2, 8.4],
  [290, 156.85, 112, 12.25],
  [280, 84, 5.6, 32.8],
  [276.9, 125.2, 8.7, 28.8],
  [337, 80, 7, 36.8],
  [337, 125.2, 7, 31.65],
  [406.4, 125.2, 8.7, 28.8],
] as const
export const streetLevel = 0.033
export const kerbTop = 0.123
export const drivewayLevel = 0.046

// The shop entrances and coach bays cut through the raised slabs.
// Share their exact ends with the walking rig and the wheel survey.
export const footpaths = [
  {
    y: 113.36,
    slabs: [
      [287, 289],
      [294, 328],
      [333, 337],
      [344, 346],
      [351, 364],
      [369, 405],
    ],
    cuts: [
      [289, 294],
      [328, 333],
      [346, 351],
      [364, 369],
    ],
  },
  {
    y: 125.36,
    slabs: [
      [292, 337],
      [344, 349],
      [369, 374],
    ],
    cuts: [
      [349, 369],
      [374, 399],
    ],
  },
] as const
export const pathDepth = 3.28
export const mainStreet = (x: number, y: number) => x >= 276.9 && x <= 415.1 && y >= 112.8 && y <= 129.2

// A boot lands on the slab. The body takes a whole step to rise
// over the kerb, so it never jumps the full step in a single tick.
export function pavementHeight(x: number, y: number, stride = 0) {
  if (!mainStreet(x, y)) return 0
  const path = footpaths[y < 121 ? 0 : 1]
  const end = Math.min(y - path.y, path.y + pathDepth - y)
  const height = (d: number, z: number) => {
    if (d >= stride) return z
    if (d <= -stride) return 0
    const u = 0.5 + (0.5 * d) / stride
    return z * u * u * (3 - 2 * u)
  }
  const road = 4.2 - Math.abs(y - 121)
  if (road >= stride) return streetLevel
  let floor = height(road, streetLevel)
  if ((x < 286 || x >= 406 || (x >= 337 && x <= 344)) && townPaving(x, y)) floor = streetLevel
  if (end < -stride) return floor
  for (const [a, b] of path.slabs) {
    const d = Math.min(end, x - a, b - x)
    if (d >= stride) return kerbTop
    if (d > -stride) floor = Math.max(floor, height(d, kerbTop))
  }
  for (const [a, b] of path.cuts) {
    const d = Math.min(end, x - a, b - x)
    if (d > -stride) floor = Math.max(floor, height(d, drivewayLevel))
  }
  return floor
}
// Arc centre, quadrant, inner and outer radii.
export const bends = [
  [290, 84, -1, -1, 4.4, 10],
  [290, 154, -1, 1, 2.85, 15.1],
  [402, 154, 1, 1, 2.85, 15.1],
] as const
export const flares = [
  [285.6, 125.2, 291.6, 135.2],
  [406.4, 125.2, 399.4, 132.2],
  [276.9, 154, 274.9, 142],
  [285.6, 154, 287.15, 142],
  [406.4, 154, 404.85, 142],
  [415.1, 154, 417.1, 142],
] as const

export function townPaving(x: number, y: number) {
  for (const [a, b, w, d] of streets) if (x >= a && x <= a + w && y >= b && y <= b + d) return true
  for (const [a, b, s, t, inner, outer] of bends) {
    if ((x - a) * s < 0 || (y - b) * t < 0) continue
    const r2 = (x - a) ** 2 + (y - b) ** 2
    if (r2 >= inner * inner && r2 <= outer * outer) return true
  }
  for (const [a, b, u, v] of flares) {
    const t = (x - a) / (u - a)
    if (t >= 0 && (y - b) / (v - b) >= 0 && t + (y - b) / (v - b) <= 1) return true
  }
  return false
}
