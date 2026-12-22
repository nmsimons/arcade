import type { Flight, Point } from './flight.ts'
import type { Mesh } from './geometry.ts'
import { ease } from './gait.ts'
import { aussieScale, gait, pawArc, type DogPose } from './dogMotion.ts'
import { shepherd } from './shepherd.ts'

const pi = Math.PI,
  tau = 2 * pi
const mix = (a: number, b: number, t: number) => a + (b - a) * t
let coat: ReturnType<typeof shepherd> | undefined

export function drawShepherd(m: Mesh, f: Flight, d: DogPose) {
  const kit = (coat ??= shepherd())
  const parent = m.transform
  const c = Math.cos(d.yaw),
    s = Math.sin(d.yaw),
    size = aussieScale
  const place = (x: number, y: number, z: number): Point =>
    parent([d.x + size * (c * x - s * y), d.y + size * (s * x + c * y), d.z + size * z])
  const near = m.pixelsPerMetre >= 28
  const far = m.pixelsPerMetre < 13
  const time = f.time
  // Wake head first. Keep the front paws on the mat during the
  // stretch, then gather them under the chest as she sits up.
  const home = f.daisy && f.daisy === d && !f.daisy.awake
  const stretch = home ? ease((time - 0.42) / 0.65) * (1 - ease((time - 1.19) / 0.7)) : 0
  const waking = home ? ease((time - 0.14) / 0.42) * (1 - ease((time - 0.56) / 0.38)) : 0
  const pat = d === f.daisy ? f.daisy.pet : 0
  const rub = ease((pat - 0.78) / 0.36) * (1 - ease((pat - 1.99) / 0.61))
  const nap = d.nap * (1 - stretch),
    sit = d.sit * (1 - nap) * (1 - stretch)
  const { leap, grade } = d
  const jump = d === f.daisy && f.daisy.jump
  const airPhase = jump ? jump.time / jump.duration : (d.airPhase ?? 0.5)
  const compress = d.compression ?? Math.sin(pi * ease((d.footfalls?.spring ?? 0) / 0.25))
  const pattern = gait(d)
  const { walk, trot, run } = pattern
  const bend = d.footfalls?.turn ?? 0
  const phase = d.stride % 1,
    cycle = phase * tau
  const roll = Math.sin(cycle),
    swing = Math.cos(cycle + 0.28)
  // A diagonal trot has two soft contacts per cycle. At a gallop
  // the forefeet take weight first, followed by the hind pair.
  const pulse = -Math.sin(2 * cycle - 0.77)
  const load = Math.sin(cycle + 1.02)
  const bounce = walk * (1 - run) * (0.013 + 0.017 * trot) * pulse
  const collect = walk * run * roll
  const eager = ease((d.interest - 0.33) / 0.95) * (1 - nap) * (1 - d.fold)
  const wag = Math.sin(d.tail)
  const wriggle = eager * (1 - walk) * (0.94 - 0.55 * sit)
  const sway = walk * (1 - run) * 0.019 * swing
  const weight = Math.sin(time * 2.79) * 0.006 * (1 - walk)
  const hips =
    0.435 -
    0.228 * sit -
    0.242 * nap +
    bounce +
    0.063 * run * load -
    0.225 * grade +
    0.042 * stretch -
    0.042 * compress
  const shoulder =
    0.455 -
    0.012 * sit -
    0.229 * nap +
    bounce -
    0.053 * run * load +
    0.219 * grade +
    weight -
    0.201 * stretch -
    0.079 * compress
  const rearX = -0.23 - 0.018 * sit + 0.068 * collect + 0.057 * nap - 0.062 * stretch
  const rearY = 0.076 * wag * wriggle - sway - 0.052 * bend
  const frontX = 0.226 - 0.025 * sit - 0.036 * collect + 0.057 * nap + 0.074 * stretch
  const frontY = -0.014 * wag * wriggle + sway + 0.027 * bend
  m.transform = ([x, y, z]) => {
    const u = (x + 0.23) / 0.448
    return place(mix(rearX, frontX, u), y + mix(rearY, frontY, u), z + mix(hips, shoulder, u))
  }
  m.stamp(far ? kit.far : near ? kit.body : kit.smallBody)
  // A short feathered bob moves with the pelvis. On a cushion the
  // tail curls down instead of sticking through the seat back.
  const bob = 0.65 * eager * wag + 0.29 * walk * Math.sin(d.tail - 0.57) - 0.49 * d.fold
  const bc = Math.cos(bob),
    bs = Math.sin(bob)
  const tailLift =
    0.18 * run + 0.32 * eager + 0.12 * roll * walk + 0.14 * stretch - 0.57 * sit - 0.34 * nap - 0.54 * d.fold
  m.transform = ([x, y, z]) =>
    place(rearX - 0.107 + x * bc - y * bs, rearY + x * bs + y * bc, hips + 0.094 + z - x * tailLift)
  m.stamp(near ? kit.bob : kit.smallBob)

  const glance = (1 - nap) * (1 - 0.68 * walk) * d.glance + 0.27 * bend
  const cg = Math.cos(glance),
    sg = Math.sin(glance)
  const lift =
    0.023 +
    0.233 * d.gaze +
    0.044 * Math.sin(1.72 * time) -
    0.183 * walk +
    0.176 * grade -
    0.05 * leap -
    0.081 * stretch +
    0.074 * rub
  const pitch = mix(lift, -0.23, nap) + 0.054 * run * roll + 0.14 * waking - 0.059 * compress
  const cp = Math.cos(pitch),
    sp = Math.sin(pitch)
  const tilt = d.tilt - 0.144 * bend + 0.046 * eager * Math.sin(d.tail * 0.5) + 0.134 * rub * Math.cos(pat * 6)
  const ct = Math.cos(tilt),
    st = Math.sin(tilt)
  const hx =
    frontX +
    0.097 -
    0.052 * sit +
    0.067 * walk +
    0.05 * leap +
    0.119 * nap +
    0.061 * stretch +
    0.028 * rub +
    0.026 * compress
  const hy = frontY + 0.078 * sg
  const hz =
    shoulder +
    0.22 +
    0.058 * sit -
    0.273 * nap -
    0.048 * walk +
    0.021 * leap +
    0.021 * run * load +
    0.008 * eager * wag +
    0.093 * waking -
    0.108 * stretch -
    0.032 * rub
  if (!far) {
    const neckX = (hx - frontX - 0.057) * 2.5
    m.transform = ([x, y, z]) =>
      place(
        frontX + 0.016 + x + z * neckX,
        frontY + y + 0.042 * sg,
        shoulder + 0.047 + z * (1 - 0.46 * nap - 0.13 * walk - 0.29 * stretch) - 0.082 * nap - 0.039 * stretch,
      )
    m.stamp(kit.bib)
    m.transform = ([x, y, z]) =>
      place(
        frontX + 0.023 + x + 0.019 * walk,
        frontY + y + 0.044 * sg,
        shoulder +
          0.099 +
          z * (1 - 0.47 * nap - 0.27 * stretch) -
          0.117 * nap -
          0.047 * walk -
          0.16 * x * walk -
          0.084 * stretch,
      )
    m.stamp(kit.scarf)
  }
  const head = (x: number, y: number, z: number) => {
    const h = z * ct + y * st,
      b = y * ct - z * st,
      a = x * cp - h * sp
    return place(hx + a * cg - b * sg, hy + a * sg + b * cg, hz + x * sp + h * cp)
  }
  m.transform = ([x, y, z]) => head(x, y, z)
  m.stamp(near ? kit.head : kit.smallHead)
  if (!far) {
    const alert = ease((d.interest - 0.2) / 0.83)
    for (const side of [-1, 1]) {
      const tipUp = ease((Math.sin(time * 3.73 + side * 0.55) - 0.78) / 0.22) * (1 - walk) * (1 - nap)
      const flick =
        side * 0.064 +
        alert * 0.128 +
        0.21 * tipUp +
        0.24 * waking -
        0.21 * rub +
        walk * (0.26 * run * Math.sin(cycle - side * 0.45) + 0.12 * pulse)
      const tip = 0.08 + 0.14 * alert - 0.59 * walk - 0.22 * leap + 0.31 * nap
      m.transform = ([x, y, z]) =>
        head(
          -0.039 + x + tip * z,
          side * (0.143 + y + 0.024 * walk + 0.027 * nap),
          0.168 + z + flick * x - 0.029 * nap,
        )
      m.stamp(kit.ear)
    }
    const blink = ease((Math.cos(2.24 * time + 0.4) - 0.982) / 0.018)
    const open = 1 - 0.93 * Math.max(blink, nap * (1 - waking), rub * 0.85)
    m.transform = ([x, y, z]) => head(x, y, 0.033 + (z - 0.033) * open)
    m.stamp(kit.eyes)
    if (near) {
      const pant =
        ease((d.interest - 0.59) * 1.93 + 0.57 * walk) *
        (1 - nap) *
        (1 - 0.64 * leap) *
        (1 - rub * 0.56) *
        (1 - stretch)
      const jaw = pant * (0.056 + 0.009 * Math.sin(time * 10.4))
      m.transform = ([x, y, z]) => head(0.115 + x, y, -0.069 + z - jaw * x * 8)
      m.stamp(kit.jaw)
      if (pant > 0.12) {
        m.transform = ([x, y, z]) => head(0.12 + x * (0.57 + 0.43 * pant), y, -0.077 + z - jaw * x * 4.9)
        m.stamp(kit.tongue)
      }
    }
  }

  // Section zero sits on the joint, section one on the next joint.
  // Only the axis stretches. This keeps feathering off the paws.
  function bone(mesh: Mesh, a: Point, b: Point) {
    const dx = b[0] - a[0],
      dy = b[1] - a[1],
      dz = b[2] - a[2]
    const inv = 1 / Math.max(0.001, Math.hypot(dx, dz))
    m.transform = ([x, y, z]) =>
      place(a[0] + z * dx - x * dz * inv, a[1] + y + z * dy, a[2] + z * dz + x * dx * inv)
    m.stamp(mesh)
  }
  const stair = d === f.daisy && f.pilot.tread
  for (let i = 0; i < 4; i++) {
    const side = i < 2 ? -1 : 1,
      front = i % 2 === 0
    const { x: u, y: v, flex, rise, up, stride } = pawArc(d, pattern, side, front)
    const anchor = d.footfalls?.paws[i]
    // The forelegs gather as the rear pair pushes off. Reach down
    // with one leading forepaw, then bring the back feet underneath.
    const lead = (front ? 1 : -1) * leap
    const reach = lead * (0.34 * (airPhase - 0.5) - 0.052 + side * 0.055)
    const x = mix(anchor ? u + (anchor.dx * c + anchor.dy * s) / size : u, front ? 0.55 : -0.356, stretch) + reach
    const y = anchor ? v + (anchor.dy * c - anchor.dx * s) / size : v
    const tread = stair && stair(d.x + size * (c * x - s * y), d.y + size * (s * x + c * y))
    const floor =
      tread && Math.abs(tread.z - d.z) < 0.48 ? mix((tread.z - d.z) / size, x * grade, ease(up / 0.14)) : x * grade
    const correct = anchor?.lift ? 0.074 * Math.sin(pi * anchor.lift) : 0
    const gather = lead * (0.22 * (0.5 - airPhase) - side * 0.029)
    const z = floor + Math.max(up, correct) + 0.141 * leap + gather + 0.025 * Math.sin(pi * stretch)
    const root: Point = front
      ? [frontX + 0.22 * stride, frontY + side * 0.109, shoulder]
      : [rearX + 0.15 * stride, rearY + side * 0.102, hips]
    if (far) {
      // At distance a single tapered leg includes the paw. Shear it
      // along the limb so the end still sits flat on the contact.
      m.transform = ([u, v, t]) => place(mix(root[0], x, t) + u, mix(root[1], y, t) + v, mix(root[2], z, t))
      m.stamp(kit.smallLeg)
      continue
    }
    const foot: Point = [x, y, z + 0.058]
    const fold = flex * (1 - rise) * 1.63
    if (front) {
      const elbow: Point = [
        mix(root[0], x, 0.54) - 0.023 - 0.096 * fold - 0.048 * nap - 0.132 * stretch - 0.106 * compress,
        side * 0.122,
        root[2] - 0.183 + 0.134 * nap + 0.106 * flex + 0.027 * leap + 0.051 * stretch + 0.039 * compress,
      ]
      const wrist: Point = [
        x - 0.015 - 0.21 * stride + 0.069 * fold - 0.107 * stretch - 0.43 * reach,
        y,
        z + 0.115 + 0.035 * fold - 0.054 * stretch,
      ]
      if (near) {
        bone(kit.upper, root, elbow)
        bone(kit.fore, elbow, wrist)
        bone(kit.wrist, wrist, foot)
      } else {
        bone(kit.smallLeg, root, elbow)
        bone(kit.smallLeg, elbow, foot)
      }
    } else {
      const knee: Point = [
        root[0] + 0.112 + 0.033 * sit + 0.044 * nap + 0.34 * stride + 0.041 * flex + 0.032 * compress,
        side * (0.136 + 0.024 * sit),
        hips - 0.146 + 0.102 * sit + 0.104 * nap + 0.095 * flex + 0.067 * leap + 0.026 * compress,
      ]
      const hock: Point = [
        x - 0.08 - 0.132 * sit - 0.114 * nap - 0.43 * stride - 0.016 * flex,
        y,
        z + 0.149 - 0.087 * sit - 0.08 * nap - 0.039 * flex,
      ]
      bone(near ? kit.thigh : kit.smallThigh, root, knee)
      bone(near ? kit.shin : kit.smallShin, knee, hock)
      bone(near ? kit.wrist : kit.smallLeg, hock, foot)
    }
    const angle = front
      ? -0.95 * fold + (airPhase * 1.75 - 0.94) * leap
      : -0.72 * flex - (0.86 - 0.64 * airPhase) * leap
    const pc = Math.cos(angle),
      ps = Math.sin(angle)
    m.transform = ([u, v, h]) => place(x + u * pc - h * ps, y + v, z + 0.003 + u * ps + h * pc)
    m.stamp(near ? kit.paw : kit.smallPaw)
  }
  m.transform = parent
}
