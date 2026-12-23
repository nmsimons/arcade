import { test, expect } from './helpers/test.mjs'

test.beforeEach(async ({ page }) => {
  await page.route('**/chart-check', route => route.fulfill({ contentType: 'text/html', body: '<canvas width="1080" height="660"></canvas>' }))
  await page.goto('/chart-check')
})

test('the chart stays north up while the small compass still rotates with the camera', async ({ page }) => {
  const changes = await page.evaluate(async () => {
    const { instruments } = await import('/src/games/chopperValley/hud.ts')
    const { initialFlight } = await import('/src/games/chopperValley/flight.ts')
    const { framing } = await import('/src/games/chopperValley/view.ts')
    const c = document.querySelector('canvas').getContext('2d', { willReadFrequently: true })
    const f = initialFlight()
    function render(held, angle) {
      const view = framing(f, 0, 1080, 660, false, false, angle)
      instruments(c, f, view, 0, '', 5, held)
      return (held ? c.getImageData(20, 160, 420, 275) : c.getImageData(15, 510, 134, 132)).data
    }
    // Warm the cached relief before comparing orientations. With hardware
    // acceleration the first canvas copy differs even at the same angle.
    render(true, 0)
    return [true, false].map(held => {
      const a = render(held, 0), b = render(held, 1.2)
      return { drawn: a.some(x => x), rotates: a.some((x, i) => b[i] !== x) }
    })
  })
  expect(changes).toEqual([{ drawn: true, rotates: false }, { drawn: true, rotates: true }])
})

test('the held chart labels each stop once at every stage, including compact and round-trip routes', async ({ page }) => {
  const results = await page.evaluate(async () => {
    const { chartRoute, drawHeldChart } = await import('/src/games/chopperValley/heldChart.ts')
    const { startDay } = await import('/src/games/chopperValley/workingDay.ts')
    const { jobs, jobRoute, jobSites, order } = await import('/src/games/chopperValley/jobs.ts')
    const c = document.querySelector('canvas').getContext('2d')
    const sites = jobSites(), errors = []
    const fill = c.fillText.bind(c)
    const text = []
    c.fillText = (name, x, y, limit) => {
      const length = Math.min(c.measureText(name).width, limit ?? Infinity)
      if (c.textAlign === 'center') text.push({ name, x, y, left: x - length / 2, right: x + length / 2 })
      fill(name, x, y, limit)
    }
    let count = 0
    for (const id of Object.keys(jobs)) {
      const f = startDay(undefined, false, [id]), job = f.day.jobs[0]
      const task = order(job), route = jobRoute(job)
      const stops = route.map(name => sites.find(site => site.name === name))
      for (const [index, target] of stops.entries()) {
        if (index) {
          f.pilot.mode = 'seated'
          Object.assign(f, { x: stops[index - 1].x, y: stops[index - 1].y })
          if (task.kind === 'passenger') {
            job.aboard = true
            job.visits = index - 1
            f.rider = { person: f.staff.find(p => p.profile.id === task.client), mode: 'riding' }
          } else if (task.kind === 'freight') f.kit.place = 'aboard'
          else f.cargo.line = true
        }
        const plan = chartRoute(f)
        if (plan.index !== index) errors.push([id, index, 'wrong next stop'])
        if (id === 'cove' && plan.crossing?.name !== 'Over the dam') errors.push([id, index, 'missing dam crossing'])
        for (const [w, h] of [[222, 150], [227, 100], [227, 155], [236, 166], [270, 185], [384, 370], [540, 520]]) {
          text.length = 0
          drawHeldChart(c, f, { x: 0, y: 0, w, h, sites, target })
          const names = text.filter(t => sites.some(site => site.name === t.name) || t.name === 'Tunnel')
          for (const name of new Set(route)) {
            if (names.filter(t => t.name === name).length !== 1) errors.push([id, w, h, index, name])
          }
          for (const a of names) {
            if (a.left < 0 || a.right > w || a.y < 5 || a.y > h - 5) errors.push([id, w, h, 'clipped', a.name])
            if (names.some(b => a !== b && Math.abs(a.y - b.y) < 11 && a.left < b.right && a.right > b.left))
              errors.push([id, w, h, 'overlap', a.name])
          }
          if (id === 'tour' && !text.some(t => t.name === '1+4')) errors.push([id, w, h, index, 'return'])
          count++
        }
      }
    }
    return { count, errors }
  })
  expect(results.count).toBeGreaterThan(300)
  expect(results.errors).toEqual([])
})

test('centred landmarks and a separate bearing stay identifiable without losing the tour', async ({ page }) => {
  const maps = await page.evaluate(async () => {
    const { drawHeldChart } = await import('/src/games/chopperValley/heldChart.ts')
    const { startDay } = await import('/src/games/chopperValley/workingDay.ts')
    const { initialFlight } = await import('/src/games/chopperValley/flight.ts')
    const { jobSites } = await import('/src/games/chopperValley/jobs.ts')
    const c = document.querySelector('canvas').getContext('2d')
    const sites = jobSites()
    function labels(f, w, h, name) {
      const result = []
      c.fillText = text => { result.push(text) }
      const target = sites.find(p => p.name === name)
      drawHeldChart(c, f, { x: 0, y: 0, w, h, sites, target })
      return result
    }
    const tour = startDay(undefined, false, ['tour'])
    const positions = {}
    c.fillText = (name, x, y) => { positions[name] = { x, y } }
    drawHeldChart(c, tour, { x: 0, y: 0, w: 236, h: 124, sites })
    return {
      positions,
      start: labels(initialFlight(), 270, 190, 'Mill yard'),
      tour: labels(tour, 227, 100, 'Freight depot'),
      reduced: labels(tour, 0, 100, 'Freight depot'),
    }
  })
  expect(maps.start).toEqual(expect.arrayContaining(['Riverside', 'Mill yard', 'Town green', 'Dam works', 'Lake shore', 'Freight depot', 'Tunnel']))
  expect(maps.positions['Fire lookout'].y).toBeLessThan(maps.positions['Town green'].y)
  expect(maps.positions['Dam works'].x).toBeLessThan(maps.positions['Town green'].x)
  expect(maps.tour).toEqual(expect.arrayContaining(['1+4', 'Town green', 'Fire lookout', 'Dam works', 'Freight depot']))
  expect(maps.reduced).toEqual([])
})
