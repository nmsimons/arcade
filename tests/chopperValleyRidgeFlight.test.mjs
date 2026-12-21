import assert from 'node:assert/strict'
import test from 'node:test'
import { clearance, initialFlight, neutral, step } from '../src/games/chopperValley/flight.ts'
import { landscape } from '../src/games/chopperValley/geometry.ts'
import { extent, terrainHeight } from '../src/games/chopperValley/relief.ts'
import { dam } from '../src/games/chopperValley/lake.ts'
import { brink, channel, mouth, riverLevel, sink } from '../src/games/chopperValley/canyon.ts'
import { framing, groundFollow } from '../src/games/chopperValley/view.ts'
import { inverseFocal, localScale } from '../src/games/chopperValley/visibility.ts'
import { tile } from '../src/games/chopperValley/wattle/scenery.ts'
import { spacing, survey, tileSize } from '../src/games/chopperValley/wattle/survey.ts'

test('turning between the canyon walls never pumps the lens or the cabin scale', () => {
  for (const [x, y, z] of [[743, channel(743), 9], [990, -30, 58], [1318, -24, 15]]) {
    for (const degrees of [5, 14, 21, 35]) {
      const f = Object.assign(initialFlight(), { x, y, z, grounded: false })
      const look = { rotation: 0, tilt: 0, elevation: degrees * Math.PI / 180 }
      const track = groundFollow()
      let size
      for (let i = 0; i < 360; i++) {
        f.time = i / 60
        const rotation = (i * Math.PI) / 180
        f.yaw = -Math.PI / 2 - rotation
        const v = framing(f, 0, 1360, 820, x === 990, false, rotation, 0, 0, track, look)
        const scale = v.zoom * localScale(v, x, y, z + 1.5)
        size ??= scale
        assert.ok(Math.abs(scale - size) < 1e-8)
        assert.ok(Math.abs(Math.asin(v.sin) - look.elevation) < 1e-8)
        assert.ok(Math.abs(inverseFocal(v) * v.h / (2 * v.zoom) - Math.tan(11 * Math.PI / 180)) < 1e-8)
      }
    }
  }
})

test('the river falls below the east cliff and both water surfaces meet the dam in the west', () => {
  const crest = new Set()
  let end = -Infinity, lake = false
  for (const { m } of landscape()) {
    const { data } = m
    for (let k = 0; k < data.length; k += 5) {
      const x = data[k]
      if (data[k + 4] !== 2) continue
      const z = data[k + 2]
      if (x === dam.x) crest.add(z)
      if (x < dam.x) assert.equal(z, dam.pool)
      if (x === -extent) lake = true
      if (x >= mouth) {
        assert.ok(Math.abs(z - riverLevel(x)) < 1e-5)
        end = Math.max(end,x)
      }
    }
  }
  assert.ok(lake)
  assert.ok(end > brink && end <= sink)
  assert.equal(riverLevel(brink) - riverLevel(end), 22)
  for (let y = -42; y <= 0; y += 2) assert.ok(terrainHeight(end, y) > riverLevel(end))
  assert.deepEqual(crest, new Set([dam.pool, -1]))
})

test('a low pass can leave the ridge but cannot fly through the rising face', () => {
  const x = -2176,
    y = 2112
  assert.ok(survey.terrainHeight(x, y + 40) > survey.terrainHeight(x, y) + 30)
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
  for (const i of [-14, -13])
    for (const j of [11, 12]) {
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
