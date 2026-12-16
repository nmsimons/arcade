import assert from 'node:assert/strict'
import test from 'node:test'
import { MeshBuilder, MESH_WORDS } from '../src/games/jumping/world3d/meshes.ts'
import { splashSolids } from '../src/games/jumping/world3d/splash3d.ts'
import { CUT_Z, MATTER_SELF, WALL_Z } from '../src/games/jumping/world3d/space.ts'
import { recordWorldEffect, splashEnergy, worldEffectLife } from '../src/games/jumping/worldEffects.ts'

const WATERLINE = 500
// A water's top with a swell across it, as the waves give one.
const swell = x => WATERLINE + 4 * Math.sin(x / 30)
const surfaceAt = () => ({ y: swell, left: 300, right: 700 })

function splashRun(strength, size = 60) {
  const run = { activeTime: 0, waterEffectsEnabled: true, waterSurface: { enabled: true } }
  const e = { kind: 'splash', x: 500, y: WATERLINE, strength, size, time: 0 }
  recordWorldEffect(run, e)
  return { run, life: worldEffectLife(e) }
}
function build(run, at = surfaceAt) {
  const mesh = new MeshBuilder()
  splashSolids(mesh, run, at)
  const view = mesh.view, colors = new Uint32Array(view.buffer, view.byteOffset, view.length), vertices = []
  for (let w = 0; w < view.length; w += MESH_WORDS)
    vertices.push({ x: view[w], y: view[w + 1], z: view[w + 2], alpha: (colors[w + 6] >>> 24) / 255, id: view[w + 7] })
  return vertices
}

test('a splash in the 3D room is translucent matter through the depth, in front of the body and behind it, and never under the water', () => {
  const { run, life } = splashRun(splashEnergy(900, 60))
  let front = false, back = false
  for (let time = 0; time < life; time += 1 / 60) {
    run.activeTime = time
    for (const v of build(run)) {
      assert.equal(v.id, MATTER_SELF, 'matter in the air: lit as dust is, in no shadow')
      assert.ok(v.alpha > 0 && v.alpha < 1, `translucent: ${v.alpha}`)
      assert.ok(v.z > CUT_Z && v.z < WALL_Z, `inside the room: z ${v.z}`)
      assert.ok(v.y <= swell(v.x) + 1e-3, `above the water's top at ${v.x}: ${v.y}`)
      front ||= v.z < -5; back ||= v.z > 5
    }
  }
  assert.ok(front && back, 'reaches in front of the play plane and behind it')
})

test('a harder entry builds a taller, wider 3D splash; a hop in only ruffles the water', () => {
  const measure = speed => {
    const { run, life } = splashRun(splashEnergy(speed, 60))
    let height = 0, spread = 0, pieces = 0
    for (let time = 0; time < life; time += 1 / 120) {
      run.activeTime = time
      const vertices = build(run)
      pieces = Math.max(pieces, vertices.length)
      for (const v of vertices) { height = Math.max(height, WATERLINE - v.y); spread = Math.max(spread, Math.abs(v.x - 500)) }
    }
    return { height, spread, pieces }
  }
  const splashes = [250, 650, 900, 1200].map(measure)
  for (let i = 1; i < splashes.length; i++) for (const key of ['height', 'spread', 'pieces'])
    assert.ok(splashes[i][key] > splashes[i - 1][key], `${key}: ${splashes.map(s => s[key].toFixed(1))}`)
  assert.ok(splashes[3].height > 2.5 * splashes[1].height, 'a long fall throws far higher than a short drop')
})

test('no 3D splash when water effects are reduced or the water is still, or once its time is up', () => {
  const { run, life } = splashRun(1)
  run.activeTime = .1
  assert.ok(build(run).length > 0)
  // The effects are kept for the run object itself, so its settings are changed in place.
  run.waterEffectsEnabled = false
  assert.equal(build(run).length, 0)
  run.waterEffectsEnabled = true; run.waterSurface.enabled = false
  assert.equal(build(run).length, 0)
  run.waterSurface.enabled = true
  run.activeTime = life
  assert.equal(build(run).length, 0)
})
