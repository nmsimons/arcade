import type { Mesh } from '../geometry.ts'
import type { Lot } from './inventory.ts'

// All facade parts face +Y. Turn a local work plane to dress any wall.
export function at(m: Mesh, x: number, y: number, z: number, turn: number, draw: () => void) {
  const place = m.transform,
    c = Math.cos(turn),
    s = Math.sin(turn)
  m.transform = ([a, b, h]) => place([x + a * c - b * s, y + a * s + b * c, z + h])
  draw()
  m.transform = place
}

// Doorways face local +Y. Lots sit square to a cardinal street. Keep the
// transformations exact so contact on the sill agrees in either direction.
function rotate(turn: number, x: number, y: number) {
  if (!turn) return { x, y }
  if (turn === Math.PI / 2) return { x:-y, y:x }
  if (turn === -Math.PI / 2) return { x:y, y:-x }
  if (Math.abs(turn) === Math.PI) return { x:-x, y:-y }
  const c = Math.cos(turn), s = Math.sin(turn)
  return {x: c*x - s*y, y: s*x + c*y}
}
export function localVector(lot: Lot, x: number, y: number) {
  return rotate(-lot.turn,x,y)
}
export function worldVector(lot: Lot, x: number, y: number) {
  return rotate(lot.turn,x,y)
}
export function local(lot: Lot, x: number, y: number) {
  return localVector(lot,x-lot.x,y-lot.y)
}
export function worldPoint(lot: Lot, x: number, y: number) {
  const q=worldVector(lot,x,y)
  return {x:lot.x+q.x,y:lot.y+q.y}
}
