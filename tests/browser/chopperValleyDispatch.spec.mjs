import { saveKey, workingSession } from '../../src/games/chopperValley/autosave.ts'
import { money, settle, recordDamage } from '../../src/games/chopperValley/daybook.ts'
import { order } from '../../src/games/chopperValley/jobs.ts'
import { firstMorning } from '../../src/games/chopperValley/workingDay.ts'
import { test, expect } from './helpers/test.mjs'
import { advanceFlight, installFlightClock, pauseFlight, startOnDayOne } from './helpers/chopperValley.mjs'

async function open(page, number, setup) {
  let data = JSON.stringify({ morning: { ...firstMorning(), number } })
  if (setup) {
    const s = workingSession({ getItem: () => data, setItem: (_, json) => { data = json } })
    setup(s)
    s.save()
  }
  await installFlightClock(page)
  await page.addInitScript(([key, data]) => {
    if (!localStorage.getItem(key)) localStorage.setItem(key, data)
  }, [saveKey, data])
  await startOnDayOne(page)
  await page.goto('/chopper-valley/blackwood')
  const hud = page.locator('canvas[data-day]')
  await expect(hud).toHaveAttribute('data-day', String(number), { timeout: 15000 })
  await pauseFlight(page)
  await advanceFlight(page, 2800)
  return page.locator('.valley-task')
}

const saved = page => page.evaluate(key => JSON.parse(localStorage.getItem(key)).state.day, saveKey)
const capture = async (page, info, name) => {
  if (process.env.CHOPPER_VALLEY_REVIEW) await page.screenshot({ path: info.outputPath(name + '.png') })
}

test('the controller can read the rules, pick the second offer and return to the same assignment', async ({ page }, info) => {
  await page.setViewportSize({ width: 1280, height: 720 })
  await page.addInitScript(() => {
    const pad = window.pad = {
      index: 0, id: 'Blackwood', connected: true, mapping: 'standard', axes: [0, 0, 0, 0],
      buttons: Array.from({ length: 17 }, () => ({ value: 0, pressed: false })),
    }
    Object.defineProperty(navigator, 'getGamepads', { value: () => [pad] })
  })
  const task = await open(page, 3)
  const press = async button => {
    for (const pressed of [true, false]) {
      await page.evaluate(([button, pressed]) => {
        window.pad.buttons[button] = { pressed, value: Number(pressed) }
      }, [button, pressed])
      await advanceFlight(page, 120)
    }
  }
  await expect(task).toContainText('Check the job board')
  await capture(page, info, 'cabin')
  await press(12)
  const orders = page.locator('.valley-order')
  await expect(orders).toHaveCount(2)
  await expect(orders.first()).toBeFocused()
  await expect(orders.first().locator('.valley-order-route')).toContainText('Fire lookout')
  await expect(orders.first().locator('.valley-order-route')).toContainText('Dam works')
  await expect(orders.locator('.valley-order-task')).toHaveText(['Accept job', 'Accept job'])
  await expect(page.locator('.valley-net')).toBeInViewport({ ratio: 1 })
  await capture(page, info, 'board')
  await press(13)
  await expect(orders.last()).toBeFocused()
  await press(13)
  await expect(page.getByRole('button', { name: 'Flying rules' })).toBeFocused()
  await press(0)
  await expect(page.getByRole('heading', { name: 'Bo’s repair rates' })).toBeVisible()
  await press(1)
  await expect(page.getByRole('button', { name: 'Flying rules' })).toBeFocused()
  expect((await saved(page)).selected).toBe(-1)
  await press(12)
  await expect(orders.last()).toBeFocused()
  await press(0)
  await expect(orders).toHaveCount(0)
  await expect(task).toContainText(/Mill yard|generator/i)
  const day = await saved(page)
  expect(day.selected).toBe(1)
  expect(day.jobs[0].offer).toBe('board')
  expect(day.jobs[1].offer).toBeUndefined()
  await press(12)
  await expect(orders.last()).toHaveAttribute('aria-pressed', 'true')
  await expect(orders.last()).toBeFocused()
  await orders.first().click()
  await advanceFlight(page, 120)
  const pair = task.locator('.valley-objective')
  await expect(pair).toHaveCount(2)
  await expect(pair.first()).toContainText('Sylvie')
  await expect(pair.last()).toContainText('generator')
  await expect(pair.first()).toHaveAttribute('data-focus', 'true')
  await press(15)
  await expect(pair.last()).toHaveAttribute('data-focus', 'true')
  expect((await saved(page)).selected).toBe(1)
  await page.keyboard.press('t')
  await advanceFlight(page, 120)
  await expect(pair.first()).toHaveAttribute('data-focus', 'true')
  await page.keyboard.down('c')
  await advanceFlight(page, 120)
  await capture(page, info, 'two-routes')
  await page.keyboard.up('c')
  await page.getByRole('button', { name: 'Switch to job B' }).click()
  await advanceFlight(page, 120)
  await expect(pair.last()).toHaveAttribute('data-focus', 'true')
})

test('a rescue call leaves the active route intact until the pilot responds', async ({ page }, info) => {
  const task = await open(page, 2)
  const key = async key => {
    await page.keyboard.press(key)
    await advanceFlight(page, 150)
  }
  await key('j')
  const orders = page.locator('.valley-order')
  await expect(orders).toHaveCount(1)
  await expect(orders.first()).toContainText('Doug North')
  await key('Enter')
  await expect(task).toContainText('Meet Doug North')
  await advanceFlight(page, 45700)
  await expect(task).toContainText('Meet Doug North')
  await expect(task.locator('.valley-radio')).toContainText('Canyon camp')
  await capture(page, info, 'incoming')
  await key('j')
  const call = page.getByRole('button', { name: /Respond to call/ })
  await expect(call).toBeFocused()
  await expect(call).toContainText('Lucia Solis')
  await capture(page, info, 'radio')
  await key('Escape')
  await expect(task).toContainText('Meet Doug North')
  await key('j')
  await key('Enter')
  await expect(task).toContainText(/Lucia/)
  await expect(task.locator('.valley-radio')).toHaveCount(0)
  const day = await saved(page)
  expect(day.selected).toBe(1)
  expect(day.jobs[1].rescue.stage).toBe('search')
  await key('j')
  await page.getByRole('button', { name: /Doug North/ }).click()
  await advanceFlight(page, 150)
  await expect(task).toContainText('Meet Doug North')
})

test('a call triggered by accepting a fare chimes once and stays on the radio after reloading', async ({ page }) => {
  await page.addInitScript(() => {
    const schedule = AudioParam.prototype.setValueAtTime
    window.dispatchNotes = []
    AudioParam.prototype.setValueAtTime = function (value, time) {
      if (value === 930 || value === 1350) window.dispatchNotes.push(value)
      return schedule.call(this, value, time)
    }
  })
  const task = await open(page, 2, s => {
    s.flight.day.jobs[1].call = { id: 'pier', when: 'accepted', after: 'crag' }
  })
  const press = async key => {
    await page.keyboard.press(key)
    await advanceFlight(page, 140)
  }
  await press('j')
  await expect(page.locator('.valley-order')).toHaveCount(1)
  await press('Enter')
  await expect(task).toContainText('Meet Doug North')
  await expect(task.locator('.valley-radio')).toContainText('Canyon camp')
  await press('j')
  await press('Escape')
  expect(await page.evaluate(() => window.dispatchNotes)).toEqual([930, 1350])
  await page.clock.resume()
  await page.reload()
  await expect(page.locator('canvas[data-day]')).toHaveAttribute('data-day', '2', { timeout: 15000 })
  await expect(task.locator('.valley-radio')).toContainText('Canyon camp')
  await expect(task).toContainText('Meet Doug North')
  await page.keyboard.press('j')
  await expect(page.getByRole('button', { name: /Respond to call/ })).toBeFocused()
  expect(await page.evaluate(() => window.dispatchNotes)).toEqual([])
})

test('switching in the air keeps a single wayfinder and labels both destinations on the chart', async ({ page }, info) => {
  await page.setViewportSize({ width: 1280, height: 720 })
  const task = await open(page, 3, s => {
    const f = s.flight
    f.time = 8
    s.board('open')
    s.board(1)
    s.board(0)
    Object.assign(f, { x: 65, y: 12, z: 60, yaw: .2, grounded: false, rpm: 1, lever: .55 })
    Object.assign(f.pilot, { mode: 'seated', focus: 0 })
    Object.assign(f.engine, { stage: 'running', turbine: 1 })
    f.rooms.resume(f, 0)
  })
  await page.keyboard.press('p')
  await advanceFlight(page, 300)
  const focus = task.locator('.valley-objective[data-focus="true"]')
  await expect(focus).toHaveAttribute('data-slot', 'A')
  await capture(page, info, 'flight-a')
  await page.keyboard.press('t')
  await advanceFlight(page, 230)
  await expect(focus).toHaveAttribute('data-slot', 'B')
  await capture(page, info, 'flight-b')
  await page.keyboard.down('c')
  await advanceFlight(page, 220)
  await capture(page, info, 'flight-chart')
  await page.keyboard.up('c')
})

test('an airborne radio call leaves the passenger and route intact while the pilot checks it', async ({ page }, info) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  const task = await open(page, 2, s => {
    const f = s.flight
    f.time = 3
    s.board('open')
    s.board(0)
    // Resume a second before the call, already carrying Doug to Box Canyon.
    const [person] = f.staff.splice(f.staff.findIndex(a => a.profile.id === 'doug'), 1)
    f.rider = { person, side: 1, mode: 'riding', path: [], clock: 0, wait: 0, ground: 0 }
    Object.assign(f, { time: f.day.radioAt - 1, x: 490, y: 80, z: 60, yaw: 0, vx: 12, grounded: false, rpm: 1, lever: 0.58 })
    Object.assign(f.pilot, { mode: 'seated', focus: 0 })
    Object.assign(f.engine, { stage: 'running', turbine: 1 })
  })
  const hud = page.locator('canvas[data-day]')
  const key = async (key, ms) => {
    await page.keyboard.press(key)
    await advanceFlight(page, ms)
  }
  await key('p', 500)
  await expect(task).toContainText('Climb over the ridge to Box Canyon')
  await expect(task.locator('.valley-radio')).toHaveCount(0)
  await advanceFlight(page, 1100)
  await expect(task.locator('.valley-radio')).toContainText('Rescue call for Lucia Solis · Canyon camp')
  await expect(task).toContainText('Climb over the ridge to Box Canyon')
  await expect(hud).toHaveAttribute('data-flight', 'flying')
  await capture(page, info, 'airborne')
  await key('j', 150)
  const call = page.getByRole('button', { name: /Respond to call/ })
  await expect(call).toBeFocused()
  await expect(call).toContainText('Called in by Jo Solis')
  const fuel = await hud.getAttribute('data-fuel')
  await advanceFlight(page, 1800)
  await expect(hud).toHaveAttribute('data-fuel', fuel)
  await key('Escape', 850)
  await expect(hud).toHaveAttribute('data-engine', 'running')
  expect(Number(await hud.getAttribute('data-fuel'))).toBeLessThan(Number(fuel))
  await expect(task).toContainText('Climb over the ridge to Box Canyon')
  await expect(task.locator('.valley-radio')).toContainText('Canyon camp')
  const day = await saved(page)
  expect(day.selected).toBe(0)
  expect(day.jobs[0].aboard).toBe(true)
  expect(day.jobs[1].offer).toBe('radio')
})

test('a rescue morning starts at the board and accepts the Box Canyon call explicitly', async ({ page }, info) => {
  const task = await open(page, 10)
  await expect(task).toHaveText('Check the job board · J')
  await page.keyboard.press('j')
  await advanceFlight(page, 180)
  await expect(page.getByRole('heading', { name: 'Dispatch radio' })).toBeVisible()
  await expect(page.getByRole('button', { name: /Respond to call/ })).toBeFocused()
  await expect(page.getByRole('button', { name: /Respond to call/ })).toContainText('Robin Lee')
  expect((await saved(page)).selected).toBe(-1)
  await capture(page, info, 'box-canyon')
  await page.keyboard.press('Enter')
  await advanceFlight(page, 180)
  await expect(task).toContainText('Land below the north face, across the river from Box Canyon')
  expect((await saved(page)).jobs[0].rescue).toMatchObject({ call: 'cliff', id: 'robin' })
})

test('the daily report reconciles the completed rescue, clean bonus and repair to the next morning', async ({ page }, info) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  let fare
  await open(page, 10, s => {
    s.board('open')
    s.board(0)
    const f = s.flight
    const job = f.day.jobs[0]
    f.time = 432
    f.day.engineTicks = 263 * 60
    f.day.litres = 12.5
    f.engine.fuel = 156.2
    recordDamage(f.day, 95, 'Hard landing')
    fare = order(job).fare
    settle(f.day, job, fare, 362, order(job).title)
    const ride = f.day.jobs.find(j => j.offer === 'radio')
    expect(s.board(f.day.jobs.indexOf(ride))).toBe(true)
    fare += order(ride).fare
    settle(f.day, ride, order(ride).fare, 380, order(ride).title)
    f.day.dusk = 386
  })
  await page.keyboard.press('e')
  await advanceFlight(page, 150)
  await expect(page.getByRole('heading', { name: 'Daily report' })).toBeVisible()
  // The agreed fare can change with the story. Independently check the
  // $15 clean bonus, $120.80 ordinary costs and $20 hard landing.
  const net = fare + 1500 - 12080 - 2000
  const closing = firstMorning().balance + net
  await expect(page.locator('.valley-outcome strong')).toHaveText('+' + money(net, true))
  await expect(page.locator('.valley-net dd')).toHaveText(money(closing, true))
  await expect(page.locator('.valley-work-log')).toContainText('Robin Lee')
  await expect(page.locator('.valley-work-log')).toContainText('Doug North')
  await expect(page.getByRole('button', { name: 'Sleep until morning' })).toBeFocused()
  await capture(page, info, 'report')
  await page.keyboard.press('Enter')
  await advanceFlight(page, 3450)
  await expect(page.locator('canvas[data-day]')).toHaveAttribute('data-cash', String(closing))
  await expect(page.locator('.valley-task')).toContainText('Check the job board')
})
