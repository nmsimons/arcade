import { form, panels } from './forms.ts'
import type { Mesh } from './geometry.ts'

const blue = 0x1887a0,
  trouser = 0x20546c,
  dark = 0x17364a,
  web = 0x263744
const orange = 0xf76012,
  gold = 0xffb832,
  ivory = 0xfff0cc

// The same ivory crown and rescue orange as the aircraft. A broad flotation
// collar, tapered waist and gaiters keep the pilot distinct from the ground
// crew from behind, where most of the walking is seen.
export function flightSuit(MeshType: new () => Mesh) {
  const head = new MeshType(),
    vest = new MeshType(),
    boot = new MeshType(),
    hand = new MeshType()
  const sleeve = new MeshType(),
    cuff = new MeshType(),
    thigh = new MeshType(),
    shin = new MeshType()
  form(
    vest,
    [
      [0, 0, -0.088, 0.128, 0.166],
      [0, 0, 0.042, 0.151, 0.201],
      [0, 0, 0.096, 0.149, 0.191],
      [0, 0, 0.167, 0.145, 0.183],
      [0.011, 0, 0.32, 0.159, 0.211],
      [0.017, 0, 0.429, 0.163, 0.238],
      [0.008, 0, 0.5, 0.132, 0.222],
      [0, 0, 0.535, 0.102, 0.138],
    ],
    [trouser, web, blue, blue, blue, blue, orange],
    8,
  )
  for (const s of [-1, 1]) {
    form(
      vest,
      [
        [0.123, s * 0.075, 0.121, 0.046, 0.052],
        [0.135, s * 0.105, 0.304, 0.062, 0.067],
        [0.134, s * 0.116, 0.353, 0.066, 0.069],
        [0.081, s * 0.139, 0.478, 0.098, 0.074],
        [-0.016, s * 0.119, 0.526, 0.085, 0.064],
      ],
      [orange, ivory, orange, orange],
      6,
    )
    vest.box(-0.122, s * 0.133 - 0.022, 0.176, 0.049, 0.044, 0.284, dark)
  }
  // A bright tie-in at belt height makes the load path readable on the line.
  vest.box(0.133, -0.055, 0.041, 0.043, 0.11, 0.065, gold)
  // Keep the sling and its chevron together on the rib cage.
  const fabricEnd = vest.data.length
  panels(
    vest,
    [
      [-0.204, -0.097, 0.107, 0.166, 0.023],
      [-0.232, -0.098, 0.134, 0.264, 0.03],
      [-0.216, -0.088, 0.132, 0.421, 0.031],
      [-0.184, -0.054, 0.121, 0.468, 0.026],
    ],
    [web, orange, gold],
  )
  for (const s of [-1, 1])
    vest.quad(
      [-0.233, 0, 0.281],
      [-0.228, s * 0.101, 0.339],
      [-0.222, s * 0.101, 0.387],
      [-0.228, 0, 0.329],
      ivory,
    )
  // Neck, jaw and a single wraparound smoked shield under the shell.
  form(
    head,
    [
      [0, 0, -0.045, 0.081, 0.079],
      [0.026, 0, 0.062, 0.083, 0.079],
      [0.055, 0, 0.094, 0.116, 0.107],
      [0.036, 0, 0.227, 0.128, 0.121],
    ],
    [dark, 0xc87e4e, 0xe6a16d],
    7,
  )
  form(
    head,
    [
      [-0.017, 0, 0.119, 0.115, 0.129],
      [0.026, 0, 0.151, 0.172, 0.152],
      [0.032, 0, 0.211, 0.174, 0.159],
      [0.024, 0, 0.249, 0.177, 0.162],
      [0.016, 0, 0.269, 0.173, 0.161],
      [0, 0, 0.34, 0.134, 0.135],
      [-0.007, 0, 0.377, 0.068, 0.072],
    ],
    (band, face) =>
      band === 0
        ? dark
        : band < 3 && (face < 2 || face >= 8)
          ? band === 1
            ? 0x1c4057
            : 0x487991
          : band === 3
            ? orange
            : ivory,
    10,
  )
  head.quad(
    [-0.15, -0.032, 0.265],
    [-0.15, 0.032, 0.265],
    [-0.068, 0.032, 0.38],
    [-0.068, -0.032, 0.38],
    orange,
  )
  head.quad(
    [-0.068, -0.032, 0.38],
    [-0.068, 0.032, 0.38],
    [0.062, 0.032, 0.38],
    [0.062, -0.032, 0.38],
    orange,
  )
  for (const s of [-1, 1]) {
    head.tube([0, s * 0.122, 0.171], [0, s * 0.174, 0.171], 0.083, dark, 8)
    head.tube([0, s * 0.173, 0.171], [0, s * 0.187, 0.171], 0.062, ivory, 8)
  }
  head.tube([0, 0.166, 0.148], [0.17, 0.089, 0.105], 0.014, web, 5)
  head.box(0.15, 0.052, 0.086, 0.042, 0.051, 0.037, web)
  // The limb solver scales the long axis of each piece between its
  // sockets. Preserve the sole limits used by the heel and toe pivots.
  form(
    sleeve,
    [
      [0, 0, -0.21, 0.057, 0.055],
      [0, 0, 0.073, 0.111, 0.111],
      [0, 0, 0.43, 0.099, 0.092],
      [0, 0, 0.581, 0.092, 0.088],
      [0, 0, 1.119, 0.078, 0.076],
    ],
    [blue, blue, ivory, blue],
    6,
  )
  form(
    cuff,
    [
      [0, 0, -0.142, 0.072, 0.071],
      [-0.009, 0, 0.32, 0.084, 0.088],
      [0, 0, 0.808, 0.063, 0.066],
      [0, 0, 1.058, 0.054, 0.059],
    ],
    [blue, blue, web],
    6,
  )
  form(
    hand,
    [
      [0, 0, -0.089, 0.046, 0.038],
      [0.006, 0, -0.025, 0.075, 0.058],
      [0, 0, 0.043, 0.07, 0.053],
      [0, 0, 0.078, 0.045, 0.041],
    ],
    [0x79462d, 0x8c5838, web],
    6,
  )
  form(
    thigh,
    [
      [0, 0, -0.118, 0.104, 0.094],
      [0, 0, 0.16, 0.126, 0.114],
      [-0.011, 0, 0.51, 0.111, 0.102],
      [-0.006, 0, 0.82, 0.098, 0.093],
      [-0.006, 0, 1.112, 0.087, 0.087],
    ],
    [trouser],
    6,
  )
  form(
    shin,
    [
      [0, 0, -0.123, 0.083, 0.081],
      [0, 0, 0.12, 0.093, 0.088],
      [0.017, 0, 0.38, 0.105, 0.095],
      [0.007, 0, 0.67, 0.084, 0.08],
      [0.005, 0, 0.745, 0.083, 0.077],
      [0, 0, 1.03, 0.075, 0.069],
    ],
    [trouser, trouser, trouser, gold, web],
    6,
  )
  panels(
    boot,
    [
      [-0.097, 0.219, 0.082, 0, 0.046],
      [-0.097, 0.219, 0.088, 0.038, 0.042],
      [-0.094, 0.192, 0.085, 0.098, 0.051],
      [-0.076, 0.085, 0.076, 0.186, 0.038],
    ],
    [0x26282a, 0x674330, 0x5c3e30],
  )
  // Keep one continuous skin across the belt. Only the lower rings need
  // a second joint. Cache their weights and leave the seated suit untouched.
  const movingVest = new MeshType()
  movingVest.data = vest.data.slice()
  const waist: { i: number; a: number; b: number; h: number; weight: number }[] = []
  for (let i = 0; i < fabricEnd; i += 5) {
    const h = vest.data[i + 2]
    if (h >= 0.32) continue
    const weight = Math.min(1, (0.32 - h) / 0.17)
    waist.push({ i, a: vest.data[i], b: vest.data[i + 1], h, weight })
  }
  function turnWaist(yaw: number, roll: number, pitch: number, lift: number) {
    const c = Math.cos(yaw),
      s = Math.sin(yaw)
    const data = movingVest.data
    for (const { i, a, b, h, weight } of waist) {
      data[i] = a + weight * (a * (c - 1) - b * s + h * pitch)
      data[i + 1] = b + weight * (a * s + b * (c - 1) - h * roll)
      data[i + 2] = h + weight * (b * roll - a * pitch - lift)
    }
    return movingVest
  }
  return { head, vest, boot, hand, sleeve, cuff, thigh, shin, turnWaist }
}
