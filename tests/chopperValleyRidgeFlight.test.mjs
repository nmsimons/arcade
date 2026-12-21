import assert from 'node:assert/strict'
import test from 'node:test'
import { clearance, initialFlight, neutral, step } from '../src/games/chopperValley/flight.ts'
import { landscape } from '../src/games/chopperValley/geometry.ts'
import { extent, terrainHeight } from '../src/games/chopperValley/relief.ts'
import { dam } from '../src/games/chopperValley/lake.ts'
import { tile } from '../src/games/chopperValley/wattle/scenery.ts'
import { spacing, survey, tileSize } from '../src/games/chopperValley/wattle/survey.ts'

test('the creek meets distant ground to the east and both water surfaces meet the dam in the west', () => {
  const edges = new Set(), crest = new Set()
  for (const { m } of landscape()) {
    const { data } = m
    for (let k = 0; k < data.length; k += 5) {
      const x = data[k]
      if (data[k + 4] !== 2) continue
      const z = data[k + 2]
      if (x === dam.x) crest.add(z)
      if (x < dam.x) assert.equal(z, dam.pool)
      if (x === extent) assert.ok(Math.abs(z - terrainHeight(x, data[k + 1])) < 1e-5)
      if (Math.abs(x) === extent) edges.add(x)
    }
  }
  assert.deepEqual(edges, new Set([-extent, extent]))
  assert.deepEqual(crest, new Set([dam.pool, -1]))
})

test('a low pass can leave the ridge but cannot fly through the rising face', () => {
  const x = -4200,
    y = 4080
  for (const vy of [-19, 19]) {
    const f = initialFlight(survey)
    Object.assign(f, {
      x,
      y,
      vy,
      z: survey.ground(x, y) + 14,
      yaw: (Math.sign(vy) * Math.PI) / 2,
      lever: 0.56,
      cushion: 0,
      grounded: false,
    })
    for (let k = 0; k < 120 && !f.crash; k++) {
      step(f, { ...neutral(), forward: 0.46 })
      assert.ok(clearance(f) > 0)
    }
    if (vy > 0) {
      assert.equal(f.crash?.reason, 'Rotor strike')
      assert.equal(f.impact?.surface, 'metal')
    } else {
      assert.ok(!f.crash)
      assert.ok(clearance(f) > 14)
    }
  }
})

test('neighbouring mountain triangles share the surveyed height and rock blend at every corner', () => {
  const colors = new Map()
  const n = tileSize / spacing
  for (const i of [-26, -25])
    for (const j of [22, 23]) {
      const { data } = tile(i, j)
      for (let k = 0; k < n * n * 6 * 5; k += 5) {
        const x = data[k],
          y = data[k + 1]
        assert.equal(data[k + 2], survey.terrainHeight(x, y))
        const key = x + ',' + y
        if (colors.has(key)) assert.equal(data[k + 3], colors.get(key), key)
        colors.set(key, data[k + 3])
      }
    }
  assert.equal(colors.size, (2 * n + 1) ** 2)
  assert.ok(new Set(colors.values()).size > 20)
})
