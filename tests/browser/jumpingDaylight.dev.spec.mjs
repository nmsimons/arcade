import { test, expect } from './helpers/test.mjs'
import { readFileSync } from 'node:fs'
import { useLevelFixtures } from './helpers/jumpingLevels.mjs'
import { expectDayAmbientPixel } from './helpers/jumpingLighting.mjs'

for (const backend of ['canvas', 'gpu']) test(`${backend}: day lamps fill sunlight shadows, obey blockers and EMP, and leave terrain ambient-only`, async ({ page }, info) => {
  await page.goto('/tests/fixtures/jumping/lighting-prototype.json')
  const result = await page.evaluate(async backend => {
    const { lightingHarness } = await import('/tests/browser/helpers/lightingHarness.mjs')
    const h = await lightingHarness({ backend })
    const lamp = { id: 'day-lamp', x: 400, y: 510, direction: 180, spread: 100, intensity: 100, power: 'always' }
    const points = [[100, 510], [300, 510], [100, 450], [1160, 650]]
    const sample = frame => points.map(point => h.pixel(frame, ...point))
    const original = sample(h.fullBright())
    const sun = h.render(100), lit = h.render(100, [lamp])
    const duplicate = h.render(100, [lamp, { ...lamp, id: 'second' }])
    h.run.empRemaining = 5
    const outage = h.render(100, [lamp])
    h.run.empRemaining = 0
    const restored = h.render(100, [lamp])
    h.run.level = { ...h.run.level, platforms: [...h.run.level.platforms, { x: 280, y: 480, w: 20, h: 60, material: 'steel' }] }
    const blocked = h.render(100, [lamp])
    document.body.replaceChildren(h.canvas); document.body.style.margin = '0'
    const result = { backend: lit.stats.backend, original, sun: sample(sun), lit: sample(lit), duplicate: sample(duplicate),
      outage: sample(outage), restored: sample(restored), blocked: sample(blocked), bytes: lit.stats.bufferBytes }
    h.renderer.dispose(); return result
  }, backend)
  expect(result.backend).toBe(backend)
  expect(result.sun[0]).not.toEqual(result.original[0])
  expect(result.lit[0]).toEqual(result.original[0])
  expect(result.lit[1]).toEqual(result.original[1])
  expect(result.duplicate).toEqual(result.lit)
  expect(result.outage).toEqual(result.sun)
  expect(result.restored).toEqual(result.lit)
  expect(result.blocked[0]).toEqual(result.sun[0])
  for (const i of [2, 3]) expect(result.lit[i]).toEqual(result.sun[i])
  expect(result.bytes).toBeLessThan(64 * 1024 * 1024)
  await page.locator('canvas:not(.jumping-webgl-canvas)').screenshot({ path: info.outputPath(`mixed-daylight-${backend}.png`) })
})

test('daylight shades walls and receivers while terrain, mechanisms and borders stay ambient-only', async ({ page }, info) => {
  await page.goto('/tests/fixtures/jumping/lighting-prototype.json')
  const result = await page.evaluate(async () => {
    const { lightingHarness } = await import('/tests/browser/helpers/lightingHarness.mjs')
    const { DAY_AMBIENT_EXPOSURE } = await import('/src/games/jumping/daylight.ts')
    const h = await lightingHarness(); h.view.x = -40
    const original = h.fullBright()
    const day = h.render(100)
    const points = [[100, 100], [100, 510], [700, 300], [850, 350], [850, 205], [1035, 490], [-20, 300], [500, -20], [1160, 639], [1160, 641], [100, 450], [435, 430], [1090, 580]]
    const samples = points.map(point => ({ point, original: h.pixel(original, ...point), day: h.pixel(day, ...point) }))
    h.run.empRemaining = 5
    const emp = h.render(100)
    const empSamples = points.map(point => h.pixel(emp, ...point))
    const empty = h.render(100)
    const noLampSamples = points.map(point => h.pixel(empty, ...point))
    h.run.empRemaining = 0
    const sheet = document.createElement('canvas'); sheet.width = 1280; sheet.height = 768
    const ctx = sheet.getContext('2d')
    for (const [index, frame] of [original, day].entries()) {
      h.canvas.getContext('2d').putImageData(new ImageData(frame.pixels, 1280, 720), 0, 0)
      ctx.fillStyle = '#eeeee6'; ctx.fillRect(0, index * 384, 1280, 384)
      ctx.fillStyle = '#303c36'; ctx.font = '18px sans-serif'
      ctx.fillText(index ? 'Day · sun from upper left + 95% ambient fill' : 'Original · full brightness', 20, index * 384 + 25)
      ctx.drawImage(h.canvas, 0, index * 384 + 30, 640, 360)
      ctx.drawImage(h.canvas, 740, 210, 240, 350, 660, index * 384 + 30, 240, 350)
      ctx.drawImage(h.canvas, 390, 270, 260, 350, 920, index * 384 + 30, 260, 350)
    }
    document.body.replaceChildren(sheet)
    h.renderer.dispose()
    return { samples, empSamples, noLampSamples, ambient: DAY_AMBIENT_EXPOSURE, bytes: day.stats.bufferBytes }
  })
  // Unobstructed wall pixels retain the artwork. Every structural front and
  // enclosing border receives the same ambient exposure, regardless of sunlight.
  for (const i of [0, 2, 4]) result.samples[i].day.forEach((channel, c) =>
    expect(Math.abs(channel - result.samples[i].original[c])).toBeLessThanOrEqual(1))
  expect(result.ambient).toBe(.95)
  for (const i of [1, 3, 5, 6, 7, 8, 9, 10, 11, 12]) expectDayAmbientPixel(result.samples[i].day, result.samples[i].original)
  expect(result.empSamples).toEqual(result.samples.map(sample => sample.day))
  expect(result.noLampSamples).toEqual(result.samples.map(sample => sample.day))
  expect(result.bytes).toBeLessThan(64 * 1024 * 1024)
  await page.locator('canvas:not(.jumping-webgl-canvas)').screenshot({ path: info.outputPath('daylight-comparison.png') })
})

test('GPU and Canvas mixed daylight agree through camera changes, moving gates and EMP', async ({ page }) => {
  await page.goto('/tests/fixtures/jumping/lighting-prototype.json')
  const result = await page.evaluate(async () => {
    const [{ lightingHarness }, { LightingRenderer }] = await Promise.all([
      import('/tests/browser/helpers/lightingHarness.mjs'), import('/src/games/jumping/lightingRender.ts'),
    ])
    const h = await lightingHarness(), gpu = new LightingRenderer({ backend: 'gpu' }), results = []
    h.canvas.width = 640; h.canvas.height = 360
    Object.assign(h.view, { width: 640, height: 360 })
    const ctx = h.canvas.getContext('2d'), definition = { ...h.fixture.lighting, nightMode: false }
    for (const zoom of [.6, 1, 1.7]) for (const x of [-40, 400]) {
      Object.assign(h.view, { zoom, x, y: zoom === 1.7 ? 300 : -40 })
      h.run.mechanisms[1].x -= .37
      for (const empRemaining of [0, 5]) {
        h.run.empRemaining = empRemaining
        h.renderer.render(ctx, h.run, definition, h.view, .2)
        const canvas = ctx.getImageData(0, 0, 640, 360).data
        const stats = gpu.render(ctx, h.run, definition, h.view, .2)
        const pixels = ctx.getImageData(0, 0, 640, 360).data
        let total = 0, worst = 0
        for (let i = 0; i < pixels.length; i++) {
          const difference = Math.abs(canvas[i] - pixels[i]); total += difference; worst = Math.max(worst, difference)
        }
        results.push({ backend: stats.backend, mean: total / pixels.length, worst, bytes: stats.bufferBytes })
      }
    }
    h.renderer.dispose(); gpu.dispose(); return results
  })
  for (const frame of result) {
    expect(frame.backend).toBe('gpu')
    expect(frame.mean).toBeLessThan(.1)
    expect(frame.worst).toBeLessThanOrEqual(13)
    expect(frame.bytes).toBeLessThan(64 * 1024 * 1024)
  }
})

test('daylight follows actual gate positions and refreshes caches across camera, geometry, size and mode changes', async ({ page }) => {
  await page.goto('/tests/fixtures/jumping/lighting-prototype.json')
  const result = await page.evaluate(async () => {
    const { lightingHarness } = await import('/tests/browser/helpers/lightingHarness.mjs')
    const { LightingRenderer } = await import('/src/games/jumping/lightingRender.ts')
    const h = await lightingHarness(), comparisons = []
    h.run.level = { ...h.run.level, platforms: [] }; h.run.terrain = []
    h.run.mechanisms = [h.run.mechanisms[1]]
    Object.assign(h.run.mechanisms[0], { x: 580, y: 200 })
    const definition = { nightMode: false, ambient: 0, lights: [] }
    const render = () => h.render(0, [], .2, undefined, false)
    const fresh = () => {
      const renderer = new LightingRenderer()
      renderer.render(h.canvas.getContext('2d'), h.run, definition, h.view, .2)
      const frame = { pixels: new Uint8ClampedArray(h.canvas.getContext('2d').getImageData(0, 0, 1280, 720).data) }
      renderer.dispose(); return frame
    }
    const closed = render()
    h.run.mechanisms[0].x += 100
    const opened = render()
    const gate = { closed: h.pixel(closed, 710, 500), open: h.pixel(opened, 710, 500), original: h.pixel(h.fullBright(), 710, 500) }
    for (const zoom of [.6, 1, 1.7]) for (const y of [-40, 400]) {
      Object.assign(h.view, { zoom, y, x: 400 })
      comparisons.push(h.difference(render(), fresh()))
    }
    h.run.level = { ...h.run.level, platforms: [] }
    comparisons.push(h.difference(render(), fresh()))
    h.render(0, h.fixture.lighting.lights)
    comparisons.push(h.difference(render(), fresh()))
    Object.assign(h.view, { width: 640, height: 360 })
    const resized = render(); comparisons.push(h.difference(resized, fresh()))
    const buffers = resized.stats.bufferBytes
    h.view.width = 0
    const hidden = render().stats.bufferBytes
    h.renderer.dispose(); return { gate, comparisons, buffers, hidden }
  })
  expect(result.gate.closed).not.toEqual(result.gate.open)
  expect(result.gate.open).toEqual(result.gate.original)
  expect(result.comparisons.every(difference => difference === 0)).toBe(true)
  expect(result.buffers).toBe(640 * 360 * 28)
  expect(result.hidden).toBe(0)
})

test('existing version-1 levels receive daylight in the live game without upgrading their files', async ({ page }, info) => {
  const legacy = JSON.parse(readFileSync(new URL('../fixtures/jumping/lighting-prototype.json', import.meta.url))).level
  await useLevelFixtures(page, [legacy])
  await page.addInitScript(() => {
    try { localStorage.setItem('jumping:debug-frames', '1') } catch { /* Reports stay off. */ }
    // The renderer reports the wall, and with it the camera (src/games/jumping/debugFrames.ts).
    window.addEventListener('jumping-wall', ({ detail: { canvas, transform } }) => {
      if (!(canvas instanceof HTMLCanvasElement) || !canvas.matches('.jumping-game > canvas')) return
      const { a, d, e, f } = transform; window.daylightCamera = { a, d, e, f }
    })
  })
  await page.goto('/lab/library')
  await page.getByRole('button', { name: `Play ${legacy.name}`, exact: true }).click()
  await expect(page.getByRole('img', { name: `${legacy.name}: reach the exit` })).toBeFocused()
  await expect.poll(() => page.evaluate(() => !!window.daylightCamera)).toBe(true)
  const pixels = await page.evaluate(async legacy => {
    const { drawLevelBackdrop } = await import('/src/games/jumping/render.ts')
    const canvas = document.querySelector('.jumping-game > canvas[role="img"]'), ctx = canvas.getContext('2d')
    const { a, d, e, f } = window.daylightCamera
    const reference = document.createElement('canvas'); reference.width = canvas.width; reference.height = canvas.height
    const original = reference.getContext('2d'); original.setTransform(a, 0, 0, d, e, f)
    drawLevelBackdrop(original, legacy, { x: -e / a, y: -f / d, w: canvas.width / a, h: canvas.height / d }, a)
    // The third point is at the view's right, wherever the play camera's zoom puts it.
    const right = Math.min(1160, (canvas.width - e) / a - 40)
    return [[710, 310], [110, 510], [right, 650]].map(([x, y]) =>
      ({ actual: [...ctx.getImageData(Math.round(x * a + e), Math.round(y * d + f), 1, 1).data].slice(0, 3),
        original: [...original.getImageData(Math.round(x * a + e), Math.round(y * d + f), 1, 1).data].slice(0, 3) }))
  }, legacy)
  expect(pixels[0].actual).toEqual(pixels[0].original)
  expectDayAmbientPixel(pixels[1].actual, pixels[1].original)
  expect(pixels[2].actual.some(channel => channel > 0)).toBe(true)
  expect(legacy.version).toBe(1); expect(legacy.lighting).toBeUndefined()
  await page.locator('.jumping-game > canvas[role="img"]').screenshot({ path: info.outputPath('daylight-live-game.png') })
})

test('a moving door rebuilds only the daylight shadows of openings within its reach', async ({ page }) => {
  // Every opening's shadows were rebuilt from every edge in the level whenever a door or lift near any opening
  // moved: about 160 ms a frame on Exit II while its tower door opened. Each opening's shadow is now built from
  // the terrain within its reach, and kept until a door or lift within that reach moves.
  await page.goto('/lab/library?renderControl=1')
  const built = await page.evaluate(async level => {
    const { parseLevel } = await import('/src/games/jumping/level.ts')
    const { createRun } = await import('/src/games/jumping/challenge.ts')
    const { EnvironmentLighting, daylightPortals } = await import('/src/games/jumping/environmentLighting.ts')
    let paths = 0
    const Path = window.Path2D
    window.Path2D = class extends Path { constructor(...args) { super(...args); paths++ } }
    const run = createRun(parseLevel(level)), lighting = new EnvironmentLighting(), view = { x: 8300, y: 2300, width: 1600, height: 1000, zoom: 1 }
    const door = run.mechanisms.find(m => m.definition.x === 8800 && m.definition.y === 2935)
    lighting.render(run, view, true)
    const first = paths
    door.y -= 10; paths = 0
    lighting.render(run, view, true)
    const moved = paths
    window.Path2D = Path
    return { first, moved, openings: daylightPortals(run.level).length }
  }, JSON.parse(readFileSync(new URL('../../public/levels/jumping/exit2.jump-level.json', import.meta.url), 'utf8')))
  // The first render builds every opening's; the door's move rebuilds a few openings' at most, not all of them.
  expect(built.openings, JSON.stringify(built)).toBeGreaterThan(10)
  expect(built.first).toBeGreaterThanOrEqual(built.openings)
  expect(built.moved).toBeLessThan(built.first / 4)
})

test('Exit II updates only the lift and gate shadows, including the uploaded 3D texture', async ({ page }) => {
  await page.goto('/tests/fixtures/jumping/lighting-prototype.json')
  const result = await page.evaluate(async level => {
    const { parseLevel } = await import('/src/games/jumping/level.ts')
    const { createRun } = await import('/src/games/jumping/challenge.ts')
    const { EnvironmentLighting } = await import('/src/games/jumping/environmentLighting.ts')
    const { Gl3D } = await import('/src/games/jumping/world3d/gl3d.ts')
    const run = createRun(parseLevel(level)), light = new EnvironmentLighting()
    const lift = run.mechanisms.find(m => m.definition.kind === 'lift')
    const gate = run.mechanisms.find(m => m.x === 9740 && m.y === 1815)
    const view = { x: 8367.25, y: 1500.5, width: 1500, height: 1200, zoom: .8 }
    const { width, height } = view
    // Exercise the real texture upload and read it back independently of the scene shaders.
    const gl = document.createElement('canvas').getContext('webgl2')
    const gpu = Object.assign(Object.create(Gl3D.prototype), { gl })
    const fbo = gl.createFramebuffer(), pixels = new Uint8Array(width * height * 4)
    const upload = gl.texSubImage2D.bind(gl)
    let area
    gl.texSubImage2D = (...args) => {
      area = args[4] * args[5] / (width * height)
      return upload(...args)
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo)
    const sample = () => {
      area = 1
      const source = light.render(run, view, false, undefined, true).ambient.canvas
      const texture = gpu.regionTexture({ source, revision: light.revision, changed: light.changed })
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0)
      gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, pixels)
      const actual = source.getContext('2d').getImageData(0, 0, width, height).data
      const fresh = new EnvironmentLighting()
      const reference = fresh.render(run, view).ambient.ctx.getImageData(0, 0, width, height).data
      fresh.release()
      let errors = 0, large = 0, max = 0
      for (let i = 0; i < pixels.length; i += 4) {
        if (pixels[i] !== actual[i]) errors++
        const d = Math.abs(actual[i] - reference[i])
        if (d > 3) large++
        max = Math.max(max, d)
      }
      return { errors, large, max, area, glError: gl.getError() }
    }
    const first = sample()
    gate.y -= 45
    const opening = sample()
    gate.y -= 55
    const open = sample()
    lift.y = 2480
    const travel = sample()
    lift.y -= 2
    const moving = sample()
    // One frame never reached WebGL. The next patch alone cannot restore its missing pixels.
    gate.y += 100
    light.render(run, view, false, undefined, true)
    lift.y -= 2
    const skipped = sample()
    view.x = 11600
    const pan = sample(), revision = light.revision
    lift.y -= 2
    light.render(run, view, false, undefined, true)
    return { first, opening, open, travel, moving, skipped, pan, offscreen: light.revision - revision }
  }, JSON.parse(readFileSync(new URL('../../public/levels/jumping/exit2.jump-level.json', import.meta.url), 'utf8')))
  for (const sample of [result.first, result.opening, result.open, result.travel, result.moving, result.skipped, result.pan]) {
    expect(sample.glError, JSON.stringify(result)).toBe(0)
    expect(sample.errors, JSON.stringify(result)).toBe(0)
    expect(sample.large, JSON.stringify(result)).toBe(0)
  }
  expect(result.moving.area).toBeLessThan(.25)
  expect(result.skipped.area).toBe(1)
  expect(result.pan.area).toBe(1)
  expect(result.offscreen).toBe(0)
})
