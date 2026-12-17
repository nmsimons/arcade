import { test, expect } from './helpers/test.mjs'

test('the Web Audio mix places distant fire, limits volleys and fades moving sounds on pause', async ({ page }) => {
  await page.goto('/urban-fire')
  const mix = await page.evaluate(async () => {
    const { ArmorSoundSystem } = await import('/src/games/urbanFire/sound.ts')
    const rate = 48000
    const ctx = new OfflineAudioContext(2, rate * 3, rate)
    const original = window.AudioContext
    window.AudioContext = class {
      constructor() {
        return ctx
      }
    }
    try {
      const audio = new ArmorSoundSystem()
      audio.init()
      const listener = { x: 0, y: 0 }
      audio.play('tankShoot', { x: 355, y: 0 }, listener)
      const change = ctx.suspend(1)
      const pause = ctx.suspend(2)
      const rendered = ctx.startRendering()
      await change
      audio.startEngine()
      audio.setEngineSpeed(100, 1, 0.15)
      audio.surroundings(listener, [{ state: 'active', pos: { x: -200, y: 40 } }], true)
      for (let i = 0; i < 18; i++) audio.play('explosion')
      const voices = audio.shots.size
      await ctx.resume()
      await pause
      audio.stopEngine()
      await ctx.resume()
      const output = await rendered
      const rms = (channel, a, b) => {
        const slice = output.getChannelData(channel).subarray(rate * a, rate * b)
        return Math.sqrt(slice.reduce((sum, v) => sum + v * v, 0) / slice.length)
      }
      return { left: rms(0, 0, 0.8), right: rms(1, 0, 0.8), live: rms(0, 1.5, 1.95), quiet: rms(0, 2.5, 3), voices }
    } finally {
      window.AudioContext = original
    }
  })
  expect(mix.right).toBeGreaterThan(0.005)
  expect(mix.right).toBeGreaterThan(mix.left * 4)
  expect(mix.live).toBeGreaterThan(0.01)
  expect(mix.quiet).toBeLessThan(0.00001)
  expect(mix.voices).toBeLessThanOrEqual(16)
})
