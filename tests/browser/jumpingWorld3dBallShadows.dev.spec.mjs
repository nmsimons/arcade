import { test, expect } from '@playwright/test'

test('a ball casts a curved, flat-edged shadow on only part of the next ball', async ({ page }) => {
  test.setTimeout(90_000)
  await page.goto('/lab/lighting-lab')
  await expect(page.locator('.lighting-lab-study')).toBeVisible()
  const result = await page.evaluate(async () => {
    const [{ LightingRenderer }, { WorldRenderer }, { createRun }, { parseLevel }, { lightingForLevel }, { switchCastOnThings }] = await Promise.all([
      import('/src/games/jumping/lightingRender.ts'), import('/src/games/jumping/worldRenderer.ts'), import('/src/games/jumping/challenge.ts'),
      import('/src/games/jumping/level.ts'), import('/src/games/jumping/lightingDefinition.ts'), import('/src/games/jumping/world3d/compare.ts')])
    const view = { x: 620, y: 745, width: 720, height: 450, zoom: 2 }
    const host = document.body.appendChild(document.createElement('div'))
    const canvas = host.appendChild(document.createElement('canvas'))
    canvas.width = view.width; canvas.height = view.height
    const ctx = canvas.getContext('2d'), lighting = new LightingRenderer({ backend: 'canvas' }), renderer = new WorldRenderer(lighting, canvas, 'software')
    const probe = document.createElement('canvas').getContext('2d', { willReadFrequently: true })
    probe.canvas.width = view.width; probe.canvas.height = view.height
    function measure(nightMode) {
      const level = parseLevel({
        version: 2, id: 'two-balls', name: 'Two balls', width: 1600, height: 1000, floor: 1000,
        entrance: { x: 100, y: 1000 }, goal: { x: 1550, y: 1000 }, platforms: [], checkpoints: [], climbables: { ropes: [], ladders: [] },
        props: [{ kind: 'ball', x: 800, y: 940, size: 100 }, { kind: 'ball', x: nightMode ? 770 : 724, y: 838, size: 90 }],
        mechanisms: [], timers: [], texts: [], pickups: [], robots: [], triggers: [], times: { a: 10, b: 20, c: 40, d: 60 },
        lighting: { nightMode, ambient: 0, lights: nightMode ? [{ id: 'lamp', x: 770, y: 250, direction: 90, intensity: 100, spread: 60, power: 'always' }] : [] },
      })
      const run = createRun(level)
      function frame() {
        const stats = renderer.render(ctx, run, lightingForLevel(level), view, 1 / 60)
        if ((stats?.renderer ?? stats?.backend) !== '3d') throw Error('Expected a 3D frame')
        probe.drawImage(canvas.nextElementSibling, 0, 0)
        return probe.getImageData(0, 0, view.width, view.height).data
      }
      const on = frame()
      switchCastOnThings()
      try {
        const off = frame()
        const drop = (x, y) => {
          const index = (y * view.width + x) * 4 + 1
          return off[index] - on[index]
        }
        // The lower sphere is centred near (360, 290). The overhead lamp shades
        // the top but misses the part bulging toward the camera at the same x.
        return { left: drop(300, 260), right: drop(405, 260), top: drop(355, 211), front: drop(355, 290),
          across: Array.from({ length: 60 }, (_, i) => drop(290 + i, 290)) }
      } finally { switchCastOnThings() }
    }
    try { return renderer.world3d ? { lamp: measure(true), sun: measure(false) } : null }
    finally { renderer.dispose(); lighting.dispose(); host.remove() }
  })
  test.skip(!result, 'WebGL 2 unavailable')
  for (const light of [result.lamp, result.sun]) {
    expect(light.left).toBeGreaterThan(5)
    expect(Math.abs(light.right)).toBeLessThan(2)
  }
  expect(result.lamp.top).toBeGreaterThan(20)
  expect(Math.abs(result.lamp.front)).toBeLessThan(2)
  // A horizontal cut across one colour band has a single crisp shadow edge.
  expect(result.lamp.across.filter(d => d > 2 && d < result.lamp.across[0] - 2).length).toBeLessThanOrEqual(2)
})
