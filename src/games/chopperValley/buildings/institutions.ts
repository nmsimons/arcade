import type { Layout } from './interiors.ts'
import { kitchenRun, meals, reflect } from './housing.ts'
import { palette } from './inventory.ts'

// The school and the larger hospital models share a two-sided corridor.
// Work from the corridor out towards the windows, mirroring the entire
// arrangement on the opposite side, including the direction of the seats.
export function wingRoom(
  layout: Layout,
  name: string,
  left: number,
  t: number,
  right: number,
  b: number,
  side: number,
) {
  const p = side > 0 ? layout : reflect(layout)
  const { put, line, area, rug, f } = p
  const l = side > 0 ? left : -right,
    r = side > 0 ? right : -left
  const y = (t + b) / 2
  const school = f.id === 'school'
  const finish = school ? 'wood' : 'tile'
  function desk(x: number, back = t) {
    put('desk', x, back + 0.61)
    put('chair', x, back + 1.42, 2)
  }
  function treatment(x: number) {
    put('cot', x, t + 1.35)
    put('monitor', x + 0.89, t + 0.6)
    put('cart', x - 1.01, t + 0.52)
    put('basin', x - 1.47, b - 0.46, 2)
  }
  if (name === 'Classroom' || name === 'Lecture room') {
    // All eight desks have a view of the board, an aisle behind the chair
    // and an unobstructed path down the middle to the door.
    area(name, l, t, r, b, 'wood')
    for (const row of [t + 1.19, b - 1.19]) {
      for (let i = 0; i < 4; i++) {
        const x = l + 2.39 + i * 1.74
        put('school', x, row, 1)
        put('chair', x - 0.645, row, 3)
      }
    }
    put('board', r - 0.46, y, 1)
    put('desk', r - 2.45, b - 1.21, 3)
    put('chair', r - 1.61, b - 1.21, 1)
    put('books', r - 1.36, t + 0.419)
    put('pegs', l + 1.18, t + 0.488)
    return
  }
  if (name === 'Ward' || name === 'Recovery') {
    // A bed can leave along the foot aisle. Bedside screens are shallow
    // enough to preserve access from both sides at the mattress.
    area(name, l, t, r, b, 'tile')
    const n = name === 'Recovery' ? 2 : 3
    const pitch = (r - l - 1.05) / n
    for (let i = 0; i < n; i++) {
      const x = l + 1.05 + (i + 0.5) * pitch
      put('cot', x, t + 1.32)
      put('nightstand', x - 0.87, t + 0.446, 0, palette.teal)
      if (i !== 0) put('cotScreen', x - pitch / 2, t + 1.19, 1)
      if (name === 'Recovery') put('monitor', x + 0.93, t + 0.6)
      if (b - t >= 5) put('chair', x + 0.58, b - 0.559, 2)
    }
    put('basin', l + 0.759, t + 0.451)
    if (b - t > 5) put('linen', l + 1.124, b - 0.487, 2)
    return
  }
  if (name === 'Washroom') {
    // Enter a common wash area. Each cubicle has its own doorway.
    const end = l + 5.74
    area(name, l, t, end, b, 'tile')
    line(true, end, t, b, [[Math.max(t + 3.12, y), 1.44]])
    const doors: number[][] = []
    for (let i = 0; i < 3; i++) {
      const x = l + ((i + 0.5) * (end - l)) / 3
      if (i) line(true, x - (end - l) / 6, t, t + 1.97)
      // Offset the opening so each panel has its own length of wall to
      // slide into, without running through the next cubicle.
      doors.push([x + 0.346, 0.9])
      put('toilet', x, t + 0.61)
      put('basin', x, b - 0.446, 2)
    }
    line(false, t + 1.97, l, end, doors)
    if (school) {
      area('Changing room', end, t, r, b)
      for (const x of [end + 1.07, end + 3.05, end + 5.03]) {
        put('bootBench', x, t + 0.641)
        put('locker', x, b - 0.489, 2)
      }
    } else {
      area('Bathing room', end, t, r, b, 'tile')
      put('bath', r - 0.702, t + 1.18)
      put('shower', end + 0.745, t + 0.771)
      put('cotScreen', r - 2.06, t + 1.113, 1)
      put('linen', end + 1.044, b - 0.522, 2)
      put('bench', r - 1.3, b - 0.492, 2)
    }
    return
  }
  // Only rooms with a related back-of-house use are subdivided.
  const secondary: Record<string, string> = {
    Cloakroom: 'Library',
    Stores: 'Linen room',
    Treatment: 'Sterilising',
    Lab: 'Sterilising',
    Pharmacy: 'Stores',
    'Consulting room': 'Records',
    Reception: 'Office',
    'Nurses’ station': 'Dispensary',
    Laundry: 'Linen room',
    'Staff room': 'Kitchen',
    Office: 'Records',
    Dispatch: 'Briefing room',
  }
  const annex = secondary[name]
  const end = annex ? l + (r - l) * 0.559 : r
  const x = (l + end) / 2
  area(name, l, t, end, b, finish)
  switch (name) {
    case 'Cloakroom':
      for (let i = 0; i < 3; i++) {
        put('bootBench', l + 1.33 + i * 2.17, t + 0.625)
        put('pegs', l + 1.33 + i * 2.17, b - 0.474, 2)
      }
      break
    case 'Waiting room':
    case 'Day room':
      if (b - t < 4.5) {
        for (const u of [x - 2.18, x + 1.094]) {
          put('sofa', u, t + 0.718, 0, palette.sage)
          put('lowTable', u, t + 1.734)
          rug(u, t + 1.325, 2.435, 1.751, palette.teal)
        }
        put('books', r - 0.482, y, 1)
        put('tv', x - 0.71, b - 0.435, 2)
        break
      }
      for (const i of [-2, 0, 2]) {
        const u = x + i * 1.54
        put('sofa', u, t + 0.792, 0, i ? palette.teal : palette.sage)
        if (name === 'Waiting room') put('bench', u, b - 0.58, 2)
        else put('armchair', u, b - 0.731, 2)
        put('lowTable', u, t + 2.045)
        rug(u, t + 1.57, 2.51, 1.829, palette.blue)
      }
      put('books', r - 0.483, y, 1)
      put('plant', l + 0.679, t + 0.681)
      break
    case 'Treatment':
      treatment(x)
      put('medicineBench', end - 1.21, b - 0.613, 2)
      put('cotScreen', x - 2.117, t + 1.27, 1)
      break
    case 'Stores':
      for (const v of [t + 0.616, b - 0.616]) {
        put('rack', x - 1.347, v, v < y ? 0 : 2)
        put('rack', x + 1.347, v, v < y ? 0 : 2)
      }
      break
    case 'Lab':
    case 'Pharmacy':
      for (const u of [x - 0.811, x + 1.312]) {
        put(name === 'Lab' ? 'worktop' : 'medicine', u, t + 0.612)
        put('medicineBench', u, b - 0.61, 2)
      }
      put('sink', l + 0.933, t + 0.612)
      put('fridge', end - 0.666, t + 0.612)
      break
    case 'Reception':
    case 'Nurses’ station':
      // The staff chair faces the paperwork, with secure medicine or
      // records directly behind it. Keep the through aisle on the right.
      desk(x)
      put('ledger', x - 0.85, b - 1.98, 2)
      put('counter', x + 0.96, b - 1.98, 2)
      put('chair', x - 0.85, b - 2.811)
      put('linen', end - 1.019, t + 0.494)
      break
    case 'Consulting room':
    case 'Office':
      desk(x - 1.194)
      put('chair', x - 0.626, t + 1.59, 2)
      put('books', end - 1.062, b - 0.451, 2)
      if (name === 'Consulting room') {
        put('cot', end - 1.536, t + 1.346)
        put('basin', l + 0.819, b - 0.437, 2)
      } else desk(x + 1.367)
      break
    case 'Staff room':
      put('sofa', x - 1.478, t + 0.739, 0, palette.pine)
      put('lowTable', x - 1.478, t + 1.936)
      put('tv', x - 1.478, b - 0.443, 2)
      meals(p, x + 1.417, t + 1.621)
      put('locker', x + 1.417, b - 0.494, 2)
      break
    case 'Dispatch':
      put('board', x, t + 0.438)
      put('radio', x - 1.43, b - 0.581, 2)
      put('chair', x - 1.628, b - 1.43)
      put('fireMap', x + 1.365, b - 0.569, 2)
      break
    case 'Laundry':
      for (let i = 0; i < 4; i++) put('washer', l + 0.661 + i * 0.751, t + 0.581)
      put('sink', end - 1.161, t + 0.599)
      put('worktop', x, b - 0.643, 2)
      break
    default:
      throw Error('Unknown wing room ' + name)
  }
  if (!annex) return
  line(true, end, t, b, [[y, school ? 1.1 : 1.5]])
  area(annex, end, t, r, b, finish)
  const cx = (end + r) / 2
  switch (annex) {
    case 'Library':
      put('books', r - 0.438, y, 1)
      for (let i = 0; i < 3; i++) put('books', end + 0.958 + 1.512 * i, t + 0.447)
      meals(p, cx - 0.355, y + 0.72)
      break
    case 'Linen room':
    case 'Records':
    case 'Stores':
      for (const v of [t + 0.515, b - 0.515])
        for (let i = 0; i < 2; i++)
          put(annex === 'Linen room' ? 'linen' : 'shelf', cx + (i - 0.5) * 1.673, v, v < y ? 0 : 2)
      put(annex === 'Records' ? 'locker' : 'cart', r - 0.485, y, 1)
      break
    case 'Sterilising':
      put('sink', end + 0.938, t + 0.566)
      put('medicineBench', end + 2.434, t + 0.58)
      put('worktop', cx, b - 0.634, 2)
      put('cart', r - 0.574, y, 1)
      break
    case 'Office':
      desk(cx)
      put('mail', cx, b - 0.461, 2)
      break
    case 'Dispensary':
      put('medicine', cx, t + 0.455)
      put('medicineBench', cx, b - 0.565, 2)
      put('fridge', r - 0.588, y, 1)
      break
    case 'Kitchen':
      kitchenRun(p, end + 0.277, t)
      put('pantry', cx, b - 0.467, 2)
      break
    case 'Briefing room':
      put('board', cx, t + 0.461)
      meals(p, cx, y + 0.629, 4, 'charts')
  }
}
