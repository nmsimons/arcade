import { expect, test } from '@playwright/test'

test('a sliding gate leaves the surface of the floor intact as it retracts', async ({ page }) => {
  await page.goto('/tests/fixtures/jumping/lighting-prototype.json')
  const result = await page.evaluate(async () => {
    const { WorldRenderer } = await import('/src/games/jumping/worldRenderer.ts')
    const { LightingRenderer } = await import('/src/games/jumping/lightingRender.ts')
    const { lightingForLevel } = await import('/src/games/jumping/lightingDefinition.ts')
    const { parseLevel } = await import('/src/games/jumping/level.ts')
    const { createActiveRun } = await import('/tests/helpers/jumping-active-run.mjs')
    const run = createActiveRun(parseLevel(await (await fetch('/levels/jumping/Return%20Address.jump-level.json')).json()))
    const gate = run.mechanisms.find(m => m.definition.id === 'hatch')
    const view = { x: 50, y: 930, width: 960, height: 320, zoom: 2 }
    const canvas = () => Object.assign(document.createElement('canvas'), { width: view.width, height: view.height })
    const c = document.body.appendChild(canvas()), probe = canvas().getContext('2d', { willReadFrequently: true })
    const renderer = new WorldRenderer(new LightingRenderer(), c, 'software')
    try {
      if (!renderer.world3d) return null
      function frame(fraction) {
        gate.x = gate.definition.x + fraction * gate.definition.w
        if (renderer.render(c.getContext('2d'), run, lightingForLevel(run.level), view, 0).renderer !== '3d') throw Error('3D fallback')
        probe.drawImage(c.nextElementSibling, 0, 0)
        // Across the top and front of the steel floor pocket, then the exposed hatch.
        return [540, 400].map(x => probe.getImageData(x, 184, 120, 60).data)
      }
      const closed = frame(0), half = frame(.5), open = frame(1)
      const changed = (a, b) => a.reduce((n, v, i) => n + Number(Math.abs(v - b[i]) > 1), 0)
      return { buried: [half, open].map(f => changed(closed[0], f[0])), visible: changed(half[1], open[1]) }
    } finally { renderer.dispose(); c.remove() }
  })
  test.skip(!result, 'WebGL 2 unavailable')
  expect(result.buried).toEqual([0, 0])
  expect(result.visible).toBeGreaterThan(100)
})

test('a crate side brightens gradually as it rolls up toward an overhead lamp', async ({ page }) => {
  // CI renders and reads back all 31 angles with software WebGL.
  test.setTimeout(120_000)
  await page.goto('/tests/fixtures/jumping/lighting-prototype.json')
  const values = await page.evaluate(async () => {
    const { WorldRenderer } = await import('/src/games/jumping/worldRenderer.ts')
    const { LightingRenderer } = await import('/src/games/jumping/lightingRender.ts')
    const { lightingForLevel } = await import('/src/games/jumping/lightingDefinition.ts')
    const { parseLevel, blankTrial } = await import('/src/games/jumping/level.ts')
    const { createActiveRun } = await import('/tests/helpers/jumping-active-run.mjs')
    const { propDepth } = await import('/src/games/jumping/world3d/props3d.ts')
    const { project } = await import('/src/games/jumping/world3d/space.ts')
    const run = createActiveRun(parseLevel({ ...blankTrial(), version: 2,
      props: [{ kind: 'box', x: 1040, y: 600, size: 120 }],
      lighting: { ambient: 0, nightMode: true, lights: [{ id: 'overhead', x: 1040, y: 180, direction: 90, spread: 100, power: 'always' }] } }))
    const view = { x: 405, y: 420, width: 1600, height: 440, zoom: 2 }
    const canvas = () => Object.assign(document.createElement('canvas'), { width: view.width, height: view.height })
    const c = document.body.appendChild(canvas()), probe = canvas().getContext('2d', { willReadFrequently: true })
    const renderer = new WorldRenderer(new LightingRenderer(), c, 'software')
    try {
      if (!renderer.world3d) return null
      const box = run.props[0], radius = box.size / 2, { front, depth } = propDepth(box), values = []
      for (let degrees = 0; degrees <= 90; degrees += 3) {
        box.angle = degrees * Math.PI / 180
        if (renderer.render(c.getContext('2d'), run, lightingForLevel(run.level), view, 0).renderer !== '3d') throw Error('3D fallback')
        probe.drawImage(c.nextElementSibling, 0, 0)
        // Follow the middle of the same face through the turn.
        const p = project(view, box.x - radius * Math.cos(box.angle), box.y - radius * (1 + Math.sin(box.angle)), front + depth / 2)
        values.push(probe.getImageData(p.x, p.y, 1, 1).data[0])
      }
      return values
    } finally { renderer.dispose(); c.remove() }
  })
  test.skip(!values, 'WebGL 2 unavailable')
  expect(values.at(-1) - values[0]).toBeGreaterThan(90)
  expect(Math.max(...values.slice(1).map((v, i) => Math.abs(v - values[i])))).toBeLessThan(24)
})

test('the soft ends of a crate shadow stay within its depth on the floor', async ({ page }) => {
  await page.goto('/tests/fixtures/jumping/lighting-prototype.json')
  const result = await page.evaluate(async () => {
    const { WorldRenderer } = await import('/src/games/jumping/worldRenderer.ts')
    const { LightingRenderer } = await import('/src/games/jumping/lightingRender.ts')
    const { lightingForLevel } = await import('/src/games/jumping/lightingDefinition.ts')
    const { parseLevel, blankTrial } = await import('/src/games/jumping/level.ts')
    const { createActiveRun } = await import('/tests/helpers/jumping-active-run.mjs')
    const { propDepth } = await import('/src/games/jumping/world3d/props3d.ts')
    const { project, STRIP_DEPTH } = await import('/src/games/jumping/world3d/space.ts')
    const run = createActiveRun(parseLevel({ ...blankTrial(), props: [{ kind: 'box', x: 900, y: 920, size: 70 }] }))
    const view = { x: 840, y: 838, width: 640, height: 380, zoom: 4, lightScale: .5 }
    const canvas = () => Object.assign(document.createElement('canvas'), { width: view.width, height: view.height })
    const c = document.body.appendChild(canvas()), probe = canvas().getContext('2d', { willReadFrequently: true })
    const renderer = new WorldRenderer(new LightingRenderer(), c, 'software')
    try {
      if (!renderer.world3d) return null
      const box = run.props[0], back = propDepth(box).front + STRIP_DEPTH
      // Look beyond the right face, across the sunlit floor and the tip of the shadow.
      const x = Math.ceil(project(view, box.x + box.size / 2, box.y, propDepth(box).front).x) + 5
      const y = Math.round(project(view, box.x, box.y, back).y)
      function frame() {
        if (renderer.render(c.getContext('2d'), run, lightingForLevel(run.level), view, 0).renderer !== '3d') throw Error('3D fallback')
        probe.drawImage(c.nextElementSibling, 0, 0)
        return [y - 7, y + 3].map(row => probe.getImageData(x, row, 160, 5).data)
      }
      const shadow = frame()
      const image = probe.canvas.toDataURL()
      run.props.length = 0
      const clear = frame()
      const darkened = shadow.map((pixels, i) => pixels.reduce((n, v, j) => n + Number(clear[i][j] - v > 3), 0))
      return { darkened, image }
    } finally { renderer.dispose(); c.remove() }
  })
  test.skip(!result, 'WebGL 2 unavailable')
  await test.info().attach('crate-shadow', { body: Buffer.from(result.image.split(',')[1], 'base64'), contentType: 'image/png' })
  expect(result.darkened[1]).toBeGreaterThan(100)
  expect(result.darkened[0]).toBe(0)
})
