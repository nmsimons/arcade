import { test } from 'node:test'
import assert from 'node:assert/strict'
import { clear } from '../src/games/urbanFire/navigation.ts'
import { createRegion } from '../src/games/urbanFire/crossing/region.ts'
import { createMesh } from '../src/games/urbanFire/crossing/mesh.ts'
import { buildingPainter } from '../src/games/urbanFire/crossing/landscape.ts'
import { houses, flats, shops } from '../src/games/urbanFire/crossing/town.ts'

const region = createRegion()

test('town designs produce distinct three-dimensional meshes even on equal lots with identical paint choices', () => {
  const shapes = new Set()
  const designs = [...houses, ...flats, ...shops, 'school', 'schoolHall', 'gas', 'pub', 'hospital', 'clinic']
  for (const design of designs) {
    const b = region.blocks.find((b) => b.design === design)
    assert.ok(b, design)
    const mesh = createMesh()
    mesh.cell(0, 0)
    const lot = { ...b, x: 0, y: 0, width: 100, height: 85 }
    if (b.kind === 'hospital') Object.assign(lot, { width: b.width, height: b.height })
    buildingPainter(mesh)(lot, 1)
    const [{ vertices, left, right, top, bottom }] = mesh.finish()
    assert.ok(vertices.every(Number.isFinite), design)
    assert.ok(left >= -3 && right <= lot.width + 3 && top >= -3 && bottom <= lot.height + 3, design)
    const positions = vertices.filter((_, i) => i % 7 < 3)
    const heights = positions.filter((_, i) => i % 3 === 2)
    assert.ok(Math.max(...heights) - Math.min(...heights) > 20, design)
    const key = JSON.stringify(positions)
    assert.equal(shapes.has(key), false, design)
    shapes.add(key)
  }
})

test('both fuel bays connect to the road over a clear, flush curb cut', () => {
  const d = region.doors.find((d) => d.design === 'gas')
  const obstacles = [...region.blocks, ...region.vehicles]
  const c = Math.cos(d.angle), s = Math.sin(d.angle)
  const point = (across, along) => ({ x: d.x + c * across - s * along, y: d.y + s * across + c * along })
  for (const a of [-d.span / 4, d.span / 4]) {
    assert.ok(clear(point(a, 15), point(a, d.run + 20), obstacles, 12))
    for (const tire of [-9, 9]) {
      const p = point(a + tire, d.run - 4)
      assert.ok(region.paved(p))
      assert.equal(region.sample(p).height, 0)
    }
  }
})
