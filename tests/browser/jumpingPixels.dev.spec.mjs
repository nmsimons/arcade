import { test, expect } from './helpers/test.mjs'
import { readBuiltinLevel } from '../helpers/jumping-builtin-levels.mjs'

// The WebGL checks include software rasterisation and synchronous pixel probes.
test.describe.configure({ mode: 'default', timeout: 90_000 })

for (const renderer of ['canvas', 'webgl-software']) test(`${renderer}: moving a paused game between displays keeps the terminal lettering and wrapping`, async ({ page }, info) => {
  await page.addInitScript(() => {
    localStorage.removeItem('jumping:art-pixel-size')
    localStorage.setItem('jumping:debug-frames', '1')
  })
  await page.setViewportSize({ width: 1281, height: 801 })
  await page.goto('/lab/facility?renderer=' + renderer)
  const world = page.locator('.jumping-game > canvas[role="img"]')
  const lines = page.locator('.jumping-screen-glass path')
  await expect(lines).toHaveCount(3, { timeout: 30000 })
  if (renderer === 'webgl-software') {
    test.skip(!await page.evaluate(() => !!window.jumpingWorldFrame), 'WebGL2 unavailable')
    await expect(page.locator('.jumping-webgl-canvas')).toBeVisible()
  }
  await page.keyboard.press('Escape')
  await expect(page.getByRole('button', { name: /Resume/ }).first()).toBeVisible()
  const sizes = () => lines.evaluateAll(lines => lines.map(line => {
    const { width, height } = line.getBoundingClientRect()
    return { width, height, path: line.getAttribute('d') }
  }))
  const original = await sizes()
  // The actual game canvas has an opening under the text, even in the dark.
  const alpha = await world.evaluate(canvas => {
    const box = document.querySelector('.jumping-screen-glass path').getBoundingClientRect()
    const ctx = canvas.getContext('2d')
    return ctx.getImageData((box.x + 5) * canvas.width / innerWidth, (box.y + 3) * canvas.height / innerHeight, 1, 1).data[3]
  })
  expect(alpha).toBeLessThan(20)
  expect(original[0].height).toBeGreaterThan(7)
  for (const [density, step] of [[1, 2], [1.25, 2], [1.5, 2], [1.75, 3], [2, 3], [3, 5]]) {
    await page.evaluate(value => Object.defineProperty(window, 'devicePixelRatio', { configurable: true, value }), density)
    await expect(world).toHaveJSProperty('width', Math.round(1281 * density / step))
    await expect(world).toHaveJSProperty('height', Math.round(801 * density / step))
    const current = await sizes()
    for (const [i, line] of current.entries()) {
      expect(line.path).toBe(original[i].path)
      expect(line.width).toBeCloseTo(original[i].width, 2)
      expect(line.height).toBeCloseTo(original[i].height, 2)
    }
  }
  await page.keyboard.press('Escape')
  await page.screenshot({ path: info.outputPath('orientation.png') })
})

test('Auto keeps character detail at iPad Air widths and updates a paused world after a resize', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.removeItem('jumping:art-pixel-size')
    Object.defineProperty(window, 'devicePixelRatio', { configurable: true, value: 2 })
  })
  await page.setViewportSize({ width: 1180, height: 820 })
  await page.goto('/lab/facility?renderer=canvas')
  const world = page.locator('.jumping-playing > canvas[role="img"]')
  await expect(world).toHaveJSProperty('width', 787)
  await expect(world).toHaveJSProperty('height', 547)
  await page.keyboard.press('Escape')
  const paused = page.locator('.jumping-game > canvas[role="img"]')
  await expect(page.getByRole('dialog', { name: 'Game paused' })).toBeVisible()
  for (const [width, height, step] of [[1366, 1024, 3], [1536, 864, 4], [1180, 705, 3]]) {
    await page.setViewportSize({ width, height })
    await expect(paused).toHaveJSProperty('width', Math.round(width * 2 / step))
    await expect(paused).toHaveJSProperty('height', Math.round(height * 2 / step))
  }
  expect(await page.evaluate(() => localStorage.getItem('jumping:art-pixel-size'))).toBeNull()
})

test('3D keeps the evaluation board and placards on the same display grid through quality changes', async ({ page }, info) => {
  await page.goto('/tests/fixtures/jumping/lighting-prototype.json')
  const result = await page.evaluate(async () => {
    const load = name => import('/src/games/jumping/' + name + '.ts')
    const { WorldRenderer } = await load('worldRenderer'), { LightingRenderer } = await load('lightingRender')
    const { lightingForLevel } = await load('lightingDefinition'), { parseLevel } = await load('level')
    const { createActiveRun } = await import('/tests/helpers/jumping-active-run.mjs')
    const { createHubState } = await load('hub'), { ScreenLayer } = await load('screenLayer')
    const level = parseLevel(await (await fetch('/levels/jumping/Boot%20Camp%20wing.jump-level.json')).json())
    const run = createActiveRun(level)
    run.hub = createHubState()
    run.hub.placards.set(level.evaluationBoards[0].id, ['EVALUATION 16 / 47', 'BOOT CAMP 10/10', 'FREIGHT 5/6', 'CONSTRUCTION 1/7', 'GRAVITY SEALED', 'SECURITY SEALED', 'PUZZLES SEALED', 'ASSESSMENT SEALED'])
    for (const door of level.courseDoors) run.hub.placards.set(door.id, ['TIME 1:23.45', 'GRADE A', 'ATTEMPTS 12'])
    document.body.innerHTML = '<svg preserveAspectRatio="none" style="background:#090f0c"></svg><canvas></canvas>'
    const ink = document.querySelector('svg'), canvas = document.querySelector('canvas')
    const screens = new ScreenLayer(ink), world = new WorldRenderer(new LightingRenderer(), canvas, 'software')
    if (!world.world3d) return null
    const gl = canvas.nextElementSibling
    for (const el of [ink, gl]) Object.assign(el.style, { position: 'absolute', inset: '0', width: '1280px', height: '800px', imageRendering: 'pixelated' })
    const probe = document.createElement('canvas').getContext('2d')
    const frames = []
    for (const step of [1, 4, 2]) {
      const width = canvas.width = probe.canvas.width = 1280 / step, height = canvas.height = probe.canvas.height = 800 / step
      const view = { x: 200, y: 40, zoom: 1 / step, restZoom: 1 / step, width, height }
      const stats = screens.frame(width, height, () => world.render(canvas.getContext('2d'), run, lightingForLevel(level), view, 0))
      probe.globalCompositeOperation = 'copy'
      probe.drawImage(gl, 0, 0)
      const alpha = (x, y) => probe.getImageData(x / step, y / step, 1, 1).data[3]
      frames.push({ renderer: stats.renderer, board: alpha(540, 150), placard: alpha(535, 500), wall: alpha(415, 140),
        sizes: [...ink.querySelectorAll('path')].map(el => el.getBoundingClientRect().height) })
    }
    return frames
  })
  test.skip(!result, 'WebGL2 unavailable')
  for (const frame of result) {
    expect(frame.renderer).toBe('3d')
    expect(frame.board).toBeLessThan(10)
    expect(frame.placard).toBeLessThan(10)
    expect(frame.wall).toBe(255)
    expect(frame.sizes.length).toBeGreaterThan(16)
    for (const size of frame.sizes) expect(size).toBeCloseTo(9.67, 1)
  }
  await page.screenshot({ path: info.outputPath('wing.png') })
})

for (const renderer of ['canvas', 'webgl-software', '3d']) test(`${renderer}: subpixel motion keeps a fixed pose on the same art pixels`, async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('jumping:debug-frames', '1'))
  await page.goto('/tests/fixtures/jumping/lighting-prototype.json?renderer=' + renderer)
  const samples = await page.evaluate(async renderer => {
    const load = name => import('/src/games/jumping/' + name + '.ts')
    const { WorldRenderer } = await load('worldRenderer'), { LightingRenderer } = await load('lightingRender')
    const { lightingForLevel } = await load('lightingDefinition'), { blankTrial } = await load('level')
    const { createActiveRun } = await import('/tests/helpers/jumping-active-run.mjs')
    const { presentedAthletePose, withPresentedPose } = await load('athletePose')
    const level = blankTrial(), run = createActiveRun(level)
    const pose = presentedAthletePose(run.player)
    const view = { x: 640, y: 760, width: 160, height: 100, zoom: .5 }
    const canvas = document.body.appendChild(document.createElement('canvas'))
    canvas.width = view.width; canvas.height = view.height
    const ctx = canvas.getContext('2d', { willReadFrequently: true })
    const world = new WorldRenderer(new LightingRenderer(), canvas, renderer === 'canvas' ? 'off' : 'software')
    if (renderer === '3d' ? !world.world3d : renderer !== 'canvas' && !world.webgl) return null
    let report
    window.addEventListener('jumping-head', ({ detail }) => { if (detail.canvas === canvas) report = detail })
    // Prime the retained backdrop before comparing pixels. Chrome can rasterize
    // the wall grid slightly differently on the first draw and on reuse.
    world.render(ctx, run, lightingForLevel(level), view, 0)
    // Keep the same pose and camera. The last position crosses one art-pixel boundary.
    const frames = []
    for (const [dx, dy] of [[0, 0], [.78, -.68], [-.8, .72], [1.3, 0]]) {
      run.player.x = 800 + dx; run.player.y = 920 + dy
      report = null
      const stats = withPresentedPose(run.player, pose, () => world.render(ctx, run, lightingForLevel(level), view, 0))
      if (renderer === '3d' && stats.renderer !== '3d' || renderer === 'webgl-software' && stats.backend !== 'webgl') throw Error('Unexpected fallback')
      if (run.player.x !== 800 + dx || run.player.y !== 920 + dy) throw Error('Snapping moved the simulation')
      // Inspect the shell above the ground, excluding the independent floor shadow.
      const pixels = ctx.getImageData(68, 44, 24, 32).data
      frames.push({ root: [report.body.e, report.body.f], origin: report.origin, pixels: [...pixels] })
    }
    world.dispose()
    return frames
  }, renderer)
  test.skip(!samples, 'WebGL2 unavailable')
  const [still, right, left, moved] = samples
  expect(right.origin).toEqual({ x: 800.78, y: 919.32 })
  expect(left.origin).toEqual({ x: 799.2, y: 920.72 })
  for (const frame of [still, right, left]) {
    expect(frame.root).toEqual([80, 80])
    expect(frame.pixels).toEqual(still.pixels)
  }
  expect(moved.root).toEqual([81, 80])
  expect(moved.pixels).not.toEqual(still.pixels)
})

for (const renderer of ['canvas', 'webgl-software', '3d']) test(`${renderer}: Concourse freight and its pusher move together at the room edge`, async ({ page }, info) => {
  await page.addInitScript(() => localStorage.setItem('jumping:debug-frames', '1'))
  await page.goto('/tests/fixtures/jumping/lighting-prototype.json?renderer=' + renderer)
  const samples = await page.evaluate(async ({ renderer, source }) => {
    const load = name => import('/src/games/jumping/' + name + '.ts')
    const { WorldRenderer } = await load('worldRenderer'), { LightingRenderer } = await load('lightingRender')
    const { lightingForLevel } = await load('lightingDefinition'), { blankTrial } = await load('level')
    const { createActiveRun, stepRun } = await import('/tests/helpers/jumping-active-run.mjs')
    const { NEUTRAL_INPUT } = await load('model'), { RenderBlend } = await load('renderBlend')
    const { presentedAthletePose } = await load('athletePose')
    // Mirror the current freight platform to the left end. At this speed a whole
    // pixel takes about 16 frames. Measure the artwork on the heavy base.
    const props = source.props.filter(b => b.kind === 'box').map(b => ({ ...b, x: source.width - b.x }))
    const level = { ...blankTrial(), width: source.width, height: source.height, floor: source.floor,
      platforms: source.platforms, props, entrance: { x: 270, y: 1740 } }
    const run = createActiveRun(level), blend = new RenderBlend(), left = { ...NEUTRAL_INPUT, move: -1 }
    for (let i = 0; i < 180; i++) stepRun(run, NEUTRAL_INPUT)
    // Include a complete weight transfer, with one foot planted and the other advancing.
    for (let i = 0; i < 246; i++) stepRun(run, left)
    const view = { x: -40, y: 1540, width: 220, height: 130, zoom: .5 }
    const canvas = document.body.appendChild(document.createElement('canvas'))
    canvas.width = view.width; canvas.height = view.height
    const ctx = canvas.getContext('2d', { willReadFrequently: true })
    const world = new WorldRenderer(new LightingRenderer(), canvas, renderer === 'canvas' ? 'off' : 'software')
    if (renderer === '3d' ? !world.world3d : renderer !== 'canvas' && !world.webgl) return null
    let report
    window.addEventListener('jumping-head', ({ detail }) => { if (detail.canvas === canvas) report = detail })
    const samples = [], lighting = lightingForLevel(level)
    for (let i = 0; i < 25; i++) {
      stepRun(run, left); stepRun(run, left)
      blend.draw(run, run, i * 2, i * 2 - .5, () => {
        report = null
        const stats = world.render(ctx, run, lighting, view, 1 / 60)
        if (renderer === '3d' && stats.renderer !== '3d' || renderer === 'webgl-software' && stats.backend !== 'webgl') throw Error('Unexpected fallback')
        const { body, head } = report, pose = presentedAthletePose(run.player)
        const screenX = point => body.e + body.a * point[0] + body.c * point[1]
        const feet = [pose.frontLeg, pose.backLeg].map(leg => leg.planted ? screenX(leg.end) : null)
        // The branded face's vertical ribs, clear of the robot and the other crates.
        const row = ctx.getImageData(91, 94, 18, 1).data
        samples.push({ x: run.props.find(b => b.branded).x, row: [...row].filter((_, j) => j % 4 === 0),
          head: screenX(head), feet, palmGap: screenX(pose.frontArm.end) - (run.props[1].x - view.x) * view.zoom })
      })
    }
    world.dispose()
    return samples
  }, { renderer, source: readBuiltinLevel('facility-concourse') })
  test.skip(!samples, 'WebGL2 unavailable')
  await page.locator('body > canvas').first().screenshot({ path: info.outputPath('freight.png') })
  const travel = (samples[0].x - samples.at(-1).x) / 2
  expect(travel).toBeGreaterThan(1)
  expect(travel).toBeLessThan(2)
  expect(new Set(samples.map(s => s.row.join(','))).size).toBeGreaterThan(4)
  expect(samples.some(s => s.feet.includes(null))).toBe(true)
  const gaps = samples.map(s => s.palmGap)
  expect(Math.max(...gaps) - Math.min(...gaps)).toBeLessThan(.05)
  for (let i = 1; i < samples.length; i++) {
    const a = samples[i - 1], b = samples[i]
    expect(b.head).toBeLessThan(a.head)
    // The contact flag switches on at touchdown while the drawn ankle is
    // still blending out of the swing. Check the foot planted throughout.
    const supports = [0, 1].filter(j => samples[Math.max(0, i - 2)].feet[j] !== null && a.feet[j] !== null && b.feet[j] !== null)
    expect(supports.length).toBeGreaterThan(0)
    for (const j of supports) expect(Math.abs(a.feet[j] - b.feet[j])).toBeLessThan(.01)
  }
})
