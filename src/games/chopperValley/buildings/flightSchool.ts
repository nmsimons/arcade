import type { Layout } from './interiors.ts'

export function schoolRoom(
  layout: Layout,
  use: 'ready' | 'maintenance' | 'briefing' | 'rescue' | 'tower',
  a: number,
  d: number,
) {
  const { area, put, rug } = layout
  if (use === 'tower') {
    // Keep the lane between the balcony doors open. The consoles face
    // the runway and a relief crew can use the radio across the room.
    area('Control tower', -a, -d, a, d)
    put('console', 2.34, -0.82, 1)
    put('chair', 1.45, -0.8, 3)
    put('radio', 2.38, 1.33, 1)
    put('fieldTable', -1.98, -1.39, 3)
    put('bench', -2.51, 1.19, 3)
    put('kettle', -1.45, 2.43, 2)
    return
  }
  if (use === 'rescue') {
    // The ambulance bay has a straight run between the roll-up door
    // and the rear exit. First aid on one side, rope rescue on the other.
    area('Rescue bay', -a, -d, a, d, 'concrete')
    for (const sign of [-1, 1]) rug(sign * 2.3, 3.25, 0.11, 10.95, 0xffbe48)
    for (const x of [-6.87, -4.35]) {
      put('cot', x, -6.15)
      put('cotScreen', x, -4.66)
      put('firstAid', x, -8.42)
    }
    put('medicineBench', -8.39, -2.47, 3)
    put('sink', -8.4, -0.93, 3)
    put('linen', -8.44, 0.54, 3)
    put('waterBench', -8.36, 2.61, 3)
    put('board', -5.64, 8.54, 2)
    put('cart', -3.19, -0.44)
    for (const y of [3.54, 5.24]) put('bench', -5.56, y, 2)
    for (const x of [3.58, 6.2]) put('rack', x, -8.37)
    for (const y of [-5.96, -4.49, -3.02]) put('climbingGear', 8.47, y, 1)
    for (const y of [-1.46, -0.14, 1.18]) put('turnout', 8.43, y, 1)
    for (const x of [4.4, 5.62]) for (const y of [-5.4, -4.24]) put('crate', x, y)
    put('bench', 5.03, 0.1, 1)
    put('bootBench', 8.38, 3.55, 1)
    put('hose', 8.47, 6.12, 1)
    put('cases', 3.94, 8.41, 2)
    return
  }
  if (use === 'ready') {
    area('Ready room', -a, -d, a, d)
    put('bed', -2.13, -2.55)
    put('locker', -2.5, 0.5, 3)
    put('locker', -2.5, 1.74, 3)
    put('board', 1.58, -d + 0.38)
    put('fieldTable', 1.81, -1.63)
    put('chair', 1.86, -0.48, 2)
    put('bench', 1.76, d - 0.55, 2)
    put('plant', a - 0.55, 2.04)
  } else {
    // Work around the painted rotor clearance. Keep a straight path
    // through to the back door and an aisle to the apron-side office.
    const workshop = use === 'maintenance'
    area(workshop ? 'Finch workshop' : 'Flight briefing', -a, -d, a, d, 'concrete')
    if (workshop) {
      put('bladeRack', -8.88, 4, 3)
      put('bladeRack', -8.88, -1.59, 3)
      put('worktop', -8.97, -6.17, 3)
      put('tool', -8.97, -8.27, 3)
      put('parts', -5.67, -9.83)
      put('parts', -3.91, -9.83)
      put('cart', -5.5, -8.22)
      put('bladeRack', 4.57, -9.55)
      for (const y of [-7.96, -5.24, -2.52]) put('rack', 9.24, y, 1)
      put('cart', 7.42, -3.08, 1)
      put('tool', 7.6, 5.76, 1)
      put('hose', 7.6, 7.35, 1)
    } else {
      for (const x of [-5.84, -3.58, 3.58, 5.84]) {
        put('school', x, -8.11)
        put('chair', x, -7.38, 2)
      }
      put('board', -4.72, -10.02)
      put('board', 4.72, -10.02)
      for (const y of [-4.92, -2.85, -0.78, 1.29]) put('bench', -8.87, y, 3)
      put('fieldTable', 7.37, -3.26, 1)
      put('board', 9.47, -3.26, 1)
      put('desk', 8.06, -7.92, 1)
      put('chair', 7.23, -7.92, 3)
      put('bench', 7.36, 6.88, 1)
    }
    for (const y of [4.94, 6.44, 7.94]) put('locker', 9.44, y, 1)
  }
}
