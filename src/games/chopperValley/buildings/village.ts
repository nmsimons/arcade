import type { Layout } from './interiors.ts'
import { palette } from './inventory.ts'
import { meals } from './housing.ts'

// Both sides of the counter matter. Leave a continuous public aisle
// and a separate way back to the ovens, stock or sorting tables.
export function shop(p: Layout, l: number, a: number, d: number, split: number) {
  const { area, put, f } = p
  const t = -d
  const rear = (t + split) / 2
  const front = (d + split) / 2
  const orchard = f.veranda && f.id === 'produce'
  area(
    f.id === 'bakery'
      ? 'Bakehouse'
      : f.id === 'post'
        ? 'Parcel room'
        : f.id === 'produce'
          ? 'Cold room'
          : 'Stores',
    l,
    t,
    a,
    split,
    'tile',
  )
  area(orchard ? 'Grading room' : 'Shop floor', l, split, a, d, orchard ? 'concrete' : 'wood')
  switch (f.id) {
    case 'bakery': {
      const wide = a > 4
      const display = wide ? 1.854 : 1.631
      // June and Sylvie work and order across the same bread case.
      put('oven', a - 1.404, t + 0.741)
      put('bakeTable', a - 1.433, split - 0.618, 2)
      put('sink', l + 0.454, split - 0.829, 3)
      put('fridge', l + 0.495, split - 1.789, 3)
      if (wide) put('pantry', l + 1.598, t + 0.421)
      put('bread', display, 1.402, 1)
      put('till', display, 0.003, 1)
      put('espresso', a - 0.551, 2.968, 1)
      put('coolingRack', a - 0.544, -0.34, 1)
      if (wide) {
        meals(p, l + 1.165, 2.514, 2, 'breakfast')
        put('bread', l + 1.11, split + 0.646)
      } else {
        put('bench', l + 0.45, 2.303, 3)
        put('plant', l + 0.481, split + 0.656)
      }
      put('plant', a - 0.615, d - 0.55)
      break
    }
    case 'post': {
      put('packingDesk', l + 1.35, t + 0.591)
      put('scales', l + 2.772, t + 0.538)
      put('rack', a - 1.607, t + 0.548)
      put('crate', a - 0.824, split - 0.672)
      put('mail', l + 0.453, front + 0.371, 3)
      put('mail', l + 0.453, front - 1.14, 3)
      put('ledger', l + 2.501, front + 0.351, 1)
      put('scales', l + 2.501, front - 1.043, 1)
      for (let y = f.veranda ? 1.345 : split + 1.086; y < d - 0.804; y += 1.431) put('mail', a - 0.503, y, 1)
      put('bench', a - 2.419, d - 0.582, 2)
      // Address a parcel before joining the queue at the scales.
      put('writing', 1.887, split + 0.536)
      break
    }
    case 'produce': {
      put('sink', l + 0.784, t + 0.568)
      put('chillCase', l + 2.215, t + 0.634)
      put('fridge', a - 0.653, t + 0.598)
      put('fridge', a - 1.456, t + 0.598)
      put('pantry', a - 2.588, t + 0.449)
      if (!orchard) put('produceCrate', a - 0.92, split - 0.619, 0, palette.red)
      if (orchard) {
        put('packingDesk', -2.649, front)
        put('scales', -4.077, front)
        put('sink', -4.689, split + 0.521)
        put('rack', -3.952, d - 0.54, 2)
        for (const x of [2.076, 3.364, 4.652]) {
          if (x < 4) put('produceCrate', x, split + 0.734, 0, palette.sage)
          put('produceCrate', x, d - 0.92, 0, palette.red)
        }
        put('produce', 2.713, front)
        break
      }
      // Keep a working lane behind Nina's till. Shoppers have a straight
      // line from the door to the scales, then to the fruit bins.
      put('till', l + 2.317, d - 1.948, 1)
      put('scales', l + 2.317, d - 2.932, 1)
      put('produceCrate', l + 0.636, d - 1.863, 3, palette.sage)
      put('chillCase', l + 1.312, split + 0.613)
      put('produce', a - 0.618, 1.368, 1)
      put('produce', a - 0.618, 2.931, 1)
      put('pantry', a - 0.531, -0.153, 1)
      put('produceCrate', 1.74, 1.327, 1, palette.red)
      put('produceCrate', 1.74, 2.639, 1, palette.ochre)
      if (d > 6) {
        put('produce', 1.753, 4.46, 1)
        put('chillCase', l + 0.617, front - 0.578, 3)
      }
      break
    }
    case 'hardware': {
      put('rack', -1.69, t + 0.596)
      put('parts', l + 0.465, split - 1.267, 3)
      put('packingDesk', a - 1.792, rear)
      put('tool', a - 0.663, t + 0.933, 1)
      put('rack', a - 2.923, t + 0.526)
      put('crate', a - 0.804, split - 0.734)
      // The open end of Martin's till is also the shears pickup.
      put('counter', l + 2.059, d - 2.86, 1)
      put('cases', l + 0.505, d - 2.86, 3)
      put('parts', l + 0.493, split + 1.191, 3)
      put('tool', l + 0.55, split + 2.746, 3)
      put('climbingGear', a - 0.494, 3.877, 1)
      put('parts', a - 0.494, 1.135, 1)
      put('shelf', a - 0.494, -0.409, 1)
      put('cases', 2.013, 0.28, 1)
      put('parts', 2.013, 1.846, 1)
      put('stove', 2.013, 3.501, 3)
      put('parts', 3.517, split + 0.473)
      if (d > 8) put('climbingGear', 2.016, 5.231, 3)
      put('tool', a - 1.157, d - 0.55, 2)
      break
    }
  }
}

export function dispatch(p: Layout) {
  const { area, put } = p
  area('Dispatch', -4, -3, 4, 3)
  put('board', -2.2, -2.62)
  put('manifest', -2.2, -1.08)
  put('radio', -3.423, 0.484, 3)
  put('chair', -2.551, 0.826, 1)
  put('parts', 2.946, -2.475)
  put('worktop', 2, 2.39, 2)
  put('tool', 1.474, -2.415)
  // The small parcel shelf is always visible from the door.
  put('bench', -2.38, 2.41, 2)
}

export function outpost(p: Layout, use: 'hoist' | 'watch' | 'washroom' | 'signal' | 'railway' | 'baths', a: number, d: number) {
  const { area, put } = p
  if (use === 'watch') {
    area('Fire lookout', -a, -d, a, d)
    put('radio', -a + 0.554, -1.00, 3)
    put('fireMap', a - 0.489, -0.92, 1)
    put('kettle', a - 0.527, 1.294, 1)
    put('provisions', a - 0.527, 0.426, 1)
    put('campBed', -a + 0.61, 0.74)
    put('chair', -0.862, 1.265, 2)
  } else if (use === 'railway') {
    area('Lost Timber · Waiting room', -a, -d, 1.45, d)
    area('Ticket office', 1.45, -d, a, d)
    put('bench', -a + .48, .39, 3)
    put('luggage', -1.89, d - .51, 2)
    put('stove', -a + .64, -d + .68)
    put('firewood', -a + 1.51, -d + .53)
    put('ledger', 1.45, 1.15, 1)
    put('stool', 2.33, 1.15)
    put('shelf', a - .52, -1.29, 1)
    put('crate', 1.67, -d + .81)
  } else if (use === 'baths') {
    area('Old changing room', -a, -d, a, d)
    put('bench', -a + .5, .41, 3)
    put('basin', -a + .55, -1.27, 3)
    put('locker', a - .57, -1.16, 1)
    put('pegs', a - .47, .74, 1)
  } else if (use === 'washroom') {
    // Keep the basin accessible without crossing the private cubicle.
    p.line(true, -.61, -d, d, [[.61, 1.01]])
    area('Lookout privy', -a, -d, -.61, d, 'concrete')
    area('Trail washroom', -.61, -d, a, d, 'concrete')
    put('toilet', -1.258, -d + .65)
    put('basin', a - .49, -.858, 1)
    put('locker', a - .52, .666, 1)
  } else if (use === 'hoist') {
    area('Spillway controls', -a, -d, a, d, 'concrete')
    put('console', -a + 0.656, 0, 3)
    put('pump', a - 0.712, 0.755, 1)
    put('tool', a - 0.603, -0.969, 1)
  } else {
    area('Tunnel control', -a, -d, a, d, 'concrete')
    put('console', -2.35, d - 0.78, 2)
    put('chair', -2.36, d - 1.67)
    put('tool', -a + 0.63, -1.6, 3)
    put('board', -1.89, -d + 0.45)
    put('radio', 2.67, d - 0.76, 2)
    put('chair', 2.686, d - 1.573)
    put('locker', a - 0.54, -1.46, 1)
    put('firstAid', 2.166, -d + 0.493)
  }
}

export function mess(p: Layout, a: number, d: number) {
  const { line, put, area } = p
  const cafe = a < 6
  const hatch = -a + 3.45
  line(true, hatch, -d, d, [[0, 1.32]])
  area('Kitchen', -a, -d, hatch, d, 'tile')
  area(cafe ? 'Café' : 'Mess room', hatch, -d, a, d)
  put('fridge', -a + 0.562, -d + 0.632, 3)
  put('prep', -a + 0.517, -d + 1.578, 3)
  put('range', -a + 0.532, -0.922, 3)
  put('kettle', -a + 0.517, -0.152, 3)
  put('prep', -a + 0.517, 0.81, 3)
  put('sink', -a + 0.517, 1.942, 3)
  put('pantry', hatch - 0.446, -d + 1.064, 1)
  if (cafe) {
    put('espresso', hatch + 0.533, 2.427, 3)
    put('till', hatch + 0.533, 1.296, 3)
    put('bread', hatch + 0.573, -1.782, 3)
    meals(p, 2.523, 1.72)
    meals(p, 2.523, -1.721, 2, 'breakfast')
    put('plant', a - 0.56, d - 0.554)
    put('books', a - 0.416, -1.817, 1)
  } else {
    // The delivered filter goes on the dry end of the plumbed counter.
    // Leave working room beside Ray at the felling plans.
    put('waterBench', -a + 1.292, d - 0.55, 2)
    for (const x of [-1.86, 1.66])
      for (const y of [-d * 0.48, d * 0.48]) {
        const plans = x < 0 && y > 0
        put(plans ? 'charts' : x > 0 && y < 0 ? 'breakfast' : 'dining', x, y, y > 0 ? 0 : 2)
        for (const s of [-1, 1]) if (!plans || s > 0) put('bench', x, y + s * 0.91)
      }
    put('bootBench', a - 0.566, d - 1.525, 1)
    put('stove', a - 1.1, -d + 1.13)
    put('firewood', a - 1.952, -d + 0.732)
    put('board', a - 3.598, -d + 0.45)
    put('locker', a - 0.54, -1.241, 1)
    if (a > 7) {
      put('bench', a - 2.351, -1.008)
      put('breakfast', a - 2.351, 0)
      put('bench', a - 2.351, 1.008)
    }
  }
}

// Shared by the Treatment floor plan and Robin's sit on the mattress.
// The patient approaches the long side of the cot, facing Sal.
export const cotSide = { x: -8.18, y: -3.74 }
export function clinic(p: Layout, a: number, d: number) {
  const { area, line, put, f } = p
  const half = 1.26
  const edge = d / 3
  const side = a - 4.19
  const width = f.veranda ? 0 : 1.5
  for (const s of [-1, 1]) {
    line(true, s * half, -d, d, [
      [-2 * edge, 1.5],
      [0, 1.5],
      [2 * edge, 1.5],
    ])
    const l = s < 0 ? -a : half
    const r = s < 0 ? -half : a
    line(false, -edge, l, r, s > 0 ? [[a - 2.51, 1.136]] : [])
    line(false, edge, l, r)
  }
  area('Treatment', -a, -d, -half, -edge, 'tile')
  const cot = f.veranda ? cotSide : { x: -a + 1.32, y: -d + 1.338 }
  put('cot', cot.x, cot.y)
  // Keep the transfer side of the Riverside cot clear for the pilot
  // and the patient's legs. The monitor fits beside the headboard.
  put('monitor', cot.x + (f.veranda ? -.88 : 1.184), -d + 0.533)
  put('firstAid', -5.501 + width, -edge - 0.491, 2)
  // Keep the wall beyond the jamb clear for a second walker to get
  // around a pilot waiting to hand over the patient.
  if (f.veranda) put('cart', -3.881, -edge - 0.484, 2)
  put('sink', -2.413, -edge - 0.498, 2)
  put('medicine', f.veranda ? -4.45 : cot.x + 2.416, -d + 0.439)
  area('Pharmacy', -a, -edge, -half, edge, 'tile')
  put('medicineBench', -5.33 + width * 0.534, -edge + 0.585)
  put('medicine', -a + 0.466, 0, 3)
  put('medicine', -a + 1.895, edge - 0.441, 2)
  put('sink', -a + 1.836, -edge + 0.521)
  put('counter', -2.31, edge - 0.853, 2)
  area('Waiting room', -a, edge, -half, d, 'tile')
  put('books', -a + 0.42, 2 * edge, 3)
  for (const u of [1.65, 2.414, 3.178]) put('chair', -a + u, edge + 0.55)
  put('bench', -a + 3.173, d - 0.547, 2)
  put('plant', -half - 0.696, d - 0.669)
  put('lowTable', -half - 1.291, edge + 0.656)
  // Public toilet off the central corridor. Staff reach the clean
  // linen and steriliser directly from the consultation room.
  line(true, side, -d, -edge)
  area('Washroom', half, -d, side, -edge, 'tile')
  put('toilet', side - 0.683, -d + 0.602)
  put('basin', side - 0.411, -edge - 0.683, 1)
  area('Clean utility', side, -d, a, -edge, 'tile')
  put('linen', side + 1.044, -d + 0.524)
  put('sink', side + 2.296, -d + 0.561)
  put('washer', side + 3.213, -d + 0.551)
  put('cart', a - 0.694, -edge - 0.595)
  area('Consulting room', half, -edge, a, edge, 'tile')
  put('writing', half + 1.966, -edge + 0.597)
  put('chair', half + 1.966, -edge + 1.326, 2)
  put('chair', half + 1.12, edge - 0.542, 2)
  put('cot', a - 1.014, -0.02)
  put('monitor', a - 2.278, edge - 0.523, 2)
  area('Reception', half, edge, a, d, 'tile')
  put('counter', half + 2.257, 2 * edge, 3)
  put('chair', half + 3.13, 2 * edge, 1)
  put('books', a - 0.507, 2 * edge, 1)
  put('firstAid', a - 1.838, edge + 0.571)
  put('plant', a - 1.822, d - 0.58)
}

// The dining room opens directly onto the bar, and the bar backs onto
// the kitchen. Returning guests pass the desk on the way to the stairs.
export function inn(p: Layout, a: number, d: number) {
  const { line, area, put, rug } = p
  const hall = a < 7.5 ? 0.83 : 1.26
  const wide = a > 10
  const west = -a + 1.73
  const end = d - 1.54
  const split = wide ? -0.12 : -end / 3
  const back = wide ? -0.12 : end / 3
  const front = wide ? 2.11 : d / 3
  const door = wide ? -3.94 : -hall - 1.128
  const barX = wide ? west + 1.797 : west + 1.706
  for (const side of [-1, 1]) line(false, side * end, west - 0.08, -hall)
  line(true, -hall, -end, end, [
    [(split - end) / 2, 1.128],
    [(end + split) / 2, wide ? 2.257 : 2.733],
  ])
  line(false, split, west, -hall, [[door, 1.145]])
  area('Kitchen', west, -end, -hall, split, 'tile')
  put('fridge', west + 0.619, -end + 0.57)
  put('sink', west + 1.574, -end + 0.614)
  put('prep', west + 2.702, -end + 0.614)
  put('range', west + 3.63, -end + 0.599)
  put('pantry', west + 0.422, split - 0.947, 3)
  if (wide) {
    put('oven', west + 5.215, -end + 0.748)
    put('bakeTable', west + 3.402, split - 1.136, 2)
    put('coolingRack', -hall - 1.036, -end + 0.539)
  }
  area('Bar', west, split, wide ? west + 3.48 : -hall, wide ? end : back)
  put('espresso', west + 0.869, split + 0.52)
  put('sink', west + 2.086, split + 0.52)
  put('bar', barX, split + 2.024)
  for (const s of [-1, 1]) put('stool', barX + s * 0.549, split + 2.743)
  area('Dining room', wide ? west + 3.48 : west, back, -hall, end)
  meals(p, wide ? -hall - 2.728 : west + 2.168, wide ? end / 2 : (back + end) / 2)
  put('plant', -hall - 0.558, end - 0.543)

  const utility = hall + 2.771
  line(true, hall, -d, d, [
    [-front - 1.244, 1.142],
    [0, 2.584],
    [(d + front) / 2, 1.896],
  ])
  line(false, -front, hall, a, [[utility + 1.156, 1.065]])
  line(true, utility, -d, -front)
  area('Washroom', hall, -d, utility, -front, 'tile')
  put('toilet', utility - 0.804, -d + 0.61)
  put('basin', utility - 0.433, -front - 0.646, 1)
  area('Laundry', utility, -d, a, -front, 'tile')
  put('washer', utility + 0.683, -d + 0.547)
  put('sink', utility + 1.594, -d + 0.547)
  put('linen', a - 0.486, -front - 1.057, 1)
  if (wide) {
    put('linen', utility + 3.136, -d + 0.547)
    put('bootBench', a - 2.668, -front - 0.579, 2)
    put('locker', a - 1.351, -d + 0.482)
  }
  area('Reception', hall, -front, a, front)
  put('ledger', 4.05, 0.486, 2)
  put('keys', wide ? 6.925 : a - 0.439, 0.365, 1)
  put('luggage', hall + 1.016, front - 0.486, 2, palette.ochre)
  if (wide) {
    line(true, 7.59, -front, front, [[-1.02, 1.036]])
    area('Drying room', 7.59, -front, a, front)
    put('pegs', a - 0.476, -0.794, 1, palette.red)
    put('bootBench', 9.073, front - 0.526, 2)
    put('locker', 10.121, -front + 0.464)
  }
  area('Lounge', hall, front, a, d)
  put('sofa', hall + 3.436, d - 0.793, 2, palette.pine)
  put('lowTable', hall + 3.436, d - 2.068)
  rug(hall + 3.436, d - 2.047, 2.978, 2.174, 0xad593a)
  put('armchair', hall + 1.587, d - 2.497, 3, palette.blue)
  put('lamp', hall + 1.816, d - 0.687)
  put('stove', a - 0.891, d - 0.898, 1)
  put('firewood', a - 0.536, d - 1.846, 1)
  put('books', a - 0.474, d - 3.273, 1)
  if (wide) {
    put('armchair', a - 2.154, d - 1.638, 1, palette.sage)
    put('charts', a - 3.691, d - 2.389)
    for (const s of [-1, 1]) put('chair', a - 3.691, d - 2.389 + s * 0.824, s < 0 ? 0 : 2)
  }
}

export function camp(p: Layout, a: number, d: number) {
  const { area, line, put, rug } = p
  if (!p.f.veranda) {
    area('Camp office', -a, -d, a, d)
    put('ledger', 1.452, 1.833, 2)
    put('chair', 1.494, 1.034)
    put('radio', 2.98, -d + 0.642)
    put('firstAid', -a + 0.514, -1.987, 3)
    put('bootBench', -a + 0.577, 0.123, 3)
    put('climbingGear', 1.18, -d + 0.471)
    return
  }
  // Route planning is public. The radio, lost property and dry climbing
  // equipment are behind the check-in desk, on Lucia's side.
  area('Camp office', -0.29, -d, a, d)
  line(false, -2.45, 2.047, a, [[5.402, 1.094]])
  line(true, 2.047, -d, -2.45)
  put('radio', 2.977, -1.868)
  put('firstAid', 1.284, -d + 0.498)
  put('climbingGear', a - 0.493, -1.377, 1)
  put('cases', a - 0.557, 0.442, 1)
  put('ledger', 1.775, 1.869, 2)
  put('counter', 3.58, 1.869, 2)
  put('keys', 5.86, -d + 0.435)
  put('luggage', a - 1.073, d - 0.519, 2, palette.pine)
  put('locker', 3.643, -d + 0.482)
  area('Trail room', -a, -d, -0.29, d)
  put('charts', -3.787, -0.951)
  put('chair', -3.666, -0.155, 2)
  put('chair', -4.159, -1.821)
  put('books', -a + 0.469, -2.405, 3)
  put('bootBench', -a + 0.587, 0.005, 3, palette.red)
  put('board', -3.711, -d + 0.45)
  put('stove', -a + 0.907, d - 0.869, 3)
  put('firewood', -a + 0.577, d - 1.743, 3)
  put('sofa', -3.708, d - 0.728, 2, palette.pine)
  put('lowTable', -3.65, d - 2.036)
  rug(-3.674, d - 1.615, 2.42, 1.876, 0xa0533b)
}

export function assembly(p: Layout, a: number, d: number) {
  const { put, area, line, rug, f } = p
  const church = f.id === 'chapel'
  if (church) {
    area('Nave', -a, -d, a, d)
    for (const s of [-1, 1]) {
      for (let y = -d + 4.191; y < d - 1.65; y += 1.481) put('pew', s * 2.048, y, 2)
      put('plant', s * (a - 0.677), d - 0.732)
    }
    put('pulpit', -1.672, -d + 1.763, 2)
    put('piano', 2.047, -d + 0.821)
    put('pianoSeat', 2.047, -d + 1.588)
    rug(0, 0.494, 1.329, 11.803, 0xa95139)
    return
  }

  // The piano and the open floor set up the Grange for a dance. Folding
  // seats, supper tables and the urn sit around the edges.
  area('Assembly floor', -a, -d, a, d)
  put('piano', -a + 0.779, 0, 3)
  put('pianoSeat', -a + 1.584, 0, 3)
  put('board', -a + 1.574, -d + 0.446)
  put('bootBench', -a + 1.642, d - 0.61, 2)
  for (const side of [-1, 1]) {
    put('bench', -2.494, side * (d - 0.484), side < 0 ? 0 : 2)
    put('bench', 2.128, side * (d - 0.484), side < 0 ? 0 : 2)
  }
  line(true, a - 2.183, -d, -d + 2.387, [[-d + 1.619, 0.946]])
  line(false, -d + 2.387, a - 2.183, a)
  area('Washroom', a - 2.183, -d, a, -d + 2.387, 'tile')
  put('toilet', a - 1.493, -d + 0.583)
  put('basin', a - 0.494, -d + 1.424, 1)
  put('kettle', a - 0.713, d - 0.565, 2)
  put('prep', a - 1.676, d - 0.565, 2)
  put('sink', a - 2.812, d - 0.565, 2)
  if (d > 6) {
    for (const s of [-1, 1])
      for (const i of [-1, 1]) {
        const x = s * (a - 1.581),
          y = i * 4.97
        meals(p, x, y)
      }
    put('bootBench', -a + 0.551, 2.529, 3)
    put('books', a - 0.476, 0.612, 1)
  }
}
