import { test, expect } from './helpers/test.mjs'

test.beforeEach(async ({ page }) => {
  await page.route('**/flight-instruments', (route) =>
    route.fulfill({ contentType: 'text/html', body: '<canvas width="800" height="500"></canvas>' }),
  )
  await page.goto('/flight-instruments')
})

test('the pickup reads ground speed in mph up to 60, including slides and reverse', async ({ page }) => {
  const readings = await page.evaluate(async () => {
    const { initialFlight } = await import('/src/games/chopperValley/flight.ts')
    const { framing } = await import('/src/games/chopperValley/view.ts')
    const { instruments } = await import('/src/games/chopperValley/hud.ts')
    const f = initialFlight()
    Object.assign(f.pilot, { mode: 'driving', focus: 1 })
    const c = document.querySelector('canvas').getContext('2d')
    const labels = []
    const draw = c.fillText.bind(c)
    c.fillText = (text, ...args) => {
      labels.push(text)
      draw(text, ...args)
    }
    function gauge(speed, slide, gear) {
      Object.assign(f.truck, { ready: true, speed, slide, gear, pace: Math.hypot(speed, slide) })
      labels.length = 0
      instruments(c, f, framing(f, 0, 800, 500, false, false), 0, '', -1)
      return labels.slice(0, 3)
    }
    return [gauge(13.4112, 0, 2), gauge(12, -16, 3), gauge(-5, 0, -1), gauge(27.78, 0, 3)]
  })
  expect(readings).toEqual([
    ['D2', '30', 'mph'],
    ['D3', '45', 'mph'],
    ['R', '11', 'mph'],
    ['D3', '60', 'mph'],
  ])
})

test('the airborne readout leaves terrain visible between the scale and both readings', async ({ page }) => {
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

test('the way finder is in the bottom right on foot, at the wheel and in the cockpit', async ({ page }) => {
  const spots = await page.evaluate(async () => {
    const { instruments } = await import('/src/games/chopperValley/hud.ts')
    const { framing } = await import('/src/games/chopperValley/view.ts')
    const { startDay } = await import('/src/games/chopperValley/workingDay.ts')
    const { jobSites, selectJob } = await import('/src/games/chopperValley/jobs.ts')
    const f = startDay(undefined, false, ['relay'])
    selectJob(f, 0)
    f.kit.place = 'truck'
    const site = jobSites().findIndex(p => p.name === 'Dam works')
    const c = document.createElement('canvas').getContext('2d')
    const draw = c.fillText.bind(c)
    const result = {}
    let mode
    c.fillText = (text, x, y, ...rest) => {
      const p = c.getTransform().transformPoint({ x, y })
      if (/^\d+ m$/.test(text)) (result[mode] ??= []).push([Math.round(p.x), Math.round(p.y)])
      draw(text, x, y, ...rest)
    }
    for (mode of ['walking', 'driving', 'seated']) {
      Object.assign(f.pilot, { mode, x: f.truck.x, y: f.truck.y + 2, z: f.truck.z, focus: mode === 'seated' ? 0 : 1 })
      // A hint on screen no longer hides it.
      instruments(c, f, framing(f, 0, 1280, 768, false, false, 0), 0, 'Drive to Dam works', site)
    }
    return result
  })
  expect(spots.walking).toHaveLength(1)
  expect(spots.driving).toEqual(spots.walking)
  expect(spots.seated).toEqual(spots.walking)
  expect(spots.walking[0][0]).toBeGreaterThan(1100)
  expect(spots.walking[0][1]).toBeGreaterThan(690)
})
