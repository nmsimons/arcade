import { expect, test } from '@playwright/test'

// One at a time: two software WebGL renderers side by side, as on CI's runners, can stall each other's readbacks.
test.describe.configure({ mode: 'default', timeout: 90_000 })

// What the player has to be able to read, checked in the pixels each renderer draws: the 3D renderer, today's WebGL
// renderer and Canvas. Software WebGL is enough for a still frame.
const RENDERERS = ['3d', 'webgl', 'canvas']

/** In the page: `window.frames(level)` gives a run of a level and a way to read its frame through a view. */
async function openFrames(page, renderer) {
  await page.addInitScript(name => localStorage.setItem('jumping:renderer', name), renderer === 'webgl' ? 'webgl-software' : renderer)
  await page.goto('/tests/fixtures/jumping/lighting-prototype.json')
  await page.evaluate(renderer => {
    window.frames = async (source, width, height) => {
      const load = name => import('/src/games/jumping/' + name + '.ts')
      const { WorldRenderer } = await load('worldRenderer'), { LightingRenderer } = await load('lightingRender')
      const { lightingForLevel } = await load('lightingDefinition'), { parseLevel } = await load('level')
      const { createActiveRun } = await import('/tests/helpers/jumping-active-run.mjs')
      const run = createActiveRun(parseLevel(source))
      const canvas = () => Object.assign(document.createElement('canvas'), { width, height })
      const c = document.body.appendChild(canvas()), probe = canvas().getContext('2d', { willReadFrequently: true })
      const world = new WorldRenderer(new LightingRenderer(), c, renderer === 'canvas' ? 'off' : 'software')
      if (renderer === '3d' ? !world.world3d : renderer === 'webgl' && !world.webgl) return null
      // Lamps fade in over a few frames. A second look through the same view needs only one more.
      return { run, frame(view, frames = 4) {
        let stats
        for (let i = 0; i < frames; i++) stats = world.render(c.getContext('2d'), run, lightingForLevel(run.level), { ...view, width, height }, .5)
        if (renderer === '3d' ? stats.renderer !== '3d' : renderer === 'webgl' ? stats.backend !== 'webgl' : world.webgl) throw Error('Drawn by another renderer')
        probe.drawImage(renderer === 'canvas' ? c : c.nextElementSibling, 0, 0)
        return probe.getImageData(0, 0, width, height)
      } }
    }
  }, renderer)
}

for (const renderer of RENDERERS) test(`${renderer}: the power-down warning glows along every edge of the view, anywhere in a big level`, async ({ page }) => {
  await openFrames(page, renderer)
  const result = await page.evaluate(async () => {
    const { blankTrial } = await import('/src/games/jumping/level.ts'), { gradeTimes } = await import('/src/games/jumping/grading.ts')
    const width = 640, height = 400
    // Ground fills the bottom of the view and a ceiling the top, at the cut nearest the camera, as in most rooms.
    const scene = await window.frames({ ...blankTrial(), version: 2, lighting: { nightMode: false, ambient: 0, lights: [] }, width: 6000, height: 2400, floor: 2400, entrance: { x: 200, y: 2400 }, goal: { x: 5800, y: 2400 },
      platforms: [{ x: 2000, y: 1300, w: 2000, h: 300 }, { x: 2000, y: 850, w: 2000, h: 60 }] }, width, height)
    if (!scene) return null
    const views = [{ x: 2600, y: 880, zoom: 1.2 }, { x: 0, y: 1900, zoom: .8 }]
    const d = gradeTimes({ times: scene.run.level.times }).d, out = []
    for (const view of views) {
      scene.run.elapsed = d - 30; const calm = scene.frame(view)
      scene.run.elapsed = d - 5; const warned = scene.frame(view)
      // How much redder each edge, and the middle, turned.
      const redder = (x, y) => { const i = (y * width + x) * 4; return (warned.data[i] - calm.data[i]) - (warned.data[i + 2] - calm.data[i + 2]) }
      const least = points => Math.min(...points.map(([x, y]) => redder(x, y)))
      const along = [.1, .3, .5, .7, .9]
      out.push({ top: least(along.map(t => [Math.round(t * width), 3])), bottom: least(along.map(t => [Math.round(t * width), height - 4])),
        left: least(along.map(t => [3, Math.round(t * height)])), right: least(along.map(t => [width - 4, Math.round(t * height)])), middle: Math.abs(redder(width / 2, height / 2)) })
    }
    return out
  })
  test.skip(!result, 'WebGL 2 unavailable')
  for (const view of result) {
    for (const edge of ['top', 'bottom', 'left', 'right']) expect(view[edge], `${edge} ${JSON.stringify(view)}`).toBeGreaterThan(30)
    expect(view.middle, 'and leaves the play clear').toBeLessThan(3)
  }
})

for (const renderer of RENDERERS) for (const lit of [true, false]) test(`${renderer}: door names in a night hub stand out from the wall at 3 to 1, ${lit ? 'lit' : 'unlit'}`, async ({ page }) => {
  await openFrames(page, renderer)
  const result = await page.evaluate(async lit => {
    const source = await (await fetch('/levels/jumping/Freight.jump-level.json')).json()
    // A view just big enough for a name: the drawing is what takes the time.
    const width = 300, height = 120, zoom = 2, out = []
    const scene = await window.frames({ ...source, lighting: { ...source.lighting, lights: lit ? source.lighting.lights : [] } }, width, height)
    if (!scene) return null
    const doors = [...source.courseDoors.map(door => ({ door, y: -98 })), ...source.bulkheads.map(door => ({ door, y: -105 }))]
    const names = new Map(doors.map(({ door }) => [door.id, 'MMMMMM']))
    for (const { door, y } of doors) {
      // The same frame without its name gives the wall behind each of its strokes.
      const view = { x: door.x - width / zoom / 2, y: door.y + y - height / zoom / 2, zoom }
      scene.run.hub.signs = new Map(); const wall = scene.frame(view)
      scene.run.hub.signs = names; const named = scene.frame(view, 1)
      const light = ({ data }, i) => [.2126, .7152, .0722].reduce((sum, k, c) => { const v = data[i + c] / 255; return sum + k * (v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4) }, .05)
      const strokes = []
      for (let py = height / 2 - 30; py < height / 2 + 30; py++) for (let px = width / 2 - 120; px < width / 2 + 120; px++) {
        const i = (py * width + px) * 4, a = light(named, i), b = light(wall, i), ratio = Math.max(a, b) / Math.min(a, b)
        if (ratio > 1.15) strokes.push(ratio)
      }
      strokes.sort((a, b) => b - a)
      // Solid strokes: the edges of a letter are softened into the wall.
      out.push({ door: door.id, strokes: strokes.length, ratio: strokes[Math.floor(strokes.length * .3)] ?? 1 })
    }
    return out
  }, lit)
  test.skip(!result, 'WebGL 2 unavailable')
  expect(result.length).toBeGreaterThan(4)
  for (const name of result) {
    expect(name.strokes, JSON.stringify(name)).toBeGreaterThan(150)
    expect(name.ratio, JSON.stringify(name)).toBeGreaterThanOrEqual(3)
  }
})
