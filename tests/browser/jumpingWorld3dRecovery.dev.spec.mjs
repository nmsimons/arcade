import { test, expect } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { finishJumpingEntrance, openLevelLink, useLevelFixtures } from './helpers/jumpingLevels.mjs'

// Stabilization item 4 (docs/jumping-3d-stabilization.md): the 3D renderer comes back after its graphics context is
// lost and restored, without a reload, and a frame target the GPU cannot make leaves a working picture and says why.
// Lighting advances once a frame whichever renderer draws.

/** In the page: a night room (Escapade, lamps and shadows) drawn through the game's world renderer. */
const room = async () => {
  const [{ LightingRenderer }, { WorldRenderer }, { createRun }, { parseLevel }, { lightingForLevel }] = await Promise.all([
    import('/src/games/jumping/lightingRender.ts'), import('/src/games/jumping/worldRenderer.ts'), import('/src/games/jumping/challenge.ts'),
    import('/src/games/jumping/level.ts'), import('/src/games/jumping/lightingDefinition.ts')])
  const level = parseLevel(await (await fetch('/levels/jumping/escapade.jump-level.json')).json()), run = createRun(level)
  const host = document.body.appendChild(document.createElement('div'))
  const canvas = host.appendChild(document.createElement('canvas'))
  const lighting = new LightingRenderer({ backend: 'canvas' }), renderer = new WorldRenderer(lighting, canvas, 'software'), ctx = canvas.getContext('2d')
  const glCanvas = canvas.nextElementSibling
  let advanced = 0
  const advance = lighting.advance.bind(lighting)
  lighting.advance = (...args) => { advanced++; return advance(...args) }
  const said = []
  for (const kind of ['info', 'warn', 'error']) {
    const original = console[kind]
    console[kind] = (...args) => { said.push(`${kind}: ${args.map(String).join(' ')}`); original(...args) }
  }
  /** One frame at `width` by `height`: who drew it, or the error it threw, and how many times lighting advanced. */
  const frame = (width = 640, height = 400) => {
    canvas.width = width; canvas.height = height
    const before = advanced
    try {
      const stats = renderer.render(ctx, run, lightingForLevel(level), { x: run.player.x - width / 4, y: run.player.y - height / 4, zoom: 2, width, height }, 1 / 60)
      return { by: stats?.renderer ?? stats?.backend, advanced: advanced - before }
    } catch (error) { return { threw: String(error.message ?? error), advanced: advanced - before } }
  }
  /** The last frame's pixels on WebGL's canvas, as a count of lit ones (not cleared, not black). */
  const lit = () => {
    const probe = document.createElement('canvas').getContext('2d', { willReadFrequently: true })
    probe.canvas.width = glCanvas.width; probe.canvas.height = glCanvas.height; probe.drawImage(glCanvas, 0, 0)
    const data = probe.getImageData(0, 0, glCanvas.width, glCanvas.height).data
    let n = 0
    for (let i = 0; i < data.length; i += 4) if (data[i + 3] && data[i] + data[i + 1] + data[i + 2] > 30) n++
    return n
  }
  return { renderer, lighting, host, frame, lit, glCanvas, said }
}

test('the 3D renderer draws again after its context is lost and restored, twice, and lighting advances once a frame throughout', async ({ page }) => {
  test.setTimeout(180_000)
  await page.goto('/lab/lighting-lab')
  await expect(page.locator('.lighting-lab-study')).toBeVisible({ timeout: 60_000 })
  const result = await page.evaluate(async room => {
    const { renderer, lighting, host, frame, lit, glCanvas, said } = await (0, eval)(`(${room})`)()
    try {
      if (!renderer.world3d) return { unavailable: true }
      const loss = glCanvas.getContext('webgl2').getExtension('WEBGL_lose_context')
      // Each event, and then a task later: the browser allows a restore only once the lost event's dispatch is over.
      const event = name => new Promise((resolve, reject) => {
        glCanvas.addEventListener(name, () => setTimeout(resolve), { once: true }); setTimeout(() => reject(new Error(`no ${name}`)), 10_000)
      })
      const out = { before: [frame(), frame()], cycles: [] }
      out.litBefore = lit()
      for (let cycle = 0; cycle < 2; cycle++) {
        const lost = event('webglcontextlost'); loss.loseContext(); await lost
        const during = [frame(), frame()]
        const restored = event('webglcontextrestored'); loss.restoreContext(); await restored
        const after = [frame(), frame(), frame()]
        out.cycles.push({ during, after, lit: lit(), declined: renderer.world3d.declined, shown: glCanvas.style.visibility })
      }
      out.said = said
      return out
    } finally { renderer.dispose(); lighting.dispose(); host.remove() }
  }, room.toString())
  await test.info().attach('loss', { body: JSON.stringify(result, null, 1), contentType: 'application/json' })
  test.skip(!!result.unavailable, 'WebGL 2 unavailable')
  for (const f of result.before) expect(f).toEqual({ by: '3d', advanced: 1 })
  expect(result.litBefore).toBeGreaterThan(1000)
  for (const [i, cycle] of result.cycles.entries()) {
    // Lost: the frame is Canvas's, and nothing throws.
    for (const f of cycle.during) expect(f.threw, `cycle ${i}`).toBeUndefined()
    for (const f of cycle.during) expect(f.advanced, `cycle ${i}`).toBe(1)
    // Restored: 3D again, a whole picture, on show.
    for (const f of cycle.after) expect(f, `cycle ${i}: ${JSON.stringify(cycle)}`).toEqual({ by: '3d', advanced: 1 })
    expect(cycle.declined).toBe(null)
    expect(cycle.shown).toBe('visible')
    expect(cycle.lit, `cycle ${i}`).toBeGreaterThan(result.litBefore * .9)
  }
})

test('a frame target the GPU cannot complete leaves a working picture, says why once, and 3D returns when it can be made', async ({ page }) => {
  test.setTimeout(180_000)
  await page.goto('/lab/lighting-lab')
  await expect(page.locator('.lighting-lab-study')).toBeVisible({ timeout: 60_000 })
  const result = await page.evaluate(async room => {
    const { renderer, lighting, host, frame, said } = await (0, eval)(`(${room})`)()
    const status = WebGL2RenderingContext.prototype.checkFramebufferStatus
    let failing = false
    // An incomplete framebuffer, as a driver out of memory or refusing a format would report it.
    WebGL2RenderingContext.prototype.checkFramebufferStatus = function (target) { return failing ? this.FRAMEBUFFER_INCOMPLETE_ATTACHMENT : status.call(this, target) }
    try {
      if (!renderer.world3d) return { unavailable: true }
      const out = { before: frame(320, 200) }
      failing = true
      // A resize asks for new targets: at allocation, and on the frames after it.
      out.failing = [frame(400, 250), frame(400, 250), frame(400, 250)]
      out.declined = renderer.world3d.declined
      failing = false
      // Today's renderer draws while 3D waits (FAILURE_WAIT, 120 frames), then 3D tries again, and draws.
      const waiting = []
      for (let i = 0; i < 125; i++) waiting.push(frame(420, 260))
      out.waited = waiting.findIndex(f => f.by === '3d')
      out.waiting = waiting.slice(0, out.waited)
      out.recovered = [frame(420, 260), frame(420, 260)]
      out.said = said.filter(line => /incomplete/.test(line))
      return out
    } finally { WebGL2RenderingContext.prototype.checkFramebufferStatus = status; renderer.dispose(); lighting.dispose(); host.remove() }
  }, room.toString())
  await test.info().attach('allocation', { body: JSON.stringify(result, null, 1), contentType: 'application/json' })
  test.skip(!!result.unavailable, 'WebGL 2 unavailable')
  expect(result.before).toEqual({ by: '3d', advanced: 1 })
  // Today's WebGL renderer cannot make its targets either here (every framebuffer fails): Canvas draws.
  for (const f of result.failing) {
    expect(f.threw, JSON.stringify(result)).toBeUndefined()
    expect(f.by, JSON.stringify(result)).toMatch(/canvas|gpu/)
    expect(f.advanced).toBe(1)
  }
  expect(result.declined).toBe('graphics failed: 3D frame target is incomplete.')
  // While 3D waits to try again, today's WebGL renderer draws (its targets can be made again).
  expect(result.waited, JSON.stringify(result.waiting.slice(-3))).toBeGreaterThanOrEqual(115)
  for (const f of result.waiting) expect(f).toEqual({ by: 'webgl', advanced: 1 })
  // Each renderer said why once, not every frame.
  expect(result.said, JSON.stringify(result.said)).toEqual([
    "warn: 3D renderer: graphics failed: 3D frame target is incomplete.; today's renderer draws until 3D can try again.",
    'warn: WebGL renderer: graphics failed: Frame target is incomplete.; Canvas draws the frame.'])
  for (const f of result.recovered) expect(f).toEqual({ by: '3d', advanced: 1 })
})

// On the GPU (JUMPING_WEBGL=1): the game itself, played with normal controls through two losses and restorations of
// its context and a failed frame target, without a reload. The run goes on, step for step, and 3D draws again.
test('a run played through two context losses and a failed frame target goes on without a reload, and 3D draws again', async ({ page }) => {
  test.setTimeout(240_000)
  const errors = [], said = []
  page.on('pageerror', error => errors.push(error.message))
  page.on('console', message => { if (/3D renderer|graphics/i.test(message.text())) said.push(message.text()) })
  await useLevelFixtures(page, [JSON.parse(readFileSync(new URL('../../public/levels/jumping/escapade.jump-level.json', import.meta.url), 'utf8'))])
  await page.clock.install({ time: new Date('2026-01-01T00:00:00Z') })
  await openLevelLink(page, { query: '?motionDebug=1', pauseAt: new Date('2026-01-01T01:00:00Z') })
  await finishJumpingEntrance(page)
  const has3d = await page.evaluate(() => !!window.jumpingWorld3D)
  test.skip(!has3d, 'The 3D renderer needs hardware WebGL (JUMPING_WEBGL=1)')
  await page.evaluate(() => {
    window.sameRun = true
    const canvas = document.querySelector('.jumping-webgl-canvas')
    window.loss = canvas.getContext('webgl2').getExtension('WEBGL_lose_context')
    window.contextEvents = []
    for (const name of ['webglcontextlost', 'webglcontextrestored']) canvas.addEventListener(name, () => window.contextEvents.push(name))
    const status = WebGL2RenderingContext.prototype.checkFramebufferStatus
    window.failTargets = false
    WebGL2RenderingContext.prototype.checkFramebufferStatus = function (target) { return window.failTargets ? this.FRAMEBUFFER_INCOMPLETE_ATTACHMENT : status.call(this, target) }
  })
  const state = () => page.evaluate(() => ({ frames: window.jumpingWorld3D.frames, declined: window.jumpingWorld3D.declined, sameRun: window.sameRun,
    time: window.jumpingMotion.read().recent.at(-1)?.time, shown: document.querySelector('.jumping-webgl-canvas').style.visibility }))
  const run = async ms => { for (let t = 0; t < ms; t += 16) await page.clock.runFor(16) }
  const phases = []
  await page.keyboard.down('ArrowRight')
  await run(320); phases.push({ phase: 'start', ...await state() })
  for (let cycle = 0; cycle < 2; cycle++) {
    await page.evaluate(() => window.loss.loseContext())
    await expect.poll(() => page.evaluate(() => window.contextEvents.at(-1))).toBe('webglcontextlost')
    await run(320); phases.push({ phase: `lost ${cycle}`, ...await state() })
    await page.evaluate(() => window.loss.restoreContext())
    await expect.poll(() => page.evaluate(() => window.contextEvents.at(-1))).toBe('webglcontextrestored')
    await run(320); phases.push({ phase: `restored ${cycle}`, ...await state() })
  }
  // A failed target: a resize asks for new ones.
  await page.evaluate(() => { window.failTargets = true })
  await page.setViewportSize({ width: 1200, height: 760 })
  await run(320); phases.push({ phase: 'failing', ...await state() })
  await page.evaluate(() => { window.failTargets = false })
  await page.setViewportSize({ width: 1280, height: 800 })
  // 3D waits 120 frames before it tries again (frame3d.ts FAILURE_WAIT); today's renderer draws meanwhile.
  await run(2400); phases.push({ phase: 'recovered', ...await state() })
  await run(320); phases.push({ phase: 'drawing', ...await state() })
  await page.keyboard.up('ArrowRight')
  await page.screenshot({ path: test.info().outputPath('recovered.png') })
  await test.info().attach('phases', { body: JSON.stringify({ phases, said, errors }, null, 1), contentType: 'application/json' })
  expect(errors).toEqual([])
  for (const p of phases) expect(p.sameRun, p.phase).toBe(true)
  // The run went on through every phase, a physics step at a time: 20 frames of 16 ms are 0.32 s of play.
  for (let i = 1; i < phases.length; i++) {
    const played = phases[i].phase === 'recovered' ? 2.4 : .32
    expect(Math.abs(phases[i].time - phases[i - 1].time - played), phases[i].phase).toBeLessThanOrEqual(1 / 120 + 1e-6)
  }
  // 3D drew all 20 frames after each restore and at the end, and is on show.
  for (const i of [2, 4, 7]) {
    expect(phases[i].frames - phases[i - 1].frames, phases[i].phase).toBe(20)
    expect(phases[i].declined, phases[i].phase).toBe(null)
    expect(phases[i].shown, phases[i].phase).toBe('visible')
  }
  expect(phases[5].declined).toBe('graphics failed: 3D frame target is incomplete.')
  expect(phases[6].frames).toBeGreaterThan(phases[5].frames)
  // Each loss and restoration said so; the failure was said once.
  expect(said.filter(text => /context lost/.test(text)).length).toBe(2)
  expect(said.filter(text => /context restored; drawing in 3D again/.test(text)).length).toBe(2)
  expect(said.filter(text => /3D frame target is incomplete/.test(text)).length).toBe(1)
  expect(phases.at(-1).shown).toBe('visible')
})
