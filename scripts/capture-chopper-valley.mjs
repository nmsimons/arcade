// node scripts/capture-chopper-valley.mjs --out DIR [--root CHECKOUT] [--scenes 'A|B'] [--ticks 1,36,72] [--size 1920x1080] [--browser webkit]
// Save the world canvas for fixed scenes at fixed ticks. Point --root at another
// checkout holding a copy of scripts/chopper-valley to capture an older build.
import { mkdirSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import * as browsers from '@playwright/test'
import { createServer } from 'vite'

const option = (name, fallback) => {
  const i = process.argv.indexOf('--' + name)
  return i < 0 ? fallback : process.argv[i + 1]
}
const out = resolve(option('out', 'test-results/chopper-valley-captures'))
const [width, height] = option('size', '1920x1080').split('x').map(Number)
const ticks = option('ticks', '36').split(',').map(Number)
const only = option('scenes')?.split('|')
mkdirSync(out, { recursive: true })
const server = await createServer({ root: resolve(option('root', '.')), logLevel: 'error', server: { host: '127.0.0.1', port: 0, open: false } })
let browser
try {
  await server.listen()
  const engine = option('browser', 'chromium')
  browser = await browsers[engine].launch(engine === 'chromium' ? { args: ['--enable-gpu'] } : {})
  const page = await browser.newPage({ viewport: { width, height } })
  page.on('pageerror', error => { throw error })
  await page.route('**/flight-captures', route => route.fulfill({ contentType: 'text/html', body: '<body></body>' }))
  await page.goto(new URL('/flight-captures', server.resolvedUrls.local[0]).href)
  await page.exposeFunction('keep', (name, data) => writeFileSync(join(out, name), Buffer.from(data.split(',')[1], 'base64')))
  await page.evaluate(async ({ only, ticks }) => {
    const { scenes, stage, rendererFor } = await import('/scripts/chopper-valley/scenes.mjs')
    const { createRenderer } = await import('/src/games/chopperValley/renderer.ts')
    const builds = new Map()
    for (const spec of Object.values(scenes).flat()) {
      if (only && !only.includes(spec.name)) continue
      const key = spec.region ?? (spec.dusk ? 'evening' : 'day')
      if (!builds.has(key)) {
        const canvas = document.createElement('canvas')
        canvas.width = innerWidth / 2
        canvas.height = innerHeight / 2
        const gl = canvas.getContext('webgl2', { antialias: true, alpha: false, stencil: true })
        // Occlusion results arrive whenever the GPU gets to them. Leave them
        // pending so a fade can never depend on the speed of the machine.
        const parameter = gl.getQueryParameter.bind(gl)
        gl.getQueryParameter = (query, name) => name === gl.QUERY_RESULT_AVAILABLE ? false : parameter(query, name)
        builds.set(key, { canvas, gl, renderer: createRenderer(gl, ...rendererFor(spec)) })
      }
      const { canvas, gl, renderer } = builds.get(key)
      const scene = stage(spec, innerWidth, innerHeight)
      for (let tick = 1; tick <= Math.max(...ticks); tick++) {
        const view = scene.update()
        renderer.draw(scene.flight, view)
        // A dropped frame would leave the last scene on the canvas.
        const error = gl.getError()
        if (error || gl.isContextLost()) throw Error(`${spec.name}, tick ${tick}: ${gl.isContextLost() ? 'the context was lost' : 'WebGL error ' + error}`)
        if (ticks.includes(tick)) await window.keep(spec.name.replace(/[^\w]+/g, '-') + (ticks.length > 1 ? '-' + String(tick).padStart(3, '0') : '') + '.png', canvas.toDataURL())
      }
    }
  }, { only, ticks })
} finally {
  await browser?.close()
  await server.close()
}
