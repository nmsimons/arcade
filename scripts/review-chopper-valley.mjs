// node scripts/review-chopper-valley.mjs
// Exercise the actual app on the browser clock. Count frames that draw
// the world. A 120 Hz screen polls the pad twice per simulation step.
import { chromium } from '@playwright/test'
import { createServer } from 'vite'

const server = await createServer({ logLevel: 'error', server: { host: '127.0.0.1', port: 0, open: false } })
let browser
try {
  await server.listen()
  browser = await chromium.launch({ args: ['--enable-gpu'] })
  for (const dpr of [1, 2])
    for (const dispatch of [false, true]) {
      const page = await browser.newPage({ viewport: { width: 1140, height: 680 }, deviceScaleFactor: dpr })
      await page.addInitScript(() => {
        const pad = {
          index: 0,
          mapping: 'standard',
          id: 'review',
          connected: true,
          axes: [0, 0, 0, 0],
          buttons: Array.from({ length: 17 }, () => ({ value: 0, pressed: false })),
        }
        Object.defineProperty(navigator, 'getGamepads', { value: () => [pad] })
        const clear = WebGL2RenderingContext.prototype.clear
        window.draws = []
        WebGL2RenderingContext.prototype.clear = function (mask) {
          if (mask & this.COLOR_BUFFER_BIT) {
            // Doorways and stairs blend two complete views in one frame.
            // The document timestamp is shared by all passes in that frame.
            const frame = document.timeline.currentTime
            const last = window.draws.at(-1)
            if (last && frame !== null && last.frame === frame) last.passes++
            else window.draws.push({
              frame, passes: 1, time: performance.now(),
              width: this.drawingBufferWidth, height: this.drawingBufferHeight,
            })
          }
          return clear.call(this, mask)
        }
      })
      await page.goto(new URL('/chopper-valley/riverside', server.resolvedUrls.local[0]).href)
      await page.waitForSelector('[data-flight]')
      const samples = await page.evaluate(async (dispatch) => {
        const hud = document.querySelector('[data-flight]')
        const pad = navigator.getGamepads()[0]
        const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
        const results = []
        async function measure(scene, ms) {
          window.draws.length = 0
          await wait(ms)
          const draws = window.draws.slice()
          if (draws.length < 2) throw Error('No rendered frames during ' + scene)
          const sizes = [...new Set(draws.map(({ width, height }) => width + '×' + height))]
          const intervals = draws
            .slice(1)
            .map(({ time }, i) => time - draws[i].time)
            .sort((a, b) => a - b)
          const rate = (1000 * intervals.length) / (draws.at(-1).time - draws[0].time)
          const missed = intervals.reduce((n, t) => n + Math.max(0, Math.round(t * 0.06) - 1), 0)
          results.push({
            scene,
            sizes: sizes.join(' → '),
            frames: draws.length,
            passes: draws.reduce((sum, d) => sum + d.passes, 0),
            perSecond: +rate.toFixed(1),
            medianMs: +intervals[Math.floor(intervals.length * 0.5)].toFixed(1),
            p99Ms: +intervals[Math.floor(intervals.length * 0.99)].toFixed(1),
            missed,
          })
        }
        await wait(700)
        const press = async (button, ms = 130) => {
          pad.buttons[button] = { pressed: true, value: 1 }
          await wait(ms)
          pad.buttons[button] = { pressed: false, value: 0 }
        }
        await Promise.all([press(3), measure('Step out', 3300)])
        if (hud.dataset.pilot !== 'walking') throw Error('Exit did not finish')
        if (dispatch) {
          const move = async (x, y, ms, name) => {
            const r = Number(hud.dataset.rotation)
            pad.axes = [x * Math.cos(r) - y * Math.sin(r), x * Math.sin(r) + y * Math.cos(r), 0, 0]
            if (name) await measure(name, ms)
            else await wait(ms)
            pad.axes = [0, 0, 0, 0]
            await wait(310)
          }
          async function go(x, y) {
            for (let i = 0; i < 5; i++) {
              const dx = x - Number(hud.dataset.pilotX),
                dy = y - Number(hud.dataset.pilotY)
              const distance = Math.hypot(dx, dy)
              if (distance < 0.2) return
              await move(
                (dx / distance) * 0.7656,
                (dy / distance) * 0.7656,
                Math.max(72, Math.min(2600, (distance / 5.4) * 1000 + 32)),
              )
            }
            throw Error('Did not reach Dispatch')
          }
          await go(1.62, -4.6)
          await go(-10, -4.6) // Turn south before the fence by the river.
          await go(-17, 1.65)
          await move(0, 1, 770, 'Dispatch threshold')
          if (!hud.dataset.room) throw Error('Did not clear the door')
          pad.axes[2] = 0.66
          await measure('Inside Dispatch', 2350)
          pad.axes[2] = 0
          await wait(650)
          await move(0, -1, 1150, 'Back to daylight')
          if (hud.dataset.room) throw Error('Did not leave Dispatch')
          return results
        }
        pad.axes[2] = 0.85
        await measure('Walkaround camera', 3200)
        pad.axes[2] = 0
        await Promise.all([press(3), measure('Reboard', 3950)])
        if (hud.dataset.pilot !== 'seated') throw Error('Boarding did not finish')
        // Free flight starts cold. Release the starter before tapping the governor.
        await Promise.all([press(5, 1500), measure('Cold start', 3200)])
        if (hud.dataset.engine !== 'idle') throw Error('Turbine did not reach idle')
        await Promise.all([press(5), measure('Governor', 2000)])
        if (hud.dataset.engine !== 'running') throw Error('Governor did not reach flight RPM')
        pad.buttons[7].value = 0.74
        await measure('Lift off', 2300)
        if (hud.dataset.flight !== 'flying') throw Error('Takeoff did not finish')
        pad.axes[1] = -0.8
        pad.buttons[7].value = 0.87
        await measure('River approach', 3300)
        if (hud.dataset.flight !== 'flying') throw Error('Flight was interrupted')
        const heading = Number(hud.dataset.heading)
        const bearing = Number(hud.dataset.rotation)
        pad.buttons[6] = { pressed: true, value: 0.78 }
        pad.axes[2] = 0.81
        pad.axes[3] = 0.61
        await measure('Free look', 1170)
        if (Math.cos(Number(hud.dataset.rotation) - bearing) > 0.55) throw Error('Camera did not orbit')
        pad.buttons[6] = { pressed: false, value: 0 }
        await wait(220)
        pad.axes[2] = pad.axes[3] = 0
        await measure('Return to flight', 1800)
        if (Math.cos(Number(hud.dataset.rotation) - bearing) < 0.997) throw Error('Camera did not return')
        if (Math.cos(Number(hud.dataset.heading) - heading) < 0.999) throw Error('Free look changed yaw')
        return results
      }, dispatch)
      console.log(dispatch ? 'Dispatch' : 'Riverside', '1140 × 680, DPR', dpr)
      console.table(samples)
      await page.close()
    }
} finally {
  await browser?.close()
  await server.close()
}
