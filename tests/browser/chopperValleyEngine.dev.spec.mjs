import { test, expect } from './helpers/test.mjs'

for (const missing of [false, true]) {
  test(`pickup plays the ${missing ? 'fallback motor' : 'recorded V8'} and quietens on exit`, async ({ page }) => {
    await page.route('**/pickup-sound', (route) =>
      route.fulfill({ contentType: 'text/html', body: '<body></body>' }),
    )
    if (missing) await page.route('**/v8.mp3*', (route) => route.fulfill({ status: 404 }))
    await page.goto('/pickup-sound')
    const mix = await page.evaluate(async () => {
      const { pickupEngine, loadV8, v8Loops } = await import('/src/games/chopperValley/v8.ts')
      const { motors } = await import('/src/games/chopperValley/motor.ts')
      const rate = 48000
      const ctx = new OfflineAudioContext(1, rate * 4, rate)
      const motor = motors(ctx)
      let fallback = false
      const rev = pickupEngine(ctx, ctx.destination, (output) => {
        fallback = true
        return motor(output)
      })
      const bank = await loadV8(ctx)
      if (bank && Object.values(v8Loops).some(([, end]) => end > bank.duration))
        throw new Error('V8 loop extends beyond the decoded recording')
      const d = { speed: 0, power: 0, gear: 1 }
      rev(d, true, 0)
      Object.assign(d, { speed: 27, power: 1, gear: 3 })
      for (let i = 60; i < 180; i++) {
        if (i === 120) d.power = 0
        rev(d, true, i / 60)
      }
      rev(d, false, 3)
      const data = (await ctx.startRendering()).getChannelData(0)
      const levels = Array.from({ length: 4 }, (_, i) => {
        const samples = data.subarray((i + 0.5) * rate, (i + 1) * rate)
        return Math.sqrt(samples.reduce((sum, v) => sum + v * v, 0) / samples.length)
      })
      return { fallback, levels, peak: data.reduce((v, n) => Math.max(v, Math.abs(n)), 0) }
    })
    expect(mix.fallback).toBe(missing)
    const [idle, pull, coast, out] = mix.levels
    expect(idle).toBeGreaterThan(0.005)
    expect(pull).toBeGreaterThan(idle)
    expect(coast).toBeLessThan(pull)
    expect(coast).toBeGreaterThan(0.005)
    expect(out).toBeLessThan(0.0001)
    expect(mix.peak).toBeLessThan(1)
  })
}
