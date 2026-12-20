import { test, expect } from './helpers/test.mjs'

test('tyre squeal follows skids on asphalt and stones follow loose road contact', async ({ page }) => {
  await page.route('**/tyre-sounds', (route) =>
    route.fulfill({ contentType: 'text/html', body: '<body></body>' }),
  )
  await page.goto('/tyre-sounds')
  const levels = await page.evaluate(async () => {
    const { tyreSounds } = await import('/src/games/chopperValley/tyreAudio.ts')
    const { initialFlight } = await import('/src/games/chopperValley/flight.ts')
    const { trackTyres } = await import('/src/games/chopperValley/tyreTracks.ts')
    const d = initialFlight().truck
    const rate = 24000
    const ctx = new OfflineAudioContext(2, 8 * rate, rate)
    const update = tyreSounds(ctx, ctx.destination)
    function drive(t, paved, slide, tread = 1, grass = 0, deck = false) {
      Object.assign(d, { speed: 15 * tread, paved, slide, grass, deck })
      trackTyres(d, t, 0)
      update(d, tread, t)
    }
    drive(0, true, 0)
    drive(1, true, 10)
    drive(2, true, 0)
    drive(3, false, 0, 0.25)
    drive(4, false, 0)
    drive(5, false, 10, 1, 1)
    drive(6, true, 10, 1, 0, true)
    drive(7, false, 0, 0)
    const data = (await ctx.startRendering()).getChannelData(0)
    // Measure after the fade at each transition has settled.
    return Array.from({ length: 8 }, (_, i) => {
      const samples = data.subarray((i + 0.4) * rate, (i + 1) * rate)
      return Math.sqrt(samples.reduce((sum, v) => sum + v * v, 0) / samples.length)
    })
  })
  const [straight, slide, grip, crawl, gravel, grass, bridge, stopped] = levels
  expect(Math.max(straight, grip, grass, bridge, stopped)).toBeLessThan(0.0001)
  expect(slide).toBeGreaterThan(0.005)
  expect(crawl).toBeGreaterThan(0.0001)
  expect(gravel).toBeGreaterThan(2 * crawl)
})
