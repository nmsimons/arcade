import { nightSearch } from './backcountry.ts'
import { dressPier, weddingPose } from './weddingModel.ts'
import { gatePose, musterGate } from './musterGate.ts'
import { fireHose, firePose } from './fireWatch.ts'
import { millWatch, watchTime } from './sawdust.ts'
import { gateRepair } from './summerCalendar.ts'
import { sistersAtCounter } from './summerStories.ts'
import { bunkhouse, campRoof, setBreakfast } from './camp.ts'
import { lodge, porchLamp, shelterFrame, shelterTop } from './campBuildings.ts'
import { isNight } from './daybook.ts'
import { atBreakfast, picnic } from './mina.ts'
import { homeFuel, outdoorGym, turnoffRoof } from './turnoffModel.ts'
import { cabinClearing, cabinMast, cabinPad, pullUpBar, turnoff } from './district.ts'
import { belowRidge } from './mine.ts'
import { partnerPose } from './rescueRope.ts'
import { millFor, signalling } from './millStation.ts'
import { sawyer } from './millScene.ts'
import { drawDog } from './dogs.ts'
import { surprise } from './pepperCompany.ts'
import { restingPose } from './carryPose.ts'
import { flash } from './searchlight.ts'
import { kenRelay } from './medicalBag.ts'
import { drawProp, embrace, eyepiece, propGrip, liftToMouth, workingPose, type HandProp } from './chores.ts'
import { drawBallHand, drawBallTray, looseBall } from './ballPose.ts'
import { ballsAtHome } from './ball.ts'
import { drawRipples } from './swim.ts'
import { waterLevel } from './lake.ts'
import type { Cord } from './cord.ts'
import { gymRopes, hangingLines, swingLine } from './swing.ts'
import { pads, signalMast, type ContactPlane } from './valley.ts'
import type { View } from './view.ts'
import { exposedLot } from './region.ts'
import { inFrame, localScale } from './visibility.ts'
import type { ResidentId } from './residents.ts'
import { ladderFrame, rope, type Line } from './access.ts'
// Use L.A.B.'s three-dimensional two-bone solver directly. Work in metres,
// with the profile plane along the walk and the third axis across the body.
import { limbOnBend, limbReach } from '../jumping/limbPose.ts'
import type { Point, Flight } from './flight.ts'
import { landingPad, LiveMesh, Mesh, padInset, padPaint } from './geometry.ts'
import { lastSeen } from './rescue.ts'
import { form, panels } from './forms.ts'
import { mouthHeight } from './features.ts'
import { expressionFor } from './portraits.ts'
import { clothing } from './clothing.ts'
import { hold, type Grip } from './hands.ts'
import { appearances, passerby } from './cast.ts'
import { flightSuit } from './flightSuit.ts'
import { pilotPose } from './footwork.ts'
import type { Injury } from './injury.ts'
import { pilotId } from './pilot.ts'
import { ankleHeight, bentKnee, ease, patrol, plant, spineFrame } from './gait.ts'

// Resident indices have their own uniforms. Anonymous travellers and
// the pilot use a separate range, even when their seat number is zero.
const visitorOffset = Math.max(60, Object.keys(appearances).length)
// The part of the upper arm that bends out of the armhole.
const shoulderSeam = 0.34
let bentSleeve: Mesh
const isPilot = (i: number) => i === pilotId + visitorOffset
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
function uniform(jacket: number, i: number, far: boolean, id?: ResidentId, wedding = false) {
  class Clothing extends Mesh {
    override material = 26
  }
  if (isPilot(i)) return flightSuit(Clothing)
  const fit = id ? appearances[id] : passerby(i)
  if (wedding && id === 'kit') return clothing(Clothing, id, {
    ...fit, style: 'blouse', smile: 'beam', jacket: 0x16825c, shirt: 0xffda82, pants: 0x14674d,
  }, jacket, far)
  if (wedding) return clothing(Clothing, id, {
    ...fit, style: id === 'fran' ? 'blouse' : 'waistcoat', smile: 'beam',
    jacket: id === 'fran' ? 0xfff3d9 : 0x21504b, shirt: 0xfff8e8,
    pants: id === 'fran' ? 0xeadbbc : 0x24373d,
  }, jacket, far)
  return clothing(Clothing, id, fit, jacket, far)
}

// A traveller uses the ordinary walk until the last footprint at the door.
// There the soles move independently between the pavement and the tread.
export type BoardingPose = {
  injury?: Injury
  torch?: { side: number; time: number }
  headset?: boolean
  prop?: HandProp | 'ball'
  ballFingers?: number
  propSide?: number
  toMouth?: number
  toEyes?: number
  gait?: ReturnType<typeof patrol> | ReturnType<typeof pilotPose>['gait']
  foot?: (side: number) => NonNullable<Parameters<typeof plant>[4]>
  action?: ReturnType<typeof pilotPose>['action']
  hand?: (side: number) => Point
  shift?: number
  twist?: number
  recovery?: number
  elbowDown?: number
  elbowOut?: number
  looseArms?: number
  elbowPole?: (side: number) => Point | undefined
  levelGrip?: number
  kneeOut?: number
  kneeBias?: number
  look?: number
  gripWeight?: (side: number) => number
  grip?: (side: number) => Grip | undefined
  wall?: ContactPlane
  post?: ContactPlane
  hips?: number
  backrest?: number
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
  mine?: Flight['mine']
  day?: Flight['day']
  region?: Flight['region']
  conversation?: Flight['conversation']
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
    person?.index ?? i + visitorOffset,
    pose,
    person?.profile.id,
    frame,
    person?.injury,
  )
  m.transform = place
  m.material = material
}

// When a person is only a few pixels high, preserve the jacket, head
// and walking rhythm. Widen the silhouette gradually as it goes subpixel.
const figures = new Map<number, Mesh>()
function figure(m: Mesh, person: number[], i: number, id?: ResidentId, pose?: BoardingPose) {
  const [x, y, z, yaw, jacket] = person
  let body = figures.get(i)
  if (!body) {
    body = new Mesh()
    const fit = id ? appearances[id] : passerby(i)
    const width = fit.shoulder + fit.sleeve
    const hip = 0.94 * fit.leg
    const cap =
      fit.style === 'safety' || fit.style === 'dispatch' || fit.style === 'medic'
        ? 0xfff5d8
        : fit.style === 'range'
          ? 0xbc8d55
          : fit.hair
    body.box(-0.136, -fit.hip, 0, 0.272, 2 * fit.hip, hip, fit.pants)
    body.box(-0.174, -width, hip - 0.066, 0.35, 2 * width, fit.spine + 0.149, fit.jacket ?? jacket)
    body.box(-0.104, -0.15, hip + fit.spine + 0.069, 0.3, 0.3, 0.27, cap)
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
  id?: ResidentId,
  frame?: Mesh['transform'],
  injury = pose?.injury,
  shop?: string,
  magnification = 1,
) {
  const [x, y, z, yaw, jacket] = person
  const eye = f.pilot.focus ? f.pilot : f
  const rangeSq = (eye.x - x) ** 2 + (eye.y - y) ** 2
  // A driver in a moving frame still needs the vehicle transform and
  // a folded pose. Below 12 pixels per metre even an eye is subpixel.
  if (!frame && m.pixelsPerMetre < 5 && !isPilot(i) && !pose?.torch) return figure(m, person, i, id, pose)
  const far = m.pixelsPerMetre < 12 || eye.z - z > 22 * magnification || rangeSq > (32 * magnification) ** 2
  const headInjury = injury?.kind === 'head'
  const hello = !far && id && f.conversation?.id === id ? f.conversation : undefined
  const reply = hello ? f.time - hello.started - hello.reply : -1
  const feeling = expressionFor(injury, hello, reply)
  const wave = feeling === 'happy' || feeling === 'wink' || feeling === 'laugh'
  const wedding = !!f.day?.shift?.ceremony && !f.day.shift.alarm && (id === 'fran' || id === 'nate' || id === 'kit')
  const key = i * 2 + Number(far) + (wedding ? 10000 : 0)
  let kit = uniforms.get(key)
  if (!kit) {
    kit = uniform(jacket, i, far, id, wedding)
    uniforms.set(key, kit)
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
  const fit = 'fit' in kit ? kit.fit : undefined
  const leftGrip = pose?.hand ? (pose.gripWeight?.(-1) ?? 1) : 0
  const rightGrip = pose?.hand ? (pose.gripWeight?.(1) ?? 1) : 0
  const busy = Math.max(leftGrip, rightGrip)
  const resting = !injury && pose?.hips === undefined && gait ? (1 - ease(walk)) * (1 - ease(busy)) : 0
  const sway = (pose?.shift ?? gait?.shift ?? rest) + (fit?.shift ?? 0) * resting
  const hipTurn = gait?.pelvis ?? 0
  const action = pose?.action
  // The feet stay in the world. Loading a jump or braking over
  // the heels moves the whole pelvis relative to those anchors.
  const hipX = pose?.hipX ?? 0
  const pad =
    !frame &&
    gait &&
    pose?.foot &&
    (f.region?.pads ?? pads).find((p) => Math.abs(p.x - x) < 12 && Math.abs(p.y - y) < 12 && Math.abs(p.z - z) < 0.01)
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
  const standing = pose?.hips ?? gait?.height ?? 0.976 - 0.009 * (rest / 0.045) ** 2
  const leftStep = footprint(-1),
    rightStep = footprint(1)
  // Measure the extension above the supporting tread. A helicopter seat is
  // higher than a standing walker's hips, but its occupant is still folded.
  // Preserve the seat and grip anchors as the knees tuck in for boarding.
  const support = Math.max(leftStep?.clearance ?? 0, rightStep?.clearance ?? 0)
  const stretch = pose?.hips === undefined ? 1 : ease((standing - support - 0.61) / 0.31)
  const legScale = 1 + ((fit?.leg ?? 1) - 1) * stretch
  const desired = standing + 0.89 * (legScale - 1) + (fit ? 0.018 * resting : 0)
  const left = plant(routeGait, -1, sway, hipTurn, leftStep, action?.hipRoll, hipX, legScale)
  const right = plant(routeGait, 1, sway, hipTurn, rightStep, action?.hipRoll, hipX, legScale)
  // Roll broad shoulders forward as the arms settle against the ribs.
  // Two neighbouring sleeves share the 63.2 cm helicopter bench pitch.
  const span = fit ? fit.shoulder - Math.max(0, fit.shoulder + fit.sleeve - 0.305) * (1 - stretch) : 0.209
  const torso = 0.481 + ((fit?.spine ?? 0.481) - 0.481) * (0.42 + 0.58 * stretch)
  const reachScale = 1 + ((fit?.arm ?? 1) - 1) * stretch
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
  // A deliberate duck already hunches the torso. Adding the full pain
  // pose on top would put the forehead and the supporting arm in the door.
  const ducking = headInjury ? ease(duck / 0.42) : 0
  const hunch = headInjury ? 0.17 * (1 - ducking) : 0
  const bend =
    (fit?.lean ?? 0) * stretch * (1 - 0.68 * walk) +
    (fit ? 0.084 * (pose?.backrest ?? 0) : 0) +
    hunch +
    0.71 * duck +
    (action?.lean ?? 0) +
    0.022 +
    0.051 * walk +
    0.145 * run +
    balance * 0.01 * Math.sin(time * 2.25) +
    (action?.pitch ?? 0)
  const tilt =
    (pose?.roll ?? 0) + 0.8 * (sway * 0.86 - bank) - (action?.hipRoll ?? 0) * 0.74 + (fit?.tilt ?? 0) * resting
  const breath = balance * 0.005 * Math.sin(time * 2.28)
  // A rigid rib cage. Pitch and bank the spine, then turn the shoulders
  // around it. Both arm sockets and the pack use these same axes.
  const chestAxes = spineFrame(twist, bend, tilt)
  const { spine, lateralAxis, forward } = chestAxes
  // Let the waist and neck absorb the small extra dip when a leg reaches
  // full extension. Keep both shoulders on the same frame as the vest.
  const give = action ? Math.min(0.019, (desired - hips) * 0.55) : 0
  const lift = (action?.chest ?? 0) + give
  const shoulder = hips + torso * spine[2] + breath + lift
  const neck = action ? shoulder + action.head - action.chest + give * 0.28 : shoulder
  const chestX = hipX + 0.022 + spine[0] * (torso - 0.001),
    chestY = sway + spine[1] * (torso - 0.001)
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
  m.transform = ([a, b, h]) => {
    h *= torso / 0.481
    return place(
      hipX + a * forward[0] + b * lateralAxis[0] + h * spine[0],
      a * forward[1] + b * lateralAxis[1] + h * spine[1] + sway,
      hips + lift + h * (spine[2] + 2 * breath) + b * lateralAxis[2] + a * forward[2],
    )
  }
  if (action && 'turnWaist' in kit) {
    m.stamp(kit.turnWaist(hipTurn - twist, action.hipRoll - tilt, action.hipPitch - action.pitch, lift))
  } else m.stamp(kit.vest)
  const apron = 'apron' in kit && kit.apron?.shop === shop ? kit.apron : undefined
  if (apron) m.stamp(apron.bib)
  if (!far && id === 'ben' && f.day?.jobs.some(j => j.id === 'bell-cabin' || (j.id === 'bell-home' && !j.paid))) {
    for (const side of [-1, 1]) {
      m.tube([.072, side * .094, .5], [.16, side * .072, .407], .009, 0xf4442d, 5)
      m.tube([.16, side * .072, .407], [.173, 0, .29], .009, 0xf4442d, 5)
    }
    m.tube([.152, 0, .285], [.173, 0, .285], .03, 0xffcb5e, 7)
    m.tube([.161, 0, .27], [.161, 0, .195], .012, 0xe4a234, 4)
    m.tube([.161, 0, .206], [.161, .031, .206], .013, 0xffcb5e, 4)
  }
  if (!far && (id === 'lena' || id === 'gus') && f.day &&
      ((f.day.shift?.ceremony && !f.day.shift.alarm && f.day.jobs.some(j => j.id === 'flowers' && j.paid)) ||
       (f.day.morning.season?.keepsakes?.wedding && (f.day.morning.number === 43 || f.day.morning.number === 44)))) {
    // Match the little bunch on each lapel to the turning chest.
    m.tube([.13, -.09, .29], [.139, -.122, .385], .013, 0x518043, 5)
    m.tube([.129, -.117, .38], [.168, -.117, .38], .047, 0xfff6e7, 7)
    m.tube([.168, -.117, .38], [.18, -.117, .38], .023, 0xf3a432, 6)
  }
  if ('pack' in kit && kit.pack) {
    // A soft daypack flattens against the backrest of a road vehicle.
    // Keep the straps and the load on the same moving shoulder frame.
    const body = m.transform
    const pressure = (pose?.backrest ?? 0) * 0.75
    if (pressure) m.transform = ([a, b, h]) => body([a - (a + 0.098) * pressure, b, h])
    m.stamp(kit.pack)
  }
  // The gaze leads a change of direction. Keep the head quieter than the
  // shoulders as the torso turns back against the pelvis.
  const focus = pose?.focus ?? (pose?.look === undefined ? 0 : 1)
  const scan = focus < 1 ? (1 - focus) * ease(1.35 * Math.sin(time * 0.98)) * Math.sin(time * 0.47) : 0
  const turnHead = lead + 0.28 * scan * (action ? 1 - walk : 1) + 0.035 * opposite
  const gaze = (pose?.glance ?? 0) + (headInjury ? 0.25 * turnHead : turnHead)
  const lamp = isPilot(i) && f.mine?.inside ? f.mine.headlamp ?? 1 : 0
  const nodToLamp = lamp > 0 && lamp < 1 ? Math.sin(Math.PI * ease(lamp)) : 0
  const look =
    (fit?.chin ?? 0) * resting +
    (headInjury ? -0.36 + 0.045 * Math.sin(time * 2) : 0) +
    (pose?.look ?? 0) -
    .23 * nodToLamp -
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
  m.stamp('face' in kit ? kit.face(feeling) : kit.head)
  if (pose?.headset && 'headset' in kit) m.stamp(kit.headset)
  if (lamp) {
    // The barrel slides out over the crown stripe, then pivots down.
    // The lens and the pool on the rock share the same warm-up.
    const out = ease(lamp / .78)
    const power = ease((lamp - .32) / .64)
    const tilt = -.23 - .47 * nodToLamp
    const x = -.043 + .174 * out, h = .27 + .067 * out + .08 * Math.sin(Math.PI * out)
    const along = (d: number): Point => [x + Math.cos(tilt) * d, 0, h + Math.sin(tilt) * d]
    m.material = 26
    m.tube([.023, 0, .297], [x, 0, h], .041, 0x354555, 6)
    m.tube(along(-.027), along(.083), .078, 0x293740, 8)
    m.tube(along(.061), along(.081), .081, 0xf38b26, 8)
    m.material = 28
    m.tube(along(.081), along(.107), .059, 0xffed98, 8)
    m.material = 0
    if (m instanceof LiveMesh) m.headlamp = { origin: m.transform(along(.107)), target: m.transform(along(1.107)), power }
  }
  if (apron?.hat && !headInjury) m.stamp(apron.hat)
  // These two meshes are the part we need to see to steer. Track their
  // actual pose while swimming, hanging, ducking or stepping into a cab.
  if (isPilot(i) && m instanceof LiveMesh) {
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
  // The pilot's two panels articulate together, relative to their own
  // shoulder and elbow. Other coats have a separate rigid forearm.
  function dressArm(kit: ReturnType<typeof uniform>, root: Point, end: Point, wrist: Point, side: number) {
    if ('poseSleeve' in kit) {
      kit.poseSleeve(root, end, wrist, side, [hipX, sway, hips + lift], chestAxes, breath)
      m.transform = ([a, b, h]) => place(root[0] + a, root[1] + b, root[2] + h)
      m.stamp(kit.sleeve)
      m.transform = ([a, b, h]) => place(end[0] + a, end[1] + b, end[2] + h)
      m.stamp(kit.cuff)
      return
    }
    const { sleeve, armhole: r } = kit
    const reach = Math.hypot(end[0] - root[0], end[1] - root[1], end[2] - root[2])
    const arm: Point = [(end[0] - root[0]) / reach, (end[1] - root[1]) / reach, (end[2] - root[2]) / reach]
    const out: Point = [side * lateralAxis[0], side * lateralAxis[1], side * lateralAxis[2]]
    const from = chestPoint(0.008, side * (span - 0.85 * r), -0.98 * r)
    // Slope on down from the collar. A bend at the joint itself puffs up.
    const bend = root.map((q, i) => q - spine[i] * 0.42 * r - out[i] * 0.1 * r)
    const flat = Math.hypot(arm[0], arm[2])
    const u = flat ? arm[2] / flat : 1,
      v = flat ? -arm[0] / flat : 0
    const axes: Point[] = [[u, 0, v], [arm[1] * v, flat, -arm[1] * u]]
    // Turn the ring by the shortest way from the arm to its own heading, so
    // the cloth never winds around the joint.
    const ring = (t: number) => {
      const w = Math.min(1, t / shoulderSeam), left = 1 - w, k = 2 * left * w
      const along = shoulderSeam * reach
      const at = [0, 1, 2].map(i => left * left * from[i] + k * bend[i] + w * w * (root[i] + arm[i] * along))
      if (w === 1) return { at: root.map((q, i) => q + arm[i] * t * reach), axes }
      const heading = out.map((q, i) => q * left + arm[i] * w)
      const size = Math.hypot(...heading) || 1
      const h = heading.map(q => q / size)
      const c = h[0] * arm[0] + h[1] * arm[1] + h[2] * arm[2]
      const n = [arm[1] * h[2] - arm[2] * h[1], arm[2] * h[0] - arm[0] * h[2], arm[0] * h[1] - arm[1] * h[0]]
      const turn = ([a, b, d]: Point): Point => {
        const f = (n[0] * a + n[1] * b + n[2] * d) / Math.max(0.05, 1 + c)
        return [a * c + n[1] * d - n[2] * b + n[0] * f, b * c + n[2] * a - n[0] * d + n[1] * f, d * c + n[0] * b - n[1] * a + n[2] * f]
      }
      return { at, axes: axes.map(turn) }
    }
    // A moving mesh is stamped rigidly, so bend the cloth before placing it.
    bentSleeve ??= new Mesh()
    const src = sleeve.data, dst = bentSleeve.data
    dst.length = src.length
    const rings = new Map<number, ReturnType<typeof ring>>()
    for (let i = 0; i < src.length; i += 5) {
      const a = src[i], b = src[i + 1], t = src[i + 2]
      let q = rings.get(t)
      if (!q) rings.set(t, (q = ring(t)))
      const [e, g] = q.axes
      for (let k = 0; k < 3; k++) dst[i + k] = q.at[k] - root[k] + e[k] * a + g[k] * b
      dst[i + 3] = src[i + 3]
      dst[i + 4] = src[i + 4]
    }
    m.transform = ([a, b, h]) => place(root[0] + a, root[1] + b, root[2] + h)
    m.stamp(bentSleeve)
    bone(kit.cuff, end, wrist)
  }
  for (const leg of [left, right]) {
    const { side, fx, fy, ankle, hip, across, up, lift, slope } = leg
    hip[2] += hips
    // The last uphill boot still bears weight as the shoulders turn
    // downhill. Open that knee over the turned toe until the leg extends.
    let out = (pose?.kneeOut ?? 0) + side * (pose?.kneeBias ?? 0)
    if (slope > 0.12) {
      const high = ease((ankle[2] - hip[2] + 0.82) / 0.35)
      const turn = ease((side * fy - 0.08) / 0.53)
      out = Math.max(out, high * ease((slope - 0.12) / 0.65) * (0.84 + 3.4 * turn))
    }
    const knee = bentKnee(hip, ankle, side, fy, out, legScale)
    bone(kit.thigh, hip, knee)
    bone(injury?.kind === 'leg' && injury.side === side && 'splint' in kit ? kit.splint : kit.shin, knee, ankle)
    if (injury?.kind === 'leg' && injury.side === side) m.stamp(dressing('leg'))
    // When the heel comes up behind a folded knee, let the toes trail
    // the shin. Turn about the solved ankle only while clear of the ground.
    let { pitch, level } = leg
    if (lift > 0) {
      const dx = knee[0] - ankle[0],
        dy = knee[1] - ankle[1],
        dz = knee[2] - ankle[2]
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
    if (isPilot(i) && m instanceof LiveMesh) {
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
      (fit?.swing ?? 1) *
      (1 - listen) *
      ((action?.swing ?? walk * Math.cos(cycle - 0.15)) + 0.35 * (gait?.pivot ?? 0) * Math.cos(cycle - 0.4))
    const follow = side * (1 - listen) * (action?.follow ?? walk * Math.sin(cycle - 0.15))
    // At a walk the elbow changes direction before the hand. Keep a
    // soft bend behind the hip and let the forearm fold on its way up.
    const stroll = walk * (1 - pace) * (1 - listen)
    const loose = (pose?.looseArms ?? 0) * (1 - listen) * (1 - busy)
    const root: Point = [
      chestX + span * side * lateralAxis[0],
      chestY + span * side * lateralAxis[1],
      shoulder + (pose?.shrug ?? 0) + side * span * lateralAxis[2] + (0.011 + 0.014 * pace) * swing,
    ]
    const relaxed = 'turnWaist' in kit && action ? (1 - walk) * (1 - listen) * (1 - ease(duck / 0.55)) : 0
    const idle = fit ? resting * (1 - ease(duck / 0.3)) * (1 - listen) * (1 - ease(pose?.reach ?? 0)) : 0
    const loaded = fit && side * fit.shift > 0
    const waist = loaded && fit.rest ? idle : 0
    const hipRest = fit?.rest === 'hip'
    const arm =
      -0.47 * (fit?.elbow ?? 0) * resting +
      idle * (loaded ? -0.047 : 0.063) +
      (action?.raise ?? 0) +
      0.59 * listen -
      0.14 * relaxed +
      0.27 * brake -
      0.33 * side * bank +
      -0.172 +
      stroll * (-0.13 - 0.065 * swing - 0.11 * follow) +
      (0.5 + 0.35 * pace) * swing -
      0.32 * pace +
      0.035 * Math.sin(time * 2.1 + side) * (1 - walk) +
      (pose?.reach ?? 0) * (side > 0 ? 1.18 : 0.45)
    const elbowBend =
      (fit?.elbow ?? 0) * resting +
      idle * (loaded ? 0.025 : -0.051) +
      (action?.fold ?? 0) +
      0.36 +
      0.365 * relaxed +
      1.99 * listen +
      0.13 * brake +
      (pose?.reach ?? 0) * 0.38 +
      0.09 * walk +
      stroll * (0.27 + 0.078 * swing + 0.086 * follow) +
      1.02 * pace +
      (0.18 + 0.26 * pace) * swing +
      (0.15 + 0.07 * pace + 0.11 * loose) * follow -
      loose * (0.07 + 0.09 * pace)
    const forearm = arm + elbowBend
    // Let the relaxed hand hang slightly below the forearm and lag its turn.
    const glove = forearm + 0.13 * follow + loose * (0.1 * follow - 0.15)
    const spread =
      (action?.spread ?? 0) +
      0.19 +
      idle * (loaded ? -0.016 : -0.04) +
      0.056 * relaxed +
      0.05 * pace +
      (0.1 - 0.09 * stroll) * Math.max(0, -swing) +
      0.24 * listen +
      0.41 * brake +
      0.96 * Math.max(0, -side * bank) +
      0.08 * (gait?.pivot ?? 0)
    const lower = 0.04 + 1.72 * Math.max(0, (action?.spread ?? 0) - 0.75) + 0.61 * listen
    // A shallow diagonal carries the elbow clear of the pack on the way
    // back, then brings the hand inward without crossing the midline.
    const plane = twist - side * ((0.13 + 0.065 * pace) * Math.abs(swing) + 0.075 * stroll * Math.min(0, swing))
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
    const elbow = extend(root, 0.312 * reachScale, arm, spread)
    const wrist = extend(elbow, 0.282 * reachScale, forearm, lower)
    // Blend the running glove into the world grip before solving the
    // elbow. The free arm can keep swinging through a one-handed vault.
    // Anchor the supported forearm to the moving chest. A head injury
    // keeps one hand by the temple and the other free to signal.
    const sling = injury?.kind === 'arm' && injury.side === side
    const temple = headInjury && side < 0
    const contact = sling || temple ? 1 : side > 0 ? rightGrip : leftGrip
    const weight = contact + (1 - contact) * waist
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
      const holding = side === (pose.propSide ?? -1) && !sling && !temple
      const goal: Point = sling
        ? chestPoint(fit ? 0.113 + fit.depth : 0.242, -0.094 * side, -0.147)
        : temple
          ? headPoint(0.066, -0.16, 0.134, true)
          : (pose.hand?.(side) ?? [0, 0, 0])
      let tip = 0
      if (holding && pose.toMouth && fit) {
        const mouth = headPoint(0.157, 0.005, mouthHeight(fit), true)
        tip = liftToMouth(goal, mouth, side, pose.toMouth, pose.prop === 'mug')
      }
      // Both hands follow the eyes, wherever the head has turned.
      const eyes = !sling && !temple && fit ? pose.toEyes ?? 0 : 0
      if (eyes) {
        const lens = headPoint(eyepiece.x, side * eyepiece.y, eyepiece.z, true)
        for (let k = 0; k < 3; k++) goal[k] += (lens[k] - goal[k]) * eyes
      }
      const greeting =
        wave && fit && hello && side > 0 && !pose.prop && pose.hips === undefined && pose.hand
          ? ease(reply / 0.25) * ease((hello.end - hello.reply - reply) / 0.28)
          : 0
      if (greeting && hello) {
        const lift = greeting
        const high = hello.id === 'lucia' || hello.id === 'kit'
        goal[2] += lift * (high ? 0.25 : hello.id === 'nina' ? 0.06 : hello.id === 'hugh' ? 0.17 : 0.125)
        goal[0] -= lift * (high ? 0.147 : 0.069)
        goal[1] += lift * (0.064 + (high ? 0.07 : 0.026) * Math.sin(reply * 15.3))
      }
      const pull = sling || temple ? 1 : (pose.elbowDown ?? 0)
      const recovery = pose.recovery ?? 0
      const flare = pose.elbowOut ?? 0
      // In breaststroke the elbows stay wide while the hands come
      // together. Never carry a sleeve over the back of the helmet.
      const pole = [
        -0.6 + 0.43 * pull + 0.183 * recovery - 0.61 * flare,
        -0.48 - 0.52 * pull + 0.526 * recovery,
        (0.86 - 0.51 * pull + 0.14 * recovery + 1.13 * flare) * side,
      ]
      // Rest loose fingers against the outside of the hip or hook the
      // thumb near the belt. Let a real grip take over from that point.
      if (waist && fit) {
        const rest = hipRest ? chestPoint(0.048, side * (fit.hip + 0.017), 0.064 - torso)
          : chestPoint(0.13, side * fit.hip * 0.54, 0.091 - torso)
        const blend = (weight - contact) / weight
        for (let i = 0; i < 3; i++) goal[i] += (rest[i] - goal[i]) * blend
        pole[0] += ((hipRest ? -0.91 : -0.6) - pole[0]) * blend
        pole[1] += (-0.75 - pole[1]) * blend
        pole[2] += (side * (hipRest ? 0.42 : 0.6) - pole[2]) * blend
      }
      // Keep the elbow down relative to the torso, even when the
      // patient is leaning back across the pilot’s arms.
      const hint = !sling && !temple && pose.elbowPole?.(side)
      if (hint) {
        pole[0] = hint[0]
        pole[1] = hint[2]
        pole[2] = hint[1]
      }
      if (temple) {
        // Fold forward in a seat, keeping the hand against the dressing
        // without pointing the elbow through the glass or into a neighbour.
        const tuck = Math.max(pose.backrest ?? 0, ease(-flare / 0.45), ducking)
        pole[0] += 0.72 * tuck
        pole[2] += (0.08 * side - pole[2]) * tuck - 0.36 * side * ducking
      }
      if (sling) {
        const axis = (i: number) => -0.17 * forward[i] - spine[i] + 0.35 * side * lateralAxis[i]
        pole[0] = axis(0)
        pole[1] = axis(2)
        pole[2] = axis(1)
      }
      if (weight < 1) {
        const rimX = goal[0],
          rimZ = goal[2]
        const free = extend(wrist, 0.062, glove, lower)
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
      // Match the two swinging segments as the hand lets go. Switching
      // straight to the common reach length pops a tall or short elbow.
      const scale = 1 + (reachScale - 1) * (1 - ease(weight))
      const reach = limbReach(
        [0, 0],
        [(goal[0] - root[0]) * 10, (goal[2] - root[2]) * 10],
        3.12 * scale,
        2.82 * scale + 0.62 - 0.09 * weight,
        (goal[1] - root[1]) * 10,
      )
      // Carry the bend plane from a forward reach to a low, outside
      // grip. A fixed pole can line up with a rail behind the shoulder
      // and reverse the elbow as the climber lets go.
      const [ahead, up, out] = reach.axis
      const outside =
        ease((out * side) / 0.54) * ease((0.54 - ahead) / 0.54) * ease(weight / 0.72) * (1 - ease(recovery / 0.18))
      if (outside && !hint) {
        pole[0] += outside * (-0.66 - pole[0])
        pole[1] += outside * (-1 - pole[1])
        pole[2] += outside * (-0.025 * side - pole[2])
      }
      const levelGrip = sling || temple ? 0 : (pose.levelGrip ?? 0)
      if (levelGrip) {
        // Hang the elbow just outside the handle and let it follow
        // a tenth of the shoulder's sway. The elbow moves on a
        // circle perpendicular to the reach, in the solver's decimetres.
        const target = 0.9 * reach.length * out + 0.19 * side
        const span = Math.max(0.001, reach.radius * Math.hypot(ahead, up))
        const lateral = Math.max(-0.9, Math.min(0.9, (target - reach.center[2]) / span))
        const down = Math.sqrt(1 - lateral * lateral)
        pole[0] += (up * down - pole[0]) * levelGrip
        pole[1] += (-ahead * down - pole[1]) * levelGrip
        pole[2] += (lateral - pole[2]) * levelGrip
      }
      if (wall && block) {
        const gap = wall.gap - wall.x * root[0] - wall.y * root[1]
        const clear = ease((0.32 - gap) / 0.23) * block
        pole[0] -= clear * 0.86 * wall.x
        pole[1] -= clear * 0.35
        pole[2] -= clear * 0.86 * wall.y
      }
      const arm = limbOnBend(reach, pole)
      const bent: Point = [root[0] + arm.joint[0] / 10, root[1] + arm.jointDepth! / 10, root[2] + arm.joint[1] / 10]
      const hand: Point = [root[0] + arm.end[0] / 10, root[1] + arm.endDepth! / 10, root[2] + arm.end[1] / 10]
      let grip = far || sling || temple ? undefined : pose.grip?.(side)
      if (!far && holding) {
        if (pose.prop === 'ball') drawBallHand(m, hand, bent, place, true, weight)
        else if (pose.ballFingers) drawBallHand(m, hand, bent, place, false, weight, pose.ballFingers)
        else if (pose.prop) {
          // Raised lenses turn and tilt with the head, not the wrist.
          const raised = !eyes ? place : (x: number, y: number, z: number) => {
            const p = headPoint(eyepiece.x + x - hand[0], -eyepiece.y + y - hand[1], eyepiece.z + z - hand[2], true)
            return place(x + (p[0] - x) * eyes, y + (p[1] - y) * eyes, z + (p[2] - z) * eyes)
          }
          if (contact > 0.43) drawProp(m, pose.prop, hand, raised, side, tip)
          grip = propGrip(pose.prop, ease(contact / 0.8), tip)
        }
      }
      const wristGap = 0.16 + 0.105 * flare * weight
      const cuff: Point = [
        hand[0] + (bent[0] - hand[0]) * wristGap,
        hand[1] + (bent[1] - hand[1]) * wristGap,
        hand[2] + (bent[2] - hand[2]) * wristGap,
      ]
      dressArm(kit, root, bent, cuff, side)
      if (pose.torch?.side === side) {
        m.transform = ([a, b, h]) => place(hand[0] + a, hand[1] + b, hand[2] + h)
        m.tube([0, 0, -.093], [0, 0, .125], .037, 0xd88434, 7)
        m.tube([0, 0, .09], [0, 0, .153], .053, 0x292d38, 7)
        if (flash(pose.torch.time)) {
          // The lens stays legible at flight scale, just like the skid lights.
          const r = Math.min(.72, Math.max(.052, 2 / m.pixelsPerMetre))
          m.material = 28
          m.box(-r, -r, .155, 2*r, 2*r, r, 0xffffdc)
          m.material = 0
        }
      }
      if (sling) {
        bone(dressing('arm'), bent, cuff)
        m.transform = ([a, b, h]) => place(a, b, h)
        const start = chestPoint(0.045, -(fit ? span * 0.62 : 0.139) * side, 0.043)
        if (fit) {
          const arc = chestPoint(fit.depth * 0.9, -0.117 * side, -0.019)
          m.tube(start, arc, 0.027, gauze, 6)
          m.tube(arc, cuff, 0.027, gauze, 6)
        } else m.tube(start, cuff, 0.027, gauze, 5)
      }
      if (far) continue
      if (greeting && 'signal' in kit && hello) {
        const swing = (0.21 + (hello.id === 'kit' ? 0.29 : 0.18) * Math.sin(reply * 15.3 - 0.46)) * greeting
        const a = Math.cos(swing),
          b = Math.sin(swing)
        const hinge = Math.atan2(Math.hypot(hand[0] - bent[0], hand[1] - bent[1]), hand[2] - bent[2])
        const lean = hinge * (1 - 0.78 * greeting)
        const ca = Math.cos(lean),
          sa = Math.sin(lean)
        m.transform = ([x, y, z]) => {
          const up = z * ca - x * sa
          return place(hand[0] + x * ca + z * sa, hand[1] + y * a + up * b, hand[2] + up * a - y * b)
        }
        m.stamp(kit.signal)
        continue
      }
      // The wrist folds over a horizontal lip. The palm stays flat
      // as the elbow comes around it during a pull-up.
      hold(m, kit.hand, place, hand, bent, side, (pose.palm ?? 0) * weight, grip)
      continue
    }
    dressArm(kit, root, elbow, wrist, side)
    if (!far) {
      const hand = extend(wrist, 0.062, glove, lower)
      const hinge: Point = loose ? [
        elbow[0] + loose * (wrist[0] - elbow[0]),
        elbow[1] + loose * (wrist[1] - elbow[1]),
        elbow[2] + loose * (wrist[2] - elbow[2]),
      ] : elbow
      hold(m, kit.hand, place, hand, hinge, side, 0)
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
  if (line.bunk) return // Built into the exposed room's furniture.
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

function answering(side: number, time: number): BoardingPose {
  const lift = ease(time / .38) * ease((1.77 - time) / .4)
  return {
    torch: { side, time }, reach: 0, duck: 0,
    gripWeight: s => s === side ? 1 : 0,
    hand: () => [.26, side * (.3 + .1 * lift), .91 + .78 * lift],
  }
}

export function activity(
  m: Mesh, f: Flight, wind: number, view?: View, roomsOnly = false, level = f.rooms?.level,
  throughGlass?: ReadonlySet<object>,
) {
  const density = m.pixelsPerMetre
  const rest = f.day?.jobs.find(j => j.rescue?.resting !== undefined)?.rescue
  const sisters = f.day?.shift?.firstWeek?.seen.includes('atBakery') && sistersAtCounter(f)
  const gate = f.day && !f.region && gateRepair(f.day.morning) && (!view || inFrame(view, 42, 517, 1, 3))
  const fitted = !!gate && !!f.day?.jobs.some(j => j.id === 'shears' && j.paid)
  const watch = f.day && !f.region && !roomsOnly && (!view || inFrame(view, -27, -94, 1, 26)) && millWatch(f.day)
  const marked = watch ? watchTime(watch, f.time) : 0
  const reply = f.day?.jobs.find(j => j.rescue?.stage === 'search' &&
    j.rescue.torch !== undefined && f.time - j.rescue.torch < 1.77)?.rescue
  for (const person of f.staff) {
    // Keep the photographer’s hands and camera out of the exposure.
    if (view?.photographer === person.profile.id) continue
    if (belowRidge(person) !== f.mine.inside) continue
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
    const wedding = f.day?.shift?.ceremony && !f.day.shift.alarm && f.day.shift.ceremony
    worker(
      m,
      f,
      [x, y, z, yaw, jacket],
      index,
      lift && lift.operating ? sawyer(lift, f.time) :
      sisters && (j === sisters.hana || j === sisters.june) && j.elapsed < 7.2 ? embrace(person, j.elapsed) :
      wedding && (person.profile.id === 'kit' || person.profile.id === 'gus') ?
        weddingPose(person.profile.id, wedding, f.time, workingPose(person, f.time), f.day?.shift?.firstWeek?.turn) :
      reply?.id === person.profile.id ? answering(person.injury?.kind === 'arm' ? -person.injury.side : 1, f.time - reply.torch!) :
      rest?.id === person.profile.id && person.injury ? restingPose(person.injury, f.time - rest.resting!) :
      (gate && f.conversation?.id !== person.profile.id && gatePose(person, f.time, fitted)) ||
      (watch && f.conversation?.id !== person.profile.id && firePose(person, f.day!, marked)) ||
      (person.profile.id === 'ken' && kenRelay(f, person)?.pose) ||
      (f.day && partnerPose(m,person)) || surprise(f.pepper, person, workingPose(person, f.time,
        f.conversation?.id === person.profile.id ? f.conversation : undefined)),
      person.profile.id,
      undefined,
      person.injury,
      j?.inside && !j.level && !person.injury ? j.inside.id : undefined,
      2 ** (view?.binoculars?.stops ?? 0),
    )
    if (m instanceof LiveMesh) m.markSubject(person, start)
    // A wall between the camera and the pilot fades with its contents.
    if (doorway && m instanceof LiveMesh) m.part(start, j!.inside, m.length)
  }
  m.pixelsPerMetre = density
  m.material = 0
  m.transform = (p) => p
  if (throughGlass || f.mine.inside) return
  const d = f.pepper
  if (d && (!d.ride || d.ride.stage === 'approach') &&
      (!roomsOnly || f.rooms?.contains(d.x, d.y, d.z, level)) &&
      (!view || inFrame(view, d.x, d.y, d.z + 0.43, 1.4))) {
    if (view) m.pixelsPerMetre = density * localScale(view, d.x, d.y, d.z)
    drawDog(m, f, d, true)
    m.pixelsPerMetre = density
  }
  if (roomsOnly) return
  if (f.day?.shift && !f.region) completedBuildings(m, f, view)
  if (gate) musterGate(m, f.time, fitted)
  if (watch) fireHose(m, f.day!, f.time, marked)
  if (f.day?.shift?.ceremony && !f.day.shift.alarm && !f.region && (!view || inFrame(view, 628, 6, 1, 9)))
    dressPier(m)
  if (f.day?.shift && !f.region && (!view || inFrame(view, picnic.x, picnic.y, picnic.h, 2)) && f.staff.some(atBreakfast)) setBreakfast(m)
  if (!f.region && exposedLot(f.rooms, view) !== turnoff && (!view || inFrame(view, turnoff.x, turnoff.y, turnoff.z + 3, 7))) {
    const start = m instanceof LiveMesh ? m.length : 0
    turnoffRoof(m, f.day?.shift?.cabin)
    if (m instanceof LiveMesh) m.part(start, turnoff, m.length)
  }
  const { gym, helipad } = f.parking.upgrades
  if (gym && (!view || inFrame(view, pullUpBar.x + 1, pullUpBar.y, pullUpBar.z + 1, 4))) {
    if (!gymMesh) outdoorGym(gymMesh = new Mesh())
    m.stamp(gymMesh)
  }
  if (helipad && (!view || inFrame(view, cabinClearing.x, cabinClearing.y, cabinClearing.z + 2, 16))) {
    if (!homePadMesh) {
      homePadMesh = new Mesh()
      homeFuel(homePadMesh)
      // The hilltop pad is in the moving mesh. Leave enough depth
      // between it and the H for the oblique flight camera.
      landingPad(homePadMesh, cabinPad, .012)
    }
    m.stamp(homePadMesh)
    windsock(m, wind, f.time, cabinMast)
  }
  const b=f.ball
  if (b && b.ripples.length && m instanceof LiveMesh) drawRipples(m,b.ripples,waterLevel(b.ripples[0].x, b.ripples[0].y))
  if (b && (b.place==='ground'||b.place==='flying') && (!view || inFrame(view,b.x,b.y,b.z,.17))) looseBall(m,b)
  if (b) {
    const tray = ballsAtHome(f)
    const { x, y, z } = tray.ballTray
    if (!view || inFrame(view, x, y, z, .35)) drawBallTray(m, b, tray)
    for (const ball of b.strays) if (!view || inFrame(view,ball.x,ball.y,ball.z,.17)) looseBall(m,ball)
  }
  if (f.dog && (!view || inFrame(view, f.dog.x, f.dog.y, f.dog.z + 0.43, 1.42))) {
    if (view) m.pixelsPerMetre = density * localScale(view, f.dog.x, f.dog.y, f.dog.z)
    drawDog(m, f, f.dog)
    m.pixelsPerMetre = density
  }
  // Two high-visibility fabric strips on the ground beside the survivor.
  // Follow the glade's slope and leave the centre clear for the skids.
  const signal = !nightSearch(f.day) && f.day?.jobs.find(job => job.rescue?.call === 'sar' && job.rescue.stage === 'search')?.rescue
  if (signal) {
    const a = f.staff.find(p => p.profile.id === signal.id)
    if (a && !f.carry && (!view || inFrame(view, a.x, a.y, a.z, 6))) {
      const corner = (dx: number, dy: number, dz: number): Point => {
        const x = a.x + dx, y = a.y + 2.7 + dy
        return [x, y, f.ground(x, y) + dz]
      }
      for (const [w, h, z] of [[2.1, .43, .09], [.43, 2.1, .12]])
        m.quad(corner(-w, -h, z), corner(w, -h, z), corner(w, h, z), corner(-w, h, z), 0xff531d)
    }
  }
  if (f.day?.jobs.some(job=>job.rescue?.call==='woods') && (!view || inFrame(view,lastSeen.x,lastSeen.y,0,2))) {
    const start = m instanceof LiveMesh ? m.length : 0
    m.stamp(fieldPack ??= pack())
    if (m instanceof LiveMesh) m.markSubject(lastSeen, start)
  }
  yardLines(m, f, view)
  if (!view || inFrame(view, signalMast.x, signalMast.y, signalMast.h-1, 4)) windsock(m,wind,f.time)
}

let gymMesh: Mesh | undefined, homePadMesh: Mesh | undefined

type Structure = (model: Mesh, lit: boolean) => void
const structures = new Map<Structure, Mesh[]>()

function completedBuildings(m: Mesh, f: Flight, view?: View) {
  const { shelter, lodge: beds } = f.parking.upgrades
  const day = f.day!
  const home = day.shift?.favors?.displayed ?? day.morning.season?.town?.work.displayed
  if (!shelter && !beds && !home?.includes('lamp')) return
  function draw(build: Structure, key?: object, lit = false) {
    let choices = structures.get(build)
    if (!choices) structures.set(build, choices = [])
    let model = choices[Number(lit)]
    if (!model) {
      model = choices[Number(lit)] = new Mesh()
      build(model, lit)
    }
    const start = m instanceof LiveMesh ? m.length : 0
    m.stamp(model)
    if (key && m instanceof LiveMesh) m.part(start, key, m.length)
  }
  if (shelter && (!view || inFrame(view, campRoof.x, campRoof.front + 2, 2, 5))) {
    draw(shelterFrame)
    draw(shelterTop, campRoof)
  }
  if (beds && (!view || inFrame(view, bunkhouse.x, bunkhouse.y, 2, 6))) draw(lodge, bunkhouse, isNight(f))
  if (home?.includes('lamp') && exposedLot(f.rooms, view) !== turnoff &&
      (!view || inFrame(view, turnoff.x, turnoff.y, turnoff.z + 2, 7))) draw(porchLamp, turnoff, isNight(f))
}

// Leave the mouth on its yoke. The first band folds over the lower
// edge of the hoop and the unsupported cloth collapses as it hangs.
export function windsock(m:Mesh,wind:number,time:number, mast: Pick<typeof signalMast, 'x' | 'y' | 'h'> = signalMast) {
  const {x,y,h}=mast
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
