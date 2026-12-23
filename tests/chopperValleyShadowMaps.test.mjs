import test from 'node:test'
import assert from 'node:assert/strict'
import { alignShadows, radii } from '../src/games/chopperValley/shadowAtlas.ts'
import { shadowLimit, shadowMaps } from '../src/games/chopperValley/shadowMaps.ts'

test('the four shadow grids stay fixed in the world at both resolutions', () => {
  const a = new Float32Array(12), b = new Float32Array(12)
  for (const size of [2048, 4096]) {
    for (const [x, y] of [[0, 0], [-122.411, 635.123], [935.74, -34.514]]) {
      alignShadows(a, x, y, size)
      alignShadows(b, x + .036, y - .023, size)
      assert.equal(radii.length, 4)
      for (let i = 0; i < 4; i++) {
        const texel = 4 * radii[i] / size
        assert.equal(a[3 * i + 2], radii[i])
        for (const [axis, value] of [x, y].entries()) {
          const k = 3 * i + axis
          assert.ok(Math.abs(a[k] - value) <= texel / 2)
          assert.ok(Number.isInteger((b[k] - a[k]) / texel))
        }
      }
    }
  }
})

function device(limit = 8192, refuse = () => false) {
  const allocations = [], promotions = [], live = new Set()
  const maps = shadowMaps(limit, (size, close) => {
    allocations.push(size)
    if (refuse(size, close)) return null
    const map = { size, dispose() { assert.ok(live.delete(map), 'released each texture once') } }
    live.add(map)
    return map
  }, map => promotions.push(map))
  return { maps, allocations, promotions, live }
}

test('the 4K landscape uses a 2K close map which can take over on slow frames', () => {
  const { maps, allocations, promotions, live } = device()
  assert.deepEqual(allocations, [4096])
  maps.prepare(true, false)
  const near = maps.near
  maps.prepare(false, false)
  maps.prepare(true, false)
  assert.deepEqual(allocations, [4096, 2048])
  assert.equal(maps.near, near)
  assert.deepEqual(maps.prepare(true, true), { size: 2048, close: false })
  assert.equal(maps.landscape, near)
  assert.deepEqual(promotions, [near])
  assert.equal(live.size, 1)
  maps.prepare(true, true)
  maps.prepare(true, false)
  assert.deepEqual(allocations, [4096, 2048, 4096, 2048])
  maps.dispose()
  assert.equal(live.size, 0)
})

test('both viewport axes and the texture limit bound shadow quality', () => {
  for (const [width, height, texture] of [[2048, 8192, 8192], [8192, 2048, 8192], [8192, 8192, 2048]]) {
    const limit = shadowLimit({
      MAX_VIEWPORT_DIMS: 0, MAX_TEXTURE_SIZE: 1,
      getParameter: key => key ? texture : new Int32Array([width, height]),
    })
    const { maps, allocations, live } = device(limit)
    maps.prepare(true, false)
    maps.prepare(true, true)
    assert.equal(live.size, 1)
    maps.prepare(true, false)
    assert.deepEqual(allocations, [2048, 1024, 1024])
    maps.dispose()
  }
})

test('4K allocation failure selects 2K once and the fine map remains optional', () => {
  const { maps, allocations } = device(8192, (size, close) => size === 4096 || close)
  for (let i = 0; i < 30; i++) assert.deepEqual(maps.prepare(true, false), { size: 2048, close: false })
  assert.deepEqual(allocations, [4096, 2048, 1024])
  maps.dispose()
  assert.throws(() => device(8192, () => true), /Depth buffer unavailable/)
})

test('a failed return to high quality leaves the working 2K landscape intact', () => {
  let denyHigh = false
  const { maps, allocations, live } = device(8192, size => denyHigh && size === 4096)
  maps.prepare(false, true)
  const working = maps.landscape
  denyHigh = true
  maps.prepare(true, false)
  maps.prepare(true, false)
  assert.equal(maps.landscape, working)
  assert.deepEqual(allocations, [4096, 2048, 4096, 1024])
  maps.dispose()
  assert.equal(live.size, 0)
})
