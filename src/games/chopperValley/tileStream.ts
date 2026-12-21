import { inverseFocal } from './visibility.ts'
import type { Region, Tile, Rooms } from './region.ts'
import type { View } from './view.ts'

// Retain an extra tile past the camera frustum. Keep all render passes
// on the same list and free old GL buffers as the aircraft crosses the map.
type TileSource = Pick<Region, 'tile' | 'tileSize'> & { cells?: { i: number; j: number }[] }
export function tileStream(gl: WebGL2RenderingContext, region: TileSource) {
  type Batch = {
    buffer: WebGLBuffer
    count: number
    i: number
    j: number
    left: number
    right: number
    top: number
    bottom: number
    lo: number
    hi: number
    seen: number
    facades?: Tile['facades']
    first?: number
    landing?: boolean
  }
  const rooms = new Map<Tile, WebGLBuffer>()
  let exterior: { buffer: WebGLBuffer; first: number; count: number } | undefined
  const cache = new Map<number, Batch>()
  const size = region.tileSize
  let frame = 0
  return {
    get exterior() {
      return exterior
    },
    visible(v: View, cut?: Rooms['cut']) {
      exterior = undefined
      // A reversal reuses both buffers. Keep the landing resident when
      // it becomes the occupied floor.
      for (const [mesh, buffer] of rooms) {
        if (mesh === cut?.mesh || mesh === cut?.landing?.mesh) continue
        gl.deleteBuffer(buffer)
        rooms.delete(mesh)
      }
      const batches: Batch[] = []
      const i = Math.floor(v.centerX / size),
        j = Math.floor(v.centerY / size)
      const reach = Math.ceil((v.radius + 64) / size)
      frame++
      const lens = inverseFocal(v)
      const halfWidth = v.w / (2 * v.zoom)
      const halfHeight = (v.h * 0.52) / v.zoom
      const top = (v.h * 0.48) / v.zoom
      const extent = (Math.abs(v.c) + Math.abs(v.s)) * size * 0.5
      // The normal working set includes props overhanging a tile. Continue
      // along the line of sight only where a steep slope still projects
      // into the frame at its outer edge.
      function include(a: number, b: number) {
        const dx = (a + 0.5) * size - v.centerX,
          dy = (b + 0.5) * size - v.centerY
        const side = v.c * dx - v.s * dy
        const front = v.s * dx + v.c * dy
        if (v.firstPerson) {
          // Keep a tile of overhang for fields and buildings. At eye
          // level the distant corners of the square are fully in haze.
          const x = Math.max(0, Math.abs(dx) - size * 1.5)
          const y = Math.max(0, Math.abs(dy) - size * 1.5)
          if (x * x + y * y > v.radius * v.radius) return
          // When looking steeply up or down, even a point behind the
          // eye may project into view. Otherwise skip the rear tiles.
          if (v.cos > Math.abs(v.sin) * halfHeight && front > 3 * extent + v.shadowRadius) return
        }
        const scale = 1 + lens * (Math.max(0, extent-front) * v.cos + (v.centerZ + 32) * v.sin)
        if (!v.firstPerson && Math.abs(side) > halfWidth * scale + size * 1.8) return
        const k = a * 2048 + b
        let t = cache.get(k)
        if (!t) {
          const m = region.tile(a, b)
          const buffer = gl.createBuffer()
          gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
          gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(m.data), gl.STATIC_DRAW)
          // Actual bounds include buildings and vehicles overhanging a tile.
          let left = Infinity, right = -Infinity, top = Infinity, bottom = -Infinity
          let lo = Infinity,
            hi = -Infinity
          for (let k = 2; k < m.data.length; k += 5) {
            const x = m.data[k - 2], y = m.data[k - 1], z = m.data[k]
            left = Math.min(left, x)
            right = Math.max(right, x)
            top = Math.min(top, y)
            bottom = Math.max(bottom, y)
            lo = Math.min(lo, z)
            hi = Math.max(hi, z)
          }
          t = { i: a, j: b, left, right, top, bottom, lo, hi, seen: -1, buffer, count: m.data.length / 5, facades: m.facades }
          cache.set(k, t)
        }
        if (t.seen === frame) return
        t.seen = frame
        const near = (front - extent) * v.sin - (t.hi - v.centerZ) * v.cos
        // At a shallow pitch, using the far edge's magnification for
        // the near edge can stream several extra rows beyond the skyline.
        // Test the lowest corner nearest the eye against the top ray.
        const far = (front + extent) * v.sin - (t.lo - v.centerZ) * v.cos
        const above = far < -top * (1 - lens * ((front + extent) * v.cos + (t.lo - v.centerZ) * v.sin))
        const strip = Math.abs(side) <= halfWidth * scale + extent
        const ring = Math.max(Math.abs(a - i), Math.abs(b - j))
        // Beyond the ordinary footprint only the visible strip needs
        // extending. Walk both grid axes to cover diagonal camera pans.
        const toward = front >= 0 ? 1 : -1
        if (!region.cells && !v.firstPerson && strip && ring >= reach && (toward > 0 ? near <= halfHeight * scale : !above)) {
          if (v.s) include(a + toward * Math.sign(v.s), b)
          if (v.c) include(a, b + toward * Math.sign(v.c))
        }
        if (ring > reach && (!strip || near > halfHeight * scale || above)) return
        const span = cut && t.facades?.get(cut.lot)
        if (!span || !cut) batches.push(t)
        else {
          exterior = { buffer: t.buffer, first: span[0], count: span[1] - span[0] }
          // Leave the rest of the tile resident. All render passes
          // replace just this building with the occupied storey.
          batches.push(
            { ...t, count: span[0] },
            { ...t, first: span[1], count: t.count - span[1] },
          )
          for (const mesh of [cut.mesh, cut.landing?.mesh]) {
            if (!mesh) continue
            let buffer = rooms.get(mesh)
            if (!buffer) {
              buffer = gl.createBuffer()
              gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
              gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(mesh.data), gl.STATIC_DRAW)
              rooms.set(mesh, buffer)
            }
            batches.push({ ...t, buffer, landing: mesh !== cut.mesh, count: mesh.data.length / 5 })
          }
        }
      }
      if (region.cells) {
        for (const cell of region.cells)
          if (Math.abs(cell.i - i) <= reach && Math.abs(cell.j - j) <= reach) include(cell.i, cell.j)
      } else {
        for (let a = i - reach; a <= i + reach; a++) for (let b = j - reach; b <= j + reach; b++) include(a, b)
      }
      for (const [k, t] of cache)
        if (t.seen < frame - 60) {
          gl.deleteBuffer(t.buffer)
          cache.delete(k)
        }
      return batches
    },
    dispose() {
      for (const { buffer } of cache.values()) gl.deleteBuffer(buffer)
      for (const buffer of rooms.values()) gl.deleteBuffer(buffer)
      rooms.clear()
      cache.clear()
    },
  }
}
