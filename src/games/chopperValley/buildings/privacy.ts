import type { Mesh } from '../geometry.ts'
import { ease } from '../gait.ts'
import { at } from './axes.ts'
import type { Floor, Portal, XY } from './interiors.ts'
import { jambInset } from './rooms.ts'

// A swing would sweep the approach to a shower or trap a guest against a
// bed. Use the uninterrupted pocket beside the opening. Leave public
// spaces, work aisles and the stair landings open.
const privateRooms = new Set([
  'Bedroom',
  'Main bedroom',
  'Guest room',
  'Bunk room',
  'Studio apartment',
  'Bathroom',
  'Washroom',
  'Bathing room',
  'Changing room',
  'Treatment',
  'Recovery',
  'Ward',
  'Consulting room',
])

function pocket(floor: Floor, door: Portal) {
  const along = door.side ? 'y' : 'x',
    across = door.side ? 'x' : 'y'
  const length = door.side ? 'd' : 'w'
  const width = door.width - 2 * (jambInset + 0.006)
  for (const wall of floor.walls) {
    if (wall.side !== door.side || Math.abs(wall[across] - door[across]) > 0.001) continue
    const delta = wall[along] - door[along]
    if (Math.abs(Math.abs(delta) - (door.width + wall[length]) / 2) > 0.001) continue
    if (wall[length] >= width) return { door, width, side: Math.sign(delta), progress: 0 }
  }
}

export function partitions(floor: Floor) {
  const panels = []
  for (const door of floor.doors) {
    if (door.outside) continue
    const privateEntry = floor.rooms.some((r) => {
      if (!privateRooms.has(r.name)) return false
      const x = r.w / 2 - Math.abs(door.x - r.x)
      const y = r.d / 2 - Math.abs(door.y - r.y)
      return x > -0.001 && y > -0.001 && (x < 0.001 || y < 0.001 || r.name === 'Washroom')
    })
    if (privateEntry) {
      const leaf = pocket(floor, door)
      if (leaf) panels.push(leaf)
    }
  }
  return panels
}

export type Panel = ReturnType<typeof partitions>[number]
export type Approach = XY & { vx: number; vy: number; carrying?: boolean; patient?: boolean }

// Predict a crossing along the normal. Walking down a corridor parallel
// to the guest rooms must leave every door on that corridor shut.
export function movePanel(leaf: Panel, users: Approach[], dt: number) {
  const d = leaf.door
  let active = false
  let minimum = 0
  for (const user of users) {
    const across = d.side ? user.x - d.x : user.y - d.y
    const along = d.side ? user.y - d.y : user.x - d.x
    const v = d.side ? user.vx : user.vy
    const drift = d.side ? user.vy : user.vx
    const gap = Math.abs(across)
    const reach = user.patient ? 1 : user.carrying ? 0.63 : 0.35
    // Also covers loading a save on the sill or turning sharply into it.
    if (Math.abs(along) < d.width / 2 + 0.12 && (gap < (user.patient ? .98 : .33) || v * across < 0))
      minimum = Math.max(minimum, Math.min(1, (reach + 0.14 - gap) / 0.16))
    if (leaf.progress && gap < reach + 0.16 && Math.abs(along) < d.width / 2 + 0.18) active = true
    if (v * across >= 0 || Math.abs(v) < 0.48 * Math.abs(drift)) continue
    const time = gap / Math.abs(v)
    if (gap > reach + 0.24 * Math.abs(v) + 0.12) continue
    if (Math.abs(along + drift * Math.min(time, 0.24)) < d.width / 2) active = true
  }
  leaf.progress = Math.max(minimum, Math.min(1, leaf.progress + dt * (active ? 5.3 : -3.25)))
}

export function drawPanel(m: Mesh, leaf: Panel, cut = true) {
  const { door, width, side, progress } = leaf
  const span = width * (1 - ease(progress))
  if (span < 0.008) return
  // As with the cutaway walls, keep a lower section and the latch.
  // Clip the panel inside the pocket, so its edge never shows over a wall.
  at(m, door.x, door.y, 0, door.side ? Math.PI / 2 : 0, () => {
    const x = (side * (width - span)) / 2
    const h = cut ? 0.558 : 2.095
    m.box(x - span / 2, -0.031, 0.031, span, 0.062, h - 0.031, 0xaf7851)
    m.box(x - span / 2, -0.036, h, span, 0.072, 0.038, 0xd5a572)
    if (span > 0.17)
      m.box(x - side * (span / 2 - 0.105) - 0.044, -0.055, cut ? 0.421 : 0.93, 0.088, 0.11, 0.062, 0xe7b654)
  })
}
