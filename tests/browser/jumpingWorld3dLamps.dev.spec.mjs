import { test, expect } from '@playwright/test'

// Stabilization item 5 (docs/jumping-3d-stabilization.md): the 3D renderer lights a view with every source a valid
// level can put in it. Validation allows 20 authored lamps (lightingDefinition.ts MAX_LIGHTS), and robots' headlights
// come on top. The fixture: a closed room with 20 narrow downward lamps in a row over a deck, each lighting its own
// patch of the wall, and under the deck three shovebots whose headlights shine along the floor; four lamps are on a
// switch.

const LAMPS = 20, SPACING = 110, FIRST = 200, LAMP_Y = 80, ROBOTS = [700, 1400, 2100]

/** The fixture as a level file. `order`: the lamps' order in the file; `switchedOn`: the plate's state at the start. */
function fixture({ night, headlights = true, lamps = true, order = 'forward', switchedOn = true }) {
  const lights = Array.from({ length: LAMPS }, (_, i) => ({ id: `lamp-${i}`, x: FIRST + i * SPACING, y: LAMP_Y, intensity: 100, direction: 90, spread: 20,
    power: i < 4 ? 'switched' : 'always' }))
  if (order === 'reverse') lights.reverse()
  if (order === 'shuffled') lights.sort((a, b) => (a.x * 7919) % 23 - (b.x * 7919) % 23)
  return {
    version: 2, id: 'twenty-lamps', name: 'Twenty lamps', width: 2600, height: 1000, floor: 1000,
    entrance: { x: 100, y: 1000 }, goal: { x: 2500, y: 1000 },
    // A roof and walls: by day the room below is in the sun's shadow, so a lamp's patch reads against it. A deck stops
    // the lamps' cones, so the headlights below it shine where no lamp does.
    platforms: [{ x: 0, y: 0, w: 2600, h: 40 }, { x: 0, y: 0, w: 40, h: 1000 }, { x: 2560, y: 0, w: 40, h: 1000 }, { x: 40, y: 600, w: 2520, h: 40 }],
    checkpoints: [], climbables: { ropes: [], ladders: [] }, props: [], mechanisms: [], timers: [], texts: [], pickups: [],
    robots: ROBOTS.map(x => ({ x, y: 1000, left: x - 25, right: x + 25, headlight: headlights })),
    triggers: !lamps ? [] : [{ id: 'plate', x: 2380, y: 1000, w: 60, targets: ['lamp-0', 'lamp-1', 'lamp-2', 'lamp-3'], mode: 'weight', behavior: 'switch', startsOn: switchedOn }],
    times: { a: 10, b: 20, c: 40, d: 60 },
    lighting: { nightMode: night, ambient: 0, lights: lamps ? lights : [] },
  }
}

/**
 * In the page: each fixture drawn by the 3D renderer through the game's world renderer, with the frame plan's lamps,
 * and the wall's colour where each source's light falls, beside the same place in the room with no sources at all.
 */
const measure = async ({ levels, bare }) => {
  const [{ LightingRenderer }, { WorldRenderer }, { createRun }, { parseLevel }, { lightingForLevel }, space, { Gl3D }] = await Promise.all([
    import('/src/games/jumping/lightingRender.ts'), import('/src/games/jumping/worldRenderer.ts'), import('/src/games/jumping/challenge.ts'),
    import('/src/games/jumping/level.ts'), import('/src/games/jumping/lightingDefinition.ts'), import('/src/games/jumping/world3d/space.ts'),
    import('/src/games/jumping/world3d/gl3d.ts')])
  const width = 1280, height = 800, view = { x: 20, y: -40, zoom: .5, width, height }
  const host = document.body.appendChild(document.createElement('div'))
  const canvas = host.appendChild(document.createElement('canvas')); canvas.width = width; canvas.height = height
  const lighting = new LightingRenderer({ backend: 'canvas' }), renderer = new WorldRenderer(lighting, canvas, 'software'), ctx = canvas.getContext('2d')
  const glCanvas = canvas.nextElementSibling, probe = document.createElement('canvas').getContext('2d', { willReadFrequently: true })
  probe.canvas.width = width; probe.canvas.height = height
  const said = [], info = console.info, warn = console.warn
  console.info = (...args) => { said.push(String(args[0])); info(...args) }; console.warn = (...args) => { said.push(String(args[0])); warn(...args) }
  let plan = null
  const render = Gl3D.prototype.render
  Gl3D.prototype.render = function (p, ...rest) { plan = p; return render.call(this, p, ...rest) }
  /** A frame of `raw`: who drew it, its lamps, and its pixels. */
  const draw = raw => {
    const level = parseLevel(raw), run = createRun(level)
    plan = null
    const stats = renderer.render(ctx, run, lightingForLevel(level), view, 1 / 60)
    probe.clearRect(0, 0, width, height); probe.drawImage(glCanvas, 0, 0)
    const sources = lighting.advance(lightingForLevel(level), run, 0).sources
    return { by: stats?.renderer ?? stats?.backend, masked: plan?.lamps.length, unmasked: plan?.unmasked.length, pixels: probe.getImageData(0, 0, width, height).data, sources }
  }
  try {
    if (!renderer.world3d) return { unavailable: true }
    const wall = space.planeDevice(view, space.WALL_Z)
    /** The mean colour of a 5 by 5 patch on the wall at world (x, y). */
    const at = (pixels, x, y) => {
      const px = Math.round(x * wall.a + wall.e), py = Math.round(y * wall.d + wall.f), sum = [0, 0, 0]
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) for (let c = 0; c < 3; c++) sum[c] += pixels[((py + dy) * width + px + dx) * 4 + c]
      return sum.map(v => v / 25)
    }
    const out = []
    for (const [name, raw] of Object.entries(levels)) {
      const frame = draw(raw), base = draw(bare[raw.lighting.nightMode ? 'night' : 'day'])
      // Where each source's light falls on the wall: below a lamp; ahead of a headlight, at its height.
      const lit = frame.sources.map(source => {
        const reach = source.id.startsWith('lamp') ? 260 : 160, angle = source.direction * Math.PI / 180
        const x = source.x + Math.cos(angle) * reach, y = source.y + Math.sin(angle) * reach
        const here = at(frame.pixels, x, y), without = at(base.pixels, x, y)
        return { id: source.id, on: source.fade > 0, change: Math.max(...here.map((v, c) => Math.abs(v - without[c]))) }
      })
      out.push({ name, by: frame.by, masked: frame.masked, unmasked: frame.unmasked, lit })
    }
    return { out, said }
  } finally { Gl3D.prototype.render = render; console.info = info; console.warn = warn; renderer.dispose(); lighting.dispose(); host.remove() }
}

for (const night of [true, false]) test(`every lamp and headlight of a valid level lights the view in 3D ${night ? 'at night' : 'by day'}, in any order, and a switch turns its lamps off`, async ({ page }) => {
  test.setTimeout(240_000)
  await page.goto('/lab/lighting-lab')
  await expect(page.locator('.lighting-lab-study')).toBeVisible({ timeout: 60_000 })
  const levels = {
    forward: fixture({ night }), reverse: fixture({ night, order: 'reverse' }), shuffled: fixture({ night, order: 'shuffled' }),
    'lamps alone': fixture({ night, headlights: false }), 'switched off': fixture({ night, switchedOn: false }),
  }
  const bare = { night: fixture({ night: true, lamps: false, headlights: false }), day: fixture({ night: false, lamps: false, headlights: false }) }
  const result = await page.evaluate(measure, { levels, bare })
  await test.info().attach('lamps', { body: JSON.stringify(result, null, 1), contentType: 'application/json' })
  test.skip(!!result.unavailable, 'WebGL 2 unavailable')
  for (const { name, by, masked, unmasked, lit } of result.out) {
    const label = `${name}: ${JSON.stringify(lit.filter(l => l.on !== l.change > 3))}`
    expect(by, name).toBe('3d')
    const on = lit.filter(l => l.on)
    expect(on.length, name).toBe(name === 'switched off' ? LAMPS - 4 + 3 : name === 'lamps alone' ? LAMPS : LAMPS + 3)
    // Every source that is on is in the frame's plan, and its light shows on the wall; one switched off does not.
    expect(masked + unmasked, name).toBe(on.length)
    for (const source of lit) expect(source.change > 3, label).toBe(source.on)
  }
  // Nothing was left out, so nothing claimed to be.
  expect(result.said.filter(line => /lamps in view|left out/.test(line))).toEqual([])
})

// A GPU that cannot make the programs for more than 16 sources (too few uniforms) lights the view with the 16 nearest
// its middle: the same ones whatever order the level lists them in. The frame stays 3D and says once what it left out.
test('without the larger programs, the same nearest sources light the view in any order, and the frame says so once', async ({ page }) => {
  test.setTimeout(240_000)
  await page.goto('/lab/lighting-lab')
  await expect(page.locator('.lighting-lab-study')).toBeVisible({ timeout: 60_000 })
  await page.evaluate(async () => {
    const { Gl3D, MAX_LAMPS } = await import('/src/games/jumping/world3d/gl3d.ts')
    Gl3D.prototype.lampSlots = () => MAX_LAMPS
  })
  const levels = { forward: fixture({ night: true }), reverse: fixture({ night: true, order: 'reverse' }), shuffled: fixture({ night: true, order: 'shuffled' }) }
  const bare = { night: fixture({ night: true, lamps: false, headlights: false }) }
  const result = await page.evaluate(measure, { levels, bare })
  await test.info().attach('lamps', { body: JSON.stringify(result, null, 1), contentType: 'application/json' })
  test.skip(!!result.unavailable, 'WebGL 2 unavailable')
  const shown = result.out.map(({ lit }) => lit.filter(l => l.change > 3).map(l => l.id).sort())
  for (const { name, by, masked, unmasked } of result.out) { expect(by, name).toBe('3d'); expect(masked + unmasked, name).toBe(16) }
  expect(shown[0].length).toBe(16)
  expect(shown[1]).toEqual(shown[0]); expect(shown[2]).toEqual(shown[0])
  expect(result.said).toEqual(['3D renderer: more than 16 light sources reach the view; the 16 nearest its middle light it, and the others are left out.'])
})
