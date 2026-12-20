import { randomStream } from './valley.ts'

// One repeating tile in metres, like the scattered material marks in L.A.B.
// Pack the different surfaces together. A single filtered lookup lets tiny
// strokes disappear into the base colours at flight distance.
export const paintSize = 512
export function groundPaint() {
  const n = paintSize
  const data = new Uint8Array(n * n * 4).fill(128)
  const random = randomStream(9012)
  function dash(
    channel: number,
    x: number,
    y: number,
    length: number,
    width: number,
    angle: number,
    value: number,
  ) {
    const c = Math.cos(angle),
      s = Math.sin(angle)
    const radius = Math.ceil(length)
    for (let j = -radius; j <= radius; j++)
      for (let i = -radius; i <= radius; i++) {
        const u = Math.abs(i * c + j * s),
          v = Math.abs(j * c - i * s)
        if (v > width || u + v * 0.7 > length) continue
        const offset = ((y + j + n) % n) * n + ((x + i + n) % n)
        data[offset * 4 + channel] = value
      }
  }
  for (let i = 0; i < 138; i++) {
    const x = Math.floor(random() * n),
      y = Math.floor(random() * n)
    const angle = random() * 0.65 - 0.35
    const ink = random() < 0.55 ? 36 : 238
    dash(0, x, y, 3 + random() * 4, 1.5, angle, ink)
    if (i % 3) dash(0, x + 6, y + 5, 3, 1.2, angle + 0.16, ink)
  }
  for (let i = 0; i < 218; i++) {
    const x = Math.floor(random() * n),
      y = Math.floor(random() * n)
    dash(1, x, y, 2 + random() * 2, 1.6, random() * 2, random() < 0.6 ? 18 : 245)
    if (i % 4 === 0) dash(1, x - 6, y + 3, 2, 1, 0, 48)
    if (i % 3 === 0) dash(2, x, y, 4 + random() * 4, 1.1, 0, random() < 0.55 ? 34 : 228)
  }
  // Clusters of broad, clipped strokes break up the larger colour fields.
  for (let i = 0; i < 42; i++) {
    const x = Math.floor(random() * n),
      y = Math.floor(random() * n)
    const angle = random() * 0.76 - 0.48
    const ink = random() < 0.5 ? 32 : 224
    dash(3, x, y, 11 + random() * 18, 4 + random() * 6, angle, ink)
    if (i % 2) dash(3, x + 12, y + 7, 13, 6, angle + 0.07, ink)
  }
  return data
}
