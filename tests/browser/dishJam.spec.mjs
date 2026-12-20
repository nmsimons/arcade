import { test, expect } from './helpers/test.mjs'
import { hold, tap } from './helpers/controller.mjs'
import { pauseSimulation } from './helpers/simulation.mjs'

async function press(page, keys) {
  for (const key of keys.split(' ')) await page.keyboard.press(key)
}

test('Dish Jam plays the first three loads with a keyboard and returns to the public arcade', async ({ page }) => {
  const status = page.locator('.dj-message')
  await page.goto('/dish-jam')
  await expect(status).toContainText('mug')
  await press(page, 'Enter Enter Enter Enter')
  await expect(status).toContainText('Red pan blocks A1')
  await press(page, 'Enter ArrowRight')
  await expect(status).toContainText('Perfect fit')
  await press(page, 'Enter Tab Enter')
  await expect(status).toContainText('dip bowl')

  await press(page, 'Enter s d r r Enter Enter d d r Enter Enter Enter Enter d s Enter')
  await expect(status).toContainText('Red pan blocks B2')
  await expect(page.locator('.dj-score')).toContainText('3/4')
  await press(page, 'Tab Tab Enter r r a')
  await expect(status).toContainText('Perfect fit')
  await press(page, 'Enter z')
  await expect(status).toContainText('Red pan blocks B2')
  await press(page, 'y')
  await expect(status).toContainText('All dishes reached')
  await press(page, 'Tab Tab Tab Space')
  await expect(status).toContainText('muffin tin')

  await press(page, 'Enter d d r r Enter Enter s s r r r Enter Enter d d s r r Enter Enter d s s Enter Enter Enter')
  await expect(status).toContainText('All dishes reached')
  await expect(page.locator('.dj-score')).toContainText('5/5')
  await press(page, 'p ArrowDown Enter')
  await expect(page.locator('.dj-score')).toContainText('0/5')
  await press(page, 'z')
  await expect(status).toContainText('All dishes reached')
  await page.getByRole('button', { name: 'Choose load', exact: true }).click()
  await expect(page.getByRole('dialog', { name: 'Choose load' })).toBeVisible()
  await page.getByRole('button', { name: /Tea for One.*Replay/ }).click()
  await expect(page.locator('.dj-score')).toContainText('0/2')
  await press(page, 'z')
  await expect(status).toContainText('All dishes reached')
  await press(page, 'Escape End Enter')
  await expect(page.getByRole('button', { name: 'L.A.B. Experiments', exact: true })).toBeFocused()
  await expect(page.getByRole('button', { name: 'Dish Jam', exact: true })).toHaveCount(0)
})

async function controller(page) {
  await page.addInitScript(() => {
    window.pulses = []
    window.testPad = { index: 0, id: 'test', connected: true, mapping: 'standard',
      vibrationActuator: { playEffect: async (_, effect) => window.pulses.push(effect) },
      axes: [0,0,0,0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) }
    Object.defineProperty(navigator, 'getGamepads', { value: () => [window.testPad] })
  })
  await page.clock.install()
  await page.goto('/dish-jam')
  const status = page.locator('.dj-message')
  await expect(status).toContainText('mug')
  await pauseSimulation(page)
  return status
}

test('a controller can rotate, pause with a dish held, reconnect, solve and undo', async ({ page }) => {
  const status = await controller(page)
  await tap(page, 0)
  await expect(page.locator('.dj-target[data-placement=fit]')).toHaveCount(2)
  await tap(page, 2)
  await expect(page.locator('.dj-lower [data-point=A1] .dj-target[data-placement=invalid]')).toBeVisible()
  await tap(page, 0)
  await expect(status).toContainText('Needs more room')
  await page.evaluate(() => { window.testPad.connected = false })
  await page.clock.runFor(64)
  const resume = page.getByRole('button', { name: 'Resume' })
  await expect(resume).toBeFocused()
  await page.evaluate(() => { window.testPad.connected = true })
  await hold(page, 0, 1)
  await expect(resume).toBeFocused()
  await hold(page, 0, 0)
  await tap(page, 0)
  await expect(status).toContainText('Needs more room')
  for (const i of [2,15,0,0,0]) await tap(page, i)
  await expect(status).toContainText('All dishes reached')
  await tap(page, 4)
  await expect(status).not.toContainText('All dishes reached')
  await tap(page, 5)
  await expect(status).toContainText('All dishes reached')
  await tap(page, 2)
  await expect(status).toContainText('dip bowl')
})

test('placement marks follow the exact collision and blocked water before a drop', async ({ page }) => {
  await page.goto('/dish-jam')
  await page.getByRole('button', { name: 'Choose load' }).click()
  await page.getByText('2 · Double Dip').click()
  const mark = (rack, slot) => page.locator(`.dj-${rack} [data-point=${slot}] .dj-target`)
  const status = page.getByRole('status')
  await press(page, 'Enter Enter Enter w d')
  await expect(status).toContainText('B1 is occupied')
  await expect(mark('lower', 'B1')).toHaveAttribute('data-placement', 'invalid')
  await press(page, 'Escape d d Enter')
  await expect(status).toContainText('no water at A1')
  for (const rack of ['lower', 'upper']) {
    await expect(mark(rack, 'A1')).toHaveAttribute('data-placement', 'dry')
  }
  await expect(mark('upper', 'B1')).toHaveAttribute('data-placement', 'fit')
  await press(page, 'd')
  await expect(page.locator('.dj-target[data-placement=dry]')).toHaveCount(0)
  await expect(mark('upper', 'C1')).toHaveAttribute('data-placement', 'fit')
  await press(page, 'Enter')
  await expect(page.locator('.dj-target')).toHaveCount(0)
})

test('the shortcut needs a fresh press after placing the last dish', async ({ page }) => {
  const status = await controller(page)
  await tap(page, 2)
  for (const button of [0, 0, 0, 15]) await tap(page, button)
  await hold(page, 2, 1)
  await expect(status).toContainText('Perfect fit')
  await tap(page, 0)
  await page.clock.runFor(500)
  await expect(status.getByRole('button', { name: 'X / □ Next load' })).toBeVisible()
  await hold(page, 2, 0)
  await tap(page, 7)
  await expect(status).toContainText('All dishes reached')
  await tap(page, 2)
  await expect(status).toContainText('dip bowl')
})

test('portrait racks line up, accept taps and keep every control visible', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/dish-jam')
  const button = name => page.getByRole('button', { name, exact: true })
  for (const name of ['Red pan', 'Lower rack A1, Red pan', 'Mug', 'Upper rack B1']) await button(name).click()
  await expect(page.locator('.dj-message')).toContainText('All dishes reached')
  await button('Choose load').click()
  await page.getByText('9 · Full House').click()
  await button('Muffin tin').click()
  for (const [width,height] of [[390,844],[320,568],[375,667],[740,360],[800,420],[960,540],[1024,768],[1280,800]]) {
    await page.setViewportSize({ width, height })
    const overflow = await page.locator('.dish-jam').evaluate(el => [el.scrollHeight-el.clientHeight, el.scrollWidth-el.clientWidth])
    expect(overflow, String(width)).toEqual([0,0])
    const slot = await page.locator('.dj-grid button').first().boundingBox()
    expect(slot.width, String(width)).toBeGreaterThanOrEqual(24)
    const footer = await page.locator('.dish-jam footer').boundingBox()
    expect(footer.y + footer.height, String(width)).toBeLessThanOrEqual(height + 1)
  }
})

test('hold and release carries a pan with trigger turns, stick movement and optional rumble', async ({ page }) => {
  const status = await controller(page)
  const pose = () => page.locator('[data-piece="red"]').evaluate(el => {
    const m = new DOMMatrix(getComputedStyle(el).transform)
    return { x: m.e, y: m.f, angle: Math.atan2(m.b, m.a) }
  })
  const counter = await pose()
  await hold(page, 0, 1, 64)
  const rising = await pose()
  await page.clock.runFor(320)
  const lifted = await pose()
  expect(rising.y).toBeLessThan(counter.y)
  expect(rising.y).toBeGreaterThan(lifted.y)
  await expect(page.getByText('Release to place', { exact: false })).toBeVisible()
  await hold(page, 6, .8, 320)
  expect((await pose()).angle).toBeCloseTo(-Math.PI / 2, 1)
  await hold(page, 6, 0)
  await hold(page, 7, .8, 320)
  expect((await pose()).angle).toBeCloseTo(0, 1)
  await hold(page, 7, 0)
  await tap(page, 6)
  await tap(page, 6)
  await page.evaluate(() => { window.testPad.axes[0] = .95 })
  await page.clock.runFor(140)
  await hold(page, 0, 0)
  await page.clock.runFor(380)
  await expect(page.locator('.dj-score')).toContainText('1/2')
  await expect(page.locator('[data-dish=mug]')).toHaveAttribute('data-active', 'true')
  await page.evaluate(() => { window.testPad.axes[0] = 0 })
  await page.clock.runFor(48)
  await hold(page, 0, 1, 360)
  await hold(page, 0, 0)
  await expect(status).toContainText('All dishes reached')
  expect(await page.evaluate(() => window.pulses.some(p => p.strongMagnitude > 0))).toBe(true)
})

test('drag from the counter, reposition a dish, and undo with reduced motion', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/dish-jam')
  const slot = (rack, address) => page.locator('.dj-' + rack + ' [data-point=' + address + ']')
  await page.locator('[data-dish=red]').dragTo(slot('lower', 'A1'))
  await page.locator('[data-dish=mug]').dragTo(slot('upper', 'A1'))
  await expect(page.locator('.dj-message')).toContainText('Red pan blocks A1')
  await expect(slot('upper', 'A1').locator('.dj-lamp')).toHaveAttribute('data-wet','false')
  await slot('upper', 'A1').dragTo(slot('upper', 'B1'))
  await expect(page.locator('.dj-message')).toContainText('All dishes reached')
  await page.keyboard.press('z')
  await expect(page.locator('.dj-message')).toContainText('Red pan blocks A1')
})

test('a player can complete the set using only the pad, without vibration hardware', async ({ page }) => {
  const status = await controller(page)
  await page.evaluate(() => { delete window.testPad.vibrationActuator })
  const a = 0, advance = 2, ccw = 6, cw = 7, up = 12, down = 13, left = 14, right = 15
  const play = async (...buttons) => {
    for (const i of buttons) {
      await hold(page, i, 1, 32)
      await hold(page, i, 0, 32)
    }
  }
  await play(a, a, a, right, a)
  await expect(status).toContainText('All dishes reached')
  await expect(status.getByRole('button', { name: 'X / □ Next load' })).toBeVisible()
  await play(advance)
  await expect(status).toContainText('dip bowl')
  await play(a, down, a, a, right, right, cw, a, a, a, a, right, down, a)
  await expect(status).toContainText('All dishes reached')
  await play(advance)
  await expect(status).toContainText('muffin tin')
  await play(a, right, right, cw, cw, a, a, down, down, ccw, a, a, down, right, right, cw, cw, a,
    a, right, down, down, a, a, a)
  await expect(status).toContainText('All dishes reached')
  const routes = {
    'Eggs for Six': [a,a, a,a, a,a, a,cw,a, a,right,cw,a, a,right,right,down,down,a],
    'Taco Night': [a,a, a,a, a,right,right,ccw,a, a,a, a,right,down,ccw,a],
    'Potluck': [a,a, a,a, a,cw,a, a,right,right,down,down,cw,cw,a],
    'Diner Rush': [a,a, a,a, a,a, a,right,right,a, a,a, a,right,right,right,cw,a, a,right,cw,a],
    'Tea Party': [a,a, a,a, a,left,left,down,a, a,right,down,cw,cw,a, a,right,up,cw,a, a,right,down,a, a,right,a],
    'Full House': [a,a, a,a, a,left,left,down,down,down,a, a,right,down,down,ccw,a,
      a,down,down,down,a, a,right,right,a, a,right,down,down,cw,a],
  }
  for (const [title, buttons] of Object.entries(routes)) {
    await play(advance)
    await expect(page.locator('.dj-score')).toContainText(title)
    await play(...buttons)
    await expect(status, title).toContainText('All dishes reached')
  }
  await expect(status.getByRole('button', { name: 'X / □ All loads' })).toBeVisible()
  await play(advance)
  await expect(page.getByText('All loads complete!')).toBeVisible()
  await play(down, right)
  await expect(page.getByRole('button', { name: /Taco Night.*Replay/ })).toBeFocused()
})
