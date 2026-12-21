import { test, expect } from './helpers/test.mjs'
import { advanceFlight, installFlightClock, pauseFlight } from './helpers/chopperValley.mjs'

const slot = 'chopper-valley:blackwood:day:1'
async function practise(page, name) {
  await installFlightClock(page)
  await page.addInitScript((slot) => {
    window.pad = {
      index: 0,
      id: 'Blackwood',
      connected: true,
      mapping: 'standard',
      axes: [0, 0, 0, 0],
      buttons: Array.from({ length: 17 }, () => ({ value: 0, pressed: false })),
    }
    Object.defineProperty(navigator, 'getGamepads', { value: () => [window.pad] })
    localStorage.setItem(slot, 'the regular save')
  }, slot)
  await page.goto('/chopper-valley/blackwood?practice=' + name)
  const hud = page.locator('canvas[data-day]')
  await expect(hud).toHaveAttribute('data-pilot', 'walking', { timeout: 15000 })
  await pauseFlight(page)
  const advance = (ms) => advanceFlight(page, ms)
  await advance(370)
  const stick = async (x, y, ms, button = -1) => {
    await page.evaluate(
      ([x, y, button]) => {
        window.pad.axes = [x, y, 0, 0]
        for (const [index, b] of window.pad.buttons.entries()) {
          b.pressed = index === button
          b.value = Number(b.pressed)
        }
      },
      [x, y, button],
    )
    await advance(ms)
  }
  return { stick, hud, read: () => hud.evaluate((canvas) => ({ ...canvas.dataset })) }
}

test('RT whistles while A still jumps in the search area and the main save stays untouched', async ({
  page,
}) => {
  const { stick, hud } = await practise(page, 'forest')
  await expect(hud).toHaveAttribute('data-day', '5')
  await stick(0.63, -0.57, 1408)
  await stick(0, 0, 481)
  await expect(page.locator('.chopper-valley-tip')).toContainText('Whistle')
  await stick(0, 0, 210, 7)
  await expect(page.locator('.valley-task')).toContainText('Listening')
  await stick(0, 0, 1250)
  await expect(page.locator('.valley-task')).toContainText('northeast')
  await stick(0, 0, 160, 0)
  await expect(hud).toHaveAttribute('data-motion', 'air')
  await stick(0, 0, 7050)
  expect(await page.evaluate((k) => localStorage.getItem(k), slot)).toBe('the regular save')
})

test('two quieter whistles come from Lou’s side after the pilot stops calling', async ({ page }) => {
  await page.route('**/forest-sound', (route) =>
    route.fulfill({ contentType: 'text/html', body: '<body></body>' }),
  )
  await page.goto('/forest-sound')
  const calls = await page.evaluate(async () => {
    const { flightMix } = await import('/src/games/chopperValley/audio.ts')
    const { practiceSession } = await import('/src/games/chopperValley/autosave.ts')
    const { neutral } = await import('/src/games/chopperValley/flight.ts')
    const { stand } = await import('/src/games/chopperValley/footwork.ts')
    const { lastSeen } = await import('/src/games/chopperValley/rescue.ts')
    async function listen(yaw) {
      const session = practiceSession('forest')
      const f = session.flight
      Object.assign(f.pilot, lastSeen, { yaw })
      stand(f.pilot)
      const rate = 24000
      const ctx = new OfflineAudioContext(2, rate * 3, rate)
      const mix = flightMix(ctx)
      for (let i = 0; i < 180; i++) {
        session.tick({ ...neutral(), whistle: i === 20 }, 0)
        mix(f, true, i / 60)
      }
      const buffer = await ctx.startRendering()
      const rms = (channel, t) => {
        const samples = buffer.getChannelData(channel).subarray(t * rate, (t + 0.085) * rate)
        return Math.sqrt(samples.reduce((s, x) => s + x * x, 0) / samples.length)
      }
      return [0.48, 0.97, 1.36, 1.539, 1.73, 2.23].map((t) => [rms(0, t), rms(1, t)])
    }
    return [await listen(-Math.PI / 2), await listen(Math.PI / 2)]
  })
  for (const [side, [own, wait, first, gap, second, quiet]] of calls.entries()) {
    expect(own[0]).toBeGreaterThan(0.01)
    expect(Math.abs(own[0] - own[1])).toBeLessThan(0.001)
    expect(Math.max(...wait, ...gap, ...quiet)).toBeLessThan(0.001)
    for (const reply of [first, second]) {
      expect(reply[1 - side]).toBeGreaterThan(0.002)
      expect(reply[1 - side]).toBeGreaterThan(2 * reply[side])
      expect(reply[1 - side]).toBeLessThan(own[0])
    }
  }
})

test('the cliff call is playable with the ordinary jump, holds, contextual A and stick brake', async ({
  page,
}) => {
  const { stick, hud, read } = await practise(page, 'cliff')
  await expect(hud).toHaveAttribute('data-day', '10')
  await stick(0, -0.78, 1140)
  await stick(0, 0, 400)
  await stick(-0.67, 0, 678)
  await stick(0, 0, 250)
  expect(Math.abs(Number((await read()).pilotX) - 990)).toBeLessThan(1)
  await stick(0, -0.78, 878, 0)
  await stick(0, -0.98, 5290)
  await stick(0, 0, 1240)
  await expect(hud).toHaveAttribute('data-motion', 'ground')
  expect(Number((await read()).pilotZ)).toBeCloseTo(17, 1)
  await expect(page.locator('.chopper-valley-tip')).toContainText('Rig ropes')
  await stick(0, 0, 139, 0)
  await stick(0, 0, 3600)
  await expect(hud).toHaveAttribute('data-motion', 'abseil')
  await stick(0, 0.8, 1400)
  await stick(0, 0, 410)
  const height = Number((await read()).pilotZ)
  expect(height).toBeGreaterThan(6)
  expect(height).toBeLessThan(13)
  await stick(0, 0, 1000)
  expect(Number((await read()).pilotZ)).toBeCloseTo(height, 1)
  await stick(0, 1, 3400)
  await stick(0, 0, 260)
  await expect(hud).toHaveAttribute('data-motion', 'ground')
  expect(Number((await read()).pilotZ)).toBeCloseTo(5, 1)
  expect(await page.evaluate((k) => localStorage.getItem(k), slot)).toBe('the regular save')
})

test('A invites Doug into the pickup and leaves the working save alone', async ({ page }) => {
  const { stick, hud } = await practise(page, 'pickup')
  await expect(hud).toHaveAttribute('data-day', '2')
  await expect(page.locator('.chopper-valley-tip')).toContainText('Invite into pickup')
  await stick(0, 0, 180, 0)
  await stick(0, 0, 11500)
  await expect(page.locator('.valley-task')).toContainText('Doug is in the pickup')
  await expect(hud).toHaveAttribute('data-cash', '42000')
  expect(await page.evaluate(key => localStorage.getItem(key), slot)).toBe('the regular save')
})
