import { door, type Lot } from './buildings/inventory.ts'
import type { Site } from './region.ts'

// Shared by aircraft contacts, walking, ladder grips and the cutaways.
export const rooftop: Site = { name: 'High deck', x: 106, y: 38, z: 8, surface: 'roof' }
export const deckHalf = 9
export const overDeck = (x: number, y: number) =>
  Math.abs(x - rooftop.x) <= deckHalf && Math.abs(y - rooftop.y) <= deckHalf
export const rescueShutter = {
  x: 0,
  width: 4.6,
  height: 3.52,
  doorX: 6,
  doorWidth: door.width,
  panel: 0x768f93,
}
export const rescueBay: Lot = {
  id: 'cabin',
  x: rooftop.x,
  y: rooftop.y,
  z: 0,
  turn: -Math.PI / 2,
  envelope: {
    use: 'rescue',
    width: 2 * deckHalf,
    depth: 2 * deckHalf,
    eaves: rooftop.z,
    shutter: rescueShutter,
  },
}
// Use a corner outside the rotor sweep of a Finch anywhere in the ring.
export const deckLadder = {
  x: rooftop.x + 6,
  y: rooftop.y + deckHalf + 0.34,
  dx: 0,
  dy: -1,
  top: rooftop.z,
  ladder: true,
}

export const control = { x: -48, y: 8, shaft: 2.5, half: 3, edge: 4.85, deck: 10.47, h: 14 }
export const towerCab: Lot = {
  id: 'cabin',
  x: control.x,
  y: control.y,
  z: control.deck,
  turn: 0,
  envelope: { use: 'tower', width: 2 * control.half, depth: 2 * control.half, eaves: 3.17 },
}
export const cabLadder = {
  x: control.x,
  y: control.y + control.edge + 0.25,
  dx: 0,
  dy: -1,
  top: control.deck,
  ladder: true,
}

export function controlHeight(x: number, y: number, fromZ: number) {
  const dx = Math.abs(x - control.x),
    dy = y - control.y
  const span = Math.max(dx, Math.abs(dy))
  if (span > control.edge) return 0
  if (fromZ < control.deck - 0.44) return span <= control.shaft ? control.deck : 0
  if (span <= control.half + (fromZ > control.deck + 2 ? 0.3 : 0)) return control.h
  if (span > control.edge - 0.18 && (dy < 0 || dx > 0.8)) return control.deck + 1
  return control.deck
}
