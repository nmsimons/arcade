import { test, expect } from './helpers/test.mjs'
import { readFileSync } from 'node:fs'
import { blankTrial, levelProblems } from '../../src/games/jumping/level.ts'
import { finishJumpingEntrance, restartFromPause, useLevelFixtures } from './helpers/jumpingLevels.mjs'

const motion = page => page.evaluate(() => window.jumpingMotion.read().recent.at(-1))

test('direction slightly before Space still jumps sideways off a ladder', async ({ page }, info) => {
  test.setTimeout(120000)
  const file = { ...blankTrial(), id: 'ladder-departure-browser', name: 'Ladder departure',
    width: 1000, height: 900, floor: 800, timing: 'untimed', entrance: { x: 400, y: 800 }, goal: { x: 900, y: 800, flipX: true },
    platforms: [{ x: 200, y: 200, w: 500, h: 50 }],
    climbables: { ladders: [{ x: 400, top: 200, bottom: 800, platform: -1, side: 1 }], ropes: [] } }
  expect(levelProblems(file)).toEqual([])
  await useLevelFixtures(page, [file])
  await page.clock.install({ time: new Date('2026-10-29T12:00:00Z') })
  await page.goto('/lab/library?motionDebug=1&renderControl=1')
  const play = page.getByRole('button', { name: 'Play Ladder departure', exact: true })
  await expect(play).toBeEnabled(); await page.clock.pauseAt(new Date('2026-10-29T13:00:00Z'))
  await play.click(); await finishJumpingEntrance(page)
  await page.keyboard.down('ArrowUp'); await page.clock.runFor(800); await page.keyboard.up('ArrowUp')
  await page.clock.runFor(200)
  const grip = await motion(page)
  expect(grip.signals.mode).toBe('ladder')
  await page.keyboard.down('ArrowRight'); await page.clock.runFor(64)
  expect((await motion(page)).signals.mode).toBe('free')
  await page.keyboard.down('Space'); await page.clock.runFor(120)
  await page.keyboard.up('Space'); await page.keyboard.up('ArrowRight')
  const jumping = await motion(page)
  expect(jumping.x).toBeGreaterThan(grip.x + 35)
  expect(jumping.y).toBeLessThan(grip.y - 35)
  expect(jumping.signals.mode).toBe('free')
  await page.locator('.jumping-game > canvas[role="img"]').screenshot({ path: info.outputPath('ladder-sideways-jump.png') })
})

test('a ladder flush with its deck lowers the player onto the first real rung', async ({ page }, info) => {
  test.setTimeout(120000)
  const file = { ...blankTrial(), id: 'top-rung-browser', name: 'Top rung descent',
    width: 1000, height: 900, floor: 800, timing: 'untimed', entrance: { x: 400, y: 200 }, goal: { x: 900, y: 800, flipX: true },
    platforms: [{ x: 250, y: 200, w: 300, h: 30 }],
    climbables: { ladders: [{ x: 400, top: 200, bottom: 800, platform: -1, side: 1 }], ropes: [] } }
  expect(levelProblems(file)).toEqual([])
  const errors = []; page.on('pageerror', error => errors.push(error.message))
  await useLevelFixtures(page, [file])
  await page.clock.install({ time: new Date('2026-01-01T00:00:00Z') })
  await page.goto('/lab/library?motionDebug=1&renderControl=1')
  await page.locator('.jumping-level-card[aria-pressed=true]').filter({ hasText: file.name }).click()
  await expect(page.locator('.jumping-game > canvas[role="img"]')).toBeFocused({ timeout: 30000 })
  await expect(page.locator('.jumping-game[aria-busy="true"]')).toHaveCount(0)
  await page.clock.pauseAt(new Date('2026-01-01T01:00:00Z'))
  await restartFromPause(page)
  await page.keyboard.down('ArrowDown'); await page.clock.runFor(240); await page.keyboard.up('ArrowDown')
  const lowering = await motion(page)
  expect(lowering.signals.mode).toBe('ladder'); expect(lowering.y).toBeGreaterThan(220)
  await page.locator('.jumping-game > canvas[role="img"]').screenshot({ path: info.outputPath('top-rung-lowering.png') })
  await page.clock.runFor(250)
  expect((await motion(page)).y).toBeCloseTo(lowering.y, 5)
  await page.keyboard.down('ArrowDown'); await page.clock.runFor(500); await page.keyboard.up('ArrowDown')
  expect((await motion(page)).y).toBeGreaterThan(270)
  await page.locator('.jumping-game > canvas[role="img"]').screenshot({ path: info.outputPath('top-rung-climbing.png') })
  await page.keyboard.down('ArrowUp'); await page.clock.runFor(2400); await page.keyboard.up('ArrowUp')
  expect((await motion(page)).y).toBe(200); expect((await motion(page)).signals.grounded).toBe(true)
  expect(errors).toEqual([])
})

function throughDeckLevel() {
  return { ...blankTrial(), id: 'foreground-ladder-browser', name: 'Foreground ladder',
    width: 1000, height: 900, floor: 800, timing: 'untimed', entrance: { x: 400, y: 800 }, goal: { x: 900, y: 800, flipX: true },
    platforms: [{ x: 0, y: 500, w: 1000, h: 100 }, { x: 0, y: 200, w: 1000, h: 120 }],
    climbables: { ladders: [{ x: 400, top: 130, bottom: 800, platform: -1, side: 1 }], ropes: [] } }
}

test('normal controls climb through decks, stop on the upper landing and deliberately descend', async ({ page }, info) => {
  test.setTimeout(120000)
  const file = throughDeckLevel()
  const errors = []; page.on('pageerror', error => errors.push(error.message))
  expect(levelProblems(file)).toEqual([])
  await useLevelFixtures(page, [file])
  await page.clock.install({ time: new Date('2026-01-01T00:00:00Z') })
  await page.goto('/lab/library?motionDebug=1&renderControl=1')
  const card = page.locator('.jumping-level-card[aria-pressed=true]').filter({ hasText: file.name })
  await expect(card).toBeVisible({ timeout: 15000 })
  await card.click()
  await expect(page.locator('.jumping-game > canvas[role="img"]')).toBeFocused({ timeout: 30000 }).catch(error => {
    throw new Error(`${error.message}\nPage errors: ${JSON.stringify(errors)}`)
  })
  await expect(page.locator('.jumping-game[aria-busy="true"]')).toHaveCount(0)
  await page.clock.pauseAt(new Date('2026-01-01T01:00:00Z'))
  await restartFromPause(page)
  await page.keyboard.down('ArrowUp'); await page.clock.runFor(3100)
  const inside = await motion(page)
  expect(inside.signals.mode).toBe('ladder'); expect(inside.y).toBeGreaterThan(500); expect(inside.y).toBeLessThan(600)
  await page.screenshot({ path: info.outputPath('ladder-through-deck.png') })
  await page.keyboard.down('Space'); await page.clock.runFor(100); await page.keyboard.up('Space')
  expect((await motion(page)).signals.mode).toBe('ladder')
  await page.clock.runFor(5800); await page.keyboard.up('ArrowUp')
  const top = await motion(page)
  expect(top.y).toBe(200); expect(top.signals.grounded).toBe(true); expect(top.signals.mode).toBe('free')
  await page.screenshot({ path: info.outputPath('ladder-top-standing.png') })
  await page.keyboard.down('ArrowDown'); await page.clock.runFor(1500); await page.keyboard.up('ArrowDown')
  const descending = await motion(page)
  expect(descending.signals.mode).toBe('ladder'); expect(descending.y).toBeGreaterThan(300)
  const descentStep = await page.evaluate(() => {
    const samples = window.jumpingMotion.read().recent
    return Math.max(...samples.slice(1).map((sample, i) => Math.abs(sample.y - samples[i].y)))
  })
  expect(descentStep).toBeLessThan(4)
  await page.keyboard.down('ArrowDown'); await page.clock.runFor(5000); await page.keyboard.up('ArrowDown')
  expect((await motion(page)).y).toBe(800)
  expect((await motion(page)).signals.grounded).toBe(true)
  await page.keyboard.down('Space'); await page.keyboard.down('ArrowUp'); await page.clock.runFor(250)
  expect((await motion(page)).signals.mode).toBe('ladder')
  await page.keyboard.up('Space'); await page.clock.runFor(200); await page.keyboard.up('ArrowUp')
  await page.keyboard.down('Space'); await page.clock.runFor(32); await page.keyboard.up('Space')
  expect((await motion(page)).signals.mode).not.toBe('ladder')
  expect(errors).toEqual([])
})

test('a captured scaffold lets a fresh player step off at a formerly slotted intermediate deck', async ({ page }, info) => {
  test.setTimeout(120000)
  // Preserve the overlap reproduction from 36a309b as Studio renames or edits maps.
  const file = JSON.parse(readFileSync(new URL('../fixtures/jumping/ladder-scaffold-exit.json', import.meta.url), 'utf8'))
  // Keep this exact overlap check independent of the hunter's shot timing.
  // Fresh-start course recordings separately retain each authored Rbot.
  file.robots = []
  const ladder = file.climbables.ladders.find(l => l.name === 'Left lower ladder')
  const deck = file.platforms.find(p => p.name === 'Left lower deck')
  await useLevelFixtures(page, [file])
  await page.clock.install({ time: new Date('2026-01-01T00:00:00Z') })
  await page.goto('/lab/library?motionDebug=1&renderControl=1')
  await page.locator('.jumping-level-card[aria-pressed=true]').click()
  await expect(page.locator('.jumping-game > canvas[role="img"]')).toBeFocused({ timeout: 30000 })
  await expect(page.locator('.jumping-game[aria-busy="true"]')).toHaveCount(0)
  await page.clock.pauseAt(new Date('2026-01-01T01:00:00Z'))
  await restartFromPause(page)
  await page.keyboard.down('ArrowRight'); await page.keyboard.down('ArrowUp')
  await page.clock.runFor(600); await page.keyboard.up('ArrowRight')
  expect((await motion(page)).signals.mode).toBe('ladder')
  // Stop while the boots still overlap the intermediate deck's top.
  await expect.poll(async () => {
    await page.clock.runFor(32)
    return (await motion(page)).y
  }, { intervals: [0], timeout: 30000 }).toBeLessThan(deck.y + 13)
  await page.keyboard.up('ArrowUp'); await page.keyboard.down('ArrowRight')
  await page.clock.runFor(250); await page.keyboard.up('ArrowRight')
  const exit = await motion(page)
  expect(exit.signals.mode).toBe('free'); expect(exit.signals.grounded).toBe(true)
  expect(exit.y).toBe(deck.y); expect(exit.x).toBeGreaterThan(ladder.x + 15)
  await page.screenshot({ path: info.outputPath('triple-scaffold-intermediate-exit.png') })
})


test('3D ladder depth keeps the climber behind the whole deck face and visible on both sides', async ({ page }) => {
  await page.goto('/tests/fixtures/jumping/lighting-prototype.json')
  const result = await page.evaluate(async file => {
    const { createRun, stepRun } = await import('/tests/helpers/jumping-active-run.mjs')
    const { parseLevel } = await import('/src/games/jumping/level.ts')
    const { NEUTRAL_INPUT } = await import('/src/games/jumping/model.ts')
    const { WorldRenderer } = await import('/src/games/jumping/worldRenderer.ts')
    const { LightingRenderer } = await import('/src/games/jumping/lightingRender.ts')
    const { lightingForLevel } = await import('/src/games/jumping/lightingDefinition.ts')
    const run = createRun(parseLevel(file)), lights = lightingForLevel(run.level)
    const view = { x: 340, y: 360, width: 240, height: 760, zoom: 2, restZoom: 2 }
    const canvas = Object.assign(document.createElement('canvas'), { width: view.width, height: view.height })
    document.body.appendChild(canvas)
    const renderer = new WorldRenderer(new LightingRenderer(), canvas, 'hardware')
    try {
      if (!renderer.world3d) return null
      const ctx = canvas.getContext('2d', { willReadFrequently: true })
      let reference, changed = 0
      const frames = []
      for (const height of [700, 620, 580, 530, 480]) {
        for (let i = 0; i < 500 && run.player.y > height; i++) stepRun(run, { ...NEUTRAL_INPUT, climb: true })
        if (run.player.y > height) throw Error('climb stalled')
        const frame = renderer.render(ctx, run, lights, view, .5)
        if (frame.renderer !== '3d') throw Error('3D frame declined')
        ctx.drawImage(canvas.nextElementSibling, 0, 0)
        // The deck spans y=500..600. Its front face cannot change when a limb crosses behind it.
        const face = ctx.getImageData(92, 306, 56, 150).data
        reference ??= face
        changed += face.reduce((n, v, i) => n + Number(Math.abs(v - reference[i]) > 2), 0)
        frames.push(ctx.getImageData(94, 0, 52, view.height).data)
      }
      // At y=580 the deck hides the climber. Compare the exposed ladder above
      // and below the deck against that empty view to locate the grey shell.
      const visible = (frame, top, bottom) => {
        let count = 0
        for (let i = top * 52 * 4; i < bottom * 52 * 4; i += 4)
          if (Math.abs(frames[frame][i] - frames[2][i]) > 24) count++
        return count
      }
      const green = frames.some(pixels => pixels.some((v, i) => i % 4 === 1 && v - pixels[i - 1] > 24 && v - pixels[i + 1] > 32))
      return { changed, green, below: visible(0, 500, 700), above: visible(4, 80, 260) }
    } finally { renderer.dispose() }
  }, throughDeckLevel())
  test.skip(!result, 'Requires hardware WebGL')
  expect(result.changed).toBe(0)
  expect(result.green).toBe(false)
  expect(result.below).toBeGreaterThan(100)
  expect(result.above).toBeGreaterThan(100)
})
