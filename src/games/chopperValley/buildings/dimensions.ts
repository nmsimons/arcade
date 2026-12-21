import type { Building } from './inventory.ts'

// The door dimensions are the panel inside the jambs. Every bay has
// its own reserved lane. Leave a separate foot entrance on the right.
export function bayCentres(b: Building) {
  const span = b.width - 2.4
  return Array.from({ length: b.count }, (_, i) => span * ((i + 0.5) / b.count - 0.5) - 0.95)
}

// Each piece is centred on the floor. The same footprint reserves space
// for the whole piece, including chair backs, open shelving and pipework.
const sizes = {
  bed: [1.16, 2.12],
  double: [1.72, 2.12],
  bunk: [1.12, 2.12],
  cot: [1, 2.17],
  sofa: [2.04, 0.88],
  chair: [0.52, 0.54],
  pew: [2.5, 0.58],
  bench: [1.64, 0.51],
  dining: [1.77, 0.9],
  breakfast: [1.77, 0.9],
  waterBench: [2, 0.76],
  pegs: [1.72, 0.5],
  charts: [1.77, 0.9],
  desk: [1.45, 0.75],
  school: [1.16, 0.58],
  counter: [1.8, 0.72],
  worktop: [2, 0.76],
  sink: [1.12, 0.64],
  bath: [0.86, 1.7],
  toilet: [0.47, 0.74],
  range: [0.72, 0.67],
  stove: [0.6, 0.65],
  fridge: [0.75, 0.73],
  oven: [1.46, 1.06],
  shelf: [1.42, 0.48],
  books: [1.32, 0.42],
  locker: [1.2, 0.54],
  bread: [1.78, 0.77],
  produce: [1.5, 0.75],
  parts: [1.56, 0.56],
  mail: [1.4, 0.51],
  medicine: [1.36, 0.49],
  plant: [0.53, 0.53],
  lamp: [0.45, 0.45],
  tv: [1.28, 0.38],
  pulpit: [0.86, 0.64],
  piano: [1.52, 0.69],
  board: [2.1, 0.39],
  cart: [0.8, 0.51],
  monitor: [0.58, 0.57],
  tank: [1.7, 1.7],
  turbine: [3.1, 3.1],
  pump: [1.49, 0.86],
  bales: [1.9, 1.3],
  timber: [3.1, 1.1],
  crate: [1.04, 0.98],
  belt: [3.44, 1.25],
  rack: [2.5, 0.68],
  tool: [1.26, 0.66],
  lift: [0.49, 0.5],
  trough: [1.9, 0.54],
  console: [1.91, 0.83],
  hose: [1.32, 0.62],
} as const
export type Item = keyof typeof sizes
export function footprint(item: Item, turn: number) {
  const [w, d] = sizes[item]
  return turn % 2 ? { w: d, d: w } : { w, d }
}
