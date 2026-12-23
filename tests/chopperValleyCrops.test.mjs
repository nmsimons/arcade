import assert from 'node:assert/strict'
import test from 'node:test'
import { apple, varieties } from '../src/games/chopperValley/apples.ts'
import { vegetable } from '../src/games/chopperValley/crops.ts'
import { Mesh } from '../src/games/chopperValley/geometry.ts'
import { yardTracks } from '../src/games/chopperValley/paths.ts'
import { bakeSurface, surfaceIndex } from '../src/games/chopperValley/surface.ts'
import { appleBins, crops, deckHeight, fields, lanes, obstruction, orchards, vegetables } from '../src/games/chopperValley/valley.ts'
import { yards } from '../src/games/chopperValley/yards.ts'

const gardens = fields.filter(([, , , , use]) => typeof use === 'object' && 'crop' in use)

test('each orchard has a worn, vehicle-width route from the road to the far headland', () => {
  const surface = bakeSurface()
  assert.deepEqual(new Set(orchards.map(o => o.apple)), new Set(varieties))
  for (const { apple, gateX, y, d } of orchards) {
    const approach = yardTracks.find(points => points.at(-1)[0] === gateX && Math.abs(points.at(-1)[1] - y) < 3)
    assert.ok(approach, apple)
    const [[x0, y0]] = approach
    assert.ok(lanes.some(path => path.some(([x, y]) => Math.hypot(x - x0, y - y0) < 3)), apple)
    const path = [...approach, [gateX, y + d - 2]]
    for (let i = 1; i < path.length; i++) {
      const [x, y] = path[i - 1], [u, v] = path[i]
      const steps = Math.ceil(Math.hypot(u - x, v - y) * 4)
      for (let j = 0; j <= steps; j++) {
        const a = x + (u - x) * j / steps, b = y + (v - y) * j / steps
        assert.equal(obstruction(a, b, 1.5), 0, 'blocked picking lane at ' + [a, b])
        assert.ok(surface[surfaceIndex(a, b) + 1] > 100, 'grass in the lane at ' + [a, b])
      }
    }
    const bins = appleBins.filter(b => b.apple === apple)
    assert.ok(bins.length)
    for (const b of bins) {
      assert.equal(deckHeight(b.x, b.y), b.h)
      assert.equal(obstruction(b.x, b.y, b.w), b.h, 'bin overlaps a tree')
    }
  }
})

test('each apple tree keeps its full silhouette at altitude and fades together with its own fruit', () => {
  const far = new Mesh(), near = new Mesh()
  yards((x, y, detail) => detail ? near : far)
  const colors = new Map()
  for (const variety of varieties) {
    const sample = new Mesh()
    for (const blush of [true, false]) apple(sample, variety, 0, 0, 1, 0.1, blush)
    colors.set(variety, new Set(sample.data.filter((_, i) => i % 5 === 3)))
  }
  for (const tree of crops.filter(c => c.orchard)) {
    const block = orchards.find(o => o.apple === tree.apple)
    let low = Infinity, high = -Infinity, apples = 0
    for (const mesh of [far, near]) {
      const part = mesh.parts.find(p => p.key === tree)
      assert.ok(part, 'orphaned tree or fruit at ' + [tree.x, tree.y])
      for (let i = 5 * part.first; i < 5 * part.end; i += 5) {
        const x = mesh.data[i], y = mesh.data[i + 1], z = mesh.data[i + 2]
        assert.ok(x > block.x && x < block.x + block.w && y > block.y && y < block.y + block.d)
        assert.ok(Math.abs(x - block.gateX) > 1.5)
        if (mesh === far) {
          low = Math.min(low, z)
          high = Math.max(high, z)
        } else if (z > 1 && colors.get(tree.apple).has(mesh.data[i + 3])) apples++
      }
    }
    assert.ok(low <= 0 && Math.abs(high - tree.h) < 1e-6)
    assert.ok(apples > 0, 'missing ' + tree.apple + ' apples')
  }
})

test('the worn approach to every vegetable field continues into an open tractor lane', () => {
  const surface = bakeSurface()
  assert.ok(gardens.length)
  for (const [x, y, w, d, gate] of gardens) {
    const length = 'gateX' in gate ? d : w
    for (let i = -4; i < length - 1; i += 0.5) {
      const u = gate.gateX ?? x + i, v = gate.gateY ?? y + i
      assert.equal(obstruction(u, v, 1.5), 0, 'obstruction at ' + [u, v])
      assert.ok(surface[surfaceIndex(u, v) + 1] > 100, 'grass in the lane at ' + [u, v])
    }
  }
})

test('the visible crop stays rooted at flight distance and its canopy clears the lane', () => {
  for (const [x, y, w, d, gate] of gardens) {
    const plants = vegetables.filter(p => p.x > x && p.x < x + w && p.y > y && p.y < y + d)
    assert.ok(plants.length)
    for (const plant of plants) {
      assert.equal(plant.crop, gate.crop)
      const canopy = new Mesh(), detail = new Mesh()
      vegetable((u, v, near) => near ? detail : canopy, plant)
      let low = Infinity, high = -Infinity
      const a = canopy.data
      for (let i = 0; i < a.length; i += 5) {
        const u = a[i], v = a[i + 1], z = a[i + 2]
        assert.ok(u > x && u < x + w && v > y && v < y + d)
        assert.ok(Math.abs('gateX' in gate ? u - gate.gateX : v - gate.gateY) > 1.5)
        low = Math.min(low, z)
        high = Math.max(high, z)
      }
      assert.ok(low <= 0 && high > 0.14, 'missing plant at ' + [plant.x, plant.y])
    }
  }
})
