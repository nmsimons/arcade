// node scripts/benchmark-wattle.mjs
// Synchronous frame cost including readback, separate from display cadence.
// Use the flight camera's normal stick response at a fixed aircraft position.
import { chromium } from '@playwright/test'
import { createServer } from 'vite'

const server = await createServer({ logLevel: 'error', server: { host: '127.0.0.1', port: 0, open: false } })
let browser
try {
  await server.listen()
  browser = await chromium.launch({ args: ['--enable-gpu'] })
  const page = await browser.newPage()
  await page.route('**/wattle-profile', route =>
    route.fulfill({ contentType: 'text/html', body: '<canvas width="1440" height="900"></canvas>' }),
  )
  await page.goto(new URL('/wattle-profile', server.resolvedUrls.local[0]).href)
  const { gpu, rows } = await page.evaluate(async () => {
    const { createRenderer } = await import('/src/games/chopperValley/renderer.ts')
    const { initialFlight } = await import('/src/games/chopperValley/flight.ts')
    const { framing, flightLook } = await import('/src/games/chopperValley/view.ts')
    const { survey, grove, tileSize } = await import('/src/games/chopperValley/wattle/survey.ts')
    const { tile } = await import('/src/games/chopperValley/wattle/scenery.ts')
    const { rooms } = await import('/src/games/chopperValley/wattle/rooms.ts')
    const canvas = document.querySelector('canvas')
    const gl = canvas.getContext('webgl2', { alpha: false, antialias: true })
    const ext = gl.getExtension('WEBGL_debug_renderer_info')
    const gpu = gl.getParameter(ext?.UNMASKED_RENDERER_WEBGL ?? gl.RENDERER)
    const pixel = new Uint8Array(4)
    let loads = 0
    const region = {
      ...survey, tileSize, tile, rooms,
      grove(i, j) {
        loads++
        return grove(i, j)
      },
    }
    const renderer = createRenderer(gl, region)
    const rows = []
    for (const [id, z, rotation] of [
      ['base', 145, 0],
      ['lodge', 320, 0],
      ['hut', 330, Math.PI],
      ['base', 320, 0],
    ]) {
      const { x, y, name: site } = survey.pads.find((pad) => pad.id === id)
      const f = Object.assign(initialFlight(region), { x, y, z, grounded: false })
      const look = flightLook()
      function frame(orbit, tilt) {
        look.step({ orbit, tilt }, 1 / 60)
        const start = performance.now()
        const view = framing(f, 0, canvas.width, canvas.height, false, false, rotation, 0, 0, undefined, look.view)
        renderer.draw(f, view)
        gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel)
        return performance.now() - start
      }
      for (let i = 0; i < 5; i++) frame(0, 0)
      const approach = Array.from({ length: 40 }, () => frame(0, -1))
      loads = 0
      const held = Array.from({ length: 11 }, () => frame(0, 0)).sort((a, b) => a - b)
      const reloads = loads
      const turn = Array.from({ length: 134 }, () => frame(-1, 0)).sort((a, b) => a - b)
      if (gl.getError() !== gl.NO_ERROR) throw Error('Invalid frame at ' + site)
      rows.push({
        site, z, reloads,
        tiltPeakMs: +Math.max(...approach).toFixed(2),
        heldMedianMs: +held[5].toFixed(2),
        turnMedianMs: +((turn[66] + turn[67]) / 2).toFixed(2),
        turnP95Ms: +turn[127].toFixed(2),
        turnMaxMs: +turn.at(-1).toFixed(2),
      })
    }
    renderer.dispose()
    return { gpu, rows }
  })
  console.log(gpu, '1440 × 900')
  console.table(rows)
} finally {
  await browser?.close()
  await server.close()
}
