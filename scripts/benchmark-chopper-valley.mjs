// node scripts/benchmark-chopper-valley.mjs [--1080p] [--summer]
// Same-size flight views and fixed steps for before/after renderer comparisons.
// Batch timing includes a GPU readback. This is not a monitor FPS measurement.
import { chromium } from '@playwright/test'
import { createServer } from 'vite'

const server = await createServer({ logLevel: 'error', server: { host: '127.0.0.1', port: 0, open: false } })
let browser
try {
  await server.listen()
  browser = await chromium.launch({ args: ['--enable-gpu'] })
  const viewport = process.argv.includes('--1080p') ? { width: 1920, height: 1080 } : { width: 1140, height: 680 }
  const page = await browser.newPage({ viewport })
  await page.route('**/flight-profile', (route) =>
    route.fulfill({ contentType: 'text/html', body: '<canvas></canvas><canvas></canvas>' }),
  )
  await page.goto(new URL('/flight-profile', server.resolvedUrls.local[0]).href)
  const { gpu, backing, results } = await page.evaluate(async summer => {
    const [
      { createRenderer },
      { flightCanvasSizer },
      { framing, nextZoom },
      { initialFlight, cruiseSpeed, neutral, step },
      { instruments },
      { updateTraffic },
      { updateWildlife },
    ] = await Promise.all([
      import('/src/games/chopperValley/renderer.ts'),
      import('/src/games/chopperValley/resolution.ts'),
      import('/src/games/chopperValley/view.ts'),
      import('/src/games/chopperValley/flight.ts'),
      import('/src/games/chopperValley/hud.ts'),
      import('/src/games/chopperValley/traffic.ts'),
      import('/src/games/chopperValley/wildlife.ts'),
    ])
    const [world, overlay] = document.querySelectorAll('canvas')
    const w = innerWidth,
      h = innerHeight
    for (const c of [world, overlay]) {
      c.style.width = '100%'
      c.style.height = '100%'
      c.style.position = 'fixed'
      c.style.inset = '0'
    }
    const gl = world.getContext('webgl2', { antialias: true, alpha: false, stencil: true })
    const hud = overlay.getContext('2d')
    world.style.imageRendering = 'pixelated'
    const resize = flightCanvasSizer(world, hud)
    resize(w, h, devicePixelRatio, false)
    const extension = gl.getExtension('WEBGL_debug_renderer_info')
    const gpu = extension ? gl.getParameter(extension.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)
    let triangles = 0,
      calls = 0
    for (const draw of ['drawArrays', 'drawArraysInstanced']) {
      const submit = gl[draw].bind(gl)
      gl[draw] = (...args) => {
        calls++
        triangles += (args[0] === gl.TRIANGLE_STRIP ? args[2] - 2 : args[2] / 3) * (args[3] ?? 1)
        submit(...args)
      }
    }
    for (const draw of ['drawElements', 'drawElementsInstanced']) {
      const submit = gl[draw].bind(gl)
      gl[draw] = (...args) => {
        calls++
        triangles += (args[1] / 3) * (args[4] ?? 1)
        submit(...args)
      }
    }
    const renderer = createRenderer(gl)
    const pixel = new Uint8Array(4)
    const sync = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel)
    const results = []
    const { bridge } = await import('/src/games/chopperValley/valley.ts')
    const { cottageRooms } = await import('/src/games/chopperValley/lakeBuildings.ts')
    const { updateStaff } = await import('/src/games/chopperValley/staff.ts')
    const { stand } = await import('/src/games/chopperValley/footwork.ts')
    const cruise = nextZoom({ vx: 0, vy: -cruiseSpeed }, 0, 8)
    const views = [
      ['Riverside', 0, 0, 0, 0, 0],
      ['Mill approach', -18, -61, 10, 0.6, 0],
      ['Main Street', 313, 118, 12, 0.32, 0],
      ['Hospital', -86, 42, 34, 0.76, 1],
      ['Dam', -698, -35, 55, 1.12, 1],
      ['Valley', 0, 0, 145, 0.6, 0],
      ['Ridge', 674, 286, 160, -2.5, 0],
      ['River spray', -18, -32, 3, 0.32, 0],
      ['Haul road', 29, -51, 8, 0.56, 1],
      ['Stockyard', -15, 94, 8, 0.4, 0],
      ['Town cruise', 341, 121, 23, 0.76, cruise],
      ['Mill cruise', -18, -61, 14, 0.6, cruise],
      ['Cabin orbit', 0, 0, 0, 0, 0, [1.552, 0.63]],
      ['Load on foot', 0, 0, 0, 0.46, 0, [3.2, 1.5]],
      ['Fire engine', 0, 0, 0, 0, 0, [348.7, 131.6]],
      ['Loaded crossing', 0, 0, 0, 0, 0],
      ['Hotel wall', 0, 0, 0, 0, 0, [325, 131.4]],
      ['Reservoir', -990, -40, 145, 1.57, cruise],
      ['Lake approach', -1102, -202, 79, 0.1, 1.18],
      ['Lake dock', -1088, -248, 24, 0.42, 0, [-1127, -248, 23.72]],
      ['Swimming', -1088, -248, 24, Math.PI, 0, [-1127, -212, 23]],
      ['Canyon narrows', 739, -20, 13, -1.6, 0.78],
      ['Canyon landing', 1064, 56, 12, 0, 0.41],
      ['Granite face', 995, -31, 88, 0.1, 0.53],
      ['River sink', 1314, -24, 24, -1.74, 0.51],
      ['Footbridge', 1064, 56, 6, 0.13, 0, [994, -24, 2.15]],
      ['River at 5°', 886, -5, 21, 0.12 - Math.PI / 2, 0, null, 5],
      ['Summit at 5°', 984, 5, 54, 1.49 - Math.PI / 2, 0, null, 5],
      ['Canyon turn at 5°', 743, -20, 13, 0, .78, null, 5],
    ]
    // Same camera on each build, including before a new mission existed.
    // Simulate the walk to a meeting outside the timed batches.
    const shifts = [
      ['Turbines', -690, 52, 62, 1.12, 1, null, 3],
      ['June on the bridge', 1064, 56, 6, Math.PI, 0, [993.48, -26, 2.17], 23, 82, 'two-rolls'],
      ['Timber camp', 18, -485, 22, .2, 1, null, 29],
      ['Fox ridge', 510, -533, 0, 2.35, 0, [598.25, -594.43, 21.29], 31, 141, 'kestrels'],
      ['South approach', 1032, 45, 45, 0, .48, null, 46],
      ['Missing boards', 990, -59, 5, 0, 0, [994, -19, 2.27], 47],
      ['North piers', 957, -6, 55, .8, 1, null, 49],
      ['South piers', -1280, 183, 100, -1, 1, null, 49],
      ['Mill yard', -7, -76, 21, 1.1, .86, null, 52],
      ['New decking', 1064, 56, 6, 0, 0, [993.49, -20, 2.23], 53, 25],
      ['Smoke', 6, -76, 60, .24, 1, null, 54],
      ['Homeward flight', 105, -53, 68, 1.46, cruise, null, 60],
    ]
    async function summerFlight(date, elapsed = 0, trip) {
      const { startDay, summerMorning } = await import('/src/games/chopperValley/workingDay.ts')
      const { summerPlan } = await import('/src/games/chopperValley/summerSchedule.ts')
      const { order, selectJob, checkJobs, jobSites, waitHere } = await import('/src/games/chopperValley/jobs.ts')
      const m = summerMorning(7)
      m.number = date
      m.season.keepsakes = { breakfasts: 2, bridge: date > 52, power: date > 3 }
      m.season.plan = summerPlan(m.season, date)
      const f = startDay(m)
      f.time = 3
      if (trip) {
        const index = f.day.jobs.findIndex(j => j.id === trip)
        if (!selectJob(f, index)) throw Error('No fare for ' + trip)
        const j = f.day.jobs[index], t = order(j)
        const pad = jobSites().find(p => p.name === (t.eitherBank ? 'Box Canyon' : t.to))
        j.aboard = true
        j.transport = 'helicopter'
        j.visits = t.sights?.length ?? 0
        for (const [i, id] of t.party.entries()) {
          const a = f.staff.find(p => p.profile.id === id)
          waitHere(a, { x: pad.x + (t.eitherBank ? -4 : 4), y: pad.y - i * 1.6, z: pad.z }, 0, t.arrival)
        }
        checkJobs(f)
        if (!j.paid) throw Error('Missing handoff at ' + trip)
      }
      for (let i = 0; i < elapsed * 60; i++) {
        f.time += 1 / 60
        updateWildlife(f, 1 / 60)
        updateStaff(f, 1 / 60)
      }
      return f
    }
    for (const [view, x, y, z, rotation, zoom, foot, level, elapsed, trip] of summer ? shifts : views) {
      const pitch = summer ? undefined : level
      const f = summer ? await summerFlight(level, elapsed, trip) : initialFlight()
      Object.assign(f, { x, y, z, yaw: -Math.PI / 2 - rotation, grounded: z === 0 || !!foot })
      if (summer && !foot) {
        f.rpm = 1
        Object.assign(f.pilot, { x, y, z, mode: 'seated', focus: 0 })
      }
      f.rooms = cottageRooms()
      // Follow frames the route using both airframe heading and ground velocity.
      const speed = zoom === cruise ? cruiseSpeed : zoom * 17.8
      f.vx = Math.cos(f.yaw) * speed
      f.vy = Math.sin(f.yaw) * speed
      if (foot) {
        Object.assign(f.pilot, { x: foot[0], y: foot[1], z: foot[2] ?? 0, mode: 'walking', focus: 1 })
        if (view === 'Load on foot') f.kit.place = 'hands'
        stand(f.pilot)
      }
      const driving = view === 'Loaded crossing'
      if (driving) {
        Object.assign(f.truck, {
          x: bridge.x + 1.35,
          y: 9,
          c: 0,
          s: -1,
          speed: 9,
          blend: 1,
          ready: true,
          pace: 9,
          lead: 9,
        })
        Object.assign(f.pilot, { mode: 'driving', focus: 1, x: f.truck.x, y: f.truck.y, yaw: -Math.PI / 2 })
        f.kit.place = 'truck'
      }
      const render = () => {
        triangles = calls = 0
        if (driving) step(f, { ...neutral(), walk: { x: 0, y: 0, throttle: 0.2 } })
        else if (view === 'Swimming') step(f, { ...neutral(), walk: { x: 0, y: 1 } })
        else {
          f.time += 1 / 60
          f.phase += 35 / 60
          updateTraffic(f, 1 / 60)
          updateWildlife(f, 1 / 60)
          updateStaff(f, 1 / 60)
          f.rooms.update(f, 1 / 60)
        }
        const angle = view === 'Cabin orbit' ? f.time * 2.62 : view === 'Canyon turn at 5°' ? f.time * 1.2 : rotation
        const look = pitch ? { elevation: pitch * Math.PI / 180, rotation: 0, tilt: 0 } : undefined
        const v = framing(f, zoom, w, h, false, false, angle, 0, 0, undefined, look)
        renderer.draw(f, v)
        instruments(hud, f, v, 0, '', 1)
      }
      const times = []
      for (let batch = 0; batch < 6; batch++) {
        const start = performance.now()
        for (let i = 0; i < 12; i++) render()
        sync()
        const elapsed = performance.now() - start
        if (gl.getError() !== gl.NO_ERROR || !triangles) throw Error('Invalid render at ' + view)
        if (batch) times.push(elapsed / 12)
        await new Promise(requestAnimationFrame)
      }
      if (driving && f.truck.y > 0) throw Error('The loaded pickup did not reach the bridge')
      if (view === 'Swimming' && f.pilot.travel.mode !== 'swim') throw Error('The swimmer left the lake')
      times.sort((a, b) => a - b)
      results.push({ view, triangles, calls, medianBatchMs: Number(times[2].toFixed(2)) })
    }
    renderer.dispose()
    return {
      gpu,
      backing: `${world.width}×${world.height} world, ${overlay.width}×${overlay.height} HUD`,
      results,
    }
  }, process.argv.includes('--summer'))
  console.log(gpu, backing)
  console.table(results)
} finally {
  await browser?.close()
  await server.close()
}
