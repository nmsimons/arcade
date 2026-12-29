import type { Mesh } from './geometry.ts'

const glyphs: Record<string, string> = {
  A: '010101111101101',
  B: '110101110101110',
  C: '111100100100111',
  D: '110101101101110',
  E: '111100110100111',
  F: '111100110100100',
  G: '111100101101111',
  H: '101101111101101',
  I: '111010010010111',
  J: '111001001101010',
  K: '101101110101101',
  L: '100100100100111',
  N: '1000111001101011001110001',
  O: '111101101101111',
  P: '110101110100100',
  Q: '1110100011000110101111111',
  R: '110101110101101',
  S: '111100111001111',
  T: '111010010010010',
  U: '101101101101111',
  V: '101101101101010',
  W: '1000110001101011010101010',
  M: '1000111011101011000110001',
  X: '101101010101101',
  Y: '101101010010010',
  Z: '111001010100111',
  "'": '11000',
  '0': '111101101101111',
  '1': '010110010010111',
  '2': '111001111100111',
  '3': '111001111001111',
  '4': '101101111001001',
  '5': '111100111001111',
  '6': '111100111101111',
  '7': '111001010010010',
  '8': '111101111101111',
  '9': '111101111001111',
  '.': '00001',
  ' ': '00000',
}

// The text faces local −Y. Transform the plane for other reading directions.
export function lettering(
  m: Mesh,
  text: string,
  x: number,
  y: number,
  z: number,
  pitch: number,
  ink = 0xe6dcc2,
) {
  const letters = [...text].map((c) => glyphs[c])
  const width = letters.reduce((n, g) => n + g.length / 5 + 1, -1)
  let u = x + (width * pitch) / 2
  for (const g of letters) {
    const w = g.length / 5
    for (let j = 0; j < 5; j++) {
      for (const run of g.slice(j * w, (j + 1) * w).matchAll(/1+/g)) {
        const a = u - run.index * pitch,
          b = a - run[0].length * pitch,
          h = z + (4 - j) * pitch
        m.quad([a, y, h], [b, y, h], [b, y, h + pitch], [a, y, h + pitch], ink)
      }
    }
    u -= (w + 1) * pitch
  }
}
