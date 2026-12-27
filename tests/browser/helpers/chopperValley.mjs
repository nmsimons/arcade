import { expect } from '@playwright/test'
import { advanceSimulation } from './simulation.mjs'
import { saveKey } from '../../../src/games/chopperValley/savedDay.ts'
import { conversation, spokenLine } from '../../../src/games/chopperValley/summerDialogue.ts'
import { summerMorning } from '../../../src/games/chopperValley/workingDay.ts'

// A focused control can still have its outline painted over by a sibling.
// Sample the middle of each edge in the composited frame, away from rounded corners.
export async function expectFocusRing(control) {
  await expect(control).toBeFocused()
  const { x, y, width, height } = await control.boundingBox()
  // Round both edges independently, as the browser does for fractional grids.
  const clip = {
    x: Math.round(x) - 8, y: Math.round(y) - 8,
    width: Math.round(x + width) - Math.round(x) + 16, height: Math.round(y + height) - Math.round(y) + 16,
  }
  const png = await control.page().screenshot({ clip, scale: 'css' })
  const edges = await control.evaluate(async (element, data) => {
    const style = getComputedStyle(element)
    const thickness = parseFloat(style.outlineWidth)
    const inset = 8 - parseFloat(style.outlineOffset) - thickness / 2
    const image = new Image()
    image.src = 'data:image/png;base64,' + data
    await image.decode()
    const canvas = document.createElement('canvas')
    const w = canvas.width = image.width, h = canvas.height = image.height
    const ctx = canvas.getContext('2d')
    ctx.drawImage(image, 0, 0)
    const rgb = style.outlineColor.match(/\d+/g).map(Number)
    const painted = (x, y) => {
      const pixel = ctx.getImageData(Math.floor(x), Math.floor(y), 1, 1).data
      return thickness > 0 && rgb.every((v, i) => Math.abs(pixel[i] - v) < 5)
    }
    // Allow a pixel of rasterization variance at the edge.
    const offsets = [inset - 1, inset, inset + 1]
    return {
      left: offsets.some(i => painted(i, h / 2)), right: offsets.some(i => painted(w - i, h / 2)),
      top: offsets.some(i => painted(w / 2, i)), bottom: offsets.some(i => painted(w / 2, h - i)),
    }
  }, png.toString('base64'))
  expect(edges).toEqual({ left: true, right: true, top: true, bottom: true })
}

// A new summer opens on the road in, the evening before. Tests of the
// working day start from the first morning, as if that evening were over.
export async function startOnDayOne(page, seed = 7) {
  const morning = summerMorning(seed)
  delete morning.season.plan // The game writes the plan from the story it serves.
  await page.addInitScript(([key, data]) => {
    if (!localStorage.getItem(key)) localStorage.setItem(key, data)
  }, [saveKey, JSON.stringify({ morning })])
}

// Pause at a known instant. WebGL startup on a software renderer can take
// longer than the interval between sampling Date.now and scheduling a pause.
export async function installFlightClock(page, { deferFirstDraw = false } = {}) {
  await page.clock.install({ time: new Date('2026-01-01T00:00:00Z') })
  // For routes that open onto a full valley, let the HUD signal readiness
  // before the software GPU draws. The first advanceFlight presents the view.
  await page.addInitScript(paused => { window.flightRendering = { paused } }, deferFirstDraw)
}

export async function installFlightPad(page, id = 'pilot') {
  await page.addInitScript(id => {
    window.testPad = {
      index: 0, id, connected: true, mapping: 'standard', axes: [0, 0, 0, 0],
      buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })),
    }
    Object.defineProperty(navigator, 'getGamepads', { value: () => [window.testPad] })
  }, id)
}

export async function menuStick(page, x, y, scroll = 0, ms = 64) {
  await page.evaluate(axes => { window.testPad.axes = axes }, [x, y, 0, scroll])
  await page.clock.runFor(ms)
  await page.evaluate(() => window.testPad.axes.fill(0))
  await page.clock.runFor(48)
}

export async function pauseFlight(page) {
  await page.clock.pauseAt(new Date('2026-01-01T01:00:00Z'))
}

export async function resetFreeFlight(page) {
  await page.keyboard.press('p')
  await page.getByRole('button', { name: /^Reset to / }).click()
}

// Long controller sequences can span several inputs between checkpoints.
// Run every tick, camera update and HUD refresh. Defer only the WebGL draw.
export async function simulateFlight(page, ms) {
  await page.evaluate(() => { window.flightRendering.paused = true })
  await advanceSimulation(page, ms)
}

export async function presentFlight(page) {
  await page.evaluate(() => {
    const frames = window.flightRendering
    frames.paused = false
    const draw = frames.pending
    frames.pending = undefined
    draw?.()
  })
}

export async function advanceFlight(page, ms) {
  try {
    await simulateFlight(page, ms)
  } finally {
    await presentFlight(page)
  }
}

// Walk through a conversation at the table or on the porch. Only respond
// when the player can see the invitation. Let the other lines finish.
export async function talkInPerson(page, scene, onLine) {
  const { lines } = conversation(scene)
  const box = page.locator('.valley-dialogue')
  const prompt = page.locator('.chopper-valley-prompt .valley-reply')
  await page.keyboard.press('e')
  await simulateFlight(page, 300)
  for (const turn of lines) {
    const line = spokenLine(scene, turn)
    await expect(box).toHaveText(line)
    const reply = turn.rule === 'reply'
    await expect(prompt).toHaveCount(reply ? 1 : 0)
    await expect(page.locator('body')).not.toContainText(/Pick up (the )?ball|Pet Pepper/)
    await onLine?.(line)
    if (reply) {
      await simulateFlight(page, 1300)
      await expect(box).toHaveText(line)
      await page.keyboard.press('x')
      await simulateFlight(page, 200)
    } else {
      for (let n = 0; n < 20 && (await box.allTextContents()).includes(line); n++)
        await simulateFlight(page, 500)
    }
  }
  await expect(box).toHaveCount(0)
  await presentFlight(page)
}

// Follow the same cold start as the player, with a separate governor tap.
export async function startTurbine(page) {
  const hud = page.locator('[data-engine]')
  await expect(hud).toHaveAttribute('data-engine', 'off')
  await page.keyboard.down('i')
  await advanceFlight(page, 1450)
  await page.keyboard.up('i')
  await advanceFlight(page, 1650)
  await expect(hud).toHaveAttribute('data-engine', 'idle')
  await page.keyboard.press('i')
  await advanceFlight(page, 1800)
  await expect(hud).toHaveAttribute('data-engine', 'running')
}
