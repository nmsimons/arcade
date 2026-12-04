import { writeFile } from 'node:fs/promises'
import { test, expect } from './helpers/test.mjs'
import { builtinLevelFile } from '../helpers/jumping-builtin-levels.mjs'

// Phase 1 of the WebGL renderer (docs/jumping-webgl-renderer.md): Full Tilt's backdrop and terrain drawn by
// WebGL from retained meshes look like Canvas's, within anti-aliasing, and the Canvas frame places them.
// Headless Chromium runs WebGL in software, which the layers accept only when asked ('software').
test('WebGL layers draw the backdrop and terrain as Canvas does, and report the camera', async ({ page }, info) => {
  await page.addInitScript(() => { try { localStorage.setItem('jumping:debug-frames', '1') } catch { /* Reports stay off. */ } })
  await page.goto('/lab/lighting-lab')
  await expect(page.locator('.lighting-lab-study')).toBeVisible()
  const result = await page.evaluate(async () => {
    const [{ LightingRenderer }, { createPreviewRun }, { parseLevel }] = await Promise.all([
      import('/src/games/jumping/lightingRender.ts'), import('/src/games/jumping/challenge.ts'), import('/src/games/jumping/level.ts'),
    ])
    const level = parseLevel(await (await fetch('/levels/jumping/fulltilt.jump-level.json')).json())
    const run = createPreviewRun(level), definition = { nightMode: false, ambient: 0, lights: [] }
    // The opening hills: moss on earth, a chalk overhang, the steel wall and the panelled backdrop.
    // On whole canvas pixels, as the play camera always is (UntitledJumpingGame.tsx): artwork snapped to the pixel
    // grid (pixelGrid.ts) lands on the same pixels whether drawn live or retained in a layer.
    const onGrid = (value, zoom) => Math.round(value * zoom) / zoom
    const view = { x: onGrid(40.25, .7), y: onGrid(level.height - 820.5, .7), zoom: .7, width: 900, height: 560 }
    const draw = renderer => {
      const canvas = document.createElement('canvas'); canvas.width = view.width; canvas.height = view.height
      const ctx = canvas.getContext('2d', { willReadFrequently: true })
      const walls = []
      const listener = ({ detail }) => { if (detail.canvas === canvas) walls.push(detail.transform) }
      window.addEventListener('jumping-wall', listener)
      try { renderer.render(ctx, run, definition, view, 0); renderer.render(ctx, run, definition, view, 0) }
      finally { window.removeEventListener('jumping-wall', listener) }
      return { pixels: ctx.getImageData(0, 0, view.width, view.height).data, wall: walls.at(-1), url: canvas.toDataURL() }
    }
    const canvas = new LightingRenderer({ backend: 'canvas' }), webgl = new LightingRenderer({ backend: 'canvas', webglLayers: 'software' })
    try {
      const a = draw(canvas), b = draw(webgl)
      let total = 0, over16 = 0, worst = 0
      for (let i = 0; i < a.pixels.length; i++) { const d = Math.abs(a.pixels[i] - b.pixels[i]); total += d; if (d > 16) over16++; worst = Math.max(worst, d) }
      // A missing or misplaced object differs over a whole region, not along edges: compare 20-pixel blocks' averages.
      let block = 0
      for (let by = 0; by + 20 <= view.height; by += 20) for (let bx = 0; bx + 20 <= view.width; bx += 20) {
        let sum = 0
        for (let y = by; y < by + 20; y++) for (let x = bx; x < bx + 20; x++) for (let k = 0; k < 3; k++) {
          const i = (y * view.width + x) * 4 + k; sum += a.pixels[i] - b.pixels[i]
        }
        block = Math.max(block, Math.abs(sum) / (20 * 20 * 3))
      }
      const camera = t => t && [t.a, t.d, t.e, t.f].map(v => +v.toFixed(4))
      // The difference, eight times as strong, for review.
      const diff = document.createElement('canvas'); diff.width = view.width; diff.height = view.height
      const image = diff.getContext('2d').createImageData(view.width, view.height)
      for (let i = 0; i < a.pixels.length; i += 4) { for (let k = 0; k < 3; k++) image.data[i + k] = Math.min(255, 8 * Math.abs(a.pixels[i + k] - b.pixels[i + k])); image.data[i + 3] = 255 }
      diff.getContext('2d').putImageData(image, 0, 0)
      return { stats: webgl.worldLayerStats, mean: total / a.pixels.length, over16: over16 / a.pixels.length, worst, block,
        walls: [camera(a.wall), camera(b.wall)], images: [a.url, b.url, diff.toDataURL()] }
    } finally { canvas.dispose(); webgl.dispose() }
  })
  for (const [k, name] of ['canvas', 'webgl', 'diff8x'].entries()) await writeFile(info.outputPath(`${name}.png`), Buffer.from(result.images[k].split(',')[1], 'base64'))
  delete result.images
  await info.attach('comparison', { body: JSON.stringify(result, null, 1), contentType: 'application/json' })
  expect(result.stats).toMatchObject({ backdrop: 'webgl', terrain: 'webgl' })
  expect(result.mean).toBeLessThan(.5)
  expect(result.over16).toBeLessThan(.003)
  expect(result.block).toBeLessThan(2)
  // The WebGL backdrop reports the same camera Canvas's wall does.
  expect(result.walls[1]).toEqual(result.walls[0])
  expect(result.walls[0]).toEqual([.7, .7, -28, expect.any(Number)])
})

// The whole frame drawn by WebGL on its own canvas, exposure included: daylight levels with coins, ropes,
// ladders, wall text, displays and water; lamps by day (Tower) and at night, with their beams and glow
// (escapade); a cave's regions at night (Exit I); a landscape's sky (Exit II); and a message screen's glowing
// lettering beside Orientation's charging pod, which once sent the whole frame to Canvas. Edges anti-alias
// differently; whole objects may not.
// The finale levels go by their durable ids (tests/helpers/jumping-builtin-levels.mjs), since their files were renamed.
const frames = [...['fulltilt', 'Quarantine II', 'scaffold4', 'buoyancy', 'Tower', 'escapade', 'Orientation'].map(name => [name, `${name}.jump-level.json`]),
  ['Exit I', builtinLevelFile('13b9b9d7-7937-4989-bc03-21238e7e58f2')], ['Exit II', builtinLevelFile('b42dcd81-427a-4c2b-9c9b-a231874bef5b')]]
for (const [title, file] of frames) test(`the WebGL frame draws ${title} as Canvas does`, async ({ page }, info) => {
  await page.goto('/lab/lighting-lab')
  await expect(page.locator('.lighting-lab-study')).toBeVisible()
  const result = await page.evaluate(async name => {
    const [{ LightingRenderer }, { WebGLWorldFrame }, { createPreviewRun }, { parseLevel }, { lightingForLevel }] = await Promise.all([
      import('/src/games/jumping/lightingRender.ts'), import('/src/games/jumping/worldFrame.ts'), import('/src/games/jumping/challenge.ts'),
      import('/src/games/jumping/level.ts'), import('/src/games/jumping/lightingDefinition.ts')])
    await document.fonts.ready
    const level = parseLevel(await (await fetch(`/levels/jumping/${encodeURIComponent(name)}`)).json()), run = createPreviewRun(level), definition = lightingForLevel(level)
    // On whole canvas pixels, as the play camera always is (UntitledJumpingGame.tsx), so pixel-snapped artwork
    // (pixelGrid.ts) lands alike whether a layer retained it or the frame drew it live.
    const onGrid = value => Math.round(value * 1.5789) / 1.5789
    const width = 960, height = 600, view = { x: onGrid(run.player.x - 299.63), y: onGrid(run.player.y - 259.39), width, height, zoom: 1.5789 }
    const canvas = document.createElement('canvas'); canvas.width = width; canvas.height = height
    const ctx = canvas.getContext('2d', { willReadFrequently: true })
    const reference = new LightingRenderer({ backend: 'canvas' }), lighting = new LightingRenderer({ backend: 'canvas' })
    const glCanvas = document.createElement('canvas'), frame = new WebGLWorldFrame(glCanvas, true)
    try {
      reference.render(ctx, run, definition, view, 0); reference.render(ctx, run, definition, view, 0)
      const a = ctx.getImageData(0, 0, width, height).data
      const advanced = lighting.advance(definition, run, 0), night = advanced.lighting.nightMode ?? false
      const covered = WebGLWorldFrame.covers(run, false)
      const stats = frame.render(run, view, advanced.lighting, lighting.casters(run, night), advanced.sources)
      if (!stats) return { covered, declined: frame.declined }
      // Read the frame before it is presented.
      ctx.clearRect(0, 0, width, height); ctx.drawImage(glCanvas, 0, 0)
      const b = ctx.getImageData(0, 0, width, height).data
      let total = 0, block = 0
      for (let i = 0; i < a.length; i += 4) for (let k = 0; k < 3; k++) total += Math.abs(a[i + k] - b[i + k])
      for (let by = 0; by + 20 <= height; by += 20) for (let bx = 0; bx + 20 <= width; bx += 20) {
        let sum = 0
        for (let y = by; y < by + 20; y++) for (let x = bx; x < bx + 20; x++) for (let k = 0; k < 3; k++) { const i = (y * width + x) * 4 + k; sum += a[i] - b[i] }
        block = Math.max(block, Math.abs(sum) / 1200)
      }
      return { covered, mean: total / (a.length * .75), block, ops: stats.ops, lights: stats.lights, image: glCanvas.toDataURL() }
    } finally { reference.dispose(); lighting.dispose(); frame.dispose() }
  }, file)
  if (result.image) await writeFile(info.outputPath('webgl.png'), Buffer.from(result.image.split(',')[1], 'base64'))
  delete result.image
  await info.attach('comparison', { body: JSON.stringify(result, null, 1), contentType: 'application/json' })
  expect(result.covered).toBe(true)
  expect(result.declined).toBeUndefined()
  expect(result.mean).toBeLessThan(2)
  expect(result.block).toBeLessThan(4)
})

test('the world renderer gives WebGL every frame of play, by day and by night, and the studio to Canvas, advancing lighting once a frame', async ({ page }) => {
  await page.goto('/lab/lighting-lab')
  await expect(page.locator('.lighting-lab-study')).toBeVisible()
  const result = await page.evaluate(async () => {
    const [{ LightingRenderer }, { WorldRenderer }, { createPreviewRun }, { parseLevel }, { lightingForLevel }] = await Promise.all([
      import('/src/games/jumping/lightingRender.ts'), import('/src/games/jumping/worldRenderer.ts'), import('/src/games/jumping/challenge.ts'),
      import('/src/games/jumping/level.ts'), import('/src/games/jumping/lightingDefinition.ts')])
    const load = async name => parseLevel(await (await fetch(`/levels/jumping/${name}.jump-level.json`)).json())
    const host = document.body.appendChild(document.createElement('div'))
    const canvas = host.appendChild(document.createElement('canvas')); canvas.width = 320; canvas.height = 200
    const lighting = new LightingRenderer({ backend: 'canvas' })
    const renderer = new WorldRenderer(lighting, canvas, 'software'), ctx = canvas.getContext('2d')
    // WebGL's canvas goes right after Canvas's, once WebGL starts.
    const glCanvas = canvas.nextElementSibling, placed = glCanvas?.className
    const frame = (level, editor = false) => {
      const run = createPreviewRun(level)
      const stats = renderer.render(ctx, run, lightingForLevel(level), { x: run.player.x - 100, y: run.player.y - 100, zoom: .8, width: 320, height: 200 }, 1 / 60, editor)
      return { backend: stats.backend, shown: glCanvas.style.visibility }
    }
    let advanced = 0
    const advance = lighting.advance.bind(lighting)
    lighting.advance = (...args) => { advanced++; return advance(...args) }
    try {
      const day = frame(await load('fulltilt')), night = frame(await load('escapade')), studio = frame(await load('fulltilt'), true)
      renderer.dispose()
      return { placed, day, night, studio, advanced, left: host.childElementCount }
    } finally { renderer.dispose(); lighting.dispose(); host.remove() }
  })
  expect(result.placed).toBe('jumping-webgl-canvas')
  expect(result.left).toBe(1)
  expect(result.day).toEqual({ backend: 'webgl', shown: 'visible' })
  expect(result.night).toEqual({ backend: 'webgl', shown: 'visible' })
  expect(result.studio).toEqual({ backend: expect.stringMatching(/canvas|gpu/), shown: 'hidden' })
  expect(result.advanced).toBe(3)
})

// The game sizes its canvas by `drawsWebGL`: play goes to WebGL (at the screen's density), the studio and a level
// whose frames WebGL turned down to Canvas (within its lighting budget). A frame Canvas must draw beyond that budget is
// drawn at a whole fraction of the size and scaled up, rather than refused.
test('the world renderer says which frames WebGL draws, and Canvas draws one too large for its budget scaled up', async ({ page }) => {
  await page.goto('/lab/lighting-lab')
  await expect(page.locator('.lighting-lab-study')).toBeVisible()
  const result = await page.evaluate(async () => {
    const [{ LightingRenderer }, { WorldRenderer }, { createPreviewRun }, { parseLevel }, { lightingForLevel }] = await Promise.all([
      import('/src/games/jumping/lightingRender.ts'), import('/src/games/jumping/worldRenderer.ts'), import('/src/games/jumping/challenge.ts'),
      import('/src/games/jumping/level.ts'), import('/src/games/jumping/lightingDefinition.ts')])
    const level = parseLevel(await (await fetch('/levels/jumping/fulltilt.jump-level.json')).json()), run = createPreviewRun(level)
    const host = document.body.appendChild(document.createElement('div'))
    const canvas = host.appendChild(document.createElement('canvas')); canvas.width = 2400; canvas.height = 1500
    const lighting = new LightingRenderer({ backend: 'canvas' }), renderer = new WorldRenderer(lighting, canvas, 'software')
    const ctx = canvas.getContext('2d', { willReadFrequently: true })
    try {
      const play = renderer.drawsWebGL(run), studio = renderer.drawsWebGL(run, true), none = renderer.drawsWebGL(null)
      const stats = renderer.render(ctx, run, lightingForLevel(level), { x: run.player.x - 600, y: run.player.y - 400, zoom: 2, width: 2400, height: 1500 }, 0, true)
      const pixels = ctx.getImageData(0, 0, 2400, 1500).data
      let opaque = 0
      for (let i = 3; i < pixels.length; i += 4) if (pixels[i] === 255) opaque++
      return { play, studio, none, backend: stats.backend, covered: opaque / (pixels.length / 4) }
    } finally { renderer.dispose(); lighting.dispose(); host.remove() }
  })
  expect(result).toEqual({ play: true, studio: false, none: false, backend: expect.stringMatching(/canvas|gpu/), covered: 1 })
})

// The default: WebGL wherever the GPU runs it. A software driver, such as this headless browser's SwiftShader
// usually is, leaves every frame to Canvas and adds no second canvas.
test('the default draws with WebGL only on a GPU, and ?renderer=canvas turns it off', async ({ page }) => {
  await page.goto('/lab/lighting-lab')
  await expect(page.locator('.lighting-lab-study')).toBeVisible()
  const result = await page.evaluate(async () => {
    const [{ LightingRenderer }, { WorldRenderer, worldRendererSetting }, { softwareRenderer }] = await Promise.all([
      import('/src/games/jumping/lightingRender.ts'), import('/src/games/jumping/worldRenderer.ts'), import('/src/games/jumping/webgl/glFrame.ts')])
    const probe = document.createElement('canvas').getContext('webgl2'), software = !probe || softwareRenderer(probe)
    const settings = {}
    for (const search of ['', '?renderer=canvas', '?renderer=webgl', '?renderer=webgl-software']) {
      history.replaceState(null, '', `/lab/lighting-lab${search}`); settings[search || 'default'] = worldRendererSetting()
    }
    history.replaceState(null, '', '/lab/lighting-lab')
    const host = document.body.appendChild(document.createElement('div')), canvas = host.appendChild(document.createElement('canvas'))
    const lighting = new LightingRenderer({ backend: 'canvas' }), renderer = new WorldRenderer(lighting, canvas, 'hardware')
    try { return { software, settings, webgl: !!renderer.webgl, canvases: host.childElementCount } }
    finally { renderer.dispose(); lighting.dispose(); host.remove() }
  })
  expect(result.settings).toEqual({ default: 'hardware', '?renderer=canvas': 'off', '?renderer=webgl': 'hardware', '?renderer=webgl-software': 'software' })
  expect(result.webgl).toBe(!result.software)
  expect(result.canvases).toBe(result.software ? 1 : 2)
})

test('levels the layers do not cover yet stay entirely on Canvas', async ({ page }) => {
  await page.goto('/lab/lighting-lab')
  await expect(page.locator('.lighting-lab-study')).toBeVisible()
  const result = await page.evaluate(async caveFile => {
    const [{ LightingRenderer }, { createPreviewRun }, { parseLevel }] = await Promise.all([
      import('/src/games/jumping/lightingRender.ts'), import('/src/games/jumping/challenge.ts'), import('/src/games/jumping/level.ts'),
    ])
    // Exit I's (once Spelunk's) cave environment is for a later phase.
    const level = parseLevel(await (await fetch(`/levels/jumping/${encodeURIComponent(caveFile)}`)).json())
    const canvas = document.createElement('canvas'); canvas.width = 320; canvas.height = 200
    const renderer = new LightingRenderer({ backend: 'canvas', webglLayers: 'software' })
    try {
      renderer.render(canvas.getContext('2d'), createPreviewRun(level), { nightMode: false, ambient: 0, lights: [] }, { x: 0, y: 0, zoom: .5, width: 320, height: 200 }, 0)
      return renderer.worldLayerStats ?? null
    } finally { renderer.dispose() }
  }, builtinLevelFile('13b9b9d7-7937-4989-bc03-21238e7e58f2'))
  expect(result).toBeNull()
})

// A frame larger than the lighting budget draws its light field smaller and reads it back smoothly
// (lightingBudget.ts `lightFieldScale`): the art keeps full detail, and the light matches a full-size field but for
// slightly softer light and shadow edges. Lamps at night (escapade) and a cave's regions (Exit I).
for (const [title, file, lamps] of [['escapade', 'escapade.jump-level.json', true], ['Exit I', builtinLevelFile('13b9b9d7-7937-4989-bc03-21238e7e58f2'), false]])
  test(`a large WebGL frame of ${title} lights through a smaller field as through a full-size one`, async ({ page }) => {
    await page.goto('/lab/lighting-lab')
    await expect(page.locator('.lighting-lab-study')).toBeVisible()
    const result = await page.evaluate(async name => {
      const [{ LightingRenderer }, { WebGLWorldFrame }, { createPreviewRun }, { parseLevel }, { lightingForLevel }, { lightFieldScale }] = await Promise.all([
        import('/src/games/jumping/lightingRender.ts'), import('/src/games/jumping/worldFrame.ts'), import('/src/games/jumping/challenge.ts'),
        import('/src/games/jumping/level.ts'), import('/src/games/jumping/lightingDefinition.ts'), import('/src/games/jumping/lightingBudget.ts')])
      await document.fonts.ready
      const level = parseLevel(await (await fetch(`/levels/jumping/${encodeURIComponent(name)}`)).json()), run = createPreviewRun(level), definition = lightingForLevel(level)
      const zoom = 2.5, width = 2400, height = 1500
      const view = { x: Math.round((run.player.x - 480) * zoom) / zoom, y: Math.round((run.player.y - 400) * zoom) / zoom, width, height, zoom }
      const lighting = new LightingRenderer({ backend: 'canvas' }), glCanvas = document.createElement('canvas'), frame = new WebGLWorldFrame(glCanvas, true)
      const canvas = document.createElement('canvas'); canvas.width = width; canvas.height = height
      const ctx = canvas.getContext('2d', { willReadFrequently: true })
      const draw = lightScale => {
        const advanced = lighting.advance(definition, run, 0), night = advanced.lighting.nightMode ?? false
        const stats = frame.render(run, { ...view, lightScale }, advanced.lighting, lighting.casters(run, night), advanced.sources)
        if (!stats) return null
        ctx.clearRect(0, 0, width, height); ctx.drawImage(glCanvas, 0, 0)
        return { pixels: ctx.getImageData(0, 0, width, height).data, bytes: stats.bufferBytes, lights: stats.lights }
      }
      try {
        const scale = lightFieldScale(width, height), full = draw(1), small = draw(scale)
        if (!full || !small) return { declined: frame.declined }
        const a = full.pixels, b = small.pixels
        let total = 0, block = 0
        for (let i = 0; i < a.length; i += 4) for (let k = 0; k < 3; k++) total += Math.abs(a[i + k] - b[i + k])
        for (let by = 0; by + 20 <= height; by += 20) for (let bx = 0; bx + 20 <= width; bx += 20) {
          let sum = 0
          for (let y = by; y < by + 20; y++) for (let x = bx; x < bx + 20; x++) for (let k = 0; k < 3; k++) { const i = (y * width + x) * 4 + k; sum += a[i] - b[i] }
          block = Math.max(block, Math.abs(sum) / 1200)
        }
        return { scale, mean: total / (a.length * .75), block, lights: small.lights, saved: full.bytes - small.bytes }
      } finally { lighting.dispose(); frame.dispose() }
    }, file)
    expect(result.declined).toBeUndefined()
    expect(result.scale).toBeLessThan(.8)
    if (lamps) expect(result.lights).toBeGreaterThan(0)
    expect(result.saved).toBeGreaterThan(0)
    expect(result.mean).toBeLessThan(.5)
    expect(result.block).toBeLessThan(2)
  })
