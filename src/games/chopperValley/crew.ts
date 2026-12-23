import { partnerPose } from './rescueRope.ts'
import { millFor, signalling } from './millStation.ts'
import { sawyer } from './millScene.ts'
import { drawDog } from './dogs.ts'
import { surprise } from './pepperCompany.ts'
import { restingPose } from './carryPose.ts'
import { drawProp, workingPose, type HandProp } from './chores.ts'
import { drawBallHand, drawBallTray, looseBall } from './ballPose.ts'
import { ballTray } from './ball.ts'
import { drawRipples } from './swim.ts'
import { waterLevel } from './lake.ts'
import type { Cord } from './cord.ts'
import { gymRopes, hangingLines, swingLine } from './swing.ts'
import { pads, signalMast, type ContactPlane } from './valley.ts'
import type { View } from './view.ts'
import { exposedLot } from './region.ts'
import { inFrame, localScale } from './visibility.ts'
import type { Outfit } from './staff.ts'
import { ladderFrame, rope, type Line } from './access.ts'
// Use L.A.B.'s three-dimensional two-bone solver directly. Work in metres,
// with the profile plane along the walk and the third axis across the body.
import { limbOnBend, limbReach } from '../jumping/limbPose.ts'
import type { Point, Flight } from './flight.ts'
import { LiveMesh, Mesh, padInset, padPaint } from './geometry.ts'
import { lastSeen } from './rescue.ts'
import { form, panels } from './forms.ts'
import { counterApron, portrait } from './portraits.ts'
import { flightSuit } from './flightSuit.ts'
import { pilotPose } from './footwork.ts'
import type { Injury } from './injury.ts'
import { pilotId } from './pilot.ts'
import { ankleHeight, bentKnee, ease, patrol, plant, spineFrame } from './gait.ts'

const navy = 0x233745,
  sole = 0x2b2424,
  tape = 0xfff3bd
const uniforms = new Map<number, ReturnType<typeof uniform>>()

// Dressings follow the solved bone, independently of the cached outfit.
// The contrasting edge stays visible against light sleeves and dark boots.
const gauze = 0xfff9e6, seam = 0xb5cece, binding = 0x18798a
const wraps = new Map<string, Mesh>()
function dressing(kind: 'leg' | 'arm') {
  let mesh = wraps.get(kind)
  if (mesh) return mesh
  mesh = new Mesh()
  mesh.material = 26
  const leg = kind === 'leg'
  const start = leg ? 0.38 : 0.03
  const radius = leg ? 0.098 : 0.091
  form(mesh, [
    [0, 0, start, radius, radius],
    [0, 0, start + 0.08, radius, radius],
    [0, 0, 0.71, radius - 0.006, radius - 0.006],
    [0, 0, 0.76, radius - 0.004, radius - 0.004],
    [0, 0, 0.96, radius - 0.012, radius - 0.012],
  ], [binding, gauze, seam, gauze], 8)
  wraps.set(kind, mesh)
  return mesh
}

// Limb meshes run from 0 to 1. Only the local frames change on a step.
function uniform(jacket: number, i: number, far: boolean, outfit: Outfit, bandaged: boolean, hurt: boolean) {
  class Clothing extends Mesh {
    override material = 26
  }
  const skin = [0xe09b64, 0x99502d, 0xc97c48, 0xf1ac70][i % 4]
  if (i === pilotId + 60) return flightSuit(Clothing)
  const crew = outfit === 'crew'
  const medic = outfit === 'medic'
  const ranch = outfit === 'ranch'
  const hiker = outfit === 'hiker'
  const hair = [0x583923, 0x392922, 0x6e3e26, 0x47332c][i % 4]
  const lid = i % 3 === 0 || i === 10 ? 0xfff5d8 : 0xffba28
  const vest = new Clothing(),
    head = new Clothing(),
    boot = new Clothing()
  const trousers = ranch ? 0x37586a : hiker ? 0x675c47 : i % 3 === 0 ? 0x384955 : navy
  form(
    vest,
    [
      [0, 0, -0.083, 0.118, 0.156],
      [0, 0, 0.034, 0.146, 0.192],
      [0.006, 0, 0.088, 0.142, 0.183],
      [0.009, 0, 0.148, 0.148, 0.187],
      [0.012, 0, 0.204, 0.147, 0.19],
      [0.022, 0, 0.395, 0.16, 0.231],
      [0.013, 0, 0.49, 0.127, 0.23],
      [0.013, 0, 0.535, 0.084, 0.124],
    ],
    [
      trousers,
      sole,
      jacket,
      crew || medic ? tape : jacket,
      jacket,
      hiker ? navy : jacket,
      medic ? tape : jacket,
    ],
    far ? 4 : 7,
  )
  // Use a single recognition cue on each silhouette. The same baked
  // outfit follows a person from their route to the cabin and back out.
  if (crew && !far) {
    for (const side of [-1, 1]) {
      // Follow the taper of the vest so the reflectors do not sink into it.
      for (const s of [-1, 1]) {
        const a = 0.012 + 0.148 * s
        vest.quad(
          [a, side * 0.07, 0.2],
          [a - 0.017 * s, side * 0.129, 0.2],
          [0.018 + 0.133 * s, side * 0.14, 0.468],
          [0.018 + 0.164 * s, side * 0.077, 0.468],
          tape,
        )
      }
    }
    vest.box(-0.162, -0.077, 0.246, 0.064, 0.154, 0.195, navy)
  } else if (medic) {
    vest.box(-0.166, -0.113, 0.255, 0.04, 0.226, 0.19, tape)
    vest.box(-0.173, -0.076, 0.325, 0.015, 0.152, 0.05, 0x24766b)
    vest.box(-0.173, -0.026, 0.278, 0.015, 0.052, 0.144, 0x24766b)
  } else if (hiker) {
    form(
      vest,
      [
        [-0.163, 0, 0.093, 0.077, 0.126],
        [-0.169, 0, 0.16, 0.126, 0.159],
        [-0.172, 0, 0.457, 0.111, 0.171],
        [-0.153, 0, 0.527, 0.087, 0.135],
      ],
      [navy, 0x376979, 0xebb64b],
      6,
    )
  }
  form(
    head,
    [
      [0, 0, -0.04, 0.079, 0.078],
      [0.028, 0, 0.071, 0.085, 0.081],
      [0.056, 0, 0.095, 0.11, 0.104],
      [0.028, 0, 0.228, 0.133, 0.119],
      [0.008, 0, 0.28, 0.113, 0.108],
    ],
    [skin, skin, skin, hair],
    far ? 4 : 6,
  )
  if (!far) portrait(head, skin, hair, outfit, bandaged, hurt)
  if (bandaged) {
    // Replace the hat so the wrap sits above the eyes and under the hair.
    form(head, [
      [0.021, 0, 0.177, 0.153, 0.136],
      [0.021, 0, 0.22, 0.16, 0.142],
      [0.021, 0, 0.233, 0.161, 0.144],
      [0.014, 0, 0.277, 0.148, 0.137],
      [0, 0, 0.325, 0.099, 0.101],
    ], [gauze, seam, gauze, hair], 10)
    head.box(0.025, -0.153, 0.144, 0.094, 0.055, 0.111, gauze)
  } else if (crew) {
    form(
      head,
      [
        [0.062, 0, 0.223, 0.189, 0.151],
        [0.062, 0, 0.25, 0.184, 0.153],
        [0.012, 0, 0.263, 0.151, 0.149],
        [0.008, 0, 0.335, 0.124, 0.126],
        [0, 0, 0.367, 0.069, 0.078],
      ],
      [navy, lid, lid, lid],
      far ? 4 : 8,
    )
    if (!far) for (const s of [-1, 1]) head.box(-0.054, s * 0.129 - 0.031, 0.135, 0.123, 0.062, 0.123, navy)
  } else {
    const hat = ranch ? 0xeac384 : hiker ? 0xe49e32 : medic ? tape : hair
    if (ranch) head.cone(0.022, 0, 0.226, 0.257, 0.253, 0.028, hat, 9, 0.89)
    if (medic) head.box(0.048, -0.112, 0.231, 0.198, 0.224, 0.024, tape)
    form(
      head,
      [
        [0.015, 0, 0.205, 0.145, 0.146],
        [0.014, 0, 0.246, 0.159, 0.154],
        [0.003, 0, 0.314, 0.137, 0.129],
        [-0.009, 0, 0.352, 0.067, 0.071],
      ],
      [ranch ? hair : hiker ? 0xcb5929 : hat, ranch ? 0x71432b : hat, hat],
      far ? 5 : 8,
    )
    if (!far) {
      head.box(-0.106, -0.108, 0.119, 0.095, 0.216, 0.139, hair)
      if (outfit === 'local' && i % 2) head.cone(-0.125, 0, 0.269, 0.074, 0.065, 0.095, hair, 6)
    }
  }
  form(
    boot,
    [
      [0.061, 0, 0, 0.158, 0.087],
      [0.061, 0, 0.048, 0.158, 0.087],
      [0.043, 0, 0.101, 0.143, 0.083],
      [0, 0, 0.164, 0.089, 0.079],
    ],
    [sole, 0x563c2d, 0x49382d],
    far ? 4 : 6,
  )
  function segment(r: number, mid: number, end: number, color: number, trim = color, cuff = false) {
    const mesh = new Clothing()
    if (far)
      form(
        mesh,
        [
          [0, 0, -0.063, r, r],
          [0, 0, 1.097, end, end],
        ],
        [color],
        4,
      )
    else
      form(
        mesh,
        [
          [0, 0, -0.09, r * 0.72, r * 0.72],
          [0, 0, 0.094, r, r],
          [0, 0, 0.78, mid, mid],
          [0, 0, cuff ? 1.042 : 1.08, end, end],
        ],
        [color, color, trim],
        cuff ? 6 : 4,
      )
    return mesh
  }
  const hand = new Clothing()
  if (!far)
    form(
      hand,
      [
        [0, 0, -0.081, 0.043, 0.04],
        [0, 0, 0, 0.068, 0.054],
        [0, 0, 0.083, 0.043, 0.04],
      ],
      [skin],
      5,
    )
  return {
    head,
    vest,
    boot,
    hand,
    thigh: segment(0.112, 0.093, 0.083, trousers),
    shin: segment(0.087, 0.077, 0.066, trousers, sole),
    sleeve: segment(0.096, 0.078, 0.072, jacket, crew || medic ? tape : jacket),
    cuff: segment(0.076, 0.064, 0.063, ranch || medic ? skin : jacket, ranch || medic ? skin : navy, true),
  }
}

// A traveller uses the ordinary walk until the last footprint at the door.
// There the soles move independently between the pavement and the tread.
export type BoardingPose = {
  injury?: Injury
  prop?: HandProp | 'ball'
  ballFingers?: number
  propSide?: number
  gait?: ReturnType<typeof patrol> | ReturnType<typeof pilotPose>['gait']
  foot?: (side: number) => NonNullable<Parameters<typeof plant>[4]>
  action?: ReturnType<typeof pilotPose>['action']
  hand?: (side: number) => Point
  shift?: number
  twist?: number
  recovery?: number
  elbowDown?: number
  elbowOut?: number
  elbowPole?: (side: number) => Point | undefined
  kneeOut?: number
  look?: number
  gripWeight?: (side: number) => number
  wall?: ContactPlane
  post?: ContactPlane
  hips?: number
  hipX?: number
  shrug?: number
  roll?: number
  palm?: number
  glance?: number
  focus?: number
  duck: number
  reach: number
}

type CrewView = Pick<Flight, 'x' | 'y' | 'z' | 'time' | 'crash'> & {
  region?: Flight['region']
  pilot: Pick<Flight['pilot'], 'x' | 'y' | 'z' | 'focus'>
}

export function traveller(
  m: Mesh,
  f: CrewView,
  position: Point,
  yaw: number,
  i: number,
  pose: BoardingPose,
  person?: Flight['staff'][number],
  frame?: Mesh['transform'],
) {
  const place = m.transform
  const material = m.material
  const jacket = i === pilotId ? 0x208eaf : [0xff6221, 0x29a49f, 0xffbf27, 0x417ba2][i % 4]
  worker(
    m,
    f,
    [...position, yaw, person?.jacket ?? jacket, 0],
    person?.index ?? i + 60,
    pose,
    person?.outfit,
    frame,
    person?.injury,
  )
  m.transform = place
  m.material = material
}

// When a person is only a few pixels high, preserve the jacket, head
// and walking rhythm. Widen the silhouette gradually as it goes subpixel.
const figures = new Map<number, Mesh>()
function figure(m: Mesh, person: number[], i: number, outfit: Outfit, pose?: BoardingPose) {
  const [x, y, z, yaw, jacket] = person
  let body = figures.get(i)
  if (!body) {
    body = new Mesh()
    body.box(-0.136, -0.17, 0, 0.272, 0.34, 0.94, navy)
    body.box(-0.174, -0.296, 0.874, 0.35, 0.592, 0.63, jacket)
    const cap =
      outfit === 'crew'
        ? i % 3 === 0 || i === 10
          ? 0xfff5d8
          : 0xffba28
        : outfit === 'medic'
          ? 0xf8edd6
          : outfit === 'ranch'
            ? 0xbc8d55
            : 0x543725
    body.box(-0.104, -0.15, 1.49, 0.3, 0.3, 0.27, cap)
    figures.set(i, body)
  }
  const width = Math.max(1, 2.9 / m.pixelsPerMetre)
  const c = Math.cos(yaw),
    s = Math.sin(yaw)
  const h = (pose?.hips ?? pose?.gait?.height ?? 0.976) / 0.976
  m.transform = ([a, b, t]) => [x + width * (a * c - b * s), y + width * (a * s + b * c), z + t * h]
  m.stamp(body)
}

function worker(
  m: Mesh,
  f: CrewView,
  person: number[],
  i: number,
  pose?: BoardingPose,
  outfit: Outfit = 'crew',
  frame?: Mesh['transform'],
  injury = pose?.injury,
  apron?: ReturnType<typeof counterApron>,
) {
  const [x, y, z, yaw, jacket] = person
  const eye = f.pilot.focus ? f.pilot : f
  const rangeSq = (eye.x - x) ** 2 + (eye.y - y) ** 2
  if (m.pixelsPerMetre < 5 && i !== pilotId + 60) return figure(m, person, i, outfit, pose)
  const far = eye.z - z > 22 || rangeSq > 32 ** 2
  const headInjury = injury?.kind === 'head'
  const id = i * 8 + Number(far) + 2 * Number(headInjury) + 4 * Number(!!injury)
  let kit = uniforms.get(id)
  if (!kit) {
    kit = uniform(jacket, i, far, outfit, headInjury, !!injury)
    uniforms.set(id, kit)
  }
  const time = f.time + 1.37 * i
  const gait = pose?.gait
  const routeGait = gait && 'along' in gait ? gait : undefined
  const face = yaw + (gait?.facing ?? 0)
  const c = Math.cos(face),
    s = Math.sin(face)
  const walk = gait?.walk ?? 0
  const run = gait?.run ?? 0
  const cycle = gait?.cycle ?? 0
  const lead = gait?.lead ?? 0
  const opposite = walk * Math.cos(cycle - 0.22)
  const rest = gait ? 0 : 0.036 * Math.sin(1.09 * time) + 0.015 * Math.sin(time * 0.72)
  const sway = pose?.shift ?? gait?.shift ?? rest
  const hipTurn = gait?.pelvis ?? 0
  const action = pose?.action
  // The feet stay in the world. Loading a jump or braking over
  // the heels moves the whole pelvis relative to those anchors.
  const hipX = pose?.hipX ?? 0
  const pad = !frame && gait && pose?.foot &&
    (f.region?.pads ?? pads).find(p => Math.abs(p.x - x) < 12 && Math.abs(p.y - y) < 12 && Math.abs(p.z - z) < 0.01)
  function footprint(side: number) {
    const step = pose?.foot?.(side)
    if (!step || !pad) return step
    // Sample each planted boot independently. Lifting the whole rig at
    // the rim would move the supporting foot before it leaves the grass.
    const dx = x - pad.x + c * step.x - s * step.y
    const dy = y - pad.y + s * step.x + c * step.y
    const onDeck = ease((padInset(pad, dx, dy) + 0.11) / 0.22)
    return { ...step, clearance: step.clearance + onDeck * padPaint }
  }
  const left = plant(routeGait, -1, sway, hipTurn, footprint(-1), action?.hipRoll, hipX)
  const right = plant(routeGait, 1, sway, hipTurn, footprint(1), action?.hipRoll, hipX)
  const desired = pose?.hips ?? gait?.height ?? 0.976 - 0.009 * (rest / 0.045) ** 2
  // Ease the pelvis down just before either knee reaches full extension.
  const reach = Math.min(left.reach, right.reach)
  const stand = action ? Math.max(desired, left.fold, right.fold) : desired
  const hips = Math.min(stand, reach) - Math.max(0, 0.012 - Math.abs(stand - reach)) ** 2 / 0.048
  const turn = action ? (0.168 + 0.094 * action.run) * action.swing : (0.13 + 0.09 * run) * opposite
  const twist = (pose?.twist ?? 0) - turn + 0.48 * lead
  const duck = pose?.duck ?? 0
  const brake = action?.brake ?? 0
  const bank = action?.bank ?? 0
  const radio = action?.radio ?? 0
  const balance = 1 - (pose?.palm ?? 0)
  const bend =
    (headInjury ? 0.17 : 0) +
    0.71 * duck +
    (action?.lean ?? 0) +
    0.022 +
    0.051 * walk +
    0.145 * run +
    balance * 0.01 * Math.sin(time * 2.25) +
    (action?.pitch ?? 0)
  const tilt = (pose?.roll ?? 0) + 0.8 * (sway * 0.86 - bank) - (action?.hipRoll ?? 0) * 0.74
  const breath = balance * 0.005 * Math.sin(time * 2.28)
  // A rigid rib cage. Pitch and bank the spine, then turn the shoulders
  // around it. Both arm sockets and the pack use these same axes.
  const { spine, lateralAxis, forward } = spineFrame(twist, bend, tilt)
  // Let the waist and neck absorb the small extra dip when a leg reaches
  // full extension. Keep both shoulders on the same frame as the vest.
  const give = action ? Math.min(0.019, (desired - hips) * 0.55) : 0
  const lift = (action?.chest ?? 0) + give
  const shoulder = hips + 0.481 * spine[2] + breath + lift
  const neck = action ? shoulder + action.head - action.chest + give * 0.28 : shoulder
  const chestX = hipX + 0.022 + spine[0] * 0.48,
    chestY = sway + spine[1] * 0.48
  function chestPoint(front: number, across: number, height: number): Point {
    return [
      chestX + front * forward[0] + across * lateralAxis[0] + height * spine[0],
      chestY + front * forward[1] + across * lateralAxis[1] + height * spine[1],
      shoulder + front * forward[2] + across * lateralAxis[2] + height * spine[2],
    ]
  }
  const place = (a: number, b: number, h: number): Point => {
    const p: Point = [x + c * a - s * b, y + s * a + c * b, z + h]
    return frame ? frame(p) : p
  }
  m.material = 0
  m.transform = ([a, b, h]) =>
    place(
      hipX + a * forward[0] + b * lateralAxis[0] + h * spine[0],
      a * forward[1] + b * lateralAxis[1] + h * spine[1] + sway,
      hips + lift + h * (spine[2] + 2 * breath) + b * lateralAxis[2] + a * forward[2],
    )
  if (action && 'turnWaist' in kit) {
    m.stamp(kit.turnWaist(hipTurn - twist, action.hipRoll - tilt, action.hipPitch - action.pitch, lift))
  } else m.stamp(kit.vest)
  if (apron) m.stamp(apron.bib)
  // The gaze leads a change of direction. Keep the head quieter than the
  // shoulders as the torso turns back against the pelvis.
  const focus = pose?.focus ?? (pose?.look === undefined ? 0 : 1)
  const scan = focus < 1 ? (1 - focus) * ease(1.35 * Math.sin(time * 0.98)) * Math.sin(time * 0.47) : 0
  const turnHead =
    lead +
    0.28 * scan * (action ? 1 - walk : 1) +
    0.035 * opposite
  const gaze = (pose?.glance ?? 0) + (headInjury ? 0.25 * turnHead : turnHead)
  const look =
    (headInjury ? -0.36 + 0.045 * Math.sin(time * 2) : 0) +
    (pose?.look ?? 0) -
    0.23 * radio -
    0.45 * duck -
    0.07 * walk +
    0.024 * Math.sin(cycle * 2 - 0.6) * walk
  const gx = Math.cos(gaze),
    gy = Math.sin(gaze),
    up = Math.sin(look),
    flat = Math.cos(look)
  const bankHead = 0.36 * tilt
  const nod = Math.sin(bankHead),
    still = Math.cos(bankHead)
  // The hand at the temple needs the same turn, nod and tilt as the
  // dressing. The arm solver takes that point in the walker's frame.
  function headPoint(a: number, b: number, h: number, local = false): Point {
    const front = a * flat - h * up
    const height = h * flat + a * up
    const side = b * still - height * nod
    const x = chestX + 0.021 + gx * front - gy * side
    const y = chestY + gy * front + gx * side
    const z = neck + height * still + b * nod
    return local ? [x, y, z] : place(x, y, z)
  }
  m.transform = ([a, b, h]) => headPoint(a, b, h)
  m.stamp(kit.head)
  if (apron?.hat && !headInjury) m.stamp(apron.hat)
  // These two meshes are the part we need to see to steer. Track their
  // actual pose while swimming, hanging, ducking or stepping into a cab.
  if (i === pilotId + 60 && m instanceof LiveMesh) {
    m.torsoEnd = m.length
    m.chest = place((hipX + chestX) / 2, (sway + chestY) / 2, (hips + shoulder) / 2)
    m.head = m.transform([0, 0, 0.16])
  }
  function bone(mesh: Mesh, root: Point, end: Point) {
    const a = end[0] - root[0],
      b = end[1] - root[1],
      h = end[2] - root[2]
    const length = Math.hypot(a, b, h),
      flat = Math.hypot(a, h)
    const u = flat ? h / flat : 1,
      v = flat ? -a / flat : 0
    m.transform = ([l, r, t]) =>
      place(
        root[0] + u * l + ((b * v) / length) * r + t * a,
        root[1] + (flat / length) * r + t * b,
        root[2] + v * l - ((b * u) / length) * r + t * h,
      )
    m.stamp(mesh)
  }
  for (const leg of [left, right]) {
    const { side, fx, fy, ankle, hip, across, up, lift, slope } = leg
    hip[2] += hips
    // The last uphill boot still bears weight as the shoulders turn
    // downhill. Open that knee over the turned toe until the leg extends.
    let out = pose?.kneeOut ?? 0
    if (slope > 0.12) {
      const high = ease((ankle[2] - hip[2] + 0.82) / 0.35)
      const turn = ease((side * fy - 0.08) / 0.53)
      out = Math.max(out, high * ease((slope - 0.12) / 0.65) * (0.84 + 3.4 * turn))
    }
    const knee = bentKnee(hip, ankle, side, fy, out)
    bone(kit.thigh, hip, knee)
    bone(kit.shin, knee, ankle)
    if (injury?.kind === 'leg' && injury.side === side) m.stamp(dressing('leg'))
    // When the heel comes up behind a folded knee, let the toes trail
    // the shin. Turn about the solved ankle only while clear of the ground.
    let { pitch, level } = leg
    if (lift > 0) {
      const dx = knee[0] - ankle[0], dy = knee[1] - ankle[1], dz = knee[2] - ankle[2]
      const forward = dx * fx + dy * fy
      const fold = (forward * level + dz * pitch) / Math.hypot(dx, dy, dz)
      if (fold > 0.38 && forward > 0) {
        const angle = Math.atan2(pitch, level)
        const limit = Math.atan2(dz, forward) - 1.11
        const bend = ease((fold - 0.38) / 0.35) * ease(lift / 0.175) * ease(forward / 0.16)
        pitch = Math.sin(angle + (limit - angle) * bend)
        level = Math.cos(angle + (limit - angle) * bend)
      }
    }
    m.transform = ([a, b, h]) => {
      const vertical = (h - ankleHeight) * up + b * across
      const lateral = b * up - (h - ankleHeight) * across
      const front = a * level - vertical * pitch
      return place(
        ankle[0] + fx * front - fy * lateral,
        ankle[1] + fy * front + fx * lateral,
        ankle[2] + vertical * level + a * pitch,
      )
    }
    if (i === pilotId + 60 && m instanceof LiveMesh) {
      const at = side < 0 ? 0 : 6
      m.soles.set(m.transform([-0.067, 0, 0]), at)
      m.soles.set(m.transform([0.174, 0, 0]), at + 3)
    }
    m.stamp(kit.boot)

    // L.A.B.'s forward fold and open backswing, scaled for a human jog.
    // The elbow leads, the glove follows and swings in toward the zip.
    const listen = side > 0 ? radio : 0
    const pace = (action?.run ?? run) * (1 - listen)
    const swing =
      side *
      (1 - listen) *
      ((action?.swing ?? walk * Math.cos(cycle - 0.15)) + 0.35 * (gait?.pivot ?? 0) * Math.cos(cycle - 0.4))
    const follow = side * (1 - listen) * (action?.follow ?? walk * Math.sin(cycle - 0.15))
    const root: Point = [
      chestX + 0.209 * side * lateralAxis[0],
      chestY + 0.209 * side * lateralAxis[1],
      shoulder +
        (pose?.shrug ?? 0) +
        side * 0.209 * lateralAxis[2] +
        (0.011 + 0.014 * pace) * swing,
    ]
    const relaxed = 'turnWaist' in kit && action ? (1 - walk) * (1 - listen) * (1 - ease(duck / 0.55)) : 0
    const arm =
      (action?.raise ?? 0) +
      0.59 * listen -
      0.14 * relaxed +
      0.27 * brake -
      0.33 * side * bank +
      -0.172 +
      (0.5 + 0.35 * pace) * swing -
      0.32 * pace +
      0.035 * Math.sin(time * 2.1 + side) * (1 - walk) +
      (pose?.reach ?? 0) * (side > 0 ? 1.18 : 0.45)
    const elbowBend =
      (action?.fold ?? 0) +
      0.36 +
      0.365 * relaxed +
      1.99 * listen +
      0.13 * brake +
      (pose?.reach ?? 0) * 0.38 +
      0.09 * walk +
      1.02 * pace +
      (0.18 + 0.26 * pace) * swing +
      (0.15 + 0.07 * pace) * follow
    const forearm = arm + elbowBend
    const spread =
      (action?.spread ?? 0) +
      0.19 +
      0.056 * relaxed +
      0.05 * pace +
      0.1 * Math.max(0, -swing) +
      0.24 * listen +
      0.41 * brake +
      0.96 * Math.max(0, -side * bank) +
      0.08 * (gait?.pivot ?? 0)
    const lower =
      0.04 +
      1.72 * Math.max(0, (action?.spread ?? 0) - 0.75) +
      0.61 * listen
    // A shallow diagonal carries the elbow clear of the pack on the way
    // back, then brings the hand inward without crossing the midline.
    const plane = twist - side * (0.13 + 0.065 * pace) * Math.abs(swing)
    const cx = Math.cos(plane),
      sy = Math.sin(plane)
    function extend(start: Point, length: number, angle: number, out: number): Point {
      const a = length * Math.sin(angle)
      const b = side * length * Math.cos(angle) * Math.sin(out)
      return [
        start[0] + a * cx - b * sy,
        start[1] + b * cx + a * sy,
        start[2] - length * Math.cos(angle) * Math.cos(out),
      ]
    }
    const elbow = extend(root, 0.312, arm, spread)
    const wrist = extend(elbow, 0.282, forearm, lower)
    // Blend the running glove into the world grip before solving the
    // elbow. The free arm can keep swinging through a one-handed vault.
    // Anchor the supported forearm to the moving chest. A head injury
    // keeps one hand by the temple and the other free to signal.
    const sling = injury?.kind === 'arm' && injury.side === side
    const temple = headInjury && side < 0
    const weight = sling || temple ? 1 : pose?.hand ? (pose.gripWeight?.(side) ?? 1) : 0
    let wall = pose?.wall
    const post = pose?.post
    if (
      post &&
      (post.x * wrist[0] + post.y * wrist[1] + 0.075 > post.gap ||
        post.x * elbow[0] + post.y * elbow[1] + 0.055 > post.gap)
    )
      wall = post
    const guard =
      wall &&
      (wall.x * wrist[0] + wall.y * wrist[1] + 0.075 > wall.gap ||
        wall.x * elbow[0] + wall.y * elbow[1] + 0.055 > wall.gap)
    if (pose && (weight > 0 || guard)) {
      const goal: Point = sling
        ? chestPoint(.242, -.094 * side, -.147)
        : temple
          ? headPoint(.066, -.178, .134, true)
          : pose.hand?.(side) ?? [0, 0, 0]
      const pull = sling || temple ? 1 : pose.elbowDown ?? 0
      const recovery = pose.recovery ?? 0
      const flare = pose.elbowOut ?? 0
      // In breaststroke the elbows stay wide while the hands come
      // together. Never carry a sleeve over the back of the helmet.
      const pole = [
        -0.6 + 0.43 * pull + 0.183 * recovery - 0.61 * flare,
        -0.48 - 0.52 * pull + 0.526 * recovery,
        (0.86 - 0.51 * pull + 0.14 * recovery + 1.13 * flare) * side,
      ]
      // Keep the elbow down relative to the torso, even when the
      // patient is leaning back across the pilot’s arms.
      const hint = !sling && !temple && pose.elbowPole?.(side)
      if (hint) {
        pole[0] = hint[0]
        pole[1] = hint[2]
        pole[2] = hint[1]
      }
      if (sling) {
        const axis = (i: number) => -.17 * forward[i] - spine[i] + .35 * side * lateralAxis[i]
        pole[0] = axis(0)
        pole[1] = axis(2)
        pole[2] = axis(1)
      }
      if (weight < 1) {
        const rimX = goal[0],
          rimZ = goal[2]
        const free = extend(wrist, 0.062, forearm + 0.13 * follow, lower)
        // Blend between reachable points. Interpolating all the way to
        // a distant ledge snaps the glove straight long before contact.
        const reach = Math.min(1, 0.645 / Math.hypot(goal[0] - root[0], goal[1] - root[1], goal[2] - root[2]))
        const lift = ease((goal[2] - root[2] - 0.04) / 0.63)
        const open = weight * (1 - weight) * lift
        for (let k = 0; k < 3; k++) {
          const point = root[k] + reach * (goal[k] - root[k])
          goal[k] = free[k] + weight * (point - free[k])
        }
        // The glove comes around the chest, even from a backswing.
        goal[0] += 0.78 * open
        goal[1] += side * 0.21 * open
        // Wrap around the rim before turning the wrist flat on top.
        if (pose.palm) {
          const fold = pose.palm * ease(weight / 0.412) * ease((rimZ - goal[2] - 0.018) / 0.114)
          const overshoot = Math.max(0, goal[0] + 0.09 - rimX) * fold
          goal[0] -= overshoot
          goal[2] += 0.52 * overshoot
        }
        // Carry the bend plane of the swinging sleeve into the hold.
        // Changing poles on the first hint of grip pops the elbow.
        const bend = ease(weight / 0.8)
        for (let k = 0; k < 3; k++) {
          const i = k === 0 ? 0 : 3 - k // L.A.B. uses forward, up, depth
          const natural = elbow[i] - root[i] - 0.48 * (free[i] - root[i])
          pole[k] = 5 * natural * (1 - bend) + bend * pole[k]
        }
      }
      // While turning away, let the free sleeve fold instead of
      // sweeping the glove through the same wall the pilot just caught.
      const block = wall?.top === undefined ? 1 : ease((wall.top - goal[2] + 0.023) / 0.226)
      if (wall && block) {
        const into = block * Math.max(0, wall.x * goal[0] + wall.y * goal[1] - wall.gap)
        goal[0] -= into * wall.x
        goal[1] -= into * wall.y
        // A high glove is already by the headset. Slide it across
        // the chest as the shoulder turns, keeping the elbow down.
        const fold = (1 - weight) * listen
        const across = 0.47 * fold * into * side
        goal[0] += across * wall.y
        goal[1] -= across * wall.x
        goal[2] += 0.5 * (1 - fold) * into
      }
      const reach = limbReach(
        [0, 0],
        [(goal[0] - root[0]) * 10, (goal[2] - root[2]) * 10],
        3.12,
        3.44 - 0.09 * weight,
        (goal[1] - root[1]) * 10,
      )
      // Carry the bend plane from a forward reach to a low, outside
      // grip. A fixed pole can line up with a rail behind the shoulder
      // and reverse the elbow as the climber lets go.
      const [ahead, , out] = reach.axis
      const outside =
        ease((out * side) / 0.54) *
        ease((0.54 - ahead) / 0.54) *
        ease(weight / 0.72) *
        (1 - ease(recovery / 0.18))
      if (outside && !hint) {
        pole[0] += outside * (-0.66 - pole[0])
        pole[1] += outside * (-1 - pole[1])
        pole[2] += outside * (-0.025 * side - pole[2])
      }
      if (wall && block) {
        const gap = wall.gap - wall.x * root[0] - wall.y * root[1]
        const clear = ease((0.32 - gap) / 0.23) * block
        pole[0] -= clear * 0.86 * wall.x
        pole[1] -= clear * 0.35
        pole[2] -= clear * 0.86 * wall.y
      }
      const arm = limbOnBend(reach, pole)
      const bent: Point = [
        root[0] + arm.joint[0] / 10,
        root[1] + arm.jointDepth! / 10,
        root[2] + arm.joint[1] / 10,
      ]
      const hand: Point = [root[0] + arm.end[0] / 10, root[1] + arm.endDepth! / 10, root[2] + arm.end[1] / 10]
      if (!far && side === (pose.propSide ?? -1) && !sling && !temple) {
        if (pose.prop === 'ball') drawBallHand(m, hand, bent, place, true, weight)
        else if (pose.ballFingers) drawBallHand(m, hand, bent, place, false, weight, pose.ballFingers)
        else if (pose.prop && weight > 0.43) drawProp(m, pose.prop, hand, place, side)
      }
      const wristGap = 0.16 + 0.105 * flare * weight
      const cuff: Point = [
        hand[0] + (bent[0] - hand[0]) * wristGap,
        hand[1] + (bent[1] - hand[1]) * wristGap,
        hand[2] + (bent[2] - hand[2]) * wristGap,
      ]
      bone(kit.sleeve, root, bent)
      bone(kit.cuff, bent, cuff)
      if (sling) {
        m.stamp(dressing('arm'))
        m.transform = ([a, b, h]) => place(a, b, h)
        m.tube(chestPoint(.045, -.139 * side, .043), cuff, 0.027, gauze, 5)
      }
      // The wrist folds over a horizontal lip. The palm stays flat
      // as the elbow comes around it during a pull-up.
      const palm = (pose.palm ?? 0) * weight
      const free = 3 * (1 - palm)
      bone(kit.hand, hand, [
        hand[0] + (hand[0] - bent[0]) * free + palm,
        hand[1] + (hand[1] - bent[1]) * free,
        hand[2] + (hand[2] - bent[2]) * free,
      ])
      continue
    }
    bone(kit.sleeve, root, elbow)
    bone(kit.cuff, elbow, wrist)
    if (!far) {
      const glove = forearm + 0.13 * follow
      const hand = extend(wrist, 0.062, glove, lower)
      const angle = glove - 0.09
      const fingers = Math.sin(angle),
        palm = Math.cos(angle)
      m.transform = ([a, b, h]) => {
        const front = a * palm - h * fingers
        return place(
          hand[0] + front * cx - b * sy,
          hand[1] + front * sy + b * cx,
          hand[2] + h * palm + a * fingers,
        )
      }
      m.stamp(kit.hand)
      // A tennis ball rides the ordinary swinging glove. Carrying it
      // never asks the arm solver for a different pose.
      if (side < 0 && pose?.prop === 'ball') drawBallHand(m, hand, elbow, place, true)
    }
  }
}

// Include the handhold in the pilot's visibility pass when a wall
// comes between the climber and the camera. The regular ladders stay
// in the static scenery, so an unoccupied one costs no live vertices.
const ladderFrames = new Map<Line, Mesh>()
export function climbingLine(m: Mesh, line: Line, swing: number,body?:Cord) {
  const place = m.transform
  const material = m.material
  m.transform = (v) => v
  m.material = 0
  if (line.ladder) {
    let frame = ladderFrames.get(line)
    if (!frame) {
      frame = new Mesh()
      ladderFrame(frame, line)
      ladderFrames.set(line, frame)
    }
    m.stamp(frame)
  } else rope(m, line, swing,body)
  m.transform = place
  m.material = material
}

// Unoccupied lines are baked once, even when a different line is
// swinging nearby. Only lines with moving particles rebuild their mesh.
const atRest = new WeakMap<(typeof gymRopes)[number] | Point, Float32Array>()
export function yardLines(m: Mesh, f: Flight, view?: View) {
  if (f.region && !f.training) return
  const live = m instanceof LiveMesh ? m : undefined
  const t = f.pilot.travel
  const eye = f.pilot.focus ? f.pilot : f
  for (const line of f.training ? gymRopes : hangingLines) {
    if (line === t.line || (eye.x - line.x) ** 2 + (eye.y - line.y) ** 2 > 116 ** 2) continue
    const lot = 'lot' in line && line.lot
    if (lot && exposedLot(f.rooms, view) === lot) continue
    const body = t.cords.length ? t.cords.find((r) => r.line === line) : undefined
    const half = line.top * 0.5
    if (view && !inFrame(view, line.x, line.y, half, body ? line.top : half + 1)) continue
    const idle = body ? body.against : line
    const start = live?.length ?? 0
    const baked = idle && live && atRest.get(idle)
    if (baked && live) live.appendWorld(baked)
    else {
      const mesh = idle && live ? new Mesh() : m
      mesh.material = 0
      if ('tail' in line) swingLine(mesh, line, body)
      else rope(mesh, line, 0, body)
      if (idle && live) {
        const batch = Float32Array.from(mesh.data)
        atRest.set(idle, batch)
        live.appendWorld(batch)
      }
    }
    if (lot && live) live.part(start, lot, live.length)
  }
}

// Lou's pack and rolled mat are the last familiar things before the
// unmarked stretch of forest. Keep the clue in place after discovery.
let fieldPack: Mesh | undefined
function pack() {
  const m = new Mesh()
  const {x,y,z}=lastSeen
  m.transform=([u,v,h])=>[x+.8*u-.6*v,y+.6*u+.8*v,z+h]
  panels(m,[[-.18,.13,.19,0,.06],[-.2,.19,.24,.14,.07],[-.18,.133,.23,.46,.06],[-.12,.067,.19,.55,.05]],
    [0x304653,0xe37523,0xffac29])
  m.tube([-.06,-.37,.63],[-.06,.37,.63],.125,0x27807d,8)
  for(const side of [-1,1]) {
    const v=side*.163
    m.tube([-.06,v-.022,.63],[-.06,v+.022,.63],.133,0x284652,8)
    m.box(.136,v-.017,.12,.025,.034,.27,0x334151)
  }
  return m
}

export function activity(
  m: Mesh, f: Flight, wind: number, view?: View, roomsOnly = false, level = f.rooms?.level,
  throughGlass?: ReadonlySet<object>,
) {
  const density = m.pixelsPerMetre
  const rest = f.day?.jobs.find(j => j.rescue?.resting !== undefined)?.rescue
  for (const person of f.staff) {
    const { x, y, z, yaw, jacket, index } = person
    if (view && !inFrame(view, x, y, z + 0.9, 3)) continue
    const j = person.trip
    if (j?.driving) continue // drawn at the cab's solved contacts in movement()
    if (roomsOnly && !j?.inside && (level !== f.rooms?.level || !f.rooms?.contains(x, y, z))) continue
    let doorway = false
    if (throughGlass) {
      // Use the live work pose on every storey. The furnished floors
      // supply their own depth, including the ceiling above each worker.
      if (!j?.inside || !throughGlass.has(j.inside)) continue
    } else if (j?.inside) {
      const cut = exposedLot(f.rooms, view, roomsOnly) === j.inside
      if (!cut && (roomsOnly || !f.rooms?.openings.has(j.inside))) continue
      doorway = !cut
      // A person on the connecting flight is visible from either landing.
      // Everyone else, including their shadow, stays on their own floor.
      const visible = cut ? level : 0
      const onFlight = j.stairs !== undefined && (j.stairs === visible || j.stairs + 1 === visible)
      if (!(cut && view?.firstPerson) && visible !== j.level && !onFlight) continue
    }
    if (view) m.pixelsPerMetre = density * localScale(view, x, y, z)
    const start = m instanceof LiveMesh ? m.length : 0
    const lift = signalling(j) && millFor(f)
    worker(
      m,
      f,
      [x, y, z, yaw, jacket],
      index,
      lift && lift.operating ? sawyer(lift, f.time) :
      rest?.id === person.profile.id && person.injury ? restingPose(person.injury, f.time - rest.resting!) :
      (f.day && partnerPose(m,person)) || surprise(f.pepper, person, workingPose(person, f.time,
        f.conversation?.id === person.profile.id ? f.conversation : undefined)),
      person.outfit,
      undefined,
      person.injury,
      j?.inside && !j.level && !person.injury ? counterApron(person.profile.id, j.inside.id) : undefined,
    )
    if (m instanceof LiveMesh) m.markSubject(person, start)
    // A wall between the camera and the pilot fades with its contents.
    if (doorway && m instanceof LiveMesh) m.part(start, j!.inside, m.length)
  }
  m.pixelsPerMetre = density
  m.material = 0
  m.transform = (p) => p
  if (throughGlass) return
  const d = f.pepper
  if (d && (!d.ride || d.ride.stage === 'approach') &&
      (!roomsOnly || f.rooms?.contains(d.x, d.y, d.z, level)) &&
      (!view || inFrame(view, d.x, d.y, d.z + 0.43, 1.4))) {
    if (view) m.pixelsPerMetre = density * localScale(view, d.x, d.y, d.z)
    drawDog(m, f, d, true)
    m.pixelsPerMetre = density
  }
  if (roomsOnly) return
  const b=f.ball
  if (b && b.ripples.length && m instanceof LiveMesh) drawRipples(m,b.ripples,waterLevel(b.ripples[0].x))
  if (b && (b.place==='ground'||b.place==='flying') && (!view || inFrame(view,b.x,b.y,b.z,.17))) looseBall(m,b)
  if (b) {
    if (!view || inFrame(view,ballTray.x,ballTray.y,ballTray.z,.35)) drawBallTray(m,b)
    for (const ball of b.strays) if (!view || inFrame(view,ball.x,ball.y,ball.z,.17)) looseBall(m,ball)
  }
  if (f.dog && (!view || inFrame(view, f.dog.x, f.dog.y, f.dog.z + 0.43, 1.42))) {
    if (view) m.pixelsPerMetre = density * localScale(view, f.dog.x, f.dog.y, f.dog.z)
    drawDog(m, f, f.dog)
    m.pixelsPerMetre = density
  }
  if (f.day?.jobs.some(job=>job.rescue?.call==='woods') && (!view || inFrame(view,lastSeen.x,lastSeen.y,0,2))) {
    const start = m instanceof LiveMesh ? m.length : 0
    m.stamp(fieldPack ??= pack())
    if (m instanceof LiveMesh) m.markSubject(lastSeen, start)
  }
  yardLines(m, f, view)
  if (!view || inFrame(view, signalMast.x, signalMast.y, signalMast.h-1, 4)) windsock(m,wind,f.time)
}

// Leave the mouth on its yoke. The first band folds over the lower
// edge of the hoop and the unsupported cloth collapses as it hangs.
export function windsock(m:Mesh,wind:number,time:number) {
  const {x,y,h}=signalMast
  const s=wind<0?-1:1
  const fill=Math.min(1,Math.abs(wind)/4)
  const mouth:Point=[x+s*.52,y,h-.28]
  for(const side of [-1,1]) m.tube([x,y,h-.09],[mouth[0],y+side*.232,mouth[2]],.022,0x626d69,5)
  const ring=(k:number):Point[]=>{
    const t=k/7, collapse=(1-fill)*Math.min(1,k*.72)
    const radius=.249-.128*t
    const phase=5.6*time-k*.78
    const a=mouth[0]+s*(fill*.313*k+(1-fill)*[0,.178,.223,.248,.226,.238,.216,.238][k])
    const b=y+fill*.108*t*t*Math.sin(phase)
    const z=mouth[2]-(1-fill)*.31*k-fill*t*(.28+.085*Math.sin(phase+.8))
    const tilt=collapse*1.55+fill*t*.16
    const depth=radius*(1-.8*collapse),width=radius*(1+.34*collapse)
    const dx=s*depth*Math.sin(tilt),dz=depth*Math.cos(tilt)
    return Array.from({length:8},(_,i)=>{
      const angle=i*Math.PI/4
      return [a+dx*Math.cos(angle),b+width*Math.sin(angle),z+dz*Math.cos(angle)]
    })
  }
  let previous=ring(0)
  for(let k=1;k<=7;k++){
    const next=ring(k)
    for(let i=0;i<8;i++){
      const j=(i+1)%8
      m.quad(previous[i],previous[j],next[j],next[i],k%2?0xff531d:0xfff6d6)
    }
    previous=next
  }
}
