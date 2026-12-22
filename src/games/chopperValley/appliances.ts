import { panels } from './forms.ts'
import type { Mesh } from './geometry.ts'
import { windowCut } from './coachwork.ts'

const ivory = 0xfff3d7, steel = 0x415058, aluminium = 0xc5c6b4, green = 0x268476
const amber = 0xffac2c, red = 0xc1261b, blue = 0x3872ae

function cross(m: Mesh, x: number, y: number, h: number, size: number) {
  const r = size / 2, b = size * .132
  if (y === 0) {
    m.sheet(x - r, -b, h, size, 2 * b, green)
    for (const v of [-r, b]) m.sheet(x - b, v, h, 2 * b, r - b, green)
  } else {
    m.box(x - r, y - .009, h - b, size, .018, b * 2, green)
    for (const z of [-r, b]) m.box(x - b, y - .009, h + z, b * 2, .018, r - b, green)
  }
}

// The response ute carries a removable kit canopy. The ambulance has
// taller patient doors. Both use the same frosted split rear windows.
function rearWindows(m: Mesh, back: number, low: number, high: number, paint: number) {
  for (const side of [-1, 1]) {
    windowCut(m, m, (u, v) => [-back - .014, side * (.073 + u * .655), low + v * (high - low)],
      paint, .062, .938, .074, .93, .071, .091)
    m.box(-back - .008, .401 * side - .31, low + .019, .021, .62, high - low - .038, 0x254550)
    m.box(-back - .051, .139 * side - .073, low - .128, .06, .146, .044, steel)
  }
}

export function clinicCanopy(m: Mesh) {
  panels(m, [[-2.146, -.501, .914, 1.019, .105],
    [-2.146, -.501, .914, 1.735, .105], [-2.037, -.567, .82, 1.847, .12]], [ivory])
  cross(m, -1.31, 0, 1.859, 1.145)
  for (const s of [-1, 1]) {
    m.box(-2.045, s * .915 - .012, 1.166, 1.44, .024, .124, green)
    cross(m, -1.313, s * .916, 1.51, .311)
    m.box(-2.169, s * .702 - .082, .531, .057, .164, .264, red)
    m.box(-2.169, s * .702 - .082, .795, .057, .164, .112, amber)
  }
  rearWindows(m, 2.146, 1.316, 1.691, ivory)
  m.box(.273, -.277, 1.83, .256, .554, .044, steel)
  for (const s of [-1, 1]) m.box(.299, s * .13 - .113, 1.874, .204, .226, .078, blue)
  m.box(-2.177, -.199, .598, .052, .398, .121, ivory)
}

function lockers(m: Mesh, side: number) {
  // Each roller shutter returns into its own bay. Keep enough space for
  // the wheel underneath and the hose couplings at the leading edge.
  for (const x of [-3.077, -1.743]) {
    m.box(x, side * 1.031 - .019, 1.28, 1.237, .038, .898, aluminium)
    for (const h of [1.323, 1.748, 2.145]) m.box(x, side * 1.05 - .003, h, 1.237, .01, .022, 0x949993)
    m.box(x + .478, side * 1.059 - .018, 1.376, .281, .036, .049, steel)
  }
  m.box(-.383, side * 1.029 - .018, 1.278, 1.049, .036, .899, steel)
  // Paired pressure gauges above the outlets are visible from the road.
  for (const x of [-.146, .318]) {
    const disk = (z: number, r: number, out: number, width: number, color: number) =>
      m.tube([x, side * out, z], [x, side * (out + width), z], r, color, 9)
    disk(1.912, .104, 1.042, .036, ivory)
    disk(1.541, .151, 1.043, .075, aluminium)
    disk(1.541, .102, 1.117, .022, 0x2c3a3b)
    m.box(x - .095, side * 1.066 - .034, 1.697, .198, .068, .049, 0xdf592c)
  }
  m.box(-.481, side * 1.012 - .099, .458, 1.288, .198, .092, steel)
}

function ladder(m: Mesh, half: number) {
  const start = -half + .25, span = 4.451
  for (const s of [-1, 1]) {
    const y = s * .346
    m.box(start, y - .043, 2.476, span, .086, .14, steel)
    for (const u of [.26, span - .47]) m.box(start + u, y - .078, 2.439, .109, .156, .093, steel)
  }
  for (let j = 0; j < 13; j++) m.box(start + .111 + j * .347, -.309, 2.525, .068, .618, .065, aluminium)
  // Hard suction line, strapped beside the ladder, clear of the lockers.
  m.tube([start, .651, 2.524], [.581, .651, 2.524], .077, 0x7c3324, 7)
  for (const u of [start, .446]) m.tube([u, .651, 2.524], [u + .142, .651, 2.524], .091, aluminium, 7)
}

export function rescueBody(m: Mesh, half: number, paint: number, far: boolean) {
  const medical = paint === green
  const tail = -half, end = half - 2.446
  const body = medical ? ivory : paint
  panels(m, [[tail, end, 1.032, 1.044, .118], [tail, end, 1.032, 2.307, .118],
    [tail + .092, end - .098, .943, 2.443, .131]], [body, ivory])
  // Push the bar slightly into the radius of the roof. The moving
  // ambulance's two strobe lenses register on the same housing.
  const bar = half - 1.5
  m.box(bar - .198, -.726, 2.374, .396, 1.452, .102, steel)
  m.box(bar - .163, -.26, 2.476, .326, .52, .094, ivory)
  for (const s of [-1, 1]) {
    m.box(bar - .163, s * .48 - .22, 2.476, .326, .44, .135, s > 0 ? red : blue)
    m.box(tail + .114, 1.032 * s - .012, 1.094, end - tail - .223, .024, .134, medical ? green : ivory)
    m.box(half - 2.157, s * 1.011 - .016, .986, .181, .032, .048, steel)
    if (!medical) {
      m.box(half - 2.442, s * 1.003 - .013, 1.056, 2.231, .026, .065, ivory)
      m.box(-1.544, s * 1.003 - .026, .578, .945, .052, .422, 0xb23a25)
      m.box(-1.206, s * 1.031 - .023, .908, .267, .046, .05, aluminium)
      m.box(-2.781, s * .895 - .14, .208, .041, .28, .394, steel)
    }
    m.box(half - 2.261, s * .98 - .093, .405, .832, .186, .093, steel)
    if (medical) {
      if (!far) cross(m, -.95, s * 1.036, 1.788, .704)
      m.box(tail + .197, s * 1.033 - .009, 2.181, .194, .018, .069, amber)
    } else if (!far) lockers(m, s)
    else {
      const y = s * 1.045
      for (const x of [-3.077, -1.743, -.383]) {
        const end = x + (x < -1 ? 1.237 : 1.049)
        m.quad([x,y,1.28], [end,y,1.28], [end,y,2.178], [x,y,2.178], x < -1 ? aluminium : steel)
      }
    }
  }
  if (medical) cross(m, -1.195, 0, 2.457, 1.517)
  else if (!far) ladder(m, half)
  else {
    for (const y of [-.39, .304, .588]) m.box(tail + .25, y, 2.45, 4.43, .086, .159, y > .4 ? 0x7c3324 : steel)
    for (let j = 0; j < 13; j++) m.sheet(tail + .361 + j * .347, -.308, 2.582, .073, .616, aluminium)
  }
  if (far) return
  for (const s of [-1, 1]) {
    m.box(tail - .052, .842 * s - .052, 1.214, .058, .104, .216, red)
    m.box(tail - .052, .842 * s - .052, 1.43, .058, .104, .118, amber)
    m.box(tail - .021, s * .423 - .368, 1.088, .035, .736, .139, medical ? green : ivory)
    if (!medical) m.box(tail - .045, s * .105 - .071, 1.327, .058, .142, .049, steel)
  }
  if (medical) rearWindows(m, half, 1.633, 2.136, ivory)
  else {
    m.box(tail - .025, -.692, 1.565, .046, 1.384, .527, aluminium)
    m.box(tail - .056, -.057, 1.568, .056, .114, .515, paint)
    m.box(tail - .041, -.543, 1.984, .029, 1.086, .045, ivory)
  }
  m.box(tail - .178, -.876, .417, .271, 1.752, .091, steel)
}
