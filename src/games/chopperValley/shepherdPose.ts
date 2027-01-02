import type { Flight, Point } from './flight.ts'
import type { Mesh } from './geometry.ts'
import { dogBed, dogBedCentre, movedIn } from './home.ts'
import { ease } from './gait.ts'
import { aussieScale, gait, landingTime, limited, pawArc, type DogPose } from './dogMotion.ts'
import { shepherd } from './shepherd.ts'
import { dressed } from './tourists.ts'
import { steeringWheel } from './roadFrame.ts'
import { ballMesh } from './ballPose.ts'

const pi = Math.PI,
  tau = 2 * pi
const mix = (a: number, b: number, t: number) => a + (b - a) * t
let coat: ReturnType<typeof shepherd> | undefined

// The ears turn first. The roll travels through the ruff, the ribs
// and the bob, with the last oscillation running out at the tail.
function shiver(t: number) {
  if (t <= 0 || t >= 0.91) return 0
  return ease(t / 0.155) * ease((0.91 - t) / 0.306) * Math.sin(tau * t * (4.78 - 0.81 * t))
}

function spray(m: Mesh, place: (x: number, y: number, z: number) => Point, t: number) {
  const ink = 0xbde3ea
  for (let i = 0; i < 19; i++) {
    const a = t - 0.163 - i * 0.027
    if (a <= 0 || a > 0.45) continue
    const side = Math.floor(i / 4) % 2 ? -1 : 1
    const along = 0.33 - (0.57 * ((i * 7) % 19)) / 18
    const x = along + a * Math.sin(i * 4.14) * 0.65
    const y = side * (0.13 + a * (1.05 + 0.96 * Math.sin(1.262 * i) ** 2))
    const z = 0.51 + 0.28 * along + (0.54 + 0.94 * Math.cos(i * 0.73) ** 2) * a - (4.905 * a * a) / aussieScale
    if (z < 0.014) continue
    const r = (0.014 + 0.008 * Math.sin(i * 1.13) ** 2) * ease(a / 0.032) * ease(z / 0.19)
    const v = place(x + r, y, z),
      w = place(x - r, y, z),
      left = place(x, y - r, z),
      right = place(x, y + r, z)
    for (const tip of [place(x, y, z + 1.23 * r), place(x, y, z - 1.23 * r)]) {
      for (const p of [v, left, tip, left, w, tip, w, right, tip, right, v, tip]) m.write(...p, ink, 12)
    }
  }
}

export function drawShepherd(m: Mesh, f: Flight, d: DogPose) {
  const kit = (coat ??= shepherd())
  const parent = m.transform
  const c = Math.cos(d.yaw),
    s = Math.sin(d.yaw),
    size = aussieScale
  // Let the cushion compress under her paws without changing the floor
  // used by navigation or the trail she follows out through the bedroom.
  const pad = d === f.pepper && movedIn(f.day) && d.z < .2
    ? dogBed.cushion * ease((dogBed.radius - Math.hypot(d.x - dogBedCentre.x, (d.y - dogBedCentre.y) / dogBed.aspect)) / .28) : 0
  const place = (x: number, y: number, z: number): Point =>
    parent([d.x + size * (c * x - s * y), d.y + size * (s * x + c * y), d.z + pad + size * z])
  const near = m.pixelsPerMetre >= 28
  const far = m.pixelsPerMetre < 13
  const time = f.time
  // Wake head first. Keep the front paws on the mat during the
  // stretch, then gather them under the chest as she sits up.
  const home = f.pepper && f.pepper === d && !f.pepper.awake
  const stretch = home ? ease((time - 0.42) / 0.65) * (1 - ease((time - 1.19) / 0.7)) : 0
  const waking = home ? ease((time - 0.14) / 0.42) * (1 - ease((time - 0.56) / 0.38)) : 0
  const pat = d === f.pepper ? f.pepper.pet : 0
  const hello = d === f.pepper && f.pepper.hello?.phase === 'bound' ? f.pepper.hello : undefined
  const hop = hello?.up ?? 0
  const spring = hello ? Math.max(0, 1 - ((hello.age - .335) / .203) ** 2) : 0
  const squat = hello ? Math.sin(pi * ease(hello.age / .145)) + .63 * Math.sin(pi * ease((hello.age - .63) / .14)) : 0
  const ball = f.ball
  const mouth = ball?.place === 'mouth'
  const shake = d === f.pepper ? f.pepper.shake : 0
  const brace = shake ? ease(shake / 0.14) * ease((1.09 - shake) / 0.26) : 0
  const headRoll = shiver(shake - 0.057)
  const shoulderRoll = shiver(shake - 0.107)
  const rumpRoll = shiver(shake - 0.192)
  const paddle = d.paddle ?? 0,
    stroke = tau * time * 2.12
  const biteWeight = ease((ball?.chase?.scoop ?? 0) / 0.18) + ease((ball?.lift ?? 0) / 0.21)
  const scoop = Math.max(biteWeight, d.sniff ?? 0) * (1 - 0.62 * paddle)
  const rub = ease((pat - 0.78) / 0.36) * (1 - ease((pat - 1.99) / 0.61))
  const nap = d.nap * (1 - stretch),
    sit = d.sit * (1 - nap) * (1 - stretch)
  const { leap, grade } = d
  const jump = d === f.pepper && f.pepper.jump
  const airPhase = jump ? jump.time / jump.duration : (d.airPhase ?? 0.5)
  const off = d === f.pepper && !jump && f.pepper.trail[1]?.arc && f.pepper.trail[0]
  const gather =
    off && d.speed > 1 ? Math.sin(pi * ease(Math.hypot(off.x - d.x, off.y - d.y) / (0.165 * d.speed))) : 0
  // The leading forepaw catches her first. The hocks fold a few frames
  // later as the shoulders start to rise. Keep the planted pads in place
  // and take this motion out of the gallop until her weight is through.
  const pattern = gait(d)
  const { walk, trot, run } = pattern
  const landing = d.landing ?? (1 - (d.footfalls?.spring ?? 0) / landingTime)
  const weightThrough = 1 - .27 * walk * run
  const fore = ease(landing / .24) * ease((.81 - landing) / .57) * weightThrough
  const rear = ease((landing - .12) / .34) * ease((1 - landing) / .54) * weightThrough
  const compress = (d.gather ?? 0) + fore
  const flexBack = (d.gather ?? 0) + rear
  const bend = d.footfalls?.turn ?? 0
  const phase = (d.stride + 0.1935 * run) % 1,
    cycle = phase * tau
  const roll = Math.sin(cycle),
    swing = Math.cos(cycle + 0.28)
  // A diagonal trot has two soft contacts per cycle. At a gallop
  // the forefeet take weight first, followed by the hind pair.
  const pulse = -Math.sin(2 * cycle - 0.77)
  const recover = 1 - .8 * Math.max(fore, rear)
  const load = Math.sin(cycle + 1.02) * recover
  const bounce = walk * (1 - run) * (0.013 + 0.017 * trot) * pulse * recover
  const collect = walk * run * roll
  const eager = ease((d.interest - 0.33) / 0.95) * (1 - nap) * (1 - d.fold) * (1 - brace)
  const wag = Math.sin(d.tail)
  const wriggle = eager * (1 - walk) * (0.94 - 0.55 * sit)
  const sway = walk * (1 - run) * 0.019 * swing
  const weight = Math.sin(time * 2.79) * 0.006 * (1 - walk)
  // Gather the haunches underneath her, then bring the chest upright.
  // The back feet stay on the cushion as she reaches over the dash.
  const wheel = d.atWheel ?? 0
  const hips =
    0.435 + 0.102 * wheel + .09 * hop + .17 * spring - .085 * squat -
    0.031 * brace -
    0.228 * sit -
    0.242 * nap +
    bounce +
    0.063 * run * load -
    0.225 * grade +
    0.042 * stretch -
    0.042 * flexBack - .062 * rear -
    0.094 * gather -
    paddle * (0.027 + 0.016 * Math.sin(stroke * 2))
  const shoulder =
    0.455 + 0.307 * wheel + .596 * hop - .074 * squat -
    0.063 * brace +
    0.018 * shoulderRoll ** 2 -
    0.012 * sit -
    0.229 * nap +
    bounce -
    0.053 * run * load +
    0.219 * grade +
    weight -
    0.201 * stretch -
    0.097 * compress - .032 * fore -
    0.037 * gather -
    0.139 * scoop +
    paddle * (0.031 + 0.019 * Math.sin(stroke * 2 - 0.4))
  const rearX = -0.23 + 0.294 * wheel + .192 * hop - 0.018 * sit + 0.068 * collect + 0.057 * nap - 0.062 * stretch
  const rearY = 0.076 * wag * wriggle - sway - 0.052 * bend - 0.059 * rumpRoll
  const frontX = 0.226 + 0.077 * wheel + .047 * hop - 0.025 * sit - 0.036 * collect + 0.057 * nap + 0.074 * stretch
  const frontY =
    -0.014 * wag * wriggle + sway + 0.027 * bend + paddle * 0.038 * Math.cos(stroke) - 0.081 * shoulderRoll
  const barrel = 0.227 * shoulderRoll + 0.096 * rumpRoll,
    cr = Math.cos(barrel),
    sr = Math.sin(barrel)
  m.transform = ([x, y, z]) => {
    const u = (x + 0.23) / 0.448
    return place(
      mix(rearX, frontX, u) - z * (.53 * wheel + .69 * hop),
      y * cr - z * sr + mix(rearY, frontY, u),
      z * cr * (1 - 0.15 * wheel - .28 * hop) + y * sr + mix(hips, shoulder, u),
    )
  }
  m.stamp(far ? kit.far : near ? kit.body : kit.smallBody)
  // A short feathered bob moves with the pelvis. On a cushion the
  // tail curls down instead of sticking through the seat back.
  const bob =
    0.65 * eager * wag + 0.29 * walk * Math.sin(d.tail - 0.57) - 0.49 * d.fold + 0.79 * shiver(shake - 0.226)
  const bc = Math.cos(bob),
    bs = Math.sin(bob)
  const tailLift =
    0.18 * run + 0.32 * eager + 0.12 * roll * walk + 0.14 * stretch - 0.57 * sit - 0.34 * nap - 0.54 * d.fold
  m.transform = ([x, y, z]) =>
    place(rearX - 0.107 + x * bc - y * bs, rearY + x * bs + y * bc, hips + 0.094 + z - x * tailLift)
  m.stamp(near ? kit.bob : kit.smallBob)

  const glance = (1 - nap) * (1 - 0.68 * walk) * d.glance + 0.27 * bend - 0.34 * headRoll
  const cg = Math.cos(glance),
    sg = Math.sin(glance)
  const lift =
    0.023 + .47 * hop +
    0.233 * d.gaze +
    0.044 * Math.sin(1.72 * time) -
    0.183 * walk +
    0.176 * grade -
    0.05 * leap -
    0.081 * stretch +
    0.074 * rub
  const upright = mix(lift, -0.23, nap) + 0.054 * run * roll + 0.14 * waking - 0.059 * compress
  const pitch =
    mix(mix(upright, 0.081 + 0.022 * Math.sin(2 * stroke - 0.9), paddle), -0.65 + 0.64 * grade, scoop) -
    0.17 * brace +
    0.079 * headRoll ** 2
  const cp = Math.cos(pitch),
    sp = Math.sin(pitch)
  const tilt =
    d.tilt -
    0.144 * bend +
    0.046 * eager * Math.sin(d.tail * 0.5) +
    0.134 * rub * Math.cos(pat * 6) +
    0.89 * headRoll
  const ct = Math.cos(tilt),
    st = Math.sin(tilt)
  let hx =
    frontX +
    0.097 - .054 * hop -
    0.052 * sit +
    0.067 * walk +
    0.05 * leap +
    0.119 * nap +
    0.061 * stretch +
    0.028 * rub +
    0.026 * compress +
    0.051 * scoop
  let hy = frontY + 0.078 * sg - 0.062 * headRoll
  let hz =
    shoulder +
    0.22 + .029 * hop +
    0.058 * sit -
    0.273 * nap -
    0.048 * walk +
    0.021 * leap +
    0.021 * run * load +
    0.008 * eager * wag +
    0.093 * waking -
    0.108 * stretch -
    0.032 * rub -
    0.172 * scoop -
    0.052 * brace
  // Finish the last few centimetres with the neck, including the
  // current turn, instead of snapping the rolling ball to the jaw.
  const bite = 0.284,
    lip = -0.132
  if (ball && scoop) {
    const x = (ball.x - d.x) / size,
      y = (ball.y - d.y) / size
    const a = bite * cp - lip * ct * sp,
      b = -lip * st
    hx += biteWeight * limited(x * c + y * s - (hx + a * cg - b * sg), 0.159)
    hy += biteWeight * limited(y * c - x * s - (hy + a * sg + b * cg), 0.144)
    hz += biteWeight * limited((ball.z - d.z) / size - (hz + bite * sp + lip * ct * cp), 0.17)
  }
  if (!far) {
    // The ruff follows the chin at the top and trails over the shoulders.
    const neckX = (hx - frontX - 0.057) * 2.5
    const flutter = 0.045 * walk * pulse + 0.12 * shoulderRoll
    const neck = ([x, y, z]: Point) =>
      place(
        frontX + 0.016 + x + z * neckX,
        frontY + y * cr - z * sr + (0.022 + 0.26 * z) * sg + (0.16 - z) * flutter,
        shoulder +
          0.047 +
          y * sr +
          z * cr * (1 - 0.46 * nap - 0.13 * walk - 0.29 * stretch - 0.28 * scoop) -
          0.082 * nap -
          0.039 * stretch,
      )
    const scarf = dressed(f.day)
    m.transform = neck
    m.stamp(kit.bib)
    if (near) {
      // The scarf gathers the long hair underneath the fabric.
      if (scarf) m.transform = ([x, y, z]) => neck([0.84 * x, 0.86 * y, z])
      m.stamp(kit.ruff)
    }
    m.transform = ([x, y, z]) => neck([x, y, z + 0.051])
    m.stamp(scarf ? kit.scarf : kit.collar)
    if (f.day?.shift?.ceremony && !f.day.shift.alarm && f.day.jobs.some(j => j.id === 'flowers' && j.paid))
      m.stamp(kit.dandelion)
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
      const flap = 0.79 * (shiver(shake - 0.102) - headRoll)
      m.transform = ([x, y, z]) =>
        head(
          -0.039 + x + tip * z,
          side * (0.12 + y * Math.cos(flap) + 0.024 * walk + 0.027 * nap) - z * Math.sin(flap),
          0.155 + z * Math.cos(flap) + side * y * Math.sin(flap) + flick * x - 0.029 * nap,
        )
      m.stamp(kit.ear)
    }
    const blink = ease((Math.cos(2.24 * time + 0.4) - 0.982) / 0.018)
    const open = 1 - 0.93 * Math.max(blink, nap * (1 - waking), rub * 0.85, brace)
    m.transform = ([x, y, z]) => head(x, y, 0.067 + z * open)
    // Keep the dark outline alone at a distance or when the lids meet.
    m.stamp(near && open > 0.15 ? kit.eyes : kit.smallEyes)
    if (near) {
      const pant =
        ease((d.interest - 0.59) * 1.93 + 0.57 * walk) *
        (1 - nap) *
        (1 - 0.64 * leap) *
        (1 - rub * 0.56) *
        (1 - stretch)
      const jaw = mouth ? 0.099 : Math.max(0.092 * scoop, pant * (0.056 + 0.009 * Math.sin(time * 10.4)))
      m.transform = ([x, y, z]) => head(0.115 + x, y, -0.069 + z - jaw * x * 8)
      m.stamp(kit.jaw)
      if (!mouth && !scoop && pant > 0.12) {
        // Keep the bend past the chin even when only the tip is showing.
        m.transform = ([x, y, z]) =>
          head(mix(0.212, x, 0.48 + 0.52 * pant), y * (0.58 + 0.42 * pant), -0.083 - 0.44 * jaw + z * pant)
        m.stamp(kit.tongue)
      }
    }
  }

  if (mouth) {
    m.transform = ([x, y, z]) => head(bite + x / size, y / size, lip + z / size)
    m.stamp(ballMesh())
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
  const stair = d === f.pepper && f.pilot.tread
  for (let i = 0; i < 4; i++) {
    const side = i < 2 ? -1 : 1,
      front = i % 2 === 0
    const { x: u, y: v, flex, rise, up, stride, track } = pawArc(d, pattern, side, front)
    const anchor = d.footfalls?.paws[i]
    // The forelegs gather as the rear pair pushes off. Reach down
    // with one leading forepaw, then bring the back feet underneath.
    const lead = (front ? 1 : -1) * leap
    const reach = lead * (0.34 * (airPhase - 0.5) - 0.052 + side * 0.055)
    // Short alternating sweeps keep both front paws under the
    // surface. The opposite hind paw kicks back as each one reaches.
    const sweep = stroke + (front ? 0 : pi - 0.44)
    const stepX =
      mix(anchor ? u + (anchor.dx * c + anchor.dy * s) / size : u, front ? 0.55 : -0.356, stretch) + reach
    let x = mix(stepX, (front ? 0.311 : -0.367) + side * 0.16 * Math.sin(sweep), paddle)
    let y = (anchor ? v + (anchor.dy * c - anchor.dx * s) / size : v) + side * 0.046 * paddle
    const tread = stair && stair(d.x + size * (c * x - s * y), d.y + size * (s * x + c * y))
    const floor =
      tread && Math.abs(tread.z - d.z) < 0.48 ? mix((tread.z - d.z) / size, x * grade, ease(up / 0.14)) : x * grade
    const correct = anchor?.lift ? 0.074 * Math.sin(pi * anchor.lift) : 0
    const gather = lead * (0.22 * (0.5 - airPhase) - side * 0.029)
    let z = mix(
      floor + Math.max(up, correct) + 0.141 * leap + gather + 0.025 * Math.sin(pi * stretch),
      0.121 + 0.068 * side * Math.cos(sweep),
      paddle,
    )
    if (hello) {
      // The front pair lands against the guest's thigh, one pad just
      // after the other. The back feet kick up and land under the hips.
      const tap = ease((hello.age - .16 - side * .024) / .16) * ease((.67 - hello.age) / .17)
      const touch = front ? tap : hop
      x = mix(x, front ? hello.reach / size : -.152 + .057 * side, touch)
      y = mix(y, side * (front ? .119 : .142), touch)
      z = front ? mix(z, .976 + .061 * side * Math.cos(hello.age * 21), hop) : z + (.248 + .041 * side) * spring
    }
    // Lift one paw just ahead of the other. Clear the near edge of the
    // rim before settling the pads at ten and two in the cab's frame.
    const grip = front ? ease((wheel - (side > 0 ? 0.12 : 0)) / 0.88) : 0
    if (grip) {
      const rim = steeringWheel(side > 0 ? pi / 3 : 2 * pi / 3)
      x = mix(x, (rim[0] - d.x - 0.018) / size, grip) - 0.091 * Math.sin(pi * grip)
      y = mix(y, (rim[1] - d.y) / size, grip)
      z = mix(z, (rim[2] - d.z + 0.01) / size, grip) + 0.14 * Math.sin(pi * grip)
    }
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
    // A paw already swinging through is carrying no weight.
    const press = (front ? compress : flexBack) * (1 - flex)
    if (front) {
      const elbow: Point = [
        mix(root[0], x, 0.54) - 0.023 - 0.096 * fold - 0.048 * nap - 0.132 * stretch - 0.106 * press,
        side * (0.122 + .75 * track),
        root[2] - 0.183 + 0.134 * nap + 0.106 * flex + 0.027 * leap + 0.051 * stretch + 0.039 * press,
      ]
      const wrist: Point = [
        x - 0.015 - 0.21 * stride + 0.069 * fold - 0.107 * stretch - 0.43 * reach - .031 * fore,
        y,
        z + 0.115 + 0.035 * fold - 0.054 * stretch - .026 * fore,
      ]
      if (hop) {
        elbow[0] -= .052 * hop
        elbow[2] += .084 * hop
        wrist[0] -= .092 * hop
        wrist[2] -= .092 * hop
      }
      if (grip) {
        elbow[0] -= 0.044 * grip
        elbow[2] += 0.124 * grip
        wrist[0] -= 0.061 * grip
        wrist[2] -= 0.058 * grip
      }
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
        root[0] + 0.112 - 0.094 * wheel + 0.033 * sit + 0.044 * nap + 0.34 * stride + 0.041 * flex + 0.05 * press,
        side * (0.136 + 0.024 * sit + .75 * track),
        hips - 0.146 + 0.102 * sit + 0.104 * nap + 0.095 * flex + 0.067 * leap + 0.046 * press,
      ]
      const hock: Point = [
        x - 0.08 + 0.161 * wheel - 0.132 * sit - 0.114 * nap - 0.43 * stride - 0.016 * flex - .042 * rear,
        y,
        z + 0.149 - 0.087 * sit - 0.08 * nap - 0.039 * flex - .04 * rear,
      ]
      bone(near ? kit.thigh : kit.smallThigh, root, knee)
      bone(near ? kit.shin : kit.smallShin, knee, hock)
      bone(near ? kit.wrist : kit.smallLeg, hock, foot)
    }
    const angle = front
      ? .95 * hop - 0.49 * grip - 0.95 * fold + (airPhase * 1.75 - 0.94) * leap
      : -0.72 * flex - (0.86 - 0.64 * airPhase) * leap
    const pc = Math.cos(angle),
      ps = Math.sin(angle)
    m.transform = ([u, v, h]) => place(x + u * pc - h * ps, y + v, z + 0.003 + u * ps + h * pc)
    m.stamp(near ? kit.paw : kit.smallPaw)
  }
  if (shake && near) spray(m, place, shake)
  m.transform = parent
}
