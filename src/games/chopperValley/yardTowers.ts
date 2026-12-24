// The same survey supplies the yard mesh, walking surfaces and grips.
// Each ladder leaves room for the pilot to step between the handrails.
function silo(use: 'grain' | 'bin', x: number, y: number, radius: number, h: number, west = false) {
  const dx = west ? 1 : 0, dy = west ? 0 : -1
  const top = h - .72
  // Reach past the widest point to anchor both rails to the curved wall.
  const gap = .56
  const line = {
    x: x - dx * (radius + gap), y: y - dy * (radius + gap), dx, dy, top, ladder: true, bracket: gap + .1,
  }
  // A level tread meets the pitched cap just beyond the first step.
  const landing = {
    x: line.x + dx * .78, y: line.y + dy * .78,
    w: west ? .5 : .61, d: west ? .61 : .5, h: top, deck: true,
  }
  return { use, x, y, w: radius, d: radius, h, line, landing }
}

export const tankDeck = { half: 3.15, top: 8.48, front: 4.04 }
function waterTower(x: number, y: number) {
  const { half, top, front } = tankDeck
  const line = { x, y: y + front + .32, dx: 0, dy: -1, top, ladder: true }
  const landing = { x, y: y + (front + half) / 2, w: 1.7, d: (front - half) / 2, h: top, deck: true }
  return { use: 'water' as const, x, y, w: 3.4, d: 3.4, h: 13, line, landing }
}

export const yardTowers = [
  silo('grain', 39, 92, 2.65, 11.2),
  silo('grain', 60, 105, 2.6, 10.5),
  waterTower(98, 38),
  silo('bin', 65, -96, 2, 9),
  // The hay bales occupy the south approach here.
  silo('bin', -78, -112, 2, 9, true),
  silo('grain', 59, 513, 2.6, 11),
  waterTower(-649, 47),
]
