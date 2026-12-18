export type Vertex = [number, number, number]
export type Batch = { ferry?: boolean; vertices: number[]; left: number; right: number; top: number; bottom: number }
// Each object belongs to one cell. Culling uses the actual mesh extents,
// including the shadow and any road or deck continuing past the cell.
export function createMesh() {
  let batch: Batch
  const cells = new Map<string, Batch>()
  // A long road must not pull a cell of unrelated buildings into every frame.
  function cell(x: number, y: number, layer = 'objects') {
    const key = layer + Math.floor(x / 384) + ',' + Math.floor(y / 384)
    let b = cells.get(key)
    if (!b) {
      b = { vertices: [], left: Infinity, right: -Infinity, top: Infinity, bottom: -Infinity }
      cells.set(key, b)
    }
    if (layer === 'ferry') b.ferry = true
    batch = b
  }
  let transform: { x: number; y: number; c: number; s: number } | null = null
  function oriented(x: number, y: number, angle: number, draw: () => void) {
    cell(x, y)
    transform = { x, y, c: Math.cos(angle), s: Math.sin(angle) }
    draw()
    transform = null
  }
  function vertex([x, y, z]: Vertex, color: number, material = 0) {
    if (transform) {
      const a = x,
        b = y
      x = transform.x + transform.c * a - transform.s * b
      y = transform.y + transform.s * a + transform.c * b
    }
    batch.left = Math.min(batch.left, x)
    batch.right = Math.max(batch.right, x)
    batch.top = Math.min(batch.top, y)
    batch.bottom = Math.max(batch.bottom, y)
    batch.vertices.push(x, y, z, (color >> 16) / 255, ((color >> 8) & 255) / 255, (color & 255) / 255, material)
  }
  function quad(a: Vertex, b: Vertex, c: Vertex, d: Vertex, color: number, material = 0) {
    for (const p of [a, b, c, a, c, d]) vertex(p, color, material)
  }
  function rect(x: number, y: number, w: number, h: number, color: number, z = 0, material = 0) {
    quad([x, y, z], [x + w, y, z], [x + w, y + h, z], [x, y + h, z], color, material)
  }
  function disk(x: number, y: number, r: number, z: number, color: number, stretch = 1) {
    for (let i = 0; i < 12; i++) {
      const a = (i * Math.PI) / 6,
        b = a + Math.PI / 6
      vertex([x, y, z], color)
      vertex([x + r * Math.cos(a), y + r * stretch * Math.sin(a), z], color)
      vertex([x + r * Math.cos(b), y + r * stretch * Math.sin(b), z], color)
    }
  }
  function solid(x: number, y: number, w: number, h: number, z: number, color: number, base = 0, wall = color) {
    const edges = [
      [x, y],
      [x + w, y],
      [x + w, y + h],
      [x, y + h],
    ]
    for (let i = 0; i < 4; i++) {
      const [u, v] = edges[i],
        [a, b] = edges[(i + 1) % 4]
      quad([u, v, base], [a, b, base], [a, b, z], [u, v, z], wall)
    }
    rect(x, y, w, h, color, z)
  }

  return {
    cell,
    oriented,
    vertex,
    rect,
    quad,
    solid,
    disk,
    finish: () =>
      [...cells.values()].sort((a, b) => Math.floor(a.top / 384) - Math.floor(b.top / 384) || a.left - b.left),
  }
}
export type Mesh = ReturnType<typeof createMesh>
