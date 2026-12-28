import { test, expect } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { readBuiltinLevel } from '../helpers/jumping-builtin-levels.mjs'
import { finishJumpingEntrance, openLevelLink, useLevelFixtures } from './helpers/jumpingLevels.mjs'

// Stabilization item 3 (docs/jumping-3d-stabilization.md): art the recorder cannot take is left out on its own; the
// rest of the frame, drawn after it, is kept, and the frame stays in 3D. EVA is the room that once flickered between
// the renderers over a floating robot's booster puff (docs/jumping-3d-renderer.md, "No frame goes back to today's
// renderer over one piece of art").

/** In the page: EVA, simulated to the first tick a floating robot's boots puff, and a 3D frame of it. */
const evaFrame = async () => {
  const [{ LightingRenderer }, { WorldRenderer }, { createRun, stepRun }, { parseLevel }, { lightingForLevel }, { NEUTRAL_INPUT }, { footBoosters }, { GlRecorder }] = await Promise.all([
    import('/src/games/jumping/lightingRender.ts'), import('/src/games/jumping/worldRenderer.ts'), import('/src/games/jumping/challenge.ts'),
    import('/src/games/jumping/level.ts'), import('/src/games/jumping/lightingDefinition.ts'), import('/src/games/jumping/model.ts'),
    import('/src/games/jumping/airBoosters.ts'), import('/src/games/jumping/webgl/recorder.ts')])
  const level = parseLevel(await (await fetch('/levels/jumping/eva.jump-level.json')).json()), run = createRun(level)
  // Walk into the weightless plate, kick off, steer, then let go: the boots puff to trim the drift.
  const right = { ...NEUTRAL_INPUT, move: 1 }, jump = { ...right, jump: true }
  let puffs = 0
  for (let t = 0; t < 120 * 10 && !puffs; t++) {
    stepRun(run, t < 240 ? right : t < 276 ? jump : t < 360 ? right : NEUTRAL_INPUT)
    puffs = footBoosters(run.player).filter(jet => jet.puff !== undefined).length
  }
  const host = document.body.appendChild(document.createElement('div'))
  const canvas = host.appendChild(document.createElement('canvas')); canvas.width = 640; canvas.height = 400
  const lighting = new LightingRenderer({ backend: 'canvas' }), renderer = new WorldRenderer(lighting, canvas, 'software'), ctx = canvas.getContext('2d')
  const glCanvas = canvas.nextElementSibling, probe = document.createElement('canvas').getContext('2d', { willReadFrequently: true })
  probe.canvas.width = 640; probe.canvas.height = 400
  const view = { x: run.player.x - 160, y: run.player.y - 100, zoom: 2, width: 640, height: 400 }
  /** The frame's pixels, its recording, and what was said in the console while it was drawn. */
  const draw = () => {
    let recorder = null
    const mesh = GlRecorder.prototype.mesh
    GlRecorder.prototype.mesh = function (name) { if (this.canvas) recorder = this; return mesh.call(this, name) }
    const said = [], warn = console.warn, info = console.info
    console.warn = (...args) => { said.push(String(args[0])); warn(...args) }; console.info = (...args) => { said.push(String(args[0])); info(...args) }
    try {
      const stats = renderer.render(ctx, run, lightingForLevel(level), view, 1 / 120)
      probe.clearRect(0, 0, 640, 400); probe.drawImage(glCanvas, 0, 0)
      return { stats, pixels: probe.getImageData(0, 0, 640, 400).data, recorder, said }
    } finally { GlRecorder.prototype.mesh = mesh; console.warn = warn; console.info = info }
  }
  return { renderer, lighting, host, draw, puffs, GlRecorder, run }
}

test('a gradient the recorder cannot take is left out of a 3D frame of EVA\'s booster puffs, and the rest of the frame is drawn as without it', async ({ page }) => {
  test.setTimeout(120_000)
  await page.goto('/lab/lighting-lab')
  await expect(page.locator('.lighting-lab-study')).toBeVisible({ timeout: 60_000 })
  const result = await page.evaluate(async evaFrame => {
    const { renderer, lighting, host, draw, puffs, GlRecorder } = await (0, eval)(`(${evaFrame})`)()
    try {
      if (!renderer.world3d) return { unavailable: true }
      const plain = draw()
      // Mid-frame, before the first solid, the art takes an unsupported radial gradient (as the booster puff once did)
      // inside a save, clip and transform, and fills with it.
      const mesh = GlRecorder.prototype.mesh
      GlRecorder.prototype.mesh = function (name) {
        if (!this.injected) {
          this.injected = true
          const ctx = this.asContext()
          ctx.save(); ctx.beginPath(); ctx.rect(0, 0, 4000, 4000); ctx.clip(); ctx.translate(10, 10); ctx.globalAlpha = .5
          const gas = ctx.createRadialGradient(0, 0, 0, 0, 0, 40); gas.addColorStop(0, '#fff'); ctx.fillStyle = gas
          ctx.beginPath(); ctx.arc(0, 0, 40, 0, Math.PI * 2); ctx.fill(); ctx.restore()
        }
        return mesh.call(this, name)
      }
      let injected, again
      try { injected = draw(); again = draw() } finally { GlRecorder.prototype.mesh = mesh }
      const differing = (a, b) => { let n = 0; for (let i = 0; i < a.length; i += 4) if (a[i] !== b[i] || a[i + 1] !== b[i + 1] || a[i + 2] !== b[i + 2]) n++; return n }
      const kinds = recorder => recorder.ops.filter(op => op.kind !== 'clip' && op.kind !== 'unclip').length
      const puffFills = recorder => recorder.ops.filter(op => op.kind === 'fill' && op.paint.kind === 'color' && op.paint.rgba.join() === [0xff, 0xfc, 0xf6, 0xff].map(v => v / 255).join()).length
      return {
        puffs, renderer: [plain.stats?.renderer, injected.stats?.renderer, again.stats?.renderer],
        declined: renderer.world3d.declined, frames: renderer.world3d.frames,
        ops: [kinds(plain.recorder), kinds(injected.recorder)], puffFills: [puffFills(plain.recorder), puffFills(injected.recorder)],
        reasons: [[...plain.recorder.reasons], [...injected.recorder.reasons]],
        differing: differing(plain.pixels, injected.pixels), said: [plain.said, injected.said, again.said],
      }
    } finally { renderer.dispose(); lighting.dispose(); host.remove() }
  }, evaFrame.toString())
  await test.info().attach('containment', { body: JSON.stringify(result, null, 1), contentType: 'application/json' })
  test.skip(!!result.unavailable, 'WebGL 2 unavailable')
  expect(result.puffs).toBe(2)
  // Every frame drawn by the 3D renderer: none handed back, none declined.
  expect(result.renderer).toEqual(['3d', '3d', '3d'])
  expect(result.declined).toBe(null)
  expect(result.frames).toBe(3)
  // The booster's flat puffs are drawn in both; the gradient's fill alone is left out, and nothing after it.
  expect(result.puffFills[0]).toBe(2)
  expect(result.puffFills[1]).toBe(2)
  expect(result.ops[1]).toBe(result.ops[0])
  expect(result.reasons).toEqual([[], ['gradient']])
  expect(result.differing).toBe(0)
  // Said once, as left out (not as a fallback), and not again on the next frame.
  expect(result.said[0]).toEqual([])
  expect(result.said[1]).toEqual(['3D renderer: left out art it cannot draw (gradient).'])
  expect(result.said[2]).toEqual([])
})

// Today's WebGL renderer keeps its contract: a frame with art it cannot take goes to Canvas whole, never half drawn.
// Its booster puffs are gradients (it draws them as Canvas does), so a puff frame is Canvas's; without puffs it is WebGL's.
test("today's WebGL renderer still leaves a whole frame with an unsupported gradient to Canvas", async ({ page }) => {
  test.setTimeout(120_000)
  await page.goto('/lab/lighting-lab')
  await expect(page.locator('.lighting-lab-study')).toBeVisible({ timeout: 60_000 })
  const result = await page.evaluate(async evaFrame => {
    const { renderer, lighting, host, GlRecorder, run } = await (0, eval)(`(${evaFrame})`)()
    const [{ lightingForLevel }, { nightModeEnabled }, { stepRun }, { NEUTRAL_INPUT }, { footBoosters }] = await Promise.all([
      import('/src/games/jumping/lightingDefinition.ts'), import('/src/games/jumping/ambientLight.ts'), import('/src/games/jumping/challenge.ts'),
      import('/src/games/jumping/model.ts'), import('/src/games/jumping/airBoosters.ts')])
    try {
      if (!renderer.webgl) return { unavailable: true }
      const frame = () => {
        const view = { x: run.player.x - 160, y: run.player.y - 100, zoom: 2, width: 640, height: 400 }
        const advanced = lighting.advance(lightingForLevel(run.level), run, 1 / 120)
        const stats = renderer.webgl.render(run, view, advanced.lighting, lighting.casters(run, nightModeEnabled(advanced.lighting), 'structural'), advanced.sources)
        return stats?.backend ?? renderer.webgl.declined
      }
      const puff = frame()
      for (let t = 0; t < 1200 && footBoosters(run.player).length; t++) stepRun(run, NEUTRAL_INPUT)
      const still = frame()
      const scene = GlRecorder.prototype.scene
      GlRecorder.prototype.scene = function (name) {
        if (this.canvas) { const ctx = this.asContext(); ctx.fillStyle = ctx.createRadialGradient(0, 0, 0, 0, 0, 9); ctx.fillRect(0, 0, 9, 9) }
        return scene.call(this, name)
      }
      let injected
      try { injected = frame() } finally { GlRecorder.prototype.scene = scene }
      return { puff, still, injected }
    } finally { renderer.dispose(); lighting.dispose(); host.remove() }
  }, evaFrame.toString())
  test.skip(!!result.unavailable, 'WebGL 2 unavailable')
  expect(result).toEqual({ puff: 'gradient', still: 'webgl', injected: 'gradient' })
})

// On the GPU (JUMPING_WEBGL=1): EVA played with normal controls, through burns and trim puffs. Every animation frame is
// a 3D frame, and none is handed to today's renderer.
test('EVA played with normal controls through booster burns and puffs stays in 3D every frame', async ({ page }) => {
  test.setTimeout(120_000)
  const said = []
  page.on('console', message => { if (/3D renderer/.test(message.text())) said.push(message.text()) })
  await useLevelFixtures(page, [JSON.parse(readFileSync(new URL('../../public/levels/jumping/eva.jump-level.json', import.meta.url), 'utf8'))])
  await page.clock.install({ time: new Date('2026-01-01T00:00:00Z') })
  await openLevelLink(page, { pauseAt: new Date('2026-01-01T01:00:00Z') })
  await finishJumpingEntrance(page)
  const has3d = await page.evaluate(() => !!window.jumpingWorld3D)
  test.skip(!has3d, 'The 3D renderer needs hardware WebGL (JUMPING_WEBGL=1)')
  await page.evaluate(async () => {
    const { footBoosters } = await import('/src/games/jumping/airBoosters.ts')
    const { GlRecorder } = await import('/src/games/jumping/webgl/recorder.ts')
    // What each 3D frame recorded of the boots: flat puffs and plumes, by their colours (airBoosters.ts).
    window.boosterOps = { puff: 0, plume: 0 }
    const fill = GlRecorder.prototype.fill
    GlRecorder.prototype.fill = function (...args) {
      const style = this.fillStyle
      if (style === '#fffcf6') window.boosterOps.puff++
      if (style === '#ecd4ad') window.boosterOps.plume++
      return fill.apply(this, args)
    }
    window.footBoosters = footBoosters
  })
  const frames = () => page.evaluate(() => ({ drawn: window.jumpingWorld3D.frames, declined: window.jumpingWorld3D.declined }))
  const start = await frames()
  const steps = []
  const advance = async (ms, keys = []) => {
    for (const key of keys) await page.keyboard.down(key)
    for (let t = 0; t < ms; t += 16) {
      await page.clock.runFor(16)
      steps.push(await frames())
    }
    for (const key of keys) await page.keyboard.up(key)
  }
  await advance(2000, ['ArrowRight'])
  await advance(300, ['ArrowRight', 'Space'])
  await advance(700, ['ArrowRight'])
  // Let go: the drift slows, and the boots puff to trim it.
  await advance(5000)
  const ops = await page.evaluate(() => window.boosterOps)
  await page.screenshot({ path: test.info().outputPath('eva-3d.png') })
  await test.info().attach('eva', { body: JSON.stringify({ start, end: steps.at(-1), ops, said }, null, 1), contentType: 'application/json' })
  // Each 16 ms advance is one animation frame, and the 3D renderer drew it.
  let previous = start.drawn
  for (const [i, step] of steps.entries()) {
    expect(step.drawn, `frame ${i}`).toBe(previous + 1)
    expect(step.declined, `frame ${i}`).toBe(null)
    previous = step.drawn
  }
  expect(ops.plume).toBeGreaterThan(0)
  expect(ops.puff).toBeGreaterThan(0)
  expect(said.filter(text => /today's renderer draws/.test(text))).toEqual([])
})

test('scene failures fall back through WebGL to Canvas with one lighting advance per frame', async ({ page }) => {
  await page.goto('/?renderer=3d')
  const frames = await page.evaluate(async () => {
    const [{ WorldRenderer }, { LightingRenderer }, { createRun }, { blankTrial }, { lightingForLevel }] = await Promise.all([
      import('/src/games/jumping/worldRenderer.ts'), import('/src/games/jumping/lightingRender.ts'),
      import('/src/games/jumping/challenge.ts'), import('/src/games/jumping/level.ts'), import('/src/games/jumping/lightingDefinition.ts'),
    ])
    const canvas = document.body.appendChild(document.createElement('canvas')), ctx = canvas.getContext('2d')
    const lighting = new LightingRenderer({ backend: 'canvas' }), renderer = new WorldRenderer(lighting, canvas, 'software')
    const run = createRun(blankTrial()), frames = []
    let advances = 0, scenes = 0, webgl = 0
    const advance = lighting.advance.bind(lighting)
    lighting.advance = (...args) => { advances++; return advance(...args) }
    renderer.world3d.render = () => { scenes++; throw new Error('3d scene') }
    // Once 3D is retired, a temporary WebGL decline must still be retried
    // on a stationary screen. A second scene failure retires WebGL too.
    renderer.webgl.render = () => {
      if (++webgl === 1) { renderer.webgl.declined = 'temporary target failure'; return null }
      throw new Error('webgl scene')
    }
    try {
      for (let i = 0; i < 3; i++) {
        const stats = renderer.render(ctx, run, lightingForLevel(run.level), { x: 0, y: 800, width: 300, height: 150, zoom: 1 }, 1 / 60)
        frames.push([stats.backend, advances, scenes, webgl, renderer.retryingFrame(run)])
      }
    } finally { renderer.dispose(); lighting.dispose(); canvas.remove() }
    return frames
  })
  expect(frames).toEqual([['canvas', 1, 1, 1, true], ['canvas', 2, 1, 2, false], ['canvas', 3, 1, 2, false]])
})

test('a draw failure pauses a live run and Resume draws more frames', async ({ page }) => {
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  await useLevelFixtures(page, [readBuiltinLevel('d810f5f5-1a01-431f-804b-575b1b731a3d')])
  await openLevelLink(page, { query: '?renderer=canvas' })
  await expect(page.locator('.jumping-game > canvas[role="img"]')).toBeFocused({ timeout: 20000 })
  await expect(page.locator('.jumping-game[aria-busy="true"]')).toHaveCount(0)
  await page.evaluate(async () => {
    const { WorldRenderer } = await import('/src/games/jumping/worldRenderer.ts')
    const draw = WorldRenderer.prototype.render
    window.framesAfterFailure = 0
    let fail = true
    WorldRenderer.prototype.render = function (...args) {
      if (fail) { fail = false; throw new Error('injected draw failure') }
      const result = draw.apply(this, args)
      window.framesAfterFailure++
      return result
    }
  })
  const reason = page.getByText('Could not draw this frame. Resume to try again.')
  await expect(reason).toBeVisible()
  await page.getByRole('button', { name: 'Resume', exact: true }).click()
  await expect(reason).toBeHidden()
  const count = await page.evaluate(() => window.framesAfterFailure)
  await expect.poll(() => page.evaluate(() => window.framesAfterFailure)).toBeGreaterThan(count + 2)
  await page.keyboard.press('Escape')
  await expect(page.getByRole('button', { name: 'Resume', exact: true })).toBeVisible()
  expect(errors).toEqual([])
})
