import { weddingCameraPose } from './wedding.ts'
import { sandingPose, workbench } from './tableLeaf.ts'
import { carryingTrays } from './bread.ts'
import { carryingRolls } from './neighbors.ts'
import { cockpitMap } from './vehicleGoods.ts'
import { opened } from './community.ts'
import { greetPose } from './greeting.ts'
import { platform } from './linePlatform.ts'
import { drawHose } from './hoseModel.ts'
import { aircraftFittings } from './aircraftFittings.ts'
import { basis, flightSeat, utilityShip } from './aircraft.ts'
import { atDoor, capturePose } from './poseTransfer.ts'
import { wake } from './swim.ts'
import { streamSurface } from './mineWater.ts'
import { fitCollar, drawPilotHarness, drawRescueCollar, suspendedPose } from './rescueWinchModel.ts'
import { drawRappel, hanging, ontoLine, skidOffset, takeWeight } from './rappel.ts'
import { pilotPose } from './footwork.ts'
import { millFor, operatorSpot } from './millStation.ts'
import { craneDesk, leverTip, operator } from './lumber.ts'
import { carryPose, passengerSeat } from './carryPose.ts'
import type { Passenger } from './passenger.ts'
import { bagModel, drawBag, handlingBag, tendCargoPose } from './medicalBag.ts'
import { sliderOpen } from './supplies.ts'
import { benchPitch, bootTimes, frontDoor, rearOpening, rearSeat, slider, tread } from './boarding.ts'
import { climbingLine, traveller, type BoardingPose } from './crew.ts'
import { drawDoors, handleGrip, hingeGrip, slideOffset, slideTravel, takeGlass, type Leaf } from './doors.ts'
import type { Flight, Point } from './flight.ts'
import { ease } from './gait.ts'
import type { LiveMesh, Mesh } from './geometry.ts'
import { crossingTime, pilotId } from './pilot.ts'
import { fallPose } from './fallPose.ts'
import { dipBars, pullUpBar } from './district.ts'
import { outdoorPose } from './traversalPose.ts'
import { wakeTime } from './daybook.ts'
import { petPose } from './pepper.ts'
import { ballPose } from './ballPose.ts'
import { dogOnSeat } from './dogs.ts'
import { dogDoorPose, makeRoom, riding } from './dogRide.ts'

const cabinOrigin = { x: 0, y: 0, z: 0, focus: 0 }
const ivory = 0xfff0c9,
  rubber = 0x1a2529,
  alloy = 0xa4aca8
const sill = -0.61,
  rail = 0.773,
  hinge = 1.23,
  frontEdge = 0.025,
  doorHandle = frontEdge + 0.067,
  doorSkin = 1.022
const widthAt = (z: number) => 1 - 0.082 * z
const skin = (x: number, z: number, offset = 0): Point => [x, widthAt(z) + offset, z]
type Builder = new () => Mesh

// Use the same cross section for the roof, sill, door edges and first
// row of windscreen facets. No cuts through the glazing or the seat.
function ring(x: number, w: number, h: number, z: number): Point[] {
  return [
    [x, w, z],
    [x, widthAt(rail) * w, z + rail * h],
    [x, 0.63 * w, z + 0.886 * h],
    [x, 0, z + 0.914 * h],
    [x, -0.63 * w, z + 0.886 * h],
    [x, -widthAt(rail) * w, z + rail * h],
    [x, -w, z],
    [x, -widthAt(sill) * w, z + sill * h],
    [x, -0.62 * w, z - 0.89 * h],
    [x, 0, z - 0.94 * h],
    [x, 0.62 * w, z - 0.89 * h],
    [x, widthAt(sill) * w, z + sill * h],
  ]
}

function leaf(MeshType: Builder, side: number, front: boolean, paintColor: number): Leaf {
  const start = front ? frontEdge : -1.625,
    end = front ? hinge : -0.275
  const panel = new MeshType()
  panel.material = 5
  // The frame rolls around the corners of the glazing. Return the edge
  // of the pressed panel to the inside so the open door has thickness.
  const rounded = (a: number, b: number, lo: number, hi: number, r: number, d: number) => [
    skin(a + r, lo, d),
    skin(b - r, lo, d),
    skin(b, lo + r, d),
    skin(b, hi - r, d),
    skin(b - r, hi, d),
    skin(a + r, hi, d),
    skin(a, hi - r, d),
    skin(a, lo + r, d),
  ]
  function band(a: Point[], b: Point[], color: number) {
    for (let i = 0; i < 8; i++) {
      const j = (i + 1) % 8
      panel.quad(a[i], a[j], b[j], b[i], color)
    }
  }
  const rim = rounded(start, end, sill, rail, 0.009, 0)
  const paint = front ? paintColor : ivory
  const waist = front ? -0.145 : -0.055
  const pane = rounded(start + 0.085, end - 0.088, waist + 0.015, rail - 0.08, 0.1, -0.008)
  // Raked forward light and a divided rear slider.
  if (front) {
    pane[3][0] -= 0.134
    pane[4][0] -= 0.134
    pane[5][0] += 0.02
  }
  const liner = rounded(start, end, sill, rail, .009, -.052)
  const lip = pane.map(([x, , z]) => skin(x, z, -.052))
  band(rim, liner, paint)
  band(rim, pane, paint)
  band(liner, lip, 0xabae9c)
  band(lip, pane, paint)
  if (front) {
    panel.quad(
      skin(start, sill, 0.007),
      skin(end, sill, 0.007),
      skin(end, -0.505, 0.007),
      skin(start, -0.31, 0.007),
      ivory,
    )
  }
  if (!front) {
    panel.transform = ([x, d, z]) => skin(x, z, d)
    panel.box(-.99, -.058, waist, .08, .07, rail - waist - .06, ivory)
    panel.transform = p => p
  }
  const x = front ? doorHandle : end - 0.285
  // Bridge the latch to the skin while keeping the hand contact fixed.
  panel.box(x, 1.013, -.26, .19, .062, .043, rubber)
  panel.box(x - .019, .94, -.319, .242, .036, .084, 0x858b84)
  panel.box(x, 0.929, -0.303, 0.194, 0.063, 0.049, rubber)
  // The existing translucent pass for the rotor also handles tinted glazing.
  // Stamp glass after the occupant and all opaque cabin fittings.
  panel.material = 6
  for (let i = 2; i < 8; i++) {
    panel.vertex(pane[0], 0x28526a)
    panel.vertex(pane[i - 1], 0x28526a)
    panel.vertex(pane[i], 0x28526a)
  }
  return {
    face: side > 0 ? 'right' : 'left',
    motion: front ? 'hinge' : 'slide',
    start,
    end,
    bottom: sill,
    top: rail,
    outside: doorSkin,
    inside: 0.61,
    panel,
  }
}

export function aircraftCabin(MeshType: Builder, body: Mesh, aft: (j: number) => Point) {
  const { filler: fillerX, paint: orange } = utilityShip
  const back = -1.725
  const glass = new MeshType()
  glass.material = 6
  const leaves: Leaf[] = []
  const profiles = [
    Array.from({ length: 12 }, (_, j) => aft(j)),
    ring(back, 1, 1, 0),
    ring(-0.275, 1, 1, 0),
    ring(hinge, 1, 1, 0),
    ring(1.31, 0.956, 0.991, -0.025),
    ring(1.68, 0.881, 0.671, -0.251),
    ring(2.115, 0.736, 0.474, -0.347),
    ring(2.485, 0.51, 0.312, -0.418),
    ring(2.62, 0.26, 0.121, -0.481),
  ]
  // The windshield ends at the brow of a distinct short nose. Keep
  // three curved bands around each corner rather than one flat plane.
  for (const j of [0, 6]) {
    profiles[3][j] = skin(hinge, -0.146)
    if (j === 6) profiles[3][j][1] *= -1
    profiles[4][j][0] = 1.472
    profiles[4][j][2] = -0.159
    profiles[5][j][0] = 1.64
    profiles[5][j][2] = -0.255
  }
  const brow = profiles[4],
    chin = profiles[5]
  for (let j = 1; j <= 5; j++) {
    const d = Math.abs(j - 3)
    brow[j][0] = 1.433 - 0.062 * d
    brow[j][2] = 0.884 - 0.033 * d
    chin[j][0] = 1.842 - 0.073 * d
    chin[j][2] = -0.009 - 0.058 * d
    profiles[6][j][2] = -0.106 - 0.075 * d
    profiles[7][j][2] = -0.293 - 0.042 * d
  }
  for (let i = 1; i < profiles.length; i++) {
    const a = profiles[i - 1],
      b = profiles[i]
    for (let j = 0; j < 12; j++) {
      const k = (j + 1) % 12
      if ((i === 2 || i === 3) && [0, 5, 6, 11].includes(j)) continue
      const window = i === 5 && j >= 1 && j <= 4
      const m = window ? glass : body
      const color = window
        ? j === 1 || j === 4
          ? 0x1a4261
          : 0x5984a6
        : i <= 3 && (j === 0 || j >= 5)
          ? ivory
          : orange
      m.quad(a[j], b[j], b[k], a[k], color)
    }
  }
  const end = profiles[8]
  for (let i = 2; i < 12; i++) for (const p of [end[0], end[i - 1], end[i]]) body.vertex(p, orange)
  body.tube(brow[3], chin[3], 0.025, orange, 5)
  for (const side of [1, -1]) {
    leaves.push(leaf(MeshType, side, false, orange))
    leaves.push(leaf(MeshType, side, true, orange))
    body.transform = ([x, y, z]) => [x, y * side, z]
    body.quad(skin(back, sill), skin(-1.625, sill), skin(-1.625, rail), skin(back, rail), ivory)
    body.box(-1.886, 0.958, 0.7, 1.626, 0.059, 0.044, ivory)
    body.quad(skin(-0.275, sill), skin(frontEdge, sill), skin(frontEdge, rail), skin(-0.275, rail), ivory)
    // Step between the skid and deck. Keep the struts below the doorway.
    body.box(-1.32, 0.987, -1.046, 1.95, 0.26, 0.058, rubber)
    // Stop the trim short of both rubber end faces.
    body.box(-1.31, 1.22, -1.04, 1.93, 0.029, 0.029, alloy)
    for (const x of [-0.75, 0.47]) body.tube([x, 0.99, -1.38], [x, 1.13, -1.04], 0.041, rubber, 5)
  }
  // Fit the filler to the sloping skin behind the left slider. Both
  // the close and flight meshes inherit it from the fixed fuselage.
  const aftEdge = profiles[0][6], seam = profiles[1][6]
  body.transform = ([x, y, z]) => {
    const u = (x - seam[0]) / (aftEdge[0] - seam[0])
    const skinY = seam[1] + u * (aftEdge[1] - seam[1]) + 0.082 * (z - u * aftEdge[2])
    return [x, skinY + y, z]
  }
  body.tube([fillerX, 0.004, -0.205], [fillerX, -0.012, -0.205], 0.079, 0x535752)
  body.tube([fillerX, -0.012, -0.205], [fillerX, -0.018, -0.205], 0.055, 0xd9a343)
  body.transform = p => p
  return outfitCabin(MeshType, body, leaves, glass, back, true)
}

// One set of physical contacts for the limbs and the cockpit furniture.
// Foot coordinates put the heel 97 mm behind the ankle at zero pitch.
const pedals = { x: 1.303, spread: 0.152, floor: 0.892, pitch: 0.57 }
const cyclic = { x: 0.957, y: 0, z: 1.553, pivotX: 1.174, pivotZ: 0.907, travel: 0.311 }
const collective = { x: 0.752, y: -0.311, z: 1.373, pivotX: 0.335, pivotZ: 1.01, travel: 0.818 }

function controlModel(MeshType: Builder, grip: typeof cyclic) {
  const mesh = new MeshType()
  mesh.material = 5
  const x = grip.x - grip.pivotX, z = grip.z - grip.pivotZ
  const half = 0.079 / Math.hypot(x, z)
  const end: Point = [x * (1 - half), 0, z * (1 - half)]
  mesh.tube([0, 0, 0], end, 0.022, alloy, 5)
  mesh.tube(end, [x * (1 + half), 0, z * (1 + half)], 0.032, rubber, 6)
  return { grip, mesh }
}

// Lower the lever and tip the stick forward as the pilot lets go.
// Leave the other footwell clear when Pepper takes the spare seat.
function drawControls(m: Mesh, cabin: Cabin, side: number, time: number) {
  const place = m.transform
  for (const station of [-1, 1]) {
    const parked = station === side ? ease((time - 0.08) / 0.32) : 1
    for (const { grip, mesh } of cabin.controls) {
      const angle = grip.travel * parked
      const c = Math.cos(angle), s = Math.sin(angle)
      m.transform = ([x, y, z]) => place([
        grip.pivotX + x * c + z * s,
        station * flightSeat.side + grip.y + y,
        grip.pivotZ - 1.45 + z * c - x * s,
      ])
      m.stamp(mesh)
    }
  }
  m.transform = place
}

// Both airframes use the same pilot rig, hand grips and seat positions.
// Keep the flight-scale silhouettes in step with the detailed interior.
export function outfitCabin(MeshType: Builder, body: Mesh, leaves: Leaf[], glass: Mesh, back: number, rearSeats: boolean) {
  const interior = new MeshType()
  interior.material = 5
  if (rearSeats) {
    // One continuous bench lets people scoot across from either slider.
    interior.box(-1.2, -.935, -.56, .475, 1.87, .145, 0x273035)
    interior.box(-1.28, -.919, -.485, .085, 1.838, .695, 0x16202a)
    for (const station of [-1, 0, 1])
      interior.box(-1.264, station * benchPitch - .175, .189, .109, .35, .186, 0x34434b)
  }
  for (const side of [1, -1]) {
    interior.transform = ([x, y, z]) => [x, y * side, z]
    // Bucket seats, harness backs and controls sit behind the actual glass.
    const bucket = flightSeat.x - .25, base = flightSeat.cushion - 1.45
    interior.box(bucket + .034, .327, -.562, .398, .426, base + .417, rubber)
    interior.box(bucket, .29, base - .145, .475, .502, .145, rearSeats ? 0x273035 : 0xb77b45)
    interior.box(bucket - .08, .296, base - .07, .085, .481, .695, rearSeats ? 0x16202a : 0x835d3f)
    interior.box(bucket - .064, .361, base + .604, .109, .35, .186, rearSeats ? 0x34434b : 0xb77b45)
    // The stick goes between the knees. Both stations have a
    // right-hand cyclic and a left-hand lever beside the seat.
    const centre = flightSeat.side
    const lever = centre + collective.y * side
    interior.box(collective.pivotX - 0.076, lever - 0.063, -0.562, 0.136, 0.126, 0.149, rubber)
    const heel = pedals.x - 0.097
    const footrest = pedals.floor - 1.45
    interior.box(1.082, centre - 0.252, footrest - 0.04, 0.377, 0.504, 0.04, 0x39434a)
    interior.box(cyclic.pivotX - 0.049, centre - 0.049, footrest, 0.098, 0.098, 0.053, rubber)
    for (const sign of [-1, 1]) {
      const y = centre + pedals.spread * sign
      const x = heel + 0.226 * Math.cos(pedals.pitch) + 0.023 * Math.sin(pedals.pitch)
      const z = footrest + 0.226 * Math.sin(pedals.pitch) - 0.023 * Math.cos(pedals.pitch)
      interior.tube([x, y - 0.082, z], [x, y + 0.082, z], 0.023, alloy, 6)
      interior.tube([x, y, z], [x + 0.03, y, footrest], 0.018, rubber, 5)
    }
    // The grip is just inside the trailing edge of the cockpit opening.
    interior.tube([0.045, 0.939, -0.183], [0.045, 0.898, 0.314], 0.028, alloy, 5)
    interior.tube([0.045, 0.898, 0.314], [0.002, 0.965, 0.314], 0.028, rubber, 5)
    interior.tube([0.045, 0.939, -0.183], [0.002, 1.009, -0.183], 0.028, rubber, 5)
    if (!rearSeats) {
      // A single pedestal between the pedals leaves the chin clear.
      interior.box(1.27, 0, -0.564, 0.195, 0.126, 0.53, rubber)
      if (side > 0) {
        interior.tube([1.17, 0, -0.119], [1.59, 0, -0.197], 0.249, rubber, 10)
        interior.tube([1.153, 0, -0.119], [1.17, 0, -0.119], 0.184, 0x495864, 10)
      }
      continue
    }
    // Leave a continuous footwell under the instrument panel.
    interior.box(1.27, 0, -0.562, 0.195, 0.126, 0.44, rubber)
    interior.quad([1.23, 0, 0.039], [1.23, 0.68, -0.072], [1.61, 0.68, -0.164], [1.75, 0, -0.121], rubber)
    interior.quad([1.23, 0, 0.039], [1.23, 0.68, -0.072], [1.311, 0.68, -0.235], [1.311, 0, -0.235], 0x192832)
    interior.quad(
      [1.23, 0.68, -0.072],
      [1.61, 0.68, -0.164],
      [1.61, 0.68, -0.235],
      [1.311, 0.68, -0.235],
      rubber,
    )
  }
  interior.transform = (p) => p
  interior.box(back + 0.021, -0.988, sill, 1.235 - back, 1.976, 0.048, 0x212527)
  interior.box(back - 0.031, -0.876, sill, 0.048, 1.752, 1.34, 0x1e303a)
  // Render all four frames and both interior skins before any glass.
  // A front pane must never write depth over the far door or handle.
  const glazing = {
    body: glass,
    leaves: leaves.map(leaf => ({ ...leaf, panel: takeGlass(MeshType, leaf.panel) })),
  }
  const shut = new MeshType()
  drawDoors(shut, { body, leaves }, 0)
  drawDoors(shut, glazing, 0)
  const distant = new MeshType()
  distant.stamp(body)
  aircraftFittings(body, rearSeats)
  distant.material = 5
  distant.box(back + 0.015, -0.98, -0.57, 1.235 - back, 1.96, 0.06, 0x212527)
  distant.box(back - 0.015, -0.88, -0.49, 0.05, 1.76, 1.31, 0x1e303a)
  return {
    body,
    interior,
    controls: [controlModel(MeshType, cyclic), controlModel(MeshType, collective)],
    leaves,
    glazing,
    glass,
    shut,
    distant,
    bag: bagModel(MeshType),
    freight: {
      relay: bagModel(MeshType,'relay'),
      filters: bagModel(MeshType,'filters'),
      bolts: bagModel(MeshType,'bolts'),
      shears: bagModel(MeshType,'shears'),
    },
    seats: new Map<string, Mesh>(),
    MeshType,
  }
}

type Cabin = ReturnType<typeof aircraftCabin>

// Follow the same hips, boots and gloves between the controls and apron.
// Times run outwards from the seat. Each boot pauses on the fixed step.
export function cockpitPose(
  side: number,
  t: number,
  entering: boolean,
  rear = false,
  groundZ = 0,
  landing?: BoardingPose | 'line',
) {
  const onLine = landing === 'line'
  const stance = onLine ? undefined : landing
  const ramp = (start: number, end: number) => ease((t - start) / (end - start))
  const pivot = ramp(0.16, 0.88)
  const stand = rear ? ramp(.665, 1.374) : ramp(0.93, 1.62)
  const clear = ramp(1.22, 2.19)
  const doorX = rear ? -0.95 : -0.63
  const seatX = rear ? -0.95 : flightSeat.x
  const seated = rear ? 0 : 1 - ramp(0.19, 0.71)
  const settle = rear ? 0 : ramp(1.97, 2.59)
  // Facing in, bear weight over the tread until the inside boot
  // has cleared the seat. On the way out the pilot pivots first.
  const steppingIn = entering && !rear
  const overStep = steppingIn ? ramp(0.66, 1.04) * (1 - ramp(1.135, 1.614)) : 0
  const knees = steppingIn
    ? 0.354 * ramp(0.28, 0.59) * (1 - ramp(0.67, 0.895)) - 0.34 * ramp(0.76, 0.963) * (1 - ramp(1.345, 1.62))
    : (entering ? 0.46 : 0.18) * ramp(0.21, 0.67) * (1 - ramp(1.04, 1.52))
  // Step out past the jamb before moving aft to take the line. Keep
  // the planted feet and bracing hand in the same aircraft frame.
  const back = onLine ? ramp(1.32, 2.18) : ramp(0.98, 2.12)
  const x = rear ? seatX : seatX + (0.364 - seatX) * pivot - 0.83 * back - 0.164 * settle
  const offset = rear ? (benchPitch - flightSeat.side) * (1 - pivot) : 0
  const y = flightSeat.side + offset + 0.25 * pivot + 0.44 * stand + 0.322 * clear + 0.173 * overStep +
    (onLine ? skidOffset * ramp(.96, 1.86) : 0)
  const yaw = ((side * Math.PI) / 2) * (entering ? -ramp(0.69, 1.97) : pivot)
  const c = Math.cos(yaw),
    s = Math.sin(yaw)
  const local = (a: number, b: number, z: number): Point => [
    (a - x) * c + (b - y) * side * s,
    -(a - x) * s + (b - y) * side * c,
    z,
  ]
  const lean = entering && !rear ? ramp(1.795, 2.26) * (1 - ramp(2.615, 2.81)) : 0
  const stepUp = entering && !rear ? ramp(1.595, 1.97) * (1 - ramp(2.166, 2.37)) : 0
  // Both grips travel with the leaf around its real hinge.
  function latch(outside: boolean) {
    const [a, b] = hingeGrip(hinge, doorSkin, doorHandle + 0.095, outside ? 1.091 : 0.916, frontDoor(t))
    return local(a, b, outside ? 1.214 : 1.177)
  }
  const pose: BoardingPose = {
    hips:
      (rear ? 1.124 + 0.129 * ramp(0.45, 0.8) : 1.253 + (flightSeat.cushion + 0.1 - 1.253) * seated) +
      0.088 * ramp(0.55, 0.74) * (1 - ramp(0.84, 1.29)) -
      0.275 * clear +
      groundZ * clear +
      0.027 * Math.sin(Math.PI * settle),
    duck: -0.06 * seated + 0.84 * ramp(0.24, 0.89) * (1 - ramp(1.24, 1.94)) + 0.242 * lean + 0.313 * stepUp,
    look: -0.073 * seated,
    shift: side * 0.072 * lean,
    roll: -side * 0.19 * lean,
    glance: side * 0.55 * lean,
    reach: 0,
    elbowDown: rear ? 0 : 0.75 * (1 - ramp(0.25, 0.61)) + 0.18 * seated,
    kneeOut: 0.15 * seated + knees,
    foot(d) {
      const outside = entering ? d !== side : d === side
      const contact = outside ? bootTimes.lead : bootTimes.trail
      // Carry the heel over the floor edge before lowering it to the tread.
      const tuck = entering && outside
      const on = ramp(contact.leaveSeat, contact.step - (tuck ? 0.084 : 0))
      let across = ramp(contact.leaveSeat + (tuck ? 0.043 : 0), contact.step - (tuck ? 0.195 : 0.2))
      if (!rear && d !== side) across = entering ? ramp(0.44, 0.762) : ramp(0.682, 1.096)
      else if (!rear && !entering) across = ramp(0.478, 0.849)
      const lower = ramp(contact.leaveSeat + 0.46 * (contact.step - contact.leaveSeat), contact.step)
      const down = ramp(contact.leaveStep, contact.ground)
      const shuffle = outside && !rear ? ramp(2.17, 2.59) : 0
      const sole = stance?.foot!(d)
      const facing = entering ? -1 : 1
      // Peel each toe off its pedal and draw the heel back under
      // the knee before swinging that boot through the door.
      const extended = rear ? 0 : 1 - ramp(contact.leaveSeat - 0.397, contact.leaveSeat)
      const toes = rear ? 0 : 1 - ramp(contact.leaveSeat - 0.401, contact.leaveSeat - 0.077)
      // Pause the outside boot over the sill while the inside leg
      // passes behind it. The last contact is still the fixed step.
      const edge = steppingIn && d === side ? ramp(0.28, 0.615) * (1 - ramp(0.93, 1.327)) : 0
      const z =
        (rear ? 0.888 : 0.929 + (pedals.floor - 0.929) * extended) * (1 - lower) +
        tread.height * lower +
        (groundZ + (sole?.clearance ?? 0) - tread.height) * down +
        0.045 * Math.sin(Math.PI * shuffle) +
        (rear ? 0 : (tuck ? 0.086 : 0.108) * Math.sin(Math.PI * across)) +
        0.105 * (Math.sin(Math.PI * on) + Math.sin(Math.PI * down))
      const step = rear ? doorX + (outside ? -0.134 : 0.134) : tuck ? tread.lead : outside ? 0.104 : tread.trail
      const ground = doorX - (sole?.y ?? 0.132 * d) * side * facing
      const land = ground + (!rear && outside ? 0.072 * (1 - shuffle) : 0)
      const pedal = rear ? seatX + 0.493 : 0.878 + (pedals.x - 0.878) * extended
      const spread = 0.134 + (pedals.spread - 0.134) * extended
      const boot = local(
        pedal + (step - pedal) * on + (land - step) * down + 0.162 * edge,
        ((rear ? benchPitch : flightSeat.side) + spread * d * side) * (1 - across) +
          tread.across * across + (rear ? .046 * (across - down) : 0) + (0.386 + facing * (sole?.x ?? 0)) * down + 0.366 * edge,
        z + 0.091 * edge,
      )
      const rotation = ((side * Math.PI) / 2) * (entering ? -down : on)
      return {
        x: boot[0],
        y: boot[1],
        clearance: boot[2],
        yaw: 0.085 * d * (1 - down) * (1 - extended) + down * (sole?.yaw ?? 0.085 * d) + rotation - yaw,
        pitch: pedals.pitch * toes + (sole?.pitch ?? 0) * down,
        slope: (sole?.slope ?? 0) * down,
        camber: (sole?.camber ?? 0) * down,
      }
    },
    gripWeight(d) {
      if (rear) return 1 - ((d === side) === entering ? ramp(1.36, 1.9) : ramp(0.35, 1.05))
      if (entering && d === side) return 1 - ramp(0.26, 0.572) + ramp(1.307, 1.646) * (1 - ramp(2.618, 2.81))
      if (entering) return 1 - ramp(1.391, 1.785)
      return 1 - (d === side ? ramp(1.354, 1.774) : ramp(0.46, 0.94))
    },
    grip(d) {
      if (rear) return
      const outer = side === d
      const release = outer ? 0.112 : entering ? 0.69 : 0.19
      if (t < release) {
        const control = d < 0 ? collective : cyclic
        const reach = control.x - control.pivotX
        return { axis: [reach * c, -reach * s, control.z - control.pivotZ], amount: 1 - ramp(0, release) }
      }
      // Grip the upright only after the glove has cleared the controls.
      const brace = outer
        ? entering ? ramp(1.386, 1.665) * (1 - ramp(1.97, 2.14)) : ramp(0.48, 0.64) * (1 - ramp(1.334, 1.69))
        : entering ? ramp(1.294, 1.412) * (1 - ramp(1.435, 1.607)) : 0
      if (brace) return { axis: [0, 0, 1], amount: brace }
      if (!outer) return
      const outside = entering && t > 2.38
      const amount = outside ? ramp(2.38, 2.516) * (1 - ramp(2.62, 2.79)) :
        ramp(0.115, 0.211) * (1 - ramp(0.27, 0.41))
      if (amount) return handleGrip(side, yaw, frontDoor(t), amount, outside)
    },
    hand(d) {
      const outer = side === d
      if (rear) {
        // Brace against the fixed jamb while the slider runs aft.
        const brace = outer === entering ? ramp(0.27, 0.86) : 0
        const grip = local(-0.275, 1, 1.524)
        return [
          0.351 + brace * (grip[0] - 0.351),
          0.136 * d + brace * (grip[1] - 0.136 * d),
          1.23 + brace * (grip[2] - 1.23),
        ]
      }
      const post = outer !== entering ? 0.045 : 0.911
      const goal = entering && !outer ? local(post, 0.926, 1.395) : local(post, 0.922, 1.614)
      const control = d < 0 ? collective : cyclic
      const grip = local(control.x, flightSeat.side + control.y * side, control.z)
      const mix = (a: Point, b: Point, u: number): Point => [
        a[0] + (b[0] - a[0]) * u,
        a[1] + (b[1] - a[1]) * u,
        a[2] + (b[2] - a[2]) * u,
      ]
      if (entering && outer && t > 1) {
        // Withdraw around the free edge before grasping the jamb.
        const hold = local(0.045, 0.911, 1.637)
        const clear = mix(hold, local(0.012, 1.636, 1.282), ramp(2.056, 2.399))
        return mix(clear, latch(true), ramp(2.37, 2.516))
      }
      if (!outer) {
        // Lift the inside glove over the rising knee as it comes
        // around the pilot's chest to brace against the jamb.
        const u = entering ? ramp(0.42, 1.252) : ramp(0, 0.65)
        const arc = 4 * u * (1 - u)
        const hand = mix(grip, goal, u)
        hand[0] += (entering ? 0.1 : 0.144) * arc
        if (entering) hand[1] -= 0.28 * side * arc
        hand[2] += (d < 0 ? 0.139 : 0.225) * arc
        return hand
      }
      const handle = latch(false)
      const u = ramp(0, 0.211),
        v = 4 * u * (1 - u)
      // Keep the elbow inside while coming off the controls.
      const hand = mix(grip, handle, u)
      hand[0] += 0.051 * v
      if (d > 0) hand[1] += 0.088 * side * v
      hand[2] += 0.098 * v
      return mix(hand, goal, ramp(0.27, 0.615))
    },
  }
  // Keep the real stagger and slope of the last two footprints while
  // the shoulders ease between walking and reaching for the handle.
  if (stance && t > crossingTime - 0.24) {
    const joined = atDoor(capturePose(stance, 0.24), pose, crossingTime - t, groundZ)
    return { x, y: side * y, yaw, pose: joined }
  }
  return { x, y: side * y, yaw, pose }
}

// Descend facing the aircraft, keeping a hand on the jamb until both
// boots are down. The leading edge is within reach before the recessed
// handle on a fully open slider.
export function riderPose(r: Passenger) {
  const { side, clock: t } = r
  const stance = t > bootTimes.lead.leaveStep ? pilotPose(r.person) : undefined
  const part = cockpitPose(side, t, true, true, r.ground, stance)
  const { x, y, yaw, pose } = part
  passengerSeat(pose, r.person, 1 - ease(t / .68))
  const opening = r.mode === 'boarding'
  const ramp = (a: number, b: number) => ease((t - a) / (b - a))
  const outside = ramp(1.69, 2.046) * (1 - ramp(2.56, 2.81))
  const inside = ramp(0.013, 0.218) * (1 - ramp(0.596, 0.856))
  const push = ramp(1.421, 1.794) * (1 - ramp(1.948, 2.191))
  // Turn both knees toward the slider while one boot is still on the
  // step. The lead shin clears the sill before the other leg takes over.
  pose.kneeBias = side * 1.17 * ramp(.62, .96) * (1 - ramp(1.77, 2.08))
  pose.duck += 0.19 * outside + 0.232 * push + .106 * ramp(.55, .85) * (1 - ramp(1.04, 1.38))
  pose.shift = (pose.shift ?? 0) + side * (0.068 * push - (opening ? 0 : 0.061) * outside)
  pose.twist = side * (0.28 * inside + (opening ? 0.34 : -0.42) * outside)
  pose.glance = side * (0.48 * inside + (opening ? 0.44 : -0.46) * outside)
  pose.elbowDown = (1 + .03 * ramp(0, 0.21)) * (1 - ramp(1.506, 1.91)) + 0.59 * outside
  const pop = slideOffset(1)
  const c = Math.cos(yaw),
    s = Math.sin(yaw)
  const local = (a: number, b: number, h: number): Point => [
    (a - x) * c + (side * b - y) * s,
    (side * b - y) * c - (a - x) * s,
    h,
  ]
  const mix = (a: Point, b: Point, u: number): Point => [
    a[0] + u * (b[0] - a[0]),
    a[1] + u * (b[1] - a[1]),
    a[2] + u * (b[2] - a[2]),
  ]
  pose.gripWeight = (d) => {
    // On boarding, wait until the pilot's glove and the leading
    // edge have both cleared the jamb before reaching for it.
    if (d === side) return 1 - (opening ? ramp(2.04, 2.34) : ramp(1.793, 2.227))
    return (
      1 - ramp(0.368, 1.006) + ramp(1.29, 1.754) * (1 - (opening ? ramp(1.99, 2.362) : ramp(2.333, 2.637)))
    )
  }
  pose.grip = d => {
    if (d !== side) return
    if (opening && t < .84) return handleGrip(side, yaw, 0, ramp(.07, .216) * (1 - ramp(.554, .812)))
    return { axis: [0, 0, 1], amount: ramp(.83, 1.02) * (1 - ramp(1.743, 2.06)) }
  }
  pose.hand = (d) => {
    const lap: Point = [.28, .12 * d, 1.29]
    if (d !== side) return t < 1.19 ? lap : local(-1.56, 1.122, 1.492)
    const post = local(-0.275, 1, 1.524)
    if (!opening) return mix(lap,post,ramp(.39,.89))
    const inner = local(-1.24, 0.927 + pop, 1.498)
    const clear = ramp(.554, .988)
    // Arc around the elbow on the way to the inside pull.
    const reach = ramp(0, .216)
    const arc = 4 * reach * (1 - reach)
    const grip = mix(mix(lap, inner, reach), post, clear)
    grip[1] += .14 * arc * side
    grip[2] += .05 * arc
    const sweep = 4 * clear * (1 - clear)
    grip[1] += 0.218 * side * sweep
    grip[2] += 0.158 * sweep
    return grip
  }
  return part
}

// The pilot pops the latch, slides the door aft and lets it coast the
// last part of its travel. The passenger has both hands free for the step.
export function tendDoor(f: Flight, pose: BoardingPose) {
  const handle = f.sliders.handle
  if (!handle || handle.time < 0) return
  const p = f.pilot
  const { side, time: t } = handle
  const easeIn = ease(t / .2)
  // On the return slide catch the leading edge as it comes within
  // reach and keep the glove on it through the last click.
  const opening = slider(f, side).open
  const weight = opening
    ? easeIn * (1 - ease((t - .54) / .22))
    : ease((t - .38) / .16) * (1 - ease((t - .72) / .11))
  const bend = easeIn * (1 - ease((t - .5) / .32))
  const slide = rearOpening(f, side)
  const angle = f.yaw - p.yaw, c = Math.cos(angle), s = Math.sin(angle)
  const u = Math.max(-.835, (opening ? -.465 : -.296) - slideTravel(slide))
  const v = side * (1.078 + slideOffset(slide))
  const a = f.x - p.x, b = f.y - p.y
  pose.gripWeight = hand => hand === -side ? weight : 0
  pose.grip = hand => hand === -side ? handleGrip(side, -angle, 0, weight) : undefined
  pose.hand = () => [
    u*c - v*s + a*Math.cos(p.yaw) + b*Math.sin(p.yaw),
    v*c + u*s + b*Math.cos(p.yaw) - a*Math.sin(p.yaw), f.z - p.z + 1.212,
  ]
  pose.glance = -side * (.56 * bend)
  pose.look = -.18 * bend
  pose.duck += .29 * bend
  pose.twist = -side * .23 * bend
  pose.shift = -side * .091 * bend
}

// Each seat is baked once in cabin space. The crew member using the
// slider leaves their own seat empty until they climb back in.
// Move one place per push. The leading boot reaches first, then the
// hips lift off the cushion and the other boot gathers under them.
export function shufflePose(r: Passenger) {
  const slide = r.slide!
  const direction = Math.sign(slide.to - slide.from)
  const steps = Math.abs(slide.to - slide.from)
  const progress = Math.min(steps, steps * slide.time / slide.duration)
  const count = Math.min(steps - 1, Math.floor(progress))
  const t = progress - count
  const push = Math.sin(Math.PI * ease(t))
  const along = ease((t - .09) / .82)
  const y = (slide.from + direction * (count + along)) * benchPitch
  const { x, yaw, pose } = cockpitPose(r.side, 0, false, true)
  passengerSeat(pose, r.person)
  pose.hips! += .058 * push
  pose.duck += .25 * push
  pose.roll = .1 * direction * push
  pose.glance = .53 * direction * Math.sin(Math.PI * progress / steps)
  const boot = pose.foot!
  pose.foot = d => {
    const foot = boot(d)
    const step = ease((t - (d === direction ? 0 : .22)) / .78)
    foot.y += direction * benchPitch * (step - along)
    foot.clearance += .054 * Math.sin(Math.PI * step)
    return foot
  }
  return { x, y, yaw, pose }
}

function seated(
  m: Mesh,
  cabin: Cabin,
  side: number,
  rear: boolean,
  id: number,
  person?: Flight['staff'][number],
  outlook = 0,
) {
  const injury = person?.injury
  const occupant = (person ? person.index + 100 : id + 1) * 3 + side
  const frame = Math.round(outlook * 5)
  const key = frame ? `${occupant}/window/${frame}` : injury && injury.kind !== 'head'
    ? `${occupant}/${injury.kind}/${injury.side}`
    : `${occupant}/${injury?.kind ?? ''}`
  let seat = cabin.seats.get(key)
  if (!seat) {
    seat = new cabin.MeshType()
    const { x, y, yaw, pose } = cockpitPose(side || 1, 0, false, rear)
    if (rear && person) passengerSeat(pose, person)
    if (frame) {
      // Cache the small set of seated poses, just like the neutral one.
      const brace = Math.max(0, -frame / 5), lean = Math.max(0, frame / 5)
      pose.glance = side * .84 * lean
      pose.twist = side * .18 * lean
      pose.shift = side * .044 * lean
      pose.look = -.07 - .26 * lean - .24 * brace
      pose.duck += .19 * brace
      pose.shrug = .045 * brace
      pose.hand = d => [.28 - .16 * brace, d * (.12 + .11 * brace), 1.29 - .19 * brace]
      pose.grip = () => ({ axis: [1, 0, 0], amount: brace })
    }
    if (!rear && id !== pilotId) {
      pose.grip = undefined
      pose.hand = (d) => [0.351, 0.136 * d, 1.23]
    }
    pose.headset = id === pilotId
    traveller(seat, { ...cabinOrigin, pilot: cabinOrigin, time: 0, crash: null }, [x, side ? y : 0, -1.45], yaw, id, pose, person)
    cabin.seats.set(key, seat)
  }
  m.stamp(seat)
}

// The heels stay at their first walking contacts. Sit on the edge of
// the mattress, fold over the boots and push off the thighs to stand.
function waking(f: Flight): BoardingPose {
  const time = f.time / wakeTime
  const rock = ease((time - .2) / .38)
  const rise = ease((time - .47) / .39)
  const forward = ease((time - .34) / .42)
  const lift = .674 + .302 * rise
  const lean = .17 * (1 - rise) + .55 * (rock - rise)
  return {
    reach: 0,
    duck: lean,
    hips: lift,
    hipX: -.66 * (1 - forward),
    shift: -.032 * (1 - rise),
    look: (f.day?.dream || f.dreaming ? .23 : .07) * (1 - ease(time / .51)) - lean * .18,
    glance: -.29 * (1 - rise),
    hand: s => [-.208 + .18 * forward + .061 * s, s * .154, .725 + .1 * rise],
    gripWeight: s => 1 - ease((time - .54 + .04 * s) / .27),
    elbowOut: .65,
    kneeOut: .25 * (1 - rise),
    foot: s => ({ x: s * .083, y: s * .148, yaw: s * .16, pitch: 0, clearance: 0 }),
  }
}

// Step under the bar, jump to the grips, then keep both hands planted
// through the set. The boots land back at the original walking contacts.
function workoutPose(f: Flight, { kind, start }: NonNullable<Flight['workout']>) {
  const t = f.time - start
  const weight = ease(t / .55) * ease((5 - t) / .55)
  const jump = ease((t - .22) / .3) * ease((4.78 - t) / .3)
  const phase = Math.min(1, Math.max(0, (t - .55) / 3.9))
  const pull = Math.sin(phase * 3 * Math.PI) ** 2
  const p = f.pilot
  if (kind === 'dips') {
    // Keep both palms planted while the elbows fold behind the torso.
    const lift = (.48 - .31 * pull) * jump
    const turn = Math.PI / 2 - p.yaw
    const pose: BoardingPose = {
      reach: 0, duck: .12 * pull, elbowOut: .28, elbowDown: .08, kneeOut: .06,
      grip: () => ({ axis: [1, 0, 0], amount: weight }),
      hand: side => [0, side * (.23 + (dipBars.half - .23) * weight), .87 + weight * (dipBars.height - .87) - lift],
      foot: side => ({ x: -.26 * jump, y: .105 * side, yaw: 0, pitch: -.55 * jump, clearance: .19 * jump }),
    }
    return { pose, yaw: p.yaw + weight * Math.atan2(Math.sin(turn), Math.cos(turn)),
      x: p.x + weight * (dipBars.x - p.x), y: p.y + weight * (dipBars.y - p.y), z: p.z + lift }
  }
  const lift = .22 * jump + .59 * pull
  const yaw = Math.PI / 2
  const turn = yaw - f.pilot.yaw
  const pose: BoardingPose = {
    reach: 0, duck: -.1 * jump, look: -.14 * weight, elbowOut: .76,
    shrug: .054 * (jump - pull), kneeOut: .11 * jump,
    grip: () => ({ axis: [0, 1, 0], amount: weight }),
    hand: side => [.18 * weight, side * (.23 + .11 * weight), .87 + weight * (pullUpBar.height - .87) - lift],
    foot: side => ({ x: -.18 * jump, y: .112 * side, yaw: .09 * side, pitch: -.4 * jump, clearance: .1 * jump }),
  }
  return { pose, yaw: p.yaw + weight * Math.atan2(Math.sin(turn), Math.cos(turn)),
    x: p.x + weight * (pullUpBar.x - p.x), y: p.y + weight * (pullUpBar.y - .18 - p.y), z: p.z + lift }
}

function drawBread(m: LiveMesh, f: Flight, pose: BoardingPose) {
  const load = carryingRolls(f) ? 'full' : carryingTrays(f)
  if (!load || pose.hand) return
  const place = m.transform, p = f.pilot
  const yaw = p.yaw + (pose.gait?.facing ?? 0), c = Math.cos(yaw), s = Math.sin(yaw)
  const height = 1.075 + ((pose.gait?.height ?? .976) - .976) * .45
  pose.hand = side => [.428, side * .28, height]
  pose.grip = () => ({ axis: [1, 0, 0], amount: .88 })
  pose.elbowDown = .86
  m.transform = ([x, y, z]) => [p.x + c * x - s * y, p.y + s * x + c * y, p.z + height + z]
  const empty = load === 'empty'
  for (let i = 0; i < (empty ? 5 : 1); i++) {
    const h = i * .034, rim = i === 4 ? 0x237bd0 : 0x91a5af
    m.box(.24, -.27, h, .38, .54, .023, 0xd5dee0)
    for (const x of [.24, .60]) m.box(x, -.27, h + .023, .02, .54, .026, rim)
    for (const y of [-.27, .25]) m.box(.26, y, h + .023, .34, .02, .026, rim)
  }
  if (!empty) {
    m.box(.257, -.25, .025, .347, .5, .02, 0xffefd3)
    for (const x of [.33, .5]) for (const y of [-.16, 0, .16]) {
      m.tube([x - .069, y, .092], [x + .069, y, .092], .065, 0xc2762a)
      m.box(x - .042, y - .037, .145, .085, .074, .013, 0xf6bd61)
    }
  }
  m.transform = place
}

export function drawCabin(m: LiveMesh, cabin: Cabin, f: Flight, zoom: number, scene: 'room' | 'offscreen' | 'full' = 'full') {
  const roomsOnly = scene === 'room'
  const p = f.pilot
  const bag = f.kit.freight ? cabin.freight[f.kit.freight] : cabin.bag
  const inside = p.mode === 'seated'
  const crossing = p.mode === 'exiting' || p.mode === 'entering'
  const time = p.mode === 'entering' ? crossingTime - p.clock : p.clock
  const open = crossing ? frontDoor(time) : 0
  const roped = p.travel.mode === 'rappel' && !crossing
  const winch = f.carry?.winch
  if (!roomsOnly && !f.mine.inside && p.rappel && !roped) drawRappel(m, p, time, crossing)
  const dog=riding(f.pepper,'aircraft')
  const place = m.transform
  const away = p.mode === 'driving' || p.mode === 'mounting' || p.mode === 'dismounting'
  const fallen = f.fall && fallPose(f, f.fall)
  const sanding = f.day?.shift?.sanding
  const bench = typeof sanding === 'number' && workbench(f)
  const exercise = bench && typeof sanding === 'number' ? sandingPose(bench, f.time - sanding) :
    f.workout && !fallen ? workoutPose(f, f.workout) : undefined
  const pose = !inside && !crossing && !away ?
    fallen?.pose ?? exercise?.pose ?? ((f.day || f.dreaming) && f.time < wakeTime ? waking(f)
      : winch && p.travel.mode === 'hoist' ? suspendedPose(f, winch)
      : p.travel.mode === 'rappel' ? hanging(p) : outdoorPose(p)) : undefined
  const cargo = sliderOpen(f.kit)
  if (f.hose.place !== 'pump' || f.hose.transfer) drawHose(m, f, pose)
  if (pose) {
    if (f.conversation) greetPose(pose, f.conversation, f.time)
    petPose(f,pose)
    ballPose(f,pose)
    if (f.day?.shift?.ceremony) weddingCameraPose(f, pose)
    dogDoorPose(f, pose)
    tendDoor(f,pose)
    tendCargoPose(f, pose)
    const crane = millFor(f)
    if (crane?.operating && Math.hypot(p.x - operatorSpot.x, p.y - operatorSpot.y) < .1 &&
        Math.cos(p.yaw - operatorSpot.yaw) > .97) {
      pose.duck = .088
      pose.reach = .19
      pose.grip = () => ({ axis: [0, 0, 1], amount: .76 })
      pose.hand = side => {
        const tip = leverTip(crane, side)
        return [operator.y - craneDesk.y - tip.y, tip.x, tip.z]
      }
    }
    const carrying = handlingBag(f)
    if (p.travel.mode === 'swim' || p.travel.ripples.length) wake(m, p, f.mine.inside ? streamSurface : undefined)
    if (carrying) m.pilotStart = m.length
    const roofBag =
      f.kit.place === 'ground' && !carrying && f.rooms?.showing?.onRoof(f.kit.x, f.kit.y, f.kit.z)
    if (!roofBag && (!roomsOnly || carrying ||
      (f.kit.place === 'ground' && f.rooms?.contains(f.kit.x, f.kit.y, f.kit.z)))) drawBag(m, bag, f, pose)
    if (!carrying) m.pilotStart = m.length
    if (f.day?.shift?.bread || f.day?.shift?.favor === 'batch') drawBread(m, f, pose)
    if (p.travel.line && !f.mine.inside) {
      const line=p.travel.line
      climbingLine(m, line,p.travel.swing,p.travel.cords.find(r=>r.line===line))
    }
    if (roped && !f.mine.inside) drawRappel(m, p, time, false)
    if (roped || p.travel.transfer?.support === 'line') drawPilotHarness(m, f, pose)
    if (f.carry) {
      const patient = carryPose(f, pose, side => cockpitPose(side, 0, false, true).pose)
      if (winch) {
        fitCollar(f, winch, pose, patient)
        drawRescueCollar(m, f, winch, pose, patient)
      }
      traveller(m, f, patient.position, patient.yaw, 0, patient.pose, f.carry.person)
    }
    m.bodyStart = m.length
    const body = exercise ?? p
    traveller(m, f, [body.x, body.y, body.z], body.yaw, pilotId, pose, undefined, fallen?.frame)
    m.pilotEnd = m.length
    m.aircraftStart = m.length
    if (roofBag && !roomsOnly) drawBag(m, bag, f, pose)
  }
  if (roomsOnly) return
  if (!pose && (f.kit.place !== 'aboard' || !inside || zoom >= 19)) drawBag(m, bag, f)
  // The pilot, a carried patient, the hose and the bag all have their
  // own positions. Only the parked airframe and its seats can be skipped.
  if (scene === 'offscreen') return
  if (inside && !f.linePlatform && zoom < 19 && f.riders.every(r => r.truck || (r.mode === 'riding' && !r.slide)) && (!dog || dog.stage==='riding')) {
    // At flight scale keep seat backs or jacket silhouettes behind
    // the real glazing. The pilot stays on the same side through the handoff.
    m.stamp(cabin.distant)
    function seat(x: number, side: number, jacket: number, head: number, outlook = 0) {
      const y = side * (x < 0 ? benchPitch : flightSeat.side)
      const a = jacket ? x : x - 0.18
      const lift = x > 0 ? flightSeat.cushion - 1.035 : 0
      m.box(a - 0.18, y - 0.225, -0.46 + lift, 0.32, 0.45, 0.65, jacket || 0x223342)
      const lean = Math.max(0, outlook), brace = Math.max(0, -outlook)
      m.box(a - .128 + brace * .08, y - .145 + lean * side * .12, .19 + lift - brace * .08,
        .292, .29, jacket ? .29 : .17, jacket ? head : 0x34434b)
    }
    seat(flightSeat.x, p.side, 0x208eaf, 0xffedc5)
    seat(flightSeat.x, -p.side, 0, 0)
    if(dog)dogOnSeat(m,f,dog)
    if (f.aircraft.rearSeats) {
      for (let station = -1; station <= 1; station++) {
        const guest = rearSeat(f, station)
        seat(-.95, station, guest?.person.jacket ?? 0, 0xfff5d8, guest?.outlook)
      }
    }
    m.stamp(cabin.shut)
    m.stamp(cabin.glass)
    return
  }
  const start = m.length
  m.stamp(cabin.body)
  m.stamp(cabin.interior)
  if (opened(f.day?.morning.season, 'maps')) cockpitMap(m)
  const station = p.mode === 'exiting' && dog?.side === p.side ? -p.side : p.side
  drawControls(m, cabin, station, inside ? 0 : crossing ? time : 1)
  if (dog?.stage === 'riding') dogOnSeat(m, f, dog)
  for (const r of f.riders) {
    if (r.truck || r.mode !== 'riding') continue
    if (f.linePlatform && r.person.profile.id === 'ken') platform(m, f, r)
    else if (r.slide) {
      const { x, y, yaw, pose } = shufflePose(r)
      traveller(m, f, place([x, y, -1.45]), f.yaw + yaw, 0, pose, r.person)
    } else seated(m, cabin, r.seat ?? r.side, true, 0, r.person, r.outlook)
  }
  // Only seated occupants belong to the aircraft during a fade.
  if (!inside) m.part(start, f, m.length)
  if (dog && dog.stage !== 'riding') dogOnSeat(m, f, dog)
  for (const guest of f.riders) {
    if (guest.truck || (guest.mode !== 'boarding' && guest.mode !== 'leaving')) continue
    const { x, y, yaw, pose } = riderPose(guest)
    traveller(m, f, place([x, y, -1.45]), f.yaw + yaw, 0, pose, guest.person)
  }
  if (inside) {
    seated(m, cabin, p.side, false, pilotId)
  } else if (crossing) {
    const landing = p.rappel ? 'line' : time > bootTimes.lead.leaveStep ? outdoorPose(p) : undefined
    const { x, y, yaw, pose } = cockpitPose(
      p.side,
      time,
      !!p.rappel || p.mode === 'entering',
      false,
      p.z - f.z,
      landing,
    )
    // The headset stays on its hook until the pilot is in the seat.
    pose.headset = time < bootTimes.lead.leaveSeat
    if (f.pepper?.ride?.kind === 'aircraft') makeRoom(f.pepper.ride, p.clock, pose)
    // A blocked skid can commit the opposite door before the pilot
    // has left the seat. Slide past Pepper as she ducks out of the way.
    const pass = p.mode === 'exiting' && dog?.side === p.side ? 1 - ease(time / 0.82) : 0
    const across = y - p.side * 1.08 * pass
    const along = x - 0.16 * Math.sin(Math.PI * pass)
    m.pilotStart = m.length
    if (p.rappel) {
      // Ride the bank of the aircraft while planted on the tread. As
      // the line takes the weight, the pilot and harness hang upright.
      const bank = 1 - takeWeight(time)
      const axes = basis(f.yaw, f.pitch * bank, f.roll * bank)
      const c = Math.cos(yaw), s = Math.sin(yaw)
      const frame = ([a, b, h]: Point): Point => {
        const [dx, dy, dz] = axes(along + c * a - s * b, across + s * a + c * b, h - 1.45)
        return [f.x + dx, f.y + dy, f.z + 1.45 + dz]
      }
      const transfer = time >= bootTimes.lead.leaveStep ? ontoLine(p, pose, time, x, across, yaw) : pose
      drawPilotHarness(m, f, transfer, frame)
      m.bodyStart = m.length
      const local = { ...cabinOrigin, pilot: cabinOrigin, time: f.time, crash: null }
      traveller(m, local, [0, 0, 0], 0, pilotId, transfer, undefined, frame)
    } else {
      m.bodyStart = m.length
      traveller(m, f, place([along, across, -1.45]), f.yaw + yaw, pilotId, pose)
    }
    m.pilotEnd = m.length
  }
  m.aircraftShell = m.length
  const right = Math.max(rearOpening(f, 1), f.kit.transfer?.side === 1 ? cargo : 0, ease(f.linePlatform * 4))
  const left = Math.max(rearOpening(f, -1), f.kit.transfer?.side === -1 ? cargo : 0)
  const dogDoor=f.pepper?.ride?.kind==='aircraft'?f.pepper.ride:undefined
  const front = (side: number) => Math.max(side === p.side ? open : 0, dogDoor?.side === side ? dogDoor.door : 0)
  if (!open && !right && !left && !dogDoor?.door) m.stamp(cabin.shut)
  else {
    const amounts = f.aircraft.rearSeats ? [right, front(1), left, front(-1)] : [front(1), front(-1)]
    drawDoors(m, cabin, amounts)
    drawDoors(m, cabin.glazing, amounts)
  }
  // The cached shut doors and the animated doors stamp the opaque leaves
  // in the same order before the glass. Outline only the requested slider.
  if (m.subject === f.sliders.left || m.subject === f.sliders.right) {
    let first = m.aircraftShell
    for (const leaf of cabin.leaves) {
      const end = first + leaf.panel.data.length
      if (leaf.motion === 'slide' && m.subject === slider(f, leaf.face === 'right' ? 1 : -1)) {
        m.subjectStart = first
        m.subjectEnd = end
        break
      }
      first = end
    }
  }
  m.stamp(cabin.glass)
}
