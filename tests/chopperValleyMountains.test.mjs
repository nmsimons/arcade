import test from 'node:test'
import assert from 'node:assert/strict'
import { landscape } from '../src/games/chopperValley/geometry.ts'
import { extent, terrainHeight } from '../src/games/chopperValley/relief.ts'
import { trees } from '../src/games/chopperValley/valley.ts'
import { east } from '../src/games/chopperValley/canyon.ts'
import { dam, upstream, west } from '../src/games/chopperValley/lake.ts'

test('both halves of each mountain cell match the collision survey inside the flight area', () => {
  let triangles = 0
  for (const { m } of landscape()) {
    const a = m.data
    for (let i = 0; i < a.length; i += 15) {
      if (a[i + 4] !== 11) continue
      const x = (a[i] + a[i + 5] + a[i + 10]) / 3
      const y = (a[i + 1] + a[i + 6] + a[i + 11]) / 3
      if (x < west || x >= east || Math.abs(y) >= extent) continue
      const z = (a[i + 2] + a[i + 7] + a[i + 12]) / 3
      assert.ok(Math.abs(z - terrainHeight(x, y)) < 0.0001, 'height mismatch at ' + [x, y])
      triangles++
    }
  }
  assert.ok(triangles > 10000)
})

test('mountain conifers stay rooted in the same terrain as their shadows', () => {
  const high = trees.filter((t) => t.z > 12 + (upstream(t.x) ? dam.pool : 0))
  assert.ok(high.length > 100)
  for (const t of high) {
    assert.equal(t.z, terrainHeight(t.x, t.y))
    assert.notEqual(t.kind, 2)
  }
})
