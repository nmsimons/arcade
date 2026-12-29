// Use the same terrain generator as web builds. Package only fixed geometry,
// never a live flight, story, dynamic tile, random session or save.
import { gzipSync } from 'node:zlib'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { landscape } from '../../src/games/chopperValley/geometry.ts'
import { sceneryBlocks } from '../../src/games/chopperValley/sceneryBlocks.ts'
import { liveSceneryKeys } from '../../src/games/chopperValley/installedScenery.ts'

export function sceneIndex({ data, blocks, water, parts }) {
  const keys = new Map(liveSceneryKeys.map((key, index) => [key, index]))
  const groups = parts.map(({ first, end, key, facade, cliff, x, y, z, radius }) => {
    if (facade) throw Error('Dynamic facades belong to the streamed tiles.')
    if (!keys.has(key)) keys.set(key, keys.size)
    return { first, end, group: keys.get(key), cliff, x, y, z, radius }
  })
  return JSON.stringify({ length: data.length, blocks, water, parts: groups }, (_, value) => {
    if (value instanceof Float32Array) return Array.from(new Uint32Array(value.buffer, value.byteOffset, value.length))
    if (value instanceof Uint8Array) return Array.from(value)
    return value
  })
}

export function bakeScenery(renderer) {
  const target = join(renderer, 'scenery')
  mkdirSync(target, { recursive: true })
  const scene = sceneryBlocks(landscape())
  writeFileSync(join(target, 'blocks.gz'), gzipSync(sceneIndex(scene)))
  writeFileSync(join(target, 'vertices.gz'), gzipSync(scene.data))
}
