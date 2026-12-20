import { test, expect } from './helpers/test.mjs'

test('the airborne readout leaves terrain visible between the scale and both readings', async ({ page }) => {
  await page.route('**/flight-instruments', (route) =>
    route.fulfill({ contentType: 'text/html', body: '<canvas width="800" height="500"></canvas>' }),
  )
  await page.goto('/flight-instruments')
  const samples = await page.evaluate(async () => {
    const { initialFlight } = await import('/src/games/chopperValley/flight.ts')
    const { framing } = await import('/src/games/chopperValley/view.ts')
    const { instruments } = await import('/src/games/chopperValley/hud.ts')
    const f = Object.assign(initialFlight(), { grounded: false, z: 32 })
    const v = framing(f, 0, 800, 500, false, false)
    const c = document.querySelector('canvas').getContext('2d')
    const labels = []
    const draw = c.fillText.bind(c)
    c.fillText = (text, x, y, ...args) => {
      const point = c.getTransform().transformPoint({ x, y })
      if (point.x > 400 && point.y < 350) labels.push({ text, color: c.fillStyle })
      draw(text, x, y, ...args)
    }
    return [0, -2.5, -8.6].map((vz) => {
      f.vz = vz
      labels.length = 0
      instruments(c, f, v, 0, '', -1)
      // Above 26 m there is no drift cue. Only the readout occupies this region.
      const { data } = c.getImageData(400, 0, 400, 350)
      let covered = 0
      for (let i = 3; i < data.length; i += 4) covered += data[i] / 255
      return { labels: [...labels], covered }
    })
  })
  for (const [i, { labels, covered }] of samples.entries()) {
    expect(labels[0].text).toBe('32.0 m')
    expect(labels[1].text).toBe(['0.0 m/s', '-2.5 m/s', '-8.6 m/s'][i])
    expect(covered).toBeGreaterThan(300)
    expect(covered).toBeLessThan(3000)
  }
  expect(new Set(samples.map(({ labels }) => labels[1].color)).size).toBe(3)
})
