import test from 'node:test'
import assert from 'node:assert/strict'
import { snapCamera } from '../src/games/artPixels.ts'
import { gameCamera } from '../src/games/jumping/camera.ts'
import { blankTrial } from '../src/games/jumping/level.ts'
import { NEUTRAL_INPUT, STEP } from '../src/games/jumping/model.ts'
import { RenderBlend } from '../src/games/jumping/renderBlend.ts'
import { drawOrigin } from '../src/games/jumping/pixelGrid.ts'
import { project, rounding, snapBodyOrigin } from '../src/games/jumping/world3d/space.ts'
import { crateSeats } from '../src/games/jumping/world3d/props3d.ts'
import { createRun, setWaterEffectsEnabled, stepRun } from './helpers/jumping-active-run.mjs'

const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-7, `${a} vs ${b}`)

function follow(run, blend, scale) {
  const camera = gameCamera(1278, 750, run.player, run.level, true)
  const zoom = camera.zoom * scale
  const x = snapCamera(camera.x, zoom), y = snapCamera(camera.y, zoom)
  blend.alignCamera(run, x - camera.x, y - camera.y)
  return { x, y, zoom, width: Math.round(1278 * scale), height: Math.round(750 * scale) }
}

test('a following camera holds the android and its slow heavy push steady across pixel boundaries', () => {
  for (const direction of [-1, 1]) for (const scale of [.5, 1.25 / 3, 1]) {
    const run = createRun({ ...blankTrial(), width: 3200, entrance: { x: 1500, y: 920 },
      props: [{ kind: 'box', size: 80, weight: 'heavy', x: 1500 + direction * 65.5, y: 920 },
        { kind: 'box', size: 80, x: 300, y: 920 }] })
    const p = run.player, prop = run.props[0], blend = new RenderBlend()
    p.facing = direction
    const origins = new Set(), faces = new Set(), cameras = new Set()
    for (let i = 1; i <= 360; i++) {
      stepRun(run, { ...NEUTRAL_INPUT, move: direction * .15 })
      if (i < 120 || i % 2) continue
      const x = p.x, box = prop.x
      blend.draw(run, run, i, i - .75, () => {
        const stationary = run.props[1].x
        const view = follow(run, blend, scale)
        assert.equal(run.props[1].x, stationary)
        const at = drawOrigin(p)
        const origin = snapBodyOrigin(view, rounding(view), at.x, at.y, 0)
        origins.add(Math.round(project(view, origin.x, origin.y, 0).x))
        const seat = crateSeats(run.props, view).get(prop)
        faces.add((seat.rect[0] + seat.travelX).toFixed(5))
        cameras.add(view.x)
      })
      assert.equal(p.x, x)
      assert.equal(drawOrigin(p), p)
      assert.equal(prop.x, box)
    }
    assert.ok(cameras.size > 4)
    assert.equal(origins.size, 1)
    assert.equal(faces.size, 1)
  }
})

test('only the player follows the camera remainder while bots and balls stay on the terrain', () => {
  const run = createRun({ ...blankTrial(),
    robots: [
      { x: 400, y: 920, left: 300, right: 500 },
      { kind: 'repulsor', x: 800, y: 920, left: 700, right: 900 },
    ],
    props: [{ kind: 'ball', x: 600, y: 920, size: 80 }],
  })
  const [wheels, android] = run.robots
  const [ball] = run.props
  const blend = new RenderBlend()
  const { x, y } = android
  blend.capture(run, run, 0)
  wheels.x += 2
  wheels.y -= 1
  const current = { x: wheels.x, y: wheels.y }
  blend.draw(run, run, 1, .5, () => {
    blend.alignCamera(run, .375, -.25)
    close(wheels.x, current.x - 1)
    close(wheels.y, current.y + .5)
    close(ball.x, 600)
    close(ball.y, 920)
    close(android.x, x)
    close(android.y, y)
    assert.equal(drawOrigin(android.actor), android.actor)
    close(drawOrigin(run.player).x, run.player.x + .375)
    close(drawOrigin(run.player).y, run.player.y - .25)
  })
  close(wheels.x, current.x)
  close(wheels.y, current.y)
  close(android.x, x)
  close(android.y, y)
  assert.equal(drawOrigin(run.player), run.player)
})

function reservoir(drain, swimming) {
  const y = drain ? 240 : 640
  return createRun({ ...blankTrial(), width: 3200, entrance: { x: swimming ? 1500 : 1300, y: y - 40 },
    gravityPlates: [{ id: 'pool', effect: 'water', gravity: -1, x: 800, y: 120, w: 1400, h: 800, waterLevel: drain ? 85 : 35, waterRate: 30 }],
    props: [{ kind: 'box', size: 80, x: 1300, y: y + 40 }, { kind: 'ball', size: 50, x: 1750, y: y + 25 }],
    triggers: [{ x: 200, y: 920, w: 80, mode: 'weight', behavior: 'toggle', targets: [drain ? 'pool:drain' : 'pool:fill'] }] })
}

for (const drain of [false, true]) test(`fast ${drain ? 'drain' : 'fill'} moves the waterline between field ticks, with a rider on a float`, () => {
  for (const [hz, effects] of [[60, true], [144, false]]) {
    const run = reservoir(drain, false), blend = new RenderBlend(), pool = run.water.pools[0]
    setWaterEffectsEnabled(run, effects)
    for (let i = 0; i < 300; i++) stepRun(run, NEUTRAL_INPUT)
    const start = pool.region.y
    run.triggers[0].active = true
    blend.capture(run, run, 0)
    let steps = 0
    for (let frame = 1; frame <= hz; frame++) {
      const time = frame / hz / STEP
      while (steps < Math.floor(time)) { stepRun(run, NEUTRAL_INPUT); steps++ }
      const live = { ...pool.region }, wave = run.waterSurface.surfaces[0], top = wave.y
      const shown = Math.max(0, time - 1)
      blend.draw(run, run, steps, shown, () => {
        close(pool.region.y, start + (drain ? 2 : -2) * shown)
        close(pool.region.y + pool.region.h, 920)
        if (effects) close(wave.y, pool.region.y)
        close(run.props[0].y - run.player.y, 80)
      })
      assert.deepEqual(pool.region, live)
      assert.equal(wave.y, top)
    }
    assert.equal(run.water.revision, 30)
  }
})

test('a carried swimmer and camera follow a rising waterline without four-step jumps', () => {
  const run = reservoir(false, true), blend = new RenderBlend(), p = run.player
  for (let i = 0; i < 300; i++) stepRun(run, NEUTRAL_INPUT)
  run.triggers[0].active = true
  let previous
  for (let i = 1; i <= 90; i++) {
    stepRun(run, NEUTRAL_INPUT)
    const y = p.y, anchor = p.waterCamera?.y
    blend.draw(run, run, i, i - .25, () => {
      const camera = gameCamera(1278, 500, p, run.level, true)
      if (i > 30) {
        assert.ok(Math.abs(p.y - previous.y + 2) < .2)
        assert.ok(Math.abs(camera.y - previous.camera + 2) < .2)
      }
      previous = { y: p.y, camera: camera.y }
    })
    assert.equal(p.y, y)
    assert.equal(p.waterCamera?.y, anchor)
  }
})
