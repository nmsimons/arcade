import { test, expect } from './helpers/test.mjs'

test('pulling pitch at idle slows the blade beats under a low RPM horn', async ({ page }) => {
  await page.route('**/idle-sound', route => route.fulfill({ contentType: 'text/html', body: '<body></body>' }))
  await page.goto('/idle-sound')
  const mix = await page.evaluate(async () => {
    const { flightMix } = await import('/src/games/chopperValley/audio.ts')
    const { initialFlight, neutral, step } = await import('/src/games/chopperValley/flight.ts')
    const f = initialFlight(undefined, 0, true)
    for (let i = 0; i < 205; i++) step(f, { ...neutral(), power: i < 90 })
    const rate = 48000
    const ctx = new OfflineAudioContext(1, rate * 9, rate)
    const update = flightMix(ctx)
    let slow = 0
    for (let i = 0; i < 9 * 60; i++) {
      const t = i / 60
      step(f, { ...neutral(), collectiveTarget: t >= 1.5 && t < 6 ? 1 : 0 })
      update(f, t < 4.5 || t >= 5, t)
      if (t === 4) slow = f.rpm
    }
    const data = (await ctx.startRendering()).getChannelData(0)
    // Measure the actual horn and the second harmonic of four blade
    // passes per revolution, independent of the turbine and ambient noise.
    function level(start, hz, seconds = 1) {
      let a = 0, b = 0
      const n = Math.round(rate * seconds)
      for (let i = 0; i < n; i++) {
        const phase = 2 * Math.PI * hz * i / rate
        const sample = data[Math.round(start * rate) + i]
        a += sample * Math.cos(phase)
        b += sample * Math.sin(phase)
      }
      return 2 * Math.hypot(a, b) / n
    }
    const blades = rpm => 8 * 35 * rpm / (2 * Math.PI)
    return {
      beats: [0.4, 3.4, 7.9].map(t => [level(t, blades(0.52)), level(t, blades(slow))]),
      horn: [0.5, 3.5, 4.7, 5.3, 6.2].map(t => level(t, 690, 0.25)),
      peak: data.reduce((v, n) => Math.max(v, Math.abs(n)), 0),
    }
  })
  const [before, loaded, after] = mix.beats
  for (const [idle, slow] of [before, after]) expect(idle).toBeGreaterThan(2 * slow)
  expect(loaded[1]).toBeGreaterThan(2 * loaded[0])
  const [quiet, horn, muted, resumed, released] = mix.horn
  expect(Math.max(quiet, muted, released)).toBeLessThan(0.003)
  expect(Math.min(horn, resumed)).toBeGreaterThan(0.01)
  expect(mix.peak).toBeLessThan(1)
})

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
      const { pickup } = await import('/src/games/chopperValley/pickup.ts')
      const d = pickup()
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
