import {
  installFlightClock,
  pauseFlight,
  presentFlight,
  simulateFlight,
  startTurbine,
} from './helpers/chopperValley.mjs'
import { test, expect } from './helpers/test.mjs'

async function apron(page, info, path = '/chopper-valley/riverside') {
  test.setTimeout(120_000)
  await page.setViewportSize({ width: 1140, height: 680 })
  await installFlightClock(page)
  await page.addInitScript(() => {
    window.pad = {
      index: 0,
      id: 'rescue',
      mapping: 'standard',
      connected: true,
      axes: [0, 0, 0, 0],
      buttons: Array.from({ length: 17 }, () => ({ value: 0, pressed: false })),
    }
    Object.defineProperty(navigator, 'getGamepads', { value: () => [window.pad] })
  })
  await page.goto(path)
  const hud = page.locator('[data-pilot]')
  const state = () => hud.evaluate((c) => ({ ...c.dataset }))
  const advance = (ms) => simulateFlight(page, ms)
  const frame = async (name) => {
    await presentFlight(page)
    if (process.env.CHOPPER_VALLEY_REVIEW) await page.screenshot({ path: info.outputPath(name + '.png') })
  }
  const button = (index, value) =>
    page.evaluate(
      ([index, value]) => {
        window.pad.buttons[index] = { value, pressed: value > 0 }
      },
      [index, value],
    )
  const use = async (ms, index = 2) => {
    await button(index, 1)
    await advance(ms)
    await button(index, 0)
    await advance(60)
  }
  // Aim a new stick stroke relative to the current Follow view.
  const move = async (x, y, ms) => {
    const r = Number((await state()).rotation)
    const u = x * Math.cos(r) - y * Math.sin(r),
      v = x * Math.sin(r) + y * Math.cos(r)
    // These timed routes use half stick to walk and hold RB for faster legs.
    await button(5, Number(Math.hypot(x, y) > 0.65))
    await page.evaluate(([u, v]) => (window.pad.axes = [u, v, 0, 0]), [u, v])
    await advance(ms)
    await button(5, 0)
    await page.evaluate(() => (window.pad.axes = [0, 0, 0, 0]))
    await advance(320)
  }
  await expect(hud).toHaveAttribute('data-kit', 'ground', { timeout: 15000 })
  await pauseFlight(page)
  await use(3130, 3)
  expect((await state()).pilot).toBe('walking')
  await frame('01-exit')
  return { frame, advance, button, move, use, state }
}

test('carry the medical bag to the rear door, board, fly and unload on the apron', async ({ page }, info) => {
  const { frame, advance, button, move, use, state } = await apron(page, info)
  await move(0.65, 0.37, 620)
  await expect(page.locator('.chopper-valley-tip')).toContainText('X / □  Pick up')
  await use(175, 0)
  expect(await state()).toMatchObject({ motion: 'air', kit: 'ground' })
  await advance(980)
  await use(750)
  await frame('02-reach')
  await advance(1550)
  expect((await state()).kit).toBe('hands')
  await frame('03-carry')
  await move(-0.82, -0.54, 925)
  await page.keyboard.press('e')
  await advance(1320)
  await frame('04-slider')
  await advance(2150)
  expect((await state()).kit).toBe('aboard')
  await frame('05-secured')
  await use(4000, 3)
  expect((await state()).pilot).toBe('seated')
  await startTurbine(page)
  await button(7, 0.72)
  await advance(1450)
  expect((await state()).flight).toBe('flying')
  expect((await state()).kit).toBe('aboard')
  await frame('06-liftoff')
  await button(7, 0.32)
  await advance(2550)
  await button(7, 0)
  await advance(1600)
  expect((await state()).flight).toBe('landed')
  await use(120, 5)
  await advance(1700)
  expect((await state()).engine).toBe('idle')
  await use(3160, 3)
  await move(0, 0.48, 460)
  await use(3220)
  expect((await state()).kit).toBe('hands')
  await move(0.96, 0, 1250)
  await page.keyboard.press('e')
  await advance(1520)
  expect((await state()).kit).toBe('ground')
  await frame('07-delivered')
})

test('walk to the pickup, drive, brake, get out and find it parked', async ({ page }, info) => {
  const { frame, advance, button, move, use, state } = await apron(page, info)
  await move(0.599, 0.476, 1830)
  await frame('02-approach')
  await use(300)
  expect(await state()).toMatchObject({ pilot: 'walking', chart: 'local' })
  await page.keyboard.press('e')
  await advance(1580)
  await frame('03-cab')
  await advance(2820)
  expect((await state()).pilot).toBe('driving')
  await button(2, 1)
  await advance(120)
  expect((await state()).chart).toBe('valley')
  await button(2, 0)
  await advance(120)
  expect((await state()).chart).toBe('local')
  const { elevation: tilt, rotation } = await state()
  expect(Number(tilt)).toBeCloseTo(Math.PI / 36, 3)
  await page.evaluate(() => (window.pad.axes = [0, 0, 0.75, 0.6]))
  await advance(320)
  const orbit = await state()
  expect(Number(orbit.rotation)).toBeLessThan(Number(rotation) - 0.2)
  expect(orbit.elevation).toBe(tilt)
  await page.evaluate(() => window.pad.axes.fill(0))
  await frame('04-driving')
  await button(7, 1)
  await advance(1650)
  await frame('05-road')
  const running = await state()
  expect(running.elevation).toBe(tilt)
  expect(Number(running.truckSpeed)).toBeGreaterThan(5)
  expect(running.collective).toBe('0.000')
  await button(7, 0)
  await use(100, 3)
  expect((await state()).pilot).toBe('driving')
  await button(1, 1)
  await advance(1250)
  await button(1, 0)
  const parked = await state()
  expect(parked.elevation).toBe(tilt)
  expect(Number(parked.truckSpeed)).toBe(0)
  await use(1480, 3)
  await frame('06-leaving')
  await advance(1600)
  expect((await state()).pilot).toBe('walking')
  await frame('07-parked')
  await use(3850, 3)
  expect((await state()).pilot).toBe('driving')
  expect((await state()).truckX).toBe(parked.truckX)
  await button(6, 1)
  await advance(650)
  expect((await state()).elevation).toBe(tilt)
  expect((await state()).camera).toBe('external')
  expect(Number((await state()).truckSpeed)).toBeLessThan(-1)
  await button(6, 0)
  await page.keyboard.down('s')
  await advance(900)
  await page.keyboard.up('s')
  expect(Number((await state()).truckSpeed)).toBeLessThan(-1)
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: 'Controls' }).click()
  await expect(page.getByRole('button', { name: 'SUV' })).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByRole('row', { name: 'Look around Hold , or . Right stick ↔' })).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('button', { name: /Tilt preset/ })).toHaveCount(0)
  await page.keyboard.press('Escape')
  await advance(100)
  await frame('08-resumed')
  expect((await state()).elevation).toBe(tilt)
})

test('stow a bag in the pickup, drive it away and retrieve it at the tailgate', async ({ page }, info) => {
  const { frame, advance, button, move, use, state } = await apron(page, info)
  await move(0.65, 0.37, 620)
  await use(2450)
  await move(0.44, 0.89, 2550)
  await frame('02-tailgate')
  await page.keyboard.press('e')
  await advance(1210)
  await frame('03-packing')
  await advance(1990)
  expect((await state()).kit).toBe('truck')
  await frame('04-loaded')
  await move(0.555, -0.525, 500)
  await move(0.68, 0, 405)
  await use(4300, 3)
  expect((await state()).pilot).toBe('driving')
  await button(7, 0.85)
  await advance(1550)
  await frame('05-on-road')
  await button(7, 0)
  await button(1, 1)
  await advance(1210)
  await button(1, 0)
  await use(3200, 3)
  expect((await state()).pilot).toBe('walking')
  await move(-0.85, 0, 435)
  await move(0, 0.61, 435)
  await frame('06-parked')
  await use(3430)
  await frame('07-unpacked')
  expect((await state()).kit).toBe('hands')
})

test('walk from the Riverside cockpit into Dispatch, then back out onto the apron', async ({ page }, info) => {
  const { frame, move, state } = await apron(page, info)
  const go = async (x, y) => {
    for (let n = 0; n < 5; n++) {
      const s = await state()
      const dx = x - Number(s.pilotX),
        dy = y - Number(s.pilotY)
      const distance = Math.hypot(dx, dy)
      if (distance < 0.16) return
      await move(
        (dx / distance) * 0.7656,
        (dy / distance) * 0.7656,
        Math.max(74, Math.min(2600, Math.floor((distance / 5.4) * 1000 + 32))),
      )
    }
    const s = await state()
    throw Error('Stopped at ' + [s.pilotX, s.pilotY, s.pilotZ, s.room].join(', ') + ' on way to ' + [x, y])
  }
  await go(1.62, -4.6)
  await go(-10, -4.6) // Turn south before the fence by the river.
  await go(-17, 1.65)
  await frame('02-entrance')
  await move(0, 1, 770)
  await frame('03-inside')
  const inside = await state()
  expect(inside.room).toBe('Dispatch')
  expect(Number(inside.pilotZ)).toBeCloseTo(0.075, 1)
  await move(0, -1, 1150)
  await frame('04-return')
  expect((await state()).room).toBe('')
  expect(Number((await state()).pilotY)).toBeLessThan(3)
})
