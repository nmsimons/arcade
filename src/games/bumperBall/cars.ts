// Full throttle adds acceleration / 60 before each tick of drag. Choose
// drag from that equilibrium so boosts and collisions can still exceed it.
function chassis(name: string, speed: number, acceleration: number, weight: number, cooldown: number) {
  const drag = speed / (speed + acceleration / 60)
  return { name, speed, acceleration, weight, cooldown, drag }
}

export const ROADSTER = chassis('Cricket', 350 / 60 * .97 / .03, 350, 1, 3)
export const RACER = chassis('Comet', 232, 415, .68, 4)
export const PICKUP = chassis('Ox', 158, 285, 1.52, 2.2)
export const MODELS = [ROADSTER, RACER, PICKUP]
export type Chassis = typeof ROADSTER

export const PAINTS = [
  { name: 'Coast', body: '#409eff', trim: '#fff0cd', shade: '#245296' },
  { name: 'Orchid', body: '#b888ff', trim: '#ffdb70', shade: '#58279c' },
  { name: 'Lagoon', body: '#26e2c0', trim: '#143352', shade: '#076260' },
  { name: 'Lemon', body: '#ffdb39', trim: '#29294c', shade: '#b77414' },
  { name: 'Frost', body: '#f1f6ff', trim: '#0178ca', shade: '#7a90a5' },
]

export type PlayerCar = { chassis: Chassis; paint: typeof PAINTS[number] }
export const DEFAULT_CAR: PlayerCar = { chassis: ROADSTER, paint: PAINTS[0] }

const GARAGE_KEY = 'bumper-ball:garage'

export function saveCar({ chassis, paint }: PlayerCar) {
  try {
    localStorage.setItem(GARAGE_KEY, JSON.stringify([chassis.name, paint.name]))
  } catch { /* The current session still keeps the selection. */ }
}

export function loadCar(): PlayerCar {
  try {
    const saved = JSON.parse(localStorage.getItem(GARAGE_KEY) ?? 'null')
    if (Array.isArray(saved)) return {
      chassis: MODELS.find(car => car.name === saved[0]) ?? ROADSTER,
      paint: PAINTS.find(color => color.name === saved[1]) ?? DEFAULT_CAR.paint,
    }
  } catch { /* Storage unavailable or malformed. */ }
  return DEFAULT_CAR
}
