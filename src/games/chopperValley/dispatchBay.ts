// Loading bay at the northwest corner of Dispatch. Keep the aisle on
// the building side clear from the porch to the rear service yard.
export const cargo = [
  { x: -24.35, y: 0.45, w: 1.18, d: 0.92, h: 2.08 },
  { x: -24.35, y: 2.59, w: 1.18, d: 0.44, h: 0.9 },
]
export const loadingPad = {
  left: cargo[0].x - 2.13,
  right: -21.45,
  top: cargo[0].y - 1.89,
  bottom: cargo[1].y + 1.41,
}
export const caseStop = { x: cargo[1].x + cargo[1].w + 0.71, y: cargo[1].y - 0.05 }
