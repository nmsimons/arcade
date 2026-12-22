import type { Mesh } from './geometry.ts'
import type { Point } from './flight.ts'

export const chrome = 0xd1c4a4
const rubber = 0x202327, steel = 0x475357

// Depth is measured from the axle centre. The solid band at the outside
// is tread, the rings inside it are the sidewall, seat, dish and hub.
const enamel = 0xfff6df
const profiles = {
  // Only the pilot's SUV wears the wide, slotted enamel wheels.
  expedition: { breadth: 1.17, lip: .567, dish: .43, cap: .23, recess: .126, axle: .158,
    rim: enamel, centre: enamel, hub: steel, distant: enamel },
  // Narrow pressed wheels with a single, shallow, domed hubcap.
  saloon: { breadth: .655, lip: .583, dish: .487, cap: .33, recess: .157, axle: .177,
    rim: 0x616464, centre: 0xabb0ac, hub: 0xd9d6c7, distant: 0xadafa6 },
  estate: { breadth: .74, lip: .55, dish: .452, cap: .294, recess: .112, axle: .164,
    rim: 0xb7b198, centre: 0x4c5050, hub: 0xb7b6a9, distant: 0x8f9189 },
  compact: { breadth: .64, lip: .516, dish: .441, cap: .191, recess: .118, axle: .15,
    rim: 0x8b8c81, centre: 0x394045, hub: 0xa4a197, distant: 0x676c6a },
  // Rural and fleet pickups run steel wheels. The farm trucks have
  // exposed hubs and the shop trucks have broad grey dust covers.
  farm: { breadth: .834, lip: .505, dish: .438, cap: .19, recess: .104, axle: .157,
    rim: 0xaaa38b, centre: 0x4f5451, hub: 0x82745f, distant: 0x676c64 },
  work: { breadth: .804, lip: .516, dish: .41, cap: .253, recess: .102, axle: .141,
    rim: 0x8b9697, centre: 0x687378, hub: 0x343a40, distant: 0x737d7f },
  // Commercial front hubs project. The dished rear rim sinks well in.
  front: { breadth: .951, lip: .585, dish: .493, cap: .246, recess: .111, axle: .172,
    rim: 0xb9bcb2, centre: 0x808c8f, hub: 0x41484c, distant: 0x979e9c },
  rear: { breadth: 1.025, lip: .585, dish: .464, cap: .234, recess: -.031, axle: .063,
    rim: 0x858c89, centre: 0x353e45, hub: 0x596163, distant: 0x565d5c },
}

type Profile = keyof typeof profiles
export type WheelStyle = Exclude<Profile, 'front' | 'rear'> | 'commercial'

export function roadWheel(m: Mesh, r: number, style: Profile, far = false) {
  const profile = profiles[style]
  const { breadth, rim } = profile
  const n = far ? 8 : 12
  const ring = (depth: number, fraction: number) =>
    Array.from({ length: n }, (_, i): Point => {
      const a = i * Math.PI * 2 / n
      return [Math.sin(a) * r * fraction, depth * breadth, -Math.cos(a) * r * fraction]
    })
  const back = ring(-.138, 1), tread = ring(.114, 1)
  const side = far ? tread : ring(.147, .846)
  const lip = ring(.147, profile.lip), dish = far ? lip : ring(profile.recess, profile.dish)
  const cap = far ? lip : ring(profile.axle, profile.cap)
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n
    const band = (a: Point[], b: Point[], color: number) => m.quad(a[i], a[j], b[j], b[i], color)
    band(back, tread, rubber)
    if (!far) band(tread, side, 0x292c30)
    band(side, lip, 0x1f2126)
    if (!far) {
      band(lip, dish, rim)
      band(dish, cap, style === 'expedition' && i % 4 === 0 ? steel : profile.centre)
    }
    if (i > 0 && j !== 0) {
      const fill = (a: Point[], color: number) => {
        m.vertex(a[0], color)
        m.vertex(a[i], color)
        m.vertex(a[j], color)
      }
      fill(cap, far ? profile.distant : profile.hub)
      if (!far) fill(back, rubber)
    }
  }
}
