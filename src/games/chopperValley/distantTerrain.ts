// Preserve sampled ridges and hollows that depart from a straight edge or
// diagonal by more than this many metres. Each pass checks the projected
// size at the nearest corner of the tile in its own rendering resolution.
export const terrainTolerance = 2
const halfTile = 16

// The camera and water mirror share a second triangulation of dry survey tiles.
// Reuse the original vertices so colour and height agree at the seams.
// Mixed cells (including every shoreline) stay on their ordinary draw path.
export function distantTerrain(data: Float32Array, start: number, end: number,
  box: { x: number; y: number; dx: number; dy: number }) {
  // The dense surveys are 16 or 32 squares across a 32 m cell. Reject
  // partial cells and the ordinary 8 m valley grid before allocating.
  if (box.dx !== halfTile || box.dy !== halfTile) return
  const left = box.x - halfTile, top = box.y - halfTile
  const squares = Math.sqrt((end - start) / 6)
  if (squares !== 16 && squares !== 32) return
  const width = squares + 1, step = 2 * halfTile / squares
  const grid = new Int32Array(width * width).fill(-1)
  for (let i = start; i < end; i++) {
    const p = i * 5, material = data[p + 4]
    if (material !== 1 && material !== 11) return
    const x = (data[p] - left) / step, y = (data[p + 1] - top) / step
    if (!Number.isInteger(x) || !Number.isInteger(y) || x < 0 || y < 0 || x > squares || y > squares) return
    grid[y * width + x] = i
  }
  if (grid.includes(-1)) return

  const indices: number[] = []
  const height = (i: number) => data[grid[i] * 5 + 2]
  const error = (a: number, b: number) => Math.abs(height((a + b) / 2) - (height(a) + height(b)) / 2)
  // Adjacent squares decide on their shared midpoint using only that edge.
  // Keep all perimeter samples, even beside a full-detail neighbour.
  function edge(a: number, b: number, centre: number, split: boolean) {
    if (split) {
      const mid = grid[(a + b) / 2]
      indices.push(grid[a], mid, grid[centre], mid, grid[b], grid[centre])
    } else indices.push(grid[a], grid[b], grid[centre])
  }
  for (let y = 0; y < squares; y += 2) for (let x = 0; x < squares; x += 2) {
    const a = y * width + x, b = a + 2, c = b + width * 2, d = a + width * 2
    const north = y === 0 || error(a, b) > terrainTolerance
    const east = x + 2 === squares || error(b, c) > terrainTolerance
    const south = y + 2 === squares || error(c, d) > terrainTolerance
    const west = x === 0 || error(d, a) > terrainTolerance
    const ac = error(a, c), bd = error(b, d)
    if (north || east || south || west || Math.min(ac, bd) > terrainTolerance) {
      const centre = a + width + 1
      edge(a, b, centre, north)
      edge(b, c, centre, east)
      edge(c, d, centre, south)
      edge(d, a, centre, west)
    } else if (ac <= bd) indices.push(grid[a], grid[b], grid[c], grid[c], grid[d], grid[a])
    else indices.push(grid[a], grid[b], grid[d], grid[b], grid[c], grid[d])
  }
  if (indices.length < end - start) return indices
}
