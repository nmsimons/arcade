// Start Vite on port 4283, then run node scripts/benchmark-urban-crossing.mjs.
// Use a blank page on the dev origin so React and audio don't compete with the scene.
import { chromium } from '@playwright/test'
const browser = await chromium.launch({ args: ['--enable-gpu'] })
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } })
  const origin = 'http://127.0.0.1:4283'
  await page.route(origin + '/bench-crossing', (route) =>
    route.fulfill({
      contentType: 'text/html',
      body: '<style>canvas{position:absolute;inset:0}</style><canvas width="1280" height="800"></canvas><canvas width="1280" height="800"></canvas>',
    }),
  )
  await page.goto(origin + '/bench-crossing')
  const result = await page.evaluate(async (reduced) => {
    const root = '/src/games/urbanFire/crossing/'
    const [
      { createRegion },
      { startOperation, stepOperation },
      { createLandscape },
      { drawOverlay },
      { camera },
      { createVehicleVisuals, stepVehicleVisuals },
    ] = await Promise.all(
      ['region', 'operation', 'webgl', 'display', 'camera', '../appearance'].map((name) => import(root + name + '.ts')),
    )
    const [terrain, overlay] = document.querySelectorAll('canvas')
    const { renderSize } = await import(root + 'resolution.ts')
    const size = renderSize(overlay.width, overlay.height, reduced, window.devicePixelRatio)
    terrain.style.imageRendering = 'pixelated'
    terrain.style.width = overlay.width + 'px'
    terrain.style.height = overlay.height + 'px'
    terrain.width = size.width
    terrain.height = size.height
    const gl = terrain.getContext('webgl2', { alpha: false, antialias: true }),
      c = overlay.getContext('2d')
    const debug = gl.getExtension('WEBGL_debug_renderer_info')
    let vertices = 0,
      bytes = 0
    const draw = gl.drawArrays.bind(gl),
      buffer = gl.bufferData.bind(gl)
    gl.drawArrays = (mode, start, n) => {
      vertices += n
      draw(mode, start, n)
    }
    gl.bufferData = (target, data, usage) => {
      if (usage === gl.STATIC_DRAW) bytes += data.byteLength
      buffer(target, data, usage)
    }
    const region = createRegion()
    const landscape = createLandscape(gl, region, size.shadow)
    const summarize = (xs) => {
      xs.sort((a, b) => a - b)
      const pct = (q) => Number(xs[Math.floor(xs.length * q)].toFixed(2))
      return { median: pct(0.5), p95: pct(0.95) }
    }
    const sample = {
      size,
      renderer: debug ? gl.getParameter(debug.UNMASKED_RENDERER_WEBGL) : 'unknown',
      antialias: gl.getContextAttributes().antialias,
      roads: region.roads.length,
      structures: region.blocks.filter((b) => b.kind !== 'pine').length + region.vehicles.length,
      staticBytes: bytes,
      scenes: {},
    }
    const pixel = new Uint8Array(4)
    const next = () => new Promise((resolve) => requestAnimationFrame(resolve))
    for (const [name, x, y] of [
      ['civic', 4200, 2060],
      ['southBank', 4700, 3960],
      ['rail', 6810, 3960],
      ['west', 2330, 2060],
      ['port', 8500, 5200],
    ]) {
      const frames = [],
        submit = [],
        triangles = [],
        sync = []
      const s = startOperation(region),
        v = createVehicleVisuals()
      const input = { turn: 0, forward: 0, reverse: 0, shoot: true, tap: false }
      function render(i) {
        vertices = 0
        s.jeep.pos = { x: x + Math.sin(i / 60) * 120, y }
        stepOperation(s, input, 1 / 60)
        s.cues.length = 0
        stepVehicleVisuals(v, [[s.jeep, 'jeep'], ...s.tanks.map((t) => [t, 'tank'])], 1 / 60, region)
        const view = camera(s.jeep.pos, overlay.width, overlay.height, undefined, terrain)
        landscape.draw(view, s, v)
        drawOverlay(c, s, v, view, 'M', null)
      }
      let last = await next()
      for (let i = -30; i < 180; i++) {
        const begin = performance.now()
        render(i)
        const end = performance.now()
        const now = await next()
        if (i >= 0) {
          frames.push(now - last)
          submit.push(end - begin)
          triangles.push(vertices / 3)
        }
        last = now
      }
      // Separate blocking diagnostic. This includes CPU submission, driver and readback.
      for (let i = 0; i < 32; i++) {
        const start = performance.now()
        render(i)
        gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel)
        if (i > 1) sync.push(performance.now() - start)
      }
      if (gl.getError() !== gl.NO_ERROR || gl.isContextLost()) throw Error('WebGL failure')
      sample.scenes[name] = {
        frameMs: summarize(frames),
        over25ms: frames.filter((f) => f > 25).length,
        submitMs: summarize(submit),
        triangles: summarize(triangles),
        blockingMs: summarize(sync),
      }
    }
    landscape.dispose()
    return sample
  }, process.argv.includes('--reduced'))
  console.log(JSON.stringify(result, null, 2))
} finally {
  await browser.close()
}
