// Count what the renderer submits for each fixed scene, in Node. Used by the
// geometry budgets. The same code path runs in the browser benchmark.
import { isDeepStrictEqual } from 'node:util'
import { registerHooks } from 'node:module'
import { countingContext } from './countingContext.mjs'
import { meterGeometry, summarise } from './geometryMeter.mjs'

// Vite lets the renderer leave the extension off a few imports. Node runs the
// same TypeScript directly once those resolve.
registerHooks({
  resolve(specifier, context, next) {
    if (/^\.\.?\//.test(specifier) && !/\.\w+$/.test(specifier)) {
      try { return next(specifier + '.ts', context) } catch { /* Fall through to the ordinary error. */ }
    }
    return next(specifier, context)
  },
})

export async function openGame() {
  const [{ createRenderer }, stages] = await Promise.all([
    import('../../src/games/chopperValley/renderer.ts'), import('./scenes.mjs'),
  ])
  return { createRenderer, ...stages }
}

// Match the default world buffer: two CSS pixels for each art pixel.
export const display = { width: 1920, height: 1080 }

export function countScenes(game, list, { width, height, multiDraw = true } = display, sampleFrames) {
  const renderers = new Map(), results = {}
  for (const spec of list) {
    const key = spec.region ?? (spec.dusk ? 'evening' : 'day')
    let entry = renderers.get(key)
    if (!entry) {
      const gl = countingContext(width / 2, height / 2, multiDraw)
      const meter = meterGeometry(gl)
      renderers.set(key, entry = { meter, renderer: game.createRenderer(gl, ...game.rendererFor(spec)) })
    }
    const scene = game.stage(spec, width, height)
    const frames = sampleFrames ?? game.framesFor(spec)
    const samples = []
    for (let i = 0; i < frames; i++) {
      const view = scene.update()
      entry.meter.frame()
      entry.renderer.draw(scene.flight, view)
      samples.push(entry.meter.read())
    }
    if (frames === game.framesFor(spec)) scene.check()
    results[spec.name] = summarise(samples)
  }
  const resources = {}
  for (const [key, { renderer, meter }] of renderers) {
    resources[key] = { ...meter.live }
    renderer.dispose()
    resources[key].leaked = { buffers: meter.live.buffers, textures: meter.live.textures, programs: meter.live.programs }
  }
  return { results, resources }
}

// Exercise the actual per-range submission path. Counting ranges alone
// would miss a fallback that drops or repeats some of the scenery.
export function countBudget(game, list) {
  const counted = countScenes(game, list)
  const fallback = countScenes(game, list, { ...display, multiDraw: false })
  for (const [name, r] of Object.entries(counted.results)) {
    const other = fallback.results[name]
    if (!isDeepStrictEqual(r.triangles, other.triangles) || !isDeepStrictEqual(r.passPeaks, other.passPeaks))
      throw Error(name + ': geometry changed with multi-draw disabled')
    r.fallbackCalls = other.calls
  }
  return { ...counted, fallbackResources: fallback.resources }
}
