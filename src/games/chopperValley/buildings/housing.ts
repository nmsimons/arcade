import { pilotCabin } from '../pilotName.ts'
import { palette } from './inventory.ts'
import type { Layout } from './interiors.ts'

const { pine, brick, ochre, blue, teal, sage } = palette

// All measurements refer to wall centres. The back row leaves the whole
// entry side open, including the approach to the hand basin. Left/right
// refer to the door as seen on the plan, looking in from the street.
export function washroom(p: Layout, l: number, t: number, r: number, b: number, fromLeft: boolean) {
  const { put, area } = p
  area('Bathroom', l, t, r, b, 'tile')
  const edge = fromLeft ? r : l
  const side = fromLeft ? 1 : -1
  const tub = b - t > 3.05 && r - l > 2.3
  put(tub ? 'bath' : 'shower', edge - side * (tub ? 0.61 : 0.66), t + (tub ? 1.04 : 0.66))
  // At the turnoff the bedroom opens beside the tub. Keep both doorways clear.
  if (p.f.household === 'turnoff') put('toilet', r - .555, b - .63, 1)
  else put('toilet', (fromLeft ? l : r) + side * 0.621, t + 0.555)
  put('basin', edge - side * 0.416, b - 0.63, fromLeft ? 1 : 3)
}

export function cabin(p: Layout, pilot: boolean) {
  const { put, area, line, rug, f } = p
  const captain = f.household === 'mckay'
  const cloth = pilot ? teal : captain ? brick : blue
  // Keep the wake-up spot, the path between the doors and both sides of
  // the chart accessible. The little wet room shares the kitchen plumbing.
  area(pilot ? pilotCabin : 'Living room', -3, -4, 0.72, 4)
  put('bed', -2.12, -2.55, 0, cloth)
  put('nightstand', -1.195, -3.516, 0, cloth)
  line(true, 0.72, -4, -1.58, [[-2.29, 0.96]])
  line(false, -1.58, 0.72, 3)
  washroom(p, 0.72, -4, 3, -1.58, true)
  area('Kitchen', 0.72, -1.58, 3, 4, 'wood')
  put('icebox', 2.485, -0.982, 1, cloth)
  put('sink', 2.485, -0.035, 1)
  put('range', 2.47, 0.902, 1)
  put(pilot ? 'charts' : 'breakfast', 1.864, 2.26, 1)
  put('chair', 1.04, 2.26, 3)
  put('windowSeat', 1.864, 3.504, 2, cloth)
  put('stove', -2.363, -0.441, 3)
  put('firewood', -2.538, 0.376, 3)
  if (pilot) rug(-0.975, 0.185, 0.965, 1.47, cloth)
  put(pilot || captain ? 'pegs' : 'books', -2.53, 1.774, 3, cloth)
  put('sofa', -1.765, 3.323, 2, captain ? blue : pine)
  put('lowTable', -1.574, 1.99, 0, cloth)
  rug(-1.523, 2.18, 1.86, 1.93, captain ? ochre : 0xa9543a)
}

// The furniture faces into the room even on the opposite bank. Reflect
// the door centres with the walls, keeping both exterior doors in line.
export function reflect(p: Layout): Layout {
  return {
    f: p.f,
    put: (item, x, y, turn = 0, cloth) => p.put(item, -x, y, (4 - turn) % 4, cloth),
    area: (name, l, t, r, b, finish) => p.area(name, -r, t, -l, b, finish),
    line: (side, fixed, lo, hi, holes) =>
      side
        ? p.line(true, -fixed, lo, hi, holes)
        : p.line(
            false,
            fixed,
            -hi,
            -lo,
            holes?.map(([x, ...rest]) => [-x, ...rest]),
          ),
    rug: (x, y, w, d, cloth) => p.rug(-x, y, w, d, cloth),
  }
}

// Run all cabinets to the same front edge so they read as one fitted
// kitchen. Leave usable counter between water and heat.
export function kitchenRun(p: Layout, x: number, t: number, short = false) {
  const { put } = p
  put('fridge', x + 0.375, t + 0.526)
  put('sink', x + 1.32, t + 0.571)
  put(short ? 'kettle' : 'prep', x + (short ? 2.28 : 2.45), t + 0.571)
  put('range', x + (short ? 3.04 : 3.38), t + 0.556)
}

export function meals(
  p: Layout,
  x: number,
  y: number,
  seats = 4,
  table: 'breakfast' | 'dining' | 'charts' = 'dining',
) {
  p.put(table, x, y)
  for (const s of [-1, 1]) {
    if (seats < 4) p.put('chair', x, y + s * 0.809, s < 0 ? 0 : 2)
    else for (const i of [-1, 1]) p.put('chair', x + i * 0.476, y + s * 0.809, s < 0 ? 0 : 2)
  }
}

function sleepingRoom(p: Layout, a: number, t: number, b: number, cloth: number, single: boolean) {
  const { put, area, line } = p
  area('Bedroom', -a, t, -0.78, b)
  line(true, -0.78, t, b, [[b - 1.14, 1.02]])
  if (p.f.household === 'solis') {
    // Leave both people an independent bedside, drawer and route out.
    put('bed', -a + 1.27, t + 0.761, 3, ochre)
    put('bed', -a + 1.27, b - 0.761, 3, teal)
    put('nightstand', -a + 0.501, (t + b) / 2, 3, pine)
    put('wardrobe', -1.254, t + 0.926, 1)
    p.rug(-a + 1.848, (t + b) / 2, 1.947, 0.648, sage)
    return
  }
  const bed = -a + (single ? 1.01 : 1.827)
  put(single ? 'bed' : 'double', bed, t + 1.263, 0, cloth)
  put('nightstand', bed + (single ? 0.914 : 1.173), t + 0.46, 0, cloth)
  put('wardrobe', -1.254, t + 0.926, 1)
  if (single) put('luggage', -a + 1.18, b - 0.436, 2, cloth)
  else put(p.f.vacant ? 'carton' : 'lamp', -a + 0.511, t + 0.465)
  if (!p.f.vacant) p.rug(bed + (single ? 1.036 : 1.28), t + 1.954, 0.68, 1.95, sage)
}

function bellHouse(p: Layout) {
  const { put, area, line, rug } = p
  // Two separate doors off the hall. Nobody has to walk through Evie's
  // room to get to the bath after the night shift.
  const east = reflect(p)
  sleepingRoom(east, 5.5, -3.5, 0.06, teal, false)
  line(false, 0.06, 0.78, 5.5)
  sleepingRoom(east, 5.5, 0.06, 3.5, ochre, true)

  line(true, -3.08, -3.5, -0.914, [[-1.755, 1]])
  line(false, -0.914, -5.5, -3.08)
  washroom(p, -5.5, -3.5, -3.08, -0.914, false)
  area('Kitchen', -3.08, -3.5, -0.3, -0.914)
  put('washer', -2.516, -2.967)
  put('kettle', -1.777, -2.962)
  // The kitchen turns the corner round the bathroom. Separate the hot
  // plate from the fridge and leave a landing surface beside the sink.
  area('Kitchen', -5.5, -0.914, -3.712, 3.5, 'tile')
  put('fridge', -4.936, -0.331, 3)
  put('sink', -4.981, 0.617, 3)
  put('prep', -4.981, 1.753, 3)
  put('range', -4.966, 2.688, 3)
  area('Lounge', -3.712, -0.914, -0.25, 3.5)
  meals(p, -2.062, -0.154)
  put('sofa', -2.095, 2.87, 2, pine)
  put('lamp', -3.416, 3.036)
  rug(-2.105, 2.036, 2.415, 1.419, brick)
  put('books', -0.681, 2.512, 1)
}

export function cottage(layout: Layout, a: number, d: number) {
  const home = layout.f.household
  if (home === 'bell') return bellHouse(layout)
  const p = home === 'dale' || home === 'hart' || home === 'birch' ? reflect(layout) : layout
  const { put, area, line, rug } = p
  const turnoff = home === 'turnoff'
  const study = home === 'ito' || home === 'hart' || turnoff
  const rented = home === 'pine' || home === 'birch'
  const cloth = study ? blue : home === 'dale' || home === 'solis' ? teal : brick
  const split = -a + 2.46
  sleepingRoom(p, a, -d, -0.12, cloth, home === 'vale')
  line(false, -0.12, -a, -0.78, turnoff ? [[split - .7, 1.02]] : [])
  line(true, split, -0.12, d, [[1.925, 1.02]])
  washroom(p, -a, -0.12, split, d, false)

  // Survey notes at the window, a place to pull off boots at the sawyer's
  // or to bring in market orders at the grocer's.
  area(study ? 'Study' : 'Boot room', split, -0.12, -0.37, d)
  if (!p.f.vacant) put('washer', split + 0.55, 0.414)
  if (study) {
    put('desk', split + 0.998, d - 0.61, 2)
    if (!p.f.vacant) put('chair', split + 1.114, d - 1.371)
  } else {
    put(rented ? 'linenBench' : 'shoeRack', split + 1.051, d - 0.502, 2, cloth)
    if (home === 'vale') put('tool', split + 1.742, 0.409)
  }

  if (turnoff) {
    // The kitchen and bedroom open opposite one another off the hall.
    // Leave a straight run from the front porch through to the back door.
    area('Kitchen', .78, -d, a, .15, 'tile')
    line(true, .78, -d, .15, [[-1.26, 1.12]])
    line(false, .15, .78, a)
    kitchenRun(p, a - 3.98, -d)
    put('charts', 3.02, -1.01)
    put('chair', 3.02, -1.85)
    if (!p.f.vacant) put('chair', 4.23, -1.01, 1)
    area('Living room', .55, .15, a, d)
    put('stove', 1.21, .84, 1)
    put('firewood', 1.16, 1.74, 3)
    put('sofa', 2.99, 3.1, 2, brick)
    if (p.f.vacant) return
    put('lowTable', 3.01, 1.89, 0, ochre)
    put('armchair', 4.36, 1.29, 1, pine)
    put('lamp', 4.45, 3.18)
    put('plant', 1.29, 3.17)
    rug(2.97, 2.01, 2.56, 2.11, 0x386e68)
    rug(-.1, 1.34, .99, 3.16, ochre)
    return
  }
  area('Kitchen', 0.55, -d, a, -0.1, 'tile')
  kitchenRun(p, a - 3.98, -d)
  const table = home === 'ito' ? 'charts' : home === 'dale' || home === 'solis' ? 'dining' : 'breakfast'
  meals(p, a - 2.202, -d + 2.93, table === 'dining' ? 4 : 2, table)
  if (a > 5.4) put('kettle', a - 4.396, -d + 0.571)
  area('Lounge', 0.55, -0.1, a, d)
  if (home === 'cole' || home === 'pine' || home === 'ito') {
    put('sofa', a - 2.138, d - 0.646, 2, pine)
    put('lowTable', a - 2.185, d - 1.865, 0, blue)
    put('armchair', a - 0.642, 1.329, 1, cloth)
    put('stove', 1.165, 0.794, 3)
    put('firewood', 1.138, 1.686, 3)
    put('plant', a - 0.579, d - 0.59)
    rug(a - 2.154, d - 1.653, 2.426, 2.01, 0xb0593f)
  } else {
    put('sofa', a - 0.672, 1.792, 1, cloth)
    put('lowTable', a - 1.882, 1.791, 1)
    put('lamp', a - 0.573, d - 0.527)
    put(home === 'solis' || rented ? 'books' : 'tv', 1.067, 2.203, 3)
    put('plant', 1.036, d - 0.516)
    rug(a - 2.048, 1.82, 2.27, 2.554, home === 'solis' ? brick : ochre)
  }
}

// The top landing opens onto the kitchen, not through a tenant's bed.
// Ground-floor stock stays downstairs. These two flats have very different
// widths behind the same stair, so the smaller one has a two-seat table.
export function shopFlat(p: Layout, l: number, r: number, d: number) {
  const { put, area, line, rug, f } = p
  const merchant = f.id === 'hardware'
  const narrow = r - l < 6
  const cloth = merchant ? blue : brick
  const end = r - 2.39
  line(false, 2, l, r, [[l + 1.626, 1.07]])
  line(false, -1.19, end, r)
  line(true, end, -1.19, 2, [[1.068, 1.007]])
  washroom(p, end, -1.19, r, 2, true)

  area('Bedroom', l, 2, r, d)
  const bed = r - 1.887
  put('double', bed, 3.27, 0, cloth)
  put('nightstand', bed + 1.18, 2.488, 0, cloth)
  put('nightstand', bed - 1.18, 2.488, 0, cloth)
  put('wardrobe', l + 0.469, 3.428, 3)
  rug(bed, 4.935, 2.336, 0.787, sage)
  if (!narrow) {
    put(merchant ? 'desk' : 'books', l + 3.971, d - 0.566, 2)
    if (merchant) {
      put('chair', l + 3.971, d - 1.393)
      put('armchair', l + 2.942, 2.745, 0, teal)
      put('lamp', l + 2.171, 3.592)
    } else put('armchair', l + 2.663, d - 0.676, 2, pine)
  }

  area('Kitchen', l, -d, r, -1.19, 'tile')
  kitchenRun(p, r - 3.977, -d)
  meals(p, r - 2.12, -d + 3.01, narrow ? 2 : 4, merchant ? 'breakfast' : 'dining')
  if (!narrow) put('washer', r - 4.323, -d + 0.569)
  if (merchant) {
    put('books', l + 3.392, -d + 0.43)
    put('desk', l + 2.182, -d + 2.42, 2)
    put('chair', l + 2.182, -d + 1.66)
  }

  area('Lounge', l, -1.19, end, 2)
  const x = narrow ? l + 0.63 : end - 2.187
  put('sofa', x, narrow ? -0.036 : -0.566, narrow ? 3 : 0, merchant ? pine : blue)
  if (!narrow) {
    put('lowTable', x - 0.09, 0.569, 0)
    put('books', l + 0.46, 0.765, 3)
    if (merchant) {
      put('armchair', l + 2.803, 0.803, 3, cloth)
      put('stove', l + 0.636, -1.443, 3)
      put('firewood', l + 0.542, -2.271, 3)
    }
  }
  rug(narrow ? x + 0.735 : x, 0.277, narrow ? 1.715 : 2.245, 1.921, merchant ? ochre : 0xa55336)
}

function flat(p: Layout, l: number, t: number, r: number, b: number, cloth: number) {
  const { put, area, rug } = p
  area('Studio apartment', l, t, r, b)
  put('bed', l + 3.341, t + 0.84, 3, cloth)
  put('sink', r - 0.51, t + 0.845, 1)
  put('range', r - 0.525, t + 1.775, 1)
  put('icebox', r - 0.51, t + 2.503, 1)
  if (b - t > 4.8) put('dresser', l + 1.14, b - 0.465, 2)
  put('dropLeaf', l + 3.786, b - 0.53, 2, cloth)
  if (r - l > 7) {
    put('armchair', r - 1.396, b - 0.671, 2, pine)
    put('nightstand', l + 4.964, t + 0.506)
  }
  rug(l + 3.492, t + 1.86, 2.13, 0.761, ochre)
}

function guest(p: Layout, l: number, t: number, r: number, b: number, cloth: number, n: number) {
  const { put, area, rug, f } = p
  const w = r - l
  const occupied = !!f.windows && f.id === 'hotel' && f.level === 1
  const steward = occupied && n === 4
  const hiking = occupied && n <= 2
  const twin = w > 8
  const x = twin ? r - 1.926 : r - (w > 6 ? 1.951 : 0.966)
  area('Guest room', l, t, r, b)
  put(w > 6 ? 'double' : 'bed', x, t + 1.267, 0, cloth)
  put('nightstand', x - (w > 6 ? 1.218 : 0.89), t + 0.468, 0, cloth)
  rug(x, t + 2.92, w > 6 ? 2.72 : 1.829, 0.847, sage)
  if (twin) {
    put('bed', x - 2.327, t + 1.267, 0, cloth)
    if (b - t > 4.93) put('nightstand', x - 3.138, t + 0.468)
  }
  if (b - t > 4.93) {
    // Low luggage at the entry. Keep the tall wardrobe against the end
    // wall so the pilot and other guests stay in view as they arrive.
    const desk = r - (w < 5 ? 2.518 : 2.35)
    put('wardrobe', r - 0.526, b - 1.118, 1)
    put(hiking ? 'trailDesk' : 'writing', desk, b - 0.56, 2, cloth)
    put('chair', desk, b - 1.289)
    if (steward) put('books', l + 0.885, b - 0.45, 2)
    else put(hiking ? 'luggage' : 'linenBench', l + 0.951, b - 0.507, 2, n === 1 ? brick : blue)
    if (w > 6 && !twin) {
      // The innkeeper keeps her own books here. A spare suite is set
      // with towels and a kettle, ready for the next arrival.
      put('armchair', l + 1.083, t + 4.898, 3, steward ? brick : pine)
      put('lowTable', l + 2.292, t + 4.82, 1, cloth)
      put(steward ? 'dresser' : 'kettle', r - 0.528, t + 3.984, 1)
      if (b - t > 8.5) {
        put('lamp', l + 0.56, t + 5.966)
        put('armchair', l + 2.291, t + 6.372, 2, cloth)
      }
    } else if (w > 8) {
      put('armchair', l + 2.854, t + 1.051, 0, pine)
      put('lamp', l + 3.596, t + 0.576)
    }
  } else {
    put('wardrobe', l + 1.981, b - 0.483, 2)
    put('linenBench', l + 3.428, t + 0.516, 0, cloth)
    put('dropLeaf', l + 4.412, b - 0.55, 2, cloth)
  }
}

// Each front or rear window belongs to one suite. Put the shower room
// against the hall so light reaches the bed and desk. Preserve the key
// order of the Switchback's guests from the stairs across the corridor.
export function lodgings(layout: Layout, a: number, d: number) {
  const studios = layout.f.id === 'flats'
  const hall = a > 7.45 ? 1.26 : 0.83
  const fabrics = [brick, blue, teal, ochre]
  let n = 0
  for (const west of [true, false]) {
    const p = west ? reflect(layout) : layout
    const { line } = p
    const edge = west ? a - 1.73 : a
    const y = west ? d - 1.54 : d
    const passage = studios ? 3.177 : Math.min(y - 1.208, 3.49)
    line(true, hall, -y, y, [
      [-y + passage, 1.015],
      [passage, 1.015],
    ])
    if (west) for (const end of [-y, y]) line(false, end, hall, edge + 0.08)
    line(false, 0, hall, edge)
    for (const t of [-y, 0]) {
      const edgeBath = hall + 2.19
      line(true, edgeBath, t, t + 2.43, [[t + 1.79, 0.938]])
      line(false, t + 2.43, hall, edgeBath)
      const cloth = fabrics[(n + layout.f.level - 1 + fabrics.length) % fabrics.length]
      if (studios) flat(p, hall, t, edge, t + y, cloth)
      else guest(p, hall, t, edge, t + y, cloth, n + 1)
      washroom(p, hall, t, edgeBath, t + 2.43, false)
      n++
    }
  }
}

export function farmhouseKitchen(p: Layout, l: number, t: number, r: number, b: number) {
  const { put, area } = p
  area('Kitchen', l, t, r, b, 'tile')
  kitchenRun(p, l + 0.366, t)
  meals(p, r - 1.881, t + 3.889, 2, 'breakfast')
  put('kettle', r - 0.558, t + 2.075, 1)
  put(p.f.household === 'vega' ? 'produce' : 'prep', r - 1.217, b - 0.605, 2)
}

// The west ranges share a wall with the stairs. The chalet's narrow
// galley is one cabinet deep, with a continuous standing lane to its door.
export function familyRoom(p: Layout, name: string, l: number, t: number, r: number, b: number) {
  const { put, area, rug, f } = p
  const chalet = f.id === 'chalet'
  const cloth = chalet ? brick : f.household === 'vega' ? teal : blue
  const x = (l + r) / 2,
    y = (t + b) / 2
  if (name === 'Bathroom' && !chalet) {
    washroom(p, l, t, r, b, false)
    return
  }
  if (name === 'Sewing room' && f.household === 'rhodes') name = 'Bedroom'
  area(name, l, t, r, b, ['Kitchen', 'Bathroom', 'Laundry', 'Washroom'].includes(name) ? 'tile' : 'wood')
  switch (name) {
    case 'Kitchen':
      put('fridge', l + 0.469, t + 0.563, 3)
      put('sink', l + 0.424, t + 1.51, 3)
      put('prep', l + 0.424, t + 2.64, 3)
      put('range', l + 0.439, t + 3.569, 3)
      put('kettle', l + 0.424, t + 4.33, 3)
      put('pantry', l + 0.37, b - 1.233, 3)
      break
    case 'Bathroom':
      put('shower', x, t + 0.703)
      put('basin', l + 0.373, y + 0.028, 3)
      put('toilet', x, b - 0.567, 2)
      break
    case 'Laundry':
      if (chalet) {
        // The sink and washer back onto the bathroom plumbing.
        put('washer', l + 0.533, t + 0.481)
        put('basin', r - 0.533, t + 0.39)
        put('linen', x, b - 0.453, 2)
        break
      }
      put('washer', l + 0.57, t + 0.506)
      put('sink', l + 1.473, t + 0.51)
      put('bootBench', x, b - 0.553, 2, cloth)
      break
    case 'Washroom':
      put('toilet', l + 0.636, t + 0.557)
      put('basin', l + 1.619, t + 0.409)
      put('locker', l + 1.081, b - 0.439, 2)
      break
    case 'Sewing room':
      put('sewing', x, b - 0.549, 2, cloth)
      put('chair', x, b - 1.262)
      put('shelf', x, t + 0.461)
      break
    case 'Main bedroom':
      put('double', chalet ? r - 1.219 : x, chalet ? t + 1.793 : t + 1.27, chalet ? 1 : 0, cloth)
      put('nightstand', chalet ? r - 0.461 : x + 1.19, chalet ? t + 0.607 : t + 0.443, chalet ? 1 : 0, cloth)
      put('wardrobe', chalet ? x : r - 0.928, b - 0.473, 2)
      if (!chalet) put('lamp', l + 0.618, t + 0.505)
      rug(x, b - 1.413, 2.094, 0.919, ochre)
      break
    case 'Guest room':
    case 'Bedroom':
      if (r < 0) {
        put('bed', l + 0.818, t + 1.438, 0, teal)
        put('nightstand', r - 1.092, t + 0.491)
      } else {
        put('bed', r - 0.936, t + 1.286, 0, sage)
        put('nightstand', r - 1.84, t + 0.49)
        put(chalet ? 'wardrobe' : 'dresser', r - 0.86, b - 0.492, 2)
        if (!chalet) {
          put('writing', l + 1.266, b - 0.535, 2)
          put('chair', l + 1.266, b - 1.263)
        }
      }
      break
    case 'Dining room':
      if (chalet) {
        put('dining', r - 1.263, y - 0.217)
        for (const side of [-1, 1]) put('bench', r - 1.263, y - 0.217 + side * 0.844)

        put('plant', l + 0.547, t + 0.575)
        put('books', x, b - 0.411, 2)
      } else {
        // Serve from the side kitchen without squeezing past a chair.
        // A low sideboard holds table linen beside the rear window.
        meals(p, x + 0.218, t + 1.881)
        put('dresser', l + 0.448, t + 0.958, 3)
        put('plant', r - 0.542, t + 0.593)
      }
      break
    case 'Lounge':
      put('sofa', r - 0.68, y, 1, cloth)
      put('lowTable', r - 1.925, y, 1)
      put('stove', l + 0.709, t + 0.692)
      put('firewood', l + 1.524, t + 0.533)
      put('lamp', r - 0.501, b - 0.56)
      if (!chalet) put('armchair', l + 1.296, b - 0.735, 2, pine)
      rug(r - 1.451, y, 1.92, 2.44, 0xb8734d)
      break
    default:
      throw Error('Unfurnished family room ' + name)
  }
}

export function crewRoom(p: Layout, name: string, l: number, t: number, r: number, b: number) {
  const { put, area, f } = p
  const small = f.veranda
  if (!small) {
    // Two front entries beside the kit and wet rooms. Keep the approach
    // clear of benches, and take boots off before reaching the bunks.
    area(name, l, t, r, b, name === 'Washroom' ? 'tile' : 'wood')
    if (name === 'Bunk room') {
      for (const i of [-1, 0, 1]) {
        const x = (l + r) / 2 + i * 2.071
        put('bunk', x, t + 1.293, 0, i ? blue : pine)
      }
    } else if (name === 'Washroom') {
      put('shower', r - 0.692, t + 0.691)
      put('shower', r - 1.751, t + 0.691)
      put('toilet', r - 0.713, b - 0.575, 2)
      put('basin', l + 1.057, b - 0.478, 2)
      put('basin', l + 1.76, b - 0.478, 2)
    } else {
      put('shoeRack', l + 1.369, b - 0.534, 2, ochre)
      for (let i = 0; i < 3; i++) put('locker', l + 1.037 + i * 1.246, t + 0.474)
      put('washer', r - 1.227, b - 0.518, 2)
    }
  } else if (name === 'Bunk room') {
    // Kit and Bo share a bunk. Ray sleeps on the far side of the hall.
    const east = l > 0
    area(name, l, t, r, b)
    put(east ? 'bed' : 'bunk', east ? r - 0.898 : l + 0.898, t + 1.326, 0, east ? pine : blue)
    put('locker', east ? l + 1.173 : r - 1.173, t + 0.491)
    put('bootBench', (l + r) / 2, b - 0.562, 2, east ? ochre : teal)
  } else if (name === 'Washroom') {
    washroom(p, l, t, r, b, true)
    put('washer', l + 0.712, b - 0.557, 2)
  } else {
    area('Kitchen', l, t, r, b, 'tile')
    kitchenRun(p, l + 0.135, t, true)
    // Against the window a bench is usable without pulling a chair
    // through the wall. The near-side chairs can move into the aisle.
    const x = (l + r) / 2
    put('breakfast', x, b - 1.307)
    put('bench', x, b - 0.484, 2)
    for (const s of [-1, 1]) put('chair', x + s * 0.476, b - 2.116)
  }
}
