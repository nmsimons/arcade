import { utilityShip } from './aircraft.ts'
import { lamps, litLens } from './roadLamps.ts'
import { roadWheel, chrome, type WheelStyle } from './roadWheel.ts'
import { haulBody } from './haulage.ts'
import { clinicCanopy, rescueBody } from './appliances.ts'
import { bedSides, truckLoad, wagonLoad } from './vehicleLoads.ts'
import { fuelCap } from './fillingStation.ts'
import type { Tray, VehicleId } from './motorPool.ts'
import { roadFrame } from './roadFrame.ts'
import type { Mesh } from './geometry.ts'
import type { Point } from './flight.ts'
import type { Vehicle } from './traffic.ts'
import { panels, type Deck } from './forms.ts'
import { cab, coach, type CabStyle, type DriverSeat } from './coachwork.ts'

const ivory = 0xffedc5,
  steel = 0x475357,
  rubber = 0x202327

type Wheel = { mesh: Mesh; distant: Mesh; x: number; y: number; r: number }
export function runningGear(MeshType: new () => Mesh, mode: 'driving' | 'far' | 'parked' = 'driving') {
  return {
    MeshType,
    distant: mode === 'far' || mode === 'parked',
    parked: mode === 'parked',
    rolling: mode === 'driving',
    seat: undefined as DriverSeat | undefined,
    wheels: [] as Wheel[],
    wheelbase: 0,
    lights: lamps.pickup,
  }
}
type Gear = ReturnType<typeof runningGear>

// Only mobile vehicles need independent wheels. For parked vehicles both
// levels of detail include tyres at the same contact patches.
export function wheels(body: Mesh, axles: number[], width: number, r: number, gear: Gear | undefined, style: WheelStyle) {
  if (gear?.distant && !gear.parked) return
  if (gear) gear.wheelbase = axles[axles.length - 1] - (axles[0] + axles[axles.length - 2]) * .5
  const place = body.transform
  for (const s of [-1, 1]) {
    const y = s * (width - .102)
    for (const x of axles) {
      const design = style === 'commercial' ? (x < 0 ? 'rear' : 'front') : style
      if (gear?.rolling) {
        const mesh = new gear.MeshType(), distant = new gear.MeshType()
        mesh.material = distant.material = body.material
        mesh.transform = distant.transform = ([u, v, h]) => [u, s * v, h]
        roadWheel(mesh, r, design)
        roadWheel(distant, r, design, true)
        gear.wheels.push({ mesh, distant, x, y, r })
      } else {
        body.transform = ([u, v, h]) => place([x + u, y + s * v, r + h])
        roadWheel(body, r, design, gear?.distant)
      }
    }
  }
  body.transform = place
}

// Press each side as one continuous strip, cutting real wheel wells
// into it before the doors are separated. The flares return inwards so
// the sun can catch the lip without lighting the chassis underneath.
function bodywork(
  m: Mesh,
  l: number,
  w: number,
  z: number,
  paint: number,
  axles: number[],
  r: number,
  base: Deck,
) {
  const belt = z - 0.1
  const end = l - 0.13

  const ring = (s: number, x: number, h: number, width = w): Point => [x, s * width, h]
  for (const s of [-1, 1]) {
    const p = (x: number, h: number, width = w) => ring(s, x, h, width)
    let last = -end
    function sill(x: number) {
      m.quad(p(last, 0.4, w), p(x, 0.4, w), p(x, belt), p(last, belt), paint)
      m.quad(p(last, 0.4, w), p(x, 0.4, w), p(x, 0.31, w - 0.1), p(last, 0.31, w - 0.1), steel)
    }
    for (const x of axles) {
      const clearance = r + .041
      const flare = clearance + .074
      sill(x - flare)
      const rim = (i: number, rad: number, width: number): Point => {
        const a = (i * Math.PI) / 6
        return p(x - rad * Math.cos(a), 0.4 + (r + rad - 0.4) * Math.sin(a), width)
      }
      for (let i = 0; i < 6; i++) {
        const a = rim(i, flare, w),
          b = rim(i + 1, flare, w)
        const u = rim(i, clearance, w + .059),
          v = rim(i + 1, clearance, w + .059)
        const edge = rim(i, clearance + .037, w + .065),
          next = rim(i + 1, clearance + .037, w + .065)
        m.quad(a, b, p(b[0], belt), p(a[0], belt), paint)
        m.quad(a, b, next, edge, paint)
        m.quad(edge, next, v, u, paint)
        m.quad(u, v, rim(i + 1, clearance, w - .29), rim(i, clearance, w - .29), 0x302c29)
        if (!i) m.quad(a, edge, u, [u[0], s * w, .4], paint)
        if (i === 5) m.quad(b, next, v, [v[0], s * w, .4], paint)
      }
      last = x + flare
    }
    sill(end)
    m.quad(p(-end, belt), p(end, belt), p(l - 0.258, z, w - 0.082), p(-l + 0.227, z, w - 0.082), paint)
    const x = s * l
    const face = (y: number, h: number, dx = 0): Point => [x - s * dx, y, h]
    const setback = s < 0 ? 0.085 : 0.116
    m.quad(face(-w + 0.13, 0.4), face(w - 0.13, 0.4), face(w - 0.13, belt), face(-w + 0.13, belt), paint)
    m.quad(
      face(-w + 0.13, belt),
      face(w - 0.13, belt),
      face(w - 0.224, z, setback),
      face(-w + 0.224, z, setback),
      paint,
    )
    for (const t of [-1, 1]) {
      const a = face(t * (w - 0.13), 0.4),
        b = face(t * (w - 0.13), belt)
      const c = ring(t, s * end, belt),
        d = ring(t, s * end, 0.4, w)
      m.quad(a, b, c, d, paint)
      m.quad(c, b, face(t * (w - 0.224), z, setback), ring(t, s * (l - setback - 0.142), z, w - 0.082), paint)
    }
    // Return each shoulder into the bonnet and boot. The seat well is
    // open all the way to the floor, including on an empty parked car.
    const inner = s > 0 ? base[1] : base[0]
    const x0 = x - s * setback
    const x1 = x0 - s * .142
    const across = w - .082
    const lip = inner - s * base[4]
    m.quad([x0, -w + .224, z], [x0, w - .224, z], [x1, across, z], [x1, -across, z], paint)
    if ((x1 - inner) * s > 0)
      m.quad([x1, -across, z], [x1, across, z], [inner, across, z], [inner, -across, z], paint)
    for (const side of [-1, 1]) {
      m.vertex([inner, side * across, z], paint)
      m.vertex([inner, side * (base[2] - base[4]), z], paint)
      m.vertex([lip, side * across, z], paint)
    }
  }
}

function chassis(
  m: Mesh,
  l: number,
  w: number,
  z: number,
  paint: number,
  axles: number[],
  r: number,
  style: CabStyle | 'service' | 'farm',
  base: Deck,
  gear?: Gear,
) {
  const service = style === 'service', pickup = style === 'utility' || style === 'farm' || service
  const wagon = style === 'wagon', compact = style === 'compact'
  const large = style === 'coach' || style === 'rescue'
  const wheel: WheelStyle = large ? 'commercial' : style === 'farm' ? 'farm' : pickup ? 'work' :
    wagon ? 'estate' : compact ? 'compact' : 'saloon'
  if (gear?.distant) {
    if (gear.parked) wheels(m, axles, w, r, gear, wheel)
    // Keep the bonnet and light clusters at air scale. The road wheels
    // are still animated from the full chassis, even on the simple shell.
    panels(
      m,
      [
        [-l, l, w, 0.356, 0.13],
        [-l, l, w, z - 0.09, 0.13],
        [-l + 0.085, l - 0.116, w - 0.082, z, 0.142],
      ],
      [paint],
    )
    const lamp = style === 'coach' ? .758 : .711 * z
    m.box(l - .012, -w * .79, lamp - .088, .046, w * 1.58, .176, ivory)
    m.box(l + .034, -w * .51, lamp - .092, .018, w * 1.02, .184, steel)
    m.box(l - .023, -w + .066, .379, .109, w * 2 - .132, .119, large ? steel : chrome)
    for (const side of [-1, 1]) m.box(-l - 0.018, side * w * 0.72 - 0.105, 0.612, 0.042, 0.21, 0.16, 0xda391c)
    return
  }
  bodywork(m, l, w, z, paint, axles, r, base)
  const span = pickup ? .704 : .723 * w
  m.box(-l + .22, -w + .258, .247, l * 2 - .44, w * 2 - .516, .223, rubber)
  const engine = style === 'rescue' && l > 3, bus = style === 'coach'
  const lamp = bus ? .758 : z * .711
  // A low, wide pair of sealed beams on the saloon, round headlights
  // in a pressed surround on the estate and the high-clearance trucks.
  const half = pickup ? .753 : large ? w - .144 : .746
  const size = engine ? .213 : pickup ? .149 : large ? .153 : wagon ? .123 : .099
  m.box(l - .016, -half, lamp - size, .042, 2 * half, 2 * size, rubber)
  const grille = pickup ? .438 : large ? .54 : .463
  if (bus) {
    m.box(l + .025, -.571, lamp - .16, .034, 1.142, .348, steel)
    for (const dy of [-.094, 0, .094]) m.box(l + .059, -.54, lamp + dy - .013, .034, 1.08, .026, chrome)
  } else if (engine) {
    for (const dz of [-.177, -.059, .059, .177])
      m.box(l + .025, -.492, lamp + dz - .021, .034, .984, .042, chrome)
    m.box(l + .056, -.116, lamp - .063, .029, .232, .126, paint)
  } else if (service) {
    for (const dz of [-.062, .062]) m.box(l + .024, -.446, lamp + dz - .018, .024, .892, .036, steel)
    m.box(l + .046, -.074, lamp - .089, .017, .148, .178, chrome)
  } else if (pickup) {
    m.box(l + .025, -grille, lamp - .024, .02, grille * 2, .048, chrome)
    m.box(l + .043, -.086, lamp - .06, .015, .172, .12, 0xbb532d)
  } else {
    for (const level of large ? [-.096, -.032, .032, .096] : [-.052, .007, .066])
      m.box(l + .024, -grille, lamp + level - .01, .013, 2 * grille, .02, large ? 0x59696b : 0x758487)
    m.box(l + .035, -.082, lamp - .032, .018, .164, .064, chrome)
  }
  for (const s of [-1, 1]) {
    if (bus) {
      const y = span * s
      m.box(l + .026, y - .166, lamp - .155, .017, .332, .31, chrome)
      m.tube([l + .044, y, lamp], [l + .072, y, lamp], .129, steel, 10)
      m.tube([l + .072, y, lamp], [l + .089, y, lamp], .103, ivory, 10)
    } else if (engine) {
      const y = span * s
      m.box(l + .021, y - .15, lamp - .159, .031, .3, .301, steel)
      m.tube([l + .049, y, lamp], [l + .072, y, lamp], .137, chrome, 10)
      m.tube([l + .072, y, lamp], [l + .092, y, lamp], .101, ivory, 10)
      m.box(l + .025, y - .119, lamp + .145, .041, .238, .06, 0xffac26)
    } else if (service) {
      const y = s * .601
      m.box(l + .018, y - .139, lamp - .106, .022, .278, .212, chrome)
      m.box(l + .037, y - .119, lamp - .084, .017, .238, .168, ivory)
      m.box(l - .008, y - .077, .551, .041, .154, .042, 0xfaa423)
    } else if (pickup || wagon) {
      const y = s * (pickup ? .601 : span)
      m.tube([l + .023, y, lamp], [l + .044, y, lamp], pickup ? .137 : .115, chrome, 10)
      m.tube([l + .043, y, lamp], [l + .061, y, lamp], pickup ? .11 : .091, 0xfff4d8, 10)
      m.box(l - .008, y - .077, pickup ? .551 : .509, .041, .154, .042, 0xfaa423)
    } else {
      const h = large ? .085 : .069, r = large ? .132 : .12
      m.box(l + .023, s * span - r, lamp - h, .024, 2 * r, 2 * h, 0xfff1c9)
      m.box(l - .016, s * (span + r + .041) - .028, lamp - h, .05, .056, 2 * h, 0xff9225)
    }
    if (compact) {
      const y = s * .732 - .079
      m.box(-l - .041, y, .538, .059, .158, .184, 0x9a2718)
      m.box(-l - .041, y, .722, .059, .158, .071, 0xf8a335)
      m.box(-l - .041, y, .793, .059, .158, .055, ivory)
    } else if (!pickup) {
      const r = wagon ? .1 : .146
      m.box(-l - .035, s * span - r, wagon ? .547 : .632, .045, 2 * r, wagon ? .197 : .118, 0xb7281d)
      m.box(-l - .035, s * span - r, wagon ? .744 : .75, .045, 2 * r, wagon ? .081 : .052, 0xf39726)
    }
    const width = w - .056
    const h = engine ? .49 : large ? .468 : .386
    panels(m, [
      [s * l - .07, s * l + .07, width - .05, h - .039, .056],
      [s * l - .093, s * l + .093, width, h + .007, .074],
      [s * l - .093, s * l + .093, width, h + .105, .074],
    ], [steel, large ? steel : chrome])
    if (!large) for (const side of [-1, 1])
      m.box(s * (l + .081) - .026, side * .462 - .043, h - .003, .052, .086, .12, rubber)
  }
  m.box(l + .082, -.196, large ? .448 : .361, .03, .392, .117, 0xe9debd)
  if (!pickup) m.box(-l - .03, -.199, .567, .048, .398, .12, ivory)
  if (gear) gear.lights = pickup ? lamps.utility : wagon ? lamps.car : bus ? lamps.bus : large ? lamps.ambulance : lamps.sedan
  wheels(m, axles, w, r, gear, wheel)
}

const fleetPaint = [0x527893, 0x417b73, 0x798352, 0x8d9999, 0x476177]
export const wagonPaint = 0x953c4b
type Utility = number | { color: number; tray?: Tray; id?: VehicleId | 'practice' }
export function utilityPaint(x: Utility | 'player') {
  if(typeof x==="object") return x.color
  // Bo mixes one orange for both machines.
  if (x === 'player') return utilityShip.paint
  return fleetPaint[Math.floor(Math.abs(x)) % fleetPaint.length]
}

// Span at least one sample across the body. At ordinary scales this
// plane would sit inside the bodywork so there is nothing extra to draw.
export function distantPaint(m: Mesh, paint: number) {
  if (m.pixelsPerMetre >= 0.7) return
  const w = 0.58 / m.pixelsPerMetre,
    l = Math.max(1.68, 0.92 / m.pixelsPerMetre)
  const material = m.material
  m.material = 0
  m.sheet(-l, -w, 0.78, 2 * l, 2 * w, paint)
  m.material = material
}

export function utility(m: Mesh, x: Utility, gear?: Gear) {
  m.material = 27
  const paint = utilityPaint(x)
  const tray = typeof x === 'object' ? x.tray : x % 2 ? 'canvas' : 'tools'
  const id = typeof x === 'object' ? x.id : undefined
  const square = id === 'hydro' || id === 'pump' || id === 'mechanic'
  const farm = id === 'herd' || id === 'wool' || id === 'mill' || id === 'felling'
  const roof = (farm && id !== 'felling') || id === 'hydro' ? ivory : paint
  const base: Deck = [-.512, 1.19, .815, 1.085, .104]
  chassis(m, 2.148, .897, 1.085, paint, [-1.386, 1.407], .397, square ? 'service' : farm ? 'farm' : 'utility', base, gear)
  cab(m, 'utility', base, [-.426, .849, .759, 1.735, .102], paint, roof, [], gear)
  if (gear?.distant) {
    if (tray === 'flight' || tray === 'medical') for (const s of [-1, 1]) {
      const y = .903 * s
      m.quad([-2.014, y, .916], [2.011, y, .916], [2.011, y, .978], [-2.014, y, .978],
        tray === 'flight' ? 0xd54a1a : 0x268476)
    }
    if (tray === 'medical') clinicCanopy(m)
    else {
      bedSides(m, id, paint, true)
      m.sheet(-2.062, -.741, 1.094, 1.57, 1.482, 0x694538)
      truckLoad(m, tray, id)
    }
    return
  }
  for (const s of [-1, 1]) {
    m.box(-0.824, 0.91 * s - 0.068, 0.288, 1.704, 0.136, 0.084, steel)
    m.box(-.341, .907 * s - .017, .867, .17, .034, .046, rubber)
    m.box(-1.868, s * .797 - .13, .162, .035, .26, .246, rubber)
    m.box(1.814, s * .904 - .014, .911, .086, .028, .054, 0xfca126)
    if (tray === 'flight' || tray === 'medical')
      m.box(-2.014, 0.896 * s - 0.009, 0.916, 4.025, 0.018, 0.062, tray === 'flight' ? 0xd54a1a : 0x268476)
  }
  if (tray === 'medical') {
    clinicCanopy(m)
  } else {
    m.sheet(-2.062, -0.741, 1.094, 1.57, 1.482, 0x624b3c)
    for (const y of [-0.48, -0.24, 0, 0.24, 0.48]) m.sheet(-2.035, y - 0.039, 1.099, 1.448, 0.078, 0x816854)
    bedSides(m, id, paint, false)
    for (const side of [-1, 1]) {
      m.box(-1.678, side * 0.621 - 0.11, 1.095, 0.646, 0.22, 0.133, 0x754537)
      // Stack the lenses so only amber covers the top and upper sides.
      const lensY = side * 0.704 - 0.084, seam = 0.84
      m.box(-2.17, lensY, 0.526, 0.064, 0.168, seam - 0.526, 0x9a2214)
      m.box(-2.174, lensY, seam, 0.068, 0.168, 0.943 - seam, 0xfc922e)
      m.box(-2.175, side * 0.704 - 0.075, 0.53, 0.041, 0.15, 0.083, 0xe6c89d)
    }
    m.box(-2.12, -0.17, 1.222, 0.013, 0.34, 0.071, chrome)
    m.box(-2.165, -0.207, 0.582, 0.042, 0.414, 0.137, ivory)
    m.box(-2.153, -0.59, 0.886, 0.042, 1.18, 0.067, ivory)
    m.box(-0.564, -0.76, 1.085, 0.064, 1.52, 0.33, paint)
    truckLoad(m, tray, id)
  }
}

export function vehicle(m: Mesh, length: number, paint: number, gear?: Gear, id?: VehicleId | 'practice') {
  const l = length / 2
  m.material = 27
  const wagon = paint === wagonPaint || paint === 0xf0d49d || paint === 0x557f75
  if (length <= 5) {
    const compact = id === 'market'
    const base: Deck = [compact ? -1.385 : wagon ? -1.772 : -1.59, 1.102, .806, .949, .103]
    const roof: Deck = compact
      ? [-1.106, .581, .733, 1.511, .108]
      : [wagon ? -1.657 : -1.024, .497, .697, wagon ? 1.52 : 1.453, .112]
    const style = compact ? 'compact' : wagon ? 'wagon' : 'saloon'
    chassis(m, l, .888, .949, paint, [-1.286, 1.228], .344, style, base, gear)
    if ((compact || id === 'tools') && !gear?.distant) {
      const {x,y,z} = fuelCap
      m.tube([x,y+.041,z],[x,y+.012,z],.079,steel,10)
      m.tube([x,y+.012,z],[x,y,z],.057,rubber,10)
    }
    cab(m, style, base, roof, paint, wagon || id === 'guest' ? ivory : paint,
      wagon ? [-1.074, -.327] : [-.327], gear)
    if (gear?.distant) {
      if (wagon && (id === 'campers' || id === 'tools')) wagonLoad(m, id)
      if (id === 'freight')
        for (const s of [-1, 1]) m.box(-1.851, .888 * s - .011, .799, 3.697, .022, .041, 0xe4aa51)
    } else {
      // The saloon has a distinct boot, the wagon a long roof and an
      // accessible latch at the foot of its rear window.
      panels(m, [[1.091, 1.904, .519, .94, .056], [1.118, 1.792, .467, .979, .062]], [paint])
      if (compact) {
        // Nina's short hatch opens from the low sill right to the roof.
        m.box(-2.039, -.133, .799, .054, .266, .043, rubber)
        panels(m, [[-1.93, -1.378, .631, .941, .046], [-1.892, -1.392, .603, .994, .041]], [paint])
        m.box(-1.956, -.636, .987, .105, 1.272, .047, paint)
        m.box(-1.963, -.188, .991, .034, .376, .03, 0x98241c)
      } else if (!wagon) {
        panels(m, [[-1.93, -1.573, .598, .938, .038], [-1.86, -1.62, .533, .976, .052]], [paint])
        m.box(-2.034, -.455, .768, .042, .91, .031, chrome)
      } else {
        wagonLoad(m, id)
        m.box(-2.041, -.126, .772, .056, .252, .055, steel)
      }
      for (const s of [-1, 1]) {
        if (wagon) m.box(-1.811, .888 * s - .013, .788, 3.612, .026, .044, chrome)
        if (id === 'freight') m.box(-1.851, .888 * s - .011, .799, 3.697, .022, .041, 0xe4aa51)
        if (compact) m.box(-.816, .89 * s - .015, .445, 1.57, .03, .066, steel)
        for (const x of [-1.012, -.268])
          m.box(x, .902 * s - .019, wagon ? .74 : .789, .156, .038, .043, rubber)
        m.box(1.614, s * .891 - .012, .77, .096, .024, .045, 0xde8a38)
      }
    }
  } else if (length > 8) {
    const base: Deck = [-l + .23, l - .26, 1.07, 1.424, .14]
    chassis(m, l, 1.152, 1.424, paint, [1.63 - l, l - 1.685], .481, 'coach', base, gear)
    coach(m, base, l, gear)
  } else {
    const base: Deck = [l - 2.438, l - .27, .923, 1.206, .116]
    chassis(m, l, 1.005, 1.206, paint, [-l + 1.103, l - .846], length > 6 ? .466 : .443, 'rescue', base, gear)
    cab(
      m, 'rescue',
      base,
      [l - 2.351, l - (length > 6 ? .599 : .806), .877, 2.268, .122],
      paint,
      ivory,
      [],
      gear,
    )
    rescueBody(m, l, paint, !!gear?.distant)
  }
  return length > 8 ? 'bus' : length > 5 ? 'rescue' : id === 'market' ? 'compact' : wagon ? 'wagon' : 'car'
}

export function timber(m: Mesh, gear?: Gear, freight = false) {
  m.material = 27
  const paint = freight ? 0x206454 : 0xc74421
  if (gear) gear.lights = lamps.timber
  wheels(m, [-2.689, -1.597, 2.482], .989, .503, gear, 'commercial')
  haulBody(m, paint, freight, gear)
}

const contact = [
  [-1, -1],
  [1, -1],
  [1, 1],
  [1, 1],
  [-1, 1],
  [-1, -1],
]

// The sprung shell and its lights lean together. Wheels remain on the
// road plane, steering about their own contact patches.
export function drawGear(
  m: Mesh,
  gear: Gear,
  car: Pick<
    Vehicle,
    | 'x'
    | 'y'
    | 'z'
    | 'c'
    | 's'
    | 'slope'
    | 'steer'
    | 'braking'
    | 'distance'
    | 'frontLeft'
    | 'frontRight'
    | 'turn'
    | 'lift'
  > & { grade?: number; gear?: number; signal?: number; slipTravel?: number; axleWarp?: number },
  pixelsPerMetre = Infinity,
  time = 0,
) {
  const body = m.transform
  const { brake, amber, turn } = gear.lights
  if (car.signal && Math.sin(time * 8 + brake[0]) > 0) {
    litLens(m, amber, car.signal, 0xffcc39)
    litLens(m, turn, car.signal, 0xffb628)
  }
  if (car.gear === -1) {
    for (const side of [-1, 1])
      m.box(brake[0] - .014, side * brake[1] - .069, .534, .032, .138, .072, 0xffffdd)
  }
  if (car.braking) for (const side of [-1, 1]) litLens(m, brake, side, 0xff4016)
  const { c, s, slope, distance } = car
  const road = roadFrame(car, false)
  const tangent = Math.tan(car.steer)
  for (const wheel of gear.wheels) {
    const { x, y, r } = wheel
    const suspension = car.axleWarp === undefined ? 0 : (x * y < 0 ? car.axleWarp : -car.axleWarp) - .015
    // Small contact patches tie the tyre to the deck even under a
    // pitched body. They share the existing soft particle material.
    const radius = pixelsPerMetre * r
    const contactShade = .54 * Math.min(1, (radius - 3) / 4)
    if (contactShade > 0) {
      for (const [u, v] of contact) {
        const a = x + u * 0.45,
          b = y + v * 0.25
        m.write(
          car.x + c * a - s * b,
          car.y + s * a + c * b,
          car.z + car.lift + a * slope + b * (car.grade ?? 0) + suspension + 0.012,
          0x241d1a,
          13 + contactShade + (u + 1) * 8 + (v + 1) * 16,
        )
      }
    }
    const rolling = x > 0 ? (y < 0 ? car.frontLeft : car.frontRight) : distance - y * car.turn
    const travel = rolling + (car.slipTravel ?? 0)
    const u = Math.cos(travel / r),
      v = Math.sin(travel / r)
    // Both front wheels point around the same instantaneous turn centre.
    const steer = x > 0 ? Math.atan2(tangent, 1 - (y * tangent) / gear.wheelbase) : 0
    const a = Math.cos(steer),
      b = Math.sin(steer)
    m.transform = ([l, t, h]) => {
      const forward = l * u + h * v
      const dx = x + a * forward - b * t
      const dy = y + b * forward + a * t
      return road.place([dx, dy, r + suspension + h * u - l * v])
    }
    m.stamp(radius < 2 ? wheel.distant : wheel.mesh)
  }
  m.transform = body
}
