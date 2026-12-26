import { cabinClearing, pullUpBar } from './district.ts'
import { cabinTank } from './hose.ts'
import { waterLevel } from './lake.ts'
import { verge } from './roadSurface.ts'
import { surfaceHeight, surfaceIndex, surfaceOrigin, surfaceWidth } from './surface.ts'
import { alongPath, ground, insideField, pads, randomStream, terrainHeight } from './valley.ts'

// Keep just five rows of five plots around the subject. At a boundary
// the retiring and incoming plots are both beyond the last faded blade.
const span = 16
export const meadowReach = 29
const stride = 6

export function plantPlot(marks: Uint8Array, i: number, j: number) {
  const seeds = randomStream(Math.imul(i, 73856093) ^ Math.imul(j, 19349663) ^ 827)
  const out: number[] = []
  for (let k = 0; k < 80; k++) {
    const x = (i + seeds()) * span, y = (j + seeds()) * span
    const a = seeds() * 2 * Math.PI
    const c = Math.cos(a), s = Math.sin(a)
    if (Math.abs(y) >= surfaceHeight / 2 - 2 || x < 2 - surfaceOrigin || x >= surfaceWidth - surfaceOrigin - 2) continue
    const index = surfaceIndex(x, y)
    const shade = marks[index] / 255, wear = marks[index+1] / 255
    // Grow in drifts along paths, fence lines and patches of dappled
    // light. Leave breathing room in the middle of a clearing.
    const border = Math.min(1, wear * 3 + shade * 1.8)
    if (seeds() > .18 + .81 * border) continue
    const distance = .36 + seeds() * 1.48
    const warmth = seeds() * .63 + .25 + .29 * wear - .36 * shade
    const bloom = seeds() > .89 && shade < .41 ? .28 + seeds() * .72 : 0
    const height = .49 + seeds() * .62 + .4 * shade
    const count = 2 + Math.floor(seeds() * 5)
    for (let n = 0; n < count; n++) {
      const u = (seeds() * 2 - 1) * distance, v = seeds() * .64 - .32
      const px = x + u * c - v * s, py = y + u * s + v * c
      const soil = surfaceIndex(px, py)
      if (marks[soil+1] > 83 || marks[soil] > 216 || verge(px, py) < .58 ||
          insideField(px, py, .08) || alongPath(px, py)) continue
      const z = terrainHeight(px, py)
      if (z > 38 || z < waterLevel(px, py) + .28 || z !== ground(px, py)) continue
      if (z && (Math.abs(z - terrainHeight(px+.4, py)) > .107 ||
                Math.abs(z - terrainHeight(px, py+.4)) > .107)) continue
      if (pads.some(p => (p.x-px)**2 + (p.y-py)**2 < 8**2)) continue
      // Mown landing strip and exercise area. Keep stems out of the H,
      // the pump apron and the rubber tiles after Bo installs them.
      if ((px - cabinClearing.x) ** 2 + (py - cabinClearing.y) ** 2 < 8.1 ** 2 ||
          (Math.abs(px - cabinTank.x) < 3 && Math.abs(py - cabinTank.y) < 1.9) ||
          (Math.abs(px - pullUpBar.x - 1) < 2.8 && Math.abs(py - pullUpBar.y) < 1.7)) continue
      // Negative scale distinguishes soft ground cover from solid trees.
      const scale = height * (.52 + .57 * seeds())
      out.push(px, py, z, -scale, Math.max(0, Math.min(1, warmth + seeds() * .22)), bloom)
    }
  }
  return new Float32Array(out)
}

// A folded spray and two small seed heads. Use the existing foliage
// material so the tips move with the same wind and rotor wash as the reeds.
function spray() {
  const out: number[] = []
  const leaf = (x: number, y: number, z: number, color: number) =>
    out.push(x, y, z, color, 10 + Math.max(0, z) / 4)
  for (let i = 0; i < 6; i++) {
    const a = 2.4 * i, c = Math.cos(a), s = Math.sin(a)
    const r = .18 + .044 * (i % 4)
    const h = [.27,.14,.33,.196,.235,.17][i]
    leaf(c*.099-s*.079, s*.099+c*.079, -.036, 0x495e26)
    leaf(c*.099+s*.079, s*.099-c*.079, -.036, 0x5f772f)
    leaf(c*r,s*r,h,i%2 ? 0xadbd53 : 0xc4c95f)
  }
  for (const sign of [-1,1]) {
    const x = .086*sign, z = sign === 1 ? .39 : .29
    leaf(x-.022,0,0,0x48602d)
    leaf(x+.022,0,0,0x48602d)
    leaf(x,.04,z,0x9ca840)
    leaf(x-.063,.018,z-.036,0xffc535)
    leaf(x+.067,.026,z-.036,0xffc535)
    leaf(x,.071,z+.056,0xffed9b)
  }
  return new Float32Array(out)
}

export function meadow(gl: WebGL2RenderingContext, marks: Uint8Array) {
  const tuft = gl.createBuffer(), placements = gl.createBuffer()
  const vertices = spray()
  gl.bindBuffer(gl.ARRAY_BUFFER, tuft)
  gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.STATIC_DRAW)
  let plots = new Map<number, Float32Array>()
  let x = NaN, y = NaN, count = 0
  function update(px: number, py: number) {
    const a = Math.floor(px / span), b = Math.floor(py / span)
    if (a === x && b === y) return
    x = a
    y = b
    const next = new Map<number, Float32Array>()
    let length = 0
    for (let i = a-2; i <= a+2; i++) for (let j = b-2; j <= b+2; j++) {
      const key = i * 1024 + j
      const data = plots.get(key) ?? plantPlot(marks, i, j)
      next.set(key, data)
      length += data.length
    }
    plots = next
    const data = new Float32Array(length)
    let offset = 0
    for (const plot of plots.values()) {
      data.set(plot, offset)
      offset += plot.length
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, placements)
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW)
    count = length / stride
  }
  return {
    draw(px: number, py: number, bind: (b: WebGLBuffer) => void) {
      update(px, py)
      if (!count) return
      bind(tuft)
      gl.bindBuffer(gl.ARRAY_BUFFER, placements)
      gl.vertexAttribPointer(3, 4, gl.FLOAT, false, stride * 4, 0)
      gl.vertexAttribPointer(4, 2, gl.FLOAT, false, stride * 4, 16)
      gl.drawArraysInstanced(gl.TRIANGLES, 0, vertices.length / 5, count)
    },
    dispose() {
      gl.deleteBuffer(tuft)
      gl.deleteBuffer(placements)
    },
  }
}
