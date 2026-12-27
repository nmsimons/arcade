import { advanceFlight, installFlightClock, pauseFlight, simulateFlight, startTurbine } from './helpers/chopperValley.mjs'
import { test, expect } from './helpers/test.mjs'

test.describe.configure({ timeout: 60_000 })
const schoolKey = 'chopper-valley:flight-school:v1'
const careerKey = 'chopper-valley:blackwood:day:2'

async function start(page, site = 'helipad') {
  await page.setViewportSize({ width: 800, height: 500 })
  await installFlightClock(page)
  await page.goto('/chopper-valley/training?start=' + site)
  const hud = page.locator('canvas[data-flight]')
  await expect(hud).toHaveAttribute('data-aircraft', 'Finch', { timeout: 15000 })
  await pauseFlight(page)
  return hud
}

async function hold(page, key, ms) {
  await page.keyboard.down(key)
  await advanceFlight(page, ms)
  await page.keyboard.up(key)
}

test('cliff hoist practice uses one line from the cockpit to Tom and back', async ({ page }, info) => {
  test.setTimeout(90_000)
  await page.addInitScript(key => localStorage.setItem(key, 'existing morning'), careerKey)
  await installFlightClock(page, { deferFirstDraw: true })
  await page.goto('/chopper-valley/blackwood?drill=hoist')
  const hud = page.locator('canvas[data-day]')
  const tip = page.locator('.chopper-valley-tip')
  const task = page.locator('.valley-task')
  async function frame(name) {
    if (process.env.CHOPPER_VALLEY_REVIEW) await page.screenshot({ path: info.outputPath(name + '.png') })
  }
  await expect(hud).toHaveAttribute('data-day', '46', { timeout: 30_000 })
  await pauseFlight(page)
  await page.keyboard.press('p')
  await advanceFlight(page, 480)
  await frame('cliff-hover')
  await expect(task).toContainText('Hoist Tom')
  await page.keyboard.press('e')
  await advanceFlight(page, 3350)
  await expect(hud).toHaveAttribute('data-motion', 'rappel')
  await hold(page, 's', 8650)
  await advanceFlight(page, 500)
  await frame('ledge')
  await expect(hud).toHaveAttribute('data-pilot-z', '17.00')
  await expect(tip).toContainText('Carry Tom')
  await page.keyboard.press('e')
  await advanceFlight(page, 3800)
  await expect(tip).toContainText('Hoist Tom')
  await page.keyboard.press('e')
  await advanceFlight(page, 4100)
  await frame('collar')
  await expect(hud).toHaveAttribute('data-winch', 'ride')
  await hold(page, 'w', 3400)
  await advanceFlight(page, 400)
  await frame('ascent')
  await expect(hud).toHaveAttribute('data-motion', 'hoist')
  await hold(page, 'w', 6600)
  await advanceFlight(page, 5800)
  await frame('cabin')
  await expect(hud).toHaveAttribute('data-pilot', 'seated')
  await expect(hud).toHaveAttribute('data-hover', 'on')
  await expect(task).toContainText('Climb over the ridge to Riverside')
  // Let the brief boarding confirmation give way to the flight controls.
  await advanceFlight(page, 3200)
  await expect(tip).toContainText('Release auto-hover')
  expect(await page.evaluate(key => localStorage.getItem(key), careerKey)).toBe('existing morning')
})

test('Blackwood practice from the logbook retries the approach and keeps both saves separate', async ({ page }, info) => {
  test.setTimeout(90_000)
  await page.addInitScript(key => localStorage.setItem(key, 'existing Blackwood morning'), careerKey)
  const hud = await start(page)
  const button = name => page.getByRole('button', { name })
  const read = key => page.evaluate(k => localStorage.getItem(k), key)
  await page.keyboard.press('j')
  await advanceFlight(page, 110)
  const log = await read(schoolKey)
  await button('Blackwood practice').click()
  await expect(button(/Window seat/)).toBeFocused()
  await expect(page.getByRole('dialog', { name: 'Blackwood practice' })).toBeVisible()
  await page.screenshot({ path: info.outputPath('exercises.png') })
  await button(/Window seat/).click()
  await expect(page).toHaveURL(/blackwood\?drill=window-seat/)
  await advanceFlight(page, 200)
  await expect(hud).toHaveAttribute('data-day', '3')
  await expect(hud).toHaveAttribute('data-pilot', 'seated')
  await expect(hud).toHaveAttribute('data-pad', 'Dam works')
  await expect(button('Retry approach')).toBeVisible()
  await expect(button('New game')).toHaveCount(0)
  await page.keyboard.press('p')
  await advanceFlight(page, 150)
  await page.screenshot({ path: info.outputPath('seat.png') })
  const heading = await hud.getAttribute('data-heading')
  await hold(page, 'a', 720)
  await expect(hud).not.toHaveAttribute('data-heading', heading)
  await page.screenshot({ path: info.outputPath('turn.png') })
  await page.keyboard.press('r')
  await advanceFlight(page, 150)
  await expect(hud).toHaveAttribute('data-heading', heading)
  await page.keyboard.press('p')
  await button('Change exercise').click()
  await button(/Hot connection/).click()
  await advanceFlight(page, 200)
  await expect(hud).toHaveAttribute('data-day', '55')
  await expect(hud).toHaveAttribute('data-hover', 'off')
  await button('Retry approach').click()
  await advanceFlight(page, 200)
  // The practice approach starts eight meters left of the clamp. The
  // instrument gives the correction without turning it into radio chatter.
  await expect(page.locator('.valley-task')).toHaveText('Right 8 m')
  await expect(hud).toHaveAttribute('data-flight', 'flying')
  await page.screenshot({ path: info.outputPath('platform.png') })
  expect(await read(careerKey)).toBe('existing Blackwood morning')
  expect(await read(schoolKey)).toBe(log)
})

test('cold start, hover and a bad dream preserve the taxi checkpoint and leave Blackwood alone', async ({
  page,
}) => {
  await page.addInitScript((key) => localStorage.setItem(key, 'saved working day'), careerKey)
  const hud = await start(page)
  const coach = page.locator('.school-coach')
  await expect(hud).toHaveAttribute('data-lesson', 'start')
  await expect(hud).not.toHaveAttribute('data-day')
  await expect(hud).not.toHaveAttribute('data-cash')
  await expect(coach).toContainText('Cold start')
  await startTurbine(page)
  await expect(hud).toHaveAttribute('data-lesson', 'hover')
  await advanceFlight(page, 100)
  await hold(page, 'w', 1450)
  await advanceFlight(page, 5200)
  await expect(hud).toHaveAttribute('data-lesson', 'taxi')
  await expect(hud).toHaveAttribute('data-pad', 'Taxi stripe')
  await hold(page, 'ArrowUp', 1510)
  await advanceFlight(page, 2200)
  await hold(page, 'w', 3700)
  await advanceFlight(page, 4200)
  await expect(hud).toHaveAttribute('data-pad', 'Bravo')
  await hold(page, 's', 5000)
  await advanceFlight(page, 4000)
  await expect(hud).toHaveAttribute('data-flight', 'crashing')
  await advanceFlight(page, 3000)
  await expect(hud).toHaveAttribute('data-room', 'Ready room')
  await expect(hud).toHaveAttribute('data-engine', 'off')
  await expect(hud).toHaveAttribute('data-passed', '2')
  await expect(hud).toHaveAttribute('data-leg', '1')
  await expect(coach).toContainText('bad dream')
  await page.keyboard.press('r')
  await advanceFlight(page, 250)
  await expect(hud).toHaveAttribute('data-pad', 'Bravo')
  await expect(hud).toHaveAttribute('data-pilot', 'seated')
  expect(await page.evaluate((key) => localStorage.getItem(key), careerKey)).toBe('saved working day')
  expect(await page.evaluate((key) => JSON.parse(localStorage.getItem(key)), schoolKey)).toMatchObject({
    current: 'taxi',
    leg: 1,
    completed: ['start', 'hover'],
  })
})

test('walk out of the ready room, board, pick a drill, retry and leave via the compact logbook', async ({
  page,
}) => {
  const hud = await start(page, 'ready-room')
  await expect(hud).toHaveAttribute('data-room', 'Ready room')
  await page.keyboard.down('Shift')
  await hold(page, 'w', 3550)
  await page.keyboard.up('Shift')
  await page.keyboard.press('e')
  await advanceFlight(page, 4700)
  await expect(hud).toHaveAttribute('data-pilot', 'seated')
  await page.keyboard.press('j')
  const book = page.getByRole('dialog', { name: 'Pilot logbook' })
  await expect(book.getByRole('button', { name: 'Resume' })).toBeFocused()
  await expect(book.getByRole('button', { name: /Check ride/ })).toBeInViewport({ ratio: 1 })
  await page.keyboard.press('ArrowDown')
  await expect(book.getByRole('button', { name: /Cold start/ })).toBeFocused()
  await page.keyboard.press('ArrowRight')
  await expect(book.getByRole('button', { name: /Start line/ })).toBeFocused()
  await page.keyboard.press('Enter')
  await advanceFlight(page, 150)
  await expect(hud).toHaveAttribute('data-lesson', 'start-line')
  await expect(hud).toHaveAttribute('data-pilot', 'walking')
  await page.keyboard.down('Shift')
  await page.keyboard.down('w')
  await advanceFlight(page, 75)
  await hold(page, 'Space', 5600)
  await page.keyboard.up('w')
  await page.keyboard.up('Shift')
  await expect(hud).toHaveAttribute('data-passed', '1')
  await expect(page.locator('.school-coach')).toContainText('Personal best')
  await page.keyboard.press('r')
  await advanceFlight(page, 180)
  await expect(hud).toHaveAttribute('data-lesson', 'start-line')
  await page.keyboard.press('j')
  await expect(book).toContainText('0 of 6 lessons')
  await expect(book.getByRole('button', { name: /Start line/ })).toContainText('Best')
  await book.getByRole('button', { name: 'Free practice' }).click()
  await advanceFlight(page, 200)
  await expect(hud).toHaveAttribute('data-lesson', 'free')
  await expect(hud).toHaveAttribute('data-pilot', 'seated')
  await page.keyboard.press('j')
  await book.getByRole('button', { name: 'Main menu' }).click()
  await expect(page.getByRole('link', { name: /training/i })).toBeFocused()
  await expect(page.getByRole('link', { name: /Start day 1/ })).toBeVisible()
})

test('a break at the gym keeps the current flight step and the option to restart it', async ({ page }) => {
  await page.addInitScript(
    (key) =>
      localStorage.setItem(
        key,
        JSON.stringify({
          current: 'circuit',
          leg: 2,
          completed: ['start', 'hover', 'taxi', 'turn'],
          records: {},
        }),
      ),
    schoolKey,
  )
  const hud = await start(page)
  await expect(hud).toHaveAttribute('data-pad', 'Meadow')
  const book = page.getByRole('dialog', { name: 'Pilot logbook' })
  const lap = book.getByRole('button', { name: /Around the field/ })
  await page.keyboard.press('j')
  await book.getByRole('button', { name: /Climbing wall/ }).click()
  await advanceFlight(page, 180)
  await expect(hud).toHaveAttribute('data-pad', 'Wall')
  await page.keyboard.press('j')
  await expect(lap).toContainText('Continue · Meadow')
  await lap.click()
  await advanceFlight(page, 180)
  await expect(hud).toHaveAttribute('data-pad', 'Meadow')
  await expect(hud).toHaveAttribute('data-leg', '2')
  await page.keyboard.press('j')
  await lap.click()
  await advanceFlight(page, 180)
  await expect(hud).toHaveAttribute('data-leg', '0')
  await expect(hud).toHaveAttribute('data-pad', 'North end')
})

test('on a controller the first step down in Pause retries the homeward leg from the roof', async ({
  page,
}) => {
  await page.addInitScript((key) => {
    localStorage.setItem(
      key,
      JSON.stringify({
        current: 'check',
        leg: 1,
        completed: ['start', 'hover', 'taxi', 'turn', 'circuit'],
      }),
    )
    window.pad = {
      index: 0,
      id: 'trainer',
      mapping: 'standard',
      connected: true,
      axes: [0, 0, 0, 0],
      buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })),
    }
    Object.defineProperty(navigator, 'getGamepads', { value: () => [window.pad] })
  }, schoolKey)
  const hud = await start(page)
  async function press(index, ms = 100) {
    const set = (pressed) =>
      page.evaluate(
        ([i, down]) => {
          window.pad.buttons[i] = { pressed: down, value: Number(down) }
        },
        [index, pressed],
      )
    await set(true)
    await advanceFlight(page, ms)
    await set(false)
    await advanceFlight(page, 160)
  }
  await advanceFlight(page, 400)
  await press(7, 4200)
  await advanceFlight(page, 7600)
  await expect(hud).toHaveAttribute('data-room', 'Ready room')
  await expect(hud).toHaveAttribute('data-pad', 'Runway')
  await expect(hud).toHaveAttribute('data-passed', '5')
  await expect(page.locator('.school-coach')).toContainText('high deck')
  await press(9)
  await expect(page.getByRole('button', { name: 'Resume', exact: true })).toBeFocused()
  await press(13)
  await expect(page.getByRole('button', { name: 'Retry training' })).toBeFocused()
  await press(0)
  await expect(hud).toHaveAttribute('data-pilot', 'seated')
  await expect(hud).toHaveAttribute('data-z', '8.00')
  await expect(hud).toHaveAttribute('data-leg', '1')
  await expect(hud).toHaveAttribute('data-pad', 'Alpha')
  await press(12)
  const book = page.getByRole('dialog', { name: 'Pilot logbook' })
  await expect(book.getByRole('button', { name: 'Resume' })).toBeFocused()
  await press(13)
  await press(15)
  await expect(book.getByRole('button', { name: /Start line/ })).toBeFocused()
  await press(0)
  await expect(hud).toHaveAttribute('data-lesson', 'start-line')
})

test('shutting down after the check ride awards permanent wings without requiring gym medals', async ({
  page,
}) => {
  await page.addInitScript(
    (key) =>
      localStorage.setItem(
        key,
        JSON.stringify({
          current: 'check',
          leg: 2,
          completed: ['start', 'hover', 'taxi', 'turn', 'circuit'],
          records: { circuit: 58.75 },
        }),
      ),
    schoolKey,
  )
  const hud = await start(page)
  await expect(hud).toHaveAttribute('data-lesson', 'check')
  await expect(hud).toHaveAttribute('data-engine', 'running')
  await hold(page, 's', 1400)
  await hold(page, 'i', 6200)
  const book = page.getByRole('dialog', { name: 'Pilot logbook' })
  await expect(book).toContainText('You earned your wings')
  await expect(book.getByRole('img', { name: 'Kestrel Field pilot wings' })).toBeVisible()
  await expect(book).toContainText('Qualified pilot')
  await expect(book).toContainText('Best · 58.8 s')
  await expect(book.locator('[data-passed]')).toHaveCount(6)
  await book.getByRole('button', { name: 'Keep flying' }).click()
  await advanceFlight(page, 200)
  await expect(hud).toHaveAttribute('data-lesson', 'free')
  await expect(book).toHaveCount(0)
  await page.keyboard.press('j')
  await book.getByRole('button', { name: 'Main menu' }).click()
  const training = page.getByRole('link', { name: /Training/ })
  await expect(training).toContainText('Qualified · Free practice')
  await expect(training).toBeFocused()
})

test('a training gate stays in the lower right on approach and when turning', async ({ page }, info) => {
  await page.addInitScript(key => {
    localStorage.setItem(key, JSON.stringify({
      current: 'circuit', leg: 2, completed: ['start', 'hover', 'taxi', 'turn'], records: {},
    }))
    const paint = CanvasRenderingContext2D.prototype.fillText
    CanvasRenderingContext2D.prototype.fillText = function (name, x, y, ...args) {
      if (String(name).includes('Meadow')) {
        const at = new DOMPoint(x, y).matrixTransform(this.getTransform())
        window.measuredGate = { x: at.x / devicePixelRatio, y: at.y / devicePixelRatio, name }
      }
      return paint.call(this, name, x, y, ...args)
    }
  }, schoolKey)
  await installFlightClock(page, { deferFirstDraw: true })
  await page.goto('/chopper-valley/training?start=helipad')
  const hud = page.locator('canvas[data-flight]')
  await expect(hud).toHaveAttribute('data-pad', 'Meadow', { timeout: 20000 })
  await pauseFlight(page)
  for (const [width, height] of [[1280, 800], [800, 500]]) {
    await page.setViewportSize({ width, height })
    await advanceFlight(page, 240)
    const initial = await page.evaluate(() => window.measuredGate)
    expect(initial.name).toBe('3 · Meadow')
    expect(initial.x).toBeGreaterThan(width * .75)
    expect(initial.y).toBeGreaterThan(height * .6)
    await page.screenshot({ path: info.outputPath('gate-' + width + '.png') })
    await page.keyboard.down('a')
    await simulateFlight(page, 450)
    await page.keyboard.up('a')
    expect(await page.evaluate(() => window.measuredGate)).toEqual(initial)
  }
})
