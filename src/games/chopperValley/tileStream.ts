import { staticParts, type StaticPart } from './foreground.ts'
import { inverseFocal } from './visibility.ts'
import type { Region, Tile, Rooms } from './region.ts'
import { detailLists, type DetailLists } from './simplify.ts'
import { meshRuns, type Runs } from './runs.ts'
import type { View } from './view.ts'

// Retain an extra tile past the camera frustum. Keep all render passes
// on the same list and free old GL buffers as the aircraft crosses the map.
type TileSource = Pick<Region, 'tile' | 'tileSize'> & { cells?: { i: number; j: number }[] }
export function tileStream(gl: WebGL2RenderingContext, region: TileSource) {
  type Batch = {
    buffer: WebGLBuffer
    count: number
    parts: StaticPart[]
    runs: Runs
    lists?: DetailLists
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
  type Model = { buffer: WebGLBuffer; first: number; count: number; parts: StaticPart[]; runs: Runs }
  const rooms = new Map<Tile, Model & { seen: number }>()
  let exterior: Model | undefined
  const cache = new Map<number, Batch>()
  const size = region.tileSize
  let frame = 0
  function model(mesh: Tile, facade = false) {
    let batch = rooms.get(mesh)
    if (!batch) {
      const buffer = gl.createBuffer()
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(mesh.data), gl.STATIC_DRAW)
      const count = mesh.data.length / 5
      const parts = facade ? staticParts(mesh) : []
      batch = { buffer, first: 0, count, parts, runs: meshRuns(mesh.data, 0, count), seen: frame }
      rooms.set(mesh, batch)
    }
    batch.seen = frame
    return batch
  }
  return {
    get exterior() {
      return exterior
    },
    visible(v: View, cut?: Rooms['cut'], openings?: Rooms['openings']) {
      exterior = undefined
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
        if (v.skyBlend) {
          // Keep a tile of overhang for fields and buildings. At eye
          // level the distant corners of the square are fully in haze.
          const x = Math.max(0, Math.abs(dx) - size * 1.5)
          const y = Math.max(0, Math.abs(dy) - size * 1.5)
          if (x * x + y * y > v.radius * v.radius) return
          // When looking steeply up or down, even a point behind the
          // eye may project into view. Otherwise skip the rear tiles.
          if (v.cos > Math.abs(v.sin) * halfHeight && front > 2 * extent + v.shadowRadius) return
        }
        const scale = 1 + lens * (Math.max(0, extent-front) * v.cos + (v.centerZ + 32) * v.sin)
        if (!v.firstPerson && Math.abs(side) > halfWidth * scale + size * 1.8) return
        const k = a * 2048 + b
        let t = cache.get(k)
        if (!t) {
          const m = region.tile(a, b)
          const buffer = gl.createBuffer()
          gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
          const count = m.data.length / 5
          const { vertices, lists: [lists] } = detailLists(m.data, [{ start: 0, end: count }])
          gl.bufferData(gl.ARRAY_BUFFER, (count * 5 + vertices.length) * 4, gl.STATIC_DRAW)
          gl.bufferSubData(gl.ARRAY_BUFFER, 0, new Float32Array(m.data))
          if (vertices.length) gl.bufferSubData(gl.ARRAY_BUFFER, count * 20, vertices)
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
          t = { i: a, j: b, left, right, top, bottom, lo, hi, seen: -1, buffer, count: m.data.length / 5,
            facades: m.facades, parts: staticParts(m), runs: meshRuns(m.data, 0, m.data.length / 5), lists }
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
        if (!region.cells && !v.skyBlend && strip && ring >= reach && (toward > 0 ? near <= halfHeight * scale : !above)) {
          if (v.s) include(a + toward * Math.sign(v.s), b)
          if (v.c) include(a, b + toward * Math.sign(v.c))
        }
        if (ring > reach && (!strip || near > halfHeight * scale || above)) return
        if (!t.facades || (!cut && !openings?.size)) {
          batches.push(t)
          return
        }
        // A resident and the pilot can be using different doors on
        // the same tile. Keep every unaffected range in the static VBO.
        let first = 0
        for (const [lot, [start, end]] of t.facades) {
          const open = openings?.get(lot)
          if (!open && lot !== cut?.lot) continue
          if (start > first) batches.push({ ...t, first, count: start - first,
            parts: t.parts.filter(p => p.first >= first && p.end <= start) })
          first = end
          const front = open ? model(open.entrance.mesh, true)
            : { buffer: t.buffer, first: start, count: end - start, runs: t.runs,
                parts: t.parts.filter(p => p.first >= start && p.end <= end) }
          if (cut && lot === cut.lot) {
            exterior = front
            batches.push({ ...t, ...model(cut.mesh), landing: false })
            if (cut.landing) batches.push({ ...t, ...model(cut.landing.mesh), landing: true })
          } else batches.push({ ...t, ...front })
        }
        if (!first) batches.push(t)
        else if (first < t.count) batches.push({ ...t, first, count: t.count - first,
          parts: t.parts.filter(p => p.first >= first) })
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
      // Both landings and the intact exterior can be in use during
      // a crossing. Retire each only after its last visible pass.
      for (const [mesh, batch] of rooms) {
        if (batch.seen === frame) continue
        gl.deleteBuffer(batch.buffer)
        rooms.delete(mesh)
      }
      return batches
    },
    dispose() {
      for (const { buffer } of cache.values()) gl.deleteBuffer(buffer)
      for (const { buffer } of rooms.values()) gl.deleteBuffer(buffer)
      rooms.clear()
      cache.clear()
    },
  }
}
