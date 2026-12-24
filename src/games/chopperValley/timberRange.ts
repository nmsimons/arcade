// Each summit gives its position, elevation and spread at the foot of
// the ridge, in metres. Interpolate along the crest between summits.
const ridges = [
  // Tie the first ridge out of Riverside to the divide. The old saddle
  // led south out of the survey, well below the helicopter's ceiling.
  [[534, 727, 221, 113], [604, 678, 251, 141], [685, 718, 218, 112],
    [738, 694, 239, 131], [801, 724, 212, 117], [873, 679, 259, 148],
    [941, 709, 225, 139], [1015, 622, 235, 154]],
  [[956, 763, 217, 131], [1015, 622, 235, 154], [1083, 529, 259, 169],
    [1097, 459, 213, 145], [1163, 371, 228, 136], [1196, 293, 262, 130],
    [1292, 263, 211, 121], [1376, 283, 244, 156], [1460, 329, 216, 127],
    [1517, 377, 241, 132], [1492, 476, 228, 118], [1498, 556, 260, 119],
    [1512, 634, 243, 135], [1446, 712, 252, 124], [1353, 756, 252, 124],
    [1264, 760, 238, 143], [1198, 740, 267, 126], [1114, 703, 209, 111],
    [1020, 723, 245, 133], [956, 763, 217, 131]],
  [[1083, 529, 259, 169], [1118, 607, 225, 122], [1174, 552, 253, 121],
    [1250, 514, 206, 109], [1279, 451, 242, 128], [1298, 359, 214, 101],
    [1376, 283, 244, 156]],
]
const crests = ridges.flatMap(points => points.slice(1).map(([x, y, z, width], i) => {
  const [a, b, h, w] = points[i], dx = x - a, dy = y - b
  return { a, b, h, w, dx, dy, dz: z - h, dw: width - w, scale: 1 / (dx * dx + dy * dy) }
}))

function ease(a: number, b: number, x: number) {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

// A high saddle in each spur. The first looks along the outer valley,
// the second towards the timber line. Leave a deeper bowl between them
// to give a turning pilot room to recover lift or reverse course.
function saddle(u: number, v: number, fold: number, rib: number, z: number) {
  const bend = 41 * Math.cos((u + 36) / 46)
  const across = v + bend + (.33 * (u - 235) - bend) * ease(116, 184, u) + 1.4 * fold
  const outer = 136 - .0042 * (u + 36) ** 2
  const inner = 139 - (u < 92 ? .0048 : .0022) * (u - 92) ** 2
  const bed = Math.max(68, outer, inner) + 1.2 * fold
  // Draw out the snowfields ahead of each lip. Outcrops break through
  // on one side and recede into the opposite bank through the turn.
  const distance = Math.abs(across)
  const shoulder = ease(8, 40, distance)
  const cut = bed + across ** 2 * (.021 + .004 * fold) + shoulder * (9 * rib + 5 * Math.sin(.15 * u))
  const apron = Math.max(0, bed - 2 + .011 * across ** 2 - z)
  const approach = z + apron * (1 - ease(19, 46, distance))
  const gap = ease(-197, -119, u) * (1 - ease(184, 237, u))
  return z + (Math.min(approach, cut) - z) * gap
}

export function timberRange(x: number, y: number, ground: number, edge: number) {
  // u follows the approach southeast. v measures distance across it.
  const dx = x - 1160, dy = y - 442
  const u = .8 * dx + .6 * dy, v = .8 * dy - .6 * dx
  const fold = Math.sin(.073 * v + .017 * u) + .6 * Math.cos(.054 * u - .112 * v)
  const rib = Math.sin(.041 * u + .018 * v + fold) + .47 * Math.sin(.24 * v + .092 * u)
  const a = x + 6 * fold + 3 * rib, b = y + 5 * Math.sin(.086 * x - .052 * y) - 4 * rib
  let peak = 0
  for (const r of crests) {
    const p = a - r.a, q = b - r.b
    const t = Math.max(0, Math.min(1, (p * r.dx + q * r.dy) * r.scale))
    const d = Math.hypot(p - t * r.dx, q - t * r.dy) / (r.w + t * r.dw)
    peak = Math.max(peak, (r.h + t * r.dz) * (1 - d))
  }
  const gully = (1 - Math.abs(Math.sin(.113 * v - .05 * u + fold))) ** 3
  let z = Math.max(ground, peak + (11 * rib + 7 * fold - 14 * gully) * ease(0, 68, peak))
  if (u > -197 && u < 237) z = saddle(u, v, fold, rib, z)
  // Keep the steep southern headwall behind the springs, with a wider
  // apron on either side of the meadow and below the eastern peaks.
  const hollow = Math.hypot(.78 * (x - 1254) + .14 * (y - 668), (y - 653) * (y < 653 ? 1.31 : 1)) - 67 + 2.5 * rib
  const station = Math.max(1342 - a, a - 1410, 556 - b, b - 684)
  const toe = Math.min(ease(0, 25, hollow), ease(0, 32, station))
  return ground + (z - ground) * toe * ease(0, 72, edge)
}
