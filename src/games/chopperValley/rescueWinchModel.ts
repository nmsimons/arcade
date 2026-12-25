import { basis } from './aircraft.ts'
import { tread } from './boarding.ts'
import { chimney } from './chimney.ts'
import type { carryPose } from './carryPose.ts'
import type { BoardingPose } from './crew.ts'
import type { Flight, Point } from './flight.ts'
import { shell } from './forms.ts'
import { ease } from './gait.ts'
import type { LiveMesh } from './geometry.ts'
import { capturePose, mixFoot, transferPose } from './poseTransfer.ts'
import { crossingTime } from './pilot.ts'
import { beltEye, hanging, hold } from './rappel.ts'
import { collarFit, embrace, fitTime, liftEye, lineTension, loadDelay, winchStandOff, type RescueWinch } from './rescueWinch.ts'

type Patient = ReturnType<typeof carryPose>
const mix = (a: number, b: number, t: number) => a + (b - a) * t

export function suspendedPose(f: Flight, h: RescueWinch): BoardingPose {
  const p = f.pilot
  const load = ease((p.z - h.site.z) / .79) * ease((f.z - p.z) / 1.22)
  // Feet trail the actual swing. The boots swing forward on braking,
  // then the damped harness settles to rest.
  const c = Math.cos(p.yaw), s = Math.sin(p.yaw)
  const vx = h.swing?.vx ?? 0, vy = h.swing?.vy ?? 0
  const lateral = load * Math.tanh((vy * c - vx * s) * 2.6)
  const swing = load * Math.tanh(4 * p.travel.swing - 1.9 * (vx * c + vy * s))
  return {
    hips: .96 - .052 * load, hipX: -.026 * load, duck: -.06 * load, reach: 0,
    roll: .057 * lateral,
    foot: side => ({
      x: .07 * side - .19 * load + .094 * swing,
      y: side * (.148 + load * .115) - .065 * lateral,
      yaw: side * .17, pitch: -.32 * load + .12 * swing,
      clearance: (.081 - .03 * side) * load + .032 * swing,
    }),
  }
}

// Rotate out of the cross-body carry. Bring the knees down clear of the
// pilot's thigh before the chests meet. The pilot holds low around the
// back. The patient's free arms reach over the shoulders, heads offset.
function holdClose(f: Flight, h: RescueWinch, pilot: BoardingPose, patient: Patient) {
  const t = embrace(h)
  if (t <= 0) return
  const p = f.pilot
  const load = ease((p.z - h.site.z) / .79)
  const rise = lineTension(h)
  const sway = pilot.roll ?? 0
  const feet = pilot.foot!
  const injured = f.carry!.person.injury!
  const strong: BoardingPose = {
    hips: .924 - .014 * load, hipX: -.021, shift: .025, reach: 0,
    look: -.078 + .143 * load, glance: .42, duck: .048, roll: -.136 + sway,
    elbowDown: .61, kneeOut: .86, foot: feet,
    elbowPole: side => [.13, side * 1.4, -.58],
    hand: side => [.568, -.054 + side * .161, 1.121 + .046 * side - .03 * load],
    grip: side => ({ axis: [-1, -.32 * side, 0], amount: 1, support: true }),
  }
  const arms: BoardingPose = {
    hips: .885 + .056 * rise, hipX: 0, duck: injured.kind === 'head' ? -.18 : .016,
    roll: -.116 - sway, shift: 0, reach: 0, glance: .56, look: -.15,
    elbowOut: .31, elbowPole: side => [.02, side * 1.27, .43],
    hand: side => [.511, -.133 + side * .142, 1.425 + side * .025 - .05 * load],
    grip: side => ({ axis: [-1, -.3 * side, -.1], amount: 1, support: true }),
    kneeOut: .084,
    foot: side => {
      const hurt = injured.kind === 'leg' && injured.side === side
      return {
        x: (hurt ? -.076 : -.232) - .068 * load - .19 * p.travel.swing,
        y: .108 * side, yaw: side * .18,
        pitch: -(hurt ? .21 : .33) * rise,
        clearance: hurt ? .096 - .074 * load : .016 + .128 * rise,
      }
    },
  }
  const u = ease(t), arc = Math.sin(Math.PI * u)
  const x = .421 + .144 * arc, y = -.068
  const c = Math.cos(p.yaw), s = Math.sin(p.yaw)
  const a = capturePose(pilot, 1)
  Object.assign(pilot, transferPose(a, strong, t))
  // The far arm keeps supporting the patient. Bring the nearer glove
  // to the snap, lift it by the webbing, then wrap the arm back round.
  const time = fitTime(h)
  const grip = ease((time - .56) / .38) * (1 - ease((time - 1.48) / .39))
  if (grip && h.caught) {
    const hand = pilot.hand!, eye = liftEye(h)
    const side = h.caught.side
    const around = .19 * Math.sin(Math.PI * grip) * side
    pilot.hand = d => {
      const point = hand(d)
      if (d !== side) return point
      return [mix(point[0], eye[0], grip), mix(point[1], eye[1], grip) + around,
        mix(point[2], eye[2] - .035, grip)]
    }
  }
  const b = capturePose(patient.pose, 1)
  patient.pose = transferPose(b, arms, t)
  const shoes = patient.pose.foot!
  patient.pose.foot = side => {
    const boot = shoes(side)
    return { ...boot, x: boot.x - .143 * arc, clearance: boot.clearance + .162 * arc }
  }
  patient.position[0] = mix(patient.position[0], p.x + x * c - y * s, u)
  patient.position[1] = mix(patient.position[1], p.y + x * s + y * c, u)
  patient.yaw += u * Math.PI / 2
}

// Plant a boot before parting. Once the collar comes off, the normal
// cross-body carry feeds straight into the existing rear-seat transfer.
export function fitCollar(f: Flight, h: RescueWinch, pose: BoardingPose, patient: Patient) {
  holdClose(f, h, pose, patient)
  if (h.phase !== 'board') return
  const door = h.site.side
  const foot = pose.foot!
  const brace = ease(h.time / .34)
  const reach = winchStandOff(h) - tread.across
  pose.hipX = (pose.hipX ?? 0) + .075 * brace
  pose.foot = side => {
    const boot = foot(side)
    if (side !== door) return boot
    const planted = mixFoot(boot, { x: reach, y: side * .13, yaw: 0, pitch: 0, clearance: tread.height }, brace)
    planted.clearance += .14 * Math.sin(Math.PI * brace)
    return planted
  }
  const time = h.time - loadDelay
  if (time > 1.41) {
    const end = hanging(f.pilot)
    end.hand = side => hold(0, side, door)
    Object.assign(pose, transferPose(capturePose(pose, .55, 1.41), end, time))
  }
}

const pad = 0xff7926, tape = 0xffda47, web = 0x34444c, buckle = 0xb2c5bf
function frame([a, b, d]: Point, yaw: number) {
  const c = Math.cos(yaw), s = Math.sin(yaw)
  return ([x, y, z]: Point): Point => [a + x * c - y * s, b + y * c + x * s, d + z]
}

// The two heads rest on opposite shoulders. The webbing meets at the
// other two shoulders, then rises clear of both helmets to one snap.
function tandemHarness(
  m: LiveMesh, local: (p: Point) => Point, pilot: BoardingPose, eye: Point,
  ring: (side: number) => Point, fit: number, tension: number,
) {
  if (!fit) return
  const hips = pilot.hips ?? .92
  const hipX = pilot.hipX ?? 0, y = pilot.shift ?? 0
  for (const side of [-1, 1]) {
    const hip = local([hipX + .05, y + side * .18, hips + .084])
    const back = local([hipX - .14, y + side * .16, hips - .033])
    const shoulder = local([hipX + .105, y + side * .222, hips + .352])
    m.tube(hip, back, .039 * fit, pad, 6)
    m.tube(hip, shoulder, .034 * fit, web, 5)
    const tab = ring(side)
    const strap = shoulder.map((v, k) => mix(v, tab[k], fit)) as Point
    m.tube(shoulder, strap, .029 * fit, web, 5)
    m.tube(strap, [strap[0], strap[1], strap[2] + .042 * fit], .036 * fit, buckle, 6)
    if (tension > 0) {
      const end = tab.map((v, k) => mix(v, eye[k], tension)) as Point
      m.tube(tab, end, .023 * fit, tape, 6)
    }
  }
}

// Two padded wings unroll from beneath the pack around the hips.
// Their webbing meets the snap last, after the brake hand comes in.
function waistBelt(m: LiveMesh, local: (p: Point) => Point, pose: BoardingPose, eye: Point, progress: number) {
  const wrap = ease(progress / .76)
  if (!wrap) return
  const join = ease((progress - .53) / .39)
  const size = ease(progress / .28)
  const hips = pose.hips ?? pose.gait?.height ?? .967
  const front = pose.hipX ?? 0, shift = pose.shift ?? pose.gait?.shift ?? 0
  const rings: Point[][] = []
  for (let i = -8; i <= 8; i++) {
    const angle = 2.33 * wrap * i / 8
    const c = Math.cos(angle), s = Math.sin(angle)
    const h = hips + .031 - c * .052
    const at = (depth: number, height: number) => local([
      front - (.177 + depth * size) * c,
      shift + (.221 + depth * size) * s, h + height * size,
    ])
    rings.push([at(-.023, -.051), at(.023, -.051), at(.023, .026), at(.023, .051), at(-.023, .051)])
  }
  shell(m, rings, (band, face) => {
    const i = Math.min(band, 15 - band)
    return i === 0 ? web : i === 2 ? 0xffedaa : face === 2 ? tape : pad
  })
  if (!join) return
  for (const i of [0, 16]) {
    const start = rings[i][2]
    const end = start.map((v, j) => mix(v, eye[j], join)) as Point
    m.tube(start, end, .029 * join, web, 5)
    m.tube(rings[i][1], start, .032 * join, buckle, 6)
  }
  const lock = ease((progress - .76) / .22)
  if (lock) {
    const [x, y, z] = eye
    m.tube([x, y, z - .055 * lock], [x, y, z + .041 * lock], .057 * lock, pad, 7)
    m.tube([x, y, z - .022 * lock], [x, y, z + .014 * lock], .062 * lock, buckle, 7)
  }
}

export function drawPilotHarness(m: LiveMesh, f: Flight, pose: BoardingPose, crossing?: (p: Point) => Point) {
  const p = f.pilot, t = p.travel
  const line = p.rappel ?? f.mine.hoist
  if (!line || f.carry?.winch || line.docked === 'glove') return
  const local = crossing ?? frame([p.x, p.y, p.z], p.yaw)
  const path = line.guides?.path
  let fit: number
  if (crossing) {
    // Follow the moving hips all the way onto the skid, then unfasten.
    fit = line.docked ? 1 - p.clock / .45 : (p.mode === 'entering' ? crossingTime - p.clock : p.clock) - 1.46
  } else if (t.mode === 'rappel') {
    fit = line.fastening ?? (t.transfer ? t.time / .22 : 1)
  } else if (t.transfer?.support === 'line') {
    fit = line.fastening ?? 1 - t.time / t.transfer.duration
  } else return
  if (fit <= 0) return
  let eye = local(beltEye(pose))
  if (path && path.length >= 4 && t.fromAir) {
    // On descent the line continues through the brake. Tie in at the
    // actual bend between the gloves, even in a swing or flying catch.
    const [x, y, z] = basis(f.yaw, f.pitch, f.roll)(...path[path.length - 2])
    eye = [f.x + x, f.y + y, f.z + 1.45 + z]
    if (f.mine.inside) {
      eye[0] += chimney.inside.x - chimney.x
      eye[1] += chimney.inside.y - chimney.y
    }
  }
  const transform = m.transform, material = m.material
  m.material = 26
  m.transform = v => v
  waistBelt(m, local, pose, eye, fit)
  m.transform = transform
  m.material = material
}

// A padded horseshoe wraps around the back and under the arms.
// Short sewn tabs and the pilot's harness meet the *same* end fitting.
// Everything below that fitting moves with the two bodies.
export function drawRescueCollar(m: LiveMesh, f: Flight, h: RescueWinch, pilot: BoardingPose, patient: Patient) {
  const fit = collarFit(h)
  const support = h.phase === 'board' ? 1 - ease((h.time - loadDelay - 1.48) / .42) : ease((fitTime(h) - 1.15) / .43)
  const tension = h.phase === 'board' ? 1 - ease((h.time - loadDelay - 1.25) / .27) : ease((fitTime(h) - 1.72) / .24)
  if (!fit && !support) return
  const p = f.pilot
  const transform = m.transform, material = m.material
  const local = frame([p.x, p.y, p.z], p.yaw)
  const body = frame(patient.position, patient.yaw)
  const eye = local(liftEye(h))
  // When the pilot plants a boot, slide the junctions back to either
  // shoulder before turning the patient into the doorway.
  const part = h.phase === 'board' ? ease((h.time - .36) / .36) : 0
  const ring = (side: number) => local([
    mix(.2 + side * .26, (pilot.hipX ?? 0) + .115 + side * .105, part),
    mix(-.035 + side * .317, (pilot.shift ?? 0) + side * .43, part) + side * .056 * Math.sin(part * Math.PI),
    mix(1.398, (pilot.hips ?? .92) + .504, part),
  ])
  m.material = 26
  m.transform = v => v
  if (fit > 0) {
    const pack = f.carry!.person.outfit === 'hiker'
    const z = (patient.pose.hips ?? .9) + .278
    const rings: Point[][] = []
    const size = Math.sqrt(fit)
    for (let i = -10; i <= 10; i++) {
      const a = i * .234 * fit, c = Math.cos(a), s = Math.sin(a)
      const x = .045 - .218 * c - (pack ? .155 * Math.max(0, c) : 0)
      const y = .223 * s + .027
      const rise = z + .067 * (1 - c)
      const ring: Point[] = []
      for (let j = 0; j < 8; j++) {
        const t = j * Math.PI / 4
        const r = .05 * Math.cos(t) * size
        ring.push(body([x - r * c, y + r * s, rise + .084 * Math.sin(t) * size]))
      }
      rings.push(ring)
    }
    shell(m, rings, (i, j) => {
      const band = Math.min(i, 19 - i)
      if (band === 0 || band === 7) return web
      if (band === 3 || band === 8) return 0xffedaa
      return j < 4 ? tape : pad
    })
    const join = fit * ease((fitTime(h) - .92) / .26)
    if (join > 0) {
      for (const i of [0, 20]) {
        const start = rings[i][2]
        const tab = ring(i ? -1 : 1)
        const end = start.map((v, k) => mix(v, tab[k], join)) as Point
        m.tube(start, end, .023 * size, tape, 5)
        m.tube(start, rings[i][0], .036 * size, buckle, 6)
      }
    }
  }
  tandemHarness(m, local, pilot, eye, ring, support, tension)
  m.transform = transform
  m.material = material
}
